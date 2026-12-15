// Draws the bubble font used for headings and numbers and writes fonts/popcade.ttf.
// Run with: npm run font
//
// Every glyph is a fat line with round ends, like piped icing. Letters are capitals only;
// lowercase maps to the same shapes.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const UPM = 1000;
const H = 700;          // cap height
const W = 178;          // line thickness
const GAP = 24;         // space left and right of each glyph
const half = W / 2;
const CURVE = 7;        // steps per quarter turn

// ---------------------------------------------------------------- outlines
// A contour is a list of points [x, y, onCurve]. Clockwise fills, counterclockwise cuts.

/** Points along a path that bends through `points`, each with its left-hand normal. */
function bend(points, radii) {
  const unit = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; };
  const first = unit(points[0], points[1]);
  const out = [[...points[0], -first[1], first[0]]];
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i];
    const u = unit(points[i - 1], p);
    const v = unit(p, points[i + 1]);
    const side = Math.sign(u[0] * v[1] - u[1] * v[0]);
    const angle = Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1])));
    const r = radii[i] || half + 8;
    const back = r * Math.tan(angle / 2);
    const from = [p[0] - u[0] * back, p[1] - u[1] * back];
    const c = [from[0] - u[1] * side * r, from[1] + u[0] * side * r];
    const a0 = Math.atan2(from[1] - c[1], from[0] - c[0]);
    const steps = Math.max(2, Math.ceil((angle / (Math.PI / 2)) * CURVE));
    for (let k = 0; k <= steps; k++) {
      const a = a0 + (side * angle * k) / steps;
      const [x, y] = [Math.cos(a), Math.sin(a)];
      out.push([c[0] + r * x, c[1] + r * y, -x * side, -y * side]);
    }
  }
  const n = points.length;
  const last = unit(points[n - 2], points[n - 1]);
  out.push([...points[n - 1], -last[1], last[0]]);
  return out;
}

/** A fat line with round ends. `radii[i]` rounds the corner at points[i]. */
function pen(points, radii = [], width = W) {
  const h = width / 2;
  const line = bend(points, radii);
  const cap = ([x, y, nx, ny]) => {
    const a0 = Math.atan2(ny, nx);
    return Array.from({ length: CURVE * 2 - 1 }, (_, k) => { const a = a0 - (Math.PI * (k + 1)) / (CURVE * 2); return [x + h * Math.cos(a), y + h * Math.sin(a), 1]; });
  };
  const [x, y, nx, ny] = line[0];
  return [[
    ...line.map((p) => [p[0] + p[2] * h, p[1] + p[3] * h, 1]),
    ...cap(line[line.length - 1]),
    ...line.map((p) => [p[0] - p[2] * h, p[1] - p[3] * h, 1]).reverse(),
    ...cap([x, y, -nx, -ny]),
  ]];
}
const bar = (x0, y0, x1, y1, width = W) => pen([[x0, y0], [x1, y1]], [], width);

/** Closed ring through a box with rounded corners. */
function loop(x0, y0, x1, y1, r, width = W) {
  const side = (grow) => {
    const q = Math.max(8, r + grow);
    const [a, b, c, d] = [x0 - grow, y0 - grow, x1 + grow, y1 + grow];
    const out = [];
    for (const [cx, cy, a0] of [[a + q, d - q, Math.PI], [c - q, d - q, Math.PI / 2], [c - q, b + q, 0], [a + q, b + q, -Math.PI / 2]]) {
      for (let k = 0; k <= CURVE; k++) { const t = a0 - (Math.PI / 2) * (k / CURVE); out.push([cx + q * Math.cos(t), cy + q * Math.sin(t), 1]); }
    }
    return out;
  };
  return [side(width / 2), side(-width / 2).reverse()];
}

function disc(cx, cy, r) {
  return [Array.from({ length: CURVE * 4 }, (_, k) => { const a = -(Math.PI * 2 * k) / (CURVE * 4); return [cx + r * Math.cos(a), cy + r * Math.sin(a), 1]; })];
}

// ---------------------------------------------------------------- glyphs

const B = half;                   // middle of the bottom line
const T = H - half;               // middle of the top line
const M = H / 2;                  // middle
const glyphs = {};
/** Define a glyph `w` wide. l, r and c are the middles of its left, right and center lines. */
const def = (ch, w, draw) => { glyphs[ch] = { w, contours: draw(half, w - half, w / 2, w).flat() }; };

