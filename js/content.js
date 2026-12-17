// Everything in the game that is data rather than rules: the numbers to tune live here.
//
// Words: a block is made of squares, a tile sits on your shelf and does something every time
// you clear a line. Points x Boost = score.
//
// Text markup used in descriptions:
//   [p:..] points   [b:..] boost   [x:..] boost multiplier   [g:..] coins   [k:..] keyword

const byId = (list) => Object.fromEntries(list.map((x) => [x.id, x]));

export const COLORS = ['Red', 'Yellow', 'Green', 'Blue', 'Purple'];
export const [RED, YELLOW, GREEN, BLUE, PURPLE] = [0, 1, 2, 3, 4];
export const ALL_COLORS = [0, 1, 2, 3, 4];

export const SQUARE_POINTS = 5;
export const BASE_TRAYS = 8;
export const BASE_SWAPS = 3;
export const BASE_SHELF = 5;
export const BASE_POCKETS = 2;
export const COMBO_GRACE = 3;
export const MIN_BAG = 12;
export const STAR_TIMES = 1.2;       // what a square popped on a star space does to the Boost
export const LAST_STAGE = 7;
export const ROUND_PAY = [5, 5, 8];
export const POWER_COST = 8;

/** Levels are numbered like an arcade: stage 3, round 2 is "3-2". The third round is a boss. */
export const levelName = (stage, round) => `${stage}-${round + 1}`;

// ---------------------------------------------------------------- goals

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

// ---------------------------------------------------------------- tiles
//
// Hooks (all optional):
//   mods              flat changes: trays, swaps, deal, comboBoost
//   square(s, c, me)  once per cleared square; return { points, boost, times, coin }
//   score(c, me)      once per clear, left to right along the shelf
//   miss(me, run)     a placement cleared nothing
//   swap(me, run)     a block was swapped
//   pay(run, me)      coins earned when a level is cleared
//   endTray(api, me), endLevel(run, me, api), endStage(run, me, api)
// `me.n` is the tile's own counter.

export const TIERS = ['Common', 'Uncommon', 'Rare'];

