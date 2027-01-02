// The board screen: dragging blocks, and playing back what the rules say happened.
//
// The rules finish a move at once and return events. This file keeps its own copy of what is on screen (`view`) and
// walks it through those events, so the rules never wait for an animation, and an animation can always be skipped.
import * as G from './rules.js';
import * as B from './builds.js';
import * as C from './finals.js';
import * as D from './demo.js';
import * as F from './foes.js';
import * as H from './hints.js';
import { HELPS, byPop, rolls } from './helps.js';
import * as K from './gear.js';
import * as L from './lesson.js';
import * as M from './marks.js';
import * as N from './ground.js';
import * as P from './pairs.js';
import * as R from './minis.js';
import * as T from './tricks.js';
import { INK, PAINT, PIC, bulbSpots, cabinetPath, hammer, paintCabinet, paintOf, picture, square } from './art.js';
import { calm, clamp, out, paced, rnd, spring, tempo } from './fx.js';
import { fillShelf, paintSets, setPanel, signOf, tagsOf, words } from './look.js';
import { SHAPES } from './shapes.js';
import { buzz, sound } from './sound.js';
import { $, $$, bump, fmt, heartSvg, middle, move, plural, times } from './ui.js';

const FRAME = 14;           // the strip of bulbs around the board, in CSS pixels
const LIFT = 58;            // gap between a finger and the block above it
const LOW = 34;             // and where there is no room for that much, because the tray is right under the board
const REACH = 0.24;         // the block travels this much further than the finger, going up
const FEVER = 5;            // from this combo on the board glows and the pops climb
const HALO = 22;            // how far the fever glow reaches past the board, in CSS pixels
const ALARM = 32;           // and the red one
const WIDE = 8;             // squares across a screen: a narrow board has no bigger ones
const GOING = new Set(['pop', 'topple', 'crumble', 'suck', 'fall', 'sweep']); // how a square leaves the board. Whoever walks on it has a way of his own
/** The word for so many lines at once, and the colors of the burst behind it. */
const SHOUT = [null, ['Pop', '#1eb2ff', '#a8ecff'], ['Double', '#2fc94d', '#b8ff9a'], ['Triple', '#a34ffc', '#e2bdff'], ['Quad', '#fb3b50', '#ffb3a6'], ['Megapop', '#ffb31a', '#fff6a8']];
const isStone = (cell) => cell?.k === 'stone';
const COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven'];
/** Attacks of two kinds at once: what one of them is called when the other is dealt with. */
const REST = { twins: { splat: 'Paint', clump: 'A fort' }, sweetheart: { drip: 'Tears' }, mochi: { swat: 'A swat' } };

/** One step of a show. A step that goes wrong is left out: the rest of the show, and the game, go on. */
function run(fn, fast) {
  try { fn(fast); } catch (err) { console.error(err); }
}

/** Runs steps one after another, each followed by a pause of so many ms. A function instead tells how long to wait for something. */
class Sequence {
  constructor(done) { this.steps = []; this.busy = false; this.speed = 1; this.done = done; }

  push(ms, fn) {
    this.steps.push([ms, fn]);
    if (!this.busy) this.next();
  }

  next() {
    const step = this.steps.shift();
    if (!step) { this.busy = false; this.done(); return; }
    this.busy = true;
    const [ms, fn] = step;
    run(fn, false);
    this.timer = setTimeout(() => this.next(), typeof ms === 'function' ? ms() : ms / this.speed);
  }

  /** Jump to the end: every remaining step runs now, without effects. */
  flush() {
    clearTimeout(this.timer);
    const rest = this.steps;
    this.steps = [];
    this.busy = false;
    for (const [, fn] of rest) run(fn, true);
  }

  clear() { clearTimeout(this.timer); this.steps = []; this.busy = false; }
}

/** Makes the words in a box smaller until they fit into so much height, and into so many rows. How big they are then, in pixels. */
function squeeze(node, room, least = 10, rows = Infinity) {
  node.style.fontSize = '';
  let size = parseFloat(getComputedStyle(node).fontSize);
  while (node.offsetHeight > Math.min(room, size * (rows + 0.5)) && size > least) node.style.fontSize = `${(size -= 0.5)}px`;
  return size;
}
/** The paint of a square: a crown lies on gold, and Player 2 has dark blocks. */
/** The lamps when a boss has them: bright, and not so bright. */
const GLASS = { gold: ['#fff3a0', '#ffc41c'], blue: ['#e2f2ff', '#45a6ff'], red: ['#ffd6da', '#ff2f4a'], green: ['#dcffd6', '#29e35a'], pink: ['#ffd6ea', '#ff4fa3'], violet: ['#f0e2ff', '#a45cff'] };
const DOWN = 0.72; // so much of a fall is over when it hits the ground
/**
 * How a square stands while `a` happens to it: how wide and high it is, how far out of its place and off the board, in
 * squares, how much it is turned, lit up and still there.
 */
function pose(a, now, i) {
  const o = { sx: 1, sy: 1, dx: 0, dy: 0, up: 0, spin: 0, shine: 0, fade: 1 };
  if (!a) return o;
  const p = (now - a.t0) / a.dur;
  POSE[a.kind]?.(o, Math.max(0, p), a, i);
  return o;
}
const POSE = {
  /** A belt brings it back in on this side: it comes out of the edge. */
  enter(o, p, a) { const k = out(p); o.sx = k; o.dx = -a.d * (1 - k) * 0.5; },
  /** It tips over like a domino, onto the next one in the line. */
  topple(o, p, a) { if (!p) return; const q = p * p; o.spin = a.tip * 1.5 * q; o.dx = a.flat ? a.tip * 0.4 * q : 0; o.dy = a.flat ? 0.2 * q : a.tip * 0.4 * q; o.sx = o.sy = 1 - 0.3 * q; o.shine = 0.7 * (1 - p); o.fade = 1 - clamp((p - 0.6) / 0.4, 0, 1); },
  /** Pushed over from the square beside it. */
  shift(o, p, a) { const k = 1 - out(p); o.dx = a.dx * k; o.dy = a.dy * k; },
  /** One step over the board: a small hop from the square before. */
  step(o, p, a) {
    const q = clamp(p / 0.84, 0, 1);
    const k = 1 - q * q * (3 - 2 * q);
    o.dx = a.dx * k; o.dy = a.dy * k; o.up = (a.high || 0.34) * Math.sin(Math.PI * q); o.spin = 0.12 * Math.sin(Math.PI * q) * (a.dx || 1 - 2 * (a.dy > 0));
    if (p > 0.84) { const b = Math.sin((Math.PI * (p - 0.84)) / 0.16) * 0.16; o.sy = 1 - b; o.sx = 1 + b * 0.8; }
  },
  /** Something is in the way: he runs against it. */
  bump(o, p, a) { const k = Math.sin(18 * p) * (1 - p) * 0.1; o.dx = a.dx * k; o.dy = a.dy * k; o.up = 0.12 * Math.abs(Math.sin(Math.PI * p * 2)) * (1 - p); },
  /** Into a black hole, turning and shrinking. */
  suck(o, p, a) { const q = p * p; o.dx = a.dx * q; o.dy = a.dy * q; o.sx = o.sy = 1 - 0.85 * q; o.spin = a.spin * 6 * q; },
  /** It falls from `rise` squares higher, faster and faster, and lands with a squash. */
  slide(o, p, a) {
    const q = clamp(p / 0.7, 0, 1);
    o.dy = -a.rise * (1 - q * q);
    if (p > 0.7) { const k = Math.sin(Math.PI * (p - 0.7) / 0.3) * 0.24; o.sy = 1 - k; o.sx = 1 + k * 0.7; o.dy += k * 0.5; }
  },
  /** The same from any side, `dx` and `dy` away. What turns to stone when it hits the ground flashes. */
  tumble(o, p, a) {
    const q = clamp(p / DOWN, 0, 1);
    o.dx = a.dx * (1 - q * q); o.dy = a.dy * (1 - q * q);
    if (p <= DOWN) return;
    const e = (p - DOWN) / (1 - DOWN);
    const k = Math.sin(Math.PI * e) * 0.22;
    if (a.dx) { o.sx = 1 - k; o.sy = 1 + k * 0.7; o.dx -= Math.sign(a.dx) * k * 0.5; } else { o.sy = 1 - k; o.sx = 1 + k * 0.7; o.dy -= Math.sign(a.dy) * k * 0.5; }
    if (a.was) o.shine = 0.95 * (1 - e);
  },
  /** He runs from square to square, with small hops. `way`: where they are, seen from the last one. */
  path(o, p, a) {
    const [n, at] = [a.way.length - 1, clamp(p / 0.92, 0, 1) * (a.way.length - 1)];
    const k = Math.min(n - 1, Math.floor(at));
    const [[x0, y0], [x1, y1]] = [a.way[k], a.way[k + 1]];
    o.dx = x0 + (x1 - x0) * (at - k); o.dy = y0 + (y1 - y0) * (at - k);
    o.up = p < 1 ? 0.24 * Math.abs(Math.sin(Math.PI * at * 1.5)) : 0; o.spin = 0.16 * Math.sin(Math.PI * at * 3) * (1 - p);
    if (x1 !== x0) o.flip = x1 < x0;
  },
  drop(o, p) { const k = Math.exp(-5 * p) * Math.cos(13 * p); o.sy = 1 - 0.32 * k; o.sx = 1 + 0.2 * k; o.shine = 0.65 * (1 - p) ** 3; },
  pop(o, p, a) {
    if (!p) return;
    const k = p < 0.3 ? 1 + 0.34 * out(p / 0.3) : 1.34 * (1 - ((p - 0.3) / 0.7) ** 1.4);
    o.sx = o.sy = Math.max(0, k); o.spin = a.spin * p; o.shine = 0.9 * (1 - p * 0.5);
  },
  jelly(o, p) { const k = Math.exp(-3.6 * p) * Math.sin(19 * p); o.sx = 1 + 0.3 * k; o.sy = 1 - 0.3 * k; },
  hop(o, p) { const k = Math.sin(Math.PI * clamp(p / 0.7, 0, 1)); o.dy = -0.42 * k; o.sy = 1 + 0.1 * k; o.shine = 0.4 * k; },
  fall(o, p, a) { o.dy = p * p * 9; o.dx = a.spin * p * 0.4; o.spin = a.spin * p * 2; },
  /** An arm swept it off the board, to the left. */
  sweep(o, p, a) { o.dx = -p * p * 12; o.dy = p * p * 2.5 - Math.sin(Math.PI * p) * 0.7; o.spin = a.spin * p * 2.4; },
  /** A stone shakes, then sinks into its own dust. */
  crumble(o, p, a, i) { const q = clamp((p - 0.5) / 0.5, 0, 1); o.dx = Math.sin(p * 46 + i) * 0.07 * (1 - q) * (p > 0 ? 1 : 0); o.sy = 1 - 0.8 * q; o.sx = 1 + 0.18 * q; o.dy = 0.38 * q; o.fade = 1 - q * q; },
  /** It was never placed: up it goes and thins out, back to the tray. */
  rewind(o, p) { if (!p) return; o.dy = 2.6 * p * p; o.sx = 1 - 0.55 * p; o.sy = 1 + 0.7 * Math.sin(Math.PI * p) - 0.5 * p; o.shine = 0.7 * (1 - p); o.fade = 1 - p * p; },
  shudder(o, p, a, i) { if (!p) return; o.dx = Math.sin(p * 40 + i) * 0.09 * (1 - p); o.shine = 0.3 * (1 - p); },
};
const paintOn = (cell) => ({ crown: 'gilt', p2: 'rival', his: 'his', beam: 'girder' }[cell.k] || cell.s || cell.c);
/** How far under the middle of a sign its number goes. A sign is as big as the phone allows, however small the squares are. */
const below = (size, sub = '') => size * (sub ? 1.36 : 1.08) + 16;
const blank = (map) => ({ who: '', away: new Set(), binned: false, board: new Array(map.on.length).fill(null), tray: [null, null, null], born: [0, 0, 0], kept: [], ripe: null, lamp: null, duo: null, spin: null, his: null, paw: null, fuse: 1, fed: 0, need: 0, combo: 0, lamps: 0, bar: 0, left: 0, knock: 0, hearts: 3, swaps: 0, marks: null, moves: null, frozen: { rows: [], cols: [] }, double: false, midas: false, prize: 0, wait: 1, fog: null, ...R.blank() });

export class Play {
  constructor(app) {
    this.app = app;
    this.fx = app.fx;
    this.root = $('#play');
    this.node = Object.fromEntries(['place', 'hearts', 'who', 'face', 'name', 'does', 'combo', 'tip', 'bars', 'shelf', 'told', 'till', 'wrap', 'alarm', 'board', 'hues', 'say', 'rack', 'tray', 'notice', 'low', 'bin', 'swaps', 'side'].map((id) => [id, $(`#${id}`)]));
    this.g = this.node.board.getContext('2d');
    this.tg = this.node.tray.getContext('2d');
    this.plate = document.createElement('canvas');
    this.halo = document.createElement('canvas');
    this.halo.id = 'halo';
    this.halo.setAttribute('aria-hidden', 'true');
    this.node.wrap.prepend(this.halo);
    this.seq = new Sequence(() => this.settled());
    this.map = G.MAP.classic; // the board on the screen: in his own game the rules can be on the next one already
    this.depth = 0; // how far the squares stand up, in 3D
    this.view = blank(this.map);
    this.mini = {}; // since when the rule of a small boss is as it is (see minis.js)
    this.anims = new Map();
    this.waves = [];
    this.bulbs = [];
    this.flights = [];
    this.timers = new Set();
    this.musts = new Set();
    this.party = 0;
    this.near = 0; // how soon what is marked lands, from 0 to 1
    this.lean = Object.assign([0, 1, 1], { v: [0, 0, 0] }); // how the board stands: turned by, how wide and how high it is, and how fast that changes
    this.swing = null; // somebody swings it around
    this.shake = 1; // how hard big pops shake the board, from 0 to 1
    this.fx.hooks.add((now) => this.frame(now));

    // While Bandit's reels go round, a finger anywhere stops the next one, and does nothing else.
    for (const kind of ['pointerdown', 'click']) this.root.addEventListener(kind, (e) => { if (C.tap(this, e)) { e.preventDefault(); e.stopPropagation(); } }, true);
    this.node.tray.addEventListener('pointerdown', (e) => this.grab(e));
    this.node.wrap.addEventListener('pointerdown', (e) => this.point(e));
    // Beside the tray: a block of the player's own is dragged like any other, and an empty place says what it is for.
    this.node.side.addEventListener('pointerdown', (e) => {
      const k = e.target.closest('[data-kept]')?.dataset.kept;
      if (k != null) this.grab(e, G.KEPT + Number(k));
    });
    this.node.side.addEventListener('click', (e) => { const place = e.target.closest('button:not([data-kept])'); if (place && !this.drag) B.tapPlace(this, place); });
    this.node.hues.addEventListener('click', (e) => { const c = e.target.closest('[data-hue]')?.dataset.hue; if (c != null) B.pickColor(this, Number(c)); });
    window.addEventListener('pointermove', (e) => this.move(e), { passive: true });
    window.addEventListener('pointerup', (e) => this.drop(e));
    window.addEventListener('pointercancel', (e) => this.drop(e, true));
    this.node.notice.addEventListener('click', (e) => { if (e.target.closest('[data-do="cancel"]')) { sound.back(); this.setAim(null); } });
    // A crown or a booster says what it does, until anything else is touched. A booster's panel has a button to use it.
    // The hearts, the bar and all the rest around the board say what they are about.
    this.asked = '';
    window.addEventListener('pointerdown', (e) => { if (this.asked && !e.target.closest?.('#shelf, [data-ask], #told .use')) { this.ask(''); this.shut = e; } }, true);
    this.root.addEventListener('click', (e) => {
      const key = e.target.closest('[data-ask]')?.dataset.ask;
      if (!key || this.drag || L.on(this)) return;
      sound.unlock(); sound.tap();
      this.setAim(null);
      this.ask(key);
    });
    this.node.shelf.addEventListener('click', (e) => {
      const { own, booster, sets } = e.target.closest('[data-own], [data-booster], [data-sets]')?.dataset || {};
      sound.unlock();
      if (own == null && booster == null && sets == null) { this.ask(''); return; }
      sound.tap();
      this.setAim(null);
      this.ask(sets != null ? 'sets' : own != null ? `own${own}` : `boo${booster}`);
    });
    this.node.told.addEventListener('click', (e) => {
      const k = e.target.closest('[data-use]')?.dataset.use;
      if (k == null) return;
      sound.unlock();
      if (!G.canUse(this.run, this.run.boosters[k])) { sound.deny(); return; }
      sound.tap();
      this.ask('');
      K.useBooster(this, Number(k));
    });
    this.node.tip.addEventListener('click', (e) => { e.stopPropagation(); if (e.target.closest('[data-do="giveup"]')) { sound.tap(); this.act(() => G.giveUp(this.run)); } });
    window.addEventListener('resize', () => this.refit());
    new ResizeObserver(() => this.refit()).observe(this.root);
  }

