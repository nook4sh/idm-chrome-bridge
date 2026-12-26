param(
    [string]$Version = "",
    [string]$Runtime = "win-x64"
)

$ErrorActionPreference = "Stop"

$RootDir = Split-Path -Parent $PSScriptRoot
$PkgJsonPath = Join-Path $RootDir "package.json"
$HostProjPath = Join-Path $RootDir "host\IdmBridgeHost\IdmBridgeHost.csproj"
$ReleaseRoot = Join-Path $RootDir "release"

Push-Location $RootDir
try {
    if ([string]::IsNullOrWhiteSpace($Version)) {
        $pkg = ([System.IO.File]::ReadAllText($PkgJsonPath, [System.Text.Encoding]::UTF8)) | ConvertFrom-Json
        $Version = "v$($pkg.version)"
    }

    $BundleName = "idm-chrome-bridge-$Version-$Runtime"
    $StageDir = Join-Path $ReleaseRoot $BundleName
    $ZipPath = Join-Path $ReleaseRoot "$BundleName.zip"

    if (Test-Path $StageDir) { Remove-Item -Path $StageDir -Recurse -Force }
    if (Test-Path $ZipPath) { Remove-Item -Path $ZipPath -Force }

    Write-Host "[1/4] Building extension assets..." -ForegroundColor Cyan
    & node "tools/generate-assets.mjs"
    if ($LASTEXITCODE -ne 0) { throw "generate-assets.mjs failed." }
    & node "tools/build-extension.mjs"
    if ($LASTEXITCODE -ne 0) { throw "build-extension.mjs failed." }

    Write-Host "[2/4] Publishing standalone single-file host ($Runtime, no .NET runtime required)..." -ForegroundColor Cyan
    $StageHostDir = Join-Path $StageDir "host"
    & dotnet publish $HostProjPath `
        -c Release `
        -r $Runtime `
        --self-contained true `
        -p:PublishSingleFile=true `
        -p:PublishTrimmed=true `
        -p:EnableCompressionInSingleFile=true `
        -p:DebugType=None `
        -p:DebugSymbols=false `
        -o $StageHostDir `
        --nologo
    if ($LASTEXITCODE -ne 0) { throw "Standalone dotnet publish failed." }

    Write-Host "[3/4] Assembling standalone distribution directory..." -ForegroundColor Cyan
    $StageExtDir = Join-Path $StageDir "extension"
    New-Item -ItemType Directory -Path $StageExtDir -Force | Out-Null
    Copy-Item -Path (Join-Path $RootDir "extension\dist\*") -Destination $StageExtDir -Recurse -Force

    foreach ($doc in @("README.md", "README.zh-CN.md", "LICENSE")) {
        $docSrc = Join-Path $RootDir $doc
        if (Test-Path $docSrc) {
            Copy-Item -Path $docSrc -Destination (Join-Path $StageDir $doc) -Force
        }
    }

    $installBat = @"
@echo off
chcp 65001 >nul
echo === IDM Download Bridge Standalone Installer ===
echo.
"%~dp0host\idm-bridge-host.exe" --install
if %ERRORLEVEL% NEQ 0 (
    echo.
    echo [ERROR] Registration failed.
    pause
    exit /b 1
)
echo.
echo [SUCCESS] Native Messaging Host registered!
echo Next step:
echo   1. Open chrome://extensions (or edge://extensions)
echo   2. Enable "Developer mode" in the top-right corner
echo   3. Click "Load unpacked" and select this folder:
echo      %~dp0extension
echo.
pause
"@

    $uninstallBat = @"
@echo off
chcp 65001 >nul
echo === IDM Download Bridge Uninstaller ===
echo.
taskkill /F /IM idm-bridge-host.exe >nul 2>&1
"%~dp0host\idm-bridge-host.exe" --uninstall
echo.
pause
"@

    [System.IO.File]::WriteAllText((Join-Path $StageDir "install.bat"), $installBat, [System.Text.Encoding]::ASCII)
    [System.IO.File]::WriteAllText((Join-Path $StageDir "uninstall.bat"), $uninstallBat, [System.Text.Encoding]::ASCII)

    Write-Host "[4/4] Creating release archive: $ZipPath" -ForegroundColor Cyan
    Compress-Archive -Path (Join-Path $StageDir "*") -DestinationPath $ZipPath -Force

    $zipSizeMb = [Math]::Round(((Get-Item $ZipPath).Length / 1MB), 2)
    Write-Host "Release package ready: $ZipPath ($zipSizeMb MB)" -ForegroundColor Green
}
finally {
    Pop-Location
}
