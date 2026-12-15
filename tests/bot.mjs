// A bot that plays whole runs through the public engine API. It is used to balance the
// numbers and to shake out crashes. It has two skill levels:
//   casual  looks one shape ahead, like a quick player
//   careful plans the whole tray
import * as E from '../js/engine.js';
import { SHAPES } from '../js/shapes.js';
import { PATTERN, SUPPLY, TOOL, patternFor } from '../js/content.js';

// How much the bot likes each tool. Rough on purpose.
const LIKES = {
  mallet: 5, bellows: 7, cobaltjar: 6, saffronjar: 3, tomatojar: 6, jadejar: 5, ruler: 5, setsquare: 5,
  tweezers: 4, sponge: 3, candle: 6, tipjar: 5, pig: 4, magpie: 4, edger: 4, slip: 5, twinstamp: 5, spacer: 5,
  teacup: 6, cat: 6, cone: 8, rack: 6, sampler: 8, broadbrush: 7, patina: 6, straw: 6, ivy: 5, shopbell: 8,
  rooster: 7, lantern: 8, shovel: 8, scrapbin: 4, stamp: 6, weights: 5, sidetable: 6, hoist: 5, coat: 5,
  roller: 6, almanac: 5, flue: 4, wheel: 6, apprentice: 8, float: 8, god: 8, twinkiln: 9, mirror: 8, phoenix: 6, eternal: 8,
};

const POP = Array.from({ length: 256 }, (_, n) => n.toString(2).replace(/0/g, '').length);

const toRows = (board) => {
  const rows = new Array(8).fill(0);
  board.forEach((cell, i) => { if (cell) rows[i >> 3] |= 1 << (i & 7); });
  return rows;
};

const masks = {};
for (const s of Object.values(SHAPES)) {
  masks[s.id] = s.rows.map((line) => [...line].reduce((m, ch, c) => (ch === '#' ? m | (1 << c) : m), 0));
}

function spots(rows, id) {
  const { h, w } = SHAPES[id];
  const mask = masks[id];
  const out = [];
  for (let r = 0; r + h <= 8; r++) {
    for (let c = 0; c + w <= 8; c++) {
      let ok = true;
      for (let y = 0; y < h; y++) if (rows[r + y] & (mask[y] << c)) { ok = false; break; }
      if (ok) out.push([r, c]);
    }
  }
  return out;
}

// With a Grout Float, a row with one gap counts as full.
let rowNeeds = 8;

function drop(rows, id, r, c) {
  const next = rows.slice();
  masks[id].forEach((m, y) => { next[r + y] |= m << c; });
  let colsFull = 255;
  for (const row of next) colsFull &= row;
  let nRows = 0;
  const full = next.map((row) => POP[row] >= rowNeeds);
  const nCols = POP[colsFull];
  for (let y = 0; y < 8; y++) {
    if (full[y]) { next[y] = 0; nRows++; } else next[y] &= ~colsFull;
  }
  return { rows: next, nRows, nCols };
}

// How hard the bot works to line up several lines at once. Tests can change it.
export const style = { setup: 1, greed: 3, keep: null };

/** Lower is tidier: filled cells, ragged edges and trapped gaps all cost. */
function mess(rows) {
  let filled = 0;
  let edges = 0;
  let traps = 0;
  let nearly = 0;
  for (let k = 0; k < 8; k++) {
    let col = 0;
    for (let r = 0; r < 8; r++) col += (rows[r] >> k) & 1;
    if (col >= 5) nearly += col - 4;
    if (POP[rows[k]] >= 5) nearly += POP[rows[k]] - 4;
  }
  for (let r = 0; r < 8; r++) {
    const row = rows[r];
    filled += POP[row];
    edges += POP[(row ^ (row << 1)) & 254] + (r ? POP[row ^ rows[r - 1]] : 0);
    const up = r ? rows[r - 1] : 255;
    const down = r < 7 ? rows[r + 1] : 255;
    const left = ((row << 1) | 1) & 255;
    const right = (row >> 1) | 128;
    const gaps = ~row & 255;
    traps += POP[gaps & up & down & left & right] * 3 + POP[gaps & up & down & left] + POP[gaps & up & down & right] + POP[gaps & left & right & up] + POP[gaps & left & right & down];
  }
  return filled * 0.55 + edges * 0.55 + traps * 1.6 - nearly * style.setup;
}

/** Rough worth of a clear, on the same scale as mess(). */
function worth(run, nRows, nCols, streak) {
  const p = patternFor(nRows, nCols);
  if (!p) return 0;
  const lv = run.patterns[p.id] - 1;
  const tiles = (nRows + nCols) * 8 - nRows * nCols;
  const clay = p.clay + p.upClay * lv + tiles * 6 + 30;
  const fire = p.fire + p.upFire * lv + streak + 5;
  return (clay * fire) / Math.max(120, run.firing.target / 14) * style.greed;
}

