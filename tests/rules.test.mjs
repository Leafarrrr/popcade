// The rules, checked one by one. Run it with node. With `1/3` it does every third test only, so three can run side by side.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as G from '../js/rules.js';
import { SHAPES } from '../js/shapes.js';
import * as M from '../js/market.js';
import * as B from './bot.mjs';

let good = 0;
let nth = 0;
const [part, parts] = (process.argv[2] || '1/1').split('/').map(Number);
const bad = [];
function test(name, fn) { if (nth++ % parts !== part - 1) return; try { fn(); good++; } catch (e) { bad.push(`${name}\n    ${String(e.message).split('\n').slice(0, 6).join('\n    ')}`); } }
const all = (ev, t) => ev.filter((e) => e.t === t);
const one = (ev, t) => { const l = all(ev, t); assert.equal(l.length, 1, `one ${t}, not ${l.length}`); return l[0]; };

const THINGS = { o: { k: 'stone', hp: 1 }, O: { k: 'stone', hp: 2 }, S: { k: 'speedy' }, $: { k: 'stone', hp: 3, s: 'safe', w: 99 } };
/** A fight on a board drawn as text: a number is a color, o a stone, O a hard one, S is Speedy, and $ a safe. */
function set(lines, { fight = 'hail', tray = 'dot dot dot', level = 'normal', crowns = '', map, ...rest } = {}) {
  const run = G.newRun({ seed: 'test', fights: [fight], level, crowns: crowns ? crowns.split(' ') : [], ...(map ? { map } : {}) });
  G.start(run);
  const f = run.fight;
  f.board = lines.flatMap((l) => [...l].map((ch) => (ch === '.' ? null : THINGS[ch] ? { c: -1, ...THINGS[ch] } : { c: Number(ch) })));
  if (f.board.some(G.isSafe)) f.vault = { cells: f.board.flatMap((x, i) => (G.isSafe(x) ? [i] : [])), n: 3 };
  f.tray = tray.split(' ').map((s) => (s === '-' ? null : { s, c: 0 }));
  f.need = Math.min(f.need, f.tray.filter(Boolean).length);
  f.marks = f.tax = null;
  f.wait = 9;
  for (const [k, v] of Object.entries(rest)) if (k in f) f[k] = v; else run[k] = v;
  return run;
}
const E = '........';
const size = (id, bar = 0) => G.phaseOf(G.newRun({ seed: 'size', fights: [id] , level: 'normal' }).fights && { ...G.newRun({ seed: 'size', fights: [id] }), fight: { id, bar } }, bar).size;
const text = (run) => Array.from({ length: 8 }, (_, r) => run.fight.board.slice(r * 8, r * 8 + 8).map((x) => (!x ? '.' : G.isSafe(x) ? '$' : x.k === 'speedy' ? 'S' : x.k ? (x.hp > 1 ? 'O' : 'o') : x.c)).join(''));

// ---- lines
test('a block lies where it is put', () => { const run = set([E, E, E, E, E, E, E, E], { tray: 'q2 dot dot' }); const ev = G.place(run, 0, 2, 3); assert.deepEqual(one(ev, 'place').cells, [19, 20, 27, 28]); assert.equal(all(ev, 'pop').length, 0); assert.equal(run.fight.tray[0], null); });
test('a block never goes over the edge or on another block', () => { const run = set(['1.......', E, E, E, E, E, E, E], { tray: 'q2 dot dot' }); assert.equal(G.place(run, 0, 0, 0), null); assert.equal(G.place(run, 0, 7, 0), null); assert.equal(G.place(run, 0, -1, 3), null); assert.equal(G.place(run, 0, 0, 7), null); assert.equal(run.stats.blocks, 0); });
test('a full row pops and pays 100', () => { const run = set([E, E, E, E, E, E, '1.......', '.1111111'], {}); const ev = G.place(run, 0, 7, 0); const p = one(ev, 'pop'); assert.deepEqual([p.n, p.gain, p.combo, p.times], [1, 100, 1, 1]); assert.deepEqual(p.rows, [7]); assert.equal(run.fight.left, size('hail') - 100); assert.equal(text(run)[7], E); assert.equal(text(run)[6], '1.......'); });
test('a row and a column at once pay 250', () => { const run = set(['2.......', '2.......', '2.......', '2.......', '2.......', '2.......', '2......3', '.1111111'], {}); const p = one(G.place(run, 0, 7, 0), 'pop'); assert.deepEqual([p.n, p.gain], [2, 250]); assert.equal(p.cells.length, 15); });
test('five lines at once pay ten single ones', () => { const run = set(['.1111111', '.1111111', '.1111111', '.1111111', '.1111111', E, E, '......2.'], { tray: 'v5 dot dot' }); const p = one(G.place(run, 0, 0, 0), 'pop'); assert.deepEqual([p.n, p.gain], [5, 10 * G.PAY[1]]); });
test('six lines pay a little more than five', () => { assert.equal(G.linesPay(6), 1300); });
test('an empty board pays 300 more', () => { const run = set([E, E, E, E, E, E, E, '.1111111'], {}); const ev = G.place(run, 0, 7, 0); one(ev, 'sweep'); assert.equal(run.fight.left, size('hail') - 100 - 300); });
test('the preview says what will happen', () => { const run = set([E, E, E, E, E, E, '..o.....', '.1111111'], { combo: 2, lamps: 3 }); const p = G.preview(run, 0, 7, 0); assert.deepEqual([p.rows, p.cols, p.breaks, p.gain], [[7], [], [50], 140]); assert.equal(text(run)[7], '.1111111'); });

// ---- stones
test('a stone stops its row and its column', () => { const run = set([E, E, E, E, E, E, E, '.1111o11'], {}); const ev = G.place(run, 0, 7, 0); assert.equal(all(ev, 'pop').length, 0); assert.equal(text(run)[7], '01111o11'); });
test('a line popped right beside a stone breaks it', () => { const run = set([E, E, E, E, '3.......', 'o.......', '...o....', '.1111111'], {}); const p = one(G.place(run, 0, 7, 0), 'pop'); assert.deepEqual(p.broke, [51]); assert.equal(text(run)[5], 'o.......'); assert.equal(text(run)[6], E); });
test('a hard stone cracks first, then breaks', () => {
  const run = set([E, E, E, E, E, '.2222222', '...O....', '.1111111'], {});
  let p = one(G.place(run, 0, 7, 0), 'pop');
  assert.deepEqual([p.broke, p.cracked], [[], [51]]);
  assert.equal(text(run)[6], '...o....');
  p = one(G.place(run, 1, 5, 0), 'pop');
  assert.deepEqual([p.broke, p.cracked], [[51], []]);
});
test('a big block crushes stones, a small one cannot lie on them', () => { const run = set(['oO......', '........', E, E, E, E, E, '3.......'], { tray: 'q3 q2 dot' }); assert.equal(G.place(run, 1, 0, 0), null); const e = one(G.place(run, 0, 0, 0), 'place'); assert.deepEqual(e.crushed, [0, 1]); assert.equal(text(run)[0], '000.....'); });
test('which blocks are big', () => { assert.deepEqual(['q3', 'h5', 'r23', 'b1', 'q2', 'h4', 't1'].map((s) => G.hammer({ crowns: [] }, s)), [true, true, true, true, false, false, false]); });

// ---- the combo
test('each pop in a row pays more', () => { assert.deepEqual([1, 2, 3, 4, 6, 11, 40].map((n) => G.timesOf({ crowns: [] }, n)), [1, 1.2, 1.4, 1.6, 2, 3, 3]); });
test('the combo survives two blocks that pop nothing, and not a third', () => {
  const run = set([E, E, E, E, E, E, '1.......', '.1111111'], { tray: 'dot dot dot' });
  G.place(run, 0, 7, 0);
  assert.deepEqual([run.fight.combo, run.fight.lamps], [1, 3]);
  assert.equal(one(G.place(run, 1, 0, 0), 'miss').lamps, 2);
  assert.equal(one(G.place(run, 2, 0, 2), 'miss').lamps, 1);
  run.fight.tray = [{ s: 'dot', c: 0 }, { s: 'dot', c: 0 }, null];
  assert.equal(one(G.place(run, 0, 0, 4), 'cold').combo, 1);
  assert.deepEqual([run.fight.combo, run.fight.lamps], [0, 0]);
});
test('a pop lights all three lamps again', () => { const run = set([E, E, E, E, E, E, '1.......', '.1111111'], { combo: 4, lamps: 1 }); const p = one(G.place(run, 0, 7, 0), 'pop'); assert.deepEqual([p.combo, p.times, p.gain, run.fight.lamps], [5, 1.8, 180, 3]); });

// ---- attacks
test('marks come one tray before the stones, every few trays', () => {
  const run = G.newRun({ seed: 'marks', fights: ['hail'] }); const ev = G.start(run); assert.equal(all(ev, 'mark').length, 0);
  const seen = []; const rand = B.dice('marks'); const { every } = G.phaseOf(run);
  while (run.fight.phase === 'play' && run.fight.no < 8) { const m = B.plan(run, 'careful', rand); for (const e of G.place(run, m.slot, m.r, m.c)) if (e.t === 'mark' || e.t === 'land') seen.push([e.t, run.fight.no]); }
  const marks = seen.filter(([k]) => k === 'mark').map(([, n]) => n); assert.ok(marks.length >= 2); marks.forEach((n, k) => assert.equal(n, Math.max(2, every - 1) + k * every)); assert.deepEqual(seen.filter(([k]) => k === 'land').map(([, n]) => n), marks.map((n) => n + 1).filter((n) => n <= run.fight.no));
});
test('a covered mark is met, the others land', () => { const run = set(['.1......', E, E, E, E, E, E, E], { tray: 'dot - -', marks: [{ i: 0, g: 0, way: 'one' }, { i: 9, g: 1, way: 'one' }], moves: [] }); const ev = G.place(run, 0, 0, 0); assert.deepEqual(one(ev, 'place').covered, [0]); const l = one(ev, 'land'); assert.deepEqual([l.met.map((m) => m.i), l.came.map((m) => m.i), l.perfect], [[0], [9], false]); assert.equal(text(run)[1][1], 'o'); assert.equal(run.stats.blocked, 1); });
test('a square covered and popped again before they land is open', () => { const run = set([E, E, E, E, E, E, '3.......', '.1111111'], { tray: 'dot dot -', marks: [{ i: 56, g: 0, way: 'one' }], moves: [] }); G.place(run, 0, 7, 0); const l = one(G.place(run, 1, 0, 0), 'land'); assert.equal(l.came.length, 1); });
test('all marks covered pays 200', () => { const run = set([E, E, E, E, E, E, E, E], { tray: 'dot - -', marks: [{ i: 0, g: 0, way: 'one' }] }); const ev = G.place(run, 0, 0, 0); assert.equal(one(ev, 'land').perfect, true); assert.equal(one(ev, 'hit').from, 'blocked'); assert.equal(run.fight.left, size('hail') - 200); });
for (const level of ['easy', 'normal', 'hard']) for (const half of [0, 1]) test(`marks for falling things lie on free squares, on a quarter of them at most, and marks to pop lie on squares (${level}, half ${half + 1})`, () => {
  for (const fight of Object.keys(G.FIGHTS)) for (let k = half; k < 4; k += 2) {
    const run = G.newRun({ seed: `m${k}`, fights: [fight], level }); const rand = B.dice(`m${k}`); G.start(run);
    B.fight(run, 'casual', rand, (ev) => { for (const e of all(ev, 'mark')) {
      const free = run.fight.board.filter((x) => !x).length; const kind = (k2) => e.marks.filter((m) => G.PARTS[m.way] === k2);
      const whole = e.marks.some((m) => m.way === 'nap' || m.way === 'stretch'); assert.ok(whole || kind('cover').length * 4 <= free, `${fight} ${kind('cover').length} of ${free}`); assert.equal(new Set(e.marks.map((m) => m.i)).size, e.marks.length);
      for (const m of kind('cover')) assert.equal(run.fight.board[m.i], null); for (const m of kind('pop')) assert.ok(run.fight.board[m.i] && !run.fight.board[m.i].k);
    } });
  }
});

// ---- the bar
test('a full bar wins the level', () => { const run = set([E, E, E, E, E, E, '1.......', '.1111111'], { left: 80 }); const ev = G.place(run, 0, 7, 0); one(ev, 'won'); assert.equal(run.fight.phase, 'won'); assert.equal(all(ev, 'deal').length, 0); });
test('points left over go to the next bar', () => { const run = set([E, E, E, E, E, E, '1.......', '.1111111'], { fight: 'blockhead', left: 60 }); const ev = G.place(run, 0, 7, 0); assert.deepEqual([one(ev, 'bar').bar, run.fight.bar, run.fight.left], [1, 1, size('blockhead', 1) - 40]); });
test('one pop never breaks two bars', () => { const run = set(['.1111111', '.1111111', '.1111111', '.1111111', '.1111111', E, E, '......2.'], { fight: 'blockhead', tray: 'v5 dot dot', left: 10, combo: 12, lamps: 3 }); const ev = G.place(run, 0, 0, 0); assert.equal(one(ev, 'pop').gain, 3000); assert.equal(all(ev, 'bar').length, 1); const { size: s } = G.phaseOf(run); assert.equal(run.fight.left, Math.max(s / 10, s - 2990)); });
test('a broken bar crumbles the stones and calls off the marks', () => { const run = set(['oo......', E, E, E, E, E, '1.......', '.1111111'], { fight: 'blockhead', left: 60, marks: [{ i: 30, g: 0, way: 'clump' }] }); const e = one(G.place(run, 0, 7, 0), 'bar'); assert.deepEqual(e.stones, [0, 1]); assert.equal(run.fight.marks, null); assert.equal(run.fight.wait, 2); });
const barsOf = (id) => G.FIGHTS[id].phases.length;
test('levels have 1 bar, bosses 3 and champions 5', () => { for (const f of Object.values(G.FIGHTS)) assert.equal(barsOf(f.id), f.last ? 5 : f.boss ? 3 : 1, f.id); assert.deepEqual([G.BOSSES[1].length, G.BOSSES[2].length, G.CHAMPS.length], [7, 10, 8]); for (const id of [...G.BOSSES[1], ...G.BOSSES[2], ...G.CHAMPS]) assert.ok(G.FIGHTS[id].boss, id); });
test('a beaten boss gives one heart back, never a fourth', () => { let run = set([E, E, E, E, E, E, '1.......', '.1111111'], { fight: 'blockhead', bar: 2, left: 60, hearts: 1 }); let w = one(G.place(run, 0, 7, 0), 'won'); assert.deepEqual([w.healed, w.hearts, run.hearts], [true, 2, 2]); run = set([E, E, E, E, E, E, '1.......', '.1111111'], { fight: 'blockhead', bar: 2, left: 60 }); w = one(G.place(run, 0, 7, 0), 'won'); assert.deepEqual([w.healed, run.hearts], [false, 3]); });
test('a level gives no heart back', () => { const run = set([E, E, E, E, E, E, '1.......', '.1111111'], { left: 60, hearts: 2 }); assert.equal(one(G.place(run, 0, 7, 0), 'won').healed, false); assert.equal(run.hearts, 2); });

// ---- no room
const FULL = ['.1.1.1.1', '1.1.1.1.', '.1.1.1.1', '1.1.1.1.', '.1.1.1.1', '1.1.1.1.', '.1.1.1.1', '1.1.1.1.'];
test('nothing fits and a swap is left: the player is told', () => { const run = set(FULL, { tray: 'dot q3 q3', swaps: 1 }); const ev = G.place(run, 0, 0, 0); one(ev, 'tight'); assert.equal(all(ev, 'heart').length, 0); assert.equal(run.hearts, 3); });
test('a swap brings a block that fits', () => { for (let k = 0; k < 40; k++) { const run = set(FULL, { tray: '- q3 q3', swaps: 1, rng: k * 7919 }); const s = one(G.swap(run, 1), 'swap'); assert.ok(G.hasRoom(run.fight.board, s.piece.s)); assert.equal(run.fight.swaps, 0); } });
test('no swap without one left', () => { const run = set(FULL, { swaps: 0 }); assert.equal(G.swap(run, 0), null); });
test('nothing fits and no swap: a heart is gone, and the board stays', () => {
  const board = FULL.slice(); board[0] = '.1o1.1.1';
  const run = set(board, { tray: 'dot q3 h5', swaps: 0, marks: [{ i: 0, g: 0, way: 'one' }] });
  const ev = G.place(run, 0, 0, 0);
  const h = one(ev, 'heart');
  assert.deepEqual([h.hearts, h.stones, run.hearts, run.stats.lost], [2, [2], 2, 1]);
  assert.equal(run.fight.marks, null);
  const now = text(run).join('');
  assert.equal([...now].filter((ch) => ch !== '.').length, [...board.join('')].filter((ch) => ch !== '.' && ch !== 'o').length + 1);
  const d = one(ev, 'deal');
  assert.equal(d.small, true);
  assert.ok(d.tray.every((p) => SHAPES[p.s].size <= 3));
  assert.equal(G.stuck(run), false);
});
test('the last heart ends the run', () => { const run = set(FULL, { tray: 'dot q3 q3', swaps: 0, hearts: 1 }); const ev = G.place(run, 0, 0, 0); one(ev, 'lost'); assert.equal(run.fight.phase, 'lost'); assert.equal(G.place(run, 1, 0, 0), null); assert.equal(G.swap(run, 1), null); assert.equal(G.next(run), false); });
test('a tray always fits when it is dealt', () => {
  for (const level of ['easy', 'normal', 'hard']) for (let k = 0; k < 24; k++) {
    const run = G.newRun({ seed: `t${k}`, level }); const rand = B.dice(`t${k}`);
    for (;;) { const see = (ev) => { if (all(ev, 'deal').length && run.fight.phase === 'play') { assert.equal(all(ev, 'tight').length, 0); assert.equal(G.stuck(run), false); } }; see(G.start(run)); B.fight(run, 'hasty', rand, see); if (!G.next(run)) break; }
  }
});

// ---- a run
test('hearts carry over from fight to fight, and swaps come back', () => { const run = G.newRun({ seed: 'over' }); G.start(run); run.hearts = 2; run.fight.swaps = 0; run.fight.phase = 'won'; assert.equal(G.next(run), true); G.start(run); assert.deepEqual([run.fight.id, run.hearts, run.fight.swaps, run.fight.combo], [run.fights[1].id, 2, 2, 0]); });
test('the same seed is the same run', () => { const go = () => { const run = G.newRun({ seed: 'same' }); const rand = B.dice('x'); const log = []; for (;;) { log.push(...G.start(run)); B.fight(run, 'casual', rand, (ev) => log.push(...ev)); if (!G.next(run)) break; } return JSON.stringify([log, run]); }; assert.equal(go(), go()); });
test('a run survives being saved in the middle', () => { const run = G.newRun({ seed: 'save' }); G.start(run); const rand = B.dice('s'); for (let k = 0; k < 11; k++) { const m = B.plan(run, 'careful', rand); G.place(run, m.slot, m.r, m.c); } const copy = JSON.parse(JSON.stringify(run)); const m = B.plan(run, 'careful', B.dice('y')); assert.deepEqual(G.place(copy, m.slot, m.r, m.c), G.place(run, m.slot, m.r, m.c)); assert.deepEqual(copy, run); });
for (const level of ['easy', 'normal', 'hard']) test(`the bar, the hearts and the points always add up (${level})`, () => {
  for (let k = 0; k < 16; k++) {
    const run = G.newRun({ seed: `sum${k}`, level }); const rand = B.dice(`sum${k}`); let points = 0; let hearts = 3;
    for (;;) {
      const see = (ev) => { for (const e of ev) { if (e.t === 'hit') { points += e.gain; assert.ok(e.left >= 0); } if (e.t === 'heart') { hearts--; assert.equal(e.hearts, hearts); } if (e.t === 'won' && e.healed) hearts++; } const f = run.fight; if (f.phase === 'play') { assert.ok(f.left > 0 && f.left <= G.phaseOf(run).size); assert.ok(f.tray.some(Boolean)); } assert.ok(run.hearts >= 0 && run.hearts <= 3); assert.equal(run.stats.points, points); };
      see(G.start(run)); assert.notEqual(B.fight(run, 'casual', rand, see), 'play'); if (!G.next(run)) break;
    }
  }
});
test('the boards they start with have no full line and room for every block', () => { const boards = [...Object.entries(G.PICTURES), ...Object.values(G.FIGHTS).filter((f) => f.board).map((f) => [f.id, f.board])]; for (const [id, pic] of boards) { const board = pic.flatMap((l) => [...l].map((ch) => (ch === '.' ? null : ch === 'o' ? { c: -1, k: 'stone', hp: 1 } : { c: Number(ch) }))); assert.equal(board.length, 64, id); const { rows, cols } = G.fullLines(board); assert.equal(rows.length + cols.length, 0, id); assert.ok(board.filter(Boolean).length <= 30, id); for (const s of ['h4', 'v3', 'q2', 'l1']) assert.ok(G.hasRoom(board, s), `${id} ${s}`); } });

// ---- crowns: a pop pays (its lines + every crown's points) x the combo
const N = G.N;
const ROW = [E, E, E, E, E, E, '1.......', '.1111111'];                    // a dot at the bottom left pops one row
const TWO = ['2.......', '2.......', '2.......', '2.......', '2.......', '2.......', '2......3', '.1111111']; // … and here a row and a column
const popped = (run, slot = 0, r = 7, c = 0) => one(G.place(run, slot, r, c), 'pop');
const crown = (run, id) => run.crowns.find((me) => me.id === id);
test('84 crowns: six in each build, six that go with any, one from every boss and one for every two builds, with one short text each', () => {
  assert.equal(new Set(G.LIST.map((d) => d.id)).size, 84); const plain = G.LIST.filter((d) => !d.boss && !d.duo); assert.equal(plain.length, 42);
  assert.deepEqual(G.LIST.filter((d) => d.boss).map((d) => d.boss).sort(), [...G.BOSSES[1], ...G.BOSSES[2], ...G.CHAMPS, 'demo', 'proto'].sort());
  for (const b of Object.keys(G.BUILDS)) assert.equal(plain.filter((d) => d.build === b).length, 6, b);
  for (const b of Object.keys(G.BUILDS)) if (b !== 'wild') assert.deepEqual([2, 3].map((r) => plain.filter((d) => d.build === b && d.rar === r).length), [1, 1], b);
  for (const d of G.LIST) { const t = d.text().replace(/\[\w:([^\]]+)\]/g, '$1'); assert.ok(t.length <= 118, d.id + ' ' + t.length); assert.ok(!/undefined|NaN|\[|\]/.test(t), t); }
});
test('Trampoline: the combo grows twice as fast', () => { const run = { crowns: [G.fresh('trampoline')] }; assert.deepEqual([1, 2, 3, 6, 9].map((n) => G.timesOf(run, n)), [1, 1.4, 1.8, 3, 3]); });
test('Jump Rope: the combo lasts four blocks', () => { const run = set(ROW, { crowns: 'jumprope', tray: 'dot dot dot', combo: 3, lamps: 4 }); for (const c of [2, 4, 6]) assert.equal(all(G.place(run, run.fight.tray.findIndex(Boolean), 0, c), 'cold').length, 0); assert.equal(run.fight.combo, 3); assert.equal(run.fight.lamps, 1); });
test('Bubble Wrap: points for each pop in the combo, up to a top', () => { assert.equal(popped(set(ROW, { crowns: 'bubblewrap', combo: 2, lamps: 3 })).sum, 100 + 3 * N.bubble); assert.equal(popped(set(ROW, { crowns: 'bubblewrap', combo: 30, lamps: 3 })).sum, 100 + N.bubbleTop); });
test('Jack-in-the-Box: every third pop of a combo, the lines pay double', () => { assert.deepEqual([1, 2, 3].map((combo) => popped(set(ROW, { crowns: 'jackbox', combo, lamps: 3 })).sum), [100, 200, 100]); });
test('Bottle Rocket: the combo starts higher and climbs higher', () => { const run = { crowns: [G.fresh('rocket')] }; assert.deepEqual([1, 2, 99].map((n) => G.timesOf(run, n)), [2, 2.2, 4]); assert.equal(popped(set(ROW, { crowns: 'rocket' })).gain, 200); });
test('Slinky: the combo never ends in a fight', () => { const run = set(ROW, { crowns: 'slinky', tray: 'dot dot dot', combo: 5, lamps: 1 }); const ev = G.place(run, 0, 0, 2); assert.equal(all(ev, 'cold').length, 0); assert.equal(one(ev, 'help').id, 'slinky'); assert.deepEqual([run.fight.combo, run.fight.lamps], [5, 3]); });
test('Megaphone: points for each line after the first', () => { assert.equal(popped(set(ROW, { crowns: 'megaphone' })).sum, 100); assert.equal(popped(set(TWO, { crowns: 'megaphone' })).sum, 250 + N.mega); });
test('Shaken Soda: blocks that pop nothing charge the next pop', () => { const run = set(ROW, { crowns: 'soda' }); G.place(run, 0, 0, 2); G.place(run, 1, 0, 4); assert.equal(popped(run, 2).sum, 100 + 2 * N.soda); assert.equal(run.fight.dry, 0); assert.equal(popped(set(ROW, { crowns: 'soda', dry: 40 })).sum, 100 + N.sodaTop); });
test('Double Scoop: every fourth pop counts as one line more', () => { const run = set(ROW, { crowns: 'scoops' }); crown(run, 'scoops').n = 2; assert.equal(popped(run).n, 1); run.fight.board = set(ROW).fight.board; run.fight.combo = 0; const p = popped(run, 1); assert.deepEqual([p.n, p.sum, p.rows], [2, 250, [7]]); });
test('Trophy: grows with big pops, for good', () => { const run = set(TWO, { crowns: 'trophy' }); assert.equal(popped(run).sum, 250); assert.equal(crown(run, 'trophy').up, N.trophy); run.fight.board = set(ROW).fight.board; run.fight.combo = 0; assert.equal(popped(run, 1).sum, 100 + N.trophy); crown(run, 'trophy').up = N.trophyTop - 1; run.fight.board = set(TWO).fight.board; const g = one(G.place(run, 2, 7, 0), 'grow'); assert.equal(g.up, N.trophyTop); });
test('Kaleidoscope: two lines or more pay double', () => { assert.equal(popped(set(TWO, { crowns: 'kaleido' })).sum, 500); assert.equal(popped(set(ROW, { crowns: 'kaleido' })).sum, 100); });
test('Volcano Kit: every fourth pop takes the two fullest lines along', () => {
  const run = set(['3.......', '333333..', '33333...', E, E, E, E, '.1111111'], { crowns: 'volcano' }); crown(run, 'volcano').n = 3;
  const see = G.preview(run, 0, 7, 0); const p = popped(run);
  assert.deepEqual([p.n, p.rows, p.extra.map((x) => x.n)], [3, [7, 1, 2], [1, 2]]); assert.equal(p.sum, 450); assert.deepEqual([see.rows, see.gain], [p.rows, p.gain]); assert.equal(text(run)[0], '3.......'); assert.equal(crown(run, 'volcano').n, 4);
});
test('Pickaxe: every stone broken or crushed pays', () => { const run = set(['o.......', E, E, E, E, E, '..o.....', '.1111111'], { crowns: 'pickaxe', tray: 'dot q3 dot' }); let ev = G.place(run, 0, 7, 0); assert.equal(all(ev, 'hit').find((h) => h.from === 'stones').gain, N.pickaxe); ev = G.place(run, 1, 0, 0); assert.equal(one(ev, 'hit').gain, N.pickaxe); assert.equal(crown(run, 'pickaxe').made, 2 * N.pickaxe); });
test('Anvil: hammer blocks pay more when they pop', () => { const run = set([E, E, E, E, E, '11111...', '11111...', '11111...'], { crowns: 'anvil', tray: 'q3 dot dot' }); assert.equal(popped(run, 0, 5, 5).sum, 450 + N.anvil); assert.equal(popped(set(ROW, { crowns: 'anvil' })).sum, 100); });
test('Grabby Glove: every blocked stone pays', () => { const run = set([E, E, E, E, E, E, E, E], { crowns: 'glove', tray: 'h2 - -', marks: [{ i: 0, g: 0, way: 'one' }, { i: 1, g: 1, way: 'one' }, { i: 9, g: 2, way: 'one' }] }); const ev = G.place(run, 0, 0, 0); const h = one(ev, 'hit'); assert.deepEqual([h.from, h.gain], ['stones', 2 * N.glove]); });
test('Pile Driver: grows with every stone crushed', () => { const run = set(['oo......', E, E, E, E, E, '1.......', '.1111111'], { crowns: 'piledriver', tray: 'q3 dot dot' }); G.place(run, 0, 0, 0); assert.equal(crown(run, 'piledriver').up, 2 * N.pile); assert.equal(popped(run, 1).sum, 100 + 2 * N.pile); });
test('Steamroller: every block has a hammer, and crushing pays', () => { const run = set(['o.......', E, E, E, E, E, E, '......3.'], { crowns: 'steamroller' }); assert.equal(G.preview(run, 0, 0, 0).stones, N.roller); const ev = G.place(run, 0, 0, 0); assert.deepEqual(one(ev, 'place').crushed, [0]); assert.equal(one(ev, 'hit').gain, N.roller); assert.equal(G.place(run, 1, 7, 6), null); });
test('Gong: a pop breaks every stone, hard ones too', () => { const run = set(['oO......', E, E, E, E, E, '1.......', '.1111111'], { crowns: 'gong' }); const ev = G.place(run, 0, 7, 0); assert.deepEqual(one(ev, 'pop').broke, [0, 1]); assert.equal(all(ev, 'hit')[1].gain, 2 * N.gong); assert.equal(text(run)[0], E); });
test('Sardine Tin: points for each square left', () => { assert.equal(popped(set(['11111111'.replace('1', '.'), E, E, E, E, E, '1.......', '.1111111'], { crowns: 'sardines' })).sum, 100 + 8 * N.sardines); });
test('Parachute: the first time nothing fits, no heart is lost', () => { const run = set(FULL, { crowns: 'parachute', tray: 'dot q3 q3', swaps: 0 }); let ev = G.place(run, 0, 0, 0); assert.equal(one(ev, 'help').id, 'parachute'); assert.equal(all(ev, 'heart').length, 0); assert.equal(run.hearts, 3); assert.equal(one(ev, 'deal').small, true); run.fight.board = set(FULL).fight.board; run.fight.tray = [{ s: 'dot', c: 0 }, { s: 'q3', c: 0 }, null]; run.fight.need = 2; ev = G.place(run, 0, 0, 0); assert.equal(one(ev, 'heart').hearts, 2); });
test('Tightrope: pays while the board is half full', () => { const half = ['.1.1.1.1', '1.1.1.1.', '.1.1.1.1', '1.1.1.1.', '.1.1.1.1', '1.1.1.1.', '.1.1.1..', '.1111111']; assert.equal(popped(set(half, { crowns: 'tightrope' })).sum, 100 + N.tight); assert.equal(popped(set(ROW, { crowns: 'tightrope' })).sum, 100); });
test('Pressure Cooker: grows with each new tray on a half full board', () => { const run = set(FULL, { crowns: 'cooker', tray: 'dot - -', swaps: 2 }); assert.equal(one(G.place(run, 0, 0, 0), 'grow').up, N.cooker); const low = set(ROW, { crowns: 'cooker', tray: 'dot - -' }); assert.equal(all(G.place(low, 0, 0, 2), 'grow').length, 0); });
test('Vinyl Record: older squares pay more', () => { const run = set(ROW, { crowns: 'record' }); run.fight.no = 5; run.fight.board.forEach((x) => { if (x) x.n = 2; }); assert.equal(popped(run).sum, 100 + 7 * 3 * N.record); });
test('Safety Net: a new tray on a half full board pops the fullest line for triple', () => { const board = FULL.slice(); board[3] = '1.111111'; const run = set(board, { crowns: 'safetynet', tray: 'dot - -' }); const ev = G.place(run, 0, 0, 0); assert.deepEqual(one(ev, 'help').line, { way: 'row', n: 3, have: 7 }); const p = one(ev, 'pop'); assert.deepEqual([p.rows, p.sum], [[3], 300]); assert.equal(text(run)[3], E); assert.equal(crown(run, 'safetynet').made, 300); });
test('Cherry Pop: red squares pay more', () => { assert.equal(popped(set([E, E, E, E, E, E, '1.......', '.0110111'], { crowns: 'cherrypop' })).sum, 100 + 3 * N.cherry); });
test('Paint Roller: five of a color pay', () => { assert.equal(popped(set([E, E, E, E, E, E, '1.......', '.1111123'], { crowns: 'roller' })).sum, 100 + N.paint); assert.equal(popped(set([E, E, E, E, E, E, '1.......', '.1111233'], { crowns: 'roller' })).sum, 100); });
test('Easel: a tray in one color, and every square pays', () => { const run = G.newRun({ seed: 'easel', fights: ['hail'], crowns: ['easel'] }); G.start(run); assert.equal(new Set(run.fight.tray.map((p) => p.c)).size, 1); const c = run.fight.tray[0].c; G.swap(run, 0); assert.equal(run.fight.tray[0].c, c); assert.equal(run.fight.deck.every((p) => !('was' in p)), true); assert.equal(popped(set(ROW, { crowns: 'easel' })).sum, 100 + 8 * N.easel); });
test('Chameleon: squares beside a pop take its main color and pay', () => { const run = set([E, E, E, E, E, '3.......', '22o.....', '.1111111'], { crowns: 'chameleon' }); const p = popped(run); assert.deepEqual([p.splash, p.main, p.sum], [[48, 49], 1, 100 + 2 * N.chameleon]); assert.equal(text(run)[6], '11......'); assert.equal(text(run)[5], '3.......'); });
test('Licorice Rope: the main color pays by the square', () => { assert.equal(popped(set([E, E, E, E, E, E, '1.......', '.1111223'], { crowns: 'licorice' })).sum, 100 + 4 * N.licorice); });
test('Color Bomb: many of one color take the rest of it along', () => { const run = set(['1..1....', '2.......', E, E, E, E, '1.......', '.1111113'], { crowns: 'colorbomb' }); const p = popped(run); assert.deepEqual([p.bombed, p.sum], [[0, 3, 48], 100 + 3 * N.bomb]); assert.deepEqual([text(run)[0], text(run)[1]], [E, '2.......']); assert.deepEqual(popped(set(['1..1....', E, E, E, E, E, E, '.1111123'], { crowns: 'colorbomb' })).bombed, []); });
test('Yo-yo and Card Shuffler: more swaps', () => { const swaps = (...crowns) => { const run = G.newRun({ seed: 's', fights: ['hail'], crowns }); G.start(run); return run.fight.swaps; }; assert.deepEqual([swaps(), swaps('yoyo'), swaps('shuffler'), swaps('yoyo', 'shuffler')], [2, 4, 3, 5]); });
test('Juggling Pins: the pop after a swap pays, once', () => { const run = set(ROW, { crowns: 'pins' }); G.swap(run, 2); assert.equal(popped(run).sum, 100 + N.pins); run.fight.board = set(ROW).fight.board; assert.equal(popped(run, 1).sum, 100); });
test('Card Shuffler: every swap of the fight pays on every line', () => { const run = set(ROW, { crowns: 'shuffler' }); G.swap(run, 2); G.swap(run, 1); assert.equal(popped(run).sum, 100 + 2 * N.shuffle); });
test('Fidget Spinner: blocks turn, and a block that fits turned around is not stuck', () => { const run = set(ROW, { crowns: 'spinner', tray: 'h3 dot dot' }); assert.equal(one(G.turn(run, 0), 'turn').piece.s, 'v3'); assert.equal(run.fight.tray[0].s, 'v3'); assert.equal(G.turn(set(ROW), 0), null); for (const s of Object.keys(SHAPES)) { assert.ok(SHAPES[s].turned, s); const turns = G.turnsOf(s); assert.equal(new Set(turns).size, turns.length); assert.ok(turns.length <= 4); } const b = FULL.slice(); b[2] = '.1.1.1..'; b[3] = '1.1.1.1.'; const tight = set(b, { crowns: 'spinner', tray: 'h3 - -' }); assert.equal(G.stuck(tight), false); assert.equal(G.stuck(set(b, { tray: 'h3 - -' })), true); });
test('Lunchbox: four blocks, and an empty tray pays', () => { const run = G.newRun({ seed: 'lunch', fights: ['hail'], crowns: ['lunchbox'] }); G.start(run); assert.equal(run.fight.tray.length, 4); const low = set(ROW, { crowns: 'lunchbox', tray: 'dot - - -' }); const h = one(G.place(low, 0, 0, 2), 'hit'); assert.deepEqual([h.from, h.gain], ['tray', N.lunch]); });
test('Crystal Ball: every second tray has two blocks more to choose from, and the others go back', () => { const run = G.newRun({ seed: 'ball', fights: ['hail'], crowns: ['crystalball'] }); G.start(run); const f = run.fight; const rand = B.dice('ball'); const shows = []; while (f.no < 6 && f.phase === 'play') { if (f.tray.filter(Boolean).length === f.tray.length) shows.push(f.tray.length); const m = B.plan(run, 'careful', rand); G.place(run, m.slot, m.r, m.c); } assert.deepEqual(shows, [3, 5, 3, 5, 3]); });
test('Rubber Duck, Buzzer Beater and Matching Socks pay', () => { assert.equal(popped(set(TWO, { crowns: 'duck' })).sum, 250 + 2 * N.duck); assert.equal(popped(set(ROW, { crowns: 'buzzer', tray: 'dot - -' })).sum, 100 + N.buzzer); assert.equal(popped(set(ROW, { crowns: 'buzzer' })).sum, 100); assert.equal(popped(set(ROW, { crowns: 'socks trampoline jumprope jackbox' })).sum, 100 + N.socks); assert.equal(popped(set(ROW, { crowns: 'socks trampoline jumprope duck' })).sum, 100 + N.duck); assert.equal(popped(set(ROW, { crowns: 'socks duck tipjar' })).sum, 100 + N.duck + N.socks); });
test('what a crown has made is the difference it makes', () => { const run = set(TWO, { crowns: 'megaphone kaleido trampoline', combo: 1, lamps: 3 }); const p = popped(run); assert.equal(p.gain, Math.round((250 + 150 + 250) * 1.4)); assert.deepEqual(run.crowns.map((me) => me.made), [150 * 1.4, 250 * 1.4, Math.round(650 * 1.4) - Math.round(650 * 1.2)]); });

