// Who the player meets, and what they do. Only words and numbers: how a trick works is in rules.js, and how it looks is
// in foes.js.
//
// A boss has three bars and a champion five, and each bar has a phase. `attack` is what comes each time, part by part:
// `gum*3 one` is three pieces of gum and a stone. `rounds` are attacks that take turns. `every` is how many trays apart,
// and `trick` a rule that holds all the time. Where Easy, Normal and Hard differ there are three values. `does` tells
// the player, and `what` comes next. `again`: how full the last bar gets once more, the first time it is empty.
//
// `knock` says how a trick is beaten. Whoever is beaten at his own trick is knocked out for a tray: he does nothing, and
// everything that pops counts double. `walls`: he is beaten when nothing at all gets through. The others pay points for that.
//
// Every boss works on the board or on the tray, never on crowns. And everyone throws some stones, so a player who lives
// off stones is never left with nothing.

/** What the parts of an attack are: how a player meets them. */
export const PARTS = {
  // On a free square: a block there stops it.
  one: 'cover', pair: 'cover', clump: 'cover', slab: 'cover', col: 'cover', row: 'cover',
  dust: 'cover', splat: 'cover', drip: 'cover', nap: 'cover', stretch: 'cover', p2: 'cover', take: 'cover',
  // Two stones, each the other's mirror image. And the King's guards: `guard` comes in from above, `flank` from a side.
  mirror: 'cover', guard: 'cover', flank: 'cover',
  // On one of your squares: pop it in time. `burrow` is where Sprinkles jumps in, `half` one half of Sweetheart's heart,
  // and `swat` what Mochi is about to push off the table.
  gum: 'pop', lift: 'pop', burrow: 'pop', half: 'pop', swat: 'pop',
  // A block of your tray: place it first.
  snatch: 'tray',
  // The board itself, or the glass over it.
  flip: 'move', push: 'move', light: 'move', slam: 'move', print: 'move', tumble: 'move', king: 'move',
  // Rivet's crane, whose load falls where the player lets it, and the paint of Spark & Splash.
  crane: 'move', brush: 'move',
  // Big Shot's safe, and the sides that The Frame closes.
  vault: 'move', frame: 'move',
  // What is around the board. Each of these has a way to stop it: see `STOP`.
  rew: 'move', bin: 'move', trade: 'move',
};
/** What works as a whole or not at all: stop one square of it, and nothing comes of the rest. */
export const WHOLE = new Set(['nap', 'p2', 'lift']);
/** What stops a move that has no squares: a pop, a swap, placing the block he looks at, or a pop of every line he shakes. */
export const STOP = { rew: 'pop', bin: 'swap', trade: 'place', slam: 'lines' };

/** The colors of Spark & Splash. */
export const [RED, BLUE] = [0, 3];

// ---------------------------------------------------------------- the levels

/** How much falls in a stage, on Easy, Normal and Hard: this many squares, this many trays apart. */
const FALL = {
  1: { squares: [2, 3, 4], every: [3, 3, 2] },
  2: { squares: [4, 5, 6], every: [3, 2, 2] },
  3: { squares: [5, 6, 8], every: [3, 2, 2] },
};
/** Past the last stage, for runs that go on and on, attacks come this many trays sooner: one every other stage. */
export const sooner = (stage) => Math.max(0, Math.floor((stage - 3) / 2));
/** And two squares more fall each time. */
const fall = (stage) => FALL[stage] || { squares: FALL[3].squares.map((n) => n + 2 * (stage - 3)), every: FALL[3].every.map((n) => Math.max(1, n - sooner(stage))) };
/** A kind of level: `way` falls, which covers `unit` squares. */
const level = (id, name, way, unit, stages, one, many) => ({
  id, name, kind: 'A level', stages,
  phases: [{
    every: (stage) => fall(stage).every,
    attack: (stage) => fall(stage).squares.map((n) => `${way}*${Math.max(1, Math.round(n / unit))}`),
    does: (n) => `${n === 1 ? one : many.replace('{n}', n)} {trays}`,
    what: (n) => (n === 1 ? one : many.replace('{n} ', '')).replace(/ lands?$/, '').replace(/^./, (x) => x.toUpperCase()),
  }],
});

/** How many stones come along in a level with a rule of its own, on Easy, Normal and Hard. */
const TOSS = { 1: [1, 1, 2], 2: [2, 2, 3], 3: [2, 3, 4] };
/**
 * A level with a rule of its own, which holds all the time: `trick`. A few single stones land as well. There is one before
 * every boss, and it is what makes one level feel different from the next.
 */
const twist = (id, name, trick, does, more = {}) => ({
  id, name, kind: 'A level', twist: true, stages: [1, 2, 3],
  phases: [{
    every: (stage) => fall(stage).every, trick, does, what: (n) => (n === 1 ? 'A stone' : 'Stones'),
    attack: (stage) => TOSS[Math.min(3, stage)].map((n) => `one*${n + Math.max(0, stage - 3)}`),
  }],
  ...more,
});

// ---------------------------------------------------------------- the bosses

const boss = (id, name, text, talk, phases, more = {}) => ({ id, name, text, talk, kind: 'A boss', boss: true, phases, ...more });
const champ = (id, name, text, talk, phases, more = {}) => ({ id, name, text, talk, kind: 'A champion', boss: true, last: true, phases, ...more });
const EVERY = [3, 3, 2]; // how many trays apart a boss's attacks come, mostly
const FAST = [3, 2, 2];  // and a champion's
/**
 * The last one's tricks. In a phase with `rounds` they come one after another, and then from the start again. All the while
 * he plays along: `turn` is how many blocks he puts on the board after each tray of the player's.
 */
