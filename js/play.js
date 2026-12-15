// The board screen: dragging shapes, and playing back what the engine says happened.
//
// The engine finishes a move at once and returns events. This file keeps its own copy of
// what is on screen (`view`) and walks it through those events, so the rules never wait
// for an animation and an animation can always be skipped.
import * as E from './engine.js';
import { PAINT, drawCat, drawShape, tileSprite } from './art.js';
import { DAYS, PATTERN, SLOTS, SUPPLY, TOOL, fmtTimes } from './content.js';
import { FX } from './fx.js';
import { icon } from './icons.js';
import { SHAPES } from './shapes.js';
import { buzz, sound } from './sound.js';
import { meta, saveMeta } from './store.js';
import { $, bump, coins, deg, fillShelf, fmt, fmtFire, patronTile, toast } from './ui.js';

const PLATE = 6;            // space around the grid, in CSS pixels
const LIFT = 58;            // gap between a finger and the shape above it
const REACH = 0.24;         // the shape travels this much further than the finger, going up

const ease = (p) => 1 - (1 - p) ** 3;
const overshoot = (p) => 1 + 2.4 * (p - 1) ** 3 + 1.4 * (p - 1) ** 2;
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

/** Runs steps one after another, each followed by a pause. */
class Sequence {
  constructor(done) {
    this.steps = [];
    this.busy = false;
    this.speed = 1;
    this.done = done;
  }

  push(ms, fn) {
    this.steps.push([ms, fn]);
    if (!this.busy) this.next();
  }

  next() {
    const step = this.steps.shift();
    if (!step) {
      this.busy = false;
      this.done();
      return;
    }
    this.busy = true;
    step[1](false);
    this.timer = setTimeout(() => this.next(), step[0] / this.speed);
  }

  /** Jump to the end: every remaining step runs now, with few effects or none. */
  flush() {
    clearTimeout(this.timer);
    const rest = this.steps;
    this.steps = [];
    this.busy = false;
    for (const [, fn] of rest) fn(true);
  }

  clear() {
    clearTimeout(this.timer);
    this.steps = [];
    this.busy = false;
  }
}

export class Play {
  constructor(app) {
    this.app = app;
    this.root = $('#play');
    this.node = Object.fromEntries(['day', 'slot', 'coins', 'heat', 'target', 'fill', 'quirk', 'sum', 'call', 'eq', 'clay', 'fire', 'shelf', 'wrap', 'board', 'rack', 'tray', 'notice', 'bin', 'tosses', 'trays', 'bag', 'left', 'menu'].map((id) => [id, $(`#${id}`)]));
    this.g = this.node.board.getContext('2d');
    this.tg = this.node.tray.getContext('2d');
    this.fx = new FX($('#fx'));
    this.plate = document.createElement('canvas');
    this.seq = new Sequence(() => this.settled());
    this.anims = new Map();
    this.turn = null;
    this.drag = null;
    this.back = null;
    this.aim = null;
    this.running = false;
    this.view = { board: Array(E.CELLS).fill(null), cat: -1, tray: [], heat: 0, coins: 0, streak: 0, grace: 3, no: 0, max: 8, tosses: 0, left: 0, hot: new Set(), dealt: 0 };

    this.node.menu.innerHTML = `<span class="ui">${icon('menu')}</span>`;
    $('.pic', this.node.bin).innerHTML = icon('bin');
    $('.pic', this.node.bag).innerHTML = icon('bag');

    this.node.tray.addEventListener('pointerdown', (e) => this.grab(e));
    this.node.board.addEventListener('pointerdown', (e) => this.aimAt(e, true));
    window.addEventListener('pointermove', (e) => (this.aim ? this.aimAt(e) : this.move(e)));
    window.addEventListener('pointerup', (e) => (this.aim ? this.aimDone(e) : this.drop(e)));
    window.addEventListener('pointercancel', (e) => this.drop(e, true));
    this.node.bin.addEventListener('click', () => toast(this.run.firing.tosses > 0 ? 'Drag a shape here to swap it for a new one.' : 'No tosses left this firing.'));
    this.loop = this.loop.bind(this);
  }

  // ============================================================ screen state

  /** Show a run as it is now, with no animation. */
  enter(run) {
    this.run = run;
    this.seq.clear();
    this.anims.clear();
    this.fx.clear();
    this.turn = this.drag = this.back = this.aim = null;
    this.node.notice.hidden = true;
    this.node.day.textContent = DAYS[(run.day - 1) % 7];
    this.node.slot.textContent = run.day > 7 ? `${SLOTS[run.slot]}, day ${run.day}` : SLOTS[run.slot];
    const { quirks } = run.firing;
    this.node.quirk.hidden = !quirks.length;
    if (quirks.length) this.node.quirk.innerHTML = `${patronTile(run.patron.id)}<span><b>${E.patronName(run.patron)}</b> ${E.patronLines(run.patron).join(' ')}</span>`;
    this.sync();
    this.layout();
  }

  /** Copy the engine's state to the screen. */
  sync() {
    const { run, view: v } = this;
    const f = run.firing;
    v.board = f.board.map((cell) => (cell ? { ...cell } : null));
    v.hot.clear();
    v.cat = f.cat;
    v.tray = [...f.tray];
    v.streak = f.streak;
    v.grace = f.grace || E.graceSize(run);
    v.no = f.trayNo;
    v.max = f.trayMax;
    v.tosses = f.tosses;
    v.left = f.deck.length;
    v.coins = run.coins;
    this.setHeat(f.heat);
    this.paintHud();
    this.idleCall();
    this.paintShelf();
    this.wake();
  }

