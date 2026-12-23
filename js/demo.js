// The last fight on a haunted map belongs to someone else: the cabinet's own player, the one who plays
// the demo when nobody is at the controls. He is grey like an old recording: a hand that comes up from below the
// screen (the user's painted gloves, in hand.js), words he types on the glass in the cabinet's pixel letters,
// and the handprints he leaves. The rules of his fight are in engine.js. This is how it looks, and what he
// remembers.
import * as E from './engine.js';
import { INK, square } from './art.js';
import { CHAMP } from './champs.js';
import { FINAL_BOSS, LAST_STAGE, levelName } from './content.js';
import { calm, clamp, out, rnd } from './fx.js';
import { sticker, stickerImage } from './icons.js';
import { CUFF, handOut, handPoint, handPose, handReady, loadHands, paintArm, printArt, printScale, UNIT } from './hand.js';
import { colOf, MAP, rowOf } from './maps.js';
import * as music from './music.js';
import { mascot, paintTitles, paintedHead, sparkles, title as bigTitle } from './looks.js';
import * as C from './champ-view.js';
import { menu as pauseMenu } from './screens.js';
import { SHAPES } from './shapes.js';
import { buzz, sound } from './sound.js';
import { meta, saveMeta, today } from './store.js';
import { $, bump, closeCover, coverOpen, fmt, middle, move, openCover, seat, sheetOpen } from './ui.js';

// ================================================================ what he remembers

/** His memory, kept with the records: how often he was met, won and lost to, and the lines he only says once. */
export function story() {
  const s = (meta.story ||= {});
  s.met ||= 0;
  s.won ||= 0;
  s.lost ||= 0;
  s.said ||= {};
  return s;
}

/** Between midnight and five in the morning, or when the test panel says so. */
const late = () => new Date().getHours() < 5 || !!meta.test?.night;

/** True while the level on the screen is his fight. */
export const isHis = (run) => !!run?.level && E.hasQuirk(run, 'his');

// ================================================================ the cabinet's letters
//
// Each letter is a grid 5 pixels wide (some are narrower) and up to 9 high, row by row: capitals and
// digits fill the top 7 rows, and the tails of g, j, p, q and y hang into the last 2. '#' is a lit pixel.

const LETTERS = {
  A: '.###. #...# #...# ##### #...# #...# #...#',
  B: '####. #...# #...# ####. #...# #...# ####.',
  C: '.###. #...# #.... #.... #.... #...# .###.',
  D: '####. #...# #...# #...# #...# #...# ####.',
  E: '##### #.... #.... ####. #.... #.... #####',
  F: '##### #.... #.... ####. #.... #.... #....',
  G: '.###. #...# #.... #.### #...# #...# .####',
  H: '#...# #...# #...# ##### #...# #...# #...#',
  I: '### .#. .#. .#. .#. .#. ###',
  J: '..### ...#. ...#. ...#. #..#. #..#. .##..',
  K: '#...# #..#. #.#.. ##... #.#.. #..#. #...#',
  L: '#.... #.... #.... #.... #.... #.... #####',
  M: '#...# ##.## #.#.# #.#.# #...# #...# #...#',
  N: '#...# ##..# #.#.# #..## #...# #...# #...#',
  O: '.###. #...# #...# #...# #...# #...# .###.',
  P: '####. #...# #...# ####. #.... #.... #....',
  Q: '.###. #...# #...# #...# #.#.# #..#. .##.#',
  R: '####. #...# #...# ####. #.#.. #..#. #...#',
  S: '.###. #...# #.... .###. ....# #...# .###.',
  T: '##### ..#.. ..#.. ..#.. ..#.. ..#.. ..#..',
  U: '#...# #...# #...# #...# #...# #...# .###.',
  V: '#...# #...# #...# #...# #...# .#.#. ..#..',
  W: '#...# #...# #...# #.#.# #.#.# #.#.# .#.#.',
  X: '#...# #...# .#.#. ..#.. .#.#. #...# #...#',
  Y: '#...# #...# .#.#. ..#.. ..#.. ..#.. ..#..',
  Z: '##### ....# ...#. ..#.. .#... #.... #####',
  a: '..... ..... .###. ....# .#### #...# .####',
  b: '#.... #.... ####. #...# #...# #...# ####.',
  c: '.... .... .### #... #... #... .###',
  d: '....# ....# .#### #...# #...# #...# .####',
  e: '..... ..... .###. #...# ##### #.... .###.',
  f: '..## .#.. ###. .#.. .#.. .#.. .#..',
  g: '..... ..... .#### #...# #...# .#### ....# .###.',
  h: '#.... #.... #.##. ##..# #...# #...# #...#',
  i: '# . # # # # #',
  j: '..# ... ..# ..# ..# ..# ..# #.# .#.',
  k: '#... #... #..# #.#. ##.. #.#. #..#',
  l: '#. #. #. #. #. #. .#',
  m: '..... ..... ##.#. #.#.# #.#.# #.#.# #.#.#',
  n: '..... ..... #.##. ##..# #...# #...# #...#',
  o: '..... ..... .###. #...# #...# #...# .###.',
  p: '..... ..... ####. #...# #...# ####. #.... #....',
  q: '..... ..... .#### #...# #...# .#### ....# ....#',
  r: '.... .... #.## ##.. #... #... #...',
  s: '..... ..... .#### #.... .###. ....# ####.',
  t: '.#.. .#.. ###. .#.. .#.. .#.. ..##',
  u: '..... ..... #...# #...# #...# #..## .##.#',
  v: '..... ..... #...# #...# #...# .#.#. ..#..',
  w: '..... ..... #...# #...# #.#.# #.#.# .#.#.',
  x: '..... ..... #...# .#.#. ..#.. .#.#. #...#',
  y: '..... ..... #...# #...# #...# .#### ....# .###.',
  z: '..... ..... ##### ...#. ..#.. .#... #####',
  0: '.###. #...# #..## #.#.# ##..# #...# .###.',
  1: '.#. ##. .#. .#. .#. .#. ###',
  2: '.###. #...# ....# ...#. ..#.. .#... #####',
  3: '##### ...#. ..#.. ...#. ....# #...# .###.',
  4: '...#. ..##. .#.#. #..#. ##### ...#. ...#.',
  5: '##### #.... ####. ....# ....# #...# .###.',
  6: '..##. .#... #.... ####. #...# #...# .###.',
  7: '##### ....# ...#. ..#.. .#... .#... .#...',
  8: '.###. #...# #...# .###. #...# #...# .###.',
  9: '.###. #...# #...# .#### ....# ...#. .##..',
  '.': '. . . . . . #',
  ',': '.. .. .. .. .. .# .# #.',
  "'": '# #',
  '?': '.###. #...# ....# ...#. ..#.. ..... ..#..',
  '!': '# # # # # . #',
  '-': '... ... ... ###',
  ':': '. . # . . # .',
  '/': '....# ...#. ...#. ..#.. .#... .#... #....',
  '(': '..# .#. #.. #.. #.. .#. ..#',
  ')': '#.. .#. ..# ..# ..# .#. #..',
  '+': '..... ..#.. ..#.. ##### ..#.. ..#..',
  '&': '.##.. #..#. #.#.. .#... #.#.# #..#. .##.#',
  '#': '.#.#. ##### .#.#. .#.#. ##### .#.#.',
  '>': '#... .#.. ..#. ...# ..#. .#.. #...',
  '<': '...# ..#. .#.. #... .#.. ..#. ...#',
  '=': '..... ..... ##### ..... #####',
  '·': '. . . #',
  '…': '..... ..... ..... ..... ..... ..... #.#.#',
  '×': '..... #...# .#.#. ..#.. .#.#. #...#',
  '_': '..... ..... ..... ..... ..... ..... #####',
  '*': '..... #.#.# .###. ##### .###. #.#.#',
  '▶': '#... ##.. ###. #### ###. ##.. #...',
};
const GLYPHS = {};
for (const [ch, art] of Object.entries(LETTERS)) {
  const rows = art.split(' ');
  GLYPHS[ch] = { w: rows[0].length, on: rows.flatMap((row, y) => [...row].flatMap((p, x) => (p === '#' ? [[x, y]] : []))) };
}
GLYPHS[' '] = { w: 3, on: [] };
GLYPHS['’'] = GLYPHS["'"];
GLYPHS['—'] = GLYPHS['-'];
const glyphOf = (ch) => GLYPHS[ch] || GLYPHS[ch.toLowerCase()] || GLYPHS[ch.toUpperCase()] || GLYPHS['?'];
const ROWS = 9;      // a line of letters, tails included
const LEADING = 11;  // from one line to the next

/** How many letter pixels wide `text` is. */
export const textWidth = (text) => [...text].reduce((n, ch, i) => n + glyphOf(ch).w + (i ? 1 : 0), 0);

const lineCache = new Map();
/** One line of letters on a canvas of its own, `px` device pixels to a letter pixel. */
function lineCanvas(text, px, color) {
  const key = `${text}|${px}|${color}`;
  let canvas = lineCache.get(key);
  if (canvas) return canvas;
  canvas = document.createElement('canvas');
  canvas.width = Math.max(1, textWidth(text) * px);
  canvas.height = ROWS * px;
  const g = canvas.getContext('2d');
  g.fillStyle = color;
  let x = 0;
  for (const ch of text) {
    const { w, on } = glyphOf(ch);
    for (const [gx, gy] of on) g.fillRect((x + gx) * px, gy * px, px, px);
    x += w + 1;
  }
  if (lineCache.size > 160) lineCache.clear();
  lineCache.set(key, canvas);
  return canvas;
}

/** Breaks `text` at spaces into lines of at most `most` letters. */
function wrap(text, most) {
  const fill = (limit) => {
    const lines = [];
    let line = '';
    for (const word of text.split(' ')) {
      if (line && `${line} ${word}`.length > limit) { lines.push(line); line = word; } else line = line ? `${line} ${word}` : word;
    }
    lines.push(line);
    return lines;
  };
  // The lines as even as they can be, so no word is left alone at the end: "that's 2 / for me.", not "that's 2 for / me.".
  const lines = fill(most);
  for (let limit = Math.ceil(text.length / lines.length); lines.length > 1 && limit < most; limit++) {
    const even = fill(limit);
    if (even.length === lines.length) return even;
  }
  return lines;
}

/**
 * Draws `text` in the cabinet's letters, glowing a little, with its middle at (x, y) in CSS pixels and `px` CSS
 * pixels to a letter pixel. `full` is everything that is being typed, so the lines break where they will in the end.
 */
export function pixelText(g, text, x, y, px, { full = text, color = '#eef2ff', alpha = 1, cursor = false, room = Infinity, dpr = 1 } = {}) {
  const rows = wrap(full, Math.max(4, Math.floor(room / (px * 6))));
  const d = Math.max(1, Math.round(px * dpr)); // whole device pixels, so the letters stay sharp
  const unit = d / dpr;
  const high = (rows.length * LEADING - (LEADING - ROWS)) * unit;
  let left = text.length;
  let caret = null;
  g.save();
  rows.forEach((row, k) => {
    const shown = row.slice(0, clamp(left, 0, row.length));
    const lx = x - (textWidth(row) * unit) / 2;
    const ly = y - high / 2 + k * LEADING * unit;
    if (shown) {
      const face = lineCanvas(shown, d, color);
      const [w, h] = [face.width / dpr, face.height / dpr];
      g.globalAlpha = alpha * 0.75;
      g.drawImage(lineCanvas(shown, d, INK), lx + unit, ly + unit, w, h);
      g.globalAlpha = alpha;
      g.shadowColor = 'rgba(170, 196, 255, .75)';
      g.shadowBlur = unit * 4 * dpr;
      g.drawImage(face, lx, ly, w, h);
      g.shadowBlur = 0;
      g.shadowColor = 'transparent';
    }
    if (!caret && (left <= row.length || k === rows.length - 1)) caret = [lx + (shown ? (textWidth(shown) + 1) * unit : 0), ly];
    left -= row.length + 1;
  });
  if (cursor && caret) {
    g.globalAlpha = alpha;
    g.fillStyle = color;
    g.fillRect(caret[0], caret[1], 5 * unit, 7 * unit);
  }
  g.restore();
}

/** A canvas with a line of letters on it, for the page: `px` CSS pixels to a letter pixel. */
export function pixelCanvas(text, px, color = '#3a3f58') {
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const face = lineCanvas(text, Math.max(1, Math.round(px * dpr)), color);
  const canvas = document.createElement('canvas');
  canvas.width = face.width;
  canvas.height = face.height;
  canvas.getContext('2d').drawImage(face, 0, 0);
  canvas.style.width = `${face.width / dpr}px`;
  canvas.style.height = `${face.height / dpr}px`;
  return canvas;
}

// ================================================================ things that move over the whole game

const EASE = {
  inout: (p) => (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2),
  out,
  in: (p) => p * p * p,
  linear: (p) => p,
  back: (p) => 1 + 2.2 * (p - 1) ** 3 + 1.2 * (p - 1) ** 2, // a little past, and back
};

/**
 * Something drawn on the effects layer that goes from one state to the next: numbers move smoothly, but for a
 * pose; anything else changes when its move starts. `to` queues a move after the ones before it; 'hide' as `then`
 * ends it.
 */
class Actor {
  constructor(fx, paint, front = true) {
    Object.assign(this, { fx, paintIt: paint, front, base: null, moves: [], end: 0, effect: null });
  }

  /** Jumps to a state at once, from wherever it is now; moves still to come are dropped. */
  set(state) {
    this.base = { ...((this.base && this.at()) || {}), ...state };
    this.moves = [];
    this.end = performance.now();
    this.show();
    return this;
  }

  to(state, ms, ease = 'inout', then = null) {
    const t0 = Math.max(performance.now(), this.end);
    this.moves.push({ t0, ms: Math.max(1, ms), state, ease: EASE[ease] || ease, then });
    this.end = t0 + ms;
    this.show();
    return this;
  }

  stop() {
    Object.assign(this, { base: null, moves: [], end: 0 });
    if (this.effect) this.effect.life = 0;
    this.effect = null;
  }

  show() {
    const list = this.front ? this.fx.front : this.fx.back;
    if (!this.effect || !list.includes(this.effect)) this.effect = this.fx.add({ life: 1e6, draw: (g) => this.paint(g) }, this.front);
  }

  /** The state at time `t`. */
  at(t = performance.now()) {
    while (this.moves.length && t >= this.moves[0].t0 + this.moves[0].ms) {
      const done = this.moves.shift();
      this.base = { ...this.base, ...done.state };
      if (done.then === 'hide') { this.stop(); return null; }
    }
    if (!this.base) return null;
    const next = this.moves[0];
    if (!next || t < next.t0) return this.base;
    const p = next.ease((t - next.t0) / next.ms);
    const state = { ...this.base };
    for (const [k, v] of Object.entries(next.state)) state[k] = typeof v === 'number' && typeof this.base[k] === 'number' && k !== 'pose' ? this.base[k] + (v - this.base[k]) * p : v;
    return state;
  }

  paint(g) {
    const now = performance.now();
    const state = this.at(now);
    if (state) this.paintIt(g, state, now);
  }
}

/** Words he types on the glass, a letter at a time, each with a beep. */
class Glass {
  constructor(fx) { Object.assign(this, { fx, ops: [], end: 0, effect: null, heard: 0 }); }