const HIS = {
  toss: { what: 'Stones', attack: ['one*2', 'one*3', 'one*4'] },
  lift: { what: 'His move', attack: ['lift one', 'lift one*2', 'lift one*3'] },
  print: { what: 'A handprint', attack: ['print one', 'print one*2', 'print one*3'] },
  slam: { what: 'A slam', attack: ['slam:2 one', 'slam:2 one*2', 'slam:2 one*3'] },
  // What he brings along later, one more with every meeting: see `MEETINGS`.
  rew: { what: 'The remote', attack: ['rew one', 'rew one*2', 'rew one*3'], does: 'Rewinds the blocks you place' },
  take: { what: 'A grab', attack: ['take one', 'take one*2', 'take one*3'], does: 'Puts one of your crowns on the board' },
  bin: { what: 'A throw', attack: ['bin one*2', 'bin one*3', 'bin one*4'], does: 'Throws your Swap away' },
  p2: { what: 'Player 2', attack: ['p2 one', 'p2 one*2', 'p2 one*3'], does: 'Lets Player 2 join in' },
  trade: { what: 'A trade', attack: ['trade one*2', 'trade one*3', 'trade one*4'], does: 'Trades blocks of your tray' },
};

export const FIGHTS = Object.fromEntries([
  // ---- levels
  {
    id: 'pebbles', name: 'First stones', kind: 'A level', stages: [],
    phases: [{ every: [3, 3, 2], attack: ['one', 'one', 'one*2'], does: ['A stone lands {trays}', 'A stone lands {trays}', '2 stones land {trays}'], what: ['A stone', 'A stone', 'Stones'] }],
  },
  level('rain', 'Falling stones', 'one', 1, [1], 'a stone lands', '{n} stones land'),
  level('pairs', 'Twin stones', 'pair', 2, [1, 2, 3], 'a pair lands', '{n} pairs land'),
  level('hail', 'Hailstorm', 'one', 1, [2, 3], 'a stone lands', '{n} stones land'),
  level('rocks', 'Rockfall', 'clump', 4, [2, 3], 'a clump lands', '{n} clumps land'),
  level('slide', 'Rock slide', 'row', 4, [2, 3], 'a row lands', '{n} rows land'),
  level('pillars', 'Falling pillars', 'col', 4, [2, 3], 'a pillar lands', '{n} pillars land'),
  level('meteor', 'Meteors', 'slab', 6, [3], 'a meteor lands', '{n} meteors land'),
  // `gold`: how many golden lines there are. `belts`: how many rows move along, in each stage. `drop`: a block falls from where the
  // player lets it go. `huge`: this many blocks to a tray, and all of them big ones.
  twist('golden', 'Golden lines', { gold: 4 }, 'Only golden lines fill the bar', { tune: 0.53 }),
  twist('belts', 'Moving belts', { belts: [2, 2, 2] }, 'Some rows move along after every block', { tune: 0.92 }),
  twist('dropzone', 'Drop zone', { drop: true }, 'Blocks fall when you let go', { tune: 0.95 }),
  twist('huge', 'Big blocks', { huge: 2 }, 'Big blocks, but only 2 a tray', { tune: 1.2 }),

  // ---- bosses of the first stage
  // Each of them has a rule of his own that holds all the time (`trick`), and it is what makes one fight feel different
  // from the next. His attacks are mostly single stones.
  // `stick`: a block has to touch the last one. `slip`: blocks slide on, to the left and the right, and with a 2 up and down
  // as well. `runs`: he is on the board himself, and runs on by so many squares with every block. `loot`: one color turns to
  // stone when it pops, up to so many squares at a time. `rock`: this many blocks of a tray have a stone in them.
  boss('sticky', 'Sticky', 'Every block must touch the last one. A pop sets you free, and so does a tray that can’t touch it.',
    { hello: 'You’re stuck with me now!', mark: ['Chew on this!', 'Sticky time!', 'Gum for everyone!'], blocked: 'Hey, my gum!', gloat: 'Stuck? Hee hee!', wins: 'Stuck forever!', bye: 'Ugh, I came unstuck!' },
    [
      { every: EVERY, attack: 'one*2', trick: { stick: 1 }, does: 'Each block must touch the last', what: 'Stones' },
      { every: EVERY, attack: 'one*3', trick: { stick: 1 }, does: 'Each block must touch the last', what: 'Stones' },
      { every: EVERY, attack: 'pair*2', trick: { stick: 1 }, does: 'Still sticky, and he throws pairs', what: 'Pairs' },
    ], { tune: 0.95 }),
  boss('slimeball', 'Slimeball', 'His slime is slippery: blocks slide on until something stops them. With every tray it flows another way.',
    { hello: 'Hope you like slime!', mark: ['Blorp!', 'Slip and slide!', 'More slime!'], blocked: 'Blorp?!', gloat: 'Slimed ya!', wins: 'All slime, all mine!', bye: 'Blorp… I’m all dried up!' },
    [
      { every: EVERY, attack: 'one*2', trick: { slip: 1 }, does: 'Blocks slide to one side', what: 'Stones' },
      { every: EVERY, attack: 'one*2', trick: { slip: 2 }, does: 'Blocks slide in any direction', what: 'Stones' },
      { every: EVERY, attack: 'one*3', trick: { slip: 2 }, does: 'Slippery, with more stones', what: 'Stones' },
    ], { begins: 2, tune: 0.97 }),
  boss('speedy', 'Speedy', 'He runs on with every block you place, and drops a stone with every new tray.',
    { hello: 'Better be quick, slowpoke!', mark: ['Zoom!', 'Too slow!', 'Next!', 'Keep up!'], blocked: 'Whoa, quick!', gloat: 'Out of breath?', wins: 'Fastest win ever!', bye: 'Too fast for me?!' },
    [
      { every: EVERY, attack: 'one', trick: { runs: 2 }, does: 'Runs on with every block', what: 'A stone' },
      { every: EVERY, attack: 'one*2', trick: { runs: 2 }, does: 'Runs on, with more stones', what: 'Stones' },
      { every: EVERY, attack: 'one*2', trick: { runs: 3 }, does: 'Runs even faster', what: 'Stones' },
    ], { tune: 1.15, knock: 'Wall him in, or pop a line with him in it, and he is [k:knocked out]!' }),
  boss('thief', 'Color Thief', 'One color is his: what you pop of it turns to stone. After two trays he wants another one.',
    { hello: 'Ooh, I’ll take that color!', mark: ['Mine, all mine!', 'What a pretty color!', 'Yoink!'], blocked: 'My colors!', gloat: 'So grey. So lovely.', wins: 'The whole rainbow is mine!', bye: 'Fine, have your colors back!' },
    [
      { every: EVERY, attack: 'one', trick: { loot: 2 }, does: 'One color turns to stone', what: 'A stone' },
      { every: EVERY, attack: 'one', trick: { loot: 3 }, does: 'More of it turns to stone', what: 'A stone' },
      { every: EVERY, attack: 'one*2', trick: { loot: 4 }, does: 'Even more turns to stone', what: 'Stones' },
    ], { tune: 0.92 }),
  boss('blockhead', 'Blockhead', 'Puts a rock in one of your blocks. You decide where it lands.',
    { hello: 'Try breaking these rocks!', mark: ['Rock incoming!', 'Catch!', 'Here comes a big one!'], blocked: 'Hey! No fair!', gloat: 'Ha! Rock solid!', wins: 'Rocks rule!', bye: 'My poor rocks!' },
    [
      { every: EVERY, attack: 'one', trick: { rock: 1 }, does: 'Puts a rock in one block', what: 'A stone' },
      { every: EVERY, attack: 'one', trick: { rock: 1 }, does: 'Puts a rock in one block', what: 'A stone' },
      { every: EVERY, attack: 'one*2', trick: { rock: 1 }, does: 'Still rocks, and more stones', what: 'Stones' },
    ], { tune: 0.75, board: ['44....44', '4......4', '........', '........', '........', '........', '4......4', '44....44'] }),
  boss('peekaboo', 'Peekaboo', 'Hides blocks of your tray. You see the next one after you place one.',
    { hello: 'Peekaboo! Guess what’s next!', mark: ['Guess where!', 'No peeking!', 'Boo!'], blocked: 'You looked!', gloat: 'Surprise!', wins: 'Never saw it coming!', bye: 'You peeked, didn’t you?' },
    [
      { every: EVERY, attack: 'one*2', trick: { hide: 1 }, does: 'Hides 1 block of your tray', what: 'Stones' },
      { every: EVERY, attack: 'one*4', trick: { hide: 2 }, does: 'Hides 2 blocks of your tray', what: 'Stones' },
      { every: EVERY, attack: 'pair*3', trick: { hide: 2 }, does: 'Hides 2 blocks, throws pairs', what: 'Pairs' },
    ]),
  boss('dizzy', 'Dizzy', 'Spins the whole board. What falls furthest turns to stone.',
    { hello: 'Round and round we go!', mark: ['Wheee!', 'Hold on tight!', 'Spin, spin, spin!'], blocked: 'My head…', gloat: 'Dizzy yet?', wins: 'And round it goes!', bye: 'Whoa… the room is spinning…' },
    [
      { every: FAST, attack: 'tumble:4', does: 'Spins the board {trays}', what: 'Spins' },
      { every: FAST, attack: 'tumble:5', does: 'Spins the board {trays}', what: 'Spins' },
      { every: FAST, attack: 'tumble:7', does: 'Spins the board {trays}', what: 'Spins' },
    ], { tune: 1.06, walls: true, knock: 'Let nothing turn to stone, and he is [k:knocked out]!' }),

  // ---- bosses of the second stage
  // `vault`: his safe, with so many coins in it. There is never more than one. `frame`: so many sides close, and the next time others.
  boss('bigshot', 'Big Shot', 'His safe blocks your lines. Pop beside it 3 times to crack it open and take the coins.',
    { hello: 'Stones? How cheap. I bring a safe.', mark: ['Keep the change!', 'Pocket money!', 'Big money!'], blocked: 'Hey, that was my gold!', gloat: 'Money talks!', wins: 'Everything has a price!', bye: 'Okay, that was a big shot.' },
    [
      { every: EVERY, attack: 'vault:4 one', does: 'His safe blocks your lines', what: 'A delivery' },
      { every: EVERY, attack: 'vault:5 one*2', does: 'His safe blocks your lines', what: 'A delivery' },
      { every: EVERY, attack: 'vault:6 one*3', does: 'His safe blocks your lines', what: 'A delivery' },
    ], { tune: 0.95, knock: 'Crack his safe, and he is [k:knocked out]!' }),
  boss('frame', 'The Frame', 'His frame closes in over the edges of your board. Less room, but shorter lines.',
    { hello: 'Nobody touches my edges!', mark: ['Picture perfect!', 'Straighten up!', 'Stay in the frame!'], blocked: 'You smudged it!', gloat: 'Framed!', wins: 'A masterpiece!', bye: 'Hey! You framed me!' },
    [
      { every: EVERY, attack: 'frame:2 one*2', does: 'His frame closes 2 sides', what: 'The frame' },
      { every: EVERY, attack: 'frame:2 one*3', does: 'His frame closes 2 sides', what: 'The frame' },
      { every: EVERY, attack: 'frame:4 one*3', does: 'His frame closes in even more', what: 'The frame' },
    ]),
  boss('double', 'Double Trouble', 'Every block you place lands twice, mirrored. So do their stones.',
    { hello: 'Seeing double? We’re the real ones!', mark: ['Two for you!', 'Double, double!', 'Twice the fun!'], blocked: 'Not twice!', gloat: 'Two against one!', wins: 'Double win!', bye: 'Double trouble? No trouble.' },
    [
      { every: [2, 2, 2], attack: 'mirror', trick: { twice: 1 }, does: 'Everything lands twice', what: 'Twin stones' },
      { every: [2, 1, 1], attack: 'mirror', trick: { twice: 1 }, does: 'Everything lands twice', what: 'Twin stones' },
      { every: [2, 2, 2], attack: 'mirror*2', trick: { twice: 1 }, does: 'Everything lands twice', what: '2 pairs of stones' },
    ], { tune: 2.4, even: true, walls: true, knock: 'Block all of their stones, and they are [k:knocked out]!' }),
  // `water`: it rises by a row with every tray, up to so many. `stomp`: he steps where the last block went, every so many
  // trays. `tax`: one block of the tray goes in his corner.
  boss('leaky', 'Leaky', 'Only lines above the water pop. It rises with every tray, and every pop lets some out.',
    { hello: 'Free refills today!', mark: ['Drip… drip…', 'Got a bucket?', 'Here comes the rain!'], blocked: 'All plugged up!', gloat: 'What a mess!', wins: 'Washed away!', bye: 'Drip… drip… done.' },
    [
      { every: EVERY, attack: 'one', trick: { water: 3 }, does: 'The water keeps rising', what: 'A stone' },
      { every: EVERY, attack: 'one*2', trick: { water: 4 }, does: 'The water rises even higher', what: 'Stones' },
      { every: EVERY, attack: 'one*2', trick: { water: 5 }, does: 'The water rises even higher', what: 'Stones' },
    ], { tune: 0.84 }),
  boss('giant', 'The Giant', 'He steps where you put the last block of a tray, and turns it to stone. Aim for his own stones!',
    { hello: 'Think bigger, tiny!', mark: ['Fee, fi, fo…', 'Watch your toes!', 'Big step!'], blocked: 'Ow! My toe!', gloat: 'Tiny problem?', wins: 'Fum!', bye: 'The bigger they are…' },
    [
      { every: EVERY, attack: 'one*2', trick: { stomp: 2 }, does: 'Steps on your last block', what: 'Stones' },
      { every: EVERY, attack: 'one*3', trick: { stomp: 2 }, does: 'Steps on your last block', what: 'Stones' },
      { every: EVERY, attack: 'one*3', trick: { stomp: 1 }, does: 'Steps on every last block', what: 'Stones' },
    ], { tune: 0.87, knock: 'Make him step on 3 stones at once, and he is [k:knocked out]!' }),
  boss('taxman', 'Taxman', 'Beating him pays 12 coins. One block of every tray goes in his corner, or you pay a coin.',
    { hello: 'There’s a prize. After taxes.', mark: ['Tax day!', 'Sign here, please!', 'And one for me!'], blocked: 'Tax fraud!', gloat: 'It all adds up!', wins: 'Paid in full!', bye: 'Keep the change!' },
    [
      { every: EVERY, attack: 'one*2', trick: { tax: 1 }, does: 'A block goes in his corner', what: 'Stones' },
      { every: EVERY, attack: 'one*3', trick: { tax: 1 }, does: 'A block goes in his corner', what: 'Stones' },
      { every: EVERY, attack: 'pair*2', trick: { tax: 1 }, does: 'Still taxes, and he throws pairs', what: 'Pairs' },
    ], { prize: 12 }),
  boss('judge', 'The Judge', 'Only rows can pop, then only columns. When the rule changes, the lines that waited pop at once.',
    { hello: 'Order on the board!', mark: ['New ruling!', 'Order! Order!', 'The court has decided!'], blocked: 'Objection!', gloat: 'Guilty!', wins: 'Case closed!', bye: 'Case dismissed!' },
    [
      { every: EVERY, attack: 'light one*3', trick: { rule: 1 }, does: 'Only rows, then only columns', what: 'A new rule' },
      { every: [3, 2, 2], attack: 'light one*3', trick: { rule: 1 }, does: 'Only rows, then only columns', what: 'A new rule' },
      { every: [2, 1, 1], attack: 'light one*2', trick: { rule: 1 }, does: 'A new rule {trays}', what: 'A new rule' },
    ], { tune: 0.97 }),
  // `party`: no line pops before the last block of the tray. `takes`: he places the last one himself, if the one before it didn't pop.
  boss('pooper', 'Party Pooper', 'Nothing pops until your tray is empty. Then it all goes at once!',
    { hello: 'No fun allowed!', mark: ['Party’s over!', 'Not yet!', 'Surprise… not.'], blocked: 'You swept it up?!', gloat: 'Told you. No fun.', wins: 'Everybody go home!', bye: 'Fine… party on.' },
    [
      { every: EVERY, attack: 'one*3', trick: { party: 1 }, does: 'Lines wait for your last block', what: 'Stones' },
      { every: EVERY, attack: 'pair*2', trick: { party: 1 }, does: 'Lines wait, and he throws pairs', what: 'Pairs' },
      { every: EVERY, attack: 'pair*3', trick: { party: 1 }, does: 'Lines wait, and he throws pairs', what: 'Pairs' },
    ], { tune: 1.25 }),
  boss('snatcher', 'Snatcher', 'Puts the last block of your tray down himself, unless the one before it pops.',
    { hello: 'Ooh, shiny block. Mine!', mark: ['I’ll take that one!', 'Finders keepers!', 'Ooh, gimme!'], blocked: 'I wanted that!', gloat: 'Easy pickings!', wins: 'Into the sack with you!', bye: 'Here, have it back!' },
    [
      { every: EVERY, attack: 'one*2', trick: { takes: 1 }, does: 'He plays your last block', what: 'Stones' },
      { every: EVERY, attack: 'one*3', trick: { takes: 1 }, does: 'He plays your last block', what: 'Stones' },
      { every: EVERY, attack: 'pair*2', trick: { takes: 1 }, does: 'Still does, and throws pairs', what: 'Pairs' },
    ]),
  boss('lock', 'The Lock', 'Puts chains on your blocks. A pop opens them.',
    { hello: 'No way out!', mark: ['Clink!', 'Lock and load!', 'Where’s your key?'], blocked: 'Not my chains!', gloat: 'Locked out!', wins: 'I threw away the key!', bye: 'How did you get the key?!' },
    [
      { every: EVERY, attack: 'one*3', trick: { tie: 1 }, does: 'Chains 1 block until you pop', what: 'Stones' },
      { every: EVERY, attack: 'one*4', trick: { tie: 2 }, does: 'Chains 2 blocks until you pop', what: 'Stones' },
      { every: EVERY, attack: 'pair*3', trick: { tie: 2 }, does: 'Chains 2 blocks, throws pairs', what: 'Pairs' },
    ]),

  // ---- the champions
  champ('king', 'The Block King', 'His guards march over your board, one step for every block you place.',
    { hello: 'Bow before the Block King!', mark: ['Guards! March!', 'Left, right! Left, right!', 'From both sides!', 'Squad, attack!', 'Make way for the King!'], blocked: 'Impossible!', gloat: 'Kneel! Kneel, I say!', wins: 'Long live me!', bye: 'My crown! My beautiful crown!' },
    [
      { every: FAST, attack: 'guard*4', does: 'His guards march down your board', what: 'Guards', shout: 'Guards, march!' },
      { every: FAST, attack: 'flank*4', does: 'His guards march in from the side', what: 'Guards', shout: 'From the side! March!' },
      { every: FAST, attack: 'guard*3 flank*2', does: 'His guards come from two sides', what: 'Guards', shout: 'Now from two sides!' },
      { every: FAST, attack: 'guard*6', does: 'His guards come in squads', what: 'A squad', shout: 'Send in the squads!' },
      { every: [2, 2, 2], attack: 'king', does: 'He walks your board himself!', what: 'The King', shout: 'Must I do it all myself?!' },
    ], { tune: 1.22, skin: 'knight', walls: true, knock: 'Trap them all in full lines, and he is [k:knocked out]!', board: ['........', '........', '........', '1..11..1', '1..11..1', '11.11.11', '1011.131', '1111.111'] }),
  champ('rivet', 'Rivet', 'Swings girders over your board. They drop when your tray is empty.',
    { hello: 'Mind your head! Big build today!', mark: ['Heads up!', 'Coming down!', 'Safety first!'], blocked: 'Who put that there?', gloat: 'Another floor, done and dusted!', wins: 'Tower’s finished!', bye: 'Clocking out! Ow, my bolts…' },
    [
      { every: FAST, attack: 'crane:1', does: 'Swings a girder over your board', what: 'His girder', shout: 'Mind your head!' },
      { every: FAST, attack: 'crane:2', does: 'Swings a double load', what: 'His load', shout: 'Double load!' },
      { every: FAST, attack: ['crane:3', 'crane:3 one', 'crane:3 one*2'], does: 'Swings a long beam', what: 'His beam', shout: 'Straight up!' },
      { every: FAST, attack: ['crane:2 one', 'crane:2 one*2', 'crane:2 one*3'], does: 'Double loads, and loose bolts', what: 'His load', shout: 'Double shift!' },
      { every: [2, 2, 2], attack: 'crane:6', does: 'A wrecking ball swings along!', what: 'His load and the ball', shout: 'Topping out!' },
    ], { tune: 1.08, skin: 'girder', knock: 'Pick your moment: if they fill a line of yours, he is [k:knocked out]!' }),
  champ('mouse', 'Sprinkles', 'Digs into your blocks and eats a square with every block you place.',
    { hello: 'It’s not a hole, it’s my front door!', mark: ['Sniff, sniff…', 'Snack time!', 'I smell cheese!'], blocked: 'Hey, my snack!', gloat: 'Mmm, crunchy!', wins: 'All crumbs, all mine!', bye: 'Okay, okay! Have a crumb!' },
    [
      { every: FAST, attack: 'burrow:1', does: 'Eats a square with every block', what: 'A snack', shout: 'Snack time!' },
      { every: FAST, attack: ['burrow:1 one', 'burrow:1 one*2', 'burrow:1 one*3'], does: 'Rolls sugar cubes at you, too', what: 'A snack', shout: 'Sugar cubes!' },
      { every: FAST, attack: 'burrow:2', does: 'Eats 2 squares with every block', what: 'A big snack', shout: 'Nom nom nom!' },
      { every: FAST, attack: ['burrow:2 one', 'burrow:2 one*2', 'burrow:2 one*3'], does: 'Eats 2, and rolls sugar cubes', what: 'A big snack', shout: 'Still hungry!' },
      { every: [2, 2, 2], attack: 'burrow:3', does: 'Sugar rush: he eats 3 at a time!', what: 'A feast', shout: 'SUGAR RUSH!' },
    ], { skin: 'sugar', knock: 'Pop his line or starve him, and he is [k:knocked out]!' }),
  champ('sweetheart', 'Sweetheart', 'Breaks her heart in two and sticks the halves on your blocks.',
    { hello: 'My heart is yours!', mark: ['You broke it?!', 'Be mine!', 'Don’t you like me?'], blocked: 'You don’t want it?', gloat: 'Waaah!', wins: 'Together forever!', bye: 'You’re breaking my heart!' },
    [
      { every: FAST, attack: ['half one', 'half one', 'half one*2'], does: 'Breaks her heart in two', what: 'A broken heart', shout: 'My heart is yours!' },
      { every: FAST, attack: ['half one', 'half one*2', 'half one*2'], trick: { tie: 1 }, does: 'Holds on to a block until you pop', what: 'A broken heart', shout: 'Hold my hand!' },
      { every: FAST, attack: ['half*2 one', 'half*2 one', 'half*2 one*2'], does: 'Breaks two hearts at once', what: 'Broken hearts', shout: 'Two for you!' },
      { every: FAST, attack: ['half*2 drip', 'half*2 drip*2', 'half*2 drip*3'], does: 'Tears that land refill her bar', what: 'Broken hearts', shout: 'Waaah!' },
      { every: FAST, attack: ['half*3 one', 'half*3 one', 'half*3 one*2'], does: 'Breaks three hearts at once!', what: 'Broken hearts', shout: 'Don’t go!' },
    ], { tune: 0.88, skin: 'candy', knock: 'Pop both halves in time, and she is [k:knocked out]!' }),
  champ('stoplight', 'Stoplight', 'On red, a pop costs you stones. On green, pops count double.',
    { hello: 'Halt! Wait for the green!', mark: ['Beep beep!', 'Road work ahead!', 'Watch the lights!'], blocked: 'That’s a violation!', gloat: 'I said RED!', wins: 'End of the road!', bye: 'Fine! Green light! Go, go!' },
    [
      { every: FAST, attack: ['one*2', 'one*3', 'one*4'], trick: { lamp: 1, need: 3, cones: 2 }, does: 'Red: don’t pop. Green: pops ×2!', what: 'Cones', shout: 'Red light!' },
      { every: FAST, attack: ['push', 'push one', 'push one*2'], trick: { lamp: 1, need: 3, cones: 2 }, does: 'Cars push your lines along, too', what: 'A car', shout: 'Beep beep!' },
      { every: FAST, attack: ['row', 'row one', 'row one*2'], trick: { lamp: 1, need: 3, cones: 3 }, does: 'Closes off a road, too', what: 'A roadblock', shout: 'Road closed!' },
      { every: FAST, attack: ['push*2', 'push*2 one', 'push*2 one*2'], trick: { lamp: 1, need: 4, cones: 3 }, does: 'Rush hour: two cars at once!', what: 'Two cars', shout: 'RUSH HOUR!' },
      { every: FAST, attack: ['one*2', 'one*3', 'one*4'], trick: { lamp: 2, need: 2, cones: 2 }, does: 'The light changes with every block!', what: 'Cones', shout: 'Red! Green! Red!' },
    ], { tune: 1.75, skin: 'cone', knock: 'Light all his lamps on one green, and he is [k:knocked out]!' }),
  champ('twins', 'Spark & Splash', 'Two bosses, two bars. Red squares hurt Spark, blue ones hurt Splash.',
    { hello: 'Red is best! No, blue is best!', mark: ['My turn!', 'No, MY turn!', 'I’m telling!'], blocked: 'Your fault!', gloat: 'We win! I mean, I win!', wins: 'Best team ever!', bye: 'This is YOUR fault! No, YOURS!' },
    [
      { every: FAST, attack: ['brush splat*2', 'brush splat*3', 'brush splat*4'], trick: { duo: 1 }, does: 'Red hurts Spark, blue hurts Splash', what: 'Paint', shout: 'Paint fight!' },
      { every: FAST, attack: ['brush clump', 'brush clump one', 'brush clump one*2'], trick: { duo: 1 }, does: 'Build a toy fort, too', what: 'Paint and a fort', shout: 'Fort!' },
      { every: FAST, attack: 'brush snatch splat*3', trick: { duo: 1 }, does: 'Grab a block of your tray, too', what: 'Paint and a grab', shout: 'Finders keepers!' },
      { every: FAST, attack: ['brush flip one', 'brush flip one*2', 'brush flip one*3'], trick: { duo: 1 }, does: 'Flip the whole board over, too', what: 'Paint and a flip', shout: 'Switcheroo!' },
      { every: FAST, attack: ['splat*3 clump', 'splat*4 clump', 'splat*4 clump one'], trick: { duo: 1, swap: 1 }, does: 'Red and blue swap all the time!', what: 'Paint and a fort', shout: 'Swap! No, swap back!' },
    ], { skin: 'fort', knock: 'Empty both bars together: [k:Double K.O.]!' }),
  champ('mochi', 'Mochi', 'Strolls over your board and swats your squares off the table.',
    { hello: 'Mrrrow.', mark: ['Mrrp?', 'Prrrt!', '*stares at you*'], blocked: 'Hsss!', gloat: 'Purrrrr.', wins: 'Zzz…', bye: 'Mrrp…' },
    [
      { every: FAST, attack: ['nap:4 swat', 'nap:4 swat*2', 'nap:4 swat*3'], trick: { box: 1 }, does: 'Swats your squares, and naps', what: 'A cat nap', shout: '*swat*' },
      { every: FAST, attack: ['nap:4 swat*2 one', 'nap:4 swat*2 one*2', 'nap:4 swat*3 one*2'], trick: { box: 1 }, does: 'Coughs up hairballs, too', what: 'A cat nap', shout: '*hack hack*' },
      { every: FAST, attack: ['nap swat*2', 'nap swat*3', 'nap swat*4'], trick: { box: 1 }, does: 'Naps on 9 squares', what: 'A long nap', shout: 'Zzz…' },
      { every: FAST, attack: ['stretch swat*2', 'stretch swat*3', 'stretch swat*3 one'], trick: { box: 1 }, does: 'Stretches out over a whole line', what: 'A big stretch', shout: 'Strrrretch…' },
      { every: FAST, attack: ['nap', 'nap one', 'nap one*2'], trick: { box: 1, zoom: 1 }, does: 'Zoomies: a swat with every block!', what: 'A long nap', shout: 'ZOOMIES!' },
    ], { skin: 'fur', knock: 'Lure him into a box of 2×2 and pop his line: he is [k:knocked out]!' }),
  champ('bandit', 'Bandit', 'Turns your board into his slot machine. What comes up, comes down!',
    { hello: 'Step right up! The odds are fair!', mark: ['Place your bets!', 'Lucky seven!', 'Round they go!'], blocked: 'You cheated!', gloat: 'The house always wins!', wins: 'Jackpot! For me!', bye: 'Okay, okay, you hit the jackpot!' },
    [
      { every: FAST, reels: 1, does: 'Spins his reels. You stop them!', what: 'The reels', shout: 'Step right up!' },
      { every: FAST, reels: 1, does: 'His reels spin faster', what: 'The reels', shout: 'Round they go!' },
      { every: FAST, reels: 1, does: 'Faster and faster!', what: 'The reels', shout: 'Lucky seven!' },
      { every: [2, 2, 2], reels: 1, does: 'Spins again {trays}', what: 'The reels', shout: 'Double or nothing!' },
      { every: [1, 1, 1], reels: 1, does: 'Spins again {trays}!', what: 'The reels', shout: 'Spin to win!' },
    ], { tune: 1.1, skin: 'lead', knock: 'You stop the reels! Three of a kind, and he is [k:knocked out]!' }),

  // ---- the last one of all: the player behind the glass. What he does piles up, so his attacks take turns.
  champ('demo', '???', 'Someone else is playing on your board. After each of your trays, it’s his turn.',
    { hello: 'my turn.', again: 'oh. you again.', mark: ['don’t mind me.', 'that goes better here.', 'don’t mind my hand.', 'one at a time.', 'hold on tight.'], blocked: 'hey. that was my spot.', gloat: 'too slow.', wins: 'my turn.', bye: 'good game.' },
    [
      { every: FAST, rounds: [HIS.toss], trick: { turn: 1 }, does: 'Plays a block after each tray' },
      { every: FAST, rounds: [HIS.lift, HIS.toss], trick: { turn: 1 }, does: 'Moves your blocks, too', shout: 'i think that goes better here.' },
      { every: FAST, rounds: [HIS.print, HIS.lift, HIS.toss], trick: { turn: 1 }, does: 'Leaves handprints, too', shout: 'oops. fingerprints.' },
      { every: FAST, rounds: [HIS.toss, HIS.lift, HIS.print], trick: { turn: 1, hold: 2 }, does: 'Holds your blocks, too', shout: 'one at a time.' },
      { every: [2, 2, 1], rounds: [HIS.slam, HIS.lift, HIS.print], trick: { turn: 1, hold: 1 }, does: 'Does it all, and slams', shout: 'ok. no more playing nice.' },
    ], { tune: 1.35, skin: 'p2', again: 0.5, knock: 'Finish a line with his block in it, and it’s yours: [k:double]!' }),
].map((f) => [f.id, f]));

