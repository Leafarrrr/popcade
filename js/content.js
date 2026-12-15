// Everything in the game that is data rather than rules: the numbers to tune live here.
//
// Text markup used in descriptions:
//   [c:..] clay   [f:..] fire   [x:..] fire multiplier   [g:..] coins   [k:..] keyword

const byId = (list) => Object.fromEntries(list.map((x) => [x.id, x]));

export const COLORS = ['Cobalt', 'Saffron', 'Tomato', 'Jade'];
export const [COBALT, SAFFRON, TOMATO, JADE] = [0, 1, 2, 3];

export const TILE_CLAY = 5;
export const BASE_TRAYS = 8;
export const BASE_TOSSES = 3;
export const BASE_SHELF = 5;
export const BASE_POCKETS = 2;
export const STREAK_GRACE = 3;
export const MIN_BAG = 12;
export const LAST_DAY = 7;

export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const SLOTS = ['Dawn', 'Noon', 'Dusk'];
export const SLOT_PAY = [4, 4, 6];

// ---------------------------------------------------------------- targets

const DAY_HEAT = [800, 2200, 5200, 11000, 21000, 38000, 65000];
const SLOT_HEAT = [1, 1.4, 1.9];

export function targetFor(day, slot, year = 1) {
  let base;
  if (day <= DAY_HEAT.length) base = DAY_HEAT[day - 1];
  else {
    // Past the festival the kiln gets greedy: each day grows faster than the last.
    const n = day - DAY_HEAT.length;
    base = DAY_HEAT[DAY_HEAT.length - 1] * Math.pow(2.1 + n * 0.25, n);
  }
  const raw = base * SLOT_HEAT[slot] * (1 + 0.25 * (year - 1));
  const step = Math.pow(10, Math.max(1, Math.floor(Math.log10(raw)) - 1));
  return Math.round(raw / step) * step;
}

const HEAT_FACTS = [
  [100, 'Hot enough to boil water.'],
  [232, 'Hot enough to melt tin.'],
  [328, 'Hot enough to melt lead.'],
  [661, 'Hot enough to melt aluminum.'],
  [962, 'Hot enough to melt silver.'],
  [1065, 'Hot enough to melt gold.'],
  [1085, 'Hot enough to melt copper.'],
  [1538, 'Hot enough to melt iron.'],
  [1769, 'Hot enough to melt platinum.'],
  [3422, 'Hot enough to melt tungsten.'],
  [5500, 'As hot as the surface of the sun.'],
  [9700, 'As hot as Sirius, the brightest star at night.'],
  [30000, 'As hot as a bolt of lightning.'],
  [100000, 'Hotter than any star you can see.'],
  [1000000, 'As hot as the sun\u2019s outer atmosphere.'],
  [15000000, 'As hot as the center of the sun.'],
  [150000000, 'As hot as a fusion reactor.'],
  [100000000000, 'As hot as the core of an exploding star.'],
  [5500000000000, 'Hotter than anything ever made on Earth.'],
];

export function heatFact(heat) {
  let text = 'Barely warm.';
  for (const [at, fact] of HEAT_FACTS) if (heat >= at) text = fact;
  return text;
}

// ---------------------------------------------------------------- patterns

export const PATTERNS = [
  { id: 'single', name: 'Single', hint: '1 line', clay: 20, fire: 2, upClay: 15, upFire: 1 },
  { id: 'double', name: 'Double', hint: '2 rows or 2 columns', clay: 40, fire: 5, upClay: 20, upFire: 2 },
  { id: 'cross', name: 'Cross', hint: '1 row and 1 column', clay: 50, fire: 6, upClay: 25, upFire: 2 },
  { id: 'triple', name: 'Triple', hint: '3 lines at once', clay: 80, fire: 10, upClay: 35, upFire: 3 },
  { id: 'quad', name: 'Quad', hint: '4 lines at once', clay: 130, fire: 16, upClay: 50, upFire: 4 },
  { id: 'inferno', name: 'Inferno', hint: '5 or more lines at once', clay: 200, fire: 25, upClay: 80, upFire: 6 },
];
export const PATTERN = byId(PATTERNS);