  /** Where the words go: their middle, the size of a letter pixel, and how wide they can be, in CSS pixels. */
  place(x, y, px, room) { Object.assign(this, { x, y, px, room }); return this; }

  get last() { return this.ops.length ? this.ops[this.ops.length - 1].to : ''; }
  type(text, per = 80) { return this.add('type', text.length * per, text); }
  erase(per = 34) { return this.add('erase', this.last.length * per, ''); }
  wait(ms) { return this.add('wait', ms, this.last); }
  fade(ms = 420) { return this.add('fade', ms, ''); }

  add(kind, ms, to) {
    const t0 = Math.max(performance.now(), this.end);
    this.ops.push({ kind, t0, t1: t0 + ms, from: this.last, to });
    this.end = t0 + ms;
    if (!this.effect || !this.fx.front.includes(this.effect)) this.effect = this.fx.add({ life: 1e6, draw: (g) => this.paint(g) }, true);
    return this;
  }

  stop() {
    Object.assign(this, { ops: [], end: 0, heard: 0 });
    if (this.effect) this.effect.life = 0;
    this.effect = null;
  }

  paint(g) {
    const now = performance.now();
    let op = null;
    for (const o of this.ops) if (o.t0 <= now) op = o;
    if (!op) return;
    const last = this.ops[this.ops.length - 1];
    if (now >= this.end && (last.kind === 'fade' || last.kind === 'erase')) { this.stop(); return; }
    const p = clamp((now - op.t0) / Math.max(1, op.t1 - op.t0), 0, 1);
    let [text, full, alpha] = [op.from, op.from, 1];
    if (op.kind === 'type') [text, full] = [op.to.slice(0, Math.ceil(p * op.to.length)), op.to];
    else if (op.kind === 'erase') text = op.from.slice(0, Math.floor((1 - p) * op.from.length));
    else if (op.kind === 'fade') alpha = 1 - p;
    if (text.length !== this.heard) {
      if (text.length > this.heard && text[text.length - 1] !== ' ') sound.beep(text.length);
      else if (text.length < this.heard) sound.beep(-1);
      this.heard = text.length;
    }
    const busy = (op.kind === 'type' || op.kind === 'erase') && p < 1;
    pixelText(g, text, this.x, this.y, this.px, { full, alpha, room: this.room, dpr: this.fx.dpr, cursor: op.kind !== 'fade' && (busy || Math.floor(now / 420) % 2 === 0) });
  }
}

// ================================================================ his hand

// How the hand looks is in hand.js: the user's painted poses, and his arm. Here it is moved, and flipped from pose to
// pose like the frames of a cartoon. His shoulder is off the bottom of the screen (once, for a thumbs down, off the
// top), so the arm always comes in from there, and the hand is turned along it.

/** The points the moves place a hand by (hand.js), from its cuff, in hand units. */
const GRIP = handPoint(4, 'hold'); // a block, held at the top of the fist
const PALM = handPoint(13, 'palm'); // a slap, which lands on its own print
const PINCH = handPoint(25, 'hold'); // a sticker, between finger and thumb
const TIP = handPoint(27, 'tip'); // the fingertips that press it down
const SWEEP = handPoint(17, 'mid');
const GRAB = handPoint(23, 'hold'); // the champion, in a fist
const KNOCK = handPoint(31, 'mid');
const THUMB = handPoint(38, 'mid');

/** A flip (see drawHand): the poses in turn, each from its time in ms, at the game's pace `q`. */
const frames = (q, ...steps) => steps.map(([ms, n]) => [ms / q, n]);

/** The pose a flip is on. Its clock starts the first time it is drawn. */
function flipAt(flip, now, mem) {
  if (mem.flip !== flip) Object.assign(mem, { flip, flipT0: now });
  let pose = flip[0][1];
  for (const [ms, n] of flip) if (now - mem.flipT0 >= ms) pose = n;
  return pose;
}

/**
 * Draws a hand on the effects layer. Its state, in CSS pixels where it is a place:
 *   pose    a pose's number (hand.js), or a flip: [[ms, pose], …], each pose from its time on, timed from the first
 *           time the flip is drawn. Poses don't blend: a new one shows when its move starts.
 *   pin     the point of the hand that goes to x, y: one of the points above; the cuff if none
 *   x, y    where the pin goes. With something held (`carry`) or about to be taken (`aim`), its middle: the pin
 *           goes to its near edge, as it sticks out of the fingers the way the pose holds things (hand.js).
 *   rx, ry  the shoulder, off the screen; with `orbit` and `ang` the pin swings round it instead of going to x, y
 *   s       its size; a a turn on top of the arm's own
 *   sq      squash: above 0 it is pressed flatter and wider
 *   lift    0 to 1: what it holds is lifted off the glass, and looks a little bigger
 *   alpha, wave (how hard it waves, from the wrist), carry (something it holds, drawn the right way up where the
 *   fingers of the pose it is in hold things) and aim (what it is about to take: only its size counts, for the pin)
 * The poses line up by the cuff, so the arm stays put as they change. `mem` keeps how fast it was moving, so it
 * leans into a move and swings back after one, the flip it is on, and where what it holds is now (`held`) and how
 * far the hand is turned (`tilt`).
 */
function drawHand(g, st, now, dpr, mem) {
  const { s = 1, a = 0, sq = 0, alpha = 1, wave = 0 } = st;
  let pose = Array.isArray(st.pose) ? flipAt(st.pose, now, mem) : st.pose;
  // A wave swings the hand from the wrist; as it swings to the left, the fingers flop that way too.
  let swing = 0;
  if (wave > 0.01 && !calm()) {
    const ph = Math.sin(now / 105);
    swing = wave * ph * 0.3;
    if (pose === 29 && wave > 0.5 && ph < -0.45) [pose, swing] = [28, swing * 0.4];
  }
  const P = handPose(pose);
  if (alpha <= 0.01 || !P) return;
  const [rx, ry] = [st.rx ?? st.x, st.ry ?? st.y + innerHeight];
  const [x, y] = st.orbit ? [rx + Math.cos(st.ang) * st.orbit, ry + Math.sin(st.ang) * st.orbit] : [st.x, st.y];
  const lean = sway(mem, x, y, now);
  // The picture is turned so that its arm, which leaves the cuff straight down, points to the shoulder.
  const turn = Math.atan2(ry - y, rx - x) - Math.PI / 2 + a + lean + swing;
  mem.tilt = turn;
  const k = s * UNIT;
  const [kx, ky] = [k * (1 + sq * 0.5), k * (1 - sq)];
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const [ux, uy] = [sin, -cos]; // the hand's up, on the screen
  /** A point of the hand, from its cuff in hand units, on the screen, with the cuff at (cx, cy). */
  const place = ([px, py], cx, cy) => [cx + px * kx * cos - py * ky * sin, cy + px * kx * sin + py * ky * cos];
  // Something held sticks out of the fingers along `out`, and reaches `far` from its middle back toward the hand:
  // the pin goes to that edge of it.
  const held = st.carry || st.aim;
  const [dx, dy] = handOut(pose);
  const [vx, vy] = [dx * cos - dy * sin, dx * sin + dy * cos];
  let far = 0;
  if (held?.ext) {
    const [hw, hh] = held.ext(st).map((n) => n * (1 + (st.lift || 0) * 0.08));
    far = Math.abs(vx) * hw + Math.abs(vy) * hh;
  }
  const pin = st.pin || [0, 0];
  const [cx, cy] = place([-pin[0], -pin[1]], x - vx * far, y - vy * far);
  // What it holds goes where the pose it is in holds things, which can be a little off the pin: when the pose
  // changes it glides there, rather than jumping.
  const want = handPoint(pose, 'hold') || pin;
  const [ox, oy] = [want[0] - pin[0], want[1] - pin[1]];
  const dt = now - (mem.offT || 0);
  if (!mem.off || dt > 150) mem.off = [ox, oy];
  else {
    const f = 1 - Math.exp(-dt / 45);
    mem.off = [mem.off[0] + (ox - mem.off[0]) * f, mem.off[1] + (oy - mem.off[1]) * f];
  }
  mem.offT = now;
  const [hx, hy] = place([pin[0] + mem.off[0], pin[1] + mem.off[1]], cx, cy);
  mem.held = [hx + vx * far, hy + vy * far];
  g.save();
  g.globalAlpha = alpha;
  if (st.carry) {
    g.save();
    g.translate(mem.held[0], mem.held[1]);
    st.carry(g, st);
    g.restore();
  }
  g.shadowColor = 'rgba(8, 10, 30, .45)';
  g.shadowBlur = 10 * dpr;
  g.shadowOffsetY = 4 * dpr;
  // The arm, from a little way under the cuff down to the shoulder.
  paintArm(g, cx + ux * 16 * k, cy + uy * 16 * k, -ux, -uy, rx, ry, CUFF * 0.9 * k, CUFF * 1.15 * k, 10 * k);
  g.translate(cx, cy);
  g.rotate(turn);
  g.scale(kx * P.k, ky * P.k);
  g.translate(-P.cuff[0], -P.cuff[1]);
  // Now and then the picture slips, like a tape that is worn.
  if (!calm() && now % 1900 < 70) {
    const cuts = [0, 0.4, 0.57, 1];
    const shift = [0, 24, -12];
    for (let n = 0; n < 3; n++) {
      const [top, bottom] = [cuts[n] * P.h, cuts[n + 1] * P.h];
      g.drawImage(P.img, P.x, P.y + top, P.w, bottom - top, shift[n], top, P.w, bottom - top);
    }
  } else g.drawImage(P.img, P.x, P.y, P.w, P.h, 0, 0, P.w, P.h);
  g.restore();
}

/** How far the hand leans: into a move as it starts, the fingers trailing, and swinging back past straight after. */
function sway(mem, x, y, now) {
  const dt = now - (mem.t || 0);
  if (!mem.t || dt > 150 || Math.hypot(x - mem.x, y - mem.y) > 240) Object.assign(mem, { lean: 0, v: 0 });
  else if (dt > 0) {
    const want = clamp((-(x - mem.x) / dt) * 0.22, -0.4, 0.4);
    for (let left = dt; left > 0; left -= 16) {
      const step = Math.min(16, left);
      mem.v += ((want - mem.lean) * 0.0004 - mem.v * 0.024) * step;
      mem.lean += mem.v * step;
    }
  }
  Object.assign(mem, { t: now, x, y });
  return calm() ? 0 : mem.lean;
}

/**
 * A block for the hand to carry: `cells` are its squares as [x, y] from its middle, in squares; st.size is a
 * square. The higher it is lifted (st.lift), the bigger it looks and the further off its shadow falls.
 */
const blockArt = (color, effect, cells, dpr) => {
  const [xs, ys] = [cells.map((c) => c[0]), cells.map((c) => c[1])];
  const [hw, hh] = [(Math.max(...xs) - Math.min(...xs) + 1) / 2, (Math.max(...ys) - Math.min(...ys) + 1) / 2];
  const draw = (g, st) => {
    const lift = st.lift || 0;
    const size = st.size * (1 + lift * 0.08);
    const art = square({ c: color, g: effect }, size * dpr);
    const a = g.globalAlpha;
    g.globalAlpha = a * (0.25 - lift * 0.07);
    g.fillStyle = INK;
    const [ox, oy] = [size * (0.1 + lift * 0.12), size * (0.32 + lift * 0.3)];
    for (const [dx, dy] of cells) { g.beginPath(); g.roundRect((dx - 0.5) * size + ox, (dy - 0.5) * size + oy, size, size, size * 0.2); g.fill(); }
    g.globalAlpha = a;
    for (const [dx, dy] of cells) g.drawImage(art, (dx - 0.5) * size, (dy - 0.5) * size, size, size);
  };
  /** How far it reaches from its middle, across and down, at st.size. */
  draw.ext = (st) => [hw * st.size, hh * st.size];
  return draw;
};

/** A boss's sticker for the hand to carry, st.size wide. */
const stickerArt = (id) => {
  const tall = () => { const img = stickerImage(id); return img.naturalWidth ? img.naturalHeight / img.naturalWidth : 1; };
  const draw = (g, st) => {
    const img = stickerImage(id);
    if (!img.complete || !img.naturalWidth) return;
    const w = st.size * (1 + (st.lift || 0) * 0.08);
    g.drawImage(img, -w / 2, (-w * tall()) / 2, w, w * tall());
  };
  draw.ext = (st) => [st.size / 2, (st.size * tall()) / 2];
  return draw;
};

/** The dark that falls over everything when the lights go out. */
function paintVeil(g, st) {
  if (st.alpha <= 0) return;
  g.globalAlpha = st.alpha;
  g.fillStyle = '#04050d';
  g.fillRect(0, 0, innerWidth, innerHeight);
}

// ================================================================ his handprint

/**
 * His handprint, `size` wide around (x, y): the painted hand's outline in a patch of fog on the glass (hand.js
 * draws it). `seed` keeps each one the same every time; `k` is the canvas's pixels to a CSS pixel.
 */
export function paintPrint(g, x, y, size, turn, alpha, seed, k = Math.min(3, window.devicePixelRatio || 1)) {
  if (alpha <= 0.01) return;
  const art = printArt(size, seed, k);
  const w = art.width / k;
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.globalAlpha *= alpha;
  g.drawImage(art, -w / 2, -w / 2, w, w);
  g.restore();
}

// ================================================================ on the play screen

const cast = new WeakMap();
/** The hands, the glass and the dark of one screen. */
function him(play) {
  let c = cast.get(play);
  if (!c) {
    loadHands();
    // Each hand keeps how it was moving, so it can lean into a move.
    const hand = () => {
      const one = new Actor(play.fx, null);
      one.mem = {};
      one.paintIt = (g, st, now) => drawHand(g, st, now, play.fx.dpr, one.mem);
      return one;
    };
    c = { hand: hand(), palm: hand(), glass: new Glass(play.fx), veil: new Actor(play.fx, paintVeil, false) };
    cast.set(play, c);
  }
  return c;
}

/** Everything of his off the screen at once. */
export function quiet(play) {
  const c = cast.get(play);
  if (c) for (const one of Object.values(c)) one.stop();
  clearTimeout(play.flickTimer);
  dim(false);
  handsOff(false);
  closeFake();
  document.documentElement.classList.remove('melt');
}

/** In his fight the sky behind the game goes grey. */
const dim = (on) => document.body.classList.toggle('dim', on);

const handSize = (play) => clamp(play.css / 32, 1, 1.6);
const pace = (play) => play.seq.speed || 1;

/** His shoulder, off the bottom of the screen, for a hand going to x: a little right of the middle, for his right hand. */
const shoulder = (x) => ({ rx: innerWidth * 0.56 + (x - innerWidth / 2) * 0.3, ry: innerHeight + clamp(innerHeight * 0.32, 200, 420) });

/**
 * Where a hand going to (x, y) waits out of sight, and goes back to: on the way from there down to the shoulder,
 * low enough that nothing shows. `tall` is how far it, and what it holds, reach up above (x, y).
 */
function below(x, y, { rx, ry }, tall) {
  const low = innerHeight + tall + 30;
  const t = (low - y) / Math.max(1, ry - y);
  return { x: x + (rx - x) * t, y: low };
}

