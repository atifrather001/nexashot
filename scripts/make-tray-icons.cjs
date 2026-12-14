// Generates NexaShot's tray icons: macOS template images (black + alpha, 1x/2x)
// and a colored Windows variant. No dependencies: run `node scripts/make-tray-icons.cjs`.
//
// Motif (from the app icon): a capture frame with three corner brackets, a photo
// inside (mountains + sun) and a pointer clicking at the bottom-right corner.
const fs = require("node:fs");
const zlib = require("node:zlib");
const path = require("node:path");

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

// Design grid is G x G units. paint(x, y) returns [r, g, b] or null (transparent).
const G = 18;
const SS = 6; // supersampling per axis
function png(size, paint) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, n = 0;
      for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
        const c = paint(((x + (sx + 0.5) / SS) / size) * G, ((y + (sy + 0.5) / SS) / size) * G);
        if (c) { r += c[0]; g += c[1]; b += c[2]; n++; }
      }
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = n ? Math.round(r / n) : 0;
      raw[o + 1] = n ? Math.round(g / n) : 0;
      raw[o + 2] = n ? Math.round(b / n) : 0;
      raw[o + 3] = Math.round((n / (SS * SS)) * 255);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0)),
  ]);
}

// --- geometry helpers ---
function inPoly(x, y, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function segDist(x, y, [ax, ay], [bx, by]) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - (ax + t * dx), y - (ay + t * dy));
}
function polyDist(x, y, pts) {
  let d = Infinity;
  for (let i = 0; i < pts.length; i++) d = Math.min(d, segDist(x, y, pts[i], pts[(i + 1) % pts.length]));
  return d;
}
// A stroked polyline with round caps/joins.
function onLine(x, y, pts, w) {
  for (let i = 0; i < pts.length - 1; i++) if (segDist(x, y, pts[i], pts[i + 1]) <= w / 2) return true;
  return false;
}

// --- the glyph ---
const T = 1.8;           // bracket stroke width
const A = 1.6, B = 16.4; // frame edges
const ARM = 4.6;         // bracket arm length
const brackets = [
  [[A, A + ARM], [A, A], [A + ARM, A]],         // top-left
  [[B - ARM, A], [B, A], [B, A + ARM]],         // top-right
  [[A, B - ARM], [A, B], [A + ARM, B]],         // bottom-left
];
const mountains = [[4.0, 13.2], [6.9, 7.6], [8.9, 10.9], [10.3, 9.4], [12.4, 13.2]];
const sun = { x: 12.3, y: 5.6, r: 1.65 };
// Pointer arrow, tip up-left, sitting on the bottom-right corner of the frame.
const cursor = [[0, 0], [0, 9.5], [2.5, 7.3], [4.2, 10.9], [5.8, 10.2], [4.2, 6.7], [7.4, 6.6]]
  .map(([px, py]) => [11.3 + px * 0.68, 10.6 + py * 0.68]);
const GAP = 1.0; // clear moat around the pointer so it reads on its own

function part(x, y) {
  if (inPoly(x, y, cursor)) return "cursor";
  if (polyDist(x, y, cursor) < GAP) return null;
  if (brackets.some((b) => onLine(x, y, b, T))) return "frame";
  if ((x - sun.x) ** 2 + (y - sun.y) ** 2 <= sun.r ** 2) return "sun";
  if (inPoly(x, y, mountains)) return "photo";
  return null;
}

// macOS template: black only; macOS tints it for light/dark menu bars.
const black = (x, y) => (part(x, y) ? [0, 0, 0] : null);

// Windows: colors from the app icon (cyan to violet frame, orange-pink sun, white pointer edge).
const lerp = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const CYAN = [34, 190, 255], VIOLET = [139, 92, 246], SUNC = [255, 128, 96], WHITE = [255, 255, 255], INK = [76, 29, 149];
function color(x, y) {
  const p = part(x, y);
  if (!p) return null;
  const t = Math.max(0, Math.min(1, (x + y) / (2 * G)));
  if (p === "sun") return SUNC;
  if (p === "cursor") return polyDist(x, y, cursor) < 0.75 ? INK : WHITE;
  return lerp(CYAN, VIOLET, t);
}

const out = process.argv[2] || path.join(__dirname, "..", "electron", "assets");
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, "trayTemplate.png"), png(18, black));
fs.writeFileSync(path.join(out, "trayTemplate@2x.png"), png(36, black));
fs.writeFileSync(path.join(out, "tray-win.png"), png(32, color));
console.log("tray icons written to", out);
