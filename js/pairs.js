// Crowns of two builds that change what the board does: how each of them shows that it is there, what it does to the
// block in hand, and how it looks when it works. The first six of them are in helps.js, and the rules of all in rules.js.
import * as G from './rules.js';
import { INK, PAINT, drawn, paintOf, square, star } from './art.js';
import { outline, paintSide, tapLine } from './builds.js';
import { calm, clamp, out, rnd, spring } from './fx.js';
import { SHAPES } from './shapes.js';
import { buzz, sound } from './sound.js';
import { $, bump, middle } from './ui.js';

const { N } = G;
const FRAME = 14; // the strip of bulbs around the board, in CSS pixels
const HOT = { colors: ['#fff6b0', '#ff9a2e'] };
const LILAC = { colors: ['#fff', '#e2c8ff', '#b98bff'] };

/** Where a square begins on the board's canvas. */
const X = (play, c) => play.pad + c * play.cell;
const Y = (play, r) => play.pad + r * play.cell;
/** A row or a column as [left, top, wide, high] on the board's canvas. */
function boxOf(play, way, n) {
  const s = play.cell;
  const [a, b] = G.endsOf(way, G.lineOf(way, n));
  return way === 'row' ? [X(play, a), Y(play, n), (b - a) * s, s] : [X(play, n), Y(play, a), s, (b - a) * s];
}
/** The board as it would be with the block in hand on it. */
function withGhost(play, ghost) {
  const board = play.view.board.slice();
  for (const i of ghost ? [...ghost.cells, ...ghost.twin] : []) board[i] = { c: play.drag.piece.c };
  return board;
}
const has = (play, id) => G.has(play.run, id);

// ================================================================ Stained Glass

/** Is this square, or this block, made of glass? */
export const isGlass = (play, cell) => !!cell && !cell.k && !!play.fight && has(play, 'stainedglass') && G.hueOf(play.run) === cell.c;

/** Pieces of glass fly off where one of its squares blows up. */
function shards(play, i, color, wait) {
  const { css, fx } = play;
  const [x, y] = play.spot(i);
  const { hi, lite, base } = paintOf(color);
  const bits = Array.from({ length: 7 }, (_, k) => { const a = (k / 7) * Math.PI * 2 + rnd(-0.3, 0.3); const v = rnd(120, 290); return { vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, turn: rnd(-12, 12), s: css * rnd(0.16, 0.34), fill: [hi, lite, base, '#fff'][k % 4], skew: rnd(0.3, 0.7) }; });
  fx.add({
    life: 0.7, wait,
    draw(g, t, p) {
      for (const b of bits) {
        g.save();
        g.globalAlpha = Math.min(0.95, (1 - p) * 2.2);
        g.translate(x + b.vx * t, y + b.vy * t + 760 * t * t); g.rotate(b.turn * t); g.scale(1, 0.35 + 0.65 * Math.abs(Math.cos(b.turn * t * 1.3))); // it turns in the light
        g.beginPath(); g.moveTo(-b.s * 0.5, b.s * 0.4); g.lineTo(b.s * (b.skew - 0.5), -b.s * 0.6); g.lineTo(b.s * 0.5, b.s * 0.3); g.closePath();
        g.fillStyle = b.fill; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.4; g.lineJoin = 'round'; g.stroke();
        g.restore();
      }
    },
  }, true);
}

// ================================================================ Bowling Ball

