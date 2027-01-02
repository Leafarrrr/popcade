// Test players for the new rules. `careful` plans the whole tray, and `normal` does too but not as well. `casual` looks
// one block ahead and slips now and then, and `hasty` sees only half of the places a block could go and hardly thinks
// of the next one. They see what a player sees: the board, the tray, the marks, their crowns and their boosters.
//
// A board is looked at as rows of bits. Where a map has no board counts as full, and `map` is the one of the run at hand.
import * as G from '../js/rules.js';
import * as M from '../js/market.js';
import { SHAPES } from '../js/shapes.js';

let map = G.MAP.classic;

const POP = Array.from({ length: 256 }, (_, n) => n.toString(2).replace(/0/g, '').length);
const FORM = Object.fromEntries(Object.values(SHAPES).map((s) => {
  const rows = new Array(s.h).fill(0);
  for (const [r, c] of s.cells) rows[r] |= 1 << c;
  return [s.id, { id: s.id, h: s.h, w: s.w, rows, size: s.size }];
}));
/** Random numbers of the bot's own, so it never touches the game's. */
export function dice(text) {
  let a = 2166136261;
  for (let i = 0; i < text.length; i++) a = Math.imul(a ^ text.charCodeAt(i), 16777619);
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const can = (b, f, r, c) => { for (let i = 0; i < f.h; i++) if (b[r + i] & (f.rows[i] << c)) return false; return true; };
const bitsOf = (list) => { const out = new Array(map.h).fill(0); for (const i of list) out[i >> 3] |= 1 << (i & 7); return out; };
const mask = (list) => list.reduce((n, k) => n | (1 << k), 0);
let [hard, drops, caves, tipsy] = [false, false, false, false]; // stones don't stop a line, blocks drop, what is above a row that pops falls, lines tip over
let nines = false; // full 3 by 3 squares pop too
/** The full 3 by 3 squares of a board of bits: how many of them count, and all their squares. Null without any. */
function ninesOf(b, s) {
  let [n, box, used] = [0, null, null];
  for (let r = 0; r + 3 <= map.h; r++) {
    let all = 255;
    for (let k = r; k < r + 3; k++) all &= b[k] & ~s[k] & map.bits[k];
    all &= (all >> 1) & (all >> 2);
    for (let c = 0; all >> c; c++) {
      if (!(all >> c & 1)) continue;
      if (!box) [box, used] = [new Array(map.h).fill(0), new Array(map.h).fill(0)];
      const counts = !((used[r] | used[r + 1] | used[r + 2]) >> c & 7);
      if (counts) n++;
      for (let k = r; k < r + 3; k++) { box[k] |= 7 << c; if (counts) used[k] |= 7 << c; }
    }
  }
  return box && { n, box };
}
/** The squares of one color that hang together: `n` chains are long enough to pop, `box` are their squares, and `v` is how far along the others are. */
const [root, long] = [new Int8Array(128), new Int8Array(128)];
const find = (i) => { while (root[i] !== i) i = root[i]; return i; };
function chained(hue, b, s) {
  for (const i of map.cells) {
    root[i] = -1;
    if (!on(b, i) || on(s, i) || hue[i] < 0) continue;
    root[i] = i; long[i] = 1;
    for (const j of [i & 7 ? i - 1 : -1, i - 8]) {
      if (j < 0 || !map.on[j] || root[j] < 0 || hue[j] !== hue[i]) continue;
      const [x, y] = [find(i), find(j)];
      if (x !== y) { root[x] = y; long[y] += long[x]; }
    }
  }
  let [n, box, v] = [0, null, 0];
  for (const i of map.cells) {
    if (root[i] < 0) continue;
    const top = find(i);
    if (long[top] >= G.N.chain) { if (!box) box = new Array(map.h).fill(0); box[i >> 3] |= 1 << (i & 7); if (top === i) n++; } else if (top === i && long[i] > 2) v += (long[i] / G.N.chain) ** 2;
  }
  return { n, box, v };
}
/** With Stained Glass the squares in the player's color blow up when they pop, as stones do. Takes what goes along with them off a board of bits, and returns how many that are. */
function shatter(run, hue, tint, b, s, rows, cols, box) {
  const grade = G.gradeOf(run, 'smash');
  const from = map.bits.map((bits, r) => { const pops = b[r] & ~s[r] & bits & ((rows >> r & 1 ? 255 : cols) | (box ? box[r] : 0)); let out = 0; for (let c = 0; pops >> c; c++) if (pops >> c & 1 && hue[8 * r + c] === tint) out |= 1 << c; return out; });
  let n = 0;
  for (let r = 0; r < map.h; r++) {
    const side = (row) => row | (row << 1) | (row >> 1);
    const [up, down] = [from[r - 1] || 0, from[r + 1] || 0];
    const hit = (side(from[r]) | (grade > 1 ? side(up) | side(down) : up | down)) & map.bits[r] & ~((rows >> r & 1 ? 255 : cols) | (box ? box[r] : 0)) & b[r] & (grade > 2 ? 255 : ~s[r]);
    n += POP[hit]; b[r] &= ~hit; s[r] &= ~hit;
  }
  return n;
}
/** The rows that a Bowling Ball rolls along when this block lands here, as bits: those with a stone where it is at the edge. `s`: the stones before it came. */
function lanes(s, form, r, c, held) {
  let [out, left] = [0, G.N.lanes];
  for (let k = 0; k < form.h && left; k++) { const line = map.bits[r + k]; if (s[r + k] && !(held >> (r + k) & 1) && (form.rows[k] << c) & ((line & -line) | (128 >> (Math.clz32(line) - 24)))) { out |= 1 << (r + k); left--; } }
  return out;
}
/** How good the rows with a stone are for it: a stone is a chance as long as there is room at the edge, the more so the more it takes along. */
function lanesLeft(b, s) {
  let v = 0;
  for (let r = 0; r < map.h; r++) if (s[r]) { const line = map.bits[r]; if (~b[r] & ((line & -line) | (128 >> (Math.clz32(line) - 24)))) v += 1 + 0.3 * POP[b[r] & line]; }
  return v;
}
/** The lines that have enough squares of one color for a Disco Ball, as bits: `rows` and `cols`. And `v`: how far along the others are. */
const [inRow, inCol] = [new Int8Array(128), new Int8Array(64)];
function shining(hue, b, s, still) {
  inRow.fill(0); inCol.fill(0);
  let [stones, rows, cols, v] = [0, 0, 0, 0];
  for (let r = 0; r < map.h; r++) { if (!hard) stones |= s[r]; const bits = b[r] & ~s[r] & map.bits[r]; for (let c = 0; bits >> c; c++) if (bits >> c & 1) { const x = hue[8 * r + c]; if (x >= 0) { inRow[8 * r + x]++; inCol[8 * c + x]++; } } }
  const top = (list, k) => { let most = 0; for (let x = 0; x < 5; x++) if (list[8 * k + x] > most) most = list[8 * k + x]; return most; };
  for (let r = 0; r < map.h; r++) { if (still[0] >> r & 1 || (!hard && s[r])) continue; const n = top(inRow, r); if (n >= G.N.disco) rows |= 1 << r; else if (n > 1) v += (n / G.N.disco) ** 3; }
  for (let c = 0; c < map.w; c++) { if (still[1] >> c & 1 || stones >> c & 1) continue; const n = top(inCol, c); if (n >= G.N.disco) cols |= 1 << c; else if (n > 1) v += (n / G.N.disco) ** 3; }
  return { rows, cols, v };
}
/** The full lines of a board of bits: the rows and the columns, as bits. `s`: the stones. `still`: lines that can't pop. */
function linesOf(b, s, still) {
  let [rows, cols, own] = [0, map.wide, 0];
  for (let r = 0; r < map.h; r++) { const mine = b[r] & ~s[r]; const row = hard ? b[r] : mine; cols &= row; own |= mine & map.bits[r]; if (row === 255 && map.bits[r] && (!hard || mine & map.bits[r])) rows |= 1 << r; }
  return [rows & ~still[0], cols & ~still[1] & (hard ? own : 255)];
}
/** The lines that can't pop with so many rows under water. */
const soaked = (n) => (n > 0 ? [mask(Array.from({ length: n }, (_, k) => map.h - 1 - k)), map.wide] : NONE);
const NONE = [0, 0];
/** The lines that tip over beside these: the rows and the columns with them, as bits. */
function tipped(b, s, rows, cols, still) {
  let left = G.N.dominoes;
  const lack = (way, n) => { let k = 0; for (const i of (way ? map.cols : map.rows)[n]) if (!on(b, i)) k++; else if (!hard && on(s, i)) return 9; return k; };
  for (let more = true; more && left;) {
    more = false;
    for (let n = 0; n < Math.max(map.h, map.w) && left; n++) {
      if (n < map.h && !((rows | still[0]) >> n & 1) && (rows >> (n + 1) & 1 || (n && rows >> (n - 1) & 1)) && lack(0, n) === 1) { rows |= 1 << n; left--; more = true; }
      if (n < map.w && left && !((cols | still[1]) >> n & 1) && (cols >> (n + 1) & 1 || (n && cols >> (n - 1) & 1)) && lack(1, n) === 1) { cols |= 1 << n; left--; more = true; }
    }
  }
  return [rows, cols];
}
/** What was above these rows comes down, on boards of bits, as in `fallBits`. */
function fallen(rows, ...boards) {
  boards = boards.filter(Boolean);
  const low = 31 - Math.clz32(rows);
  G.shafts().forEach((col) => {
    const bit = 1 << (col[0] & 7);
    const at = col.map((i) => i >> 3);
    const taken = (r) => boards[0][r] & bit;
    const go = (from, to) => { for (const b of boards) { if (b[from] & bit) b[to] |= bit; else b[to] &= ~bit; b[from] &= ~bit; } };
    if (drops) { let to = at.length; for (let k = at.length - 1; k >= 0; k--) if (!(rows >> at[k] & 1) || taken(at[k])) { to--; if (to > k) go(at[k], at[to]); } }
    if (caves) { let floor = at.length; for (let k = at.length - 1; k >= 0; k--) if (taken(at[k])) { if (at[k] < low && floor - 1 > k) { floor--; go(at[k], at[floor]); } else floor = k; } }
  });
}
/** Does something stop a block here that goes this way? Where blocks fall or slide, they only stay where something does. */
function propped(b, form, r, c, way) {
  const [dy, dx] = G.STEP[way];
  for (let k = 0; k < form.h; k++) {
    const [row, to] = [form.rows[k], r + k + dy];
    if (dy) { const front = row & ~(form.rows[k + dy] || 0); if (front && (to < 0 || to >= map.h || (front << c) & b[to])) return true; } else {
      const front = (row & ~(dx > 0 ? row >> 1 : row << 1)) << (c + 1); // one further, so there is a bit for the edge on both sides
      if ((dx > 0 ? front << 1 : front >> 1) & (b[r + k] << 1 | 513)) return true;
    }
  }
  return false;
}
/** These squares and all beside them, as bits: a block that lies on one of them touches them. And does a block do that here? */
const around = (cells) => bitsOf([...new Set(cells.flatMap((i) => [i, ...map.beside[i]]))]);
const meets = (near, form, r, c) => { for (let k = 0; k < form.h; k++) if (near[r + k] & (form.rows[k] << c)) return true; return false; };
/** Takes lines off a board of bits, and hits the stones beside them. `h`: the stones that need two hits. `g`: the gum. `box`: the squares that pop besides them. */
function clear(b, s, h, g, rows, cols, gong, box = null) {
  const { bits, off } = map;
  for (let r = 0; r < map.h; r++) {
    const side = cols & bits[r];
    let hit = s[r] & (gong ? 255 : (r && rows >> (r - 1) & 1 ? bits[r - 1] : 0) | (rows >> (r + 1) & 1 ? bits[r + 1] : 0) | (side << 1) | (side >> 1) | (box ? (box[r - 1] || 0) | (box[r + 1] || 0) | (box[r] << 1) | (box[r] >> 1) : 0));
    if (h && !gong) { const first = hit & h[r]; h[r] &= ~hit; hit &= ~first; }
    const pops = (rows >> r & 1 ? 255 : cols) | (box ? box[r] : 0);
    const stays = g ? g[r] & pops : 0;
    b[r] = (b[r] & ~pops & ~hit) | stays | off[r];
    if (g) g[r] &= ~pops;
    s[r] = s[r] & ~pops & ~hit;
  }
}

const [BIG, LESS] = [['q3', 'h5', 'v5', 'r23', 'r32'], ['q2', 'h4', 'v4', 't1', 't2']].map((list) => list.map((id) => FORM[id]));
/** Which squares of a map have board on their right and below, and which are at the left or the right edge, as bits. */
const seams = {};
const seamsOf = (m) => (seams[m.id] ||= { right: m.bits.map((x) => x & (x >> 1)), below: m.bits.map((x, r) => x & (m.bits[r + 1] || 0)), from: m.bits.map((x) => x & ~(x << 1)), to: m.bits.map((x) => x & ~(x >> 1)) });
/**
 * How healthy a board looks: few squares, few edges, few stones, and room for the big blocks. `tidy`: how much the player
 * cares. `t`: what the player's crowns make them like.
 */
function health(b, s, tidy, t) {
  const { h, w, bits, cells } = map;
  const seam = seamsOf(map);
  let filled = 0;
  let edges = 0;
  let v = 0;
  for (let r = 0; r < h; r++) {
    const row = b[r];
    filled += POP[row & bits[r]];
    edges += POP[(row ^ (row >> 1)) & seam.right[r]] + 0.5 * (POP[~row & seam.from[r]] + POP[~row & seam.to[r]]);
    if (r < h - 1) edges += POP[(row ^ b[r + 1]) & seam.below[r]];
    v -= t.stone * POP[s[r]];
  }
  v -= t.square * filled + 0.95 * edges * (tidy < 1 ? 0.7 : 1);
  if (t.half && filled >= cells.length / 2 && filled <= 0.72 * cells.length) v += t.half;
  if (t.ripe) {
    for (let r = 0; r < h; r++) if (!s[r] && POP[b[r]] >= 6) v += t.ripe;
    for (let c = 0; c < w; c++) { let n = 0; for (let r = 0; r < h; r++) n += s[r] >> c & 1 ? -9 : b[r] >> c & 1; if (n >= h - 2) v += t.ripe; }
  }
  if (t.nine) for (const nine of map.patch(3, 3)) { let n = 0; for (const i of nine) n += s[i >> 3] >> (i & 7) & 1 ? -9 : b[i >> 3] >> (i & 7) & 1; if (n > 6 && n < 9) v += t.nine; }
  for (const f of map.bag === 'small' ? LESS : BIG) {
    let k = 0;
    for (let r = 0; r + f.h <= h && k < 4; r++) for (let c = 0; c + f.w <= w && k < 4; c++) if (can(b, f, r, c)) k++;
    v += [-9, -4, -1.6, -0.6, 0][k] * tidy;
  }
  return v;
}

/** How a row of bits looks in the mirror, for a boss with whom everything lands twice. `over`: and up is down there. */
const mirrors = {};
const mirrorOf = (m) => (mirrors[m.id] ||= { over: m.flips === 'half', bits: Array.from({ length: 256 }, (_, n) => { let out = 0; for (let c = 0; c < m.w; c++) if (n >> c & 1) out |= 1 << (m.w - 1 - c); return out; }) });
/**
 * A board of bits after Dizzy's spin: everything has gone to one side, and the `n` squares that went the furthest are
 * stones now. It isn't turned here, as that makes no difference for how good it is.
 */
function tumbled(b, s, side, n) {
  const [nb, ns] = [map.off.slice(), new Array(map.h).fill(0)];
  const long = [];
  for (let r = 0; r < map.h; r++) {
    const lane = side === 'right' ? map.rows[r].slice().reverse() : map.rows[r];
    let k = 0;
    for (const i of lane) {
      const c = i & 7;
      if (!(b[r] >> c & 1)) continue;
      const to = lane[k++] & 7;
      nb[r] |= 1 << to;
      if (s[r] >> c & 1) ns[r] |= 1 << to; else if (Math.abs(to - c) >= G.FAR) long.push([Math.abs(to - c), r, to]);
    }
  }
  long.sort((x, y) => y[0] - x[0]);
  for (const [, r, to] of long.slice(0, n)) ns[r] |= 1 << to;
  return { b: nb, s: ns, stones: Math.min(n, long.length) };
}

/** The belts move a board of bits along, and all that is on it. */
function rolled(belts, ...boards) {
  for (const { n, d } of belts) {
    const lane = map.rows[n].map((i) => i & 7);
    for (const b of boards) if (b) { const was = lane.map((c) => b[n] >> c & 1); lane.forEach((_, k) => { const c = lane[(k + d + lane.length) % lane.length]; if (was[k]) b[n] |= 1 << c; else b[n] &= ~(1 << c); }); }
  }
}
/** How far along these lines are, given as bits: a line that is nearly full counts for much more than two half full ones. One with a stone in it counts for nothing. */
function along(b, s, rows, cols, much = 3) {
  let v = 0;
  for (let r = 0; r < map.h; r++) if (rows >> r & 1 && !s[r]) v += (POP[b[r] & map.bits[r]] / map.rows[r].length) ** much;
  for (let c = 0; c < map.w; c++) if (cols >> c & 1) { let n = 0; for (const i of map.cols[c]) n += on(s, i) ? -99 : on(b, i); if (n > 0) v += (n / map.cols[c].length) ** much; }
  return v;
}

/** What a block that is kept for later is worth to them: they only use it where it does more than that. */
const HOLD = { careful: 4, normal: 4, casual: 5.5, hasty: 5.5 };
const PLAYERS = { careful: { beam: 10, slip: 0, wise: 1, keep: 1 }, normal: { beam: 4, slip: 5, wise: 1, keep: 1 }, casual: { beam: 0, slip: 8, wise: 0.5, keep: 1 }, hasty: { beam: 0, slip: 6, sees: 0.5, tidy: 0.35, marks: 2.4, wise: 0, keep: 0 } };
/**
 * How much each of them thinks of a boss's trick: of what comes of it after this block, of knocking him out, and of what it
 * costs. And how good they are at picking the moment: with the load of a crane, and with the reels.
 */
const TRICKS = {
  careful: { leans: 0.6, out: 7, minds: 1, crane: 0.9, reel: 0.7 }, normal: { leans: 0.5, out: 6, minds: 0.9, crane: 0.8, reel: 0.58 },
  casual: { leans: 0.35, out: 4, minds: 0.6, crane: 0.55, reel: 0.42 }, hasty: { leans: 0.15, out: 2, minds: 0.25, crane: 0.3, reel: 0.2 },
};
const on = (b, i) => b[i >> 3] >> (i & 7) & 1;
/** Is this gap shut in on all sides, and small enough for a Mousetrap? Then 1, and otherwise how far along that is. */
function shutAt(b, i) {
  const gap = [i];
  let [full, all] = [0, 0];
  for (const x of gap) for (const j of map.beside[x]) { if (gap.includes(j)) continue; if (on(b, j)) { full++; all++; } else if (gap.length < G.N.gap) gap.push(j); else all++; }
  return all ? full / all : 1;
}
const drop = (b, i) => { b[i >> 3] &= ~(1 << (i & 7)) | map.off[i >> 3]; };
/** Where the load of a crane comes down from this column, on a board of bits: how many lines it fills, and how much of it stays. */
function loadBits(b, s, still, { high, wide }, c) {
  const line = ((1 << wide) - 1) << c;
  let top = -1;
  let first = -1;
  for (let r = 0; r + high <= map.h; r++) {
    let [free, inside] = [true, true];
    for (let k = 0; k < high; k++) { if (b[r + k] & map.bits[r + k] & line) free = false; if (map.off[r + k] & line) inside = false; }
    if (inside && first < 0) first = r;
    if (!free) break;
    if (inside) top = r;
  }
  const smash = top < 0;
  if (smash) top = first;
  const [nb, ns] = [b.slice(), s.slice()];
  for (let k = 0; k < high; k++) { nb[top + k] |= line; ns[top + k] &= ~line; }
  const [rows, cols] = linesOf(nb, ns, still);
  return { c, rows, cols, lines: POP[rows & 255] + POP[rows >> 8] + POP[cols], hurt: high * wide + (smash ? 3 : 0) };
}
const loads = (b, s, still, m) => G.spotsOf(m).map((c) => loadBits(b, s, still, m, c));
/** The best box for Mochi on a board of bits: a hole of 2 by 2 with three walls, or one where he fills a line. */
function boxBits(b, s, still) {
  let best = null;
  for (const cells of map.patch(2, 2)) {
    if (cells.some((i) => on(b, i))) continue;
    const [r, c] = [cells[0] >> 3, cells[0] & 7];
    const two = 3 << c;
    const nb = b.slice();
    nb[r] |= two;
    nb[r + 1] |= two;
    const [rows, cols] = linesOf(nb, s, still);
    const lines = POP[(rows >> r) & 3] + POP[(cols >> c) & 3];
    const side = (at) => (at < 0 || at >= map.w ? true : (b[r] >> at & 1) && (b[r + 1] >> at & 1));
    const walls = (r === 0 || (b[r - 1] & two) === two ? 1 : 0) + (r + 2 >= map.h || (b[r + 2] & two) === two ? 1 : 0) + (side(c - 1) ? 1 : 0) + (side(c + 2) ? 1 : 0);
    if ((walls >= 3 || lines) && (!best || 10 * walls + lines > best.v)) best = { v: 10 * walls + lines, lines, rows, cols };
  }
  return best;
}
/** What the player likes about a board with these crowns, as much as this kind of player thinks of it. */
function taste(run, wise) {
  const n = (...ids) => ids.filter((id) => G.has(run, id)).length * wise;
  return {
    combo: 0.6 + 0.25 * n('trampoline', 'jumprope', 'bubblewrap', 'jackbox', 'rocket', 'gluepot', 'thermos'),
    ripe: 0.7 * n('megaphone', 'scoops', 'trophy', 'kaleido', 'yolk', 'gavel', 'skeletonkey', 'boomerang'),
    nine: 0.45 * n('checkerboard'),
    square: Math.max(0.2, 0.55 - 0.12 * n('sardines', 'tightrope', 'cooker', 'record', 'safetynet')),
    half: 1.3 * n('tightrope', 'cooker', 'safetynet'),
    stone: Math.max(n('wrecker') ? 0.1 : 0.6, 2.2 - 0.5 * n('pickaxe', 'gong', 'steamroller', 'piledriver', 'bulldozer') - 1.6 * n('wrecker', 'bowling')),
    mark: 1 + 0.8 * n('glove') - 0.75 * n('wrecker', 'bowling'),
  };
}
/** Roughly what a pop later in the tray would pay: its colors, its age and how well it fits are guessed. */
function guess(run, node, rowBits, colBits, more, form, last, full, left, times = 1) {
  const f = run.fight;
  const { big } = form;
  const [rows, cols] = [POP[rowBits & 255] + POP[rowBits >> 8], POP[colBits]];
  const tones = map.colors || G.has(run, 'paintballoon') ? 2 : 5;
  const both = !!rows && !!cols;
  const outer = G.has(run, 'pictureframe') ? (rowBits & 1) + (rowBits >> (map.h - 1) & 1) + (colBits & 1) + (colBits >> (map.w - 1) & 1) : 0;
  const n = rows + cols * (map.tall || 1) + more + outer;
  const squares = (rows * map.cells.length) / map.h + (cols * map.cells.length) / map.w - (both ? 1 : 0);
  const many = G.has(run, 'easel') ? 6 : tones === 2 ? Math.min(5, 0.65 * squares) : 4.5;
  const top = many * (rows + cols > 1 ? 1.5 : 1);
  return G.payOf(run, {
    lines: n, both, combo: node.combo + 1, dry: node.dry, big, last, swapped: node.armed, swaps: run.fight.used, match: G.matching(run), half: full >= G.halfOf(run), left, squares,
    tones: [squares / tones, 0, 0, 0, 0], top, age: squares * 2.2, bombed: top >= G.N.bombFrom ? left / tones : 0, beside: 6,
    size: form.size, sides: form.size * 1.5, colors: G.has(run, 'easel') ? 2 : tones === 2 ? 2 : 3.6, again: node.again, calm: f.calm, green: f.no % G.N.green === 0, low: f.left - node.got <= G.phaseOf(run).size / 2,
    coins: run.coins, hearts: run.hearts, crowns: run.crowns.length,
  }).gain * (f.knock || node.ko || node.lamp === 'green' ? 2 : 1) * times;
}

/** The move a player would make: { slot, r, c, turns }. `rate`: and how good all of it is, as `{ first, v }`. */
export function plan(run, how, rand, rate = false) {
  const f = run.fight;
  map = G.mapOf(run);
  const { h: high, w: wide } = map;
  const { beam, slip, sees = 1, tidy = 1, marks: likes = 1.6, wise } = PLAYERS[how];
  const b = map.off.slice();
  const s = new Array(high).fill(0);
  f.board.forEach((cell, i) => { if (cell) { b[i >> 3] |= 1 << (i & 7); if (G.isStone(cell)) s[i >> 3] |= 1 << (i & 7); } });
  const gum = f.board.flatMap((cell, i) => (cell?.g ? [i] : []));
  const whole = (m) => G.WHOLE.has(m.way) && m.way !== 'nap';
  const marked = (kind) => bitsOf((f.marks || []).filter((m) => !m.off && G.PARTS[m.way] === kind && !whole(m) && m.way !== 'half').map((m) => m.i));
  // A block of his own, and one he carries off: a single square in the way stops all of it.
  const wholes = [...new Set((f.marks || []).filter((m) => !m.off && whole(m)).map((m) => m.g))].flatMap((g) => {
    const list = f.marks.filter((m) => m.g === g);
    const lift = list[0].way === 'lift';
    return list.some((m) => f.board[lift ? m.to : m.i]) ? [] : [{ cover: bitsOf(list.map((m) => (lift ? m.to : m.i))), pop: bitsOf(lift ? list.map((m) => m.i) : []), v: lift ? 2.4 : 3 }];
  });
  const [cover, popped, clears, thrown] = [marked('cover'), marked('pop'), marked('clear'), marked('tray')];
  const wanted = f.marks ? f.tray.findIndex((p) => p?.want) : -1;
  const tape = !!f.moves?.some((m) => m.k === 'rew' && !m.off); // a pop stops it
  const slam = f.moves?.find((m) => m.k === 'slam' && !m.off); // these lines fly apart, unless they pop first
  const loose = ['row', 'col'].map((way) => (slam?.way === way ? mask(slam.ns) : 0));
  const held0 = [mask(f.frozen.rows), mask(f.frozen.cols)];
  const still = held0;
  const unit = G.phaseOf(run).size / 5;
  // Levels with a rule of their own: golden lines, rows that move along, and blocks that drop. And crowns that change what a line is.
  const { belts } = f;
  [hard, drops, caves, tipsy] = [G.has(run, 'wrecker'), !!f.drop, G.has(run, 'avalanche'), G.has(run, 'domino')];
  const glides = f.slip || (drops ? 'down' : null);
  nines = G.has(run, 'checkerboard');
  const [ball, glass, disco, beads, returns] = ['bowling', 'stainedglass', 'disco', 'bracelet', 'boomerang'].map((id) => G.has(run, id));
  const paints = glass || disco || beads || f.loot ? Int8Array.from(f.board, (cell) => (!cell ? -1 : cell.k ? -1 : cell.c)) : null;
  const tint = glass ? G.hueOf(run) ?? -2 : -2;
  // Where a Mousetrap could snap: what is about to land there, and the squares around it.
  const snaps = G.has(run, 'mousetrap') ? (f.marks || []).filter((m) => !m.off && G.PARTS[m.way] === 'cover' && !G.WHOLE.has(m.way)).map((m) => m.i) : [];
  const hues = G.has(run, 'jellymold') ? [0, 1, 2, 3, 4].map((c) => bitsOf(f.board.flatMap((cell, i) => (cell && !cell.k && !cell.g && cell.c === c ? [i] : [])))) : null;
  const people = bitsOf(f.board.flatMap((cell, i) => (cell?.k && (!G.isStone(cell) || G.isSafe(cell)) ? [i] : [])));
  // Big Shot's safe, where The Frame goes next, Taxman's corner, and the squares of a block that lies here.
  const chest = bitsOf(f.board.flatMap((cell, i) => (G.isSafe(cell) ? [i] : [])));
  const inside = (k) => chest[k >> 3] >> (k & 7) & 1;
  const goal = f.moves?.find((m) => m.k === 'frame');
  const nextMap = goal && G.framed(`${G.wholeOf(map).id}|${goal.sides}`);
  const corner = f.tax?.open ? bitsOf(G.cornerOf(f.tax.q)) : null;
  const robs = (left, pops) => trick.takes && !f.easy && !f.knock && left === 1 && !pops; // Snatcher takes the last one
  const shiny = f.gold ? [mask(f.gold.rows), mask(f.gold.cols)] : null;
  // What one more line would pay. That is what a golden one is worth, as far as it is filled.
  const worth = shiny ? (9 * guess(run, { combo: f.combo, dry: 0, got: 0 }, 1, 0, 0, FORM.dot, false, 30, 0)) / unit : 0;
  const fills = (rows, cols, gilt) => (!gilt || (rows & gilt[0]) || (cols & gilt[1]) ? 1 : 0);
  const t = taste(run, wise);
  const [spins, gong, endless, glue, lamps] = [G.has(run, 'spinner'), G.has(run, 'gong'), G.has(run, 'slinky'), G.has(run, 'gluepot'), G.lampsOf(run)];
  const maySpin = (i) => spins && G.maySpin(run, i);
  const hot = run.crowns.find((me) => me.id === 'volcano')?.n;
  const held = f.tray.flatMap((p, i) => (p?.held ? [i] : []));
  const kept = f.kept || [];
  // What the tricks of their builds let them do: lines that wait, a combo that can't run out, and pockets.
  const { leans, out: prize, minds, crane: timing } = TRICKS[how];
  const twice = f.twice ? mirrorOf(map) : null;
  const spin = f.moves?.find((m) => m.k === 'tumble');
  const { walls } = G.FIGHTS[G.actorOf(run)];
  // The champions: what hangs on a crane, a mouse in the blocks, broken hearts, a light, a box for a cat, or somebody who plays along.
  const { trick } = G.phaseOf(run);
  const crane = f.moves?.find((m) => m.k === 'crane' && !m.off);

  const broken = G.heartsOn(f.marks).map((two) => two.map((m) => (m.off ? -1 : m.i)));
  const loaf = f.board.flatMap((cell, i) => (cell?.k === 'loaf' ? [i] : []));
  const mine = f.his ? bitsOf(f.board.flatMap((cell, i) => (cell?.k === 'his' ? [i] : []))) : null;
  if (f.lamp?.on === 'red') t.ripe += 0.9 * minds; // build up on red
  /** What a boss's trick makes of the board after this block. Whatever stays with the player goes into `node`. */
  const tricks = (node, nb, ns, n, x, wait, piece) => {
    const at = { ...node };
    let joy = 0;
    const out = () => { if (!at.ko) { at.ko = true; at.fun += prize; } };
    if (at.nab) out(); else if (at.runner) {
      // Speedy: the fewer ways he has left the better, and with the next tray he drops a stone
      const room = map.beside[at.runner.i].filter((i) => !on(nb, i)).length;
      joy -= minds * (0.5 * room + (at.ends && room > 1 ? t.stone : 0));
    }
    if (at.lamp && !f.knock && n && !wait) {
      if (at.lamp === 'red') at.fun -= 1.3 * minds * t.stone * trick.cones; else { at.lit += n; if (at.lit >= trick.need) out(); }
    }
    if (trick.lamp > 1 && !f.knock && !at.ko) { at.lamp = at.lamp === 'red' ? 'green' : 'red'; at.lit = 0; }
    if (at.guest) {
      const { guest } = at;
      const food = (i) => on(nb, i) && !on(ns, i);
      let { i, d, ate } = guest;
      let gone = !on(nb, i);
      if (!gone && !wait) {
        for (let k = 0; k <= guest.eats; k++) {
          const [to, way] = G.nose(i, d, food);
          if (to < 0) { gone = true; drop(nb, i); break; }
          if (k === guest.eats) break;
          drop(nb, i);
          [i, d] = [to, way];
          ate++;
        }
      }
      if (gone) { at.got += G.CRUMB * ate; at.guest = null; out(); } else { at.guest = { ...guest, i, d, ate }; joy -= (f.marks ? 0.5 : 0.2) * minds * t.stone * Math.min(10, ate); }
    }
    if (at.hearts) {
      at.hearts = at.hearts.map((two) => two.map((i) => (i >= 0 && !on(nb, i) ? -1 : i)));
      if (at.hearts.some((two) => two[0] < 0 && two[1] < 0)) { at.hearts = null; out(); } else {
        const sad = at.hearts.filter((two) => two.includes(-1)).length;
        joy -= sad * minds * (at.ends && f.fuse <= 1 ? 1 : 0.3) * (45 * G.TEARS + t.stone);
        if (at.ends && f.fuse <= 1) joy -= minds * t.stone * 2 * (at.hearts.length - sad);
      }
    }
    if (loaf.length && !at.ko && loaf.some((i) => !on(nb, i))) { for (const i of loaf) drop(nb, i); out(); }
    if (f.paw != null && x && on(nb, f.paw)) drop(nb, f.paw);
    const near = at.ends ? 1 : leans;
    if (crane && !at.ko) {
      const all = loads(nb, ns, still, crane);
      const top = all.reduce((a, x) => (x.lines > a.lines || (x.lines === a.lines && x.hurt < a.hurt) ? x : a));
      joy += near * (top.lines ? timing * (prize + (9 * guess(run, at, top.rows, top.cols, 0, FORM.dot, false, 30, 0)) / unit) - (1 - timing) * 0.6 * t.stone * top.hurt : -0.6 * minds * t.stone * top.hurt);
    }
    if (trick.box && f.marks && !f.knock && !at.ko) {
      const box = boxBits(nb, ns, still);
      if (box) joy += near * minds * (box.lines ? prize + (9 * guess(run, at, box.rows, box.cols, 0, FORM.dot, false, 30, 0)) / unit : 1);
    }
    if (f.duo && x?.lines.length) {
      const tones = x.lines.map((i) => (f.board[i] ? f.board[i].c : piece.c));
      const red = tones.filter((c) => c === 0).length + tones.filter((c) => c !== 0 && c !== 3).length / 2;
      const lost = Math.min(f.left, x.gain);
      const [a, z] = [f.duo.left[0] - (lost * red) / tones.length, f.duo.left[1] - (lost * (tones.length - red)) / tones.length];
      at.fun -= (minds * 3 * (Math.abs(a - z) - Math.abs(f.duo.left[0] - f.duo.left[1]))) / unit;
    }
    return { at, joy };
  };
  const tricky = !!(crane || f.guest || f.runner || f.vault || broken.length || f.lamp || loaf.length || f.duo || trick.box || f.paw != null);
  const { loot } = f; // what pops of this color turns to stone
  const rough = G.rulesOf(run).tough > 1;
  const [red, thief] = [f.lamp?.on === 'red', (rows, cols, bits) => (mine && bits.some((row, k) => mine[k] & row & (rows >> k & 1 ? 255 : cols)) ? 2 : 1)];
  const [waits, part, hold] = [G.setOf(run, 'bigpop', G.T.waits), G.setOf(run, 'brink', G.T.brim), HOLD[how]];
  const brim = part ? Math.ceil(map.cells.length / part) : 99;
  const count = (bits) => bits.reduce((sum, x, k) => sum + POP[x & map.bits[k]], 0);
  const live = [
    ...f.tray.map((p, i) => p && !p.hid && { i, p, after: held.indexOf(i) + 1 }),
    ...kept.map((p, k) => kept.findIndex((q) => q.s === p.s && q.c === p.c && q.rock === p.rock) === k && { i: G.KEPT + k, p, after: 0, extra: true }),
  ].filter(Boolean).map((one, bit) => {
    let { rock } = one.p; // the rock in it turns with it
    const forms = (maySpin(one.i) && !one.p.tied && !one.p.held ? G.turnsOf(one.p.s) : [one.p.s]).map((id, turns, all) => { if (rock != null && turns) rock = G.rockIn(all[turns - 1], rock); return { ...FORM[id], turns, big: G.hammer(run, id), rock: rock == null ? null : SHAPES[id].cells[rock], at: rock }; });
    return { ...one, may: G.lies(run, one.p, one.i), rolls: one.extra && one.p.pocket && !f.rolled && G.has(run, 'marbles'), bit: 1 << bit, forms };
  });
  // What a block could do out of a pocket, with the crowns for that: roll away with all of its color, or land where it fills a line.
  const waits4 = (id) => G.has(run, id) && !kept.some((p) => p.pocket);
  const hopes = live.map(({ p, extra }) => {
    if (extra) return 0;
    let hope = 0;
    if (waits4('marbles')) {
      const seen = new Set();
      let most = 0;
      for (const i of map.cells) if (f.board[i] && !f.board[i].k && !f.board[i].g && f.board[i].c === p.c && !seen.has(i)) { const list = [i]; seen.add(i); for (const j of list) for (const q of map.beside[j]) if (!seen.has(q) && f.board[q] && !f.board[q].k && !f.board[q].g && f.board[q].c === p.c) { seen.add(q); list.push(q); } most = Math.max(most, list.length); }
      if (most > 1) hope += (9 * G.N.marble * (most + SHAPES[p.s].size) * G.timesOf(run, Math.max(1, f.combo))) / unit + 0.5 * most;
    }
    if (waits4('slingshot')) {
      const form = FORM[p.s];
      let most = 0;
      for (let r = 0; r + form.h <= high; r++) for (let c = 0; c + form.w <= wide; c++) { const nb = b.slice(); const ns = s.slice(); for (let k = 0; k < form.h; k++) { nb[r + k] |= form.rows[k] << c; ns[r + k] &= ~(form.rows[k] << c); } const [rows, cols] = linesOf(nb, ns, still); most = Math.max(most, POP[rows & 255] + POP[rows >> 8] + POP[cols]); }
      if (most) hope += 4 + (9 * guess(run, { combo: f.combo, dry: 0, got: 0 }, (1 << most) - 1, 0, 0, FORM.dot, false, 30, 0)) / unit;
    }
    return hope * 0.8 * minds;
  });
  /** Puts a block in a pocket: the board stays as it is, and the tray is done sooner. */
  const away = (node, { i, p, bit }, depth) => {
    const gone = robs(node.left - 1, node.ripe);
    const cost = 3 + 0.9 * SHAPES[p.s].size - hopes[31 - Math.clz32(bit)] + (gone ? 5 * minds : 0);
    const lost = !depth && node.want >= 0 && i !== node.want ? node.lost : 0;
    return { ...node, left: gone ? 0 : node.left - 1, room: node.room - 1, used: node.used | bit, want: i === node.want ? -1 : node.want, lost, owe: node.owe + cost, first: node.first || { slot: i, stash: true }, v: health(node.b, node.s, tidy, t) + (9 * Math.min(node.got, f.left + unit * 2)) / unit + t.combo * Math.min(6 + 4 * wise, node.combo) + lost - node.owe - cost + (rand() - 0.5) * slip };
  };
  const step = (node, { i, p, forms, bit, extra, may, rolls }, depth) => {
    const out = [];
    const last = !extra && node.left <= 1;
    const owe = node.owe + (extra ? hold : 0);
    const hushed = f.party && !last; // no line pops before the last block
    const still = f.party && last ? NONE : trick.water ? soaked(node.water) : held0;
    for (const form of forms) {
      const see = form.big ? node.b.map((x, r) => x & ~(node.safe ? node.s[r] & ~chest[r] : node.s[r])) : node.b;
      // What it may lie on besides: anything at all, out of a slingshot, or two squares of its own color.
      const shoots = may.any && !node.shot;
      const soft = shoots ? node.b.map((_, r) => map.bits[r] & ~people[r]) : hues && hues[p.c] ? hues[p.c].map((x, r) => x & ~node.s[r]) : null;
      const under = soft && see.map((x, r) => x & ~soft[r]);
      for (let r = 0; r + form.h <= high; r++) {
        for (let c = 0; c + form.w <= wide; c++) {
          let over = 0;
          if (glides && !(shoots && !can(node.b, form, r, c)) && !propped(node.b, form, r, c, glides)) continue;
          if (node.near && !shoots && !meets(node.near, form, r, c)) continue;
          if (!can(see, form, r, c)) {
            if (!soft || !can(under, form, r, c)) continue;
            for (let k = 0; k < form.h; k++) over += POP[(form.rows[k] << c) & node.b[r + k] & ~node.s[r + k]];
            if (!shoots && over > G.N.jelly) continue;
          }
          if (sees < 1 && out.length && rand() > sees) continue;
          const nb = node.b.slice();
          const ns = node.s.slice();
          for (let k = 0; k < form.h; k++) { const bits = form.rows[k] << c; nb[r + k] |= bits; ns[r + k] &= ~bits; }
          if (twice) for (let k = 0; k < form.h; k++) { const y = twice.over ? high - 1 - r - k : r + k; const bits = twice.bits[form.rows[k] << c]; nb[y] |= bits; if (form.big) ns[y] &= ~bits; }
          const nh = node.h ? node.h.slice() : null;
          if (form.rock) { const [y, k] = form.rock; ns[r + y] |= 1 << (c + k); if (nh && rough) nh[r + y] |= 1 << (c + k); }
          const ng = node.g ? node.g.slice() : null;
          const hue = node.hue ? node.hue.slice() : null;
          if (hue) for (let k = 0; k < form.h; k++) for (let y = 0; form.rows[k] >> y; y++) if (form.rows[k] >> y & 1) hue[8 * (r + k) + c + y] = p.c;
          let [rows, cols] = linesOf(nb, ns, still);
          if (disco) { const x = shining(hue, nb, ns, still); rows |= x.rows; cols |= x.cols; }
          const nine = nines ? ninesOf(nb, ns) : null;
          const chain = beads ? chained(hue, nb, ns) : null;
          const box = nine && chain?.box ? nine.box.map((row, k) => row | chain.box[k]) : nine?.box || chain?.box || null;
          const areas = (nine ? nine.n : 0) + (chain ? chain.n : 0);
          let { combo, lamps: lit, got, dry, armed, hot: heat, cone, open, want, again, ripe, gilt, shot } = node;
          let tips = 0;
          if (tipsy && depth && (rows || cols)) { const had = POP[rows & 255] + POP[rows >> 8] + POP[cols]; [rows, cols] = tipped(nb, ns, rows, cols, still); tips = POP[rows & 255] + POP[rows >> 8] + POP[cols] - had; }
          const tells = fills(rows, cols, gilt);
          const roll = ball ? lanes(node.s, form, r, c, still[0]) : 0; // the rows that a Bowling Ball rolls along
          rows |= roll;
          const n = POP[rows & 255] + POP[rows >> 8] + POP[cols] + areas;
          const grows = G.timesOf(run, Math.max(1, combo));
          const more = (nine ? nine.n * G.N.nine : 0) + (chain ? chain.n : 0);
          if (shoots && over) { shot = true; got += G.N.shot * over * grows; } else if (over) got += G.N.melt * over * grows;
          const times = mine ? thief(rows, cols, nb) : 1; // a line with a block of his in it pays double
          let x = null;
          if ((n || rolls) && !depth) {
            // The very next move: a player sees what it would do, and so does the bot
            const list = extra ? kept : f.tray;
            const at = extra ? i - G.KEPT : i;
            list[at] = { ...p, s: form.id, ...(form.rock ? { rock: form.at } : {}) };
            x = G.preview(run, i, r, c);
            list[at] = p;
          }
          // A full line can wait for another one. It counts as good as popped, and a bit more.
          const wait = x ? x.waits?.left || 0 : n === 1 && !roll ? (ripe ? ripe - 1 : waits) : 0;
          let soon = 0;
          let look = null;
          const full = hushed ? linesOf(nb, ns, NONE) : NONE;
          if (full[0] || full[1]) { // these wait for the last block, and are nearly as good as popped
            look = [nb.slice(), ns.slice()];
            clear(...look, null, null, ...full, gong);
            soon = 0.95 * guess(run, node, ...full, 0, form, last, count(nb), count(look[0]));
          }
          if (wait) {
            look = [nb.slice(), ns.slice()];
            if (tint >= 0) shatter(run, hue, tint, ...look, rows, cols, box);
            clear(...look, nh && nh.slice(), ng && ng.slice(), rows, cols, gong, box);
            soon = (tells || 0.3) * 1.15 * guess(run, node, rows, cols, more, form, last, count(nb), count(look[0]), times);
            ripe = wait;
            dry++;
          } else if (n) {
            open = true;
            ripe = 0;
            const took = !loot ? [] : x ? x.looted : map.cells.filter((k) => on(nb, k) && !on(ns, k) && hue[k] === loot.c && ((rows >> (k >> 3) & 1) || (cols >> (k & 7) & 1))).slice(0, trick.loot);
            if (!depth) {
              const gone = bitsOf([...x.lines.filter((k) => !x.freed.includes(k)), ...x.breaks, ...x.bombed, ...x.blown]);
              for (let k = 0; k < high; k++) { nb[k] &= ~gone[k]; ns[k] &= ~gone[k]; }
              if (nh) for (const k of x.cracks) nh[k >> 3] &= ~(1 << (k & 7));
              if (ng) for (const k of x.freed) ng[k >> 3] &= ~(1 << (k & 7));
              got += x.gain + x.stones - (over ? (shoots ? G.N.shot : G.N.melt) * over * grows : 0) + x.coins * unit / 4;
            } else {
              const full = count(nb);
              const rocks = hard ? ns.reduce((sum, row, k) => sum + POP[row & (rows >> k & 1 ? 255 : cols)], 0) : 0;
              for (let q = (heat % G.N.erupt === G.N.erupt - 1 ? 2 : 0) + (endless && G.steps(run, combo) ? 1 : 0); q; q--) {
                let best = 0; let way = 0; let at = 0;
                for (let k = 0; k < Math.max(high, wide); k++) {
                  if (k < high && !((rows | still[0]) >> k & 1)) { const n = POP[nb[k] & map.bits[k] & ~cols]; if (n > best) [best, way, at] = [n, 0, k]; }
                  if (k < wide && !((cols | still[1]) >> k & 1)) { let n = 0; for (let q2 = 0; q2 < high; q2++) if (!(rows >> q2 & 1)) n += (nb[q2] & map.bits[q2]) >> k & 1; if (n > best) [best, way, at] = [n, 1, k]; }
                }
                if (best) { if (way) cols |= 1 << at; else rows |= 1 << at; }
              }
              if (tint >= 0) got += G.N.shard * grows * shatter(run, hue, tint, nb, ns, rows, cols, box);
              clear(nb, ns, nh, ng, rows, cols, gong, box);
              if (hard) got += G.N.wreck * grows * rocks;
              if (tips) got += tells * G.N.tip * grows * tips;
              got += tells * guess(run, node, rows, cols, more + (cone % G.N.scoop === G.N.scoop - 1 ? 1 : 0), form, last, full, count(nb), times);
            }
            for (const k of took) { nb[k >> 3] |= 1 << (k & 7); ns[k >> 3] |= 1 << (k & 7); if (nh && rough) nh[k >> 3] |= 1 << (k & 7); }
            combo += trick.party ? n : 1; lit = lamps; dry = 0; armed = false; heat++; cone++; again++;
            if (tells && gilt) gilt = [gilt[0] & ~rows, gilt[1] & ~cols];
            // What was above a row comes down, and that can fill another one.
            for (let k = 0, gone = x ? mask(x.rows) : rows; gone && (drops || caves) && k < G.N.falls; k++) {
              const were = caves && !drops ? nb.slice() : null;
              fallen(gone, nb, ns, nh, ng);
              if (were) got += G.N.slip * grows * nb.reduce((sum, row, k) => sum + POP[row & ~were[k] & map.bits[k]], 0);
              const [r2, c2] = linesOf(nb, ns, still);
              if (!r2 && !c2) break;
              const full = count(nb);
              clear(nb, ns, nh, ng, r2, c2, gong);
              got += fills(r2, c2, gilt) * guess(run, { ...node, combo }, r2, c2, 0, form, last, full, count(nb));
              combo++;
              gone = r2;
            }
          } else if (x?.bombed.length) { // his marbles roll without a line
            for (const k of x.bombed) drop(nb, k);
            got += x.stones - (over ? (shoots ? G.N.shot : G.N.melt) * over * grows : 0);
          } else { dry++; if (combo && !hushed && (brim > 64 || count(nb) < brim) && !(red && node.lamp === 'red') && --lit <= 0) { if (endless) lit = lamps; else { combo = glue ? combo >> 1 : 0; if (combo) lit = lamps; } } }
          // A block that pops two lines or more comes back, if there is a pocket for it.
          const back = returns && n && !wait && (x ? x.n : n + more - areas) >= G.N.back && (node.room > 0 || (extra && p.pocket));
          // The King and his guards: who is still there takes a step, and may fill a line with it.
          let { men } = node;
          let joy = 0;
          if (men.length) {
            const there = (i) => nb[i >> 3] >> (i & 7) & 1;
            const alive = (list) => list.filter((m) => { const on = m.big ? G.throne(m.i) : [m.i]; if (on.every(there)) return true; for (const i of on) nb[i >> 3] &= ~(1 << (i & 7)) | map.off[i >> 3]; got += m.big ? G.KING : G.STRIKE; joy += m.big ? 2 : 1; return false; });
            men = alive(men.map((m) => ({ ...m })));
            if (!wait) {
              G.walk(men, there, (m, to) => { for (const i of m.big ? G.throne(m.i) : [m.i]) nb[i >> 3] &= ~(1 << (i & 7)); for (const i of m.big ? G.throne(to) : [to]) { nb[i >> 3] |= 1 << (i & 7); ns[i >> 3] &= ~(1 << (i & 7)); } m.i = to; });
              const [r2, c2] = linesOf(nb, ns, still);
              if (r2 || c2) { const full = count(nb); clear(nb, ns, nh, ng, r2, c2, gong); got += guess(run, { ...node, combo }, r2, c2, 0, form, last, full, count(nb)); combo++; lit = lamps; men = alive(men); }
            }
            if (!men.length) joy += prize; // the last one: he is knocked out
            joy -= (f.marks ? 1 : 0.4) * t.stone * men.reduce((sum, m) => sum + (m.big ? 3 : 1), 0); // the next ones come, and these are stones
          }
          // Speedy runs on, and may fill a line with it. Or there is nowhere to go, or his line has popped: then he is caught.
          let { runner } = node;
          let nab = false;
          if (runner && !on(nb, runner.i)) nab = true; else if (runner && !wait) {
            const way = G.dashes(runner, trick.runs, (k) => on(nb, k));
            drop(nb, runner.i);
            if (!way.length) nab = true; else {
              const [i2, d] = way.at(-1);
              nb[i2 >> 3] |= 1 << (i2 & 7);
              runner = { i: i2, d };
              const [r2, c2] = linesOf(nb, ns, still);
              if (r2 || c2) { const full = count(nb); clear(nb, ns, nh, ng, r2, c2, gong); got += guess(run, { ...node, combo }, r2, c2, 0, form, last, full, count(nb)); combo++; lit = lamps; nab = !on(nb, i2); }
            }
          }
          if (nab) runner = null;
          const ends = node.left - (extra ? 0 : 1) <= 0;
          // Big Shot's safe: a pop beside it is one hit, however many lines it has, and the last one opens it.
          let { safe, water } = node;
          if (safe && n && !wait) {
            const hit = x ? x.cracks.some(inside) || x.breaks.some(inside) : gong || f.vault.cells.some((i) => map.beside[i].some((j) => (j >> 3 !== i >> 3 ? rows >> (j >> 3) & 1 : cols >> (j & 7) & 1)));
            if (hit) { safe = x?.breaks.some(inside) ? 0 : safe - 1; joy += 0.25 * minds * (prize + 2.25 * f.vault.n); }
            if (!safe) { nab = true; joy += 2.25 * f.vault.n; }
            for (let k = 0; k < high; k++) { if (safe) { nb[k] |= chest[k]; ns[k] |= chest[k]; } else { nb[k] &= ~chest[k]; ns[k] &= ~chest[k]; } if (nh) nh[k] &= ~chest[k]; }
          }
          // Leaky's water: every line that pops lets a row of it out, and what was full there pops too.
          if (water) {
            if (n && !wait) for (let more = n; more;) {
              water = Math.max(0, water - more);
              const [r2, c2] = linesOf(nb, ns, soaked(water));
              more = POP[r2 & 255] + POP[r2 >> 8] + POP[c2];
              if (more) { const full = count(nb); clear(nb, ns, nh, ng, r2, c2, gong); got += guess(run, { ...node, combo }, r2, c2, 0, form, last, full, count(nb)); combo++; }
            }
            if (water) joy -= minds * (1 + 0.8 * water);
          }
          // The Giant steps on the last block of the tray: what is there turns to stone, and his own stones break.
          if (f.stomp === 1 && !f.knock && ends) {
            const [ub, us] = look || [nb, ns];
            let broke = 0;
            for (const i of G.treadOf(form.id, r, c)) {
              const bit = 1 << (i & 7);
              if (us[i >> 3] & bit) { broke++; us[i >> 3] &= ~bit; ub[i >> 3] &= ~bit; } else if (ub[i >> 3] & bit) us[i >> 3] |= bit;
            }
            got += G.HEEL * broke;
            if (broke >= G.LIMP) nab = true;
          }
          if (p.due && corner && !form.rows.some((row, k) => corner[r + k] & (row << c))) joy -= 2.25; // a coin
          const robbed = robs(node.left - (extra ? 0 : 1), n || wait); // and Snatcher puts the last one where it hurts
          if (robbed) joy -= 5 * minds;
          if (belts) {
            const go = wait ? belts.filter(({ n }) => !(rows >> n & 1) && !map.rows[n].some((i) => cols >> (i & 7) & 1)) : belts;
            rolled(go, nb, ns, nh, ng, ...(look || []));
            const [r2, c2] = wait ? [0, 0] : linesOf(nb, ns, still);
            if (r2 || c2) { const full = count(nb); clear(nb, ns, nh, ng, r2, c2, gong); got += guess(run, { ...node, combo }, r2, c2, 0, form, last, full, count(nb)); combo++; lit = lamps; }
          }
          if (gilt) joy += 3 * minds * worth * along(nb, ns, ...gilt);
          if (disco) joy += 1.5 * minds * shining(hue, ...(look || [nb, ns]), still).v;
          if (ball) joy += 1.2 * minds * lanesLeft(...(look || [nb, ns]));
          if (beads) joy += 1.8 * minds * chained(hue, ...(look || [nb, ns])).v;
          let now = null;
          if (tricky) {
            now = tricks({ ...node, got, runner, nab, ends }, look ? look[0] : nb, look ? look[1] : ns, n, x, !!wait, p);
            got = now.at.got;
            joy += now.joy + now.at.fun;
          }
          // What the board is like after Dizzy's spin, the more so the nearer it is. Or once The Frame has closed in.
          let turn = 0;
          if (nextMap) {
            const [ub, us] = look || [nb, ns];
            const nb2 = ub.map((row, k) => (row & map.bits[k] & nextMap.bits[k]) | nextMap.off[k]);
            const ns2 = us.map((row, k) => row & nextMap.bits[k]);
            const before = health(ub, us, tidy, t);
            const was = map;
            map = nextMap;
            const [r2, c2] = linesOf(nb2, ns2, NONE);
            const pays = r2 || c2 ? (9 * guess(run, { ...node, combo }, r2, c2, 0, form, false, count(nb2), 0)) / unit : 0;
            if (r2 || c2) clear(nb2, ns2, null, null, r2, c2, gong);
            turn = (ends ? 1 : leans) * (health(nb2, ns2, tidy, t) - before + pays);
            map = was;
          }
          if (spin) {
            const next = tumbled(look ? look[0] : nb, look ? look[1] : ns, spin.side, spin.n);
            const [r2, c2] = linesOf(next.b, next.s, still);
            const pays = r2 || c2 ? (9 * guess(run, { ...node, combo }, r2, c2, 0, form, false, count(next.b), 0)) / unit : 0;
            if (r2 || c2) clear(next.b, next.s, null, null, r2, c2, gong);
            const far = node.left - (extra ? 0 : 1) <= 0 ? 1 : leans;
            turn = far * (health(next.b, next.s, tidy, t) - health(...(look || [nb, ns]), tidy, t) + pays + (next.stones ? 0 : prize));
          }
          // The marks: covered, popped in time, or kept clear. And the block he wants goes first.
          let met = tape && (rows || cols) ? 1.5 : 0;
          if (slam) met += 1.5 * (POP[rows & loose[0] & 255] + POP[(rows & loose[0]) >> 8] + POP[cols & loose[1]]);
          for (let k = 0; k < high; k++) met += POP[cover[k] & nb[k]] + 0.8 * POP[popped[k] & ~nb[k]] - 1.2 * POP[clears[k] & nb[k] & ~ns[k]];
          if (walls && cover.some(Boolean) && cover.every((row, k) => !(row & ~nb[k]))) joy += prize; // nothing gets through: he is knocked out
          for (const x of wholes) if (nb.some((row, k) => (x.cover[k] & row) || (x.pop[k] & ~row))) met += x.v;
          if (want >= 0) { if (!depth && i !== want) for (let k = 0; k < high; k++) met -= 1.6 * POP[thrown[k] & ~nb[k]]; want = -1; }
          if (snaps.length) {
            // Gaps that are shut in where something lands: with the next tray these snap, and their row and column pop.
            let [r2, c2] = [0, 0];
            for (const j of snaps) {
              if (on(nb, j)) continue;
              const shut = shutAt(nb, j);
              if (shut === 1) { met++; r2 |= 1 << (j >> 3); c2 |= 1 << (j & 7); } else if (!ends) joy += 0.8 * minds * shut ** 2;
            }
            if (r2 && ends) {
              if (wait) { r2 |= rows; c2 |= cols; soon = 0; }
              const full = count(nb);
              clear(nb, ns, nh, ng, r2, c2, gong, wait ? box : null);
              got += guess(run, { ...node, combo, got }, r2, c2, 0, FORM.dot, false, full, count(nb));
              combo++; lit = lamps; look = null; ripe = 0;
            } else if (r2) joy += minds * (1.5 + (6 * guess(run, { ...node, combo, got }, r2, c2, 0, FORM.dot, false, 30, 10)) / unit);
          }
          const due = back ? owe - 0.8 * hold : owe;
          const v = health(...(look || [nb, ns]), tidy, t) + (9 * Math.min(got + soon, f.left + unit * 2)) / unit + likes * t.mark * met + joy + turn + node.lost + t.combo * Math.min(6 + 4 * wise, combo + (soon ? 1 : 0)) - due + (rand() - 0.5) * slip;
          const lost = !depth && node.want >= 0 && i !== node.want ? -3 : node.lost;
          const near = trick.stick && !f.knock && !(n && !wait) ? around(map.cells.filter((k) => k >> 3 >= r && k >> 3 < r + form.h && (form.rows[(k >> 3) - r] << c) >> (k & 7) & 1)) : null;
          out.push({ ...(now ? { ko: now.at.ko, fun: now.at.fun, lamp: now.at.lamp, lit: now.at.lit, guest: now.at.guest, hearts: now.at.hearts } : TAME), runner, safe, water, near, b: nb, s: ns, h: nh, g: ng, hue, returned: back ? node.returned | bit : node.returned & ~bit, gilt, shot, men, combo, lamps: lit, got, dry, armed, hot: heat, cone, open, want, lost, again, ripe, owe: due, room: node.room - (back && !(extra && p.pocket) ? 1 : 0), left: robbed ? 0 : node.left - (extra ? 0 : 1), used: node.used | bit, first: node.first || { slot: i, r, c, turns: form.turns, pops: got > 0 }, v });
        }
      }
    }
    return out;
  };
  const h0 = f.board.some((cell) => cell?.hp > 1) || (rough && (loot || live.some((one) => one.p.rock != null))) ? bitsOf(f.board.flatMap((cell, i) => (cell?.hp > 1 ? [i] : []))) : null;
  let nodes = [{ near: f.glue ? around(f.glue) : null, runner: f.runner, safe: f.vault ? f.board[f.vault.cells[0]].hp : 0, water: f.water || 0, ko: false, fun: 0, lamp: f.lamp?.on, lit: f.lamp?.n || 0, guest: f.guest && { ...f.guest, ate: f.guest.ate.length }, hearts: broken.length ? broken : null, b, s, h: h0, g: gum.length ? bitsOf(gum) : null, hue: paints, returned: 0, gilt: shiny, shot: !!f.shot, men: G.menOf(f.board), combo: f.combo, lamps: f.lamps, got: 0, dry: f.dry, armed: f.armed, hot, cone: run.crowns.find((me) => me.id === 'scoops')?.n, again: f.again || 0, open: false, want: wanted, lost: 0, used: 0, first: null, ripe: f.ripe || 0, owe: 0, room: G.pocketRoom(run), left: f.need }];
  let best = null;
  let end = null; // the best way to finish the tray
  const goes = Math.min(f.need, f.tray.filter((p) => p && !p.hid).length);
  const ends = [];
  for (let d = 0; d < (beam ? Math.min(5, goes + live.filter((one) => one.extra).length) : 1); d++) {
    const all = [];
    for (const node of nodes) {
      const goes = () => {
        let n = 0;
        const go = (one) => { const list = step(node, one, d); n += list.length; all.push(...list); };
        for (const one of live) {
          const again = node.returned & one.bit; // it came back: now it is in a pocket
          if (node.used & one.bit && !again) continue;
          const free = (!one.p.tied || node.open) && one.after <= d;
          if (again) { go({ ...one, extra: true }); continue; }
          if (free) go(one);
          if (free && !one.extra && node.room > 0) all.push(away(node, one, d));
        }
        return n;
      };
      if (!goes() && node.near) { node.near = null; goes(); } // none of them touches the last one: the gum snaps
    }
    if (!all.length) break;
    all.sort((x, y) => y.v - x.v);
    best = all[0];
    nodes = [];
    const seen = new Set();
    for (const x of all) {
      if (x.left <= 0) { if (!end || x.v > end.v) end = x; if (f.his) ends.push(x); continue; } // a new tray comes: nobody knows what is in it
      const key = `${x.b.join()} ${x.used} ${x.returned || 0} ${x.ripe}`;
      if (!seen.has(key)) { seen.add(key); nodes.push(x); if (nodes.length >= (beam || 1)) break; }
    }
    if (!nodes.length) break;
  }
  if (ends.length) {
    // Then it is his turn. Of the best ends, which one leaves him the least to finish?
    let top = null;
    for (const x of ends.sort((a, z) => z.v - a.v).slice(0, beam ? 8 : 4)) { const v = x.v - minds * (7 * hisLines(f.his, x.b, x.s, still)); if (!top || v > top.v) top = { x, v }; }
    if (beam || goes <= 1) end = best = top.x;
  }
  const top = beam && end ? end : best;
  return rate ? { first: top?.first || null, v: top ? top.v : -99 } : top?.first || null;
}
const TAME = { ko: false, fun: 0, lamp: undefined, lit: 0, guest: null, hearts: null };
/** How many lines he could finish at once on this board, with the block he has next. */
function hisLines([id], b, s, still) {
  let most = 0;
  const form = FORM[id];
  for (let r = 0; r + form.h <= map.h; r++) for (let c = 0; c + form.w <= map.w; c++) {
    if (!can(b, form, r, c)) continue;
    const nb = b.slice();
    for (let k = 0; k < form.h; k++) nb[r + k] |= form.rows[k] << c;
    const [rows, cols] = linesOf(nb, s, still);
    if (rows || cols) most = Math.max(most, POP[rows & 255] + POP[rows >> 8] + POP[cols]);
  }
  return most;
}
/** A crane swings over the board: which column do they let the load drop over? The best one after this move, if they get the moment right. */
function aim(run, how, rand, m) {
  const f = run.fight;
  const crane = f.moves?.find((x) => x.k === 'crane' && !x.off);
  if (!crane) return;
  const spots = G.spotsOf(crane);
  let board = f.board;
  if (m.r != null) { const list = m.slot >= G.KEPT ? f.kept : f.tray; const k = m.slot >= G.KEPT ? m.slot - G.KEPT : m.slot; const was = list[k]; if (m.turns) { let { s } = was; for (let n = 0; n < m.turns; n++) s = SHAPES[s].turned; list[k] = { ...was, s }; } board = G.boardAfter(run, m.slot, m.r, m.c); list[k] = was; }
  const rated = spots.map((c) => { const x = G.fallOf(run, crane, c, board); return { c, v: 10 * (x.rows.length + x.cols.length) - (x.smash ? 2 : 0) + rand() }; }).sort((a, b) => b.v - a.v);
  const near = rand() < 0.5 ? 1 : -1;
  const at = rand() < TRICKS[how].crane ? rated[0].c : rated[0].c + near;
  G.aim(run, spots.includes(at) ? at : spots[Math.floor(rand() * spots.length)]);
}
/** They stop the next reel. The first one on a good sign, and the others on the same, if they get the moment right. */
function reel(run, how, rand) {
  const { strips, got } = run.fight.spin;
  const strip = strips[got.length];
  const hope = got.length && got.every((x) => x === got[0]) ? got[0] : 'star';
  return strip.indexOf(hope) + (rand() < TRICKS[how].reel ? 0 : (rand() < 0.5 ? 1 : -1) * (1 + Math.floor(rand() * 2)));
}

/** Which block a player trades: the biggest. `not`: one they want to keep. */
export function trade(run, not = -1) {
  let k = -1;
  run.fight.tray.forEach((p, i) => { if (p && i !== not && (k < 0 || SHAPES[p.s].size > SHAPES[run.fight.tray[k].s].size)) k = i; });
  return k;
}

// ---------------------------------------------------------------- boosters

/** How full the board is, as if it had 64 squares. */
const squares = (run) => (64 * run.fight.board.filter(Boolean).length) / G.mapOf(run).cells.length;
/** How many squares a line still needs, or a lot if there is a stone in the way. */
const lacks = (board, line) => (line.some((j) => G.isStone(board[j])) ? 99 : line.filter((j) => !board[j]).length);
const through = (m, i) => [m.rows[i >> 3], m.cols[i & 7]];
/** The best spot for a booster that needs one. */
function spotFor(run, id) {
  const { board, tray } = run.fight;
  const m = G.mapOf(run);
  const all = m.cells;
  const near = (i, far) => all.filter((j) => Math.abs((i >> 3) - (j >> 3)) <= far && Math.abs((i & 7) - (j & 7)) <= far && board[j]).length;
  const top = (list, score) => list.reduce((b, x) => { const v = score(x); return !b || v > b.v ? { x, v } : b; }, null)?.x ?? null;
  if (id === 'hammer') return top(all.filter((i) => m.beside[i].length === 4), (i) => near(i, 1));
  if (id === 'blackhole') return top(all, (i) => near(i, 2));
  if (id === 'dynamite') return top(all, (i) => through(m, i).flat().filter((j) => board[j]).length);
  if (id === 'eraser' || id === 'paint') { const own = all.filter((i) => board[i] && !board[i].k); return top(own, (i) => own.filter((j) => board[j].c === board[i].c).length); }
  if (id === 'filler') return top(all.filter((i) => !board[i]), (i) => -Math.min(...through(m, i).map((line) => lacks(board, line))));
  if (id === 'copycat') return top(tray.flatMap((p, k) => (p && !p.hid && G.canGo(run, p.s) ? [k] : [])), (k) => -Math.abs(SHAPES[tray[k].s].size - 3));
  return null;
}
/** Uses a booster if this is a good moment for one. Players who don't look far ahead forget about them more often. */
function boost(run, how, rand, see) {
  const f = run.fight;
  const tight = G.stuck(run);
  const mind = { careful: 1, normal: 0.8, casual: 0.4, hasty: 0.15 }[how];
  const full = squares(run);
  const rocks = f.board.filter(G.isStone).length;
  const coming = (f.marks || []).filter((m) => !m.off && G.PARTS[m.way] === 'cover' && !f.board[m.i]).length;
  const good = {
    patch: () => true, devil: () => run.hearts >= 3, jackpot: () => full < 30, coinflip: () => true, sacrifice: () => run.crowns.filter((me) => G.CROWNS[me.id].rar < 2).length >= 3,
    doubleup: () => f.combo >= 2, midas: () => f.combo < 2 && full > 20, spare: () => coming >= 3 && f.need <= 1, overtime: () => f.left > G.phaseOf(run).size * 0.85,
    filler: () => through(G.mapOf(run), spotFor(run, 'filler')).some((line) => lacks(f.board, line) === 1),
    paint: () => rocks >= 5, gravity: () => full >= 34, wand: () => tight || full >= 44, dynamite: () => tight || full >= 46, blackhole: () => tight || full >= 44, hammer: () => tight || full >= 46,
    eraser: () => tight || full >= 46, shrink: () => tight, fresh: () => tight, monster: () => tight || rocks >= 6, copycat: () => false,
  };
  for (let k = 0; k < run.boosters.length; k++) {
    const id = run.boosters[k];
    if (!G.canUse(run, id) || !good[id]() || (!tight && rand() > mind)) continue;
    const spot = spotFor(run, id);
    const events = G.use(run, k, spot);
    if (events) { see(events); return true; }
  }
  return false;
}

/** The color a player picks for their blocks: red with a Cherry Pop, and otherwise the one there is most of. */
function tint(run) {
  const hues = G.huesOf(run);
  if (G.has(run, 'cherrypop') && hues.includes(0)) return 0;
  const { board } = run.fight;
  return hues.reduce((a, c) => (board.filter((x) => x?.c === c).length > board.filter((x) => x?.c === a).length ? c : a));
}
/** How much each of them wants to gain before they use their Tweezers, and how often they think of them at all. And do they think of swapping for a combo? */
const PICKY = { careful: [2.5, 1, true], normal: [3, 0.9, true], casual: [4, 0.6, false], hasty: [5, 0.3, false] };
/** The best square to take off the board, and the gap to put it in: `{ from, to, v }`. `tight`: nothing fits, so it has to make room. */
function tweeze(run, how, tight) {
  const f = run.fight;
  map = G.mapOf(run);
  const unit = G.phaseOf(run).size / 5;
  const t = taste(run, PLAYERS[how].wise);
  const still = [mask(f.frozen.rows), mask(f.frozen.cols)];
  [hard, nines] = [false, false];
  const b = map.off.slice();
  const s = new Array(map.h).fill(0);
  f.board.forEach((cell, i) => { if (cell) { b[i >> 3] |= 1 << (i & 7); if (G.isStone(cell)) s[i >> 3] |= 1 << (i & 7); } });
  const was = health(b, s, 1, t);
  const marks = (f.marks || []).filter((m) => !m.off && G.PARTS[m.way] === 'cover').map((m) => m.i);
  const gaps = map.cells.filter((i) => !f.board[i]);
  const hand = tight ? G.handOf(f).map((k) => ({ ...G.blockAt(f, k), k })) : [];
  let best = null;
  for (const from of map.cells) {
    if (!G.canPluck(run, from)) continue;
    for (const to of gaps) {
      const [nb, ns] = [b.slice(), s.slice()];
      drop(nb, from);
      nb[to >> 3] |= 1 << (to & 7);
      const [rows, cols] = linesOf(nb, ns, still);
      let v = (marks.includes(to) ? 1.6 * t.mark : 0) - (marks.includes(from) ? 1.6 * t.mark : 0);
      if (rows || cols) { const full = count0(nb); clear(nb, ns, null, null, rows, cols, false); v += (9 * guess(run, { combo: f.combo, dry: f.dry, got: 0, armed: f.armed }, rows, cols, 0, FORM.dot, false, full, count0(nb))) / unit + t.combo; } else if (tight) {
        const board = f.board.slice();
        board[to] = board[from];
        board[from] = null;
        if (!hand.some((p) => G.hasRoom(board, p.s, G.lies(run, p, p.k)))) continue;
      }
      v += health(nb, ns, 1, t) - was;
      if (!best || v > best.v) best = { from, to, v };
    }
  }
  return best;
}
const count0 = (bits) => bits.reduce((sum, x, k) => sum + POP[x & map.bits[k]], 0);
/** Is a swap worth some of the combo now? They look at what they could do with another block in place of the biggest one. `now`: how good it is without. */
function trick(run, how, rand, now) {
  const f = run.fight;
  const k = trade(run);
  if (k < 0 || f.need < 1) return false;
  const was = f.tray[k];
  let sum = 0;
  f.combo -= G.N.magic;
  for (let n = 0; n < 2; n++) { const bag = G.bagOf(G.mapOf(run)); f.tray[k] = { ...bag[Math.floor(rand() * bag.length)] }; sum += plan(run, how, rand, true).v; }
  f.combo += G.N.magic;
  f.tray[k] = was;
  return sum / 2 > now + 2;
}
/** One move: a swap when stuck, or when crowns pay for swapping, and otherwise a block. */
export function move(run, how, rand, see = () => {}) {
  const f = run.fight;
  if (f.spin) { see(G.stop(run, reel(run, how, rand))); return; }
  if (f.asks) { see(G.dye(run, tint(run))); return; }
  if (G.stuck(run)) {
    if (G.pluckHelps(run)) { const m = tweeze(run, how, true); if (m) { see(G.pluck(run, m.from, m.to)); return; } }
    if (G.pocketHelps(run)) { see(G.stash(run, f.tray.findIndex((p) => p && !p.hid && !p.tied && !p.held))); return; }
    if (G.canSwap(run) && G.mapOf(run).cells.some((i) => !f.board[i])) { see(G.swap(run, trade(run))); return; }
    if (boost(run, how, rand, see)) return;
    const k = G.helpers(run)[0];
    see((k != null && G.use(run, k, spotFor(run, run.boosters[k]))) || G.giveUp(run));
    return;
  }
  if (run.boosters.length && boost(run, how, rand, see)) return;
  const [least, mind, tricks] = PICKY[how];
  if (G.canPluck(run) && rand() < mind) { const m = tweeze(run, how, false); if (m && m.v > (f.need > 1 ? least : least / 2)) { see(G.pluck(run, m.from, m.to)); return; } }
  const keep = f.binned ? 99 : PLAYERS[how].keep;
  if (f.swaps > keep && G.has(run, 'shuffler') && f.need > 1) { see(G.swap(run, trade(run))); return; }
  if (f.swaps > keep && f.moves?.some((m) => m.k === 'bin' && !m.off) && rand() < { careful: 0.7, normal: 0.4, casual: 0.15, hasty: 0 }[how]) { see(G.swap(run, trade(run))); return; }
  const hat = tricks && G.magic(run) && f.combo > G.N.magic && G.canSwap(run);
  const all = plan(run, how, rand, hat);
  if (hat && all.first && trick(run, how, rand, all.v)) { see(G.swap(run, trade(run))); return; }
  const m = hat ? all.first : all;
  if (!m) { see(G.canSwap(run) ? G.swap(run, trade(run)) : G.giveUp(run)); return; }
  aim(run, how, rand, m);
  if (m.stash) { see(G.stash(run, m.slot)); return; }
  if (f.swaps > keep && !f.armed && G.has(run, 'pins') && m.pops && trade(run, m.slot) >= 0) { see(G.swap(run, trade(run, m.slot))); return; }
  for (let k = 0; k < m.turns; k++) see(G.turn(run, m.slot));
  see(G.place(run, m.slot, m.r, m.c));
}
/** Plays the fight that has started, to its end. `see(events)` gets everything that happens. */
export function fight(run, how, rand, see = () => {}, max = 1500) {
  const f = run.fight;
  for (let k = 0; k < max && f.phase === 'play'; k++) move(run, how, rand, see);
  return f.phase;
}

// ---------------------------------------------------------------- shopping

const WORTH = [22, 33, 48, 80];
/** How much a player wants a crown: its rarity, and more when it goes with what they have. A hasty one just points. */
export function want(run, how, rand, id) {
  if (how === 'hasty') return rand() * 60 + 10 * G.CROWNS[id].rar;
  const late = run.fights.length - run.n <= 3 && ['egg', 'tipjar', 'tophat', 'lootbag'].includes(id) ? -30 : 0;
  const n = {};
  for (const me of run.crowns) if (me.id !== id) for (const b of G.homesOf(me.id)) if (b !== 'wild') n[b] = (n[b] || 0) + 1;
  // More of a build is better up to three, and a second build is worth having: with two crowns its trick starts too.
  const goes = (build) => (build === 'wild' ? 0 : 7 * Math.min(2, n[build] || 0) + ((n[build] || 0) < 2 && Object.entries(n).some(([b, x]) => b !== build && x) ? 9 : 0));
  return WORTH[G.CROWNS[id].rar] + G.homesOf(id).reduce((sum, build) => sum + goes(build), 0) + late + rand() * (how === 'casual' ? 14 : 5);
}
const best = (list, score) => list.reduce((b, x) => { const v = score(x); return !b || v > b.v ? { x, v } : b; }, null);
const worst = (run, how, rand) => best(run.crowns.map((me, k) => ({ id: me.id, k })), ({ id }) => -want(run, how, rand, id));
/** Takes a gift: the cards the player wants most. A full shelf makes room first, if that is worth it. */
function unwrap(run, how, rand, see) {
  while (run.gift) {
    const { gift } = run;
    if (gift.kind !== 'tiles') {
      if (M.roomFor(run, gift.kind) <= 0) M.sellBooster(run, 0);
      const k = gift.kind === 'patterns' ? best(gift.cards.map((id, i) => ({ id, i })), ({ id }) => G.PATTERN[id].w + rand() * 12).x.i : Math.floor(rand() * gift.cards.length);
      see('take', M.choose(run, k));
      continue;
    }
    const b = best(gift.cards.map((id, k) => ({ id, k })), ({ id }) => want(run, how, rand, id));
    if (M.full(run)) {
      const w = worst(run, how, rand);
      if (b.v < -w.v + 6 && gift.why !== 'start') { M.pass(run); see('pass'); return; }
      see('sell', M.sell(run, w.x.k));
    }
    see('take', M.choose(run, b.x.k));
  }
}
/** Everything between two fights. */
export function shopping(run, how, rand, see = () => {}) {
  unwrap(run, how, rand, see);
  if (!run.shop) return;
  const wild = how === 'hasty' ? 40 : how === 'casual' ? 14 : 5;
  for (let k = 0; k < 14; k++) {
    const { coins } = run;
    const picks = [];
    run.shop.offers.forEach((o, i) => {
      if (o.sold) return;
      if (o.kind === 'crown') {
        let v = want(run, how, rand, o.id);
        let sells = null;
        if (M.full(run)) { const w = worst(run, how, rand); v = v + w.v - 12 > 0 ? v + w.v + 14 : -99; sells = w.x.k; }
        if (o.price <= coins + (sells == null ? 0 : M.sellsFor(run.crowns[sells].id))) picks.push({ v: v - 2 * o.price, go: () => { if (sells != null) see('sell', M.sell(run, sells)); see('buy', M.buyCard(run, i)); } });
      } else if (o.price <= coins && M.roomFor(run, o.kind) > 0) picks.push({ v: (o.kind === 'pattern' ? 30 : 24) + rand() * wild - 2 * o.price, go: () => see(o.kind, M.buyCard(run, i)) });
    });
    if (run.ticket && !run.ticket.sold && M.powerPrice(run) <= coins) picks.push({ v: 52 + rand() * wild - 2 * M.powerPrice(run), go: () => see('power', run.ticket.id, M.buyPower(run)) });
    run.shop.packs.forEach((p, i) => {
      if (p.sold || p.price > coins || M.roomFor(run, p.id) <= 0) return;
      picks.push({ v: { tiles: 46, patterns: 30, boosters: 26, chaos: 25 }[p.id] + (p.size === 'normal' ? 0 : p.size === 'chunk' ? 4 : 14) + rand() * wild - 2 * p.price, go: () => { M.buyPack(run, i); see('pack', p.id); unwrap(run, how, rand, see); } });
    });
    if (M.rerollPrice(run) + 4 <= coins && run.shop.rolls < 2) picks.push({ v: 12 + rand() * wild - 2 * M.rerollPrice(run), go: () => see('reroll', M.reroll(run)) });
    const b = picks.length ? best(picks, (x) => x.v) : null;
    if (!b || b.v <= 0) break;
    b.x.go();
  }
}
/** A whole run, from the first gift to the end. */
export function play(run, how, rand, see = () => {}, sees = () => {}) {
  if (!run.crowns.length) M.welcome(run);
  shopping(run, how, rand, sees);
  for (;;) {
    see(G.start(run));
    const end = fight(run, how, rand, see);
    if (end !== 'won' || run.n + 1 >= run.fights.length) return end;
    sees('settle', M.settle(run));
    shopping(run, how, rand, sees);
    G.next(run);
  }
}
