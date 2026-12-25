// The rules of the game. No DOM, no timers: every action changes the run and returns a
// list of events, which the interface plays back as animation. The run is plain JSON, so
// saving is JSON.stringify(run).
//
// Phases: ready -> play -> (hit -> play)* -> cleared -> [victory] -> shop -> ready
//         play -> over
//
// Crowns are called tiles in the code: see tiles.js.

import { roll, rollInt, pick, shuffle, pickWeighted, hash, randomSeed } from './rng.js';
import { SHAPES, SHAPE_IDS } from './shapes.js';
import {
  ALL_COLORS, BASE_POCKETS, BASE_SHELF, BASE_SWAPS, BASE_TRAYS, COLORS, PACK, PACKS, PACK_SIZE, PACK_SIZES, FINAL_BOSS, FINAL_PAIRS, GUMDROPS, NESTS, LEMONADES, VENDING, RAFFLES, DRUM_TOP, DUST_LEFT, CHAMELEON_POINTS, BOMB_SQUARES, SOFT_LANDING,
  EFFECT, EFFECTS, LAST_STAGE, MIN_BAG, BITES, HOLE_POINTS, BLAST_TIMES, DEAL_PATTERNS, BOSS, BOSSES, PATTERN, PATTERNS, PATTERN_PRICE, POWER, POWERS, POWER_COST, ROUND_PAY,
  COMBO_GRACE, BOOSTERS, BOOSTER, CHAOS, SHOP_CARDS, SQUARE_POINTS, STAR_TIMES, SHOP_LEAN, MONUMENT_CHANCE, HOLD_PRICE, HAUNTED, RED, BLUE,
  TRAY_MS, fmtTimes, patternFor, goalFor, movesWith, tokenSum,
} from './content.js';
import { CHAMP, CHAMP_OF_MAP, FINALES, MOVES, RAGES } from './champs.js';
import { BOSS_CROWN, BUILDS, RARITIES, TILE, TILES, growLimit, tileCost } from './tiles.js';
import { MAP, SIZE, at, colOf, rowOf } from './maps.js';

export { at, colOf, rowOf };
// 4 since 2.12, when every map went from 8 tokens to 5: a run counts its token out of 5. 5 since 2.15, when the last
// fights got a smaller goal and more time. store.js brings older runs up to date.
export const SAVE_VERSION = 5;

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
    // Not 0 on a haunted map with the Gold Token: someone else takes the last fight. It is the number of that
    // fight, counted over every map (`opts.fight`), which decides how strong he is. The first is always on Classic.
    // A test run that asks for a boss fights that boss, the champion included, and he keeps out of it.
    demo: map.proto || (HAUNTED.includes(map.id) && tokenSum(opts.difficulty || 1, 'tricks') > 0 && !opts.test?.boss) ? Math.max(1, opts.fight || 1) : 0,
    ...(map.proto ? { proto: true } : {}), // the Prototype: one fight against him, and nothing else
    ...(opts.test ? { test: opts.test } : {}), // a run from the test panel: { tiny, at, crowns, boss }, kept out of the records
    rng: {
      bag: hash(`${seed}:bag`), luck: hash(`${seed}:luck`),
      shop: hash(`${seed}:shop`), fate: hash(`${seed}:fate`),
    },
    phase: 'ready',
    stage: 1,
    round: 0,
    coins: map.coins ?? 5,
    bag: [],
    start: map.bag.length,                // how many blocks the bag started with, for the Fanny Pack
    nextId: 1,
    tiles: [],
    boosters: [],
    worn: [],                             // boosters a Genie Lamp has used once: one entry per use
    powers: {},
    locked: [...(opts.locked || [])],     // crowns this player hasn't opened yet (unlocks.js): this run never offers them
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
    hold: null,                           // a shop card kept for the next shop
    payout: null,
    won: false,
    stats: {
      score: 0, best: 0, bestPattern: null, lines: 0, mostLines: 0, placed: 0, superpops: 0, swapped: 0, sweeps: 0,
      plays: {}, levels: 0, bosses: 0, colors: ALL_COLORS.map(() => 0),
    },
  };

  // Which of his meetings this fight is (MEETINGS): its number, up to the last. Once he has quit a run for you
  // (`opts.quit`), any of them, and he doesn't quit again.
  if (run.demo) {
    run.meet = run.demo <= MEETING_COUNT ? run.demo : opts.quit ? 1 + rollInt(run, 'fate', MEETING_COUNT) : MEETING_COUNT;
    if (opts.quit) run.quitted = true;
  }

  const colors = map.colors || ALL_COLORS;
  const spread = shuffle(run, 'bag', map.bag.map((_, i) => colors[i % colors.length]));
  map.bag.forEach((shape, i) => addShape(run, { shape, color: spread[i], effect: null }));
  if (map.tile) addTile(run, map.tile);
  run.boosters = pickSome(run, 'luck', BOOSTERS, map.boosters ?? 1);

  // The test panel can start a run at any stage and round. The Prototype is only its last fight.
  if (map.proto) [run.stage, run.round] = [LAST_STAGE, 2];
  else if (opts.at) [run.stage, run.round] = opts.at;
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
  const tile = { uid: run.nextId++, id, paid: tileCost(id) };
  if (def.n !== undefined) tile.n = def.n;
  if (id === 'easel') tile.n = mostColor(run);
  return tile;
}

function addTile(run, id) {
  const tile = newTile(run, id);
  run.tiles.push(tile);
  return tile;
}

