// The rules of the game. No DOM, no timers: every action changes the run and returns a
// list of events, which the interface plays back as animation. The run is plain JSON, so
// saving is JSON.stringify(run).
//
// Phases: ready -> play -> (hit -> play)* -> cleared -> [victory] -> shop -> ready
//         play -> over

import { hash, roll, rollInt, pick, shuffle, pickWeighted, randomSeed } from './rng.js';
import { SHAPES, SHAPE_IDS } from './shapes.js';
import {
  ALL_COLORS, BASE_POCKETS, BASE_SHELF, BASE_SWAPS, BASE_TRAYS, COLORS, PACK, PACKS, PACK_SIZE, PACK_SIZES, FINAL_BOSS, FINAL_PAIRS,
  EFFECT, EFFECTS, LAST_STAGE, MIN_BAG, BOSS, BOSSES, PATTERN, PATTERNS, PATTERN_PRICE, POWER, POWERS, POWER_COST, ROUND_PAY,
  COMBO_GRACE, BOOSTERS, BOOSTER, CHAOS, SHOP_CARDS, SQUARE_POINTS, STAR_TIMES, TILE, TILES, fmtTimes, patternFor, goalFor, tokenSum,
} from './content.js';
import { MAP, at, colOf, rowOf } from './maps.js';

export { at, colOf, rowOf };
export const SAVE_VERSION = 2;

// ================================================================ setup

export function newRun(opts = {}) {
  const map = MAP[opts.map] || MAP.classic;
  const seed = opts.seed || randomSeed();
  const run = {
    v: SAVE_VERSION,
    seed,
    daily: opts.daily || null,
    map: map.id,
    difficulty: opts.difficulty || 1,     // the number of the token it is played with
    rng: {
      bag: hash(`${seed}:bag`), luck: hash(`${seed}:luck`),
      shop: hash(`${seed}:shop`), fate: hash(`${seed}:fate`),
    },
    phase: 'ready',
    stage: 1,
    round: 0,
    coins: map.coins ?? 5,
    bag: [],
    nextId: 1,
    tiles: [],
    boosters: [],
    powers: {},
    patterns: Object.fromEntries(PATTERNS.map((p) => [p.id, 1])),
    boss: null,
    metBosses: [],
    carry: 0,
    carryCombo: 0,
    smashes: 0,
    level: null,
    shop: null,
    pack: null,
    offer: null,
    payout: null,
    won: false,
    stats: { score: 0, best: 0, bestPattern: null, lines: 0, mostLines: 0, placed: 0, superpops: 0, swapped: 0, sweeps: 0, plays: {}, levels: 0 },
  };

  const colors = map.colors || ALL_COLORS;
  const spread = shuffle(run, 'bag', map.bag.map((_, i) => colors[i % colors.length]));
  map.bag.forEach((shape, i) => addShape(run, { shape, color: spread[i], effect: null }));
  if (map.tile) addTile(run, map.tile);
  run.boosters = pickSome(run, 'luck', BOOSTERS, map.boosters ?? 1);

  chooseBoss(run);
  prepare(run);
  return run;
}

function addShape(run, { shape, color, effect }) {
  const piece = { id: run.nextId++, shape, color, effect: effect || null };
  run.bag.push(piece);
  return piece;
}

function newTile(run, id) {
  const def = TILE[id];
  const tile = { uid: run.nextId++, id, paid: def.cost };
  if (def.n !== undefined) tile.n = def.n;
  return tile;
}

function addTile(run, id) {
  const tile = newTile(run, id);
  run.tiles.push(tile);
  return tile;
}

/** Picks `n` different things from a list of { id, w }, and returns their ids. */
function pickSome(run, stream, list, n) {
  const pool = list.slice();
  const out = [];
  while (out.length < n && pool.length) {
    const x = pickWeighted(run, stream, pool);
    pool.splice(pool.indexOf(x), 1);
    out.push(x.id);
  }
  return out;
}

function chooseBoss(run) {
  const { stage } = run;
  if (stage % LAST_STAGE === 0) {
    run.boss = { id: FINAL_BOSS.id, quirks: [...pick(run, 'fate', FINAL_PAIRS)] };
  } else {
    let pool = BOSSES.filter((p) => p.from <= stage && !run.metBosses.includes(p.id));
    if (!pool.length) {
      run.metBosses = [];
      pool = BOSSES.filter((p) => p.from <= stage);
    }
    const id = pick(run, 'fate', pool).id;
    run.metBosses.push(id);
    run.boss = { id, quirks: [id] };
    // After the last stage every boss is twice the trouble.
    if (stage > LAST_STAGE) run.boss.quirks = [...pick(run, 'fate', FINAL_PAIRS)];
    else if (tokenSum(run.difficulty, 'tricks')) run.boss.quirks.push(secondTrick(run, id));
  }
  if (run.boss.quirks.includes('thief')) {
    const owned = COLORS.map((_, k) => k).filter((k) => run.bag.some((p) => p.color === k));
    run.boss.color = pick(run, 'fate', owned.length ? owned : ALL_COLORS);
  }
}

/** With the Gold Token every boss borrows a trick from another one that goes well with its own. */
function secondTrick(run, id) {
  const friends = FINAL_PAIRS.filter((pair) => pair.includes(id)).map(([a, b]) => (a === id ? b : a));
  return pick(run, 'fate', friends.length ? friends : ['slimeball', 'thief', 'blockhead', 'dizzy']);
}

const TURNING = { quarter: 'makes a quarter turn', half: 'makes a half turn', flip: 'flips over' };

/** What the boss does, in words. One line per trick. */
export function bossLines(run) {
  const map = mapOf(run);
  const { boss } = run;
  return boss.quirks.map((q) => BOSS[q].text
    .replace('{color}', COLORS[boss.color ?? 0]).replace('{stones}', manyStones(map)).replace('{turn}', TURNING[map.turn]));
}

export const bossName = (boss) => (boss.id === FINAL_BOSS.id ? FINAL_BOSS.name : BOSS[boss.id].name);

/** The goal of a level in this stage. */
export function goalOf(run, round) {
  const goal = goalFor(run.stage, round, run.difficulty);
  return round === 2 && run.boss.quirks.includes('giant') ? Math.round(goal * 1.5) : goal;
}

/** Work out the next level without starting it, so the player can see what is coming. */
function prepare(run) {
  const quirks = run.round === 2 ? run.boss.quirks : [];
  const goal = goalOf(run, run.round);
  run.phase = 'ready';
  run.level = {
    goal, quirks, color: run.boss.color ?? null,
    score: 0, hit: false, over: false, superpop: false,
    board: emptyBoard(run),
    deck: [], used: [], tray: [], need: 0, step: 'place', queue: [],
    trayNo: 0, trayMax: 0, swaps: 0,
    combo: 0, grace: 0, clears: 0, trayClears: 0, doubled: false, cat: -1,
  };
}

