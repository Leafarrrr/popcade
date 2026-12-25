// What a boss has in store, as the player sees it: where things will land, what is about to happen to the whole board,
// which lines can't pop, the cat that sleeps on it, and the blocks of the tray he has a hand on.
//
// One language for all of them. A red frame on a free square: something lands there, so cover it. Red corners on a
// square of yours: something happens to it, so pop it. Green: that one is taken care of.
//
// This file only draws. What happens when it all comes down is in foes.js and tricks.js.
import * as G from './rules.js';
import { FONT, INK, PAINT, cabinetPath, drawn, heart, paintGum, paintProp, picture, prop, square } from './art.js';
import { drawPrint } from './demo.js';
import { clamp, spring } from './fx.js';
import { UNIT, paintPose } from './hand.js';
import { pixelText, textWidth } from './letters.js';

const TAU = Math.PI * 2;
const RED = '#ff3b55';
const GREEN = '#43e06a';
const X = (play, c) => play.pad + c * play.cell;
const Y = (play, r) => play.pad + r * play.cell;
const box = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
const isStone = (cell) => cell?.k === 'stone';

/** The pictures a fight will need, so they are here before it does. */
const NEEDS = {
  king: ['guard', 'march', 'chute'], rivet: ['hook', 'ball', 'boots'], mouse: ['mouse'], sweetheart: ['heart', 'valentine'],
  stoplight: ['light', 'car', 'cone'], twins: ['splatred', 'splatblue'], mochi: ['nap', 'stretch', 'paw', 'swipe'], bandit: ['reel', 'boots', 'car'],
  giant: ['boots'],
};
export function fetchFor(id) {
  for (const p of NEEDS[id] || []) prop(p);
  if (G.FIGHTS[id]?.boss && id !== G.LAST) { picture(`bosses/${id}`); if (G.FIGHTS[id].last) picture(`bosses/${id}dazed`); }
}

// ================================================================ one mark

/** How much bigger than its square a mark is: its glow reaches past it. */
export const MARK = 1.44;

/** What lands when it is no stone. Each is drawn in the middle of a square `s` wide. */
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
  paw(g, s) {
    if (paintProp(g, 'paw', s / 2, s / 2, s * 0.66)) return;
    g.fillStyle = '#fff6e8';
    g.beginPath(); g.ellipse(s * 0.5, s * 0.6, s * 0.19, s * 0.15, 0, 0, TAU); g.fill();
    for (const [x, y] of [[0.28, 0.4], [0.43, 0.29], [0.58, 0.29], [0.73, 0.4]]) { g.beginPath(); g.arc(s * x, s * y, s * 0.075, 0, TAU); g.fill(); }
  },
};
const check = (g, x, y, s) => {
  g.lineJoin = g.lineCap = 'round';
  for (const [wide, stroke] of [[0.2, INK], [0.1, '#fff']]) {
    g.lineWidth = s * wide; g.strokeStyle = stroke;
    g.beginPath(); g.moveTo(x - s * 0.18, y); g.lineTo(x - s * 0.05, y + s * 0.14); g.lineTo(x + s * 0.2, y - s * 0.15); g.stroke();
  }
};
const bang = (g, x, y, s) => {
  g.lineCap = 'round';
  for (const [wide, stroke] of [[0.22, INK], [0.11, '#fff']]) {
    g.lineWidth = s * wide; g.strokeStyle = stroke;
    g.beginPath(); g.moveTo(x, y - s * 0.17); g.lineTo(x, y + s * 0.03); g.moveTo(x, y + s * 0.18); g.lineTo(x, y + s * 0.182); g.stroke();
  }
};
/** A glowing frame, red or green, around a square or something bigger. */
function frame(g, x, y, w, h, s, safe) {
  const [color, q] = [safe ? GREEN : RED, s * 0.075];
  const line = (wide, stroke) => { g.lineWidth = wide; g.strokeStyle = stroke; box(g, x + q, y + q, w - q * 2, h - q * 2, s * 0.19); g.stroke(); };
  g.shadowColor = color; g.shadowBlur = s * 0.24;
  line(s * 0.085, color); line(s * 0.085, color);
  g.shadowBlur = 0; g.shadowColor = 'transparent';
  line(s * 0.028, safe ? '#d4ffdf' : '#ffd0d6');
}

/**
 * Where something lands: `what` it is (a square, or the name of an icon), see-through, in a red frame. Or a green one
 * with a check: blocked.
 */
export function markArt(what, blocked, s) {
  const icon = typeof what === 'string' ? what : '';
  const key = `mark|${icon ? icon + (icon === 'paw' && prop('paw') ? 1 : 0) : [what.k, what.c, what.s, what.hp].join('.')}|${blocked ? 1 : 0}`;
  return drawn(key, s * MARK, s * MARK, (g, size) => {
    const off = (size - s) / 2;
    if (!blocked && !icon) {
      g.globalAlpha = what.c >= 0 || what.s === 'gold' || what.s === 'bill' || what.k === 'crown' ? 0.66 : 0.46;
      g.drawImage(square(what, s), off, off, s, s);
      g.globalAlpha = 1;
    }
    frame(g, off, off, s, s, s, blocked);
    if (blocked) check(g, size / 2, size / 2, s);
    else if (icon) { g.save(); g.translate(off, off); ICON[icon](g, s); g.restore(); } else if (what.k !== 'crown') bang(g, size / 2, size / 2, s);
  });
}