/**
 * His fight, the first time the two meet, the second, and so on to the eighth. He never stops doing what he did before:
 * each time he brings something new. In the seventh the board goes 3D and he wants a second round, and in the last one
 * he does it all, until he has had enough: `quits` is how much of the last bar is left then.
 */
export const MEETINGS = Array.from({ length: 8 }, (_, n) => {
  const { phases, ...his } = FIGHTS.demo;
  if (!n) return FIGHTS.demo;
  const more = ['rew', 'take', 'bin', 'p2', 'trade'].slice(0, n).map((k) => HIS[k]);
  // The newest comes first of all, and every bar after that has one of the others, so that each comes in every fight.
  const newest = more.pop();
  const [a = newest, b = newest, c = newest, d = newest] = more;
  const rounds = [
    [newest, HIS.toss],
    [HIS.lift, a, HIS.toss],
    [HIS.print, b, HIS.lift, HIS.toss],
    [HIS.toss, c, HIS.lift, HIS.print],
    [HIS.slam, d, HIS.lift, HIS.print, ...[newest, ...more].filter((x) => x !== d)],
  ];
  const deep = [[], [], [], [], [], [], [1, 2, 3, 4], [2]][n]; // in 3D
  return {
    ...his, ...(n === 6 ? { round2: true, tune: 1.03 } : {}), ...(n === 7 ? { quits: 0.12 } : {}),
    phases: phases.map((p, k) => ({ ...p, rounds: rounds[k], ...(k ? {} : { does: newest.does }), ...(deep.includes(k) ? { trick: { ...p.trick, deep: 1 } } : {}) })),
  };
});