  get run() { return this.app.run; }
  get fight() { return this.run?.fight; }
  /** Whose bars, name and words these are. */
  get foe() { return G.foeOf(this.run); }
  /** Whose attacks come down, so how they look: in his own game he borrows them from others. */
  get actor() { return G.FIGHTS[this.view.who] || this.foe; }
  /** Hits a stone takes at this difficulty. */
  get tough() { return G.rulesOf(this.run).tough; }
  /** What sticks to squares here: gum, or Sweetheart's kisses. */
  get gum() { return this.actor.id === 'sweetheart' ? 'kiss' : 'gum'; }
  /** A stone of this fight. */
  stoneAt() {
    const { skin } = G.FIGHTS[this.guest] || this.actor;
    return { c: -1, k: 'stone', hp: this.tough, ...(skin ? { s: skin } : {}) };
  }
  /** How something on the board is drawn: how many hits a stone still takes only shows where it matters. */
  look(cell) {
    if (isStone(cell)) return { ...cell, hp: this.tough > 1 ? cell.hp : 0 };
    if (cell.g) return { ...cell, g: this.gum };
    return P.isGlass(this, cell) ? { ...cell, glass: 1 } : cell;
  }
  /** Where a crown lies on the shelf: -1 when the player doesn't have it. */
  own(id) { return this.run.crowns.findIndex((me) => me.id === id); }
  /** The strip of bulbs around the board. */
  get frameWide() { return FRAME; }
  /** The slots of the tray: three, and up to six with the crowns for it. Two in a level with big blocks. */
  get slots() { return Math.max(this.fight?.hand || 3, this.view.tray.length); }
  /** Can this block go anywhere on the board as it looks now? */
  goes(piece, slot) { G.see(this.map); return (G.maySpin(this.run, slot) ? G.turnsOf(piece.s) : [piece.s]).some((s) => G.hasRoom(this.view.board, s, G.lies(this.run, { s, c: piece.c }, slot))); }
  crownNode(k) { return $(`[data-own="${k}"]`, this.node.shelf); }

  // ============================================================ showing a fight

  /** Puts the screen on, as the run is now. `events`: the start of a new fight, to play. */
  show(events = null) {
    this.leave();
    this.map = G.look(this.run);
    const { node, foe, fight } = this;
    this.shown = this.run;
    this.over = false;
    this.landing = false;
    this.healed = false;
    this.hinted = null; // the tray that had its hint
    this.spoke = new Set();
    this.lined = null; // what the line beside the boss says
    this.out = this.leaving = false; // who has left his picture and is out on the board (see OUT in marks.js), and is he on his way back into it?
    this.outAt = 0; // his square there
    this.cheer = null; // the words that the next pop will have
    this.wordy = false; // the last thing that cleared squares was a pop, and pops have signs of their own
    this.view = blank(this.map);
    this.view.tray = new Array(fight.tray.length).fill(null);
    Object.assign(this.view, { left: fight.left, bar: fight.bar, hearts: this.run.hearts, swaps: fight.swaps, wait: fight.wait, prize: fight.prize });
    if (events) Object.assign(this.view, { bar: 0, left: G.phaseOf(this.run, 0).size, wait: 2 }); else this.view.who = this.borrowed();
    // On Hard the last fight begins like any champion's, and nobody can tell that someone else will take it over.
    this.guest = D.isHim(this) && events ? this.run.fights[this.run.n].as || '' : null;
    M.fetchFor(foe.id);
    for (const id of this.run.acts || []) M.fetchFor(id); // whom he will borrow from
    if (D.isHim(this) || G.has(this.run, 'whiteglove')) D.fetch(this.guest || '');
    const { at } = this.run.fights[this.run.n];
    node.place.textContent = at === 'his' ? '???' : at;
    this.root.classList.toggle('broken', !!this.map.proto && !events); // what he has knocked off the screen stays off
    node.who.classList.toggle('foe', !!foe.boss);
    node.name.textContent = foe.name;
    node.name.hidden = false;
    node.name.classList.toggle('long', foe.name.length > 11);
    L.enter(this);
    if (D.isHim(this)) D.dress(this); else if (foe.boss) $('img', node.face).src = `img/bosses/${foe.id}.webp`;
    for (const a of node.face.getAnimations()) a.cancel();
    node.face.style.opacity = events ? 0 : ''; // he makes an entrance
    this.hush();
    node.bars.className = foe.boss ? 'foe' : 'goal';
    node.bars.innerHTML = foe.phases.map(() => `<div class="seg"><i class="trail"></i><i class="fill"></i><i class="peek"></i>${foe.boss ? '' : '<span></span>'}</div>`).join('');
    C.enter(this);
    R.enter(this);
    this.root.hidden = false;
    this.fitted = '';
    this.shelfKey = this.sideKey = '';
    this.paintShelf();
    this.layout();
    this.pending = events;
    if (events) this.paintHud(); else this.sync();
  }

  /** Goes on, once the screen can be seen. */
  begin() {
    const events = this.pending;
    this.pending = null;
    if (events) this.play(events); else if (!this.root.hidden) this.settled();
  }

  /** How fast everything plays, as the settings have it. */
  setSpeed(speed) { this.speed = this.seq.speed = speed; }

  /** Another screen, and maybe another run, is on its way: whatever was still to be shown of this one is off. */
  halt() {
    this.seq.clear();
    for (const id of this.timers) clearTimeout(id);
    this.timers.clear();
    this.drag = this.back = null;
    this.fx.held = null;
  }

  leave() {
    this.halt();
    this.endFlights();
    clearTimeout(this.blink); clearTimeout(this.talking);
    this.blink = 0;
    this.words = '';
    this.fresh = 0;
    this.keepShelf = false;
    this.anims.clear();
    this.waves = [];
    this.party = 0;
    this.twist = null;
    this.tip = this.reading = this.lesson = null;
    this.hurt = null;
    this.setAim(null);
    this.ask('');
    B.closeColor(this);
    clearTimeout(this.tillTimer);
    this.node.till.hidden = true;
    this.root.classList.remove('angry', 'danger');
    C.quiet(this);
    D.quiet(this);
    P.leave(this);
  }

  /** An effect that comes a little later, unless the screen has changed by then. */
  later(ms, fn) { this.wait(this.timers, ms, fn); }
  /** The same for something that changes the board on screen: a skip calls it off, and shows the board as it is. */
  must(ms, fn) { this.wait(this.musts, ms, fn); }
  wait(set, ms, fn) {
    const { q } = tempo;
    const id = setTimeout(() => { set.delete(id); G.see(this.map); paced(q, () => run(fn, false)); }, ms / q);
    set.add(id);
  }

  /** From whom he borrows the attacks of this bar. Nobody, nearly always. */
  borrowed() { const id = G.actorOf(this.run); return id === this.fight.id ? '' : id; }

  /** Another board, in the middle of a fight: only his own game does that. */
  remap(on) {
    if (this.map === on) return;
    if (G.wholeOf(this.map) === G.wholeOf(on)) { this.map = on; G.see(on); return; } // the same one, but a frame has closed in on it, or has opened
    this.map = on;
    G.see(on);
    this.view.board = blank(on).board;
    this.anims.clear();
    this.waves = [];
    this.layout();
  }

  /** The screen shows exactly what the rules say. */
  sync() {
    const { fight: f, view: v } = this;
    this.landing = this.keepShelf = false;
    this.remap(G.look(this.run));
    if (f.phase !== 'lost') v.board = f.board.slice();
    v.tray = f.tray.slice();
    Object.assign(v, { who: this.borrowed(), binned: !!f.binned, away: new Set(this.run.crowns.filter((me) => !G.here(me)).map((me) => me.id)), need: f.need, combo: f.combo, lamps: f.lamps, bar: f.bar, left: f.left, knock: f.knock || 0, hearts: this.run.hearts, swaps: f.swaps, wait: f.wait, frozen: f.frozen, double: !!f.double, midas: !!f.midas, prize: f.prize });
    v.fog = f.fog ? { ...f.fog, t0: v.fog?.t0 || 0, gone: 0 } : v.fog?.gone ? v.fog : null; // one that fades may finish
    v.marks = f.marks?.map((m) => ({ ...m, t0: v.marks?.find((x) => x.i === m.i && x.way === m.way)?.t0 || 0 })) || null;
    this.what = G.comingOf(this.run)?.what || '';
    v.moves = (f.marks && f.moves?.map((m) => ({ ...m }))) || null; // copies: the rules cross one off before the screen has shown it
    v.kept = (f.kept || []).map((p) => ({ ...p }));
    v.gold = f.gold ? { rows: f.gold.rows.slice(), cols: f.gold.cols.slice(), t0: v.gold?.t0 } : null;
    v.belts = f.belts || null;
    v.drop = !!f.drop;
    v.ripe = f.ripe ? { ...G.ripeOf(f), left: f.ripe } : null;
    C.sync(this);
    R.sync(this);
    if (!f.asks) B.closeColor(this);
    for (const [i, a] of this.anims) if (a.cell && v.board[i]) this.anims.delete(i); // what went is gone, and something else lies there
    if (D.isHim(this)) D.sync(this);
    this.paintHud();
  }

  // ============================================================ sizes

  /** Shrinks everything around the board when its squares would otherwise be smaller than the screen is wide enough for. */
  makeRoom() {
    const { classList } = document.documentElement;
    const { wrap } = this.node;
    const tight = (part = 1) => wrap.clientHeight < (((wrap.clientWidth - FRAME * 2) / WIDE) * this.map.h + FRAME * 2) * part - 4;
    classList.remove('mid', 'short', 'tiny');
    if (tight()) classList.add('mid');
    if (tight()) classList.replace('mid', 'short');
    if (tight(0.9)) classList.replace('short', 'tiny');
  }

  room() {
    const { wrap, rack } = this.node;
    return [wrap.clientWidth, wrap.clientHeight, rack.clientWidth, rack.clientHeight, window.innerHeight, window.devicePixelRatio].join();
  }

  /** Lays everything out again, but only if the room changed since the last time. */
  refit() {
    this.fx.refit();
    if (!this.root.hidden && this.run && this.room() !== this.fitted) this.layout();
  }

  layout() {
    if (this.root.hidden || !this.run) return;
    this.makeRoom();
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const { wrap, board, rack, tray, alarm } = this.node;
    const { map } = this;
    this.dpr = dpr;
    this.pad = Math.round(FRAME * dpr);
    const [wide, high] = [wrap.clientWidth, wrap.clientHeight].map((room) => room * dpr - this.pad * 2);
    // A narrow board may have somewhat bigger squares than the others.
    this.cell = Math.max(8, Math.floor(Math.min(wide / map.w, high / map.h, wide / (WIDE * 0.8))));
    board.width = this.cell * map.w + this.pad * 2;
    board.height = this.cell * map.h + this.pad * 2;
    board.style.width = `${board.width / dpr}px`;
    board.style.height = `${board.height / dpr}px`;
    tray.width = Math.round(rack.clientWidth * dpr);
    tray.height = Math.round(rack.clientHeight * dpr);
    this.css = this.cell / dpr;
    // A block that was just picked up isn't over the board yet: that takes a move of the finger, and moving back takes it home again.
    this.lift = clamp(rack.offsetTop + rack.offsetHeight / 2 - (wrap.offsetTop + board.offsetTop + board.offsetHeight - FRAME) - this.css / 2, LOW, LIFT);
    this.bulbs = bulbSpots(G.wholeOf(map), this.cell, this.pad);
    this.plate.width = board.width;
    this.plate.height = board.height;
    paintCabinet(this.plate.getContext('2d'), G.wholeOf(map), this.cell, this.pad);
    this.fitted = this.room();
    this.glow(alarm, '#ff2a44', ALARM, 8, 0.75);
    D.fitGlass(this);
    this.haloKey = '';
    this.paintFever();
    this.fitLine();
    this.wake();
  }
  /** Paints a glow around the board, whatever its shape: soft and `reach` wide, and bright right at its edge. `more`: how far the glowing edge sticks out. */
  glow(canvas, color, reach, more = 0, soft = 0.9) {
    const { plate, dpr, map, cell, pad } = this;
    const m = Math.round(reach * dpr);
    canvas.width = plate.width + m * 2;
    canvas.height = plate.height + m * 2;
    canvas.style.width = `${canvas.width / dpr}px`;
    canvas.style.height = `${canvas.height / dpr}px`;
    const g = canvas.getContext('2d');
    g.translate(m, m);
    g.shadowColor = g.fillStyle = color;
    cabinetPath(g, G.wholeOf(map), cell, pad, 14 + more, 19 + more, 5);
    for (const [blur, times] of [[soft, 3], [0.3, 3]]) { g.shadowBlur = m * blur; for (let k = 0; k < times; k++) g.fill(); }
  }

  /** Middle of a square, in page coordinates. */
  spot(i) { return this.fromBoard(FRAME + (G.colOf(i) + 0.5) * this.css, FRAME + (G.rowOf(i) + 0.5) * this.css); }
  center() { return this.fromBoard(FRAME + (this.map.w / 2) * this.css, FRAME + (this.map.h / 2) * this.css); }
  /** The middle of the board in squares, or of one of its lines: where a pop comes from when no block made it. */
  middleOf(line = {}, color = 1) { return { c: line.way === 'col' ? line.n + 0.5 : this.map.w / 2, r: line.way === 'row' ? line.n + 0.5 : this.map.h / 2, color }; }
  /**
   * In 3D the board lies back, and a point on it isn't where it was laid out. These turn a point on the board, in CSS
   * pixels from its top left corner as laid out, into a point on the page, and back.
   */
  tilt() {
    const { board, wrap } = this.node;
    if (!this.depth) return null;
    const style = getComputedStyle(board);
    if (!style.transform || style.transform === 'none') return null;
    const box = wrap.getBoundingClientRect();
    const [ox, oy] = style.transformOrigin.split(' ').map(parseFloat);
    return { m: new DOMMatrix(style.transform), left: box.left + board.offsetLeft, top: box.top + board.offsetTop, ox, oy };
  }
  fromBoard(x, y) {
    const t = this.tilt();
    if (!t) {
      const [mx, my, w, h] = this.boardBox();
      const [a, kx, ky] = this.lean;
      const [dx, dy, s, c] = [(x - w / 2) * kx, (y - h / 2) * ky, Math.sin(a), Math.cos(a)];
      return [mx + dx * c - dy * s, my + dx * s + dy * c];
    }
    const p = t.m.transformPoint(new DOMPoint(x - t.ox, y - t.oy, 0, 1));
    return [t.left + t.ox + p.x / p.w, t.top + t.oy + p.y / p.w];
  }
  toBoard(x, y) {
    const t = this.tilt();
    if (!t) {
      const [mx, my, w, h] = this.boardBox();
      const [a, kx, ky] = this.lean;
      const [dx, dy, s, c] = [x - mx, y - my, Math.sin(a), Math.cos(a)];
      return [w / 2 + (dx * c + dy * s) / kx, h / 2 + (dy * c - dx * s) / ky];
    }
    // The flat board is the plane z = 0: solve the tilt's projection backwards for the point on it.
    const { m } = t;
    const [sx, sy] = [x - t.left - t.ox, y - t.top - t.oy];
    const [a, b, e] = [m.m11 - sx * m.m14, m.m21 - sx * m.m24, sx * m.m44 - m.m41];
    const [c, d, f] = [m.m12 - sy * m.m14, m.m22 - sy * m.m24, sy * m.m44 - m.m42];
    const det = a * d - b * c || 1e-9;
    return [(e * d - b * f) / det + t.ox, (a * f - e * c) / det + t.oy];
  }
  /** The middle of the board on the page, however it leans, and how big it is when it stands straight. */
  boardBox() { const { board } = this.node; const box = board.getBoundingClientRect(); return [box.left + box.width / 2, box.top + box.height / 2, board.offsetWidth, board.offsetHeight]; }
  /** The board lies back, and its squares stand up off it. Or flat again. */
  setThreed(on, fast = false) {
    const { classList } = this.root;
    if (classList.contains('threed') === on) return;
    classList.toggle('snap', fast);
    classList.toggle('threed', on);
    if (fast) { void this.node.board.offsetWidth; requestAnimationFrame(() => classList.remove('snap')); }
    this.depth = on ? (calm() ? 0.5 : 1) : 0;
    this.wake();
  }
  slotCenter(i) { const box = this.node.tray.getBoundingClientRect(); return [box.left + (box.width / this.slots) * (i + 0.5), box.top + box.height / 2]; }