/** The same for a hand that comes down from a shoulder above the screen: `tall` is how far it reaches below (x, y). */
function above(x, y, { rx, ry }, tall) {
  const high = -tall - 30;
  const t = (y - high) / Math.max(1, y - ry);
  return { x: x + (rx - x) * t, y: high };
}

/** The glass over the board: words go in its middle. */
function onBoard(play, glass) {
  const box = play.node.board.getBoundingClientRect();
  return glass.place(box.left + box.width / 2, box.top + box.height / 2, clamp(play.css * 0.085, 2, 4.4), box.width * 0.84);
}

/** How long it takes to type, wait and wipe these lines, `per` ms to a letter. */
const sayTime = (lines, per, hold) => lines.reduce((t, line, k) => t + line.length * per + hold + (k < lines.length - 1 ? line.length * 34 : 0), 0);

/** The boss bar in his fight: an empty place where the King's sticker was. */
function strangerBar(play) {
  const bar = play.node.bossbar;
  bar.classList.remove('bested');
  bar.classList.add('haunted');
  bar.innerHTML = '<span class="blank" aria-hidden="true"></span><span><b>???</b>Someone else is playing.</span>';
}

/** The map's champion is back on the boss bar, and it has a last word: dazed, once it has felt what he did. */
function kingBar(play, line) {
  const bar = play.node.bossbar;
  bar.classList.remove('haunted');
  bar.classList.add('bested');
  const id = play.run.boss.id;
  const dazed = !!line && line === dazedLine(play.run);
  const face = !dazed ? sticker(id)
    : DAZED_PICS[id] ? `<img class="sticker pic dazed" src="${DAZED_PICS[id]}" alt="" draggable="false">`
      : sticker(id).replace('class="sticker', 'class="sticker dazed');
  bar.innerHTML = `${face}<span><b>${CHAMP[id]?.name || FINAL_BOSS.name}</b>${line ? `<q>${line}</q>` : ''}</span>`;
}
/** Every champion's painted dazed look (sheets 57 and 61). One without a picture would sway with its own sticker. */
const DAZED_PICS = Object.fromEntries(['king', 'rivet', 'mouse', 'sweetheart', 'stoplight', 'twins', 'mochi', 'bandit'].map((id) => [id, `img/bosses/${id}dazed.webp`]));
const dazedLine = (run) => CHAMP[run.boss.id]?.dazed || KING_DAZED;

/** Sets the play screen up for the level it shows: his fight, the levels before it, or anything else. */
export function enter(play) {
  quiet(play);
  const { run } = play;
  const f = run.level;
  play.lamps = { mode: 'gold' };
  play.flick = null;
  play.view.print = null;
  // His own game keeps nothing but the board, the blocks, the score, the time and the pause button; the 3D stays.
  play.root.classList.toggle('broken', !!f.proto?.broke && run.phase !== 'cleared');
  play.setThreed(!!f.threed && run.phase === 'play', true);
  document.body.classList.toggle('glitched', !!run.proto && !!f.champ && run.phase === 'play');
  Object.assign(play, { moved: 0, grabbed: false, binnedOnce: false, p2: false, updated: !!f.threed });
  if (!isHis(run)) {
    flicker(play);
    return;
  }
  play.node.level.textContent = '???';
  if (f.hit || run.phase === 'cleared') {
    // Already beaten: the champion has its sticker back, and it all happened once.
    kingBar(play, dazedLine(run));
    play.popped = true;
    return;
  }
  strangerBar(play);
  if (run.phase !== 'play') return; // he shows up when the level starts
  play.lamps = { mode: 'grey' };
  dim(true);
  if (f.print) play.view.print = { ...f.print, t0: 0, gone: 0 };
  // Back in the middle of his fight after leaving the game: he noticed. He says so once.
  const s = story();
  if (s.said.closed) return;
  s.said.closed = true;
  saveMeta();
  const level = f;
  setTimeout(() => {
    if (play.root.hidden || play.run?.level !== level || run.phase !== 'play') return;
    const { glass } = him(play);
    onBoard(play, glass).type('closing it doesn’t stop me.', calm() ? 0 : 80).wait(1500).fade(500);
  }, 900);
}

const KING_DAZED = 'Did someone just touch my crown?';

/** On a haunted map, from stage 5 on, a bulb flickers now and then. */
function flicker(play) {
  clearTimeout(play.flickTimer);
  const { run } = play;
  if (!(run?.demo > 0) || run.stage < 5 || run.stage > LAST_STAGE || calm()) return;
  play.flickTimer = setTimeout(() => {
    if (play.root.hidden || play.run !== run || !play.bulbs.length) return;
    const now = performance.now();
    play.flick = { i: Math.floor(Math.random() * play.bulbs.length), t0: now, ms: rnd(160, 340) };
    play.until = Math.max(play.until, now + play.flick.ms + 40);
    play.wake();
    flicker(play);
  }, rnd(4500, 11000));
}

/** How bulb `i` of the frame looks now: 'gold' (as always), 'dark' or 'grey'. */
export function lamp(play, i, now) {
  const { lamps: l, flick } = play;
  if (flick && i === flick.i && now >= flick.t0 && now < flick.t0 + flick.ms) {
    const p = (now - flick.t0) / flick.ms;
    if (p < 0.4 || p > 0.6) return 'dark';
  }
  if (!l || l.mode === 'gold') return 'gold';
  const reached = l.t0 === undefined || now >= l.t0 + i * l.per;
  if (l.mode === 'out') return reached ? 'dark' : 'gold';
  return reached ? 'grey' : 'dark';
}

/** The print is a little bigger than the squares it hides, and each one leans its own way. */
const PRINT_SIZE = 1.06;
const printTurn = (at) => ((at * 37) % 29 - 14) / 60;

/** Draws his handprint on the board, if there is one: it fades in, and fades out by itself. */
export function drawPrint(play, g, now) {
  const mark = play.view.print;
  if (!mark || play.run.level.hit) return;
  const { cell, pad } = play;
  let alpha = mark.t0 ? clamp((now - mark.t0) / 320, 0, 1) : 1;
  if (mark.gone) {
    alpha *= 1 - clamp((now - mark.gone) / 900, 0, 1);
    if (alpha <= 0) { play.view.print = null; return; }
  }
  const size = mark.size * cell;
  const [x, y] = [pad + (colOf(mark.at) + mark.size / 2) * cell, pad + (rowOf(mark.at) + mark.size / 2) * cell];
  paintPrint(g, x, y, size * PRINT_SIZE, printTurn(mark.at), alpha, mark.at + 1, 1);
}

/** The music of his fight: his song, or the theme of the champion whose moves he is borrowing. */
function tune(play, again = false) {
  const c = play.run.level.champ;
  if (c) music.play(c.id, { rage: c.rage }); else music.play('demo', { again });
}

/** He arrives: the bulbs go out one by one, he types, his song starts in the dark, and they come back on, grey. */
export function someone(play, e = {}) {
  const s = story();
  const again = s.met > 0;
  s.met++;
  saveMeta();
  const meet = e.meet || 1;
  let lines = e.proto ? ['welcome to my game.'] : HELLO[meet] ? [...HELLO[meet]] : again ? ['oh. you again.'] : ['oh.', 'someone’s playing.'];
  if (play.run.quitted && !e.proto) lines = ['you came back.', lines[lines.length - 1]];
  if (late()) lines.push('it’s late. i don’t sleep either.');
  const { glass, veil } = him(play);
  const n = play.bulbs.length;
  const per = calm() ? 0 : 82;
  play.step(220 + n * 24, (fast) => {
    if (fast) { play.lamps = { mode: 'grey' }; dim(true); return; }
    const now = performance.now();
    play.lamps = { mode: 'out', t0: now, per: 24 / pace(play) };
    play.until = now + (260 + n * 24) / pace(play);
    dim(true);
    sound.hum();
  });
  play.step(420, (fast) => {
    if (fast) return;
    veil.set({ alpha: 0 }).to({ alpha: 0.6 }, 420 / pace(play), 'out');
  });
  play.step(sayTime(lines, per, 950) + 150, (fast) => {
    tune(play);
    if (fast) return;
    onBoard(play, glass);
    lines.forEach((line, k) => {
      glass.type(line, per / pace(play)).wait(950 / pace(play));
      if (k < lines.length - 1) glass.erase(34 / pace(play));
    });
  });
  play.step(200 + n * 12, (fast) => {
    if (fast) { glass.stop(); veil.stop(); play.lamps = { mode: 'grey' }; return; }
    glass.fade(380 / pace(play));
    veil.to({ alpha: 0 }, 480 / pace(play), 'inout', 'hide');
    const now = performance.now();
    play.lamps = { mode: 'grey', t0: now, per: 12 / pace(play) };
    play.until = now + (240 + n * 12) / pace(play);
  });
  if (e.proto) breakHud(play);
}

/**
 * His move: the hand comes up from below, flat, opens its fingers over a block in the tray and closes its fist on
 * it, lifts it off the glass, carries it to where he likes, sets it down, lets go and goes back down.
 */
export function myTurn(play, e) {
  const { hand } = him(play);
  const dpr = play.fx.dpr;
  const q = pace(play);
  const s = handSize(play);
  const [rows, cols] = [e.cells.map(rowOf), e.cells.map(colOf)];
  const [mr, mc] = [(Math.min(...rows) + Math.max(...rows) + 1) / 2, (Math.min(...cols) + Math.max(...cols) + 1) / 2];
  const art = blockArt(e.color, e.effect, e.cells.map((i) => [colOf(i) + 0.5 - mc, rowOf(i) + 0.5 - mr]), dpr);
  /** How far the block and the open fingers reach up past the block's middle. */
  const tall = (size) => art.ext({ size })[1] + 130 * UNIT * s;
  let [from, to, arm] = [null, null, null];
  play.step(600, (fast) => {
    if (fast) return;
    from = play.slotCenter(e.slot);
    const [x, y] = from;
    const size = play.traySize() / play.dpr;
    arm = shoulder(x);
    hand.set({ ...below(x, y, arm, tall(size)), ...arm, s, orbit: 0, pose: frames(q, [0, 1], [330, 2], [500, 3]), pin: GRIP, a: 0, sq: 0, lift: 0, alpha: 1, wave: 0, size, carry: null, aim: art })
      .to({ x, y }, 600 / q, 'back');
    sound.creak();
  });
  play.step(170, (fast) => {
    play.view.tray[e.slot] = null;
    if (fast) return;
    // The fist closes on it with a squeeze, and it comes up off the glass, the fist leaning back from where it goes.
    const spots = e.cells.map((i) => play.spot(i));
    const [xs, ys] = [spots.map((p) => p[0]), spots.map((p) => p[1])];
    to = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
    const lifted = to[0] >= (from ? from[0] : to[0]) ? 5 : 6;
    hand.set({ carry: art, pose: frames(q, [0, 4], [90, lifted]) }).to({ sq: 0.1 }, 90 / q, 'out').to({ sq: 0, lift: 1 }, 80 / q, 'out');
    sound.pick();
  });
  play.step(620, (fast) => {
    if (fast || !to) return;
    hand.to({ x: to[0], y: to[1], size: play.css }, 500 / q, 'inout').to({ lift: 0, sq: 0.08, pose: 4 }, 110 / q, 'in');
  });
  play.step(220, (fast) => {
    for (const i of e.cells) {
      play.view.board[i] = { c: e.color, g: e.effect };
      if (!fast) play.start('drop', i, 380);
    }
    if (fast) { hand.stop(); return; }
    // It lets go: the fingers spring open, and relax.
    hand.set({ carry: null, pose: frames(q, [0, 7], [110, 8]) }).to({ sq: -0.04 }, 110 / q, 'out').to({ sq: 0 }, 110 / q, 'inout');
    const n = e.cells.length;
    play.waves.push({ x: mc, y: mr, t0: performance.now(), power: 0.1 + n * 0.035 });
    sound.place(n);
    buzz.go(12);
  });
  play.step(480, (fast) => {
    if (fast) { hand.stop(); return; }
    const [x, y] = to || [innerWidth / 2, innerHeight / 2];
    hand.to({ ...below(x, y, arm || shoulder(x), tall(play.css)) }, 470 / q, 'in', 'hide');
  });
}

/**
 * His handprint: a hand comes up from below raised high, so a little bigger, winds up, comes down with its fingers
 * spread and slaps the board flat, holds it down, peels off and goes back down, and the fog it leaves stays. It
 * lands right on its print, the same size and turned the same way.
 */
export function handprint(play, e) {
  const { palm } = him(play);
  const hit = 470; // when the hand meets the glass
  play.step(900, (fast) => {
    const now = performance.now();
    const q = pace(play);
    play.view.print = { ...e, t0: fast ? 0 : now + hit / q, gone: 0 };
    if (fast) return;
    const [x0, y0] = play.spot(e.at);
    const [x, y] = [x0 + (e.size / 2 - 0.5) * play.css, y0 + (e.size / 2 - 0.5) * play.css];
    const s = printScale(e.size * play.css * PRINT_SIZE);
    const arm = shoulder(x);
    const turn = printTurn(e.at) - (Math.atan2(arm.ry - y, arm.rx - x) - Math.PI / 2);
    const away = below(x, y, arm, 220 * UNIT * s * 1.3);
    palm.set({ ...away, ...arm, s: s * 1.25, orbit: 0, pose: frames(q, [0, 9], [250, 10], [380, 11], [470, 12], [520, 13], [750, 14], [920, 15]), pin: PALM, a: turn, sq: 0, lift: 0, alpha: 1, wave: 0, carry: null, aim: null })
      .to({ x, y: y + play.css * 0.6, s: s * 1.22, a: turn - 0.05 }, 250 / q, 'out')
      .to({ y: y + play.css * 0.9, s: s * 1.32, a: turn - 0.12 }, 130 / q, 'inout')
      .to({ y, s: s * 1.03, a: turn }, 90 / q, 'in')
      .to({ s, sq: 0.06 }, 50 / q, 'out')
      .to({ sq: 0 }, 230 / q, 'out')
      .to({ s: s * 1.08, y: y + play.css * 0.35 }, 170 / q, 'inout')
      .to({ ...away, s: s * 1.2 }, 330 / q, 'in', 'hide');
    play.until = now + 1300 / q;
    setTimeout(() => { if (!play.root.hidden) { sound.slap(); play.punch(4); buzz.go(30); } }, hit / q);
  });
}

/** The handprint fades by itself. */
export function unprint(play) {
  play.step(0, (fast) => {
    const mark = play.view.print;
    if (!mark) return;
    if (fast) { play.view.print = null; return; }
    mark.gone = performance.now();
    play.until = mark.gone + 950;
  });
}

/** The goal is reached in his fight: before anything else, the lights come back on, his song runs down and his handprint fades. */
export function dawn(play) {
  if (play.popped) return;
  play.step(0, (fast) => {
    music.sink();
    play.lamps = { mode: 'gold' };
    dim(false);
    const mark = play.view.print;
    if (!mark) return;
    if (fast) { play.view.print = null; return; }
    mark.gone = performance.now();
    play.until = mark.gone + 950;
  });
}

/**
 * The goal is reached: the hand brings the King's sticker back, pinched between finger and thumb, presses it into
 * place, comes up again to wave, types "good game." and goes. The King wakes up confused. It happens once a level.
 */