/** The color most of the bag has. */
function mostColor(run) {
  const counts = ALL_COLORS.map((k) => run.bag.filter((p) => p.color === k).length);
  return counts.indexOf(Math.max(...counts));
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
  if (stage === LAST_STAGE) {
    // The last fight of a run is the map's champion. With the Gold Token it comes, but someone else plays it.
    run.boss = { id: (CHAMP_OF_MAP[run.map] || CHAMP_OF_MAP.classic).id, quirks: [], champ: true };
    if (run.demo > 0) Object.assign(run.boss, { demo: run.demo, meet: run.meet || 1 });
  } else if (stage % LAST_STAGE === 0) {
    run.boss = { id: FINAL_BOSS.id, quirks: [...pick(run, 'fate', FINAL_PAIRS)] };
  } else {
    let pool = BOSSES.filter((p) => p.from <= stage && !run.metBosses.includes(p.id));
    if (!pool.length) {
      run.metBosses = [];
      pool = BOSSES.filter((p) => p.from <= stage);
    }
    // The test panel can ask for the boss of a test run's first stage.
    const asked = stage === run.test?.at?.[0] && BOSS[run.test.boss] ? run.test.boss : null;
    const id = asked || pick(run, 'fate', pool).id;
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
  if (boss.champ) return champMoves(run).map((m) => `${MOVES[m].name}: ${MOVES[m].text}`);
  return boss.quirks.map((q) => BOSS[q].text
    .replace('{color}', COLORS[boss.color ?? 0]).replace('{stones}', manyStones(map)).replace('{turn}', TURNING[map.turn]));
}

export const bossName = (boss) => (CHAMP[boss.id] && boss.champ ? CHAMP[boss.id].name : boss.id === FINAL_BOSS.id ? FINAL_BOSS.name : BOSS[boss.id].name);
/** The moves the champion of this run brings to its fight: one with the White Token, two more with each token after it, all seven with the Black. */
export const champMoves = (run) => {
  const def = CHAMP[run.boss?.id];
  return def && run.boss.champ ? def.moves.slice(0, movesWith(run.difficulty)) : [];
};

/** The goal of a level in this stage. */
export function goalOf(run, round) {
  if (run.test?.tiny) return 200 + round * 150; // the test panel's tiny goals
  if (run.proto) return PROTO_GOAL;
  let goal = goalFor(run.stage, round, run.difficulty);
  if (round === 2 && run.boss.quirks.includes('giant')) goal = Math.round(goal * 1.5);
  if (round === 2 && againstClock(run)) goal = roundGoal(goal * (run.boss.demo > 0 ? CLOCK_GOAL.demo : CLOCK_GOAL.champ));
  return hasTile(run, 'giantsack') ? roundGoal(goal * 1.25) : goal; // a Giant's Sack pays for a bigger goal
}

/** Work out the next level without starting it, so the player can see what is coming. */
function prepare(run) {
  // In his fight the King's tricks are only for show: these are the real ones.
  const his = run.round === 2 && run.boss.demo > 0;
  const quirks = run.round !== 2 ? [] : his ? hisTricks(run) : [...run.boss.quirks];
  const clock = run.round === 2 && againstClock(run) ? clockFor(run) : 0;
  const goal = goalOf(run, run.round);
  run.phase = 'ready';
  run.level = {
    goal, quirks, color: run.boss.color ?? null,
    score: 0, hit: false, over: false, superpop: false,
    board: emptyBoard(run),
    deck: [], used: [], tray: [], need: 0, step: 'place', queue: [],
    trayNo: 0, trayMax: 0, swaps: 0,
    from: 0,            // trays used before this set of them: against the clock, every new set starts here
    combo: 0, grace: 0, clears: 0, trayClears: 0, doubled: false, cat: -1, x: -1,
    misses: 0,          // blocks placed since the last clear that cleared nothing
    small: 0, dots: 0,  // blocks of 3 squares or fewer, and of 1 square, placed this level
    boosted: 0,         // boosters used this level
    copied: false,      // the Copy Machine's free use is gone
    vended: false,      // so is the Vending Machine's free booster
    wished: false,      // a Wishing Star gave its effect
    snoozed: false, net: 0,
    tint: {},           // blocks in the tray colored by a Crayon Box or an Easel: their own colors
    back: null,         // a Boomerang's block, on its way back
    snap: null, rewound: false,
    print: null,        // his handprint on the glass: { at, size, until }
    prev: null, streak: null, drum: 0,
    waiting: 0,         // full lines a Volcano Kit holds back
    champ: run.round === 2 && run.boss.champ && !his ? newChamp(run) : null, // the map's champion, in the last fight
    clock: clock ? { total: clock, left: clock, stretch: false } : null, // the last fight is against the clock, in ms
    proto: run.proto ? { act: -1, skew: 0, stolen: [], tricks: [] } : null, // what he does in the Prototype now
  };
}

// ================================================================ looking things up

/** How strong a Blockprint is now. One on a coffee break does nothing, and a Thermos makes most of them count 4 times. */
export function power(run, id) {
  if (champOf(run)?.coffee?.power === id) return 0;
  const n = run.powers[id] || 0;
  return n && id !== 'shelf' && id !== 'belt' && hasTile(run, 'thermos') ? 4 * n : n;
}
export const mapOf = (run) => MAP[run.map] || MAP.classic;
export const emptyBoard = (run) => mapOf(run).on.map(() => null);
// `off`: a champion has put it out of work. `grabbed`: he has set it on the board.
const activeTiles = (run) => run.tiles.filter((t) => !t.lent && !t.off && !t.grabbed);
export const hasQuirk = (run, id) => run.level.quirks.includes(id);
export const pieceOf = (run, id) => run.bag.find((p) => p.id === id) || null;

/**
 * The crowns at work, left to right, as [def, me] pairs. A Mirror stands in for the crown to its
 * right and a Puppet Theatre for the crowns on both sides, each copy with a counter of its own. A
 * Conductor's Baton makes the crown to its right work a second time, with the same counter.
 */
export function acting(run, mine = activeTiles(run)) {
  const out = [];
  mine.forEach((me, k) => {
    const def = TILE[me.id];
    if (!def.copies) { out.push([def, me]); return; }
    // Player Two: every other crown on the shelf works twice.
    if (def.copies === 'all') {
      out.push([def, me]);
      for (const other of mine) if (other !== me && !TILE[other.id].copies) out.push([TILE[other.id], other]);
      return;
    }
    // A Grabby Glove works as the crown it grabbed, a Locket as the last crown sold.
    if (def.copies === 'grab' || def.copies === 'kept') {
      if (me.copy && TILE[me.copy]) out.push([TILE[me.copy], copyOf(me, me.copy)]);
      return;
    }
    const near = def.copies === 'both' ? [mine[k - 1], mine[k + 1]] : [mine[k + 1]];
    for (const other of near) {
      if (!other || TILE[other.id].copies) continue;
      out.push([TILE[other.id], def.copies === 'twice' ? other : copyOf(me, other.id)]);
    }
  });
  return out;
}

/** The counter a copying crown keeps for one crown it copies. */
function copyOf(me, id) {
  me.as ||= {};
  if (!me.as[id]) {
    me.as[id] = { uid: me.uid, id };
    if (TILE[id].n !== undefined) me.as[id].n = TILE[id].n;
  }
  return me.as[id];
}

/** The crown on the shelf, or the copy a Mirror or Puppet Theatre keeps of it. */
const stateOf = (run, uid, id) => {
  const me = run.tiles.find((t) => t.uid === uid);
  return !me ? null : me.id === id ? me : copyOf(me, id);
};

export const hasTile = (run, id) => acting(run).some(([def]) => def.id === id);
/** The shelf id of the crown doing this, or of the Mirror or Puppet Theatre copying it. */
const uidOf = (run, id) => acting(run).find(([def]) => def.id === id)?.[1].uid;

function sumMods(run, key, mine) {
  return acting(run, mine).reduce((sum, [def]) => sum + (def.mods?.[key] || 0), 0);
}

/** Runs a hook that can change a crown's counter, and tells the screen which crowns changed. */
function each(run, ev, hook, ...args) {
  const yolk = hasTile(run, 'yolk');
  for (const [def, me] of acting(run)) {
    if (!def[hook]) continue;
    const was = me.n;
    def[hook](me, run, ...args);
    if (yolk) doubled(def, me, was);
    topped(run, def, me);
    if (me.n !== was) ev?.push({ t: 'tileup', uid: me.uid });
  }
}

/** Double Yolk: whatever a growing crown has just gained, it gains again. */
function doubled(def, me, was) {
  if (def.grows && typeof was === 'number' && me.n > was) me.n += me.n - was;
}

/** A crown that grows for good stops at its cap (+10 Boost or +50 Points, twice that with a Double Yolk). */
function topped(run, def, me) {
  if (def.cap !== undefined && typeof me.n === 'number') me.n = Math.min(me.n, growLimit(run, def.cap));
}

/** Growing crowns saved above the caps are brought down to them. True if one was. */
export function fitCrowns(run) {
  let fixed = false;
  for (const tile of run.tiles || []) {
    for (const me of [tile, ...Object.values(tile.as || {})]) {
      const def = TILE[me.id];
      if (!def || def.cap === undefined || !(me.n > growLimit(run, def.cap))) continue;
      me.n = growLimit(run, def.cap);
      fixed = true;
    }
  }
  return fixed;
}

/**
 * While a growing crown scores, its counter is watched: with a Double Yolk it goes up twice as far as
 * the crown says, and it never passes the crown's cap. Both happen at once, so they count in the same clear.
 */
function yolked(run, def, me, yolk) {
  if (!def.grows || (!yolk && def.cap === undefined)) return me;
  return new Proxy(me, {
    set(t, key, v) {
      if (key === 'n' && typeof v === 'number' && typeof t.n === 'number' && v > t.n) {
        if (yolk) v = t.n + 2 * (v - t.n);
        if (def.cap !== undefined) v = Math.min(v, growLimit(run, def.cap));
      }
      t[key] = v;
      return true;
    },
  });
}

export const shelfSize = (run) => BASE_SHELF + (mapOf(run).shelf || 0) + power(run, 'shelf') + run.tiles.filter((t) => t.id === 'locket' || t.id === 'hermit').length;
// Booster slots count every crown, borrowed ones too: the Snatcher can't take a slot with a booster in it.
export const pocketSize = (run) => BASE_POCKETS + power(run, 'belt') + sumMods(run, 'pockets', run.tiles);
export const graceSize = (run) => COMBO_GRACE + power(run, 'keeper') + sumMods(run, 'grace');
export const comboStep = (run) => 1 + sumMods(run, 'comboBoost');

/** The star spaces: the map's own, and the corners, the middle or the whole edge with a crown that makes them stars. */
export function starsOf(run) {
  const map = mapOf(run);
  const any = (...ids) => ids.some((id) => hasTile(run, id));
  const more = [any('starstickers', 'wishingstar') && map.corner, any('telescope', 'magnifier') && middleOf(map), any('snowglobe') && [...map.edge].filter((i) => (rowOf(i) + colOf(i)) % 3 === 0)].filter(Boolean);
  return more.length ? new Set([...map.stars, ...more.flatMap((set) => [...set])]) : map.stars;
}
const starTimes = (run) => (hasTile(run, 'telescope') ? 1.5 : STAR_TIMES);

const middles = new Map();
/** The four spaces nearest the middle of a board, for the Dartboard. */
export function middleOf(map) {
  if (!middles.has(map.id)) {
    const [cy, cx] = [(map.h - 1) / 2, (map.w - 1) / 2];
    const far = (i) => Math.hypot(rowOf(i) - cy, colOf(i) - cx);
    middles.set(map.id, new Set([...map.cells].sort((a, b) => far(a) - far(b) || a - b).slice(0, 4)));
  }
  return middles.get(map.id);
}

/** The level a pattern scores at: The Judge makes it 1, an Encyclopedia 2 above your best, a Gavel 3 or more, a Drumroll lifts Singles. */
export function levelOf(run, id) {
  if (run.level && hasQuirk(run, 'judge')) return 1;
  let base = hasTile(run, 'encyclopedia') ? Math.max(...Object.values(run.patterns)) + 2 : run.patterns[id];
  if (base < 3 && hasTile(run, 'gavel')) base = 3;
  return base + (id === 'single' ? run.level?.drum || 0 : 0);
}

/** The trays every level has on this board with this token, before crowns and blockprints add any. */
const ownTrays = (run) => BASE_TRAYS + (mapOf(run).trays || 0) + tokenSum(run.difficulty, 'trays');
function trayCount(run) {
  let n = ownTrays(run) + power(run, 'extratray') + sumMods(run, 'trays');
  if (hasQuirk(run, 'speedy')) n -= 2;
  if (hasQuirk(run, 'double')) n += 3;
  return Math.max(3, n);
}

/** Swaps each level before a boss's quirk or a Glue Pot takes them; below zero once Devil's Deals took them all. */
function swapAllowance(run) {
  // `curse`: one swap fewer for every Devil's Deal taken.
  return BASE_SWAPS + (mapOf(run).swaps || 0) + tokenSum(run.difficulty, 'swaps') + 2 * power(run, 'swapper') + sumMods(run, 'swaps') - (run.curse || 0);
}

/** The swaps a level starts with, and gets back with a new set of trays. There are none in the Prototype. */
const allSwaps = (run) => (run.proto ? 0 : swapCount(run));

/** Swaps each level. `glue`: false to count the ones a Glue Pot takes away. */
function swapCount(run, glue = true) {
  if (hasQuirk(run, 'sticky') || (glue && hasTile(run, 'gluepot'))) return 0;
  return Math.max(0, swapAllowance(run));
}

/** A Devil's Deal needs a swap to give: once deals have taken them all, no more deals. */
export const canDeal = (run) => swapAllowance(run) > 0;

/** Blocks you must place before the next tray comes. */
function handSize(run) {
  return (hasQuirk(run, 'double') ? 2 : mapOf(run).hand || 3) + sumMods(run, 'hand');
}

// A Shrink Ray's squares are blocks that only last one tray: they leave the bag once played,
// swapped or left over, and none outlive the level. The same goes for a Gumdrop's.
function toss(run, id) {
  untint(run, id);
  if (pieceOf(run, id)?.temp) run.bag = run.bag.filter((p) => p.id !== id);
  else run.level.used.push(id);
}
function dropTemps(run) {
  if (!run.bag.some((p) => p.temp)) return;
  run.bag = run.bag.filter((p) => !p.temp);
  const f = run.level;
  if (f) f.tray = f.tray.map((id) => (id != null && !pieceOf(run, id) ? null : id));
}

// ---- colors that only last while a block is in the tray

function setTint(run, id, color) {
  const f = run.level;
  const piece = pieceOf(run, id);
  if (!piece || piece.color === color) return;
  if (!(id in f.tint)) f.tint[id] = piece.color;
  piece.color = color;
}
function untint(run, id) {
  const f = run.level;
  if (!f?.tint || !(id in f.tint)) return;
  const piece = pieceOf(run, id);
  if (piece) piece.color = f.tint[id];
  delete f.tint[id];
}
const untintAll = (run) => { for (const id of Object.keys(run.level?.tint || {})) untint(run, Number(id)); };

/** A Crayon Box gives the tray different colors. An Easel gives it all one. */
function tintTray(run) {
  const f = run.level;
  const ids = f.tray.filter((id) => id != null);
  if (hasTile(run, 'crayons')) {
    const palette = mapOf(run).colors || ALL_COLORS;
    const seen = new Set();
    for (const id of ids) {
      const piece = pieceOf(run, id);
      const free = palette.filter((k) => !seen.has(k));
      if (seen.has(piece.color) && free.length) setTint(run, id, pick(run, 'luck', free));
      seen.add(piece.color);
    }
  }
  const easel = activeTiles(run).find((t) => t.id === 'easel' && t.n != null);
  if (easel) for (const id of ids) setTint(run, id, easel.n);
}

// ================================================================ board helpers

/** A Steamroller lets a block of 5 squares or more go over one square. */
const crushes = (run, shape) => shape.size >= 5 && hasTile(run, 'steamroller');

export function fits(run, shape, r, c, crush = crushes(run, shape)) {
  const { w, on } = mapOf(run);
  const { board } = run.level;
  if (r < 0 || c < 0 || c + shape.w > w) return false;
  const shut = blocked(run);
  const toll = tollDue(run) && run.coins < 1 ? zonesOf(mapOf(run)).middle : null;
  let over = 0;
  for (const [y, x] of shape.cells) {
    const i = at(r + y, c + x);
    if (!on[i]) return false;
    if (board[i] && (!crush || ++over > 1)) return false;
    if (shut.includes(i) || toll?.has(i)) return false;
  }
  return true;
}

export function fitsAnywhere(run, shape) {
  const { h, w } = mapOf(run);
  const crush = crushes(run, shape);
  for (let r = 0; r + shape.h <= h; r++) {
    for (let c = 0; c + shape.w <= w; c++) if (fits(run, shape, r, c, crush)) return true;
  }
  return false;
}

/** Rows and columns that clear on this board, given crowns and bosses. */
export function fullLines(run, board = run.level.board) {
  const map = mapOf(run);
  const gaps = (line) => line.reduce((n, i) => n + (board[i] ? 0 : 1), 0);
  const full = (lines, spare) => lines.map((_, n) => n).filter((n) => canClear(run, lines, n) && gaps(lines[n]) <= spare);
  return { rows: full(map.rows, hasTile(run, 'magnet') ? 1 : 0), cols: full(map.cols, 0) };
}

/** The Frame never lets the outermost lines clear. */
const canClear = (run, lines, n) => (!hasQuirk(run, 'frame') || (n > 0 && n < lines.length - 1)) && !champShut(run, lines, n);

/** The `n` fullest lines that can clear, for the Safety Net. */
function fullestLines(run, n) {
  const map = mapOf(run);
  const { board } = run.level;
  const all = [];
  for (const [kind, lines] of [['rows', map.rows], ['cols', map.cols]]) {
    lines.forEach((line, k) => {
      const filled = line.filter((i) => board[i]).length;
      if (filled && canClear(run, lines, k)) all.push({ kind, k, gaps: line.length - filled, filled });
    });
  }
  all.sort((a, b) => a.gaps - b.gaps || b.filled - a.filled || a.kind.localeCompare(b.kind) || a.k - b.k);
  const top = all.slice(0, n);
  return { rows: top.filter((l) => l.kind === 'rows').map((l) => l.k), cols: top.filter((l) => l.kind === 'cols').map((l) => l.k) };
}

/** What would clear if this shape went here. Used for the highlight while dragging. */
export function previewLines(run, slot, r, c) {
  const shape = SHAPES[pieceOf(run, run.level.tray[slot]).shape];
  const board = run.level.board.slice();
  for (const [y, x] of shape.cells) board[at(r + y, c + x)] = { c: 0 };
  const { rows, cols } = fullLines(run, board);
  return { rows, cols, pattern: patternFor(rows.length, cols.length), waits: hasTile(run, 'volcano') };
}

/** Peekaboo and a Blindfold show one block of the tray at a time. */
export const peeking = (run) => hasQuirk(run, 'peekaboo') || hasTile(run, 'blindfold');

/** Peekaboo makes you play the tray in order. */
export function canPlay(run, slot) {
  const { tray, hold, trayNo } = run.level;
  if (run.phase !== 'play' || tray[slot] == null || champHeld(run).includes(slot)) return false;
  // Peekaboo, a Blindfold and his hand on the tray: one block at a time, left to right.
  return !(peeking(run) || hold === trayNo) || tray.findIndex((id) => id != null) === slot;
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

/** Periscope: the blocks the next tray will bring, as far as the bag can tell. */
export function peek(run) {
  const f = run.level;
  if (run.phase !== 'play' || (!f.clock && f.trayNo >= f.trayMax) || !hasTile(run, 'periscope')) return [];
  return f.deck.slice(-(handSize(run) + sumMods(run, 'deal'))).reverse();
}

// ================================================================ a level

export function light(run) {
  const f = run.level;
  const map = mapOf(run);
  const ev = [];
  run.phase = 'play';
  dropTemps(run);
  champSetup(run);
  if (hasQuirk(run, 'his')) ev.push({ t: 'someone', fight: run.boss.demo, meet: run.boss.meet, proto: !!run.proto });

  if (hasQuirk(run, 'snatcher') && run.tiles.length) {
    const prize = run.tiles.reduce((a, b) => (tileCost(b.id) > tileCost(a.id) ? b : a));
    prize.lent = true;
    ev.push({ t: 'lent', uid: prize.uid });
  }
  for (const me of run.tiles) if (me.id === 'cubby') { me.held = null; me.back = []; }
  for (const me of run.tiles) if (me.id === 'glove' && !me.lent) grab(run, ev, me);
  for (const [def, me] of acting(run)) def.start?.(run, me);
  f.trayMax = trayCount(run);
  if (f.clock) {
    // Against the clock, every tray a level gets on top of its own brings 10 seconds along.
    f.clock.total = f.clock.left = clockTime(run);
  }
  // Running Shoes: the trays the last level didn't use.
  if (run.carryTrays && hasTile(run, 'shoes')) addTrays(run, ev, run.carryTrays);
  run.carryTrays = 0;
  f.swaps = allSwaps(run);
  f.glued = hasTile(run, 'gluepot') ? swapCount(run, false) : 0;
  f.grace = graceSize(run);
  f.deck = shuffle(run, 'bag', run.bag.map((p) => p.id));

  if (hasTile(run, 'coaster') && run.carry > 0) {
    f.score = Math.min(run.carry, Math.round(f.goal / 3));
    ev.push({ t: 'carry', score: f.score });
  }
  if (hasTile(run, 'slinky')) f.combo = run.carryCombo;
  if (hasTile(run, 'parachute')) f.combo = Math.max(f.combo, SOFT_LANDING);
  run.carry = 0;
  run.carryCombo = 0;

  const stones = (hasQuirk(run, 'blockhead') ? manyStones(map) : 0) + tokenSum(run.difficulty, 'stones') + (hasTile(run, 'pickaxe') ? 2 : 0);
  if (stones) {
    const cells = shuffle(run, 'fate', map.cells).slice(0, stones);
    for (const i of cells) f.board[i] = { c: -1, g: null, k: 'stone', hp: 2, t: 1 };
    sprout(f, ev, 'stone', cells);
  }
  if (hasTile(run, 'cat')) f.cat = pick(run, 'luck', map.cells);
  if (hasTile(run, 'treasuremap')) f.x = pick(run, 'luck', map.cells);
  if (hasTile(run, 'emergency') && pocketsUsed(run) < pocketSize(run)) {
    run.boosters.push('patch');
    ev.push({ t: 'gift', id: 'patch', uid: uidOf(run, 'emergency'), coins: run.coins });
  }
  champStart(run, ev);

  deal(run, ev);
  return ev;
}

/** Blockhead's stones: one for every 8 spaces. */
const manyStones = (map) => Math.round(map.cells.length / 8);

// Crowns a Grabby Glove leaves alone: they hatch, choose, trade or give slots, and would go wrong half-copied.
const UNGRABBED = new Set(['egg', 'wishbone', 'swapmeet', 'hermit']);
/** Grabby Glove: at the start of each level it grabs a crown you don't have, and works as it for a while. */
function grab(run, ev, me) {
  const pool = openCrowns(run).filter((t) => (t.tier === 1 || t.tier === 2) && !t.copies && !t.tap && !t.boss && !t.mods?.pockets && !UNGRABBED.has(t.id) && !owns(run, t.id));
  if (!pool.length) return;
  me.copy = pick(run, 'luck', pool).id;
  me.as = {};
  ev.push({ t: 'grab', uid: me.uid, id: me.copy });
}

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
  // His handprint fades by itself, and a Swap button he threw away is back.
  if (f.print && (f.hit || f.trayNo > f.print.until)) {
    f.print = null;
    ev.push({ t: 'unprint' });
  }
  if (f.binned && f.binned < f.trayNo) {
    f.binned = 0;
    ev.push({ t: 'unbinned' });
  }
  // His remote: instead of a new tray the last one again, and the board and the score as they were before it.
  if (rewinds(run)) {
    sameTray(f);
    rewTray(run, ev);
    if (hasTile(run, 'timemachine')) f.snap = snapshot(run);
    return;
  }
  const hand = handSize(run);
  f.tray = [];
  f.nested = [];
  // The block a Boomerang brings back is a bonus, on top of the usual ones.
  const back = f.back != null && pieceOf(run, f.back) ? f.back : null;
  f.back = null;
  if (back != null) {
    f.used = f.used.filter((id) => id !== back);
    f.deck = f.deck.filter((id) => id !== back);
  }
  while (f.tray.length < hand + sumMods(run, 'deal')) {
    const id = drawShape(f, run);
    if (id == null) break;
    f.tray.push(id);
  }
  f.need = Math.min(hand, f.tray.length);
  if (back != null) {
    f.tray.push(back);
    f.need++;
  }
  if (hasTile(run, 'gumdrop')) {
    for (let k = 0; k < GUMDROPS; k++) {
      const dot = addShape(run, { shape: 'dot', color: pick(run, 'luck', mapOf(run).colors || ALL_COLORS), effect: null });
      dot.temp = true;
      f.tray.push(dot.id);
      f.need++;
    }
  }
  tintTray(run);
  f.step = 'place';
  ev.push({ t: 'deal', tray: [...f.tray], ...trays(f) });
  if (!f.hit) stranger(run, ev);
  if (!f.hit) champTurn(run, ev);
  if (hasQuirk(run, 'his')) f.rew = keepTray(run);
  // A Time Machine goes back to the tray as it was dealt, after his move: it can't undo that.
  if (hasTile(run, 'timemachine')) f.snap = snapshot(run);
}

/** Put the shape in `slot` on the board with its top-left corner at (r, c). */
export function place(run, slot, r, c) {
  const f = run.level;
  if (!canPlay(run, slot)) return null;
  const piece = pieceOf(run, f.tray[slot]);
  const shape = SHAPES[piece.shape];
  if (!fits(run, shape, r, c)) return null;

  const ev = [];
  const map = mapOf(run);
  const stars = starsOf(run);
  const cells = shape.cells.map(([y, x]) => at(r + y, c + x));
  const crushed = cells.filter((i) => f.board[i]);
  // Wishing Star: once a level, a plain block that lands on a star gains a random effect for good.
  const wish = !f.wished && !piece.effect && !piece.temp && cells.some((i) => stars.has(i)) && hasTile(run, 'wishingstar');
  if (wish) { piece.effect = pickWeighted(run, 'luck', EFFECTS).id; f.wished = true; }
  const { color, effect } = piece;
  const toll = tollDue(run) && cells.some((i) => zonesOf(map).middle.has(i));
  if (toll) { run.coins--; champOf(run).paid = f.trayNo; }
  for (const i of cells) f.board[i] = { c: color, g: effect, t: f.trayNo };
  f.tray[slot] = null;
  if (shape.size <= 3) f.small++;
  if (shape.size === 1) f.dots++;
  run.stats.placed++;
  // Matryoshka: a block of 3 squares or fewer leaves a new one in its place, up to twice per slot each tray.
  const nest = shape.size <= 3 && hasTile(run, 'matryoshka') && (f.nested || []).filter((s) => s === slot).length < NESTS;
  const next = nest ? drawShape(f, run) : null;
  toss(run, piece.id);
  if (next != null) {
    f.tray[slot] = next;
    (f.nested ||= []).push(slot);
    tintTray(run);
  } else f.need--;
  ev.push({ t: 'place', slot, cells, color, effect, crushed, wish });
  if (toll) ev.push({ t: 'champToll', coins: run.coins, cells });
  if (next != null) ev.push({ t: 'refill', slot, id: next });
  for (const [def, me] of acting(run)) {
    if (!def.placed) continue;
    const was = me.n;
    def.placed({ piece, shape, cells, spot: (i) => stars.has(i) || map.corner.has(i) }, me, run);
    if (me.n !== was) ev.push({ t: 'tileup', uid: me.uid });
  }

  const before = f.clears;
  settle(run, ev, { cells, family: shape.family, size: shape.size, placed: true, piece: piece.id });
  notBack(run, piece.id);
  champPlaced(run, ev, cells, before);
  advance(run, ev);
  return ev;
}

/**
 * How the block in this slot can be swapped now: 'free' (a Forklift moves big blocks for
 * nothing), 'swap', 'coin' (a Coin Slot takes a coin once the swaps are gone), or null.
 */
export function swapWay(run, slot) {
  const f = run.level;
  if (run.phase !== 'play' || hasQuirk(run, 'sticky') || f.binned === f.trayNo) return null; // he threw the Swap button away
  const piece = slot == null || f.tray[slot] == null ? null : pieceOf(run, f.tray[slot]);
  if (piece && SHAPES[piece.shape].size >= 5 && hasTile(run, 'forklift')) return 'free';
  const fee = swapFee(run);
  if (f.swaps > 0 && run.coins >= fee) return 'swap';
  if (run.coins > fee && hasTile(run, 'coinslot')) return 'coin';
  return null;
}
/** Bandit's Pay to Play: every swap costs 2 coins. */
const swapFee = (run) => (knows(champOf(run), 'paytoplay') ? 2 : 0);
export const swapCost = swapFee;

/** A block that came out of a Cubby Hole pays once: when it is played, or swapped away, it is like any other again. */
function notBack(run, id) {
  for (const me of run.tiles) if (me.back?.includes(id)) me.back = me.back.filter((k) => k !== id);
}

/** Swap one shape for a new one from the bag. */
export function swap(run, slot) {
  const f = run.level;
  if (!canPlay(run, slot)) return null;
  if (!f.deck.length && !f.used.length) return null;
  const how = swapWay(run, slot);
  if (!how) return null;
  const old = f.tray[slot];
  const piece = pieceOf(run, old);
  const next = drawShape(f, run);
  toss(run, old);
  notBack(run, old);
  f.tray[slot] = next;
  if (how === 'swap') f.swaps--;
  if (how === 'coin') run.coins--;
  const fee = how === 'free' ? 0 : swapFee(run);
  run.coins -= fee;
  run.stats.swapped++;
  tintTray(run);
  const ev = [{ t: 'swap', slot, id: next, how, coins: run.coins, fee }];
  each(run, ev, 'swap', piece);
  const c = champOf(run);
  if (knows(c, 'tattle') && !f.hit) {
    c.flip ^= 1;
    setTurn(run, ev, c.turn === 'spark' ? 'splash' : 'spark', true);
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

/** Give up on the shapes left in this tray. Only allowed when none of them fit. Against the clock, it costs score instead (jam). */
export function scrapTray(run) {
  if (!isStuck(run)) return null;
  const f = run.level;
  if (f.clock) return jam(run);
  const ev = [{ t: 'scrap' }];
  f.need = 0;
  advance(run, ev);
  return ev;
}

// Runs the turn forward until the player has something to do.
function advance(run, ev) {
  const f = run.level;
  crownsHome(run, ev);
  let steps = 0;
  while (run.phase === 'play') {
    // Against the clock a new set of trays always comes: a bag with nothing left to deal would go round for ever.
    if (++steps > 400) { gameOver(run, ev); return; }
    if (checkGoal(run, ev)) return;
    if (f.step === 'place') {
      if (f.need > 0 && f.tray.some((id) => id != null)) {
        if (rescue(run, ev)) continue;
        return;
      }
      for (const id of f.tray) if (id != null) toss(run, id);
      f.tray = [];
      f.step = 'helpers';
      f.queue = acting(run).filter(([def]) => def.endTray).map(([def, me]) => [me.uid, def.id]);
    } else if (f.step === 'helpers') {
      const [uid, id] = f.queue.shift() || [];
      const me = uid === undefined ? null : stateOf(run, uid, id);
      if (me) TILE[id].endTray(helperApi(run, ev), me);
      if (!f.queue.length) f.step = 'quirks';
    } else if (f.step === 'quirks') {
      f.step = 'deal';
      bossTurn(run, ev);
    } else if (f.trayNo < f.trayMax) {
      deal(run, ev);
    } else if (f.waiting && !f.clock && hasTile(run, 'volcano')) {
      erupt(run, ev); // lines still waiting pop before the level ends
    } else if (!f.hit && !f.snoozed && hasTile(run, 'snooze')) {
      f.snoozed = true;
      ev.push({ t: 'snooze' });
      addTrays(run, ev, 2);
    } else if (f.hit) {
      finish(run, ev);
    } else if (f.clock) {
      newSet(run, ev); // out of trays against the clock: they all come back
    } else gameOver(run, ev);
  }
}

function gameOver(run, ev) {
  champStop(run, ev, true);
  run.phase = 'over';
  run.stats.score = Math.max(run.stats.score, run.level.score);
  returnTiles(run);
  untintAll(run);
  dropTemps(run);
  ev.push({ t: 'over' });
}

/**
 * When no block fits: a Safety Net pops the fullest lines, once a tray. True when the board changed and the turn goes on.
 */
function rescue(run, ev) {
  const f = run.level;
  if (!isStuck(run)) return false;
  // His hand on the tray lets go when the block it leaves you doesn't fit.
  if (f.hold === f.trayNo) {
    f.hold = 0;
    ev.push({ t: 'letgo' });
    return true;
  }
  if (f.net !== f.trayNo && hasTile(run, 'safetynet')) {
    f.net = f.trayNo;
    const { rows, cols } = fullestLines(run, 3);
    if (rows.length + cols.length) {
      ev.push({ t: 'net', rows, cols, uid: uidOf(run, 'safetynet') });
      score(run, ev, { cells: [] }, rows, cols);
      return true;
    }
  }
  return false;
}

function checkGoal(run, ev) {
  const f = run.level;
  champRage(run, ev);
  if (hisTwist(run, ev) && run.phase !== 'play') return true;
  if (f.score >= f.goal) champStop(run, ev);
  // Against the clock the goal ends the level at once.
  if (f.clock && !f.hit && f.score >= f.goal) {
    f.hit = true;
    // A close call here is the last tray of a set or the last 10 seconds.
    ev.push({ t: 'hit', spare: f.clock.left < TRAY_MS ? 0 : f.trayMax - f.trayNo, clock: true, left: f.clock.left });
    finish(run, ev);
    return true;
  }
  if (f.score >= f.goal * 2) {
    f.hit = true;
    f.superpop = true;
    ev.push({ t: 'superpop', spare: f.trayMax - f.trayNo });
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

/** Dizzy and the Spinning Top: the board turns, the way its map turns. */
function spinBoard(run, ev) {
  const f = run.level;
  const { cells, spin } = mapOf(run);
  const turned = emptyBoard(run);
  for (const i of cells) turned[spin[i]] = f.board[i];
  f.board = turned;
  if (f.cat >= 0) f.cat = spin[f.cat];
  if (f.x >= 0) f.x = spin[f.x];
  ev.push({ t: 'turn', cat: f.cat, x: f.x });
  settle(run, ev, { cells: [] }); // with a Super Magnet, a turned column can be a finished row
}

function bossTurn(run, ev) {
  const f = run.level;
  if (hasQuirk(run, 'leaky') && f.score > 0) {
    // Once the goal is reached it never leaks under it. It only ever takes: after tails on a
    // Coin Flip the score can be under the goal already, and it stays where it is.
    const floor = f.hit ? f.goal : 0;
    const score = Math.max(floor, Math.floor(f.score * 0.92));
    if (score < f.score) {
      ev.push({ t: 'cool', lost: f.score - score, score });
      f.score = score;
    }
  }
  if (hasQuirk(run, 'dizzy')) spinBoard(run, ev);
  if (hasQuirk(run, 'slimeball')) {
    const gaps = shuffle(run, 'fate', emptyCells(run)).slice(0, 2);
    for (const i of gaps) f.board[i] = { c: -1, g: null, k: 'slime', t: f.trayNo };
    if (gaps.length) {
      sprout(f, ev, 'slime', gaps);
      settle(run, ev, { cells: gaps }); // slime can finish a line
    }
  }
  // Watering Can: the score grows a little after every tray.
  if (hasTile(run, 'wateringcan') && f.score > 0) {
    const gain = Math.max(1, Math.round(f.score * 0.05));
    f.score += gain;
    run.stats.score = Math.max(run.stats.score, f.score);
    ev.push({ t: 'grow', gain, score: f.score, uid: uidOf(run, 'wateringcan') });
  }
}

// ================================================================ the last fight on a haunted map
//
// Someone else is playing. Each time you meet him (his meeting, `run.boss.meet`) he brings something new, from
// MEETINGS, and keeps everything he had: his turn and his handprint; then moving your blocks, and rewinding a tray;
// your crowns set on the board; the Swap button thrown away; Player 2's grey blocks; his hand on your tray, and the
// goal shaken back to half; the game in 3D, and a win that isn't one; slams and swapped blocks, and near the end he
// quits the run for you. After that there is the Prototype, where he uses all of it. Nothing stops any of it but the
// goal.

/** What is new in each meeting, on top of all the meetings before it. */
const MEETINGS = [
  null,
  ['myturn', 'handprint'],
  ['moveit', 'rewind'],
  ['crowns'],
  ['nobin'],
  ['player2'],
  ['hold', 'shake'],
  ['threed', 'fakewin'],
  ['slam', 'trayswap', 'ragequit'],
];
export const MEETING_COUNT = MEETINGS.length - 1;
const PRINT = 4; // the handprint covers 4 by 4 squares
const QUIT_AT = 0.9; // how near the goal he quits the run for you, the last time

/** His fight's quirks: 'his', then his tricks up to this meeting. The Prototype's change as it goes (protoTurn). */
function hisTricks(run) {
  if (run.proto) return ['his', 'proto'];
  const meet = clampN(run.boss.meet || 1, 1, MEETING_COUNT);
  return ['his', ...MEETINGS.slice(1, meet + 1).flat().filter((q) => q !== 'ragequit' || !run.quitted)];
}

/** Does he do this now? In the Prototype what he does changes every two minutes. */
const does = (run, q) => (run.level.proto ? run.level.proto.tricks.includes(q) : hasQuirk(run, q));

/**
 * From his second meeting on he works in rounds of four trays, so that his tricks never all land on one. Tray 2 starts
 * the first round: he takes things from you; on tray 3 he plays; on tray 4 he turns the board upside down; and on tray
 * 5 he rewinds tray 4. Which trays of a round a trick comes on, as the tray's number modulo 4. The more he has to do,
 * the more some give way, so a tray never has more than three (four on tray 2, as the game turns 3D).
 */
const ROUND = {
  crowns: () => [2], nobin: () => [2], hold: (has) => (has('slam') ? [2] : [2, 0]),
  myturn: (has) => (has('hold') ? [3] : [2, 3]), moveit: () => [3], player2: () => [3],
  slam: () => [0], handprint: () => [0], trayswap: () => [0],
  rewind: () => [1],
};
/** In his first meeting, and in the Prototype, where he does three things at a time, each trick has its own beat: every so many trays, and on which of them. */
const BEAT = {
  myturn: [2, 0], handprint: [3, 0], moveit: [2, 0], rewind: [4, 0], crowns: [3, 2], nobin: [3, 1], player2: [2, 0], hold: [2, 1], slam: [3, 0], trayswap: [3, 1],
};

/** Is this tray one that this trick of his comes on? */
function comes(run, q) {
  const t = run.level.trayNo;
  const has = (id) => does(run, id);
  if (t < 2 || !has(q)) return false;
  if (!run.proto && has('rewind')) return ROUND[q](has).includes(t % 4);
  const [every, on] = q === 'myturn' && !has('handprint') ? [3, 0] : BEAT[q];
  return t % every === on;
}

/** His tricks, as a tray is dealt. His hand comes down on the tray last. */
function stranger(run, ev) {
  if (!hasQuirk(run, 'his')) return;
  if (run.proto) protoTurn(run, ev);
  if (does(run, 'threed') && !run.level.threed && run.level.trayNo >= 2) threeD(run, ev);
  if (comes(run, 'crowns')) grabCrown(run, ev);
  if (comes(run, 'nobin')) noBin(run, ev);
  if (comes(run, 'myturn')) myTurn(run, ev);
  if (comes(run, 'moveit')) moveIt(run, ev);
  if (comes(run, 'player2')) player2(run, ev);
  if (comes(run, 'slam')) slam(run, ev);
  if (comes(run, 'handprint')) handprint(run, ev);
  if (comes(run, 'trayswap')) traySwap(run, ev);
  if (comes(run, 'hold')) holdTray(run, ev);
}

/** Does his remote rewind the tray before, instead of dealing this one? */
function rewinds(run) {
  const f = run.level;
  return !f.hit && comes(run, 'rewind') && f.rew?.no === f.trayNo - 1 && f.rew.tray.filter((id) => id != null).length >= 2;
}

/** What his remote goes back to: the board, the score, the clock and the tray as the tray was dealt. */
function keepTray(run) {
  const f = run.level;
  return { no: f.trayNo, left: f.clock?.left, board: f.board.map((cell) => cell && { ...cell }), score: f.score, combo: f.combo, grace: f.grace, misses: f.misses, tray: [...f.tray], need: f.need };
}

/** REW: the tray again, its blocks back, and the board, the score and the clock as they were. "i hope you remember where you put them." */
function rewTray(run, ev) {
  const f = run.level;
  const back = f.rew;
  f.rew = null;
  const ids = back.tray.filter((id) => id != null && pieceOf(run, id));
  f.used = f.used.filter((id) => !ids.includes(id));
  f.deck = f.deck.filter((id) => !ids.includes(id));
  for (const id of f.tray) if (id != null && !ids.includes(id)) toss(run, id);
  f.board = back.board.map((cell) => cell && { ...cell });
  // A crown that has come home since is back on the board as well. One you don't have any more leaves its space empty.
  f.board.forEach((cell, i) => {
    if (cell?.k !== 'crown') return;
    const tile = run.tiles.find((t) => t.uid === cell.uid);
    if (tile) Object.assign(tile, { grabbed: true, spot: i }); else f.board[i] = null;
  });
  Object.assign(f, { score: back.score, combo: back.combo, grace: back.grace, misses: back.misses });
  f.tray = back.tray.map((id) => (ids.includes(id) ? id : null));
  f.nested = [];
  f.need = Math.min(back.need, ids.length);
  f.step = 'place';
  tintTray(run);
  const was = f.clock?.left;
  if (back.left > was) Object.assign(f.clock, { left: back.left, stretch: back.left <= STRETCH_MS });
  ev.push({ t: 'rew', board: f.board.map((cell) => cell && { ...cell }), score: f.score, combo: f.combo, grace: f.grace, tray: [...f.tray], ...trays(f), was, left: f.clock?.left });
}

/** Your blocks on the board, as near as it can tell: squares side by side of one color, put down on the same tray. */
function blocksOn(run) {
  const f = run.level;
  const map = mapOf(run);
  const mine = (cell) => !!cell && cell.c >= 0 && !cell.k && !cell.p2 && !cell.hp;
  const seen = new Set();
  const out = [];
  for (const i of map.cells) {
    const cell = f.board[i];
    if (seen.has(i) || !mine(cell)) continue;
    const group = [i];
    seen.add(i);
    for (let k = 0; k < group.length; k++) {
      for (const j of map.beside[group[k]]) {
        const other = f.board[j];
        if (!seen.has(j) && mine(other) && other.c === cell.c && other.g === cell.g && other.t === cell.t) {
          seen.add(j);
          group.push(j);
        }
      }
    }
    out.push(group);
  }
  return out;
}

/** The shape of some squares: each one's row and column in the smallest box around them, in the same order. */
function relOf(cells) {
  const [r0, c0] = [Math.min(...cells.map(rowOf)), Math.min(...cells.map(colOf))];
  return cells.map((i) => [rowOf(i) - r0, colOf(i) - c0]);
}

const fullCount = (run, board) => { const { rows, cols } = fullLines(run, board); return rows.length + cols.length; };

/** Where squares in this shape fit without finishing a line: lists of spaces in the order of `rel`. */
function openSpots(run, rel) {
  const f = run.level;
  const { h, w, on } = mapOf(run);
  const [tall, wide] = [Math.max(...rel.map((p) => p[0])) + 1, Math.max(...rel.map((p) => p[1])) + 1];
  const shut = blocked(run);
  const before = fullCount(run, f.board);
  const spots = [];
  for (let r = 0; r + tall <= h; r++) {
    for (let c = 0; c + wide <= w; c++) {
      const cells = rel.map(([y, x]) => at(r + y, c + x));
      if (cells.some((i) => !on[i] || f.board[i] || shut.includes(i))) continue;
      const board = f.board.slice();
      for (const i of cells) board[i] = { c: 0 };
      if (fullCount(run, board) <= before) spots.push(cells);
    }
  }
  return spots;
}

/** The snuggest of those, against the edges and other squares. */
function snugSpots(run, rel) {
  const spots = openSpots(run, rel).map((cells) => [snug(run, cells), cells]);
  const best = Math.max(...spots.map(([n]) => n));
  return spots.filter(([n]) => n === best).map(([, cells]) => cells);
}

/** The shapes in the player's bag and tray, each with how much it matters: all together 1, and half of that for the tray. */
function shapesOf(run) {
  const much = new Map();
  const add = (list, share) => {
    const pieces = list.map((id) => pieceOf(run, id)).filter(Boolean);
    for (const { shape } of pieces) much.set(shape, (much.get(shape) || 0) + share / pieces.length);
  };
  add(run.bag.map((p) => p.id), 0.5);
  add(run.level.tray.filter((id) => id != null), 0.5);
  return [...much].map(([id, share]) => [SHAPES[id], share]);
}

/**
 * How good a board is for the player. `room`: the places it has for their blocks; the fewer are left, the more each
 * one is worth. `ragged`: the sides where a space and a square meet. `all`: those two together, and lines that are
 * nearly full, and gaps that only a single square fills.
 */
function comfort(run, shapes) {
  const { h, w, on, rows, cols, beside, cells } = mapOf(run);
  const { board } = run.level;
  const shut = blocked(run);
  const open = on.map((yes, i) => yes && !board[i] && !shut.includes(i));
  let [room, ragged, all] = [0, 0, 0];
  for (const [shape, share] of shapes) {
    let places = 0;
    for (let r = 0; r + shape.h <= h; r++) {
      for (let c = 0; c + shape.w <= w; c++) if (shape.cells.every(([y, x]) => open[at(r + y, c + x)])) places++;
    }
    room += share * Math.log2(1 + places);
  }
  for (const line of [...rows, ...cols]) all += (line.filter((i) => !open[i]).length / line.length) ** 2 * NEARLY;
  for (const i of cells) {
    if (!open[i]) continue;
    const next = beside[i].filter((j) => open[j]).length;
    ragged += beside[i].length - next;
    if (!next) all -= GAP;
  }
  return { room, ragged, all: all + room * ROOM - ragged * RAGGED };
}
const [ROOM, NEARLY, RAGGED, GAP] = [4, 2, 0.5, 1.5];
const BAD = 0.5; // how much worse the board has to be for a move to be a bad one
const NEARLY_WORST = 0.7;

/**
 * "i think that block would go better here": he lifts one of your blocks off the board and sets it down where it does
 * the most harm: always with less room for your blocks after it, and a more ragged board. The block is one of those
 * that can do nearly as much harm as any. It never finishes a line, and leaves at least one block of the tray a place
 * to go. If no move is a bad one, he leaves the board alone.
 */
function moveIt(run, ev) {
  const f = run.level;
  const old = f.board;
  const shapes = shapesOf(run);
  const before = comfort(run, shapes);
  const stuck = isStuck(run);
  const moves = [];
  for (const from of blocksOn(run).filter((g) => g.length >= 2)) {
    const bare = old.slice();
    for (const i of from) bare[i] = null;
    f.board = bare;
    let harm = BAD;
    let boards = [];
    for (const to of openSpots(run, relOf(from))) {
      const board = bare.slice();
      from.forEach((i, k) => { board[to[k]] = old[i]; });
      f.board = board;
      const now = comfort(run, shapes);
      const n = before.all - now.all;
      if (n < harm - 1e-9 || now.room >= before.room - 1e-9 || now.ragged <= before.ragged || (!stuck && isStuck(run))) continue;
      if (n > harm + 1e-9) { harm = n; boards = []; }
      boards.push([to, board]);
    }
    if (boards.length) moves.push({ harm, from, boards });
  }
  f.board = old;
  if (!moves.length) return false;
  const most = Math.max(...moves.map((m) => m.harm));
  const { from, boards } = pick(run, 'fate', moves.filter((m) => m.harm >= most * NEARLY_WORST));
  const [to, board] = pick(run, 'fate', boards);
  f.board = board;
  ev.push({ t: 'moveit', from, to, cells: from.map((i) => ({ ...old[i] })) });
  return true;
}

/** He takes one of your crowns off the shelf and sets it on the board as a square. Clear its line and it comes back. He holds one at a time. */
function grabCrown(run, ev) {
  const f = run.level;
  if (run.tiles.some((t) => t.grabbed)) return false;
  const mine = activeTiles(run);
  const shut = blocked(run);
  const before = fullCount(run, f.board);
  const gaps = mapOf(run).cells.filter((i) => {
    if (f.board[i] || shut.includes(i)) return false;
    const board = f.board.slice();
    board[i] = { c: 0 };
    return fullCount(run, board) === before;
  });
  if (!mine.length || !gaps.length) return false;
  const tile = pick(run, 'fate', mine);
  const i = pick(run, 'fate', gaps);
  tile.grabbed = true;
  tile.spot = i;
  f.board[i] = { c: -1, g: null, k: 'crown', uid: tile.uid, t: f.trayNo };
  ev.push({ t: 'crowngrab', uid: tile.uid, id: tile.id, i });
  return true;
}

/** A crown he set on the board comes back once its square is gone, whatever took it. */
function crownsHome(run, ev) {
  const f = run.level;
  for (const tile of run.tiles) {
    if (!tile.grabbed) continue;
    const i = f.board.findIndex((cell) => cell?.k === 'crown' && cell.uid === tile.uid);
    if (i >= 0) { tile.spot = i; continue; }
    ev.push({ t: 'crownback', uid: tile.uid, id: tile.id, i: tile.spot ?? -1 });
    delete tile.grabbed;
    delete tile.spot;
  }
}

/** He throws the Swap button away, for this tray. */
function noBin(run, ev) {
  const f = run.level;
  if (f.binned === f.trayNo || (f.swaps <= 0 && !hasTile(run, 'coinslot') && !hasTile(run, 'forklift'))) return false;
  f.binned = f.trayNo;
  ev.push({ t: 'binned' });
  return true;
}

/** Player 2 has joined: a grey block of his own, put down snug. Its squares take points off a clear instead of adding them. */
const PLAYER2 = ['h2', 'v2', 'h3', 'v3', 'c1', 'c2', 'c3', 'c4', 'q2', 't1', 'l1', 'j2'];
function player2(run, ev) {
  const f = run.level;
  for (const id of shuffle(run, 'fate', PLAYER2)) {
    const spots = snugSpots(run, SHAPES[id].cells);
    if (!spots.length) continue;
    const cells = pick(run, 'fate', spots);
    for (const i of cells) f.board[i] = { c: -1, g: null, p2: true, t: f.trayNo };
    ev.push({ t: 'player2', cells, shape: id });
    return true;
  }
  return false;
}

/** His hand on your tray: you get its blocks one at a time, left to right. */
function holdTray(run, ev) {
  const f = run.level;
  if (f.tray.filter((id) => id != null).length < 2) return false;
  f.hold = f.trayNo;
  ev.push({ t: 'hold' });
  return true;
}

/** He slams one side of the board, and every square slides away from it as far as it can. Lines it finishes pop. */
function slam(run, ev) {
  const f = run.level;
  for (const side of shuffle(run, 'fate', ['left', 'right', 'top', 'bottom'])) {
    const moves = slide(run, side);
    if (moves.length < 3) continue;
    const old = f.board;
    const board = old.slice();
    for (const [from] of moves) board[from] = null;
    for (const [from, to] of moves) board[to] = old[from];
    f.board = board;
    ev.push({ t: 'slam', side, moves });
    settle(run, ev, { cells: [] });
    crownsHome(run, ev);
    return true;
  }
  return false;
}

/** Where every square goes when the board is slammed on this side: a list of [from, to]. Slammed on the right, they go left. */
function slide(run, side) {
  const map = mapOf(run);
  const { board } = run.level;
  const shut = new Set(blocked(run));
  const toStart = side === 'right' || side === 'bottom';
  const moves = [];
  for (const line of side === 'left' || side === 'right' ? map.rows : map.cols) {
    const room = line.filter((i) => !shut.has(i));
    const full = room.filter((i) => board[i]);
    const land = toStart ? room.slice(0, full.length) : room.slice(room.length - full.length);
    full.forEach((from, k) => { if (land[k] !== from) moves.push([from, land[k]]); });
  }
  return moves;
}

/** "i didn't like that one": he swaps a block of the new tray for another one from the bag. */
function traySwap(run, ev) {
  const f = run.level;
  const slots = f.tray.map((id, slot) => (id == null ? -1 : slot)).filter((slot) => slot >= 0);
  if (!slots.length) return false;
  const slot = pick(run, 'fate', slots);
  const old = f.tray[slot];
  const was = pieceOf(run, old).shape;
  const pool = [...f.deck, ...f.used].filter((id) => pieceOf(run, id) && pieceOf(run, id).shape !== was);
  if (!pool.length) return false;
  const id = pick(run, 'fate', pool);
  f.deck = f.deck.filter((x) => x !== id);
  f.used = f.used.filter((x) => x !== id);
  toss(run, old);
  f.tray[slot] = id;
  tintTray(run);
  ev.push({ t: 'tswap', slot, id, old });
  return true;
}

/** "the game needs an update": 3D from here on. Only the look changes. */
function threeD(run, ev, on = true) {
  run.level.threed = on;
  ev.push({ t: 'threed', on });
}

/**
 * What he does as the score nears the goal, each once a fight: from meeting 6 on he shakes it back to half, from meeting
 * 7 on he puts on a win that isn't one and a round 2, and in meeting 8 he quits the run for you. True if he did something.
 */
function hisTwist(run, ev) {
  const f = run.level;
  if (!f.clock || f.hit || !hasQuirk(run, 'his')) return false;
  if (hasQuirk(run, 'ragequit') && !f.quit && f.score >= f.goal * QUIT_AT) {
    f.quit = true;
    run.phase = 'over';
    run.stats.score = Math.max(run.stats.score, f.score);
    returnTiles(run);
    untintAll(run);
    dropTemps(run);
    ev.push({ t: 'ragequit' });
    return true;
  }
  // The shake waits for the goal, unless something else happens there: then it comes at 70% of the way.
  const shakes = run.proto || hasQuirk(run, 'shake');
  if (shakes && !f.shaken && f.score >= f.goal * (run.proto || hasQuirk(run, 'fakewin') ? 0.7 : 1)) {
    const was = f.clock.left;
    f.shaken = true;
    f.score = Math.floor(f.goal / 2);
    if (!run.proto) f.clock.left = Math.max(was, Math.round(f.clock.total / 2));
    f.clock.stretch = f.clock.left <= STRETCH_MS;
    f.rew = null;
    ev.push({ t: 'shake', score: f.score, was, left: f.clock.left });
    return true;
  }
  if (f.score >= f.goal && hasQuirk(run, 'fakewin') && !f.round2) {
    const was = f.clock.left;
    f.round2 = true;
    Object.assign(f, { score: 0, combo: 0, grace: graceSize(run) });
    f.clock.left = f.clock.total;
    f.clock.stretch = false;
    // A whole set of trays, and what is left of this one is the first of them.
    allTrays(run, f.step === 'place' && f.need > 0 && f.tray.some((id) => id != null) ? 1 : 0);
    ev.push({ t: 'fakewin', was, left: f.clock.left, ...trays(f), swaps: f.swaps });
    return true;
  }
  return false;
}

// ---- the Prototype
//
// A ninth board that looks just like Classic. No tokens, crowns, boosters, swaps or shops: one fight against him, 20
// minutes long, with everything he has. Every 2 minutes he changes what he does: three of his own tricks, or a
// champion's moves, stolen, on the champion's own board.

export const PROTO_GOAL = 25000;
const ACT_MS = 120000;
const PROTO_TRICKS = ['myturn', 'handprint', 'moveit', 'rewind', 'player2', 'hold', 'slam', 'trayswap', 'threed'];
/** The moves he can steal from each champion: the ones that work with nothing on the shelf. */
const STEALS = {
  king: ['guards', 'knighted', 'decree'], rivet: ['newfloor', 'girder', 'cement'], mouse: ['nibble', 'sugar', 'crumbs'],
  sweetheart: ['heartbeat', 'holdhand', 'candy'], stoplight: ['redlight', 'traffic', 'roadblock'],
  twins: ['turns', 'paintfight', 'fort'], mochi: ['catnap', 'knock', 'hairballs'], bandit: ['spin', 'leadcoins', 'hotstreak'],
};

/** Which act of the Prototype it is: one every two minutes, his own and a champion's in turn. */
function protoTurn(run, ev) {
  const f = run.level;
  const p = f.proto;
  const act = Math.floor((f.clock.total - f.clock.left) / ACT_MS) + p.skew;
  if (act > p.act) nextAct(run, ev, act); // his remote can turn the clock back, but not to the act before
}

function nextAct(run, ev, act) {
  const f = run.level;
  const p = f.proto;
  p.act = act;
  if (f.champ) {
    champStop(run, ev, true);
    f.champ = null;
    ev.push({ t: 'unsteal' });
  }
  if (act % 2 === 1) {
    // A champion's moves, on its own board, with its sky behind it.
    const left = Object.keys(STEALS).filter((id) => !p.stolen.includes(id));
    const id = pick(run, 'fate', left.length ? left : Object.keys(STEALS));
    p.stolen.push(id);
    remap(run, ev, CHAMP[id].map);
    p.tricks = ['myturn'];
    if (f.threed) threeD(run, ev, false);
    f.champ = newChamp(run, [...STEALS[id]]);
    ev.push({ t: 'steal', champ: id, moves: [...f.champ.moves], map: run.map });
    champSetup(run);
    champStart(run, ev);
  } else {
    remap(run, ev, 'prototype');
    p.tricks = some(run, act === 0 ? PROTO_TRICKS.filter((q) => q !== 'threed') : PROTO_TRICKS, 3);
    if (!!f.threed !== p.tricks.includes('threed')) threeD(run, ev, p.tricks.includes('threed'));
    ev.push({ t: 'tricks', tricks: [...p.tricks] });
  }
}

/** The Prototype changes boards: what was on the old one glitches away. */
function remap(run, ev, id) {
  const f = run.level;
  if (run.map === id || !MAP[id]) return;
  const gone = mapOf(run).cells.filter((i) => f.board[i]);
  run.map = id;
  f.board = emptyBoard(run);
  Object.assign(f, { print: null, cat: -1, x: -1, waiting: 0, rew: null });
  ev.push({ t: 'remap', map: id, gone });
}

/**
 * He plays one of the tray's blocks: somewhere it fits snugly, against the edges and the squares already
 * there, and never where it would finish a line. He leaves at least one block for the player. True if he played.
 */
function myTurn(run, ev) {
  const f = run.level;
  const slots = f.tray.map((id, slot) => (id == null ? -1 : slot)).filter((slot) => slot >= 0);
  if (slots.length < 2 || f.need < 2) return false;
  const { h, w } = mapOf(run);
  const full = (board) => { const { rows, cols } = fullLines(run, board); return rows.length + cols.length; };
  const before = full(f.board);
  for (const slot of shuffle(run, 'fate', slots)) {
    const piece = pieceOf(run, f.tray[slot]);
    const shape = SHAPES[piece.shape];
    let best = -1;
    let spots = [];
    for (let r = 0; r + shape.h <= h; r++) {
      for (let c = 0; c + shape.w <= w; c++) {
        if (!fits(run, shape, r, c, false)) continue;
        const cells = shape.cells.map(([y, x]) => at(r + y, c + x));
        const board = f.board.slice();
        for (const i of cells) board[i] = { c: piece.color };
        if (full(board) > before) continue;
        const n = snug(run, cells);
        if (n > best) { best = n; spots = []; }
        if (n === best) spots.push(cells);
      }
    }
    if (!spots.length) continue;
    const cells = pick(run, 'fate', spots);
    const { color, effect } = piece;
    for (const i of cells) f.board[i] = { c: color, g: effect, t: f.trayNo };
    f.tray[slot] = null;
    f.need--;
    toss(run, piece.id);
    ev.push({ t: 'myturn', slot, cells, color, effect });
    return true;
  }
  return false;
}


/** How many sides of these squares touch the edge of the board or a square already on it. */
function snug(run, cells) {
  const { w, on } = mapOf(run);
  const { board } = run.level;
  const mine = new Set(cells);
  let n = 0;
  for (const i of cells) {
    for (const [dy, dx] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [y, x] = [rowOf(i) + dy, colOf(i) + dx];
      const j = at(y, x);
      if (y < 0 || x < 0 || x >= w || !on[j]) n++;
      else if (!mine.has(j) && board[j]) n++;
    }
  }
  return n;
}

/** A handprint over the busiest 4 by 4 corner of the board, for this tray and the next. */
function handprint(run, ev) {
  const f = run.level;
  const { h, w, on } = mapOf(run);
  let best = -1;
  let spots = [];
  for (let r = 0; r + PRINT <= h; r++) {
    for (let c = 0; c + PRINT <= w; c++) {
      let [room, used] = [0, 0];
      for (let y = 0; y < PRINT; y++) {
        for (let x = 0; x < PRINT; x++) {
          const i = at(r + y, c + x);
          if (on[i]) { room++; if (f.board[i]) used++; }
        }
      }
      if (room * 2 < PRINT * PRINT) continue; // mostly off the board
      if (used > best) { best = used; spots = []; }
      if (used === best) spots.push(at(r, c));
    }
  }
  if (!spots.length) return false;
  f.print = { at: pick(run, 'fate', spots), size: PRINT, until: f.trayNo + 1 };
  ev.push({ t: 'print', ...f.print });
  return true;
}

/** Tells the interface that squares appeared on their own. `uid` is the crown that did it. */
function sprout(f, ev, kind, cells, uid) {
  ev.push({ t: 'sprout', kind, cells, colors: cells.map((i) => f.board[i].c), uid });
}

const emptyCells = (run) => mapOf(run).cells.filter((i) => !run.level.board[i]);

// ================================================================ the champions: the last fight of a run
//
// Every map has a champion of its own for the last fight (6-3), with one move for each token the run is played with
// (see champs.js). A move that comes back every few trays is planned a tray ahead, so the screen can warn
// about it, and no more than two of those land on the same tray. The moment the goal is reached,
// everything a champion does stops, and whatever it took comes back.

const NAP = 3;             // Mochi naps on 3 by 3 squares
const ARMS = ['top', 'right', 'bottom', 'left'];
// The tricks Bandit's reels land on: the bosses whose tricks work from one tray to the next.
const REELS = ['sticky', 'slimeball', 'thief', 'peekaboo', 'dizzy', 'bigshot', 'frame', 'leaky', 'taxman', 'judge', 'pooper', 'lock'];
// The Blockprints that can take a coffee break: the ones that still matter in the middle of a level.
const BREAKS = ['turbo', 'heavy', 'keeper', 'payday', 'extratray', 'swapper'];

// Hot Streak: lines on this many trays in a row, and the reels spin again.
const HOT_TRAYS = 3;

/** The moves that come back: the first tray they can come on, and every how many trays. */
const TIMED = {
  decree: [3, () => 4], guards: [2, (c) => (c.rage ? 1 : 2)], knighted: [4, () => 3],
  newfloor: [3, (c) => (c.rage ? 2 : 3)], girder: [2, () => 2], cement: [4, () => 3],
  nibble: [2, (c) => (c.rage ? 1 : 2)], door: [3, () => 4], sugar: [3, () => 3],
  holdhand: [3, () => 3], bemine: [2, () => 3], candy: [4, () => 3],
  traffic: [2, () => 2], roadblock: [3, () => 4],
  paintfight: [3, (c) => (c.rage ? 1 : 3)], fort: [4, () => 4],
  knock: [2, (c) => (c.rage ? 1 : 2)], catnap: [3, (c) => (c.rage ? 1 : 3)], iffits: [1, () => 5], hairballs: [4, () => 3],
  spin: [2, () => 2], cashout: [3, () => 3], leadcoins: [4, () => 3],
};

/** The champion of this level while it is still fighting, or null. */
export const champOf = (run) => (run.level?.champ && !run.level.champ.done ? run.level.champ : null);
const knows = (c, id) => !!c && c.moves.includes(id);
/** The blocks the champion is holding on to, by tray slot. */
export const champHeld = (run) => champOf(run)?.held || [];

const zoneCache = new Map();
/** The places on a map that champions care about. */
export function zonesOf(map) {
  if (zoneCache.has(map.id)) return zoneCache.get(map.id);
  const broken = (line, along) => line.some((i, k) => k > 0 && along(i) !== along(line[k - 1]) + 1);
  const jumping = (lines, along) => lines.map((line, k) => (broken(line, along) ? k : -1)).filter((k) => k >= 0);
  const full = (lines, n) => lines.map((line, k) => (line.length === n ? k : -1)).filter((k) => k >= 0);
  const across = full(map.rows, map.w);
  const down = full(map.cols, map.h);
  const inBand = (i) => across.includes(rowOf(i));
  const mid = Math.floor(map.h / 2);
  const both = (c) => map.on[at(mid - 1, c)] && map.on[at(mid, c)];
  const z = {
    hole: map.holes[0] || null,
    // Lines that jump over a hole, as the Donut's do.
    jumps: { rows: jumping(map.rows, colOf), cols: jumping(map.cols, rowOf) },
    quarters: [0, 1, 2, 3].map((q) => map.cells.filter((i) => (rowOf(i) < map.h / 2 ? 0 : 2) + (colOf(i) < map.w / 2 ? 0 : 1) === q)),
    // The Crossroads: where its two bands cross, its four arms, and its roads.
    middle: new Set(map.cells.filter((i) => inBand(i) && down.includes(colOf(i)))),
    arms: {
      top: map.cells.filter((i) => rowOf(i) < Math.min(...across)),
      bottom: map.cells.filter((i) => rowOf(i) > Math.max(...across)),
      left: map.cells.filter((i) => inBand(i) && colOf(i) < Math.min(...down)),
      right: map.cells.filter((i) => inBand(i) && colOf(i) > Math.max(...down)),
    },
    roads: [...across.map((n) => ({ kind: 'rows', n })), ...down.map((n) => ({ kind: 'cols', n }))],
    // Zigzag: the squares where its two halves meet.
    seam: map.cells.filter((i) => (rowOf(i) === mid - 1 || rowOf(i) === mid) && both(colOf(i))),
  };
  zoneCache.set(map.id, z);
  return z;
}

/** The squares Mochi covers when he naps with his top-left corner at `i`. */
export function napCells(i) {
  const out = [];
  for (let y = 0; y < NAP; y++) for (let x = 0; x < NAP; x++) out.push(at(rowOf(i) + y, colOf(i) + x));
  return out;
}

function newChamp(run, moves = null) {
  const def = CHAMP_OF_MAP[run.map] || CHAMP_OF_MAP.classic;
  return {
    id: def.id,
    moves: moves || def.moves.slice(0, movesWith(run.difficulty)), // or the ones he stole, in the Prototype
    next: {}, plan: [], rage: false, done: false, blocked: [],
    guards: [], cage: null, freed: null, coffee: null, nap: null, stretch: null,
    lights: 0, red: [], door: 0, way: null, nextWay: null, paid: 0,
    held: [], holdAll: false, owed: 0, away: [], ban: null, beat: true, turn: 'spark', flip: 0, keep: null, love: [],
    spun: [], wild: false, cleared: -1, hot: 0,
  };
}
const clampN = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

/** Squares nothing can be placed on: guards, a napping cat, red arms, a stretch. */
function reblock(run) {
  const c = run.level.champ;
  const map = mapOf(run);
  const z = zonesOf(map);
  const cells = new Set(c.guards);
  if (c.nap != null) for (const i of napCells(c.nap)) cells.add(i);
  for (const arm of c.red) for (const i of z.arms[arm]) cells.add(i);
  if (c.stretch) for (const i of [...map.rows[c.stretch.row], ...map.cols[c.stretch.col]]) cells.add(i);
  c.blocked = [...cells].filter((i) => map.on[i]);
}
const blocked = (run) => champOf(run)?.blocked || [];
/** Empty squares the champion can drop things on. */
const freeCells = (run) => { const shut = blocked(run); return emptyCells(run).filter((i) => !shut.includes(i)); };
/** Squares of the player's: colored, not stone or slime. */
const plainCells = (run) => mapOf(run).cells.filter((i) => { const cell = run.level.board[i]; return cell && cell.c >= 0 && !cell.k; });
const some = (run, list, n) => shuffle(run, 'fate', list).slice(0, n);
const favourite = (run) => (Object.entries(run.stats.plays).sort((a, b) => b[1] - a[1])[0] || ['single'])[0];

/** Mark a crown as put out of work by the champion, and back. */
function benched(run, uid, why) {
  const tile = run.tiles.find((t) => t.uid === uid);
  if (tile) tile.off = why;
}
function unbenched(run, uid, why) {
  const tile = run.tiles.find((t) => t.uid === uid);
  if (tile && tile.off === why) delete tile.off;
}
const workingCrowns = (run) => run.tiles.filter((t) => !t.lent && !t.off);
/** Puts a crown back to work. A Claw Machine the player switched off (`off` is true) stays off until they switch it on. */
function wakeUp(tile) {
  if (tile.off !== true) delete tile.off;
}
const newest = (list) => list.reduce((a, b) => (b.uid > a.uid ? b : a));

/** The champion sets things up before the first tray. Blockprints on a break count before trays and swaps do. */
function champSetup(run) {
  const c = run.level.champ;
  if (!c || c.done || !knows(c, 'coffee')) return;
  const mine = Object.keys(run.powers).filter((id) => run.powers[id] > 0 && BREAKS.includes(id));
  if (mine.length) c.coffee = { power: mine[mine.length - 1] };
}

function champStart(run, ev) {
  const c = champOf(run);
  if (!c) return;
  for (const m of c.moves) if (TIMED[m]) c.next[m] = TIMED[m][0];
  c.lights = rollInt(run, 'fate', 4);
  ev.push({ t: 'champStart', moves: c.moves });
  if (knows(c, 'coffee')) {
    if (!c.coffee && workingCrowns(run).length) {
      const tile = newest(workingCrowns(run));
      c.coffee = { uid: tile.uid };
      benched(run, tile.uid, 'coffee');
    }
    if (c.coffee) ev.push({ t: 'champCoffee', on: true, ...c.coffee });
  }
  if (knows(c, 'guards')) addGuard(run, ev);
  if (knows(c, 'catnap')) nap(run, ev, napSpot(run));
  if (knows(c, 'confiscate')) cage(run, ev);
  if (knows(c, 'stash')) steal(run, ev, 'stash', 0);
  if (knows(c, 'finders')) {
    const [spark, splash] = some(run, workingCrowns(run), 2).map((t) => t.uid);
    if (spark) { c.keep = { spark, splash: splash ?? null }; ev.push({ t: 'champKeep', ...c.keep }); }
  }
  champPlan(run, ev);
}

/** At the start of every tray, after it is dealt: what wears off, what happens every tray, and what was planned. */
function champTurn(run, ev) {
  const c = champOf(run);
  const f = run.level;
  if (!c || f.hit) return;
  const t = f.trayNo;
  if (c.ban && t > c.ban.until) { c.ban = null; ev.push({ t: 'champBan', pattern: null }); }
  if (c.door && t > c.door) { c.door = 0; ev.push({ t: 'champDoor', shut: false }); }
  if (c.way || c.nextWay) {
    c.way = c.nextWay;
    c.nextWay = null;
    ev.push({ t: 'champOneWay', no: c.way, next: null });
  }
  const over = c.love.filter((l) => t > l.until);
  if (over.length) {
    c.love = c.love.filter((l) => t <= l.until);
    for (const l of over) unbenched(run, l.uid, 'love');
    ev.push({ t: 'champLove', uids: over.map((l) => l.uid), on: false });
  }
  for (const a of c.away.filter((x) => x.back && t >= x.back)) giveBack(run, ev, a);
  const stale = c.spun.filter((s) => t > s.until);
  if (stale.length) unspin(run, ev, stale);
  if (c.held.length) { c.held = []; c.owed = 0; ev.push({ t: 'champHold', slots: [] }); }

  if (knows(c, 'redlight')) lights(run, ev);
  if (knows(c, 'heartbeat')) { c.beat = (t - 1) % (c.rage ? 3 : 2) === 0; ev.push({ t: 'champBeat', beat: c.beat }); }
  if (knows(c, 'turns')) setTurn(run, ev, (t + c.flip) % 2 ? 'spark' : 'splash');

  const now = c.plan.filter((a) => a.at === t);
  c.plan = c.plan.filter((a) => a.at !== t);
  for (const a of now) if (!f.hit) ACT[a.m](run, ev, a);
  champPlan(run, ev);
}

/** Plans the next tray: at most two of the moves that come back, the last tray's big move, and a warning. */
function champPlan(run, ev) {
  const c = champOf(run);
  const f = run.level;
  if (!c) return;
  const next = f.trayNo + 1;
  if (f.clock || next <= f.trayMax) {
    let n = 0;
    for (const m of c.moves) {
      if (!TIMED[m] || c.next[m] > next) continue;
      const aim = n < 2 ? (AIM[m] ? AIM[m](run, next) : {}) : null;
      if (!aim) { c.next[m] = next + 1; continue; }
      c.plan.push({ m, at: next, ...aim });
      c.next[m] = next + TIMED[m][1](c);
      n++;
    }
    // The big move of the last tray. Against the clock: the first tray of the last 30 seconds.
    if (f.clock ? f.clock.stretch && !c.finale : next === f.trayMax) {
      c.finale = true;
      for (const m of c.moves) if (FINALES.has(m)) c.plan.push({ m, at: next, ...(AIM[m] ? AIM[m](run, next) || {} : {}) });
    }
  }
  warn(run, ev);
}

function warn(run, ev) {
  const c = champOf(run);
  ev.push({ t: 'champWarn', plan: c.plan.map((a) => ({ ...a })), yellow: knows(c, 'redlight') ? armsAt(run, run.level.trayNo + 1) : [] });
}

/** At half the goal the champion gets angry: its Orange move wakes up. */
function champRage(run, ev) {
  const c = champOf(run);
  const f = run.level;
  if (!c || c.rage || f.hit || f.score * 2 < f.goal || !c.moves.some((m) => RAGES.has(m))) return;
  c.rage = true;
  for (const m of c.moves) {
    if (TIMED[m] && TIMED[m][1]({ rage: true }) < TIMED[m][1]({ rage: false })) c.next[m] = Math.min(c.next[m], f.trayNo + 2);
  }
  ev.push({ t: 'champRage' });
  if (knows(c, 'longlive')) addGuard(run, ev);
  if (knows(c, 'rushhour')) lights(run, ev);
}

/** The goal is reached: the champion gives up and gives back everything it took. */
function champStop(run, ev, quiet = false) {
  const f = run.level;
  const c = f?.champ;
  if (!c || c.done) return;
  if (c.coffee) endCoffee(run, quiet ? [] : ev);
  for (const a of [...c.away]) giveBack(run, quiet ? [] : ev, a);
  if (c.spun.length) unspin(run, quiet ? [] : ev, [...c.spun]);
  for (const tile of run.tiles) wakeUp(tile);
  f.need += c.owed; // the blocks she was holding can be played again
  Object.assign(c, { done: true, plan: [], guards: [], nap: null, red: [], stretch: null, door: 0, way: null, nextWay: null, held: [], owed: 0, ban: null, cage: null, love: [], blocked: [], wild: false });
  if (!quiet) ev.push({ t: 'champStop' });
}

// ---- what the champion does to a score

/** The color that scores nothing this tray: the twin whose turn it isn't. */
const twinColor = (run) => { const c = champOf(run); return knows(c, 'turns') ? (c.turn === 'spark' ? BLUE : RED) : null; };

/** A banned pattern scores nothing, and a clear between heartbeats scores half. */
function champCut(run, pattern) {
  const c = champOf(run);
  if (!c) return null;
  if (c.ban?.pattern === pattern) return { times: 0, name: 'Royal Decree', text: '×0' };
  if (knows(c, 'heartbeat') && !c.beat) return { times: 0.5, name: 'Between beats', text: '×½' };
  return null;
}

/** Lines that can't clear: the Donut's door shut, a one-way street, a cat's stretch. */
function champShut(run, lines, n) {
  const c = champOf(run);
  if (!c) return false;
  const map = mapOf(run);
  const kind = lines === map.rows ? 'rows' : 'cols';
  if (c.door && zonesOf(map).jumps[kind].includes(n)) return true;
  if (c.way === kind) return true;
  return !!c.stretch && c.stretch[kind === 'rows' ? 'row' : 'col'] === n;
}

/** After a clear. `cells`: the squares of every cleared line. Reactions wait while the champion's own move is settling. */
function champCleared(run, ev, { rows, cols, cells, lines }) {
  const c = champOf(run);
  const f = run.level;
  if (!c) return;
  const z = zonesOf(mapOf(run));
  if (c.cage && cells.has(c.cage.at)) {
    unbenched(run, c.cage.uid, 'cage');
    c.freed = c.cage.uid;
    ev.push({ t: 'champFree', uid: c.cage.uid, at: c.cage.at });
    c.cage = null;
  }
  if (c.coffee && lines >= 2) endCoffee(run, ev);
  const stash = c.away.find((a) => a.why === 'stash');
  if (stash && (rows.some((n) => z.jumps.rows.includes(n)) || cols.some((n) => z.jumps.cols.includes(n)))) giveBack(run, ev, stash);
  if (c.held.length) letGo(run, ev, c.holdAll ? c.held : c.held.slice(0, lines));
  if (c.quiet || f.score >= f.goal) return;
  if (knows(c, 'tears') && lines >= 3) drops(run, ev, 'tear', some(run, freeCells(run), 2));
  if (knows(c, 'oneway') && (f.clock || f.trayNo < f.trayMax)) {
    const no = rows.length && !cols.length ? 'rows' : cols.length && !rows.length ? 'cols' : null;
    if (no && no !== c.nextWay) {
      c.nextWay = no;
      ev.push({ t: 'champOneWay', no: c.way, next: no });
    }
  }
  if (knows(c, 'hotstreak')) {
    if (c.cleared !== f.trayNo) c.hot = c.cleared === f.trayNo - 1 ? (c.hot ?? 1) + 1 : 1;
    c.cleared = f.trayNo;
    if (c.hot >= HOT_TRAYS) {
      c.hot = 0; // the next streak starts with the next tray
      ev.push({ t: 'champSay', move: 'hotstreak' });
      spinIn(run, ev, reels(run, c.rage && knows(c, 'loaded') ? 2 : 1), f.trayNo + 1);
    }
  }
}

/** After a block is placed and its lines have cleared. `before`: how many clears the level had before it. */
function champPlaced(run, ev, cells, before) {
  const c = champOf(run);
  const f = run.level;
  if (!c || f.score >= f.goal) return;
  const map = mapOf(run);
  if (knows(c, 'crumbs') && f.clears === before) {
    const near = [...new Set(cells.flatMap((i) => map.beside[i]))];
    const spot = some(run, freeCells(run).filter((i) => near.includes(i)), 1);
    if (spot.length) drops(run, ev, 'crumb', spot);
  }
  if (knows(c, 'donttouch') && c.nap != null) {
    const bed = napCells(c.nap);
    const left = cells.filter((i) => f.board[i] && !f.board[i].k);
    if (left.length && cells.some((i) => map.beside[i].some((n) => bed.includes(n)))) eat(run, ev, some(run, left, 1), 'paw');
  }
  if (knows(c, 'wreck') && !c.plan.some((a) => a.m === 'wreck') && (f.clock || f.trayNo < f.trayMax) && map.cells.some((i) => rowOf(i) < 3 && f.board[i])) {
    c.plan.push({ m: 'wreck', at: f.trayNo + 1 });
    ev.push({ t: 'champSay', move: 'wreck' });
    warn(run, ev);
  }
  if (c.wild) {
    unspin(run, ev, [...c.spun]);
    spinIn(run, ev, reels(run, 1), lastTray(run));
  }
}

/**
 * Sweetheart holds blocks in the tray. A held block isn't needed to end the tray: if no line frees it,
 * she keeps it. `all`: one clear frees every held block, not just one.
 */
function hold(run, ev, slots, all) {
  const c = champOf(run);
  const f = run.level;
  const free = f.tray.filter((id, s) => id != null && !slots.includes(s)).length;
  const need = Math.min(f.need, free);
  c.owed += f.need - need;
  f.need = need;
  c.held = slots;
  c.holdAll = all;
  ev.push({ t: 'champHold', slots: [...slots], m: all ? 'holdhand' : 'dontgo' });
}
function letGo(run, ev, slots) {
  const c = champOf(run);
  const f = run.level;
  c.held = c.held.filter((s) => !slots.includes(s));
  const back = Math.min(c.owed, slots.length);
  c.owed -= back;
  f.need += back;
  ev.push({ t: 'champHold', slots: [...c.held], freed: slots });
}

/** Kept for a Toll Booth: the middle of the Crossroads costs a coin, once a tray. */
const tollDue = (run) => { const c = champOf(run); return knows(c, 'toll') && c.paid !== run.level.trayNo; };
/** Squares nothing can be placed on right now: for the screen and the bots. */
export function champBlocked(run) {
  const shut = [...blocked(run)];
  if (tollDue(run) && run.coins < 1) shut.push(...zonesOf(mapOf(run)).middle);
  return shut;
}
/** The middle squares cost a coin now (a Toll Booth that hasn't been paid this tray). */
export const tollNow = (run) => (tollDue(run) ? [...zonesOf(mapOf(run)).middle] : []);
/** The arms of the Crossroads that glow yellow: red next tray. */
export const champYellow = (run) => (knows(champOf(run), 'redlight') ? armsAt(run, run.level.trayNo + 1) : []);

// ---- what the champion does to the board

/** Squares that appear, with no score in them: concrete, girders, crumbs, tears. Then any full lines pop. */
function drops(run, ev, kind, cells) {
  const f = run.level;
  if (!cells.length) return;
  for (const i of cells) f.board[i] = { c: -1, g: null, k: kind, t: f.trayNo };
  sprout(f, ev, kind, cells);
  quietly(run, ev, cells);
}
/** Stones of the champion's own kind. */
function stones(run, ev, cells, skin) {
  const f = run.level;
  if (!cells.length) return;
  for (const i of cells) f.board[i] = { c: -1, g: null, k: 'stone', hp: 2, t: f.trayNo, s: skin };
  ev.push({ t: 'sprout', kind: 'stone', cells, colors: cells.map(() => -1), skin });
  quietly(run, ev, cells);
}
/** Squares eaten, swatted or knocked off: gone, with no score. */
function eat(run, ev, cells, how) {
  const f = run.level;
  const gone = cells.filter((i) => f.board[i]);
  if (!gone.length) return;
  for (const i of gone) f.board[i] = null;
  ev.push({ t: 'champEat', cells: gone, how });
  recount(run);
}
/** Full lines pop, but the champion doesn't react to what its own move cleared. */
function quietly(run, ev, cells) {
  const c = run.level.champ;
  c.quiet = true;
  settle(run, ev, { cells });
  c.quiet = false;
}

/** Where a thing dropped down a column lands: the `n` lowest empty squares above whatever is there. */
function landing(run, col, n) {
  const line = mapOf(run).cols[col];
  let k = 0;
  while (k < line.length && !run.level.board[line[k]]) k++;
  return line.slice(Math.max(0, k - n), k);
}

/** Guards land on empty squares, where lines are closest to full. */
function guardSpots(run, n, keep = []) {
  const f = run.level;
  const map = mapOf(run);
  const fill = (i) => map.rows[rowOf(i)].filter((k) => f.board[k]).length + map.cols[colOf(i)].filter((k) => f.board[k]).length;
  const ranked = shuffle(run, 'fate', freeCells(run).filter((i) => !keep.includes(i))).sort((a, b) => fill(b) - fill(a));
  return some(run, ranked.slice(0, Math.max(n * 3, 6)), n);
}
function addGuard(run, ev) {
  const c = champOf(run);
  const cells = guardSpots(run, 1, c.guards);
  if (!cells.length) return;
  c.guards.push(...cells);
  reblock(run);
  ev.push({ t: 'champGuards', cells: [...c.guards], fresh: cells });
}

function cage(run, ev) {
  const c = champOf(run);
  const mine = workingCrowns(run);
  const map = mapOf(run);
  const room = freeCells(run);
  if (!mine.length || !room.length) return;
  const tile = newest(mine);
  const [cy, cx] = [(map.h - 1) / 2, (map.w - 1) / 2];
  const near = room.sort((a, b) => Math.hypot(rowOf(a) - cy, colOf(a) - cx) - Math.hypot(rowOf(b) - cy, colOf(b) - cx)).slice(0, 8);
  c.cage = { at: pick(run, 'fate', near), uid: tile.uid };
  benched(run, tile.uid, 'cage');
  ev.push({ t: 'champCage', ...c.cage });
}

function endCoffee(run, ev) {
  const c = run.level.champ;
  const { power: id, uid } = c.coffee;
  c.coffee = null;
  if (uid) unbenched(run, uid, 'coffee');
  const f = run.level;
  const n = id ? run.powers[id] || 0 : 0;
  if (id === 'extratray' && n) addTrays(run, ev, n);
  if (id === 'swapper' && n) f.swaps += 2 * n;
  ev.push({ t: 'champCoffee', on: false, power: id, uid });
}

/** A booster goes away: into a mouse hole, or under a cat. `back`: the tray it comes back on, or 0. */
function steal(run, ev, why, back) {
  const c = champOf(run);
  if (!run.boosters.length) return false;
  const i = rollInt(run, 'fate', run.boosters.length);
  const [id] = run.boosters.splice(i, 1);
  trimWorn(run);
  c.away.push({ id, why, back });
  ev.push({ t: 'champSteal', id, i, why });
  return true;
}
function giveBack(run, ev, a) {
  const c = run.level.champ;
  c.away = c.away.filter((x) => x !== a);
  run.boosters.push(a.id);
  ev.push({ t: 'champGiveBack', id: a.id, why: a.why });
}
/** Boosters in their slots, and the ones the champion is keeping in them for now. */
const pocketsUsed = (run) => run.boosters.length + (champOf(run)?.away.length || 0);

/** The board moves up one row per gap, and a concrete floor with that gap fills the bottom row. */
function rise(run, ev, gaps, m) {
  const f = run.level;
  const map = mapOf(run);
  const c = run.level.champ;
  for (const gap of gaps) {
    const lost = map.rows[0].filter((i) => f.board[i]);
    const board = emptyBoard(run);
    for (const i of map.cells) if (rowOf(i) < map.h - 1) board[i] = f.board[i + SIZE] || null;
    for (const i of map.rows[map.h - 1]) board[i] = colOf(i) === gap ? null : { c: -1, g: null, k: 'concrete', t: f.trayNo };
    f.board = board;
    const up = (i) => (i - SIZE >= 0 ? i - SIZE : -1);
    if (f.cat >= 0) f.cat = up(f.cat);
    if (f.x >= 0) f.x = up(f.x);
    for (const a of c.plan) if (a.cells) a.cells = a.cells.map(up).filter((i) => i >= 0);
    ev.push({ t: 'champRise', m, lost, gap, board: board.map((cell) => (cell ? { ...cell } : null)), cat: f.cat, x: f.x });
  }
  quietly(run, ev, []);
}

/** Mochi's bed: the 3 by 3 spot with the most room, somewhere new. */
function napSpot(run) {
  const map = mapOf(run);
  const f = run.level;
  const c = run.level.champ;
  let best = -1;
  let spots = [];
  for (let r = 0; r + NAP <= map.h; r++) {
    for (let col = 0; col + NAP <= map.w; col++) {
      const i = at(r, col);
      if (i === c.nap) continue;
      const bed = napCells(i);
      if (!bed.every((k) => map.on[k])) continue;
      const room = bed.filter((k) => !f.board[k]).length;
      if (room > best) { best = room; spots = []; }
      if (room === best) spots.push(i);
    }
  }
  return spots.length ? pick(run, 'fate', spots) : null;
}
function nap(run, ev, spot) {
  const c = champOf(run);
  if (spot == null) return;
  const from = c.nap;
  c.nap = spot;
  reblock(run);
  ev.push({ t: 'champNap', at: spot, from });
}

/** The arms of the Crossroads that are red on tray `t`: one, or two in a rush hour. */
function armsAt(run, t) {
  const c = champOf(run);
  if (!c || (!run.level.clock && t > run.level.trayMax)) return [];
  const arms = [ARMS[(c.lights + t) % 4]];
  if (c.rage && knows(c, 'rushhour')) arms.push(ARMS[(c.lights + t + 2) % 4]);
  return arms;
}
function lights(run, ev) {
  const c = champOf(run);
  c.red = armsAt(run, run.level.trayNo);
  reblock(run);
  ev.push({ t: 'champLights', red: [...c.red], yellow: armsAt(run, run.level.trayNo + 1) });
}

function setTurn(run, ev, turn, tattle = false) {
  const c = champOf(run);
  c.turn = turn;
  if (c.keep) {
    for (const who of ['spark', 'splash']) {
      const uid = c.keep[who];
      if (uid == null) continue;
      if (who === turn) unbenched(run, uid, 'twin'); else benched(run, uid, 'twin');
    }
  }
  ev.push({ t: 'champTurn', turn, tattle });
}

/** Bandit's reels: `n` tricks, none of those already on. */
function reels(run, n) {
  const c = champOf(run);
  const on = new Set(c.spun.map((s) => s.id));
  return some(run, REELS.filter((id) => !on.has(id)), n);
}
function spinIn(run, ev, tricks, until) {
  const c = champOf(run);
  const f = run.level;
  for (const id of tricks) {
    if (!f.quirks.includes(id)) f.quirks.push(id);
    c.spun.push({ id, until });
    if (id === 'thief') {
      const owned = ALL_COLORS.filter((k) => run.bag.some((p) => p.color === k));
      f.color = pick(run, 'fate', owned.length ? owned : ALL_COLORS);
    }
  }
  if (tricks.length) ev.push({ t: 'champSpin', tricks, color: f.color });
}
function unspin(run, ev, list) {
  const c = run.level.champ;
  const f = run.level;
  const ids = list.map((s) => s.id);
  c.spun = c.spun.filter((s) => !list.includes(s));
  f.quirks = f.quirks.filter((q) => !ids.includes(q) || c.spun.some((s) => s.id === q));
  ev.push({ t: 'champSpin', tricks: [], gone: ids });
}

/** Where each planned move aims, a tray ahead. Null: nothing to aim at, so it waits a tray. */
const AIM = {
  decree: (run) => ({ pattern: favourite(run) }),
  guards: (run) => {
    const c = champOf(run);
    const cells = guardSpots(run, c.guards.length, c.guards);
    return cells.length ? { cells } : null;
  },
  knighted: (run) => { const cells = some(run, plainCells(run), 2); return cells.length ? { cells } : null; },
  newfloor: (run) => ({ gaps: [rollInt(run, 'fate', mapOf(run).w)] }),
  topping: (run) => ({ gaps: [rollInt(run, 'fate', mapOf(run).w), rollInt(run, 'fate', mapOf(run).w)] }),
  girder: (run) => {
    const map = mapOf(run);
    const open = map.cols.map((_, k) => k).filter((k) => landing(run, k, 1).length);
    const cols = some(run, open, champOf(run).rage && knows(champOf(run), 'doubleshift') ? 2 : 1);
    return cols.length ? { cols } : null;
  },
  cement: (run) => {
    const cells = shuffle(run, 'fate', freeCells(run)).sort((a, b) => rowOf(b) - rowOf(a)).slice(0, 3);
    return cells.length ? { cells } : null;
  },
  nibble: (run) => {
    const c = champOf(run);
    const z = zonesOf(mapOf(run));
    const mine = shuffle(run, 'fate', mapOf(run).cells.filter((i) => run.level.board[i])).sort((a, b) => holeFar(z, a) - holeFar(z, b));
    const cells = mine.slice(0, c.rage && knows(c, 'sugarrush') ? 3 : 2);
    return cells.length ? { cells } : null;
  },
  sugar: (run) => {
    const z = zonesOf(mapOf(run));
    const cells = shuffle(run, 'fate', freeCells(run)).sort((a, b) => holeFar(z, a) - holeFar(z, b)).slice(0, 2);
    return cells.length ? { cells } : null;
  },
  bigbite: (run) => {
    const { quarters } = zonesOf(mapOf(run));
    const full = (q) => q.filter((i) => run.level.board[i]).length;
    return { cells: [...quarters].sort((a, b) => full(b) - full(a))[0] };
  },
  bemine: (run) => {
    const mine = workingCrowns(run);
    return mine.length ? { uid: pick(run, 'fate', mine).uid } : null;
  },
  candy: (run) => { const cells = some(run, freeCells(run), 2); return cells.length ? { cells } : null; },
  traffic: (run) => {
    const map = mapOf(run);
    const { roads } = zonesOf(map);
    const busy = (r) => map[r.kind][r.n].filter((i) => run.level.board[i]).length;
    const pool = roads.filter((r) => busy(r) >= 2);
    const road = pick(run, 'fate', pool.length ? pool : roads);
    return { road, dir: roll(run, 'fate') < 0.5 ? 1 : -1, cells: [...map[road.kind][road.n]] };
  },
  roadblock: (run) => {
    const map = mapOf(run);
    const { arms } = zonesOf(map);
    const f = run.level;
    const lines = [];
    for (const arm of ARMS) {
      const side = arm === 'top' || arm === 'bottom';
      const groups = new Map();
      for (const i of arms[arm]) { const key = side ? rowOf(i) : colOf(i); groups.set(key, [...(groups.get(key) || []), i]); }
      for (const cells of groups.values()) lines.push(cells);
    }
    const room = (cells) => cells.filter((i) => !f.board[i]).length;
    const best = Math.max(...lines.map(room));
    if (best < 2) return null;
    return { cells: pick(run, 'fate', lines.filter((l) => room(l) === best)) };
  },
  paintfight: (run) => { const cells = some(run, plainCells(run), 4); return cells.length ? { cells } : null; },
  fort: (run) => { const shut = blocked(run); const cells = some(run, zonesOf(mapOf(run)).seam.filter((i) => !run.level.board[i] && !shut.includes(i)), 3); return cells.length ? { cells } : null; },
  catnap: (run) => { const spot = napSpot(run); return spot == null ? null : { spot, cells: napCells(spot) }; },
  hairballs: (run) => {
    const c = champOf(run);
    const map = mapOf(run);
    if (c.nap == null) return null;
    const bed = napCells(c.nap);
    const ring = [...new Set(bed.flatMap((i) => map.beside[i]))].filter((i) => !bed.includes(i));
    const free = freeCells(run);
    const cells = some(run, free.filter((i) => ring.includes(i)), 2);
    return cells.length ? { cells } : null;
  },
  iffits: (run) => (run.boosters.length ? {} : null),
  stretch: (run) => {
    const c = champOf(run);
    const map = mapOf(run);
    const mid = c.nap != null ? c.nap + SIZE + 1 : at(Math.floor(map.h / 2), Math.floor(map.w / 2));
    return { row: rowOf(mid), col: colOf(mid), cells: [...new Set([...map.rows[rowOf(mid)], ...map.cols[colOf(mid)]])] };
  },
  spin: (run) => ({ tricks: reels(run, champOf(run).rage && knows(champOf(run), 'loaded') ? 2 : 1) }),
  leadcoins: (run) => {
    const map = mapOf(run);
    const cols = some(run, map.cols.map((_, k) => k).filter((k) => map.cols[k].length && landing(run, k, 1).length), 2);
    return cols.length ? { cols } : null;
  },
};
const holeFar = (z, i) => (z.hole ? Math.hypot(rowOf(i) + 0.5 - (z.hole.r + z.hole.h / 2), colOf(i) + 0.5 - (z.hole.c + z.hole.w / 2)) : 0);

/** What each move does on its tray. */
const ACT = {
  decree(run, ev, a) {
    champOf(run).ban = { pattern: a.pattern, until: a.at };
    ev.push({ t: 'champBan', pattern: a.pattern });
  },
  guards(run, ev, a) {
    const c = champOf(run);
    const f = run.level;
    const from = [...c.guards];
    const taken = new Set();
    c.guards = from.map((was, k) => {
      const want = a.cells[k];
      if (want != null && !f.board[want] && !taken.has(want)) { taken.add(want); return want; }
      return was;
    });
    reblock(run);
    ev.push({ t: 'champGuards', cells: [...c.guards], from });
  },
  knighted(run, ev, a) { stones(run, ev, a.cells.filter((i) => plainCells(run).includes(i)), 'knight'); },
  allhail(run, ev) {
    const c = champOf(run);
    const uids = workingCrowns(run).filter((t) => t.uid !== c.freed).map((t) => t.uid);
    for (const uid of uids) benched(run, uid, 'hail');
    ev.push({ t: 'champHail', uids, freed: c.freed });
  },
  newfloor(run, ev, a) { rise(run, ev, a.gaps, 'newfloor'); },
  topping(run, ev, a) { rise(run, ev, a.gaps, 'topping'); },
  girder(run, ev, a) {
    for (const col of a.cols) {
      const cells = landing(run, col, 3);
      if (cells.length) { ev.push({ t: 'champHook', col }); drops(run, ev, 'girder', cells); }
    }
  },
  wreck(run, ev) {
    const f = run.level;
    const map = mapOf(run);
    const top = map.rows.find((line) => line.some((i) => f.board[i]));
    if (top) eat(run, ev, top, 'ball');
  },
  cement(run, ev, a) { stones(run, ev, a.cells.filter((i) => !run.level.board[i]), 'cement'); },
  nibble(run, ev, a) { eat(run, ev, a.cells, 'nibble'); },
  door(run, ev, a) {
    champOf(run).door = a.at + 1;
    ev.push({ t: 'champDoor', shut: true });
  },
  sugar(run, ev, a) { stones(run, ev, a.cells.filter((i) => !run.level.board[i]), 'sugar'); },
  bigbite(run, ev, a) { eat(run, ev, a.cells, 'bite'); },
  holdhand(run, ev) {
    const f = run.level;
    const slots = f.tray.map((id, s) => (id == null ? -1 : s)).filter((s) => s >= 0);
    if (slots.length < 2) return;
    const size = (s) => SHAPES[pieceOf(run, f.tray[s]).shape].size;
    hold(run, ev, [slots.reduce((x, y) => (size(y) > size(x) ? y : x))], true);
  },
  dontgo(run, ev) {
    const f = run.level;
    const slots = f.tray.map((id, s) => (id == null ? -1 : s)).filter((s) => s >= 0);
    if (slots.length < 2) return;
    const size = (s) => SHAPES[pieceOf(run, f.tray[s]).shape].size;
    const free = slots.reduce((x, y) => (size(y) < size(x) ? y : x));
    hold(run, ev, slots.filter((s) => s !== free), false);
  },
  bemine(run, ev, a) {
    const c = champOf(run);
    const tile = run.tiles.find((t) => t.uid === a.uid && !t.off && !t.lent);
    if (!tile) return;
    benched(run, a.uid, 'love');
    c.love.push({ uid: a.uid, until: a.at + 1 });
    ev.push({ t: 'champLove', uids: [a.uid], on: true });
  },
  candy(run, ev, a) {
    const want = a.cells.filter((i) => !run.level.board[i]);
    stones(run, ev, want, 'candy');
  },
  traffic(run, ev, a) {
    const f = run.level;
    const line = a.cells;
    const old = line.map((i) => f.board[i]);
    const end = a.dir > 0 ? line.length - 1 : 0;
    const lost = old[end] ? line[end] : -1;
    line.forEach((i, k) => { f.board[i] = old[k - a.dir] || null; });
    ev.push({ t: 'champTraffic', cells: line, dir: a.dir, lost, board: line.map((i) => (f.board[i] ? { ...f.board[i] } : null)) });
    recount(run);
    quietly(run, ev, []);
  },
  roadblock(run, ev, a) { stones(run, ev, a.cells.filter((i) => !run.level.board[i]), 'cone'); },
  gridlock(run, ev) {
    const c = champOf(run);
    c.red = [...ARMS];
    reblock(run);
    ev.push({ t: 'champLights', red: [...ARMS], yellow: [] });
  },
  paintfight(run, ev, a) {
    const f = run.level;
    const cells = a.cells.filter((i) => plainCells(run).includes(i));
    for (const i of cells) f.board[i].c = f.board[i].c === RED ? BLUE : RED;
    if (cells.length) ev.push({ t: 'champPaint', cells, colors: cells.map((i) => f.board[i].c) });
  },
  fort(run, ev, a) { stones(run, ev, a.cells.filter((i) => !run.level.board[i]), 'fort'); },
  switcheroo(run, ev) {
    const f = run.level;
    const cells = plainCells(run);
    for (const i of cells) f.board[i].c = f.board[i].c === RED ? BLUE : RED;
    const slots = [];
    f.tray.forEach((id, s) => {
      const piece = id == null ? null : pieceOf(run, id);
      if (!piece) return;
      setTint(run, id, piece.color === RED ? BLUE : RED);
      slots.push(s);
    });
    ev.push({ t: 'champPaint', cells, colors: cells.map((i) => f.board[i].c), slots, all: true });
  },
  knock(run, ev) {
    const f = run.level;
    const slots = f.tray.map((id, s) => (id == null ? -1 : s)).filter((s) => s >= 0);
    if (slots.length < 2 || f.need < 2) return;
    const slot = pick(run, 'fate', slots);
    toss(run, f.tray[slot]);
    f.tray[slot] = null;
    f.need--;
    ev.push({ t: 'champSwat', slot });
  },
  catnap(run, ev, a) { nap(run, ev, a.spot); },
  iffits(run, ev, a) { steal(run, ev, 'box', a.at + 3); },
  hairballs(run, ev, a) { stones(run, ev, a.cells.filter((i) => !run.level.board[i] && !blocked(run).includes(i)), 'fur'); },
  stretch(run, ev, a) {
    const c = champOf(run);
    c.stretch = { row: a.row, col: a.col };
    reblock(run);
    ev.push({ t: 'champStretch', row: a.row, col: a.col });
  },
  spin(run, ev, a) { spinIn(run, ev, a.tricks.filter((id) => !champOf(run).spun.some((s) => s.id === id)), a.at + 1); },
  spintowin(run, ev) {
    const c = champOf(run);
    c.wild = true;
    unspin(run, ev, [...c.spun]);
    spinIn(run, ev, reels(run, 1), lastTray(run));
  },
  cashout(run, ev) {
    const f = run.level;
    const coins = Math.min(3, run.coins);
    run.coins -= coins;
    const swap = !coins && f.swaps > 0;
    if (swap) f.swaps--;
    ev.push({ t: 'champCash', coins, swap, left: run.coins, swaps: f.swaps });
  },
  leadcoins(run, ev, a) {
    const cells = a.cols.flatMap((col) => landing(run, col, 1));
    if (cells.length) { ev.push({ t: 'champCoins', cells }); stones(run, ev, cells, 'lead'); }
  },
};

// ================================================================ scoring

/** Clears and scores any full lines. `src` is what caused it. A Volcano Kit makes them wait. */
function settle(run, ev, src) {
  const f = run.level;
  const { rows, cols } = fullLines(run);
  const n = rows.length + cols.length;
  if (n && hasTile(run, 'volcano')) {
    if (n !== f.waiting) ev.push({ t: 'waiting', rows, cols, n });
    f.waiting = n;
    if (src.placed) miss(run, ev, src);
    return;
  }
  if (n) score(run, ev, src, rows, cols);
  else if (src.placed) miss(run, ev, src);
}

/** How many full lines a Volcano Kit is holding back now. */
function recount(run) {
  const f = run.level;
  if (!f.waiting && !hasTile(run, 'volcano')) return;
  const { rows, cols } = fullLines(run);
  f.waiting = hasTile(run, 'volcano') ? rows.length + cols.length : 0;
}

/** Volcano Kit: every full line pops at once, as one clear. */
function erupt(run, ev) {
  const f = run.level;
  const { rows, cols } = fullLines(run);
  f.waiting = 0;
  if (!rows.length && !cols.length) return;
  ev.push({ t: 'erupt', rows, cols });
  score(run, ev, { cells: [] }, rows, cols);
}

function miss(run, ev, src) {
  const f = run.level;
  f.misses++;
  each(run, ev, 'miss');
  const floor = hasTile(run, 'parachute') ? SOFT_LANDING : 0;
  if (f.combo <= floor) return; // nothing to lose
  if (src.size === 1 && hasTile(run, 'gumdrop')) return; // a 1-square block never breaks a combo then
  if (f.score * 2 >= f.goal && hasTile(run, 'sugarbowl')) return; // past half the goal, a Sugar Bowl keeps it going
  f.grace--;
  if (f.grace > 0) {
    ev.push({ t: 'grace', grace: f.grace });
    return;
  }
  const slinky = hasTile(run, 'slinky');
  f.combo = Math.max(floor, slinky ? f.combo - 1 : 0);
  f.grace = graceSize(run);
  ev.push({ t: 'combo', combo: f.combo, grace: f.grace, lost: true, slinky });
}

/** A random booster in a free slot, from a crown. True if there was room. */
function giftBooster(run, ev, uid, notes, wild = false) {
  if (pocketsUsed(run) >= pocketSize(run)) return false;
  const id = pickWeighted(run, 'luck', wild ? CHAOS : BOOSTERS).id;
  run.boosters.push(id);
  ev.push({ t: 'gift', id, uid, coins: run.coins });
  notes?.push({ uid, text: `a ${BOOSTER[id].name}` });
  return true;
}

function score(run, ev, src, rows, cols) {
  const f = run.level;
  const map = mapOf(run);
  const crowns = acting(run);
  const has = (id) => crowns.some(([def]) => def.id === id);
  const size = src.placed ? src.size : 0;
  // Earthquake: a big block's clear counts one line more.
  const quake = size >= 5 && has('earthquake') ? 1 : 0;
  // Picture Frame: a line along the edge of the board counts twice.
  const frame = has('pictureframe') ? [rows.filter((r) => r === 0 || r === map.h - 1).length, cols.filter((k) => k === 0 || k === map.w - 1).length] : [0, 0];
  const pattern = patternFor(rows.length + quake + frame[0], cols.length + frame[1]);
  const level = levelOf(run, pattern.id);
  const grey = hasQuirk(run, 'pooper');
  const stolen = hasQuirk(run, 'thief') ? f.color : null;
  const twin = twinColor(run);
  const unicorn = has('unicorn') && !grey;
  const stars = starsOf(run);

  let points = pattern.points + pattern.upPoints * (level - 1);
  let boost = pattern.boost + pattern.upBoost * (level - 1);

  // ---- the lines, and which of them are all one color
  const lines = [...rows.map((r) => map.rows[r]), ...cols.map((k) => map.cols[k])];
  const paintedIn = (cell, k) => k !== null && cell.c === k && !(cell.g === 'rainbow' && !grey);
  const deadCell = (cell) => !!cell.k || paintedIn(cell, twin);
  /** The color of a line that is all one color (null: only rainbow squares), or undefined. */
  const toneOf = (line) => {
    const cells = line.map((i) => f.board[i]).filter(Boolean);
    if (grey || !cells.length || cells.some(deadCell) || cells.some((cell) => cell.p2)) return undefined;
    const real = cells.filter((cell) => cell.g !== 'rainbow').map((cell) => cell.c);
    const kinds = [...new Set(real)];
    if (kinds.length <= 1) return kinds.length ? kinds[0] : null;
    if (!unicorn) return undefined;
    return ALL_COLORS.reduce((a, k) => (real.filter((x) => x === k).length > real.filter((x) => x === a).length ? k : a), real[0]);
  };
  const monos = lines.map((line) => ({ line, tone: toneOf(line) })).filter((m) => m.tone !== undefined);

  // ---- which squares go, in ripple order from the block that did it
  const inLine = new Set(lines.flat());
  let bombed = 0; // squares outside the lines that a Color Bomb takes along
  if (has('colorbomb') && !grey) {
    // A Unicorn makes every square count as every color, but only the most common one pops.
    const mine = [...inLine].map((i) => f.board[i]).filter((cell) => cell && !cell.p2 && cell.c >= 0 && !deadCell(cell));
    const count = ALL_COLORS.map((k) => mine.filter((cell) => cell.c === k).length);
    const wild = mine.filter((cell) => cell.g === 'rainbow');
    const tones = unicorn ? (mine.length >= BOMB_SQUARES ? [count.indexOf(Math.max(...count))] : [])
      : ALL_COLORS.filter((k) => count[k] + wild.filter((cell) => cell.c !== k).length >= BOMB_SQUARES);
    for (const i of map.cells) {
      if (!f.board[i] || f.board[i].k || inLine.has(i) || !tones.includes(f.board[i].c)) continue;
      inLine.add(i);
      bombed++;
    }
  }
  const from = src.cells.length ? src.cells : [...inLine];
  const middle = from.reduce((s, i) => [s[0] + rowOf(i) / from.length, s[1] + colOf(i) / from.length], [0, 0]);
  const reach = (i) => Math.hypot(rowOf(i) - middle[0], colOf(i) - middle[1]);
  const fresh = new Set(src.placed ? src.cells : []);

  const squares = [...inLine].filter((i) => f.board[i]).sort((a, b) => reach(a) - reach(b) || a - b).map((i) => {
    const cell = f.board[i];
    const dead = deadCell(cell);
    return {
      i, r: rowOf(i), c: colOf(i), dead, p2: !!cell.p2,
      stolen: paintedIn(cell, stolen), // the Color Thief has its Points; it still counts for the crowns
      color: dead || grey ? -1 : cell.c,
      effect: dead || grey ? null : cell.g,
      age: Math.max(0, f.trayNo - cell.t),
      fresh: fresh.has(i),
      star: stars.has(i),
      marked: stars.has(i) || i === f.cat || i === f.x,
    };
  });

  // ---- what stays behind: stones that take two clears, and jelly that bounces
  const bounces = 1 + (has('jellymold') ? 1 : 0) + (has('chest') ? 1 : 0);
  const kept = squares.filter((t) => t.effect === 'jelly' || f.board[t.i].hp > 1).map((t) => t.i);
  const removed = squares.map((t) => t.i).filter((i) => !kept.includes(i));
  const before = f.board.filter(Boolean).length;
  const remaining = before - removed.length;

  // ---- what crowns get to know
  const isColor = (t, k) => !t.dead && (t.color === k || t.effect === 'rainbow' || (unicorn && t.color >= 0));
  const c = {
    run, f, map, rows, cols, squares, remaining, before, bombed,
    cells: map.cells.length,
    lines: rows.length + cols.length + quake + frame[0] + frame[1],
    pattern: pattern.id,
    level,
    family: src.placed ? src.family : null,
    piece: src.placed ? src.piece : null,
    size,
    firstOfTray: f.trayClears === 0,
    misses: f.misses,
    combo: 0,
    edge: rows.filter((r) => r === 0 || r === map.h - 1).length + cols.filter((k) => k === 0 || k === map.w - 1).length,
    middle: middleOf(map),
    empty: Math.max(0, shelfSize(run) - run.tiles.length),
    me: null,
    is: isColor,
    count: (k) => squares.filter((t) => isColor(t, k)).length,
    /** How many of the five colors these squares have. */
    colors: (list = squares) => ALL_COLORS.filter((k) => list.some((t) => isColor(t, k))).length,
    /** The squares of each cleared line. */
    lineList: () => lines.map((line) => squares.filter((t) => line.includes(t.i))),
    mono: () => monos,
    favourite: () => {
      const top = Math.max(0, ...Object.values(run.stats.plays));
      return top > 0 && (run.stats.plays[pattern.id] || 0) === top;
    },
    chance: (p) => roll(run, 'luck') < p,
    /** Loaded Dice: a roll of a die, 1 to 6. */
    die: () => 1 + rollInt(run, 'luck', 6),
    /** Cardboard Box: how many sides of the block that made the clear touch the edge or a square. */
    snug: src.placed ? snug(run, src.cells) : 0,
    wakeCat() { f.cat = -1; return true; },
    dig() { f.x = -1; return true; },
    gift: (me) => giftBooster(run, ev, me.uid),
    lose(me, why) {
      const real = run.tiles.find((t) => t.uid === me.uid);
      if (real) loseTile(run, ev, real, why);
    },
    points(n) { points += n; say('points', `+${n}`); },
    boost(n) { boost += n; say('boost', `+${n}`); },
    times(x) { boost *= x; say('times', `×${fmtTimes(x)}`); },
    coin(n) { run.coins += n; say('coin', `${n > 0 ? '+' : '−'}${Math.abs(n)}`); },
  };
  const say = (kind, text) => ev.push({ t: 'tile', uid: c.me?.uid, kind, text, points, boost, coins: run.coins });

  // ---- combo: one step, or more with a Berry Pop or a Hummingbird
  let steps = 1;
  for (const [def, me] of crowns) if (def.steps) steps += def.steps(c, me) || 0;
  f.combo += steps;
  c.combo = f.combo;
  f.grace = graceSize(run);
  f.clears++;
  f.trayClears++;
  f.streak = f.streak?.id === pattern.id ? { id: pattern.id, n: f.streak.n + 1 } : { id: pattern.id, n: 1 };
  const comboBoost = (f.combo - 1) * comboStep(run);
  boost += comboBoost;
  ev.push({ t: 'lines', rows, cols, pattern: pattern.id, level, points, boost, combo: f.combo, comboBoost, grace: f.grace, quake: !!quake });

  // ---- each square
  const yolk = has('yolk');
  const twice = crowns.find(([def]) => def.id === 'camera')?.[1];
  const glass = crowns.find(([def]) => def.id === 'magnifier')?.[1];
  const effects = has('chest') ? 2 : 1;
  const glitter = has('glitterbomb') ? 1.3 : 1.2;
  const starX = starTimes(run);
  const clover = has('clover');
  const perSquare = crowns.filter(([def]) => def.square);
  for (const t of squares) {
    const more = t.dead || t.p2 ? [] : [...(twice && t.fresh ? [twice.uid] : []), ...(glass && t.marked ? [glass.uid] : [])];
    for (let pass = 0; pass <= more.length; pass++) {
      let dPoints = 0;
      let dBoost = 0;
      let times = 1;
      let coin = 0;
      const by = pass ? [more[pass - 1]] : [];
      if (t.p2) dPoints = -(SQUARE_POINTS + 4 * power(run, 'heavy')); // Player 2's squares take off what yours add
      else if (!t.dead) {
        dPoints = SQUARE_POINTS + 4 * power(run, 'heavy');
        if (t.effect === 'gem') dPoints += 15 * effects;
        if (t.effect === 'rainbow') dPoints += 5 * effects;
        if (t.effect === 'zap') dBoost += 2 * effects;
        if (t.effect === 'glitter') times *= glitter ** effects;
        if (t.star) times *= starX;
        if (t.effect === 'lucky') for (let k = 0; k < effects; k++) if (clover || c.chance(1 / 3)) coin += 1;
        for (const [def, me] of perSquare) {
          const got = def.square(t, c, yolked(run, def, me, yolk));
          if (!got) continue;
          dPoints += got.points || 0;
          dBoost += got.boost || 0;
          times *= got.times || 1;
          coin += got.coin || 0;
          by.push(me.uid);
        }
        if (t.stolen) dPoints = 0;
      }
      points += dPoints;
      boost = (boost + dBoost) * times;
      run.coins += coin;
      ev.push({ t: 'square', i: t.i, dPoints, dBoost, times, coin, by, points, boost, coins: run.coins });
    }
  }

  // ---- each crown, left to right
  const draft = power(run, 'turbo');
  if (draft) c.boost(4 * draft);
  for (const [def, me] of crowns) {
    if (!def.score || !run.tiles.some((t) => t.uid === me.uid)) continue; // a crown can pop during this clear
    c.me = me;
    def.score(c, yolked(run, def, me, yolk));
  }
  c.me = null;

  if (remaining === 0) {
    const duster = has('duster');
    boost *= duster ? 3 : 2;
    if (duster) run.coins += 3;
    run.stats.sweeps = (run.stats.sweeps || 0) + 1;
    ev.push({ t: 'bonus', name: 'All clear', text: duster ? '×3' : '×2', points, boost, coins: run.coins });
  } else if (remaining <= DUST_LEFT && has('duster')) {
    boost *= 2;
    ev.push({ t: 'bonus', name: 'Dusted', text: '×2', points, boost });
  }
  if (size >= 5 && has('gong')) {
    boost *= 3;
    ev.push({ t: 'bonus', name: 'Gong', text: '×3', points, boost });
  }
  if (f.doubled) {
    f.doubled = false;
    boost *= 2;
    ev.push({ t: 'bonus', name: 'Double Up', text: '×2', points, boost });
  }
  // A Black Hole gives back what it swallowed.
  if (f.pull) {
    points += f.pull;
    ev.push({ t: 'bonus', name: 'Black Hole', text: `+${f.pull}`, unit: 'Points', points, boost });
    f.pull = 0;
  }
  if (src.times) {
    boost *= src.times;
    ev.push({ t: 'bonus', name: src.word, text: `×${src.times}`, points, boost });
  }

  // ---- score
  const cut = champCut(run, pattern.id);
  if (cut) {
    boost *= cut.times;
    ev.push({ t: 'champCut', name: cut.name, text: cut.text, points, boost, champ: champOf(run).id });
  }
  let gain = Math.round(points * boost);
  if (hasQuirk(run, 'bigshot') && pattern.id === 'single') gain = Math.round(gain / 2);
  f.score = Math.max(0, f.score + gain); // Player 2's squares can take it down, never below nothing
  if (hasQuirk(run, 'taxman') && run.coins > 0) {
    run.coins--;
    ev.push({ t: 'tax', coins: run.coins });
  }

  for (const i of removed) f.board[i] = null;
  const faded = []; // jelly that has bounced back as often as it can, and is a plain square now
  for (const i of kept) {
    const cell = f.board[i];
    if (cell.hp) cell.hp--;
    else if ((cell.b = (cell.b || 0) + 1) >= bounces) {
      cell.g = null;
      delete cell.b;
      faded.push(i);
    }
  }
  if (f.cat < 0 && has('cat')) f.cat = pick(run, 'luck', map.cells);
  if (f.x < 0 && has('treasuremap')) f.x = pick(run, 'luck', map.cells);

  const s = run.stats;
  s.lines += c.lines;
  s.mostLines = Math.max(s.mostLines, c.lines);
  s.plays[pattern.id] = (s.plays[pattern.id] || 0) + 1;
  s.score = Math.max(s.score, f.score);
  for (const t of squares) if (t.color >= 0 && removed.includes(t.i)) s.colors[t.color]++;
  if (gain > s.best) {
    s.best = gain;
    s.bestPattern = pattern.id;
  }
  // What the clear was like, for the crowns that open with a deed (unlocks.js).
  const special = squares.filter((t) => t.effect);
  const deed = {
    size, rows: rows.length, cols: cols.length, edge: c.edge, misses: c.misses, mono: monos.length,
    full: before / map.cells.length, left: remaining / map.cells.length,
    colors: c.colors(), effects: special.length, kinds: new Set(special.map((t) => t.effect)).size,
  };
  ev.push({ t: 'score', gain, score: f.score, points, boost, pattern: pattern.id, lines: c.lines, removed, kept, faded, cat: f.cat, x: f.x, clean: remaining === 0, coins: run.coins, deed });

  // ---- what happens after the clear
  f.misses = 0;
  f.prev = pattern.id;
  if (pattern.id === 'single' && has('drumroll')) f.drum = Math.min(DRUM_TOP, f.drum + 1);
  if (has('drumpad') && s.plays[pattern.id] % 12 === 0) {
    run.patterns[pattern.id]++;
    ev.push({ t: 'levelup', pattern: pattern.id, level: run.patterns[pattern.id], uid: uidOf(run, 'drumpad') });
  }
  if (src.placed && has('boomerang')) f.back = src.piece;
  if (has('chameleon') && !grey) chameleon(run, ev, squares, removed);
  if (f.waiting) recount(run);
  champCleared(run, ev, { rows, cols, cells: inLine, lines: c.lines });
}

/** Chameleon: the squares around the cleared lines take the color the clear had most of. */
function chameleon(run, ev, squares, removed) {
  const f = run.level;
  const map = mapOf(run);
  const counts = ALL_COLORS.map((k) => squares.filter((t) => t.color === k).length);
  const top = counts.indexOf(Math.max(...counts));
  if (!counts[top]) return;
  const cells = [...new Set(removed.flatMap((i) => map.beside[i]))].filter((i) => {
    const cell = f.board[i];
    return cell && cell.c >= 0 && !cell.k && cell.c !== top;
  });
  for (const i of cells) f.board[i].c = top;
  if (!cells.length) return;
  ev.push({ t: 'paint', cells, color: top, uid: uidOf(run, 'chameleon') });
  // Each square it changes saves Points for the next clear.
  const me = run.tiles.find((t) => t.id === 'chameleon');
  if (me) {
    me.n = (me.n || 0) + CHAMELEON_POINTS * cells.length;
    ev.push({ t: 'tileup', uid: me.uid });
  }
}

// ================================================================ crowns that act by themselves

/** `sold` and `coins` in the event: boosters that lost their slot with it were sold, and the screen shows that. */
function loseTile(run, ev, me, why) {
  run.tiles = run.tiles.filter((t) => t.uid !== me.uid);
  const sold = fitPockets(run);
  fitCrowns(run);
  ev.push({ t: 'gone', uid: me.uid, id: me.id, why, sold, coins: run.coins });
}

/** What crowns can do between trays and after a level. `notes` collects what happened, for the payout. */
function helperApi(run, ev, notes = null) {
  const f = run.level;
  const map = mapOf(run);
  const note = (me, text) => notes?.push({ uid: me.uid, text });
  return {
    chance: (p) => roll(run, 'luck') < p,
    lose(me, why) {
      const real = run.tiles.find((t) => t.uid === me.uid);
      if (real) loseTile(run, ev, real, why);
    },
    fullness: () => f.board.filter(Boolean).length / map.cells.length,
    spare: () => Math.max(0, f.trayMax - f.trayNo),
    /** A crown's counter goes up for good: twice as far with a Double Yolk. */
    grew(me, n) {
      const was = me.n;
      me.n = (me.n || 0) + n * (hasTile(run, 'yolk') ? 2 : 1);
      topped(run, TILE[me.id], me);
      if (me.n !== was) ev.push({ t: 'tileup', uid: me.uid });
    },
    /** Slime Jar: a slime square drops into a random gap. */
    slime(me) {
      const gaps = emptyCells(run).filter((i) => !blocked(run).includes(i));
      if (!gaps.length) return;
      const i = pick(run, 'luck', gaps);
      f.board[i] = { c: -1, g: null, k: 'slime', t: f.trayNo };
      sprout(f, ev, 'slime', [i], me.uid);
      settle(run, ev, { cells: [i] }); // slime can finish a line
    },
    gift: (me, wild) => giftBooster(run, ev, me.uid, notes, wild),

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

    /** Toy Robot: one more square in the fullest line, but never its last one. */
    fillGap(me) {
      let gaps = [];
      let least = Infinity;
      for (const lines of [map.rows, map.cols]) {
        lines.forEach((line, n) => {
          const open = line.filter((i) => !f.board[i]);
          if (open.length < 2 || open.length > least || open.length === line.length || !canClear(run, lines, n)) return;
          if (open.length < least) { least = open.length; gaps = []; }
          gaps.push(...open);
        });
      }
      if (!gaps.length) return;
      // Prefer a gap whose crossing line is full too.
      const crowd = (i) => [...map.rows[rowOf(i)], ...map.cols[colOf(i)]].filter((k) => f.board[k]).length;
      const [i] = gaps.sort((a, b) => crowd(b) - crowd(a) || a - b);
      f.board[i] = { c: pick(run, 'luck', map.colors || ALL_COLORS), g: null, t: f.trayNo };
      sprout(f, ev, 'square', [i], me.uid);
      settle(run, ev, { cells: [i] });
    },

    /** Comic Book: the pattern you lean on gets better. */
    levelFavourite(me) {
      const [id] = Object.entries(run.stats.plays).sort((a, b) => b[1] - a[1])[0] || ['single'];
      run.patterns[id]++;
      ev.push({ t: 'levelup', pattern: id, level: run.patterns[id], uid: me.uid });
      note(me, `${PATTERN[id].name} went up to level ${run.patterns[id]}`);
    },

    /** Dye Pack: blocks in the bag take the color you clear most. */
    dye(me, n) {
      const top = mostColor(run);
      const blocks = shuffle(run, 'luck', run.bag.filter((p) => !p.temp && p.color !== top)).slice(0, n);
      for (const p of blocks) p.color = top;
      if (blocks.length) note(me, `${blocks.length === 1 ? 'a block' : `${blocks.length} blocks`} turned ${COLORS[top].toLowerCase()}`);
    },

    /** Rainbow Sprinkles and Rhinestone Kit: a block in the bag gets an effect for good. */
    enchant(me, effect = null) {
      const plain = run.bag.filter((p) => !p.temp && !p.effect);
      const pool = plain.length || !effect ? plain : run.bag.filter((p) => !p.temp && p.effect !== effect);
      if (!pool.length) return;
      const piece = pick(run, 'luck', pool);
      piece.effect = effect || pickWeighted(run, 'luck', EFFECTS).id;
      note(me, `a block got ${EFFECTS.find((g) => g.id === piece.effect).name}`);
    },

    /** Surprise Egg: it hatches into a Tower crown, in its own place. */
    hatch(me) {
      const egg = run.tiles.find((t) => t.uid === me.uid);
      if (!egg || egg.id !== 'egg') return; // a copy of an egg hatches nothing
      const pool = openCrowns(run).filter((t) => t.tier === 2 && !run.tiles.some((own) => own.id === t.id));
      if (!pool.length) return;
      const tile = newTile(run, pick(run, 'luck', pool).id);
      run.tiles.splice(run.tiles.indexOf(egg), 1, tile);
      ev.push({ t: 'hatch', uid: egg.uid, id: tile.id, fresh: tile.uid });
      notes?.push({ uid: tile.uid, text: `The Surprise Egg hatched into ${TILE[tile.id].name}!` });
    },
  };
}

// ================================================================ the end of a level

const returnTiles = (run) => run.tiles.forEach((t) => { delete t.lent; wakeUp(t); delete t.grabbed; delete t.spot; });

function finish(run, ev) {
  const f = run.level;
  champStop(run, ev);
  run.phase = 'cleared';
  run.stats.levels++;
  if (run.round === 2) run.stats.bosses = (run.stats.bosses || 0) + 1;
  returnTiles(run);
  untintAll(run);
  dropTemps(run);

  const notes = [];
  const api = helperApi(run, ev, notes);
  for (const [def, me] of acting(run)) def.endLevel?.(run, me, api);
  if (run.round === 2) for (const [def, me] of acting(run)) def.endStage?.(run, me, api);

  if (hasTile(run, 'coaster')) run.carry = Math.max(0, f.score - f.goal);
  if (hasTile(run, 'slinky')) run.carryCombo = f.combo;

  const spare = Math.max(0, f.trayMax - f.trayNo);
  if (hasTile(run, 'shoes')) run.carryTrays = Math.min(2, spare);
  const lines = [{ label: run.round === 2 ? 'Boss reward' : 'Level reward', n: ROUND_PAY[run.round] }];
  if (spare) lines.push({ label: `${spare} unused ${spare === 1 ? 'tray' : 'trays'}`, n: spare + (hasTile(run, 'lemonade') ? Math.min(LEMONADES, spare) : 0) });
  if (f.superpop) {
    run.stats.superpops++;
    const prize = run.boosters.length < pocketSize(run) ? pickWeighted(run, 'luck', BOOSTERS).id : null;
    if (prize) run.boosters.push(prize);
    lines.push({ label: 'Superpop', n: prize ? 0 : 3, booster: prize });
  }
  if (power(run, 'payday')) lines.push({ label: POWER.payday.name, n: 2 * power(run, 'payday') });
  for (const [def, me] of acting(run)) {
    const n = def.pay?.(run, me) || 0;
    if (n) lines.push({ label: def.name, n, uid: me.uid });
  }
  run.payout = { lines, total: lines.reduce((s, l) => s + l.n, 0), score: f.score, goal: f.goal, superpop: f.superpop, notes };
  ev.push({ t: 'cleared', superpop: f.superpop });
}

// ================================================================ the last fight, against the clock
//
// Every last fight (6-3), a champion's or his, is against the clock: the goal is much bigger, and when the time is up
// the run is over. Running out of trays doesn't end it, and costs nothing: they all come back. Being stuck costs a
// share of the goal instead of the tray. The rules keep the time, but the screen runs it (tick): they never wait for
// anything.

// Sized with bots that play at a person's pace, 5 to 6 seconds a block, and misjudge some moves as people do. A good
// player wins about 9 in 10 of the champion fights with the first two tokens and about 2 in 3 with the Black Token,
// and about 3 in 4 of his. A casual one wins about 3 in 4, 1 in 3 and half.
// Minutes. A champion's fight gets one more with each token, and his one more with each meeting, as he has more to do.
const CLOCK = { champ: [4, 5, 6, 7], demo: 8, meeting: 1, proto: 20 };
const CLOCK_GOAL = { champ: 2.5, demo: 4 };                // times the goal the level would have had
export { TRAY_MS };
export const STRETCH_MS = 30000;  // the last stretch, when a champion makes its last move

const JAM_SHARE = 0.05;           // what being stuck costs, of the goal
const FAKE_MS = 240000;           // stuck this early in the Prototype, he pretends the run is over

/** Is the last fight of this run against the clock? Every champion's, and every one of his. */
const againstClock = (run) => !!run.boss?.champ || run.boss?.demo > 0;
const clockFor = (run) => 60000 * (run.proto ? CLOCK.proto
  : run.boss.demo > 0 ? CLOCK.demo + CLOCK.meeting * ((run.boss.meet || 1) - 1)
    : CLOCK.champ[Math.min(run.difficulty, CLOCK.champ.length) - 1]);
const clockTime = (run) => Math.max(60000, clockFor(run) + (trayCount(run) - ownTrays(run)) * TRAY_MS);

/** Which tray this is, how many had been used before this set of them, and the last of the set: what the screen shows. */
const trays = (f) => ({ no: f.trayNo, from: f.from || 0, max: f.trayMax });

/** A whole set of trays again, and every swap. `now`: 1 when the tray on the table is the first of them. */
function allTrays(run, now = 0) {
  const f = run.level;
  f.from = f.trayNo - now;
  f.trayMax = f.from + trayCount(run);
  f.swaps = Math.max(f.swaps, allSwaps(run));
  Object.assign(f, { lap: f.clears, snoozed: false, rew: null });
}

/** The tray that comes now is the last one over again, so it isn't one of the set. */
function sameTray(f) {
  if (!f.clock) return;
  f.from = (f.from || 0) + 1;
  f.trayMax++;
}

/** What to tell the player before a fight against the clock: its time in ms, and how many trays and swaps come at a time. */
export const fightRules = (run) => (run.level.clock ? { ms: clockTime(run), trays: trayCount(run), swaps: allSwaps(run) } : null);

/**
 * Out of trays against the clock: there are as many as at the start again, and as many swaps, for nothing. The board
 * and the score stay. To some crowns it is like a new level (`newSet` in tiles.js): they start over.
 */
function newSet(run, ev) {
  const f = run.level;
  f.sets = (f.sets || 0) + 1;
  allTrays(run);
  const crowns = acting(run).filter(([def]) => def.newSet);
  ev.push({ t: 'newset', ...trays(f), swaps: f.swaps, uids: [...new Set(crowns.map(([, me]) => me.uid))] });
  const api = helperApi(run, ev);
  for (const [def, me] of crowns) def.newSet(run, me, api);
}

/** The tray a trick that lasts to the end lasts to. */
const lastTray = (run) => (run.level.clock ? run.level.trayNo + 1000 : run.level.trayMax);

/** The last stretch of a level: its last tray, or its last 30 seconds. */
export const lastStretch = (run) => { const f = run.level; return f.clock ? f.clock.stretch : f.trayNo >= f.trayMax; };

/** More trays, or fewer. Against the clock each brings 10 seconds along, or takes them. */
function addTrays(run, ev, n) {
  const f = run.level;
  f.trayMax += n;
  const e = { t: 'trays', ...trays(f), n };
  if (f.clock) {
    f.clock.left = Math.max(1000, f.clock.left + n * TRAY_MS);
    f.clock.total = Math.max(f.clock.total, f.clock.left);
    f.clock.stretch = f.clock.left <= STRETCH_MS;
    Object.assign(e, { left: f.clock.left, total: f.clock.total });
  }
  ev.push(e);
}

/**
 * The clock runs: the screen calls this while the player can play, with the time since it last did. Events when
 * something happens: the last stretch starts, or the time is up.
 */
export function tick(run, ms) {
  const f = run.level;
  if (run.phase !== 'play' || !f?.clock || f.hit || !(ms > 0)) return null;
  const c = f.clock;
  c.left = Math.max(0, c.left - ms);
  const ev = [];
  if (!c.stretch && c.left <= STRETCH_MS) {
    c.stretch = true;
    ev.push({ t: 'stretch' });
  }
  if (c.left <= 0) {
    ev.push({ t: 'timeup' });
    gameOver(run, ev);
  }
  return ev.length ? ev : null;
}

/** What being stuck costs against the clock: a twentieth of the goal. */
export const jamCost = (run) => roundGoal(run.level.goal * JAM_SHARE);

/**
 * Against the clock nothing ends early: stuck, with no block that fits, the board shakes loose and every square goes,
 * for a twentieth of the goal. Stuck this early in the Prototype, he pretends the run is over first.
 */
export function jam(run) {
  const f = run.level;
  if (!f.clock || !isStuck(run)) return null;
  const loss = Math.min(f.score, jamCost(run));
  const fake = !!run.proto && !f.faked && f.clock.total - f.clock.left < FAKE_MS;
  if (fake) f.faked = true;
  const cells = mapOf(run).cells.filter((i) => f.board[i]);
  f.score -= loss;
  f.board = emptyBoard(run);
  Object.assign(f, { combo: 0, grace: graceSize(run), misses: 0, waiting: 0, rew: null });
  f.jams = (f.jams || 0) + 1;
  const ev = [{ t: 'jam', loss, score: f.score, cells, fake }];
  advance(run, ev);
  // The tray stays, unless even the empty board has no room for it: the Crossroads' lights and toll can shut all but
  // two thin strips. Then it goes and the next one comes, with new lights, until one has a block that fits. Those trays
  // don't count: this was paid for.
  for (let n = 0; n < 8 && run.phase === 'play' && isStuck(run); n++) {
    ev.push({ t: 'scrap' });
    sameTray(f);
    f.need = 0;
    advance(run, ev);
  }
  return ev;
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

/**
 * Runs were seven stages long before 2.13. A run saved on its way through the old stage 6 or 7 is fitted to six:
 * stage 6 now ends with the map's champion, and a run already past that fight goes back to a shop right before it.
 * True if the run was changed.
 */
export function fitRun(run) {
  if (run.won || run.test || run.proto || run.stage < LAST_STAGE || run.phase === 'over' || run.phase === 'victory') return false;
  const past = run.stage > LAST_STAGE || (run.round === 2 && run.phase === 'shop');
  if (!past) {
    if (run.boss?.champ) return false;
    chooseBoss(run);
    // Waiting for 6-3, or in it against the boss it had: it starts again, as the champion's fight.
    if (run.round === 2 && run.phase !== 'cleared') prepare(run);
    return true;
  }
  if (run.payout) {
    run.coins += run.payout.total;
    run.payout = null;
  }
  const shopping = run.phase === 'shop';
  [run.stage, run.round] = [LAST_STAGE, 1];
  chooseBoss(run);
  if (!shopping) openShop(run);
  return true;
}

/**
 * A last fight saved while its trays never ran out goes on with a whole set of them, from the tray it is on.
 * True if the run was changed.
 */
export function fitTrays(run) {
  const f = run.level;
  if (!f?.clock || f.from !== undefined) return false;
  f.from = 0;
  if (f.trayNo) allTrays(run, 1);
  return true;
}

/**
 * Before 2.16 he had only the tricks of the meeting, not those of the ones before. A fight with him saved before it
 * starts is made again, with all of them and the time for it. One under way goes on as it was. True if the run was
 * changed.
 */
export function fitTricks(run) {
  if (run.phase !== 'ready' || run.round !== 2 || !(run.boss?.demo > 0) || run.proto) return false;
  if (run.level.quirks.join() === hisTricks(run).join()) return false;
  prepare(run);
  return true;
}

/**
 * Before 2.15 a champion's goal was 4 times the level's own in 4 minutes, and his 10 times in 6. A fight saved then,
 * under way or about to start, goes on with today's goal and the minutes it is short of. True if the run was changed.
 */
export function easeFight(run) {
  const f = run.level;
  if (!f?.clock || run.proto) return false;
  const [who, times, minutes] = run.boss.demo > 0 ? ['demo', 10, 6] : ['champ', 4, 4];
  const more = clockFor(run) - minutes * 60000;
  if (!run.test?.tiny) f.goal = roundGoal((f.goal * CLOCK_GOAL[who]) / times);
  f.clock.total += more;
  f.clock.left += more;
  f.clock.stretch = f.clock.left <= STRETCH_MS;
  return true;
}

// ================================================================ the shop
//
// Two cards, which can be swapped for new ones: mostly crowns, sometimes an effect, now and then a
// pattern or a booster. One blockprint, the same for a whole stage until it is bought. Two packs
// of blocks, effects, patterns, boosters, crowns or chaos boosters, in three sizes: a normal pack
// shows 3 things and you pick 1, a Chunk shows 5 and you pick 1, a Cluster shows 5 and you pick 2.
// The first shop of a run gives a free Brick, and every Block King a free Monument.

export function priceOf(run, base) {
  const markup = (mapOf(run).markup || 0) + tokenSum(run.difficulty, 'markup') - power(run, 'coupons');
  return Math.max(1, base + markup);
}

/** What a card on the top shelf costs, and a pack. */
const cardPrice = (run, { kind = 'tile', id }) => priceOf(run, {
  tile: () => tileCost(id), pattern: () => PATTERN_PRICE, booster: () => BOOSTER[id].cost,
  effect: () => EFFECT[id].cost - (hasTile(run, 'beadjar') ? 2 : 0),
}[kind]());
const packPrice = (run, { id, size }) => (id === 'boosters' && hasTile(run, 'grabbag') ? 0 : priceOf(run, packCost(run, id) + PACK_SIZE[size].extra));

/**
 * What is on the shelves costs what it would if the shop opened now: a Coupon Book works in the shop it is bought in,
 * and so do the crowns that make some packs and cards cheaper. A card kept for the next shop goes along.
 */
function reprice(run) {
  if (!run.shop) return;
  for (const o of [...run.shop.offers, run.hold]) if (o && !o.sold) o.price = cardPrice(run, o);
  for (const p of run.shop.packs) if (!p.sold) p.price = packPrice(run, p);
}

/** A Raffle Ticket makes the first rerolls in a shop free, and a Paper Shredder the first block you remove. */
export const rerollPrice = (run) => (hasTile(run, 'raffle') && Number(run.shop.free) < RAFFLES ? 0 : priceOf(run, 2) + run.shop.rerolls);
export const powerPrice = (run) => priceOf(run, POWER_COST);
export const smashPrice = (run) => (hasTile(run, 'shredder') && !run.shop?.smashed ? 0 : priceOf(run, 2) + Math.min(5, run.smashes));
/** Half of what was paid, all of it with a Pawn Shop, and more for every level with a Collector's Album. */
export function sellPrice(tile, run = null) {
  const paid = tile.paid ?? tileCost(tile.id);
  return (run && hasTile(run, 'pawnshop') ? Math.max(1, paid) : Math.max(1, Math.floor(paid / 2))) + (tile.up || 0);
}

/** Tells the crowns that count spending, like the Shopping Cart. */
const spent = (run, n) => { if (n > 0) each(run, null, 'spent', n); };

function openShop(run) {
  const first = run.stage === 1 && run.round === 0;
  const king = run.round === 2 && run.stage % LAST_STAGE === 0;
  run.phase = 'shop';
  run.shop = { rerolls: 0, free: 0, smashed: false, traded: false, offers: [], packs: [] };
  if (!run.offer || run.round === 2) offerPower(run);
  stockCards(run);
  bossPrize(run);
  const kinds = PACKS.slice();
  // A Grab Bag brings a Booster Pack on top of the usual two.
  const bag = hasTile(run, 'grabbag');
  for (let i = 0; i < (bag ? 3 : 2); i++) {
    // The first shop of a run always has a plain Booster Pack, so the booster slots get used early on.
    const def = i === 0 && (first || bag) ? PACK.boosters : pickWeighted(run, 'shop', kinds);
    kinds.splice(kinds.indexOf(def), 1);
    const size = first && i === 0 ? PACK_SIZE.normal : pickWeighted(run, 'shop', PACK_SIZES);
    const pack = { id: def.id, size: size.id };
    run.shop.packs.push({ ...pack, price: packPrice(run, pack) });
  }
  const gift = first ? firstPicks(run) : king ? monumentPicks(run) : [];
  if (gift.length) run.pack = { kind: 'tiles', size: 'gift', options: gift, left: 1, took: 0, gift: first ? 'brick' : 'monument' };
}

/** What a pack costs before its size and the markup: some crowns make packs cheaper. */
function packCost(run, id) {
  return Math.max(1, PACK[id].cost - (id === 'chaos' && hasTile(run, 'chemistry') ? 2 : 0));
}

/** How many more of what this pack gives fit: crowns on the shelf, boosters in their slots. */
export function roomFor(run, kind) {
  if (kind === 'tiles') return shelfSize(run) - run.tiles.length;
  if (kind === 'boosters' || kind === 'chaos') return pocketSize(run) - run.boosters.length;
  return Infinity;
}

/** The crown of the boss just beaten waits on a card of its own in the next shop, once it is open to you. */
function bossPrize(run) {
  if (run.round !== 2 || !run.boss) return;
  const id = BOSS_CROWN[run.boss.demo > 0 ? 'demo' : run.boss.id];
  if (!id || run.locked?.includes(id) || owns(run, id) || run.shop.offers.some((o) => cardKind(o) === 'tile' && o.id === id)) return;
  run.shop.offers.unshift({ kind: 'tile', id, price: cardPrice(run, { id }), prize: true });
}

function offerPower(run) {
  const pool = POWERS.filter((p) => (run.powers[p.id] || 0) < p.max); // what was bought, not what a Thermos makes of it
  run.offer = pool.length ? { id: pickWeighted(run, 'shop', pool).id } : null;
}

const owns = (run, id) => run.tiles.some((t) => t.id === id);
/** The crowns this run can come across: all but the ones this player hasn't opened yet. */
const openCrowns = (run) => (run.locked?.length ? TILES.filter((t) => !run.locked.includes(t.id)) : TILES);
/** Crowns that can't be offered again: yours, and the ones on the shop's cards or kept for later. */
const takenIds = (run) => [
  ...run.tiles.map((t) => t.id),
  ...(run.shop?.offers || []).filter((o) => cardKind(o) === 'tile').map((o) => o.id),
  ...(run.hold && cardKind(run.hold) === 'tile' ? [run.hold.id] : []),
];
/** The builds a crown is part of, and the one it also helps. */
const reach = (def) => (def.helps ? [...def.builds, def.helps] : def.builds);

/**
 * A random crown nobody has yet. Bricks are common, Stacks less so and Towers rare, a bit less
 * rare every stage; Monuments only come when asked for (`tier` 3). Now and then (SHOP_LEAN) it is
 * one from a build already on the shelf. A Wishbone only comes as a card (`card`).
 */
function randomTile(run, taken, { tier = null, card = false, lean = true } = {}) {
  const all = openCrowns(run).filter((t) => !taken.includes(t.id) && (card || t.id !== 'wishbone'));
  const weights = RARITIES.map((r, n) => (tier != null ? Number(n === tier) : n === 2 ? Math.min(16, 9 + run.stage) : r.w));
  const draw = (pool) => {
    const live = weights.map((w, n) => ({ w: pool.some((t) => t.tier === n) ? w : 0, n }));
    if (!live.some((x) => x.w > 0)) return null;
    const { n } = pickWeighted(run, 'shop', live);
    return pick(run, 'shop', pool.filter((t) => t.tier === n));
  };
  const mine = new Set(activeTiles(run).flatMap((t) => TILE[t.id].builds));
  const every = run.tiles.some((t) => TILE[t.id].every);
  if (lean && (mine.size || every) && roll(run, 'shop') < SHOP_LEAN) {
    const near = all.filter((t) => reach(t).some((b) => every || mine.has(b)));
    const got = draw(near);
    if (got) return got;
  }
  return draw(all);
}

/** The first shop's gift: three Bricks from three different builds. */
function firstPicks(run) {
  const out = [];
  for (const build of shuffle(run, 'shop', BUILDS.map((b) => b.id))) {
    const pool = openCrowns(run).filter((t) => t.tier === 0 && t.builds.length === 1 && t.builds[0] === build && !owns(run, t.id));
    if (pool.length) out.push(pick(run, 'shop', pool).id);
    if (out.length === 3) break;
  }
  return out;
}

/** After a Block King: three Monuments to choose from. */
const monumentPicks = (run) => shuffle(run, 'shop', openCrowns(run).filter((t) => t.tier === 3 && !owns(run, t.id)).map((t) => t.id)).slice(0, 3);

/** A Wishbone's choice: three crowns from the builds on the shelf. */
function wishes(run) {
  const out = [];
  for (let k = 0; k < 3; k++) {
    const def = nearBuild(run, [...takenIds(run), ...out]);
    if (def) out.push(def.id);
  }
  return out;
}

/** A crown from one of your builds, or any crown if you have none. */
function nearBuild(run, taken) {
  const mine = new Set(activeTiles(run).flatMap((t) => TILE[t.id].builds));
  const pool = openCrowns(run).filter((t) => !taken.includes(t.id) && t.tier < 3 && t.id !== 'wishbone' && (!mine.size || reach(t).some((b) => mine.has(b))));
  if (!pool.length) return randomTile(run, taken, { lean: false });
  const live = RARITIES.slice(0, 3).map((r, n) => ({ w: pool.some((t) => t.tier === n) ? r.w : 0, n }));
  const { n } = pickWeighted(run, 'shop', live);
  return pick(run, 'shop', pool.filter((t) => t.tier === n));
}

function stockCards(run) {
  run.shop.offers = [];
  if (run.hold) {
    const held = run.hold;
    run.hold = null;
    if (cardKind(held) !== 'tile' || !owns(run, held.id)) run.shop.offers.push({ ...held, sold: false, held: true });
  }
  for (let i = 0; i < 2 + power(run, 'window') + (hasTile(run, 'pawnshop') ? 1 : 0); i++) addOffer(run);
}

/** What a card in the shop is. */
export const cardKind = (offer) => offer.kind || 'tile';

/** One more card for the top shelf. Never two the same, and never a crown you already have. */
function addOffer(run) {
  const { offers } = run.shop;
  const shown = (kind) => offers.filter((o) => cardKind(o) === kind).map((o) => o.id);
  const fresh = (list, kind) => list.filter((x) => !shown(kind).includes(x.id));
  for (let tries = 0; tries < 8; tries++) {
    const kind = pickWeighted(run, 'shop', SHOP_CARDS).id;
    if (kind === 'tile') {
      const def = randomTile(run, [...run.tiles.map((t) => t.id), ...shown('tile')], { card: true });
      if (def) { offers.push({ kind, id: def.id, price: cardPrice(run, { kind, id: def.id }) }); return; }
      continue;
    }
    const pool = fresh({ effect: EFFECTS, pattern: PATTERNS, booster: BOOSTERS }[kind], kind);
    if (!pool.length) continue;
    const { id } = pickWeighted(run, 'shop', pool);
    offers.push({ kind, id, price: cardPrice(run, { kind, id }) });
    return;
  }
}

/** Swap the cards for new ones. A card that was kept from the last shop stays. */
export function reroll(run) {
  if (run.phase !== 'shop' || run.pack) return 'no';
  const cost = rerollPrice(run);
  if (run.coins < cost) return 'poor';
  run.coins -= cost;
  if (cost) run.shop.rerolls++;
  else run.shop.free = Number(run.shop.free) + 1;
  spent(run, cost);
  const kept = run.shop.offers.filter((o) => o.held && !o.sold);
  stockCards(run);
  run.shop.offers.unshift(...kept);
  return 'ok';
}

/** Keep a card for the next shop, for a coin. One at a time. */
export function holdCard(run, i) {
  const offer = run.shop?.offers[i];
  if (run.phase !== 'shop' || !offer || offer.sold || offer.held || run.pack) return 'no';
  if (run.hold) return 'held';
  if (run.coins < HOLD_PRICE) return 'poor';
  run.coins -= HOLD_PRICE;
  spent(run, HOLD_PRICE);
  run.hold = { kind: cardKind(offer), id: offer.id, price: offer.price };
  offer.sold = true;
  offer.kept = true;
  return 'ok';
}

/**
 * Buy a card from the top shelf. A crown goes on the shelf, a booster in a slot, and a pattern
 * levels up at once. An effect still needs a block: it opens a small pack of six blocks to pick from.
 * A Wishbone opens a pick of three crowns from your builds, which it turns into.
 */
export function buyCard(run, i) {
  const offer = run.shop?.offers[i];
  if (run.phase !== 'shop' || !offer || offer.sold || run.pack) return 'no';
  if (run.coins < offer.price) return 'poor';
  const kind = cardKind(offer);
  if (kind === 'tile' && owns(run, offer.id)) return 'owned';
  if (kind === 'tile' && roomFor(run, 'tiles') <= 0) return 'full';
  if (kind === 'booster' && roomFor(run, 'boosters') <= 0) return 'full';
  run.coins -= offer.price;
  offer.sold = true;
  spent(run, offer.price);
  if (kind === 'tile') {
    const tile = addTile(run, offer.id);
    tile.paid = offer.price;
    const options = offer.id === 'wishbone' ? wishes(run) : [];
    if (options.length) run.pack = { kind: 'tiles', size: 'card', options, left: 1, took: 0, wish: tile.uid };
  } else if (kind === 'booster') run.boosters.push(offer.id);
  else if (kind === 'pattern') run.patterns[offer.id] += hasTile(run, 'tradingcards') ? 2 : 1;
  else run.pack = { kind: 'effects', size: 'card', options: blocksFor(run), effect: offer.id, left: 1, took: 0 };
  reprice(run);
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
  spent(run, cost);
  run.powers[offer.id] = (run.powers[offer.id] || 0) + 1; // what was bought: a Thermos doubles power(), not this
  if (offer.id === 'allup') for (const p of PATTERNS) run.patterns[p.id]++;
  if (offer.id === 'belt') run.boosters.push(pickWeighted(run, 'shop', BOOSTERS).id);
  if (offer.id === 'window') addOffer(run);
  reprice(run);
  return 'ok';
}

// Selling is only for the shop, so nobody sells a Lunchbox right after it gave a tray. While a
// Crown Pack or a gift is open, crowns can be sold to make room.
export const canSell = (run) => run.phase === 'shop' && (!run.pack || (run.pack.kind === 'tiles' && !run.pack.wish));
export function sellTile(run, uid) {
  const tile = run.tiles.find((t) => t.uid === uid);
  if (!canSell(run) || !tile) return 0;
  const price = sellPrice(tile, run);
  run.tiles = run.tiles.filter((t) => t !== tile);
  run.coins += price;
  each(run, null, 'sold', tile);
  keepSold(run, tile); // before the booster slots are counted again: a Locket can keep the one that gave a slot
  fitPockets(run);
  fitCrowns(run); // without a Double Yolk, crowns hold less
  reprice(run);
  return price;
}

/** A Locket keeps the crown just sold working, counter and all. Not a crown that copies another. */
function keepSold(run, tile) {
  if (TILE[tile.id].copies) return;
  for (const me of run.tiles) {
    if (me.id !== 'locket') continue;
    const { uid, paid, up, lent, off, ...state } = tile;
    me.copy = tile.id;
    me.as = { [tile.id]: { ...state, uid: me.uid } };
  }
}

/** A crown that gave a booster slot is gone: boosters past the slots left sell for 1 coin each, the last first. */
function fitPockets(run) {
  let sold = 0;
  while (run.boosters.length > pocketSize(run)) { run.boosters.pop(); run.coins++; sold++; }
  if (sold) trimWorn(run);
  return sold;
}

/** A booster sells for 1 coin, to make room for another. */
export function sellBooster(run, i) {
  if (run.phase !== 'shop' || run.boosters[i] === undefined) return 0;
  run.boosters.splice(i, 1);
  trimWorn(run);
  run.coins++;
  return 1;
}

/**
 * Move a crown one place along the shelf: 'ok', 'end' at either end, or 'slots' when the move would
 * leave a booster without a slot (a Mirror stops copying a crown that gave one), so it is not made.
 */
export function moveTile(run, uid, dir) {
  const from = run.tiles.findIndex((t) => t.uid === uid);
  const to = from + dir;
  if (from < 0 || to < 0 || to >= run.tiles.length) return 'end';
  const swap = () => { [run.tiles[from], run.tiles[to]] = [run.tiles[to], run.tiles[from]]; };
  swap();
  if (run.boosters.length > pocketSize(run)) { swap(); return 'slots'; }
  reprice(run); // a Mirror may have started or stopped copying a crown that makes something cheaper
  return 'ok';
}

/** What the shelf says when a move would leave a booster without a slot. */
export const SLOT_MOVE = 'That move would lose a booster slot. Use or sell a booster first.';

/** Swap Meet: once a shop, trade a Brick or a Stack for a random crown one rarity higher. */
export const canTrade = (run, uid) => run.phase === 'shop' && !run.pack && !run.shop.traded && hasTile(run, 'swapmeet')
  && run.tiles.some((t) => t.uid === uid && t.id !== 'swapmeet' && TILE[t.id].tier < 2);
export function tradeTile(run, uid) {
  if (!canTrade(run, uid)) return null;
  const old = run.tiles.find((t) => t.uid === uid);
  const def = randomTile(run, takenIds(run), { tier: TILE[old.id].tier + 1, lean: false });
  if (!def) return null;
  const tile = newTile(run, def.id);
  tile.paid = old.paid;
  run.tiles.splice(run.tiles.indexOf(old), 1, tile);
  run.shop.traded = true;
  fitPockets(run);
  fitCrowns(run);
  reprice(run);
  return tile;
}

/** Break a block out of the bag for good. */
export function smash(run, id) {
  const cost = smashPrice(run);
  if (run.phase !== 'shop' || !pieceOf(run, id)) return 'no';
  if (run.bag.length <= MIN_BAG) return 'small';
  if (run.coins < cost) return 'poor';
  run.coins -= cost;
  if (cost) run.smashes++;
  else run.shop.smashed = true;
  spent(run, cost);
  run.bag = run.bag.filter((p) => p.id !== id);
  return 'ok';
}

/** The blocks in the bag for good: a Shrink Ray's squares and a Gumdrop's only last a tray. */
export const bagSize = (run) => run.bag.filter((p) => !p.temp).length;

// An Eraser takes a block you could play, but never the bag below its smallest, and a Trash Monster up to two. A block
// that only lasts this tray can always go.
const lasts = (run, slot) => !pieceOf(run, run.level.tray[slot]).temp;
const spareBlocks = (run) => Math.max(0, bagSize(run) - MIN_BAG);
/** Can these blocks of the tray go for good, all of them? */
export function canErase(run, ...slots) {
  return new Set(slots).size === slots.length && slots.every((s) => canPlay(run, s)) && slots.filter((s) => lasts(run, s)).length <= spareBlocks(run);
}
/** How many blocks of the tray a Trash Monster can eat now. */
export function bites(run) {
  const open = run.level.tray.map((_, s) => s).filter((s) => canPlay(run, s));
  return Math.min(BITES, open.length, open.filter((s) => !lasts(run, s)).length + spareBlocks(run));
}

// ---------------------------------------------------------------- packs

/** The size of a pack, from its shop entry or from an open pack. */
const sizeOf = (pack) => PACK_SIZE[pack.size] || PACK_SIZE.normal;
const PACK_POOL = { effects: EFFECTS, patterns: PATTERNS, boosters: BOOSTERS, chaos: CHAOS };
/**
 * How many things a pack in the shop shows, and how many you pick. A Bead Jar, a Grab Bag and Flash Cards show 2 more,
 * an Ant Farm and a Bulldozer 1 more each, and Flash Cards also give one more pick.
 */
export function packPicks(run, pack) {
  const { show, take } = sizeOf(pack);
  const more = pack.id === 'blocks' ? hasTile(run, 'antfarm') + hasTile(run, 'bulldozer') : hasTile(run, { effects: 'beadjar', boosters: 'grabbag', patterns: 'flashcards' }[pack.id]) ? 2 : 0;
  return { show: Math.min(show + more, PACK_POOL[pack.id]?.length ?? Infinity), take: take + (pack.id === 'patterns' && more ? 1 : 0) };
}

/**
 * Open a pack. `run.pack` holds what is in it until the picks are used up or skipped: `left` is
 * how many picks remain. A pack opens with a full shelf or full booster slots too: crowns or
 * boosters can be sold while it is open, to make room, or the pack can be skipped.
 */
export function openPack(run, i) {
  const pack = run.shop?.packs[i];
  if (run.phase !== 'shop' || !pack || pack.sold || run.pack) return 'no';
  if (run.coins < pack.price) return 'poor';
  const { show, take } = packPicks(run, pack);
  run.coins -= pack.price;
  pack.sold = true;
  spent(run, pack.price);
  run.pack = { kind: pack.id, size: sizeOf(pack).id, options: packOptions(run, pack.id, show), left: take, took: 0 };
  return 'ok';
}

function packOptions(run, kind, n) {
  if (kind === 'blocks') {
    // An Ant Farm wants small blocks, a Bulldozer big ones.
    const small = hasTile(run, 'antfarm');
    const big = hasTile(run, 'bulldozer');
    const ids = SHAPE_IDS.filter((id) => (!small && !big) || (small && SHAPES[id].size <= 3) || (big && SHAPES[id].size >= 5));
    return shuffle(run, 'shop', ids).slice(0, n).map((shape) => ({
      shape,
      color: pick(run, 'shop', mapOf(run).colors || ALL_COLORS),
      effect: roll(run, 'shop') < 0.3 ? pickWeighted(run, 'shop', EFFECTS).id : null,
    }));
  }
  if (kind === 'tiles') {
    const out = [];
    for (let k = 0; k < n; k++) {
      const taken = [...takenIds(run), ...out];
      const def = (roll(run, 'shop') < MONUMENT_CHANCE && randomTile(run, taken, { tier: 3, lean: false })) || randomTile(run, taken);
      if (def) out.push(def.id);
    }
    return out;
  }
  return pickSome(run, 'shop', PACK_POOL[kind], n);
}

/**
 * Choose from an open pack. An effect needs a second step: which block gets it. Returns what was
 * taken, and `done` once the pack is used up. A Wishbone's pick needs no room, as it takes the
 * Wishbone's place. Other crowns and boosters do: they can be sold while the pack is open, to make some.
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
  const free = !!pack.wish;
  if (!free && roomFor(run, pack.kind) <= 0) return null;
  let out;
  if (pack.kind === 'blocks') out = { piece: addShape(run, choice) };
  else if (pack.kind === 'patterns') {
    run.patterns[choice] += hasTile(run, 'tradingcards') ? 2 : 1;
    out = { pattern: choice };
  } else if (pack.kind === 'boosters' || pack.kind === 'chaos') {
    run.boosters.push(choice);
    out = { booster: choice };
  } else if (pack.kind === 'tiles') {
    const bone = pack.wish && run.tiles.find((t) => t.uid === pack.wish);
    const tile = newTile(run, choice);
    if (bone) {
      tile.paid = bone.paid;
      run.tiles.splice(run.tiles.indexOf(bone), 1, tile);
    } else run.tiles.push(tile);
    out = { tile, wish: !!bone };
  } else {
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
  if (pack.kind === 'tiles') reprice(run);
  if (pack.left <= 0 || !pack.options.length) run.pack = null;
  out.done = !run.pack;
  return out;
}

/** Close the pack, leaving whatever is left in it. A bought effect card has to go to a block, and a Wishbone has to turn. */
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
  if (!def || run.phase !== 'play' || f.step !== 'place' || hasQuirk(run, 'lock')) return false;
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
      case 'devil': return canDeal(run);
      default: return true;
    }
  }
  if (target === undefined) {
    if (def.target === 'filled') return f.board.some((cell) => cell && cell.c >= 0);
    if (def.target === 'empty' || def.target === 'row') return freeCells(run).length > 0;
    if (def.target === 'cell') return f.board.some(Boolean);
    if (def.id === 'monster') return bites(run) > 0;
    return f.tray.some((id, slot) => id != null && (def.id === 'eraser' ? canErase(run, slot) : canPlay(run, slot)));
  }
  if (def.id === 'monster') { const slots = [].concat(target); return slots.length > 0 && slots.length <= BITES && canErase(run, ...slots); }
  if (def.target === 'shape') return def.id === 'eraser' ? canErase(run, target) : canPlay(run, target);
  if (!map.on[target]) return false;
  const shut = blocked(run); // a champion's squares can't be filled
  if (def.target === 'empty') return !f.board[target] && !shut.includes(target);
  if (def.target === 'filled') return !!f.board[target] && f.board[target].c >= 0;
  if (def.target === 'row') return map.rows[rowOf(target)].some((cell) => !f.board[cell] && !shut.includes(cell));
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

/** The Tower crowns a Sacrifice can bring: the ones not on the shelf yet. */
const rares = (run) => openCrowns(run).filter((t) => t.tier === 2 && !owns(run, t.id));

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

/** A Genie Lamp's mark on a booster used once: never more marks than boosters of that kind. */
function trimWorn(run) {
  run.worn = (run.worn || []).filter((id, k, all) => all.slice(0, k + 1).filter((x) => x === id).length <= run.boosters.filter((x) => x === id).length);
}
/** True if this booster has been used once already with a Genie Lamp. */
export const isWorn = (run, i) => {
  const id = run.boosters[i];
  return run.boosters.slice(0, i + 1).filter((x) => x === id).length <= (run.worn || []).filter((x) => x === id).length;
};

/**
 * Does a used booster stay? A Copy Machine keeps the first one of each level. A Genie Lamp keeps
 * each one once, and marks it.
 */
function keepBooster(run, i) {
  const f = run.level;
  const id = run.boosters[i];
  if (!f.copied && hasTile(run, 'copier')) {
    f.copied = true;
    return 'copy';
  }
  if (!hasTile(run, 'genie')) return null;
  run.worn ||= [];
  if (!isWorn(run, i)) {
    run.worn.push(id);
    return 'genie';
  }
  run.worn.splice(run.worn.indexOf(id), 1);
  return null;
}

/** Takes a block out of the tray and out of the bag for good, and says what it was. */
function takeOut(run, slot) {
  const id = run.level.tray[slot];
  untint(run, id);
  const { shape, color, effect } = pieceOf(run, id);
  run.bag = run.bag.filter((p) => p.id !== id);
  run.level.tray[slot] = null;
  return { shape, color, effect };
}

/** New blocks for the slots that were just emptied, while there are any. Without one, the tray wants one less. */
function refill(run, ev, slots) {
  const f = run.level;
  for (const slot of slots) f.tray[slot] = drawShape(f, run);
  f.need = Math.min(f.need, f.tray.filter((id) => id != null).length);
  tintTray(run);
  for (const slot of slots) if (f.tray[slot] != null) ev.push({ t: 'refill', slot, id: f.tray[slot] });
}

/** Use the booster in slot `i`. `target`: the space, row or tray slot it needs, or a list of slots for a Trash Monster. */
export function useBooster(run, i, target) {
  const def = BOOSTER[run.boosters[i]];
  if (!canUse(run, i, target) || (def.target !== 'none' && target === undefined)) return null;
  const f = run.level;
  const area = target === undefined || def.target === 'shape' ? [] : reachOf(run, i, target);
  const kept = keepBooster(run, i);
  const ev = [{ t: 'booster', id: def.id, kept }];
  if (!kept) {
    run.boosters.splice(i, 1);
    trimWorn(run);
  }
  f.boosted++;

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
      tintTray(run);
      ev.push({ t: 'deal', tray: [...f.tray], ...trays(f), again: true });
      break;
    }
    case 'doubleup':
      f.doubled = true;
      break;
    case 'patch': {
      const gaps = area.filter((cell) => !f.board[cell] && !blocked(run).includes(cell))
        .sort((a, b) => Math.abs(a - target) - Math.abs(b - target)).slice(0, 3);
      for (const cell of gaps) f.board[cell] = { c: rollInt(run, 'luck', COLORS.length), g: null, t: f.trayNo };
      sprout(f, ev, 'square', gaps);
      settle(run, ev, { cells: gaps });
      break;
    }
    case 'spare':
      addTrays(run, ev, 1);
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
      const copy = addShape(run, { shape, color: f.tint[f.tray[target]] ?? color, effect });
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
    case 'eraser':
      ev.push({ t: 'erased', slot: target, piece: takeOut(run, target) });
      refill(run, ev, [target]);
      break;

    // ---- chaos
    case 'coinflip': {
      const heads = roll(run, 'luck') < 0.5;
      const was = f.score;
      f.score = heads ? f.score * 2 : Math.floor(f.score / 2);
      run.stats.score = Math.max(run.stats.score, f.score);
      ev.push({ t: 'flip', heads, before: was, score: f.score });
      break;
    }
    case 'blackhole': {
      const cells = area.filter((cell) => f.board[cell]);
      // What it swallows comes back as Points on the next clear: real squares only, not stones or Player 2's.
      const gain = HOLE_POINTS * cells.filter((cell) => f.board[cell].c >= 0 && !f.board[cell].k && !f.board[cell].p2).length;
      for (const cell of cells) f.board[cell] = null;
      f.pull = (f.pull || 0) + gain;
      ev.push({ t: 'smash', cells, at: target, area: def.area, word: 'Black Hole!', gain, pull: f.pull });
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
      ev.push({ t: 'jackpot', gain: 12, coins: run.coins });
      addTrays(run, ev, -1);
      break;
    case 'devil': {
      // Your most played patterns go up a level; a tie goes to the one earlier in the list.
      const plays = run.stats.plays;
      const ups = PATTERNS.map((p) => p.id).sort((a, b) => (plays[b] || 0) - (plays[a] || 0)).slice(0, DEAL_PATTERNS);
      for (const id of ups) run.patterns[id]++;
      run.curse = (run.curse || 0) + 1;
      f.swaps = Math.max(0, f.swaps - 1);
      ev.push({ t: 'devil', swaps: f.swaps, curse: run.curse, ups });
      break;
    }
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
      const sold = fitPockets(run);
      ev.push({ t: 'sacrifice', gone: victim.id, uid: victim.uid, id: tile.id, fresh: tile.uid, sold, coins: run.coins });
      break;
    }
    case 'overtime':
      f.goal = roundGoal(f.goal * 1.25);
      ev.push({ t: 'overtime', goal: f.goal });
      addTrays(run, ev, 3);
      break;
    case 'midas': {
      const cells = [];
      f.board.forEach((cell, k) => { if (plain(cell)) { cell.g = 'gem'; cells.push(k); } });
      f.swaps = 0;
      ev.push({ t: 'midas', cells, swaps: f.swaps });
      break;
    }
    case 'dynamite': {
      // The Cross scores with the combo you have, three times over. Then the combo is gone.
      ev.push({ t: 'blast', at: target, cells: area });
      score(run, ev, { cells: [target], times: BLAST_TIMES, word: 'Dynamite' }, [rowOf(target)], [colOf(target)]);
      f.combo = 0;
      f.grace = graceSize(run);
      ev.push({ t: 'combo', combo: 0, grace: f.grace, lost: true });
      break;
    }
    case 'monster': {
      const slots = [].concat(target);
      ev.push({ t: 'eaten', slots, pieces: slots.map((slot) => takeOut(run, slot)) });
      refill(run, ev, slots);
      break;
    }
    default:
  }
  each(run, ev, 'used', def.id);
  recount(run);
  champBow(run, ev);
  advance(run, ev);
  return ev;
}

/** The Block King's Bow!: a booster used, and every block in the tray makes a quarter turn. */
function champBow(run, ev) {
  const c = champOf(run);
  const f = run.level;
  if (!knows(c, 'bow') || f.score >= f.goal || run.phase !== 'play') return;
  const slots = [];
  f.tray.forEach((id, slot) => {
    const piece = id == null ? null : pieceOf(run, id);
    if (!piece || SHAPES[piece.shape].turned === piece.shape) return;
    piece.shape = SHAPES[piece.shape].turned;
    slots.push(slot);
  });
  if (slots.length) ev.push({ t: 'champBow', slots });
}

// ================================================================ crowns you tap

/** What a Vending Machine asks for its next booster: the first one of a level is free. */
export const vendPrice = (run) => (run.level?.vended ? VENDING : 0);

/** What tapping this crown does right now: its `tap` from tiles.js, or null if it can't. */
export function canTap(run, uid) {
  const me = run.tiles.find((t) => t.uid === uid);
  const def = me && TILE[me.id];
  if (!def?.tap || me.lent) return null;
  const f = run.level;
  const { when } = def.tap;
  const playing = run.phase === 'play' && f?.step === 'place' && when !== 'shop';
  if (!playing && !(run.phase === 'shop' && !run.pack && when !== 'play')) return null;
  switch (me.id) {
    case 'shredder': return !run.shop.smashed && bagSize(run) > MIN_BAG ? def.tap : null;
    case 'volcano': return f.waiting > 0 ? def.tap : null;
    case 'claw': return { ...def.tap, word: me.off ? 'Switch on' : 'Switch off' };
    case 'timemachine': return f.snap && !f.rewound ? def.tap : null;
    case 'vending': return run.coins >= vendPrice(run) && pocketsUsed(run) < pocketSize(run) ? def.tap : null;
    case 'brush': return me.used !== trayKey(run) && f.tray.some((id) => id != null) ? def.tap : null;
    case 'easel': return me.used !== run.stats.levels ? def.tap : null;
    case 'tweezers': return me.used !== trayKey(run) && f.tray.some((id, slot) => canPlay(run, slot) && pieceOf(run, id).shape !== 'dot') ? def.tap : null;
    case 'cubby': return me.held ? { word: 'Bring it back', when: 'play' } : f.tray.some((id, slot) => canPlay(run, slot)) ? def.tap : null;
    // Not while a champion is on the board: its guards, cages and naps stay where they are.
    case 'top': return me.used !== trayKey(run) && !f.champ ? def.tap : null;
    case 'lootbag': return me.used !== run.stats.levels && f.board.some((cell) => cell && cell.c >= 0 && !cell.k) ? def.tap : null;
    case 'paintballoon': return me.used !== run.stats.levels && f.tray.some((id) => id != null) ? def.tap : null;
    case 'whiteglove': return me.used !== run.stats.levels && f.tray.some((id, slot) => canPlay(run, slot) && fitsAnywhere(run, SHAPES[pieceOf(run, id).shape])) ? def.tap : null;
    default: return null;
  }
}

/** White Glove: where a block clears the most lines, and then where it fits most snugly. [row, column, cells], or null. */
function bestSpot(run, slot) {
  const f = run.level;
  const piece = pieceOf(run, f.tray[slot]);
  const shape = SHAPES[piece.shape];
  const { h, w } = mapOf(run);
  let best = null;
  let top = -1;
  for (let r = 0; r + shape.h <= h; r++) {
    for (let c = 0; c + shape.w <= w; c++) {
      if (!fits(run, shape, r, c)) continue;
      const cells = shape.cells.map(([y, x]) => at(r + y, c + x));
      const board = f.board.slice();
      for (const i of cells) board[i] = { c: piece.color };
      const { rows, cols } = fullLines(run, board);
      const n = (rows.length + cols.length) * 100 + snug(run, cells);
      if (n > top) { top = n; best = [r, c, cells]; }
    }
  }
  return best;
}

/** This tray of this level, for crowns that work once a tray. */
const trayKey = (run) => run.stats.levels * 100 + run.level.trayNo;

/**
 * Tap a crown. `target` is what it asked for: a tray slot for 'shape', a color for 'color',
 * { slot, color } for the Paint Brush, or the id of a block for 'bag'. Returns the events, or null if it can't.
 */
export function tapTile(run, uid, target) {
  if (!canTap(run, uid)) return null;
  const me = run.tiles.find((t) => t.uid === uid);
  const f = run.level;
  const ev = [{ t: 'tap', uid, id: me.id }];
  const color = (k) => Number.isInteger(k) && k >= 0 && k < COLORS.length;
  switch (me.id) {
    case 'volcano':
      erupt(run, ev);
      advance(run, ev);
      return ev;
    case 'claw':
      me.off = !me.off;
      return ev;
    case 'shredder':
      return smash(run, target) === 'ok' ? ev : null;
    case 'timemachine':
      rewind(run);
      return [{ t: 'rewind', uid }];
    case 'vending':
      run.coins -= vendPrice(run);
      if (run.phase === 'shop') spent(run, vendPrice(run));
      f.vended = true;
      giftBooster(run, ev, uid);
      return ev;
    case 'brush': {
      const { slot, color: k } = target || {};
      if (!canPlay(run, slot) || !color(k)) return null;
      const id = f.tray[slot];
      if (id in f.tint) f.tint[id] = k; // for good, under the tray's colors
      if (!(id in f.tint)) pieceOf(run, id).color = k;
      me.used = trayKey(run);
      ev.push({ t: 'repaint', slots: [slot], color: k });
      return ev;
    }
    case 'easel': {
      if (!color(target)) return null;
      me.n = target;
      me.used = run.stats.levels;
      tintTray(run);
      ev.push({ t: 'repaint', slots: f.tray.map((id, slot) => (id == null ? -1 : slot)).filter((s) => s >= 0), color: target });
      return ev;
    }
    case 'tweezers': {
      if (!canPlay(run, target)) return null;
      const piece = pieceOf(run, f.tray[target]);
      if (piece.shape === 'dot') return null;
      const dot = addShape(run, { shape: 'dot', color: piece.color, effect: piece.effect });
      dot.temp = true;
      toss(run, piece.id);
      f.tray[target] = dot.id;
      me.used = trayKey(run);
      me.n = (me.n || 0) + 8;
      ev.push({ t: 'shrunk', slots: [target], tray: [...f.tray] });
      return ev;
    }
    case 'cubby': {
      if (me.held) {
        const id = me.held;
        me.held = null;
        if (pieceOf(run, id)) {
          const k = f.tray.indexOf(null);
          if (k >= 0) f.tray[k] = id; else f.tray.push(id);
          (me.back ||= []).push(id);
          f.need++;
          tintTray(run);
        }
        ev.push({ t: 'deal', tray: [...f.tray], ...trays(f), again: true });
        return ev;
      }
      if (!canPlay(run, target)) return null;
      me.held = f.tray[target];
      untint(run, me.held);
      f.tray[target] = null;
      f.need = Math.max(0, f.need - 1);
      ev.push({ t: 'stash', slot: target, uid });
      advance(run, ev);
      return ev;
    }
    case 'top':
      me.used = trayKey(run);
      me.n = 10;
      spinBoard(run, ev);
      advance(run, ev);
      return ev;
    case 'lootbag': {
      if (!color(target)) return null;
      const cells = mapOf(run).cells.filter((i) => f.board[i] && f.board[i].c === target && !f.board[i].k);
      if (!cells.length) return null;
      for (const i of cells) f.board[i] = null;
      const gain = cells.length;
      run.coins += gain;
      me.used = run.stats.levels;
      ev.push({ t: 'loot', cells, gain, coins: run.coins, uid });
      recount(run);
      return ev;
    }
    case 'paintballoon': {
      const { slot, color: k } = target || {};
      const id = f.tray[slot];
      if (id == null || !color(k)) return null;
      // A block in the tray shows its color; one a Crayon Box or an Easel tinted keeps its own in f.tint.
      const from = pieceOf(run, id).color;
      if (from === k) return null;
      const slots = f.tray.map((tid, s) => (tid != null && pieceOf(run, tid).color === from ? s : -1)).filter((s) => s >= 0);
      for (const p of run.bag) {
        if (p.color === from) p.color = k;
        if (f.tint[p.id] === from) f.tint[p.id] = k;
      }
      const cells = mapOf(run).cells.filter((i) => f.board[i] && f.board[i].c === from && !f.board[i].k);
      for (const i of cells) f.board[i].c = k;
      me.used = run.stats.levels;
      if (cells.length) ev.push({ t: 'paint', cells, color: k, uid });
      ev.push({ t: 'repaint', slots, color: k });
      return ev;
    }
    case 'whiteglove': {
      if (!canPlay(run, target)) return null;
      const spot = bestSpot(run, target);
      if (!spot) return null;
      const placed = place(run, target, spot[0], spot[1]);
      if (!placed) return null;
      me.used = run.stats.levels;
      // The hand carries the block over: the screen shows that instead of a plain drop.
      const drop = placed.find((e) => e.t === 'place');
      return [...ev, { t: 'helped', slot: target, cells: drop.cells, color: drop.color, effect: drop.effect, uid }, ...placed.filter((e) => e !== drop)];
    }
    default:
      return null;
  }
}

/** Time Machine: a copy of the whole run at the start of each tray, without the copy before it. */
function snapshot(run) {
  const { snap, ...level } = run.level;
  return JSON.parse(JSON.stringify({ ...run, level }));
}
function rewind(run) {
  const { snap } = run.level;
  const back = JSON.parse(JSON.stringify(snap));
  for (const key of Object.keys(run)) delete run[key];
  Object.assign(run, back);
  run.level.snap = snap;
  run.level.rewound = true;
}

// ================================================================ the test panel

/** Makes something happen now, for the secret test panel: 'win', 'lose', 'myturn' or 'print'. Returns the events, or null. */
export function cheat(run, what) {
  const f = run.level;
  if (run.phase !== 'play' || !f) return null;
  const ev = [];
  if (what === 'win') {
    f.score = Math.max(f.score, f.goal);
    ev.push({ t: 'cheat', score: f.score });
    advance(run, ev);
  } else if (what === 'lose') gameOver(run, ev);
  else if (what === 'time') {
    if (!f.clock) return null;
    f.clock.left = Math.min(f.clock.left, STRETCH_MS + 5000); // nearly the last stretch
    ev.push({ t: 'clock', left: f.clock.left, total: f.clock.total });
  } else if (what === 'trays') {
    // On to the last tray of the set.
    f.from = f.trayNo - (f.trayMax - (f.from || 0));
    f.trayMax = f.trayNo;
    ev.push({ t: 'trays', ...trays(f), n: 0 });
  } else if (TRICKS[what]) {
    if (TRICKS[what](run, ev) === false) return null;
  }
  return ev.length ? ev : null;
}

/** His tricks, one at a time, for the test panel. */
const TRICKS = {
  myturn: myTurn, print: handprint, moveit: moveIt, crowns: grabCrown, nobin: noBin, player2, hold: holdTray, slam, trayswap: traySwap,
  threed: (run, ev) => threeD(run, ev, !run.level.threed),
  rewind: (run, ev) => { if (!run.level.rew) return false; rewTray(run, ev); return true; },
  act: (run, ev) => { const p = run.level.proto; if (!p) return false; p.skew++; nextAct(run, ev, p.act + 1); return true; },
};

/** For the test panel: fills the crown shelf with random crowns, as a shop would offer them. */
export function giveCrowns(run) {
  while (run.tiles.length < shelfSize(run)) {
    const def = randomTile(run, takenIds(run), { lean: false });
    if (!def) break;
    run.tiles.push(newTile(run, def.id));
  }
  fitPockets(run);
}

/**
 * For the test panel: what a real run had when it got to 6-3 (kits.js), so that a fight started there is as hard as
 * in a run. At an earlier level it is less: the crowns come in the first shops, and all the rest grows with about the
 * square of the levels passed.
 */
export function giveKit(run, { crowns, patterns, prints, blocks, boosters, coins }) {
  const past = (run.stage - 1) * 3 + run.round;
  if (run.proto || !past) return; // nothing helps in his game, and a run starts with nothing
  const part = (n) => Math.round(n * (past / (LAST_STAGE * 3 - 1)) ** 2);
  for (const { id, max } of POWERS) if (part(prints[id] || 0)) run.powers[id] = Math.min(max, part(prints[id]));
  for (const [id, level] of Object.entries(patterns)) run.patterns[id] = 1 + part(level - 1);
  run.tiles = [];
  for (const [id, n] of Object.entries(crowns).slice(0, Math.ceil(past * 1.5))) {
    const tile = addTile(run, id);
    if (n) tile.n += part(n - tile.n); // how far it has grown
  }
  while (run.tiles.length > shelfSize(run)) run.tiles.pop(); // with fewer blockprints there can be less room
  fitCrowns(run);
  const plain = shuffle(run, 'bag', run.bag.filter((p) => !p.effect));
  for (const [effect, n] of Object.entries(blocks)) for (const p of plain.splice(0, part(n))) p.effect = effect;
  run.boosters = boosters.slice(0, pocketSize(run));
  run.coins = Math.max(run.coins, Math.min(coins, part(coins)));
  prepare(run);
}

// ================================================================ misc

/** Words for the crown's current state. */
export const tileText = (tile, run) => TILE[tile.id].text(tile, run);
export const boosterText = (id) => BOOSTER[id].text;
export const patternLevel = (run, id) => run.patterns[id];
export function patternValue(run, id, level = run.patterns[id]) {
  const p = PATTERN[id];
  const n = level - 1;
  return { points: p.points + p.upPoints * n, boost: p.boost + p.upBoost * n };
}

/**
 * Saved runs from an older version of the rules are not loaded, and neither are runs on a board
 * that has another size by now.
 */
export const isValidSave = (run) => !!run && run.v === SAVE_VERSION && Array.isArray(run.bag) && run.level?.board.length === mapOf(run).on.length;
