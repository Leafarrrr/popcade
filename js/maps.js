// Every board you can play on, drawn as text so it is easy to read and change.
//
//   .  no board here        #  a space        *  a star space
//   r y g b p   a space that shows a colored square in the picture of the map
// `frame` is the color of the cabinet around it, `back` the two colors behind that picture.
//
// A board is up to 8 spaces wide and 10 tall. A row or column pops when all of its spaces are
// full, however many it has. No line may be shorter than 4 spaces, and every shape has to fit
// somewhere: the tests check both.
//
// What else a map can change:
//   bag, colors, hand         the blocks you start with, and how many are in a tray
//   trays, swaps, shelf       more or fewer than usual
//   markup                    added to every price
//   coins, tile, boosters     what you start with (5 coins and 1 booster unless it says so)
import { BLUE, RED } from './content.js';

const STANDARD_BAG = [
  'dot', 'h2', 'v2', 'h3', 'v3', 'h4', 'v4', 'h5', 'v5', 'q2', 'q2', 'q3', 'r23', 'r32',
  'c1', 'c2', 'c3', 'c4', 'l1', 'l2', 'j1', 'j2', 't1', 't3', 's1', 'z2', 'b1', 'b3',
];
const SMALL_BAG = [
  'dot', 'dot', 'h2', 'h2', 'v2', 'v2', 'h3', 'h3', 'v3', 'v3', 'h4', 'v4', 'c1', 'c2', 'c3', 'c4', 'c1', 'c3',
  'q2', 'q2', 'q2', 'd1', 'd2', 't1', 't2', 'l1', 'j2', 's1',
];

export const MAPS = [
  {
    id: 'classic', name: 'Classic', frame: 'blue', back: ['#ffe25a', '#ffb01c'],
    bag: STANDARD_BAG,
    art: [
      '########',
      '########',
      '########',
      '###g####',
      '#yyg####',
      '#yygg#b#',
      'rr#pp#bb',
      'rrppp##b',
    ],
    text: 'The board you know, and a bit of every block.',
    unlock: null,
  },
  {
    id: 'tower', name: 'Skyscraper', frame: 'teal', back: ['#d9b4ff', '#9a5cf5'],
    bag: STANDARD_BAG, trays: -1,
    art: [
      '######',
      '######',
      '######',
      '####b#',
      '####bb',
      'yy###b',
      'yy#gg#',
      '#rgg##',
      '#rr#pp',
      '#r#ppp',
    ],
    text: 'Narrow and tall. You get 1 tray less every level.',
    unlock: null,
  },
  {
    id: 'donut', name: 'Donut', frame: 'pink', back: ['#a8f0ff', '#45b4fb'],
    bag: STANDARD_BAG, boosters: 2,
    art: [
      '########',
      '##b#####',
      '#bbb##r#',
      '###..#rr',
      'y##..##r',
      'yy###gg#',
      'ypp##gg#',
      '##pp####',
    ],
    text: 'Lines jump over the hole in the middle. Start with 2 boosters.',
    unlock: null,
  },
  {
    id: 'heart', name: 'Heart', frame: 'red', back: ['#ffdcec', '#ff9cc8'],
    bag: STANDARD_BAG, shelf: -1,
    art: [
      '.##..##.',
      '########',
      '########',
      '#r####p#',
      '#rr##pp#',
      '.ryy#p#.',
      '..yy##..',
    ],
    text: 'A small board with short lines, but room for only 4 crowns.',
    unlock: null,
  },
  {
    id: 'bullseye', name: 'Bullseye', frame: 'night', back: ['#ffc27a', '#f8791c'],
    bag: STANDARD_BAG,
    art: [
      '########',
      '########',
      '########',
      '###**###',
      '#g#**###',
      '#gg##yy#',
      '##g##yy#',
      'bbb##rrr',
    ],
    text: 'A square that pops on a star gives [x:\u00d71.2 Boost].',
    unlock: { key: 'stage', at: 3, text: 'Reach stage 3' },
  },
  {
    id: 'crossroads', name: 'Crossroads', frame: 'orange', back: ['#8ff0e2', '#1cb3bd'],
    bag: SMALL_BAG, hand: 4, trays: -2,
    art: [
      '..####..',
      '..####..',
      '########',
      '#####g##',
      'b###gg#y',
      'bb##g#yy',
      '..rr##..',
      '..rrpp..',
    ],
    text: 'Small blocks, 4 to a tray. You get 2 trays less every level.',
    unlock: { key: 'lines', at: 4, text: 'Clear 4 lines at once' },
  },
  {
    id: 'zigzag', name: 'Zigzag', frame: 'violet', back: ['#b6f79a', '#3cc455'],
    bag: STANDARD_BAG, colors: [BLUE, RED], trays: -2,
    art: [
      '######..',
      '######..',
      '##r###..',
      '#rrr##..',
      '..b##r##',
      '..bb#rr#',
      '..#b##r#',
      '..##bbb#',
    ],
    text: 'All your blocks are blue or red. You get 2 trays less every level.',
    unlock: { key: 'stage', at: 4, text: 'Reach stage 4' },
  },
  {
    id: 'jumbo', name: 'Jumbo', frame: 'green', back: ['#ffd0a0', '#ff8f3d'],
    bag: STANDARD_BAG, shelf: 1,
    art: [
      '########',
      '########',
      '########',
      '########',
      '######b#',
      '#####bb#',
      'gg##yb#p',
      'ggg#yypp',
      '#rr##y#p',
      'rr######',
    ],
    text: 'The biggest board, and room for 6 crowns.',
    unlock: { key: 'stage', at: 5, text: 'Reach stage 5' },
  },
  {
    id: 'smiley', name: 'Smiley', frame: 'sun', back: ['#8fdcff', '#3a8ff8'],
    bag: STANDARD_BAG, swaps: 2,
    art: [
      '.######.',
      '########',
      '##.##.##',
      '##.##.##',
      '########',
      '#r####r#',
      '##rrrr##',
      '.######.',
    ],
    text: 'Mind the eyes! You get 2 extra swaps every level.',
    unlock: { key: 'stage', at: 6, text: 'Reach stage 6' },
  },
  {
    id: 'jackpot', name: 'Jackpot', frame: 'gold', back: ['#8d7dff', '#4226cf'],
    bag: STANDARD_BAG, coins: 14, tile: 'piggy', markup: 2,
    art: [
      '..####..',
      '.######.',
      '########',
      '###y####',
      '##yy#g##',
      'r#y##gg#',
      '.rr#pg#.',
      '..#pp#..',
    ],
    text: 'Start with 14 coins and a Piggy Bank. Everything costs 2 more.',
    unlock: { key: 'wins', at: 1, text: 'Beat the Block King' },
  },
];