  paintHud() {
    const { node: n, view: v, run } = this;
    const f = run.firing;
    n.coins.innerHTML = coins(v.coins);
    n.tosses.textContent = v.tosses;
    n.bin.classList.toggle('none', v.tosses <= 0);
    n.left.textContent = v.left;
    if (f.over && run.phase === 'play') {
      const spare = f.trayMax - f.trayNo;
      n.trays.innerHTML = `<button class="btn" data-do="seal">Seal now${spare ? ` +${spare}` : ''}</button>`;
    } else {
      const pips = v.max <= 14 ? `<span class="pips">${Array.from({ length: v.max }, (_, i) => `<i class="${i + 1 < v.no ? 'used' : i + 1 === v.no ? 'now' : ''}"></i>`).join('')}</span>` : '';
      n.trays.innerHTML = `<span>Tray ${Math.max(1, v.no)} of ${v.max || 8}</span>${pips}`;
    }
    n.target.textContent = deg(f.over ? f.target * 2 : f.target);
    n.target.previousSibling.textContent = f.over ? 'Overkiln ' : 'Target ';
  }

  paintShelf() {
    fillShelf(this.node.shelf, this.run);
    if (this.hintText && !this.run.tools.length) {
      const p = document.createElement('div');
      p.className = 'hint';
      p.textContent = this.hintText;
      this.node.shelf.append(p);
    }
  }

  setHeat(heat, animate = false) {
    const f = this.run.firing;
    const from = this.view.heat;
    this.view.heat = heat;
    const full = f.over ? clamp((heat - f.target) / f.target, 0, 1) : clamp(heat / f.target, 0, 1);
    this.node.fill.style.setProperty('--full', `${(full * 100).toFixed(1)}%`);
    this.glow(this.run.phase === 'ready' ? 0 : f.over ? 0.78 + full * 0.22 : full * 0.78);
    cancelAnimationFrame(this.counting);
    if (!animate || from === heat) { this.node.heat.textContent = deg(heat); return; }
    const t0 = performance.now();
    const tick = (now) => {
      const p = clamp((now - t0) / 420, 0, 1);
      this.node.heat.textContent = deg(from + (heat - from) * ease(p));
      if (p < 1) this.counting = requestAnimationFrame(tick);
    };
    this.counting = requestAnimationFrame(tick);
    bump(this.node.heat, 1.08);
  }

  glow(level) {
    document.documentElement.style.setProperty('--heat', level.toFixed(3));
    this.level = level;
    sound.fire(this.root.hidden ? 0 : 0.08 + level * 0.92);
    this.paintPlate();
  }

  setEq(clay, fire, on = true) {
    this.node.clay.textContent = fmt(clay);
    this.node.fire.textContent = fmtFire(fire);
    this.node.eq.style.opacity = on ? 1 : 0.5;
  }

  idleCall() {
    const { view: v, run } = this;
    const lights = `<span class="embers">${Array.from({ length: E.graceSize(run) }, (_, i) => `<i class="${v.streak && i < v.grace ? 'on' : ''}"></i>`).join('')}</span>`;
    this.node.call.innerHTML = v.streak
      ? `Streak ${v.streak}<small>${lights} +${fmt(v.streak * E.streakStep(run))} Fire next</small>`
      : `No streak<small>${lights} Clear a line</small>`;
    this.setEq(0, 0, false);
  }

  setCall(title, small = '') {
    this.node.call.innerHTML = `${title}<small>${small}</small>`;
  }

  // ============================================================ sizes

  /** Shrinks everything around the board when the board would otherwise be narrower than the screen. */
  makeRoom() {
    const { classList } = document.documentElement;
    const { wrap } = this.node;
    classList.remove('short', 'tiny');
    if (wrap.clientHeight < wrap.clientWidth - 4) classList.add('short');
    if (wrap.clientHeight < wrap.clientWidth * 0.78) classList.add('tiny');
  }

  layout() {
    if (this.root.hidden) return;
    this.makeRoom();
    this.fx.resize();
    this.fx.dirty = true;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const { wrap, board, rack, tray } = this.node;
    const room = Math.min(wrap.clientWidth, wrap.clientHeight);
    this.dpr = dpr;
    this.pad = Math.round(PLATE * dpr);
    this.cell = Math.max(8, Math.floor((room * dpr - this.pad * 2) / 8));
    const size = this.cell * 8 + this.pad * 2;
    board.width = board.height = size;
    board.style.width = board.style.height = `${size / dpr}px`;
    tray.width = Math.round(rack.clientWidth * dpr);
    tray.height = Math.round(rack.clientHeight * dpr);
    this.css = this.cell / dpr;
    this.paintPlate();
    this.wake();
  }

  /** The empty board. It warms up with the kiln. */
  paintPlate() {
    if (!this.cell) return;
    const { plate, cell, pad, dpr } = this;
    const size = cell * 8 + pad * 2;
    plate.width = plate.height = size;
    const g = plate.getContext('2d');
    const heat = this.level || 0;
    g.fillStyle = '#0c1215';
    g.beginPath(); g.roundRect(0, 0, size, size, 13 * dpr); g.fill();
    const gap = Math.max(1, Math.round(cell * 0.035));
    for (let i = 0; i < E.CELLS; i++) {
      const r = E.rowOf(i);
      const warm = heat * (0.25 + (0.75 * (r + 1)) / 8);
      g.fillStyle = `rgb(${Math.round(30 + warm * 62)}, ${Math.round(43 - warm * 2)}, ${Math.round(51 - warm * 16)})`;
      g.beginPath();
      g.roundRect(pad + E.colOf(i) * cell + gap, pad + r * cell + gap, cell - gap * 2, cell - gap * 2, cell * 0.13);
      g.fill();
    }
    this.wake();
  }