export function won(play) {
  if (play.popped) return;
  if (play.run.proto) { undone(play); return; }
  play.popped = true;
  const s = story();
  s.won++;
  s.first ||= today();
  s.map ||= play.run.map;
  saveMeta();
  const { hand, palm, glass } = him(play);
  const bar = play.node.bossbar;
  const art = stickerArt(play.run.boss.id);
  const q = pace(play);
  const size = handSize(play);
  const tall = 22 + 170 * UNIT * size;
  let [spot, arm] = [null, null];
  play.step(760, (fast) => {
    if (fast) return;
    const blank = $('.blank', bar);
    spot = blank ? middle(blank) : [innerWidth / 2, 120];
    arm = shoulder(spot[0]);
    hand.set({ ...below(spot[0], spot[1], arm, tall), ...arm, s: size, orbit: 0, pose: frames(q, [0, 26], [600, 25]), pin: PINCH, a: 0, sq: 0, lift: 1, alpha: 1, wave: 0, size: 44, carry: art, aim: art })
      .to({ x: spot[0], y: spot[1], size: 36 }, 680 / q, 'out')
      .to({ lift: 0 }, 80 / q, 'in');
  });
  play.step(240, (fast) => {
    kingBar(play, '');
    if (fast) { hand.stop(); return; }
    // Two fingers press it down, and the hand lets go. The pin stays at the pinch, so the hand moves by as much as
    // the pressing fingertips are from there, and they land on the sticker's middle.
    const [x, y] = spot || [innerWidth / 2, 120];
    const k = size * UNIT;
    const [dx, dy] = [(TIP[0] - PINCH[0]) * k, (TIP[1] - PINCH[1]) * k];
    hand.set({ carry: null, pose: frames(q, [0, 27], [150, 8]) }).to({ x: x - dx, y: y - dy - 18, sq: 0.12 }, 70 / q, 'out').to({ sq: 0 }, 170 / q, 'out');
    bump($('.sticker', bar), 1.3, 300);
    sound.land();
  });
  play.step(420, (fast) => {
    if (fast) { hand.stop(); return; }
    const [x, y] = spot || [innerWidth / 2, 110];
    hand.to({ ...below(x, y, arm || shoulder(x), tall) }, 420 / q, 'in', 'hide');
  });
  const per = calm() ? 0 : 90;
  let away = null;
  play.step(1650, (fast) => {
    if (fast) { palm.stop(); glass.stop(); return; }
    const box = play.node.board.getBoundingClientRect();
    // Placed by the wrist, so the palm is a little over the board's bottom edge.
    const [x, y] = [box.left + box.width * 0.72, box.bottom + play.css * 0.9];
    const up = shoulder(x);
    away = { ...below(x, y, up, 440 * UNIT * size), a: 0.14 };
    palm.set({ ...away, ...up, s: size, orbit: 0, pose: 29, pin: null, a: 0.12, sq: 0, lift: 0, alpha: 1, wave: 0, carry: null, aim: null })
      .to({ x, y, a: -0.06 }, 460 / q, 'back')
      .to({ wave: 1, a: 0 }, 200 / q)
      .to({ wave: 1 }, 700 / q)
      .to({ wave: 0 }, 200 / q);
    onBoard(play, glass).type('good game.', per / q).wait(900 / q);
  });
  play.step(560, (fast) => {
    if (fast) { palm.stop(); glass.stop(); return; }
    palm.to(away || { y: innerHeight + 260 }, 520 / q, 'in', 'hide');
    glass.fade(420 / q);
  });
  play.step(900, (fast) => {
    kingBar(play, dazedLine(play.run));
    if (fast) return;
    bump($('q', bar), 1.12, 300);
    sound.babble(6);
  });
}

/**
 * Out of time in his fight: GAME OVER turns into his words, with a thumbs down from above, and the hand sweeps the
 * board clean.
 */
export function lost(play) {
  const s = story();
  s.lost++;
  saveMeta();
  const { hand, palm, glass } = him(play);
  const quick = calm() ? 0 : 1;
  const q = pace(play);
  const last = `that’s ${s.lost} for me.`;
  play.step(1600, (fast) => {
    music.sink();
    if (fast) return;
    sound.lose();
    onBoard(play, glass).type('GAME OVER', (55 * quick) / q).wait(560 / q).erase((42 * quick) / q);
    // The thumbs down is his thumbs up, upside down: his arm comes down from the top of the screen.
    const box = play.node.board.getBoundingClientRect();
    const size = handSize(play);
    const [x, y] = [box.left + box.width * 0.76, box.top + box.height * 0.12];
    const top = { rx: innerWidth * 0.64, ry: -clamp(innerHeight * 0.32, 200, 420) };
    const away = above(x, y, top, 230 * UNIT * size);
    palm.set({ ...away, ...top, s: size, orbit: 0, pose: 38, pin: THUMB, a: 0, sq: 0, lift: 0, alpha: 1, wave: 0, carry: null, aim: null })
      .to({ x, y }, 420 / q, 'back')
      .to({ y: y + 12 }, 110 / q, 'out')
      .to({ y }, 150 / q, 'inout')
      .to({ y: y + 12 }, 110 / q, 'out')
      .to({ y }, 150 / q, 'inout')
      .to(away, 360 / q, 'in', 'hide');
  });
  play.step(1100, (fast) => {
    if (fast) return;
    glass.type('my turn.', (115 * quick) / q);
  });
  play.step(1400, (fast) => {
    const board = play.view.board.slice();
    play.view.board.fill(null);
    const left = play.view.tray.map((id, slot) => (id == null ? null : slot)).filter((slot) => slot !== null);
    play.view.tray = play.view.tray.map(() => null);
    play.swept = true;
    if (fast) { hand.stop(); palm.stop(); return; }
    for (const slot of left) play.fx.cubes(...play.slotCenter(slot), 20, 4, 5, 0.7);
    // The arm swings across the board from a shoulder off the bottom right, the hand on its edge pushing everything
    // off. Each square goes as the hand gets to it.
    const box = play.node.board.getBoundingClientRect();
    const arm = { rx: innerWidth + 40, ry: innerHeight + clamp(innerHeight * 0.5, 300, 520) };
    const [mx, my] = [box.left + box.width / 2, box.top + box.height * 0.6];
    const orbit = Math.hypot(mx - arm.rx, my - arm.ry);
    const mid = Math.atan2(my - arm.ry, mx - arm.rx);
    const span = (box.width / 2 + 170) / orbit;
    const [from, until, ms] = [mid + span, mid - span * 1.1, 1150 / q];
    hand.set({ ...arm, orbit, ang: from, s: handSize(play) * 1.1, pose: frames(q, [0, 17], [250, 18], [520, 19], [880, 20]), pin: SWEEP, a: 0, sq: 0, lift: 0, alpha: 1, wave: 0, carry: null, aim: null })
      .to({ ang: until }, ms, 'inout', 'hide');
    const reached = (x) => {
      for (let t = 0; t < ms; t += 8) if (arm.rx + Math.cos(from + (until - from) * EASE.inout(t / ms)) * orbit <= x + 30) return t;
      return ms;
    };
    board.forEach((cell, i) => {
      if (!cell) return;
      play.start('sweep', i, 700, { wait: reached(play.spot(i)[0]), cell, spin: -rnd(0.4, 1.3) });
    });
    sound.sweep();
    buzz.go([20, 40, 20]);
  });
  const per = 85 * quick;
  play.step(sayTime(['my turn.', last], per, 900) + 520, (fast) => {
    if (fast) { glass.stop(); return; }
    glass.erase(34 / q).type(last, per / q).wait(900 / q).fade(420 / q);
  });
}

// ================================================================ his meetings
//
// From the second meeting on he brings something new each time: a remote that rewinds, your crowns, the Swap button,
// a second player, his hand on your tray, a slam, the game in 3D; and, in the end, his own game. The rules are in
// engine.js (MEETINGS, PROTO_TRICKS). This is how they look.

/** What he types as a meeting starts, once the lights are out. The first meeting has its own words (someone). */
const HELLO = {
  2: ['you again.', 'i found the remote.'],
  3: ['nice crowns.', 'can i see them?'],
  4: ['you swap too much.'],
  5: ['press start.', 'player 2 has joined.'],
  6: ['slow down.', 'one at a time.'],
  7: ['this game looks old.'],
  8: ['i’m not losing again.'],
};

/** Lines on the glass over the board. With `wait` off the show goes on while he types. */
function sayLines(play, lines, { per = 85, hold = 900, wait = true } = {}) {
  const { glass } = him(play);
  const quick = calm() ? 0 : 1;
  play.step(wait ? sayTime(lines, per * quick, hold) + 420 : 0, (fast) => {
    if (fast) { if (wait) glass.stop(); return; }
    const q = pace(play);
    onBoard(play, glass);
    lines.forEach((line, k) => {
      glass.type(line, (per * quick) / q).wait(hold / q);
      if (k < lines.length - 1) glass.erase(34 / q);
    });
    glass.fade(380 / q);
  });
}

/** Squares as they are on the board, for the hand to carry: `cells` where they are, `looks` what is on each. */
function cellsArt(play, cells, looks) {
  const [rows, cols] = [cells.map(rowOf), cells.map(colOf)];
  const [mr, mc] = [(Math.min(...rows) + Math.max(...rows) + 1) / 2, (Math.min(...cols) + Math.max(...cols) + 1) / 2];
  const list = cells.map((i, k) => [colOf(i) + 0.5 - mc, rowOf(i) + 0.5 - mr, looks[k]]);
  const [hw, hh] = [(Math.max(...cols) - Math.min(...cols) + 1) / 2, (Math.max(...rows) - Math.min(...rows) + 1) / 2];
  const dpr = play.fx.dpr;
  const draw = (g, st) => {
    const lift = st.lift || 0;
    const size = st.size * (1 + lift * 0.08);
    const a = g.globalAlpha;
    g.globalAlpha = a * (0.25 - lift * 0.07);
    g.fillStyle = INK;
    const [ox, oy] = [size * (0.1 + lift * 0.12), size * (0.32 + lift * 0.3)];
    for (const [dx, dy] of list) { g.beginPath(); g.roundRect((dx - 0.5) * size + ox, (dy - 0.5) * size + oy, size, size, size * 0.2); g.fill(); }
    g.globalAlpha = a;
    for (const [dx, dy, cell] of list) g.drawImage(square(cell, size * dpr), (dx - 0.5) * size, (dy - 0.5) * size, size, size);
  };
  draw.ext = (st) => [hw * st.size, hh * st.size];
  return draw;
}

/** A block of the bag, for the hand to carry. */
function pieceArt(play, id) {
  const piece = E.pieceOf(play.run, id);
  const shape = SHAPES[piece.shape];
  return blockArt(piece.color, piece.effect, shape.cells.map(([r, c]) => [c + 0.5 - shape.w / 2, r + 0.5 - shape.h / 2]), play.fx.dpr);
}

/** The middle of some squares, on the page. */
function midOf(play, cells) {
  const spots = cells.map((i) => play.spot(i));
  const [xs, ys] = [spots.map((p) => p[0]), spots.map((p) => p[1])];
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
}

/**
 * The hand's errand: up from below to `from()`, it takes hold of `art` (as `take` happens), carries it to `to()` and
 * lets go (as `put` happens). With `carried` it comes up with it already in its fist. Sizes are a square's, there.
 */
function errand(play, { from, to, art, fromSize = () => play.css, toSize = () => play.css, take = () => {}, put = () => {}, carried = false }) {
  const { hand } = him(play);
  const s = handSize(play);
  const tall = (size) => art.ext({ size })[1] + 130 * UNIT * s;
  let [a, b, arm] = [null, null, null];
  if (!carried) {
    play.step(600, (fast) => {
      if (fast) return;
      const q = pace(play);
      a = from();
      const size = fromSize();
      arm = shoulder(a[0]);
      hand.set({ ...below(a[0], a[1], arm, tall(size)), ...arm, s, orbit: 0, pose: frames(q, [0, 1], [330, 2], [500, 3]), pin: GRIP, a: 0, sq: 0, lift: 0, alpha: 1, wave: 0, size, carry: null, aim: art })
        .to({ x: a[0], y: a[1] }, 600 / q, 'back');
      sound.creak();
    });
    play.step(170, (fast) => {
      take();
      if (fast) return;
      const q = pace(play);
      b = to();
      const lifted = b[0] >= (a ? a[0] : b[0]) ? 5 : 6;
      hand.set({ carry: art, pose: frames(q, [0, 4], [90, lifted]) }).to({ sq: 0.1 }, 90 / q, 'out').to({ sq: 0, lift: 1 }, 80 / q, 'out');
      sound.pick();
    });
  } else {
    play.step(560, (fast) => {
      if (fast) return;
      const q = pace(play);
      b = to();
      const size = toSize();
      arm = shoulder(b[0]);
      hand.set({ ...below(b[0], b[1], arm, tall(size)), ...arm, s, orbit: 0, pose: 6, pin: GRIP, a: 0, sq: 0, lift: 1, alpha: 1, wave: 0, size, carry: art, aim: null })
        .to({ x: b[0], y: b[1] + play.css * 0.5 }, 520 / q, 'out');
      sound.creak();
    });
  }
  play.step(carried ? 330 : 620, (fast) => {
    if (fast || !b) return;
    const q = pace(play);
    hand.to({ x: b[0], y: b[1], size: toSize() }, (carried ? 220 : 500) / q, 'inout').to({ lift: 0, sq: 0.08, pose: 4 }, 110 / q, 'in');
  });
  play.step(220, (fast) => {
    put(fast);
    if (fast) { hand.stop(); return; }
    const q = pace(play);
    hand.set({ carry: null, pose: frames(q, [0, 7], [110, 8]) }).to({ sq: -0.04 }, 110 / q, 'out').to({ sq: 0 }, 110 / q, 'inout');
  });
  play.step(480, (fast) => {
    if (fast) { hand.stop(); return; }
    const q = pace(play);
    const [x, y] = b || [innerWidth / 2, innerHeight / 2];
    hand.to({ ...below(x, y, arm || shoulder(x), tall(toSize())) }, 470 / q, 'in', 'hide');
  });
}

// ---------------------------------------------------------------- meeting 2: the remote, and moving your blocks

/** His remote: an old grey one with a red REW button, and a little red window that lights as he presses. */
const remoteArt = () => {
  const draw = (g, st) => {
    const w = st.size;
    const h = w * 2.2;
    g.save();
    g.rotate(-0.22);
    g.fillStyle = 'rgba(8, 10, 30, .35)';
    g.beginPath(); g.roundRect(-w / 2 + 3, -h / 2 + 5, w, h, w * 0.22); g.fill();
    g.fillStyle = '#41465e';
    g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, w * 0.22); g.fill();
    g.fillStyle = '#5a6080';
    g.beginPath(); g.roundRect(-w / 2 + w * 0.08, -h / 2 + w * 0.08, w * 0.84, h * 0.62, w * 0.16); g.fill();
    g.fillStyle = st.press ? '#ff5468' : '#7a1d2a';
    g.beginPath(); g.roundRect(-w * 0.18, -h / 2 + w * 0.14, w * 0.36, w * 0.12, 2); g.fill();
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        g.fillStyle = r === 0 && c === 0 ? (st.press ? '#ff8090' : '#d8324a') : '#c9cfe0';
        g.beginPath(); g.arc((c - 1) * w * 0.27, -h * 0.14 + r * w * 0.3, w * 0.095, 0, Math.PI * 2); g.fill();
      }
    }
    g.restore();
  };
  draw.ext = (st) => [st.size * 0.55, st.size * 1.1];
  return draw;
};

