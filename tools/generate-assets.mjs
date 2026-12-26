import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const keyFile = path.join(rootDir, 'extension', 'extension-key.json');
const iconsDir = path.join(rootDir, 'extension', 'public', 'icons');

fs.rmSync(iconsDir, { recursive: true, force: true });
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

function inRotatedBar(px, py, ax, ay, bx, by, halfThickness) {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy);
  const ux = dx / len;
  const uy = dy / len;
  const rx = px - ax;
  const ry = py - ay;
  const proj = rx * ux + ry * uy;
  const perp = Math.abs(-rx * uy + ry * ux);
  return proj >= 0 && proj <= len && perp <= halfThickness;
}

/**
 * Precision Architectural Stamp Icon (Anodized Paper + Graphite Ink + Signal Cobalt)
 * Matches the extension's `.file-stamp` & `.transfer-module` visual system:
 * - Crisp warm-white Anodized Paper tile (#F7F7F5) with a sharp 1px Graphite border (#27272A)
 *   so it reads crisply on BOTH light (#F1F3F4 / #FFFFFF) and dark (#202124) browser toolbars.
 * - Sharp architectural Graphite Ink (#18181B) geometric chevron arrow (crisp mitered terminals,
 *   zero bubbly round-cap strokes, zero gradients).
 * - Signature bottom Signal Cobalt (#0055FF) segmented transfer track anchored flush across the
 *   lower band of the stamp (mirroring the UI's file-stamp base bar & active progress meter).
 */
function sampleIconPixel(nx, ny, size) {
  // Pixel-aligned outer bounds: leave 0.5px breathing room for clean AA at all sizes
  const pad = size <= 16 ? 0.03 : 0.055;
  const half = 0.5 - pad;
  const radius = 0.165;

  const dOuter = sdRoundedBox(nx, ny, 0.5, 0.5, half, half, radius);
  if (dOuter > 0) return [0, 0, 0, 0];

  // Crisp 1px structural border (#27272A)
  const borderWidth = size <= 16 ? (1.05 / size) : Math.max(0.024, 1.25 / size);

  // Continuous 1px Graphite structural bezel (#27272A) framing the entire stamp
  if (dOuter > -borderWidth) {
    return [39, 39, 42, 255];
  }

  // Bottom Signal Cobalt transfer band (flush inside the bezel, y >= 0.755)
  const bandTop = 0.755;
  if (ny >= bandTop) {
    // Segmented IDM multi-connection progress split:
    // Left 68%: Signal Cobalt (#0055FF), crisp divider, Right remainder: recessed track (#D4D4D8)
    if (nx > 0.68 && nx < 0.715) {
      return [39, 39, 42, 255]; // crisp 1px graphite divider tick
    }
    if (nx >= 0.715) {
      return [212, 212, 216, 255]; // remaining meter track
    }
    return [0, 85, 255, 255]; // Signal Cobalt (#0055FF)
  }

  // Crisp hairline rule separating the paper field and the bottom transfer meter
  if (ny >= bandTop - Math.max(0.018, 1.0 / size)) {
    return [39, 39, 42, 255];
  }

  // Analytic razor-sharp 45-degree mitered arrow in Graphite Ink (#18181B)
  const halfStem = size <= 16 ? 0.066 : 0.055;
  const dx = Math.abs(nx - 0.5);
  const tipCenterY = 0.545;
  const wingHalfPerp = size <= 16 ? 0.062 : 0.052;
  const wingHalfVert = wingHalfPerp * Math.SQRT2;

  // Vertical stem extending cleanly into the chevron spine
  const inStem = dx <= halfStem && ny >= 0.19 && ny <= tipCenterY;

  // Exact 45-degree chevron with sharp bottom point and perpendicular outer terminals
  const spineY = tipCenterY - dx;
  const alongWing = dx + (tipCenterY - ny); // distance along 45-deg wing axis (* sqrt(2))
  const wingMaxReach = 0.37;
  const inChevron = Math.abs(ny - spineY) <= wingHalfVert && alongWing <= wingMaxReach && ny <= tipCenterY + wingHalfVert;

  if (inStem || inChevron) {
    return [24, 24, 27, 255]; // #18181B Graphite Ink
  }

  // Base surface: Anodized Paper (#F7F7F5)
  return [247, 247, 245, 255];
}

function renderIconPng(size) {
  const ss = 8; // 8x8 supersampling (64 samples/pixel) for razor-sharp diagonals
  const buf = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let sr = 0, sg = 0, sb = 0, sa = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const nx = (x + (sx + 0.5) / ss) / size;
          const ny = (y + (sy + 0.5) / ss) / size;
          const [pr, pg, pb, pa] = sampleIconPixel(nx, ny, size);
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
  const outPath = path.join(iconsDir, `bridge-${size}.png`);
  fs.writeFileSync(outPath, png);
  console.log(`[icon] Wrote ${outPath} (${png.length} bytes)`);
}