/** Red corners around one of your squares, or green ones with a check: it goes in time. */
const cornerArt = (s, safe) => drawn(`corners|${safe ? 1 : 0}`, s * MARK, s * MARK, (g, size) => {
  const off = (size - s) / 2;
  const [a, b, q] = [off + s * 0.03, off + s * 0.97, s * 0.27];
  g.lineCap = g.lineJoin = 'round';
  const path = () => {
    g.beginPath();
    for (const [x, y, dx, dy] of [[a, a, 1, 1], [b, a, -1, 1], [a, b, 1, -1], [b, b, -1, -1]]) { g.moveTo(x, y + dy * q); g.lineTo(x, y); g.lineTo(x + dx * q, y); }
    g.stroke();
  };
  g.shadowColor = safe ? GREEN : RED; g.shadowBlur = s * 0.2;
  g.strokeStyle = '#ffffff'; g.lineWidth = s * 0.17; path();
  g.shadowBlur = 0;
  g.strokeStyle = safe ? '#1fbf4d' : '#f0213f'; g.lineWidth = s * 0.095; path();
  if (safe) check(g, size / 2, size / 2, s);
});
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

/** What lands on this mark, for its picture. */
export function whatOf(play, m) {
  if (m.way === 'drip') return play.actor.id === 'bandit' ? 'chip' : 'drop';
  if (m.way === 'take') return { c: -1, k: 'crown', id: m.id };
  if (m.way === 'p2') return { c: -1, k: 'p2' };
  if (m.way === 'stretch' || m.way === 'nap') return 'paw';
  if (m.c != null) return { c: m.c };
  return play.stoneAt(m);
}

/**
 * All that is marked. `ghost`: the block in hand, where it would land. A mark it would cover, or pop, turns green while
 * it is held there.
 */
export function drawMarks(play, g, now, ghost) {
  const { cell: s, view: v } = play;
  if (!v.marks) return;
  const beat = 0.5 + 0.5 * Math.sin(now / 170);
  const held = new Set(ghost?.cells);
  const full = (i) => !!v.board[i] || held.has(i);
  const whole = new Map(); // a foot, a nap and a whole block are one thing each
  for (const m of v.marks) {
    if (m.off) continue;
    if (AS_ONE[m.way]) { whole.set(m.g, [...(whole.get(m.g) || []), m]); continue; }
    const p = clamp((now - (m.t0 || 0)) / 420, 0, 1);
    if (p <= 0) continue;
    const [x, y] = [X(play, G.colOf(m.i) + 0.5), Y(play, G.rowOf(m.i) + 0.5)];
    const pops = G.PARTS[m.way] === 'pop';
    const safe = pops ? !!ghost?.lines.has(m.i) : full(m.i);
    // It comes down on its square from up close, and bounces once.
    const k = p < 1 ? 1 + 1.7 * (1 - spring(p)) : 1 + (safe ? 0 : 0.045 * beat);
    const w = s * MARK * k;
    const alpha = Math.min(1, p * 2.5);
    if (pops && !safe) STICK[m.way]?.(play, g, m, x, y, s * k, beat, alpha, now);
    g.globalAlpha = alpha * (safe || pops ? 1 : 0.8 + 0.2 * beat);
    g.drawImage(pops ? cornerArt(s, safe) : markArt(whatOf(play, m), safe, s), x - w / 2, y - w / 2, w, w);
    if (m.way === 'take' && !safe) drawCrown(g, m.id, x, y, s * k * 0.86); // which one he is after
    g.globalAlpha = 1;
  }
  for (const list of whole.values()) AS_ONE[list[0].way](play, g, list, now, beat, { full, ghost, held });
  g.globalAlpha = 1;
}
/** What is drawn in one piece, over all of its squares. */
const AS_ONE = { foot: drawFoot, nap: drawNap, play: drawBlock, p2: drawBlock, lift: drawLift };

/** What is about to happen to a square of yours. */
const STICK = {
  gum(play, g, m, x, y, s, beat, alpha) {
    // It hangs over the square, and comes a little closer with every beat.
    const w = s * (1.02 - 0.12 * beat);
    g.globalAlpha = alpha * (0.6 + 0.28 * beat);
    g.drawImage(gumArt(play.gum, play.cell), x - w / 2, y - w / 2 - s * 0.1 * (1 - beat), w, w);
  },
  grab(play, g, m, x, y, s, beat, alpha) {
    // The color drains out of it, and comes back.
    g.globalAlpha = alpha * (0.2 + 0.62 * beat);
    g.drawImage(square(play.stoneAt({}), play.cell), x - s / 2, y - s / 2, s, s);
  },
  bite(play, g, m, x, y, s, beat, alpha, now) {
    g.globalAlpha = alpha;
    teeth(g, x, y, s * 0.92, Math.max(0, Math.sin(now / 210)));
  },
};

