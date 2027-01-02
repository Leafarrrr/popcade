// The crowns: what they are called, what they do, and what a pop pays.
//
// A pop pays: (its lines + the points of every crown) × the combo.
// Crowns only add, and so do patterns. The combo is the one thing that multiplies, so a good set is strong without ending
// a fight in one pop, and a player can follow where the points come from.
//
// In a text, [p:…] are points, [x:…] a combo or a share, [g:…] coins and [k:…] the words that matter most.
import { PATTERN, V, patternOf, power } from './goods.js';
import { mapOf } from './maps.js';

// A duo crown belongs to two builds at once: it counts for both of them, and brings a rule of its own that ties them
// together. It turns up once a run has a crown of each, and a shelf only ever gets one.
export const RARITY = [
  { name: 'Brick', price: 4 },
  { name: 'Stack', price: 6 },
  { name: 'Tower', price: 8 },
  { name: 'Monument', price: 12 },
];
export const BUILDS = {
  streak: { name: 'Streak', tip: 'Pop again and again, and keep your combo alive.', colors: ['#ffc35a', '#ff7a12'] },
  bigpop: { name: 'Big Pop', tip: 'Save up, then pop two or more lines at once.', colors: ['#ff8a9e', '#e8213f'] },
  smash: { name: 'Smash', tip: 'Break the stones that land, and they pay.', colors: ['#ffc79a', '#b4561c'] },
  brink: { name: 'Brink', tip: 'Dare to keep the board full: it pays more.', colors: ['#c79bff', '#6d2bd9'] },
  paint: { name: 'Paint', tip: 'Pop many squares of one color.', colors: ['#ffa6d8', '#e8318c'] },
  juggle: { name: 'Juggle', tip: 'Always have the right block at hand.', colors: ['#d4ff8a', '#5bb31c'] },
  wild: { name: 'Wild', tip: 'Good with any other crowns.', colors: ['#8fd8ff', '#7a5cf0'] },
};
/** How many crowns fit on the shelf, on most maps. */
export const SHELF = 5;
/** With this many squares and stones on it, a run's board is half full. */
export const halfOf = (run) => Math.ceil(mapOf(run).cells.length / 2);
/** This many squares of one color in a pop are "many". */
export const MANY = 5;

/** The numbers of the crowns, in one place. */
export const N = {
  rope: 4, rocketFrom: 20, rocketTop: 40, bubble: 5, bubbleTop: 60, steps: 4,
  soda: 25, sodaTop: 200, mega: 150, scoop: 4, trophy: 5, trophyTop: 75, erupt: 4, flow: 2,
  pickaxe: 60, anvil: 100, glove: 120, pile: 3, pileTop: 90, roller: 160, gong: 160,
  sardines: 1, tight: 70, cooker: 4, cookerTop: 90, record: 4, net: 2,
  cherry: 18, paint: 80, easel: 5, chameleon: 6, licorice: 14, bomb: 80, bombFrom: 6,
  yoyo: 2, pins: 300, shuffle: 15, lunch: 150, ball: 70, balls: 2, trays: 2, spins: 1,
  duck: 20, socks: 40, tips: 2, egg: 2, buzzer: 150,
  jelly: 2, melt: 90, dominoes: 3, tip: 120, falls: 3, slip: 15, wreck: 100, marble: 70, shot: 120,
  lanes: 5, gap: 3, shard: 50, nine: 2, disco: 6, back: 2, chain: 8, magic: 1, tweeze: 200,
  glue: 1, shoes: 200, warm: 25, yolk: 280, gavel: 180, green: 3, dozer: 50, sack: 20, slime: 2, box: 15, popper: 25, balloon: 10, claw: 2, key: 1,
  loot: 2, blind: 90, top: 12, topTop: 72, shades: 5, shadesTop: 100, hat: 3, hatTop: 6, can: 4, scepter: 30, rush: 300, locket: 40, pip: 30, hand: 2, two: 2,
};

// ---------------------------------------------------------------- what a pop pays

/** What lines pay by themselves: 1, 2, 3, 4 or 5 in one move. Five at once are worth ten single ones. */
export const PAY = [0, 100, 250, 450, 700, 1000];
export const MORE = 300; // for each line past the fifth
export const linesPay = (n) => (n <= 5 ? PAY[n] : PAY[5] + (n - 5) * MORE);

