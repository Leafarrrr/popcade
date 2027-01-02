// The last fight with the Gold Token is his, whoever was on the sign: the cabinet's own player, the one who plays when
// nobody is at the controls. Nobody sees his face. There is a hand that comes up from below the screen (the painted
// gloves of hand.js), the words he types on the glass, and an empty screen where a boss would have his picture.
//
// What he does is in bosses.js and rules.js. This is how it looks. The board screen (play.js) and the files for foes,
// tricks and marks ask here when the fight is his. What he remembers, and what happens outside his fight, is in story.js.
import * as G from './rules.js';
import * as arena from './arena.js';
import { INK, picture, square } from './art.js';
import { calm, clamp, out, rnd } from './fx.js';
import { CUFF, UNIT, handOut, handPoint, handPose, handReady, loadHands, paintArm, paintPose, paintPrint, printArt, printScale } from './hand.js';
import { fitText, pixelCanvas, pixelText, textWidth } from './letters.js';
import * as music from './music.js';
import { SHAPES } from './shapes.js';
import { buzz, sound } from './sound.js';
import { saveMeta } from './store.js';
import { handsOff, late, scramble, story } from './story.js';
import { $, $$, closeCover, coverOpen, middle, move, sheetOpen } from './ui.js';

const HE = G.LAST;
/** Is this his fight? */
export const isHim = (play) => play.fight?.id === HE;

// ================================================================ things that move over the whole page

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
  /** With `voice`, a function, its words have an edge, are on top of everything, and are only as clear (0 to 1) as that says. */
  constructor(fx, voice = null) { Object.assign(this, { fx, voice, ops: [], end: 0, effect: null, heard: 0, clear: 1 }); }

  /** Where the words go: their middle (or where they begin, to the 'left'), the size of a letter pixel, and how wide they can be, in CSS pixels. */
  place(x, y, px, room, align = 'center') { Object.assign(this, { x, y, px, room, align }); return this; }

  get last() { return this.ops.length ? this.ops[this.ops.length - 1].to : ''; }
  type(text, per = 80) { return this.add('type', text.length * per, text); }
  erase(per = 34) { return this.add('erase', this.last.length * per, ''); }
  wait(ms) { return this.add('wait', ms, this.last); }
  fade(ms = 420) { return this.add('fade', ms, ''); }

  /** How long, in ms, until the words on it now are gone. Words that stay don't count. */
  get busy() { return this.ops.length && this.ops[this.ops.length - 1].kind === 'fade' ? Math.max(0, this.end - performance.now()) : 0; }

  add(kind, ms, to) {
    const t0 = Math.max(performance.now(), this.end);
    this.ops.push({ kind, t0, t1: t0 + ms, from: this.last, to, px: this.px });
    this.end = t0 + ms;
    if (!this.effect || !this.fx.front.includes(this.effect)) this.effect = this.fx.add({ life: 1e6, top: !!this.voice, draw: (g) => this.paint(g) }, true);
    return this;
  }

  stop() {
    Object.assign(this, { ops: [], end: 0, heard: 0 });
    if (this.effect) this.effect.life = 0;
    this.effect = null;
  }

  /** A sign came up while he was talking: he stops. If nobody could read it yet, he says it again once the sign is gone. */
  cut(now) {
    const { sign } = this.fx;
    if (!sign || sign.t0 <= this.from || now < sign.t0) return false;
    const again = now < this.read ? this.again : null;
    this.stop();
    again?.();
    return true;
  }

  paint(g) {
    const now = performance.now();
    let op = null;
    for (const o of this.ops) if (o.t0 <= now) op = o;
    if (!op) return;
    const last = this.ops[this.ops.length - 1];
    if (now >= this.end && (last.kind === 'fade' || last.kind === 'erase')) { this.stop(); return; }
    if (this.voice) {
      if (this.cut(now) || (op.kind === 'wait' && !op.from)) return; // or it isn't his turn to speak yet
      const clear = this.voice();
      this.clear = clear && this.clear + (clear - this.clear) * 0.22;
      if (!clear) return;
    }
    const p = clamp((now - op.t0) / Math.max(1, op.t1 - op.t0), 0, 1);
    let [text, full, alpha] = [op.from, op.from, this.voice ? this.clear : 1];
    if (op.kind === 'type') [text, full] = [op.to.slice(0, Math.ceil(p * op.to.length)), op.to];
    else if (op.kind === 'erase') text = op.from.slice(0, Math.floor((1 - p) * op.from.length));
    else if (op.kind === 'fade') alpha *= 1 - p;
    if (text.length !== this.heard) {
      if (text.length > this.heard && text[text.length - 1] !== ' ') sound.beep(text.length);
      else if (text.length < this.heard) sound.beep(-1);
      this.heard = text.length;
    }

    const busy = (op.kind === 'type' || op.kind === 'erase') && p < 1;
    pixelText(g, text, this.x, this.y, op.px, { full, alpha, room: this.room, align: this.align, dpr: this.fx.dpr, edge: !!this.voice, cursor: op.kind !== 'fade' && (busy || Math.floor(now / 420) % 2 === 0) });
  }
}

// ================================================================ his hand

/** The points the moves place a hand by (hand.js), from its cuff, in hand units. */
export const GRIP = handPoint(4, 'hold'); // a block, held at the top of the fist
const PALM = handPoint(13, 'palm'); // a slap, which lands on its own print
const SWEEP = handPoint(17, 'mid');
const GRAB = handPoint(23, 'hold'); // the champion, in a fist
const KNOCK = handPoint(31, 'mid');
export const PINCH = handPoint(25, 'hold'); // a crown, between finger and thumb
const TIP = handPoint(27, 'tip'); // the finger that presses a button

/** A flip (see drawHand): the poses in turn, each from its time in ms, at the game's pace `q`. */
export const frames = (q, ...steps) => steps.map(([ms, n]) => [ms / q, n]);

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

/** Squares as they lie on the board, for the hand to carry: `cells` where they are, `looks` what is on each. */
function cellsArt(play, cells, looks) {
  const [rows, cols] = [cells.map(G.rowOf), cells.map(G.colOf)];
  const [mr, mc] = [(Math.min(...rows) + Math.max(...rows) + 1) / 2, (Math.min(...cols) + Math.max(...cols) + 1) / 2];
  const list = cells.map((i, k) => [G.colOf(i) + 0.5 - mc, G.rowOf(i) + 0.5 - mr, looks[k] && play.look(looks[k])]).filter((x) => x[2]);
  return blocksArt(list, [(Math.max(...cols) - Math.min(...cols) + 1) / 2, (Math.max(...rows) - Math.min(...rows) + 1) / 2], play.fx.dpr);
}
/** Squares for a hand to carry: each [x, y, cell], from their middle, in squares. They reach `hw` across and `hh` down from there. */
export function blocksArt(list, [hw, hh], dpr) {
  const draw = (g, st) => {
    // The higher it is lifted, the bigger it looks and the further off its shadow falls.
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
  /** How far it reaches from its middle, across and down, at st.size. */
  draw.ext = (st) => [hw * st.size, hh * st.size];
  return draw;
}
/** A block of the tray, for the hand to carry. */
function pieceArt(play, piece) {
  const shape = SHAPES[piece.s];
  return blocksArt(shape.cells.map(([r, c]) => [c + 0.5 - shape.w / 2, r + 0.5 - shape.h / 2, { c: piece.c }]), [shape.w / 2, shape.h / 2], play.fx.dpr);
}
/** A crown for the hand to carry, st.size wide. */
export function crownArt(id) {
  const img = () => picture(`tiles/${id}`);
  const tall = () => { const it = img(); return it ? it.naturalHeight / it.naturalWidth : 1; };
  const draw = (g, st) => {
    const it = img();
    if (!it) return;
    const w = st.size * (1 + (st.lift || 0) * 0.08);
    g.drawImage(it, -w / 2, (-w * tall()) / 2, w, w * tall());
  };
  draw.ext = (st) => [st.size / 2, (st.size * tall()) / 2];
  return draw;
}
/** His remote: an old grey one with a red REW button, and a little red window that lights as he presses. */
function remoteArt() {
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
}
/** The middle of some squares, on the page. */
function midOf(play, cells) {
  const spots = cells.map((i) => play.spot(i));
  const [xs, ys] = [spots.map((p) => p[0]), spots.map((p) => p[1])];
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
}

/** The dark that falls over everything when the lights go out. */
function paintVeil(g, st) {
  if (st.alpha <= 0) return;
  g.globalAlpha = st.alpha;
  g.fillStyle = '#04050d';
  g.fillRect(0, 0, innerWidth, innerHeight);
}
/** The champion he takes away, `h` tall with its middle at (x, y). */
function paintGuest(g, st) {
  const img = (st.dazed && picture(`bosses/${st.id}dazed`)) || picture(`bosses/${st.id}`);
  if (!img) return;
  const w = (st.h * img.naturalWidth) / img.naturalHeight;
  if (st.air != null) { g.globalAlpha = 0.34 * (1 - st.air); g.fillStyle = INK; g.beginPath(); g.ellipse(st.x, st.y + st.h * 0.5, w * 0.4, st.h * 0.07, 0, 0, 7); g.fill(); g.globalAlpha = 1; }
  g.translate(st.x, st.y + st.h / 2);
  g.rotate(st.a || 0);
  g.scale(1 + (st.sq || 0) * 0.7, 1 - (st.sq || 0));
  g.drawImage(img, -w / 2, -st.h, w, st.h);
}

// ================================================================ on the play screen

const cast = new WeakMap();
/** His hands, the glass and the dark of one screen. */
export function him(play) {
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
    c = { veil: new Actor(play.fx, paintVeil, false), guest: new Actor(play.fx, paintGuest), hand: hand(), palm: hand(), glass: new Glass(play.fx), voice: new Glass(play.fx, () => heard(play)) };
    cast.set(play, c);
  }
  return c;
}

/** In his fight the sky behind the game goes grey. */
/** His grey over the sky. It comes slowly, or right away where nobody sees the change: `now`. */
export function dim(on, now = false) {
  const sky = $('#sky');
  sky.classList.toggle('now', now);
  document.body.classList.toggle('dim', on);
  if (now) { void sky.offsetWidth; requestAnimationFrame(() => sky.classList.remove('now')); }
}

/** The pictures of his fight, and those of the champion he takes it from. */
export function fetch(guest = '') {
  loadHands();
  if (guest) for (const name of [guest, `${guest}dazed`]) picture(`bosses/${name}`);
}
/** Everything of his off the screen at once: another one comes. */
export function quiet(play) {
  const c = cast.get(play);
  if (c) for (const one of Object.values(c)) one.stop();
  play.glass?.remove();
  Object.assign(play, { lamps: null, guest: null, scene: 0, until: 0, fists: [], tugged: null, dressed: '', turn: 0, eye: null, glass: null, cracks: 0, taken: 0 });
  const { face } = play.node;
  face.classList.remove('his', 'wrong', 'turn');
  $('.tube', face)?.remove();
  play.thrown?.cancel();
  play.setThreed(false, true);
  document.documentElement.classList.remove('melt');
  document.body.classList.remove('glitched');
}

const handSize = (play) => clamp(play.css / 32, 1, 1.6);
const pace = (play) => play.seq.speed || 1;
/** One step of a scene of his. Its hands, words and screens all go by `pace`, so the show leaves its time alone. */
const shot = (play, ms, fn) => play.step(ms, fn, true);
/** How long, in ms, until a hand is out of sight. The next thing it does has to wait for that. */
const gone = (one) => (one.base ? Math.max(0, one.end - performance.now()) : 0);

/** His shoulder, off the bottom of the screen, for a hand going to x: a little right of the middle, for his right hand. */
export const shoulder = (x) => ({ rx: innerWidth * 0.56 + (x - innerWidth / 2) * 0.3, ry: innerHeight + clamp(innerHeight * 0.32, 200, 420) });
/**
 * Where a hand going to (x, y) waits out of sight, and goes back to: on the way from there to the shoulder, far enough
 * that nothing shows. `tall` is how far it, and what it holds, reach out past (x, y).
 */
export function hiding(x, y, { rx, ry }, tall) {
  const far = ry > y ? innerHeight + tall + 30 : -tall - 30;
  return { x: x + ((rx - x) * (far - y)) / (ry - y), y: far };
}

/** A hand comes up from below the screen, to (x, y) in the moves that follow. `state`: how it looks. */
function come(play, one, x, y, tall, { arm = shoulder(x), ...state }) {
  one.away = hiding(x, y, arm, tall);
  one.going = false;
  return one.set({ ...one.away, ...arm, s: handSize(play), orbit: 0, pose: 1, pin: null, a: 0, sq: 0, lift: 0, alpha: 1, wave: 0, carry: null, aim: null, ...state });
}
/** And back it goes, while the game goes on. */
function leave(one, ms, more = {}) {
  one.going = true;
  one.to({ ...one.away, ...more }, ms, 'in', 'hide');
}
/** The player is quicker than he is: he drops everything and pulls back his hands. */
export function hurry(play) {
  const c = cast.get(play);
  if (!c) return;
  for (const one of [c.hand, c.palm]) {
    if (!one.base || one.going) continue;
    if (one.at()?.orbit) { one.stop(); continue; }
    one.set({ carry: null, aim: null });
    leave(one, 260);
  }
  c.guest.stop();
  if (c.veil.base) c.veil.set({}).to({ alpha: 0 }, 220, 'out', 'hide');
  c.glass.stop();
  play.thrown?.cancel();
}