export function patternFor(rows, cols) {
  const lines = rows + cols;
  if (lines <= 0) return null;
  if (lines === 1) return PATTERN.single;
  if (lines === 2) return rows === 1 ? PATTERN.cross : PATTERN.double;
  if (lines === 3) return PATTERN.triple;
  if (lines === 4) return PATTERN.quad;
  return PATTERN.inferno;
}

// ---------------------------------------------------------------- glazes

export const GLAZES = [
  { id: 'stone', name: 'Stoneware', w: 26, text: 'Each tile gives [c:+15 Clay].' },
  { id: 'ember', name: 'Ember glaze', w: 24, text: 'Each tile gives [f:+2 Fire].' },
  { id: 'gold', name: 'Gold lustre', w: 18, text: 'Each tile has a 1 in 3 chance to pay [g:1 coin].' },
  { id: 'wax', name: 'Wax resist', w: 14, text: 'Tiles stay on the board the first time they clear, and still score.' },
  { id: 'pearl', name: 'Pearl', w: 10, text: 'Tiles count as [k:every color] and give [c:+5 Clay].' },
  { id: 'crackle', name: 'Crackle', w: 8, text: 'Each tile gives [x:\u00d71.2 Fire].' },
];
export const GLAZE = byId(GLAZES);

// ---------------------------------------------------------------- tools
//
// Hooks (all optional):
//   mods            flat changes: trays, tosses, deal, streakFire
//   tile(t, c, me)  once per cleared tile; return { clay, fire, times, coin }
//   score(c, me)    once per clear, left to right along the shelf
//   miss(me, run)   a placement cleared nothing
//   toss(me, run)   a shape went in the scrap bin
//   pay(run, me)    coins earned when a firing is sealed
//   endTray(api, me), endFiring(run, me, api), endDay(run, me, api)
//   start(run, me)  a firing begins
// `me.n` is the tool's own counter.

export const TIERS = ['Common', 'Uncommon', 'Rare'];

