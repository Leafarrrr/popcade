// What a boss has in store, as the player sees it: where things will land, what is about to happen to the whole board,
// which lines can't pop, who sleeps on the board or walks over it, and the blocks of the tray he has a hand on.
//
// There are no signs for any of this: what comes can be seen. It hangs over its place, see-through, with its shadow
// under it, and comes closer with every block that is placed. A square of yours that he is after trembles. The board
// leans to the side it will tumble to, and its lamps show which lines can pop.
//
// This file only draws. What happens when it all comes down is in foes.js and tricks.js.
import * as G from './rules.js';
import { FONT, INK, PAINT, drawn, heart, paintGum, paintProp, picture, prop, square } from './art.js';
import { drawPrint } from './demo.js';
import { clamp, out } from './fx.js';
import { UNIT, paintPose } from './hand.js';
import { pixelText, textWidth } from './letters.js';

const TAU = Math.PI * 2;
const NIGHT = '#04061f';   // a shadow on the board
const SAFE = '#9dff8a';    // around what is taken care of
const X = (play, c) => play.pad + c * play.cell;
const Y = (play, r) => play.pad + r * play.cell;
const box = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
const isStone = (cell) => cell?.k === 'stone';

/** The pictures a fight will need, so they are here before it does. */
const NEEDS = {
  king: ['guard', 'march'], rivet: ['hook', 'ball', 'boots'], mouse: ['mouse'], sweetheart: ['heart', 'valentine'],
  stoplight: ['light', 'car', 'cone'], twins: ['splatred', 'splatblue'], mochi: ['nap', 'stretch', 'paw', 'swipe'], bandit: ['reel', 'boots', 'car'],
  giant: ['boots'],
};
export function fetchFor(id) {
  for (const p of NEEDS[id] || []) prop(p);
  if (G.FIGHTS[id]?.boss && id !== G.LAST) { picture(`bosses/${id}`); if (G.FIGHTS[id].last) picture(`bosses/${id}dazed`); }
}

// ================================================================ something in the air

