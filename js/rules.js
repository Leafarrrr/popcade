// The rules, and nothing else: no drawing and no sound in here. A move changes the run at once and returns a list
// of events, in the order they happen, and the screen plays them back.
//
//   1. Pop lines to fill the bar. A full bar wins.
//   2. No block fits: one of 3 hearts is gone, and three small blocks come. The board is never wiped.
//   3. Every few trays something comes, on squares that were marked a tray before. There is always a way to stop it:
//      cover a mark on a free square, and pop a mark on one of yours.
//   4. Bosses have 3 bars, champions have 5, and with each bar they do more. One pop breaks one bar at most. Who is beaten
//      at his own trick is knocked out for a tray, and then everything that pops counts double.
//   5. Popping again and again builds a combo, and the combo multiplies every pop.
//   6. Crowns, patterns and Blockprints add to a pop, or bend one of these rules (crowns.js, goods.js). Two crowns of one
//      build switch on the trick of that build, and more of them make it better (sets.js).
//   7. Boosters do one thing, once, whenever the player likes.
//   8. The map is the board, with one rule of its own, and the token says how hard it is (maps.js).
import { SHAPES } from './shapes.js';
import { CROWNS, LIST, N, erupts, extraSwaps, fresh, halfOf, has, heartsOf, here, lampsOf, matching, payOf, scoops, shelfOf, steps, timesOf, trayOf, useful, without } from './crowns.js';
import { B, BOOSTER, RESCUE, V, levelOne, power } from './goods.js';
import { T, gradeOf, setOf } from './sets.js';
import { BLUE, BOSSES, CHAMPS, FIGHTS, LAST, MEETINGS, PARTS, RED, SIGNS, STOP, WHOLE, gameOf, levelAt, placeAt, sooner, stageAt } from './bosses.js';
import { BIG, LENT, MAP, SIZE, at, colOf, framed, isPlain, mapOf, picsOf, rowOf, rulesOf, wholeOf } from './maps.js';

export * from './crowns.js';
export * from './goods.js';
export * from './sets.js';
export * from './bosses.js';
export * from './maps.js';

/** The board of the run at hand. Everything that is asked about a run from outside looks at its map first, and so does the screen before it shows one. */
let map = MAP.classic;
let who = null; // whose board this is: some crowns change what a full line is, and what falls
export const look = (run) => { who = run; map = mapOf(run); return map; };
/** The screen can still show the board before it. Then the helpers that aren't given a run count on that one. */
export const see = (on) => { map = on; };
const upTo = (n) => Array.from({ length: n }, (_, k) => k);
/** The squares of a row or a column. A line jumps over a hole in the board. */
export const lineOf = (way, n, on = map) => (way === 'row' ? on.rows : on.cols)[n].slice();

export const SWEEP = 300;                // the whole board empty after a pop
export const BLOCKED = 200;              // every mark met in time

export const FAR = 3;                    // a square that tumbles this far can turn to stone
export const STRIKE = 80;                // a guard of the King who goes along with a line
export const KING = 400;                 // and the King himself
export const CRUMB = 60;                 // each square that comes back out of Sprinkles
export const JACKPOT = 777;              // three of a kind on Bandit's reels
export const TEARS = 0.15;               // how much of her bar Sweetheart cries full again
export const HELP = 0.3;                 // how much of a half comes back when Spark helps Splash up, or the other way around
export const ALONE = 1;                  // and after how many trays that is
export const TAKES = 0.05;               // how much of his bar fills up again with each line that he finishes

export const SAFE = 3;                   // how many pops it takes to open Big Shot's safe
export const DRY = 3;                    // this many rows always stay above Leaky's water
export const HEEL = 60;                  // each stone The Giant breaks himself
export const LIMP = 3;                   // and with so many at once he is knocked out
export const DRIP = 0.03;                // how much of a bar leaks out with each drip
export const FOG = 2;                    // how many trays a handprint stays on the glass
export const GREY = 0.1;                 // how much of a pop each square of Player 2 takes

/** The bag: the 28 blocks a run of Popcade starts with, each in its own color. */
export const BAG = 'dot:0 h2:4 v2:2 h3:0 v3:1 h4:1 v4:1 h5:2 v5:1 q2:3 q2:1 q3:0 r23:2 r32:3 c1:3 c2:2 c3:2 c4:0 l1:0 l2:4 j1:4 j2:4 t1:0 t3:3 s1:1 z2:4 b1:2 b3:3'
  .split(' ').map((x) => { const [s, c] = x.split(':'); return { s, c: Number(c) }; });
/** The same number of blocks, and none of them has more than 4 squares. */
const SMALL_BAG = 'dot:0 dot:3 h2:4 h2:1 v2:2 v2:0 h3:0 h3:3 v3:1 v3:4 h4:1 v4:2 c1:3 c2:2 c3:2 c4:0 c1:1 c3:4 q2:3 q2:1 q2:0 d1:2 d2:4 t1:0 t2:3 l1:1 j2:4 s1:2'
  .split(' ').map((x) => { const [s, c] = x.split(':'); return { s, c: Number(c) }; });
export const BAG_SIZE = BAG.length;
const bags = {};
/** The blocks of a map: small ones, or only some colors, or just the usual ones. */
export function bagOf(on = map) {
  bags[on.id] ||= (on.bag === 'small' ? SMALL_BAG : BAG).map((p, k) => (on.colors ? { ...p, c: on.colors[k % on.colors.length] } : p));
  return bags[on.id];
}
/** And only big ones, for the level with those. */
const HUGE_BAG = 'h5:2 h5:0 v5:1 v5:3 r23:2 r23:4 r32:3 r32:1 q3:0 q3:4 b1:4 b2:2 b3:3 b4:0 x1:1'
  .split(' ').map((x) => { const [s, c] = x.split(':'); return { s, c: Number(c) }; });
/** The blocks this fight hands out. */
const packOf = (run) => (run.fight.hand ? HUGE_BAG : bagOf(mapOf(run)));
const SMALL = ['dot', 'h2', 'v2', 'c1', 'c2', 'c3', 'c4', 'h3', 'v3'];
const LEAF = 2; // the green of a Slime Jar's slime

// ---------------------------------------------------------------- who the player meets

/** All that is known about the nth fight. The last one has something new with every meeting, and a game of his own. */
export function foeOf(run, n = run.n) {
  const { id } = run.fights[n];
  if (id !== LAST) return FIGHTS[id];
  return mapOf(run).proto ? gameOf(run.acts) : MEETINGS[(run.meeting || 1) - 1];
}
/** Whose moves they are in this bar. He is the only one who borrows them. */
export const actorOf = (run, bar = run.fight.bar) => { const { id, phases } = foeOf(run); return phases[Math.min(bar, phases.length - 1)].who || id; };
/** Where a fight is in the run: how long its bars are, and what it pays. */
export const placeOf = (run, n = run.n) => placeAt(run.fights[n].at);
/** The stage a run is in, and whether the fight at hand is the last one of its stage. */
export const stageOf = (run, n = run.n) => stageAt(run.fights[n].at);
/** The name of the level a run is at: the next one, once its fight is won. */
export const levelOf = (run) => run.fights[Math.min(run.fights.length - 1, run.n + (run.fight?.phase === 'won' ? 1 : 0))].at;
/** The parts of an attack: `gum*3 grab:4` is three times `gum`, and `grab` with a 4. */
const partsOf = (text) => text.split(' ').flatMap((x) => {
  const [, way, n, times] = x.match(/^([a-z]+\d?)(?::(\d+))?(?:\*(\d+))?$/);
  return Array.from({ length: Number(times || 1) }, () => ({ way, n: Number(n || 0) }));
});
/** How many points each bar of the nth fight takes. */
export function sizesOf(run, n = run.n) {
  const { phases, tune = 1, size = placeOf(run, n).size } = foeOf(run, n);
  const longer = mapOf(run).proto ? (bar) => LENT[phases[bar].who]?.bars || 1 : () => mapOf(run).bars || 1;
  return phases.map((_, bar) => Math.round((size[Math.min(bar, size.length - 1)] * tune * longer(bar) * (run.test?.tiny ? 0.1 : 1)) / 50) * 50);
}
/** What the other side does now, as hard as this run is. */
export function phaseOf(run, bar = run.fight.bar) {
  const def = foeOf(run);
  const { stage } = placeOf(run);
  const phase = def.phases[Math.min(bar, def.phases.length - 1)];
  const k = rulesOf(run).pace;
  const mine = (x) => { const v = typeof x === 'function' ? x(stage) : x; return Array.isArray(v) ? v[k] : v; };
  const every = Math.max(1, mine(phase.every) - (def.boss ? sooner(stage) : 0)) + (power(run, 'extratray') ? V.wait : 0);
  const now = phase.rounds ? phase.rounds[(run.fight.round || 0) % phase.rounds.length] : phase; // attacks that take turns
  const attack = now.reels ? [] : partsOf(mine(now.attack));
  const say = (x) => (typeof x === 'function' ? x(attack.length) : mine(x)).replace('{trays}', every === 1 ? 'every tray' : `every ${every} trays`).replace(/^./, (c) => c.toUpperCase());
  return {
    size: sizesOf(run)[Math.min(bar, def.phases.length - 1)],
    every, attack, reels: now.reels || 0, trick: phase.trick || now.trick || {}, shout: phase.shout, does: say(phase.does), what: say(now.what),
  };
}

/** What the next fight does, in a few words: the shop says it. Whoever takes a fight over that isn't his keeps it to himself. */
export function aheadOf(run, n = run.n + 1) {
  look(run);
  const { as, id, ...rest } = run.fights[n];
  const next = { ...run, n, fights: run.fights.map((x, k) => (k === n ? { ...rest, id: as || id } : x)), fight: { bar: 0, round: 0 } };
  return phaseOf(next, 0).does;
}

/**
 * The fights of a run: before each of its two bosses, and before the champion of the map, a plain level and one with a
 * rule of its own, in any order. `seen`: whom the player met lately, the last one at the end. `first`: the player's very
 * first run, which begins with two plain levels.
 */
export function lineup(run, seen = [], first = false) {
  if (mapOf(run).proto) return [{ id: LAST, at: 'his' }];
  const used = new Set();
  const start = first ? ['pebbles', levelFor(run, 1, used)] : roll(run) < 0.5 ? ['pebbles', levelFor(run, 1, used, true)] : [levelFor(run, 1, used, true), levelFor(run, 1, used)];
  const all = [...start, foeFrom(run, BOSSES[1], seen), ...twoFor(run, 2, used), foeFrom(run, BOSSES[2], seen), ...twoFor(run, 3, used), mapOf(run).champ].map((id, n) => ({ id, at: levelAt(n) }));
  if (rulesOf(run).last) { const end = all[all.length - 1]; Object.assign(end, { id: LAST, as: end.id }); } // somebody else takes the champion's place
  return all;
}
/** A kind of level for this stage that isn't in `used` yet. `twist`: one with a rule of its own. Big blocks don't come where the map has only small ones. */
function levelFor(run, stage, used, twist = false) {
  const { id } = pick(run, Object.values(FIGHTS).filter((f) => f.stages?.includes(Math.min(STAGES, stage)) && !!f.twist === twist && !used.has(f.id) && !(f.id === 'huge' && mapOf(run).bag === 'small')));
  used.add(id);
  return id;
}
/** The two levels before a boss, in any order. */
const twoFor = (run, stage, used) => shuffled(run, [levelFor(run, stage, used), levelFor(run, stage, used, true)]);
/** Someone new, or else one of those they haven't seen for longest. */
function foeFrom(run, list, seen) {
  const fresh = list.filter((id) => !seen.includes(id));
  return pick(run, fresh.length ? fresh : list.slice().sort((a, b) => seen.lastIndexOf(a) - seen.lastIndexOf(b)).slice(0, Math.ceil(list.length / 3)));
}
/** A run is won after this many stages. */
export const STAGES = 3;
/** The run is won, and it goes on: one more stage each time, longer and harder than the last. Every third one ends with the champion. */
export function goOn(run) {
  if (run.fight?.phase !== 'won' || run.n + 1 < run.fights.length || mapOf(run).proto) return false;
  look(run);
  const stage = stageOf(run) + 1;
  const used = new Set(run.fights.slice(-3).map(({ id }) => id));
  const seen = run.fights.map(({ id }) => id);
  const ids = [...twoFor(run, stage, used), stage % 3 ? foeFrom(run, [...BOSSES[1], ...BOSSES[2]], seen) : mapOf(run).champ];
  const pics = shuffled(run, Object.keys(picsOf(map)));
  ids.forEach((id, k) => run.fights.push({ id, at: `${stage}-${k + 1}`, pic: pics[k % pics.length] }));
  return true;
}
/** A fight by itself, at the place it has in a run. */
const alone = (id) => ({ id, at: id === 'pebbles' || FIGHTS[id].steps ? '1-1' : FIGHTS[id].last ? '3-3' : BOSSES[1].includes(id) || BOSSES[2].includes(id) ? '2-3' : '2-1' });

// ---------------------------------------------------------------- chance: a seed always plays out the same way

