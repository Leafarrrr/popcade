// The screen never reads the rules while it animates: it replays the events each move returns.
// This plays many runs with random tiles and boosters, applies those events to a copy of the
// board the way js/play.js does, and checks that the copy always ends up the same.
import * as E from '../js/engine.js';
import { BOOSTERS, BOOSTER, CHAOS, LAST_STAGE, TOKENS } from '../js/content.js';
import { TILES, tileCost } from '../js/tiles.js';
import { MAPS } from '../js/maps.js';
import { plan, shop } from './bot.mjs';

const RUNS = Number(process.argv[2] || 60);
const any = (list) => list[Math.floor(Math.random() * list.length)];

const look = (run) => {
  const f = run.level;
  return {
    board: f.board.map((cell) => (cell ? { ...cell } : null)), tray: [...f.tray], cat: f.cat, x: f.x, score: f.score,
    coins: run.coins, combo: f.combo, no: f.trayNo, from: f.from || 0, max: f.trayMax, tiles: run.tiles.map((t) => t.uid).join(),
  };
};

/** Which tray it is, and how many there are, the way an event tells the screen (count in js/play.js). */
const count = (v, { no, from = 0, max }) => Object.assign(v, { no, from, max });
let refills = 0;

function apply(v, events, map) {
  for (const e of events) {
    switch (e.t) {
      // A White Glove plays one of your blocks, the way he plays his.
      case 'place': case 'myturn': case 'helped':
        v.tray[e.slot] = null;
        for (const i of e.cells) v.board[i] = { c: e.color, g: e.effect };
        break;
      case 'combo': case 'lines': v.combo = e.combo; break;
      case 'square': case 'tile': case 'tax': v.coins = e.coins; break;
      case 'bonus': if (e.coins !== undefined) v.coins = e.coins; break;
      case 'refill': v.tray[e.slot] = e.id; break;
      case 'erased': v.tray[e.slot] = null; break;
      case 'eaten': for (const s of e.slots) v.tray[s] = null; break;
      case 'stash': v.tray[e.slot] = null; break;
      case 'hatch': v.tiles = v.tiles.split(',').map((uid) => (Number(uid) === e.uid ? String(e.fresh) : uid)).join(); break;
      // A Time Machine puts everything back: the screen draws it all again.
      case 'rewind': Object.assign(v, look(RUN)); break;
      case 'score':
        for (const i of e.removed) v.board[i] = null;
        for (const i of e.kept) if (v.board[i].hp) v.board[i].hp--;
        for (const i of e.faded) v.board[i].g = null;
        v.cat = e.cat;
        v.x = e.x;
        v.score = e.score;
        v.coins = e.coins;
        break;
      case 'deal': v.tray = [...e.tray]; count(v, e); break;
      case 'trays': count(v, e); break;
      // Out of trays against the clock: they all come back.
      case 'newset': count(v, e); refills++; break;
      case 'swap': v.tray[e.slot] = e.id; v.coins = e.coins; break;
      case 'gift': if (e.coins !== undefined) v.coins = e.coins; break;
      case 'scrap': v.tray = v.tray.map(() => null); break;
      case 'sprout':
        e.cells.forEach((i, n) => { v.board[i] = e.kind === 'square' ? { c: e.colors[n] } : { c: -1, k: e.kind, ...(e.kind === 'stone' ? { hp: 2 } : {}) }; });
        break;
      case 'smash': for (const i of e.cells) v.board[i] = null; break;
      // A Loot Bag takes every square of one color, and a Watering Can grows the score.
      case 'loot': for (const i of e.cells) v.board[i] = null; v.coins = e.coins; break;
      case 'grow': v.score = e.score; break;
      case 'paint': for (const i of e.cells) if (v.board[i]) v.board[i].c = e.color; break;
      case 'turn': {
        const next = v.board.map(() => null);
        for (const i of map.cells) next[map.spin[i]] = v.board[i];
        v.board = next;
        v.cat = e.cat;
        v.x = e.x;
        break;
      }
      // A crown that took its booster slot with it: the boosters that no longer fit sold for a coin each.
      case 'gone': v.tiles = v.tiles.split(',').filter((uid) => Number(uid) !== e.uid).join(); v.coins = e.coins; break;
      case 'cool': case 'carry': case 'flip': v.score = e.score; break;
      // The chaos boosters.
      case 'jackpot': v.coins = e.coins; break;
      case 'gravity': {
        const was = v.board.slice();
        for (const [from] of e.moves) v.board[from] = null;
        for (const [from, to] of e.moves) v.board[to] = was[from];
        break;
      }
      case 'shrunk': v.tray = [...e.tray]; break;
      case 'sacrifice': v.tiles = v.tiles.split(',').map((uid) => (Number(uid) === e.uid ? String(e.fresh) : uid)).join(); v.coins = e.coins; break;
      case 'midas': for (const i of e.cells) v.board[i].g = 'gem'; break;
      // The map champions' moves (js/champ-view.js). The rest of them change nothing the screen counts.
      case 'champRise': v.board = e.board.map((cell) => (cell ? { ...cell } : null)); v.cat = e.cat; v.x = e.x; break;
      case 'champEat': for (const i of e.cells) v.board[i] = null; break;
      case 'champTraffic': e.cells.forEach((i, k) => { v.board[i] = e.board[k] ? { ...e.board[k] } : null; }); break;
      case 'champPaint': e.cells.forEach((i, n) => { if (v.board[i]) v.board[i] = { ...v.board[i], c: e.colors[n] }; }); break;
      case 'champSwat': v.tray[e.slot] = null; break;
      case 'champToll': v.coins = e.coins; break;
      case 'champCash': v.coins = e.left; break;
      // His tricks (js/demo.js), and the clock's jam.
      case 'rew':
        v.board = e.board.map((cell) => (cell ? { ...cell } : null));
        Object.assign(v, { score: e.score, combo: e.combo, tray: [...e.tray] });
        count(v, e);
        break;
      case 'moveit':
        for (const i of e.from) v.board[i] = null;
        e.to.forEach((i, k) => { v.board[i] = { ...e.cells[k] }; });
        break;
      case 'crowngrab': v.board[e.i] = { c: -1, g: null, k: 'crown' }; break;
      case 'player2': for (const i of e.cells) v.board[i] = { c: -1, g: null }; break;
      case 'slam': {
        const was = v.board.slice();
        for (const [from] of e.moves) v.board[from] = null;
        for (const [from, to] of e.moves) v.board[to] = was[from];
        break;
      }
      case 'tswap': v.tray[e.slot] = e.id; break;
      case 'shake': v.score = e.score; break;
      case 'fakewin': v.score = 0; v.combo = 0; count(v, e); break;
      case 'remap': v.board = RUN.level.board.map(() => null); break;
      case 'jam': v.board = v.board.map(() => null); v.score = e.score; v.combo = 0; break;
      default:
    }
  }
}