  // ============================================================ everything around the board

  paintHud() {
    const { node, view: v, fight: f } = this;
    this.paintHearts();
    this.paintBars();
    this.paintCombo();
    this.paintFever();
    this.paintPrize();
    node.swaps.textContent = v.swaps;
    this.paintBin();
    this.root.classList.toggle('angry', !!this.foe.boss && f.phase === 'play' && v.bar === this.foe.phases.length - 1);
    this.paintDanger();
    this.paintLine();
    this.daze();
    this.paintFace();
    this.paintShelf();
    B.paintSide(this);
  }
  /** His picture is empty while he is out on the board himself. */
  paintFace() {
    const boss = M.whoIsOut(this.view.board);
    if (boss) this.outAt = boss.i;
    const out = boss?.who || false;
    if (out === this.out) return;
    this.out = out;
    this.node.face.style.opacity = out ? 0 : '';
  }
  /** Knocked out, he sways and sees stars. And everything around the board shows that it counts double now. */
  daze() {
    const { node: { face }, foe, view: { knock } } = this;
    if (face.classList.contains('dazed') === !!knock) return;
    face.classList.toggle('dazed', !!knock);
    $('.seeing', face)?.remove();
    this.paintCombo();
    this.paintFever();
    this.paintLine();
    this.wake();
    if (D.isHim(this)) { D.showHis(this); return; }
    if (!foe.boss) return;
    const sick = knock && foe.last && picture(`bosses/${foe.id}dazed`);
    $('img', face).src = `img/bosses/${foe.id}${sick ? 'dazed' : ''}.webp`;
    if (knock && !sick && foe.id !== 'dizzy') face.insertAdjacentHTML('beforeend', `<span class="seeing">${'<i><svg viewBox="0 0 24 24"><path d="M12 2.2l2.9 6.2 6.8.8-5 4.6 1.3 6.7-6-3.4-6 3.4 1.3-6.7-5-4.6 6.8-.8z"/></svg></i>'.repeat(4)}</span>`);
  }

  /** The Swap button: somebody can throw it away for a tray, and shakes it before he does. */
  paintBin() {
    const { bin } = this.node;
    bin.classList.toggle('gone', this.view.binned);
    bin.classList.toggle('wanted', !!this.view.moves?.some((m) => m.k === 'bin' && !m.off));
  }

  /** The coins that are left for whoever beats the Taxman. */
  paintPrize() { const { dataset } = this.node.face; if (this.foe.id === 'taxman') dataset.prize = this.view.prize; else delete dataset.prize; }

  // ---------------------------------------------------------------- the one line

  /**
   * There is one place for words in a fight: the line beside the boss, under his name. It has what matters most right
   * now. The board shows the rest, and everything around it says more when it is tapped.
   */
  paintLine() {
    this.paintTip();
    if (L.on(this)) return; // a step says what there is to know
    const now = this.lineNow();
    if (!now) return;
    const [text, look] = now;
    if (this.lined === `${look}|${text}`) return;
    this.lined = `${look}|${text}`;
    const { does } = this.node;
    does.className = look;
    does.textContent = text;
    this.fitLine();
  }
  /**
   * The combo is beside the line: its lamps are as high as the last row, and its number is as high as the one before.
   * Where there is too little room to read it, the word “Combo” goes, and on a short phone his name as well.
   */
  fitLine() {
    const { who, name, does, combo } = this.node;
    if (!this.lined || !who.clientHeight) return;
    const [number, lamps] = combo.children;
    const clear = (...nodes) => { does.style.paddingRight = `${Math.max(...nodes.map((n) => n.offsetWidth)) + 12}px`; };
    name.style.fontSize = '';
    for (const [k, least] of [14.5, 12.5, 0].entries()) {
      combo.classList.toggle('brief', k > 0);
      name.hidden = k > 1;
      does.style.fontSize = '';
      clear(lamps);
      if (does.offsetHeight > parseFloat(getComputedStyle(does).lineHeight) * 1.5) clear(lamps, number);
      if (squeeze(does, who.clientHeight - (k > 1 ? 2 : name.offsetHeight + 3), 10, 2) >= least) break;
    }
    // A long name ends where a big combo begins.
    const wide = who.clientWidth - name.offsetLeft - number.offsetWidth - 10;
    if (!name.hidden && name.offsetWidth > wide && number.offsetTop < name.offsetTop + name.offsetHeight) name.style.fontSize = `${(parseFloat(getComputedStyle(name).fontSize) * wide) / name.offsetWidth}px`;
  }
  /** What the line says, and how it looks. Nothing while an attack lands: then it stays as it was. */
  lineNow() {
    const { view: v, fight: f, actor, words: said } = this;
    if (said) return [`“${said}”`, 'says'];
    if (f.phase !== 'play') return ['', ''];
    if (v.knock) return ['Knocked out! Pops ×2!', 'out'];
    if (this.landing) return D.isHim(this) ? ['', ''] : null; // his turn comes after it, and by then it would be old news
    const own = this.guest == null && (C.lineOf(this) || (D.isHim(this) && D.warnOf(this)) || R.lineOf(this));
    if (own) return own;
    if (v.marks) return this.coming();
    const phase = G.phaseOf(this.run, v.bar);
    if (this.guest != null || performance.now() < this.fresh) return [this.guest != null ? D.doesOf(this) : phase.does, 'new'];
    const { place, show } = G.trayOf(this.run);
    if (show > place && v.need) return [v.need === place ? `Place ${place} of these ${show}` : `Place ${v.need} more`, ''];
    if (actor.id === 'judge' && v.frozen.rows.length + v.frozen.cols.length) return [v.frozen.cols.length ? 'Only rows pop right now!' : 'Only columns pop right now!', ''];
    return R.restOf(this) || [`${phase.what} in ${plural(v.wait + 1, 'tray')}`, ''];
  }
  /** Marks are on the board: what they are, and when they come. When everything is dealt with, that it is. */
  coming() {
    const { board, marks, moves, need, bar } = this.view;
    const { place, show } = G.trayOf(this.run);
    const left = show > place ? need : 0; // more blocks to choose from than get placed: how many are still to come
    const open = marks.filter((m) => !M.met(board, marks, m));
    const going = (moves || []).filter((m) => !m.off);
    if (!open.length && !going.length) {
      const all = !moves?.length && marks.every((m) => G.PARTS[m.way] === 'cover') ? 'All blocked!' : 'All stopped!';
      return [`${all}${this.fight.robbed || this.actor.walls ? '' : ` +${G.BLOCKED}`}${left ? ` · ${left} to go` : ''}`, 'safe'];
    }
    const own = D.WARN[going.find((m) => D.WARN[m.k])?.k]; // what only he does has words of its own
    if (own) return [own, 'soon'];
    if (open.some((m) => m.way === 'snatch')) return [`${this.actor.id === 'twins' ? 'They want' : 'He wants'} a block: use it first!`, 'soon'];
    const phase = G.phaseOf(this.run, bar);
    let what = phase.reels ? 'It all comes down' : this.what || phase.what; // what his reels have brought
    const tumble = going.find((m) => m.k === 'tumble');
    if (tumble && !G.doomed(board, tumble).length) return [`${what}, but nothing falls far!`, 'safe'];
    if (!going.length) {
      // Some of it is dealt with: what is left?
      const ways = [...new Set(open.map((m) => m.way))].filter((way) => way !== 'one');
      if (!ways.length) what = open.length > 1 ? 'Stones' : 'A stone';
      else if (phase.attack?.some(({ way }) => way !== 'one' && !ways.includes(way))) what = REST[this.actor.id]?.[ways[0]] || what;
    }
    return [`${what} after ${left ? plural(left, 'more block') : 'this tray'}!`, 'soon'];
  }
  /** What a new bar brings is on the line first, for so many ms. */
  freshen(ms) {
    this.fresh = performance.now() + ms / tempo.q;
    this.paintLine();
    this.later(ms + 30, () => this.paintLine());
  }

  /** A hint has the row beside the boss to itself: a white card over his name. In the first steps it has the room below the board. */
  paintTip() {
    const { tip, say, who } = this.node;
    const [html, teach] = [this.tip || '', L.on(this)];
    if (this.tipped === `${teach}|${html}`) return;
    this.tipped = `${teach}|${html}`;
    say.innerHTML = teach && html ? `<div class="tip">${html}</div>` : '';
    tip.hidden = teach || !html;
    if (tip.hidden) return;
    tip.innerHTML = `<span>${html}</span>`;
    squeeze(tip.firstElementChild, who.clientHeight - 2, 11);
  }

  /** The crowns over the board, each with how it is doing, and the boosters beside them. */
  paintShelf() {
    const { shelf } = this.node;
    const { crowns, boosters } = this.run;
    const was = shelf.hidden;
    shelf.hidden = !crowns.length && !boosters.length && !this.run.shop && this.run.fights.length === 1 && !this.map.proto; // his own game starts with an empty one, for him to knock off
    const key = [...crowns.map((me) => me.id), '|', ...boosters].join();
    if (this.keepShelf) return; // a crown is about to be traded: until then the old one is there
    if (this.shelfKey !== key) { this.shelfKey = key; fillShelf(shelf, this.run); }
    paintSets(shelf, this.run, true);
    if (was !== shelf.hidden && this.fitted) this.refit();
    crowns.forEach((me, k) => { this.sign(k, signOf(this.run, me)); this.crownNode(k)?.classList.toggle('grabbed', this.view.away.has(me.id)); });
    const help = this.fight?.phase === 'play' && G.stuck(this.run) ? G.helpers(this.run) : [];
    for (const node of $$('[data-booster]', shelf)) node.classList.toggle('need', help.includes(Number(node.dataset.booster)));
  }
  /** The number on a crown's corner, and whether it is ready for the next pop or done for this fight. */
  sign(k, { text = '', ready = false, spent = false }) {
    const node = this.crownNode(k);
    const badge = node && $('.badge', node);
    if (!badge) return;
    if (badge.textContent !== String(text)) badge.textContent = text;
    node.classList.toggle('ready', !!ready);
    node.classList.toggle('spent', !!spent);
  }
  /** Lights up the crowns that would pay for the block in hand, where it is. */
  heat(list = []) {
    const key = list.join();
    if (this.hot === key) return;
    this.hot = key;
    for (const node of $$('[data-own]', this.node.shelf)) node.classList.toggle('hot', list.includes(Number(node.dataset.own)));
  }

  /** What a crown ('own2'), a booster ('boo0') or something around the board ('hearts') is about, in a panel over the board. Asking again, or for '', puts it away. */
  ask(key) {
    const { told, shelf } = this.node;
    const [, kind, k] = key.match(/^(own|boo)(\d+)$/) || [];
    const mine = kind && this.run?.[kind === 'own' ? 'crowns' : 'boosters'][k];
    let html = '';
    if (key !== this.asked) html = key === 'sets' ? setPanel(this.run) : !kind ? H.about(this, key) : !mine ? '' : kind === 'boo' ? K.boosterPanel(this, Number(k)) : this.crownPanel(mine);
    this.asked = html ? key : '';
    told.hidden = !html;
    for (const node of $$('.tile', shelf)) node.classList.toggle('on', !!html && !!kind && node.dataset[kind === 'own' ? 'own' : 'booster'] === k);
    $('.sets', shelf)?.classList.toggle('on', !!html && key === 'sets');
    if (!html) return;
    H.did(this, { sets: 'set', own: 'crown', boo: 'booster' }[kind || key] || 'ask');
    told.innerHTML = html;
    if (kind) bump($('.tile.on', shelf), 1.16);
  }
  crownPanel(me) {
    const def = G.CROWNS[me.id];
    const state = G.stateOf(me);
    if (!G.here(me)) return `<h3 class="fat">${def.name}</h3>${tagsOf(me.id)}<p>He put it on the board, and there it does nothing. <b class="k-k">Pop its line</b> to get it back!</p>`;
    return `<h3 class="fat">${def.name}</h3>${tagsOf(me.id)}<p>${words(def.text(me))}${state ? ` ${words(state)}` : ''}</p>${me.made > 0 ? `<small>It has made you ${fmt(me.made)} points.</small>` : ''}`;
  }

  paintHearts() {
    const { hearts } = this.node;
    const all = G.heartsOf(this.run);
    if (hearts.children.length !== all) { hearts.style.setProperty('--n', all); hearts.innerHTML = Array.from({ length: all }, () => heartSvg()).join(''); }
    [...hearts.children].forEach((node, i) => node.classList.toggle('lost', i >= this.view.hearts));
    hearts.setAttribute('aria-label', plural(this.view.hearts, 'heart'));
  }

  /** The bar of a level fills up. A boss's bars run empty, one after another. */
  paintBars() {
    const { view: v, foe } = this;
    [...this.node.bars.children].forEach((seg, k) => {
      const { size } = G.phaseOf(this.run, k);
      const left = k < v.bar ? 0 : k > v.bar ? size : v.left;
      if (C.paintDuo(this, seg, k)) return;
      seg.style.setProperty('--full', (100 * (foe.boss ? left : size - left)) / size);
      seg.classList.toggle('gone', !!foe.boss && k < v.bar);
      if (!foe.boss) $('span', seg).textContent = `${fmt(size - left)} / ${fmt(size)}`;
    });
  }

  /** Shows on the bar what the block in hand would be worth where it is. */
  peek(gain) {
    const { duo } = this.view;
    const ghost = duo && this.drag?.ghost;
    const key = ghost ? `${gain} ${ghost.cells}` : gain; // with two bars it matters what would pop
    if (this.peeked === key) return;
    this.peeked = key;
    for (const node of $$('.peek.on', this.node.bars)) node.classList.remove('on');
    const seg = gain && this.node.bars.children[this.view.bar];
    if (!seg || C.peekDuo(this, seg, gain)) return;
    const { size } = G.phaseOf(this.run, this.view.bar);
    const { left } = this.view;
    const part = Math.min(gain, left);
    const node = $('.peek', seg);
    node.style.left = `${(100 * (this.foe.boss ? left - part : size - left)) / size}%`;
    node.style.width = `${(100 * part) / size}%`;
    node.classList.add('on');
  }

  /** What the next pop is multiplied by, and how many blocks without a pop the combo survives. */
  paintCombo() {
    const { combo } = this.node;
    const { combo: n, lamps } = this.view;
    const row = $('.lamps', combo);
    const all = G.lampsOf(this.run);
    if (row.children.length !== all) row.innerHTML = '<i></i>'.repeat(all);
    const double = this.view.double || this.view.knock > 0 || this.view.lamp?.on === 'green';
    combo.classList.toggle('none', !n && !double && !this.view.midas && G.timesOf(this.run, 1) <= 1);
    combo.dataset.next = this.view.midas ? 'coins' : double ? 'x2' : '';
    combo.classList.toggle('steady', n > 0 && this.fight.phase === 'play' && G.brim(this.run));
    $('b', combo).textContent = times(G.timesOf(this.run, n + 1));
    [...row.children].forEach((lamp, i) => lamp.classList.toggle('on', i < lamps));
    P.paintHat(this);
    const wide = `${$('b', combo).textContent}|${combo.dataset.next}|${all}`;
    if (this.combed !== wide) { this.combed = wide; this.fitLine(); }
  }

  /** The board is getting full: it glows red, and the hearts beat. */
  paintDanger() {
    const { fight: f, view: v } = this;
    const full = v.board.filter(Boolean).length / this.map.cells.length;
    const bad = f.tray.filter((p, k) => p && !G.slotGoes(this.run, k)).length;
    this.root.classList.toggle('danger', f.phase === 'play' && (full >= 0.67 || (bad > 0 && full >= 0.51)));
  }