// ---- the crowns that bosses leave behind
const pay = (id, lines = ROW, more = {}) => popped(set(lines, { crowns: id, ...more })).sum;
test('what a boss crown adds to a pop', () => {
  assert.deepEqual([pay('yolk'), pay('yolk', TWO)], [100, 250 + N.yolk]); assert.deepEqual([pay('gavel'), pay('gavel', TWO)], [100, 250 + 2 * N.gavel]);
  assert.equal(pay('giantsack'), 100 + N.sack); assert.equal(pay('cardboardbox'), 100 + 4 * N.box); assert.equal(pay('popper'), 100 + 2 * N.popper); assert.equal(pay('paintballoon'), 100 + 8 * N.balloon);
  assert.deepEqual([pay('trafficlight', ROW, { no: 3 }), pay('trafficlight', ROW, { no: 4 })], [300, 100]); assert.equal(pay('blindfold', TWO), 250 + 2 * N.blind);
  assert.deepEqual([pay('top', ROW, { calm: 3 }), pay('top', ROW, { calm: 40 })], [100 + 3 * N.top, 100 + N.topTop]); assert.deepEqual([pay('shades', ROW, { coins: 7 }), pay('shades', ROW, { coins: 90 })], [100 + 7 * N.shades, 100 + N.shadesTop]);
  assert.equal(pay('scepter duck', TWO), 250 + 2 * 2 * N.scepter + 2 * N.duck); assert.equal(pay('locket', ROW, { hearts: 2 }), 100 + 2 * N.locket);
  const full = size('hail'); assert.deepEqual([pay('sugarbowl', ROW, { left: full }), pay('sugarbowl', ROW, { left: full / 2 })], [100, 100 + N.rush]);
});
test('Picture Frame: a line at the edge counts as 2, one in the middle as 1', () => { assert.equal(pay('pictureframe'), 250); assert.equal(popped(set([E, E, E, E, E, '1.......', '.1111111', '1.......'], { crowns: 'pictureframe' }), 0, 6, 0).sum, 100); });
test('Running Shoes: another pop in the same tray', () => { const run = set([E, E, E, E, E, '1.......', '.1111111', '.1111111'], { crowns: 'shoes' }); assert.equal(popped(run).sum, 100); assert.equal(popped(run, 1, 6, 0).sum, 100 + N.shoes); });
test('Glue Pot: the combo only loses a pop; Thermos: it is never less than ×2.5', () => { const run = set(ROW, { crowns: 'gluepot', combo: 5, lamps: 1 }); const cold = one(G.place(run, 0, 0, 4), 'cold'); assert.deepEqual([run.fight.combo, !!cold.keep], [4, true]); assert.deepEqual([1, 2, 99].map((n) => G.timesOf({ crowns: [G.fresh('thermos')] }, n)), [2.5, 2.5, 3]); });
test('Bulldozer: a hammer crushes the stones beside it too, and each pays', () => { const lines = [E, E, E, E, E, '..o.....', '.ooo....', '........']; const many = (crowns) => one(G.place(set(lines, { crowns, tray: 'h5 dot dot' }), 0, 6, 0), 'place').crushed.length; assert.deepEqual([many(''), many('bulldozer')], [3, 4]); });
test('Skeleton Key: 2 lines at once give a swap; Loot Bag: a broken bar gives coins', () => { const run = set(TWO, { crowns: 'skeletonkey', swaps: 1 }); G.place(run, 0, 7, 0); assert.equal(run.fight.swaps, 2); const boss = set(ROW, { fight: 'sticky', crowns: 'lootbag', left: 50, coins: 3 }); G.place(boss, 0, 7, 0); assert.equal(boss.coins, 3 + N.loot); });
test('Top Hat: a coin for every 3 after a fight, up to 6', () => { for (const [has, more] of [[2, 0], [9, 3], [90, N.hatTop]]) { const run = G.newRun({ seed: 'hat', crowns: ['tophat'] }); G.start(run); run.coins = has; run.fight.phase = 'won'; const row = M.settle(run).rows.find((r) => r.id === 'tophat'); assert.equal(row?.coins || 0, more); } });
test('Loaded Dice: 1 to 6 pips, and every pop rolls again', () => { const run = set(ROW, { crowns: 'loadeddice' }); const { up } = crown(run, 'loadeddice'); assert.ok(up >= 1 && up <= 6); const ev = G.place(run, 0, 7, 0); assert.equal(one(ev, 'pop').sum, 100 + up * N.pip); assert.equal(one(ev, 'roll').n ?? crown(run, 'loadeddice').up, crown(run, 'loadeddice').up); });
test('Player Two: every pop pays double, whatever is in it, and there is room for one more crown', () => { assert.deepEqual([pay('playertwo'), pay('playertwo duck', TWO)], [200, 2 * (250 + 2 * N.duck)]); assert.equal(G.shelfOf({ map: 'classic', crowns: [G.fresh('playertwo')], powers: {} }), G.SHELF + 1); });
test('what comes with the trays: a Watering Can fills the bar, a Slime Jar a gap, a Claw Machine and a White Glove bring a block that pops', () => {
  const seen = { wateringcan: 0, slimejar: 0, claw: 0, whiteglove: 0 };
  for (const id of Object.keys(seen)) for (let k = 0; k < 4; k++) {
    const run = G.newRun({ seed: id + k, fights: ['hail'], crowns: [id], hearts: 9 }); const rand = B.dice(id + k); const see = (ev) => { for (const e of ev) if ((e.t === 'help' && e.id === id) || (e.t === 'hit' && e.from === 'tray')) { seen[id]++; if (id === 'wateringcan') assert.equal(e.gain, Math.round(size('hail') * N.can / 100)); } };
    see(G.start(run)); B.fight(run, 'casual', rand, see);
  }
  for (const [id, n] of Object.entries(seen)) assert.ok(n >= 4, `${id} ${n}`);
});
test('a Paint Balloon turns every block red or blue, and a Blindfold hides one of each tray', () => { for (const [id, ok] of [['paintballoon', (f) => f.tray.every((p) => !p || p.c === G.RED || p.c === G.BLUE)], ['blindfold', (f) => f.tray.filter((p) => p?.hid).length <= 1]]) { const run = G.newRun({ seed: `${id}2`, fights: ['hail'], crowns: [id] }); G.start(run); const rand = B.dice(`${id}2`); let hid = 0; for (let k = 0; k < 40 && run.fight.phase === 'play' && !G.stuck(run); k++) { assert.ok(ok(run.fight), id); hid += run.fight.tray.some((p) => p?.hid) ? 1 : 0; const m = B.plan(run, 'casual', rand); G.place(run, m.slot, m.r, m.c); } if (id === 'blindfold') assert.ok(hid > 3); } });

// ---- the tricks of the builds
const BUILT = { streak: ['jumprope', 'bubblewrap', 'jackbox', 'shoes'], bigpop: ['megaphone', 'soda', 'trophy', 'gavel'], smash: ['pickaxe', 'anvil', 'glove', 'piledriver'], brink: ['sardines', 'tightrope', 'cooker', 'record'], paint: ['cherrypop', 'roller', 'chameleon', 'licorice'], juggle: ['yoyo', 'pins', 'shuffler', 'lunchbox'] };
const some = (build, n) => BUILT[build].slice(0, n).join(' ');
const EMPTY = [E, E, E, E, E, E, E, E];
const CHECK = ['1.1.1.1.', '.1.1.1.1', '1.1.1.1.', '.1.1.1.1', '1.1.1.1.', '.1.1.1.1', '1.1.1.1.', '.1.1.1.1'];
/** The first place where this block of the tray goes. */
const spotFor = (run, k) => { for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { const copy = JSON.parse(JSON.stringify(run)); if (G.place(copy, k, r, c)) return [r, c]; } return null; };
test('a trick is on with two crowns of its build, and better with a third and a fourth', () => {
  for (const build of Object.keys(BUILT)) for (const [n, grade] of [[0, 0], [1, 0], [2, 1], [3, 2], [4, 3]]) { const run = set(EMPTY, { crowns: some(build, n) }); assert.equal(G.gradeOf(run, build), grade); assert.deepEqual(G.setsOf(run), grade ? [{ build, many: n, grade }] : []); }
  assert.deepEqual(G.setsOf(set(EMPTY, { crowns: 'duck socks tipjar egg buzzer' })), []); assert.deepEqual(Object.keys(G.SETS), Object.keys(BUILT)); for (const { name, says } of Object.values(G.SETS)) assert.ok(name && says.length === 3);
  const run = set(EMPTY, { crowns: 'jumprope pickaxe anvil bubblewrap glove' }); assert.deepEqual(G.setsOf(run).map((s) => [s.build, s.many]), [['smash', 3], ['streak', 2]]);
  crown(run, 'anvil').away = 9; assert.deepEqual(G.setsOf(run).map((s) => [s.build, s.many]), [['streak', 2], ['smash', 2]]); // a crown on the board doesn't count
});
test('a duo crown belongs to two builds and counts for both, and every two builds have one', () => {
  const duos = G.LIST.filter((d) => d.duo); assert.equal(duos.length, 15); assert.ok(duos.every((d) => d.rar === 2 && d.build === d.duo[0])); assert.equal(new Set(duos.map((d) => d.duo.slice().sort().join())).size, 15);
  for (const b of Object.keys(G.SETS)) assert.equal(duos.filter((d) => d.duo.includes(b)).length, 5, b);
  assert.deepEqual([G.homesOf('domino'), G.homesOf('duck'), G.homesOf('pickaxe')], [['bigpop', 'streak'], ['wild'], ['smash']]);
  const run = set(EMPTY, { crowns: 'megaphone jumprope domino' }); assert.deepEqual(G.buildsOf(run), [['bigpop', 2], ['streak', 2]]); assert.deepEqual(G.setsOf(run).map((s) => [s.build, s.many, s.grade]), [['bigpop', 2, 1], ['streak', 2, 1]]);
  assert.equal(G.matching(set(EMPTY, { crowns: 'megaphone soda domino' })), true); assert.equal(G.duoOf(run), 'domino'); assert.equal(G.duoOf(set(EMPTY, { crowns: 'duck' })), null);
});
test('a duo crown can only turn up once a run has a crown of each of its builds, and one at a time', () => {
  const ok = (crowns, id) => G.useful(set(EMPTY, { crowns }), id);
  assert.deepEqual(['duck', 'megaphone', 'jumprope', 'megaphone soda', 'megaphone jumprope'].map((x) => ok(x, 'domino')), [false, false, false, false, true]);
  assert.deepEqual([ok('megaphone jumprope sardines', 'avalanche'), ok('megaphone jumprope sardines domino', 'avalanche'), ok('megaphone domino', 'wrecker')], [true, false, false]);
});
test('Bonus Blocks: every 5th, 4th or 3rd pop of a combo gives a single square', () => {
  for (const [n, every] of [[1, 0], [2, 5], [3, 4], [4, 3]]) for (const combo of [0, 1, 2, 3, 4, 5, 7, 8, 9, 14]) { const run = set(ROW, { crowns: some('streak', n), combo, lamps: 3 }); const ev = G.place(run, 0, 7, 0); const given = every && (combo + 1) % every === 0 ? 1 : 0; assert.equal(all(ev, 'bonus').length, given, `${n} crowns, pop ${combo + 1}`); assert.deepEqual(run.fight.kept.map((p) => [p.s, p.bonus]), given ? [['dot', 1]] : []); }
});
test('a bonus block stays beside the trays until it is used, or the fight is over', () => {
  const run = set(ROW, { crowns: some('streak', 2), kept: [{ s: 'dot', c: 2, bonus: 1 }] }); const f = run.fight; assert.deepEqual(G.handOf(f), [0, 1, 2, G.KEPT]);
  G.place(run, 0, 0, 0); G.place(run, 1, 0, 2); one(G.place(run, 2, 0, 4), 'deal'); assert.equal(f.kept.length, 1); const { need, no } = f; assert.equal(one(G.place(run, G.KEPT, 7, 0), 'pop').n, 1); assert.deepEqual([f.need, f.no, f.kept], [need, no, []]); assert.equal(G.place(run, G.KEPT, 3, 3), null);
  const tight = set(CHECK, { tray: 'h2 h2 h2', crowns: some('streak', 2) }); assert.equal(G.stuck(tight), true); tight.fight.kept = [{ s: 'dot', c: 2, bonus: 1 }]; assert.equal(G.stuck(tight), false); G.start(tight); assert.deepEqual(tight.fight.kept, []);
});
const TWICE = [E, E, E, E, E, E, '.2222222', '.1111111'];
test('Lines Wait: a full line waits 2, 3 or 4 blocks for another one, and the combo with it', () => {
  one(G.place(set(TWICE, { crowns: some('bigpop', 1) }), 0, 7, 0), 'pop');
  for (const [n, left] of [[2, 2], [3, 3], [4, 4]]) {
    const run = set(TWICE, { crowns: some('bigpop', n), combo: 2, lamps: 1 }); const f = run.fight; assert.deepEqual([G.preview(run, 0, 7, 0).waits, G.preview(run, 0, 7, 0).gain], [{ rows: [7], cols: [], areas: [], left }, 0]);
    const ev = G.place(run, 0, 7, 0); const e = one(ev, 'ripe'); assert.deepEqual([e.rows, e.left, e.first, all(ev, 'pop').length, f.ripe, f.combo, f.lamps, f.dry], [[7], left, true, 0, left, 2, 1, 1]); assert.deepEqual(G.ripeOf(f), { rows: [7], cols: [], areas: [] });
    const p = one(G.place(run, 1, 6, 0), 'pop'); assert.deepEqual([p.rows, p.n, p.combo, f.ripe], [[6, 7], 2, 3, 0]);
  }
  assert.equal(one(G.place(set(['.1111111', '.1111111', E, E, E, E, E, E], { crowns: some('bigpop', 2), tray: 'v2 dot dot' }), 0, 0, 0), 'pop').n, 2); // two at once have nothing to wait for
});
test('a full line that has waited long enough pops by itself, and a tap pops it at once', () => {
  const run = set(TWICE, { crowns: some('bigpop', 2) }); const f = run.fight; G.place(run, 0, 7, 0); const e = one(G.place(run, 1, 0, 0), 'ripe'); assert.deepEqual([e.left, e.first], [1, false]); const p = one(G.place(run, 2, 0, 2), 'pop'); assert.deepEqual([p.rows, p.n, f.ripe], [[7], 1, 0]);
  const tap = set(TWICE, { crowns: some('bigpop', 2) }); assert.equal(G.release(tap), null); G.place(tap, 0, 7, 0); assert.deepEqual(one(G.release(tap), 'pop').rows, [7]); assert.equal(G.release(tap), null);
  const win = set(TWICE, { crowns: some('bigpop', 4), left: 50 }); one(G.place(win, 0, 7, 0), 'pop'); assert.equal(win.fight.phase, 'won'); // nobody waits with the line that wins
  const full = set([...CHECK.slice(0, 7), '.1111111'], { crowns: some('bigpop', 2), tray: 'dot h2 h2' }); const ev = G.place(full, 0, 7, 0); assert.deepEqual([all(ev, 'ripe').length, one(ev, 'pop').rows, all(ev, 'heart').length + all(ev, 'tight').length], [1, [7], 0]); // it makes room when nothing fits
});
test('a waiting line: attacks on it miss, what moves the board pops it first, and boosters too', () => {
  const make = (more) => { const run = set(TWICE, { crowns: some('bigpop', 2), ...more }); G.place(run, 0, 7, 0); return run; };
  let run = make({ tray: 'dot dot -', marks: [{ i: 60, g: 0, way: 'gum' }, { i: 50, g: 1, way: 'gum' }], moves: [], fight: 'hail' }); const l = one(G.place(run, 1, 0, 0), 'land'); assert.deepEqual([l.met.map((m) => m.i), l.came.map((m) => m.i), run.fight.ripe, run.fight.board[60].g], [[60], [50], 1, undefined]);
  run = make({ tray: 'dot dot -', marks: [], moves: [{ k: 'push', way: 'row', n: 7, by: 1 }], fight: 'stoplight' }); let ev = G.place(run, 1, 0, 0); assert.deepEqual([one(ev, 'pop').rows, run.fight.ripe, text(run)[7]], [[7], 0, E]); assert.ok(ev.findIndex((e) => e.t === 'pop') < ev.findIndex((e) => e.t === 'push'));
  for (const [id, spot] of [['hammer', 0], ['blackhole', 0], ['eraser', 49], ['gravity', null]]) { run = make({ boosters: [id] }); ev = G.use(run, 0, spot); assert.deepEqual(one(ev, 'pop').rows, [7], id); assert.equal(run.fight.ripe, 0); }
  run = make({ boosters: ['wand'] }); assert.deepEqual([one(G.use(run, 0), 'pop').rows, run.fight.ripe], [[6, 7], 0]); // it takes the next one, and both go
});
test('Stones Are Bombs: a broken stone takes the squares beside it, all around it, and then other stones along', () => {
  const board = [E, E, E, E, E, '..22o2..', '..2o2...', '.1111111'];
  for (const [n, blown, broke] of [[1, [], [51]], [2, [43, 50, 52], [51]], [3, [42, 43, 50, 52], [51]], [4, [42, 43, 45, 50, 52], [44, 51]]]) {
    const run = set(board, { crowns: some('smash', n) }); const see = G.preview(run, 0, 7, 0); const p = one(G.place(run, 0, 7, 0), 'pop'); const sort = (l) => l.slice().sort((a, b) => a - b);
    assert.deepEqual([sort(p.blown), sort(p.broke)], [blown, broke], `${n} crowns`); assert.deepEqual([see.blown, see.breaks, see.gain], [p.blown, p.broke, p.gain]); assert.deepEqual([p.boom, p.sum], [G.T.boom * blown.length, 100 + G.T.boom * blown.length]); for (const i of [...blown, ...broke]) assert.equal(run.fight.board[i], null);
  }
  const run = set(['..o2....', '...3....', E, E, E, E, E, E], { crowns: some('smash', 2), tray: 'q3 dot dot' }); assert.deepEqual([G.preview(run, 0, 0, 0).blown, G.preview(run, 0, 0, 0).gain], [[3], 0]); const ev = G.place(run, 0, 0, 0); assert.deepEqual([one(ev, 'blast').blown, all(ev, 'hit').map((h) => [h.from, h.gain])], [[3], [['boom', G.T.boom], ['stones', N.pickaxe]]]); assert.deepEqual(text(run).slice(0, 3), ['000.....', '0003....', '000.....']); // a crushed one too, but the block itself stays
});
test('Steady Hands: on a half full board the combo can’t run out, and with four crowns on one a third full', () => {
  for (const [n, rows, steady] of [[1, 8, 0], [2, 8, 1], [2, 7, 0], [3, 7, 0], [4, 7, 1], [4, 5, 0]]) { const run = set([...CHECK.slice(0, rows), ...EMPTY.slice(rows)], { crowns: some('brink', n), combo: 4, lamps: 1 }); const ev = G.place(run, 0, 0, 1); assert.deepEqual([all(ev, 'steady').length, all(ev, 'cold').length, run.fight.combo], [steady, 1 - steady, steady ? 4 : 0], `${n} crowns, ${rows} rows`); }
});
test('and once a tray, a block that fits nowhere shrinks until it does', () => {
  const make = (n) => set(CHECK, { crowns: some('brink', n), tray: 'dot h3 h2' }); assert.equal(all(G.place(make(2), 0, 0, 1), 'squeeze').length, 0);
  const run = make(3); const e = one(G.place(run, 0, 0, 1), 'squeeze'); assert.deepEqual([e.slot, e.was, e.piece.s, run.fight.tray[1].s, run.fight.tray[2].s], [1, 'h3', 'dot', 'dot', 'h2']); const ev = G.place(run, 1, 0, 3); assert.deepEqual([all(ev, 'squeeze').length, all(ev, 'tight').length], [0, 1]);
});
test('Your Color: 1, 2 or all blocks of every tray have it, and a swap keeps it', () => {
  for (const [n, want] of [[2, 1], [3, 2], [4, 99]]) {
    const run = G.newRun({ seed: 'hue' + n, fights: ['hail'], crowns: BUILT.paint.slice(0, n), hearts: 9 }); G.start(run); assert.equal(run.fight.asks, true); assert.equal(G.dye(run, 7), null); const e = one(G.dye(run, 3), 'dye'); assert.equal(e.c, 3); assert.equal(G.dye(run, 2), null);
    let trays = 0; const ok = (tray) => { trays++; assert.ok(tray.filter((p) => p?.c === 3).length >= Math.min(want, tray.length)); }; ok(run.fight.tray); const k = run.fight.tray.findIndex((p) => p.c === 3); run.fight.swaps = 1; G.swap(run, k); assert.equal(run.fight.tray[k].c, 3); B.fight(run, 'casual', B.dice('hue' + n), (ev) => { for (const x of all(ev, 'deal')) if (!x.back) ok(x.tray); }); assert.ok(trays > 5);
  }
  const plain = G.newRun({ seed: 'hue', fights: ['hail'], crowns: ['cherrypop'] }); G.start(plain); assert.deepEqual([plain.fight.asks, G.dye(plain, 1)], [false, null]);
  const two = G.newRun({ seed: 'hue', fights: ['hail', 'hail'], crowns: ['cherrypop', 'easel'] }); G.start(two); G.dye(two, 4); assert.ok(two.fight.tray.every((p) => p.c === 4)); two.n = 1; G.start(two); assert.equal(two.fight.asks, true); assert.ok(G.place(two, 0, ...spotFor(two, 0))); assert.equal(two.fight.asks, false); // whoever plays on without an answer keeps the color
});
test('Pockets: room for 1, 2 or 3 blocks, which stay there as long as the player likes', () => {
  for (const [n, room] of [[1, 0], [2, 1], [3, 2], [4, 3]]) { const run = set(EMPTY, { crowns: some('juggle', n), tray: 'dot h2 h3 q2', need: 4 }); const f = run.fight; for (let k = 0; k < room; k++) { const e = one(G.stash(run, k), 'stash'); assert.deepEqual([e.slot, e.to, e.back, f.need, f.tray[k]], [k, G.KEPT + k, null, 3 - k, null]); } assert.equal(G.pocketRoom(run), 0); assert.equal(G.stash(run, room), null); assert.deepEqual(f.kept.map((p) => [p.s, p.pocket]), ['dot', 'h2', 'h3'].slice(0, room).map((s) => [s, 1])); }
  const run = set(EMPTY, { crowns: some('juggle', 2), tray: 'h2 q2 -' }); const f = run.fight; G.stash(run, 0); const x = one(G.stash(run, 1, G.KEPT), 'stash'); assert.deepEqual([x.piece.s, x.back.s, f.tray[1].s, f.tray[1].pocket, f.kept[0].s, f.need], ['q2', 'h2', 'h2', undefined, 'q2', 1]); // two blocks trade places
  one(G.place(run, 1, 0, 0), 'deal'); assert.equal(f.kept[0].s, 'q2'); const { need } = f; assert.ok(G.place(run, G.KEPT, 4, 4)); assert.deepEqual([f.need, f.kept.length, G.pocketRoom(run)], [need, 0, 1]);
  const last = set(EMPTY, { crowns: some('juggle', 2), tray: 'q2 - -' }); one(G.stash(last, 0), 'deal'); // the last block of a tray brings the next one
  for (const lock of ['hid', 'tied', 'held']) { const shut = set(EMPTY, { crowns: some('juggle', 2), tray: 'q2 dot dot' }); shut.fight.tray[0][lock] = true; assert.equal(G.stash(shut, 0), null); }
});
test('a pocket helps when nothing fits, and hides a block that somebody wants', () => {
  const run = set(CHECK, { crowns: some('juggle', 2), tray: 'dot h2 -', swaps: 0 }); const e = one(G.place(run, 0, 0, 1), 'tight'); assert.deepEqual([e.swaps, e.pocket], [false, true]); one(G.stash(run, 1), 'deal'); assert.equal(all(G.place(set(CHECK, { crowns: some('juggle', 2), tray: 'dot h2 h2', swaps: 0 }), 0, 0, 1), 'tight').length, 0); // two blocks don't go into one pocket: a heart
  const hunt = set(EMPTY, { fight: 'snatcher', crowns: some('juggle', 2), tray: 'dot h2 dot', marks: [{ i: 0, g: 0, way: 'snatch', slot: 1 }], moves: [] }); hunt.fight.tray[1].want = true; const { left } = hunt.fight; const ev = G.stash(hunt, 1); one(ev, 'outwit'); assert.deepEqual([hunt.fight.marks, hunt.fight.left, hunt.fight.kept[0].want], [null, left, undefined]);
});
test('runs from before there were tricks go on', () => {
  for (const [k, build] of Object.keys(BUILT).entries()) { const run = G.newRun({ seed: 'was' + k, fights: ['hail', 'sticky'], crowns: BUILT[build], hearts: 9 }); G.start(run); for (const key of ['kept', 'ripe', 'squeezed', 'asks']) delete run.fight[key]; const was = JSON.parse(JSON.stringify(run)); assert.deepEqual([G.handOf(was.fight), G.ripeOf(was.fight), G.release(was)], [was.fight.tray.map((_, i) => i), { rows: [], cols: [], areas: [] }, null]); assert.notEqual(B.fight(was, 'casual', B.dice('was' + k), () => {}), 'play'); }
});

