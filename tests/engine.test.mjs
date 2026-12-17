// Run with: npm test
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';
import { SHAPES, SHAPE_IDS } from '../js/shapes.js';
import {
  BASE_SHELF, BASE_SWAPS, BASE_TRAYS, BOOSTER, BOOSTERS, BOSSES, CHAOS, EFFECTS, FINAL_PAIRS, MIN_BAG, PACK, PACKS, PACK_SIZE, PACK_SIZES,
  PATTERNS, POWERS, ROUND_PAY, TILE, TILES, TOKENS, goalFor, openTo, packName, packText, tokenRules, tokenSum,
} from '../js/content.js';
import { MAP, MAPS } from '../js/maps.js';
import { playRun } from './bot.mjs';

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

/** A run in the middle of a level with a known tray and an empty board. */
function setup({ tiles = [], quirks = [], tray = ['dot', 'dot', 'dot'], colors = [0, 0, 0], effect = null, goal = 1e9, map, difficulty, powers = {} } = {}) {
  const run = E.newRun({ seed: 'TEST', map, difficulty });
  run.boosters = [];
  run.tiles = tiles.map((t, i) => {
    const id = typeof t === 'string' ? t : t.id;
    const def = TILES.find((x) => x.id === id);
    return { uid: 1000 + i, id, ...(def.n !== undefined ? { n: def.n } : {}), ...(typeof t === 'object' ? t : {}) };
  });
  run.powers = powers;
  run.level.quirks = quirks;
  run.level.goal = goal;
  E.light(run);
  setTray(run, tray, colors, effect);
  return run;
}

function setTray(run, tray, colors = [0, 0, 0], effect = null) {
  run.level.tray = tray.map((shape, i) => {
    const piece = { id: run.nextId++, shape, color: colors[i] ?? 0, effect };
    run.bag.push(piece);
    return piece.id;
  });
  run.level.need = tray.length;
}

/** A run standing in the shop with this many coins. `later`: the second shop, not the first. */
function inShop({ coins = 50, later = false, ...opts } = {}) {
  const run = E.newRun({ seed: 'SHOP', ...opts });
  run.boosters = [];
  passLevel(run);
  if (later) { E.leaveShop(run); passLevel(run); }
  run.coins = coins;
  return run;
}

/** Wins the level that comes next and walks into the shop. */
function passLevel(run) {
  E.light(run);
  run.level.hit = true;
  E.cashIn(run);
  return E.collect(run);
}

/** Draw the board as lines of text. '.' is empty, 0-4 are colors. */
function paint(run, lines, t = 1) {
  lines.forEach((line, r) => [...line].forEach((ch, c) => {
    run.level.board[r * 8 + c] = ch === '.' ? null : { c: Number(ch), g: null, t };
  }));
}

const scoreOf = (ev) => ev.find((e) => e.t === 'score');
const E8 = '........';

// ---------------------------------------------------------------- blocks

test('every block turns into another known block and back in four turns', () => {
  for (const id of SHAPE_IDS) {
    let s = SHAPES[id];
    for (let i = 0; i < 4; i++) {
      assert.ok(s.turned, `${s.id} has no turned form`);
      s = SHAPES[s.turned];
    }
    assert.equal(s.id, id);
  }
});

// ---------------------------------------------------------------- maps

