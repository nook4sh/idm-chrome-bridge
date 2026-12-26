# IDM Download Bridge

[English](./README.md) | **简体中文**

[![CI](https://github.com/nook4sh/idm-chrome-bridge/actions/workflows/ci.yml/badge.svg)](https://github.com/nook4sh/idm-chrome-bridge/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Platform: Windows](https://img.shields.io/badge/Platform-Windows%2010%2F11-0078D6.svg)](#系统要求)
[![Manifest V3](https://img.shields.io/badge/Chrome%20Extension-Manifest%20V3-34A853.svg)](#架构设计)

把 **Internet Download Manager (IDM)** 的下载队列、实时进度与文件操作直接接入 **Google Chrome** 及 Chromium 内核浏览器（Edge、Brave、Vivaldi 等）——无需在触发下载后频繁切回 IDM 桌面窗口查看进度或寻找文件。

---

## 核心特性

- **系统托盘后台级实时进度同步**
  - IDM 官方仅提供单向发送链接的 COM 接口，没有公开读取队列与进度的 API。本项目通过毫秒级轻量轮询融合三路本地信号：
    1. Windows 注册表元数据（`HKCU\Software\DownloadManager`），自动解码 `EncLNFSW` 真实保存路径（完整支持中文与多语言 Unicode 路径及文件移走检测）。
    2. `%APPDATA%\IDM\DwnlData` 实时分块落盘字节统计。
    3. Win32 跨进程读取 `IDMan.exe`（自适应 32 位 WOW64 与 64 位）内存列表 `SysListView32`，**即便 IDM 最小化隐藏在右下角系统托盘中，也能实时获取精确百分比、实时传输速率与剩余时间**。
- **网页右上角悬浮下载卡片（Shadow DOM）**
  - 当浏览器触发下载并被 IDM 接管时，当前网页右上角自动弹出 Shadow DOM 隔离式悬浮进度卡片（不污染页面样式）；下载完成后可直接点击 **「打开」** 或 **「文件夹」**，无操作 8 秒自动收起（鼠标悬停或键盘聚焦时暂停计时）。
- **工具栏弹窗 + 侧边栏（Side Panel）双视图**
  - 支持点击图标快速查看弹窗，也可在 **Chrome 侧边栏** 打开下载列表。侧栏较窄时，点击 **⋯** 查看更多操作。
  - 支持按 **全部 / 未完成 / 浏览器**、文件类型（**程序、压缩包、视频、音乐、文档、其他**）筛选及即时搜索（快捷键 `/`）。
  - 扩展图标动态角标显示实时进度（如 `48%`、`2↓`）与完成状态（`✓`）。
- **双向联动控制**
  - **打开文件**（或双击已完成任务的文件名）、**在资源管理器中定位高亮文件**（`explorer.exe /select`）。
  - IDM 运行时可直接**暂停或继续**下载，桥接程序核实任务状态后才会提示成功。「未完成」按添加时间排列，暂停和继续时保持原位，完成后保留两秒。「全部」和「浏览器」中主动暂停的任务会留在顶部，直到切换标签或关闭面板。
  - **定位 IDM** 会打开 IDM 主窗口，并在列表中选中对应任务。
  - **发送下载至 IDM**：支持在扩展 `+` 抽屉中粘贴链接，或在任意网页链接、图片、音视频上右键选择 **「使用 IDM 下载」**（优先调用 IDM 官方 `ICIDMLinkTransmitter` COM 接口保留 `Referer`，支持静默直下模式）。
- **四语种国际化（i18n）与深浅色主题**
  - 内置 **简体中文 / English / 繁體中文 / 日本語**，默认自动跟随浏览器语言，也可在设置面板中手动即时切换（右键菜单与页内悬浮卡片同步生效）。
  - 弹窗与侧边栏支持 **跟随系统 / 浅色 / 深色** 三种外观模式，网页悬浮卡片保持深色。
- **零开机后台驻留服务**
  - 基于浏览器标准 **Native Messaging (`stdio`)** 通信机制，无需注册系统服务或占用本地端口；浏览器按需无窗口自动拉起 `idm-bridge-host.exe`，关闭后自动退出。

---

## 架构设计

```mermaid
flowchart LR
    subgraph Browser["Chromium 浏览器 (Manifest V3)"]
        UI["弹窗 & 侧边栏面板"]
        HUD["Shadow DOM 页内悬浮卡片"]
        SW["Background Service Worker"]
        UI <--> SW
        HUD <--> SW
    end

    subgraph Host["idm-bridge-host.exe (.NET 9 Win32)"]
        NM["Native Messaging (stdio JSON)"]
        REG["注册表解析 (EncLNFSW 路径解码)"]
        LV["隐藏 SysListView32 & DwnlData 监控"]
        ACT["COM 发送接口 & 资源管理器动作"]
        NM <--> REG
        NM <--> LV
        NM <--> ACT
    end

    SW <==>|"长度前缀 JSON 流"| NM
    REG -->|"读取"| IDM_REG[("HKCU\\Software\\DownloadManager")]
    LV -->|"读取"| IDM_PROC["IDMan.exe & DwnlData"]
    ACT -->|"发送链接 / 唤醒选中"| IDM_PROC
```

---

## 系统要求

- **操作系统**：Windows 10 / Windows 11 (x64)
- **依赖软件**：已安装 [Internet Download Manager (IDM)](https://www.internetdownloadmanager.com/)
- **支持浏览器**：Google Chrome、Microsoft Edge、Brave、Vivaldi 或 Chromium（114+）

---

## 快速安装（普通用户 — 免环境独立发行包）

无需安装 Node.js 或 .NET 运行时，也无需管理员权限：

1. 前往 **[GitHub Releases](https://github.com/nook4sh/idm-chrome-bridge/releases)** 下载最新的 `idm-chrome-bridge-v*-win-x64.zip`，解压到一个固定目录（例如 `D:\Tools\idm-chrome-bridge`）。
2. 双击运行解压目录中的 **`install.bat`**，将原生通信宿主注册到当前用户注册表（`HKEY_CURRENT_USER`）。
3. 在浏览器地址栏打开 `chrome://extensions`（或 `edge://extensions`）：
   - 开启右上角的 **「开发者模式」**。
   - 点击左上角 **「加载已解压的扩展程序」**，选择解压目录下的 **`extension`** 文件夹。
4. 将 **IDM Download Bridge** 固定到浏览器右上角工具栏即可使用。

> **注意**：安装完成后请勿删除或移动解压目录（浏览器会直接从该路径调用 `host\idm-bridge-host.exe`）。若后续移动了文件夹位置，重新双击一次 `install.bat` 即可更新路径。

---

## 从源码构建（开发者）

### 环境要求

- [Node.js](https://nodejs.org/) 20+（构建和基础测试无需安装第三方 npm 包）
- [.NET 9 SDK](https://dotnet.microsoft.com/download/dotnet/9.0)

### 一键构建与注册

```powershell
git clone https://github.com/nook4sh/idm-chrome-bridge.git
cd idm-chrome-bridge

# 生成图标密钥、构建扩展 (extension/dist)、编译 .NET 宿主并写入 HKCU 注册表
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/install.ps1
```

随后打开 `chrome://extensions`，开启 **「开发者模式」**，点击 **「加载已解压的扩展程序」** 并选择：

```text
<仓库根目录>\extension\dist
```

### 常用开发命令

```powershell
# 完整构建（图标密钥 + extension/dist + host/publish）
npm run build

# 运行前端单元测试（含四语种字典一致性校验）与原生宿主协议集成测试
npm test

# 可选的浏览器回归测试（需安装 Chrome）
npm ci
npm run test:ui

# 打包免 .NET 运行时的独立单文件发行压缩包 (release/*.zip)
npm run package:release

# 卸载当前用户注册表中的 NativeMessagingHosts 项
npm run uninstall:host
```

---

## 原生宿主命令行工具

`idm-bridge-host.exe` 内置了自安装与环境诊断命令：

```powershell
# 注册原生通信宿主（同时支持 Chrome / Edge / Brave / Vivaldi / Chromium）
idm-bridge-host.exe --install

# 额外授权自定义扩展 ID（适用于自行修改公钥的分发版本）
idm-bridge-host.exe --install --ext-id <32位扩展ID>

# 输出 IDM 环境、运行进程与各浏览器注册状态诊断报告
idm-bridge-host.exe --doctor

# 在终端输出当前 IDM 队列 JSON 快照
idm-bridge-host.exe --cli-snapshot

# 清理注册表注册项与宿主清单文件
idm-bridge-host.exe --uninstall
```

---

## 键盘快捷键

| 按键 | 功能 |
| --- | --- |
| `/` | 快速聚焦搜索框 |
| `Esc` | 清空当前搜索词，或收起展开的新建/设置抽屉 |
| `双击文件名` | 直接打开已完成文件（未完成任务则在 IDM 中定位） |

---

## 安全与隐私说明

- **纯本地运行**：浏览器扩展与 `idm-bridge-host.exe` 均不包含任何遥测或外部联网请求。
- **任务 ID 严格校验**：打开文件与定位目录接口仅接收整数型 IDM 任务 ID，由宿主直接从 IDM 注册表核实真实绝对路径，杜绝通过消息通道执行任意路径。
- **参数净化防护**：新建下载仅允许 `http://`、`https://`、`ftp://` 协议，并对文件名做路径穿越及命令行参数注入过滤。
- **最小权限原则**：仅写入当前用户 `HKEY_CURRENT_USER` 注册表，且 `allowed_origins` 严格限定为本扩展 ID。

---

## 卸载方法

1. 双击运行 **`uninstall.bat`**（发行包）或 **`uninstall.cmd`** / `npm run uninstall:host`（源码目录），清理注册表项。
2. 在 `chrome://extensions` 中移除 **IDM Download Bridge** 扩展即可。

---

## 开源协议

本项目基于 [MIT License](./LICENSE) 开源分发。
