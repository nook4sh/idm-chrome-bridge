using System.Diagnostics;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;

namespace IdmBridgeHost;

public sealed class IdmLiveMonitor
{
    private const uint PROCESS_ACCESS = 0x0438; // VM_OPERATION | VM_READ | VM_WRITE | QUERY_INFORMATION
    private const uint MEM_COMMIT_RESERVE = 0x3000;
    private const uint MEM_RELEASE = 0x8000;
    private const uint PAGE_READWRITE = 0x04;

    private const uint LVM_GETITEMCOUNT = 0x1004;
    private const uint LVM_GETITEMW = 0x104B;
    private const uint LVM_GETITEMTEXTW = 0x1073;
    private const uint LVIF_TEXT = 0x0001;
    private const uint LVIF_PARAM = 0x0004;

    private readonly Dictionary<int, (long Bytes, long TickMs)> _diskSamples = new();

    public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

    [DllImport("user32.dll")]
    private static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

    [DllImport("user32.dll")]
    private static extern bool EnumChildWindows(IntPtr hWndParent, EnumWindowsProc lpEnumFunc, IntPtr lParam);

    [DllImport("user32.dll")]
    private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetClassName(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);

    [DllImport("user32.dll")]
    private static extern IntPtr GetDlgItem(IntPtr hDlg, int nIDDlgItem);

    [DllImport("user32.dll")]
    private static extern IntPtr SendMessage(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam);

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

    public (bool IsRunning, IntPtr MainWnd, IntPtr ListViewHwnd, uint Pid, Dictionary<int, LiveListViewRow> Rows, List<string> ActiveDialogTitles)
        ProbeLiveIdm(IReadOnlySet<int>? completedRegIds = null)
    {
        var rows = new Dictionary<int, LiveListViewRow>();
        var activeDialogs = new List<string>();

        Process[] procs = Process.GetProcessesByName("IDMan");
        if (procs.Length == 0)
        {
            return (false, IntPtr.Zero, IntPtr.Zero, 0, rows, activeDialogs);
        }

        uint pid = (uint)procs[0].Id;
        foreach (var p in procs) p.Dispose();

        IntPtr mainWnd = IntPtr.Zero;
        EnumWindows((hWnd, _) =>
        {
            GetWindowThreadProcessId(hWnd, out uint wpid);
            if (wpid != pid) return true;

            string cls = GetWindowClass(hWnd);
            if (cls == "#32770")
            {
                string title = GetWindowTitle(hWnd);
                if (title.StartsWith("Internet Download Manager", StringComparison.OrdinalIgnoreCase))
                {
                    mainWnd = hWnd;
                }
                else if (!string.IsNullOrWhiteSpace(title)
                         && !title.StartsWith("IDM drop target", StringComparison.OrdinalIgnoreCase))
                {
                    activeDialogs.Add(title);
                }
            }
            return true;
        }, IntPtr.Zero);

        if (mainWnd == IntPtr.Zero)
        {
            return (true, IntPtr.Zero, IntPtr.Zero, pid, rows, activeDialogs);
        }

        IntPtr hLv = GetDlgItem(mainWnd, 1002);
        if (hLv == IntPtr.Zero)
        {
            EnumChildWindows(mainWnd, (ch, _) =>
            {
                if (GetWindowClass(ch) == "SysListView32")
                {
                    hLv = ch;
                    return false;
                }
                return true;
            }, IntPtr.Zero);
        }

        if (hLv == IntPtr.Zero)
        {
            return (true, mainWnd, IntPtr.Zero, pid, rows, activeDialogs);
        }

        ReadListViewRows(pid, hLv, completedRegIds, rows);
        return (true, mainWnd, hLv, pid, rows, activeDialogs);
    }

