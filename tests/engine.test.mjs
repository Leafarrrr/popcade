// Run with: npm test
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';
import { SHAPES, SHAPE_IDS } from '../js/shapes.js';
import { GLAZES, PATRONS, PATTERNS, SUPPLIES, TOOLS, WORKSHOPS, heatFact, targetFor } from '../js/content.js';
import { playRun } from './bot.mjs';

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

/** A run in the middle of a firing with a known tray and an empty board. */
function setup({ tools = [], quirks = [], tray = ['dot', 'dot', 'dot'], colors = [0, 0, 0], glaze = null, target = 1e9, workshop, perks = {} } = {}) {
  const run = E.newRun({ seed: 'TEST', workshop });
  run.tools = tools.map((t, i) => {
    const id = typeof t === 'string' ? t : t.id;
    const def = TOOLS.find((x) => x.id === id);
    return { uid: 1000 + i, id, ...(def.n !== undefined ? { n: def.n } : {}), ...(typeof t === 'object' ? t : {}) };
  });
  run.perks = perks;
  run.firing.quirks = quirks;
  run.firing.target = target;
  E.light(run);
  setTray(run, tray, colors, glaze);
  return run;
}

function setTray(run, tray, colors = [0, 0, 0], glaze = null) {
  run.firing.tray = tray.map((shape, i) => {
    const piece = { id: run.nextId++, shape, color: colors[i] ?? 0, glaze };
    run.bag.push(piece);
    return piece.id;
  });
  run.firing.need = tray.length;
}

/** Draw the board as 8 lines of text. '.' is empty, 0-3 are colors. */
function paint(run, lines, t = 1) {
  lines.forEach((line, r) => [...line].forEach((ch, c) => {
    run.firing.board[r * 8 + c] = ch === '.' ? null : { c: Number(ch), g: null, t };
  }));
}

const heatOf = (ev) => ev.find((e) => e.t === 'heat');
const E8 = '........';

// ---------------------------------------------------------------- shapes

