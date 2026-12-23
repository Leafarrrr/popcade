// Everything in the game that is data rather than rules: the numbers to tune live here.
//
// Words: a block is made of squares, a crown sits on your shelf and does something every time
// you clear a line (crowns are called tiles in the code, their old name). Points x Boost = score.
//
// Text markup used in descriptions:
//   [p:..] points   [b:..] boost   [x:..] boost multiplier   [g:..] coins   [k:..] keyword

// The version of the game, shown faintly in the settings. sw.js and package.json say the same.
export const GAME_VERSION = '2.14.0';

import { CHAMPS } from './champs.js';

const byId = (list) => Object.fromEntries(list.map((x) => [x.id, x]));

export const COLORS = ['Red', 'Yellow', 'Green', 'Blue', 'Purple'];
export const [RED, YELLOW, GREEN, BLUE, PURPLE] = [0, 1, 2, 3, 4];
export const ALL_COLORS = [0, 1, 2, 3, 4];

export const SQUARE_POINTS = 5;
export const BASE_TRAYS = 8;
export const BASE_SWAPS = 3;
export const BASE_SHELF = 5;
export const BASE_POCKETS = 2;
export const COMBO_GRACE = 2;      // misses in a row a combo survives
export const MIN_BAG = 12;
export const STAR_TIMES = 1.2;       // what a square popped on a star space does to the Boost
export const LAST_STAGE = 6;        // a run is won at 6-3 (it was 7-3 before 2.13)
export const ROUND_PAY = [5, 5, 8];
export const POWER_COST = 8;

/** Levels are numbered like an arcade: stage 3, round 2 is "3-2". The third round is a boss. */
export const levelName = (stage, round) => `${stage}-${round + 1}`;

// ---------------------------------------------------------------- goals

// One more than LAST_STAGE: the first endless stage keeps the goal stage 7 had.
const STAGE_GOAL = [800, 1950, 4000, 7600, 13800, 24000, 40000];
const ROUND_GOAL = [1, 1.4, 1.9];

/** `difficulty` is the number of the token the run is played with. */
export function goalFor(stage, round, difficulty = 1) {
  let base;
  if (stage <= STAGE_GOAL.length) base = STAGE_GOAL[stage - 1];
  else {
    // Past the last boss it gets wild: each stage grows faster than the one before.
    const n = stage - STAGE_GOAL.length;
    base = STAGE_GOAL[STAGE_GOAL.length - 1] * Math.pow(2.1 + n * 0.25, n);
  }
  const raw = base * ROUND_GOAL[round] * (1 + tokenSum(difficulty, 'goal'));
  const step = Math.pow(10, Math.max(1, Math.floor(Math.log10(raw)) - 1));
  return Math.round(raw / step) * step;
}

// ---------------------------------------------------------------- patterns

export const PATTERNS = [
  { id: 'single', name: 'Single', hint: '1 line', points: 20, boost: 2, upPoints: 15, upBoost: 1, w: 10 },
  { id: 'double', name: 'Double', hint: '2 rows or 2 columns', points: 40, boost: 5, upPoints: 20, upBoost: 2, w: 10 },
  { id: 'cross', name: 'Cross', hint: '1 row and 1 column', points: 50, boost: 6, upPoints: 25, upBoost: 2, w: 10 },
  { id: 'triple', name: 'Triple', hint: '3 lines at once', points: 80, boost: 10, upPoints: 35, upBoost: 3, w: 9 },
  { id: 'quad', name: 'Quad', hint: '4 lines at once', points: 130, boost: 16, upPoints: 50, upBoost: 4, w: 5 },
  { id: 'megapop', name: 'Megapop', hint: '5 or more lines at once', points: 200, boost: 25, upPoints: 80, upBoost: 6, w: 3 },
];
export const PATTERN = byId(PATTERNS);

export function patternFor(rows, cols) {
  const lines = rows + cols;
  if (lines <= 0) return null;
  if (lines === 1) return PATTERN.single;
  if (lines === 2) return rows === 1 ? PATTERN.cross : PATTERN.double;
  if (lines === 3) return PATTERN.triple;
  if (lines === 4) return PATTERN.quad;
  return PATTERN.megapop;
}

