# IDM Download Bridge

**English** | [简体中文](./README.zh-CN.md)

[![CI](https://github.com/nook4sh/idm-chrome-bridge/actions/workflows/ci.yml/badge.svg)](https://github.com/nook4sh/idm-chrome-bridge/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Platform: Windows](https://img.shields.io/badge/Platform-Windows%2010%2F11-0078D6.svg)](#requirements)
[![Manifest V3](https://img.shields.io/badge/Chrome%20Extension-Manifest%20V3-34A853.svg)](#architecture)

View and manage your **Internet Download Manager (IDM)** queue directly inside **Google Chrome** and Chromium-based browsers (Edge, Brave, Vivaldi) — without constantly switching back to the desktop IDM window.

When IDM intercepts a browser download, Chrome's built-in download bubble shows nothing. **IDM Download Bridge** fills that gap with real-time progress streaming, an optional in-page download HUD, a dockable Side Panel, and instant file actions.

---

## Key Features

- **Real-Time Tray-Aware Progress Streaming**
  - Internet Download Manager exposes only a write-only COM interface for adding links and no official read API. This project bridges that gap by fusing three local signals in sub-millisecond polls:
    1. Windows Registry metadata (`HKCU\Software\DownloadManager`), including exact decoded target file paths (`EncLNFSW`, full Unicode support).
    2. Live segment chunk byte counts on disk (`%APPDATA%\IDM\DwnlData`).
    3. Cross-process Win32 `SysListView32` inspection of `IDMan.exe` (both 32-bit WOW64 and 64-bit), reading live percentage, transfer rate, and ETA **even while IDM is minimized and hidden in the system tray**.
- **In-Page Floating Download HUD (Shadow DOM)**
  - When a new download is captured by IDM, a non-intrusive floating progress card appears in the top-right corner of the active tab (isolated inside a Shadow Root so page styles never collide). Once finished, click **Open** or **Folder** right from the page.
- **Toolbar Popup & Dockable Side Panel**
  - Use the toolbar popup or open Chrome's **Side Panel** alongside your tabs. In narrow panels, the **⋯** button shows additional actions.
  - Filter by **All / Incomplete / Browser**, file categories (**Apps, Archives, Video, Audio, Docs, Other**), and instant keyword search (`/` shortcut).
  - Live toolbar badge displays active download percentage (`48%`, `2↓`) and completion indicator (`✓`).
- **Bidirectional File & IDM Control**
  - **Open File** (or double-click the name of a completed file) and **Show in Explorer** (`explorer.exe /select`).
  - **Pause and resume** downloads with IDM running. The bridge checks the task state before confirming the change. In **Incomplete**, tasks keep their positions and completed downloads stay visible for two seconds. In **All** and **Browser**, tasks you pause stay at the top until you switch tabs or close the panel.
  - **Open IDM** brings the desktop app to the foreground and highlights the task when it is available in the IDM list.
  - **Send Links to IDM**: paste URLs in the `+` drawer or right-click any link/media on a web page (`Download Link with IDM`), forwarding `Referer` headers via IDM's `ICIDMLinkTransmitter` COM interface (with CLI fallback and optional silent-start mode).
- **4-Language i18n & Adaptive Theme**
  - Built-in **English (`en`)**, **Simplified Chinese (`zh_CN`)**, **Traditional Chinese (`zh_TW`)**, and **Japanese (`ja`)** — follows your browser locale automatically or switches instantaneously in Settings.
  - **System / Light / Dark** themes for the popup and side panel. The in-page card stays dark.
- **Zero Background Daemon Required**
  - Powered by Chrome's standard **Native Messaging (`stdio`)** protocol. You never need to run a background server on startup or open local TCP ports — the browser spawns and terminates `idm-bridge-host.exe` automatically with no console window.

---

## Architecture

```mermaid
flowchart LR
    subgraph Browser["Chromium Browser (Manifest V3)"]
        UI["Popup & Side Panel UI"]
        HUD["Shadow DOM Floating HUD"]
        SW["Background Service Worker"]
        UI <--> SW
        HUD <--> SW
    end

    subgraph Host["idm-bridge-host.exe (.NET 9 Win32)"]
        NM["Native Messaging (stdio JSON)"]
        REG["Registry Reader (EncLNFSW Decoder)"]
        LV["Hidden SysListView32 & DwnlData Monitor"]
        ACT["COM LinkTransmitter & Explorer Actions"]
        NM <--> REG
        NM <--> LV
        NM <--> ACT
    end

    SW <==>|"Length-Prefixed JSON"| NM
    REG -->|"Read"| IDM_REG[("HKCU\\Software\\DownloadManager")]
    LV -->|"Read"| IDM_PROC["IDMan.exe & DwnlData"]
    ACT -->|"SendLink / Wake"| IDM_PROC
```

---

## Requirements

- **OS**: Windows 10 or Windows 11 (x64)
- **Software**: [Internet Download Manager (IDM)](https://www.internetdownloadmanager.com/) installed
- **Browser**: Google Chrome, Microsoft Edge, Brave, Vivaldi, or Chromium (version 114+)

---

## Quick Start (End Users — Prebuilt Release)

No Node.js, .NET SDK, or Administrator privileges required.

1. Download the latest `idm-chrome-bridge-v*-win-x64.zip` from **[GitHub Releases](https://github.com/nook4sh/idm-chrome-bridge/releases)** and extract it to a permanent folder (e.g., `C:\Tools\idm-chrome-bridge`).
2. Double-click **`install.bat`** to register the Native Messaging Host under your current Windows user (`HKEY_CURRENT_USER`).
3. Open `chrome://extensions` (or `edge://extensions`) in your browser:
   - Enable **Developer mode** in the top-right corner.
   - Click **Load unpacked** and select the extracted **`extension`** folder.
4. Pin **IDM Download Bridge** to your browser toolbar.

> **Important**: Keep the extracted folder in place after installation, as the browser launches `host\idm-bridge-host.exe` directly from that path. If you move the folder later, simply run `install.bat` again.

---

## Build from Source (Developers)

### Prerequisites

- [Node.js](https://nodejs.org/) 20 or newer (no external npm packages needed for builds or core tests)
- [.NET 9 SDK](https://dotnet.microsoft.com/download/dotnet/9.0)

### Build & Register

```powershell
git clone https://github.com/nook4sh/idm-chrome-bridge.git
cd idm-chrome-bridge

# Build icons, Manifest V3 extension (extension/dist), and .NET host, then register in HKCU
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/install.ps1
```

Then open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select:

```text
<repo-root>\extension\dist
```

### Development Commands

```powershell
# Full build (assets + extension/dist + host/publish)
npm run build

# Run extension unit/i18n tests and Native Messaging host protocol tests
npm test

# Optional browser regression tests (requires Chrome)
npm ci
npm run test:ui

# Package a standalone self-contained release archive (release/*.zip)
npm run package:release

# Remove HKCU NativeMessagingHosts registry entries
npm run uninstall:host
```

---

## Native Host CLI Reference

`idm-bridge-host.exe` includes built-in management and diagnostic flags:

```powershell
# Register Native Messaging Host in HKCU (Chrome, Edge, Brave, Vivaldi, Chromium)
idm-bridge-host.exe --install

# Authorize an additional custom Extension ID (useful for custom forks)
idm-bridge-host.exe --install --ext-id <32-char-extension-id>

# Print IDM installation, live process, and browser registration diagnostics
idm-bridge-host.exe --doctor

# Dump current IDM download snapshot as formatted JSON
idm-bridge-host.exe --cli-snapshot

# Unregister Native Messaging Host from HKCU and remove host manifest
idm-bridge-host.exe --uninstall
```

---

## Keyboard Shortcuts (Popup & Side Panel)

| Key | Action |
| --- | --- |
| `/` | Focus the search bar |
| `Esc` | Clear active search query or close open drawers |
| `Double-click` a file name | Open completed file (or focus incomplete task in IDM) |

---

## Security & Privacy

- **100% Local Execution**: Neither the browser extension nor `idm-bridge-host.exe` makes any external telemetry or network calls.
- **Task-ID Validation**: File operations (`open_file`, `reveal_file`) accept only integer IDM task IDs and resolve file paths strictly from IDM's own registry entries — arbitrary paths cannot be executed over Native Messaging.
- **Scheme & Argument Sanitization**: `add_download` permits only `http://`, `https://`, and `ftp://` URIs and sanitizes suggested filenames against path traversal and CLI switch injection.
- **Least Privilege**: Native Messaging registration uses `HKEY_CURRENT_USER` only and restricts `allowed_origins` to the extension's deterministic ID.

---

## Uninstallation

1. Run **`uninstall.bat`** (prebuilt release) or **`uninstall.cmd`** / `npm run uninstall:host` (source checkout) to remove the `HKCU` Native Messaging registry entries.
2. Remove **IDM Download Bridge** from `chrome://extensions`.

---

## License

Released under the [MIT License](./LICENSE).