def('A', 640, (l, r, c) => [pen([[l, B], [c, 850], [r, B]], [0, 98, 0]), bar(l + 110, 206, r - 110, 206, 132)]);
def('B', 570, (l, r) => [bar(l, B, l, T), pen([[l, T], [r - 24, T], [r - 24, M], [l, M]], [0, 130, 130, 0]), pen([[l, M], [r, M], [r, B], [l, B]], [0, 130, 130, 0])]);
def('C', 580, (l, r) => [pen([[r, T - 100], [r, T], [l, T], [l, B], [r, B], [r, B + 100]], [0, 98, 210, 210, 98, 0])]);
def('D', 600, (l, r) => [bar(l, B, l, T), pen([[l, T], [r, T], [r, B], [l, B]], [0, 210, 210, 0])]);
def('E', 510, (l, r) => [pen([[r, T], [l, T], [l, B], [r, B]], [0, 98, 98, 0]), bar(l, M, r - 22, M, 162)]);
def('F', 500, (l, r) => [pen([[r, T], [l, T], [l, B]], [0, 98, 0]), bar(l, M - 14, r - 30, M - 14, 166)]);
def('G', 610, (l, r, c) => [pen([[r, T - 100], [r, T], [l, T], [l, B], [r, B], [r, M - 34], [c + 34, M - 34]], [0, 98, 210, 210, 126, 98, 0])]);
def('H', 600, (l, r) => [bar(l, B, l, T), bar(r, B, r, T), bar(l, M, r, M, 162)]);
def('I', W, (l) => [bar(l, B, l, T)]);
def('J', 510, (l, r) => [pen([[r, T], [r, B], [l, B], [l, B + 100]], [0, 200, 98, 0])]);
def('K', 610, (l, r) => [bar(l, B, l, T), bar(l + 40, M - 50, r, T), bar(l + 170, M + 40, r + 4, B)]);
def('L', 490, (l, r) => [pen([[l, T], [l, B], [r, B]], [0, 98, 0])]);
def('M', 780, (l, r, c) => [bar(l, B, l, T), bar(r, B, r, T), bar(l, T, c, 206), bar(r, T, c, 206)]);
def('N', 640, (l, r) => [bar(l, B, l, T), bar(r, B, r, T), bar(l, T, r, B)]);
def('O', 650, (l, r) => [loop(l, B, r, T, 216)]);
def('P', 570, (l, r) => [bar(l, B, l, T), pen([[l, T], [r, T], [r, M - 60], [l, M - 60]], [0, 158, 158, 0])]);
def('Q', 660, (l, r, c) => [loop(l, B, r - 8, T, 216), bar(c + 56, 236, r + 8, B - 12)]);
def('R', 590, (l, r, c) => [bar(l, B, l, T), pen([[l, T], [r - 4, T], [r - 4, M - 36], [l, M - 36]], [0, 146, 146, 0]), bar(c + 4, M - 40, r + 4, B)]);
def('S', 550, (l, r) => [pen([[r - 14, T], [l, T], [l, M], [r, M], [r, B], [l + 14, B]], [0, 130, 130, 130, 130, 0])]);
def('T', 560, (l, r, c) => [bar(l, T, r, T), bar(c, B, c, T)]);
def('U', 610, (l, r) => [pen([[l, T], [l, B], [r, B], [r, T]], [0, 210, 210, 0])]);
def('V', 620, (l, r, c) => [pen([[l, T], [c, -173], [r, T]], [0, 98, 0])]);
def('W', 880, (l, r, c) => [bar(l, T, (l + c) / 2, B), bar((l + c) / 2, B, c, T - 110), bar(c, T - 110, (r + c) / 2, B), bar((r + c) / 2, B, r, T)]);
def('X', 610, (l, r) => [bar(l, B, r, T), bar(l, T, r, B)]);
def('Y', 600, (l, r, c) => [bar(l, T, c, M - 24), bar(r, T, c, M - 24), bar(c, B, c, M - 24)]);
def('Z', 550, (l, r) => [bar(l, T, r, T), bar(l, B, r, B), bar(r, T, l, B)]);

