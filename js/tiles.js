// The crowns: what sits on your shelf and does something on every clear.
//
// On screen they are crowns. In the code they are still called tiles, their name before 2.6, so
// run.tiles, TILE and the `.tile` class keep working. Every crown has a rarity (`tier`) and
// belongs to one build, two for a duo, or none for a wild one. A build is a way to play that a
// handful of crowns push together: they set things up, pay off, grow, or change a rule.
//
// Hooks (all optional). `me` is the crown on the shelf, with its own counter `me.n`.
//   mods              flat changes: trays, swaps, hand (blocks to place per tray), deal (extra
//                     blocks dealt, you leave some out), comboBoost, grace, pockets (booster slots)
//   square(s, c, me)  once per cleared square; return { points, boost, times, coin }
//   steps(c, me)      extra combo steps this clear earns, counted before its Boost
//   score(c, me)      once per clear, left to right along the shelf
//   miss(me, run)     a block was placed and cleared nothing
//   placed(p, me, run) a block went on the board: p = { piece, shape, cells }
//   swap(me, run, piece)  a block was swapped
//   used(me, run, id) a booster was used
//   start(run, me)    a level starts
//   endTray(api, me), endLevel(run, me, api), endStage(run, me, api)
//   newSet(run, me, api)  all the trays were used in a fight against the clock, and they come back
//   pay(run, me)      coins when a level is won
//   sold(me, run, gone)  another crown was sold
//   spent(me, run, n) coins were spent in the shop
//   badge(me, run), ready(me, run)   what the crown shows on the shelf
//   tap               the crown does something when you tap it: { word, target, when }. target is
//                     'shape' (a block in the tray), 'color', 'paint' (a block, then a color), 'bag'
//                     (a block in the bag) or none; when is 'play', 'shop' or 'any'. What it does is
//                     in engine.js.
// Many crowns are rules the engine checks for by id: those have no hooks here.
//
// Other fields. `grows`: its counter is Boost or Points it gains for good, which a Double Yolk doubles.
// `copies`: it works as another crown (see acting in engine.js). `boss`: a boss crown, which opens the
// first time that boss is beaten (unlocks.js); `hidden` keeps its name out of the book until then.
//
// Text markup: [p:..] points  [b:..] boost  [x:..] boost multiplier  [g:..] coins  [k:..] keyword

import { ALL_COLORS, BLUE, BURST_TIMES, CHAMELEON_POINTS, DRUM_TOP, DUST_LEFT, GREEN, GROW_BOOST, GROW_POINTS, GUMDROPS, LEMONADES, LEVEL_BOOST, LEVEL_POINTS, LEVEL_TIMES, PURPLE, RACE_TIMES, RAFFLES, RED, SOFT_LANDING, VENDING, YELLOW, fmtTimes } from './content.js';
import { MAP } from './maps.js';
import { SHAPES } from './shapes.js';

const byId = (list) => Object.fromEntries(list.map((x) => [x.id, x]));

// ---------------------------------------------------------------- rarities

/** Brick, Stack, Tower, Monument: what each costs and how often the shop shows one (Towers more later on). */
export const RARITIES = [
  { id: 'brick', name: 'Brick', cost: 4, w: 60 },
  { id: 'stack', name: 'Stack', cost: 6, w: 30 },
  { id: 'tower', name: 'Tower', cost: 8, w: 10 },
  { id: 'monument', name: 'Monument', cost: 12, w: 0 },
];
export const TIERS = RARITIES.map((r) => r.name);
const [B, S, T, M] = [0, 1, 2, 3];

// ---------------------------------------------------------------- builds

export const BUILDS = [
  { id: 'streak', name: 'Streak', colors: ['#ffc35a', '#ff7a12'], pitch: 'Clear with nearly every block and keep the combo alive.' },
  { id: 'bigpop', name: 'Big Pop', colors: ['#ff8a9e', '#e8213f'], pitch: 'Fill the board, then pop lots of lines at once.' },
  { id: 'brink', name: 'Brink', colors: ['#c79bff', '#6d2bd9'], pitch: 'Keep the board packed and let misses charge you up.' },
  { id: 'paint', name: 'Paint', colors: ['#ffa6d8', '#e8318c'], pitch: 'Make your bag one color and clear lines of it.' },
  { id: 'rainbow', name: 'Rainbow', colors: ['#9ef0ff', '#2a8cf0'], pitch: 'Mix every color in each clear.' },
  { id: 'tiny', name: 'Tiny', colors: ['#a6f5cf', '#18b07c'], pitch: 'Play lots of small blocks.' },
  { id: 'heavy', name: 'Heavy', colors: ['#ffc79a', '#b4561c'], pitch: 'Big blocks make big clears.' },
  { id: 'spots', name: 'Spots', colors: ['#fff08a', '#e3a400'], pitch: 'Some spaces on the board are worth more. Clear those.' },
  { id: 'jewels', name: 'Jewels', colors: ['#a8f6ff', '#0aa5c8'], pitch: 'Fill your bag with effects.' },
  { id: 'juggle', name: 'Juggle', colors: ['#d4ff8a', '#5bb31c'], pitch: 'Swap and shape your trays so you always get the block you want.' },
  { id: 'coins', name: 'Coins', colors: ['#ffe58a', '#e08a00'], pitch: 'Save up coins and turn them into score.' },
  { id: 'toolbox', name: 'Toolbox', colors: ['#9fc2ff', '#2a5ae8'], pitch: 'Boosters, boosters, boosters.' },
  { id: 'tempo', name: 'Tempo', colors: ['#8ff0e2', '#0f9488'], pitch: 'Score at the right moment of the level.' },
  { id: 'encore', name: 'Encore', colors: ['#f2a6ff', '#a22fc2'], pitch: 'Play the same pattern again and again.' },
  { id: 'court', name: 'Court', colors: ['#ffd98a', '#8a5a12'], pitch: 'Crowns that work with your other crowns.' },
];
export const BUILD = byId(BUILDS);

// ---------------------------------------------------------------- little helpers for the words

const x = (n) => `\u00d7${fmtTimes(n)}`;
const plus = (n) => `+${n}`;
/** "Now +12 Boost" for crowns that grow. */
/** The small blocks in your bag (3 squares or fewer), not counting ones that only last a tray, and the big ones (5 or more). */
const smallInBag = (run) => run.bag.filter((p) => !p.temp && SHAPES[p.shape]?.size <= 3).length;
const bigInBag = (run) => run.bag.filter((p) => !p.temp && SHAPES[p.shape]?.size >= 5).length;
/** How many different builds the crowns besides `me` belong to (a crown lent to a boss doesn't count). */
const buildsBesides = (run, me) => new Set(run.tiles.filter((t) => t.uid !== me?.uid && !t.lent).flatMap((t) => TILE[t.id]?.builds || [])).size;
/** Purple squares a Grape Pop needs for a booster. */
const GRAPES = 6;
const nowBoost = (me) => (me?.n ? ` Now [b:+${me.n} Boost].` : '');
const nowPoints = (me) => (me?.n ? ` Now [p:+${me.n} Points].` : '');
/** How far a crown that grows for good can go: twice as far while you own a Double Yolk, or a crown working as one. */
export const growLimit = (run, cap) => cap * (run?.tiles?.some((t) => t.id === 'yolk' || t.copy === 'yolk') ? 2 : 1);
/** Crowns that grow for good stop at a cap: "Up to +10 Boost. Now +6 Boost.", then "Maxed out at +10 Boost." */
const grownBoost = (me, run) => { const cap = growLimit(run, GROW_BOOST); return me?.n >= cap ? ` Maxed out at [b:+${cap} Boost].` : ` Up to [b:+${cap} Boost].${nowBoost(me)}`; };
const grownPoints = (me, run) => { const cap = growLimit(run, GROW_POINTS); return me?.n >= cap ? ` Maxed out at [p:+${cap} Points].` : ` Up to [p:+${cap} Points].${nowPoints(me)}`; };
const playing = (run) => !!run && run.phase === 'play' && !!run.level;
/** How full the board is, from 0 to 1. */
const fullness = (run) => run.level.board.filter(Boolean).length / (MAP[run.map] || MAP.classic).cells.length;
/** The most squares of any one color among the cleared ones. */
const mainColor = (c) => Math.max(...ALL_COLORS.map((k) => c.count(k)));
/** How many blocks of the bag have each color, not counting ones that only last a tray. */
const bagColors = (run) => ALL_COLORS.map((k) => run.bag.filter((p) => !p.temp && p.color === k).length);
/** ×1 Boost and `step` more for each thing counted this level, up to a limit. */
const counted = (step, n, top = LEVEL_TIMES) => Math.min(top, 1 + step * n);
/** ×`step` for each booster or swap used, up to a limit. */
const burst = (step, n) => Math.min(BURST_TIMES, step ** n);
/** The first `n` trays of a level, or its last. Against the clock every new set of trays has them. */
const early = (f, n) => f.trayNo - (f.from || 0) <= n;
const late = (f, n) => f.trayMax - f.trayNo < n;
/** Dye Pack: +1 Boost for every 5 blocks of the color the bag has most of. */
const dyed = (run) => Math.floor(Math.max(...bagColors(run)) / 5);
/** Teddy Bear: +1 Boost, and one more for every 2 bosses beaten. */
const teddyBoost = (run) => 1 + Math.floor((run.stats.bosses || 0) / 2);
/** Paint Balloon: how many of the five colors no block of the bag has. */
const colorsGone = (run) => bagColors(run).filter((n) => !n).length;

// ---------------------------------------------------------------- the crowns

