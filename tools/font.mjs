// Draws the display font used for headings and numbers and writes fonts/overkiln.ttf.
// Run with: npm run font
//
// Every glyph is a stroke of one thickness bent around square corners. Corners are either
// tight or a full quarter circle, like the pieces of a cut tile. Letters are capitals only;
// lowercase maps to the same shapes.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const UPM = 1000;
const H = 700;          // cap height
const W = 156;          // stroke thickness
const BIG = 190;        // centerline radius of a round corner
const SMALL = 62;       // centerline radius of a tight corner
const GAP = 52;         // space left and right of each glyph
const half = W / 2;

// ---------------------------------------------------------------- outlines
// A contour is a list of points [x, y, onCurve]. Clockwise fills, counterclockwise cuts.

/** Quarter arc around (cx, cy), from angle a0 by 90 degrees, as two quadratic curves. */
function quarter(cx, cy, r, a0, dir) {
  if (r <= 0.5) return [[cx, cy, 1]];
  const out = [];
  const step = (Math.PI / 4) * dir;
  for (let i = 0; i <= 2; i++) {
    const a = a0 + step * i;
    out.push([cx + r * Math.cos(a), cy + r * Math.sin(a), 1]);
    if (i < 2) {
      const m = a + step / 2;
      const k = r / Math.cos(step / 2);
      out.push([cx + k * Math.cos(m), cy + k * Math.sin(m), 0]);
    }
  }
  return out;
}

/** Thick line through axis-aligned points. `radii[i]` rounds the corner at points[i]. */
function stroke(points, radii = [], width = W) {
  const h = width / 2;
  const left = [];
  const right = [];
  const n = points.length;
  const dir = (a, b) => [Math.sign(b[0] - a[0]), Math.sign(b[1] - a[1])];
  for (let i = 0; i < n; i++) {
    const p = points[i];
    if (i === 0 || i === n - 1) {
      const d = i === 0 ? dir(p, points[1]) : dir(points[n - 2], p);
      left.push([p[0] - d[1] * h, p[1] + d[0] * h, 1]);
      right.push([p[0] + d[1] * h, p[1] - d[0] * h, 1]);
      continue;
    }
    const d0 = dir(points[i - 1], p);
    const d1 = dir(p, points[i + 1]);
    const turn = d0[0] * d1[1] - d0[1] * d1[0];     // +1 turns left, -1 turns right
    const r = radii[i] ?? SMALL;
    const cx = p[0] - d0[0] * r + d1[0] * r;
    const cy = p[1] - d0[1] * r + d1[1] * r;
    const a0 = Math.atan2(p[1] - d0[1] * r - cy, p[0] - d0[0] * r - cx);
    const inner = quarter(cx, cy, Math.max(0, r - h), a0, turn);
    const outer = quarter(cx, cy, r + h, a0, turn);
    const sharp = [[p[0] - d0[0] * h + d1[0] * h, p[1] - d0[1] * h + d1[1] * h, 1]];
    const in2 = r - h > 0.5 ? inner : sharp;
    (turn > 0 ? left : right).push(...in2);
    (turn > 0 ? right : left).push(...outer);
  }
  return [left.concat(right.reverse())];
}

/** Closed ring through a box. Radii order: top-left, top-right, bottom-right, bottom-left. */
function ring(x0, y0, x1, y1, radii = [SMALL, SMALL, SMALL, SMALL]) {
  const side = (grow) => {
    const [tl, tr, br, bl] = radii.map((r) => Math.max(0, r + grow));
    const [a, b, c, d] = [x0 - grow, y0 - grow, x1 + grow, y1 + grow];
    return [
      ...quarter(a + tl, d - tl, tl, Math.PI, -1),
      ...quarter(c - tr, d - tr, tr, Math.PI / 2, -1),
      ...quarter(c - br, b + br, br, 0, -1),
      ...quarter(a + bl, b + bl, bl, -Math.PI / 2, -1),
    ];
  };
  return [side(half), side(-half).reverse()];
}