// ================================================================ looking things up

export const power = (run, id) => run.powers[id] || 0;
export const mapOf = (run) => MAP[run.map] || MAP.classic;
export const emptyBoard = (run) => mapOf(run).on.map(() => null);
const activeTiles = (run) => run.tiles.filter((t) => !t.lent);
export const hasTile = (run, id) => activeTiles(run).some((t) => t.id === id);
export const hasQuirk = (run, id) => run.level.quirks.includes(id);
export const pieceOf = (run, id) => run.bag.find((p) => p.id === id) || null;

// A Shrink Ray's squares are blocks that only last one tray: they leave the bag once played,
// swapped or left over, and none outlive the level.
function toss(run, id) {
  if (pieceOf(run, id)?.temp) run.bag = run.bag.filter((p) => p.id !== id);
  else run.level.used.push(id);
}
function dropTemps(run) {
  if (!run.bag.some((p) => p.temp)) return;
  run.bag = run.bag.filter((p) => !p.temp);
  const f = run.level;
  if (f) f.tray = f.tray.map((id) => (id != null && !pieceOf(run, id) ? null : id));
}

function sumMods(run, key) {
  return activeTiles(run).reduce((sum, t) => sum + (TILE[t.id].mods?.[key] || 0), 0);
}

export const shelfSize = (run) => BASE_SHELF + (mapOf(run).shelf || 0) + power(run, 'shelf');
export const pocketSize = (run) => BASE_POCKETS + power(run, 'belt');
export const graceSize = (run) => COMBO_GRACE + power(run, 'keeper');
export const comboStep = (run) => 1 + sumMods(run, 'comboBoost');

function trayCount(run) {
  let n = BASE_TRAYS + (mapOf(run).trays || 0) + tokenSum(run.difficulty, 'trays') + power(run, 'extratray') + sumMods(run, 'trays');
  if (hasQuirk(run, 'speedy')) n -= 2;
  if (hasQuirk(run, 'double')) n += 3;
  return Math.max(3, n);
}

function swapCount(run) {
  if (hasQuirk(run, 'sticky')) return 0;
  // `curse`: one swap fewer for every Devil's Deal taken.
  return Math.max(0, BASE_SWAPS + (mapOf(run).swaps || 0) + tokenSum(run.difficulty, 'swaps') + 2 * power(run, 'swapper') + sumMods(run, 'swaps') - (run.curse || 0));
}

/** Shapes you must place before the next tray comes. */
function handSize(run) {
  return hasQuirk(run, 'double') ? 2 : mapOf(run).hand || 3;
}

// ================================================================ board helpers

export function fits(run, shape, r, c) {
  const { w, on } = mapOf(run);
  const { board } = run.level;
  if (r < 0 || c < 0 || c + shape.w > w) return false;
  return shape.cells.every(([y, x]) => on[at(r + y, c + x)] && !board[at(r + y, c + x)]);
}

export function fitsAnywhere(run, shape) {
  const { h, w } = mapOf(run);
  for (let r = 0; r + shape.h <= h; r++) {
    for (let c = 0; c + shape.w <= w; c++) if (fits(run, shape, r, c)) return true;
  }
  return false;
}

/** Rows and columns that clear on this board, given tiles and bosses. */
export function fullLines(run, board = run.level.board) {
  const map = mapOf(run);
  const gaps = (line) => line.reduce((n, i) => n + (board[i] ? 0 : 1), 0);
  const full = (lines, spare) => lines.map((_, n) => n).filter((n) => canClear(run, lines, n) && gaps(lines[n]) <= spare);
  return { rows: full(map.rows, hasTile(run, 'magnet') ? 1 : 0), cols: full(map.cols, 0) };
}

/** The Frame never lets the outermost lines clear. */
const canClear = (run, lines, n) => !hasQuirk(run, 'frame') || (n > 0 && n < lines.length - 1);

/** What would clear if this shape went here. Used for the highlight while dragging. */
export function previewLines(run, slot, r, c) {
  const shape = SHAPES[pieceOf(run, run.level.tray[slot]).shape];
  const board = run.level.board.slice();
  for (const [y, x] of shape.cells) board[at(r + y, c + x)] = { c: 0 };
  const { rows, cols } = fullLines(run, board);
  return { rows, cols, pattern: patternFor(rows.length, cols.length) };
}

/** Peekaboo makes you play the tray in order. */
export function canPlay(run, slot) {
  const { tray } = run.level;
  if (run.phase !== 'play' || tray[slot] == null) return false;
  return !hasQuirk(run, 'peekaboo') || tray.findIndex((id) => id != null) === slot;
}

/** True when no shape the player can reach fits anywhere. */
export function isStuck(run) {
  const f = run.level;
  if (run.phase !== 'play' || f.step !== 'place') return false;
  const spin = hasTile(run, 'spinner');
  for (let slot = 0; slot < f.tray.length; slot++) {
    if (!canPlay(run, slot)) continue;
    let shape = SHAPES[pieceOf(run, f.tray[slot]).shape];
    for (let turns = 0; turns < (spin ? 4 : 1); turns++) {
      if (fitsAnywhere(run, shape)) return false;
      shape = SHAPES[shape.turned];
    }
  }
  return true;
}

// ================================================================ a level

export function light(run) {
  const f = run.level;
  const map = mapOf(run);
  const ev = [];
  run.phase = 'play';
  dropTemps(run);

  if (hasQuirk(run, 'snatcher') && run.tiles.length) {
    const prize = run.tiles.reduce((a, b) => (TILE[b.id].cost > TILE[a.id].cost ? b : a));
    prize.lent = true;
    ev.push({ t: 'lent', uid: prize.uid });
  }
  f.trayMax = trayCount(run);
  f.swaps = swapCount(run);
  f.grace = graceSize(run);
  f.deck = shuffle(run, 'bag', run.bag.map((p) => p.id));

  if (hasTile(run, 'coaster') && run.carry > 0) {
    f.score = Math.min(run.carry, Math.round(f.goal * 0.3));
    ev.push({ t: 'carry', score: f.score });
  }
  if (hasTile(run, 'parachute')) f.combo = run.carryCombo;
  run.carry = 0;
  run.carryCombo = 0;

  const stones = (hasQuirk(run, 'blockhead') ? manyStones(map) : 0) + tokenSum(run.difficulty, 'stones');
  if (stones) {
    const cells = shuffle(run, 'fate', map.cells).slice(0, stones);
    for (const i of cells) f.board[i] = { c: -1, g: null, k: 'stone', hp: 2, t: 1 };
    sprout(f, ev, 'stone', cells);
  }
  if (hasTile(run, 'cat')) f.cat = pick(run, 'luck', map.cells);

  deal(run, ev);
  return ev;
}

/** Blockhead's stones: one for every 8 spaces. */
const manyStones = (map) => Math.round(map.cells.length / 8);

