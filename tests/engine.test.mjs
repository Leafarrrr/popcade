// Run with: npm test
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';
import { SHAPES, SHAPE_IDS } from '../js/shapes.js';
import {
  BASE_SHELF, BASE_SWAPS, BASE_TRAYS, BLAST_TIMES, BOOSTER, BOOSTERS, BOSSES, CHAOS, DEAL_PATTERNS, EFFECTS, FINAL_PAIRS, GROW_BOOST, GROW_POINTS, HOLE_POINTS, MIN_BAG, PACK, PACKS, PACK_SIZE, PACK_SIZES,
  GAME_VERSION, LAST_STAGE, PATTERNS, POWERS, PURPLE, ROUND_PAY, TOKEN, TOKENS, fromEight, goalFor, movesWith, openTo, packName, packText,
  tokenOfMove, tokenRules, tokenSum,
} from '../js/content.js';
import { BOSS_CROWN, BUILDS, RARITIES, TILE, TILES, tileCost } from '../js/tiles.js';
import { CHAMPS } from '../js/champs.js';
import { DEEDS, check as unlock, isLocked, lockedIds } from '../js/unlocks.js';
import { MAP, MAPS } from '../js/maps.js';
import { FEAT, FEATS, FEAT_GROUPS, check as checkFeats, earned } from '../js/feats.js';
import { BOSS_TALK, FINAL_BOSS } from '../js/content.js';
import { dropRun, loadRun, saveRun } from '../js/store.js';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { plan, playLevel, playRun } from './bot.mjs';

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
  if (run.pack?.gift) E.skipPack(run); // the first shop's free crown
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
const CHECKERS = ['0.0.0.0.', '.0.0.0.0', '0.0.0.0.', '.0.0.0.0', '0.0.0.0.', '.0.0.0.0', '0.0.0.0.', '.0.0.0.0'];

/** The first place a block in the tray fits: [slot, row, column]. */
function firstFit(run) {
  const f = run.level;
  for (let slot = 0; slot < f.tray.length; slot++) {
    if (!E.canPlay(run, slot)) continue;
    const shape = SHAPES[E.pieceOf(run, f.tray[slot]).shape];
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (E.fits(run, shape, r, c)) return [slot, r, c];
  }
  return null;
}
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
  assert.equal(MAP.classic.loops.length, 1);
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
    const words = { trays: /tray/, swaps: /swap/, shelf: /crowns/, hand: /to a tray/, markup: /costs/, coins: /coins/, tile: /Piggy Bank/, boosters: /boosters/, colors: /blue or red/ };
    for (const [key, word] of Object.entries(words)) assert.equal(map[key] !== undefined, word.test(map.text), `${map.id}: ${key}`);
  }
});

test('star spaces give ×1.2 Boost each', () => {
  // No map has stars of its own since Bullseye was taken out. Star Stickers makes the corners stars: the top row has two.
  const run = setup({ tiles: ['starstickers'] });
  paint(run, ['0000000.', E8, E8, E8, E8, E8, E8, '...3....']);
  const s = scoreOf(E.place(run, 0, 0, 7));
  assert.ok(Math.abs(s.boost - 2 * 1.2 * 1.2) < 1e-9);
  for (const id of ['starstickers', 'snowglobe']) assert.match(TILE[id].text(), /1\.2 Boost/, id);
  assert.ok(MAPS.every((map) => map.stars.size === 0));
});

test('edges and corners follow the shape of the board', () => {
  const points = (map, tiles, lines, r, c) => {
    const run = setup({ map, tiles });
    paint(run, lines);
    return scoreOf(E.place(run, 0, r, c));
  };
  // Row 3 of the Donut: both ends are on the edge, and so are the two spaces beside the hole.
  assert.equal(points('donut', ['train'], [E8, E8, E8, '000..00.', '3.......'], 3, 7).points, 20 + 6 * 5 + 4 * 8);
  assert.equal(points('classic', ['train'], [E8, E8, E8, '0000000.', '3.......'], 3, 7).points, 20 + 8 * 5 + 2 * 8);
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

test('every map has 5 tokens, and every token adds rules to the ones before it', () => {
  const level = (n) => { const run = E.newRun({ seed: 'TOKEN', difficulty: n }); E.light(run); return run; };
  const [trays, swaps, stones] = [(n) => level(n).level.trayMax, (n) => level(n).level.swaps, (n) => level(n).level.board.filter((s) => s?.k === 'stone').length];
  assert.deepEqual(TOKENS.map((t) => t.name), ['White Token', 'Green Token', 'Purple Token', 'Black Token', 'Gold Token']);
  assert.deepEqual(TOKENS.map((t) => t.n), TOKENS.map((_, i) => i + 1));
  assert.deepEqual(TOKENS.map((t) => TOKEN[t.id]), TOKENS.map((t) => t.n));
  // Each is as hard as the token of its color was when there were 8: White 1, Green 3, Purple 5, Black 7 and Gold 8.
  assert.deepEqual([1, 2, 5].map(swaps), [3, 2, 2]);
  assert.deepEqual([1, 2, 3, 4, 5].map((n) => goalFor(1, 0, n)), [800, 920, 920, 1000, 1000]);
  assert.deepEqual([2, 3, 5].map((n) => E.priceOf(level(n), 4)), [4, 5, 5]);
  assert.deepEqual([2, 3, 5].map(stones), [0, 2, 2]);
  assert.deepEqual([3, 4, 5].map(trays), [8, 7, 7]);
  assert.deepEqual([1, 2, 3, 4, 5].map((n) => tokenSum(n, 'tricks')), [0, 0, 0, 0, 1]);
  assert.deepEqual(tokenRules(1), []);
  assert.deepEqual(tokenRules(2), ['\u22121 swap', 'Goals +15%']);
  assert.deepEqual(tokenRules(5), ['\u22121 swap', 'Prices +1', '2 stones', '\u22121 tray', 'Goals +30%', 'Double bosses'], 'Goals +30% takes the place of Goals +15%');
  // A map starts with only the first token, and every win with its hardest one opens the next, up to the last.
  assert.deepEqual([undefined, 0, 1, 2, 4, 5].map((won) => openTo(won)), [1, 1, 2, 3, 5, 5]);
  // The words say the same as the numbers: a rule for each change, with its number in it.
  const WORD = { swaps: 'swap', trays: 'tray', markup: 'Prices', stones: 'stones', goal: 'Goals', tricks: 'Double' };
  for (const t of TOKENS) {
    assert.equal((t.rules || []).length, Object.keys(t.mods || {}).length, t.name);
    for (const [key, value] of Object.entries(t.mods || {})) {
      const rule = t.rules.find((r) => r.includes(WORD[key]));
      assert.ok(rule, `${t.name}: ${key}`);
      if (key === 'goal') assert.ok(rule.includes(`+${Math.round(tokenSum(t.n, 'goal') * 100)}%`), rule);
      else if (key !== 'tricks') assert.ok(rule.includes(String(Math.abs(value))), rule);
    }
  }
});

test('a champion brings one move with the White Token, two more with each token after it, and all seven with the Black', () => {
  assert.deepEqual(TOKENS.map((t) => movesWith(t.n)), [1, 3, 5, 7, 7]);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map(tokenOfMove), [1, 2, 2, 3, 3, 4, 4]);
  for (const c of CHAMPS) assert.equal(c.moves.length, movesWith(TOKENS.length), c.id);
  const at = [LAST_STAGE, 2];
  for (const { n } of TOKENS.filter((t) => t.n < TOKEN.gold)) {
    const run = E.newRun({ seed: `MOVES${n}`, map: 'tower', difficulty: n, at });
    assert.deepEqual(E.champMoves(run), CHAMPS.find((c) => c.map === 'tower').moves.slice(0, movesWith(n)), `token ${n}`);
    assert.deepEqual(run.level.champ?.moves, E.champMoves(run), `token ${n}: the fight has them too`);
  }
});

test('saves from the time of 8 tokens count with the 5 of now, and are changed only once', async () => {
  const load = async (kept) => {
    globalThis.localStorage = { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = String(v); }, removeItem: (k) => { delete kept[k]; } };
    return import(`../js/store.js?case=${Math.random()}`);
  };
  // White, Blue, Green, Red, Purple, Orange, Black, Gold: a win counts as the hardest kept token at or below it.
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7, 8].map(fromEight), [0, 1, 1, 2, 2, 3, 3, 4, 5]);
  const won = { classic: 8, tower: 7, donut: 6, heart: 5, crossroads: 4, zigzag: 3, jumbo: 2, jackpot: 1 };
  const kept = { 'popcade.meta': JSON.stringify({ won, last: { map: 'donut', difficulty: 7 }, wins: 36 }) };
  const store = await load(kept);
  assert.deepEqual(store.meta.won, { classic: 5, tower: 4, donut: 3, heart: 3, crossroads: 2, zigzag: 2, jumbo: 1, jackpot: 1 });
  // No map shuts a token it had open: the hardest open one was the Gold, the Gold, the Black…
  assert.deepEqual(Object.keys(won).map(store.topToken), [5, 5, 4, 4, 3, 3, 2, 2]);
  assert.deepEqual([store.meta.last, store.meta.wins, store.meta.tokens], [{ map: 'donut', difficulty: TOKEN.black }, 36, 5]);
  assert.equal(JSON.parse(kept['popcade.meta']).tokens, 5, 'kept on the phone at once');
  // The token chosen last becomes the one that the win before it opens now: Blue the Green, Red the Purple, Orange the Black.
  for (const [old, now] of [[1, 1], [2, 2], [3, 2], [4, 3], [5, 3], [6, 4], [7, 4], [8, 5]]) {
    const again = await load({ 'popcade.meta': JSON.stringify({ won: {}, last: { map: 'classic', difficulty: old } }) });
    assert.equal(again.meta.last.difficulty, now, `old token ${old}`);
  }
  // Loaded again, nothing changes twice.
  assert.deepEqual((await load(kept)).meta.won, store.meta.won);
  // A new player starts with nothing to change, and nothing is written for them.
  const empty = {};
  assert.deepEqual([(await load(empty)).meta.won, Object.keys(empty)], [{}, []]);
  // A run saved before goes on with the kept token at or below its own, and a won one shows the token its win opens now.
  const old = E.newRun({ seed: 'OLD', map: 'classic', difficulty: 1 });
  E.light(old);
  const runs = { 'popcade.run': JSON.stringify({ ...old, v: 3, difficulty: 7, opened: 8 }), 'popcade.test': JSON.stringify({ ...old, v: 3, difficulty: 2 }) };
  const later = await load(runs);
  assert.deepEqual(['v', 'difficulty', 'opened'].map((k) => later.loadRun('run')[k]), [E.SAVE_VERSION, TOKEN.black, TOKEN.gold]);
  assert.deepEqual(['v', 'difficulty', 'opened'].map((k) => later.loadRun('test')[k]), [E.SAVE_VERSION, TOKEN.white, undefined]);
  delete globalThis.localStorage;
});

