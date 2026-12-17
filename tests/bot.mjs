// A bot that plays whole runs through the public engine API. It is used to balance the
// numbers and to shake out crashes. It has two skill levels:
//   casual  looks one block ahead, like a quick player
//   careful plans the whole tray
import * as E from '../js/engine.js';
import { SHAPES } from '../js/shapes.js';
import { BOOSTER, STAR_TIMES, TILE, patternFor } from '../js/content.js';

// How much the bot likes each tile and superpower. Rough on purpose.
const LIKES = {
  bubblewrap: 5, megaphone: 7, cherrypop: 6, lemonpop: 3, limepop: 5, berrypop: 6, grapepop: 6, straw: 5, boomerang: 5,
  marbles: 4, yoyo: 3, sparkler: 6, tipjar: 5, piggy: 4, detector: 4, train: 4, soda: 5, scoops: 5, pinwheel: 5, balloon: 6,
  cat: 6, trampoline: 8, lunchbox: 6, disco: 6, roller: 7, record: 6, backpack: 6, beanstalk: 5, jackbox: 8, alarm: 7,
  glowstick: 8, claw: 8, recycler: 4, trophy: 6, pinball: 5, wagon: 6, parachute: 5, camera: 5, wrecker: 6, comic: 5, coaster: 4,
  spinner: 6, robot: 8, magnet: 8, champ: 8, rocket: 9, kaleido: 8, pinata: 6, popcorn: 8,
};
const POWER_LIKES = { extratray: 8, turbo: 9, shelf: 8, heavy: 7, allup: 8, keeper: 5, payday: 5, coupons: 4, window: 4, swapper: 5, belt: 4 };

const POP = Array.from({ length: 256 }, (_, n) => n.toString(2).replace(/0/g, '').length);

// The board as one number per row, with a bit for every filled space. Whatever is not part of
// the board counts as filled, so the same sums work on a board of any shape.
const toBits = (h, cells) => {
  const rows = new Array(h).fill(0);
  for (const i of cells) rows[i >> 3] |= 1 << (i & 7);
  return rows;
};
const ground = new Map();
/** The walls around a map's board, its star spaces, and where two spaces touch. */
function groundOf(map) {
  if (!ground.has(map.id)) {
    const walls = toBits(map.h, map.cells).map((row) => ~row & 255);
    ground.set(map.id, {
      walls, stars: toBits(map.h, map.stars),
      noCols: walls.reduce((all, row) => all & row, 255),
      across: walls.map((row) => 254 & ~(row | (row << 1))),
      down: walls.map((row, r) => 255 & ~(row | (walls[r - 1] ?? 255))),
    });
  }
  return ground.get(map.id);
}
let here = null;       // the board the bot is thinking about
const toRows = (run) => toBits(here.walls.length, run.level.board.map((cell, i) => (cell ? i : -1)).filter((i) => i >= 0)).map((row, r) => row | here.walls[r]);

const masks = {};
for (const s of Object.values(SHAPES)) {
  masks[s.id] = s.rows.map((line) => [...line].reduce((m, ch, c) => (ch === '#' ? m | (1 << c) : m), 0));
}

function spots(rows, id) {
  const { h, w } = SHAPES[id];
  const mask = masks[id];
  const out = [];
  for (let r = 0; r + h <= rows.length; r++) {
    for (let c = 0; c + w <= 8; c++) {
      let ok = true;
      for (let y = 0; y < h; y++) if (rows[r + y] & (mask[y] << c)) { ok = false; break; }
      if (ok) out.push([r, c]);
    }
  }
  return out;
}

// With a Super Magnet, a row with one gap counts as full.
let rowNeeds = 8;

function drop(rows, id, r, c) {
  const next = rows.slice();
  masks[id].forEach((m, y) => { next[r + y] |= m << c; });
  const { walls, stars, noCols } = here;
  let colsFull = 255 & ~noCols;
  for (const row of next) colsFull &= row;
  let [nRows, squares, onStars] = [0, 0, 0];
  const nCols = POP[colsFull];
  for (let y = 0; y < next.length; y++) {
    const full = POP[next[y]] >= rowNeeds;
    if (full) nRows++;
    const gone = (full ? 255 : colsFull) & ~walls[y];
    squares += POP[gone];
    onStars += POP[gone & stars[y]];
    next[y] = (next[y] & ~gone) | walls[y];
  }
  return { rows: next, nRows, nCols, squares, onStars };
}