    public void MergeLiveState(
        IdmEnvironmentInfo env,
        List<IdmTaskItem> tasks,
        bool isRunning,
        Dictionary<int, LiveListViewRow> liveRows,
        List<string> activeDialogTitles,
        IdmRegistryReader registryReader)
    {
        env.Running = isRunning;
        long nowMs = Environment.TickCount64;
        int activeCount = 0;
        int incompleteCount = 0;

        var seenIds = new HashSet<int>(tasks.Count);

        foreach (var item in tasks)
        {
            seenIds.Add(item.Id);
            liveRows.TryGetValue(item.Id, out var lvRow);

            // Detect if a previously completed task was restarted in IDM
            if (item.RawRegStatus == 3 && lvRow is not null
                && !string.IsNullOrWhiteSpace(lvRow.StatusText)
                && !IsCompleteStatusText(lvRow.StatusText))
            {
                registryReader.InvalidateCache(item.Id);
                item.RawRegStatus = 0;
            }

            if (item.RawRegStatus == 3 || (lvRow is not null && IsCompleteStatusText(lvRow.StatusText)))
            {
                item.State = "completed";
                item.Progress = 100.0;
                if (item.TotalBytes > 0) item.DownloadedBytes = item.TotalBytes;
                item.StatusText = "Completed";
                item.LiveSpeedText = string.Empty;
                item.EtaText = string.Empty;
                _diskSamples.Remove(item.Id);
                continue;
            }

            var (diskBytes, diskRecentlyModified) = MeasureTempChunkBytes(item.TempDir);
            long diskSpeedBps = ComputeDiskDeltaSpeed(item.Id, diskBytes, nowMs);

            if (diskBytes > item.DownloadedBytes)
            {
                item.DownloadedBytes = item.TotalBytes > 0 ? Math.Min(item.TotalBytes, diskBytes) : diskBytes;
            }

            string lvStatus = lvRow?.StatusText?.Trim() ?? string.Empty;
            string lvRate = lvRow?.TransferRateText?.Trim() ?? string.Empty;
            string lvLeft = lvRow?.TimeLeftText?.Trim() ?? string.Empty;

            if (!string.IsNullOrWhiteSpace(lvRow?.FileName) && item.FileName.StartsWith("download_", StringComparison.Ordinal))
            {
                item.FileName = lvRow.FileName.Trim();
            }

            if (item.TotalBytes <= 0 && !string.IsNullOrWhiteSpace(lvRow?.SizeText))
            {
                long parsedSize = ParseHumanBytes(lvRow.SizeText);
                if (parsedSize > 0) item.TotalBytes = parsedSize;
            }

            double? lvPct = TryParsePercentage(lvStatus);
            if (lvPct.HasValue)
            {
                item.Progress = Math.Round(Math.Clamp(lvPct.Value, 0.0, 100.0), 2);
                if (item.TotalBytes > 0)
                {
                    long estBytes = (long)Math.Round(item.TotalBytes * (item.Progress / 100.0));
                    if (estBytes > item.DownloadedBytes)
                    {
                        item.DownloadedBytes = Math.Min(item.TotalBytes, estBytes);
                    }
                }
            }
            else if (item.TotalBytes > 0)
            {
                item.Progress = Math.Round(Math.Clamp(item.DownloadedBytes * 100.0 / item.TotalBytes, 0.0, 100.0), 2);
            }

            long parsedRate = ParseSpeedBytesPerSec(lvRate);
            bool isActivePhase = IsActivePhaseStatus(lvStatus);
            bool hasMatchingProgressWnd = isRunning && activeDialogTitles.Any(t =>
                !string.IsNullOrWhiteSpace(item.FileName) &&
                t.Contains(item.FileName, StringComparison.OrdinalIgnoreCase));
            bool hasLiveDiskFlow = isRunning && (diskSpeedBps > 0 || diskRecentlyModified);

            // A paused dialog stays open. The last disk write can also remain "recent"
            // for several polls. Neither is evidence against a recorded stop or failure.
            bool failed = IsErrorStatus(lvStatus) ||
                (item.RawRegStatus == 0 && IsErrorStatus(item.LastResult));
            if (!item.HasStoppedResult && !failed && isRunning &&
                (parsedRate > 0 || isActivePhase || hasMatchingProgressWnd || hasLiveDiskFlow))
            {
                item.State = "downloading";
                item.LiveSpeedText = lvRate;
                item.EtaText = lvLeft;
                item.SpeedBytesPerSec = parsedRate > 0 ? parsedRate : diskSpeedBps;
                item.StatusText = !string.IsNullOrWhiteSpace(lvStatus)
                    ? lvStatus
                    : (item.Progress > 0 ? $"{item.Progress:0.##}%" : "Downloading...");
                activeCount++;
                incompleteCount++;
            }
            else if (failed)
            {
                item.State = "error";
                item.StatusText = "Error";
                item.LiveSpeedText = string.Empty;
                item.EtaText = string.Empty;
                item.SpeedBytesPerSec = 0;
                incompleteCount++;
            }
            else if (!item.HasStoppedResult && item.InQueue && item.DownloadedBytes == 0 && string.IsNullOrWhiteSpace(item.LastResult))
            {
                item.State = "queued";
                item.StatusText = "Queued";
                item.LiveSpeedText = string.Empty;
                item.EtaText = string.Empty;
                item.SpeedBytesPerSec = 0;
                incompleteCount++;
            }
            else
            {
                item.State = "paused";
                // IDM also writes "cancelled by user" for its own Pause button.
                if (item.RawRegStatus == 2) item.LastResult = string.Empty;
                item.StatusText = item.Progress > 0 ? $"Paused ({item.Progress:0.##}%)" : "Paused";
                item.LiveSpeedText = string.Empty;
                item.EtaText = string.Empty;
                item.SpeedBytesPerSec = 0;
                incompleteCount++;
            }
        }

        // Surface brand-new live ListView rows not yet flushed to Registry
        foreach (var kv in liveRows)
        {
            if (seenIds.Contains(kv.Key)) continue;
            var row = kv.Value;
            bool done = IsCompleteStatusText(row.StatusText);
            long total = ParseHumanBytes(row.SizeText);
            double pct = done ? 100.0 : (TryParsePercentage(row.StatusText) ?? 0.0);
            long dl = total > 0 ? (long)Math.Round(total * pct / 100.0) : 0;
            long speedBps = ParseSpeedBytesPerSec(row.TransferRateText);
            bool active = !done && (!string.IsNullOrWhiteSpace(row.TransferRateText) || IsActivePhaseStatus(row.StatusText));

            string transientName = string.IsNullOrWhiteSpace(row.FileName) ? $"download_{row.TaskId}" : row.FileName;
            string catKey = IdmRegistryReader.InferCategoryKeyFromExtension(transientName);

            var transientItem = new IdmTaskItem
            {
                Id = row.TaskId,
                FileName = transientName,
                CategoryKey = catKey,
                CategoryName = catKey,
                State = done ? "completed" : (active ? "downloading" : "paused"),
                StatusText = done ? "Completed" : (string.IsNullOrWhiteSpace(row.StatusText) ? "Starting..." : row.StatusText),
                TotalBytes = total,
                DownloadedBytes = dl,
                Progress = pct,
                SpeedBytesPerSec = speedBps,
                LiveSpeedText = row.TransferRateText,
                EtaText = active ? row.TimeLeftText : string.Empty,
                AddedAt = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(),
                FromChrome = true,
                FromBrowser = true,
                SourceBrowser = "Chrome"
            };

            tasks.Insert(0, transientItem);
            if (active) activeCount++;
            if (!done) incompleteCount++;
        }

        env.TotalCount = tasks.Count;
        env.ActiveCount = activeCount;
        env.IncompleteCount = incompleteCount;
    }