// ---------------------------------------------------------------- effects a block can have

// `cost`: the price of the effect as a card in the shop.
export const EFFECTS = [
  { id: 'gem', name: 'Gem', w: 26, cost: 3, text: 'Each square gives [p:+15 Points].' },
  { id: 'zap', name: 'Zap', w: 24, cost: 3, text: 'Each square gives [b:+2 Boost].' },
  { id: 'lucky', name: 'Lucky', w: 18, cost: 3, text: 'Each square has a 1 in 3 chance to pay [g:1 coin].' },
  { id: 'jelly', name: 'Jelly', w: 14, cost: 4, text: 'Squares bounce back the first time they pop, and still score.' },
  { id: 'rainbow', name: 'Rainbow', w: 10, cost: 4, text: 'Squares count as [k:every color] and give [p:+5 Points].' },
  { id: 'glitter', name: 'Glitter', w: 8, cost: 5, text: 'Each square gives [x:\u00d71.2 Boost].' },
];
export const EFFECT = byId(EFFECTS);

// The crowns are in tiles.js.

export function fmtTimes(n) {
  return String(Math.round(n * 100) / 100);
}

// ---------------------------------------------------------------- boosters (single use)

// target: what the player has to pick. 'none', 'cell', 'empty', 'filled', 'row' or 'shape'.
export const BOOSTERS = [
  { id: 'hammer', name: 'Hammer', cost: 3, w: 12, target: 'cell', ask: 'Tap where to smash a 3\u00d73 hole.', text: 'Smash every square in a [k:3\u00d73] area. No score.' },
  { id: 'fresh', name: 'New Tray', cost: 3, w: 12, target: 'none', text: 'Swap your [k:whole tray] for new blocks.' },
  { id: 'doubleup', name: 'Double Up', cost: 3, w: 12, target: 'none', text: 'Your next clear gets [x:\u00d72 Boost].' },
  { id: 'patch', name: 'Patch Kit', cost: 4, w: 10, target: 'row', ask: 'Tap the row to fill.', text: 'Fill up to [k:3 gaps] in one row.' },
  { id: 'spare', name: 'Spare Tray', cost: 4, w: 10, target: 'none', text: '[k:+1 tray] this level.' },
  { id: 'filler', name: 'Plug', cost: 3, w: 12, target: 'empty', ask: 'Tap an empty spot to fill.', text: 'Fill [k:any one spot] on the board.' },
  { id: 'paint', name: 'Paint Bucket', cost: 3, w: 8, target: 'filled', ask: 'Tap a square. The whole board takes its color.', text: 'Turn every square on the board into [k:one color].' },
  { id: 'copycat', name: 'Copycat', cost: 3, w: 8, target: 'shape', ask: 'Tap a block in your tray to copy.', text: 'Copy a block from your tray into your bag, [k:for good].' },
  { id: 'wand', name: 'Magic Wand', cost: 4, w: 8, target: 'shape', ask: 'Tap a block in your tray.', text: 'Give a block in your tray a random effect, [k:for good].' },
  { id: 'eraser', name: 'Eraser', cost: 3, w: 8, target: 'shape', ask: 'Tap a block in your tray to erase.', text: 'Erase a block in your tray. It leaves your bag [k:for good], and a new one takes its place.' },
];

