// The rules of Overkiln. No DOM, no timers: every action changes the run and returns a
// list of events, which the interface plays back as animation. The run is plain JSON, so
// saving is JSON.stringify(run).
//
// Phases: ready -> play -> (hit -> play)* -> sealed -> [victory] -> [gift] -> market -> ready
//         play -> over

import { hash, roll, rollInt, pick, shuffle, pickWeighted, randomSeed } from './rng.js';
import { SHAPES, SHAPE_IDS } from './shapes.js';
import {
  BASE_POCKETS, BASE_SHELF, BASE_TOSSES, BASE_TRAYS, COLORS, CRATES, EMPRESS, EMPRESS_PAIRS,
  GLAZES, LAST_DAY, MIN_BAG, PATRON, PATRONS, PATTERN, PATTERNS, PERK, PERKS, SLOT_PAY,
  STREAK_GRACE, SUPPLIES, SUPPLY, TILE_CLAY, TOOL, TOOLS, WORKSHOP, fmtTimes, patternFor, targetFor,
} from './content.js';

export const SAVE_VERSION = 1;
export const SIZE = 8;
export const CELLS = SIZE * SIZE;

export const at = (r, c) => r * SIZE + c;
export const rowOf = (i) => Math.floor(i / SIZE);
export const colOf = (i) => i % SIZE;

// ================================================================ setup

export function newRun(opts = {}) {
  const shop = WORKSHOP[opts.workshop] || WORKSHOP.corner;
  const seed = opts.seed || randomSeed();
  const run = {
    v: SAVE_VERSION,
    seed,
    daily: opts.daily || null,
    workshop: shop.id,
    year: opts.year || 1,
    rng: {
      bag: hash(`${seed}:bag`), luck: hash(`${seed}:luck`),
      shop: hash(`${seed}:shop`), fate: hash(`${seed}:fate`),
    },
    phase: 'ready',
    day: 1,
    slot: 0,
    coins: shop.coins ?? 5,
    bag: [],
    nextId: 1,
    tools: [],
    supplies: [],
    perks: {},
    patterns: Object.fromEntries(PATTERNS.map((p) => [p.id, 1])),
    patron: null,
    metPatrons: [],
    carry: 0,
    carryStreak: 0,
    freeCrates: 0,
    smashes: 0,
    firing: null,
    market: null,
    crate: null,
    gift: null,
    payout: null,
    won: false,
    stats: { heat: 0, best: 0, bestPattern: null, lines: 0, mostLines: 0, placed: 0, overkilns: 0, tossed: 0, plays: {}, firings: 0 },
  };

  const colors = shop.colors || [0, 1, 2, 3];
  const spread = shuffle(run, 'bag', shop.bag.map((_, i) => colors[i % colors.length]));
  shop.bag.forEach((shape, i) => addShape(run, { shape, color: spread[i], glaze: null }));
  if (shop.tool) addTool(run, shop.tool);

  choosePatron(run);
  prepare(run);
  return run;
}

function addShape(run, { shape, color, glaze }) {
  const piece = { id: run.nextId++, shape, color, glaze: glaze || null };
  run.bag.push(piece);
  return piece;
}

function addTool(run, id) {
  const def = TOOL[id];
  const tool = { uid: run.nextId++, id, paid: def.cost };
  if (def.n !== undefined) tool.n = def.n;
  run.tools.push(tool);
  return tool;
}

function choosePatron(run) {
  const { day } = run;
  if (day % LAST_DAY === 0) {
    run.patron = { id: EMPRESS.id, quirks: [...pick(run, 'fate', EMPRESS_PAIRS)] };
  } else {
    let pool = PATRONS.filter((p) => p.from <= day && !run.metPatrons.includes(p.id));
    if (!pool.length) {
      run.metPatrons = [];
      pool = PATRONS.filter((p) => p.from <= day);
    }
    const id = pick(run, 'fate', pool).id;
    run.metPatrons.push(id);
    run.patron = { id, quirks: [id] };
    // Long after the festival every patron is twice the trouble.
    if (day > LAST_DAY) run.patron.quirks = [...pick(run, 'fate', EMPRESS_PAIRS)];
  }
  if (run.patron.quirks.includes('rival')) {
    const owned = COLORS.map((_, k) => k).filter((k) => run.bag.some((p) => p.color === k));
    run.patron.color = pick(run, 'fate', owned.length ? owned : [0, 1, 2, 3]);
  }
}

/** What the patron wants, in words. One line per quirk. */
export function patronLines(patron) {
  return patron.quirks.map((q) => PATRON[q].text.replace('{color}', COLORS[patron.color ?? 0]));
}

export const patronName = (patron) => (patron.id === EMPRESS.id ? EMPRESS.name : PATRON[patron.id].name);

/** Work out the next firing without starting it, so the player can see what is coming. */
function prepare(run) {
  const quirks = run.slot === 2 ? run.patron.quirks : [];
  let target = targetFor(run.day, run.slot, run.year);
  if (quirks.includes('giant')) target = Math.round(target * 1.5);
  run.phase = 'ready';
  run.firing = {
    target, quirks, color: run.patron.color ?? null,
    heat: 0, hit: false, over: false, overkiln: false,
    board: Array(CELLS).fill(null),
    deck: [], used: [], tray: [], need: 0, step: 'place', queue: [],
    trayNo: 0, trayMax: 0, tosses: 0,
    streak: 0, grace: 0, clears: 0, trayClears: 0, kindling: false, cat: -1,
  };
}

// ================================================================ looking things up

