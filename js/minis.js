// Twelve small bosses, each with a rule of his own, as the player sees it: gum between blocks, slime that they slide on,
// somebody who runs around, masks on a color, a rock in a block, a safe, a frame that closes in, water, a big step, a
// corner for the tax, lines that wait, and a hand that takes the last block.
//
// The board is drawn from the bottom up: `floor` is what lies under its squares, `over` what lies on them, and `top` what
// covers all of it. `onSquare`, `onGhost` and `onBlock` draw on blocks. `think` looks at what the block in hand would do, and
// `lineOf` and `restOf` put it into words. `ON` plays what the rules say has happened. The rules themselves are in rules.js.
import * as G from './rules.js';
import { FONT, INK, PAINT, PIC, drawn, paintOf, paintProp, picture, sparkle, square } from './art.js';
import { nest, paintSide } from './builds.js';
import { calm, clamp, coinArt, out, rnd, spring, tempo } from './fx.js';
import * as M from './marks.js';
import { SHAPES } from './shapes.js';
import { buzz, sound } from './sound.js';
import * as T from './tricks.js';
import { bump, middle } from './ui.js';

const TAU = Math.PI * 2;
const X = (play, c) => play.pad + c * play.cell;
const Y = (play, r) => play.pad + r * play.cell;
const box = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
const soft = (p) => p * p * (3 - 2 * p);
const frac = (x) => x - Math.floor(x);
const isSquare = (cell) => !!cell && !G.isStone(cell);
/** The top left one of these squares, as [row, column]. */
const cornerAt = (cells) => [Math.min(...cells.map(G.rowOf)), Math.min(...cells.map(G.colOf))];
/** These squares as [row, column] each. */
const spotsOf = (cells) => cells.map((i) => [G.rowOf(i), G.colOf(i)]);

// ================================================================ what the screen knows

/** None of these rules holds. `faces`: where Speedy looks. */
export const blank = () => ({ glue: null, slip: null, runner: null, faces: 'right', loot: null, vault: 0, water: 0, stomp: 0, tax: null, party: false });
/** A fight comes on the screen. `mini` keeps since when things are as they are. */
export function enter(play) { play.mini = {}; }
/** The screen shows exactly what the rules say. */
export function sync(play) {
  const { fight: f, view: v, mini } = play;
  if (f.phase === 'lost') return;
  mini.safe = mini.last = null;
  if (f.phase !== 'play') {
    // He is beaten, and all of it is over.
    if (v.water) fill(play, 0);
    Object.assign(v, blank());
    return;
  }
  const { d } = f.runner || {};
  if (d === 'left' || d === 'right') v.faces = d;
  Object.assign(v, {
    glue: f.glue?.slice() || null, slip: f.slip || null, runner: f.runner ? { ...f.runner } : null, loot: f.loot?.c ?? null, vault: f.vault?.n || 0,
    water: f.water || 0, stomp: f.stomp || 0, tax: f.tax?.open && f.tax.slot >= 0 ? { q: f.tax.q, slot: f.tax.slot } : null, party: !!f.party,
  });
}

/** The stones of the board have fallen apart, and whoever was on it has gone with them. With a new bar The Giant starts over. */
export function gone({ view: v, fight: f }) {
  if (v.runner && !v.board[v.runner.i]) v.runner = null;
  if (v.vault && !v.board.some(G.isSafe)) v.vault = 0;
  v.stomp = f.stomp || 0;
}

/** How far something is that began at `t0` and takes so many ms: from 0 to 1. */
const part = (t0, ms, now) => (calm() || !t0 ? 1 : clamp((now - t0) / ms, 0, 1));
/** From now on, or `wait` ms from now, it is like this. The board is drawn as fast as it can be until everybody has seen it. */
function since(play, key, ms = 500, wait = 0) {
  const t = performance.now() + wait / tempo.q;
  play.mini[key] = t;
  play.mini.until = Math.max(play.mini.until || 0, t + ms);
  play.wake();
}
export const live = (play, now) => now < (play.mini?.until || 0);
/** Something of it never stands still. */
export const alive = ({ view: v, mini }) => !!(v.glue || v.slip || v.loot != null || v.vault || mini?.safe || v.water || v.tax || v.party);

/** Is this the last block the player gets to place from this tray? */
const isLast = (f, slot) => slot < G.KEPT && (f.need <= 1 || f.tray.every((p, k) => !p || k === slot));

/**
 * What the block in hand would do there that only these rules know. `way`: where Speedy would run then, and `catches`:
 * nowhere. `tread`: where The Giant would step, and what he would hit.
 */
export function think(play, ghost) {
  const { run, fight: f, drag: { slot, piece } } = play;
  const steps = f.stomp === 1 && !f.knock && isLast(f, slot);
  if (!f.runner && !steps) return;
  const board = G.boardAfter(run, slot, ghost.r, ghost.c, ghost);
  if (f.runner) {
    ghost.way = board[f.runner.i] ? G.dashes(f.runner, G.phaseOf(run).trick.runs, (i) => !!board[i]) : [];
    ghost.catches = !ghost.way.length;
  }
  if (!steps) return;
  const cells = G.treadOf(piece.s, ghost.r, ghost.c);
  const broke = cells.filter((i) => G.isStone(board[i]));
  ghost.tread = { cells, broke, late: new Set(cells.filter((i) => isSquare(board[i]))), hurts: broke.length >= G.LIMP };
}

/** The block in hand. Or the one that was let go just now, as long as the screen hasn't shown what it did. */
const hand = ({ drag, mini }) => drag || mini.last || null;
/** A block is let go. `ghost`: where it will lie, if it goes there. */
export function letGo(play, slot, ghost) {
  play.mini.last = ghost ? { slot, ghost } : null;
  if (talks(play)) play.paintLine();
}

// ================================================================ and what it says about it

const TALKS = new Set(['sticky', 'speedy', 'giant', 'taxman', 'pooper', 'snatcher']);
/** Does his line change with what the block in hand would do? */
export const talks = ({ actor }) => TALKS.has(actor.id);
/** What can't wait: it is about the block in hand, or about the next one. */
export function lineOf(play) {
  const { view: v } = play;
  const held = hand(play);
  const ghost = held?.ghost;
  if (v.glue && held?.apart) return ['It has to touch the gum!', 'red'];
  if (ghost?.catches) return ['That catches him!', 'safe'];
  if (ghost?.tread) return ghost.tread.hurts ? [`${ghost.tread.broke.length} stones knock him out!`, 'safe'] : ['He steps right here!', 'soon'];
  if (v.tax && ghost && held.slot === v.tax.slot) return pays(v.tax, ghost) ? ['That pays the tax!', 'safe'] : ['That costs a coin!', 'red'];
  if (v.stomp === 1 && v.need === 1 && !v.knock) return ['He steps on this one!', 'soon'];
  if (greedy(play)) return ghost?.n ? ['That stops him!', 'safe'] : ['Pop, or he takes it!', 'red'];
  return null;
}
/** What holds as long as nothing is on its way. */
export function restOf(play) {
  const { view: v, actor: { id } } = play;
  if (v.slip) return [`Blocks slide ${v.slip}`, ''];
  if (v.runner) return ['Wall him in to catch him!', ''];
  if (v.loot != null) { const { name } = PAINT[v.loot]; return [`${name[0].toUpperCase()}${name.slice(1)} turns to stone!`, '']; }
  if (v.vault) { const safe = v.board.find(G.isSafe); return safe ? [safe.hp > 1 ? `${safe.hp} hits open his safe` : '1 hit opens his safe', ''] : null; }
  if (play.map.base) return ['Shorter lines now!', ''];
  if (v.water) return ['No pops under water', ''];
  if (v.stomp) return [v.stomp === 1 ? 'He steps on your last block!' : 'He steps next tray', ''];
  if (v.tax) return ['% goes in his corner', ''];
  if (v.party) { const n = G.howMany(G.fullLines(v.board)); return n ? [n > 1 ? `${n} lines are waiting!` : 'A line is waiting!', 'safe'] : ['Lines wait for your last block', '']; }
  if (id === 'sticky') return [v.glue ? 'Touch the last block!' : 'Free! Put it anywhere', v.glue ? '' : 'safe'];
  return null;
}

// ================================================================ drawing: small things

/** A fat arrow with its middle at (x, y), and `r` from there to its tip. `a`: where it points. */
function arrow(g, x, y, a, r, color) {
  g.save();
  g.translate(x, y); g.rotate(a);
  g.beginPath();
  g.moveTo(-r, -r * 0.42); g.lineTo(0, -r * 0.42); g.lineTo(0, -r); g.lineTo(r, 0); g.lineTo(0, r); g.lineTo(0, r * 0.42); g.lineTo(-r, r * 0.42);
  g.closePath();
  g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = r * 0.52; g.stroke();
  g.fillStyle = color; g.fill();
  g.restore();
}
/** Nothing outside of this board's squares gets painted. */
function clipTo({ cell: s, pad }, g, map) {
  g.beginPath();
  if (map.cells.length === map.w * map.h) g.rect(pad, pad, map.w * s, map.h * s);
  else for (const row of map.rows) for (const i of row) g.rect(pad + G.colOf(i) * s, pad + G.rowOf(i) * s, s, s);
  g.clip();
}
/** The way around some squares, as a path on the board: `q` inside of it. */
function around(play, g, cells, q, r) {
  g.translate(play.pad, play.pad);
  M.outline(g, cells, play.cell, q, r);
  g.translate(-play.pad, -play.pad);
}
const GOLD = ['#fff0a0', '#ffc93c', '#e39a16'];
function gold(g, x0, y0, x1, y1) {
  const f = g.createLinearGradient(x0, y0, x1, y1);
  GOLD.forEach((color, k) => f.addColorStop(k / 2, color));
  return f;
}
/** His face, when he is on his way somewhere. `h`: how high. */
function paintBoss(g, id, h, flip = false) {
  const img = picture(`bosses/${id}`);
  if (!img) return;
  const w = (h * img.naturalWidth) / img.naturalHeight;
  if (flip) g.scale(-1, 1);
  g.drawImage(img, -w / 2, -h / 2, w, h);
}
/** A cloud of dust that grows and is gone, `s` wide. */
function puff({ fx }, x, y, s, wait = 0) {
  const [vx, vy] = [rnd(-22, 22), rnd(-26, -8)];
  fx.add({
    life: 0.42, wait,
    draw(g, t, p) {
      const r = s * (0.13 + 0.2 * out(p));
      g.globalAlpha = 0.8 * (1 - p);
      g.fillStyle = '#fff';
      g.beginPath(); g.arc(x + vx * t, y + vy * t, r, 0, TAU); g.arc(x + vx * t + r * 0.9, y + vy * t + r * 0.25, r * 0.66, 0, TAU); g.fill();
    },
  });
}

// ---------------------------------------------------------------- Sticky: gum

