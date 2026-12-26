import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { MESSAGES, createTranslator, resolveLocale, getToastBundle } from '../extension/src/i18n.js';
import {
  formatBytes,
  formatSpeed,
  describeTransfer,
  transferProgress,
  formatEta,
  extractDomain,
  normalizeCategoryKey,
  getFileKindMeta
} from '../extension/src/shared.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'extension', 'dist');

// 1. Validate deterministic RSA public key -> Extension ID derivation
const keyInfo = JSON.parse(fs.readFileSync(path.join(rootDir, 'extension', 'extension-key.json'), 'utf8'));
const spkiDer = Buffer.from(keyInfo.manifestKey, 'base64');
const hashHex = crypto.createHash('sha256').update(spkiDer).digest('hex').slice(0, 32);
const derivedId = Array.from(hashHex, (ch) => String.fromCharCode(97 + parseInt(ch, 16))).join('');
assert.equal(derivedId, keyInfo.extensionId, 'Derived Extension ID must match extension-key.json');
assert.match(derivedId, /^[a-p]{32}$/);
console.log(`[test:ext] ✓ Verified deterministic Extension ID (${derivedId})`);

// 2. Validate built manifest.json & required files in extension/dist
const manifestPath = path.join(distDir, 'manifest.json');
assert.ok(fs.existsSync(manifestPath), 'extension/dist/manifest.json must exist (run npm run build:ext)');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
assert.equal(manifest.manifest_version, 3);
assert.equal(manifest.default_locale, 'en');
assert.equal(manifest.key, keyInfo.manifestKey);

for (const rel of ['popup.html', 'sidepanel.html', 'styles.css', 'background.js', 'ui.js', 'shared.js', 'i18n.js', 'toast-content.js']) {
  assert.ok(fs.existsSync(path.join(distDir, rel)), `Missing dist asset: ${rel}`);
}
for (const size of [16, 32, 48, 128]) {
  assert.ok(fs.existsSync(path.join(distDir, 'icons', `bridge-${size}.png`)), `Missing bridge-${size}.png`);
}
console.log('[test:ext] ✓ Verified Manifest V3 bundle assets');

// 3. Validate 100% key parity & placeholder parity across all 4 locales
const locales = ['en', 'zh_CN', 'zh_TW', 'ja'];
const baseKeys = Object.keys(MESSAGES.en).sort();
assert.ok(baseKeys.length >= 60, 'Expected comprehensive i18n dictionary');

function extractPlaceholders(str) {
  return Array.from(str.matchAll(/\{(\w+)\}/g), (m) => m[1]).sort().join(',');
}

for (const loc of locales) {
  // Check _locales/<loc>/messages.json
  const chromeLocaleFile = path.join(distDir, '_locales', loc, 'messages.json');
  assert.ok(fs.existsSync(chromeLocaleFile), `Missing Chrome _locales/${loc}/messages.json`);
  const chromeMsgs = JSON.parse(fs.readFileSync(chromeLocaleFile, 'utf8'));
  for (const mk of ['extName', 'shortName', 'extDescription', 'actionTitle']) {
    assert.ok(chromeMsgs[mk]?.message?.length > 0, `Missing ${mk} in _locales/${loc}/messages.json`);
  }

  // Check runtime dictionary key parity and {param} placeholder parity
  const locKeys = Object.keys(MESSAGES[loc]).sort();
  assert.deepEqual(locKeys, baseKeys, `Key mismatch in runtime locale '${loc}'`);

  for (const k of baseKeys) {
    assert.ok(typeof MESSAGES[loc][k] === 'string' && MESSAGES[loc][k].length > 0, `Empty translation for ${loc}.${k}`);
    assert.equal(
      extractPlaceholders(MESSAGES[loc][k]),
      extractPlaceholders(MESSAGES.en[k]),
      `Placeholder mismatch for ${loc}.${k}: '${MESSAGES[loc][k]}' vs '${MESSAGES.en[k]}'`
    );
  }

  const tr = createTranslator(loc);
  assert.equal(tr('appTitle'), chromeMsgs.shortName.message);
  assert.equal(describeTransfer({ state: 'queued' }, tr).label, tr('stateQueued'));
  const active = { state: 'downloading', progress: 99.99, speedBytesPerSec: 1024 };
  assert.equal(describeTransfer(active, tr).label, '99.9%');
  assert.equal(describeTransfer(active, tr, false).label, tr('stateOffline'));
  assert.equal(describeTransfer(active, tr, false).speed, '');
  assert.equal(describeTransfer({ ...active, state: 'paused' }, tr).speed, '');
  assert.equal(describeTransfer({ ...active, downloadedBytes: 512 }, tr).size, '512 B');
  assert.equal(transferProgress({ state: 'completed' }), 100);
  assert.equal(tr.locale, loc);
  assert.ok(tr('statusDownloading', { count: 3 }).includes('3'));
  const bundle = getToastBundle(loc);
  assert.equal(bundle.locale, loc);
  assert.ok(bundle.open.length > 0);
}
assert.equal(resolveLocale('zh_TW'), 'zh_TW');
assert.equal(resolveLocale('ja'), 'ja');
assert.equal(resolveLocale('en'), 'en');
console.log(`[test:ext] ✓ Verified 100% i18n key & placeholder parity across ${locales.length} locales (${baseKeys.length} keys each)`);

// 4. Unit tests for formatting & classification utilities
assert.equal(formatBytes(0, 'Unknown'), 'Unknown');
assert.equal(formatBytes(512), '512 B');
assert.equal(formatBytes(1024 * 1024 * 39.73), '39.73 MB');
assert.equal(formatSpeed(0, '12.45 MB/sec'), '12.45 MB/s');
assert.equal(formatEta('1 min 15 sec', createTranslator('en')), '1m 15s');
assert.equal(extractDomain('github.com'), 'github.com');
assert.equal(extractDomain('', 'https://releases.ubuntu.com/24.04/ubuntu.iso'), 'releases.ubuntu.com');
assert.equal(normalizeCategoryKey({ categoryKey: 'archive' }), 'archive');
assert.equal(normalizeCategoryKey({ categoryId: 1 }), 'app');
assert.equal(normalizeCategoryKey({ fileName: 'movie.mkv' }), 'video');
assert.equal(getFileKindMeta('Windows11.iso', 'archive').label, 'ISO');
console.log('[test:ext] ✓ Verified shared formatting and classification helpers');
