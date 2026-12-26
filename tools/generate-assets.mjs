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

function computeExtensionIdFromSpkiDer(spkiDerBuffer) {
  const hashHex = crypto.createHash('sha256').update(spkiDerBuffer).digest('hex').slice(0, 32);
  let extId = '';
  for (let i = 0; i < hashHex.length; i++) {
    const nibble = parseInt(hashHex[i], 16);
    extId += String.fromCharCode(97 + nibble);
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
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0;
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

// Machined Carbon Keycap + Crisp White Arrow + Signal Cobalt Transfer Meter
function sampleIconPixel(nx, ny) {
  const dOuter = sdRoundedBox(nx, ny, 0.5, 0.5, 0.44, 0.44, 0.17);
  if (dOuter > 0.004) return [0, 0, 0, 0];

  // Subtle vertical anodized graphite sheen (#222327 top -> #151619 bottom)
  const v = Math.max(0, Math.min(1, (ny - 0.06) / 0.88));
  let r = Math.round(34 * (1 - v) + 20 * v);
  let g = Math.round(35 * (1 - v) + 21 * v);
  let b = Math.round(39 * (1 - v) + 25 * v);

  // Crisp 1px inner rim highlight (#383A42) with smooth vertical falloff
  if (dOuter > -0.036) {
    const rimBoost = Math.round(14 + (1 - v) * 22);
    r += rimBoost;
    g += rimBoost;
    b += rimBoost + 3;
  }

  // White precision arrow
  const stroke = 0.062;
  const dShaft = sdSegment(nx, ny, 0.50, 0.22, 0.50, 0.56) - stroke;
  const dLeft = sdSegment(nx, ny, 0.34, 0.43, 0.50, 0.59) - stroke;
  const dRight = sdSegment(nx, ny, 0.66, 0.43, 0.50, 0.59) - stroke;
  const dArrow = Math.min(dShaft, dLeft, dRight);

  // Signal Cobalt (#2970FF) precision base meter bar
  const dBar = sdRoundedBox(nx, ny, 0.50, 0.755, 0.22, 0.046, 0.038);

  if (dBar < 0) {
    return [41, 112, 255, 255];
  }

  if (dArrow < 0) {
    return [246, 246, 248, 255];
  }

  return [r, g, b, 255];
}

function renderIconPng(size) {
  const ss = 4;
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
        const totalAlphaNorm = sa / 255;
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