// ---- any crowns together
const ALL = G.LIST.map((d) => d.id);
const sets = (n, seed) => { const rand = B.dice(seed); return Array.from({ length: n }, () => { const s = new Set(); while (s.size < 5) s.add(ALL[Math.floor(rand() * ALL.length)]); return [...s]; }); };
/** Five crowns of one build, or two of one and three of another. */
const built = (n, seed) => { const rand = B.dice(seed); const names = Object.keys(BUILT); return Array.from({ length: n }, (_, k) => { const s = new Set(); const from = (build, to) => { const pool = G.LIST.filter((d) => G.homesOf(d.id).includes(build)).map((d) => d.id); while (s.size < to) s.add(pool[Math.floor(rand() * pool.length)]); }; if (k % 2) from(names[(k >> 1) % 6], 2); from(names[((k >> 1) + (k % 2 ? 1 + ((k >> 3) % 5) : 0)) % 6], 5); return [...s]; }); };
for (const [what, list] of [['any five crowns', sets(60, 'mix')], ['the crowns of one build, or of two', built(72, 'built')]]) for (const fourth of [0, 1, 2, 3]) test(`with ${what} (${fourth + 1} of 4) against anybody: the preview is right, one move breaks one bar, trays are the right size and the sums add up`, () => {
  const ids = Object.keys(G.FIGHTS);
  for (const [k, crowns] of list.entries()) {
    if (k % 4 !== fourth) continue;
    const run = G.newRun({ seed: 'mix' + k, fights: [ids[k % ids.length]], crowns, level: ['easy', 'normal', 'hard'][k % 3], hearts: 9 }); const rand = B.dice('mix' + k); G.start(run); const f = run.fight; let points = 0; let left = f.left;
    for (let i = 0; i < 500 && f.phase === 'play'; i++) {
      assert.ok(f.need >= 1 && f.tray.filter(Boolean).length >= f.need);
      if (f.asks) assert.ok(G.dye(run, G.huesOf(run)[i % 2]));
      if (f.spin) { const ev = G.stop(run, i); points += all(ev, 'hit').reduce((s, h) => s + h.gain, 0); left = f.left; continue; }
      if (f.ripe && i % 7 === 0) { const ev = G.release(run); assert.ok(ev); points += all(ev, 'hit').reduce((s, h) => s + h.gain, 0); left = f.left; continue; }
      if (i % 5 === 1 && G.canPluck(run)) { const from = f.board.findIndex((_, k) => k >= i % 40 && G.canPluck(run, k)); const to = f.board.findIndex((_, k) => k >= (i * 7) % 50 && G.canPluck(run, null, k)); if (from >= 0 && to >= 0) { const ev = G.pluck(run, from, to); assert.ok(ev); points += all(ev, 'hit').reduce((s, h) => s + h.gain, 0); left = f.left; continue; } }
      if (i % 9 === 4 && G.magic(run) && G.canSwap(run)) { const { swaps, combo } = f; const ev = G.swap(run, B.trade(run)); assert.ok(ev); assert.deepEqual([f.swaps, f.combo], [swaps, combo - N.magic]); points += all(ev, 'hit').reduce((s, h) => s + h.gain, 0); left = f.left; continue; }
      const m = G.stuck(run) ? null : B.plan(run, 'casual', rand);
      if (!m || m.stash) { const ev = m ? G.stash(run, m.slot) : G.canSwap(run) ? G.swap(run, B.trade(run)) : G.giveUp(run); assert.ok(ev); points += all(ev, 'hit').reduce((s, h) => s + h.gain, 0); left = f.left; continue; }
      for (let t = 0; t < m.turns; t++) assert.ok(G.turn(run, m.slot));
      const see = G.preview(run, m.slot, m.r, m.c); const bar = f.bar; const { need, no } = f; const ev = G.place(run, m.slot, m.r, m.c); const p = all(ev, 'pop')[0];
      const pops = see.n > 0;
      if (pops) assert.deepEqual([p.gain, p.n, p.rows, p.cols, p.areas || [], p.disco || [], p.glass || [], p.broke, p.cracked, p.bombed, p.blown, p.by], [see.gain, see.n, see.rows, see.cols, see.areas, see.disco, see.glass, see.breaks, see.cracks, see.bombed, see.blown, see.by], crowns.join());
      const waits = all(ev, 'ripe')[0]; if (f.phase === 'play' || !all(ev, 'outwit').length) assert.deepEqual(waits ? { rows: waits.rows, cols: waits.cols, areas: waits.areas || [], left: waits.left } : null, see.waits, crowns.join()); // the points for beating a thief may win it at once
      const blast = all(ev, 'blast')[0]; if (!pops) assert.deepEqual([blast?.blown || [], blast?.broke || []], [see.blown, see.breaks]);
      if (f.no === no && f.phase === 'play') assert.equal(f.need, need - (m.slot < G.KEPT ? 1 : 0) - all(ev, 'snatch').length);
      for (const q of all(ev, 'pop')) assert.equal(q.gain, q.idle ? 0 : Math.round((G.linesPay(q.n) + q.plus + q.boom + q.by.reduce((s, b) => s + b.add, 0)) * q.times) * (q.knock || q.green ? 2 : 1) * (q.stolen ? 2 : 1));
      for (const e of ev) { if (e.t === 'hit') { assert.equal(e.was.left, left); left = e.left; } if (e.t === 'leak') { assert.equal(e.was, left); left = e.left; } if (e.t === 'bar' || e.t === 'shake' || e.t === 'up') left = e.left; }
      points += all(ev, 'hit').reduce((s, h) => s + h.gain, 0); assert.equal(points, run.stats.points); assert.ok(f.bar - bar <= 1); for (const me of run.crowns) assert.ok(Number.isFinite(me.made) && Number.isFinite(me.up));
      assert.ok(f.board.every((x) => !x || x.k || (x.c >= -1 && x.c < 5)));
    }
    assert.notEqual(f.phase, 'play');
  }
});

// ---- between the fights
const shopping = (coins = 50, crowns = [], n = 0) => { const run = G.newRun({ seed: 'shop' + coins, crowns }); run.n = n; G.start(run); run.fight.phase = 'won'; const pay = M.settle(run); run.coins = coins; return { run, pay }; };
test('a run starts with one of three Bricks from three builds', () => { for (let k = 0; k < 40; k++) { const run = G.newRun({ seed: 'w' + k }); M.welcome(run); const { cards } = run.gift; assert.equal(new Set(cards.map((id) => G.CROWNS[id].build)).size, 3); assert.ok(cards.every((id) => G.CROWNS[id].rar === 0 && G.CROWNS[id].build !== 'wild')); assert.equal(M.pass(run), null); const id = cards[1]; assert.deepEqual(M.choose(run, 1), { kind: 'tiles', id, done: true }); assert.deepEqual([run.gift, run.crowns.map((c) => c.id)], [null, [id]]); } });
test('a fight won pays, and opens the shop once', () => { const { run, pay } = shopping(9, ['tipjar']); assert.deepEqual(pay.rows.map((r) => r.coins), [G.PLACES['1-1'].coins, 2, N.tips]); assert.deepEqual([run.shop.offers.length, run.shop.packs.length, !!run.ticket], [2, 2, true]); assert.equal(M.settle(run), null); });
test('the shop never shows a crown the player has, or two cards the same', () => { let crowns = 0; for (let k = 0; k < 80; k++) { const run = G.newRun({ seed: 'o' + k, crowns: ['duck', 'soda'] }); G.start(run); run.fight.phase = 'won'; M.settle(run); run.coins = 99; for (let r = 0; r < 4; r++) { const was = run.shop.offers.map((o) => o.id); assert.equal(new Set(was).size, 2); for (const o of run.shop.offers) if (o.kind === 'crown') { crowns++; assert.ok(!['duck', 'soda'].includes(o.id) && G.CROWNS[o.id].rar < 3); } assert.equal(M.reroll(run), 'ok'); assert.ok(!run.shop.offers.some((o) => was.includes(o.id))); } assert.equal(run.coins, 99 - 2 - 3 - 4 - 5); } assert.ok(crowns > 80 * 8 * 0.6); });
test('buying, selling and a full shelf', () => { const { run } = shopping(50); run.shop.offers = [['crown', 'trophy'], ['crown', 'easel']].map(([kind, id]) => ({ kind, id, price: 6, sold: false })); assert.equal(M.buyCard(run, 0), 'ok'); assert.equal(run.coins, 44); assert.equal(M.buyCard(run, 0), 'no'); run.crowns = ['duck', 'soda', 'gong', 'pins', 'socks'].map(G.fresh); assert.equal(M.buyCard(run, 1), 'full'); assert.equal(M.sell(run, 2), 6); assert.equal(run.coins, 50); assert.equal(M.buyCard(run, 1), 'ok'); assert.equal(run.crowns.length, 5); run.coins = 1; assert.equal(M.reroll(run), 'poor'); });
test('packs: pick 1 of 3, 1 of 5 or 2 of 5, or nothing', () => {
  for (const [size, show, take] of [['normal', 3, 1], ['chunk', 5, 1], ['cluster', 5, 2]]) for (const id of ['tiles', 'patterns', 'boosters', 'chaos']) { const { run } = shopping(50); run.shop.packs = [{ id, size, price: 6, sold: false }]; assert.equal(M.buyPack(run, 0), 'ok'); assert.deepEqual([run.coins, run.gift.cards.length, run.gift.left, new Set(run.gift.cards).size], [44, show, take, show]); const had = JSON.stringify([run.crowns, run.boosters, run.patterns]); for (let k = 0; k < take; k++) assert.equal(M.choose(run, 0).done, k === take - 1); assert.equal(run.gift, null); assert.notEqual(JSON.stringify([run.crowns, run.boosters, run.patterns]), had); }
  const { run } = shopping(50); run.shop.packs = [{ id: 'tiles', size: 'normal', price: 6, sold: false }]; run.crowns = ['duck', 'soda', 'gong', 'pins', 'socks'].map(G.fresh); assert.equal(M.buyPack(run, 0), 'ok'); assert.equal(M.choose(run, 0), null); M.sell(run, 0); assert.ok(M.choose(run, 0)); const b = shopping(50).run; b.shop.packs = [{ id: 'chaos', size: 'normal', price: 4, sold: false }]; M.buyPack(b, 0); assert.equal(M.pass(b), true); assert.deepEqual([b.gift, b.boosters.length], [null, 0]);
});
test('the first boss leaves three Towers and the second three Monuments, with one of the best build', () => { for (const [n, rar] of [[2, 2], [5, 3]]) for (let k = 0; k < 30; k++) { const run = G.newRun({ seed: 'b' + k, crowns: ['cherrypop', 'easel', 'duck'] }); run.n = n; assert.equal(M.prizeRar(run), rar); G.start(run); run.fight.phase = 'won'; M.settle(run); assert.equal(run.gift.why, 'boss'); assert.equal(new Set(run.gift.cards).size, 3); assert.ok(run.gift.cards.some((id) => G.CROWNS[id].build === 'paint')); assert.ok(run.gift.cards.every((id) => G.CROWNS[id].rar === rar)); } });
test('while the Tower of the best build is still locked, its best other crown is there instead', () => { for (let k = 0; k < 30; k++) { const run = G.newRun({ seed: 'l' + k, crowns: ['pickaxe', 'socks'], locked: G.LIST.filter((d) => d.build === 'smash' && d.rar > 1).map((d) => d.id) }); run.n = 2; G.start(run); run.fight.phase = 'won'; M.settle(run); const cards = run.gift.cards.map((id) => G.CROWNS[id]); assert.equal(cards.length, 3); const own = cards.filter((d) => d.build === 'smash'); assert.deepEqual(own.map((d) => d.rar), [1], 's' + k); assert.ok(cards.every((d) => d.build === 'smash' || d.rar === 2)); } });
test('every shop has a crown for the best build, also after a Reroll, until there is none left', () => {
  for (const [crowns, build] of [[['jumprope'], 'streak'], [['duck', 'pickaxe', 'anvil', 'soda'], 'smash'], [['yoyo', 'cherrypop', 'easel'], 'paint']]) for (const n of [0, 1, 3, 6]) for (let k = 0; k < 12; k++) { const { run } = shopping(99, crowns, n); assert.equal(M.mainOf(run), build); for (let r = 0; r < 4; r++) { const mine = run.shop.offers.filter((o) => o.kind === 'crown' && G.CROWNS[o.id].build === build); assert.ok(mine.length >= 1 && mine.every((o) => G.CROWNS[o.id].rar < 3 && !crowns.includes(o.id))); assert.equal(M.reroll(run), 'ok'); } }
  assert.equal(M.mainOf(shopping(50, ['duck', 'socks']).run), null);
  const have = G.LIST.filter((d) => d.build === 'juggle' && d.rar < 3).map((d) => d.id); for (let k = 0; k < 10; k++) { const { run } = shopping(50 + k, have); assert.equal(new Set(run.shop.offers.map((o) => o.id)).size, 2); assert.ok(!run.shop.offers.some((o) => have.includes(o.id))); }
});
test('the shop has a card for a second build beside it, or a duo crown of both, and stops looking for more of the first at three', () => {
  const crownsOf = (run) => run.shop.offers.filter((o) => o.kind === 'crown').map((o) => ({ ...G.CROWNS[o.id], ...o }));
  let [mates, duos, builds] = [0, 0, new Set()];
  for (let k = 0; k < 60; k++) { // with one crown: any other build, and no duo yet
    const { run } = shopping(200 + k, ['jumprope']); const mine = crownsOf(run); const mate = mine.find((o) => o.mate); assert.equal(mine[0].build, 'streak'); assert.ok(mate && mate.build !== 'streak' && mate.build !== 'wild' && mate.rar < 3); builds.add(mate.build); assert.ok(!mine.some((o) => o.duo));
  }
  assert.equal(builds.size, 5);
  for (let k = 0; k < 60; k++) { // with two: always that second one, or their duo
    const { run } = shopping(300 + k, ['jumprope', 'trampoline', 'megaphone']); for (let r = 0; r < 3; r++) { const mine = crownsOf(run); assert.equal(mine[0].build, 'streak'); const it = mine[1]; if (it.duo) { duos++; assert.deepEqual([it.id, it.rar, it.price, it.mate], ['domino', 2, 8, undefined]); } else { mates++; assert.deepEqual([it.build, it.mate], ['bigpop', true]); } assert.equal(M.reroll(run), 'ok'); }
  }
  assert.ok(duos > 25 && mates > 60, `${duos} duos, ${mates} mates`);
  let own = 0; for (let k = 0; k < 60; k++) { const { run } = shopping(400 + k, ['jumprope', 'trampoline', 'bubblewrap', 'megaphone', 'domino']); const mine = crownsOf(run); assert.ok(!mine.some((o) => o.duo)); own += run.shop.offers[0].kind === 'crown' && mine[0].build === 'streak' ? 1 : 0; assert.ok(mine.some((o) => o.mate && o.build === 'bigpop')); } assert.ok(own < 20, own);
});
test('a boss leaves a crown of the first build, one of the second and one of another, or the duo of both', () => {
  let duo = 0;
  for (const [n, rar] of [[2, 2], [5, 3]]) for (let k = 0; k < 40; k++) {
    const run = G.newRun({ seed: 'd' + k, crowns: ['jumprope', 'trampoline', 'megaphone'] }); run.n = n; G.start(run); run.fight.phase = 'won'; M.settle(run); const cards = run.gift.cards.map((id) => G.CROWNS[id]);
    assert.equal(new Set(run.gift.cards).size, 3); const plain = cards.filter((d) => !d.duo); assert.ok(plain.every((d) => d.rar === rar)); assert.ok(['streak', 'bigpop'].every((b) => plain.some((d) => d.build === b)));
    if (plain.length < 3) { assert.deepEqual(cards.filter((d) => d.duo).map((d) => d.id), ['domino']); if (n === 2) duo++; } else { assert.equal(n, 2); assert.ok(plain.some((d) => !['streak', 'bigpop'].includes(d.build))); }
  }
  assert.ok(duo > 5 && duo < 30, duo);
});
test('Teddy Bear brings a heart, and takes its room along when it goes', () => { const { run } = shopping(50); const teddy = (i) => { run.shop.offers[i] = { kind: 'crown', id: 'teddy', price: 6, sold: false }; return M.buyCard(run, i); }; teddy(0); assert.deepEqual([run.hearts, G.heartsOf(run)], [4, 4]); M.sell(run, 0); assert.deepEqual([run.hearts, G.heartsOf(run)], [3, 3]); run.hearts = 1; teddy(1); assert.equal(run.hearts, 2); M.sell(run, 0); assert.equal(run.hearts, 2); });
test('Surprise Egg: two fights later it is a Tower', () => { const { run, pay } = shopping(0, ['duck', 'egg']); assert.equal(pay.hatched, null); assert.match(G.CROWNS.egg.text(run.crowns[1]), /1 more fight\]/); G.next(run); G.start(run); run.fight.phase = 'won'; const { hatched } = M.settle(run); assert.equal(hatched.k, 1); assert.equal(G.CROWNS[run.crowns[1].id].rar, 2); });
test('crowns can change places', () => { const { run } = shopping(0, ['duck', 'soda', 'gong']); M.shift(run, 0, 2); assert.deepEqual(run.crowns.map((c) => c.id), ['soda', 'gong', 'duck']); assert.equal(M.shift(run, 0, 3), null); });
test('there is no shop after the last fight', () => { const run = G.newRun({ seed: 'end', fights: ['king'] }); G.start(run); run.fight.phase = 'won'; assert.equal(M.settle(run), null); });
test('a whole run with shops is the same again from the same seed, and from a save at any moment', () => {
  const go = (reload) => { let run = G.newRun({ seed: 'whole' }); const rand = B.dice('whole'); let k = 0; const log = []; const see = (ev) => { log.push(JSON.stringify(ev)); if (reload && ++k % 7 === 0) Object.assign(run, JSON.parse(JSON.stringify(run))); }; const end = B.play(run, 'casual', rand, see, (w, x) => log.push(w + JSON.stringify(x ?? null))); return [end, log.length, JSON.stringify(run), log.join()]; };
  assert.deepEqual(go(false), go(false));
});
// ---- what bosses do
const spot = (r, c) => r * 8 + c;
/** One tray goes by, with these marks and moves on the board. The block lands in the corner it is told. */
const lands = (lines, marks, { moves = [], r = 7, c = 7, ...rest } = {}) => { const run = set(lines, { tray: 'dot - -', marks: marks.map((m, k) => ({ g: k, ...m })), moves, ...rest }); return { run, ev: G.place(run, 0, r, c) }; };
const B0 = [E, E, E, E, E, E, E, E];
test('gum sticks to a square, and then a pop takes only the gum', () => {
  const { run } = lands([E, E, E, E, E, E, E, '.111111.'], [{ i: spot(7, 3), way: 'gum' }], { fight: 'hail', r: 0, c: 0 }); assert.equal(run.fight.board[spot(7, 3)].g, 1);
  run.fight.tray = [{ s: 'dot', c: 1 }, { s: 'dot', c: 1 }, { s: 'dot', c: 1 }]; run.fight.need = 3; run.fight.marks = null; run.fight.wait = 9; G.place(run, 0, 7, 0); const see = G.preview(run, 1, 7, 7); const p = one(G.place(run, 1, 7, 7), 'pop');
  assert.deepEqual([p.freed, p.gain, see.freed, see.gain], [[spot(7, 3)], 100, [spot(7, 3)], 100]); assert.equal(text(run)[7], '...1....'); assert.equal(run.fight.board[spot(7, 3)].g, undefined);
});
test('a mark to pop is met when its square pops in time', () => { const run = set([E, E, E, E, E, E, '3.......', '.1111111'], { tray: 'dot dot -', marks: [{ i: spot(7, 3), g: 0, way: 'gum' }, { i: spot(6, 0), g: 1, way: 'half' }], moves: [], fight: 'sweetheart' }); assert.deepEqual(G.preview(run, 0, 7, 0).saves, [spot(7, 3)]); assert.deepEqual(one(G.place(run, 0, 7, 0), 'pop').saved, [spot(7, 3)]); const l = one(G.place(run, 1, 0, 0), 'land'); assert.deepEqual([l.met.length, l.came.map((m) => m.i)], [1, [spot(6, 0)]]); assert.ok(run.fight.board[spot(6, 0)].k); });
test('Mochi swats marked squares off the board, and leaves the others', () => { const { run, ev } = lands(['222.....', E, E, E, E, E, E, E], [{ i: 0, way: 'swat' }, { i: 2, way: 'swat' }], { fight: 'mochi' }); assert.equal(text(run)[0], '.2......'); assert.equal(one(ev, 'land').came.length, 2); });
test('drips fill the bar with nothing: each one that lands leaks out of it, and one covered does not', () => { const { run, ev } = lands(B0, [{ i: spot(7, 7), way: 'drip' }, { i: 0, way: 'drip' }, { i: 9, way: 'drip' }], { fight: 'leaky', left: 1000 }); const { size: s } = G.phaseOf(run); const l = one(ev, 'leak'); assert.deepEqual([l.cells, l.left], [[0, 9], 1000 + Math.round(s * 2 * G.DRIP)]); assert.equal(run.fight.board[0], null); });
test('a bar never leaks past empty', () => { const { run } = lands(B0, [{ i: 0, way: 'drip' }], { fight: 'leaky' }); assert.equal(run.fight.left, G.phaseOf(run).size); });
test('confetti and paint land as squares, and fill lines that pop', () => { const { run, ev } = lands([E, E, E, E, E, E, E, '1111.111'], [{ i: spot(7, 4), way: 'dust', c: 2 }, { i: 0, way: 'splat', c: G.BLUE }], { fight: 'pooper', r: 3, c: 3 }); const p = one(ev, 'pop'); assert.deepEqual([p.rows, p.gain], [[7], 100]); assert.equal(run.fight.board[0].c, G.BLUE); });
test('the board flips over', () => { const x = lands(['12......', E, E, E, E, E, E, E], [], { moves: [{ k: 'flip' }], fight: 'twins' }); assert.equal(text(x.run)[0], '......21'); assert.equal(text(x.run)[7], '0.......'); });
test('a car pushes a line one step, and the last square falls off', () => { let x = lands([E, '12.....3', E, E, E, E, E, E], [], { moves: [{ k: 'push', way: 'row', n: 1, by: 1 }], fight: 'stoplight' }); assert.equal(text(x.run)[1], '.12.....'); assert.equal(one(x.ev, 'push').lost.c, 3); x = lands(['.1......', E, E, E, E, E, E, '.2......'], [], { moves: [{ k: 'push', way: 'col', n: 1, by: -1 }], fight: 'mochi' }); assert.deepEqual([text(x.run)[0][1], text(x.run)[6][1]], ['.', '2']); });
test('lines that are held back do not pop, and all full ones pop at once when the rule changes', () => {
  const run = set(['.1111111', '.2222222', E, E, E, E, E, E], { fight: 'judge', tray: 'dot dot -', frozen: { rows: [0, 1, 2, 3, 4, 5, 6, 7], cols: [] }, marks: [], moves: [{ k: 'light', rows: [], cols: [0, 1, 2, 3, 4, 5, 6, 7] }] });
  assert.equal(G.preview(run, 0, 0, 0).rows.length, 0); assert.equal(all(G.place(run, 0, 0, 0), 'pop').length, 0); const ev = G.place(run, 1, 1, 0); const p = one(ev, 'pop'); assert.deepEqual([p.rows, p.gain], [[0, 1], 250]); assert.deepEqual(run.fight.frozen.cols.length, 8); assert.deepEqual(ev.map((e) => e.t).filter((t) => ['thaw', 'pop', 'freeze'].includes(t)), ['thaw', 'pop', 'freeze']);
});
test('a ruling: which lines wait, and none on a red light', () => { for (let k = 0; k < 20; k++) { const run = G.newRun({ seed: `fr${k}`, fights: [['judge', 'stoplight'][k % 2]] }); G.start(run); const { rows, cols } = run.fight.frozen; if (run.fight.id === 'judge') assert.deepEqual([rows.length, cols.length], [0, 8]); else assert.equal(rows.length + cols.length, 0); } });
test('a cat is one stone: he naps only where all of him fits, and one pop beside him sends him off', () => {
  const cells = [0, 1, 2, 8, 9, 10, 16, 17, 18]; const nap = cells.map((i) => ({ i, way: 'nap', g: 0 })); let x = lands([E, E, E, E, E, E, E, '.1111111'], nap, { fight: 'mochi', r: 5, c: 5 }); assert.ok(cells.every((i) => x.run.fight.board[i].k)); assert.equal(new Set(cells.map((i) => x.run.fight.board[i].w)).size, 1);
  for (let c = 1; c < 8; c++) x.run.fight.board[spot(3, c)] = { c: 1, n: 0 }; Object.assign(x.run.fight, { tray: [{ s: 'dot', c: 1 }, null, null], need: 1, marks: null, wait: 9 }); x.run.crowns = [G.fresh('pickaxe')]; const ev = G.place(x.run, 0, 3, 0); assert.equal(one(ev, 'pop').broke.length, 9); assert.equal(all(ev, 'hit').find((h) => h.from === 'stones').gain, N.pickaxe); assert.ok(cells.every((i) => !x.run.fight.board[i]));
  x = lands(['.2......', E, E, E, E, E, E, E], nap, { fight: 'mochi' }); assert.equal(one(x.ev, 'land').came.length, 0);
});
test('Peekaboo hides blocks and shows the next one after each block placed', () => { const run = G.newRun({ seed: 'boo', fights: ['peekaboo'] }); G.start(run); run.fight.bar = 1; const f = run.fight; const rand = B.dice('boo'); while (f.no < 3) { const m = B.plan(run, 'careful', rand); G.place(run, m.slot, m.r, m.c); } const hid = () => f.tray.filter((p) => p?.hid).length; assert.equal(hid(), 2); assert.equal(G.place(run, 2, 0, 0), null); let m = B.plan(run, 'careful', rand); assert.equal(m.slot, 0); one(G.place(run, m.slot, m.r, m.c), 'open'); assert.equal(hid(), 1); m = B.plan(run, 'careful', rand); G.place(run, m.slot, m.r, m.c); assert.equal(hid(), 0); });
test('chains open with a pop, and when nothing else fits', () => { let run = set(ROW, { fight: 'lock', tray: 'dot dot dot' }); run.fight.tray[1].tied = run.fight.tray[2].tied = true; assert.equal(G.place(run, 1, 0, 0), null); const ev = G.place(run, 0, 7, 0); assert.deepEqual(one(ev, 'open'), { t: 'open', slots: [1, 2], why: 'pop' }); run = set(FULL, { fight: 'lock', tray: 'dot dot q3', swaps: 2 }); run.fight.tray[1].tied = true; assert.equal(one(G.place(run, 0, 0, 0), 'open').why, 'last'); });
test('a grab throws the block it wants unless it goes first, or is traded', () => {
  const make = () => { const run = set(B0, { fight: 'twins', tray: 'dot h2 dot', marks: [{ i: 0, g: 0, way: 'snatch', slot: 1 }, { i: 1, g: 0, way: 'snatch', slot: 1 }], moves: [] }); run.fight.tray[1].want = true; return run; };
  let run = make(); let ev = G.place(run, 0, 7, 7); const s = one(ev, 'snatch'); assert.deepEqual([s.slot, s.cells, run.fight.tray[1], run.fight.need, text(run)[0]], [1, [0, 1], null, 1, 'oo......']); run = make(); ev = G.place(run, 1, 4, 4); one(ev, 'outwit'); assert.equal(all(ev, 'hit')[0].gain, G.BLOCKED / 2); assert.equal(run.fight.marks, null); run = make(); one(G.swap(run, 1), 'outwit'); assert.equal(text(run)[0], E);
});
// ---- the last one
const his = (lines, marks, rest = {}) => lands(lines, marks.map((m) => ({ g: 0, ...m })), { fight: G.LAST, his: null, ...rest }); // without the block he plays himself
const whole = (way, from, to) => from.map((i, k) => ({ i, way, ...(to ? { to: to[k] } : {}) }));
test('he moves a block of the player’s, square by square to its new place', () => { const { run, ev } = his(['12......', '3.......', E, E, E, E, E, E], whole('lift', [0, 1, 8], [36, 37, 44])); assert.equal(one(ev, 'land').came.length, 3); assert.deepEqual([text(run)[0], text(run)[1], text(run)[4], text(run)[5]], [E, E, '....12..', '....3...']); });
test('popping one square of a block he wants, or filling one square of its new place, keeps all of it', () => {
  const marks = whole('lift', [56, 48], [12, 4]).map((m) => ({ g: 0, ...m })); const run = set([E, E, E, E, E, E, '3.......', '31111.11'], { tray: 'dot dot -', fight: G.LAST, marks, moves: [] }); assert.deepEqual(G.preview(run, 0, 7, 5).saves.sort(), [48, 56]); assert.deepEqual(one(G.place(run, 0, 7, 5), 'pop').saved.sort(), [48, 56]); const l = one(G.place(run, 1, 2, 2), 'land'); assert.deepEqual([l.came.length, l.met.length, l.perfect, run.stats.blocked], [0, 2, true, 1]); assert.equal(text(run)[6], '3.......');
  const x = his([E, E, E, E, E, E, '3.......', '3.......'], whole('lift', [56, 48], [12, 4]), { r: 0, c: 4 }); assert.deepEqual([one(x.ev, 'land').came.length, x.run.stats.blocked, text(x.run)[7]], [0, 1, '3.......']);
});
test('a line his moving finishes pops for the player', () => { const { run, ev } = his(['1.......', E, E, E, E, E, E, '.1111111'], whole('lift', [0], [56]), { r: 3, c: 3 }); assert.deepEqual([one(ev, 'pop').rows, one(ev, 'pop').gain], [[7], 100]); assert.equal(text(run)[7], E); });
test('he always moves a whole block, to a free place that is worse for the player, and never finishes a line', () => {
  const room = (board) => G.BAG.reduce((s, p) => { let n = 0; for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (G.fits(board, p.s, r, c)) n++; return s + Math.log2(1 + n); }, 0); let n = 0;
  for (const how of ['careful', 'casual', 'hasty']) for (let k = 0; k < 3; k++) { const run = G.newRun({ seed: `move${k}`, fights: [G.LAST], hearts: 9 }); G.start(run); B.fight(run, how, B.dice(how + k), (ev) => { for (const e of all(ev, 'mark')) { const { board } = run.fight; const m = e.marks.filter((x) => x.way === 'lift'); if (!m.length) continue; n++; assert.ok(m.length >= 2 && m.length <= 4); assert.equal(new Set(m.map((x) => x.to - x.i)).size, 1); assert.ok(m.every((x) => board[x.i] && !board[x.i].k && !board[x.to])); assert.equal(new Set(m.map((x) => board[x.i].c)).size, 1); const after = board.slice(); for (const x of m) after[x.i] = null; for (const x of m) after[x.to] = board[x.i]; assert.ok(room(after) < room(board)); const lines = G.fullLines(after); assert.equal(lines.rows.length + lines.cols.length, 0); } }); }
  assert.ok(n > 20, `${n}`);
});
test('every bar adds a trick, and he keeps all the earlier ones', () => {
  const seen = [new Set(), new Set(), new Set(), new Set(), new Set()]; const first = [[], [], [], [], []];
  for (let k = 0; k < 6; k++) { const run = G.newRun({ seed: `stack${k}`, fights: [G.LAST], hearts: 9, level: 'hard' }); G.start(run); let bar = 0; let fresh = true; B.fight(run, 'casual', B.dice(`stack${k}`), (ev) => { for (const e of ev) { if (e.t === 'bar') { bar = e.bar; fresh = true; } if (e.t === 'deal' && e.tray.some((p) => p.held)) seen[bar].add('held'); if (e.t === 'mark') { const now = [...e.marks.map((m) => m.way), ...e.moves.map((m) => m.k)]; now.forEach((w) => seen[bar].add(w)); if (fresh) first[bar].push(now); fresh = false; } } }); }
  const tricks = [[], ['lift'], ['lift', 'print'], ['lift', 'print', 'held'], ['lift', 'print', 'held', 'slam']]; tricks.forEach((l, b) => assert.deepEqual([...seen[b]].filter((w) => w !== 'one').sort(), [...l].sort(), `bar ${b + 1}`)); for (const [b, w] of [[0, 'one'], [1, 'lift'], [2, 'print'], [3, 'one'], [4, 'slam']]) assert.ok(first[b].filter((l) => l.includes(w)).length >= first[b].length - 1, `bar ${b + 1} starts with ${w}`);
});
test('a handprint hides a corner of the board for two trays, and changes nothing on it', () => {
  const run = set(['.1111111', E, E, E, E, E, E, E], { fight: G.LAST, tray: 'dot - -', marks: [], moves: [{ k: 'print', r: 0, c: 1 }] }); assert.deepEqual(one(G.place(run, 0, 5, 5), 'fog'), { t: 'fog', r: 0, c: 1 }); assert.deepEqual(run.fight.fog, { r: 0, c: 1, n: 2 }); const wipe = () => { run.fight.tray = [{ s: 'dot', c: 0 }, null, null]; run.fight.need = 1; run.fight.marks = null; run.fight.wait = 9; const r = run.fight.board[56] ? 6 : 7; return G.place(run, 0, r, r === 7 ? 0 : 7); };
  run.fight.tray = [{ s: 'dot', c: 0 }, null, null]; run.fight.need = 1; run.fight.wait = 9; assert.equal(G.preview(run, 0, 0, 0).gain, 100); assert.equal(all(wipe(), 'unfog').length, 0); assert.ok(run.fight.fog); one(wipe(), 'unfog'); assert.equal(run.fight.fog, null);
});
test('a handprint goes with the bar, and with a heart', () => { let run = set(ROW, { fight: G.LAST, left: 50, fog: { r: 0, c: 0, n: 2 } }); const ev = G.place(run, 0, 7, 0); one(ev, 'bar'); one(ev, 'unfog'); run = set(FULL, { fight: G.LAST, tray: 'dot q3 q3', swaps: 0, fog: { r: 0, c: 0, n: 2 } }); const lost = G.place(run, 0, 0, 0); one(lost, 'heart'); one(lost, 'unfog'); });
test('he hands the blocks out one at a time, and there is always an order that works', () => {
  let n = 0; for (let k = 0; k < 8; k++) { const run = G.newRun({ seed: `hold${k}`, fights: [G.LAST], hearts: 9 }); G.start(run); run.fight.bar = 3; run.fight.left = G.phaseOf(run).size; const rand = B.dice(`hold${k}`); const f = run.fight;
    for (let m = 0; m < 60 && f.phase === 'play' && f.bar === 3; m++) { const held = f.tray.flatMap((p, i) => (p?.held ? [i] : [])); if (held.length === 2) { n++; assert.deepEqual(held, [1, 2]); const one1 = B.plan(run, 'careful', rand); assert.equal(one1.slot, 0); assert.equal(G.place(run, 1, 0, 0), null); const no = f.no; const ev = G.place(run, one1.slot, one1.r, one1.c); if (f.no === no && f.phase === 'play' && f.bar === 3 && !all(ev, 'heart').length) { const o = one(ev, 'open'); assert.deepEqual([o.slots, o.why], [[1], 'next']); assert.equal(f.tray[2].held, true); } continue; } if (G.stuck(run)) { if (!(f.swaps > 0 ? G.swap(run, B.trade(run)) : G.giveUp(run))) break; continue; } const p = B.plan(run, 'careful', rand); if (!p || !G.place(run, p.slot, p.r, p.c)) break; } }
  assert.ok(n > 40, `${n}`);
});
test('swapping a block he holds makes him let go of it', () => { const run = set(B0, { fight: G.LAST, tray: 'dot q2 h3', swaps: 1 }); run.fight.tray[1].held = run.fight.tray[2].held = true; assert.ok(G.swap(run, 2)); assert.deepEqual([run.fight.tray[1].held, run.fight.tray[2].held], [true, undefined]); });
const slams = (m) => [{ k: 'slam', side: m.way === 'row' ? 'left' : 'top', ...m }];
test('a slam shakes its lines apart: all that is on them stays on its own line, stones too, and nothing else moves', () => {
  const LINES = ['1.2.o.30', '.1......', '..12..o.', '11111.11', E, '2.......', E, E]; const flip = (rows) => rows.map((_, k) => rows.map((row) => row[k]).join('')); const squares = (row) => [...row.replace(/\./g, '')].sort().join(''); let moves = 0;
  for (const way of ['row', 'col']) for (let k = 0; k < 10; k++) {
    const ns = [[0, 3], [0, 2], [3, 5]][k % 3]; const { run, ev } = his(way === 'row' ? LINES : flip(LINES), [], { moves: slams({ way, ns }), rng: 1000 + k * 7919 }); const now = way === 'row' ? text(run) : flip(text(run)); const s = one(ev, 'slam'); moves += s.falls.length;
    assert.deepEqual([s.way, s.ns], [way, ns]); assert.equal(all(ev, 'pop').length, 0); LINES.forEach((row, n) => { if (n === 7) return; if (ns.includes(n)) assert.equal(squares(now[n]), squares(row)); else assert.equal(now[n], row); });
    for (const [i, j] of s.falls) assert.ok(i !== j && (way === 'row' ? Math.floor(i / 8) === Math.floor(j / 8) : i % 8 === j % 8));
  }
  assert.ok(moves > 60, String(moves));
});
test('a line that pops before the slam is safe from it, and when all of them pop he leaves it', () => {
  const LINES = [E, '.1111111', '..22.2..', E, E, E, E, '3.......']; let run = set(LINES, { fight: G.LAST, his: null, tray: 'dot dot -', marks: [], moves: slams({ way: 'row', ns: [1, 2] }) });
  assert.deepEqual(one(G.place(run, 0, 1, 0), 'pop').foiled, []); assert.deepEqual(run.fight.moves[0].ns, [2]); let ev = G.place(run, 1, 1, 4); const s = one(ev, 'slam'); assert.deepEqual(s.ns, [2]); assert.equal(text(run)[1], '....0...'); assert.equal(text(run)[2].replace(/\./g, ''), '222'); // the new square on the first line stays where it is
  run = set(LINES, { fight: G.LAST, his: null, tray: 'dot dot -', marks: [], moves: slams({ way: 'row', ns: [1] }) }); const { blocked } = run.stats; assert.deepEqual(one(G.place(run, 0, 1, 0), 'pop').foiled, ['slam']); ev = G.place(run, 1, 5, 5); assert.equal(all(ev, 'slam').length, 0); assert.equal(run.stats.blocked, blocked + 1); assert.equal(one(ev, 'land').perfect, true);
});
test('he shakes the two fullest lines that can still pop, and a slam never fills one or leaves the player more room', () => {
  const room = (board) => G.BAG.reduce((s, p) => { let n = 0; for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (G.fits(board, p.s, r, c)) n++; return s + Math.log2(1 + n); }, 0); const full = (board, way, n) => G.lineOf(way, n).filter((i) => board[i]).length; let [marked, slammed, better, rocky] = [0, 0, 0, 0];
  for (const how of ['careful', 'casual', 'hasty']) for (let k = 0; k < 5; k++) {
    const run = G.newRun({ seed: 'slams' + k, fights: [G.LAST], hearts: 9 }); G.start(run); run.fight.bar = 4; run.fight.left = G.phaseOf(run).size; const rand = B.dice(how + k);
    for (let m = 0; m < 70 && run.fight.phase === 'play'; m++) {
      if (G.stuck(run)) { if (!(run.fight.swaps > 0 ? G.swap(run, B.trade(run)) : G.giveUp(run))) break; continue; } const p = B.plan(run, how, rand); const ev = p && G.place(run, p.slot, p.r, p.c); if (!ev) break; run.fight.left = G.phaseOf(run).size; run.hearts = 9;
      for (const e of all(ev, 'mark')) for (const { way, ns } of e.moves.filter((x) => x.k === 'slam')) { marked++; const least = Math.min(...ns.map((n) => full(run.fight.board, way, n))); const hard = (w, n) => G.lineOf(w, n).some((i) => G.isStone(run.fight.board[i])); const eight = [0, 1, 2, 3, 4, 5, 6, 7]; assert.ok(ns.length && ns.length <= 2 && ns.every((n) => full(run.fight.board, way, n) < 8)); if (ns.some((n) => hard(way, n))) { rocky++; assert.ok(['row', 'col'].every((w) => eight.every((n) => hard(w, n) || [0, 8].includes(full(run.fight.board, w, n))))); continue; } const other = eight.filter((n) => !ns.includes(n) && !hard(way, n)).map((n) => full(run.fight.board, way, n)).filter((n) => n && n < 8); assert.ok(Math.max(0, ...other) <= least && (ns.length === 2 || !other.length)); }
      const at = ev.findIndex((e) => e.t === 'slam'); if (at < 0 || !ev[at].falls.length) continue; slammed++; assert.notEqual(ev[at + 1]?.t, 'pop'); if (ev.slice(at + 1).some((e) => ['plays', 'pop', 'heart', 'dig'].includes(e.t))) continue; const after = run.fight.board; const before = after.slice(); for (const [, j] of ev[at].falls) before[j] = null; for (const [i, j] of ev[at].falls) before[i] = after[j]; if (room(after) > room(before)) better++;
    }
  }
  assert.ok(marked > 40 && slammed > 30, [marked, slammed].join()); assert.ok(better <= slammed * 0.05, better + ' of ' + slammed); assert.ok(rocky <= marked * 0.1, rocky + ' of ' + marked);
});
test('a run that was saved with the old slam in it goes on with the new one', () => {
  const run = set(['11111.11', '1.......', E, E, E, E, E, '222.2222'], { fight: G.LAST, his: null, tray: 'dot - -', marks: [], moves: [{ k: 'slam', side: 'right' }] }); run.fight.fuse = 1; const back = G.mend(JSON.parse(JSON.stringify(run))); const [m] = back.fight.moves; assert.deepEqual([m.k, m.way, m.ns, ['left', 'right'].includes(m.side)], ['slam', 'row', [0, 7], true]); const ev = G.place(back, 0, 4, 4); assert.ok(one(ev, 'slam').falls.length > 1); assert.equal(text(back)[0].replace(/\./g, ''), '1111111');
});
test('the first time his last bar is empty he shakes it until it is half full, and only once', () => {
  const run = set(ROW, { fight: G.LAST, bar: 4, left: 50, tray: 'dot dot dot', fog: { r: 0, c: 0, n: 1 }, marks: [{ i: 0, g: 0, way: 'one' }], moves: [] }); run.fight.tray[2].held = true; const { size: s } = G.phaseOf(run); const ev = G.place(run, 0, 7, 0); const x = one(ev, 'shake'); const half = Math.round(s / 100) * 50; assert.deepEqual([x.left, run.fight.left, run.fight.bar, run.fight.phase, run.fight.marks, run.fight.fog], [half, half, 4, 'play', null, null]); assert.equal(all(ev, 'bar').length + all(ev, 'won').length, 0); assert.ok(!run.fight.tray.some((p) => p?.held));
  run.fight.left = 50; run.fight.board = set(ROW).fight.board; run.fight.tray = [{ s: 'dot', c: 0 }, { s: 'dot', c: 0 }, null]; const end = G.place(run, 0, 7, 0); assert.equal(all(end, 'shake').length, 0); one(end, 'won');
});
test('everybody says what they do in words that fit, for every phase, stage and difficulty', () => { for (const id of Object.keys(G.FIGHTS)) for (const level of ['easy', 'normal', 'hard']) for (const at of G.FIGHTS[id].stages?.length ? G.FIGHTS[id].stages.map((s) => `${s}-1`) : [undefined]) for (const powers of [{}, { extratray: true }]) { const run = G.newRun({ seed: 'say', fights: [at ? { id, at } : id], level }); run.powers = powers; run.fight = { id, bar: 0 }; for (let b = 0; b < barsOf(id); b++) { const p = G.phaseOf(run, b); for (const s of [p.does, p.what]) assert.ok(s && s.length <= 40 && !/[{}]|undefined|NaN/.test(s) && /^[A-Z0-9’]/.test(s), `${id} ${level} ${s}`); assert.ok(p.size > 500 && p.size % 50 === 0 && p.every >= 1); if (powers.extratray) assert.ok(!/every tray\b/.test(p.does)); } } });
test('a new bar and a lost heart let the lines go, open the tray and call off what was coming', () => { const run = set(['.1111111', E, E, E, E, E, '1.......', '.1111111'], { fight: 'judge', left: 60, frozen: { rows: [], cols: [0, 1, 2, 3, 4, 5, 6, 7] }, marks: [{ i: 20, g: 0, way: 'one' }], moves: [] }); const ev = G.place(run, 0, 7, 0); one(ev, 'bar'); assert.equal(run.fight.marks, null); assert.equal(run.fight.wait, G.phaseOf(run).every - 1); });