/** What he can borrow from a champion in his own game: three of their attacks, on their board. */
const BORROW = {
  king: [0, 1, 4], rivet: [1, 2, 0], mouse: [0, 1, 2], sweetheart: [0, 2, 3], stoplight: [1, 2, 0], twins: [0, 3, 1], mochi: [0, 3, 2], bandit: [2],
};
const games = {};
/**
 * His own game: nine bars, and no crowns, no boosters and no swaps. In every second bar he plays like a champion, on the
 * board of that champion's map. `acts`: which four, one after another. `mercy`: up to this bar he doesn't let you lose.
 */
export function gameOf(acts) {
  const key = acts.join();
  if (games[key]) return games[key];
  const { phases, again, ...his } = FIGHTS.demo;
  // What he says as his marks appear, from bar to bar. In every second one he is playing somebody else.
  const mark = ['my turn.', 'i’ve been watching them.', 'that goes better here.', 'how hard can it be?', 'now with more depth.', 'they won’t mind.', 'hold on tight.', 'last one. i promise.', 'everything at once.'];
  const own = (rounds, does, { trick, ...more } = {}) => ({ every: [3, 2, 2], rounds: rounds.map((k) => HIS[k]), does, trick: { turn: 1, ...trick }, ...more });
  const act = (id) => ({ who: id, every: [3, 2, 2], rounds: BORROW[id].map((k) => FIGHTS[id].phases[k]), does: `Plays like ${FIGHTS[id].name.replace(/^The /, 'the ')}` });
  const [a, b, c, d] = acts.map(act);
  return (games[key] = {
    ...his, talk: { ...his.talk, mark }, mercy: 4, size: [2000],
    phases: [
      own(['rew', 'toss'], 'Plays a block after each tray'), a,
      own(['lift', 'p2', 'print'], 'Moves your blocks'), b,
      own(['trade', 'toss', 'rew', 'lift'], 'Updates the game', { shout: 'the game needs an update.', trick: { deep: 1 } }), c,
      own(['slam', 'p2', 'lift'], 'Slams the board', { trick: { hold: 1 } }), d,
      own(['slam', 'rew', 'p2', 'lift', 'print', 'trade'], 'Does everything he can', { shout: 'ok. no more playing nice.' }),
    ],
  });
}