    private static void ReadListViewRows(
        uint pid,
        IntPtr hLv,
        IReadOnlySet<int>? completedRegIds,
        Dictionary<int, LiveListViewRow> output)
    {
        int rowCount = SendMessage(hLv, LVM_GETITEMCOUNT, IntPtr.Zero, IntPtr.Zero).ToInt32();
        if (rowCount <= 0) return;

        IntPtr hProc = OpenProcess(PROCESS_ACCESS, false, pid);
        if (hProc == IntPtr.Zero) return;

        try
        {
            bool is32BitTarget = !Environment.Is64BitOperatingSystem
                || (IsWow64Process(hProc, out bool wow64) && wow64);

            IntPtr remoteMem = VirtualAllocEx(hProc, IntPtr.Zero, 2048, MEM_COMMIT_RESERVE, PAGE_READWRITE);
            if (remoteMem == IntPtr.Zero) return;

            try
            {
                IntPtr remoteTextBuf = IntPtr.Add(remoteMem, 256);
                int lvStructSize = is32BitTarget ? 60 : 88;
                int pszTextOffset = is32BitTarget ? 20 : 24;
                int cchMaxOffset = is32BitTarget ? 24 : 32;
                int lParamOffset = is32BitTarget ? 32 : 40;

                byte[] lvBuf = new byte[lvStructSize];
                int recentStartRow = Math.Max(0, rowCount - 15);

                for (int r = 0; r < rowCount; r++)
                {
                    Array.Clear(lvBuf, 0, lvBuf.Length);
                    BitConverter.GetBytes(LVIF_PARAM).CopyTo(lvBuf, 0);
                    BitConverter.GetBytes(r).CopyTo(lvBuf, 4);

                    if (!WriteProcessMemory(hProc, remoteMem, lvBuf, (uint)lvStructSize, out _))
                        continue;

                    SendMessage(hLv, LVM_GETITEMW, IntPtr.Zero, remoteMem);

                    if (!ReadProcessMemory(hProc, remoteMem, lvBuf, (uint)lvStructSize, out _))
                        continue;

                    int taskId = BitConverter.ToInt32(lvBuf, lParamOffset);
                    if (taskId <= 0) continue;

                    bool skipDetails = completedRegIds is not null
                        && completedRegIds.Contains(taskId)
                        && r < recentStartRow;

                    if (skipDetails) continue;

                    string status = ReadCellText(hProc, hLv, remoteMem, remoteTextBuf, lvBuf, pszTextOffset, cchMaxOffset, is32BitTarget, r, 4);
                    if (completedRegIds is not null && completedRegIds.Contains(taskId) && IsCompleteStatusText(status))
                    {
                        continue;
                    }

                    var row = new LiveListViewRow
                    {
                        TaskId = taskId,
                        RowIndex = r,
                        FileName = ReadCellText(hProc, hLv, remoteMem, remoteTextBuf, lvBuf, pszTextOffset, cchMaxOffset, is32BitTarget, r, 0),
                        QueueText = ReadCellText(hProc, hLv, remoteMem, remoteTextBuf, lvBuf, pszTextOffset, cchMaxOffset, is32BitTarget, r, 2),
                        SizeText = ReadCellText(hProc, hLv, remoteMem, remoteTextBuf, lvBuf, pszTextOffset, cchMaxOffset, is32BitTarget, r, 3),
                        StatusText = status,
                        TimeLeftText = ReadCellText(hProc, hLv, remoteMem, remoteTextBuf, lvBuf, pszTextOffset, cchMaxOffset, is32BitTarget, r, 5),
                        TransferRateText = ReadCellText(hProc, hLv, remoteMem, remoteTextBuf, lvBuf, pszTextOffset, cchMaxOffset, is32BitTarget, r, 6)
                    };
                    output[taskId] = row;
                }
            }
            finally
            {
                VirtualFreeEx(hProc, remoteMem, 0, MEM_RELEASE);
            }
        }
        finally
        {
            CloseHandle(hProc);
        }
    }

