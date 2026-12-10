import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0;
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  const compressed = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function roundedRectSDF(px, py, halfW, halfH, r) {
  const dx = Math.abs(px) - (halfW - r);
  const dy = Math.abs(py) - (halfH - r);
  const ox = Math.max(dx, 0);
  const oy = Math.max(dy, 0);
  return Math.hypot(ox, oy) + Math.min(Math.max(dx, dy), 0) - r;
}

function drawIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const half = size / 2;
  const radius = size * 0.24;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const nx = x + 0.5 - half;
      const ny = y + 0.5 - half;

      // Outer rounded square mask
      const dBg = roundedRectSDF(nx, ny, half - 0.5, half - 0.5, radius);
      const bgAlpha = Math.max(0, Math.min(1, 0.5 - dBg));
      if (bgAlpha <= 0) continue;

      // Diagonal indigo -> cyan gradient
      const t = (x + y) / (2 * size);
      let r = 37 + t * (14 - 37);   // #2563EB -> #0EA5E9
      let g = 99 + t * (165 - 99);
      let b = 235 + t * (233 - 235);

      // Subtle inner lens ring (circle centered slightly upper-left)
      const lx = nx + size * 0.05;
      const ly = ny + size * 0.05;
      const lensR = size * 0.25;
      const stroke = Math.max(1.2, size * 0.075);
      const distCircle = Math.abs(Math.hypot(lx, ly) - lensR) - stroke / 2;

      // Handle of magnifying lens toward bottom-right
      const hx1 = size * 0.12;
      const hy1 = size * 0.12;
      const hx2 = size * 0.30;
      const hy2 = size * 0.30;
      const vx = hx2 - hx1;
      const vy = hy2 - hy1;
      const proj = Math.max(0, Math.min(1, ((nx - hx1) * vx + (ny - hy1) * vy) / (vx * vx + vy * vy)));
      const distHandle = Math.hypot(nx - (hx1 + proj * vx), ny - (hy1 + proj * vy)) - stroke * 0.55;

      // Crosshair / translation sparkle dots inside lens
      const distCrossH = Math.max(Math.abs(ly) - stroke * 0.32, Math.abs(lx) - lensR * 0.45);
      const distCrossV = Math.max(Math.abs(lx) - stroke * 0.32, Math.abs(ly) - lensR * 0.45);

      const fgDist = Math.min(distCircle, distHandle, distCrossH, distCrossV);
      const fgAlpha = Math.max(0, Math.min(1, 0.5 - fgDist));

      r = r * (1 - fgAlpha) + 255 * fgAlpha;
      g = g * (1 - fgAlpha) + 255 * fgAlpha;
      b = b * (1 - fgAlpha) + 255 * fgAlpha;

      rgba[idx] = Math.round(r);
      rgba[idx + 1] = Math.round(g);
      rgba[idx + 2] = Math.round(b);
      rgba[idx + 3] = Math.round(bgAlpha * 255);
    }
  }

  return encodePNG(size, size, rgba);
}

const outDir = resolve(process.cwd(), 'public/icons');
mkdirSync(outDir, { recursive: true });

for (const size of [16, 32, 48, 128]) {
  const png = drawIcon(size);
  writeFileSync(resolve(outDir, `icon${size}.png`), png);
  console.log(`Generated public/icons/icon${size}.png`);
}