const PINK = [['#a3125f', 1.55], ['#ff6cc2', 1], ['#ffc4e8', 0.34]];
/** A string of chewing gum, `w` thick. `bow`: how far it hangs off the straight line, as [x, y]. */
function string(g, x0, y0, x1, y1, w, [bx, by]) {
  g.lineCap = 'round';
  PINK.forEach(([color, k]) => {
    const up = k < 1 ? w * 0.18 : 0; // the light is on top of it
    g.strokeStyle = color; g.lineWidth = Math.max(0.8, w * k);
    g.beginPath(); g.moveTo(x0, y0 - up); g.quadraticCurveTo((x0 + x1) / 2 + bx, (y0 + y1) / 2 + by - up, x1, y1 - up); g.stroke();
  });
}
/** Where a block can touch the last one. */
function seams(play, g, now, ghost) {
  const { view: v, cell: s, map } = play;
  const held = new Set(ghost?.cells);
  const p = out(part(play.mini.glueAt, 320, now));
  g.save();
  g.strokeStyle = '#ff8cd2'; g.globalAlpha = 0.95 * p; g.lineWidth = s * 0.075;
  g.setLineDash([s * 0.16, s * 0.13]); g.lineDashOffset = calm() ? 0 : (-now / 1100) * s;
  const q = s * (0.13 + 0.18 * (1 - p));
  for (const i of new Set(v.glue.flatMap((j) => map.beside[j]))) if (!v.board[i] && !held.has(i)) { box(g, X(play, G.colOf(i)) + q, Y(play, G.rowOf(i)) + q, s - q * 2, s - q * 2, s * 0.18); g.stroke(); }
  g.restore();
}
/** Gum on the last block, and strings of it to the one in hand, where the two touch. */
function gum(play, g, now, ghost) {
  const { view: v, cell: s, map } = play;
  const p = spring(part(play.mini.glueAt, 380, now));
  v.glue.forEach((i, k) => {
    if (k % 2 || !v.board[i]) return;
    const w = s * 0.86 * p * (1 + 0.045 * Math.sin(now / 210 + i));
    g.save();
    g.translate(X(play, G.colOf(i) + 0.5), Y(play, G.rowOf(i) + 0.5)); g.rotate(0.12 * Math.sin(now / 330 + i * 2));
    g.drawImage(M.gumArt('gum', s), -w / 2, -w / 2, w, w);
    g.restore();
  });
  if (!ghost) return;
  const pairs = v.glue.flatMap((a) => map.beside[a].filter((b) => ghost.cells.includes(b)).map((b) => [a, b]));
  const each = Math.max(1, Math.ceil(pairs.length / 3));
  pairs.forEach(([a, b], k) => {
    if (k % each) return;
    const [dy, dx] = [G.rowOf(b) - G.rowOf(a), G.colOf(b) - G.colOf(a)];
    const [x, y] = [X(play, G.colOf(a) + 0.5), Y(play, G.rowOf(a) + 0.5)];
    const hang = s * (0.13 + 0.05 * Math.sin(now / 170 + k * 2));
    string(g, x + dx * s * 0.2, y + dy * s * 0.2, x + dx * s * 0.8, y + dy * s * 0.8, s * 0.22, dx ? [0, hang] : [hang, 0]);
  });
}
/** The last block doesn't let go of the one in hand: a string between them gets longer and thinner. In page coordinates. */
export function tether(play, g, now, at) {
  const { view: v, drag: d } = play;
  if (!v.glue || d.ghost || d.over || d.slot >= G.KEPT || d.moved < 7) return;
  const { cells, w: wide, h } = SHAPES[d.piece.s];
  const ends = cells.map(([r, c]) => [at.x + (c + 0.5 - wide / 2) * at.size, at.y + (r + 0.5 - h / 2) * at.size]);
  let [from, to, long] = [null, null, Infinity];
  for (const a of v.glue.map((i) => play.spot(i))) for (const b of ends) { const far = Math.hypot(a[0] - b[0], a[1] - b[1]); if (far < long) [from, to, long] = [a, b, far]; }
  const s = play.css;
  const w = clamp(s * 0.34 - long * 0.022, s * 0.09, s * 0.3);
  g.save();
  g.globalAlpha = 1;
  string(g, ...from, ...to, w, [Math.sin(now / 130) * Math.min(7, long * 0.03), clamp(40 - long * 0.08, 6, 34)]);
  g.fillStyle = PINK[1][0]; g.beginPath(); g.arc(...from, w * 1.1, 0, TAU); g.fill();
  g.restore();
}

// ---------------------------------------------------------------- Slimeball: slime

/** The whole floor is green, lighter here and there. */
const slimeArt = ({ map, cell: s, pad, node: { board } }) => drawn(`slime|${map.id}|${s}`, board.width, board.height, (g) => {
  const gap = Math.max(1, Math.round(s * 0.02));
  for (const i of map.cells) {
    const [r, c] = [G.rowOf(i), G.colOf(i)];
    const [x, y] = [pad + c * s, pad + r * s];
    g.fillStyle = (r + c) % 2 ? '#65b018' : '#5aa212'; box(g, x + gap, y + gap, s - gap * 2, s - gap * 2, s * 0.17); g.fill();
    g.fillStyle = 'rgba(40, 90, 0, .22)'; box(g, x + gap, y + s * 0.8, s - gap * 2, s * 0.2 - gap, s * 0.14); g.fill();
    if ((r * 3 + c * 5) % 4) continue;
    g.fillStyle = 'rgba(240, 255, 190, .75)'; g.beginPath(); g.ellipse(x + s * 0.34, y + s * 0.28, s * 0.16, s * 0.075, -0.5, 0, TAU); g.fill();
  }
});
/** Slime all over the floor, and it flows the way the blocks slide. */
function slime(play, g, now, ghost) {
  const { map, cell: s, pad, view: { slip }, mini } = play;
  const [dy, dx] = G.STEP[slip];
  const [long, lanes, sign] = dx ? [map.w, map.h, dx] : [map.h, map.w, dy];
  const turn = Math.atan2(dy, dx);
  const p = part(mini.slipAt, 620, now);
  g.drawImage(slimeArt(play), 0, 0);
  g.save();
  clipTo(play, g, map);
  /** So many squares along its way, in this lane: where that is. */
  const at = (k, lane) => { const a = sign > 0 ? k : long - k; return dx ? [pad + a * s, pad + lane * s] : [pad + lane * s, pad + a * s]; };
  if (p < 1) {
    // A wave of it comes over the board first.
    const k = p * (long + 3) - 1.5;
    const f = g.createLinearGradient(...at(k - 1.6, 0), ...at(k, 0));
    f.addColorStop(0, 'rgba(240, 255, 190, 0)'); f.addColorStop(1, 'rgba(240, 255, 190, .7)');
    const [[x0, y0], [x1, y1]] = [at(k - 1.6, 0), at(k, lanes)];
    g.fillStyle = f; g.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
  }
  g.globalAlpha = 0.25 + 0.75 * p;
  g.strokeStyle = 'rgba(236, 255, 176, .7)'; g.lineWidth = s * 0.1; g.lineCap = g.lineJoin = 'round';
  const off = calm() ? 0.5 : (now / 900) % 4;
  for (let lane = 0; lane < lanes; lane++) for (let k = ((lane * 2) % 4) - 4; k < long + 1; k += 4) {
    const [x, y] = at(k + off, lane + 0.5);
    g.save(); g.translate(x, y); g.rotate(turn);
    g.beginPath(); g.moveTo(-s * 0.1, -s * 0.2); g.lineTo(s * 0.12, 0); g.lineTo(-s * 0.1, s * 0.2); g.stroke();
    g.restore();
  }
  g.restore();
  if (ghost?.slid) trail(play, g, now, ghost, turn);
  drips(play, g, now);
  // Arrows on the edge that everything slides to.
  const push = pad * (calm() ? 0.2 : 0.14 + 0.1 * Math.sin(now / 170));
  for (const k of [0.25, 0.75]) { const [x, y] = at(long, lanes * k); arrow(g, x + dx * push, y + dy * push, turn, pad * 0.68, '#ffd94a'); }
}
/** It runs down over the lower edge. */
function drips({ map, cell: s, pad }, g, now) {
  g.fillStyle = '#65b018'; g.strokeStyle = '#3f6800'; g.lineWidth = Math.max(1, s * 0.05);
  map.cols.forEach((col, c) => {
    if (c % 2 && c % 3 || !col.length) return;
    const [x, y] = [pad + (c + 0.3 + 0.37 * (c % 3) * 0.5) * s, pad + (G.rowOf(col.at(-1)) + 1) * s - s * 0.06];
    const long = pad * (0.56 + 0.22 * Math.sin(now / 900 + c * 2.1));
    const w = s * 0.15;
    g.beginPath(); g.moveTo(x - w * 1.5, y); g.quadraticCurveTo(x - w, y + s * 0.03, x - w, y + long - w); g.arc(x, y + long - w, w, Math.PI, 0, true); g.quadraticCurveTo(x + w, y + s * 0.03, x + w * 1.5, y);
    g.stroke(); g.fill();
  });
}
/** From where the block in hand is let go to where it stops: a dashed line around it here, and the air it rushes through. */
function trail(play, g, now, { slid, r, c }, turn) {
  const { cell: s, pad, drag: { piece } } = play;
  const { cells } = SHAPES[piece.s];
  const [dy, dx] = [Math.sign(r - slid.r), Math.sign(c - slid.c)];
  const far = Math.abs(r - slid.r) + Math.abs(c - slid.c);
  if (!far) return;
  g.save();
  g.strokeStyle = '#fff'; g.lineWidth = s * 0.085; g.lineJoin = 'round';
  g.setLineDash([s * 0.2, s * 0.15]); g.lineDashOffset = calm() ? 0 : (-now / 900) * s;
  around(play, g, cells.map(([y, x]) => [y + slid.r, x + slid.c]), s * 0.09, s * 0.19); g.stroke();
  g.setLineDash([]);
  g.lineCap = 'round';
  // For each of its lanes, two lines behind its last square.
  const lanes = new Map();
  for (const [y, x] of cells) { const [lane, a] = dx ? [y, x * dx] : [x, y * dy]; lanes.set(lane, Math.min(lanes.get(lane) ?? 99, a)); }
  for (const [lane, a] of lanes) for (const [k, side] of [[0, 0.3], [1, 0.7]]) {
    const wob = calm() ? 0.5 : frac(now / 420 + lane * 0.37 + k * 0.5);
    const [from, to] = [0.35 + (far - 0.5) * (0.12 + 0.3 * wob), far - 0.12];
    if (to - from < 0.15) continue;
    const spot = (k2) => (dx ? [pad + ((dx > 0 ? slid.c + a : slid.c - a + 1) + dx * k2) * s, pad + (slid.r + lane + side) * s] : [pad + (slid.c + lane + side) * s, pad + ((dy > 0 ? slid.r + a : slid.r - a + 1) + dy * k2) * s]);
    for (const [color, w] of [['#4c7a00', 0.17], ['#ffffff', 0.085]]) { g.strokeStyle = color; g.lineWidth = s * w; g.beginPath(); g.moveTo(...spot(from)); g.lineTo(...spot(to)); g.stroke(); }
  }
  g.restore();
}

