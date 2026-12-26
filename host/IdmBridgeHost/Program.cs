using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace IdmBridgeHost;

public static class Program
{
    private static readonly HostJsonContext WireJsonCtx = new(new JsonSerializerOptions
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping
    });

    private static readonly HostJsonContext PrettyJsonCtx = new(new JsonSerializerOptions
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
        WriteIndented = true,
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping
    });

    private static readonly object StdoutLock = new();
    private static readonly object EngineLock = new();

    private static readonly IdmRegistryReader RegistryReader = new();
    private static readonly IdmLiveMonitor LiveMonitor = new();

    public static async Task<int> Main(string[] args)
    {
        // Handle explicit CLI modes (note: Chrome passes `chrome-extension://...` and `--parent-window=...` in Native Messaging mode)
        if (HasFlag(args, "--help", "-h"))
        {
            Console.OutputEncoding = Encoding.UTF8;
            PrintHelp();
            return 0;
        }

        if (HasFlag(args, "--version", "-v"))
        {
            Console.WriteLine(HostConstants.HostVersion);
            return 0;
        }

        if (HasFlag(args, "--install"))
        {
            Console.OutputEncoding = Encoding.UTF8;
            var extraIds = ParseOptionValues(args, "--ext-id");
            return HostInstaller.Install(extraIds);
        }

        if (HasFlag(args, "--uninstall"))
        {
            Console.OutputEncoding = Encoding.UTF8;
            return HostInstaller.Uninstall();
        }

        if (HasFlag(args, "--doctor"))
        {
            Console.OutputEncoding = Encoding.UTF8;
            var snap = CaptureSnapshot(maxCompletedTasks: 10);
            return HostInstaller.RunDoctor(snap);
        }

        if (HasFlag(args, "--cli-snapshot"))
        {
            Console.OutputEncoding = Encoding.UTF8;
            var snap = CaptureSnapshot(maxCompletedTasks: 30);
            Console.WriteLine(JsonSerializer.Serialize(snap, PrettyJsonCtx.IdmSnapshot));
            return 0;
        }

        // Default: Chrome Native Messaging binary framing mode over stdin / stdout
        using Stream stdin = Console.OpenStandardInput();
        using Stream stdout = Console.OpenStandardOutput();
        using var cts = new CancellationTokenSource();

        IdmSnapshot initialSnapshot = CaptureSnapshot(maxCompletedTasks: 200);
        int seenMaxId = initialSnapshot.Env.MaxId;
        var prevStates = BuildStateMap(initialSnapshot.Tasks);
        string prevFingerprint = ComputeFingerprint(initialSnapshot);

        WriteNativeMessage(stdout, new OutboundMessage
        {
            Type = "snapshot",
            IsInitial = true,
            Snapshot = initialSnapshot
        });

        Task monitorLoop = Task.Run(async () =>
        {
            long lastPushTick = Environment.TickCount64;
            long boostUntilTick = 0;

            while (!cts.Token.IsCancellationRequested)
            {
                try
                {
                    bool fastPoll = Environment.TickCount64 < boostUntilTick;
                    int delayMs = fastPoll ? 600 : 1100;
                    await Task.Delay(delayMs, cts.Token);

                    IdmSnapshot current = CaptureSnapshot(maxCompletedTasks: 150);
                    if (current.Env.ActiveCount > 0)
                    {
                        boostUntilTick = Environment.TickCount64 + 12_000;
                    }

                    string fp = ComputeFingerprint(current);
                    if (fp != prevFingerprint)
                    {
                        prevFingerprint = fp;
                        var lifecycleEvents = DetectLifecycleEvents(current.Tasks, ref seenMaxId, prevStates);
                        prevStates = BuildStateMap(current.Tasks);

                        if (lifecycleEvents.Count > 0)
                        {
                            boostUntilTick = Environment.TickCount64 + 20_000;
                            foreach (var (evtType, evtTask) in lifecycleEvents)
                            {
                                WriteNativeMessage(stdout, new OutboundMessage
                                {
                                    Type = "event",
                                    EventType = evtType,
                                    Task = evtTask,
                                    Snapshot = current
                                });
                            }
                        }
                        else
                        {
                            WriteNativeMessage(stdout, new OutboundMessage
                            {
                                Type = "event",
                                EventType = "tasks_updated",
                                Snapshot = current
                            });
                        }
                        lastPushTick = Environment.TickCount64;
                    }
                    else if (Environment.TickCount64 - lastPushTick >= 24_000)
                    {
                        WriteNativeMessage(stdout, new OutboundMessage
                        {
                            Type = "heartbeat",
                            Timestamp = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(),
                            ActiveCount = current.Env.ActiveCount
                        });
                        lastPushTick = Environment.TickCount64;
                    }
                }
                catch (OperationCanceledException)
                {
                    break;
                }
                catch (Exception ex)
                {
                    Console.Error.WriteLine($"[IdmBridgeHost] Monitor error: {ex.Message}");
                }
            }
        }, cts.Token);

        try
        {
            while (true)
            {
                ClientRequest? req = await ReadNativeMessageAsync(stdin, cts.Token);
                if (req is null)
                {
                    break;
                }

                OutboundMessage response = HandleClientRequest(req);
                WriteNativeMessage(stdout, response);
            }
        }
        catch (Exception ex)
        {
            Console.Error.WriteLine($"[IdmBridgeHost] Input loop ended: {ex.Message}");
        }
        finally
        {
            await cts.CancelAsync();
            try { await monitorLoop; } catch { /* ignore */ }
        }

        return 0;
    }

    private static OutboundMessage HandleClientRequest(ClientRequest req)
    {
        string action = (req.Action ?? string.Empty).Trim().ToLowerInvariant();
        switch (action)
        {
            case "ping":
                return new OutboundMessage
                {
                    Type = "response",
                    RequestId = req.RequestId,
                    Ok = true,
                    Timestamp = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()
                };

            case "get_snapshot":
            {
                int limit = req.Limit is > 0 ? req.Limit.Value : 300;
                var snap = CaptureSnapshot(maxCompletedTasks: limit);
                return new OutboundMessage
                {
                    Type = "response",
                    RequestId = req.RequestId,
                    Ok = true,
                    Snapshot = snap
                };
            }

            case "open_file":
            {
                if (!req.TaskId.HasValue)
                    return ErrorResponse(req.RequestId, "err_missing_param", "Missing taskId");

                (bool ok, string code, string msg) = IdmActions.OpenFile(RegistryReader, req.TaskId.Value);
                return new OutboundMessage { Type = "response", RequestId = req.RequestId, Ok = ok, Code = code, Message = msg };
            }

            case "reveal_file":
            {
                if (!req.TaskId.HasValue)
                    return ErrorResponse(req.RequestId, "err_missing_param", "Missing taskId");

                var snap = CaptureSnapshot(maxCompletedTasks: 5);
                (bool ok, string code, string msg) = IdmActions.RevealFile(RegistryReader, req.TaskId.Value, snap.Env.DefaultSaveDir);
                return new OutboundMessage { Type = "response", RequestId = req.RequestId, Ok = ok, Code = code, Message = msg };
            }

            case "open_save_folder":
            {
                var snap = CaptureSnapshot(maxCompletedTasks: 1);
                (bool ok, string code, string msg) = IdmActions.OpenSaveFolder(snap.Env.DefaultSaveDir);
                return new OutboundMessage { Type = "response", RequestId = req.RequestId, Ok = ok, Code = code, Message = msg };
            }

            case "open_idm":
            {
                var snap = CaptureSnapshot(maxCompletedTasks: 1);
                (bool ok, string code, string msg) = IdmActions.OpenIdmWindow(LiveMonitor, snap.Env.ExePath, req.TaskId);
                return new OutboundMessage { Type = "response", RequestId = req.RequestId, Ok = ok, Code = code, Message = msg };
            }

            case "resume_task":
            case "pause_task":
            {
                if (!req.TaskId.HasValue)
                    return ErrorResponse(req.RequestId, "err_missing_param", "Missing taskId");

                bool pause = action == "pause_task";
                var result = IdmActions.SetPaused(RegistryReader, LiveMonitor, req.TaskId.Value, pause);
                var snapshot = CaptureSnapshot(maxCompletedTasks: 300);
                var state = snapshot.Tasks.FirstOrDefault(task => task.Id == req.TaskId.Value)?.State;
                if (result.Ok && state != (pause ? "paused" : "downloading"))
                    result = (false, "err_task_state_changed", "Task state changed. Check the refreshed list.");

                return new OutboundMessage
                {
                    Type = "response",
                    RequestId = req.RequestId,
                    Ok = result.Ok,
                    Code = result.Code,
                    Message = result.Message,
                    Snapshot = snapshot
                };
            }

            case "add_download":
            {
                var snap = CaptureSnapshot(maxCompletedTasks: 1);
                (bool ok, string code, string msg) = IdmActions.AddDownload(
                    req.Url,
                    req.Referer,
                    req.FileName,
                    req.Cookies,
                    req.UserAgent,
                    req.Silent ?? false,
                    snap.Env.ExePath);
                return new OutboundMessage { Type = "response", RequestId = req.RequestId, Ok = ok, Code = code, Message = msg };
            }

            default:
                return ErrorResponse(req.RequestId, "err_unknown_action", $"Unknown action: {req.Action}");
        }
    }

    private static OutboundMessage ErrorResponse(string? requestId, string code, string message) => new()
    {
        Type = "response",
        RequestId = requestId,
        Ok = false,
        Code = code,
        Message = message
    };

    private static IdmSnapshot CaptureSnapshot(int maxCompletedTasks)
    {
        lock (EngineLock)
        {
            try
            {
                var (env, tasks, completedRegIds) = RegistryReader.ReadRegistryState();
                var probe = LiveMonitor.ProbeLiveIdm(completedRegIds);
                LiveMonitor.MergeLiveState(env, tasks, probe.IsRunning, probe.Rows, probe.ActiveDialogTitles, RegistryReader);

                if (tasks.Count > maxCompletedTasks)
                {
                    var trimmed = new List<IdmTaskItem>(maxCompletedTasks + 16);
                    int completedKept = 0;
                    foreach (var t in tasks)
                    {
                        if (t.State != "completed")
                        {
                            trimmed.Add(t);
                        }
                        else if (completedKept < maxCompletedTasks)
                        {
                            trimmed.Add(t);
                            completedKept++;
                        }
                    }
                    tasks = trimmed;
                }

                return new IdmSnapshot
                {
                    Ok = true,
                    Timestamp = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(),
                    Env = env,
                    Tasks = tasks
                };
            }
            catch (Exception ex)
            {
                return new IdmSnapshot
                {
                    Ok = false,
                    Timestamp = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(),
                    Error = ex.Message
                };
            }
        }
    }

    private static Dictionary<int, string> BuildStateMap(List<IdmTaskItem> tasks)
    {
        var map = new Dictionary<int, string>(tasks.Count);
        foreach (var t in tasks)
        {
            map[t.Id] = t.State;
        }
        return map;
    }

    private static List<(string EventType, IdmTaskItem Task)> DetectLifecycleEvents(
        List<IdmTaskItem> currentTasks,
        ref int seenMaxId,
        Dictionary<int, string> prevStates)
    {
        var events = new List<(string, IdmTaskItem)>();
        int newMax = seenMaxId;

        for (int i = currentTasks.Count - 1; i >= 0; i--)
        {
            var t = currentTasks[i];
            if (t.Id > seenMaxId)
            {
                if (t.Id > newMax) newMax = t.Id;
                events.Add(("task_added", t));
                if (t.State == "completed")
                {
                    events.Add(("task_completed", t));
                }
            }
            else if (prevStates.TryGetValue(t.Id, out string? oldState) && oldState != t.State)
            {
                if (t.State == "completed")
                {
                    events.Add(("task_completed", t));
                }
                else if (t.State == "downloading" && oldState != "downloading")
                {
                    events.Add(("task_resumed", t));
                }
            }
        }

        seenMaxId = newMax;
        return events;
    }

    private static string ComputeFingerprint(IdmSnapshot snap)
    {
        var sb = new StringBuilder(512);
        sb.Append(snap.Env.Running ? '1' : '0').Append('|')
          .Append(snap.Env.MaxId).Append('|')
          .Append(snap.Env.TotalCount).Append('|')
          .Append(snap.Env.ActiveCount).Append('|')
          .Append(snap.Env.IncompleteCount).Append(';');

        int count = Math.Min(snap.Tasks.Count, 40);
        for (int i = 0; i < count; i++)
        {
            var t = snap.Tasks[i];
            sb.Append(t.Id).Append(':')
              .Append(t.State).Append(':')
              .Append(t.Progress.ToString("0.##")).Append(':')
              .Append(t.DownloadedBytes).Append(':')
              .Append(t.LiveSpeedText).Append(':')
              .Append(t.EtaText).Append(':')
              .Append(t.FileExists ? '1' : '0').Append(':')
              .Append(t.FileName).Append(';');
        }
        return sb.ToString();
    }

    private static async Task<ClientRequest?> ReadNativeMessageAsync(Stream stdin, CancellationToken ct)
    {
        byte[] lenBytes = new byte[4];
        int read = await ReadExactAsync(stdin, lenBytes, 4, ct);
        if (read == 0) return null;
        if (read < 4) return null;

        int msgLen = BitConverter.ToInt32(lenBytes, 0);
        if (msgLen <= 0 || msgLen > 4 * 1024 * 1024)
        {
            return null;
        }

        byte[] payload = new byte[msgLen];
        int bodyRead = await ReadExactAsync(stdin, payload, msgLen, ct);
        if (bodyRead < msgLen) return null;

        return JsonSerializer.Deserialize(payload, WireJsonCtx.ClientRequest);
    }

    private static async Task<int> ReadExactAsync(Stream stream, byte[] buffer, int count, CancellationToken ct)
    {
        int offset = 0;
        while (offset < count)
        {
            int n = await stream.ReadAsync(buffer.AsMemory(offset, count - offset), ct);
            if (n == 0) return offset;
            offset += n;
        }
        return offset;
    }

    private static void WriteNativeMessage(Stream stdout, OutboundMessage message)
    {
        byte[] utf8 = JsonSerializer.SerializeToUtf8Bytes(message, WireJsonCtx.OutboundMessage);
        byte[] lenPrefix = BitConverter.GetBytes(utf8.Length);

        lock (StdoutLock)
        {
            stdout.Write(lenPrefix, 0, 4);
            stdout.Write(utf8, 0, utf8.Length);
            stdout.Flush();
        }
    }

    private static bool HasFlag(string[] args, params string[] flags)
    {
        foreach (var arg in args)
        {
            foreach (var f in flags)
            {
                if (arg.Equals(f, StringComparison.OrdinalIgnoreCase)) return true;
            }
        }
        return false;
    }

    private static List<string> ParseOptionValues(string[] args, string optionName)
    {
        var values = new List<string>();
        for (int i = 0; i < args.Length; i++)
        {
            if (args[i].Equals(optionName, StringComparison.OrdinalIgnoreCase) && i + 1 < args.Length)
            {
                values.Add(args[++i]);
            }
            else if (args[i].StartsWith(optionName + "=", StringComparison.OrdinalIgnoreCase))
            {
                values.Add(args[i][(optionName.Length + 1)..]);
            }
        }
        return values;
    }

    private static void PrintHelp()
    {
        Console.WriteLine($"IDM Download Bridge Native Messaging Host v{HostConstants.HostVersion}");
        Console.WriteLine();
        Console.WriteLine("Usage:");
        Console.WriteLine("  idm-bridge-host.exe --install [--ext-id <id>]   Register Native Messaging Host in HKCU");
        Console.WriteLine("  idm-bridge-host.exe --uninstall                 Remove Native Messaging Host registration");
        Console.WriteLine("  idm-bridge-host.exe --doctor                    Print IDM & browser registration diagnostics");
        Console.WriteLine("  idm-bridge-host.exe --cli-snapshot              Dump current IDM queue snapshot as JSON");
        Console.WriteLine("  idm-bridge-host.exe --version                   Print host version");
        Console.WriteLine("  idm-bridge-host.exe --help                      Show this help message");
    }
}
