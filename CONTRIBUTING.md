# Contributing to IDM Download Bridge

Thank you for your interest in contributing to **IDM Download Bridge**!

## Development Prerequisites

- **OS**: Windows 10 / 11 (x64)
- **Node.js**: v20 or newer. The build and `npm test` require only built-in Node modules.
- **.NET SDK**: .NET 9.0 SDK (`net9.0-windows`)

## Repository Layout

- `extension/` — Manifest V3 Chromium extension source (`src/`, `public/`, `manifest.template.json`, `extension-key.json`)
- `host/IdmBridgeHost/` — C# (.NET 9) Native Messaging Host (`Program.cs`, `IdmRegistryReader.cs`, `IdmLiveMonitor.cs`, `IdmActions.cs`, `HostInstaller.cs`, `Models.cs`)
- `tools/` — Asset generator, extension builder, and automated test suites
- `scripts/` — PowerShell setup, uninstallation, and standalone release packaging scripts

## Building & Testing Locally

```powershell
# Build assets, extension bundle, and Native Messaging Host
npm run build

# Run all unit, i18n parity, and Native Messaging protocol tests
npm test

# Optional UI regression tests with your installed Chrome and a mock IDM connection
npm ci
npm run test:ui
```

## Internationalization (i18n) Guidelines

When adding or updating UI strings:

1. Update all four locales (`en`, `zh_CN`, `zh_TW`, `ja`) in `extension/src/i18n.js` (and `extension/public/_locales/*/messages.json` if touching manifest metadata).
2. Keep template placeholders (such as `{count}` or `{pct}`) identical across every locale.
3. Run `npm run test:ext` — the test suite enforces 100% key and placeholder parity across all locales.

## Commit Message Convention

This repository follows the **[Conventional Commits](https://www.conventionalcommits.org/)** specification, written in English:

- `feat(host): ...` / `feat(extension): ...` — new user-facing capabilities
- `fix(host): ...` / `fix(extension): ...` — bug fixes
- `refactor: ...` — internal code restructuring without behavioral changes
- `build: ...` / `ci: ...` — build scripts, packaging, or GitHub Actions workflows
- `docs: ...` — documentation updates
- `test: ...` — adding or updating automated tests
- `chore: ...` — repository maintenance