export const perk = (run, id) => run.perks[id] || 0;
export const year = (run) => run.year;
const shopOf = (run) => WORKSHOP[run.workshop] || WORKSHOP.corner;
const activeTools = (run) => run.tools.filter((t) => !t.lent);
export const hasTool = (run, id) => activeTools(run).some((t) => t.id === id);
export const hasQuirk = (run, id) => run.firing.quirks.includes(id);
export const pieceOf = (run, id) => run.bag.find((p) => p.id === id) || null;

function sumMods(run, key) {
  return activeTools(run).reduce((sum, t) => sum + (TOOL[t.id].mods?.[key] || 0), 0);
}

export const shelfSize = (run) => BASE_SHELF + (shopOf(run).shelf || 0) + perk(run, 'hooks');
export const pocketSize = (run) => BASE_POCKETS + perk(run, 'apron');
export const graceSize = (run) => STREAK_GRACE + perk(run, 'patience');
export const streakStep = (run) => 1 + sumMods(run, 'streakFire');

function trayCount(run) {
  let n = BASE_TRAYS + (shopOf(run).trays || 0) + perk(run, 'racks') + sumMods(run, 'trays');
  if (run.year >= 5) n -= 1;
  if (hasQuirk(run, 'duke')) n -= 2;
  if (hasQuirk(run, 'twins')) n += 3;
  return Math.max(3, n);
}

function tossCount(run) {
  if (hasQuirk(run, 'miser')) return 0;
  let n = BASE_TOSSES + (shopOf(run).tosses || 0) + 2 * perk(run, 'bins') + sumMods(run, 'tosses');
  if (run.year >= 3) n -= 1;
  return Math.max(0, n);
}

/** Shapes you must place before the next tray comes. */
function handSize(run) {
  return hasQuirk(run, 'twins') ? 2 : shopOf(run).hand || 3;
}

// ================================================================ board helpers

export function fits(board, shape, r, c) {
  if (r < 0 || c < 0 || r + shape.h > SIZE || c + shape.w > SIZE) return false;
  return shape.cells.every(([y, x]) => !board[at(r + y, c + x)]);
}

export function fitsAnywhere(board, shape) {
  for (let r = 0; r + shape.h <= SIZE; r++) {
    for (let c = 0; c + shape.w <= SIZE; c++) if (fits(board, shape, r, c)) return true;
  }
  return false;
}

/** Rows and columns that clear on this board, given tools and patrons. */
export function fullLines(run, board = run.firing.board) {
  const edgeless = hasQuirk(run, 'architect');
  const spareGap = hasTool(run, 'float') ? 1 : 0;
  const rows = [];
  const cols = [];
  for (let n = 0; n < SIZE; n++) {
    if (edgeless && (n === 0 || n === SIZE - 1)) continue;
    let inRow = 0;
    let inCol = 0;
    for (let k = 0; k < SIZE; k++) {
      if (board[at(n, k)]) inRow++;
      if (board[at(k, n)]) inCol++;
    }
    if (inRow >= SIZE - spareGap) rows.push(n);
    if (inCol === SIZE) cols.push(n);
  }
  return { rows, cols };
}

/** What would clear if this shape went here. Used for the highlight while dragging. */
export function previewLines(run, slot, r, c) {
  const shape = SHAPES[pieceOf(run, run.firing.tray[slot]).shape];
  const board = run.firing.board.slice();
  for (const [y, x] of shape.cells) board[at(r + y, c + x)] = { c: 0 };
  const { rows, cols } = fullLines(run, board);
  return { rows, cols, pattern: patternFor(rows.length, cols.length) };
}

/** The Masked Guest makes you play the tray in order. */
export function canPlay(run, slot) {
  const { tray } = run.firing;
  if (run.phase !== 'play' || tray[slot] == null) return false;
  return !hasQuirk(run, 'masked') || tray.findIndex((id) => id != null) === slot;
}

/** True when no shape the player can reach fits anywhere. */
export function isStuck(run) {
  const f = run.firing;
  if (run.phase !== 'play' || f.step !== 'place') return false;
  const spin = hasTool(run, 'wheel');
  for (let slot = 0; slot < f.tray.length; slot++) {
    if (!canPlay(run, slot)) continue;
    let shape = SHAPES[pieceOf(run, f.tray[slot]).shape];
    for (let turns = 0; turns < (spin ? 4 : 1); turns++) {
      if (fitsAnywhere(f.board, shape)) return false;
      shape = SHAPES[shape.turned];
    }
  }
  return true;
}

// ================================================================ a firing

export function light(run) {
  const f = run.firing;
  const ev = [];
  run.phase = 'play';

  if (hasQuirk(run, 'collector') && run.tools.length) {
    const prize = run.tools.reduce((a, b) => (TOOL[b.id].cost > TOOL[a.id].cost ? b : a));
    prize.lent = true;
    ev.push({ t: 'lent', uid: prize.uid });
  }
  f.trayMax = trayCount(run);
  f.tosses = tossCount(run);
  f.grace = graceSize(run);
  f.deck = shuffle(run, 'bag', run.bag.map((p) => p.id));

  if (hasTool(run, 'flue') && run.carry > 0) {
    f.heat = Math.min(run.carry, Math.round(f.target * 0.3));
    ev.push({ t: 'carry', heat: f.heat });
  }
  if (hasTool(run, 'hoist')) f.streak = run.carryStreak;
  run.carry = 0;
  run.carryStreak = 0;

  if (hasQuirk(run, 'mason')) {
    const cells = [];
    const spots = shuffle(run, 'fate', [...Array(CELLS).keys()]);
    for (const i of spots) {
      if (cells.length === 8) break;
      f.board[i] = { c: -1, g: null, k: 'brick', hp: 2, t: 1 };
      cells.push(i);
    }
    sprout(f, ev, 'brick', cells);
  }
  if (hasTool(run, 'cat')) f.cat = rollInt(run, 'luck', CELLS);

  deal(run, ev);
  return ev;
}