  /** From a combo of 5 the board glows, hotter as the combo grows, until the combo breaks. It glows golden while he is out, and red or green with Stoplight's lamp. */
  paintFever() {
    const { halo, view: v } = this;
    const on = (v.combo >= FEVER || v.knock > 0 || !!v.lamp || !!this.turn) && this.fight?.phase === 'play' && !!this.cell;
    const heat = !on ? -1 : v.knock ? 3 : this.turn ? 6 : v.lamp ? (v.lamp.on === 'red' ? 4 : 5) : v.combo >= 12 ? 2 : v.combo >= 8 ? 1 : 0;
    halo.classList.toggle('on', on);
    halo.classList.toggle('rainbow', heat === 2);
    if (!on) return;
    const key = `${this.fitted}|${heat}`;
    if (this.haloKey === key) return;
    this.haloKey = key;
    this.glow(halo, ['#ffd23a', '#ff7a1a', '#ff3d9a', '#fff0a0', '#ff2f4a', '#29e35a', '#a45cff'][heat], HALO);
  }

  /** The boss says something: for a moment the line has his words. */
  talk(line, ms = 1900, aloud = true) {
    if (!line || !this.foe.boss) return;
    if (D.isHim(this)) { D.say(this, line); return; }
    this.quote(line);
    if (aloud) sound.babble(line.split(' ').length);
    clearTimeout(this.talking);
    this.talking = setTimeout(() => this.hush(), ms);
  }
  quote(line) { this.words = line; this.paintLine(); }
  hush() {
    clearTimeout(this.talking);
    this.words = '';
    if (this.fight) this.paintLine();
    D.hush(this);
  }

  // ============================================================ drawing

  wake() { this.dirty = true; this.fx.wake(); }

  live(now) {
    return C.live(this, now) || R.live(this, now) || !!this.drag || !!this.grip || !!this.back || !!this.twist || !!this.swing || this.moving || !!this.lesson || this.anims.size > 0 || this.waves.length > 0 || !!this.aim || now < Math.max(0, ...this.view.born) + 520 || now < this.party || !!this.view.marks?.some((m) => now < (m.t0 || 0) + 450) || (D.isHim(this) && D.live(this, now));
  }

  frame(now) {
    if (this.root.hidden || this.run !== this.shown || !this.run?.fight || !this.cell) return false; // another run may be on its way
    if (this.dirty || this.live(now)) {
      G.see(this.map);
      this.dirty = false;
      this.sway(now);
      this.drawBoard(now);
      this.drawTray(now);
    }
    if (this.live(now)) return true;
    // Only the bulbs and the marks are moving: that takes no 60 pictures a second.
    const { combo, marks, frozen, tray, board, ripe, knock, lamp } = this.view;
    const busy = marks || ripe || knock || lamp || frozen.rows.length + frozen.cols.length > 0 || tray.some((p) => p?.hid || p?.tied || p?.held) || board.some((cell) => cell?.s === 'cat' || cell?.k === 'crown' || G.walks(cell)) || P.alive(this) || R.alive(this);
    if (!this.blink && (combo || busy)) this.blink = setTimeout(() => { this.blink = 0; this.wake(); }, busy ? 33 : this.pace());
    return false;
  }

  /**
   * What he has in store pulls at the board: it leans over, and comes back when that is done. And `near` says how soon
   * it comes. Both get there softly.
   */
  sway(now) {
    const { view: v, lean, swing, node: { wrap } } = this;
    const dt = clamp((now - (this.swayed ?? now)) / 1000, 0, 0.05);
    this.swayed = now;
    const near = v.marks ? clamp(1 - (v.need - 1) / Math.max(1, G.trayOf(this.run).place - 1), 0, 1) * (v.fuse > 1 ? 0.3 : 1) : 0;
    this.near += (near - this.near) * (1 - Math.exp(-dt * 7));
    this.moving = false;
    if (swing) { swing.at(clamp((now - swing.t0) * swing.q, 0, swing.ms)).forEach((x, k) => { lean[k] = x; lean.v[k] = 0; }); } else {
      const to = this.depth ? [0, 1, 1] : M.leanOf(this, now);
      for (let k = 0; k < 3; k++) {
        const far = to[k] - lean[k];
        if (calm() || (Math.abs(far) < 0.0005 && Math.abs(lean.v[k]) < 0.003)) { lean[k] = to[k]; lean.v[k] = 0; continue; }
        lean.v[k] += (far * 62 - lean.v[k] * 9) * dt; // like something hung up: it goes a little too far first
        lean[k] += lean.v[k] * dt;
        this.moving = true;
      }
    }
    this.hang(wrap);
  }
  /** Puts the board, and the glow around it, the way it leans. */
  hang(wrap) {
    const key = this.lean.map((x) => x.toFixed(4)).join();
    if (key === this.hung) return;
    this.hung = key;
    ['--lean', '--wide', '--high'].forEach((name, k) => wrap.style.setProperty(name, `${this.lean[k].toFixed(4)}${k ? '' : 'rad'}`));
  }
  /** Somebody takes the board and swings it around for `ms`. `at(ms)` says how it stands: [turned, wide, high]. */
  swingBy(ms, at) { this.swing = { t0: performance.now(), q: tempo.q, ms, at }; this.node.wrap.classList.add('swung'); this.wake(); }
  /** Then it hangs straight again, all at once. */
  unswing() { if (!this.swing) return; this.swing = null; this.node.wrap.classList.remove('swung'); Object.assign(this.lean, [0, 1, 1], { v: [0, 0, 0] }); this.hang(this.node.wrap); this.wake(); }

  pace() { return Math.max(80, 250 - this.view.combo * 26); }

  drawBulbs(now) {
    const { g, dpr, view: { combo } } = this;
    const own = M.lampsOf(this, now); // a boss may need them
    const party = now < this.party;
    const step = combo || party ? Math.floor(now / (party ? 90 : this.pace())) : 0;
    const r = 3.7 * dpr;
    this.bulbs.forEach(([x, y, upright], i) => {
      const lamp = D.lamp(this, i, now); // while he plays they are grey, or dark
      const his = own?.(x, y, upright);
      const on = lamp !== 'dark' && (his ? his.k > 0.12 : party || (combo >= 3 ? (i + step) % 2 === 0 : combo ? (i + step) % 3 === 0 : false));
      const color = his ? GLASS[his.hue][his.k > 0.6 ? 0 : 1] : party || combo >= 5 ? PAINT[(i + step) % 5].lite : combo >= 3 ? '#ffd23a' : '#fff3a0';
      if (on) {
        g.globalAlpha = his ? 0.62 * his.k : 0.5; g.fillStyle = his ? GLASS[his.hue][1] : color;
        g.beginPath(); g.arc(x, y, r * (his ? 2.4 : 1.9), 0, 7); g.fill();
        g.globalAlpha = 1;
      }
      g.fillStyle = INK; g.beginPath(); g.arc(x, y, r * 1.22, 0, 7); g.fill();
      const [glass, shine] = D.LAMPS[lamp];
      g.fillStyle = on ? color : glass; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      g.fillStyle = on ? '#fff' : shine; g.beginPath(); g.arc(x - r * 0.25, y - r * 0.3, r * 0.42, 0, 7); g.fill();
    });
  }

  drawBoard(now) {
    const { g, cell, pad, map, view: v } = this;
    const { width, height } = this.node.board;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.clearRect(0, 0, width, height);
    g.drawImage(this.plate, 0, 0);
    this.drawBulbs(now);
    this.waves = this.waves.filter((w) => now < w.t0 + 620);
    if (this.twist && now > this.twist.t0 + this.twist.dur) this.twist = null;
    const { twist } = this;
    if (twist) {
      // The whole board is still on its way round.
      const p = clamp((now - twist.t0) / twist.dur, 0, 1);
      const k = p * p * (3 - 2 * p);
      const [mx, my] = [pad + (cell * map.w) / 2, pad + (cell * map.h) / 2];
      g.translate(mx, my);
      if (twist.way === 'flip') g.scale(k * 2 - 1 || 0.001, 1 - 0.12 * Math.sin(Math.PI * p));
      else {
        // On its way round it gets smaller, so its corners stay on the screen.
        const a = (k - 1) * { quarter: Math.PI / 2, back: -Math.PI / 2, half: Math.PI }[twist.way];
        const [x, y] = [Math.abs(Math.cos(a)), Math.abs(Math.sin(a))];
        const s = Math.min(1, (map.w + 0.6) / (map.w * x + map.h * y), (map.h + 0.6) / (map.w * y + map.h * x));
        g.rotate(a); g.scale(s, s);
      }
      g.translate(-mx, -my);
    }

    const ghost = this.drag?.ghost;
    if (!twist) { N.floor(this, g, now); R.floor(this, g, now, ghost); }
    const crushed = new Set(ghost && [...ghost.crushed, ...ghost.under]); // a Slingshot smashes squares as well
    const melts = new Set(ghost && ghost.cells.filter((i) => v.board[i] && !crushed.has(i))); // and into its own color a block melts
    const nerves = twist || this.swing ? null : M.nerves(this, now, ghost);
    if (this.drag) this.drag.pale = ghost && nerves ? ghost.cells.map((i) => nerves.get(i)?.pale || 0) : null; // which of its squares would turn to stone there
    if (ghost) {
      const art = square(this.look({ c: this.drag.piece.c }), cell);
      const lit = ghost.lines.size > 0;
      for (const i of [...ghost.cells, ...ghost.twin]) {
        if (crushed.has(i)) continue;
        const [x, y] = [pad + G.colOf(i) * cell, pad + G.rowOf(i) * cell];
        g.globalAlpha = lit ? 0.9 : ghost.fall > 0 || ghost.slid ? 0.66 : 0.46; // far from the finger it has to be plain to see
        g.drawImage(art, x, y, cell, cell);
        R.onGhost(this, g, i, x, y, now, ghost);
        const pale = nerves?.get(i)?.pale;
        if (pale > 0) { g.globalAlpha = Math.min(1, pale * 1.3); g.drawImage(square(this.look(this.stoneAt()), cell), x, y, cell, cell); } // it would turn to stone here
        if (!lit) {
          g.globalAlpha = 0.75; g.strokeStyle = '#fff'; g.lineWidth = Math.max(1.5, cell * 0.045);
          g.beginPath(); g.roundRect(x + cell * 0.05, y + cell * 0.05, cell * 0.9, cell * 0.9, cell * 0.18); g.stroke();
        }
      }
      g.globalAlpha = 1;
    }

    const shaky = new Set([...(ghost?.breaks || []), ...(ghost?.cracks || []), ...crushed]);
    // Halfway around, the light on the squares changes sides: so it comes from above again when they hang still.
    const lit = this.swing?.turn && Math.abs(this.lean[0]) > Math.PI / 4 ? (-this.swing.turn * Math.PI) / 2 : 0;
    const up = P.lifted(this); // in the tweezers, or on its way out of them
    for (const i of map.cells) {
      if (i === up) continue;
      let a = this.anims.get(i);
      if (a && now >= a.t0 + a.dur) { this.anims.delete(i); a = null; }
      const what = (a?.was && now < a.t0 + a.dur * DOWN ? a.was : v.board[i]) || a?.cell;
      if (!what || what.s === 'cat' || G.isSafe(v.board[i]) || G.walks(what)) continue; // the cat, a safe and the King's men are drawn in one piece, over their squares
      const [r, c] = [G.rowOf(i), G.colOf(i)];
      const how = pose(a, now, i);
      const { fade } = how;
      let { sx, sy, dx, dy, spin, shine } = how;
      const nerve = nerves?.get(i);
      let over = 0;

      if (ghost?.lines.has(i)) {
        // A wave of the held block's color runs through every line it would finish.
        const q = 0.5 + 0.5 * Math.sin(now / 85 - (r + c) * 0.75);
        sx *= 1 + 0.06 * q; sy *= 1 + 0.06 * q;
        over = what.k ? 0 : 1;
        shine = Math.max(shine, 0.34 * q * q);
      }
      if (ghost?.bombed.has(i) || ghost?.blown.has(i)) { const q = 0.5 + 0.5 * Math.sin(now / 70 + i); sx *= 1 + 0.1 * q; sy *= 1 + 0.1 * q; shine = 0.45 * q; } // a Color Bomb would take this one along
      if (melts.has(i)) { const q = Math.sin(now / 95 + i); sx *= 1 + 0.08 * q; sy *= 1 - 0.08 * q; shine = Math.max(shine, 0.3 + 0.1 * q); } // jelly on jelly
      if (shaky.has(i)) { dx += Math.sin(now / 19 + i) * 0.045; dy += Math.cos(now / 23 + i * 2) * 0.03; } // this stone is about to go
      if (nerve) { dx += nerve.dx; dy += nerve.dy; spin += nerve.turn; }
      spin += lit;
      for (const w of this.waves) {
        const [ex, ey] = [c + 0.5 - w.x, r + 0.5 - w.y];
        const far = Math.hypot(ex, ey);
        const q = ((now - w.t0) / 1000) * 17 - far; // the push travels 17 squares a second
        if (far < 0.1 || q < 0 || q > 4) continue;
        const k = w.power * Math.exp(-q * 1.25 - far * 0.26) * Math.sin(q * 2.1);
        dx += (ex / far) * k; dy += (ey / far) * k;
      }

      const [w, h] = [cell * sx, cell * sy];
      const x = pad + (c + 0.5 + dx) * cell;
      let y = pad + (r + 0.5 + dy) * cell + ((1 - sy) * cell * (a?.kind === 'drop' ? 1 : 0)) / 2 - how.up * cell;
      if (spin) { g.save(); g.translate(x, y); g.rotate(spin); g.translate(-x, -y); }
      g.globalAlpha = fade;
      if (this.depth) {
        // In 3D every square is a little box: its front shows under it, and it stands up off the board.
        const wall = (high, color, alpha) => { g.globalAlpha = fade * alpha; g.fillStyle = color; g.beginPath(); g.roundRect(x - w / 2 + 1, y + h / 2 - high, w - 2, high, cell * 0.2); g.fill(); };
        wall(h, paintOf(paintOn(what)).deep, 1);
        wall(h * 0.45, '#000', 0.35);
        g.globalAlpha = fade;
        y -= cell * 0.17 * this.depth;
      }
      g.drawImage(square(this.look(what), cell), x - w / 2, y - h / 2, w, h);
      if (what.k === 'crown') M.drawCrown(g, what.id, x, y - h * 0.03, w * (0.84 + 0.04 * Math.sin(now / 260)));
      if (nerve?.pale > 0) { g.globalAlpha = fade * nerve.pale; g.drawImage(square(this.look(this.stoneAt()), cell), x - w / 2, y - h / 2, w, h); }
      if (over) { g.globalAlpha = over; g.drawImage(square(this.look({ c: this.drag.piece.c }), cell), x - w / 2, y - h / 2, w, h); }
      R.onSquare(this, g, what, i, x, y, w, h, now, ghost);
      if (shine > 0.01) {
        g.globalAlpha = Math.min(1, shine); g.fillStyle = '#fff';
        g.beginPath(); g.roundRect(x - w / 2 + 1, y - h / 2 + 1, Math.max(0, w - 2), Math.max(0, h - 2), cell * 0.2); g.fill();
      }
      g.globalAlpha = 1;
      if (spin) g.restore();
    }

    if (crushed.size) {
      // The block in hand would crush these: it shows over them.
      const art = square(this.look({ c: this.drag.piece.c }), cell);
      for (const i of crushed) {
        const [x, y] = [pad + G.colOf(i) * cell, pad + G.rowOf(i) * cell];
        g.globalAlpha = 0.5 + 0.2 * Math.sin(now / 70); g.drawImage(art, x, y, cell, cell);
        g.globalAlpha = 1; g.strokeStyle = '#ffe14a'; g.lineWidth = Math.max(2, cell * 0.07);
        g.beginPath(); g.roundRect(x + cell * 0.05, y + cell * 0.05, cell * 0.9, cell * 0.9, cell * 0.18); g.stroke();
      }
    }
    if (melts.size) {
      g.strokeStyle = '#fff'; g.lineWidth = Math.max(2, cell * 0.065);
      for (const i of melts) { g.globalAlpha = 0.7 + 0.3 * Math.sin(now / 95); g.beginPath(); g.roundRect(pad + G.colOf(i) * cell + cell * 0.06, pad + G.rowOf(i) * cell + cell * 0.06, cell * 0.88, cell * 0.88, cell * 0.24); g.stroke(); }
      g.globalAlpha = 1;
    }
    if (!twist) { N.over(this, g, now); R.over(this, g, now, ghost); }
    M.drawCats(this, g, now);
    M.drawMen(this, g, now, ghost);
    if (!twist) {
      R.top(this, g, now, ghost);
      L.draw(this, g, now);
      if (v.his) D.drawNext(this, g, now, ghost);
      if (v.fog) D.drawFog(this, g, now, ghost);
      M.drawFrozen(this, g, now);
      P.draw(this, g, now, ghost);
      M.drawMarks(this, g, now, ghost);
      if (!this.landing) M.drawMoves(this, g, now, ghost);
      C.draw(this, g, now, ghost);
      B.drawRipe(this, g, now);
      K.drawAim(this, g, now);
      C.drawReels(this, g, now);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
  }

  /** How somebody stands who walks over the board. `key`: his square, with an m before it. */
  pose(key, now) {
    const a = this.anims.get(key);
    const o = pose(a && now < a.t0 + a.dur ? a : null, now, 0);
    if (o) o.still = !!a;
    return o;
  }

  /** How big the squares of a block in the tray are: all alike, but in a crowded tray the small blocks may be a bit bigger. */
  traySize(piece = null) {
    const { width, height } = this.node.tray;
    const wide = this.slots > 3 ? 3 : 3.3;
    const fit = (w, h) => Math.min(((width / this.slots) * 0.88) / Math.max(wide, w), (height * 0.92) / Math.max(wide, h), this.cell * 0.72);
    const least = Math.min(fit(0, 0), ...this.view.tray.filter(Boolean).map((p) => fit(SHAPES[p.s].w, SHAPES[p.s].h)));
    return Math.floor(this.slots > 3 && piece ? Math.min(least * 1.4, fit(SHAPES[piece.s].w, SHAPES[piece.s].h)) : least);
  }

  drawTray(now) {
    const { tg: g, view: v, fight: f } = this;
    const { width, height } = this.node.tray;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, width, height);
    const slot = width / this.slots;
    const stones = v.board.some(isStone);
    R.onTray(this, g, slot, height);
    v.tray.forEach((piece, i) => {
      if (!piece || this.drag?.slot === i || this.back?.slot === i) return;
      const p = (now - (v.born[i] || 0)) / 480;
      if (p <= 0) return;
      const size = this.traySize(piece);
      const shape = SHAPES[piece.s];
      const k = spring(p);
      g.save();
      g.translate(slot * (i + 0.5), height / 2 - D.raise(this, now, i, height));
      g.rotate((1 - k) * (i % 2 ? 0.7 : -0.7));
      g.scale(k, k);
      if (this.aim?.tray) {
        // Choosing one of them: they all wave.
        const q = 1 + 0.05 * Math.sin(now / 150 + i);
        g.scale(q, q);
        g.beginPath(); g.roundRect(-slot * 0.46, -height * 0.47, slot * 0.92, height * 0.94, size * 0.6);
        g.fillStyle = 'rgba(255, 255, 255, .16)'; g.fill();
        g.strokeStyle = 'rgba(255, 255, 255, .75)'; g.lineWidth = Math.max(2, size * 0.08); g.stroke();
      }
      if (piece.want || R.wants(this, i)) { g.save(); M.drawWanted(this, g, now, slot, height); g.restore(); g.translate(Math.sin(now / 31) * size * 0.05, 0); g.rotate(Math.sin(now / 47) * 0.07); }
      if (piece.hid) { M.drawHidden(g, now, i, slot, height); g.restore(); return; }
      // A block that fits nowhere is dimmed.
      const fits = f.phase === 'won' || (f.phase !== 'lost' && this.goes(piece, i));
      const solid = fits ? 1 : 0.34;
      const [x, y] = [(-shape.w * size) / 2, (-shape.h * size) / 2];
      g.globalAlpha = solid * 0.26; g.fillStyle = INK;
      for (const [r, c] of shape.cells) { g.beginPath(); g.roundRect(x + c * size, y + r * size + size * 0.2, size, size, size * 0.2); g.fill(); }
      g.globalAlpha = solid;
      const art = square(this.look({ c: piece.c }), size);
      for (const [r, c] of shape.cells) g.drawImage(art, x + c * size, y + r * size, size, size);
      R.onBlock(this, g, piece, i, x, y, size, now, { wide: slot, high: height });
      if (stones && G.hammer(this.run, piece.s)) {
        // Big enough to crush stones
        const s = clamp(size * 0.95, 20 * this.dpr, 28 * this.dpr);
        const [cr, cc] = shape.cells.reduce((a, b) => (b[1] - b[0] > a[1] - a[0] ? b : a));
        g.globalAlpha = fits ? 1 : 0.6;
        g.drawImage(hammer(s), clamp(x + (cc + 1) * size - s * 0.55, -slot / 2, slot / 2 - s), clamp(y + cr * size - s * 0.45, -height / 2, height / 2 - s), s, s);
      }
      if (piece.tied) { g.globalAlpha = 1; M.drawTied(this, g, now, slot, height); }
      g.restore();
      g.globalAlpha = 1;
    });
    if (D.isHim(this)) D.drawFists(this, g, now, slot, height);
  }