/**
 * The first steps, for somebody who has never played: one block at a time, and each has one place to go. It goes by a
 * script, but on the same rules as every other fight. It is in nobody's list, so it only comes when it is asked for by name.
 *   s, c   the block and its color          at     the row and the column of its place
 *   mark   a stone that hangs over there    rows, cols, also    what matters: the rest of the board goes dark
 *   name, rule, says   what it is called, what there is to know, and what to do
 */
Object.defineProperty(FIGHTS, 'lesson', { value: {
  id: 'lesson', name: 'First steps', kind: 'A level', stages: [], tune: 0.69,
  phases: [{ every: 9, attack: 'one', does: '', what: 'A stone' }],
  board: ['...44...', '11.44.11', '11.44.11', '.o.44...', '...44...', '333..333', '222..222', '...44...'],
  steps: [
    { s: 'h2', c: 3, at: [5, 3], rows: [5], name: 'Fill a row', rule: 'A full row or column pops', says: 'Drag the block into the gap!' },
    { s: 'q2', c: 2, at: [5, 3], rows: [6], cols: [3, 4], name: 'Pop big', rule: 'Pops fill the yellow bar', says: 'This one pops <b>3 lines at once</b>. That pays much more!' },
    { s: 'q2', c: 1, at: [1, 2], mark: [1, 2], rows: [1, 2], name: 'Block the stone', rule: 'A stone is about to come down', says: 'Put your block <b>under the stone</b>, and it can’t land!' },
    { s: 'q2', c: 0, at: [1, 4], rows: [1, 2], also: [[3, 1]], name: 'Break the stone', rule: 'A stone stops its row and column', says: 'Pop the lines <b>right beside</b> the stone, and it breaks!' },
  ],
} });