// ---------------------------------------------------------------- where things are on a board

export const SIZE = 8;
export const at = (r, c) => r * SIZE + c;
export const rowOf = (i) => Math.floor(i / SIZE);
export const colOf = (i) => i % SIZE;

// Ways to turn a board around. Dizzy uses the first that puts every space on a space.
const TURNS = {
  quarter: (r, c, h) => [c, h - 1 - r],
  half: (r, c, h, w) => [h - 1 - r, w - 1 - c],
  flip: (r, c, h, w) => [r, w - 1 - c],
};

/** Adds to a map everything the rules and the screen want to know about its board. */
function survey(map) {
  const { art } = map;
  const [h, w] = [art.length, art[0].length];
  const has = (r, c) => (art[r]?.[c] ?? '.') !== '.';
  const on = Array.from({ length: SIZE * h }, (_, i) => has(rowOf(i), colOf(i)));
  const cells = on.map((_, i) => i).filter((i) => on[i]);
  const marked = (ch) => cells.filter((i) => art[rowOf(i)][colOf(i)] === ch);
  const beside = (i) => [[-1, 0], [1, 0], [0, -1], [0, 1]].map(([y, x]) => has(rowOf(i) + y, colOf(i) + x) ? at(rowOf(i) + y, colOf(i) + x) : -1);

  const loops = outline(has, h, w);
  const holes = loops.slice(1).map((loop) => {
    const [ys, xs] = [0, 1].map((n) => loop.map((p) => p[n]));
    const [r, c] = [Math.min(...ys), Math.min(...xs)];
    return { r, c, h: Math.max(...ys) - r, w: Math.max(...xs) - c };
  });
  const spun = (turn) => (i) => TURNS[turn](rowOf(i), colOf(i), h, w);
  const turn = Object.keys(TURNS).find((id) => cells.every((i) => has(...spun(id)(i))));

  return Object.assign(map, {
    h, w, on, cells,
    rows: Array.from({ length: h }, (_, r) => cells.filter((i) => rowOf(i) === r)),
    cols: Array.from({ length: w }, (_, c) => cells.filter((i) => colOf(i) === c)),
    beside: on.map((_, i) => beside(i).filter((n) => n >= 0)),
    edge: new Set(cells.filter((i) => beside(i).includes(-1))),
    corner: new Set(cells.filter((i) => { const [up, down, left, right] = beside(i); return Math.min(up, down) < 0 && Math.min(left, right) < 0; })),
    stars: new Set(marked('*')),
    picture: new Map([...'rygbp'].flatMap((ch, color) => marked(ch).map((i) => [i, color]))),
    turn,                                                                          // 'quarter', 'half' or 'flip'
    spin: on.map((yes, i) => (yes ? at(...spun(turn)(i)) : i)),                    // where each space goes
    loops, holes,
  });
}

/**
 * The outline of a board: closed loops of corners as [row, column]. They run clockwise around
 * the board and the other way around a hole, so the board is always on the right.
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
    // Keep only the corners: where the way changes.
    loops.push(steps.filter((s, k) => s.way !== steps[(k || steps.length) - 1].way).map(({ r, c }) => [r, c]));
  }
  return loops;
}

export const MAP = Object.fromEntries(MAPS.map((map) => [map.id, survey(map)]));