const box = (x0, y0, x1, y1) => [[[x0, y0, 1], [x0, y1, 1], [x1, y1, 1], [x1, y0, 1]]];
const poly = (...pts) => [pts.map(([x, y]) => [x, y, 1])];

function disc(cx, cy, r) {
  const a = [];
  for (let i = 0; i < 4; i++) a.push(...quarter(cx, cy, r, Math.PI - (i * Math.PI) / 2, -1).slice(0, -1));
  return [a];
}

/** Slanted bar from (x0, y0) to (x1, y1) with level ends. */
function slash(x0, y0, x1, y1, width = W * 1.12) {
  const w = width / 2;
  return y1 > y0
    ? poly([x0 - w, y0], [x1 - w, y1], [x1 + w, y1], [x0 + w, y0])
    : poly([x1 - w, y1], [x0 - w, y0], [x0 + w, y0], [x1 + w, y1]);
}

// ---------------------------------------------------------------- glyphs

const B = half;                   // centerline of the bottom stroke
const T = H - half;               // centerline of the top stroke
const M = H / 2;                  // middle
const glyphs = {};
/** Define a glyph `w` wide. l and r are the centerlines of its sides. */
const def = (ch, w, draw) => { glyphs[ch] = { w, contours: draw(half, w - half, w).flat() }; };

const tip = 92;                   // how far C, G, S hooks reach back

def('A', 500, (l, r) => [stroke([[l, 0], [l, T], [r, T], [r, 0]], [0, BIG, BIG]), box(l, 178, r, 178 + W * 0.9)]);
def('B', 500, (l, r) => [ring(l, M, r - 22, T, [SMALL / 2, BIG * 0.7, SMALL, 0]), ring(l, B, r, M, [0, SMALL, BIG * 0.8, SMALL / 2])]);
def('C', 480, (l, r) => [stroke([[r, T - tip - half], [r, T], [l, T], [l, B], [r, B], [r, B + tip + half]], [0, SMALL, BIG, BIG, SMALL])]);
def('D', 500, (l, r) => [ring(l, B, r, T, [SMALL / 2, BIG, BIG, SMALL / 2])]);
def('E', 450, (l, r, w) => [stroke([[w, T], [l, T], [l, B], [w, B]], [0, SMALL, BIG]), box(l, M - half * 0.94, w - 52, M + half * 0.94)]);
def('F', 440, (l, r, w) => [stroke([[w, T], [l, T], [l, 0]], [0, BIG]), box(l, M - half - 26, w - 52, M + half - 38)]);
def('G', 500, (l, r) => [stroke([[r, T - tip - half], [r, T], [l, T], [l, B], [r, B], [r, M], [r - 168, M]], [0, SMALL, BIG, BIG, SMALL, SMALL / 2])]);
def('H', 500, (l, r) => [box(l - half, 0, l + half, H), box(r - half, 0, r + half, H), box(l, M - half * 0.94, r, M + half * 0.94)]);
def('I', 156, (l) => [box(l - half, 0, l + half, H)]);
def('J', 440, (l, r) => [stroke([[r, H], [r, B], [l, B], [l, B + tip + half]], [0, BIG, SMALL])]);
def('K', 510, (l, r, w) => [box(l - half, 0, l + half, H), poly([l, 258], [w - 190, H], [w - 4, H], [l + 66, 258]), poly([l + 60, 420], [l + 208, 474], [w, 0], [w - 190, 0])]);
def('L', 430, (l, r, w) => [stroke([[l, H], [l, B], [w, B]], [0, BIG])]);
def('M', 700, (l, r, w) => [stroke([[l, 0], [l, T], [r, T], [r, 0]], [0, SMALL / 2, BIG]), box(w / 2 - half, 0, w / 2 + half, T)]);
def('N', 500, (l, r) => [stroke([[l, 0], [l, T], [r, T], [r, 0]], [0, SMALL / 2, BIG])]);
def('O', 510, (l, r) => [ring(l, B, r, T, [BIG, BIG, BIG, BIG])]);
def('P', 490, (l, r) => [ring(l, 236, r, T, [SMALL / 2, BIG * 0.8, BIG * 0.8, 0]), box(l - half, 0, l + half, T)]);
def('Q', 520, (l, r) => [ring(l, B, r, T, [BIG, BIG, SMALL, BIG]), poly([r - 190, 236], [r - 60, 236], [r + half + 26, 0], [r - 92, 0])]);
def('R', 500, (l, r, w) => [ring(l, 264, r, T, [SMALL / 2, BIG * 0.8, BIG * 0.7, 0]), box(l - half, 0, l + half, T), poly([l + 118, 300], [l + 300, 300], [w + 6, 0], [w - 178, 0])]);
def('S', 480, (l, r) => [stroke([[r, T - tip - half + 10], [r, T], [l, T], [l, M], [r, M], [r, B], [l, B], [l, B + tip + half - 10]], [0, SMALL, BIG * 0.8, SMALL * 1.5, SMALL * 1.5, BIG * 0.8, SMALL])]);
def('T', 470, (l, r, w) => [box(0, H - W, w, H), box(w / 2 - half, 0, w / 2 + half, T)]);
def('U', 500, (l, r) => [stroke([[l, H], [l, B], [r, B], [r, H]], [0, BIG, BIG])]);
def('V', 520, (l, r, w) => [poly([0, H], [172, H], [w / 2 + 88, 0], [w / 2 - 88, 0]), poly([w - 172, H], [w, H], [w / 2 + 88, 0], [w / 2 - 88, 0])]);
def('W', 700, (l, r, w) => [stroke([[l, H], [l, B], [r, B], [r, H]], [0, BIG, SMALL / 2]), box(w / 2 - half, B, w / 2 + half, H)]);
def('X', 510, (l, r, w) => [slash(92, 0, w - 92, H, 184), slash(92, H, w - 92, 0, 184)]);
def('Y', 490, (l, r, w) => [stroke([[l, H], [l, 268], [r, 268], [r, H]], [0, BIG * 0.9, BIG * 0.9]), box(w / 2 - half, 0, w / 2 + half, 268)]);
def('Z', 470, (l, r, w) => [box(0, H - W, w, H), box(0, 0, w, W), poly([0, W - 2], [w - 190, H - W + 2], [w, H - W + 2], [190, W - 2])]);

