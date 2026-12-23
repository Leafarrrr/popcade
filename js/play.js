// The board screen: dragging blocks, and playing back what the rules say happened.
//
// The engine finishes a move at once and returns events. This file keeps its own copy of
// what is on screen (`view`) and walks it through those events, so the rules never wait
// for an animation and an animation can always be skipped.
import * as E from './engine.js';
import { FONT, INK, PAINT, PIC, blockCanvas, bulbSpots, paintCabinet, paintEyes, paintOf, prop, square, star, target } from './art.js';
import { ALL_COLORS, BOOSTER, BOSS_TALK, COLORS, EFFECT, PATTERN, levelName } from './content.js';
import { calm, clamp, coinArt, out, rnd, spring } from './fx.js';
import { icon, sticker, stickerImage } from './icons.js';
import { SHAPES } from './shapes.js';
import { buzz, sound } from './sound.js';
import * as D from './demo.js';
import * as C from './champ-view.js';
import { meta } from './store.js';
import { TILE } from './tiles.js';
import { $, bump, coverOpen, fillShelf, fmt, fmtBoost, middle, move, sheetOpen, toast, wireShelf } from './ui.js';

const FRAME = 14;           // the strip of bulbs around the board, in CSS pixels
const LIFT = 58;            // gap between a finger and the block above it
const REACH = 0.24;         // the block travels this much further than the finger, going up
const FEVER = 5;            // from this combo on the board glows and the pops climb
const HALO = 22;            // how far the fever glow reaches past the board, in CSS pixels

const SHOUT = {             // the colors of the burst behind each pattern's name
  single: ['#1eb2ff', '#a8ecff'], double: ['#2fc94d', '#b8ff9a'], cross: ['#ff8d1a', '#ffe08a'],
  triple: ['#a34ffc', '#e2bdff'], quad: ['#fb3b50', '#ffb3a6'], megapop: ['#ffb31a', '#fff6a8'],
};
const KIND = { points: ['#ffffff', '#8fdcff'], boost: ['#ffffff', '#ffb0a8'], times: ['#fff6b0', '#ffc41c'], coin: ['#fff6b0', '#ffd21c'] };
const NONE = new Set();
/** What a crown that wants a block asks for. */
const ASK = {
  brush: 'Tap the block to paint.', tweezers: 'Tap the block to shrink.', cubby: 'Tap the block to put away.',
  paintballoon: 'Tap a block: its color is the one that changes.', whiteglove: 'Tap the block the hand should play.',
};
/** What a crown that asks for a color says it does with it. */
const PICK = { easel: 'Every block in your trays takes this color, for this level.', lootbag: 'Every square of this color comes off the board.' };
/** What a toast adds when a crown took its booster slot with it, in the shop's words. */
const slotSale = (n) => (n ? ` It gave a booster slot, so ${n > 1 ? `${n} boosters` : 'a booster'} sold for 1 coin${n > 1 ? ' each' : ''}.` : '');

/**
 * The painted Trash Monster with the middle of its mouth at 0, 0, in the pixels of its sheet: the can is 567 of them
 * wide. The lid turns on its right end, `gape` degrees up and `slide` to the side, and `gaze` moves the pupils, by 40
 * at most. What `inside` draws is in its mouth: over the dark, behind its tongue, its teeth and the lid.
 */
function trashMonster(g, gape, slide, gaze, inside) {
  const [can, front, lid] = ['monstercan', 'monsterfront', 'monsterlid'].map(prop);
  if (can) g.drawImage(can, -288, -121, 577, 535);
  inside();
  if (front) g.drawImage(front, -288, -121, 577, 535);
  if (!lid) return;
  g.save();
  g.translate(267 + slide, 39 - gape);
  g.rotate((gape * Math.PI) / 180);
  g.scale(0.92, 0.92);
  g.drawImage(lid, -611, -308, 642, 347);
  const spot = (x, y, r, color) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
  for (const x of [-367, -211]) {
    spot(x + gaze[0], gaze[1] - 110, 27, '#02021f');
    spot(x + gaze[0] - 12, gaze[1] - 118, 7.5, '#fff');
  }
  g.restore();
}

/** One step of a show. A step that goes wrong is left out: the rest of the show, and the game, go on. */
function run(fn, fast) {
  try {
    fn(fast);
  } catch (err) {
    console.error(err);
  }
}

/** Runs steps one after another, each followed by a pause. */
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
    run(step[1], false);
    this.timer = setTimeout(() => this.next(), step[0] / this.speed);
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

export class Play {
  constructor(app) {
    this.app = app;
    this.fx = app.fx;
    this.root = $('#play');
    this.node = Object.fromEntries(['level', 'coins', 'score', 'clock', 'goalbar', 'goal', 'fill', 'toll', 'sum', 'call', 'eq', 'points', 'boost', 'shelf', 'wrap', 'board', 'rack', 'tray', 'hint', 'notice', 'choice', 'bin', 'swaps', 'trays', 'left', 'bossbar'].map((id) => [id, $(`#${id}`)]));
    this.g = this.node.board.getContext('2d');
    this.tg = this.node.tray.getContext('2d');
    this.plate = document.createElement('canvas');
    // The fever glow: the board's outline, blurred, behind the board. Drawn when the fever starts.
    this.halo = document.createElement('canvas');
    this.halo.id = 'halo';
    this.halo.setAttribute('aria-hidden', 'true');
    this.node.wrap.prepend(this.halo);
    this.seq = new Sequence(() => this.settled());
    this.base = 1;            // how fast scoring plays; the settings can raise it
    this.shake = 1;           // how hard big pops shake the board, from 0 to 1
    this.anims = new Map();
    this.waves = [];
    this.bulbs = [];
    this.lamps = { mode: 'gold' }; // how the frame's bulbs look: the last fight on a haunted map turns them off
    this.until = 0;                // keep drawing until then
    this.party = 0;
    this.eqNo = this.eqSeen = 0;
    this.coinNo = this.coinSeen = 0;
    this.view = { board: [], cat: -1, x: -1, tray: [], born: [], score: 0, coins: 0, combo: 0, grace: 2, no: 0, from: 0, max: 8, swaps: 0, left: 0 };
    this.known = new Map();        // the tray's blocks as they were last drawn, by id

    $('.pic', this.node.bin).innerHTML = icon('swap');
    $('.pic', $('#bag')).innerHTML = '<img class="icon pic" src="img/icons/backpack.webp" alt="" draggable="false">';
    $('.pic', $('#menu')).innerHTML = icon('pause');

    this.node.tray.addEventListener('pointerdown', (e) => this.grab(e));
    this.node.board.addEventListener('pointerdown', (e) => this.aimAt(e, true));
    window.addEventListener('pointermove', (e) => { this.move(e); this.aimAt(e); });
    window.addEventListener('pointerup', (e) => { this.drop(e); this.aimDone(); });
    window.addEventListener('pointercancel', (e) => { this.drop(e, true); this.aimDone(true); });
    this.node.bin.addEventListener('click', () => this.askSwap());
    wireShelf(this.node.shelf, {
      run: () => this.run,
      free: () => !this.drag && !this.seq.busy,
      tile: (uid) => { if (!this.drag) { this.finish(); this.app.tileInfo(uid); } },
      booster: (i) => { if (!this.drag) { this.finish(); this.app.boosterInfo(i); } },
      moved: () => { this.app.save(); this.paintShelf(); this.app.settled(); },
    });
    C.wire(this);
    this.fx.hooks.add((now) => this.frame(now));
  }

  // ============================================================ screen state

  /** Show a run as it is now, with no animation. */
  enter(run) {
    this.run = run;
    this.map = E.mapOf(run);
    this.seq.clear();
    this.anims.clear();
    this.waves = [];
    this.drag = this.back = null;
    this.setAim(null);
    this.fx.held = null;
    this.party = 0;
    this.node.notice.hidden = true;
    this.node.choice.hidden = true;
    this.node.hint.hidden = true;
    this.picking = null;
    this.view.born = [];
    this.popped = this.lit = this.swept = false;
    this.burn(false);
    this.node.level.textContent = levelName(run.stage, run.round);
    this.timed();
    const boss = run.level.quirks.length > 0 || !!run.level.champ;
    this.node.bossbar.hidden = !boss;
    this.node.bossbar.classList.remove('bested', 'haunted');
    if (boss && !run.level.champ) this.node.bossbar.innerHTML = `${sticker(run.boss.id)}<span><b>${E.bossName(run.boss)}</b>${E.bossLines(run).join(' ')}</span>`;
    C.enter(this);
    D.enter(this);
    this.setScore(run.level.score);
    this.sync();
    this.layout();
    this.clockOn();
  }

  /** Stop everything: another screen is taking over. */
  leave() {
    this.seq.clear();
    this.drag = this.back = null;
    this.setAim(null);
    this.fx.held = null;
    cancelAnimationFrame(this.counting);
    clearTimeout(this.blink);
    clearInterval(this.ticker);
    this.burn(false);
    this.hint('');
    D.quiet(this);
    C.quiet(this);
  }

  // ============================================================ the clock

  /**
   * The last fight is against the clock. It runs only while the player can play: not while anything is being shown,
   * a sheet or a cover is up, or the game is in the background.
   */
  clockOn() {
    clearInterval(this.ticker);
    this.ticked = this.saved = performance.now();
    this.shownSecs = -1;
    if (this.run.level.clock) this.ticker = setInterval(() => this.runClock(), 200);
  }

  /** Against the clock, a clock sits beside the goal bar and the trays say what running out of them costs. */
  timed() {
    const on = !!this.run.level.clock;
    this.root.classList.toggle('timed', on);
    this.node.clock.hidden = !on;
  }

  /** Is the clock stopped now? */
  clockStill() {
    const { run } = this;
    return run.phase !== 'play' || this.root.hidden || this.seq.busy || document.hidden || sheetOpen() || coverOpen() || !!this.fx.wipe || !!this.still;
  }

  runClock() {
    const now = performance.now();
    const ms = Math.min(1000, now - this.ticked); // a page in the background, or a slow phone, doesn't lose time
    this.ticked = now;
    const f = this.run?.level;
    if (!f?.clock) { clearInterval(this.ticker); return; }
    if (this.clockStill()) { this.paintClock(); return; }
    const events = E.tick(this.run, ms);
    if (events) { this.act(() => events); return; }
    this.paintClock();
    if (now - this.saved > 5000) { this.saved = now; this.app.save(); }
  }

  /** The time left, in minutes and seconds, with a bar that drains. It goes red for the last 30 seconds. */
  paintClock() {
    const c = this.run.level.clock;
    const node = this.node.clock;
    if (!c) return;
    const secs = Math.ceil(c.left / 1000);
    node.style.setProperty('--left', (c.left / c.total).toFixed(4));
    node.classList.toggle('still', this.clockStill() && this.run.phase === 'play');
    if (secs === this.shownSecs) return;
    const was = this.shownSecs;
    this.shownSecs = secs;
    if (secs % 10 === 0) this.clockCrowns();
    $('b', node).textContent = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
    node.classList.toggle('low', c.left <= E.STRETCH_MS);
    if (was > secs && secs <= 10 && secs > 0) {
      bump(node, 1.18, 260);
      sound.tick?.(secs);
      buzz.go(8);
    }
  }

  /** Crowns that go by the clock light up or go out, and their numbers follow, without drawing the shelf again. */
  clockCrowns() {
    const { run } = this;
    for (const me of run.tiles) {
      const node = this.tileNode(me.uid);
      const def = TILE[me.id];
      if (!node || me.grabbed || me.lent || me.off) continue;
      const on = !!def.ready?.(me, run);
      if (on && !node.classList.contains('ready')) bump(node, 1.25, 320);
      node.classList.toggle('ready', on);
      const badge = def.badge && $('.badge', node);
      if (badge) badge.textContent = def.badge(me, run);
    }
  }

  /** Copy the engine's state to the screen. */
  sync() {
    const { run, view: v } = this;
    const f = run.level;
    v.board = f.board.map((cell) => (cell && run.phase !== 'over' ? { ...cell } : null));
    v.cat = f.cat;
    v.x = f.x ?? -1;
    v.tray = this.swept ? f.tray.map(() => null) : [...f.tray]; // he took what was left
    v.combo = f.combo;
    v.grace = f.grace || E.graceSize(run);
    v.no = f.trayNo;
    v.from = f.from || 0;
    v.max = f.trayMax;
    v.swaps = f.swaps;
    v.binned = !!f.binned && f.binned === f.trayNo; // he threw the Swap button away
    v.hold = !!f.hold && f.hold === f.trayNo; // his hand is on the tray
    v.left = f.trayMax ? f.deck.length : run.bag.length; // before the level starts every block is in the bag
    v.coins = run.coins;
    this.coinSeen = ++this.coinNo;
    if (f.score !== v.score) this.setScore(f.score); // otherwise leave the count-up running
    this.paintHud();
    this.idleCall();
    this.paintShelf();
    this.paintFever();
    C.sync(this);
    this.wake();
  }

  paintShelf() {
    const size = fillShelf(this.node.shelf, this.run);
    const changed = this.shelfSize && this.shelfSize !== size;
    this.shelfSize = size;
    if (changed) this.layout(); // a wider shelf has smaller crowns, or a second row
    else if (this.cell && this.marks() !== this.marked) this.paintPlate(); // a crown that marks spaces came or went
    this.paintPeek();
  }

  /** The spaces crowns mark on the empty board, as a key that changes when they do. */
  marks() { return `${[...E.starsOf(this.run)].join()}|${E.hasTile(this.run, 'dartboard')}`; }