/** The glass over the board: words go in its middle. */
function onBoard(play, glass) {
  hush(play);
  const box = play.node.board.getBoundingClientRect();
  return glass.place(box.left + box.width / 2, box.top + box.height / 2, clamp(play.css * 0.085, 2, 4.4), box.width * 0.84);
}
/** How long it takes to type, wait and wipe these lines, `per` ms to a letter. */
export const sayTime = (lines, per, hold) => lines.reduce((t, line, k) => t + line.length * per + hold + (k < lines.length - 1 ? line.length * 34 : 0), 0);

/**
 * He says something: it is typed over the board, a letter at a time. No bubble, and no capitals. The game goes on
 * meanwhile. A sign that is up goes first, and with a block in hand the board can be seen through his words.
 */
export function say(play, line, ms = 1300) {
  const { voice, glass } = him(play);
  const { sign } = play.fx;
  hush(play);
  const box = play.node.board.getBoundingClientRect();
  if (!box.width) return;
  const now = performance.now();
  const px = fitText(line, box.width * 0.88, play.css * 2, clamp(play.css * 0.085, 2, 4.4), 1.6);
  voice.place(box.left + box.width / 2, box.top + box.height / 2, px, box.width * 0.9);
  const wait = Math.max(glass.busy, sign ? sign.t0 + (sign.life * 1000) / (sign.q || 1) - now - 120 : 0);
  if (wait > 0) voice.wait(Math.min(wait, 1500));
  voice.type(line, calm() ? 0 : 46);
  Object.assign(voice, { from: now, read: voice.end + Math.min(ms, 700), again: () => say(play, line, ms) });
  voice.wait(ms).fade(260);
}
export function hush(play) { cast.get(play)?.voice.stop(); }
/** How clear his words are: they aren't there while something else is open, and only just while a block is in hand. */
const heard = (play) => (sheetOpen() || coverOpen() || !play.node.told.hidden ? 0 : play.drag ? 0.2 : 1);
/** One of the lines he says once in a fight. */
function once(play, key, line) {
  if (!line || play.spoke.has(key)) return;
  play.spoke.add(key);
  say(play, line);
}
/** Lines on the glass over the board, one after another. The show waits for them. */
function sayLines(play, lines, per = 70, hold = 800) {
  const { glass } = him(play);
  const quick = calm() ? 0 : 1;
  shot(play, () => glass.busy, () => {});
  shot(play, sayTime(lines, per * quick, hold) + 380, (fast) => {
    if (fast) { glass.stop(); return; }
    const q = pace(play);
    onBoard(play, glass);
    lines.forEach((line, k) => {
      glass.type(line, (per * quick) / q).wait(hold / q);
      if (k < lines.length - 1) glass.erase(34 / q);
    });
    glass.fade(360 / q);
  });
}

// ---------------------------------------------------------------- the place where a boss would be

/**
 * What fills the row over his bars: an empty screen, and no name. While someone else stands there it is theirs: a
 * champion he takes the fight from, or one whose moves he borrows.
 */
