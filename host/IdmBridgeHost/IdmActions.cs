using System.Diagnostics;
using System.Diagnostics.CodeAnalysis;
using System.Runtime.InteropServices;

namespace IdmBridgeHost;

public static class IdmActions
{
    private const int SW_SHOW = 5;
    private const int SW_RESTORE = 9;
    private const uint WM_COMMAND = 0x0111;
    private const int IDM_CMD_STOP_DOWNLOAD = 32774;
    private const int IDM_CMD_DOWNLOAD_NOW = 32776;

    private const uint LVM_GETSELECTEDCOUNT = 0x1032;
    private const uint LVM_GETITEMSTATE = 0x102C;
    private const uint LVM_GETITEMCOUNT = 0x1004;
    private const uint LVM_ENSUREVISIBLE = 0x1013;
    private const uint LVM_SETITEMSTATE = 0x102B;
    private const uint LVM_GETITEMW = 0x104B;
    private const uint LVIF_PARAM = 0x0004;
    private const uint LVIS_FOCUSED = 0x0001;
    private const uint LVIS_SELECTED = 0x0002;

    private const uint PROCESS_ACCESS = 0x0438;
    private const uint MEM_COMMIT_RESERVE = 0x3000;
    private const uint MEM_RELEASE = 0x8000;
    private const uint PAGE_READWRITE = 0x04;

    [DllImport("user32.dll")]
    private static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

    [DllImport("user32.dll")]
    private static extern bool SetForegroundWindow(IntPtr hWnd);

    [DllImport("user32.dll")]
    private static extern bool IsIconic(IntPtr hWnd);

    [DllImport("user32.dll")]
    private static extern IntPtr SendMessage(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam);

    [DllImport("user32.dll")]
    private static extern bool PostMessage(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam);

    [DllImport("kernel32.dll")]
    private static extern IntPtr OpenProcess(uint dwDesiredAccess, bool bInheritHandle, uint dwProcessId);

    [DllImport("kernel32.dll")]
    private static extern IntPtr VirtualAllocEx(IntPtr hProcess, IntPtr lpAddress, uint dwSize, uint flAllocationType, uint flProtect);

    [DllImport("kernel32.dll")]
    private static extern bool VirtualFreeEx(IntPtr hProcess, IntPtr lpAddress, uint dwSize, uint dwFreeType);

    [DllImport("kernel32.dll")]
    private static extern bool WriteProcessMemory(IntPtr hProcess, IntPtr lpBaseAddress, byte[] lpBuffer, uint nSize, out IntPtr lpNumberOfBytesWritten);

    [DllImport("kernel32.dll")]
    private static extern bool ReadProcessMemory(IntPtr hProcess, IntPtr lpBaseAddress, byte[] lpBuffer, uint nSize, out IntPtr lpNumberOfBytesRead);

    [DllImport("kernel32.dll")]
    private static extern bool CloseHandle(IntPtr hObject);

    [DllImport("kernel32.dll")]
    private static extern bool IsWow64Process(IntPtr hProcess, out bool wow64Process);

    public static (bool Ok, string Code, string Message) OpenFile(IdmRegistryReader reader, int taskId)
    {
        var task = reader.ReadSingleTask(taskId);
        if (task is null)
            return (false, "err_task_not_found", $"Task #{taskId} not found");

        if (string.IsNullOrWhiteSpace(task.SavePath) || !Path.IsPathRooted(task.SavePath) || !File.Exists(task.SavePath))
            return (false, "err_file_missing", "Target file does not exist");

        try
        {
            Process.Start(new ProcessStartInfo
            {
                FileName = Path.GetFullPath(task.SavePath),
                UseShellExecute = true
            });
            return (true, "file_opened", "Opened file");
        }
        catch (Exception ex)
        {
            return (false, "err_open_failed", ex.Message);
        }
    }