function drawShape(f, run) {
  if (!f.deck.length) {
    f.deck = shuffle(run, 'bag', f.used.filter((id) => pieceOf(run, id)));
    f.used = [];
  }
  return f.deck.pop() ?? null;
}

function deal(run, ev) {
  const f = run.level;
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
  const f = run.level;
  if (!canPlay(run, slot)) return null;
  const piece = pieceOf(run, f.tray[slot]);
  const shape = SHAPES[piece.shape];
  if (!fits(run, shape, r, c)) return null;

  const ev = [];
  const cells = shape.cells.map(([y, x]) => at(r + y, c + x));
  for (const i of cells) f.board[i] = { c: piece.color, g: piece.effect, t: f.trayNo };
  f.tray[slot] = null;
  toss(run, piece.id);
  f.need--;
  run.stats.placed++;
  ev.push({ t: 'place', slot, cells, color: piece.color, effect: piece.effect });

  settle(run, ev, { cells, family: shape.family, size: shape.size, placed: true });
  advance(run, ev);
  return ev;
}

/** Swap one shape for a new one from the bag. */
export function swap(run, slot) {
  const f = run.level;
  if (!canPlay(run, slot) || f.swaps <= 0) return null;
  if (!f.deck.length && !f.used.length) return null;
  const old = f.tray[slot];
  const next = drawShape(f, run);
  toss(run, old);
  f.tray[slot] = next;
  f.swaps--;
  run.stats.swapped++;
  const ev = [{ t: 'swap', slot, id: next }];
  for (const me of activeTiles(run)) {
    if (TILE[me.id].swap) {
      TILE[me.id].swap(me, run);
      ev.push({ t: 'tileup', uid: me.uid });
    }
  }
  return ev;
}

/** Fidget Spinner: turn a block a quarter clockwise. */
export function rotate(run, slot) {
  if (!canPlay(run, slot) || !hasTile(run, 'spinner')) return null;
  const piece = pieceOf(run, run.level.tray[slot]);
  if (SHAPES[piece.shape].turned === piece.shape) return null;
  piece.shape = SHAPES[piece.shape].turned;
  return [{ t: 'rotate', slot }];
}

/** Give up on the shapes left in this tray. Only allowed when none of them fit. */
export function scrapTray(run) {
  if (!isStuck(run)) return null;
  const f = run.level;
  const ev = [{ t: 'scrap' }];
  f.need = 0;
  advance(run, ev);
  return ev;
}

// Runs the turn forward until the player has something to do.
function advance(run, ev) {
  const f = run.level;
  while (run.phase === 'play') {
    if (checkGoal(run, ev)) return;
    if (f.step === 'place') {
      if (f.need > 0 && f.tray.some((id) => id != null)) return;
      for (const id of f.tray) if (id != null) toss(run, id);
      f.tray = [];
      f.step = 'helpers';
      f.queue = activeTiles(run).filter((t) => TILE[t.id].endTray).map((t) => t.uid);
    } else if (f.step === 'helpers') {
      const uid = f.queue.shift();
      const me = run.tiles.find((t) => t.uid === uid);
      if (me) TILE[me.id].endTray(helperApi(run, ev), me);
      if (!f.queue.length) f.step = 'quirks';
    } else if (f.step === 'quirks') {
      f.step = 'deal';
      bossTurn(run, ev);
    } else if (f.trayNo < f.trayMax) {
      deal(run, ev);
      return;
    } else {
      const pinata = activeTiles(run).find((t) => t.id === 'pinata');
      if (pinata && !f.hit) {
        f.trayMax += 3;
        loseTile(run, ev, pinata, 'burst open');
        ev.push({ t: 'pinata' });
      } else if (f.hit) {
        finish(run, ev);
      } else {
        run.phase = 'over';
        run.stats.score = Math.max(run.stats.score, f.score);
        returnTiles(run);
        dropTemps(run);
        ev.push({ t: 'over' });
      }
    }
  }
}

function checkGoal(run, ev) {
  const f = run.level;
  if (f.score >= f.goal * 2) {
    f.hit = true;
    f.superpop = true;
    ev.push({ t: 'superpop' });
    finish(run, ev);
    return true;
  }
  if (f.hit || f.score < f.goal) return false;
  f.hit = true;
  const shapesLeft = f.step === 'place' && f.need > 0 && f.tray.some((id) => id != null);
  ev.push({ t: 'hit', spare: f.trayMax - f.trayNo });
  if (f.trayNo >= f.trayMax && !shapesLeft) finish(run, ev);
  else run.phase = 'hit';
  return true;
}

/** The goal is met: stop here and get paid. */
export function cashIn(run) {
  if (run.phase !== 'hit' && !(run.phase === 'play' && run.level.hit)) return null;
  const ev = [];
  finish(run, ev);
  return ev;
}

/** The goal is met: keep going for twice the score. */
export function keepGoing(run) {
  if (run.phase !== 'hit') return null;
  run.phase = 'play';
  run.level.over = true;
  const ev = [{ t: 'keepGoing' }];
  advance(run, ev);
  return ev;
}

function bossTurn(run, ev) {
  const f = run.level;
  if (hasQuirk(run, 'leaky') && f.score > 0) {
    const floor = f.hit ? f.goal : 0;
    const score = Math.max(floor, Math.floor(f.score * 0.92));
    if (score < f.score) ev.push({ t: 'cool', lost: f.score - score, score });
    f.score = score;
  }
  if (hasQuirk(run, 'dizzy')) {
    const { cells, spin } = mapOf(run);
    const turned = emptyBoard(run);
    for (const i of cells) turned[spin[i]] = f.board[i];
    f.board = turned;
    if (f.cat >= 0) f.cat = spin[f.cat];
    ev.push({ t: 'turn', cat: f.cat });
    settle(run, ev, { cells: [] }); // with a Super Magnet, a turned column can be a finished row
  }
  if (hasQuirk(run, 'slimeball')) {
    const gaps = shuffle(run, 'fate', emptyCells(run)).slice(0, 2);
    for (const i of gaps) f.board[i] = { c: -1, g: null, k: 'slime', t: f.trayNo };
    if (gaps.length) {
      sprout(f, ev, 'slime', gaps);
      settle(run, ev, { cells: gaps }); // slime can finish a line
    }
  }
}

/** Tells the interface that squares appeared on their own. `uid` is the tile that did it. */
function sprout(f, ev, kind, cells, uid) {
  ev.push({ t: 'sprout', kind, cells, colors: cells.map((i) => f.board[i].c), uid });
}

const emptyCells = (run) => mapOf(run).cells.filter((i) => !run.level.board[i]);

// ================================================================ scoring

/** Clears and scores any full lines. `src` is what caused it. */
function settle(run, ev, src) {
  const { rows, cols } = fullLines(run);
  if (rows.length + cols.length) score(run, ev, src, rows, cols);
  else if (src.placed) miss(run, ev);
}