export function dress(play) {
  const { face, name } = play.node;
  const { guest } = play; // a champion, '' for nobody at all, or null: it is his. Then his own tray is on his screen
  const lent = guest == null ? play.view.who : '';
  const who = G.FIGHTS[guest || lent];
  const his = guest == null && !lent;
  play.dressed = `${guest}|${lent}`;
  face.classList.toggle('his', his);
  face.classList.toggle('wrong', !!lent);
  $('.tube', face)?.remove();
  if (his) { face.append(tube('ask')); tubes(face); showHis(play); }
  if (who) $('img', face).src = `img/bosses/${who.id}.webp`;
  name.textContent = who ? who.name : his ? G.FIGHTS[HE].name : '';
  name.classList.toggle('long', name.textContent.length > 11);
  play.fitLine();
  face.style.opacity = guest === '' || play.out ? 0 : ''; // nobody there yet, or the King is out on the board
}
/** What each of his blocks is made of. */
const MINE = { c: -1, k: 'his' };
/** His own tray, on his screen: the big block is the one he plays after yours, and the small ones come after that. */
export function showHis(play, fresh = false) {
  const tv = $('.tube', play.node.face);
  if (!tv) return;
  const { his, knock } = play.view;
  const key = `${(his || []).join()}|${!!knock}`;
  if (tv.dataset.his === key) return;
  tv.dataset.his = key;
  tv.classList.toggle('plays', !!his);
  $('.own', tv)?.remove();
  $('.ko', tv)?.remove();
  if (!his) return;
  if (knock) { const c = pixelCanvas('x_x', 6, '#f2f5ff'); c.className = 'ko'; c.removeAttribute('style'); tv.append(c); return; }
  const S = 240;
  const c = document.createElement('canvas');
  c.className = 'own';
  c.width = c.height = S;
  const g = c.getContext('2d');
  his.forEach((id, k) => {
    const { cells, w, h } = SHAPES[id];
    const [x, y] = k ? [0.79, k === 1 ? 0.29 : 0.71] : [0.36, 0.5];
    const s = S * Math.min(k ? 0.105 : 0.2, (k ? 0.33 : 0.64) / Math.max(w, h));
    // Drawn as an old screen would: glowing, with a dark line between the squares.
    [g.fillStyle, g.shadowColor, g.shadowBlur] = [k ? '#c4a8ff' : '#f1e8ff', '#8a4dff', k ? 8 : 20];
    g.beginPath();
    for (const [r, col] of cells) g.roundRect(x * S + (col - w / 2) * s + s * 0.06, y * S + (r - h / 2) * s + s * 0.06, s * 0.88, s * 0.88, s * 0.16);
    g.fill();
  });
  tv.append(c);
  if (fresh && !calm()) c.animate([{ transform: 'translateX(26%) scale(.7)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 300, easing: 'cubic-bezier(.2, 1.4, .4, 1)' });
}
/** What the row says about whoever stands there. */
export const doesOf = (play) => (play.guest ? G.FIGHTS[play.guest].phases[0].does : '');

/**
 * An old screen that shows no picture, only static: `ask` with a question mark, `print` with his hand on it, `wave`
 * with his hand waving. It is an empty box until `tubes` fills it in.
 */
export const tube = (what, cls = '') => {
  const node = document.createElement('span');
  node.className = `tube ${cls}`;
  node.dataset.tube = what;
  return node;
};
export const tubeHtml = (what, cls = '') => tube(what, cls).outerHTML;

let snow = null;
/** Six pictures of static side by side; the style sheet runs through them. */
function snowArt() {
  if (snow) return snow;
  const [n, frames] = [26, 6];
  snow = document.createElement('canvas');
  snow.width = n * frames;
  snow.height = n;
  const g = snow.getContext('2d');
  const data = g.createImageData(snow.width, n);
  for (let k = 0; k < data.data.length; k += 4) {
    const v = Math.random() ** 1.7 * 255;
    data.data.set([v * 0.86, v * 0.9, v, 255], k);
  }
  g.putImageData(data, 0, 0);
  return snow;
}
/** Fills in the screens on this part of the page. */
export function tubes(root = document) {
  for (const node of $$('.tube:empty', root)) {
    const noise = document.createElement('canvas');
    const art = snowArt();
    noise.className = 'snow';
    noise.width = art.width;
    noise.height = art.height;
    noise.getContext('2d').drawImage(art, 0, 0);
    node.append(noise);
    const what = node.dataset.tube;
    if (what === 'ask') { const c = pixelCanvas('?', 8, '#f2f5ff'); c.className = 'mark'; c.removeAttribute('style'); node.append(c); continue; }
    const S = 240;
    const c = document.createElement('canvas');
    c.className = 'full';
    c.width = c.height = S;
    node.append(c);
    const g = c.getContext('2d');
    if (what === 'print') { const art = printArt(1, 7, S * 0.84); g.drawImage(art, (S - art.width) / 2, (S - art.height) / 2); continue; }
    handReady(29).then(() => { g.shadowColor = 'rgba(4, 6, 20, .7)'; g.shadowBlur = 14; paintPose(g, 29, S * 0.5, S * 1.03, 0.52, -0.05); });
  }
}

/** The colors of a bulb that is off: its glass, and the shine on it. */
export const LAMPS = { gold: ['#c79a3c', '#ecd08a'], dark: ['#33384f', '#59607f'], grey: ['#98a1ba', '#e2e7f5'] };
/** How bulb `i` of the frame looks now: 'gold' as always, 'dark' or 'grey'. */
export function lamp(play, i, now) {
  const l = play.lamps;
  if (!l) return 'gold';
  if (l.mode === 'flick') return Math.sin(now / 23 + i * 1.7) > 0.1 && now < l.until ? 'dark' : 'gold';
  const reached = !l.t0 || now >= l.t0 + i * l.per;
  if (l.mode === 'out') return reached ? 'dark' : 'gold';
  return reached ? 'grey' : 'dark';
}

// ================================================================ he comes

/** What a champion was about to say when somebody knocked. */
const CUT = {
  king: 'Bow before the Bl', rivet: 'Mind your he', mouse: 'It’s not a hole, it’s my fr', sweetheart: 'You came back! Stay for',
  stoplight: 'Halt! Wait for the gr', twins: 'Red is be', mochi: 'Mrr', bandit: 'Step right up! The od',
};

/**
 * The first step of his fight, as the board's picture falls into place. If it was going to be a champion's fight, the
 * champion comes on as always, and nothing looks wrong.
 */
export function enter(play) {
  if (!play.guest) return;
  const { face } = play.node;
  move(face, [{ transform: 'translateY(-140px) scale(1.5)', opacity: 0 }, { transform: 'translateY(6px) scale(1.18, .8)', opacity: 1, offset: 0.6 }, { transform: 'translateY(-7px) scale(.94, 1.1)', offset: 0.8 }, { transform: 'none' }], { duration: 560, easing: 'ease-in' });
  play.punch(4);
  sound.boss();
  play.later(260, () => sound.fanfare());
  arena.cue('champHail');
}
/** What he types once the lights are out, from meeting to meeting. The last line tells what is new. */
const HELLO = [
  ['oh.', 'someone’s playing.'],
  ['you again.', 'i found the remote.'],
  ['nice crowns.', 'can i see them?'],
  ['you swap too much.'],
  ['press start.', 'player 2 has joined.'],
  ['nice blocks.', 'want to trade?'],
  ['this game looks old.'],
  ['i’m not losing again.'],
];
/** In his own game he says something else, and so he does once he has quit on the player and is met again. */
function hello(play) {
  const { run } = play;
  const { said } = story();
  let lines = HELLO[(run.meeting || 1) - 1];
  if (play.map.proto) lines = ['welcome to my game.'];
  else if (run.tame) { lines = [said.back ? G.FIGHTS[HE].talk.again : 'you came back.', ...(run.meeting > 1 ? lines.slice(-1) : [])]; said.back = true; }
  if (late() && !said.late) { said.late = true; lines = [...lines, 'it’s late. i don’t sleep either.']; }
  saveMeta();
  return lines;
}
/** What plays in his fights. In his own game it is another song, and that one goes on whoever he borrows from. */
const songOf = (play) => (play.map.proto ? 'machine' : HE);
const sing = (play, how) => { play.app.song = songOf(play); music.play(play.app.song, how); };
/** And then he takes over. The first time he takes his time. */
export function comes(play) {
  const { app, guest, run } = play;
  const own = !!play.map.proto;
  const again = own || run.meeting > 1 || !!run.tame; // who has met him gets on with it
  app.seen('demo');
  play.scene = performance.now() + 900; // from then on a touch hurries it along
  if (guest) taken(play, guest, again);
  const lines = hello(play);
  const { glass, veil } = him(play);
  const n = play.bulbs.length;
  const [per, hold, bulb] = again ? [calm() ? 0 : 50, 620, 8] : [calm() ? 0 : 74, 700, 13];
  // The bulbs go out one by one.
  shot(play, (again ? 120 : 240) + n * bulb, (fast) => {
    play.guest = '';
    dress(play);
    play.paintLine();
    dim(true);
    if (!guest) music.ready(songOf(play));
    if (fast) { arena.show(null); return; }
    play.later(1400, () => arena.show(null)); // by then nobody can see it any more
    const now = performance.now();
    const q = pace(play);
    play.lamps = { mode: 'out', t0: now, per: bulb / q };
    play.until = now + (300 + n * bulb) / q;
    veil.set({ alpha: 0 }).to({ alpha: 0.62 }, (200 + n * bulb) / q, 'inout');
    sound.hum();
  });
  // He types, and his song starts in the dark.
  shot(play, sayTime(lines, per, hold) + (again ? 60 : 120), (fast) => {
    sing(play);
    if (fast) return;
    const q = pace(play);
    onBoard(play, glass);
    lines.forEach((line, k) => {
      glass.type(line, per / q).wait(hold / q);
      if (k < lines.length - 1) glass.erase(34 / q);
    });
  });
  // The lights come back on, grey, and so does the screen in his place.
  shot(play, 460, (fast) => {
    play.guest = null;
    play.scene = 0;
    dress(play);
    play.paintLine();
    if (fast) return;
    const now = performance.now();
    const q = pace(play);
    glass.fade(300 / q);
    veil.to({ alpha: 0 }, 420 / q, 'inout', 'hide');
    play.lamps = { mode: 'grey', t0: now, per: 9 / q };
    play.until = now + (200 + n * 9) / q;
    move(play.node.face, [{ transform: 'scale(.1, .03)', filter: 'brightness(6)' }, { transform: 'scale(1, .04)', filter: 'brightness(6)', offset: 0.4 }, { transform: 'scale(1.06, 1.08)', filter: 'brightness(2.4)', offset: 0.75 }, { transform: 'none', filter: 'none' }], { duration: 460, easing: 'ease-out' });
    sound.fuzz();
    buzz.go(14);
  });
  if (own) breakHud(play);
}

/** The champion is cut off by two knocks on the glass, comes out to look, and is taken away. */
function taken(play, id, again) {
  const { hand, guest } = him(play);
  const { node, fx } = play;
  const words = CUT[id] || G.FIGHTS[id].talk.hello.slice(0, 12);
  const quick = calm();
  const z = again ? 0.76 : 1; // quicker for somebody who has seen it
  const speak = (text) => play.quote(text);
  const hold = 40;
  shot(play, quick ? 620 : again ? 460 : words.length * hold + 60, (fast) => {
    if (fast) return;
    if (again || quick) { speak(`${words}\u2060—`); sound.babble(3); return; } // (the dash stays with its word)
    for (let k = 1; k <= words.length; k++) play.must(k * hold, () => { speak(words.slice(0, k)); if (k % 4 === 1) sound.babble(1); });
  });
  shot(play, quick ? 700 : again ? 420 : 900, (fast) => {
    music.cut();
    music.ready(HE); // and his own song is fetched
    if (fast) return;
    speak(`${words}\u2060—`);
    const now = performance.now();
    const knocks = again ? [0] : [0, 380];
    play.lamps = { mode: 'flick', until: now + knocks.length * 300 };
    play.until = now + 900;
    for (const at of knocks) play.later(at, () => {
      sound.knock();
      play.punch(6);
      buzz.go(40);
      const [x, y] = play.center();
      fx.ring(x, y, 30, play.css * 4, { width: 6, color: 'rgba(225, 230, 245, .6)', life: 0.5 });
    });
  });
  if (quick) { shot(play, 0, () => play.hush()); return; }
  // Who is there? The champion jumps out of the row, and lands on the board to have a look.
  const s = clamp(innerWidth / 300, 1.1, 1.6);
  let [x, y, h] = [0, 0, 0];
  const put = () => {
    [x, y] = play.center();
    h = Math.min(play.css * 4.2, 210);
  };
  shot(play, 560, (fast) => {
    play.hush();
    if (fast) return;
    put();
    const [x0, y0] = middle(node.face);
    const small = node.face.offsetHeight;
    node.face.style.opacity = 0;
    guest.set({ id, dazed: false, x: x0, y: y0, h: small, a: 0, sq: 0, air: 1 })
      .to({ x: x0 + (x - x0) * 0.35, y: y0 - 12, h: small + (h - small) * 0.4, a: -0.16 }, 170, 'out')
      .to({ x, y, h, a: 0, air: 0 }, 230, 'in')
      .to({ sq: 0.18 }, 60, 'out')
      .to({ sq: 0 }, 130, 'out');
    sound.throw();
    play.must(400, () => { play.punch(6); sound.land(); buzz.go([20, 14, 30]); fx.label(x + h * 0.42, y - h * 0.5, '?', { size: 46, colors: ['#fff', '#ffe14a'], life: 0.8, rise: 16, tilt: 0.14 }); });
  });
  const at = () => [x, y + h * 0.2];
  shot(play, 520 * z, (fast) => {
    if (fast) return;
    const q = pace(play) / z;
    const [hx, hy] = at();
    come(play, hand, hx, hy, h * 0.75 + 170 * UNIT * s, { s, pose: frames(q, [0, 21], [330, 22]), pin: GRAB }).to({ x: hx, y: hy }, 500 / q, 'out');
    sound.creak();
  });
  shot(play, 300 * z, (fast) => {
    if (fast) return;
    const q = pace(play) / z;
    guest.set({ dazed: true }).to({ sq: 0.1, a: 0.06 }, 90 / q, 'out').to({ sq: 0, a: -0.05 }, 110 / q, 'out');
    hand.set({ pose: 24 }).to({ sq: 0.1 }, 90 / q, 'out').to({ sq: 0 }, 110 / q, 'out');
    sound.pick();
    buzz.go(24);
  });
  shot(play, 620 * z, (fast) => {
    if (fast) return;
    const q = pace(play) / z;
    const [hx, hy] = at();
    guest.to({ x: x + hand.away.x - hx, y: y + hand.away.y - hy, a: 0.2, air: 1 }, 600 / q, 'in', 'hide');
    leave(hand, 600 / q);
    sound.back();
    play.later(420 * z, () => sound.thud());
  });
}

/** Whatever happened on the way, this is how his fight looks when everything has been shown. */
export function sync(play) {
  const { phase, deep } = play.fight;
  const own = !!play.map.proto;
  play.scene = 0;
  closeFake();
  if (play.guest != null) { play.guest = null; play.hush(); }
  if (play.dressed !== `null|${play.view.who}`) dress(play);
  showHis(play);
  if (phase !== 'won') while ((play.cracks || 0) < play.view.bar) crack(play);
  if (own && !play.root.classList.contains('broken')) { play.root.classList.add('broken'); play.layout(); }
  play.setThreed(!!deep && phase !== 'won', true);
  if (phase === 'won') { if (!own) { play.lamps = null; dim(false); } return; }
  if (play.lamps?.mode !== 'grey') play.lamps = { mode: 'grey' };
  dim(true);
  if (phase === 'play') setting(play);
}
/** The sky that goes with his fight, grey, or that of the champion he borrows from, gone wrong. And his song. */
export function setting(play) {
  const { who } = play.view;
  const { body } = document;
  body.dataset.sky = 'boss';
  body.classList.toggle('glitched', !!who);
  dim(true);
  if ((document.body.dataset.arena || '') !== who) arena.show(who || null);
  sing(play, { again: true });
}

// ================================================================ what he marked comes down

/** These marks have been dealt with. */
function drop(play, list) {
  const v = play.view;
  v.marks = v.marks?.filter((m) => !list.some((x) => x.i === m.i && x.way === m.way)) || null;
  if (!v.marks?.length) v.marks = null;
  play.paintLine();
}
const groups = (all) => [...new Set(all.map((m) => m.g))].map((g) => all.filter((m) => m.g === g));

/** His hand brings a block, carries one of yours off, or takes a crown. The stones that are left fall like everyone's (tricks.js). */
export function land(play, all) {
  const rest = [];
  for (const list of groups(all)) {
    const [{ way }] = list;
    if (way === 'p2') brings(play, list);
    else if (way === 'lift') carries(play, list);
    else if (way === 'take') takes(play, list);
    else rest.push(...list);
  }
  return rest;
}

/** The hand lets go of what it holds, and goes back down. */
function letsGo(play, hand, q) {
  hand.set({ carry: null, pose: frames(q, [0, 7], [110, 8]) }).to({ sq: -0.04 }, 90 / q, 'out').to({ sq: 0 }, 70 / q, 'inout');
  leave(hand, 400 / q);
}
/** Nothing doing: what lay there holds, all of it at once. */
function holds(play, cells) {
  const { fx, css, view: v } = play;
  const there = cells.filter((i) => v.board[i]);
  for (const i of there) {
    play.start('jelly', i, 480);
    const [x, y] = play.spot(i);
    fx.ring(x, y, css * 0.35, css * 1.2, { color: '#7dffa0', width: 9 });
    fx.stars(x, y, 4, { power: 1, size: 13, colors: ['#fff', '#b8ffcb', '#43e06a'] });
  }
  sound.shield(0);
  buzz.go(9);
}

/** A dark block of Player 2, set down where it is in the way. With something in its place, he has to take it home. */
function brings(play, list) {
  const { hand } = him(play);
  const { open } = list[0];
  const cells = list.map((m) => m.i);
  const cell = () => ({ c: -1, k: 'p2' });
  const art = cellsArt(play, cells, cells.map(cell));
  const still = calm(); // then there is no hand: things are just where he puts them
  let at = null;
  shot(play, () => gone(hand), () => {});
  shot(play, still ? 0 : 480, (fast) => {
    if (fast || still) return;
    const q = pace(play);
    at = midOf(play, cells);
    const tall = art.ext({ size: play.css })[1] + 130 * UNIT * handSize(play);
    come(play, hand, ...at, tall, { pose: 6, pin: GRIP, lift: 1, size: play.css, carry: art }).to({ x: at[0], y: at[1] + play.css * 0.5 }, 460 / q, 'out');
    sound.creak();
  });
  if (!open) {
    // It bumps against what lies there, twice.
    shot(play, 430, (fast) => {
      drop(play, list);
      if (fast) return;
      if (!at) { holds(play, cells); return; }
      const q = pace(play);
      const [x, y] = at;
      const far = play.css * 0.55;
      hand.to({ y: y + 5, lift: 0.4, sq: 0.05 }, 110 / q, 'in').to({ y: y + far, x: x + 5, lift: 1, sq: 0 }, 110 / q, 'out').to({ y: y + 5, lift: 0.4, sq: 0.05 }, 100 / q, 'in').to({ y: y + far, x: x - 3, lift: 1, sq: 0 }, 100 / q, 'out');
      play.later(110 / q, () => holds(play, cells));
      play.later(320 / q, () => sound.shield(2));
    });
    shot(play, 110, (fast) => { if (fast || !at) return; leave(hand, 430 / pace(play)); sound.back(); once(play, 'blocked', play.foe.talk.blocked); });
    return;
  }
  shot(play, still ? 0 : 240, (fast) => {
    if (fast || !at) return;
    const q = pace(play);
    hand.to({ y: at[1] }, 140 / q, 'inout').to({ lift: 0, sq: 0.08, pose: 4 }, 95 / q, 'in');
  });
  shot(play, 170, (fast) => {
    drop(play, list);
    for (const i of cells) { play.view.board[i] = cell(); if (!fast) play.start('drop', i, 380); }
    if (fast) return;
    if (at) letsGo(play, hand, pace(play));
    thump(play, cells, 0.2);
    sound.stone(1);
    once(play, 'p2', 'PLAYER 2');
  });
}

// ================================================================ his turn

/** Blocks of the player's that are still to come before it is his turn. */
const toCome = (play) => play.view.need - (play.drag?.ghost && play.drag.slot < G.KEPT ? 1 : 0);
/** Where his next block goes with the board as it is, or as it would be with the block in hand. */
function eyeOf(play, ghost, now) {
  const { view: v, run, drag, fight: f } = play;
  if (!v.his || v.knock || play.landing || play.guest != null || f.phase !== 'play' || (play.seq.busy && !ghost)) return null;
  const from = ghost ? `${drag.slot}|${ghost.r}|${ghost.c}` : '';
  if (play.eye?.from !== from || now > play.eye.next) {
    const at = G.hisBest(run, G.strewn(run, ghost ? G.boardAfter(run, drag.slot, ghost.r, ghost.c, ghost) : f.board));
    const id = at ? `${at.cells}|${at.rows}|${at.cols}` : '';
    const e = play.eye || { id: '', t0: 0 };
    const wins = !!at && at.rows.length + at.cols.length > 0;
    play.eye = { from, id, at, wins, next: now + 160, t0: e.id === id ? e.t0 : now };
    if (!!e.wins !== wins) play.paintLine();
  }
  return play.eye;
}
/** The place he is eyeing for his next block, and the lines he would finish with it: faint at first, and clear with the last block of the tray. */
export function drawNext(play, g, now, ghost) {
  const e = eyeOf(play, ghost, now);
  if (!e?.at) { if (!e) play.eye = null; return; }
  const { cell: s, pad, map } = play;
  const { cells, rows, cols } = e.at;
  const near = [1, 1, 0.45, 0][clamp(toCome(play), 0, 3)];
  const alpha = clamp((now - e.t0) / 150, 0, 1);
  const box = (i, by) => { g.beginPath(); g.roundRect(pad + G.colOf(i) * s + by, pad + G.rowOf(i) * s + by, s - by * 2, s - by * 2, s * 0.2); };
  if (e.wins) {
    g.fillStyle = '#a45cff';
    g.globalAlpha = alpha * (0.2 + 0.16 * near * (1 + Math.sin(now / 130)));
    for (const i of new Set([...rows.flatMap((n) => map.rows[n]), ...cols.flatMap((n) => map.cols[n])])) { box(i, 1); g.fill(); }
  }
  const art = square(MINE, s);
  g.globalAlpha = alpha * (0.28 + 0.26 * near + 0.08 * near * Math.sin(now / 170));
  for (const i of cells) g.drawImage(art, pad + G.colOf(i) * s, pad + G.rowOf(i) * s, s, s);
  g.globalAlpha = alpha * (0.4 + 0.5 * near);
  g.strokeStyle = '#dcc2ff';
  g.lineWidth = Math.max(1.5, s * 0.05);
  for (const i of cells) { box(i, s * 0.06); g.stroke(); }
  g.globalAlpha = 1;
}
/** What the row says about that, once there is something to lose. */
export function warnOf(play) {
  if (play.view.marks || !play.eye?.wins || toCome(play) > 1) return null;
  const { rows, cols } = play.eye.at;
  return [rows.length + cols.length > 1 ? 'He’ll finish those lines!' : `He’ll finish that ${rows.length ? 'row' : 'column'}!`, 'soon'];
}

/** While he plays, his screen, the lamps and the glow of the board are violet. */
function turn(play, ms) {
  const { face } = play.node;
  const until = play.turn = performance.now() + ms;
  face.classList.add('turn');
  play.paintFever();
  play.must(ms, () => { if (play.turn !== until) return; play.turn = 0; face.classList.remove('turn'); play.paintFever(); }); // sooner, if the player is quicker
}
/** Does only one square miss in a line that he has just played into? 'row' or 'column'. */
function almost({ map, view: { board } }, cells) {
  const open = (line) => line.filter((i) => !board[i]).length === 1 && !line.some((i) => board[i]?.k === 'stone');
  return cells.some((i) => open(map.rows[G.rowOf(i)])) ? 'row' : cells.some((i) => open(map.cols[G.colOf(i)])) ? 'column' : '';
}
/** His squares go home to his screen, the nearest first. */
function takesHome(play, cells) {
  const { view: v, css: s } = play;
  const [tx, ty] = middle(play.node.face);
  const list = cells.map((i) => ({ i, at: play.spot(i), art: v.board[i] && square(play.look(v.board[i]), s * play.fx.dpr) })).filter((x) => x.art);
  list.sort((a, b) => Math.hypot(a.at[0] - tx, a.at[1] - ty) - Math.hypot(b.at[0] - tx, b.at[1] - ty));
  const T = 300;
  const q = pace(play);
  list.forEach(({ at: [x, y], art }, k) => {
    const wait = k * 24;
    play.fly({
      life: (wait + T) / 1000 / q, front: true,
      draw(g, t) {
        const p = clamp((t * 1000 * q - wait) / T, 0, 1);
        const e = p * p;
        const size = s * (1 + 0.16 * Math.sin(Math.PI * p) - 0.72 * e);
        g.translate(x + (tx - x) * e, y + (ty - y) * e - Math.sin(Math.PI * p) * 24);
        g.rotate(p * 2.2);
        g.drawImage(art, -size / 2, -size / 2, size, size);
      },
    });
  });
  play.later((140 + T) / q, () => bumpTv(play));
  sound.sweep();
}
/** His screen swallows something. */
function bumpTv(play) {
  const tv = $('.tube', play.node.face);
  if (tv && !calm()) tv.animate([{ transform: 'none' }, { transform: 'scale(1.16)', offset: 0.3 }, { transform: 'scale(.95)', offset: 0.65 }, { transform: 'none' }], { duration: 320 });
}

// ---------------------------------------------------------------- the glass between him and the player

/** Where he hits it, one bar after another, as parts of the board. From below the screen he never reaches up over the board: at its top his fist comes from above. */
const HITS = [[1, 0], [0, 1], [1, 1], [0, 0], [1, 0.5], [0, 0.5], [0.5, 1], [0.5, 0]];
const CRACK = 250;
/** One crack: thin rays from where he hit it, short ones over the board, and a net between them. `inside`: the way to the middle of the board. */
function crackArt([ix, iy], seed) {
  let n = seed * 7919 + 13;
  const dice = (a, b) => { n = (n * 16807) % 2147483647; return a + ((n % 10000) / 10000) * (b - a); };
  const k = 2;
  const c = document.createElement('canvas');
  c.className = 'crack';
  c.width = c.height = CRACK * k;
  const g = c.getContext('2d');
  g.setTransform(k, 0, 0, k, (CRACK * k) / 2, (CRACK * k) / 2);
  g.lineJoin = 'round';
  const rays = Array.from({ length: 11 }, (_, i) => {
    const a = (i / 11) * Math.PI * 2 + dice(-0.17, 0.17);
    const over = Math.cos(a) * ix + Math.sin(a) * iy > 0.1; // it runs over the board
    const long = over ? dice(34, 58) : dice(48, 84);
    let turn = a;
    let [x, y] = [0, 0];
    const at = [[0, 0]];
    for (let j = 1; j <= 5; j++) { turn = a + dice(-0.34, 0.34); x += Math.cos(turn) * (long / 5); y += Math.sin(turn) * (long / 5); at.push([x, y]); }
    return { at, over };
  });
  const trace = ({ at }, wide) => {
    const side = (d) => at.map(([x, y], j) => { const [px, py] = at[Math.max(0, j - 1)]; const t = Math.atan2(y - py, x - px); const w = d * wide * (1 - j / (at.length - 1)) ** 0.8; return [x - Math.sin(t) * w, y + Math.cos(t) * w]; });
    g.beginPath();
    [...side(1), ...side(-1).reverse()].forEach(([x, y], j) => (j ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
  };
  const net = (j) => { g.beginPath(); rays.forEach((ray, i) => { const next = rays[(i + 1) % rays.length]; if ((i * 5 + j * 3 + seed) % 4 === 0) return; g.moveTo(...ray.at[j]); g.lineTo(...next.at[j]); }); };
  for (const ray of rays) { g.globalAlpha = ray.over ? 0.32 : 0.6; g.strokeStyle = INK; g.lineWidth = 2.6; trace(ray, 1.7); g.stroke(); }
  for (const j of [1, 2]) { net(j); g.globalAlpha = 0.4; g.strokeStyle = '#fff'; g.lineWidth = 1.1; g.stroke(); }
  for (const ray of rays) { g.globalAlpha = ray.over ? 0.72 : 0.96; g.fillStyle = '#fff'; trace(ray, 1.7); g.fill(); }
  g.globalAlpha = 0.95;
  g.beginPath();
  for (let i = 0; i < 16; i++) { const r = i % 2 ? 3.6 : dice(7, 12); g.lineTo(Math.cos((i / 16) * Math.PI * 2) * r, Math.sin((i / 16) * Math.PI * 2) * r); }
  g.closePath();
  g.fill();
  return c;
}
/** The glass is as big as the board. */
export function fitGlass(play) {
  const { glass, node: { board } } = play;
  if (!glass) return;
  glass.style.width = board.style.width;
  glass.style.height = board.style.height;
}
/** One more crack in it. `hit`: right now, by his fist. */
function crack(play, hit = false) {
  if (!play.glass) {
    play.glass = document.createElement('div');
    play.glass.className = 'glass';
    play.node.board.after(play.glass);
    fitGlass(play);
  }
  play.cracks = (play.cracks || 0) + 1;
  const at = HITS[(play.cracks - 1) % HITS.length];
  const art = crackArt(at.map((p) => (p === 0.5 ? 0 : p ? -1 : 1)), play.cracks);
  art.style.left = `${at[0] * 100}%`;
  art.style.top = `${at[1] * 100}%`;
  if (hit) art.classList.add('new');
  play.glass.append(art);
}
/** A bar of his is broken, and his fist comes down on the glass. */
export function hits(play, n) {
  if ((play.cracks || 0) >= n) return;
  const { palm } = him(play);
  const { fx, node } = play;
  const q = pace(play);
  const [px, py] = HITS[(n - 1) % HITS.length];
  const box = node.board.getBoundingClientRect();
  const [x, y] = [box.left + box.width * px, box.top + box.height * py];
  const T = calm() ? 160 : 470;
  if (!calm()) {
    const s = handSize(play) * 1.1;
    const up = py === 0;
    const far = up ? -46 : 46;
    const arm = up ? { rx: innerWidth * 0.56 + (x - innerWidth / 2) * 0.3, ry: -clamp(innerHeight * 0.32, 200, 420) } : shoulder(x);
    come(play, palm, x, y, 200 * UNIT * s, { arm, s, pose: frames(q, [0, 31], [T - 60, 32]), pin: KNOCK })
      .to({ x: x - (px - 0.5) * 30, y: y + far }, (T - 110) / q, 'out').to({ x, y, sq: 0.1 }, 90 / q, 'in').to({ sq: 0 }, 110 / q, 'out');
    leave(palm, 340 / q);
  }
  play.must(T, () => {
    if ((play.cracks || 0) >= n) return;
    crack(play, true);
    fx.ring(x, y, 10, 96, { width: 9, color: '#fff' });
    fx.stars(x, y, 9, { power: 1.1, size: 12, colors: ['#fff', '#cfe4ff'] });
    fx.flash(0.2);
    play.punch(8);
    sound.crack();
    sound.shatter(2);
    buzz.go([40, 20, 20]);
  });
}
/** The last bar is broken, and all of it comes down in pieces. */
function shatter(play, fast) {
  const { fx, node: { board } } = play;
  play.glass?.remove();
  play.glass = null;
  play.cracks = 0;
  if (fast) return;
  sound.crack();
  sound.shatter(9);
  fx.flash(0.42);
  play.punch(10);
  if (calm()) return;
  const box = board.getBoundingClientRect();
  const wide = Math.min(innerWidth, box.width + 160); // all of a phone's screen
  const [x0, y0, w, h] = [box.left + (box.width - wide) / 2 - 12, -12, wide + 24, innerHeight + 24];
  const [nx, ny] = [6, 11];
  const dots = Array.from({ length: ny + 1 }, (_, j) => Array.from({ length: nx + 1 }, (_, i) => [x0 + (w * (i + (i % nx ? rnd(-0.34, 0.34) : 0))) / nx, y0 + (h * (j + (j % ny ? rnd(-0.34, 0.34) : 0))) / ny]));
  const [mx, my] = [box.left + box.width / 2, box.top + box.height / 2];
  const list = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const [a, b, c, d] = [dots[j][i], dots[j][i + 1], dots[j + 1][i], dots[j + 1][i + 1]];
    for (const three of (i + j) % 2 ? [[a, b, c], [b, d, c]] : [[a, b, d], [a, d, c]]) {
      const [x, y] = [0, 1].map((m) => (three[0][m] + three[1][m] + three[2][m]) / 3);
      list.push({ x, y, at: three.map((p) => [p[0] - x, p[1] - y]), vx: (x - mx) * rnd(0.5, 1.5) + rnd(-40, 40), vy: (y - my) * 0.5 - rnd(40, 230), turn: rnd(-4, 4), tip: rnd(2, 7), wait: Math.hypot(x - mx, y - my) / 2100, lit: rnd(0.1, 0.5) });
    }
  }
  play.fly({
    life: 1.7, front: true,
    draw(g, t) {
      g.lineJoin = 'round';
      for (const o of list) {
        const u = Math.max(0, t - 0.09 - o.wait);
        const y = o.y + o.vy * u + 900 * u * u;
        if (y > innerHeight + 90) continue;
        g.save();
        g.translate(o.x + o.vx * u, y); g.rotate(o.turn * u); g.scale(1, Math.cos(o.tip * u));
        g.beginPath(); o.at.forEach(([x, z], k) => (k ? g.lineTo(x, z) : g.moveTo(x, z))); g.closePath();
        g.globalAlpha = o.lit; g.fillStyle = '#e4efff'; g.fill();
        g.globalAlpha = 0.9; g.strokeStyle = '#fff'; g.lineWidth = 1.6; g.stroke();
        g.restore();
      }
    },
  });
}

/** With a White Glove his hand is on the player's side: it brings a block in color, and sets it down where it pops the most. */
export function helps(play, { k, cells, twin = [], c, crushed }) {
  const { hand } = him(play);
  const art = cellsArt(play, cells, cells.map(() => ({ c })));
  const still = calm();
  let at = null;
  shot(play, () => gone(hand), () => {});
  shot(play, still ? 120 : 480, (fast) => {
    if (fast) return;
    play.hop(k, 'My turn!', { colors: ['#fff', '#d5dcf5', '#9fb0ea'] });
    if (still) return;
    const q = pace(play);
    at = midOf(play, cells);
    const tall = art.ext({ size: play.css })[1] + 130 * UNIT * handSize(play);
    come(play, hand, ...at, tall, { pose: 6, pin: GRIP, lift: 1, size: play.css, carry: art }).to({ x: at[0], y: at[1] + play.css * 0.5 }, 460 / q, 'out');
    sound.creak();
  });
  shot(play, still ? 0 : 240, (fast) => {
    if (fast || !at) return;
    const q = pace(play);
    hand.to({ y: at[1] }, 140 / q, 'inout').to({ lift: 0, sq: 0.08, pose: 4 }, 95 / q, 'in');
  });
  shot(play, 170, (fast) => {
    if (crushed.length) play.crumble(crushed, fast);
    for (const i of [...cells, ...twin]) { play.view.board[i] = { c }; if (!fast) play.start('drop', i, 380); }
    play.from = { c: cells.reduce((s, i) => s + G.colOf(i) + 0.5, 0) / cells.length, r: cells.reduce((s, i) => s + G.rowOf(i) + 0.5, 0) / cells.length, color: c };
    if (fast) return;
    if (at) letsGo(play, hand, pace(play));
    thump(play, cells, 0.2);
  });
}
/** Squares are set down on the board: everything around them gives a little. */
function thump(play, cells, power) {
  const n = cells.length;
  play.waves.push({ x: cells.reduce((s, i) => s + G.colOf(i) + 0.5, 0) / n, y: cells.reduce((s, i) => s + G.rowOf(i) + 0.5, 0) / n, t0: performance.now(), power });
  for (const i of cells) { const [x, y] = play.spot(i); play.fx.stars(x, y + play.css * 0.3, 2, { power: 0.7, size: 12, colors: ['#eef1f8', '#c9d0e0', '#fff'], spread: play.css * 0.3, fall: 40 }); }
  sound.place(n);
  play.punch(2.5);
  buzz.go(14);
}

const BETTER = ['better.', 'there.', 'much better.'];
/** One of your blocks would go better somewhere else: he takes it there. If its new place is taken, he leaves it. */
function carries(play, list) {
  const { hand } = him(play);
  const { open } = list[0];
  const [from, to] = [list.map((m) => m.i), list.map((m) => m.to)];
  const still = calm();
  let [a, b, art, looks] = [null, null, null, []];
  shot(play, () => gone(hand), () => {});
  shot(play, still ? 0 : 500, (fast) => {
    if (fast || still) return;
    const q = pace(play);
    [a, b] = [midOf(play, from), midOf(play, to)];
    art = cellsArt(play, from, from.map((i) => play.view.board[i]));
    const tall = art.ext({ size: play.css })[1] + 130 * UNIT * handSize(play);
    come(play, hand, ...a, tall, { pose: frames(q, [0, 1], [280, 2], [420, 3]), pin: GRIP, size: play.css, aim: art }).to({ x: a[0], y: a[1] }, 490 / q, 'back');
    sound.creak();
  });
  if (!open) {
    // He tugs at it, but there is no place to put it.
    shot(play, 360, (fast) => {
      drop(play, list);
      if (fast) return;
      if (!a) { holds(play, to); return; }
      const q = pace(play);
      hand.set({ pose: frames(q, [0, 4], [240, 7]) }).to({ y: a[1] - 5, a: 0.05 }, 90 / q, 'out').to({ y: a[1], a: -0.04 }, 90 / q, 'inout').to({ a: 0 }, 80 / q, 'inout');
      for (const i of from) if (play.view.board[i]) play.start('shudder', i, 420);
      holds(play, to);
    });
    shot(play, 80, (fast) => { if (fast || !a) return; leave(hand, 420 / pace(play)); sound.back(); once(play, 'blocked', play.foe.talk.blocked); });
    return;
  }
  shot(play, 150, (fast) => {
    looks = from.map((i) => play.view.board[i]);
    for (const i of from) play.view.board[i] = null;
    drop(play, list);
    if (fast || !a) return;
    const q = pace(play);
    hand.set({ carry: art, pose: frames(q, [0, 4], [80, b[0] >= a[0] ? 5 : 6]) }).to({ sq: 0.1 }, 80 / q, 'out').to({ sq: 0, lift: 1 }, 65 / q, 'out');
    sound.pick();
    buzz.go(10);
  });
  shot(play, still ? 0 : 430, (fast) => {
    if (fast || !b) return;
    const q = pace(play);
    hand.to({ x: b[0], y: b[1] }, 330 / q, 'inout').to({ lift: 0, sq: 0.08, pose: 4 }, 95 / q, 'in');
  });
  shot(play, 170, (fast) => {
    to.forEach((i, k) => { play.view.board[i] = looks[k]; if (!fast) play.start('drop', i, 380); });
    if (fast) return;
    if (a) letsGo(play, hand, pace(play));
    thump(play, to, 0.16);
    const n = (play.moved = (play.moved || 0) + 1);
    if (!play.spoke.has(`better${play.view.bar}`)) { play.spoke.add(`better${play.view.bar}`); say(play, BETTER[(n - 1) % 3], 700); }
  });
}

/** He pinches one of your crowns off the shelf and presses it onto the board, as a square. With something on that square it stays yours. */
function takes(play, list) {
  const { hand } = him(play);
  const { i, id, open } = list[0];
  const art = crownArt(id);
  const still = calm();
  const node = () => play.crownNode(play.own(id));
  let a = null;
  shot(play, () => gone(hand), () => {});
  shot(play, still ? 0 : 520, (fast) => {
    if (fast || still || !node()) return;
    a = middle(node());
    come(play, hand, ...a, 40 + 170 * UNIT * handSize(play), { pose: 26, pin: PINCH, size: clamp(play.css * 0.9, 26, 46), aim: art }).to({ x: a[0], y: a[1] }, 500 / pace(play), 'out');
    sound.creak();
  });
  if (!open) {
    // He tugs at it, but there is no place to put it.
    shot(play, 380, (fast) => {
      drop(play, list);
      if (fast) return;
      holds(play, [i]);
      if (!a) return;
      const q = pace(play);
      hand.set({ pose: frames(q, [0, 25], [240, 26]) }).to({ y: a[1] + 5, a: 0.05 }, 90 / q, 'out').to({ y: a[1], a: -0.04 }, 90 / q, 'inout').to({ a: 0 }, 80 / q, 'inout');
      move(node(), [{ transform: 'none' }, { transform: 'translateY(5px) rotate(6deg)' }, { transform: 'translateY(-1px) rotate(-5deg)' }, { transform: 'none' }], { duration: 320 });
    });
    shot(play, 80, (fast) => { if (fast || !a) return; leave(hand, 420 / pace(play)); sound.back(); once(play, 'blocked', play.foe.talk.blocked); });
    return;
  }
  shot(play, still ? 0 : 200, (fast) => {
    play.view.away.add(id);
    play.paintShelf();
    if (fast) return;
    once(play, 'take', 'i’ll look after this one.');
    if (!a) return;
    const q = pace(play);
    hand.set({ carry: art, pose: frames(q, [0, 25], [130, 26]) }).to({ sq: 0.1 }, 80 / q, 'out').to({ sq: 0, lift: 1 }, 100 / q, 'out');
    sound.pick();
  });
  shot(play, still ? 0 : 480, (fast) => {
    if (fast || !a) return;
    const [x, y] = play.spot(i);
    hand.to({ x, y, size: play.css * 0.86 }, 400 / pace(play), 'inout').to({ lift: 0 }, 60 / pace(play), 'in');
  });
  shot(play, 220, (fast) => {
    drop(play, list);
    play.view.board[i] = { c: -1, k: 'crown', id };
    if (fast) return;
    play.start('drop', i, 380);
    if (a) {
      // Two fingers press it down, and the hand lets go.
      const [q, k] = [pace(play), handSize(play) * UNIT];
      const [x, y] = play.spot(i);
      hand.set({ carry: null, aim: null, pose: frames(q, [0, 27], [170, 8]) }).to({ x: x - (TIP[0] - PINCH[0]) * k, y: y - (TIP[1] - PINCH[1]) * k - 10, sq: 0.12 }, 70 / q, 'out').to({ sq: 0 }, 160 / q, 'out');
      leave(hand, 420 / q);
    }
    thump(play, [i], 0.2);
    sound.land();
  });
}

// ================================================================ what he does to the board

const settle = (play, k) => { const v = play.view; if (v.moves) v.moves = v.moves.filter((m) => m.k !== k); };
/** The print is a little bigger than the squares it hides, and each one leans its own way. */
const PRINT = 1.06;
const turnOf = (r, c) => ((((r * 8 + c) * 37) % 29) - 14) / 60;
const WIDE = 4; // squares

/** His handprint on the glass, `alpha` of it: there already, or about to be. */
export function drawPrint(play, g, r, c, alpha) {
  const { cell, pad } = play;
  paintPrint(g, pad + (c + WIDE / 2) * cell, pad + (r + WIDE / 2) * cell, WIDE * cell * PRINT, turnOf(r, c), alpha, r * 8 + c + 1, 1);
}
/** The print that is on the glass now: it fades in under his hand, and fades out by itself. */
export function drawFog(play, g, now, ghost) {
  const { fog } = play.view;
  if (!fog) return;
  const alpha = (fog.t0 ? clamp((now - fog.t0) / 260, 0, 1) : 1) * (fog.gone ? 1 - clamp((now - fog.gone) / 800, 0, 1) : 1);
  if (fog.gone && alpha <= 0) { play.view.fog = null; return; }
  drawPrint(play, g, fog.r, fog.c, alpha);
  if (!ghost) return;
  // The block in hand shows through it: only what lies under the print is hard to see.
  const { cell: s, pad } = play;
  const art = square({ c: play.drag.piece.c }, s);
  for (const i of ghost.cells) {
    const [r, c] = [G.rowOf(i), G.colOf(i)];
    if (r < fog.r || c < fog.c || r >= fog.r + WIDE || c >= fog.c + WIDE) continue;
    const [x, y] = [pad + c * s, pad + r * s];
    g.globalAlpha = 0.72; g.drawImage(art, x, y, s, s);
    g.globalAlpha = 0.9; g.strokeStyle = '#fff'; g.lineWidth = Math.max(1.5, s * 0.05);
    g.beginPath(); g.roundRect(x + s * 0.05, y + s * 0.05, s * 0.9, s * 0.9, s * 0.18); g.stroke();
  }
  g.globalAlpha = 1;
}
/** Does something of his still move on the board or on the tray? */
export const live = (play, now) => now < (play.until || 0) || now < (play.turn || 0) || (!!play.eye && (toCome(play) < 2 || now < play.eye.t0 + 200)) || play.fists?.length > 0 || !!play.tugged || (!!play.view.fog && (now < play.view.fog.t0 + 300 || play.view.fog.gone > 0)) || play.view.tray.some((p, k) => p?.held && now < (play.view.born[k] || 0) + 800);

/** What the player is told about each of his moves, the first time it comes. */
export const HINTS = {

  lift: 'He moves that block of yours. Pop it, or fill its new place!',
  print: 'His hand leaves a print there. It hides those squares for 2 trays.',
  slam: 'The shaking lines fly apart after this tray. Pop them first!',
  held: 'He holds a block of yours. Place another one, and he lets go.',
  held2: 'He holds two of your blocks. Place the other one, and he lets one go.',
  rew: 'He records this tray, and takes it back. Pop a line to stop him!',
  take: 'He puts your crown on the board, there. Cover that square to stop him!',
  bin: 'He throws your <b>Swap</b> away after this tray. Use a swap to stop him!',
  p2: 'Player 2’s dark block lands there. Its squares take 10% off a pop. Cover one!',
  trade: 'He trades the shaking block for a worse one. Place it first!',
};
/** The line beside him, for what only he does: what comes, and what stops it. */
export const WARN = {
  rew: 'He rewinds this tray: pop a line!',
  bin: 'He wants your Swap: use one now!',
  trade: 'He wants that block: use it first!',
  slam: 'A slam! Pop the shaking lines!',
};
/** What he was up to is off: the tape has stopped, he lets go of the Swap button, or there is nothing left to shake. */
export function foiled(play, k) {
  const swap = k === 'bin';
  const node = swap ? play.node.bin : play.node.face;
  const [x, y] = middle(node);
  play.fx.ring(x, y, 14, 62, { color: '#7dffa0', width: 9 });
  play.fx.label(clamp(x, 84, innerWidth - 84), swap ? y - 34 : y + node.offsetHeight * 0.62, { bin: 'Swap saved!', slam: 'Slam stopped!' }[k] || 'Tape stopped!', { size: 22, colors: ['#fff', '#7dffa0'], life: 1, rise: 12, tilt: -0.05 });
  sound.cover();
}

const SIDE = { left: [-1, 0], right: [1, 0], top: [0, -1], bottom: [0, 1] };
const THANKS = ['mine.', 'thanks.', 'too easy.', 'mine again.'];
/** A line with a block of his in it has popped for the player. */
export function robbed(play) {
  play.later(380, () => {
    bumpTv(play);
    staticBurst(play, 200);
    sound.fuzz();
    const left = play.seq.steps.reduce((t, [ms]) => t + (ms > 0 ? ms : 0), 0);
    if (left < 900) play.later(left, () => once(play, 'robbed', 'hey. that was mine.')); // with more to see, another time
  });
}

/** What the screen shows for each of these events. play.js looks here when nobody else has a show for one. */
export const ON = {
  /** His turn: the big block jumps off his screen, and his hand catches it and puts it down. A line that he finishes with it goes home with him, into his bar. */
  plays(play, { cells, gone: took, his }) {
    const { hand } = him(play);
    const still = calm();
    const next = (fast) => { play.eye = null; play.view.his = his; showHis(play, !fast); play.paintLine(); };
    if (!cells.length) { // it goes nowhere: he takes another one
      shot(play, 460, (fast) => { next(fast); if (fast) return; turn(play, 420 / pace(play)); sound.back(); say(play, 'pass.', 500); });
      return;
    }
    let [at, art] = [null, null];
    shot(play, () => gone(hand), () => {});
    shot(play, still ? 260 : 370, (fast) => {
      next(fast);
      if (fast) return;
      const q = pace(play);
      turn(play, (took.length ? 1500 : 900) / q);
      once(play, 'turn', 'my turn.');
      sound.throw();
      if (still) return;
      const { css: s } = play;
      at = midOf(play, cells);
      art = cellsArt(play, cells, cells.map(() => MINE));
      const [x0, y0] = middle(play.node.face);
      const [x1, y1] = [at[0], at[1] + s * 0.5];
      play.fly({
        life: 0.35 / q, front: true,
        draw(g, t, p) {
          const e = p * p * (3 - 2 * p);
          g.translate(x0 + (x1 - x0) * e, y0 + (y1 - y0) * e - Math.sin(Math.PI * p) * 54);
          g.rotate(-Math.PI * 2 * (1 - e));
          art(g, { size: s * (0.42 + 0.58 * e), lift: 1 });
        },
      });
      const tall = art.ext({ size: s })[1] + 130 * UNIT * handSize(play);
      come(play, hand, ...at, tall, { pose: frames(q, [0, 1], [230, 2], [320, 3]), pin: GRIP, size: s }).to({ x: x1, y: y1 }, 340 / q, 'out');
    });
    shot(play, still ? 0 : 210, (fast) => {
      if (fast || !at) return;
      const q = pace(play);
      sound.pick();
      hand.set({ carry: art, lift: 1, pose: 6 }).to({ y: at[1] }, 115 / q, 'inout').to({ lift: 0, sq: 0.08, pose: 4 }, 90 / q, 'in');
    });
    shot(play, took.length ? 300 : 170, (fast) => {
      for (const i of cells) { play.view.board[i] = { ...MINE }; if (!fast) play.start('drop', i, 380); }
      if (fast) return;
      if (at) letsGo(play, hand, pace(play));
      thump(play, cells, 0.24);
      const line = !took.length && almost(play, cells);
      if (line) once(play, 'almost', `one more, and that ${line} is mine.`);
    });
    if (!took.length) return;
    shot(play, 330 + 24 * took.length, (fast) => {
      if (!fast) {
        takesHome(play, took);
        const k = play.taken = (play.taken || 0) + 1;
        say(play, THANKS[(k - 1) % THANKS.length], 900);

      }
      for (const i of took) play.view.board[i] = null;
    });
  },
  /** His hand comes down flat on the glass, and leaves a print. */
  fog(play, { r, c }) {
    const { hand, palm } = him(play);
    const still = calm();
    const hit = still ? 0 : 420;
    shot(play, () => Math.max(gone(palm), gone(hand) - 160), () => {});
    shot(play, still ? 320 : 760, (fast) => {
      settle(play, 'print');
      const now = performance.now();
      const q = pace(play);
      play.view.fog = { r, c, n: G.FOG, t0: fast ? 0 : now + hit / q, gone: 0 };
      if (fast) return;
      if (still) { sound.slap(); return; }
      const [x, y] = midOf(play, [G.at(r, c), G.at(r + WIDE - 1, c + WIDE - 1)]);
      const s = printScale(WIDE * play.css * PRINT);
      const arm = shoulder(x);
      const turn = turnOf(r, c) - (Math.atan2(arm.ry - y, arm.rx - x) - Math.PI / 2);
      come(play, palm, x, y, 220 * UNIT * s * 1.3, { arm, s: s * 1.25, pose: frames(q, [0, 9], [220, 10], [330, 11], [420, 12], [470, 13], [690, 14], [830, 15]), pin: PALM, a: turn })
        .to({ x, y: y + play.css * 0.6, s: s * 1.22, a: turn - 0.05 }, 220 / q, 'out')
        .to({ y: y + play.css * 0.9, s: s * 1.32, a: turn - 0.12 }, 115 / q, 'inout')
        .to({ y, s: s * 1.03, a: turn }, 85 / q, 'in')
        .to({ s, sq: 0.06 }, 50 / q, 'out')
        .to({ sq: 0 }, 210 / q, 'out')
        .to({ s: s * 1.08, y: y + play.css * 0.35 }, 140 / q, 'inout');
      leave(palm, 330 / q, { s: s * 1.2 });
      play.later(hit / q, () => { sound.slap(); play.punch(5); buzz.go(30); });
    });
  },
  /** It fades by itself. */
  unfog(play) {
    shot(play, 0, (fast) => {
      const { fog } = play.view;
      if (!fog) return;
      if (fast) play.view.fog = null; else fog.gone = performance.now();
    });
  },

  /** His fist hits one side of the cabinet, and the lines that shook fly apart. */
  slam(play, { side, way, ns, falls }) {
    const { hand, palm } = him(play);
    const [ox, oy] = SIDE[side];
    const still = calm();
    let at = null;
    shot(play, () => Math.max(gone(palm), gone(hand) - 160), () => {});
    shot(play, still ? 0 : 470, (fast) => {
      if (fast || still) return;
      const q = pace(play);
      const s = handSize(play) * 1.12;
      const box = play.node.board.getBoundingClientRect();
      at = [box.left + box.width * (0.5 + ox * 0.5) - ox * 8, box.top + box.height * (0.5 + oy * 0.5) - oy * 8];
      if (ns.length) { const k = way === 'row' ? 1 : 0; at[k] = midOf(play, G.shaken({ way, ns }).flat())[k]; } // right beside those lines
      // Against the top the fist comes down from above: he never reaches up over the whole board.
      const arm = side === 'top' ? { rx: innerWidth * 0.56 + (at[0] - innerWidth / 2) * 0.3, ry: -clamp(innerHeight * 0.32, 200, 420) } : shoulder(at[0]);
      come(play, palm, ...at, 200 * UNIT * s, { arm, s, pose: 31, pin: KNOCK }).to({ x: at[0] + ox * 44, y: at[1] + oy * 44 - (side === 'top' ? 0 : 26) }, 440 / q, 'out');
      sound.creak();
    });
    shot(play, 520, (fast) => {
      const { view: v, fx } = play;
      const old = v.board.slice();
      settle(play, 'slam');
      for (const [from] of falls) v.board[from] = null;
      for (const [from, to] of falls) v.board[to] = old[from];
      if (fast) return;
      const q = pace(play);
      play.anims.clear();
      if (!at) { for (const [, to] of falls) play.start('jelly', to, 380); sound.stomp(); return; }
      for (const [from, to] of falls) {
        const [dx, dy] = [G.colOf(from) - G.colOf(to), G.rowOf(from) - G.rowOf(to)];
        play.start('step', to, 300 + 36 * Math.abs(dx + dy), { dx, dy, high: 0.55 + 0.08 * Math.abs(dx + dy), wait: 60 + (to % 5) * 16 });
      }
      const [x, y] = at;
      palm.set({ pose: 32 }).to({ x, y }, 65 / q, 'in').to({ sq: 0.14 }, 55 / q, 'out').to({ sq: 0 }, 150 / q, 'out').to({ pose: 31 }, 90 / q);
      leave(palm, 380 / q);
      play.later(65 / q, () => {
        move(play.node.wrap, [{ transform: 'none' }, { transform: `translate(${-ox * 17}px, ${-oy * 17}px)`, offset: 0.25 }, { transform: `translate(${ox * 5}px, ${oy * 5}px)`, offset: 0.6 }, { transform: 'none' }], { duration: 400, easing: 'ease-out' });
        fx.ring(x, y, 14, play.css * 3, { width: 14, color: '#fff', life: 0.45 });
        fx.stars(x, y, 10, { power: 1.5, size: 17, colors: ['#eef1f8', '#c9d0e0', '#fff'] });
        fx.label(clamp(x - ox * 60, 70, innerWidth - 70), y - oy * 60, 'Slam!', { size: 34, colors: ['#fff', '#c9d6ff'], life: 0.8, rise: 18, tilt: -0.1 });
        sound.stomp();
        sound.thud();
        buzz.go([40, 20, 30]);
      });
      play.later(330, () => { sound.land(); play.punch(4); });
    });
  },

  /** The last bar is empty, and that was too fast for him: he shakes the cabinet until half of it is back. */
  shake(play, { left, stones }) {
    const { hand } = him(play);
    let at = null;
    const full = (part, slow) => { play.view.left = Math.round(left * part); play.paintBars(); if (slow) sound.rattle(2 + part * 4); };
    shot(play, () => gone(hand), () => {});
    shot(play, 620, (fast) => {
      const { view: v } = play;
      v.marks = v.moves = null;
      play.paintLine();
      if (fast) return;
      const q = pace(play);
      const s = handSize(play) * 1.15;
      const box = play.node.board.getBoundingClientRect();
      at = [box.left + box.width * 0.66, box.bottom - 10];
      say(play, 'that was too fast.', 900);
      if (calm()) return;
      come(play, hand, ...at, 200 * UNIT * s, { s, pose: frames(q, [0, 21], [430, 22]), pin: GRAB }).to({ x: at[0], y: at[1] }, 580 / q, 'out');
      sound.creak();
    });
    shot(play, 1080, (fast) => {
      play.crumble(stones, fast);
      if (fast) { full(1); return; }
      const q = pace(play);
      if (calm()) { play.must(500, () => full(1, true)); return; }
      const [x, y] = at;
      hand.set({ pose: 23 });
      for (let k = 0; k < 6; k++) hand.to({ x: x + (k % 2 ? 9 : -9), y: y + (k % 2 ? 6 : -8) }, 80 / q, 'inout').to({ x, y }, 80 / q, 'inout');
      move(play.root, Array.from({ length: 13 }, (_, k) => ({ transform: k === 0 || k === 12 ? 'none' : `translate(${k % 2 ? 7 : -7}px, ${k % 3 ? 4 : -5}px) rotate(${k % 2 ? 0.7 : -0.7}deg)` })), { duration: 960 / q, easing: 'linear' });
      const [bx, by] = middle(play.node.bars.lastElementChild || play.node.bars);
      [0.34, 0.67, 1].forEach((part, k) => {
        play.fx.orb(x, y - 40, bx, by, { color: '#ff8a9e', size: 24, life: 0.3, wait: (60 + k * 290) / q });
        play.must((360 + k * 290) / q, () => { full(part, true); play.fx.ring(bx, by, 8, 60, { color: '#ff9aa8', width: 8 }); buzz.go(24); });
      });
    });
    shot(play, 200, (fast) => {
      full(1);
      if (fast) return;
      say(play, 'that’s better.', 1100);
      if (calm()) return;
      const q = pace(play);
      hand.set({ pose: frames(q, [0, 22], [110, 21]) });
      leave(hand, 420 / q);
    });
  },

  /** The remote: his thumb on REW, and the blocks of the last tray leave the board. The next tray is the same blocks. */
  rew(play, { cells }) {
    const { hand } = him(play);
    const still = calm();
    let at = null;
    shot(play, () => gone(hand), () => {});
    shot(play, still ? 0 : 560, (fast) => {
      if (fast || still) return;
      const box = play.node.board.getBoundingClientRect();
      at = [box.right - play.css * 1.3, box.bottom + play.css * 0.2];
      come(play, hand, ...at, 70 + 130 * UNIT * handSize(play), { pose: 5, pin: GRIP, a: -0.08, lift: 1, size: clamp(play.css * 0.95, 26, 46), carry: remoteArt(), press: false }).to({ x: at[0], y: at[1] }, 520 / pace(play), 'back');
      sound.creak();
    });
    shot(play, still ? 520 : 1080, (fast) => {
      const { board } = play.view;
      const had = cells.map((i) => board[i]);
      settle(play, 'rew');
      for (const i of cells) board[i] = null;
      play.paintLine();
      if (fast) return;
      const q = pace(play);
      if (at) hand.set({ press: true }).to({ sq: 0.12 }, 80 / q, 'out').to({ sq: 0 }, 160 / q, 'out').to({ press: false }, 700 / q);
      sound.beep(1);
      vcr(play, '<< REW', 1000 / q);
      const n = cells.length;
      cells.forEach((i, k) => { if (had[k]) play.start('rewind', i, 460, { wait: 90 + ((n - 1 - k) * 480) / n, cell: had[k] }); }); // the last ones first
      sound.reel();
      buzz.go([10, 30, 10, 30, 10]);
      once(play, 'rew', 'i hope you remember where you put them.');
    });
    shot(play, 60, (fast) => { if (fast) return; vcr(play, '> PLAY', 800 / pace(play), false); if (at) leave(hand, 440 / pace(play)); });
  },

  /** A crown of yours is back on the shelf: its line has popped, or the fight is over. */
  home(play, { k, id, i }) {
    shot(play, 300, (fast) => {
      const { view: v, fx } = play;
      v.away.delete(id);
      const there = i >= 0 && play.map.on[i];
      if (there && v.board[i]?.k === 'crown' && v.board[i].id === id) v.board[i] = null;
      play.paintShelf();
      const node = play.crownNode(k);
      if (fast || !node || play.node.shelf.hidden) return;
      const [tx, ty] = middle(node);
      const [x, y] = there ? play.spot(i) : play.center();
      move(node, [{ transform: 'scale(0)' }, { transform: 'none' }], { duration: 300, delay: 430, fill: 'backwards', easing: 'cubic-bezier(.3, 1.6, .5, 1)' });
      fx.orb(x, y, tx, ty, { art: picture(`tiles/${id}`), size: 34, life: 0.46, done: () => { fx.stars(tx, ty, 8, { power: 1 }); sound.coin(); } });
      sound.fly();
    });
  },

  /** He takes hold of the Swap button, pulls it off and throws it over his shoulder: no swaps for this tray. */
  bin(play) {
    const { hand } = him(play);
    const { bin } = play.node;
    const still = calm();
    let at = null;
    shot(play, () => gone(hand), () => {});
    shot(play, still ? 0 : 520, (fast) => {
      if (fast || still) return;
      const q = pace(play);
      at = middle(bin);
      come(play, hand, ...at, 160 * UNIT * handSize(play), { pose: frames(q, [0, 21], [360, 22]), pin: GRAB }).to({ x: at[0], y: at[1] + 6 }, 480 / q, 'out');
      sound.creak();
    });
    shot(play, still ? 0 : 150, (fast) => { if (fast || !at) return; const q = pace(play); hand.set({ pose: 23 }).to({ sq: 0.1 }, 70 / q, 'out').to({ sq: 0 }, 70 / q, 'out'); sound.pick(); });
    shot(play, still ? 200 : 460, (fast) => {
      settle(play, 'bin');
      play.view.binned = true;
      play.paintBin();
      play.paintLine();
      if (fast) return;
      once(play, 'bin', 'no swaps this time.');
      sound.swat();
      buzz.go(20);
      if (!at) return;
      const q = pace(play);
      hand.set({ pose: 24 }).to({ x: at[0] + 26, y: at[1] + 36, a: 0.3 }, 130 / q, 'in');
      leave(hand, 360 / q, { a: 0.5 });
      // It is hidden already (.gone): only while it flies can it still be seen.
      const on = { visibility: 'visible' };
      play.thrown = move(bin, [{ ...on, transform: 'none' }, { ...on, transform: 'translate(10px, 26px) rotate(12deg)', offset: 0.18 }, { ...on, transform: 'translate(60px, -230px) rotate(200deg)', offset: 0.58 }, { ...on, transform: 'translate(110px, 260px) rotate(430deg)' }], { duration: 760 / q, easing: 'linear' });
    });
  },
  /** The next tray: the button drops back in from above. */
  unbin(play) {
    shot(play, 0, (fast) => {
      play.thrown?.cancel();
      play.view.binned = false;
      play.paintBin();
      if (fast) return;
      move(play.node.bin, [{ transform: 'translateY(-220px) rotate(-20deg)', opacity: 0 }, { opacity: 1, offset: 0.2 }, { transform: 'translateY(0) scale(1.1, .85)', offset: 0.72 }, { transform: 'none' }], { duration: 480, easing: 'ease-in' });
      play.later(340, () => sound.land());
    });
  },

  /** He didn't like that one: he takes a block of the tray away, and comes back with another. */
  change(play, { slot, piece }) {
    const { hand } = him(play);
    const still = calm();
    let [a, was] = [null, null];
    const size = (p) => play.traySize(p) / play.dpr;
    shot(play, () => gone(hand), () => {});
    shot(play, still ? 0 : 430, (fast) => {
      const old = play.view.tray[slot];
      if (fast || still || !old) return;
      const q = pace(play);
      a = play.slotCenter(slot);
      was = pieceArt(play, old);
      come(play, hand, ...a, 3 * size(old) + 130 * UNIT * handSize(play), { pose: frames(q, [0, 1], [260, 2], [370, 3]), pin: GRIP, size: size(old), aim: was }).to({ x: a[0], y: a[1] }, 420 / q, 'back');
      sound.creak();
    });
    shot(play, still ? 0 : 130, (fast) => {
      settle(play, 'trade');
      play.view.tray[slot] = null;
      if (fast) return;
      once(play, 'change', 'i didn’t like that one.');
      if (!a) return;
      const q = pace(play);
      hand.set({ carry: was, pose: frames(q, [0, 4], [80, 5]) }).to({ sq: 0.1 }, 70 / q, 'out').to({ sq: 0, lift: 1 }, 60 / q, 'out');
      sound.pick();
    });
    shot(play, still ? 0 : 340, (fast) => { if (!fast && a) hand.to({ ...hand.away }, 320 / pace(play), 'in'); });
    shot(play, still ? 0 : 400, (fast) => { if (!fast && a) hand.set({ carry: pieceArt(play, piece), pose: 5, lift: 1, aim: null, size: size(piece) }).to({ x: a[0], y: a[1] }, 370 / pace(play), 'out'); });
    shot(play, still ? 200 : 140, (fast) => {
      play.view.tray[slot] = piece;
      play.view.born[slot] = fast || a ? 0 : performance.now();
      play.paintLine();
      if (fast) return;
      if (a) letsGo(play, hand, pace(play));
      sound.place(3);
    });
  },

  /** The board lies back, and its squares stand up. And flat again. */
  deep(play, { on }) {
    shot(play, on ? 760 : 320, (fast) => {
      play.setThreed(on, fast);
      if (fast) return;
      play.fx.flash(0.3, on ? '#fff' : '#c8cde0');
      if (!on) { sound.fuzz(); return; }
      if (!play.map.proto) once(play, 'deep', 'the game needs an update.'); // there the bar's own shout says it
      sound.crane();
      buzz.go([20, 30, 40]);
    });
  },

  /** He borrows a champion's moves, and its board: the channel changes. Or he is done with them. */
  remap(play, { on, who }) {
    const lent = who === HE ? '' : who;
    if (lent) shot(play, 900, (fast) => { if (!fast) say(play, `borrowing ${G.FIGHTS[lent].name.toLowerCase()}’s moves.`, 1500); });
    shot(play, lent ? 760 : 480, (fast) => {
      Object.assign(play.view, { who: lent, fog: null, marks: null, moves: null, frozen: { rows: [], cols: [] } });
      play.remap(G.MAP[on]);
      dress(play);
      play.paintLine();
      setting(play);
      if (fast) return;
      play.fx.flash(0.45, '#c8cde0');
      staticBurst(play, 520);
      sound.fuzz();
      buzz.go([20, 20, 20]);
      const img = lent && picture(`bosses/${lent}`);
      if (img) play.fx.pic(...play.center(), img, { height: Math.min(150, play.css * 3.6), life: 1.15, tilt: -0.1 });
    });
  },

  /** The last bar is empty, and it looks like a win. "time for round 2.": the last two bars are full again. */
  round2(play, { bar, left, stones }) {
    shot(play, 2300, (fast) => {
      const { fx } = play;
      Object.assign(play.view, { marks: null, moves: null, bar: play.foe.phases.length, left: 0 });
      play.paintBars();
      play.paintLine();
      music.sink(); // as if it were over
      if (fast) return;
      const q = pace(play);
      play.scene = performance.now() + 4800 / q;
      play.lamps = null;
      dim(false);
      play.party = performance.now() + 1800;
      fx.boom(...play.center(), 'You did it!', { color: '#ffb31a', lite: '#fff6a8', size: Math.min(54, innerWidth / 8.8), life: 1.2 });
      fx.confetti(90);
      fx.flash(0.35);
      play.punch(8);
      sound.goal();
      buzz.go([30, 40, 30]);
      play.must(1000 / q, () => play.app.fake('win')); // `must`, not `later`: a skip has to call it off
    });
    shot(play, 1350, (fast) => { if (fast) closeFake(); else pullFake(play, 'time for round 2.', 650); });
    shot(play, 900, (fast) => {
      closeFake();
      Object.assign(play.view, { bar, left });
      play.lamps = { mode: 'grey' };
      dim(true);
      play.crumble(stones, fast);
      play.paintHud();
      sing(play); // from the top
      if (fast) return;
      say(play, 'time for round 2.', 1500);
      sound.reel();
      play.punch(4);
    });
  },
  /** Too soon for his liking: it only looks like the end. */
  fakeover(play, { hearts, stones }) {
    shot(play, 1700, (fast) => {
      music.sink();
      if (fast) return;
      play.scene = performance.now() + 3400 / pace(play);
      play.app.fake('over');
      sound.lose();
    });
    shot(play, 1350, (fast) => { if (fast) closeFake(); else pullFake(play, 'not yet.', 650); });
    shot(play, 700, (fast) => {
      closeFake();
      play.view.hearts = hearts;
      play.paintHearts();
      play.crumble(stones, fast);
      play.root.classList.remove('danger');
      setting(play);
      if (!fast) say(play, 'i decide when we stop playing.', 1800);
    });
  },

  /** So close, and he has had enough: he opens the pause menu, takes "Save and" off "Save and quit", and presses what is left. */
  quit(play, { left }) {
    const { hand, palm, glass } = him(play);
    const s = handSize(play);
    const k = s * UNIT;
    const quick = calm() ? 0 : 1;
    const [dx, dy] = [(TIP[0] - PINCH[0]) * k, (TIP[1] - PINCH[1]) * k]; // from the pin to the finger that presses
    const button = () => $('#sheet [data-do="quit"]');
    let at = null;
    shot(play, 0, (fast) => {
      Object.assign(play.view, { left, marks: null, moves: null });
      play.paintBars();
      play.paintLine();
      play.scene = performance.now() + 60000;
      if (!fast) handsOff(true);
    });
    shot(play, 2800, (fast) => {
      music.cut();
      if (fast) return;
      const q = pace(play);
      const box = play.node.board.getBoundingClientRect();
      // A finger wagging "no", the bulbs going out, the board knocked about.
      const [x, y] = [box.right - play.css * 1.4, box.top + box.height * 0.62];
      if (quick) {
        come(play, palm, x, y, 220 * k, { pose: frames(q, ...Array.from({ length: 13 }, (_, n) => [n * 190, n % 2 ? 36 : 35])) }).to({ x, y }, 380 / q, 'back').to({ x: x + 4 }, 2000 / q);
        leave(palm, 320 / q);
      }
      onBoard(play, glass).type('no.', (90 * quick) / q).wait(380 / q).erase(20 / q).type('no no no.', (60 * quick) / q).wait(420 / q).erase(20 / q).type('this isn’t fair.', (70 * quick) / q).wait(700 / q);
      play.lamps = { mode: 'out', t0: performance.now(), per: 30 / q };
      play.until = performance.now() + 2800 / q;
      play.later(900 / q, () => { play.punch(6); sound.stomp(); });
      play.later(1700 / q, () => { play.lamps = { mode: 'grey' }; play.punch(8); sound.stomp(); buzz.go([30, 30, 30]); play.wake(); });
    });
    const idea = ['i’ve got an idea.', 'how about i make it so you can never win.'];
    shot(play, sayTime(idea, 80 * quick, 1000) + 860, (fast) => {
      if (fast) { glass.stop(); return; }
      const q = pace(play);
      glass.erase(20 / q).type(idea[0], (80 * quick) / q).wait(1000 / q).erase(34 / q).type(idea[1], (80 * quick) / q).wait(1000 / q).fade(380 / q);
    });
    shot(play, () => glass.busy, () => {});
    shot(play, 900, (fast) => { if (fast) return; sound.tap(); play.app.menu(); });
    shot(play, 900, (fast) => {
      if (fast || !button()) return;
      at = middle(button());
      if (quick) come(play, hand, at[0] - dx + 40, at[1] - dy + 30, 200 * k, { pose: 27, pin: PINCH }).to({ x: at[0] - dx + 40, y: at[1] - dy + 30 }, 760 / pace(play), 'out');
      sound.creak();
    });
    // Backspace, a letter at a time: "Save and quit" becomes "quit".
    const words = 'Save and quit';
    const cut = words.length - 'quit'.length;
    shot(play, 380 + cut * 110 * quick, (fast) => {
      const span = button()?.querySelector('span');
      if (!span) return;
      if (fast) { span.textContent = 'quit'; return; }
      const q = pace(play);
      span.classList.add('typing');
      for (let n = 1; n <= cut; n++) play.must((220 + n * 110 * quick) / q, () => { if (!span.isConnected) return; span.textContent = words.slice(n); sound.beep(-1); if (n === cut) span.classList.remove('typing'); });
    });
    shot(play, 700, (fast) => {
      if (fast || !at) return;
      const q = pace(play);
      if (quick) hand.to({ x: at[0] - dx, y: at[1] - dy }, 200 / q, 'in').to({ sq: 0.12 }, 70 / q, 'out').to({ sq: 0 }, 160 / q, 'out');
      play.must(230 / q, () => { button()?.classList.add('pressed'); sound.tap(); buzz.go(30); });
    });
    shot(play, 380, (fast) => { if (!fast && at && quick) leave(hand, 360 / pace(play)); });
    shot(play, 0, () => handsOff(false)); // the board screen sees that the run is gone, and main.js takes it from there
  },
};

// ---------------------------------------------------------------- his fists on the tray

/** How far up a block is lifted that he holds, in canvas pixels. When he lets go it sinks back. */
export function raise(play, now, k, height) {
  const up = height * 0.1;
  if (play.view.tray[k]?.held) return up * out(clamp((now - (play.view.born[k] || 0) - 200) / 240, 0, 1));
  const f = play.fists?.find((x) => x.slot === k);
  return f ? up * (1 - clamp((now - f.t0) / 260, 0, 1)) ** 2 : 0;
}
/** Somebody pulls at a block he holds. */
export function tug(play, slot) { play.tugged = { slot, t0: performance.now() }; play.wake(); }

/** A fist under each block he holds, and the ones that are letting go. */
export function drawFists(play, g, now, slot, height) {
  const { view: v } = play;
  const tall = Math.min(height * 0.56, slot * 1.05);
  const k = tall / 339;
  const fist = (n, i, top, dx = 0) => { g.globalAlpha = 1; paintPose(g, n, slot * (i + 0.5) + dx, top + tall, k, 0, i % 2 === 0); };
  const topOf = (p) => { const size = play.traySize(p); return Math.max(height * 0.47, height * 0.4 + (SHAPES[p.s].h * size) / 2 - size * 0.34); };
  const { tugged } = play;
  v.tray.forEach((p, i) => {
    if (!p?.held) return;
    const t = now - (v.born[i] || 0) - 130;
    if (t <= 0) return;
    const up = out(clamp(t / 260, 0, 1));
    const pull = tugged?.slot === i ? Math.sin((now - tugged.t0) / 17) * 5 * play.dpr * Math.max(0, 1 - (now - tugged.t0) / 320) : 0;
    fist(4, i, height + (topOf(p) - height) * up + Math.sin(now / 420 + i) * height * 0.008, pull);
  });
  if (tugged && now > tugged.t0 + 340) play.tugged = null;
  play.fists = (play.fists || []).filter((f) => now < f.t0 + 380);
  for (const f of play.fists) {
    const p = (now - f.t0) / 380;
    fist(p < 0.3 ? 7 : 8, f.slot, topOf(f.piece) + height * 0.75 * clamp((p - 0.2) / 0.8, 0, 1) ** 2);
  }
}
/** He lets go of a block. */
export function letGo(play, slot, piece) {
  (play.fists ||= []).push({ slot, piece, t0: performance.now() });
  play.wake();
}

// ================================================================ glitches, and screens that aren't true

/** An old video recorder's letters in the corner of the board, and with `roll` its picture rolling with noise. */
function vcr(play, text, ms, roll = true) {
  const box = play.node.board.getBoundingClientRect();
  const px = clamp(play.css * 0.1, 2, 4);
  const { dpr } = play.fx;
  play.fly({
    life: ms / 1000, front: true,
    draw(g, t) {
      if (Math.floor(t * 4) % 2 === 0 || !roll) pixelText(g, text, box.left + 18 + (textWidth(text) * px) / 2, box.top + 20 + px * 4, px, { dpr });
      if (!roll || calm()) return;
      g.fillStyle = '#fff';
      for (let k = 0; k < 3; k++) {
        const y = box.bottom - ((t * 260 + (k * box.height) / 3) % box.height);
        g.globalAlpha = 0.2; g.fillRect(box.left, y, box.width, 2 + k);
        g.globalAlpha = 0.07; g.fillRect(box.left, y + 5, box.width, 12);
        g.globalAlpha = 0.5;
        for (let n = 0; n < 12; n++) g.fillRect(box.left + Math.random() * box.width, y + Math.random() * 14 - 4, rnd(2, 9), 1.5);
      }
    },
  });
}

/** White noise over the board for a moment, like a channel changing. */
function staticBurst(play, ms) {
  if (calm()) return;
  const box = play.node.board.getBoundingClientRect();
  play.fly({
    life: ms / 1000, front: true,
    draw(g, t, p) {
      g.globalAlpha = 0.55 * (1 - p);
      for (let n = 0; n < 160; n++) {
        g.fillStyle = Math.random() < 0.5 ? '#fff' : '#20243a';
        g.fillRect(box.left + Math.random() * box.width, box.top + Math.random() * box.height, rnd(3, 16), rnd(1.5, 4));
      }
    },
  });
}

/** A screen of his that isn't true (screens.js, fake) gives itself away: its words churn into his, it goes grey, and he pulls it down. */
function pullFake(play, words, ms) {
  const cover = $('#cover');
  if (!cover.classList.contains('fake')) return;
  const q = pace(play);
  cover.classList.add('glitch');
  for (const node of $$('.why, .ends span', cover)) scramble(node, words, 520);
  sound.fuzz();
  buzz.go([20, 30, 20]);
  play.must(ms / q, () => {
    if (!cover.classList.contains('fake')) return;
    move(cover, [{ transform: 'none' }, { transform: 'translateY(-14px)', offset: 0.2 }, { transform: `translateY(${innerHeight}px) rotate(5deg)` }], { duration: 520 / q, easing: 'ease-in', fill: 'forwards' });
    sound.sweep();
  });
}
function closeFake() {
  const cover = $('#cover');
  if (!cover.classList.contains('fake')) return;
  for (const a of cover.getAnimations()) a.cancel();
  closeCover();
}

/** In his own game he knocks off everything but the board, the blocks, the bars, the hearts and the way out. */
const BREAKS = ['#shelf', '.top .knob', '#bin'];
function breakHud(play) {
  const { hand } = him(play);
  const parts = BREAKS.map((q) => $(q, play.root));
  const there = (node) => !!node && !node.hidden && node.offsetWidth > 0;
  const still = calm();
  sayLines(play, ['you won’t need these.'], 60, 600);
  shot(play, still ? 0 : 380, (fast) => {
    const first = parts.find(there);
    if (fast || still || !first) return;
    const [x, y] = middle(first);
    come(play, hand, x, y, 160 * UNIT * handSize(play), { arm: { rx: innerWidth * 0.6, ry: innerHeight + clamp(innerHeight * 0.32, 200, 420) }, pose: 31, pin: KNOCK }).to({ x, y: y + 26 }, 360 / pace(play), 'out');
    sound.creak();
  });
  for (const node of parts) shot(play, still ? 120 : 380, (fast) => {
    if (fast || !there(node)) return;
    const q = pace(play);
    const [x, y] = middle(node);
    if (!still) hand.set({ pose: 31 }).to({ x, y: y + 26 }, 160 / q, 'inout').to({ pose: 32, y }, 50 / q, 'in').to({ y: y + 20, pose: 31 }, 130 / q, 'out');
    play.must((still ? 0 : 210) / q, () => {
      node.classList.add('cracked');
      move(node, [{ transform: 'none' }, { transform: `translate(${rnd(-12, 12)}px, -8px) rotate(${rnd(-6, 6)}deg)`, offset: 0.15 }, { transform: `translate(${rnd(-60, 60)}px, ${innerHeight}px) rotate(${rnd(-50, 50)}deg)` }], { duration: 850, easing: 'cubic-bezier(.5, 0, .9, .5)', fill: 'forwards' });
      play.fx.cubes(x, y, 22, 4, 6, 0.8);
      sound.smash();
      buzz.go(18);
    });
  });
  shot(play, 560, (fast) => { if (!fast && !still) leave(hand, 420 / pace(play)); });
  shot(play, 0, () => {
    for (const node of parts) { node.classList.remove('cracked'); for (const a of node.getAnimations()) a.cancel(); }
    play.root.classList.add('broken');
    play.layout();
    play.paintHud();
  });
}

// ================================================================ how it ends

/** The last heart is gone: it is his turn. He sweeps the board clean. */
export function wins(play) {
  const { hand, palm, glass } = him(play);
  const quick = calm() ? 0 : 1;
  shot(play, 1250, (fast) => {
    music.lose();
    play.root.classList.remove('danger');
    if (fast) return;
    const q = pace(play);
    const { lost } = story(); // he keeps count
    onBoard(play, glass).type(lost > 1 ? `that’s ${lost} for me.` : play.foe.talk.wins, (95 * quick) / q).wait(1000 / q);
    sound.lose();
  });
  shot(play, 1250, (fast) => {
    const board = play.view.board.slice();
    play.view.board.fill(null);
    if (fast) return;
    const q = pace(play);
    palm.stop();
    glass.fade(300 / q);
    if (calm()) return;
    // The arm swings across the board from a shoulder off the bottom right, the hand on its edge pushing everything
    // off. Each square goes as the hand gets to it.
    const box = play.node.board.getBoundingClientRect();
    const arm = { rx: innerWidth + 40, ry: innerHeight + clamp(innerHeight * 0.5, 300, 520) };
    const [mx, my] = [box.left + box.width / 2, box.top + box.height * 0.6];
    const orbit = Math.hypot(mx - arm.rx, my - arm.ry);
    const mid = Math.atan2(my - arm.ry, mx - arm.rx);
    const span = (box.width / 2 + 170) / orbit;
    const [from, until, ms] = [mid + span, mid - span * 1.1, 1100 / q];
    hand.set({ ...arm, orbit, ang: from, s: handSize(play) * 1.1, pose: frames(q, [0, 17], [250, 18], [520, 19], [850, 20]), pin: SWEEP, a: 0, sq: 0, lift: 0, alpha: 1, wave: 0, carry: null, aim: null }).to({ ang: until }, ms, 'inout', 'hide');
    hand.going = false;
    const reached = (x) => {
      for (let t = 0; t < ms; t += 8) if (arm.rx + Math.cos(from + (until - from) * EASE.inout(t / ms)) * orbit <= x + 30) return t;
      return ms;
    };
    board.forEach((cell, i) => { if (cell) play.start('sweep', i, 700, { wait: reached(play.spot(i)[0]), cell, spin: -rnd(0.4, 1.3) }); });
    sound.sweep();
    buzz.go([20, 40, 20]);
  });
}

/** How long his goodbye takes, in ms. */
export const BYE = 3700;
/** The last bar is broken: the lights are gold again, his screen goes dark, and he waves. */
export function beaten(play, e, fast, heartHome) {
  const { palm, glass } = him(play);
  const { fx, node } = play;
  const { face } = node;
  dim(false);
  play.lamps = null;
  play.setThreed(false, fast);
  hush(play);
  shatter(play, fast);
  if (fast) { face.style.opacity = 0; return; }
  music.win();
  const [cx, cy] = play.center();
  fx.boom(cx, cy, 'You did it!', { color: '#ffb31a', lite: '#fff6a8', size: Math.min(54, innerWidth / 8.8), life: 1.5 });
  move(face, [...Array.from({ length: 10 }, (_, k) => ({ transform: `translate(${k % 2 ? 5 : -5}px, ${k % 3 ? 2 : -3}px) rotate(${k % 2 ? 7 : -7}deg)` })), { transform: 'none', filter: 'brightness(3)' }, { transform: 'scale(1.1, .05)', filter: 'brightness(8)' }, { transform: 'scale(.02, .04)', filter: 'brightness(8)', opacity: 1 }, { transform: 'scale(0)', opacity: 0 }], { duration: 1050, easing: 'linear', fill: 'forwards' });
  play.later(880, () => sound.fuzz());
  play.later(1000, () => {
    const [x, y] = middle(face);
    fx.stars(x, y, 16, { power: 1.3, size: 19, colors: ['#fff', '#cfe0ff', '#ffe14a'] });
    fx.ring(x, y, 6, 90, { width: 10, color: '#dfe8ff' });
    sound.bossPop();
    buzz.go([30, 20, 40]);
    if (e.healed) play.later(120, () => heartHome(play, [x, y], e.hearts));
  });
  const per = calm() ? 0 : 80;
  const q = pace(play);
  play.must(1500, () => {
    onBoard(play, glass).type(play.foe.talk.bye, per / q).wait(950 / q).fade(300 / q);
    play.scene = performance.now();
    if (calm()) return;
    const box = node.board.getBoundingClientRect();
    const s = handSize(play);
    // Placed by the wrist, so the palm is a little over the board's bottom edge.
    const [x, y] = [box.left + box.width * 0.72, box.bottom + play.css * 0.7];
    come(play, palm, x, y, 440 * UNIT * s, { s, pose: 29, a: 0.12 })
      .to({ x, y, a: -0.06 }, 420 / q, 'back').to({ wave: 1, a: 0 }, 180 / q).to({ wave: 1 }, 850 / q).to({ wave: 0 }, 160 / q);
    leave(palm, 420 / q, { a: 0.14 });
  });
}

/** Beaten in his own game: he comes apart. The game goes after him (main.js, ending). */
export function undone(play, e) {
  const { palm, glass } = him(play);
  shot(play, 2800, (fast) => {
    Object.assign(play.view, { marks: null, moves: null, fog: null, frozen: { rows: [], cols: [] }, bar: play.foe.phases.length, left: 0, hearts: e.hearts });
    play.crumble(e.stones, fast);
    play.root.classList.remove('danger', 'angry');
    play.paintHearts();
    play.paintBars();
    play.paintLine();
    music.cut();
    shatter(play, fast);
    if (fast) return;
    play.scene = performance.now() + 2800;
    const q = pace(play);
    const quick = calm() ? 0 : 1;
    if (quick) {
      document.documentElement.classList.add('melt');
      const box = play.node.board.getBoundingClientRect();
      const [x, y] = [box.left + box.width * 0.7, box.top + box.height * 0.6];
      come(play, palm, x, y, 220 * UNIT * handSize(play), { pose: frames(q, ...Array.from({ length: 14 }, (_, k) => [k * 170, k % 3 === 2 ? 31 : k % 2 ? 36 : 35])) })
        .to({ x, y }, 300 / q, 'back').to({ alpha: 0.3 }, 300 / q).to({ alpha: 1 }, 200 / q).to({ alpha: 0.2 }, 400 / q).to({ alpha: 1 }, 200 / q).to({ alpha: 0 }, 900 / q, 'in', 'hide');
    }
    onBoard(play, glass).type('no.', (70 * quick) / q).wait(260 / q).erase(15 / q).type('no no no no', (40 * quick) / q).wait(200 / q).erase(15 / q).type('N O', (50 * quick) / q).wait(400 / q).erase(15 / q).type('this was my game.', (50 * quick) / q).wait(600 / q).fade(300 / q);
    play.lamps = { mode: 'out', t0: performance.now(), per: 20 / q };
    play.until = performance.now() + 2800 / q;
    for (const ms of [300, 900, 1500, 2100, 2500]) play.later(ms / q, () => { sound.fuzz(); play.punch(5); staticBurst(play, 260); });
    buzz.go([40, 40, 60, 40, 80, 40, 120]);
  });
}