  /** The block under the finger, or on its way to wherever it goes next. */
  drawHeld(g, now) {
    const draw = (slot, piece, x, y, size, tilt = 0, high = 1, pale = null) => {
      const shape = SHAPES[piece.s];
      const art = square(this.look({ c: piece.c }), size * this.fx.dpr);
      g.translate(x, y);
      g.rotate(tilt);
      const [left, top] = [(-shape.w * size) / 2, (-shape.h * size) / 2];
      g.globalAlpha = 0.28 * high; g.fillStyle = INK;
      for (const [r, c] of shape.cells) { g.beginPath(); g.roundRect(left + c * size + size * 0.08 * high, top + r * size + size * 0.34 * high, size, size, size * 0.2); g.fill(); }
      g.globalAlpha = 1;
      for (const [r, c] of shape.cells) g.drawImage(art, left + c * size, top + r * size, size, size);
      R.onBlock(this, g, piece, slot, left, top, size, now, { hand: true, sharp: this.fx.dpr });
      if (pale?.some(Boolean)) {
        const stone = square(this.look(this.stoneAt()), size * this.fx.dpr);
        shape.cells.forEach(([r, c], k) => { g.globalAlpha = pale[k]; g.drawImage(stone, left + c * size, top + r * size, size, size); });
        g.globalAlpha = 1;
      }
    };
    const { drag: d, back: b } = this;
    if (d) {
      const at = this.held(now);
      const dt = Math.max(0.001, (now - (d.seen || now - 16)) / 1000);
      const speed = (at.x - (d.lastX ?? at.x)) / dt;
      d.seen = now; d.lastX = at.x;
      d.tilt = (d.tilt || 0) + (clamp(speed * 0.00042, -0.24, 0.24) - (d.tilt || 0)) * Math.min(1, dt * 13);
      d.slip = (d.slip || 0) + ((d.over ? 1 : 0) - (d.slip || 0)) * Math.min(1, dt * 20);
      R.tether(this, g, now, at);
      draw(d.slot, d.piece, at.x, at.y, at.size, d.tilt, 1, d.pale);
    } else if (b) {
      const p = clamp((now - b.t0) / b.ms, 0, 1);
      const k = b.land || b.bin ? p * p : spring(p);
      if (p >= 1) { this.back = null; this.fx.held = null; if (b.slot >= G.KEPT) B.paintSide(this); this.wake(); return; }
      draw(b.slot, b.piece, b.x + (b.tx - b.x) * k, b.y + (b.ty - b.y) * k, Math.max(2, b.size + (b.tsize - b.size) * k), (b.tilt || 0) * (1 - p) + (b.bin ? p * 3 : 0), 1 - p);
    } else this.fx.held = null;
  }

  hold() { this.fx.held = (g, now) => this.drawHeld(g, now); this.wake(); }

  /** Where the held block is now, in page coordinates. `done`: where it is heading. */
  held(now = performance.now(), done = false) {
    const d = this.drag;
    const p = done ? 1 : clamp((now - d.t0) / 260, 0, 1);
    const k = spring(p);
    const small = d.small ?? this.traySize(d.piece) / this.dpr;
    const lift = d.touch ? (this.lift + (SHAPES[d.piece.s].h * this.css) / 2 + Math.max(0, d.startY - d.y) * REACH) * out(clamp(p * 2, 0, 1)) : 0;
    const at = { x: d.x, y: d.y - lift, size: small + (this.css - small) * k };
    if (done || !d.pocket || !d.slip) return at;
    // Over a pocket it slips in, to show how that looks.
    return { x: at.x + (d.pocket.x - at.x) * d.slip, y: at.y + (d.pocket.y - at.y) * d.slip, size: at.size + (d.pocket.size - at.size) * d.slip };
  }
  /** Where a block belongs that isn't on the board: its slot in the tray, or its place beside it. How big it is there comes last. */
  home(slot, piece) { return slot >= G.KEPT ? B.nest(this, slot, piece) : [...this.slotCenter(slot), this.traySize(piece) / this.dpr]; }

  // ============================================================ dragging

  /** A finger on a block of the tray, or on one beside it: then its `slot` is known. */
  grab(e, slot = null) {
    sound.unlock();
    if (this.drag || this.grip || !this.run || e.button > 0) return;
    const box = this.node.tray.getBoundingClientRect();
    const i = slot ?? clamp(Math.floor(((e.clientX - box.left) / box.width) * this.slots), 0, this.slots - 1);
    const beside = i >= G.KEPT;
    const [piece, seen] = [G.blockAt(this.fight, i), beside ? this.view.kept[i - G.KEPT] : this.view.tray[i]];
    if (this.fight.phase !== 'play' || this.fight.spin || !piece || !seen || seen.s !== piece.s || seen.c !== piece.c || this.map !== G.mapOf(this.run)) { this.hurry(); return; } // still being shown: a touch hurries it on
    e.preventDefault();
    const pocket = this.aim?.pocket ? this.aim : null; // a tap puts the block into it, but whoever drags the block wants it on the board
    if (pocket) this.setAim(null);
    if (this.aim) { if (this.aim.tray && !beside) this.choose(i); else sound.deny(); return; }
    if (this.fight.asks && !this.node.hues.hidden) { sound.deny(); bump(this.node.hues.firstElementChild, 1.06, 300); return; } // the color comes first
    if (piece.hid || piece.tied || piece.held) {
      // He has a hand on this one. A swap still works.
      sound.deny();
      buzz.go([10, 30, 10]);
      if (piece.held) D.tug(this, i);
      this.hint(piece.held ? 'He holds this one. Place another block first!' : piece.hid ? 'Hidden! Place another block to turn it over.' : this.actor.id === 'sweetheart' ? 'Tied up! Pop a line to free it.' : 'Chained! Pop a line to free it.', 2400);
      return;
    }
    this.back = null;
    this.drag = { slot: i, piece, x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, t0: performance.now(), touch: e.pointerType !== 'mouse', pointer: e.pointerId, moved: 0, ghost: null, stash: beside ? null : pocket };
    if (beside) {
      this.drag.small = this.home(i, piece)[2];
      try { this.node.side.setPointerCapture(e.pointerId); } catch { /* the finger is gone already */ } // its place may be drawn anew while it is in hand
      B.paintSide(this);
    }
    this.seq.speed = Math.max(2.6, this.speed || 1);
    sound.pick();
    buzz.go(8);
    this.hold();
  }

  /** A booster in hand, and a finger on the board: it goes where the finger lets go. */
  point(e) {
    sound.unlock();
    if (this.scene && this.seq.busy) { this.hurry(); return; }
    L.missed(this, true); // a tap on the gap is not how it works
    if (e.button > 0 || P.grip(this, e) || B.tapLine(this, e)) return;
    if (!this.aim?.can || this.aim.tray || e.button > 0) return;
    e.preventDefault();
    this.aim.finger = e.pointerId;
    this.pointAt(e);
  }
  pointAt(e) {
    const [bx, by] = this.toBoard(e.clientX, e.clientY);
    const [c, r] = [Math.floor((bx - FRAME) / this.css), Math.floor((by - FRAME) / this.css)];
    const at = r >= 0 && c >= 0 && c < this.map.w && this.map.on[G.at(r, c)] ? G.at(r, c) : -1;
    if (at !== this.aim.at) { this.aim.at = at; if (at >= 0) { sound.tease(1); buzz.go(5); } this.wake(); }
  }

  move(e) {
    if (this.aim && this.aim.finger === e.pointerId) { this.pointAt(e); return; }
    if (P.gripMove(this, e)) return;
    const d = this.drag;
    if (!d || e.pointerId !== d.pointer) return;
    d.x = e.clientX;
    d.y = e.clientY;
    d.moved = Math.max(d.moved, Math.hypot(d.x - d.startX, d.y - d.startY));
    this.aimGhost();
    this.wake();
  }

  /** Find the spot this block would land on. A near miss snaps to the closest fit. */
  aimGhost() {
    const d = this.drag;
    const old = d.ghost;
    d.ghost = null;
    d.apart = false;
    const over = B.pocketOver(this);
    if (over?.node !== d.over?.node) B.hover(this, over);
    const shape = SHAPES[d.piece.s];
    const { board } = this.fight;
    const lies = G.lies(this.run, d.piece, d.slot);
    const can = { ...lies, drop: false, slip: null }; // where blocks fall or slide, it may be let go anywhere there is room
    const home = d.touch && d.slot < G.KEPT && d.y >= this.slotCenter(d.slot)[1]; // the finger is back in the tray: so is the block, when it is let go
    if (d.moved > 6 && !over && !home && !this.swing) {
      const at = this.held(performance.now(), true);
      const [bx, by] = this.toBoard(at.x, at.y);
      const x = (bx - FRAME) / this.css - shape.w / 2;
      const high = (by - FRAME) / this.css - shape.h / 2;
      const y = lies.drop && high < 0 && high > -3 ? 0 : high; // from over the board it falls in
      const teach = L.on(this);
      let best = teach ? L.goal(this, x, y) : null;
      if (!teach) for (let r = Math.floor(y - 1); r <= y + 2; r++) {
        for (let c = Math.floor(x - 1); c <= x + 2; c++) {
          const far = Math.hypot(r - y, c - x);
          if (far < 1.15 && (!best || far < best.far) && G.fits(board, d.piece.s, r, c, can)) best = { r, c, far };
        }
      }
      if (lies.drop && !teach) {
        // Held over squares that are in its way, it lies on top of them. And then it falls as far as it can.
        for (const c of [Math.round(x), Math.round(x) + (x > Math.round(x) ? 1 : -1)]) if (!best && y < this.map.h - shape.h + 1) for (let r = Math.floor(y); r >= 0 && !best; r--) if (G.fits(board, d.piece.s, r, c, can)) best = { r, c };
        if (best) { const r = G.restOf(board, d.piece.s, best.r, best.c, lies.any); best = { r, c: best.c, fall: r - best.r }; }
      }
      if (lies.slip && best && !teach) { const [r, c] = G.glideTo(board, d.piece.s, best.r, best.c, lies.slip, lies.any); best = { r, c, slid: { r: best.r, c: best.c } }; } // on slime it goes on from there
      if (!best && lies.near) d.apart = [-1, 0, 1].some((a) => [-1, 0, 1].some((b) => G.fits(board, d.piece.s, Math.round(y) + a, Math.round(x) + b, { ...can, near: null }))); // there is room for it, but it has to touch the last one
      if (best) {
        if (old && old.r === best.r && old.c === best.c) { d.ghost = old; old.fall = best.fall; old.slid = best.slid; return; }
        const p = G.preview(this.run, d.slot, best.r, best.c);
        d.ghost = { ...p, r: best.r, c: best.c, fall: best.fall || 0, slid: best.slid, lines: new Set(p.lines), bombed: new Set(p.bombed), blown: new Set(p.blown), looted: new Set(p.looted) };
        R.think(this, d.ghost);
        if (d.ghost.n || (p.waits && !this.view.ripe)) { buzz.go(7); sound.tease(d.ghost.n || 1); }
      }
    }
    const { ghost } = d;
    this.peek(ghost ? ghost.gain + ghost.stones : 0);
    this.heat(ghost ? [...ghost.by.map((b) => b.k), ...ghost.extra.map((x) => this.own(x.by)), ...P.warm(this, ghost)] : []);
    P.wave(this, ghost);
    if (R.talks(this)) this.paintLine();
  }