// ---------------------------------------------------------------- Speedy: on the run

/** His next steps, as small dots: where he runs with the next block, or with the one in hand. Green around him: then he is caught. */
function tracks(play, g, now, ghost) {
  const { view: v, cell: s, run } = play;
  const { runner } = v;
  const a = play.anims.get(`m${runner.i}`);
  if (!v.board[runner.i] || (a && now < a.t0 + a.dur)) return; // he is still running
  if (ghost?.catches) { M.rim(g, X(play, G.colOf(runner.i)), Y(play, G.rowOf(runner.i)), s, s, s, true, 0.75 + 0.25 * Math.sin(now / 90)); g.globalAlpha = 1; return; }
  const way = ghost?.way || G.dashes(runner, G.phaseOf(run, v.bar).trick.runs || 0, (i) => !!v.board[i]);
  if (!way.length) return;
  const mid = (i) => [X(play, G.colOf(i) + 0.5), Y(play, G.rowOf(i) + 0.5)];
  g.save();
  g.fillStyle = '#fff'; g.globalAlpha = ghost ? 0.9 : 0.62;
  const march = calm() ? 0.5 : frac(now / 620);
  let from = mid(runner.i);
  way.forEach(([i, d], n) => {
    const to = mid(i);
    const last = n === way.length - 1;
    for (let k = 0; k < 3; k++) {
      const q = (k + march) / 3;
      if ((last && q > 0.72) || (!n && q < 0.5)) continue; // he stands on the first ones, and an arrow is where the last ones would be
      g.beginPath(); g.arc(from[0] + (to[0] - from[0]) * q, from[1] + (to[1] - from[1]) * q, s * 0.06, 0, TAU); g.fill();
    }
    if (last) {
      const [dy, dx] = G.STEP[d];
      g.save(); g.translate(...to); g.rotate(Math.atan2(dy, dx));
      g.beginPath(); g.moveTo(s * 0.2, 0); g.lineTo(-s * 0.13, -s * 0.2); g.lineTo(-s * 0.05, 0); g.lineTo(-s * 0.13, s * 0.2); g.closePath(); g.fill();
      g.restore();
    }
    from = to;
  });
  g.restore();
}

// ---------------------------------------------------------------- the Color Thief: masks

/** A mask for a square of his color. `shut`: it blinks. */
const maskArt = (s, shut) => drawn(`mask|${shut ? 1 : 0}`, s, s, (g, w) => {
  g.fillStyle = '#1b1440'; box(g, w * 0.07, w * 0.25, w * 0.86, w * 0.36, w * 0.17); g.fill();
  g.fillStyle = g.strokeStyle = '#fff'; g.lineWidth = w * 0.055; g.lineCap = 'round';
  for (const q of [0.31, 0.69]) {
    g.beginPath();
    if (shut) { g.moveTo(w * (q - 0.08), w * 0.45); g.lineTo(w * (q + 0.08), w * 0.45); g.stroke(); } else { g.ellipse(w * q, w * 0.43, w * 0.11, w * 0.078, q < 0.5 ? 0.35 : -0.35, 0, TAU); g.fill(); }
  }
});
/** It is put on one square after another, and now and then somebody blinks. (x, y) is the middle of the square, `k` a number of its own. */
function mask(play, g, x, y, w, h, now, k, late = 0) {
  const p = spring(part(play.mini.lootAt && play.mini.lootAt + late, 340, now));
  if (p <= 0) return;
  const shut = frac(now / 2900 + k * 0.377) > 0.955;
  g.drawImage(maskArt(Math.round(play.cell), shut), x - (w * p) / 2, y - (h * p) / 2, w * p, h * p);
}

/** What is on a square of the board, whose middle is at (x, y): `what`, `w` wide and `h` high. */
export function onSquare(play, g, what, i, x, y, w, h, now, ghost) {
  const { loot } = play.view;
  if (loot == null || what.k || what.c !== loot) return;
  if (ghost?.looted?.has(i)) greyed(play, g, x, y, w, h, now, i); else mask(play, g, x, y, w, h, now, i, (G.rowOf(i) + G.colOf(i)) * 26);
}
/** It would turn to stone here. */
function greyed(play, g, x, y, w, h, now, i) {
  const { globalAlpha } = g;
  g.globalAlpha = 0.78 + 0.2 * Math.sin(now / 120 + i);
  g.drawImage(square(play.look(play.stoneAt()), play.cell), x - w / 2, y - h / 2, w, h);
  g.globalAlpha = 1; g.strokeStyle = '#63d6ff'; g.lineWidth = play.cell * 0.075;
  box(g, x - w * 0.46, y - h * 0.46, w * 0.92, h * 0.92, w * 0.18); g.stroke();
  g.globalAlpha = globalAlpha;
}
/** The same on a square where the block in hand would lie. Its top left corner is at (x, y). */
export function onGhost(play, g, i, x, y, now, ghost) {
  const { cell: s, view: { loot }, drag: { piece } } = play;
  if (piece.rock != null && ghost.cells[piece.rock] === i) {
    g.globalAlpha = Math.max(g.globalAlpha, 0.86);
    g.drawImage(square(play.look(play.stoneAt()), s), x, y, s, s);
  } else if (loot != null && piece.c === loot) { if (ghost.looted?.has(i)) greyed(play, g, x + s / 2, y + s / 2, s, s, now, i); else mask(play, g, x + s / 2, y + s / 2, s, s, now, i); }
}

// ---------------------------------------------------------------- on a block of the tray, or in hand