export const TILES = [
  // ------------------------------------------------ common
  {
    id: 'bubblewrap', name: 'Bubble Wrap', tier: 0, cost: 4,
    text: () => '[p:+40 Points] on every clear.',
    score: (c) => c.points(40),
  },
  {
    id: 'megaphone', name: 'Megaphone', tier: 0, cost: 4,
    text: () => '[b:+4 Boost] on every clear.',
    score: (c) => c.boost(4),
  },
  {
    id: 'cherrypop', name: 'Cherry Pop', tier: 0, cost: 5,
    text: () => 'Clears with 3 or more red squares get [x:\u00d71.5 Boost].',
    score: (c) => c.count(RED) >= 3 && c.times(1.5),
  },
  {
    id: 'lemonpop', name: 'Lemon Pop', tier: 0, cost: 5,
    text: () => 'Clears with 3 or more yellow squares pay [g:2 coins].',
    score: (c) => c.count(YELLOW) >= 3 && c.coin(2),
  },
  {
    id: 'limepop', name: 'Lime Pop', tier: 0, cost: 5,
    text: () => 'Each green square you clear gives [p:+18 Points].',
    square: (s, c) => c.is(s, GREEN) && { points: 18 },
  },
  {
    id: 'berrypop', name: 'Berry Pop', tier: 0, cost: 5,
    text: () => 'Each blue square you clear gives [b:+2 Boost].',
    square: (s, c) => c.is(s, BLUE) && { boost: 2 },
  },
  {
    id: 'grapepop', name: 'Grape Pop', tier: 0, cost: 5,
    text: () => 'Each purple square you clear gives [p:+10 Points] and [b:+1 Boost].',
    square: (s, c) => c.is(s, PURPLE) && { points: 10, boost: 1 },
  },
  {
    id: 'straw', name: 'Twisty Straw', tier: 0, cost: 4,
    text: () => '[b:+9 Boost] when a straight block makes the clear.',
    score: (c) => c.family === 'bar' && c.boost(9),
  },
  {
    id: 'boomerang', name: 'Boomerang', tier: 0, cost: 4,
    text: () => '[p:+70 Points] when a corner or hook makes the clear.',
    score: (c) => (c.family === 'corner' || c.family === 'hook') && c.points(70),
  },
  {
    id: 'marbles', name: 'Marbles', tier: 0, cost: 4,
    text: () => '[b:+8 Boost] when a block of 3 squares or fewer makes the clear.',
    score: (c) => c.size > 0 && c.size <= 3 && c.boost(8),
  },
  {
    id: 'yoyo', name: 'Yo-yo', tier: 0, cost: 4,
    text: () => '[k:+3 swaps] every level.',
    mods: { swaps: 3 },
  },
  {
    id: 'sparkler', name: 'Sparkler', tier: 0, cost: 4, n: 16,
    text: (me) => `[b:+${me.n} Boost] on every clear. Burns down by 1 each tray.`,
    badge: (me) => `+${me.n}`,
    score: (c, me) => c.boost(me.n),
    endTray: (api, me) => { if (--me.n <= 0) api.lose(me, 'burned out'); },
  },
  {
    id: 'tipjar', name: 'Tip Jar', tier: 0, cost: 5,
    text: () => 'Earn [g:3 extra coins] after every level.',
    pay: () => 3,
  },
  {
    id: 'piggy', name: 'Piggy Bank', tier: 0, cost: 5,
    text: () => 'After each level, earn [g:1 coin] for every 4 you hold, up to 5.',
    pay: (run) => Math.min(5, Math.floor(run.coins / 4)),
  },
  {
    id: 'detector', name: 'Metal Detector', tier: 0, cost: 5,
    text: () => 'Each square you clear has a 1 in 15 chance to pay [g:1 coin].',
    square: (s, c) => c.chance(1 / 15) && { coin: 1 },
  },
  {
    id: 'train', name: 'Toy Train', tier: 0, cost: 4,
    text: () => 'Squares cleared on the edge of the board give [p:+7 Points].',
    square: (s, c) => c.map.edge.has(s.i) && { points: 7 },
  },
  {
    id: 'soda', name: 'Shaken Soda', tier: 0, cost: 4, n: 0,
    text: (me) => `Every block that clears nothing shakes it up: +20 Points on your next clear. Holding [p:+${me.n} Points].`,
    badge: (me) => `+${me.n}`,
    miss: (me) => { me.n += 20; },
    score: (c, me) => { if (me.n) { c.points(me.n); me.n = 0; } },
  },
  {
    id: 'scoops', name: 'Double Scoop', tier: 0, cost: 5,
    text: () => '[b:+15 Boost] on a Double.',
    score: (c) => c.pattern === 'double' && c.boost(15),
  },
  {
    id: 'pinwheel', name: 'Pinwheel', tier: 0, cost: 5,
    text: () => '[b:+20 Boost] on a Cross.',
    score: (c) => c.pattern === 'cross' && c.boost(20),
  },
  {
    id: 'balloon', name: 'Big Balloon', tier: 0, cost: 4,
    text: () => '[p:+100 Points] on every clear. 1 in 6 chance to pop after each level.',
    score: (c) => c.points(100),
    endLevel: (run, me, api) => { if (api.chance(1 / 6)) api.lose(me, 'popped'); },
  },

  // ------------------------------------------------ uncommon
  {
    id: 'cat', name: 'Sleepy Cat', tier: 1, cost: 6,
    text: () => 'Naps on one spot of the board. Clear the square under it for [x:\u00d73 Boost]. Then it moves.',
    square: (s, c) => s.i === c.f.cat && c.wakeCat() && { times: 3 },
  },
  {
    id: 'trampoline', name: 'Trampoline', tier: 1, cost: 6,
    text: () => 'Each step of your combo gives [b:+2 more Boost].',
    mods: { comboBoost: 2 },
  },
  {
    id: 'lunchbox', name: 'Lunchbox', tier: 1, cost: 6,
    text: () => '[k:+1 tray] and [k:+1 swap] every level.',
    mods: { trays: 1, swaps: 1 },
  },
  {
    id: 'disco', name: 'Disco Ball', tier: 1, cost: 6,
    text: () => '[x:\u00d72 Boost] when a clear has all five colors.',
    score: (c) => ALL_COLORS.every((k) => c.count(k) > 0) && c.times(2),
  },
  {
    id: 'roller', name: 'Paint Roller', tier: 1, cost: 6,
    text: () => '[x:\u00d72 Boost] when a clear has 6 or more squares of one color.',
    score: (c) => Math.max(...ALL_COLORS.map((k) => c.count(k))) >= 6 && c.times(2),
  },
  {
    id: 'record', name: 'Vinyl Record', tier: 1, cost: 6,
    text: () => 'Squares gain [p:+5 Points] for every tray they spend on the board.',
    square: (s) => s.age > 0 && { points: 5 * s.age },
  },
  {
    id: 'backpack', name: 'Backpack', tier: 1, cost: 6,
    text: () => '[b:+1 Boost] for every 3 squares still on the board after a clear.',
    score: (c) => c.remaining >= 3 && c.boost(Math.floor(c.remaining / 3)),
  },
  {
    id: 'beanstalk', name: 'Beanstalk', tier: 1, cost: 6,
    text: () => 'After each tray, a free green square grows in the tightest gap on the board.',
    endTray: (api, me) => api.grow(me, GREEN),
  },
  {
    id: 'jackbox', name: 'Jack-in-the-Box', tier: 1, cost: 7, n: 0,
    text: (me) => `Every third clear gets [x:\u00d73 Boost]. ${me.n === 2 ? '[k:Ready now!]' : `${2 - me.n} more first.`}`,
    badge: (me) => `${me.n}/3`,
    ready: (me) => me.n === 2,
    score: (c, me) => { me.n++; if (me.n >= 3) { me.n = 0; c.times(3); } },
  },
  {
    id: 'alarm', name: 'Alarm Clock', tier: 1, cost: 6,
    text: () => '[x:\u00d72 Boost] during the first 3 trays of a level.',
    ready: (me, run) => !!run && run.phase === 'play' && run.level.trayNo <= 3,
    score: (c) => c.f.trayNo <= 3 && c.times(2),
  },
  {
    id: 'glowstick', name: 'Glow Stick', tier: 1, cost: 6,
    text: () => '[x:\u00d72 Boost] during the last 3 trays of a level.',
    ready: (me, run) => !!run && run.phase === 'play' && run.level.trayMax - run.level.trayNo < 3,
    score: (c) => c.f.trayMax - c.f.trayNo < 3 && c.times(2),
  },
  {
    id: 'claw', name: 'Claw Machine', tier: 1, cost: 6,
    text: () => 'Each clear uses [g:1 coin] for [x:\u00d72 Boost], if you have one.',
    score: (c) => { if (c.run.coins > 0) { c.coin(-1); c.times(2); } },
  },
  {
    id: 'recycler', name: 'Recycle Bin', tier: 1, cost: 6, n: 0,
    text: (me) => `Gains +15 Points for good each time you swap a block. Now [p:+${me.n} Points].`,
    badge: (me) => `+${me.n}`,
    swap: (me) => { me.n += 15; },
    score: (c, me) => me.n > 0 && c.points(me.n),
  },
  {
    id: 'trophy', name: 'Trophy', tier: 1, cost: 7, n: 0,
    text: (me) => `Gains +3 Boost for good each time you clear 3 or more lines at once. Now [b:+${me.n} Boost].`,
    badge: (me) => `+${me.n}`,
    score: (c, me) => { if (c.lines >= 3) me.n += 3; if (me.n) c.boost(me.n); },
  },
  {
    id: 'pinball', name: 'Pinball Bumpers', tier: 1, cost: 6,
    text: () => 'Squares cleared in a corner of the board give [p:+40 Points] and [b:+5 Boost].',
    square: (s, c) => c.map.corner.has(s.i) && { points: 40, boost: 5 },
  },
  {
    id: 'wagon', name: 'Toy Wagon', tier: 1, cost: 6,
    text: () => 'Trays hold [k:1 extra block]. You choose which one to leave out.',
    mods: { deal: 1 },
  },
  {
    id: 'parachute', name: 'Parachute', tier: 1, cost: 6,
    text: () => 'A lost combo drops by half instead of to zero, and carries over to the next level.',
  },
  {
    id: 'camera', name: 'Instant Camera', tier: 1, cost: 7,
    text: () => 'Squares from the block that made the clear [k:score twice].',
  },
  {
    id: 'wrecker', name: 'Wrecking Ball', tier: 1, cost: 6,
    text: () => '[x:\u00d72 Boost] when a block of 5 squares or more makes the clear.',
    score: (c) => c.size >= 5 && c.times(2),
  },
  {
    id: 'comic', name: 'Comic Book', tier: 1, cost: 6,
    text: () => 'After each boss, your most used pattern goes up [k:1 level].',
    endStage: (run, me, api) => api.levelFavourite(me),
  },
  {
    id: 'coaster', name: 'Roller Coaster', tier: 1, cost: 6,
    text: () => 'Score past the goal carries over to the next level, up to 30% of its goal.',
  },

  // ------------------------------------------------ rare
  {
    id: 'spinner', name: 'Fidget Spinner', tier: 2, cost: 8,
    text: () => '[k:Tap a block] in your tray to rotate it.',
  },
  {
    id: 'robot', name: 'Toy Robot', tier: 2, cost: 9,
    text: () => 'After each tray, fills up to [k:2 gaps] in your fullest line.',
    endTray: (api, me) => api.fillGap(me),
  },
  {
    id: 'magnet', name: 'Super Magnet', tier: 2, cost: 9,
    text: () => 'Rows clear with [k:one square missing].',
  },
  {
    id: 'champ', name: 'Champion Belt', tier: 2, cost: 9, n: 1,
    text: (me) => `[x:\u00d7${fmtTimes(me.n)} Boost] on every clear. Gains +0.2 for each boss you beat.`,
    badge: (me) => `\u00d7${fmtTimes(me.n)}`,
    score: (c, me) => me.n > 1 && c.times(me.n),
    endStage: (run, me) => { me.n = Math.round((me.n + 0.2) * 100) / 100; },
  },
  {
    id: 'rocket', name: 'Bottle Rocket', tier: 2, cost: 8,
    text: () => '[x:\u00d72 Boost] on the first clear of every tray.',
    score: (c) => c.firstOfTray && c.times(2),
  },
  {
    id: 'kaleido', name: 'Kaleidoscope', tier: 2, cost: 8,
    text: () => '[x:\u00d73 Boost] when a clear has both a row and a column.',
    score: (c) => c.rows.length > 0 && c.cols.length > 0 && c.times(3),
  },
  {
    id: 'pinata', name: 'Pi\u00f1ata', tier: 2, cost: 8,
    text: () => 'When you run out of trays, it bursts and gives you [k:3 more].',
  },
  {
    id: 'popcorn', name: 'Popcorn Machine', tier: 2, cost: 8, n: 1.1,
    text: (me) => `[x:\u00d7${fmtTimes(me.n)} Boost] on every clear. Gains +0.1 each time you double the goal.`,
    badge: (me) => `\u00d7${fmtTimes(me.n)}`,
    score: (c, me) => c.times(me.n),
    endLevel: (run, me) => { if (run.level.superpop) me.n = Math.round((me.n + 0.1) * 100) / 100; },
  },
];
export const TILE = byId(TILES);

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
];

