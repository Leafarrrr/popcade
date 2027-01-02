// The boards a run can be played on, and the tokens that make it harder. Shapes, words and numbers, and nothing that is
// drawn.
//
// A board is written as text, so it is easy to read and change:
//   .  no board here        #  a square        0 to 4  a square with this color in the map's own picture
// It is up to 8 squares wide and 10 tall. A row or a column pops when all of its squares are full, however many it has,
// and lines jump over a hole. No line is shorter than 4 squares, and every block fits somewhere: the tests check both.
//
// What else a map can change. All the rest is the same everywhere: a bar to fill, and a heart for every time nothing fits.
//   bag, colors, hand   'small' blocks, only blocks of these colors, and how many come in a tray
//   tall                a full column counts as this many lines
//   hearts, shelf       more or fewer than the usual 3 hearts and 5 crowns
//   boosters, coins     what a run starts with
//   prize               a pop of so many lines pays so many coins
//   markup              added to every price
//   bars                how long the bars are, next to those on Classic: short lines pop sooner
//
// `back` are the colors of its card, and `sky` those behind its levels, from top to bottom.
// `pics` are the pictures its fights can start with, drawn for its shape. Those of bosses.js join them where they fit.
import { BLUE, PICTURES, RED } from './bosses.js';

export const MAPS = [
  {
    id: 'classic', name: 'Classic', champ: 'king', frame: 'blue', back: ['#ffe25a', '#ffb01c'],
    art: [
      '########',
      '########',
      '########',
      '###2####',
      '#112####',
      '#1122#3#',
      '00#44#33',
      '004444##',
    ],
    text: 'The board you know, and a bit of every block.',
  },
  {
    id: 'tower', name: 'Skyscraper', champ: 'rivet', frame: 'teal', back: ['#d9b4ff', '#9a5cf5'], sky: ['#a682ff', '#7b55ee', '#3a22ab'],
    tall: 2, bars: 1.4,
    art: [
      '######',
      '######',
      '######',
      '####3#',
      '####33',
      '11###3',
      '11#22#',
      '#022##',
      '#00#44',
      '#0#444',
    ],
    text: 'Narrow and tall. A full column counts as [k:2 lines].',
    pics: {
      lighthouse: ['......', '..11..', '.1111.', '..33..', '..00..', '..33..', '..00..', '.3333.', '2.22.2', '......'],
      giraffe: ['......', '.1....', '111...', '..1...', '..1...', '..1...', '..1111', '..1111', '..1..1', '..1..1'],
      cactus: ['......', '..22..', '..22.2', '2.22.2', '2.2222', '2222..', '..22..', '..22..', '..22..', '.0000.'],
      icecream: ['......', '..00..', '.0000.', '.4444.', '.2222.', '.1111.', '..11..', '..11..', '......', '......'],
      robot: ['..33..', '.3333.', '.3113.', '.3333.', '..44..', '.4444.', '4.44.4', '..44..', '.4..4.', '.4..4.'],
      ladder: ['......', '.1..1.', '.1111.', '.1..1.', '.1111.', '.1..1.', '.1111.', '.1..1.', '......', '......'],
      kite: ['......', '..00..', '.0011.', '.1100.', '..11..', '...3..', '..3...', '...3..', '..3...', '......'],
      spaceship: ['......', '..00..', '..00..', '.3333.', '.3113.', '.3333.', '.3333.', '0.00.0', '..11..', '......'],
    },
  },
  {
    id: 'donut', name: 'Donut', champ: 'mouse', frame: 'pink', back: ['#a8f0ff', '#45b4fb'], sky: ['#5ac6fa', '#37a8f4', '#1c5cd2'],
    boosters: 2, bars: 0.9,
    art: [
      '########',
      '##3#####',
      '#333##0#',
      '###..#00',
      '1##..##0',
      '11###22#',
      '144##22#',
      '##44####',
    ],
    text: 'Lines jump over the hole in the middle. Start with [k:2 boosters].',
    pics: {
      icing: ['........', '..0300..', '.000010.', '.02..00.', '.00..30.', '.010000.', '..0020..', '........'],
      sun: ['1..11..1', '........', '..1111..', '1.1..1.1', '1.1..1.1', '..1111..', '........', '1..11..1'],
      clover: ['.22..22.', '222..222', '22....22', '........', '........', '22....22', '222..222', '.22..22.'],
      crab: ['........', '00....00', '0.0000.0', '.00..00.', '.00..00.', '0.0000.0', '0......0', '........'],
      candy: ['........', '4......4', '44.11.44', '.41..14.', '.41..14.', '44.11.44', '4......4', '........'],
      cheese: ['........', '......11', '....1111', '.11..111', '111..1.1', '11111.11', '........', '........'],
    },
  },
  {
    id: 'heart', name: 'Heart', champ: 'sweetheart', frame: 'red', back: ['#ffdcec', '#ff9cc8'], sky: ['#ff92c2', '#ea5fa6', '#8c2077'],
    hearts: 2, shelf: -1, bars: 0.9,
    art: [
      '.##..##.',
      '########',
      '########',
      '#0####4#',
      '#00##44#',
      '.011#4#.',
      '..11##..',
    ],
    text: 'A small board with short lines. You get [k:5 hearts], but room for only [k:4 crowns].',
    pics: {
      heartline: ['........', '.00..00.', '.0.00.0.', '.0....0.', '..0..0..', '...00...', '........'],
      arrow: ['........', '3.....1.', '33....11', '.4444441', '33....11', '......1.', '........'],
      rose: ['........', '..000...', '..040...', '..000.2.', '...2.2..', '..222...', '..2.....'],
      cake: ['........', '...1....', '..0000..', '.444444.', '.333333.', '........', '........'],
      bow: ['........', '.0....0.', '000..000', '.001100.', '000..000', '.0....0.', '........'],
      balloon: ['........', '...33...', '..3333..', '..3333..', '...33...', '....1...', '...1....'],
      butterfly: ['........', '4......4', '44.11.44', '.441144.', '.4.11.4.', '........', '........'],
    },
  },
  {
    id: 'crossroads', name: 'Crossroads', champ: 'stoplight', frame: 'orange', back: ['#8ff0e2', '#1cb3bd'], sky: ['#46c9c0', '#1fa9b6', '#0c5a8a'],
    bag: 'small', hand: 4, bars: 1.2,
    art: [
      '..####..',
      '..####..',
      '########',
      '#####2##',
      '3###22#1',
      '33##2#11',
      '..00#4..',
      '..00#4..',
    ],
    text: 'Small blocks, [k:4 to a tray], but none of them has a [k:hammer].',
    pics: {
      car: ['........', '........', '..333...', '.331133.', '3333333.', '.4...4..', '........', '........'],
      light: ['........', '...00...', '...00...', '...11...', '...11...', '...22...', '...22...', '........'],
      hut: ['........', '...00...', '..0000..', '.000000.', '..1111..', '..1..1..', '..1..1..', '........'],
      plane: ['........', '...33...', '...33...', '.333333.', '33.33.33', '...33...', '...11...', '........'],
      comet: ['........', '...11...', '...11...', '.111111.', '..1111..', '.11..11.', '........', '........'],
    },
    unlock: { key: 'most', at: 4, text: 'Pop 4 lines at once' },
  },
  {
    id: 'zigzag', name: 'Zigzag', champ: 'twins', frame: 'violet', back: ['#b6f79a', '#3cc455'], sky: ['#69cb58', '#35b45c', '#0f6a5a'],
    colors: [BLUE, RED], bars: 1.35,
    art: [
      '######..',
      '######..',
      '##0###..',
      '#000##..',
      '..3##0##',
      '..33#00#',
      '..#3##0#',
      '..##333#',
    ],
    text: 'All your blocks are [k:blue or red].',
    pics: {
      bolt: ['...333..', '..333...', '.333....', '.33333..', '...333..', '...33...', '..33....', '..3.....'],
      rings: ['.000....', '.0.0....', '.000....', '........', '........', '....333.', '....3.3.', '....333.'],
      snake: ['.000....', '.0.0....', '...0....', '...00...', '....3...', '....3.3.', '....333.', '........'],
      hearts: ['.0.0....', '00000...', '.000....', '..0.....', '....3.3.', '...33333', '....333.', '.....3..'],
      stairs: ['........', '00......', '0000....', '..0033..', '....3333', '......33', '........', '........'],
      fishes: ['........', '0.00....', '00000...', '0.00....', '........', '....33.3', '...33333', '....33.3'],
      peaks: ['........', '..0.....', '.000....', '00000...', '.....3..', '....333.', '...33333', '........'],
    },
    unlock: { key: 'stage', at: 2, text: 'Reach stage 2' },
  },
  {
    id: 'jumbo', name: 'Jumbo', champ: 'mochi', frame: 'green', back: ['#ffd0a0', '#ff8f3d'], sky: ['#ffa458', '#f3823a', '#a93d2a'],
    hearts: -1, shelf: 1, bars: 0.9,
    art: [
      '########',
      '########',
      '########',
      '########',
      '######3#',
      '#####33#',
      '22##13#4',
      '222#1144',
      '#00##1#4',
      '00######',
    ],
    text: 'The biggest board, with room for [k:6 crowns]. But you get only [k:2 hearts].',
    unlock: { key: 'stage', at: 3, text: 'Reach stage 3' },
  },
  {
    id: 'jackpot', name: 'Jackpot', champ: 'bandit', frame: 'gold', back: ['#8d7dff', '#4226cf'], sky: ['#7c69fb', '#553ae0', '#250f8c'],
    prize: { lines: 3, coins: 7 }, markup: 2, bars: 0.8,
    art: [
      '..####..',
      '.######.',
      '########',
      '###1####',
      '##11#2##',
      '0#1##22#',
      '.00#42#.',
      '..#44#..',
    ],
    text: 'Pop [k:3 lines at once] and win [g:7 coins]. Everything costs [g:2 more].',
    pics: {
      seven: ['........', '.00000..', '.00000..', '....00..', '...00...', '..00....', '..00....', '........'],
      gem: ['........', '........', '..3333..', '.333333.', '..3333..', '...33...', '........', '........'],
      bell: ['........', '...11...', '..1111..', '..1111..', '..1111..', '.111111.', '...44...', '........'],
    },
    unlock: { key: 'wins', at: 1, text: 'Win a run' },
  },
];