function miss(run, ev) {
  const f = run.level;
  for (const me of activeTiles(run)) {
    if (TILE[me.id].miss) {
      TILE[me.id].miss(me, run);
      ev.push({ t: 'tileup', uid: me.uid });
    }
  }
  if (f.combo === 0) return;
  f.grace--;
  if (f.grace > 0) {
    ev.push({ t: 'grace', grace: f.grace });
    return;
  }
  f.combo = hasTile(run, 'parachute') ? Math.floor(f.combo / 2) : 0;
  f.grace = graceSize(run);
  ev.push({ t: 'combo', combo: f.combo, grace: f.grace, lost: true });
}

function score(run, ev, src, rows, cols) {
  const f = run.level;
  const map = mapOf(run);
  const pattern = patternFor(rows.length, cols.length);
  const level = hasQuirk(run, 'judge') ? 1 : run.patterns[pattern.id];
  const grey = hasQuirk(run, 'pooper');
  const stolen = hasQuirk(run, 'thief') ? f.color : null;

  let points = pattern.points + pattern.upPoints * (level - 1);
  let boost = pattern.boost + pattern.upBoost * (level - 1);

  // ---- which squares go, in ripple order from the shape that did it
  const inLine = new Set([...rows.flatMap((r) => map.rows[r]), ...cols.flatMap((c) => map.cols[c])]);
  const middle = src.cells.reduce((s, i) => [s[0] + rowOf(i) / src.cells.length, s[1] + colOf(i) / src.cells.length], [0, 0]);
  const reach = (i) => Math.hypot(rowOf(i) - middle[0], colOf(i) - middle[1]);
  const fresh = new Set(src.cells);

  const squares = [...inLine].filter((i) => f.board[i]).sort((a, b) => reach(a) - reach(b) || a - b).map((i) => {
    const cell = f.board[i];
    const dead = !!cell.k || (stolen !== null && cell.c === stolen && !(cell.g === 'rainbow' && !grey));
    return {
      i, r: rowOf(i), c: colOf(i), dead,
      color: dead || grey ? -1 : cell.c,
      effect: dead || grey ? null : cell.g,
      age: Math.max(0, f.trayNo - cell.t),
      fresh: fresh.has(i),
    };
  });

  // ---- what stays behind
  const kept = squares.filter((t) => t.effect === 'jelly' || f.board[t.i].hp > 1).map((t) => t.i);
  const removed = squares.map((t) => t.i).filter((i) => !kept.includes(i));
  const remaining = f.board.filter(Boolean).length - removed.length;

  // ---- combo
  f.combo++;
  f.grace = graceSize(run);
  f.clears++;
  f.trayClears++;
  const comboBoost = (f.combo - 1) * comboStep(run);
  boost += comboBoost;
  ev.push({ t: 'lines', rows, cols, pattern: pattern.id, level, points, boost, combo: f.combo, comboBoost, grace: f.grace });

  // ---- each square
  const tiles = activeTiles(run);
  const c = {
    run, f, map, rows, cols, squares, remaining,
    lines: rows.length + cols.length,
    pattern: pattern.id,
    family: src.family || null,
    size: src.placed ? src.size : 0,
    firstOfTray: f.trayClears === 1,
    me: null,
    is: (t, color) => t.color === color || t.effect === 'rainbow',
    count: (color) => squares.filter((t) => t.color === color || t.effect === 'rainbow').length,
    chance: (p) => roll(run, 'luck') < p,
    wakeCat() {
      f.cat = -1;
      return true;
    },
    points(n) { points += n; say('points', `+${n}`); },
    boost(n) { boost += n; say('boost', `+${n}`); },
    times(x) { boost *= x; say('times', `×${fmtTimes(x)}`); },
    coin(n) { run.coins += n; say('coin', `${n > 0 ? '+' : '−'}${Math.abs(n)}`); },
  };
  const say = (kind, text) => ev.push({ t: 'tile', uid: c.me?.uid, kind, text, points, boost, coins: run.coins });

  const perSquare = tiles.filter((t) => TILE[t.id].square);
  const twice = tiles.find((t) => t.id === 'camera');
  for (const t of squares) {
    const passes = twice && t.fresh && !t.dead ? 2 : 1;
    for (let pass = 0; pass < passes; pass++) {
      let dPoints = 0;
      let dBoost = 0;
      let times = 1;
      let coin = 0;
      const by = pass ? [twice.uid] : [];
      if (!t.dead) {
        dPoints = SQUARE_POINTS + 4 * power(run, 'heavy');
        if (t.effect === 'gem') dPoints += 15;
        if (t.effect === 'rainbow') dPoints += 5;
        if (t.effect === 'zap') dBoost += 2;
        if (t.effect === 'glitter') times *= 1.2;
        if (map.stars.has(t.i)) times *= STAR_TIMES;
        if (t.effect === 'lucky' && c.chance(1 / 3)) coin += 1;
        for (const me of perSquare) {
          const got = TILE[me.id].square(t, c, me);
          if (!got) continue;
          dPoints += got.points || 0;
          dBoost += got.boost || 0;
          times *= got.times || 1;
          coin += got.coin || 0;
          by.push(me.uid);
        }
      }
      points += dPoints;
      boost = (boost + dBoost) * times;
      run.coins += coin;
      ev.push({ t: 'square', i: t.i, dPoints, dBoost, times, coin, by, points, boost, coins: run.coins });
    }
  }

  // ---- each tile, left to right
  const draft = power(run, 'turbo');
  if (draft) c.boost(4 * draft);
  for (const me of tiles) {
    if (!TILE[me.id].score) continue;
    c.me = me;
    TILE[me.id].score(c, me);
  }
  c.me = null;

  if (remaining === 0) {
    boost *= 2;
    run.stats.sweeps = (run.stats.sweeps || 0) + 1;
    ev.push({ t: 'bonus', name: 'All clear', text: '×2', points, boost });
  }
  if (f.doubled) {
    f.doubled = false;
    boost *= 2;
    ev.push({ t: 'bonus', name: 'Double Up', text: '×2', points, boost });
  }

  // ---- score
  let gain = Math.round(points * boost);
  if (hasQuirk(run, 'bigshot') && pattern.id === 'single') gain = Math.round(gain / 2);
  f.score += gain;

  for (const i of removed) f.board[i] = null;
  for (const i of kept) {
    if (f.board[i].hp) f.board[i].hp--;
    else f.board[i].g = null;
  }
  if (f.cat < 0 && hasTile(run, 'cat')) f.cat = pick(run, 'luck', map.cells);

  const s = run.stats;
  s.lines += c.lines;
  s.mostLines = Math.max(s.mostLines, c.lines);
  s.plays[pattern.id] = (s.plays[pattern.id] || 0) + 1;
  s.score = Math.max(s.score, f.score);
  if (gain > s.best) {
    s.best = gain;
    s.bestPattern = pattern.id;
  }
  ev.push({ t: 'score', gain, score: f.score, points, boost, pattern: pattern.id, lines: c.lines, removed, kept, cat: f.cat, clean: remaining === 0, coins: run.coins });
}