// Digits share one width so counters do not jump around.
const N = 560;
def('0', N, (l, r) => [loop(l + 4, B, r - 4, T, 186)]);
def('1', N, (l, r, c) => [bar(c + 34, B, c + 34, T), bar(c + 34, T, l + 66, T - 124)]);
def('2', N, (l, r) => [pen([[l + 8, T], [r, T], [r, M], [l, M], [l, B], [r, B]], [0, 130, 130, 130, 98, 0])]);
def('3', N, (l, r) => [pen([[l, T], [r, T], [r, M], [l + 84, M]], [0, 130, 130, 0]), pen([[l + 84, M], [r, M], [r, B], [l, B]], [0, 130, 130, 0])]);
def('4', N, (l, r) => [pen([[l + 8, T], [l + 8, M - 70], [r, M - 70]], [0, 98, 0]), bar(r - 66, B, r - 66, T)]);
def('5', N, (l, r) => [pen([[r - 10, T], [l + 4, T], [l + 4, M], [r, M], [r, B], [l + 4, B]], [0, 96, 96, 130, 130, 0])]);
def('6', N, (l, r) => [loop(l, B, r, M + 56, 150), pen([[l, M - 60], [l, T], [r - 30, T]], [0, 196, 0])]);
def('7', N, (l, r, c) => [bar(l, T, r, T), bar(r, T, c - 46, B)]);
def('8', N, (l, r) => [loop(l + 16, M, r - 16, T, 130), loop(l, B, r, M, 130)]);
def('9', N, (l, r) => [loop(l, M - 56, r, T, 150), pen([[r, M + 60], [r, B], [l + 30, B]], [0, 196, 0])]);

def(' ', 170, () => []);
def('.', 190, () => [disc(95, 95, 95)]);
def(',', 190, () => [disc(95, 95, 95), bar(104, 66, 52, -62, 92)]);
def(':', 190, () => [disc(95, 130, 92), disc(95, 480, 92)]);
def('!', 200, () => [disc(100, 95, 95), bar(100, 306, 100, H - 92, 184)]);
def('?', 520, (l, r, c) => [pen([[l, T], [r, T], [r, M + 20], [c, M + 20], [c, 286]], [0, 120, 120, 84, 0], 168), disc(c, 95, 95)]);
def('+', 460, (l, r, c, w) => [bar(66, M, w - 66, M, 132), bar(c, M - 164, c, M + 164, 132)]);
def('−', 420, (l, r, c, w) => [bar(66, M, w - 66, M, 132)]);
def('-', 340, (l, r, c, w) => [bar(66, M - 30, w - 66, M - 30, 132)]);
def('×', 450, (l, r, c) => [bar(c - 126, M - 156, c + 126, M + 96, 136), bar(c - 126, M + 96, c + 126, M - 156, 136)]);
def('=', 440, (l, r, c, w) => [bar(62, M + 104, w - 62, M + 104, 124), bar(62, M - 104, w - 62, M - 104, 124)]);
def('/', 460, (l, r, c, w) => [bar(74, 74, w - 74, H - 74, 148)]);
def('\'', 160, () => [bar(80, H - 80, 80, H - 190, 150)]);
def('’', 190, () => [disc(95, H - 95, 92), bar(104, H - 110, 56, H - 236, 88)]);
def('%', 700, (l, r, c, w) => [bar(210, 66, w - 210, H - 66, 128), loop(84, H - 250, 206, H - 84, 60, 120), loop(w - 206, 84, w - 84, 250, 60, 120)]);
def('(', 290, () => [pen([[220, H + 10], [78, H - 140], [78, 140], [220, -10]], [0, 150, 150, 0], 136)]);
def(')', 290, () => [pen([[70, H + 10], [212, H - 140], [212, 140], [70, -10]], [0, 150, 150, 0], 136)]);
def('&', 640, (l, r) => [loop(l + 34, M + 10, 360, T, 110, 160), loop(l, B, 400, M + 10, 128, 170), bar(330, 300, r + 6, B - 4, 160), bar(r - 10, 320, 380, B, 150)]);
def('·', 190, () => [disc(95, M, 88)]);

// ---------------------------------------------------------------- TrueType