function drawShape(f, run) {
  if (!f.deck.length) {
    f.deck = shuffle(run, 'bag', f.used.filter((id) => pieceOf(run, id)));
    f.used = [];
  }
  return f.deck.pop() ?? null;
}

function deal(run, ev) {
  const f = run.firing;
  f.trayNo++;
  f.trayClears = 0;
  const hand = handSize(run);
  f.tray = [];
  for (let i = 0; i < hand + sumMods(run, 'deal'); i++) {
    const id = drawShape(f, run);
    if (id != null) f.tray.push(id);
  }
  f.need = Math.min(hand, f.tray.length);
  f.step = 'place';
  ev.push({ t: 'deal', tray: [...f.tray], no: f.trayNo, max: f.trayMax });
}

/** Put the shape in `slot` on the board with its top-left corner at (r, c). */
export function place(run, slot, r, c) {
  const f = run.firing;
  if (!canPlay(run, slot)) return null;
  const piece = pieceOf(run, f.tray[slot]);
  const shape = SHAPES[piece.shape];
  if (!fits(f.board, shape, r, c)) return null;

  const ev = [];
  const cells = shape.cells.map(([y, x]) => at(r + y, c + x));
  for (const i of cells) f.board[i] = { c: piece.color, g: piece.glaze, t: f.trayNo };
  f.tray[slot] = null;
  f.used.push(piece.id);
  f.need--;
  run.stats.placed++;
  ev.push({ t: 'place', slot, cells, color: piece.color, glaze: piece.glaze });

  settle(run, ev, { cells, family: shape.family, size: shape.size, placed: true });
  advance(run, ev);
  return ev;
}

/** Swap one shape for a new one from the bag. */
export function toss(run, slot) {
  const f = run.firing;
  if (!canPlay(run, slot) || f.tosses <= 0) return null;
  if (!f.deck.length && !f.used.length) return null;
  const old = f.tray[slot];
  const next = drawShape(f, run);
  f.used.push(old);
  f.tray[slot] = next;
  f.tosses--;
  run.stats.tossed++;
  const ev = [{ t: 'toss', slot, id: next }];
  for (const me of activeTools(run)) {
    if (TOOL[me.id].toss) {
      TOOL[me.id].toss(me, run);
      ev.push({ t: 'toolup', uid: me.uid });
    }
  }
  return ev;
}

/** Potter's Wheel: turn a shape a quarter clockwise. */
export function rotate(run, slot) {
  if (!canPlay(run, slot) || !hasTool(run, 'wheel')) return null;
  const piece = pieceOf(run, run.firing.tray[slot]);
  if (SHAPES[piece.shape].turned === piece.shape) return null;
  piece.shape = SHAPES[piece.shape].turned;
  return [{ t: 'rotate', slot }];
}

/** Give up on the shapes left in this tray. Only allowed when none of them fit. */
export function scrapTray(run) {
  if (!isStuck(run)) return null;
  const f = run.firing;
  const ev = [{ t: 'scrap' }];
  f.need = 0;
  advance(run, ev);
  return ev;
}

// Runs the turn forward until the player has something to do.
function advance(run, ev) {
  const f = run.firing;
  while (run.phase === 'play') {
    if (checkTarget(run, ev)) return;
    if (f.step === 'place') {
      if (f.need > 0 && f.tray.some((id) => id != null)) return;
      for (const id of f.tray) if (id != null) f.used.push(id);
      f.tray = [];
      f.step = 'helpers';
      f.queue = activeTools(run).filter((t) => TOOL[t.id].endTray).map((t) => t.uid);
    } else if (f.step === 'helpers') {
      const uid = f.queue.shift();
      const me = run.tools.find((t) => t.uid === uid);
      if (me) TOOL[me.id].endTray(helperApi(run, ev), me);
      if (!f.queue.length) f.step = 'quirks';
    } else if (f.step === 'quirks') {
      f.step = 'deal';
      patronTurn(run, ev);
    } else if (f.trayNo < f.trayMax) {
      deal(run, ev);
      return;
    } else {
      const urn = activeTools(run).find((t) => t.id === 'phoenix');
      if (urn && !f.hit) {
        f.trayMax += 3;
        loseTool(run, ev, urn, 'shattered');
        ev.push({ t: 'phoenix' });
      } else if (f.hit) {
        finish(run, ev);
      } else {
        run.phase = 'over';
        run.stats.heat = Math.max(run.stats.heat, f.heat);
        returnTools(run);
        ev.push({ t: 'over' });
      }
    }
  }
}

function checkTarget(run, ev) {
  const f = run.firing;
  if (f.heat >= f.target * 2) {
    f.hit = true;
    f.overkiln = true;
    ev.push({ t: 'overkiln' });
    finish(run, ev);
    return true;
  }
  if (f.hit || f.heat < f.target) return false;
  f.hit = true;
  const shapesLeft = f.step === 'place' && f.need > 0 && f.tray.some((id) => id != null);
  if (f.trayNo >= f.trayMax && !shapesLeft) {
    finish(run, ev);
  } else {
    run.phase = 'hit';
    ev.push({ t: 'hit', spare: f.trayMax - f.trayNo });
  }
  return true;
}

/** The target is met: stop here and collect. */
export function seal(run) {
  if (run.phase !== 'hit' && !(run.phase === 'play' && run.firing.hit)) return null;
  const ev = [];
  finish(run, ev);
  return ev;
}