// ---- three bosses with a trick of their own, and the knock-out
/** A board with people on it: v ^ > < is a guard who goes that way, and K the King. `see` draws one. */
const GOES = { v: 'down', '^': 'up', '>': 'right', '<': 'left' };
const stage = (lines, { king = 'down', ...rest } = {}) => { const run = set(lines.map((l) => l.replace(/[v^<>K]/g, '.')), rest); lines.forEach((l, r) => [...l].forEach((ch, c) => { if (GOES[ch]) run.fight.board[spot(r, c)] = { c: -1, k: 'guard', d: GOES[ch], n: 0 }; else if (ch === 'K') run.fight.board[spot(r, c)] = { c: -1, k: 'king', d: king, n: 0, w: -1 }; })); return run; };
const see = (run) => Array.from({ length: G.mapOf(run).h }, (_, r) => run.fight.board.slice(r * 8, r * 8 + G.mapOf(run).w).map((x) => (!x ? '.' : x.k === 'guard' ? Object.keys(GOES).find((k) => GOES[k] === x.d) : x.k === 'king' ? 'K' : x.k ? 'o' : x.c)).join(''));
const more = (run, tray = 'dot dot dot') => { run.fight.tray = tray.split(' ').map((s) => (s === '-' ? null : { s, c: 0 })); run.fight.need = run.fight.tray.filter(Boolean).length; };
/** Some of the maps, one fight after another, with a test player: `each(run, events)` after every move. */
const tour = (id, each, { n = 16, how = 'casual', maps = Object.keys(G.MAP).filter((m) => !G.MAP[m].proto), hearts = 9, crowns = [] } = {}) => { for (let k = 0; k < n; k++) { const run = G.newRun({ seed: `${id}${k}`, fights: [id], map: maps[k % maps.length], token: 1 + (k % 5), hearts, crowns }); const rand = B.dice(id + k); each(run, G.start(run)); B.fight(run, how, rand, (ev) => each(run, ev), 400); } };

test('Dizzy spins the board: everything falls to the side it leaned to, which is down then', () => {
  let x = lands(['1.2.....', E, E, E, E, E, E, '3......'.padEnd(8, '.')], [], { moves: [{ k: 'tumble', side: 'right', n: 0 }], fight: 'dizzy', r: 4, c: 7 }); assert.deepEqual(see(x.run), [E, E, E, E, E, E, '.......1', '3..0...2']);
  x = lands(['1.2.....', E, E, E, E, E, E, E], [], { moves: [{ k: 'tumble', side: 'left', n: 0 }], fight: 'dizzy', r: 4, c: 0 }); assert.deepEqual(see(x.run), [E, E, E, E, E, E, '2.......', '1...0...']);
  const e = one(x.ev, 'tumble'); assert.deepEqual([e.way, e.falls, e.stones], ['back', [[spot(5, 0), spot(6, 0)]], []]);
});
test('what falls the furthest turns to stone, and only from three squares on', () => {
  const lines = ['1.......', '.2......', '..3.....', '....4...', '.....1..', E, E, E]; let x = lands(lines, [], { moves: [{ k: 'tumble', side: 'right', n: 2 }], fight: 'dizzy' }); assert.equal(see(x.run)[7], '0..143oo'); assert.equal(one(x.ev, 'tumble').stones.length, 2);
  x = lands(lines, [], { moves: [{ k: 'tumble', side: 'right', n: 9 }], fight: 'dizzy' }); assert.equal(see(x.run)[7], '0..1oooo'); assert.equal(x.run.stats.stones, 4); x = lands(['o.......', E, E, E, E, E, E, E], [], { moves: [{ k: 'tumble', side: 'right', n: 9 }], fight: 'dizzy' }); assert.equal(one(x.ev, 'tumble').stones.length, 0);
});
test('a spin that turns nothing to stone knocks Dizzy out, and lines it fills pop', () => {
  const lines = ['.....1..', '......1.', '......1.', '......1.', '......1.', '......1.', '......1.', E]; const { run, ev } = lands(lines, [], { moves: [{ k: 'tumble', side: 'right', n: 3 }], fight: 'dizzy', left: 1600 }); assert.deepEqual(one(ev, 'pop').rows, [7]); one(ev, 'knock'); assert.deepEqual([run.fight.knock, run.fight.marks], [1, null]);
  run.fight.board = set(ROW).fight.board; more(run); const { gain } = G.preview(run, 0, 7, 0); const p = one(G.place(run, 0, 7, 0), 'pop'); assert.deepEqual([p.gain, p.knock, gain], [2 * Math.round(100 * p.times), true, p.gain]); G.place(run, 1, 0, 0); const next = G.place(run, 2, 0, 7); one(next, 'wake'); assert.equal(run.fight.knock, 0);
  assert.equal(all(lands([E, E, E, E, E, E, E, E], [], { moves: [{ k: 'tumble', side: 'right', n: 3 }], fight: 'dizzy' }).ev, 'knock').length, 0);
});
test('a map that can’t be turned rocks to one side and back', () => { for (const map of ['tower', 'heart', 'jumbo']) { const run = G.newRun({ seed: map, fights: ['dizzy'], map }); G.start(run); const f = run.fight; const m = G.MAP[map]; f.board = m.on.map(() => null); const row = m.rows[4]; f.board[row[0]] = { c: 1 }; Object.assign(f, { marks: [], moves: [{ k: 'tumble', side: 'right', n: 0 }], need: 1 }); f.tray = [{ s: 'dot', c: 2 }, null, null]; const e = one(G.place(run, 0, 1, 1), 'tumble'); assert.equal(e.way, null); assert.equal(f.board[row[row.length - 1]].c, 1); } });
test('a spin never brings more stones than its phase says, and there is a way to be rid of all of them', () => { let [n, clean] = [0, 0]; tour('dizzy', (run, ev) => { for (const e of all(ev, 'tumble')) { n++; if (!e.stones.length) clean++; assert.ok(e.stones.length <= 7); assert.ok(e.falls.every(([i, to]) => G.mapOf(run).on[i] && G.mapOf(run).on[to])); } }); assert.ok(n > 60 && clean > 3, `${n} ${clean}`); });

test('the squares that look cracked before a spin are the ones that turn to stone', () => {
  const rand = B.dice('cracks'); let [few, tied, none] = [0, 0, 0];
  for (let k = 0; k < 900; k++) {
    const thick = 0.03 + 0.42 * rand(); const lines = Array.from({ length: 8 }, (_, r) => Array.from({ length: 8 }, (_, c) => (r === c || rand() > thick ? '.' : rand() < 0.15 ? 'o' : '1')).join(''));
    const move = { k: 'tumble', side: k % 2 ? 'left' : 'right', n: 1 + (k % 8), lot: k % 40 }; const { run, ev } = lands(lines, [], { moves: [move], fight: 'dizzy', r: 0, c: 0 }); const e = one(ev, 'tumble');
    if (ev.slice(0, ev.indexOf(e)).some((x) => x.t === 'pop')) continue;
    const before = set(lines, { fight: 'dizzy' }).fight.board; before[0] = { c: 1 }; const { falls, far, most } = G.tumbling(before, move.side); const to = Object.fromEntries(falls); const turn = G.mapOf(run).ways[e.way];
    assert.deepEqual(G.doomed(before, move).map((i) => turn[to[i]]), e.stones); assert.equal(e.stones.length, Math.min(move.n, most, far.length));
    if (!far.length) none++; else if (far.length <= e.stones.length) few++; else tied++;
  }
  assert.ok(few > 100 && tied > 100 && none > 5, `${few} ${tied} ${none}`);
});
test('a spin keeps to what it showed: a block that is out of the way changes nothing', () => {
  const lines = ['1.......', '1.......', '1.......', '1.......', '1.......', E, E, E]; const shown = new Set();
  for (let lot = 0; lot < 40; lot++) { const { fight } = set(lines, { fight: 'dizzy' }); const move = { side: 'right', n: 3, lot }; const was = G.doomed(fight.board, move); assert.equal(was.length, 3); fight.board[spot(7, 7)] = { c: 1 }; assert.deepEqual(G.doomed(fight.board, move), was); was.forEach((i) => shown.add(i)); }
  assert.equal(shown.size, 5);
});

test('with Double Trouble every block lands twice, and the copy takes only what is free', () => {
  const run = set(B0, { fight: 'double', tray: 'v3 dot h2', twice: true }); let e = one(G.place(run, 0, 2, 1), 'place'); assert.deepEqual([e.cells, e.twin], [[17, 25, 33], [22, 30, 38]]); run.fight.board[spot(7, 5)] = { c: 3 }; e = one(G.place(run, 1, 7, 2), 'place'); assert.deepEqual([e.cells, e.twin], [[58], []]); e = one(G.place(run, 2, 5, 3), 'place'); assert.deepEqual([e.cells, e.twin, see(run)[5]], [[43, 44], [], '...00...']);
});
test('half a row is a whole row there, and one block can pop two columns', () => {
  let run = set([E, E, E, E, E, E, E, '..1111..'], { fight: 'double', tray: 'h2 dot dot', twice: true }); assert.deepEqual(G.preview(run, 0, 7, 0).rows, [7]); assert.deepEqual(one(G.place(run, 0, 7, 0), 'pop').rows, [7]);
  run = set([E, '1......1', '1......1', '1......1', '1......1', '1......1', '1......1', '1......1'], { fight: 'double', tray: 'dot dot dot', twice: true }); const see0 = G.preview(run, 0, 0, 0); const p = one(G.place(run, 0, 0, 0), 'pop'); assert.deepEqual([p.cols, p.gain, see0.gain, see0.twin], [[0, 7], 250, 250, [7]]);
});
test('a copy covers its mark too, and all stones blocked knock them out', () => { const marks = [{ i: 1, way: 'mirror' }, { i: 6, way: 'mirror' }]; const run = set(B0, { fight: 'double', tray: 'dot - -', twice: true, marks: marks.map((m) => ({ g: 0, ...m })), moves: [] }); const ev = G.place(run, 0, 0, 1); assert.deepEqual(one(ev, 'place').covered.sort(), [1, 6]); assert.equal(one(ev, 'land').perfect, true); one(ev, 'knock'); assert.equal(all(ev, 'hit').length, 0); assert.equal(run.fight.knock, 1); });
test('the copy of a block with a hammer crushes stones as well', () => { const run = set(['oo....oo', E, E, E, E, E, E, E], { fight: 'double', tray: 'q3 dot dot', twice: true }); const e = one(G.place(run, 0, 0, 0), 'place'); assert.deepEqual([e.crushed.sort((a, b) => a - b), e.twin.length], [[0, 1, 6, 7], 9]); });
test('their board begins as its own mirror image, on every map and without a full line', () => { for (const map of G.MAPS) for (const pic of Object.keys(G.picsOf(map))) for (const token of [1, 3]) { const run = G.newRun({ seed: map.id + pic, fights: ['double'], map: map.id, token }); run.fights[0].pic = pic; G.start(run); const { board } = run.fight; const way = map.ways[map.flips]; if (!(run.map === 'zigzag' && token === 3)) assert.ok(map.cells.every((i) => !!board[i] === !!board[way[i]] && board[i]?.c === board[way[i]]?.c), `${map.id} ${pic}`); assert.equal([...map.rows, ...map.cols].filter((l) => l.every((i) => board[i] && !G.isStone(board[i]))).length, 0, `${map.id} ${pic}`); } });

test('a guard takes one step with every block, and stops at what is in his way', () => {
  const run = stage([E, '..v.....', E, '......<.', '..1.....', E, E, E], { fight: 'king', tray: 'dot dot dot' }); let e = one(G.place(run, 0, 7, 7), 'march'); assert.deepEqual(see(run).slice(1, 5), [E, '..v.....', '.....<..', '..1.....']); assert.deepEqual([e.steps.length, e.stays], [2, []]);
  e = one(G.place(run, 1, 7, 6), 'march'); assert.deepEqual(see(run).slice(2, 5), [E, '..v.<...', '..1.....']); e = one(G.place(run, 2, 7, 5), 'march'); assert.deepEqual([see(run)[3], e.stays], ['..v<....', [spot(3, 2)]]);
});
test('guards behind each other all move, and one at the edge stays there', () => { const run = stage(['v.......', 'v.......', E, E, E, E, E, '.......v'], { fight: 'king', tray: 'dot dot dot' }); const e = one(G.place(run, 0, 4, 4), 'march'); assert.deepEqual([see(run)[0], see(run)[1], see(run)[2], see(run)[7]], [E, 'v.......', 'v.......', '.......v']); assert.deepEqual(e.stays, [63]); });
test('a line with guards in it pops: a strike, and the last one down knocks the King out', () => {
  const run = stage([E, E, E, E, E, '3.......', '3.......', '.v11v111'], { fight: 'king', tray: 'dot dot dot', left: 3000 }); const see0 = G.preview(run, 0, 7, 0); assert.deepEqual(see0.men.sort(), [57, 60]); const ev = G.place(run, 0, 7, 0); const s = one(ev, 'strike'); assert.deepEqual([s.guards, s.king, s.gain], [2, false, 2 * G.STRIKE]); one(ev, 'knock'); assert.equal(run.fight.knock, 2); assert.equal(run.fight.left, 3000 - 100 - 2 * G.STRIKE);
  G.place(run, 1, 0, 0); assert.equal(all(G.place(run, 2, 0, 7), 'wake').length, 0); assert.equal(run.fight.knock, 1); more(run, 'dot - -'); one(G.place(run, 0, 3, 3), 'wake');
  const two = stage([E, 'v.......', E, E, E, E, E, '.v111111'], { fight: 'king', tray: 'dot dot dot' }); assert.equal(all(G.place(two, 0, 7, 0), 'knock').length, 0);
});
test('a guard who walks into the last gap of a line pops it', () => { const run = stage([E, E, E, E, E, E, '...v....', '111.1111'], { fight: 'king', tray: 'dot dot dot' }); const ev = G.place(run, 0, 0, 0); assert.deepEqual(one(ev, 'pop').rows, [7]); one(ev, 'strike'); assert.deepEqual(ev.map((e) => e.t).filter((t) => ['march', 'pop', 'strike', 'knock'].includes(t)), ['march', 'pop', 'strike', 'knock']); });
test('guards who are still there when the next ones come turn to stone', () => { const run = stage([E, E, E, '...v....', '...1....', E, E, E], { fight: 'king', tray: 'dot - -', marks: [{ i: 0, g: 0, way: 'guard', d: 'down' }, { i: 7, g: 1, way: 'guard', d: 'down' }], moves: [] }); const ev = G.place(run, 0, 7, 7); assert.deepEqual(one(ev, 'dig').cells, [27]); assert.deepEqual([see(run)[0], see(run)[3]], ['v......v', '...o....']); assert.equal(run.fight.board[27].s, 'knight'); });
test('no way in for any of them knocks the King out too', () => { const run = stage(B0, { fight: 'king', tray: 'dot - -', marks: [{ i: 0, g: 0, way: 'guard', d: 'down' }], moves: [] }); const ev = G.place(run, 0, 0, 0); assert.equal(one(ev, 'land').perfect, true); one(ev, 'knock'); assert.equal(run.fight.board.some(G.walks), false); });
test('the King walks 2 by 2 over whatever is there, and turns around at the edge', () => {
  const run = stage([E, E, E, 'KK......', 'KK......', '1o......', E, E], { fight: 'king', bar: 4, tray: 'dot dot dot' }); let e = one(G.place(run, 0, 0, 7), 'march'); assert.deepEqual([e.king.crushed, see(run)[3], see(run)[4], see(run)[5]], [[40, 41], E, 'KK......', 'KK......']);
  G.place(run, 1, 0, 6); G.place(run, 2, 0, 5); assert.equal(see(run)[7], 'KK......'); more(run); e = one(G.place(run, 0, 0, 4), 'march'); assert.deepEqual([e.king.d, see(run)[5], see(run)[7]], ['up', 'KK......', E]);
});
test('one line takes all of the King, and that is worth a lot', () => { const run = stage([E, E, E, E, E, E, 'KK......', 'KK.11111'], { fight: 'king', bar: 4, tray: 'dot dot dot', left: 5000 }); const ev = G.place(run, 0, 7, 2); const s = one(ev, 'strike'); assert.deepEqual([s.king, s.gain, s.men.length], [true, G.KING, 4]); one(ev, 'knock'); assert.equal(run.fight.board.some(Boolean), false); });
test('the King comes down on what is there, and leaves a statue where he stood', () => { let x = lands([E, E, E, '..11....', E, E, E, E], [], { moves: [{ k: 'king', cells: [18, 19, 26, 27], d: 'down' }], fight: 'king', bar: 4 }); assert.deepEqual([one(x.ev, 'king').crushed, see(x.run)[2], see(x.run)[3]], [[26, 27], '..KK....', '..KK....']); const run = stage([E, 'KK......', 'KK......', E, E, E, E, E], { fight: 'king', bar: 4, tray: 'dot - -', marks: [], moves: [{ k: 'king', cells: [36, 37, 44, 45], d: 'up' }] }); one(G.place(run, 0, 0, 7), 'dig'); assert.equal(run.fight.board.filter((c) => c?.k === 'stone').length, 4); assert.equal(run.fight.board.filter((c) => c?.k === 'king').length, 4); });
test('a broken bar and a lost heart send everyone who walks home', () => { let run = stage([E, 'v.......', E, E, E, E, '1.......', '.1111111'], { fight: 'king', left: 50 }); one(G.place(run, 0, 7, 0), 'bar'); assert.equal(run.fight.board.some(G.walks), false); run = stage(FULL.map((l, r) => (r ? l : l)), { fight: 'king', tray: 'dot q3 q3', swaps: 0 }); const i = run.fight.board.findIndex((x) => x); run.fight.board[i] = { c: -1, k: 'guard', d: 'up', n: 0 }; const ev = G.place(run, 0, 0, 0); one(ev, 'heart'); assert.equal(run.fight.board.some(G.walks), false); });
test('a guard in a full line that waits is caught in it', () => { const run = stage([E, E, E, 'v111111.', E, E, E, E], { fight: 'king', tray: 'dot dot dot', crowns: 'megaphone scoops' }); assert.equal(one(G.place(run, 0, 3, 7), 'ripe').left, 2); assert.equal(see(run)[3], 'v1111110'); G.place(run, 1, 7, 7); assert.equal(see(run)[3], 'v1111110'); });
test('guards come in at the edge, one lane each, and the King always has a place', () => { const seen = { down: 0, right: 0, left: 0, king: 0 }; tour('king', (run, ev) => { const map = G.mapOf(run); for (const e of all(ev, 'mark')) { for (const m of e.marks) { seen[m.d]++; const lane = m.d === 'down' ? map.cols[m.i & 7] : map.rows[m.i >> 3]; assert.equal(m.i, m.d === 'left' ? lane[lane.length - 1] : lane[0]); } assert.equal(new Set(e.marks.map((m) => m.i)).size, e.marks.length); for (const m of e.moves) { seen.king++; assert.equal(m.cells.length, 4); assert.ok(m.cells.every((i) => map.on[i])); } } for (const e of all(ev, 'march')) if (e.king) assert.ok(e.king.to.every((i) => map.on[i])); }); assert.ok(Object.values(seen).every((n) => n > 8), JSON.stringify(seen)); });
test('the King is never cut in half: not by paint, by gravity, or by Demo', () => {
  let run = stage([E, E, E, E, '.KK.....', '.KK.....', E, '.1111111'], { fight: 'king', bar: 4, tray: 'dot dot dot', crowns: 'chameleon' }); let e = one(G.place(run, 0, 7, 0), 'pop'); assert.ok(e.splash.every((i) => !G.walks(run.fight.board[i]))); assert.equal(run.fight.board.filter((x) => x?.k === 'king').length, 4);
  run = stage([E, '.1......', '.KK.....', '.KK.....', E, '..1.....', E, E], { fight: 'king', bar: 4 }); run.boosters = ['gravity']; e = one(G.use(run, 0, null), 'gravity'); assert.deepEqual(see(run), [E, '.1......', '.KK.....', '.KK.....', E, E, E, '..1.....']); assert.deepEqual(e.falls, [[spot(5, 2), spot(7, 2)]]);
  run = stage(['.KK.....', '.KK.....', E, E, E, E, E, E], { fight: 'king', bar: 4, tray: 'dot - -', marks: [], moves: [{ k: 'push', way: 'row', n: 0, by: 1 }] }); assert.equal(one(G.place(run, 0, 4, 4), 'dig').cells.length, 4); assert.equal(run.fight.board.some((x) => x?.k === 'king'), false); // the statue of him is stone, and that may be cut
  run = stage([E, E, '.KK.....', '.KK.....', E, E, E, E], { fight: 'king', bar: 4 }); run.fight.board[spot(2, 1)] = null; assert.equal(one(G.place(run, 0, 7, 7), 'dig').cells.length, 3); assert.equal(G.menOf(run.fight.board).length, 0);
});
test('a booster that takes the last guard knocks the King out as well', () => { const run = stage([E, E, '...v....', E, E, E, E, E], { fight: 'king' }); run.boosters = ['hammer']; const ev = G.use(run, 0, spot(2, 3)); assert.deepEqual(one(ev, 'smash').cells, [spot(2, 3)]); one(ev, 'knock'); });
for (const some of [['double', 'king'], ['dizzy', 'mouse'], ['stoplight', 'twins'], ['mochi', G.LAST]]) test(`the preview says what the rules do, copies and guards too (${some.join(', ')})`, () => { let n = 0; for (const id of some) tour(id, (run) => { const f = run.fight; if (f.phase !== 'play') return; const k = f.tray.findIndex((p) => p && !p.hid); if (k < 0 || f.asks) return; const m = G.mapOf(run); const spots = m.cells.filter((i) => G.fits(f.board, f.tray[k].s, i >> 3, i & 7, G.hammer(run, f.tray[k].s))); if (!spots.length) return; const i = spots[(n * 7) % spots.length]; const p = G.preview(run, k, i >> 3, i & 7); const copy = JSON.parse(JSON.stringify(run)); const ev = G.place(copy, k, i >> 3, i & 7); const e = one(ev, 'place'); assert.deepEqual([p.cells, p.twin], [e.cells, e.twin]); const pop = ev[ev.findIndex((x) => x.t === 'pop' || x.t === 'march' || x.t === 'deal')]; if (p.lines.length) { assert.deepEqual([p.rows, p.cols, p.gain], [pop.rows, pop.cols, pop.gain]); n++; } n++; }, { n: 8 }); assert.ok(n > 100, `${n}`); });
test('a new tray is never a dead end, whatever walks or lands twice', () => {
  // Every way to place the tray, until one works. It goes by the real rules, on copies of the run.
  const works = (run) => { const { no } = run.fight; let left = 700; const go = (now) => { const f = now.fight; if (f.phase !== 'play' || f.no !== no) return true; for (const k of f.tray.flatMap((p, i) => (p ? [i] : []))) for (let i = 0; i < G.mapOf(now).on.length; i++) { const s = f.tray[k].s; if (!G.fits(f.board, s, i >> 3, i & 7, G.lies(now, f.tray[k], k))) continue; if (--left < 0) return null; const copy = JSON.parse(JSON.stringify(now)); const ev = G.place(copy, k, i >> 3, i & 7); if (ev.some((e) => e.t === 'tight' || e.t === 'heart')) continue; const end = go(copy); if (end !== false) return end; } return false; }; return go(run); };
  let [n, open] = [0, 0]; for (const [id, crowns = []] of [['double'], ['king'], ['dizzy'], ['mouse'], ['stoplight'], ['mochi'], ['belts'], ['dropzone'], ['huge'], ['hail', ['avalanche']], ['hail', ['wrecker']], ['dropzone', ['avalanche']]]) tour(id, (run, ev) => { const e = ev.findLast((x) => x.t === 'deal'); if (!e || e.small || run.fight.phase !== 'play' || run.fight.board.filter(Boolean).length < G.mapOf(run).cells.length * 0.45) return; const end = works(run); if (end === null) open++; else { n++; assert.equal(end, true, `${id} ${run.map} ${see(run).join('/')} ${e.tray.map((p) => p.s)}`); } }, { n: 8, how: 'hasty', crowns }); assert.ok(n > 120, `${n} ${open}`);
});

