// Рисует графику Shard без сторонних библиотек:
//   build/icon.ico            — значок приложения (и тихого установщика для обновлений)
//   build/setup/setup.ico     — значок установщика Shard-Setup.exe: кристалл со стрелкой «скачать»
//   build/setup/logo-N.bmp    — кристалл на тёмном фоне для окна установщика (под разные масштабы экрана)
//   build/setup/preview.png, setup-preview.png — превью значков
//   src/pages/common/logo.svg — кристалл для внутренних страниц (новая вкладка, настройки)
// Запуск: node scripts/make-art.js
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = path.join(__dirname, '..');
const BG = [0x1e, 0x1f, 0x24]; // фон окна установщика, как у браузера

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), 255];

// Кристалл-осколок в системе координат 256x256
function crystal() {
  const rot = (deg, cx, cy, pts) => {
    const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
    return pts.map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c]);
  };
  const top = [0, -100], UR = [40, -38], LR = [30, 72], bot = [0, 104], LL = [-30, 72], UL = [-40, -38];
  const r1 = [6, -38], r2 = [3, 72];
  const big = (pts) => rot(22, 140, 124, pts);
  const small = (pts) => rot(-18, 70, 186, pts);
  return [
    { poly: big([top, UL, LL, bot, r2, r1]), color: hex('#5b3fd6') },
    { poly: big([top, r1, r2, bot, LR, UR]), color: hex('#8f74ff') },
    { poly: big([top, UR, r1]), color: hex('#c9bbff') },
    { poly: big([UL, r1, r2, LL]), color: hex('#6d52e8') },
    { poly: small([[0, -34], [14, 0], [0, 30], [-14, 0]]), color: hex('#8f74ff') },
    { poly: small([[0, -34], [14, 0], [0, 0]]), color: hex('#c9bbff') },
  ];
}

function inPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function inRoundRect(x, y, size, r) {
  const cx = Math.min(Math.max(x, r), size - r), cy = Math.min(Math.max(y, r), size - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r && x >= 0 && y >= 0 && x <= size && y <= size;
}

// Значок «скачать» в правом нижнем углу (для значка установщика)
const BADGE = { cx: 182, cy: 182, ring: 58, r: 50 };
const ARROW = [
  [[173, 148], [191, 148], [191, 180], [173, 180]], // стержень
  [[152, 176], [212, 176], [182, 208]], // наконечник
  [[156, 214], [208, 214], [208, 222], [156, 222]], // черта «на диск»
];

// mode 'icon': кристалл на скруглённом квадрате, прозрачные углы
// mode 'setup': то же со стрелкой «скачать»
// mode 'logo': кристалл с мягким свечением на сплошном фоне BG (для BMP без прозрачности)
function render(size, mode) {
  const S = 4, k = 256 / size, list = crystal();
  const px = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) {
        const X = (x + (sx + 0.5) / S) * k, Y = (y + (sy + 0.5) / S) * k;
        let c = null;
        if (mode === 'icon' || mode === 'setup') {
          if (inRoundRect(X, Y, 256, 58)) {
            const t = Y / 256;
            c = [Math.round(0x2c * (1 - t) + 0x14 * t), Math.round(0x26 * (1 - t) + 0x12 * t), Math.round(0x48 * (1 - t) + 0x22 * t), 255];
          }
        } else {
          // свечение: фиолетовый, тающий к краям
          const d = Math.hypot(X - 128, Y - 128) / 128;
          const glow = Math.max(0, 1 - d) ** 2 * 0.35;
          c = [Math.round(BG[0] + (0x7c - BG[0]) * glow), Math.round(BG[1] + (0x5c - BG[1]) * glow), Math.round(BG[2] + (0xff - BG[2]) * glow), 255];
        }
        for (const s of list) if (inPoly(X, Y, s.poly)) c = s.color;
        if (mode === 'setup') {
          const d = Math.hypot(X - BADGE.cx, Y - BADGE.cy);
          if (d <= BADGE.ring) c = [0x17, 0x13, 0x28, 255]; // тёмная обводка отделяет значок от кристалла
          if (d <= BADGE.r) {
            const t = (Y - (BADGE.cy - BADGE.r)) / (2 * BADGE.r);
            c = [Math.round(0x9a * (1 - t) + 0x6a * t), Math.round(0x80 * (1 - t) + 0x4a * t), Math.round(0xff * (1 - t) + 0xe6 * t), 255];
          }
          for (const a of ARROW) if (inPoly(X, Y, a)) c = [255, 255, 255, 255];
        }
        if (c) { r += c[0] * c[3]; g += c[1] * c[3]; b += c[2] * c[3]; a += c[3]; }
      }
      const i = (y * size + x) * 4, n = S * S;
      px[i] = a ? Math.round(r / a) : 0; px[i + 1] = a ? Math.round(g / a) : 0; px[i + 2] = a ? Math.round(b / a) : 0; px[i + 3] = Math.round(a / n);
    }
  }
  return px; // RGBA сверху вниз
}

