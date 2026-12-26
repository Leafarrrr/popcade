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
import { CROWNS, LIST, N, erupts, extraSwaps, fresh, halfOf, has, heartsOf, here, lampsOf, matching, payOf, scoops, shelfOf, steps, trayOf, useful, without } from './crowns.js';
import { B, BOOSTER, RESCUE, V, levelOne, power } from './goods.js';
import { T, gradeOf, setOf } from './sets.js';
import { BLUE, BOSSES, CHAMPS, FIGHTS, LAST, MEETINGS, PARTS, RED, REELS, STOP, WHOLE, gameOf, levelAt, placeAt, sooner, stageAt } from './bosses.js';
import { BIG, LENT, MAP, SIZE, at, colOf, isPlain, mapOf, picsOf, rowOf, rulesOf } from './maps.js';

export * from './crowns.js';
export * from './goods.js';
export * from './sets.js';
export * from './bosses.js';
export * from './maps.js';

/** The board of the run at hand. Everything that is asked about a run from outside looks at its map first, and so does the screen before it shows one. */
let map = MAP.classic;
export const look = (run) => { map = mapOf(run); return map; };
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

/** The fights of a run: levels of all kinds, two bosses, and the champion of the map. `seen`: whom the player met lately, the last one at the end. */
export function lineup(run, seen = []) {
  if (mapOf(run).proto) return [{ id: LAST, at: 'his' }];
  const used = new Set();
  const level = (stage) => levelFor(run, stage, used);
  const all = ['pebbles', level(1), foeFrom(run, BOSSES[1], seen), level(2), level(2), foeFrom(run, BOSSES[2], seen), level(3), level(3), mapOf(run).champ].map((id, n) => ({ id, at: levelAt(n) }));
  if (rulesOf(run).last) { const end = all[all.length - 1]; Object.assign(end, { id: LAST, as: end.id }); } // somebody else takes the champion's place
  return all;
}
/** A kind of level for this stage that isn't in `used` yet. */
function levelFor(run, stage, used) {
  const { id } = pick(run, Object.values(FIGHTS).filter((f) => f.stages?.includes(Math.min(STAGES, stage)) && !used.has(f.id)));
  used.add(id);
  return id;
}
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
  const ids = [levelFor(run, stage, used), levelFor(run, stage, used), stage % 3 ? foeFrom(run, [...BOSSES[1], ...BOSSES[2]], seen) : mapOf(run).champ];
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
const isSquare = (cell) => !!cell && !isStone(cell);
/** A guard of the King, or the King himself on his 2 by 2 squares. They fill a line like a block of yours. */
export const walks = (cell) => cell?.k === 'guard' || cell?.k === 'king';
const filled = (board) => board.reduce((n, cell) => n + (cell ? 1 : 0), 0);
/** Does this block have a hammer? Big ones do, and with a Steamroller they all do. */
export const hammer = (run, shape) => SHAPES[shape].size >= BIG - (power(run, 'heavy') ? V.heavy : 0) || has(run, 'steamroller');