/** A Black Hole gives back this many Points on your next clear for every square it swallows. */
export const HOLE_POINTS = 30;
/** A Gumdrop adds this many 1-square blocks to every tray. */
export const GUMDROPS = 2;
/** What a Vending Machine asks for a random booster, in coins. */
export const VENDING = 2;
/** The rerolls a Raffle Ticket makes free in every shop. */
export const RAFFLES = 2;
/** How many squares of one color a clear needs to set off a Color Bomb. */
export const BOMB_SQUARES = 5;
/** With a Parachute, the combo every level starts at, and never drops below. */
export const SOFT_LANDING = 3;
/** A tray, in time: what an extra tray brings along against the clock. */
export const TRAY_MS = 10000;
/** What a crown counts within a level stops here. Against the clock the trays come back, so it would go on and on. */
export const LEVEL_TIMES = 2;
export const RACE_TIMES = 1.6;
export const LEVEL_BOOST = 10;
export const LEVEL_POINTS = 80;
/** Crowns that multiply once more for every booster or swap you use stop here. */
export const BURST_TIMES = 8;
/** A Drumroll lifts Singles this many levels at most. */
export const DRUM_TOP = 3;
/** How many times a tray a Matryoshka refills the same slot. */
export const NESTS = 2;
/** For how many unused trays a Lemonade Stand pays double. */
export const LEMONADES = 3;
/** A Feather Duster doubles the Boost of a clear that leaves this many squares or fewer on the board. */
export const DUST_LEFT = 10;
/** Points a Chameleon saves for your next clear, for each square it changes color. */
export const CHAMELEON_POINTS = 10;
/** A Trash Monster eats this many blocks. */
export const BITES = 2;
/** Dynamite's Cross gets this much more Boost. */
export const BLAST_TIMES = 2;
/** A Devil's Deal levels up this many of your most played patterns. */
export const DEAL_PATTERNS = 3;
/** Crowns that grow for good stop growing here: at +10 Boost, or +50 Points. */
export const GROW_BOOST = 10;
export const GROW_POINTS = 50;

// Chaos boosters: only from Chaos Packs. Wilder than the others, and some bite back.
// `area`: the size of the square a 'cell' booster reaches (3 when left out). `picks`: how many blocks a 'shape' one takes.
export const CHAOS = [
  { id: 'coinflip', name: 'Coin Flip', cost: 4, w: 12, target: 'none', text: 'Flip a coin. Heads: your score this level [x:\u00d72]. Tails: it is [k:cut in half].' },
  { id: 'blackhole', name: 'Black Hole', cost: 4, w: 10, target: 'cell', area: 5, ask: 'Tap where the black hole opens.', text: `Swallow every square in a [k:5\u00d75] area. Your next clear gets [p:+${HOLE_POINTS} Points] for each one. A [k:stone] is left where you tapped.` },
  { id: 'gravity', name: 'Gravity', cost: 4, w: 9, target: 'none', text: 'Every square on the board [k:falls] to the bottom. Full lines pop and score.' },
  { id: 'jackpot', name: 'Jackpot', cost: 4, w: 12, target: 'none', text: 'Win [g:12 coins] right now, but [k:lose 1 tray] this level.' },
  { id: 'devil', name: 'Devil\u2019s Deal', cost: 4, w: 6, target: 'none', text: `[k:Your ${DEAL_PATTERNS} most played patterns] go up a level, but you get [k:1 fewer swap] every level for the rest of the run, so you need one to give.` },
  { id: 'shrink', name: 'Shrink Ray', cost: 4, w: 10, target: 'none', text: 'Every block in your tray shrinks to [k:one square], just for this tray.' },
  { id: 'sacrifice', name: 'Sacrifice', cost: 4, w: 6, target: 'none', text: 'Destroy a [k:random crown] on your shelf, and get a random [k:Tower] crown in its place.' },
  { id: 'overtime', name: 'Overtime', cost: 4, w: 10, target: 'none', text: '[k:+3 trays] this level, but the goal goes [k:up by a quarter].' },
  { id: 'midas', name: 'Midas Touch', cost: 4, w: 8, target: 'none', text: 'Every plain square on the board turns to [k:Gem] ([p:+15 Points] each), but you lose [k:all your swaps] this level.' },
  { id: 'dynamite', name: 'Dynamite', cost: 4, w: 10, target: 'cell', ask: 'Tap where the dynamite goes.', text: `Blow up a whole [k:row and column], scored as a Cross with [x:\u00d7${BLAST_TIMES} Boost]. Then your [k:combo resets].` },
  { id: 'monster', name: 'Trash Monster', cost: 4, w: 9, target: 'shape', picks: BITES, ask: `Tap ${BITES} blocks in your tray to feed it.`, text: `Feed it [k:${BITES} blocks] from your tray. They leave your bag [k:for good], and new ones take their place.` },
];
export const CHAOS_IDS = new Set(CHAOS.map((c) => c.id));
/** Every single-use thing that sits in a booster slot, chaos ones included. */
export const BOOSTER = byId([...BOOSTERS, ...CHAOS]);

// ---------------------------------------------------------------- packs