// Кадр ICO в формате BMP (32 бита с прозрачностью)
function icoFrame(size, rgba) {
  const header = Buffer.alloc(40);
  header.writeUInt32LE(40, 0); header.writeInt32LE(size, 4); header.writeInt32LE(size * 2, 8);
  header.writeUInt16LE(1, 12); header.writeUInt16LE(32, 14); header.writeUInt32LE(size * size * 4, 20);
  const pixels = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const s = (y * size + x) * 4, d = ((size - 1 - y) * size + x) * 4;
    pixels[d] = rgba[s + 2]; pixels[d + 1] = rgba[s + 1]; pixels[d + 2] = rgba[s]; pixels[d + 3] = rgba[s + 3];
  }
  return Buffer.concat([header, pixels, Buffer.alloc(Math.ceil(size / 32) * 4 * size)]);
}

function writeIco(file, sizes, mode) {
  const images = sizes.map((s) => icoFrame(s, render(s, mode)));
  const dir = Buffer.alloc(6); dir.writeUInt16LE(1, 2); dir.writeUInt16LE(sizes.length, 4);
  let offset = 6 + 16 * sizes.length;
  const entries = sizes.map((s, i) => {
    const e = Buffer.alloc(16);
    e[0] = s === 256 ? 0 : s; e[1] = s === 256 ? 0 : s; e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6);
    e.writeUInt32LE(images[i].length, 8); e.writeUInt32LE(offset, 12); offset += images[i].length;
    return e;
  });
  fs.writeFileSync(file, Buffer.concat([dir, ...entries, ...images]));
}

// Обычный 24-битный BMP (для окна установщика)
function writeBmp(file, size, rgba) {
  const row = Math.ceil((size * 3) / 4) * 4;
  const data = Buffer.alloc(row * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const s = (y * size + x) * 4, d = (size - 1 - y) * row + x * 3;
    data[d] = rgba[s + 2]; data[d + 1] = rgba[s + 1]; data[d + 2] = rgba[s];
  }
  const head = Buffer.alloc(54);
  head.write('BM', 0); head.writeUInt32LE(54 + data.length, 2); head.writeUInt32LE(54, 10);
  head.writeUInt32LE(40, 14); head.writeInt32LE(size, 18); head.writeInt32LE(size, 22);
  head.writeUInt16LE(1, 26); head.writeUInt16LE(24, 28); head.writeUInt32LE(data.length, 34);
  fs.writeFileSync(file, Buffer.concat([head, data]));
}

function writePng(file, size, rgba) {
  const table = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = table[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  fs.writeFileSync(file, Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}

const setupDir = path.join(ROOT, 'build', 'setup');
fs.mkdirSync(setupDir, { recursive: true });
const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256];
writeIco(path.join(ROOT, 'build', 'icon.ico'), ICO_SIZES, 'icon');
writeIco(path.join(setupDir, 'setup.ico'), ICO_SIZES, 'setup');
// Логотип 96 логических пикселей для масштабов экрана 100/125/150/175/200%
for (const scale of [100, 125, 150, 175, 200]) {
  const size = Math.round((96 * scale) / 100);
  writeBmp(path.join(setupDir, `logo-${scale}.bmp`), size, render(size, 'logo'));
}
writePng(path.join(setupDir, 'preview.png'), 256, render(256, 'icon'));
writePng(path.join(setupDir, 'setup-preview.png'), 256, render(256, 'setup'));
writePng(path.join(setupDir, 'setup-preview-32.png'), 32, render(32, 'setup'));
writePng(path.join(setupDir, 'logo-preview.png'), 192, render(192, 'logo'));
// Тот же кристалл векторами
{
  const list = crystal(), pts = list.flatMap((s) => s.poly);
  const pad = 4, xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x0 = Math.floor(Math.min(...xs)) - pad, y0 = Math.floor(Math.min(...ys)) - pad;
  const w = Math.ceil(Math.max(...xs)) + pad - x0, h = Math.ceil(Math.max(...ys)) + pad - y0;
  const toHex = (c) => '#' + c.slice(0, 3).map((v) => v.toString(16).padStart(2, '0')).join('');
  const polys = list.map((s) => `  <polygon fill="${toHex(s.color)}" points="${s.poly.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}"/>`);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0} ${y0} ${w} ${h}">\n${polys.join('\n')}\n</svg>\n`;
  const out = path.join(ROOT, 'src', 'pages', 'common');
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'logo.svg'), svg);
}
console.log('Графика готова');