// ---------------------------------------------------------------- tokens

// A token sets how hard a run is. Each has a rule of its own, on top of those of all the tokens before it.
export const TOKENS = [
  { n: 1, id: 'white', name: 'White Token', text: 'The normal game, with 3 swaps a fight.' },
  { n: 2, id: 'green', name: 'Green Token', rules: ['\u22121 swap'], text: '1 swap less in every fight.', adds: { swaps: -1 } },
  { n: 3, id: 'purple', name: 'Purple Token', rules: ['Prices +1', '2 stones'], text: 'The shop costs 1 more, and every fight starts with 2 stones.', adds: { markup: 1, stones: 2 } },
  { n: 4, id: 'black', name: 'Black Token', rules: ['Harder stones'], text: 'Stones take 2 hits to break.', adds: { tough: 1 } },
  { n: 5, id: 'gold', name: 'Gold Token', rules: ['Tougher attacks'], text: 'Attacks come sooner, with more stones.', adds: { pace: 1, last: 1 } },
];
/** The hardest token that is open on a map where the hardest win was with `won`: White from the start, and then one after another. */
export const openTo = (won = 0) => Math.min(TOKENS.length, won + 1);
/** The rules of token `n`, its own and those before it, in a few words each. */
export const tokenRules = (n) => TOKENS.slice(0, n).flatMap((t) => t.rules || []);