function seedOf(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 13), 0x5bd1e995);
  return (h ^ (h >>> 15)) >>> 0;
}
export function roll(run) {
  const a = (run.rng + 0x6d2b79f5) | 0;
  run.rng = a;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const pick = (run, list) => list[Math.floor(roll(run) * list.length)];
export function shuffled(run, list) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(roll(run) * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}
/** The colors this run's blocks come in, when they aren't all there: a map can have just some, and with a Paint Balloon there are two. */
const colorsOf = (run) => (has(run, 'paintballoon') ? [RED, BLUE] : mapOf(run).colors);
const color = (run) => { const colors = colorsOf(run); return colors ? pick(run, colors) : Math.floor(roll(run) * 5); };

// ---------------------------------------------------------------- the board

export const isStone = (cell) => cell?.k === 'stone';
/** Big Shot's safe: four stones in one that no hammer gets through. Only what pops opens it. */
export const isSafe = (cell) => cell?.s === 'safe';
const isSquare = (cell) => !!cell && !isStone(cell);
/**
 * Somebody who is on the board himself: a guard of the King, the King on his 2 by 2 squares, Sprinkles in his tunnel, Mochi
 * in his box, or Speedy. They fill a line like a block of yours.
 */
const WALKERS = new Set(['guard', 'king', 'mouse', 'loaf', 'speedy']);
export const walks = (cell) => WALKERS.has(cell?.k);
const filled = (board) => board.reduce((n, cell) => n + (cell ? 1 : 0), 0);
/** Does this block have a hammer? Big ones do, and with a Steamroller they all do. */
export const hammer = (run, shape) => SHAPES[shape].size >= BIG - (power(run, 'heavy') ? V.heavy : 0) || has(run, 'steamroller');

/**
 * What a block may lie on, and how it comes down. `big`: its hammer crushes stones. `on`: with a Jelly Mold it melts into a
 * few squares of this color. `any`: a Slingshot shoots it out of its pocket onto anything. `drop`: it falls until something
 * holds it up, and `slip`: it slides that way until something stops it. `near`: it has to touch one of these squares.
 */
export function lies(run, { s, c = null }, slot = -1) {
  const f = run.fight;
  const any = slot >= KEPT && !f.shot && !!f.kept?.[slot - KEPT]?.pocket && has(run, 'slingshot');
  return { big: hammer(run, s), on: has(run, 'jellymold') ? c : null, any, drop: !!f.drop, slip: f.slip || null, near: (slot >= 0 && f.glue) || null };
}
/** Is what lies here in the way of it? 0: no. 1: not by itself, as it has the same color, but there can be too many of these. 2: yes. */
const stops = (cell, can) => (!cell || (cell.k === 'stone' ? (can.big || can.any) && !isSafe(cell) : can.any && !cell.k) ? 0 : !cell.k && !cell.g && cell.c === can.on ? 1 : 2);
/** Can this shape lie here? With a hammer it may lie on stones. `can`: see `lies`. */
export function fits(board, shape, r, c, can = { big: SHAPES[shape].size >= BIG }) {
  const { cells, h, w } = SHAPES[shape];
  if (r < 0 || c < 0 || r + h > map.h || c + w > map.w) return false;
  let over = 0;
  for (const [y, x] of cells) {
    const i = at(r + y, c + x);
    if (!map.on[i]) return false;
    const stop = stops(board[i], can);
    if (stop > 1 || (over += stop) > N.jelly) return false;
  }
  if (can.near && !can.any && !meets(can.near, shape, r, c)) return false;
  const way = can.slip || (can.drop ? 'down' : null);
  return !way || (can.any && hits(board, shape, r, c)) || propped(board, shape, r, c, way);
}
/** Does this shape touch one of these squares here? */
export const meets = (near, shape, r, c) => SHAPES[shape].cells.some(([y, x]) => { const i = at(r + y, c + x); return near.includes(i) || map.beside[i].some((j) => near.includes(j)); });
/** Is anything in the way of it here? What comes out of a Slingshot stops there and smashes it. */
const hits = (board, shape, r, c) => SHAPES[shape].cells.some(([y, x]) => board[at(r + y, c + x)]);
const chutes = {};
/** The columns of the board, each in as many pieces as a hole in it makes: what falls stops at the edge of that. */
export const shafts = () => (chutes[map.id] ||= map.cols.flatMap((col) => { const out = []; for (const i of col) if (out.length && out.at(-1).at(-1) + 8 === i) out.at(-1).push(i); else out.push([i]); return out; }));
/** Does something stop this shape here, which falls or slides that way: a square, a stone, or the edge of the board? */
function propped(board, shape, r, c, way = 'down') {
  const { cells } = SHAPES[shape];
  const [dy, dx] = STEP[way];
  return cells.some(([y, x]) => {
    if (cells.some(([a, b]) => a === y + dy && b === x + dx)) return false;
    const [to, on] = [r + y + dy, c + x + dx];
    return to < 0 || on < 0 || to >= map.h || on >= map.w || !map.on[at(to, on)] || !!board[at(to, on)];
  });
}
/** Where a block comes to rest that is let go here and slides that way, as [row, column]. */
export function glideTo(board, shape, r, c, way, any = false) { const [dy, dx] = STEP[way]; while (!(any && hits(board, shape, r, c)) && !propped(board, shape, r, c, way)) { r += dy; c += dx; } return [r, c]; }
/** And when it falls, as the row of its top. */
export const restOf = (board, shape, r, c, any = false) => glideTo(board, shape, r, c, 'down', any)[0];
export function hasRoom(board, shape, can) {
  const { h, w } = SHAPES[shape];
  if (can?.drop || can?.slip) can = { ...can, drop: false, slip: null }; // from there it can only fall, or slide
  for (let r = 0; r + h <= map.h; r++) for (let c = 0; c + w <= map.w; c++) if (fits(board, shape, r, c, can)) return true;
  return false;
}
/** The same shape turned around, a quarter at a time: what a Fidget Spinner can make of it. */
export function turnsOf(shape) { const out = [shape]; for (let s = SHAPES[shape].turned; s !== shape; s = SHAPES[s].turned) out.push(s); return out; }
/** Blocks that are kept beside the tray, bonus blocks and those in a pocket, have their places from this number on. */
export const KEPT = 100;
/** The block in this place of the tray, or beside it. */
export const blockAt = (f, slot) => (slot >= KEPT ? f.kept?.[slot - KEPT] : f.tray[slot]);
/** The places of all blocks the player has at hand. */
export const handOf = (f) => [...f.tray.flatMap((p, k) => (p ? [k] : [])), ...(f.kept || []).map((_, k) => KEPT + k)];
/** Can a Fidget Spinner still turn a block of this tray, or this one again? */
export const canSpin = (run) => has(run, 'spinner') && run.fight.spun < N.spins;
export const maySpin = (run, slot) => has(run, 'spinner') && (canSpin(run) || !!blockAt(run.fight, slot)?.spun);
/** Is there a place for this shape, with what this run's crowns can do? `spins`: can it be turned? `c` and `slot`: its color, and where it is. */
export const canGo = (run, shape, spins = canSpin(run), c = null, slot = -1) => { look(run); return (spins ? turnsOf(shape) : [shape]).some((s) => hasRoom(run.fight.board, s, lies(run, { s, c }, slot))); };
/** Can the block in this slot go anywhere? */
export const slotGoes = (run, k) => { const p = blockAt(run.fight, k); return !!p && canGo(run, p.s, maySpin(run, k), p.c, k); };

const FREE = { rows: [], cols: [], areas: [] };
/** Has whoever plays here this crown? */
const bends = (id) => !!who && has(who, id);
/** The rows and columns that are full. A stone stops both of its own, but not with a Wrecking Ball, and a `frozen` line can't pop. With a Disco Ball a line is as good as full when it has enough squares of one color. `areas`: what else pops just like a line, as lists of squares. With a Checkerboard these are full 3 by 3 squares, and with a Charm Bracelet squares of one color that hang together. From the row `frozen.wet` on they are under water, and can't pop either, and with `frozen.all` nothing does. */
export function fullLines(board, frozen = FREE) {
  if (frozen.all) return { rows: [], cols: [], areas: [] };
  const hard = bends('wrecker');
  const fills = hard ? (line) => line.every((i) => board[i]) && line.some((i) => isSquare(board[i])) : (line) => line.every((i) => isSquare(board[i]));
  const glows = bends('disco');
  const full = (lines, held) => lines.flatMap((line, n) => (line.length && !held.includes(n) && (fills(line) || (glows && shines(board, line) >= 0)) ? [n] : [])); // a frame can close a whole line
  const areas = [...(bends('checkerboard') ? map.patch(3, 3).filter((nine) => nine.every((i) => isSquare(board[i]))) : []), ...(bends('bracelet') ? chainsOf(board).filter((chain) => chain.length >= N.chain) : [])].filter((own) => frozen.wet == null || own.every((i) => rowOf(i) < frozen.wet));
  return { rows: full(map.rows, frozen.rows), cols: full(map.cols, frozen.cols), areas };
}
/** The squares of one color that hang together, chain by chain. */
export function chainsOf(board) {
  const bead = (i) => !!board[i] && !board[i].k && !board[i].g;
  const seen = new Set();
  return map.cells.flatMap((i) => {
    if (seen.has(i) || !bead(i)) return [];
    const chain = [i];
    seen.add(i);
    for (const x of chain) for (const j of map.beside[x]) if (!seen.has(j) && bead(j) && board[j].c === board[i].c) { seen.add(j); chain.push(j); }
    return [chain.sort((a, b) => a - b)];
  });
}
/** Those of these areas that count. Two that share a square are one. */
function distinct(areas) {
  const used = new Set();
  return areas.filter((own) => { if (own.some((i) => used.has(i))) return false; for (const i of own) used.add(i); return true; });
}
/** Is this one of a Checkerboard's 3 by 3 squares? Each of them counts as more than one line. Nine squares of one color, with a Charm Bracelet, can look just the same. */
export const isNine = (own) => own.length === 9 && own[2] - own[0] === 2 && own[8] - own[0] === at(2, 2) - at(0, 0) && !!who?.crowns.some((me) => me.id === 'checkerboard');
/** How many lines these areas count as, in all that they pay. */
export const worthOf = (areas = []) => distinct(areas).reduce((sum, own) => sum + (isNine(own) ? N.nine : 1), 0);
/** How many lines these are. */
export const howMany = ({ rows, cols, areas = [] }) => rows.length + cols.length + distinct(areas).length;
const cellsOf = (rows, cols, areas = []) => [...new Set([...rows.flatMap((r) => map.rows[r]), ...cols.flatMap((c) => map.cols[c]), ...areas.flat()])];
/** The full line that waits for another one, which is the trick of Big Pop. `f.ripe` is how many blocks it still waits. */
export const ripeOf = (f) => (f.ripe ? fullLines(f.board, f.frozen) : FREE);
/** The lines that can't pop, not even if somebody helps. Party Pooper only makes them wait. */
const heldBack = (f) => (f.party ? FREE : f.frozen);
/** And its squares. */
const heldOf = (f) => { const { rows, cols, areas } = ripeOf(f); return cellsOf(rows, cols, areas); };
/** Is this square right beside one of these lines? `inside`: the squares of the areas that pop with them. */
const beside = (i, rows, cols, inside = null) => map.beside[i].some((j) => (rowOf(j) !== rowOf(i) ? rows.includes(rowOf(j)) : cols.includes(colOf(j))) || !!inside?.has(j));
/** The color that has enough squares in this line for a Disco Ball, or -1. */
const shines = (board, line) => (!bends('wrecker') && line.some((i) => isStone(board[i])) ? -1 : [0, 1, 2, 3, 4].findIndex((c) => line.filter((i) => board[i] && !board[i].k && board[i].c === c).length >= N.disco));
/** The line with the most on it, leaving out the lines that pop anyway and the ones that can't. */
export function fullest(board, rows = [], cols = [], frozen = FREE) {
  let best = null;
  const count = (way, n, spots) => { const have = spots.filter((i) => board[i]).length; if (have && have > (best?.have || 0)) best = { way, n, have }; };
  map.rows.forEach((line, r) => { if (!rows.includes(r) && !frozen.rows.includes(r)) count('row', r, line.filter((i) => !cols.includes(colOf(i)))); });
  map.cols.forEach((line, c) => { if (!cols.includes(c) && !frozen.cols.includes(c)) count('col', c, line.filter((i) => !rows.includes(rowOf(i)))); });
  return best;
}
/** The lines that tip over with a Domino Run: next to one that pops, and next to those again, when they miss only one square. */
function tips(run, board, rows, cols) {
  if (!has(run, 'domino')) return [];
  const { frozen } = run.fight;
  const hard = has(run, 'wrecker');
  const out = [];
  const went = { row: new Set(rows), col: new Set(cols) };
  const queue = [...rows.map((n) => ['row', n]), ...cols.map((n) => ['col', n])];
  while (queue.length) {
    const [way, n] = queue.shift();
    const [all, held] = way === 'row' ? [map.rows, frozen.rows] : [map.cols, frozen.cols];
    for (const k of [n - 1, n + 1]) {
      const line = all[k];
      if (!line || went[way].has(k) || held.includes(k) || out.length >= N.dominoes) continue;
      if (line.filter((i) => !board[i]).length !== 1 || !line.every((i) => !board[i] || hard || isSquare(board[i]))) continue;
      went[way].add(k);
      out.push({ way, n: k, have: line.length - 1, by: 'domino' });
      queue.push([way, k]);
    }
  }
  return out;
}
/** What goes along with a block out of a pocket, with a bag of Marbles: itself, and all squares of its color that hang together with it. Once in a tray. */
function rolling(run, piece, slot, board, own) {
  if (slot < KEPT || !piece.pocket || run.fight.rolled || !has(run, 'marbles')) return [];
  const seen = new Set(own);
  const queue = own.slice();
  while (queue.length) for (const j of map.beside[queue.shift()]) { const cell = board[j]; if (cell && !seen.has(j) && !cell.k && !cell.g && cell.c === piece.c) { seen.add(j); queue.push(j); } }
  return seen.size > own.length ? [...seen] : [];
}
/** These squares, and all that hang together with them: a cat is one thing, however many squares it lies on, and so is the King. */
function whole(board, list) {
  const ties = new Set(list.map((i) => board[i]?.w).filter(Boolean));
  return ties.size ? map.cells.filter((i) => list.includes(i) || ties.has(board[i]?.w)) : list;
}
/** How many stones lie on these squares. */
const stones = (board, list) => list.filter((i) => !board[i].w).length + new Set(list.map((i) => board[i].w).filter(Boolean)).size;

/** The stones a block crushes when it lands here: those under its hammer, and with a Bulldozer those beside it. */
function underneath(run, board, spots, big) {
  const all = big && has(run, 'bulldozer') ? [...new Set([...spots, ...spots.flatMap((i) => map.beside[i])])] : spots;
  return whole(board, all.filter((i) => isStone(board[i]) && !isSafe(board[i])));
}
/** Where a block would set a Bowling Ball rolling: the free ends of every row with a stone in it, as [row, square, -1 on the left or 1 on the right]. */
export const alleysOf = (run, board = run.fight.board, { rows: held } = run.fight.frozen) => (!has(run, 'bowling') ? [] : map.rows.flatMap((row, r) => (!row.length || held.includes(r) || !row.some((i) => isStone(board[i])) ? [] : [[row[0], -1], [row.at(-1), 1]].flatMap(([i, side]) => (board[i] ? [] : [[r, i, side]])))));
/** What blows up with these stones, which is the trick of Smash: `cells` beside them or all around them, and `more` stones. `spared`: what stays, or goes anyway. `glass`: squares that blow up just like stones, with Stained Glass. */
function blast(run, board, from, spared, glass = []) {
  const grade = gradeOf(run, 'smash');
  const [cells, more, seen, queue] = [[], [], new Set([...spared, ...from]), [...(grade ? from : []), ...glass]];
  while (queue.length) {
    const i = queue.shift();
    for (const j of grade > 1 ? area(i, 3) : map.beside[i]) {
      if (seen.has(j) || !board[j] || isSafe(board[j])) continue;
      if (!isStone(board[j])) { seen.add(j); cells.push(j); } else if (grade > 2) for (const k of whole(board, [j])) if (!seen.has(k)) { seen.add(k); more.push(k); queue.push(k); }
    }
  }
  return { cells, more };
}
/** The rows that a Bowling Ball rolls along when a block lands on these squares: those with a stone in them where it is at the edge of the board. `crushed`: stones that are gone already, as it came down on them. */
function lanesOf(run, board, own, crushed) {
  if (!has(run, 'bowling')) return [];
  const { frozen } = run.fight;
  return map.rows.flatMap((row, r) => (row.length && !frozen.rows.includes(r) && (own.includes(row[0]) || own.includes(row.at(-1))) && row.some((i) => isStone(board[i]) || crushed.includes(i)) ? [r] : [])).slice(0, N.lanes);
}
/** Where the copy of a block lands that comes down on these squares, when everything lands twice: on those that are free. With a hammer it crushes stones too. */
function twinOf(run, spots, big) {
  const { board, twice } = run.fight;
  if (!twice) return [];
  const way = map.ways[map.flips];
  return spots.map((i) => way[i]).filter((i) => !spots.includes(i) && (!board[i] || (big && isStone(board[i]))));
}
/** How many sides of a block touch something: a square, a stone, or the edge of the board. `board`: with the block on it. */
const sidesOf = (board, spots) => spots.reduce((n, i) => n + 4 - map.beside[i].filter((j) => spots.includes(j) || !board[j]).length, 0);
/** The first and the last of these lines: a frame can have closed the ones outside of them. */
const ends = (lines) => { const on = lines.flatMap((line, n) => (line.length ? [n] : [])); return [on[0], on.at(-1)]; };
/** How many of these lines are at the edge of the board. */
const outer = (rows, cols) => rows.filter((r) => ends(map.rows).includes(r)).length + cols.filter((c) => ends(map.cols).includes(c)).length;

/**
 * What happens when these lines pop on this board: what goes with them, and what it pays. `how`: was it a block with a
 * hammer (`big`), the last one of its tray (`last`), its color (`color`), how many squares it has (`size`), how many of its
 * sides touch something (`sides`), where it lies (`own`), the stones it crushed there (`crushed`), what its Marbles take
 * along (`along`), which rows its Bowling Ball rolls along (`lanes`), and what pops besides these lines (`areas`). Changes nothing.
 */
function burst(run, board, rows, cols, { big = false, last = false, net = false, color: mine = -1, size = 0, sides = 0, own = [], crushed = [], along = [], areas = [], lanes = [] } = {}) {
  const f = run.fight;
  const inside = new Set(areas.flat());
  // Lines that aren't full, but have enough of one color.
  const disco = has(run, 'disco') ? [...rows.map((n) => ({ way: 'row', n, line: map.rows[n] })), ...cols.map((n) => ({ way: 'col', n, line: map.cols[n] }))].filter(({ line }) => line.some((i) => !board[i])).map(({ way, n, line }) => ({ way, n, c: shines(board, line) })) : [];
  const extra = lanes.filter((n) => !rows.includes(n)).map((n) => ({ way: 'row', n, have: map.rows[n].filter((i) => board[i]).length, by: 'bowling' }));
  rows = [...rows, ...extra.map(({ n }) => n)];
  const tipped = tips(run, board, rows, cols);
  const tip = tipped.length;
  extra.push(...tipped);
  for (const { way, n } of tipped) if (way === 'row') rows = [...rows, n]; else cols = [...cols, n];
  for (const by of [...(erupts(run) ? new Array(N.flow).fill('volcano') : []), ...(steps(run) ? ['slinky'] : [])]) {
    const line = fullest(board, rows, cols, f.frozen);
    if (line) { extra.push({ ...line, by }); [rows, cols] = line.way === 'row' ? [[...rows, line.n], cols] : [rows, [...cols, line.n]]; }
  }
  const lines = cellsOf(rows, cols, areas);
  const freed = lines.filter((i) => board[i]?.g); // gum: this time only the gum goes
  const gone = new Set(lines.filter((i) => !board[i]?.g));
  const squares = lines.filter((i) => isSquare(board[i]));
  const tones = [0, 0, 0, 0, 0];
  for (const i of squares) if (board[i].c >= 0) tones[board[i].c]++;
  let top = Math.max(...tones);
  const main = tones[mine] === top ? mine : tones.indexOf(top);
  const bombed = has(run, 'colorbomb') && top >= N.bombFrom ? map.cells.filter((i) => !gone.has(i) && !freed.includes(i) && board[i]?.c === main) : [];
  for (const i of bombed) { gone.add(i); squares.push(i); tones[main]++; top++; }
  const rolls = has(run, 'marbles') ? along.filter((i) => !gone.has(i) && !freed.includes(i) && isSquare(board[i])) : [];
  for (const i of rolls) { gone.add(i); squares.push(i); tones[board[i].c]++; if (board[i].c === main) top++; }
  const all = has(run, 'gong');
  const hurt = whole(board, map.cells.filter((i) => isStone(board[i]) && (all || gone.has(i) || beside(i, rows, cols, inside))));
  const broke = hurt.filter((i) => (all && !isSafe(board[i])) || gone.has(i) || board[i].hp <= 1);
  const cracked = hurt.filter((i) => !broke.includes(i));
  for (const i of broke) gone.add(i);
  const tint = has(run, 'stainedglass') ? hueOf(run) : null;
  const glass = tint == null ? [] : squares.filter((i) => board[i].c === tint && !board[i].k);
  const { cells: blown, more } = blast(run, board, [...broke, ...crushed], [...gone, ...freed, ...own], glass);
  for (const i of more) { broke.push(i); gone.add(i); }
  for (const i of blown) { gone.add(i); if (!board[i].k) { squares.push(i); if (board[i].c >= 0) tones[board[i].c]++; if (board[i].c === main) top++; } }
  const boom = (glass.length ? N.shard : T.boom) * blown.length;
  for (const i of whole(board, [...gone])) gone.add(i); // one square of the King, and all of him goes
  const men = [...gone].filter((i) => walks(board[i]));
  const age = squares.reduce((sum, i) => sum + Math.max(0, f.no - (board[i].n || 0)), 0);
  const looted = f.loot ? lines.filter((i) => gone.has(i) && board[i] && !board[i].k && board[i].c === f.loot.c).slice(0, phaseOf(run).trick.loot) : []; // the Color Thief's: these pay, and then they are stones
  for (const i of looted) gone.delete(i);
  const near = map.cells.filter((i) => isSquare(board[i]) && !walks(board[i]) && !gone.has(i) && !freed.includes(i) && !looted.includes(i) && beside(i, rows, cols, inside));
  const full = filled(board);
  const edge = has(run, 'pictureframe') ? outer(rows, cols) : 0;
  const x = {
    lines: rows.length + cols.length * (map.tall || 1) + worthOf(areas) + (scoops(run) ? 1 : 0) + edge, both: rows.length > 0 && cols.length > 0, dry: f.dry, big, last, net,
    combo: f.combo + (phaseOf(run).trick.party ? howMany({ rows, cols, areas }) : 1), // where everything waits for one big pop, each line of it counts
    swapped: f.armed, swaps: f.used, match: matching(run), half: full >= halfOf(run), left: full - [...gone].filter((i) => board[i]).length,
    squares: squares.length, tones, top, age, boom, bombed: bombed.length, tips: tip, along: rolls.length, rocks: broke.filter((i) => lines.includes(i)).length, beside: near.length, full,
    size, sides, colors: tones.filter(Boolean).length, again: f.again || 0, calm: f.calm || 0, green: f.no % N.green === 0, low: f.left <= phaseOf(run).size / 2,
    coins: run.coins, hearts: run.hearts, crowns: run.crowns.filter(here).length,
  };
  const pay = payOf(run, x);
  if (f.double) pay.gain *= 2;
  if (f.knock || f.lamp?.on === 'green') pay.gain *= 2;
  // A line with a block of his in it is stolen from him.
  const stolen = squares.filter((i) => board[i].k === 'his').length;
  if (stolen) pay.gain *= 2;
  const coins = f.midas ? B.midas * x.lines : 0;
  if (f.midas) pay.gain = 0;
  // Every square of Player 2 that goes along takes a share of it.
  const grey = squares.filter((i) => board[i].k === 'p2').length;
  const cut = Math.round(pay.gain * Math.min(0.8, GREY * grey));
  pay.gain -= cut;
  const idle = !counts(f, rows, cols);
  if (idle) pay.gain = 0;
  return { idle, rows, cols, areas, lines, squares, extra, disco, glass, bombed: [...bombed, ...rolls], main, men, broke, cracked: cracked.filter((i) => !gone.has(i)), freed, looted, blown, boom, gone: [...gone], splash: has(run, 'chameleon') ? near : [], x, coins, grey, cut, stolen, outer: edge, ...pay };
}
/** Do these lines fill the bar? In some levels only golden ones do, and all that pops with them. The others make room and keep the combo going. */
export const counts = (f, rows, cols) => !f.gold || rows.some((n) => f.gold.rows.includes(n)) || cols.some((n) => f.gold.cols.includes(n));
/**
 * How many blocks the full line of this board waits for another one, before it pops. 0: it pops now, as two lines do, or
 * the one that wins the fight. `was`: how long it was going to wait before this block came.
 */
function waitOf(run, board, rows, cols, how, was) {
  if (how.lanes.length || phaseOf(run).trick.party) return 0; // the ball is rolling, or they have all waited already
  if (howMany({ rows, cols, areas: how.areas }) !== 1 || tips(run, board, rows, cols).length) return 0;
  const left = was ? was - 1 : setOf(run, 'bigpop', T.waits);
  const f = run.fight;
  return left && f.bar === foeOf(run).phases.length - 1 && burst(run, board, rows, cols, how).gain >= f.left ? 0 : left;
}
const waited = (f) => (howMany(ripeOf(f)) ? f.ripe : 0);
/** What crowns pay for stones: crushed by a hammer, broken by a pop, or kept from landing. */
function stonePay(run, { crushed = 0, broke = 0, blocked = 0 }) {
  const by = [];
  const pays = (id, add) => { if (add && has(run, id)) by.push({ k: run.crowns.findIndex((me) => me.id === id), id, add }); };
  pays('pickaxe', N.pickaxe * (crushed + broke));
  pays('steamroller', N.roller * crushed);
  pays('bulldozer', N.dozer * crushed);
  pays('gong', N.gong * broke);
  pays('glove', N.glove * blocked);
  return { gain: by.reduce((s, b) => s + b.add, 0), by };
}

/** What would happen if this block of the tray were put here. */
export function preview(run, slot, r, c) {
  look(run);
  const f = run.fight;
  if (f.party && isLast(f, slot)) { // with this one nothing holds the lines back any more
    const { frozen } = f;
    Object.assign(f, { party: false, frozen: FREE });
    const out = preview(run, slot, r, c);
    Object.assign(f, { party: true, frozen });
    return out;
  }
  const piece = blockAt(f, slot);
  const can = lies(run, piece, slot);
  const { big } = can;
  const spots = SHAPES[piece.s].cells.map(([y, x]) => at(r + y, c + x));
  const board = f.board.slice();
  const twin = twinOf(run, spots, big);
  const own = twin.length ? [...spots, ...twin] : spots;
  const crushed = underneath(run, board, own, big);
  const shot = can.any && !fits(f.board, piece.s, r, c, { ...can, any: false });
  const under = shot ? squashed(board, own) : [];
  const melts = shot ? [] : melted(board, own, can);
  const many = stones(board, crushed);
  const besides = worthNow(run, N.melt * melts.length + (shot ? N.shot * (under.length + crushed.length) : 0));
  for (const i of crushed) board[i] = null;
  const mine = putDown(run, board, piece, spots, own);
  const { rows, cols, areas } = fullLines(board, f.frozen);
  const along = rolling(run, piece, slot, board, mine);
  const lanes = lanesOf(run, board, own, crushed);
  const how = { big, last: isLast(f, slot), color: piece.c, size: spots.length, sides: sidesOf(board, spots), own, crushed, along, areas, lanes };
  const left = waitOf(run, board, rows, cols, how, waited(f));
  if (left || !(rows.length || cols.length || areas.length || lanes.length)) {
    const { cells: blown, more } = blast(run, board, crushed, [...own, ...along, ...cellsOf(rows, cols, areas)]);
    return {
      under, cells: spots, twin, men: blown.filter((i) => walks(board[i])), crushed, n: 0, rows: [], cols: [], areas: [], lines: [], disco: [], glass: [], breaks: more, cracks: [], bombed: along, extra: [], freed: [], looted: [], blown, saves: stopped(f, blown).map((m) => m.i), gain: 0, by: [], coins: 0, grey: 0, cut: 0, stolen: 0,
      waits: left ? { rows, cols, areas, left } : null, stones: stonePay(run, { crushed: many, broke: stones(board, more) }).gain + T.boom * blown.length + besides + worthNow(run, N.marble * along.length),
    };
  }
  const b = burst(run, board, rows, cols, how);
  return {
    under, cells: spots, twin, men: b.men, crushed, n: b.x.lines, idle: b.idle, rows: b.rows, cols: b.cols, areas: b.areas, lines: b.lines, disco: b.disco, glass: b.glass, breaks: b.broke, cracks: b.cracked, bombed: b.bombed, extra: b.extra, freed: b.freed, looted: b.looted, blown: b.blown, waits: null,
    saves: stopped(f, b.gone).map((m) => m.i),
    gain: b.gain, by: b.by, coins: b.coins, grey: b.grey, cut: b.cut, stolen: b.stolen, stones: stonePay(run, { crushed: many, broke: stones(board, b.broke) }).gain + besides,
  };
}
/** A block comes down on these squares: `spots`, and `own` with those of its copy. Where it has a rock in it, there is a stone now. Returns the squares of its color. `more`: what else they remember. */
function putDown(run, board, { c, rock }, spots, own, more = {}) {
  for (const i of own) board[i] = { c, n: run.fight.no, ...more };
  if (rock == null) return own;
  board[spots[rock]] = stoneOf(run);
  return own.filter((i) => i !== spots[rock]);
}
/** The squares a block smashes that was shot at them. */
const squashed = (board, own) => own.filter((i) => isSquare(board[i]));
/** The squares of its own color that it melts into. */
const melted = (board, own, can) => (can.on == null ? [] : own.filter((i) => isSquare(board[i])));
/** What a crown pays by itself, without a pop: that grows with the combo too. */
const worthNow = (run, points) => Math.round(points * timesOf(run, Math.max(1, run.fight.combo)));
function award(run, events, id, points) {
  const k = run.crowns.findIndex((me) => me.id === id);
  const add = worthNow(run, points);
  if (add) hit(run, add, events, id, [{ k, id, add }]);
}
/** What the board looks like after this block, once its lines have popped. Whoever sits on the board hasn't moved yet. `x`: what `preview` says about it (lists or sets). */
export function boardAfter(run, slot, r, c, x = preview(run, slot, r, c)) {
  const f = run.fight;
  const board = f.board.slice();
  for (const i of x.crushed) board[i] = null;
  putDown(run, board, blockAt(f, slot), [...x.cells], [...x.cells, ...x.twin]);
  for (const i of [...[...x.lines].filter((i) => !x.freed.includes(i)), ...x.breaks, ...x.bombed, ...x.blown]) board[i] = null;
  for (const i of x.looted || []) board[i] = stoneOf(run);
  if (x.rows.length) for (const { falls } of slips(run, board, x.rows)) shift(board, falls);
  return board;
}
/** Is this the last block the player gets to place from this tray? */
const isLast = (f, slot) => slot < KEPT && (f.need <= 1 || f.tray.every((p, i) => !p || i === slot));

// ---------------------------------------------------------------- the tray

function draw(run) {
  const f = run.fight;
  if (!f.deck.length) f.deck = shuffled(run, packOf(run));
  return { ...f.deck.pop() };
}
/** Back into the bag, in its own color, somewhere in the half that comes last. */
function putBack(run, { s, c, was = c }) { const { deck } = run.fight; deck.splice(Math.floor(roll(run) * (deck.length / 2 + 1)), 0, { s, c: was }); }
const inColor = (piece, c) => (c === piece.c ? piece : { ...piece, c, was: piece.was ?? piece.c });
/** An Easel paints a whole tray in one color, and so does the trick of Paint at its best. */
function toned(run, piece) {
  const colors = colorsOf(run);
  const c = (gradeOf(run, 'paint') > 2 ? hueOf(run) : null) ?? run.fight.tone;
  return inColor(piece, c ?? (colors && !colors.includes(piece.c) ? colors[piece.c % colors.length] : piece.c)); // a Paint Balloon has two
}
/** The colors a player can pick from, and the one they picked: that is the trick of Paint. */
export const huesOf = (run) => colorsOf(run) || [0, 1, 2, 3, 4];
export const hueOf = (run) => (run.hue != null && !run.fight?.asks && gradeOf(run, 'paint') && huesOf(run).includes(run.hue) ? run.hue : null);
/** So many blocks of a new tray get that color. */
function brush(run, tray) {
  const c = hueOf(run);
  if (c == null) return;
  const more = setOf(run, 'paint', T.tint) - tray.filter((p) => p?.c === c).length;
  if (more > 0) for (const k of shuffled(run, tray.flatMap((p, i) => (p && p.c !== c ? [i] : []))).slice(0, more)) tray[k] = inColor(tray[k], c);
}
/** Can the player place this block now? Not while it is hidden, in chains, or in somebody's hand. */
const open = (p) => !!p && !p.hid && !p.tied && !p.held;

/** Each shape as rows of bits, to try many places fast. */
const BITS = Object.fromEntries(Object.values(SHAPES).map(({ id, h, w, rows }) => [id, { id, h, w, rows: rows.map((line) => [...line].reduce((n, ch, c) => n | (ch === '#' ? 1 << c : 0), 0)) }]));
const bitsOf = (list) => list.reduce((n, k) => n | (1 << k), 0);
let looks = 0; // how many places `allFit` may still try: a very crowded board has too many ways to look at them all
let still = [0, 0]; // the rows and the columns that can't pop now
let inOrder = false; // only from left to right
let belts = null; // the rows that move along after every block
let [wrecks, drops, caves] = [false, false, false]; // stones don't stop a line, blocks drop to the bottom, all above a row that pops falls
let glides = null; // which way a block goes on until something stops it: down in a drop zone, or where the slime flows
let sticks = false; // a block has to touch the last one, until something pops
let parties = false; // no line pops before the last block, or before nothing fits any more
let tough = false; // a stone takes more than one hit
let hue = null; // the color that is the Color Thief's
let vault = []; // where not even a hammer gets through, as rows of bits
let mirror = null; // everything lands twice: how a row of bits looks in the mirror, and whether up is down there too
const mirrors = {};
const mirrorOf = () => (mirrors[map.id] ||= { over: map.flips === 'half', bits: upTo(256).map((n) => bitsOf(upTo(map.w).filter((c) => n >> c & 1).map((c) => map.w - 1 - c))) });

/** Takes the full lines off a board of bits, and says how many there were. Weak stones beside them go along, and where there was gum the square stays. `his`: what turns to stone instead. `held`: the lines that can't pop. */
function popBits(b, s, g, t, his = null, held = still) {
  const { bits: area, off } = map;
  const all = wrecks ? b.map((row, y) => row | s[y] | t[y]) : b;
  const own = wrecks ? b.reduce((x, row, y) => x | (row & area[y]), 0) : 255; // a line of nothing but stones stays
  const cols = all.reduce((x, row) => x & row, map.wide) & ~held[1] & own;
  const full = all.map((row, n) => row === 255 && area[n] > 0 && !(held[0] >> n & 1) && (!wrecks || (b[n] & area[n]) > 0));
  if (!cols && !full.includes(true)) return 0;
  for (let y = 0; y < map.h; y++) {
    const side = cols & area[y];
    s[y] &= ~((full[y - 1] ? area[y - 1] : 0) | (full[y + 1] ? area[y + 1] : 0) | (side << 1) | (side >> 1));
    const pops = full[y] ? 255 : cols;
    if (wrecks) { s[y] &= ~pops; t[y] &= ~pops; }
    if (his) { const stays = his[y] & pops & b[y] & area[y]; (tough ? t : s)[y] |= stays; his[y] &= ~stays; }
    b[y] = (b[y] & ~pops) | (g[y] & pops) | off[y];
    g[y] &= ~pops;
  }
  if (drops || caves) fallBits(full, b, s, g, t, ...(his ? [his] : []));
  return full.filter(Boolean).length + upTo(map.w).filter((c) => cols >> c & 1).length;
}
/** The lines that can't pop with so many rows under water. */
const soaked = (n) => (n > 0 ? [bitsOf(upTo(map.h).slice(-n)), map.wide] : [0, 0]);
/** What comes down when these rows have popped, on a board of bits: as in `sinking` and `caving`. */
function fallBits(full, ...boards) {
  const low = full.lastIndexOf(true);
  if (low < 0) return;
  shafts().forEach((col) => {
    const bit = 1 << colOf(col[0]);
    const rows = col.map(rowOf);
    const taken = (r) => boards.some((b) => b[r] & bit);
    const go = (from, to) => { for (const b of boards) { if (b[from] & bit) b[to] |= bit; else b[to] &= ~bit; b[from] &= ~bit; } };
    if (drops) {
      let to = rows.length;
      for (let k = rows.length - 1; k >= 0; k--) if (!full[rows[k]] || taken(rows[k])) { to--; if (to > k) go(rows[k], rows[to]); }
    }
    if (caves) {
      let floor = rows.length;
      for (let k = rows.length - 1; k >= 0; k--) if (taken(rows[k])) { if (rows[k] < low && floor - 1 > k) { floor--; go(rows[k], rows[floor]); } else floor = k; }
    }
  });
}
/** Does something stop a shape here that goes that way, on a board of bits? See `propped`. */
function propBits(blocks, weak, hard, { h, rows }, r, c, way) {
  const [dy, dx] = STEP[way];
  for (let y = 0; y < h; y++) {
    if (dy) {
      const [front, to] = [rows[y] & ~(rows[y + dy] || 0), r + y + dy];
      if (front && (to < 0 || to >= map.h || (front << c) & (blocks[to] | weak[to] | hard[to]))) return true;
    } else {
      const front = (rows[y] & ~(dx > 0 ? rows[y] >> 1 : rows[y] << 1)) << (c + 1); // one further, so there is a bit for the edge on both sides
      if ((dx > 0 ? front << 1 : front >> 1) & ((blocks[r + y] | weak[r + y] | hard[r + y]) << 1 | 513)) return true;
    }
  }
  return false;
}
/** These squares and all beside them, as rows of bits: that is where a block touches them. `spread` is the same for a shape that lies here. */
const around = (cells) => { const out = new Array(map.h).fill(0); for (const i of cells) for (const j of [i, ...map.beside[i]]) out[rowOf(j)] |= 1 << colOf(j); return out; };
function spread({ h, rows }, r, c) {
  const out = new Array(map.h).fill(0);
  for (let y = 0; y < h; y++) {
    const bits = rows[y] << c;
    out[r + y] |= bits | bits << 1 | bits >> 1;
    if (r + y > 0) out[r + y - 1] |= bits;
    if (r + y + 1 < map.h) out[r + y + 1] |= bits;
  }
  return out;
}
const touchBits = (near, { h, rows }, r, c) => { for (let y = 0; y < h; y++) if (near[r + y] & rows[y] << c) return true; return false; };
/** The belts move on a board of bits, and so does all that is on them. */
function rollBits(...boards) {
  for (const { n, d } of belts) {
    const lane = map.rows[n].map(colOf);
    const all = bitsOf(lane);
    for (const b of boards) {
      let out = b[n] & ~all;
      lane.forEach((c, k) => { if (b[n] >> c & 1) out |= 1 << lane[(k + d + lane.length) % lane.length]; });
      b[n] = out;
    }
  }
}
/** Everyone who walks takes a step on a board of bits, and lines pop before it and after it, as in `march`. Returns who is left. */
function marchBits(b, s, t, g, men) {
  if (men[0].eats) return gnawBits(b, g, men[0]);
  if (men[0].runs) return dashBits(b, s, t, g, men[0]);
  const bit = (i) => 1 << colOf(i);
  const there = (i) => (b[rowOf(i)] | s[rowOf(i)] | t[rowOf(i)]) & bit(i);
  const set = (i) => { const r = rowOf(i); b[r] |= bit(i); s[r] &= ~bit(i); t[r] &= ~bit(i); };
  const unset = (i) => { b[rowOf(i)] &= ~bit(i); };
  // A man whose line has popped is gone. The King goes as soon as one of his squares does.
  const alive = (list) => list.filter((m) => { const on = m.big ? throne(m.i) : [m.i]; if (on.every(there)) return true; on.forEach(unset); return false; });
  let left = alive(men.map((m) => ({ ...m })));
  walk(left, there, (m, to) => { for (const i of m.big ? throne(m.i) : [m.i]) unset(i); for (const i of m.big ? throne(to) : [to]) set(i); m.i = to; });
  if (left.length && popBits(b, s, g, t)) left = alive(left);
  return left;
}
/** Sprinkles eats on, on a board of bits, as in `gnaw`. Returns him, or nobody once he has fainted. */
function gnawBits(b, g, { i, d, eats }) {
  const food = (j) => b[rowOf(j)] >> colOf(j) & 1;
  const leave = (j) => { b[rowOf(j)] &= ~(1 << colOf(j)); g[rowOf(j)] &= ~(1 << colOf(j)); };
  if (!food(i)) return []; // his line has popped
  for (let k = 0; k <= eats; k++) {
    const [to, way] = nose(i, d, food);
    if (to < 0) { leave(i); return []; }
    if (k === eats) break; // there is more for the next time
    leave(i);
    [i, d] = [to, way];
  }
  return [{ i, d, eats }];
}
/** Speedy runs on, on a board of bits, as in `scamper`. Returns him, or nobody once he is caught. */
function dashBits(b, s, t, g, me) {
  const there = (i) => (b[rowOf(i)] | s[rowOf(i)] | t[rowOf(i)]) >> colOf(i) & 1;
  if (!there(me.i)) return []; // his line has popped
  const way = dashes(me, me.runs, there);
  b[rowOf(me.i)] &= ~(1 << colOf(me.i));
  if (!way.length) return [];
  const [i, d] = way.at(-1);
  b[rowOf(i)] |= 1 << colOf(i);
  return popBits(b, s, g, t) && !there(i) ? [] : [{ ...me, i, d }];
}
/**
 * Can these shapes all be placed, one after another, in some order? The board comes as rows of bits: `blocks`, the stones
 * that are `weak` enough to break when a line pops beside them, the ones that are `hard`, and the squares with `gum`. Where
 * there is no board counts as a block that is always there. `men`: who walks on it, one step with every block. `near`: what
 * the next one has to touch, if any of them can. `his`: the squares of the Color Thief's, which turn to stone. `water`: how
 * many rows are under it. Every line that pops lets a row of it out. And where all lines wait for the last block, they pop
 * as soon as nothing fits any more.
 */
function allFit(blocks, weak, hard, gum, shapes, men, near = null, his = null, water = 0) {
  let [touched, fits] = [!near, false];
  for (let k = 0; k < (inOrder ? 1 : shapes.length); k++) {
    const { id, h, w, rows, big, c: tone, rock } = shapes[k];
    if (shapes.some((s, j) => j < k && s.id === id && s.rock === rock && (!his || s.c === tone))) continue; // looked at already
    const rest = shapes.filter((_, j) => j !== k);
    for (let r = 0; r + h <= map.h; r++) {
      for (let c = 0; c + w <= map.w; c++) {
        if (--looks < 0) return false;
        let y = 0;
        while (y < h && !((rows[y] << c) & (big ? blocks[r + y] | vault[r + y] : blocks[r + y] | weak[r + y] | hard[r + y]))) y++;
        if (y < h || (glides && !propBits(blocks, weak, hard, shapes[k], r, c, glides)) || (near && !touchBits(near, shapes[k], r, c))) continue;
        touched = fits = true;
        if (!rest.length) return true;
        const [b, s, t, g, his2] = [blocks.slice(), weak.slice(), hard.slice(), gum.slice(), his && his.slice()];
        for (y = 0; y < h; y++) { const bits = rows[y] << c; b[r + y] |= bits; s[r + y] &= ~bits; t[r + y] &= ~bits; if (his2 && tone === hue) his2[r + y] |= bits; }
        if (rock != null) { const [a, x] = SHAPES[id].cells[rock]; b[r + a] &= ~(1 << c + x); (tough ? t : s)[r + a] |= 1 << c + x; }
        if (mirror) {
          for (y = 0; y < h; y++) {
            const at = mirror.over ? map.h - 1 - r - y : r + y;
            const bits = mirror.bits[rows[y] << c];
            if (big) { s[at] &= ~bits; t[at] &= ~bits; }
            b[at] |= bits & ~(s[at] | t[at]);
          }
        }
        let [popped, left] = [false, water];
        for (let n = 0, k; (k = popBits(b, s, g, t, his2, water ? soaked(left) : still)); n++) { popped = true; left -= k; if (!water && (!(drops || caves) || n >= N.falls)) break; }
        if (belts) { rollBits(b, s, t, g); popBits(b, s, g, t); }
        if (allFit(b, s, t, g, rest, men.length ? marchBits(b, s, t, g, men) : men, sticks && !popped ? spread(shapes[k], r, c) : null, his2, Math.max(0, left))) return true;
      }
    }
  }
  if (!touched) return allFit(blocks, weak, hard, gum, shapes, men, null, his, water); // none of them touches it: the gum snaps
  if (fits || !parties) return false;
  const [b, s, t, g, was] = [blocks.slice(), weak.slice(), hard.slice(), gum.slice(), still];
  [still, parties] = [[0, 0], false];
  const ok = popBits(b, s, g, t, his) > 0 && allFit(b, s, t, g, shapes, men, null, his, water);
  [still, parties] = [was, true];
  return ok;
}
/** The squares of a board where this is so, as rows of bits. `solid`: and everywhere that there is no board. */
const rowsOf = (board, is) => map.rows.map((line) => line.reduce((n, i) => n | (board[i] && is(board[i]) ? 1 << colOf(i) : 0), 0));
const solid = (board, is) => rowsOf(board, is).map((row, r) => row | map.off[r]);
function fair(run, tray) {
  const { board, frozen, twice, guest, glue, slip, runner, loot, water } = run.fight;
  const { stick, runs } = phaseOf(run).trick;
  looks = 60000;
  still = water ? [0, 0] : [bitsOf(frozen.rows), bitsOf(frozen.cols)]; // with water it is up to how much of it is left
  mirror = twice ? mirrorOf() : null;
  belts = run.fight.belts || null;
  [wrecks, drops, caves] = [has(run, 'wrecker'), !!run.fight.drop, has(run, 'avalanche')];
  glides = slip || (drops ? 'down' : null);
  sticks = !!stick;
  parties = run.fight.party;
  tough = rulesOf(run).tough > 1;
  hue = loot?.c;
  vault = rowsOf(board, isSafe);
  return allFit(
    solid(board, isSquare), rowsOf(board, (x) => isStone(x) && x.hp <= 1), rowsOf(board, (x) => isStone(x) && x.hp > 1), rowsOf(board, (x) => x.g), tray.map(({ s, c, rock }) => ({ ...BITS[s], big: hammer(run, s), c, rock })),
    runner ? [{ ...runner, runs }] : guest ? [guest] : menOf(board), glue ? around(glue) : null, loot ? rowsOf(board, (x) => !x.k && x.c === loot.c) : null, water,
  );
}
/** Puts the blocks of the tray in an order that works from left to right, for when they are handed out one at a time. */
function lineUp(run) {
  const f = run.fight;
  if (f.tray.length !== 3 || f.need < 3) return;
  inOrder = true;
  const good = shuffled(run, [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]).find((order) => fair(run, order.map((k) => f.tray[k])));
  inOrder = false;
  if (good) f.tray = good.map((k) => f.tray[k]);
}

/**
 * Blocks from the bag that all fit, one after another, so a new tray is never a dead end. When they don't, the biggest
 * goes back and another comes; on a very crowded board it shrinks instead. Extra ones to choose from come on top.
 */
function fairTray(run, { place, show }) {
  const tray = Array.from({ length: place }, () => draw(run));
  // In a level with big blocks it takes longer to find some that fit, and then one of them may be small.
  const [most, one] = run.fight.hand ? [60, 34] : [14, 99];
  for (let tries = 0; tries < most + 30 && !fair(run, tray); tries++) {
    let k = 0;
    for (let i = 1; i < place; i++) if (SHAPES[tray[i].s].size > SHAPES[tray[k].s].size) k = i;
    if (tries >= one && tries < most && tries % 3 === 1) { const j = k ? 0 : 1; tray[j] = { s: pick(run, SMALL), c: tray[j].c }; }
    if (tries < most) { const [old] = tray.splice(k, 1, draw(run)); putBack(run, old); } else tray[k] = { s: tries < most + 14 ? pick(run, SMALL) : 'dot', c: tray[k].c };
  }
  while (tray.length < show) tray.push(draw(run));
  return show > place ? shuffled(run, tray) : tray;
}
/** Where this shape finishes the most lines at once, and how many: `{ s, n, r, c }`. */
function bestSpot(run, s) {
  const { h, w, cells } = SHAPES[s];
  const { board } = run.fight;
  const frozen = heldBack(run.fight);
  const had = howMany(run.fight.party ? fullLines(board) : ripeOf(run.fight));
  const best = { s, n: 0, r: 0, c: 0 };
  for (let r = 0; r + h <= map.h; r++) {
    for (let c = 0; c + w <= map.w; c++) {
      const can = lies(run, { s });
      const { big } = can;
      if (!fits(board, s, r, c, can)) continue;
      const next = board.slice();
      const spots = cells.map(([y, x]) => at(r + y, c + x));
      for (const i of [...spots, ...twinOf(run, spots, big)]) next[i] = { c: 0 };
      const n = howMany(fullLines(next, frozen)) - had;
      if (n > best.n) Object.assign(best, { n, r, c });
    }
  }
  return best;
}
/** How many lines can this shape finish at once? */
const pops = (run, s) => bestSpot(run, s).n;
/** The blocks of the bag that can finish a line, the best ones first. */
const poppers = (run) => shuffled(run, [...new Set(packOf(run).map(({ s }) => s))]).map((s) => bestSpot(run, s)).filter(({ n }) => n).sort((a, b) => b.n - a.n);
/** A White Glove: his hand brings a block along and places it where it pops the most lines. */
function helping(run, events) {
  const f = run.fight;
  const [it] = poppers(run);
  if (!it) return;
  const big = hammer(run, it.s);
  const c = color(run);
  const cells = SHAPES[it.s].cells.map(([y, x]) => at(it.r + y, it.c + x));
  const twin = twinOf(run, cells, big);
  const crushed = underneath(run, f.board, [...cells, ...twin], big);
  const many = stones(f.board, crushed);
  for (const i of crushed) f.board[i] = null;
  for (const i of [...cells, ...twin]) f.board[i] = { c, n: f.no };
  helped(run, events, 'whiteglove', { cells, twin, c, crushed });
  const { rows, cols, areas } = fullLines(f.board, f.frozen);
  const me = run.crowns.find((x) => x.id === 'whiteglove');
  const { made } = me;
  me.made = made + pop(run, rows, cols, { big, color: c, size: cells.length, sides: sidesOf(f.board, cells), areas }, events, many).gain;
  settle(run, events);
}
/** A Claw Machine picks a block that pops a line, and puts it in the place of another one. Returns where, or -1. */
function claw(run, tray) {
  if (tray.some(({ s }) => pops(run, s))) return -1; // there is one already
  const { deck } = run.fight;
  const good = poppers(run);
  for (const { s } of good) {
    for (const k of shuffled(run, upTo(tray.length))) {
      if (!fair(run, tray.map((p, i) => (i === k ? { s } : p)))) continue;
      const j = deck.findIndex((p) => p.s === s);
      const [piece] = j < 0 ? [{ s, c: color(run) }] : deck.splice(j, 1);
      putBack(run, tray[k]);
      tray[k] = { ...piece };
      return k;
    }
  }
  return -1;
}
/** Slime creeps into the line that has the fewest gaps: the one where the line across has the fewest, too. */
function ooze(run) {
  const { board, frozen } = run.fight;
  const gaps = (line) => (line.some((i) => isStone(board[i])) ? 99 : line.filter((i) => !board[i]).length);
  const lines = [...map.rows.map((line, n) => (frozen.rows.includes(n) ? null : line)), ...map.cols.map((line, n) => (frozen.cols.includes(n) ? null : line))].filter((line) => line && line.some((i) => !board[i]));
  const best = lines.reduce((b, line) => (!b || gaps(line) < gaps(b) ? line : b), null);
  if (!best) return -1;
  const cross = (i) => gaps(best.some((j) => j !== i && colOf(j) === colOf(i)) ? map.rows[rowOf(i)] : map.cols[colOf(i)]);
  return best.filter((i) => !board[i]).reduce((b, i) => (b < 0 || cross(i) < cross(b) ? i : b), -1);
}
/** Small blocks for a player who ran out of room: they all fit, and one of them pops a line if any can. */
function smallTray(run, { show }) {
  const make = (s) => ({ s, c: color(run) });
  const good = SMALL.filter((s) => pops(run, s));
  const first = good.length ? pick(run, good) : pick(run, SMALL);
  for (let tries = 0; tries < 30; tries++) {
    const tray = [first, ...Array.from({ length: show - 1 }, () => pick(run, SMALL))];
    if (fair(run, tray.map((s) => ({ s })))) return shuffled(run, tray).map(make);
  }
  return Array.from({ length: show }, () => make('dot'));
}
/** What the script of the first steps asks for now: a block, and the one place it goes. No other fight has a script. */
export const stepOf = (run) => FIGHTS[run.fight?.id]?.steps?.[run.fight.no - 1] || null;
/** The next step: a tray with one block in it, and a red mark if there is one. */
function follow(run, events) {
  const f = run.fight;
  const { s, c, mark: spot } = stepOf(run);
  f.tray = [null, { s, c }, null];
  f.need = 1;
  events.push({ t: 'deal', tray: f.tray.map((p) => p && { ...p }), need: 1, small: false, no: f.no });
  if (!spot) return;
  f.marks = [{ i: at(...spot), g: 0, way: 'one' }];
  f.moves = [];
  events.push({ t: 'mark', what: phaseOf(run).what, marks: f.marks.map((m) => ({ ...m })), moves: [], signs: [] });
}
/** What the boss does with a new tray: he hides blocks, puts them in chains, or holds on to them. Never all of them. */
function meddle(run) {
  const f = run.fight;
  const { hide = 0, tie = 0, hold = 0, rock = 0 } = phaseOf(run).trick;
  const most = f.tray.length - 1;
  for (let k = 0; k < Math.min(hide + (has(run, 'blindfold') ? 1 : 0), most); k++) f.tray[f.tray.length - 1 - k].hid = true;
  if (hold) lineUp(run);
  for (let k = 0; k < Math.min(hold, most); k++) f.tray[f.tray.length - 1 - k].held = true;
  if (tie) for (const k of shuffled(run, f.tray.map((_, i) => i)).slice(0, Math.min(tie, most))) f.tray[k].tied = true;
  if (rock) stud(run, rock);
}
/** He puts a rock in so many blocks of the tray. They still fit, one after another, or he lets it be. */
function stud(run, many) {
  const f = run.fight;
  for (const k of shuffled(run, f.tray.flatMap((p, i) => (SHAPES[p.s].size > 1 ? [i] : [])))) {
    const was = f.tray[k];
    for (const rock of many > 0 ? shuffled(run, upTo(SHAPES[was.s].size)).slice(0, 3) : []) {
      f.tray[k] = { ...was, rock };
      if (f.tray.length > f.need || fair(run, f.tray)) { many--; break; }
      f.tray[k] = was;
    }
  }
}
/** A block without the rock that was in it. */
const plain = ({ rock, ...p }) => p;
/** Where the rock in a block goes when it is turned a quarter: see `turn` in shapes.js. */
export const rockIn = (shape, rock) => { const { cells, h, turned: to } = SHAPES[shape]; const [y, x] = cells[rock]; return SHAPES[to].cells.findIndex(([a, b]) => a === x && b === h - 1 - y); };
/** All rocks fall out of the blocks. */
function unstud(run, events) {
  const f = run.fight;
  const all = [...f.tray, ...(f.kept || [])];
  if (!all.some((p) => p?.rock != null)) return;
  f.tray = f.tray.map((p) => p && plain(p));
  f.kept = (f.kept || []).map(plain);
  events.push({ t: 'unstud' });
}
/** Opens hidden blocks, chains, and the hand that holds a block. */
function unlock(run, events, slots, why) {
  const f = run.fight;
  if (!slots.length) return;
  for (const k of slots) { const { hid, tied, held, ...piece } = f.tray[k]; f.tray[k] = piece; }
  events.push({ t: 'open', slots, why });
}
const shut = (f, is = (p) => !open(p)) => f.tray.flatMap((p, k) => (p && is(p) ? [k] : []));
/** When nothing else can be placed, all blocks open: nobody is locked out. */
function loosen(run, events) {
  const f = run.fight;
  const slots = shut(f);
  if (slots.length && !f.tray.some((p, k) => open(p) && slotGoes(run, k))) unlock(run, events, slots, 'last');
}

// ---------------------------------------------------------------- attacks

const free = (f, i) => !f.board[i];
/** Of these groups of squares, one of those with the most free squares. */
function roomiest(run, groups, taken) {
  const f = run.fight;
  const room = groups.map((g) => g.filter((i) => free(f, i) && !taken.has(i)));
  const most = Math.max(...room.map((g) => g.length));
  return pick(run, room.filter((g) => g.length === most));
}
/** Groups of squares that hang together: all the places on this board for a pair, a clump of four, and so on. */
const PLACE = {
  pairs: () => [...map.patch(1, 2), ...map.patch(2, 1)], clumps: () => map.patch(2, 2), slabs: () => [...map.patch(2, 3), ...map.patch(3, 2)],
  pillars: () => map.patch(4, 1), ranks: () => map.patch(1, 4), patches: () => map.patch(3, 3),
};
const touches = (i, taken) => [...taken].some((j) => Math.abs(rowOf(i) - rowOf(j)) <= 1 && Math.abs(colOf(i) - colOf(j)) <= 1);
const lots = (cells, more = {}) => cells.map((i) => ({ i, ...more }));
/** A free square by itself: never right beside another mark, as that would be a clump. */
function single(run, taken) {
  const { belts, drop, slip, board } = run.fight;
  const way = slip || (drop ? 'down' : null); // only where a block could come to rest
  const room = (way ? map.cells.filter((i) => propped(board, 'dot', rowOf(i), colOf(i), way)) : map.cells).filter((i) => free(run.fight, i) && !taken.has(i) && !belts?.some(({ n }) => n === rowOf(i))); // what a belt carries off can't be covered
  const far = room.filter((i) => !touches(i, taken));
  return room.length ? [pick(run, far.length ? far : room)] : [];
}
/** How near its line is to popping: what a player would mind losing most. */
const worth = (f, i) => Math.max(...[map.rows[rowOf(i)], map.cols[colOf(i)]].map((line) => (SIZE * line.filter((j) => isSquare(f.board[j])).length) / line.length));
/** Squares of the player's that aren't marked yet. */
const yours = (f, taken) => map.cells.filter((i) => isSquare(f.board[i]) && !f.board[i].g && !f.board[i].k && !taken.has(i));
/** The crown he would like to have: the one that has made the most. Not one for hearts or coins, as those do nothing for a pop. */
const prey = (run) => run.crowns.filter((me) => here(me) && !['teddy', 'tipjar', 'egg'].includes(me.id)).sort((a, b) => b.made - a.made)[0];

const shares = {};
/** The blocks of the bag, each with its share of it. */
function often() {
  const bag = bagOf();
  shares[map.id] ||= [...new Set(bag.map(({ s }) => s))].map((s) => ({ ...BITS[s], share: bag.filter((p) => p.s === s).length / bag.length }));
  return shares[map.id];
}
/**
 * How good a board is for the player. It comes as rows of bits: what is full or no board at all, and the stones. `room`:
 * the places for the blocks of the bag; the fewer are left, the more each is worth. `ragged`: the sides where something
 * meets nothing. `all`: these two, and lines that are nearly full, and holes that only a single square fills.
 */
function comfort(b, stone) {
  let [room, ragged, all] = [0, 0, 0];
  for (const { h, w, rows, share } of often()) {
    let places = 0;
    for (let r = 0; r + h <= map.h; r++) for (let c = 0; c + w <= map.w; c++) { let y = 0; while (y < h && !(b[r + y] & (rows[y] << c))) y++; if (y === h) places++; }
    room += share * Math.log2(1 + places);
  }
  const has = (i) => b[rowOf(i)] >> colOf(i) & 1;
  const share = (line) => { let n = 0; for (const i of line) n += has(i); return n / line.length; };
  for (let n = 0; n < Math.max(map.h, map.w); n++) {
    const [row, col] = [map.rows[n] || [], map.cols[n] || []];
    if (row.length && !stone[n]) all += 2 * share(row) ** 2;
    if (col.length && !stone.some((x) => x >> n & 1)) all += 2 * share(col) ** 2;
    for (const i of row) {
      if (has(i)) continue;
      const near = map.beside[i];
      let shutIn = 0;
      for (const j of near) shutIn += has(j);
      ragged += shutIn;
      if (shutIn === near.length) all -= 1.5;
    }
  }
  return { room, ragged, all: all + 4 * room - 0.5 * ragged };
}
const plus = (b, cells) => { const out = b.slice(); for (const i of cells) out[rowOf(i)] |= 1 << colOf(i); return out; };
const minus = (b, cells) => { const out = b.slice(); for (const i of cells) out[rowOf(i)] &= ~(1 << colOf(i)); return out; };
/** One of the moves that hurt the player nearly as much as the worst of them. */
/** Is there a full line on this board of bits, besides one that waits? */
const fills = (f, own) => { const { rows, cols } = ripeOf(f); return own.some((row, r) => row === 255 && map.bits[r] > 0 && !rows.includes(r)) || !!(own.reduce((all, row) => all & row, map.wide) & ~bitsOf(cols)); };
const nasty = (run, moves) => { const most = Math.max(...moves.map((m) => m.harm)); return pick(run, moves.filter((m) => m.harm >= most - 0.3 * Math.abs(most))); };
/** All places a shape can go: `cells` as [row, column], from its top left corner. */
function placesFor(cells, ok) {
  const [h, w] = [0, 1].map((k) => Math.max(...cells.map((x) => x[k])) + 1);
  const out = [];
  for (let r = 0; r + h <= map.h; r++) for (let c = 0; c + w <= map.w; c++) { const g = cells.map(([y, x]) => at(r + y, c + x)); if (g.every((i) => map.on[i] && ok(i))) out.push(g); }
  return out;
}
/** The blocks on the board that a hand could pick up: two to four squares that came together. Out of a bigger one it breaks a piece. */
function blocksOn(run, taken) {
  const f = run.fight;
  const left = new Set(yours(f, taken));
  const [whole, parts] = [[], []];
  for (const i of map.cells) {
    if (!left.has(i)) continue;
    const { c, n } = f.board[i];
    const all = [i];
    left.delete(i);
    for (const x of all) for (const j of map.beside[x]) if (left.has(j) && f.board[j].c === c && f.board[j].n === n) { left.delete(j); all.push(j); }
    if (all.length > 4) parts.push(...['q2', 'h3', 'v3', 'h2', 'v2'].flatMap((s) => placesFor(SHAPES[s].cells, (j) => all.includes(j)))); else if (all.length > 1) whole.push(all.sort((a, b) => a - b));
  }
  return [...whole, ...shuffled(run, parts).slice(0, Math.max(2, 10 - whole.length))];
}
/** Where everything goes when it all slides away from one side of the board, as [from, to]. From the right it goes left. */
function slide(board, side) {
  const falls = [];
  for (const own of side === 'left' || side === 'right' ? map.rows : map.cols) {
    const line = side === 'left' || side === 'top' ? own.slice().reverse() : own;
    let to = 0;
    line.forEach((i, k) => {
      if (!board[i]) return;
      if (board[i].k === 'king') to = k; else if (k !== to) falls.push([i, line[to]]); // the King stays where he stands
      to++;
    });
  }
  return falls;
}
const moved = (board, falls) => { const out = board.slice(); for (const [i] of falls) out[i] = null; for (const [i, to] of falls) out[to] = board[i]; return out; };
/** The lines of a slam: rows or columns, `ns` says which. */
export const shaken = ({ way, ns }) => ns.map((n) => lineOf(way, n));
/**
 * These lines get shaken apart, as [from, to]. Whatever is on them comes down anywhere on its own line, with other gaps in
 * between. It never fills a line, and of a few ways it turns out the one that is worst for the player.
 */
function apart(run, board, lines) {
  const full = (b) => { const { rows, cols } = fullLines(b); return rows.length + cols.length; };
  const [falls, was] = [[], full(board)];
  let now = board;
  for (const line of lines) {
    const from = line.filter((i) => board[i]);
    if (!from.length || from.length === line.length || from.some((i) => board[i].k === 'king')) continue; // there is nothing on it, or no room
    let worst = null;
    for (let k = 0; k < 14; k++) {
      const to = shuffled(run, line);
      const own = from.map((i, j) => [i, to[j]]);
      const next = moved(now, own);
      if (full(next) > was) continue;
      const { all } = comfort(solid(next, Boolean), rowsOf(next, isStone));
      if (!worst || all < worst.all) worst = { all, next, own };
    }
    if (!worst) continue;
    now = worst.next;
    falls.push(...worst.own.filter(([i, to]) => i !== to));
  }
  return falls;
}

// ---------------------------------------------------------------- the King and his guards, who walk on the board

export const STEP = { down: [1, 0], up: [-1, 0], right: [0, 1], left: [0, -1] };
const BACK = { down: 'up', up: 'down', right: 'left', left: 'right' };
/** The squares of a lane, from the end where somebody comes in who walks that way. Like a line, it jumps over a hole in the board. */
const lanes = (d) => { const lines = d === 'down' || d === 'up' ? map.cols : map.rows; return d === 'down' || d === 'right' ? lines : lines.map((line) => line.slice().reverse()); };
const laneOf = ({ i, d }) => lanes(d)[d === 'down' || d === 'up' ? colOf(i) : rowOf(i)];
/** The four squares the King stands on, from his top left one. Null if that isn't all board. */
export const throne = (i) => { const four = [i, i + 1, i + SIZE, i + SIZE + 1]; return colOf(i) + 1 < map.w && rowOf(i) + 1 < map.h && four.every((j) => map.on[j]) ? four : null; };
/** Where he goes from there with one step that way: his top left square again, or -1 at the edge of the board. */
const strideOf = (i, d) => { const [r, c] = [rowOf(i) + STEP[d][0], colOf(i) + STEP[d][1]]; return r >= 0 && c >= 0 && throne(at(r, c)) ? at(r, c) : -1; };
/** Everyone who walks on this board: `{ i, d }` is a guard and which way he goes, and `big` is the King. */
export const menOf = (board) => { const king = board.findIndex((cell) => cell?.k === 'king'); return [...(king < 0 ? [] : [{ i: king, d: board[king].d, big: true }]), ...map.cells.flatMap((i) => (board[i]?.k === 'guard' ? [{ i, d: board[i].d }] : []))]; };
/**
 * Everyone takes a step, the King first, and then his guards, those in front before those behind them. A guard stops at
 * whatever is in his way. The King doesn't: he only turns around at the edge of the board. `there`: is something on this
 * square? `go`: somebody goes to this one.
 */
export function walk(men, there, go) {
  const came = new Map(men.map((m) => [m, m.big ? 99 : laneOf(m).indexOf(m.i)]));
  for (const m of men.slice().sort((a, b) => came.get(b) - came.get(a) || a.i - b.i)) {
    if (m.big) {
      if (strideOf(m.i, m.d) < 0) m.d = BACK[m.d];
      const to = strideOf(m.i, m.d);
      if (to >= 0) go(m, to);
    } else {
      const to = laneOf(m)[came.get(m) + 1] ?? -1;
      if (to >= 0 && !there(to)) go(m, to);
    }
  }
}
/** A block is placed: one step for everyone. Who stands in a full line that waits for another one is caught in it. */
function march(run, events) {
  const f = run.fight;
  const men = menOf(f.board);
  if (!men.length) return;
  const held = heldOf(f);
  const [steps, stays] = [[], []];
  let king = null;
  const free = men.filter((m) => !(m.big ? throne(m.i) : [m.i]).some((i) => held.includes(i)));
  walk(free, (i) => !!f.board[i], (m, to) => {
    const [from, next] = m.big ? [throne(m.i), throne(to)] : [[m.i], [to]];
    const cell = { ...f.board[m.i], d: m.d };
    if (m.big) king = { from, to: next, d: m.d, crushed: next.filter((i) => !from.includes(i) && f.board[i]) }; else steps.push([m.i, to]);
    for (const i of from) f.board[i] = null;
    for (const i of next) f.board[i] = cell;
    m.i = to;
  });
  for (const m of men) if (!m.big && !steps.some(([, to]) => to === m.i)) stays.push(m.i);
  events.push({ t: 'march', steps, stays, king });
  homing(run, events);
  settle(run, events);
}
/**
 * Guards who are still there when the next ones come turn to stone, and where the King stood there is a statue of him.
 * Mochi has fallen asleep in his box. And Sprinkles is full.
 */
function digIn(run, events, safe) {
  const f = run.fight;
  const spared = whole(f.board, safe);
  const full = f.guest && !spared.includes(f.guest.i) ? spit(run, events) : 0;
  const late = map.cells.filter((i) => walks(f.board[i]) && f.board[i].k !== 'speedy' && !spared.includes(i));
  for (const i of late) f.board[i] = f.board[i].k === 'loaf' ? { ...stoneOf(run), s: 'cat', w: f.board[i].w } : stoneOf(run);
  if (late.length) events.push({ t: 'dig', cells: late });
  return late.length + full;
}
/** Somebody is beaten at his own trick. He is knocked out for the next tray, and for what is left of this one. */
function knock(run, events) {
  const f = run.fight;
  if (f.phase !== 'play') return;
  callOff(f);
  f.knock = dealing ? 1 : 2;
  f.wait = Math.max(2, phaseOf(run).every);
  f.paw = null;
  if (f.lamp) Object.assign(f.lamp, { on: 'green', n: 0 }); // out cold, with the light stuck on green
  events.push({ t: 'knock' });
}
let dealing = false; // a new tray is on its way

// ---------------------------------------------------------------- Rivet's crane

/** The squares of what hangs on the crane, with its top left corner here. Not all of them have to be on the board. */
const loadAt = ({ high, wide }, r, c) => upTo(high * wide).map((k) => at(r + Math.floor(k / wide), c + (k % wide)));
/** The columns it can hang over: those where it can land on this board. */
export const spotsOf = (m) => upTo(map.w - m.wide + 1).filter((c) => upTo(map.h - m.high + 1).some((r) => loadAt(m, r, c).every((i) => map.on[i])));
/**
 * Where a load comes down that hangs over this column: `cells`. It falls from the top until something is in its way. Where
 * that is right away it smashes in (`smash`). `lines`: those it fills, `rows` and `cols`.
 */
export function fallOf(run, m, c = m.at, board = run.fight.board) {
  let [cells, first, stuck] = [null, null, false];
  for (let r = 0; r + m.high <= map.h; r++) {
    const own = loadAt(m, r, c);
    const on = own.every((i) => map.on[i]);
    if (on) first ||= own;
    stuck ||= own.some((i) => map.on[i] && board[i]);
    if (stuck && first) break;
    if (on) cells = own;
  }
  const smash = !cells;
  cells ||= first;
  const next = board.slice();
  for (const i of cells) next[i] = { c: -1, k: 'beam', n: run.fight.no };
  const { rows, cols } = fullLines(next, run.fight.frozen);
  const through = (line) => line.some((i) => cells.includes(i));
  return { cells, smash, rows: rows.filter((n) => through(map.rows[n])), cols: cols.filter((n) => through(map.cols[n])) };
}
/** Where the wrecking ball hits that swings along on the other side: the first 2 by 2 squares below it with something on them. */
export function ballOf(m, c = m.at, board) {
  const all = spotsOf(m);
  const [low, high] = [all[0], all[all.length - 1]];
  const left = Math.round((1 - (c - low) / Math.max(1, high - low)) * (map.w - 2));
  for (let r = 0; r + 2 <= map.h; r++) { const own = loadAt({ high: 2, wide: 2 }, r, left).filter((i) => map.on[i]); if (own.some((i) => board[i])) return { left, cells: own.filter((i) => board[i]) }; }
  return { left, cells: [] };
}
/** The board as his load finds it: the stones that are marked have landed by then. */
export function strewn(run, board = run.fight.board) {
  const out = board.slice();
  for (const m of run.fight.marks || []) if (PARTS[m.way] === 'cover' && !out[m.i]) out[m.i] = stoneOf(run);
  return out;
}
/** The crane swings all the time, and the player picks the moment: this is the column it hangs over now. */
export function aim(run, c) {
  look(run);
  const m = run.fight?.moves?.find((x) => x.k === 'crane' && !x.off);
  if (m && spotsOf(m).includes(c)) m.at = c;
}

// ---------------------------------------------------------------- Sprinkles, who eats his way through the blocks

const TURN = { down: ['down', 'left', 'right', 'up'], up: ['up', 'right', 'left', 'down'], right: ['right', 'down', 'up', 'left'], left: ['left', 'up', 'down', 'right'] };
/**
 * What he eats next: straight on if there is something, or else on his right, on his left, or behind him. With nothing next
 * to him he hops over one free square. `[square, way]`, or [-1] if there is nothing to eat there either.
 */
export function nose(i, d, food) {
  for (const far of [1, 2]) {
    for (const way of TURN[d]) {
      const [r, c] = [rowOf(i) + far * STEP[way][0], colOf(i) + far * STEP[way][1]];
      if (r < 0 || c < 0 || r >= map.h || c >= map.w) continue;
      const j = at(r, c);
      if (map.on[j] && food(j)) return [j, way];
    }
  }
  return [-1, d];
}
/** The squares he can eat: all but those of a full line that waits for another one. */
function foodOf(f) {
  const held = heldOf(f);
  return { held, food: (i) => isSquare(f.board[i]) && !held.includes(i) };
}
/** The square he eats next, or -1. */
export function nextBite(run) {
  look(run);
  const f = run.fight;
  if (!f.guest) return -1;
  const { held, food } = foodOf(f);
  return held.includes(f.guest.i) ? -1 : nose(f.guest.i, f.guest.d, food)[0];
}
/** A block is placed, and he eats on. When there is nothing left next to him, he faints. */
function gnaw(run, events) {
  const f = run.fight;
  const { guest } = f;
  if (!guest) return;
  const { held, food } = foodOf(f);
  if (held.includes(guest.i)) return; // he is caught in it
  const steps = [];
  let gone = false;
  for (let k = 0; k <= guest.eats; k++) {
    const [to, d] = nose(guest.i, guest.d, food);
    if (to < 0) { gone = true; break; }
    if (k === guest.eats) break; // there is more for the next time
    const { c } = f.board[to];
    steps.push({ from: guest.i, to, c });
    f.board[guest.i] = null;
    f.board[to] = { c: -1, k: 'mouse', n: f.no };
    guest.ate.push({ i: to, c });
    Object.assign(guest, { i: to, d });
  }
  if (steps.length) { saved(f, steps.map((s) => s.to)); events.push({ t: 'gnaw', steps }); }
  homing(run, events);
  if (gone) faint(run, events);
}
/** He has nothing left to eat, or his line has popped. All that he ate comes back out, as Points. */
function faint(run, events, popped = false) {
  const f = run.fight;
  const { guest, bar } = f;
  f.guest = null;
  if (f.board[guest.i]?.k === 'mouse') f.board[guest.i] = null;
  const gain = CRUMB * guest.ate.length;
  run.stats.blocked++;
  events.push({ t: 'faint', i: guest.i, ate: guest.ate.map((x) => ({ ...x })), popped, gain });
  hit(run, gain, events, 'crumbs');
  if (f.phase === 'play' && f.bar === bar) knock(run, events);
}
/** He is full, and goes. What he ate turns to sugar cubes, wherever his tunnel is still open. Returns how many. */
function spit(run, events) {
  const f = run.fight;
  const { guest } = f;
  f.guest = null;
  f.board[guest.i] = null;
  const most = Math.floor(map.cells.filter((i) => free(f, i)).length / 4);
  const cells = [...new Set(guest.ate.map(({ i }) => i))].filter((i) => free(f, i)).slice(-most);
  for (const i of cells) f.board[i] = stoneOf(run);
  run.stats.stones += cells.length;
  events.push({ t: 'spit', i: guest.i, ate: guest.ate.map((x) => ({ ...x })), cells });
  return 1;
}

// ---------------------------------------------------------------- Speedy, who runs around on the board

/**
 * The squares he runs over with the next block, each with the way he goes: `[square, way]`. He runs straight on, or else to
 * his right, to his left, or back. There are none when he is walled in. `there`: is something on this square?
 */
export function dashes({ i: from, d }, runs, there) {
  const out = [];
  for (let [k, i] = [0, from]; k < runs; k++) {
    const next = TURN[d].map((way) => [rowOf(i) + STEP[way][0], colOf(i) + STEP[way][1], way]).find(([r, c]) => r >= 0 && c >= 0 && r < map.h && c < map.w && map.on[at(r, c)] && (at(r, c) === from || !there(at(r, c))));
    if (!next) break;
    [i, d] = [at(next[0], next[1]), next[2]];
    out.push([i, d]);
  }
  return out;
}
/** A block is placed, and he runs on. When there is nowhere to go, he is caught. */
function scamper(run, events) {
  const f = run.fight;
  const { runner } = f;
  if (!runner || heldOf(f).includes(runner.i)) return; // a full line that waits holds him
  const { i: from } = runner;
  const way = dashes(runner, phaseOf(run).trick.runs, (j) => !!f.board[j]);
  if (!way.length) { caught(run, events, from); return; }
  const me = f.board[from];
  const [i, d] = way.at(-1);
  f.board[from] = null;
  f.board[i] = me;
  Object.assign(runner, { i, d });
  events.push({ t: 'dash', from, way: way.map(([j]) => j), d });
  settle(run, events);
}
/** He has nowhere to go, or his line has popped (`popped`). */
function caught(run, events, i, popped = false) {
  const f = run.fight;
  f.runner = null;
  if (f.board[i]?.k === 'speedy') f.board[i] = null;
  run.stats.blocked++;
  events.push({ t: 'caught', i, popped });
  knock(run, events);
}
/** He jumps on the board, anywhere he can run, and never into the last gap of a line. */
function jumpIn(run, events) {
  const f = run.fight;
  const last = (i) => [map.rows[rowOf(i)], map.cols[colOf(i)]].some((line) => line.every((j) => j === i || f.board[j]));
  const room = map.cells.filter((i) => free(f, i) && map.beside[i].filter((j) => free(f, j)).length > 1 && !last(i));
  if (!room.length) return;
  const i = pick(run, room);
  const long = (way) => { let n = 0; for (let [r, c] = [rowOf(i) + STEP[way][0], colOf(i) + STEP[way][1]]; r >= 0 && c >= 0 && r < map.h && c < map.w && map.on[at(r, c)] && free(f, at(r, c)); r += STEP[way][0], c += STEP[way][1]) n++; return n; };
  const d = shuffled(run, Object.keys(STEP)).reduce((a, way) => (long(way) > long(a) ? way : a));
  f.runner = { i, d };
  f.board[i] = { c: -1, k: 'speedy', n: f.no };
  events.push({ t: 'runner', i, d });
}
/** Nobody has caught him with this tray: he drops a stone beside him, and never walls himself in. */
function litter(run, events) {
  const f = run.fight;
  if (!f.runner) return;
  const room = map.beside[f.runner.i].filter((i) => free(f, i));
  const [next] = dashes(f.runner, 1, (j) => !!f.board[j]);
  if (room.length < 2) return;
  const i = pick(run, room.filter((j) => j !== next[0]));
  f.board[i] = stoneOf(run);
  run.stats.stones++;
  events.push({ t: 'litter', i, from: f.runner.i });
  settle(run, events);
}

// ---------------------------------------------------------------- Sticky, Slimeball and the Color Thief

/** The gum lets go: something has popped, or no block could touch the last one any more (`snap`). */
function unstick(run, events, snap = false) {
  if (!run.fight.glue) return;
  run.fight.glue = null;
  events.push({ t: 'glue', cells: null, ...(snap ? { snap } : {}) });
}
/** The slime flows another way with every new tray: from side to side, or any way at all. */
function flow(run, events, ways) {
  const f = run.fight;
  f.slip = ways > 1 ? pick(run, Object.keys(STEP).filter((way) => way !== f.slip)) : BACK[f.slip] === 'left' ? 'left' : 'right';
  events.push({ t: 'slip', way: f.slip });
}
/** The Color Thief wants another color: one that is on the board, and never the one the player has picked. */
function covet(run, events) {
  const f = run.fight;
  const mine = hueOf(run);
  const all = huesOf(run).filter((c) => c !== mine && c !== f.loot?.c);
  const some = all.filter((c) => map.cells.some((i) => f.board[i] && !f.board[i].k && f.board[i].c === c));
  const c = some.length ? pick(run, some) : all.length ? pick(run, all) : f.loot?.c ?? pick(run, huesOf(run));
  f.loot = { c, n: 2 };
  events.push({ t: 'loot', c });
}

// ---------------------------------------------------------------- Sweetheart's broken hearts

/** The halves on the board, heart by heart. */
export const heartsOn = (marks) => [...new Set((marks || []).filter((m) => m.way === 'half').map((m) => m.g))].map((g) => marks.filter((m) => m.g === g));
/** Both halves of a heart have popped in time: it is whole again. */
function mendHeart(run, events) {
  const f = run.fight;
  const heart = f.phase === 'play' && heartsOn(f.marks).find((two) => two.every((m) => m.off));
  if (!heart) return;
  run.stats.blocked++;
  events.push({ t: 'whole', g: heart[0].g, cells: heart.map((m) => m.i) });
  knock(run, events);
}
/** The time is up, and only one half of a heart has popped. She cries, and the other half turns to stone. */
function cry(run, events) {
  const f = run.fight;
  const sad = heartsOn(f.marks).filter((two) => two.some((m) => m.off) && !two.every((m) => m.off));
  if (!sad.length) return;
  const cells = sad.flatMap((two) => two.filter((m) => !m.off).map((m) => m.i)).filter((i) => isSquare(f.board[i]));
  const gone = sad.map(([m]) => m.g);
  f.marks = f.marks.filter((m) => !(m.way === 'half' && gone.includes(m.g)));
  for (const i of cells) f.board[i] = stoneOf(run);
  run.stats.stones += cells.length;
  events.push({ t: 'cry', hearts: gone, cells });
  leak(run, TEARS * sad.length, events, cells, 'tears');
  homing(run, events);
}

// ---------------------------------------------------------------- Stoplight's lamp

/** His light changes. Right after a lost heart it is always green. */
function turnLight(run, events, green = false) {
  const { lamp } = run.fight;
  const on = green || lamp.on === 'red' ? 'green' : 'red';
  if (on === lamp.on) return;
  Object.assign(lamp, { on, n: 0 });
  events.push({ t: 'lamp', on });
}
/** Lines have popped on a red light: cones come down. Never where the rest of the tray couldn't be placed any more. */
function cones(run, events) {
  const f = run.fight;
  const rest = f.tray.filter(Boolean).slice(0, Math.max(0, f.need));
  const cells = [];
  for (let k = phaseOf(run).trick.cones; k > 0; k--) {
    for (let tries = 0; tries < 5; tries++) {
      const [i] = single(run, new Set(cells));
      if (i == null) break;
      f.board[i] = stoneOf(run);
      if (!rest.length || fair(run, rest)) { cells.push(i); break; }
      f.board[i] = null;
    }
  }
  if (!cells.length) return;
  run.stats.stones += cells.length;
  events.push({ t: 'cones', cells });
}

// ---------------------------------------------------------------- the two bars of Spark & Splash

/** Which part of a pop hurts Spark: his red squares, and half of all that are neither red nor blue. */
const redOf = ({ x: { tones, squares } }) => (tones[RED] + (squares - tones[RED] - tones[BLUE]) / 2) / Math.max(1, squares);
/** Takes points off both bars. What is too much for one of them hurts the other. */
function split(f, lost, red) {
  const { left } = f.duo;
  const a = Math.min(left[0], Math.max(Math.round(lost * red), lost - left[1]));
  left[0] -= a;
  left[1] -= lost - a;
}
/** Whoever has been alone for a whole tray helps the other one up again. Once in each bar. */
function helpUp(run, events) {
  const f = run.fight;
  const { duo } = f;
  if (!duo || duo.out < 0 || duo.up || f.no - duo.no < ALONE) return;
  const { out: k } = duo;
  const was = f.left;
  duo.left[k] = Math.round((HELP * phaseOf(run).size) / 2);
  f.left += duo.left[k];
  Object.assign(duo, { out: -1, up: true });
  events.push({ t: 'up', k, was, bar: f.bar, left: f.left, duo: duo.left.slice() });
}
/** All red squares turn blue, and all blue ones red. */
function swapTones(run, events) {
  const { board } = run.fight;
  const cells = map.cells.filter((i) => board[i] && !board[i].k && (board[i].c === RED || board[i].c === BLUE));
  if (!cells.length) return;
  for (const i of cells) board[i] = { ...board[i], c: board[i].c === RED ? BLUE : RED };
  events.push({ t: 'switch', cells });
}

// ---------------------------------------------------------------- Mochi's box

/**
 * The box he can't resist: a hole of 2 by 2 with walls on three sides, or one where he fills a line. Of all there are he
 * takes the one that fits him best, with the most walls. Null if there is none. `lines`: how many he fills.
 */
export function boxOf(run, board = run.fight.board) {
  const wall = (list) => list.every(([r, c]) => r < 0 || c < 0 || r >= map.h || c >= map.w || !map.on[at(r, c)] || board[at(r, c)]);
  let best = null;
  for (const cells of map.patch(2, 2)) {
    if (cells.some((i) => board[i])) continue;
    const [r, c] = [rowOf(cells[0]), colOf(cells[0])];
    const walls = [[[r - 1, c], [r - 1, c + 1]], [[r + 2, c], [r + 2, c + 1]], [[r, c - 1], [r + 1, c - 1]], [[r, c + 2], [r + 1, c + 2]]].filter(wall).length;
    const next = board.slice();
    for (const i of cells) next[i] = { c: -1 };
    const full = fullLines(next, run.fight.frozen);
    const lines = full.rows.filter((n) => n === r || n === r + 1).length + full.cols.filter((n) => n === c || n === c + 1).length;
    if (walls < 3 && !lines) continue;
    const v = 10 * walls + lines;
    if (!best || v > best.v) best = { cells, lines, walls, v };
  }
  return best;
}
/** If it fits, he sits. Every line he fills pops, and he goes along with it. */
function sit(run, { cells, lines }, events) {
  const f = run.fight;
  const w = ++f.link;
  for (const i of cells) f.board[i] = { c: -1, k: 'loaf', w, n: f.no };
  events.push({ t: 'sit', cells, good: lines > 0 });
  settle(run, events);
}
/** Zoomies: with every block he swats a square off the board, and looks at the next one. Not when the rest of the tray needs it to be there. */
function swipe(run, events, first = false) {
  const f = run.fight;
  if (!phaseOf(run).trick.zoom || f.knock) { f.paw = null; return; }
  const held = heldOf(f);
  const own = () => yours(f, new Set(held));
  const cells = [];
  if (!first && f.paw != null && own().includes(f.paw)) {
    const was = f.board[f.paw];
    f.board[f.paw] = null;
    const rest = f.tray.filter(Boolean).slice(0, Math.max(0, f.need));
    if (rest.length && !fair(run, rest)) f.board[f.paw] = was; else { cells.push(f.paw); saved(f, cells); }
  }
  const [next] = own().map((i) => ({ i, v: worth(f, i) + roll(run) * 3 })).sort((a, b) => b.v - a.v);
  f.paw = next ? next.i : null;
  events.push({ t: 'swat', cells, next: f.paw });
}

// ---------------------------------------------------------------- Bandit's reels

/** The player stops the next reel: on the sign at this place of its strip. Null when no reels are spinning. */
export function stop(run, place) {
  look(run);
  const f = run.fight;
  if (f?.phase !== 'play' || !f.spin) return null;
  broken = false;
  const { strips, got } = f.spin;
  const strip = strips[got.length];
  const sign = strip[((Math.round(place) % strip.length) + strip.length) % strip.length];
  got.push(sign);
  const events = [{ t: 'stop', k: got.length - 1, sign }];
  if (got.length < strips.length) return events;
  f.spin = null;
  const { bar } = f;
  if (got.every((x) => x === sign)) {
    run.stats.blocked++;
    events.push({ t: 'jackpot', sign });
    hit(run, JACKPOT, events, 'jackpot');
    if (f.phase === 'play' && f.bar === bar) knock(run, events);
  } else {
    earn(run, got.reduce((sum, x) => sum + (SIGNS[x].coins || 0), 0), events, [], 'reels');
    hit(run, got.reduce((sum, x) => sum + (SIGNS[x].points || 0), 0), events, 'star');
    if (f.phase === 'play' && f.bar === bar) announce(run, events, got.flatMap((x) => (SIGNS[x].attack ? partsOf(SIGNS[x].attack) : [])), got);
  }
  check(run, events);
  return events;
}

// ---------------------------------------------------------------- the last one plays along

/** The shapes of his blocks. */
const HAND = ['q2', 't1', 't3', 'l1', 'j1', 's1', 'z2', 'h4', 'v4', 'h3', 'v3', 'c1', 'c3', 'h2', 'v2'];
/**
 * Where he puts his next block, the first of the three he has: `{ s, cells, rows, cols }`. If he can finish a line, he does,
 * and it is his: `rows` and `cols`. If not, he goes where a line is nearly full. When there is hardly any room, or his
 * block doesn't fit, he waits: null. It isn't up to chance, so the screen can show it.
 */
export function hisBest(run, board = run.fight.board) {
  const f = run.fight;
  const [s] = f.his;
  const room = map.cells.filter((i) => !board[i]).length / map.cells.length;
  if (room < 0.25) return null;
  const was = fullLines(board, f.frozen);
  let best = null;
  for (const cells of placesFor(SHAPES[s].cells, (i) => !board[i])) {
    const lines = [...new Set(cells.map((i) => rowOf(i)))].map((n) => ['rows', n, map.rows[n]]).concat([...new Set(cells.map((i) => colOf(i)))].map((n) => ['cols', n, map.cols[n]]));
    const mine = { rows: [], cols: [] };
    let v = 0;
    for (const [way, n, line] of lines) {
      if (f.frozen[way].includes(n) || line.some((i) => isStone(board[i]))) continue;
      const have = line.filter((i) => board[i] || cells.includes(i)).length;
      if (have === line.length && !was[way].includes(n)) mine[way].push(n); else v += 6 * (have / line.length) ** 3;
    }
    let snug = 0;
    for (const i of cells) snug += 4 - map.beside[i].filter((j) => !board[j]).length;
    v += 100 * (mine.rows.length + mine.cols.length) + 0.25 * snug + (((cells[0] + 1) * 37 + f.no * 23) % 17) / 40;
    if (!best || v > best.v) best = { s, cells, ...mine, v };
  }
  return best;
}
/** After the player's tray it is his turn. */
function plays(run, events) {
  const f = run.fight;
  if (!f.his || f.knock) return;
  for (let k = phaseOf(run).trick.turn; k > 0 && f.phase === 'play' && f.his && !f.knock; k--) {
    const it = hisBest(run);
    if (!it) { // it doesn't go anywhere: he takes another one
      const [old] = f.his.splice(0, 1);
      f.his.push(pick(run, HAND));
      events.push({ t: 'plays', s: old, cells: [], rows: [], cols: [], gone: [], his: f.his.slice() });
      return;
    }
    const { s, cells, rows, cols } = it;
    const n = rows.length + cols.length;
    if (n && f.ripe) { pour(run, events); k++; continue; } // the player's line pops before he can take it apart
    for (const i of cells) f.board[i] = { c: -1, k: 'his', n: f.no };
    f.his.shift();
    f.his.push(pick(run, HAND));
    const gone = cellsOf(rows, cols);
    events.push({ t: 'plays', s, cells, rows, cols, gone, his: f.his.slice() });
    if (n) {
      saved(f, gone);
      for (const i of gone) f.board[i] = null;
      leak(run, TAKES * n, events, gone, 'his');
    }
    homing(run, events);
    settle(run, events);
  }
}

// ---------------------------------------------------------------- where all of them come in

/** Where a guard comes in who walks that way: in a lane with a long way ahead of him, and not right beside another one. */
function gate(run, taken, d) {
  const f = run.fight;
  const open = lanes(d).filter((line) => line.length && free(f, line[0]) && !taken.has(line[0]));
  const apart = open.filter(([i]) => !map.beside[i].some((j) => taken.has(j)));
  const far = (line) => { const k = line.findIndex((i) => f.board[i]); return k < 0 ? line.length : k; };
  const best = (apart.length ? apart : open).map((line) => ({ i: line[0], v: far(line) + roll(run) * 4 })).sort((a, b) => b.v - a.v)[0];
  return best ? lots([best.i], { d }) : [];
}

/** What one part of an attack aims at. `most`: how many free squares may still be marked. */
const AIM = {
  one: (run, taken) => lots(single(run, taken)),
  drip: (run, taken) => lots(single(run, taken)),
  dust: (run, taken) => lots(single(run, taken), { c: color(run) }),
  splat: (run, taken, { nth }) => lots(single(run, taken), { c: nth % 2 ? BLUE : RED }),
  pair(run, taken) {
    const pairs = PLACE.pairs();
    const apart = pairs.filter((g) => !g.some((i) => touches(i, taken)));
    return lots(roomiest(run, apart.some((g) => g.every((i) => free(run.fight, i))) ? apart : pairs, taken));
  },
  // One square, and the one where it is in the mirror.
  mirror(run, taken) {
    const way = map.ways[map.flips];
    const ok = (i) => free(run.fight, i) && !taken.has(i);
    const room = map.cells.filter((i) => i < way[i] && ok(i) && ok(way[i]));
    const far = room.filter((i) => !touches(i, new Set([...taken, way[i]])));
    if (!room.length) return AIM.one(run, taken);
    const i = pick(run, far.length ? far : room);
    return lots([i, way[i]]);
  },
  guard: (run, taken) => gate(run, taken, 'down'),
  flank(run, taken, { memo }) { memo.side ||= roll(run) < 0.5 ? 'right' : 'left'; return gate(run, taken, memo.side); }, // all of them from the same one
  clump: (run, taken) => lots(roomiest(run, PLACE.clumps(), taken)),
  slab: (run, taken) => lots(roomiest(run, PLACE.slabs(), taken)),
  col: (run, taken) => lots(roomiest(run, PLACE.pillars(), taken)),
  row: (run, taken) => lots(roomiest(run, PLACE.ranks(), taken)),
  // The cat needs a place where all of him fits. `n`: how much room he takes at the most.
  nap(run, taken, { n, most }) {
    const f = run.fight;
    const size = Math.min(n || 9, Math.max(4, most));
    const fit = [PLACE.patches(), PLACE.slabs(), PLACE.clumps()].map((groups) => groups.filter((g) => g.length <= size && g.every((i) => free(f, i) && !taken.has(i)))).find((groups) => groups.length);
    return fit ? lots(pick(run, fit)) : [];
  },
  stretch(run, taken, { most }) {
    const f = run.fight;
    let best = [];
    for (const [lines, step] of [[map.rows, 1], [map.cols, SIZE]]) for (const n of shuffled(run, upTo(lines.length))) {
      let part = [];
      for (const i of [...lines[n], -1]) {
        const goes = i >= 0 && free(f, i) && !taken.has(i);
        if (goes && part.length < Math.max(4, most) && (!part.length || i - part[part.length - 1] === step)) { part.push(i); continue; }
        if (part.length > best.length) best = part;
        part = goes && part.length < Math.max(4, most) ? [i] : []; // on the other side of a hole he starts again
      }
    }
    return lots(best);
  },
  gum(run, taken) {
    const f = run.fight;
    const all = yours(f, taken);
    if (!all.length || taken.size * 3 > filled(f.board)) return [];
    const rated = all.map((i) => ({ i, v: worth(f, i) + roll(run) * 3 })).sort((a, b) => b.v - a.v);
    return lots([rated[0].i]);
  },
  // Where Sprinkles jumps in: right where there is the most to eat. `n`: how many squares he eats at a time.
  burrow(run, taken, { n }) {
    const f = run.fight;
    const rated = yours(f, taken).filter((i) => map.beside[i].some((j) => isSquare(f.board[j])));
    if (rated.length < 4) return [];
    const food = (i) => area(i, 5).filter((j) => isSquare(f.board[j])).length + 2 * map.beside[i].filter((j) => isSquare(f.board[j])).length;
    return lots([rated.map((i) => ({ i, v: food(i) + roll(run) * 5 })).reduce((a, x) => (x.v > a.v ? x : a)).i], { eats: Math.max(1, n) });
  },
  // Two halves of a heart, on two of your squares that no single line can pop.
  half(run, taken) {
    const f = run.fight;
    const rated = yours(f, taken).map((i) => ({ i, v: worth(f, i) + roll(run) * 3 })).sort((a, b) => b.v - a.v);
    for (const [k, a] of rated.entries()) {
      const b = rated.slice(k + 1).find((x) => rowOf(x.i) !== rowOf(a.i) && colOf(x.i) !== colOf(a.i) && Math.abs(rowOf(x.i) - rowOf(a.i)) + Math.abs(colOf(x.i) - colOf(a.i)) > 3);
      if (b) return (colOf(a.i) < colOf(b.i) ? [a, b] : [b, a]).map(({ i }, n) => ({ i, side: n ? 1 : -1 }));
    }
    return [];
  },
  // What the cat would like to push off the table: something that matters to the player.
  swat(run, taken) {
    const f = run.fight;
    const rated = yours(f, taken).map((i) => ({ i, v: worth(f, i) + roll(run) * 4 }));
    return rated.length > 3 ? lots([rated.reduce((a, x) => (x.v > a.v ? x : a)).i]) : [];
  },

  // His hand takes a block of yours, and puts it down where it is in the way: always with less room after it, and more
  // ragged edges. It never finishes a line. If no place is a bad one, he leaves the board alone.
  lift(run, taken) {
    const f = run.fight;
    const [b, stone] = [solid(f.board, Boolean), rowsOf(f.board, isStone)];
    const before = comfort(b, stone);
    const moves = [];
    for (const from of blocksOn(run, taken)) {
      const bare = minus(b, from);
      const [top, left] = [Math.min(...from.map(rowOf)), Math.min(...from.map(colOf))];
      for (const to of placesFor(from.map((i) => [rowOf(i) - top, colOf(i) - left]), (i) => free(f, i) && !taken.has(i))) {
        const after = plus(bare, to);
        if (fills(f, after.map((row, r) => row & ~stone[r]))) continue;
        const now = comfort(after, stone);
        if (before.all - now.all >= 0.5 && now.room < before.room && now.ragged > before.ragged) moves.push({ harm: before.all - now.all, from, to });
      }
    }
    if (!moves.length) return [];
    const { from, to } = nasty(run, moves);
    for (const i of to) taken.add(i);
    return from.map((i, k) => ({ i, to: to[k] }));
  },
  // A block of Player 2, where it is most in the way. On a crowded board it is a small one. Its squares fill a line like any others.
  p2(run, taken, { most }) {
    const f = run.fight;
    const [b, stone] = [solid(f.board, Boolean), rowsOf(f.board, isStone)];
    const before = comfort(b, stone).all;
    const moves = ['q2', 't1', 't3', 'l1', 'j1', 's1', 'z2', 'c1', 'c3', 'h2', 'v2'].filter((s) => SHAPES[s].size <= Math.max(2, most) && (SHAPES[s].size > 3 || most < 4))
      .flatMap((s) => placesFor(SHAPES[s].cells, (i) => free(f, i) && !taken.has(i)).flatMap((g) => {
        const after = plus(b, g);
        return fills(f, after.map((row, r) => row & ~stone[r])) ? [] : [{ g, harm: before - comfort(after, stone).all }];
      }));
    return moves.length ? lots(nasty(run, moves).g) : [];
  },
  // One of your crowns, and the free square he puts it on.
  take(run, taken) {
    const me = prey(run);
    return me ? lots(single(run, taken), { id: me.id }) : [];
  },
  // One of the tray's blocks, and where it lands when he throws it.
  snatch(run, taken) {
    const f = run.fight;
    const slots = shuffled(run, f.tray.flatMap((p, k) => (open(p) && SHAPES[p.s].size > 1 && SHAPES[p.s].size < BIG && slotGoes(run, k) ? [k] : [])));
    if (!slots.length) return [];
    const [k] = slots;
    const spots = placesFor(SHAPES[f.tray[k].s].cells, (i) => free(f, i) && !taken.has(i));
    if (!spots.length) return [];
    f.tray[k].want = true;
    return lots(pick(run, spots), { slot: k });
  },
};
/** What a part does to the board as a whole. */
const PLAN = {
  // The board leans to one side, and that is where everything goes. `n`: how many squares turn to stone. `lot` settles
  // which ones, if more of them fall equally far.
  tumble: (run, moves, { n }) => ({ k: 'tumble', side: roll(run) < 0.5 ? 'right' : 'left', n, lot: run.fight.no }),
  // Where the King comes down, and the way he walks from there: a long one.
  king(run) {
    const { board } = run.fight;
    const all = map.cells.filter(throne).flatMap((i) => Object.keys(STEP).map((d) => {
      let long = 0;
      for (let k = strideOf(i, d); k >= 0; k = strideOf(k, d)) long++;
      return { i, d, v: long - 0.6 * throne(i).filter((j) => board[j]).length + roll(run) * 1.5 };
    }));
    const { i, d } = all.reduce((a, x) => (x.v > a.v ? x : a));
    return { k: 'king', cells: throne(i), d };
  },
  // What hangs on Rivet's crane: a girder, two of them, or a long beam. From 5 on the wrecking ball swings along. `at`: the
  // column it hangs over, which the player picks: see `aim`.
  crane(run, moves, { n }) {
    const wide = Math.max(3, map.w >> 1);
    const [high, w] = [[1, wide], [2, wide], [4, 1]][(n - 1) % 4];
    const m = { k: 'crane', high, wide: w, ...(n > 4 ? { ball: 1 } : {}) };
    return { ...m, at: pick(run, spotsOf(m)) };
  },
  // One row turns red, and one blue: those with the most squares of yours in them.
  brush(run) {
    const { board } = run.fight;
    const rated = map.rows.map((line, r) => ({ r, v: line.filter((i) => board[i] && !board[i].k).length + roll(run) * 2 })).sort((a, b) => b.v - a.v);
    const first = roll(run) < 0.5;
    return { k: 'brush', rows: [{ r: rated[0].r, c: first ? RED : BLUE }, { r: rated[1].r, c: first ? BLUE : RED }] };
  },
  flip: () => ({ k: 'flip' }),
  push(run, moves) {
    const f = run.fight;
    const lanes = [['row', map.rows], ['col', map.cols]].flatMap(([way, lines]) => lines.map((line, n) => ({ way, n, v: line.filter((i) => isSquare(f.board[i])).length + roll(run) * 2.5 })))
      .filter(({ way, n }) => !moves.some((m) => m.k === 'push' && m.way === way && Math.abs(m.n - n) < 2)).sort((a, b) => b.v - a.v);
    const { way, n } = lanes[0];
    return { k: 'push', way, n, by: roll(run) < 0.5 ? 1 : -1 };
  },
  light: (run) => ({ k: 'light', ...lightsOf(run, run.fight.frozen) }),
  // Big Shot's safe, with `n` coins in it. One at a time, and where more than two lines go by: that is where it can be opened.
  vault(run, moves, { n }, taken) {
    if (run.fight.board.some(isSafe)) return null;
    const all = PLACE.clumps().filter((g) => !g.some((i) => taken.has(i)));
    const open = all.filter((g) => new Set(g.flatMap((i) => map.beside[i].filter((j) => !g.includes(j)))).size > 5);
    if (!all.length) return null;
    const cells = pick(run, open.length ? open : all);
    for (const i of cells) taken.add(i);
    return { k: 'vault', cells, n };
  },
  // The Frame closes up to `n` sides, and opens all the others. Mostly it goes where it isn't yet, and from more than two
  // sides back to two.
  frame(run, moves, { n }, taken) {
    const now = run.fight.on?.split('|')[1] || '';
    const many = now.length > 2 ? 2 : n;
    const rated = shuffled(run, framesOf(wholeOf(map))).filter((sides) => sides !== now && sides.length <= many).map((sides) => ({ sides, v: sides.length - 0.9 * [...sides].filter((x) => now.includes(x)).length }));
    if (!rated.length) return null;
    const { sides } = rated.reduce((a, x) => (x.v > a.v ? x : a));
    const { on } = framed(`${wholeOf(map).id}|${sides}`);
    for (const i of map.cells) if (!on[i]) taken.add(i); // no stone lands where he is about to close
    return { k: 'frame', sides };
  },
  // The rows or the columns with the most on them, whichever have more: they shake until he slams, and then they fly apart.
  // A line with a stone in it can't pop, so nobody could save it: he only shakes one of those if there are no others.
  slam(run, moves, { n }) {
    const { board } = run.fight;
    const most = (way, lines) => {
      const best = lines.flatMap((line, k) => {
        const on = line.filter((i) => board[i]);
        return on.length && on.length < line.length ? [{ k, v: on.length + roll(run) - (on.some((i) => isStone(board[i])) ? 99 : 0) }] : [];
      }).sort((a, b) => b.v - a.v).slice(0, n || 2).filter((x, _, [first]) => x.v > 0 || first.v < 0);
      return { way, ns: best.map(({ k }) => k).sort((a, b) => a - b), v: best.reduce((sum, x) => sum + x.v, 0) };
    };
    const [rows, cols] = [most('row', map.rows), most('col', map.cols)];
    const { way, ns } = rows.v >= cols.v ? rows : cols;
    return { k: 'slam', way, ns, side: pick(run, way === 'row' ? ['left', 'right'] : ['top', 'bottom']) };
  },
  // A hand flat on the glass, where the most is going on.
  print(run) {
    const { board } = run.fight;
    const { r, c } = map.glass.map(({ r, c, cells }) => ({ r, c, v: cells.filter((i) => board[i]).length + roll(run) * 5 })).reduce((a, x) => (x.v > a.v ? x : a));
    return { k: 'print', r, c };
  },
  // The remote: what the player does with this tray is noted, to be played backwards. A pop stops the tape.
  rew: () => ({ k: 'rew', tape: [] }),
  // The Swap button. He leaves it alone when there is nothing left on it.
  bin: (run) => (run.fight.swaps > 0 && !run.fight.binned ? { k: 'bin' } : null),
  // One of the tray's blocks, if there is another one to place before it.
  trade(run) {
    const f = run.fight;
    const slots = f.tray.flatMap((p, k) => (open(p) && !p.want && slotGoes(run, k) ? [k] : []));
    if (slots.length < 2) return null;
    const slot = pick(run, slots);
    f.tray[slot].want = 'trade';
    return { k: 'trade', slot };
  },
};

const frames = {};
/** The sides of a board that can be closed at once, as `tl`: no line may get shorter than 4 squares, and every block of the bag must still find a place. */
export function framesOf(base) {
  return frames[base.id] ||= upTo(15).map((k) => [...'trbl'].filter((_, j) => (k + 1) >> j & 1).join('')).filter((sides) => {
    const { h, w, on, rows, cols } = framed(`${base.id}|${sides}`);
    return [...rows, ...cols].every((line) => !line.length || line.length > 3)
      && bagOf(base).every(({ s }) => upTo(h).some((r) => upTo(w).some((c) => SHAPES[s].cells.every(([y, x]) => c + x < w && on[at(r + y, c + x)]))));
  });
}
/** Which lines can't pop next, where a ruling says so: all the rows, or all the columns. `was`: the ones now. */
function lightsOf(run, was = FREE) {
  if (!phaseOf(run).trick.rule) return { rows: [], cols: [] };
  return was.cols.length ? { rows: upTo(map.h), cols: [] } : { rows: [], cols: upTo(map.w) };
}

/** A stone of whoever is fighting. */
function stoneOf(run) {
  const { skin } = FIGHTS[actorOf(run)];
  return { c: -1, k: 'stone', hp: rulesOf(run).tough, ...(skin ? { s: skin } : {}) };
}

/** The next attack. What Bandit does is up to his reels, and nothing goes on until the player has stopped them. */
function mark(run, events) {
  const f = run.fight;
  if (f.skip) { f.skip = false; events.push({ t: 'calm', why: 'skip' }); return; }
  const phase = phaseOf(run);
  if (!phase.reels) { announce(run, events, phase.attack); return; }
  f.spin = { strips: upTo(3).map(() => shuffled(run, Object.keys(SIGNS))), got: [] };
  events.push({ t: 'reels', strips: f.spin.strips.map((strip) => strip.slice()) });
}
/** Marks what comes next. On a crowded board there is less. */
function announce(run, events, parts, signs = []) {
  const f = run.fight;
  const taken = new Set();
  const [marks, moves, memo] = [[], [], {}];
  let most = Math.floor(map.cells.filter((i) => free(f, i)).length / 4);
  parts.forEach((part, g) => {
    const kind = PARTS[part.way];
    if (kind === 'move') { const m = PLAN[part.way](run, moves, part, taken); if (m) moves.push(m); return; }
    for (const m of AIM[part.way](run, taken, { n: part.n, nth: g, most, memo })) {
      if (kind === 'cover' && part.way !== 'nap' && part.way !== 'stretch' && --most < 0 && part.way !== 'p2') return;
      taken.add(m.i);
      marks.push({ ...m, g, way: part.way });
    }
  });
  if (!marks.length && !moves.length) return;
  f.marks = marks;
  f.moves = moves;
  f.fuse = marks.some((m) => m.way === 'half') ? 2 : 1; // broken hearts stay for two trays
  events.push({ t: 'mark', what: phaseOf(run).what, marks: marks.map((m) => ({ ...m })), moves: moves.map(({ tape, ...m }) => ({ ...m })), signs });
}
/** One of the moves to come won't: the player has done what stops it. Returns which, for the screen. */
function foil(f, how) {
  const mine = (f.moves || []).filter((m) => STOP[m.k] === how && !m.off);
  for (const m of mine) m.off = true;
  return mine.map((m) => m.k);
}
/** Lines that have popped can't be shaken apart any more. When none is left, that stops the slam. Returns what `foil` does. */
function steady(f, rows, cols) {
  let [had, left] = [0, 0];
  for (const m of f.moves || []) if (m.k === 'slam' && !m.off) { had += m.ns.length; m.ns = m.ns.filter((n) => !(m.way === 'row' ? rows : cols).includes(n)); left += m.ns.length; }
  return had && !left ? foil(f, 'lines') : [];
}
/** What is coming, in a few words, and what to do about it. */
export function comingOf(run) {
  const f = run.fight;
  if (!f.marks) return null;
  const { what } = phaseOf(run);
  const kinds = [...new Set(f.marks.filter((m) => !m.off).map((m) => PARTS[m.way]))];
  return { what, kind: kinds.length > 1 ? 'mixed' : kinds[0] || 'move', many: f.marks.length };
}
/** Whatever was coming doesn't come. */
function callOff(f) {
  if (f.marks) f.round = (f.round || 0) + 1;
  f.marks = f.moves = null;
  for (const p of f.tray) if (p) delete p.want;
}
/** The marks that come to nothing when these squares go: there is nothing left to stick to, to steal, or to carry off. */
const stopped = (f, gone) => (f.marks || []).filter((m) => PARTS[m.way] === 'pop' && !m.off && (gone.includes(m.i) || (WHOLE.has(m.way) && f.marks.some((x) => x.g === m.g && gone.includes(x.i)))));
function saved(f, gone) {
  const out = stopped(f, gone);
  for (const m of out) m.off = true;
  return out.map((m) => m.i);
}

/** What was marked comes down. A mark that was met in time does nothing. */
function land(run, events) {
  const f = run.fight;
  const { marks, bar, board } = f;
  const moves = f.moves || [];
  // A line that waits is as good as popped: nothing happens to it.
  const { rows, cols } = ripeOf(f);
  const safe = heldOf(f);
  if (safe.length) { saved(f, safe); foil(f, 'pop'); steady(f, rows, cols); }
  callOff(f);
  const late = digIn(run, events, safe);
  // A box! Nothing else matters to Mochi now.
  const box = phaseOf(run).trick.box && boxOf(run);
  if (box) { sit(run, box, events); return; }
  const [came, met] = [[], []];
  let drips = 0;
  let link = null;
  // What works as a whole: the cat's bed, a block of his own, a block he carries off. One square in the way, and that's that.
  const works = new Map();
  const traps = trapsOf(run, marks);
  for (const m of marks) if (WHOLE.has(m.way) && !works.has(m.g)) works.set(m.g, marks.filter((x) => x.g === m.g).every((x) => (PARTS[x.way] === 'pop' ? !x.off && isSquare(f.board[x.i]) && free(f, x.to) : free(f, x.i))));
  for (const m of marks) {
    const kind = PARTS[m.way];
    const cell = f.board[m.i];
    if (works.get(m.g) === false || traps.includes(m.i)) met.push(m);
    else if (kind === 'pop') {
      if (m.off || !isSquare(cell)) { met.push(m); continue; }
      came.push(m);
      if (m.way === 'gum') f.board[m.i] = { ...cell, g: 1 };
      else if (m.way === 'half') f.board[m.i] = stoneOf(run);
      else if (m.way === 'burrow') { f.guest = { i: m.i, d: longest(f, m.i), eats: m.eats, ate: [{ i: m.i, c: cell.c }] }; f.board[m.i] = { c: -1, k: 'mouse', n: f.no }; }
      else { f.board[m.i] = null; if (m.way === 'lift') f.board[m.to] = cell; }
    } else if (!free(f, m.i)) met.push(m);
    else {
      came.push(m);
      if (m.way === 'drip') drips++;
      else if (m.way === 'p2') f.board[m.i] = { c: -1, k: 'p2', n: f.no };
      else if (m.d) f.board[m.i] = { c: -1, k: 'guard', d: m.d, n: f.no };
      else if (m.way === 'take') { const me = run.crowns.find((x) => x.id === m.id); if (me) { me.away = m.i; f.board[m.i] = { c: -1, k: 'crown', id: m.id, n: f.no }; } }
      else if (m.way === 'nap' || m.way === 'stretch') { link ||= ++f.link; f.board[m.i] = { ...stoneOf(run), s: 'cat', w: link }; }
      else if (m.c != null) f.board[m.i] = { c: m.c, n: f.no };
      else f.board[m.i] = stoneOf(run);
    }
  }
  const foiled = moves.filter((m) => STOP[m.k] && m.off).length;
  const perfect = marks.length + foiled > 0 && !came.length && !f.robbed && !moves.some((m) => STOP[m.k] && !m.off && m.k !== 'slam'); // a slam is hard to stop, and spoils nothing
  f.robbed = false;
  // The nine squares of a nap are one thing to stop.
  const blocked = met.filter((m) => !WHOLE.has(m.way)).length + [...works.values()].filter((ok) => !ok).length + foiled;
  run.stats.stones += came.length;
  run.stats.blocked += blocked;
  events.push({ t: 'land', came, met, perfect });
  // Some are beaten when nothing at all gets through.
  if (perfect && FIGHTS[actorOf(run)].walls && !late) knock(run, events); else if (perfect) hit(run, BLOCKED, events, 'blocked');
  const pay = stonePay(run, { blocked });
  hit(run, pay.gain, events, 'stones', pay.by);
  if (traps.length && f.phase === 'play' && f.board === board) snap(run, traps, events);
  leak(run, drips * DRIP, events, came.filter((m) => m.way === 'drip').map((m) => m.i));
  if (f.ripe && moves.some((m) => !m.off && SHOVES.has(m.k))) pour(run, events);
  for (const m of moves) if (f.phase === 'play' && f.bar === bar && !m.off && !f.knock) MOVE[m.k](run, m, events);
  homing(run, events);
  settle(run, events);
}
/** Where a Mousetrap is set: the squares where something is about to land, and that are shut in on all sides. */
export const trapsOf = (run, marks = run.fight.marks, board = run.fight.board) => (has(run, 'mousetrap') ? (marks || []).filter((m) => PARTS[m.way] === 'cover' && !WHOLE.has(m.way) && !m.off && !board[m.i] && shutIn(board, m.i)).map((m) => m.i) : []);
/** Is this gap shut in on all sides, and no bigger than it may be? */
function shutIn(board, i) {
  const gap = [i];
  for (const x of gap) for (const j of map.beside[x]) if (!board[j] && !gap.includes(j)) { if (gap.length >= N.gap) return false; gap.push(j); }
  return true;
}
/** It snaps: what was to land there doesn't, and its row and column pop. */
function snap(run, cells, events) {
  const me = run.crowns.find((x) => x.id === 'mousetrap');
  const { made } = me;
  helped(run, events, 'mousetrap', { cells });
  me.made = made + pop(run, [...new Set(cells.map(rowOf))], [...new Set(cells.map(colOf))], { trap: true }, events).gain; // all of it: without the trap nothing would pop
}
/**
 * A crown that lies on the board is remembered by its square, and back on the shelf as soon as it isn't there any more.
 * And the King is all there, or he turns to stone.
 */
function homing(run, events, all = false) {
  const f = run.fight;
  for (const [me, k] of [[f.guest, 'mouse'], [f.runner, 'speedy']]) if (me && f.board[me.i]?.k !== k) { const i = f.board.findIndex((cell) => cell?.k === k); if (i >= 0) me.i = i; } // everything has moved, and he along with it
  if (f.glue && !f.glue.every((i) => isSquare(f.board[i]))) {
    f.glue = f.glue.filter((i) => isSquare(f.board[i]));
    if (f.glue.length) events.push({ t: 'glue', cells: f.glue.slice() }); else unstick(run, events);
  }
  if (f.vault) { // all four squares of a safe come along with each other, or it falls apart
    const cells = map.cells.filter((i) => isSafe(f.board[i]));
    if (cells.length === 4 && PLACE.clumps().some((g) => g.every((i) => cells.includes(i)))) f.vault.cells = cells; else for (const i of cells) f.board[i] = null;
  }
  const king = map.cells.filter((i) => f.board[i]?.k === 'king');
  if (king.length && !(king.length === 4 && throne(king[0])?.every((i) => king.includes(i)))) {
    for (const i of king) f.board[i] = stoneOf(run);
    events.push({ t: 'dig', cells: king });
  }
  run.crowns.forEach((me, k) => {
    if (here(me)) return;
    const i = all ? -1 : f.board.findIndex((cell) => cell?.k === 'crown' && cell.id === me.id);
    if (i >= 0) { me.away = i; return; }
    const from = me.away;
    delete me.away;
    if (all && f.board[from]?.k === 'crown') f.board[from] = null;
    events.push({ t: 'home', k, id: me.id, i: from });
  });
}
/** Turns the whole board, in one of the ways that this one can be turned. */
function turned(run, way) {
  const { board } = run.fight;
  const next = board.slice();
  for (const i of map.cells) next[map.ways[way][i]] = board[i];
  run.fight.board = next;
}
/** These would take a full line apart, or hold it back. So one that waits pops before them. */
const SHOVES = new Set(['push', 'slam', 'light', 'rew', 'tumble', 'king', 'vault', 'frame']);
/** How far a square slides from one side to the other. */
export const deep = ([i, to]) => Math.abs(colOf(i) - colOf(to));
/**
 * What happens on this board when it goes over to that side: how everything slides, which of the player's squares fall
 * far enough to turn to stone (those that fall the furthest come first), and how many of them can at the most. Of those
 * that fall equally far, it looks like chance who comes first, but it stays the same for the whole tray.
 */
export function tumbling(board, side, lot = 0) {
  const falls = slide(board, BACK[side]);
  const turn = (i) => ((i + 1) * 37 + lot * 23) % 67;
  const far = falls.filter((x) => deep(x) >= FAR && isSquare(board[x[0]]) && !board[x[0]].k).sort((a, b) => deep(b) - deep(a) || turn(a[0]) - turn(b[0]));
  return { falls, far, most: Math.floor(map.cells.filter((i) => !board[i]).length / 4) };
}
/** The squares that turn to stone if this board tumbles now, the way that was announced: what the player sees is what comes. */
export function doomed(board, { side, n, lot }) {
  const { far, most } = tumbling(board, side, lot);
  return far.slice(0, Math.min(n, most)).map(([i]) => i);
}
/** Which way Sprinkles goes first: where he can eat the longest. */
const longest = (f, i) => {
  const run = (d) => { let n = 0; for (let [r, c] = [rowOf(i) + STEP[d][0], colOf(i) + STEP[d][1]]; r >= 0 && c >= 0 && r < map.h && c < map.w && isSquare(f.board[at(r, c)]); r += STEP[d][0], c += STEP[d][1]) n++; return n; };
  return Object.keys(STEP).map((d) => [d, run(d)]).reduce((a, b) => (b[1] > a[1] ? b : a))[0];
};
/** What a boss does to the whole board. */
const MOVE = {
  // The load falls where the player let it. A line it fills pops, and that beats him. All the rest of it is just in the way.
  crane(run, m, events) {
    const f = run.fight;
    const { bar } = f;
    const { cells, smash, rows, cols } = fallOf(run, m);
    const good = rows.length + cols.length > 0;
    if (f.ripe && (smash || good)) pour(run, events);
    const inside = cellsOf(rows, cols);
    const stay = cells.filter((i) => !inside.includes(i));
    for (const i of cells) f.board[i] = stay.includes(i) ? stoneOf(run) : { c: -1, k: 'beam', n: f.no };
    run.stats.stones += stay.length;
    if (good) run.stats.blocked++;
    events.push({ t: 'crane', at: m.at, high: m.high, wide: m.wide, cells, smash, good, stones: stay });
    homing(run, events);
    settle(run, events);
    if (f.phase !== 'play' || f.bar !== bar) return;
    if (good) { knock(run, events); return; }
    if (!m.ball) return;
    const ball = ballOf(m, m.at, f.board);
    const hits = whole(f.board, ball.cells);
    const broke = hits.filter((i) => isStone(f.board[i]));
    const hurt = hits.filter((i) => !broke.includes(i));
    for (const i of broke) f.board[i] = null;
    for (const i of hurt) f.board[i] = stoneOf(run);
    run.stats.stones += hurt.length;
    events.push({ t: 'ball', left: ball.left, cells: hurt, broke });
    homing(run, events);
    settle(run, events);
  },
  // One row turns red, and one blue. Stones stay as they are.
  brush(run, { rows }, events) {
    const { board } = run.fight;
    const lines = rows.map(({ r, c }) => ({ r, c, cells: map.rows[r].filter((i) => board[i] && !board[i].k) }));
    for (const { c, cells } of lines) for (const i of cells) { const { was, ...cell } = board[i]; board[i] = { ...cell, c }; }
    events.push({ t: 'brush', lines });
  },
  // The board turns, so the side it leaned to is down, and there everything falls. A board that can't be turned rocks to
  // that side and back. The squares that fall the furthest turn to stone, and if none does, that beats him.
  tumble(run, { side, n, lot }, events) {
    const f = run.fight;
    const { bar } = f;
    const { falls, far: all, most } = tumbling(f.board, side, lot);
    const far = all.slice(0, Math.min(n, most));
    f.board = moved(f.board, falls);
    for (const [, to] of far) f.board[to] = stoneOf(run);
    const way = side === 'right' ? 'quarter' : 'back';
    const now = map.ways[way] ? (i) => map.ways[way][i] : (i) => i;
    if (map.ways[way]) turned(run, way);
    run.stats.stones += far.length;
    events.push({ t: 'tumble', side, way: map.ways[way] ? way : null, falls: falls.map(([i, to]) => [now(i), now(to)]), stones: far.map(([, to]) => now(to)) });
    homing(run, events);
    settle(run, events);
    if (falls.length && !far.length && f.bar === bar) knock(run, events);
  },
  // He comes down with all his weight. What was there is no more.
  king(run, { cells, d }, events) {
    const f = run.fight;
    const crushed = cells.filter((i) => f.board[i]);
    for (const i of cells) f.board[i] = { c: -1, k: 'king', d, n: f.no, w: -1 };
    events.push({ t: 'king', cells, d, crushed });
    homing(run, events);
    settle(run, events);
  },
  flip(run, m, events) { turned(run, map.flips); events.push({ t: 'flip', way: map.flips }); },
  push(run, { way, n, by }, events) {
    const { board } = run.fight;
    const lane = lineOf(way, n);
    if (by < 0) lane.reverse();
    const was = lane.map((i) => board[i]);
    lane.forEach((i, k) => { board[i] = k ? was[k - 1] : null; });
    events.push({ t: 'push', way, n, by, lane, lost: was[was.length - 1] });
  },
  slam(run, { side, way, ns }, events) {
    const f = run.fight;
    const falls = apart(run, f.board, shaken({ way, ns }));
    f.board = moved(f.board, falls);
    events.push({ t: 'slam', side, way, ns, falls });
  },
  print(run, { r, c }, events) {
    run.fight.fog = { r, c, n: FOG };
    events.push({ t: 'fog', r, c });
  },
  // The tape runs backwards: the blocks of the last tray come off the board, and they are the next tray too.
  rew(run, { tape }, events) {
    const f = run.fight;
    const back = tape.slice(-trayOf(run).place);
    const cells = map.cells.filter((i) => back.some(({ b }) => f.board[i]?.b === b));
    if (!cells.length) return;
    for (const i of cells) f.board[i] = null;
    f.back = back.map(({ b, ...piece }) => piece);
    events.push({ t: 'rew', cells });
  },
  bin(run, m, events) {
    run.fight.binned = true;
    events.push({ t: 'bin' });
  },
  trade() {}, // that came as soon as another block was placed
  // The safe comes down, and what was there is no more.
  vault(run, { cells, n }, events) {
    const f = run.fight;
    const crushed = whole(f.board, cells.filter((i) => f.board[i]));
    for (const i of crushed) f.board[i] = null;
    const w = ++f.link;
    for (const i of cells) f.board[i] = { c: -1, k: 'stone', hp: SAFE, s: 'safe', w };
    f.vault = { cells: cells.slice(), n };
    run.stats.stones++;
    events.push({ t: 'vault', cells, crushed, n });
    homing(run, events);
    settle(run, events);
  },
  // These sides close, and the others open. What was there is gone, and the lines that are full now pop: they are shorter.
  frame(run, { sides }, events) {
    const f = run.fight;
    f.on = `${wholeOf(map).id}|${sides}`;
    look(run);
    const gone = f.board.flatMap((cell, i) => (cell && !map.on[i] ? [i] : []));
    for (const i of gone) f.board[i] = null;
    events.push({ t: 'frame', on: f.on, sides, gone });
    homing(run, events);
    settle(run, events);
  },
  light(run, { rows, cols }, events) {
    const { bar } = run.fight;
    thaw(run, events);
    if (run.fight.phase !== 'play' || run.fight.bar !== bar) return; // the next phase has lights of its own
    run.fight.frozen = { rows, cols };
    events.push({ t: 'freeze', rows, cols });
  },
};
/** No line is held back any more, and the full ones that waited pop at once. */
function thaw(run, events) {
  const f = run.fight;
  if (!f.frozen.rows.length && !f.frozen.cols.length) return;
  f.frozen = { rows: [], cols: [] };
  events.push({ t: 'thaw' });
  settle(run, events);
}
/** Lines that got full without a block pop too. One that waits for another still does. */
function settle(run, events) {
  const f = run.fight;
  for (let k = 0; k < 9 && f.phase === 'play'; k++) {
    const { rows, cols, areas } = fullLines(f.board, f.frozen);
    const n = howMany({ rows, cols, areas });
    if (!n) f.ripe = 0;
    if (!n || (f.ripe && n === 1)) return;
    pop(run, rows, cols, { areas }, events);
  }
}
/** The line that waits has waited long enough. */
function pour(run, events) { run.fight.ripe = 0; settle(run, events); }

// ---------------------------------------------------------------- the bar

/** All stones are gone, and so is everyone who is on the board himself. */
const crumble = (f) => { const gone = map.cells.filter((i) => isStone(f.board[i]) || walks(f.board[i])); for (const i of gone) f.board[i] = null; f.guest = f.runner = f.vault = null; return gone; };
/** The glass is clear again. */
function unfog(run, events) { if (run.fight.fog) { run.fight.fog = null; events.push({ t: 'unfog' }); } }
/** The Swap button is back. */
function unbin(run, events) { if (run.fight.binned) { run.fight.binned = false; events.push({ t: 'unbin' }); } }
/** The attacks start over: `every` trays until the next marks, less one, so the first come a little sooner. */
const reset = (run) => { const f = run.fight; callOff(f); f.wait = phaseOf(run).every - 1; };
/** A phase begins: on which board, in how many dimensions, and which lines can't pop in it. */
function begin(run, events) {
  const f = run.fight;
  if (mapOf(run).proto) {
    // In his own game he takes the board along whose moves he borrows. A new board is empty.
    const on = LENT[foeOf(run).phases[f.bar].who]?.id || run.map;
    if (on !== (f.on || run.map)) {
      f.on = on;
      look(run);
      f.board = map.on.map(() => null);
      f.frozen = { rows: [], cols: [] };
      events.push({ t: 'remap', on, who: actorOf(run) });
    }
  }
  const { deep } = phaseOf(run).trick;
  if (!!deep !== !!f.deep) { f.deep = !!deep; events.push({ t: 'deep', on: !!deep }); }
  unstick(run, events);
  unstud(run, events);
  unframe(run, events);
  if (f.water) flood(run, events, 0);
  if (f.tax) untax(run, events);
  if (f.loot) events.push({ t: 'loot', c: null });
  setUp(run);
  if (f.lamp) events.push({ t: 'lamp', on: f.lamp.on, first: true });
  if (f.duo) events.push({ t: 'duo', duo: f.duo.left.slice() });
  if (f.gold) events.push({ t: 'gild', gold: { rows: f.gold.rows.slice(), cols: f.gold.cols.slice() }, first: true });
  if (f.party) return; // the lines still wait for the last block of this tray
  const was = f.frozen;
  f.frozen = lightsOf(run);
  if (was.rows.length + was.cols.length + f.frozen.rows.length + f.frozen.cols.length) events.push({ t: 'freeze', ...f.frozen });
}

/** What only some of them have: a mirror, a light, two bars in one, or a tray of his own. */
function setUp(run) {
  const f = run.fight;
  const { twice, lamp, duo, turn, gold, belts: many, drop, huge, slip, stomp: pace } = phaseOf(run).trick;
  f.twice = !!twice;
  f.glue = f.runner = f.loot = f.vault = f.tread = f.tax = null; // these come with a block, with a tray, or with an attack
  f.water = 0;
  f.stomp = pace ? Math.max(2, pace) : 0;
  f.slip = slip ? f.slip || 'right' : null;
  f.guest = f.paw = f.spin = null;
  f.lamp = lamp ? { on: 'red', n: 0 } : null;
  f.duo = duo ? { left: [Math.ceil(f.left / 2), Math.floor(f.left / 2)], out: -1, no: 0, up: false } : null;
  if (!turn) f.his = null; else f.his ||= upTo(3).map(() => pick(run, HAND));
  f.gold = gold ? gild(run, { rows: [], cols: [] }, gold) : null;
  f.belts = many ? lay(run, many[Math.min(many.length, placeOf(run).stage) - 1]) : null;
  f.drop = !!drop;
  f.hand = huge || 0;
}

// ---------------------------------------------------------------- bosses with a rule of their own

/** Big Shot's safe is open, whatever did that, and the coins are the player's. Is it? */
function crack(run, events) {
  const f = run.fight;
  if (!f.vault || f.board.some(isSafe)) return false;
  const { cells, n } = f.vault;
  f.vault = null;
  run.stats.blocked++;
  events.push({ t: 'safe', cells, n });
  earn(run, n, events, cells, 'safe');
  return true;
}
/** The Frame lets go of the whole board. A line that is full on the small one and waits pops first. */
function unframe(run, events) {
  const f = run.fight;
  if (!framed(f.on)) return;
  if (f.ripe && f.phase === 'play') pour(run, events);
  if (!f.on) return; // that has broken a bar, and then it is open already
  f.on = null;
  look(run);
  events.push({ t: 'frame', on: null, sides: '', gone: [] });
}
/** So many rows are under water now, from the bottom up. No line pops that goes through it, and so no column at all. */
function flood(run, events, n) {
  const f = run.fight;
  f.water = Math.max(0, n);
  f.frozen = f.water ? { rows: upTo(map.h).slice(-f.water), cols: upTo(map.w), wet: map.h - f.water } : { rows: [], cols: [] };
  events.push({ t: 'water', n: f.water });
}
/** It rises by a row with a new tray. A full line that waits pops before it gets wet. */
function rise(run, events, most) {
  const f = run.fight;
  const top = Math.min(most, map.h - DRY);
  if (f.water >= top) return;
  if (f.ripe && ripeOf(f).rows.includes(map.h - f.water - 1)) pour(run, events);
  if (f.phase === 'play') flood(run, events, Math.min(top, f.water + 1));
}
/** Where The Giant steps after a block that lies here: 3 by 3 squares around its middle, as far as there is board. */
export function treadOf(shape, r, c) {
  const { h, w } = SHAPES[shape];
  const [top, left] = [[r, h, map.h], [c, w, map.w]].map(([from, long, all]) => Math.max(0, Math.min(all - 3, from + Math.floor((long - 3) / 2))));
  return map.cells.filter((i) => rowOf(i) >= top && rowOf(i) < top + 3 && colOf(i) >= left && colOf(i) < left + 3);
}
/** He steps where the last block of the tray went. What is there turns to stone, but stones break under him, and with enough of them he hurts his foot. */
function stomp(run, events) {
  const f = run.fight;
  const { tread: cells, bar } = f;
  f.tread = null;
  if (!cells) return;
  const held = heldOf(f); // a line that waits is as good as popped
  const broke = whole(f.board, cells.filter((i) => isStone(f.board[i])));
  const late = cells.filter((i) => isSquare(f.board[i]) && !held.includes(i));
  for (const i of broke) f.board[i] = null;
  for (const i of late) f.board[i] = stoneOf(run);
  run.stats.stones += late.length;
  events.push({ t: 'stomp', cells, stones: late, broke });
  homing(run, events);
  hit(run, HEEL * broke.length, events, 'stomp');
  if (broke.length < LIMP || f.phase !== 'play' || f.bar !== bar) return;
  run.stats.blocked++;
  knock(run, events);
}
/** One of Taxman's corners: a quarter of the board, from the top left one on. */
export const cornerOf = (q) => map.cells.filter((i) => (rowOf(i) >= map.h / 2) === q > 1 && (colOf(i) >= map.w / 2) === !!(q % 2));
/** Can this block of the tray go there, at least with one square? */
function reaches(run, slot, corner) {
  const f = run.fight;
  const p = f.tray[slot];
  if (!open(p)) return false;
  const can = lies(run, p, slot);
  return corner.some((i) => SHAPES[p.s].cells.some(([y, x]) => fits(f.board, p.s, rowOf(i) - y, colOf(i) - x, can)));
}
/** He wants one of these blocks in a corner, and it is another corner every time. */
function demand(run) {
  const f = run.fight;
  const q = pick(run, upTo(4).filter((k) => k !== f.tax?.q && cornerOf(k).length));
  f.tax = { q, slot: -1, open: true };
  owe(run, []);
}
/** The block that is due has a badge. When it is gone, or can't get there any more, it is another one's turn, and if none of them can, he gets nothing. */
function owe(run, events) {
  const f = run.fight;
  if (!f.tax?.open) return;
  const corner = cornerOf(f.tax.q);
  const now = f.tray.findIndex((p) => p?.due);
  if (now >= 0 && reaches(run, now, corner)) return;
  const all = f.tray.flatMap((p, k) => (p && reaches(run, k, corner) ? [k] : []));
  for (const p of f.tray) if (p) delete p.due;
  f.tax.slot = all.includes(f.tax.slot) ? f.tax.slot : all.length ? pick(run, all) : -1;
  if (all.length) f.tray[f.tax.slot].due = true; else f.tax.open = false;
  events.push({ t: 'tax', q: f.tax.q, slot: f.tax.slot });
}
/** It was placed. Anywhere but in his corner that costs a coin of the prize. */
function taxed(run, events, slot, ok) {
  const f = run.fight;
  f.tax.open = false;
  if (ok) run.stats.blocked++; else f.prize = Math.max(0, f.prize - 1);
  events.push({ t: 'taxed', slot, ok, q: f.tax.q, prize: f.prize });
}
/** Nothing is due any more. */
function untax(run, events) {
  const f = run.fight;
  f.tax = null;
  for (const p of f.tray) if (p) delete p.due;
  events.push({ t: 'tax', q: -1, slot: -1 });
}
/** With Party Pooper no line pops before the last block of the tray is down. And then nothing holds them back. */
function hush(run, events, on) {
  const f = run.fight;
  f.party = on;
  f.frozen = on ? { rows: upTo(map.h), cols: upTo(map.w), all: true } : { rows: [], cols: [] };
  events.push({ t: 'party', on });
}
/** One block is left, and the one before it didn't pop: Snatcher puts it on the board himself, where it is in the way. It never finishes a line. */
function grabs(run, events, popped = false) {
  const f = run.fight;
  if (popped || !phaseOf(run).trick.takes || f.knock || f.easy || f.need !== 1 || waited(f)) return;
  const [b, stone] = [solid(f.board, Boolean), rowsOf(f.board, isStone)];
  const before = comfort(b, stone).all;
  const moves = f.tray.flatMap((p, slot) => (open(p) ? placesFor(SHAPES[p.s].cells, (i) => free(f, i)) : []).flatMap((cells) => {
    const after = plus(b, cells);
    return fills(f, after.map((row, r) => row & ~stone[r])) ? [] : [{ slot, cells, harm: before - comfort(after, stone).all }];
  }));
  if (!moves.length) return; // there is no such place, so the player has it after all
  const { slot, cells } = nasty(run, moves);
  const { s, c } = f.tray[slot];
  f.tray[slot] = null;
  f.need = 0;
  for (const i of cells) f.board[i] = { c, n: f.no };
  events.push({ t: 'takes', slot, s, c, cells });
}

// ---------------------------------------------------------------- levels with a rule of their own

/** Golden lines, until there are `many`: as many rows as columns, and never two side by side. If there are any, lines that are half full, so there is something to finish. */
function gild(run, gold, many) {
  const f = run.fight;
  for (let left = many - gold.rows.length - gold.cols.length; left > 0; left--) {
    const more = gold.rows.length - gold.cols.length;
    const way = more < 0 || (!more && roll(run) < 0.5) ? 'rows' : 'cols';
    const all = map[way].flatMap((line, n) => (gold[way].some((k) => Math.abs(k - n) < 2) ? [] : [{ n, far: Math.abs(line.filter((i) => isSquare(f.board[i])).length / line.length - 0.6) + (line.some((i) => isStone(f.board[i])) ? 1 : 0) }]));
    const good = all.filter(({ far }) => far <= 0.2);
    gold[way].push(pick(run, good.length ? good : all.sort((a, b) => a.far - b.far).slice(0, 3)).n);
  }
  return gold;
}
/** Rows that move along: never two side by side, and each the other way than the one before. */
function lay(run, many) {
  const out = [];
  for (const n of shuffled(run, upTo(map.h))) if (out.length < many && map.rows[n].length > 3 && !out.some((k) => Math.abs(k - n) < 2)) out.push(n);
  let d = roll(run) < 0.5 ? 1 : -1;
  return out.sort((a, b) => a - b).map((n) => { d = -d; return { n, d }; });
}
/** A block is placed: all that is on a belt moves along by one square, and what leaves it on one side comes back on the other. A belt stands still while a full line waits on it. */
function convey(run, events) {
  const f = run.fight;
  if (!f.belts) return;
  const held = heldOf(f);
  const went = f.belts.filter(({ n }) => !map.rows[n].some((i) => held.includes(i)));
  if (!went.length) return;
  for (const { n, d } of went) {
    const lane = map.rows[n];
    const was = lane.map((i) => f.board[i]);
    lane.forEach((_, k) => { f.board[lane[(k + d + lane.length) % lane.length]] = was[k]; });
  }
  events.push({ t: 'convey', belts: went.map((x) => ({ ...x })) });
  settle(run, events);
}

// ---------------------------------------------------------------- what falls

/** In a drop zone all that is above a row that has popped comes down by one, with the holes in it. As `[from, to]`. */
function sinking(board, rows) {
  return shafts().flatMap((col) => {
    const stays = col.filter((i) => !rows.includes(rowOf(i)) || board[i]);
    return stays.map((i, k) => [i, col[col.length - stays.length + k]]).filter(([i, to]) => i !== to && board[i]);
  });
}
/** With an Avalanche all that is above the lowest row that has popped falls as far as it can. Not whoever is on the board himself, and nothing that hangs together. */
function caving(board, rows) {
  const low = Math.max(...rows);
  return shafts().flatMap((col) => {
    const falls = [];
    let floor = col.length;
    for (let k = col.length - 1; k >= 0; k--) {
      const cell = board[col[k]];
      if (!cell) continue;
      if (rowOf(col[k]) < low && (!cell.k || (isStone(cell) && !cell.w)) && floor - 1 > k) falls.push([col[k], col[--floor]]); else floor = k;
    }
    return falls;
  });
}
/** Moves all this at once, on the board itself. */
function shift(board, falls) {
  const was = falls.map(([i]) => board[i]);
  for (const [i] of falls) board[i] = null;
  falls.forEach(([, to], k) => { board[to] = was[k]; });
}
/** What falls after these rows, one thing after the other. The board has to move along in between. */
function* slips(run, board, rows) {
  if (run.fight.drop) yield { falls: sinking(board, rows) };
  if (has(run, 'avalanche')) yield { falls: caving(board, rows), caves: true };
}
/** These rows have popped, and what was above them comes down. An Avalanche does this only a few times in one move. */
function cave(run, rows, events) {
  const f = run.fight;
  for (const { falls, caves } of slips(run, f.board, rows)) {
    if (!falls.length || (caves && slid >= N.falls)) continue;
    if (caves) { slid++; helped(run, events, 'avalanche'); }
    shift(f.board, falls);
    goAlong(f, falls);
    events.push({ t: 'gravity', falls, marks: (f.marks || []).map((m) => ({ ...m })), own: true });
    if (caves) award(run, events, 'avalanche', N.slip * falls.length);
  }
}
/** Warnings go along with the squares they are on, and never two end up on one square. */
function goAlong(f, falls) {
  if (!f.marks) return;
  const to = new Map(falls);
  for (const m of f.marks) if (to.has(m.i)) m.i = to.get(m.i);
  f.marks = f.marks.filter((m, k) => m.off || !f.marks.some((o, j) => j > k && o.i === m.i && o.g !== m.g && !o.off));
}
/** In a drop zone stones fall too, so their warnings sink with what they would land on. */
function sag(run, events) {
  const f = run.fight;
  if (!f.drop || !f.marks) return;
  let went = false;
  for (const m of f.marks.slice().sort((a, b) => b.i - a.i)) { // the lowest one first
    if (PARTS[m.way] !== 'cover' || !free(f, m.i)) continue;
    for (let to = m.i + 8; map.on[to] && free(f, to) && !f.marks.some((o) => o.i === to); to += 8) { m.i = to; went = true; }
  }
  if (went) events.push({ t: 'sag', marks: f.marks.map((m) => ({ ...m })) });
}
/** A fight that was saved before 3.3 goes on by the rules of today, and a slam from before 3.4 shakes lines like any other. */
export function mend(run) {
  const f = run.fight;
  if (!f) return run;
  look(run);
  // Slime, bills and gold bars haven't been thrown since 3.7. What lies there is a plain stone now, and a bar pays its coin right away.
  f.board.forEach((cell, i) => {
    if (!['slime', 'bill', 'gold'].includes(cell?.s)) return;
    if (cell.pay) run.coins++;
    f.board[i] = stoneOf(run);
  });
  if (f.phase !== 'play') return run;
  for (const m of f.moves || []) if (m.k === 'slam' && !m.ns) Object.assign(m, PLAN.slam(run, f.moves, {}));
  const { attack, trick } = phaseOf(run);
  const old = f.fuse == null;
  const more = f.water == null; // and since 3.7 the bosses before the champions have a rule of their own
  if (more) Object.assign(f, { glue: null, slip: null, runner: null, loot: null, vault: null, water: 0, stomp: 0, tread: null, tax: null, party: false, easy: false });
  if (!old && !(more && (RULES.some((k) => trick[k]) || attack.some(({ way }) => way === 'vault' || way === 'frame')))) return run;
  f.fuse = 1;
  f.knock ||= 0;
  f.left = Math.min(f.left, phaseOf(run).size); // some bars are shorter now
  setUp(run);
  if (!trick.rule) f.frozen = { rows: [], cols: [] };
  // What he doesn't do any more doesn't come. His next attack is announced with the next tray.
  const coming = [...(f.marks || []).map((m) => m.way), ...(f.moves || []).map((m) => m.k)];
  if (coming.some((way) => !attack.some((part) => part.way === way))) { callOff(f); f.wait = 1; }
  return run;
}
/** The rules of the bosses before the champions, as their tricks are called. */
const RULES = ['stick', 'slip', 'runs', 'loot', 'rock', 'water', 'stomp', 'tax', 'party', 'takes'];

let slid = 0; // how many times all has come down in this move
let broken = false; // this move has broken a bar: whatever else it pays, the next one doesn't break too
/** Points for the bar. What is left over goes to the next bar, but never enough to break that one too. `red`: which part of it hurts Spark, where he is one of two. */
function hit(run, gain, events, from, by = [], red = 0.5) {
  const f = run.fight;
  if (f.phase !== 'play' || gain <= 0) return;
  const { boss, again, round2, quits, phases } = foeOf(run);
  const last = phases.length - 1;
  const was = { bar: f.bar, left: f.left };
  run.stats.points += gain;
  if (from !== 'pop') for (const b of by) run.crowns[b.k].made += b.add;
  const least = phaseOf(run).size / 10;
  const rest = gain - f.left;
  f.left = broken && f.left - gain < least ? Math.min(f.left, least) : Math.max(0, f.left - gain);
  const { duo } = f;
  if (duo) split(f, was.left - f.left, red);
  events.push({ t: 'hit', gain, from, by, was, bar: f.bar, left: f.left, ...(duo ? { duo: duo.left.slice() } : {}) });
  // One of the two is down. Both of them, one after the other or at once, before anybody helps: that is a double knock-out.
  if (duo && f.left > 0 && duo.out < 0 && duo.left.includes(0)) { Object.assign(duo, { out: duo.left.indexOf(0), no: f.no }); events.push({ t: 'down', k: duo.out }); }
  const both = !!duo && f.left <= 0 && (duo.out < 0 || f.no - duo.no < ALONE);
  if (quits && !run.tame && f.shaken && f.bar === last && f.left <= phaseOf(run).size * quits) {
    // So close: he has had enough of it, and pulls the plug.
    f.left = Math.max(50, f.left);
    f.phase = 'quit';
    callOff(f);
    events.push({ t: 'quit', left: f.left });
    return;
  }
  if (f.left > 0) return;
  broken = true;
  if (both) { run.stats.blocked++; events.push({ t: 'doubleko' }); }
  unfog(run, events);
  unbin(run, events);
  if (again && round2 && !f.shaken && f.bar === last) {
    // It looks like a win, but he wants another round: the last two bars are full again. Once.
    f.shaken = true;
    f.bar--;
    f.left = phaseOf(run).size;
    const gone = crumble(f);
    reset(run);
    f.round = 0;
    events.push({ t: 'round2', bar: f.bar, left: f.left, stones: gone });
    unlock(run, events, shut(f), 'bar');
    begin(run, events);
    return;
  }
  if (again && !f.shaken && f.bar === last) {
    // Too fast for his liking: he shakes the last bar until it is half full again. Once.
    f.shaken = true;
    f.left = Math.round((phaseOf(run).size * again) / 50) * 50;
    const gone = crumble(f);
    reset(run);
    events.push({ t: 'shake', left: f.left, stones: gone });
    unlock(run, events, shut(f), 'bar');
    return;
  }
  f.bar++;
  if (has(run, 'lootbag')) { helped(run, events, 'lootbag'); earn(run, N.loot, events, [], 'lootbag'); }
  if (f.bar > last) {
    f.phase = 'won';
    callOff(f);
    unframe(run, events);
    if (f.water) flood(run, events, 0);
    homing(run, events, true);
    const healed = !!boss && run.hearts < heartsOf(run);
    if (healed) run.hearts++;
    events.push({ t: 'won', stones: crumble(f), healed, hearts: run.hearts });
    return;
  }
  // A broken bar: every stone crumbles, the blocks of the tray open, and the next phase begins with a rest.
  const { size } = phaseOf(run);
  f.left = Math.max(size / 10, size - rest);
  const gone = crumble(f);
  reset(run);
  f.round = f.knock = 0;
  events.push({ t: 'bar', bar: f.bar, left: f.left, stones: gone });
  unlock(run, events, shut(f), 'bar');
  begin(run, events);
  if (both) knock(run, events);
  // Whoever gets past a champion in his game has a heart back, as after any boss.
  if (phases[f.bar - 1].who && run.hearts < heartsOf(run)) { run.hearts++; events.push({ t: 'heal', hearts: run.hearts }); }
}
/** A part of the bar runs out again. */
function leak(run, share, events, cells = [], from = 'drip') {
  const f = run.fight;
  if (f.phase !== 'play' || share <= 0) return;
  const { size } = phaseOf(run);
  const { duo } = f;
  const was = f.left;
  if (duo) {
    // Half of it for each of the two, but nothing for somebody who is down.
    const add = Math.round((size * share) / 2);
    duo.left = duo.left.map((x, k) => (k === duo.out ? 0 : Math.max(x, Math.min(Math.ceil(size / 2), x + add))));
    f.left = duo.left[0] + duo.left[1];
  } else f.left = Math.min(size, f.left + Math.round(size * share));
  events.push({ t: 'leak', cells, from, was, bar: f.bar, left: f.left, ...(duo ? { duo: duo.left.slice() } : {}) });
}

// ---------------------------------------------------------------- moves

/** A crown that grows for good takes `times` steps. */
function grow(run, events, id, times = 1) {
  const k = run.crowns.findIndex((me) => me.id === id && here(me));
  if (k < 0 || !times) return;
  const [me, [step, top]] = [run.crowns[k], CROWNS[id].grows];
  if (me.up >= top) return;
  me.up = Math.min(top, me.up + step * times);
  events.push({ t: 'grow', k, id, up: me.up });
}
/** A crown that has done its work without paying: the screen shows it, and it counts how often. */
function helped(run, events, id, more = {}) {
  const k = run.crowns.findIndex((me) => me.id === id);
  run.crowns[k].n++;
  events.push({ t: 'help', k, id, ...more });
}
/** Too many blocks without a pop: the combo is over. Most of it stays with a Glue Pot. */
function cool(run, events) {
  const f = run.fight;
  const keep = has(run, 'gluepot') ? Math.max(0, f.combo - N.glue) : 0;
  events.push({ t: 'cold', combo: f.combo, ...(keep ? { keep } : {}) });
  f.combo = keep;
  f.lamps = keep ? lampsOf(run) : 0;
  if (keep) helped(run, events, 'gluepot', { lamps: f.lamps });
}
/** Coins won in a fight. `cells`: where they come from. */
function earn(run, coins, events, cells, from) {
  if (!coins) return;
  run.coins += coins;
  events.push({ t: 'coins', coins, cells, from, have: run.coins });
}

/** Lines pop. `crushed`: how many stones the block crushed when it landed, to be paid along with those the pop breaks. */
function pop(run, rows, cols, how, events, crushed = 0) {
  const f = run.fight;
  const { board } = f;
  if (f.ripe) { // what waited goes along with it
    const ripe = ripeOf(f);
    [rows, cols] = [[...new Set([...rows, ...ripe.rows])], [...new Set([...cols, ...ripe.cols])]];
    if (ripe.areas.length) how = { ...how, areas: ripe.areas };
    f.ripe = 0;
  }
  const b = burst(run, board, rows, cols, how);
  for (const me of run.crowns) me.made += b.gain - without(me.id, () => burst(run, board, rows, cols, how)).gain;
  // These make lines full that weren't, or let them fall into place: all of it is theirs.
  const helper = run.crowns.find((me) => here(me) && (me.id === 'wrecker' ? b.lines.some((i) => isStone(board[i])) : me.id === 'avalanche' && slid > 0));
  if (helper) helper.made += b.gain;
  // And with these something pops that wouldn't: what it pays, less what it would without them.
  const bare = {
    checkerboard: () => [rows, cols, { ...how, areas: b.areas.filter((own) => !isNine(own)) }], bracelet: () => [rows, cols, { ...how, areas: b.areas.filter(isNine) }], bowling: () => [rows, cols, { ...how, lanes: [] }],
    disco: () => [...['row', 'col'].map((way) => (way === 'row' ? rows : cols).filter((n) => !b.disco.some((x) => x.way === way && x.n === n))), how],
  };
  for (const me of run.crowns) {
    if (!bare[me.id] || !(me.id === 'disco' ? b.disco : me.id === 'bowling' ? how.lanes || [] : b.areas).length) continue;
    const less = bare[me.id]();
    me.made += b.gain - (less[0].length + less[1].length + (less[2].areas || []).length + (less[2].lanes || []).length ? burst(run, board, ...less).gain : 0);
  }
  const { combo: from } = f;
  f.combo = b.x.combo;
  f.again = (f.again || 0) + 1;
  f.lamps = lampsOf(run);
  f.dry = 0;
  f.armed = f.double = f.midas = false;
  run.stats.stones += b.looted.length;
  const many = stones(board, b.broke);
  const men = b.men.map((i) => [i, board[i].k]);
  const safe = saved(f, b.gone);
  for (const i of b.gone) board[i] = null;
  for (const i of b.freed) { const { g, ...cell } = board[i]; board[i] = cell; }
  for (const i of b.cracked) board[i] = { ...board[i], hp: board[i].hp - 1 };
  for (const i of b.looted) board[i] = stoneOf(run);
  for (const i of b.splash) board[i] = { c: b.main, n: board[i].n, ...(board[i].g ? { g: 1 } : {}) };
  for (const me of run.crowns) if ((me.id === 'volcano' || me.id === 'scoops') && here(me)) me.n++;
  const dice = run.crowns.find((me) => me.id === 'loadeddice' && here(me));
  if (dice) dice.up = 1 + Math.floor(roll(run) * 6);
  const { stats } = run;
  const n = b.x.lines;
  Object.assign(stats, { lines: stats.lines + n, pops: stats.pops + 1, best: Math.max(stats.best, b.gain), combo: Math.max(stats.combo, f.combo), most: Math.max(stats.most, n) });
  events.push({
    t: 'pop', rows: b.rows, cols: b.cols, cells: b.lines, broke: b.broke, cracked: b.cracked, freed: b.freed, saved: safe, extra: b.extra, bombed: b.bombed, splash: b.splash, main: b.main,
    n, combo: f.combo, times: b.times, sum: b.sum, gain: b.gain, by: b.by, pattern: b.pattern, plus: b.plus, how, top: b.x.top, full: b.x.full / map.cells.length, blown: b.blown, boom: b.boom,
    ...(b.areas.length ? { areas: b.areas } : {}), ...(b.disco.length ? { disco: b.disco } : {}), ...(b.glass.length ? { glass: b.glass } : {}), ...(b.looted.length ? { looted: b.looted } : {}),
    ...(b.idle ? { idle: 'gold' } : {}), ...(b.grey ? { grey: b.grey, cut: b.cut } : {}), ...(b.stolen ? { stolen: b.stolen } : {}), ...(b.outer ? { outer: b.outer } : {}), ...(f.knock ? { knock: true } : f.lamp?.on === 'green' ? { green: true } : {}), foiled: [...foil(f, 'pop'), ...steady(f, b.rows, b.cols)],
  });
  unstick(run, events);
  if (f.water) flood(run, events, f.water - howMany(b));
  if (dice) events.push({ t: 'roll', k: run.crowns.indexOf(dice), up: dice.up });
  if (n >= 2 && has(run, 'skeletonkey')) { f.swaps += N.key; helped(run, events, 'skeletonkey', { swaps: f.swaps }); }
  homing(run, events);
  const opened = crack(run, events);
  earn(run, b.coins, events, b.lines, 'midas');
  if (n >= map.prize?.lines) earn(run, map.prize.coins, events, b.lines, 'prize');
  if (n >= 2) grow(run, events, 'trophy');
  grow(run, events, 'piledriver', crushed);
  unlock(run, events, shut(f, (p) => p.tied), 'pop');
  const { bar, lamp } = f;
  hit(run, b.gain, events, 'pop', b.by, redOf(b));
  const pay = stonePay(run, { crushed, broke: many });
  hit(run, pay.gain, events, 'stones', pay.by);
  strike(run, events, men, bar);
  if (opened && f.phase === 'play' && f.bar === bar) knock(run, events);
  if (f.board !== board) return b; // that was the last of this board
  if (lamp && f.phase === 'play' && f.bar === bar && !f.knock) {
    // On green, every line lights up one of his lamps. On red, cones come down.
    if (lamp.on === 'green') {
      const { need } = phaseOf(run).trick;
      lamp.n = Math.min(need, lamp.n + n);
      events.push({ t: 'lamps', n: lamp.n, need });
      if (lamp.n >= need) { run.stats.blocked++; knock(run, events); }
    } else if (!dealing) cones(run, events);
  }
  if (f.board.every((cell) => !cell)) run.stats.sweeps++;
  if (f.phase === 'play' && f.board.every((cell) => !cell)) { events.push({ t: 'sweep' }); hit(run, SWEEP, events, 'sweep'); }
  if (f.phase === 'play' && b.rows.length) cave(run, b.rows, events);
  if (f.phase === 'play' && f.gold && !b.idle) {
    // Where a golden line has popped, another one comes.
    f.gold = gild(run, { rows: f.gold.rows.filter((r) => !b.rows.includes(r)), cols: f.gold.cols.filter((c) => !b.cols.includes(c)) }, phaseOf(run).trick.gold);
    events.push({ t: 'gild', gold: { rows: f.gold.rows.slice(), cols: f.gold.cols.slice() } });
  }
  const every = setOf(run, 'streak', T.bonus);
  for (let k = every ? Math.floor(b.x.combo / every) - Math.floor(from / every) : 0; k > 0 && f.phase === 'play'; k--) {
    const piece = { ...toned(run, { s: 'dot', c: color(run) }), bonus: 1 };
    (f.kept ||= []).push(piece);
    events.push({ t: 'bonus', slot: KEPT + f.kept.length - 1, piece: { ...piece } });
  }
  return b;
}

/**
 * Somebody was in the line that popped: `[square, who]`. That beats Sprinkles and Mochi. The King may have been there
 * himself, or some of his guards, and when the last one is down, he is beaten too.
 */
function strike(run, events, men, bar) {
  const f = run.fight;
  if (!men.length) return;
  if (men.some(([, who]) => who === 'mouse')) { if (f.guest) faint(run, events, true); return; }
  if (men.some(([, who]) => who === 'speedy')) { if (f.phase === 'play' && f.bar === bar) caught(run, events, men[0][0], true); return; }
  if (men.some(([, who]) => who === 'loaf')) {
    run.stats.blocked++;
    if (f.phase !== 'play' || f.bar !== bar) return;
    events.push({ t: 'scoot', cells: men.map(([i]) => i) });
    knock(run, events);
    return;
  }
  const king = men.some(([, who]) => who === 'king');
  const guards = men.filter(([, who]) => who === 'guard').length;
  run.stats.blocked += guards + (king ? 1 : 0);
  if (f.phase !== 'play') return;
  const gain = STRIKE * guards + (king ? KING : 0);
  events.push({ t: 'strike', men, guards, king, gain });
  hit(run, gain, events, 'strike');
  if (f.phase === 'play' && f.bar === bar && !f.board.some(walks)) knock(run, events);
}

/** The next tray. Before it comes what was marked comes down, and the crowns that wait for a new tray do their work. */
function deal(run, events, small = false) { dealing = true; handOut(run, events, small); dealing = false; }
function handOut(run, events, small) {
  const f = run.fight;
  f.no++;
  f.squeezed = false;
  if (f.knock && !--f.knock) events.push({ t: 'wake' });
  if (f.fog && --f.fog.n <= 0) unfog(run, events);
  unbin(run, events);
  f.easy = small;
  if (small) f.tread = null;
  if (!small && f.no > 1) {
    if (f.tax?.open) taxed(run, events, f.tax.slot, false); // the block that was due is still here
    for (const p of f.tray) if (p) putBack(run, p); // a Crystal Ball's blocks that nobody used
    f.tray = [];
    if (f.party) hush(run, events, false); // the last one went into a pocket
    // What a new tray is worth with these crowns, whatever has popped.
    const pays = (id, add) => { if (has(run, id)) hit(run, add, events, 'tray', [{ k: run.crowns.findIndex((me) => me.id === id), id, add }]); };
    pays('lunchbox', N.lunch);
    pays('wateringcan', Math.round((phaseOf(run).size * N.can) / 100));
    if (f.phase === 'play') settle(run, events); // that can break a bar, and set free a full line that was held back
    if (f.phase === 'play' && f.stomp && !f.knock && --f.stomp <= 0) { f.stomp = phaseOf(run).trick.stomp; stomp(run, events); }
    f.tread = null;
    if (f.phase === 'play' && f.marks && --f.fuse <= 0) { cry(run, events); if (f.phase === 'play' && f.marks) land(run, events); }
    if (f.phase === 'play' && filled(f.board) >= halfOf(run)) {
      grow(run, events, 'cooker');
      const ripe = ripeOf(f);
      const line = has(run, 'safetynet') && fullest(f.board, ripe.rows, ripe.cols, f.frozen);
      if (line) {
        const me = run.crowns.find((x) => x.id === 'safetynet');
        const { made } = me;
        helped(run, events, 'safetynet', { line });
        me.made = made + pop(run, line.way === 'row' ? [line.n] : [], line.way === 'col' ? [line.n] : [], { net: true }, events).gain; // all of it: without the net nothing would pop
        settle(run, events);
      }
    }
    if (f.phase === 'play' && has(run, 'whiteglove') && f.no % N.hand === 0) helping(run, events);
    if (f.phase === 'play' && has(run, 'slimejar') && f.no % N.slime === 0) {
      const i = ooze(run);
      if (i >= 0) {
        f.board[i] = { c: LEAF, n: f.no };
        helped(run, events, 'slimejar', { i, c: LEAF });
        settle(run, events);
      }
    }
    if (f.phase === 'play') plays(run, events);
    if (f.phase === 'play') helpUp(run, events);
    if (f.phase === 'play') litter(run, events);
    if (f.phase !== 'play') return;
    if (phaseOf(run).trick.swap && !f.knock) swapTones(run, events);
  }
  if (stepOf(run)) { follow(run, events); return; }
  if (f.lamp && !f.knock && (small || phaseOf(run).trick.lamp === 1)) turnLight(run, events, small);
  const { slip, loot, runs, water, party, tax } = phaseOf(run).trick;
  if (slip) flow(run, events, slip);
  if (water && !small && f.no > 1) { rise(run, events, water); if (f.phase !== 'play') return; }
  if (party && !small) hush(run, events, true);
  if (loot && !f.knock && (!f.loot || --f.loot.n <= 0)) covet(run, events);
  if (runs && !f.runner && !f.knock && !small) jumpIn(run, events);
  const size = trayOf(run);
  f.tone = has(run, 'easel') ? hueOf(run) ?? color(run) : null;
  const { back } = f;
  f.back = null;
  const tray = small ? smallTray(run, size) : back || fairTray(run, size);
  const lucky = !small && !back && has(run, 'claw') && f.no % N.claw === 0 ? claw(run, tray) : -1;
  f.tray = tray.map((p) => (back ? { ...p } : toned(run, p)));
  if (!back) brush(run, f.tray);
  f.need = back && !small ? back.length : size.place;
  f.spun = f.again = 0;
  f.shot = f.rolled = f.picked = false;
  f.calm = (f.calm || 0) + 1;
  if (!small) meddle(run);
  if (!tax || small) f.tax = null; else demand(run);
  events.push({ t: 'deal', tray: f.tray.map((p) => ({ ...p })), need: f.need, small, no: f.no, ...(back && !small ? { back: true } : {}) });
  if (f.tax) events.push({ t: 'tax', q: f.tax.q, slot: f.tax.slot, first: true });
  if (lucky >= 0) helped(run, events, 'claw', { slot: lucky });
  if (small || f.marks) return;
  if (--f.wait <= 0) { f.wait = phaseOf(run).every; mark(run, events); }
}

/** Does no block at hand fit any more? */
export const stuck = (run) => !handOf(run.fight).some((k) => slotGoes(run, k));
/** Is the board so full that the trick of Brink works? */
export const brim = (run) => { const part = setOf(run, 'brink', T.brim); return !!part && filled(run.fight.board) >= Math.ceil(mapOf(run).cells.length / part); };
/** How many blocks still go into the player's pockets, and can that bring a new tray when nothing fits? */
export const pocketRoom = (run) => Math.max(0, setOf(run, 'juggle', T.pockets) - (run.fight?.kept || []).filter((p) => p.pocket).length);
export const pocketHelps = (run) => { const { need, tray } = run.fight; return need > 0 && pocketRoom(run) >= need && tray.filter(open).length >= need; };
/** On the brink a block that fits nowhere shrinks until it does: the biggest one of the tray, once in every tray. */
function squeeze(run, events) {
  const f = run.fight;
  if (gradeOf(run, 'brink') < 2 || f.squeezed || !brim(run)) return false;
  const [slot] = f.tray.flatMap((p, k) => (p ? [k] : [])).sort((a, b) => SHAPES[f.tray[b].s].size - SHAPES[f.tray[a].s].size);
  if (slot == null) return false;
  const [to] = shuffled(run, SMALL).filter((s) => SHAPES[s].size < SHAPES[f.tray[slot].s].size && canGo(run, s, false)).map((s) => ({ s, n: pops(run, s) })).sort((a, b) => b.n - a.n || SHAPES[b.s].size - SHAPES[a.s].size);
  if (!to) return false;
  f.squeezed = true;
  const was = f.tray[slot].s;
  f.tray[slot] = { ...plain(f.tray[slot]), s: to.s };
  events.push({ t: 'squeeze', slot, was, piece: { ...f.tray[slot] } });
  return true;
}
/** Is there something in the player's hands that can make room? */
export const helpers = (run) => run.boosters.flatMap((id, k) => (RESCUE.has(id) && canUse(run, id) ? [k] : []));

/** Nothing fits: a swap or a booster can help. Without them a heart is gone. */
function check(run, events) {
  const f = run.fight;
  if (f.phase !== 'play') return;
  if (f.glue && !handOf(f).some((k) => open(blockAt(f, k)) && slotGoes(run, k))) unstick(run, events, true);
  loosen(run, events);
  owe(run, events);
  if (!stuck(run)) return;
  if (f.ripe) { pour(run, events); check(run, events); return; } // the line that waits makes room
  if (f.party && howMany(fullLines(f.board))) { hush(run, events, false); settle(run, events); check(run, events); return; } // and so do all of those
  if (squeeze(run, events)) return;
  const trades = f.swaps > 0 || magic(run);
  if (trades) unbin(run, events); // nobody loses a heart over a button he threw away
  const swaps = trades && map.cells.some((i) => free(f, i)); // on a board with no free square at all it can't
  const pocket = pocketHelps(run);
  const pick = pluckHelps(run);
  if (swaps || pocket || pick || helpers(run).length) { events.push({ t: 'tight', swaps, pocket, pick, boosters: helpers(run).length > 0 }); return; }
  lose(run, events);
}
/** A heart is gone, the stones crumble, lines that were held back pop, and three small blocks come. */
function lose(run, events) {
  const f = run.fight;
  unframe(run, events);
  if (has(run, 'parachute') && !f.saved) {
    f.saved = true;
    helped(run, events, 'parachute', { stones: crumble(f) });
  } else {
    run.hearts--;
    run.stats.lost++;
    if (run.hearts <= 0 && f.bar < (foeOf(run).mercy || 0) && !f.mercy) {
      // Too soon for his liking: it only looks like the end. Once.
      f.mercy = true;
      run.hearts = heartsOf(run);
      events.push({ t: 'heart', hearts: 0, stones: [] }, { t: 'fakeover', hearts: run.hearts, stones: crumble(f) });
    } else if (run.hearts <= 0) {
      f.phase = 'lost';
      for (const me of run.crowns) delete me.away;
      events.push({ t: 'heart', hearts: 0, stones: [] }, { t: 'lost' });
      return;
    } else events.push({ t: 'heart', hearts: run.hearts, stones: crumble(f) });
  }
  callOff(f);
  unfog(run, events);
  unstick(run, events);
  if (f.water || f.party) { if (f.water) flood(run, events, 0); else hush(run, events, false); settle(run, events); } // and these stay away for the small blocks
  const { frozen, bar } = f;
  thaw(run, events);
  if (f.phase !== 'play') return;
  if (f.bar === bar && frozen.rows.length + frozen.cols.length) { f.frozen = frozen; events.push({ t: 'freeze', ...frozen }); }
  reset(run);
  deal(run, events, true);
}
/** The player would rather lose a heart than use what is left. */
export function giveUp(run) {
  look(run);
  if (run.fight?.phase !== 'play' || run.fight.spin || !stuck(run)) return null;
  broken = false;
  const events = [];
  lose(run, events);
  return events;
}

/** He wants a block of the tray, and another one was placed first: he throws it on the board. */
function snatch(run, events, slot) {
  const f = run.fight;
  const marks = f.marks.filter((m) => m.way === 'snatch');
  f.marks = f.marks.filter((m) => m.way !== 'snatch');
  if (!f.marks.length && !f.moves.length) f.marks = f.moves = null;
  const cells = marks.map((m) => m.i).filter((i) => free(f, i));
  for (const i of cells) f.board[i] = stoneOf(run);
  f.tray[slot] = null;
  f.need = Math.min(f.need - 1, f.tray.filter(Boolean).length);
  f.robbed = true;
  run.stats.stones += cells.length;
  events.push({ t: 'snatch', slot, cells, marks: marks.map((m) => m.i) });
}
/** Does somebody want one of the tray's blocks? */
const hunted = (f) => !!f.marks && (f.marks.some((m) => m.way === 'snatch') || !!f.moves?.some((m) => m.k === 'trade'));
/** He didn't like that one: another block was placed before it, so he brings one that is harder to place. It still fits, with the rest. */
function change(run, events, slot) {
  const f = run.fight;
  const old = f.tray[slot];
  f.moves = f.moves.filter((m) => m.k !== 'trade');
  if (!f.marks.length && !f.moves.length) f.marks = f.moves = null;
  delete old.want;
  const rest = f.tray.filter((p, k) => p && k !== slot);
  const ways = (s) => { let n = 0; for (let r = 0; r < map.h; r++) for (let c = 0; c < map.w; c++) if (fits(f.board, s, r, c, lies(run, { s }))) n++; return n; };
  const all = [...new Set(bagOf(map).map(({ s }) => s))].filter((s) => s !== old.s).map((s) => ({ s, n: ways(s) })).filter(({ n }) => n > 0).sort((a, b) => a.n - b.n);
  const worst = all.filter(({ n }) => n <= all[Math.min(3, all.length - 1)].n && n < ways(old.s));
  const it = shuffled(run, worst).find(({ s }) => fair(run, [...rest, { s }]));
  if (!it) return; // yours is bad enough
  putBack(run, old);
  const k = f.deck.findIndex((p) => p.s === it.s);
  const piece = k < 0 ? { s: it.s, c: color(run) } : { ...f.deck.splice(k, 1)[0] };
  f.tray[slot] = { ...toned(run, piece), ...(old.held ? { held: true } : {}), ...(old.hid ? { hid: true } : {}), ...(old.tied ? { tied: true } : {}) };
  f.robbed = true;
  events.push({ t: 'change', slot, piece: { ...f.tray[slot] } });
}
/** The block he wanted is placed, or traded: he has nothing to throw. */
function outwit(run, events, slot, pays = true) {
  const f = run.fight;
  f.marks = f.marks.filter((m) => m.way !== 'snatch');
  f.moves = (f.moves || []).filter((m) => m.k !== 'trade');
  if (!f.marks.length && !f.moves.length) f.marks = f.moves = null;
  run.stats.blocked++;
  events.push({ t: 'outwit', slot });
  if (!pays) return;
  hit(run, BLOCKED / 2, events, 'blocked');
  const pay = stonePay(run, { blocked: 1 });
  hit(run, pay.gain, events, 'stones', pay.by);
}

/** Puts a block of the tray on the board. Null if it doesn't go there. */
export function place(run, slot, r, c) {
  look(run);
  const f = run.fight;
  const piece = f?.phase === 'play' && blockAt(f, slot);
  const can = piece && lies(run, piece, slot);
  if (!open(piece || null) || f.spin || !fits(f.board, piece.s, r, c, can)) return null;
  const { big } = can;
  const step = stepOf(run);
  if (step && (r !== step.at[0] || c !== step.at[1])) return null;
  broken = false;
  slid = 0;
  const shot = can.any && !fits(f.board, piece.s, r, c, { ...can, any: false });
  f.asks = false;
  const events = [];
  const was = waited(f);
  const ready = f.party ? fullLines(f.board) : FREE;
  const wanted = f.marks ? f.tray.findIndex((p) => p?.want) : -1;
  const cells = SHAPES[piece.s].cells.map(([y, x]) => at(r + y, c + x));
  const twin = twinOf(run, cells, big);
  const own = twin.length ? [...cells, ...twin] : cells;
  const crushed = underneath(run, f.board, own, big);
  const under = shot ? squashed(f.board, own) : [];
  const melts = shot ? [] : melted(f.board, own, can);
  const met = saved(f, under);
  const many = stones(f.board, crushed);
  const last = isLast(f, slot);
  const { pops: had } = run.stats;
  const rew = f.moves?.find((m) => m.k === 'rew'); // while his tape runs, each block is noted
  for (const i of crushed) f.board[i] = null;
  const mine = putDown(run, f.board, piece, cells, own, rew ? { b: run.stats.blocks } : {});
  if (piece.rock != null) run.stats.stones++;
  if (slot >= KEPT) f.kept.splice(slot - KEPT, 1); else { f.tray[slot] = null; f.need--; }
  rew?.tape.push({ s: piece.s, c: piece.c, ...(piece.was == null ? {} : { was: piece.was }), b: run.stats.blocks });
  run.stats.blocks++;
  run.stats.crushed += many;
  if (shot) f.shot = true;
  events.push({ t: 'place', slot, r, c, cells, twin, color: piece.c, crushed, ...(piece.rock == null ? {} : { rock: cells[piece.rock] }), ...(shot ? { shot, under, saved: met } : {}), covered: (f.marks || []).filter((m) => PARTS[m.way] === 'cover' && own.includes(m.i)).map((m) => m.i) });
  const { board } = f;
  if (shot) helped(run, events, 'slingshot', { cells: [...under, ...crushed] });
  if (melts.length) helped(run, events, 'jellymold', { cells: melts, color: piece.c });
  if (wanted === slot) outwit(run, events, slot);
  if (piece.due && f.tax?.open) taxed(run, events, slot, own.some((i) => cornerOf(f.tax.q).includes(i)));
  if (f.stomp) f.tread = treadOf(piece.s, r, c);
  if (f.party && f.need <= 0) hush(run, events, false);

  if (f.board !== board) { // that broke a bar, and now he plays on another board
    if (f.phase === 'play' && f.need <= 0) deal(run, events);
    check(run, events);
    return events;
  }
  const { rows, cols, areas } = fullLines(f.board, f.frozen);
  const along = rolling(run, piece, slot, f.board, mine);
  if (along.length) f.rolled = true;
  const lanes = lanesOf(run, f.board, own, crushed);
  const how = { big, last, color: piece.c, size: cells.length, sides: sidesOf(f.board, cells), own, crushed, along, areas, lanes };
  const left = waitOf(run, f.board, rows, cols, how, was);
  if (!left && (rows.length || cols.length || areas.length || lanes.length)) {
    const { x } = pop(run, rows, cols, how, events, many);
    if (x.lines >= N.back && f.phase === 'play' && has(run, 'boomerang') && pocketRoom(run)) {
      // It comes back, and into a pocket.
      const back = { s: piece.s, c: piece.c, ...(piece.was == null ? {} : { was: piece.was }), pocket: 1 };
      (f.kept ||= []).push(back);
      helped(run, events, 'boomerang', { slot: KEPT + f.kept.length - 1, piece: { ...back }, cells });
    }
    settle(run, events);
  } else {
    f.ripe = left;
    if (along.length) {
      // They pop without a line, and that keeps the combo going.
      const safe = saved(f, along);
      helped(run, events, 'marbles', { cells: along, color: piece.c, saved: safe });
      for (const i of along) f.board[i] = null;
      award(run, events, 'marbles', N.marble * along.length);
    }
    const { cells: near, more } = blast(run, f.board, crushed, [...own, ...along, ...cellsOf(rows, cols, areas)]);
    const blown = whole(f.board, near); // one square of the King, and all of him goes
    const broke = stones(f.board, more);
    if (blown.length + more.length) {
      const men = blown.filter((i) => walks(f.board[i])).map((i) => [i, f.board[i].k]);
      const { bar } = f;
      const safe = saved(f, blown);
      for (const i of [...blown, ...more]) f.board[i] = null;
      events.push({ t: 'blast', from: crushed, blown, broke: more, saved: safe });
      hit(run, T.boom * blown.length, events, 'boom');
      strike(run, events, men, bar);
    }
    grow(run, events, 'piledriver', many);
    const pay = stonePay(run, { crushed: many, broke });
    hit(run, pay.gain, events, 'stones', pay.by);
    f.dry++;
    if (left) events.push({ t: 'ripe', rows, cols, ...(areas.length ? { areas } : {}), left, first: !was });
    else if (along.length); // that was as good as a pop
    else if (f.party) { // nothing can pop yet, so that isn't a miss
      const now = fullLines(f.board);
      const more = { rows: now.rows.filter((n) => !ready.rows.includes(n)), cols: now.cols.filter((n) => !ready.cols.includes(n)) };
      const had = ready.areas.map(String);
      const areas = now.areas.filter((own) => !had.includes(String(own)));
      if (howMany(now) > howMany(ready)) events.push({ t: 'waits', ...more, ...(areas.length ? { areas } : {}), n: howMany(now) });
    }
    else if (f.phase === 'play' && f.combo && (brim(run) || f.lamp?.on === 'red')) events.push({ t: 'steady', lamps: f.lamps, ...(brim(run) ? {} : { red: true }) }); // nobody should have to pop on a red light
    else if (f.phase === 'play' && f.combo) {
      f.lamps--;
      if (f.lamps > 0) events.push({ t: 'miss', lamps: f.lamps });
      else if (has(run, 'slinky')) { f.lamps = lampsOf(run); helped(run, events, 'slinky', { lamps: f.lamps }); } else cool(run, events);
    }
  }
  if (shot) award(run, events, 'slingshot', N.shot * (under.length + crushed.length));
  if (melts.length) award(run, events, 'jellymold', N.melt * melts.length);
  if (broken) settle(run, events); // a new bar can set lines free that were held back
  homing(run, events); // a block with a hammer can land on anything
  if (f.phase === 'play' && run.stats.pops === had && phaseOf(run).trick.stick && !f.knock) { f.glue = own.filter((i) => isSquare(f.board[i])); events.push({ t: 'glue', cells: f.glue.slice() }); }
  if (f.phase === 'play' && wanted >= 0 && wanted !== slot && f.marks && f.tray[wanted]?.want) (f.tray[wanted].want === 'trade' ? change : snatch)(run, events, wanted);
  if (f.phase === 'play') { const [k] = shut(f, (p) => p.hid || p.held); if (k != null) unlock(run, events, [k], 'next'); }
  if (f.phase === 'play') march(run, events);
  if (f.phase === 'play') convey(run, events);
  if (f.phase === 'play') sag(run, events);
  if (f.phase === 'play') gnaw(run, events);
  if (f.phase === 'play') scamper(run, events);
  mendHeart(run, events);
  if (f.phase === 'play' && f.lamp && !f.knock && phaseOf(run).trick.lamp > 1) turnLight(run, events);
  if (f.phase === 'play' && phaseOf(run).trick.zoom) swipe(run, events);
  if (f.phase === 'play') grabs(run, events, run.stats.pops !== had);
  if (f.phase === 'play' && f.need <= 0) deal(run, events);
  check(run, events);
  return events;
}

/** With a Magic Hat a swap costs some of the combo, as long as there is enough of it. Is there? */
export const magic = (run) => has(run, 'magichat') && run.fight.combo >= N.magic;
/** Can the player swap now? */
export const canSwap = (run) => run.fight.phase === 'play' && !run.fight.spin && !run.fight.binned && (run.fight.swaps > 0 || magic(run));
/** Trades a block of the tray for another one from the bag: one that fits, if there is any. */
export function swap(run, slot) {
  look(run);
  const f = run.fight;
  const old = f && canSwap(run) && f.tray[slot];
  if (!old) return null;
  broken = false;
  const events = [];
  if (!magic(run)) f.swaps--; else {
    f.combo -= N.magic;
    if (!f.combo) f.lamps = 0;
    helped(run, events, 'magichat', { combo: f.combo, lamps: f.lamps });
  }
  f.used++;
  f.armed = true;
  f.calm = 0;
  run.stats.swaps++;
  let piece = draw(run);
  const goes = (p) => canGo(run, p.s, canSpin(run), p.c, slot);
  for (let tries = 0; tries < 40 && (piece.s === old.s || !goes(piece)); tries++) { putBack(run, piece); piece = draw(run); }
  if (!goes(piece)) piece = { s: 'dot', c: piece.c };
  putBack(run, old);
  f.tray[slot] = old.c === hueOf(run) ? inColor(toned(run, piece), old.c) : toned(run, piece);
  events.push({ t: 'swap', slot, piece: { ...f.tray[slot] }, swaps: f.swaps, foiled: foil(f, 'swap') });
  if (old.want && f.marks) outwit(run, events, slot, false);
  check(run, events);
  return events;
}

/** Turns a block of the tray a quarter, with a Fidget Spinner: one block of each tray, as often as the player likes. */
export function turn(run, slot) {
  const f = run.fight;
  const old = f?.phase === 'play' && !f.spin && maySpin(run, slot) && blockAt(f, slot);
  if (!open(old || null)) return null;
  if (!old.spun) f.spun++;
  const piece = { ...old, s: SHAPES[old.s].turned, spun: 1, ...(old.rock == null ? {} : { rock: rockIn(old.s, old.rock) }) };
  if (slot >= KEPT) f.kept[slot - KEPT] = piece; else f.tray[slot] = piece;
  return [{ t: 'turn', slot, piece: { ...piece } }];
}

/** Can Tweezers take the square that is here, and put it there? Not one of a full line that waits, and nobody who is on the board himself. */
export function canPluck(run, from = null, to = null) {
  const f = run.fight;
  if (f?.phase !== 'play' || f.spin || f.picked || !has(run, 'tweezers') || stepOf(run)) return false;
  look(run);
  return (from == null || (isSquare(f.board[from]) && !f.board[from].k && !heldOf(f).includes(from))) && (to == null || (!!map.on[to] && free(f, to)));
}
/** Tweezers pick one square off the board and put it in any gap, once in every tray. */
export function pluck(run, from, to) {
  if (from == null || to == null || !canPluck(run, from, to)) return null;
  const f = run.fight;
  broken = false;
  slid = 0;
  f.asks = false;
  f.picked = true;
  const events = [];
  const cell = f.board[from];
  const me = run.crowns.find((x) => x.id === 'tweezers');
  const { points } = run.stats;
  const safe = saved(f, [from]);
  f.board[from] = null;
  f.board[to] = cell;
  helped(run, events, 'tweezers', { from, to, color: cell.c, saved: safe, covered: (f.marks || []).filter((m) => PARTS[m.way] === 'cover' && m.i === to).map((m) => m.i) });
  settle(run, events);
  me.made += run.stats.points - points; // without them that line wouldn't be full
  if (N.tweeze && run.stats.points > points) award(run, events, 'tweezers', N.tweeze);
  homing(run, events);
  mendHeart(run, events);
  check(run, events);
  return events;
}
/** What would pop if they put the square from here there: its squares, and how many lines that makes. Null if nothing would. */
export function pluckSees(run, from, to) {
  if (from == null || to == null || !canPluck(run, from, to)) return null;
  const f = run.fight;
  const board = f.board.slice();
  [board[to], board[from]] = [board[from], null];
  const { rows, cols, areas } = fullLines(board, f.frozen);
  const n = howMany({ rows, cols, areas });
  return !n || (f.ripe && n === 1) ? null : { rows, cols, areas, n, cells: cellsOf(rows, cols, areas) };
}
/** Could they make room when nothing fits: for a block, or by finishing a line? */
export function pluckHelps(run) {
  if (!canPluck(run)) return false;
  const f = run.fight;
  const gaps = map.cells.filter((i) => free(f, i));
  if (!gaps.length) return false;
  const near = (lines, held) => lines.some((line, n) => !held.includes(n) && line.filter((i) => !f.board[i]).length === 1 && line.every((i) => !f.board[i] || isSquare(f.board[i])) && map.cells.some((i) => !line.includes(i) && canPluck(run, i)));
  if (near(map.rows, f.frozen.rows) || near(map.cols, f.frozen.cols)) return true;
  const hand = handOf(f).map((k) => ({ ...blockAt(f, k), k })).filter((p) => gaps.length > SHAPES[p.s].size);
  return map.cells.some((i) => {
    if (!canPluck(run, i)) return false;
    const board = f.board.slice();
    board[i] = null;
    return hand.some((p) => hasRoom(board, p.s, lies(run, p, p.k)));
  });
}

// ---------------------------------------------------------------- what the tricks of the builds let a player do

/** Puts a block of the tray in a pocket, to use it whenever the player likes. `to`: the one in a pocket that comes out for it. */
export function stash(run, slot, to = null) {
  look(run);
  const f = run.fight;
  const piece = f?.phase === 'play' && !f.spin && slot < KEPT ? f.tray[slot] : null;
  const other = to == null ? null : f?.kept?.[to - KEPT];
  if (!open(piece) || stepOf(run) || (to == null ? !pocketRoom(run) : !other?.pocket)) return null;
  broken = false;
  f.asks = false;
  const bare = ({ want, spun, pocket, due, ...p }) => p;
  const events = [];
  if (other) { f.kept[to - KEPT] = { ...bare(piece), pocket: 1 }; f.tray[slot] = bare(other); } else { (f.kept ||= []).push({ ...bare(piece), pocket: 1 }); f.tray[slot] = null; f.need--; }
  events.push({ t: 'stash', slot, to: other ? to : KEPT + f.kept.length - 1, piece: { ...bare(piece) }, back: other ? { ...f.tray[slot] } : null });
  if (piece.want && f.marks) outwit(run, events, slot, false);
  if (!other) { const [k] = shut(f, (p) => p.hid || p.held); if (k != null) unlock(run, events, [k], 'next'); }
  grabs(run, events);
  if (f.need <= 0) deal(run, events);
  check(run, events);
  return events;
}
/** The player doesn't want to wait for a second line: the full one pops now. */
export function release(run) {
  look(run);
  if (run.fight?.phase !== 'play' || run.fight.spin || !waited(run.fight)) return null;
  broken = false;
  const events = [];
  pour(run, events);
  check(run, events);
  return events;
}
/** The player picks a color for their blocks, before a fight. */
export function dye(run, c) {
  look(run);
  const f = run.fight;
  if (f?.phase !== 'play' || !f.asks || !huesOf(run).includes(c)) return null;
  f.asks = false;
  run.hue = c;
  if (has(run, 'easel')) f.tone = c;
  f.tray = f.tray.map((p) => p && toned(run, p));
  brush(run, f.tray);
  return [{ t: 'dye', c, tray: f.tray.map((p) => p && { ...p }) }];
}

// ---------------------------------------------------------------- boosters

const area = (i, reach) => { const far = (reach - 1) / 2; return map.cells.filter((j) => Math.abs(rowOf(i) - rowOf(j)) <= far && Math.abs(colOf(i) - colOf(j)) <= far); };
/** Can this booster be used now, and on this spot, if it needs one? `spot`: a square of the board, or a place in the tray. */
export function canUse(run, id, spot = null) {
  look(run);
  const f = run.fight;
  if (f?.phase !== 'play' || f.spin) return false;
  const { board, tray } = f;
  const some = board.some(Boolean);
  if (spot != null) {
    const { aim } = BOOSTER[id];
    if (aim === 'empty') return !!map.on[spot] && !board[spot];
    if (aim === 'filled') return isSquare(board[spot]);
    if (aim === 'block') return !!tray[spot] && !tray[spot].hid;
    if (aim === 'cell') return !!map.on[spot];
  }
  switch (id) {
    case 'hammer': case 'gravity': case 'blackhole': return some;
    case 'paint': case 'eraser': return board.some(isSquare);
    case 'filler': return map.cells.some((i) => !board[i]);
    case 'wand': { const ripe = ripeOf(f); return !!fullest(board, ripe.rows, ripe.cols, heldBack(f)); }
    case 'doubleup': return !f.double;
    case 'midas': return !f.midas;
    case 'spare': return !f.skip;
    case 'patch': return run.hearts < heartsOf(run);
    case 'devil': return run.hearts > 1;
    case 'sacrifice': return run.crowns.some(here) && towers(run).length > 0;
    case 'shrink': return tray.some((p) => p && SHAPES[p.s].size > 1);
    case 'copycat': return tray.filter(Boolean).length > 1;
    case 'monster': return board.some(isStone) || tray.some(Boolean);
    default: return true;
  }
}
/** The Towers a Sacrifice can bring: open ones that the player doesn't have. Early on there are only a few. */
const towers = (run) => LIST.filter((d) => d.rar === 2 && !d.duo && !run.crowns.some((me) => me.id === d.id) && useful(run, d.id));
/** Takes squares off the board, without points. */
function wipe(run, cells) {
  const f = run.fight;
  const gone = whole(f.board, cells.filter((i) => f.board[i]));
  saved(f, gone);
  for (const i of gone) f.board[i] = null;
  return gone;
}
/** What each booster does. `spot`: what the player picked. */
const DO = {
  hammer(run, spot, events) { events.push({ t: 'smash', id: 'hammer', spot, cells: wipe(run, area(spot, 3)) }); },
  fresh(run, spot, events) {
    const f = run.fight;
    for (const p of f.tray) if (p) putBack(run, p);
    if (hunted(f)) outwit(run, events, f.tray.findIndex((p) => p?.want), false);
    const size = trayOf(run);
    f.tray = fairTray(run, size).map((p) => toned(run, p));
    brush(run, f.tray);
    f.need = size.place;
    events.push({ t: 'tray', id: 'fresh', tray: f.tray.map((p) => ({ ...p })), need: f.need });
  },
  doubleup(run, spot, events) { run.fight.double = true; events.push({ t: 'charge', id: 'doubleup' }); },
  midas(run, spot, events) { run.fight.midas = true; events.push({ t: 'charge', id: 'midas' }); },
  patch(run, spot, events) { run.hearts++; events.push({ t: 'heal', hearts: run.hearts }); },
  spare(run, spot, events) {
    const f = run.fight;
    const was = f.marks;
    if (was) callOff(f); else f.skip = true;
    events.push({ t: 'calm', why: was ? 'now' : 'next' });
  },
  overtime(run, spot, events) {
    const f = run.fight;
    callOff(f);
    f.wait = Math.max(0, f.wait) + B.rest;
    events.push({ t: 'calm', why: 'rest', trays: B.rest });
    leak(run, 1 / 4, events, [], 'overtime');
  },
  filler(run, spot, events) {
    const f = run.fight;
    const c = color(run);
    f.board[spot] = { c, n: f.no };
    events.push({ t: 'fill', spot, c });
    settle(run, events);
  },
  paint(run, spot, events) {
    const f = run.fight;
    const c = f.board[spot].c >= 0 ? f.board[spot].c : color(run);
    const cells = map.cells.filter((i) => f.board[i]);
    for (const i of cells) f.board[i] = { c, n: isStone(f.board[i]) ? f.no : f.board[i].n, ...(f.board[i].g ? { g: 1 } : {}) };
    events.push({ t: 'paint', spot, c, cells });
    settle(run, events);
  },
  copycat(run, spot, events) {
    const f = run.fight;
    const { s, c } = f.tray[spot];
    f.tray.forEach((p, k) => { if (p && k !== spot) { putBack(run, p); f.tray[k] = { s, c }; } });
    if (hunted(f) && !f.tray.some((p) => p?.want)) outwit(run, events, spot, false);
    events.push({ t: 'tray', id: 'copycat', spot, tray: f.tray.map((p) => p && { ...p }), need: f.need });
  },
  shrink(run, spot, events) {
    const f = run.fight;
    if (hunted(f)) outwit(run, events, f.tray.findIndex((p) => p?.want), false);
    f.tray = f.tray.map((p) => p && { ...plain(p), s: 'dot', want: undefined });
    events.push({ t: 'tray', id: 'shrink', tray: f.tray.map((p) => p && { ...p }), need: f.need });
  },
  wand(run, spot, events) {
    const ripe = ripeOf(run.fight);
    const line = fullest(run.fight.board, ripe.rows, ripe.cols, heldBack(run.fight));
    events.push({ t: 'zap', line });
    pop(run, line.way === 'row' ? [line.n] : [], line.way === 'col' ? [line.n] : [], {}, events);
    settle(run, events);
  },
  eraser(run, spot, events) {
    const { board } = run.fight;
    const { c } = board[spot];
    events.push({ t: 'smash', id: 'eraser', spot, c, cells: wipe(run, map.cells.filter((i) => isSquare(board[i]) && board[i].c === c)) });
  },
  coinflip(run, spot, events) {
    const heads = roll(run) < 0.5;
    events.push({ t: 'coin', heads });
    if (heads) hit(run, Math.round(phaseOf(run).size / B.coin), events, 'coin'); else leak(run, 1 / B.coin, events, [], 'coin');
  },
  blackhole(run, spot, events) {
    const f = run.fight;
    const cells = wipe(run, area(spot, 5));
    f.board[spot] = stoneOf(run);
    events.push({ t: 'smash', id: 'blackhole', spot, cells, gain: B.hole * cells.length });
    hit(run, B.hole * cells.length, events, 'hole');
  },
  gravity(run, spot, events) {
    const f = run.fight;
    const falls = slide(f.board, 'top');
    f.board = moved(f.board, falls);
    if (f.marks) {
      for (const m of f.marks) if (PARTS[m.way] === 'pop') m.i = falls.find(([i]) => i === m.i)?.[1] ?? m.i;
      f.marks = f.marks.filter((m) => PARTS[m.way] !== 'cover' || !f.marks.some((o) => o !== m && PARTS[o.way] === 'pop' && !o.off && o.i === m.i)); // a square that must pop has fallen on a mark: that one is met
      f.marks = f.marks.filter((m, k) => !f.marks.some((o, j) => j > k && o.i === m.i && o.g !== m.g && !o.off && !m.off)); // and never two warnings on one square
    }
    events.push({ t: 'gravity', falls, marks: (f.marks || []).map((m) => ({ ...m })) });
    settle(run, events);
  },
  jackpot(run, spot, events) {
    const f = run.fight;
    earn(run, B.jackpot, events, [], 'jackpot');
    const taken = new Set((f.marks || []).map((m) => m.i));
    const cells = [];
    for (let k = 0; k < B.stones; k++) for (const i of single(run, taken)) { taken.add(i); cells.push(i); f.board[i] = stoneOf(run); }
    events.push({ t: 'drop', cells });
  },
  devil(run, spot, events) {
    for (const id of Object.keys(run.patterns)) run.patterns[id] += B.devil;
    run.hearts--;
    events.push({ t: 'deal2', up: B.devil, hearts: run.hearts });
  },
  sacrifice(run, spot, events) {
    const k = pick(run, run.crowns.flatMap((me, n) => (here(me) ? [n] : [])));
    const old = run.crowns[k].id;
    const { id } = pick(run, towers(run));
    run.crowns[k] = fresh(id);
    run.hearts = Math.min(run.hearts, heartsOf(run));
    run.fight.lamps = Math.min(run.fight.lamps, lampsOf(run));
    for (const m of run.fight.marks || []) if (m.way === 'take' && m.id === old) m.id = id; // he takes the new one just as gladly
    events.push({ t: 'trade', k, old, id, hearts: run.hearts, lamps: run.fight.lamps });
  },
  dynamite(run, spot, events) {
    const f = run.fight;
    events.push({ t: 'fuse', spot });
    pop(run, [rowOf(spot)], [colOf(spot)], { blast: true }, events);
    if (f.phase === 'play' && f.combo) cool(run, events);
    settle(run, events);
  },
  monster(run, spot, events) {
    const f = run.fight;
    const cells = wipe(run, map.cells.filter((i) => isStone(f.board[i])));
    let slot = -1;
    f.tray.forEach((p, k) => { if (p && (slot < 0 || SHAPES[p.s].size > SHAPES[f.tray[slot].s].size)) slot = k; });
    if (slot >= 0) {
      const { want } = f.tray[slot];
      putBack(run, f.tray[slot]);
      f.tray[slot] = null;
      f.need = Math.min(f.need, f.tray.filter(Boolean).length);
      if (want && f.marks) outwit(run, events, slot, false);
    }
    events.push({ t: 'eat', cells, slot });
  },
};
/** Uses the booster in this slot. Null if it can't be used now, or not there. */
export function use(run, k, spot = null) {
  look(run);
  const id = run.boosters[k];
  if (!id || !canUse(run, id) || (BOOSTER[id].aim !== 'none' && (spot == null || !canUse(run, id, spot)))) return null;
  broken = false;
  run.boosters.splice(k, 1);
  run.stats.boosters++;
  const f = run.fight;
  const { bar } = f;
  const men = f.board.some(walks);
  const events = [{ t: 'use', k, id, spot }];
  if (f.ripe && ['hammer', 'blackhole', 'eraser', 'gravity'].includes(id)) pour(run, events); // before they take it apart
  if (id !== 'eraser' || f.board[spot]) DO[id](run, spot, events);
  homing(run, events);
  // That was the last of whoever is on the board: the guards, the cat, or the mouse, who spits out what he ate.
  if (men && f.phase === 'play' && f.bar === bar && !f.knock && !f.board.some(walks)) { if (f.guest) faint(run, events, true); else if (f.runner) caught(run, events, f.runner.i, true); else knock(run, events); }
  if (crack(run, events) && f.phase === 'play' && f.bar === bar && !f.knock) knock(run, events);
  mendHeart(run, events);
  if (f.phase === 'play' && f.need <= 0) deal(run, events);
  check(run, events);
  return events;
}

// ---------------------------------------------------------------- a run

/**
 * A new run. `fights`: which ones, by name; without them it gets a line-up of its own. `crowns`: the ones it starts with.
 * `token`: how hard it is, 1 to 5. Without one it has a `level`, as runs did before there were tokens. `locked`: crowns
 * this player hasn't earned yet, which never turn up. `seen` and `first`: see `lineup`.
 */
export function newRun({ seed, fights = null, seen = [], first = false, hearts, map: on = 'classic', token = 0, level = 'normal', crowns = [], locked = [] } = {}) {
  const run = {
    v: 6, seed, map: on, ...(token ? { token } : { level }), rng: seedOf(String(seed)), fights: [], n: 0, hearts: 0, crowns: crowns.map(fresh), coins: 0, fight: null, shop: null, gift: null,
    patterns: levelOne(), powers: {}, boosters: [], ticket: null, shown: [], hold: null, locked,
    stats: { blocks: 0, lines: 0, pops: 0, points: 0, best: 0, most: 0, combo: 0, lost: 0, stones: 0, blocked: 0, crushed: 0, swaps: 0, boosters: 0, sweeps: 0, packs: 0 },
  };
  if (mapOf(run).proto) run.acts = shuffled(run, CHAMPS).slice(0, 4); // whose moves he will borrow
  run.fights = fights ? fights.map((x) => (typeof x === 'string' ? alone(x) : { ...x })) : lineup(run, seen, first);
  // A run starts with the picture on the map's card, and then come the others, in any order.
  const pics = shuffled(run, Object.keys(picsOf(look(run))).filter((id) => id !== 'own'));
  if (!fights) pics.unshift('own');
  run.fights.forEach((x, n) => { x.pic ||= pics[n % pics.length]; });
  run.hearts = hearts ?? heartsOf(run);
  return run;
}
/**
 * A run from the test panel begins where it was asked to: at its nth fight, against this boss, and with what a run has by
 * then (`kit`, see kits.js).
 */
export function rig(run, { n = 0, boss = '', kit = null } = {}) {
  run.n = n;
  if (boss) { const { as, ...rest } = run.fights[n]; run.fights[n] = { ...rest, id: boss }; }
  if (!kit) return;
  for (const id of kit.prints || []) run.powers[id] = true;
  Object.assign(run.patterns, kit.patterns);
  run.crowns = kit.crowns.filter(([id]) => useful(run, id)).slice(0, shelfOf(run)).map(([id, up = 0]) => ({ ...fresh(id), up }));
  run.boosters = [...(kit.boosters || [])];
  run.coins = kit.coins || 0;
  run.hearts = heartsOf(run);
}
/** What the menu of a test run can do in the middle of a fight. Null if it can't right now. */
export function cheat(run, what) {
  const f = run.fight;
  if (!run.test || f?.phase !== 'play') return null;
  look(run);
  broken = false;
  const events = [];
  if (what === 'bar') hit(run, f.left, events, 'sweep');
  else if (what === 'win') { f.bar = foeOf(run).phases.length - 1; f.left = 1; hit(run, 1, events, 'sweep'); } else if (what === 'lose') { run.hearts = 1; f.saved = f.mercy = true; lose(run, events); } else if (what === 'mark' && !f.marks && !f.moves?.length) { f.wait = phaseOf(run).every; mark(run, events); } else if (what === 'tray') { f.need = 0; deal(run, events); } else if (what === 'hearts' && run.hearts < heartsOf(run)) { run.hearts = heartsOf(run); events.push({ t: 'heal', hearts: run.hearts }); }
  if (!events.length) return null;
  if (f.phase === 'play') settle(run, events);
  check(run, events);
  return events;
}
/** The picture the nth fight starts with, for each square of the board: a color, -1 for a stone, or null. A boss may bring one of his own. */
export function pictureOf(run, n = run.n) {
  look(run);
  const { id, pic } = run.fights[n];
  const { board } = FIGHTS[id];
  const tone = (ch) => (map.colors ? map.colors[(Number(ch) + 1) % map.colors.length] : Number(ch));
  const out = map.on.map(() => null);
  ((board && isPlain(map) && board) || picsOf(map)[pic] || picsOf(map).own).forEach((line, r) => [...line].forEach((ch, c) => { if (ch !== '.') out[at(r, c)] = ch === 'o' ? -1 : tone(ch); }));
  if (FIGHTS[id].even) {
    // Where everything lands twice, one half of the picture is the other one's mirror image. That may fill a line, which gets a gap.
    const way = map.ways[map.flips];
    for (const i of map.cells) if (i < way[i]) out[way[i]] = out[i];
    for (const line of [...map.rows, ...map.cols]) if (line.every((i) => out[i] !== null)) { const i = line[line.length >> 1]; out[i] = out[way[i]] = null; }
  }
  return out;
}
/** What lies on the board when a fight starts: a picture, or what this boss has put there. */
function scene(run, { board, begins = 0 }) {
  const f = run.fight;
  const own = board && isPlain(map) ? board : null;
  f.board = pictureOf(run).map((c) => (c === null ? null : c < 0 ? stoneOf(run) : { c, n: 0 }));
  // Somebody whose own board doesn't go on this one brings a clump of stones along.
  if (board && !own) for (const i of roomiest(run, PLACE.clumps(), new Set())) f.board[i] = stoneOf(run);
  const taken = new Set();
  const lay = (cells) => { for (const i of cells) { taken.add(i); f.board[i] = stoneOf(run); } };
  for (let k = begins + rulesOf(run).stones; k > 0; k--) if (foeOf(run).even && k > 1) { lay(AIM.mirror(run, taken).map((m) => m.i)); k--; } else lay(single(run, taken));
}

/** Starts the fight whose turn it is. */
export function start(run) {
  look(run);
  const { id } = run.fights[run.n];
  const def = foeOf(run);
  run.shop = null;
  run.fight = {
    id, board: [], tray: [], need: 0, spun: 0, tone: null, deck: [], combo: 0, lamps: 0, dry: 0, bar: 0, left: 0,
    swaps: rulesOf(run).swaps + extraSwaps(run), used: 0, armed: false, saved: false, no: 0, wait: 0, marks: null, moves: null,
    frozen: { rows: [], cols: [] }, link: 0, skip: false, robbed: false, double: false, midas: false, prize: def.prize ?? placeOf(run).coins, phase: 'play',
    round: 0, fog: null, shaken: false, binned: false, back: null, deep: false, mercy: false, on: null, again: 0, calm: 0,
    kept: [], ripe: 0, squeezed: false, asks: gradeOf(run, 'paint') > 0, twice: false, knock: 0,
    guest: null, paw: null, lamp: null, duo: null, spin: null, his: null, fuse: 1, gold: null, belts: null, drop: false, hand: 0, shot: false, rolled: false, picked: false,
    glue: null, slip: null, runner: null, loot: null, vault: null, water: 0, stomp: 0, tread: null, tax: null, party: false, easy: false,
  };
  const f = run.fight;

  for (const me of run.crowns) if (me.id === 'loadeddice' && !me.up) me.up = 1 + Math.floor(roll(run) * 6);
  f.left = phaseOf(run).size;
  scene(run, def);
  reset(run);
  f.wait = Math.max(2, f.wait); // the first tray of a fight is always a quiet one
  const events = [{ t: 'start', id }];
  begin(run, events);
  deal(run, events);
  loosen(run, events);
  return events;
}

/** How far the fight at hand has got: the points taken off all its bars, and all there are. */
export function reachOf(run) {
  const f = run.fight;
  const sizes = sizesOf(run);
  const goal = sizes.reduce((sum, size) => sum + size, 0);
  if (f.phase === 'won') return { score: goal, goal };
  return { score: Math.max(0, sizes.slice(0, f.bar).reduce((sum, size) => sum + size, 0) + sizes[Math.min(f.bar, sizes.length - 1)] - f.left), goal };
}
/** On to the next fight, if there is one. */
export function next(run) {
  if (run.fight?.phase !== 'won' || run.n + 1 >= run.fights.length) return false;

  run.n++;
  run.fight = null;
  for (const me of run.crowns) delete me.away;
  return true;
}