export const TOOLS = [
  // ------------------------------------------------ common
  {
    id: 'mallet', name: 'Wooden Mallet', tier: 0, cost: 4,
    text: () => '[c:+40 Clay] on every clear.',
    score: (c) => c.clay(40),
  },
  {
    id: 'bellows', name: 'Hand Bellows', tier: 0, cost: 4,
    text: () => '[f:+4 Fire] on every clear.',
    score: (c) => c.fire(4),
  },
  {
    id: 'cobaltjar', name: 'Cobalt Jar', tier: 0, cost: 5,
    text: () => 'Each cobalt tile you clear gives [f:+2 Fire].',
    tile: (t, c) => c.is(t, COBALT) && { fire: 2 },
  },
  {
    id: 'saffronjar', name: 'Saffron Jar', tier: 0, cost: 5,
    text: () => 'Clears with 4 or more saffron tiles pay [g:2 coins].',
    score: (c) => c.count(SAFFRON) >= 4 && c.coin(2),
  },
  {
    id: 'tomatojar', name: 'Tomato Jar', tier: 0, cost: 5,
    text: () => 'Clears with 4 or more tomato tiles get [x:\u00d71.6 Fire].',
    score: (c) => c.count(TOMATO) >= 4 && c.times(1.6),
  },
  {
    id: 'jadejar', name: 'Jade Jar', tier: 0, cost: 5,
    text: () => 'Each jade tile you clear gives [c:+15 Clay].',
    tile: (t, c) => c.is(t, JADE) && { clay: 15 },
  },
  {
    id: 'ruler', name: 'Long Ruler', tier: 0, cost: 4,
    text: () => '[f:+9 Fire] when a bar makes the clear.',
    score: (c) => c.family === 'bar' && c.fire(9),
  },
  {
    id: 'setsquare', name: 'Set Square', tier: 0, cost: 4,
    text: () => '[c:+70 Clay] when a corner or hook makes the clear.',
    score: (c) => (c.family === 'corner' || c.family === 'hook') && c.clay(70),
  },
  {
    id: 'tweezers', name: 'Tweezers', tier: 0, cost: 4,
    text: () => '[f:+8 Fire] when a shape of 3 tiles or fewer makes the clear.',
    score: (c) => c.size > 0 && c.size <= 3 && c.fire(8),
  },
  {
    id: 'sponge', name: 'Wet Sponge', tier: 0, cost: 4,
    text: () => '[k:+3 tosses] every firing.',
    mods: { tosses: 3 },
  },
  {
    id: 'candle', name: 'Tallow Candle', tier: 0, cost: 4, n: 16,
    text: (me) => `[f:+${me.n} Fire] on every clear. Burns down by 1 each tray.`,
    badge: (me) => `+${me.n}`,
    score: (c, me) => c.fire(me.n),
    endTray: (api, me) => { if (--me.n <= 0) api.lose(me, 'burned out'); },
  },
  {
    id: 'tipjar', name: 'Tip Jar', tier: 0, cost: 5,
    text: () => 'Earn [g:3 extra coins] after every firing.',
    pay: () => 3,
  },
  {
    id: 'pig', name: 'Ceramic Pig', tier: 0, cost: 5,
    text: () => 'After each firing, earn [g:1 coin] for every 4 you hold, up to 5.',
    pay: (run) => Math.min(5, Math.floor(run.coins / 4)),
  },
  {
    id: 'magpie', name: 'Magpie', tier: 0, cost: 5,
    text: () => 'Each tile you clear has a 1 in 15 chance to pay [g:1 coin].',
    tile: (t, c) => c.chance(1 / 15) && { coin: 1 },
  },
  {
    id: 'edger', name: 'Edging Knife', tier: 0, cost: 4,
    text: () => 'Tiles cleared on the outer edge of the board give [c:+7 Clay].',
    tile: (t) => (t.r === 0 || t.c === 0 || t.r === 7 || t.c === 7) && { clay: 7 },
  },
  {
    id: 'slip', name: 'Slip Bucket', tier: 0, cost: 4, n: 0,
    text: (me) => `Each placement that clears nothing adds +20 Clay to your next clear. Holding [c:+${me.n} Clay].`,
    badge: (me) => `+${me.n}`,
    miss: (me) => { me.n += 20; },
    score: (c, me) => { if (me.n) { c.clay(me.n); me.n = 0; } },
  },
  {
    id: 'twinstamp', name: 'Twin Stamp', tier: 0, cost: 5,
    text: () => '[f:+15 Fire] on a Double.',
    score: (c) => c.pattern === 'double' && c.fire(15),
  },
  {
    id: 'spacer', name: 'Tile Spacer', tier: 0, cost: 5,
    text: () => '[f:+20 Fire] on a Cross.',
    score: (c) => c.pattern === 'cross' && c.fire(20),
  },
  {
    id: 'teacup', name: 'Cracked Teacup', tier: 0, cost: 4,
    text: () => '[c:+100 Clay] on every clear. 1 in 6 chance to break after each firing.',
    score: (c) => c.clay(100),
    endFiring: (run, me, api) => { if (api.chance(1 / 6)) api.lose(me, 'broke'); },
  },

  // ------------------------------------------------ uncommon
  {
    id: 'cat', name: 'Workshop Cat', tier: 1, cost: 6,
    text: () => 'Naps on one cell of the board. Clear the tile under it for [x:\u00d73 Fire]. Then it moves.',
    tile: (t, c) => t.i === c.f.cat && c.wakeCat() && { times: 3 },
  },
  {
    id: 'cone', name: 'Witness Cone', tier: 1, cost: 6,
    text: () => 'Each step of your streak gives [f:+2 more Fire].',
    mods: { streakFire: 2 },
  },
  {
    id: 'rack', name: 'Drying Rack', tier: 1, cost: 6,
    text: () => '[k:+1 tray] and [k:+1 toss] every firing.',
    mods: { trays: 1, tosses: 1 },
  },
  {
    id: 'sampler', name: 'Color Sampler', tier: 1, cost: 6,
    text: () => '[x:\u00d71.8 Fire] when a clear has all four colors.',
    score: (c) => [0, 1, 2, 3].every((k) => c.count(k) > 0) && c.times(1.8),
  },
  {
    id: 'broadbrush', name: 'Broad Brush', tier: 1, cost: 6,
    text: () => '[x:\u00d72 Fire] when a clear has 7 or more tiles of one color.',
    score: (c) => Math.max(c.count(0), c.count(1), c.count(2), c.count(3)) >= 7 && c.times(2),
  },
  {
    id: 'patina', name: 'Patina Cloth', tier: 1, cost: 6,
    text: () => 'Tiles gain [c:+5 Clay] for every tray they spend on the board.',
    tile: (t) => t.age > 0 && { clay: 5 * t.age },
  },
  {
    id: 'straw', name: 'Packing Straw', tier: 1, cost: 6,
    text: () => '[f:+1 Fire] for every 3 tiles still on the board after a clear.',
    score: (c) => c.remaining >= 3 && c.fire(Math.floor(c.remaining / 3)),
  },
  {
    id: 'ivy', name: 'Potted Ivy', tier: 1, cost: 6,
    text: () => 'After each tray, a free jade tile grows in the tightest gap on the board.',
    endTray: (api, me) => api.grow(me, JADE),
  },
  {
    id: 'shopbell', name: 'Shop Bell', tier: 1, cost: 7, n: 0,
    text: (me) => `Every third clear gets [x:\u00d73 Fire]. ${me.n === 2 ? '[k:Ready now.]' : `${2 - me.n} more first.`}`,
    badge: (me) => `${me.n}/3`,
    ready: (me) => me.n === 2,
    score: (c, me) => { me.n++; if (me.n >= 3) { me.n = 0; c.times(3); } },
  },
  {
    id: 'rooster', name: 'Rooster', tier: 1, cost: 6,
    text: () => '[x:\u00d72 Fire] during the first 3 trays of a firing.',
    ready: (me, run) => !!run && run.phase === 'play' && run.firing.trayNo <= 3,
    score: (c) => c.f.trayNo <= 3 && c.times(2),
  },
  {
    id: 'lantern', name: 'Night Lantern', tier: 1, cost: 6,
    text: () => '[x:\u00d72 Fire] during the last 3 trays of a firing.',
    ready: (me, run) => !!run && run.phase === 'play' && run.firing.trayMax - run.firing.trayNo < 3,
    score: (c) => c.f.trayMax - c.f.trayNo < 3 && c.times(2),
  },
  {
    id: 'shovel', name: 'Coal Shovel', tier: 1, cost: 6,
    text: () => 'Each clear burns [g:1 coin] for [x:\u00d72 Fire], if you have one.',
    score: (c) => { if (c.run.coins > 0) { c.coin(-1); c.times(2); } },
  },
  {
    id: 'scrapbin', name: 'Scrap Sculpture', tier: 1, cost: 6, n: 0,
    text: (me) => `Gains +15 Clay for good each time you toss a shape. Now [c:+${me.n} Clay].`,
    badge: (me) => `+${me.n}`,
    toss: (me) => { me.n += 15; },
    score: (c, me) => me.n > 0 && c.clay(me.n),
  },
  {
    id: 'stamp', name: 'Maker\u2019s Mark', tier: 1, cost: 7, n: 0,
    text: (me) => `Gains +3 Fire for good each time you clear 3 or more lines at once. Now [f:+${me.n} Fire].`,
    badge: (me) => `+${me.n}`,
    score: (c, me) => { if (c.lines >= 3) me.n += 3; if (me.n) c.fire(me.n); },
  },
  {
    id: 'weights', name: 'Corner Weights', tier: 1, cost: 6,
    text: () => 'Tiles cleared in a corner of the board give [c:+40 Clay] and [f:+5 Fire].',
    tile: (t) => (t.r === 0 || t.r === 7) && (t.c === 0 || t.c === 7) && { clay: 40, fire: 5 },
  },
  {
    id: 'sidetable', name: 'Side Table', tier: 1, cost: 6,
    text: () => 'Trays hold [k:1 extra shape]. You choose which one to leave out.',
    mods: { deal: 1 },
  },
  {
    id: 'hoist', name: 'Chain Hoist', tier: 1, cost: 6,
    text: () => 'A lost streak drops by half instead of to zero, and carries over to the next firing.',
  },
  {
    id: 'coat', name: 'Second Coat', tier: 1, cost: 7,
    text: () => 'Tiles from the shape that made the clear [k:score twice].',
  },
  {
    id: 'roller', name: 'Slab Roller', tier: 1, cost: 6,
    text: () => '[x:\u00d72 Fire] when a shape of 5 tiles or more makes the clear.',
    score: (c) => c.size >= 5 && c.times(2),
  },
  {
    id: 'almanac', name: 'Almanac', tier: 1, cost: 6,
    text: () => 'At the end of each day, your most used pattern goes up [k:1 level].',
    endDay: (run, me, api) => api.levelFavourite(me),
  },
  {
    id: 'flue', name: 'Overflow Flue', tier: 1, cost: 6,
    text: () => 'Heat past the target carries over to the next firing, up to 30% of its target.',
  },

  // ------------------------------------------------ rare
  {
    id: 'wheel', name: 'Potter\u2019s Wheel', tier: 2, cost: 8,
    text: () => '[k:Tap a shape] in your tray to rotate it.',
  },
  {
    id: 'apprentice', name: 'Apprentice', tier: 2, cost: 9,
    text: () => 'After each tray, fills up to [k:2 gaps] in your fullest line.',
    endTray: (api, me) => api.fillGap(me),
  },
  {
    id: 'float', name: 'Grout Float', tier: 2, cost: 9,
    text: () => 'Rows clear with [k:one tile missing].',
  },
  {
    id: 'god', name: 'Kiln God', tier: 2, cost: 9, n: 1,
    text: (me) => `[x:\u00d7${fmtTimes(me.n)} Fire] on every clear. Gains +0.2 for each patron you please.`,
    badge: (me) => `\u00d7${fmtTimes(me.n)}`,
    score: (c, me) => me.n > 1 && c.times(me.n),
    endDay: (run, me) => { me.n = Math.round((me.n + 0.2) * 100) / 100; },
  },
  {
    id: 'twinkiln', name: 'Twin Kiln', tier: 2, cost: 8,
    text: () => '[x:\u00d72 Fire] on the first clear of every tray.',
    score: (c) => c.firstOfTray && c.times(2),
  },
  {
    id: 'mirror', name: 'Mirror Glaze', tier: 2, cost: 8,
    text: () => '[x:\u00d73 Fire] when a clear has both a row and a column.',
    score: (c) => c.rows.length > 0 && c.cols.length > 0 && c.times(3),
  },
  {
    id: 'phoenix', name: 'Phoenix Urn', tier: 2, cost: 8,
    text: () => 'When you run out of trays, it shatters and gives you [k:3 more].',
  },
  {
    id: 'eternal', name: 'Eternal Ember', tier: 2, cost: 8, n: 1.1,
    text: (me) => `[x:\u00d7${fmtTimes(me.n)} Fire] on every clear. Gains +0.1 each time you overkiln.`,
    badge: (me) => `\u00d7${fmtTimes(me.n)}`,
    score: (c, me) => c.times(me.n),
    endFiring: (run, me) => { if (run.firing.overkiln) me.n = Math.round((me.n + 0.1) * 100) / 100; },
  },
];
export const TOOL = byId(TOOLS);