/** The move the bot would make now, or null when nothing fits. */
export function plan(run, careful) {
  rowNeeds = E.hasTool(run, 'float') ? 7 : 8;
  const f = run.firing;
  const start = toRows(f.board);
  const slots = f.tray.map((id, slot) => ({ id, slot })).filter(({ id, slot }) => id != null && E.canPlay(run, slot));
  const masked = E.hasQuirk(run, 'masked');
  const shapeOf = (id) => E.pieceOf(run, id).shape;

  if (!careful || masked) {
    let best = null;
    for (const { id, slot } of slots) {
      for (const [r, c] of spots(start, shapeOf(id))) {
        const d = drop(start, shapeOf(id), r, c);
        // Place awkward shapes first, while there is room.
        const v = worth(run, d.nRows, d.nCols, f.streak) - mess(d.rows) + SHAPES[shapeOf(id)].size * 0.4;
        if (!best || v > best.v) best = { v, slot, r, c };
      }
    }
    return best;
  }

  let beam = [{ rows: start, v: 0, left: slots, streak: f.streak, first: null }];
  const need = Math.min(f.need, slots.length);
  let last = null;
  for (let step = 0; step < need; step++) {
    const next = [];
    for (const b of beam) {
      for (const s of b.left) {
        const id = shapeOf(s.id);
        for (const [r, c] of spots(b.rows, id)) {
          const d = drop(b.rows, id, r, c);
          const won = worth(run, d.nRows, d.nCols, b.streak);
          next.push({
            rows: d.rows, v: b.v + won, rank: b.v + won - mess(d.rows),
            left: b.left.filter((x) => x !== s), streak: b.streak + (d.nRows + d.nCols ? 1 : 0),
            first: b.first || { slot: s.slot, r, c },
          });
        }
      }
    }
    if (!next.length) break;
    next.sort((a, b) => b.rank - a.rank);
    const seen = new Set();
    beam = [];
    for (const n of next) {
      const key = n.rows.join() + n.left.length;
      if (seen.has(key)) continue;
      seen.add(key);
      beam.push(n);
      if (beam.length === 8) break;
    }
    [last] = beam;
  }
  return last && last.first;
}

/** Plays from 'play' until the phase changes. Calls check(run) after every action. */
export function playFiring(run, { careful = false, check = () => {}, log = null } = {}) {
  let guard = 0;
  while (run.phase === 'play' || run.phase === 'hit') {
    if (++guard > 900) throw new Error('firing never ends');
    if (run.phase === 'hit') {
      // Push for the bonus when there is plenty of time left.
      const spare = run.firing.trayMax - run.firing.trayNo;
      (spare >= 4 ? E.overfire : E.seal)(run);
      check(run);
      continue;
    }
    useGoodSupply(run);
    if (run.phase !== 'play') { check(run); continue; }
    const move = plan(run, careful);
    if (!move) {
      if (tryRescue(run)) { check(run); continue; }
      if (!E.isStuck(run)) {
        // Only the Potter's Wheel gets here: some turn of a shape fits.
        const slot = run.firing.tray.findIndex((id, s) => id != null && E.canPlay(run, s));
        const slots = run.firing.tray.map((id, s) => s).filter((s) => E.canPlay(run, s));
        const pickSlot = slots[guard % slots.length] ?? slot;
        if (!E.rotate(run, pickSlot) && run.firing.tosses > 0) E.toss(run, pickSlot);
        check(run);
        continue;
      }
      E.scrapTray(run);
      check(run);
      continue;
    }
    const ok = E.place(run, move.slot, move.r, move.c);
    if (!ok) throw new Error('bot made an illegal move');
    if (log) log(run, ok);
    check(run);
  }
}

function tryRescue(run) {
  const f = run.firing;
  const slots = f.tray.map((id, s) => s).filter((s) => E.canPlay(run, s));
  if (f.tosses > 0 && slots.length) {
    const biggest = slots.reduce((a, b) => (SHAPES[E.pieceOf(run, f.tray[b]).shape].size > SHAPES[E.pieceOf(run, f.tray[a]).shape].size ? b : a));
    return !!E.toss(run, biggest);
  }
  const i = run.supplies.findIndex((id) => id === 'fresh' || id === 'hammer');
  if (i >= 0) return !!E.useSupply(run, i, run.supplies[i] === 'hammer' ? 27 : undefined);
  return false;
}