/**
 * Every crown. `add(x, me)` is what it adds to a pop, where `x` says what the pop was like (see `burst` in rules.js) and
 * `me` is the crown on the shelf: `me.up` is what it has grown to. Crowns without it change a rule or pay at another
 * moment, and rules.js asks for them by name.
 */
const list = [
  // ---- Streak
  { id: 'trampoline', name: 'Trampoline', build: 'streak', rar: 0, text: () => 'Your combo grows [k:twice as fast].' },
  { id: 'jumprope', name: 'Jump Rope', build: 'streak', rar: 0, text: () => `Your combo lasts [k:${N.rope} blocks] without a pop, not 3.` },
  { id: 'bubblewrap', name: 'Bubble Wrap', build: 'streak', rar: 0, text: () => `[p:+${N.bubble} points] for each pop in your combo so far. Up to [p:+${N.bubbleTop}].`, add: (x) => Math.min(N.bubbleTop, N.bubble * x.combo) },
  { id: 'jackbox', name: 'Jack-in-the-Box', build: 'streak', rar: 1, text: () => 'Every [k:3rd pop] of a combo, the lines pay [x:double].', add: (x) => (x.combo % 3 ? 0 : linesPay(x.lines)) },
  { id: 'rocket', name: 'Bottle Rocket', build: 'streak', rar: 2, text: () => `Your combo starts at [x:×${N.rocketFrom / 10}] and can climb to [x:×${N.rocketTop / 10}].` },
  { id: 'slinky', name: 'Slinky', build: 'streak', rar: 3, text: () => `Your combo [k:never ends] until the fight does, and every [k:${N.steps}th pop] of it takes your [k:fullest line] along.` },
  // ---- Big Pop
  { id: 'megaphone', name: 'Megaphone', build: 'bigpop', rar: 0, text: () => `[p:+${N.mega} points] for each line after the first.`, add: (x) => N.mega * (x.lines - 1) },
  { id: 'soda', name: 'Shaken Soda', build: 'bigpop', rar: 0, text: () => `Each block that pops nothing adds [p:+${N.soda} points] to your next pop. Up to [p:+${N.sodaTop}].`, add: (x) => Math.min(N.sodaTop, N.soda * x.dry) },
  { id: 'scoops', name: 'Double Scoop', build: 'bigpop', rar: 1, text: () => `Every [k:${N.scoop}th pop] counts as 1 line more.` },
  { id: 'trophy', name: 'Trophy', build: 'bigpop', rar: 1, grows: [N.trophy, N.trophyTop], text: () => `Popping [k:2 or more lines] at once adds [p:+${N.trophy} points] to every line, for good. Up to [p:+${N.trophyTop}].`, add: (x, me) => me.up * x.lines },
  { id: 'kaleido', name: 'Kaleidoscope', build: 'bigpop', rar: 2, text: () => 'Popping [k:2 or more lines] at once, the lines pay [x:double].', add: (x) => (x.lines < 2 ? 0 : linesPay(x.lines)) },
  { id: 'volcano', name: 'Volcano Kit', build: 'bigpop', rar: 3, text: () => `Every [k:${N.erupt}th pop] it erupts, and your [k:${N.flow} fullest lines] pop along.` },
  // ---- Smash
  { id: 'pickaxe', name: 'Pickaxe', build: 'smash', rar: 0, text: () => `Each stone you break or crush pays [p:${N.pickaxe} points].` },
  { id: 'anvil', name: 'Anvil', build: 'smash', rar: 0, text: () => `Blocks with a [k:hammer] pay [p:+${N.anvil} points] when they pop a line.`, add: (x) => (x.big ? N.anvil : 0) },
  { id: 'glove', name: 'Grabby Glove', build: 'smash', rar: 1, text: () => `Each stone you [k:block] pays [p:${N.glove} points].` },
  { id: 'piledriver', name: 'Pile Driver', build: 'smash', rar: 1, grows: [N.pile, N.pileTop], text: () => `Each stone you [k:crush] adds [p:+${N.pile} points] to every line, for good. Up to [p:+${N.pileTop}].`, add: (x, me) => me.up * x.lines },
  { id: 'steamroller', name: 'Steamroller', build: 'smash', rar: 2, text: () => `[k:All your blocks] get a hammer. Each stone you crush pays [p:${N.roller} points].` },
  { id: 'gong', name: 'Gong', build: 'smash', rar: 3, text: () => `Every pop breaks [k:all the stones] on the board. Each pays [p:${N.gong} points].` },
  // ---- Brink
  { id: 'sardines', name: 'Sardine Tin', build: 'brink', rar: 0, text: () => `Each square left on the board adds [p:+${N.sardines} point] to a pop.`, add: (x) => N.sardines * x.left },
  { id: 'parachute', name: 'Parachute', build: 'brink', rar: 0, text: () => 'The [k:first time] nothing fits in a fight, you lose no heart.' },
  { id: 'tightrope', name: 'Tightrope', build: 'brink', rar: 1, text: () => `[p:+${N.tight} points] for each line you pop while the board is [k:half full].`, add: (x) => (x.half ? N.tight * x.lines : 0) },
  { id: 'cooker', name: 'Pressure Cooker', build: 'brink', rar: 1, grows: [N.cooker, N.cookerTop], text: () => `Each new tray on a [k:half full] board adds [p:+${N.cooker} points] to every line, for good. Up to [p:+${N.cookerTop}].`, add: (x, me) => me.up * x.lines },
  { id: 'record', name: 'Vinyl Record', build: 'brink', rar: 2, text: () => `Squares pay [p:+${N.record} points] for each tray they have been on the board.`, add: (x) => N.record * x.age },
  { id: 'safetynet', name: 'Safety Net', build: 'brink', rar: 3, text: () => 'Each new tray on a [k:half full] board pops your fullest line, and it pays [x:triple].', add: (x) => (x.net ? N.net * linesPay(x.lines) : 0) },
  // ---- Paint
  { id: 'cherrypop', name: 'Cherry Pop', build: 'paint', rar: 0, text: () => `[k:Red squares] pay [p:+${N.cherry} points] each.`, add: (x) => N.cherry * x.tones[0] },
  { id: 'roller', name: 'Paint Roller', build: 'paint', rar: 0, text: () => `[k:${MANY} or more squares] of one color in a pop pay [p:+${N.paint} points].`, add: (x) => (x.top >= MANY ? N.paint : 0) },
  { id: 'easel', name: 'Easel', build: 'paint', rar: 1, text: () => `Each tray comes in [k:one color]. Every square you pop pays [p:+${N.easel} points].`, add: (x) => N.easel * x.squares },
  { id: 'chameleon', name: 'Chameleon', build: 'paint', rar: 1, text: () => `Squares beside a pop turn into its [k:main color] and pay [p:+${N.chameleon} points] each.`, add: (x) => N.chameleon * x.beside },
  { id: 'licorice', name: 'Licorice Rope', build: 'paint', rar: 2, text: () => `The color a pop has [k:most of] pays [p:+${N.licorice} points] a square.`, add: (x) => N.licorice * x.top },
  { id: 'colorbomb', name: 'Color Bomb', build: 'paint', rar: 3, text: () => `With [k:${N.bombFrom} or more squares] of one color, a pop takes all others of that color with it, for [p:+${N.bomb} points] each.`, add: (x) => N.bomb * x.bombed },
  // ---- Juggle
  { id: 'yoyo', name: 'Yo-yo', build: 'juggle', rar: 0, text: () => `[k:+${N.yoyo} swaps] every fight.` },
  { id: 'pins', name: 'Juggling Pins', build: 'juggle', rar: 0, text: () => `After a swap, your next pop pays [p:+${N.pins} points].`, add: (x) => (x.swapped ? N.pins : 0) },
  { id: 'spinner', name: 'Fidget Spinner', build: 'juggle', rar: 1, text: () => '[k:Tap a block] to turn it, as far as you like. [k:One block] in every tray.' },
  { id: 'shuffler', name: 'Card Shuffler', build: 'juggle', rar: 1, text: () => `[k:+1 swap] every fight. Each swap adds [p:+${N.shuffle} points] to every line until the fight ends.`, add: (x) => N.shuffle * x.swaps * x.lines },
  { id: 'lunchbox', name: 'Lunchbox', build: 'juggle', rar: 2, text: () => `Trays have [k:1 more block], and each empty tray pays [p:${N.lunch} points].` },
  { id: 'crystalball', name: 'Crystal Ball', build: 'juggle', rar: 3, text: () => `Every [k:2nd tray] shows [k:${N.balls} more blocks] to choose from. [p:+${N.ball} points] for each line.`, add: (x) => N.ball * x.lines },
  // ---- Wild
  { id: 'duck', name: 'Rubber Duck', build: 'wild', rar: 0, text: () => `[p:+${N.duck} points] for each line you pop.`, add: (x) => N.duck * x.lines },
  { id: 'tipjar', name: 'Tip Jar', build: 'wild', rar: 0, text: () => `[g:+${N.tips} coins] after every fight.` },
  { id: 'egg', name: 'Surprise Egg', build: 'wild', rar: 0, text: (me) => `After [k:${N.egg - (me?.n || 0)} more fight${N.egg - (me?.n || 0) === 1 ? '' : 's'}] it hatches into a random Tower crown.` },
  { id: 'teddy', name: 'Teddy Bear', build: 'wild', rar: 1, text: () => '[k:One more heart], and room for it.' },
  { id: 'socks', name: 'Matching Socks', build: 'wild', rar: 1, text: () => `[p:+${N.socks} points] for each line while 3 of your crowns [k:share a build].`, add: (x) => (x.match ? N.socks * x.lines : 0) },
  { id: 'buzzer', name: 'Buzzer Beater', build: 'wild', rar: 2, text: () => `The [k:last block] of a tray pays [p:+${N.buzzer} points] when it pops a line.`, add: (x) => (x.last ? N.buzzer : 0) },

  // ---- What bosses leave behind: each opens the first time its boss is beaten (unlocks.js), and has to do with what the boss does.
  { id: 'gluepot', name: 'Glue Pot', build: 'streak', rar: 1, boss: 'sticky', text: () => `When your combo would end, it only loses [k:${N.glue} pop${N.glue === 1 ? '' : 's'}]. The rest sticks.` },
  { id: 'slimejar', name: 'Slime Jar', build: 'brink', rar: 2, boss: 'slimeball', text: () => `Every [k:${N.slime}nd tray], slime fills [k:a gap] in your fullest line.` },
  { id: 'shoes', name: 'Running Shoes', build: 'streak', rar: 1, boss: 'speedy', text: () => `Popping [k:again in the same tray] pays [p:+${N.shoes} points].`, add: (x) => (x.again ? N.shoes : 0) },
  { id: 'lootbag', name: 'Loot Bag', build: 'wild', rar: 1, boss: 'thief', text: () => `[g:+${N.loot} coins] for each bar you break.` },
  { id: 'bulldozer', name: 'Bulldozer', build: 'smash', rar: 1, boss: 'blockhead', text: () => `Blocks with a [k:hammer] crush the stones [k:beside them] too. Each stone you crush pays [p:${N.dozer} points].` },
  { id: 'blindfold', name: 'Blindfold', build: 'wild', rar: 2, boss: 'peekaboo', text: () => `[k:One block] of every tray stays hidden until you place another. [p:+${N.blind} points] for each line.`, add: (x) => N.blind * x.lines },
  { id: 'top', name: 'Spinning Top', build: 'wild', rar: 1, boss: 'dizzy', text: () => `With every new tray, each line pays [p:+${N.top} points] more. Up to [p:+${N.topTop}]. A [k:swap] knocks it over.`, add: (x) => Math.min(N.topTop, N.top * x.calm) * x.lines },
  { id: 'shades', name: 'Star Shades', build: 'wild', rar: 2, boss: 'bigshot', text: () => `Each [g:coin] you have adds [p:+${N.shades} points] to every line. Up to [p:+${N.shadesTop}].`, add: (x) => Math.min(N.shadesTop, N.shades * x.coins) * x.lines },
  { id: 'pictureframe', name: 'Picture Frame', build: 'bigpop', rar: 2, boss: 'frame', text: () => 'The [k:outer rows and columns] count as 2 lines.' },
  { id: 'yolk', name: 'Double Yolk', build: 'bigpop', rar: 1, boss: 'double', text: () => `Popping [k:exactly 2 lines] pays [p:+${N.yolk} points].`, add: (x) => (x.lines === 2 ? N.yolk : 0) },
  { id: 'wateringcan', name: 'Watering Can', build: 'wild', rar: 2, boss: 'leaky', text: () => `Every new tray fills the bar by [x:${N.can}%].` },
  { id: 'giantsack', name: 'Giant’s Sack', build: 'smash', rar: 1, boss: 'giant', text: () => `The block that pops a line pays [p:+${N.sack} points] for each of its [k:squares].`, add: (x) => N.sack * x.size },
  { id: 'tophat', name: 'Top Hat', build: 'wild', rar: 1, boss: 'taxman', text: () => `After every fight, [g:1 coin] for each [g:${N.hat} coins] you have. Up to [g:${N.hatTop}].` },
  { id: 'gavel', name: 'Gavel', build: 'bigpop', rar: 1, boss: 'judge', text: () => `Popping a [k:row and a column] together pays [p:+${N.gavel} points] for each line.`, add: (x) => (x.both ? N.gavel * x.lines : 0) },
  { id: 'popper', name: 'Party Popper', build: 'paint', rar: 1, boss: 'pooper', text: () => `[p:+${N.popper} points] for each [k:different color] in a pop.`, add: (x) => N.popper * x.colors },
  { id: 'claw', name: 'Claw Machine', build: 'juggle', rar: 2, boss: 'snatcher', text: () => `Every [k:${N.claw}nd tray] has a block that [k:pops a line], if any block can.` },
  { id: 'skeletonkey', name: 'Skeleton Key', build: 'juggle', rar: 2, boss: 'lock', text: () => 'Popping [k:2 or more lines] at once gives you [k:1 swap].' },
  { id: 'scepter', name: 'Royal Scepter', build: 'wild', rar: 3, boss: 'king', text: () => `Every [k:crown] on your shelf adds [p:+${N.scepter} points] to each line.`, add: (x) => N.scepter * x.crowns * x.lines },
  { id: 'thermos', name: 'Thermos', build: 'streak', rar: 3, boss: 'rivet', text: () => `Keeps your combo [k:warm]: it is never less than [x:×${N.warm / 10}].` },
  { id: 'sugarbowl', name: 'Sugar Bowl', build: 'wild', rar: 3, boss: 'mouse', text: () => `Sugar rush! Once a bar is [k:half full], every line pays [p:+${N.rush} points].`, add: (x) => (x.low ? N.rush * x.lines : 0) },
  { id: 'locket', name: 'Locket', build: 'wild', rar: 3, boss: 'sweetheart', text: () => `Every [k:heart] you have adds [p:+${N.locket} points] to each line.`, add: (x) => N.locket * x.hearts * x.lines },
  { id: 'trafficlight', name: 'Traffic Light', build: 'bigpop', rar: 3, boss: 'stoplight', text: () => `Every [k:${N.green}rd tray] is green: its lines pay [x:triple].`, add: (x) => (x.green ? 2 * linesPay(x.lines) : 0) },
  { id: 'paintballoon', name: 'Paint Balloon', build: 'paint', rar: 3, boss: 'twins', text: () => `All your blocks are [k:red or blue], and every square pays [p:+${N.balloon} points].`, add: (x) => N.balloon * x.squares },
  { id: 'cardboardbox', name: 'Cardboard Box', build: 'brink', rar: 3, boss: 'mochi', text: () => `The [k:snugger] a block fits, the more its pop pays: [p:+${N.box} points] for each side that touches something.`, add: (x) => N.box * x.sides },
  { id: 'loadeddice', name: 'Loaded Dice', build: 'wild', rar: 3, boss: 'bandit', text: () => `It shows 1 to 6, and each line pays [p:+${N.pip} points] for every pip. Each pop rolls it again.`, add: (x, me) => N.pip * me.up * x.lines },
  { id: 'whiteglove', name: 'White Glove', build: 'wild', rar: 3, boss: 'demo', hidden: true, text: () => `His hand plays for you now: every [k:${N.hand}nd tray] it places a block that [k:pops a line].` },
  { id: 'playertwo', name: 'Player Two', build: 'wild', rar: 3, boss: 'proto', hidden: true, text: () => 'Every pop pays [x:double], and there is room for [k:1 more] crown.' },
];
// ---- Duos: the two builds each belongs to, in `duo`
const duos = [
  { id: 'wrecker', name: 'Wrecking Ball', duo: ['smash', 'bigpop'], text: () => `Full lines pop even with [k:stones] in them, for [p:+${N.wreck} points] a stone.`, add: (x) => N.wreck * (x.rocks || 0) },
  { id: 'domino', name: 'Domino Run', duo: ['bigpop', 'streak'], text: () => `When a line pops, the lines [k:beside it] tip over too if they miss [k:only 1 square], for [p:+${N.tip} points] each.`, add: (x) => N.tip * (x.tips || 0) },
  { id: 'avalanche', name: 'Avalanche', duo: ['streak', 'brink'], text: () => `When a row pops, [k:everything above it falls], for [p:+${N.slip} points] a square. What fills up pops too.` },
  { id: 'jellymold', name: 'Jelly Mold', duo: ['brink', 'paint'], text: () => `A block can lie on [k:${N.jelly} squares of its own color], for [p:+${N.melt} points] each.` },
  { id: 'marbles', name: 'Marbles', duo: ['paint', 'juggle'], text: () => `Once a tray, a block from your pocket pops with [k:all of its color] that it touches, for [p:+${N.marble} points] a square.`, add: (x) => N.marble * (x.along || 0) },
  { id: 'slingshot', name: 'Slingshot', duo: ['juggle', 'smash'], text: () => `Once a tray, a block from your pocket can land [k:on anything]. It smashes that for [p:+${N.shot} points] a square.` },
  { id: 'bowling', name: 'Bowling Ball', duo: ['smash', 'streak'], text: () => 'Put a block at the [k:left or right edge] of a row with a stone, and the [k:whole row pops].' },
  { id: 'mousetrap', name: 'Mousetrap', duo: ['smash', 'brink'], text: () => `If a stone lands in a gap of [k:${N.gap} squares or less], the trap snaps: no stone, and its [k:row and column] pop.` },
  { id: 'stainedglass', name: 'Stained Glass', duo: ['smash', 'paint'], text: () => `Squares in [k:your color] are glass. When they pop, they [k:blow up] like stones, for [p:${N.shard} points] a square.` },
  { id: 'checkerboard', name: 'Checkerboard', duo: ['bigpop', 'brink'], text: () => `A full [k:3×3 square] pops too, and counts as [k:${N.nine} lines].` },
  { id: 'disco', name: 'Disco Ball', duo: ['bigpop', 'paint'], text: () => `A line with [k:${N.disco} squares of one color] pops, even if it has gaps.` },
  { id: 'boomerang', name: 'Boomerang', duo: ['bigpop', 'juggle'], text: () => `A block that pops [k:${N.back} or more lines] comes back to your [k:pocket].` },
  { id: 'bracelet', name: 'Charm Bracelet', duo: ['streak', 'paint'], text: () => `When [k:${N.chain} squares of one color] touch, they pop like a line.` },
  { id: 'magichat', name: 'Magic Hat', duo: ['streak', 'juggle'], text: () => `With a combo going, swap [k:as often as you like]. Each swap costs [x:${N.magic} pop] of your combo.` },
  { id: 'tweezers', name: 'Tweezers', duo: ['brink', 'juggle'], text: () => `Once a tray, pick [k:1 square] off the board and put it in [k:any gap]. If that pops a line: [p:+${N.tweeze} points].` },
];
list.push(...duos.map((d) => ({ ...d, build: d.duo[0], rar: 2 })));
export const LIST = list;
export const CROWNS = Object.fromEntries(list.map((d) => [d.id, d]));
/** The builds a crown counts for: its own, or both of a duo. */
export const homesOf = (id) => CROWNS[id].duo || [CROWNS[id].build];