/** Taxman's badge, for the block that is due. `r`: how big. */
const percentArt = (r) => drawn('percent', r * 2.6, r * 2.6, (g, w) => {
  const q = w / 2.6;
  g.translate(w / 2, w / 2); g.rotate(-0.22);
  g.beginPath(); g.arc(0, 0, q * 1.16, 0, TAU); g.fillStyle = INK; g.fill();
  g.beginPath(); g.arc(0, 0, q, 0, TAU); g.fillStyle = '#e0283f'; g.fill();
  g.beginPath(); g.arc(0, 0, q * 0.76, 0, TAU); g.fillStyle = '#fff'; g.fill();
  g.fillStyle = '#e0283f'; g.font = `${q * 1.2}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('%', 0, q * 0.06);
});
/** A boot, for the block that The Giant steps on. */
const bootArt = (r) => drawn('boot', r * 2.6, r * 2.6, (g, w) => {
  const q = w / 2.6;
  g.beginPath(); g.arc(w / 2, w / 2, q * 1.16, 0, TAU); g.fillStyle = INK; g.fill();
  g.beginPath(); g.arc(w / 2, w / 2, q, 0, TAU); g.fillStyle = '#ffe25a'; g.fill();
  paintProp(g, 'boots', w / 2, w / 2, q * 1.5);
});

/**
 * What is on a block that lies in the tray or in the player's hand: a rock, masks or a badge. (x, y) is where its first
 * square is, and a square is `size` wide. `sharp`: how many pixels that are for each. `wide` and `high`: its place in the tray.
 */
export function onBlock(play, g, piece, slot, x, y, size, now, { sharp = 1, hand = false, wide = 0, high = 0 } = {}) {
  const { view: v, mini } = play;
  const { cells, w, h } = SHAPES[piece.s];
  const alpha = g.globalAlpha;
  if (piece.rock != null && cells[piece.rock] && now >= (mini.rocks?.[slot] || 0)) {
    const [r, c] = cells[piece.rock];
    const p = part(mini.rocks?.[slot], 360, now);
    const k = p < 1 ? 1 + 0.5 * Math.sin(Math.PI * p) * (1 - p) : 1;
    const [mx, my] = [x + (c + 0.5) * size, y + (r + 0.5) * size];
    g.drawImage(square(play.look(play.stoneAt()), size * sharp), mx - (size * k) / 2, my - (size * k) / 2, size * k, size * k);
    g.strokeStyle = '#fff'; g.lineWidth = size * 0.085; g.globalAlpha = alpha * (0.72 + 0.28 * Math.sin(now / 260));
    box(g, mx - size * k * 0.46, my - size * k * 0.46, size * k * 0.92, size * k * 0.9, size * 0.19); g.stroke();
    // It glints now and then.
    const t = frac(now / 1900 + slot * 0.31);
    if (t < 0.22) { g.fillStyle = '#fff'; g.globalAlpha = alpha * Math.sin((Math.PI * t) / 0.22); sparkle(g, mx + size * 0.42, my - size * 0.4, size * 0.34, t * 3); }
    g.globalAlpha = alpha;
  }
  if (v.loot != null && piece.c === v.loot) cells.forEach(([r, c], k) => { if (k !== piece.rock) mask(play, g, x + (c + 0.5) * size, y + (r + 0.5) * size, size, size, now, k + slot * 3, k * 40); });
  const due = v.tax?.slot === slot;
  if (!due && (hand || v.stomp !== 1 || v.need !== 1 || v.knock || play.fight.phase !== 'play')) return;
  // In the hand a badge lies right on the block, and in the tray at its lower left corner.
  const r = hand ? clamp(size * 0.5, 11, 19) : clamp(size * 0.6, 11 * play.dpr, 15 * play.dpr);
  const [low, left] = cells.reduce((a, b) => (b[0] - b[1] > a[0] - a[1] ? b : a));
  const q = r * 2.6 * (1 + 0.05 * Math.sin(now / 200));
  const inside = (at, room) => clamp(at, -room / 2 + r * 1.25, room / 2 - r * 1.25);
  const [bx, by] = hand ? [x + (w * size) / 2, y + (h * size) / 2] : [inside(x + left * size + r * 0.1, wide), inside(y + (low + 1) * size - r * 0.1, high)];
  g.globalAlpha = 1;
  g.drawImage(due ? percentArt(r * sharp) : bootArt(r), bx - q / 2, by - q / 2, q, q);
  g.globalAlpha = alpha;
}

/** Snatcher took one of these blocks: its place stays empty. */
export function onTray(play, g, width, height) {
  const { taken } = play.mini;
  if (taken == null) return;
  const [w, h] = [Math.min(width * 0.62, height * 1.1), height * 0.5];
  g.strokeStyle = 'rgba(255, 255, 255, .5)'; g.lineWidth = Math.max(2, height * 0.025);
  g.setLineDash([height * 0.08, height * 0.06]); box(g, width * (taken + 0.5) - w / 2, (height - h) / 2, w, h, height * 0.1); g.stroke(); g.setLineDash([]);
}

// ---------------------------------------------------------------- Big Shot: the safe

/** Its cracks: the first two come with the first hit, three more with the second, and the rest with the last. */
const CRACKS = [
  [[0.66, 0.05], [0.77, 0.19], [0.69, 0.31], [0.84, 0.43], [0.8, 0.54], [0.95, 0.63]], [[0.77, 0.19], [0.94, 0.25]],
  [[0.05, 0.36], [0.19, 0.45], [0.13, 0.57], [0.3, 0.69], [0.24, 0.9]], [[0.19, 0.45], [0.31, 0.38], [0.36, 0.22], [0.27, 0.05]], [[0.3, 0.69], [0.46, 0.73]],
  [[0.69, 0.31], [0.52, 0.27], [0.36, 0.22]], [[0.46, 0.73], [0.66, 0.68], [0.8, 0.54]], [[0.66, 0.68], [0.74, 0.9]],
];
/** The safe without its wheel, `w` wide and high. `hits`: how many it took. */
const safeArt = (w, hits) => drawn(`safe|${hits}`, w, w, (g) => {
  const plate = (q, more, r, fillStyle) => { box(g, w * q, w * q, w * (1 - q * 2), w * (1 - q * 2 - more), w * r); g.fillStyle = fillStyle; g.fill(); };
  plate(0.012, 0, 0.17, INK);
  plate(0.045, 0, 0.145, '#8f5606');
  plate(0.045, 0.055, 0.145, gold(g, 0, w * 0.04, 0, w * 0.9));
  g.strokeStyle = '#b87410'; g.lineWidth = w * 0.045; box(g, w * 0.145, w * 0.14, w * 0.71, w * 0.66, w * 0.09); g.stroke();
  g.fillStyle = 'rgba(255, 255, 255, .6)'; box(g, w * 0.13, w * 0.07, w * 0.46, w * 0.035, w * 0.02); g.fill();
  g.fillStyle = '#b87410'; for (const y of [0.25, 0.57]) { box(g, w * 0.085, w * y, w * 0.085, w * 0.12, w * 0.03); g.fill(); }
  g.lineJoin = g.lineCap = 'round';
  for (const [color, wide] of [['rgba(255, 255, 255, .85)', 0.07], [INK, 0.036]]) {
    g.strokeStyle = color; g.lineWidth = w * wide;
    for (const line of CRACKS.slice(0, [0, 2, 5, 8][hits])) { g.beginPath(); line.forEach(([x, y], k) => g[k ? 'lineTo' : 'moveTo'](w * x, w * y)); g.stroke(); }
  }
});
/** All of it, with its middle at (x, y). `n`: the coins inside. `turn`: how far its wheel is. */
function paintSafe(g, x, y, w, { hits = 0, n = 0, turn = 0.3, open = 0 } = {}) {
  g.save();
  g.translate(x, y);
  g.drawImage(safeArt(Math.round(w), Math.min(3, hits)), -w / 2, -w / 2, w, w);
  const r = w * 0.19;
  g.translate(0, -w * 0.05);
  g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fillStyle = '#5b6787'; g.fill(); g.strokeStyle = INK; g.lineWidth = w * 0.045; g.stroke();
  g.strokeStyle = '#eef1f8'; g.lineWidth = w * 0.055; g.lineCap = 'round';
  for (let k = 0; k < 3; k++) { const a = turn + (k * TAU) / 3; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * r * 0.82, Math.sin(a) * r * 0.82); g.stroke(); }
  if (n && !open) {
    // What is in it
    const [pw, ph] = [w * 0.46, w * 0.23];
    g.translate(0, w * 0.37);
    box(g, -pw / 2, -ph / 2, pw, ph, ph / 2); g.fillStyle = INK; g.fill();
    if (PIC.coin) g.drawImage(PIC.coin, -pw * 0.43, -ph * 0.42, ph * 0.84, ph * 0.84);
    g.font = `${ph * 0.82}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffe887'; g.fillText(n, pw * 0.17, ph * 0.05);
  }
  g.restore();
}
/** The safe on the board: with each hit its wheel turns on, and after the last one it is about to burst. */
function safes(play, g, now) {
  const { view: v, cell: s, mini } = play;
  const cells = mini.safe || v.board.flatMap((cell, i) => (G.isSafe(cell) ? [i] : []));
  if (cells.length < 4) return;
  const a = play.pose(cells[0], now);
  if (!a) return;
  const hits = mini.safe ? 3 : G.SAFE - v.board[cells[0]].hp;
  const [r, c] = cornerAt(cells);
  const wild = mini.safe ? 0.035 : 0;
  g.save();
  g.translate(X(play, c + 1 + a.dx + Math.sin(now / 17) * wild), Y(play, r + 2 + a.dy + Math.cos(now / 21) * wild)); g.scale(a.sx, a.sy);
  paintSafe(g, 0, -s, s * 2, { hits, n: v.vault, turn: 0.3 + hits * 1.3 + (a.still ? a.dx * 9 : 0) });
  if (a.shine > 0.02) { g.globalAlpha = Math.min(1, a.shine * 1.6); g.fillStyle = '#fff'; box(g, -s * 0.97, -s * 1.97, s * 1.94, s * 1.94, s * 0.34); g.fill(); }
  g.restore();
  g.globalAlpha = 1;
}
/** It is on its way: see-through, over its place. */
M.PLAN.vault = (play, g, now, { cells, n }) => {
  const { cell: s, near } = play;
  const [r, c] = cornerAt(cells);
  const up = 1.25 - 0.8 * near + 0.05 * Math.sin(now / 300);
  M.shadow(g, X(play, c), Y(play, r), s * 2, s * 2, s, up * 0.55, 0.95, 0.3);
  M.rim(g, X(play, c), Y(play, r), s * 2, s * 2, s, false, 0.55);
  g.globalAlpha = 0.5 + 0.3 * near;
  paintSafe(g, X(play, c + 1), Y(play, r + 1 - up), s * 2 * (0.94 + 0.1 * up), { n });
};
M.UPSET.vault = (play, { cells }, now, { shiver }) => { for (const i of cells) shiver(i); };

// ---------------------------------------------------------------- The Frame: its four sides

const SIDE = { t: [-1, 0], r: [0, 1], b: [1, 0], l: [0, -1] };
/** The squares of the whole board on this side of it, in pieces where it has gaps. */
function runsOf(whole, side) {
  const { on } = G.framed(`${whole.id}|${side}`);
  const out = [];
  const step = side === 't' || side === 'b' ? 1 : 8;
  for (const i of whole.cells.filter((k) => !on[k])) if (out.length && out.at(-1).at(-1) + step === i) out.at(-1).push(i); else out.push([i]);
  return out;
}
/** One of its golden bars. `far`: how many squares it is still away, out over the edge. */
function paintBar(play, g, whole, side, far = 0) {
  const { cell: s } = play;
  const [dy, dx] = SIDE[side];
  const q = s * 0.045;
  g.save();
  g.translate(dx * far * s, dy * far * s);
  const runs = runsOf(whole, side);
  for (const run of runs) {
    const [x, y, w, h] = [X(play, G.colOf(run[0])), Y(play, G.rowOf(run[0])), dx ? s : run.length * s, dx ? run.length * s : s];
    box(g, x, y, w, h, s * 0.2); g.fillStyle = INK; g.fill();
    box(g, x + q, y + q, w - q * 2, h - q * 2, s * 0.16); g.fillStyle = dx ? gold(g, x, 0, x + w, 0) : gold(g, 0, y, 0, y + h); g.fill();
    // A groove along its inner edge, and light along the other one
    const line = (at, wide, color) => { g.fillStyle = color; if (dx) g.fillRect(x + (dx < 0 ? at : 1 - at) * s - (wide * s) / 2, y + q * 2.4, wide * s, h - q * 4.8); else g.fillRect(x + q * 2.4, y + (dy < 0 ? at : 1 - at) * s - (wide * s) / 2, w - q * 4.8, wide * s); };
    line(0.7, 0.1, 'rgba(143, 86, 6, .5)'); line(0.79, 0.05, 'rgba(255, 246, 192, .85)'); line(0.24, 0.07, 'rgba(255, 255, 255, .4)');
  }
  for (const run of runs) for (const i of new Set([run[0], run.at(-1)])) stud(play, g, X(play, G.colOf(i)), Y(play, G.rowOf(i)));
  g.restore();
}
/** A corner piece. */
function stud({ cell: s }, g, x, y) {
  g.drawImage(drawn('stud', s, s, (c) => {
    box(c, s * 0.01, s * 0.01, s * 0.98, s * 0.98, s * 0.22); c.fillStyle = INK; c.fill();
    box(c, s * 0.08, s * 0.08, s * 0.84, s * 0.84, s * 0.17); c.fillStyle = '#8f5606'; c.fill();
    box(c, s * 0.08, s * 0.08, s * 0.84, s * 0.76, s * 0.17); c.fillStyle = gold(c, 0, s * 0.08, 0, s * 0.86); c.fill();
    box(c, s * 0.18, s * 0.15, s * 0.5, s * 0.13, s * 0.06); c.fillStyle = 'rgba(255, 255, 255, .75)'; c.fill();
  }), x, y);
}
/** Its sides where they are now: some slide in, and others out. */
function frame(play, g, now) {
  const { mini, map } = play;
  const whole = G.wholeOf(map);
  const sides = map.base ? map.id.split('|')[1] : '';
  const was = mini.frameWas || '';
  const p = part(mini.frameAt, 420, now);
  if (!sides && (p >= 1 || !was)) return;
  g.save();
  if (p < 1) clipTo(play, g, whole);
  // Whatever is in their way stays there until they have rolled over it.
  if (p < 0.72) for (const [i, cell] of mini.under || []) if (cell) g.drawImage(square(play.look(cell), play.cell), X(play, G.colOf(i)), Y(play, G.rowOf(i)), play.cell, play.cell);
  for (const side of 'lrtb') {
    const [has, had] = [sides.includes(side), was.includes(side)];
    if (!has && (p >= 1 || !had)) continue;
    paintBar(play, g, whole, side, p >= 1 || has === had ? 0 : has ? 1.05 * (1 - Math.min(1, p / 0.72) ** 2) : 1.05 * soft(p));
  }
  g.restore();
}
/** They are about to close: they look in over the edge, and push. */
M.PLAN.frame = (play, g, now, { sides }) => {
  const { cell: s, near, map } = play;
  const whole = G.wholeOf(map);
  const now2 = map.base ? map.id.split('|')[1] : '';
  const go = calm() ? 0.5 : Math.max(0, Math.sin(now / 300));
  for (const side of sides) {
    if (now2.includes(side)) continue;
    const [dy, dx] = SIDE[side];
    g.save();
    clipTo(play, g, whole);
    g.globalAlpha = 0.85;
    paintBar(play, g, whole, side, 0.72 - 0.2 * near - 0.06 * go);
    g.restore();
    const run = runsOf(whole, side).sort((a, b) => b.length - a.length)[0];
    const mid = (run.length - 1) / 2;
    const [r, c] = [G.rowOf(run[0]) + (dx ? mid : 0), G.colOf(run[0]) + (dx ? 0 : mid)];
    g.globalAlpha = 1;
    arrow(g, X(play, c + 0.5 - dx * (0.12 + 0.12 * go)), Y(play, r + 0.5 - dy * (0.12 + 0.12 * go)), Math.atan2(-dy, -dx), s * 0.27, '#fff');
  }
};
M.UPSET.frame = ({ map }, { sides }, now, { shiver }) => {
  const whole = G.wholeOf(map);
  for (const side of sides) for (const run of runsOf(whole, side)) for (const i of run) if (map.on[i]) shiver(i);
};