export function fmtTimes(n) {
  return String(Math.round(n * 100) / 100);
}

// ---------------------------------------------------------------- supplies (single use)

// target: what the player has to pick. 'none', 'cell', 'empty', 'filled', 'row' or 'shape'.
export const SUPPLIES = [
  { id: 'hammer', name: 'Sledgehammer', cost: 3, w: 12, target: 'cell', ask: 'Tap where to smash a 3\u00d73 hole.', text: 'Smash every tile in a [k:3\u00d73] area. No heat.' },
  { id: 'fresh', name: 'Fresh Clay', cost: 3, w: 12, target: 'none', text: 'Swap your [k:whole tray] for new shapes.' },
  { id: 'kindling', name: 'Kindling', cost: 3, w: 12, target: 'none', text: 'Your next clear gets [x:\u00d72 Fire].' },
  { id: 'grout', name: 'Grout Tube', cost: 4, w: 10, target: 'row', ask: 'Tap the row to fill.', text: 'Fill up to [k:3 gaps] in one row.' },
  { id: 'spare', name: 'Spare Tray', cost: 4, w: 10, target: 'none', text: '[k:+1 tray] this firing.' },
  { id: 'chip', name: 'Filler Chip', cost: 3, w: 12, target: 'empty', ask: 'Tap an empty cell to fill.', text: 'Fill [k:any one cell] on the board.' },
  { id: 'dip', name: 'Dip Bucket', cost: 3, w: 8, target: 'filled', ask: 'Tap a tile. The whole board takes its color.', text: 'Turn every tile on the board into [k:one color].' },
  { id: 'mould', name: 'Plaster Mould', cost: 3, w: 8, target: 'shape', ask: 'Tap a shape in your tray to copy.', text: 'Copy a shape from your tray into your bag, [k:for good].' },
  { id: 'glazepot', name: 'Glaze Pot', cost: 4, w: 8, target: 'shape', ask: 'Tap a shape in your tray to glaze.', text: 'Give a shape in your tray a random glaze, [k:for good].' },
];
export const SUPPLY = byId(SUPPLIES);