/** Can this shape lie here? With a hammer it may lie on stones. */
export function fits(board, shape, r, c, big = SHAPES[shape].size >= BIG) {
  const { cells, h, w } = SHAPES[shape];
  if (r < 0 || c < 0 || r + h > map.h || c + w > map.w) return false;
  return cells.every(([y, x]) => { const i = at(r + y, c + x); const cell = board[i]; return map.on[i] && (!cell || (big && cell.k === 'stone')); });
}
export function hasRoom(board, shape, big) {
  const { h, w } = SHAPES[shape];
  for (let r = 0; r + h <= map.h; r++) for (let c = 0; c + w <= map.w; c++) if (fits(board, shape, r, c, big)) return true;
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
/** Is there a place for this shape, with what this run's crowns can do? `spins`: can it be turned? */
export const canGo = (run, shape, spins = canSpin(run)) => { look(run); return (spins ? turnsOf(shape) : [shape]).some((s) => hasRoom(run.fight.board, s, hammer(run, s))); };
/** Can the block in this slot go anywhere? */
export const slotGoes = (run, k) => { const p = blockAt(run.fight, k); return !!p && canGo(run, p.s, maySpin(run, k)); };

const FREE = { rows: [], cols: [] };
/** The rows and columns that are full. A stone stops both of its own, and a `frozen` line can't pop. */
export function fullLines(board, frozen = FREE) {
  const full = (lines, held) => lines.flatMap((line, n) => (!held.includes(n) && line.every((i) => isSquare(board[i])) ? [n] : []));
  return { rows: full(map.rows, frozen.rows), cols: full(map.cols, frozen.cols) };
}
const cellsOf = (rows, cols) => [...new Set([...rows.flatMap((r) => map.rows[r]), ...cols.flatMap((c) => map.cols[c])])];
/** The full line that waits for another one, which is the trick of Big Pop. `f.ripe` is how many blocks it still waits. */
export const ripeOf = (f) => (f.ripe ? fullLines(f.board, f.frozen) : FREE);
/** Is this square right beside one of these lines? */
const beside = (i, rows, cols) => map.beside[i].some((j) => (rowOf(j) !== rowOf(i) ? rows.includes(rowOf(j)) : cols.includes(colOf(j))));
/** The line with the most on it, leaving out the lines that pop anyway and the ones that can't. */
export function fullest(board, rows = [], cols = [], frozen = FREE) {
  let best = null;
  const count = (way, n, spots) => { const have = spots.filter((i) => board[i]).length; if (have && have > (best?.have || 0)) best = { way, n, have }; };
  map.rows.forEach((line, r) => { if (!rows.includes(r) && !frozen.rows.includes(r)) count('row', r, line.filter((i) => !cols.includes(colOf(i)))); });
  map.cols.forEach((line, c) => { if (!cols.includes(c) && !frozen.cols.includes(c)) count('col', c, line.filter((i) => !rows.includes(rowOf(i)))); });
  return best;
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
  return whole(board, all.filter((i) => isStone(board[i])));
}
/** What blows up with these stones, which is the trick of Smash: `cells` beside them or all around them, and `more` stones. `spared`: what stays, or goes anyway. */
function blast(run, board, from, spared) {
  const grade = gradeOf(run, 'smash');
  const [cells, more, seen, queue] = [[], [], new Set([...spared, ...from]), grade ? from.slice() : []];
  while (queue.length) {
    const i = queue.shift();
    for (const j of grade > 1 ? area(i, 3) : map.beside[i]) {
      if (seen.has(j) || !board[j]) continue;
      if (!isStone(board[j])) { seen.add(j); cells.push(j); } else if (grade > 2) for (const k of whole(board, [j])) if (!seen.has(k)) { seen.add(k); more.push(k); queue.push(k); }
    }
  }
  return { cells, more };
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
/** How many of these lines are at the edge of the board. */
const outer = (rows, cols) => rows.filter((r) => r === 0 || r === map.h - 1).length + cols.filter((c) => c === 0 || c === map.w - 1).length;

/**
 * What happens when these lines pop on this board: what goes with them, and what it pays. `how`: was it a block with a
 * hammer (`big`), the last one of its tray (`last`), its color (`color`), how many squares it has (`size`), how many of its
 * sides touch something (`sides`), where it lies (`own`), and the stones it crushed there (`crushed`). Changes nothing.
 */
function burst(run, board, rows, cols, { big = false, last = false, net = false, color: mine = -1, size = 0, sides = 0, own = [], crushed = [] } = {}) {
  const f = run.fight;
  const extra = [];
  for (const by of [...(erupts(run) ? new Array(N.flow).fill('volcano') : []), ...(steps(run) ? ['slinky'] : [])]) {
    const line = fullest(board, rows, cols, f.frozen);
    if (line) { extra.push({ ...line, by }); [rows, cols] = line.way === 'row' ? [[...rows, line.n], cols] : [rows, [...cols, line.n]]; }
  }
  const lines = cellsOf(rows, cols);
  const freed = lines.filter((i) => board[i]?.g); // gum: this time only the gum goes
  const gone = new Set(lines.filter((i) => !board[i]?.g));
  const squares = lines.filter((i) => isSquare(board[i]));
  const tones = [0, 0, 0, 0, 0];
  for (const i of squares) if (board[i].c >= 0) tones[board[i].c]++;
  let top = Math.max(...tones);
  const main = tones[mine] === top ? mine : tones.indexOf(top);
  const bombed = has(run, 'colorbomb') && top >= N.bombFrom ? map.cells.filter((i) => !gone.has(i) && !freed.includes(i) && board[i]?.c === main) : [];
  for (const i of bombed) { gone.add(i); squares.push(i); tones[main]++; top++; }
  const all = has(run, 'gong');
  const hurt = whole(board, map.cells.filter((i) => isStone(board[i]) && (all || gone.has(i) || beside(i, rows, cols))));
  const broke = hurt.filter((i) => all || gone.has(i) || board[i].hp <= 1);
  const cracked = hurt.filter((i) => !broke.includes(i));
  for (const i of broke) gone.add(i);
  const { cells: blown, more } = blast(run, board, [...broke, ...crushed], [...gone, ...freed, ...own]);
  for (const i of more) { broke.push(i); gone.add(i); }
  for (const i of blown) { gone.add(i); if (!board[i].k) { squares.push(i); if (board[i].c >= 0) tones[board[i].c]++; if (board[i].c === main) top++; } }
  const boom = T.boom * blown.length;
  for (const i of whole(board, [...gone])) gone.add(i); // one square of the King, and all of him goes
  const men = [...gone].filter((i) => walks(board[i]));
  const age = squares.reduce((sum, i) => sum + Math.max(0, f.no - (board[i].n || 0)), 0);
  const near = map.cells.filter((i) => isSquare(board[i]) && !walks(board[i]) && !gone.has(i) && !freed.includes(i) && beside(i, rows, cols));
  const full = filled(board);
  const edge = has(run, 'pictureframe') ? outer(rows, cols) : 0;
  const x = {
    lines: rows.length + cols.length * (map.tall || 1) + (scoops(run) ? 1 : 0) + edge, both: rows.length > 0 && cols.length > 0, combo: f.combo + 1, dry: f.dry, big, last, net,
    swapped: f.armed, swaps: f.used, match: matching(run), half: full >= halfOf(run), left: full - [...gone].filter((i) => board[i]).length,
    squares: squares.length, tones, top, age, boom, bombed: bombed.length, beside: near.length, full,
    size, sides, colors: tones.filter(Boolean).length, again: f.again || 0, calm: f.calm || 0, green: f.no % N.green === 0, low: f.left <= phaseOf(run).size / 2,
    coins: run.coins, hearts: run.hearts, crowns: run.crowns.filter(here).length,
  };
  const pay = payOf(run, x);
  if (f.double) pay.gain *= 2;
  if (f.knock) pay.gain *= 2;
  const coins = f.midas ? B.midas * x.lines : 0;
  if (f.midas) pay.gain = 0;
  // Every square of Player 2 that goes along takes a share of it.
  const grey = squares.filter((i) => board[i].k === 'p2').length;
  const cut = Math.round(pay.gain * Math.min(0.8, GREY * grey));
  pay.gain -= cut;
  return { rows, cols, lines, squares, extra, bombed, main, men, broke, cracked: cracked.filter((i) => !gone.has(i)), freed, blown, boom, gone: [...gone], splash: has(run, 'chameleon') ? near : [], x, coins, grey, cut, outer: edge, ...pay };
}
/**
 * How many blocks the full line of this board waits for another one, before it pops. 0: it pops now, as two lines do, or
 * the one that wins the fight. `was`: how long it was going to wait before this block came.
 */
function waitOf(run, board, rows, cols, how, was) {
  if (rows.length + cols.length !== 1) return 0;
  const left = was ? was - 1 : setOf(run, 'bigpop', T.waits);
  const f = run.fight;
  return left && f.bar === foeOf(run).phases.length - 1 && burst(run, board, rows, cols, how).gain >= f.left ? 0 : left;
}
const waited = (f) => { const { rows, cols } = ripeOf(f); return rows.length + cols.length ? f.ripe : 0; };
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
  const piece = blockAt(f, slot);
  const big = hammer(run, piece.s);
  const spots = SHAPES[piece.s].cells.map(([y, x]) => at(r + y, c + x));
  const board = f.board.slice();
  const twin = twinOf(run, spots, big);
  const own = twin.length ? [...spots, ...twin] : spots;
  const crushed = underneath(run, board, own, big);
  const many = stones(board, crushed);
  for (const i of crushed) board[i] = null;
  for (const i of own) board[i] = { c: piece.c, n: f.no };
  const { rows, cols } = fullLines(board, f.frozen);
  const how = { big, last: isLast(f, slot), color: piece.c, size: spots.length, sides: sidesOf(board, spots), own, crushed };
  const left = waitOf(run, board, rows, cols, how, waited(f));
  if (left || (!rows.length && !cols.length)) {
    const { cells: blown, more } = blast(run, board, crushed, [...own, ...cellsOf(rows, cols)]);
    return {
      cells: spots, twin, men: blown.filter((i) => walks(board[i])), crushed, rows: [], cols: [], lines: [], breaks: more, cracks: [], bombed: [], extra: [], freed: [], blown, saves: stopped(f, blown).map((m) => m.i), gain: 0, by: [], coins: 0, grey: 0, cut: 0,
      waits: left ? { rows, cols, left } : null, stones: stonePay(run, { crushed: many, broke: stones(board, more) }).gain + T.boom * blown.length,
    };
  }
  const b = burst(run, board, rows, cols, how);
  return {
    cells: spots, twin, men: b.men, crushed, rows: b.rows, cols: b.cols, lines: b.lines, breaks: b.broke, cracks: b.cracked, bombed: b.bombed, extra: b.extra, freed: b.freed, blown: b.blown, waits: null,
    saves: stopped(f, b.gone).map((m) => m.i),
    gain: b.gain, by: b.by, coins: b.coins, grey: b.grey, cut: b.cut, stones: stonePay(run, { crushed: many, broke: stones(board, b.broke) }).gain,
  };
}
/** Is this the last block the player gets to place from this tray? */
const isLast = (f, slot) => slot < KEPT && (f.need <= 1 || f.tray.every((p, i) => !p || i === slot));

// ---------------------------------------------------------------- the tray

function draw(run) {
  const f = run.fight;
  if (!f.deck.length) f.deck = shuffled(run, bagOf(mapOf(run)));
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
let mirror = null; // everything lands twice: how a row of bits looks in the mirror, and whether up is down there too
const mirrors = {};
const mirrorOf = () => (mirrors[map.id] ||= { over: map.flips === 'half', bits: upTo(256).map((n) => bitsOf(upTo(map.w).filter((c) => n >> c & 1).map((c) => map.w - 1 - c))) });

/** Takes the full lines off a board of bits. Weak stones beside them go along, and where there was gum the square stays. */
function popBits(b, s, g) {
  const { bits: area, off } = map;
  const cols = b.reduce((all, row) => all & row, map.wide) & ~still[1];
  const full = b.map((row, n) => row === 255 && !(still[0] >> n & 1));
  if (!cols && !full.includes(true)) return false;
  for (let y = 0; y < map.h; y++) {
    const side = cols & area[y];
    s[y] &= ~((full[y - 1] ? area[y - 1] : 0) | (full[y + 1] ? area[y + 1] : 0) | (side << 1) | (side >> 1));
    const pops = full[y] ? 255 : cols;
    b[y] = (b[y] & ~pops) | (g[y] & pops) | off[y];
    g[y] &= ~pops;
  }
  return true;
}
/** Everyone who walks takes a step on a board of bits, and lines pop before it and after it, as in `march`. Returns who is left. */
function marchBits(b, s, t, g, men) {
  const bit = (i) => 1 << colOf(i);
  const there = (i) => (b[rowOf(i)] | s[rowOf(i)] | t[rowOf(i)]) & bit(i);
  const set = (i) => { const r = rowOf(i); b[r] |= bit(i); s[r] &= ~bit(i); t[r] &= ~bit(i); };
  const unset = (i) => { b[rowOf(i)] &= ~bit(i); };
  // A man whose line has popped is gone. The King goes as soon as one of his squares does.
  const alive = (list) => list.filter((m) => { const on = m.big ? throne(m.i) : [m.i]; if (on.every(there)) return true; on.forEach(unset); return false; });
  let left = alive(men.map((m) => ({ ...m })));
  walk(left, there, (m, to) => { for (const i of m.big ? throne(m.i) : [m.i]) unset(i); for (const i of m.big ? throne(to) : [to]) set(i); m.i = to; });
  if (left.length && popBits(b, s, g)) left = alive(left);
  return left;
}
/**
 * Can these shapes all be placed, one after another, in some order? The board comes as rows of bits: `blocks`, the stones
 * that are `weak` enough to break when a line pops beside them, the ones that are `hard`, and the squares with `gum`. Where
 * there is no board counts as a block that is always there. `men`: who walks on it, one step with every block.
 */
function allFit(blocks, weak, hard, gum, shapes, men) {
  for (let k = 0; k < (inOrder ? 1 : shapes.length); k++) {
    const { id, h, w, rows, big } = shapes[k];
    if (shapes.some((s, j) => j < k && s.id === id)) continue; // looked at already
    const rest = shapes.filter((_, j) => j !== k);
    for (let r = 0; r + h <= map.h; r++) {
      for (let c = 0; c + w <= map.w; c++) {
        if (--looks < 0) return false;
        let y = 0;
        while (y < h && !((rows[y] << c) & (big ? blocks[r + y] : blocks[r + y] | weak[r + y] | hard[r + y]))) y++;
        if (y < h) continue;
        if (!rest.length) return true;
        const [b, s, t, g] = [blocks.slice(), weak.slice(), hard.slice(), gum.slice()];
        for (y = 0; y < h; y++) { const bits = rows[y] << c; b[r + y] |= bits; s[r + y] &= ~bits; t[r + y] &= ~bits; }
        if (mirror) {
          for (y = 0; y < h; y++) {
            const at = mirror.over ? map.h - 1 - r - y : r + y;
            const bits = mirror.bits[rows[y] << c];
            if (big) { s[at] &= ~bits; t[at] &= ~bits; }
            b[at] |= bits & ~(s[at] | t[at]);
          }
        }
        popBits(b, s, g);
        if (allFit(b, s, t, g, rest, men.length ? marchBits(b, s, t, g, men) : men)) return true;
      }
    }
  }
  return false;
}
/** The squares of a board where this is so, as rows of bits. `solid`: and everywhere that there is no board. */
const rowsOf = (board, is) => map.rows.map((line) => line.reduce((n, i) => n | (board[i] && is(board[i]) ? 1 << colOf(i) : 0), 0));
const solid = (board, is) => rowsOf(board, is).map((row, r) => row | map.off[r]);
function fair(run, tray) {
  const { board, frozen, twice } = run.fight;
  looks = 60000;
  still = [bitsOf(frozen.rows), bitsOf(frozen.cols)];
  mirror = twice ? mirrorOf() : null;
  return allFit(solid(board, isSquare), rowsOf(board, (x) => isStone(x) && x.hp <= 1), rowsOf(board, (x) => isStone(x) && x.hp > 1), rowsOf(board, (x) => x.g), tray.map(({ s }) => ({ ...BITS[s], big: hammer(run, s) })), menOf(board));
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
  for (let tries = 0; tries < 44 && !fair(run, tray); tries++) {
    let k = 0;
    for (let i = 1; i < place; i++) if (SHAPES[tray[i].s].size > SHAPES[tray[k].s].size) k = i;
    if (tries < 14) { const [old] = tray.splice(k, 1, draw(run)); putBack(run, old); } else tray[k] = { s: tries < 28 ? pick(run, SMALL) : 'dot', c: tray[k].c };
  }
  while (tray.length < show) tray.push(draw(run));
  return show > place ? shuffled(run, tray) : tray;
}
/** Where this shape finishes the most lines at once, and how many: `{ s, n, r, c }`. */
function bestSpot(run, s) {
  const { h, w, cells } = SHAPES[s];
  const { board, frozen } = run.fight;
  const ripe = ripeOf(run.fight);
  const had = ripe.rows.length + ripe.cols.length;
  const best = { s, n: 0, r: 0, c: 0 };
  for (let r = 0; r + h <= map.h; r++) {
    for (let c = 0; c + w <= map.w; c++) {
      const big = hammer(run, s);
      if (!fits(board, s, r, c, big)) continue;
      const next = board.slice();
      const spots = cells.map(([y, x]) => at(r + y, c + x));
      for (const i of [...spots, ...twinOf(run, spots, big)]) next[i] = { c: 0 };
      const { rows, cols } = fullLines(next, frozen);
      const n = rows.length + cols.length - had;
      if (n > best.n) Object.assign(best, { n, r, c });
    }
  }
  return best;
}
/** How many lines can this shape finish at once? */
const pops = (run, s) => bestSpot(run, s).n;
/** The blocks of the bag that can finish a line, the best ones first. */
const poppers = (run) => shuffled(run, [...new Set(bagOf(map).map(({ s }) => s))]).map((s) => bestSpot(run, s)).filter(({ n }) => n).sort((a, b) => b.n - a.n);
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
  const { rows, cols } = fullLines(f.board, f.frozen);
  const me = run.crowns.find((x) => x.id === 'whiteglove');
  const { made } = me;
  me.made = made + pop(run, rows, cols, { big, color: c, size: cells.length, sides: sidesOf(f.board, cells) }, events, many).gain;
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
  events.push({ t: 'mark', what: phaseOf(run).what, marks: f.marks.map((m) => ({ ...m })), moves: [], reels: [] });
}
/** What the boss does with a new tray: he hides blocks, puts them in chains, or holds on to them. Never all of them. */
function meddle(run) {
  const f = run.fight;
  const { hide = 0, tie = 0, hold = 0 } = phaseOf(run).trick;
  const most = f.tray.length - 1;
  for (let k = 0; k < Math.min(hide + (has(run, 'blindfold') ? 1 : 0), most); k++) f.tray[f.tray.length - 1 - k].hid = true;
  if (hold) lineUp(run);
  for (let k = 0; k < Math.min(hold, most); k++) f.tray[f.tray.length - 1 - k].held = true;
  if (tie) for (const k of shuffled(run, f.tray.map((_, i) => i)).slice(0, Math.min(tie, most))) f.tray[k].tied = true;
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
  const room = map.cells.filter((i) => free(run.fight, i) && !taken.has(i));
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
const fills = (f, own) => { const { rows, cols } = ripeOf(f); return own.some((row, r) => row === 255 && !rows.includes(r)) || !!(own.reduce((all, row) => all & row, map.wide) & ~bitsOf(cols)); };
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
/** Where everything goes when one side of the board is slammed, as [from, to]. Slammed on the right, it all goes left. */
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
  const { rows, cols } = ripeOf(f);
  const held = cellsOf(rows, cols);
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
/** Guards who are still there when the next ones come turn to stone, and where the King stood there is a statue of him. */
function digIn(run, events, safe) {
  const f = run.fight;
  const spared = whole(f.board, safe);
  const late = map.cells.filter((i) => walks(f.board[i]) && !spared.includes(i));
  for (const i of late) f.board[i] = stoneOf(run);
  if (late.length) events.push({ t: 'dig', cells: late });
  return late.length;
}
/** Somebody is beaten at his own trick. He is knocked out for the next tray, and for what is left of this one. */
function knock(run, events) {
  const f = run.fight;
  if (f.phase !== 'play') return;
  callOff(f);
  f.knock = dealing ? 1 : 2;
  f.wait = Math.max(2, phaseOf(run).every);
  events.push({ t: 'knock' });
}
let dealing = false; // a new tray is on its way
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
  gold: (run, taken) => lots(single(run, taken), { gold: 1 }),
  bill: (run, taken) => lots(single(run, taken), { bill: 1 }),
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
  // Beside the slime that is there, or is about to be.
  ooze(run, taken) {
    const f = run.fight;
    const near = map.cells.filter((i) => free(f, i) && !taken.has(i) && map.beside[i].some((j) => f.board[j]?.s === 'slime' || taken.has(j)));
    return near.length ? lots([pick(run, near)]) : AIM.one(run, taken);
  },
  // The cat needs a place where all of him fits.
  nap(run, taken, { most }) {
    const f = run.fight;
    const fit = [PLACE.patches(), PLACE.slabs(), PLACE.clumps()].map((groups) => groups.filter((g) => g.length <= Math.max(4, most) && g.every((i) => free(f, i) && !taken.has(i)))).find((groups) => groups.length);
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
  grab(run, taken, { n }) {
    const f = run.fight;
    const all = yours(f, taken).filter((i) => f.board[i].c >= 0);
    const tones = [0, 1, 2, 3, 4].map((c) => all.filter((i) => f.board[i].c === c));
    const most = Math.max(...tones.map((t) => t.length));
    return most ? lots(shuffled(run, tones.find((t) => t.length === most)).slice(0, n)) : [];
  },
  // All of one bite are from the same line: the fullest.
  bite(run, taken, { memo }) {
    const f = run.fight;
    const ripe = ripeOf(f);
    memo.line ||= fullest(f.board, ripe.rows, ripe.cols, f.frozen);
    const spots = memo.line ? (memo.line.way === 'row' ? map.rows : map.cols)[memo.line.n].filter((i) => isSquare(f.board[i]) && !taken.has(i)) : [];
    return spots.length ? lots([pick(run, spots)]) : [];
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
  // A block of his own, where it is most in the way. On a crowded board it is a small one.
  play(run, taken, { most }) {
    const f = run.fight;
    const [b, stone] = [solid(f.board, Boolean), rowsOf(f.board, isStone)];
    const before = comfort(b, stone).all;
    const moves = ['q2', 't1', 't3', 'l1', 'j1', 's1', 'z2', 'h4', 'v4', 'c1', 'c3', 'h2', 'v2'].filter((s) => SHAPES[s].size <= Math.max(2, most) && (SHAPES[s].size > 3 || most < 4))
      .flatMap((s) => placesFor(SHAPES[s].cells, (i) => free(f, i) && !taken.has(i)).map((g) => ({ g, harm: before - comfort(plus(b, g), plus(stone, g)).all })));
    return moves.length ? lots(nasty(run, moves).g) : [];
  },
  // A block of Player 2: a bad place for it too, but its squares fill a line like any others.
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
  // A place with some of your squares in it, but not too many.
  foot(run, taken) {
    const f = run.fight;
    const rated = PLACE.patches().filter((g) => !g.some((i) => taken.has(i))).map((g) => ({ g, v: Math.abs(g.filter((i) => isSquare(f.board[i])).length - 4) + roll(run) * 1.4 })).sort((a, b) => a.v - b.v);
    return rated.length ? lots(rated[0].g) : [];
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
  spin: () => ({ k: 'spin' }),
  flip: () => ({ k: 'flip' }),
  floor: (run) => ({ k: 'floor', gaps: shuffled(run, upTo(map.w)).slice(0, 2).sort() }),
  push(run, moves) {
    const f = run.fight;
    const lanes = [['row', map.rows], ['col', map.cols]].flatMap(([way, lines]) => lines.map((line, n) => ({ way, n, v: line.filter((i) => isSquare(f.board[i])).length + roll(run) * 2.5 })))
      .filter(({ way, n }) => !moves.some((m) => m.k === 'push' && m.way === way && Math.abs(m.n - n) < 2)).sort((a, b) => b.v - a.v);
    const { way, n } = lanes[0];
    return { k: 'push', way, n, by: roll(run) < 0.5 ? 1 : -1 };
  },
  light: (run) => ({ k: 'light', ...lightsOf(run, run.fight.frozen) }),
  // The side that leaves the player the worst board.
  slam(run) {
    const { board } = run.fight;
    const sides = shuffled(run, ['left', 'right', 'top', 'bottom']).map((side) => {
      const falls = slide(board, side);
      const next = moved(board, falls);
      const { rows, cols } = fullLines(next);
      return { side, v: comfort(solid(next, Boolean), rowsOf(next, isStone)).all + 6 * (rows.length + cols.length) + (falls.length < 3 ? 99 : 0) };
    });
    return { k: 'slam', side: sides.reduce((a, x) => (x.v < a.v ? x : a)).side };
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

/** Which lines can't pop next: framed sides, all rows or all columns, or roads with a red light. `was`: the ones now. */
function lightsOf(run, was = FREE) {
  const { sides, rule, roads } = phaseOf(run).trick;
  if (rule) return was.cols.length ? { rows: upTo(map.h), cols: [] } : { rows: [], cols: upTo(map.w) };
  if (sides) {
    const all = [['rows', 0], ['cols', map.w - 1], ['rows', map.h - 1], ['cols', 0]];
    const old = all.filter(([k, n]) => was[k].includes(n));
    const fresh = shuffled(run, all.filter((s) => !old.includes(s)));
    const mine = [...fresh, ...shuffled(run, old)].slice(0, sides);
    return { rows: mine.filter(([k]) => k === 'rows').map(([, n]) => n), cols: mine.filter(([k]) => k === 'cols').map(([, n]) => n) };
  }
  if (roads) {
    const road = (old, many) => { const n = pick(run, upTo(many - 1).filter((k) => !old.includes(k) && !old.includes(k + 1))); return [n, n + 1]; };
    if (roads > 1) return { rows: road(was.rows, map.h), cols: road(was.cols, map.w) };
    return roll(run) < 0.5 ? { rows: road(was.rows, map.h), cols: [] } : { rows: [], cols: road(was.cols, map.w) };
  }
  return { rows: [], cols: [] };
}

/** A stone of whoever is fighting. `m`: the mark it comes from. */
function stoneOf(run, m = {}) {
  const { skin } = FIGHTS[actorOf(run)];
  const hp = rulesOf(run).tough;
  const s = m.gold ? 'gold' : m.bill ? 'bill' : skin;
  return { c: -1, k: 'stone', hp: m.gold ? hp + 1 : hp, ...(s ? { s } : {}), ...(m.gold ? { pay: 1 } : {}) };
}

/** Marks what comes next. On a crowded board there is less. */
function mark(run, events) {
  const f = run.fight;
  if (f.skip) { f.skip = false; events.push({ t: 'calm', why: 'skip' }); return; }

  const phase = phaseOf(run);
  const reels = shuffled(run, REELS).slice(0, phase.reels);
  const parts = phase.reels ? reels.flatMap((r) => partsOf(r.attack)) : phase.attack;
  const taken = new Set();
  const [marks, moves, memo] = [[], [], {}];
  let most = Math.floor(map.cells.filter((i) => free(f, i)).length / 4);
  parts.forEach((part, g) => {
    const kind = PARTS[part.way];
    if (kind === 'move') { const m = PLAN[part.way](run, moves, part); if (m) moves.push(m); return; }
    for (const m of AIM[part.way](run, taken, { n: part.n, nth: g, most, memo })) {
      if (kind === 'cover' && part.way !== 'nap' && part.way !== 'stretch' && --most < 0 && part.way !== 'play' && part.way !== 'p2') return;
      taken.add(m.i);
      marks.push({ ...m, g, way: part.way });
    }
  });
  if (!marks.length && !moves.length) return;
  f.marks = marks;
  f.moves = moves;
  events.push({ t: 'mark', what: phase.what, marks: marks.map((m) => ({ ...m })), moves: moves.map(({ tape, ...m }) => m), reels: reels.map((r) => r.id) });
}
/** One of the moves to come won't: the player has done what stops it. Returns which, for the screen. */
function foil(f, how) {
  const mine = (f.moves || []).filter((m) => STOP[m.k] === how && !m.off);
  for (const m of mine) m.off = true;
  return mine.map((m) => m.k);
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
  const { marks, bar } = f;
  const moves = f.moves || [];
  // A line that waits is as good as popped: nothing happens to it.
  const { rows, cols } = ripeOf(f);
  const safe = cellsOf(rows, cols);
  if (safe.length) { saved(f, safe); foil(f, 'pop'); }
  callOff(f);
  const late = digIn(run, events, safe);
  const [came, met] = [[], []];
  let drips = 0;
  let link = null;
  // What works as a whole: the cat's bed, a block of his own, a block he carries off. One square in the way, and that's that.
  const works = new Map();
  for (const m of marks) if (WHOLE.has(m.way) && !works.has(m.g)) works.set(m.g, marks.filter((x) => x.g === m.g).every((x) => (PARTS[x.way] === 'pop' ? !x.off && isSquare(f.board[x.i]) && free(f, x.to) : free(f, x.i))));
  for (const m of marks) {
    const kind = PARTS[m.way];
    const cell = f.board[m.i];
    if (works.get(m.g) === false) met.push(m);
    else if (kind === 'pop') {
      if (m.off || !isSquare(cell)) { met.push(m); continue; }
      came.push(m);
      if (m.way === 'gum') f.board[m.i] = { ...cell, g: 1 };
      else if (m.way === 'grab') f.board[m.i] = stoneOf(run);
      else { f.board[m.i] = null; if (m.way === 'lift') f.board[m.to] = cell; }
    } else if (kind === 'clear') {
      if (isSquare(cell) && !safe.includes(m.i)) { came.push(m); f.board[m.i] = stoneOf(run); }
    } else if (!free(f, m.i)) met.push(m);
    else {
      came.push(m);
      if (m.way === 'drip') drips++;
      else if (m.way === 'p2') f.board[m.i] = { c: -1, k: 'p2', n: f.no };
      else if (m.d) f.board[m.i] = { c: -1, k: 'guard', d: m.d, n: f.no };
      else if (m.way === 'take') { const me = run.crowns.find((x) => x.id === m.id); if (me) { me.away = m.i; f.board[m.i] = { c: -1, k: 'crown', id: m.id, n: f.no }; } }
      else if (m.way === 'nap' || m.way === 'stretch') { link ||= ++f.link; f.board[m.i] = { ...stoneOf(run), s: 'cat', w: link }; }
      else if (m.c != null) f.board[m.i] = { c: m.c, n: f.no };
      else f.board[m.i] = stoneOf(run, m);
    }
  }
  // A foot that comes down on nothing has been met too.
  const feet = [...new Set(marks.filter((m) => m.way === 'foot').map((m) => m.g))].filter((g) => !came.some((m) => m.g === g));
  for (const g of feet) met.push(marks.find((m) => m.g === g));
  const bills = came.filter((m) => m.bill).length;
  if (bills) f.prize = Math.max(0, f.prize - bills);
  const foiled = moves.filter((m) => STOP[m.k] && m.off).length;
  const perfect = marks.length + foiled > 0 && !came.length && !f.robbed && !moves.some((m) => STOP[m.k] && !m.off);
  f.robbed = false;
  // The nine squares of a nap, or of a shoe, are one thing to stop.
  const blocked = met.filter((m) => !WHOLE.has(m.way)).length + [...works.values()].filter((ok) => !ok).length + foiled;
  run.stats.stones += came.length;
  run.stats.blocked += blocked;
  events.push({ t: 'land', came, met, perfect, ...(bills ? { prize: f.prize } : {}) });
  const { knock: beaten } = foeOf(run);
  if (perfect && beaten && !late) knock(run, events); else if (perfect) hit(run, BLOCKED, events, 'blocked');
  const pay = stonePay(run, { blocked });
  hit(run, pay.gain, events, 'stones', pay.by);
  leak(run, drips * DRIP, events, came.filter((m) => m.way === 'drip').map((m) => m.i));
  if (f.ripe && moves.some((m) => !m.off && SHOVES.has(m.k))) pour(run, events);
  for (const m of moves) if (f.phase === 'play' && f.bar === bar && !m.off && !f.knock) MOVE[m.k](run, m, events);
  homing(run, events);
  settle(run, events);
}
/**
 * A crown that lies on the board is remembered by its square, and back on the shelf as soon as it isn't there any more.
 * And the King is all there, or he turns to stone.
 */
function homing(run, events, all = false) {
  const f = run.fight;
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
const SHOVES = new Set(['push', 'floor', 'slam', 'light', 'rew', 'tumble', 'king']);
/** How far a square slides from one side to the other. */
export const deep = ([i, to]) => Math.abs(colOf(i) - colOf(to));
/**
 * What happens on this board when it goes over to that side: how everything slides, which of the player's squares fall
 * far enough to turn to stone (those that fall the furthest come first), and how many of them can at the most. Of those
 * that fall equally far, it looks like chance who comes first, but it stays the same for the whole tray.
 */
export function tumbling(board, side, lot = 0) {
  const falls = slide(board, BACK[side]); // as if it was slammed on the other side
  const turn = (i) => ((i + 1) * 37 + lot * 23) % 67;
  const far = falls.filter((x) => deep(x) >= FAR && isSquare(board[x[0]]) && !board[x[0]].k).sort((a, b) => deep(b) - deep(a) || turn(a[0]) - turn(b[0]));
  return { falls, far, most: Math.floor(map.cells.filter((i) => !board[i]).length / 4) };
}
/** The squares that turn to stone if this board tumbles now, the way that was announced: what the player sees is what comes. */
export function doomed(board, { side, n, lot }) {
  const { far, most } = tumbling(board, side, lot);
  return far.slice(0, Math.min(n, most)).map(([i]) => i);
}
/** What a boss does to the whole board. */
const MOVE = {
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
    if (falls.length && !far.length && f.bar === bar && foeOf(run).knock) knock(run, events);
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
  spin(run, m, events) { turned(run, map.spins); events.push({ t: 'spin', way: map.spins }); },
  flip(run, m, events) { turned(run, map.flips); events.push({ t: 'flip', way: map.flips }); },
  push(run, { way, n, by }, events) {
    const { board } = run.fight;
    const lane = lineOf(way, n);
    if (by < 0) lane.reverse();
    const was = lane.map((i) => board[i]);
    lane.forEach((i, k) => { board[i] = k ? was[k - 1] : null; });
    events.push({ t: 'push', way, n, by, lane, lost: was[was.length - 1] });
  },
  // Every column moves up a square, and new ones come in below.
  floor(run, { gaps }, events) {
    const f = run.fight;
    const was = f.board;
    const lost = upTo(map.w).filter((c) => was[map.cols[c][0]]);
    f.board = was.slice();
    map.cols.forEach((line, c) => line.forEach((i, k) => { f.board[i] = k + 1 < line.length ? was[line[k + 1]] : gaps.includes(c) ? null : { c: -1, n: f.no, s: 'floor' }; }));
    events.push({ t: 'floor', gaps, lost });
  },
  slam(run, { side }, events) {
    const f = run.fight;
    const falls = slide(f.board, side);
    f.board = moved(f.board, falls);
    events.push({ t: 'slam', side, falls });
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
    const { rows, cols } = fullLines(f.board, f.frozen);
    const n = rows.length + cols.length;
    if (!n) f.ripe = 0;
    if (!n || (f.ripe && n === 1)) return;
    pop(run, rows, cols, {}, events);
  }
}
/** The line that waits has waited long enough. */
function pour(run, events) { run.fight.ripe = 0; settle(run, events); }

// ---------------------------------------------------------------- the bar

/** All stones are gone, and so is everyone who walks on the board. */
const crumble = (f) => { const gone = map.cells.filter((i) => isStone(f.board[i]) || walks(f.board[i])); for (const i of gone) f.board[i] = null; return gone; };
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
  const { deep, twice } = phaseOf(run).trick;
  if (!!deep !== !!f.deep) { f.deep = !!deep; events.push({ t: 'deep', on: !!deep }); }
  f.twice = !!twice;
  const was = f.frozen;
  f.frozen = lightsOf(run);
  if (was.rows.length + was.cols.length + f.frozen.rows.length + f.frozen.cols.length) events.push({ t: 'freeze', ...f.frozen });
}

/** A fight that was saved before 3.2 goes on by the rules of today. */
export function mend(run) {
  const f = run.fight;
  if (f?.phase !== 'play' || f.knock != null) return run;
  const { attack, trick } = phaseOf(run);
  f.knock = 0;
  f.twice = !!trick.twice;
  // What he doesn't do any more doesn't come. His next attack is announced with the next tray.
  const coming = [...(f.marks || []).map((m) => m.way), ...(f.moves || []).map((m) => m.k)];
  if (coming.some((way) => !attack.some((part) => part.way === way))) { callOff(f); f.wait = 1; }
  return run;
}

let broken = false; // this move has broken a bar: whatever else it pays, the next one doesn't break too
/** Points for the bar. What is left over goes to the next bar, but never enough to break that one too. */
function hit(run, gain, events, from, by = []) {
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
  events.push({ t: 'hit', gain, from, by, was, bar: f.bar, left: f.left });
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
  // Whoever gets past a champion in his game has a heart back, as after any boss.
  if (phases[f.bar - 1].who && run.hearts < heartsOf(run)) { run.hearts++; events.push({ t: 'heal', hearts: run.hearts }); }
}
/** A part of the bar runs out again. */
function leak(run, share, events, cells = [], from = 'drip') {
  const f = run.fight;
  if (f.phase !== 'play' || share <= 0) return;
  const { size } = phaseOf(run);
  const was = f.left;
  f.left = Math.min(size, f.left + Math.round(size * share));
  events.push({ t: 'leak', cells, from, was, bar: f.bar, left: f.left });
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
function earn(run, coins, events, cells = [], from = 'gold') {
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
    f.ripe = 0;
  }
  const b = burst(run, board, rows, cols, how);
  for (const me of run.crowns) me.made += b.gain - without(me.id, () => burst(run, board, rows, cols, how)).gain;
  f.combo++;
  f.again = (f.again || 0) + 1;
  f.lamps = lampsOf(run);
  f.dry = 0;
  f.armed = f.double = f.midas = false;
  const many = stones(board, b.broke);
  const gold = b.broke.filter((i) => board[i].pay);
  const men = b.men.map((i) => [i, board[i].k]);
  const safe = saved(f, b.gone);
  for (const i of b.gone) board[i] = null;
  for (const i of b.freed) { const { g, ...cell } = board[i]; board[i] = cell; }
  for (const i of b.cracked) board[i] = { ...board[i], hp: board[i].hp - 1 };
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
    ...(b.grey ? { grey: b.grey, cut: b.cut } : {}), ...(b.outer ? { outer: b.outer } : {}), ...(f.knock ? { knock: true } : {}), foiled: foil(f, 'pop'),
  });
  if (dice) events.push({ t: 'roll', k: run.crowns.indexOf(dice), up: dice.up });
  if (n >= 2 && has(run, 'skeletonkey')) { f.swaps += N.key; helped(run, events, 'skeletonkey', { swaps: f.swaps }); }
  homing(run, events);
  earn(run, gold.length, events, gold);
  earn(run, b.coins, events, b.lines, 'midas');
  if (n >= map.prize?.lines) earn(run, map.prize.coins, events, b.lines, 'prize');
  if (n >= 2) grow(run, events, 'trophy');
  grow(run, events, 'piledriver', crushed);
  unlock(run, events, shut(f, (p) => p.tied), 'pop');
  const { bar } = f;
  hit(run, b.gain, events, 'pop', b.by);
  const pay = stonePay(run, { crushed, broke: many });
  hit(run, pay.gain, events, 'stones', pay.by);
  strike(run, events, men, bar);
  if (f.board !== board) return b; // that was the last of this board
  if (f.board.every((cell) => !cell)) run.stats.sweeps++;
  if (f.phase === 'play' && f.board.every((cell) => !cell)) { events.push({ t: 'sweep' }); hit(run, SWEEP, events, 'sweep'); }
  const every = setOf(run, 'streak', T.bonus);
  if (f.phase === 'play' && every && f.combo % every === 0) {
    const piece = { ...toned(run, { s: 'dot', c: color(run) }), bonus: 1 };
    (f.kept ||= []).push(piece);
    events.push({ t: 'bonus', slot: KEPT + f.kept.length - 1, piece: { ...piece } });
  }
  return b;
}

/** Some of the King's guards were in the line that popped, or he was himself: `[square, who]`. The last one down, and he is beaten. */
function strike(run, events, men, bar) {
  const f = run.fight;
  if (!men.length) return;
  const king = men.some(([, who]) => who === 'king');
  const guards = men.filter(([, who]) => who === 'guard').length;
  run.stats.blocked += guards + (king ? 1 : 0);
  if (f.phase !== 'play') return;
  const gain = STRIKE * guards + (king ? KING : 0);
  events.push({ t: 'strike', men, guards, king, gain });
  hit(run, gain, events, 'strike');
  if (f.phase === 'play' && f.bar === bar && foeOf(run).knock && !f.board.some(walks)) knock(run, events);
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
  if (!small && f.no > 1) {
    for (const p of f.tray) if (p) putBack(run, p); // a Crystal Ball's blocks that nobody used
    f.tray = [];
    // What a new tray is worth with these crowns, whatever has popped.
    const pays = (id, add) => { if (has(run, id)) hit(run, add, events, 'tray', [{ k: run.crowns.findIndex((me) => me.id === id), id, add }]); };
    pays('lunchbox', N.lunch);
    pays('wateringcan', Math.round((phaseOf(run).size * N.can) / 100));
    if (f.phase === 'play') settle(run, events); // that can break a bar, and set free a full line that was held back
    if (f.phase === 'play' && f.marks) land(run, events);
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
    if (f.phase !== 'play') return;
  }
  if (stepOf(run)) { follow(run, events); return; }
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
  f.calm = (f.calm || 0) + 1;
  if (!small) meddle(run);
  events.push({ t: 'deal', tray: f.tray.map((p) => ({ ...p })), need: f.need, small, no: f.no, ...(back && !small ? { back: true } : {}) });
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
  f.tray[slot] = { ...f.tray[slot], s: to.s };
  events.push({ t: 'squeeze', slot, was, piece: { ...f.tray[slot] } });
  return true;
}
/** Is there something in the player's hands that can make room? */
export const helpers = (run) => run.boosters.flatMap((id, k) => (RESCUE.has(id) && canUse(run, id) ? [k] : []));

/** Nothing fits: a swap or a booster can help. Without them a heart is gone. */
function check(run, events) {
  const f = run.fight;
  if (f.phase !== 'play') return;
  loosen(run, events);
  if (!stuck(run)) return;
  if (f.ripe) { pour(run, events); check(run, events); return; } // the line that waits makes room
  if (squeeze(run, events)) return;
  if (f.swaps > 0) unbin(run, events); // nobody loses a heart over a button he threw away
  const swaps = f.swaps > 0 && map.cells.some((i) => free(f, i)); // on a board with no free square at all it can't
  const pocket = pocketHelps(run);
  if (swaps || pocket || helpers(run).length) { events.push({ t: 'tight', swaps, pocket, boosters: helpers(run).length > 0 }); return; }
  lose(run, events);
}
/** A heart is gone, the stones crumble, lines that were held back pop, and three small blocks come. */
function lose(run, events) {
  const f = run.fight;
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
  const { frozen, bar } = f;
  callOff(f);
  unfog(run, events);
  thaw(run, events);
  if (f.phase !== 'play') return;
  if (f.bar === bar && frozen.rows.length + frozen.cols.length) { f.frozen = frozen; events.push({ t: 'freeze', ...frozen }); }
  reset(run);
  deal(run, events, true);
}
/** The player would rather lose a heart than use what is left. */
export function giveUp(run) {
  look(run);
  if (run.fight?.phase !== 'play' || !stuck(run)) return null;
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
  const ways = (s) => { let n = 0; for (let r = 0; r < map.h; r++) for (let c = 0; c < map.w; c++) if (fits(f.board, s, r, c, hammer(run, s))) n++; return n; };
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
  const big = piece && hammer(run, piece.s);
  if (!open(piece || null) || !fits(f.board, piece.s, r, c, big)) return null;
  const step = stepOf(run);
  if (step && (r !== step.at[0] || c !== step.at[1])) return null;
  broken = false;
  f.asks = false;
  const events = [];
  const was = waited(f);
  const wanted = f.marks ? f.tray.findIndex((p) => p?.want) : -1;
  const cells = SHAPES[piece.s].cells.map(([y, x]) => at(r + y, c + x));
  const twin = twinOf(run, cells, big);
  const own = twin.length ? [...cells, ...twin] : cells;
  const crushed = underneath(run, f.board, own, big);
  const many = stones(f.board, crushed);
  const gold = crushed.filter((i) => f.board[i].pay);
  const last = isLast(f, slot);
  const rew = f.moves?.find((m) => m.k === 'rew'); // while his tape runs, each block is noted
  for (const i of crushed) f.board[i] = null;
  for (const i of own) f.board[i] = { c: piece.c, n: f.no, ...(rew ? { b: run.stats.blocks } : {}) };
  if (slot >= KEPT) f.kept.splice(slot - KEPT, 1); else { f.tray[slot] = null; f.need--; }
  rew?.tape.push({ s: piece.s, c: piece.c, ...(piece.was == null ? {} : { was: piece.was }), b: run.stats.blocks });
  run.stats.blocks++;
  run.stats.crushed += many;
  events.push({ t: 'place', slot, cells, twin, color: piece.c, crushed, covered: (f.marks || []).filter((m) => PARTS[m.way] === 'cover' && own.includes(m.i)).map((m) => m.i) });
  earn(run, gold.length, events, gold);
  if (wanted === slot) outwit(run, events, slot);

  const { rows, cols } = fullLines(f.board, f.frozen);
  const how = { big, last, color: piece.c, size: cells.length, sides: sidesOf(f.board, cells), own, crushed };
  const left = waitOf(run, f.board, rows, cols, how, was);
  if (rows.length + cols.length && !left) { pop(run, rows, cols, how, events, many); settle(run, events); } else {
    f.ripe = left;
    const { cells: near, more } = blast(run, f.board, crushed, [...own, ...cellsOf(rows, cols)]);
    const blown = whole(f.board, near); // one square of the King, and all of him goes
    const broke = stones(f.board, more);
    if (blown.length + more.length) {
      const coins = more.filter((i) => f.board[i].pay);
      const men = blown.filter((i) => walks(f.board[i])).map((i) => [i, f.board[i].k]);
      const { bar } = f;
      const safe = saved(f, blown);
      for (const i of [...blown, ...more]) f.board[i] = null;
      events.push({ t: 'blast', from: crushed, blown, broke: more, saved: safe });
      earn(run, coins.length, events, coins);
      hit(run, T.boom * blown.length, events, 'boom');
      strike(run, events, men, bar);
    }
    grow(run, events, 'piledriver', many);
    const pay = stonePay(run, { crushed: many, broke });
    hit(run, pay.gain, events, 'stones', pay.by);
    f.dry++;
    if (left) events.push({ t: 'ripe', rows, cols, left, first: !was });
    else if (f.phase === 'play' && f.combo && brim(run)) events.push({ t: 'steady', lamps: f.lamps });
    else if (f.phase === 'play' && f.combo) {
      f.lamps--;
      if (f.lamps > 0) events.push({ t: 'miss', lamps: f.lamps });
      else if (has(run, 'slinky')) { f.lamps = lampsOf(run); helped(run, events, 'slinky', { lamps: f.lamps }); } else cool(run, events);
    }
  }
  homing(run, events); // a block with a hammer can land on anything
  if (f.phase === 'play' && wanted >= 0 && wanted !== slot && f.marks && f.tray[wanted]?.want) (f.tray[wanted].want === 'trade' ? change : snatch)(run, events, wanted);
  if (f.phase === 'play') { const [k] = shut(f, (p) => p.hid || p.held); if (k != null) unlock(run, events, [k], 'next'); }
  if (f.phase === 'play') march(run, events);
  if (f.phase === 'play' && f.need <= 0) deal(run, events);
  check(run, events);
  return events;
}

/** Trades a block of the tray for another one from the bag: one that fits, if there is any. */
export function swap(run, slot) {
  look(run);
  const f = run.fight;
  const old = f?.phase === 'play' && f.swaps > 0 && !f.binned && f.tray[slot];
  if (!old) return null;
  broken = false;
  f.swaps--;
  f.used++;
  f.armed = true;
  f.calm = 0;
  run.stats.swaps++;
  const events = [];
  let piece = draw(run);
  for (let tries = 0; tries < 40 && (piece.s === old.s || !canGo(run, piece.s)); tries++) { putBack(run, piece); piece = draw(run); }
  if (!canGo(run, piece.s)) piece = { s: 'dot', c: piece.c };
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
  const old = f?.phase === 'play' && maySpin(run, slot) && blockAt(f, slot);
  if (!open(old || null)) return null;
  if (!old.spun) f.spun++;
  const piece = { ...old, s: SHAPES[old.s].turned, spun: 1 };
  if (slot >= KEPT) f.kept[slot - KEPT] = piece; else f.tray[slot] = piece;
  return [{ t: 'turn', slot, piece: { ...piece } }];
}

// ---------------------------------------------------------------- what the tricks of the builds let a player do

/** Puts a block of the tray in a pocket, to use it whenever the player likes. `to`: the one in a pocket that comes out for it. */
export function stash(run, slot, to = null) {
  look(run);
  const f = run.fight;
  const piece = f?.phase === 'play' && slot < KEPT ? f.tray[slot] : null;
  const other = to == null ? null : f?.kept?.[to - KEPT];
  if (!open(piece) || stepOf(run) || (to == null ? !pocketRoom(run) : !other?.pocket)) return null;
  broken = false;
  f.asks = false;
  const plain = ({ want, spun, pocket, ...p }) => p;
  const events = [];
  if (other) { f.kept[to - KEPT] = { ...plain(piece), pocket: 1 }; f.tray[slot] = plain(other); } else { (f.kept ||= []).push({ ...plain(piece), pocket: 1 }); f.tray[slot] = null; f.need--; }
  events.push({ t: 'stash', slot, to: other ? to : KEPT + f.kept.length - 1, piece: { ...plain(piece) }, back: other ? { ...f.tray[slot] } : null });
  if (piece.want && f.marks) outwit(run, events, slot, false);
  if (!other) { const [k] = shut(f, (p) => p.hid || p.held); if (k != null) unlock(run, events, [k], 'next'); }
  if (f.need <= 0) deal(run, events);
  check(run, events);
  return events;
}
/** The player doesn't want to wait for a second line: the full one pops now. */
export function release(run) {
  look(run);
  if (run.fight?.phase !== 'play' || !waited(run.fight)) return null;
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
  if (f?.phase !== 'play') return false;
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
    case 'wand': { const ripe = ripeOf(f); return !!fullest(board, ripe.rows, ripe.cols, f.frozen); }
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
const towers = (run) => LIST.filter((d) => d.rar === 2 && !run.crowns.some((me) => me.id === d.id) && useful(run, d.id));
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
    f.tray = f.tray.map((p) => p && { ...p, s: 'dot', want: undefined });
    events.push({ t: 'tray', id: 'shrink', tray: f.tray.map((p) => p && { ...p }), need: f.need });
  },
  wand(run, spot, events) {
    const ripe = ripeOf(run.fight);
    const line = fullest(run.fight.board, ripe.rows, ripe.cols, run.fight.frozen);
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
  if (men && f.phase === 'play' && f.bar === bar && !f.knock && foeOf(run).knock && !f.board.some(walks)) knock(run, events); // that was the last guard
  if (f.phase === 'play' && f.need <= 0) deal(run, events);
  check(run, events);
  return events;
}

// ---------------------------------------------------------------- a run

/**
 * A new run. `fights`: which ones, by name; without them it gets a line-up of its own. `crowns`: the ones it starts with.
 * `token`: how hard it is, 1 to 5. Without one it has a `level`, as runs did before there were tokens. `locked`: crowns
 * this player hasn't earned yet, which never turn up.
 */
export function newRun({ seed, fights = null, seen = [], hearts, map: on = 'classic', token = 0, level = 'normal', crowns = [], locked = [] } = {}) {
  const run = {
    v: 6, seed, map: on, ...(token ? { token } : { level }), rng: seedOf(String(seed)), fights: [], n: 0, hearts: 0, crowns: crowns.map(fresh), coins: 0, fight: null, shop: null, gift: null,
    patterns: levelOne(), powers: {}, boosters: [], ticket: null, shown: [], hold: null, locked,
    stats: { blocks: 0, lines: 0, pops: 0, points: 0, best: 0, most: 0, combo: 0, lost: 0, stones: 0, blocked: 0, crushed: 0, swaps: 0, boosters: 0, sweeps: 0, packs: 0 },
  };
  if (mapOf(run).proto) run.acts = shuffled(run, CHAMPS).slice(0, 4); // whose moves he will borrow
  run.fights = fights ? fights.map((x) => (typeof x === 'string' ? alone(x) : { ...x })) : lineup(run, seen);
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
