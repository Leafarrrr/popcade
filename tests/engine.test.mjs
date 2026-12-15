// Run with: npm test
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';
import { SHAPES, SHAPE_IDS } from '../js/shapes.js';
import { BOOSTERS, BOSSES, DIFFICULTIES, EFFECTS, FINAL_PAIRS, KITS, MIN_BAG, PACKS, PATTERNS, POWERS, ROUND_PAY, TILES, goalFor } from '../js/content.js';
import { playRun } from './bot.mjs';

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

/** A run in the middle of a level with a known tray and an empty board. */
function setup({ tiles = [], quirks = [], tray = ['dot', 'dot', 'dot'], colors = [0, 0, 0], effect = null, goal = 1e9, kit, powers = {} } = {}) {
  const run = E.newRun({ seed: 'TEST', kit });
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

/** A run standing in the shop with this many coins. */
function inShop({ coins = 50, ...opts } = {}) {
  const run = E.newRun({ seed: 'SHOP', ...opts });
  passLevel(run);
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

/** Draw the board as 8 lines of text. '.' is empty, 0-4 are colors. */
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

test('a Patch Kit fills a row and scores it', () => {
  const run = setup();
  paint(run, ['00000...', E8, E8, E8, E8, E8, E8, '1.......']);
  run.boosters = ['patch'];
  assert.equal(scoreOf(E.useBooster(run, 0, 2)).pattern, 'single');
});

// ---------------------------------------------------------------- the shop

test('the shop shows two tiles, one superpower and two different packs', () => {
  for (let i = 0; i < 40; i++) {
    const run = inShop({ seed: `stock${i}` });
    assert.equal(run.phase, 'shop');
    assert.equal(run.shop.offers.length, 2);
    assert.notEqual(run.shop.offers[0].id, run.shop.offers[1].id);
    assert.ok(POWERS.some((p) => p.id === run.offer.id));
    assert.equal(run.shop.packs.length, 2);
    assert.notEqual(run.shop.packs[0].id, run.shop.packs[1].id);
  }
});

test('buying a tile needs coins and room on the shelf', () => {
  const run = inShop();
  const [first, second] = run.shop.offers;
  run.coins = first.price - 1;
  assert.equal(E.buyTile(run, 0), 'poor');
  run.coins = first.price + second.price;
  assert.equal(E.buyTile(run, 0), 'ok');
  assert.equal(E.buyTile(run, 0), 'no');
  assert.equal(run.coins, second.price);
  assert.equal(run.tiles.at(-1).id, first.id);
  while (run.tiles.length < E.shelfSize(run)) run.tiles.push({ uid: run.nextId++, id: TILES.find((t) => !run.tiles.some((x) => x.id === t.id) && t.id !== second.id).id });
  assert.equal(E.buyTile(run, 1), 'full');
  assert.equal(E.sellTile(run, run.tiles[0].uid), Math.max(1, Math.floor(first.price / 2)));
  run.coins = second.price;
  assert.equal(E.buyTile(run, 1), 'ok');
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

test('packs let you pick one of three, and can be skipped', () => {
  for (const { id } of PACKS) {
    const run = inShop();
    run.shop.packs[0] = { id, price: 3 };
    const before = JSON.parse(JSON.stringify(run));
    assert.equal(E.openPack(run, 0), 'ok');
    assert.equal(run.coins, before.coins - 3);
    assert.equal(run.pack.options.length, 3);
    assert.equal(E.leaveShop(run), false, 'the shop stays open while a pack is open');
    const chosen = run.pack.options[1];
    const got = E.pickPack(run, 1);
    if (id === 'blocks') {
      assert.equal(run.bag.length, before.bag.length + 1);
      assert.equal(got.piece.shape, chosen.shape);
    } else if (id === 'patterns') assert.equal(run.patterns[chosen], before.patterns[chosen] + 1);
    else {
      assert.equal(got.step, 2);
      assert.equal(run.pack.options.length, 6);
      const { piece } = E.pickPack(run, 4);
      assert.equal(piece.effect, chosen);
      assert.equal(run.bag.length, before.bag.length);
    }
    assert.equal(run.pack, null);
    assert.equal(E.openPack(run, 0), 'no');
    run.shop.packs[1].price = 0;
    assert.equal(E.openPack(run, 1), 'ok');
    E.skipPack(run);
    assert.equal(run.pack, null);
    assert.ok(E.leaveShop(run));
  }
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
  for (const { n } of DIFFICULTIES) {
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
  for (const x of [...EFFECTS, ...BOOSTERS, ...BOSSES, ...PACKS, ...POWERS, ...KITS]) assert.ok(x.text.length > 5, x.id);
  for (const list of [TILES, EFFECTS, BOOSTERS, BOSSES, PATTERNS, KITS, PACKS, POWERS]) {
    assert.equal(new Set(list.map((x) => x.id)).size, list.length, 'duplicate id');
    assert.equal(new Set(list.map((x) => x.name)).size, list.length, 'duplicate name');
  }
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
  assert.equal(f.board.length, 64);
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
  }
}

test('bots finish many runs with every kit without breaking a rule', () => {
  for (const { id } of KITS) {
    for (let i = 0; i < 12; i++) playRun({ seed: `${id}${i}`, kit: id, difficulty: 1 + (i % 5) }, { check: checkRun });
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
  const make = (viaJson) => JSON.stringify(playRun({ seed: 'SAVE' }, {
    check: viaJson ? (r) => {
      const copy = JSON.parse(JSON.stringify(r));
      for (const key of Object.keys(r)) delete r[key];
      Object.assign(r, copy);
    } : () => {},
  }));
  assert.equal(make(true), make(false));
});

// ----------------------------------------------------------------

let failed = 0;
for (const [name, fn] of tests) {
  try {
    const t0 = Date.now();
    fn();
    const ms = Date.now() - t0;
    console.log(`  ok    ${name}${ms > 200 ? `  (${ms} ms)` : ''}`);
  } catch (err) {
    failed++;
    console.log(`  FAIL  ${name}\n        ${err.stack.split('\n').slice(0, 6).join('\n        ')}`);
  }
}
console.log(`\n${tests.length - failed} of ${tests.length} passed`);
process.exitCode = failed ? 1 : 0;
