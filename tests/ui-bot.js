// Plays the game through its real interface, with touches and button presses, and checks
// after every move that the screen agrees with the rules engine.
//
// Open the game on localhost and run this in the console:
//   const bot = await import('/tests/ui-bot.js'); await bot.play({ runs: 2, speed: 8 });
import * as E from '../js/engine.js';
import { SUPPLIES, SUPPLY, TOOLS } from '../js/content.js';
import { SHAPES } from '../js/shapes.js';
import { plan } from './bot.mjs';

const $ = (s) => document.querySelector(s);
const seen = (node) => !!node && !node.closest('[hidden]') && node.getClientRects().length > 0;
const realTimeout = window.setTimeout.bind(window);
const realNow = performance.now.bind(performance);
const realFrame = window.requestAnimationFrame.bind(window);

/** Runs the page's clock faster, and keeps animation going in a background tab. */
export function setClock(speed = 1) {
  performance.now = () => realNow() * speed;
  window.setTimeout = (fn, ms = 0, ...rest) => realTimeout(fn, ms / speed, ...rest);
  window.requestAnimationFrame = (fn) => realTimeout(() => fn(performance.now()), 16 / speed);
  window.cancelAnimationFrame = (id) => clearTimeout(id);
}
export function resetClock() {
  delete performance.now;
  window.setTimeout = realTimeout;
  window.requestAnimationFrame = realFrame;
}

export const nap = (ms) => new Promise((done) => { window.setTimeout(done, ms); });

function touch(type, x, y, target = window) {
  target.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: 7, pointerType: 'touch', bubbles: true, cancelable: true, button: type === 'pointermove' ? -1 : 0, isPrimary: true }));
}

/** Presses a button the way a finger does: only if it is really on top at that point. */
export function press(selector) {
  const node = typeof selector === 'string' ? [...document.querySelectorAll(selector)].find(seen) : selector;
  if (!node) throw new Error(`no button ${selector}`);
  node.scrollIntoView({ block: 'nearest' });
  const box = node.getBoundingClientRect();
  const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
  if (!node.contains(top) && !top?.closest('#toast')) throw new Error(`${selector} is covered by ${top?.outerHTML.slice(0, 80)}`);
  node.click();
}

/** Where the finger has to be for a held shape to sit over row r, column c. */
export function fingerFor(slot, r, c) {
  const { play } = window.app;
  const [x0, y0] = play.slotCenter(slot);
  const shape = SHAPES[E.pieceOf(window.app.run, window.app.run.firing.tray[slot]).shape];
  const [left, top] = play.spot(0);
  const x = left + (c + (shape.w - 1) / 2) * play.css;
  const y = top + (r + (shape.h - 1) / 2) * play.css;
  const lift = 58 + (shape.h * play.css) / 2;
  const reach = (y + lift + 0.24 * y0) / 1.24;
  return { x0, y0, x, y: reach < y0 ? reach : y + lift };
}

export async function drag(slot, x, y, { release = true } = {}) {
  const [x0, y0] = window.app.play.slotCenter(slot);
  touch('pointerdown', x0, y0, $('#tray'));
  await nap(30);
  for (let k = 1; k <= 5; k++) {
    touch('pointermove', x0 + ((x - x0) * k) / 5, y0 + ((y - y0) * k) / 5);
    await nap(8);
  }
  if (release) touch('pointerup', x, y);
}

export async function settle() {
  const { play } = window.app;
  for (let n = 0; n < 4000 && (play.seq.busy || play.back); n++) await nap(16);
  if (play.seq.busy) throw new Error('the animation never finished');
  await nap(40);
}

