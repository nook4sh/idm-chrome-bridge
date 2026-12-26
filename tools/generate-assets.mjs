import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const keyFile = path.join(rootDir, 'extension', 'extension-key.json');
const iconsDir = path.join(rootDir, 'extension', 'public', 'icons');

fs.mkdirSync(iconsDir, { recursive: true });

// 1. Generate or load deterministic RSA-2048 public key so Chrome assigns a fixed Extension ID
function computeExtensionIdFromSpkiDer(spkiDerBuffer) {
  const hashHex = crypto.createHash('sha256').update(spkiDerBuffer).digest('hex').slice(0, 32);
  let extId = '';
  for (let i = 0; i < hashHex.length; i++) {
    const nibble = parseInt(hashHex[i], 16);
    extId += String.fromCharCode(97 + nibble); // 'a' (97) .. 'p' (112)
  }
  return extId;
}

let keyData;
if (fs.existsSync(keyFile)) {
  keyData = JSON.parse(fs.readFileSync(keyFile, 'utf8'));
  console.log(`[key] Loaded existing Extension ID: ${keyData.extensionId}`);
} else {
  const { publicKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'der' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
  });
  const manifestKey = publicKey.toString('base64');
  const extensionId = computeExtensionIdFromSpkiDer(publicKey);
  keyData = {
    extensionId,
    manifestKey,
    nativeHostName: 'com.idm_chrome.bridge'
  };
  fs.writeFileSync(keyFile, JSON.stringify(keyData, null, 2) + '\n', 'utf8');
  console.log(`[key] Generated new deterministic Extension ID: ${extensionId}`);
}

// 2. Pure-Node PNG Encoder + 4x Supersampled Vector Renderer for crisp icons (16, 32, 48, 128)
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodeRgbaPng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 6;  // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter: None
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}

// Signed distance helpers in normalized [0, 1] coordinates
function sdRoundedBox(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - hw + r;
  const qy = Math.abs(py - cy) - hh + r;
  const outDist = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const inDist = Math.min(Math.max(qx, qy), 0);
  return outDist + inDist - r;
}

function sdSegment(px, py, ax, ay, bx, by) {
  const pax = px - ax, pay = py - ay;
  const bax = bx - ax, bay = by - ay;
  const h = Math.max(0, Math.min(1, (pax * bax + pay * bay) / (bax * bax + bay * bay)));
  return Math.hypot(pax - bax * h, pay - bay * h);
}

function sampleIconPixel(nx, ny) {
  // Rounded squircle background: [0.06..0.94]
  const dBg = sdRoundedBox(nx, ny, 0.5, 0.5, 0.44, 0.44, 0.21);
  if (dBg > 0.005) return [0, 0, 0, 0];

  // Rich emerald-cyan-blue diagonal gradient (IDM green + Chrome blue fusion!)
  const t = Math.max(0, Math.min(1, (nx * 0.55 + ny * 0.75 - 0.08)));
  let r = Math.round(14 * (1 - t) + 29 * t);
  let g = Math.round(182 * (1 - t) + 112 * t);
  let b = Math.round(145 * (1 - t) + 238 * t);

  // Subtle top highlight sheen
  const sheen = Math.max(0, 0.24 - ny) * 1.1;
  r = Math.min(255, Math.round(r + sheen * 75));
  g = Math.min(255, Math.round(g + sheen * 75));
  b = Math.min(255, Math.round(b + sheen * 75));

  // White glyph: bold rounded download arrow + tray bar
  const stroke = 0.068;
  // Vertical shaft: (0.50, 0.23) -> (0.50, 0.60)
  const dShaft = sdSegment(nx, ny, 0.50, 0.23, 0.50, 0.59) - stroke;
  // Left wing: (0.33, 0.45) -> (0.50, 0.62)
  const dLeft = sdSegment(nx, ny, 0.33, 0.45, 0.50, 0.62) - stroke;
  // Right wing: (0.67, 0.45) -> (0.50, 0.62)
  const dRight = sdSegment(nx, ny, 0.67, 0.45, 0.50, 0.62) - stroke;
  // Bottom tray pill: (0.30, 0.75) -> (0.70, 0.75)
  const dTray = sdSegment(nx, ny, 0.30, 0.755, 0.70, 0.755) - (stroke * 0.85);

  const dGlyph = Math.min(dShaft, dLeft, dRight, dTray);

  // Soft drop shadow under glyph
  const dShadow = Math.min(
    sdSegment(nx, ny - 0.025, 0.50, 0.23, 0.50, 0.59) - stroke,
    sdSegment(nx, ny - 0.025, 0.33, 0.45, 0.50, 0.62) - stroke,
    sdSegment(nx, ny - 0.025, 0.67, 0.45, 0.50, 0.62) - stroke,
    sdSegment(nx, ny - 0.025, 0.30, 0.755, 0.70, 0.755) - (stroke * 0.85)
  );
  if (dShadow < 0) {
    r = Math.round(r * 0.76);
    g = Math.round(g * 0.76);
    b = Math.round(b * 0.76);
  }

  if (dGlyph < 0) {
    r = 255;
    g = 255;
    b = 255;
  }

  return [r, g, b, 255];
}

function renderIconPng(size) {
  const ss = 4; // 4x4 supersampling
  const buf = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let sr = 0, sg = 0, sb = 0, sa = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const nx = (x + (sx + 0.5) / ss) / size;
          const ny = (y + (sy + 0.5) / ss) / size;
          const [pr, pg, pb, pa] = sampleIconPixel(nx, ny);
          const alphaNorm = pa / 255;
          sr += pr * alphaNorm;
          sg += pg * alphaNorm;
          sb += pb * alphaNorm;
          sa += pa;
        }
      }
      const samples = ss * ss;
      const outA = Math.round(sa / samples);
      const idx = (y * size + x) * 4;
      if (outA > 0) {
        const totalAlphaNorm = (sa / 255);
        buf[idx] = Math.min(255, Math.round(sr / totalAlphaNorm));
        buf[idx + 1] = Math.min(255, Math.round(sg / totalAlphaNorm));
        buf[idx + 2] = Math.min(255, Math.round(sb / totalAlphaNorm));
        buf[idx + 3] = outA;
      }
    }
  }
  return encodeRgbaPng(size, size, buf);
}

for (const size of [16, 32, 48, 128]) {
  const png = renderIconPng(size);
  const outPath = path.join(iconsDir, `icon-${size}.png`);
  fs.writeFileSync(outPath, png);
  console.log(`[icon] Wrote ${outPath} (${png.length} bytes)`);
}