  drop(e, cancelled = false) {
    if (this.aim && this.aim.finger === e.pointerId) {
      const { at } = this.aim;
      Object.assign(this.aim, { finger: null, at: -1 });
      if (at >= 0 && !cancelled) this.choose(at); else this.wake();
      return;
    }
    if (P.gripEnd(this, e, cancelled)) return;
    const d = this.drag;
    if (!d || e.pointerId !== d.pointer) return;
    sound.unlock();
    const at = this.held();
    const { slot, piece, ghost, tilt, over } = d;
    if (over) B.hover(this, null);
    this.drag = null;
    this.seq.speed = this.speed || 1;
    this.peek(0);
    this.heat();
    P.wave(this, null);
    R.letGo(this, slot, !cancelled && ghost);
    const go = (to) => { this.back = { piece, slot, ...at, tilt, t0: performance.now(), ...to }; this.hold(); };
    if (!cancelled && ghost) {
      const shape = SHAPES[piece.s];
      const [tx, ty] = this.fromBoard(FRAME + (ghost.c + shape.w / 2) * this.css, FRAME + (ghost.r + shape.h / 2) * this.css);
      this.landIn = 62 + (ghost.fall > 0 ? 30 + ghost.fall * 17 : 0) + R.slides(this, ghost);
      go({ tx, ty, tsize: this.css, ms: this.landIn, land: true });
      if (!L.on(this)) this.app.seen('drag');
      this.act(() => G.place(this.run, slot, ghost.r, ghost.c));
      return;
    }
    if (!cancelled && over && this.act(() => G.stash(this.run, slot, over.to))) {
      this.app.seen('set-juggle');
      go({ tx: over.x, ty: over.y, tsize: over.size, ms: 90, land: true });
      return;
    }
    const tap = d.moved < 9;
    if (tap && !cancelled && d.stash?.go(slot, at)) return;
    const [tx, ty, tsize] = this.home(slot, piece);
    if (tap && !cancelled && G.maySpin(this.run, slot) && SHAPES[piece.s].turned !== piece.s && this.act(() => G.turn(this.run, slot))) {
      // A Fidget Spinner: it goes back turned a quarter.
      const turned = G.blockAt(this.fight, slot);
      go({ piece: turned, tx, ty, tsize: this.home(slot, turned)[2], ms: 320, tilt: (tilt || 0) - Math.PI / 2 });
      return;
    }
    go({ tx, ty, tsize, ms: tap ? 260 : 380 });
    if (tap && slot >= G.KEPT) this.hint('It’s yours to keep. Drag it onto the board <b>whenever you like</b>!', 2400);
    if (!tap) sound.back();
    if (L.on(this)) L.missed(this, tap); else if (tap && !this.app.known.drag) this.hint('Press the block, hold it, and <b>drag it up</b> onto the board.');
  }

  // ============================================================ swaps

  /** The Swap button: the next block that is tapped gets traded. Pressing it again is a way out. */
  askSwap() {
    if (!this.run || this.drag || this.grip) return;
    if (this.aim?.swap) { this.setAim(null); return; }
    if (this.seq.busy) this.skip();
    if (this.fight?.phase !== 'play') return;
    if (this.fight.binned) { sound.deny(); this.hint('He threw your Swap away. It comes back with the next tray!', 2600); return; }
    if (!G.canSwap(this.run)) { sound.deny(); this.hint(G.has(this.run, 'magichat') ? 'No swaps left. But with a <b>combo</b> going, your Magic Hat has more!' : 'No swaps left in this fight.', 2200); return; }
    buzz.go(8);
    this.setAim({ name: 'Swap', ask: 'Tap the block to trade.', tray: true, swap: true, can: () => true, go: (slot) => this.trade(slot) });
  }

  /**
   * The next thing that is touched is what this is for: a block of the tray (`tray`), or a square of the board.
   * `can`: may it be this one? `go`: this one it is. Null puts it away.
   */
  setAim(aim) {
    this.aim = aim;
    const { bin, notice } = this.node;
    bin.classList.toggle('on', !!aim?.swap);
    notice.hidden = !aim;
    // It lies over whatever isn't needed: the tray, when the board is what counts.
    notice.classList.toggle('over', !!aim && !aim.tray);
    if (aim) notice.innerHTML = `<span><b>${aim.name}</b><small>${aim.ask}</small></span><button class="candy blue small" data-do="cancel"><span>Cancel</span></button>`;
    this.wake();
  }
  /** This one it is, if it can be. */
  choose(what) {
    const { aim } = this;
    if (!aim.can(what)) { sound.deny(); buzz.go([10, 30, 10]); this.wake(); return; }
    this.setAim(null);
    aim.go(what);
  }

  /** The block flies into the button, and a new one pops up. */
  trade(slot) {
    const piece = this.fight.tray[slot];
    const [x, y] = this.slotCenter(slot);
    const size = this.traySize(piece) / this.dpr;
    if (!this.act(() => G.swap(this.run, slot)) || piece.hid) return;
    const [tx, ty] = middle($('.pic', this.node.bin));
    this.back = { piece, slot: -1, x, y, size, tx, ty, tsize: 3, tilt: 0, t0: performance.now(), ms: 230, bin: true };
    this.hold();
  }

  // ============================================================ playing back a move

  /**
   * Make a move and animate it. `make` calls the rules and returns their events, or null if the move is not allowed.
   * Anything still being shown is finished first: the screen has to catch up before the rules move on.
   */
  act(make) {
    this.endFlights();
    this.seq.flush();
    C.steer(this);
    const events = make();
    if (!events) return false;
    C.hold(this, events);
    this.app.save(events);
    H.goOn(this);
    L.placed(this);
    this.paintLine();
    this.node.bin.classList.remove('need');
    this.play(events);
    return true;
  }

  play(events) {
    events.forEach((e, n) => { const next = events[n + 1]; if (this[`on_${e.t}`]) this[`on_${e.t}`](e, next); else (C.ON[e.t] || B.ON[e.t] || N.ON[e.t] || R.ON[e.t] || T.ON[e.t] || K.ON[e.t] || D.ON[e.t])?.(this, e, next); });
    this.seq.push(0, () => this.sync());
    this.wake();
  }

  /** The player is quicker than the show: straight to its end. */
  skip() {
    if (!this.seq.busy) return;
    this.endFlights();
    this.seq.flush();
    this.settled();
  }

  /** A touch while something is shown. What is told only once can't be missed by a finger that was still on its way. */
  hurry() { if (!this.scene || performance.now() > this.scene) this.skip(); }

  /** Everything has been shown. */
  settled() {
    this.wake();
    const { phase } = this.fight;
    if (phase === 'play') { if (this.fight.asks) B.askColor(this); else H.coach(this); return; }
    if (this.over || this.root.hidden) return;
    this.over = true;
    if (phase === 'won') this.app.won(); else if (phase === 'quit') this.app.quitted(); else this.app.lost();
  }

  /** One step of the show. All that it sets off runs at the show's speed, but for one that keeps its `own` time (demo.js). */
  step(ms, fn, own = typeof ms === 'function') { this.seq.push(ms, (fast) => { G.see(this.map); paced(own ? 1 : this.seq.speed, () => fn(fast)); this.wake(); }); }
  start(kind, i, dur, extra = {}) {
    if (GOING.has(kind) && G.walks(extra.cell)) { this.fling(i, extra.cell, extra.wait); return; }
    this.anims.set(i, { kind, t0: performance.now() + (extra.wait || 0) / tempo.q, dur: dur / tempo.q, spin: rnd(-0.6, 0.6), ...extra });
    this.wake();
  }
  /** A guard who gets struck flies off the board, turning, and a boss who sits there head over heels back into his picture. */
  fling(i, cell, wait = 0) {
    if (cell.k !== 'guard') {
      // Whatever hits one square of him hits all of him.
      const { board } = this.view;
      for (const k of this.map.cells) if (board[k]?.k === cell.k) board[k] = null;
      if (!this.leaving) { this.leaving = true; T.goHome(this, cell.k, this.outAt, true, wait); }
      return;
    }
    const { css: s, fx } = this;
    const [x, y] = this.spot(i);
    const side = x < innerWidth / 2 ? -1 : 1;
    const [vx, vy, turn, at] = [rnd(130, 240) * side, rnd(-520, -400), rnd(10, 14) * side, wait / 1000];
    fx.add({
      life: at + 0.95, q: tempo.q,
      draw(g, t) {
        const u = t - at;
        if (u < 0) { M.drawGuard(g, x, y + s * 0.43, s, cell.d); return; }
        g.globalAlpha = Math.min(1, (0.95 - u) * 5);
        g.translate(x + vx * u, y + vy * u + 1000 * u * u); g.rotate(turn * u);
        M.drawGuard(g, 0, s * 0.62, s, cell.d, { air: true });
      },
    }, true);
    fx.stars(x, y, 6, { power: 1.2, size: 17, five: true, colors: ['#ffe14a', '#fff'], wait });
    this.later(wait, () => { sound.clang(); buzz.go(16); });
  }
  /** Something flying over the page that a skip ends at once. */
  fly(p) {
    this.flights = this.flights.filter((x) => performance.now() < x.t0 + (x.life * 1000) / x.q);
    p.q = tempo.q;
    this.flights.push(this.fx.add(p, p.front));
    return p;
  }
  endFlights() {
    for (const p of this.flights) p.life = 0;
    this.flights = [];
    for (const id of this.musts) clearTimeout(id);
    this.musts.clear();
    this.leaving = false;
    if (this.fight?.phase !== 'won') { this.out = null; this.paintFace(); } // he may have been on his way
    this.unswing();
    D.hurry(this);
    this.fx.wake();
  }

  /** A kick to the whole board. */
  punch(power) {
    if (calm() || power <= 0 || this.shake <= 0) return;
    const p = Math.min(power, 12) * this.shake;
    const at = (x, y, s) => ({ transform: `translate(${x * p}px, ${y * p}px) scale(${1 + s * p * 0.006})` });
    move(this.node.wrap, [at(0, 0, 0), at(0.2, -0.5, 1), at(-0.9, 0.5, 0.8), at(0.8, -0.4, 0.5), at(-0.5, 0.3, 0.2), at(0, 0, 0)], { duration: 260 + p * 20, easing: 'ease-out' });
  }

  /** Where points go: a boss's face, or the bar of a level. */
  goalSpot() { return this.foe.boss ? this.faceSpot() : middle(this.node.bars); }
  /** Where he is. His last trick may have brought the King down onto the board. */
  faceSpot() {
    const boss = M.whoIsOut(this.view.board);
    const k = boss && M.OUT[boss.who].wide / 2;
    return boss ? this.fromBoard(FRAME + (G.colOf(boss.i) + k) * this.css, FRAME + (G.rowOf(boss.i) + k * 0.8) * this.css) : middle(this.node.face);
  }

  /** A number pops up, waits a moment and flies to where it counts. */
  throwNumber(gain, x, y, wait = 0) { this.throwSteps([[0, `+${fmt(gain)}`]], gain, x, y, wait); }
  /** The same for a number that adds up first: `steps` are [ms, text, hot]. */
  throwSteps(steps, gain, x, y, wait) {
    const [tx, ty] = this.goalSpot();
    const { size } = G.phaseOf(this.run, this.view.bar);
    const share = Math.min(1, gain / size);
    this.later(wait, () => {
      this.fx.tally(x, y, steps, tx, ty, {
        size: clamp(30 + share * 70, 34, 62), hold: 0.34, fly: 0.2,
        colors: this.foe.boss ? ['#fff', '#ffd9a0', '#ff8a3a'] : undefined,
        done: () => { if (!this.root.hidden) this.fx.stars(tx, ty, 6 + Math.round(share * 14), { power: 1.2 + share, size: 17, five: share > 0.3 }); },
      });
      this.later(steps[steps.length - 1][0] + 280, () => sound.fly());
    });
  }

  /** How long a pop takes to add up, in ms: a moment for each crown that helped, one for the combo, and one for all that doubles it. */
  adding(e) { return e.idle ? 0 : e.by.length * this.beat(e.by) + (e.times > 1 ? 130 : 0) + this.doubles(e).length * 190 + (e.cut ? 330 : 0); }
  /** Why a pop counts double, and then double again: he is out, his light is green, or the line was one that he was working on. */
  doubles({ knock, green, stolen }) { return [knock && ['Double!', '#ffe14a'], green && ['Green light!', '#7dff8a'], stolen && ['Stolen!', '#d9a6ff']].filter(Boolean); }
  beat(by) { return by.length > 3 ? 95 : 115; }
  /**
   * What a pop pays, added up where everyone can follow it: first the lines, then the crowns one after another, and at
   * last the combo multiplies it all.
   */
  addUp(e, x, y, wait) {
    if (!e.gain) return; // a Midas Touch pays coins instead
    const beat = this.beat(e.by);
    let sum = e.sum - e.by.reduce((s, b) => s + b.add, 0);
    let ms = 0;
    const steps = [[0, `+${fmt(sum)}`]];
    e.by.forEach((b, i) => {
      sum += b.add;
      ms += beat;
      steps.push([ms, `+${fmt(sum)}`]);
      this.later(wait + ms, () => { this.hop(b.k, `+${fmt(b.add)}`); sound.count(i * 2); });
    });
    const twice = this.doubles(e);
    let part = (e.gain + (e.cut || 0)) / 2 ** twice.length;
    if (e.times > 1) {
      ms += 130;
      steps.push([ms, `+${fmt(Math.round(part))}`, true]);
      this.later(wait + ms, () => { bump($('b', this.node.combo), 1.42, 300); sound.tile('times', 0); });
    }
    twice.forEach(([word, color], k) => {
      ms += 190;
      part *= 2;
      steps.push([ms, `+${fmt(Math.round(part))}`, true]);
      this.later(wait + ms, () => { this.fx.label(x, y + 36, word, { size: 23, colors: ['#fff', color], life: 0.8, rise: -8, tilt: -0.05 }); sound.tile('times', 1 + k); this.punch(4); });
    });
    if (e.cut) {
      // And Player 2 takes his part of it.
      ms += 330;
      steps.push([ms, `+${fmt(e.gain)}`]);
      this.later(wait + ms - 120, () => { this.fx.label(x, y + 34, `Player 2: -${fmt(e.cut)}`, { size: 21, colors: ['#ffffff', '#aab6d6'], life: 1, rise: -10, tilt: 0.05 }); sound.back(); });
    }
    this.throwSteps(steps, e.gain, x, y, wait);
  }

  /** A crown does something: it hops, and `text` pops up on it, small enough to stay clear of its neighbors. */
  hop(k, text = '', { colors = ['#fff', '#aee6ff', '#4fb8ff'], size = /[a-z]/i.test(text) ? 15 : 20, life = 0.7 } = {}) {
    const node = this.crownNode(k);
    if (!node || this.root.hidden) return;
    move(node, [{ transform: 'none' }, { transform: 'translateY(-8px) scale(1.24) rotate(-7deg)', offset: 0.32 }, { transform: 'translateY(2px) scale(1.06, .92)', offset: 0.72 }, { transform: 'none' }], { duration: 340 });
    const [x, y] = middle(node);
    this.fx.ring(x, y, node.offsetWidth * 0.4, node.offsetWidth * 0.85, { width: 6, life: 0.3 });
    if (text) this.fx.label(x, y + node.offsetHeight * 0.16, text, { size, colors, life, rise: 7, tilt: -0.05, max: node.offsetWidth * 1.4 });
  }
  /** Points that a crown pays by itself fly from it to where they count. */
  send({ k, add }) {
    const node = this.crownNode(k);
    if (!node || this.root.hidden) return;
    this.hop(k);
    const [x, y] = middle(node);
    const [tx, ty] = this.goalSpot();
    this.fx.number(x, y, `+${fmt(add)}`, tx, ty, { size: 24, wait: 0.24, fly: 0.2, colors: ['#fff', '#aee6ff', '#4fb8ff'] });
    sound.count(3);
  }

  on_start() {
    const picture = this.fight.board.slice();
    this.step(this.foe.boss ? 760 : 560, (fast) => {
      this.view.board = picture;
      this.node.face.style.opacity = this.guest === '' ? 0 : '';
      if (fast) return;
      F.enter(this);
      this.freshen(3400);
      // The board's picture falls into place, block by block.
      let k = 0;
      for (let r = this.map.h - 1; r >= 0; r--) for (const i of this.map.rows[r]) if (picture[i]) this.start('slide', i, 480, { rise: r + 2, wait: k++ * 13 });
      for (let n = 0; n < 5; n++) this.later(330 + n * 70, () => sound.land());
    });
    if (D.isHim(this)) D.comes(this);
  }