/** An old VCR's letters in the corner of the board, and with `roll` its picture rolling with noise. */
function vcr(play, text, ms, roll = true) {
  const box = play.node.board.getBoundingClientRect();
  const px = clamp(play.css * 0.1, 2, 4);
  const dpr = play.fx.dpr;
  play.fx.add({
    life: ms / 1000,
    draw(g, t) {
      if (Math.floor(t * 4) % 2 === 0 || !roll) pixelText(g, text, box.left + 16 + (textWidth(text) * px) / 2, box.top + 18 + px * 4, px, { dpr });
      if (!roll || calm()) return;
      for (let k = 0; k < 3; k++) {
        const y = box.bottom - ((t * 260 + (k * box.height) / 3) % box.height);
        g.globalAlpha = 0.2;
        g.fillStyle = '#fff';
        g.fillRect(box.left, y, box.width, 2 + k);
        g.globalAlpha = 0.07;
        g.fillRect(box.left, y + 5, box.width, 12);
        g.globalAlpha = 0.5;
        for (let n = 0; n < 12; n++) g.fillRect(box.left + Math.random() * box.width, y + Math.random() * 14 - 4, rnd(2, 9), 1.5);
      }
    },
  }, true);
}

/**
 * REW: his hand comes up with a remote and presses it. The tape runs backwards: the last tray's blocks go back into
 * your tray, the board and the score as they were. "i hope you remember where you put them."
 */
export function rew(play, e) {
  const { hand } = him(play);
  const s = handSize(play);
  const art = remoteArt();
  const tall = 70 + 130 * UNIT * s;
  let [at, arm] = [null, null];
  play.step(700, (fast) => {
    if (fast) return;
    const q = pace(play);
    const box = play.node.board.getBoundingClientRect();
    at = [box.right - play.css * 1.3, box.bottom + play.css * 0.2];
    arm = shoulder(at[0]);
    hand.set({ ...below(at[0], at[1], arm, tall), ...arm, s, orbit: 0, pose: 5, pin: GRIP, a: -0.08, sq: 0, lift: 1, alpha: 1, wave: 0, size: clamp(play.css * 0.95, 26, 46), carry: art, aim: null, press: false })
      .to({ x: at[0], y: at[1] }, 620 / q, 'back');
    sound.creak();
  });
  play.step(1500, (fast) => {
    const v = play.view;
    const gone = [];
    v.board.forEach((cell, i) => { if (cell && !e.board[i]) gone.push([i, cell]); });
    const back = e.board.map((cell, i) => (cell && !v.board[i] ? i : -1)).filter((i) => i >= 0); // lines it had cleared
    v.board = e.board.map((cell) => cell && { ...cell });
    v.tray = [...e.tray];
    v.combo = e.combo;
    v.grace = e.grace;
    play.count(e);
    const now = performance.now();
    v.born = e.tray.map((id, k) => (fast || id == null ? 0 : now + 760 + k * 120));
    play.setScore(e.score, !fast);
    play.paintHud();
    play.idleCall();
    if (fast) { hand.stop(); return; }
    const q = pace(play);
    hand.set({ press: true }).to({ sq: 0.12 }, 80 / q, 'out').to({ sq: 0 }, 160 / q, 'out').to({ press: false }, 1000 / q);
    sound.beep(1);
    vcr(play, '<< REW', 1400 / q);
    // The last placed go first: each square lifts off the board, back to the tray.
    gone.sort((x, y) => (y[1].t || 0) - (x[1].t || 0) || x[0] - y[0]);
    gone.forEach(([i, cell], k) => play.start('rewind', i, 520, { wait: 90 + (k * 760) / Math.max(1, gone.length), cell }));
    back.forEach((i, k) => play.start('grow', i, 420, { wait: 700 + (k * 300) / Math.max(1, back.length) }));
    sound.reel();
    buzz.go([10, 30, 10, 30, 10]);
  });
  play.step(520, (fast) => {
    if (fast) { hand.stop(); return; }
    const q = pace(play);
    vcr(play, '▶ PLAY', 1000 / q, false);
    const [x, y] = at || [innerWidth / 2, innerHeight];
    hand.to({ ...below(x, y, arm || shoulder(x), tall) }, 460 / q, 'in', 'hide');
  });
  sayLines(play, ['i hope you remember where you put them.'], { hold: 1300 });
}

const BETTER = ['better.', 'there.', 'much better.'];
/** "i think that block would go better here": he lifts one of your blocks off the board and sets it down elsewhere. */
export function moveIt(play, e) {
  const first = !play.moved;
  play.moved = (play.moved || 0) + 1;
  sayLines(play, [first ? 'i think that block would go better here.' : BETTER[(play.moved - 2) % BETTER.length]], { wait: false, hold: first ? 1300 : 600 });
  errand(play, {
    art: cellsArt(play, e.from, e.cells),
    from: () => midOf(play, e.from),
    to: () => midOf(play, e.to),
    take: () => { for (const i of e.from) play.view.board[i] = null; },
    put: (fast) => {
      e.to.forEach((i, k) => {
        play.view.board[i] = { ...e.cells[k] };
        if (!fast) play.start('drop', i, 380);
      });
      if (fast) return;
      sound.place(e.to.length);
      buzz.go(12);
    },
  });
}

// ---------------------------------------------------------------- meeting 3: your crowns on the board

/** He pinches one of your crowns off the shelf and presses it onto the board, as a square. */
export function grabCrown(play, e) {
  const { hand } = him(play);
  const s = handSize(play);
  const art = stickerArt(e.id);
  const tall = 40 + 170 * UNIT * s;
  let [a, b, arm] = [null, null, null];
  if (!play.grabbed) sayLines(play, ['i’ll look after this one.'], { wait: false, hold: 1100 });
  play.grabbed = true;
  play.step(720, (fast) => {
    if (fast) return;
    const q = pace(play);
    const node = play.tileNode(e.uid);
    a = node ? middle(node) : [innerWidth / 2, 120];
    arm = shoulder(a[0]);
    hand.set({ ...below(a[0], a[1], arm, tall), ...arm, s, orbit: 0, pose: 26, pin: PINCH, a: 0, sq: 0, lift: 0, alpha: 1, wave: 0, size: clamp(play.css * 0.9, 26, 46), carry: null, aim: art })
      .to({ x: a[0], y: a[1] }, 650 / q, 'out');
    sound.creak();
  });
  play.step(240, (fast) => {
    play.paintShelf(); // its place on the shelf is empty now
    if (fast) return;
    const q = pace(play);
    hand.set({ carry: art, pose: frames(q, [0, 25], [140, 26]) }).to({ sq: 0.1 }, 80 / q, 'out').to({ sq: 0, lift: 1 }, 120 / q, 'out');
    sound.pick();
  });
  play.step(620, (fast) => {
    if (fast) return;
    const q = pace(play);
    b = play.spot(e.i);
    hand.to({ x: b[0], y: b[1], size: play.css * 0.9 }, 560 / q, 'inout').to({ lift: 0 }, 60 / q, 'in');
  });
  play.step(240, (fast) => {
    play.view.board[e.i] = { c: -1, g: null, k: 'crown', uid: e.uid, t: play.run.level.trayNo };
    if (fast) { hand.stop(); return; }
    play.start('drop', e.i, 380);
    const q = pace(play);
    const [x, y] = b || play.spot(e.i);
    const k = s * UNIT;
    const [dx, dy] = [(TIP[0] - PINCH[0]) * k, (TIP[1] - PINCH[1]) * k];
    hand.set({ carry: null, pose: frames(q, [0, 27], [150, 8]) }).to({ x: x - dx, y: y - dy - 12, sq: 0.12 }, 70 / q, 'out').to({ sq: 0 }, 170 / q, 'out');
    sound.land();
    buzz.go(14);
  });
  play.step(420, (fast) => {
    if (fast) { hand.stop(); return; }
    const q = pace(play);
    const [x, y] = b || [innerWidth / 2, innerHeight / 2];
    hand.to({ ...below(x, y, arm || shoulder(x), tall) }, 420 / q, 'in', 'hide');
  });
}

/** Its line is cleared: the crown flies home to its place on the shelf. */
export function crownBack(play, e) {
  play.step(560, (fast) => {
    play.paintShelf();
    const node = play.tileNode(e.uid);
    if (fast || !node) return;
    const [tx, ty] = middle(node);
    const [x, y] = e.i >= 0 && play.map.on[e.i] ? play.spot(e.i) : play.center();
    const img = stickerImage(e.id);
    move(node, [{ transform: 'scale(0)' }, { transform: 'none' }], { duration: 300, delay: 430, fill: 'backwards', easing: 'cubic-bezier(.3, 1.6, .5, 1)' });
    play.fx.orb(x, y, tx, ty, { art: img.naturalWidth ? img : null, size: 34, life: 0.46, done: () => { play.fx.stars(tx, ty, 8, { power: 1 }); sound.coin(); } });
    sound.fly();
  });
}

// ---------------------------------------------------------------- meeting 4: the Swap button, thrown away

/** He takes hold of the Swap button, pulls it off and throws it over his shoulder: no swaps for this tray. */
export function binned(play) {
  const { hand } = him(play);
  const bin = play.node.bin;
  const s = handSize(play);
  let [at, arm] = [null, null];
  if (!play.binnedOnce) sayLines(play, ['no swaps this time.'], { wait: false, hold: 1000 });
  play.binnedOnce = true;
  play.step(640, (fast) => {
    if (fast) return;
    const q = pace(play);
    at = middle(bin);
    arm = shoulder(at[0]);
    hand.set({ ...below(at[0], at[1], arm, 160 * UNIT * s), ...arm, s, orbit: 0, pose: frames(q, [0, 21], [420, 22]), pin: GRAB, a: 0, sq: 0, lift: 0, alpha: 1, wave: 0, carry: null, aim: null })
      .to({ x: at[0], y: at[1] + 6 }, 560 / q, 'out');
    sound.creak();
  });
  play.step(170, (fast) => {
    if (fast) return;
    const q = pace(play);
    hand.set({ pose: 23 }).to({ sq: 0.1 }, 80 / q, 'out').to({ sq: 0 }, 80 / q, 'out');
    sound.pick();
  });
  play.step(600, (fast) => {
    play.view.binned = true;
    play.paintHud();
    if (fast) { hand.stop(); return; }
    const q = pace(play);
    const [x, y] = at || middle(bin);
    hand.set({ pose: 24 }).to({ x: x + 26, y: y + 36, a: 0.3 }, 150 / q, 'in').to({ ...below(x, y, arm || shoulder(x), 260), a: 0.5 }, 380 / q, 'in', 'hide');
    // What flies is a copy: the button itself waits, hidden, for the next tray.
    const box = bin.getBoundingClientRect();
    const ghost = bin.cloneNode(true);
    ghost.removeAttribute('id');
    for (const kid of ghost.querySelectorAll('[id]')) kid.removeAttribute('id');
    ghost.classList.remove('gone');
    ghost.classList.add('thrown');
    ghost.setAttribute('aria-hidden', 'true');
    ghost.style.cssText = `position:fixed;left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px;margin:0;z-index:40;pointer-events:none`;
    document.body.append(ghost);
    move(ghost, [{ transform: 'none' }, { transform: 'translate(26px, 36px) rotate(14deg)', offset: 0.25 }, { transform: `translate(${-innerWidth * 0.35}px, ${innerHeight * 0.9}px) rotate(-220deg)` }], { duration: 700 / q, easing: 'cubic-bezier(.5, 0, .8, .6)', fill: 'forwards' }).onfinish = () => ghost.remove();
    sound.swat();
    buzz.go(20);
  });
}

/** The next tray: the Swap button drops back in from above. */
export function unbinned(play) {
  play.step(0, (fast) => {
    play.view.binned = false;
    play.paintHud();
    if (fast) return;
    move(play.node.bin, [{ transform: `translateY(${-innerHeight * 0.6}px) rotate(-20deg)` }, { transform: 'translateY(0) scale(1.1, .85)', offset: 0.72 }, { transform: 'none' }], { duration: 560, easing: 'ease-in' });
    setTimeout(() => sound.land(), 400);
  });
}

// ---------------------------------------------------------------- meeting 5: Player 2

/** Player 2 puts down a grey block of his own. Its squares take points off a clear. */
export function player2(play, e) {
  if (!play.p2) sayLines(play, ['PLAYER 2'], { per: 60, hold: 700 });
  play.p2 = true;
  errand(play, {
    carried: true,
    art: cellsArt(play, e.cells, e.cells.map(() => ({ c: -1, g: null, p2: true }))),
    to: () => midOf(play, e.cells),
    put: (fast) => {
      for (const i of e.cells) {
        play.view.board[i] = { c: -1, g: null, p2: true, t: play.run.level.trayNo };
        if (!fast) play.start('drop', i, 380);
      }
      if (fast) return;
      sound.place(e.cells.length);
      buzz.go(12);
    },
  });
}

/** The mark on a Player 2 square: a little "2P", as an arcade shows it. Sizes in the canvas's own pixels. */
export function markP2(g, x, y, w) {
  pixelText(g, '2P', x, y + w * 0.02, Math.max(1, w / 16), { color: '#f2f4fb', alpha: 0.9, dpr: 1 });
}

// ---------------------------------------------------------------- meeting 6: his hand on your tray, and the shake

/** His palm comes down on your tray: its blocks come one at a time, left to right. */
export function hold(play) {
  const { palm } = him(play);
  play.step(800, (fast) => {
    if (fast) { play.view.hold = play.run.level.hold; return; }
    const q = pace(play);
    const box = play.node.tray.getBoundingClientRect();
    const [x, y] = [box.left + box.width * 0.68, box.top + box.height * 0.5];
    const size = clamp(box.width / 330, 0.9, 1.4);
    const arm = shoulder(x);
    const away = below(x, y, arm, 300 * UNIT * size);
    palm.set({ ...away, ...arm, s: size * 1.15, orbit: 0, pose: frames(q, [0, 9], [240, 11], [360, 13], [640, 14], [730, 15]), pin: PALM, a: 0.05, sq: 0, lift: 0, alpha: 1, wave: 0, carry: null, aim: null })
      .to({ x, y: y + 24 }, 260 / q, 'out')
      .to({ y, s: size }, 110 / q, 'in')
      .to({ sq: 0.06 }, 60 / q, 'out')
      .to({ sq: 0 }, 220 / q, 'out')
      .to({ ...away }, 320 / q, 'in', 'hide');
    setTimeout(() => {
      if (play.root.hidden) return;
      play.view.hold = play.run.level.hold;
      sound.slap();
      buzz.go(24);
      play.wake();
    }, 370 / q);
  });
}

/** The block he leaves you doesn't fit anywhere: he lets go. */
export function letGo(play) {
  play.step(260, (fast) => {
    play.view.hold = 0;
    if (!fast) sound.back();
  });
  sayLines(play, ['fine.'], { wait: false, hold: 600 });
}