// Digits share one width so counters do not jump around.
const N = 470;
def('0', N, (l, r) => [ring(l, B, r, T, [BIG, BIG, BIG, BIG])]);
def('1', N, (l, r, w) => [box(w / 2 - half + 34, 0, w / 2 + half + 34, H), poly([62, H - 196], [w / 2 - half + 36, H], [w / 2 + 36, H], [w / 2 + 36, H - 176], [w / 2 - half + 36, H - 176], [62, H - 372])]);
def('2', N, (l, r, w) => [stroke([[l, T - tip - half + 10], [l, T], [r, T], [r, M], [l, M], [l, B], [w, B]], [0, SMALL, BIG * 0.8, SMALL * 1.5, SMALL * 1.5, SMALL / 2])]);
def('3', N, (l, r) => [stroke([[0, T], [r, T], [r, B], [0, B]], [0, BIG * 0.8, BIG * 0.8]), box(106, M - half * 0.94, r, M + half * 0.94)]);
def('4', N, (l, r) => [stroke([[l, H], [l, 236], [r, 236]], [0, SMALL * 1.4]), box(r - half - 8, 0, r + half - 8, H)]);
def('5', N, (l, r, w) => [stroke([[w - 14, T], [l, T], [l, M + 18], [r, M + 18], [r, B], [l, B], [l, B + tip + half - 30]], [0, SMALL / 2, SMALL / 2, BIG * 0.8, BIG * 0.8, SMALL])]);
def('6', N, (l, r, w) => [ring(l, B, r, M + 34, [SMALL, BIG * 0.8, BIG * 0.8, BIG * 0.8]), stroke([[l, M - 60], [l, T], [w - 40, T]], [0, BIG])]);
def('7', N, (l, r, w) => [box(0, H - W, w, H), poly([w - 182, H - W + 2], [w, H - W + 2], [232, 0], [52, 0])]);
def('8', N, (l, r) => [ring(l + 14, M, r - 14, T, [BIG * 0.7, BIG * 0.7, SMALL, SMALL]), ring(l, B, r, M, [SMALL, SMALL, BIG * 0.8, BIG * 0.8])]);
def('9', N, (l, r) => [ring(l, M - 34, r, T, [BIG * 0.8, BIG * 0.8, SMALL, BIG * 0.8]), stroke([[r, M + 60], [r, B], [40, B]], [0, BIG])]);