class Bytes {
  constructor() { this.b = []; }
  u8(n) { this.b.push(n & 255); return this; }
  u16(n) { return this.u8(n >> 8).u8(n); }
  i16(n) { return this.u16(n & 0xffff); }
  u32(n) { return this.u16(Math.floor(n / 65536) & 0xffff).u16(n & 0xffff); }
  tag(s) { for (const c of s) this.u8(c.charCodeAt(0)); return this; }
  pad() { while (this.b.length % 4) this.b.push(0); return this; }
  get length() { return this.b.length; }
}

const order = ['.notdef', ...Object.keys(glyphs)];
glyphs['.notdef'] = { w: 400, contours: [...loop(60, 60, 340, 640, 60, 100)] };

function glyphData(g) {
  const out = new Bytes();
  // Adjacent duplicate points upset some rasterizers.
  const contours = g.contours.map((c) => {
    const pts = c.map(([x, y, on]) => [Math.round(x) + GAP, Math.round(y), on]);
    return pts.filter((p, i) => { const q = pts[(i + pts.length - 1) % pts.length]; return !(p[2] && q[2] && p[0] === q[0] && p[1] === q[1]); });
  }).filter((c) => c.length > 2);
  if (!contours.length) return { bytes: [], box: [0, 0, 0, 0], points: 0, contours: 0 };
  const all = contours.flat();
  const xs = all.map((p) => p[0]);
  const ys = all.map((p) => p[1]);
  const bounds = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  out.i16(contours.length);
  bounds.forEach((n) => out.i16(n));
  let end = -1;
  for (const c of contours) { end += c.length; out.u16(end); }
  out.u16(0);
  // 0x40 on the first point says that contours overlap.
  all.forEach((p, i) => out.u8((p[2] ? 1 : 0) | (i === 0 ? 0x40 : 0)));
  let px = 0;
  for (const p of all) { out.i16(p[0] - px); px = p[0]; }
  let py = 0;
  for (const p of all) { out.i16(p[1] - py); py = p[1]; }
  return { bytes: out.pad().b, box: bounds, points: all.length, contours: contours.length };
}

const built = order.map((ch) => {
  const g = glyphs[ch];
  return { ch, advance: g.w + GAP * 2, ...glyphData(g) };
});

const tables = {};

// glyf + loca
const glyf = new Bytes();
const loca = new Bytes();
for (const g of built) { loca.u32(glyf.length); glyf.b.push(...g.bytes); }
loca.u32(glyf.length);
tables.glyf = glyf;
tables.loca = loca;

// hmtx + hhea
const hmtx = new Bytes();
for (const g of built) hmtx.u16(g.advance).i16(g.box[0]);
tables.hmtx = hmtx;
const yMax = Math.max(...built.map((g) => g.box[3]));
const yMin = Math.min(...built.map((g) => g.box[1]));
const xMax = Math.max(...built.map((g) => g.box[2]));
const ASCENT = 820;
const DESCENT = 180;
tables.hhea = new Bytes().u32(0x00010000).i16(ASCENT).i16(-DESCENT).i16(0)
  .u16(Math.max(...built.map((g) => g.advance))).i16(0).i16(0).i16(xMax)
  .i16(1).i16(0).i16(0).i16(0).i16(0).i16(0).i16(0).i16(0).u16(built.length);

tables.maxp = new Bytes().u32(0x00010000).u16(built.length)
  .u16(Math.max(...built.map((g) => g.points))).u16(Math.max(...built.map((g) => g.contours)))
  .u16(0).u16(0).u16(2).u16(0).u16(0).u16(0).u16(0).u16(0).u16(0).u16(0).u16(0);

tables.head = new Bytes().u32(0x00010000).u32(0x00010000).u32(0).u32(0x5f0f3cf5)
  .u16(3).u16(UPM).u32(0).u32(3850000000).u32(0).u32(3850000000)
  .i16(0).i16(yMin).i16(xMax).i16(yMax).u16(1).u16(8).i16(2).i16(1).i16(0);