// ---------------------------------------------------------------- asking about a run's crowns

let hidden = null; // a crown that doesn't count for a moment: see `without`
/** Is this crown on the shelf? One that somebody has put on the board does nothing until it is back. `away` is its square. */
export const here = (me) => me.away == null;
export const has = (run, id) => id !== hidden && run.crowns.some((me) => me.id === id && here(me));
/** What `fn` says when the run doesn't have this crown: the difference is what the crown is worth. */
export function without(id, fn) { hidden = id; try { return fn(); } finally { hidden = null; } }
/** The duo crown on this shelf, if there is one. */
export const duoOf = (run) => run.crowns.find((me) => CROWNS[me.id].duo)?.id || null;
/** Can this crown turn up in this run? Not before the player has earned it, and those for hammers wait until a player on a map with small blocks has some. A duo waits for a crown of each of its builds. */
export const useful = (run, id) => !run.locked?.includes(id) && (!CROWNS[id].duo || (!duoOf(run) && CROWNS[id].duo.every((build) => run.crowns.some((me) => CROWNS[me.id].build === build)))) && (!['anvil', 'piledriver', 'bulldozer'].includes(id) || mapOf(run).bag !== 'small' || power(run, 'heavy') || has(run, 'steamroller')) && !(id === 'popper' && mapOf(run).colors);
const turn = (run, id, every) => has(run, id) && run.crowns.find((me) => me.id === id).n % every === every - 1;