function useGoodSupply(run) {
  for (let i = 0; i < run.supplies.length; i++) {
    const def = SUPPLY[run.supplies[i]];
    if (def.id === 'kindling' || (def.id === 'spare' && run.firing.trayNo === run.firing.trayMax)) {
      if (E.useSupply(run, i)) return;
    }
    if (def.target === 'shape' && E.canUse(run, i)) {
      const slot = run.firing.tray.findIndex((id, s) => E.canPlay(run, s));
      if (slot >= 0 && E.useSupply(run, i, slot)) return;
    }
    if (def.id === 'grout' || def.id === 'chip') {
      const rows = toRows(run.firing.board);
      const r = rows.findIndex((row) => POP[row] >= (def.id === 'chip' ? 7 : 5) && POP[row] < 8);
      if (r >= 0) {
        const gap = [0, 1, 2, 3, 4, 5, 6, 7].find((c) => !(rows[r] & (1 << c)));
        if (E.useSupply(run, i, r * 8 + gap)) return;
      }
    }
  }
}

/** Spends coins in the market, then leaves. */
export function shop(run, check = () => {}) {
  for (let round = 0; round < 6; round++) {
    let bought = false;
    // Tools first: best one we can afford, swapping out a weaker one if the shelf is full.
    const offers = run.market.offers.map((o, i) => ({ ...o, i })).filter((o) => o.kind === 'tool' && !o.sold && o.price <= run.coins).sort((a, b) => LIKES[b.id] - LIKES[a.id]);
    for (const o of offers) {
      if (run.tools.length >= E.shelfSize(run)) {
        const spare = run.tools.filter((t) => t.id !== style.keep);
        const worst = spare.reduce((a, b) => (LIKES[b.id] < LIKES[a.id] ? b : a));
        if (LIKES[worst.id] + 1 >= LIKES[o.id]) continue;
        E.sellTool(run, worst.uid);
      }
      if (E.buy(run, o.i) === 'ok') { bought = true; check(run); }
    }
    run.market.crates.forEach((crate, i) => {
      if (crate.sold || run.coins - E.crateCost(run, i) < (run.tools.length < 4 ? 4 : 0)) return;
      if (crate.id === 'shapes' && E.crateCost(run, i) > 0) return;
      if (E.openCrate(run, i) !== 'ok') return;
      check(run);
      takeCrate(run);
      bought = true;
      check(run);
    });
    const s = run.market.offers.findIndex((o) => o.kind === 'supply' && !o.sold);
    if (s >= 0 && run.coins >= run.market.offers[s].price + 6) E.buy(run, s);
    if (!bought && run.coins >= E.rerollPrice(run) + 7) E.reroll(run);
    else if (!bought) break;
    check(run);
  }
  // Multipliers work best at the right end of the shelf.
  const isTimes = (t) => /\[x:/.test(TOOL[t.id].text(t, run));
  run.tools.sort((a, b) => isTimes(a) - isTimes(b));
  E.leaveMarket(run);
  check(run);
}

function takeCrate(run) {
  const { kind, options } = run.crate;
  let i = 0;
  if (kind === 'patterns') {
    const rank = { double: 5, cross: 5, triple: 6, single: 4, quad: 3, inferno: 2 };
    i = options.reduce((b, x, k) => (rank[x] > rank[options[b]] ? k : b), 0);
  } else if (kind === 'tools') {
    i = options.reduce((b, x, k) => (LIKES[x] > LIKES[options[b]] ? k : b), 0);
  } else if (kind === 'glaze') {
    const rank = { crackle: 6, ember: 5, stone: 4, gold: 3, pearl: 2, wax: 1 };
    E.pickCrate(run, options.reduce((b, x, k) => (rank[x] > rank[options[b]] ? k : b), 0));
    i = 0;
  }
  E.pickCrate(run, i);
}

/** Plays one run to the end of the festival, or until it is lost. */
export function playRun(opts = {}, { careful = false, check = () => {}, log = null, maxDay = 7, onFiring = null } = {}) {
  const run = E.newRun(opts);
  while (run.phase !== 'over') {
    if (run.phase === 'ready') {
      E.light(run);
      check(run);
      playFiring(run, { careful, check, log });
      if (onFiring) onFiring(run);
    } else if (run.phase === 'sealed') {
      E.collect(run);
    } else if (run.phase === 'victory') {
      if (maxDay <= 7) break;
      E.keepFiring(run);
    } else if (run.phase === 'gift') {
      const rank = { racks: 8, draft: 9, hooks: 8, dense: 6, guild: 8, haggle: 4, stall: 4, purse: 5, patience: 5, bins: 4, apron: 3 };
      E.takeGift(run, run.gift.reduce((b, x, k) => (rank[x] > rank[run.gift[b]] ? k : b), 0));
    } else if (run.phase === 'market') {
      if (run.day > maxDay) break;
      shop(run, check);
    } else throw new Error(`unknown phase ${run.phase}`);
    check(run);
  }
  return run;
}

export { PATTERN };