const same = (a, b) => (!a && !b) || (a && b && a.c === b.c && (a.g || null) === (b.g || null) && (a.k || null) === (b.k || null) && (a.hp || 0) === (b.hp || 0));

function difference(run, v) {
  const now = look(run);
  const i = now.board.findIndex((cell, k) => !same(cell, v.board[k]));
  if (i >= 0) return `square ${i}: rules ${JSON.stringify(now.board[i])}, screen ${JSON.stringify(v.board[i])}`;
  // A lost Balloon or a Piñata shows up in the trays with the next deal.
  for (const key of ['score', 'cat', 'x', 'coins', 'combo', 'no', 'from', 'max', 'tiles']) if (now[key] !== v[key]) return `${key}: rules ${now[key]}, screen ${v[key]}`;
  const left = (tray) => tray.filter((id) => id != null).join();
  if (run.phase === 'play' && left(now.tray) !== left(v.tray)) return `tray: rules ${now.tray}, screen ${v.tray}`;
  return null;
}

/** Fills the shelf and pockets at random, so every tile and booster gets used. */
function stock(run) {
  run.tiles = run.tiles.filter(() => Math.random() < 0.5);
  while (run.tiles.length < E.shelfSize(run)) {
    const def = any(TILES.filter((t) => !run.tiles.some((x) => x.id === t.id)));
    run.tiles.push({ uid: run.nextId++, id: def.id, paid: tileCost(def.id), ...(def.n === undefined ? {} : { n: def.n }) });
  }
  while (run.boosters.length < E.pocketSize(run)) run.boosters.push(any([...BOOSTERS, ...CHAOS]).id);
}