// ================================================================ tiles that act by themselves

function loseTile(run, ev, me, why) {
  run.tiles = run.tiles.filter((t) => t.uid !== me.uid);
  ev.push({ t: 'gone', uid: me.uid, id: me.id, why });
}

function helperApi(run, ev) {
  const f = run.level;
  const map = mapOf(run);
  return {
    chance: (p) => roll(run, 'luck') < p,
    lose: (me, why) => loseTile(run, ev, me, why),

    /** Beanstalk: one square appears in the gap with the most squares and walls around it. */
    grow(me, color) {
      const gaps = emptyCells(run);
      if (!gaps.length || gaps.length === map.cells.length) return;
      const snug = (i) => 4 - map.beside[i].filter((n) => !f.board[n]).length;
      const most = Math.max(...gaps.map(snug));
      const i = pick(run, 'luck', gaps.filter((g) => snug(g) === most));
      f.board[i] = { c: color, g: null, t: f.trayNo };
      sprout(f, ev, 'square', [i], me.uid);
      settle(run, ev, { cells: [i] });
    },

    /** Toy Robot: fill up to two gaps in the fullest unfinished line. */
    fillGap(me) {
      let best = null;
      for (const lines of [map.rows, map.cols]) {
        lines.forEach((line, n) => {
          const gaps = line.filter((i) => !f.board[i]);
          if (canClear(run, lines, n) && gaps.length && gaps.length < line.length && (!best || gaps.length < best.length)) best = gaps;
        });
      }
      if (!best) return;
      // Prefer gaps whose crossing line is also nearly full.
      const crowd = (i) => [...map.rows[rowOf(i)], ...map.cols[colOf(i)]].filter((k) => f.board[k]).length;
      const cells = best.sort((a, b) => crowd(b) - crowd(a) || a - b).slice(0, 2);
      for (const i of cells) f.board[i] = { c: rollInt(run, 'luck', COLORS.length), g: null, t: f.trayNo };
      sprout(f, ev, 'square', cells, me.uid);
      settle(run, ev, { cells });
    },

    /** Comic Book: the pattern you lean on gets better. */
    levelFavourite(me) {
      const [id] = Object.entries(run.stats.plays).sort((a, b) => b[1] - a[1])[0] || ['single'];
      run.patterns[id]++;
      ev.push({ t: 'levelup', pattern: id, level: run.patterns[id], uid: me.uid });
    },
  };
}

// ================================================================ the end of a level

const returnTiles = (run) => run.tiles.forEach((t) => delete t.lent);

function finish(run, ev) {
  const f = run.level;
  run.phase = 'cleared';
  run.stats.levels++;
  returnTiles(run);
  dropTemps(run);

  const api = helperApi(run, ev);
  for (const me of [...run.tiles]) TILE[me.id].endLevel?.(run, me, api);
  if (run.round === 2) for (const me of [...run.tiles]) TILE[me.id].endStage?.(run, me, api);

  if (hasTile(run, 'coaster')) run.carry = Math.max(0, f.score - f.goal);
  if (hasTile(run, 'parachute')) run.carryCombo = f.combo;

  const spare = Math.max(0, f.trayMax - f.trayNo);
  const lines = [{ label: run.round === 2 ? 'Boss reward' : 'Level reward', n: ROUND_PAY[run.round] }];
  if (spare) lines.push({ label: `${spare} unused ${spare === 1 ? 'tray' : 'trays'}`, n: spare });
  if (f.superpop) {
    run.stats.superpops++;
    const prize = run.boosters.length < pocketSize(run) ? pickWeighted(run, 'luck', BOOSTERS).id : null;
    if (prize) run.boosters.push(prize);
    lines.push({ label: 'Superpop', n: prize ? 0 : 3, booster: prize });
  }
  if (power(run, 'payday')) lines.push({ label: POWER.payday.name, n: 2 * power(run, 'payday') });
  for (const me of run.tiles) {
    const n = TILE[me.id].pay?.(run, me) || 0;
    if (n) lines.push({ label: TILE[me.id].name, n, uid: me.uid });
  }
  run.payout = { lines, total: lines.reduce((s, l) => s + l.n, 0), score: f.score, goal: f.goal, superpop: f.superpop };
  ev.push({ t: 'cleared', superpop: f.superpop });
}

/** Take the payout and move on. */
export function collect(run) {
  if (run.phase !== 'cleared') return null;
  run.coins += run.payout.total;
  run.payout = null;
  if (run.round === 2 && run.stage === LAST_STAGE && !run.won) {
    run.won = true;
    run.phase = 'victory';
  } else openShop(run);
  return run.phase;
}

/** After the last boss: carry on into endless stages. */
export function goEndless(run) {
  if (run.phase !== 'victory') return null;
  openShop(run);
  return run.phase;
}

// ================================================================ the shop
//
// Two cards, which can be swapped for new ones: mostly tiles, sometimes an effect, now and then a
// pattern or a booster. One superpower, the same for a whole stage until it is bought. Two packs
// of blocks, effects, patterns, boosters, tiles or chaos boosters, in three sizes: a normal pack
// shows 3 things and you pick 1, a Chunk shows 5 and you pick 1, a Cluster shows 5 and you pick 2.

export function priceOf(run, base) {
  const markup = (mapOf(run).markup || 0) + tokenSum(run.difficulty, 'markup') - power(run, 'coupons');
  return Math.max(1, base + markup);
}

export const rerollPrice = (run) => priceOf(run, 2) + run.shop.rerolls;
export const powerPrice = (run) => priceOf(run, POWER_COST);
export const smashPrice = (run) => priceOf(run, 2) + Math.min(5, run.smashes);
export const sellPrice = (tile) => Math.max(1, Math.floor((tile.paid ?? TILE[tile.id].cost) / 2));

function openShop(run) {
  run.phase = 'shop';
  run.shop = { rerolls: 0, offers: [], packs: [] };
  if (!run.offer || run.round === 2) offerPower(run);
  stockCards(run);
  const kinds = PACKS.slice();
  for (let i = 0; i < 2; i++) {
    // The first shop of a run always has a plain Booster Pack, so the booster slots get used early on.
    const first = i === 0 && run.stage === 1 && run.round === 0;
    const def = first ? PACK.boosters : pickWeighted(run, 'shop', kinds);
    kinds.splice(kinds.indexOf(def), 1);
    const size = first ? PACK_SIZE.normal : pickWeighted(run, 'shop', PACK_SIZES);
    run.shop.packs.push({ id: def.id, size: size.id, price: priceOf(run, def.cost + size.extra) });
  }
}