// In the text, {take} and {show} become the numbers of the pack's size, and {one|two} picks the
// words for taking one thing or two.
export const PACKS = [
  { id: 'blocks', name: 'Block Pack', cost: 3, w: 24, text: 'Pick {take} of {show} new blocks for your bag.' },
  { id: 'effects', name: 'Effect Pack', cost: 4, w: 22, text: 'Pick {take} of {show} special effects, then the block that gets {it|each one}.' },
  { id: 'patterns', name: 'Pattern Pack', cost: 4, w: 24, text: 'Pick {take} of {show} patterns to level up.' },
  { id: 'boosters', name: 'Booster Pack', cost: 3, w: 22, text: 'Pick {take} of {show} boosters. {It waits in a slot|They wait in the slots} beside your crowns until you use {it|them}.' },
  { id: 'tiles', name: 'Crown Pack', cost: 6, w: 18, text: 'Pick {take} of {show} crowns for your shelf. Now and then one is a [k:Monument].' },
  { id: 'chaos', name: 'Chaos Pack', cost: 4, w: 14, text: 'Pick {take} of {show} chaos boosters: wild powers, and some of them bite back.' },
];
export const PACK = byId(PACKS);

// Every kind of pack comes in three sizes. `extra` is added to the price.
export const PACK_SIZES = [
  { id: 'normal', name: '', show: 3, take: 1, extra: 0, w: 62 },
  { id: 'chunk', name: 'Chunk', show: 5, take: 1, extra: 2, w: 26 },
  { id: 'cluster', name: 'Cluster', show: 5, take: 2, extra: 4, w: 12 },
];
export const PACK_SIZE = byId(PACK_SIZES);
export const packName = (kind, size = 'normal') => `${PACK_SIZE[size].name} ${PACK[kind].name}`.trim();
/** `picks` holds the numbers when crowns change them (`packPicks` in engine.js). */
export const packText = (kind, size = 'normal', picks = PACK_SIZE[size]) => {
  const { take, show } = picks;
  return PACK[kind].text.replace('{take}', take).replace('{show}', show).replace(/\{([^|}]*)\|([^}]*)\}/g, (_, one, two) => (take > 1 ? two : one));
};

// ---------------------------------------------------------------- the cards on the shop's top shelf

// Each card is a crown most of the time (kind 'tile'). Patterns and boosters are rare.
export const SHOP_CARDS = [
  { id: 'tile', w: 64 },
  { id: 'effect', w: 20 },
  { id: 'pattern', w: 8 },
  { id: 'booster', w: 8 },
];
export const PATTERN_PRICE = 4;
export const SHOP_LEAN = 1 / 3;        // how often a crown card comes from a build you already have
export const MONUMENT_CHANCE = 1 / 40; // each crown in a Crown Pack; the shop's cards never show one
export const HOLD_PRICE = 1;           // to keep a shop card for the next shop

// ---------------------------------------------------------------- blockprints (last the whole run)

export const POWERS = [
  { id: 'extratray', name: 'Extra Tray', max: 2, w: 8, text: '[k:+1 tray] every level.' },
  { id: 'swapper', name: 'Swap Shop', max: 3, w: 10, text: '[k:+2 swaps] every level.' },
  { id: 'shelf', name: 'Longer Shelf', max: 2, w: 8, text: 'Room for [k:1 more crown].' },
  { id: 'belt', name: 'Booster Belt', max: 2, w: 8, text: 'Room for [k:1 more booster], and a free booster now.' },
  { id: 'heavy', name: 'Heavy Hitter', max: 9, w: 12, text: 'Every square you clear gives [p:+4 Points].' },
  { id: 'turbo', name: 'Turbo', max: 9, w: 12, text: '[b:+4 Boost] on every clear.' },
  { id: 'keeper', name: 'Combo Keeper', max: 2, w: 8, text: 'Your combo survives [k:1 more miss].' },
  { id: 'allup', name: 'Level Up', max: 9, w: 10, text: 'Every pattern goes up [k:1 level].' },
  { id: 'payday', name: 'Payday', max: 3, w: 10, text: 'Earn [g:2 extra coins] after every level.' },
  { id: 'window', name: 'Window Shopper', max: 2, w: 7, text: 'The shop shows [k:1 more card].' },
  { id: 'coupons', name: 'Coupon Book', max: 2, w: 8, text: 'Everything in the shop costs [g:1 coin less], starting right now.' },
];
export const POWER = byId(POWERS);