  /** Middle of a board cell, in page coordinates. */
  spot(i) {
    const box = this.node.board.getBoundingClientRect();
    return [box.left + this.pad / this.dpr + (E.colOf(i) + 0.5) * this.css, box.top + this.pad / this.dpr + (E.rowOf(i) + 0.5) * this.css];
  }

  cellAt(x, y) {
    const box = this.node.board.getBoundingClientRect();
    const c = Math.floor((x - box.left - this.pad / this.dpr) / this.css);
    const r = Math.floor((y - box.top - this.pad / this.dpr) / this.css);
    return r < 0 || c < 0 || r > 7 || c > 7 ? -1 : E.at(r, c);
  }

  // ============================================================ drawing

  wake() {
    this.dirty = true;
    if (this.running || this.root.hidden) return;
    this.running = true;
    this.last = performance.now();
    requestAnimationFrame(this.loop);
  }

  loop(now) {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.dirty = false;
    try {
      if (!this.root.hidden) {
        this.drawBoard(now);
        this.drawTray(now);
      }
      const held = this.drag || this.back;
      this.fx.frame(dt, held ? (g) => this.drawHeld(g, now) : null);
    } catch (err) {
      setTimeout(() => { throw err; }); // report it, but never let one bad frame stop the drawing
    }
    const more = this.dirty || this.drag || this.back || this.aim || this.anims.size || this.turn || this.fx.busy || this.fx.dirty || this.seq.busy || now < this.view.dealt + 500;
    if (more) requestAnimationFrame(this.loop);
    else this.running = false;
  }

  drawBoard(now) {
    const { g, cell, pad, view: v } = this;
    const { width } = this.node.board;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, width, width);
    g.drawImage(this.plate, 0, 0);

    const ghost = this.drag?.ghost;
    const pulse = 0.5 + 0.5 * Math.sin(now / 95);
    const flash = (i, alpha, color = '#ffe6a3') => {
      g.globalAlpha = alpha;
      g.fillStyle = color;
      g.beginPath();
      g.roundRect(pad + E.colOf(i) * cell + 1, pad + E.rowOf(i) * cell + 1, cell - 2, cell - 2, cell * 0.14);
      g.fill();
      g.globalAlpha = 1;
    };

    if (this.turn) {
      const p = clamp((now - this.turn) / 420, 0, 1);
      g.translate(width / 2, width / 2);
      g.rotate((-Math.PI / 2) * (1 - ease(p)));
      g.translate(-width / 2, -width / 2);
      if (p >= 1) this.turn = null;
    }

    for (let i = 0; i < E.CELLS; i++) {
      const a = this.anims.get(i);
      const tile = v.board[i] || a?.cell;
      if (!tile) { if (a && now > a.t0 + a.dur) this.anims.delete(i); continue; }
      let scale = 1;
      let alpha = 1;
      let shine = v.hot.has(i) ? 0.5 : 0;
      if (a) {
        const p = (now - a.t0) / a.dur;
        if (p >= 1) {
          this.anims.delete(i);
          if (!v.board[i]) continue;
        } else if (p < 0) {
          if (a.kind === 'sprout') continue;
        } else if (a.kind === 'drop') { scale = 1 + 0.13 * (1 - p) ** 2; shine = 0.55 * (1 - p); }
        else if (a.kind === 'fire') { scale = 1 + 0.17 * Math.sin(Math.PI * p); shine = 0.95 - 0.45 * p; }
        else if (a.kind === 'gone') { scale = 1 + 0.28 * p; alpha = 1 - p; shine = 0.9; }
        else if (a.kind === 'sprout') scale = Math.max(0, overshoot(p));
        else if (a.kind === 'dip') shine = 0.8 * (1 - p);
      }
      const x = pad + E.colOf(i) * cell + (cell * (1 - scale)) / 2;
      const y = pad + E.rowOf(i) * cell + (cell * (1 - scale)) / 2;
      g.globalAlpha = alpha;
      g.drawImage(tileSprite(tile, cell), x, y, cell * scale, cell * scale);
      if (shine > 0) {
        g.globalAlpha = alpha * shine;
        g.fillStyle = '#fff0c4';
        g.beginPath(); g.roundRect(x + 1, y + 1, cell * scale - 2, cell * scale - 2, cell * 0.14); g.fill();
      }
      g.globalAlpha = 1;
    }

    if (ghost) {
      const piece = this.drag.piece;
      const sprite = tileSprite({ c: piece.color, g: piece.glaze }, cell);
      g.globalAlpha = ghost.lines.size ? 0.8 : 0.52;
      for (const i of ghost.cells) g.drawImage(sprite, pad + E.colOf(i) * cell, pad + E.rowOf(i) * cell, cell, cell);
      g.globalAlpha = 1;
      for (const i of ghost.lines) flash(i, 0.3 + pulse * 0.24);
    }
    if (v.cat >= 0) drawCat(g, pad + E.colOf(v.cat) * cell, pad + E.rowOf(v.cat) * cell, cell, now);

    if (this.aim) {
      for (const i of this.aim.cells) flash(i, 0.34 + pulse * 0.2, this.aim.ok ? '#ffe6a3' : '#e64b2f');
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
  }

