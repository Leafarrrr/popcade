// The cabinet's own letters, made of pixels: what he types on the glass, and the "2P" on his blocks.
//
// Each letter is a grid 5 pixels wide (some are narrower) and up to 9 high, row by row: capitals and
// digits fill the top 7 rows, and the tails of g, j, p, q and y hang into the last 2. '#' is a lit pixel.

const INK = '#14184a';
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

const LETTERS = {
  A: '.###. #...# #...# ##### #...# #...# #...#',
  B: '####. #...# #...# ####. #...# #...# ####.',
  C: '.###. #...# #.... #.... #.... #...# .###.',
  D: '####. #...# #...# #...# #...# #...# ####.',
  E: '##### #.... #.... ####. #.... #.... #####',
  F: '##### #.... #.... ####. #.... #.... #....',
  G: '.###. #...# #.... #.### #...# #...# .####',
  H: '#...# #...# #...# ##### #...# #...# #...#',
  I: '### .#. .#. .#. .#. .#. ###',
  J: '..### ...#. ...#. ...#. #..#. #..#. .##..',
  K: '#...# #..#. #.#.. ##... #.#.. #..#. #...#',
  L: '#.... #.... #.... #.... #.... #.... #####',
  M: '#...# ##.## #.#.# #.#.# #...# #...# #...#',
  N: '#...# ##..# #.#.# #..## #...# #...# #...#',
  O: '.###. #...# #...# #...# #...# #...# .###.',
  P: '####. #...# #...# ####. #.... #.... #....',
  Q: '.###. #...# #...# #...# #.#.# #..#. .##.#',
  R: '####. #...# #...# ####. #.#.. #..#. #...#',
  S: '.###. #...# #.... .###. ....# #...# .###.',
  T: '##### ..#.. ..#.. ..#.. ..#.. ..#.. ..#..',
  U: '#...# #...# #...# #...# #...# #...# .###.',
  V: '#...# #...# #...# #...# #...# .#.#. ..#..',
  W: '#...# #...# #...# #.#.# #.#.# #.#.# .#.#.',
  X: '#...# #...# .#.#. ..#.. .#.#. #...# #...#',
  Y: '#...# #...# .#.#. ..#.. ..#.. ..#.. ..#..',
  Z: '##### ....# ...#. ..#.. .#... #.... #####',
  a: '..... ..... .###. ....# .#### #...# .####',
  b: '#.... #.... ####. #...# #...# #...# ####.',
  c: '.... .... .### #... #... #... .###',
  d: '....# ....# .#### #...# #...# #...# .####',
  e: '..... ..... .###. #...# ##### #.... .###.',
  f: '..## .#.. ###. .#.. .#.. .#.. .#..',
  g: '..... ..... .#### #...# #...# .#### ....# .###.',
  h: '#.... #.... #.##. ##..# #...# #...# #...#',
  i: '# . # # # # #',
  j: '..# ... ..# ..# ..# ..# ..# #.# .#.',
  k: '#... #... #..# #.#. ##.. #.#. #..#',
  l: '#. #. #. #. #. #. .#',
  m: '..... ..... ##.#. #.#.# #.#.# #.#.# #.#.#',
  n: '..... ..... #.##. ##..# #...# #...# #...#',
  o: '..... ..... .###. #...# #...# #...# .###.',
  p: '..... ..... ####. #...# #...# ####. #.... #....',
  q: '..... ..... .#### #...# #...# .#### ....# ....#',
  r: '.... .... #.## ##.. #... #... #...',
  s: '..... ..... .#### #.... .###. ....# ####.',
  t: '.#.. .#.. ###. .#.. .#.. .#.. ..##',
  u: '..... ..... #...# #...# #...# #..## .##.#',
  v: '..... ..... #...# #...# #...# .#.#. ..#..',
  w: '..... ..... #...# #...# #.#.# #.#.# .#.#.',
  x: '..... ..... #...# .#.#. ..#.. .#.#. #...#',
  y: '..... ..... #...# #...# #...# .#### ....# .###.',
  z: '..... ..... ##### ...#. ..#.. .#... #####',
  0: '.###. #...# #..## #.#.# ##..# #...# .###.',
  1: '.#. ##. .#. .#. .#. .#. ###',
  2: '.###. #...# ....# ...#. ..#.. .#... #####',
  3: '##### ...#. ..#.. ...#. ....# #...# .###.',
  4: '...#. ..##. .#.#. #..#. ##### ...#. ...#.',
  5: '##### #.... ####. ....# ....# #...# .###.',
  6: '..##. .#... #.... ####. #...# #...# .###.',
  7: '##### ....# ...#. ..#.. .#... .#... .#...',
  8: '.###. #...# #...# .###. #...# #...# .###.',
  9: '.###. #...# #...# .#### ....# ...#. .##..',
  '.': '. . . . . . #',
  ',': '.. .. .. .. .. .# .# #.',
  "'": '# #',
  '?': '.###. #...# ....# ...#. ..#.. ..... ..#..',
  '!': '# # # # # . #',
  '-': '... ... ... ###',
  ':': '. . # . . # .',
  '/': '....# ...#. ...#. ..#.. .#... .#... #....',
  '(': '..# .#. #.. #.. #.. .#. ..#',
  ')': '#.. .#. ..# ..# ..# .#. #..',
  '+': '..... ..#.. ..#.. ##### ..#.. ..#..',
  '&': '.##.. #..#. #.#.. .#... #.#.# #..#. .##.#',
  '#': '.#.#. ##### .#.#. .#.#. ##### .#.#.',
  '>': '#... .#.. ..#. ...# ..#. .#.. #...',
  '<': '...# ..#. .#.. #... .#.. ..#. ...#',
  '=': '..... ..... ##### ..... #####',
  '·': '. . . #',
  '…': '..... ..... ..... ..... ..... ..... #.#.#',
  '×': '..... #...# .#.#. ..#.. .#.#. #...#',
  '_': '..... ..... ..... ..... ..... ..... #####',
  '*': '..... #.#.# .###. ##### .###. #.#.#',
  '▶': '#... ##.. ###. #### ###. ##.. #...',
};
const GLYPHS = {};
for (const [ch, art] of Object.entries(LETTERS)) {
  const rows = art.split(' ');
  GLYPHS[ch] = { w: rows[0].length, on: rows.flatMap((row, y) => [...row].flatMap((p, x) => (p === '#' ? [[x, y]] : []))) };
}
GLYPHS[' '] = { w: 3, on: [] };
GLYPHS['’'] = GLYPHS["'"];
GLYPHS['—'] = GLYPHS['-'];
const glyphOf = (ch) => GLYPHS[ch] || GLYPHS[ch.toLowerCase()] || GLYPHS[ch.toUpperCase()] || GLYPHS['?'];
const ROWS = 9;      // a line of letters, tails included
const LEADING = 11;  // from one line to the next

