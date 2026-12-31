// Between the fights: coins, the shop, packs and gifts. Only what happens, nothing about how it looks.
//
// The shop has two cards on top, which can be swapped for new ones. One is a crown for the build the player has most of,
// until there are three of it: from then on it is anything, mostly a crown too. The other is a crown for a second build
// that goes with it, or a duo crown that belongs to both. That is what makes one run different from the next. Below them
// a Blockprint, the same for a whole stage until it is bought, and two packs of patterns, boosters, crowns or chaos
// boosters, in three sizes: a normal pack shows 3 cards and you pick 1, a Chunk shows 5 and you pick 1, a Cluster shows 5
// and you pick 2.
//
// `run.shop` is the shop that is open, and `run.gift` a choice the player still has to make: a crown to start with, the
// crown a boss leaves behind, or the cards of a pack. Both are kept with the run, so a page that is closed and opened
// again shows the same cards. What a player can't do answers 'poor', 'full', 'held' or 'no', and what they can 'ok'.
import { BUILDS, CROWNS, LIST, N, RARITY, buildsOf, fresh, has, heartsOf, shelfOf, useful } from './crowns.js';
import { BOOSTER, BOOSTERS, CARDS, CHAOS, HOLD_PRICE, PACK, PACKS, PACK_SIZE, PACK_SIZES, PATTERNS, PATTERN_PRICE, POWER, POWERS, POWER_COST, V, power, showOf, slotsOf } from './goods.js';
import { FIGHTS } from './bosses.js';
import { mapOf, rulesOf } from './maps.js';
import { pick, placeOf, roll, shuffled } from './rules.js';

export const REROLL = 2;                 // coins for new cards, and 1 more each time
/** How likely a card is a Brick, a Stack, a Tower or a Monument: in the first shops, later, and in packs. */
const LUCK = { early: [58, 34, 8, 0], late: [38, 38, 24, 0], pack: [34, 42, 22, 2], latepack: [22, 42, 31, 5] };
const LEAN = 0.6;                        // how often the first card of a pack belongs to a build the player already has
const ENOUGH = 3;                        // with this many crowns of one build, the shop stops looking for more of them
const DUO = 0.4;                         // how often a duo crown comes in the place of the second card, once there can be one
const TIES = 3;                          // how much more often the second build is one that has a duo with the first

// ---------------------------------------------------------------- prices

/** What something costs this player: a map or a token can make it dearer, and a Coupon Book a coin cheaper, but never free. */
export const priceOf = (run, base) => Math.max(1, base + (mapOf(run).markup || 0) + rulesOf(run).markup - (power(run, 'coupons') ? 1 : 0));
const cardPrice = (run, { kind, id }) => priceOf(run, kind === 'crown' ? RARITY[CROWNS[id].rar].price : kind === 'pattern' ? PATTERN_PRICE : BOOSTER[id].cost);
const packPrice = (run, { id, size }) => priceOf(run, PACK[id].cost + PACK_SIZE[size].extra);
export const powerPrice = (run) => priceOf(run, POWER_COST);
/** To keep a card for the next shop. */
export const holdPrice = (run) => priceOf(run, HOLD_PRICE);
/** A Window Shopper's first Reroll in every shop is free. */
export const rerollPrice = (run) => (power(run, 'window') && !run.shop.free ? 0 : priceOf(run, REROLL) + run.shop.rolls);
export const sellsFor = (id) => RARITY[CROWNS[id].rar].price / 2;
/** What is on the shelves costs what it would if the shop opened now: a Coupon Book works in the shop it is bought in. */
function reprice(run) {
  for (const o of [...run.shop.offers, run.hold]) if (o && !o.sold) o.price = cardPrice(run, o);
  for (const p of run.shop.packs) if (!p.sold) p.price = packPrice(run, p);
}

export const full = (run) => run.crowns.length >= shelfOf(run);
/** How many more of what a pack gives fit: crowns on the shelf, boosters in their slots. */
export const roomFor = (run, kind) => (kind === 'tiles' || kind === 'crown' ? shelfOf(run) - run.crowns.length : kind === 'patterns' || kind === 'pattern' ? Infinity : slotsOf(run) - run.boosters.length);

// ---------------------------------------------------------------- drawing cards