/** A bowling ball, `r` big. `turn`: how far it has rolled. */
function ball(g, x, y, r, turn = 0) {
  g.fillStyle = INK; g.beginPath(); g.arc(x, y, r * 1.1, 0, 7); g.fill();
  const body = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  body.addColorStop(0, '#8f9be0'); body.addColorStop(0.4, '#4a50a0'); body.addColorStop(1, '#262a66');
  g.fillStyle = body; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  g.save(); g.translate(x, y); g.rotate(turn);
  g.fillStyle = '#10123a';
  for (const [a, b] of [[0.18, -0.42], [0.5, -0.2], [0.1, -0.05]]) { g.beginPath(); g.arc(a * r, b * r, r * 0.16, 0, 7); g.fill(); }
  g.restore();
  g.fillStyle = 'rgba(255, 255, 255, .85)'; g.beginPath(); g.ellipse(x - r * 0.42, y - r * 0.44, r * 0.22, r * 0.13, -0.7, 0, 7); g.fill();
}
/** A ball waits at the side of every row that it could roll along. */
function drawLanes(play, g, now, ghost) {
  const s = play.cell;
  const going = (ghost?.extra || []).filter((x) => x.by === 'bowling').map((x) => x.n);
  const still = calm();
  for (const [n, i, side] of G.alleysOf(play.run, play.view.board, play.view.frozen)) {
    if (going.includes(n)) continue;
    const rock = still ? 0 : Math.sin(now / 420 + n * 1.3) * 0.05;
    const x = X(play, G.colOf(i)) + (side < 0 ? 0 : s) - side * s * (0.03 + rock);
    ball(g, x, Y(play, n) + s / 2, s * 0.25, side * rock * 9);
  }
  // The block in hand would set these rolling: an arrow runs along the whole row, over its gaps as well.
  for (const n of going) {
    const [x, y, w] = boxOf(play, 'row', n);
    const right = ghost.cells.some((i) => G.rowOf(i) === n && G.colOf(i) === Math.round((x - play.pad) / s)); // from which side it starts
    strip(play, g, 'row', n, '#8f9be0', now);
    const p = still ? 0.5 : ((now / 900) % 1);
    const q = right ? p : 1 - p;
    ball(g, x + s * 0.5 + (w - s) * q, y + s / 2, s * 0.36, (right ? 1 : -1) * p * 12);
  }
}
/** A line that pops although it has gaps: light lies over all of it. */
function strip(play, g, way, n, color, now) {
  const s = play.cell;
  const [x, y, w, h] = boxOf(play, way, n);
  const q = calm() ? 0.6 : 0.5 + 0.5 * Math.sin(now / 90);
  g.globalAlpha = 0.16 + 0.16 * q; g.fillStyle = color;
  g.beginPath(); g.roundRect(x, y, w, h, s * 0.22); g.fill();
  g.globalAlpha = 0.9; g.lineJoin = 'round';
  for (const [wide, line] of [[s * 0.13, INK], [s * 0.06, '#fff']]) { g.lineWidth = wide; g.strokeStyle = line; g.beginPath(); g.roundRect(x, y, w, h, s * 0.22); g.stroke(); }
  g.globalAlpha = 1;
}
/** It rolls along a row, from the side where the block is, right through everything. */
function roll(play, n) {
  const { css, map, from } = play;
  const [a, b] = G.endsOf('row', G.lineOf('row', n));
  const right = !from || from.c < (a + b) / 2;
  const [c0, c1] = right ? [a - 0.6, b + 1.6] : [b + 0.6, a - 1.6];
  const [life, r] = [(Math.abs(c1 - c0) * PACE) / 1000, css * 0.44];
  play.fly({
    life, front: true,
    draw(g, t, p) {
      const c = c0 + (c1 - c0) * p;
      const [x, y] = play.fromBoard(FRAME + c * css, FRAME + (n + 0.5) * css);
      g.strokeStyle = '#fff'; g.lineCap = 'round';
      for (const [dy, long, wide] of [[-0.24, 1.1, 3], [0.04, 1.6, 4], [0.28, 0.9, 3]]) { g.globalAlpha = 0.6; g.lineWidth = wide; g.beginPath(); g.moveTo(x - (right ? 1 : -1) * r, y + dy * css); g.lineTo(x - (right ? 1 : -1) * (r + long * css), y + dy * css); g.stroke(); }
      g.globalAlpha = 1;
      ball(g, x, y - Math.abs(Math.sin(p * 9)) * css * 0.05, r, ((right ? 1 : -1) * Math.abs(c1 - c0) * p) / 0.44);
    },
  });
  if (map.h > n + 0.5) play.later(60, () => sound.rumble());
}
/** How long it takes from one square to the next, in ms. */
export const PACE = 52;
/** The rows of this pop that the ball rolls along. */
export const rolled = (e) => new Set((e.extra || []).filter((x) => x.by === 'bowling').map((x) => x.n));
/** When it gets to this square, in ms. */
export function arrives(play, i) {
  const [a, b] = G.endsOf('row', G.lineOf('row', G.rowOf(i)));
  const c = G.colOf(i);
  return ((!play.from || play.from.c < (a + b) / 2 ? c - a : b - 1 - c) + 0.9) * PACE;
}

// ================================================================ Mousetrap

const WOOD = ['#f6bf78', '#d98a3e', '#8a4a16'];
/** A mousetrap that is set, in a picture `s` wide. `shut`: from 0, open, to 1: it has snapped. */
function paintTrap(g, s, shut) {
  const box = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x * s, y * s, w * s, h * s, r * s); };
  g.lineJoin = g.lineCap = 'round';
  box(0.06, 0.2, 0.88, 0.68, 0.1); g.fillStyle = INK; g.fill();
  box(0.1, 0.24, 0.8, 0.6, 0.07); g.fillStyle = WOOD[2]; g.fill();
  box(0.1, 0.24, 0.8, 0.52, 0.07); const wood = g.createLinearGradient(0, s * 0.24, 0, s * 0.76); wood.addColorStop(0, WOOD[0]); wood.addColorStop(1, WOOD[1]); g.fillStyle = wood; g.fill();
  g.strokeStyle = 'rgba(138, 74, 22, .4)'; g.lineWidth = s * 0.02;
  for (const y of [0.37, 0.64]) { g.beginPath(); g.moveTo(s * 0.18, s * y); g.lineTo(s * 0.84, s * y); g.stroke(); }
  // The cheese
  g.beginPath(); g.moveTo(s * 0.36, s * 0.66); g.lineTo(s * 0.66, s * 0.66); g.lineTo(s * 0.66, s * 0.46); g.closePath();
  g.fillStyle = '#ffd23a'; g.fill(); g.strokeStyle = INK; g.lineWidth = s * 0.045; g.stroke();
  g.fillStyle = '#e09a10'; for (const [x, y, r] of [[0.56, 0.6, 0.03], [0.61, 0.53, 0.022]]) { g.beginPath(); g.arc(s * x, s * y, s * r, 0, 7); g.fill(); }
  // The bar: it stands up behind the board, and comes down over its front.
  const y = s * (0.3 + (shut < 0.5 ? -0.24 * Math.cos(Math.PI * shut) : 0.44 * Math.sin(Math.PI * (shut - 0.5))));
  const path = () => { g.beginPath(); g.moveTo(s * 0.2, s * 0.3); g.lineTo(s * 0.2, y); g.lineTo(s * 0.8, y); g.lineTo(s * 0.8, s * 0.3); };
  for (const [wide, color] of [[0.15, INK], [0.08, '#dfe6f7']]) { g.lineWidth = s * wide; g.strokeStyle = color; path(); g.stroke(); }
  // The spring
  for (let k = 0; k < 6; k++) { g.beginPath(); g.ellipse(s * (0.3 + k * 0.08), s * 0.3, s * 0.03, s * 0.07, 0.2, 0, 7); g.lineWidth = s * 0.05; g.strokeStyle = INK; g.stroke(); g.lineWidth = s * 0.026; g.strokeStyle = '#eef3ff'; g.stroke(); }
}
const trapArt = (s, k = 0) => drawn(`trap|${k}`, s, s, (g, w) => paintTrap(g, w, k / 6));
/** The marks that will fall into a trap, as the board is now, with the block in hand on it. marks.js shows that nothing will come of them. */
export const trapped = (play, ghost) => (play.landing ? play.snare : null) || new Set(play.view.marks && has(play, 'mousetrap') ? G.trapsOf(play.run, play.view.marks, withGhost(play, ghost)) : []);
/** One is set under everything that is about to land in a small gap. */
function drawTraps(play, g, now, ghost) {
  const s = play.cell;
  for (const i of trapped(play, ghost)) {
    if (play.view.board[i]) continue; // it lies in it now
    const [x, y] = [X(play, G.colOf(i)), Y(play, G.rowOf(i))];
    const q = calm() ? 0 : Math.max(0, Math.sin(now / 190 + i)) * 0.03;
    g.drawImage(trapArt(s), x - s * q, y - s * q * 2, s * (1 + q * 2), s * (1 + q * 2));
  }
}
/** What was to land there falls right into it. Nothing is on that square then, so it can't have been stopped by a block. */
export function caught(play, m, fast) {
  const { view: v } = play;
  if (m.open || v.board[m.i] || !has(play, 'mousetrap') || G.PARTS[m.way] !== 'cover' || G.WHOLE.has(m.way)) return false;
  if (m.way !== 'drip') v.board[m.i] = m.d ? { c: -1, k: 'guard', d: m.d } : m.c != null ? { c: m.c } : play.stoneAt(m);
  if (fast) return true;
  const [x, y] = play.spot(m.i);
  play.start('drop', m.d ? `m${m.i}` : m.i, 300);
  play.fx.stars(x, y, 4, { power: 0.7, size: 12, spread: play.css * 0.3 });
  sound.stone(1);
  buzz.go(14);
  return true;
}