/** How many letter pixels wide `text` is. */
export const textWidth = (text) => [...text].reduce((n, ch, i) => n + glyphOf(ch).w + (i ? 1 : 0), 0);

const lineCache = new Map();
/** One line of letters on a canvas of its own, `px` device pixels to a letter pixel. */
function lineCanvas(text, px, color) {
  const key = `${text}|${px}|${color}`;
  let canvas = lineCache.get(key);
  if (canvas) return canvas;
  canvas = document.createElement('canvas');
  canvas.width = Math.max(1, textWidth(text) * px);
  canvas.height = ROWS * px;
  const g = canvas.getContext('2d');
  g.fillStyle = color;
  let x = 0;
  for (const ch of text) {
    const { w, on } = glyphOf(ch);
    for (const [gx, gy] of on) g.fillRect((x + gx) * px, gy * px, px, px);
    x += w + 1;
  }
  if (lineCache.size > 160) lineCache.clear();
  lineCache.set(key, canvas);
  return canvas;
}

/** Breaks `text` at spaces into lines of at most `most` letters. */
function wrap(text, most) {
  const fill = (limit) => {
    const lines = [];
    let line = '';
    for (const word of text.split(' ')) {
      if (line && `${line} ${word}`.length > limit) { lines.push(line); line = word; } else line = line ? `${line} ${word}` : word;
    }
    lines.push(line);
    return lines;
  };
  // The lines as even as they can be, so no word is left alone at the end: "that's 2 / for me.", not "that's 2 for / me.".
  const lines = fill(most);
  for (let limit = Math.ceil(text.length / lines.length); lines.length > 1 && limit < most; limit++) {
    const even = fill(limit);
    if (even.length === lines.length) return even;
  }
  return lines;
}