// ---- the champions' tricks, and the last one's turn
const mouse = (run, i, more = {}) => { run.fight.board[i] = { c: -1, k: 'mouse', n: 0 }; run.fight.guest = { i, d: 'right', eats: 1, ate: [{ i, c: 0 }], ...more }; return run; };
const crane = (lines, m, rest = {}) => { const run = set(lines, { fight: 'rivet', tray: 'dot - -', marks: [], moves: [{ k: 'crane', high: 1, wide: 4, at: 0, ...m }], ...rest }); return run; };
test('a load falls over the column where it hangs, until something is in its way, and turns to stone', () => {
  const run = crane([E, E, E, E, E, E, '...11...', E]); G.aim(run, 2); const ev = G.place(run, 0, 0, 7); const e = one(ev, 'crane'); assert.deepEqual([e.at, e.cells, e.smash, e.good, e.stones], [2, [42, 43, 44, 45], false, false, [42, 43, 44, 45]]); assert.equal(text(run)[5], '..oooo..'); assert.equal(run.fight.board[42].s, 'girder'); assert.equal(all(ev, 'knock').length, 0);
  const high = crane(['..1.....', E, E, E, E, E, E, E], { at: 1 }); const s = one(G.place(high, 0, 7, 7), 'crane'); assert.deepEqual([s.smash, s.cells], [true, [1, 2, 3, 4]]); assert.equal(text(high)[0], '.oooo...');
});
test('a load that fills a line pops it and knocks Rivet out, and only what sticks out is left', () => {
  let run = crane([E, E, E, E, E, E, E, '1111....'], { at: 4 }); let ev = G.place(run, 0, 0, 0); assert.deepEqual([one(ev, 'crane').good, one(ev, 'crane').stones, one(ev, 'pop').rows], [true, [], [7]]); one(ev, 'knock'); assert.equal(text(run)[7], E); assert.equal(run.stats.stones, 0);
  run = crane([E, E, E, E, E, E, '1.1.....', '1111....'], { high: 2, at: 4 }); ev = G.place(run, 0, 0, 0); assert.deepEqual([one(ev, 'crane').stones, text(run)[6], text(run)[7]], [[52, 53, 54, 55], '1.1.....', E]); // the stones of his other girder break beside the line that pops
  run = crane([E, E, E, E, E, E, E, '1111.111'], { high: 4, wide: 1, at: 4 }); ev = G.place(run, 0, 0, 0); assert.equal(one(ev, 'crane').cells.length, 4); one(ev, 'knock');
});
test('the player picks the column, of those where it can land', () => {
  const run = crane(B0); G.aim(run, 4); assert.equal(run.fight.moves[0].at, 4); for (const c of [5, 9, -1, 2.5]) G.aim(run, c); assert.equal(run.fight.moves[0].at, 4); assert.deepEqual(G.spotsOf(run.fight.moves[0]), [0, 1, 2, 3, 4]); G.aim(set(B0), 2);
  for (const map of G.MAPS) { const r = G.newRun({ seed: map.id, fights: ['rivet'], map: map.id }); G.start(r); for (const m of [{ high: 1, wide: Math.max(3, map.w >> 1) }, { high: 2, wide: Math.max(3, map.w >> 1) }, { high: 4, wide: 1 }]) assert.ok(G.spotsOf(m).length >= 3, map.id); }
});
test('where his load is going to land is where it lands, on every map', () => {
  let n = 0; tour('rivet', (run) => { const f = run.fight; const m = f.phase === 'play' && !f.knock && f.need === 1 && f.moves?.find((x) => x.k === 'crane'); const k = f.tray.findIndex((p) => p); if (!m || f.ripe) return; const copy = JSON.parse(JSON.stringify(run)); const p = B.plan(copy, 'careful', B.dice('x')); if (!p || p.stash || p.turns || p.slot !== k) return; const all1 = G.spotsOf(m); G.aim(copy, all1[n % all1.length]); const x = G.preview(copy, k, p.r, p.c); if (x.waits) return;
    const see1 = G.fallOf(copy, copy.fight.moves[0], copy.fight.moves[0].at, G.strewn(copy, G.boardAfter(copy, k, p.r, p.c, x))); const ev = G.place(copy, k, p.r, p.c); const e = ev.find((y) => y.t === 'crane'); if (!e || ev.slice(0, ev.indexOf(e)).filter((y) => y.t === 'pop').length > (x.lines.length ? 1 : 0)) return; n++; assert.deepEqual([e.cells, e.smash, e.good], [see1.cells, see1.smash, see1.rows.length + see1.cols.length > 0]); }); assert.ok(n > 40, `${n}`);
});
test('the wrecking ball hits the other side: squares turn to stone, and stones break. Not after a good drop', () => {
  const run = crane([E, E, E, E, E, '......12', 'o1....11', '1o....oo'], { high: 2, ball: 1, at: 0 }); const ev = G.place(run, 0, 0, 7); const b = one(ev, 'ball'); assert.deepEqual([b.left, b.cells, b.broke], [6, [7], []]); // the dot at the top is in its way
  const free1 = crane([E, E, E, E, E, '......12', 'o1....o1', '1o....oo'], { high: 2, ball: 1, at: 0 }); const hit = one(G.place(free1, 0, 0, 0), 'ball'); assert.deepEqual([hit.left, hit.cells, hit.broke], [6, [46, 47], []]); assert.equal(text(free1)[5].slice(6), 'oo');
  const good = crane([E, E, E, E, E, E, E, '....1111'], { ball: 1, at: 0 }); assert.equal(all(G.place(good, 0, 0, 7), 'ball').length, 0);
});

test('Sprinkles jumps on a square, and eats the next one with every block', () => {
  const run = set([E, E, E, '1234....', E, E, E, E], { fight: 'mouse', tray: 'dot - -', marks: [{ i: 24, g: 0, way: 'burrow', eats: 1 }], moves: [] }); G.place(run, 0, 7, 7); assert.deepEqual([run.fight.guest.i, run.fight.guest.d, run.fight.board[24].k], [24, 'right', 'mouse']); assert.equal(G.nextBite(run), 25); more(run);
  const e = one(G.place(run, 0, 7, 0), 'gnaw'); assert.deepEqual(e.steps, [{ from: 24, to: 25, c: 2 }]); assert.deepEqual([see(run)[3], run.fight.guest.ate.length, G.nextBite(run)], ['.o34....', 2, 26]);
});
test('a pop of his line sends him home hungry: all he ate pays, and he is knocked out', () => {
  const run = mouse(set([E, E, E, E, E, E, '3.......', '....1111'], { fight: 'mouse', tray: 'h3 dot dot' }), 56, { ate: [{ i: 40, c: 1 }, { i: 48, c: 1 }, { i: 56, c: 0 }], eats: 1 }); const { left } = run.fight; const ev = G.place(run, 0, 7, 1); const x = one(ev, 'faint'); assert.deepEqual([x.popped, x.gain, x.ate.length], [true, 3 * G.CRUMB, 3]); one(ev, 'knock'); assert.equal(run.fight.guest, null); assert.equal(run.fight.left, left - 100 - 3 * G.CRUMB); assert.equal(text(run)[7], E);
});
test('with nothing left to eat he faints too, but over one free square he hops', () => {
  let run = mouse(set([E, E, E, E, E, E, E, E], { fight: 'mouse' }), 27); let ev = G.place(run, 0, 7, 7); assert.equal(one(ev, 'faint').popped, false); one(ev, 'knock');
  run = mouse(set([E, E, E, '.....1..', E, E, E, E], { fight: 'mouse' }), 27); ev = G.place(run, 0, 7, 7); assert.deepEqual(one(ev, 'gnaw').steps, [{ from: 27, to: 29, c: 1 }]); one(ev, 'faint'); // that was the last one
});
test('if he is still there when he comes again, his tunnel is full of sugar cubes', () => {
  const run = mouse(set([E, E, E, '....11..', E, E, E, E], { fight: 'mouse', tray: 'dot - -', marks: [{ i: 60, g: 0, way: 'burrow', eats: 1 }], moves: [] }), 27, { ate: [24, 25, 26, 27].map((i) => ({ i, c: 1 })) }); const ev = G.place(run, 0, 7, 0); const s = one(ev, 'spit'); assert.deepEqual([s.i, s.cells], [28, [24, 25, 26, 27, 28]]); assert.equal(text(run)[3], 'ooooo1..'); assert.equal(run.fight.board[24].s, 'sugar');
});
test('to pop the square he wants only stops him, and Sprinkles never eats what isn’t there', () => {
  const run = set([E, E, E, E, E, E, E, '.1111111'], { fight: 'mouse', tray: 'dot dot -', marks: [{ i: 60, g: 0, way: 'burrow', eats: 1 }], moves: [] }); G.place(run, 0, 7, 0); const ev = G.place(run, 1, 0, 0); assert.deepEqual([one(ev, 'land').perfect, all(ev, 'knock').length, run.fight.guest], [true, 0, null]);
  let [bites, out, full] = [0, 0, 0]; tour('mouse', (r, evs) => { const f = r.fight; const at1 = f.board.flatMap((x, i) => (x?.k === 'mouse' ? [i] : [])); assert.deepEqual(at1, f.guest ? [f.guest.i] : []); bites += all(evs, 'gnaw').reduce((s, e) => s + e.steps.length, 0); out += all(evs, 'faint').length; for (const e of all(evs, 'spit')) { full++; assert.ok(e.cells.length <= 16); } }, { hearts: 3 }); assert.ok(bites > 60 && out > 15 && full > 1, `${bites} ${out} ${full}`);
});

const halves = (a, b, g = 0) => [{ i: a, g, way: 'half', side: 'left' }, { i: b, g, way: 'half', side: 'right' }];
test('both halves of a heart in time, and Sweetheart is knocked out', () => {
  const run = set([E, '.2222222', E, E, E, '.3333333', E, E], { fight: 'sweetheart', tray: 'dot dot dot', marks: halves(12, 44), moves: [], fuse: 2 }); let ev = G.place(run, 0, 1, 0); assert.equal(all(ev, 'whole').length + all(ev, 'knock').length, 0); ev = G.place(run, 1, 5, 0); assert.deepEqual(one(ev, 'whole').cells, [12, 44]); one(ev, 'knock'); assert.equal(run.fight.marks, null);
});
test('the halves stay for two trays. Only one of them, and she cries: her bar fills up a little, and the other half is stone', () => {
  const run = set([E, '.2222222', E, E, E, '.333333.', E, E], { fight: 'sweetheart', tray: 'dot - -', marks: halves(12, 44), moves: [], fuse: 2 }); const { size: s } = G.phaseOf(run); let ev = G.place(run, 0, 1, 0); assert.deepEqual([all(ev, 'cry').length, run.fight.fuse, !!run.fight.marks], [0, 1, true]); const { left } = run.fight; more(run, 'dot - -'); run.fight.left = left; ev = G.place(run, 0, 7, 7); const c = one(ev, 'cry'); assert.deepEqual([c.cells, run.fight.board[44].k, one(ev, 'leak').from], [[44], 'stone', 'tears']); assert.equal(run.fight.left, Math.min(s, left + Math.round(s * G.TEARS)));
  const none = set([E, '.222222.', E, E, E, '.333333.', E, E], { fight: 'sweetheart', tray: 'dot - -', marks: halves(12, 44), moves: [], fuse: 1 }); ev = G.place(none, 0, 7, 7); assert.equal(all(ev, 'cry').length, 0); assert.deepEqual([one(ev, 'land').came.length, none.fight.board[12].k, none.fight.board[44].k], [2, 'stone', 'stone']);
});
test('the two halves of a heart are never in one line, and always on squares of the player’s', () => { let n = 0; tour('sweetheart', (run, ev) => { for (const e of all(ev, 'mark')) for (const two of G.heartsOn(e.marks)) { n++; assert.equal(two.length, 2); const [a, b] = two.map((m) => m.i); assert.ok(a >> 3 !== b >> 3 && (a & 7) !== (b & 7)); assert.ok(two.every((m) => run.fight.board[m.i]?.c >= 0)); } }); assert.ok(n > 40, `${n}`); });

const lit = (on, lines, rest = {}) => set(lines, { fight: 'stoplight', lamp: { on, n: 0 }, ...rest });
test('on red a pop costs stones, on green it pays double', () => {
  let run = lit('red', ROW); assert.equal(G.preview(run, 0, 7, 0).gain, 100); let ev = G.place(run, 0, 7, 0); const c = one(ev, 'cones'); assert.equal(c.cells.length, G.phaseOf(run).trick.cones); assert.ok(c.cells.every((i) => run.fight.board[i].s === 'cone')); assert.equal(one(ev, 'pop').gain, 100);
  run = lit('green', ROW); assert.equal(G.preview(run, 0, 7, 0).gain, 200); ev = G.place(run, 0, 7, 0); assert.deepEqual([one(ev, 'pop').gain, one(ev, 'pop').green, one(ev, 'lamps').n, all(ev, 'cones').length], [200, true, 1, 0]);
});
test('enough lines on one green light knock him out, and the light stays green till he wakes up', () => {
  const run = lit('green', [E, E, E, E, E, '.1111111', '.1111111', '.1111111'], { tray: 'v3 dot dot' }); const ev = G.place(run, 0, 5, 0); assert.deepEqual([one(ev, 'lamps').n, one(ev, 'lamps').need], [3, 3]); one(ev, 'knock'); assert.equal(run.fight.lamp.on, 'green'); G.place(run, 1, 0, 0); const next = G.place(run, 2, 0, 7); assert.equal(all(next, 'lamp').length, 0); assert.equal(run.fight.lamp.on, 'green'); assert.equal(G.preview({ ...run, fight: { ...run.fight, combo: 0, board: set(ROW).fight.board, tray: [{ s: 'dot', c: 0 }, null, null] } }, 0, 7, 0).gain, 200); // not four times as much
});
test('his light changes with every tray, and in the last bar with every block', () => {
  const run = lit('red', B0, { tray: 'dot dot -' }); assert.equal(all(G.place(run, 0, 0, 0), 'lamp').length, 0); assert.equal(one(G.place(run, 1, 0, 3), 'lamp').on, 'green'); const last = lit('red', B0, { bar: 4 }); assert.equal(one(G.place(last, 0, 0, 0), 'lamp').on, 'green'); assert.equal(one(G.place(last, 1, 0, 3), 'lamp').on, 'red');
});
test('the lamps of the combo wait while it is red', () => { const run = lit('red', B0, { combo: 3, lamps: 1 }); const ev = G.place(run, 0, 0, 0); assert.equal(all(ev, 'cold').length, 0); assert.equal(run.fight.lamps, 1); const green = lit('green', B0, { combo: 3, lamps: 1 }); one(G.place(green, 0, 0, 0), 'cold'); });

const two = (lines, left, rest = {}) => set(lines, { fight: 'twins', duo: { left, out: -1, no: 0, up: false }, left: left[0] + left[1], ...rest });
test('red squares hurt Spark, blue ones Splash, and all the others both', () => {
  let run = two([E, E, E, E, E, E, '1.......', '.0000000'], [900, 900]); let h = one(G.place(run, 0, 7, 0), 'hit'); assert.deepEqual(h.duo, [800, 900]); run = two([E, E, E, E, E, E, '1.......', '.3333333'], [900, 900], { tray: 'dot dot dot' }); run.fight.tray[0].c = 3; h = one(G.place(run, 0, 7, 0), 'hit'); assert.deepEqual(h.duo, [900, 800]); run = two([E, E, E, E, E, E, '1.......', '.1111111'], [900, 900]); run.fight.tray[0].c = 1; assert.deepEqual(one(G.place(run, 0, 7, 0), 'hit').duo, [850, 850]);
  run = two([E, E, E, E, E, E, '1.......', '.0000000'], [30, 900]); const ev = G.place(run, 0, 7, 0); assert.deepEqual([one(ev, 'hit').duo, one(ev, 'down').k], [[0, 830], 0]); // what is too much for him hurts her
});
test('one of them down: the other helps up again after the next tray, but only once', () => {
  const run = two(B0, [0, 900], { tray: 'dot - -' }); Object.assign(run.fight.duo, { out: 0, no: 1 }); const s = G.phaseOf(run).size; const up = one(G.place(run, 0, 7, 7), 'up'); const plus = Math.round((G.HELP * s) / 2); assert.deepEqual([up.k, up.duo, run.fight.left], [0, [plus, 900], 900 + plus]); Object.assign(run.fight, { left: 900 }); Object.assign(run.fight.duo, { left: [0, 900], out: 0, no: run.fight.no }); more(run, 'dot - -'); assert.equal(all(G.place(run, 0, 5, 5), 'up').length, 0);
});
test('both down before that is a double knock-out: the next bar begins with them out cold', () => {
  const run = two([E, E, E, E, E, E, '1.......', '.3333333'], [0, 60]); Object.assign(run.fight.duo, { out: 0, no: run.fight.no }); run.fight.tray[0].c = 3; let ev = G.place(run, 0, 7, 0); one(ev, 'doubleko'); one(ev, 'bar'); one(ev, 'knock'); assert.equal(run.fight.knock, 2); assert.equal(run.fight.duo.left[0] + run.fight.duo.left[1], run.fight.left);
  const late = two([E, E, E, E, E, E, '1.......', '.3333333'], [0, 60]); late.fight.no = 5; Object.assign(late.fight.duo, { out: 0, no: 1, up: true }); late.fight.tray[0].c = 3; ev = G.place(late, 0, 7, 0); one(ev, 'bar'); assert.equal(all(ev, 'doubleko').length + all(ev, 'knock').length, 0);
});
test('they paint one row red and one blue, and their two bars always add up to the whole', () => {
  let n = 0; tour('twins', (run, ev) => { const { duo, left, phase } = run.fight; if (phase === 'play') { assert.equal(duo.left[0] + duo.left[1], left); assert.ok(duo.left.every((x) => x >= 0)); } for (const e of all(ev, 'brush')) { n++; assert.deepEqual(e.lines.map((l) => l.c).sort(), [G.RED, G.BLUE]); assert.notEqual(e.lines[0].r, e.lines[1].r); } }); assert.ok(n > 40, `${n}`);
  const run = set(['12.o....', '4....2..', E, E, E, E, E, E], { fight: 'twins', tray: 'dot - -', marks: [], moves: [{ k: 'brush', rows: [{ r: 0, c: G.RED }, { r: 1, c: G.BLUE }] }] }); G.place(run, 0, 7, 7); assert.deepEqual(see(run).slice(0, 2), ['00.o....', '3....3..']);
});

const cat = (lines, rest = {}) => lands(lines, [{ i: 40, way: 'one' }], { fight: 'mochi', ...rest });
test('if it fits, Mochi sits: in a hole of 2 by 2 with three walls, and does nothing else', () => {
  const { run, ev } = cat([E, E, E, E, E, '1111....', '11..1...', '11..1...'], { r: 0, c: 7 }); const s = one(ev, 'sit'); assert.deepEqual([s.cells, s.good, all(ev, 'land').length], [[50, 51, 58, 59], false, 0]); assert.equal(run.fight.board[50].k, 'loaf'); assert.equal(all(cat([E, E, E, E, E, '11......', '11......', '11..1...'], { r: 0, c: 7 }).ev, 'sit').length, 0); // open at the top and on the right
});
test('a line he fills pops, he goes along, and is knocked out', () => {
  let { run, ev } = cat([E, E, E, E, E, E, '11..1111', '11..1...'], { r: 0, c: 7 }); assert.equal(one(ev, 'sit').good, true); assert.deepEqual(one(ev, 'pop').rows, [6]); one(ev, 'scoot'); one(ev, 'knock'); assert.equal(run.fight.board.some(G.walks), false);
  run = cat([E, E, E, E, E, '1111....', '11..1.11', '11..1...'], { r: 0, c: 7 }).run; more(run); ev = G.place(run, 0, 6, 5); one(ev, 'scoot'); one(ev, 'knock'); assert.equal(text(run)[6], E);
});
test('if he is still in his box when he comes again he has fallen asleep there, and is one big stone', () => {
  const { run } = cat([E, E, E, E, E, '1111....', '11..1...', '11..1...'], { r: 0, c: 7 }); Object.assign(run.fight, { marks: [{ i: 7, g: 0, way: 'one' }], moves: [], fuse: 1 }); more(run, 'dot - -'); const ev = G.place(run, 0, 3, 3); assert.deepEqual(one(ev, 'dig').cells, [50, 51, 58, 59]); assert.equal(new Set([50, 51, 58, 59].map((i) => run.fight.board[i].w)).size, 1); assert.equal(run.fight.board[50].s, 'cat');
});
test('he takes the box that fits him best, and what the board says is what he does', () => {
  const run = set([E, '1111....', '1..11...', '1..11...', '11111...', '1..1....', '1..1....', '1..1....'], { fight: 'mochi' }); assert.deepEqual(G.boxOf(run).cells, [17, 18, 25, 26]); assert.equal(G.boxOf(set(B0, { fight: 'mochi' })), null);
  let [n, sits] = [0, 0]; tour('mochi', (r, ev) => { for (const e of all(ev, 'sit')) { sits++; assert.equal(e.cells.length, 4); assert.ok(e.cells.every((i) => G.mapOf(r).on[i])); } for (const e of all(ev, 'swat')) { n += e.cells.length; if (e.next != null && ev.at(-1) === e) assert.ok(r.fight.board[e.next]?.c >= 0); } }); assert.ok(sits > 15 && n > 10, `${sits} ${n}`);
});
test('in the last bar he swats the square he looks at with every block', () => { const run = set(['12......', E, E, E, E, E, E, E], { fight: 'mochi', bar: 4, paw: 1 }); const e = one(G.place(run, 0, 7, 7), 'swat'); assert.deepEqual(e.cells, [1]); assert.equal(text(run)[0], '1.......'); assert.equal(run.fight.paw, e.next); });

const spin = (got = [], rest = {}) => set(ROW, { fight: 'bandit', spin: { strips: [0, 1, 2].map(() => Object.keys(G.SIGNS)), got }, ...rest });
test('nothing goes on until the reels stand still', () => {
  const run = spin([], { boosters: ['hammer'], swaps: 2 }); for (const no of [G.place(run, 0, 7, 0), G.swap(run, 0), G.giveUp(run), G.use(run, 0, 0)]) assert.equal(no, null); const signs = Object.keys(G.SIGNS); assert.deepEqual(G.stop(run, 2), [{ t: 'stop', k: 0, sign: signs[2] }]); one(G.stop(run, 7.4), 'stop'); assert.equal(run.fight.spin.got[1], signs[1]); G.stop(run, -1); assert.equal(run.fight.spin, null); assert.equal(G.stop(run, 0), null); assert.ok(G.place(run, 0, 7, 0));
});
test('three of a kind is a jackpot, and knocks Bandit out', () => { const run = spin(['heart', 'heart'], { left: 1700 }); const k = Object.keys(G.SIGNS).indexOf('heart'); const ev = G.stop(run, k); assert.equal(one(ev, 'jackpot').sign, 'heart'); assert.equal(one(ev, 'hit').gain, G.JACKPOT); one(ev, 'knock'); assert.equal(run.fight.left, 1700 - G.JACKPOT); assert.equal(run.fight.marks, null); });
test('else what came up comes down with the next tray: coins and stars for the player, all the rest for him', () => {
  const at1 = (id) => Object.keys(G.SIGNS).indexOf(id); let run = spin(['coin', 'star'], { coins: 3 }); let ev = G.stop(run, at1('lead')); assert.deepEqual([one(ev, 'coins').coins, run.coins, one(ev, 'hit').gain], [2, 5, G.SIGNS.star.points]); const m = one(ev, 'mark'); assert.deepEqual([m.signs, m.marks.map((x) => x.way)], [['coin', 'star', 'lead'], ['one', 'one']]); run = spin(['coin', 'coin']); ev = G.stop(run, at1('star')); assert.equal(all(ev, 'mark').length, 0); assert.equal(run.fight.marks, null);
  let n = 0; tour('bandit', (r, evs) => { for (const e of all(evs, 'reels')) { n++; assert.ok(e.strips.length === 3 && e.strips.every((s) => new Set(s).size === 6)); } }); assert.ok(n > 40, `${n}`);
});

test('after each tray he puts the first of his blocks where he said he would', () => {
  let n = 0; tour(G.LAST, (run) => { const f = run.fight; if (f.phase !== 'play' || !f.his) return; assert.equal(f.his.length, 3); const it = G.hisBest(run); if (it) { n++; assert.equal(it.s, f.his[0]); assert.ok(it.cells.every((i) => G.mapOf(run).on[i] && !f.board[i])); assert.deepEqual(G.hisBest(run), it); } }); assert.ok(n > 200, `${n}`);
  const run = set(B0, { fight: G.LAST, his: ['q2', 't1', 'h3'], tray: 'dot - -' }); const ev = G.place(run, 0, 0, 0); const p = one(ev, 'plays'); assert.deepEqual([p.s, p.cells.length, p.gone, p.his.slice(0, 2)], ['q2', 4, [], ['t1', 'h3']]); assert.ok(p.cells.every((i) => run.fight.board[i].k === 'his'));
});
test('when the line that waits breaks his bar in the middle of his turn, his turn is over', () => {
  const run = G.newRun({ seed: 'p1', map: 'prototype', fights: [G.LAST], crowns: some('bigpop', 2).split(' ') }); G.start(run); const f = run.fight; assert.deepEqual([0, 1].map((bar) => !!G.phaseOf(run, bar).trick.turn), [true, false]);
  Object.assign(f, { board: ['.1111111', E, E, E, E, E, E, '111111..'].flatMap((l) => [...l].map((ch) => (ch === '.' ? null : { c: Number(ch) }))), tray: [{ s: 'dot', c: 0 }, null, null], need: 1, marks: null, moves: [], wait: 9, his: ['h2', 't1', 'h3'], left: 60 });
  const ev = G.place(run, 0, 0, 0); assert.deepEqual([all(ev, 'bar').length, all(ev, 'plays').length, f.bar, f.his, f.phase], [1, 0, 1, null, 'play']); // the next bar belongs to somebody else
});
test('a line he can finish he finishes: it is gone, and his bar fills up a little', () => { const run = set([E, E, E, E, E, E, E, '111111..'], { fight: G.LAST, his: ['h2', 't1', 'h3'], tray: 'dot - -', left: 3000 }); const ev = G.place(run, 0, 0, 0); const p = one(ev, 'plays'); assert.deepEqual([p.rows, p.gone.length, text(run)[7]], [[7], 8, E]); assert.equal(run.fight.left, 3000 + Math.round(G.phaseOf(run).size * G.TAKES)); assert.equal(all(ev, 'pop').length, 0); });
test('a line with a block of his in it pays the player double', () => { const run = set(ROW, { fight: G.LAST, his: null }); run.fight.board[60] = { c: -1, k: 'his', n: 0 }; assert.deepEqual([G.preview(run, 0, 7, 0).gain, G.preview(run, 0, 7, 0).stolen], [200, 1]); const p = popped(run); assert.deepEqual([p.gain, p.stolen, p.squares], [200, 1, undefined]); });
test('he waits when there is hardly any room, and doesn’t play after a lost heart', () => {
  let run = set(CHECK.map((l, r) => (r < 7 ? l.replace(/\./g, r % 2 ? '1' : '.') : l)), { fight: G.LAST, his: ['q2', 't1', 'h3'], tray: 'dot - -' }); const at1 = run.fight.board.findIndex((x) => !x); let p = one(G.place(run, 0, at1 >> 3, at1 & 7), 'plays'); assert.deepEqual([p.cells, p.his.slice(0, 2)], [[], ['t1', 'h3']]);
  run = set(FULL, { fight: G.LAST, tray: 'dot q3 q3', swaps: 0, his: ['dot', 'dot', 'dot'].map(() => 'h2') }); const ev = G.place(run, 0, 0, 0); one(ev, 'heart'); assert.equal(all(ev, 'plays').length, 0);
});