// cmap: format 4, one segment per run of codes
const pairs = [];
built.forEach((g, i) => {
  if (g.ch === '.notdef') return;
  pairs.push([g.ch.codePointAt(0), i]);
  if (g.ch >= 'A' && g.ch <= 'Z') pairs.push([g.ch.toLowerCase().codePointAt(0), i]);
  if (g.ch === '’') pairs.push([0x2018, i]);
  if (g.ch === ' ') pairs.push([0x00a0, i]);
});
pairs.sort((a, b) => a[0] - b[0]);
const segments = [];
for (const [code, gid] of pairs) {
  const last = segments[segments.length - 1];
  if (last && last.end === code - 1 && last.delta === gid - code) last.end = code;
  else segments.push({ start: code, end: code, delta: gid - code });
}
segments.push({ start: 0xffff, end: 0xffff, delta: 1 });
const count = segments.length;
const pow = Math.floor(Math.log2(count));
const sub = new Bytes().u16(4).u16(16 + count * 8).u16(0).u16(count * 2).u16(2 ** (pow + 1)).u16(pow).u16(count * 2 - 2 ** (pow + 1));
segments.forEach((s) => sub.u16(s.end));
sub.u16(0);
segments.forEach((s) => sub.u16(s.start));
segments.forEach((s) => sub.u16(s.delta & 0xffff));
segments.forEach(() => sub.u16(0));
tables.cmap = new Bytes().u16(0).u16(2).u16(0).u16(3).u32(20).u16(3).u16(1).u32(20);
tables.cmap.b.push(...sub.b);

// name
const names = [[1, 'Popcade'], [2, 'Regular'], [3, 'Popcade 1.0'], [4, 'Popcade'], [5, 'Version 1.000'], [6, 'Popcade-Regular']];
const strings = new Bytes();
const name = new Bytes().u16(0).u16(names.length).u16(6 + names.length * 12);
for (const [id, text] of names) {
  name.u16(3).u16(1).u16(0x409).u16(id).u16(text.length * 2).u16(strings.length);
  for (const ch of text) strings.u16(ch.charCodeAt(0));
}
name.b.push(...strings.b);
tables.name = name;

tables['OS/2'] = new Bytes().u16(4).i16(540).u16(800).u16(5).u16(0)
  .i16(650).i16(600).i16(0).i16(75).i16(650).i16(600).i16(0).i16(350).i16(50).i16(300).i16(0);
[2, 0, 8, 0, 0, 0, 0, 0, 0, 0].forEach((n) => tables['OS/2'].u8(n));
tables['OS/2'].u32(3).u32(0).u32(0).u32(0).tag('POPC').u16(0x40).u16(pairs[0][0]).u16(pairs[pairs.length - 1][0])
  .i16(ASCENT).i16(-DESCENT).i16(0).u16(ASCENT).u16(DESCENT).u32(1).u32(0).i16(H).i16(H).u16(0).u16(32).u16(0);

tables.post = new Bytes().u32(0x00030000).u32(0).i16(-100).i16(60).u32(1).u32(0).u32(0).u32(0).u32(0);

// ---- put the file together
const tags = Object.keys(tables).sort();
const nT = tags.length;
const p2 = Math.floor(Math.log2(nT));
const sum = (b) => { let s = 0; for (let i = 0; i < b.length; i += 4) s = (s + (((b[i] << 24) >>> 0) + ((b[i + 1] || 0) << 16) + ((b[i + 2] || 0) << 8) + (b[i + 3] || 0))) % 4294967296; return s; };
const file = new Bytes().u32(0x00010000).u16(nT).u16(16 * 2 ** p2).u16(p2).u16(nT * 16 - 16 * 2 ** p2);
let offset = 12 + nT * 16;
const body = new Bytes();
let headAt = 0;
for (const t of tags) {
  const { length } = tables[t];
  tables[t].pad();
  file.tag(t).u32(sum(tables[t].b)).u32(offset).u32(length);
  if (t === 'head') headAt = offset;
  for (const x of tables[t].b) body.b.push(x);
  offset += tables[t].length;
}
for (const x of body.b) file.b.push(x);
const fix = (0xb1b0afba - sum(file.b) + 4294967296) % 4294967296;
[24, 16, 8, 0].forEach((s, i) => { file.b[headAt + 8 + i] = (fix / 2 ** s) & 255; });

const out = fileURLToPath(new URL('../fonts/popcade.ttf', import.meta.url));
fs.mkdirSync(fileURLToPath(new URL('../fonts/', import.meta.url)), { recursive: true });
fs.writeFileSync(out, Buffer.from(file.b));
console.log(`fonts/popcade.ttf  ${built.length} glyphs  ${file.b.length} bytes`);
