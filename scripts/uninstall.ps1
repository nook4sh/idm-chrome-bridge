$ErrorActionPreference = "Continue"

$RootDir = Split-Path -Parent $PSScriptRoot
$HostName = "com.idm_chrome.bridge"
$HostExePath = Join-Path $RootDir "host\publish\idm-bridge-host.exe"
$ManifestPath = Join-Path $RootDir "host\publish\$HostName.json"

$runningHosts = Get-Process -Name "idm-bridge-host" -ErrorAction SilentlyContinue
if ($runningHosts) {
    $runningHosts | Stop-Process -Force -ErrorAction SilentlyContinue
    Start-Sleep -Milliseconds 150
}

if (Test-Path $HostExePath) {
    & $HostExePath --uninstall
} else {
    $regTargets = @(
        "HKCU:\Software\Google\Chrome\NativeMessagingHosts\$HostName",
        "HKCU:\Software\Microsoft\Edge\NativeMessagingHosts\$HostName",
        "HKCU:\Software\BraveSoftware\Brave-Browser\NativeMessagingHosts\$HostName",
        "HKCU:\Software\Vivaldi\NativeMessagingHosts\$HostName",
        "HKCU:\Software\Chromium\NativeMessagingHosts\$HostName"
    )
    foreach ($regPath in $regTargets) {
        if (Test-Path $regPath) {
            Remove-Item -Path $regPath -Recurse -Force
            Write-Host "[ok] Removed registry key: $regPath" -ForegroundColor Yellow
        }
    }
    if (Test-Path $ManifestPath) {
        Remove-Item -Path $ManifestPath -Force
        Write-Host "[ok] Removed manifest: $ManifestPath" -ForegroundColor Yellow
    }
}