/** What lands when it is no square. Each is drawn in the middle of a square `s` wide. */
const ICON = {
  drop(g, s) {
    const shape = () => {
      g.beginPath(); g.moveTo(s * 0.5, s * 0.14);
      g.bezierCurveTo(s * 0.62, s * 0.36, s * 0.75, s * 0.46, s * 0.75, s * 0.6);
      g.arc(s * 0.5, s * 0.6, s * 0.25, 0, Math.PI);
      g.bezierCurveTo(s * 0.25, s * 0.46, s * 0.38, s * 0.36, s * 0.5, s * 0.14);
      g.closePath();
    };
    g.lineJoin = 'round';
    shape(); g.strokeStyle = INK; g.lineWidth = s * 0.12; g.stroke(); g.fillStyle = '#3fc1ff'; g.fill();
    g.fillStyle = '#a8ecff'; g.beginPath(); g.ellipse(s * 0.41, s * 0.58, s * 0.07, s * 0.12, 0.35, 0, TAU); g.fill();
  },
  chip(g, s) {
    const [x, y, r] = [s * 0.5, s * 0.5, s * 0.31];
    g.fillStyle = INK; g.beginPath(); g.arc(x, y, r * 1.18, 0, TAU); g.fill();
    g.fillStyle = '#fb3b50'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = r * 0.36;
    for (let k = 0; k < 6; k++) { g.beginPath(); g.arc(x, y, r * 0.82, (k / 6) * TAU, (k / 6) * TAU + 0.42); g.stroke(); }
    g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, r * 0.5, 0, TAU); g.fill();
    g.fillStyle = '#fb3b50'; g.font = `${r * 0.8}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('$', x, y + r * 0.06);
  },
};
const iconArt = (name, s) => drawn(`icon|${name}`, s, s, (g) => ICON[name](g, s));

/** How high something hangs over its place, in squares: lower with every block of the tray, and never quite still. `p` runs from 0 to 1 while it comes in from high up. */
const above = (play, now, k = 0, p = 1) => 0.3 - 0.18 * play.near + 0.028 * Math.sin(now / 330 + k * 1.9) + 1.2 * (1 - out(p));
/** And how well it can be seen. */
const seen = (play) => 0.6 + 0.24 * play.near;
/** A mark comes in: from 0 to 1. */
const since = (m, now) => clamp((now - (m.t0 || 0)) / 420, 0, 1);

/** A thin line around a place. White: something is going to land there. Green: nothing will come of that. */
function rim(g, x, y, w, h, s, safe, alpha) {
  const q = s * (safe ? 0.055 : 0.07);
  g.globalAlpha = alpha; g.strokeStyle = safe ? SAFE : '#fff'; g.lineWidth = s * (safe ? 0.08 : 0.045);
  box(g, x + q, y + q, w - q * 2, h - q * 2, s * 0.17); g.stroke();
}
/** The shadow of something `up` squares above this place: the higher, the smaller and the paler. */
function shadow(g, x, y, w, h, s, up, alpha, round = 0.2) {
  const [k, q] = [Math.min(1, up), s * (0.05 + 0.22 * Math.min(1, up))];
  g.globalAlpha = alpha * (0.72 - 0.5 * k); g.fillStyle = NIGHT;
  box(g, x + q, y + q, w - q * 2, h - q * 2, s * round); g.fill();
}
/** A picture that hangs over a square, see-through: that is what will land there. (x, y) is the square's top left corner. */
export function hang(g, art, x, y, s, up, alpha) {
  shadow(g, x, y, s, s, s, up, alpha);
  rim(g, x, y, s, s, s, false, alpha * 0.55);
  const w = s * (0.88 + 0.3 * up);
  g.globalAlpha = alpha;
  g.drawImage(art, x + (s - w) / 2, y + (s - w) / 2 - up * s, w, w);
  g.globalAlpha = 1;
}
/** The painted picture of a crown, `w` wide, with its middle at (x, y): it lies on the board instead of on the shelf. */
export function drawCrown(g, id, x, y, w) {
  const img = picture(`tiles/${id}`);
  if (!img) return;
  const h = (w * img.naturalHeight) / img.naturalWidth;
  g.drawImage(img, x - w / 2, y - h / 2, w, h);
}
/** Gum, or a kiss, by itself. */
export const gumArt = (kind, s) => drawn(`gum|${kind}`, s, s, (g) => paintGum(g, s, kind));

/** Two rows of teeth, `bite` closed: from 0, wide open, to 1. */
export function teeth(g, x, y, s, bite) {
  g.fillStyle = '#ffffff'; g.strokeStyle = INK; g.lineWidth = s * 0.06;
  const gap = s * 0.22 * (1 - bite);
  for (const d of [-1, 1]) for (const e of [-1, 1]) { box(g, x + (e < 0 ? -s * 0.24 : s * 0.02), y + d * gap - (d < 0 ? s * 0.32 : 0), s * 0.22, s * 0.32, s * 0.06); g.fill(); g.stroke(); }
}

// ================================================================ all the marks

/** Nothing will come of this mark, as things are now: it is covered, popped, or there is nothing under the foot. */
export function met(board, marks, m) {
  const cell = board[m.i];
  const mine = !!cell && !isStone(cell);
  if (m.off) return true;
  // The cat's bed, a block of his own, a block he moves: one square of it in the way, and nothing comes of the rest.
  if (G.WHOLE.has(m.way)) return marks.some((x) => x.g === m.g && x.way === m.way && (m.way === 'lift' ? !board[x.i] || isStone(board[x.i]) || !!board[x.to] : !!board[x.i]));
  switch (G.PARTS[m.way]) {
    case 'pop': return !mine;
    case 'clear': return !mine;
    case 'tray': return false;
    default: return !!cell;
  }
}

/** What lands on this mark: a square, or the name of something else. */
function whatOf(play, m) {
  if (m.way === 'drip') return play.actor.id === 'bandit' ? 'chip' : 'drop';
  if (m.way === 'take') return { c: -1, k: 'crown', id: m.id };
  if (m.way === 'p2') return { c: -1, k: 'p2' };
  if (m.c != null) return { c: m.c };
  return play.stoneAt(m);
}
/** The picture of it, `s` wide. */
export function artOf(play, m, s) {
  if (m.way === 'gum') return gumArt(play.gum, s);
  const what = whatOf(play, m);
  return typeof what === 'string' ? iconArt(what, s) : square(what, s);
}

/** All that is marked. `ghost`: the block in hand, where it would land. What it would stop has a green line around it already. */
export function drawMarks(play, g, now, ghost) {
  const { cell: s, view: v } = play;
  if (!v.marks) return;
  const held = new Set([...(ghost?.cells || []), ...(ghost?.twin || [])]);
  const full = (i) => !!v.board[i] || held.has(i);
  const whole = new Map(); // a foot, a nap and a whole block are one thing each
  const men = [];
  for (const m of v.marks) {
    const p = since(m, now);
    if (m.off || p <= 0) continue;
    if (AS_ONE[m.way]) { whole.set(m.g, [...(whole.get(m.g) || []), m]); continue; }
    const [x, y] = [X(play, G.colOf(m.i)), Y(play, G.rowOf(m.i))];
    const alpha = Math.min(1, p * 2.5);
    if (G.PARTS[m.way] === 'pop') { if (v.board[m.i] && !ghost?.lines.has(m.i)) STICK[m.way]?.(play, g, m, x, y, now, p, alpha); continue; }
    if (full(m.i)) { rim(g, x, y, s, s, s, true, 0.8 * alpha); continue; }
    if (m.d) { if (!play.landing) men.push(m); continue; } // now they hop in
    const up = above(play, now, m.i, p);
    hang(g, artOf(play, m, s), x, y, s, up, alpha * seen(play));
    if (m.way === 'take') { g.globalAlpha = alpha; drawCrown(g, m.id, x + s / 2, y + s * (0.5 - up), s * (0.78 + 0.26 * up)); } // which one he is after
  }
  // Guards wait where they will come in, those in front last. They can't stand still.
  for (const m of men.sort((a, b) => a.i - b.i)) {
    const p = since(m, now);
    const [dr, dc] = G.STEP[m.d];
    const [x, y] = [X(play, G.colOf(m.i)), Y(play, G.rowOf(m.i))];
    const go = Math.max(0, Math.sin(now / 260 + m.i)) * 0.12;
    rim(g, x, y, s, s, s, false, 0.3 * seen(play));
    g.globalAlpha = Math.min(1, p * 2.5) * seen(play) * 0.88;
    drawGuard(g, x + (0.5 + dc * go) * s, y + (0.93 + dr * go) * s, s, m.d, { up: above(play, now, m.i, p) * 0.5 + go });
  }
  for (const list of whole.values()) AS_ONE[list[0].way](play, g, list, now, { full, ghost, held });
  g.globalAlpha = 1;
}
/** What is drawn in one piece, over all of its squares. */
const AS_ONE = { foot: drawFoot, nap: drawNap, stretch: drawNap, play: drawBlock, p2: drawBlock, lift: drawLift };

/** What is over a square of yours before it happens to it. */
const STICK = {
  gum(play, g, m, x, y, now, p, alpha) {
    const { cell: s } = play;
    const up = above(play, now, m.i, p);
    const w = s * (0.94 + 0.3 * up);
    g.globalAlpha = alpha * (0.66 + 0.24 * play.near);
    g.drawImage(gumArt(play.gum, s), x + (s - w) / 2, y + (s - w) / 2 - up * s, w, w);
  },
  bite(play, g, m, x, y, now, p, alpha) { g.globalAlpha = alpha; teeth(g, x + play.cell / 2, y + play.cell / 2, play.cell * 0.92, Math.max(0, Math.sin(now / 210))); },
};

/** From 0 to 1 and back at the start of every `ms`: something gives a push. */
const shove = (now, ms, long = 0.28) => { const t = (now / ms) % 1; return t < long ? Math.sin((Math.PI * t) / long) : 0; };
const [PUSH, KNOCK] = [1200, 1500];
const HIT = 0.16; // of KNOCK, until the fist is there

/**
 * The squares on the board that he is after can't keep still. For each of them `{ dx, dy, turn, pale }`: how far it is out
 * of its place, in squares, how much it is turned, and how much it looks like the stone it is about to become.
 */
export function nerves(play, now, ghost) {
  const all = new Map();
  const { view: v, near } = play;
  const mine = new Set(ghost ? [...ghost.cells, ...(ghost.twin || [])] : []);
  const mind = (i, more) => { if ((v.board[i] ? !G.walks(v.board[i]) : mine.has(i)) && !ghost?.lines.has(i)) all.set(i, { dx: 0, dy: 0, turn: 0, pale: 0, ...all.get(i), ...more }); };
  const shiver = (i, k = 0.6 + 0.7 * near, more = {}) => mind(i, { dx: Math.sin(now / 33 + i * 1.7) * 0.02 * k, dy: Math.cos(now / 39 + i * 2.3) * 0.014 * k, turn: Math.sin(now / 46 + i * 2.9) * 0.045 * k, ...more });
  for (const m of v.marks || []) {
    if (m.off || now < (m.t0 || 0) || isStone(v.board[m.i])) continue;
    if (m.way === 'grab') shiver(m.i, undefined, { pale: 0.2 + 0.3 * near + 0.24 * Math.sin(now / 260) }); // the color drains out of it, and comes back
    else if (G.PARTS[m.way] === 'pop' || G.PARTS[m.way] === 'clear') shiver(m.i);
  }
  if (!play.landing) for (const m of v.moves || []) if (!m.off) UPSET[m.k]?.(play, m, now, { mind, shiver, ghost });
  return all;
}
/** What the moves of his do to the squares before they come. */
const UPSET = {
  /** The line gets nudged, and its last square is almost over the edge. */
  push({ view: v }, { way, n, by }, now, { mind }) {
    const lane = G.lineOf(way, n).slice();
    if (by < 0) lane.reverse();
    const q = shove(now, PUSH) * 0.1;
    lane.forEach((i, k) => {
      const last = k === lane.length - 1;
      const far = q + (last && v.board[i] ? 0.05 + 0.03 * Math.sin(now / 190) : 0);
      mind(i, { dx: way === 'row' ? far * by : 0, dy: way === 'row' ? 0 : far * by, turn: last ? (0.1 + 0.05 * Math.sin(now / 190)) * by : 0 });
    });
  },
  floor({ map }, m, now, { shiver }) { for (const line of map.cols) shiver(line[0], 1.3); },
  slam({ map }, { side }, now, { mind }) {
    const [dx, dy] = { left: [1, 0], right: [-1, 0], top: [0, 1], bottom: [0, -1] }[side];
    const q = shove(now - HIT * KNOCK, KNOCK, 0.24) * 0.13;
    if (q) for (const i of map.cells) mind(i, { dx: dx * q, dy: dy * q });
  },
  king(play, { cells }, now, { shiver }) { for (const i of cells) shiver(i); },
  /** Those that will fall the furthest go pale: they are the ones that turn to stone. With a block in hand, as it would be then. */
  tumble({ view: v }, m, now, { shiver, ghost }) {
    const board = ghost ? v.board.map((cell, i) => (ghost.lines.has(i) ? null : cell)) : v.board;
    if (ghost) for (const i of [...ghost.cells, ...(ghost.twin || [])]) if (!ghost.lines.has(i)) board[i] ||= { c: 0 };
    for (const i of G.doomed(board, m)) shiver(i, 0.8, { pale: 0.5 + 0.14 * Math.sin(now / 300 + i) });
  },
  rew(play, m, now, { mind }) {
    const tape = new Set(play.fight.moves?.find((x) => x.k === 'rew')?.tape.map((p) => p.b));
    play.fight.board.forEach((cell, i) => { if (cell?.b != null && tape.has(cell.b)) mind(i, { dx: Math.sin(now / 21 + G.rowOf(i) * 5) > 0.72 ? 0.07 : 0 }); }); // like a bad picture on a tape
  },
};

const span = (list) => {
  const [rs, cs] = [list.map((m) => G.rowOf(m.i ?? m)), list.map((m) => G.colOf(m.i ?? m))];
  const [r0, r1, c0, c1] = [Math.min(...rs), Math.max(...rs) + 1, Math.min(...cs), Math.max(...cs) + 1];
  return { r0, c0, h: r1 - r0, w: c1 - c0 };
};

/** Something big comes down here. It hurts only the squares under it, so an empty place is a safe one. */
function drawFoot(play, g, list, now, { ghost, held }) {
  const { cell: s, view: v } = play;
  const p = since(list[0], now);
  const { r0, c0, w, h } = span(list);
  const hurts = list.some(({ i }) => (held.has(i) || (v.board[i] && !isStone(v.board[i]))) && !ghost?.lines.has(i));
  const [x, y, up, alpha] = [X(play, c0), Y(play, r0), above(play, now, list[0].g, p) * 1.8, Math.min(1, p * 2)];
  g.save();
  shadow(g, x, y, w * s, h * s, s, up * 0.8, alpha, 0.9);
  rim(g, x, y, w * s, h * s, s, !hurts, alpha * (hurts ? 0.4 : 0.8));
  g.globalAlpha = alpha * (hurts ? seen(play) : 0.34);
  FOOT[play.actor.id === 'rivet' ? 'ball' : play.actor.id === 'mouse' ? 'jaws' : 'shoe'](g, x + (w * s) / 2, y + (h * s) / 2 - up * s, w * s * (0.88 + 0.2 * up), now);
  g.restore();
}
const FOOT = {
  shoe(g, x, y, w) {
    if (paintProp(g, 'boots', x, y, w * 0.86)) return;
    g.fillStyle = 'rgba(20,24,74,.7)';
    for (const d of [-1, 1]) { g.beginPath(); g.ellipse(x + d * w * 0.2, y + d * w * 0.06, w * 0.15, w * 0.3, 0, 0, TAU); g.fill(); }
  },
  ball(g, x, y, w, now) {
    // It swings over the place.
    const dx = Math.sin(now / 420) * w * 0.14;
    if (paintProp(g, 'ball', x + dx, y - w * 0.1, w * 0.92, 0.5, 0.5, true)) return;
    g.fillStyle = 'rgba(20,24,74,.7)'; g.beginPath(); g.arc(x + dx, y, w * 0.34, 0, TAU); g.fill();
  },
  jaws(g, x, y, w, now) {
    const open = 0.5 + 0.5 * Math.sin(now / 260);
    for (const d of [-1, 1]) {
      const edge = y + d * w * (0.42 - 0.12 * (1 - open));
      g.fillStyle = '#ff8fc8'; g.strokeStyle = INK; g.lineWidth = w * 0.02;
      box(g, x - w * 0.44, edge - (d < 0 ? w * 0.06 : w * 0.02), w * 0.88, w * 0.08, w * 0.04); g.fill(); g.stroke();
      g.fillStyle = '#fff';
      for (let k = 0; k < 5; k++) { const tx = x + (k - 2) * w * 0.17; g.beginPath(); g.moveTo(tx - w * 0.07, edge); g.lineTo(tx, edge - d * w * 0.15); g.lineTo(tx + w * 0.07, edge); g.closePath(); g.fill(); g.stroke(); }
    }
  },
};

/** Where the cat is going to sleep: one block on any of these squares, and he finds another bed. Or where he is going to stretch out, wherever there is room. */
function drawNap(play, g, list, now, { full }) {
  const { cell: s } = play;
  const p = since(list[0], now);
  const [taken, free] = [list.filter((m) => full(m.i)), list.filter((m) => !full(m.i))];
  const alpha = Math.min(1, p * 2);
  const one = G.WHOLE.has(list[0].way);
  const { r0, c0, w, h } = span(list);
  if (!one) for (const { i } of taken) rim(g, X(play, G.colOf(i)), Y(play, G.rowOf(i)), s, s, s, true, 0.8 * alpha);
  else rim(g, X(play, c0), Y(play, r0), w * s, h * s, s, taken.length > 0, alpha * (taken.length ? 0.8 : 0.4));
  if (!free.length || (one && taken.length)) return;
  const up = above(play, now, 0, p);
  if (one) shadow(g, X(play, c0), Y(play, r0), w * s, h * s, s, up * 1.4, alpha, 0.9); else for (const { i } of free) shadow(g, X(play, G.colOf(i)), Y(play, G.rowOf(i)), s, s, s, up, alpha);
  g.save();
  g.globalAlpha = alpha * seen(play);
  g.translate(0, -up * s);
  catIn(play, g, free, now);
  g.restore();
}

/** The way around some squares: one loop of corners [x, y] after another, in squares, the inside always to the right. */
function around(cells) {
  const has = new Set(cells.map(([r, c]) => `${r},${c}`));
  const edges = new Map(); // from each corner, where its edges go
  const edge = (x0, y0, x1, y1) => { const k = `${x0},${y0}`; edges.set(k, [...(edges.get(k) || []), [x1, y1]]); };
  for (const [r, c] of cells) {
    if (!has.has(`${r - 1},${c}`)) edge(c, r, c + 1, r);
    if (!has.has(`${r},${c + 1}`)) edge(c + 1, r, c + 1, r + 1);
    if (!has.has(`${r + 1},${c}`)) edge(c + 1, r + 1, c, r + 1);
    if (!has.has(`${r},${c - 1}`)) edge(c, r + 1, c, r);
  }
  const loops = [];
  while (edges.size) {
    const [key] = edges.keys();
    const start = key.split(',').map(Number);
    const loop = [start];
    let [at, dir] = [start, null];
    do {
      const k = at.join();
      const ways = edges.get(k);
      // Where two squares only touch at a corner, it turns right: around the same square.
      const n = Math.max(0, dir ? ways.findIndex(([x, y]) => x - at[0] === -dir[1] && y - at[1] === dir[0]) : 0);
      const [to] = ways.splice(n, 1);
      if (!ways.length) edges.delete(k);
      dir = [to[0] - at[0], to[1] - at[1]];
      loop.push(to);
      at = to;
    } while (at[0] !== start[0] || at[1] !== start[1]);
    loop.pop();
    // Only the corners where it really turns.
    loops.push(loop.filter(([x, y], i) => { const [[ax, ay], [bx, by]] = [loop[(i + loop.length - 1) % loop.length], loop[(i + 1) % loop.length]]; return (x - ax) * (by - y) !== (y - ay) * (bx - x); }));
  }
  return loops;
}
/** A path along the inside of that way, `q` away from it, with corners of radius `r`, in pixels: a square is `s`. */
function trace(g, loops, s, q, r) {
  g.beginPath();
  for (const loop of loops) {
    const n = loop.length;
    const spots = loop.map(([x, y], i) => {
      const [[ax, ay], [bx, by]] = [loop[(i + n - 1) % n], loop[(i + 1) % n]];
      const [ix, iy, ox, oy] = [Math.sign(x - ax), Math.sign(y - ay), Math.sign(bx - x), Math.sign(by - y)];
      return [x * s + q * (-iy - oy), y * s + q * (ix + ox)]; // into the block, away from both edges
    });
    const half = ([ax, ay], [bx, by]) => [(ax + bx) / 2, (ay + by) / 2];
    g.moveTo(...half(spots[n - 1], spots[0]));
    spots.forEach((p, i) => { const mid = half(p, spots[(i + 1) % n]); g.arcTo(...p, ...mid, r); g.lineTo(...mid); });
    g.closePath();
  }
}
/** Some squares as one thing, cells [r, c] from their top left corner: what is on them, or `line`, the way around them. */
const keyOf = (cells) => cells.map((c) => c.join('.')).join('|');
const sizeOf = (cells, s) => [(Math.max(...cells.map(([, c]) => c)) + 1) * s, (Math.max(...cells.map(([r]) => r)) + 1) * s];
const lookArt = (cells, looks, s) => drawn(`looks|${keyOf(cells)}|${looks.map((x) => [x.k, x.c, x.s, x.hp].join('.')).join('|')}`, ...sizeOf(cells, s), (g) => cells.forEach(([r, c], k) => g.drawImage(square(looks[k], s), c * s, r * s, s, s)));
const lineArt = (cells, s, safe) => drawn(`line|${keyOf(cells)}|${safe ? 1 : 0}`, ...sizeOf(cells, s), (g) => {
  trace(g, around(cells), s, s * (safe ? 0.055 : 0.07), s * 0.17);
  g.lineJoin = 'round';
  if (!safe) { g.globalAlpha = 0.5; g.fillStyle = NIGHT; g.fill(); g.globalAlpha = 0.6; }
  g.strokeStyle = safe ? SAFE : '#fff'; g.lineWidth = s * (safe ? 0.08 : 0.05); g.stroke();
});
/** Squares by their numbers, as [r, c] from their top left corner, and where that is. */
function shapeOf(spots) {
  const { r0, c0 } = span(spots);
  return { r0, c0, cells: spots.map((i) => [G.rowOf(i) - r0, G.colOf(i) - c0]) };
}
/** The line around a whole block, on its place. */
function lineAt(play, g, spots, safe, alpha) {
  const { r0, c0, cells } = shapeOf(spots);
  g.globalAlpha = alpha;
  g.drawImage(lineArt(cells, play.cell, safe), X(play, c0), Y(play, r0));
}

/** A block of somebody else's, that is about to be put here. In one piece, or not at all. */
function drawBlock(play, g, list, now, { full }) {
  const { cell: s } = play;
  const p = since(list[0], now);
  const spots = list.map((m) => m.i);
  const safe = spots.some(full);
  const alpha = Math.min(1, p * 2.5);
  lineAt(play, g, spots, safe, alpha * (safe ? 0.8 : 1));
  if (safe) return;
  const { r0, c0, cells } = shapeOf(spots);
  const art = lookArt(cells, list.map((m) => whatOf(play, m)), s);
  const up = above(play, now, spots[0], p);
  const k = 0.96 + 0.16 * up;
  g.globalAlpha = alpha * seen(play);
  g.drawImage(art, X(play, c0) + (art.width * (1 - k)) / 2, Y(play, r0) + (art.height * (1 - k)) / 2 - up * s, art.width * k, art.height * k);
}

/** A block of yours that is about to be taken somewhere else. It trembles, and a see-through copy of it goes ahead, again and again. */
function drawLift(play, g, list, now, { full, ghost }) {
  const { cell: s, view: { board } } = play;
  const alpha = Math.min(1, since(list[0], now) * 2.5);
  const [from, to] = [list.map((m) => m.i), list.map((m) => m.to)];
  if (from.some((i) => !board[i] || ghost?.lines.has(i)) || to.some(full)) {
    // One square popped, or one square of its new place filled: it stays.
    const there = from.filter((i) => board[i]);
    if (there.length) lineAt(play, g, there, true, 0.8 * alpha);
    return;
  }
  lineAt(play, g, to, false, alpha);
  const t = (now / 1700) % 1;
  const q = clamp((t - 0.1) / 0.5, 0, 1);
  const k = q * q * (3 - 2 * q);
  const [a, b] = [shapeOf(from), shapeOf(to)];
  g.globalAlpha = alpha * 0.72 * clamp(Math.min(t / 0.1, (1 - t) / 0.16), 0, 1);
  g.drawImage(lookArt(a.cells, from.map((i) => play.look(board[i])), s), X(play, a.c0 + (b.c0 - a.c0) * k), Y(play, a.r0 + (b.r0 - a.r0) * k - 0.12 - 0.5 * Math.sin(Math.PI * q)));
}

// ================================================================ the cat

/** Mochi, wherever he lies on the board: curled up, or stretched out over a line. */
export function drawCats(play, g, now) {
  const { view: v } = play;
  const cats = new Map();
  v.board.forEach((cell, i) => { if (cell?.s === 'cat') cats.set(cell.w, [...(cats.get(cell.w) || []), i]); });
  for (const list of cats.values()) {
    const a = play.anims.get(list[0]);
    let dy = 0;
    if (a && now < a.t0 + a.dur && a.kind === 'drop') dy = -Math.abs(Math.sin(((now - a.t0) / a.dur) * Math.PI)) * 0.12 * play.cell;
    if (a && now < a.t0) continue; // not here yet
    g.save();
    g.translate(0, dy);
    catIn(play, g, list, now, true);
    g.restore();
  }
}
function catIn(play, g, list, now, zz = false) {
  const { cell: s } = play;
  const { r0, c0, w, h } = span(list);
  if (w > 1 && h > 1) {
    const [x, foot] = [X(play, c0 + w / 2), Y(play, r0 + h) - s * 0.06];
    const img = prop('nap');
    const tall = Math.min(h * s * 0.94, ((w * s * 0.98) * (img ? img.naturalHeight / img.naturalWidth : 0.7)));
    g.save();
    g.translate(x, foot);
    g.scale(1, 1 + 0.035 * Math.sin(now / 650));
    if (!paintProp(g, 'nap', 0, 0, tall, 0.5, 1)) { g.fillStyle = '#fff6e8'; g.beginPath(); g.ellipse(0, -tall / 2, tall * 0.6, tall * 0.45, 0, 0, TAU); g.fill(); }
    g.restore();
    if (zz) zzz(g, x + tall * 0.35, foot - tall * 0.92, s, now);
    return;
  }
  // Stretched out: head, tail, and as much cat between them as it takes.
  const across = w > 1 || h === 1;
  const spots = list.map((m) => m.i ?? m).sort((a, b) => a - b);
  const runs = [];
  for (const i of spots) { const last = runs[runs.length - 1]; if (last && i - last[last.length - 1] === (across ? 1 : 8)) last.push(i); else runs.push([i]); }
  for (const run of runs) {
    g.save();
    g.translate(X(play, G.colOf(run[0]) + 0.5), Y(play, G.rowOf(run[0]) + 0.5));
    if (!across) g.rotate(Math.PI / 2);
    longCat(g, run.length * s, s, now);
    g.restore();
  }
}
/** A cat `long` pixels long, from the middle of its first square to the right. */
function longCat(g, long, s, now) {
  const img = prop('stretch');
  const left = -s / 2;
  if (!img) { g.fillStyle = '#fff6e8'; g.strokeStyle = INK; g.lineWidth = s * 0.08; box(g, left + s * 0.1, -s * 0.32, long - s * 0.2, s * 0.64, s * 0.3); g.fill(); g.stroke(); return; }
  const [W, H] = [img.naturalWidth, img.naturalHeight];
  const h = Math.min(s * 1.12, (long * H) / W) * (1 + 0.025 * Math.sin(now / 600));
  const wide = (h * W) / H;
  const y = s * 0.5 - h;
  const [a, b] = [0.52, 0.6]; // from here to there he is all middle
  if (wide >= long * 0.96) { g.drawImage(img, left + (long - wide) / 2, y, wide, h); return; }
  g.drawImage(img, 0, 0, W * a, H, left, y, wide * a, h);
  g.drawImage(img, W * a, 0, W * (b - a), H, left + wide * a - 0.5, y, long - wide * (1 - b + a) + 1, h);
  g.drawImage(img, W * b, 0, W * (1 - b), H, left + long - wide * (1 - b), y, wide * (1 - b), h);
}
function zzz(g, x, y, s, now) {
  g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
  for (let k = 0; k < 3; k++) {
    const p = (now / 1500 + k / 3) % 1;
    g.globalAlpha = Math.sin(p * Math.PI);
    g.font = `${s * (0.24 + p * 0.2)}px ${FONT}`;
    const [zx, zy] = [x + p * s * 0.5, y + s * 0.2 - p * s * 0.7];
    g.strokeStyle = INK; g.lineWidth = s * 0.08; g.strokeText('z', zx, zy);
    g.fillStyle = '#fff'; g.fillText('z', zx, zy);
  }
  g.globalAlpha = 1;
}

// ================================================================ who walks on it

/** A royal guard with his feet at (x, y), on squares `s` wide. `d`: which way he walks. `up`: how high off the board he is, in squares. `air`: there is no board under him any more. */
export function drawGuard(g, x, y, s, d, { up = 0, turn = 0, sx = 1, sy = 1, air = false } = {}) {
  const across = d === 'left' || d === 'right';
  const img = prop(across ? 'march' : 'guard') || prop('guard');
  const alpha = g.globalAlpha;
  g.save();
  g.globalAlpha = air ? 0 : alpha * 0.4; g.fillStyle = NIGHT;
  g.beginPath(); g.ellipse(x, y - s * 0.02, s * Math.max(0.12, 0.34 - 0.2 * up), s * Math.max(0.04, 0.11 - 0.06 * up), 0, 0, TAU); g.fill();
  g.globalAlpha = alpha;
  g.translate(x, y - up * s); g.rotate(turn); g.scale(d === 'left' ? -sx : sx, sy);
  // His feet are not in the middle of the pictures: a spear on one side, or the wind behind him.
  if (img) { const h = s * (across ? 1.24 : 1.34); const w = (h * img.naturalWidth) / img.naturalHeight; g.drawImage(img, -w * (across ? 0.57 : 0.44), -h, w, h); } else { g.fillStyle = '#fb3b50'; box(g, -s * 0.28, -s * 0.9, s * 0.56, s * 0.9, s * 0.2); g.fill(); }
  g.restore();
}
/** The King himself, with his feet at (x, y). He is two squares wide, and his crown sticks out. */
export function drawKing(g, x, y, s, { up = 0, turn = 0, sx = 1, sy = 1 } = {}) {
  const img = picture('bosses/king');
  const alpha = g.globalAlpha;
  g.save();
  g.globalAlpha = alpha * Math.max(0.12, 0.5 - 0.3 * up); g.fillStyle = NIGHT;
  g.beginPath(); g.ellipse(x, y - s * 0.12, s * Math.max(0.3, 1.02 - 0.42 * up), s * Math.max(0.1, 0.3 - 0.12 * up), 0, 0, TAU); g.fill();
  g.globalAlpha = alpha;
  g.translate(x, y - up * s); g.rotate(turn); g.scale(sx, sy);
  if (img) { const h = s * 2.42; const w = (h * img.naturalWidth) / img.naturalHeight; g.drawImage(img, -w / 2, -h, w, h); } else { g.fillStyle = '#ffc41c'; box(g, -s * 0.9, -s * 1.9, s * 1.8, s * 1.9, s * 0.4); g.fill(); }
  g.restore();
}
/** Everyone who is on his way over the board, those in front over those behind them. Whom the block in hand would strike is scared stiff. */
export function drawMen(play, g, now, ghost) {
  const { view: v, cell: s } = play;
  const row = (m) => G.rowOf(m.i) + (m.big ? 1 : 0);
  for (const m of G.menOf(v.board).sort((a, b) => row(a) - row(b))) {
    const a = play.pose(`m${m.i}`, now);
    if (!a) continue;
    const scared = ghost?.men?.includes(m.i);
    const sway = a.still ? 0 : Math.sin(now / 230 + m.i * 1.3);
    const as = { up: a.up + (m.big ? 0 : 0.02 * (1 + sway)), turn: a.spin + (scared ? Math.sin(now / 27) * 0.09 : sway * 0.03), sx: a.sx * (1 - 0.012 * sway), sy: a.sy * (1 + 0.02 * sway) };
    g.globalAlpha = a.fade;
    (m.big ? drawKing : drawGuard)(g, X(play, G.colOf(m.i) + (m.big ? 1 : 0.5) + a.dx), Y(play, row(m) + 0.93 + a.dy), s, ...(m.big ? [as] : [m.d, as]));
  }
  g.globalAlpha = 1;
}

// ================================================================ what is about to happen to the board

/** How the board stands: [turned, wide, high]. It leans to the side it will tumble to, or gets narrow before it turns over. */
const LEAN = {
  tumble: ({ side }) => [side === 'right' ? 0.041 : -0.041, 0.975, 0.975],
  spin: () => [0.052, 0.97, 0.97],
  flip: (m, now) => [0, 0.955 + 0.02 * Math.sin(now / 420), 1],
};
const leaning = (play) => play.view.moves?.find((m) => !m.off && LEAN[m.k]);
export function leanOf(play, now) { const m = leaning(play); return m ? LEAN[m.k](m, now) : [0, 1, 1]; }

const frac = (x) => x - Math.floor(x);
/** Lamps that run after each other: `at` is where a lamp is along their way. The first of them is the brightest. */
const run = (at, now) => clamp(1 - (1 - frac(at - now / 900)) * 1.9, 0, 1);
/**
 * What the lamps around the board show, when he needs them: they run the way it will turn, or they light up beside the
 * lines that can pop. It gives a function of a lamp, `(x, y, upright)`, that says how bright it is and in which color.
 * `upright`: it is on the left or the right side of the board.
 */
export function lampsOf(play, now) {
  const { view: v, map, cell: s } = play;
  const m = leaning(play);
  const [mx, my] = [X(play, map.w / 2), Y(play, map.h / 2)];
  if (v.knock) return (x, y) => ({ k: run((6 * Math.atan2(y - my, x - mx)) / TAU, now * 1.7), hue: 'gold' }); // he is out: everything counts double
  if (m) {
    const dir = m.side === 'left' ? -1 : 1;
    if (m.k === 'flip' && map.flips === 'flip') return (x) => ({ k: run(-Math.abs(x - mx) / (map.w * s * 0.5), now), hue: 'gold' });
    if (m.k === 'tumble' && !map.ways.quarter) return (x) => ({ k: run((dir * x * 2) / (map.w * s), now), hue: 'gold' });
    return (x, y) => ({ k: run((dir * 4 * Math.atan2(y - my, x - mx)) / TAU, now), hue: 'gold' });
  }
  if (play.actor.id === 'judge' && v.frozen.rows.length + v.frozen.cols.length) {
    const rows = v.frozen.cols.length > 0;
    const next = v.marks && !play.landing && v.moves?.some((x) => x.k === 'light' && !x.off); // the other two sides are getting ready
    return (x, y, upright) => (upright === rows ? { k: 0.78 + 0.22 * Math.sin(now / 240), hue: 'blue' } : { k: next && Math.sin(now / 170) > 0.2 ? 0.5 : 0, hue: 'blue' });
  }
  return null;
}

export function drawMoves(play, g, now) {
  const { marks, moves } = play.view;
  if (!marks || !moves?.length) return;
  for (const m of moves) if (!m.off) { g.save(); PLAN[m.k]?.(play, g, now, m); g.restore(); }
}
const PLAN = {
  /** Something waits at the end of a line, and nudges it. */
  push(play, g, now, { way, n, by }) {
    const { cell: s } = play;
    const lane = G.lineOf(way, n);
    const first = by < 0 ? lane[lane.length - 1] : lane[0];
    const a = way === 'row' ? (by > 0 ? 0 : Math.PI) : by > 0 ? Math.PI / 2 : -Math.PI / 2;
    const k = -0.66 + 0.16 * shove(now, PUSH) + 0.02 * Math.sin(now / 60);
    pusher(play, g, X(play, G.colOf(first) + 0.5 + Math.cos(a) * k), Y(play, G.rowOf(first) + 0.5 + Math.sin(a) * k), s, a);
  },
  /** A new floor can be seen already, down where it will come up. */
  floor(play, g, now, { gaps }) {
    const { cell: s, map, near } = play;
    const peek = s * (0.14 + 0.14 * near + 0.05 * Math.sin(now / 300));
    const art = square({ c: -1, s: 'floor' }, s);
    map.cols.forEach((line, c) => {
      if (gaps.includes(c)) return;
      const [top, foot] = G.endsOf('col', line);
      g.save();
      g.beginPath(); g.rect(X(play, c), Y(play, top), s, s * (foot - top)); g.clip();
      g.drawImage(art, X(play, c), Y(play, foot) - peek, s, s);
      g.restore();
    });
  },
  /** A hand is about to leave its print here. What is under it is hard to see then. */
  print(play, g, now, { r, c }) { drawPrint(play, g, r, c, 0.26 + 0.14 * play.near + 0.1 * Math.sin(now / 230)); },
  /** A fist knocks on one side, and everything on the board jumps a little the other way. */
  slam(play, g, now, { side }) {
    const { cell: s, map } = play;
    const [dx, dy] = { left: [1, 0], right: [-1, 0], top: [0, 1], bottom: [0, -1] }[side];
    // It comes in, knocks, and goes off again: half of the time nothing is in front of the squares there.
    const t = (now / KNOCK) % 1;
    const far = t < HIT ? 1 - (t / HIT) ** 2 : t < 0.36 ? 0.1 * Math.sin(((t - HIT) / 0.2) * Math.PI) : t < 0.56 ? ((t - 0.36) / 0.2) ** 2 : 1;
    if (far >= 1) return;
    g.translate(X(play, map.w / 2), Y(play, map.h / 2)); g.rotate(Math.atan2(dy, dx)); // from here on that side is the left one
    g.translate(((dx ? map.w : map.h) / -2) * s - s * (0.12 + far * 1.6), 0); g.rotate(Math.PI / 2);
    paintPose(g, t > 0.12 && t < 0.4 ? 32 : 31, 0, s * 0.62, (s / 40) * UNIT * 0.92);
  },
  /** The lines that can't pop next. */
  light(play, g, now, next) { NEXT[play.actor.id]?.(play, g, now, lanes(play, next)); },
  /** The King is coming down himself: his shadow is there before him. */
  king(play, g, now, { cells }) {
    const { cell: s, near } = play;
    const { r0, c0 } = span(cells);
    rim(g, X(play, c0), Y(play, r0), s * 2, s * 2, s, false, 0.4);
    g.globalAlpha = 0.42 + 0.3 * near;
    drawKing(g, X(play, c0 + 1), Y(play, r0 + 1.93), s, { up: 1.5 - 0.95 * near + 0.05 * Math.sin(now / 300) });
  },
  /** His tape runs, and every square that was placed in this tray goes back, unless something pops. A red light in the corner of the picture, and three letters. */
  rew(play, g, now) {
    const { dpr } = play;
    const px = Math.max(1, Math.round(1.5 * dpr));
    const [wide, high] = [textWidth('REC') * px + 9 * px, 11 * px];
    const [x, y] = [play.pad * 0.7, Math.max(0, play.pad / 2 - high / 2)];
    g.fillStyle = INK; box(g, x, y, wide + px * 3, high, high / 2); g.fill();
    g.fillStyle = Math.floor(now / 450) % 2 ? '#6d1f30' : '#ff3b55';
    g.beginPath(); g.arc(x + high * 0.55, y + high / 2, px * 2.6, 0, TAU); g.fill();
    pixelText(g, 'REC', x + high * 0.55 + 5 * px, y + high / 2 + px, px, { align: 'left', color: '#ffffff' });
  },
};
/** Whoever pushes: a car, or a paw. (x, y) is its middle, and it looks along `a`. */
export function pusher(play, g, x, y, s, a) {
  g.save();
  g.translate(x, y); g.rotate(a);
  if (Math.cos(a) < -0.01) g.scale(1, -1); // driving left: still right side up
  if (play.actor.id === 'mochi') { if (!paintProp(g, 'swipe', 0, 0, s * 1.15, 0.55, 0.5, true)) paintProp(g, 'paw', 0, 0, s); } else if (!paintProp(g, 'car', 0, 0, s * 0.86, 0.6, 0.55)) {
    g.fillStyle = PAINT[0].base; box(g, -s * 0.5, -s * 0.25, s, s * 0.5, s * 0.16); g.fill(); g.strokeStyle = INK; g.lineWidth = s * 0.06; g.stroke();
  }
  g.restore();
}

// ================================================================ lines that can't pop

/** The parts of a line, as a box each: one, or two where it jumps over a hole. `many`: together with the lines after it. */
const boxesOf = (play, way, n, many = 1) => G.spansOf(way, G.lineOf(way, n)).map(([a, b]) => (way === 'row'
  ? { x: X(play, a), y: Y(play, n), w: play.cell * (b - a), h: play.cell * many }
  : { x: X(play, n), y: Y(play, a), w: play.cell * many, h: play.cell * (b - a) }));
const fillLine = (play, g, way, n) => { for (const { x, y, w, h } of boxesOf(play, way, n)) g.fillRect(x, y, w, h); };

/** The lines of `frozen` as boxes. Neighbors that begin and end alike share one. `ends`: is this where the line begins, and where it ends? */
function lanes(play, { rows, cols }) {
  const boxes = [];
  for (const [way, list] of [['row', rows], ['col', cols]]) {
    const parts = (n) => String(G.spansOf(way, G.lineOf(way, n)));
    const joined = [];
    for (const n of [...list].sort((a, b) => a - b)) {
      const last = joined[joined.length - 1];
      if (last && play.actor.id !== 'frame' && n === last[0] + last[1] && parts(n) === parts(last[0])) last[1]++; else joined.push([n, 1]);
    }
    for (const [n, many] of joined) boxesOf(play, way, n, many).forEach((b, k, all) => boxes.push({ way, n, many, ...b, ends: [!k, k === all.length - 1] }));
  }
  return boxes;
}
const isFull = (board, way, n) => G.lineOf(way, n).every((i) => board[i] && !isStone(board[i]));

export function drawFrozen(play, g, now) {
  const { frozen, board } = play.view;
  if (!frozen || !(frozen.rows.length + frozen.cols.length)) return;
  g.save();
  // A full line that has to wait glows: it goes as soon as it may.
  const glow = 0.5 + 0.5 * Math.sin(now / 150);
  for (const [way, list] of [['row', frozen.rows], ['col', frozen.cols]]) for (const n of list) {
    if (!isFull(board, way, n)) continue;
    g.fillStyle = `rgba(255,255,255,${0.14 + 0.24 * glow})`;
    fillLine(play, g, way, n);
  }
  if (play.actor.id !== 'judge') (HELD[play.actor.id] || HELD.frame)(g, play.cell, now, lanes(play, frozen)); // his are told by the lamps
  g.restore();
}
const gilded = (g, s, { x, y, w, h }, wide, color) => { g.strokeStyle = color; g.lineWidth = s * wide; box(g, x + s * 0.09, y + s * 0.09, w - s * 0.18, h - s * 0.18, s * 0.16); g.stroke(); };
const HELD = {
  /** A slim picture frame of gold, around the sides that can't pop. */
  frame(g, s, now, all) {
    for (const { x, y, w, h } of all) { g.fillStyle = 'rgba(255,196,28,.1)'; g.fillRect(x, y, w, h); }
    for (const [wide, color] of [[0.17, INK], [0.1, '#ffc41c'], [0.03, '#fff6c0']]) for (const lane of all) gilded(g, s, lane, wide, color);
  },
  /** It is dark on that line, and there is a red light at each end. */
  stoplight(g, s, now, all) {
    g.fillStyle = 'rgba(6, 6, 34, .42)';
    for (const { x, y, w, h } of all) g.fillRect(x, y, w, h);
    ends(all, s, (x, y) => redLight(g, x, y, s, now));
  },
};
/** The same before it is there. */
const NEXT = {
  frame(play, g, now, all) { g.globalAlpha = 0.34 + 0.2 * Math.sin(now / 260); for (const lane of all) gilded(g, play.cell, lane, 0.08, '#ffd23a'); },
  stoplight(play, g, now, all) { if (Math.sin(now / 170) > -0.2) ends(all, play.cell, (x, y) => redLight(g, x, y, play.cell, now, ['255,176,40', '#ffb52e'])); },
};
/** Where a line begins and ends, right at the edge of the board. */
function ends(all, s, draw) {
  for (const { way, x, y, w, h, many, ends: open } of all) for (const end of [0, 1]) if (open[end]) for (let k = 0; k < many; k++) {
    const out = (end ? 1 : -1) * s * 0.1;
    if (way === 'row') draw(x + w * end + out, y + s * (k + 0.5)); else draw(x + s * (k + 0.5), y + h * end + out);
  }
}
function redLight(g, x, y, s, now, [glowing, glass] = ['255,60,80', '#ff2f4a']) {
  const glow = 0.7 + 0.3 * Math.sin(now / 260);
  const f = g.createRadialGradient(x, y, 0, x, y, s * 0.6);
  f.addColorStop(0, `rgba(${glowing},${0.8 * glow})`); f.addColorStop(1, `rgba(${glowing},0)`);
  g.fillStyle = f; g.beginPath(); g.arc(x, y, s * 0.6, 0, TAU); g.fill();
  g.fillStyle = INK; g.beginPath(); g.arc(x, y, s * 0.23, 0, TAU); g.fill();
  g.fillStyle = glass; g.beginPath(); g.arc(x, y, s * 0.17, 0, TAU); g.fill();
  g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(x - s * 0.05, y - s * 0.06, s * 0.05, 0, TAU); g.fill();
}

// ================================================================ the tray

/** A hidden block: a card with a question mark, that wobbles now and then. The middle of the slot is at (0, 0). */
export function drawHidden(g, now, i, slot, height) {
  const s = Math.min(slot * 0.74, height * 0.8);
  const wob = Math.max(0, Math.sin(now / 420 + i * 2)) ** 6;
  g.rotate(Math.sin(now / 60) * 0.06 * wob);
  g.drawImage(drawn('hidden', s * 1.1, s * 1.1, (c, w) => {
    const [o, q] = [w * 0.05, w * 0.9];
    c.fillStyle = INK; box(c, o, o + q * 0.05, q, q * 0.97, q * 0.2); c.fill();
    const f = c.createLinearGradient(0, o, 0, o + q);
    f.addColorStop(0, '#c98bff'); f.addColorStop(1, '#7c35e8');
    c.fillStyle = f; box(c, o + q * 0.05, o + q * 0.05, q * 0.9, q * 0.86, q * 0.16); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.4)'; c.lineWidth = q * 0.025; c.setLineDash([q * 0.08, q * 0.06]); box(c, o + q * 0.12, o + q * 0.12, q * 0.76, q * 0.72, q * 0.11); c.stroke(); c.setLineDash([]);
    c.font = `${q * 0.58}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    c.strokeStyle = INK; c.lineWidth = q * 0.13; c.strokeText('?', w / 2, w * 0.5); c.fillStyle = '#ffe14a'; c.fillText('?', w / 2, w * 0.5);
  }), -s * 0.55, -s * 0.55);
}