/** How hard the bot works to line up several lines at once. */
export const style = { setup: 1, greed: 3 };

/** Lower is tidier: filled squares, ragged edges and trapped gaps all cost. */
function mess(rows) {
  let filled = 0;
  let edges = 0;
  let traps = 0;
  let nearly = 0;
  for (let k = 0; k < 8; k++) {
    if (here.noCols & (1 << k)) continue;
    let gaps = 0;
    for (const row of rows) gaps += (~row >> k) & 1;
    nearly += Math.max(0, 4 - gaps);
  }
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    filled += POP[row];
    nearly += Math.max(0, POP[row] - 4);
    edges += POP[(row ^ (row << 1)) & here.across[r]] + (r ? POP[(row ^ rows[r - 1]) & here.down[r]] : 0);
    const up = r ? rows[r - 1] : 255;
    const down = r < rows.length - 1 ? rows[r + 1] : 255;
    const left = ((row << 1) | 1) & 255;
    const right = (row >> 1) | 128;
    const gaps = ~row & 255;
    traps += POP[gaps & up & down & left & right] * 3 + POP[gaps & up & down & left] + POP[gaps & up & down & right] + POP[gaps & left & right & up] + POP[gaps & left & right & down];
  }
  return filled * 0.55 + edges * 0.55 + traps * 1.6 - nearly * style.setup;
}

/** Rough worth of a clear, on the same scale as mess(). */
function worth(run, { nRows, nCols, squares, onStars }, combo) {
  const p = patternFor(nRows, nCols);
  if (!p) return 0;
  const lv = run.patterns[p.id] - 1;
  const points = p.points + p.upPoints * lv + squares * 6 + 30;
  const boost = p.boost + p.upBoost * lv + combo + 5;
  return (points * boost * STAR_TIMES ** onStars) / Math.max(120, run.level.goal / 14) * style.greed;
}