function move(run) {
  const f = run.level;
  if (run.boosters.length && Math.random() < 0.4) {
    const i = Math.floor(Math.random() * run.boosters.length);
    const { target } = BOOSTER[run.boosters[i]];
    if (E.canUse(run, i)) {
      if (target === 'none') return E.useBooster(run, i);
      if (target === 'shape') {
        const { picks } = BOOSTER[run.boosters[i]];
        const slots = [];
        f.tray.forEach((_, s) => { if (slots.length < (picks || 1) && E.canUse(run, i, picks ? [...slots, s] : s)) slots.push(s); });
        return E.useBooster(run, i, picks ? slots : slots[0]);
      }
      return E.useBooster(run, i, any(f.board.map((_, k) => k).filter((k) => E.canUse(run, i, k))));
    }
  }
  const best = plan(run, false);
  const slots = f.tray.map((_, s) => s).filter((s) => E.canPlay(run, s));
  const tap = run.tiles.find((t) => E.canTap(run, t.uid));
  if (tap && Math.random() < 0.15) {
    const { target } = E.canTap(run, tap.uid);
    const slot = any(slots);
    const got = E.tapTile(run, tap.uid, target === 'shape' ? slot : target === 'color' ? any([0, 1, 2, 3, 4]) : target === 'paint' ? { slot, color: any([0, 1, 2, 3, 4]) } : undefined);
    if (got) return got;
  }
  if (E.swapWay(run, slots[0]) && (!best || Math.random() < 0.05)) { const s = any(slots); if (E.swapWay(run, s)) return E.swap(run, s); }
  if (best) return E.place(run, best.slot, best.r, best.c);
  return E.isStuck(run) ? E.scrapTray(run) : E.rotate(run, any(slots));
}

let moves = 0;
let RUN = null;
const runs = [];
for (let n = 0; n < RUNS; n++) runs.push({ map: MAPS[n % MAPS.length].id, difficulty: 1 + (Math.floor(n / MAPS.length) % TOKENS.length) });
// And the last fight with the Gold Token, where someone else plays too: each of his meetings, before and after he has
// quit a run on the player, on every map and now and then with a goal out of reach, and his own game.
const first = Math.floor(Math.random() * 12);
for (let n = 0; n < Math.ceil(RUNS / 2); n++) runs.push({ map: MAPS[n % MAPS.length].id, difficulty: TOKENS.length, at: [LAST_STAGE, 2], fight: 1 + ((first + n) % 12), quit: (first + n) % 12 >= 8, long: n % 3 === 0 });
for (let n = 0; n < Math.ceil(RUNS / 12); n++) runs.push({ map: 'prototype', fight: 9, quit: true });
// And every champion's last fight with a goal out of reach: the trays run out and come back until the time is up.
for (let n = 0; n < Math.ceil(RUNS / 4); n++) runs.push({ map: MAPS[n % MAPS.length].id, difficulty: 1 + (Math.floor(n / MAPS.length) % (TOKENS.length - 1)), at: [LAST_STAGE, 2], long: true });
for (const [n, { long, ...opts }] of runs.entries()) {
  const seed = `replay-${n}-${Math.random().toString(36).slice(2)}`;
  const run = E.newRun({ seed, ...opts });
  RUN = run;
  let v = null;
  for (let guard = 0; run.phase !== 'over' && run.stage < 14 && guard < 20000; guard++) {
    let events = null;
    if (run.phase === 'ready') {
      stock(run);
      run.level.goal = Math.round(run.level.goal * (long ? 9 : 0.35));
      const before = look(run);
      events = E.light(run);
      v = { ...before, board: E.emptyBoard(run), score: run.level.score, cat: run.level.cat, x: run.level.x, combo: run.level.combo };
    } else if (run.phase === 'play') events = (run.level.clock && Math.random() < 0.3 && E.tick(run, 4000)) || move(run); // the clock runs between moves
    else if (run.phase === 'hit') events = (Math.random() < 0.6 ? E.keepGoing : E.cashIn)(run);
    else if (run.phase === 'cleared') E.collect(run);
    else if (run.phase === 'victory') E.goEndless(run);
    else if (run.phase === 'shop') shop(run);
    if (!events) continue;
    moves++;
    apply(v, events, E.mapOf(run));
    const wrong = difference(run, v);
    if (wrong) {
      console.error(`  FAIL  ${wrong}\n        seed ${seed}, map ${run.map}, stage ${run.stage}, events ${events.map((e) => e.t).join(' ')}`);
      process.exit(1);
    }
  }
}
console.log(`  ok    the screen's replay matched the rules for all ${moves} moves in ${runs.length} runs, and ${refills} times that the trays ran out and came back`);
