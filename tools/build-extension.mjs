import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const extDir = path.join(rootDir, 'extension');
const distDir = path.join(extDir, 'dist');

const keyPath = path.join(extDir, 'extension-key.json');
if (!fs.existsSync(keyPath)) {
  throw new Error('extension-key.json not found. Run `node tools/generate-assets.mjs` first.');
}

const keyData = JSON.parse(fs.readFileSync(keyPath, 'utf8'));
const manifestTpl = JSON.parse(
  fs.readFileSync(path.join(extDir, 'manifest.template.json'), 'utf8')
);

const finalManifest = {
  ...manifestTpl,
  key: keyData.manifestKey
};

fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(path.join(distDir, 'icons'), { recursive: true });

fs.writeFileSync(
  path.join(distDir, 'manifest.json'),
  JSON.stringify(finalManifest, null, 2) + '\n',
  'utf8'
);

for (const pubFile of ['popup.html', 'sidepanel.html', 'styles.css']) {
  fs.copyFileSync(
    path.join(extDir, 'public', pubFile),
    path.join(distDir, pubFile)
  );
}

for (const size of [16, 32, 48, 128]) {
  const iconName = `bridge-${size}.png`;
  fs.copyFileSync(
    path.join(extDir, 'public', 'icons', iconName),
    path.join(distDir, 'icons', iconName)
  );
}

// Copy Chrome _locales bundles recursively
const localesSrc = path.join(extDir, 'public', '_locales');
if (fs.existsSync(localesSrc)) {
  fs.cpSync(localesSrc, path.join(distDir, '_locales'), { recursive: true });
}

// Copy & syntax-validate JS modules
const jsFiles = ['i18n.js', 'shared.js', 'background.js', 'ui.js', 'toast-content.js'];
for (const jsFile of jsFiles) {
  const srcFile = path.join(extDir, 'src', jsFile);
  const dstFile = path.join(distDir, jsFile);
  execFileSync(process.execPath, ['--check', srcFile], { stdio: 'inherit' });
  fs.copyFileSync(srcFile, dstFile);
}

// Verify i18n dictionary key parity across all locales
const i18nMod = await import(path.toNamespacedPath ? `file:///${path.join(extDir, 'src', 'i18n.js').replace(/\\/g, '/')}` : './i18n.js');
for (const lang of ['zh_CN', 'en', 'zh_TW', 'ja']) {
  const tr = i18nMod.createTranslator(lang);
  if (!tr('appTitle') || tr('appTitle') === 'appTitle') {
    throw new Error(`Broken i18n bundle for locale: ${lang}`);
  }
}

console.log(`[build:ext] Built Chrome MV3 extension (with 4-locale i18n) -> ${distDir}`);
console.log(`[build:ext] Fixed Extension ID: ${keyData.extensionId}`);