    private static string ReadCellText(
        IntPtr hProc,
        IntPtr hLv,
        IntPtr remoteMem,
        IntPtr remoteTextBuf,
        byte[] lvBuf,
        int pszTextOffset,
        int cchMaxOffset,
        bool is32BitTarget,
        int row,
        int col)
    {
        Array.Clear(lvBuf, 0, lvBuf.Length);
        BitConverter.GetBytes(LVIF_TEXT).CopyTo(lvBuf, 0);
        BitConverter.GetBytes(row).CopyTo(lvBuf, 4);
        BitConverter.GetBytes(col).CopyTo(lvBuf, 8);

        if (is32BitTarget)
        {
            BitConverter.GetBytes((uint)remoteTextBuf.ToInt64()).CopyTo(lvBuf, pszTextOffset);
        }
        else
        {
            BitConverter.GetBytes(remoteTextBuf.ToInt64()).CopyTo(lvBuf, pszTextOffset);
        }
        BitConverter.GetBytes(512).CopyTo(lvBuf, cchMaxOffset);

        if (!WriteProcessMemory(hProc, remoteMem, lvBuf, (uint)lvBuf.Length, out _))
            return string.Empty;

        int charLen = SendMessage(hLv, LVM_GETITEMTEXTW, (IntPtr)row, remoteMem).ToInt32();
        if (charLen <= 0 || charLen > 512) return string.Empty;

        byte[] strBytes = new byte[charLen * 2];
        if (!ReadProcessMemory(hProc, remoteTextBuf, strBytes, (uint)strBytes.Length, out _))
            return string.Empty;

        return Encoding.Unicode.GetString(strBytes);
    }

    private static (long TotalChunkBytes, bool RecentlyModified) MeasureTempChunkBytes(string tempDir)
    {
        if (string.IsNullOrWhiteSpace(tempDir) || !Directory.Exists(tempDir))
            return (0L, false);

        try
        {
            long sum = 0;
            bool recent = false;
            DateTime nowUtc = DateTime.UtcNow;
            var dirInfo = new DirectoryInfo(tempDir);
            foreach (var fi in dirInfo.EnumerateFiles())
            {
                if (fi.Extension.Equals(".log", StringComparison.OrdinalIgnoreCase))
                    continue;
                sum += fi.Length;
                if ((nowUtc - fi.LastWriteTimeUtc).TotalSeconds < 2.8)
                {
                    recent = true;
                }
            }
            return (sum, recent);
        }
        catch
        {
            return (0L, false);
        }
    }