/** One of these, by its weight `w`. */
function weighted(run, list, w = (x) => x.w) {
  let left = roll(run) * list.reduce((s, x) => s + w(x), 0);
  return list.find((x) => (left -= w(x)) < 0) || list[list.length - 1];
}
/** A crown of a rarity picked by luck, that the player doesn't have and that isn't in `taken`. */
function find(run, luck, taken, lean = 0) {
  const all = LIST.filter((d) => !d.duo && !taken.has(d.id) && !run.crowns.some((me) => me.id === d.id) && useful(run, d.id));
  let left = roll(run) * luck.reduce((s, x) => s + x, 0);
  let rar = luck.findIndex((x) => (left -= x) < 0);
  while (!all.some((d) => d.rar === rar)) rar = (rar + 3) % 4; // none left of this kind: one rarity lower
  let pool = all.filter((d) => d.rar === rar);
  const mine = buildsOf(run).map(([b]) => b);
  if (roll(run) < lean) { const own = pool.filter((d) => mine.includes(d.build)); if (own.length) pool = own; }
  const { id } = pick(run, pool);
  taken.add(id);
  return id;
}
/** The build of most of a player's crowns: the one the shop has a card for. */
export const mainOf = (run) => buildsOf(run)[0]?.[0] || null;
/** The build that goes with it: the one with the second most crowns, or else a new one each time. Rather one that has a duo with the first. */
function mateOf(run) {
  const [[main] = [], [mate] = []] = buildsOf(run);
  return mate || weighted(run, Object.keys(BUILDS).filter((b) => b !== 'wild' && b !== main), (b) => (LIST.some((d) => d.duo?.includes(b) && d.duo.includes(main)) ? TIES : 1));
}
/** A duo crown for this shelf, or null. The more crowns there are of its builds, the more likely it is that one. */
function pair(run, not = new Set()) {
  const all = LIST.filter((d) => d.duo && !not.has(d.id) && useful(run, d.id));
  const many = Object.fromEntries(buildsOf(run));
  return all.length ? weighted(run, all, (d) => (many[d.duo[0]] + many[d.duo[1]]) ** 2).id : null;
}
/** A crown for this build, but never a Monument or a duo. One the shop has just shown only comes again if there is no other. Null if the player has them all. */
function match(run, build, luck, taken, before) {
  const all = LIST.filter((d) => d.build === build && !d.duo && d.rar < 3 && !taken.has(d.id) && !run.crowns.some((me) => me.id === d.id) && useful(run, d.id));
  const fresh = all.filter((d) => !before.has(d.id));
  const pool = fresh.length ? fresh : all;
  return pool.length ? weighted(run, pool, (d) => luck[d.rar] / pool.filter((x) => x.rar === d.rar).length).id : null;
}
/** A booster by its weight. Someone who has lost a heart comes across a Patch Kit more often. */
function booster(run, taken = new Set(), list = BOOSTERS) {
  const hurt = run.hearts < heartsOf(run);
  const { id } = weighted(run, list.filter((b) => !taken.has(b.id)), (b) => (b.id === 'patch' ? (hurt ? b.w * 2.5 : b.w / 3) : b.w));
  taken.add(id);
  return id;
}
/** Something on the top shelf, with its price. */
const offer = (run, kind, id, more = {}) => ({ kind, id, price: cardPrice(run, { kind, id }), sold: false, ...more });
const late = (run) => run.fights.slice(0, run.n + 1).some(({ id }) => FIGHTS[id].boss);
const shown = (run) => new Set([...run.shop.offers.filter((o) => o.kind === 'crown').map((o) => o.id), ...(run.hold?.kind === 'crown' ? [run.hold.id] : [])]);

/** A crown comes onto the shelf. */
function take(run, id) {
  run.crowns.push(fresh(id));
  if (id === 'teddy') run.hearts++;
}

// ---------------------------------------------------------------- gifts and packs