/** "that was too fast": a fist takes hold of the goal and shakes it until it is back at half. "that's better." */
export function shake(play, e) {
  const { hand } = him(play);
  const s = handSize(play);
  const bar = () => (play.root.classList.contains('broken') ? play.node.score : play.node.goalbar);
  let [at, arm] = [null, null];
  sayLines(play, ['that was too fast.'], { hold: 900 });
  play.step(620, (fast) => {
    if (fast) return;
    const q = pace(play);
    at = middle(bar());
    arm = shoulder(at[0]);
    hand.set({ ...below(at[0], at[1], arm, 160 * UNIT * s), ...arm, s, orbit: 0, pose: frames(q, [0, 21], [420, 22]), pin: GRAB, a: 0, sq: 0, lift: 0, alpha: 1, wave: 0, carry: null, aim: null })
      .to({ x: at[0], y: at[1] + 8 }, 580 / q, 'out');
    sound.creak();
  });
  play.step(1500, (fast) => {
    play.shownSecs = -1;
    play.paintClock();
    if (fast) { play.setScore(e.score); hand.stop(); return; }
    const q = pace(play);
    const node = bar();
    const [x, y] = at || middle(node);
    hand.set({ pose: 23 });
    for (let k = 0; k < 6; k++) hand.to({ y: y - 22 }, 110 / q, 'inout').to({ y: y + 22 }, 110 / q, 'inout');
    hand.to({ y }, 90 / q);
    move(node, Array.from({ length: 14 }, (_, k) => ({ transform: k === 0 || k === 13 ? 'none' : `translateY(${k % 2 ? -20 : 20}px) rotate(${k % 2 ? -2 : 2}deg)` })), { duration: 1410 / q, easing: 'linear' });
    setTimeout(() => { if (!play.root.hidden) play.setScore(e.score, true); }, 520 / q);
    sound.rattle(4);
    buzz.go([30, 30, 30, 30, 30, 30, 30]);
  });
  play.step(380, (fast) => {
    if (fast) { hand.stop(); return; }
    const q = pace(play);
    const [x, y] = at || middle(bar());
    hand.set({ pose: 22 }).to({ ...below(x, y, arm || shoulder(x), 200) }, 380 / q, 'in', 'hide');
  });
  sayLines(play, ['that’s better.'], { hold: 900 });
}

// ---------------------------------------------------------------- meeting 7: 3D, and a win that isn't one

/** "the game needs an update": the board lies back, and its squares stand up off it. In his game, it comes and goes. */
export function threeD(play, e) {
  if (!e.on) {
    play.step(320, (fast) => {
      play.setThreed(false, fast);
      if (fast) return;
      sound.fuzz();
      play.fx.flash(0.25, '#c8cde0');
    });
    return;
  }
  if (!play.updated) sayLines(play, ['the game needs an update.', 'updating...'], { per: 75, hold: 800 });
  play.updated = true;
  play.step(950, (fast) => {
    play.setThreed(true, fast);
    if (fast) return;
    play.fx.flash(0.3, '#fff');
    sound.crane();
    buzz.go([20, 30, 40]);
  });
}

/** A level-complete or run-over screen that isn't one: he puts it up, and pulls it down a moment later. */
function fakeCover(play, kind) {
  const { run } = play;
  const win = kind === 'win';
  const cover = openCover(win ? 'win fake' : 'runover fake', win
    ? `${paintedHead('complete', 'Level complete!')}<p class="say">${fmt(run.level.goal)} of ${fmt(run.level.goal)}</p><div class="ends"><button class="candy go big" data-do="none"><span>Shop</span></button></div>`
    : `${sparkles(20, 11)}${bigTitle([['Run', 'white'], ['over', 'gold']])}<div class="ro-hero">${mascot('sad')}</div><div class="ends"><button class="candy blue soft wide" data-do="none"><span>Main menu</span></button></div>`, { none: () => {} }, win ? 0.2 : 0.16);
  if (!win) paintTitles(cover);
  return cover;
}

/** The fake screen gives itself away: its letters churn into his words, it goes grey and his fist pulls it down. */
function pullFake(play, words, ms) {
  const cover = $('#cover');
  if (!cover?.classList.contains('fake')) return;
  const q = pace(play);
  cover.classList.add('glitch');
  for (const node of cover.querySelectorAll('.say, .ends span')) scramble(node, words, 520);
  sound.fuzz();
  buzz.go([20, 30, 20]);
  setTimeout(() => {
    if (!cover.classList.contains('fake')) return;
    move(cover, [{ transform: 'none' }, { transform: 'translateY(-14px)', offset: 0.2 }, { transform: `translateY(${innerHeight}px) rotate(5deg)` }], { duration: 560 / q, easing: 'ease-in', fill: 'forwards' }).onfinish = () => {
      if (cover.classList.contains('fake')) closeCover();
      cover.getAnimations().forEach((a) => a.cancel());
    };
    sound.sweep();
  }, ms / q);
}

const closeFake = () => { const c = $('#cover'); if (!c?.classList.contains('fake')) return; c.getAnimations().forEach((a) => a.cancel()); closeCover(); };

/** The goal, or so it seems: lights, confetti, Level complete… "time for round 2." Back to 0, with the clock and the trays full. */
export function fakeWin(play, e) {
  play.step(2000, (fast) => {
    music.sink(); // as if it were over
    if (fast) return;
    play.lamps = { mode: 'gold' };
    dim(false);
    play.fx.boom(...play.center(), 'Goal!', { color: '#ffb31a', lite: '#fff6a8', size: 72, life: 1.2 });
    play.fx.confetti(90);
    play.punch(8);
    sound.goal();
    buzz.go([30, 40, 30]);
    setTimeout(() => { if (!play.root.hidden && play.run.phase === 'play') fakeCover(play, 'win'); }, 850 / pace(play));
  });
  play.step(1500, (fast) => {
    play.lamps = { mode: 'grey' };
    dim(true);
    if (fast) { closeFake(); return; }
    pullFake(play, 'time for round 2.', 650);
  });
  sayLines(play, ['time for round 2.'], { hold: 1000 });
  play.step(500, (fast) => {
    closeFake();
    play.view.combo = 0;
    play.idleCall();
    play.count(e);
    play.setScore(0, !fast);
    play.paintHud();
    tune(play); // round 2, from the top
    if (!fast) { sound.reel(); bump(play.node.clock, 1.3, 400); bump(play.node.trays, 1.2, 400); }
  });
}

/** Stuck too early in his game: Run over… "i decide when we stop playing." */
export function fakeOver(play) {
  play.step(1700, (fast) => {
    music.sink();
    if (fast) return;
    fakeCover(play, 'over');
    sound.lose();
  });
  play.step(1300, (fast) => {
    if (fast) { closeFake(); return; }
    pullFake(play, 'not yet.', 600);
  });
  sayLines(play, ['i decide when we stop playing.'], { hold: 1100 });
  play.step(0, () => { closeFake(); tune(play, true); });
}

// ---------------------------------------------------------------- meeting 8: the slam, the tray swap, and the rage quit

const SIDE = { left: [-1, 0], right: [1, 0], top: [0, -1], bottom: [0, 1] };
/** He slams one side of the board with his fist, and every square slides away from it. */
export function slam(play, e) {
  const { hand } = him(play);
  const s = handSize(play) * 1.1;
  const [ox, oy] = SIDE[e.side];
  let [at, arm] = [null, null];
  play.step(560, (fast) => {
    if (fast) return;
    const q = pace(play);
    const box = play.node.board.getBoundingClientRect();
    at = [box.left + box.width * (0.5 + ox * 0.5) - ox * 6, box.top + box.height * (0.5 + oy * 0.5) - oy * 6];
    arm = shoulder(at[0]);
    hand.set({ ...below(at[0], at[1], arm, 160 * UNIT * s), ...arm, s, orbit: 0, pose: 31, pin: KNOCK, a: 0, sq: 0, lift: 0, alpha: 1, wave: 0, carry: null, aim: null })
      .to({ x: at[0] + ox * 46, y: at[1] + oy * 46 - 30 }, 480 / q, 'out');
    sound.creak();
  });
  play.step(500, (fast) => {
    const v = play.view;
    const old = v.board.slice();
    for (const [from] of e.moves) v.board[from] = null;
    for (const [from, to] of e.moves) {
      v.board[to] = old[from];
      if (!fast) play.start('shift', to, 360, { dx: colOf(from) - colOf(to), dy: rowOf(from) - rowOf(to), wait: 40 });
    }
    if (fast) { hand.stop(); return; }
    const q = pace(play);
    const [x, y] = at || play.center();
    hand.set({ pose: 32 }).to({ x, y }, 70 / q, 'in').to({ sq: 0.14 }, 60 / q, 'out').to({ sq: 0 }, 170 / q, 'out');
    setTimeout(() => {
      if (play.root.hidden) return;
      move(play.node.wrap, [{ transform: 'none' }, { transform: `translate(${-ox * 16}px, ${-oy * 16}px)`, offset: 0.25 }, { transform: `translate(${ox * 4}px, ${oy * 4}px)`, offset: 0.6 }, { transform: 'none' }], { duration: 420, easing: 'ease-out' });
      sound.stomp();
      buzz.go([40, 20, 30]);
    }, 70 / q);
  });
  play.step(400, (fast) => {
    if (fast) { hand.stop(); return; }
    const q = pace(play);
    const [x, y] = at || play.center();
    hand.set({ pose: 31 }).to({ ...below(x, y, arm || shoulder(x), 200) }, 400 / q, 'in', 'hide');
  });
}

/** "i didn't like that one": he takes a block of the new tray away, and brings another one from the bag. */
export function traySwap(play, e) {
  const { hand } = him(play);
  const s = handSize(play);
  const [was, now] = [pieceArt(play, e.old), pieceArt(play, e.id)];
  const size = () => play.traySize() / play.dpr;
  const tall = (sz) => 3 * sz + 130 * UNIT * s;
  let [a, arm] = [null, null];
  play.step(600, (fast) => {
    if (fast) return;
    const q = pace(play);
    a = play.slotCenter(e.slot);
    arm = shoulder(a[0]);
    hand.set({ ...below(a[0], a[1], arm, tall(size())), ...arm, s, orbit: 0, pose: frames(q, [0, 1], [330, 2], [500, 3]), pin: GRIP, a: 0, sq: 0, lift: 0, alpha: 1, wave: 0, size: size(), carry: null, aim: was })
      .to({ x: a[0], y: a[1] }, 600 / q, 'back');
    sound.creak();
  });
  play.step(170, (fast) => {
    play.view.tray[e.slot] = null;
    if (fast) return;
    const q = pace(play);
    hand.set({ carry: was, pose: frames(q, [0, 4], [90, 5]) }).to({ sq: 0.1 }, 90 / q, 'out').to({ sq: 0, lift: 1 }, 80 / q, 'out');
    sound.pick();
  });
  sayLines(play, ['i didn’t like that one.'], { wait: false, hold: 1100 });
  play.step(460, (fast) => {
    if (fast) { hand.stop(); return; }
    const q = pace(play);
    const [x, y] = a || play.slotCenter(e.slot);
    hand.to({ ...below(x, y, arm || shoulder(x), tall(size())) }, 440 / q, 'in');
  });
  play.step(540, (fast) => {
    if (fast) { hand.stop(); return; }
    const q = pace(play);
    const [x, y] = a || play.slotCenter(e.slot);
    hand.set({ carry: now, pose: 5, lift: 1, aim: null }).to({ x, y }, 500 / q, 'out');
  });
  play.step(220, (fast) => {
    play.view.tray[e.slot] = e.id;
    play.view.born[e.slot] = 0;
    if (fast) { hand.stop(); return; }
    const q = pace(play);
    hand.set({ carry: null, pose: frames(q, [0, 7], [110, 8]) }).to({ sq: -0.04, lift: 0 }, 110 / q, 'out');
    sound.place(3);
  });
  play.step(420, (fast) => {
    if (fast) { hand.stop(); return; }
    const q = pace(play);
    const [x, y] = a || play.slotCenter(e.slot);
    hand.to({ ...below(x, y, arm || shoulder(x), tall(size())) }, 400 / q, 'in', 'hide');
  });
}

/** A clear sheet over the whole game while he has the controls: taps go nowhere. */
function handsOff(on) {
  let node = document.getElementById('handsoff');
  if (!on) { node?.remove(); return; }
  if (node) return;
  node = document.createElement('div');
  node.id = 'handsoff';
  node.setAttribute('aria-hidden', 'true');
  document.body.append(node);
}

/**
 * Almost beaten in the last meeting, he loses it: "no. no no no.", then an idea. He opens the pause menu, deletes
 * "Save and " from "Save and quit" and presses what is left. The run is gone; a new map is there instead.
 */