/** The screen has to show exactly what the engine says. */
function compare() {
  const { run, play } = window.app;
  const f = run.firing;
  const v = play.view;
  const same = (a, b) => (!a && !b) || (a && b && a.c === b.c && (a.g || null) === (b.g || null) && (a.k || null) === (b.k || null) && (a.hp || 0) === (b.hp || 0));
  f.board.forEach((cell, i) => { if (!same(cell, v.board[i])) throw new Error(`cell ${i}: engine ${JSON.stringify(cell)}, screen ${JSON.stringify(v.board[i])}`); });
  const held = (tray) => (tray.some((id) => id != null) ? tray.join() : ''); // no shapes left looks the same as no tray
  if (f.tray.length && held(f.tray) !== held(v.tray)) throw new Error(`tray: engine ${f.tray}, screen ${v.tray}`);
  for (const [a, b, name] of [[f.heat, v.heat, 'heat'], [run.coins, v.coins, 'coins'], [f.streak, v.streak, 'streak'], [f.tosses, v.tosses, 'tosses'], [f.trayNo, v.no, 'tray number'], [f.cat, v.cat, 'cat']]) {
    if (a !== b) throw new Error(`${name}: engine ${a}, screen ${b}`);
  }
}

/** Checks the screen's own copy of the board after a replay, before the final sync hides mistakes. */
function watchReplay(problems) {
  const { play } = window.app;
  const first = !play.watcher;
  play.watcher = problems;
  play.replaying = false;
  if (!first) return;
  const sync = play.sync.bind(play);
  play.sync = () => {
    if (play.replaying) {
      play.replaying = false;
      try { compare(); } catch (err) { play.watcher.push(`replay drifted: ${err.message} | events ${play.lastEvents.map((e) => e.t).join(' ')}`); }
    }
    sync();
  };
  const start = play.play.bind(play);
  play.play = (events) => { play.replaying = true; play.lastEvents = events; start(events); };
}

async function playMove(opts, log) {
  const { run, play } = window.app;
  const f = run.firing;
  const stuck = E.isStuck(run);
  const notice = $('#notice');
  if (stuck !== seen(notice)) throw new Error(`stuck is ${stuck} but the notice is ${seen(notice) ? 'showing' : 'hidden'}`);

  // Try supplies whenever they can be used.
  if (run.supplies.length && Math.random() < 0.5) {
    const i = Math.floor(Math.random() * run.supplies.length);
    const def = SUPPLY[run.supplies[i]];
    if (E.canUse(run, i)) {
      press(`#shelf [data-supply="${i}"]`);
      await nap(20);
      press('#overlay [data-do="use"]');
      await nap(20);
      if (def.target !== 'none') {
        if (!seen(notice)) throw new Error(`${def.id} asks for nothing`);
        if (def.target === 'shape') {
          const slot = f.tray.findIndex((id, s) => id != null && E.canPlay(run, s));
          touch('pointerdown', ...play.slotCenter(slot), $('#tray'));
        } else {
          const cells = f.board.map((_, n) => n).filter((n) => E.canUse(run, i, n));
          const spot = play.spot(cells[Math.floor(Math.random() * cells.length)]);
          touch('pointerdown', ...spot, $('#board'));
          await nap(20);
          touch('pointerup', ...spot);
        }
      }
      log.supplies[def.id] = (log.supplies[def.id] || 0) + 1;
      await settle();
      return;
    }
  }

  const move = plan(run, opts.careful);
  if (!move || (f.tosses > 0 && Math.random() < 0.04)) {
    const slots = f.tray.map((_, s) => s).filter((s) => E.canPlay(run, s));
    if (f.tosses > 0) {
      const bin = $('#bin').getBoundingClientRect();
      const before = f.tosses;
      await drag(slots[0], bin.left + bin.width / 2, bin.top + bin.height / 2);
      if (f.tosses !== before - 1) throw new Error('the toss did not happen');
      log.tosses++;
    } else if (stuck) press('[data-do="scrap"]');
    else if (E.hasTool(run, 'wheel')) {
      const [x, y] = play.slotCenter(slots[log.moves % slots.length]);
      touch('pointerdown', x, y, $('#tray'));
      await nap(30);
      touch('pointerup', x, y);
    }
    log.moves++;
    await settle();
    return;
  }
  const before = run.stats.placed;
  const { x, y } = fingerFor(move.slot, move.r, move.c);
  await drag(move.slot, x, y);
  if (run.stats.placed !== before + 1) throw new Error(`shape in slot ${move.slot} did not land on ${move.r},${move.c}`);
  log.moves++;
  if (opts.hurry) for (let n = 0; n < 3 && await rush(log); n++);
  await settle();
}