// ---------------------------------------------------------------- Leaky: water

/** The water rises or falls to so many rows. */
function fill(play, n) {
  const { view: v, mini, map } = play;
  mini.level = levelOf(play, performance.now());
  v.water = n;
  v.frozen = n ? { rows: map.rows.map((_, r) => r).slice(-n), cols: map.cols.map((_, c) => c), wet: map.h - n } : { rows: [], cols: [] };
  since(play, 'waterAt', 700);
}
/** How many rows of it there are right now, on its way up or down. */
function levelOf({ view: v, mini }, now) {
  const p = part(mini.waterAt, 620, now);
  return p < 1 ? mini.level + (v.water - mini.level) * soft(p) : v.water;
}
function water(play, g, now) {
  const { map, cell: s, pad } = play;
  const n = levelOf(play, now);
  if (n < 0.02) return;
  const [left, wide, low] = [pad, map.w * s, pad + map.h * s];
  const top = low - n * s - s * 0.1;
  const wave = (x) => top + s * (0.07 * Math.sin((x / s) * 2.1 + now / 420) + 0.045 * Math.sin((x / s) * 3.7 - now / 330));
  const surface = () => { for (let k = 0; k <= map.w * 3; k++) g[k ? 'lineTo' : 'moveTo'](left + (k * s) / 3, wave((k * s) / 3)); };
  g.save();
  clipTo(play, g, map);
  const f = g.createLinearGradient(0, top, 0, low);
  f.addColorStop(0, 'rgba(60, 190, 255, .6)'); f.addColorStop(1, 'rgba(10, 90, 220, .76)');
  g.beginPath(); surface(); g.lineTo(left + wide, low); g.lineTo(left, low); g.closePath(); g.fillStyle = f; g.fill();
  g.beginPath(); surface(); g.strokeStyle = '#d6f6ff'; g.lineWidth = s * 0.11; g.lineJoin = 'round'; g.stroke();
  g.strokeStyle = 'rgba(255, 255, 255, .8)'; g.lineWidth = s * 0.05;
  for (let k = 0; k < 7; k++) {
    const q = calm() ? 0.5 : frac(now / (2300 + k * 310) + k * 0.381);
    const r = s * (0.06 + 0.035 * (k % 3)) * Math.min(1, q * 5);
    const y = low - q * n * s;
    if (y < wave(0) + r + s * 0.1) continue;
    g.beginPath(); g.arc(left + (frac(k * 0.618 + 0.13) * 0.92 + 0.04) * wide + Math.sin(now / 400 + k) * s * 0.07, y, r, 0, TAU); g.stroke();
  }
  g.restore();
  // It is falling: an arrow says so for a moment.
  const p = part(play.mini.waterAt, 900, now);
  if (p < 1 && play.mini.level > play.view.water) { g.globalAlpha = Math.sin(Math.PI * p); arrow(g, left + wide + pad * 0.5, top, Math.PI / 2, pad * 0.5, '#63d6ff'); g.globalAlpha = 1; }
}

// ---------------------------------------------------------------- The Giant: his boots

/** Where he steps with the block in hand: what is his breaks, and what is yours turns to stone. */
function boots(play, g, now, { tread: { cells, hurts } }) {
  const { cell: s } = play;
  const [r, c] = cornerAt(cells);
  const [x, y] = [X(play, c), Y(play, r)];
  const up = 0.62 + 0.1 * Math.sin(now / 190);
  g.save();
  M.shadow(g, x, y, s * 3, s * 3, s, up * 0.9, 0.5, 0.9);
  g.globalAlpha = 1; g.strokeStyle = hurts ? '#9dff8a' : '#ffe25a'; g.lineWidth = s * 0.12; g.lineJoin = 'round';
  g.setLineDash([s * 0.28, s * 0.19]); g.lineDashOffset = calm() ? 0 : (-now / 900) * s;
  around(play, g, spotsOf(cells), s * 0.02, s * 0.22); g.stroke();
  g.setLineDash([]);
  g.globalAlpha = 0.64;
  paintProp(g, 'boots', x + s * 1.5, y + s * (1.5 - up), s * 2.8);
  g.restore();
}
/** What is there already knows: stones shake, and blocks go pale. */
M.EDGY.push((play, now, { shiver, ghost }) => {
  const { tread } = ghost || {};
  if (!tread) return;
  for (const i of tread.late) shiver(i, 1, { pale: 0.5 + 0.16 * Math.sin(now / 210 + i) });
  for (const i of tread.broke) shiver(i, 1.7);
});

// ---------------------------------------------------------------- Taxman: his corner