// ---- boosters
const using = (id, lines, at = null, rest = {}) => { const run = set(lines, { tray: 'dot q2 h3', ...rest }); run.boosters = [id]; const ev = G.use(run, 0, at); return { run, ev, f: run.fight }; };
test('21 boosters with a name, a price and a text that is true to its numbers', () => { assert.equal(Object.keys(G.BOOSTER).length, 21); for (const b of Object.values(G.BOOSTER)) { assert.ok(b.name && b.cost >= 3 && b.text.length < 130, b.id); assert.ok(b.aim === 'none' || b.ask, b.id); } });
test('a booster is gone when it is used, and one that can do nothing stays', () => { const { run } = using('hammer', ['11......', E, E, E, E, E, E, E], 0); assert.deepEqual(run.boosters, []); const b = using('patch', B0); assert.equal(b.ev, null); assert.deepEqual(b.run.boosters, ['patch']); });
test('Hammer clears 3 by 3, stones too, and pays nothing', () => { const { ev, f } = using('hammer', ['11o.....', '1oO.....', '1111....', E, E, E, E, E], spot(1, 1)); assert.deepEqual(text({ fight: f }).slice(0, 3), [E, E, '...1....']); assert.equal(all(ev, 'hit').length, 0); });
test('New Tray deals a whole new tray', () => { const { f, ev } = using('fresh', B0, null, { tray: 'dot - -' }); assert.equal(f.tray.filter(Boolean).length, 3); assert.equal(f.need, 3); one(ev, 'tray'); });
test('Double Up doubles the next pop, once', () => { const { run } = using('doubleup', ROW); assert.equal(G.preview(run, 0, 7, 0).gain, 200); assert.equal(popped(run).gain, 200); assert.equal(run.fight.double, false); });
test('Patch Kit gives a lost heart back', () => { const { run } = using('patch', B0, null, { hearts: 1 }); assert.equal(run.hearts, 2); });
test('Spare Tray calls off what is marked, or what comes next', () => { let x = using('spare', B0, null, { marks: [{ i: 0, g: 0, way: 'one' }], moves: [] }); assert.equal(x.f.marks, null); x = using('spare', B0, null, { wait: 1, tray: 'dot - -' }); const ev = G.place(x.run, 0, 7, 7); assert.equal(one(ev, 'calm').why, 'skip'); assert.equal(all(ev, 'mark').length, 0); });
test('Plug fills a spot, and a line it fills pops', () => { const { run, ev } = using('filler', ROW, spot(7, 0)); assert.equal(one(ev, 'pop').gain, 100); assert.equal(G.canUse(set(B0), 'filler', 0), true); assert.equal(G.canUse(run, 'filler', spot(6, 0)), false); });
test('Paint Bucket turns all into one color, stones too', () => { const { f } = using('paint', ['2.o.1...', E, E, E, E, E, E, E], 0); assert.equal(text({ fight: f })[0], '2.2.2...'); });
test('Copycat makes the tray copies of one block', () => { const { f } = using('copycat', B0, 1); assert.deepEqual(f.tray.map((p) => p.s), ['q2', 'q2', 'q2']); });
test('Magic Wand pops the fullest line, gaps and all', () => { const { run, ev } = using('wand', [E, E, '111.1...', E, E, E, '11......', E]); const p = one(ev, 'pop'); assert.deepEqual([p.rows, p.gain, text(run)[2]], [[2], 100, E]); });
test('Eraser rubs out one color', () => { const { f } = using('eraser', ['1212o...', E, E, E, E, E, E, E], 0); assert.equal(text({ fight: f })[0], '.2.2o...'); });
test('Coin Flip fills or empties a third of the bar', () => { const seen = new Set(); for (let k = 0; k < 20; k++) { const { f, ev } = using('coinflip', B0, null, { rng: k * 977, left: 3000 }); const { heads } = one(ev, 'coin'); seen.add(heads); assert.equal(f.left, 3000 + (heads ? -2000 : 2000)); } assert.equal(seen.size, 2); });
test('Black Hole swallows 5 by 5 and leaves a stone', () => { const { f, ev } = using('blackhole', ['11111111', '........', '1.o.....', E, E, E, E, E].map((l, r) => (r ? l : '1111111.')), spot(2, 2)); assert.equal(one(ev, 'hit').gain, 7 * G.B.hole); assert.deepEqual(text({ fight: f }).slice(0, 3), ['.....11.', E, '..o.....']); });
test('Gravity drops everything, and full lines pop', () => { const { run, ev } = using('gravity', ['1.......', E, '.1111...', E, '.....11.', E, '.......1', E]); assert.equal(one(ev, 'pop').rows[0], 7); assert.deepEqual(text(run), B0); });
test('Jackpot pays ten coins and drops five stones', () => { const { run, ev } = using('jackpot', B0, null, { coins: 1 }); assert.equal(run.coins, 11); assert.equal(one(ev, 'drop').cells.length, 5); assert.equal(run.fight.board.filter((x) => x?.k).length, 5); });
test('Devil’s Deal raises every pattern for a heart, but never takes the last one', () => { const { run } = using('devil', B0, null, { hearts: 3 }); assert.equal(run.hearts, 2); assert.deepEqual(new Set(Object.values(run.patterns)), new Set([1 + G.B.devil])); assert.equal(using('devil', B0, null, { hearts: 1 }).ev, null); });
test('Shrink Ray makes every block one square', () => { const { f } = using('shrink', B0); assert.deepEqual(f.tray.map((p) => p.s), ['dot', 'dot', 'dot']); });
test('Sacrifice waits while no Tower is left that the player could get', () => { const towers = G.LIST.filter((d) => d.rar === 2).map((d) => d.id); for (const [locked, ok] of [[towers, false], [towers.slice(1), true]]) { const run = G.newRun({ seed: 'none', crowns: ['duck'], locked }); G.start(run); run.boosters = ['sacrifice']; assert.equal(G.canUse(run, 'sacrifice'), ok); const ev = G.use(run, 0); assert.equal(!!ev, ok); assert.equal(run.crowns[0].id, ok ? towers[0] : 'duck'); assert.equal(run.boosters.length, ok ? 0 : 1); } });
test('Sacrifice trades a crown for a Tower', () => { const { run, ev } = using('sacrifice', B0, null, { crowns: 'duck' }); assert.equal(G.CROWNS[run.crowns[0].id].rar, 2); assert.equal(one(ev, 'trade').old, 'duck'); });
test('Sacrifice: the heart of Teddy Bear and the lights of Jump Rope go with them', () => {
  const bear = using('sacrifice', B0, null, { crowns: 'teddy', hearts: 4 });
  assert.deepEqual([bear.run.hearts, one(bear.ev, 'trade').hearts], [3, 3]);
  const rope = using('sacrifice', B0, null, { crowns: 'jumprope', combo: 3, lamps: 4 });
  assert.deepEqual([rope.f.lamps, rope.f.combo, one(rope.ev, 'trade').lamps], [3, 3, 3]);
});
test('Overtime: a rest of three trays for a quarter of the bar', () => { const { f, ev, run } = using('overtime', B0, null, { left: 1000, wait: 1, marks: [{ i: 0, g: 0, way: 'one' }], moves: [] }); assert.deepEqual([f.marks, f.wait, one(ev, 'leak').left], [null, 1 + G.B.rest, 1000 + G.phaseOf(run).size / 4]); });
test('Midas Touch: coins for lines, and no points', () => { const { run } = using('midas', ROW, null, { coins: 0 }); const ev = G.place(run, 0, 7, 0); assert.equal(one(ev, 'pop').gain, 0); assert.equal(run.coins, G.B.midas); assert.equal(run.fight.midas, false); });
test('Dynamite blows up a row and a column, pays two lines and ends the combo', () => { const { run, ev } = using('dynamite', ['1.......', 'o.......', '..1.....', E, E, E, E, E], spot(1, 2), { combo: 3, lamps: 2 }); assert.deepEqual([one(ev, 'pop').n, one(ev, 'pop').gain], [2, 400]); assert.equal(run.fight.combo, 0); assert.equal(run.fight.board[8], null); });
test('Trash Monster eats every stone and the biggest block', () => { const { f, ev } = using('monster', ['oO..1...', E, E, E, E, E, E, E]); assert.equal(text({ fight: f })[0], '....1...'); assert.deepEqual([f.tray[1], f.need, one(ev, 'eat').slot], [null, 2, 1]); });
test('nothing fits, but a booster can help: the player is told, and can still give up', () => { const run = set(FULL, { tray: 'dot q3 q3', swaps: 0 }); run.boosters = ['hammer', 'patch']; const t0 = one(G.place(run, 0, 0, 0), 'tight'); assert.deepEqual([t0.swaps, t0.boosters], [false, true]); assert.deepEqual(G.helpers(run), [0]); const ev = G.giveUp(run); assert.equal(one(ev, 'heart').hearts, 2); assert.equal(G.giveUp(run), null); });

// ---- Blockprints, patterns and the shop
for (const part of [0, 1, 2, 3, 4]) test(`eleven Blockprints, and none comes twice in a run (${part + 1} of 5)`, () => { assert.equal(G.POWERS.length, 11); for (let k = part; k < 60; k += 5) { const run = G.newRun({ seed: 'bp' + k }); const rand = B.dice('bp' + k); const seen = []; const bought = []; B.play({ ...run }, 'casual', rand, () => {}, () => {}); const go = G.newRun({ seed: 'bp' + k }); let last = null; B.play(go, 'casual', B.dice('bp' + k), () => {}, (what, id, how) => { if (go.ticket && go.ticket !== last) { last = go.ticket; seen.push(last.id); } if (what === 'power' && how === 'ok') bought.push(id); }); assert.equal(new Set(seen).size, seen.length); assert.equal(new Set(bought).size, bought.length); assert.deepEqual(bought.sort(), Object.keys(go.powers).sort()); assert.ok(go.shown.length <= 3); } });
test('a Blockprint stays in the shop until it is bought or a boss is beaten', () => { const run = G.newRun({ seed: 'stay' }); const go = () => { G.start(run); run.fight.phase = 'won'; M.settle(run); run.gift = null; const { id } = run.ticket; G.next(run); return id; }; const ids = Array.from({ length: 8 }, go); assert.equal(ids[0], ids[1]); assert.notEqual(ids[1], ids[2]); assert.deepEqual([ids[2], ids[3], ids[4]].map((x) => x === ids[2]), [true, true, true]); assert.notEqual(ids[4], ids[5]); assert.equal(new Set(ids).size, 3); });
const owning = (id, coins = 50, crowns = []) => { const { run } = shopping(coins, crowns); run.ticket = { id, sold: false }; const was = run.coins; const cost = M.powerPrice(run); assert.equal(M.buyPower(run), 'ok'); assert.equal(run.coins, was - cost); assert.equal(M.buyPower(run), 'no'); return run; };
test('Extra Tray, Swap Shop, Longer Shelf and Combo Keeper change the numbers', () => { let run = owning('extratray'); assert.equal(G.phaseOf(run).every, 4); run = owning('swapper'); G.next(run); G.start(run); assert.equal(run.fight.swaps, 2 + G.V.swaps); run = owning('shelf'); assert.equal(G.shelfOf(run), 6); run = owning('keeper'); assert.equal(G.lampsOf(run), 5); });
test('Booster Belt: one more slot, and a free booster in every shop', () => { const run = owning('belt'); assert.deepEqual([G.slotsOf(run), run.boosters.length, run.boosters[0]], [3, 1, run.shop.belt]); G.next(run); G.start(run); run.fight.phase = 'won'; M.settle(run); assert.equal(run.boosters.length, 2); run.boosters.push('hammer'); G.next(run); G.start(run); run.fight.phase = 'won'; M.settle(run); assert.deepEqual([run.boosters.length, run.shop.belt], [3, null]); });
test('Heavy Hitter: blocks of four crush stones', () => { const run = set(['o.......', E, E, E, E, E, E, E], { tray: 'q2 dot dot' }); assert.equal(G.place(run, 0, 0, 0), null); run.powers = { heavy: true }; assert.equal(one(G.place(run, 0, 0, 0), 'place').crushed.length, 1); });
test('Turbo and Level Up pay more', () => { const run = set(ROW, { tray: 'dot dot dot' }); run.powers = { turbo: true }; assert.equal(G.preview(run, 0, 7, 0).gain, 130); const up = owning('allup'); assert.deepEqual(new Set(Object.values(up.patterns)), new Set([2])); });
test('Payday, Window Shopper and Coupon Book', () => { let run = owning('payday'); G.next(run); G.start(run); run.fight.phase = 'won'; assert.ok(M.settle(run).rows.some((r) => r.coins === G.V.payday)); run = owning('window'); assert.equal(run.shop.offers.length, 3); assert.equal(M.rerollPrice(run), 0); const c = run.coins; M.reroll(run); assert.deepEqual([run.coins, run.shop.offers.length, M.rerollPrice(run)], [c, 3, M.REROLL]); run.shop.packs[0] = { id: 'patterns', size: 'normal', price: 4, sold: false }; M.buyPack(run, 0); assert.equal(run.gift.cards.length, 4); const { run: b } = shopping(50); const was = [...b.shop.offers, ...b.shop.packs].map((o) => o.price); b.ticket = { id: 'coupons', sold: false }; M.buyPower(b); assert.deepEqual([...b.shop.offers, ...b.shop.packs].map((o) => o.price), was.map((p) => p - 1)); assert.equal(M.rerollPrice(b), M.REROLL - 1); });
test('patterns: a level pays more for that many lines at once, times the combo', () => { const run = set(TWO, { combo: 2, lamps: 3 }); run.patterns.cross = 3; const p = popped(run); assert.deepEqual([p.pattern, p.plus, p.gain], ['cross', 160, Math.round(410 * 1.4)]); assert.deepEqual([1, 2, 3, 4, 5, 7].map((n) => G.patternOf(n, false)), ['single', 'double', 'triple', 'quad', 'megapop', 'megapop']); });
test('a card can be kept for the next shop, one at a time', () => { const { run } = shopping(50); const { id } = run.shop.offers[0]; assert.equal(M.holdCard(run, 0), 'ok'); assert.equal(run.coins, 49); assert.equal(M.holdCard(run, 1), 'held'); G.next(run); G.start(run); run.fight.phase = 'won'; M.settle(run); const kept = run.shop.offers.find((o) => o.id === id); assert.ok(kept.held); assert.equal(run.shop.offers.length, 3); run.coins = 50; M.reroll(run); assert.ok(run.shop.offers.some((o) => o.id === id)); assert.equal(M.holdCard(run, run.shop.offers.findIndex((o) => o.id === id)), 'no'); });
test('boosters sell for a coin, and a full belt takes no more', () => { const { run } = shopping(50); run.boosters = ['hammer', 'wand']; run.shop.offers[0] = { kind: 'booster', id: 'paint', price: 3, sold: false }; assert.equal(M.buyCard(run, 0), 'full'); assert.equal(M.sellBooster(run, 0), 1); assert.equal(M.buyCard(run, 0), 'ok'); assert.deepEqual([run.boosters, run.coins], [['wand', 'paint'], 48]); });
test('a run has nine fights: two bosses and the champion of its map, and nobody comes twice', () => { const met = new Set(); for (let k = 0; k < 200; k++) { const map = G.MAPS[k % 8]; const run = G.newRun({ seed: 'line' + k, map: map.id, token: 1 }); const ids = run.fights.map((f) => f.id); assert.deepEqual(run.fights.map((f) => f.at), Object.keys(G.PLACES).filter((at) => at !== 'his')); assert.equal(new Set(ids).size, 9); assert.ok(G.BOSSES[1].includes(ids[2]) && G.BOSSES[2].includes(ids[5])); assert.equal(ids[8], map.champ); assert.ok([0, 1, 3, 4, 6, 7].every((n) => (n ? false : ids[n] === 'pebbles') || G.FIGHTS[ids[n]].stages.includes(G.PLACES[run.fights[n].at].stage))); ids.forEach((id) => met.add(id)); } assert.equal(met.size, Object.keys(G.FIGHTS).length - 1); assert.ok(!met.has(G.LAST)); assert.deepEqual(new Set(G.MAPS.map((m) => m.champ)), new Set(G.CHAMPS)); });
test('on Hard somebody else takes the last fight, in place of a champion', () => { for (let k = 0; k < 40; k++) { const [easy, hard] = ['normal', 'hard'].map((level) => G.newRun({ seed: 'last' + k, level }).fights); assert.deepEqual(hard.slice(0, 8), easy.slice(0, 8)); const { pic, ...end } = hard[8]; assert.ok(pic); assert.deepEqual(end, { id: G.LAST, at: '3-3', as: easy[8].id }); assert.ok(G.CHAMPS.includes(end.as)); } assert.ok(!G.CHAMPS.includes(G.LAST)); const alone = G.newRun({ seed: 'x', fights: [G.LAST] }); assert.deepEqual(alone.fights.map((f) => [f.id, f.at, f.as]), [[G.LAST, '3-3', undefined]]); });
test('before every boss there is a plain level and one with a rule of its own, and no rule comes twice', () => {
  const ways = new Set();
  for (let k = 0; k < 160; k++) for (const first of [false, true]) {
    const map = G.MAPS[k % 8];
    const ids = G.newRun({ seed: 'twist' + k, map: map.id, token: 1, first }).fights.map((f) => f.id);
    const own = ids.map((id) => !!G.FIGHTS[id].twist);
    for (const n of first ? [3, 6] : [0, 3, 6]) { assert.notEqual(own[n], own[n + 1]); ways.add(`${n} ${own[n]}`); }
    if (first) assert.deepEqual([ids[0], own[1]], ['pebbles', false]);
    if (map.bag === 'small') assert.ok(!ids.includes('huge'));
    assert.ok(!ids.slice(1).includes('pebbles'));
  }
  assert.equal(ways.size, 6);
  const run = G.newRun({ seed: 'on and on' }); run.n = 8; run.won = true; for (let k = 0; k < 4; k++) { const { length } = run.fights; run.n = length - 1; run.fight = { phase: 'won' }; G.goOn(run); assert.equal(run.fights.length, length + 3); assert.notEqual(!!G.FIGHTS[run.fights[length].id].twist, !!G.FIGHTS[run.fights[length + 1].id].twist); }
});
test('the shop can say what comes next, for everybody, and keeps a secret', () => {
  for (const map of G.MAPS) for (let token = 1; token <= 5; token++) for (let k = 0; k < 6; k++) { const run = G.newRun({ seed: 'ahead' + k, map: map.id, token }); for (let n = 0; n < run.fights.length; n++) { const says = G.aheadOf(run, n); assert.ok(says && !/[{}]|undefined/.test(says), `${run.fights[n].id}: ${says}`); } const last = run.fights[8]; if (last.as) assert.equal(G.aheadOf(run, 8), G.aheadOf({ ...run, fights: run.fights.map((f, n) => (n === 8 ? { id: last.as, at: last.at } : f)) }, 8)); }
});
test('bosses met lately wait their turn', () => { let seen = []; for (let k = 0; k < 24; k++) { const run = G.newRun({ seed: 'seen' + k, seen }); const two = [run.fights[2].id, run.fights[5].id]; for (const id of two) assert.ok(!seen.slice(-8).includes(id), `${id} again`); seen = [...seen, ...two].slice(-12); } });

// ---- crowns of two builds
test('Wrecking Ball: a full line pops with the stones in it, but a line of stones stays', () => {
  const lines = [E, E, E, E, E, E, E, '.1o1O111']; assert.equal(all(G.place(set(lines), 0, 7, 0), 'pop').length, 0);
  const run = set(lines, { crowns: 'wrecker' }); const see = G.preview(run, 0, 7, 0); const p = popped(run); assert.deepEqual([p.rows, p.broke, p.gain], [[7], [58, 60], 100 + 2 * N.wreck]); assert.deepEqual([see.rows, see.breaks, see.gain], [p.rows, p.broke, p.gain]); assert.equal(text(run)[7], E); assert.ok(crown(run, 'wrecker').made >= p.gain);
  const rock = set(['oooooooo', E, E, E, E, E, E, E], { crowns: 'wrecker' }); G.look(rock); assert.deepEqual(G.fullLines(rock.fight.board), { rows: [], cols: [], areas: [] });
});
test('Domino Run: lines beside a pop tip over when they miss one square, and those beside them again, up to a top', () => {
  const lines = [E, E, E, '111111.1', '1111.111', '111.1111', '1111111.', '.1111111']; const run = set(lines, { crowns: 'domino' }); const see = G.preview(run, 0, 7, 0); const p = popped(run);
  assert.deepEqual(p.extra, [6, 5, 4].map((n) => ({ way: 'row', n, have: 7, by: 'domino' }))); assert.deepEqual([p.n, p.sum], [4, G.linesPay(4) + 3 * N.tip]); assert.deepEqual([see.rows, see.extra, see.gain], [p.rows, p.extra, p.gain]); assert.deepEqual(text(run).slice(3), ['111111.1', E, E, E, E]); assert.equal(N.dominoes, 3);
  const two = set([E, E, E, E, E, E, '111111..', '.1111111'], { crowns: 'domino' }); assert.deepEqual(popped(two).extra, []);
  const wait = set([E, E, E, E, E, E, '1111111.', '.1111111'], { crowns: 'domino megaphone' }); const ev = G.place(wait, 0, 7, 0); assert.equal(all(ev, 'ripe').length, 0); assert.equal(one(ev, 'pop').n, 2); // two lines don't wait
});
test('Avalanche: when a row pops everything above it falls, and what fills up pops too', () => {
  const run = set([E, E, E, E, E, '11111...', '.....111', '.1111111'], { crowns: 'avalanche' }); const ev = G.place(run, 0, 7, 0); const pops = all(ev, 'pop');
  assert.deepEqual(pops.map((p) => [p.rows, p.combo]), [[[7], 1], [[7], 2]]); assert.equal(one(ev, 'gravity').falls.length, 8); assert.equal(all(ev, 'sweep').length, 1); assert.deepEqual(all(ev, 'hit').filter((h) => h.from === 'avalanche').map((h) => h.gain), [8 * N.slip]); assert.equal(crown(run, 'avalanche').made, pops[1].gain + 8 * N.slip);
  const col = set(['.1......', ...Array(6).fill('1.......'), '1.......'], { crowns: 'avalanche' }); assert.equal(all(G.place(col, 0, 0, 0), 'gravity').length, 0); // a column that pops leaves nothing above it
  const held = set([E, E, E, E, '2.......', 'o.......', '.3......', '.1111111'], { crowns: 'avalanche' }); G.place(held, 0, 7, 0); assert.deepEqual(text(held).slice(5), ['2.......', 'o.......', '.3......'].map((l, k) => (k === 0 ? E : k === 1 ? '2.......' : 'o3......')));
});
test('Jelly Mold: a block can lie on two squares of its own color, and on no others', () => {
  const run = set([E, E, E, E, E, E, '00......', '000.1...'], { crowns: 'jellymold', tray: 'h3 h4 dot' }); const may = (s, r, c) => G.fits(run.fight.board, s, r, c, G.lies(run, { s, c: 0 }, 0));
  assert.deepEqual([may('h3', 6, 0), may('h3', 7, 0), may('h3', 7, 1), may('h2', 7, 3), may('h4', 6, 0)], [true, false, true, false, true]); const see = G.preview(run, 0, 6, 0); const ev = G.place(run, 0, 6, 0); assert.deepEqual([one(ev, 'hit').gain, see.stones, one(ev, 'help').cells], [2 * N.melt, 2 * N.melt, [48, 49]]); assert.equal(text(run)[6], '000.....');
  assert.equal(G.fits(set([E, E, E, E, E, E, '00......', E]).fight.board, 'h3', 6, 0), false);
});
test('Marbles: once a tray a block out of the pocket pops with all squares of its color that it touches', () => {
  const pocket = (c) => ({ s: 'dot', c, pocket: 1 });
  const run = set([E, E, E, E, '11......', '.1.2....', '.11.....', E], { crowns: 'marbles', kept: [pocket(1), pocket(1)], combo: 1, lamps: 2 }); const see = G.preview(run, G.KEPT, 7, 1); const ev = G.place(run, G.KEPT, 7, 1); const e = one(ev, 'help');
  assert.deepEqual([e.id, e.cells.slice().sort((a, b) => a - b), one(ev, 'hit').gain], ['marbles', [32, 33, 41, 49, 50, 57], 6 * N.marble]); assert.deepEqual([see.bombed, see.stones], [e.cells, 6 * N.marble]); assert.deepEqual(text(run), [E, E, E, E, E, '...2....', E, E]); assert.deepEqual([run.fight.combo, run.fight.lamps, run.fight.rolled], [1, 2, true]);
  run.fight.board[56] = { c: 1 }; assert.equal(all(G.place(run, G.KEPT, 7, 1), 'help').length, 0); // only once
  const line = set([E, E, E, E, E, '1.......', '1.......', '.2222222'], { crowns: 'marbles', kept: [pocket(1)] }); const p = one(G.place(line, G.KEPT, 7, 0), 'pop'); assert.deepEqual([p.bombed.slice().sort(), p.sum], [[40, 48], 100 + 2 * N.marble]);
  const alone = set(EMPTY, { crowns: 'marbles', kept: [pocket(1)] }); assert.equal(all(G.place(alone, G.KEPT, 0, 0), 'help').length, 0); assert.equal(alone.fight.rolled, false);
});
test('Slingshot: once a tray a block out of the pocket lands on anything, and smashes it', () => {
  const run = set(['2o......', E, E, E, E, E, E, '.1112111'], { crowns: 'slingshot', kept: [{ s: 'h2', c: 1, pocket: 1 }, { s: 'dot', c: 1, pocket: 1 }] }); const { left } = run.fight;
  assert.equal(G.place(run, 0, 0, 0), null); const ev = G.place(run, G.KEPT, 0, 0); const e = one(ev, 'place'); assert.deepEqual([e.under, e.crushed, run.fight.shot], [[0], [1], true]); assert.equal(text(run)[0], '11......'); assert.equal(left - run.fight.left, 2 * N.shot); assert.equal(G.place(run, G.KEPT, 0, 0), null);
  const free = set(EMPTY, { crowns: 'slingshot', kept: [{ s: 'dot', c: 1, pocket: 1 }] }); G.place(free, G.KEPT, 3, 3); assert.equal(free.fight.shot, false); // on free squares it isn't used up
  const deep = (r, c) => { const run = set([E, E, E, E, E, '..2.....', '..2.....', '.12.....'], { crowns: 'slingshot', fight: 'dropzone', kept: [{ s: 'dot', c: 1, pocket: 1 }] }); run.fight.drop = true; return [run, G.place(run, G.KEPT, r, c)]; };
  assert.equal(deep(2, 5)[1], null); assert.equal(deep(7, 5)[0].fight.shot, false); { const [run, ev] = deep(6, 2); assert.deepEqual([one(ev, 'place').under, run.fight.shot], [[spot(6, 2)], true]); } // where blocks fall it only stops for what it hits
  assert.deepEqual([[2, 5], [2, 2], [6, 2], [5, 2]].map(([r, c]) => G.restOf(deep(7, 5)[0].fight.board, 'dot', r, c, true)), [6, 4, 6, 5]);
  const king = set(EMPTY, { crowns: 'slingshot', fight: 'king', kept: [{ s: 'dot', c: 1, pocket: 1 }] }); king.fight.board[9] = { c: -1, k: 'guard', d: 'right', n: 0 }; assert.equal(G.place(king, G.KEPT, 1, 1), null); // but never on somebody
  const full = set(FULL, { crowns: 'slingshot', tray: 'q3 q3 q3', kept: [{ s: 'q2', c: 1, pocket: 1 }] }); assert.ok(!G.stuck(full)); full.fight.shot = true; assert.ok(G.stuck(full));
});

