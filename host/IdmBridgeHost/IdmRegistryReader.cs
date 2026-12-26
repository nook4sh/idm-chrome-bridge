using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.Win32;

namespace IdmBridgeHost;

public sealed class IdmRegistryReader
{
    private const string IdmRegPath = @"Software\DownloadManager";

    private readonly Dictionary<int, IdmTaskItem> _completedCache = new();
    private DateTime _lastFileExistsCheckUtc = DateTime.MinValue;

    public (IdmEnvironmentInfo Env, List<IdmTaskItem> Tasks, HashSet<int> CompletedIds) ReadRegistryState(
        IReadOnlySet<int>? forceRefreshIds = null)
    {
        var env = new IdmEnvironmentInfo();
        var tasks = new List<IdmTaskItem>();
        var completedIds = new HashSet<int>();

        using var rootKey = Registry.CurrentUser.OpenSubKey(IdmRegPath, writable: false);
        if (rootKey is null)
        {
            env.Installed = false;
            return (env, tasks, completedIds);
        }

        env.Installed = true;
        env.ExePath = (rootKey.GetValue("ExePath") as string)?.Trim() ?? string.Empty;
        env.Version = (rootKey.GetValue("idmvers") as string)?.Trim() ?? string.Empty;
        env.DefaultSaveDir = DecodeRawUtf16(rootKey.GetValue("LocalPathW"));
        if (string.IsNullOrWhiteSpace(env.DefaultSaveDir))
        {
            env.DefaultSaveDir = (rootKey.GetValue("LocalPath") as string)?.Trim()
                ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "Downloads");
        }
        env.DefaultSaveDir = env.DefaultSaveDir.TrimEnd('\\', '/');

        // Read per-category custom save directories from FoldersTree
        var categorySaveDirs = ReadCategorySaveDirs(rootKey);

        // Read maxID
        using (var maxIdKey = rootKey.OpenSubKey("maxID", writable: false))
        {
            if (maxIdKey?.GetValue("maxID") is int mid)
            {
                env.MaxId = mid;
            }
        }

        // Read queued task IDs
        var queuedSet = new HashSet<int>();
        using (var queueKey = rootKey.OpenSubKey("Queue", writable: false))
        {
            if (queueKey?.GetValue("Queue") is string qStr && !string.IsNullOrWhiteSpace(qStr))
            {
                foreach (var part in qStr.Split(' ', StringSplitOptions.RemoveEmptyEntries))
                {
                    if (int.TryParse(part, out int qid))
                    {
                        queuedSet.Add(qid);
                    }
                }
            }
        }

        // Enumerate numeric subkeys
        var subKeyNames = rootKey.GetSubKeyNames();
        var numericIds = new List<int>(subKeyNames.Length);
        foreach (var name in subKeyNames)
        {
            if (IsAllDigits(name) && int.TryParse(name, out int id))
            {
                numericIds.Add(id);
                if (id > env.MaxId) env.MaxId = id;
            }
        }

        numericIds.Sort((a, b) => b.CompareTo(a)); // Newest IDs first

        // Prune deleted tasks from cache
        if (_completedCache.Count > 0)
        {
            var currentSet = new HashSet<int>(numericIds);
            var staleKeys = _completedCache.Keys.Where(k => !currentSet.Contains(k)).ToList();
            foreach (var k in staleKeys) _completedCache.Remove(k);
        }

        bool recheckDiskFiles = (DateTime.UtcNow - _lastFileExistsCheckUtc) > TimeSpan.FromSeconds(5);
        if (recheckDiskFiles) _lastFileExistsCheckUtc = DateTime.UtcNow;

        int recentAlwaysRefreshThreshold = numericIds.Count > 0 ? numericIds[Math.Min(7, numericIds.Count - 1)] : 0;