/** How many more of what this pack gives fit: tiles on the shelf, boosters in their slots. */
function roomFor(run, kind) {
  if (kind === 'tiles') return shelfSize(run) - run.tiles.length;
  if (kind === 'boosters' || kind === 'chaos') return pocketSize(run) - run.boosters.length;
  return Infinity;
}

function offerPower(run) {
  const pool = POWERS.filter((p) => power(run, p.id) < p.max);
  run.offer = pool.length ? { id: pickWeighted(run, 'shop', pool).id } : null;
}

function randomTile(run, taken) {
  const rare = Math.min(14, 5 + run.stage);
  const weights = [64, 30, rare];
  const pool = TILES.filter((t) => !taken.includes(t.id));
  if (!pool.length) return null;
  const tier = pickWeighted(run, 'shop', weights.map((w, tierNo) => ({ w: pool.some((t) => t.tier === tierNo) ? w : 0, tierNo }))).tierNo;
  return pick(run, 'shop', pool.filter((t) => t.tier === tier));
}

function stockCards(run) {
  run.shop.offers = [];
  for (let i = 0; i < 2 + power(run, 'window'); i++) addOffer(run);
}

/** What a card in the shop is. Saves from before 2.5 only had tiles there. */
export const cardKind = (offer) => offer.kind || 'tile';

/** One more card for the top shelf. Never two the same, and never a tile you already have. */
function addOffer(run) {
  const { offers } = run.shop;
  const shown = (kind) => offers.filter((o) => cardKind(o) === kind).map((o) => o.id);
  const fresh = (list, kind) => list.filter((x) => !shown(kind).includes(x.id));
  for (let tries = 0; tries < 8; tries++) {
    const kind = pickWeighted(run, 'shop', SHOP_CARDS).id;
    if (kind === 'tile') {
      const def = randomTile(run, [...run.tiles.map((t) => t.id), ...shown('tile')]);
      if (def) { offers.push({ kind, id: def.id, price: priceOf(run, def.cost) }); return; }
      continue;
    }
    const pool = fresh({ effect: EFFECTS, pattern: PATTERNS, booster: BOOSTERS }[kind], kind);
    if (!pool.length) continue;
    const def = pickWeighted(run, 'shop', pool);
    offers.push({ kind, id: def.id, price: priceOf(run, kind === 'pattern' ? PATTERN_PRICE : def.cost) });
    return;
  }
}

/** Swap the cards for new ones. */
export function reroll(run) {
  if (run.phase !== 'shop' || run.pack) return 'no';
  const cost = rerollPrice(run);
  if (run.coins < cost) return 'poor';
  run.coins -= cost;
  run.shop.rerolls++;
  stockCards(run);
  return 'ok';
}

/**
 * Buy a card from the top shelf. A tile goes on the shelf, a booster in a slot, and a pattern
 * levels up at once. An effect still needs a block: it opens a small pack of six blocks to pick from.
 */
export function buyCard(run, i) {
  const offer = run.shop?.offers[i];
  if (run.phase !== 'shop' || !offer || offer.sold || run.pack) return 'no';
  if (run.coins < offer.price) return 'poor';
  const kind = cardKind(offer);
  if (kind === 'tile' && roomFor(run, 'tiles') <= 0) return 'full';
  if (kind === 'booster' && roomFor(run, 'boosters') <= 0) return 'full';
  run.coins -= offer.price;
  offer.sold = true;
  if (kind === 'tile') addTile(run, offer.id).paid = offer.price;
  else if (kind === 'booster') run.boosters.push(offer.id);
  else if (kind === 'pattern') run.patterns[offer.id]++;
  else run.pack = { kind: 'effects', size: 'card', options: blocksFor(run), effect: offer.id, left: 1, took: 0 };
  return 'ok';
}

/** Six blocks from the bag to give an effect to, plain ones first. */
function blocksFor(run) {
  const plain = run.bag.filter((p) => !p.effect && !p.temp);
  return shuffle(run, 'shop', plain.length >= 6 ? plain : run.bag.filter((p) => !p.temp)).slice(0, 6).map((p) => p.id);
}

export function buyPower(run) {
  const { offer } = run;
  if (run.phase !== 'shop' || !offer || offer.sold) return 'no';
  const cost = powerPrice(run);
  if (run.coins < cost) return 'poor';
  run.coins -= cost;
  offer.sold = true;
  run.powers[offer.id] = power(run, offer.id) + 1;
  if (offer.id === 'allup') for (const p of PATTERNS) run.patterns[p.id]++;
  if (offer.id === 'belt') run.boosters.push(pickWeighted(run, 'shop', BOOSTERS).id);
  if (offer.id === 'window') addOffer(run);
  return 'ok';
}

// Selling is only for the shop, so nobody sells a Lunchbox right after it gave a tray.
export function sellTile(run, uid) {
  const tile = run.tiles.find((t) => t.uid === uid);
  if (run.phase !== 'shop' || !tile) return 0;
  const price = sellPrice(tile);
  run.tiles = run.tiles.filter((t) => t !== tile);
  run.coins += price;
  return price;
}

/** A booster sells for 1 coin, to make room for another. */
export function sellBooster(run, i) {
  if (run.phase !== 'shop' || run.boosters[i] === undefined) return 0;
  run.boosters.splice(i, 1);
  run.coins++;
  return 1;
}

export function moveTile(run, uid, dir) {
  const from = run.tiles.findIndex((t) => t.uid === uid);
  const to = from + dir;
  if (from < 0 || to < 0 || to >= run.tiles.length) return false;
  [run.tiles[from], run.tiles[to]] = [run.tiles[to], run.tiles[from]];
  return true;
}

/** Break a block out of the bag for good. */
export function smash(run, id) {
  const cost = smashPrice(run);
  if (run.phase !== 'shop' || !pieceOf(run, id)) return 'no';
  if (run.bag.length <= MIN_BAG) return 'small';
  if (run.coins < cost) return 'poor';
  run.coins -= cost;
  run.smashes++;
  run.bag = run.bag.filter((p) => p.id !== id);
  return 'ok';
}

// ---------------------------------------------------------------- packs

/** The size of a pack, from its shop entry or from an open pack. Saves from before 2.5 had no sizes. */
export const sizeOf = (pack) => PACK_SIZE[pack.size] || PACK_SIZE.normal;

/**
 * Open a pack. `run.pack` holds what is in it until the picks are used up or skipped: `left` is
 * how many picks remain, never more than there is room for.
 */
export function openPack(run, i) {
  const pack = run.shop?.packs[i];
  if (run.phase !== 'shop' || !pack || pack.sold || run.pack) return 'no';
  if (run.coins < pack.price) return 'poor';
  const room = roomFor(run, pack.id);
  if (room <= 0) return 'full';
  const size = sizeOf(pack);
  run.coins -= pack.price;
  pack.sold = true;
  run.pack = { kind: pack.id, size: size.id, options: packOptions(run, pack.id, size.show), left: Math.min(size.take, room), took: 0 };
  return 'ok';
}