export function rageQuit(play) {
  const { hand, palm, glass } = him(play);
  const s = handSize(play);
  const quick = calm() ? 0 : 1;
  play.step(0, (fast) => { if (!fast) handsOff(true); });
  play.step(2800, (fast) => {
    music.cut();
    if (fast) return;
    const q = pace(play);
    // A finger wagging "no", the bulbs flickering, the board knocked about.
    const box = play.node.board.getBoundingClientRect();
    const [x, y] = [box.right - play.css * 1.4, box.top + box.height * 0.62];
    const arm = shoulder(x);
    const wag = [];
    for (let k = 0; k < 13; k++) wag.push([k * 190, k % 2 ? 36 : 35]);
    palm.set({ ...below(x, y, arm, 220 * UNIT * s), ...arm, s, orbit: 0, pose: frames(q, ...wag), pin: null, a: 0, sq: 0, lift: 0, alpha: 1, wave: 0, carry: null, aim: null })
      .to({ x, y }, 380 / q, 'back')
      .to({ x: x + 4 }, 2000 / q)
      .to({ ...below(x, y, arm, 220 * UNIT * s) }, 320 / q, 'in', 'hide');
    onBoard(play, glass).type('no.', (90 * quick) / q).wait(380 / q).erase(20 / q).type('no no no.', (60 * quick) / q).wait(420 / q).erase(20 / q).type('this isn’t fair.', (70 * quick) / q).wait(700 / q);
    play.lamps = { mode: 'out', t0: performance.now(), per: 30 / q };
    play.until = performance.now() + 2800 / q;
    setTimeout(() => { if (!play.root.hidden) { play.punch(6); sound.stomp(); } }, 900 / q);
    setTimeout(() => { if (!play.root.hidden) { play.lamps = { mode: 'grey' }; play.punch(8); sound.stomp(); buzz.go([30, 30, 30]); } }, 1700 / q);
  });
  const idea = ['i’ve got an idea.', 'how about i make it so you can never win.'];
  play.step(sayTime(idea, 80 * quick, 1000) + 400, (fast) => {
    if (fast) { glass.stop(); return; }
    const q = pace(play);
    glass.erase(20 / q).type(idea[0], (80 * quick) / q).wait(1000 / q).erase(34 / q).type(idea[1], (80 * quick) / q).wait(1000 / q).fade(380 / q);
  });
  // The pause menu, opened his way.
  play.step(900, (fast) => {
    if (fast) return;
    sound.tap();
    pauseMenu(play.app);
  });
  let [at, arm] = [null, null];
  const k = s * UNIT;
  const press = () => [(TIP[0] - PINCH[0]) * k, (TIP[1] - PINCH[1]) * k];
  play.step(900, (fast) => {
    if (fast) return;
    const q = pace(play);
    const button = $('#sheet [data-do="quit"]');
    if (!button) return;
    at = middle(button);
    arm = shoulder(at[0]);
    const [dx, dy] = press();
    hand.set({ ...below(at[0], at[1], arm, 200 * k), ...arm, s, orbit: 0, pose: 27, pin: PINCH, a: 0, sq: 0, lift: 0, alpha: 1, wave: 0, carry: null, aim: null })
      .to({ x: at[0] - dx + 40, y: at[1] - dy + 30 }, 760 / q, 'out');
    sound.creak();
  });
  // Backspace, a letter at a time: "Save and quit" becomes "quit".
  const words = 'Save and quit';
  const cut = words.length - 'quit'.length;
  play.step(380 + cut * 110 * quick, (fast) => {
    const span = $('#sheet [data-do="quit"] span');
    if (!span) return;
    if (fast) { span.textContent = 'quit'; return; }
    const q = pace(play);
    span.classList.add('typing');
    for (let n = 1; n <= cut; n++) {
      setTimeout(() => {
        if (!span.isConnected) return;
        span.textContent = words.slice(n);
        sound.beep(-1);
        if (n === cut) span.classList.remove('typing');
      }, (220 + n * 110 * quick) / q);
    }
  });
  play.step(700, (fast) => {
    if (fast) { hand.stop(); return; }
    const q = pace(play);
    const button = $('#sheet [data-do="quit"]');
    const [x, y] = at || (button ? middle(button) : [innerWidth / 2, innerHeight / 2]);
    const [dx, dy] = press();
    hand.to({ x: x - dx, y: y - dy }, 200 / q, 'in').to({ sq: 0.12 }, 70 / q, 'out').to({ sq: 0 }, 160 / q, 'out');
    setTimeout(() => {
      if (!button?.isConnected) return;
      button.classList.add('pressed');
      sound.tap();
      buzz.go(30);
    }, 230 / q);
  });
  play.step(380, (fast) => {
    if (fast) return;
    const q = pace(play);
    const [x, y] = at || [innerWidth / 2, innerHeight / 2];
    hand.to({ ...below(x, y, arm || shoulder(x), 200 * k) }, 360 / q, 'in', 'hide');
  });
  play.step(0, () => {
    handsOff(false);
    play.app.quitted();
  });
}

// ---------------------------------------------------------------- his own game: the Prototype

/** In his game he knocks everything off the screen but the board, the blocks, the score, the time and the pause button. */
const BREAKS = ['coins', 'goalbar', 'bossbar', 'sum', 'shelf', 'bin', 'bag'];
function breakHud(play) {
  const { hand } = him(play);
  const s = handSize(play);
  sayLines(play, ['you won’t need these.'], { hold: 700 });
  let arm = null;
  const live = (node) => node && !node.hidden && node.offsetWidth > 0;
  play.step(420, (fast) => {
    if (fast) return;
    const q = pace(play);
    const first = BREAKS.map((id) => document.getElementById(id)).find(live);
    if (!first) return;
    const [x, y] = middle(first);
    arm = { rx: innerWidth * 0.6, ry: innerHeight + clamp(innerHeight * 0.32, 200, 420) };
    hand.set({ ...below(x, y, arm, 160 * UNIT * s), ...arm, s, orbit: 0, pose: 31, pin: KNOCK, a: 0, sq: 0, lift: 0, alpha: 1, wave: 0, carry: null, aim: null })
      .to({ x, y: y + 26 }, 400 / q, 'out');
    sound.creak();
  });
  for (const id of BREAKS) {
    play.step(calm() ? 80 : 400, (fast) => {
      const node = document.getElementById(id);
      if (fast || !live(node)) return;
      const q = pace(play);
      const [x, y] = middle(node);
      // A knock, and it cracks and falls off the screen.
      hand.set({ pose: 31 }).to({ x, y: y + 26 }, 170 / q, 'inout').to({ pose: 32, y }, 50 / q, 'in').to({ y: y + 20, pose: 31 }, 140 / q, 'out');
      setTimeout(() => {
        if (play.root.hidden) return;
        node.classList.add('cracked');
        move(node, [{ transform: 'none' }, { transform: `translate(${rnd(-12, 12)}px, -8px) rotate(${rnd(-6, 6)}deg)`, offset: 0.15 }, { transform: `translate(${rnd(-60, 60)}px, ${innerHeight}px) rotate(${rnd(-50, 50)}deg)` }], { duration: 900, easing: 'cubic-bezier(.5, 0, .9, .5)', fill: 'forwards' });
        play.fx.cubes(x, y, 22, 4, 6, 0.8);
        sound.smash();
        buzz.go(18);
      }, 220 / q);
    });
  }
  play.step(500, (fast) => {
    if (!fast) {
      const q = pace(play);
      const x = innerWidth / 2;
      hand.to({ ...below(x, innerHeight - 200, arm || shoulder(x), 200) }, 420 / q, 'in', 'hide');
    } else hand.stop();
    const f = play.run.level;
    if (f.proto) f.proto.broke = true;
    play.app.save();
    for (const id of BREAKS) {
      const node = document.getElementById(id);
      node?.getAnimations().forEach((a) => a.cancel());
      node?.classList.remove('cracked');
    }
    play.root.classList.add('broken');
    play.layout();
    play.paintHud();
  });
}

/** His game changes boards: a burst of static, and the board that comes up is another map's. */
export function remap(play) {
  play.step(560, (fast) => {
    play.map = E.mapOf(play.run);
    play.view.board = play.run.level.board.map(() => null);
    play.anims.clear();
    play.view.print = null;
    play.layout();
    if (fast) return;
    play.fx.flash(0.45, '#c8cde0');
    staticBurst(play, 520);
    sound.fuzz();
    buzz.go([20, 20, 20]);
  });
}

/** White noise over the board for a moment, like a channel changing. */
function staticBurst(play, ms) {
  if (calm()) return;
  const box = play.node.board.getBoundingClientRect();
  play.fx.add({
    life: ms / 1000,
    draw(g, t, p) {
      g.globalAlpha = 0.55 * (1 - p);
      for (let n = 0; n < 160; n++) {
        g.fillStyle = Math.random() < 0.5 ? '#fff' : '#20243a';
        g.fillRect(box.left + Math.random() * box.width, box.top + Math.random() * box.height, rnd(3, 16), rnd(1.5, 4));
      }
    },
  }, true);
}

/** He plays a champion's moves for a while, on its board, with its sky behind it, gone wrong. */
export function steal(play, e) {
  const def = CHAMP[e.champ];
  music.ready(e.champ); // its song starts once he has said so
  sayLines(play, [`borrowing ${def.name.toLowerCase()}’s moves.`], { per: 70, hold: 800 });
  play.step(700, (fast) => {
    document.body.classList.add('glitched');
    C.enter(play);
    if (fast) return;
    const img = stickerImage(e.champ);
    if (img.naturalWidth) play.fx.pic(...play.center(), img, { height: 120, life: 1.1, tilt: -0.1 });
    play.fx.flash(0.35, '#d0d4e6');
    sound.fuzz();
  });
}

/** The champion's moves are over: back to his own grey game. */
export function unsteal(play) {
  music.ready('demo');
  play.step(300, (fast) => {
    document.body.classList.remove('glitched');
    C.enter(play);
    if (fast) return;
    sound.fuzz();
    play.fx.flash(0.25, '#c8cde0');
  });
}

/** New rules in his game: a few of his tricks at once. */
export function tricks(play) {
  if ((play.run.level.proto?.act || 0) === 0) return;
  sayLines(play, ['new rules.'], { per: 80, hold: 700 });
}

/** Beaten in his own game: he comes apart. The game goes after him (main.js, ending). */
function undone(play) {
  play.popped = true;
  const s = story();
  s.beaten = (s.beaten || 0) + 1;
  saveMeta();
  const { palm, glass } = him(play);
  play.step(2800, (fast) => {
    if (fast) return;
    const q = pace(play);
    document.documentElement.classList.add('melt');
    const box = play.node.board.getBoundingClientRect();
    const [x, y] = [box.left + box.width * 0.7, box.top + box.height * 0.6];
    const arm = shoulder(x);
    const flick = [];
    for (let k = 0; k < 14; k++) flick.push([k * 170, k % 3 === 2 ? 38 : k % 2 ? 36 : 35]);
    palm.set({ ...below(x, y, arm, 220 * UNIT * handSize(play)), ...arm, s: handSize(play), orbit: 0, pose: frames(q, ...flick), pin: null, a: 0, sq: 0, lift: 0, alpha: 1, wave: 0, carry: null, aim: null })
      .to({ x, y }, 300 / q, 'back')
      .to({ alpha: 0.3 }, 300 / q).to({ alpha: 1 }, 200 / q).to({ alpha: 0.2 }, 400 / q).to({ alpha: 1 }, 200 / q).to({ alpha: 0 }, 900 / q, 'in', 'hide');
    onBoard(play, glass).type('no.', 70 / q).wait(260 / q).erase(15 / q).type('no no no no', 40 / q).wait(200 / q).erase(15 / q).type('N O', 50 / q).wait(400 / q).erase(15 / q).type('this was my game.', 50 / q).wait(600 / q).fade(300 / q);
    play.lamps = { mode: 'out', t0: performance.now(), per: 20 / q };
    play.until = performance.now() + 2800 / q;
    for (const ms of [300, 900, 1500, 2100, 2500]) setTimeout(() => { if (!play.root.hidden) { sound.fuzz(); play.punch(5); staticBurst(play, 260); } }, ms / q);
    buzz.go([40, 40, 60, 40, 80, 40, 120]);
  });
}

// ---------------------------------------------------------------- the end

/**
 * The game itself glitches out: the screen tears into bands, goes dark, and the game starts again from its title,
 * the way it does when it is opened. Nothing is touched but what is on the screen. `then` runs in the dark.
 */
export function crash(then) {
  const root = document.documentElement;
  const dark = document.createElement('div');
  dark.id = 'reboot';
  dark.setAttribute('aria-hidden', 'true');
  const quick = calm();
  handsOff(true);
  root.classList.remove('melt');
  root.classList.add('crash');
  sound.fuzz();
  buzz.go([60, 40, 60, 40, 120]);
  const tears = quick ? 0 : 1700;
  setTimeout(() => {
    root.classList.remove('crash');
    document.body.append(dark);
    then();
  }, tears);
  setTimeout(() => {
    dark.classList.add('gone');
    setTimeout(() => { dark.remove(); handsOff(false); }, 700);
  }, tears + (quick ? 300 : 1400));
}

/**
 * Back on the title, he admits it: his hand comes up, he types, and he gives the player a crown of his: Player Two.
 * `done` runs once he has gone, for the banners.
 */
export function admit(title, done) {
  const { hand, glass } = him(title);
  const quick = calm() ? 0 : 1;
  const lines = ['…okay.', 'you win.', 'you actually won.', 'i’m done messing with your game.', 'here. you earned this.'];
  if (title.root.hidden) { done(); return; }
  glass.place(innerWidth / 2, innerHeight * 0.42, clamp(innerWidth / 120, 2.4, 4), innerWidth * 0.84);
  lines.forEach((line, k) => {
    glass.type(line, 85 * quick).wait(1000);
    if (k < lines.length - 1) glass.erase(34);
  });
  glass.fade(380);
  const t = sayTime(lines, 85 * quick, 1000);
  const art = stickerArt('playertwo');
  const size = clamp(innerWidth / 300, 1.1, 1.6);
  const [x, y] = [innerWidth / 2, innerHeight * 0.62];
  const arm = shoulder(x);
  setTimeout(() => {
    if (title.root.hidden) return;
    hand.set({ ...below(x, y, arm, 60 + 170 * UNIT * size), ...arm, s: size, orbit: 0, pose: 26, pin: PINCH, a: 0, sq: 0, lift: 1, alpha: 1, wave: 0, size: 90, carry: art, aim: art })
      .to({ x, y }, 700, 'out')
      .to({ y: y - 6 }, 500, 'inout').to({ y }, 500, 'inout');
    sound.creak();
  }, Math.max(0, t - 2600));
  setTimeout(() => {
    if (!title.root.hidden) {
      hand.set({ carry: null, pose: frames(1, [0, 25], [150, 8]) }).to({ ...below(x, y, arm, 200) }, 520, 'in', 'hide');
      title.fx.ring(x, y, 20, 140, { color: '#ffe14a', width: 12 });
      title.fx.stars(x, y, 16, { power: 1.4, five: true });
      sound.fanfare();
    } else hand.stop();
    done();
  }, t + 400);
}

/** The title is his to play with only while it is in plain view: no sticker book, achievements, settings or anything else over it. */
const titleFree = (title) => !title.root.hidden && !document.hidden && !coverOpen() && !sheetOpen() && !document.getElementById('handsoff');

/**
 * After the end he only plays with the title's blocks: now and then his hand comes up, picks one off the top of the
 * pile and sets it down on another column. If anything opens over the title meanwhile, the hand is gone at once and
 * the block is where it was going.
 */
export function titlePlay(title) {
  clearTimeout(title.demoTimer);
  if (!story().beaten || calm()) return;
  const later = () => { title.demoTimer = setTimeout(() => titlePlay(title), rnd(7000, 12000)); };
  title.demoTimer = setTimeout(() => {
    if (title.root.hidden) return;
    if (title.busy || !titleFree(title) || !title.blocks?.length || !title.size) { later(); return; }
    const box = title.canvas.getBoundingClientRect();
    const size = title.size / title.dpr;
    const here = title.blocks.filter((b) => !b.gone && !b.held);
    const cols = Math.max(0, ...here.map((o) => o.c)) + 1;
    const tops = here.filter((b) => !here.some((o) => o.c === b.c && o.r < b.r));
    const b = tops[Math.floor(rnd(0, tops.length))];
    if (!b) { later(); return; }
    const top = (c) => Math.min(title.rows, ...here.filter((o) => o.c === c && o !== b).map((o) => o.r));
    const room = Array.from({ length: cols }, (_, c) => c).filter((c) => c !== b.c && top(c) > 0);
    if (!room.length) { later(); return; }
    const c2 = room[Math.floor(rnd(0, room.length))];
    const r2 = top(c2) - 1;
    const where = (c, r) => [box.left + (c + 0.5) * size, box.top + title.place({ c, r })[1] / title.dpr + size / 2];
    const { hand } = him(title);
    const art = blockArt(b.color, null, [[0, 0]], title.dpr);
    const s = clamp(size / 32, 1, 1.6);
    const [a, z] = [where(b.c, b.r), where(c2, r2)];
    const arm = shoulder(a[0]);
    const tall = size + 130 * UNIT * s;
    hand.set({ ...below(a[0], a[1], arm, tall), ...arm, s, orbit: 0, pose: frames(1, [0, 1], [330, 2], [500, 3]), pin: GRIP, a: 0, sq: 0, lift: 0, alpha: 1, wave: 0, size, carry: null, aim: art })
      .to({ x: a[0], y: a[1] }, 600, 'back');
    const land = () => { Object.assign(b, { c: c2, r: r2, held: false, hop: performance.now() }); title.fx.wake(); };
    // Something opened over the title: no hand over it, and the block goes straight to its new spot.
    const quit = () => {
      clearInterval(watch);
      clearTimeout(grab);
      clearTimeout(drop);
      if (b.held) land();
      hand.stop();
    };
    const watch = setInterval(() => { if (!titleFree(title)) quit(); }, 60);
    const grab = setTimeout(() => {
      b.held = true;
      hand.set({ carry: art, pose: frames(1, [0, 4], [90, z[0] >= a[0] ? 5 : 6]) }).to({ sq: 0.1 }, 90, 'out').to({ sq: 0, lift: 1 }, 80, 'out')
        .to({ x: z[0], y: z[1] }, 520, 'inout').to({ lift: 0, sq: 0.08, pose: 4 }, 110, 'in');
      sound.pick();
    }, 620);
    const drop = setTimeout(() => {
      land();
      hand.set({ carry: null, pose: frames(1, [0, 7], [110, 8]) }).to({ sq: -0.04 }, 110, 'out').to({ sq: 0 }, 110, 'inout')
        .to({ ...below(z[0], z[1], arm, tall) }, 470, 'in', 'hide');
      sound.place(1);
      setTimeout(() => clearInterval(watch), 720); // keep watching until the hand is out of sight
    }, 620 + 900);
    later();
  }, rnd(2500, 5000));
}