/** The target is met: keep going for twice the heat. */
export function overfire(run) {
  if (run.phase !== 'hit') return null;
  run.phase = 'play';
  run.firing.over = true;
  const ev = [{ t: 'overfire' }];
  advance(run, ev);
  return ev;
}

function patronTurn(run, ev) {
  const f = run.firing;
  if (hasQuirk(run, 'frost') && f.heat > 0) {
    const floor = f.hit ? f.target : 0;
    const heat = Math.max(floor, Math.floor(f.heat * 0.92));
    if (heat < f.heat) ev.push({ t: 'cool', lost: f.heat - heat, heat });
    f.heat = heat;
  }
  if (hasQuirk(run, 'dancer')) {
    const turned = Array(CELLS).fill(null);
    for (let i = 0; i < CELLS; i++) turned[at(colOf(i), SIZE - 1 - rowOf(i))] = f.board[i];
    f.board = turned;
    if (f.cat >= 0) f.cat = at(colOf(f.cat), SIZE - 1 - rowOf(f.cat));
    ev.push({ t: 'turn', cat: f.cat });
    settle(run, ev, { cells: [] }); // with a Grout Float, a turned column can be a finished row
  }
  if (hasQuirk(run, 'gardener')) {
    const gaps = shuffle(run, 'fate', emptyCells(f.board)).slice(0, 2);
    for (const i of gaps) f.board[i] = { c: -1, g: null, k: 'weed', t: f.trayNo };
    if (gaps.length) {
      sprout(f, ev, 'weed', gaps);
      settle(run, ev, { cells: gaps }); // weeds can finish a line
    }
  }
}

/** Tells the interface that tiles appeared on their own. `uid` is the tool that did it. */
function sprout(f, ev, kind, cells, uid) {
  ev.push({ t: 'sprout', kind, cells, colors: cells.map((i) => f.board[i].c), uid });
}

const emptyCells = (board) => board.reduce((out, cell, i) => (cell ? out : (out.push(i), out)), []);

// ================================================================ scoring

/** Clears and scores any full lines. `src` is what caused it. */
function settle(run, ev, src) {
  const { rows, cols } = fullLines(run);
  if (rows.length + cols.length) score(run, ev, src, rows, cols);
  else if (src.placed) miss(run, ev);
}

function miss(run, ev) {
  const f = run.firing;
  for (const me of activeTools(run)) {
    if (TOOL[me.id].miss) {
      TOOL[me.id].miss(me, run);
      ev.push({ t: 'toolup', uid: me.uid });
    }
  }
  if (f.streak === 0) return;
  f.grace--;
  if (f.grace > 0) {
    ev.push({ t: 'grace', grace: f.grace });
    return;
  }
  f.streak = hasTool(run, 'hoist') ? Math.floor(f.streak / 2) : 0;
  f.grace = graceSize(run);
  ev.push({ t: 'streak', streak: f.streak, grace: f.grace, lost: true });
}