/**
 * What a run is played by. `pace`: which of the three values an attack uses, from few and slow to many and fast. `tough`:
 * the hits a stone takes. `stones`: how many lie there when a fight starts. `last`: somebody else takes the last fight.
 */
const BASE = { pace: 1, swaps: 3, tough: 1, stones: 0, markup: 0, last: 0 };
const RULES = TOKENS.map((_, n) => TOKENS.slice(0, n + 1).reduce((all, { adds = {} }) => { for (const [key, more] of Object.entries(adds)) all[key] += more; return all; }, { ...BASE }));
/** Runs from before there were tokens had one of these three. They go on the way they began. */
export const LEVELS = {
  easy: { ...BASE, name: 'Easy', pace: 0 },
  normal: { ...BASE, name: 'Normal', swaps: 2 },
  hard: { ...BASE, name: 'Hard', pace: 2, swaps: 2, tough: 2, last: 1 },
};
/** His own game has no swaps, and no tokens either. */
const HIS = { ...BASE, name: 'Prototype', swaps: 0 };
export const rulesOf = (run) => (mapOf(run).proto ? HIS : run.token ? RULES[run.token - 1] : LEVELS[run.level] || LEVELS.normal);
/** What a run is called: its token, or the level it has instead. */
export const tokenOf = (run) => TOKENS[(run.token || 1) - 1];

// ---------------------------------------------------------------- where things are on a board

export const SIZE = 8; // squares are numbered along the rows, 8 to a row, also where a row has fewer
export const at = (r, c) => r * SIZE + c;
export const rowOf = (i) => Math.floor(i / SIZE);
export const colOf = (i) => i % SIZE;
/** A line in straight pieces, as [from, to] in squares along it. It has more than one where it jumps over a hole. */
export function spansOf(way, line) {
  const out = [];
  for (const i of line) {
    const k = way === 'row' ? colOf(i) : rowOf(i);
    const last = out[out.length - 1];
    if (last?.[1] === k) last[1]++; else out.push([k, k + 1]);
  }
  return out;
}
/** Where a line begins and where it ends, whatever is in between. */
export const endsOf = (way, line) => { const all = spansOf(way, line); return [all[0][0], all[all.length - 1][1]]; };

