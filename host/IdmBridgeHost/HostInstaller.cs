using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Win32;

namespace IdmBridgeHost;

public static class HostInstaller
{
    private static readonly (string BrowserName, string RegSubKey)[] BrowserRegistryTargets =
    [
        ("Google Chrome", @"Software\Google\Chrome\NativeMessagingHosts\" + HostConstants.HostName),
        ("Microsoft Edge", @"Software\Microsoft\Edge\NativeMessagingHosts\" + HostConstants.HostName),
        ("Brave", @"Software\BraveSoftware\Brave-Browser\NativeMessagingHosts\" + HostConstants.HostName),
        ("Vivaldi", @"Software\Vivaldi\NativeMessagingHosts\" + HostConstants.HostName),
        ("Chromium", @"Software\Chromium\NativeMessagingHosts\" + HostConstants.HostName)
    ];

    public static int Install(IEnumerable<string> extraExtensionIds)
    {
        string? exePath = Environment.ProcessPath;
        if (string.IsNullOrWhiteSpace(exePath) || !File.Exists(exePath))
        {
            Console.Error.WriteLine("[error] Could not determine current executable path.");
            return 1;
        }

        string hostDir = Path.GetDirectoryName(exePath)!;
        string manifestPath = Path.Combine(hostDir, $"{HostConstants.HostName}.json");

        var extIds = new List<string> { HostConstants.DefaultExtensionId };
        foreach (var rawId in extraExtensionIds)
        {
            string clean = rawId.Trim().ToLowerInvariant();
            if (string.IsNullOrWhiteSpace(clean)) continue;

            if (!Regex.IsMatch(clean, "^[a-p]{32}$"))
            {
                Console.Error.WriteLine($"[warn] Skipping invalid Chrome extension ID '{rawId}' (expected 32 chars a-p).");
                continue;
            }

            if (!extIds.Contains(clean))
            {
                extIds.Add(clean);
            }
        }

        var manifest = new NativeHostManifest
        {
            Name = HostConstants.HostName,
            Description = "IDM Download Bridge Native Messaging Host",
            Path = exePath,
            Type = "stdio",
            AllowedOrigins = extIds.Select(id => $"chrome-extension://{id}/").ToList()
        };

        string json = JsonSerializer.Serialize(manifest, HostJsonContext.Default.NativeHostManifest);
        // Pretty format for readability on disk
        using (var doc = JsonDocument.Parse(json))
        {
            using var ms = new MemoryStream();
            using (var writer = new Utf8JsonWriter(ms, new JsonWriterOptions { Indented = true, Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping }))
            {
                doc.WriteTo(writer);
            }
            File.WriteAllText(manifestPath, Encoding.UTF8.GetString(ms.ToArray()) + Environment.NewLine, new UTF8Encoding(false));
        }

        foreach (var (browser, subKey) in BrowserRegistryTargets)
        {
            using var key = Registry.CurrentUser.CreateSubKey(subKey, writable: true);
            key?.SetValue(null, manifestPath, RegistryValueKind.String);
            Console.WriteLine($"[ok] Registered for {browser}: HKCU\\{subKey}");
        }

        Console.WriteLine();
        Console.WriteLine($"Native Host Executable : {exePath}");
        Console.WriteLine($"Native Host Manifest   : {manifestPath}");
        Console.WriteLine($"Allowed Extension ID(s): {string.Join(", ", extIds)}");
        return 0;
    }

    public static int Uninstall()
    {
        foreach (var (browser, subKey) in BrowserRegistryTargets)
        {
            try
            {
                using var existing = Registry.CurrentUser.OpenSubKey(subKey, writable: false);
                if (existing is not null)
                {
                    Registry.CurrentUser.DeleteSubKeyTree(subKey, throwOnMissingSubKey: false);
                    Console.WriteLine($"[ok] Removed {browser} registry key: HKCU\\{subKey}");
                }
            }
            catch (Exception ex)
            {
                Console.Error.WriteLine($"[warn] Failed to remove HKCU\\{subKey}: {ex.Message}");
            }
        }

        string? exePath = Environment.ProcessPath;
        if (!string.IsNullOrWhiteSpace(exePath))
        {
            string manifestPath = Path.Combine(Path.GetDirectoryName(exePath)!, $"{HostConstants.HostName}.json");
            if (File.Exists(manifestPath))
            {
                try
                {
                    File.Delete(manifestPath);
                    Console.WriteLine($"[ok] Removed manifest file: {manifestPath}");
                }
                catch (Exception ex)
                {
                    Console.Error.WriteLine($"[warn] Could not delete {manifestPath}: {ex.Message}");
                }
            }
        }

        Console.WriteLine("Uninstallation completed.");
        return 0;
    }

    public static int RunDoctor(IdmSnapshot snapshot)
    {
        Console.WriteLine($"IDM Download Bridge Host v{HostConstants.HostVersion}");
        Console.WriteLine($"Executable      : {Environment.ProcessPath ?? "unknown"}");
        Console.WriteLine($"OS              : {Environment.OSVersion} (64-bit: {Environment.Is64BitOperatingSystem})");
        Console.WriteLine();

        Console.WriteLine("=== IDM Environment ===");
        Console.WriteLine($"Installed       : {snapshot.Env.Installed}");
        Console.WriteLine($"Running         : {snapshot.Env.Running}");
        Console.WriteLine($"Version         : {(string.IsNullOrEmpty(snapshot.Env.Version) ? "n/a" : snapshot.Env.Version)}");
        Console.WriteLine($"ExePath         : {(string.IsNullOrEmpty(snapshot.Env.ExePath) ? "n/a" : snapshot.Env.ExePath)}");
        Console.WriteLine($"DefaultSaveDir  : {(string.IsNullOrEmpty(snapshot.Env.DefaultSaveDir) ? "n/a" : snapshot.Env.DefaultSaveDir)}");
        Console.WriteLine($"Tasks           : {snapshot.Env.TotalCount} total, {snapshot.Env.ActiveCount} active, {snapshot.Env.IncompleteCount} incomplete");
        Console.WriteLine();

        Console.WriteLine("=== Browser Native Messaging Registration (HKCU) ===");
        foreach (var (browser, subKey) in BrowserRegistryTargets)
        {
            using var key = Registry.CurrentUser.OpenSubKey(subKey, writable: false);
            string? val = key?.GetValue(null) as string;
            bool exists = !string.IsNullOrWhiteSpace(val) && File.Exists(val);
            Console.WriteLine($"{browser,-16}: {(val is null ? "not registered" : (exists ? $"OK -> {val}" : $"MISSING FILE -> {val}"))}");
        }

        return snapshot.Ok ? 0 : 1;
    }
}
