// Every shape that can go in the bag, drawn as text so it is easy to read and change.

const ART = [
  // id, family, name, rows
  ['dot', 'dot', 'Dot', ['#']],

  ['h2', 'bar', 'Short bar', ['##']],
  ['v2', 'bar', 'Short bar', ['#', '#']],
  ['h3', 'bar', 'Bar', ['###']],
  ['v3', 'bar', 'Bar', ['#', '#', '#']],
  ['h4', 'bar', 'Long bar', ['####']],
  ['v4', 'bar', 'Long bar', ['#', '#', '#', '#']],
  ['h5', 'bar', 'Beam', ['#####']],
  ['v5', 'bar', 'Beam', ['#', '#', '#', '#', '#']],

  ['q2', 'box', 'Square', ['##', '##']],
  ['q3', 'box', 'Slab', ['###', '###', '###']],
  ['r23', 'box', 'Crate', ['###', '###']],
  ['r32', 'box', 'Crate', ['##', '##', '##']],

  ['c1', 'corner', 'Corner', ['##', '#.']],
  ['c2', 'corner', 'Corner', ['##', '.#']],
  ['c3', 'corner', 'Corner', ['.#', '##']],
  ['c4', 'corner', 'Corner', ['#.', '##']],

  ['b1', 'corner', 'Big corner', ['###', '#..', '#..']],
  ['b2', 'corner', 'Big corner', ['###', '..#', '..#']],
  ['b3', 'corner', 'Big corner', ['..#', '..#', '###']],
  ['b4', 'corner', 'Big corner', ['#..', '#..', '###']],

  ['l1', 'hook', 'Hook', ['#.', '#.', '##']],
  ['l2', 'hook', 'Hook', ['###', '#..']],
  ['l3', 'hook', 'Hook', ['##', '.#', '.#']],
  ['l4', 'hook', 'Hook', ['..#', '###']],
  ['j1', 'hook', 'Hook', ['.#', '.#', '##']],
  ['j2', 'hook', 'Hook', ['#..', '###']],
  ['j3', 'hook', 'Hook', ['##', '#.', '#.']],
  ['j4', 'hook', 'Hook', ['###', '..#']],

  ['t1', 'tee', 'Tee', ['###', '.#.']],
  ['t2', 'tee', 'Tee', ['.#', '##', '.#']],
  ['t3', 'tee', 'Tee', ['.#.', '###']],
  ['t4', 'tee', 'Tee', ['#.', '##', '#.']],

  ['s1', 'zig', 'Zigzag', ['.##', '##.']],
  ['s2', 'zig', 'Zigzag', ['#.', '##', '.#']],
  ['z1', 'zig', 'Zigzag', ['##.', '.##']],
  ['z2', 'zig', 'Zigzag', ['.#', '##', '#.']],

  ['d1', 'slant', 'Slant', ['#.', '.#']],
  ['d2', 'slant', 'Slant', ['.#', '#.']],

  ['x1', 'plus', 'Plus', ['.#.', '###', '.#.']],

  ['u1', 'arch', 'Arch', ['#.#', '###']],
  ['u2', 'arch', 'Arch', ['##', '#.', '##']],
  ['u3', 'arch', 'Arch', ['###', '#.#']],
  ['u4', 'arch', 'Arch', ['##', '.#', '##']],
];

/** Quarter turn clockwise. */
function turn(rows) {
  const h = rows.length;
  const w = rows[0].length;
  const out = [];
  for (let c = 0; c < w; c++) {
    let line = '';
    for (let r = h - 1; r >= 0; r--) line += rows[r][c];
    out.push(line);
  }
  return out;
}

export const SHAPES = {};
const byArt = {};

for (const [id, family, name, rows] of ART) {
  const cells = [];
  rows.forEach((line, r) => [...line].forEach((ch, c) => ch === '#' && cells.push([r, c])));
  SHAPES[id] = { id, family, name, rows, cells, h: rows.length, w: rows[0].length, size: cells.length };
  byArt[rows.join('/')] = id;
}

for (const shape of Object.values(SHAPES)) {
  shape.turned = byArt[turn(shape.rows).join('/')];
}

export const SHAPE_IDS = Object.keys(SHAPES);