function packOptions(run, kind, n) {
  if (kind === 'blocks') {
    return shuffle(run, 'shop', SHAPE_IDS).slice(0, n).map((shape) => ({
      shape,
      color: pick(run, 'shop', mapOf(run).colors || ALL_COLORS),
      effect: roll(run, 'shop') < 0.3 ? pickWeighted(run, 'shop', EFFECTS).id : null,
    }));
  }
  if (kind === 'tiles') {
    const out = [];
    for (let k = 0; k < n; k++) {
      const def = randomTile(run, [...run.tiles.map((t) => t.id), ...out]);
      if (def) out.push(def.id);
    }
    return out;
  }
  return pickSome(run, 'shop', { effects: EFFECTS, patterns: PATTERNS, boosters: BOOSTERS, chaos: CHAOS }[kind], n);
}

/**
 * Choose from an open pack. An effect needs a second step: which block gets it. Returns what was
 * taken, and `done` once the pack is used up.
 */
export function pickPack(run, i) {
  const { pack } = run;
  const choice = pack?.options[i];
  if (choice === undefined) return null;
  if (pack.kind === 'effects' && !pack.effect) {
    pack.effect = choice;
    pack.rest = pack.options.filter((_, k) => k !== i); // what is left to pick from, for a Cluster
    pack.options = blocksFor(run);
    return { step: 2 };
  }
  if (roomFor(run, pack.kind) <= 0) return null;
  let out;
  if (pack.kind === 'blocks') out = { piece: addShape(run, choice) };
  else if (pack.kind === 'patterns') {
    run.patterns[choice]++;
    out = { pattern: choice };
  } else if (pack.kind === 'boosters' || pack.kind === 'chaos') {
    run.boosters.push(choice);
    out = { booster: choice };
  } else if (pack.kind === 'tiles') out = { tile: addTile(run, choice) };
  else {
    const piece = pieceOf(run, choice);
    piece.effect = pack.effect;
    out = { piece, effect: pack.effect };
  }
  pack.left = (pack.left ?? 1) - 1;
  pack.took = (pack.took || 0) + 1;
  if (pack.kind === 'effects') {
    pack.options = pack.rest || [];
    delete pack.effect;
    delete pack.rest;
  } else pack.options = pack.options.filter((_, k) => k !== i);
  if (pack.left <= 0 || !pack.options.length || roomFor(run, pack.kind) <= 0) run.pack = null;
  out.done = !run.pack;
  return out;
}

/** Close the pack, leaving whatever is left in it. A bought effect card has to go to a block. */
export function skipPack(run) {
  if (run.pack?.size === 'card') return false;
  run.pack = null;
  return true;
}

/** Leave the shop for the next level. */
export function leaveShop(run) {
  if (run.phase !== 'shop' || run.pack) return false;
  run.shop = null;
  run.round++;
  if (run.round > 2) {
    run.round = 0;
    run.stage++;
    chooseBoss(run);
  }
  prepare(run);
  return true;
}

// ================================================================ boosters

/** Can this booster be used on this target right now? */
export function canUse(run, i, target) {
  const def = BOOSTER[run.boosters[i]];
  const f = run.level;
  const map = mapOf(run);
  if (!def || run.phase !== 'play' || f.step !== 'place') return false;
  if (def.target === 'none') {
    switch (def.id) {
      case 'doubleup': return !f.doubled;
      case 'coinflip': return f.score > 0;
      case 'gravity': return falls(run).length > 0;
      case 'jackpot': return f.trayNo < f.trayMax;
      case 'shrink': return f.tray.some((id) => id != null && pieceOf(run, id).shape !== 'dot');
      case 'sacrifice': return activeTiles(run).length > 0 && rares(run).length > 0;
      case 'overtime': return !f.hit;
      case 'midas': return f.board.some(plain);
      default: return true;
    }
  }
  if (target === undefined) {
    if (def.target === 'filled') return f.board.some((cell) => cell && cell.c >= 0);
    if (def.target === 'empty' || def.target === 'row') return emptyCells(run).length > 0;
    if (def.target === 'cell') return f.board.some(Boolean);
    return f.tray.some((id, slot) => id != null && canPlay(run, slot));
  }
  if (def.target === 'shape') return canPlay(run, target);
  if (!map.on[target]) return false;
  if (def.target === 'empty') return !f.board[target];
  if (def.target === 'filled') return !!f.board[target] && f.board[target].c >= 0;
  if (def.target === 'row') return map.rows[rowOf(target)].some((cell) => !f.board[cell]);
  if (def.id === 'dynamite') return reachOf(run, i, target).some((k) => f.board[k]);
  return true;
}

/**
 * The spaces a booster reaches from this one: a Hammer's 3×3 area (a Black Hole's is 5×5),
 * a whole row, Dynamite's row and column, or just the one.
 */
export function reachOf(run, i, target) {
  const { h, w, on, rows, cols } = mapOf(run);
  const def = BOOSTER[run.boosters[i]];
  if (def.target === 'row') return rows[rowOf(target)];
  if (def.id === 'dynamite') return [...new Set([...rows[rowOf(target)], ...cols[colOf(target)]])];
  if (def.target !== 'cell') return [target];
  const size = def.area || 3;
  const half = Math.floor(size / 2);
  const [r0, c0] = [[rowOf(target), h], [colOf(target), w]].map(([n, most]) => Math.max(0, Math.min(most - size, n - half)));
  const span = Array.from({ length: size }, (_, k) => k);
  return span.flatMap((y) => span.map((x) => at(r0 + y, c0 + x))).filter((k) => on[k]);
}

/** A colored square with no effect, which a Midas Touch can turn to Gem. */
const plain = (cell) => !!cell && cell.c >= 0 && !cell.g && !cell.k;

/** The Rare tiles a Sacrifice can bring: the ones not on the shelf yet. */
const rares = (run) => TILES.filter((t) => t.tier === 2 && !run.tiles.some((own) => own.id === t.id));

/** Where every square goes when Gravity pulls them all down: a list of [from, to]. */
function falls(run) {
  const { board } = run.level;
  const moves = [];
  for (const col of mapOf(run).cols) {
    const full = col.filter((i) => board[i]);
    const land = col.slice(col.length - full.length);
    full.forEach((from, k) => { if (land[k] !== from) moves.push([from, land[k]]); });
  }
  return moves;
}

/** Rounds a goal the way goalFor does: two figures that matter. */
function roundGoal(raw) {
  const step = Math.pow(10, Math.max(1, Math.floor(Math.log10(raw)) - 1));
  return Math.round(raw / step) * step;
}