function score(run, ev, src, rows, cols) {
  const f = run.firing;
  const pattern = patternFor(rows.length, cols.length);
  const level = hasQuirk(run, 'critic') ? 1 : run.patterns[pattern.id];
  const grey = hasQuirk(run, 'friar');
  const rival = hasQuirk(run, 'rival') ? f.color : null;

  let clay = pattern.clay + pattern.upClay * (level - 1);
  let fire = pattern.fire + pattern.upFire * (level - 1);

  // ---- which tiles go, in ripple order from the shape that did it
  const inLine = new Set();
  for (const r of rows) for (let k = 0; k < SIZE; k++) inLine.add(at(r, k));
  for (const c of cols) for (let k = 0; k < SIZE; k++) inLine.add(at(k, c));
  const middle = src.cells.reduce((s, i) => [s[0] + rowOf(i) / src.cells.length, s[1] + colOf(i) / src.cells.length], [0, 0]);
  const reach = (i) => Math.hypot(rowOf(i) - middle[0], colOf(i) - middle[1]);
  const fresh = new Set(src.cells);

  const tiles = [...inLine].filter((i) => f.board[i]).sort((a, b) => reach(a) - reach(b) || a - b).map((i) => {
    const cell = f.board[i];
    const dead = !!cell.k || (rival !== null && cell.c === rival && !(cell.g === 'pearl' && !grey));
    return {
      i, r: rowOf(i), c: colOf(i), dead,
      color: dead || grey ? -1 : cell.c,
      glaze: dead || grey ? null : cell.g,
      age: Math.max(0, f.trayNo - cell.t),
      fresh: fresh.has(i),
    };
  });

  // ---- what stays behind
  const kept = tiles.filter((t) => t.glaze === 'wax' || f.board[t.i].hp > 1).map((t) => t.i);
  const removed = tiles.map((t) => t.i).filter((i) => !kept.includes(i));
  const remaining = f.board.filter(Boolean).length - removed.length;

  // ---- streak
  f.streak++;
  f.grace = graceSize(run);
  f.clears++;
  f.trayClears++;
  const streakFire = (f.streak - 1) * streakStep(run);
  fire += streakFire;
  ev.push({ t: 'lines', rows, cols, pattern: pattern.id, level, clay, fire, streak: f.streak, streakFire, grace: f.grace });

  // ---- each tile
  const tools = activeTools(run);
  const c = {
    run, f, rows, cols, tiles, remaining,
    lines: rows.length + cols.length,
    pattern: pattern.id,
    family: src.family || null,
    size: src.placed ? src.size : 0,
    firstOfTray: f.trayClears === 1,
    me: null,
    is: (t, color) => t.color === color || t.glaze === 'pearl',
    count: (color) => tiles.filter((t) => t.color === color || t.glaze === 'pearl').length,
    chance: (p) => roll(run, 'luck') < p,
    wakeCat() {
      f.cat = -1;
      return true;
    },
    clay(n) { clay += n; say('clay', `+${n}`); },
    fire(n) { fire += n; say('fire', `+${n}`); },
    times(x) { fire *= x; say('times', `×${fmtTimes(x)}`); },
    coin(n) { run.coins += n; say('coin', `${n > 0 ? '+' : '−'}${Math.abs(n)}`); },
  };
  const say = (kind, text) => ev.push({ t: 'tool', uid: c.me?.uid, kind, text, clay, fire, coins: run.coins });

  const perTile = tools.filter((t) => TOOL[t.id].tile);
  const twice = tools.find((t) => t.id === 'coat');
  for (const t of tiles) {
    const passes = twice && t.fresh && !t.dead ? 2 : 1;
    for (let pass = 0; pass < passes; pass++) {
      let dClay = 0;
      let dFire = 0;
      let times = 1;
      let coin = 0;
      const by = pass ? [twice.uid] : [];
      if (!t.dead) {
        dClay = TILE_CLAY + 4 * perk(run, 'dense');
        if (t.glaze === 'stone') dClay += 15;
        if (t.glaze === 'pearl') dClay += 5;
        if (t.glaze === 'ember') dFire += 2;
        if (t.glaze === 'crackle') times *= 1.2;
        if (t.glaze === 'gold' && c.chance(1 / 3)) coin += 1;
        for (const me of perTile) {
          const got = TOOL[me.id].tile(t, c, me);
          if (!got) continue;
          dClay += got.clay || 0;
          dFire += got.fire || 0;
          times *= got.times || 1;
          coin += got.coin || 0;
          by.push(me.uid);
        }
      }
      clay += dClay;
      fire = (fire + dFire) * times;
      run.coins += coin;
      ev.push({ t: 'tile', i: t.i, dClay, dFire, times, coin, by, clay, fire, coins: run.coins });
    }
  }

  // ---- each tool, left to right
  const draft = perk(run, 'draft');
  if (draft) c.fire(4 * draft);
  for (const me of tools) {
    if (!TOOL[me.id].score) continue;
    c.me = me;
    TOOL[me.id].score(c, me);
  }
  c.me = null;

  if (remaining === 0) {
    fire *= 2;
    ev.push({ t: 'bonus', name: 'Clean kiln', text: '×2', clay, fire });
  }
  if (f.kindling) {
    f.kindling = false;
    fire *= 2;
    ev.push({ t: 'bonus', name: 'Kindling', text: '×2', clay, fire });
  }

  // ---- heat
  let gain = Math.round(clay * fire);
  if (hasQuirk(run, 'abbot') && pattern.id === 'single') gain = Math.round(gain / 2);
  f.heat += gain;

  for (const i of removed) f.board[i] = null;
  for (const i of kept) {
    if (f.board[i].hp) f.board[i].hp--;
    else f.board[i].g = null;
  }
  if (f.cat < 0 && hasTool(run, 'cat')) f.cat = rollInt(run, 'luck', CELLS);

  const s = run.stats;
  s.lines += c.lines;
  s.mostLines = Math.max(s.mostLines, c.lines);
  s.plays[pattern.id] = (s.plays[pattern.id] || 0) + 1;
  s.heat = Math.max(s.heat, f.heat);
  if (gain > s.best) {
    s.best = gain;
    s.bestPattern = pattern.id;
  }
  ev.push({ t: 'heat', gain, heat: f.heat, clay, fire, pattern: pattern.id, lines: c.lines, removed, kept, cat: f.cat, clean: remaining === 0, coins: run.coins });
}

// ================================================================ tools that act by themselves

function loseTool(run, ev, me, why) {
  run.tools = run.tools.filter((t) => t.uid !== me.uid);
  ev.push({ t: 'gone', uid: me.uid, id: me.id, why });
}

function helperApi(run, ev) {
  const f = run.firing;
  return {
    chance: (p) => roll(run, 'luck') < p,
    lose: (me, why) => loseTool(run, ev, me, why),

    /** Potted Ivy: one tile appears in the gap with the most tiles and walls around it. */
    grow(me, color) {
      const gaps = emptyCells(f.board);
      if (!gaps.length || gaps.length === CELLS) return;
      const snug = (i) => 4 - neighbours(i).filter((n) => !f.board[n]).length;
      const most = Math.max(...gaps.map(snug));
      const i = pick(run, 'luck', gaps.filter((g) => snug(g) === most));
      f.board[i] = { c: color, g: null, t: f.trayNo };
      sprout(f, ev, 'tile', [i], me.uid);
      settle(run, ev, { cells: [i] });
    },

    /** Apprentice: fill up to two gaps in the fullest unfinished line. */
    fillGap(me) {
      let best = null;
      const edgeless = hasQuirk(run, 'architect');
      for (let n = 0; n < SIZE; n++) {
        if (edgeless && (n === 0 || n === SIZE - 1)) continue;
        for (const line of [rowCells(n), colCells(n)]) {
          const gaps = line.filter((i) => !f.board[i]);
          if (gaps.length && gaps.length < SIZE && (!best || gaps.length < best.length)) best = gaps;
        }
      }
      if (!best) return;
      // Prefer gaps whose crossing line is also nearly full.
      const crowd = (i) => [...rowCells(rowOf(i)), ...colCells(colOf(i))].filter((k) => f.board[k]).length;
      const cells = best.sort((a, b) => crowd(b) - crowd(a) || a - b).slice(0, 2);
      for (const i of cells) f.board[i] = { c: rollInt(run, 'luck', 4), g: null, t: f.trayNo };
      sprout(f, ev, 'tile', cells, me.uid);
      settle(run, ev, { cells });
    },

    /** Almanac: the pattern you lean on gets better. */
    levelFavourite(me) {
      const [id] = Object.entries(run.stats.plays).sort((a, b) => b[1] - a[1])[0] || ['single'];
      run.patterns[id]++;
      ev.push({ t: 'levelup', pattern: id, level: run.patterns[id], uid: me.uid });
    },
  };
}