/** What Bandit's reels can land on, and what comes down then. A coin and a star are the player's. Three of a kind is a jackpot. */
export const SIGNS = {
  coin: { name: 'Coin', coins: 2 },
  star: { name: 'Star', points: 150 },
  lead: { name: 'Lead', attack: 'one*2' },
  stone: { name: 'Stones', attack: 'clump' },
  heart: { name: 'Gum', attack: 'gum*2' },
  sugar: { name: 'Sugar', attack: 'dust*3' },
};

/** Which bosses can come in a stage of a run. */
export const BOSSES = {
  1: ['sticky', 'slimeball', 'speedy', 'thief', 'blockhead', 'peekaboo', 'dizzy'],
  2: ['bigshot', 'frame', 'double', 'leaky', 'giant', 'taxman', 'judge', 'pooper', 'snatcher', 'lock'],
};
export const CHAMPS = ['king', 'rivet', 'mouse', 'sweetheart', 'stoplight', 'twins', 'mochi', 'bandit'];
/** Who takes the last fight with a Gold Token, whichever champion it was going to be. */
export const LAST = 'demo';

/** Where a fight can be in a run: how long its bars are, and the coins for winning. */
export const PLACES = {
  '1-1': { stage: 1, size: [2100], coins: 5 },
  '1-2': { stage: 1, size: [3000], coins: 5 },
  '1-3': { stage: 1, size: [1700, 2300, 2800], coins: 8 },
  '2-1': { stage: 2, size: [6000], coins: 5 },
  '2-2': { stage: 2, size: [7200], coins: 5 },
  '2-3': { stage: 2, size: [3700, 4600, 5500], coins: 8 },
  '3-1': { stage: 3, size: [9600], coins: 5 },
  '3-2': { stage: 3, size: [10800], coins: 5 },
  '3-3': { stage: 3, size: [5200, 6000, 6800, 7600, 8400], coins: 0 },
  'his': { stage: 3, size: [2000], coins: 0 }, // his own game
};
/** The name of the nth fight of a run, counted from 0. */
export const levelAt = (n) => `${Math.floor(n / 3) + 1}-${(n % 3) + 1}`;
export const stageAt = (at) => PLACES[at]?.stage || Number(at.split('-')[0]);
/** Past the last stage: the bars of its three fights, and how much longer they get with every stage after that. */
const BEYOND = { 1: [14000], 2: [16000], 3: [8500, 10500, 12500, 14000, 16000], grow: 1.8, coins: { 1: 5, 2: 5, 3: 8 } };
export function placeAt(at) {
  if (PLACES[at]) return PLACES[at];
  const [stage, k] = at.split('-').map(Number);
  return { stage, size: BEYOND[k].map((n) => n * BEYOND.grow ** (stage - 4)), coins: BEYOND.coins[k] };
}

