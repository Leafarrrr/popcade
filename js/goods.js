// What the shop sells besides crowns: Blockprints, patterns, boosters, and the packs some of it comes in. Nothing
// here multiplies for good.
//
// In a text, [p:…] are points, [x:…] a combo or a share, [g:…] coins and [k:…] the words that matter most.

import { mapOf } from './maps.js';

const byId = (list) => Object.fromEntries(list.map((x) => [x.id, x]));

// ---------------------------------------------------------------- Blockprints: they last the whole run

export const POWER_COST = 8;
/** The numbers of the Blockprints, in one place. */
export const V = { swaps: 1, heavy: 1, turbo: 3, keeper: 2, payday: 3, wait: 1, cards: 1 };
/** Each one can be had once in a run, and the shop never shows the same one twice. */
export const POWERS = [
  { id: 'extratray', name: 'Extra Tray', w: 9, text: 'Every attack waits [k:1 tray longer].' },
  { id: 'swapper', name: 'Swap Shop', w: 9, text: `[k:+${V.swaps} swap] every fight.` },
  { id: 'shelf', name: 'Longer Shelf', w: 8, text: 'Room for [k:1 more crown].' },
  { id: 'belt', name: 'Booster Belt', w: 8, text: 'Room for [k:1 more booster], and a [g:free] one in every shop, starting now.' },
  { id: 'heavy', name: 'Heavy Hitter', w: 9, text: 'Blocks of [k:4 squares] get a hammer too: they crush the stones they land on.' },
  { id: 'turbo', name: 'Turbo', w: 9, text: `Your combo is always [x:×${V.turbo / 10} higher]: ×1 becomes ×${(10 + V.turbo) / 10}.` },
  { id: 'keeper', name: 'Combo Keeper', w: 9, text: `Your combo lasts [k:${V.keeper} more blocks] without a pop.` },
  { id: 'allup', name: 'Level Up', w: 9, text: 'Every pattern goes up [k:1 level].' },
  { id: 'payday', name: 'Payday', w: 8, text: `Earn [g:${V.payday} extra coins] after every fight.` },
  { id: 'window', name: 'Window Shopper', w: 7, text: 'The shop and its packs show [k:1 more card], and the first Reroll is [g:free].' },
  { id: 'coupons', name: 'Coupon Book', w: 8, text: 'Everything in the shop costs [g:1 coin less], starting right now.' },
];
export const POWER = byId(POWERS);
/** What a Blockprint does in this run. On a map with small blocks no other blocks have a hammer. */
export const powerText = (run, id) => (mapOf(run).bag === 'small' ? POWER[id].text.replace(' hammer too', ' hammer') : POWER[id].text);

// ---------------------------------------------------------------- patterns: how many lines go at once

export const PATTERNS = [
  { id: 'single', name: 'Single', hint: '1 line', up: 25, w: 20 },
  { id: 'double', name: 'Double', hint: '2 rows or 2 columns', up: 80, w: 16 },
  { id: 'cross', name: 'Cross', hint: '1 row and 1 column', up: 80, w: 16 },
  { id: 'triple', name: 'Triple', hint: '3 lines at once', up: 150, w: 14 },
  { id: 'quad', name: 'Quad', hint: '4 lines at once', up: 250, w: 8 },
  { id: 'megapop', name: 'Megapop', hint: '5 or more lines at once', up: 400, w: 5 },
];
export const PATTERN = byId(PATTERNS);
export const PATTERN_PRICE = 4;
/** The pattern of a pop of `n` lines. `both`: rows and columns. */
export const patternOf = (n, both) => (n <= 1 ? 'single' : n === 2 ? (both ? 'cross' : 'double') : n === 3 ? 'triple' : n === 4 ? 'quad' : 'megapop');
/** A run's patterns at the start: all on level 1, where they add nothing yet. */
export const levelOne = () => Object.fromEntries(PATTERNS.map((p) => [p.id, 1]));

// ---------------------------------------------------------------- boosters: one use each

