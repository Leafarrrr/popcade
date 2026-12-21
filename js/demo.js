// The last fight on a haunted map belongs to someone else: the cabinet's own player, the one who plays
// the demo when nobody is at the controls. He is grey like an old recording: a hand that reaches in from the
// edge of the screen (the user's painted gloves, in hand.js), words he types on the glass in the cabinet's
// pixel letters, and the handprints he leaves. The rules of his fight are in engine.js. This is how it looks,
// and what he remembers.
import * as E from './engine.js';
import { INK, square } from './art.js';
import { CHAMP } from './champs.js';
import { FINAL_BOSS, LAST_STAGE } from './content.js';
import { calm, clamp, out, rnd } from './fx.js';
import { sticker, stickerImage } from './icons.js';
import { HANDS, handPic, handReady, loadHands, paintSleeve, printArt, UNIT } from './hand.js';
import { colOf, MAP, rowOf } from './maps.js';
import * as music from './music.js';
import { buzz, sound } from './sound.js';
import { meta, saveMeta, today } from './store.js';
import { $, bump, middle, move } from './ui.js';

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
export const isHis = (run) => !!run?.level && E.hasQuirk(run, 'myturn');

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
};

/**
 * Something drawn on the effects layer that goes from one state to the next: numbers move smoothly, anything
 * else changes when its move starts. `to` queues a move after the ones before it; 'hide' as `then` ends it.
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
    for (const [k, v] of Object.entries(next.state)) state[k] = typeof v === 'number' && typeof this.base[k] === 'number' ? this.base[k] + (v - this.base[k]) * p : v;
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

// How the hand looks is in hand.js: the user's four painted poses. Here it is moved.

/**
 * Draws the hand on the effects layer. State: pose (reach, grip, slap or wave), x, y (where its `at` point goes,
 * in CSS pixels), a (turn from the pose as painted), s (size), alpha, wave (how hard it waves), pinch (0 to 1:
 * it squeezes what it holds) and carry (something it holds, drawn the right way up under its fingers).
 */
function drawHand(g, st, now, dpr) {
  const { x, y, a = 0, s = 1, pose = 'reach', alpha = 1, wave = 0, pinch = 0 } = st;
  if (alpha <= 0.01) return;
  g.save();
  g.translate(x, y);
  g.globalAlpha = alpha;
  st.carry?.(g, st);
  const img = handPic(pose);
  if (!img) { g.restore(); return; }
  const p = HANDS[pose];
  g.rotate(a + wave * Math.sin(now / 105) * 0.34);
  const k = s * UNIT * (1 - pinch * 0.06);
  g.scale(k, k);
  g.translate(-p.at[0], -p.at[1]);
  g.shadowColor = 'rgba(8, 10, 30, .45)';
  g.shadowBlur = 10 * dpr;
  g.shadowOffsetY = 4 * dpr;
  // The sleeve, all the way off the screen.
  paintSleeve(g, pose);
  // Now and then the picture slips, like a tape that is worn.
  if (!calm() && now % 1900 < 70) {
    const cuts = [0, 0.4, 0.57, 1];
    const shift = [0, 24, -12];
    for (let n = 0; n < 3; n++) {
      const [top, bottom] = [cuts[n] * p.h, cuts[n + 1] * p.h];
      g.drawImage(img, 0, top, p.w, bottom - top, shift[n], top, p.w, bottom - top);
    }
  } else g.drawImage(img, 0, 0, p.w, p.h);
  g.restore();
}

/**
 * Where a hand in this pose, turned by `a`, starts so that it slides in along its own arm from off the screen
 * to (x, y), and where it goes back out.
 */
function offscreen(pose, a, x, y) {
  const turn = HANDS[pose].arm + a;
  const far = Math.hypot(innerWidth, innerHeight) * 0.75;
  return { x: x + Math.cos(turn) * far, y: y + Math.sin(turn) * far };
}

/** A block for the hand to carry: `cells` are its squares as [x, y] from its middle, in squares; st.size is a square. */
const blockArt = (color, effect, cells, dpr) => (g, st) => {
  const size = st.size;
  const art = square({ c: color, g: effect }, size * dpr);
  const a = g.globalAlpha;
  g.globalAlpha = a * 0.25;
  g.fillStyle = INK;
  for (const [dx, dy] of cells) { g.beginPath(); g.roundRect((dx - 0.5) * size + size * 0.1, (dy - 0.5) * size + size * 0.32, size, size, size * 0.2); g.fill(); }
  g.globalAlpha = a;
  for (const [dx, dy] of cells) g.drawImage(art, (dx - 0.5) * size, (dy - 0.5) * size, size, size);
};

