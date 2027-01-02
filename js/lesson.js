// The first steps, as the screen shows them: a light on the lines that matter, the place where the block goes, and a
// finger that shows how to get it there. The fight itself is in bosses.js (`lesson`), on the same rules as all others.
import { square } from './art.js';
import { calm, clamp } from './fx.js';
import * as G from './rules.js';
import { SHAPES } from './shapes.js';
import { $, $$, bump } from './ui.js';

const LOOP = 3300;    // the finger shows it once in so many ms
const REST = 1300;    // it starts when the words have been read. The very first time it matters most, so it comes sooner
const NEAR = 2.6;     // from this many squares away the block jumps to its place
const finger = matchMedia('(pointer: coarse)');
const ease = (p) => (p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) ** 2);
const part = (t, from, to) => clamp((t - from) / (to - from), 0, 1);

/** Is this the fight that teaches? */
export const on = (play) => !!play.foe.steps;

/** The screen without everything a first block doesn't need. */
export function enter(play) {
  const all = on(play);
  play.root.classList.toggle('teach', all);
  if (!all) return;
  $('.teachbar .dots', play.root).innerHTML = play.foe.steps.map(() => '<i></i>').join('');
  title(play);
}
/** The name of a step, what there is to know, and how many are done. */
function title(play, n = G.stepOf(play.run) ? play.fight.no - 1 : 0) {
  const { steps } = play.foe;
  const { name, rule } = steps[n];
  const { does } = play.node;
  play.node.name.textContent = name;
  play.node.name.style.fontSize = '';
  play.lined = null; // a real fight writes something else there
  does.className = does.style.cssText = '';
  does.textContent = rule;
  const dots = $('.teachbar .dots', play.root);
  dots.setAttribute('aria-label', `Step ${n + 1} of ${steps.length}`);
  $$('i', dots).forEach((dot, k) => { dot.className = k < n ? 'done' : k === n ? 'on' : ''; });
}

/** Everything has been shown: the next step begins. */
export function coach(play) {
  const step = G.stepOf(play.run);
  if (!step || play.lesson) return;
  const now = performance.now();
  play.lesson = { ...step, t0: now, from: now + (play.fight.no > 1 ? REST : 500) };
  title(play);
  play.hint(step.says);
  play.wake();
}
/** The block is where it goes: one dot more is green. */
export function placed(play) {
  if (!play.lesson) return;
  play.lesson = null;
  const dot = $('.teachbar .dots .on', play.root);
  if (!dot) return;
  dot.className = 'done';
  bump(dot, 1.7, 340);
}

/** Where the block in hand goes: only one place counts, and from anywhere near it the block jumps there. */
export function goal(play, x, y) {
  const [r, c] = play.lesson?.at || G.stepOf(play.run).at;
  const far = Math.hypot(r - y, c - x);
  return far < NEAR ? { r, c, far } : null;
}
/** It was let go somewhere else, or only tapped. */
export function missed(play, tap) {
  const { lesson: me } = play;
  if (!me) return;
  me.from = performance.now() + 700;
  play.hint(tap ? 'Press the block, hold it, and <b>drag it up</b> to the gap.' : 'Almost! Let go when it is over the <b>glowing gap</b>.');
}

/** On the board: everything goes dark but what matters, and the place for the block glows. */
export function draw(play, g, now) {
  const { lesson: me, cell, pad, map, dpr } = play;
  if (!me) return;
  const k = part(now, me.t0, me.t0 + 320);
  const { cells } = SHAPES[me.s];
  const [r0, c0] = me.at;
  const lit = new Set([...(me.rows || []).flatMap((n) => G.lineOf('row', n)), ...(me.cols || []).flatMap((n) => G.lineOf('col', n)), ...(me.also || []).map(([r, c]) => G.at(r, c)), ...cells.map(([r, c]) => G.at(r0 + r, c0 + c))]);
  g.fillStyle = `rgba(14, 18, 78, ${0.56 * k})`;
  for (const i of map.cells) if (!lit.has(i)) g.fillRect(pad + G.colOf(i) * cell, pad + G.rowOf(i) * cell, cell, cell);
  if (!play.drag?.ghost) {
    const q = calm() ? 0.7 : 0.5 + 0.5 * Math.sin((now - me.t0) / 210);
    const mine = new Set(cells.map(([r, c]) => `${r},${c}`));
    const art = square({ c: me.c }, cell);
    g.globalAlpha = k * (0.16 + 0.2 * q);
    for (const [r, c] of cells) g.drawImage(art, pad + (c0 + c) * cell, pad + (r0 + r) * cell, cell, cell);
    // A line around all of its squares, not around each.
    g.beginPath();
    const [x, y, e] = [(c) => pad + (c0 + c) * cell, (r) => pad + (r0 + r) * cell, cell * 0.04];
    for (const [r, c] of cells) {
      if (!mine.has(`${r - 1},${c}`)) { g.moveTo(x(c) + e, y(r) + e); g.lineTo(x(c + 1) - e, y(r) + e); }
      if (!mine.has(`${r + 1},${c}`)) { g.moveTo(x(c) + e, y(r + 1) - e); g.lineTo(x(c + 1) - e, y(r + 1) - e); }
      if (!mine.has(`${r},${c - 1}`)) { g.moveTo(x(c) + e, y(r) + e); g.lineTo(x(c) + e, y(r + 1) - e); }
      if (!mine.has(`${r},${c + 1}`)) { g.moveTo(x(c + 1) - e, y(r) + e); g.lineTo(x(c + 1) - e, y(r + 1) - e); }
    }
    g.lineCap = 'round';
    g.globalAlpha = k * (0.3 + 0.3 * q); g.strokeStyle = '#fff6a8'; g.lineWidth = (7 + 5 * q) * dpr; g.stroke();
    g.globalAlpha = k; g.strokeStyle = '#fff'; g.lineWidth = 3 * dpr; g.stroke();
  }
  g.globalAlpha = 1;
  // The finger comes back whenever nobody holds the block.
  if (!play.drag && !play.back && !play.fx.held && now > me.from) play.fx.held = (g2, t) => show(play, g2, t);
}