/** The numbers of the boosters, in one place. */
export const B = { hole: 10, coin: 3, jackpot: 10, stones: 5, devil: 2, rest: 3, longer: 4, midas: 3 };
// `aim`: what the player picks. 'none', 'cell' (any spot), 'empty', 'filled' or 'block' (one of the tray).
export const BOOSTERS = [
  { id: 'hammer', name: 'Hammer', cost: 3, w: 12, aim: 'cell', ask: 'Tap where to smash.', text: 'Smash everything in a [k:3×3] area, stones too. No points.' },
  { id: 'fresh', name: 'New Tray', cost: 3, w: 12, aim: 'none', text: 'Trade your [k:whole tray] for new blocks.' },
  { id: 'doubleup', name: 'Double Up', cost: 3, w: 12, aim: 'none', text: 'Your next pop pays [x:double].' },
  { id: 'patch', name: 'Patch Kit', cost: 4, w: 12, aim: 'none', text: 'Get [k:a lost heart] back.' },
  { id: 'spare', name: 'Spare Tray', cost: 4, w: 10, aim: 'none', text: 'Calls off the [k:next attack].' },
  { id: 'filler', name: 'Plug', cost: 3, w: 12, aim: 'empty', ask: 'Tap an empty spot to fill it.', text: 'Fill [k:any one spot] on the board.' },
  { id: 'paint', name: 'Paint Bucket', cost: 3, w: 9, aim: 'filled', ask: 'Tap a square. Everything takes its color.', text: 'Everything on the board, [k:stones too], turns into squares of [k:one color].' },
  { id: 'copycat', name: 'Copycat', cost: 3, w: 8, aim: 'block', ask: 'Tap a block to copy.', text: 'Your whole tray turns into [k:copies] of one of its blocks.' },
  { id: 'wand', name: 'Magic Wand', cost: 4, w: 9, aim: 'none', text: 'Pops your [k:fullest line], gaps and all.' },
  { id: 'eraser', name: 'Eraser', cost: 3, w: 9, aim: 'filled', ask: 'Tap a square to rub out its color.', text: 'Rub out all squares of [k:one color]. No points.' },
];
// Chaos boosters: only from Chaos Packs. Wilder than the others, and some bite back.
export const CHAOS = [
  { id: 'coinflip', name: 'Coin Flip', cost: 4, w: 12, aim: 'none', text: `Flip a coin. Heads: you win a [x:third of the bar]. Tails: you lose a [x:third] of it.` },
  { id: 'blackhole', name: 'Black Hole', cost: 4, w: 10, aim: 'cell', reach: 5, ask: 'Tap where it opens.', text: `Swallows a [k:5×5] area, for [p:${B.hole} points] a square. A [k:stone] is left in the middle.` },
  { id: 'gravity', name: 'Gravity', cost: 4, w: 9, aim: 'none', text: 'Everything on the board [k:falls] to the bottom. Full lines pop and pay.' },
  { id: 'jackpot', name: 'Jackpot', cost: 4, w: 11, aim: 'none', text: `Win [g:${B.jackpot} coins], but [k:${B.stones} stones] land on the board.` },
  { id: 'devil', name: 'Devil’s Deal', cost: 4, w: 6, aim: 'none', text: `All your patterns go up [k:${B.devil} levels], but it costs you [k:a heart].` },
  { id: 'shrink', name: 'Shrink Ray', cost: 4, w: 10, aim: 'none', text: 'Every block in your tray shrinks to [k:one square].' },
  { id: 'sacrifice', name: 'Sacrifice', cost: 4, w: 6, aim: 'none', text: 'Lose a [k:random crown], and get a random [k:Tower] crown in its place.' },
  { id: 'overtime', name: 'Overtime', cost: 4, w: 10, aim: 'none', text: `No attacks for [k:${B.rest} trays], but you lose a [x:quarter of the bar].` },
  { id: 'midas', name: 'Midas Touch', cost: 4, w: 8, aim: 'none', text: `Your next pop pays [g:${B.midas} coins] a line, but [k:no points].` },
  { id: 'dynamite', name: 'Dynamite', cost: 4, w: 10, aim: 'cell', ask: 'Tap where the dynamite goes.', text: 'Blows up a whole [k:row and column], stones too. They pay as 2 lines, but your [k:combo ends].' },
  { id: 'monster', name: 'Trash Monster', cost: 4, w: 9, aim: 'none', text: 'Eats [k:every stone] on the board. Still hungry, it eats your [k:biggest block] too.' },
];
export const CHAOS_IDS = new Set(CHAOS.map((c) => c.id));
export const BOOSTER = byId([...BOOSTERS, ...CHAOS]);
/** The ones that can make room when nothing fits. */
export const RESCUE = new Set(['hammer', 'fresh', 'wand', 'eraser', 'blackhole', 'shrink', 'dynamite', 'monster']);
/** How many boosters fit beside the crowns. */
export const SLOTS = 2;

// ---------------------------------------------------------------- packs

// In a text, {take} and {show} become the numbers of the pack's size, and {one|two} picks the words.
export const PACKS = [
  { id: 'patterns', name: 'Pattern Pack', cost: 4, w: 24, text: 'Pick {take} of {show} patterns to level up.' },
  { id: 'boosters', name: 'Booster Pack', cost: 3, w: 24, text: 'Pick {take} of {show} boosters. {It waits in a slot|They wait in the slots} beside your crowns until you use {it|them}.' },
  { id: 'tiles', name: 'Crown Pack', cost: 6, w: 26, text: 'Pick {take} of {show} crowns for your shelf. Now and then one is a [k:Monument].' },
  { id: 'chaos', name: 'Chaos Pack', cost: 4, w: 16, text: 'Pick {take} of {show} chaos boosters: wild powers, and some of them bite back.' },
];
export const PACK = byId(PACKS);
export const PACK_SIZES = [
  { id: 'normal', name: '', show: 3, take: 1, extra: 0, w: 62 },
  { id: 'chunk', name: 'Chunk', show: 5, take: 1, extra: 2, w: 26 },
  { id: 'cluster', name: 'Cluster', show: 5, take: 2, extra: 4, w: 12 },
];
export const PACK_SIZE = byId(PACK_SIZES);
export const packName = (id, size = 'normal') => `${PACK_SIZE[size].name} ${PACK[id].name}`.trim();
/** How many cards a pack shows this run. */
export const showOf = (run, size = 'normal') => PACK_SIZE[size].show + (power(run, 'window') ? V.cards : 0);
export function packText(run, id, size = 'normal') {
  const { take } = PACK_SIZE[size];
  return PACK[id].text.replace('{take}', take).replace('{show}', showOf(run, size)).replace(/\{([^|}]*)\|([^}]*)\}/g, (_, one, two) => (take > 1 ? two : one));
}

// ---------------------------------------------------------------- the cards on the top shelf

export const CARDS = [{ id: 'crown', w: 76 }, { id: 'pattern', w: 13 }, { id: 'booster', w: 11 }];
export const HOLD_PRICE = 1; // to keep a card for the next shop

/** Does this run have this Blockprint? */
export const power = (run, id) => !!run.powers?.[id];
export const slotsOf = (run) => SLOTS + (power(run, 'belt') ? 1 : 0);