export function useBooster(run, i, target) {
  const def = BOOSTER[run.boosters[i]];
  if (!canUse(run, i, target) || (def.target !== 'none' && target === undefined)) return null;
  const f = run.level;
  const area = target === undefined || def.target === 'shape' ? [] : reachOf(run, i, target);
  const ev = [{ t: 'booster', id: def.id }];
  run.boosters.splice(i, 1);

  switch (def.id) {
    case 'hammer': {
      const cells = area.filter((cell) => f.board[cell]);
      for (const cell of cells) f.board[cell] = null;
      ev.push({ t: 'smash', cells, at: target });
      break;
    }
    case 'fresh': {
      const old = f.tray.filter((id) => id != null);
      f.tray = f.tray.map((id) => (id == null ? null : drawShape(f, run)));
      for (const id of old) toss(run, id);
      ev.push({ t: 'deal', tray: [...f.tray], no: f.trayNo, max: f.trayMax, again: true });
      break;
    }
    case 'doubleup':
      f.doubled = true;
      break;
    case 'patch': {
      const gaps = area.filter((cell) => !f.board[cell])
        .sort((a, b) => Math.abs(a - target) - Math.abs(b - target)).slice(0, 3);
      for (const cell of gaps) f.board[cell] = { c: rollInt(run, 'luck', COLORS.length), g: null, t: f.trayNo };
      sprout(f, ev, 'square', gaps);
      settle(run, ev, { cells: gaps });
      break;
    }
    case 'spare':
      f.trayMax++;
      ev.push({ t: 'trays', no: f.trayNo, max: f.trayMax });
      break;
    case 'filler':
      f.board[target] = { c: rollInt(run, 'luck', COLORS.length), g: null, t: f.trayNo };
      sprout(f, ev, 'square', [target]);
      settle(run, ev, { cells: [target] });
      break;
    case 'paint': {
      const { c } = f.board[target];
      const cells = [];
      f.board.forEach((cell, k) => {
        if (cell && cell.c >= 0 && cell.c !== c) { cell.c = c; cells.push(k); }
      });
      ev.push({ t: 'paint', cells, color: c });
      break;
    }
    case 'copycat': {
      const { shape, color, effect } = pieceOf(run, f.tray[target]);
      const copy = addShape(run, { shape, color, effect });
      f.deck.splice(rollInt(run, 'bag', f.deck.length + 1), 0, copy.id);
      ev.push({ t: 'bagged', slot: target });
      break;
    }
    case 'wand': {
      const piece = pieceOf(run, f.tray[target]);
      piece.effect = pickWeighted(run, 'luck', EFFECTS.filter((g) => g.id !== piece.effect)).id;
      ev.push({ t: 'enchanted', slot: target, effect: piece.effect });
      break;
    }

    // ---- chaos
    case 'coinflip': {
      const heads = roll(run, 'luck') < 0.5;
      const before = f.score;
      f.score = heads ? f.score * 2 : Math.floor(f.score / 2);
      run.stats.score = Math.max(run.stats.score, f.score);
      ev.push({ t: 'flip', heads, before, score: f.score });
      break;
    }
    case 'blackhole': {
      const cells = area.filter((cell) => f.board[cell]);
      for (const cell of cells) f.board[cell] = null;
      ev.push({ t: 'smash', cells, at: target, area: def.area, word: 'Black Hole!' });
      f.board[target] = { c: -1, g: null, k: 'stone', hp: 2, t: f.trayNo };
      sprout(f, ev, 'stone', [target]);
      break;
    }
    case 'gravity': {
      const moves = falls(run);
      const was = f.board.slice();
      for (const [from] of moves) f.board[from] = null;
      for (const [from, to] of moves) f.board[to] = was[from];
      ev.push({ t: 'gravity', moves });
      settle(run, ev, { cells: moves.map(([, to]) => to) });
      break;
    }
    case 'jackpot':
      run.coins += 12;
      f.trayMax--;
      ev.push({ t: 'jackpot', gain: 12, coins: run.coins }, { t: 'trays', no: f.trayNo, max: f.trayMax, n: -1 });
      break;
    case 'devil':
      for (const p of PATTERNS) run.patterns[p.id]++;
      run.curse = (run.curse || 0) + 1;
      f.swaps = Math.max(0, f.swaps - 1);
      ev.push({ t: 'devil', swaps: f.swaps, curse: run.curse });
      break;
    case 'shrink': {
      const slots = [];
      f.tray = f.tray.map((id, slot) => {
        const piece = id == null ? null : pieceOf(run, id);
        if (!piece || piece.shape === 'dot') return id;
        const dot = addShape(run, { shape: 'dot', color: piece.color, effect: piece.effect });
        dot.temp = true;
        toss(run, id);
        slots.push(slot);
        return dot.id;
      });
      ev.push({ t: 'shrunk', slots, tray: [...f.tray] });
      break;
    }
    case 'sacrifice': {
      const victim = pick(run, 'luck', activeTiles(run));
      const tile = newTile(run, pick(run, 'luck', rares(run)).id);
      run.tiles.splice(run.tiles.indexOf(victim), 1, tile);
      ev.push({ t: 'sacrifice', gone: victim.id, uid: victim.uid, id: tile.id, fresh: tile.uid });
      break;
    }
    case 'overtime':
      f.trayMax += 3;
      f.goal = roundGoal(f.goal * 1.25);
      ev.push({ t: 'overtime', goal: f.goal }, { t: 'trays', no: f.trayNo, max: f.trayMax, n: 3 });
      break;
    case 'midas': {
      const cells = [];
      f.board.forEach((cell, k) => { if (plain(cell)) { cell.g = 'gem'; cells.push(k); } });
      f.swaps = 0;
      ev.push({ t: 'midas', cells, swaps: f.swaps });
      break;
    }
    case 'dynamite': {
      const had = f.combo;
      f.combo = 0;
      f.grace = graceSize(run);
      if (had) ev.push({ t: 'combo', combo: 0, grace: f.grace, lost: true });
      ev.push({ t: 'blast', at: target, cells: area });
      score(run, ev, { cells: [target] }, [rowOf(target)], [colOf(target)]);
      break;
    }
    default:
  }
  advance(run, ev);
  return ev;
}

// ================================================================ misc

/** Words for the tile's current state. */
export const tileText = (tile, run) => TILE[tile.id].text(tile, run);
export const boosterText = (id) => BOOSTER[id].text;
export const patternLevel = (run, id) => run.patterns[id];
export function patternValue(run, id) {
  const p = PATTERN[id];
  const n = run.patterns[id] - 1;
  return { points: p.points + p.upPoints * n, boost: p.boost + p.upBoost * n };
}

/**
 * Saved runs from an older version of the rules are not loaded, and neither are runs on a board
 * that has another size by now. Runs from before there were maps carry on with the classic one.
 */
export const isValidSave = (run) => !!run && run.v === SAVE_VERSION && Array.isArray(run.bag) && run.level?.board.length === mapOf(run).on.length;