/** A new crown for the shelf. `made`: the points it has brought in so far. */
export const fresh = (id) => ({ id, up: 0, n: 0, made: 0 });
/** The builds of a run's crowns, the one with the most crowns first. */
export function buildsOf(run) {
  const count = {};
  for (const { id } of run.crowns) for (const build of homesOf(id)) if (build !== 'wild') count[build] = (count[build] || 0) + 1;
  return Object.entries(count).sort((a, b) => b[1] - a[1]);
}
export const matching = (run) => Object.keys(BUILDS).some((build) => run.crowns.filter((me) => here(me) && homesOf(me.id).includes(build)).length >= 3);

/** Is this pop the one a Volcano Kit erupts on, or the one a Double Scoop counts as one line more? */
export const erupts = (run) => turn(run, 'volcano', N.erupt);
/** And does a Slinky take a line along with it? */
export const steps = (run, combo = run.fight.combo) => has(run, 'slinky') && (combo + 1) % N.steps === 0;
export const scoops = (run) => turn(run, 'scoops', N.scoop);
/** How many crowns fit on this run's shelf. */
export const shelfOf = (run) => SHELF + (mapOf(run).shelf || 0) + (power(run, 'shelf') ? 1 : 0) + (has(run, 'playertwo') ? 1 : 0);
/** How many blocks in a row may pop nothing. */
export const lampsOf = (run) => (has(run, 'jumprope') ? N.rope : 3) + (power(run, 'keeper') ? V.keeper : 0);
/** What a combo of `n` pops in a row multiplies the last of them by: ×1, ×1.2, ×1.4… and ×3 at most, without crowns. */
export function timesOf(run, n) {
  const [from, top] = has(run, 'rocket') ? [N.rocketFrom, N.rocketTop] : [10, 30];
  return (Math.max(has(run, 'thermos') ? N.warm : 0, Math.min(top, from + (has(run, 'trampoline') ? 4 : 2) * Math.max(0, n - 1))) + (power(run, 'turbo') ? V.turbo : 0)) / 10;
}
export const heartsOf = (run) => 3 + (mapOf(run).hearts || 0) + (has(run, 'teddy') ? 1 : 0);
/** How many blocks a tray shows, and how many of them get placed. */
export function trayOf(run) { const place = (run.fight.hand || mapOf(run).hand || 3) + (has(run, 'lunchbox') ? 1 : 0); return { place, show: place + (has(run, 'crystalball') && run.fight.no % N.trays === 0 ? N.balls : 0) }; }