// Chaos boosters: only from Chaos Packs. Wilder than the others, and some bite back.
// `area`: the size of the square a 'cell' booster reaches (3 when left out).
export const CHAOS = [
  { id: 'coinflip', name: 'Coin Flip', cost: 4, w: 12, target: 'none', text: 'Flip a coin. Heads: your score this level [x:\u00d72]. Tails: it is [k:cut in half].' },
  { id: 'blackhole', name: 'Black Hole', cost: 4, w: 10, target: 'cell', area: 5, ask: 'Tap where the black hole opens.', text: 'Swallow every square in a [k:5\u00d75] area. No score, and a [k:stone] is left where you tapped.' },
  { id: 'gravity', name: 'Gravity', cost: 4, w: 9, target: 'none', text: 'Every square on the board [k:falls] to the bottom. Full lines pop and score.' },
  { id: 'jackpot', name: 'Jackpot', cost: 4, w: 12, target: 'none', text: 'Win [g:12 coins] right now, but [k:lose 1 tray] this level.' },
  { id: 'devil', name: 'Devil\u2019s Deal', cost: 4, w: 6, target: 'none', text: '[k:Every pattern] goes up a level, but you get [k:1 fewer swap] every level for the rest of the run.' },
  { id: 'shrink', name: 'Shrink Ray', cost: 4, w: 10, target: 'none', text: 'Every block in your tray shrinks to [k:one square], just for this tray.' },
  { id: 'sacrifice', name: 'Sacrifice', cost: 4, w: 6, target: 'none', text: 'Destroy a [k:random tile] on your shelf, and get a random [k:Rare] tile in its place.' },
  { id: 'overtime', name: 'Overtime', cost: 4, w: 10, target: 'none', text: '[k:+3 trays] this level, but the goal goes [k:up by a quarter].' },
  { id: 'midas', name: 'Midas Touch', cost: 4, w: 8, target: 'none', text: 'Every plain square on the board turns to [k:Gem] ([p:+15 Points] each), but you lose [k:all your swaps] this level.' },
  { id: 'dynamite', name: 'Dynamite', cost: 4, w: 10, target: 'cell', ask: 'Tap where the dynamite goes.', text: 'Blow up a whole [k:row and column], scored as a Cross. Your [k:combo resets] first.' },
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
  { id: 'boosters', name: 'Booster Pack', cost: 3, w: 22, text: 'Pick {take} of {show} boosters. {It waits in a slot|They wait in the slots} beside your tiles until you use {it|them}.' },
  { id: 'tiles', name: 'Tile Pack', cost: 6, w: 18, text: 'Pick {take} of {show} tiles for your shelf.' },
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
export const packText = (kind, size = 'normal') => {
  const { take, show } = PACK_SIZE[size];
  return PACK[kind].text.replace('{take}', take).replace('{show}', show).replace(/\{([^|}]*)\|([^}]*)\}/g, (_, one, two) => (take > 1 ? two : one));
};