test('Bowling Ball: a block at the side of a row with a stone pops the whole row', () => {
  const lines = [E, E, E, E, E, E, E, '.1o.2...']; assert.equal(all(G.place(set(lines), 0, 7, 0), 'pop').length, 0);
  const run = set(lines, { crowns: 'bowling' }); const see = G.preview(run, 0, 7, 0); const p = popped(run); assert.deepEqual([p.rows, p.cols, p.extra, p.broke, p.n, p.gain], [[7], [], [{ way: 'row', n: 7, have: 4, by: 'bowling' }], [58], 1, 100]); assert.deepEqual([see.rows, see.extra, see.breaks, see.gain, see.n], [p.rows, p.extra, p.broke, p.gain, 1]); assert.equal(text(run)[7], E); assert.equal(crown(run, 'bowling').made, 100);
  const no = (board, r, c, more = {}) => assert.equal(all(G.place(set(board, { crowns: 'bowling', ...more }), 0, r, c), 'pop').length, 0);
  no(lines, 7, 3); no([E, E, E, E, E, E, E, '.1..2...'], 7, 0); no([E, E, E, E, E, E, '..o.....', E], 7, 0); no(lines, 7, 0, { frozen: { rows: [7], cols: [] } }); // in the middle, without a stone, in another row, or in a row that can't pop
  const wide = set([E, E, E, E, E, 'o.......', '.1......', '..o.....'], { crowns: 'bowling', tray: 'v3 dot dot' }); assert.deepEqual(popped(wide, 0, 5, 7).rows, [5, 7]); assert.equal(text(wide)[6], '.1.....0');
  const wait = set([E, E, E, E, E, '.1111111', E, '.1o.2...'], { crowns: 'bowling ' + some('bigpop', 2), tray: 'dot dot dot' }); one(G.place(wait, 0, 5, 0), 'ripe'); assert.deepEqual(popped(wait, 1).rows, [5, 7]); // the ball doesn't wait, and what waits goes with it
});
test('Mousetrap: a stone that lands in a small gap is caught, and its row and column pop', () => {
  const make = (lines, i, more = {}) => set(lines, { crowns: 'mousetrap', tray: 'dot - -', marks: [{ i, g: 0, way: 'one' }], moves: [], ...more });
  const run = make(['.1......', '1.......', E, E, E, E, E, E], 0); assert.deepEqual(G.trapsOf(run), [0]); const ev = G.place(run, 0, 7, 7); assert.deepEqual(one(ev, 'help').cells, [0]); const p = one(ev, 'pop'); assert.deepEqual([p.rows, p.cols, p.n, p.gain], [[0], [0], 2, 250]); const l = one(ev, 'land'); assert.deepEqual([l.met.length, l.came.length, l.perfect], [1, 0, true]);
  assert.deepEqual(text(run), [E, E, E, E, E, E, E, '.......0']); assert.equal(crown(run, 'mousetrap').made, 250); assert.equal(N.gap, 3);
  const three = ['...1....', '111.....', E, E, E, E, E, E]; const four = ['....1...', '1111....', E, E, E, E, E, E]; assert.deepEqual([G.trapsOf(make(three, 1)), G.trapsOf(make(four, 1)), G.trapsOf(make(three, 30)), G.trapsOf(set(three, { marks: [{ i: 1, g: 0, way: 'one' }] }))], [[1], [], [], []]);
  const two = make(three, 0); two.fight.marks.push({ i: 2, g: 1, way: 'one' }); assert.deepEqual(one(G.place(two, 0, 7, 7), 'pop').cols, [0, 2]); // two in one gap are one snap
});
test('Stained Glass: squares in the picked color blow up when they pop, as stones do', () => {
  const lines = [E, E, E, E, E, E, '3333333o', '.1121222']; const make = (crowns, hue = 1) => set(lines, { crowns, hue, asks: false });
  const run = make('stainedglass cherrypop'); assert.equal(G.hueOf(run), 1); const see = G.preview(run, 0, 7, 0); const p = popped(run); assert.deepEqual([p.glass, p.blown, p.boom], [[57, 58, 60], [49, 50, 52], 3 * N.shard]); assert.deepEqual([see.glass, see.blown, see.gain], [p.glass, p.blown, p.gain]); assert.equal(text(run)[6], '3..3.33.'); assert.ok(crown(run, 'stainedglass').made >= 3 * N.shard);
  assert.equal(popped(make('cherrypop roller')).glass, undefined); assert.equal(popped(make('stainedglass')).glass, undefined); // nobody has picked a color
  const two = popped(make('stainedglass cherrypop pickaxe')); assert.deepEqual(two.blown.slice().sort(), [49, 50, 52, 54]); // and the stone blows up as well
  const wide = popped(make('stainedglass cherrypop pickaxe anvil')); assert.deepEqual(wide.blown.slice().sort(), [48, 49, 50, 51, 52, 53, 54]);
});
test('Checkerboard: a full 3 by 3 square pops too, and counts as two lines', () => {
  const lines = [E, E, E, E, E, '123.....', '111.....', '.23.....']; const nine = [40, 41, 42, 48, 49, 50, 56, 57, 58]; assert.equal(all(G.place(set(lines), 0, 7, 0), 'pop').length, 0);
  const run = set(lines, { crowns: 'checkerboard' }); const see = G.preview(run, 0, 7, 0); const p = popped(run); assert.deepEqual([p.rows, p.cols, p.areas, p.n, p.gain], [[], [], [nine], N.nine, G.linesPay(N.nine)]); assert.deepEqual([see.areas, see.n, see.gain, see.lines], [p.areas, p.n, p.gain, p.cells]); assert.deepEqual(text(run), EMPTY); assert.equal(crown(run, 'checkerboard').made, p.gain);
  assert.equal(all(G.place(set(lines.with(6, '1o1.....'), { crowns: 'checkerboard' }), 0, 7, 0), 'pop').length, 0);
  const wide = popped(set([E, E, E, E, E, '1231....', '1111....', '.231....'], { crowns: 'checkerboard' })); assert.deepEqual([wide.areas.length, wide.n, wide.cells.length], [2, N.nine, 12]); // two that share squares are one
  const wait = set(lines, { crowns: 'checkerboard megaphone' }); const e = one(G.place(wait, 0, 7, 0), 'ripe'); assert.deepEqual([e.rows, e.cols, e.areas], [[], [], [nine]]); assert.deepEqual(G.ripeOf(wait.fight).areas, [nine]); assert.deepEqual(one(G.release(wait), 'pop').areas, [nine]);
});
test('Disco Ball: a line with enough squares of one color pops, gaps and all', () => {
  const run = set([E, E, E, E, E, E, E, '.0000.0.'], { crowns: 'disco' }); const see = G.preview(run, 0, 7, 0); const p = popped(run); assert.deepEqual([p.rows, p.disco, p.n, p.gain], [[7], [{ way: 'row', n: 7, c: 0 }], 1, 100]); assert.deepEqual([see.rows, see.disco, see.gain], [p.rows, p.disco, p.gain]); assert.equal(text(run)[7], E); assert.equal(crown(run, 'disco').made, 100); assert.equal(N.disco, 6);
  for (const line of ['.000..0.', '.0000.1.', '.000o000']) assert.equal(all(G.place(set([E, E, E, E, E, E, E, line], { crowns: 'disco' }), 0, 7, 0), 'pop').length, 0, line);
  assert.equal(popped(set([E, E, E, E, E, E, E, '.0000000'], { crowns: 'disco' })).disco, undefined); // a full one would pop anyway
  const wait = set([E, E, E, E, E, E, E, '.00000..'], { crowns: 'disco megaphone', tray: 'dot dot dot' }); one(G.place(wait, 0, 7, 0), 'ripe'); assert.equal(G.ripeOf(wait.fight).rows.length, 1);
});
test('Boomerang: a block that pops two lines or more comes back into a pocket', () => {
  const run = set(TWO, { crowns: 'boomerang yoyo' }); assert.equal(G.pocketRoom(run), 1); const ev = G.place(run, 0, 7, 0); const e = one(ev, 'help'); assert.deepEqual([e.id, e.slot, e.piece], ['boomerang', G.KEPT, { s: 'dot', c: 0, pocket: 1 }]); assert.deepEqual(run.fight.kept, [{ s: 'dot', c: 0, pocket: 1 }]); assert.equal(run.fight.need, 2);
  assert.equal(all(G.place(set(ROW, { crowns: 'boomerang yoyo' }), 0, 7, 0), 'help').length, 0);
  const full = set(TWO, { crowns: 'boomerang yoyo', kept: [{ s: 'q2', c: 1, pocket: 1 }] }); G.place(full, 0, 7, 0); assert.equal(full.fight.kept.length, 1);
  const again = set(TWO, { crowns: 'boomerang yoyo', kept: [{ s: 'dot', c: 1, pocket: 1 }] }); G.place(again, G.KEPT, 7, 0); assert.deepEqual(again.fight.kept, [{ s: 'dot', c: 1, pocket: 1 }]); // out of the pocket, and back into it
});
test('Charm Bracelet: enough squares of one color that touch pop like a line', () => {
  const run = set([E, E, E, E, E, '00......', '.0..1...', '.0000...'], { crowns: 'bracelet' }); assert.equal(N.chain, 8); const see = G.preview(run, 0, 7, 0); const p = popped(run); assert.deepEqual([p.rows, p.cols, p.areas, p.n, p.gain], [[], [], [[40, 41, 49, 56, 57, 58, 59, 60]], 1, 100]); assert.deepEqual([see.areas, see.n, see.gain], [p.areas, 1, 100]); assert.equal(crown(run, 'bracelet').made, 100); assert.deepEqual(text(run).slice(5), [E, '....1...', E]);
  const seven = set([E, E, E, E, E, E, '.00.1...', '.000.0..'], { crowns: 'bracelet' }); assert.equal(all(G.place(seven, 0, 7, 0), 'pop').length, 0); assert.equal(popped(seven, 1, 7, 4).areas[0].length, 8); // two chains become one
  assert.deepEqual(G.chainsOf(set(['0011....', '0......1', E, E, E, E, E, E]).fight.board).map((c) => c.length), [3, 2, 1]);
  const nine = (crowns) => { const run = set(EMPTY, { crowns, tray: 'q3 dot dot' }); const see = G.preview(run, 0, 2, 2); const p = popped(run, 0, 2, 2); assert.deepEqual([see.n, see.gain], [p.n, p.gain]); return [p.n, p.gain, crown(run, crowns).made]; };
  assert.deepEqual([nine('bracelet'), nine('checkerboard')], [[1, 100, 100], [N.nine, G.linesPay(N.nine), G.linesPay(N.nine)]]); // the same nine squares: one line for the one, two for the other
});
test('Magic Hat: with a combo a swap costs a bit of it, and no swap', () => {
  const run = set(EMPTY, { crowns: 'magichat', combo: 2, lamps: 3, swaps: 1 }); const ev = G.swap(run, 0); assert.deepEqual([run.fight.combo, run.fight.lamps, run.fight.swaps, one(ev, 'help').combo, one(ev, 'swap').swaps], [1, 3, 1, 1, 1]); G.swap(run, 0); assert.deepEqual([run.fight.combo, run.fight.lamps, run.fight.swaps], [0, 0, 1]);
  const last = G.swap(run, 0); assert.deepEqual([all(last, 'help').length, run.fight.swaps, G.canSwap(run), G.swap(run, 0)], [0, 0, false, null]); // without a combo it is a swap like any other
  const none = set(CHECK, { crowns: 'magichat', tray: 'dot q2 q2', swaps: 0, combo: 3, lamps: 3 }); const e = one(G.place(none, 0, 0, 1), 'tight'); assert.deepEqual([e.swaps, G.canSwap(none)], [true, true]); assert.ok(G.swap(none, 1));
  const red = set(EMPTY, { crowns: 'magichat', combo: 3, lamps: 3, swaps: 2, binned: true }); assert.equal(G.swap(red, 0), null);
});
test('Tweezers: once a tray they move one square to any gap', () => {
  const run = set(['2.......', E, E, E, E, E, '1.......', '.1111111'], { crowns: 'tweezers' }); const { left } = run.fight; const ev = G.pluck(run, 48, 56); const e = one(ev, 'help'); assert.deepEqual([e.from, e.to, e.color], [48, 56, 1]); assert.deepEqual(one(ev, 'pop').rows, [7]); assert.equal(text(run)[6], E); assert.deepEqual(all(ev, 'hit').map((h) => [h.from, h.gain]), [['pop', 100], ['tweezers', N.tweeze]]); assert.equal(left - run.fight.left, 100 + N.tweeze); assert.equal(crown(run, 'tweezers').made, 100 + N.tweeze); assert.equal(run.fight.need, 3);
  run.fight.board[9] = { c: 2 }; assert.equal(G.pluck(run, 9, 10), null); run.fight.picked = false; assert.ok(G.pluck(run, 9, 10)); // only once, until the next tray
  const no = (lines, from, to, more = {}) => assert.equal(G.pluck(set(lines, { crowns: 'tweezers', ...more }), from, to), null); no(['1o......', E, E, E, E, E, E, E], 1, 5); no(['12......', E, E, E, E, E, E, E], 0, 1); no(EMPTY, 0, 1); assert.equal(G.pluck(set(['1.......', E, E, E, E, E, E, E]), 0, 5), null);
  const tray = set(['1.......', E, E, E, E, E, E, E], { crowns: 'tweezers', tray: 'dot - -' }); G.pluck(tray, 0, 1); G.place(tray, 0, 7, 7); assert.equal(tray.fight.picked, false);
  const tight = set(CHECK, { crowns: 'tweezers', tray: 'dot h2 h2', swaps: 0 }); const t = one(G.place(tight, 0, 0, 1), 'tight'); assert.deepEqual([t.pick, t.swaps], [true, false]); assert.ok(G.pluckHelps(tight)); // it makes room for the next block
});

// What the screen shows of them before anything happens has to come true.
const copyOf = (run) => JSON.parse(JSON.stringify(run));
test('Tweezers: what would pop is what pops', () => {
  let [n, pops] = [0, 0];
  for (const [k, more] of ['duck', 'megaphone soda', 'bracelet', 'checkerboard', 'disco', 'avalanche', 'wrecker'].entries()) tour(['hail', 'sticky', 'pebbles', 'judge'][k % 4], (run) => {
    const f = run.fight; if (f.phase !== 'play' || f.spin || f.asks || n++ % 3) return; const rand = B.dice('pluck' + n);
    const froms = f.board.flatMap((_, i) => (G.canPluck(run, i) ? [i] : [])); const tos = f.board.flatMap((_, i) => (G.canPluck(run, null, i) ? [i] : [])); const near = tos.filter((i) => froms.some((from) => G.pluckSees(run, from, i)));
    for (let t = 0; t < 4; t++) {
      const to = t < 2 && near.length ? near[Math.floor(rand() * near.length)] : tos[Math.floor(rand() * tos.length)]; const from = (t < 2 && near.length && froms.find((i) => G.pluckSees(run, i, to))) || froms[Math.floor(rand() * froms.length)]; if (from == null || to == null) continue;
      const see = G.pluckSees(run, from, to); const it = copyOf(run); const ev = G.pluck(it, from, to); assert.ok(ev); const p = all(ev, 'pop')[0]; const w = all(ev, 'ripe')[0]; const got = p || w; if (!see && p && f.ripe) { const now = copyOf(run); [now.fight.board[to], now.fight.board[from]] = [now.fight.board[from], null]; assert.ok(G.stuck(now), more); continue; } // nothing fits any more, so what waited pops
      assert.equal(!!see, !!got && !(w && f.ripe && !p), `${more} ${from} ${to}`);
      if (see) { pops++; assert.deepEqual([see.rows, see.cols, see.areas.flat().sort()], [got.rows, got.cols, (got.areas || []).flat().sort()], more); }
    }
  }, { n: 4, crowns: ['tweezers', ...more.split(' ')] });
  assert.ok(pops > 60, `${pops}`);
});
test('Bowling Ball: wherever a ball waits, a single square sets it rolling, and nowhere else', () => {
  let [n, balls] = [0, 0];
  for (const fight of ['hail', 'pebbles', 'judge', 'king']) tour(fight, (run) => {
    const f = run.fight; if (f.phase !== 'play' || f.spin || f.asks || !f.board.some((x) => x?.k === 'stone') || n++ % 4) return;
    const all4 = G.alleysOf(run); const it = copyOf(run); it.fight.tray[0] = { s: 'dot', c: 0 };
    for (const i of f.board.keys()) { if (f.board[i]) continue; const see = G.preview(it, 0, G.rowOf(i), G.colOf(i)); if (!see) continue; const roll = see.extra.filter((x) => x.by === 'bowling').map((x) => x.n); const waits = all4.filter(([, at]) => at === i).map(([r]) => r); if (roll.length) balls++; for (const r of roll) assert.ok(waits.includes(r)); for (const r of waits) assert.ok(roll.includes(r) || see.rows.includes(r), `${fight} ${r} ${i}`); }
  }, { n: 4, crowns: ['bowling'] });
  assert.ok(balls > 60, `${balls}`);
});
test('Mousetrap: every stone that is marked as caught never lands', () => {
  let n = 0;
  for (const fight of ['hail', 'pebbles', 'sticky', 'king']) { let was = []; tour(fight, (run, ev) => { const snap = all(ev, 'help').filter((e) => e.id === 'mousetrap').flatMap((e) => e.cells); for (const i of snap) assert.ok(!all(ev, 'land').some((l) => l.came.some((x) => (x.i ?? x) === i)), `${fight} ${i}`); n += snap.length; was = G.trapsOf(run); void was; }, { n: 4, crowns: ['mousetrap', 'duck'] }); }
  assert.ok(n > 8, `${n}`);
});

// ---- levels with a rule of their own
test('Golden lines: only a pop with one of them fills the bar, and then another line turns golden', () => {
  const none = set(ROW, { fight: 'golden', gold: { rows: [0, 3], cols: [5] } }); const { left } = none.fight;
  assert.deepEqual([G.preview(none, 0, 7, 0).gain, G.preview(none, 0, 7, 0).idle], [0, true]);
  const p = popped(none); assert.deepEqual([p.gain, p.idle, p.n, none.fight.combo, none.fight.left], [0, 'gold', 1, 1, left]); assert.deepEqual(none.fight.gold, { rows: [0, 3], cols: [5] });
  const run = set(ROW, { fight: 'golden', gold: { rows: [7], cols: [5, 1] } }); const ev = G.place(run, 0, 7, 0); assert.equal(one(ev, 'pop').gain, 100); assert.deepEqual(one(ev, 'gild').gold, run.fight.gold); assert.deepEqual([run.fight.gold.rows.length, run.fight.gold.cols.length], [2, 2]);
  const two = set(TWO, { fight: 'golden', gold: { rows: [7], cols: [5, 1] } }); assert.equal(popped(two).gain, 250); // one golden line makes all of the pop count
  for (let k = 0; k < 60; k++) for (const map of G.MAPS) {
    const it = G.newRun({ seed: 'gold' + k, map: map.id, token: 1 + (k % 5), fights: ['golden'] }); const first = one(G.start(it), 'gild'); const rand = B.dice('gold' + k);
    const fine = () => { const { gold } = it.fight; assert.deepEqual([gold.rows.length, gold.cols.length], [2, 2]); for (const list of [gold.rows, gold.cols]) for (const a of list) for (const b of list) assert.ok(a === b || Math.abs(a - b) > 1); };
    assert.ok(first.first); fine(); for (let n = 0; n < 12 && it.fight.phase === 'play'; n++) { B.move(it, 'casual', rand); if (it.fight.phase === 'play') fine(); }
  }
});
test('Moving belts: rows move along after every block, and what leaves one side comes back on the other', () => {
  const run = set([E, E, '1.2....3', E, 'o1......', E, E, E], { fight: 'belts', belts: [{ n: 2, d: 1 }, { n: 4, d: -1 }] });
  assert.deepEqual(one(G.place(run, 0, 7, 7), 'convey').belts, [{ n: 2, d: 1 }, { n: 4, d: -1 }]); assert.deepEqual([text(run)[2], text(run)[4]], ['31.2....', '1......o']);
  G.place(run, 1, 7, 5); assert.deepEqual([text(run)[2], text(run)[4]], ['.31.2...', '......o1']);
  // It can finish a line, and that pays as usual. And a line that is full and waits holds its belt.
  const col = set(['.1......', '.1......', '1.......', ...Array(5).fill('.1......')], { fight: 'belts', belts: [{ n: 2, d: 1 }] }); const ev = G.place(col, 0, 0, 7); assert.ok(ev.findIndex((e) => e.t === 'convey') < ev.findIndex((e) => e.t === 'pop')); assert.deepEqual([one(ev, 'pop').cols, one(ev, 'pop').gain], [[1], 100]);
  const held = set([E, E, '.1111111', E, E, E, E, E], { fight: 'belts', belts: [{ n: 2, d: 1 }], crowns: 'megaphone soda' }); const wait = G.place(held, 0, 2, 0); assert.equal(all(wait, 'ripe').length, 1); assert.equal(all(wait, 'convey').length, 0); assert.equal(text(held)[2], '01111111');
  for (let k = 0; k < 40; k++) for (const map of G.MAPS) {
    const it = G.newRun({ seed: 'belt' + k, map: map.id, token: 1 + (k % 5), fights: ['belts'] }); G.start(it); const rand = B.dice('belt' + k); const { belts } = it.fight; assert.ok(belts.length >= 2 && belts.length <= 3); belts.forEach(({ n, d }, i) => { assert.ok(Math.abs(d) === 1 && map.rows[n].length > 3); assert.ok(!i || (n - belts[i - 1].n > 1 && d === -belts[i - 1].d)); });
    for (let n = 0; n < 10 && it.fight.phase === 'play'; n++) { B.move(it, 'casual', rand); for (const m of it.fight.marks || []) assert.ok(!belts.some((b) => b.n === m.i >> 3), 'nothing comes down on a belt'); }
  }
});
const below = (map, i) => { const col = map.cols[i & 7]; return col[col.indexOf(i) + 1]; };
test('Drop zone: a block falls until something holds it up, and when a row pops all above it comes down by one', () => {
  const run = set([E, E, E, E, E, '..2.....', '...3....', '.1111111'], { fight: 'dropzone' }); const f = run.fight; assert.ok(f.drop);
  assert.deepEqual([[0, 0], [0, 1], [0, 2], [3, 3], [6, 2]].map(([r, c]) => G.restOf(f.board, 'dot', r, c)), [7, 6, 4, 5, 6]); assert.deepEqual([G.restOf(f.board, 'h2', 0, 1), G.restOf(f.board, 'v2', 0, 0), G.restOf(f.board, 'c2', 0, 4)], [4, 6, 5]);
  const donut = G.newRun({ seed: 'rim', map: 'donut', token: 1, fights: ['dropzone'] }); G.start(donut); donut.fight.board.fill(null); assert.equal(G.restOf(donut.fight.board, 'dot', 0, 3), G.MAP.donut.rows.findIndex((_, r) => !G.MAP.donut.on[(r + 1) * 8 + 3])); G.look(run); // it stops at the edge of a hole
  assert.equal(G.place(run, 0, 0, 0), null); assert.equal(G.place(run, 0, 6, 0), null); assert.equal(G.fits(f.board, 'dot', 6, 2, G.lies(run, { s: 'dot', c: 0 })), true); // it can be let go under something, too
  const ev = G.place(run, 0, 7, 0); assert.equal(one(ev, 'pop').gain, 100); assert.deepEqual(one(ev, 'gravity').falls, [[42, 50], [51, 59]]); assert.deepEqual(text(run).slice(5), [E, '..2.....', '...3....']);
  const big = set([E, E, E, E, E, E, 'oo......', E], { fight: 'dropzone', tray: 'q3 dot dot' }); const may = (r) => G.fits(big.fight.board, 'q3', r, 0, G.lies(big, big.fight.tray[0], 0)); assert.deepEqual([2, 3, 4, 5].map(may), [false, true, false, true]); assert.deepEqual(one(G.place(big, 0, 5, 0), 'place').crushed, [48, 49]); // on top of stones, or with its hammer on them
  for (let k = 0; k < 40; k++) for (const map of G.MAPS) {
    const it = G.newRun({ seed: 'drop' + k, map: map.id, token: 1 + (k % 5), fights: ['dropzone'] }); G.start(it); const rand = B.dice('drop' + k);
    for (let n = 0; n < 14 && it.fight.phase === 'play'; n++) { B.move(it, 'casual', rand); for (const m of it.fight.marks || []) if (!it.fight.board[m.i]) assert.ok(!map.on[m.i + 8] || it.fight.board[m.i + 8] || it.fight.marks.some((o) => o.i === m.i + 8), 'a stone lands on something'); }
  }
});
test('Big blocks: two to a tray, and all of them are big', () => {
  let [some, both, sum] = [0, 0, 0];
  for (let k = 0; k < 60; k++) { const map = G.MAPS.filter((m) => m.bag !== 'small')[k % 7]; const run = G.newRun({ seed: 'huge' + k, map: map.id, token: 1 + (k % 5), fights: ['huge'] }); const rand = B.dice('huge' + k); G.start(run); for (let n = 0; n < 40 && run.fight.phase === 'play'; n++) { const { no } = run.fight; B.move(run, 'normal', rand); if (run.fight.phase !== 'play' || run.fight.no === no) continue; assert.equal(run.fight.tray.length, 2); const big = run.fight.tray.filter((p) => SHAPES[p.s].size >= 5).length; sum++; if (big) some++; if (big === 2) both++; } }
  assert.ok(some / sum > 0.85 && both / sum > 0.55, `${some} and ${both} of ${sum} trays`);
});

// ---- maps
const playing = (map, more = {}) => { const run = G.newRun({ seed: 'map', map, token: 1, fights: ['hail'], ...more }); G.start(run); return run; };
/** The same as `set`, on a map's own board: a space is no board. */
const onMap = (map, lines, { tray = 'dot dot dot', fight = 'hail', token = 1, crowns = '', ...rest } = {}) => { const run = playing(map, { token, fights: [fight], crowns: crowns ? crowns.split(' ') : [] }); const m = G.MAP[map]; assert.equal(lines.length, m.h); lines.forEach((l, r) => { assert.equal(l.length, m.w); [...l].forEach((ch, c) => { const i = r * 8 + c; assert.equal(ch === ' ', !m.on[i], `${map} ${r} ${c}`); run.fight.board[i] = ' .'.includes(ch) ? null : ch === 'o' ? { c: -1, k: 'stone', hp: 1 } : { c: Number(ch) }; }); }); const f = run.fight; f.tray = tray.split(' ').map((s) => ({ s, c: 0 })); f.need = Math.min(f.need, f.tray.length); f.marks = null; f.wait = 9; for (const [k, v] of Object.entries(rest)) if (k in f) f[k] = v; else run[k] = v; return run; };
test('eight maps, up to 8 wide and 10 tall, and no line shorter than 4', () => { assert.deepEqual(G.MAPS.map((m) => [m.id, m.cells.length]), [['classic', 64], ['tower', 60], ['donut', 60], ['heart', 46], ['crossroads', 48], ['zigzag', 48], ['jumbo', 80], ['jackpot', 52]]); for (const m of G.MAPS) { assert.ok(m.w <= 8 && m.h <= 10); assert.ok(m.art.every((l) => l.length === m.w)); for (const l of [...m.rows, ...m.cols]) assert.ok(l.length >= 4, m.id); assert.equal(m.rows.flat().length, m.cells.length); assert.equal(m.cols.flat().length, m.cells.length); } });
test('every block fits somewhere on every empty board', () => { for (const m of G.MAPS) { const run = playing(m.id); run.fight.board = run.fight.board.map(() => null); for (const s in SHAPES) assert.ok(G.canGo(run, s, false), `${m.id} ${s}`); } });
test('no start picture fills a line or leaves its board, and every map has nine', () => { for (const m of G.MAPS) { const pics = G.picsOf(m); assert.ok(Object.keys(pics).length >= 9, m.id); for (const [id, art] of Object.entries(pics)) { assert.equal(art.length, m.h, `${m.id} ${id}`); const full = (i) => art[G.rowOf(i)][G.colOf(i)] !== '.'; art.forEach((l, r) => { assert.equal(l.length, m.w); [...l].forEach((ch, c) => assert.ok(ch === '.' || m.on[r * 8 + c], `${m.id} ${id}`)); }); assert.ok(![...m.rows, ...m.cols].some((l) => l.every(full)), `${m.id} ${id} fills a line`); } } });
test('a board turns onto itself, every way it can', () => { for (const m of G.MAPS) { assert.ok(m.ways[m.spins] && m.ways[m.flips], m.id); for (const to of Object.values(m.ways)) assert.deepEqual([...m.cells.map((i) => to[i])].sort((a, b) => a - b), m.cells); } assert.deepEqual(G.MAPS.map((m) => m.spins), ['quarter', 'half', 'quarter', 'flip', 'quarter', 'half', 'half', 'quarter']); });
test('every boss has a fight on every map, and nothing ever lies beside the board', () => { for (const m of G.MAPS) for (const id in G.FIGHTS) { const run = playing(m.id, { fights: [id], token: 3 }); assert.ok(run.fight.board.every((c, i) => !c || m.on[i]), `${m.id} ${id}`); assert.ok(run.fight.board.filter((c) => c?.k).length >= 2); } });
test('Donut: a line jumps the hole, and is just as good as any other', () => { const run = onMap('donut', ['........', '........', '........', '222  22.', '...  ...', '........', '........', '........']); const p = one(G.place(run, 0, 3, 7), 'pop'); assert.equal(p.n, 1); assert.equal(p.gain, 100); assert.ok(run.fight.board.every((x) => !x)); assert.equal(playing('donut').fight.board.length, 64); });
test('Donut starts with 2 boosters, not twice the same', () => { for (let k = 0; k < 20; k++) { const run = G.newRun({ seed: 'd' + k, map: 'donut', token: 1 }); M.welcome(run); assert.equal(new Set(run.boosters).size, 2); } const run = G.newRun({ seed: 'c', map: 'classic', token: 1 }); M.welcome(run); assert.deepEqual(run.boosters, []); });
test('Skyscraper: a full column is 2 lines, a row is 1', () => { let run = onMap('tower', ['......', ...Array(9).fill('1.....')]); let p = one(G.place(run, 0, 0, 0), 'pop'); assert.deepEqual([p.n, p.gain, p.cells.length], [2, G.PAY[2], 10]); run = onMap('tower', ['.22222', ...Array(9).fill('1.....')]); p = one(G.place(run, 0, 0, 0), 'pop'); assert.deepEqual([p.n, p.gain, p.cells.length], [3, G.PAY[3], 15]); run = onMap('tower', ['.22222', ...Array(9).fill('......')]); assert.equal(one(G.place(run, 0, 0, 0), 'pop').n, 1); });
test('Heart: 2 more hearts and 1 crown less; Jumbo the other way around', () => { const of = (map) => { const run = G.newRun({ seed: 'h', map, token: 1 }); return [run.hearts, G.heartsOf(run), G.shelfOf(run)]; }; assert.deepEqual(of('classic'), [3, 3, 5]); assert.deepEqual(of('heart'), [5, 5, 4]); assert.deepEqual(of('jumbo'), [2, 2, 6]); });
test('Crossroads: four small blocks to a tray, and no hammers', () => { for (let k = 0; k < 20; k++) { const run = playing('crossroads', { seed: 'x' + k }); assert.equal(run.fight.tray.length, 4); for (const p of run.fight.tray) assert.ok(SHAPES[p.s].size <= 4 && !G.hammer(run, p.s), p.s); } const run = playing('crossroads'); run.powers = { heavy: true }; assert.ok(G.hammer(run, 'q2') && !G.hammer(run, 'h3')); });
test('Crossroads: crowns for hammers only come once there are some', () => { const run = playing('crossroads'); assert.ok(!G.useful(run, 'anvil') && !G.useful(run, 'piledriver') && G.useful(run, 'gong')); run.powers = { heavy: true }; assert.ok(G.useful(run, 'anvil')); run.powers = {}; run.crowns = [G.fresh('steamroller')]; assert.ok(G.useful(run, 'piledriver')); for (let k = 0; k < 40; k++) { const go = G.newRun({ seed: 'u' + k, map: 'crossroads', token: 1 }); M.welcome(go); assert.ok(go.gift.cards.length === 3 && go.gift.cards.every((id) => G.useful(go, id))); } });
test('Zigzag: only blue and red, on the board and in the tray', () => { for (let k = 0; k < 20; k++) { const run = playing('zigzag', { seed: 'z' + k }); const seen = new Set([...run.fight.tray.map((p) => p.c), ...run.fight.board.filter((c) => c && !c.k).map((c) => c.c)]); assert.ok([...seen].every((c) => [G.BLUE, G.RED].includes(c)), [...seen].join()); } });
test('Jackpot: 3 lines at once pay 7 coins, 2 do not, and prices are 2 higher', () => { const L = ['  ....  ', ' ...... ', '2222222.', '3333333.', '4444444.', '........', ' ...... ', '  ....  ']; let run = onMap('jackpot', L, { tray: 'v3 dot dot' }); const ev = G.place(run, 0, 2, 7); assert.equal(one(ev, 'pop').n, 3); assert.equal(all(ev, 'coins').find((e) => e.from === 'prize').coins, 7); run = onMap('jackpot', L, { tray: 'v2 dot dot' }); assert.ok(!all(G.place(run, 0, 2, 7), 'coins').length); const cost = (map, token) => M.powerPrice(G.newRun({ seed: 'p', map, token })); assert.deepEqual([cost('classic', 1), cost('jackpot', 1), cost('jackpot', 3)], [G.POWER_COST, G.POWER_COST + 2, G.POWER_COST + 3]); });
test('saving and reading a run on any map changes nothing', () => { for (const m of G.MAPS) { const a = playing(m.id, { fights: null, seed: 's' + m.id, token: 4 }); const b = JSON.parse(JSON.stringify(a)); const [x, y] = [B.dice('q'), B.dice('q')]; for (let k = 0; k < 12 && a.fight.phase === 'play'; k++) { B.move(a, 'casual', x, () => {}); B.move(b, 'casual', y, () => {}); } assert.deepEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b))); } });

// ---- tokens
test('five tokens, and each keeps the rules of those before it', () => { const of = (token) => G.rulesOf({ token }); assert.deepEqual(of(1), { pace: 1, swaps: 3, tough: 1, stones: 0, markup: 0, last: 0 }); assert.deepEqual(of(2), { ...of(1), swaps: 2 }); assert.deepEqual(of(3), { ...of(2), markup: 1, stones: 2 }); assert.deepEqual(of(4), { ...of(3), tough: 2 }); assert.deepEqual(of(5), { ...of(4), pace: 2, last: 1 }); assert.deepEqual([1, 2, 3, 4, 5].map((n) => G.tokenRules(n).length), [0, 1, 3, 4, 5]); });
test('a token does what it says', () => { const of = (token) => playing('classic', { token, seed: 't' }); assert.deepEqual([1, 2, 5].map((n) => of(n).fight.swaps), [3, 2, 2]); const stones = (run) => run.fight.board.filter((c) => c?.k); assert.deepEqual([1, 2, 3].map((n) => stones(of(n)).length), [0, 0, 2]); assert.ok(stones(of(3)).every((c) => c.hp === 1) && stones(of(4)).every((c) => c.hp === 2)); const every = (token) => G.phaseOf(playing('classic', { token, fights: ['stoplight'] })).every; assert.ok(every(5) <= every(4) && every(4) === every(1)); });
test('winning with a token opens the next, on that map only', () => { assert.deepEqual([undefined, 0, 1, 4, 5].map((won) => G.openTo(won)), [1, 1, 2, 5, 5]); });
test('with the last token somebody else takes the champion\'s place, on every map', () => { for (const m of G.MAPS) { const [a, b] = [4, 5].map((token) => G.newRun({ seed: 'g', map: m.id, token }).fights); assert.deepEqual(b.slice(0, 8), a.slice(0, 8)); assert.equal(a[8].id, m.champ); assert.deepEqual([b[8].id, b[8].as], [G.LAST, m.champ]); } });
test('a run from before there were maps goes on the way it began', () => { for (const [level, swaps, tough] of [['easy', 3, 1], ['normal', 2, 1], ['hard', 2, 2]]) { const run = G.newRun({ seed: 'old', level }); delete run.map; delete run.token; assert.equal(G.mapOf(run).id, 'classic'); assert.deepEqual([G.rulesOf(run).swaps, G.rulesOf(run).tough], [swaps, tough]); G.start(run); assert.equal(run.fight.board.length, 64); for (let k = 0; k < 30 && run.fight.phase === 'play'; k++) B.move(run, 'casual', B.dice('o' + k), () => {}); } });

