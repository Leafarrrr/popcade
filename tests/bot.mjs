// A bot that plays whole runs through the public engine API. It is used to balance the
// numbers and to shake out crashes. It has two skill levels:
//   casual  looks one block ahead, like a quick player
//   careful plans the whole tray
import * as E from '../js/engine.js';
import { SHAPES } from '../js/shapes.js';
import { BOOSTER, LAST_STAGE, MIN_BAG, STAR_TIMES, patternFor } from '../js/content.js';

/** Against the clock, each thing the bot does takes a player about this long to think and do. */
export const STEP_MS = 3000;
import { TILE } from '../js/tiles.js';

// How much the bot likes each crown: by rarity, less for crowns whose trick it never uses (it
// never looks at a Periscope or buys Block Packs), and more for crowns in a build it already has,
// the way a player builds around what they hold. Rough on purpose.
const BY_TIER = [4, 5.5, 7, 9];
const ADJUST = {
  periscope: -3, antfarm: -3, bulldozer: -3, cubby: -3, timemachine: -6, hermit: -3, collector: -2, garagesale: -2,
  shredder: -1, raffle: -1, swapmeet: -1, tweezers: -1, egg: -1, wishbone: 1, puppet: -1,
};
export function likeOf(run, id) {
  const def = TILE[id];
  if (!def) return 0;
  // A player who buys on a whim: each run likes each crown a random amount.
  if (style.random) return 1 + ([...`${run.seed}:${id}`].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 800) / 100;
  const others = run.tiles.filter((t) => t.id !== id && !t.lent).map((t) => TILE[t.id]);
  const mine = new Set(others.flatMap((d) => (d.helps ? [...d.builds, d.helps] : d.builds)));
  const every = others.some((d) => d.every);
  const shared = (def.helps ? [...def.builds, def.helps] : def.builds).filter((b) => every || mine.has(b)).length;
  return BY_TIER[def.tier] + (ADJUST[id] || 0) + style.focus * Math.min(2, shared) + (def.every ? 0.5 * others.length : 0);
}
/** What the shops showed the bot and what it took, by crown: for the balance report. */
export const seen = {};
const saw = (id, took) => { const row = (seen[id] ||= { shown: 0, took: 0 }); if (took) row.took++; else row.shown++; };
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
// Squares a champion has closed count as filled too.
const toRows = (run) => toBits(here.walls.length, [...run.level.board.map((cell, i) => (cell ? i : -1)).filter((i) => i >= 0), ...E.champBlocked(run)]).map((row, r) => row | here.walls[r]);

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
// `focus`: how much a crown in a build the bot already has is worth over its rarity. `crowns`: false
// for a bot that never keeps one, to see how far plain good play gets. `random`: picks crowns on a whim.
export const style = { setup: 1, greed: 3, focus: 1.5, crowns: true, random: false };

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
export function playLevel(run, { careful = false, check = () => {}, stepMs = STEP_MS } = {}) {
  let guard = 0;
  while (run.phase === 'play' || run.phase === 'hit') {
    if (++guard > 900) throw new Error('this level never ends');
    if (run.level?.clock && run.phase === 'play') {
      E.tick(run, stepMs);
      if (run.phase !== 'play') { check(run); continue; }
    }
    if (run.phase === 'hit') {
      // Push for the bonus when there is plenty of time left.
      const spare = run.level.trayMax - run.level.trayNo;
      (spare >= 4 ? E.keepGoing : E.cashIn)(run);
      check(run);
      continue;
    }
    useGoodBooster(run);
    if (run.phase !== 'play') { check(run); continue; }
    if (tapCrowns(run)) { check(run); continue; }
    const move = plan(run, careful) || anyFit(run);
    if (!move) {
      if (tryRescue(run)) { check(run); continue; }
      if (!E.isStuck(run)) {
        // Only the Fidget Spinner gets here: some turn of a block fits.
        const slots = run.level.tray.map((id, s) => s).filter((s) => E.canPlay(run, s));
        const slot = slots[guard % slots.length];
        if (!E.rotate(run, slot) && E.swapWay(run, slot)) E.swap(run, slot);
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

/** A Steamroller lets big blocks go over a square, which the bit board above does not know. */
function anyFit(run) {
  const f = run.level;
  const { h, w } = E.mapOf(run);
  for (let slot = 0; slot < f.tray.length; slot++) {
    if (!E.canPlay(run, slot)) continue;
    const shape = SHAPES[E.pieceOf(run, f.tray[slot]).shape];
    for (let r = 0; r + shape.h <= h; r++) for (let c = 0; c + shape.w <= w; c++) if (E.fits(run, shape, r, c)) return { slot, r, c };
  }
  return null;
}

const tapOf = (run, id) => run.tiles.find((t) => t.id === id && E.canTap(run, t.uid));

/** The crowns the bot knows how to tap during a level. */
function tapCrowns(run) {
  const f = run.level;
  const volcano = tapOf(run, 'volcano');
  if (volcano && f.waiting >= 2) return !!E.tapTile(run, volcano.uid);
  const brush = tapOf(run, 'brush');
  if (brush) {
    // Paint a block the color the bag has most of.
    const counts = [0, 1, 2, 3, 4].map((k) => run.bag.filter((p) => p.color === k).length);
    const color = counts.indexOf(Math.max(...counts));
    const slot = f.tray.findIndex((id, s) => E.canPlay(run, s) && E.pieceOf(run, id).color !== color);
    if (slot >= 0) return !!E.tapTile(run, brush.uid, { slot, color });
  }
  // The bosses' crowns.
  const glove = tapOf(run, 'whiteglove');
  if (glove) {
    const slot = f.tray.findIndex((id, s) => E.canPlay(run, s));
    if (slot >= 0 && E.tapTile(run, glove.uid, slot)) return true;
  }
  const loot = tapOf(run, 'lootbag');
  if (loot && f.board.filter(Boolean).length * 2 > E.mapOf(run).cells.length) {
    const counts = [0, 1, 2, 3, 4].map((k) => f.board.filter((t) => t && t.c === k && !t.k).length);
    const color = counts.indexOf(Math.max(...counts));
    if (counts[color] && E.tapTile(run, loot.uid, color)) return true;
  }
  const balloon = tapOf(run, 'paintballoon');
  if (balloon) {
    const counts = [0, 1, 2, 3, 4].map((k) => run.bag.filter((p) => p.color === k).length);
    const color = counts.indexOf(Math.max(...counts));
    const slot = f.tray.findIndex((id) => id != null && E.pieceOf(run, id).color !== color);
    if (slot >= 0 && E.tapTile(run, balloon.uid, { slot, color })) return true;
  }
  const top = tapOf(run, 'top');
  if (top && f.trayNo % 3 === 0 && E.tapTile(run, top.uid)) return true;
  return false;
}

function tryRescue(run) {
  const f = run.level;
  const slots = f.tray.map((id, s) => s).filter((s) => E.canPlay(run, s));
  const size = (s) => SHAPES[E.pieceOf(run, f.tray[s]).shape].size;
  const big = slots.length ? slots.reduce((a, b) => (size(b) > size(a) ? b : a)) : -1;
  if (big >= 0 && E.swapWay(run, big)) return !!E.swap(run, big);
  const tweezers = tapOf(run, 'tweezers');
  if (tweezers && big >= 0) return !!E.tapTile(run, tweezers.uid, big);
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
      // An Eraser and a Trash Monster take the smallest blocks they can: those build the fewest lines. The others go
      // on the first block they can.
      const size = (s) => SHAPES[E.pieceOf(run, run.level.tray[s]).shape].size;
      const slots = run.level.tray.map((id, s) => s).filter((s) => E.canUse(run, i, s)).sort((a, b) => size(a) - size(b));
      const slot = def.id === 'monster' ? slots.slice(0, E.bites(run)) : def.id === 'eraser' ? slots[0] ?? -1 : run.level.tray.findIndex((id, s) => E.canPlay(run, s));
      if ((Array.isArray(slot) ? slot.length : slot >= 0) && E.useBooster(run, i, slot)) return;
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
  // The first shop and every Block King open with a gift to pick from.
  if (run.pack) { takePack(run); check(run); }
  for (const o of run.shop.offers) if (E.cardKind(o) === 'tile' && !o.held) saw(o.id);
  for (let round = 0; round < 6; round++) {
    let bought = false;
    // Cards first: the best crown we can afford, making room by selling a weaker one. A pattern
    // card is always worth it, an effect goes on the first block offered, a booster if it fits.
    const like = (o) => (E.cardKind(o) === 'tile' ? likeOf(run, o.id) : { pattern: 7, effect: 5, booster: 3 }[E.cardKind(o)]);
    const offers = run.shop.offers.map((o, i) => ({ ...o, i })).filter((o) => !o.sold && o.price <= run.coins && (style.crowns || E.cardKind(o) !== 'tile')).sort((a, b) => like(b) - like(a));
    for (const o of offers) {
      if (E.cardKind(o) === 'tile' && run.tiles.length >= E.shelfSize(run)) {
        const worst = run.tiles.reduce((a, b) => (likeOf(run, b.id) < likeOf(run, a.id) ? b : a));
        if (likeOf(run, worst.id) + 1 >= likeOf(run, o.id)) continue;
        E.sellTile(run, worst.uid);
      }
      if (E.buyCard(run, o.i) === 'ok') {
        if (E.cardKind(o) === 'tile') saw(o.id, true);
        check(run);
        if (run.pack) takePack(run);
        bought = true;
        check(run);
      }
    }
    // Keep a crown we like but can't pay for yet.
    const dream = run.shop.offers.map((o, i) => ({ ...o, i })).find((o) => !o.sold && E.cardKind(o) === 'tile' && o.price > run.coins && likeOf(run, o.id) >= 7);
    if (style.crowns && dream && !run.hold && E.holdCard(run, dream.i) === 'ok') check(run);
    // Swap Meet: trade the crown the bot likes least.
    const meet = run.tiles.length > 1 && run.tiles.reduce((a, b) => (likeOf(run, b.id) < likeOf(run, a.id) ? b : a));
    if (meet && E.canTrade(run, meet.uid)) { E.tradeTile(run, meet.uid); check(run); }
    // A free smash with a Paper Shredder: the smallest block goes.
    if (E.smashPrice(run) === 0 && run.bag.length > MIN_BAG + 4) {
      const small = run.bag.reduce((a, b) => (SHAPES[b.shape].size < SHAPES[a.shape].size ? b : a));
      if (E.smash(run, small.id) === 'ok') check(run);
    }
    const vending = tapOf(run, 'vending');
    if (vending && run.coins >= 12) { E.tapTile(run, vending.uid); check(run); }
    // A blockprint costs as much as two tiles, so first get a few of those.
    if (run.offer && !run.offer.sold && run.tiles.length >= 3 && POWER_LIKES[run.offer.id] >= 5 && E.buyPower(run) === 'ok') { bought = true; check(run); }
    run.shop.packs.forEach((pack, i) => {
      if (pack.sold || run.coins - pack.price < (run.tiles.length < 4 ? 4 : 0) || pack.id === 'blocks' || (!style.crowns && pack.id === 'tiles')) return;
      // A booster pack opens with full slots too, but the bot only buys one it has room for.
      if ((pack.id === 'boosters' || pack.id === 'chaos') && E.roomFor(run, pack.id) <= 0) return;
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
  // Multipliers work best at the right end of the shelf, and a crown that copies goes just left
  // of one of them.
  const isTimes = (t) => /\[x:/.test(TILE[t.id].text(t, run));
  const copies = run.tiles.filter((t) => TILE[t.id].copies);
  const rest = run.tiles.filter((t) => !TILE[t.id].copies).sort((a, b) => isTimes(a) - isTimes(b));
  copies.forEach((t, k) => rest.splice(Math.max(0, rest.length - 1 - 2 * k), 0, t));
  run.tiles.splice(0, run.tiles.length, ...rest);
  E.leaveShop(run);
  check(run);
}

/** Takes the best of what is in the pack, as many times as the pack allows. */
function takePack(run) {
  const rank = {
    double: 5, cross: 5, triple: 6, single: 4, quad: 3, megapop: 2, glitter: 6, zap: 5, gem: 4, lucky: 3, rainbow: 2, jelly: 1,
    doubleup: 7, spare: 6, filler: 5, patch: 5, wand: 4, hammer: 3, fresh: 3, eraser: 3, copycat: 2, paint: 0,
    gravity: 7, devil: 6, jackpot: 6, dynamite: 6, overtime: 5, midas: 5, sacrifice: 4, coinflip: 4, shrink: 3, blackhole: 3, monster: 3,
  };
  for (let guard = 0; run.pack && guard < 6; guard++) {
    const { kind, options } = run.pack;
    if (kind === 'tiles' && !style.crowns) {
      // A bot that keeps no crowns sells any it must take.
      if (!E.skipPack(run)) E.pickPack(run, 0);
      if (!run.pack) for (const t of [...run.tiles]) E.sellTile(run, t.uid);
      continue;
    }
    const value = (x) => (kind === 'tiles' ? likeOf(run, x) : rank[x] ?? 0);
    const best = kind === 'blocks' || run.pack.effect ? 0 : options.reduce((b, x, k) => (value(x) > value(options[b]) ? k : b), 0);
    if (kind === 'tiles') options.forEach((x, k) => saw(x, k === best));
    // A full shelf: sell the weakest crown if the best one here is clearly better.
    if (kind === 'tiles' && !run.pack.wish && run.tiles.length >= E.shelfSize(run)) {
      const worst = run.tiles.reduce((a, b) => (likeOf(run, b.id) < likeOf(run, a.id) ? b : a));
      if (likeOf(run, worst.id) + 1 < value(options[best])) E.sellTile(run, worst.uid);
    }
    if (!E.pickPack(run, best)) E.skipPack(run);
  }
}

/** Plays one run to the last boss, or until it is lost. */
export function playRun(opts = {}, { careful = false, check = () => {}, maxStage = LAST_STAGE, onLevel = null, stepMs = STEP_MS } = {}) {
  const run = E.newRun(opts);
  while (run.phase !== 'over') {
    if (run.phase === 'ready') {
      E.light(run);
      check(run);
      playLevel(run, { careful, check, stepMs });
      if (onLevel) onLevel(run);
    } else if (run.phase === 'cleared') E.collect(run);
    else if (run.phase === 'victory') {
      if (maxStage <= LAST_STAGE) break;
      E.goEndless(run);
    } else if (run.phase === 'shop') {
      if (run.stage > maxStage) break;
      shop(run, check);
    } else throw new Error(`unknown phase ${run.phase}`);
    check(run);
  }
  return run;
}