/** Ways to turn a board. Not all of them put every square of a map on a square again. */
const TURNS = {
  quarter: (r, c, h) => [c, h - 1 - r],
  back: (r, c, h, w) => [w - 1 - c, r], // a quarter the other way
  half: (r, c, h, w) => [h - 1 - r, w - 1 - c],
  flip: (r, c, h, w) => [r, w - 1 - c],
};

/**
 * The way around a board: closed loops of corners as [row, column]. They run clockwise around the board and the other way
 * around a hole, so the board is always on the right.
 */
function outline(has, h, w) {
  const next = new Map();
  const edge = (...ends) => next.set(ends.slice(0, 2).join(), ends.slice(2));
  for (let r = 0; r < h; r++) {
    for (let c = 0; c < w; c++) {
      if (!has(r, c)) continue;
      if (!has(r - 1, c)) edge(r, c, r, c + 1);
      if (!has(r, c + 1)) edge(r, c + 1, r + 1, c + 1);
      if (!has(r + 1, c)) edge(r + 1, c + 1, r + 1, c);
      if (!has(r, c - 1)) edge(r + 1, c, r, c);
    }
  }
  const loops = [];
  while (next.size) {
    const [start] = next.keys();
    const steps = [];
    for (let from = start; next.has(from);) {
      const to = next.get(from);
      next.delete(from);
      const [r, c] = from.split(',').map(Number);
      steps.push({ r, c, way: `${Math.sign(to[0] - r)},${Math.sign(to[1] - c)}` });
      from = to.join();
    }
    // Only the corners: where the way changes.
    loops.push(steps.filter((s, k) => s.way !== steps[(k || steps.length) - 1].way).map(({ r, c }) => [r, c]));
  }
  return loops;
}

/** Where a big hand can be put on the glass: 4 by 4, with board under most of it. */
function glass(h, w, has) {
  const out = [];
  for (let r = 0; r + 4 <= h; r++) for (let c = 0; c + 4 <= w; c++) { const cells = Array.from({ length: 16 }, (_, k) => [r + (k >> 2), c + (k & 3)]).filter((p) => has(...p)).map((p) => at(...p)); if (cells.length >= 12) out.push({ r, c, cells }); }
  return out;
}

/** Adds to a map all that the rules and the screen want to know about its board. */
function survey(map) {
  const { art } = map;
  const [h, w] = [art.length, art[0].length];
  const has = (r, c) => (art[r]?.[c] ?? '.') !== '.';
  const on = Array.from({ length: SIZE * h }, (_, i) => has(rowOf(i), colOf(i)));
  const cells = on.flatMap((yes, i) => (yes ? [i] : []));
  const ways = {};
  for (const [id, go] of Object.entries(TURNS)) {
    const to = (i) => go(rowOf(i), colOf(i), h, w);
    if (cells.every((i) => has(...to(i)))) ways[id] = on.map((yes, i) => (yes ? at(...to(i)) : i));
  }
  const bits = art.map((line) => [...line].reduce((n, ch, c) => (ch === '.' ? n : n | (1 << c)), 0));
  const patches = new Map();
  return Object.assign(map, {
    h, w, on, cells,
    rows: Array.from({ length: h }, (_, r) => cells.filter((i) => rowOf(i) === r)),
    cols: Array.from({ length: w }, (_, c) => cells.filter((i) => colOf(i) === c)),
    beside: on.map((yes, i) => (yes ? [[-1, 0], [1, 0], [0, -1], [0, 1]].map(([y, x]) => [rowOf(i) + y, colOf(i) + x]).filter((p) => has(...p)).map((p) => at(...p)) : [])),
    bits,                                                 // each row as bits: where there is board
    off: bits.map((row) => 255 & ~row),                   // and where there isn't
    wide: bits.reduce((all, row) => all | row, 0),        // the columns, as bits
    glass: glass(h, w, has),
    ways,                                                 // for each way to turn it: where each square goes
    spins: ['quarter', 'half', 'flip'].find((id) => ways[id]), // how it turns around
    flips: ['flip', 'half', 'quarter'].find((id) => ways[id]), // and how it is turned over
    picture: new Map(cells.filter((i) => art[rowOf(i)][colOf(i)] !== '#').map((i) => [i, Number(art[rowOf(i)][colOf(i)])])),
    loops: outline(has, h, w),
    /** All places on this board that are `high` and `wide` and whole, each as a list of squares. */
    patch(high, wide) {
      const key = `${high}x${wide}`;
      if (!patches.has(key)) {
        const all = [];
        for (let r = 0; r + high <= h; r++) for (let c = 0; c + wide <= w; c++) { const g = []; for (let y = 0; y < high; y++) for (let x = 0; x < wide; x++) g.push(at(r + y, c + x)); if (g.every((i) => on[i])) all.push(g); }
        patches.set(key, all);
      }
      return patches.get(key);
    },
  });
}