// ---------------------------------------------------------------- the cards on the shop's top shelf

// Each card is a tile most of the time. Patterns and boosters are rare.
export const SHOP_CARDS = [
  { id: 'tile', w: 64 },
  { id: 'effect', w: 20 },
  { id: 'pattern', w: 8 },
  { id: 'booster', w: 8 },
];
export const PATTERN_PRICE = 4;

// ---------------------------------------------------------------- superpowers (last the whole run)

export const POWERS = [
  { id: 'extratray', name: 'Extra Tray', max: 2, w: 8, text: '[k:+1 tray] every level.' },
  { id: 'swapper', name: 'Swap Shop', max: 3, w: 10, text: '[k:+2 swaps] every level.' },
  { id: 'shelf', name: 'Longer Shelf', max: 2, w: 8, text: 'Room for [k:1 more tile].' },
  { id: 'belt', name: 'Booster Belt', max: 2, w: 8, text: 'Room for [k:1 more booster], and a free booster now.' },
  { id: 'heavy', name: 'Heavy Hitter', max: 9, w: 12, text: 'Every square you clear gives [p:+4 Points].' },
  { id: 'turbo', name: 'Turbo', max: 9, w: 12, text: '[b:+4 Boost] on every clear.' },
  { id: 'keeper', name: 'Combo Keeper', max: 2, w: 8, text: 'Your combo survives [k:1 more miss].' },
  { id: 'allup', name: 'Level Up', max: 9, w: 10, text: 'Every pattern goes up [k:1 level].' },
  { id: 'payday', name: 'Payday', max: 3, w: 10, text: 'Earn [g:2 extra coins] after every level.' },
  { id: 'window', name: 'Window Shopper', max: 2, w: 7, text: 'The shop shows [k:1 more card].' },
  { id: 'coupons', name: 'Coupon Book', max: 2, w: 8, text: 'Everything in the shop costs [g:1 coin less].' },
];
export const POWER = byId(POWERS);