/** The first crown somebody picks is one of these: they pay for what the first steps have shown. */
const FIRST = ['megaphone', 'pickaxe', 'cherrypop'];
/** What a run starts with: one of three Bricks, each from another build, and on some maps boosters. `first`: the very first run. */
export function welcome(run, first = false) {
  const taken = new Set();
  for (let k = 0; k < (mapOf(run).boosters || 0); k++) run.boosters.push(booster(run, taken));
  const builds = shuffled(run, ['streak', 'bigpop', 'smash', 'brink', 'paint', 'juggle']).slice(0, 3);
  const cards = first ? shuffled(run, FIRST) : builds.map((b) => pick(run, LIST.filter((d) => d.build === b && d.rar === 0 && useful(run, d.id))).id);
  run.gift = { why: 'start', kind: 'tiles', size: 'normal', left: 1, took: 0, cards };
}
/** The first boss of a run leaves a Tower behind, and every one after it a Monument. */
export const prizeRar = (run) => (run.fights.slice(0, run.n).some(({ id }) => FIGHTS[id].boss) ? 3 : 2);
/**
 * The three crowns to pick from then: one of the player's best build, one of the build that goes with it, and one of
 * another, each the best that is still to be had. A duo comes in the place of the third, and from the second boss on it
 * always does, if there can be one. Lesser crowns fill the gaps, if there are any.
 */
function prizes(run) {
  const some = (rar) => shuffled(run, LIST.filter((d) => d.rar === rar && !d.duo && !run.crowns.some((me) => me.id === d.id) && useful(run, d.id)).map((d) => d.id));
  const all = [];
  for (let rar = prizeRar(run); rar >= 0; rar--) all.push(...some(rar));
  const got = [];
  const add = (id) => { if (id && got.length < 3 && !got.includes(id)) got.push(id); };
  const own = [mainOf(run), mateOf(run)];
  for (const build of own) add(all.find((id) => CROWNS[id].build === build));
  if (prizeRar(run) > 2 || roll(run) < DUO) add(pair(run));
  add(all.find((id) => !own.includes(CROWNS[id].build)));
  all.forEach(add);
  return shuffled(run, got);
}
/** What is in a pack. */
function cardsOf(run, { id, size }) {
  const show = showOf(run, size);
  const taken = new Set();
  const some = (fn) => Array.from({ length: show }, (_, n) => fn(n));
  if (id === 'tiles') { const had = shown(run); const luck = late(run) ? LUCK.latepack : LUCK.pack; return some((n) => find(run, luck, had, n ? 0 : LEAN)); }
  if (id === 'patterns') return some(() => { const p = weighted(run, PATTERNS.filter((x) => !taken.has(x.id))); taken.add(p.id); return p.id; });
  return some(() => booster(run, taken, id === 'chaos' ? CHAOS : BOOSTERS));
}

/** Takes a card of the gift or the pack that is open: `{ kind, id, done }`. Null if there is no room for it. */
export function choose(run, k) {
  const { gift } = run;
  const id = gift?.cards[k];
  if (!id || roomFor(run, gift.kind) <= 0) return null;
  if (gift.kind === 'tiles') take(run, id);
  else if (gift.kind === 'patterns') run.patterns[id]++;
  else run.boosters.push(id);
  gift.cards.splice(k, 1);
  gift.left--;
  gift.took++;
  const done = gift.left <= 0 || !gift.cards.length;
  if (done) run.gift = null;
  return { kind: gift.kind, id, done };
}
/** Leaves the cards of a pack, or what a boss left. A run can't start without a crown. */
export function pass(run) {
  if (!run.gift || run.gift.why === 'start') return null;
  run.gift = null;
  return true;
}

// ---------------------------------------------------------------- after a fight