/** All around a letter, and one more below it. */
const EDGE = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1], [-1, 2], [0, 2], [1, 2]];
/**
 * Draws `text` in the cabinet's letters, glowing a little, with its middle at (x, y) in CSS pixels and `px` CSS
 * pixels to a letter pixel. `full` is everything that is being typed, so the lines break where they will in the end.
 * With `align: 'left'` x is where the lines begin. With `edge` they can be read on any color.
 */
export function pixelText(g, text, x, y, px, { full = text, color = '#eef2ff', alpha = 1, cursor = false, room = Infinity, dpr = 1, align = 'center', edge = false } = {}) {
  const rows = wrap(full, Math.max(4, Math.floor(room / (px * 6))));
  const d = Math.max(1, Math.round(px * dpr)); // whole device pixels, so the letters stay sharp
  const unit = d / dpr;
  const high = (rows.length * LEADING - (LEADING - ROWS)) * unit;
  let left = text.length;
  let caret = null;
  g.save();
  rows.forEach((row, k) => {
    const shown = row.slice(0, clamp(left, 0, row.length));
    const lx = align === 'left' ? x : x - (textWidth(row) * unit) / 2;
    const ly = y - high / 2 + k * LEADING * unit;
    if (shown) {
      const face = lineCanvas(shown, d, color);
      const [w, h] = [face.width / dpr, face.height / dpr];
      const dark = lineCanvas(shown, d, INK);
      g.globalAlpha = alpha * (edge ? 1 : 0.75);
      for (const [dx, dy] of edge ? EDGE : [[1, 1]]) g.drawImage(dark, lx + unit * dx, ly + unit * dy, w, h);
      g.globalAlpha = alpha;
      g.shadowColor = 'rgba(170, 196, 255, .75)';
      g.shadowBlur = unit * 4 * dpr;
      g.drawImage(face, lx, ly, w, h);
      g.shadowBlur = 0;
      g.shadowColor = 'transparent';
    }
    if (!caret && (left <= row.length || k === rows.length - 1)) caret = [lx + (shown ? (textWidth(shown) + 1) * unit : 0), ly];
    left -= row.length + 1;
  });
  if (cursor && caret) {
    g.globalAlpha = alpha;
    if (edge) { g.fillStyle = INK; g.fillRect(caret[0] - unit, caret[1] - unit, 7 * unit, 10 * unit); }
    g.fillStyle = color;
    g.fillRect(caret[0], caret[1], 5 * unit, 7 * unit);
  }
  g.restore();
}

/** The biggest letters, in CSS pixels to a letter pixel, that `text` fits a place with: at most `most`, at least `least`. */
export function fitText(text, width, height, most, least, dpr = Math.min(3, window.devicePixelRatio || 1)) {
  for (let d = Math.max(1, Math.round(most * dpr)); d / dpr > least; d--) {
    const px = d / dpr;
    const rows = wrap(text, Math.max(4, Math.floor(width / (px * 6))));
    if (Math.max(...rows.map(textWidth)) * px <= width && (rows.length * LEADING - (LEADING - ROWS)) * px <= height) return px;
  }
  return least;
}

/** A canvas with a line of letters on it, for the page: `px` CSS pixels to a letter pixel. */
export function pixelCanvas(text, px, color = '#3a3f58') {
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const face = lineCanvas(text, Math.max(1, Math.round(px * dpr)), color);
  const canvas = document.createElement('canvas');
  canvas.width = face.width;
  canvas.height = face.height;
  canvas.getContext('2d').drawImage(face, 0, 0);
  canvas.style.width = `${face.width / dpr}px`;
  canvas.style.height = `${face.height / dpr}px`;
  return canvas;
}