/** What holds a block back: chains and a lock, or a ribbon and a heart. */
export function drawTied(play, g, now, slot, height) {
  const [w, h] = [slot * 0.9, height * 0.8];
  if (play.actor.id === 'sweetheart') {
    const r = Math.min(w, h) * 0.24 * (1 + 0.09 * Math.max(0, Math.sin(now / 170)));
    g.lineCap = 'round';
    for (const [wide, color] of [[0.42, INK], [0.27, '#ff4fa3'], [0.07, '#ffb6dc']]) {
      g.strokeStyle = color; g.lineWidth = r * wide * 1.6;
      g.beginPath(); g.moveTo(-w * 0.46, -h * 0.34); g.quadraticCurveTo(0, h * 0.1, w * 0.46, h * 0.34); g.moveTo(w * 0.46, -h * 0.34); g.quadraticCurveTo(0, h * 0.1, -w * 0.46, h * 0.34); g.stroke();
    }
    if (!paintProp(g, 'heart', 0, 0, r * 2.2)) { heart(g, 0, 0, r); g.fillStyle = '#ff4fa3'; g.strokeStyle = INK; g.lineWidth = r * 0.24; g.stroke(); g.fill(); }
    return;
  }
  const s = Math.min(w, h) * 0.2;
  const chain = (x0, y0, x1, y1) => {
    const n = Math.max(3, Math.round(Math.hypot(x1 - x0, y1 - y0) / (s * 0.62)));
    const a = Math.atan2(y1 - y0, x1 - x0);
    for (let k = 0; k <= n; k++) {
      g.save();
      g.translate(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n); g.rotate(a);
      const flat = k % 2;
      for (const [wide, color] of [[0.34, INK], [0.17, flat ? '#aeb8d2' : '#e4eaf7']]) { g.strokeStyle = color; g.lineWidth = s * wide; box(g, -s * 0.44, flat ? -s * 0.06 : -s * 0.24, s * 0.88, flat ? s * 0.12 : s * 0.48, s * 0.22); g.stroke(); }
      g.restore();
    }
  };
  chain(-w * 0.48, -h * 0.36, w * 0.48, h * 0.36);
  chain(w * 0.48, -h * 0.36, -w * 0.48, h * 0.36);
  padlock(g, 0, 0, s * 2, Math.sin(now / 300) * 0.06);
}
export function padlock(g, x, y, s, tilt = 0) {
  g.save();
  g.translate(x, y); g.rotate(tilt);
  g.lineJoin = 'round';
  for (const [wide, color] of [[0.3, INK], [0.15, '#dfe6f7']]) { g.strokeStyle = color; g.lineWidth = s * wide; g.beginPath(); g.arc(0, -s * 0.12, s * 0.26, Math.PI, TAU); g.lineTo(s * 0.26, s * 0.05); g.moveTo(-s * 0.26, -s * 0.12); g.lineTo(-s * 0.26, s * 0.05); g.stroke(); }
  g.fillStyle = INK; box(g, -s * 0.47, -s * 0.12, s * 0.94, s * 0.74, s * 0.17); g.fill();
  g.fillStyle = '#ffc41c'; box(g, -s * 0.39, -s * 0.04, s * 0.78, s * 0.58, s * 0.12); g.fill();
  g.fillStyle = '#ffe887'; box(g, -s * 0.33, 0, s * 0.66, s * 0.13, s * 0.06); g.fill();
  g.fillStyle = INK; g.beginPath(); g.arc(0, s * 0.2, s * 0.1, 0, TAU); g.fill(); g.fillRect(-s * 0.045, s * 0.2, s * 0.09, s * 0.2);
  g.restore();
}

/** The block a boss wants trembles, and his face looks round its corner. */
export function drawWanted(play, g, now, slot, height) {
  const r = Math.min(slot, height) * 0.2;
  const [x, y] = [-slot * 0.47 + r, -height * 0.48 + r + Math.sin(now / 190) * r * 0.1];
  const face = play.actor.id === G.LAST ? null : picture(`bosses/${play.actor.id}`); // nobody has seen his
  g.globalAlpha = 1;
  g.fillStyle = INK; g.beginPath(); g.arc(x, y, r * 1.08, 0, TAU); g.fill();
  g.fillStyle = '#ffe14a'; g.beginPath(); g.arc(x, y, r * 0.92, 0, TAU); g.fill();
  g.translate(x, y); g.rotate(Math.sin(now / 240) * 0.1);
  if (face) g.drawImage(face, -r * 0.88, -r * 0.88, r * 1.76, r * 1.76); else { g.font = `${r * 1.5}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = INK; g.fillText('?', 0, r * 0.08); }
}