// ---- the first steps
const lesson = () => { const run = G.newRun({ seed: 'first steps', fights: ['lesson'], map: 'classic', token: 1 }); G.start(run); return run; };
test('the first steps: four moves, each with one block that goes to one place only', () => {
  const run = lesson();
  const left = [];
  for (let k = 0; k < 4; k++) {
    const [r, c] = G.stepOf(run).at;
    assert.deepEqual(run.fight.tray.map(Boolean), [false, true, false], `tray ${k + 1}`);
    assert.ok(G.preview(run, 1, r, c));
    const was = JSON.stringify(run);
    for (let y = -1; y < 8; y++) for (let x = -1; x < 8; x++) if (y !== r || x !== c) assert.equal(G.place(run, 1, y, x), null, `${k + 1}: ${y}, ${x}`);
    assert.equal(JSON.stringify(run), was);
    assert.ok(G.place(run, 1, r, c));
    left.push(run.fight.left);
  }
  assert.deepEqual(left, [1350, 810, 610, 0]);
  assert.equal(run.fight.phase, 'won');
  assert.equal(run.hearts, 3);
});
test('the first steps show a pop, a big pop, an attack that is stopped, and a stone that breaks', () => {
  const run = lesson();
  const seen = [];
  for (let k = 0; k < 4; k++) { const [r, c] = G.stepOf(run).at; seen.push(G.place(run, 1, r, c)); }
  assert.deepEqual(seen.map((ev) => all(ev, 'pop').map((p) => p.n).join()), ['1', '3', '', '2']);
  one(seen[1], 'mark'); // it comes with the third step's tray
  assert.equal(run.stats.blocked, 1);
  assert.equal(one(seen[3], 'pop').broke.length, 1);
});
test('nobody meets the first steps in a run', () => { assert.ok(!Object.keys(G.FIGHTS).includes('lesson')); for (let k = 0; k < 40; k++) for (const { id } of G.newRun({ seed: 'l' + k, map: G.MAPS[k % 8].id, token: (k % 5) + 1 }).fights) assert.notEqual(id, 'lesson'); });
test('the very first run starts with three easy crowns to pick from', () => { const run = G.newRun({ seed: 'w', map: 'classic', token: 1 }); M.welcome(run, true); const ids = JSON.stringify(run.gift); for (const id of ['megaphone', 'pickaxe', 'cherrypop']) assert.ok(ids.includes(id), id); });

// ---- the small bosses, each with a rule of his own
/** A fight against one of them, before he has done anything. */
const foe = (lines, more) => set(lines, { moves: null, ...more });
/** What is coming lands with the next tray, which is one square away. */
const comes = (run, moves, marks = []) => { Object.assign(run.fight, { marks, moves, fuse: 1, wait: 9, tray: [{ s: 'dot', c: 0 }], need: 1 }); };
test('Sticky: a block has to touch the last one', () => {
  const run = foe(B0, { fight: 'sticky' }); let ev = G.place(run, 0, 3, 3); assert.deepEqual(one(ev, 'glue').cells, [27]);
  assert.equal(G.place(run, 1, 0, 0), null); assert.equal(G.place(run, 1, 4, 4), null); assert.equal(G.canGo(run, 'dot'), true); ev = G.place(run, 1, 3, 4); assert.deepEqual(one(ev, 'glue').cells, [28]); assert.equal(G.place(run, 2, 3, 2), null); assert.ok(G.place(run, 2, 2, 4));
  assert.deepEqual(run.fight.glue, [20]); // over to the next tray
});
test('Sticky: a pop sets you free', () => { const run = foe([E, E, E, E, E, E, '1.......', '.1111111'], { fight: 'sticky' }); run.fight.glue = [62]; assert.equal(G.place(run, 0, 0, 0), null); run.fight.glue = [57]; const ev = G.place(run, 0, 7, 0); assert.equal(one(ev, 'glue').cells, null); assert.equal(run.fight.glue, null); assert.ok(G.place(run, 1, 0, 0)); });
test('Sticky: when nothing can touch it, the gum snaps', () => { const run = foe(['.1......', '1.......', E, E, E, E, E, E], { fight: 'sticky', tray: 'dot q2 q2' }); const ev = G.place(run, 0, 0, 0); assert.deepEqual(all(ev, 'glue').map((e) => [e.cells, e.snap]), [[[0], undefined], [null, true]]); assert.ok(G.place(run, 1, 4, 4)); });
test('Slimeball: a block only stays where something stops it', () => {
  const run = foe(B0, { fight: 'slimeball', slip: 'right' }); assert.equal(G.place(run, 0, 3, 3), null); assert.deepEqual(G.glideTo(run.fight.board, 'dot', 3, 3, 'right'), [3, 7]); assert.deepEqual(G.glideTo(run.fight.board, 'h3', 3, 1, 'left'), [3, 0]); assert.deepEqual(G.glideTo(run.fight.board, 'dot', 3, 3, 'up'), [0, 3]);
  assert.ok(G.place(run, 0, 3, 7)); assert.deepEqual(G.glideTo(run.fight.board, 'dot', 3, 0, 'right'), [3, 6]); assert.ok(G.place(run, 1, 3, 6)); assert.equal(G.place(run, 2, 3, 3), null); const ev = G.place(run, 2, 3, 5); assert.equal(one(ev, 'slip').way, 'left'); assert.equal(run.fight.slip, 'left');
});
test('Slimeball: his stones are marked where a block can stop', () => { for (let k = 0; k < 30; k++) { const run = G.newRun({ seed: 'sl' + k, fights: ['slimeball'] }); const rand = B.dice('sl' + k); const see = (ev) => { for (const e of all(ev, 'mark')) for (const m of e.marks) { if (m.way !== 'one') continue; const [r, c] = G.glideTo(run.fight.board, 'dot', m.i >> 3, m.i & 7, run.fight.slip); assert.deepEqual([r, c], [m.i >> 3, m.i & 7]); } }; see(G.start(run)); B.fight(run, 'casual', rand, see, 60); } });
const speedy = (lines, at, d, more = {}) => foe(lines, { fight: 'speedy', runner: { i: at, d }, ...more });
test('Speedy: runs on two squares with every block, straight on if he can', () => {
  const run = speedy([E, E, E, '...S....', E, E, E, E], 27, 'right'); let ev = G.place(run, 0, 0, 0); assert.deepEqual([one(ev, 'dash').way, run.fight.runner], [[28, 29], { i: 29, d: 'right' }]); assert.equal(text(run)[3], '.....S..');
  ev = G.place(run, 1, 3, 7); assert.deepEqual(one(ev, 'dash').way, [30, 38]); assert.deepEqual(run.fight.runner, { i: 38, d: 'down' });
});
test('Speedy: walled in, he is caught', () => { const run = speedy(['.1......', E, E, E, E, E, E, E].map((l, r) => (r === 0 ? 'S.......' : l)), 0, 'left', { tray: 'dot dot dot' }); run.fight.board[1] = { c: 1 }; const ev = G.place(run, 0, 1, 0); one(ev, 'caught'); one(ev, 'knock'); assert.equal(run.fight.runner, null); assert.equal(text(run)[0], '.1......'); assert.ok(run.fight.knock > 0); });
test('Speedy: popped with a line, he is caught', () => { const run = speedy([E, E, E, E, E, E, E, '.111S111'], 60, 'up'); const ev = G.place(run, 0, 7, 0); one(ev, 'pop'); assert.equal(one(ev, 'caught').popped, true); assert.equal(all(ev, 'dash').length, 0); assert.equal(text(run)[7], E); });
test('Speedy: he can fill a line himself, and is caught in it', () => { const run = speedy([E, E, E, E, E, '....S...', '111.....', '1111.111'], 44, 'down', { tray: 'dot dot dot' }); const ev = G.place(run, 0, 0, 0); assert.deepEqual(one(ev, 'dash').way, [52, 60]); assert.deepEqual(one(ev, 'pop').rows, [7]); one(ev, 'caught'); });
test('Speedy: a new tray brings a stone beside him, and him back when he is gone', () => {
  const run = speedy([E, E, E, '...S....', E, E, E, E], 27, 'right', { tray: 'dot - -' }); const ev = G.place(run, 0, 0, 0); const l = one(ev, 'litter'); assert.ok(G.mapOf(run).beside[29].includes(l.i)); assert.notEqual(l.i, 30); assert.equal(run.fight.board[l.i].k, 'stone');
  const two = foe(B0, { fight: 'speedy', tray: 'dot - -' }); for (let i = 0; i < 64; i++) if (two.fight.board[i]?.k) two.fight.board[i] = null; two.fight.runner = null; const r = one(G.place(two, 0, 0, 0), 'runner'); assert.deepEqual(two.fight.runner, { i: r.i, d: r.d }); assert.equal(two.fight.board[r.i].k, 'speedy');
});
test('Color Thief: what pops of his color turns to stone, and still pays', () => {
  const run = foe([E, E, E, E, E, E, E, '.1121111'], { fight: 'thief', loot: { c: 2, n: 2 } }); const see = G.preview(run, 0, 7, 0); const p = one(G.place(run, 0, 7, 0), 'pop'); assert.deepEqual([p.looted, see.looted, p.gain, see.gain], [[59], [59], 100, 100]); assert.equal(text(run)[7], '...o....');
  const many = foe([E, E, E, E, E, E, E, '.2222222'], { fight: 'thief', loot: { c: 2, n: 2 } }); const q = one(G.place(many, 0, 7, 0), 'pop'); const most = G.phaseOf(many).trick.loot; assert.equal(q.looted.length, most); assert.deepEqual(text(many)[7], `.${'o'.repeat(most)}${'.'.repeat(7 - most)}`);
});
test('Color Thief: a new color every two trays, never the same and never the one the player picked', () => { for (let k = 0; k < 12; k++) { const run = G.newRun({ seed: 'th' + k, fights: ['thief'] }); const rand = B.dice('th' + k); const seen = []; const see = (ev) => { for (const e of ev) if (e.t === 'loot') seen.push([e.c, run.fight.no]); }; see(G.start(run)); B.fight(run, 'casual', rand, see, 40); const real = seen.filter(([c]) => c != null); assert.ok(real.length > 2); for (let i = 1; i < real.length; i++) if (seen[i][0] != null && seen[i - 1][0] != null) assert.notEqual(seen[i][0], seen[i - 1][0]); } });
test('Blockhead: the rock in a block lands as a stone', () => {
  const run = foe(B0, { fight: 'blockhead', tray: 'h3 l1 dot' }); run.fight.tray[0].rock = 1; const see = G.preview(run, 0, 7, 0); const ev = G.place(run, 0, 7, 0); assert.equal(one(ev, 'place').rock, 57); assert.equal(text(run)[7], '0o0.....');
  const two = foe([E, E, E, E, E, E, E, '...11111'], { fight: 'blockhead', tray: 'h3 dot dot' }); two.fight.tray[0].rock = 2; assert.equal(G.preview(two, 0, 7, 0).n, 0); assert.equal(all(G.place(two, 0, 7, 0), 'pop').length, 0); assert.equal(text(two)[7], '00o11111');
  const three = foe([E, E, E, E, E, E, E, '.1111111'], { fight: 'blockhead', tray: 'v2 dot dot' }); three.fight.tray[0].rock = 0; const s3 = G.preview(three, 0, 6, 0); const p = one(G.place(three, 0, 6, 0), 'pop'); assert.deepEqual([p.rows, p.broke, s3.breaks], [[7], [48], [48]]); assert.equal(text(three)[6], E); // the pop breaks it right away
});
test('Blockhead: a rock turns with its block', () => { for (const id of Object.keys(SHAPES)) { const s = SHAPES[id]; for (let k = 0; k < s.size; k++) { let [id2, rock] = [id, k]; for (let n = 0; n < 4; n++) { const next = G.rockIn(id2, rock); assert.ok(next >= 0); [id2, rock] = [SHAPES[id2].turned, next]; } assert.equal(rock, k, id); } } const t = SHAPES.h2; assert.equal(t.turned, 'v2'); assert.deepEqual([G.rockIn('h2', 0), G.rockIn('h2', 1)], [0, 1]); });
test('Blockhead: as many rocks as he says, and never in a single square', () => { for (let bar = 0; bar < 3; bar++) { let n = 0; let trays = 0; for (let k = 0; k < 10; k++) { const run = G.newRun({ seed: 'bh' + k, fights: ['blockhead'] }); const rand = B.dice('bh' + k); G.start(run); run.fight.bar = bar; B.fight(run, 'casual', rand, (ev) => { for (const e of all(ev, 'deal')) if (!e.small && run.fight.bar === bar) { trays++; const rocks = e.tray.filter((p) => p.rock != null); n += rocks.length; assert.ok(rocks.length <= G.phaseOf(run).trick.rock); for (const p of rocks) { assert.ok(SHAPES[p.s].size > 1); assert.ok(p.rock < SHAPES[p.s].size); } } }, 50); } assert.ok(n / trays > 0.9, `${bar}: ${n} of ${trays}`); } });
test('Big Shot: a pop beside his safe is a hit, and the third one opens it', () => {
  const run = foe([E, E, '..$$....', '..$$....', '.1111111', E, E, E], { fight: 'bigshot', coins: 0 });
  let ev = G.place(run, 0, 4, 0); assert.deepEqual(one(ev, 'pop').cracked, [18, 19, 26, 27]); assert.equal(text(run)[2], '..$$....'); assert.equal(run.fight.board[18].hp, 2);
  for (const i of [33, 34, 35, 36, 37, 38, 39]) run.fight.board[i] = { c: 1 };
  ev = G.place(run, 1, 4, 0); assert.equal(run.fight.board[18].hp, 1); assert.equal(all(ev, 'safe').length, 0);
  for (const i of [33, 34, 35, 36, 37, 38, 39]) run.fight.board[i] = { c: 1 };
  ev = G.place(run, 2, 4, 0); assert.deepEqual([one(ev, 'safe').cells, one(ev, 'safe').n], [[18, 19, 26, 27], 3]); assert.equal(run.coins, 3); one(ev, 'knock'); assert.ok(run.fight.knock); assert.equal(run.fight.vault, null); assert.deepEqual(text(run), B0);
});
test('Big Shot: no hammer lies on his safe, and a Gong only hits it', () => {
  const run = foe([E, E, '..$$....', '..$$....', E, E, '.......o', '.1111111'], { fight: 'bigshot', tray: 'q3 dot dot', crowns: 'gong' });
  assert.equal(G.place(run, 0, 1, 1), null); assert.equal(G.place(run, 0, 2, 2), null); assert.ok(G.fits(run.fight.board, 'q3', 4, 5, { big: true })); const ev = G.place(run, 1, 7, 0); const p = one(ev, 'pop'); assert.deepEqual([p.broke, p.cracked], [[55], [18, 19, 26, 27]]);
});
test('Big Shot: the safe comes down and crushes what is there, one at a time', () => {
  const run = foe(['11......', '11......', E, E, E, E, E, E], { fight: 'bigshot' }); comes(run, [{ k: 'vault', cells: [0, 1, 8, 9], n: 2 }]); const ev = G.place(run, 0, 5, 5); const v = one(ev, 'vault'); assert.deepEqual([v.cells, v.crushed, v.n], [[0, 1, 8, 9], [0, 1, 8, 9], 2]); assert.deepEqual(text(run).slice(0, 2), ['$$......', '$$......']);
  for (let k = 0; k < 20; k++) { run.fight.wait = 0; run.fight.marks = run.fight.moves = null; run.fight.tray = [{ s: 'dot', c: 0 }]; run.fight.need = 1; const at = run.fight.board.findIndex((x, i) => !x && i > 30); const e2 = G.place(run, 0, at >> 3, at & 7); for (const m of all(e2, 'mark')) assert.ok(!m.moves.some((x) => x.k === 'vault')); if (run.fight.phase !== 'play') break; for (let i = 16; i < 64; i++) run.fight.board[i] = null; }
});
test('Big Shot: a booster opens it too, and a broken bar takes it away', () => {
  const run = foe([E, E, '..$$....', '..$$....', E, E, E, E], { fight: 'bigshot', coins: 0, boosters: ['hammer'] }); const ev = G.use(run, 0, 19); one(ev, 'safe'); one(ev, 'knock'); assert.equal(run.coins, 3);
  const two = foe([E, E, '..$$....', '..$$....', E, E, E, '.1111111'], { fight: 'bigshot', coins: 0, left: 1 }); const e2 = G.place(two, 0, 7, 0); one(e2, 'bar'); assert.equal(all(e2, 'safe').length, 0); assert.equal(two.fight.vault, null); assert.equal(two.coins, 0);
  const three = foe([E, E, '..$$....', '..$$....', '.1111111', E, E, E], { fight: 'bigshot', coins: 0, left: 1 }); for (const i of [18, 19, 26, 27]) three.fight.board[i].hp = 1; const e3 = G.place(three, 0, 4, 0); one(e3, 'bar'); one(e3, 'safe'); assert.equal(all(e3, 'knock').length, 0); assert.equal(three.coins, 3);
});
test('Big Shot: gravity takes the safe along, or tears it open', () => {
  const run = foe(['$$......', '$$......', E, E, E, E, E, '11......'], { fight: 'bigshot', coins: 0, boosters: ['gravity', 'gravity'] }); let ev = G.use(run, 0); assert.equal(all(ev, 'safe').length, 0); assert.deepEqual(text(run).slice(5), ['$$......', '$$......', '11......']); assert.deepEqual(run.fight.vault.cells, [40, 41, 48, 49]);
  const two = foe(['$$......', '$$......', E, E, E, E, E, '1.......'], { fight: 'bigshot', coins: 0, boosters: ['gravity'] }); ev = G.use(two, 0); one(ev, 'safe'); assert.equal(two.coins, 3); assert.deepEqual(text(two).slice(6), [E, '1.......']);
});
test('The Frame: two sides close, what was there is gone, and shorter lines pop', () => {
  const run = foe(['1111....', '1.......', '1.......', '.111111.', E, E, E, E], { fight: 'frame' }); comes(run, [{ k: 'frame', sides: 'rl' }]); const ev = G.place(run, 0, 7, 3); const fr = one(ev, 'frame'); assert.deepEqual([fr.on, fr.gone], ['classic|rl', [0, 8, 16]]); assert.equal(run.fight.on, 'classic|rl'); const p = one(ev, 'pop'); assert.deepEqual([p.rows, p.cols], [[3], []]); assert.equal(p.cells.length, 6);
  assert.equal(G.mapOf(run).cells.length, 48); assert.equal(G.place(run, 0, 0, 0), null);
});
test('The Frame: it goes where it was not, and opens again with a broken bar and a lost heart', () => {
  const run = foe(B0, { fight: 'frame' }); run.fight.on = 'classic|tl'; G.look(run); for (let k = 0; k < 12; k++) { const f = run.fight; f.marks = f.moves = null; f.wait = 0; f.tray = [{ s: 'dot', c: 0 }]; f.need = 1; for (let i = 0; i < 64; i++) f.board[i] = null; f.left = 1e6; const ev = G.place(run, 0, 3, 3); const m = one(ev, 'mark'); const mv = m.moves.find((x) => x.k === 'frame'); const now = (f.on || '').split('|')[1]; assert.equal(mv.sides.length, 2); assert.ok(![...mv.sides].some((x) => now.includes(x)), `${now} ${mv.sides}`); for (const x of m.marks) assert.ok(G.framed(`classic|${mv.sides}`).on[x.i]); f.wait = 9; f.tray = [{ s: 'dot', c: 0 }]; f.need = 1; const c = f.board.findIndex((x, i) => !x && G.mapOf(run).on[i]); one(G.place(run, 0, c >> 3, c & 7), 'frame'); }
  const two = foe([E, E, E, E, E, E, E, E], { fight: 'frame', left: 1 }); two.fight.on = 'classic|trbl'; G.look(two); for (const i of [9, 10, 11, 12, 13]) two.fight.board[i] = { c: 1 }; const e2 = G.place(two, 0, 1, 6); one(e2, 'bar'); assert.deepEqual(all(e2, 'frame').map((e) => e.on), [null]); assert.equal(two.fight.on, null); assert.equal(G.mapOf(two).id, 'classic');
});
test('The Frame: on every map only sides that can close', () => { for (const id of Object.keys(G.MAP).filter((x) => !x.startsWith('proto'))) { const list = G.framesOf(G.MAP[id]); assert.ok(list.length > 2, id); for (const s of list) { const m = G.framed(`${id}|${s}`); for (const l of [...m.rows, ...m.cols]) assert.ok(!l.length || l.length > 3); } } });
test('Leaky: under water nothing pops, and every pop lets some out', () => {
  const run = foe([E, E, E, E, '.1111111', '.1111111', '1.111111', '11111111'], { fight: 'leaky' }); const f = run.fight; f.water = 2; f.frozen = { rows: [6, 7], cols: [0, 1, 2, 3, 4, 5, 6, 7], wet: 6 };
  const ev = G.place(run, 0, 4, 0); assert.deepEqual(all(ev, 'pop').map((e) => e.rows), [[4]]); assert.deepEqual(all(ev, 'water').map((e) => e.n), [1]); assert.equal(run.fight.water, 1); assert.deepEqual(f.frozen.rows, [7]);
  assert.deepEqual(all(G.place(run, 1, 6, 1), 'pop').map((e) => e.rows), [[6], [7]]); // it is dry there now, and after that one below it too
});
test('Leaky: a row that is dry again pops in a chain', () => {
  const run = foe([E, E, E, E, '.1111111', E, '11111111', '11111111'], { fight: 'leaky' }); const f = run.fight; f.water = 2; f.frozen = { rows: [6, 7], cols: [0, 1, 2, 3, 4, 5, 6, 7], wet: 6 };
  const ev = G.place(run, 0, 4, 0); assert.deepEqual(all(ev, 'pop').map((e) => e.rows), [[4], [6], [7]]); assert.equal(f.water, 0); assert.deepEqual(text(run), B0);
});
test('Leaky: it rises by a row with every tray, and three rows stay dry', () => {
  for (const [bar, top] of [[0, 3], [1, 4], [2, 5]]) { const run = foe(B0, { fight: 'leaky' }); const f = run.fight; f.bar = bar; const seen = []; for (let k = 0; k < 8; k++) { f.tray = [{ s: 'dot', c: 0 }]; f.need = 1; f.marks = f.moves = null; f.wait = 9; for (let i = 0; i < 64; i++) f.board[i] = null; f.left = 1e6; for (const e of all(G.place(run, 0, 0, k % 2), 'water')) seen.push(e.n); } assert.deepEqual(seen, Array.from({ length: top }, (_, k) => k + 1)); }
});
test('Leaky: a lost heart lets all of it out', () => {
  const run = foe(Array(8).fill('1.1.1.1.').map((l, r) => (r % 2 ? '.1.1.1.1' : l)), { fight: 'leaky', tray: 'q2 q2 q2', swaps: 0, hearts: 3 }); const f = run.fight; f.water = 3; f.frozen = { rows: [5, 6, 7], cols: [0, 1, 2, 3, 4, 5, 6, 7], wet: 5 }; f.board[0] = f.board[1] = f.board[8] = f.board[9] = null; const ev = G.place(run, 0, 0, 0); one(ev, 'heart'); assert.equal(f.water, 0); assert.deepEqual([f.frozen.rows, f.frozen.cols], [[], []]); assert.deepEqual(all(ev, 'water').map((e) => e.n), [0]); assert.equal(all(ev, 'freeze').length, 0);
});
test('The Giant: he steps on your last block', () => {
  const run = foe([E, E, E, E, E, E, E, E], { fight: 'giant', tray: 'h3 - -', stomp: 1 }); const ev = G.place(run, 0, 3, 2); const s = one(ev, 'stomp'); assert.deepEqual([s.cells, s.stones, s.broke], [[18, 19, 20, 26, 27, 28, 34, 35, 36], [26, 27, 28], []]); assert.equal(text(run)[3], '..ooo...'); assert.equal(run.fight.stomp, 2); assert.equal(run.fight.tread, null);
  const two = foe([E, E, '..oo.1..', '...o....', E, E, E, E], { fight: 'giant', tray: 'dot - -', stomp: 1 }); const e2 = G.place(two, 0, 2, 4); const s2 = one(e2, 'stomp'); assert.deepEqual([s2.broke, s2.stones], [[19, 27], [20, 21]]); assert.equal(all(e2, 'knock').length, 0);
  const three = foe([E, E, '..oo....', '..oo....', E, E, E, E], { fight: 'giant', tray: 'dot - -', stomp: 1 }); const e3 = G.place(three, 0, 4, 3); const s3 = one(e3, 'stomp'); assert.equal(s3.broke.length, 2); const four = foe([E, E, '..oo....', '..oo....', E, E, E, E], { fight: 'giant', tray: 'dot - -', stomp: 1 }); four.fight.board[27] = null; const e4 = G.place(four, 0, 3, 3); assert.equal(one(e4, 'stomp').broke.length, 3); one(e4, 'knock');
});
test('The Giant: every second tray, and never after the first one', () => { const run = foe(B0, { fight: 'giant' }); const f = run.fight; assert.equal(f.stomp, 2); const at = []; for (let k = 0; k < 7; k++) { f.tray = [{ s: 'dot', c: 0 }]; f.need = 1; f.marks = f.moves = null; f.wait = 9; for (let i = 0; i < 64; i++) f.board[i] = null; f.left = 1e6; at.push(all(G.place(run, 0, 0, 0), 'stomp').length); } assert.deepEqual(at, [0, 1, 0, 1, 0, 1, 0]); });
test('Taxman: the block that is due goes in his corner, or it costs a coin', () => {
  const run = foe(B0, { fight: 'taxman', tray: 'dot dot dot' }); const f = run.fight; assert.equal(f.prize, 12); f.tax = { q: 3, slot: 1, open: true }; f.tray[1].due = true; assert.deepEqual(G.cornerOf(0).slice(0, 5), [0, 1, 2, 3, 8]); assert.equal(G.cornerOf(3)[0], 36);
  let ev = G.place(run, 0, 0, 0); assert.equal(all(ev, 'taxed').length, 0); ev = G.place(run, 1, 7, 7); assert.deepEqual([one(ev, 'taxed').ok, f.prize], [true, 12]); ev = G.place(run, 2, 1, 1); const t = one(ev, 'tax'); assert.notEqual(t.q, 3); assert.equal(f.tray[t.slot].due, true); assert.equal(f.tray.filter((p) => p.due).length, 1); const d = f.tray.findIndex((p) => p.due); const q = G.cornerOf(t.q); const out = G.MAP.classic.cells.find((i) => !q.includes(i) && G.fits(f.board, f.tray[d].s, i >> 3, i & 7, { big: false }) && !SHAPES[f.tray[d].s].cells.some(([y, x]) => q.includes(i + 8 * y + x))); const e3 = G.place(run, d, out >> 3, out & 7); assert.deepEqual([one(e3, 'taxed').ok, f.prize], [false, 11]);
});
test('Taxman: the badge goes to another block when it is swapped or put in a pocket', () => {
  for (let k = 0; k < 20; k++) { const run = foe(B0, { fight: 'taxman', tray: 'dot h2 v2' }); const f = run.fight; run.rng = k * 7777; f.tax = { q: 0, slot: 0, open: true }; f.tray[0].due = true; G.swap(run, 0); assert.equal(f.tray.filter((p) => p.due).length, 1); assert.equal(f.tray[0].due, true); }
  const two = foe(['11111111', '11111111', '11111111', '11111111', E, E, E, E].map((l) => l.replace('1', '.')), { fight: 'taxman', tray: 'dot q2 q2' }); two.fight.tax = { q: 1, slot: 0, open: true }; two.fight.tray[0].due = true; const ev = G.place(two, 1, 6, 0); assert.deepEqual([all(ev, 'tax').map((e) => e.slot), two.fight.tax.open], [[-1], false]);
});
test('Party Pooper: lines wait for the last block, and then pop at once', () => {
  const run = foe([E, E, E, E, E, '.1111111', '.1111111', '.1111111'], { fight: 'pooper' }); const f = run.fight; assert.equal(f.party, true); let see = G.preview(run, 0, 5, 0); assert.equal(see.n, 0); let ev = G.place(run, 0, 5, 0); assert.equal(all(ev, 'pop').length, 0); assert.deepEqual(one(ev, 'waits').rows, [5]); assert.equal(all(ev, 'miss').length, 0); ev = G.place(run, 1, 6, 0); assert.deepEqual(one(ev, 'waits').rows, [6]); see = G.preview(run, 2, 7, 0); assert.equal(see.n, 3); assert.equal(f.party, true); ev = G.place(run, 2, 7, 0); const p = one(ev, 'pop'); assert.deepEqual([p.rows, p.n, p.gain, p.combo], [[5, 6, 7], 3, see.gain, 3]); assert.deepEqual(all(ev, 'party').map((e) => e.on), [false, true]); assert.equal(f.party, true); assert.equal(f.frozen.all, true);
});
test('Party Pooper: what pops like a line with a Checkerboard or a Charm Bracelet waits as well', () => {
  const nine = foe([E, E, E, E, E, '12......', '231.....', '312.....'], { fight: 'pooper', tray: 'dot dot dot', crowns: 'checkerboard' }); let ev = G.place(nine, 0, 5, 2); let w = one(ev, 'waits');
  assert.deepEqual([w.rows, w.cols, w.areas.length, w.areas[0].length, w.n], [[], [], 1, 9, 1]); assert.equal(all(ev, 'pop').length, 0); assert.equal(all(G.place(nine, 1, 0, 7), 'waits').length, 0); ev = G.place(nine, 2, 2, 7); assert.equal(one(ev, 'pop').areas.length, 1);
  const beads = foe([E, E, E, E, E, E, '000.....', '0000....'], { fight: 'pooper', tray: 'dot dot dot', crowns: 'bracelet' }); ev = G.place(beads, 0, 6, 3); w = one(ev, 'waits'); assert.deepEqual([w.rows, w.cols, w.areas.length, w.areas[0].length, w.n], [[], [], 1, 8, 1]);
  assert.equal(all(G.place(beads, 1, 7, 4), 'waits').length, 0); ev = G.place(beads, 2, 2, 2); assert.equal(one(ev, 'pop').areas[0].length, 9); // the same one, a little longer
});
test('Party Pooper: when nothing fits, what waits pops early', () => {
  const run = foe(Array(8).fill('1.1.1.1.').map((l, r) => (r === 7 ? '.1111111' : r % 2 ? '.1.1.1.1' : l)), { fight: 'pooper', tray: 'dot h5 h5', swaps: 0 }); const ev = G.place(run, 0, 7, 0); one(ev, 'waits'); assert.deepEqual(one(ev, 'pop').rows, [7]); assert.equal(all(ev, 'heart').length, 0); assert.equal(run.fight.party, false); assert.equal(run.hearts, 3);
});
test('Party Pooper: a block in a pocket can be the last one too', () => {
  const run = foe([E, E, E, E, E, E, E, '.1111111'], { fight: 'pooper', tray: 'dot dot -', crowns: 'yoyo pins' }); const f = run.fight; assert.equal(f.need, 2); G.place(run, 0, 7, 0); assert.ok(G.pocketRoom(run)); const ev = G.stash(run, 1); assert.deepEqual(one(ev, 'pop').rows, [7]); assert.equal(f.party, true);
});
test('Snatcher: he puts the last block down himself, unless the one before it pops', () => {
  const run = foe([E, E, E, E, E, E, E, '.1111111'], { fight: 'snatcher' }); const f = run.fight; G.place(run, 0, 0, 0); const ev = G.place(run, 1, 2, 2); const t = one(ev, 'takes'); assert.equal(t.slot, 2); assert.equal(t.cells.length, 1); assert.equal(f.no, 2); assert.equal(f.board[t.cells[0]].c, 0); assert.notEqual(t.cells[0], 56);
  const two = foe([E, E, E, E, E, E, E, '.1111111'], { fight: 'snatcher' }); G.place(two, 0, 2, 2); const e2 = G.place(two, 1, 7, 0); assert.ok(one(e2, 'pop')); assert.equal(all(e2, 'takes').length, 0); assert.ok(two.fight.tray[2]); assert.equal(two.fight.no, 1);
  const early = foe([E, E, E, E, E, E, E, '.1111111'], { fight: 'snatcher' }); G.place(early, 0, 7, 0); assert.equal(one(G.place(early, 1, 2, 2), 'takes').slot, 2); // the first one popped, and that is too early
  const away = foe([E, E, E, E, E, E, E, '.1111111'], { fight: 'snatcher', crowns: 'yoyo pins' }); G.place(away, 0, 2, 2); assert.ok(G.pocketRoom(away)); assert.equal(one(G.stash(away, 1), 'takes').slot, 2); // a pocket doesn't pop
});


for (const line of bad) console.log(`FAILED  ${line}`);
console.log(`${good} of ${good + bad.length} tests passed`);
process.exit(bad.length ? 1 : 0);