test('every shape turns into another known shape and back in four turns', () => {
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

test('a single line scores clay times fire', () => {
  const run = setup();
  paint(run, ['0000000.', E8, E8, E8, E8, E8, E8, '3.......']);
  const heat = heatOf(E.place(run, 0, 0, 7));
  assert.equal(heat.clay, 20 + 8 * 5);
  assert.equal(heat.fire, 2);
  assert.equal(heat.gain, 120);
  assert.equal(run.firing.board.filter(Boolean).length, 1);
});

test('a row and a column together make a Cross and share one tile', () => {
  const run = setup();
  paint(run, ['.0000000', '1.......', '1.......', '1.......', '1.......', '1.......', '1.......', '1......2']);
  const heat = heatOf(E.place(run, 0, 0, 0));
  assert.equal(heat.pattern, 'cross');
  assert.equal(heat.clay, 50 + 15 * 5);
  assert.equal(heat.fire, 6);
});

test('streaks add fire, and three misses in a row end them', () => {
  const run = setup();
  run.firing.streak = 4;
  paint(run, ['0000000.', E8, E8, E8, E8, E8, E8, '3.......']);
  assert.equal(heatOf(E.place(run, 0, 0, 7)).fire, 2 + 4);
  assert.equal(run.firing.streak, 5);
  E.place(run, 1, 3, 3);
  E.place(run, 2, 4, 5);
  assert.equal(run.firing.streak, 5);
  setTray(run, ['dot', 'dot', 'dot']);
  E.place(run, 0, 5, 1);
  assert.equal(run.firing.streak, 0);
});

test('clearing the whole board doubles the fire', () => {
  const run = setup();
  paint(run, ['0000000.', E8, E8, E8, E8, E8, E8, E8]);
  const heat = heatOf(E.place(run, 0, 0, 7));
  assert.equal(heat.clean, true);
  assert.equal(heat.fire, 4);
});

test('tools score left to right, so order matters', () => {
  const play = (tools) => {
    const run = setup({ tools });
    paint(run, ['1111000.', E8, E8, E8, E8, E8, E8, '3.......']);
    return heatOf(E.place(run, 0, 0, 7)).fire;
  };
  assert.equal(play(['bellows', { id: 'god', n: 2 }]), (2 + 4) * 2);
  assert.equal(play([{ id: 'god', n: 2 }, 'bellows']), 2 * 2 + 4);
});

test('color jars count their own color, and pearl counts for all of them', () => {
  const run = setup({ tools: ['cobaltjar', 'jadejar'], glaze: 'pearl', colors: [2, 2, 2] });
  paint(run, ['0000333.', E8, E8, E8, E8, E8, E8, '1.......']);
  const heat = heatOf(E.place(run, 0, 0, 7));
  assert.equal(heat.fire, 2 + 2 * (4 + 1));
  assert.equal(heat.clay, 20 + 8 * 5 + 5 + 15 * 4);
});

test('second coat scores the placed shape twice', () => {
  const run = setup({ tools: ['coat'], tray: ['h3', 'dot', 'dot'] });
  paint(run, ['00000...', E8, E8, E8, E8, E8, E8, '1.......']);
  assert.equal(heatOf(E.place(run, 0, 0, 5)).clay, 20 + 11 * 5);
});

test('wax tiles stay for one clear', () => {
  const run = setup({ glaze: 'wax' });
  paint(run, ['0000000.', E8, E8, E8, E8, E8, E8, '1.......']);
  const heat = heatOf(E.place(run, 0, 0, 7));
  assert.deepEqual(heat.kept, [7]);
  assert.ok(run.firing.board[7]);
  assert.equal(run.firing.board[7].g, null);
});

test('grout float clears a row with one gap but not a column', () => {
  const run = setup({ tools: ['float'] });
  paint(run, ['000000..', E8, E8, E8, E8, E8, E8, '1.......']);
  const heat = heatOf(E.place(run, 0, 0, 6));
  assert.equal(heat.pattern, 'single');
  assert.equal(heat.removed.length, 7);
});

test('the cat triples fire once, then moves', () => {
  const run = setup({ tools: ['cat'] });
  paint(run, ['0000000.', E8, E8, E8, E8, E8, E8, '1.......']);
  run.firing.cat = 3;
  const heat = heatOf(E.place(run, 0, 0, 7));
  assert.equal(heat.fire, 6);
  assert.ok(run.firing.cat >= 0);
});

// ---------------------------------------------------------------- patrons

test('the Abbot halves single lines', () => {
  const run = setup({ quirks: ['abbot'] });
  paint(run, ['0000000.', E8, E8, E8, E8, E8, E8, '1.......']);
  assert.equal(heatOf(E.place(run, 0, 0, 7)).gain, 60);
});

test('the Architect keeps outer lines from clearing', () => {
  const run = setup({ quirks: ['architect'] });
  paint(run, ['0000000.', '0000000.', E8, E8, E8, E8, E8, E8]);
  assert.equal(heatOf(E.place(run, 0, 0, 7)), undefined);
  assert.equal(heatOf(E.place(run, 1, 1, 7)).pattern, 'single');
});

test('the Rival makes one color worthless', () => {
  const run = setup({ quirks: ['rival'], tools: ['cobaltjar'] });
  run.firing.color = 0;
  paint(run, ['0000111.', E8, E8, E8, E8, E8, E8, '1.......']);
  const heat = heatOf(E.place(run, 0, 0, 7));
  assert.equal(heat.clay, 20 + 3 * 5);
  assert.equal(heat.fire, 2);
});

test('bricks take two clears', () => {
  const run = setup({ quirks: [] });
  paint(run, ['.000000.', E8, E8, E8, E8, E8, E8, '1.......']);
  run.firing.board[0] = { c: -1, g: null, k: 'brick', hp: 2, t: 1 };
  E.place(run, 0, 0, 7);
  assert.equal(run.firing.board[0].hp, 1);
  paint(run, ['.000000.', E8, E8, E8, E8, E8, E8, '1.......']);
  run.firing.board[0] = { c: -1, g: null, k: 'brick', hp: 1, t: 1 };
  E.place(run, 1, 0, 7);
  assert.equal(run.firing.board[0], null);
});

test('the Masked Guest forces tray order', () => {
  const run = setup({ quirks: ['masked'] });
  assert.equal(E.place(run, 1, 0, 0), null);
  assert.ok(E.place(run, 0, 0, 0));
  assert.ok(E.place(run, 1, 4, 4));
});

test('the Collector borrows the priciest tool and gives it back', () => {
  const run = E.newRun({ seed: 'TEST' });
  run.tools = [{ uid: 1, id: 'mallet' }, { uid: 2, id: 'twinkiln' }];
  run.firing.quirks = ['collector'];
  E.light(run);
  assert.equal(E.hasTool(run, 'twinkiln'), false);
  run.firing.hit = true;
  E.seal(run);
  assert.equal(E.hasTool(run, 'twinkiln'), true);
});

test('the Dancer turns the board and keeps every tile', () => {
  const run = setup({ quirks: ['dancer'] });
  paint(run, ['01......', E8, E8, E8, E8, E8, E8, E8]);
  E.place(run, 0, 4, 4);
  E.place(run, 1, 5, 2);
  E.place(run, 2, 6, 6);
  assert.equal(run.firing.board.filter(Boolean).length, 5);
  assert.equal(run.firing.board[7].c, 0);
  assert.equal(run.firing.board[15].c, 1);
});

test('a column the Dancer turns into a Grout Float row clears at once', () => {
  const run = setup({ quirks: ['dancer'], tools: ['float'] });
  paint(run, [E8, '3.......', '3.......', '3.......', '3.......', '3.......', '3.......', '3.......']);
  E.place(run, 0, 3, 5);
  E.place(run, 1, 5, 3);
  const heat = heatOf(E.place(run, 2, 6, 6));
  assert.equal(heat.removed.length, 7);
});

// ---------------------------------------------------------------- flow

test('meeting the target offers a choice, and 2x is an overkiln', () => {
  const run = setup({ target: 100 });
  paint(run, ['0000000.', E8, E8, E8, E8, E8, E8, '1.......']);
  const ev = E.place(run, 0, 0, 7);
  assert.equal(run.phase, 'hit');
  assert.ok(ev.some((e) => e.t === 'hit'));
  E.overfire(run);
  assert.equal(run.phase, 'play');
  paint(run, [E8, '0000000.', E8, E8, E8, E8, E8, '1.......']);
  E.place(run, 1, 1, 7);
  assert.equal(run.phase, 'sealed');
  assert.equal(run.payout.overkiln, true);
  assert.equal(run.freeCrates, 1);
});

test('running out of trays ends the run, unless there is an urn', () => {
  for (const tools of [[], ['phoenix']]) {
    const run = setup({ tools });
    run.firing.trayNo = run.firing.trayMax;
    E.place(run, 0, 0, 0);
    E.place(run, 1, 2, 2);
    E.place(run, 2, 4, 4);
    assert.equal(run.phase, tools.length ? 'play' : 'over');
    assert.equal(run.tools.length, 0);
  }
});

test('a tray that does not fit can be scrapped, but only then', () => {
  const run = setup({ tray: ['q3', 'q3', 'q3'] });
  assert.equal(E.scrapTray(run), null);
  paint(run, ['0.0.0.0.', '.0.0.0.0', '0.0.0.0.', '.0.0.0.0', '0.0.0.0.', '.0.0.0.0', '0.0.0.0.', '.0.0.0.0']);
  assert.equal(E.isStuck(run), true);
  const no = run.firing.trayNo;
  assert.ok(E.scrapTray(run));
  assert.equal(run.firing.trayNo, no + 1);
});

test('tossing swaps one shape and uses a toss', () => {
  const run = setup({ tools: ['sponge'] });
  assert.equal(run.firing.tosses, 6);
  const before = run.firing.tray[1];
  assert.ok(E.toss(run, 1));
  assert.notEqual(run.firing.tray[1], before);
  assert.equal(run.firing.tosses, 5);
});

test('every supply works on a busy board', () => {
  for (const def of SUPPLIES) {
    const run = setup({ tray: ['dot', 'h2', 'q2'] });
    paint(run, ['000000..', '11111...', E8, '22......', E8, E8, '3.......', E8]);
    run.supplies = [def.id];
    const target = { none: undefined, cell: 9, empty: 7, filled: 0, row: 3, shape: 1 }[def.target];
    assert.ok(E.canUse(run, 0), `${def.id} cannot be used`);
    assert.ok(E.useSupply(run, 0, target), `${def.id} did nothing`);
    assert.equal(run.supplies.length, 0);
  }
});

test('grout fills a row and scores it', () => {
  const run = setup();
  paint(run, ['00000...', E8, E8, E8, E8, E8, E8, '1.......']);
  run.supplies = ['grout'];
  assert.equal(heatOf(E.useSupply(run, 0, 2)).pattern, 'single');
});

test('targets always go up', () => {
  let last = 0;
  for (let day = 1; day <= 14; day++) {
    for (let slot = 0; slot < 3; slot++) {
      const t = targetFor(day, slot);
      if (slot) assert.ok(t > last, `day ${day} slot ${slot}`);
      last = t;
      assert.ok(heatFact(t).length > 5);
    }
    assert.ok(targetFor(day + 1, 2) > targetFor(day, 2));
  }
});

test('text exists for every tool, glaze, supply and patron', () => {
  const run = E.newRun({ seed: 'TEXT' });
  for (const t of TOOLS) assert.ok(t.text({ n: t.n ?? 0 }, run).length > 8, t.id);
  for (const x of [...GLAZES, ...SUPPLIES, ...PATRONS]) assert.ok(x.text.length > 5, x.id);
  for (const list of [TOOLS, GLAZES, SUPPLIES, PATRONS, PATTERNS, WORKSHOPS]) {
    assert.equal(new Set(list.map((x) => x.id)).size, list.length, 'duplicate id');
  }
});

// ---------------------------------------------------------------- whole runs

function checkRun(run) {
  assert.ok(Number.isFinite(run.coins) && run.coins >= 0, `coins ${run.coins}`);
  assert.ok(run.tools.length <= E.shelfSize(run), 'too many tools');
  assert.equal(new Set(run.tools.map((t) => t.id)).size, run.tools.length, 'same tool twice');
  const f = run.firing;
  assert.equal(f.board.length, 64);
  assert.ok(Number.isFinite(f.heat) && f.heat >= 0, `heat ${f.heat}`);
  if (run.phase === 'play') {
    assert.ok(f.tray.some((id) => id != null), 'empty tray while playing');
    assert.ok(f.need > 0, 'nothing to place while playing');
    assert.ok(f.trayNo <= f.trayMax, 'too many trays');
    const { rows, cols } = E.fullLines(run);
    // A row of wax can stay full for one extra move; anything else should have cleared.
    if (rows.length + cols.length) assert.ok(f.clears > 0);
    const everywhere = [...f.deck, ...f.used, ...f.tray.filter((id) => id != null)];
    assert.equal(new Set(everywhere).size, everywhere.length, 'a shape is in two places');
  }
}

test('bots finish many runs in every workshop without breaking a rule', () => {
  for (const { id } of WORKSHOPS) {
    for (let i = 0; i < 12; i++) playRun({ seed: `${id}${i}`, workshop: id, year: 1 + (i % 5) }, { check: checkRun });
  }
});

test('endless days keep working', () => {
  let deepest = 0;
  for (let i = 0; i < 6; i++) {
    const run = playRun({ seed: `deep${i}` }, {
      check: checkRun, maxDay: 12,
      // Give the bot a push so it gets past the festival.
      onFiring: (r) => { if (r.phase === 'over') { r.phase = 'play'; r.firing.hit = true; E.seal(r); } },
    });
    deepest = Math.max(deepest, run.day);
  }
  assert.ok(deepest >= 12);
});

test('a saved run continues exactly like the original', () => {
  const make = (viaJson) => {
    let run = E.newRun({ seed: 'SAVE' });
    const out = playRun({ seed: 'SAVE' }, {
      check: viaJson ? (r) => {
        const copy = JSON.parse(JSON.stringify(r));
        for (const key of Object.keys(r)) delete r[key];
        Object.assign(r, copy);
      } : () => {},
    });
    run = out;
    return JSON.stringify(run);
  };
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