def(' ', 190, () => []);
def('.', 170, () => [disc(85, 85, 85)]);
def(',', 170, () => [disc(85, 85, 85), poly([60, 60], [168, 84], [96, -118], [10, -118])]);
def(':', 170, () => [disc(85, 120, 85), disc(85, 470, 85)]);
def('!', 170, () => [disc(85, 85, 85), poly([7, H], [163, H], [143, 226], [27, 226])]);
def('?', 440, (l, r) => [stroke([[l, T - tip - half + 10], [l, T], [r, T], [r, 340], [218, 340], [218, 216]], [0, SMALL, BIG * 0.8, SMALL * 1.5, SMALL]), disc(218, 85, 85)]);
def('+', 430, (l, r, w) => [box(0, 290, w, 410), box(w / 2 - 60, 135, w / 2 + 60, 565)]);
def('−', 400, (l, r, w) => [box(0, 290, w, 410)]);
def('-', 260, (l, r, w) => [box(0, 290, w, 410)]);
def('×', 420, (l, r, w) => [poly([0, 226], [w - 84, 560], [w, 476], [84, 142]), poly([84, 560], [w, 226], [w - 84, 142], [0, 476])]);
def('=', 420, (l, r, w) => [box(0, 400, w, 516), box(0, 184, w, 300)]);
def('/', 400, (l, r, w) => [slash(72, 0, w - 72, H, 144)]);
def('\'', 130, (l, r, w) => [poly([0, H], [w, H], [w - 22, 440], [22, 440])]);
def('’', 150, (l, r, w) => [poly([10, H], [w, H], [w - 40, 450], [0, 450])]);
def('%', 660, (l, r, w) => [slash(200, 0, w - 200, H, 120), disc(120, H - 120, 120), disc(w - 120, 120, 120)]);
def('°', 290, () => [disc(145, H - 145, 145), [quarterHole(145, H - 145, 62)]]);
def('(', 260, (l, r, w) => [stroke([[w, H + 30], [l, H + 30], [l, -30], [w, -30]], [0, BIG, BIG], 130)]);
def(')', 260, (l, r) => [stroke([[0, H + 30], [r, H + 30], [r, -30], [0, -30]], [0, BIG, BIG], 130)]);
def('&', 560, (l, r, w) => [ring(l + 20, M, 350, T, [BIG * 0.6, BIG * 0.6, SMALL, SMALL]), ring(l, B, 390, M, [SMALL, SMALL, BIG * 0.8, BIG * 0.8]), poly([300, 250], [420, 330], [w, 60], [w - 60, 0], [430, 0])]);
def('·', 170, () => [disc(85, 350, 80)]);

function quarterHole(cx, cy, r) {
  return disc(cx, cy, r)[0].reverse();
}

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
glyphs['.notdef'] = { w: 400, contours: [...box(0, 0, 400, 700), box(60, 60, 340, 640)[0].reverse()] };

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
const names = [[1, 'Overkiln Display'], [2, 'Regular'], [3, 'Overkiln Display 1.0'], [4, 'Overkiln Display'], [5, 'Version 1.000'], [6, 'OverkilnDisplay-Regular']];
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
tables['OS/2'].u32(3).u32(0).u32(0).u32(0).tag('OVKN').u16(0x40).u16(pairs[0][0]).u16(pairs[pairs.length - 1][0])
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

const out = fileURLToPath(new URL('../fonts/overkiln.ttf', import.meta.url));
fs.mkdirSync(fileURLToPath(new URL('../fonts/', import.meta.url)), { recursive: true });
fs.writeFileSync(out, Buffer.from(file.b));
console.log(`fonts/overkiln.ttf  ${built.length} glyphs  ${file.b.length} bytes`);