    private long ComputeDiskDeltaSpeed(int taskId, long currentBytes, long nowTickMs)
    {
        if (currentBytes <= 0)
        {
            _diskSamples.Remove(taskId);
            return 0L;
        }

        if (_diskSamples.TryGetValue(taskId, out var prev))
        {
            long dtMs = nowTickMs - prev.TickMs;
            long dBytes = currentBytes - prev.Bytes;
            if (dtMs >= 250)
            {
                _diskSamples[taskId] = (currentBytes, nowTickMs);
                if (dBytes > 0 && dtMs < 10_000)
                {
                    return (long)(dBytes * 1000.0 / dtMs);
                }
            }
            return 0L;
        }

        _diskSamples[taskId] = (currentBytes, nowTickMs);
        return 0L;
    }

    private static bool IsCompleteStatusText(string s)
    {
        if (string.IsNullOrWhiteSpace(s)) return false;
        string[] keywords = ["Complete", "Completed", "完成", "完了", "Завершено", "Terminé", "Fertig", "Completado", "완료"];
        foreach (var kw in keywords)
        {
            if (s.Contains(kw, StringComparison.OrdinalIgnoreCase)) return true;
        }
        return false;
    }

    private static bool IsActivePhaseStatus(string s)
    {
        if (string.IsNullOrWhiteSpace(s)) return false;
        string[] keywords =
        [
            "Receiving", "Connecting", "Send", "Request", "Assembl", "Resolv",
            "接收", "连接", "連線", "请求", "請求", "合并", "合併", "正在",
            "受信", "接続", "結合", "Получение", "Соединение"
        ];
        foreach (var kw in keywords)
        {
            if (s.Contains(kw, StringComparison.OrdinalIgnoreCase)) return true;
        }
        return false;
    }

    private static bool IsErrorStatus(string s)
    {
        if (string.IsNullOrWhiteSpace(s)) return false;
        if (s.Contains("Cannot download", StringComparison.OrdinalIgnoreCase) ||
            s.Contains("Cannot connect", StringComparison.OrdinalIgnoreCase) ||
            s.Contains("timed out", StringComparison.OrdinalIgnoreCase) ||
            Regex.IsMatch(s, @"HTTP/\d+(?:\.\d+)?\s+[45]\d\d\b", RegexOptions.IgnoreCase))
            return true;
        string[] keywords = ["Error", "错误", "錯誤", "失败", "失敗", "エラー", "Ошибка", "Erreur", "Fehler", "오류"];
        foreach (var kw in keywords)
        {
            if (s.Contains(kw, StringComparison.OrdinalIgnoreCase)) return true;
        }
        return false;
    }

    private static double? TryParsePercentage(string s)
    {
        if (string.IsNullOrWhiteSpace(s) || !s.Contains('%')) return null;
        var m = Regex.Match(s, @"(\d+(?:[.,]\d+)?)\s*%");
        if (!m.Success) return null;
        string normalized = m.Groups[1].Value.Replace(',', '.');
        if (double.TryParse(normalized, NumberStyles.Float, CultureInfo.InvariantCulture, out double pct))
        {
            return pct;
        }
        return null;
    }

    public static long ParseHumanBytes(string? text)
    {
        if (string.IsNullOrWhiteSpace(text)) return 0L;
        var m = Regex.Match(text, @"(\d+(?:[.,]\d+)?)\s*(B|KB|MB|GB|TB)", RegexOptions.IgnoreCase);
        if (!m.Success) return 0L;
        string normalized = m.Groups[1].Value.Replace(',', '.');
        if (!double.TryParse(normalized, NumberStyles.Float, CultureInfo.InvariantCulture, out double val))
            return 0L;

        return m.Groups[2].Value.ToUpperInvariant() switch
        {
            "TB" => (long)(val * 1024d * 1024d * 1024d * 1024d),
            "GB" => (long)(val * 1024d * 1024d * 1024d),
            "MB" => (long)(val * 1024d * 1024d),
            "KB" => (long)(val * 1024d),
            _ => (long)val
        };
    }

    public static long ParseSpeedBytesPerSec(string? rateText) => ParseHumanBytes(rateText);

    private static string GetWindowTitle(IntPtr hWnd)
    {
        var sb = new StringBuilder(512);
        GetWindowText(hWnd, sb, sb.Capacity);
        return sb.ToString();
    }

    private static string GetWindowClass(IntPtr hWnd)
    {
        var sb = new StringBuilder(128);
        GetClassName(hWnd, sb, sb.Capacity);
        return sb.ToString();
    }
}