// ---------------------------------------------------------------- bosses

// `book` is what the sticker book says, where `text` depends on the run.
export const BOSSES = [
  { id: 'sticky', name: 'Sticky', from: 1, text: 'Everything is stuck. No swaps.' },
  { id: 'slimeball', name: 'Slimeball', from: 1, text: 'Two slime squares appear after every tray. Slime scores nothing.' },
  { id: 'speedy', name: 'Speedy', from: 1, text: '2 fewer trays.' },
  { id: 'thief', name: 'Color Thief', from: 1, text: '{color} squares score nothing.', book: 'Squares of one color score nothing.' },
  { id: 'blockhead', name: 'Blockhead', from: 1, text: 'Starts with {stones} stones on the board. A stone takes two clears to break.', book: 'Starts with stones on the board. A stone takes two clears to break.' },
  { id: 'peekaboo', name: 'Peekaboo', from: 1, text: 'You see only one block at a time.' },
  { id: 'dizzy', name: 'Dizzy', from: 1, text: 'The board {turn} after every tray.', book: 'The board turns after every tray.' },
  { id: 'bigshot', name: 'Big Shot', from: 2, text: 'Single lines give only half their score.' },
  { id: 'frame', name: 'The Frame', from: 2, text: 'The outermost rows and columns never clear.' },
  { id: 'double', name: 'Double Trouble', from: 2, text: 'Trays hold only 2 blocks. You get 3 more trays.' },
  { id: 'leaky', name: 'Leaky', from: 2, text: 'You lose 8% of your score after every tray.' },
  { id: 'giant', name: 'The Giant', from: 2, text: 'The goal is 50% higher.' },
  { id: 'judge', name: 'The Judge', from: 3, text: 'Every pattern counts as level 1.' },
  { id: 'pooper', name: 'Party Pooper', from: 3, text: 'Colors and effects do nothing.' },
  { id: 'snatcher', name: 'Snatcher', from: 3, text: 'Borrows your most expensive tile for the level.' },
];
export const BOSS = byId(BOSSES);