const rowCells = (r) => Array.from({ length: SIZE }, (_, k) => at(r, k));
const colCells = (c) => Array.from({ length: SIZE }, (_, k) => at(k, c));

function neighbours(i) {
  const r = rowOf(i);
  const c = colOf(i);
  const out = [];
  if (r > 0) out.push(i - SIZE);
  if (r < SIZE - 1) out.push(i + SIZE);
  if (c > 0) out.push(i - 1);
  if (c < SIZE - 1) out.push(i + 1);
  return out;
}

// ================================================================ the end of a firing

const returnTools = (run) => run.tools.forEach((t) => delete t.lent);

function finish(run, ev) {
  const f = run.firing;
  run.phase = 'sealed';
  run.stats.firings++;
  returnTools(run);

  const api = helperApi(run, ev);
  for (const me of [...run.tools]) TOOL[me.id].endFiring?.(run, me, api);
  if (run.slot === 2) for (const me of [...run.tools]) TOOL[me.id].endDay?.(run, me, api);

  if (hasTool(run, 'flue')) run.carry = Math.max(0, f.heat - f.target);
  if (hasTool(run, 'hoist')) run.carryStreak = f.streak;

  const spare = Math.max(0, f.trayMax - f.trayNo);
  const lines = [{ label: run.slot === 2 ? 'Patron’s fee' : 'Firing fee', n: SLOT_PAY[run.slot] }];
  if (spare) lines.push({ label: `${spare} unused ${spare === 1 ? 'tray' : 'trays'}`, n: spare });
  if (f.overkiln) {
    run.stats.overkilns++;
    run.freeCrates++;
    lines.push({ label: 'Overkiln', n: 0, crate: true });
  }
  if (perk(run, 'purse')) lines.push({ label: PERK.purse.name, n: 2 * perk(run, 'purse') });
  for (const me of run.tools) {
    const n = TOOL[me.id].pay?.(run, me) || 0;
    if (n) lines.push({ label: TOOL[me.id].name, n, uid: me.uid });
  }
  run.payout = { lines, total: lines.reduce((s, l) => s + l.n, 0), heat: f.heat, target: f.target, overkiln: f.overkiln };
  ev.push({ t: 'sealed', overkiln: f.overkiln });
}

/** Take the payout and move on. */
export function collect(run) {
  if (run.phase !== 'sealed') return null;
  run.coins += run.payout.total;
  run.payout = null;
  if (run.slot < 2) openMarket(run);
  else if (run.day === LAST_DAY && !run.won) {
    run.won = true;
    run.phase = 'victory';
  } else offerGift(run);
  return run.phase;
}

/** After the festival: carry on into endless days. */
export function keepFiring(run) {
  if (run.phase !== 'victory') return null;
  offerGift(run);
  return run.phase;
}

// ================================================================ gifts

function offerGift(run) {
  const pool = PERKS.filter((p) => perk(run, p.id) < p.max);
  run.gift = [];
  while (run.gift.length < 3 && pool.length) {
    const p = pickWeighted(run, 'shop', pool);
    pool.splice(pool.indexOf(p), 1);
    run.gift.push(p.id);
  }
  run.phase = 'gift';
}

export function takeGift(run, i) {
  if (run.phase !== 'gift' || !run.gift[i]) return null;
  const id = run.gift[i];
  run.perks[id] = perk(run, id) + 1;
  if (id === 'guild') for (const p of PATTERNS) run.patterns[p.id]++;
  if (id === 'apron') run.supplies.push(pickWeighted(run, 'shop', SUPPLIES).id);
  run.gift = null;
  openMarket(run);
  return id;
}

// ================================================================ the market

export function priceOf(run, base) {
  const markup = (shopOf(run).markup || 0) + (run.year >= 4 ? 1 : 0) - perk(run, 'haggle');
  return Math.max(1, base + markup);
}

export const rerollPrice = (run) => priceOf(run, 2) + run.market.rerolls;
export const smashPrice = (run) => priceOf(run, 2) + Math.min(5, run.smashes);
export const sellPrice = (tool) => Math.max(1, Math.floor((tool.paid ?? TOOL[tool.id].cost) / 2));

function openMarket(run) {
  run.phase = 'market';
  run.market = { rerolls: 0, offers: [], crates: [] };
  restock(run);
}

function randomTool(run, taken) {
  const rare = Math.min(14, 5 + run.day);
  const weights = [64, 30, rare];
  const pool = TOOLS.filter((t) => !taken.includes(t.id));
  if (!pool.length) return null;
  const tier = pickWeighted(run, 'shop', weights.map((w, tierNo) => ({ w: pool.some((t) => t.tier === tierNo) ? w : 0, tierNo }))).tierNo;
  return pick(run, 'shop', pool.filter((t) => t.tier === tier));
}