// ---------------------------------------------------------------- bosses

// `book` is what the sticker book says, where `text` depends on the run.
export const BOSSES = [
  { id: 'sticky', name: 'Sticky', from: 1, text: 'Everything is stuck. No swaps.' },
  { id: 'slimeball', name: 'Slimeball', from: 1, text: 'Two slime squares appear after every tray. Slime scores nothing.' },
  { id: 'speedy', name: 'Speedy', from: 1, text: '2 fewer trays.' },
  { id: 'thief', name: 'Color Thief', from: 1, text: '{color} squares give no Points.', book: 'Squares of one color give no Points.' },
  { id: 'blockhead', name: 'Blockhead', from: 1, text: 'Starts with {stones} stones. Clear each stone twice to break it.', book: 'Starts with stones on the board. Clear each stone twice to break it.' },
  { id: 'peekaboo', name: 'Peekaboo', from: 1, text: 'You see only one block at a time.' },
  { id: 'dizzy', name: 'Dizzy', from: 1, text: 'The board {turn} after every tray.', book: 'The board turns after every tray.' },
  { id: 'bigshot', name: 'Big Shot', from: 2, text: 'Single lines give only half their score.' },
  { id: 'frame', name: 'The Frame', from: 2, text: 'The outermost rows and columns never clear.' },
  { id: 'double', name: 'Double Trouble', from: 2, text: 'Trays hold only 2 blocks. You get 3 more trays.' },
  { id: 'leaky', name: 'Leaky', from: 2, text: 'You lose 8% of your score after every tray.' },
  { id: 'giant', name: 'The Giant', from: 2, text: 'The goal is 50% higher.' },
  { id: 'taxman', name: 'Taxman', from: 2, text: 'Every clear costs 1 coin, while you have one.' },
  { id: 'judge', name: 'The Judge', from: 3, text: 'Every pattern counts as level 1.' },
  { id: 'pooper', name: 'Party Pooper', from: 3, text: 'Colors and effects do nothing.' },
  { id: 'snatcher', name: 'Snatcher', from: 3, text: 'Borrows your most expensive crown for the level.' },
  { id: 'lock', name: 'The Lock', from: 3, text: 'Boosters can’t be used.' },
];
export const BOSS = byId(BOSSES);

export const FINAL_BOSS = { id: 'king', name: 'The Block King', text: 'Brings the tricks of two bosses.' };

// Pairs the Block King can bring: hard, but never hopeless.
export const FINAL_PAIRS = [
  ['slimeball', 'bigshot'], ['thief', 'leaky'], ['blockhead', 'dizzy'], ['peekaboo', 'leaky'],
  ['frame', 'slimeball'], ['dizzy', 'thief'], ['sticky', 'blockhead'], ['judge', 'slimeball'],
  ['peekaboo', 'thief'], ['dizzy', 'bigshot'], ['pooper', 'blockhead'], ['giant', 'dizzy'],
];

// The maps where someone else takes the last fight with the Gold Token: all of them.
export const HAUNTED = ['classic', 'tower', 'donut', 'heart', 'crossroads', 'zigzag', 'jumbo', 'jackpot'];