export const MAP = Object.fromEntries(MAPS.map((map) => [map.id, survey(map)]));
/** His own game: Classic to look at, and one long fight against him. It is in no list, and has no tokens. */
const his = { champ: 'demo', name: 'Prototype', proto: true, frame: 'blue', back: MAPS[0].back, text: 'His own game. It looks like Classic, and it isn’t.' };
MAP.prototype = survey({ ...his, id: 'prototype', art: MAPS[0].art });
/** While he plays like a champion there, it is on the board of that one's map: its shape, and what its columns count. By champion. */
export const LENT = Object.fromEntries(MAPS.map(({ id, champ, art, tall, bars, frame }) => [champ, survey({ ...his, id: `prototype-${id}`, art, tall, bars, frame, like: id })]));
for (const map of Object.values(LENT)) MAP[map.id] = map;
/** The sides of a board that The Frame can close: the outermost row or column there. */
const EDGE = { t: ['rows', 0], r: ['cols', -1], b: ['rows', -1], l: ['cols', 0] };
const FRAMED = {};
/**
 * A map whose frame has closed in, as `classic|tl`: without the squares of these sides, and all the rest of it just the
 * same. They are made when somebody asks for them, and are in no list. Null if this isn't one.
 */
export function framed(id) {
  if (FRAMED[id]) return FRAMED[id];
  const [base, sides] = `${id}`.split('|');
  if (!sides || !MAP[base]) return null;
  const { all, ...map } = MAP[base]; // `all`: its pictures
  const shut = [...sides].flatMap((side) => { const [way, n] = EDGE[side]; return map[way].filter((line) => line.length).at(n); });
  FRAMED[id] = survey({ ...map, id, base, art: map.art.map((line, r) => [...line].map((ch, c) => (shut.includes(at(r, c)) ? '.' : ch)).join('')) });
  return FRAMED[id];
}
/** The map a run is played on, or the board its fight has changed to. A run from before there were maps is on Classic. */
export const mapOf = (run) => MAP[run?.fight?.on || run?.map] || framed(run?.fight?.on) || MAP.classic;
/** The whole board, also when its frame has closed in. */
export const wholeOf = (map) => MAP[map.base] || map;
/** A block of this many squares has a hammer: it crushes the stones it lands on. */
export const BIG = 5;

// ---------------------------------------------------------------- the pictures a fight starts with

/** Is this the plain board of 8 by 8? Some bosses bring a board of their own, drawn for that one. */
export const isPlain = (map) => map.cells.length === SIZE * SIZE;

/** A picture of the plain board on this one, moved to where it fits best. Null if it loses a square, or if it fills a line. */
export function fitOn(map, art) {
  const dots = art.flatMap((line, r) => [...line].flatMap((ch, c) => (ch === '.' ? [] : [[r, c, ch]])));
  let best = null;
  for (let y = -3; y <= 5; y++) {
    for (let x = -3; x <= 3; x++) {
      const spots = new Map(dots.flatMap(([r, c, ch]) => (r + y >= 0 && c + x >= 0 && c + x < map.w && map.on[at(r + y, c + x)] ? [[at(r + y, c + x), ch]] : [])));
      const v = spots.size - 0.4 * (Math.abs(y - (map.h - SIZE) / 2) + Math.abs(x - (map.w - SIZE) / 2)); // near the middle
      if (!best || v > best.v) best = { v, spots };
    }
  }
  const { spots } = best;
  if (spots.size < dots.length || [...map.rows, ...map.cols].some((line) => line.every((i) => spots.has(i)))) return null;
  return map.art.map((line, r) => [...line].map((_, c) => spots.get(at(r, c)) || '.').join(''));
}
/** All pictures for a map: `own` is the one on its card, then those drawn for it, and those of the plain board that fit. */
export function picsOf(map) {
  map.all ||= {
    own: map.art.map((line) => line.replace(/#/g, '.')), ...map.pics,
    ...Object.fromEntries(Object.entries(PICTURES).flatMap(([id, art]) => { const fit = map.id === 'classic' ? art : fitOn(map, art); return fit ? [[id, fit]] : []; })),
  };
  return map.all;
}
