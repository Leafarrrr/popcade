// What a level with a rule of its own looks like: golden lines, rows that move along, and a board on which blocks fall.
// `floor` draws what lies under the squares, `over` what lies on top of them. The rules are in bosses.js and rules.js.
import * as G from './rules.js';
import { INK } from './art.js';
import { calm, clamp, out } from './fx.js';
import { SHAPES } from './shapes.js';
import { buzz, sound } from './sound.js';

/** A row or a column as a box on the board's canvas: [x, y, width, height]. */
function boxOf({ cell: s, pad }, way, n) {
  const [a, b] = G.endsOf(way, G.lineOf(way, n));
  return way === 'row' ? [pad + a * s, pad + n * s, (b - a) * s, s] : [pad + n * s, pad + a * s, s, (b - a) * s];
}
/** The golden lines on the screen: [row or col, its number, since when]. */
const goldOf = ({ view: { gold } }) => (gold ? [...gold.rows.map((n) => ['row', n]), ...gold.cols.map((n) => ['col', n])].map(([way, n]) => [way, n, gold.t0?.[way + n] || 0]) : []);
/** How far a line that has just turned golden is: it gets there from one end to the other. */
const come = (t0, now) => (calm() ? 1 : out(clamp((now - t0) / 520, 0, 1)));

function chevron(g, x, y, along, across) {
  g.beginPath();
  if (along) { g.moveTo(x - along, y - across); g.lineTo(x + along, y); g.lineTo(x - along, y + across); } else { g.moveTo(x - across, y - across * 0.62); g.lineTo(x, y + across * 0.62); g.lineTo(x + across, y - across * 0.62); }
  g.stroke();
}

export function floor(play, g, now) {
  const { view: v, map, cell: s, pad, drag } = play;
  for (const [way, n, t0] of goldOf(play)) {
    const line = G.lineOf(way, n);
    const p = come(t0, now) * line.length;
    line.forEach((i, k) => {
      const q = clamp(p - k, 0, 1);
      if (!q || v.board[i]) return;
      const [x, y] = [pad + G.colOf(i) * s, pad + G.rowOf(i) * s];
      g.globalAlpha = q * (0.48 + (calm() ? 0 : 0.1 * Math.sin(now / 340 - k * 0.7)));
      g.fillStyle = '#e39a1c';
      g.beginPath(); g.roundRect(x + s * 0.05, y + s * 0.05, s * 0.9, s * 0.9, s * 0.18); g.fill();
      g.fillStyle = '#ffcf45';
      g.beginPath(); g.roundRect(x + s * 0.15, y + s * 0.13, s * 0.7, s * 0.68, s * 0.13); g.fill();
    });
  }
  g.globalAlpha = 1;
  g.lineCap = g.lineJoin = 'round';
  if (v.belts) {
    const pull = calm() ? 1 : out(clamp((now - (play.beltAt || 0)) / 300, 0, 1)); // it runs with the squares, by one
    for (const { n, d } of v.belts) {
      const [x, y, w, h] = boxOf(play, 'row', n);
      g.save();
      g.beginPath();
      for (const i of map.rows[n]) g.rect(pad + G.colOf(i) * s, y, s, h);
      g.clip();
      g.fillStyle = 'rgba(84, 170, 255, .26)'; g.fillRect(x, y, w, h);
      g.strokeStyle = 'rgba(190, 230, 255, .62)'; g.lineWidth = s * 0.085;
      const off = ((((calm() ? 0 : now / 1700) + pull) * d) % 1 + 1) % 1;
      for (let k = -1; k <= w / s; k++) chevron(g, x + (k + 0.5 + off) * s, y + h / 2, s * 0.12 * d, s * 0.2);
      g.restore();
    }
  }
  if (v.drop) {
    // Something is always on its way down here, wherever there is room for it.
    g.save();
    g.beginPath();
    for (const i of map.cells) if (!v.board[i]) g.rect(pad + G.colOf(i) * s, pad + G.rowOf(i) * s, s, s);
    g.clip();
    g.strokeStyle = 'rgba(160, 200, 255, .3)'; g.lineWidth = s * 0.075;
    const off = calm() ? 0.5 : (now / 1100) % 3;
    for (let c = 0; c < map.w; c++) for (let k = -3; k < map.h; k += 3) chevron(g, pad + (c + 0.5) * s, pad + (k + ((c * 2) % 3) + off + 0.5) * s, 0, s * 0.17);
    // The way down for the block in hand.
    const ghost = drag?.ghost;
    if (ghost?.fall > 0) {
      const { cells } = SHAPES[drag.piece.s];
      for (const c of new Set(cells.map(([, x]) => x))) {
        const tops = cells.filter(([, x]) => x === c).map(([y]) => y);
        const [top, low] = [pad + (ghost.r - ghost.fall + Math.min(...tops)) * s, pad + (ghost.r + Math.min(...tops)) * s];
        const shade = g.createLinearGradient(0, top, 0, low);
        shade.addColorStop(0, 'rgba(255, 255, 255, .04)'); shade.addColorStop(1, 'rgba(255, 255, 255, .34)');
        g.fillStyle = shade;
        g.fillRect(pad + (ghost.c + c) * s + s * 0.1, top, s * 0.8, low - top);
      }
    }
    g.restore();
  }
}