  traySize() {
    const n = Math.max(1, this.view.tray.length || 3);
    let wide = 3.4;
    let tall = 3.4;
    for (const id of this.view.tray) {
      const piece = id != null && E.pieceOf(this.run, id);
      if (!piece) continue;
      wide = Math.max(wide, SHAPES[piece.shape].w);
      tall = Math.max(tall, SHAPES[piece.shape].h);
    }
    const { width, height } = this.node.tray;
    return Math.floor(Math.min((width / n) * 0.9 / wide, (height * 0.94) / tall, this.cell * 0.68));
  }

  drawTray(now) {
    const { tg: g, view: v, run, dpr } = this;
    const { width, height } = this.node.tray;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, width, height);
    const n = v.tray.length;
    if (!n) return;
    const size = this.traySize();
    const slot = width / n;
    const masked = E.hasQuirk(run, 'masked');
    const first = v.tray.findIndex((id) => id != null);
    const picking = this.aim?.def.target === 'shape';
    v.tray.forEach((id, i) => {
      if (id == null || this.drag?.slot === i || this.back?.slot === i) return;
      const p = clamp((now - v.dealt - i * 60) / 260, 0, 1);
      if (p <= 0) return;
      const x = slot * (i + 0.5);
      const y = height / 2 + (1 - ease(p)) * 46 * dpr;
      g.globalAlpha = p;
      if (masked && i !== first) {
        const s = Math.min(slot * 0.5, height * 0.5);
        g.fillStyle = '#2d2030';
        g.beginPath(); g.roundRect(x - s / 2, y - s / 2, s, s, s * 0.14); g.fill();
        g.fillStyle = '#dcb5d5';
        g.font = `${s * 0.55}px "Overkiln Display"`;
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText('?', x, y + s * 0.03);
      } else {
        const piece = E.pieceOf(run, id);
        if (!piece) return;
        const shape = SHAPES[piece.shape];
        // A shape that fits nowhere is dimmed.
        if (run.phase === 'play' && !this.seq.busy && !E.fitsAnywhere(run.firing.board, shape)) g.globalAlpha = p * 0.36;
        if (picking) {
          g.fillStyle = `rgba(255,217,138,${0.12 + 0.08 * Math.sin(now / 120)})`;
          g.beginPath(); g.roundRect(slot * i + 4 * dpr, 2 * dpr, slot - 8 * dpr, height - 4 * dpr, 10 * dpr); g.fill();
        }
        drawShape(g, piece, x - (shape.w * size) / 2, y - (shape.h * size) / 2, size);
      }
      g.globalAlpha = 1;
    });
  }

  /** The shape under the finger, or on its way back to the tray or into the bin. */
  drawHeld(g, now) {
    const sprite = (piece, x, y, size, alpha = 1) => {
      const shape = SHAPES[piece.shape];
      const px = tileSprite({ c: piece.color, g: piece.glaze }, size * this.fx.dpr);
      const left = x - (shape.w * size) / 2;
      const top = y - (shape.h * size) / 2;
      g.globalAlpha = alpha * 0.32;
      g.fillStyle = '#05080a';
      for (const [r, c] of shape.cells) g.fillRect(left + c * size + size * 0.06, top + r * size + size * 0.2, size, size);
      g.globalAlpha = alpha;
      for (const [r, c] of shape.cells) g.drawImage(px, left + c * size, top + r * size, size, size);
      g.globalAlpha = 1;
    };
    if (this.drag) {
      const at = this.held(now);
      sprite(this.drag.piece, at.x, at.y, at.size);
    } else if (this.back) {
      const b = this.back;
      const p = clamp((now - b.t0) / b.ms, 0, 1);
      const k = ease(p);
      if (p >= 1) { this.back = null; this.wake(); return; }
      sprite(b.piece, b.x + (b.tx - b.x) * k, b.y + (b.ty - b.y) * k, Math.max(2, b.size + (b.tsize - b.size) * k), b.fade ? 1 - p * 0.6 : 1);
    }
  }

  /** Where the held shape is now, in page coordinates. */
  held(now = performance.now()) {
    const d = this.drag;
    const k = ease(clamp((now - d.t0) / 110, 0, 1));
    const shape = SHAPES[d.piece.shape];
    const small = this.traySize() / this.dpr;
    const size = small + (this.css - small) * k;
    const lift = d.touch && !d.overBin ? (LIFT + (shape.h * this.css) / 2 + Math.max(0, d.startY - d.y) * REACH) * k : 0;
    return { x: d.x, y: d.y - lift, size };
  }

  slotCenter(i) {
    const box = this.node.tray.getBoundingClientRect();
    return [box.left + (box.width / this.view.tray.length) * (i + 0.5), box.top + box.height / 2];
  }

  // ============================================================ dragging

  slotAt(e) {
    const box = this.node.tray.getBoundingClientRect();
    const n = this.view.tray.length;
    return n ? clamp(Math.floor(((e.clientX - box.left) / box.width) * n), 0, n - 1) : -1;
  }

  grab(e) {
    sound.unlock();
    if (this.drag || !this.run || e.button > 0) return;
    const i = this.slotAt(e);
    if (i < 0) return;
    if (this.aim) {
      if (this.aim.def.target === 'shape' && this.view.tray[i] != null) this.useSupply(this.aim.i, i);
      return;
    }
    const id = this.run.firing.tray[i];
    if (id == null || this.view.tray[i] !== id) { this.seq.speed = 4; return; }
    if (!E.canPlay(this.run, i)) {
      if (this.run.phase === 'play') toast('The Masked Guest makes you play them in order.');
      return;
    }
    e.preventDefault();
    this.drag = { slot: i, piece: E.pieceOf(this.run, id), x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, t0: performance.now(), touch: e.pointerType !== 'mouse', pointer: e.pointerId, moved: 0, ghost: null, overBin: false };
    this.seq.speed = 3;
    if (this.run.firing.tosses > 0) this.node.bin.classList.add('open');
    sound.pick();
    buzz.go(6);
    this.wake();
  }

  move(e) {
    const d = this.drag;
    if (!d || e.pointerId !== d.pointer) return;
    d.x = e.clientX;
    d.y = e.clientY;
    d.moved = Math.max(d.moved, Math.hypot(d.x - d.startX, d.y - d.startY));
    const box = this.node.bin.getBoundingClientRect();
    const over = this.run.firing.tosses > 0 && d.moved > 12 && d.x < box.right + 10 && d.x > box.left - 20 && d.y > box.top - 12;
    if (over !== d.overBin) {
      d.overBin = over;
      this.node.bin.classList.toggle('over', over);
      if (over) buzz.go(10);
    }
    this.aimGhost();
    this.wake();
  }

  /** Find the spot this shape would land on. A near miss snaps to the closest fit. */
  aimGhost() {
    const d = this.drag;
    const old = d.ghost;
    d.ghost = null;
    const shape = SHAPES[d.piece.shape];
    const { board } = this.run.firing;
    if (!d.overBin && d.moved > 6) {
      const at = this.held(d.t0 + 1000);
      const box = this.node.board.getBoundingClientRect();
      const x = (at.x - box.left - this.pad / this.dpr) / this.css - shape.w / 2;
      const y = (at.y - box.top - this.pad / this.dpr) / this.css - shape.h / 2;
      let best = null;
      for (let r = Math.floor(y - 1); r <= y + 2; r++) {
        for (let c = Math.floor(x - 1); c <= x + 2; c++) {
          const far = Math.hypot(r - y, c - x);
          if (far < 1.15 && (!best || far < best.far) && E.fits(board, shape, r, c)) best = { r, c, far };
        }
      }
      if (best) {
        if (old && old.r === best.r && old.c === best.c) { d.ghost = old; return; }
        const { rows, cols, pattern } = E.previewLines(this.run, d.slot, best.r, best.c);
        const lines = new Set();
        for (const r of rows) for (let k = 0; k < 8; k++) lines.add(E.at(r, k));
        for (const c of cols) for (let k = 0; k < 8; k++) lines.add(E.at(k, c));
        d.ghost = { r: best.r, c: best.c, cells: shape.cells.map(([y2, x2]) => E.at(best.r + y2, best.c + x2)), lines, pattern };
        if (lines.size && !this.seq.busy) buzz.go(5);
      }
    }
    if (this.seq.busy || old?.pattern === d.ghost?.pattern) return;
    if (d.ghost?.pattern) {
      const { id, name } = d.ghost.pattern;
      const value = E.patternValue(this.run, id);
      this.setCall(name, `Level ${E.hasQuirk(this.run, 'critic') ? 1 : E.patternLevel(this.run, id)}`);
      this.setEq(value.clay, value.fire + this.view.streak * E.streakStep(this.run));
    } else this.idleCall();
  }

  drop(e, cancelled = false) {
    sound.unlock();
    const d = this.drag;
    if (!d || (e && e.pointerId !== d.pointer)) return;
    this.node.bin.classList.remove('open', 'over');
    const at = this.held();
    const { slot, piece, ghost } = d;
    this.drag = null;
    this.seq.speed = 1;

    if (!cancelled && d.overBin) {
      const box = this.node.bin.getBoundingClientRect();
      this.back = { piece, slot: -1, ...at, tx: box.left + box.width * 0.3, ty: box.top + box.height / 2, tsize: 3, t0: performance.now(), ms: 170, fade: true };
      this.act(() => E.toss(this.run, slot));
      return;
    }
    if (!cancelled && ghost) {
      this.act(() => E.place(this.run, slot, ghost.r, ghost.c));
      return;
    }
    const tap = !cancelled && d.moved < 9 && performance.now() - d.t0 < 400;
    if (tap && E.hasTool(this.run, 'wheel') && this.act(() => E.rotate(this.run, slot))) return;
    const [tx, ty] = this.slotCenter(slot);
    this.back = { piece, slot, ...at, tx, ty, tsize: this.traySize() / this.dpr, t0: performance.now(), ms: tap ? 90 : 150 };
    if (!tap) sound.back();
    if (this.seq.busy) { this.wake(); return; }
    this.idleCall();
    this.settled(); // the last animation may have ended while the shape was in hand
  }

  // ============================================================ supplies that need a target

  startAim(i) {
    const def = SUPPLY[this.run.supplies[i]];
    this.aim = { i, def, cells: [], cell: -1, ok: true };
    this.showNotice(`<p><b>${def.name}</b>${def.ask}</p><button class="btn dark small" data-do="cancelAim">Cancel</button>`, def.target === 'shape');
    this.wake();
  }

  cancelAim() {
    this.aim = null;
    this.node.notice.hidden = true;
    this.wake();
    this.settled();
  }

  aimAt(e, down = false) {
    const { aim } = this;
    if (!aim || aim.def.target === 'shape' || (!down && !aim.held)) return;
    if (down) { aim.held = true; sound.unlock(); }
    const cell = this.cellAt(e.clientX, e.clientY);
    aim.cell = cell;
    aim.cells = [];
    if (cell >= 0) {
      const r = E.rowOf(cell);
      const c = E.colOf(cell);
      if (aim.def.target === 'row') aim.cells = Array.from({ length: 8 }, (_, k) => E.at(r, k));
      else if (aim.def.target === 'cell') {
        const r0 = clamp(r - 1, 0, 5);
        const c0 = clamp(c - 1, 0, 5);
        for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) aim.cells.push(E.at(r0 + y, c0 + x));
      } else aim.cells = [cell];
      aim.ok = E.canUse(this.run, aim.i, cell);
    }
    this.wake();
  }

  aimDone() {
    const { aim } = this;
    if (!aim?.held) return;
    aim.held = false;
    if (aim.cell < 0) return;
    if (!aim.ok) { sound.deny(); aim.cells = []; return; }
    this.useSupply(aim.i, aim.cell);
  }

  useSupply(i, target) {
    const { aim } = this;
    this.aim = null;
    if (this.act(() => E.useSupply(this.run, i, target))) return;
    this.aim = aim;
    sound.deny();
  }

  /** A message with a button. It never covers the board, or the tray when the player needs it. */
  showNotice(html, needTray) {
    const { notice, rack, sum } = this.node;
    (needTray ? sum : rack).append(notice);
    notice.innerHTML = html;
    notice.hidden = false;
  }

  // ============================================================ playing back events

  /**
   * Make a move and animate it. `move` calls the engine and returns its events, or null if
   * the move is not allowed. Anything still animating is finished first: the screen has to
   * catch up before the engine moves on, or it would show the result before the move.
   */
  act(move) {
    this.seq.flush();
    const events = move();
    if (!events) return false;
    this.app.save();
    this.seq.speed = meta.settings.fast ? 1.9 : 1;
    this.node.notice.hidden = true;
    this.play(events);
    return true;
  }

  play(events) {
    this.beat = 0;
    events.forEach((e, n) => {
      if (e.t === 'lines') {
        let k = n + 1;
        while (events[k] && events[k].t !== 'heat') k++;
        this.tileMs = clamp(520 / Math.max(1, events.slice(n, k).filter((x) => x.t === 'tile').length), 14, 46);
      }
      this[`on_${e.t}`]?.(e, this.tileMs);
    });
    this.seq.push(0, () => this.sync());
    this.wake();
  }

  /** Everything has been shown. Hand over to whatever comes next. */
  settled() {
    this.wake();
    this.app.settled();
  }

  step(ms, fn) {
    this.seq.push(ms, (fast) => { fn(fast); this.wake(); });
  }

  start(kind, i, dur, extra = {}) {
    this.anims.set(i, { kind, t0: performance.now() + (extra.wait || 0), dur, ...extra });
  }

  shake(power) {
    if (power < 1 || meta.settings.calm || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const p = Math.min(power, 9);
    const at = (x, y) => ({ transform: `translate(${x * p}px, ${y * p}px)` });
    this.root.animate([at(0, 0), at(-1, 0.6), at(0.9, -0.7), at(-0.6, 0.4), at(0.4, -0.2), at(0, 0)], { duration: 260 + p * 22, easing: 'ease-out' });
  }

  toolNode(uid) { return uid && $(`[data-tool="${uid}"]`, this.node.shelf); }

  callout(uid, text, kind) {
    const node = this.toolNode(uid);
    if (!node) return;
    const box = node.getBoundingClientRect();
    const color = { clay: '#f3b596', fire: '#ff9a66', times: '#ffd98a', coin: '#ffd98a' }[kind];
    this.fx.label(box.left + box.width / 2, box.top - 4, text, { size: kind === 'times' ? 24 : 19, color, life: 0.7, rise: 22 });
    node.animate([{ transform: 'none' }, { transform: 'translateY(-7px) rotate(-5deg) scale(1.1)' }, { transform: 'rotate(4deg)' }, { transform: 'none' }], { duration: 230, easing: 'ease-out' });
  }

  on_place(e) {
    const tile = { c: e.color, g: e.glaze };
    this.step(60, (fast) => {
      this.view.tray[e.slot] = null;
      for (const i of e.cells) {
        this.view.board[i] = { ...tile };
        if (!fast) this.start('drop', i, 170);
      }
      if (fast) return;
      sound.place(e.cells.length);
      buzz.go(9);
      this.coach('place');
    });
  }

  on_grace(e) {
    this.step(0, () => { this.view.grace = e.grace; this.idleCall(); });
  }

  on_streak(e) {
    this.step(0, () => {
      this.view.streak = e.streak;
      this.view.grace = e.grace;
      this.idleCall();
    });
  }

  on_lines(e) {
    this.beat = 0;
    this.chain = 0;
    this.step(150, (fast) => {
      this.view.streak = e.streak;
      this.view.grace = e.grace;
      this.setCall(PATTERN[e.pattern].name, `Level ${e.level}${e.streakFire ? `, streak +${fmt(e.streakFire)}` : ''}`);
      this.setEq(e.clay, e.fire);
      if (fast) return;
      sound.lines(e.rows.length + e.cols.length);
      bump(this.node.call, 1.1);
    });
  }

  on_tile(e, ms) {
    const beat = this.beat++;
    this.step(ms, (fast) => {
      this.view.hot.add(e.i);
      this.setEq(e.clay, e.fire);
      if (e.coins !== this.view.coins) { this.view.coins = e.coins; this.node.coins.innerHTML = coins(e.coins); }
      if (fast) return;
      this.start('fire', e.i, 190);
      if (ms > 22 || beat % 2 === 0) sound.tile(beat);
      const [x, y] = this.spot(e.i);
      if (e.times !== 1) this.fx.label(x, y - 6, `×${fmtTimes(e.times)}`, { size: 22, color: '#ffd98a' });
      else if (e.dFire) this.fx.label(x, y - 6, `+${e.dFire}`, { size: 18, color: '#ff9a66' });
      else if (e.dClay >= 20) this.fx.label(x, y - 6, `+${e.dClay}`, { size: 17, color: '#f3b596' });
      if (e.coin) { this.fx.label(x, y - 22, `+${e.coin}`, { size: 18, color: '#ffe694' }); sound.coin(); }
      for (const uid of e.by) this.toolNode(uid)?.animate([{ transform: 'none' }, { transform: 'translateY(-4px)' }, { transform: 'none' }], { duration: 130 });
    });
  }

  on_tool(e) {
    const beat = this.beat++;
    const link = this.chain++;
    this.step(clamp(210 - (beat - 8) * 8, 105, 190), (fast) => {
      this.setEq(e.clay, e.fire);
      if (e.coins !== this.view.coins) { this.view.coins = e.coins; this.node.coins.innerHTML = coins(e.coins); }
      if (fast) return;
      sound.tool(e.kind, Math.min(3 + link, 8));
      if (e.uid) this.callout(e.uid, e.text, e.kind);
      if (e.kind !== 'coin') bump(e.kind === 'clay' ? this.node.clay : this.node.fire, e.kind === 'times' ? 1.4 : 1.22);
    });
  }

  on_bonus(e) {
    this.step(260, (fast) => {
      this.setCall(e.name, e.text);
      this.setEq(e.clay, e.fire);
      if (fast) return;
      sound.tool('times', 8);
      bump(this.node.fire, 1.4);
    });
  }

  on_heat(e) {
    this.step(e.gain ? 330 : 200, (fast) => {
      const { view: v } = this;
      const { target } = this.run.firing;
      for (const i of e.removed) {
        const cell = v.board[i];
        v.board[i] = null;
        if (!cell) continue;
        this.start('gone', i, 170, { cell });
        const [x, y] = this.spot(i);
        const p = PAINT[cell.c] || { light: '#9a8a7c', mid: '#6d5d50', deep: '#40342c' };
        this.fx.shards(x, y, this.css, [p.light, p.mid, p.deep, '#ffd98a'], fast ? 2 : e.removed.length > 18 ? 3 : 5, 1 + Math.min(0.6, e.lines * 0.12));
        if (!fast && Math.random() < 0.6) this.fx.embers(x, y, this.css, 2);
      }
      for (const i of e.kept) {
        const cell = v.board[i];
        if (!cell) continue;
        if (cell.hp) cell.hp--; else cell.g = null;
      }
      v.hot.clear();
      v.cat = e.cat;
      this.setHeat(e.heat, !fast);
      const share = e.gain / target;
      const cells = e.removed.length ? e.removed : e.kept;
      const mid = cells.map((i) => this.spot(i)).reduce((s, [x, y]) => [s[0] + x / cells.length, s[1] + y / cells.length], [0, 0]);
      const size = clamp(26 + Math.log10(1 + share * 12) * 30, 26, 62);
      this.fx.label(mid[0], mid[1], `+${deg(e.gain)}`, { size, color: '#fff3cf', life: 1.05, rise: 46, pop: 1.5 });
      if (fast) return;
      this.shake(share * 15);
      sound.heat(share * 1.4);
      buzz.go(share > 0.4 ? [18, 30, 36] : Math.round(12 + share * 50));
      this.coach('heat');
    });
  }

  on_deal(e) {
    this.step(170, (fast) => {
      const { view: v } = this;
      v.tray = [...e.tray];
      v.no = e.no;
      v.max = e.max;
      v.left = this.run.firing.deck.length;
      v.dealt = fast ? 0 : performance.now();
      this.paintHud();
      if (fast) return;
      sound.deal();
      if (e.no === 3) this.coach('third');
    });
  }

  on_toss(e) {
    this.step(190, (fast) => {
      const { view: v } = this;
      v.tray[e.slot] = e.id;
      v.tosses = this.run.firing.tosses;
      v.left = this.run.firing.deck.length;
      this.paintHud();
      if (fast) return;
      sound.toss();
      buzz.go(14);
      const [x, y] = this.slotCenter(e.slot);
      this.fx.embers(x, y, 40, 5, 0.6);
    });
  }

  on_toolup(e) {
    this.step(0, (fast) => {
      this.paintShelf();
      if (!fast) this.toolNode(e.uid)?.animate([{ transform: 'none' }, { transform: 'scale(1.16)' }, { transform: 'none' }], { duration: 200 });
    });
  }

  on_rotate() {
    this.step(0, (fast) => { if (!fast) { sound.pick(); buzz.go(8); } });
  }

  on_scrap() {
    this.step(140, () => { this.view.tray = this.view.tray.map(() => null); sound.toss(); });
  }

  on_sprout(e) {
    this.step(e.uid ? 340 : 260, (fast) => {
      e.cells.forEach((i, n) => {
        this.view.board[i] = e.kind === 'tile' ? { c: e.colors[n] } : { c: -1, k: e.kind, ...(e.kind === 'brick' ? { hp: 2 } : {}) };
        if (!fast) this.start('sprout', i, 260, { wait: n * 40, cell: this.view.board[i] });
      });
      if (fast) return;
      sound.sprout();
      if (e.uid) this.toolNode(e.uid)?.animate([{ transform: 'none' }, { transform: 'translateY(-7px) scale(1.1)' }, { transform: 'none' }], { duration: 260 });
    });
  }

  on_smash(e) {
    this.step(320, (fast) => {
      for (const i of e.cells) {
        const cell = this.view.board[i];
        this.view.board[i] = null;
        if (!cell || fast) continue;
        this.start('gone', i, 150, { cell });
        const [x, y] = this.spot(i);
        const p = PAINT[cell.c] || PAINT[1];
        this.fx.shards(x, y, this.css, [p.light, p.mid, p.deep], 6, 1.3);
      }
      if (fast) return;
      sound.smash();
      this.shake(6);
      buzz.go([20, 20, 40]);
    });
  }

  on_dip(e) {
    this.step(280, (fast) => {
      for (const i of e.cells) {
        if (this.view.board[i]) this.view.board[i].c = e.color;
        if (!fast) this.start('dip', i, 260);
      }
      if (!fast) sound.sprout();
    });
  }

  on_turn(e) {
    this.step(440, (fast) => {
      const old = this.view.board;
      const next = Array(E.CELLS).fill(null);
      for (let i = 0; i < E.CELLS; i++) next[E.at(E.colOf(i), 7 - E.rowOf(i))] = old[i];
      this.view.board = next;
      this.view.cat = e.cat;
      if (fast) return;
      this.anims.clear();
      this.turn = performance.now();
      sound.toss();
    });
  }

  on_cool(e) {
    this.step(360, (fast) => {
      this.setHeat(e.heat, !fast);
      if (fast) return;
      const box = this.node.heat.getBoundingClientRect();
      this.fx.label(box.left + box.width / 2 + 10, box.bottom + 16, `−${deg(e.lost)}`, { size: 22, color: '#a9c9ff', rise: -16 });
      sound.cool();
    });
  }

  on_carry(e) { this.step(380, (fast) => { this.setHeat(e.heat, !fast); if (!fast) toast(`Overflow Flue carried over ${deg(e.heat)}.`); }); }
  on_lent(e) { this.step(0, () => { const t = this.run.tools.find((x) => x.uid === e.uid); if (t) toast(`The Collector borrowed your ${TOOL[t.id].name}.`, { ms: 3000 }); }); }
  on_gone(e) { this.step(220, (fast) => { this.paintShelf(); if (!fast) { toast(`Your ${TOOL[e.id].name} ${e.why}.`); sound.smash(); } }); }
  on_levelup(e) { this.step(0, () => toast(`Almanac: ${PATTERN[e.pattern].name} is now level ${e.level}.`)); }
  on_phoenix() { this.step(500, (fast) => { if (!fast) { toast('The urn shattered. 3 more trays!', { ms: 3000 }); this.shake(7); } }); }
  on_trays(e) { this.step(120, (fast) => { this.view.max = e.max; this.paintHud(); if (!fast) sound.level(); }); }
  on_supply(e) { this.step(0, (fast) => { this.paintShelf(); if (!fast && e.id === 'kindling') { toast('Kindling is lit. Your next clear gets ×2 Fire.'); sound.heat(0.2); } }); }
  on_bagged(e) { this.step(200, (fast) => { if (!fast) { const [x, y] = this.slotCenter(e.slot); this.fx.label(x, y, 'Copied', { size: 20 }); sound.level(); } }); }
  on_glazed(e) { this.step(200, (fast) => { if (!fast) { const [x, y] = this.slotCenter(e.slot); this.fx.embers(x, y, 70, 14); sound.level(); } }); }
  on_overfire() { this.step(0, () => { this.setHeat(this.view.heat); this.paintHud(); }); }

  on_hit() {
    this.step(620, (fast) => {
      if (fast) return;
      sound.hit();
      this.fx.embers(innerWidth / 2, innerHeight * 0.8, innerWidth * 0.9, 46, 1.6);
      buzz.go([16, 40, 24]);
    });
  }

  on_overkiln() {
    this.step(1350, (fast) => {
      this.glow(1);
      if (fast) return;
      sound.overkiln();
      buzz.go([30, 40, 30, 40, 80]);
      setTimeout(() => this.shake(9), 300);
      const box = this.node.board.getBoundingClientRect();
      this.fx.label(innerWidth / 2, box.top + box.height / 2, 'Overkiln!', { size: Math.min(74, innerWidth * 0.165), color: '#fff0bf', edge: '#7a1d10', life: 1.5, rise: 18, pop: 1.3 });
      for (let k = 0; k < 4; k++) setTimeout(() => { this.fx.embers(innerWidth / 2, innerHeight * 0.92, innerWidth, 46, 2.5); this.wake(); }, k * 170);
    });
  }

  on_over() {
    this.step(900, (fast) => { this.glow(0); if (!fast) sound.lose(); });
  }

  // ============================================================ first-time hints

  coach(moment) {
    if (meta.seen.coach || this.run.day > 1 || this.run.slot > 0) return;
    const said = (this.said ||= {});
    const say = (text) => { this.hintText = text; this.paintShelf(); };
    if (moment === 'start') { this.said = {}; say('Drag a shape onto the board.'); }
    if (moment === 'place' && !said.place) { said.place = 1; say('Fill a whole row or column to fire it.'); }
    if (moment === 'heat') {
      said.heat = (said.heat || 0) + 1;
      if (said.heat === 1) say('Clay × Fire is your heat. Reach the target before you run out of trays.');
      if (said.heat === 2) say('Clear again within 3 shapes to keep your streak. It adds Fire.');
      if (said.heat === 3) say('Lines cleared together are worth far more than one at a time.');
    }
    if (moment === 'third' && !said.third) { said.third = 1; say('Shape doesn’t suit you? Drag it to the bin to swap it.'); }
    if (moment === 'end') { meta.seen.coach = true; this.hintText = ''; saveMeta(); }
  }
}