test('with the Gold Token every boss has two different tricks', () => {
  for (let i = 0; i < 40; i++) {
    const run = E.newRun({ seed: `gold${i}`, difficulty: TOKEN.gold });
    assert.equal(new Set(run.boss.quirks).size, 2);
    assert.equal(run.boss.quirks[0], run.boss.id);
    assert.equal(E.bossLines(run).length, 2);
    assert.ok(E.bossLines(run).every((line) => !/[{}]/.test(line)), E.bossLines(run).join());
    assert.equal(E.newRun({ seed: `gold${i}`, difficulty: TOKEN.black }).boss.quirks.length, 1);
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

test('combos add boost, and two misses in a row end them', () => {
  const run = setup();
  run.level.combo = 4;
  paint(run, ['0000000.', E8, E8, E8, E8, E8, E8, '3.......']);
  assert.equal(scoreOf(E.place(run, 0, 0, 7)).boost, 2 + 4);
  assert.equal(run.level.combo, 5);
  E.place(run, 1, 3, 3);
  assert.equal(run.level.combo, 5);
  E.place(run, 2, 4, 5);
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
  const fresh = { volume: 80, music: 70, shake: 100, speed: 1, calm: false, buzz: true, symbols: false };
  assert.deepEqual(await load({}), fresh);
  assert.deepEqual(await load({ sound: false, fast: true }), { ...fresh, volume: 0, music: 0, speed: 2 });
  assert.deepEqual(await load({ volume: 0 }), { ...fresh, volume: 0, music: 0 });
  assert.deepEqual(await load({ volume: 0, music: 40 }), { ...fresh, volume: 0, music: 40 });
  assert.deepEqual(await load({ sound: true, fast: false }), fresh);
  assert.deepEqual(await load({ volume: 47, shake: 140, speed: 5 }), { ...fresh, volume: 50, shake: 100, speed: 1 });
  assert.deepEqual(await load({ volume: 'loud', shake: -20, speed: 1.5, calm: true }), { ...fresh, volume: 0, shake: 0, speed: 1.5, calm: true });
  delete globalThis.localStorage;
});

test('crowns score left to right, so order matters', () => {
  const play = (tiles) => {
    const run = setup({ tiles });
    paint(run, ['1111000.', E8, E8, E8, E8, E8, E8, '3.......']);
    return scoreOf(E.place(run, 0, 0, 7)).boost;
  };
  assert.equal(play(['megaphone', 'waterpistol']), (2 + 3) * 3);
  assert.equal(play(['waterpistol', 'megaphone']), 2 * 3 + 3);
});

test('color crowns count their own color, and a rainbow square or a Unicorn counts for all of them', () => {
  const lime = (tiles, effect) => {
    const run = setup({ tiles, effect, colors: [4, 4, 4] });
    paint(run, ['0000333.', E8, E8, E8, E8, E8, E8, '1.......']);
    return [scoreOf(E.place(run, 0, 0, 7)).points, run.tiles[0].n];
  };
  assert.deepEqual(lime(['limepop'], null), [20 + 8 * 5, 0]);
  assert.deepEqual(lime(['limepop'], 'rainbow'), [20 + 8 * 5 + 5 + 2, 2]);
  assert.deepEqual(lime(['limepop', 'unicorn'], null), [20 + 8 * 5 + 16, 16]);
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
  assert.deepEqual(['classic', 'tower', 'donut', 'heart', 'crossroads', 'zigzag'].map((id) => MAP[id].turn), ['quarter', 'half', 'quarter', 'flip', 'quarter', 'half']);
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

test('Leaky takes 8% of the score after every tray, never under a goal already reached, and never adds to it', () => {
  const plain = setup({ quirks: ['leaky'] });
  plain.level.score = 1000;
  E.place(plain, 0, 0, 0);
  E.place(plain, 1, 2, 2);
  assert.deepEqual(E.place(plain, 2, 4, 4).find((e) => e.t === 'cool'), { t: 'cool', lost: 80, score: 920 });
  assert.equal(plain.level.score, 920);
  // Past the goal it stops at the goal. Tails on a Coin Flip can leave the score under the goal, and then it
  // stays there: the leak used to lift it back up to the goal, with no event for the screen to show.
  for (const tails of [false, true]) {
    const run = setup({ quirks: ['leaky'], goal: 700 });
    run.level.score = tails ? 1270 : 720;
    E.place(run, 0, 0, 0);
    assert.ok(E.keepGoing(run));
    if (tails) {
      run.boosters = ['coinflip'];
      run.rng.luck = 1;
      assert.equal(E.useBooster(run, 0).find((e) => e.t === 'flip').heads, false);
      assert.equal(run.level.score, 635);
    }
    E.place(run, 1, 2, 2);
    const ev = E.place(run, 2, 4, 4); // the tray ends
    assert.equal(run.level.score, tails ? 635 : 700);
    assert.deepEqual(ev.filter((e) => e.score !== undefined).map((e) => e.score), tails ? [] : [700], 'every change to the score is an event');
  }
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

test('running out of trays ends the run, unless a Snooze Button gives one more', () => {
  for (const tiles of [[], ['snooze']]) {
    const run = setup({ tiles });
    run.level.trayNo = run.level.trayMax;
    const max = run.level.trayMax;
    E.place(run, 0, 0, 0);
    E.place(run, 1, 2, 2);
    E.place(run, 2, 4, 4);
    assert.equal(run.phase, tiles.length ? 'play' : 'over');
    if (!tiles.length) continue;
    assert.equal(run.level.trayMax, max + 1);
    setTray(run, ['dot', 'dot', 'dot']);
    E.place(run, 0, 6, 0);
    E.place(run, 1, 6, 2);
    E.place(run, 2, 6, 4);
    assert.equal(run.phase, 'over', 'only once a level');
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

test('an Eraser takes a block out of the tray and out of the bag for good', () => {
  const run = setup({ tray: ['dot', 'h2', 'q2'] });
  run.boosters = ['eraser'];
  const gone = run.level.tray[1];
  const size = E.bagSize(run);
  const ev = E.useBooster(run, 0, 1);
  assert.deepEqual(ev.find((e) => e.t === 'erased'), { t: 'erased', slot: 1, piece: { shape: 'h2', color: 0, effect: null } });
  assert.ok(!E.pieceOf(run, gone), 'gone from the bag');
  assert.equal(E.bagSize(run), size - 1);
  const fresh = run.level.tray[1];
  assert.ok(fresh != null && fresh !== gone, 'a new block takes its place');
  assert.equal(ev.find((e) => e.t === 'refill').id, fresh);
  assert.ok(![...run.level.deck, ...run.level.used].includes(gone));
  assert.equal(run.level.need, 3, 'the tray still wants all three');
  // Never below the smallest bag, the same as the shop's Remove.
  const small = setup({ tray: ['dot', 'h2', 'q2'] });
  small.boosters = ['eraser'];
  const tray = new Set(small.level.tray);
  small.bag = [...small.bag.filter((p) => tray.has(p.id)), ...small.bag.filter((p) => !tray.has(p.id))].slice(0, MIN_BAG);
  assert.equal(E.canUse(small, 0), false);
  assert.equal(E.canUse(small, 0, 1), false);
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

test('a Black Hole swallows a 5x5 area, leaves a stone, and gives Points back on the next clear', () => {
  const run = chaos('blackhole');
  assert.equal(E.reachOf(run, 0, E.at(3, 3)).length, 25);
  assert.equal(E.reachOf(run, 0, 0).length, 25, 'it stays on the board');
  assert.deepEqual(E.reachOf(run, 0, 0).slice(0, 5), [0, 1, 2, 3, 4]);
  const ev = E.useBooster(run, 0, E.at(1, 1));
  const hole = ev.find((e) => e.t === 'smash');
  assert.equal(hole.cells.length, 5 + 5 + 2);
  assert.equal(hole.gain, 12 * HOLE_POINTS);
  assert.equal(run.level.pull, 12 * HOLE_POINTS);
  assert.deepEqual(run.level.board[E.at(1, 1)], { c: -1, g: null, k: 'stone', hp: 2, t: 1 });
  assert.ok(run.level.board.every((cell, i) => !cell || i === E.at(1, 1) || E.rowOf(i) > 4 || E.colOf(i) > 4));
  paint(run, [E8, E8, E8, E8, E8, E8, E8, '.1111111']);
  const next = E.place(run, 0, 7, 0);
  const back = next.find((e) => e.t === 'bonus' && e.name === 'Black Hole');
  assert.deepEqual([back.text, back.unit], [`+${12 * HOLE_POINTS}`, 'Points']);
  const lines = next.find((e) => e.t === 'lines');
  assert.ok(back.points >= lines.points + 12 * HOLE_POINTS);
  assert.equal(run.level.pull, 0, 'only the one clear gets them');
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

test('a Devil’s Deal levels up your 3 most played patterns and costs a swap every level after', () => {
  const run = chaos('devil');
  run.stats.plays = { single: 9, cross: 4, quad: 4, double: 1 };
  const swaps = run.level.swaps;
  assert.ok(BOOSTER.devil.text.includes(`${DEAL_PATTERNS} most played`));
  const deal = E.useBooster(run, 0).find((e) => e.t === 'devil');
  assert.deepEqual(deal.ups, ['single', 'cross', 'quad'], 'a tie goes to the pattern earlier in the list');
  assert.deepEqual(PATTERNS.map((p) => run.patterns[p.id]), PATTERNS.map((p) => (deal.ups.includes(p.id) ? 2 : 1)));
  assert.equal(run.level.swaps, swaps - 1);
  run.level.hit = true;
  E.cashIn(run);
  E.collect(run);
  E.leaveShop(run);
  E.light(run);
  assert.equal(run.level.swaps, swaps - 1, 'still one fewer in the next level');

  // Before anything is played, the first three patterns go up.
  const fresh = chaos('devil');
  fresh.stats.plays = {};
  assert.deepEqual(E.useBooster(fresh, 0).find((e) => e.t === 'devil').ups, PATTERNS.slice(0, DEAL_PATTERNS).map((p) => p.id));
});

test('a Devil’s Deal needs a swap to give', () => {
  const run = chaos('devil', { tiles: [] });
  assert.equal(E.canUse(run, 0), true);
  run.curse = BASE_SWAPS; // every swap already traded away
  assert.equal(E.canDeal(run), false);
  assert.equal(E.canUse(run, 0), false);
  assert.equal(E.useBooster(run, 0), null);
  run.powers.swapper = 1; // a Swapper Blockprint brings two back
  assert.equal(E.canUse(run, 0), true);
});

test('crowns that grow for good stop at +10 Boost or +50 Points', () => {
  const grows = TILES.filter((t) => t.grows);
  assert.equal(grows.length, 16);
  for (const t of grows) {
    assert.ok([GROW_BOOST, GROW_POINTS].includes(t.cap), t.id);
    assert.ok(t.text(null).includes(`Up to [${t.cap === GROW_BOOST ? 'b' : 'p'}:+${t.cap} `), t.id);
  }
  // While it scores: Star Shades near the top stops at +10, with a Double Yolk too, and +10 is what counts.
  const plain = scoreOf(twoRows([]).ev).boost;
  for (const tiles of [[{ id: 'shades', n: 9 }], [{ id: 'shades', n: 7 }, 'yolk']]) {
    const run = twoRows(tiles);
    assert.equal(run.tiles.find((t) => t.id === 'shades').n, GROW_BOOST);
    assert.equal(scoreOf(run.ev).boost, plain + GROW_BOOST);
  }
  // Between clears: a Garage Sale at +8 sells a crown and stops at +10.
  const sale = inShop();
  sale.tiles = [{ uid: 1, id: 'garagesale', n: 8 }, { uid: 2, id: 'duck', paid: 4 }];
  E.sellTile(sale, 2);
  assert.equal(sale.tiles[0].n, GROW_BOOST);
  // A Stopwatch grows at the end of a level, through the same cap.
  const watch = setup({ tiles: [{ id: 'stopwatch', n: 9 }] });
  watch.level.hit = true;
  E.cashIn(watch);
  assert.ok(watch.tiles[0].n <= GROW_BOOST);
  // A run saved before the caps comes down to them, a Puppet Theatre's copies too.
  const old = setup({ tiles: [{ id: 'cart', n: 25 }, { id: 'balloon', n: 120 }, { id: 'metronome', n: 4 }, 'puppet'] });
  const puppet = old.tiles[3];
  puppet.as = { cassette: { uid: puppet.uid, id: 'cassette', n: 30 } };
  assert.equal(E.fitCrowns(old), true);
  assert.deepEqual(old.tiles.slice(0, 3).map((t) => t.n), [GROW_BOOST, GROW_POINTS, 4]);
  assert.equal(puppet.as.cassette.n, GROW_BOOST);
  assert.equal(E.fitCrowns(old), false, 'nothing left to fix');
});

test('a Tally Counter gives +1 Boost for each clear made this level', () => {
  const at = (n) => scoreOf(twoRows(['tally'], (run) => { run.level.clears = n; }).ev).boost;
  assert.ok(near(at(6) - at(5), 1));
  assert.ok(TILE.tally.text().startsWith('[b:+1 Boost]'));
});

test('buying a Blockprint with a Thermos counts what you bought, not what the Thermos doubles', () => {
  const run = inShop();
  run.tiles = [{ uid: 1, id: 'thermos' }];
  run.powers = { extratray: 1 };
  run.offer = { id: 'extratray' };
  assert.equal(E.buyPower(run), 'ok');
  assert.equal(run.powers.extratray, 2);
  assert.equal(E.power(run, 'extratray'), 4);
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

test('Dynamite blows up a row and a column as a Cross with ×3 Boost, then the combo resets', () => {
  const run = chaos('dynamite');
  run.level.combo = 4;
  assert.equal(E.reachOf(run, 0, E.at(1, 2)).length, 15);
  const ev = E.useBooster(run, 0, E.at(1, 2));
  const lines = ev.find((e) => e.t === 'lines');
  assert.deepEqual([lines.rows, lines.cols, lines.pattern], [[1], [2], 'cross']);
  assert.ok(lines.combo > 4, 'it scores with the combo there was');
  const blast = ev.find((e) => e.t === 'bonus' && e.name === 'Dynamite');
  const before = ev.slice(0, ev.indexOf(blast)).reverse().find((e) => e.boost !== undefined).boost;
  assert.equal(blast.text, `×${BLAST_TIMES}`);
  assert.ok(Math.abs(blast.boost - BLAST_TIMES * before) < 1e-9);
  assert.equal(scoreOf(ev).removed.length, 5 + 1, 'the five in its row and the one above in its column');
  assert.ok(run.level.board.every((cell, i) => !cell || (E.rowOf(i) !== 1 && E.colOf(i) !== 2)));
  assert.equal(run.level.combo, 0, 'the combo is gone after');
  const empty = chaos('dynamite');
  assert.equal(E.canUse(empty, 0, E.at(5, 7)), false, 'nothing there to blow up');
});

// ---------------------------------------------------------------- the shop

test('the shop shows two cards, one blockprint and two different packs', () => {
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
  const [first, second] = TILES.slice(0, 2).map((t) => ({ kind: 'tile', id: t.id, price: tileCost(t.id) }));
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

test('a blockprint waits for a whole stage, and can be bought once', () => {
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

test('every blockprint does what it says', () => {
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
  assert.equal(new Set(POWERS.map((p) => p.id)).size, 11, 'a blockprint is not tested here');
});

test('a Booster Pack fills a slot, and opens when both are full too, to sell one or skip', () => {
  for (let i = 0; i < 20; i++) assert.ok(inShop({ seed: `first${i}` }).shop.packs.some((p) => p.id === 'boosters'), 'the first shop has one');
  const run = inShop({ coins: 10 });
  run.shop.packs = [{ id: 'boosters', price: 3 }, { id: 'boosters', price: 3 }];
  run.boosters = ['hammer'];
  assert.equal(E.openPack(run, 0), 'ok');
  assert.equal(new Set(run.pack.options).size, 3);
  const { booster } = E.pickPack(run, 2);
  assert.deepEqual(run.boosters, ['hammer', booster]);
  assert.equal(E.openPack(run, 1), 'ok', 'both slots are full, and it opens anyway');
  assert.equal(run.coins, 4);
  const next = run.pack.options[0];
  assert.equal(E.pickPack(run, 0), null, 'no room until a booster is sold');
  assert.ok(run.pack, 'the pack waits');
  assert.equal(E.sellBooster(run, 5), 0);
  assert.equal(E.sellBooster(run, 0), 1);
  assert.deepEqual([run.boosters, run.coins], [[booster], 5]);
  assert.equal(E.pickPack(run, 0).done, true);
  assert.deepEqual(run.boosters, [booster, next]);
  run.shop.packs.push({ id: 'chaos', price: 4 });
  assert.equal(E.openPack(run, 2), 'ok');
  assert.ok(E.skipPack(run), 'or skip it');
  assert.deepEqual(run.boosters, [booster, next]);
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
  assert.equal(E.openPack(run, 0), 'ok', 'it opens with no free booster slot too');
  assert.equal(run.pack.left, 2);
  assert.equal(E.pickPack(run, 1), null, 'no room: a booster has to be sold first');
  assert.equal(E.sellBooster(run, 1), 1);
  const { booster, done } = E.pickPack(run, 1);
  assert.equal(done, false, 'one more pick, if another booster is sold');
  assert.ok(CHAOS.some((c) => c.id === booster));
  assert.deepEqual(run.boosters, ['hammer', booster]);
  assert.equal(E.pickPack(run, 0), null);
  assert.ok(E.skipPack(run));
  while (run.tiles.length < E.shelfSize(run) - 1) run.tiles.push({ uid: run.nextId++, id: TILES.find((t) => !run.tiles.some((x) => x.id === t.id)).id });
  assert.equal(E.openPack(run, 1), 'ok');
  assert.equal(run.pack.left, 2, 'a Crown Pack opens anyway: crowns can be sold while it is open');
  assert.equal(E.pickPack(run, 0).done, false);
  assert.equal(run.tiles.length, E.shelfSize(run));
  assert.equal(E.pickPack(run, 0), null, 'no room for the second pick');
  assert.ok(E.sellTile(run, run.tiles[0].uid) > 0);
  assert.ok(E.pickPack(run, 0).done);
  assert.equal(run.tiles.length, E.shelfSize(run));
  assert.equal(new Set(run.tiles.map((t) => t.id)).size, run.tiles.length);
});

test('chunk and cluster packs cost more, and their words say so', () => {
  const run = inShop({ seed: 'PRICES', later: true });
  for (const p of run.shop.packs) assert.equal(p.price, E.priceOf(run, PACK[p.id].cost + PACK_SIZE[p.size].extra));
  assert.equal(packName('tiles', 'chunk'), 'Chunk Crown Pack');
  assert.equal(packName('chaos'), 'Chaos Pack');
  assert.equal(packText('boosters'), 'Pick 1 of 3 boosters. It waits in a slot beside your crowns until you use it.');
  assert.equal(packText('boosters', 'cluster'), 'Pick 2 of 5 boosters. They wait in the slots beside your crowns until you use them.');
  assert.equal(packText('tiles', 'cluster'), 'Pick 2 of 5 crowns for your shelf. Now and then one is a [k:Monument].');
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

// ---------------------------------------------------------------- crowns

test('204 crowns in four rarities and fifteen builds, each build with ten or more', () => {
  assert.equal(TILES.length, 204);
  const builds = new Set(BUILDS.map((b) => b.id));
  for (const t of TILES) {
    assert.ok(t.tier >= 0 && t.tier < RARITIES.length, t.id);
    assert.ok(t.builds.length <= 2 && t.builds.every((b) => builds.has(b)) && (!t.helps || builds.has(t.helps)), t.id);
  }
  for (const b of BUILDS) assert.ok(TILES.filter((t) => t.builds.includes(b.id)).length >= 10, b.id);
  assert.deepEqual(RARITIES.map((r, n) => TILES.filter((t) => t.tier === n).length), [60, 74, 45, 25]);
});

test('a Mirror copies the crown to its right, a Puppet Theatre both sides, a Baton makes one work twice', () => {
  const boost = (tiles) => {
    const run = setup({ tiles });
    paint(run, ['0000000.', E8, E8, E8, E8, E8, E8, '1.......']);
    return scoreOf(E.place(run, 0, 0, 7)).boost;
  };
  assert.equal(boost(['megaphone']), 2 + 3);
  assert.equal(boost(['mirror', 'megaphone']), 2 + 3 + 3);
  assert.equal(boost(['megaphone', 'mirror']), 2 + 3, 'nothing to its right');
  assert.equal(boost(['baton', 'megaphone']), 2 + 3 + 3);
  assert.equal(boost(['megaphone', 'puppet', 'peashooter']), 2 + 3 + 3 + 8 + 8);
  assert.equal(boost(['mirror', 'baton', 'megaphone']), 2 + 3 + 3, 'a copy never copies a copy');
  // A Mirror's copy counts for itself; a Baton works the crown's own counter twice.
  for (const [first, n] of [['mirror', 10], ['baton', 20]]) {
    const run = setup({ tiles: [first, 'recycler'] });
    E.swap(run, 0);
    assert.equal(run.tiles[1].n, n, first);
  }
});

test('a Volcano Kit holds full lines back until it is tapped, then pops them as one clear', () => {
  const run = setup({ tiles: ['volcano'] });
  paint(run, ['0000000.', '0000000.', E8, E8, E8, E8, E8, '1.......']);
  const ev = E.place(run, 0, 0, 7);
  assert.equal(scoreOf(ev), undefined);
  assert.ok(ev.some((e) => e.t === 'waiting'));
  assert.equal(run.level.waiting, 1);
  assert.equal(run.level.misses, 1, 'filling a line that waits counts as a miss');
  E.place(run, 1, 1, 7);
  assert.equal(run.level.waiting, 2);
  assert.ok(E.canTap(run, 1000));
  const s = scoreOf(E.tapTile(run, 1000));
  assert.equal(s.pattern, 'double');
  assert.equal(run.level.waiting, 0);
  assert.equal(E.canTap(run, 1000), null);
});

test('a Safety Net pops the three fullest lines when nothing fits', () => {
  const run = setup({ tiles: ['safetynet'], tray: ['dot', 'q3', 'q3'] });
  paint(run, CHECKERS);
  const ev = E.place(run, 0, 0, 1);
  const net = ev.find((e) => e.t === 'net');
  // The row and the column through the dot, then the first of the rest.
  assert.deepEqual([net.rows, net.cols], [[0], [1, 0]]);
  assert.ok(scoreOf(ev));
  assert.equal(run.level.net, run.level.trayNo, 'once a tray');
});

test('an Emergency Kit hands over a Hammer when nothing fits', () => {
  const run = setup({ tiles: ['emergency'], tray: ['dot', 'q3', 'q3'] });
  paint(run, CHECKERS);
  const ev = E.place(run, 0, 0, 1);
  assert.ok(ev.some((e) => e.t === 'gift' && e.id === 'hammer'));
  assert.deepEqual(run.boosters, ['hammer']);
});

test('a Steamroller lets a block of five or more go over one square', () => {
  for (const tiles of [[], ['steamroller']]) {
    const run = setup({ tiles, tray: ['h5', 'h2', 'dot'] });
    paint(run, ['..0.....', E8, E8, E8, E8, E8, E8, '1.......']);
    assert.equal(E.fits(run, SHAPES.h5, 0, 0), tiles.length > 0);
    assert.equal(E.fits(run, SHAPES.h2, 0, 1), false, 'not small blocks');
    if (tiles.length) assert.deepEqual(E.place(run, 0, 0, 0)[0].crushed, [2]);
  }
  const run = setup({ tiles: ['steamroller'], tray: ['h5', 'h2', 'dot'] });
  paint(run, ['..00....', E8, E8, E8, E8, E8, E8, '1.......']);
  assert.equal(E.fits(run, SHAPES.h5, 0, 0), false, 'only one square');
});

test('a Time Machine rewinds to the start of the tray, once a level', () => {
  const run = E.newRun({ seed: 'TIME' });
  run.tiles = [{ uid: 1, id: 'timemachine' }];
  E.light(run);
  const tray = [...run.level.tray];
  E.place(run, ...firstFit(run));
  assert.ok(run.level.board.some(Boolean));
  assert.equal(E.tapTile(run, 1)[0].t, 'rewind');
  assert.ok(!run.level.board.some(Boolean));
  assert.deepEqual(run.level.tray, tray);
  assert.equal(E.canTap(run, 1), null);
});

test('a Cubby Hole puts a block away and brings it back in a later tray', () => {
  const run = setup({ tiles: ['cubby'] });
  const id = run.level.tray[0];
  assert.ok(E.tapTile(run, 1000, 0));
  assert.deepEqual([run.level.tray[0], run.level.need, run.tiles[0].held], [null, 2, id]);
  E.place(run, 1, 0, 0);
  E.place(run, 2, 2, 2);
  assert.equal(run.level.trayNo, 2, 'the tray ended after two blocks');
  const need = run.level.need;
  assert.ok(E.tapTile(run, 1000));
  assert.ok(run.level.tray.includes(id));
  assert.equal(run.level.need, need + 1);
  assert.equal(run.tiles[0].held, null);
});

test('a Paint Brush paints a block for good once a tray, and an Easel colors the whole tray', () => {
  const run = setup({ tiles: ['brush'], colors: [0, 1, 2] });
  const id = run.level.tray[0];
  assert.ok(E.tapTile(run, 1000, { slot: 0, color: 3 }));
  assert.equal(E.pieceOf(run, id).color, 3);
  assert.equal(E.canTap(run, 1000), null, 'once a tray');
  const easel = setup({ tiles: ['easel'], colors: [0, 1, 2] });
  assert.ok(E.tapTile(easel, 1000, 4));
  assert.deepEqual(easel.level.tray.map((k) => E.pieceOf(easel, k).color), [4, 4, 4]);
  const piece = easel.level.tray[0];
  E.place(easel, 0, 0, 0);
  assert.equal(easel.level.board[0].c, 4, 'it lands in the color of the Easel');
  assert.equal(E.pieceOf(easel, piece).color, 0, 'and keeps its own color in the bag');
  assert.equal(E.canTap(easel, 1000), null, 'once a level');
});

test('a Matryoshka refills the slot of a block of 3 squares or fewer, once per slot each tray, and a Gumdrop adds 2 dots to every tray', () => {
  const run = setup({ tiles: ['matryoshka'], tray: ['h3', 'h4', 'dot'] });
  E.place(run, 0, 0, 0);
  assert.notEqual(run.level.tray[0], null, 'a 3-square block leaves a new one');
  assert.equal(run.level.need, 3);
  const dot = { id: run.nextId++, shape: 'dot', color: 0, effect: null };
  run.bag.push(dot);
  run.level.tray[0] = dot.id;
  E.place(run, 0, 2, 0);
  assert.equal(run.level.tray[0], null, 'that slot already refilled this tray');
  E.place(run, 1, 4, 0);
  assert.equal(run.level.tray[1], null, 'a 4-square block leaves nothing');
  assert.equal(run.level.need, 1);
  E.place(run, 2, 6, 0);
  assert.deepEqual([run.level.nested, run.level.need], [[0, 2], 1], 'the last dot refills its slot too');
  const fit = firstFit(run);
  assert.equal(fit[0], 2);
  E.place(run, ...fit);
  assert.equal(run.level.trayNo, 2, 'its new block ends the tray');
  assert.deepEqual(run.level.nested, [], 'and a new tray refills again');
  const gum = E.newRun({ seed: 'GUM' });
  gum.tiles = [{ uid: 1, id: 'gumdrop' }];
  E.light(gum);
  assert.deepEqual([gum.level.tray.length, gum.level.need], [5, 5]);
  assert.ok(E.pieceOf(gum, gum.level.tray[3]).temp && E.pieceOf(gum, gum.level.tray[4]).temp);
  assert.equal(SHAPES[E.pieceOf(gum, gum.level.tray[4]).shape].size, 1);
});

test('a Boomerang brings back a corner block that made a clear, as a bonus block', () => {
  const run = setup({ tiles: ['boomerang'], tray: ['c1', 'dot', 'dot'] });
  paint(run, ['000000..', '000000..', E8, E8, E8, E8, E8, '1.......']);
  const id = run.level.tray[0];
  assert.ok(scoreOf(E.place(run, 0, 0, 6)));
  E.place(run, 1, 4, 0);
  E.place(run, 2, 4, 2);
  assert.equal(run.level.tray.at(-1), id);
  assert.deepEqual([run.level.tray.length, run.level.need], [4, 4], 'on top of the usual three');
  assert.equal(run.level.tray.filter((x) => x === id).length, 1);
});

test('Tweezers work once per tray', () => {
  const run = setup({ tiles: ['tweezers'], tray: ['h4', 'h4', 'h4'] });
  assert.ok(E.canTap(run, 1000));
  assert.ok(E.tapTile(run, 1000, 0));
  assert.equal(E.pieceOf(run, run.level.tray[0]).shape, 'dot');
  assert.equal(E.canTap(run, 1000), null, 'once this tray');
  E.place(run, 0, 0, 0);
  E.place(run, 1, 1, 0);
  E.place(run, 2, 2, 0);
  assert.equal(run.level.trayNo, 2);
  assert.ok(E.canTap(run, 1000), 'and again the next tray');
});

test('Tiny crowns pay off for blocks of 3 squares or fewer', () => {
  // A single line, made by a block of `shape` after `before` small blocks this level.
  const clear = (tiles, shape, before = 0) => {
    const run = setup({ tiles, tray: [shape] });
    run.level.small = before;
    const n = SHAPES[shape].size;
    paint(run, ['1'.repeat(8 - n) + '.'.repeat(n), E8, E8, E8, E8, E8, E8, '1.......']);
    return scoreOf(E.place(run, 0, 0, 8 - n));
  };
  const plain = clear([], 'h3');
  assert.equal(clear(['marbles'], 'h3').boost, plain.boost + 12);
  assert.equal(clear(['marbles'], 'h4').boost, plain.boost);
  assert.equal(clear(['mousetrap'], 'h3').boost, plain.boost * 3);
  assert.equal(clear(['mousetrap'], 'h4').boost, plain.boost);
  assert.ok(Math.abs(clear(['abacus'], 'h3', 4).boost - plain.boost * 1.75) < 1e-9, '5 small blocks: \u00d71.75');
  assert.equal(clear(['abacus'], 'h4').boost, plain.boost, 'none yet');
  assert.equal(clear(['jellybeans'], 'h3', 2).points, plain.points + 8 * 3);
  // Ant Farm: +3 Points for each small block in the bag; one that only lasts a tray doesn't count.
  const run = setup({ tiles: ['antfarm'], tray: ['h4'] });
  run.bag.push({ id: run.nextId++, shape: 'dot', color: 0, effect: null, temp: true });
  const small = run.bag.filter((p) => !p.temp && SHAPES[p.shape].size <= 3).length;
  assert.ok(small >= 5);
  paint(run, ['1111....', E8, E8, E8, E8, E8, E8, '1.......']);
  assert.equal(scoreOf(E.place(run, 0, 0, 4)).points, clear([], 'h4').points + 3 * small);
});

test('a Feather Duster gives \u00d72 Boost to a clear that leaves 10 squares or fewer, and \u00d73 and 3 coins to an All Clear', () => {
  const clear = (tiles, row6, row7) => {
    const run = setup({ tiles });
    paint(run, ['0000000.', E8, E8, E8, E8, E8, row6, row7]);
    const coins = run.coins;
    const s = scoreOf(E.place(run, 0, 0, 7));
    return [s.boost, run.coins - coins];
  };
  assert.deepEqual(clear([], '111.....', '1111111.'), [2, 0]);
  assert.deepEqual(clear(['duster'], '111.....', '1111111.'), [4, 0], '10 squares left');
  assert.deepEqual(clear(['duster'], '1111....', '1111111.'), [2, 0], '11 squares left');
  assert.deepEqual(clear([], E8, E8), [4, 0], 'an All Clear');
  assert.deepEqual(clear(['duster'], E8, E8), [6, 3], 'an All Clear with a Feather Duster');
});

test('a Swiss Army Knife gives +1 Boost for each build among the other crowns', () => {
  const boost = (tiles) => {
    const run = setup({ tiles });
    paint(run, ['0000000.', E8, E8, E8, E8, E8, E8, '1.......']);
    return scoreOf(E.place(run, 0, 0, 7)).boost;
  };
  assert.equal(boost(['swiss']), 2, 'no other crowns');
  assert.equal(boost(['swiss', 'gumdrop', 'periscope', 'bulldozer']), 2 + 3, 'Tiny, Juggle and Heavy');
  assert.equal(boost(['swiss', 'gumdrop', 'lunchbox']), 2 + 1, 'one build twice');
  assert.equal(boost(['swiss', 'gumdrop', { id: 'bulldozer', lent: true }]), 2 + 1, 'a crown lent to a boss doesn\u2019t count');
});

test('a Grape Pop gives a booster for every 6 purple squares', () => {
  const run = setup({ tiles: ['grapepop'], colors: [PURPLE, PURPLE, PURPLE] });
  const P5 = String(PURPLE).repeat(4);
  paint(run, [`${P5}000.`, E8, E8, E8, E8, E8, E8, '1.......']);
  E.place(run, 0, 0, 7);
  assert.deepEqual([run.tiles[0].n, run.boosters.length], [5, 0], '5 purple squares');
  paint(run, [E8, `${P5}000.`, E8, E8, E8, E8, E8, '1.......']);
  E.place(run, 1, 1, 7);
  assert.deepEqual([run.tiles[0].n, run.boosters.length], [0, 1], 'the 6th gives a booster');
});

test('a Chameleon saves 10 Points for the next clear for each square it changes', () => {
  const plainRun = setup();
  paint(plainRun, ['0000000.', E8, E8, E8, E8, E8, E8, '1.......']);
  const plain = scoreOf(E.place(plainRun, 0, 0, 7)).points;
  const run = setup({ tiles: [{ id: 'chameleon', n: 30 }] });
  paint(run, ['0000000.', '11......', E8, E8, E8, E8, E8, '1.......']);
  const s = scoreOf(E.place(run, 0, 0, 7));
  assert.equal(s.points, plain + 30, 'the saved Points go to this clear');
  assert.deepEqual([run.level.board[8].c, run.level.board[9].c], [0, 0], 'the squares touching the line change color');
  assert.equal(run.tiles[0].n, 2 * 10, 'and those 2 save 20 for the next clear');
});

test('a Color Bomb pops every square of the color of a one-color line', () => {
  const run = setup({ tiles: ['colorbomb'] });
  paint(run, ['0000000.', E8, '00......', E8, '1.0.....', E8, E8, '1.......']);
  const s = scoreOf(E.place(run, 0, 0, 7));
  assert.equal(s.removed.length, 8 + 3);
  assert.equal(run.level.board[16], null);
  assert.ok(run.level.board[32]);
});

test('an Earthquake counts one more line when a big block clears two or more', () => {
  const run = setup({ tiles: ['earthquake'], tray: ['v5', 'dot', 'dot'] });
  paint(run, ['0000000.', '0000000.', E8, E8, E8, E8, E8, '1.......']);
  assert.equal(scoreOf(E.place(run, 0, 0, 7)).pattern, 'triple');
});

test('a Treasure Chest makes every effect work twice, and a Jelly Mold makes jelly bounce twice', () => {
  const gem = (tiles) => {
    const run = setup({ tiles, effect: 'gem' });
    paint(run, ['0000000.', E8, E8, E8, E8, E8, E8, '1.......']);
    return scoreOf(E.place(run, 0, 0, 7)).points;
  };
  assert.equal(gem([]), 20 + 8 * 5 + 15);
  assert.equal(gem(['chest']), 20 + 8 * 5 + 30);
  const run = setup({ tiles: ['jellymold'] });
  let jelly = { c: 0, g: 'jelly', t: 1 };
  for (let k = 0; k < 3; k++) {
    paint(run, ['.000000.', E8, E8, E8, E8, E8, E8, '1.......']);
    run.level.board[0] = jelly;
    E.place(run, k, 0, 7);
    jelly = run.level.board[0];
    assert.equal(jelly?.g, ['jelly', null, undefined][k], `clear ${k + 1}`);
  }
});

test('a Slinky loses one step of the combo instead of all of it, and a Parachute half', () => {
  for (const [tiles, combo] of [[[], 0], [['slinky'], 5], [['parachute'], 3]]) {
    const run = setup({ tiles });
    run.level.combo = 6;
    run.level.grace = 1;
    E.place(run, 0, 3, 3);
    assert.equal(run.level.combo, combo, tiles.join());
  }
});

test('a Drumroll lifts Singles, an Encyclopedia uses your best pattern, and The Judge undoes both', () => {
  const singles = (tiles, quirks = [], patterns = {}) => {
    const run = setup({ tiles, quirks });
    Object.assign(run.patterns, patterns);
    const levels = [];
    for (let k = 0; k < 2; k++) {
      paint(run, [k ? E8 : '0000000.', k ? '0000000.' : E8, E8, E8, E8, E8, E8, '1.......']);
      levels.push(E.place(run, k, k, 7).find((e) => e.t === 'lines').level);
    }
    return levels;
  };
  assert.deepEqual(singles([]), [1, 1]);
  assert.deepEqual(singles(['drumroll']), [1, 2]);
  assert.deepEqual(singles(['encyclopedia'], [], { quad: 4 }), [4, 4]);
  assert.deepEqual(singles(['drumroll', 'encyclopedia'], ['judge'], { quad: 4 }), [1, 1]);
});

test('Star Stickers star the corners, a Snow Globe the edge, and a Telescope makes stars ×1.5', () => {
  const stickers = setup({ tiles: ['starstickers'] });
  assert.ok(E.starsOf(stickers).has(0) && E.starsOf(stickers).has(63) && !E.starsOf(stickers).has(1));
  const globe = setup({ tiles: ['snowglobe'] });
  assert.ok(E.starsOf(globe).has(1) && !E.starsOf(globe).has(9));
  const scope = setup({ tiles: ['starstickers', 'telescope'] });
  paint(scope, ['0000000.', E8, E8, E8, E8, E8, E8, '1.......']);
  assert.equal(scoreOf(E.place(scope, 0, 0, 7)).boost, 2 * 1.5 * 1.5);
});

test('a Magnifying Glass makes squares on a star score three times', () => {
  const run = setup({ tiles: ['magnifier', 'starstickers'] });
  paint(run, ['0000000.', E8, E8, E8, E8, E8, E8, '1.......']);
  assert.equal(scoreOf(E.place(run, 0, 0, 7)).points, 20 + 8 * 5 + 2 * 2 * 5);
});

test('a Forklift swaps big blocks for free, and a Coin Slot sells swaps for a coin', () => {
  const run = setup({ tiles: ['forklift'], tray: ['h5', 'dot', 'dot'] });
  const swaps = run.level.swaps;
  assert.ok(E.swap(run, 0));
  assert.equal(run.level.swaps, swaps);
  assert.ok(E.swap(run, 1));
  assert.equal(run.level.swaps, swaps - 1);
  const slot = setup({ tiles: ['coinslot'] });
  slot.level.swaps = 0;
  slot.coins = 1;
  assert.equal(E.swapWay(slot, 0), 'coin');
  assert.ok(E.swap(slot, 0));
  assert.equal(slot.coins, 0);
  assert.equal(E.swapWay(slot, 0), null);
});

test('a Copy Machine keeps the first booster of a level for one more use, a Genie Lamp every booster', () => {
  const run = setup({ tiles: ['copier'] });
  run.boosters = ['spare', 'spare'];
  E.useBooster(run, 0);
  assert.equal(run.boosters.length, 2);
  E.useBooster(run, 0);
  assert.equal(run.boosters.length, 1);
  const genie = setup({ tiles: ['genie'] });
  genie.boosters = ['spare'];
  E.useBooster(genie, 0);
  assert.deepEqual([genie.boosters, genie.worn, E.isWorn(genie, 0)], [['spare'], ['spare'], true]);
  E.useBooster(genie, 0);
  assert.deepEqual([genie.boosters, genie.worn], [[], []]);
});

test('the Taxman takes a coin for every clear, and The Lock keeps boosters shut', () => {
  const run = setup({ quirks: ['taxman'] });
  run.coins = 2;
  paint(run, ['0000000.', E8, E8, E8, E8, E8, E8, '1.......']);
  E.place(run, 0, 0, 7);
  assert.equal(run.coins, 1);
  const locked = setup({ quirks: ['lock'] });
  locked.boosters = ['hammer', 'spare'];
  assert.equal(E.canUse(locked, 1), false);
  assert.equal(E.useBooster(locked, 1), null);
});

test('a Lemonade Stand pays three coins for each unused tray', () => {
  const run = setup({ tiles: ['lemonade'] });
  run.level.hit = true;
  E.cashIn(run);
  assert.equal(run.payout.lines.find((l) => /unused/.test(l.label)).n, 7 * 3);
});

test('a Surprise Egg hatches into a Tower crown after three levels', () => {
  const run = E.newRun({ seed: 'EGG' });
  run.tiles = [{ uid: 1, id: 'egg', n: 3 }];
  for (let k = 0; k < 3; k++) {
    passLevel(run);
    if (run.pack) E.skipPack(run);
    if (k < 2) {
      assert.equal(run.tiles[0].n, 2 - k);
      E.leaveShop(run);
    }
  }
  assert.equal(TILE[run.tiles[0].id].tier, 2);
});

// ---------------------------------------------------------------- the shop and crowns

test('the first shop gives a free Brick from one of three builds', () => {
  const run = E.newRun({ seed: 'GIFT' });
  passLevel(run);
  const { pack } = run;
  assert.equal(pack.gift, 'brick');
  assert.equal(pack.options.length, 3);
  assert.ok(pack.options.every((id) => TILE[id].tier === 0 && TILE[id].builds.length === 1));
  assert.equal(new Set(pack.options.map((id) => TILE[id].builds[0])).size, 3);
  const [coins, id] = [run.coins, pack.options[1]];
  const got = E.pickPack(run, 1);
  assert.equal(got.tile.id, id);
  assert.ok(got.done);
  assert.equal(run.coins, coins);
});

test('beating the Block King gives a Monument to pick, which waits for room on the shelf', () => {
  const run = E.newRun({ seed: 'KING' });
  passLevel(run);
  E.skipPack(run);
  run.stage = LAST_STAGE;
  run.round = 1;
  E.leaveShop(run);
  run.tiles = TILES.filter((t) => t.tier === 0).slice(0, E.shelfSize(run)).map((t, i) => ({ uid: 500 + i, id: t.id, paid: 4 }));
  passLevel(run);
  assert.equal(run.phase, 'victory');
  E.goEndless(run);
  assert.equal(run.pack.gift, 'monument');
  assert.ok(run.pack.options.length === 3 && run.pack.options.every((id) => TILE[id].tier === 3));
  assert.equal(E.pickPack(run, 0), null, 'the shelf is full');
  assert.equal(E.leaveShop(run), false);
  assert.ok(E.sellTile(run, 500) > 0, 'selling makes room while the gift is open');
  assert.ok(E.pickPack(run, 0).done);
  assert.equal(run.tiles.length, E.shelfSize(run));
});

test('now and then the shop shows a crown from a build you already have', () => {
  const run = inShop({ coins: 1e6, later: true });
  run.tiles = ['trampoline', 'bubblewrap', 'peashooter'].map((id, i) => ({ uid: 900 + i, id }));
  const streaky = (id) => [...TILE[id].builds, TILE[id].helps].includes('streak');
  let [near, all] = [0, 0];
  for (let k = 0; k < 400; k++) {
    E.reroll(run);
    for (const o of run.shop.offers) if (E.cardKind(o) === 'tile') { all++; if (streaky(o.id)) near++; }
  }
  const base = TILES.filter((t) => streaky(t.id) && !run.tiles.some((x) => x.id === t.id)).length / TILES.length;
  assert.ok(near / all > base + 0.15, `${near} of ${all}, against ${base.toFixed(2)} by chance`);
});

test('a card can be kept for the next shop, for a coin, one at a time', () => {
  const run = inShop({ coins: 20 });
  run.shop.offers = [{ kind: 'tile', id: 'rocket', price: 8 }, { kind: 'pattern', id: 'cross', price: 4 }];
  assert.equal(E.holdCard(run, 0), 'ok');
  assert.equal(run.coins, 19);
  assert.equal(E.holdCard(run, 1), 'held');
  assert.equal(E.buyCard(run, 0), 'no', 'a kept card leaves this shop');
  E.leaveShop(run);
  passLevel(run);
  assert.deepEqual(run.shop.offers[0], { kind: 'tile', id: 'rocket', price: 8, sold: false, held: true });
  assert.equal(run.hold, null);
  run.coins = 8;
  assert.equal(E.buyCard(run, 0), 'ok');
  assert.ok(E.hasTile(run, 'rocket'));
});

test('a crown on a card never also comes in a pack, and a card for a crown you have does not sell', () => {
  const run = inShop({ coins: 99, later: true });
  run.shop.offers = TILES.slice(0, 160).map((t) => ({ kind: 'tile', id: t.id, price: 1 }));
  run.shop.packs = [{ id: 'tiles', size: 'chunk', price: 1 }];
  assert.equal(E.openPack(run, 0), 'ok');
  assert.ok(run.pack.options.every((id) => !run.shop.offers.some((o) => o.id === id)));
  run.pack = null;
  run.tiles.push({ uid: 77, id: TILES[0].id });
  assert.equal(E.buyCard(run, 0), 'owned');
});

test('a Swap Meet trades a crown for another of the same rarity, once a shop', () => {
  const run = inShop();
  run.tiles = [{ uid: 1, id: 'swapmeet', paid: 4 }, { uid: 2, id: 'rocket', paid: 8 }];
  assert.equal(E.canTrade(run, 1), false, 'not itself');
  const tile = E.tradeTile(run, 2);
  assert.equal(TILE[tile.id].tier, TILE.rocket.tier);
  assert.notEqual(tile.id, 'rocket');
  assert.equal(run.tiles[1], tile);
  assert.equal(E.canTrade(run, tile.uid), false, 'once a shop');
});

test('a Wishbone turns into one of three crowns from your builds', () => {
  const run = inShop({ coins: 20 });
  run.tiles = [{ uid: 1, id: 'cherrypop' }, { uid: 2, id: 'roller' }];
  run.shop.offers = [{ kind: 'tile', id: 'wishbone', price: 6 }];
  assert.equal(E.buyCard(run, 0), 'ok');
  assert.equal(run.pack.options.length, 3);
  assert.ok(run.pack.options.every((id) => [...TILE[id].builds, TILE[id].helps].includes('paint')));
  assert.equal(E.skipPack(run), false);
  const id = run.pack.options[0];
  E.pickPack(run, 0);
  assert.deepEqual(run.tiles.map((t) => t.id), ['cherrypop', 'roller', id]);
  assert.equal(run.tiles[2].paid, 6);
});

test('a booster slot never holds two boosters: crowns that gave one take it with them, and never mid-level', () => {
  // Selling the Pencil Case with every slot full sells the last booster for 1 coin.
  const run = inShop({ coins: 0 });
  run.tiles = [{ uid: 1, id: 'pencilcase', paid: 4 }];
  run.boosters = ['hammer', 'spare', 'filler'];
  assert.equal(E.pocketSize(run), 3);
  const price = E.sellTile(run, 1);
  assert.deepEqual(run.boosters, ['hammer', 'spare']);
  assert.equal(run.coins, price + 1);
  // A Mirror copying it gives a slot too, so it can't be moved away while that slot is in use.
  const mirror = inShop();
  mirror.tiles = [{ uid: 1, id: 'mirror', paid: 8 }, { uid: 2, id: 'pencilcase', paid: 4 }, { uid: 3, id: 'duck', paid: 4 }];
  mirror.boosters = ['hammer', 'spare', 'filler', 'wand'];
  assert.equal(E.pocketSize(mirror), 4);
  assert.equal(E.moveTile(mirror, 2, 1), 'slots');
  assert.deepEqual(mirror.tiles.map((t) => t.uid), [1, 2, 3], 'the shelf is as it was');
  assert.equal(E.moveTile(mirror, 1, -1), 'end');
  mirror.boosters.pop();
  assert.equal(E.moveTile(mirror, 2, 1), 'ok');
  // The Snatcher borrows the crown for the level, but its slot stays.
  const boss = setup({ tiles: ['pencilcase'], quirks: ['snatcher'] });
  boss.boosters = ['hammer', 'spare', 'filler'];
  assert.ok(boss.tiles[0].lent, 'borrowed');
  assert.equal(E.pocketSize(boss), 3);
  assert.equal(boss.boosters.length, 3);
});

test('a crown lost mid-level takes its booster slot with it: the spare booster sells for 1 coin, and the event says so', () => {
  // A Copy Machine keeps the Sacrifice, so once the Pencil Case is gone 3 boosters are left for 2 slots.
  const run = chaos('sacrifice', { tiles: ['copier', 'pencilcase'] });
  run.boosters = ['sacrifice', 'hammer', 'spare'];
  run.coins = 5;
  run.rng.luck = 1; // the Sacrifice takes the Pencil Case
  const ev = E.useBooster(run, 0).find((e) => e.t === 'sacrifice');
  assert.equal(ev.gone, 'pencilcase');
  assert.deepEqual(run.boosters, ['sacrifice', 'hammer']);
  assert.equal(run.coins, 6);
  assert.deepEqual([ev.sold, ev.coins], [1, 6], 'the screen is told about the sale');
  // A Puppet Theatre copying a Big Balloon pops with it on an all clear, and the slot it copied from the Pencil Case goes too.
  const pop = setup({ tiles: ['pencilcase', 'puppet', 'balloon'], tray: ['dot'] });
  pop.boosters = ['hammer', 'spare', 'filler', 'wand'];
  pop.coins = 5;
  paint(pop, ['0000000.', E8, E8, E8, E8, E8, E8, E8]);
  const gone = E.place(pop, 0, 0, 7).filter((e) => e.t === 'gone');
  assert.deepEqual(gone.map((e) => [e.id, e.sold, e.coins]), [['puppet', 1, 6], ['balloon', 0, 6]]);
  assert.deepEqual(pop.boosters, ['hammer', 'spare', 'filler']);
});

test('crowns sell for half what you paid, all of it with a Pawn Shop, more with a Collector’s Album', () => {
  const run = inShop();
  run.tiles = [{ uid: 1, id: 'rocket', paid: 9 }, { uid: 2, id: 'duck', paid: 4, up: 2 }];
  assert.deepEqual(run.tiles.map((t) => E.sellPrice(t, run)), [4, 4]);
  run.tiles.push({ uid: 3, id: 'pawnshop', paid: 6 });
  assert.equal(E.sellPrice(run.tiles[0], run), 9);
  const album = setup({ tiles: ['collector', 'duck'] });
  album.level.hit = true;
  E.cashIn(album);
  assert.deepEqual(album.tiles.map((t) => t.up), [1, 1]);
  const sale = inShop();
  sale.tiles = [{ uid: 1, id: 'garagesale', n: 0 }, { uid: 2, id: 'duck', paid: 4 }];
  E.sellTile(sale, 2);
  assert.equal(sale.tiles[0].n, 3);
});

test('a Raffle Ticket makes the first reroll free, and a Paper Shredder the first smash', () => {
  const run = inShop({ coins: 10 });
  run.tiles = [{ uid: 1, id: 'raffle' }, { uid: 2, id: 'shredder' }];
  assert.equal(E.rerollPrice(run), 0);
  E.reroll(run);
  assert.equal(run.coins, 10);
  assert.ok(E.rerollPrice(run) > 0);
  assert.equal(E.smashPrice(run), 0);
  assert.equal(E.smash(run, run.bag[0].id), 'ok');
  assert.equal(run.coins, 10);
  assert.ok(E.smashPrice(run) > 0);
});


// ---------------------------------------------------------------- whole runs

function checkRun(run) {
  assert.ok(Number.isFinite(run.coins) && run.coins >= 0, `coins ${run.coins}`);
  assert.ok(run.tiles.length <= E.shelfSize(run), 'too many tiles');
  assert.ok(run.boosters.length <= E.pocketSize(run), 'too many boosters');
  assert.equal(new Set(run.tiles.map((t) => t.id)).size, run.tiles.length, 'same tile twice');
  // What was bought: a Thermos doubles most of them on top of that.
  for (const p of POWERS) assert.ok((run.powers[p.id] || 0) <= p.max, `too much ${p.id}`);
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
    if (rows.length + cols.length && !E.hasTile(run, 'volcano')) assert.ok(f.clears > 0);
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
  for (const map of ['classic', 'donut']) {
    const [again, straight] = [reload, () => {}].map((check) => JSON.stringify(playRun({ seed: 'SAVE', map }, { check })));
    assert.equal(again, straight);
  }
});

test('the maps are the eight kept in 2.7.1, and a run on Bullseye or Smiley goes on, on the Classic board', () => {
  assert.deepEqual(MAPS.map((m) => m.id), ['classic', 'tower', 'donut', 'heart', 'crossroads', 'zigzag', 'jumbo', 'jackpot']);
  for (const gone of ['bullseye', 'smiley', undefined]) {
    const run = E.newRun({ seed: 'GONE' });
    run.map = gone;
    saveRun('run', run);
    const back = loadRun('run');
    assert.equal(back?.map, 'classic', String(gone));
    assert.equal(E.mapOf(back), MAP.classic);
    dropRun('run');
  }
  assert.equal(loadRun('run'), null);
});

// ---------------------------------------------------------------- the last fight on a haunted map

/** A run at the last fight of Classic with the Gold Token. */
const haunted = (seed, opts = {}) => E.newRun({ seed, map: 'classic', difficulty: TOKENS.length, at: [LAST_STAGE, 2], ...opts });

/** The bot's move, or any block that fits, or giving up on the tray. */
const botMove = (run) => {
  const move = plan(run, false);
  if (move) return E.place(run, move.slot, move.r, move.c);
  const fit = firstFit(run);
  return fit ? E.place(run, ...fit) : E.scrapTray(run);
};

test('someone else takes the last fight on every map with the Gold Token, and with no other token', () => {
  for (const { id } of MAPS) assert.equal(E.newRun({ seed: 'H', map: id, difficulty: TOKENS.length }).demo, 1, id);
  for (const [map, n] of [['classic', TOKENS.length - 1], ['donut', TOKENS.length - 1], ['classic', 1]]) {
    const run = E.newRun({ seed: 'H', map, difficulty: n, at: [LAST_STAGE, 2] });
    assert.equal(run.demo, 0, `${map} ${n}`);
    assert.ok(!run.boss.demo && !run.level.quirks.includes('his'), `${map} ${n}`);
  }
  const run = haunted('H1');
  assert.deepEqual([run.boss.id, run.boss.demo, run.level.quirks, run.level.champ], ['king', 1, ['his', 'myturn', 'handprint'], null]);
  const donut = haunted('H1', { map: 'donut' });
  assert.deepEqual([donut.boss.id, donut.boss.demo, donut.level.quirks, donut.level.champ], ['mouse', 1, ['his', 'myturn', 'handprint'], null], 'the map’s own champion gets pushed aside');
  assert.deepEqual(run.boss.quirks, [], 'the champion brings no tricks to his fight');
  const usual = goalFor(LAST_STAGE, 2, TOKENS.length);
  assert.ok(run.level.goal >= usual * 9.5 && run.level.goal <= usual * 10.5, 'against the clock, his goal is ten times the usual');
  assert.deepEqual(run.level.clock, { total: 360000, left: 360000, stretch: false });
  assert.deepEqual(haunted('H1', { at: [LAST_STAGE, 1] }).level.quirks, [], 'the other levels of the stage are the usual ones');
  const deep = E.newRun({ seed: 'H', map: 'classic', difficulty: TOKENS.length, at: [LAST_STAGE * 2, 2] });
  assert.ok(!deep.boss.demo && !deep.level.quirks.includes('myturn'), 'endless stages have the King');
  assert.equal(E.light(run)[0].t, 'someone', 'he says something before the first tray');
});

test('every second tray he plays one of your blocks, snugly and never finishing a line', () => {
  let [moves, prints, fades] = [0, 0, 0];
  for (let k = 0; k < 16; k++) {
    const run = haunted(`MOVE${k}`);
    run.level.goal = 1e9; // play every tray
    let events = E.light(run);
    for (let guard = 0; run.phase === 'play' && guard < 200; guard++) {
      const f = run.level;
      events.forEach((e, n) => {
        if (e.t === 'myturn') {
          moves++;
          assert.equal(f.trayNo % 2, 0, 'only on even trays');
          assert.equal(events[n - 1].t, 'deal', 'right after the tray comes');
          assert.equal(f.tray[e.slot], null);
          assert.ok(f.tray.some((id) => id != null) && f.need >= 1, 'the player keeps a block');
          assert.ok(e.cells.every((i) => f.board[i]?.c === e.color && f.board[i].t === f.trayNo));
          const { rows, cols } = E.fullLines(run);
          assert.equal(rows.length + cols.length, 0, 'he never finishes a line');
          assert.ok(!events.slice(n + 1).some((x) => x.t === 'lines' || x.t === 'score'));
        } else if (e.t === 'print') {
          prints++;
          assert.equal(f.trayNo % 3, 0, 'only every third tray');
          assert.deepEqual(f.print, { at: e.at, size: 4, until: f.trayNo + 1 });
          assert.ok(E.rowOf(e.at) <= 4 && E.colOf(e.at) <= 4, 'the whole print is on the board');
        } else if (e.t === 'unprint') {
          fades++;
          assert.equal(f.print, null);
        }
      });
      if (f.print) assert.ok(f.trayNo <= f.print.until, 'a handprint lasts two trays');
      events = botMove(run);
    }
    assert.equal(run.phase, 'play', 'against the clock the trays never run out');
    assert.deepEqual(E.tick(run, run.level.clock.left).map((e) => e.t), ['stretch', 'timeup', 'over']);
    assert.equal(run.phase, 'over');
  }
  assert.ok(moves >= 30 && prints >= 20 && fades >= 10, `${moves} moves, ${prints} prints, ${fades} fades`);
});

test('he stops once the goal is reached', () => {
  const run = haunted('STOP');
  run.level.goal = 1;
  E.light(run);
  run.level.score = 5;
  let events = botMove(run);
  assert.ok(run.level.hit);
  E.keepGoing(run);
  run.level.goal = 1e9; // so the level goes on
  for (let guard = 0; run.phase === 'play' && guard < 100; guard++) {
    assert.ok(!events.some((e) => e.t === 'myturn' || e.t === 'print'));
    assert.equal(run.level.print, null);
    events = botMove(run);
  }
});

test('a Time Machine can’t undo his move', () => {
  const run = haunted('TIMEHIM');
  run.tiles = [{ uid: 1, id: 'timemachine' }];
  run.level.goal = 1e9;
  E.light(run);
  let events = [];
  while (!events.some((e) => e.t === 'myturn')) events = botMove(run);
  const board = JSON.stringify(run.level.board);
  E.place(run, ...firstFit(run));
  assert.equal(E.tapTile(run, 1)[0].t, 'rewind');
  assert.equal(JSON.stringify(run.level.board), board);
});

test('his fight saves and loads like any other level', () => {
  const reload = (r) => {
    const copy = JSON.parse(JSON.stringify(r));
    for (const key of Object.keys(r)) delete r[key];
    Object.assign(r, copy);
  };
  const go = (check) => {
    const run = haunted('SAVEHIM');
    run.level.goal = Math.round(run.level.goal / 40);
    E.light(run);
    check(run);
    playLevel(run, { check });
    return JSON.stringify(run);
  };
  assert.equal(go(reload), go(() => {}));
  const run = haunted('SAVED');
  E.light(run);
  E.cheat(run, 'print');
  const back = JSON.parse(JSON.stringify(run));
  assert.ok(E.isValidSave(back) && back.level.print.size === 4);
});

test('the test panel wins or loses a level, makes him play now, and has tiny goals', () => {
  let run = haunted('CHEAT');
  E.light(run);
  assert.equal(E.cheat(run, 'myturn').at(-1).t, 'myturn');
  assert.equal(E.cheat(run, 'print')[0].t, 'print');
  assert.deepEqual(E.cheat(run, 'win').map((e) => e.t), ['cheat', 'hit', 'cleared'], 'against the clock the goal ends the fight at once');
  assert.equal(run.phase, 'cleared');
  assert.equal(E.cheat(run, 'lose'), null, 'only while playing');
  run = haunted('CHEAT2');
  E.light(run);
  assert.deepEqual(E.cheat(run, 'lose').map((e) => e.t), ['over']);
  assert.equal(run.phase, 'over');
  const tiny = haunted('TINY', { test: { tiny: true } });
  assert.deepEqual([tiny.level.goal, tiny.test], [500, { tiny: true }]);
  assert.ok(!('test' in E.newRun({ seed: 'X' })), 'other runs have no test field');
});

test('his fights are counted over every map, and the test panel can fill the shelf', () => {
  const gold = TOKENS.length;
  assert.equal(E.newRun({ seed: 'F', map: 'classic', difficulty: gold, fight: 3 }).demo, 3);
  assert.equal(E.newRun({ seed: 'F', map: 'donut', difficulty: gold, fight: 3 }).demo, 3, 'on every map');
  assert.equal(E.newRun({ seed: 'F', map: 'classic', difficulty: 1, fight: 3 }).demo, 0, 'only with the Gold Token');
  assert.equal(haunted('FIGHT', { fight: 2 }).boss.demo, 2);
  for (const seed of ['C1', 'C2', 'C3']) {
    const run = E.newRun({ seed, test: { tiny: false } });
    E.giveCrowns(run);
    assert.equal(run.tiles.length, E.shelfSize(run));
    assert.equal(new Set(run.tiles.map((t) => t.id)).size, run.tiles.length, 'no crown twice');
    assert.ok(run.tiles.every((t) => TILE[t.id] && t.id !== 'wishbone'));
    const again = E.newRun({ seed, test: { tiny: false } });
    E.giveCrowns(again);
    assert.deepEqual(again.tiles.map((t) => t.id), run.tiles.map((t) => t.id), 'the same seed, the same crowns');
  }
});

test('a test run can ask for the boss of its first stage, and a champion asked for is not taken over', () => {
  for (const boss of BOSSES) {
    const at = [boss.from, 2];
    const run = E.newRun({ seed: `ASK-${boss.id}`, map: 'classic', difficulty: 1, at, test: { tiny: true, at, boss: boss.id } });
    assert.equal(run.boss.id, boss.id, boss.id);
    assert.deepEqual(run.boss.quirks, [boss.id]);
    assert.ok(run.level.quirks.includes(boss.id), 'it is in the fight');
  }
  const at = [2, 2];
  const gold = E.newRun({ seed: 'ASK-GOLD', map: 'classic', difficulty: TOKENS.length, at, test: { tiny: true, at, boss: 'taxman' } });
  assert.deepEqual([gold.boss.id, gold.boss.quirks.length], ['taxman', 2], 'with the Gold Token it still borrows a trick');
  for (const c of CHAMPS) {
    const last = [LAST_STAGE, 2];
    const run = E.newRun({ seed: `ASK-${c.id}`, map: c.map, difficulty: TOKENS.length, at: last, test: { tiny: true, at: last, boss: c.id } });
    assert.deepEqual([run.demo, run.boss.id, !!run.boss.champ, run.boss.demo], [0, c.id, true, undefined], c.id);
    assert.ok(run.level.champ, 'the champion plays its own fight');
  }
  const king = E.newRun({ seed: 'ASK-KING', map: 'classic', difficulty: 1, at: [LAST_STAGE * 2, 2], test: { tiny: true, at: [LAST_STAGE * 2, 2], boss: FINAL_BOSS.id } });
  assert.deepEqual([king.boss.id, king.boss.quirks.length, !!king.boss.champ], [FINAL_BOSS.id, 2, false], 'the Block King after the last stage');
  const later = E.newRun({ seed: 'ASK-LATER', map: 'classic', difficulty: 1, at: [2, 0], test: { tiny: true, at: [3, 0], boss: 'taxman' } });
  assert.ok(later.boss, 'only the stage it was asked for');
});

// ---------------------------------------------------------------- big moments and achievements

/** Records as a new player has them. */
const freshMeta = () => ({ tiles: [], bosses: [], best: { score: 0, clear: 0, stage: 0 }, runs: 0, wins: 0, lines: 0, won: {}, daily: {} });

test('the goal tells how many trays were left, for the Clutch', () => {
  for (const last of [false, true]) {
    const run = setup({ goal: 100 });
    if (last) run.level.trayNo = run.level.trayMax;
    paint(run, ['0000000.', E8, E8, E8, E8, E8, E8, '1.......']);
    const hit = E.place(run, 0, 0, 7).find((e) => e.t === 'hit');
    assert.equal(hit.spare, last ? 0 : run.level.trayMax - run.level.trayNo);
    if (last) continue;
    E.keepGoing(run);
    run.level.trayNo = run.level.trayMax;
    paint(run, [E8, '0000000.', E8, E8, E8, E8, E8, '1.......']);
    assert.equal(E.place(run, 1, 1, 7).find((e) => e.t === 'superpop').spare, 0);
  }
});

test('every boss has a line when it shows up and one when it is beaten', () => {
  for (const b of [...BOSSES, FINAL_BOSS]) {
    const talk = BOSS_TALK[b.id];
    assert.ok(talk && talk.length === 2 && talk.every((s) => s.length > 3 && s.length <= 30), b.id);
  }
});

test('every achievement has a name, a group and a picture that exists', () => {
  const groups = new Set(FEAT_GROUPS.map(([id]) => id));
  assert.equal(new Set(FEATS.map((f) => f.id)).size, FEATS.length);
  const file = (path) => existsSync(new URL(`../${path}`, import.meta.url));
  for (const f of FEATS) {
    assert.ok(groups.has(f.group) && f.name && f.text.endsWith('.'), f.id);
    const [kind, id] = f.pic;
    const ok = {
      icon: () => file(`img/icons/${id}.webp`),
      boss: () => file(`img/bosses/${id}.webp`),
      booster: () => file(`img/boosters/${id}.webp`),
      power: () => file(`img/powers/${id}.webp`),
      pack: () => file(`img/packs/${id}.webp`),
      block: () => Number.isInteger(id) && id >= 0 && id < 5,
      pattern: () => PATTERNS.some((p) => p.id === id),
      token: () => id >= 1 && id <= TOKENS.length,
    }[kind];
    assert.ok(ok && ok(), `${f.id}: ${kind} ${id}`);
  }
});

test('achievements come from what a move did', () => {
  const run = setup({ goal: 100 });
  const meta = freshMeta();
  run.round = 2;
  assert.deepEqual(checkFeats(meta, run, [{ t: 'lines', pattern: 'megapop', combo: 5 }]), ['firstpop', 'quad', 'megapop', 'showoff', 'fever']);
  assert.deepEqual(checkFeats(meta, run, [{ t: 'lines', pattern: 'single', combo: 10 }]), ['onfire']);
  assert.deepEqual(checkFeats(meta, run, [{ t: 'score', gain: 99, lines: 2, clean: false }]), []);
  assert.equal(meta.count.lines, 2);
  assert.deepEqual(checkFeats(meta, run, [{ t: 'score', gain: 12000, lines: 3, clean: true }]), ['clear10k', 'oneshot', 'sweep']);
  assert.equal(meta.count.lines, 5);
  assert.deepEqual(checkFeats(meta, run, [{ t: 'hit', spare: 3 }]), ['goal']);
  assert.deepEqual(checkFeats(meta, run, [{ t: 'superpop', spare: 0 }]), ['superpop', 'clutch']);
  assert.deepEqual(checkFeats(meta, run, [{ t: 'flip', heads: false }]), ['tails']);
  assert.deepEqual(checkFeats(meta, run, [{ t: 'flip', heads: true }]), ['heads']);
  // Each one once, and the newest are the ones not looked at yet.
  assert.deepEqual(checkFeats(meta, run, [{ t: 'lines', pattern: 'megapop', combo: 5 }]), []);
  assert.equal(meta.fresh.length, earned(meta));
  assert.ok(Object.values(meta.feats).every((when) => when === true));
  // A Megapop outside a boss level is not showing off.
  const plain = freshMeta();
  run.round = 0;
  assert.ok(!checkFeats(plain, run, [{ t: 'lines', pattern: 'megapop', combo: 0 }]).includes('showoff'));
});

test('three boosters in one level, and ten packs in one run', () => {
  const meta = freshMeta();
  const run = setup();
  const booster = { t: 'booster', id: 'hammer', kept: false };
  checkFeats(meta, run, [booster, booster]);
  run.round = 1; // the next level: the count starts again
  assert.deepEqual(checkFeats(meta, run, [booster, booster]), []);
  assert.deepEqual(checkFeats(meta, run, [booster]), ['powerup']);
  for (let i = 1; i <= 10; i++) assert.deepEqual(checkFeats(meta, run, [{ t: 'opened', kind: 'tiles' }]), i < 10 ? [] : ['packrat']);
  // The tallies go with the run, and a run saved before them has none.
  assert.equal(run.tally.packs, 10);
  const old = setup();
  delete old.tally;
  assert.deepEqual(checkFeats(freshMeta(), old, [{ t: 'opened', kind: 'blocks' }]), []);
});

test('achievements come from the run as it stands', () => {
  const brick = TILES.filter((t) => t.tier === 0);
  const monument = TILES.find((t) => t.tier === 3);
  const build = brick[0].builds[0];
  const sameBuild = TILES.filter((t) => t.builds.includes(build)).slice(0, 4);
  // Four crowns of one build, and a Monument.
  let run = setup({ tiles: [...sameBuild.map((t) => t.id)] });
  assert.ok(checkFeats(freshMeta(), run).includes('build'));
  run = setup({ tiles: [monument.id] });
  assert.deepEqual(checkFeats(freshMeta(), run), ['monument']);
  // Coins and Blockprints.
  run = setup({ powers: { allup: 2, turbo: 3 } });
  run.coins = 50;
  assert.deepEqual(checkFeats(freshMeta(), run), ['loaded', 'plans']);
  // Beating the Block King with Bricks only, and in a daily run.
  run = setup({ tiles: brick.slice(0, 3).map((t) => t.id) });
  run.phase = 'victory';
  run.daily = '2026-12-19';
  assert.deepEqual(checkFeats(freshMeta(), run), ['bricks', 'dailywin', 'daily']);
  run = setup({ tiles: [brick[0].id, TILES.find((t) => t.tier === 1).id] });
  run.phase = 'victory';
  assert.deepEqual(checkFeats(freshMeta(), run), []);
  run = setup();
  run.phase = 'victory';
  assert.deepEqual(checkFeats(freshMeta(), run), [], 'no crowns at all is not Brick by Brick');
});

test('records kept before achievements earn them, once', () => {
  // Smiley was taken out in 2.7.1, and old saves still have its wins.
  const meta = { ...freshMeta(), wins: 2, bosses: ['sticky', 'king'], best: { score: 5e4, clear: 12000, stage: 10 }, lines: 5, won: { classic: 2, smiley: 1 }, daily: { '2026-12-01': { won: false } } };
  const got = checkFeats(meta, null, [], { when: '2026-12-19' });
  assert.deepEqual(got.sort(), ['boss', 'clear10k', 'daily', 'endless', 'firstpop', 'goal', 'green', 'king', 'megapop', 'quad'].sort());
  assert.ok(Object.values(meta.feats).every((when) => when === '2026-12-19'));
  assert.deepEqual(checkFeats(meta, null, []), []);
  // A save from before achievements has no room for them yet, and gets it.
  const old = freshMeta();
  assert.deepEqual(checkFeats(old, null, []), []);
  assert.deepEqual([old.feats, old.fresh, old.count], [{}, [], {}]);
  // Every map open.
  assert.ok(checkFeats(freshMeta(), null, [], { open: () => true }).includes('explorer'));
});

test('the secret: beating him', () => {
  const meta = freshMeta();
  const run = haunted('KNOCK');
  E.light(run);
  assert.deepEqual(checkFeats(meta, run, [{ t: 'hit', spare: 2 }]), ['goal', 'knock']);
  // His record earns it too.
  assert.ok(checkFeats({ ...freshMeta(), story: { won: 1 } }, null, []).includes('knock'));
  // A run from the test panel earns secrets and nothing else.
  const trial = haunted('KNOCK2', { test: { tiny: true } });
  E.light(trial);
  assert.deepEqual(checkFeats(freshMeta(), trial, [{ t: 'hit', spare: 0 }, { t: 'lines', pattern: 'megapop', combo: 9 }]), ['knock']);
  assert.ok(FEATS.filter((f) => f.group === 'secret').every((f) => f.hidden));
});

test('the version is the same everywhere, and every script works offline', () => {
  const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
  const sw = read('sw.js');
  const version = sw.match(/const VERSION = '([^']+)'/)[1];
  assert.deepEqual([GAME_VERSION, JSON.parse(read('package.json')).version], [version, version]);
  for (const file of readdirSync(new URL('../js/', import.meta.url)).filter((f) => f.endsWith('.js'))) assert.ok(sw.includes(`'js/${file}'`), file);
});

test('bots earn achievements without anything going wrong', () => {
  const meta = freshMeta();
  for (const seed of ['FEAT1', 'FEAT2', 'FEAT3']) {
    playRun({ seed }, { check: (run) => { checkFeats(meta, run, []); } });
  }
  assert.ok(earned(meta) > 0 && earned(meta) <= FEATS.length);
  assert.ok(FEATS.every((f) => !meta.feats[f.id] || FEAT[f.id]));
});

// ---------------------------------------------------------------- crowns you earn, and the bosses' crowns

/** The Boost a dot gets for finishing the top row, with these crowns. `before` can change the run first. */
function rowBoost(tiles, before = () => {}) {
  const run = setup({ tiles });
  paint(run, ['0000000.', E8, E8, E8, E8, E8, E8, '1.......']);
  before(run);
  return scoreOf(E.place(run, 0, 0, 7)).boost;
}
/** A run after a Short bar finished the top two rows. */
function twoRows(tiles, before = () => {}) {
  const run = setup({ tiles, tray: ['v2', 'dot', 'dot'] });
  paint(run, ['0000000.', '0000000.', E8, E8, E8, E8, E8, '1.......']);
  before(run);
  run.ev = E.place(run, 0, 0, 7);
  return run;
}
const near = (a, b) => Math.abs(a - b) < 1e-6;

test('every boss leaves a crown of its own, opened the first time it is beaten', () => {
  const bosses = new Set([...BOSSES.map((b) => b.id), FINAL_BOSS.id, ...CHAMPS.map((c) => c.id), 'demo', 'proto']); // proto: his own game
  assert.deepEqual(new Set(Object.keys(BOSS_CROWN)), bosses);
  const taken = new Set([...BOOSTERS, ...CHAOS, ...POWERS, ...BOSSES, ...CHAMPS].map((x) => x.id));
  for (const id of Object.values(BOSS_CROWN)) assert.ok(TILE[id] && !taken.has(id), `${id}: its picture would share a name`);
  for (const t of TILES.filter((x) => x.boss)) assert.equal(t.tier === 3, ['demo', 'proto'].includes(t.boss) || CHAMPS.some((c) => c.id === t.boss), `${t.id}: a champion's crown is a Monument`);
  const meta = freshMeta();
  meta.bosses.push('sticky');
  assert.deepEqual(unlock(meta), [], 'beaten before there were boss crowns: it opens quietly');
  assert.ok(!isLocked(meta, 'gluepot') && isLocked(meta, 'slimejar') && isLocked(meta, 'scepter'));
  meta.bosses.push('slimeball', 'king');
  assert.deepEqual(unlock(meta).sort(), ['scepter', 'slimejar']);
  assert.deepEqual(unlock(meta), [], 'only once');
  assert.ok(isLocked(meta, 'whiteglove'));
  meta.story = { won: 1 };
  assert.deepEqual(unlock(meta), ['whiteglove']);
  meta.story.beaten = true;
  assert.deepEqual(unlock(meta), ['playertwo'], 'beating him in his own game');
});

test('a locked crown never turns up in a run, and a boss’s crown waits in the shop after the boss', () => {
  const locked = lockedIds(freshMeta());
  assert.equal(locked.length, Object.keys(DEEDS).length + Object.keys(BOSS_CROWN).length);
  for (const id of Object.keys(DEEDS)) assert.ok(TILE[id] && !TILE[id].boss, id);
  assert.equal(TILES.filter((t) => t.tier === 3 && !locked.includes(t.id)).length, 7, 'seven Monuments are open from the start');
  for (const seed of ['LOCK1', 'LOCK2', 'LOCK3']) {
    playRun({ seed, locked }, { check: (run) => {
      for (const t of run.tiles) assert.ok(!locked.includes(t.id), `${seed}: ${t.id}`);
      for (const o of run.shop?.offers || []) assert.ok(E.cardKind(o) !== 'tile' || !locked.includes(o.id), `${seed}: ${o.id} in the shop`);
    } });
  }
  const run = E.newRun({ seed: 'PRIZE', locked });
  run.boosters = [];
  passLevel(run);
  if (run.pack?.gift) E.skipPack(run);
  E.leaveShop(run);
  passLevel(run);
  E.leaveShop(run);
  assert.equal(run.round, 2);
  const crown = BOSS_CROWN[run.boss.id];
  const still = JSON.parse(JSON.stringify(run));
  passLevel(still);
  assert.ok(!still.shop.offers.some((o) => o.id === crown), 'not while it is locked');
  run.locked = run.locked.filter((id) => id !== crown);
  passLevel(run);
  assert.ok(run.shop.offers.find((o) => o.id === crown)?.prize, 'it waits in the shop');
});

test('a deed opens a locked crown: a big combo, the last tray, the same booster twice, a clean board', () => {
  const meta = freshMeta();
  const run = setup();
  run.coins = 0;
  assert.deepEqual(unlock(meta, run, [{ t: 'lines', rows: [0, 1], cols: [3, 4], combo: 10 }]).sort(), ['kaleido', 'slinky']);
  assert.deepEqual(unlock(meta, run, [{ t: 'hit', spare: 0 }]), ['timemachine']);
  assert.deepEqual(unlock(meta, run, [{ t: 'superpop', spare: 6 }]), ['racecar']);
  assert.deepEqual(unlock(meta, run, [{ t: 'booster', id: 'hammer' }]), []);
  assert.deepEqual(unlock(meta, run, [{ t: 'booster', id: 'hammer' }]), ['copier']);
  run.coins = 30;
  assert.deepEqual(unlock(meta, run), ['moneytree']);
  paint(run, ['0000000.', E8, E8, E8, E8, E8, E8, E8]);
  assert.deepEqual(unlock(meta, run, E.place(run, 0, 0, 7)).sort(), ['duster', 'mousetrap'], 'a dot cleared the last line on the board');
  assert.ok(!isLocked(meta, 'slinky') && isLocked(meta, 'volcano'));
  // A Slab on a board 7/8 full, after 4 misses: 3 lines of one color at once, and half the board left.
  const big = setup({ tray: ['q3', 'dot', 'dot'] });
  paint(big, ['00000...', '00000...', '00000...', '..111111', '22..2222', '1111..11', '222222.2', '1111111.']);
  big.level.misses = 4;
  assert.deepEqual(unlock(freshMeta(), big, E.place(big, 0, 0, 5)).sort(), ['avalanche', 'colorbomb', 'earthquake', 'safetynet', 'slingshot', 'wrecker']);
  assert.deepEqual(unlock(freshMeta(), big, [{ t: 'score', lines: 2, deed: { edge: 2, colors: 5, effects: 5, kinds: 3 } }]).sort(), ['bracelet', 'chest', 'compass', 'unicorn']);
  // A run from the test panel opens nothing by a deed.
  const trial = setup();
  trial.test = { tiny: true };
  assert.deepEqual(unlock(freshMeta(), trial, [{ t: 'hit', spare: 0 }]), []);
});

test('a Glue Pot, a Blindfold, a Pickaxe, a Skeleton Key and Running Shoes', () => {
  const plain = rowBoost([]);
  const glue = setup({ tiles: ['gluepot'] });
  assert.deepEqual([glue.level.swaps, glue.level.glued], [0, BASE_SWAPS]);
  assert.ok(near(rowBoost(['gluepot']), plain * (1 + 0.5 * BASE_SWAPS)));
  assert.ok(near(rowBoost(['blindfold']), plain * 2));
  const blind = setup({ tiles: ['blindfold'] });
  assert.deepEqual([0, 1, 2].map((s) => E.canPlay(blind, s)), [true, false, false]);
  assert.equal(setup({ tiles: ['pickaxe'] }).level.board.filter((t) => t?.k === 'stone').length, 2);
  const stone = (run) => { run.level.board[0] = { c: -1, g: null, k: 'stone', hp: 1, t: 1 }; };
  assert.ok(near(rowBoost(['pickaxe'], stone), rowBoost([], stone) * 2), 'breaking a stone');
  assert.ok(near(rowBoost(['skeletonkey'], (run) => { run.boosters = ['hammer', 'hammer']; }), plain * 2));
  // Running Shoes: 3 of the trays left over come along to the next level.
  const run = E.newRun({ seed: 'SHOES' });
  run.boosters = [];
  run.tiles = [{ uid: 1, id: 'shoes' }];
  E.light(run);
  const trays = run.level.trayMax;
  run.level.hit = true;
  E.cashIn(run);
  assert.equal(run.carryTrays, 3);
  E.collect(run);
  if (run.pack?.gift) E.skipPack(run);
  E.leaveShop(run);
  const ev = E.light(run);
  assert.equal(run.level.trayMax, trays + 3);
  assert.ok(ev.some((e) => e.t === 'trays' && e.n === 3));
});

test('a Spinning Top, a Loot Bag, a Paint Balloon and a White Glove, each tapped', () => {
  const run = setup({ tiles: ['top', 'lootbag', 'paintballoon', 'whiteglove'], tray: ['dot', 'dot', 'h2'], colors: [1, 2, 3] });
  const [top, loot, balloon, glove] = run.tiles.map((t) => t.uid);
  paint(run, ['1111111.', '2.......', '22......', E8, E8, E8, E8, '3.......']);
  const was = run.level.board.slice();
  const { cells, spin } = E.mapOf(run);
  assert.ok(E.tapTile(run, top));
  for (const i of cells) assert.deepEqual(run.level.board[spin[i]], was[i]);
  assert.ok(!E.canTap(run, top), 'once a tray');
  const coins = run.coins;
  const stolen = E.tapTile(run, loot, 2);
  assert.equal(stolen.find((e) => e.t === 'loot').cells.length, 3);
  assert.deepEqual([run.level.board.filter((t) => t?.c === 2).length, run.coins], [0, coins + 1]);
  assert.ok(!E.canTap(run, loot), 'once a level');
  assert.ok(E.tapTile(run, balloon, { slot: 0, color: 4 }));
  assert.deepEqual([1, 4].map((k) => run.level.board.filter((t) => t?.c === k).length), [0, 7]);
  assert.equal(E.pieceOf(run, run.level.tray[0]).color, 4);
  assert.ok(!run.bag.some((p) => p.color === 1), 'the bag too');
  assert.ok(!E.canTap(run, balloon), 'once a level');
  const helped = E.tapTile(run, glove, 0);
  assert.ok(helped.some((e) => e.t === 'helped') && !helped.some((e) => e.t === 'place'));
  assert.equal(scoreOf(helped).lines, 1, 'it found the one spot that finishes a line');
  assert.ok(!E.canTap(run, glove), 'once a level');
});

test('Star Shades, a Top Hat and a Slime Jar grow, twice as fast with a Double Yolk', () => {
  assert.equal(twoRows(['shades']).tiles[0].n, 2);
  for (const tiles of [['shades', 'yolk'], ['yolk', 'shades']]) {
    const run = twoRows(tiles);
    assert.equal(run.tiles.find((t) => t.id === 'shades').n, 4);
    assert.equal(scoreOf(run.ev).boost, twoRows([]).ev.find((e) => e.t === 'score').boost + 4, 'what it gained counts at once');
  }
  const single = setup({ tiles: [{ id: 'shades', n: 6 }] });
  paint(single, ['0000000.', E8, E8, E8, E8, E8, E8, '1.......']);
  E.place(single, 0, 0, 7);
  assert.equal(single.tiles[0].n, 0, 'a Single takes it back to 0');
  const hat = twoRows(['tophat'], (run) => { run.coins = 5; });
  assert.deepEqual([hat.coins, hat.tiles[0].n], [4, 2]);
  const broke = twoRows(['tophat'], (run) => { run.coins = 0; });
  assert.deepEqual([broke.coins, broke.tiles[0].n], [0, 0]);
  const jar = setup({ tiles: ['slimejar'], tray: ['dot'] });
  E.place(jar, 0, 4, 4);
  assert.equal(jar.level.board.filter((t) => t?.k === 'slime').length, 1, 'slime after the tray');
  const slimy = (tiles) => rowBoost(tiles, (run) => { run.level.board[0] = { c: -1, g: null, k: 'slime', t: 1 }; });
  assert.equal(slimy(['slimejar']), slimy([]) + 3);
  assert.equal(slimy(['slimejar', 'yolk']), slimy([]) + 6);
  // Growth outside a clear doubles too.
  const bin = setup({ tiles: ['recycler', 'yolk'] });
  bin.level.swaps = 1;
  E.swap(bin, 0);
  assert.equal(bin.tiles[0].n, 20);
});

test('a Picture Frame, a Gavel, a Party Popper, a Traffic Light, a Cardboard Box and Loaded Dice', () => {
  const framed = setup({ tiles: ['pictureframe'] });
  paint(framed, ['0000000.', E8, E8, E8, E8, E8, E8, '1.......']);
  const edge = scoreOf(E.place(framed, 0, 0, 7));
  assert.equal(edge.lines, 2, 'the top row counts twice');
  const gavel = setup({ tiles: ['gavel'] });
  assert.equal(E.levelOf(gavel, 'single'), 3);
  gavel.patterns.single = 4;
  assert.equal(E.levelOf(gavel, 'single'), 4);
  const plain = rowBoost([]);
  assert.ok(near(rowBoost(['popper'], (run) => { run.level.clears = 7; }), plain * 5), 'the 8th clear');
  assert.ok(near(rowBoost(['popper'], (run) => { run.level.clears = 8; }), plain));
  // A row, then a column: the switch gets ×3.
  const rowThenCol = (tiles) => {
    const run = setup({ tiles });
    paint(run, ['0000000.', E8, E8, E8, E8, E8, E8, '1.......']);
    E.place(run, 0, 0, 7);
    paint(run, ['.......1', '0.......', '0.......', '0.......', '0.......', '0.......', '0.......', '0.......']);
    return scoreOf(E.place(run, 1, 0, 0)).boost;
  };
  assert.ok(near(rowThenCol(['trafficlight']), rowThenCol([]) * 3));
  // A dot that fills a hole with no empty space around it.
  const snug = (run) => { run.level.board[15] = { c: 1, g: null, t: 1 }; };
  assert.ok(near(rowBoost(['cardboardbox'], snug), plain * 3));
  assert.ok(near(rowBoost(['cardboardbox']), plain), 'empty space below it');
  const roll = rowBoost(['loadeddice']) / plain;
  assert.ok(roll >= 1.5 && roll <= 4 && Number.isInteger(roll * 2), String(roll));
});

test('a Watering Can, a Giant’s Sack, a Sugar Bowl, Royal Scepter and a Thermos', () => {
  const can = setup({ tiles: ['wateringcan'], tray: ['dot'] });
  can.level.score = 1000;
  const ev = E.place(can, 0, 4, 4);
  assert.equal(can.level.score, 1050);
  assert.ok(ev.some((e) => e.t === 'grow' && e.gain === 50));
  // Giant's Sack: a bigger goal, and 5 more coins for winning the level.
  const [sack, none] = [setup({ tiles: ['giantsack'] }), setup()];
  const more = E.goalOf(sack, 1) / E.goalOf(none, 1);
  assert.ok(more > 1.2 && more < 1.3, String(more));
  for (const run of [sack, none]) { run.level.hit = true; E.cashIn(run); E.collect(run); }
  assert.equal(sack.coins - none.coins, 5);
  // Sugar Bowl: past half the goal, a miss can't break the combo.
  for (const [tiles, combo] of [[['sugarbowl'], 3], [[], 0]]) {
    const run = setup({ tiles, goal: 1000 });
    Object.assign(run.level, { score: 600, combo: 3, grace: 0 });
    E.place(run, 0, 4, 4);
    assert.equal(run.level.combo, combo, tiles.join() || 'none');
  }
  assert.ok(near(rowBoost(['sugarbowl'], (run) => { run.level.goal = 1000; run.level.score = 600; }), rowBoost([]) * 2));
  assert.ok(near(rowBoost(['megaphone', 'megaphone', 'scepter']), (rowBoost([]) + 6) * 1.44));
  const flask = setup({ tiles: ['thermos'], powers: { extratray: 1, shelf: 1 } });
  assert.deepEqual([E.power(flask, 'extratray'), E.power(flask, 'shelf')], [2, 1]);
  assert.equal(flask.level.trayMax, setup({ powers: { extratray: 1 } }).level.trayMax + 1);
});

test('a Grabby Glove grabs a crown each level, a Locket keeps the last one sold', () => {
  const run = setup({ tiles: ['glove'] });
  const glove = run.tiles[0];
  assert.ok(TILE[glove.copy] && TILE[glove.copy].tier < 3 && !TILE[glove.copy].copies && !TILE[glove.copy].tap && !TILE[glove.copy].boss);
  assert.ok(E.hasTile(run, glove.copy));
  const shop = inShop();
  shop.tiles = [{ uid: 1, id: 'locket' }, { uid: 2, id: 'megaphone' }];
  E.sellTile(shop, 2);
  assert.deepEqual([shop.tiles.length, shop.tiles[0].copy, E.hasTile(shop, 'megaphone')], [1, 'megaphone', true]);
  assert.equal(rowBoost([{ id: 'locket', copy: 'megaphone' }]), rowBoost(['megaphone']));
  E.sellTile(shop, 1);
  assert.equal(E.hasTile(shop, 'megaphone'), false);
});

test('bots play every boss crown without breaking a rule', () => {
  const crowns = TILES.filter((t) => t.boss).map((t) => t.id);
  for (let k = 0; k < crowns.length; k += 5) {
    const tiles = crowns.slice(k, k + 5);
    playRun({ seed: `BOSSCROWN${k}` }, { maxStage: 3, onLevel: (run) => {
      for (const id of tiles) if (!run.tiles.some((t) => t.id === id) && run.tiles.length < E.shelfSize(run)) run.tiles.push({ uid: run.nextId++, id, paid: tileCost(id), ...(TILE[id].n !== undefined ? { n: TILE[id].n } : {}) });
    } });
  }
});

test('a run is won at 6-3, and a run saved on its way through the old stage 6 or 7 is fitted to that', () => {
  assert.equal(LAST_STAGE, 6);
  assert.equal(E.newRun({ seed: 'SIX', map: 'classic', difficulty: 1, at: [LAST_STAGE, 0] }).boss.champ, true, 'stage 6 ends with the champion');
  // At 6-1 with the boss stage 6 had when a run was 7 stages long: it gets the champion instead.
  const early = E.newRun({ seed: 'FIT1', map: 'classic', difficulty: 1, at: [LAST_STAGE, 0] });
  early.boss = { id: 'slimeball', quirks: ['slimeball'] };
  assert.equal(E.fitRun(early), true);
  assert.deepEqual([early.stage, early.round, early.phase, early.boss.champ], [LAST_STAGE, 0, 'ready', true]);
  assert.equal(E.fitRun(early), false, 'only once');
  // Waiting for 6-3 with the old boss: the fight is made again, against the clock.
  const waiting = E.newRun({ seed: 'FIT2', map: 'classic', difficulty: 1, at: [LAST_STAGE, 2] });
  waiting.boss = { id: 'slimeball', quirks: ['slimeball'] };
  waiting.level.clock = 0;
  assert.equal(E.fitRun(waiting), true);
  assert.ok(waiting.boss.champ && waiting.level.clock, 'the champion, against the clock');
  // Already past it, at 7-2: a shop right before the champion's fight, with what the level had paid.
  const late = E.newRun({ seed: 'FIT3', map: 'classic', difficulty: 1, at: [LAST_STAGE + 1, 1] });
  late.phase = 'cleared';
  late.payout = { total: 7 };
  const coins = late.coins;
  assert.equal(E.fitRun(late), true);
  assert.deepEqual([late.stage, late.round, late.phase, late.boss.champ, late.coins, late.payout], [LAST_STAGE, 1, 'shop', true, coins + 7, null]);
  assert.ok(E.leaveShop(late));
  assert.deepEqual([late.stage, late.round, late.phase], [LAST_STAGE, 2, 'ready']);
  assert.ok(late.level.clock, 'the champion’s fight');
  // In the shop after the old 6-3: the champion is next.
  const shop = E.newRun({ seed: 'FIT4', map: 'classic', difficulty: 1, at: [LAST_STAGE, 2] });
  Object.assign(shop, { phase: 'shop', shop: { rerolls: 0, offers: [], packs: [] }, boss: { id: 'slimeball', quirks: ['slimeball'] } });
  assert.equal(E.fitRun(shop), true);
  assert.deepEqual([shop.stage, shop.round, shop.phase, shop.boss.champ], [LAST_STAGE, 1, 'shop', true]);
  // A won run going on into the endless stages, a finished one and a test are left as they are.
  const endless = E.newRun({ seed: 'FIT5', map: 'classic', difficulty: 1, at: [LAST_STAGE + 2, 0] });
  endless.won = true;
  const over = E.newRun({ seed: 'FIT6', map: 'classic', difficulty: 1, at: [LAST_STAGE + 1, 0] });
  over.phase = 'over';
  const tried = E.newRun({ seed: 'FIT7', map: 'classic', difficulty: 1, at: [LAST_STAGE + 1, 0], test: { at: [LAST_STAGE + 1, 0] } });
  assert.deepEqual([E.fitRun(endless), E.fitRun(over), E.fitRun(tried)], [false, false, false]);
});

// ---------------------------------------------------------------- the last fight, against the clock

/** The last fight of the first stage, a champion's (6-3). */
const lastFight = (seed, opts = {}) => E.newRun({ seed, map: 'classic', difficulty: 1, at: [LAST_STAGE, 2], ...opts });
const kinds = (ev) => (ev || []).map((e) => e.t);

test('every champion’s fight is against the clock: a bigger goal, trays that never run out, and time up ends the run', () => {
  const run = lastFight('CLOCK');
  const f = run.level;
  assert.ok(run.boss.champ);
  assert.deepEqual(f.clock, { total: 240000, left: 240000, stretch: false });
  const usual = goalFor(LAST_STAGE, 2, 1);
  assert.ok(f.goal >= usual * 3.8 && f.goal <= usual * 4.2, 'four times the usual goal');
  const before = E.newRun({ seed: 'CLOCK', map: 'classic', difficulty: 1, at: [LAST_STAGE, 1] });
  assert.equal(before.level.clock, null, 'the other levels keep their trays');
  E.light(before);
  assert.equal(E.tick(before, 1000), null);
  E.light(run);
  assert.ok(f.trayMax - f.trayNo > 3 && f.trayMax - f.trayNo <= 24, 'a tray for every 10 seconds left, no more than a level has');
  assert.equal(E.lastStretch(run), false);
  assert.deepEqual(kinds(E.tick(run, 240000 - E.STRETCH_MS)), ['stretch']);
  assert.ok(E.lastStretch(run));
  assert.equal(E.tick(run, 1000), null);
  assert.equal(kinds(E.tick(run, E.STRETCH_MS))[0], 'timeup');
  assert.equal(run.phase, 'over');
  assert.equal(E.tick(run, 1000), null, 'the clock stops with the run');
});

test('reaching the goal against the clock wins at once, and the time left pays like unused trays', () => {
  const run = lastFight('CLOCKWIN');
  E.light(run);
  E.tick(run, 100000);
  const spare = run.level.trayMax - run.level.trayNo;
  const ev = E.cheat(run, 'win');
  const hit = ev.find((e) => e.t === 'hit');
  assert.ok(hit.clock);
  assert.ok(hit.spare === spare && spare > 0 && spare <= 14, 'one for every 10 seconds left');
  assert.equal(run.phase, 'cleared', 'no Cash in or Double it');
  const line = run.payout.lines.find((l) => /seconds to spare/.test(l.label));
  assert.deepEqual([line.label, line.n], ['140 seconds to spare', hit.spare]);
});

test('a Snooze Button gives 10 more seconds, once, when the time is up', () => {
  const run = lastFight('SNOOZE');
  run.tiles = [{ uid: 900, id: 'snooze', ...(TILE.snooze.n !== undefined ? { n: TILE.snooze.n } : {}) }];
  E.light(run);
  assert.ok(kinds(E.tick(run, 240000)).includes('snooze'));
  assert.equal(run.phase, 'play');
  assert.equal(run.level.clock.left, E.TRAY_MS);
  assert.ok(kinds(E.tick(run, E.TRAY_MS)).includes('timeup'));
  assert.equal(run.phase, 'over');
});

test('stuck against the clock, the board shakes loose for a twentieth of the goal, and the tray stays', () => {
  const run = lastFight('JAM');
  E.light(run);
  const f = run.level;
  setTray(run, ['q3', 'q3', 'q3']);
  assert.equal(E.jam(run), null, 'not stuck: nothing happens');
  paint(run, CHECKERS);
  const start = Math.floor(f.goal / 2);
  Object.assign(f, { score: start, combo: 3 });
  const tray = [...f.tray];
  assert.ok(Math.abs(E.jamCost(run) - f.goal / 20) <= f.goal / 100);
  const jam = E.scrapTray(run).find((e) => e.t === 'jam');
  assert.equal(jam.loss, E.jamCost(run));
  assert.equal(f.score, start - jam.loss);
  assert.equal(jam.cells.length, 32);
  assert.ok(f.board.every((cell) => !cell), 'every square goes');
  assert.deepEqual(f.tray, tray);
  assert.deepEqual([f.combo, run.phase], [0, 'play']);
  paint(run, CHECKERS);
  f.score = 10;
  E.jam(run);
  assert.equal(f.score, 0, 'never below nothing');
  const normal = E.newRun({ seed: 'JAM', map: 'classic', difficulty: 1 });
  E.light(normal);
  setTray(normal, ['q3', 'q3', 'q3']);
  paint(normal, CHECKERS);
  assert.equal(E.jam(normal), null, 'only against the clock');
});

test('stuck against the clock with no room even on an empty board, the tray goes and the next one comes', () => {
  const run = lastFight('GRIDLOCK', { map: 'crossroads', difficulty: TOKEN.black });
  E.light(run);
  const f = run.level;
  const c = f.champ;
  assert.equal(c.id, 'stoplight');
  // No coins for the Toll Booth, so the middle is shut, and in a rush hour the top and bottom arms are red: only the
  // left and right arms are open, 2 squares wide. A block 3 wide fits nowhere, even on an empty board.
  run.coins = 0;
  c.paid = -1;
  c.red = ['top', 'bottom'];
  c.blocked = E.mapOf(run).cells.filter((i) => E.rowOf(i) < 2 || E.rowOf(i) > 5);
  setTray(run, ['t1']);
  const no = f.trayNo;
  assert.ok(E.isStuck(run));
  const ev = E.jam(run);
  assert.ok(ev.some((e) => e.t === 'scrap'), 'the tray goes');
  assert.ok(f.trayNo > no, 'and the next one comes');
  assert.deepEqual([run.phase, E.isStuck(run), f.jams], ['play', false, 1]);
});

test('each time he comes back he has new tricks, and once he has quit a run for you, any of them', () => {
  for (let m = 1; m <= E.MEETING_COUNT; m++) {
    const run = haunted(`MEET${m}`, { fight: m });
    assert.deepEqual([run.boss.meet, run.level.quirks[0]], [m, 'his']);
  }
  assert.deepEqual(haunted('M', { fight: 2 }).level.quirks, ['his', 'moveit', 'rewind']);
  assert.deepEqual(haunted('M', { fight: 8 }).level.quirks, ['his', 'slam', 'trayswap', 'ragequit']);
  assert.equal(haunted('M', { fight: 12 }).boss.meet, E.MEETING_COUNT, 'until he quits, the last meeting again');
  const meets = new Set();
  for (let k = 0; k < 40; k++) {
    const run = haunted(`AFTER${k}`, { fight: 12, quit: true });
    meets.add(run.boss.meet);
    assert.ok(!run.level.quirks.includes('ragequit'), 'he only quits the once');
  }
  assert.equal(meets.size, E.MEETING_COUNT, 'after that, any meeting');
});

test('every meeting’s tricks happen, and a move is always there to make', () => {
  const want = {
    1: ['myturn', 'print'], 2: ['moveit', 'rew'], 3: ['crowngrab', 'crownback', 'myturn'], 4: ['binned', 'unbinned', 'myturn'],
    5: ['player2'], 6: ['hold', 'letgo'], 7: ['threed', 'myturn'], 8: ['slam', 'tswap'],
  };
  for (let m = 1; m <= E.MEETING_COUNT; m++) {
    const seen = new Set();
    for (let k = 0; k < 3; k++) {
      const run = haunted(`TRICK${m}-${k}`, { fight: m });
      E.giveCrowns(run);
      run.level.goal = 1e9; // play on
      let ev = E.light(run);
      for (let n = 0; n < 200 && run.phase === 'play'; n++) {
        for (const t of kinds(ev)) seen.add(t);
        if (n % 3 === 0) for (const t of kinds(E.tick(run, 4000))) seen.add(t);
        if (run.phase !== 'play') break;
        const fit = firstFit(run);
        ev = fit ? E.place(run, ...fit) : E.jam(run);
        assert.ok(ev, `meeting ${m}: a block to play, or the board to shake loose`);
      }
    }
    for (const t of want[m]) assert.ok(seen.has(t), `meeting ${m}: ${t}`);
  }
});

test('he shakes the goal bar back to half, fakes a win for round 2, and quits a run for you', () => {
  const six = haunted('TWIST', { fight: 6 });
  E.light(six);
  six.level.clock.left = 10000;
  assert.ok(kinds(E.cheat(six, 'win')).includes('shake'));
  assert.deepEqual([six.phase, six.level.score, six.level.clock.left], ['play', Math.floor(six.level.goal / 2), six.level.clock.total / 2], 'half the goal, and the time to do it again');
  assert.ok(kinds(E.cheat(six, 'win')).includes('hit'), 'only the once');
  assert.equal(six.phase, 'cleared');

  const seven = haunted('TWIST', { fight: 7 });
  E.light(seven);
  seven.level.clock.left = 10000;
  assert.ok(kinds(E.cheat(seven, 'win')).includes('fakewin'));
  assert.deepEqual([seven.phase, seven.level.score, seven.level.combo, seven.level.clock.left], ['play', 0, 0, seven.level.clock.total], 'round 2, from nothing');
  E.cheat(seven, 'win');
  assert.equal(seven.phase, 'cleared');

  const eight = haunted('TWIST', { fight: 8 });
  E.light(eight);
  assert.ok(kinds(E.cheat(eight, 'win')).includes('ragequit'));
  assert.equal(eight.phase, 'over', 'he quits the run for you');
  const after = haunted('TWIST', { fight: 8, quit: true });
  E.light(after);
  E.cheat(after, 'win');
  assert.equal(after.phase, 'cleared', 'he only does that the once');
});

test('his remote rewinds the board, the score and the tray to how the tray was dealt', () => {
  const run = haunted('REW', { fight: 2 });
  E.light(run);
  const f = run.level;
  const board = JSON.stringify(f.board);
  const tray = [...f.tray];
  for (let k = 0; k < 2; k++) E.place(run, ...firstFit(run));
  assert.notEqual(JSON.stringify(f.board), board);
  assert.ok(kinds(E.cheat(run, 'rewind')).includes('rew'));
  assert.equal(JSON.stringify(f.board), board);
  assert.deepEqual(f.tray, tray);
  assert.equal(f.score, 0);
});

test('Player 2’s grey squares take their points off a clear instead of adding them', () => {
  const clear = (grey) => {
    const run = setup();
    paint(run, ['0000000.', E8, E8, E8, E8, E8, E8, E8]);
    if (grey) for (const i of [0, 1]) run.level.board[i] = { c: -1, g: null, p2: true, t: 1 };
    E.place(run, 0, 0, 7);
    return run.level.score;
  };
  assert.ok(clear(true) < clear(false));
});

test('he moves one of your blocks even when it already sits in the snuggest spot', () => {
  const run = haunted('SNUG', { fight: 2 });
  E.light(run);
  paint(run, ['2.44....', '2224....', E8, E8, E8, E8, E8, E8]);
  for (const i of [1, 58]) run.level.board[i] = { c: -1, g: null, k: 'stone', hp: 2, t: 1 };
  const move = (E.cheat(run, 'moveit') || []).find((e) => e.t === 'moveit');
  assert.ok(move, 'both blocks sat snuggest against the stone and the corner, and he still found a place');
  assert.notDeepEqual(move.to, move.from);
  for (const i of move.to) assert.ok(run.level.board[i]?.c >= 0);
});

test('he sets one of your crowns on the board as a square, and clearing its line gives it back', () => {
  const run = haunted('GRAB', { fight: 3 });
  run.tiles = [{ uid: 901, id: 'megaphone' }];
  E.light(run);
  const f = run.level;
  const grab = E.cheat(run, 'crowns').find((e) => e.t === 'crowngrab');
  assert.equal(grab.uid, 901);
  assert.deepEqual([f.board[grab.i].k, f.board[grab.i].uid, run.tiles[0].grabbed], ['crown', 901, true]);
  const r = E.rowOf(grab.i);
  const gap = r * 8 + (E.colOf(grab.i) === 0 ? 7 : 0);
  for (let c = 0; c < 8; c++) if (!f.board[r * 8 + c] && r * 8 + c !== gap) f.board[r * 8 + c] = { c: 0, g: null, t: 1 };
  setTray(run, ['dot', 'dot', 'dot']);
  const back = E.place(run, 0, r, E.colOf(gap)).find((e) => e.t === 'crownback');
  assert.equal(back?.uid, 901);
  assert.ok(!run.tiles[0].grabbed && !f.board.some((cell) => cell?.k === 'crown'));
});

test('his game: one fight of twenty minutes, no crowns or swaps, and every two minutes he changes the rules', () => {
  const run = E.newRun({ seed: 'PROTO', map: 'prototype', fight: 9, quit: true });
  const f = run.level;
  assert.ok(run.proto);
  assert.deepEqual([run.stage, run.round, run.tiles.length, run.boosters.length], [LAST_STAGE, 2, 0, 0]);
  assert.deepEqual(f.clock, { total: 1200000, left: 1200000, stretch: false });
  assert.equal(f.goal, E.PROTO_GOAL);
  E.light(run);
  assert.equal(f.swaps, 0);
  assert.equal(f.proto.tricks.length, 3);
  assert.ok(!f.proto.tricks.includes('threed'), 'not in 3D straight away');
  const steal = E.cheat(run, 'act');
  assert.ok(kinds(steal).includes('steal'));
  assert.ok(f.champ && run.map !== 'prototype', 'a champion’s moves, on its own board');
  const back = E.cheat(run, 'act');
  assert.ok(kinds(back).includes('unsteal') && kinds(back).includes('tricks'));
  assert.deepEqual([f.champ, run.map], [null, 'prototype']);
  // Stuck in the first four minutes he pretends the run is over, the once.
  setTray(run, ['q3', 'q3', 'q3']);
  paint(run, CHECKERS);
  assert.equal(E.jam(run).find((e) => e.t === 'jam').fake, true);
  paint(run, CHECKERS);
  assert.equal(E.jam(run).find((e) => e.t === 'jam').fake, false);
  // At 70% he shakes the bar back to half, the once.
  f.score = Math.ceil(f.goal * 0.7) - 1;
  E.cheat(run, 'win');
  assert.deepEqual([run.phase, f.score], ['play', Math.floor(f.goal / 2)]);
  E.cheat(run, 'win');
  assert.equal(run.phase, 'cleared');
});

test('Player Two, his crown, works every other crown once more, and beating his game earns Player One', () => {
  const boost = (tiles) => {
    const run = setup({ tiles });
    paint(run, ['0000000.', E8, E8, E8, E8, E8, E8, '1.......']);
    return scoreOf(E.place(run, 0, 0, 7)).boost;
  };
  assert.equal(boost(['playertwo', 'megaphone']), 2 + 3 + 3);
  assert.equal(boost(['megaphone', 'playertwo', 'peashooter']), 2 + 3 + 3 + 8 + 8);
  const meta = { ...freshMeta(), feats: {} };
  assert.ok(!checkFeats(meta, E.newRun({ seed: 'P1' }), []).includes('playerone'));
  meta.story = { beaten: true };
  assert.ok(checkFeats(meta, E.newRun({ seed: 'P1' }), []).includes('playerone'));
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