export function over(play, g, now) {
  const { view: v, cell: s, pad, dpr, drag } = play;
  for (const [way, n, t0] of goldOf(play)) {
    const [x, y, w, h] = boxOf(play, way, n);
    const p = come(t0, now);
    const flat = way === 'row';
    const hit = drag?.ghost?.[flat ? 'rows' : 'cols']?.includes(n); // the block in hand would pop it
    const q = calm() ? 0.5 : 0.5 + 0.5 * Math.sin(now / (hit ? 80 : 330) + n);
    const box = (by) => { g.beginPath(); g.roundRect(x - by, y - by, w + by * 2, h + by * 2, s * 0.2 + by); };
    g.save();
    if (p < 1) { g.beginPath(); if (flat) g.rect(x - s, y - s, (w + s * 2) * p, h + s * 2); else g.rect(x - s, y - s, w + s * 2, (h + s * 2) * p); g.clip(); }
    g.globalAlpha = 0.5; g.strokeStyle = INK; g.lineWidth = 5.5 * dpr; box(0); g.stroke();
    g.globalAlpha = 0.78 + 0.22 * q; g.strokeStyle = hit ? '#fff3a8' : '#ffc928'; g.lineWidth = (hit ? 4 : 2.8) * dpr; box(0); g.stroke();
    const gleam = ((now / 1000 + n * 0.6) % 2.8) / 0.8;
    if (!calm() && gleam < 1) {
      // A gleam runs along it.
      box(1.5 * dpr); g.clip();
      const at = (flat ? x : y) + (flat ? w : h) * (gleam * 1.3 - 0.15);
      const shine = flat ? g.createLinearGradient(at - s, 0, at + s, 0) : g.createLinearGradient(0, at - s, 0, at + s);
      shine.addColorStop(0, 'rgba(255, 244, 190, 0)'); shine.addColorStop(0.5, 'rgba(255, 244, 190, .62)'); shine.addColorStop(1, 'rgba(255, 244, 190, 0)');
      g.globalAlpha = 1; g.fillStyle = shine; g.fillRect(x - s, y - s, w + s * 2, h + s * 2);
    }
    g.restore();
    // A star on the rim at both ends, so it can be seen on a full board as well.
    const r = pad * (0.66 + 0.08 * q) * Math.min(1, p * 1.5);
    for (const side of [-1, 1]) star(g, flat ? (side < 0 ? x - pad / 2 : x + w + pad / 2) : x + w / 2, flat ? y + h / 2 : side < 0 ? y - pad / 2 : y + h + pad / 2, r, dpr);
  }
  if (v.belts) for (const { n, d } of v.belts) {
    const [x, y, w, h] = boxOf(play, 'row', n);
    for (const [color, wide] of [[INK, 4.4], ['#7fd0ff', 2.2]]) {
      g.globalAlpha = 0.9; g.strokeStyle = color; g.lineWidth = wide * dpr;
      for (const at of [y, y + h]) { g.beginPath(); g.moveTo(x, at); g.lineTo(x + w, at); g.stroke(); }
    }
    g.globalAlpha = 1;
    const kick = calm() ? 0 : 1 - out(clamp((now - (play.beltAt || 0)) / 300, 0, 1));
    for (const at of [x - pad / 2, x + w + pad / 2]) {
      const [cx, cy, r] = [at + d * kick * pad * 0.3, y + h / 2, pad * 0.74];
      g.beginPath(); g.moveTo(cx - d * r * 0.72, cy - r); g.lineTo(cx + d * r, cy); g.lineTo(cx - d * r * 0.72, cy + r); g.closePath();
      g.lineJoin = 'round';
      g.strokeStyle = INK; g.lineWidth = 4 * dpr; g.stroke();
      g.fillStyle = '#7fd8ff'; g.fill();
    }
  }
  g.globalAlpha = 1;
}
function star(g, x, y, r, dpr) {
  if (r <= 0) return;
  g.beginPath();
  for (let k = 0; k < 10; k++) { const [a, far] = [(k * Math.PI) / 5 - Math.PI / 2, k % 2 ? r * 0.5 : r]; g.lineTo(x + Math.cos(a) * far, y + Math.sin(a) * far); }
  g.closePath();
  g.lineJoin = 'round';
  g.strokeStyle = INK; g.lineWidth = 3.6 * dpr; g.stroke();
  g.fillStyle = '#ffd83a'; g.fill();
}

