param(
    [string[]]$ExtraExtensionIds = @(),
    [switch]$SkipBuild
)

$ErrorActionPreference = "Stop"

$RootDir = Split-Path -Parent $PSScriptRoot
$ExtKeyPath = Join-Path $RootDir "extension\extension-key.json"
$HostProjPath = Join-Path $RootDir "host\IdmBridgeHost\IdmBridgeHost.csproj"
$PublishDir = Join-Path $RootDir "host\publish"
$HostExePath = Join-Path $PublishDir "idm-bridge-host.exe"

Write-Host "=== IDM Download Bridge Setup ===" -ForegroundColor Cyan

Push-Location $RootDir
try {
    if (-not $SkipBuild) {
        Write-Host "[1/4] Generating extension icons and deterministic key..." -ForegroundColor Yellow
        & node "tools/generate-assets.mjs"
        if ($LASTEXITCODE -ne 0) { throw "generate-assets.mjs failed." }

        Write-Host "[2/4] Building Chrome Manifest V3 extension (extension/dist)..." -ForegroundColor Yellow
        & node "tools/build-extension.mjs"
        if ($LASTEXITCODE -ne 0) { throw "build-extension.mjs failed." }

        Write-Host "[3/4] Compiling .NET Native Messaging Host (idm-bridge-host.exe)..." -ForegroundColor Yellow
        $StagingDir = Join-Path $RootDir "host\publish_staging"
        if (Test-Path $StagingDir) { Remove-Item -Path $StagingDir -Recurse -Force }

        & dotnet publish $HostProjPath -c Release -o $StagingDir --nologo
        if ($LASTEXITCODE -ne 0) { throw "dotnet publish failed." }

        New-Item -ItemType Directory -Path $PublishDir -Force | Out-Null
        $runningHosts = Get-Process -Name "idm-bridge-host" -ErrorAction SilentlyContinue
        if ($runningHosts) {
            Write-Host "  - Stopping active host process for atomic hot-swap..." -ForegroundColor DarkGray
            $runningHosts | Stop-Process -Force -ErrorAction SilentlyContinue
            Start-Sleep -Milliseconds 150
        }
        Copy-Item -Path (Join-Path $StagingDir "*") -Destination $PublishDir -Recurse -Force
        Remove-Item -Path $StagingDir -Recurse -Force -ErrorAction SilentlyContinue
    }

    if (-not (Test-Path $HostExePath)) {
        throw "Compiled host binary not found at $HostExePath"
    }

    Write-Host "[4/4] Registering Native Messaging Host in HKCU..." -ForegroundColor Yellow
    $installArgs = @("--install")
    if (Test-Path $ExtKeyPath) {
        $rawJson = [System.IO.File]::ReadAllText($ExtKeyPath, [System.Text.Encoding]::UTF8)
        $keyInfo = $rawJson | ConvertFrom-Json
        if ($keyInfo.extensionId) {
            $installArgs += @("--ext-id", [string]$keyInfo.extensionId)
        }
    }
    foreach ($extraId in $ExtraExtensionIds) {
        if (-not [string]::IsNullOrWhiteSpace($extraId)) {
            $installArgs += @("--ext-id", $extraId.Trim())
        }
    }

    & $HostExePath @installArgs
    if ($LASTEXITCODE -ne 0) { throw "Native host registration failed." }

    $distPath = Join-Path $RootDir "extension\dist"
    Write-Host ""
    Write-Host "Setup completed successfully!" -ForegroundColor Green
    Write-Host "Next step: Open chrome://extensions (or edge://extensions), enable Developer mode," -ForegroundColor Cyan
    Write-Host "click 'Load unpacked', and select:" -ForegroundColor Cyan
    Write-Host "  $distPath" -ForegroundColor White
}
finally {
    Pop-Location
}
