// The screen never reads the rules while it animates: it replays the events each move returns.
// This plays many runs with random tools and supplies, applies those events to a copy of the
// board the way js/play.js does, and checks that the copy always ends up the same.
import * as E from '../js/engine.js';
import { SUPPLIES, SUPPLY, TOOLS, WORKSHOPS } from '../js/content.js';
import { plan, shop } from './bot.mjs';

const RUNS = Number(process.argv[2] || 60);
const any = (list) => list[Math.floor(Math.random() * list.length)];

const look = (run) => {
  const f = run.firing;
  return { board: f.board.map((cell) => (cell ? { ...cell } : null)), tray: [...f.tray], cat: f.cat, heat: f.heat, coins: run.coins, streak: f.streak };
};

function apply(v, events) {
  for (const e of events) {
    switch (e.t) {
      case 'place':
        v.tray[e.slot] = null;
        for (const i of e.cells) v.board[i] = { c: e.color, g: e.glaze };
        break;
      case 'streak': case 'lines': v.streak = e.streak; break;
      case 'tile': case 'tool': v.coins = e.coins; break;
      case 'heat':
        for (const i of e.removed) v.board[i] = null;
        for (const i of e.kept) { if (v.board[i].hp) v.board[i].hp--; else v.board[i].g = null; }
        v.cat = e.cat;
        v.heat = e.heat;
        break;
      case 'deal': v.tray = [...e.tray]; break;
      case 'toss': v.tray[e.slot] = e.id; break;
      case 'sprout':
        e.cells.forEach((i, n) => { v.board[i] = e.kind === 'tile' ? { c: e.colors[n] } : { c: -1, k: e.kind, ...(e.kind === 'brick' ? { hp: 2 } : {}) }; });
        break;
      case 'smash': for (const i of e.cells) v.board[i] = null; break;
      case 'dip': for (const i of e.cells) if (v.board[i]) v.board[i].c = e.color; break;
      case 'turn': {
        const next = Array(E.CELLS).fill(null);
        for (let i = 0; i < E.CELLS; i++) next[E.at(E.colOf(i), 7 - E.rowOf(i))] = v.board[i];
        v.board = next;
        v.cat = e.cat;
        break;
      }
      case 'cool': case 'carry': v.heat = e.heat; break;
      default:
    }
  }
}

const same = (a, b) => (!a && !b) || (a && b && a.c === b.c && (a.g || null) === (b.g || null) && (a.k || null) === (b.k || null) && (a.hp || 0) === (b.hp || 0));

function difference(run, v) {
  const now = look(run);
  const i = now.board.findIndex((cell, k) => !same(cell, v.board[k]));
  if (i >= 0) return `cell ${i}: rules ${JSON.stringify(now.board[i])}, screen ${JSON.stringify(v.board[i])}`;
  for (const key of ['heat', 'cat', 'coins', 'streak']) if (now[key] !== v[key]) return `${key}: rules ${now[key]}, screen ${v[key]}`;
  return null;
}

/** Fills the shelf and pockets at random, so every tool and supply gets used. */
function stock(run) {
  run.tools = run.tools.filter(() => Math.random() < 0.5);
  while (run.tools.length < E.shelfSize(run)) {
    const def = any(TOOLS.filter((t) => !run.tools.some((x) => x.id === t.id)));
    run.tools.push({ uid: run.nextId++, id: def.id, paid: def.cost, ...(def.n === undefined ? {} : { n: def.n }) });
  }
  while (run.supplies.length < E.pocketSize(run)) run.supplies.push(any(SUPPLIES).id);
}

function move(run) {
  const f = run.firing;
  if (run.supplies.length && Math.random() < 0.4) {
    const i = Math.floor(Math.random() * run.supplies.length);
    const { target } = SUPPLY[run.supplies[i]];
    if (E.canUse(run, i)) {
      if (target === 'none') return E.useSupply(run, i);
      if (target === 'shape') return E.useSupply(run, i, f.tray.findIndex((id, s) => id != null && E.canPlay(run, s)));
      return E.useSupply(run, i, any(f.board.map((_, k) => k).filter((k) => E.canUse(run, i, k))));
    }
  }
  const best = plan(run, false);
  const slots = f.tray.map((_, s) => s).filter((s) => E.canPlay(run, s));
  if (f.tosses > 0 && (!best || Math.random() < 0.05)) return E.toss(run, any(slots));
  if (best) return E.place(run, best.slot, best.r, best.c);
  return E.isStuck(run) ? E.scrapTray(run) : E.rotate(run, any(slots));
}

let moves = 0;
for (let n = 0; n < RUNS; n++) {
  const seed = `replay-${n}-${Math.random().toString(36).slice(2)}`;
  const run = E.newRun({ seed, workshop: WORKSHOPS[n % WORKSHOPS.length].id, year: 1 + (n % 5) });
  let v = null;
  for (let guard = 0; run.phase !== 'over' && run.day < 14 && guard < 20000; guard++) {
    let events = null;
    if (run.phase === 'ready') {
      stock(run);
      run.firing.target = Math.round(run.firing.target * 0.35);
      events = E.light(run);
      v = { ...look(run), board: Array(E.CELLS).fill(null), heat: 0, coins: run.coins };
    } else if (run.phase === 'play') events = move(run);
    else if (run.phase === 'hit') events = (Math.random() < 0.6 ? E.overfire : E.seal)(run);
    else if (run.phase === 'sealed') E.collect(run);
    else if (run.phase === 'victory') E.keepFiring(run);
    else if (run.phase === 'gift') E.takeGift(run, Math.floor(Math.random() * run.gift.length));
    else if (run.phase === 'market') shop(run);
    if (!events) continue;
    moves++;
    apply(v, events);
    const wrong = difference(run, v);
    if (wrong) {
      console.error(`  FAIL  ${wrong}\n        seed ${seed}, day ${run.day}, events ${events.map((e) => e.t).join(' ')}`);
      process.exit(1);
    }
  }
}
console.log(`  ok    the screen's replay matched the rules for all ${moves} moves in ${RUNS} runs`);