export const FINAL_BOSS = { id: 'king', name: 'The Block King', text: 'Brings the tricks of two bosses.' };

// Pairs the Block King can bring: hard, but never hopeless.
export const FINAL_PAIRS = [
  ['slimeball', 'bigshot'], ['thief', 'leaky'], ['blockhead', 'dizzy'], ['peekaboo', 'leaky'],
  ['frame', 'slimeball'], ['dizzy', 'thief'], ['sticky', 'blockhead'], ['judge', 'slimeball'],
  ['peekaboo', 'thief'], ['dizzy', 'bigshot'], ['pooper', 'blockhead'], ['giant', 'dizzy'],
];

// ---------------------------------------------------------------- tokens
//
// The token you play with sets how hard a run is. Each one has a rule of its own, on top of the
// rules of every token before it. `rule` is the same in a few words; `over` is the token whose
// rule it takes the place of.

export const TOKENS = [
  { n: 1, name: 'White Token', text: 'The normal game.' },
  { n: 2, name: 'Blue Token', rule: '\u22121 swap', text: '1 fewer swap every level.', mods: { swaps: -1 } },
  { n: 3, name: 'Green Token', rule: 'Goals +15%', text: 'Goals are 15% higher.', mods: { goal: 0.15 } },
  { n: 4, name: 'Red Token', rule: 'Prices +1', text: 'Everything in the shop costs 1 more.', mods: { markup: 1 } },
  { n: 5, name: 'Purple Token', rule: '2 stones', text: 'Every level starts with 2 stones on the board.', mods: { stones: 2 } },
  { n: 6, name: 'Orange Token', rule: '\u22121 tray', text: '1 fewer tray every level.', mods: { trays: -1 } },
  { n: 7, name: 'Black Token', rule: 'Goals +30%', over: 3, text: 'Goals are 30% higher.', mods: { goal: 0.15 } },
  { n: 8, name: 'Gold Token', rule: 'Double bosses', text: 'Every boss has a second trick.', mods: { tricks: 1 } },
];
/**
 * The hardest token open on a map whose hardest win was with token `won`. Every map starts with only the
 * first token, and a win with the hardest one open there opens the next, on that map alone.
 */
export const openTo = (won = 0) => Math.min(TOKENS.length, won + 1);

/** What token `n` and all those before it add to something, for example the trays of a level. */
export const tokenSum = (n, key) => TOKENS.slice(0, n).reduce((sum, t) => sum + (t.mods?.[key] || 0), 0);
/** The rules in force with token `n`, in a few words each. */
export const tokenRules = (n) => TOKENS.slice(0, n).filter((t) => t.rule && !TOKENS.slice(t.n, n).some((later) => later.over === t.n)).map((t) => t.rule);