const span = (list) => {
  const [rs, cs] = [list.map((m) => G.rowOf(m.i ?? m)), list.map((m) => G.colOf(m.i ?? m))];
  const [r0, r1, c0, c1] = [Math.min(...rs), Math.max(...rs) + 1, Math.min(...cs), Math.max(...cs) + 1];
  return { r0, c0, h: r1 - r0, w: c1 - c0 };
};

/** Something big comes down here. It hurts only the squares under it, so an empty place is a safe one. */
function drawFoot(play, g, list, now, beat, { ghost, held }) {
  const { cell: s, view: v } = play;
  const p = clamp((now - (list[0].t0 || 0)) / 420, 0, 1);
  if (p <= 0) return;
  const { r0, c0, w, h } = span(list);
  const under = list.filter(({ i }) => (held.has(i) || (v.board[i] && !isStone(v.board[i]))) && !ghost?.lines.has(i));
  const safe = !under.length;
  const [x, y] = [X(play, c0), Y(play, r0)];
  g.save();
  g.globalAlpha = Math.min(1, p * 2);
  g.fillStyle = safe ? 'rgba(67,224,106,.13)' : `rgba(255,40,70,${0.14 + 0.1 * beat})`;
  box(g, x + s * 0.06, y + s * 0.06, w * s - s * 0.12, h * s - s * 0.12, s * 0.24); g.fill();
  const [mx, my] = [x + (w * s) / 2, y + (h * s) / 2];
  const near = (p < 1 ? 1 + 0.8 * (1 - spring(p)) : 1) * (0.94 + 0.06 * beat);
  g.globalAlpha *= safe ? 0.42 : 0.66;
  FOOT[play.actor.id === 'rivet' ? 'ball' : play.actor.id === 'mouse' ? 'jaws' : 'shoe'](g, mx, my, w * s * near, beat, now);
  g.globalAlpha = Math.min(1, p * 2);
  frame(g, x, y, w * s, h * s, s, safe);
  if (safe) check(g, mx, my, s * 1.3);
  const art = cornerArt(s, false);
  const q = s * MARK;
  for (const { i } of under) g.drawImage(art, X(play, G.colOf(i) + 0.5) - q / 2, Y(play, G.rowOf(i) + 0.5) - q / 2, q, q);
  g.restore();
}
const FOOT = {
  shoe(g, x, y, w) {
    if (paintProp(g, 'boots', x, y, w * 0.86)) return;
    g.fillStyle = 'rgba(20,24,74,.7)';
    for (const d of [-1, 1]) { g.beginPath(); g.ellipse(x + d * w * 0.2, y + d * w * 0.06, w * 0.15, w * 0.3, 0, 0, TAU); g.fill(); }
  },
  ball(g, x, y, w, beat, now) {
    // Its shadow swings over the place.
    const dx = Math.sin(now / 420) * w * 0.14;
    if (paintProp(g, 'ball', x + dx, y - w * 0.1, w * 0.92, 0.5, 0.5, true)) return;
    g.fillStyle = 'rgba(20,24,74,.7)'; g.beginPath(); g.arc(x + dx, y, w * 0.34, 0, TAU); g.fill();
  },
  jaws(g, x, y, w, beat, now) {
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

/** Where the cat is going to sleep. One block on any of these squares, and he finds another bed. */
function drawNap(play, g, list, now, beat, { full }) {
  const { cell: s } = play;
  const p = clamp((now - (list[0].t0 || 0)) / 420, 0, 1);
  if (p <= 0) return;
  const { r0, c0, w, h } = span(list);
  const safe = list.some((m) => full(m.i));
  const [x, y] = [X(play, c0), Y(play, r0)];
  const [mx, my] = [x + (w * s) / 2, y + (h * s) / 2];
  g.save();
  g.globalAlpha = Math.min(1, p * 2);
  g.fillStyle = safe ? 'rgba(67,224,106,.13)' : `rgba(255,40,70,${0.12 + 0.08 * beat})`;
  box(g, x + s * 0.06, y + s * 0.06, w * s - s * 0.12, h * s - s * 0.12, s * 0.24); g.fill();
  if (!safe) { g.globalAlpha *= 0.62 + 0.1 * beat; catIn(play, g, list, now); g.globalAlpha = Math.min(1, p * 2); }
  frame(g, x, y, w * s, h * s, s, safe);
  if (safe) check(g, mx, my, s * 1.3); else bang(g, mx, my, s * 1.2);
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
/** Some squares as one thing: what is on them, see-through, in one frame. `looks`: what is on each. Green, with a check: it is stopped. */
function blockArt(cells, looks, s, safe) {
  const key = `block|${cells.map((c) => c.join('.')).join('|')}|${safe ? 'safe' : looks.map((x) => [x.k, x.c, x.s, x.hp].join('.')).join('|')}`;
  const [h, w] = [Math.max(...cells.map(([r]) => r)) + 1, Math.max(...cells.map(([, c]) => c)) + 1];
  const off = (s * (MARK - 1)) / 2;
  return drawn(key, w * s + off * 2, h * s + off * 2, (g) => {
    g.translate(off, off);
    const loops = around(cells);
    if (!safe) {
      cells.forEach(([r, c], k) => { g.globalAlpha = looks[k].k === 'p2' ? 0.78 : looks[k].c >= 0 ? 0.62 : 0.5; g.drawImage(square(looks[k], s), c * s, r * s, s, s); });
      g.globalAlpha = 1;
    }
    const color = safe ? GREEN : RED;
    trace(g, loops, s, s * 0.075, s * 0.19);
    g.lineJoin = 'round';
    if (safe) { g.fillStyle = 'rgba(67,224,106,.16)'; g.fill(); }
    g.shadowColor = color; g.shadowBlur = s * 0.24;
    g.strokeStyle = color; g.lineWidth = s * 0.085; g.stroke(); g.stroke();
    g.shadowBlur = 0; g.shadowColor = 'transparent';
    g.strokeStyle = safe ? '#d4ffdf' : '#ffd0d6'; g.lineWidth = s * 0.028; g.stroke();
  });
}
/** Squares by their numbers, as [r, c] from their top left corner, and where that is. */
function shapeOf(spots) {
  const { r0, c0 } = span(spots);
  return { r0, c0, cells: spots.map((i) => [G.rowOf(i) - r0, G.colOf(i) - c0]) };
}
/** The square of a block that is nearest to its middle: words and signs go there, never beside it. */
function heartOf(play, spots) {
  const [r, c] = [spots.reduce((n, i) => n + G.rowOf(i), 0) / spots.length, spots.reduce((n, i) => n + G.colOf(i), 0) / spots.length];
  const i = spots.reduce((a, b) => (Math.hypot(G.rowOf(b) - r, G.colOf(b) - c) < Math.hypot(G.rowOf(a) - r, G.colOf(a) - c) - 0.01 ? b : a));
  return [X(play, G.colOf(i) + 0.5), Y(play, G.rowOf(i) + 0.5)];
}
/** The frame around a whole block, coming down on its place the way a single mark does. */
function putBlock(play, g, spots, looks, safe, p, beat) {
  const { cell: s } = play;
  const { r0, c0, cells } = shapeOf(spots);
  const art = blockArt(cells, looks, s, safe);
  const { w, h } = span(spots);
  const k = p < 1 ? 1 + 0.9 * (1 - spring(p)) : 1 + (safe ? 0 : 0.02 * beat);
  const [aw, ah] = [art.width * k, art.height * k];
  g.drawImage(art, X(play, c0 + w / 2) - aw / 2, Y(play, r0 + h / 2) - ah / 2, aw, ah);
}

/** A block of somebody else's, that is about to be put here. In one piece, or not at all. */
function drawBlock(play, g, list, now, beat, { full }) {
  const p = clamp((now - (list[0].t0 || 0)) / 420, 0, 1);
  if (p <= 0) return;
  const spots = list.map((m) => m.i);
  const safe = spots.some(full);
  const alpha = Math.min(1, p * 2.5);
  g.globalAlpha = alpha * (safe ? 1 : 0.84 + 0.16 * beat);
  putBlock(play, g, spots, list.map((m) => whatOf(play, m)), safe, p, beat);
  g.globalAlpha = alpha;
  (safe ? check : bang)(g, ...heartOf(play, spots), play.cell * (safe ? 1 : 1.05));
}

/** A block of yours that is about to be taken somewhere else: red corners where it lies, and an arrow to its new place. */
function drawLift(play, g, list, now, beat, { full, ghost }) {
  const p = clamp((now - (list[0].t0 || 0)) / 420, 0, 1);
  if (p <= 0) return;
  const { cell: s, view: { board } } = play;
  const [from, to] = [list.map((m) => m.i), list.map((m) => m.to)];
  const alpha = Math.min(1, p * 2.5);
  if (from.some((i) => !board[i] || ghost?.lines.has(i)) || to.some(full)) {
    // One square popped, or one square of its new place filled: it stays.
    const there = from.filter((i) => board[i]);
    if (!there.length) return;
    g.globalAlpha = alpha;
    putBlock(play, g, there, [], true, 1, 0);
    check(g, ...heartOf(play, there), s);
    return;
  }
  g.globalAlpha = alpha * (0.6 + 0.2 * beat);
  putBlock(play, g, to, from.map((i) => play.look(board[i])), false, p, beat);
  const art = cornerArt(s, false);
  const w = s * MARK * (p < 1 ? 1 + 1.7 * (1 - spring(p)) : 1);
  g.globalAlpha = alpha;
  for (const i of from) g.drawImage(art, X(play, G.colOf(i) + 0.5) - w / 2, Y(play, G.rowOf(i) + 0.5) - w / 2, w, w);
  const [[x, y], [tx, ty]] = [heartOf(play, from), heartOf(play, to)];
  const far = Math.hypot(tx - x, ty - y) || 1;
  // The arrow swings over in an arc, and its dashes run the way the block goes.
  const bend = Math.min(far * 0.2, s) * (tx >= x ? -1 : 1);
  const [mx, my] = [(x + tx) / 2 - ((ty - y) / far) * bend, (y + ty) / 2 + ((tx - x) / far) * bend];
  const a = Math.atan2(ty - my, tx - mx);
  const [ex, ey] = [tx - Math.cos(a) * s * 0.3, ty - Math.sin(a) * s * 0.3];
  g.lineCap = g.lineJoin = 'round';
  for (const [wide, color] of [[0.25, INK], [0.13, '#fff']]) {
    g.strokeStyle = g.fillStyle = color; g.lineWidth = s * wide;
    if (color !== INK) { g.setLineDash([s * 0.3, s * 0.24]); g.lineDashOffset = -now / 26 * (s / 40); }
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(mx, my, ex, ey); g.stroke();
    g.setLineDash([]);
    arrowHead(g, tx - Math.cos(a) * s * 0.06, ty - Math.sin(a) * s * 0.06, a, s * (color === INK ? 0.42 : 0.29)); g.fill();
    if (color === INK) g.stroke();
  }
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

// ================================================================ what is about to happen to the board

const arrowHead = (g, x, y, a, r) => { g.beginPath(); g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); for (const d of [2.35, -2.35]) g.lineTo(x + Math.cos(a + d) * r, y + Math.sin(a + d) * r); g.closePath(); };
/** A fat arrow point, for things that slide this way: `a` is the direction. */
function chevron(g, x, y, s, a, alpha = 1, color = '#fff') {
  g.save();
  g.translate(x, y); g.rotate(a);
  g.globalAlpha *= alpha;
  g.lineCap = g.lineJoin = 'round';
  for (const [wide, stroke] of [[0.24, INK], [0.13, color]]) { g.strokeStyle = stroke; g.lineWidth = s * wide; g.beginPath(); g.moveTo(-s * 0.1, -s * 0.2); g.lineTo(s * 0.1, 0); g.lineTo(-s * 0.1, s * 0.2); g.stroke(); }
  g.restore();
}

export function drawMoves(play, g, now) {
  const { marks, moves } = play.view;
  if (!marks || !moves?.length) return;
  for (const m of moves) if (!m.off) { g.save(); PLAN[m.k]?.(play, g, now, m); g.restore(); }
}
/** How a board is about to turn. Which of these it is depends on its shape. */
const TURN = {
  /** Two arrows chase each other around it, and every now and then they jump as far as it is going to turn. */
  quarter: (play, g, now) => arrows(play, g, now, Math.PI / 2),
  half: (play, g, now) => arrows(play, g, now, Math.PI),
  flip: mirror,
};
function arrows(play, g, now, far) {
  const { cell: s, map } = play;
  const [x, y] = [X(play, map.w / 2), Y(play, map.h / 2)];
  const t = (now / 1500) % 1;
  const turn = Math.floor(now / 1500) * far + spring(clamp(t / 0.5, 0, 1)) * far;
  g.translate(x, y); g.rotate(turn);
  g.globalAlpha = 0.72;
  g.lineCap = 'butt'; g.lineJoin = 'round';
  const r = s * 2.5;
  for (const [wide, color] of [[0.5, INK], [0.3, '#fff']]) {
    for (const from of [0, Math.PI]) {
      g.strokeStyle = g.fillStyle = color; g.lineWidth = s * wide;
      g.beginPath(); g.arc(0, 0, r, from + 0.35, from + 2.25); g.stroke();
      const a = from + 2.25;
      arrowHead(g, Math.cos(a) * r, Math.sin(a) * r, a + Math.PI / 2 + 0.1, s * (wide > 0.4 ? 0.78 : 0.56)); g.fill();
    }
  }
}
/** Left and right are about to change places: two arrows, and the line between the halves. */
function mirror(play, g, now) {
  const { cell: s, map } = play;
  const [top, foot] = G.endsOf('col', map.cols[map.w / 2]);
  const [x, y] = [X(play, map.w / 2), Y(play, (top + foot) / 2)];
  g.globalAlpha = 0.72;
  g.setLineDash([s * 0.24, s * 0.2]);
  for (const [wide, color] of [[0.2, INK], [0.09, '#fff']]) { g.strokeStyle = color; g.lineWidth = s * wide; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, Y(play, top + 0.25)); g.lineTo(x, Y(play, foot - 0.25)); g.stroke(); }
  g.setLineDash([]);
  const slide = Math.sin(now / 260) * s * 0.35;
  for (const [d, r] of [[1, -1.15], [-1, 1.15]]) {
    for (const [grow, color] of [[0.1, INK], [0, '#fff']]) {
      g.fillStyle = color;
      const [cx, cy, l, w] = [x + d * slide, y + r * s, s * 1.7, s * (0.17 + grow)];
      g.beginPath();
      g.moveTo(cx - d * (l + grow * s), cy - w); g.lineTo(cx + d * l * 0.55, cy - w); g.lineTo(cx + d * l * 0.55, cy - s * (0.5 + grow)); g.lineTo(cx + d * (l * 1.12 + grow * s * 1.5), cy);
      g.lineTo(cx + d * l * 0.55, cy + s * (0.5 + grow)); g.lineTo(cx + d * l * 0.55, cy + w); g.lineTo(cx - d * (l + grow * s), cy + w); g.closePath(); g.fill();
    }
  }
}
const PLAN = {
  spin(play, g, now) { TURN[play.map.spins](play, g, now); },
  flip(play, g, now) { TURN[play.map.flips](play, g, now); },
  /** Something waits at the end of a line, and arrows run along it. What is last goes over the edge. */
  push(play, g, now, { way, n, by }) {
    const { cell: s, view: v } = play;
    const lane = G.lineOf(way, n);
    const [from, to] = G.endsOf(way, lane);
    if (by < 0) lane.reverse();
    const a = way === 'row' ? (by > 0 ? 0 : Math.PI) : by > 0 ? Math.PI / 2 : -Math.PI / 2;
    const at = (k) => [X(play, G.colOf(lane[0]) + 0.5 + Math.cos(a) * k), Y(play, G.rowOf(lane[0]) + 0.5 + Math.sin(a) * k)];
    const far = to - from - 1; // from its first square to its last
    g.fillStyle = `rgba(255,225,74,${0.13 + 0.05 * Math.sin(now / 170)})`;
    fillLine(play, g, way, n);
    for (let k = 0; k < 3; k++) { const q = ((now / 1300 + k / 3) % 1); const [x, y] = at(0.8 + q * (far - 1)); chevron(g, x, y, s, a, 0.9 * Math.sin(q * Math.PI)); }
    if (v.board[lane[lane.length - 1]]) { const q = s * MARK; const [x, y] = at(far); g.drawImage(cornerArt(s, false), x - q / 2, y - q / 2, q, q); }
    // Its nose is on the board already.
    const nose = Math.sin(now / 130) * 0.05;
    const [x, y] = at(-0.62 + nose);
    pusher(play, g, x, y, s, a);
  },
  /** A new floor comes up from below: everything goes up one, and the top row goes over the edge. */
  floor(play, g, now, { gaps }) {
    const { cell: s, view: v, map } = play;
    const beat = 0.5 + 0.5 * Math.sin(now / 300);
    const peek = s * (0.16 + 0.1 * beat);
    const art = square({ c: -1, s: 'floor' }, s);
    map.cols.forEach((line, c) => {
      const [top, foot] = G.endsOf('col', line);
      if (!gaps.includes(c)) {
        g.save();
        g.beginPath(); g.rect(X(play, c), Y(play, top), s, s * (foot - top)); g.clip();
        g.drawImage(art, X(play, c), Y(play, foot) - peek, s, s);
        g.restore();
        const q = (now / 900 + c * 0.07) % 1;
        chevron(g, X(play, c + 0.5), Y(play, foot - 0.65) - q * s * 1.1, s * 0.8, -Math.PI / 2, Math.sin(q * Math.PI));
      }
      if (v.board[line[0]]) { const w = s * MARK; g.drawImage(cornerArt(s, false), X(play, c + 0.5) - w / 2, Y(play, top + 0.5) - w / 2, w, w); }
    });
  },
  /** A hand is about to leave its print here. What is under it is hard to see then. */
  print(play, g, now, { r, c }) {
    const { cell: s } = play;
    const beat = 0.5 + 0.5 * Math.sin(now / 230);
    drawPrint(play, g, r, c, 0.2 + 0.2 * beat);
    g.globalAlpha = 0.85;
    g.setLineDash([s * 0.24, s * 0.2]); g.lineDashOffset = -now / 40; g.lineCap = 'round';
    for (const [wide, color] of [[0.17, INK], [0.08, '#fff']]) { g.strokeStyle = color; g.lineWidth = s * wide; box(g, X(play, c) + s * 0.09, Y(play, r) + s * 0.09, s * 3.82, s * 3.82, s * 0.24); g.stroke(); }
    g.setLineDash([]);
  },
  /** A fist is about to hit one side, and everything goes over to the other one. */
  slam(play, g, now, { side }) {
    const { cell: s, map, pad } = play;
    const [dx, dy] = { left: [1, 0], right: [-1, 0], top: [0, 1], bottom: [0, -1] }[side];
    const a = Math.atan2(dy, dx);
    const [long, across] = dx ? [map.w, map.h] : [map.h, map.w]; // along the way everything goes, and the other one
    const turned = () => { g.translate(X(play, map.w / 2), Y(play, map.h / 2)); g.rotate(a); }; // from here on that side is the left one
    const edge = (-long / 2) * s;
    // It glows on the squares only, whatever shape the board is.
    g.save();
    cabinetPath(g, map, s, pad, 3, 9, 9); g.clip();
    turned();
    const glow = g.createLinearGradient(edge, 0, edge + s * 1.5, 0);
    glow.addColorStop(0, `rgba(255,59,85,${0.6 + 0.2 * Math.sin(now / 170)})`); glow.addColorStop(1, 'rgba(255,59,85,0)');
    g.fillStyle = glow; g.fillRect(edge, (-across / 2) * s, s * 1.5, across * s);
    g.restore();
    turned();
    for (const [lane, late] of [[-0.34, 0.35], [0, 0], [0.34, 0.35]]) for (let k = 0; k < 2; k++) {
      const q = (now / 1150 + k / 2 + late) % 1;
      chevron(g, (q * 0.625 - 0.2125) * long * s, lane * across * s, s * 1.35, 0, 0.95 * Math.sin(q * Math.PI));
    }
    // The fist comes in, knocks, and goes off again: half of the time nothing is in front of the squares there.
    const t = (now / 1500) % 1;
    const far = t < 0.16 ? 1 - (t / 0.16) ** 2 : t < 0.36 ? 0.1 * Math.sin(((t - 0.16) / 0.2) * Math.PI) : t < 0.56 ? ((t - 0.36) / 0.2) ** 2 : 1;
    if (far >= 1) return;
    g.translate(edge - s * (0.12 + far * 1.6), 0); g.rotate(Math.PI / 2);
    paintPose(g, t > 0.12 && t < 0.4 ? 32 : 31, 0, s * 0.62, (s / 40) * UNIT * 0.92);
  },
  /** The lines that can't pop next. */
  light(play, g, now, next) {
    if (play.actor.id === 'judge') return; // the arrows say what is next
    const { cell: s } = play;
    g.globalAlpha = 0.35 + 0.35 * Math.sin(now / 190);
    g.setLineDash([s * 0.26, s * 0.16]); g.lineDashOffset = -now / 40;
    for (const { x, y, w, h } of lanes(play, next)) {
      g.strokeStyle = INK; g.lineWidth = s * 0.15; box(g, x + s * 0.09, y + s * 0.09, w - s * 0.18, h - s * 0.18, s * 0.2); g.stroke();
      g.strokeStyle = play.actor.id === 'frame' ? '#ffd23a' : '#ff5a4a'; g.lineWidth = s * 0.08; g.stroke();
    }
    g.setLineDash([]);
  },
  /** His tape runs: every square that was placed in this tray goes back, unless something pops. */
  rew(play, g, now) {
    const { cell: s, fight: f, view: v, dpr } = play;
    const tape = new Set(f.moves?.find((m) => m.k === 'rew')?.tape.map((p) => p.b));
    const art = cornerArt(s, false);
    const w = s * MARK * (1 + 0.04 * Math.sin(now / 170));
    f.board.forEach((cell, i) => { if (cell?.b != null && tape.has(cell.b) && v.board[i]) g.drawImage(art, X(play, G.colOf(i) + 0.5) - w / 2, Y(play, G.rowOf(i) + 0.5) - w / 2, w, w); });
    // A red light in the corner of the picture, and three letters: it is recording.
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
  const out = [];
  for (const [way, list] of [['row', rows], ['col', cols]]) {
    const parts = (n) => String(G.spansOf(way, G.lineOf(way, n)));
    const joined = [];
    for (const n of [...list].sort((a, b) => a - b)) {
      const last = joined[joined.length - 1];
      if (last && play.actor.id !== 'frame' && n === last[0] + last[1] && parts(n) === parts(last[0])) last[1]++; else joined.push([n, 1]);
    }
    for (const [n, many] of joined) boxesOf(play, way, n, many).forEach((b, k, all) => out.push({ way, n, many, ...b, ends: [!k, k === all.length - 1] }));
  }
  return out;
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
  (HELD[play.actor.id] || HELD.frame)(play, g, now, frozen);
  g.restore();
}
const HELD = {
  /** A picture frame of gold, along the sides that can't pop. */
  frame(play, g, now, frozen) {
    const { cell: s } = play;
    const all = lanes(play, frozen);
    for (const { x, y, w, h } of all) { g.fillStyle = 'rgba(255,196,28,.13)'; g.fillRect(x, y, w, h); }
    for (const [wide, color] of [[0.27, INK], [0.19, '#f0a516'], [0.07, '#fff1a0']]) {
      g.strokeStyle = color; g.lineWidth = s * wide; g.lineJoin = 'round';
      for (const { x, y, w, h } of all) { box(g, x + s * 0.12, y + s * 0.12, w - s * 0.24, h - s * 0.24, s * 0.14); g.stroke(); }
    }
    // A little golden rose in every corner.
    for (const { x, y, w, h } of all) for (const [cx, cy] of [[x + s * 0.14, y + s * 0.14], [x + w - s * 0.14, y + s * 0.14], [x + s * 0.14, y + h - s * 0.14], [x + w - s * 0.14, y + h - s * 0.14]]) {
      g.fillStyle = INK; g.beginPath(); g.arc(cx, cy, s * 0.2, 0, TAU); g.fill();
      g.fillStyle = '#ffd23a'; g.beginPath(); g.arc(cx, cy, s * 0.145, 0, TAU); g.fill();
      g.fillStyle = '#fff6c0'; g.beginPath(); g.arc(cx - s * 0.03, cy - s * 0.04, s * 0.05, 0, TAU); g.fill();
    }
  },
  /** Blue arrows at both ends of every line that can pop. */
  judge(play, g, now, frozen) {
    const { cell: s, pad } = play;
    const rows = frozen.cols.length > 0;
    const push = (0.5 + 0.5 * Math.sin(now / 240)) * s * 0.08;
    const [way, lines] = rows ? ['row', play.map.rows] : ['col', play.map.cols];
    for (const [n, line] of lines.entries()) {
      const [from, to] = G.endsOf(way, line);
      for (const d of [1, -1]) {
        const far = d > 0 ? pad + from * s - pad * 0.42 + push : pad + to * s + pad * 0.42 - push;
        const [x, y] = rows ? [far, Y(play, n + 0.5)] : [X(play, n + 0.5), far];
        const a = rows ? (d > 0 ? 0 : Math.PI) : d > 0 ? Math.PI / 2 : -Math.PI / 2;
        g.lineJoin = 'round';
        arrowHead(g, x, y, a, s * 0.24); g.strokeStyle = INK; g.lineWidth = s * 0.13; g.stroke();
        g.strokeStyle = '#ffffff'; g.lineWidth = s * 0.05; g.stroke();
        g.fillStyle = '#2f8dff'; g.fill();
      }
    }
  },
  /** A road with a red light at each end. */
  stoplight(play, g, now, frozen) {
    const { cell: s } = play;
    for (const { way, x, y, w, h, ends } of lanes(play, frozen)) {
      g.fillStyle = 'rgba(255,40,60,.17)'; g.fillRect(x, y, w, h);
      g.strokeStyle = 'rgba(255,90,90,.9)'; g.lineWidth = s * 0.07;
      g.beginPath();
      if (way === 'row') { g.moveTo(x, y); g.lineTo(x + w, y); g.moveTo(x, y + h); g.lineTo(x + w, y + h); } else { g.moveTo(x, y); g.lineTo(x, y + h); g.moveTo(x + w, y); g.lineTo(x + w, y + h); }
      g.stroke();
      g.setLineDash([s * 0.36, s * 0.26]); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = s * 0.06;
      g.beginPath(); if (way === 'row') { g.moveTo(x + s * 0.2, y + h / 2); g.lineTo(x + w, y + h / 2); } else { g.moveTo(x + w / 2, y + s * 0.2); g.lineTo(x + w / 2, y + h); } g.stroke();
      g.setLineDash([]);
      for (const end of [0, 1]) if (ends[end]) redLight(g, way === 'row' ? x + w * end : x + w / 2, way === 'row' ? y + h / 2 : y + h * end, s, now);
    }
  },
};
function redLight(g, x, y, s, now) {
  const glow = 0.6 + 0.4 * Math.sin(now / 260);
  const f = g.createRadialGradient(x, y, 0, x, y, s * 0.62);
  f.addColorStop(0, `rgba(255,60,80,${0.75 * glow})`); f.addColorStop(1, 'rgba(255,60,80,0)');
  g.fillStyle = f; g.beginPath(); g.arc(x, y, s * 0.62, 0, TAU); g.fill();
  g.fillStyle = INK; g.beginPath(); g.arc(x, y, s * 0.29, 0, TAU); g.fill();
  g.fillStyle = '#ff2f4a'; g.beginPath(); g.arc(x, y, s * 0.215, 0, TAU); g.fill();
  g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(x - s * 0.07, y - s * 0.07, s * 0.06, 0, TAU); g.fill();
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

/** The block a boss wants: a red frame, and his face at its corner. */
export function drawWanted(play, g, now, slot, height) {
  const beat = 0.5 + 0.5 * Math.sin(now / 170);
  const [w, h] = [slot * 0.94, height * 0.96];
  const s = Math.min(slot, height) * 0.4;
  g.globalAlpha = 0.75 + 0.25 * beat;
  g.fillStyle = `rgba(255,40,70,${0.12 + 0.1 * beat})`; box(g, -w / 2, -h / 2, w, h, s * 0.35); g.fill();
  frame(g, -w / 2, -h / 2, w, h, s, false);
  g.globalAlpha = 1;
  const r = s * 0.5;
  const [x, y] = [-w / 2 + r * 0.92, -h / 2 + r * 0.92 + beat * r * 0.12];
  const face = play.actor.id === G.LAST ? null : picture(`bosses/${play.actor.id}`); // nobody has seen his
  g.fillStyle = INK; g.beginPath(); g.arc(x, y, r * 1.08, 0, TAU); g.fill();
  g.fillStyle = RED; g.beginPath(); g.arc(x, y, r * 0.94, 0, TAU); g.fill();
  if (face) g.drawImage(face, x - r * 0.86, y - r * 0.86, r * 1.72, r * 1.72); else bang(g, x, y, r * 2);
}