/** Does the block in hand pay the tax there? */
const pays = ({ q }, { cells }) => { const own = G.cornerOf(q); return cells.some((i) => own.includes(i)); };
const isPaying = (play) => { const { tax } = play.view; const { slot, ghost } = hand(play) || {}; return slot === tax.slot && !!ghost && pays(tax, ghost); };
/** Green ground, and his stamp on it. */
function quarter(play, g, now) {
  const { view: { tax }, mini } = play;
  const cells = spotsOf(G.cornerOf(tax.q));
  const good = isPaying(play);
  g.save();
  g.globalAlpha = out(part(mini.taxAt, 300, now)) * (good ? 0.6 + 0.14 * Math.sin(now / 110) : 0.34);
  g.fillStyle = good ? '#5fe07a' : '#3ca860';
  around(play, g, cells, 0, play.cell * 0.2); g.fill();
  g.restore();
  taxStamp(play, g, now);
}
function taxStamp(play, g, now) {
  const { view: { tax }, cell: s, mini } = play;
  const p = part(mini.taxAt, 420, now);
  if (p <= 0) return;
  const own = G.cornerOf(tax.q);
  const [rs, cs] = [own.map(G.rowOf), own.map(G.colOf)];
  const [x, y] = [X(play, Math.min(...cs) + (Math.max(...cs) - Math.min(...cs) + 1) / 2), Y(play, Math.min(...rs) + (Math.max(...rs) - Math.min(...rs) + 1) / 2)];
  const k = p < 0.45 ? 3 - 2 * (p / 0.45) ** 2 : 1 + 0.14 * Math.sin(((p - 0.45) / 0.55) * Math.PI * 2) * (1 - p);
  g.save();
  g.translate(x, y); g.rotate(-0.16); g.scale(k, k);
  g.globalAlpha = Math.min(1, p * 4) * 0.9;
  g.strokeStyle = g.fillStyle = '#ff5468'; g.lineWidth = s * 0.1; box(g, -s * 0.98, -s * 0.5, s * 1.96, s, s * 0.18); g.stroke();
  g.font = `${s * 0.82}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('TAX', 0, s * 0.04);
  g.restore();
}
/** The line around it, over everything that lies there. */
function fence(play, g, now) {
  const { view: { tax }, cell: s, mini } = play;
  const p = part(mini.taxAt, 420, now);
  const good = isPaying(play);
  g.save();
  g.globalAlpha = p; g.strokeStyle = good ? '#9dff8a' : '#ff5468'; g.lineWidth = s * 0.11; g.lineJoin = 'round';
  g.setLineDash([s * 0.3, s * 0.2]); g.lineDashOffset = calm() ? 0 : (-now / 1500) * s;
  around(play, g, spotsOf(G.cornerOf(tax.q)), s * 0.06, s * 0.22); g.stroke();
  g.restore();
  if (p < 0.5) taxStamp(play, g, now); // it comes down over everything
}

// ---------------------------------------------------------------- Party Pooper: lines that wait

/** These lines, and whatever else pops just like one, each as its squares. */
const squaresOf = ({ map }, { rows, cols, areas = [] }) => [...rows.map((n) => map.rows[n]), ...cols.map((n) => map.cols[n]), ...areas];
/** What is full on the board and waits for the last block. With the one in hand as well, if that doesn't pop it all. */
function waiting(play, ghost) {
  const board = play.view.board.slice();
  if (ghost && !ghost.n) for (const i of ghost.cells) board[i] = { c: play.drag.piece.c };
  return squaresOf(play, G.fullLines(board));
}
const BITS = ['#ff5cb0', '#63d6ff', '#ffe25a', '#79e96c', '#c784ff'];
/** They glow, with a golden line around them, and some confetti comes down already. */
function party(play, g, now, ghost) {
  const { map, cell: s, pad } = play;
  const lines = waiting(play, ghost);
  if (!lines.length) return;
  const q = 0.5 + 0.5 * Math.sin(now / 210);
  g.save();
  for (const line of lines) {
    const cells = spotsOf(line);
    around(play, g, cells, s * 0.05, s * 0.24);
    g.globalAlpha = 0.16 + 0.2 * q; g.fillStyle = '#ffdc5a'; g.fill();
    g.globalAlpha = 1; g.lineJoin = 'round';
    for (const [color, w] of [[INK, 0.17], ['#ffe25a', 0.1]]) { g.strokeStyle = color; g.lineWidth = s * w; g.stroke(); }
  }
  if (!calm()) {
    clipTo(play, g, map);
    for (let k = 0; k < 12; k++) {
      const p = frac(now / (3600 + (k % 4) * 500) + k * 0.381);
      g.save();
      g.translate(pad + (frac(k * 0.618) * map.w + 0.25 * Math.sin(now / 500 + k)) * s, pad + (p * (map.h + 1) - 0.5) * s);
      g.rotate(now / 420 + k * 1.3); g.scale(1, Math.cos(now / 260 + k));
      g.fillStyle = BITS[k % 5]; g.fillRect(-s * 0.15, -s * 0.09, s * 0.3, s * 0.18);
      g.restore();
    }
  }
  g.restore();
}

// ---------------------------------------------------------------- Snatcher: the last one

/** One more block, and he takes the last one of this tray, unless this one pops. */
const greedy = ({ run, fight: f, view: v }) => f.phase === 'play' && v.need === 2 && !v.knock && !f.easy && !!G.phaseOf(run).trick.takes;
/** Is he after the block in this slot, as things are with the one in hand? */
export const wants = (play, slot) => !!play.drag && play.drag.slot !== slot && play.drag.slot < G.KEPT && !play.drag.ghost?.n && greedy(play);

// ================================================================ the board, from the bottom up

export function floor(play, g, now, ghost) {
  const { view: v } = play;
  if (v.slip) slime(play, g, now, ghost);
  if (v.tax) quarter(play, g, now);
  if (v.glue) seams(play, g, now, ghost);
  if (v.runner) tracks(play, g, now, ghost);
}
export function over(play, g, now, ghost) {
  const { view: v } = play;
  if (v.glue) gum(play, g, now, ghost);
  safes(play, g, now);
}
export function top(play, g, now, ghost) {
  const { view: v } = play;
  water(play, g, now);
  frame(play, g, now);
  if (v.tax) fence(play, g, now);
  if (v.party) party(play, g, now, ghost);
  if (ghost?.tread) boots(play, g, now, ghost);
}

// ================================================================ what happens

/** The block in hand is let go, and slides: how many ms that takes. */
export function slides(play, { r, c, slid }) {
  const far = slid ? Math.abs(r - slid.r) + Math.abs(c - slid.c) : 0;
  play.mini.slid = far;
  return far ? 20 + far * 23 : 0;
}
/** A block has landed. `e`: what the rules say about it. */
export function placed(play, e) {
  const { view: v, fx, css: s, mini } = play;
  if (e.rock != null) { play.later(40, () => sound.stone(1)); fx.stars(...play.spot(e.rock), 5, { power: 0.9, size: 14, colors: ['#eef1f8', '#c9d0e0', '#fff'], spread: s * 0.3 }); }
  if (!v.slip || !mini.slid) return;
  // The slime splashes up where it stops.
  const [dy, dx] = G.STEP[v.slip];
  for (const i of e.cells) if (!e.cells.includes(i + dy * 8 + dx)) { const [x, y] = play.spot(i); fx.stars(x + (dx * s) / 2, y + (dy * s) / 2, 4, { power: 0.9, size: 14, colors: ['#d8ff5c', '#8ed11a', '#f0ffb0'], spread: s * 0.3 }); }
  play.punch(1.2 + mini.slid * 0.4);
  sound.splat();
  mini.slid = 0;
}

/** Lines pop. What is the Color Thief's stays there, as stone, and his safe takes a hit. `gone`: what was on the squares, and `far(i)`: how far away they are. */
export function popped(play, e, gone, far, fast) {
  const { view: v, fx, css: s, mini, node: { face } } = play;
  const safe = e.broke.filter((i) => G.isSafe(gone.get(i)));
  if (safe.length) mini.safe = safe;
  const hit = [...safe, ...e.cracked.filter((i) => G.isSafe(v.board[i]))][0];
  const own = e.looted || [];
  const turn = (i) => { v.board[i] = play.stoneAt(); };
  const gum = v.glue;
  if (gum) { v.glue = null; play.paintLine(); } // that is how to get free
  if (fast) { own.forEach(turn); return; }
  for (const i of gum || []) fx.stars(...play.spot(i), 4, { power: 1.1, size: 14, colors: ['#ff6cc2', '#ffc4e8', '#fff'], spread: s * 0.35, wait: 30 + far(i) * 38 });
  if (hit != null) play.later(130, () => { sound.clang(); const [x, y] = play.spot(hit); fx.stars(x + s / 2, y + s / 2, 9, { power: 1.2, size: 17, five: true, colors: ['#ffe14a', '#fff'], spread: s * 0.6 }); play.punch(3); });
  if (!own.length) return;
  const at = play.faceSpot();
  own.forEach((i, k) => play.must(70 + far(i) * 38, () => {
    const [x, y] = play.spot(i);
    const color = paintOf(v.board[i]?.c).lite;
    turn(i);
    play.start('drop', i, 400);
    fx.ring(x, y, s * 0.3, s * 0.95, { color: '#63d6ff', width: 7 });
    fx.orb(x, y, ...at, { color, size: 22, life: 0.42 });
    if (k < 4) sound.stone(k);
    play.paintLine();
  }));
  T.swing(face, [{ transform: 'none' }, { transform: 'translate(8px, 12px) scale(1.26) rotate(7deg)', offset: 0.35 }, { transform: 'translate(0, -4px) scale(1.14)', offset: 0.7 }, { transform: 'none' }], { duration: 620 });
}

/** A new tray. Blockhead throws a rock into one of its blocks. */
export function dealt(play, e, fast) {
  const { mini, fx } = play;
  mini.taken = null;
  mini.rocks = null;
  if (fast) return;
  const some = e.tray.flatMap((p, k) => (p?.rock != null ? [k] : []));
  if (!some.length) return;
  const [x0, y0] = play.faceSpot();
  mini.rocks = {};
  some.forEach((slot, n) => {
    const [wait, T0] = [250 + slot * 85 + n * 120, 380];
    const piece = e.tray[slot];
    since(play, 'rockAt', 500, wait + T0);
    mini.rocks[slot] = mini.rockAt;
    play.later(wait, () => {
      T.throws(play, 420); sound.throw();
      const { cells, w, h } = SHAPES[piece.s];
      const [r, c] = cells[piece.rock];
      const size = play.traySize(piece) / play.dpr;
      const [x, y] = play.slotCenter(slot);
      const [x1, y1] = [x + (c + 0.5 - w / 2) * size, y + (r + 0.5 - h / 2) * size];
      const art = square(play.look(play.stoneAt()), play.css * fx.dpr);
      play.fly({
        life: T0 / 1000, front: true,
        draw(g, t, p) {
          const k = play.css * (0.6 + 0.5 * Math.sin(Math.PI * p)) * (1 - p) + size * p;
          g.translate(x0 + (x1 - x0) * p, y0 + (y1 - y0) * (0.3 * p + 0.7 * p * p) - Math.sin(Math.PI * p) * 60); g.rotate(TAU * (1 - p));
          g.drawImage(art, -k / 2, -k / 2, k, k);
        },
      });
    });
    play.later(wait + T0, () => { const [x, y] = play.slotCenter(slot); fx.ring(x, y, 10, 46, { width: 8 }); fx.stars(x, y, 6, { power: 0.9, size: 14, colors: ['#eef1f8', '#c9d0e0', '#fff'] }); sound.thud(); buzz.go(14); });
  });
}

/** What the screen shows for each of these events. play.js looks here for what it has no show of its own for. */
export const ON = {
  // ---- Sticky
  /** The last block is sticky now. Or nothing is: something has popped, or no block could touch it any more (`snap`). */
  glue(play, { cells, snap }) {
    play.step(snap ? 360 : 0, (fast) => {
      const { view: v, fx, css: s } = play;
      const was = v.glue;
      v.glue = cells;
      since(play, 'glueAt', 400);
      play.paintLine();
      if (fast) return;
      if (cells) {
        for (const i of cells) fx.stars(...play.spot(i), 2, { power: 0.7, size: 12, colors: ['#ff8fd0', '#ffd0ec', '#fff'], spread: s * 0.35 });
        play.later(50, () => sound.splat());
        return;
      }
      if (!was) return;
      // The strings tear, and bits of them fly off.
      for (const i of was) fx.stars(...play.spot(i), 5, { power: 1.1, size: 14, colors: ['#ff6cc2', '#ffc4e8', '#fff'], spread: s * 0.35 });
      if (!snap) return;
      const [x, y] = play.spot(was[0]);
      fx.label(x, y - s * 0.7, 'The gum snaps!', { size: 26, colors: ['#fff', '#ffc4e8', '#ff6cc2'], life: 1, rise: 24, tilt: -0.06 });
      sound.slap(); buzz.go(14);
    });
  },

  // ---- Slimeball
  /** It flows another way now. */
  slip(play, { way }) {
    play.step(0, (fast) => {
      const was = play.view.slip;
      play.view.slip = way;
      play.paintLine();
      if (was === way) return;
      since(play, 'slipAt', 640);
      if (!fast) play.later(60, () => sound.splash());
    });
  },

  // ---- Speedy
  /** He jumps out of his picture, onto the board. */
  runner(play, { i, d }) {
    const LEAP = 460;
    play.step(LEAP + 190, (fast) => {
      const { view: v, fx, css: s, node: { face } } = play;
      const put = () => { v.board[i] = { c: -1, k: 'speedy' }; v.runner = { i, d }; v.faces = d === 'left' ? 'left' : 'right'; play.outAt = i; play.paintLine(); };
      if (fast) { put(); return; }
      const [x0, y0] = middle(face);
      const [x1, y1] = T.feet(play, i, 1);
      const [big, small] = [face.offsetHeight, s * M.OUT.speedy.high];
      play.out = 'speedy'; play.outAt = i; face.style.opacity = 0;
      play.fly({
        life: LEAP / 1000, front: true,
        draw(g, t, p) {
          const h = big + (small - big) * p;
          T.shade(g, x1, y1 - s * 0.4, s, p);
          g.translate(x0 + (x1 - x0) * p, y0 + (y1 - h / 2 - y0) * p - Math.sin(Math.PI * p) * 90); g.rotate(TAU * soft(p) * (d === 'left' ? -1 : 1));
          paintBoss(g, 'speedy', h, d === 'left');
        },
      });
      sound.fly();
      play.must(LEAP, () => { put(); play.start('drop', `m${i}`, 420); for (let k = 0; k < 4; k++) puff(play, x1 + rnd(-0.4, 0.4) * s, y1, s); fx.ring(x1, y1 - s * 0.3, s * 0.4, s * 1.5, { width: 9 }); sound.land(); play.punch(3); buzz.go(14); });
    });
  },
  /** A block was placed, and he runs on. */
  dash(play, { from, way, d }) {
    const ms = 60 + way.length * 78;
    play.step(ms + 50, (fast) => {
      const { view: v, css: s } = play;
      const i = way.at(-1);
      const me = v.board[from]?.k === 'speedy' ? v.board[from] : { c: -1, k: 'speedy' };
      v.board[from] = null;
      v.board[i] = me;
      v.runner = { i, d };
      play.outAt = i;
      play.mini.last = null;
      play.paintLine();
      const spots = [from, ...way];
      for (let k = 1; k < spots.length; k++) { const by = G.colOf(spots[k]) - G.colOf(spots[k - 1]); if (by) v.faces = by < 0 ? 'left' : 'right'; }
      if (fast) return;
      play.start('path', `m${i}`, ms, { way: spots.map((j) => [G.colOf(j) - G.colOf(i), G.rowOf(j) - G.rowOf(i)]) });
      spots.slice(0, -1).forEach((j, k) => { const [x, y] = play.spot(j); puff(play, x, y + s * 0.3, s, k * 78); puff(play, x + rnd(-0.2, 0.2) * s, y + s * 0.34, s * 0.7, k * 78 + 40); });
      sound.swat();
    });
  },
  /** He is walled in, or his line popped. Then he is on his way back into his picture already. */
  caught(play, { i, popped: gone }) {
    play.step(gone ? 0 : 640, (fast) => {
      const { view: v, fx, css: s } = play;
      v.runner = null;
      if (gone) return;
      v.board[i] = null;
      play.paintLine();
      if (fast) return;
      const [x, y] = play.spot(i);
      play.leaving = true;
      T.goHome(play, 'speedy', i, true, 190);
      fx.ring(x, y, s * 0.4, s * 1.7, { color: '#7dffa0', width: 12 });
      fx.label(x, y - s * 1.1, 'Caught!', { size: 34, colors: ['#fff', '#b8ff9a', '#4fd35c'], life: 1, rise: 20, tilt: -0.07 });
      sound.level(2); play.punch(4); buzz.go([20, 30, 30]);
    });
  },
  /** Nobody caught him with this tray: he drops a stone. */
  litter(play, { i, from }) {
    const HOP = 190;
    play.step(HOP + 60, (fast) => {
      const { view: v, fx, css: s } = play;
      const put = () => { v.board[i] = play.stoneAt(); play.paintLine(); };
      if (fast) { put(); return; }
      const [[x0, y0], [x, y]] = [play.spot(from), play.spot(i)];
      const art = square(play.look(play.stoneAt()), s * fx.dpr);
      play.fly({ life: HOP / 1000, front: true, draw(g, t, p) { const k = s * (0.5 + 0.5 * p); g.translate(x0 + (x - x0) * p, y0 + (y - y0) * p - Math.sin(Math.PI * p) * s * 0.7); g.rotate((1 - p) * 2); g.drawImage(art, -k / 2, -k / 2, k, k); } });
      play.start('hop', `m${from}`, 260);
      play.must(HOP, () => { put(); play.start('drop', i, 340); fx.stars(x, y + s * 0.3, 4, { power: 0.8, size: 13, colors: ['#eef1f8', '#c9d0e0', '#fff'], spread: s * 0.3 }); sound.stone(0); });
    });
  },

  // ---- the Color Thief and Blockhead
  /** He wants another color, or none any more. */
  loot(play, { c }) {
    play.step(c == null ? 0 : 320, (fast) => {
      const { view: v, fx, node: { face }, map, css: s } = play;
      v.loot = c;
      since(play, 'lootAt', 900);
      play.paintLine();
      if (fast || c == null) return;
      const [x, y] = play.faceSpot();
      T.swing(face, [{ transform: 'none' }, { transform: 'translate(-6px, -8px) rotate(-12deg) scale(1.16)', offset: 0.3 }, { transform: 'translate(8px, 4px) rotate(9deg) scale(1.22)', offset: 0.6 }, { transform: 'none' }], { duration: 560 });
      fx.stars(x, y, 12, { power: 1.3, size: 20, five: true, colors: [PAINT[c].lite, PAINT[c].base, '#fff'] });
      for (const i of map.cells) if (v.board[i] && !v.board[i].k && v.board[i].c === c) play.start('jelly', i, 380, { wait: (G.rowOf(i) + G.colOf(i)) * 26 });
      fx.ring(x, y, 12, s * 2.2, { color: PAINT[c].lite, width: 12 });
      sound.mark(); buzz.go([10, 30, 10]);
    });
  },
  /** The rocks fall out of the blocks, and out of those in a pocket. */
  unstud(play) {
    play.step(0, (fast) => {
      const { view: v, fx } = play;
      for (const [list, from] of [[v.tray, 0], [v.kept, G.KEPT]]) list.forEach((piece, k) => {
        if (piece?.rock == null) return;
        const { cells, w, h } = SHAPES[piece.s];
        const [r, c] = cells[piece.rock];
        const [x, y, size] = from ? nest(play, from + k, piece) : [...play.slotCenter(k), play.traySize(piece) / play.dpr];
        list[k] = { ...piece, rock: undefined };
        if (from) paintSide(play);
        if (fast) return;
        const [x0, y0, vx, vy] = [x + (c + 0.5 - w / 2) * size, y + (r + 0.5 - h / 2) * size, rnd(-90, 90), rnd(-260, -190)];
        const art = square(play.look(play.stoneAt()), size * fx.dpr);
        fx.add({ life: 0.7, draw(g, t, p) { g.globalAlpha = 1 - p * p; g.translate(x0 + vx * t, y0 + vy * t + 900 * t * t); g.rotate(t * 8); g.drawImage(art, -size / 2, -size / 2, size, size); } }, true);
      });
    });
  },

  // ---- Big Shot
  /** His safe comes down. What was under it is no more. */
  vault(play, { cells, crushed, n }) {
    const FALL = 440;
    play.step(FALL + 430, (fast) => {
      const { view: v, fx, css: s, dpr } = play;
      const had = crushed.map((i) => v.board[i]);
      const put = () => {
        for (const i of crushed) v.board[i] = null;
        for (const i of cells) v.board[i] = { c: -1, k: 'stone', hp: G.SAFE, s: 'safe' };
        v.vault = n;
        T.done(play, 'vault');
        play.paintLine();
      };
      if (fast) { put(); return; }
      const [r, c] = cornerAt(cells);
      const [x, y] = play.fromBoard(14 + (c + 1) * s, 14 + (r + 1) * s);
      T.done(play, 'vault');
      sound.fly();
      T.throws(play, 560);
      play.fly({
        life: FALL / 1000, front: true,
        draw(g, t, p) {
          const q = p * p;
          T.shade(g, x, y + s * 0.5, s * 2.2, q);
          g.globalAlpha = Math.min(1, p * 5);
          g.translate(x, -s * 2 + (y + s * 2) * q); g.rotate(0.16 * (1 - q)); const k = 1.5 - 0.5 * q; g.scale(k / dpr, k / dpr);
          paintSafe(g, 0, 0, s * 2 * dpr, { n });
        },
      });
      play.must(FALL, () => {
        put();
        for (const i of cells) play.start('drop', i, 460);
        crushed.forEach((i, k) => fx.cubes(...play.spot(i), s, had[k] ? had[k].s || had[k].c : -1, 7, 1.25));
        fx.ring(x, y + s * 0.4, s * 0.8, s * 3.4, { width: 15, color: '#ffe887', life: 0.48 });
        fx.stars(x, y + s, 14, { power: 1.4, size: 17, colors: ['#ffe14a', '#fff6b0', '#fff'], spread: s, fall: 60 });
        play.waves.push({ x: c + 1, y: r + 1, t0: performance.now(), power: 0.5 });
        sound.smash(); sound.clang(); play.punch(9); buzz.go([50, 30, 40]);
      });
    });
  },
  /** Its door flies open. The coins come right after this. */
  safe(play, { cells }) {
    play.step(430, (fast) => {
      const { view: v, fx, css: s, dpr } = play;
      play.mini.safe = null;
      v.vault = 0;
      for (const i of cells) if (G.isSafe(v.board[i])) v.board[i] = null;
      play.paintLine();
      if (fast) return;
      const [r, c] = cornerAt(cells);
      const [x, y] = play.fromBoard(14 + (c + 1) * s, 14 + (r + 1) * s);
      const side = x < innerWidth / 2 ? 1 : -1;
      play.fly({
        life: 0.62, front: true,
        draw(g, t, p) {
          g.globalAlpha = p > 0.6 ? (1 - p) / 0.4 : 1;
          g.translate(x + side * 150 * t, y - 330 * t + 940 * t * t); g.rotate(side * 7 * t); const k = (1 + 0.5 * Math.sin(Math.PI * p)) / dpr; g.scale(k * Math.cos(t * 9), k);
          paintSafe(g, 0, 0, s * 2 * dpr, { hits: 3, turn: t * 14, open: 1 });
        },
      });
      for (let k = 0; k < 9; k++) fx.orb(x, y, x + rnd(-2, 2) * s, y + rnd(-1.6, 1) * s, { art: coinArt(), size: 24, life: 0.4, wait: k * 14 });
      fx.cubes(x, y, s, 'gold', 14, 1.5);
      fx.ring(x, y, s * 0.6, s * 3.4, { width: 16, color: '#ffe887', life: 0.5 });
      fx.stars(x, y, 16, { power: 1.6, size: 20, five: true, colors: ['#ffe14a', '#fff6b0', '#fff'] });
      fx.label(x, y - s * 1.5, 'Cracked!', { size: 34, colors: ['#fff', '#fff08a', '#ffc41c'], life: 0.95, rise: 22, tilt: -0.07 });
      fx.flash(0.2);
      sound.smash(); sound.cash(); play.punch(7); buzz.go([30, 20, 40]);
    });
  },

  // ---- The Frame
  /** These sides close, and the others open. `gone`: what was there. */
  frame(play, { on, sides, gone }) {
    play.step(sides ? 560 : 360, (fast) => {
      const { view: v, fx, css: s, map, mini } = play;
      const had = gone.map((i) => v.board[i]);
      const whole = G.wholeOf(map);
      mini.frameWas = map.base ? map.id.split('|')[1] : '';
      mini.under = gone.map((i, k) => [i, had[k]]);
      for (const i of gone) v.board[i] = null;
      play.map = G.framed(on) || whole;
      G.see(play.map);
      since(play, 'frameAt', 460);
      T.done(play, 'frame');
      play.paintLine();
      if (fast) { mini.frameAt = 0; return; }
      if (!sides) { sound.creak(); return; }
      sound.creak();
      play.later(300, () => {
        gone.forEach((i, k) => fx.cubes(...play.spot(i), s, had[k] ? had[k].s || had[k].c : -1, 6, 1.1));
        for (const side of sides) if (!mini.frameWas.includes(side)) { const cells = runsOf(whole, side).flat(); for (const i of cells) fx.stars(...play.spot(i), 1, { power: 0.8, size: 15, colors: ['#ffe14a', '#fff6b0', '#fff'], spread: s * 0.3 }); }
        sound.clang(); play.punch(7); buzz.go([30, 20, 30]);
      });
      T.swing(play.node.face, [{ transform: 'none' }, { transform: 'scale(1.3)', offset: 0.35 }, { transform: 'scale(.82)', offset: 0.6 }, { transform: 'none' }], { duration: 560 });
    });
  },

  // ---- Leaky
  /** The water stands this high now. */
  water(play, { n }) {
    play.step(n > play.fight.water ? 0 : 60, (fast) => {
      const { view: v, fx, css: s, map } = play;
      const was = v.water;
      fill(play, n);
      if (fast) { play.mini.waterAt = 0; play.paintLine(); return; }
      play.paintLine();
      const level = (r) => play.fromBoard(14 + (map.w / 2) * s, 14 + (map.h - r) * s);
      if (n > was) {
        const at = play.faceSpot();
        for (let k = 0; k < 5; k++) { const [x, y] = level(n); fx.orb(...at, x + rnd(-0.4, 0.4) * map.w * s, y + 4, { color: '#63d6ff', size: 17, life: 0.38, wait: k * 45 }); }
        play.later(240, () => sound.splash());
      } else if (n < was) {
        // It runs out on both sides.
        const [x, y] = level(was);
        for (const side of [-1, 1]) fx.stars(x + (side * map.w * s) / 2, y + s * 0.3, 9, { power: 1.3, size: 15, colors: ['#3fc1ff', '#a8ecff', '#fff'], spread: s * 0.3, fall: 260 });
        sound.splash();
      }
    });
  },

  // ---- The Giant
  /** He steps where the last block went. */
  stomp(play, { cells, stones, broke }) {
    const DOWN = 500;
    play.step(DOWN + 430, (fast) => {
      const { view: v, fx, css: s } = play;
      const had = broke.map((i) => v.board[i]);
      const put = () => {
        for (const i of broke) v.board[i] = null;
        for (const i of stones) v.board[i] = play.stoneAt();
        v.stomp = play.fight.stomp;
        if (broke.length < G.LIMP) play.mini.last = null;
        play.paintLine();
      };
      if (fast) { put(); return; }
      const [r, c] = cornerAt(cells);
      const [x, y] = play.fromBoard(14 + (c + 1.5) * s, 14 + (r + 1.5) * s);
      T.COMES.giant(play, 0, DOWN, x, y, s);
      play.must(DOWN, () => {
        put();
        for (const i of stones) play.start('drop', i, 380);
        broke.forEach((i, k) => play.rubble(i, had[k]));
        fx.ring(x, y + s * 0.3, s, s * 3.6, { width: 16, life: 0.5, color: broke.length >= G.LIMP || !stones.length ? '#7dffa0' : '#fff' });
        fx.stars(x, y + s, 14, { power: 1.4, size: 17, colors: ['#eef1f8', '#c9d0e0', '#fff'], spread: s * 1.2, fall: 60 });
        play.waves.push({ x: c + 1.5, y: r + 1.5, t0: performance.now(), power: 0.5 });
        sound.smash(); play.punch(10); buzz.go([50, 30, 40]);
        if (broke.length) { sound.shatter(broke.length + 1); fx.label(x, y - s * 1.3, broke.length >= G.LIMP ? 'Ouch! My toe!' : 'Ow!', { size: broke.length >= G.LIMP ? 32 : 28, colors: ['#fff', '#b8ff9a'], life: 1, rise: 22, tilt: -0.07 }); play.throwNumber(G.HEEL * broke.length, x, y, 60); } else if (!stones.length) { fx.label(x, y - s * 1.3, 'Missed!', { size: 32, colors: ['#fff', '#b8ff9a'], life: 1, rise: 20, tilt: -0.08 }); sound.shield(2); } else for (let k = 0; k < Math.min(3, stones.length); k++) play.later(k * 50, () => sound.stone(k));
      });
    });
  },

  // ---- Taxman
  /** One of his corners, and the block that belongs there. `q`: -1 when nothing is due any more. */
  tax(play, { q, slot, first }) {
    play.step(first ? 300 : 0, (fast) => {
      const { view: v } = play;
      const was = v.tax;
      v.tax = q < 0 || slot < 0 ? null : { q, slot };
      play.paintLine();
      if (!v.tax || was?.q === q) return;
      since(play, 'taxAt', 520);
      if (fast) { play.mini.taxAt = 0; return; }
      play.later(190, () => { sound.thud(); play.punch(2.5); buzz.go(14); });
    });
  },
  /** The block that was due is placed. Or it isn't, and that costs a coin. */
  taxed(play, { ok, q, prize }) {
    play.step(ok ? 330 : 460, (fast) => {
      const { view: v, fx, css: s, node: { face } } = play;
      v.tax = play.mini.last = null;
      v.prize = prize;
      play.paintPrize();
      play.paintLine();
      if (fast) return;
      const own = G.cornerOf(q);
      const [rs, cs] = [own.map(G.rowOf), own.map(G.colOf)];
      const [x, y] = play.fromBoard(14 + ((Math.min(...cs) + Math.max(...cs) + 1) / 2) * s, 14 + ((Math.min(...rs) + Math.max(...rs) + 1) / 2) * s);
      if (ok) {
        fx.boom(x, y, 'Paid!', { color: '#2fc94d', lite: '#b8ff9a', size: 30, life: 0.8 });
        for (const i of own) if (!v.board[i]) fx.stars(...play.spot(i), 1, { power: 0.7, size: 14, colors: ['#b8ffcb', '#43e06a', '#fff'] });
        sound.cash(); buzz.go(12);
        return;
      }
      const [tx, ty] = play.faceSpot();
      const [bx, by] = play.from ? play.fromBoard(14 + play.from.c * s, 14 + play.from.r * s) : play.center();
      fx.orb(bx, by, tx, ty, { art: coinArt(), size: 28, life: 0.46, done: () => { if (play.root.hidden) return; bump(face, 1.2, 280); sound.coin(); } });
      fx.label(bx, by, '-1 coin', { size: 27, colors: ['#fff', '#ffb3bd', '#ff5468'], life: 0.95, rise: 26 });
      sound.back(); buzz.go([14, 30, 14]);
    });
  },

  // ---- Party Pooper
  /** No line pops from here on. Or all of them may: that was the last block. */
  party(play, { on }) {
    let ms = 0;
    play.step(() => ms / play.seq.speed, (fast) => {
      const { view: v, map, fx, node: { face } } = play;
      const n = on ? 0 : G.howMany(G.fullLines(v.board));
      v.party = on;
      v.frozen = on ? { rows: map.rows.map((_, r) => r), cols: map.cols.map((_, c) => c), all: true } : { rows: [], cols: [] };
      play.paintLine();
      if (fast || !n) return;
      // He can't help it: now it is a party.
      ms = 300;
      T.swing(face, [{ transform: 'none' }, { transform: 'translateY(5px) scale(1.16, .84)', offset: 0.2 }, { transform: 'translateY(-16px) rotate(-9deg) scale(1.1, 1.2)', offset: 0.5 }, { transform: 'none' }], { duration: 460 });
      const [x, y] = play.faceSpot();
      fx.stars(x, y, 14, { power: 1.5, size: 18, colors: BITS });
      sound.fanfare();
    }, false);
  },
  /** These lines are full now, and wait. `n`: how many there are. */
  waits(play, { n, ...more }) {
    play.step(190, (fast) => {
      const { fx, css: s } = play;
      play.paintLine();
      since(play, 'waitAt', 300);
      if (fast) return;
      const all = squaresOf(play, more);
      const [x, y] = [0, 1].map((k) => T.mean(all[0].map((i) => play.spot(i)[k])));
      fx.label(x, y, n > 1 ? `${n} lines!` : 'It waits!', { size: 27, colors: ['#fff', '#fff08a', '#ffc41c'], life: 0.9, rise: 22, tilt: -0.05 });
      for (const i of new Set(all.flat())) { play.start('jelly', i, 360, { wait: (G.rowOf(i) + G.colOf(i)) * 12 }); fx.stars(...play.spot(i), 1, { power: 0.8, size: 14, colors: BITS, spread: s * 0.3 }); }
      sound.level(Math.min(3, n)); buzz.go(12);
    });
  },

  // ---- Snatcher
  /** That one didn't pop, and he takes the last block: he leaves his picture, grabs it, and slams it down where it is in the way. */
  takes(play, { slot, s: id, c, cells }) {
    const [GRAB, CARRY, SLAM, HOME] = [270, 400, 110, 330];
    const hit = GRAB + CARRY + SLAM;
    play.step(hit + HOME, (fast) => {
      const { view: v, fx, css: s, node: { face }, mini } = play;
      const piece = v.tray[slot];
      const put = () => { v.tray[slot] = null; v.need = 0; for (const i of cells) v.board[i] = { c }; play.paintLine(); };
      if (fast || !piece) { put(); return; }
      const shape = SHAPES[id];
      const [r, k] = cornerAt(cells);
      const [home, from] = [middle(face), play.slotCenter(slot)];
      const over = play.fromBoard(14 + (k + shape.w / 2) * s, 14 + (r + shape.h / 2) * s);
      const small = play.traySize(piece) / play.dpr;
      const tall = face.offsetHeight;
      const art = square({ c }, s * fx.dpr);
      const lift = s * 0.9;
      face.style.opacity = 0;
      const between = (a, b, p) => [a[0] + (b[0] - a[0]) * p, a[1] + (b[1] - a[1]) * p];
      play.fly({
        life: (hit + HOME) / 1000, front: true,
        draw(g, t) {
          const ms = t * 1000;
          const carried = ms >= GRAB && ms < hit;
          const q = soft(clamp((ms - GRAB) / CARRY, 0, 1));
          const fall = clamp((ms - GRAB - CARRY) / SLAM, 0, 1) ** 2;
          const size = small + (s - small) * q;
          let [x, y] = ms < GRAB ? between(home, from, soft(ms / GRAB)) : between(from, [over[0], over[1] - lift], q);
          y += lift * fall;
          if (carried) {
            for (const i of cells) T.shade(g, ...play.spot(i), s, q * 0.9);
            if (q > 0.3) { g.save(); g.globalAlpha = (q - 0.3) / 0.7; g.strokeStyle = '#ff5468'; g.lineWidth = 3; for (const i of cells) { const [a, b] = play.spot(i); box(g, a - s * 0.44, b - s * 0.44, s * 0.88, s * 0.88, s * 0.17); g.stroke(); } g.restore(); }
            for (const [y1, x1] of shape.cells) g.drawImage(art, x + (x1 - shape.w / 2) * size, y + (y1 - shape.h / 2) * size, size, size);
          }
          // He holds it at its upper right corner, and goes home when it is down.
          const back = soft(clamp((ms - hit) / HOME, 0, 1));
          const grip = [x + (shape.w * size) / 2, y - (shape.h * size) / 2];
          const on = clamp(ms / GRAB, 0, 1);
          const [hx, hy] = ms < hit ? between(between(home, from, soft(on)), grip, on) : between(grip, home, back);
          const h = tall * (ms < hit ? 1 - 0.14 * on : 0.86 + 0.14 * back);
          g.translate(hx, hy - Math.sin(Math.PI * (ms < GRAB ? on : ms < hit ? 0 : back)) * 46); g.rotate(0.12 * Math.sin(t * 16) + (ms >= hit ? back * TAU : 0));
          paintBoss(g, play.actor.id, h);
        },
      });
      sound.fly();
      play.must(GRAB, () => { v.tray[slot] = null; mini.taken = slot; sound.swat(); buzz.go(14); play.wake(); });
      play.must(hit, () => {
        put();
        for (const i of cells) { play.start('drop', i, 380); fx.stars(...play.spot(i), 2, { power: 0.8, size: 13, colors: ['#fff', paintOf(c).hi], spread: s * 0.4 }); }
        play.waves.push({ x: k + shape.w / 2, y: r + shape.h / 2, t0: performance.now(), power: 0.34 });
        sound.thud(); sound.place(cells.length); play.punch(5); buzz.go([20, 20, 30]);
      });
      play.must(hit + HOME - 16, () => { face.style.opacity = ''; bump(face, 1.22, 260); });
    });
  },
};