/** A boss's sticker for the hand to carry, st.size wide. */
const stickerArt = (id) => (g, st) => {
  const img = stickerImage(id);
  if (!img.complete || !img.naturalWidth) return;
  const w = st.size;
  const h = (w * img.naturalHeight) / img.naturalWidth;
  g.drawImage(img, -w / 2, -h / 2, w, h);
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
 * His handprint, `size` wide around (x, y): the painted palm pressed into a patch of fog on the glass (hand.js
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
    const draw = (g, st, now) => drawHand(g, st, now, play.fx.dpr);
    c = { hand: new Actor(play.fx, draw), palm: new Actor(play.fx, draw), glass: new Glass(play.fx), veil: new Actor(play.fx, paintVeil, false) };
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
}

/** In his fight the sky behind the game goes grey. */
const dim = (on) => document.body.classList.toggle('dim', on);

const handSize = (play) => clamp(play.css / 32, 1, 1.6);
const pace = (play) => play.seq.speed || 1;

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

/** He arrives: the bulbs go out one by one, he types, and they come back on, grey. */
export function someone(play) {
  const s = story();
  const again = s.met > 0;
  s.met++;
  saveMeta();
  const lines = again ? ['oh. you again.'] : ['oh.', 'someone’s playing.'];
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
}

/**
 * His move: the hand reaches in along its arm from the top right, grips a block in the tray from above, carries it
 * up and drops it where he likes, and goes back the way it came.
 */
export function myTurn(play, e) {
  const { hand } = him(play);
  const dpr = play.fx.dpr;
  const [rows, cols] = [e.cells.map(rowOf), e.cells.map(colOf)];
  const [mr, mc] = [(Math.min(...rows) + Math.max(...rows) + 1) / 2, (Math.min(...cols) + Math.max(...cols) + 1) / 2];
  const art = blockArt(e.color, e.effect, e.cells.map((i) => [colOf(i) + 0.5 - mc, rowOf(i) + 0.5 - mr]), dpr);
  const turn = 0.08;
  let to = null;
  play.step(560, (fast) => {
    if (fast) return;
    const [x, y] = play.slotCenter(e.slot);
    const s = handSize(play);
    hand.set({ ...offscreen('grip', turn, x, y), a: turn, s, pose: 'grip', pinch: 0, alpha: 1, wave: 0, size: play.traySize() / play.dpr, carry: null })
      .to({ x, y, a: turn - 0.04 }, 560 / pace(play), 'out');
    sound.creak();
  });
  play.step(170, (fast) => {
    play.view.tray[e.slot] = null;
    if (fast) return;
    hand.set({ carry: art }).to({ pinch: 1 }, 90 / pace(play)).to({ pinch: 0.55 }, 80 / pace(play));
    sound.pick();
  });
  play.step(620, (fast) => {
    if (fast) return;
    const spots = e.cells.map((i) => play.spot(i));
    const [xs, ys] = [spots.map((p) => p[0]), spots.map((p) => p[1])];
    to = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
    hand.to({ x: to[0], y: to[1], a: turn + 0.05, size: play.css }, 620 / pace(play), 'inout');
  });
  play.step(220, (fast) => {
    for (const i of e.cells) {
      play.view.board[i] = { c: e.color, g: e.effect };
      if (!fast) play.start('drop', i, 380);
    }
    if (fast) { hand.stop(); return; }
    hand.set({ carry: null }).to({ pinch: 0, y: (to?.[1] ?? innerHeight / 2) - 12 }, 220 / pace(play), 'out');
    const n = e.cells.length;
    play.waves.push({ x: mc, y: mr, t0: performance.now(), power: 0.1 + n * 0.035 });
    sound.place(n);
    buzz.go(12);
  });
  play.step(480, (fast) => {
    if (fast) { hand.stop(); return; }
    const [x, y] = to ? [to[0], to[1] - 12] : [innerWidth / 2, innerHeight / 2];
    hand.to({ ...offscreen('grip', turn + 0.1, x, y), a: turn + 0.1 }, 480 / pace(play), 'in', 'hide');
  });
}

/** His handprint: a palm slaps the glass and leaves fog behind. */
export function handprint(play, e) {
  const { palm } = him(play);
  play.step(600, (fast) => {
    const now = performance.now();
    play.view.print = { ...e, t0: fast ? 0 : now + 150 / pace(play), gone: 0 };
    if (fast) return;
    const [x0, y0] = play.spot(e.at);
    const [x, y] = [x0 + (e.size / 2 - 0.5) * play.css, y0 + (e.size / 2 - 0.5) * play.css];
    // The palm is just the size of the print it leaves, and lands right on it.
    const s = (e.size * play.css * PRINT_SIZE * 0.9) / (452 * UNIT);
    palm.set({ x, y, a: printTurn(e.at), s: s * 1.7, pose: 'slap', pinch: 0, alpha: 0, wave: 0, carry: null })
      .to({ s, alpha: 1 }, 150 / pace(play), 'in')
      .to({ s: s * 0.97 }, 110 / pace(play))
      .to({ s: s * 0.84, alpha: 0 }, 340 / pace(play), 'out', 'hide');
    play.until = now + 1000;
    setTimeout(() => { if (!play.root.hidden) { sound.slap(); play.punch(4); buzz.go(30); } }, 150 / pace(play));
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

/** The goal is reached in his fight: before anything else, the lights come back on and his handprint fades. */
export function dawn(play) {
  if (play.popped) return;
  play.step(0, (fast) => {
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
 * The goal is reached: the hand brings the King's sticker back, comes up again to wave, types "good game." and
 * goes. The King wakes up confused. It all happens once a level.
 */
export function won(play) {
  if (play.popped) return;
  play.popped = true;
  const s = story();
  s.won++;
  s.first ||= today();
  s.map ||= play.run.map;
  saveMeta();
  const { hand, palm, glass } = him(play);
  const bar = play.node.bossbar;
  let spot = null;
  play.step(760, (fast) => {
    if (fast) return;
    const blank = $('.blank', bar);
    spot = blank ? middle(blank) : [innerWidth / 2, 120];
    const s = handSize(play);
    hand.set({ ...offscreen('grip', 0.1, spot[0], spot[1]), a: 0.1, s, pose: 'grip', pinch: 0.55, alpha: 1, wave: 0, size: 48, carry: stickerArt(play.run.boss.id) })
      .to({ x: spot[0], y: spot[1], a: 0, size: 36 }, 760 / pace(play), 'out');
  });
  play.step(240, (fast) => {
    kingBar(play, '');
    if (fast) { hand.stop(); return; }
    hand.set({ carry: null }).to({ pinch: 0, y: (spot?.[1] ?? 120) - 10 }, 240 / pace(play));
    bump($('.sticker', bar), 1.3, 300);
    sound.land();
  });
  play.step(420, (fast) => {
    if (fast) { hand.stop(); return; }
    const [x, y] = spot ? [spot[0], spot[1] - 10] : [innerWidth / 2, 110];
    hand.to({ ...offscreen('grip', 0.06, x, y), a: 0.06 }, 420 / pace(play), 'in', 'hide');
  });
  const per = calm() ? 0 : 90;
  play.step(1650, (fast) => {
    if (fast) { palm.stop(); glass.stop(); return; }
    const box = play.node.board.getBoundingClientRect();
    const s = handSize(play);
    // Placed by the wrist, so the palm is a little over the board's bottom edge.
    const [x, y] = [box.left + box.width * 0.72, box.bottom + play.css * 0.9];
    palm.set({ x: x + 30, y: innerHeight + 220, a: -0.1, s, pose: 'wave', pinch: 0, alpha: 1, wave: 0, carry: null })
      .to({ x, y, a: 0 }, 420 / pace(play), 'out')
      .to({ wave: 1 }, 200 / pace(play))
      .to({ wave: 1 }, 700 / pace(play))
      .to({ wave: 0 }, 200 / pace(play));
    onBoard(play, glass).type('good game.', per / pace(play)).wait(900 / pace(play));
  });
  play.step(560, (fast) => {
    if (fast) { palm.stop(); glass.stop(); return; }
    palm.to({ y: innerHeight + 260, a: 0.12 }, 520 / pace(play), 'in', 'hide');
    glass.fade(420 / pace(play));
  });
  play.step(900, (fast) => {
    kingBar(play, dazedLine(play.run));
    if (fast) return;
    bump($('q', bar), 1.12, 300);
    sound.babble(6);
  });
}

/** Out of trays in his fight: GAME OVER turns into his words, and the hand sweeps the board clean. */
export function lost(play) {
  const s = story();
  s.lost++;
  saveMeta();
  const { hand, glass } = him(play);
  const quick = calm() ? 0 : 1;
  const last = `that’s ${s.lost} for me.`;
  play.step(1600, (fast) => {
    if (fast) return;
    sound.lose();
    onBoard(play, glass).type('GAME OVER', (55 * quick) / pace(play)).wait(560 / pace(play)).erase((42 * quick) / pace(play));
  });
  play.step(1100, (fast) => {
    if (fast) return;
    glass.type('my turn.', (115 * quick) / pace(play));
  });
  play.step(1400, (fast) => {
    const board = play.view.board.slice();
    play.view.board.fill(null);
    const left = play.view.tray.map((id, slot) => (id == null ? null : slot)).filter((slot) => slot !== null);
    play.view.tray = play.view.tray.map(() => null);
    play.swept = true;
    if (fast) { hand.stop(); return; }
    for (const slot of left) play.fx.cubes(...play.slotCenter(slot), 20, 4, 5, 0.7);
    const box = play.node.board.getBoundingClientRect();
    const s = handSize(play) * 1.1;
    hand.set({ x: box.right + 140, y: box.top + box.height * 0.58, a: -Math.PI / 2, s, pose: 'reach', pinch: 0, alpha: 1, wave: 0, carry: null })
      .to({ x: box.left - 200, y: box.top + box.height * 0.46 }, 1150 / pace(play), 'inout', 'hide');
    board.forEach((cell, i) => {
      if (!cell) return;
      const wait = ((play.map.w - colOf(i)) / play.map.w) * (900 / pace(play));
      play.start('sweep', i, 700, { wait, cell, spin: -rnd(0.4, 1.3) });
    });
    sound.sweep();
    buzz.go([20, 40, 20]);
  });
  const per = 85 * quick;
  play.step(sayTime(['my turn.', last], per, 900) + 520, (fast) => {
    if (fast) { glass.stop(); return; }
    glass.erase(34 / pace(play)).type(last, per / pace(play)).wait(900 / pace(play)).fade(420 / pace(play));
  });
}

// ================================================================ the boss screen of his fight

/**
 * The boss screen of his fight. The map's champion starts to speak and is cut off, with its music, someone knocks on
 * the glass twice, and a hand takes the champion's sticker away. Its name and moves scramble, and only then can the
 * level start.
 */
export function takeover(app, cover) {
  const { hand } = him(app.play);
  const again = story().met > 0;
  const go = $('[data-do="go"]', cover);
  const king = $('.boss', cover);
  const bubble = $('.speech', cover);
  // Everything waits on timers: none of it happens once this screen is gone.
  const live = () => king.isConnected && !cover.hidden;
  const later = (ms, fn) => setTimeout(() => { if (live()) fn(); }, ms);
  const quick = calm();
  go.classList.add('wait');
  let t = 1050;
  const words = CHAMP[app.run?.boss.id]?.cut || 'Bow before the Bl';
  let scratched = false;
  const scratch = () => { if (!scratched) { scratched = true; music.cut(); } };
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
    t = again ? 900 : 1150;
  }
  // Two knocks on the glass.
  for (const k of [0, 1]) {
    later(t + k * 380, () => {
      scratch();
      sound.knock();
      buzz.go(40);
      if (quick) return;
      move(cover, [{ transform: 'none' }, { transform: 'translate(2px, 3px) scale(1.006)' }, { transform: 'translate(-2px, -1px)' }, { transform: 'none' }], { duration: 180, easing: 'ease-out' });
      const [x, y] = middle(king);
      app.fx.ring(x, y + 30, 30, 170, { width: 6, color: 'rgba(225, 230, 245, .55)', life: 0.5 });
    });
  }
  t += 380 + 560;
  if (!quick) {
    // A hand reaches in from the top right and takes the champion away.
    let grab = null;
    later(t, () => {
      const [x, y] = middle(king);
      const s = clamp(innerWidth / 300, 1.1, 1.6);
      grab = [x, y + 6];
      hand.set({ ...offscreen('grip', 0.08, x, y + 6), a: 0.08, s, pose: 'grip', pinch: 0, alpha: 1, wave: 0, carry: null })
        .to({ x, y: y + 6, a: 0.02 }, 650, 'out');
      sound.creak();
    });
    t += 680;
    later(t, () => {
      hand.to({ pinch: 1 }, 100).to({ pinch: 0.55 }, 80);
      sound.pick();
      king.style.animation = 'none';
    });
    t += 220;
    later(t, () => {
      if (!grab) return;
      hand.to({ ...offscreen('grip', 0.14, grab[0], grab[1]), a: 0.14 }, 720, 'in', 'hide');
      const [x0, y0] = grab;
      const follow = () => {
        const st = hand.at();
        if (!st || !live()) return;
        king.style.translate = `${st.x - x0}px ${st.y - y0}px`;
        king.style.rotate = `${st.a * 57}deg`;
        requestAnimationFrame(follow);
      };
      follow();
    });
    t += 760;
  }
  // His name and his tricks fall apart.
  later(t, () => {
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
function scramble(node, to, ms) {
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
  // The print is made from the painted palm, so it waits for that picture.
  handReady('slap').then(() => {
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
  return `<h3>???</h3><div class="ripped" data-log="${where.toUpperCase()} · GOLD TOKEN · 7-3 · ${when}"><canvas class="smear" aria-hidden="true"></canvas>
    <p class="note">7-3. The lights went out. Two knocks. Someone else played.</p><p class="log" aria-label="${where}, Gold Token, 7-3, ${when}"></p></div>`;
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
  Promise.all([paper.decode(), document.fonts?.ready, handReady('slap')]).then(draw, draw);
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
  delete meta.story;
  delete meta.feats?.knock;
  meta.fresh = (meta.fresh || []).filter((id) => id !== 'knock');
  saveMeta();
}
