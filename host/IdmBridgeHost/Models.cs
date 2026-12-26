using System.Text.Json.Serialization;

namespace IdmBridgeHost;

public static class HostConstants
{
    public const string HostName = "com.idm_chrome.bridge";
    public const string HostVersion = "1.1.0";
    public const string DefaultExtensionId = "mgcbijjpfhcplcmfhdchmneahbalbonp";
}

public sealed class IdmEnvironmentInfo
{
    public string HostVersion { get; set; } = HostConstants.HostVersion;
    public bool Installed { get; set; }
    public bool Running { get; set; }
    public string Version { get; set; } = string.Empty;
    public string ExePath { get; set; } = string.Empty;
    public string DefaultSaveDir { get; set; } = string.Empty;
    public int MaxId { get; set; }
    public int TotalCount { get; set; }
    public int ActiveCount { get; set; }
    public int IncompleteCount { get; set; }
}

public sealed class IdmTaskItem
{
    public int Id { get; set; }
    public string FileName { get; set; } = string.Empty;
    public string SavePath { get; set; } = string.Empty;
    public string TempDir { get; set; } = string.Empty;
    public bool FileExists { get; set; }
    public string State { get; set; } = "paused"; // downloading | completed | paused | queued | error
    public string StatusText { get; set; } = string.Empty;
    public string LastResult { get; set; } = string.Empty;
    public long TotalBytes { get; set; }
    public long DownloadedBytes { get; set; }
    public double Progress { get; set; }
    public long SpeedBytesPerSec { get; set; }
    public string LiveSpeedText { get; set; } = string.Empty;
    public string EtaText { get; set; } = string.Empty;
    public long AddedAt { get; set; }
    public string DateAddedText { get; set; } = string.Empty;
    public string LastTryText { get; set; } = string.Empty;
    public string Url { get; set; } = string.Empty;
    public string SourcePageUrl { get; set; } = string.Empty;
    public string Referer { get; set; } = string.Empty;
    public string Host { get; set; } = string.Empty;
    public string MimeType { get; set; } = string.Empty;
    public int CategoryId { get; set; }
    public string CategoryKey { get; set; } = "other"; // app | archive | video | audio | doc | other
    public string CategoryName { get; set; } = string.Empty;
    public int QueueId { get; set; }
    public bool InQueue { get; set; }
    public bool FromChrome { get; set; }
    public bool FromBrowser { get; set; }
    public string SourceBrowser { get; set; } = string.Empty;

    [JsonIgnore]
    public int RawRegStatus { get; set; }

    // IDM 6.43 can retain a transfer rate and ETA in the list after it stops.
    [JsonIgnore]
    public bool HasStoppedResult => RawRegStatus == 2 ||
        (RawRegStatus == 0 && !string.IsNullOrWhiteSpace(LastResult));

    public IdmTaskItem Clone() => (IdmTaskItem)MemberwiseClone();
}

public sealed class LiveListViewRow
{
    public int TaskId { get; set; }
    public int RowIndex { get; set; }
    public string FileName { get; set; } = string.Empty;
    public string QueueText { get; set; } = string.Empty;
    public string SizeText { get; set; } = string.Empty;
    public string StatusText { get; set; } = string.Empty;
    public string TimeLeftText { get; set; } = string.Empty;
    public string TransferRateText { get; set; } = string.Empty;
}

public sealed class IdmSnapshot
{
    public bool Ok { get; set; } = true;
    public long Timestamp { get; set; }
    public IdmEnvironmentInfo Env { get; set; } = new();
    public List<IdmTaskItem> Tasks { get; set; } = [];
    public string? Error { get; set; }
}

public sealed class ClientRequest
{
    public string? RequestId { get; set; }
    public string Action { get; set; } = string.Empty;
    public int? TaskId { get; set; }
    public int? Limit { get; set; }
    public string? Url { get; set; }
    public string? Referer { get; set; }
    public string? FileName { get; set; }
    public string? Cookies { get; set; }
    public string? UserAgent { get; set; }
    public bool? Silent { get; set; }
}

public sealed class OutboundMessage
{
    public string Type { get; set; } = string.Empty; // snapshot | event | response | heartbeat
    public string? RequestId { get; set; }
    public bool? IsInitial { get; set; }
    public bool? Ok { get; set; }
    public string? Code { get; set; }
    public string? Message { get; set; }
    public string? EventType { get; set; }
    public long? Timestamp { get; set; }
    public int? ActiveCount { get; set; }
    public IdmTaskItem? Task { get; set; }
    public IdmSnapshot? Snapshot { get; set; }
}

public sealed class NativeHostManifest
{
    [JsonPropertyName("name")]
    public string Name { get; set; } = HostConstants.HostName;

    [JsonPropertyName("description")]
    public string Description { get; set; } = "IDM Download Bridge Native Messaging Host";

    [JsonPropertyName("path")]
    public string Path { get; set; } = string.Empty;

    [JsonPropertyName("type")]
    public string Type { get; set; } = "stdio";

    [JsonPropertyName("allowed_origins")]
    public List<string> AllowedOrigins { get; set; } = [];
}

[JsonSourceGenerationOptions(
    PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase,
    PropertyNameCaseInsensitive = true,
    DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull)]
[JsonSerializable(typeof(IdmSnapshot))]
[JsonSerializable(typeof(ClientRequest))]
[JsonSerializable(typeof(OutboundMessage))]
[JsonSerializable(typeof(NativeHostManifest))]
internal partial class HostJsonContext : JsonSerializerContext
{
}