test('every map is a board you can play on', () => {
  assert.equal(MAPS[0].id, 'classic');
  assert.equal(MAPS[0].unlock, null);
  for (const map of MAPS) {
    const { art, h, w, on, cells } = map;
    assert.ok(art.every((line) => line.length === w && /^[.#*rygbp]+$/.test(line)), `${map.id} is not drawn right`);
    assert.ok(w <= 8 && h <= 10, `${map.id} is too big`);
    for (const line of [...map.rows, ...map.cols]) assert.ok(line.length >= 4, `${map.id} has a line of ${line.length}`);
    // In one piece, so no part of the board is an island.
    const seen = new Set([cells[0]]);
    for (const i of seen) for (const n of map.beside[i]) seen.add(n);
    assert.equal(seen.size, cells.length, `${map.id} is in pieces`);
    const run = E.newRun({ seed: 'MAP', map: map.id });
    for (const id of SHAPE_IDS) assert.ok(E.fitsAnywhere(run, SHAPES[id]), `${id} does not fit on ${map.id}`);
    // Dizzy moves every space to another space.
    assert.deepEqual(cells.map((i) => map.spin[i]).sort((a, b) => a - b), cells, `${map.id} cannot turn`);
    assert.equal(on.filter(Boolean).length, cells.length);
    // The outline holds exactly the spaces: its area, minus the holes.
    const area = map.loops.reduce((sum, loop) => sum + loop.reduce((s, [r, c], k) => {
      const [r2, c2] = loop[(k + 1) % loop.length];
      return s + c * r2 - c2 * r;
    }, 0) / 2, 0);
    assert.equal(area, cells.length, `${map.id} has a wrong outline`);
  }
  assert.equal(MAP.donut.loops.length, 2);
  assert.equal(MAP.smiley.loops.length, 3);
});

test('a line pops when all of its own spaces are full, however long it is', () => {
  const line = (map, lines, r, c) => {
    const run = setup({ map });
    paint(run, lines);
    const before = run.level.board.filter(Boolean).length;
    return [before, scoreOf(E.place(run, 0, r, c))];
  };
  const [, across] = line('donut', [E8, E8, E8, '000..00.', '3.......'], 3, 7);     // jumps over the hole
  assert.equal(across.removed.length, 6);
  assert.equal(across.points, 20 + 6 * 5);
  const [, short] = line('heart', ['.00..0..', '3.......'], 0, 6);
  assert.equal(short.removed.length, 4);
  const [, tall] = line('tower', [...Array(9).fill('0.....'), '.1....'], 9, 0);
  assert.equal(tall.removed.length, 10);
  assert.equal(scoreOf(E.place(setup({ map: 'tower' }), 0, 0, 5)), undefined);
});

test('no block goes where there is no board', () => {
  const free = (map, r, c, shape = 'dot') => E.fits(E.newRun({ seed: 'GAP', map }), SHAPES[shape], r, c);
  assert.equal(free('donut', 3, 3), false);
  assert.equal(free('donut', 3, 2), true);
  assert.equal(free('donut', 2, 2, 'q2'), false);
  assert.equal(free('tower', 0, 6), false);
  assert.equal(free('tower', 9, 5), true);
  assert.equal(free('tower', 10, 0), false);
  assert.equal(free('classic', 8, 0), false);
  const run = setup({ map: 'heart' });
  assert.equal(E.place(run, 0, 0, 0), null);
  assert.ok(E.place(run, 0, 0, 1));
});

test('every map starts with what it says', () => {
  for (const map of MAPS) {
    const run = E.newRun({ seed: 'START', map: map.id });
    assert.equal(run.bag.length, map.bag.length);
    assert.equal(run.coins, map.coins ?? 5);
    assert.equal(run.boosters.length, map.boosters ?? 1);
    assert.deepEqual(run.tiles.map((t) => t.id), map.tile ? [map.tile] : []);
    assert.deepEqual([...new Set(run.bag.map((p) => p.color))].sort(), [...(map.colors || [0, 1, 2, 3, 4])].sort());
    assert.equal(E.shelfSize(run), BASE_SHELF + (map.shelf || 0));
    E.light(run);
    assert.equal(run.level.trayMax, BASE_TRAYS + (map.trays || 0));
    assert.equal(run.level.swaps, BASE_SWAPS + (map.swaps || 0));
    assert.equal(run.level.tray.length, map.hand || 3);
    // The words name every number that is not the usual one.
    const words = { trays: /tray/, swaps: /swap/, shelf: /tiles/, hand: /to a tray/, markup: /costs/, coins: /coins/, tile: /Piggy Bank/, boosters: /boosters/, colors: /blue or red/ };
    for (const [key, word] of Object.entries(words)) assert.equal(map[key] !== undefined, word.test(map.text), `${map.id}: ${key}`);
  }
});

test('star spaces give ×1.2 Boost each', () => {
  const run = setup({ map: 'bullseye' });
  paint(run, [E8, E8, E8, '0000000.', E8, E8, E8, '3.......']);
  const s = scoreOf(E.place(run, 0, 3, 7));
  assert.ok(Math.abs(s.boost - 2 * 1.2 * 1.2) < 1e-9);
  assert.match(MAP.bullseye.text, /1\.2/);
});

test('edges and corners follow the shape of the board', () => {
  const points = (map, tiles, lines, r, c) => {
    const run = setup({ map, tiles });
    paint(run, lines);
    return scoreOf(E.place(run, 0, r, c));
  };
  // Row 3 of the Donut: both ends are on the edge, and so are the two spaces beside the hole.
  assert.equal(points('donut', ['train'], [E8, E8, E8, '000..00.', '3.......'], 3, 7).points, 20 + 6 * 5 + 4 * 7);
  assert.equal(points('classic', ['train'], [E8, E8, E8, '0000000.', '3.......'], 3, 7).points, 20 + 8 * 5 + 2 * 7);
  // The top row of the Heart has four corners.
  assert.equal(points('heart', ['pinball'], ['.00..0..', '3.......'], 0, 6).boost, 2 + 4 * 5);
  assert.equal(points('classic', ['pinball'], ['0000000.', '3.......'], 0, 7).boost, 2 + 2 * 5);
});

test('a run saved before there were maps goes on with the classic board', () => {
  const run = JSON.parse(JSON.stringify(E.newRun({ seed: 'OLD' })));
  delete run.map;
  run.kit = 'classic';
  assert.equal(E.mapOf(run).id, 'classic');
  assert.equal(E.isValidSave(run), true);
  E.light(run);
  assert.equal(run.level.trayMax, 8);
  run.map = 'tower';                      // a board that has another size by now
  assert.equal(E.isValidSave(run), false);
  assert.equal(E.isValidSave(null), false);
});

// ---------------------------------------------------------------- tokens

test('every token adds one rule to the ones before it', () => {
  const level = (n) => { const run = E.newRun({ seed: 'TOKEN', difficulty: n }); E.light(run); return run; };
  const [trays, swaps, stones] = [(n) => level(n).level.trayMax, (n) => level(n).level.swaps, (n) => level(n).level.board.filter((s) => s?.k === 'stone').length];
  assert.deepEqual([1, 2, 8].map(swaps), [3, 2, 2]);
  assert.deepEqual([1, 3, 6, 7, 8].map((n) => goalFor(1, 0, n)), [800, 920, 920, 1000, 1000]);
  assert.deepEqual([3, 4, 8].map((n) => E.priceOf(level(n), 4)), [4, 5, 5]);
  assert.deepEqual([4, 5, 8].map(stones), [0, 2, 2]);
  assert.deepEqual([5, 6, 8].map(trays), [8, 7, 7]);
  assert.deepEqual(TOKENS.map((t) => t.n), TOKENS.map((_, i) => i + 1));
  assert.deepEqual(tokenRules(1), []);
  assert.equal(tokenRules(3).length, 2);
  assert.equal(tokenRules(8).length, 6, 'the Black Token takes the place of the Green one');
  // A map starts with only the first token, and every win with its hardest one opens the next, up to the last.
  assert.deepEqual([undefined, 0, 1, 2, 7, 8].map((won) => openTo(won)), [1, 1, 2, 3, 8, 8]);
  // The words say the same as the numbers.
  for (const t of TOKENS) {
    if (t.mods?.goal) assert.match(t.rule, new RegExp(`\\+${Math.round(tokenSum(t.n, 'goal') * 100)}%`));
    for (const key of ['swaps', 'trays', 'markup', 'stones']) if (t.mods?.[key]) assert.ok(t.rule.includes(String(Math.abs(t.mods[key]))), t.name);
  }
});

test('with the Gold Token every boss has two different tricks', () => {
  for (let i = 0; i < 40; i++) {
    const run = E.newRun({ seed: `gold${i}`, difficulty: 8 });
    assert.equal(new Set(run.boss.quirks).size, 2);
    assert.equal(run.boss.quirks[0], run.boss.id);
    assert.equal(E.bossLines(run).length, 2);
    assert.ok(E.bossLines(run).every((line) => !/[{}]/.test(line)), E.bossLines(run).join());
    assert.equal(E.newRun({ seed: `gold${i}`, difficulty: 7 }).boss.quirks.length, 1);
  }
});

// ---------------------------------------------------------------- scoring

test('a single line scores points times boost', () => {
  const run = setup();
  paint(run, ['0000000.', E8, E8, E8, E8, E8, E8, '3.......']);
  const s = scoreOf(E.place(run, 0, 0, 7));
  assert.equal(s.points, 20 + 8 * 5);
  assert.equal(s.boost, 2);
  assert.equal(s.gain, 120);
  assert.equal(run.level.board.filter(Boolean).length, 1);
});

test('a row and a column together make a Cross and share one square', () => {
  const run = setup();
  paint(run, ['.0000000', '1.......', '1.......', '1.......', '1.......', '1.......', '1.......', '1......2']);
  const s = scoreOf(E.place(run, 0, 0, 0));
  assert.equal(s.pattern, 'cross');
  assert.equal(s.points, 50 + 15 * 5);
  assert.equal(s.boost, 6);
});

test('combos add boost, and three misses in a row end them', () => {
  const run = setup();
  run.level.combo = 4;
  paint(run, ['0000000.', E8, E8, E8, E8, E8, E8, '3.......']);
  assert.equal(scoreOf(E.place(run, 0, 0, 7)).boost, 2 + 4);
  assert.equal(run.level.combo, 5);
  E.place(run, 1, 3, 3);
  E.place(run, 2, 4, 5);
  assert.equal(run.level.combo, 5);
  setTray(run, ['dot', 'dot', 'dot']);
  E.place(run, 0, 5, 1);
  assert.equal(run.level.combo, 0);
});

test('clearing the whole board doubles the boost', () => {
  const run = setup();
  paint(run, ['0000000.', E8, E8, E8, E8, E8, E8, E8]);
  const s = scoreOf(E.place(run, 0, 0, 7));
  assert.equal(s.clean, true);
  assert.equal(s.boost, 4);
});

test('a clean sweep is counted for the end-of-run summary', () => {
  const run = setup();
  paint(run, ['0000000.', E8, E8, E8, E8, E8, E8, E8]);
  const before = run.stats.sweeps;
  E.place(run, 0, 0, 7);
  assert.equal(before, 0);
  assert.equal(run.stats.sweeps, 1);
});

test('settings saved before 2.3 turn into a volume, a shake and a speed', async () => {
  const load = async (settings) => {
    const kept = { 'popcade.meta': JSON.stringify({ settings }) };
    globalThis.localStorage = { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = String(v); }, removeItem: (k) => { delete kept[k]; } };
    const { meta } = await import(`../js/store.js?case=${Math.random()}`);
    return meta.settings;
  };
  const fresh = { volume: 80, shake: 100, speed: 1, calm: false, buzz: true, symbols: false };
  assert.deepEqual(await load({}), fresh);
  assert.deepEqual(await load({ sound: false, fast: true }), { ...fresh, volume: 0, speed: 2 });
  assert.deepEqual(await load({ sound: true, fast: false }), fresh);
  assert.deepEqual(await load({ volume: 47, shake: 140, speed: 5 }), { ...fresh, volume: 50, shake: 100, speed: 1 });
  assert.deepEqual(await load({ volume: 'loud', shake: -20, speed: 1.5, calm: true }), { ...fresh, volume: 0, shake: 0, speed: 1.5, calm: true });
  delete globalThis.localStorage;
});

test('tiles score left to right, so order matters', () => {
  const play = (tiles) => {
    const run = setup({ tiles });
    paint(run, ['1111000.', E8, E8, E8, E8, E8, E8, '3.......']);
    return scoreOf(E.place(run, 0, 0, 7)).boost;
  };
  assert.equal(play(['megaphone', { id: 'champ', n: 2 }]), (2 + 4) * 2);
  assert.equal(play([{ id: 'champ', n: 2 }, 'megaphone']), 2 * 2 + 4);
});

test('color tiles count their own color, and rainbow counts for all of them', () => {
  const run = setup({ tiles: ['berrypop', 'limepop'], effect: 'rainbow', colors: [2, 2, 2] });
  paint(run, ['0000333.', E8, E8, E8, E8, E8, E8, '1.......']);
  const s = scoreOf(E.place(run, 0, 0, 7));
  assert.equal(s.boost, 2 + 2 * (3 + 1));
  assert.equal(s.points, 20 + 8 * 5 + 5 + 18);
});

test('the Instant Camera scores the placed block twice', () => {
  const run = setup({ tiles: ['camera'], tray: ['h3', 'dot', 'dot'] });
  paint(run, ['00000...', E8, E8, E8, E8, E8, E8, '1.......']);
  assert.equal(scoreOf(E.place(run, 0, 0, 5)).points, 20 + 11 * 5);
});

test('jelly squares stay for one clear', () => {
  const run = setup({ effect: 'jelly' });
  paint(run, ['0000000.', E8, E8, E8, E8, E8, E8, '1.......']);
  const s = scoreOf(E.place(run, 0, 0, 7));
  assert.deepEqual(s.kept, [7]);
  assert.ok(run.level.board[7]);
  assert.equal(run.level.board[7].g, null);
});

test('the Super Magnet clears a row with one gap but not a column', () => {
  const run = setup({ tiles: ['magnet'] });
  paint(run, ['000000..', E8, E8, E8, E8, E8, E8, '1.......']);
  const s = scoreOf(E.place(run, 0, 0, 6));
  assert.equal(s.pattern, 'single');
  assert.equal(s.removed.length, 7);
});

test('the cat triples the boost once, then moves', () => {
  const run = setup({ tiles: ['cat'] });
  paint(run, ['0000000.', E8, E8, E8, E8, E8, E8, '1.......']);
  run.level.cat = 3;
  assert.equal(scoreOf(E.place(run, 0, 0, 7)).boost, 6);
  assert.ok(run.level.cat >= 0);
});

// ---------------------------------------------------------------- bosses

test('Big Shot halves single lines', () => {
  const run = setup({ quirks: ['bigshot'] });
  paint(run, ['0000000.', E8, E8, E8, E8, E8, E8, '1.......']);
  assert.equal(scoreOf(E.place(run, 0, 0, 7)).gain, 60);
});

test('The Frame keeps outer lines from clearing', () => {
  const run = setup({ quirks: ['frame'] });
  paint(run, ['0000000.', '0000000.', E8, E8, E8, E8, E8, E8]);
  assert.equal(scoreOf(E.place(run, 0, 0, 7)), undefined);
  assert.equal(scoreOf(E.place(run, 1, 1, 7)).pattern, 'single');
});

test('the Color Thief makes one color worthless', () => {
  const run = setup({ quirks: ['thief'], tiles: ['cherrypop'] });
  run.level.color = 0;
  paint(run, ['0000111.', E8, E8, E8, E8, E8, E8, '1.......']);
  const s = scoreOf(E.place(run, 0, 0, 7));
  assert.equal(s.points, 20 + 3 * 5);
  assert.equal(s.boost, 2);
});

test('stones take two clears', () => {
  const run = setup();
  for (const [hp, slot] of [[2, 0], [1, 1]]) {
    paint(run, ['.000000.', E8, E8, E8, E8, E8, E8, '1.......']);
    run.level.board[0] = { c: -1, g: null, k: 'stone', hp, t: 1 };
    E.place(run, slot, 0, 7);
    assert.equal(run.level.board[0]?.hp, hp === 2 ? 1 : undefined);
  }
});

test('Peekaboo forces tray order', () => {
  const run = setup({ quirks: ['peekaboo'] });
  assert.equal(E.place(run, 1, 0, 0), null);
  assert.ok(E.place(run, 0, 0, 0));
  assert.ok(E.place(run, 1, 4, 4));
});

test('the Snatcher borrows the most expensive tile and gives it back', () => {
  const run = E.newRun({ seed: 'TEST' });
  run.tiles = [{ uid: 1, id: 'bubblewrap' }, { uid: 2, id: 'robot' }];
  run.level.quirks = ['snatcher'];
  E.light(run);
  assert.equal(E.hasTile(run, 'robot'), false);
  run.level.hit = true;
  E.cashIn(run);
  assert.equal(E.hasTile(run, 'robot'), true);
});

test('Dizzy turns the board and keeps every square', () => {
  const run = setup({ quirks: ['dizzy'] });
  paint(run, ['01......', E8, E8, E8, E8, E8, E8, E8]);
  E.place(run, 0, 4, 4);
  E.place(run, 1, 5, 2);
  E.place(run, 2, 6, 6);
  assert.equal(run.level.board.filter(Boolean).length, 5);
  assert.equal(run.level.board[7].c, 0);
  assert.equal(run.level.board[15].c, 1);
});

test('Dizzy turns every board in a way that fits its shape', () => {
  assert.deepEqual(['classic', 'tower', 'donut', 'heart', 'crossroads', 'zigzag', 'smiley'].map((id) => MAP[id].turn), ['quarter', 'half', 'quarter', 'flip', 'quarter', 'half', 'flip']);
  for (const map of MAPS) {
    const run = setup({ map: map.id, quirks: ['dizzy'], tray: ['dot'] });
    const [a, b] = [map.cells[0], map.cells[9]];
    run.level.board[a] = { c: 1, g: null, t: 1 };
    run.level.board[b] = { c: 2, g: null, t: 1 };
    const i = map.cells.at(-1);
    E.place(run, 0, E.rowOf(i), E.colOf(i));
    assert.deepEqual([a, b, i].map((k) => run.level.board[map.spin[k]]?.c), [1, 2, 0], map.id);
    assert.equal(run.level.board.filter(Boolean).length, 3);
  }
});

test('Blockhead brings a stone for every 8 spaces', () => {
  for (const [map, n] of [['classic', 8], ['jumbo', 10], ['heart', 6]]) {
    const run = setup({ map, quirks: ['blockhead'] });
    assert.equal(run.level.board.filter((s) => s?.k === 'stone').length, n);
    run.boss = { id: 'blockhead', quirks: ['blockhead'] };
    assert.match(E.bossLines(run)[0], new RegExp(` ${n} stones`));
  }
});

test('a column that Dizzy turns into a Super Magnet row clears at once', () => {
  const run = setup({ quirks: ['dizzy'], tiles: ['magnet'] });
  paint(run, [E8, '3.......', '3.......', '3.......', '3.......', '3.......', '3.......', '3.......']);
  E.place(run, 0, 3, 5);
  E.place(run, 1, 5, 3);
  assert.equal(scoreOf(E.place(run, 2, 6, 6)).removed.length, 7);
});

// ---------------------------------------------------------------- a level

test('reaching the goal offers a choice, and twice the goal is a Superpop', () => {
  for (const full of [false, true]) {
    const run = setup({ goal: 100 });
    if (full) run.boosters = ['hammer', 'hammer'];
    assert.equal(E.pocketSize(run), 2);
    paint(run, ['0000000.', E8, E8, E8, E8, E8, E8, '1.......']);
    const ev = E.place(run, 0, 0, 7);
    assert.equal(run.phase, 'hit');
    assert.ok(ev.some((e) => e.t === 'hit'));
    E.keepGoing(run);
    assert.equal(run.phase, 'play');
    paint(run, [E8, '0000000.', E8, E8, E8, E8, E8, '1.......']);
    E.place(run, 1, 1, 7);
    assert.equal(run.phase, 'cleared');
    assert.equal(run.payout.superpop, true);
    // A free booster, or coins when there is no room for it.
    assert.equal(run.boosters.length, full ? 2 : 1);
    assert.equal(run.payout.lines.find((l) => l.label === 'Superpop').n, full ? 3 : 0);
  }
});

test('a cleared level pays its reward and one coin for every unused tray', () => {
  const run = setup();
  const before = run.coins;
  run.level.hit = true;
  E.cashIn(run);
  assert.equal(run.payout.total, ROUND_PAY[0] + 7);
  E.collect(run);
  assert.equal(run.coins, before + ROUND_PAY[0] + 7);
});

test('running out of trays ends the run, unless there is a piñata', () => {
  for (const tiles of [[], ['pinata']]) {
    const run = setup({ tiles });
    run.level.trayNo = run.level.trayMax;
    E.place(run, 0, 0, 0);
    E.place(run, 1, 2, 2);
    E.place(run, 2, 4, 4);
    assert.equal(run.phase, tiles.length ? 'play' : 'over');
    assert.equal(run.tiles.length, 0);
  }
});

test('a tray that does not fit can be skipped, but only then', () => {
  const run = setup({ tray: ['q3', 'q3', 'q3'] });
  assert.equal(E.scrapTray(run), null);
  paint(run, ['0.0.0.0.', '.0.0.0.0', '0.0.0.0.', '.0.0.0.0', '0.0.0.0.', '.0.0.0.0', '0.0.0.0.', '.0.0.0.0']);
  assert.equal(E.isStuck(run), true);
  const no = run.level.trayNo;
  assert.ok(E.scrapTray(run));
  assert.equal(run.level.trayNo, no + 1);
});

test('swapping changes one block and uses a swap', () => {
  const run = setup({ tiles: ['yoyo'] });
  assert.equal(run.level.swaps, 6);
  const before = run.level.tray[1];
  assert.ok(E.swap(run, 1));
  assert.notEqual(run.level.tray[1], before);
  assert.equal(run.level.swaps, 5);
});

test('every booster works on a busy board', () => {
  for (const def of BOOSTERS) {
    const run = setup({ tray: ['dot', 'h2', 'q2'] });
    paint(run, ['000000..', '11111...', E8, '22......', E8, E8, '3.......', E8]);
    run.boosters = [def.id];
    const target = { none: undefined, cell: 9, empty: 7, filled: 0, row: 3, shape: 1 }[def.target];
    assert.ok(E.canUse(run, 0), `${def.id} cannot be used`);
    assert.ok(E.useBooster(run, 0, target), `${def.id} did nothing`);
    assert.equal(run.boosters.length, 0);
  }
});

test('a Hammer and a Patch Kit only reach the board', () => {
  const reach = (map, booster, target) => { const run = setup({ map }); run.boosters = [booster]; return E.reachOf(run, 0, target); };
  assert.equal(reach('classic', 'hammer', 0).length, 9);
  assert.equal(reach('classic', 'hammer', 63).length, 9);
  assert.deepEqual(reach('tower', 'hammer', E.at(9, 5)), [59, 60, 61, 67, 68, 69, 75, 76, 77]);
  assert.equal(reach('donut', 'hammer', E.at(2, 3)).length, 7);
  assert.equal(reach('donut', 'patch', E.at(3, 0)).length, 6);
  const run = setup({ map: 'donut' });
  run.boosters = ['filler'];
  assert.equal(E.canUse(run, 0, E.at(3, 3)), false);
  assert.equal(E.canUse(run, 0, E.at(3, 2)), true);
});

test('a Patch Kit fills a row and scores it', () => {
  const run = setup();
  paint(run, ['00000...', E8, E8, E8, E8, E8, E8, '1.......']);
  run.boosters = ['patch'];
  assert.equal(scoreOf(E.useBooster(run, 0, 2)).pattern, 'single');
});

// ---------------------------------------------------------------- chaos boosters

/** A run in a level with a busy board and one chaos booster in a slot. */
function chaos(id, opts = {}) {
  const run = setup({ tray: ['dot', 'h2', 'q2'], tiles: ['yoyo', 'bubblewrap'], ...opts });
  paint(run, ['000000..', '11111...', E8, '22......', E8, E8, '3.......', E8]);
  run.level.score = 1000;
  run.boosters = [id];
  return run;
}

test('every chaos booster works on a busy board, and only comes from Chaos Packs', () => {
  for (const def of CHAOS) {
    const run = chaos(def.id);
    assert.equal(BOOSTER[def.id], def);
    assert.ok(E.canUse(run, 0), `${def.id} cannot be used`);
    assert.ok(E.useBooster(run, 0, def.target === 'none' ? undefined : 9), `${def.id} did nothing`);
    assert.equal(run.boosters.length, 0);
    assert.ok(!BOOSTERS.includes(def), 'not in Booster Packs, Superpops or the Booster Belt');
  }
});

test('a Coin Flip doubles the score or halves it', () => {
  const seen = new Set();
  for (let i = 0; i < 30; i++) {
    const run = chaos('coinflip', { goal: 1e9 });
    run.rng.luck = i * 7919 + 1;
    const flip = E.useBooster(run, 0).find((e) => e.t === 'flip');
    assert.equal(run.level.score, flip.heads ? 2000 : 500);
    seen.add(flip.heads);
  }
  assert.equal(seen.size, 2, 'both sides come up');
  const run = chaos('coinflip');
  run.level.score = 0;
  assert.equal(E.canUse(run, 0), false, 'nothing to flip yet');
});

test('a Black Hole swallows a 5x5 area and leaves a stone', () => {
  const run = chaos('blackhole');
  assert.equal(E.reachOf(run, 0, E.at(3, 3)).length, 25);
  assert.equal(E.reachOf(run, 0, 0).length, 25, 'it stays on the board');
  assert.deepEqual(E.reachOf(run, 0, 0).slice(0, 5), [0, 1, 2, 3, 4]);
  const ev = E.useBooster(run, 0, E.at(1, 1));
  assert.equal(ev.find((e) => e.t === 'smash').cells.length, 5 + 5 + 2);
  assert.deepEqual(run.level.board[E.at(1, 1)], { c: -1, g: null, k: 'stone', hp: 2, t: 1 });
  assert.ok(run.level.board.every((cell, i) => !cell || i === E.at(1, 1) || E.rowOf(i) > 4 || E.colOf(i) > 4));
});

test('Gravity pulls every square down, and full lines pop', () => {
  const run = chaos('gravity');
  paint(run, ['0000....', E8, '....1111', E8, E8, E8, E8, '2.......']);
  const ev = E.useBooster(run, 0);
  assert.equal(scoreOf(ev).pattern, 'single', 'the bottom row filled up and popped');
  assert.equal(run.level.board.filter(Boolean).length, 1, 'only the square that landed on top of the row is left');
  assert.ok(run.level.board[E.at(6, 0)]);
  const still = chaos('gravity');
  paint(still, [E8, E8, E8, E8, E8, E8, E8, '1111....']);
  assert.equal(E.canUse(still, 0), false, 'nothing can fall');
});

test('a Jackpot pays 12 coins and takes a tray', () => {
  const run = chaos('jackpot');
  const [coins, max] = [run.coins, run.level.trayMax];
  E.useBooster(run, 0);
  assert.equal(run.coins, coins + 12);
  assert.equal(run.level.trayMax, max - 1);
  const last = chaos('jackpot');
  last.level.trayNo = last.level.trayMax;
  assert.equal(E.canUse(last, 0), false, 'not on the last tray');
});

test('a Devil’s Deal levels every pattern up and costs a swap every level after', () => {
  const run = chaos('devil');
  const swaps = run.level.swaps;
  E.useBooster(run, 0);
  assert.ok(PATTERNS.every((p) => run.patterns[p.id] === 2));
  assert.equal(run.level.swaps, swaps - 1);
  run.level.hit = true;
  E.cashIn(run);
  E.collect(run);
  E.leaveShop(run);
  E.light(run);
  assert.equal(run.level.swaps, swaps - 1, 'still one fewer in the next level');
});

test('a Shrink Ray turns the tray into single squares for one tray only', () => {
  const run = chaos('shrink', { colors: [1, 2, 3] });
  const bag = run.bag.length;
  const tray = [...run.level.tray];
  const ev = E.useBooster(run, 0);
  assert.deepEqual(ev.find((e) => e.t === 'shrunk').slots, [1, 2], 'a dot is already one square');
  assert.equal(run.level.tray[0], tray[0]);
  assert.deepEqual(run.level.tray.map((id) => E.pieceOf(run, id).shape), ['dot', 'dot', 'dot']);
  assert.deepEqual(run.level.tray.map((id) => E.pieceOf(run, id).color), [1, 2, 3]);
  assert.ok(run.level.used.includes(tray[1]) && run.level.used.includes(tray[2]), 'the real blocks go back to the bag');
  E.place(run, 1, 2, 7);
  assert.equal(run.bag.length, bag + 1, 'a played square is gone from the bag');
  E.place(run, 0, 4, 7);
  E.place(run, 2, 4, 6);
  assert.equal(run.bag.length, bag, 'all gone once the tray is played');
  assert.ok(run.bag.every((p) => !p.temp));
});

test('a Sacrifice swaps a random tile for a Rare one in the same place', () => {
  const run = chaos('sacrifice');
  const ev = E.useBooster(run, 0).find((e) => e.t === 'sacrifice');
  assert.equal(run.tiles.length, 2);
  const k = ['yoyo', 'bubblewrap'].indexOf(ev.gone);
  assert.ok(k >= 0);
  assert.equal(run.tiles[k].id, ev.id);
  assert.equal(TILE[ev.id].tier, 2);
  const empty = chaos('sacrifice', { tiles: [] });
  assert.equal(E.canUse(empty, 0), false, 'nothing to give up');
});

test('Overtime gives 3 trays and raises the goal by a quarter', () => {
  const run = chaos('overtime', { goal: 2000 });
  const max = run.level.trayMax;
  E.useBooster(run, 0);
  assert.equal(run.level.trayMax, max + 3);
  assert.equal(run.level.goal, 2500);
  const done = chaos('overtime');
  done.level.hit = true;
  assert.equal(E.canUse(done, 0), false, 'not once the goal is met');
});

test('a Midas Touch turns plain squares to Gem and takes the swaps', () => {
  const run = chaos('midas');
  run.level.board[0].g = 'zap';
  E.useBooster(run, 0);
  assert.equal(run.level.board[0].g, 'zap', 'squares with an effect keep it');
  assert.ok(run.level.board.filter(Boolean).slice(1).every((cell) => cell.g === 'gem'));
  assert.equal(run.level.swaps, 0);
});

test('Dynamite blows up a row and a column as a Cross, after the combo resets', () => {
  const run = chaos('dynamite');
  run.level.combo = 4;
  assert.equal(E.reachOf(run, 0, E.at(1, 2)).length, 15);
  const ev = E.useBooster(run, 0, E.at(1, 2));
  const lines = ev.find((e) => e.t === 'lines');
  assert.deepEqual([lines.rows, lines.cols, lines.pattern, lines.combo], [[1], [2], 'cross', 1]);
  assert.equal(scoreOf(ev).removed.length, 5 + 1, 'the five in its row and the one above in its column');
  assert.ok(run.level.board.every((cell, i) => !cell || (E.rowOf(i) !== 1 && E.colOf(i) !== 2)));
  const empty = chaos('dynamite');
  assert.equal(E.canUse(empty, 0, E.at(5, 7)), false, 'nothing there to blow up');
});

// ---------------------------------------------------------------- the shop

test('the shop shows two cards, one superpower and two different packs', () => {
  const kinds = {};
  const sizes = {};
  for (let i = 0; i < 300; i++) {
    const run = inShop({ seed: `stock${i}` });
    assert.equal(run.phase, 'shop');
    assert.equal(run.shop.offers.length, 2);
    const [a, b] = run.shop.offers;
    assert.ok(E.cardKind(a) !== E.cardKind(b) || a.id !== b.id, 'the same card twice');
    for (const o of run.shop.offers) kinds[E.cardKind(o)] = (kinds[E.cardKind(o)] || 0) + 1;
    assert.ok(POWERS.some((p) => p.id === run.offer.id));
    assert.equal(run.shop.packs.length, 2);
    assert.notEqual(run.shop.packs[0].id, run.shop.packs[1].id);
    assert.deepEqual(run.shop.packs[0], { id: 'boosters', size: 'normal', price: 3 }, 'the first pack of a run is a plain Booster Pack');
    const later = inShop({ seed: `stock${i}`, later: true });
    for (const p of later.shop.packs) sizes[p.size] = (sizes[p.size] || 0) + 1;
  }
  // Mostly tiles, some effects, and few patterns and boosters.
  assert.ok(kinds.tile > 300 && kinds.effect > 60 && kinds.pattern > 15 && kinds.booster > 15, JSON.stringify(kinds));
  assert.ok(kinds.pattern < kinds.effect && kinds.booster < kinds.effect, JSON.stringify(kinds));
  assert.ok(sizes.normal > sizes.chunk && sizes.chunk > sizes.cluster && sizes.cluster > 20, JSON.stringify(sizes));
});

test('buying a tile needs coins and room on the shelf', () => {
  const run = inShop();
  const [first, second] = TILES.slice(0, 2).map((t) => ({ kind: 'tile', id: t.id, price: t.cost }));
  run.shop.offers = [first, second];
  run.coins = first.price - 1;
  assert.equal(E.buyCard(run, 0), 'poor');
  run.coins = first.price + second.price;
  assert.equal(E.buyCard(run, 0), 'ok');
  assert.equal(E.buyCard(run, 0), 'no');
  assert.equal(run.coins, second.price);
  assert.equal(run.tiles.at(-1).id, first.id);
  while (run.tiles.length < E.shelfSize(run)) run.tiles.push({ uid: run.nextId++, id: TILES.find((t) => !run.tiles.some((x) => x.id === t.id) && t.id !== second.id).id });
  assert.equal(E.buyCard(run, 1), 'full');
  assert.equal(E.sellTile(run, run.tiles[0].uid), Math.max(1, Math.floor(first.price / 2)));
  run.coins = second.price;
  assert.equal(E.buyCard(run, 1), 'ok');
});

test('a card can also be an effect, a pattern or a booster', () => {
  const run = inShop({ coins: 99 });
  run.shop.offers = [{ kind: 'pattern', id: 'cross', price: 4 }, { kind: 'booster', id: 'hammer', price: 3 }, { kind: 'effect', id: 'glitter', price: 5 }, { id: TILES[3].id, price: 4 }];
  assert.equal(E.buyCard(run, 0), 'ok');
  assert.equal(run.patterns.cross, 2);
  run.boosters = ['spare', 'fresh'];
  assert.equal(E.buyCard(run, 1), 'full', 'a booster card needs a free slot');
  run.boosters = ['spare'];
  assert.equal(E.buyCard(run, 1), 'ok');
  assert.deepEqual(run.boosters, ['spare', 'hammer']);
  assert.equal(E.buyCard(run, 2), 'ok');
  assert.equal(run.pack.effect, 'glitter', 'an effect card asks which block gets it');
  assert.equal(run.pack.options.length, 6);
  assert.equal(E.skipPack(run), false, 'it has to go to a block');
  assert.equal(E.leaveShop(run), false);
  assert.equal(E.buyCard(run, 3), 'no', 'nothing else while choosing');
  const id = run.pack.options[2];
  const got = E.pickPack(run, 2);
  assert.equal(got.piece.id, id);
  assert.equal(E.pieceOf(run, id).effect, 'glitter');
  assert.ok(got.done && run.pack === null);
  assert.equal(E.buyCard(run, 3), 'ok', 'a card from an older save, without a kind, is a tile');
  assert.equal(run.tiles.at(-1).id, TILES[3].id);
  assert.equal(run.coins, 99 - 4 - 3 - 5 - 4);
});

test('new tiles cost one coin more each time', () => {
  const run = inShop();
  const prices = [];
  for (let i = 0; i < 3; i++) {
    prices.push(E.rerollPrice(run));
    const before = run.coins;
    assert.equal(E.reroll(run), 'ok');
    assert.equal(run.coins, before - prices[i]);
  }
  assert.deepEqual(prices, [2, 3, 4]);
});

test('a superpower waits for a whole stage, and can be bought once', () => {
  const run = inShop();
  const { id } = run.offer;
  E.leaveShop(run);
  passLevel(run);
  assert.equal(run.offer.id, id);
  run.coins = 50;
  assert.equal(E.buyPower(run), 'ok');
  assert.equal(E.buyPower(run), 'no');
  assert.equal(E.power(run, id), 1);
  E.leaveShop(run);
  assert.equal(run.round, 2);
  passLevel(run);
  assert.ok(!run.offer.sold, 'after a boss there is a new one');
});

test('every superpower does what it says', () => {
  const buy = (id) => {
    const run = inShop();
    run.offer = { id };
    assert.equal(E.buyPower(run), 'ok', id);
    return run;
  };
  const plain = inShop();
  const level = (run) => { E.leaveShop(run); E.light(run); return run.level; };
  const clear = (run) => {
    paint(run, ['0000000.', E8, E8, E8, E8, E8, E8, '1.......']);
    setTray(run, ['dot', 'dot', 'dot']);
    run.level.goal = 1e9;
    return scoreOf(E.place(run, 0, 0, 7));
  };
  const offers = buy('window');
  assert.equal(offers.shop.offers.length, 3);
  assert.equal(buy('shelf') && E.shelfSize(buy('shelf')), E.shelfSize(plain) + 1);
  const belt = buy('belt');
  assert.equal(E.pocketSize(belt), E.pocketSize(plain) + 1);
  assert.equal(belt.boosters.length, 1);
  assert.equal(E.graceSize(buy('keeper')), E.graceSize(plain) + 1);
  assert.ok(PATTERNS.every((p) => buy('allup').patterns[p.id] === 2));
  assert.equal(E.rerollPrice(buy('coupons')), E.rerollPrice(plain) - 1);

  const base = level(plain);
  assert.equal(level(buy('extratray')).trayMax, base.trayMax + 1);
  assert.equal(level(buy('swapper')).swaps, base.swaps + 2);
  const heavy = buy('heavy');
  const turbo = buy('turbo');
  level(heavy);
  level(turbo);
  assert.equal(clear(heavy).points, 20 + 8 * 9);
  assert.equal(clear(turbo).boost, 2 + 4);

  const payday = buy('payday');
  E.leaveShop(payday);
  E.light(payday);
  payday.level.hit = true;
  E.cashIn(payday);
  assert.equal(payday.payout.lines.find((l) => l.label === 'Payday').n, 2);
  assert.equal(new Set(POWERS.map((p) => p.id)).size, 11, 'a superpower is not tested here');
});

test('a Booster Pack fills a slot, and stays shut while both are full', () => {
  for (let i = 0; i < 20; i++) assert.ok(inShop({ seed: `first${i}` }).shop.packs.some((p) => p.id === 'boosters'), 'the first shop has one');
  const run = inShop({ coins: 10 });
  run.shop.packs = [{ id: 'boosters', price: 3 }, { id: 'boosters', price: 3 }];
  run.boosters = ['hammer'];
  assert.equal(E.openPack(run, 0), 'ok');
  assert.equal(new Set(run.pack.options).size, 3);
  const { booster } = E.pickPack(run, 2);
  assert.deepEqual(run.boosters, ['hammer', booster]);
  assert.equal(E.openPack(run, 1), 'full');
  assert.equal(run.coins, 7, 'a pack that stays shut is free');
  assert.equal(E.sellBooster(run, 5), 0);
  assert.equal(E.sellBooster(run, 0), 1);
  assert.deepEqual([run.boosters, run.coins], [[booster], 8]);
  assert.equal(E.openPack(run, 1), 'ok');
  E.skipPack(run);
  E.leaveShop(run);
  assert.equal(E.sellBooster(run, 0), 0, 'only in the shop');
});

/** Takes option `k` from the open pack; an effect also goes to the first block offered. */
function takeFrom(run, k) {
  const chosen = run.pack.options[k];
  let got = E.pickPack(run, k);
  if (got.step === 2) {
    assert.equal(run.pack.options.length, 6);
    got = { ...E.pickPack(run, 0), chosen };
    assert.equal(got.piece.effect, chosen);
  }
  return { ...got, chosen };
}

test('packs let you pick one of three, and can be skipped', () => {
  for (const { id } of PACKS) {
    const run = inShop();
    run.shop.packs[0] = { id, price: 3 };  // a pack from before 2.5, with no size
    const before = JSON.parse(JSON.stringify(run));
    assert.equal(E.openPack(run, 0), 'ok');
    assert.equal(run.coins, before.coins - 3);
    assert.equal(run.pack.options.length, 3);
    assert.equal(new Set(run.pack.options.map((o) => JSON.stringify(o))).size, 3, 'three different things');
    assert.equal(E.leaveShop(run), false, 'the shop stays open while a pack is open');
    const got = takeFrom(run, 1);
    const { chosen } = got;
    if (id === 'blocks') {
      assert.equal(run.bag.length, before.bag.length + 1);
      assert.equal(got.piece.shape, chosen.shape);
    } else if (id === 'patterns') assert.equal(run.patterns[chosen], before.patterns[chosen] + 1);
    else if (id === 'boosters' || id === 'chaos') assert.equal(run.boosters.at(-1), chosen);
    else if (id === 'tiles') {
      assert.equal(run.tiles.at(-1).id, chosen);
      assert.equal(TILE[chosen] && before.tiles.some((t) => t.id === chosen), false, 'never a tile you have');
    } else assert.equal(run.bag.length, before.bag.length);
    assert.ok(got.done);
    assert.equal(run.pack, null);
    assert.equal(E.openPack(run, 0), 'no');
    run.shop.packs[1].price = 0;
    assert.equal(E.openPack(run, 1), 'ok');
    E.skipPack(run);
    assert.equal(run.pack, null);
    assert.ok(E.leaveShop(run));
  }
});

test('a Chunk shows five and you pick one, a Cluster shows five and you pick two', () => {
  for (const { id } of PACKS) {
    const run = inShop({ coins: 99 });
    run.boosters = [];
    run.shop.packs = [{ id, size: 'chunk', price: 5 }, { id, size: 'cluster', price: 7 }];
    assert.equal(E.openPack(run, 0), 'ok');
    assert.equal(run.pack.options.length, 5);
    assert.ok(takeFrom(run, 4).done, `${id}: a Chunk is used up after one pick`);
    assert.equal(run.pack, null);

    run.boosters = [];
    const before = JSON.parse(JSON.stringify(run));
    assert.equal(E.openPack(run, 1), 'ok');
    assert.equal(run.pack.options.length, 5);
    const first = takeFrom(run, 0);
    assert.ok(!first.done && run.pack, `${id}: a Cluster has a second pick`);
    assert.equal(run.pack.options.length, 4, 'the first pick is gone from the pack');
    assert.equal(E.leaveShop(run), false);
    const second = takeFrom(run, 3);
    assert.ok(second.done && run.pack === null);
    assert.notDeepEqual(first.chosen, second.chosen);
    if (id === 'blocks') assert.equal(run.bag.length, before.bag.length + 2);
    if (id === 'patterns') assert.equal(run.patterns[first.chosen] + run.patterns[second.chosen], before.patterns[first.chosen] + before.patterns[second.chosen] + 2);
    if (id === 'boosters' || id === 'chaos') assert.deepEqual(run.boosters.slice(-2), [first.chosen, second.chosen]);
    if (id === 'tiles') assert.deepEqual(run.tiles.slice(-2).map((t) => t.id), [first.chosen, second.chosen]);
    if (id === 'effects') assert.ok([first, second].every((g) => E.pieceOf(run, g.piece.id).effect === g.chosen));
    assert.ok(E.leaveShop(run));
  }
});

test('a pack never gives more than there is room for', () => {
  const run = inShop({ coins: 99 });
  run.shop.packs = [{ id: 'chaos', size: 'cluster', price: 7 }, { id: 'tiles', size: 'cluster', price: 10 }];
  run.boosters = ['hammer', 'fresh'];
  assert.equal(E.openPack(run, 0), 'full', 'no free booster slot');
  run.boosters = ['hammer'];
  assert.equal(E.openPack(run, 0), 'ok');
  assert.equal(run.pack.left, 1, 'only one slot is free, so only one pick');
  const { booster, done } = E.pickPack(run, 1);
  assert.ok(done);
  assert.ok(CHAOS.some((c) => c.id === booster));
  while (run.tiles.length < E.shelfSize(run) - 1) run.tiles.push({ uid: run.nextId++, id: TILES.find((t) => !run.tiles.some((x) => x.id === t.id)).id });
  assert.equal(E.openPack(run, 1), 'ok');
  assert.equal(run.pack.left, 1);
  assert.ok(E.pickPack(run, 0).done);
  assert.equal(run.tiles.length, E.shelfSize(run));
  assert.equal(new Set(run.tiles.map((t) => t.id)).size, run.tiles.length);
});

test('chunk and cluster packs cost more, and their words say so', () => {
  const run = inShop({ seed: 'PRICES', later: true });
  for (const p of run.shop.packs) assert.equal(p.price, E.priceOf(run, PACK[p.id].cost + PACK_SIZE[p.size].extra));
  assert.equal(packName('tiles', 'chunk'), 'Chunk Tile Pack');
  assert.equal(packName('chaos'), 'Chaos Pack');
  assert.equal(packText('boosters'), 'Pick 1 of 3 boosters. It waits in a slot beside your tiles until you use it.');
  assert.equal(packText('boosters', 'cluster'), 'Pick 2 of 5 boosters. They wait in the slots beside your tiles until you use them.');
  assert.equal(packText('effects', 'chunk'), 'Pick 1 of 5 special effects, then the block that gets it.');
  for (const { id } of PACKS) for (const { id: size } of PACK_SIZES) assert.ok(!/[{}|]/.test(packText(id, size)), `${id} ${size}`);
});

test('blocks can be smashed out of the bag, down to the smallest bag', () => {
  const run = inShop({ coins: 999 });
  const size = run.bag.length;
  assert.equal(E.smash(run, run.bag[3].id), 'ok');
  assert.equal(run.bag.length, size - 1);
  for (let i = 0; i < 40; i++) E.smash(run, run.bag[0].id);
  assert.equal(run.bag.length, MIN_BAG);
  assert.equal(E.smash(run, run.bag[0].id), 'small');
});

// ---------------------------------------------------------------- the numbers and the words

test('goals always go up', () => {
  for (const { n } of TOKENS) {
    for (let stage = 1; stage <= 14; stage++) {
      for (let round = 0; round < 3; round++) {
        if (round) assert.ok(goalFor(stage, round, n) > goalFor(stage, round - 1, n), `stage ${stage} round ${round}`);
        assert.ok(goalFor(stage + 1, round, n) > goalFor(stage, round, n), `stage ${stage + 1} round ${round}`);
      }
    }
  }
});

test('there are words for everything, and no name is used twice', () => {
  const run = E.newRun({ seed: 'TEXT' });
  for (const t of TILES) assert.ok(t.text({ n: t.n ?? 0 }, run).length > 8, t.id);
  for (const x of [...EFFECTS, ...BOOSTERS, ...CHAOS, ...BOSSES, ...PACKS, ...POWERS, ...MAPS, ...TOKENS]) assert.ok(x.text.length > 5, x.id);
  for (const b of [...BOOSTERS, ...CHAOS]) assert.equal(!!b.ask, b.target !== 'none', `${b.id}: what to ask, when it needs a target`);
  for (const list of [TILES, EFFECTS, [...BOOSTERS, ...CHAOS], BOSSES, PATTERNS, MAPS, PACKS, POWERS]) {
    assert.equal(new Set(list.map((x) => x.id)).size, list.length, 'duplicate id');
    assert.equal(new Set(list.map((x) => x.name)).size, list.length, 'duplicate name');
  }
  for (const b of BOSSES) assert.equal(/[{}]/.test(b.text), !!b.book, `${b.id} needs its own words for the sticker book`);
  for (const pair of FINAL_PAIRS) for (const id of pair) assert.ok(BOSSES.some((b) => b.id === id), id);
});

// ---------------------------------------------------------------- whole runs

function checkRun(run) {
  assert.ok(Number.isFinite(run.coins) && run.coins >= 0, `coins ${run.coins}`);
  assert.ok(run.tiles.length <= E.shelfSize(run), 'too many tiles');
  assert.ok(run.boosters.length <= E.pocketSize(run), 'too many boosters');
  assert.equal(new Set(run.tiles.map((t) => t.id)).size, run.tiles.length, 'same tile twice');
  for (const p of POWERS) assert.ok(E.power(run, p.id) <= p.max, `too much ${p.id}`);
  const f = run.level;
  const { on } = E.mapOf(run);
  assert.equal(f.board.length, on.length);
  assert.ok(f.board.every((cell, i) => !cell || on[i]), 'a square that is not on the board');
  assert.ok(f.cat < 0 || on[f.cat], 'the cat fell off');
  assert.ok(Number.isFinite(f.score) && f.score >= 0, `score ${f.score}`);
  if (run.phase === 'play') {
    assert.ok(f.tray.some((id) => id != null), 'empty tray while playing');
    assert.ok(f.need > 0, 'nothing to place while playing');
    assert.ok(f.trayNo <= f.trayMax, 'too many trays');
    const { rows, cols } = E.fullLines(run);
    // A row of jelly can stay full for one extra move; anything else should have cleared.
    if (rows.length + cols.length) assert.ok(f.clears > 0);
    const everywhere = [...f.deck, ...f.used, ...f.tray.filter((id) => id != null)];
    assert.equal(new Set(everywhere).size, everywhere.length, 'a block is in two places');
    assert.ok(f.tray.every((id) => id == null || E.pieceOf(run, id)), 'a block in the tray is not in the bag');
    assert.ok(![...f.deck, ...f.used].some((id) => E.pieceOf(run, id)?.temp), 'a Shrink Ray square would come back');
  } else if (run.phase !== 'hit') assert.ok(run.bag.every((p) => !p.temp), 'a Shrink Ray square outlived its level');
  if (run.pack) assert.ok(run.phase === 'shop' && run.pack.left > 0 && run.pack.options.length > 0, 'a pack with nothing left in it');
}

test('bots finish many runs on every map and with every token without breaking a rule', () => {
  for (const { id } of MAPS) {
    for (const { n } of TOKENS) playRun({ seed: `${id}${n}`, map: id, difficulty: n }, { check: checkRun });
  }
});

test('endless stages keep working', () => {
  let deepest = 0;
  for (let i = 0; i < 6; i++) {
    const run = playRun({ seed: `deep${i}` }, {
      check: checkRun,
      maxStage: 12,
      // Give the bot a push so it gets past the Block King.
      onLevel: (r) => { if (r.phase === 'over') { r.phase = 'play'; r.level.hit = true; E.cashIn(r); } },
    });
    deepest = Math.max(deepest, run.stage);
  }
  assert.ok(deepest >= 12);
});

test('a saved run continues exactly like the original', () => {
  const reload = (r) => {
    const copy = JSON.parse(JSON.stringify(r));
    for (const key of Object.keys(r)) delete r[key];
    Object.assign(r, copy);
  };
  for (const map of ['classic', 'smiley']) {
    const [again, straight] = [reload, () => {}].map((check) => JSON.stringify(playRun({ seed: 'SAVE', map }, { check })));
    assert.equal(again, straight);
  }
});

// ----------------------------------------------------------------

let failed = 0;
for (const [name, fn] of tests) {
  try {
    const t0 = Date.now();
    await fn();
    const ms = Date.now() - t0;
    console.log(`  ok    ${name}${ms > 200 ? `  (${ms} ms)` : ''}`);
  } catch (err) {
    failed++;
    console.log(`  FAIL  ${name}\n        ${err.stack.split('\n').slice(0, 6).join('\n        ')}`);
  }
}
console.log(`\n${tests.length - failed} of ${tests.length} passed`);
process.exitCode = failed ? 1 : 0;