export const TILES = [
  // ================================================ Streak: clear with nearly every block
  {
    id: 'trampoline', name: 'Trampoline', tier: B, builds: ['streak'],
    text: () => 'Each step of your combo gives [b:+3 Boost] instead of +1.',
    mods: { comboBoost: 2 },
  },
  {
    id: 'bubblewrap', name: 'Bubble Wrap', tier: B, builds: ['streak'],
    text: () => '[p:+10 Points] on every clear for each step of your combo.',
    score: (c) => c.combo > 0 && c.points(10 * c.combo),
  },
  {
    id: 'peashooter', name: 'Pea Shooter', tier: S, builds: ['streak'],
    text: () => 'Single lines get [b:+4 Boost].',
    score: (c) => c.pattern === 'single' && c.boost(4),
  },
  {
    id: 'jumprope', name: 'Jump Rope', tier: B, builds: ['streak'],
    text: () => 'Your combo survives [k:2 more misses] in a row.',
    mods: { grace: 2 },
  },
  {
    id: 'jackbox', name: 'Jack-in-the-Box', tier: S, builds: ['streak'],
    text: () => 'Every second step of your combo gets [x:\u00d72 Boost].',
    badge: (me, run) => (playing(run) ? `${run.level.combo % 2}/2` : '0/2'),
    ready: (me, run) => playing(run) && run.level.combo % 2 === 1,
    score: (c) => c.combo % 2 === 0 && c.times(2),
  },
  {
    id: 'parachute', name: 'Parachute', tier: S, builds: ['streak'],
    text: () => `Your combo starts every level at [k:${SOFT_LANDING}], and never drops below it.`,
  },
  {
    id: 'metronome', name: 'Metronome', tier: S, builds: ['streak'], n: 0, grows: true, cap: GROW_BOOST,
    text: (me, run) => `Gains [b:+2 Boost] for good each time your combo reaches 5.${grownBoost(me, run)}`,
    badge: (me) => plus(me.n),
    score: (c, me) => { if (c.combo === 5) me.n += 2; if (me.n) c.boost(me.n); },
  },
  {
    id: 'tally', name: 'Tally Counter', tier: S, builds: ['streak'],
    text: () => `[b:+1 Boost] on every clear for each clear you have made this level. Up to [b:+${LEVEL_BOOST} Boost].`,
    badge: (me, run) => (playing(run) ? plus(Math.min(LEVEL_BOOST, run.level.clears + 1)) : ''),
    score: (c) => c.boost(Math.min(LEVEL_BOOST, c.f.clears)),
  },
  {
    id: 'robot', name: 'Toy Robot', tier: S, builds: ['streak'],
    text: () => 'After each tray, fills [k:one gap] in your fullest line, but never the last gap.',
    endTray: (api, me) => api.fillGap(me),
  },
  {
    id: 'duster', name: 'Feather Duster', tier: S, builds: ['streak'], helps: 'coins',
    text: () => `Clears that leave [k:${DUST_LEFT} squares or fewer] on the board get [x:\u00d72 Boost]. All Clears get [x:\u00d73] instead of \u00d72, and pay [g:3 coins].`,
  },
  {
    id: 'rocket', name: 'Bottle Rocket', tier: T, builds: ['streak'],
    text: () => '[x:\u00d71 Boost], plus 0.2 for each step of your combo.',
    badge: (me, run) => (playing(run) ? x(1 + 0.2 * (run.level.combo + 1)) : ''),
    score: (c) => c.times(1 + 0.2 * c.combo),
  },
  {
    id: 'waterpistol', name: 'Water Pistol', tier: T, builds: ['streak'], helps: 'encore',
    text: () => 'Single lines get [x:\u00d72 Boost], but clears of 2 or more lines get [x:\u00d70.5].',
    score: (c) => c.times(c.lines === 1 ? 2 : 0.5),
  },
  {
    id: 'magnet', name: 'Super Magnet', tier: T, builds: ['streak'],
    text: () => 'Rows clear with [k:one square missing].',
  },
  {
    id: 'slinky', name: 'Slinky', tier: M, builds: ['streak'],
    text: () => 'Your combo [k:never breaks]: when it would, it loses 1 step instead. It carries into the next level.',
  },

  // ================================================ Big Pop: fill the board, pop many lines at once
  {
    id: 'megaphone', name: 'Megaphone', tier: B, builds: ['bigpop'],
    text: () => '[b:+2 Boost] for each line in the clear.',
    score: (c) => c.boost(2 * c.lines),
  },
  {
    id: 'pinwheel', name: 'Pinwheel', tier: B, builds: ['bigpop'],
    text: () => '[b:+3 Boost] for each [k:column] in the clear.',
    score: (c) => c.cols.length > 0 && c.boost(3 * c.cols.length),
  },
  {
    id: 'scoops', name: 'Double Scoop', tier: B, builds: ['bigpop'], helps: 'encore',
    text: () => 'Doubles (2 rows or 2 columns) get [b:+15 Boost].',
    score: (c) => c.pattern === 'double' && c.boost(15),
  },
  {
    id: 'bell', name: 'Strongman Bell', tier: B, builds: ['bigpop'], helps: 'coins',
    text: () => 'Each line after the first pays [g:1 coin].',
    score: (c) => c.lines >= 2 && c.coin(c.lines - 1),
  },
  {
    id: 'trophy', name: 'Trophy', tier: S, builds: ['bigpop'], n: 0, grows: true, cap: GROW_BOOST,
    text: (me, run) => `Gains [b:+3 Boost] for good each time you clear 3 or more lines at once.${grownBoost(me, run)}`,
    badge: (me) => plus(me.n),
    score: (c, me) => { if (c.lines >= 3) me.n += 3; if (me.n) c.boost(me.n); },
  },
  {
    id: 'kaleido', name: 'Kaleidoscope', tier: T, builds: ['bigpop'],
    text: () => '[x:\u00d71.75 Boost] when 2 or more lines clear, or [x:\u00d73] when they are rows and columns.',
    score: (c) => c.lines >= 2 && c.times(c.rows.length && c.cols.length ? 3 : 1.75),
  },
  {
    id: 'bowling', name: 'Bowling Pins', tier: T, builds: ['bigpop'], helps: 'heavy',
    text: () => 'Each line after the first gives [x:\u00d71.5 Boost].',
    score: (c) => c.lines > 1 && c.times(1.5 ** (c.lines - 1)),
  },
  {
    id: 'volcano', name: 'Volcano Kit', tier: M, builds: ['bigpop'], helps: 'brink',
    text: () => 'Full lines [k:wait] instead of clearing. Tap this crown to pop them all as one clear.',
    badge: (me, run) => (playing(run) && run.level.waiting ? `${run.level.waiting}` : ''),
    ready: (me, run) => playing(run) && run.level.waiting > 0,
    tap: { word: 'Pop them all', when: 'play' },
  },

  // ================================================ Brink: keep the board packed
  {
    id: 'soda', name: 'Shaken Soda', tier: B, builds: ['brink'], helps: 'bigpop',
    text: () => '[b:+1 Boost] for each miss since your last clear.',
    badge: (me, run) => (playing(run) && run.level.misses ? plus(run.level.misses) : ''),
    ready: (me, run) => playing(run) && run.level.misses >= 3,
    score: (c) => c.misses > 0 && c.boost(c.misses),
  },
  {
    id: 'backpack', name: 'Backpack', tier: B, builds: ['brink'],
    text: () => '[b:+1 Boost] for every 6 squares left on the board after the clear.',
    score: (c) => c.remaining >= 6 && c.boost(Math.floor(c.remaining / 6)),
  },
  {
    id: 'record', name: 'Vinyl Record', tier: B, builds: ['brink'],
    text: () => 'Squares give [p:+3 Points] for every tray they sat on the board.',
    square: (s) => s.age > 0 && { points: 3 * s.age },
  },
  {
    id: 'beanstalk', name: 'Beanstalk', tier: B, builds: ['brink'], helps: 'paint',
    text: () => 'After each tray, green squares grow in the [k:2 tightest gaps] on the board.',
    endTray: (api, me) => { api.grow(me, GREEN); api.grow(me, GREEN); },
  },
  {
    id: 'cooker', name: 'Pressure Cooker', tier: S, builds: ['brink'], n: 0, grows: true, cap: GROW_BOOST,
    text: (me, run) => `Gains [b:+1 Boost] for good after each tray that ends with the board half full.${grownBoost(me, run)}`,
    badge: (me) => plus(me.n),
    endTray: (api, me) => { if (api.fullness() >= 1 / 2) api.grew(me, 1); },
    score: (c, me) => me.n > 0 && c.boost(me.n),
  },
  {
    id: 'tightrope', name: 'Tightrope', tier: S, builds: ['brink'], helps: 'bigpop',
    text: () => '[x:\u00d71.5 Boost] if the board was half full before the clear.',
    ready: (me, run) => playing(run) && fullness(run) >= 0.4,
    score: (c) => c.before >= 0.5 * c.cells && c.times(1.5),
  },
  {
    id: 'balloon', name: 'Big Balloon', tier: S, builds: ['brink'], n: 0, grows: true, cap: GROW_POINTS,
    text: (me, run) => `Gains [p:+5 Points] for good with each miss. Pops if a clear empties the board.${grownPoints(me, run)}`,
    badge: (me) => plus(me.n),
    miss: (me) => { me.n += 5; },
    score: (c, me) => { if (me.n) c.points(me.n); if (c.remaining === 0) c.lose(me, 'popped'); },
  },
  {
    id: 'sardines', name: 'Sardine Tin', tier: T, builds: ['brink'],
    text: () => '[x:\u00d71 Boost], plus 0.02 for each square left on the board after the clear.',
    score: (c) => c.remaining > 0 && c.times(1 + 0.02 * c.remaining),
  },
  {
    id: 'slingshot', name: 'Slingshot', tier: T, builds: ['brink'], helps: 'bigpop',
    text: () => '[x:\u00d71 Boost], plus 0.2 for each miss since your last clear.',
    badge: (me, run) => (playing(run) && run.level.misses ? x(1 + 0.2 * run.level.misses) : ''),
    ready: (me, run) => playing(run) && run.level.misses >= 2,
    score: (c) => c.misses > 0 && c.times(1 + 0.2 * c.misses),
  },
  {
    id: 'safetynet', name: 'Safety Net', tier: M, builds: ['brink'],
    text: () => 'Once per tray, when no block fits, your [k:3 fullest lines] pop and score.',
  },

  // ================================================ Paint: one color everywhere
  {
    id: 'cherrypop', name: 'Cherry Pop', tier: B, builds: ['paint'],
    text: () => 'Red squares give [b:+2 Boost] in clears of 2 or more lines.',
    square: (s, c) => c.lines >= 2 && c.is(s, RED) && { boost: 2 },
  },
  {
    id: 'lemonpop', name: 'Lemon Pop', tier: B, builds: ['paint'], helps: 'coins', n: 0,
    text: (me) => `Every 5 yellow squares you clear pay [g:1 coin]. ${me?.n ?? 0} of 5 so far.`,
    badge: (me) => `${me.n}/5`,
    square: (s, c, me) => {
      if (!c.is(s, YELLOW)) return null;
      me.n++;
      if (me.n < 5) return null;
      me.n = 0;
      return { coin: 1 };
    },
  },
  {
    id: 'limepop', name: 'Lime Pop', tier: B, builds: ['paint'], n: 0, grows: true, cap: GROW_POINTS,
    text: (me, run) => `Gains [p:+1 Point] for good for each green square you clear.${grownPoints(me, run)}`,
    badge: (me) => plus(me.n),
    square: (s, c, me) => { if (c.is(s, GREEN)) me.n += 1; return null; },
    score: (c, me) => me.n > 0 && c.points(me.n),
  },
  {
    id: 'berrypop', name: 'Berry Pop', tier: B, builds: ['paint'], helps: 'streak',
    text: () => 'Every 2 blue squares in a clear count as [k:1 more combo step].',
    steps: (c) => Math.floor(c.count(BLUE) / 2),
  },
  {
    id: 'grapepop', name: 'Grape Pop', tier: B, builds: ['paint'], helps: 'toolbox', n: 0,
    text: (me) => `Every ${GRAPES} purple squares you clear give a random [k:booster], if there is room. ${Math.min(me?.n ?? 0, GRAPES)} of ${GRAPES} so far.`,
    badge: (me) => `${Math.min(me.n, GRAPES)}/${GRAPES}`,
    square: (s, c, me) => { if (c.is(s, PURPLE) && me.n < GRAPES) me.n++; return null; },
    score: (c, me) => { if (me.n >= GRAPES && c.gift(me)) me.n = 0; },
  },
  {
    id: 'brush', name: 'Paint Brush', tier: B, builds: ['paint'],
    text: () => 'Once per tray, tap this crown to [k:paint] a block in your tray any color, for good. Clears with 5 or more squares of one color get [b:+2 Boost].',
    ready: (me, run) => playing(run) && me.used !== run.stats.levels * 100 + run.level.trayNo,
    tap: { word: 'Paint a block', target: 'paint', when: 'play' },
    score: (c) => mainColor(c) >= 5 && c.boost(2),
  },
  {
    id: 'roller', name: 'Paint Roller', tier: S, builds: ['paint'],
    text: () => '[x:\u00d72 Boost] when a clear has 7 or more squares of one color.',
    score: (c) => mainColor(c) >= 7 && c.times(2),
  },
  {
    id: 'dye', name: 'Dye Pack', tier: S, builds: ['paint'],
    text: () => '[b:+1 Boost] on every clear for every 5 blocks of the color your bag has most of. After each level, [k:2 more blocks] turn that color.',
    badge: (me, run) => (run ? plus(dyed(run)) : ''),
    score: (c) => { const n = dyed(c.run); return n > 0 && c.boost(n); },
    endLevel: (run, me, api) => api.dye(me, 2),
  },
  {
    id: 'chameleon', name: 'Chameleon', tier: S, builds: ['paint'], n: 0,
    text: () => `After each clear, squares touching the cleared lines take their most common color. Each square it changes gives your next clear [p:+${CHAMELEON_POINTS} Points].`,
    badge: (me) => (me.n ? plus(me.n) : ''),
    ready: (me) => me.n > 0,
    score: (c, me) => { if (me.n) { c.points(me.n); me.n = 0; } },
  },
  {
    id: 'checkerboard', name: 'Checkerboard', tier: S, builds: ['paint'],
    text: () => '[x:\u00d72 Boost] when the clear has [k:2 colors or fewer].',
    score: (c) => { const n = c.colors(); return n > 0 && n <= 2 && c.times(2); },
  },
  {
    id: 'spraycan', name: 'Spray Can', tier: T, builds: ['paint'],
    text: () => '[x:\u00d71 Boost], plus 0.2 for each square of the main color past the fourth.',
    score: (c) => mainColor(c) > 4 && c.times(1 + 0.2 * (mainColor(c) - 4)),
  },
  {
    id: 'licorice', name: 'Licorice Rope', tier: T, builds: ['paint'],
    text: () => '[x:\u00d73 Boost] for each line that is all one color.',
    score: (c) => { const n = c.mono().length; if (n) c.times(3 ** n); },
  },
  {
    id: 'easel', name: 'Easel', tier: M, builds: ['paint'], n: null,
    text: (me) => `Every block you are dealt comes in [k:one color], and its squares give [p:+8 Points]. Tap this crown to choose the color, once a level.${me?.n != null ? ` Now [k:${['red', 'yellow', 'green', 'blue', 'purple'][me.n]}].` : ''}`,
    tap: { word: 'Choose a color', target: 'color', when: 'play' },
    square: (s, c, me) => me.n != null && c.is(s, me.n) && { points: 8 },
  },

  // ================================================ Rainbow: every color in each clear
  {
    id: 'gumball', name: 'Gumball Machine', tier: B, builds: ['rainbow'],
    text: () => 'Clears with 4 or more colors get [b:+5 Boost].',
    score: (c) => c.colors() >= 4 && c.boost(5),
  },
  {
    id: 'crayons', name: 'Crayon Box', tier: B, builds: ['rainbow'],
    text: () => 'The blocks in your tray always come in [k:different colors]. Each color in a clear gives [p:+6 Points].',
    score: (c) => c.points(6 * c.colors()),
  },
  {
    id: 'confetti', name: 'Confetti', tier: B, builds: ['rainbow'], helps: 'coins',
    text: () => 'Clears with all five colors pay [g:2 coins].',
    score: (c) => c.colors() >= 5 && c.coin(2),
  },
  {
    id: 'beachball', name: 'Beach Ball', tier: B, builds: ['rainbow'], helps: 'jewels',
    text: () => 'Rainbow squares give [p:+40 Points].',
    square: (s) => s.effect === 'rainbow' && { points: 40 },
  },
  {
    id: 'sprinkles', name: 'Rainbow Sprinkles', tier: S, builds: ['rainbow'], helps: 'jewels',
    text: () => 'After each level, a random block in your bag becomes [k:Rainbow].',
    endLevel: (run, me, api) => api.enchant(me, 'rainbow'),
  },
  {
    id: 'disco', name: 'Disco Ball', tier: S, builds: ['rainbow'],
    text: () => '[x:\u00d72 Boost] when a clear has all five colors.',
    score: (c) => c.colors() >= 5 && c.times(2),
  },
  {
    id: 'stainedglass', name: 'Stained Glass', tier: S, builds: ['rainbow'],
    text: () => '[b:+8 Boost] for each cleared line that holds 4 or more colors.',
    score: (c) => { const n = c.lineList().filter((line) => c.colors(line) >= 4).length; if (n) c.boost(8 * n); },
  },
  {
    id: 'prism', name: 'Prism', tier: T, builds: ['rainbow'], helps: 'jewels',
    text: () => 'Rainbow squares give [x:\u00d71.5 Boost].',
    square: (s) => s.effect === 'rainbow' && { times: 1.5 },
  },
  {
    id: 'pinata', name: 'Pi\u00f1ata', tier: T, builds: ['rainbow'],
    text: () => '[x:\u00d71 Boost], plus 0.25 for each color past the second.',
    score: (c) => c.colors() > 2 && c.times(1 + 0.25 * (c.colors() - 2)),
  },
  {
    id: 'unicorn', name: 'Unicorn', tier: M, builds: ['rainbow'], helps: 'paint',
    text: () => 'Every square counts as [k:every color], and every clear gets [x:\u00d71.3 Boost].',
    score: (c) => c.times(1.3),
  },

  // ================================================ Tiny: lots of small blocks
  {
    id: 'marbles', name: 'Marbles', tier: B, builds: ['tiny'],
    text: () => '[b:+12 Boost] when a block of 3 squares or fewer makes the clear.',
    score: (c) => c.size > 0 && c.size <= 3 && c.boost(12),
  },
  {
    id: 'jellybeans', name: 'Jellybeans', tier: B, builds: ['tiny'],
    text: () => `[p:+10 Points] on every clear for each block of 3 squares or fewer you placed this level. Up to [p:+${LEVEL_POINTS} Points].`,
    badge: (me, run) => (playing(run) && run.level.small ? plus(Math.min(LEVEL_POINTS, 10 * run.level.small)) : ''),
    score: (c) => c.f.small > 0 && c.points(Math.min(LEVEL_POINTS, 10 * c.f.small)),
  },
  {
    id: 'antfarm', name: 'Ant Farm', tier: B, builds: ['tiny'],
    text: () => '[p:+5 Points] on every clear for each block of 3 squares or fewer in your bag. Block Packs show [k:1 more], and only small ones.',
    badge: (me, run) => (run ? plus(5 * smallInBag(run)) : ''),
    score: (c) => { const n = smallInBag(c.run); return n > 0 && c.points(5 * n); },
  },
  {
    id: 'gumdrop', name: 'Gumdrop', tier: S, builds: ['tiny'],
    text: () => `Every tray comes with [k:${GUMDROPS} bonus 1-square blocks]. They never break your combo.`,
  },
  {
    id: 'lunchbox', name: 'Lunchbox', tier: S, builds: ['tiny'], helps: 'juggle',
    text: () => 'Trays hold [k:4 blocks].',
    mods: { hand: 1 },
  },
  {
    id: 'tweezers', name: 'Tweezers', tier: S, builds: ['tiny'], helps: 'juggle', n: 0,
    text: (me) => `Once per tray, tap this crown to turn a block in your tray into a [k:1-square block], just for this tray. Your next clear gets [b:+8 Boost].${nowBoost(me)}`,
    badge: (me) => (me.n ? plus(me.n) : ''),
    ready: (me, run) => playing(run) && me.used !== run.stats.levels * 100 + run.level.trayNo,
    score: (c, me) => { if (me.n) { c.boost(me.n); me.n = 0; } },
    tap: { word: 'Pick a block', target: 'shape', when: 'play' },
  },
  {
    id: 'mousetrap', name: 'Mouse Trap', tier: T, builds: ['tiny'],
    text: () => '[x:\u00d72.5 Boost] when a block of 3 squares or fewer makes the clear.',
    score: (c) => c.size > 0 && c.size <= 3 && c.times(2.5),
  },
  {
    id: 'abacus', name: 'Abacus', tier: T, builds: ['tiny'],
    text: () => `[x:\u00d71 Boost], plus 0.1 for each block of 3 squares or fewer you placed this level. Up to [x:${x(LEVEL_TIMES)} Boost].`,
    badge: (me, run) => (playing(run) && run.level.small ? x(counted(0.1, run.level.small)) : ''),
    score: (c) => c.f.small > 0 && c.times(counted(0.1, c.f.small)),
  },
  {
    id: 'matryoshka', name: 'Matryoshka', tier: M, builds: ['tiny'], n: 0,
    text: (me) => `Placing a block of 3 squares or fewer gives your next clear [b:+5 Boost], and puts a [k:new block] in its place in the tray. Each slot refills up to twice a tray.${nowBoost(me)}`,
    badge: (me) => (me.n ? plus(me.n) : ''),
    placed: (p, me) => { if (p.shape.size <= 3) me.n += 5; },
    score: (c, me) => { if (me.n) { c.boost(me.n); me.n = 0; } },
  },

  // ================================================ Heavy: big blocks, big clears
  {
    id: 'anvil', name: 'Anvil', tier: B, builds: ['heavy'],
    text: () => '[b:+6 Boost] when a block of 5 squares or more makes the clear.',
    score: (c) => c.size >= 5 && c.boost(6),
  },
  {
    id: 'bulldozer', name: 'Bulldozer', tier: B, builds: ['heavy'],
    text: () => '[p:+3 Points] on every clear for each block of 5 squares or more in your bag. Block Packs show [k:1 more], and only big ones.',
    badge: (me, run) => (run ? plus(3 * bigInBag(run)) : ''),
    score: (c) => { const n = bigInBag(c.run); return n > 0 && c.points(3 * n); },
  },
  {
    id: 'stamp', name: 'Rubber Stamp', tier: B, builds: ['heavy'],
    text: () => 'Squares of the block that made the clear give [p:+10 Points].',
    square: (s) => s.fresh && { points: 10 },
  },
  {
    id: 'bento', name: 'Bento Box', tier: B, builds: ['heavy'],
    text: () => '[p:+100 Points] when a Square, Slab or Crate block makes the clear.',
    score: (c) => c.family === 'box' && c.points(100),
  },
  {
    id: 'straw', name: 'Twisty Straw', tier: B, builds: ['heavy'],
    text: () => 'Straight blocks give [b:+2 Boost] for each of their squares when they make a clear.',
    score: (c) => c.family === 'bar' && c.boost(2 * c.size),
  },
  {
    id: 'camera', name: 'Instant Camera', tier: S, builds: ['heavy'],
    text: () => 'Squares of the block that made the clear [k:score twice].',
  },
  {
    id: 'piledriver', name: 'Pile Driver', tier: S, builds: ['heavy'], n: 0, grows: true, cap: GROW_BOOST,
    text: (me, run) => `Gains [b:+1 Boost] for good each time a block of 6 squares or more makes a clear.${grownBoost(me, run)}`,
    badge: (me) => plus(me.n),
    score: (c, me) => { if (c.size >= 6) me.n += 1; if (me.n) c.boost(me.n); },
  },
  {
    id: 'steamroller', name: 'Steamroller', tier: S, builds: ['heavy'],
    text: () => 'Blocks of 5 squares or more may go over [k:1 square] on the board, crushing it.',
  },
  {
    id: 'wrecker', name: 'Wrecking Ball', tier: T, builds: ['heavy'],
    text: () => 'Blocks of 5 squares or more get [x:\u00d72 Boost] when they make a clear, and 8 or more [x:\u00d73].',
    score: (c) => c.size >= 5 && c.times(c.size >= 8 ? 3 : 2),
  },
  {
    id: 'meteor', name: 'Meteor', tier: T, builds: ['heavy'],
    text: () => '[x:\u00d71 Boost], plus 0.15 for each square of the placed block inside the cleared lines.',
    score: (c) => { const n = c.squares.filter((s) => s.fresh).length; if (n) c.times(1 + 0.15 * n); },
  },
  {
    id: 'gong', name: 'Gong', tier: M, builds: ['heavy'],
    text: () => 'Clears made by blocks of 5 squares or more [k:score 3 times].',
  },

  // ================================================ Spots: some spaces are worth more
  {
    id: 'train', name: 'Toy Train', tier: B, builds: ['spots'],
    text: () => 'Squares cleared on the edge of the board give [p:+8 Points].',
    square: (s, c) => c.map.edge.has(s.i) && { points: 8 },
  },
  {
    id: 'pinball', name: 'Pinball Bumpers', tier: S, builds: ['spots'],
    text: () => 'Squares cleared in a corner of the board give [p:+30 Points] and [b:+4 Boost].',
    square: (s, c) => c.map.corner.has(s.i) && { points: 30, boost: 4 },
  },
  {
    id: 'treasuremap', name: 'Treasure Map', tier: B, builds: ['spots'], helps: 'coins',
    text: () => 'There is an [k:X] on the board. Clearing the square on it pays [g:3 coins], then the X moves.',
    square: (s, c) => s.i === c.f.x && c.dig() && { coin: 3 },
  },
  {
    id: 'dartboard', name: 'Dartboard', tier: B, builds: ['spots'],
    text: () => 'The [k:4 middle spaces] of the board give [b:+4 Boost] each when cleared.',
    square: (s, c) => c.middle.has(s.i) && { boost: 4 },
  },
  {
    id: 'cat', name: 'Sleepy Cat', tier: S, builds: ['spots'],
    text: () => 'Naps on one space of the board. Clear the square under it for [x:\u00d73 Boost]. Then it moves.',
    square: (s, c) => s.i === c.f.cat && c.wakeCat() && { times: 3 },
  },
  {
    id: 'starstickers', name: 'Star Stickers', tier: S, builds: ['spots'],
    text: () => 'The corners of the board become [k:star spaces]. A square that pops on a star gives [x:\u00d71.2 Boost].',
  },
  {
    id: 'telescope', name: 'Telescope', tier: S, builds: ['spots'],
    text: () => 'The 4 middle spaces become [k:star spaces]. Squares that pop on a star give [x:\u00d71.5 Boost] instead of \u00d71.2.',
  },
  {
    id: 'hulahoop', name: 'Hula Hoop', tier: S, builds: ['spots'], n: 0, grows: true, cap: GROW_BOOST,
    text: (me, run) => `Gains [b:+1 Boost] for good for each edge row or column you clear.${grownBoost(me, run)}`,
    badge: (me) => plus(me.n),
    score: (c, me) => { me.n += c.edge; if (me.n) c.boost(me.n); },
  },
  {
    id: 'compass', name: 'Compass', tier: T, builds: ['spots'],
    text: () => '[x:\u00d72.5 Boost] for each edge row or column in the clear.',
    score: (c) => c.edge > 0 && c.times(2.5 ** c.edge),
  },
  {
    id: 'magnifier', name: 'Magnifying Glass', tier: T, builds: ['spots'],
    text: () => 'The 4 middle spaces become [k:star spaces]. Squares on a star, the cat or the X [k:score twice].',
  },
  {
    id: 'snowglobe', name: 'Snow Globe', tier: M, builds: ['spots'],
    text: () => 'Every third space on the edge of the board is a [k:star space]. A square that pops on a star gives [x:\u00d71.2 Boost].',
  },

  // ================================================ Jewels: effects everywhere
  {
    id: 'polish', name: 'Gem Polish', tier: B, builds: ['jewels'],
    text: () => 'Gem squares give [p:+40 Points] more.',
    square: (s) => s.effect === 'gem' && { points: 40 },
  },
  {
    id: 'battery', name: 'Battery', tier: B, builds: ['jewels'],
    text: () => 'Zap squares give [b:+2 Boost] more.',
    square: (s) => s.effect === 'zap' && { boost: 2 },
  },
  {
    id: 'sequins', name: 'Sequins', tier: B, builds: ['jewels'],
    text: () => '[b:+1 Boost] for each square with an effect in the clear.',
    square: (s) => !!s.effect && { boost: 1 },
  },
  {
    id: 'beadjar', name: 'Bead Jar', tier: B, builds: ['jewels'],
    text: () => 'Effect Packs show [k:2 more], and effect cards cost [g:2 coins] less.',
  },
  {
    id: 'jellymold', name: 'Jelly Mold', tier: S, builds: ['jewels'],
    text: () => 'Jelly squares bounce back [k:twice], and give [b:+5 Boost] each time they pop.',
    square: (s) => s.effect === 'jelly' && { boost: 5 },
  },
  {
    id: 'clover', name: 'Four-Leaf Clover', tier: S, builds: ['jewels'], helps: 'coins',
    text: () => 'Lucky squares [k:always] pay.',
  },
  {
    id: 'rhinestones', name: 'Rhinestone Kit', tier: S, builds: ['jewels'],
    text: () => 'After each level, a plain block in your bag gets a random [k:effect].',
    endLevel: (run, me, api) => api.enchant(me),
  },
  {
    id: 'bracelet', name: 'Charm Bracelet', tier: T, builds: ['jewels'],
    text: () => '[x:\u00d71.25 Boost] for each different effect in the clear.',
    score: (c) => { const n = new Set(c.squares.map((s) => s.effect).filter(Boolean)).size; if (n) c.times(1.25 ** n); },
  },
  {
    id: 'glitterbomb', name: 'Glitter Bomb', tier: T, builds: ['jewels'],
    text: () => 'Glitter squares give [x:\u00d71.3 Boost] instead of \u00d71.2. After each boss, [k:a plain block] in your bag gets Glitter.',
    endStage: (run, me, api) => { api.enchant(me, 'glitter'); },
  },
  {
    id: 'chest', name: 'Treasure Chest', tier: M, builds: ['jewels'],
    text: () => 'Every effect works [k:twice]. After each boss, a plain block in your bag gets one.',
    endStage: (run, me, api) => { api.enchant(me); },
  },

  // ================================================ Juggle: get the block you want
  {
    id: 'yoyo', name: 'Yo-yo', tier: B, builds: ['juggle'],
    text: () => '[k:+5 swaps] every level.',
    mods: { swaps: 5 },
  },
  {
    id: 'recycler', name: 'Recycle Bin', tier: B, builds: ['juggle'], n: 0, grows: true, cap: GROW_POINTS,
    text: (me, run) => `Gains [p:+10 Points] for good each time you swap a block.${grownPoints(me, run)}`,
    badge: (me) => plus(me.n),
    swap: (me) => { me.n += 10; },
    score: (c, me) => me.n > 0 && c.points(me.n),
  },
  {
    id: 'periscope', name: 'Periscope', tier: B, builds: ['juggle'],
    text: () => 'You can see the blocks of your [k:next tray], and every clear gets [b:+2 Boost].',
    score: (c) => c.boost(2),
  },
  {
    id: 'shredder', name: 'Paper Shredder', tier: S, builds: ['juggle'],
    text: () => 'In every shop, tap this crown to take [k:1 block] out of your bag, [k:for good] and for free.',
    badge: (me, run) => (run?.phase === 'shop' && !run.shop.smashed ? 'Free' : ''),
    ready: (me, run) => run?.phase === 'shop' && !run.shop.smashed,
    tap: { word: 'Remove a block', target: 'bag', when: 'shop' },
  },
  {
    id: 'wagon', name: 'Toy Wagon', tier: S, builds: ['juggle'],
    text: () => 'Trays hold [k:1 extra block]. You choose which one to leave out.',
    mods: { deal: 1 },
  },
  {
    id: 'spinner', name: 'Fidget Spinner', tier: S, builds: ['juggle'],
    text: () => '[k:Tap a block] in your tray to turn it.',
  },
  {
    id: 'cubby', name: 'Cubby Hole', tier: S, builds: ['juggle'],
    text: (me) => `Tap this crown to put a block from your tray away, and again to [k:bring it back], even trays later. A clear it makes then gets [x:\u00d72 Boost].${me?.held ? ' Holding one now.' : ''}`,
    badge: (me) => (me.held ? '1' : ''),
    ready: (me, run) => playing(run) && !!me.held,
    score: (c, me) => c.piece != null && me.back?.includes(c.piece) && c.times(2),
    tap: { word: 'Put one away', target: 'shape', when: 'play' },
  },
  {
    id: 'boomerang', name: 'Boomerang', tier: S, builds: ['juggle'], helps: 'tiny',
    text: () => 'The last block to make a clear in a tray [k:comes back] in the next one, as a bonus block.',
  },
  {
    id: 'pins', name: 'Juggling Pins', tier: S, builds: ['juggle'], n: 0,
    text: (me) => `Each swap gives [b:+10 Boost] to your next clear.${nowBoost(me)}`,
    badge: (me) => (me.n ? plus(me.n) : ''),
    ready: (me) => me.n > 0,
    swap: (me) => { me.n += 10; },
    score: (c, me) => { if (me.n) { c.boost(me.n); me.n = 0; } },
  },
  {
    id: 'fannypack', name: 'Fanny Pack', tier: T, builds: ['juggle'],
    text: () => '[x:\u00d71 Boost], plus 0.07 for each block your bag has fewer than it started with.',
    badge: (me, run) => (run && run.start > run.bag.length ? x(1 + 0.07 * (run.start - run.bag.length)) : ''),
    score: (c) => c.run.start > c.run.bag.length && c.times(1 + 0.07 * (c.run.start - c.run.bag.length)),
  },
  {
    id: 'shuffler', name: 'Card Shuffler', tier: T, builds: ['juggle'], n: 0,
    text: () => `[k:+2 swaps] every level. Each swap this tray gives your next clear [x:\u00d71.5 Boost]. Up to [x:${x(BURST_TIMES)} Boost].`,
    mods: { swaps: 2 },
    badge: (me) => (me.n ? x(burst(1.5, me.n)) : ''),
    ready: (me) => me.n > 0,
    swap: (me) => { me.n++; },
    score: (c, me) => { if (me.n) { c.times(burst(1.5, me.n)); me.n = 0; } },
    endTray: (api, me) => { me.n = 0; },
  },
  {
    id: 'crystalball', name: 'Crystal Ball', tier: M, builds: ['juggle'],
    text: () => 'Every tray shows [k:6 blocks]. Place any 4 of them.',
    mods: { deal: 2, hand: 1 },
  },

  // ================================================ Coins: save up and cash in
  {
    id: 'tipjar', name: 'Tip Jar', tier: B, builds: ['coins'],
    text: () => 'Earn [g:2 extra coins] after every level.',
    pay: () => 2,
  },
  {
    id: 'piggy', name: 'Piggy Bank', tier: B, builds: ['coins'],
    text: () => 'After each level, earn [g:1 coin] for every 5 you hold, up to 5.',
    pay: (run) => Math.min(5, Math.floor(run.coins / 5)),
  },
  {
    id: 'detector', name: 'Metal Detector', tier: B, builds: ['coins'], n: 0,
    text: (me) => `Every 20 squares you clear pay [g:1 coin]. ${me?.n ?? 0} of 20 so far.`,
    badge: (me) => `${me.n}/20`,
    square: (s, c, me) => { me.n++; if (me.n < 20) return null; me.n = 0; return { coin: 1 }; },
  },
  {
    id: 'raffle', name: 'Raffle Ticket', tier: B, builds: ['coins'],
    text: () => `Your first [k:${RAFFLES} rerolls] in each shop are free.`,
  },
  {
    id: 'purse', name: 'Coin Purse', tier: S, builds: ['coins'],
    text: () => '[b:+1 Boost] for every 2 coins you hold.',
    badge: (me, run) => (run ? plus(Math.floor(run.coins / 2)) : ''),
    score: (c) => c.run.coins >= 2 && c.boost(Math.floor(c.run.coins / 2)),
  },
  {
    id: 'cart', name: 'Shopping Cart', tier: S, builds: ['coins'], n: 0, grows: true, cap: GROW_BOOST,
    text: (me, run) => `Gains [b:+1 Boost] for good for every 12 coins you spend in the shop.${grownBoost(me, run)}`,
    badge: (me) => plus(me.n),
    spent: (me, run, n) => { me.left = (me.left || 0) + n; me.n += Math.floor(me.left / 12); me.left %= 12; },
    score: (c, me) => me.n > 0 && c.boost(me.n),
  },
  {
    id: 'lemonade', name: 'Lemonade Stand', tier: S, builds: ['coins'], helps: 'tempo',
    text: () => `Up to ${LEMONADES} unused trays pay [g:2 coins] each instead of 1.`,
  },
  {
    id: 'vault', name: 'Bank Vault', tier: T, builds: ['coins'],
    text: () => '[x:\u00d71 Boost], plus 0.15 for every 5 coins you hold.',
    badge: (me, run) => (run && run.coins >= 5 ? x(1 + 0.15 * Math.floor(run.coins / 5)) : ''),
    score: (c) => c.run.coins >= 5 && c.times(1 + 0.15 * Math.floor(c.run.coins / 5)),
  },
  {
    id: 'claw', name: 'Claw Machine', tier: T, builds: ['coins'],
    text: (me) => `While it is on, each clear spends [g:1 coin] for [x:\u00d72.5 Boost]. Tap this crown to switch it [k:${me?.off ? 'on' : 'off'}].`,
    badge: (me) => (me.off ? 'off' : 'on'),
    score: (c, me) => { if (!me.off && c.run.coins > 0) { c.coin(-1); c.times(2.5); } },
    tap: { word: 'Switch', when: 'any' },
  },
  {
    id: 'moneytree', name: 'Money Tree', tier: M, builds: ['coins'],
    text: () => 'After each level, earn [g:1 coin] for every 4 you hold, [k:no limit]. Every clear gets [b:+1 Boost] for every 5 coins you hold.',
    badge: (me, run) => (run && run.coins >= 5 ? plus(Math.floor(run.coins / 5)) : ''),
    pay: (run) => Math.floor(run.coins / 4),
    score: (c) => c.run.coins >= 5 && c.boost(Math.floor(c.run.coins / 5)),
  },

  // ================================================ Toolbox: boosters, boosters, boosters
  {
    id: 'pencilcase', name: 'Pencil Case', tier: B, builds: ['toolbox'],
    text: () => '[k:+1 booster slot], and a random chaos booster after each boss.',
    mods: { pockets: 1 },
    endStage: (run, me, api) => { api.gift(me, true); },
  },
  {
    id: 'grabbag', name: 'Grab Bag', tier: S, builds: ['toolbox'],
    text: () => 'Every new shop has [k:1 more pack]: a Booster Pack, for free. It shows 2 more.',
  },
  {
    id: 'windup', name: 'Wind-Up Key', tier: B, builds: ['toolbox'], n: 0,
    text: () => 'After you use a booster, every clear gets [b:+10 Boost] until the level ends.',
    ready: (me) => me.n > 0,
    used: (me) => { me.n = 1; },
    score: (c, me) => me.n > 0 && c.boost(10),
    endLevel: (run, me) => { me.n = 0; },
  },
  {
    id: 'capsule', name: 'Prize Capsule', tier: B, builds: ['toolbox'], helps: 'tempo',
    text: () => 'Win a level with 2 or more trays to spare to get a random [k:booster], or [g:2 coins] if there is no room.',
    endLevel: (run, me, api) => { me.full = api.spare() >= 2 && !api.gift(me); },
    pay: (run, me) => (me.full ? 2 : 0),
  },
  {
    id: 'magichat', name: 'Magic Hat', tier: B, builds: ['toolbox'],
    text: () => 'After each level, or when your trays refill, get a random [k:booster] if there is room.',
    endLevel: (run, me, api) => api.gift(me),
    newSet: (run, me, api) => api.gift(me),
  },
  {
    id: 'album', name: 'Sticker Album', tier: S, builds: ['toolbox'], n: 0, grows: true, cap: GROW_BOOST,
    text: (me, run) => `Gains [b:+2 Boost] for good each time you use a booster.${grownBoost(me, run)}`,
    badge: (me) => plus(me.n),
    used: (me) => { me.n += 2; },
    score: (c, me) => me.n > 0 && c.boost(me.n),
  },
  {
    id: 'chemistry', name: 'Chemistry Set', tier: S, builds: ['toolbox'],
    text: () => 'After each level, get a random [k:chaos booster] if there is room. Chaos Packs cost [g:2 coins] less.',
    endLevel: (run, me, api) => { api.gift(me, true); },
  },
  {
    id: 'copier', name: 'Copy Machine', tier: T, builds: ['toolbox'],
    text: () => 'The first booster you use each level [k:isn\u2019t used up]: it stays in its slot.',
    ready: (me, run) => playing(run) && !run.level.copied && run.boosters.length > 0,
  },
  {
    id: 'fireworks', name: 'Fireworks', tier: T, builds: ['toolbox'],
    text: () => `[x:\u00d72 Boost] for each booster you used this level. Up to [x:${x(BURST_TIMES)} Boost].`,
    badge: (me, run) => (playing(run) && run.level.boosted ? x(burst(2, run.level.boosted)) : ''),
    score: (c) => c.f.boosted > 0 && c.times(burst(2, c.f.boosted)),
  },
  {
    id: 'genie', name: 'Genie Lamp', tier: M, builds: ['toolbox'],
    text: () => '[k:+1 booster slot], and every booster can be used [k:twice]. After each level, random ones fill your empty slots.',
    mods: { pockets: 1 },
    endLevel: (run, me, api) => { while (api.gift(me)); },
  },

  // ================================================ Tempo: the right moment
  {
    id: 'sparkler', name: 'Sparkler', tier: S, builds: ['tempo'], n: 10,
    text: (me) => `[b:+${me?.n ?? 10} Boost] on every clear. Burns down by 2 each tray, and lights again every level, or when your trays refill.`,
    badge: (me) => plus(me.n),
    start: (run, me) => { me.n = 10; },
    newSet: (run, me) => { me.n = 10; },
    score: (c, me) => me.n > 0 && c.boost(me.n),
    endTray: (api, me) => { me.n = Math.max(0, me.n - 2); },
  },
  {
    id: 'skates', name: 'Roller Skates', tier: B, builds: ['tempo'],
    text: () => 'The first clear of every level gets [b:+15 Boost]. So does the first after your trays refill.',
    ready: (me, run) => playing(run) && run.level.clears === (run.level.lap || 0),
    newSet: () => {},
    score: (c) => c.f.clears === (c.f.lap || 0) + 1 && c.boost(15),
  },
  {
    id: 'nightlight', name: 'Night Light', tier: B, builds: ['tempo'],
    text: () => '[b:+15 Boost] during your last 2 trays.',
    ready: (me, run) => playing(run) && late(run.level, 2),
    score: (c) => late(c.f, 2) && c.boost(15),
  },
  {
    id: 'snooze', name: 'Snooze Button', tier: B, builds: ['tempo'],
    text: () => 'Out of trays? Get [k:2 more], once per level or refill.',
  },
  {
    id: 'alarm', name: 'Alarm Clock', tier: S, builds: ['tempo'],
    text: () => '[x:\u00d72 Boost] during the first 2 trays of a level, or after your trays refill.',
    ready: (me, run) => playing(run) && early(run.level, 2),
    newSet: () => {},
    score: (c) => early(c.f, 2) && c.times(2),
  },
  {
    id: 'glowstick', name: 'Glow Stick', tier: S, builds: ['tempo'],
    text: () => '[x:\u00d72.5 Boost] during your last 2 trays.',
    ready: (me, run) => playing(run) && late(run.level, 2),
    score: (c) => late(c.f, 2) && c.times(2.5),
  },
  {
    id: 'stopwatch', name: 'Stopwatch', tier: S, builds: ['tempo'], n: 0, grows: true, cap: GROW_BOOST,
    text: (me, run) => `Gains [b:+1 Boost] for good each time you win a level with 4 or more trays to spare.${grownBoost(me, run)}`,
    badge: (me) => plus(me.n),
    endLevel: (run, me, api) => { if (api.spare() >= 4) api.grew(me, 1); },
    score: (c, me) => me.n > 0 && c.boost(me.n),
  },
  {
    id: 'coaster', name: 'Roller Coaster', tier: S, builds: ['tempo'],
    text: () => 'Score past the goal carries over to the next level, up to [k:a third] of its goal.',
  },
  {
    id: 'racecar', name: 'Race Car', tier: T, builds: ['tempo'],
    text: () => `[x:\u00d71 Boost], plus 0.08 for each tray left after this one. Up to [x:${x(RACE_TIMES)} Boost].`,
    badge: (me, run) => (playing(run) && run.level.trayMax > run.level.trayNo ? x(counted(0.08, run.level.trayMax - run.level.trayNo, RACE_TIMES)) : ''),
    score: (c) => c.f.trayMax > c.f.trayNo && c.times(counted(0.08, c.f.trayMax - c.f.trayNo, RACE_TIMES)),
  },
  {
    id: 'cuckoo', name: 'Cuckoo Clock', tier: T, builds: ['tempo'],
    text: () => `[x:\u00d71 Boost], plus 0.15 for each tray you already used this level. Up to [x:${x(LEVEL_TIMES)} Boost].`,
    badge: (me, run) => (playing(run) && run.level.trayNo > 1 ? x(counted(0.15, run.level.trayNo - 1)) : ''),
    score: (c) => c.f.trayNo > 1 && c.times(counted(0.15, c.f.trayNo - 1)),
  },
  {
    id: 'timemachine', name: 'Time Machine', tier: M, builds: ['tempo'],
    text: () => 'Once per level, tap this crown to [k:rewind] to the start of this tray.',
    ready: (me, run) => playing(run) && !!run.level.snap && !run.level.rewound,
    tap: { word: 'Rewind', when: 'play' },
  },

  // ================================================ Encore: the same pattern again and again
  {
    id: 'comic', name: 'Comic Book', tier: S, builds: ['encore'],
    text: () => 'After each boss, your most played pattern goes up [k:1 level].',
    endStage: (run, me, api) => api.levelFavourite(me),
  },
  {
    id: 'walkie', name: 'Walkie-Talkie', tier: S, builds: ['encore'],
    text: () => '[b:+8 Boost] when a clear has the same pattern as the one before it.',
    score: (c) => c.f.prev === c.pattern && c.boost(8),
  },
  {
    id: 'flashcards', name: 'Flash Cards', tier: B, builds: ['encore'],
    text: () => 'Pattern Packs show [k:2 more], and you pick [k:1 more] of them.',
  },
  {
    id: 'reportcard', name: 'Report Card', tier: B, builds: ['encore'],
    text: () => '[b:+2 Boost] for each level the pattern you play has above 1.',
    score: (c) => c.level > 1 && c.boost(2 * (c.level - 1)),
  },
  {
    id: 'drumpad', name: 'Drum Pad', tier: S, builds: ['encore'],
    text: () => 'Every 12th time you play a pattern, it goes up [k:1 level].',
  },
  {
    id: 'cassette', name: 'Cassette', tier: S, builds: ['encore'], n: 0, grows: true, cap: GROW_BOOST,
    text: (me, run) => `Gains [b:+1 Boost] for good every 5th time you play your most played pattern.${grownBoost(me, run)}`,
    badge: (me) => plus(me.n),
    score: (c, me) => {
      if (c.favourite()) {
        me.beat = ((me.beat || 0) + 1) % 5; // every 5th time
        if (!me.beat) me.n += 1;
      }
      if (me.n) c.boost(me.n);
    },
  },
  {
    id: 'tradingcards', name: 'Trading Cards', tier: S, builds: ['encore'],
    text: () => 'Pattern cards and Pattern Pack picks level a pattern up [k:twice].',
  },
  {
    id: 'champ', name: 'Champion Belt', tier: T, builds: ['encore'],
    text: () => '[x:\u00d71 Boost], plus 0.05 for each pattern level you have gained this run.',
    badge: (me, run) => (run ? x(1 + 0.05 * gained(run)) : ''),
    score: (c) => gained(c.run) > 0 && c.times(1 + 0.05 * gained(c.run)),
  },
  {
    id: 'popcorn', name: 'Popcorn Machine', tier: T, builds: ['encore'],
    text: () => '[x:\u00d71 Boost], plus 0.5 for each clear in a row with the same pattern. Singles don\u2019t count.',
    badge: (me, run) => (playing(run) && run.level.streak?.n ? x(1 + 0.5 * run.level.streak.n) : ''),
    score: (c) => c.pattern !== 'single' && c.f.streak?.id === c.pattern && c.times(1 + 0.5 * c.f.streak.n),
  },
  {
    id: 'encyclopedia', name: 'Encyclopedia', tier: M, builds: ['encore'],
    text: () => 'Every pattern counts as [k:2 levels above] your best one.',
  },

  // ================================================ Court: crowns for your other crowns
  {
    id: 'papercrown', name: 'Paper Crown', tier: S, builds: ['court'],
    text: () => '[b:+2 Boost] for each other crown on your shelf.',
    badge: (me, run) => (run ? plus(2 * subjects(run)) : ''),
    score: (c) => subjects(c.run) > 0 && c.boost(2 * subjects(c.run)),
  },
  {
    id: 'egg', name: 'Surprise Egg', tier: B, builds: ['court'], n: 3,
    text: (me) => `After ${me?.n ?? 3} more ${me?.n === 1 ? 'level' : 'levels'}, it hatches into a random [k:Tower] crown.`,
    badge: (me) => `${me.n}`,
    endLevel: (run, me, api) => { if (--me.n <= 0) api.hatch(me); },
  },
  {
    id: 'collector', name: 'Collector\u2019s Album', tier: B, builds: ['court'], helps: 'coins',
    text: () => 'After each level, earn [g:1 coin] for every 2 crowns on your shelf.',
    pay: (run) => Math.floor(run.tiles.filter((t) => !t.lent).length / 2),
  },
  {
    id: 'swapmeet', name: 'Swap Meet', tier: B, builds: ['court'],
    text: () => 'Once per shop, trade a Brick or Stack crown for a random one [k:one rarity higher].',
  },
  {
    id: 'garagesale', name: 'Garage Sale', tier: S, builds: ['court'], helps: 'coins', n: 0, grows: true, cap: GROW_BOOST,
    text: (me, run) => `Gains [b:+3 Boost] for good each time you sell a crown.${grownBoost(me, run)}`,
    badge: (me) => plus(me.n),
    sold: (me) => { me.n += 3; },
    score: (c, me) => me.n > 0 && c.boost(me.n),
  },
  {
    id: 'socks', name: 'Matching Socks', tier: S, builds: ['court'],
    text: () => '[x:\u00d71.75 Boost] while 3 or more of your crowns share a build.',
    ready: (me, run) => !!run && biggestBuild(run) >= 3,
    score: (c) => biggestBuild(c.run) >= 3 && c.times(1.75),
  },
  {
    id: 'hermit', name: 'Hermit Crab', tier: T, builds: ['court'],
    text: () => '[k:+1 crown slot]. [x:\u00d71 Boost], plus 0.75 for each empty crown slot on your shelf.',
    score: (c) => c.empty > 0 && c.times(1 + 0.75 * c.empty),
  },
  {
    id: 'mirror', name: 'Mirror', tier: T, builds: ['court'], copies: 'right',
    text: () => '[k:Copies] what the crown to its right does.',
  },
  {
    id: 'baton', name: 'Conductor\u2019s Baton', tier: T, builds: ['court'], copies: 'twice',
    text: () => 'The crown to its right [k:works twice].',
  },
  {
    id: 'puppet', name: 'Puppet Theatre', tier: M, builds: ['court'], copies: 'both',
    text: () => '[k:Copies] what both crowns beside it do.',
  },

  // ================================================ duos: two builds at once
  {
    id: 'domino', name: 'Domino Run', tier: T, builds: ['streak', 'bigpop'],
    text: () => '[x:\u00d73 Boost] when 2 or more lines clear and your combo is 2 or more.',
    ready: (me, run) => playing(run) && run.level.combo >= 1,
    score: (c) => c.combo >= 2 && c.lines >= 2 && c.times(3),
  },
  {
    id: 'avalanche', name: 'Avalanche', tier: T, builds: ['brink', 'bigpop'],
    text: () => '[x:\u00d72 Boost] when 2 or more lines clear from a board that was half full.',
    ready: (me, run) => playing(run) && fullness(run) >= 0.5,
    score: (c) => c.lines >= 2 && c.before >= 0.5 * c.cells && c.times(2),
  },
  {
    id: 'colorbomb', name: 'Color Bomb', tier: T, builds: ['paint', 'bigpop'],
    text: () => 'When a clear has [k:5 or more squares of one color], every other square of that color on the board pops with it, for [b:+1 Boost] each.',
    score: (c) => c.bombed > 0 && c.boost(c.bombed),
  },
  {
    id: 'earthquake', name: 'Earthquake', tier: T, builds: ['heavy', 'bigpop'],
    text: () => 'Clears made by a block of 5 squares or more count as [k:1 more line].',
  },
  {
    id: 'buzzer', name: 'Buzzer Beater', tier: T, builds: ['tempo', 'brink'],
    text: () => 'On your last tray, every clear gets [x:\u00d74 Boost].',
    ready: (me, run) => playing(run) && late(run.level, 1),
    score: (c) => late(c.f, 1) && c.times(4),
  },
  {
    id: 'hummingbird', name: 'Hummingbird', tier: S, builds: ['tiny', 'streak'],
    text: () => 'Clears made by blocks of 3 squares or fewer add [k:4 combo steps].',
    steps: (c) => (c.size > 0 && c.size <= 3 ? 3 : 0),
  },
  {
    id: 'drumroll', name: 'Drumroll', tier: S, builds: ['streak', 'encore'],
    text: () => `Each Single you play counts the Singles after it [k:1 level higher], up to ${DRUM_TOP}, until the level ends.`,
    badge: (me, run) => (playing(run) && run.level.drum ? plus(run.level.drum) : ''),
  },
  {
    id: 'pushpin', name: 'Pushpin', tier: S, builds: ['tiny', 'spots'], n: 0,
    text: () => 'A block of 3 squares or fewer placed on a star or a corner gives your next clear [b:+15 Boost].',
    badge: (me) => (me.n ? plus(me.n) : ''),
    ready: (me) => me.n > 0,
    placed: (p, me, run) => { if (p.shape.size <= 3 && p.cells.some((i) => p.spot(i))) me.n += 15; },
    score: (c, me) => { if (me.n) { c.boost(me.n); me.n = 0; } },
  },
  {
    id: 'wishingstar', name: 'Wishing Star', tier: T, builds: ['spots', 'jewels'],
    text: () => 'The corners become [k:star spaces]. Once per level, a plain block placed on a star gains [k:a random effect] for good.',
    ready: (me, run) => playing(run) && !run.level.wished,
  },
  {
    id: 'vending', name: 'Vending Machine', tier: B, builds: ['coins', 'toolbox'],
    text: () => `Tap this crown to buy a random [k:booster] for [g:${VENDING} coins]. The first one each level is [k:free].`,
    badge: (me, run) => (run?.level && !run.level.vended ? 'Free' : ''),
    tap: { word: 'Buy a booster', when: 'any' },
  },
  {
    id: 'emergency', name: 'Emergency Kit', tier: S, builds: ['brink', 'toolbox'],
    text: () => 'Every level starts with a free [k:Patch Kit], if there is room. Every clear gets [b:+3 Boost] for each booster you are holding.',
    badge: (me, run) => (run?.boosters.length ? plus(3 * run.boosters.length) : ''),
    score: (c) => c.run.boosters.length > 0 && c.boost(3 * c.run.boosters.length),
  },
  {
    id: 'coinslot', name: 'Coin Slot', tier: S, builds: ['juggle', 'coins'],
    text: () => '[k:+2 swaps] every level. Out of swaps? Each extra one costs [g:1 coin].',
    mods: { swaps: 2 },
  },
  {
    id: 'pawnshop', name: 'Pawn Shop', tier: S, builds: ['court', 'coins'],
    text: () => 'Every shop shows [k:1 more card], and your crowns sell for the full price you paid.',
  },
  {
    id: 'forklift', name: 'Forklift', tier: B, builds: ['heavy', 'juggle'],
    text: () => '[k:+2 swaps] every level, and swapping a block of 5 squares or more doesn\u2019t use one.',
    mods: { swaps: 2 },
  },

  // ================================================ wild: no build, or every build
  {
    id: 'duck', name: 'Rubber Duck', tier: B, builds: [],
    text: () => '[p:+25 Points] on every clear.',
    score: (c) => c.points(25),
  },
  {
    id: 'teddy', name: 'Teddy Bear', tier: B, builds: [],
    text: (me, run) => `[b:+1 Boost] on every clear, and [b:+1] more for every 2 bosses you have beaten.${run ? ` Now [b:+${teddyBoost(run)} Boost].` : ''}`,
    badge: (me, run) => (run ? plus(teddyBoost(run)) : ''),
    score: (c) => c.boost(teddyBoost(c.run)),
  },
  {
    id: 'swiss', name: 'Swiss Army Knife', tier: S, builds: [], every: true,
    text: () => '[b:+1 Boost] for each different build among your other crowns. Counts as [k:every build].',
    badge: (me, run) => (run ? plus(buildsBesides(run, me)) : ''),
    score: (c, me) => { const n = buildsBesides(c.run, me); return n > 0 && c.boost(n); },
  },
  {
    id: 'wishbone', name: 'Wishbone', tier: S, builds: [],
    text: () => 'When you get it, it turns into a crown you choose from [k:3 from your builds].',
  },

  // ================================================ boss crowns: each boss's trick, turned your way
  // Locked until that boss is beaten. After that, beating the boss again puts its crown in the next shop.
  {
    id: 'gluepot', name: 'Glue Pot', tier: T, builds: [], boss: 'sticky',
    text: (me, run) => `You get [k:no swaps], but every clear gets [x:\u00d71 Boost], plus 0.2 for each swap you would have had.${run?.level?.glued ? ` Now [x:${x(1 + 0.2 * run.level.glued)} Boost].` : ''}`,
    badge: (me, run) => (playing(run) && run.level.glued ? x(1 + 0.2 * run.level.glued) : ''),
    score: (c) => c.f.glued > 0 && c.times(1 + 0.2 * c.f.glued),
  },
  {
    id: 'slimejar', name: 'Slime Jar', tier: S, builds: ['brink'], n: 0, grows: true, cap: GROW_BOOST, boss: 'slimeball',
    text: (me, run) => `After each tray a [k:slime square] drops onto the board. Gains [b:+1 Boost] for good for every 3 slime squares you clear.${grownBoost(me, run)}`,
    badge: (me) => plus(me.n),
    endTray: (api, me) => api.slime(me),
    score: (c, me) => {
      const n = c.squares.filter((t) => c.f.board[t.i]?.k === 'slime').length;
      me.left = (me.left || 0) + n;
      if (me.left >= 3) { me.n += Math.floor(me.left / 3); me.left %= 3; }
      if (me.n) c.boost(me.n);
    },
  },
  {
    id: 'shoes', name: 'Running Shoes', tier: S, builds: ['tempo'], boss: 'speedy',
    text: () => 'Trays you don\u2019t use carry over to the next level, up to [k:2].',
    badge: (me, run) => (run?.carryTrays ? `+${run.carryTrays}` : ''),
  },
  {
    id: 'lootbag', name: 'Loot Bag', tier: T, builds: ['paint'], boss: 'thief',
    text: () => 'Once per level, tap this crown and pick a color: every square of that color is [k:lifted off the board] and pays [g:1 coin].',
    tap: { word: 'Steal', target: 'color', when: 'play' },
  },
  {
    id: 'pickaxe', name: 'Pickaxe', tier: S, builds: ['spots'], boss: 'blockhead',
    text: () => 'Every level starts with [k:2 stones] on the board. Breaking a stone gives [x:\u00d73 Boost].',
    score: (c) => {
      const n = c.squares.filter((t) => { const cell = c.f.board[t.i]; return cell?.k === 'stone' && cell.hp === 1; }).length;
      if (n) c.times(3 ** n);
    },
  },
  {
    id: 'blindfold', name: 'Blindfold', tier: T, builds: [], boss: 'peekaboo',
    text: () => 'You see only [k:one block] of your tray at a time, but every clear gets [x:\u00d72.5 Boost].',
    score: (c) => c.times(2.5),
  },
  {
    id: 'top', name: 'Spinning Top', tier: S, builds: ['spots'], boss: 'dizzy',
    text: (me) => `Once per tray, tap this crown to [k:turn the board]. Your next clear gets [b:+10 Boost].${nowBoost(me)}`,
    badge: (me) => (me.n ? plus(me.n) : ''),
    tap: { word: 'Spin', when: 'play' },
    score: (c, me) => { if (me.n) { c.boost(me.n); me.n = 0; } },
  },
  {
    id: 'shades', name: 'Star Shades', tier: S, builds: ['bigpop'], n: 0, grows: true, cap: GROW_BOOST, boss: 'bigshot',
    text: (me, run) => `Gains [b:+3 Boost] for good with each clear of 2 or more lines, and loses 1 with each Single.${grownBoost(me, run)}`,
    badge: (me) => plus(me.n),
    score: (c, me) => {
      if (c.lines >= 2) me.n += 3;
      else me.n = Math.max(0, me.n - 1);
      if (me.n) c.boost(me.n);
    },
  },
  {
    id: 'pictureframe', name: 'Picture Frame', tier: T, builds: ['spots'], boss: 'frame',
    text: () => 'Each [k:edge row or column] you clear counts as 2 lines.',
  },
  {
    id: 'yolk', name: 'Double Yolk', tier: T, builds: ['court'], boss: 'double',
    text: () => 'Crowns that gain Boost or Points [k:for good] gain twice as much, and can hold twice as much.',
  },
  {
    id: 'wateringcan', name: 'Watering Can', tier: T, builds: ['tempo'], boss: 'leaky',
    text: () => 'After each tray, your score [k:grows by 5%].',
  },
  {
    id: 'giantsack', name: 'Giant\u2019s Sack', tier: S, builds: ['coins'], boss: 'giant',
    text: () => 'Goals are [k:25% higher], but every level you win pays [g:5 coins] more.',
    pay: () => 5,
  },
  {
    id: 'tophat', name: 'Top Hat', tier: S, builds: ['coins'], n: 0, grows: true, cap: GROW_BOOST, boss: 'taxman',
    text: (me, run) => `Until it is full, the first clear of every level puts [g:1 coin] in it for [b:+1 Boost] for good.${grownBoost(me, run)}`,
    badge: (me) => plus(me.n),
    score: (c, me) => {
      if (c.f.clears === 1 && c.run.coins > 0 && me.n < growLimit(c.run, GROW_BOOST)) { c.coin(-1); me.n += 1; }
      if (me.n) c.boost(me.n);
    },
  },
  {
    id: 'gavel', name: 'Gavel', tier: S, builds: ['encore'], boss: 'judge',
    text: () => 'Patterns below level 3 count as [k:level 3].',
  },
  {
    id: 'popper', name: 'Party Popper', tier: S, builds: ['streak'], boss: 'pooper',
    text: () => 'Every [k:3rd clear] of a level gets [x:\u00d72 Boost].',
    badge: (me, run) => (playing(run) ? `${run.level.clears % 3}/3` : '0/3'),
    ready: (me, run) => playing(run) && run.level.clears % 3 === 2,
    score: (c) => c.f.clears % 3 === 0 && c.times(2),
  },
  {
    id: 'glove', name: 'Grabby Glove', tier: T, builds: ['court'], boss: 'snatcher', copies: 'grab',
    text: (me) => `Each level it grabs a random Stack or Tower crown you don\u2019t have, and works as that crown.${me?.copy ? ` Now: [k:${TILE[me.copy].name}].` : ''}`,
  },
  {
    id: 'skeletonkey', name: 'Skeleton Key', tier: T, builds: ['toolbox'], boss: 'lock',
    text: () => '[x:\u00d71 Boost], plus 0.4 for each booster you are holding.',
    badge: (me, run) => (run ? x(1 + 0.4 * run.boosters.length) : ''),
    score: (c) => c.run.boosters.length > 0 && c.times(1 + 0.4 * c.run.boosters.length),
  },
  // The champions' crowns are Monuments.
  {
    id: 'scepter', name: 'Royal Scepter', tier: M, builds: ['court'], boss: 'king',
    text: () => '[x:\u00d71.15 Boost] for each other crown on your shelf.',
    badge: (me, run) => (run ? x(Math.round(1.15 ** subjects(run) * 100) / 100) : ''),
    score: (c) => subjects(c.run) > 0 && c.times(1.15 ** subjects(c.run)),
  },
  {
    id: 'thermos', name: 'Thermos', tier: M, builds: [], boss: 'rivet',
    text: () => 'Your Blockprints [k:count 4 times], all but Longer Shelf and Booster Belt.',
  },
  {
    id: 'sugarbowl', name: 'Sugar Bowl', tier: M, builds: ['tempo'], boss: 'mouse',
    text: () => 'Once you pass [k:half the goal], every clear gets [x:\u00d73 Boost] and your combo can\u2019t break.',
    ready: (me, run) => playing(run) && sugared(run),
    score: (c) => sugared(c.run) && c.times(3),
  },
  {
    id: 'locket', name: 'Locket', tier: M, builds: ['court'], boss: 'sweetheart', copies: 'kept',
    text: (me) => `[k:+1 crown slot]. Keeps the [k:last crown you sold], and it goes on working from inside the Locket.${me?.copy ? ` Now: [k:${TILE[me.copy].name}].` : ''}`,
  },
  {
    id: 'trafficlight', name: 'Traffic Light', tier: M, builds: ['streak'], boss: 'stoplight',
    text: () => 'Each clear that switches between [k:rows and columns] gets [x:\u00d73 Boost].',
    badge: (me) => ({ r: 'Cols', c: 'Rows' })[me.last] || '',
    score: (c, me) => {
      const now = (c.rows.length ? 'r' : '') + (c.cols.length ? 'c' : '');
      if (me.last && [...now].some((k) => !me.last.includes(k))) c.times(3);
      if (now) me.last = now;
    },
  },
  {
    id: 'paintballoon', name: 'Paint Balloon', tier: M, builds: ['paint'], boss: 'twins',
    text: (me, run) => `[x:\u00d71 Boost], plus 0.2 for each color your bag doesn\u2019t have. Once per level, tap this crown, then a block, then a color: the block\u2019s color turns into that one [k:everywhere].${run && colorsGone(run) ? ` Now [x:${x(1 + 0.2 * colorsGone(run))} Boost].` : ''}`,
    badge: (me, run) => (run && colorsGone(run) ? x(1 + 0.2 * colorsGone(run)) : ''),
    tap: { word: 'Splash', target: 'paint', when: 'play' },
    score: (c) => { const n = colorsGone(c.run); return n > 0 && c.times(1 + 0.2 * n); },
  },
  {
    id: 'cardboardbox', name: 'Cardboard Box', tier: M, builds: ['brink'], helps: 'tiny', boss: 'mochi',
    text: () => 'The more [k:snugly] a block fits, the more its clear pays: [x:\u00d71 Boost], plus 0.12 for each of its sides that touches a square or the edge.',
    score: (c) => c.snug > 0 && c.times(1 + 0.12 * c.snug),
  },
  {
    id: 'loadeddice', name: 'Loaded Dice', tier: M, builds: [], boss: 'bandit',
    text: () => 'Every clear rolls a die: [x:\u00d71 Boost], plus 0.25 for each pip.',
    score: (c) => c.times(1 + 0.25 * c.die()),
  },
  {
    id: 'whiteglove', name: 'White Glove', tier: M, builds: [], boss: 'demo', hidden: true,
    text: () => 'Once per level, tap this crown, then a block: a [k:helping hand] puts it where it clears the most lines.',
    tap: { word: 'Help', target: 'shape', when: 'play' },
  },
  {
    id: 'playertwo', name: 'Player Two', tier: M, builds: [], boss: 'proto', hidden: true, copies: 'all',
    text: () => 'Every other crown on your shelf [k:works twice].',
  },
];
export const TILE = byId(TILES);
/** The crown each boss leaves behind, by the boss's id. */
export const BOSS_CROWN = Object.fromEntries(TILES.filter((t) => t.boss).map((t) => [t.boss, t.id]));

/** The other crowns on the shelf that bow to a Royal Scepter: those at work. */
const subjects = (run) => run.tiles.filter((t) => !t.lent && !t.off).length - 1;
/** Sugar Bowl: past half the goal. */
const sugared = (run) => playing(run) && run.level.score * 2 >= run.level.goal;

/** Pattern levels gained this run, for the Champion Belt. */
function gained(run) {
  return Object.values(run.patterns).reduce((sum, lv) => sum + lv - 1, 0);
}

/** How many of your crowns share the build most of them share. A Swiss Army Knife counts for every build. */
export function biggestBuild(run) {
  const mine = run.tiles.filter((t) => !t.lent);
  const every = mine.filter((t) => TILE[t.id].every).length;
  return Math.max(every, ...BUILDS.map((b) => mine.filter((t) => TILE[t.id].builds.includes(b.id)).length + every));
}

/** What a crown costs before the shop's markup. */
export const tileCost = (id) => RARITIES[TILE[id].tier].cost;