// ================================================================ Checkerboard and Charm Bracelet

/** The squares of a full 3 by 3 square turn over, black and white. */
function checker(play, own) {
  const { css } = play;
  const [r0, c0] = [G.rowOf(own[0]), G.colOf(own[0])];
  play.fly({
    life: 0.5, front: true,
    draw(g, t, p) {
      const [x, y] = play.fromBoard(FRAME + (c0 + 1.5) * css, FRAME + (r0 + 1.5) * css);
      const k = spring(Math.min(1, p * 1.5)) * 1.06;
      g.globalAlpha = p > 0.6 ? (1 - p) / 0.4 : 1;
      g.translate(x, y); g.scale(k, k); g.rotate((1 - Math.min(1, p * 2)) * -0.16);
      g.fillStyle = INK; g.beginPath(); g.roundRect(-css * 1.62, -css * 1.62, css * 3.24, css * 3.24, css * 0.26); g.fill();
      for (let n = 0; n < 9; n++) { const [a, b] = [n % 3, Math.floor(n / 3)]; g.fillStyle = (a + b) % 2 ? '#2a2f5e' : '#ff3b4e'; g.fillRect((a - 1.5) * css, (b - 1.5) * css, css, css); }
      g.globalAlpha *= 0.28; g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-css * 1.5, -css * 1.5); g.lineTo(css * 1.5, -css * 1.5); g.lineTo(-css * 1.5, css * 0.9); g.closePath(); g.fill();
    },
  });
}
/** Pearls sit where squares of one color touch: the longer the chain, the brighter they are. `own`: one chain. */
function pearls(play, g, own, now, more = 0) {
  const s = play.cell;
  const set = new Set(own);
  const k = clamp((own.length - 2) / (N.chain - 2), 0.3, 1);
  const q = calm() ? 0 : 0.5 + 0.5 * Math.sin(now / 200);
  const r = s * (0.07 + 0.035 * k + 0.012 * q * k + more);
  for (const i of own) for (const [dr, dc] of [[0, 1], [1, 0]]) {
    const [rr, cc] = [G.rowOf(i) + dr, G.colOf(i) + dc];
    if (rr >= play.map.h || cc >= play.map.w || !set.has(G.at(rr, cc))) continue;
    const [x, y] = [X(play, G.colOf(i) + 0.5 + dc / 2), Y(play, G.rowOf(i) + 0.5 + dr / 2)];
    g.globalAlpha = 0.45 + 0.55 * k;
    g.fillStyle = INK; g.beginPath(); g.arc(x, y, r * 1.42, 0, 7); g.fill();
    g.fillStyle = '#ffe9a8'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(x - r * 0.28, y - r * 0.32, r * 0.42, 0, 7); g.fill();
  }
  g.globalAlpha = 1;
}
/** From so many squares on a chain is worth a look: a single block is no longer than that. */
const LONG = 5;
/** The long chains, and how long the one is that the block in hand would make. */
function drawChains(play, g, now, ghost) {
  const board = withGhost(play, ghost);
  const mine = new Set(ghost ? [...ghost.cells, ...ghost.twin] : []);
  let best = null;
  for (const own of G.chainsOf(board)) {
    const held = own.some((i) => mine.has(i));
    if (own.length < LONG && !(held && own.length > ghost.cells.length)) continue;
    if (!ghost?.lines.size || !own.every((i) => ghost.lines.has(i))) pearls(play, g, own, now, held ? 0.02 : 0);
    if (held && own.length > (best?.length || 0)) best = own;
  }
  if (best && best.length > ghost.cells.length) count(play, g, ghost, best.length);
}
/** So many squares hang together now, out of those it takes: on the top edge of the block in hand. */
function count(play, g, ghost, n) {
  const s = play.cell;
  const top = Math.min(...ghost.cells.map(G.rowOf));
  const cols = ghost.cells.filter((i) => G.rowOf(i) === top).map(G.colOf);
  const x = X(play, (Math.min(...cols) + Math.max(...cols)) / 2 + 0.5);
  const y = top > 0 ? Y(play, top) - s * 0.3 : Y(play, Math.max(...ghost.cells.map(G.rowOf)) + 1) + s * 0.3;
  const text = `${Math.min(n, N.chain)}/${N.chain}`;
  g.font = `400 ${Math.round(s * 0.42)}px "Popcade", system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  const w = g.measureText(text).width + s * 0.34;
  g.fillStyle = INK; g.beginPath(); g.roundRect(x - w / 2, y - s * 0.3, w, s * 0.6, s * 0.3); g.fill();
  g.fillStyle = n >= N.chain ? '#8ee84d' : '#ffe14a'; g.beginPath(); g.roundRect(x - w / 2 + s * 0.06, y - s * 0.24, w - s * 0.12, s * 0.48, s * 0.24); g.fill();
  g.fillStyle = INK; g.fillText(text, x, y + s * 0.02);
}
/** One after another they fly onto the bracelet. */
function string(play, own, far, gone) {
  const node = play.crownNode(play.own('bracelet'));
  if (!node || calm()) return;
  const [tx, ty] = middle(node);
  own.slice().sort((a, b) => far(a) - far(b)).forEach((i, k) => {
    const { hi, lite } = paintOf(gone.get(i)?.c ?? 1);
    const [x, y] = play.spot(i);
    play.fx.orb(x, y, tx, ty, { art: pearl(hi, lite), size: 17, life: 0.42, wait: 60 + k * 42, bend: (x - tx) * 0.35 });
  });
}
const pearl = (hi, lite) => drawn(`pearl|${lite}`, 40, 40, (g) => { g.fillStyle = INK; g.beginPath(); g.arc(20, 20, 19, 0, 7); g.fill(); g.fillStyle = lite; g.beginPath(); g.arc(20, 20, 15, 0, 7); g.fill(); g.fillStyle = hi; g.beginPath(); g.arc(17, 17, 9, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(14, 13, 4.4, 0, 7); g.fill(); });

// ================================================================ Disco Ball

/** Spots of light run along a line that would pop with gaps in it. */
function drawDisco(play, g, now, ghost) {
  const s = play.cell;
  for (const { way, n, c } of ghost?.disco || []) {
    const line = G.lineOf(way, n);
    strip(play, g, way, n, paintOf(c).lite, now);
    line.forEach((i, k) => {
      if (play.view.board[i] || ghost.cells.includes(i)) return;
      const [x, y] = [X(play, G.colOf(i) + 0.5), Y(play, G.rowOf(i) + 0.5)];
      g.globalAlpha = 0.9; g.fillStyle = PAINT[(k + Math.floor(now / 160)) % 5].lite;
      star(g, x, y, s * (0.24 + 0.06 * Math.sin(now / 110 + k * 1.9)), now / 500 + k); g.fill();
    });
    g.globalAlpha = 1;
  }
}
/** The ball comes down on its string, and lights in all colors turn over the board. */
function disco(play, e) {
  const { css, map } = play;
  const line = e.disco[0];
  const [c, r] = line.way === 'row' ? [map.w / 2, line.n - 0.9] : [line.n + 0.5, map.h * 0.3];
  const size = css * 0.95;
  const cells = e.disco.flatMap(({ way, n }) => G.lineOf(way, n));
  play.fly({
    life: 0.95, front: true,
    draw(g, t, p) {
      const [x, y1] = play.fromBoard(FRAME + c * css, FRAME + Math.max(0.6, r) * css);
      const [, top] = play.fromBoard(0, -css);
      const k = p < 0.3 ? spring(p / 0.3) : p > 0.78 ? 1 - ((p - 0.78) / 0.22) ** 2 * 1.4 : 1;
      const y = top - size + (y1 - top + size) * k;
      const fade = Math.min(1, p * 5, (1 - p) * 4);
      // Beams, and where they meet the squares of the line
      g.globalCompositeOperation = 'lighter';
      for (let b = 0; b < 8; b++) {
        const a = t * 2.1 + (b / 8) * Math.PI * 2;
        const long = css * 5.2;
        g.globalAlpha = 0.24 * fade; g.fillStyle = PAINT[b % 5].base;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a - 0.13) * long, y + Math.sin(a - 0.13) * long); g.lineTo(x + Math.cos(a + 0.13) * long, y + Math.sin(a + 0.13) * long); g.closePath(); g.fill();
      }
      g.globalCompositeOperation = 'source-over';
      cells.forEach((i, n) => { const [sx, sy] = play.spot(i); g.globalAlpha = 0.85 * fade * (0.5 + 0.5 * Math.sin(t * 16 + n * 1.7)); g.fillStyle = PAINT[(n + Math.floor(t * 9)) % 5].lite; g.beginPath(); g.ellipse(sx, sy, css * 0.34, css * 0.24, t * 3 + n, 0, 7); g.fill(); });
      g.globalAlpha = Math.min(1, fade * 2);
      g.strokeStyle = INK; g.lineWidth = 4; g.beginPath(); g.moveTo(x, top - size * 2); g.lineTo(x, y - size); g.stroke();
      g.drawImage(mirrors(size * play.fx.dpr, Math.floor(t * 14) % 4), x - size, y - size, size * 2, size * 2);
    },
  });
  play.later(40, () => sound.fever());
}
/** A ball of small mirrors. `k`: how far it has turned, in quarters of a mirror. */
const mirrors = (r, k) => drawn(`mirrors|${k}`, r * 2, r * 2, (g, w) => {
  const c = w / 2;
  const b = c * 0.9;
  g.fillStyle = INK; g.beginPath(); g.arc(c, c, c * 0.98, 0, 7); g.fill();
  g.save(); g.beginPath(); g.arc(c, c, b, 0, 7); g.clip();
  const body = g.createRadialGradient(c - b * 0.4, c - b * 0.45, b * 0.1, c, c, b);
  body.addColorStop(0, '#ffffff'); body.addColorStop(0.5, '#a9c8ff'); body.addColorStop(1, '#4d63b8');
  g.fillStyle = body; g.fillRect(0, 0, w, w);
  const rows = 7;
  for (let a = 0; a < rows; a++) {
    const [y0, y1] = [a, a + 1].map((n) => c - b * Math.cos((n / rows) * Math.PI));
    const wide = b * Math.sin(((a + 0.5) / rows) * Math.PI);
    const many = 8;
    for (let n = -1; n <= many; n++) {
      const [x0, x1] = [n, n + 1].map((m) => c - wide * Math.cos((clamp(m + k / 4, 0, many) / many) * Math.PI));
      if (x1 - x0 < 1) continue;
      const lit = (a * 5 + n * 7 + k) % 9;
      if (lit < 3) { g.globalAlpha = lit === 0 ? 0.95 : 0.5; g.fillStyle = lit === 0 ? '#fff' : PAINT[(a + n + 5) % 5].lite; g.fillRect(x0, y0, x1 - x0, y1 - y0); }
      g.globalAlpha = 0.55; g.strokeStyle = '#2f3f92'; g.lineWidth = Math.max(1, b * 0.035); g.strokeRect(x0, y0, x1 - x0, y1 - y0);
    }
  }
  g.restore();
});

// ================================================================ Tweezers: a square is dragged off the board

const REACH = 1.55; // from the finger to the square it holds, in squares: the tweezers are that long
const SLACK = 9;    // px a finger may slip before it is a drag

/** A finger on one of the player's squares: the tweezers take it. */
export function grip(play, e) {
  if (!play.fight || play.fight.phase !== 'play' || play.aim || play.drag || play.swing || e.button > 0 || !has(play, 'tweezers')) return false;
  const i = under(play, e.clientX, e.clientY);
  const cell = play.view.board[i];
  if (i < 0 || !cell || cell.k || play.fight.board[i]?.c !== cell.c || play.fight.asks || play.map !== G.mapOf(play.run) || !G.canPluck(play.run, i)) return false;
  e.preventDefault();
  play.grip = { e, from: i, cell, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, home: play.spot(i), touch: e.pointerType !== 'mouse', pointer: e.pointerId, on: false, to: null, lines: new Set() };
  return true;
}
function under(play, x, y) {
  const [bx, by] = play.toBoard(x, y);
  const [c, r] = [Math.floor((bx - FRAME) / play.css), Math.floor((by - FRAME) / play.css)];
  return r >= 0 && c >= 0 && c < play.map.w && r < play.map.h && play.map.on[G.at(r, c)] ? G.at(r, c) : -1;
}
/** Where the square is that the tweezers hold. */
function tipOf(play, d, now = performance.now()) {
  const k = d.on ? out(clamp((now - d.t1) / 160, 0, 1)) : 0;
  const [x, y] = [d.x, d.y - (d.touch ? REACH * play.css : 0)];
  return [d.home[0] + (x - d.home[0]) * k, d.home[1] + (y - d.home[1]) * k];
}
/** The finger moves. Gives back true if it is this one. */
export function gripMove(play, e) {
  const d = play.grip;
  if (!d || e.pointerId !== d.pointer) return false;
  Object.assign(d, { x: e.clientX, y: e.clientY });
  if (!d.on && Math.hypot(d.x - d.x0, d.y - d.y0) > SLACK) {
    d.on = true; d.t1 = performance.now();
    play.back = null;
    play.seq.speed = Math.max(2.6, play.speed || 1); // as with a block in hand: what is still being shown hurries up
    sound.pick(); buzz.go(8);
    play.fx.held = (g, now) => drawGrip(play, g, now);
  }
  if (!d.on) return true;
  const [x, y] = tipOf(play, d, Infinity);
  const [bx, by] = play.toBoard(x, y);
  const [c, r] = [(bx - FRAME) / play.css - 0.5, (by - FRAME) / play.css - 0.5];
  let best = null;
  for (let rr = Math.round(r) - 1; rr <= Math.round(r) + 1; rr++) for (let cc = Math.round(c) - 1; cc <= Math.round(c) + 1; cc++) {
    if (rr < 0 || cc < 0 || rr >= play.map.h || cc >= play.map.w) continue;
    const far = Math.hypot(rr - r, cc - c);
    const i = G.at(rr, cc);
    if (far < 0.95 && (!best || far < best.far) && i !== d.from && G.canPluck(play.run, d.from, i)) best = { i, far };
  }
  if ((best?.i ?? null) !== d.to) {
    d.to = best?.i ?? null;
    const sees = d.to == null ? null : G.pluckSees(play.run, d.from, d.to);
    d.lines = new Set(sees?.cells || []);
    if (d.lines.size) { sound.tease(sees.n); buzz.go(7); }
  }
  play.wake();
  return true;
}
/** It lets go: over a gap the square stays there, and anywhere else it goes back. */
export function gripEnd(play, e, cancelled) {
  const d = play.grip;
  if (!d || e.pointerId !== d.pointer) return false;
  play.grip = null;
  play.wake();
  if (!d.on) {
    // Only a tap: beside a full line that waits it means the line.
    if (cancelled || tapLine(play, d.e)) return true;
    play.start('jelly', d.from, 300);
    play.hint('Your Tweezers are ready: <b>drag a square</b> off the board into any gap.', 2600);
    return true;
  }
  play.fx.held = null;
  play.seq.speed = play.speed || 1;
  if (!cancelled && d.to != null) {
    play.plucked = tipOf(play, d);
    if (play.act(() => G.pluck(play.run, d.from, d.to))) return true;
    play.plucked = null;
  }
  const [x, y] = tipOf(play, d);
  glide(play, d.cell, x, y, d.from, 170);
  sound.back();
  return true;
}
/** A square flies back to where it was, or to where it belongs now. */
function glide(play, cell, x, y, to, ms) {
  const art = square(play.look(cell), play.css * play.fx.dpr);
  const s = play.css;
  play.lifted = to;
  play.fly({ life: ms / 1000, front: true, draw(g, t, p) { const [tx, ty] = play.spot(to); const k = out(p); g.drawImage(art, x + (tx - x) * k - s / 2, y + (ty - y) * k - s / 2, s, s); }, end() { if (play.lifted === to) play.lifted = null; play.start('drop', to, 300); } });
}
/** The square that isn't in its place right now, because the tweezers have it. */
export const lifted = (play) => (play.grip?.on ? play.grip.from : play.lifted ?? -1);
/** The steel arms, from the square they hold down to the finger. */
function drawGrip(play, g, now) {
  const d = play.grip;
  if (!d) return;
  const s = play.css;
  const [x, y] = tipOf(play, d, now);
  const [fx, fy] = d.touch ? [d.x, d.y] : [x + s * 0.9, y + s * 1.3];
  const long = Math.max(s * 0.9, Math.hypot(fx - x, fy - y));
  const art = square(play.look(d.cell), s * play.fx.dpr);
  g.globalAlpha = 0.26; g.fillStyle = INK; g.beginPath(); g.roundRect(x - s * 0.44, y - s * 0.22, s * 0.88, s * 0.88, s * 0.2); g.fill();
  g.globalAlpha = 1;
  g.drawImage(art, x - s * 0.5, y - s * 0.5, s, s);
  g.save();
  g.translate(x, y); g.rotate(Math.atan2(fy - y, fx - x) - Math.PI / 2); // from here on the finger is straight below
  g.lineJoin = 'round';
  for (const side of [-1, 1]) {
    g.beginPath(); g.moveTo(side * s * 0.36, -s * 0.3); g.lineTo(side * s * 0.5, s * 0.05); g.quadraticCurveTo(side * s * 0.46, long * 0.7, side * s * 0.03, long * 1.12); g.lineTo(-side * s * 0.1, long * 1.1); g.quadraticCurveTo(side * s * 0.16, long * 0.66, side * s * 0.3, s * 0.1); g.closePath();
    g.strokeStyle = INK; g.lineWidth = 4.5; g.stroke();
    const steel = g.createLinearGradient(-s * 0.5, 0, s * 0.5, 0); steel.addColorStop(0, '#f4f6ff'); steel.addColorStop(0.5, '#b9bee0'); steel.addColorStop(1, '#8a90c0');
    g.fillStyle = steel; g.fill();
  }
  g.restore();
}
/** The gap the square would go into, and the lines it would fill. */
function drawDrop(play, g, now) {
  const d = play.grip;
  if (!d?.on) return;
  const s = play.cell;
  const at = (i) => [X(play, G.colOf(i)), Y(play, G.rowOf(i))];
  const [hx, hy] = at(d.from);
  g.globalAlpha = 0.5; g.strokeStyle = '#fff'; g.lineWidth = s * 0.05; g.setLineDash([s * 0.14, s * 0.1]); g.beginPath(); g.roundRect(hx + s * 0.1, hy + s * 0.1, s * 0.8, s * 0.8, s * 0.16); g.stroke(); g.setLineDash([]);
  if (d.to != null) {
    const [x, y] = at(d.to);
    g.globalAlpha = d.lines.size ? 0.9 : 0.55; g.drawImage(square(play.look(d.cell), s), x, y, s, s);
    g.globalAlpha = 0.9; g.strokeStyle = '#fff'; g.lineWidth = Math.max(1.5, s * 0.055); g.beginPath(); g.roundRect(x + s * 0.05, y + s * 0.05, s * 0.9, s * 0.9, s * 0.18); g.stroke();
    for (const i of d.lines) { const [lx, ly] = at(i); g.globalAlpha = 0.3 * (0.5 + 0.5 * Math.sin(now / 85 - (G.rowOf(i) + G.colOf(i)) * 0.75)); g.fillStyle = '#fff'; g.beginPath(); g.roundRect(lx + 1, ly + 1, s - 2, s - 2, s * 0.2); g.fill(); }
  }
  g.globalAlpha = 1;
}

// ================================================================ what all of them draw on the board

/** Under everything that hangs over the board, and over its squares. */
export function draw(play, g, now, ghost) {
  if (!play.fight || play.fight.spin) return;
  if (has(play, 'mousetrap') && (play.landing || play.fight.phase === 'play')) drawTraps(play, g, now, ghost);
  if (play.fight.phase !== 'play') return;
  if (has(play, 'bracelet')) drawChains(play, g, now, ghost);
  if (has(play, 'bowling')) drawLanes(play, g, now, ghost);
  if (ghost?.disco?.length) drawDisco(play, g, now, ghost);
  for (const own of ghost?.areas || []) for (const [wide, color] of [[0.17, INK], [0.08, '#fff']]) { g.lineWidth = play.cell * wide; g.strokeStyle = color; g.lineCap = 'round'; outline(g, play, own); g.stroke(); }
  drawDrop(play, g, now);
}
/** Does one of them move on the board while nobody touches it? */
export const alive = (play) => play.fight?.phase === 'play' && !calm() && (G.alleysOf(play.run, play.view.board, play.view.frozen).length > 0 || (has(play, 'bracelet') && G.chainsOf(play.view.board).some((own) => own.length >= N.chain - 2)));
/** The crowns that have a part in what the block in hand would do, besides those that pay for it. */
export function warm(play, ghost) {
  const back = ghost.n >= N.back && roomFor(play);
  return [ghost.areas.some(G.isNine) && 'checkerboard', ghost.areas.some((own) => !G.isNine(own)) && 'bracelet', ghost.disco.length && 'disco', ghost.glass.length && 'stainedglass', back && 'boomerang'].filter(Boolean).map((id) => play.own(id)).filter((k) => k >= 0);
}
/** Would there be a pocket for the block in hand when it comes back? One that has just been in a pocket leaves that free. */
const roomFor = (play) => has(play, 'boomerang') && G.pocketRoom(play.run) + (play.drag?.slot >= G.KEPT && play.drag.piece.pocket ? 1 : 0) > 0;
/** The pocket where the block in hand will come back to waves. */
export function wave(play, ghost) {
  const on = !!ghost && ghost.n >= N.back && roomFor(play);
  const { side } = play.node;
  const node = on ? $('.pock:not(.full)', side) || $(`[data-kept="${play.drag.slot - G.KEPT}"]`, side) : null;
  for (const old of side.querySelectorAll('.comes')) if (old !== node) old.classList.remove('comes');
  node?.classList.add('comes');
}
/** Everything in hand is put down: the screen is left, or another fight begins. */
export const leave = (play) => { play.grip = play.plucked = play.lifted = play.snare = null; };

/** What they do together with a pop. `far(i)`: how far a square is from where it began, `gone`: what was on the squares. */
export function byPop(play, e, far, gone) {
  const own = (id) => play.own(id);
  const rows = rolled(e);
  if (rows.size) {
    play.hop(own('bowling'), 'Strike!', HOT);
    [...rows].slice(0, 3).forEach((n) => { if (!calm()) roll(play, n); });
    play.later(180, () => { sound.smash(); play.punch(5); buzz.go([14, 20, 30]); });
  }
  if (e.glass?.length) {
    const { lite } = paintOf(G.hueOf(play.run) ?? e.main);
    play.hop(own('stainedglass'), 'Crash!', { colors: ['#fff', lite] });
    for (const i of e.glass) shards(play, i, gone.get(i)?.c ?? e.main, 30 + far(i) * 38);
    play.later(90, () => sound.shatter(Math.min(6, e.glass.length)));
  }
  const nines = (e.areas || []).filter(G.isNine);
  if (nines.length) {
    play.hop(own('checkerboard'), 'Square!', { colors: ['#fff', '#ff9aa4'] });
    if (!calm()) nines.slice(0, 3).forEach((area) => checker(play, area));
  }
  const chains = (e.areas || []).filter((area) => !nines.includes(area));
  if (chains.length) {
    const { lite } = paintOf(gone.get(chains[0][0])?.c ?? 1);
    play.hop(own('bracelet'), 'Charming!', { colors: ['#fff', lite] });
    for (const chain of chains) string(play, chain, far, gone);
    play.later(260, () => sound.level(1));
  }
  if (e.disco?.length) { play.hop(own('disco'), 'Disco!', { colors: ['#fff', '#8fe2ff', '#ff9ad2'] }); if (!calm()) disco(play, e); }
}

// ================================================================ when they work by themselves

export const HELPS = {
  /** It snaps: the stone is gone, and then its row and column are. */
  mousetrap(play, e) {
    play.step(300, (fast) => {
      const [i] = e.cells;
      play.from = { c: G.colOf(i) + 0.5, r: G.rowOf(i) + 0.5, color: 1 };
      const was = e.cells.map((at) => play.view.board[at]);
      for (const at of e.cells) play.view.board[at] = null;
      if (fast) return;
      play.hop(e.k, 'Snap!', HOT);
      e.cells.forEach((at, n) => {
        const [x, y] = play.spot(at);
        const s = play.css;
        play.fly({ life: 0.34, front: true, draw(g, t, p) { const k = Math.min(6, Math.floor((p / 0.3) * 6)); const up = 1 + 0.25 * Math.sin(Math.PI * Math.min(1, p * 1.6)); g.globalAlpha = p > 0.8 ? (1 - p) * 5 : 1; g.translate(x, y); g.scale(up, up); g.drawImage(trapArt(s * play.fx.dpr, k), -s / 2, -s / 2, s, s); } });
        play.later(90, () => { play.rubble(at, was[n]); });
      });
      const [x, y] = play.spot(i);
      play.fx.label(x, y - play.css * 0.95, 'Snap!', { size: 30, colors: ['#fff', '#ffc41c'], life: 0.8, rise: 16, tilt: -0.08, wait: 90 });
      play.later(90, () => { sound.slap(); sound.crack(); play.punch(5); buzz.go([20, 16, 34]); });
    });
  },
  /** The block comes back: round in a bow, and into a pocket. */
  boomerang(play, e) {
    const put = () => { play.view.kept[e.slot - G.KEPT] = { ...e.piece }; paintSide(play); };
    play.step(560, (fast) => {
      if (fast) { put(); return; }
      const { side } = play.node;
      const place = $('.pock:not(.full)', side) || side;
      const [tx, ty] = middle(place);
      const shape = SHAPES[e.piece.s];
      const [c, r] = [G.colOf(Math.min(...e.cells.map(G.colOf))) + shape.w / 2, Math.min(...e.cells.map(G.rowOf)) + shape.h / 2];
      const [x0, y0] = play.fromBoard(FRAME + c * play.css, FRAME + r * play.css);
      const art = square(play.look({ c: e.piece.c }), play.css * play.fx.dpr);
      const wide = play.css * 2.6 * (x0 < tx ? -1 : 1); // out to one side first
      play.hop(e.k, 'And back!', { colors: ['#fff', '#ffd23a', '#ff5a3c'] });
      play.fly({
        life: 0.5, front: true,
        draw(g, t, p) {
          const q = p * p * (3 - 2 * p);
          const at = (u) => [x0 + (tx - x0) * u + Math.sin(Math.PI * u) * wide, y0 + (ty - y0) * u - Math.sin(Math.PI * Math.min(1, u * 1.5)) * play.css * 1.1 * (u < 0.67)];
          const s = play.css * (1 - 0.68 * q);
          for (let k = 4; k >= 0; k--) {
            const u = q - k * 0.045;
            if (u < 0) continue;
            const [x, y] = at(u);
            g.save(); g.globalAlpha = k ? 0.16 : 1; g.translate(x, y); g.rotate(u * Math.PI * 4);
            for (const [rr, cc] of shape.cells) g.drawImage(art, (cc - shape.w / 2) * s, (rr - shape.h / 2) * s, s, s);
            g.restore();
          }
        },
      });
      sound.throw();
      play.later(190, () => sound.swat());
      play.must(500, () => {
        put();
        play.fx.ring(tx, ty, 8, 38, { width: 8, color: '#d4ff8a' });
        play.fx.stars(tx, ty, 7, { power: 0.8, size: 13 });
        const node = $(`[data-kept="${e.slot - G.KEPT}"]`, side);
        if (node) bump(node, 1.3, 360);
        sound.level(1); buzz.go([12, 24, 12]);
      });
    });
  },
  /** This swap is on the house: it takes a bit of the combo. */
  magichat(play, e) {
    play.step(120, (fast) => {
      Object.assign(play.view, { combo: e.combo, lamps: e.lamps });
      play.paintCombo();
      if (fast) return;
      play.hop(e.k, 'Presto!', LILAC);
      const [x, y] = middle(play.node.combo);
      play.fx.label(x - 4, y + 30, '\u22121', { size: 26, colors: ['#fff', '#d8a2ff'], life: 0.8, rise: -14 });
      const [bx, by] = middle(play.node.bin);
      play.fx.stars(bx, by, 9, { power: 1, size: 15, colors: ['#fff', '#e2c8ff', '#b98bff', '#ffe14a'], spread: 14 });
      sound.grow();
    });
  },
  /** The square lies in its new place. */
  tweezers(play, e) {
    const from = play.plucked;
    play.plucked = null;
    play.step(from ? 130 : 260, (fast) => {
      const { view: v } = play;
      const [x, y] = from || play.spot(e.from);
      v.board[e.from] = null;
      v.board[e.to] = { c: e.color };
      play.spare(e.saved);
      play.from = { c: G.colOf(e.to) + 0.5, r: G.rowOf(e.to) + 0.5, color: e.color };
      play.paintLine();
      if (fast) return;
      play.hop(e.k, 'Pluck!', { colors: ['#fff', '#dfe3ff', '#a9b0dc'] });
      glide(play, { c: e.color }, x, y, e.to, from ? 110 : 240);
      sound.place(1);
      buzz.go(12);
    });
    if (e.covered.length) play.step(60, (fast) => { if (!fast) for (const i of e.covered) { const [x, y] = play.spot(i); play.fx.ring(x, y, play.css * 0.4, play.css * 1.05, { color: '#7dffa0', width: 8 }); sound.cover(); } });
  },
};

/** While a combo runs the Magic Hat is over the Swap button, and swaps don't get fewer. */
export function paintHat(play) {
  const { bin } = play.node;
  const on = play.fight?.phase === 'play' && has(play, 'magichat') && play.view.combo >= N.magic && !play.view.binned;
  bin.classList.toggle('off', play.view.swaps <= 0 && !on);
  if (bin.classList.contains('magic') === on) return;
  bin.classList.toggle('magic', on);
  if (on && !calm()) { bump(bin, 1.14, 320); play.fx.stars(...middle(bin), 7, { power: 0.8, size: 13, colors: ['#fff', '#e2c8ff', '#b98bff'] }); }
}