  on_deal(e) {
    this.step(e.small ? 380 : 190, (fast) => {
      const { view: v } = this;
      const now = performance.now();
      v.tray = e.tray.slice();
      v.born = e.tray.map((_, i) => (fast ? 0 : now + i * (e.tray.length > 3 ? 60 : 85)));
      v.need = e.need;
      v.wait = this.fight.marks ? 0 : this.fight.wait; // marks come with this very tray
      if (!this.fight.marks) this.paintLine();
      R.dealt(this, e, fast);
      if (fast) return;
      sound.deal();
      if (e.small) {
        const box = this.node.tray.getBoundingClientRect();
        if (this.app.known.heart) this.fx.label(box.left + box.width / 2, box.top - 2, `${COUNT[e.tray.length]} small blocks!`, { size: 24, colors: ['#fff', '#b8ff9a'], life: 1.4, rise: 10, wait: 160 });
      }
    });
  }

  on_mark(e) {
    this.step(300, (fast) => {
      const now = performance.now();
      this.landing = false;
      H.giveWay(this);
      this.view.marks = e.marks.map((m, k) => ({ ...m, t0: fast ? 0 : now + Math.min(k, 12) * 45 }));
      this.what = e.what; // its name for as long as it is on the board: while it lands, the rules are on to the next one
      this.view.moves = e.moves?.map((m) => ({ ...m })) || null;
      this.view.fuse = this.fight.fuse || 1;
      this.paintBin();
      this.view.tray = this.view.tray.map((p, k) => (p && this.fight.tray[k]?.want && this.fight.tray[k].s === p.s ? { ...p, want: this.fight.tray[k].want } : p));
      this.paintLine();
      if (fast) return;
      sound.mark();
      buzz.go([10, 50, 10]);
      F.taunt(this);
    });
  }
  /** These squares are gone, or free again: what was going to happen to them won't. */
  spare(cells) {
    const { marks } = this.view;
    const hit = (m) => G.PARTS[m.way] === 'pop' && cells.includes(m.i);
    for (const m of marks || []) if (hit(m) || (G.WHOLE.has(m.way) && marks.some((x) => x.g === m.g && hit(x)))) m.off = true;
  }

  /** These moves of his are off: they can't be read off the board, so the rules say so. */
  foil(list, fast) {
    for (const k of list || []) {
      const m = this.view.moves?.find((x) => x.k === k && !x.off);
      if (!m) continue;
      m.off = true;
      if (!fast) D.foiled(this, k);
    }
    if (!list?.length) return;
    this.paintBin();
    this.paintLine();
  }

  on_place(e, next) {
    this.crush = e.crushed; // a pop that comes with it may blow up more than its own stones
    this.shot = !!e.shot;
    const ms = this.landIn || 62;
    this.landIn = 0;
    this.step(ms, () => {
      const { view: v } = this;
      if (e.slot >= G.KEPT) { if (this.back) this.back.slot = -1; v.kept.splice(e.slot - G.KEPT, 1); B.paintSide(this); } else { v.tray[e.slot] = null; v.need--; }
      this.paintLine();
    });
    this.step(next?.t === 'pop' ? 80 : 40, (fast) => {
      const { view: v, fx, css } = this;
      const had = e.crushed.map((i) => v.board[i]);
      const smashed = (e.under || []).map((i) => [i, v.board[i]]);
      const own = [...e.cells, ...e.twin]; // it may land a second time, mirrored
      for (const i of e.crushed) v.board[i] = null; // stones that belong together go together, also where the block isn't
      for (const i of own) {
        v.board[i] = i === e.rock ? this.stoneAt() : { c: e.color };
        if (!fast) this.start('drop', i, 380);
      }
      const n = e.cells.length;
      const [c, r] = e.cells.reduce((s, i) => [s[0] + (G.colOf(i) + 0.5) / n, s[1] + (G.rowOf(i) + 0.5) / n], [0, 0]);
      this.from = { c, r, color: e.color };
      this.paintLine();
      if (fast) return;
      R.placed(this, e);
      this.waves.push({ x: c, y: r, t0: performance.now(), power: 0.1 + n * 0.035 + e.crushed.length * 0.1 });
      for (const i of own) fx.stars(...this.spot(i), 2, { power: 0.75, size: 10, colors: ['#fff', paintOf(e.color).hi], spread: css * 0.4 });
      if (e.twin.length) {
        const [tc, tr] = e.twin.reduce((s, i) => [s[0] + (G.colOf(i) + 0.5) / e.twin.length, s[1] + (G.rowOf(i) + 0.5) / e.twin.length], [0, 0]);
        this.waves.push({ x: tc, y: tr, t0: performance.now(), power: 0.1 + e.twin.length * 0.035 });
        for (const [x, y] of [[c, r], [tc, tr]]) fx.ring(...this.fromBoard(FRAME + x * css, FRAME + y * css), css * 0.6, css * 2.1, { width: 7, life: 0.36, color: paintOf(e.color).lite });
        this.later(75, () => sound.place(e.twin.length));
      }
      sound.place(n);
      buzz.go(12);
      for (const [i, cell] of smashed) fx.cubes(...this.spot(i), css, cell ? paintOn(cell) : 3, 5, 1.25);
      if (e.crushed.length) {
        e.crushed.forEach((i, k) => this.rubble(i, had[k]));
        const [x, y] = this.spot(e.crushed[0]);
        // A line that pops with it has words of its own, and so has a stone that blows up.
        if (!e.shot && !['pop', 'blast'].includes(next?.t)) fx.label(x, y - css * 0.6, 'Crush!', { size: 27, colors: ['#fff', '#ffc41c'], life: 0.9, rise: 26, tilt: -0.08 });
        sound.shatter(e.crushed.length + 2);
        this.punch(3 + e.crushed.length * 1.5);
        buzz.go([16, 20, 26]);
      }
      // A mark is covered: its stone is blocked.
      e.covered.forEach((i, k) => this.later(90 + k * 70, () => {
        const [x, y] = this.spot(i);
        fx.ring(x, y, css * 0.4, css * 1.05, { color: '#7dffa0', width: 8 });
        fx.stars(x, y, 6, { power: 0.9, size: 13, colors: ['#fff', '#b8ffcb', '#43e06a'] });
        if (k < 3) sound.cover();
      }));
    });
  }

  /** A stone goes to pieces. */
  rubble(i, cell = null, wait = 0) {
    const [x, y] = this.spot(i);
    this.fx.cubes(x, y, this.css * 0.9, cell?.s || -1, 6, 0.85, wait);
    this.fx.stars(x, y, 4, { power: 0.7, size: 13, colors: ['#eef1f8', '#c9d0e0', '#fff'], spread: this.css * 0.25, wait });
  }

  on_pop(e) {
    const { n } = e;
    const crushed = this.crush || [];
    this.crush = null;
    this.wordy = true;
    this.step((n >= 3 ? 690 : 600) + this.adding(e) + (e.blown?.length ? 120 : 0), (fast) => {
      const { view: v, css, fx } = this;
      const had = v.combo;
      v.combo = e.combo;
      v.lamps = G.lampsOf(this.run);
      v.double = v.midas = false;
      v.ripe = null; // a line that waited goes along
      // A square with gum on it stays: only the gum goes. And so does one that turns to stone.
      const stay = new Set([...e.freed, ...(e.looted || [])]);
      const gone = new Map([...e.cells, ...e.bombed, ...e.broke, ...e.blown].filter((i) => !stay.has(i)).map((i) => [i, v.board[i]]));
      const saves = (v.marks || []).filter((m) => e.saved.includes(m.i) && G.PARTS[m.way] === 'pop' && !m.off);
      const men = [...gone.values()].filter(G.walks);
      const sign = this.cheer || (e.stolen ? ['Stolen!', 'His block, your row'] : T.strikeOf(men));
      this.cheer = null;
      for (const i of gone.keys()) v.board[i] = null;
      for (const i of e.freed) if (v.board[i]) v.board[i] = { ...v.board[i], g: undefined };
      for (const i of e.cracked) if (v.board[i]) v.board[i] = { ...v.board[i], hp: v.board[i].hp - 1 };
      for (const m of saves) m.off = true;
      for (const m of v.moves || []) if (m.k === 'slam') m.ns = m.ns.filter((n) => !(m.way === 'row' ? e.rows : e.cols).includes(n)); // these don't shake any more
      this.foil(e.foiled, fast);
      const golden = N.popped(this, e);
      const splash = () => { for (const i of e.splash) if (v.board[i]) v.board[i] = { ...v.board[i], c: e.main }; };
      this.paintCombo();
      this.paintFever();
      this.paintLine();
      if (fast) { splash(); R.popped(this, e, gone, null, true); return; }
      bump($('b', this.node.combo), 1.24, 320);

      const from = this.from || this.middleOf({}, 3);
      const [ox, oy] = this.fromBoard(FRAME + from.c * css, FRAME + from.r * css);
      // The top left corner of the board, as if it stood straight around the place where this pop begins.
      const [left, top] = this.depth ? this.fromBoard(0, 0) : [ox - FRAME - from.c * css, oy - FRAME - from.r * css];
      const { lite } = paintOf(from.color);
      const hot = (way, k) => e.extra.find((x) => x.way === way && x.n === k);
      const tipped = new Map(e.extra.filter((x) => x.by === 'domino').flatMap(({ way, n: at }) => { const list = G.lineOf(way, at); const tip = (way === 'row' ? from.c : from.r) < list.length / 2 ? 1 : -1; return list.map((i, k) => [i, { flat: way === 'row', tip, wait: 110 + (tip > 0 ? k : list.length - 1 - k) * 32 }]); }));
      // A beam along each line, over a hole as well: it is one line.
      for (const [way, list] of [['row', e.rows], ['col', e.cols]]) for (const k of list) {
        const [a, b] = G.endsOf(way, G.lineOf(way, k));
        const [start, long, across] = [FRAME + a * css - 8, (b - a) * css + 16, FRAME + k * css];
        const color = e.idle ? '#7f8cc4' : golden.has(way + k) ? '#ffd23a' : hot(way, k) ? ({ domino: '#ffffff', bowling: '#9fb2ff' }[hot(way, k).by] || '#ff7a1a') : lite;
        if (this.depth) {
          // On a board that lies back a line is as wide as it looks there.
          const [[x0, y0], [x1, y1]] = way === 'row' ? [this.fromBoard(start, across + css / 2), this.fromBoard(start + long, across + css / 2)] : [this.fromBoard(across + css / 2, start), this.fromBoard(across + css / 2, start + long)];
          if (way === 'row') fx.beam(x0, y0 - css * 0.4, x1 - x0, css * 0.8, ox, oy, color); else fx.beam((x0 + x1) / 2 - css * 0.4, y0, css * 0.8, y1 - y0, ox, oy, color);
        } else if (way === 'row') fx.beam(left + start, top + across, long, css, ox, oy, color, 0, this.lean[0]); else fx.beam(left + across, top + start, css, long, ox, oy, color, 0, this.lean[0]);
      }
      fx.ring(ox, oy, css * 0.5, css * (2.4 + n), { width: 10 + n * 3, color: '#fff' });

      // The squares pop in a wave, from where the block landed.
      const rolled = P.rolled(e); // but where a Bowling Ball rolls, as soon as it gets to them
      const far = (i) => (rolled.has(G.rowOf(i)) ? (P.arrives(this, i) - 30) / 38 : Math.hypot(G.colOf(i) + 0.5 - from.c, G.rowOf(i) + 0.5 - from.r));
      const pops = e.cells.filter((i) => gone.get(i) && !isStone(gone.get(i))).map((i) => ({ i, wait: 30 + far(i) * 38 })).sort((a, b) => a.wait - b.wait);
      const many = pops.length > 20;
      const lift = v.combo >= FEVER ? Math.min(3, v.combo - FEVER + 1) : 0; // in a fever the notes climb higher
      pops.forEach(({ i, wait }, k) => {
        const cell = gone.get(i);
        const [x, y] = this.spot(i);
        if (G.walks(cell)) { this.fling(i, cell, wait); return; }
        const tips = tipped.get(i);
        if (tips) this.start('topple', i, 300, { cell, ...tips }); else this.start('pop', i, 210, { cell, wait });
        fx.cubes(x, y, css, cell ? paintOn(cell) : 3, many ? 3 : 4, 1 + Math.min(0.5, pops.length * 0.015), tips ? tips.wait + 220 : wait + 40);
        fx.stars(x, y, many ? 1 : 2, { size: 15, power: 1.1, wait: wait + 40 });
        if (!many || k % 2 === 0) this.later(wait + 30, () => sound.square(many ? k / 2 : k, lift));
      });
      for (const i of e.freed) {
        const [x, y] = this.spot(i);
        const wait = 30 + far(i) * 38;
        this.start('jelly', i, 420, { wait });
        fx.stars(x, y, 7, { power: 1, size: 13, colors: ['#ff8fd0', '#ffd0ec', '#fff'], spread: css * 0.3, wait });
        this.later(wait, () => sound.splat());
      }
      // What a boss was after went in time.
      saves.forEach((m, k) => { const [x, y] = this.spot(m.i); fx.ring(x, y, css * 0.4, css * 1.1, { color: '#7dffa0', width: 8, wait: 60 + far(m.i) * 38 }); if (k < 3) this.later(90 + k * 60, () => sound.cover()); });
      this.help(e, far, gone, splash);
      C.popped(this, e, gone, far);
      R.popped(this, e, gone, far, false);
      if (e.stolen && D.isHim(this)) D.robbed(this);
      // The stones right beside them break, or crack. A Gong reaches those farther away as well.
      const near = (i) => {
        const next = e.cells.filter((j) => Math.abs(G.rowOf(i) - G.rowOf(j)) + Math.abs(G.colOf(i) - G.colOf(j)) === 1);
        return next.length ? Math.min(...next.map((j) => 30 + far(j) * 38)) : 90 + far(i) * 34;
      };
      for (const i of e.broke) {
        if (G.isSafe(gone.get(i))) continue; // it stays in one piece until its door flies open
        const wait = near(i) + 70;
        this.start('pop', i, 200, { cell: gone.get(i), wait });
        this.rubble(i, gone.get(i), wait + 20);
      }
      const glass = e.glass || [];
      if (e.blown.length) B.blast(this, [...e.broke, ...crushed, ...glass], e.blown, (i) => gone.get(i), (i) => (e.broke.includes(i) ? near(i) + 70 : glass.includes(i) ? 30 + far(i) * 38 : 30), { glass, word: n < 3 && !glass.length && !e.broke.some((i) => e.cells.includes(i)) }); // a stone in the line itself: its word would hide the number
      for (const i of e.cracked) this.start('shudder', i, 420, { wait: near(i) + 60 });
      if (e.broke.length) this.later(120, () => { sound.shatter(e.broke.length); this.punch(2 + e.broke.length); });
      else if (e.cracked.length) this.later(120, () => sound.crack());

      this.shoutPop(e, left, top, sign);
      this.punch(1.5 + n * 1.7 + men.length);
      if (n >= 3) fx.flash(0.16 + n * 0.03);
      sound.lines(n);
      buzz.go(n >= 3 ? [20, 20, 30] : 18);

      if (e.combo >= FEVER && had < FEVER) {
        const [cx, cy] = middle(this.node.combo);
        fx.label(cx - 6, cy + 52, 'Fever!', { size: 34, colors: ['#fff6b0', '#ff7a1a'], life: 1.1, rise: 8, tilt: -0.08, wait: 160 });
        fx.stars(cx, cy, 10, { power: 1.1, size: 16, five: true, colors: PAINT.map((p) => p.lite) });
        sound.fever();
        buzz.go([14, 24, 14]);
      }
    });
  }