/** The pictures a level or a boss can start with, drawn in blocks: a number is a color. None has a full line. */
export const PICTURES = {
  flower: ['...22...', '..2202..', '.222222.', '.202222.', '...11...', '...11...', '...11...', '........'],
  smile: ['........', '.33..33.', '.33..33.', '........', '1......1', '11....11', '.111111.', '..1111..'],
  mug: ['........', '..11....', '.1.1....', '0111...1', '..11..11', '..111111', '...1111.', '........'],
  tree: ['..333...', '.33333..', '3333333.', '...11...', '..11....', '.1111...', '..11....', '..1.....'],
  heart: ['........', '.00..00.', '0000000.', '0000000.', '.00000..', '..000...', '...0....', '........'],
  house: ['........', '...00...', '..0000..', '.000000.', '.111111.', '.11..11.', '.11..11.', '........'],
  fish: ['........', '3...333.', '33.33333', '333333.3', '33.33333', '3...333.', '........', '........'],
  mushroom: ['........', '..0000..', '.001000.', '0000010.', '...11...', '...11...', '..1111..', '........'],
  rocket: ['........', '...3....', '..333...', '..313...', '..333...', '.03330..', '.0.1.0..', '...1....'],
  umbrella: ['........', '...4....', '.44444..', '4444444.', '4..4..4.', '...4....', '.4.4....', '..44....'],
  crown: ['1..1..1.', '11.1.11.', '1111111.', '1011101.', '1111111.', '........', '........', '........'],
  boat: ['...1....', '...11...', '...111..', '...1....', '3333333.', '.33333..', '..333...', '........'],
  star: ['...1....', '..111...', '1111111.', '.11111..', '..111...', '.11.11..', '.1...1..', '........'],
  key: ['.111....', '11.11...', '1...1111', '11.11..1', '.111..1.', '........', '........', '........'],
  cherry: ['....22..', '...2.2..', '..2...2.', '.00...00', '0000.000', '0000.000', '.00...00', '........'],
  bird: ['...33...', '..3333..', '.33.3311', '.33333..', '33333...', '.333....', '..33....', '........'],
  face: ['..4444..', '.4....4.', '4.4..4.4', '4......4', '4.4..4.4', '4..44..4', '.4....4.', '..4444..'],
  corners: ['44....44', '4......4', '........', '...22...', '...22...', '........', '4......4', '44....44'],
  ring: ['........', '..2222..', '.2....2.', '.2.11.2.', '.2.11.2.', '.2....2.', '..2222..', '........'],
  steps: ['........', '........', '......33', '......33', '...111..', '...111..', '.0000...', '00000...'],
  cross: ['...44...', '...44...', '........', '44....44', '44....44', '........', '...44...', '...44...'],
};