// ---------------------------------------------------------------- crates

export const CRATES = [
  { id: 'shapes', name: 'Shape crate', cost: 3, w: 30, text: 'Add 1 of 3 shapes to your bag.' },
  { id: 'glaze', name: 'Glaze crate', cost: 4, w: 26, text: 'Pick 1 of 3 glazes for a shape you own.' },
  { id: 'patterns', name: 'Pattern book', cost: 4, w: 32, text: 'Level up 1 of 3 patterns.' },
  { id: 'supplies', name: 'Supply crate', cost: 3, w: 18, text: 'Take 1 of 3 supplies.' },
  { id: 'tools', name: 'Tool chest', cost: 7, w: 10, text: 'Take 1 of 3 tools.' },
];
export const CRATE = byId(CRATES);

// ---------------------------------------------------------------- permanent upgrades (a patron's thanks)

export const PERKS = [
  { id: 'racks', name: 'Longer Shelves', max: 2, w: 8, text: '[k:+1 tray] every firing.' },
  { id: 'bins', name: 'Second Scrap Bin', max: 3, w: 10, text: '[k:+2 tosses] every firing.' },
  { id: 'hooks', name: 'More Wall Hooks', max: 2, w: 8, text: 'Room for [k:1 more tool].' },
  { id: 'apron', name: 'Deep Pockets', max: 2, w: 8, text: 'Room for [k:1 more supply], and a free supply now.' },
  { id: 'dense', name: 'Denser Clay', max: 9, w: 12, text: 'Every tile you clear gives [c:+4 Clay].' },
  { id: 'draft', name: 'Better Draft', max: 9, w: 12, text: '[f:+4 Fire] on every clear.' },
  { id: 'patience', name: 'Slow Cooling', max: 2, w: 8, text: 'Your streak survives [k:1 more miss].' },
  { id: 'guild', name: 'Guild Training', max: 9, w: 10, text: 'Every pattern goes up [k:1 level].' },
  { id: 'purse', name: 'Regular Customers', max: 3, w: 10, text: 'Earn [g:2 extra coins] after every firing.' },
  { id: 'stall', name: 'Bigger Stall', max: 2, w: 7, text: 'The market offers [k:1 more tool].' },
  { id: 'haggle', name: 'Haggling', max: 2, w: 8, text: 'Everything in the market costs [g:1 coin less].' },
];
export const PERK = byId(PERKS);