/** Pays for the fight just won, hatches eggs and opens the shop: `{ rows: [{ what, coins }], total, hatched }`. */
export function settle(run) {
  if (run.fight?.phase !== 'won' || run.shop || run.n + 1 >= run.fights.length) return null;
  const { id, swaps, prize } = run.fight;
  const { boss } = FIGHTS[id];
  const rows = [{ what: boss ? 'Boss reward' : 'Level reward', coins: prize }];
  if (swaps) rows.push({ what: `${swaps} swap${swaps === 1 ? '' : 's'} left`, coins: swaps });
  if (power(run, 'payday')) rows.push({ what: POWER.payday.name, coins: V.payday });
  const pays = (id, coins) => { if (coins && has(run, id)) { rows.push({ what: CROWNS[id].name, coins, id }); run.crowns.find((me) => me.id === id).n++; } };
  pays('tipjar', N.tips);
  pays('tophat', Math.min(N.hatTop, Math.floor(run.coins / N.hat)));
  const total = rows.reduce((s, r) => s + r.coins, 0);
  run.coins += total;
  let hatched = null;
  const egg = run.crowns.findIndex((me) => me.id === 'egg');
  if (egg >= 0 && ++run.crowns[egg].n >= N.egg) {
    hatched = { k: egg, id: find(run, [0, 0, 1, 0], new Set()) };
    run.crowns[egg] = fresh(hatched.id);
  }
  // A boss that has been beaten leaves its crown: it is open from now on, and waits in the shop.
  if (boss && run.locked) run.locked = run.locked.filter((x) => CROWNS[x]?.boss !== id);
  if (boss) run.gift = { why: 'boss', kind: 'tiles', size: 'normal', left: 1, took: 0, cards: prizes(run) };
  open(run);
  return { rows, total, hatched };
}
function open(run) {
  run.shop = { no: run.n, offers: [], packs: [], rolls: 0, free: false, belt: null };
  if (power(run, 'belt')) belt(run);
  if (!run.ticket || FIGHTS[run.fight.id].boss) print(run);
  stock(run);
  const kinds = PACKS.slice();
  for (let i = 0; i < 2; i++) {
    // The first shop of a run always has a plain Booster Pack, so the booster slots get used early on.
    const def = i || run.n ? weighted(run, kinds) : PACK.boosters;
    kinds.splice(kinds.indexOf(def), 1);
    const pack = { id: def.id, size: i || run.n ? weighted(run, PACK_SIZES).id : 'normal' };
    run.shop.packs.push({ ...pack, price: packPrice(run, pack), sold: false });
  }
}
/** A Booster Belt's free booster, if there is room for it. */
function belt(run) {
  if (roomFor(run, 'booster') <= 0) return;
  run.shop.belt = booster(run);
  run.boosters.push(run.shop.belt);
}
/** A new Blockprint for the shop: one this run doesn't have, and that the shop hasn't shown before. */
function print(run) {
  const left = run.fights.length - 1 - run.n;
  const pool = POWERS.filter((p) => !power(run, p.id) && !run.shown.includes(p.id) && !(p.id === 'payday' && left < 4));
  if (!pool.length) { run.ticket = null; return; }
  const { id } = weighted(run, pool);
  run.shown.push(id);
  run.ticket = { id, sold: false };
}
/** The cards on the top shelf. A card that was kept in the last shop is there again. */
function stock(run) {
  const { shop } = run;
  const before = new Set(shop.offers.map((o) => o.id));
  shop.offers = shop.offers.filter((o) => o.held && !o.sold);
  if (run.hold) {
    if (run.hold.kind !== 'crown' || !run.crowns.some((me) => me.id === run.hold.id)) shop.offers.push(offer(run, run.hold.kind, run.hold.id, { held: true }));
    run.hold = null;
  }
  const want = 2 + (power(run, 'window') ? 1 : 0);
  const left = shop.rolls || shop.free ? null : LIST.find((d) => d.boss === run.fight.id && !shown(run).has(d.id) && !run.crowns.some((me) => me.id === d.id) && useful(run, d.id));
  if (left) shop.offers.push(offer(run, 'crown', left.id));
  // The first card is for the player's build, as long as there is something to get for it. The crown of a boss comes in
  // its place. The second is for the build that goes with it.
  const [[main, many] = [null, 0]] = buildsOf(run);
  if (!left) card(run, before, many < ENOUGH ? main : null);
  const duo = roll(run) < DUO && pair(run, new Set([...before, ...shown(run)]));
  if (duo) shop.offers.push(offer(run, 'crown', duo)); else card(run, before, mateOf(run), true);
  if (want > 2) card(run, before);
}
/** One more card for the top shelf. Never two the same, and never a crown the player already has. `build`: it is a crown for this one, if there is one left. `mate`: that is the build that goes with theirs. */
function card(run, before = new Set(), build = null, mate = false) {
  const { offers } = run.shop;
  const luck = late(run) ? LUCK.late : LUCK.early;
  const mine = build && match(run, build, luck, shown(run), before);
  const taken = new Set([...offers.map((o) => o.id), ...before]);
  const kind = mine ? 'crown' : weighted(run, CARDS).id;
  const id = mine || (kind === 'crown' ? find(run, luck, new Set([...taken, ...shown(run)]))
    : kind === 'pattern' ? weighted(run, PATTERNS.filter((p) => !taken.has(p.id))).id : booster(run, taken));
  offers.push(offer(run, kind, id, mate && mine ? { mate: true } : {}));
}