// What each boss says when it shows up, and when it is beaten.
export const BOSS_TALK = {
  sticky: ['You’re stuck with me now!', 'Ugh, I came unstuck!'],
  slimeball: ['Hope you like slime!', 'Blorp… I’m all dried up!'],
  speedy: ['Better be quick, slowpoke!', 'Too fast for me?!'],
  thief: ['Ooh, I’ll take that color!', 'Fine, have your colors back!'],
  blockhead: ['Try breaking these rocks!', 'My poor rocks!'],
  peekaboo: ['Peekaboo! Guess what’s next!', 'You peeked, didn’t you?'],
  dizzy: ['Round and round we go!', 'Whoa… the room is spinning…'],
  bigshot: ['Singles? How cute.', 'Okay, that was a big shot.'],
  frame: ['Nobody touches my edges!', 'Hey! You framed me!'],
  double: ['Two blocks. Good luck!', 'Double trouble? No trouble.'],
  leaky: ['Oops, was that your score?', 'Drip… drip… done.'],
  giant: ['Think bigger, tiny!', 'The bigger they are…'],
  taxman: ['Every pop costs a coin!', 'Keep the change!'],
  judge: ['Order on the board!', 'Case dismissed!'],
  pooper: ['No fun allowed!', 'Fine… party on.'],
  snatcher: ['Ooh, shiny crown. Mine!', 'Here, have it back!'],
  lock: ['No boosters for you!', 'How did you get the key?!'],
  king: ['Bow before the Block King!', 'My crown! My beautiful crown!'],
};
// The champions say their own lines (champs.js).
for (const c of CHAMPS) BOSS_TALK[c.id] ||= [c.hello, c.bye];

// ---------------------------------------------------------------- tokens
//
// The token you play with sets how hard a run is. Each one has rules of its own, on top of the
// rules of every token before it. `rules` says them in a few words; `over` is a rule of an earlier
// token that one of these takes the place of. `moves` is how many moves a champion brings.
//
// Every map has 5 tokens since 2.12. Before, it had 8: White, Blue, Green, Red, Purple, Orange, Black
// and Gold, one rule each. The 5 kept are each exactly as hard as before, and Blue's, Red's and
// Orange's rules now come with the token after them.

export const TOKENS = [
  { n: 1, id: 'white', name: 'White Token', moves: 1, text: 'The normal game.' },
  { n: 2, id: 'green', name: 'Green Token', moves: 3, rules: ['\u22121 swap', 'Goals +15%'], text: '1 fewer swap every level, and goals are 15% higher.', mods: { swaps: -1, goal: 0.15 } },
  { n: 3, id: 'purple', name: 'Purple Token', moves: 5, rules: ['Prices +1', '2 stones'], text: 'Everything in the shop costs 1 more, and every level starts with 2 stones on the board.', mods: { markup: 1, stones: 2 } },
  { n: 4, id: 'black', name: 'Black Token', moves: 7, rules: ['\u22121 tray', 'Goals +30%'], over: 'Goals +15%', text: '1 fewer tray every level, and goals are 30% higher.', mods: { trays: -1, goal: 0.15 } },
  { n: 5, id: 'gold', name: 'Gold Token', moves: 7, rules: ['Double bosses'], text: 'Every boss has a second trick.', mods: { tricks: 1 } },
];
/** A token's number by its id, for example `TOKEN.gold`. */
export const TOKEN = Object.fromEntries(TOKENS.map((t) => [t.id, t.n]));
/**
 * A token from the time of 8 tokens, as one of the 5: the hardest kept one at or below it. The kept ones were the
 * 1st, 3rd, 5th, 7th and 8th, and each is as hard as it was, so a win never counts for more than it was.
 */
export const fromEight = (n) => [0, 1, 1, 2, 2, 3, 3, 4, 5][Math.max(0, Math.min(8, Math.floor(Number(n) || 0)))];
/** How many of its moves a champion brings with token `n`. */
export const movesWith = (n) => TOKENS[Math.max(1, Math.min(TOKENS.length, n || 1)) - 1].moves;
/** The token that brings a champion's move number `k`, counted from 0. */
export const tokenOfMove = (k) => (TOKENS.find((t) => t.moves > k) || TOKENS[TOKENS.length - 1]).n;
/**
 * The hardest token open on a map whose hardest win was with token `won`. Every map starts with only the
 * first token, and a win with the hardest one open there opens the next, on that map alone.
 */
export const openTo = (won = 0) => Math.min(TOKENS.length, won + 1);

/** What token `n` and all those before it add to something, for example the trays of a level. */
export const tokenSum = (n, key) => TOKENS.slice(0, n).reduce((sum, t) => sum + (t.mods?.[key] || 0), 0);
/** The rules in force with token `n`, in a few words each. */
export const tokenRules = (n) => {
  const used = TOKENS.slice(0, n);
  const gone = used.map((t) => t.over).filter(Boolean);
  return used.flatMap((t) => t.rules || []).filter((rule) => !gone.includes(rule));
};