// ---------------------------------------------------------------- patrons

export const PATRONS = [
  { id: 'miser', name: 'The Miser', from: 1, text: 'No tosses.' },
  { id: 'gardener', name: 'The Gardener', from: 1, text: 'Two weeds sprout after every tray. Weeds score nothing.' },
  { id: 'duke', name: 'The Hasty Duke', from: 1, text: '2 fewer trays.' },
  { id: 'rival', name: 'The Rival', from: 1, text: '{color} tiles score nothing.' },
  { id: 'mason', name: 'The Mason', from: 1, text: 'Starts with 8 bricks on the board. A brick takes two clears to remove.' },
  { id: 'masked', name: 'The Masked Guest', from: 1, text: 'You see only one shape at a time.' },
  { id: 'dancer', name: 'The Dancer', from: 1, text: 'The board makes a quarter turn after every tray.' },
  { id: 'abbot', name: 'The Abbot', from: 2, text: 'Single lines give only half their heat.' },
  { id: 'architect', name: 'The Architect', from: 2, text: 'The outermost rows and columns never clear.' },
  { id: 'twins', name: 'The Twins', from: 2, text: 'Trays hold only 2 shapes. You get 3 more trays.' },
  { id: 'frost', name: 'The Frost Envoy', from: 2, text: 'The kiln loses 8% of its heat after every tray.' },
  { id: 'giant', name: 'The Giant', from: 2, text: 'Wants 50% more heat.' },
  { id: 'critic', name: 'The Critic', from: 3, text: 'Every pattern counts as level 1.' },
  { id: 'friar', name: 'The Grey Friar', from: 3, text: 'Colors and glazes do nothing.' },
  { id: 'collector', name: 'The Collector', from: 3, text: 'Borrows your most expensive tool for the night.' },
];
export const PATRON = byId(PATRONS);