  /** The empty board, with its star spaces and a Dartboard's targets, drawn once to copy from. */
  paintPlate() {
    const { run, map } = this;
    this.stars = E.starsOf(run);
    this.middle = E.hasTile(run, 'dartboard') ? E.middleOf(map) : null;
    this.marked = this.marks();
    const g = this.plate.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.plate.width, this.plate.height);
    paintCabinet(g, map, this.cell, this.pad, { stars: this.stars, middle: this.middle });
    this.wake();
  }

  /** A Periscope shows the blocks of the next tray, on the bag they come out of. */
  paintPeek() {
    const { run } = this;
    const ids = run.phase === 'play' ? E.peek(run) : [];
    const key = ids.join();
    if (key === this.peeked) return;
    this.peeked = key;
    const bag = $('#bag');
    let box = $('.peek', bag);
    if (!ids.length) { box?.remove(); return; }
    if (!box) { box = document.createElement('span'); box.className = 'peek'; box.setAttribute('aria-label', 'Next tray'); bag.append(box); }
    box.replaceChildren(...ids.map((id) => blockCanvas(E.pieceOf(run, id), 17, 3)));
    move(box, [{ transform: 'scale(.6)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260 });
  }

  /** A crown's button on the shelf, by its id. */
  crownNode(id) { return this.tileNode(this.run.tiles.find((t) => t.id === id)?.uid); }

  /** Lets the boosters with these ids jump, because now is a good time for them. */
  pointOut(ids) {
    this.run.boosters.forEach((id, i) => { if (ids.includes(id) && E.canUse(this.run, i)) $(`[data-booster="${i}"]`, this.node.shelf).classList.add('ready'); });
  }

  /** The score the bar fills up to: twice the goal once the player keeps going. */
  get aimFor() { const f = this.run.level; return f.over ? f.goal * 2 : f.goal; }

  paintHud() {
    const { node: n, view: v, run } = this;
    n.coins.innerHTML = `${icon('coin')}${v.coins}`;
    n.swaps.textContent = v.swaps;
    // Out of swaps, a Coin Slot still swaps for a coin, and a Forklift swaps big blocks for free.
    const more = (E.hasTile(run, 'coinslot') && v.coins > 0) || E.hasTile(run, 'forklift');
    n.bin.classList.toggle('off', E.hasQuirk(run, 'sticky') || (v.swaps <= 0 && !more));
    n.bin.classList.toggle('gone', !!v.binned);
    n.left.textContent = v.left;
    n.score.dataset.goal = fmt(this.aimFor); // with the goal bar knocked off, the goal shows under the score
    n.goal.textContent = fmt(this.aimFor);
    n.goalbar.classList.toggle('twice', run.level.over);
    const left = Math.max(0, v.max - v.no);
    const all = v.max - v.from; // the trays of this set: against the clock they come back when they run out
    const pip = (no, i) => `<i class="${no < v.no ? 'used' : no === v.no ? 'now' : ''}" style="--i:${i}"></i>`;
    const pips = all <= 14 ? `<span class="pips">${Array.from({ length: all }, (_, i) => pip(v.from + i + 1, i)).join('')}</span>` : '';
    if (run.level.clock) {
      this.shownSecs = -1;
      this.paintClock();
      this.paintToll();
      const toll = run.phase === 'play' ? `<small><i>then </i><b>−${fmt(E.setCost(run))}</b></small>` : '';
      n.trays.innerHTML = !v.max ? '' : `<div class="count${left || !toll ? '' : ' last'}"><span>${left === 0 ? 'Last tray!' : `${left}<i> more</i> ${left === 1 ? 'tray' : 'trays'}`}</span>${pips}${toll}</div>`;
      return;
    }
    n.trays.innerHTML = !v.max ? '' : run.level.over && run.phase !== 'cleared'
      ? `<button class="candy go" data-do="cash"><span>Cash in</span>${left ? `<b>+${left}</b>${icon('coin')}` : ''}</button>`
      : `<span>${left === 0 ? 'Last tray!' : `${left} more ${left === 1 ? 'tray' : 'trays'}`}</span>${pips}`;
  }

  /** Against the clock, on the last tray: the end of the goal bar that running out of trays will take is striped red. */
  paintToll() {
    const { run, view: v, node: n } = this;
    const near = !!run.level.clock && run.phase === 'play' && v.max > 0 && v.no >= v.max;
    const cost = near ? Math.min(v.score, E.setCost(run)) : 0;
    n.toll.hidden = !cost;
    n.toll.style.width = `${((cost / this.aimFor) * 100).toFixed(2)}%`;
  }

  setScore(score, animate = false) {
    const from = this.view.score;
    this.view.score = score;
    const { node: n, aimFor } = this;
    n.fill.style.setProperty('--full', (clamp(score / aimFor, 0, 1) * 100).toFixed(1));
    n.goalbar.classList.toggle('done', score >= aimFor);
    this.paintToll();
    const show = (x) => { const text = fmt(x); n.score.textContent = text; n.score.classList.toggle('long', text.length > 7); };
    cancelAnimationFrame(this.counting);
    if (!animate || from === score) { show(score); return; }
    const t0 = performance.now();
    let beat = 0;
    const tick = (now) => {
      const p = clamp((now - t0) / 460, 0, 1);
      show(from + (score - from) * out(p));
      if (p * 9 > beat) { sound.count(score < from ? 9 - beat : beat); beat++; }
      if (p < 1) this.counting = requestAnimationFrame(tick);
    };
    this.counting = requestAnimationFrame(tick);
    bump(n.score, 1.22, 340);
  }

  /** Show Points and Boost. A dot that lands late never overwrites a newer number. */
  setEq(points, boost, no = ++this.eqNo, pop = 0) {
    if (no < this.eqSeen) return;
    this.eqSeen = no;
    const [p, b] = [this.node.points.firstElementChild, this.node.boost.firstElementChild];
    const [text, more] = [fmt(points), fmtBoost(boost)];
    if (p.textContent !== text) { p.textContent = text; if (pop) bump(this.node.points, 1 + pop, 150); }
    if (b.textContent !== more) { b.textContent = more; if (pop) bump(this.node.boost, 1 + pop, 150); }
  }

  idleCall() {
    const { view: v, run } = this;
    const lamps = `<span class="lamps">${Array.from({ length: E.graceSize(run) }, (_, i) => `<i class="${v.combo && i < v.grace ? 'on' : ''}"></i>`).join('')}</span>`;
    this.node.call.innerHTML = v.combo
      ? `<span class="fat${v.combo >= FEVER ? ' hot' : ''}" style="color:#ffe14a">Combo ${v.combo}</span><small>${lamps} +${fmt(v.combo * E.comboStep(run))} Boost next</small>`
      : `<span class="fat">No combo</span><small>${lamps} Clear a line</small>`;
    this.node.eq.classList.add('rest');
    this.setEq(0, 0);
  }

  setCall(title, small = '') {
    this.node.call.innerHTML = `<span class="fat">${title}</span><small>${small}</small>`;
    this.node.eq.classList.remove('rest');
  }

  /** A tip that points down at the tray, or up at the shelf. */
  hint(text, up = false) {
    const { hint, rack, wrap } = this.node;
    hint.innerHTML = text || '';
    hint.hidden = !text;
    hint.classList.toggle('up', up);
    this.aside();
    const home = up ? wrap : rack;
    if (hint.parentNode !== home) home.append(hint);
  }

  /** The tip steps aside while a block is in hand: it can lie over the very row the block is meant for. */
  aside() { this.node.hint.classList.toggle('away', !!this.drag); }

  /** A message with a button. It never covers the board, or the tray when the player needs it. */
  notice(html, needTray = false) {
    const { notice, rack, sum } = this.node;
    notice.hidden = !html;
    sum.classList.toggle('covered', !!html && needTray);
    if (!html) return;
    (needTray ? sum : rack).append(notice);
    notice.innerHTML = html;
  }

  /** A choice with big buttons. It slides in under the board, over the tray. */
  choose(html) {
    this.node.choice.innerHTML = html;
    this.node.choice.hidden = false;
  }

  // ============================================================ sizes

  /** Shrinks everything around the board when its squares would otherwise get smaller than an eighth of the screen. */
  makeRoom() {
    const { classList } = document.documentElement;
    const { wrap } = this.node;
    const tight = (part = 1) => wrap.clientHeight < (((wrap.clientWidth - FRAME * 2) / 8) * this.map.h + FRAME * 2) * part - 4;
    classList.remove('mid', 'short', 'tiny');
    if (tight()) classList.add('mid');
    if (tight()) classList.replace('mid', 'short');
    if (tight(0.74)) classList.replace('short', 'tiny');
  }

  /** The room the board and the tray have now. */
  room() {
    const { wrap, rack } = this.node;
    return [wrap.clientWidth, wrap.clientHeight, rack.clientWidth, rack.clientHeight, window.devicePixelRatio].join();
  }

  /** Lays everything out again, but only if the room changed since the last time. */
  refit() {
    if (!this.root.hidden && this.run && this.room() !== this.fitted) this.layout();
  }

  layout() {
    if (this.root.hidden || !this.run) return;
    this.makeRoom();
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const { wrap, board, rack, tray } = this.node;
    const { map } = this;
    this.dpr = dpr;
    this.pad = Math.round(FRAME * dpr);
    const [wide, high] = [wrap.clientWidth, wrap.clientHeight].map((room) => room * dpr - this.pad * 2);
    this.cell = Math.max(8, Math.floor(Math.min(wide / map.w, high / map.h, wide / 6.4)));
    board.width = this.cell * map.w + this.pad * 2;
    board.height = this.cell * map.h + this.pad * 2;
    board.style.width = `${board.width / dpr}px`;
    board.style.height = `${board.height / dpr}px`;
    tray.width = Math.round(rack.clientWidth * dpr);
    tray.height = Math.round(rack.clientHeight * dpr);
    this.css = this.cell / dpr;
    this.bulbs = bulbSpots(map, this.cell, this.pad);
    this.plate.width = board.width;
    this.plate.height = board.height;
    this.paintPlate();
    this.box = null;
    this.fitted = this.room();
    this.paintFever();
    this.wake();
  }

  // ============================================================ big moments

  /** From a combo of 5 the board glows, hotter as the combo grows, until the combo breaks. */
  paintFever() {
    const { halo, view: v, node } = this;
    const on = v.combo >= FEVER && this.run?.phase !== 'over' && !!this.cell;
    // Gold, then orange, then every color in turn: colors that stand out against the sky.
    const heat = !on ? -1 : v.combo >= 12 ? 2 : v.combo >= 8 ? 1 : 0;
    halo.classList.toggle('on', on);
    halo.classList.toggle('rainbow', heat === 2);
    node.wrap.classList.toggle('fever', on);
    if (!on) return;
    const key = `${this.fitted}|${heat}|${this.plate.width}x${this.plate.height}`;
    if (this.haloKey === key) return;
    this.haloKey = key;
    const { plate, dpr } = this;
    const m = Math.round(HALO * dpr);
    const color = ['#ffd23a', '#ff7a1a', '#ff3d9a'][heat];
    halo.width = plate.width + m * 2;
    halo.height = plate.height + m * 2;
    halo.style.width = `${halo.width / dpr}px`;
    halo.style.height = `${halo.height / dpr}px`;
    // The board's outline in the glow's color, whatever the map's shape.
    const ink = (this.haloInk ||= document.createElement('canvas'));
    ink.width = plate.width;
    ink.height = plate.height;
    const s = ink.getContext('2d');
    s.drawImage(plate, 0, 0);
    s.globalCompositeOperation = 'source-in';
    s.fillStyle = color;
    s.fillRect(0, 0, ink.width, ink.height);
    const g = halo.getContext('2d');
    g.clearRect(0, 0, halo.width, halo.height);
    g.shadowColor = color;
    // A wide soft glow, each pass brighter...
    g.shadowBlur = m * 0.9;
    for (let i = 0; i < 3; i++) g.drawImage(ink, m, m);
    // ...and a bright rim hugging the frame.
    g.shadowBlur = m * 0.3;
    const rim = Math.max(2, Math.round(3.5 * dpr));
    for (let a = 0; a < 8; a++) g.drawImage(ink, m + Math.round(Math.cos(a * Math.PI / 4) * rim), m + Math.round(Math.sin(a * Math.PI / 4) * rim));
  }

  /** The score on fire. `on` false puts it out at once. */
  burn(on = true) {
    const { goalbar, score } = this.node;
    clearTimeout(this.burning);
    for (const node of [goalbar, score]) node.classList.remove('fire');
    if (!on) return;
    void goalbar.offsetWidth; // start the flicker again
    for (const node of [goalbar, score]) node.classList.add('fire');
    this.burning = setTimeout(() => this.burn(false), 2500);
  }

  /** One clear beat the whole goal: the score bar catches fire, as a hand does in Balatro. */
  ignite() {
    const box = this.node.goalbar.getBoundingClientRect();
    this.fx.fire(box.left + 8, box.top + box.height * 0.55, box.width - 16, { life: 2.3 });
    this.burn();
    sound.fire();
    buzz.go([20, 30, 50]);
    if (this.lit) return;
    this.lit = true; // the words once a level; the fire every time
    this.fx.label(innerWidth / 2, box.bottom + 24, 'One shot!', { size: 32, colors: ['#fff3b0', '#ff8a1a'], life: 1.3, rise: 16, tilt: -0.06, wait: 90 });
  }

  /** The boss is beaten: its sticker bursts, and it has a last word. */
  bossPop(fast) {
    const bar = this.node.bossbar;
    if (bar.hidden || this.popped) return;
    this.popped = true;
    const pic = $('.sticker', bar);
    const words = $('span', bar);
    const line = BOSS_TALK[this.run.boss.id]?.[1];
    if (line && words) words.innerHTML = `<b>${E.bossName(this.run.boss)}</b><q>${line}</q>`;
    bar.classList.add('bested');
    if (fast || !pic) return;
    if (calm()) { pic.style.opacity = 0; return; }
    move(pic, [{ transform: 'none' }, { transform: 'scale(1.4) rotate(-14deg)', offset: 0.4 }, { transform: 'scale(1.55) rotate(10deg)', offset: 0.72 }, { transform: 'scale(0)', opacity: 0 }], { duration: 560, easing: 'ease-in', fill: 'forwards' });
    setTimeout(() => {
      if (this.root.hidden) return;
      const [x, y] = middle(pic);
      this.fx.cubes(x, y, 44, 4, 12, 1.1);
      this.fx.stars(x, y, 14, { power: 1.3, size: 20, five: true });
      this.fx.ring(x, y, 10, 80, { width: 10, color: '#fff' });
      sound.bossPop();
      buzz.go([30, 20, 40]);
    }, 500);
  }

  /** Middle of a square, in page coordinates. */
  spot(i) {
    return this.fromBoard(FRAME + (E.colOf(i) + 0.5) * this.css, FRAME + (E.rowOf(i) + 0.5) * this.css);
  }

  /** The square at a point on the page, or -1. */
  cellAt(x, y) {
    const [bx, by] = this.toBoard(x, y);
    const [c, r] = [Math.floor((bx - FRAME) / this.css), Math.floor((by - FRAME) / this.css)];
    return c >= 0 && c < this.map.w && this.map.on[E.at(r, c)] ? E.at(r, c) : -1;
  }

  /** The middle of the board, in page coordinates. */
  center() {
    const { board } = this.node;
    return this.fromBoard(board.offsetWidth / 2, board.offsetHeight / 2);
  }

  /**
   * In 3D the board lies back, and a point on it isn't where it was laid out. These turn a point on the board, in CSS
   * pixels from its top-left corner as laid out, into a point on the page and back, through its tilt.
   */
  tilt() {
    const { board, wrap } = this.node;
    if (!this.root.classList.contains('threed')) return null;
    const style = getComputedStyle(board);
    if (!style.transform || style.transform === 'none') return null;
    const box = wrap.getBoundingClientRect();
    const [ox, oy] = style.transformOrigin.split(' ').map(parseFloat);
    return { m: new DOMMatrix(style.transform), left: box.left + board.offsetLeft, top: box.top + board.offsetTop, ox, oy };
  }

  fromBoard(bx, by) {
    const t = this.tilt();
    if (!t) {
      const box = this.box || this.node.board.getBoundingClientRect();
      return [box.left + bx, box.top + by];
    }
    const p = t.m.transformPoint(new DOMPoint(bx - t.ox, by - t.oy, 0, 1));
    return [t.left + t.ox + p.x / p.w, t.top + t.oy + p.y / p.w];
  }

  toBoard(x, y) {
    const t = this.tilt();
    if (!t) {
      const box = this.node.board.getBoundingClientRect();
      return [x - box.left, y - box.top];
    }
    // The flat board is the plane z = 0: solve the tilt's projection backwards for the point on it.
    const { m } = t;
    const [sx, sy] = [x - t.left - t.ox, y - t.top - t.oy];
    const [a, b, e] = [m.m11 - sx * m.m14, m.m21 - sx * m.m24, sx * m.m44 - m.m41];
    const [c, d, f] = [m.m12 - sy * m.m14, m.m22 - sy * m.m24, sy * m.m44 - m.m42];
    const det = a * d - b * c || 1e-9;
    return [(e * d - b * f) / det + t.ox, (a * f - e * c) / det + t.oy];
  }

  /** "the game needs an update": the board lies back in 3D, and its squares stand up off it. */
  setThreed(on, fast = false) {
    const { classList } = this.root;
    if (classList.contains('threed') === on) return;
    if (fast) classList.add('snap');
    classList.toggle('threed', on);
    if (fast) requestAnimationFrame(() => classList.remove('snap'));
    this.depth = on ? (calm() ? 0.5 : 1) : 0;
    this.wake();
  }

  // ============================================================ drawing

  wake() { this.dirty = true; this.fx.wake(); }

  live(now) {
    return !!this.drag || !!this.back || !!this.aim || !!this.lava || this.anims.size > 0 || this.waves.length > 0 || !!this.turn || now < Math.max(0, ...this.view.born.filter(Boolean)) + 520 || now < this.party || now < this.until || C.live(this, now);
  }

  frame(now) {
    if (this.root.hidden || !this.run || !this.cell) return false;
    const { combo } = this.view;
    if (this.dirty || this.live(now)) {
      this.dirty = false;
      this.drawBoard(now);
      this.drawTray(now);
    }
    if (this.live(now)) return true;
    // Only the bulbs are moving: draw when they change, not 60 times a second.
    clearTimeout(this.blink);
    if (combo) this.blink = setTimeout(() => this.wake(), this.pace());
    return false;
  }

  pace() { return Math.max(80, 250 - this.view.combo * 26); }

  drawBulbs(now) {
    const { g, dpr, view: { combo } } = this;
    const party = now < this.party;
    const step = combo || party ? Math.floor(now / (party ? 90 : this.pace())) : 0;
    const r = 3.7 * dpr;
    this.bulbs.forEach(([x, y], i) => {
      // In the last fight on a haunted map they go dark, and come back on grey.
      const lamp = D.lamp(this, i, now);
      const on = lamp !== 'dark' && (party || (combo >= 3 ? (i + step) % 2 === 0 : combo ? (i + step) % 3 === 0 : false));
      const color = lamp === 'grey' ? '#eef1f8' : party || combo >= 5 ? PAINT[(i + step) % 5].lite : combo >= 3 ? '#ffd23a' : '#fff3a0';
      if (on) {
        g.globalAlpha = 0.5; g.fillStyle = color;
        g.beginPath(); g.arc(x, y, r * 1.9, 0, 7); g.fill();
        g.globalAlpha = 1;
      }
      const [off, shine] = { gold: ['#c79a3c', '#ecd08a'], grey: ['#8e95ab', '#c6cbd9'], dark: ['#2c2a44', '#3d3b58'] }[lamp];
      g.fillStyle = INK; g.beginPath(); g.arc(x, y, r * 1.22, 0, 7); g.fill();
      g.fillStyle = on ? color : off; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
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
    if (map.holes.length) paintEyes(g, map, cell, pad, this.gaze(now));

    const ghost = this.drag?.ghost;
    if (this.turn) {
      // Everything swirls to its new place, a bit smaller on the way so it stays inside the cabinet.
      const p = clamp((now - this.turn) / 460, 0, 1);
      const left = 1 - spring(p);
      const small = 1 - 0.28 * Math.sin(Math.PI * clamp(left, 0, 1));
      g.translate(width / 2, height / 2);
      if (map.turn === 'flip') g.scale((1 - 2 * left) * small, small);
      else {
        g.scale((small * width) / height, small);
        g.rotate((map.turn === 'half' ? -Math.PI : -Math.PI / 2) * left);
        g.scale(height / width, 1);
      }
      g.translate(-width / 2, -height / 2);
      if (p >= 1) this.turn = null;
    }
    this.waves = this.waves.filter((w) => now < w.t0 + 620);
    C.drawUnder(this, g, now);

    if (ghost) {
      const art = square({ c: this.drag.piece.color, g: this.drag.piece.effect }, cell);
      const lit = ghost.lines.size > 0;
      for (const i of ghost.cells) {
        const [x, y] = [pad + E.colOf(i) * cell, pad + E.rowOf(i) * cell];
        g.globalAlpha = lit ? 0.9 : 0.46;
        g.drawImage(art, x, y, cell, cell);
        if (!lit) {
          g.globalAlpha = 0.75; g.strokeStyle = '#fff'; g.lineWidth = Math.max(1.5, cell * 0.045);
          g.beginPath(); g.roundRect(x + cell * 0.05, y + cell * 0.05, cell * 0.9, cell * 0.9, cell * 0.18); g.stroke();
        }
      }
      g.globalAlpha = 1;
    }

    const lava = this.lavaCells();
    this.lava = lava.size > 0;
    const stars = this.stars || map.stars;
    for (const i of map.cells) {
      let a = this.anims.get(i);
      if (a && now >= a.t0 + a.dur) { this.anims.delete(i); a = null; }
      const what = v.board[i] || a?.cell;
      if (!what) continue;
      const [r, c] = [E.rowOf(i), E.colOf(i)];
      let [sx, sy, dx, dy, spin, shine, over, glow] = [1, 1, 0, 0, 0, 0, 0, 0];
      if (lava.has(i)) {
        // Lines a Volcano Kit holds back bubble until it erupts.
        glow = 0.5 + 0.5 * Math.sin(now / 150 - (r + c) * 0.7);
        sx = sy = 1 + 0.045 * glow;
      }

      if (ghost?.lines.has(i)) {
        // A wave of the held block's color runs through every line it would finish.
        const q = 0.5 + 0.5 * Math.sin(now / 85 - (r + c) * 0.75);
        sx = sy = 1 + 0.06 * q;
        over = what.k ? 0 : 1;
        shine = 0.34 * q * q;
      }
      if (a) {
        const p = (now - a.t0) / a.dur;
        if (p < 0) {
          if (a.kind === 'grow') continue;
          if (a.kind === 'slide') dy -= a.rise;
          if (a.kind === 'shift') { dx += a.dx || 0; dy += a.dy || 0; }
        } else if (a.kind === 'shift') {
          // A champion pushed it: it slides over from where it was.
          const k = 1 - out(clamp(p, 0, 1));
          dx += (a.dx || 0) * k; dy += (a.dy || 0) * k;
        } else if (a.kind === 'slide') {
          // Gravity: it falls from `rise` squares higher, faster and faster, and lands with a squash.
          const q = clamp(p / 0.7, 0, 1);
          dy -= a.rise * (1 - q * q);
          if (p > 0.7) { const k = Math.sin(Math.PI * (p - 0.7) / 0.3) * 0.24; sy *= 1 - k; sx *= 1 + k * 0.7; dy += (k * 0.5); }
        } else if (a.kind === 'drop') {
          const k = Math.exp(-5 * p) * Math.cos(13 * p);
          sy *= 1 - 0.32 * k; sx *= 1 + 0.2 * k;
          shine = 0.65 * (1 - p) ** 3;
        } else if (a.kind === 'pop') {
          const k = p < 0.3 ? 1 + 0.34 * out(p / 0.3) : 1.34 * (1 - ((p - 0.3) / 0.7) ** 1.4);
          sx = sy = Math.max(0, k); spin = a.spin * p; shine = 0.9 * (1 - p * 0.5);
        } else if (a.kind === 'grow') sx = sy = spring(p);
        else if (a.kind === 'jelly') {
          const k = Math.exp(-3.6 * p) * Math.sin(19 * p);
          sx = 1 + 0.3 * k; sy = 1 - 0.3 * k;
        } else if (a.kind === 'hop') {
          const k = Math.sin(Math.PI * clamp(p / 0.7, 0, 1));
          dy -= 0.42 * k; sy *= 1 + 0.1 * k; shine = 0.4 * k;
        } else if (a.kind === 'fall') {
          dy += p * p * 9; dx += a.spin * p * 0.4; spin = a.spin * p * 2;
        } else if (a.kind === 'sweep') {
          // Swept off the board by a hand, from right to left.
          dx -= p * p * 12; dy += p * p * 2.5 - Math.sin(Math.PI * p) * 0.7; spin = a.spin * p * 2.4;
        } else if (a.kind === 'rewind') {
          // A placement played backwards: it stretches up off the board and is gone, back to the tray.
          const k = clamp(p, 0, 1);
          dy -= 0.8 * k * k; sy *= 1 + 0.3 * Math.sin(Math.PI * k) - 0.9 * k ** 3; sx *= 1 - 0.25 * Math.sin(Math.PI * k) - 0.7 * k ** 3;
          spin = -a.spin * k; shine = 0.6 * k;
        }
      }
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
      let y = pad + (r + 0.5 + dy) * cell + ((1 - sy) * cell * (a?.kind === 'drop' ? 1 : 0)) / 2;
      if (spin) { g.save(); g.translate(x, y); g.rotate(spin); g.translate(-x, -y); }
      if (this.depth) {
        // In 3D every square is a little box: its front shows under it, and it stands up off the board.
        const up = cell * 0.17 * this.depth;
        g.fillStyle = paintOf(what.k === 'crown' ? 'gilt' : what.c).deep;
        g.beginPath(); g.roundRect(x - w / 2 + 1, y - h / 2, w - 2, h, cell * 0.2); g.fill();
        g.globalAlpha = 0.35; g.fillStyle = '#000';
        g.beginPath(); g.roundRect(x - w / 2 + 1, y - h / 2 + h * 0.55, w - 2, h * 0.45, cell * 0.2); g.fill();
        g.globalAlpha = 1;
        y -= up;
      }
      g.drawImage(square(what, cell), x - w / 2, y - h / 2, w, h);
      if (what.k === 'crown') this.drawGrabbed(g, what, x, y, w, now);
      if (what.p2) D.markP2(g, x, y - h * 0.04, w);
      if (over) { g.globalAlpha = over; g.drawImage(square({ c: this.drag.piece.color, g: what.g }, cell), x - w / 2, y - h / 2, w, h); g.globalAlpha = 1; }
      if (shine > 0.01) {
        g.globalAlpha = Math.min(1, shine); g.fillStyle = '#fff';
        g.beginPath(); g.roundRect(x - w / 2 + 1, y - h / 2 + 1, Math.max(0, w - 2), Math.max(0, h - 2), cell * 0.2); g.fill();
        g.globalAlpha = 1;
      }
      if (glow) {
        g.globalAlpha = 0.2 + 0.35 * glow; g.fillStyle = '#ff7a1a';
        g.beginPath(); g.roundRect(x - w / 2 + 1, y - h / 2 + 1, Math.max(0, w - 2), Math.max(0, h - 2), cell * 0.2); g.fill();
        g.globalAlpha = 1;
      }
      if (stars.has(i) && v.board[i]) {
        star(g, x, y, cell * 0.2); g.lineJoin = 'round'; g.lineWidth = cell * 0.1; g.strokeStyle = INK; g.stroke();
        g.fillStyle = '#ffe14a'; g.fill();
      }
      if (this.middle?.has(i) && v.board[i]) target(g, x + cell * 0.27, y - cell * 0.27, cell * 0.12);
      if (spin) g.restore();
    }

    D.drawPrint(this, g, now);
    C.drawOver(this, g, now);
    if (this.aim) this.drawAim(g, now);

    if (v.x >= 0) {
      // A Treasure Map's X: clear the square under it.
      const [x, y] = [pad + (E.colOf(v.x) + 0.5) * cell, pad + (E.rowOf(v.x) + 0.5) * cell];
      const k = cell * 0.24;
      g.lineCap = 'round';
      for (const [width, color] of [[0.24, INK], [0.13, '#ff3b50']]) {
        g.lineWidth = cell * width; g.strokeStyle = color;
        g.beginPath(); g.moveTo(x - k, y - k); g.lineTo(x + k, y + k); g.moveTo(x + k, y - k); g.lineTo(x - k, y + k); g.stroke();
      }
    }

    if (v.cat >= 0) {
      const img = stickerImage('cat');
      const s = cell * (0.98 + 0.03 * Math.sin(now / 500));
      const tall = img.naturalWidth ? img.naturalHeight / img.naturalWidth : 1;
      if (img.complete && img.naturalWidth) g.drawImage(img, pad + (E.colOf(v.cat) + 0.5) * cell - s / 2, pad + (E.rowOf(v.cat) + 0.5) * cell - (s * tall) / 2, s, s * tall);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
  }

  /** A crown he set on the board, on its square, bobbing a little. */
  drawGrabbed(g, what, x, y, w, now) {
    const tile = this.run.tiles.find((t) => t.uid === what.uid);
    const img = tile && stickerImage(tile.id);
    if (!img?.complete || !img.naturalWidth) return;
    const s = w * (0.84 + 0.04 * Math.sin(now / 260 + what.uid));
    const tall = img.naturalHeight / img.naturalWidth;
    g.drawImage(img, x - s / 2, y - (s * tall) / 2, s, s * tall);
    this.until = Math.max(this.until, now + 100);
  }

  /** The squares of the full lines a Volcano Kit is holding back, as the screen shows them now. */
  lavaCells() {
    const { run, view: v, map } = this;
    if ((run.phase !== 'play' && run.phase !== 'hit') || !E.hasTile(run, 'volcano')) return NONE;
    const { rows, cols } = E.fullLines(run, v.board);
    return rows.length || cols.length ? new Set([...rows.flatMap((n) => map.rows[n]), ...cols.flatMap((n) => map.cols[n])]) : NONE;
  }

  /** Eyes follow the block in the player's hand. */
  gaze(now) {
    if (!this.drag) return undefined;
    const [at, [x, y]] = [this.held(now), this.center()];
    return [(at.x - x) / (this.css * 4), (at.y - y) / (this.css * 4)].map((n) => clamp(n, -1, 1));
  }

  /** Where a booster can go, and what it would hit. */
  drawAim(g, now) {
    const { aim, cell, pad } = this;
    if (aim.def.target === 'shape') return;
    const q = 0.5 + 0.5 * Math.sin(now / 170);
    const paint = (i, color, alpha) => {
      const [x, y] = [pad + E.colOf(i) * cell, pad + E.rowOf(i) * cell];
      g.globalAlpha = alpha; g.fillStyle = color;
      g.beginPath(); g.roundRect(x + cell * 0.04, y + cell * 0.04, cell * 0.92, cell * 0.92, cell * 0.2); g.fill();
      g.globalAlpha = Math.min(1, alpha * 2.2); g.strokeStyle = '#fff'; g.lineWidth = Math.max(1.5, cell * 0.06); g.stroke();
      g.globalAlpha = 1;
    };
    if (aim.cells.length) for (const i of aim.cells) paint(i, aim.ok ? '#fff' : '#fb3b50', aim.ok ? 0.42 + 0.14 * q : 0.5);
    else for (const i of aim.spots) paint(i, '#fff', 0.07 + 0.13 * q);
  }

  /** A block of the tray. One that has just left the bag for good is still there until the show takes it away. */
  trayPiece(id) {
    if (id == null) return null;
    const piece = E.pieceOf(this.run, id) || this.known.get(id) || null;
    this.known.set(id, piece);
    return piece;
  }

  traySize() {
    const n = Math.max(1, this.view.tray.length || 3);
    let [wide, tall] = [3.3, 3.3];
    for (const id of this.view.tray) {
      const piece = this.trayPiece(id);
      if (!piece) continue;
      wide = Math.max(wide, SHAPES[piece.shape].w);
      tall = Math.max(tall, SHAPES[piece.shape].h);
    }
    const { width, height } = this.node.tray;
    return Math.floor(Math.min(((width / n) * 0.88) / wide, (height * 0.92) / tall, this.cell * 0.7));
  }

  drawTray(now) {
    const { tg: g, view: v, run } = this;
    const { width, height } = this.node.tray;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, width, height);
    const n = v.tray.length;
    if (!n) return;
    const size = this.traySize();
    const slot = width / n;
    const first = E.peeking(run) ? v.tray.findIndex((id) => id != null) : -1;
    const held = v.hold ? v.tray.findIndex((id) => id != null) : -1; // his hand is on every block after this one
    v.tray.forEach((id, i) => {
      if (id == null || this.drag?.slot === i || this.back?.slot === i) return;
      const p = (now - (v.born[i] || 0)) / 480;
      if (p <= 0) return;
      const piece = this.trayPiece(id);
      if (!piece) return;
      const shape = SHAPES[piece.shape];
      const k = spring(p);
      g.save();
      g.translate(slot * (i + 0.5), height / 2);
      g.rotate((1 - k) * (i % 2 ? 0.7 : -0.7));
      g.scale(k, k);
      if (first >= 0 && i > first) { this.drawMystery(g, Math.min(slot, height) * 0.6); g.restore(); return; }
      if (this.aim?.fed?.includes(i)) {
        // On the menu: lit up, and shaking.
        g.beginPath(); g.arc(0, 0, Math.min(slot, height) * 0.48, 0, Math.PI * 2);
        g.fillStyle = 'rgba(255, 225, 74, .34)'; g.fill();
        g.strokeStyle = '#ffe14a'; g.lineWidth = Math.max(2, size * 0.09); g.stroke();
        g.translate(Math.sin(now / 17 + i) * size * 0.05, 0);
      } else if (this.aim?.def.target === 'shape') { const q = 1 + 0.05 * Math.sin(now / 150 + i); g.scale(q, q); }
      // A block that fits nowhere is dimmed.
      if (run.phase === 'play' && !this.seq.busy && !this.hasRoom(shape)) g.globalAlpha = 0.36;
      const [x, y] = [(-shape.w * size) / 2, (-shape.h * size) / 2];
      const solid = g.globalAlpha;
      g.globalAlpha = solid * 0.26; g.fillStyle = INK;
      for (const [r, c] of shape.cells) { g.beginPath(); g.roundRect(x + c * size, y + r * size + size * 0.2, size, size, size * 0.2); g.fill(); }
      g.globalAlpha = solid;
      const art = square({ c: piece.color, g: piece.effect }, size);
      for (const [r, c] of shape.cells) g.drawImage(art, x + c * size, y + r * size, size, size);
      if (held >= 0 && i > held) this.drawPinned(g, Math.min(slot, height), now, i);
      g.restore();
      g.globalAlpha = 1;
    });
    C.drawTray(this, g, now);
  }

  /** His grey fingertips pressing down on a block of the tray: it's his until the ones before it are placed. */
  drawPinned(g, s, now, i) {
    g.globalAlpha = 0.5;
    g.fillStyle = '#20243a';
    g.beginPath(); g.roundRect(-s * 0.42, -s * 0.42, s * 0.84, s * 0.84, s * 0.16); g.fill();
    g.globalAlpha = 1;
    const press = Math.sin(now / 260 + i) * s * 0.012;
    g.lineJoin = 'round';
    g.lineWidth = Math.max(2, s * 0.03);
    g.strokeStyle = INK;
    for (let k = 0; k < 4; k++) {
      const fx = (k - 1.5) * s * 0.15;
      const top = -s * (0.06 + (k === 1 || k === 2 ? 0.08 : 0)) + press;
      g.save();
      g.translate(fx, 0);
      g.rotate(-0.08 + k * 0.05);
      g.fillStyle = '#e6e9f2';
      g.beginPath(); g.roundRect(-s * 0.06, top, s * 0.12, s * 0.62, [s * 0.06, s * 0.06, 0, 0]); g.fill(); g.stroke();
      g.fillStyle = '#c3c9da';
      g.beginPath(); g.roundRect(-s * 0.04, top + s * 0.03, s * 0.08, s * 0.06, s * 0.03); g.fill();
      g.restore();
    }
  }

  /** Can this block go anywhere, also after turning it with a Fidget Spinner? */
  hasRoom(shape) {
    const turns = E.hasTile(this.run, 'spinner') ? 4 : 1;
    for (let i = 0, s = shape; i < turns; i++, s = SHAPES[s.turned]) if (E.fitsAnywhere(this.run, s)) return true;
    return false;
  }

  /** Peekaboo hides every block but the next one. */
  drawMystery(g, s) {
    g.fillStyle = INK; g.beginPath(); g.roundRect(-s / 2 - 3, -s / 2 - 3, s + 6, s + 10, s * 0.26); g.fill();
    g.fillStyle = '#7a3ff0'; g.beginPath(); g.roundRect(-s / 2, -s / 2, s, s + 3, s * 0.24); g.fill();
    g.fillStyle = '#b98bff'; g.beginPath(); g.roundRect(-s / 2, -s / 2, s, s * 0.94, s * 0.24); g.fill();
    g.font = `${s * 0.7}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
    g.strokeStyle = INK; g.lineWidth = s * 0.16; g.strokeText('?', 0, s * 0.25);
    g.fillStyle = '#fff'; g.fillText('?', 0, s * 0.25);
  }

  /** The block under the finger, or on its way to wherever it goes next. */
  drawHeld(g, now) {
    const draw = (piece, x, y, size, tilt = 0, high = 1) => {
      const shape = SHAPES[piece.shape];
      const art = square({ c: piece.color, g: piece.effect }, size * this.fx.dpr);
      g.translate(x, y);
      g.rotate(tilt);
      const [left, top] = [(-shape.w * size) / 2, (-shape.h * size) / 2];
      g.globalAlpha = 0.28 * high; g.fillStyle = INK;
      for (const [r, c] of shape.cells) { g.beginPath(); g.roundRect(left + c * size + size * 0.08 * high, top + r * size + size * 0.34 * high, size, size, size * 0.2); g.fill(); }
      g.globalAlpha = 1;
      for (const [r, c] of shape.cells) g.drawImage(art, left + c * size, top + r * size, size, size);
    };
    const { drag: d, back: b } = this;
    if (d) {
      const at = this.held(now);
      const dt = Math.max(0.001, (now - (d.seen || now - 16)) / 1000);
      const speed = (at.x - (d.lastX ?? at.x)) / dt;
      d.seen = now; d.lastX = at.x;
      d.tilt = (d.tilt || 0) + (clamp(speed * 0.00042, -0.24, 0.24) - (d.tilt || 0)) * Math.min(1, dt * 13);
      draw(d.piece, at.x, at.y, at.size, d.tilt);
    } else if (b) {
      const p = clamp((now - b.t0) / b.ms, 0, 1);
      const k = b.land ? p * p : b.bin ? p * p : spring(p);
      if (p >= 1) { this.back = null; this.fx.held = null; this.wake(); return; }
      draw(b.piece, b.x + (b.tx - b.x) * k, b.y + (b.ty - b.y) * k, Math.max(2, b.size + (b.tsize - b.size) * k), (b.tilt || 0) * (1 - p) + (b.bin ? p * 3 : 0), 1 - p);
    } else this.fx.held = null;
  }

  hold() { this.fx.held = (g, now) => this.drawHeld(g, now); this.wake(); }

  /** Where the held block is now, in page coordinates. `done`: where it is heading. */
  held(now = performance.now(), done = false) {
    const d = this.drag;
    const p = done ? 1 : clamp((now - d.t0) / 260, 0, 1);
    const k = spring(p);
    const shape = SHAPES[d.piece.shape];
    const small = this.traySize() / this.dpr;
    const lift = d.touch ? (LIFT + (shape.h * this.css) / 2 + Math.max(0, d.startY - d.y) * REACH) * out(clamp(p * 2, 0, 1)) : 0;
    return { x: d.x, y: d.y - lift, size: small + (this.css - small) * k };
  }

  slotCenter(i) {
    const box = this.node.tray.getBoundingClientRect();
    return [box.left + (box.width / this.view.tray.length) * (i + 0.5), box.top + box.height / 2];
  }

  // ============================================================ dragging

  grab(e) {
    sound.unlock();
    if (this.drag || this.tap || !this.run || e.button > 0) return;
    const box = this.node.tray.getBoundingClientRect();
    const n = this.view.tray.length;
    const i = n ? clamp(Math.floor(((e.clientX - box.left) / box.width) * n), 0, n - 1) : -1;
    if (i < 0) return;
    // A tap chooses this block. A drag still plays it, so pressing Swap by mistake costs nothing.
    if (!this.aim) this.lift(e, i);
    else if (this.aim.def.target === 'shape') this.tap = { slot: i, x: e.clientX, y: e.clientY, pointer: e.pointerId };
  }

  lift(e, i) {
    const id = this.run.level.tray[i];
    if (id == null || this.view.tray[i] !== id) { this.seq.speed = 4; return; }
    if (!E.canPlay(this.run, i)) {
      if (this.run.phase === 'play') {
        sound.deny();
        toast(E.champHeld(this.run).includes(i) ? 'Sweetheart is holding that one! Clear a line to free it.' : this.view.hold ? 'He’s holding the rest. One at a time.' : 'Place the first block to see the next one.');
      }
      return;
    }
    e.preventDefault();
    this.back = null;
    this.drag = { slot: i, piece: E.pieceOf(this.run, id), x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, t0: performance.now(), touch: e.pointerType !== 'mouse', pointer: e.pointerId, moved: 0, ghost: null };
    this.seq.speed = Math.max(2.6, this.base);
    sound.pick();
    buzz.go(8);
    this.aside();
    this.hold();
  }

  move(e) {
    const { tap } = this;
    if (tap?.pointer === e.pointerId && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 12) {
      this.cancelAim();
      this.lift(e, tap.slot);
    }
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
    const { map } = this;
    const shape = SHAPES[d.piece.shape];
    if (d.moved > 6) {
      const at = this.held(performance.now(), true);
      const [bx, by] = this.toBoard(at.x, at.y);
      const x = (bx - FRAME) / this.css - shape.w / 2;
      const y = (by - FRAME) / this.css - shape.h / 2;
      let best = null;
      for (let r = Math.floor(y - 1); r <= y + 2; r++) {
        for (let c = Math.floor(x - 1); c <= x + 2; c++) {
          const far = Math.hypot(r - y, c - x);
          if (far < 1.15 && (!best || far < best.far) && E.fits(this.run, shape, r, c)) best = { r, c, far };
        }
      }
      if (best) {
        if (old && old.r === best.r && old.c === best.c) { d.ghost = old; return; }
        const { rows, cols, pattern } = E.previewLines(this.run, d.slot, best.r, best.c);
        const lines = new Set([...rows.flatMap((n) => map.rows[n]), ...cols.flatMap((n) => map.cols[n])]);
        d.ghost = { r: best.r, c: best.c, cells: shape.cells.map(([y2, x2]) => E.at(best.r + y2, best.c + x2)), lines, pattern };
        if (lines.size && !this.seq.busy) { buzz.go(7); sound.tease(rows.length + cols.length); }
      }
    }
    if (this.seq.busy || old?.pattern === d.ghost?.pattern) return;
    if (d.ghost?.pattern) {
      const { id, name } = d.ghost.pattern;
      const value = E.patternValue(this.run, id);
      this.setCall(name, `Level ${E.hasQuirk(this.run, 'judge') ? 1 : E.patternLevel(this.run, id)}`);
      this.setEq(value.points, value.boost + this.view.combo * E.comboStep(this.run));
    } else this.idleCall();
  }

  drop(e, cancelled = false) {
    const chosen = this.tap;
    if (chosen && chosen.pointer === e?.pointerId) {
      this.tap = null;
      if (!cancelled) this.aimed(chosen.slot);
      return;
    }
    const d = this.drag;
    if (!d || (e && e.pointerId !== d.pointer)) return;
    sound.unlock();
    const at = this.held();
    const { slot, piece, ghost, tilt } = d;
    this.drag = null;
    this.seq.speed = this.base;
    const go = (to) => { this.back = { piece, slot, ...at, tilt, t0: performance.now(), ...to }; this.hold(); };

    if (!cancelled && ghost) {
      const shape = SHAPES[piece.shape];
      const [tx, ty] = this.fromBoard(FRAME + (ghost.c + shape.w / 2) * this.css, FRAME + (ghost.r + shape.h / 2) * this.css);
      this.hint('');
      go({ tx, ty, tsize: this.css, ms: 62, land: true });
      this.act(() => E.place(this.run, slot, ghost.r, ghost.c));
      return;
    }
    this.aside();
    const tap = !cancelled && d.moved < 9 && performance.now() - d.t0 < 400;
    if (tap && E.hasTile(this.run, 'spinner') && this.act(() => E.rotate(this.run, slot))) { this.fx.held = null; return; }
    const [tx, ty] = this.slotCenter(slot);
    go({ tx, ty, tsize: this.traySize() / this.dpr, ms: tap ? 260 : 380 });
    if (!tap) sound.back();
    if (this.seq.busy) return;
    this.idleCall();
    this.settled(); // the last animation may have ended while the block was in hand
  }

  // ============================================================ swaps and boosters

  /**
   * Ask the player to point at something. `def`: its name, what to ask, and the kind of target.
   * `go` gets the target, and returns false if it can't be that one.
   */
  ask(def, go, more = {}) {
    this.setAim({ def, go, spots: new Set(), cells: [], cell: -1, ok: true, ...more });
    this.hint('');
    this.prompt(def.name, def.ask, def.target === 'shape');
    this.wake();
  }

  /** What to point at, and a way out. */
  prompt(name, text, needTray) {
    this.notice(`<span><b>${name}</b><small>${text}</small></span><button class="candy blue small" data-do="cancelAim"><span>Cancel</span></button>`, needTray);
  }

  setAim(aim) {
    this.aim = aim;
    this.tap = null;
    this.node.bin.classList.toggle('on', !!aim?.swap);
  }

  /** The player pointed at a space on the board, or at a slot of the tray. What gets it may ask for one 'more'. */
  aimed(target) {
    const { aim } = this;
    this.setAim(null);
    const done = aim.go(target);
    if (done === true) return;
    this.setAim(aim);
    if (!done) sound.deny();
  }

  /** The Swap button: the next block that is tapped gets traded. Pressing it again is a way out. */
  askSwap() {
    if (!this.run || this.drag) return;
    sound.unlock();
    if (this.aim?.swap) { sound.back(); this.cancelAim(); return; }
    this.finish();
    const { run } = this;
    if (run.phase !== 'play') return;
    const f = run.level;
    const fee = E.swapCost(run);
    if (!f.tray.some((id, slot) => id != null && E.swapWay(run, slot))) { sound.deny(); toast(E.hasQuirk(run, 'sticky') ? 'No swaps in this level!' : fee && f.swaps > 0 ? `Bandit wants ${fee} coins a swap!` : 'No swaps left this level.'); return; }
    sound.tap();
    buzz.go(8);
    const price = fee ? `, for ${fee} coins` : '';
    const ask = f.swaps > 0 ? `Tap the block to trade${price}.` : E.hasTile(run, 'coinslot') && run.coins > fee ? `Tap the block to trade, for ${fee + 1} coin${fee ? 's' : ''}.` : 'Tap a big block to trade it for free.';
    this.ask({ name: 'Swap', ask, target: 'shape' }, (slot) => this.trade(slot), { swap: true });
  }

  /** The block flies into the button, and a new one pops up. */
  trade(slot) {
    const piece = E.pieceOf(this.run, this.run.level.tray[slot]);
    const [x, y] = this.slotCenter(slot);
    const size = this.traySize() / this.dpr;
    if (!this.act(() => E.swap(this.run, slot))) return false;
    const [tx, ty] = middle($('.pic', this.node.bin));
    this.back = { piece, slot: -1, x, y, size, tx, ty, tsize: 3, tilt: 0, t0: performance.now(), ms: 230, bin: true };
    this.hold();
    return true;
  }

  /** Use a booster right away, or first ask where it should go. */
  useOrAim(i) {
    const def = BOOSTER[this.run.boosters[i]];
    const go = (target) => this.act(() => E.useBooster(this.run, i, target));
    if (def.target === 'none') { if (!go()) sound.deny(); return; }
    if (def.id === 'monster') { this.feed(i, def); return; }
    if (def.id === 'eraser') stickerImage('rubber'); // ready to draw by the time a block is picked
    const spots = new Set(def.target === 'shape' ? [] : this.map.cells.filter((k) => E.canUse(this.run, i, k)));
    this.ask(def, go, { i, spots });
  }

  /** A Trash Monster wants two blocks. A tap offers one, or takes it back, and it eats as soon as it has them all. */
  feed(i, def) {

    const want = E.bites(this.run);
    const fed = [];
    const ask = want > 1 ? def.ask : 'Tap a block in your tray to feed it.';
    this.ask({ ...def, ask }, (slot) => {
      const at = fed.indexOf(slot);
      if (at < 0 && !E.canErase(this.run, ...fed, slot)) return false;
      if (at < 0) fed.push(slot); else fed.splice(at, 1);
      if (fed.length === want) return this.act(() => E.useBooster(this.run, i, fed));
      if (at < 0) sound.pick(); else sound.back();
      buzz.go(8);
      this.prompt(def.name, fed.length ? 'Yum! One more block.' : ask, true);
      return 'more';
    }, { fed });
  }

  cancelAim() {
    this.setAim(null);
    this.notice('');
    this.wake();
    this.app.settled();
  }

  // ============================================================ crowns you tap

  /** Tap a crown: it works at once, or first asks for a block in the tray, a color, or both. */
  tapCrown(uid) {
    const { run } = this;
    const how = E.canTap(run, uid);
    const me = run.tiles.find((t) => t.uid === uid);
    if (!how || !me) { sound.deny(); return; }
    const { name } = TILE[me.id];
    const go = (target) => this.act(() => E.tapTile(run, uid, target));
    if (!how.target) { if (!go()) sound.deny(); return; }
    if (how.target === 'color') { this.pickColor(name, PICK[me.id] || PICK.easel, go); return; }
    this.ask({ name, ask: ASK[me.id] || 'Tap a block in your tray.', target: 'shape' }, (slot) => {
      if (how.target !== 'paint') return go(slot);
      if (!E.canPlay(run, slot)) return false;
      this.pickColor(name, 'Choose its new color.', (k) => go({ slot, color: k }));
      return true;
    });
  }

  /** The colors of this board as big squares over the tray. `done` gets the one that is tapped. */
  pickColor(name, ask, done) {
    this.picking = done;
    this.notice('');
    this.choose(`<h2 class="fat">${name}</h2><p class="ask">${ask}</p><div class="paints">${(this.map.colors || ALL_COLORS).map((k) => `<button data-do="paint" data-arg="${k}" aria-label="${COLORS[k]}"></button>`).join('')}</div><button class="candy blue small" data-do="unpaint"><span>Cancel</span></button>`);
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    this.node.choice.querySelectorAll('[data-do="paint"]').forEach((b, n) => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = Math.round(46 * dpr);
      canvas.getContext('2d').drawImage(square({ c: Number(b.dataset.arg) }, 46 * dpr), 0, 0);
      b.append(canvas);
      move(b, [{ transform: 'scale(0) rotate(-30deg)' }, { transform: 'none' }], { duration: 320, delay: n * 45, fill: 'backwards' });
    });
  }

  /** A color was chosen, or with null the choice was called off. */
  colorPicked(k) {
    const done = this.picking;
    this.picking = null;
    this.node.choice.hidden = true;
    if (k == null || !done) { sound.back(); this.app.settled(); return; }
    if (!done(k)) sound.deny();
  }

  aimAt(e, down = false) {
    const { aim } = this;
    if (!aim || aim.def.target === 'shape' || (!down && !aim.held)) return;
    if (down) { aim.held = true; sound.unlock(); }
    const cell = this.cellAt(e.clientX, e.clientY);
    if (cell === aim.cell && !down) return;
    aim.cell = cell;
    aim.cells = [];
    if (cell >= 0) {
      aim.cells = E.reachOf(this.run, aim.i, cell);
      aim.ok = E.canUse(this.run, aim.i, cell);
      buzz.go(5);
    }
    this.wake();
  }

  aimDone(cancelled = false) {
    const { aim } = this;
    if (!aim?.held) return;
    aim.held = false;
    const { cell, ok } = aim;
    aim.cell = -1;
    aim.cells = [];
    if (cancelled || cell < 0) return;
    if (ok) this.aimed(cell); else sound.deny();
  }

  // ============================================================ playing back events

  /** Show the rest of what is still animating at once. */
  finish() { if (this.seq.busy) { this.seq.flush(); this.app.settled(); } }

  /** Starts the level this run is ready for. */
  begin() {
    const { run } = this;
    this.said = new Set();
    this.act(() => E.light(run));
    move(this.node.wrap, [{ transform: 'scale(.94)' }, { transform: 'none' }], { duration: 420 });
    if (run.round !== 1) return; // the other two had a screen of their own
    this.fx.boom(...this.center(), `Level ${levelName(run.stage, run.round)}`, { sub: `Goal ${fmt(run.level.goal)}`, color: '#1eb2ff', lite: '#a8ecff', size: Math.min(46, innerWidth / 8), life: 1.15 });
  }

  /**
   * Make a move and animate it. `make` calls the engine and returns its events, or null if
   * the move is not allowed. Anything still animating is finished first: the screen has to
   * catch up before the engine moves on, or it would show the result before the move.
   */
  act(make) {
    this.seq.flush();
    const events = make();
    if (!events) return false;
    this.app.save(events);
    this.seq.speed = this.base;
    this.notice('');
    this.node.choice.hidden = true;
    this.play(events);
    return true;
  }

  play(events) {
    let clear = null;
    events.forEach((e, n) => {
      if (e.t === 'lines') {
        // Look ahead: which squares go, which stay, and how many there are to get through.
        const rest = events.slice(n + 1);
        const end = rest.findIndex((x) => x.t === 'score');
        const squares = rest.slice(0, end).filter((x) => x.t === 'square');
        clear = { kept: new Set(rest[end].kept), gain: rest[end].gain, last: new Map(squares.map((x) => [x.i, x])), ms: clamp(560 / Math.max(1, squares.length), 14, 36) };
      }
      if (e.t.startsWith('champ')) C.on(this, e);
      else this[`on_${e.t}`]?.(e, e.t === 'place' ? events[n + 1] : clear);
    });
    this.seq.push(0, () => this.sync());
    this.wake();
  }

  /** Everything has been shown. Hand over to whatever comes next. */
  settled() { this.wake(); this.app.settled(); }

  step(ms, fn) { this.seq.push(ms, (fast) => { fn(fast); this.wake(); }); }
  start(kind, i, dur, extra = {}) { this.anims.set(i, { kind, t0: performance.now() + (extra.wait || 0), dur, spin: rnd(-0.6, 0.6), ...extra }); }

  /** A kick to the whole board. */
  punch(power) {
    if (calm() || power <= 0 || this.shake <= 0) return;
    const p = Math.min(power, 10) * this.shake;
    const at = (x, y, s) => ({ transform: `translate(${x * p}px, ${y * p}px) scale(${1 + s * p * 0.006})` });
    move(this.node.wrap, [at(0, 0, 0), at(0.2, -0.5, 1), at(-0.9, 0.5, 0.8), at(0.8, -0.4, 0.5), at(-0.5, 0.3, 0.2), at(0, 0, 0)], { duration: 260 + p * 20, easing: 'ease-out' });
  }

  tileNode(uid) { return uid && $(`[data-tile="${uid}"]`, this.node.shelf); }
  /** Show the coins. One that lands late never overwrites a newer number. */
  setCoins(n, no = ++this.coinNo) {
    if (no < this.coinSeen) return;
    this.coinSeen = no;
    if (n === this.view.coins) return;
    this.view.coins = n;
    this.node.coins.innerHTML = `${icon('coin')}${n}`;
    bump(this.node.coins);
  }
  /** Coins fly to the purse. The count changes when the last one lands. */
  payCoin(x, y, n, total) {
    const [tx, ty] = middle(this.node.coins);
    const many = clamp(n, 1, 6);
    const no = ++this.coinNo;
    for (let i = 0; i < many; i++) this.fx.orb(x + rnd(-10, 10), y, tx - 24, ty, { art: coinArt(), size: 24, life: 0.5, wait: i * 60, done: () => { sound.coin(); if (i === many - 1) this.setCoins(total, no); } });
  }
  /**
   * A crown that gave a booster slot is gone, and the boosters past the slots left sold for 1 coin each.
   * As when one is sold in the shop, it breaks at the end of the booster slots and its coin flies to the purse.
   */
  sellSpare(e, fast) {
    if (!e.sold) return;
    const spot = !fast && $('.pockets', this.node.shelf)?.lastElementChild;
    if (!spot) { this.setCoins(e.coins); return; }
    const [x, y] = middle(spot);
    this.fx.cubes(x, y, 44, 1, 8);
    this.fx.ring(x, y, 10, 60);
    this.payCoin(x, y, e.sold, e.coins);
  }

  on_place(e, next) {
    this.step(62, () => { this.view.tray[e.slot] = null; });
    this.step(next?.t === 'lines' ? 95 : 30, (fast) => {
      this.box = null;
      for (const i of e.cells) {
        this.view.board[i] = { c: e.color, g: e.effect };
        if (!fast) this.start('drop', i, 380);
      }
      const n = e.cells.length;
      const [c, r] = e.cells.reduce((s, i) => [s[0] + (E.colOf(i) + 0.5) / n, s[1] + (E.rowOf(i) + 0.5) / n], [0, 0]);
      this.from = { c, r, color: e.color };
      if (fast) return;
      this.hint('');
      this.waves.push({ x: c, y: r, t0: performance.now(), power: 0.1 + n * 0.035 });
      for (const i of e.cells) this.fx.stars(...this.spot(i), 2, { power: 0.75, size: 10, colors: ['#fff', paintOf(e.color).hi], spread: this.css * 0.4 });
      if (e.wish) this.wish(e);
      sound.place(n);
      buzz.go(12);
    });
  }

  /** A Wishing Star comes true: the block that landed on a star has an effect for good. */
  wish(e) {
    const node = this.crownNode('wishingstar');
    if (node) bump(node, 1.3, 300);
    const spots = e.cells.map((i) => this.spot(i));
    const x = spots.reduce((s, p) => s + p[0], 0) / spots.length;
    const top = Math.min(...spots.map((p) => p[1]));
    for (const p of spots) this.fx.stars(...p, 4, { power: 1.1, colors: ['#fff', '#ffe14a'] });
    this.fx.label(clamp(x, 60, innerWidth - 60), top - this.css * 0.7, `${EFFECT[e.effect].name}!`, { size: 24, colors: ['#fff', '#ffe58a'], life: 1.2, rise: 10 });
    sound.level(1);
  }

  /** A tapped crown jumps. What it did follows in events of its own. */
  on_tap(e) {
    this.step(e.id === 'claw' ? 120 : 240, (fast) => {
      this.paintShelf();
      const node = this.tileNode(e.uid);
      if (fast || !node) return;
      const [x, y] = middle(node);
      move(node, [{ transform: 'none' }, { transform: 'translateY(-13px) scale(1.26) rotate(-8deg)', offset: 0.35 }, { transform: 'none' }], { duration: 340 });
      this.fx.ring(x, y, 12, 62, { width: 9, color: '#ffe14a' });
      this.fx.stars(x, y, 8, { power: 1.1 });
      sound.tile('times', 4);
      buzz.go(12);
    });
  }

  /** A Volcano Kit held full lines back. They bubble on the board until it erupts. */
  on_waiting(e) {
    this.step(260, (fast) => {
      this.paintShelf(); // its badge counts them
      if (fast) return;
      const node = this.crownNode('volcano');
      if (node) bump(node, 1.25, 280);
      const [x, y] = this.center();
      this.fx.label(x, y - this.css * 2.6, `${e.n} ${e.n === 1 ? 'line waits' : 'lines wait'}`, { size: 26, colors: ['#fff1c4', '#ff9a3c'], life: 0.9, rise: 10 });
      sound.rattle(3);
      buzz.go(10);
    });
  }

  /** Every waiting line goes at once. Its clear scores after this. */
  on_erupt() {
    this.step(560, (fast) => {
      this.from = { c: this.map.w / 2, r: this.map.h / 2, color: 0 };
      if (fast) return;
      this.box = null;
      const [x, y] = this.center();
      const node = this.crownNode('volcano');
      if (node) bump(node, 1.4, 340);
      this.fx.flash(0.3, '#ffc27a');
      this.fx.ring(x, y, 20, this.css * 5.5, { width: 26, color: '#ff8d1a', life: 0.5 });
      this.fx.boom(x, y - this.css * 2.2, 'Eruption!', { color: '#ff5a1c', lite: '#ffd28a', size: Math.min(50, innerWidth / 7.6), life: 1 });
      this.fx.cubes(x, y, this.css, 0, 12, 1.8);
      this.waves.push({ x: this.map.w / 2, y: this.map.h / 2, t0: performance.now(), power: 0.9 });
      this.punch(9);
      sound.slam(1.1);
      sound.rattle(5);
      buzz.go([40, 20, 70]);
    });
  }

  /** A Safety Net pops the fullest lines when no block fits. Its clear scores after this. */
  on_net(e) {
    this.step(460, (fast) => {
      if (fast) return;
      const node = this.tileNode(e.uid);
      if (node) bump(node, 1.35, 320);
      const [x, y] = this.center();
      this.fx.boom(x, y - this.css * 2.2, 'Safety Net!', { color: '#1eb2ff', lite: '#a8ecff', size: Math.min(44, innerWidth / 8.4), life: 0.9 });
      sound.level(1);
      buzz.go(18);
    });
  }

  /** A crown hands over a booster: an Emergency Kit's Patch Kit, or one from a Vending Machine. */
  on_gift(e) {
    this.step(560, (fast) => {
      if (e.coins !== undefined) this.setCoins(e.coins);
      this.paintShelf();
      if (fast) return;
      const from = this.tileNode(e.uid);
      if (from) bump(from, 1.3, 300);
      const to = [...this.node.shelf.querySelectorAll('[data-booster]')].pop();
      if (!to) return;
      const [x, y] = middle(to);
      move(to, [{ transform: 'scale(0) rotate(-90deg)' }, { transform: 'scale(1.3) rotate(10deg)', offset: 0.6 }, { transform: 'none' }], { duration: 520 });
      this.fx.ring(x, y, 10, 64, { width: 10 });
      this.fx.stars(x, y, 12, { power: 1.3 });
      this.fx.label(x, y + 34, `${BOOSTER[e.id].name}!`, { size: 22, colors: ['#fff', '#e2bdff'], life: 1.1, rise: 8 });
      sound.level(1);
      buzz.go(16);
    });
  }

  /** A Surprise Egg hatches into a Tower crown. */
  on_hatch(e) {
    this.step(900, (fast) => {
      this.paintShelf();
      if (fast) return;
      const node = this.tileNode(e.fresh);
      if (node) {
        const [x, y] = middle(node);
        move(node, [{ transform: 'scale(0) rotate(-40deg)' }, { transform: 'scale(1.4) rotate(10deg)', offset: 0.6 }, { transform: 'none' }], { duration: 560 });
        this.fx.cubes(x, y, 44, 1, 10, 1.1);
        this.fx.ring(x, y, 10, 96, { width: 14, color: '#ffe14a' });
        this.fx.stars(x, y, 18, { power: 1.6, five: true });
      }
      toast(`Your Surprise Egg hatched into a <b>${TILE[e.id].name}</b>!`, 3200);
      sound.level(2);
      buzz.go([20, 30, 40]);
    });
  }

  /** A Matryoshka puts a smaller block where the last one was taken from. */
  on_refill(e) {
    this.step(300, (fast) => {
      const { view: v } = this;
      v.tray[e.slot] = e.id;
      v.born[e.slot] = fast ? 0 : performance.now();
      v.left = this.run.level.deck.length;
      this.paintHud();
      if (fast) return;
      const [x, y] = this.slotCenter(e.slot);
      this.fx.ring(x, y, 8, 52, { width: 9, color: '#ff9ad2' });
      this.fx.stars(x, y, 8, { power: 1 });
      sound.grow();
    });
  }

  /** A Paint Brush or an Easel colors blocks in the tray. */
  on_repaint(e) {
    this.step(380, (fast) => {
      if (fast) return;
      const now = performance.now();
      const { hi, lite } = paintOf(e.color);
      for (const slot of e.slots) {
        this.view.born[slot] = now - 160;
        const [x, y] = this.slotCenter(slot);
        this.fx.stars(x, y, 10, { power: 1.1, colors: [hi, lite, '#fff'] });
      }
      sound.splat();
      sound.grow();
      buzz.go(10);
    });
  }

  /** A Time Machine put the whole run back to the start of this tray. */
  on_rewind() {
    this.step(760, (fast) => {
      this.anims.clear();
      this.sync();
      if (fast) return;
      const now = performance.now();
      this.view.born = this.view.tray.map((id, i) => (id == null ? 0 : now + 200 + i * 85));
      this.view.board.forEach((cell, i) => { if (cell) this.start('hop', i, 460, { wait: (E.rowOf(i) + E.colOf(i)) * 25 }); });
      const [x, y] = this.center();
      this.fx.flash(0.35, '#cfa8ff');
      for (let k = 0; k < 3; k++) this.fx.ring(x, y, this.css * 4.4, this.css * 0.3, { width: 14, color: k % 2 ? '#7a3ff0' : '#cf95ff', life: 0.4, wait: k * 110 });
      this.fx.boom(x, y, 'Rewind!', { color: '#7a3ff0', lite: '#cf95ff', size: Math.min(52, innerWidth / 7.4), life: 1.1, wait: 200 });
      sound.swap();
      sound.level(2);
      buzz.go([20, 30, 20]);
    });
  }

  /** A Snooze Button: 2 more trays, once a level, or once for every set of trays against the clock. The next event adds them. */
  on_snooze() {
    this.step(560, (fast) => {
      if (fast) return;
      const node = this.crownNode('snooze');
      if (node) bump(node, 1.35, 320);
      const [x, y] = this.center();
      this.fx.boom(x, y, 'Snooze!', { sub: '2 more trays', color: '#1eb2ff', lite: '#a8ecff', size: Math.min(50, innerWidth / 7.6), life: 1.1 });
      sound.level(1);
    });
  }

  /** A block goes into the Cubby Hole until it is brought back. */
  on_stash(e) {
    this.step(380, (fast) => {
      const { view: v } = this;
      const id = v.tray[e.slot];
      v.tray[e.slot] = null;
      this.paintShelf();
      const node = this.tileNode(e.uid);
      const piece = id != null && E.pieceOf(this.run, id);
      if (fast || !node || !piece) return;
      const [x, y] = this.slotCenter(e.slot);
      const [tx, ty] = middle(node);
      this.back = { piece, slot: -1, x, y, size: this.traySize() / this.dpr, tx, ty, tsize: 6, tilt: 0, t0: performance.now(), ms: 360, bin: true };
      this.hold();
      setTimeout(() => { if (!this.root.hidden) bump(node, 1.3, 300); }, 340);
      sound.swap();
      buzz.go(10);
    });
  }

  /** The Taxman takes coins. */
  on_tax(e) {
    this.step(320, (fast) => {
      const lost = this.view.coins - e.coins;
      this.setCoins(e.coins);
      if (fast || lost <= 0) return;
      const [x, y] = middle(this.node.coins);
      this.fx.label(x, y + 28, `−${lost}`, { size: 24, colors: ['#ffe3e7', '#ff8a9e'], rise: -16 });
      bump($('.sticker', this.node.bossbar), 1.4, 300);
      sound.back();
    });
  }

  on_carry(e) {
    this.step(520, (fast) => {
      this.setScore(e.score, !fast);
      if (fast) return;
      sound.level();
      toast(`Your Roller Coaster brought ${fmt(e.score)} along!`);
    });
  }

  on_grace(e) { this.step(0, () => { this.view.grace = e.grace; this.idleCall(); }); }
  on_combo(e) {
    this.step(0, (fast) => {
      const had = this.view.combo;
      this.view.combo = e.combo;
      this.view.grace = e.grace;
      this.idleCall();
      this.paintFever();
      if (!fast && had > 1) { const [x, y] = middle(this.node.call); this.fx.label(x, y, had >= FEVER && e.combo < FEVER ? 'Fever over' : e.combo ? `Combo ${e.combo}` : 'Combo lost', { size: 22, colors: ['#d7deff', '#9fb0ea'], rise: -18 }); sound.back(); }
    });
  }

  on_lines(e, clear) {
    const n = e.rows.length + e.cols.length;
    this.step(n >= 3 ? 190 : 130, (fast) => {
      const { view: v, css, fx, map } = this;
      const had = v.combo;
      v.combo = e.combo;
      v.grace = e.grace;
      this.beat = this.chain = 0;
      this.setCall(PATTERN[e.pattern].name, `Level ${e.level}${e.comboBoost ? ` · combo +${fmt(e.comboBoost)}` : ''}`);
      this.setEq(e.points, e.boost);
      this.paintFever();
      if (fast) return;
      if (e.combo >= FEVER && had < FEVER) {
        // The fever starts: the words go by the combo, away from the pattern's name on the board.
        const [cx, cy] = middle(this.node.call);
        fx.label(cx, cy - 4, 'Fever!', { size: 34, colors: ['#fff6b0', '#ff7a1a'], life: 1.2, rise: 24, tilt: -0.08, wait: 160 });
        fx.stars(cx, cy, 10, { power: 1.1, size: 16, five: true, colors: PAINT.map((p) => p.lite) });
        sound.fever();
        buzz.go([14, 24, 14]);
      }
      this.box = this.node.board.getBoundingClientRect();
      this.goals = { points: middle(this.node.points), boost: middle(this.node.boost) };
      const { left, top } = this.box;
      const from = this.from || { c: map.w / 2, r: map.h / 2, color: 3 };
      const [ox, oy] = [left + FRAME + from.c * css, top + FRAME + from.r * css];
      const { lite } = paintOf(from.color);
      const ends = (line, of) => { const [a, b] = [of(line[0]), of(line[line.length - 1])]; return [a * css - 8, (b - a + 1) * css + 16]; };
      for (const r of e.rows) { const [x, long] = ends(map.rows[r], E.colOf); fx.beam(left + FRAME + x, top + FRAME + r * css, long, css, ox, oy, lite); }
      for (const c of e.cols) { const [y, long] = ends(map.cols[c], E.rowOf); fx.beam(left + FRAME + c * css, top + FRAME + y, css, long, ox, oy, lite); }
      fx.ring(ox, oy, css * 0.5, css * (2.4 + n), { width: 10 + n * 3, color: '#fff' });

      // The word goes where the fewest squares are popping, so it never hides them.
      const half = map.h / 2;
      const mid = e.rows.length ? e.rows.reduce((s, r) => s + r + 0.5, 0) / e.rows.length : half;
      const hides = (y) => e.rows.filter((r) => Math.abs(r + 0.5 - y) < 2).length * 10 + Math.abs(y - mid) * 0.1 + Math.abs(y - half) * 0.12;
      const row = [-1, -0.7, -0.4, 0, 0.4, 0.7, 1].map((k) => half + k * (half - 1.5)).reduce((a, b) => (hides(b) < hides(a) ? b : a));
      const side = !e.rows.length && e.cols.length === 1 ? (e.cols[0] < map.w / 2 ? 0.9 : -0.9) : 0;
      const [x, y] = [left + FRAME + (map.w / 2 + side) * css, top + FRAME + row * css];
      const [color, pale] = SHOUT[e.pattern];
      const combo = e.combo > 1;
      const painted = combo && PIC.combo; // the painted COMBO! goes on the board's edge instead of under the word
      const sub = combo && !painted ? `Combo ${e.combo}!` : '';
      const life = 0.75 + Math.min(0.5, n * 0.1) + (clear.ms * clear.last.size) / 1000;
      if (n === 1 && !combo) fx.label(x, y, 'Single!', { size: 34, colors: ['#fff', pale], life, rise: 10, tilt: -0.05, wait: 70 });
      else fx.boom(x, y, `${PATTERN[e.pattern].name}!`, { sub, color, lite: pale, size: Math.min(34 + n * 5, 58, innerWidth / (PATTERN[e.pattern].name.length * 0.92)), life, wait: 70 });
      if (painted) {
        // On the edge of the board away from the popping rows. The word never reaches the edges, and the score
        // stays in sight as it counts.
        const h = clamp(innerWidth * 0.1, 34, 46);
        const w = h * (PIC.combo.width / PIC.combo.height);
        const px = left + FRAME + (map.w / 2) * css - 22;
        const py = mid < half ? this.box.bottom - 4 : top + 4;
        fx.pic(px, py, PIC.combo, { height: h, life: life + 0.2, tilt: -0.06, wait: 120, rise: 6 });
        fx.label(px + w / 2 + 24, py + h * 0.05, `×${e.combo}`, { size: Math.round(h * 0.72), colors: ['#fff6b0', '#ffc41c'], life: life + 0.1, rise: 6, tilt: 0.08, wait: 240 });
      }
      this.punch(1.5 + n * 1.7);
      if (n >= 3) fx.flash(0.16 + n * 0.03);
      sound.lines(n);
      buzz.go(n >= 3 ? [20, 20, 30] : 18);
    });
  }

  on_square(e, clear) {
    const last = clear.last.get(e.i) === e; // the Instant Camera scores a square twice; it pops the second time
    this.step(clear.ms, (fast) => {
      const { view: v, fx, css } = this;
      const cell = v.board[e.i];
      const stays = clear.kept.has(e.i);
      if (last && !stays) v.board[e.i] = null;
      const no = ++this.eqNo;
      if (fast) { this.setEq(e.points, e.boost, no); this.setCoins(e.coins); return; }
      const beat = this.beat++;
      const [x, y] = this.spot(e.i);
      if (stays) this.start('jelly', e.i, 620);
      else if (last && cell) {
        this.start('pop', e.i, 200, { cell });
        const many = clear.last.size > 20;
        fx.cubes(x, y, css, cell.c, many ? 3 : 4, 1 + Math.min(0.5, clear.last.size * 0.015));
        fx.stars(x, y, many ? 1 : 2, { size: 15, power: 1.1 });
      }
      if (clear.ms > 24 || beat % 2 === 0) sound.square(beat, v.combo >= FEVER ? Math.min(3, v.combo - FEVER + 1) : 0); // fever: up to 3 steps higher
      const land = () => this.setEq(e.points, e.boost, no, 0.1);
      const { points, boost } = this.goals;
      fx.orb(x, y, ...points, { color: cell ? paintOf(cell.c).lite : '#ffffff', size: 17, done: land });
      if (e.dBoost || e.times !== 1) fx.orb(x, y, ...boost, { color: '#ff6a6a', size: 21, life: 0.42, done: land });
      if (e.times !== 1) fx.label(x, y - 4, `×${Math.round(e.times * 100) / 100}`, { size: 24, colors: KIND.times });
      else if (e.dBoost) fx.label(x, y - 4, `+${e.dBoost}`, { size: 20, colors: KIND.boost });
      else if (e.dPoints >= 15) fx.label(x, y - 4, `+${e.dPoints}`, { size: 18, colors: KIND.points });
      else if (e.dPoints < 0) fx.label(x, y - 4, `−${-e.dPoints}`, { size: 18, colors: ['#ffe3e7', '#ff8a9e', '#ff3b50'] }); // Player 2's squares
      if (e.coin) this.payCoin(x, y, e.coin, e.coins);
      for (const uid of e.by) move(this.tileNode(uid), [{ transform: 'none' }, { transform: 'translateY(-6px) scale(1.08)' }, { transform: 'none' }], { duration: 150 });
    });
  }

  on_tile(e) {
    this.step(0, () => { this.link = this.chain++; });
    this.step(155, (fast) => {
      const no = ++this.eqNo;
      this.syncBadge(e.uid); // a crown that spends what it saved up shows it
      if (fast) { this.setEq(e.points, e.boost, no); this.setCoins(e.coins); return; }
      const box = e.kind === 'points' ? this.node.points : this.node.boost;
      sound.tile(e.kind, Math.min(3 + this.link, 8));
      const node = this.tileNode(e.uid);
      const land = () => { this.setEq(e.points, e.boost, no, e.kind === 'times' ? 0.42 : 0.24); };
      if (!node) { land(); return; }
      const [x, y] = middle(node);
      move(node, [{ transform: 'none' }, { transform: 'translateY(-15px) scale(1.26) rotate(-9deg)', offset: 0.3 }, { transform: 'translateY(2px) scale(.94, .9) rotate(4deg)', offset: 0.68 }, { transform: 'none' }], { duration: 420, easing: 'ease-out' });
      this.fx.ring(x, y, 14, 46, { width: 7, color: e.kind === 'points' ? '#8fdcff' : '#ffd6a0', life: 0.3 });
      this.fx.label(x, y - 24, e.text, { size: e.kind === 'times' ? 32 : 25, colors: KIND[e.kind], life: 0.8, rise: 16, tilt: rnd(-0.12, 0.12) });
      if (e.kind === 'coin') { this.setCoins(e.coins); land(); return; }
      const [tx, ty] = middle(box);
      this.fx.orb(x, y - 14, tx, ty, { color: e.kind === 'points' ? '#63d6ff' : '#ff6a6a', size: e.kind === 'times' ? 34 : 24, life: 0.2, bend: rnd(-30, 30), done: () => {
        land();
        if (e.kind === 'times') { this.fx.ring(tx, ty, 16, 70, { color: '#ffd83a', width: 9 }); this.fx.stars(tx, ty, 7, { power: 1.2 }); }
      } });
    });
  }

  on_bonus(e) {
    const all = e.name === 'All clear';
    const unit = e.unit || 'Boost'; // a Black Hole gives Points back
    const pts = unit === 'Points';
    this.step(all ? 760 : 420, (fast) => {
      if (e.coins !== undefined) this.setCoins(e.coins);
      this.setCall(e.name, `${e.text} ${unit}`);
      this.setEq(e.points, e.boost, undefined, 0.4);
      if (fast) return;
      const [x, y] = this.center();
      if (all && PIC.sweep) {
        // The painted CLEAN SWEEP! sign, with the boost under it.
        const h = Math.min(124, innerWidth * 0.3);
        this.fx.pic(x, y - 12, PIC.sweep, { height: h, life: 1.5, tilt: -0.05 });
        this.fx.label(x, y + h * 0.58, `${e.text} Boost`, { size: 26, colors: ['#ffe96a', '#ffb81c'], life: 1.35, rise: 6, wait: 200 });
      } else this.fx.boom(x, y, `${e.name}!`, { sub: `${e.text} ${unit}`, color: pts ? '#7020cc' : '#ff4fa3', lite: pts ? '#cf95ff' : '#ffc2e2', size: Math.min(50, innerWidth / 8.4), life: 1.25 });
      if (!all) { sound.tile('times', 8); return; }
      this.party = performance.now() + 1300;
      this.fx.confetti(54);
      this.fx.flash(0.25);
      this.punch(7);
      sound.allClear();
      buzz.go([20, 30, 20, 30, 50]);
    });
  }

  on_score(e) {
    // Wind up, smash together, throw the number at the score.
    this.step(110, (fast) => {
      if (fast) return;
      move(this.node.points, [{ transform: 'none' }, { transform: 'translateX(-12px) rotate(-3deg)' }], { duration: 110, easing: 'ease-out' });
      move(this.node.boost, [{ transform: 'none' }, { transform: 'translateX(12px) rotate(3deg)' }], { duration: 110, easing: 'ease-out' });
    });
    const share = Math.max(0, e.gain) / this.run.level.goal;
    const oneShot = e.gain > 0 && share >= 1; // this clear alone is worth the whole goal
    this.step(470, (fast) => {
      const { view: v, fx } = this;
      this.box = null;
      this.setEq(e.points, e.boost);
      for (const i of e.removed) v.board[i] = null;
      for (const i of e.kept) { const cell = v.board[i]; if (cell?.hp) cell.hp--; }
      for (const i of e.faded || []) { const cell = v.board[i]; if (cell) cell.g = null; } // jelly that bounced its last
      v.cat = e.cat;
      v.x = e.x ?? -1;
      if (fast) return;
      const smash = (dir) => [{ transform: `translateX(${-12 * dir}px) rotate(${-3 * dir}deg)` }, { transform: `translateX(${15 * dir}px) scale(1.14) rotate(${4 * dir}deg)`, offset: 0.24 }, { transform: `translateX(${-3 * dir}px)`, offset: 0.6 }, { transform: 'none' }];
      move(this.node.points, smash(1), { duration: 380, easing: 'ease-out' });
      move(this.node.boost, smash(-1), { duration: 380, easing: 'ease-out' });
      const [[ax, ay], [bx]] = [middle(this.node.points), middle(this.node.boost)];
      const [x, y] = [(ax + bx) / 2, ay];
      fx.ring(x, y, 12, 80 + share * 90, { width: 14, color: '#fff' });
      fx.stars(x, y, 12 + Math.round(share * 16), { power: 1.5 + share, size: 20, five: share > 0.2 });
      const size = clamp(36 + Math.log10(1 + share * 12) * 28, 36, 66);
      const [tx, ty] = middle(this.node.score);
      // Player 2's grey squares can make a clear take points away.
      fx.number(clamp(x, 0, innerWidth), y + 4, `${e.gain < 0 ? '−' : '+'}${fmt(Math.abs(e.gain))}`, tx, ty, { size, wait: 0.34, fly: 0.2, ...(e.gain < 0 ? { colors: ['#ffe3e7', '#ff8a9e', '#ff3b50'] } : {}), done: () => {
        fx.ring(tx, ty, 20, 110, { color: oneShot ? '#ff8a1a' : '#ffe14a', width: 10 });
        fx.stars(tx, ty, 10, { power: 1.4 });
        if (oneShot && !this.root.hidden) this.ignite();
      } });
      setTimeout(() => sound.fly(), 300);
      sound.slam(share * 1.5);
      this.punch(2 + share * 9);
      buzz.go(share > 0.3 ? [24, 30, 40] : Math.round(16 + share * 50));
    });
    this.step(200, (fast) => this.setScore(e.score, !fast));
  }

  on_deal(e) {
    this.step(210, (fast) => {
      const { view: v } = this;
      v.tray = [...e.tray];
      this.count(e);
      v.left = this.run.level.deck.length;
      v.swaps = this.run.level.swaps;
      const now = performance.now();
      v.born = e.tray.map((id, i) => (fast || id == null ? 0 : now + i * 85));
      this.paintHud();
      if (fast) return;
      sound.deal();
      if (this.run.level.clock && e.no >= e.max) this.warnLast();
    });
  }

  /** Which tray this is, and how many there are, as an event says. */
  count({ no, from = 0, max }) { Object.assign(this.view, { no, from, max }); }

  /** Against the clock: the last tray before running out costs score. */
  warnLast() {
    const { trays } = this.node;
    const [x, y] = middle(trays);
    this.fx.label(x, y - 44, 'Last tray!', { size: 30, colors: ['#fff3b0', '#ff5a3c'], life: 1.4, rise: 18, wait: 0.12 });
    bump(trays, 1.25, 420);
    setTimeout(() => { if (!this.root.hidden) sound.deny(); }, 260);
    buzz.go([20, 40, 20]);
  }

  on_swap(e) {
    this.step(190, () => { this.view.tray[e.slot] = null; });
    this.step(260, (fast) => {
      const { view: v } = this;
      v.tray[e.slot] = e.id;
      v.swaps = this.run.level.swaps;
      v.left = this.run.level.deck.length;
      v.born[e.slot] = fast ? 0 : performance.now();
      if (e.how === 'coin' || e.fee) this.setCoins(e.coins);
      this.paintHud();
      if (fast) return;
      const [x, y] = this.slotCenter(e.slot);
      this.fx.ring(x, y, 8, 54, { width: 10 });
      this.fx.stars(x, y, 9, { power: 1.1 });
      const paid = (e.how === 'coin' ? 1 : 0) + (e.fee || 0);
      if (e.how !== 'swap' || paid) this.fx.label(x, y - 44, paid ? `−${paid} coin${paid > 1 ? 's' : ''}` : 'Free swap!', { size: 22, colors: paid ? KIND.coin : ['#fff', '#b8ff9a'], life: 0.9 });
      bump(this.node.bin, 1.2);
      sound.swap();
      buzz.go(14);
    });
  }

  /** Shows a crown's badge as it is now. */
  syncBadge(uid) {
    const tile = this.run.tiles.find((t) => t.uid === uid);
    const node = tile && this.tileNode(uid);
    const label = node && $('.badge', node);
    if (label) label.textContent = TILE[tile.id].badge?.(tile, this.run) || '';
  }

  on_tileup(e) {
    this.step(0, (fast) => {
      const node = this.tileNode(e.uid);
      this.syncBadge(e.uid);
      if (!fast) move(node, [{ transform: 'none' }, { transform: 'rotate(-7deg) scale(1.1)' }, { transform: 'rotate(7deg) scale(1.1)' }, { transform: 'none' }], { duration: 260, easing: 'ease-in-out' });
    });
  }

  on_rotate(e) { this.step(0, (fast) => { if (!fast) { this.view.born[e.slot] = performance.now() - 120; sound.pick(); buzz.go(8); } }); }
  on_scrap() { this.step(160, () => { this.view.tray = this.view.tray.map(() => null); sound.swap(); }); }

  on_sprout(e) {
    const falls = C.falls(e);
    this.step(e.kind === 'slime' ? 420 : falls ? 560 : 320, (fast) => {
      const rise = Math.max(...e.cells.map((i) => E.rowOf(i))) + 2; // a girder falls in one piece, from above the board
      e.cells.forEach((i, n) => {
        this.view.board[i] = e.kind === 'square' ? { c: e.colors[n] } : { c: -1, k: e.kind, ...(e.kind === 'stone' ? { hp: 2 } : {}), ...(e.skin ? { s: e.skin } : {}) };
        if (!fast) this.start(falls ? 'slide' : 'grow', i, falls ? 520 : 480, falls ? { rise, cell: this.view.board[i] } : { wait: n * 70, cell: this.view.board[i] });
      });
      this.from = { c: E.colOf(e.cells[0]) + 0.5, r: E.rowOf(e.cells[0]) + 0.5, color: 2 };
      if (fast) return;
      this.box = null;
      if (C.sprouted(this, e)) return;
      for (const i of e.cells) this.fx.stars(...this.spot(i), 6, { power: 0.9, size: 13, colors: e.kind === 'slime' ? ['#d8ff5c', '#8ed11a'] : ['#fff', '#ffe14a'] });
      if (e.kind === 'slime') { sound.splat(); if (!e.uid) bump($('.sticker', this.node.bossbar), 1.5, 360); } else sound.grow();
      move(this.tileNode(e.uid), [{ transform: 'none' }, { transform: 'translateY(-12px) scale(1.2)' }, { transform: 'none' }], { duration: 300 });
    });
  }

  on_turn(e) {
    this.step(500, (fast) => {
      const old = this.view.board;
      const next = E.emptyBoard(this.run);
      for (const i of this.map.cells) next[this.map.spin[i]] = old[i];
      this.view.board = next;
      this.view.cat = e.cat;
      this.view.x = e.x ?? -1;
      if (fast) return;
      this.anims.clear();
      this.turn = performance.now();
      sound.swap();
    });
  }

  on_cool(e) {
    this.step(380, (fast) => {
      this.setScore(e.score, !fast);
      if (fast) return;
      const [x, y] = middle(this.node.score);
      this.fx.label(x, y + 20, `−${fmt(e.lost)}`, { size: 24, colors: ['#e3efff', '#8fc0ff'], rise: -18 });
    });
  }

  on_gone(e) {
    this.step(e.sold ? 560 : 260, (fast) => {
      const node = this.tileNode(e.uid);
      if (!fast && node) { const [x, y] = middle(node); this.fx.cubes(x, y, 44, 4, 10, 1.1); this.fx.ring(x, y, 8, 60); sound.splat(); }
      if (!fast && (node || e.sold)) toast(`Your ${TILE[e.id].name} ${e.why}!${slotSale(e.sold)}`, e.sold ? 3600 : 2400);
      this.sellSpare(e, fast);
      this.paintShelf();
    });
  }
  on_lent(e) { this.step(0, (fast) => { const t = this.run.tiles.find((x) => x.uid === e.uid); if (t && !fast) toast(`Snatcher borrowed your ${TILE[t.id].name}!`, 3000); this.paintShelf(); }); }
  on_levelup(e) {
    this.step(320, (fast) => {
      if (fast) return;
      const node = this.tileNode(e.uid);
      move(node, [{ transform: 'none' }, { transform: 'translateY(-14px) scale(1.25) rotate(-8deg)' }, { transform: 'none' }], { duration: 380 });
      if (node) this.fx.stars(...middle(node), 12, { power: 1.3 });
      sound.level(1);
      toast(`${PATTERN[e.pattern].name} is now level ${e.level}!`);
    });
  }

  on_keepGoing() {
    this.step(350, (fast) => {
      this.setScore(this.view.score);
      this.paintHud();
      if (fast) return;
      this.fx.boom(...this.center(), 'Double it!', { sub: `Goal ${fmt(this.aimFor)}`, color: '#a34ffc', lite: '#e2bdff', size: Math.min(46, innerWidth / 8), life: 1.15 });
      bump(this.node.goalbar, 1.06, 380);
      sound.level(2);
    });
  }

  on_booster(e) {
    this.step(e.id === 'doubleup' ? 420 : 60, (fast) => {
      this.paintShelf();
      if (fast) return;
      buzz.go(16);
      if (e.id !== 'doubleup') return;
      this.fx.boom(...this.center(), 'Double Up!', { sub: 'Next pop gets ×2', color: '#ff8d1a', lite: '#ffe08a', size: Math.min(44, innerWidth / 8.4), life: 1.2 });
      sound.tile('times', 6);
    });
  }

  /** A Hammer's 3×3, or a Black Hole's 5×5 that pulls everything in. */
  on_smash(e) {
    const hole = (e.area || 3) > 3;
    this.step(hole ? 640 : 420, (fast) => {
      const { view: v, fx, css } = this;
      this.box = null;
      const half = Math.floor((e.area || 3) / 2);
      const [r, c] = [clamp(E.rowOf(e.at), half, this.map.h - 1 - half), clamp(E.colOf(e.at), half, this.map.w - 1 - half)]; // the middle of the area
      const [x, y] = this.spot(E.at(r, c));
      for (const i of e.cells) {
        const cell = v.board[i];
        v.board[i] = null;
        if (!cell || fast) continue;
        this.start('pop', i, hole ? 320 : 220, { cell });
        if (hole) fx.orb(...this.spot(i), x, y, { color: paintOf(cell.c).lite, size: 20, life: 0.42, bend: rnd(-40, 40) });
        else fx.cubes(...this.spot(i), css, cell.c, 5, 1.4);
      }
      if (fast) return;
      if (hole) {
        // Rings close in on the middle, then one bursts out.
        for (let k = 0; k < 3; k++) fx.ring(x, y, css * 3.2, css * 0.2, { width: 16, color: k % 2 ? '#cf95ff' : '#7020cc', life: 0.4, wait: k * 110 });
        fx.ring(x, y, css * 0.4, css * 4, { width: 22, color: '#fff', life: 0.45, wait: 380 });
        fx.boom(x, y, e.word || 'Black Hole!', { sub: e.gain ? `+${fmt(e.gain)} Points on your next clear` : '', color: '#7020cc', lite: '#cf95ff', size: Math.min(42, innerWidth / 8.6), life: e.gain ? 1.5 : 1, wait: 300 });
        sound.fly();
        setTimeout(() => { if (!this.root.hidden) { this.punch(9); sound.slam(1); buzz.go([40, 20, 60]); } }, 380);
        return;
      }
      this.waves.push({ x: c + 0.5, y: r + 0.5, t0: performance.now(), power: 0.5 });
      fx.boom(x, y, e.word || 'Smash!', { color: '#fb3b50', lite: '#ffb3a6', size: Math.min(44, innerWidth / 8), life: 0.8 });
      fx.ring(x, y, css, css * 3.4, { width: 18 });
      this.punch(9);
      sound.slam(0.9);
      sound.splat();
      buzz.go([30, 20, 50]);
    });
  }

  /** More trays, or (a Jackpot's price) fewer. Against the clock each brings its 10 seconds along, or takes them. */
  on_trays(e) {
    this.step(420, (fast) => {
      const n = e.n ?? 1;
      this.count(e);
      this.paintHud();
      if (fast || !n) return;
      if (e.left !== undefined) {
        const [x, y] = middle(this.node.clock);
        this.fx.label(x, y + 30, `${n > 0 ? '+' : '−'}${Math.abs(n) * 10} s`, { size: 24, colors: n > 0 ? ['#fff', '#a8ecff'] : ['#ffe3e7', '#ff8a9e'], life: 1.1, rise: -14 });
        bump(this.node.clock, n > 0 ? 1.2 : 0.85, 360);
      }
      const [x, y] = middle(this.node.trays);
      this.fx.label(x, y - 26, `${n > 0 ? '+' : '−'}${Math.abs(n)} ${Math.abs(n) === 1 ? 'tray' : 'trays'}`, { size: 28, colors: n > 0 ? ['#fff', '#a8ecff'] : ['#ffe3e7', '#ff8a9e'], life: 1.1 });
      if (n > 0) {
        if (PIC.trayplus) this.fx.pic(x, y - 64, PIC.trayplus, { height: 46, life: 1 });
        this.fx.stars(x, y, 10, { power: 1.2 });
        sound.deal();
      } else {
        this.fx.cubes(x, y, 30, 0, 6, 0.8);
        sound.back();
      }
      bump(this.node.trays, n > 0 ? 1.25 : 0.8, 360);
    });
  }

  // ---- chaos boosters

  /** A coin spins up and lands: heads doubles the score, tails halves it. */
  on_flip(e) {
    this.step(860, (fast) => {
      if (fast) return;
      this.fx.toss(...this.center(), 0.84);
      sound.flip(0);
      setTimeout(() => sound.flip(3), 420);
    });
    this.step(760, (fast) => {
      this.setScore(e.score, !fast);
      if (fast) return;
      const [x, y] = this.center();
      const up = e.heads;
      this.fx.boom(x, y, up ? 'Heads!' : 'Tails!', { sub: up ? 'Score ×2' : 'Score ÷2', color: up ? '#ffc41c' : '#6f7fd8', lite: up ? '#fff08a' : '#cdd6ff', size: Math.min(54, innerWidth / 7), life: 1.25 });
      const [sx, sy] = middle(this.node.score);
      this.fx.ring(sx, sy, 16, 100, { color: up ? '#ffe14a' : '#9fb0ea', width: 12 });
      bump(this.node.score, up ? 1.3 : 0.75, 420);
      if (up) {
        this.fx.confetti(40);
        this.fx.stars(sx, sy, 14, { power: 1.6, five: true });
        sound.allClear();
        buzz.go([20, 30, 50]);
      } else {
        sound.splat();
        sound.back();
        buzz.go([40, 60, 40]);
      }
      this.punch(up ? 6 : 3);
    });
  }

  /** Every square drops to the bottom of its column. Lines it fills pop after. */
  on_gravity(e) {
    this.step(620, (fast) => {
      const { view: v } = this;
      const was = v.board.slice();
      for (const [from] of e.moves) v.board[from] = null;
      for (const [from, to] of e.moves) {
        v.board[to] = was[from];
        if (!fast) this.start('slide', to, 540, { rise: E.rowOf(to) - E.rowOf(from), wait: rnd(0, 70) });
      }
      this.from = { c: this.map.w / 2, r: this.map.h - 1, color: 4 };
      if (fast) return;
      this.box = null;
      const [x, y] = this.center();
      this.fx.boom(x, y - this.css * 2.2, 'Gravity!', { color: '#a34ffc', lite: '#e2bdff', size: Math.min(46, innerWidth / 8), life: 1 });
      sound.fly();
      setTimeout(() => { if (!this.root.hidden) { this.punch(7); sound.land(); buzz.go([20, 20, 40]); } }, 420);
    });
  }

  on_jackpot(e) {
    this.step(640, (fast) => {
      if (fast) { this.setCoins(e.coins); return; }
      const [x, y] = this.center();
      this.fx.boom(x, y, 'Jackpot!', { sub: `+${e.gain} coins`, color: '#ffc41c', lite: '#fff08a', size: Math.min(52, innerWidth / 7.4), life: 1.2 });
      this.payCoin(x, y, e.gain, e.coins);
      this.fx.confetti(30);
      sound.allClear();
      buzz.go([20, 30, 20]);
    });
  }

  on_devil(e) {
    this.step(1000, (fast) => {
      this.view.swaps = e.swaps;
      this.paintHud();
      if (fast) return;
      const [x, y] = this.center();
      this.fx.flash(0.32, '#ff3b50');
      const ups = (e.ups || []).map((id) => PATTERN[id]?.name).filter(Boolean);
      const sub = ups.length ? `${ups.join(', ')} +1 level` : 'Patterns +1 level';
      this.fx.boom(x, y, 'Deal!', { sub, color: '#d61f45', lite: '#ff8a9e', size: Math.min(54, innerWidth / 7), life: 1.4 });
      const [bx, by] = middle(this.node.bin);
      this.fx.label(bx, by - 34, '−1 swap, every level', { size: 20, colors: ['#ffe3e7', '#ff8a9e'], life: 1.6, wait: 450 });
      move(this.node.bin, [0, -7, 7, -5, 4, 0].map((k) => ({ transform: `translateX(${k}px)` })), { duration: 360, delay: 450, easing: 'linear' });
      sound.boss();
      setTimeout(() => sound.level(3), 500);
      buzz.go([60, 40, 60]);
    });
  }

  /** The blocks in the tray turn into single squares, for this tray only. */
  on_shrunk(e) {
    this.step(480, (fast) => {
      const { view: v } = this;
      v.tray = [...e.tray];
      if (fast) return;
      const now = performance.now();
      for (const s of e.slots) {
        v.born[s] = now;
        const [x, y] = this.slotCenter(s);
        this.fx.ring(x, y, 56, 6, { width: 10, color: '#ffe14a', life: 0.34 });
        this.fx.stars(x, y, 7, { power: 0.9 });
      }
      const [x, y] = this.slotCenter(1);
      this.fx.label(x, y - 54, 'Shrink!', { size: 34, colors: ['#fff6b0', '#ffc41c'], life: 1.1 });
      sound.back();
      sound.grow();
      buzz.go(20);
    });
  }

  on_sacrifice(e) {
    this.step(1000, (fast) => {
      this.sellSpare(e, fast);
      this.paintShelf();
      if (fast) return;
      const node = this.tileNode(e.fresh);
      if (node) {
        const [x, y] = middle(node);
        this.fx.cubes(x, y, 44, 0, 12, 1.2);
        this.fx.ring(x, y, 10, 96, { width: 14, color: '#ffe14a' });
        this.fx.stars(x, y, 18, { power: 1.6, five: true, colors: ['#fff6b0', '#ffc41c', '#ff9ad2'] });
        move(node, [{ transform: 'scale(0) rotate(-40deg)' }, { transform: 'scale(1.4) rotate(10deg)', offset: 0.6 }, { transform: 'none' }], { duration: 560 });
      }
      sound.splat();
      setTimeout(() => sound.level(2), 280);
      toast(`Your ${TILE[e.gone].name} became a ${TILE[e.id].name}!${slotSale(e.sold)}`, e.sold ? 4000 : 3000);
      buzz.go([30, 20, 40]);
    });
  }

  on_overtime(e) {
    this.step(560, (fast) => {
      this.setScore(this.view.score);
      this.paintHud();
      if (fast) return;
      const [x, y] = this.center();
      this.fx.boom(x, y, 'Overtime!', { sub: `Goal now ${fmt(e.goal)}`, color: '#1eb2ff', lite: '#a8ecff', size: Math.min(48, innerWidth / 8), life: 1.25 });
      bump(this.node.goalbar, 1.08, 380);
      sound.level(1);
    });
  }

  /** Plain squares turn to Gem, one after another. */
  on_midas(e) {
    this.step(Math.min(900, 300 + e.cells.length * 18), (fast) => {
      const { view: v } = this;
      for (const i of e.cells) if (v.board[i]) v.board[i].g = 'gem';
      v.swaps = e.swaps;
      this.paintHud();
      if (fast) return;
      this.box = null;
      e.cells.forEach((i, n) => {
        this.start('hop', i, 420, { wait: n * 16 });
        if (n % 2 === 0) this.fx.stars(...this.spot(i), 2, { power: 0.8, size: 13, colors: ['#fff6b0', '#ffc41c'], spread: 4 });
      });
      const [x, y] = this.center();
      this.fx.flash(0.22, '#ffe14a');
      this.fx.boom(x, y, 'Midas Touch!', { sub: 'No more swaps', color: '#ffb31a', lite: '#fff6a8', size: Math.min(42, innerWidth / 8.8), life: 1.2 });
      sound.allClear();
      buzz.go([20, 20, 20, 40]);
    });
  }

  /** The fuse burns, then a row and a column go up. Its Cross scores after this. */
  on_blast(e) {
    this.step(520, (fast) => {
      this.from = { c: E.colOf(e.at) + 0.5, r: E.rowOf(e.at) + 0.5, color: 0 };
      if (fast) return;
      this.box = null;
      const [x, y] = this.spot(e.at);
      this.fx.ring(x, y, 6, this.css * 1.4, { width: 8, color: '#ffe14a', life: 0.3 });
      this.fx.stars(x, y, 10, { power: 0.9, colors: ['#ffe14a', '#ff8d1a', '#fff'] });
      sound.rattle(4);
      setTimeout(() => {
        if (this.root.hidden) return;
        this.fx.flash(0.4, '#fff1c4');
        this.fx.ring(x, y, this.css * 0.5, this.css * 6, { width: 26, color: '#ff8d1a', life: 0.5 });
        this.fx.cubes(x, y, this.css, 0, 14, 1.8);
        this.waves.push({ x: E.colOf(e.at) + 0.5, y: E.rowOf(e.at) + 0.5, t0: performance.now(), power: 0.9 });
        this.punch(10);
        sound.slam(1.2);
        sound.splat();
        buzz.go([60, 30, 80]);
      }, 340);
    });
  }

  on_paint(e) {
    this.step(520, (fast) => {
      for (const i of e.cells) {
        if (this.view.board[i]) this.view.board[i].c = e.color;
        if (!fast) this.start('hop', i, 420, { wait: (E.rowOf(i) + E.colOf(i)) * 22 });
      }
      if (fast) return;
      this.box = null;
      for (const i of e.cells) this.fx.stars(...this.spot(i), 1, { power: 0.8, size: 12, colors: [paintOf(e.color).hi, '#fff'] });
      sound.splat();
      sound.grow();
    });
  }

  on_bagged(e) {
    this.step(440, (fast) => {
      this.view.left = this.run.level.deck.length;
      this.paintHud();
      if (fast) return;
      const [x, y] = this.slotCenter(e.slot);
      const [tx, ty] = middle($('#bag'));
      const size = this.traySize() / this.dpr;
      this.back = { piece: E.pieceOf(this.run, this.run.level.tray[e.slot]), slot: -1, x, y, size, tx, ty, tsize: 5, tilt: 0, t0: performance.now(), ms: 420, bin: true };
      this.hold();
      this.fx.label(x, y - 20, 'Copied!', { size: 26, colors: ['#fff', '#b8ff9a'] });
      setTimeout(() => bump($('#bag'), 1.3, 300), 400);
      sound.swap();
    });
  }

  /** An Eraser rubs a block out of the tray: it shakes and fades under the eraser, then falls apart. */
  on_erased(e) {
    this.step(560, (fast) => {
      const { view: v } = this;
      const size = this.traySize() / this.dpr;
      v.tray[e.slot] = null;
      v.left = this.run.level.deck.length;
      this.paintHud();
      if (fast) return;
      const [x, y] = this.slotCenter(e.slot);
      const shape = SHAPES[e.piece.shape];
      const art = square({ c: e.piece.color, g: e.piece.effect }, size * this.fx.dpr);
      const rubber = stickerImage('rubber');
      const reach = Math.max(shape.w, shape.h) * size * 0.45;
      const big = Math.min(70, size * 2.8);
      this.fx.add({
        life: 0.52,
        draw(g, t, p) {
          const rub = Math.sin(p * Math.PI * 5);
          g.save();
          g.globalAlpha = Math.max(0, 1 - p * 1.3);
          g.translate(x + rub * 2.5, y + p * 4);
          g.scale(1 - 0.3 * p, 1 - 0.3 * p);
          const [left, top] = [(-shape.w * size) / 2, (-shape.h * size) / 2];
          for (const [r, c] of shape.cells) g.drawImage(art, left + c * size, top + r * size, size, size);
          g.restore();
          if (!rubber.complete || !rubber.naturalWidth) return;
          g.globalAlpha = p > 0.82 ? (1 - p) / 0.18 : Math.min(1, p * 8);
          g.translate(x + rub * reach, y - big * 0.2 - 5 * Math.abs(Math.cos(p * Math.PI * 5)));
          g.rotate(-0.45 + 0.18 * rub);
          g.drawImage(rubber, -big / 2, -big / 2, big, big);
        },
      }, true);
      setTimeout(() => {
        if (this.root.hidden) return;
        this.fx.cubes(x, y, size * 1.5, e.piece.color, 10, 1.1);
        this.fx.label(x, y - 30, 'Erased!', { size: 26, colors: ['#fff', '#ffb6da'] });
        sound.splat();
        buzz.go([12, 20, 30]);
      }, 400);
      sound.swap();
    });
  }

  /** The Trash Monster pops up with its lid open. The blocks jump into its mouth, it snaps at each one, chews and is gone. */
  on_eaten(e) {
    const count = e.slots.length;
    this.step(1300 + 260 * (count - 1), (fast) => {
      const { view: v, fx } = this;
      const size = this.traySize() / this.dpr;
      const food = e.slots.map((s, k) => {
        const [x, y] = this.slotCenter(s);
        const { shape, color, effect } = e.pieces[k];
        return { x, y, shape: SHAPES[shape], color, art: square({ c: color, g: effect }, size * fx.dpr), leaves: 0.26 + k * 0.26, lands: 0.66 + k * 0.26 };
      });
      for (const s of e.slots) v.tray[s] = null;
      v.left = this.run.level.deck.length;
      this.paintHud();
      if (fast) return;
      const box = this.node.tray.getBoundingClientRect();
      const u = Math.min(130, innerWidth * 0.32) / 567;                       // one pixel of its sheet
      const [x, y] = [box.left + box.width / 2, box.top + box.height * 0.3];  // the middle of its mouth
      const last = food[count - 1].lands;
      const life = last + 0.74;
      /** A block's way: from its slot up over the left of the mouth, where the lid is open, and down into it. */
      const way = (f, p) => {
        const mix = (from, over, to) => (1 - p) ** 2 * from + 2 * p * (1 - p) * over + p * p * to;
        return [mix(f.x, x - 330 * u - Math.max(0, f.x - x) / 2, x - 30 * u), mix(f.y, y - 640 * u, y + 70 * u)];
      };
      const toss = (g, f, p, t) => {
        const [fx0, fy0] = way(f, p);
        const s = size * (1 - 0.55 * p);
        g.save();
        g.translate(fx0 + (p ? 0 : Math.sin(t * 70) * 1.2), fy0);              // it trembles until its turn comes
        g.rotate(p * 2.6);
        for (const [r, c] of f.shape.cells) g.drawImage(f.art, (c - f.shape.w / 2) * s, (r - f.shape.h / 2) * s, s, s);
        g.restore();
      };
      const gaze = [0, 0];
      let before = 0;
      fx.add({
        life,
        draw(g, t) {
          const left = food.filter((f) => t < f.lands);
          const ways = left.map((f) => [f, clamp((t - f.leaves) / (f.lands - 0.05 - f.leaves), 0, 1)]);
          const since = left.length === count ? -1 : t - food[count - left.length - 1].lands;  // the last bite was this long ago
          const chew = left.length ? 0 : Math.max(0, 1 - since / 0.62);
          const gone = clamp((t - life + 0.16) / 0.16, 0, 1);
          const up = spring(clamp(t / 0.42, 0, 1)) * (1 - gone * gone);
          // The lid is wide open for a block and slams on it, and at the end goes up and down as it chews.
          const gape = left.length ? 42 * Math.min(since < 0 ? spring(clamp((t - 0.08) / 0.4, 0, 1)) : clamp((since - 0.05) / 0.09, 0, 1), clamp((left[0].lands - t) / 0.05, 0, 1))
            : 15 * chew * Math.abs(Math.sin(since * 16));
          const squash = since < 0 ? 0 : 0.15 * Math.exp(-since * 9) * Math.cos(since * 30) + 0.05 * chew * Math.cos(since * 32);
          // Its eyes follow the next block, and roll while it chews.
          let want = [26 * chew * Math.cos(since * 20), 26 * chew * Math.sin(since * 20)];
          if (left.length) {
            const a = (gape * Math.PI) / 180;
            const [fx0, fy0] = way(...ways[0]);
            const [dx, dy] = [(fx0 - x) / u - 267 + 266 * Math.cos(a) - 101 * Math.sin(a), (fy0 - y) / u - 39 + gape + 266 * Math.sin(a) + 101 * Math.cos(a)];
            const far = Math.max(38, Math.hypot(dx, dy)) / 38;
            want = [(dx * Math.cos(a) + dy * Math.sin(a)) / far, (dy * Math.cos(a) - dx * Math.sin(a)) / far];
          }
          const ease = 1 - Math.exp((before - t) * 24);
          before = t;
          gaze.forEach((n, i) => { gaze[i] += (want[i] - n) * ease; });

          const page = g.getTransform();
          g.save();
          g.translate(x, y + 408 * u);                                         // it stands on the tray, and squashes down to it
          g.rotate(left.length ? 0.04 * Math.sin(t * 20) : 0.05 * chew * Math.sin(since * 16));
          g.scale(u * up * (1 + squash * 0.6), u * up * (1 - squash));
          g.translate(0, -408);
          trashMonster(g, gape, 14 * chew * Math.sin(since * 16), gaze, () => {
            g.save();
            g.setTransform(page);
            for (const [f, p] of ways) if (p >= 0.5) toss(g, f, p, t);
            g.restore();
          });
          g.restore();
          for (const [f, p] of ways) if (p < 0.5) toss(g, f, p, t);
        },
      }, true);
      const later = (s, fn) => setTimeout(() => { if (!this.root.hidden) fn(); }, s * 1000);
      food.forEach((f) => later(f.lands, () => { fx.cubes(x - 30 * u, y + 10 * u, 26, f.color, 7, 0.9); sound.chomp(); buzz.go(18); }));
      [0.2, 0.39, 0.59].forEach((s, n) => later(last + s, () => { sound.rattle(n); fx.cubes(x, y + 40 * u, 15, food[n % count].color, 3, 0.7); }));
      later(last + 0.1, () => fx.label(x, y - 350 * u, 'Gone for good!', { size: 30, colors: ['#eaffd0', '#86ee78'], life: 1.15 }));
      sound.grow();
    });
  }

  on_enchanted(e) {
    this.step(420, (fast) => {
      if (fast) return;
      const [x, y] = this.slotCenter(e.slot);
      this.view.born[e.slot] = performance.now() - 90;
      this.fx.ring(x, y, 10, 74, { width: 12, color: '#ffe14a' });
      this.fx.stars(x, y, 16, { power: 1.5, five: true });
      this.fx.label(x, y - 34, `${EFFECT[e.effect].name}!`, { size: 30, colors: ['#fff6b0', '#ffc41c'], life: 1 });
      sound.level(1);
    });
  }

  /** The goal is reached. On the very last tray that is a Clutch, with its own words and sound. */
  on_hit(e) {
    // A clutch: the goal on the last tray, or against the clock in the last ten seconds.
    const clutch = e.spare === 0;
    // Beating him: the lights come back first, the King's sticker after.
    const his = D.isHis(this.run);
    if (his) D.dawn(this);
    this.step(clutch ? 1400 : 1150, (fast) => {
      if (!his) this.bossPop(fast);
      if (fast) return;
      const now = performance.now();
      this.party = now + (clutch ? 3000 : 2600);
      this.view.board.forEach((cell, i) => { if (cell) this.start('hop', i, 520, { wait: (this.map.h - 1 - E.rowOf(i) + E.colOf(i)) * 42 }); });
      if (clutch) {
        this.fx.boom(...this.center(), 'Clutch!', { sub: e.left < 10000 ? 'Goal with seconds to spare' : 'Goal on your last tray', color: '#ff3d7f', lite: '#ffd0e2', size: Math.min(70, innerWidth / 5.6), life: 1.7 });
        this.fx.confetti(150);
        this.fx.flash(0.45);
        this.punch(10);
        sound.clutch();
        buzz.go([50, 60, 50, 120, 30, 40, 80]);
      } else {
        this.fx.boom(...this.center(), 'Goal!', { color: '#ffb31a', lite: '#fff6a8', size: 72, life: 1.35 });
        this.fx.confetti(110);
        this.fx.flash(0.35);
        this.punch(9);
        sound.goal();
        buzz.go([30, 40, 30, 40, 80]);
      }
      bump(this.node.goalbar, 1.06, 380);
    });
    if (his) D.won(this); else C.won(this);
  }

  /** Twice the goal: the biggest moment in the game. */
  on_superpop(e) {
    const clutch = e.spare === 0;
    const his = D.isHis(this.run);
    if (his) D.dawn(this);
    this.step(1750, (fast) => {
      if (!his) this.bossPop(fast);
      if (fast) return;
      const now = performance.now();
      const { fx, node: n } = this;
      this.party = now + 3200;
      this.view.board.forEach((cell, i) => { if (cell) this.start('hop', i, 560, { wait: Math.hypot(E.rowOf(i) - (this.map.h - 1) / 2, E.colOf(i) - (this.map.w - 1) / 2) * 75 }); });
      const [x, y] = this.center();
      for (let k = 0; k < 5; k++) fx.ring(x, y, 20, 210 + k * 40, { width: 20, life: 0.6, wait: k * 110, color: PAINT[k].lite });
      fx.boom(x, y, 'Superpop!', { sub: clutch ? 'Clutch! On your last tray' : 'Goal doubled', color: '#a34ffc', lite: '#ff9ad2', size: Math.min(58, innerWidth / 6.6), life: 1.9 });
      for (let k = 0; k < 3; k++) {
        setTimeout(() => {
          if (this.root.hidden) return;
          fx.confetti(70);
          fx.stars(x + rnd(-120, 120), y + rnd(-120, 120), 16, { power: 2, size: 24, five: true, colors: PAINT.map((p) => p.lite) });
          this.punch(8 - k * 2);
        }, k * 260);
      }
      fx.flash(0.5);
      bump(n.goalbar, 1.08, 420);
      sound.goal();
      setTimeout(() => sound.allClear(), 620);
      buzz.go([40, 30, 40, 30, 40, 30, 120]);
    });
    if (his) D.won(this); else C.won(this);
  }

  on_over() {
    if (D.isHis(this.run)) { D.lost(this); return; }
    C.lost(this);
    this.step(1050, (fast) => {
      if (fast) return;
      this.view.board.forEach((cell, i) => { if (cell) this.start('fall', i, 900, { wait: (this.map.h - 1 - E.rowOf(i)) * 60 + rnd(0, 120), cell }); });
      this.view.board.fill(null);
      sound.lose();
    });
  }

  // ============================================================ the last fight on a haunted map

  /** He arrives as the level starts. */
  on_someone(e) { D.someone(this, e); }

  // ============================================================ against the clock

  /** The panel set the clock. */
  on_clock() {
    this.step(0, () => {
      this.shownSecs = -1;
      this.paintClock();
    });
  }

  /**
   * Out of trays: the score drops, and its red end breaks off the goal bar. Then every tray comes back, one pip at a
   * time, and the crowns that go by a level's first or last trays start over. The clock stands still meanwhile.
   */
  on_newset(e) {
    const all = e.max - e.from;
    this.step(1350, (fast) => {
      if (fast) { this.setScore(e.score); return; }
      const { fx, node: n } = this;
      fx.boom(...this.center(), 'Out of trays!', { sub: e.loss ? `−${fmt(e.loss)} points` : 'No points to lose yet', color: '#fb3b50', lite: '#ffd0d6', size: Math.min(48, innerWidth / 8), life: 1.45 });
      this.punch(8);
      buzz.go([40, 40, 80]);
      sound.lose();
      if (!e.loss) return;
      fx.flash(0.28, '#ff3b50');
      setTimeout(() => {
        if (this.root.hidden) return;
        this.dropToll();
        const [x, y] = middle(n.score);
        fx.label(x, y + 34, `−${fmt(e.loss)}`, { size: 38, colors: ['#ffe3e7', '#ff4a60'], life: 1.5, rise: -30 });
        this.setScore(e.score, true);
        sound.smash();
      }, 420);
    });
    this.step(all * 70 + 520, (fast) => {
      this.count(e);
      this.paintHud();
      this.paintShelf();
      if (fast) return;
      const { fx, node: n } = this;
      const [x, y] = middle(n.trays);
      $('.count', n.trays)?.classList.add('fill');
      for (let i = 0; i < all; i++) setTimeout(() => { if (!this.root.hidden) sound.square(i); }, i * 70);
      bump(n.trays, 1.3, 460);
      fx.stars(x, y, 14, { power: 1.4 });
      if (PIC.trayplus) fx.pic(x, y - 72, PIC.trayplus, { height: 50, life: 1.2 });
      fx.label(x, y - 34, `${all} new trays!`, { size: 30, colors: ['#fff', '#a8ecff'], life: 1.4, rise: 14 });
      for (const uid of e.uids) {
        const node = this.tileNode(uid);
        if (!node) continue;
        bump(node, 1.35, 360);
        fx.stars(...middle(node), 7, { power: 1.1, colors: ['#fff', '#ffe14a'] });
      }
    });
  }

  /** The red end of the goal bar breaks off and falls. */
  dropToll() {
    const { toll } = this.node;
    const box = toll.getBoundingClientRect();
    toll.hidden = true;
    if (!(box.width > 1) || calm()) return;
    const bit = document.createElement('i');
    bit.className = 'tollbit';
    Object.assign(bit.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
    document.body.append(bit);
    move(bit, [{ transform: 'none' }, { transform: 'translate(6px, -14px) rotate(8deg)', offset: 0.18 }, { transform: `translate(26px, ${innerHeight * 0.55}px) rotate(115deg)`, opacity: 0.2 }], { duration: 900, easing: 'cubic-bezier(.45, 0, .85, .6)', fill: 'forwards' });
    setTimeout(() => bit.remove(), 920);
    this.fx.cubes(box.right, box.top + box.height / 2, 24, 0, 9, 0.8);
  }

  /** The last 30 seconds: the clock goes red, and the champion's music hurries. */
  on_stretch() {
    this.step(0, (fast) => {
      this.shownSecs = -1;
      this.paintClock();
      C.sync(this);
      if (fast) return;
      const node = this.node.clock;
      const [x, y] = middle(node);
      this.fx.label(x, y + 34, '30 seconds!', { size: 28, colors: ['#fff3b0', '#ff5a3c'], life: 1.5, rise: -18 });
      bump(node, 1.3, 420);
      sound.deny();
      buzz.go([20, 40, 20]);
    });
  }

  on_timeup() {
    this.step(900, (fast) => {
      if (fast) return;
      this.fx.boom(...this.center(), 'Time’s up!', { color: '#fb3b50', lite: '#ffd0d6', size: Math.min(58, innerWidth / 6.4), life: 1.2 });
      this.punch(6);
      buzz.go([40, 30, 60]);
    });
  }

  /**
   * Stuck against the clock: the board shakes loose and every square tumbles off it, for a twentieth of the goal.
   * Stuck this early in the Prototype, he pretends it's over first.
   */
  on_jam(e) {
    if (e.fake) D.fakeOver(this);
    this.step(950, (fast) => {
      const board = this.view.board.slice();
      this.view.board.fill(null);
      this.view.combo = 0;
      this.idleCall();
      if (fast) return;
      e.cells.forEach((i) => { const cell = board[i]; if (cell) this.start('fall', i, 900, { wait: (this.map.h - 1 - E.rowOf(i)) * 45 + rnd(0, 120), cell }); });
      this.punch(7);
      sound.lose();
      buzz.go([30, 20, 50]);
      if (e.loss > 0) {
        const [x, y] = middle(this.node.score);
        this.fx.label(x, y + 30, `−${fmt(e.loss)}`, { size: 34, colors: ['#ffe3e7', '#ff5a6e'], life: 1.4, rise: 22 });
      }
      this.fx.label(...this.center(), 'Shaken loose!', { size: 30, colors: ['#fff', '#ffb0a8'], life: 1.2, rise: 16 });
    });
    this.step(200, (fast) => this.setScore(e.score, !fast));
  }

  // ---- his tricks: demo.js shows them
  on_rew(e) { D.rew(this, e); }
  on_moveit(e) { D.moveIt(this, e); }
  on_crowngrab(e) { D.grabCrown(this, e); }
  on_crownback(e) { D.crownBack(this, e); }
  on_binned(e) { D.binned(this, e); }
  on_unbinned(e) { D.unbinned(this, e); }
  on_player2(e) { D.player2(this, e); }
  on_hold(e) { D.hold(this, e); }
  on_letgo(e) { D.letGo(this, e); }
  on_slam(e) { D.slam(this, e); }
  on_tswap(e) { D.traySwap(this, e); }
  on_threed(e) { D.threeD(this, e); }
  on_shake(e) { D.shake(this, e); }
  on_fakewin(e) { D.fakeWin(this, e); }
  on_ragequit(e) { D.rageQuit(this, e); }
  on_remap(e) { D.remap(this, e); }
  on_steal(e) { D.steal(this, e); }
  on_unsteal(e) { D.unsteal(this, e); }
  on_tricks(e) { D.tricks(this, e); }
  /** He plays one of the player's blocks. */
  on_myturn(e) { D.myTurn(this, e); }

  // ============================================================ the bosses' crowns

  /** White Glove: a helping hand carries the block to the best spot, the way his does. */
  on_helped(e) {
    this.step(0, (fast) => { if (!fast) bump(this.tileNode(e.uid), 1.3, 300); });
    D.myTurn(this, e);
  }

  /** Watering Can: the score grows a little after a tray. */
  on_grow(e) {
    this.step(460, (fast) => {
      this.setScore(e.score, !fast);
      if (fast) return;
      const node = this.tileNode(e.uid);
      const [x, y] = middle(this.node.score);
      if (node) {
        bump(node, 1.25, 300);
        const [cx, cy] = middle(node);
        this.fx.orb(cx, cy - 10, x, y, { color: '#63d6ff', size: 20, life: 0.3, bend: rnd(-30, 30) });
      }
      this.fx.label(x, y + 30, `+${fmt(e.gain)}`, { size: 24, colors: ['#e8fbff', '#63d6ff'], rise: 16, life: 0.9 });
      sound.grow();
    });
  }

  /** Loot Bag: every square of one color comes off the board, and every 2 pay a coin. */
  on_loot(e) {
    this.step(620, (fast) => {
      const { view: v, fx } = this;
      this.box = null;
      const bag = this.tileNode(e.uid);
      const [bx, by] = bag ? middle(bag) : middle(this.node.coins);
      e.cells.forEach((i, n) => {
        const cell = v.board[i];
        v.board[i] = null;
        if (!cell || fast) return;
        this.start('pop', i, 260, { cell });
        fx.orb(...this.spot(i), bx, by, { color: paintOf(cell.c).lite, size: 18, life: 0.4, wait: n * 25, bend: rnd(-50, 50) });
      });
      if (fast) { this.setCoins(e.coins); return; }
      fx.boom(...this.center(), 'Stolen!', { color: '#3a9b3a', lite: '#b8f5a0', size: Math.min(42, innerWidth / 8.6), life: 0.9 });
      if (bag) move(bag, [{ transform: 'none' }, { transform: 'translateY(-14px) scale(1.3) rotate(-10deg)', offset: 0.4 }, { transform: 'none' }], { duration: 520, delay: 300 });
      sound.fly();
      buzz.go([20, 30, 30]);
      if (e.gain) setTimeout(() => this.payCoin(bx, by, e.gain, e.coins), 420);
      else this.setCoins(e.coins);
    });
  }

  /** Grabby Glove: what it grabbed for this level. */
  on_grab(e) {
    this.step(0, (fast) => {
      this.paintShelf();
      if (fast) return;
      toast(`Your Grabby Glove grabbed ${TILE[e.id].name}!`, 3000);
      bump(this.tileNode(e.uid), 1.3, 320);
    });
  }
  /** His hand slaps the glass. */
  on_print(e) { D.handprint(this, e); }
  on_unprint() { D.unprint(this); }
  /** The test panel moved the score. */
  on_cheat(e) { this.step(120, (fast) => this.setScore(e.score, !fast)); }

  // ============================================================ first-time hints

  /** One tip at a time during the very first level. */
  coach() {
    const { run } = this;
    const f = run.level;
    // The last fight has a rule of its own. It is said as the fight starts, until the first block is placed.
    if (f.clock && run.phase === 'play' && !this.aim && f.trayNo === 1 && f.tray.every((id) => id != null)) {
      const { cost, trays } = E.fightRules(run);
      this.hint(`Out of trays? You lose <b>${fmt(cost)}</b>, then get ${trays} new ones!`);
      return;
    }
    if (meta.seen.coach || run.stage > 1 || run.round > 0 || run.phase !== 'play' || this.aim) return;
    const { placed } = run.stats;
    const { clears, swaps } = run.level;
    const said = (this.said ||= new Set());   // empty again in every new level
    const tip = [
      ['start', placed === 0, 'Drag a block onto the board!'],
      ['line', placed > 0 && clears === 0, 'Fill a whole row or column to pop it!'],
      ['sum', clears === 1, 'Points × Boost is your score.'],
      ['combo', clears === 2, 'Pop again within 2 blocks for a combo!'],
      ['many', clears === 3, 'Pop lines together for a huge Boost!'],
      ['booster', clears === 4 && run.boosters.length > 0, 'Tap a booster when you need help!'],
      ['swap', clears > 4 && swaps > 0, 'Don’t like a block? Tap Swap!'],
    ].find(([id, now]) => now && !said.has(id));
    if (!tip) return;
    if (clears) said.add(tip[0]);
    this.hint(tip[2], tip[0] === 'booster');
  }
}