    public static (bool Ok, string Code, string Message) RevealFile(IdmRegistryReader reader, int taskId, string defaultSaveDir)
    {
        var task = reader.ReadSingleTask(taskId);
        if (task is null)
            return (false, "err_task_not_found", $"Task #{taskId} not found");

        try
        {
            if (!string.IsNullOrWhiteSpace(task.SavePath) && Path.IsPathRooted(task.SavePath) && File.Exists(task.SavePath))
            {
                string fullFile = Path.GetFullPath(task.SavePath);
                Process.Start(new ProcessStartInfo
                {
                    FileName = "explorer.exe",
                    Arguments = $"/select,\"{fullFile}\"",
                    UseShellExecute = true
                });
                return (true, "file_revealed", "Revealed in Explorer");
            }

            string? folder = !string.IsNullOrWhiteSpace(task.SavePath) && Path.IsPathRooted(task.SavePath)
                ? Path.GetDirectoryName(task.SavePath)
                : null;

            if (!string.IsNullOrWhiteSpace(folder) && Directory.Exists(folder))
            {
                Process.Start(new ProcessStartInfo
                {
                    FileName = "explorer.exe",
                    Arguments = $"\"{Path.GetFullPath(folder)}\"",
                    UseShellExecute = true
                });
                return (true, "parent_folder_opened", "Opened target folder");
            }

            if (!string.IsNullOrWhiteSpace(defaultSaveDir) && Path.IsPathRooted(defaultSaveDir) && Directory.Exists(defaultSaveDir))
            {
                Process.Start(new ProcessStartInfo
                {
                    FileName = "explorer.exe",
                    Arguments = $"\"{Path.GetFullPath(defaultSaveDir)}\"",
                    UseShellExecute = true
                });
                return (true, "default_folder_opened", "Opened default folder");
            }

            return (false, "err_dir_missing", "Save directory does not exist");
        }
        catch (Exception ex)
        {
            return (false, "err_open_failed", ex.Message);
        }
    }

    public static (bool Ok, string Code, string Message) OpenSaveFolder(string defaultSaveDir)
    {
        if (string.IsNullOrWhiteSpace(defaultSaveDir) || !Path.IsPathRooted(defaultSaveDir) || !Directory.Exists(defaultSaveDir))
            return (false, "err_dir_missing", "Default save directory does not exist");

        try
        {
            Process.Start(new ProcessStartInfo
            {
                FileName = "explorer.exe",
                Arguments = $"\"{Path.GetFullPath(defaultSaveDir)}\"",
                UseShellExecute = true
            });
            return (true, "default_folder_opened", "Opened IDM download folder");
        }
        catch (Exception ex)
        {
            return (false, "err_open_failed", ex.Message);
        }
    }

    public static (bool Ok, string Code, string Message) OpenIdmWindow(
        IdmLiveMonitor monitor,
        string exePath,
        int? selectTaskId = null)
    {
        var probe = monitor.ProbeLiveIdm();
        if (probe.MainWnd != IntPtr.Zero)
        {
            if (selectTaskId.HasValue && probe.ListViewHwnd != IntPtr.Zero && probe.Pid > 0)
            {
                TrySelectTaskRowInListView(probe.Pid, probe.ListViewHwnd, selectTaskId.Value);
            }

            ShowWindow(probe.MainWnd, IsIconic(probe.MainWnd) ? SW_RESTORE : SW_SHOW);
            SetForegroundWindow(probe.MainWnd);
            return (true, selectTaskId.HasValue ? "idm_task_selected" : "idm_focused", "Focused IDM");
        }

        if (!string.IsNullOrWhiteSpace(exePath) && Path.IsPathRooted(exePath) && File.Exists(exePath))
        {
            try
            {
                Process.Start(new ProcessStartInfo
                {
                    FileName = Path.GetFullPath(exePath),
                    UseShellExecute = true
                });
                return (true, "idm_launched", "Launched IDM");
            }
            catch (Exception ex)
            {
                return (false, "err_idm_launch_failed", ex.Message);
            }
        }

        return (false, "err_idm_not_found", "IDMan.exe not found");
    }