  /** What some crowns do to the board when lines pop: a Volcano Kit, a Double Scoop, a Color Bomb and a Chameleon. */
  help(e, far, gone, splash) {
    const { css, fx } = this;
    byPop(this, e);
    P.byPop(this, e, far, gone);
    if (e.extra.some(({ by }) => by === 'slinky')) { this.hop(this.own('slinky'), 'Tags along!', { colors: ['#fff', '#b8ff9a', '#4fd35c'] }); sound.swat(); }
    const hot = e.extra.filter(({ by }) => by === 'volcano');
    if (hot.length) {
      this.hop(this.own('volcano'), 'Erupts!', { colors: ['#fff6b0', '#ff7a1a'] });
      sound.fire();
      this.punch(5);
      for (const { way, n } of hot) {
        for (const i of G.lineOf(way, n)) {
          const [x, y] = this.spot(i);
          fx.fire(x - css * 0.35, y + css * 0.4, css * 0.7, { life: 0.42, rate: 15, size: css * 0.95, wait: far(i) * 30 });
        }
      }
    }
    const more = { colors: ['#fff', '#ffc1e6', '#ff7ac6'] };
    if (e.outer) this.hop(this.own('pictureframe'), `+${plural(e.outer, 'line')}`, more);
    if (e.n > e.rows.length + e.cols.length * (this.map.tall || 1) + G.worthOf(e.areas) + (e.outer || 0)) this.hop(this.own('scoops'), '+1 line', more);
    const rolls = new Set(e.how?.along);
    for (const i of rolls) this.start('pop', i, 170, { cell: gone.get(i), wait: 20 });
    const bombed = e.bombed.filter((i) => !rolls.has(i));
    if (bombed.length) {
      const { lite } = paintOf(e.main);
      for (const i of bombed) {
        const [x, y] = this.spot(i);
        const wait = 150 + far(i) * 30;
        this.start('pop', i, 270, { cell: gone.get(i), wait });
        fx.ring(x, y, css * 0.2, css, { color: lite, width: 9, wait });
        fx.cubes(x, y, css, e.main, 4, 1.15, wait + 40);
      }
      this.later(170, () => { sound.splat(); this.punch(3); });
    }
    if (e.splash.length) {
      this.must(250, () => {
        splash();
        const { lite } = paintOf(e.main);
        for (const i of e.splash) {
          const [x, y] = this.spot(i);
          this.start('jelly', i, 460);
          fx.stars(x, y, 2, { power: 0.6, size: 13, colors: [lite, '#fff'], spread: css * 0.3 });
        }
        sound.splash();
      });
    }
  }

  /** The words of a pop, where they hide the fewest squares, and its number. `strike`: it had some of the King's guards in it. */
  shoutPop(e, left, top, strike = null) {
    const { css, fx, map } = this;
    const { n, rows, cols } = e;
    const area = rows.length + cols.length ? null : e.areas?.flat(); // no line, but squares that pop like one
    const mean = (at) => area.reduce((s, i) => s + at(i) + 0.5, 0) / area.length;
    const mid = rows.length ? rows.reduce((s, r) => s + r + 0.5, 0) / rows.length : area ? mean(G.rowOf) : clamp(this.from?.r ?? map.h / 2, 2, map.h - 2);
    const combo = e.combo > 1;
    const [name, ...hues] = SHOUT[Math.min(n, 5)];
    const [color, pale] = strike ? SHOUT[5].slice(1) : hues;
    const word = !strike ? `${name}!` : n > 1 && strike[0] === 'Strike!' ? `${name} strike!` : strike[0];
    const middleX = left + FRAME + (map.w / 2) * css;
    const colX = cols.length && !rows.length ? left + FRAME + (cols.reduce((s, c) => s + c + 0.5, 0) / cols.length) * css : area ? left + FRAME + mean(G.colOf) * css : middleX;
    let y = top + FRAME + mid * css;
    const nine = area && n > 1 && area.length === 9 ? G.rowOf(Math.min(...area)) : -1; // the words keep clear of a full 3 by 3 square: it has a show of its own
    if (e.idle) fx.label(middleX, y, 'Not golden!', { size: 27, colors: ['#ffffff', '#a9b8ee'], life: 1, rise: 16, wait: 60 }); // it clears squares and keeps the combo, but that is all
    else if (n > 1 || strike) {
      const size = Math.min(34 + n * 5 + (strike ? 6 : 0), 58, innerWidth / ((word.length - 1) * 0.95));
      if (nine >= 0) y += css * (nine > 1 ? -1.55 : 2.95);
      else y = clamp(y, top + FRAME + 2.2 * css, top + FRAME + (map.h - 3) * css);
      const level = this.run.patterns[e.pattern];
      const sub = strike ? strike[1] : map.tall && cols.length ? `A column counts as ${map.tall}` : e.plus ? `Level ${level}: +${fmt(e.plus)}` : '';
      this.shout = fx.boom(middleX, y - css * 0.7, word, { color, lite: pale, size, life: 0.8 + n * 0.08 + (strike ? 0.15 : 0), wait: 50, sub });
      if (nine >= 0) this.addUp(e, colX, top + FRAME + mid * css, 90);
      else this.addUp(e, middleX, Math.max(y + css * 1.05, y - css * 0.7 + below(size, sub)), 90);
    } else this.addUp(e, colX, y, 40);
    if (!combo) return;
    // COMBO! goes on the edge of the board away from the popping rows, with what it multiplies by.
    const h = clamp(innerWidth * 0.1, 30, 46);
    const py = mid < map.h / 2 ? top + FRAME * 2 + map.h * css - 6 : top + 6;
    const text = times(e.times);
    if (PIC.combo) {
      const w = h * (PIC.combo.width / PIC.combo.height);
      fx.pic(middleX - 26, py, PIC.combo, { height: h, life: 1.05, tilt: -0.06, wait: 110, rise: 6 });
      fx.label(middleX - 26 + w / 2 + 28, py + h * 0.05, text, { size: Math.round(h * 0.72), colors: ['#fff6b0', '#ffc41c'], life: 0.98, rise: 6, tilt: 0.08, wait: 220 });
    } else fx.label(middleX, py, `Combo ${text}`, { size: 30, colors: ['#fff6b0', '#ffc41c'], life: 1, rise: 6, wait: 110 });
  }

  /** The points arrive. Those that crowns pay by themselves come from the crowns. */
  on_hit(e) {
    if (e.from !== 'pop' && e.by.length) this.step(330, (fast) => { if (!fast) e.by.forEach((b, i) => this.later(i * 70, () => this.send(b))); });
    this.step(e.left ? 130 : 240, (fast) => {
      const { view: v } = this;
      const { size } = G.phaseOf(this.run, e.bar);
      v.bar = e.bar;
      v.left = e.left;
      if (e.duo && v.duo) v.duo.left = e.duo;
      this.paintBars();
      if (fast) return;
      if (this.foe.boss) F.hurt(this, e.gain / size);
      else { bump(this.node.bars, 1.04, 260); sound.slam(e.gain / size); }
    });
  }

  on_bar(e) {
    this.step(1000, (fast) => {
      const { view: v } = this;
      v.marks = v.moves = null;
      v.knock = 0;
      this.daze();
      if (!v.party) v.frozen = { rows: [], cols: [] }; // at a party they wait on
      this.crumble(e.stones, fast);
      v.bar = e.bar;
      v.left = e.left;
      C.renew(this);
      if (fast) { this.paintBars(); return; }
      this.root.classList.toggle('angry', v.bar === this.foe.phases.length - 1);
      this.freshen(this.foe.phases[e.bar].shout ? 5200 : 3400); // what the next bar brings
      this.later(420, () => this.paintBars());
      F.broke(this, e);
    });
  }

  /** Stones fall apart, all at once or nearly. */
  crumble(list, fast, wait = 0) {
    const { view: v } = this;
    list.forEach((i, k) => {
      const cell = v.board[i];
      v.board[i] = null;
      if (fast || !cell) return;
      this.start('crumble', i, 420, { cell, wait: wait + k * 22 });
      if (!G.walks(cell)) this.rubble(i, cell, wait + 210 + k * 22);
    });
    R.gone(this);
    if (!fast && list.length) this.later(wait + 200, () => sound.shatter(list.length));
  }

  on_sweep() {
    this.step(720, (fast) => {
      if (fast) return;
      const { fx } = this;
      const [x, y] = this.center();
      const h = Math.min(124, innerWidth * 0.3);
      if (this.shout) this.shout.life = 0; // one sign at a time
      if (PIC.sweep) fx.pic(x, y - 14, PIC.sweep, { height: h, life: 1.5, tilt: -0.05 });
      else fx.boom(x, y, 'Clean sweep!', { color: '#1eb2ff', lite: '#a8ecff', size: 40, life: 1.4 });
      this.throwNumber(G.SWEEP, x, y + h * 0.6, 170);
      this.party = performance.now() + 1300;
      fx.confetti(54);
      fx.flash(0.25);
      this.punch(7);
      sound.allClear();
      buzz.go([20, 30, 20, 30, 50]);
    });
  }

  on_miss(e) { this.step(0, () => { this.view.lamps = e.lamps; this.paintCombo(); }); }

  /** A crown has grown for good. */
  on_grow(e) {
    this.step(0, (fast) => {
      this.sign(e.k, { text: `+${e.up}` });
      if (fast) return;
      this.hop(e.k, 'Grows!', { colors: ['#fff', '#b8ff9a', '#4fd35c'] });
      bump($('.badge', this.crownNode(e.k) || this.node.shelf), 1.7, 420);
      sound.grow();
    });
  }

  /** A crown does its work without paying for it. */
  on_help(e) { (HELPS[e.id] || P.HELPS[e.id])?.(this, e); }
  on_roll(e) { rolls(this, e); }

  /** A Fidget Spinner turns a block of the tray. The way back to its slot is drawn by `drop`. */
  on_turn(e) {
    this.step(0, (fast) => {
      if (e.slot >= G.KEPT) this.view.kept[e.slot - G.KEPT] = e.piece; else this.view.tray[e.slot] = e.piece;
      if (fast) return;
      sound.flip(0);
      buzz.go(8);
    });
  }

  on_cold(e) {
    this.step(0, (fast) => {
      const had = this.view.combo;
      Object.assign(this.view, { combo: e.keep || 0, lamps: 0 });
      this.paintCombo();
      this.paintFever();
      if (fast || had < 2 || e.keep) return;
      const [x, y] = middle(this.node.combo);
      this.fx.label(x - 6, y + 30, e.combo >= FEVER ? 'Fever over' : 'Combo lost', { size: 21, colors: ['#e3e9ff', '#9fb0ea'], rise: -14, life: 0.95 });
      sound.back();
    });
  }

  /** The attack lands. How it gets there is up to whose attack it is. */
  on_land(e, next) {
    this.step(0, (fast) => { this.snare = P.trapped(this); this.landing = true; if (!fast && !e.perfect) F.attacks(this); });
    T.land(this, e);
    if (!e.perfect || next?.t === 'knock') return; // that has a show of its own
    this.step(0, (fast) => { if (!fast) F.blocked(this); });
    this.step(640, (fast) => {
      if (fast) return;
      const [x, y] = this.center();
      const size = Math.min(44, innerWidth / 9);
      this.fx.boom(x, y - this.css * 0.6, 'All blocked!', { color: '#2fc94d', lite: '#b8ff9a', size, life: 1.05 });
      this.throwNumber(G.BLOCKED, x, Math.max(y + this.css * 1.1, y - this.css * 0.6 + below(size)), 80);
      sound.level(2);
      buzz.go([14, 30, 14]);
    });
  }

  /** Nothing fits, but there is a swap or a booster left. */
  on_tight() { this.step(0, (fast) => { if (!fast) { sound.deny(); buzz.go([20, 40, 20]); } }); }

  on_swap(e) {
    this.step(190, () => { this.view.tray[e.slot] = null; });
    this.step(260, (fast) => {
      const { view: v } = this;
      v.tray[e.slot] = e.piece;
      v.swaps = e.swaps;
      this.foil(e.foiled, fast);
      v.born[e.slot] = fast ? 0 : performance.now();
      this.node.swaps.textContent = e.swaps;
      if (fast) return;
      const [x, y] = this.slotCenter(e.slot);
      this.fx.ring(x, y, 8, 54, { width: 10 });
      this.fx.stars(x, y, 9, { power: 1.1 });
      bump(this.node.bin, 1.2);
      sound.swap();
      buzz.go(14);
      // Two crowns live from swaps: one grows, the other is ready for the next pop.
      this.run.crowns.forEach(({ id }, k) => { if (id === 'shuffler') this.hop(k, `+${G.N.shuffle}`, { colors: ['#fff', '#b8ff9a', '#4fd35c'] }); else if (id === 'pins') this.hop(k); });
    });
  }

  /** No room and no swap: a heart is gone. The biggest thing that can go wrong, so it is hard to miss. */
  on_heart(e) {
    this.step(620, (fast) => {
      if (fast) return;
      // First the board says no.
      this.view.board.forEach((cell, i) => { if (cell) this.start('shudder', i, 520, { wait: (G.rowOf(i) + G.colOf(i)) * 8 }); });
      this.fx.boom(...this.center(), 'No room!', { color: '#fb3b50', lite: '#ff9aa8', size: Math.min(58, innerWidth / 6.4), life: 1.5 });
      sound.deny();
      buzz.go([40, 40, 40]);
      this.root.classList.add('danger');
    });
    this.step(e.hearts ? 780 : 900, (fast) => {
      const { view: v, fx } = this;
      v.hearts = e.hearts;
      v.marks = v.moves = null;
      this.hurt = { stones: e.stones.length };
      if (fast) { this.paintHearts(); this.crumble(e.stones, true); return; }
      const node = this.node.hearts.children[e.hearts];
      const [x, y] = middle(node);
      move(node, [{ transform: 'none' }, { transform: 'scale(1.9) rotate(-9deg)', offset: 0.35 }, { transform: 'scale(2) rotate(9deg)', offset: 0.55 }, { transform: 'scale(.7)', offset: 0.75 }, { transform: 'none' }], { duration: 620, easing: 'ease-out' });
      this.later(320, () => {
        this.paintHearts();
        fx.cubes(x, y, 34, 0, 16, 1.15);
        fx.ring(x, y, 12, 130, { color: '#ff5a6e', width: 14, life: 0.5 });
        fx.stars(x, y, 10, { power: 1.4, colors: ['#fff', '#ff8a9e', '#fb3b50'] });
        fx.flash(0.42, '#ff2038', 0.5);
        sound.ouch();
        this.punch(11);
        buzz.go([60, 50, 90]);
        const [mx, my] = this.center();
        fx.label(mx, my + Math.max(this.css * 1.75, below(Math.min(58, innerWidth / 6.4))), e.hearts ? `${plural(e.hearts, 'heart')} left` : 'No hearts left', { size: 31, colors: ['#fff', '#ffb3bd'], life: 1.35, rise: 8, wait: 40 });
      });
      this.crumble(e.stones, false, 430);
      this.paintLine();
      F.gloat(this);
    });
  }

  on_lost() {
    if (D.isHim(this)) { D.wins(this); return; }
    this.step(1150, (fast) => {
      const { board } = this.view;
      if (!fast) {
        board.forEach((cell, i) => { if (cell) this.start('fall', i, 900, { wait: (this.map.h - 1 - G.rowOf(i)) * 60 + rnd(0, 120), cell }); });
        sound.lose();
      }
      board.fill(null);
      this.root.classList.remove('danger');
      if (!fast) F.wins(this);
    });
  }

  on_won(e) {
    const { boss } = this.foe;
    this.healed = e.healed;
    if (this.map.proto) { D.undone(this, e); return; }
    this.step(D.isHim(this) ? D.BYE : boss ? 2150 : 1500, (fast) => {
      const { view: v, fx } = this;
      v.marks = v.moves = null;
      v.knock = 0;
      this.daze();
      v.frozen = { rows: [], cols: [] };
      v.bar = this.foe.phases.length;
      v.left = 0;
      this.crumble(e.stones, fast);
      this.root.classList.remove('danger', 'angry');
      this.node.bars.classList.toggle('done', !boss);
      this.paintBars();
      this.paintLine();
      if (!e.healed) v.hearts = e.hearts;
      if (fast) { v.hearts = e.hearts; this.paintHearts(); F.beaten(this, e, true); return; }
      const now = performance.now();
      this.party = now + 2600;
      v.board.forEach((cell, i) => { if (cell) this.start('hop', i, 520, { wait: 200 + (this.map.h - 1 - G.rowOf(i) + G.colOf(i)) * 42 }); });
      fx.confetti(110);
      fx.flash(0.35);
      this.punch(9);
      sound.goal();
      buzz.go([30, 40, 30, 40, 80]);
      if (boss) F.beaten(this, e, false);
      else {
        bump(this.node.bars, 1.06, 380);
        fx.boom(...this.center(), 'Bar full!', { color: '#ffb31a', lite: '#fff6a8', size: Math.min(66, innerWidth / 6), life: 1.45 });
      }
    });
  }

  // ============================================================ hints

  /** A hint on the white card beside the boss. It goes with the next move, or after `ms`. */
  hint(html, ms = 0) {
    this.tip = html;
    this.reading = null;
    this.paintTip();
    if (ms) this.later(ms, () => { if (this.tip === html) { this.tip = null; this.paintTip(); } });
  }
}