        foreach (int id in numericIds)
        {
            bool mustRefresh = id >= recentAlwaysRefreshThreshold
                || (forceRefreshIds is not null && forceRefreshIds.Contains(id));

            if (!mustRefresh && _completedCache.TryGetValue(id, out var cachedItem))
            {
                if (recheckDiskFiles)
                {
                    cachedItem.FileExists = !string.IsNullOrEmpty(cachedItem.SavePath) && File.Exists(cachedItem.SavePath);
                }
                completedIds.Add(id);
                tasks.Add(cachedItem.Clone());
                continue;
            }

            using var sk = rootKey.OpenSubKey(id.ToString(CultureInfo.InvariantCulture), writable: false);
            if (sk is null) continue;

            var item = ParseTaskSubKey(id, sk, env.DefaultSaveDir, categorySaveDirs, queuedSet);
            if (item.RawRegStatus == 3)
            {
                completedIds.Add(id);
                _completedCache[id] = item.Clone();
            }
            else
            {
                _completedCache.Remove(id);
            }

            tasks.Add(item);
        }

        env.TotalCount = tasks.Count;
        return (env, tasks, completedIds);
    }

    public IdmTaskItem? ReadSingleTask(int taskId)
    {
        using var rootKey = Registry.CurrentUser.OpenSubKey(IdmRegPath, writable: false);
        if (rootKey is null) return null;

        string defaultSaveDir = DecodeRawUtf16(rootKey.GetValue("LocalPathW")).TrimEnd('\\', '/');
        var categoryDirs = ReadCategorySaveDirs(rootKey);
        using var sk = rootKey.OpenSubKey(taskId.ToString(CultureInfo.InvariantCulture), writable: false);
        if (sk is null) return null;

        return ParseTaskSubKey(taskId, sk, defaultSaveDir, categoryDirs, []);
    }

    public void InvalidateCache(int taskId) => _completedCache.Remove(taskId);

    private static Dictionary<int, string> ReadCategorySaveDirs(RegistryKey rootKey)
    {
        var map = new Dictionary<int, string>();
        using var ft = rootKey.OpenSubKey("FoldersTree", writable: false);
        if (ft is null) return map;

        foreach (var catSubName in ft.GetSubKeyNames())
        {
            using var csk = ft.OpenSubKey(catSubName, writable: false);
            if (csk is null) continue;
            int id = ReadInt32(csk.GetValue("ID"));
            if (id <= 0) continue;

            string dir = DecodeRawUtf16(csk.GetValue("PathW"));
            if (string.IsNullOrWhiteSpace(dir))
            {
                dir = (csk.GetValue("Path") as string)?.Trim() ?? string.Empty;
            }
            dir = dir.TrimEnd('\\', '/');
            if (!string.IsNullOrWhiteSpace(dir))
            {
                map[id] = dir;
            }
        }
        return map;
    }

    private static IdmTaskItem ParseTaskSubKey(
        int id,
        RegistryKey sk,
        string defaultSaveDir,
        Dictionary<int, string> categorySaveDirs,
        HashSet<int> queuedSet)
    {
        int regStatus = ReadInt32(sk.GetValue("Status"));
        int categoryId = ReadInt32(sk.GetValue("categoryID"));
        string savePath = DecodeXorUtf16(sk.GetValue("EncLNFSW"));
        string frFncd = (sk.GetValue("FR_FNCD") as string)?.Trim() ?? string.Empty;
        string rawFileName = (sk.GetValue("FileName") as string)?.Trim() ?? string.Empty;

        string displayFileName = ResolveDisplayFileName(savePath, frFncd, rawFileName, id);
        if (string.IsNullOrWhiteSpace(savePath) && !string.IsNullOrWhiteSpace(displayFileName))
        {
            string fallbackDir = categorySaveDirs.TryGetValue(categoryId, out var catDir) && !string.IsNullOrWhiteSpace(catDir)
                ? catDir
                : defaultSaveDir;

            if (!string.IsNullOrWhiteSpace(fallbackDir) && displayFileName.IndexOfAny(Path.GetInvalidFileNameChars()) < 0)
            {
                savePath = Path.Combine(fallbackDir, displayFileName);
            }
        }

        long frSize = DecodeInt64(sk.GetValue("FRFileSize"));
        long baseSize = DecodeInt64(sk.GetValue("FileSize"));
        long totalBytes = frSize > 0 ? frSize : baseSize;
        long downloadedBytes = DecodeInt64(sk.GetValue("Downloaded"));
        if (regStatus == 3 && totalBytes > 0 && downloadedBytes < totalBytes)
        {
            downloadedBytes = totalBytes;
        }

        double progress = regStatus == 3
            ? 100.0
            : (totalBytes > 0 ? Math.Round(Math.Clamp(downloadedBytes * 100.0 / totalBytes, 0.0, 100.0), 2) : 0.0);

        long speed = ReadUInt32AsLong(sk.GetValue("Speed"));
        long stTime = ReadUInt32AsLong(sk.GetValue("st_time"));
        string dateAddedText = (sk.GetValue("dateAdded") as string)?.Trim() ?? string.Empty;
        string lastTryText = (sk.GetValue("lastTryDate") as string)?.Trim() ?? string.Empty;

        long addedAtMs = stTime > 0
            ? stTime * 1000L
            : ParseIdmDateToUnixMs(dateAddedText);

        string host = (sk.GetValue("Host") as string)?.Trim() ?? string.Empty;
        string urlPath = (sk.GetValue("Path") as string)?.Trim() ?? string.Empty;
        int port = ReadInt32(sk.GetValue("Port"));
        string url0 = (sk.GetValue("Url0") as string)?.Trim() ?? string.Empty;
        string url = !string.IsNullOrWhiteSpace(url0)
            ? url0
            : ReconstructUrl(host, port, urlPath, rawFileName);

        string owWPage = (sk.GetValue("owWPage") as string)?.Trim() ?? string.Empty;
        string referer = (sk.GetValue("Referer") as string)?.Trim() ?? string.Empty;
        string sourcePage = !string.IsNullOrWhiteSpace(owWPage) ? owWPage : referer;

        if (string.IsNullOrWhiteSpace(host) && Uri.TryCreate(url, UriKind.Absolute, out var parsedUri))
        {
            host = parsedUri.Host;
        }

        int queueId = ReadInt32(sk.GetValue("queueID"));
        bool inQueue = queuedSet.Contains(id) || queueId > 0;

        string cFromDll = (sk.GetValue("cFromDll") as string) ?? string.Empty;
        string cFpBrExe = (sk.GetValue("cFPBrExe") as string) ?? string.Empty;
        string sourceBrowser = DetectSourceBrowser(cFromDll, cFpBrExe);
        bool fromBrowser = !string.IsNullOrEmpty(sourceBrowser);
        bool fromChrome = sourceBrowser.Equals("Chrome", StringComparison.OrdinalIgnoreCase);

        string lastResult = (sk.GetValue("lastResult") as string)?.Trim() ?? string.Empty;
        string tempDir = (sk.GetValue("LocalPath") as string)?.Trim() ?? string.Empty;
        string mimeType = (sk.GetValue("FRCType") as string)?.Trim() ?? string.Empty;

        bool fileExists = !string.IsNullOrWhiteSpace(savePath) && File.Exists(savePath);
        string categoryKey = MapCategoryKey(categoryId, displayFileName);

        return new IdmTaskItem
        {
            Id = id,
            RawRegStatus = regStatus,
            FileName = displayFileName,
            SavePath = savePath,
            TempDir = tempDir,
            FileExists = fileExists,
            State = regStatus == 3 ? "completed" : "paused",
            StatusText = regStatus == 3 ? "Completed" : (progress > 0 ? $"{progress:0.##}%" : "Paused"),
            LastResult = lastResult,
            TotalBytes = totalBytes,
            DownloadedBytes = downloadedBytes,
            Progress = progress,
            SpeedBytesPerSec = regStatus == 3 ? speed : 0,
            AddedAt = addedAtMs,
            DateAddedText = dateAddedText,
            LastTryText = lastTryText,
            Url = url,
            SourcePageUrl = sourcePage,
            Referer = referer,
            Host = host,
            MimeType = mimeType,
            CategoryId = categoryId,
            CategoryKey = categoryKey,
            CategoryName = categoryKey,
            QueueId = queueId,
            InQueue = inQueue,
            FromChrome = fromChrome,
            FromBrowser = fromBrowser,
            SourceBrowser = sourceBrowser
        };
    }

    private static string DetectSourceBrowser(string cFromDll, string cFpBrExe)
    {
        string combined = $"{cFromDll} {cFpBrExe}";
        if (string.IsNullOrWhiteSpace(combined)) return string.Empty;

        if (combined.Contains("msedge", StringComparison.OrdinalIgnoreCase)) return "Edge";
        if (combined.Contains("brave", StringComparison.OrdinalIgnoreCase)) return "Brave";
        if (combined.Contains("vivaldi", StringComparison.OrdinalIgnoreCase)) return "Vivaldi";
        if (combined.Contains("opera", StringComparison.OrdinalIgnoreCase)) return "Opera";
        if (combined.Contains("arc*exe", StringComparison.OrdinalIgnoreCase) || combined.Contains("\\Arc\\", StringComparison.OrdinalIgnoreCase)) return "Arc";
        if (combined.Contains("firefox", StringComparison.OrdinalIgnoreCase)) return "Firefox";
        if (combined.Contains("chrome", StringComparison.OrdinalIgnoreCase) || combined.Contains("chromium", StringComparison.OrdinalIgnoreCase)) return "Chrome";

        return string.Empty;
    }

    public static string DecodeRawUtf16(object? raw)
    {
        if (raw is byte[] bytes && bytes.Length >= 2)
        {
            string s = Encoding.Unicode.GetString(bytes);
            int nul = s.IndexOf('\0');
            return (nul >= 0 ? s[..nul] : s).Trim();
        }
        return (raw as string)?.Trim() ?? string.Empty;
    }

    /// <summary>
    /// IDM encodes saved full paths in EncLNFSW as UTF-16LE uint16 code units XORed with 0x000F,
    /// terminated by raw 0x0000.
    /// </summary>
    public static string DecodeXorUtf16(object? raw)
    {
        if (raw is not byte[] bytes || bytes.Length < 2)
        {
            return string.Empty;
        }

        var sb = new StringBuilder(bytes.Length / 2);
        for (int i = 0; i + 1 < bytes.Length; i += 2)
        {
            ushort u = BitConverter.ToUInt16(bytes, i);
            if (u == 0 || u == 0x000F)
            {
                break;
            }
            char ch = (char)(u ^ 0x000F);
            if (ch < 0x20)
            {
                break;
            }
            sb.Append(ch);
        }

        return sb.ToString().Trim();
    }

    public static long DecodeInt64(object? raw)
    {
        return raw switch
        {
            byte[] { Length: >= 8 } b => Math.Max(0L, BitConverter.ToInt64(b, 0)),
            byte[] { Length: >= 4 } b => BitConverter.ToUInt32(b, 0),
            long l => Math.Max(0L, l),
            int i => (uint)i,
            string s when long.TryParse(s, out long parsed) => Math.Max(0L, parsed),
            _ => 0L
        };
    }

    private static int ReadInt32(object? raw)
    {
        return raw switch
        {
            int i => i,
            long l => (int)l,
            byte[] { Length: >= 4 } b => BitConverter.ToInt32(b, 0),
            string s when int.TryParse(s, out int parsed) => parsed,
            _ => 0
        };
    }

    private static long ReadUInt32AsLong(object? raw)
    {
        return raw switch
        {
            int i => (uint)i,
            long l => Math.Max(0L, l),
            byte[] { Length: >= 4 } b => BitConverter.ToUInt32(b, 0),
            _ => 0L
        };
    }

    private static string ResolveDisplayFileName(string savePath, string frFncd, string rawFileName, int id)
    {
        if (!string.IsNullOrWhiteSpace(savePath))
        {
            string fromSave = Path.GetFileName(savePath);
            if (!string.IsNullOrWhiteSpace(fromSave))
            {
                return fromSave;
            }
        }

        if (!string.IsNullOrWhiteSpace(frFncd))
        {
            return SanitizeDisplayName(frFncd);
        }

        if (!string.IsNullOrWhiteSpace(rawFileName))
        {
            string unescaped = TryUnescapeUrl(rawFileName);
            var match = Regex.Match(unescaped, @"filename\*?=(?:UTF-8'')?[""']?([^""'&;]+)", RegexOptions.IgnoreCase);
            if (match.Success && !string.IsNullOrWhiteSpace(match.Groups[1].Value))
            {
                return SanitizeDisplayName(TryUnescapeUrl(match.Groups[1].Value.Replace('+', ' ')));
            }

            int qIdx = rawFileName.IndexOf('?');
            string basePart = qIdx >= 0 ? rawFileName[..qIdx] : rawFileName;
            basePart = TryUnescapeUrl(basePart);
            int slashIdx = Math.Max(basePart.LastIndexOf('/'), basePart.LastIndexOf('\\'));
            if (slashIdx >= 0 && slashIdx + 1 < basePart.Length)
            {
                basePart = basePart[(slashIdx + 1)..];
            }
            if (!string.IsNullOrWhiteSpace(basePart))
            {
                return SanitizeDisplayName(basePart);
            }
        }

        return $"download_{id}";
    }

    private static string SanitizeDisplayName(string input)
    {
        return input.Trim().Trim('"', '\'', ';');
    }

    private static string TryUnescapeUrl(string s)
    {
        try
        {
            return Uri.UnescapeDataString(s);
        }
        catch
        {
            return s;
        }
    }

    private static string ReconstructUrl(string host, int port, string path, string rawFileName)
    {
        if (string.IsNullOrWhiteSpace(host)) return string.Empty;
        string scheme = port == 80 ? "http" : "https";
        string normPath = string.IsNullOrEmpty(path) ? "/" : (path.StartsWith('/') ? path : "/" + path);
        return $"{scheme}://{host}{normPath}{rawFileName}";
    }

    private static long ParseIdmDateToUnixMs(string text)
    {
        if (string.IsNullOrWhiteSpace(text)) return 0L;
        string[] formats = ["MMM dd HH:mm:ss yyyy", "MMM  d HH:mm:ss yyyy", "MMM d HH:mm:ss yyyy"];
        if (DateTime.TryParseExact(text, formats, CultureInfo.InvariantCulture, DateTimeStyles.AssumeLocal, out var dt))
        {
            return new DateTimeOffset(dt).ToUnixTimeMilliseconds();
        }
        if (DateTime.TryParse(text, CultureInfo.InvariantCulture, DateTimeStyles.AssumeLocal, out var dt2))
        {
            return new DateTimeOffset(dt2).ToUnixTimeMilliseconds();
        }
        return 0L;
    }

    public static string MapCategoryKey(int categoryId, string fileName)
    {
        return categoryId switch
        {
            1 => "app",
            2 => "audio",
            3 => "video",
            5 => "doc",
            7 => "archive",
            _ => InferCategoryKeyFromExtension(fileName)
        };
    }

    public static string InferCategoryKeyFromExtension(string fileName)
    {
        string ext = Path.GetExtension(fileName).ToLowerInvariant();
        return ext switch
        {
            ".exe" or ".msi" or ".bat" or ".cmd" or ".apk" or ".dmg" => "app",
            ".zip" or ".7z" or ".rar" or ".gz" or ".tar" or ".bz2" or ".xz" or ".iso" => "archive",
            ".mp4" or ".mkv" or ".webm" or ".avi" or ".mov" or ".flv" or ".ts" => "video",
            ".mp3" or ".flac" or ".wav" or ".m4a" or ".aac" or ".ogg" => "audio",
            ".pdf" or ".doc" or ".docx" or ".xls" or ".xlsx" or ".ppt" or ".pptx" or ".txt" or ".md" or ".epub" => "doc",
            _ => "other"
        };
    }

    private static bool IsAllDigits(string s)
    {
        if (s.Length == 0) return false;
        for (int i = 0; i < s.Length; i++)
        {
            if (s[i] < '0' || s[i] > '9') return false;
        }
        return true;
    }
}