    [UnconditionalSuppressMessage("Trimming", "IL2072", Justification = "Late-bound COM IDispatch InvokeMember on runtime-created __ComObject.")]
    [UnconditionalSuppressMessage("Trimming", "IL2075", Justification = "Type returned by GetTypeFromProgID is a runtime COM RCW invoked via IDispatch.")]
    public static (bool Ok, string Code, string Message) AddDownload(
        string? url,
        string? referer,
        string? fileName,
        string? cookies,
        string? userAgent,
        bool silent,
        string exePath)
    {
        if (string.IsNullOrWhiteSpace(url))
            return (false, "err_empty_url", "Download URL is empty");

        string cleanUrl = url.Trim();
        if (!Uri.TryCreate(cleanUrl, UriKind.Absolute, out var uri) ||
            (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps && uri.Scheme != Uri.UriSchemeFtp))
        {
            return (false, "err_invalid_url", "Only http / https / ftp URLs are supported");
        }

        // Sanitize optional fileName to prevent path traversal or CLI flag injection
        string safeFileName = SanitizeSuggestedFileName(fileName);

        // 1. Try IDM official COM Link Transmitter (preserves Referer, Cookies, UserAgent)
        try
        {
            Type? comType = Type.GetTypeFromProgID("IDMan.CIDMLinkTransmitter");
            if (comType is not null)
            {
                object? instance = Activator.CreateInstance(comType);
                if (instance is not null)
                {
                    int flags = silent ? 1 : 0;
                    object?[] args =
                    [
                        cleanUrl,
                        referer ?? string.Empty,
                        cookies ?? string.Empty,
                        string.Empty,
                        string.Empty,
                        string.Empty,
                        string.Empty,
                        safeFileName,
                        flags
                    ];
                    comType.InvokeMember(
                        "SendLinkToIDM",
                        System.Reflection.BindingFlags.InvokeMethod,
                        null,
                        instance,
                        args);
                    Marshal.FinalReleaseComObject(instance);
                    return (true, silent ? "download_sent_silent" : "download_sent", "Sent to IDM");
                }
            }
        }
        catch
        {
            // Fall back to CLI invocation
        }

        // 2. Fallback: IDMan.exe CLI (/d URL [/n] [/f filename])
        if (!string.IsNullOrWhiteSpace(exePath) && Path.IsPathRooted(exePath) && File.Exists(exePath))
        {
            try
            {
                var psi = new ProcessStartInfo
                {
                    FileName = Path.GetFullPath(exePath),
                    UseShellExecute = false,
                    CreateNoWindow = true
                };
                psi.ArgumentList.Add("/d");
                psi.ArgumentList.Add(cleanUrl);
                if (silent)
                {
                    psi.ArgumentList.Add("/n");
                }
                if (!string.IsNullOrWhiteSpace(safeFileName))
                {
                    psi.ArgumentList.Add("/f");
                    psi.ArgumentList.Add(safeFileName);
                }
                Process.Start(psi);
                return (true, silent ? "download_sent_silent" : "download_sent", "Sent to IDM via CLI");
            }
            catch (Exception ex)
            {
                return (false, "err_idm_launch_failed", ex.Message);
            }
        }

        return (false, "err_idm_not_found", "IDM COM / EXE not found");
    }

    private static string SanitizeSuggestedFileName(string? fileName)
    {
        if (string.IsNullOrWhiteSpace(fileName)) return string.Empty;
        string name = Path.GetFileName(fileName.Trim()).TrimStart('/', '-').Trim();
        if (string.IsNullOrWhiteSpace(name)) return string.Empty;

        char[] invalid = Path.GetInvalidFileNameChars();
        if (name.IndexOfAny(invalid) >= 0)
        {
            var chars = name.Select(c => invalid.Contains(c) ? '_' : c).ToArray();
            name = new string(chars);
        }
        return name;
    }

    public static (bool Ok, string Code, string Message) SetPaused(
        IdmRegistryReader reader, IdmLiveMonitor monitor, int taskId, bool pause)
    {
        var probe = monitor.ProbeLiveIdm();
        if (probe.MainWnd == IntPtr.Zero || probe.ListViewHwnd == IntPtr.Zero || probe.Pid == 0)
            return (false, "err_idm_not_running", "IDM is not currently running");

        var before = reader.ReadSingleTask(taskId);
        if (before is null || !probe.Rows.ContainsKey(taskId))
            return (false, "err_task_not_found", $"Task #{taskId} not found in IDM list");

        // Never issue a toggle against stale UI state or re-submit the URL as a new task.
        if (before.RawRegStatus == 3 || (pause ? before.RawRegStatus != 1 : before.RawRegStatus == 1))
            return (false, "err_task_state_changed", "Task state changed. Check the refreshed list.");

        if (!TrySelectTaskRowInListView(probe.Pid, probe.ListViewHwnd, taskId))
            return (false, "err_task_not_found", $"Could not select task #{taskId}");

        int command = pause ? IDM_CMD_STOP_DOWNLOAD : IDM_CMD_DOWNLOAD_NOW;
        if (!PostMessage(probe.MainWnd, WM_COMMAND, (IntPtr)command, IntPtr.Zero))
            return (false, "err_control_failed", "Could not send the command to IDM");

        // Posting the menu command is asynchronous. Confirm the original ID, not
        // the current selection, and stay within the extension's six-second RPC timeout.
        var timer = Stopwatch.StartNew();
        while (timer.ElapsedMilliseconds < 3000)
        {
            Thread.Sleep(100);
            var current = reader.ReadSingleTask(taskId);
            if (current is null || current.RawRegStatus == 3)
                return (false, "err_task_state_changed", "Task state changed. Check the refreshed list.");
            if (pause && current.RawRegStatus == 2)
                return (true, "task_paused", $"Paused task #{taskId} in IDM");
            if (!pause && current.RawRegStatus == 1)
                return (true, "task_resumed", $"Resumed task #{taskId} in IDM");
        }

        return (false, "err_control_failed", "IDM did not confirm the change. Check the task in IDM.");
    }