export const EMPRESS = { id: 'empress', name: 'The Empress', text: 'Brings the demands of two patrons.' };

// Pairs the Empress can bring: hard, but never hopeless.
export const EMPRESS_PAIRS = [
  ['gardener', 'abbot'], ['rival', 'frost'], ['mason', 'dancer'], ['masked', 'frost'],
  ['architect', 'gardener'], ['dancer', 'rival'], ['miser', 'mason'], ['critic', 'gardener'],
  ['masked', 'rival'], ['dancer', 'abbot'], ['friar', 'mason'], ['giant', 'dancer'],
];

// ---------------------------------------------------------------- workshops (starting setups)

const STANDARD_BAG = [
  'dot', 'h2', 'v2', 'h3', 'v3', 'h4', 'v4', 'h5', 'v5', 'q2', 'q2', 'q3', 'r23', 'r32',
  'c1', 'c2', 'c3', 'c4', 'l1', 'l2', 'j1', 'j2', 't1', 't3', 's1', 'z2', 'b1', 'b3',
];

export const WORKSHOPS = [
  {
    id: 'corner', name: 'Corner Studio', bag: STANDARD_BAG,
    text: 'A balanced bag of 28 shapes. The place to start.',
    unlock: null,
  },
  {
    id: 'long', name: 'The Long House',
    bag: ['h2', 'v2', 'h3', 'h3', 'v3', 'v3', 'h4', 'h4', 'v4', 'v4', 'h5', 'v5', 'q2', 'q2', 'q3', 'r23', 'r23', 'r32', 'r32', 'c1', 'c2', 'c3', 'c4', 'dot'],
    tosses: -1,
    text: 'Bars, bricks and squares. No hooks, tees or zigzags. 1 fewer toss.',
    unlock: { key: 'day', at: 3, text: 'Reach Wednesday' },
  },
  {
    id: 'twotone', name: 'Two-Tone Studio', bag: STANDARD_BAG, colors: [COBALT, TOMATO],
    text: 'Every shape starts cobalt or tomato. Great for color tools.',
    unlock: { key: 'day', at: 4, text: 'Reach Thursday' },
  },
  {
    id: 'pebble', name: 'Pebble Yard',
    bag: ['dot', 'dot', 'h2', 'h2', 'v2', 'v2', 'h3', 'h3', 'v3', 'v3', 'h4', 'v4', 'c1', 'c2', 'c3', 'c4', 'c1', 'c3', 'q2', 'q2', 'q2', 'd1', 'd2', 't1', 't2', 'l1', 'j2', 's1'],
    hand: 4,
    text: 'Small shapes, four to a tray.',
    unlock: { key: 'lines', at: 4, text: 'Clear 4 lines at once' },
  },
  {
    id: 'attic', name: 'The Attic', bag: STANDARD_BAG, shelf: 1, trays: -1,
    text: 'Room for 6 tools, but 1 fewer tray every firing.',
    unlock: { key: 'day', at: 6, text: 'Reach Saturday' },
  },
  {
    id: 'pawnshop', name: 'The Pawnshop', bag: STANDARD_BAG, coins: 14, tool: 'pig', markup: 1,
    text: 'Start with 14 coins and a Ceramic Pig. Everything costs 1 more.',
    unlock: { key: 'wins', at: 1, text: 'Finish a festival' },
  },
];
export const WORKSHOP = byId(WORKSHOPS);

export const YEARS = [
  { n: 1, text: 'The first festival.' },
  { n: 2, text: 'Targets are 25% higher.' },
  { n: 3, text: 'Targets are 50% higher. 1 fewer toss.' },
  { n: 4, text: 'Targets are 75% higher. 1 fewer toss. Everything costs 1 more.' },
  { n: 5, text: 'Targets are doubled. 1 fewer toss. Everything costs 1 more. 1 fewer tray.' },
];