function restock(run) {
  const taken = run.tools.map((t) => t.id);
  const offers = [];
  for (let i = 0; i < 2 + perk(run, 'stall'); i++) {
    const def = randomTool(run, taken);
    if (!def) break;
    taken.push(def.id);
    offers.push({ kind: 'tool', id: def.id, price: priceOf(run, def.cost) });
  }
  const supply = pickWeighted(run, 'shop', SUPPLIES);
  offers.push({ kind: 'supply', id: supply.id, price: priceOf(run, supply.cost) });

  const kinds = CRATES.slice();
  const crates = [];
  for (let i = 0; i < 2; i++) {
    const def = pickWeighted(run, 'shop', kinds);
    kinds.splice(kinds.indexOf(def), 1);
    crates.push({ id: def.id, price: priceOf(run, def.cost) });
  }
  run.market.offers = offers;
  run.market.crates = crates;
}

export function reroll(run) {
  const cost = rerollPrice(run);
  if (run.phase !== 'market') return 'no';
  if (run.coins < cost) return 'poor';
  run.coins -= cost;
  run.market.rerolls++;
  restock(run);
  return 'ok';
}

export function buy(run, i) {
  const offer = run.market?.offers[i];
  if (run.phase !== 'market' || !offer || offer.sold) return 'no';
  if (run.coins < offer.price) return 'poor';
  if (offer.kind === 'tool') {
    if (run.tools.length >= shelfSize(run)) return 'full';
    addTool(run, offer.id).paid = offer.price;
  } else {
    if (run.supplies.length >= pocketSize(run)) return 'full';
    run.supplies.push(offer.id);
  }
  run.coins -= offer.price;
  offer.sold = true;
  return 'ok';
}

// Selling is only for the market, so nobody sells a Drying Rack right after it gave a tray.
export function sellTool(run, uid) {
  const tool = run.tools.find((t) => t.uid === uid);
  if (run.phase !== 'market' || !tool) return 0;
  const price = sellPrice(tool);
  run.tools = run.tools.filter((t) => t !== tool);
  run.coins += price;
  return price;
}

export function sellSupply(run, i) {
  if (run.phase !== 'market' || run.supplies[i] === undefined) return 0;
  run.supplies.splice(i, 1);
  run.coins += 1;
  return 1;
}

export function moveTool(run, uid, dir) {
  const from = run.tools.findIndex((t) => t.uid === uid);
  const to = from + dir;
  if (from < 0 || to < 0 || to >= run.tools.length) return false;
  [run.tools[from], run.tools[to]] = [run.tools[to], run.tools[from]];
  return true;
}

/** Break a shape out of the bag for good. */
export function smash(run, id) {
  const cost = smashPrice(run);
  if (run.phase !== 'market' || !pieceOf(run, id)) return 'no';
  if (run.bag.length <= MIN_BAG) return 'small';
  if (run.coins < cost) return 'poor';
  run.coins -= cost;
  run.smashes++;
  run.bag = run.bag.filter((p) => p.id !== id);
  return 'ok';
}

// ---------------------------------------------------------------- crates

export function crateCost(run, i) {
  const crate = run.market.crates[i];
  return run.freeCrates > 0 ? 0 : crate.price;
}

export function openCrate(run, i) {
  const crate = run.market?.crates[i];
  if (run.phase !== 'market' || !crate || crate.sold || run.crate) return 'no';
  const cost = crateCost(run, i);
  if (run.coins < cost) return 'poor';
  if (crate.id === 'tools' && run.tools.length >= shelfSize(run)) return 'full';
  if (crate.id === 'supplies' && run.supplies.length >= pocketSize(run)) return 'full';
  if (run.freeCrates > 0) run.freeCrates--;
  run.coins -= cost;
  crate.sold = true;
  run.crate = { kind: crate.id, options: crateOptions(run, crate.id) };
  return 'ok';
}

function crateOptions(run, kind) {
  const three = (list) => {
    const pool = list.slice();
    const out = [];
    while (out.length < 3 && pool.length) {
      const x = pickWeighted(run, 'shop', pool);
      pool.splice(pool.indexOf(x), 1);
      out.push(x.id);
    }
    return out;
  };
  switch (kind) {
    case 'shapes':
      return shuffle(run, 'shop', SHAPE_IDS).slice(0, 3).map((shape) => ({
        shape,
        color: pick(run, 'shop', shopOf(run).colors || [0, 1, 2, 3]),
        glaze: roll(run, 'shop') < 0.3 ? pickWeighted(run, 'shop', GLAZES).id : null,
      }));
    case 'glaze':
      return three(GLAZES);
    case 'patterns':
      return three(PATTERNS.map((p) => ({ id: p.id, w: { single: 10, double: 10, cross: 10, triple: 9, quad: 5, inferno: 3 }[p.id] })));
    case 'supplies':
      return three(SUPPLIES);
    case 'tools': {
      const taken = run.tools.map((t) => t.id);
      const out = [];
      for (let i = 0; i < 3; i++) {
        const def = randomTool(run, taken);
        if (def) { taken.push(def.id); out.push(def.id); }
      }
      return out;
    }
    default:
      return [];
  }
}

/** Choose from an open crate. A glaze needs a second step: which shape gets it. */
export function pickCrate(run, i) {
  const { crate } = run;
  if (!crate) return null;
  const choice = crate.options[i];
  if (choice === undefined) return null;
  if (crate.kind === 'glaze') {
    if (!crate.glaze) {
      crate.glaze = choice;
      const plain = run.bag.filter((p) => !p.glaze);
      const pool = plain.length >= 6 ? plain : run.bag;
      crate.options = shuffle(run, 'shop', pool).slice(0, 6).map((p) => p.id);
      return { step: 2 };
    }
    const piece = pieceOf(run, choice);
    piece.glaze = crate.glaze;
    run.crate = null;
    return { piece };
  }
  run.crate = null;
  if (crate.kind === 'shapes') return { piece: addShape(run, choice) };
  if (crate.kind === 'patterns') {
    run.patterns[choice]++;
    return { pattern: choice };
  }
  if (crate.kind === 'supplies') {
    run.supplies.push(choice);
    return { supply: choice };
  }
  return { tool: addTool(run, choice) };
}