/** A finger takes a see-through copy of the block to its place, again and again. With less motion an arrow points there. */
function show(play, g, now) {
  const { lesson: me, fx } = play;
  if (!me || play.drag || play.back || play.run !== play.shown) { fx.held = null; return; }
  const { css } = play;
  const { cells, w, h } = SHAPES[me.s];
  const [sx, sy] = play.slotCenter(play.fight.tray.findIndex(Boolean));
  const [gx, gy] = play.spot(G.at(...me.at)).map((v, k) => v + ((k ? h : w) - 1) * css * 0.5);
  if (calm()) { arrow(g, sx, sy - css * 0.9, gx, gy + (h * css) / 2 + 12, $('#say > div')?.getBoundingClientRect()); return; }
  const t = ((now - me.from) % LOOP) / 1000;
  const [came, press, way, drop, gone] = [part(t, 0, 0.25), part(t, 0.25, 0.45), ease(part(t, 0.45, 1.5)), part(t, 1.75, 1.95), part(t, 2.05, 2.4)];
  // A real finger holds the block from below, so that it doesn't hide it.
  const lift = finger.matches ? play.lift + (h * css) / 2 : 0;
  const [fx1, fy1] = [gx, finger.matches ? (gy + lift + 0.24 * sy) / 1.24 : gy];
  const [px, py] = [sx + (fx1 - sx) * way, sy + (fy1 - sy) * way];
  const up = (lift + (finger.matches ? (sy - py) * 0.24 : 0)) * ease(press);
  const small = play.traySize(play.fight.tray.find(Boolean)) / play.dpr;
  const size = small + (css - small) * ease(press);
  if (press > 0 && gone < 1) {
    const art = square({ c: me.c }, size * fx.dpr);
    const [x, y] = [px - (w * size) / 2, py - up - (h * size) / 2];
    g.globalAlpha = 0.86 * press * (1 - gone);
    for (const [r, c] of cells) g.drawImage(art, x + c * size, y + r * size, size, size);
  }
  // The finger: a soft white dot that gets smaller as it presses.
  const seen = came * (1 - drop);
  if (seen > 0) {
    const r = 19 * (1.35 - 0.35 * press + 0.5 * drop);
    g.globalAlpha = 0.3 * seen; g.fillStyle = '#14184a'; g.beginPath(); g.arc(px, py + 5, r + 3, 0, 7); g.fill();
    g.globalAlpha = 0.78 * seen; g.fillStyle = '#fff'; g.beginPath(); g.arc(px, py, r, 0, 7); g.fill();
    g.globalAlpha = seen; g.lineWidth = 3; g.strokeStyle = '#14184a'; g.stroke();
    g.globalAlpha = 0.5 * seen; g.lineWidth = 3; g.strokeStyle = '#7db4ff'; g.beginPath(); g.arc(px, py, r * 0.62, 0, 7); g.stroke();
  }
  // A ring where it presses down.
  if (press > 0 && way < 0.3) {
    const q = part(t, 0.25, 0.75);
    g.globalAlpha = 0.8 * (1 - q); g.lineWidth = 5 * (1 - q) + 1; g.strokeStyle = '#fff'; g.beginPath(); g.arc(px, py, 22 + 30 * q, 0, 7); g.stroke();
  }
  g.globalAlpha = 1;
}
/** Dots from here to there, but not over the words, and a point at the end. */
function arrow(g, x, y, tx, ty, words = { left: 0, right: 0, top: 0, bottom: 0 }) {
  const n = Math.floor(Math.hypot(tx - x, ty - y) / 17);
  const dots = Array.from({ length: n }, (_, k) => [x + ((tx - x) * k) / n, y + ((ty - y) * k) / n]).filter(([a, b]) => a < words.left - 10 || a > words.right + 10 || b < words.top - 12 || b > words.bottom + 15);
  g.lineCap = g.lineJoin = 'round';
  for (const [color, wide] of [['#14184a', 13], ['#fff', 7]]) {
    g.strokeStyle = g.fillStyle = color; g.lineWidth = wide;
    for (const [a, b] of dots) { g.beginPath(); g.arc(a, b, wide / 2, 0, 7); g.fill(); }
    const a = Math.atan2(ty - y, tx - x);
    g.beginPath(); g.moveTo(tx - 17 * Math.cos(a - 0.6), ty - 17 * Math.sin(a - 0.6)); g.lineTo(tx, ty); g.lineTo(tx - 17 * Math.cos(a + 0.6), ty - 17 * Math.sin(a + 0.6)); g.stroke();
  }
}