// ---------------------------------------------------------------- buying and selling

const pay = (run, coins) => { run.coins -= coins; };
/** Buys a card of the top shelf. A crown goes on the shelf, a booster in a slot, and a pattern goes up a level at once. */
export function buyCard(run, i) {
  const o = run.shop?.offers[i];
  if (!o || o.sold || run.gift) return 'no';
  if (run.coins < o.price) return 'poor';
  if (roomFor(run, o.kind) <= 0) return 'full';
  if (o.kind === 'crown' && run.crowns.some((me) => me.id === o.id)) return 'no';
  pay(run, o.price);
  o.sold = true;
  if (o.kind === 'crown') take(run, o.id);
  else if (o.kind === 'pattern') run.patterns[o.id]++;
  else run.boosters.push(o.id);
  return 'ok';
}
/** Buys the Blockprint. It counts from now on, for the whole run, and never comes again. */
export function buyPower(run) {
  const { ticket } = run;
  if (!run.shop || !ticket || ticket.sold || run.gift || power(run, ticket.id)) return 'no';
  if (run.coins < powerPrice(run)) return 'poor';
  pay(run, powerPrice(run));
  ticket.sold = true;
  run.powers[ticket.id] = true;
  if (ticket.id === 'belt') belt(run);
  if (ticket.id === 'allup') for (const { id } of PATTERNS) run.patterns[id]++;
  if (ticket.id === 'window') card(run);
  if (ticket.id === 'coupons') reprice(run);
  return 'ok';
}
/** Buys a pack: its cards are a gift to choose from. It opens with a full shelf too, as crowns can be sold over it. */
export function buyPack(run, i) {
  const p = run.shop?.packs[i];
  if (!p || p.sold || run.gift) return 'no';
  if (run.coins < p.price) return 'poor';
  pay(run, p.price);
  p.sold = true;
  run.gift = { why: 'pack', kind: p.id, size: p.size, left: PACK_SIZE[p.size].take, took: 0, cards: cardsOf(run, p) };
  run.stats.packs++;
  return 'ok';
}
/** New cards for the top shelf. One that was kept from the last shop stays. */
export function reroll(run) {
  if (!run.shop || run.gift) return 'no';
  const cost = rerollPrice(run);
  if (run.coins < cost) return 'poor';
  pay(run, cost);
  if (cost) run.shop.rolls++; else run.shop.free = true;
  stock(run);
  return 'ok';
}
/** Keeps a card for the next shop. One at a time. */
export function holdCard(run, i) {
  const o = run.shop?.offers[i];
  if (!o || o.sold || o.held || run.gift) return 'no';
  if (run.hold) return 'held';
  if (run.coins < holdPrice(run)) return 'poor';
  pay(run, holdPrice(run));
  run.hold = { kind: o.kind, id: o.id, price: o.price };
  o.sold = true;
  return 'ok';
}
/** Sells a crown for half its price: what it paid, or 0. */
export function sell(run, k) {
  const me = (run.shop || run.gift) && run.crowns[k];
  if (!me) return 0;
  run.crowns.splice(k, 1);
  run.hearts = Math.min(run.hearts, heartsOf(run));
  run.coins += sellsFor(me.id);
  return sellsFor(me.id);
}
/** Sells a booster, for a coin. */
export function sellBooster(run, k) {
  if (!(run.shop || run.gift) || !run.boosters[k]) return 0;
  run.boosters.splice(k, 1);
  run.coins++;
  return 1;
}
/** Moves a crown to another place on the shelf. */
export function shift(run, from, to) {
  if (!run.crowns[from] || to < 0 || to >= run.crowns.length) return null;
  run.crowns.splice(to, 0, ...run.crowns.splice(from, 1));
  return true;
}
/** What a fight pays, before swaps and crowns: a Taxman's prize gets smaller during the fight. */
export const prizeOf = (run) => run.fight?.prize ?? placeOf(run).coins;