export function skipCrate(run) {
  run.crate = null;
}

/** Leave the market for the next firing. */
export function leaveMarket(run) {
  if (run.phase !== 'market' || run.crate) return false;
  run.market = null;
  run.freeCrates = 0;
  run.slot++;
  if (run.slot > 2) {
    run.slot = 0;
    run.day++;
    choosePatron(run);
  }
  prepare(run);
  return true;
}

// ================================================================ supplies

/** Can this supply be used on this target right now? */
export function canUse(run, i, target) {
  const def = SUPPLY[run.supplies[i]];
  const f = run.firing;
  if (!def || run.phase !== 'play' || f.step !== 'place') return false;
  if (def.target === 'none') {
    if (def.id === 'kindling') return !f.kindling;
    return true;
  }
  if (target === undefined) {
    if (def.target === 'filled') return f.board.some((cell) => cell && cell.c >= 0);
    if (def.target === 'empty' || def.target === 'row') return f.board.some((cell) => !cell);
    if (def.target === 'cell') return f.board.some(Boolean);
    return f.tray.some((id, slot) => id != null && canPlay(run, slot));
  }
  if (def.target === 'shape') return canPlay(run, target);
  if (def.target === 'empty') return !f.board[target];
  if (def.target === 'filled') return !!f.board[target] && f.board[target].c >= 0;
  if (def.target === 'row') return rowCells(rowOf(target)).some((cell) => !f.board[cell]);
  return target >= 0 && target < CELLS;
}

export function useSupply(run, i, target) {
  const def = SUPPLY[run.supplies[i]];
  if (!canUse(run, i, target) || (def.target !== 'none' && target === undefined)) return null;
  const f = run.firing;
  const ev = [{ t: 'supply', id: def.id }];
  run.supplies.splice(i, 1);

  switch (def.id) {
    case 'hammer': {
      const r0 = Math.min(SIZE - 3, Math.max(0, rowOf(target) - 1));
      const c0 = Math.min(SIZE - 3, Math.max(0, colOf(target) - 1));
      const cells = [];
      for (let r = r0; r < r0 + 3; r++) {
        for (let c = c0; c < c0 + 3; c++) {
          if (f.board[at(r, c)]) cells.push(at(r, c));
          f.board[at(r, c)] = null;
        }
      }
      ev.push({ t: 'smash', cells, r: r0, c: c0 });
      break;
    }
    case 'fresh': {
      const old = f.tray.filter((id) => id != null);
      f.tray = f.tray.map((id) => (id == null ? null : drawShape(f, run)));
      f.used.push(...old);
      ev.push({ t: 'deal', tray: [...f.tray], no: f.trayNo, max: f.trayMax, again: true });
      break;
    }
    case 'kindling':
      f.kindling = true;
      break;
    case 'grout': {
      const gaps = rowCells(rowOf(target)).filter((cell) => !f.board[cell])
        .sort((a, b) => Math.abs(a - target) - Math.abs(b - target)).slice(0, 3);
      for (const cell of gaps) f.board[cell] = { c: rollInt(run, 'luck', 4), g: null, t: f.trayNo };
      sprout(f, ev, 'tile', gaps);
      settle(run, ev, { cells: gaps });
      break;
    }
    case 'spare':
      f.trayMax++;
      ev.push({ t: 'trays', no: f.trayNo, max: f.trayMax });
      break;
    case 'chip':
      f.board[target] = { c: rollInt(run, 'luck', 4), g: null, t: f.trayNo };
      sprout(f, ev, 'tile', [target]);
      settle(run, ev, { cells: [target] });
      break;
    case 'dip': {
      const { c } = f.board[target];
      const cells = [];
      f.board.forEach((cell, k) => {
        if (cell && cell.c >= 0 && cell.c !== c) { cell.c = c; cells.push(k); }
      });
      ev.push({ t: 'dip', cells, color: c });
      break;
    }
    case 'mould': {
      const { shape, color, glaze } = pieceOf(run, f.tray[target]);
      const copy = addShape(run, { shape, color, glaze });
      f.deck.splice(rollInt(run, 'bag', f.deck.length + 1), 0, copy.id);
      ev.push({ t: 'bagged', slot: target });
      break;
    }
    case 'glazepot': {
      const piece = pieceOf(run, f.tray[target]);
      piece.glaze = pickWeighted(run, 'luck', GLAZES.filter((g) => g.id !== piece.glaze)).id;
      ev.push({ t: 'glazed', slot: target, glaze: piece.glaze });
      break;
    }
    default:
  }
  advance(run, ev);
  return ev;
}

// ================================================================ misc

/** Words for the tool's current state. */
export const toolText = (tool, run) => TOOL[tool.id].text(tool, run);
export const supplyText = (id) => SUPPLY[id].text;
export const patternLevel = (run, id) => run.patterns[id];
export function patternValue(run, id) {
  const p = PATTERN[id];
  const n = run.patterns[id] - 1;
  return { clay: p.clay + p.upClay * n, fire: p.fire + p.upFire * n };
}

/** Saved runs from an older version of the rules are not loaded. */
export const isValidSave = (run) => !!run && run.v === SAVE_VERSION && Array.isArray(run.bag) && !!run.firing;