/** The move the bot would make now, or null when nothing fits. */
export function plan(run, careful) {
  rowNeeds = E.hasTile(run, 'magnet') ? 7 : 8;
  const f = run.level;
  here = groundOf(E.mapOf(run));
  const start = toRows(run);
  const slots = f.tray.map((id, slot) => ({ id, slot })).filter(({ id, slot }) => id != null && E.canPlay(run, slot));
  const shapeOf = (id) => E.pieceOf(run, id).shape;

  if (!careful || E.hasQuirk(run, 'peekaboo')) {
    let best = null;
    for (const { id, slot } of slots) {
      for (const [r, c] of spots(start, shapeOf(id))) {
        const d = drop(start, shapeOf(id), r, c);
        // Place awkward blocks first, while there is room.
        const v = worth(run, d, f.combo) - mess(d.rows) + SHAPES[shapeOf(id)].size * 0.4;
        if (!best || v > best.v) best = { v, slot, r, c };
      }
    }
    return best;
  }

  let beam = [{ rows: start, v: 0, left: slots, combo: f.combo, first: null }];
  const need = Math.min(f.need, slots.length);
  let last = null;
  for (let step = 0; step < need; step++) {
    const next = [];
    for (const b of beam) {
      for (const s of b.left) {
        const id = shapeOf(s.id);
        for (const [r, c] of spots(b.rows, id)) {
          const d = drop(b.rows, id, r, c);
          const won = worth(run, d, b.combo);
          next.push({
            rows: d.rows, v: b.v + won, rank: b.v + won - mess(d.rows),
            left: b.left.filter((x) => x !== s), combo: b.combo + (d.nRows + d.nCols ? 1 : 0),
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
export function playLevel(run, { careful = false, check = () => {} } = {}) {
  let guard = 0;
  while (run.phase === 'play' || run.phase === 'hit') {
    if (++guard > 900) throw new Error('this level never ends');
    if (run.phase === 'hit') {
      // Push for the bonus when there is plenty of time left.
      const spare = run.level.trayMax - run.level.trayNo;
      (spare >= 4 ? E.keepGoing : E.cashIn)(run);
      check(run);
      continue;
    }
    useGoodBooster(run);
    if (run.phase !== 'play') { check(run); continue; }
    const move = plan(run, careful);
    if (!move) {
      if (tryRescue(run)) { check(run); continue; }
      if (!E.isStuck(run)) {
        // Only the Fidget Spinner gets here: some turn of a block fits.
        const slots = run.level.tray.map((id, s) => s).filter((s) => E.canPlay(run, s));
        const slot = slots[guard % slots.length];
        if (!E.rotate(run, slot) && run.level.swaps > 0) E.swap(run, slot);
        check(run);
        continue;
      }
      E.scrapTray(run);
      check(run);
      continue;
    }
    if (!E.place(run, move.slot, move.r, move.c)) throw new Error('the bot made an illegal move');
    check(run);
  }
}

function tryRescue(run) {
  const f = run.level;
  const slots = f.tray.map((id, s) => s).filter((s) => E.canPlay(run, s));
  if (f.swaps > 0 && slots.length) {
    const size = (s) => SHAPES[E.pieceOf(run, f.tray[s]).shape].size;
    return !!E.swap(run, slots.reduce((a, b) => (size(b) > size(a) ? b : a)));
  }
  const i = run.boosters.findIndex((id) => ['fresh', 'hammer', 'shrink', 'blackhole'].includes(id) && E.canUse(run, run.boosters.indexOf(id)));
  const { cells } = E.mapOf(run);
  const middle = cells[Math.floor(cells.length * 0.43)];
  if (i >= 0) return !!E.useBooster(run, i, BOOSTER[run.boosters[i]].target === 'cell' ? middle : undefined);
  return false;
}

/** When the bot plays a chaos booster. Rough, but it gets every one of them used in some run. */
function chaosNow(run, id) {
  const f = run.level;
  const left = f.trayMax - f.trayNo;
  switch (id) {
    case 'jackpot': return left >= 3;
    case 'overtime': return !f.hit && left <= 2 && f.score < f.goal * 0.8;
    case 'coinflip': return !f.hit && f.score > f.goal * 0.6;
    case 'midas': return f.board.filter((cell) => cell && cell.c >= 0 && !cell.g && !cell.k).length >= 12;
    case 'gravity': case 'devil': case 'sacrifice': return true;
    default: return false;
  }
}

/** Dynamite goes where its row and column have the most squares. */
function dynamiteSpot(run, i) {
  const { cells } = E.mapOf(run);
  let best = -1;
  let most = 7;
  for (const k of cells) {
    const n = E.reachOf(run, i, k).filter((x) => run.level.board[x]).length;
    if (n > most) { most = n; best = k; }
  }
  return best;
}

function useGoodBooster(run) {
  here = groundOf(E.mapOf(run));
  for (let i = 0; i < run.boosters.length; i++) {
    const def = BOOSTER[run.boosters[i]];
    if (def.id === 'doubleup' || (def.id === 'spare' && run.level.trayNo === run.level.trayMax)) {
      if (E.useBooster(run, i)) return;
    }
    if (def.target === 'none' && chaosNow(run, def.id) && E.canUse(run, i)) {
      if (E.useBooster(run, i)) return;
    }
    if (def.id === 'dynamite') {
      const spot = dynamiteSpot(run, i);
      if (spot >= 0 && E.useBooster(run, i, spot)) return;
    }
    if (def.target === 'shape' && E.canUse(run, i)) {
      const slot = run.level.tray.findIndex((id, s) => E.canPlay(run, s));
      if (slot >= 0 && E.useBooster(run, i, slot)) return;
    }
    if (def.id === 'patch' || def.id === 'filler') {
      const rows = toRows(run);
      const r = rows.findIndex((row) => POP[row] >= (def.id === 'filler' ? 7 : 5) && POP[row] < 8);
      if (r >= 0) {
        const gap = [0, 1, 2, 3, 4, 5, 6, 7].find((c) => !(rows[r] & (1 << c)));
        if (E.useBooster(run, i, r * 8 + gap)) return;
      }
    }
  }
}

/** Spends coins in the shop, then leaves. */
export function shop(run, check = () => {}) {
  for (let round = 0; round < 6; round++) {
    let bought = false;
    // Cards first: the best tile we can afford, making room by selling a weaker one. A pattern
    // card is always worth it, an effect goes on the first block offered, a booster if it fits.
    const like = (o) => (E.cardKind(o) === 'tile' ? LIKES[o.id] : { pattern: 7, effect: 5, booster: 3 }[E.cardKind(o)]);
    const offers = run.shop.offers.map((o, i) => ({ ...o, i })).filter((o) => !o.sold && o.price <= run.coins).sort((a, b) => like(b) - like(a));
    for (const o of offers) {
      if (E.cardKind(o) === 'tile' && run.tiles.length >= E.shelfSize(run)) {
        const worst = run.tiles.reduce((a, b) => (LIKES[b.id] < LIKES[a.id] ? b : a));
        if (LIKES[worst.id] + 1 >= LIKES[o.id]) continue;
        E.sellTile(run, worst.uid);
      }
      if (E.buyCard(run, o.i) === 'ok') {
        check(run);
        if (run.pack) E.pickPack(run, 0);
        bought = true;
        check(run);
      }
    }
    // A superpower costs as much as two tiles, so first get a few of those.
    if (run.offer && !run.offer.sold && run.tiles.length >= 3 && POWER_LIKES[run.offer.id] >= 5 && E.buyPower(run) === 'ok') { bought = true; check(run); }
    run.shop.packs.forEach((pack, i) => {
      if (pack.sold || run.coins - pack.price < (run.tiles.length < 4 ? 4 : 0) || pack.id === 'blocks') return;
      if (E.openPack(run, i) !== 'ok') return;
      check(run);
      takePack(run);
      bought = true;
      check(run);
    });
    if (!bought && run.coins >= E.rerollPrice(run) + 7) E.reroll(run);
    else if (!bought) break;
    check(run);
  }
  // Multipliers work best at the right end of the shelf.
  const isTimes = (t) => /\[x:/.test(TILE[t.id].text(t, run));
  run.tiles.sort((a, b) => isTimes(a) - isTimes(b));
  E.leaveShop(run);
  check(run);
}

/** Takes the best of what is in the pack, as many times as the pack allows. */
function takePack(run) {
  const rank = {
    ...LIKES,
    double: 5, cross: 5, triple: 6, single: 4, quad: 3, megapop: 2, glitter: 6, zap: 5, gem: 4, lucky: 3, rainbow: 2, jelly: 1,
    doubleup: 7, spare: 6, filler: 5, patch: 5, wand: 4, hammer: 3, fresh: 3, copycat: 2, paint: 0,
    gravity: 7, devil: 6, jackpot: 6, dynamite: 6, overtime: 5, midas: 5, sacrifice: 4, coinflip: 4, shrink: 3, blackhole: 3,
  };
  for (let guard = 0; run.pack && guard < 6; guard++) {
    const { kind, options } = run.pack;
    const best = kind === 'blocks' || run.pack.effect ? 0 : options.reduce((b, x, k) => ((rank[x] ?? 0) > (rank[options[b]] ?? 0) ? k : b), 0);
    if (!E.pickPack(run, best)) E.skipPack(run);
  }
}

/** Plays one run to the last boss, or until it is lost. */
export function playRun(opts = {}, { careful = false, check = () => {}, maxStage = 7, onLevel = null } = {}) {
  const run = E.newRun(opts);
  while (run.phase !== 'over') {
    if (run.phase === 'ready') {
      E.light(run);
      check(run);
      playLevel(run, { careful, check });
      if (onLevel) onLevel(run);
    } else if (run.phase === 'cleared') E.collect(run);
    else if (run.phase === 'victory') {
      if (maxStage <= 7) break;
      E.goEndless(run);
    } else if (run.phase === 'shop') {
      if (run.stage > maxStage) break;
      shop(run, check);
    } else throw new Error(`unknown phase ${run.phase}`);
    check(run);
  }
  return run;
}