/** Makes the next move while the last one is still animating, like a quick player. */
async function rush(log) {
  const { run, play } = window.app;
  const f = run.firing;
  if (run.phase !== 'play' || Math.random() < 0.25) return false;
  const move = plan(run, false);
  if (!move) return false;
  for (let n = 0; n < 300 && play.seq.busy && play.view.tray[move.slot] !== f.tray[move.slot]; n++) await nap(8);
  if (!play.seq.busy) return false;
  const before = run.stats.placed;
  const { x, y } = fingerFor(move.slot, move.r, move.c);
  await drag(move.slot, x, y);
  if (run.stats.placed !== before + 1) throw new Error(`rushed shape in slot ${move.slot} did not land on ${move.r},${move.c}`);
  log.rushed++;
  log.moves++;
  return true;
}

const any = (list) => list[Math.floor(Math.random() * list.length)];

/** Fills the shelf and pockets at random, so a few runs see every tool and supply. */
function stock(run, log) {
  while (run.tools.length < E.shelfSize(run)) {
    const def = any(TOOLS.filter((t) => !run.tools.some((x) => x.id === t.id)));
    run.tools.push({ uid: run.nextId++, id: def.id, paid: def.cost, ...(def.n === undefined ? {} : { n: def.n }) });
  }
  while (run.supplies.length < E.pocketSize(run)) run.supplies.push(any(SUPPLIES).id);
  for (const t of run.tools) log.tools[t.id] = (log.tools[t.id] || 0) + 1;
}