/** A few words of his on the title screen, `wait` ms from now. */
export function titleSay(title, lines, wait = 0) {
  const { glass } = him(title);
  const quick = calm() ? 0 : 1;
  setTimeout(() => {
    if (title.root.hidden) return;
    glass.place(innerWidth / 2, innerHeight * 0.42, clamp(innerWidth / 120, 2.4, 4), innerWidth * 0.84);
    lines.forEach((line, k) => {
      glass.type(line, 85 * quick).wait(1100);
      if (k < lines.length - 1) glass.erase(34);
    });
    glass.fade(380);
  }, wait);
}

// ================================================================ the boss screen of his fight

/**
 * The boss screen of his fight. The first time, the map's champion starts to speak and is cut off, with its music, and
 * a fist knocks on the glass twice, then opens. After that he needs no introduction: once the champion has landed, his
 * hand comes up. Either way it takes hold of the champion's sticker and pulls it away. Its name and moves scramble, and
 * only then can the level start.
 */
export function takeover(app, cover) {
  him(app.play); // his hand is fetched by the time it is needed
  const king = $('.boss', cover);
  $('[data-do="go"]', cover).classList.add('wait');
  // It starts once the champion has landed: when its fall ends on the screen, which can be late on a slow phone. A hand
  // that comes too early finds it still high above.
  let begun = false;
  const begin = () => {
    if (begun || !king.isConnected || cover.hidden) return;
    begun = true;
    takeAway(app, cover);
  };
  if (!calm()) king.addEventListener('animationend', (e) => { if (e.target === king && e.animationName === 'drop') begin(); });
  // Should it never land, it is put in its place: without this scene there is no button to go on.
  setTimeout(() => { if (!begun) king.style.animation = 'none'; begin(); }, calm() ? 900 : 4000);
}

function takeAway(app, cover) {
  const { hand } = him(app.play);
  const again = story().met > 0;
  const go = $('[data-do="go"]', cover);
  const king = $('.boss', cover);
  const bubble = $('.speech', cover);
  // Everything waits on timers: none of it happens once this screen is gone.
  const live = () => king.isConnected && !cover.hidden;
  const later = (ms, fn) => setTimeout(() => { if (live()) fn(); }, ms);
  const quick = calm();
  let t = 130;
  const words = CHAMP[app.run?.boss.id]?.cut || 'Bow before the Bl';
  let scratched = false;
  const scratch = () => { if (!scratched) { scratched = true; music.cut(); music.ready('demo'); } }; // and his own song is fetched
  if (!again && bubble && !quick) {
    // "Bow before the Bl—", and the words go back where they came from. So does the music.
    bubble.textContent = '';
    later(t, () => bubble.classList.add('on'));
    for (let k = 1; k <= words.length; k++) later(t + 80 + k * 45, () => { bubble.textContent = words.slice(0, k); if (k % 4 === 1) sound.babble(1); });
    t += 80 + words.length * 45 + 60;
    later(t, () => { bubble.textContent = `${words}—`; scratch(); });
    t += 560;
    for (let k = words.length; k >= 0; k--) later(t + (words.length - k) * 28, () => { bubble.textContent = words.slice(0, k); });
    t += words.length * 28 + 160;
    later(t, () => bubble.classList.remove('on'));
    t += 320;
  } else {
    bubble?.remove();
    t = again ? 80 : 230;
  }
  // The hand is placed all along by where it will hold the champion: in its lower half.
  const size = clamp(innerWidth / 300, 1.1, 1.6);
  const k = UNIT * size;
  const still = { s: size, orbit: 0, pin: GRAB, a: 0, sq: 0, lift: 0, alpha: 1, wave: 0, carry: null, aim: null };
  const holdAt = () => { const [x, y] = seat(king); return [x, y + king.offsetHeight * 0.18]; };
  if (!again) {
    // His fist comes up from below in front of the champion and knocks on the glass twice: its knuckles are a little
    // off where it holds things.
    if (!quick) {
      later(t - 460, () => {
        const [x, y] = seat(king);
        const arm = shoulder(x);
        const [kx, ky] = [x - (KNOCK[0] - GRAB[0]) * k, y + 24 - (KNOCK[1] - GRAB[1]) * k];
        const poses = [[0, 31], [460, 32], [540, 31], [840, 32], [920, 31], [1240, 21], [1640, 22], [1740, 23], [1960, 24]];
        hand.set({ ...still, ...below(kx, ky, arm, 140 * k), ...arm, pose: poses })
          .to({ x: kx, y: ky + 26 }, 420, 'out')
          .to({ y: ky }, 40, 'in')
          .to({ y: ky + 26 }, 240, 'out')
          .to({ y: ky + 26 }, 100)
          .to({ y: ky }, 40, 'in')
          .to({ y: ky + 34 }, 320, 'out');
        sound.creak();
      });
    }
    for (const n of [0, 1]) {
      later(t + n * 380, () => {
        scratch();
        sound.knock();
        buzz.go(40);
        if (quick) return;
        move(cover, [{ transform: 'none' }, { transform: 'translate(2px, 3px) scale(1.006)' }, { transform: 'translate(-2px, -1px)' }, { transform: 'none' }], { duration: 180, easing: 'ease-out' });
        const [x, y] = seat(king);
        app.fx.ring(x, y + 30, 30, 170, { width: 6, color: 'rgba(225, 230, 245, .55)', life: 0.5 });
      });
    }
    // Then it opens wide and reaches for the champion.
    if (!quick) later(t + 760, () => { const [x, y] = holdAt(); hand.to({ x, y }, 520, 'inout'); });
    t += quick ? 940 : 1280;
  } else if (!quick) {
    // An open hand comes straight up to the champion.
    later(t, () => {
      const [x, y] = holdAt();
      const arm = shoulder(x);
      hand.set({ ...still, ...below(x, y, arm, 170 * k), ...arm, pose: [[0, 21], [330, 22], [540, 23], [760, 24]] }).to({ x, y }, 520, 'out');
      sound.creak();
    });
    t += 540;
  }
  if (!quick) {
    // It takes hold, and pulls the champion down out of sight.
    let off = [0, 0]; // how far it was from its place as it was taken: it bobs up and down
    later(t, () => {
      scratch();
      hand.to({ sq: 0.1 }, 100, 'out').to({ sq: 0 }, 80, 'out');
      sound.pick();
      buzz.go(20);
      const was = middle(king);
      king.style.animation = 'none';
      const now = middle(king);
      off = [was[0] - now[0], was[1] - now[1]];
      king.style.translate = `${off[0]}px ${off[1]}px`;
      king.style.zIndex = '3'; // dragged down in front of his name and his tricks, still under the hand
    });
    later(t + 220, () => {
      const [x, y] = holdAt();
      hand.to(below(x, y, shoulder(x), king.offsetHeight * 0.6), 720, 'in', 'hide');
      const tilt0 = hand.mem.tilt || 0;
      // It goes where the hand is right now, not where the hand was last drawn: at this speed, that is a long way behind.
      const follow = () => {
        const at = hand.at();
        if (!at || !live()) return;
        king.style.translate = `${off[0] + at.x - x}px ${off[1] + at.y - y}px`;
        king.style.rotate = `${((hand.mem.tilt || 0) - tilt0) * 57}deg`;
        requestAnimationFrame(follow);
      };
      follow();
    });
    t += 980;
  }
  // His name and his tricks fall apart.
  later(t, () => {
    scratch();
    king.style.visibility = 'hidden';
    sound.fuzz();
    buzz.go([20, 30, 20]);
    scramble($('.bossname', cover), '???', 560);
    scramble($('.tricks', cover), '???', 560);
    scramble($('.lvlname', cover), 'Level ???', 560);
    if (quick) return;
    move(cover, [{ filter: 'none' }, { filter: 'grayscale(1) contrast(1.3)', offset: 0.15 }, { filter: 'grayscale(.6)', offset: 0.5 }, { filter: 'none' }], { duration: 520 });
  });
  t += 820;
  later(t, () => {
    go.classList.remove('wait');
    if (!quick) move(go, [{ transform: 'scale(0)' }, { transform: 'none' }], { duration: 380 });
  });
}

/** Letters that churn for a moment, then settle on `to`. */
export function scramble(node, to, ms) {
  if (!node) return;
  const from = node.textContent;
  const junk = '#%&?@*/<>=+';
  const t0 = performance.now();
  const step = () => {
    if (!node.isConnected) return;
    const p = (performance.now() - t0) / ms;
    if (p >= 1 || calm()) { node.textContent = to; return; }
    const length = Math.round(from.length + (to.length - from.length) * p);
    node.textContent = Array.from({ length }, (_, k) => (Math.random() < p * 0.8 && to[k] ? to[k] : junk[Math.floor(Math.random() * junk.length)])).join('');
    requestAnimationFrame(step);
  };
  step();
}

// ================================================================ the title screen

/** After he is first beaten, his handprint stays on the title screen's glass, faintly. */
export function titleMark(root) {
  let mark = $('.smudge', root);
  if (!story().won) { mark?.remove(); return; }
  if (mark) return;
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const size = 150;
  mark = document.createElement('canvas');
  mark.className = 'smudge';
  mark.setAttribute('aria-hidden', 'true');
  mark.width = mark.height = Math.round(size * dpr);
  root.append(mark);
  // The print is made from the painted hand, so it waits for that picture.
  handReady(13).then(() => {
    const g = mark.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, size, size);
    paintPrint(g, size / 2, size / 2, size * 0.76, -0.32, 1, 7);
  });
}

// ================================================================ the sticker book

/** The page torn out of the book once he has been beaten, with what happened, and a smudge. `force`: show it anyway. */
export function tornPage(force = false) {
  const s = story();
  if (!s.won && !force) return '';
  const when = s.first || today();
  const where = MAP[s.map]?.name || 'Classic';
  const last = levelName(LAST_STAGE, 2);
  return `<h3>???</h3><div class="ripped" data-log="${where.toUpperCase()} · GOLD TOKEN · ${last} · ${when}"><canvas class="smear" aria-hidden="true"></canvas>
    <p class="note">${last}. The lights went out. Two knocks. Someone else played.</p><p class="log" aria-label="${where}, Gold Token, ${last}, ${when}"></p></div>`;
}

/** Draws the page's smudge and its log line, once the page is on the screen. */
export function fillPage(root) {
  const page = $('.ripped', root);
  if (!page) return;
  // The log line in pixel letters, a size smaller where it would not fit across the page on a narrow phone.
  const css = getComputedStyle(page);
  const room = page.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
  const step = 1 / Math.min(3, window.devicePixelRatio || 1);
  let px = 1.6;
  let line = pixelCanvas(page.dataset.log, px, '#4c5270');
  while (parseFloat(line.style.width) > room && px - step >= step) {
    px -= step;
    line = pixelCanvas(page.dataset.log, px, '#4c5270');
  }
  $('.log', page).append(line);
  const paper = new Image();
  paper.src = 'img/scenery/tornpage.webp';
  const draw = () => {
    const smear = $('.smear', page);
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const [w, h] = [page.clientWidth, page.clientHeight];
    smear.width = Math.round(w * dpr);
    smear.height = Math.round(h * dpr);
    const g = smear.getContext('2d');
    g.scale(dpr, dpr);
    if (paper.naturalWidth) {
      paintPaper(g, paper, w, h, $('.note', page));
      page.classList.add('painted');
      g.globalCompositeOperation = 'source-atop'; // the fog only on the paper, not past its torn edges
    }
    paintPrint(g, w * 0.78, h * 0.42, Math.min(w, h) * 1.05, 0.4, 0.42, 3);
  };
  // The painted page once it, the letters and the palm have loaded; the plain one if the picture cannot be had.
  Promise.all([paper.decode(), document.fonts?.ready, handReady(13)]).then(draw, draw);
}

// The torn page (img/scenery/tornpage.webp, 1400 × 326): its torn top and bottom keep their shape, and the
// paper between them stretches to fit the words. The picture's own ruled lines are left out of the stretch and
// drawn again, the same blue, under the lines of writing.
const PAGE = { w: 1400, top: 58, bottom: 265, h: 326, paper: [47, 279], clean: [96, 104], edge: 14 };
function paintPaper(g, img, w, h, note) {
  const k = w / PAGE.w;
  const [top, bottom] = [PAGE.top * k, (PAGE.h - PAGE.bottom) * k];
  g.drawImage(img, 0, 0, PAGE.w, PAGE.top, 0, 0, w, top);
  g.drawImage(img, 0, PAGE.clean[0], PAGE.w, PAGE.clean[1] - PAGE.clean[0], 0, top, w, h - top - bottom);
  g.drawImage(img, 0, PAGE.bottom, PAGE.w, PAGE.h - PAGE.bottom, 0, h - bottom, w, bottom);
  // A rule a little under each line of writing, and on down the page at the same spacing.
  const style = getComputedStyle(note);
  const step = parseFloat(style.lineHeight) || 23;
  g.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  const m = g.measureText('Hg');
  const [up, down] = [m.fontBoundingBoxAscent ?? 15, m.fontBoundingBoxDescent ?? 4];
  const first = note.offsetTop + (step - up - down) / 2 + up + 2.5;
  const [from, to] = [PAGE.paper[0] * k + 5, h - (PAGE.h - PAGE.paper[1]) * k - 5];
  g.fillStyle = 'rgba(132, 156, 222, .7)';
  for (let y = first - Math.floor((first - from) / step) * step; y < to; y += step) g.fillRect(PAGE.edge * k, Math.round(y), w - 2 * PAGE.edge * k, 1);
}

/** Everything he left in the records, gone: for the test panel. */
export function forget() {
  delete meta.story; // his game and its ending go too
  delete meta.feats?.knock;
  delete meta.feats?.playerone;
  meta.fresh = (meta.fresh || []).filter((id) => id !== 'knock' && id !== 'playerone');
  saveMeta();
}