    private static bool TrySelectTaskRowInListView(uint pid, IntPtr hLv, int targetTaskId)
    {
        int rows = SendMessage(hLv, LVM_GETITEMCOUNT, IntPtr.Zero, IntPtr.Zero).ToInt32();
        if (rows <= 0) return false;

        IntPtr hProc = OpenProcess(PROCESS_ACCESS, false, pid);
        if (hProc == IntPtr.Zero) return false;

        try
        {
            bool is32 = !Environment.Is64BitOperatingSystem
                || (IsWow64Process(hProc, out bool wow64) && wow64);
            int structSize = is32 ? 60 : 88;
            int lParamOffset = is32 ? 32 : 40;

            IntPtr mem = VirtualAllocEx(hProc, IntPtr.Zero, 256, MEM_COMMIT_RESERVE, PAGE_READWRITE);
            if (mem == IntPtr.Zero) return false;

            try
            {
                byte[] buf = new byte[structSize];
                int matchedRow = -1;
                for (int r = 0; r < rows; r++)
                {
                    Array.Clear(buf, 0, buf.Length);
                    BitConverter.GetBytes(LVIF_PARAM).CopyTo(buf, 0);
                    BitConverter.GetBytes(r).CopyTo(buf, 4);
                    if (!WriteProcessMemory(hProc, mem, buf, (uint)structSize, out _) ||
                        SendMessage(hLv, LVM_GETITEMW, IntPtr.Zero, mem) == IntPtr.Zero ||
                        !ReadProcessMemory(hProc, mem, buf, (uint)structSize, out _))
                        return false;
                    if (BitConverter.ToInt32(buf, lParamOffset) == targetTaskId)
                    {
                        matchedRow = r;
                        break;
                    }
                }

                if (matchedRow >= 0)
                {
                    Array.Clear(buf, 0, buf.Length);
                    BitConverter.GetBytes(0u).CopyTo(buf, 12);
                    BitConverter.GetBytes(LVIS_SELECTED | LVIS_FOCUSED).CopyTo(buf, 16);
                    if (!WriteProcessMemory(hProc, mem, buf, (uint)structSize, out _) ||
                        SendMessage(hLv, LVM_SETITEMSTATE, (IntPtr)(-1), mem) == IntPtr.Zero)
                        return false;

                    BitConverter.GetBytes(LVIS_SELECTED | LVIS_FOCUSED).CopyTo(buf, 12);
                    BitConverter.GetBytes(LVIS_SELECTED | LVIS_FOCUSED).CopyTo(buf, 16);
                    if (!WriteProcessMemory(hProc, mem, buf, (uint)structSize, out _) ||
                        SendMessage(hLv, LVM_SETITEMSTATE, (IntPtr)matchedRow, mem) == IntPtr.Zero ||
                        SendMessage(hLv, LVM_GETSELECTEDCOUNT, IntPtr.Zero, IntPtr.Zero).ToInt32() != 1 ||
                        SendMessage(hLv, LVM_GETITEMSTATE, (IntPtr)matchedRow, (IntPtr)LVIS_SELECTED) == IntPtr.Zero)
                        return false;
                    SendMessage(hLv, LVM_ENSUREVISIBLE, (IntPtr)matchedRow, IntPtr.Zero);
                    return true;
                }
                return false;
            }
            finally
            {
                VirtualFreeEx(hProc, mem, 0, MEM_RELEASE);
            }
        }
        finally
        {
            CloseHandle(hProc);
        }
    }
}