export const extraSwaps = (run) => (has(run, 'yoyo') ? N.yoyo : 0) + (has(run, 'shuffler') ? 1 : 0) + (power(run, 'swapper') ? V.swaps : 0);

/** What a pattern pays on top, on the level this run has it. */
export const patternPay = (run, id) => PATTERN[id].up * ((run.patterns?.[id] || 1) - 1);
/** What a pop pays, and what each crown put in: `by` has its place on the shelf and its points. `plus` is its pattern's. Player Two comes last, and pays all of it again. */
export function payOf(run, x) {
  const pattern = patternOf(x.lines, x.both);
  const plus = patternPay(run, pattern);
  let sum = linesPay(x.lines) + plus + (x.boom || 0);
  const by = [];
  run.crowns.forEach((me, k) => {
    const add = me.id === hidden || !here(me) ? 0 : Math.round(CROWNS[me.id].add?.(x, me) || 0);
    if (add) by.push({ k, id: me.id, add });
    sum += add;
  });
  if (hidden !== 'playertwo' && has(run, 'playertwo')) {
    by.push({ k: run.crowns.findIndex((me) => me.id === 'playertwo'), id: 'playertwo', add: sum * (N.two - 1) });
    sum *= N.two;
  }
  const times = timesOf(run, x.combo);
  return { gain: Math.round(sum * times), sum, times, by, pattern, plus };
}

/** The words that say how a crown on the shelf is doing. */
export function stateOf(me) {
  const def = CROWNS[me.id];
  if (def.grows) return me.up >= def.grows[1] ? `Full: [p:+${me.up} points].` : `Now [p:+${me.up} points].`;
  if (me.id === 'loadeddice' && me.up) return `Now it shows [k:${me.up}].`;
  return '';
}