async function visitMarket(log) {
  for (let n = 0; n < 6; n++) {
    const { run } = window.app;
    const buttons = [...document.querySelectorAll('#screen [data-do="buy"], #screen [data-do="crate"]')].filter((b) => !b.disabled);
    if (run.tools.length && Math.random() < 0.15) {
      press(`#screen [data-tool="${any(run.tools).uid}"]`);
      await nap(20);
      press(`#overlay [data-do="${any(['left', 'right', 'sell', 'close'].filter((d) => !$(`#overlay [data-do="${d}"]`)?.disabled))}"]`);
      await nap(20);
      if (seen($('#overlay [data-do="close"]'))) press('#overlay [data-do="close"]');
    } else if (run.coins > 6 && Math.random() < 0.12) {
      press('#screen [data-do="smash"]');
      await nap(20);
      press(any([...document.querySelectorAll('#overlay .shapes button')]));
      const go = $('#overlay [data-do="go"]');
      press(go.disabled ? '#overlay [data-do="close"]' : go);
      await nap(20);
      if (seen($('#overlay [data-do="close"]'))) press('#overlay [data-do="close"]');
    } else if (buttons.length) press(any(buttons));
    else if (run.coins >= E.rerollPrice(run) + 4) press('#screen [data-do="reroll"]');
    else break;
    await nap(30);
    for (let k = 0; k < 3 && window.app.run.crate; k++) {
      const picks = [...document.querySelectorAll('#overlay [data-do="pick"], #overlay .shapes button')];
      log.crates[window.app.run.crate.kind] = (log.crates[window.app.run.crate.kind] || 0) + 1;
      press(any(picks));
      await nap(30);
    }
    if (window.app.run.coins !== Number($('#screen .coins').innerText.trim())) throw new Error('the market shows the wrong coins');
  }
  press('#screen [data-do="next"]');
}

/** Leaves the game the ways a player might, and makes sure nothing is lost on the way. */
async function wander(log) {
  const { app } = window;
  const before = JSON.stringify(app.run);
  const inMarket = app.run.phase === 'market';
  const where = any(['help', 'settings', 'patterns', 'back', 'resume', 'resume', 'bag']);
  if (where === 'resume') {
    app.quit();
    press('#screen [data-do="resume"]');
  } else if (where === 'bag') {
    press(inMarket ? '#screen [data-do="bag"]' : '#bag');
    await nap(20);
    press('#overlay [data-do="close"]');
  } else {
    press(inMarket ? '#screen [data-do="menu"]' : '#menu');
    await nap(20);
    press(`#overlay [data-do="${where}"]`);
    await nap(20);
    if (where === 'patterns') { press('#overlay [data-do="close"]'); await nap(20); press('#overlay [data-do="back"]'); }
    if (where === 'help' || where === 'settings') {
      if (seen($('#overlay'))) throw new Error(`the pause menu is still open over ${where}`);
      press('#screen [data-do="back"]');
    }
  }
  await nap(40);
  if (JSON.stringify(app.run) !== before) throw new Error(`the run changed after ${where}`);
  if (seen($('#overlay'))) throw new Error(`a sheet is still open after ${where}`);
  if (inMarket ? !seen($('#screen.market')) : !seen($('#play'))) throw new Error(`the wrong screen came back after ${where}`);
  log.wandered[where] = (log.wandered[where] || 0) + 1;
}

/** Plays `runs` runs. Returns a summary, or throws with what went wrong. */
export async function play(opts = {}) {
  const { app } = window;
  const o = { runs: 1, speed: 8, careful: true, hurry: false, maxDay: 7, workshop: null, year: 1, seconds: 600, easy: 1, stocked: false, quirks: null, ...opts };
  const problems = [];
  const log = { moves: 0, rushed: 0, tosses: 0, supplies: {}, crates: {}, wandered: {}, tools: {}, patrons: {}, runs: [], problems };
  const onError = (e) => problems.push(String(e.reason?.stack || e.error?.stack || e.message));
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onError);
  setClock(o.speed);
  if (!$('#still')) document.head.insertAdjacentHTML('beforeend', '<style id="still">*, *::before, *::after { animation: none !important; transition: none !important; }</style>');
  const stopAt = realNow() + o.seconds * 1000;
  try {
    for (let n = 0; n < o.runs && !problems.length; n++) {
      if (app.run) app.quit();
      app.start({ seed: opts.seed ? `${opts.seed}-${n}` : undefined, workshop: o.workshop || 'corner', year: o.year });
      watchReplay(problems);
      await nap(60);
      for (let turn = 0; turn < 5000 && !problems.length; turn++) {
        const { run } = app;
        if (realNow() > stopAt || run.day > o.maxDay) break;
        await settle();
        const { phase } = run;
        if ((phase === 'play' || phase === 'market') && !run.crate && Math.random() < 0.05) { await wander(log); continue; }
        if (phase === 'ready') {
          if (o.stocked) { run.tools = run.tools.filter(() => Math.random() < 0.5); stock(run, log); }
          if (o.quirks) run.firing.quirks = run.patron.quirks = o.quirks; // the same patron at every firing
          run.firing.target = Math.round(run.firing.target * o.easy);
          for (const q of run.firing.quirks) log.patrons[q] = (log.patrons[q] || 0) + 1;
          press('#overlay [data-do="light"]');
        }
        else if (phase === 'play') { compare(); await playMove(o, log); } else if (phase === 'hit') press(`#overlay [data-do="${any(['more', 'seal'])}"]`);
        else if (phase === 'sealed') press('#overlay [data-do="collect"]');
        else if (phase === 'gift') press(any([...document.querySelectorAll('#overlay [data-do="take"]')]));
        else if (phase === 'market') await visitMarket(log);
        else if (phase === 'victory') { log.wins = (log.wins || 0) + 1; if (o.maxDay > 7) press('#overlay [data-do="more"]'); else break; } else if (phase === 'over') {
          if (!$('#overlay').innerText.includes('cold')) throw new Error('the run ended without saying so');
          break;
        }
        await nap(30);
      }
      log.runs.push(`day ${app.run.day} slot ${app.run.slot} ${app.run.phase} ${app.run.stats.placed} placed`);
    }
  } catch (err) {
    problems.push(`${err.message} | phase ${app.run?.phase} day ${app.run?.day} slot ${app.run?.slot} | events ${JSON.stringify(app.play.lastEvents?.map((e) => e.t))} | ${err.stack?.split('\n').slice(1, 4).join(' ')}`);
  }
  window.removeEventListener('error', onError);
  window.removeEventListener('unhandledrejection', onError);
  $('#still')?.remove();
  resetClock();
  return log;
}