// ================================================================ what happens there

/** A golden line that pops is gone at once: the next one comes with the event after it. Gives back which lines were golden, as row3 or col0. */
export function popped(play, e) {
  const { view: { gold } } = play;
  const hit = new Set(gold && !e.idle ? [...e.rows.filter((n) => gold.rows.includes(n)).map((n) => `row${n}`), ...e.cols.filter((n) => gold.cols.includes(n)).map((n) => `col${n}`)] : []);
  if (hit.size) { gold.rows = gold.rows.filter((n) => !hit.has(`row${n}`)); gold.cols = gold.cols.filter((n) => !hit.has(`col${n}`)); }
  return hit;
}

export const ON = {
  /** These lines are golden now. */
  gild(play, e) {
    play.step(e.first ? 0 : 90, (fast) => {
      const { view: v, fx } = play;
      const was = goldOf(play).map(([way, n]) => way + n);
      const now = performance.now();
      const fresh = [...e.gold.rows.map((n) => ['row', n]), ...e.gold.cols.map((n) => ['col', n])].filter(([way, n]) => !was.includes(way + n));
      v.gold = { rows: e.gold.rows.slice(), cols: e.gold.cols.slice(), t0: { ...v.gold?.t0, ...Object.fromEntries(fresh.map(([way, n], k) => [way + n, fast ? 0 : now + k * 130])) } };
      if (fast || calm()) return;
      fresh.forEach(([way, n], k) => G.lineOf(way, n).forEach((i, j) => play.later(k * 130 + j * 45, () => { fx.stars(...play.spot(i), 2, { power: 0.6, size: 14, five: true, colors: ['#fff6b0', '#ffc41c'], spread: play.css * 0.3 }); if (!k && j % 2 === 0) sound.count(j / 2); })));
    });
  },
  /** The belts run: all that is on them moves along by one square, and what leaves the board comes back on the other side. */
  convey(play, e) {
    play.step(170, (fast) => {
      const { view: v, map } = play;
      if (!fast) play.beltAt = performance.now();
      for (const { n, d } of e.belts) {
        const lane = map.rows[n];
        const was = lane.map((i) => v.board[i]);
        lane.forEach((from, k) => {
          const to = lane[(k + d + lane.length) % lane.length];
          v.board[to] = was[k];
          if (fast || calm() || !was[k]) return;
          const dx = G.colOf(from) - G.colOf(to);
          if (Math.sign(dx) === -d) play.start('shift', to, 260, { dx, dy: 0 }); else play.start('enter', to, 260, { d });
        });
      }
      play.paintLine();
      if (fast) return;
      sound.belt();
    });
  },
  /** Warnings sink with what they would land on. */
  sag(play, e) {
    play.step(0, () => {
      const { view: v } = play;
      if (v.marks) v.marks = e.marks.map((m) => ({ ...m, t0: 0 }));
      play.paintLine();
    });
  },
};

/** What was above a row that popped comes down, by itself: in a drop zone, or with an Avalanche. */
export function sink(play, e) {
  play.step(330, (fast) => {
    const { view: v } = play;
    const was = v.board.slice();
    for (const [from] of e.falls) v.board[from] = null;
    for (const [from, to] of e.falls) { v.board[to] = was[from]; if (!fast) play.start('slide', to, 330, { rise: G.rowOf(to) - G.rowOf(from), wait: (play.map.h - G.rowOf(to)) * 7 }); }
    if (v.marks) v.marks = e.marks.map((m) => ({ ...m, t0: 0 }));
    const low = Math.max(...e.falls.map(([, to]) => G.rowOf(to)));
    play.from = { c: play.map.w / 2, r: low + 0.5, color: play.from?.color ?? 4 };
    play.paintLine();
    if (fast) return;
    play.later(230, () => { play.punch(2 + Math.min(4, e.falls.length * 0.2)); sound.land(); buzz.go(14); });
  });
}
