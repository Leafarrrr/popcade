// Paints the blocks, the stones and the board.
import { SHAPES } from './shapes.js';

export const INK = '#14184a';
export const FONT = '"Popcade", system-ui, sans-serif';

export const PAINT = [
  { name: 'red', hi: '#ffb1a8', lite: '#ff7371', base: '#fb3b50', dark: '#cf1c40', deep: '#8c0c30' },
  { name: 'yellow', hi: '#fff6b4', lite: '#ffe25a', base: '#ffc41c', dark: '#f29a00', deep: '#ad5f00' },
  { name: 'green', hi: '#c2faab', lite: '#79e96c', base: '#33cb50', dark: '#129f45', deep: '#066b38' },
  { name: 'blue', hi: '#b4f1ff', lite: '#63d6ff', base: '#1eb2ff', dark: '#0b82e8', deep: '#0656a8' },
  { name: 'purple', hi: '#e9c2ff', lite: '#c784ff', base: '#a34ffc', dark: '#7727d6', deep: '#4e1396' },
];
export const GREY = { name: 'grey', hi: '#eef1f8', lite: '#c9d0e0', base: '#a7b1c7', dark: '#7a86a1', deep: '#4b5570' };
// The stones: the plain one is grey, and a tough one takes two hits. Some bosses bring stones of their own.
const TONES = {
  iron: { hi: '#c3cbe0', lite: '#8f9ab8', base: '#6b7694', dark: '#4a5471', deep: '#2a3150' },
  knight: { hi: '#ffffff', lite: '#e8eef9', base: '#bcc8de', dark: '#8794b3', deep: '#4f5a7a' },
  girder: { hi: '#ffc6ab', lite: '#ff9469', base: '#f2592e', dark: '#c23a1a', deep: '#741d0c' },
  sugar: { hi: '#ffffff', lite: '#ffffff', base: '#f1f2fc', dark: '#c9cce6', deep: '#8e93bf' },
  candy: { hi: '#ffe3f0', lite: '#ffbadb', base: '#ff8cc1', dark: '#ec4f98', deep: '#a8216a' },
  cone: { hi: '#ffd9a6', lite: '#ffab52', base: '#ff7d1f', dark: '#e0560a', deep: '#8f3104' },
  fort: { hi: '#ffcfc6', lite: '#ff9389', base: '#ec564e', dark: '#b8302f', deep: '#6e1a22' },
  fur: { hi: '#fffdf6', lite: '#fff3df', base: '#f8e2c2', dark: '#e2bf92', deep: '#a8805a' },
  lead: { hi: '#ccd1dd', lite: '#969db1', base: '#70778c', dark: '#4c5266', deep: '#2b2f3e' },
  gold: { hi: '#fffbd0', lite: '#ffe77a', base: '#ffc93c', dark: '#e39a16', deep: '#8f5606' },
  bill: { hi: '#ffffff', lite: '#fcfdf4', base: '#eef3df', dark: '#c3cfa9', deep: '#6f7d57' },
  // Not on the board: what flies off a Slimeball and off the cat.
  slime: { hi: '#f0ffb0', lite: '#d8ff5c', base: '#a8e02e', dark: '#7cb812', deep: '#4c7a00' },
  cat: { hi: '#fffdf6', lite: '#fff3df', base: '#f8e2c2', dark: '#e2bf92', deep: '#a8805a' },
  // These are no stones: a crown of yours that was put on the board, a square of Player 2, and one that somebody has played there on his turn.
  gilt: { hi: '#fff8cc', lite: '#ffe47a', base: '#ffc83a', dark: '#e09514', deep: '#8f5606' },
  rival: { hi: '#8f9ac4', lite: '#56608f', base: '#3b446f', dark: '#272f55', deep: '#10142f' },
  his: { hi: '#cdb8ff', lite: '#7c5fd8', base: '#4f38a6', dark: '#35247a', deep: '#180e47' },
};
export const paintOf = (c) => PAINT[c] || TONES[c] || GREY;

/** The painted pictures that canvases draw. Until one is here, a drawn look stands in for it. */
export const PIC = {};
const loadPic = ([name, file]) => new Promise((done) => {
  const img = new Image();
  img.onload = () => { PIC[name] = img; done(); };
  img.onerror = () => done();
  img.src = `img/${file}.webp`;
});
/** The start waits for the coin. The rest are not needed before the first move. */
export const picsReady = loadPic(['coin', 'icons/coin']);
picsReady.then(() => Promise.all(Object.entries({ combo: 'titles/combo', sweep: 'titles/sweep' }).map(loadPic)));

const pictures = {};
/** A painted picture once it has loaded. Null until then, and a drawn look stands in for it. */
export function picture(file) {
  let img = pictures[file];
  if (!img) {
    img = pictures[file] = new Image();
    img.src = `img/${file}.webp`;
  }
  return img.complete && img.naturalWidth ? img : null;
}
/** What bosses throw, drive and wear. */
export const prop = (id) => picture(`props/${id}`);

/**
 * Draws the prop `id` `h` tall, its point (ax, ay), in fractions of the picture, on (x, y); `flip` mirrors it.
 * False while the picture is still loading.
 */
export function paintProp(g, id, x, y, h, ax = 0.5, ay = 0.5, flip = false) {
  const img = id.includes('/') ? picture(id) : prop(id);
  if (!img) return false;
  const w = (h * img.naturalWidth) / img.naturalHeight;
  g.save();
  g.translate(x, y);
  if (flip) g.scale(-1, 1);
  g.drawImage(img, -ax * w, -ay * h, w, h);
  g.restore();
  return true;
}

// iPhones that stopped at iOS 15 can't draw rounded boxes by themselves.
CanvasRenderingContext2D.prototype.roundRect ??= function roundRect(x, y, w, h, radius) {
  const r = Math.min(radius, w / 2, h / 2);
  this.moveTo(x + r, y);
  this.arcTo(x + w, y, x + w, y + h, r);
  this.arcTo(x + w, y + h, x, y + h, r);
  this.arcTo(x, y + h, x, y, r);
  this.arcTo(x, y, x + w, y, r);
  this.closePath();
};

const box = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
const poly = (g, pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
const fade = (g, y0, y1, ...stops) => {
  const f = g.createLinearGradient(0, y0, 0, y1);
  stops.forEach((c, i) => f.addColorStop(i / (stops.length - 1), c));
  return f;
};

/** A four-point sparkle. */
export function sparkle(g, x, y, r, turn = 0) {
  g.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = turn + (i * Math.PI) / 2;
    const b = a + Math.PI / 4;
    g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r);
    g.quadraticCurveTo(x + Math.cos(b) * r * 0.16, y + Math.sin(b) * r * 0.16, x + Math.cos(a + Math.PI / 2) * r, y + Math.sin(a + Math.PI / 2) * r);
  }
  g.fill();
}

/** A five-point star with soft points. */
export function star(g, x, y, r, turn = -Math.PI / 2) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = turn + (i * Math.PI) / 5;
    const d = i % 2 ? r * 0.52 : r;
    g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  g.closePath();
}

/** A comic-book burst: `n` points around an ellipse. */
export function burst(g, x, y, rx, ry, n = 14, deep = 0.78, turn = 0) {
  g.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = turn + (i * Math.PI) / n;
    const d = i % 2 ? deep : 1;
    g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rx * d, y + Math.sin(a) * ry * d);
  }
  g.closePath();
}

// ---------------------------------------------------------------- one square of a block

const DOTS = [[0.24, 0.3, 0.09], [0.7, 0.22, 0.06], [0.78, 0.62, 0.1], [0.36, 0.72, 0.07], [0.55, 0.46, 0.05], [0.2, 0.56, 0.05], [0.6, 0.82, 0.06]];


function paintSquare(g, s, cell) {
  if (cell.k === 'stone') { paintStone(g, s, cell.hp, cell.s); return; }
  if (cell.k === 'beam') { paintStone(g, s, 0, 'girder'); return; } // a girder that fills a line
  if (cell.glass) paintGlass(g, s, cell.c); else paintTile(g, s, { crown: 'gilt', p2: 'rival', his: 'his' }[cell.k] || cell.c);
  if (cell.k === 'p2') paintCut(g, s);
  if (cell.k === 'his') paintAsk(g, s);
  if (cell.g) paintGum(g, s, cell.g);
}

/** A square of colored glass, set in lead: a diamond between four corners, and each of them catches the light in its own way. */
function paintGlass(g, s, c) {
  const p = paintOf(c);
  const [a, b] = [s * 0.085, s * 0.915];
  const [low, mx, my] = [b - s * 0.05, s / 2, (a + b - s * 0.05) / 2];
  box(g, s * 0.022, s * 0.022, s * 0.956, s * 0.956, s * 0.2); g.fillStyle = '#10133a'; g.fill();
  box(g, s * 0.022, s * 0.022, s * 0.956, s * 0.9, s * 0.2); g.fillStyle = '#39407c'; g.fill();
  g.save();
  box(g, a, a, b - a, low - a, s * 0.14); g.clip();
  const pane = (spots, from, to) => { g.fillStyle = fade(g, a, low, from, to); poly(g, spots); g.fill(); };
  pane([[a, a], [b, a], [b, low], [a, low]], p.lite, p.base);
  pane([[a, a], [mx, a], [a, my]], '#ffffff', p.hi);
  pane([[mx, a], [b, a], [b, my]], p.lite, p.base);
  pane([[a, my], [mx, low], [a, low]], p.base, p.dark);
  pane([[b, my], [b, low], [mx, low]], p.dark, p.dark);
  const inner = g.createRadialGradient(mx - s * 0.1, my - s * 0.14, s * 0.02, mx, my, s * 0.44);
  inner.addColorStop(0, p.hi); inner.addColorStop(0.45, p.lite); inner.addColorStop(1, p.base);
  g.fillStyle = inner; poly(g, [[mx, a], [b, my], [mx, low], [a, my]]); g.fill();
  // A band of light goes right through all of it.
  g.globalAlpha = 0.34; g.fillStyle = '#fff'; poly(g, [[a, low - s * 0.2], [low - s * 0.2, a], [low - s * 0.06, a], [a, low - s * 0.06]]); g.fill();
  g.globalAlpha = 1;
  if (symbols && PAINT[c]) symbol(g, c, mx, my, 0.24 * s, p.deep);
  g.strokeStyle = '#262c62'; g.lineWidth = s * 0.06; g.lineJoin = 'miter'; poly(g, [[mx, a], [b, my], [mx, low], [a, my]]); g.stroke();
  g.restore();
  g.strokeStyle = '#fff'; g.lineCap = 'round'; g.lineWidth = s * 0.05; g.globalAlpha = 0.95;
  g.beginPath(); g.moveTo(mx - s * 0.17, my - s * 0.03); g.lineTo(mx - s * 0.03, my - s * 0.17); g.stroke();
  g.globalAlpha = 1;
}

/** The question mark on all that is his, in big pixels. */
function paintAsk(g, s) {
  const p = Math.max(1, Math.round(s * 0.082));
  const [x, y] = [Math.round(s * 0.5 - p * 2.5), Math.round(s * 0.47 - p * 3.5)];
  const dots = [[1, 0], [2, 0], [3, 0], [0, 1], [4, 1], [4, 2], [3, 3], [2, 4], [2, 6]];
  for (const [by, color] of [[p * 0.55, '#1b1050'], [0, '#e9dcff']]) { g.fillStyle = color; for (const [c, r] of dots) g.fillRect(x + c * p, y + r * p + by, p, p); }
}

function paintTile(g, s, c) {
  const p = paintOf(c);
  const pad = s * 0.022;
  const w = s - pad * 2;
  const lip = s * 0.075;
  const h = w - lip;
  const r = s * 0.2;
  const b = s * 0.15;
  const [x0, y0, x1, y1] = [pad, pad, pad + w, pad + h];

  g.fillStyle = p.deep;
  box(g, pad, pad, w, w, r); g.fill();

  g.save();
  box(g, x0, y0, w, h, r); g.clip();

  // Beveled sides: light from above.
  g.fillStyle = p.base; g.fillRect(0, 0, s, s);
  g.fillStyle = p.hi; poly(g, [[x0, y0], [x1, y0], [x1 - b, y0 + b], [x0 + b, y0 + b]]); g.fill();
  g.fillStyle = p.lite; poly(g, [[x0, y0], [x0 + b, y0 + b], [x0 + b, y1 - b], [x0, y1]]); g.fill();
  g.globalAlpha = 0.6; g.fillStyle = p.dark; poly(g, [[x1, y0], [x1, y1], [x1 - b, y1 - b], [x1 - b, y0 + b]]); g.fill();
  g.globalAlpha = 1; g.fillStyle = p.dark; poly(g, [[x0, y1], [x0 + b, y1 - b], [x1 - b, y1 - b], [x1, y1]]); g.fill();

  // The flat top, with a soft shine across it.
  const [fx, fy, fw, fh] = [x0 + b, y0 + b, w - b * 2, h - b * 2];
  g.save();
  box(g, fx, fy, fw, fh, r * 0.5); g.clip();
  g.fillStyle = fade(g, fy, fy + fh, p.lite, p.base); g.fillRect(fx, fy, fw, fh);
  g.globalAlpha = 0.26;
  g.fillStyle = '#fff';
  g.beginPath(); g.moveTo(fx, fy); g.lineTo(fx + fw, fy); g.lineTo(fx + fw, fy + fh * 0.16);
  g.quadraticCurveTo(fx + fw * 0.45, fy + fh * 0.22, fx, fy + fh * 0.74); g.closePath(); g.fill();
  g.restore();

  // A shape for each color, for players who tell colors apart less easily.
  if (symbols && PAINT[c]) symbol(g, c, fx + fw / 2, fy + fh / 2, 0.27 * s, p.deep);

  // Wet highlight in the corner
  g.globalAlpha = 0.95;
  g.strokeStyle = '#fff'; g.lineCap = 'round'; g.lineWidth = s * 0.055;
  g.beginPath(); g.moveTo(x0 + s * 0.085, y0 + s * 0.25); g.quadraticCurveTo(x0 + s * 0.085, y0 + s * 0.085, x0 + s * 0.25, y0 + s * 0.085); g.stroke();
  g.beginPath(); g.moveTo(x0 + s * 0.37, y0 + s * 0.082); g.lineTo(x0 + s * 0.39, y0 + s * 0.082); g.stroke();
  g.restore();
}

const CUT = [
  '.....#...##..##..#', '....##..#..#.##..#', '.....#..#..#....#.', '###..#..#..#...#..', '.....#..#..#..#...', '.....#..#..#.#..##', '....###..##..#..##',
];
/** What a square of Player 2 does to a pop, in the cabinet's letters: "-10%". */
function paintCut(g, s) {
  const px = s / 24.5;
  const [x0, y0] = [s * 0.5 - px * 9, s * 0.46 - px * 3.5];
  for (const [d, color] of [[0.8, '#10142f'], [0, '#ffb0ba']]) {
    g.fillStyle = color;
    CUT.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '#') g.fillRect(x0 + (x + d) * px, y0 + (y + d) * px, px * 1.04, px * 1.04); }));
  }
}

let symbols = false;
/** Shapes on the blocks: a circle on red, a triangle on yellow, a square on green, a diamond on blue, a star on purple. */
export function setSymbols(on) {
  if (symbols === on) return;
  symbols = on;
  cache.clear();
}

function symbol(g, c, x, y, r, edge) {
  g.beginPath();
  if (c === 0) g.arc(x, y, r * 0.86, 0, Math.PI * 2);
  else if (c === 1) poly(g, [[x, y - r], [x + r * 1.05, y + r * 0.78], [x - r * 1.05, y + r * 0.78]]);
  else if (c === 2) g.rect(x - r * 0.78, y - r * 0.78, r * 1.56, r * 1.56);
  else if (c === 3) poly(g, [[x, y - r * 1.05], [x + r * 0.9, y], [x, y + r * 1.05], [x - r * 0.9, y]]);
  else star(g, x, y + r * 0.08, r * 1.12);
  g.lineJoin = 'round';
  g.strokeStyle = edge; g.lineWidth = r * 0.62; g.stroke();
  g.fillStyle = 'rgba(255,255,255,.4)'; g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = r * 0.3; g.stroke();
}

export const heart = (g, x, y, r) => {
  g.beginPath();
  g.moveTo(x, y + r * 0.95);
  g.bezierCurveTo(x - r * 1.35, y + r * 0.1, x - r * 0.95, y - r * 1.05, x, y - r * 0.38);
  g.bezierCurveTo(x + r * 0.95, y - r * 1.05, x + r * 1.35, y + r * 0.1, x, y + r * 0.95);
  g.closePath();
};

function eye(g, x, y, r) {
  g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  g.fillStyle = INK; g.beginPath(); g.arc(x + r * 0.2, y + r * 0.22, r * 0.58, 0, 7); g.fill();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(x + r * 0.02, y - r * 0.02, r * 0.2, 0, 7); g.fill();
}
/** One of Slimeball's little ones. */
function paintSlime(g, s) {
  g.fillStyle = '#4c7a00'; box(g, s * 0.04, s * 0.1, s * 0.92, s * 0.87, s * 0.3); g.fill();
  g.fillStyle = fade(g, 0, s, '#d8ff5c', '#8ed11a'); box(g, s * 0.04, s * 0.05, s * 0.92, s * 0.84, s * 0.32); g.fill();
  g.fillStyle = 'rgba(255,255,255,.65)'; g.beginPath(); g.ellipse(s * 0.3, s * 0.18, s * 0.14, s * 0.06, -0.3, 0, 7); g.fill();
  eye(g, s * 0.34, s * 0.46, s * 0.13); eye(g, s * 0.66, s * 0.46, s * 0.13);
  g.strokeStyle = '#3f6400'; g.lineWidth = s * 0.055; g.lineCap = 'round';
  g.beginPath(); g.arc(s * 0.5, s * 0.6, s * 0.11, 0.2, Math.PI - 0.2); g.stroke();
}

/** What sets each boss's stones apart, drawn over their colored squares. */
const SKIN_ART = {
  // Player Two's own: grey, with "2P" on it in the cabinet's letters.
  p2(g, s) {
    const px = s / 15.5;
    const [x0, y0] = [s * 0.5 - px * 5.5, s * 0.455 - px * 3.5];
    const rows = ['.###..####.', '#...#.#...#', '....#.#...#', '...#..####.', '..#...#....', '.#....#....', '#####.#....'];
    for (const [d, color] of [[0.75, 'rgba(255,255,255,.7)'], [0, '#3b4159']]) {
      g.fillStyle = color;
      rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '#') g.fillRect(x0 + x * px + d * px, y0 + y * px + d * px, px * 1.04, px * 1.04); }));
    }
  },
  // The King's knights: a visor, two rivets and a red plume.
  knight(g, s) {
    g.fillStyle = '#fb3b50';
    g.beginPath(); g.ellipse(s * 0.5, s * 0.17, s * 0.2, s * 0.085, -0.15, 0, 7); g.fill();
    g.fillStyle = '#2b3350';
    box(g, s * 0.24, s * 0.4, s * 0.52, s * 0.1, s * 0.05); g.fill();
    box(g, s * 0.45, s * 0.4, s * 0.1, s * 0.28, s * 0.05); g.fill();
    g.fillStyle = '#ffffff';
    for (const x of [0.22, 0.78]) { g.beginPath(); g.arc(s * x, s * 0.66, s * 0.045, 0, 7); g.fill(); }
  },
  // Rivet's girders: two flanges with bolts.
  girder(g, s) {
    g.fillStyle = 'rgba(116,29,12,.55)';
    g.fillRect(0, s * 0.08, s, s * 0.12); g.fillRect(0, s * 0.68, s, s * 0.12);
    g.fillStyle = '#ffd9c8';
    for (const x of [0.2, 0.5, 0.8]) for (const y of [0.14, 0.74]) { g.beginPath(); g.arc(s * x, s * y, s * 0.04, 0, 7); g.fill(); }
  },
  // Sprinkles' sugar cubes: sparkling grains.
  sugar(g, s) {
    g.fillStyle = '#c9cce6';
    for (const [x, y] of [[0.26, 0.3], [0.5, 0.22], [0.72, 0.34], [0.34, 0.56], [0.62, 0.58], [0.46, 0.76], [0.78, 0.74], [0.2, 0.74]]) g.fillRect(s * x, s * y, s * 0.06, s * 0.06);
    g.fillStyle = '#9fe6ff'; sparkle(g, s * 0.7, s * 0.24, s * 0.11);
    g.fillStyle = '#ffd1f3'; sparkle(g, s * 0.3, s * 0.68, s * 0.09);
  },
  // Sweetheart's candy hearts.
  candy(g, s) {
    heart(g, s * 0.5, s * 0.47, s * 0.27);
    g.fillStyle = '#fff2f8'; g.fill();
    g.strokeStyle = '#d63a87'; g.lineWidth = s * 0.045; g.stroke();
    heart(g, s * 0.5, s * 0.49, s * 0.13);
    g.fillStyle = '#ff6fb5'; g.fill();
  },
  // Stoplight's barriers: white stripes.
  cone(g, s) {
    g.fillStyle = '#ffffff';
    for (const x of [-0.1, 0.35, 0.8]) { g.beginPath(); g.moveTo(s * x, s); g.lineTo(s * (x + 0.2), s); g.lineTo(s * (x + 0.5), 0); g.lineTo(s * (x + 0.3), 0); g.closePath(); g.fill(); }
    g.fillStyle = 'rgba(20,24,74,.25)'; g.fillRect(0, s * 0.78, s, s * 0.06);
  },
  // Spark & Splash's fort: red and blue bricks.
  fort(g, s) {
    g.fillStyle = '#1eb2ff';
    g.fillRect(s * 0.5, 0, s * 0.5, s * 0.33); g.fillRect(0, s * 0.33, s * 0.25, s * 0.33); g.fillRect(s * 0.75, s * 0.33, s * 0.25, s * 0.33); g.fillRect(s * 0.5, s * 0.66, s * 0.5, s * 0.34);
    g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = s * 0.045;
    g.beginPath();
    for (const y of [0.33, 0.66]) { g.moveTo(0, s * y); g.lineTo(s, s * y); }
    for (const [x, y0, y1] of [[0.5, 0, 0.33], [0.25, 0.33, 0.66], [0.75, 0.33, 0.66], [0.5, 0.66, 1]]) { g.moveTo(s * x, s * y0); g.lineTo(s * x, s * y1); }
    g.stroke();
  },
  // Mochi's hairballs: fluff and a pink thread.
  fur(g, s) {
    g.strokeStyle = '#d9b383'; g.lineWidth = s * 0.045; g.lineCap = 'round';
    for (const [x, y, a] of [[0.3, 0.3, 0.6], [0.62, 0.26, 2], [0.7, 0.6, 3.6], [0.36, 0.66, 5], [0.5, 0.46, 1.2]]) {
      g.beginPath(); g.arc(s * x, s * y, s * 0.12, a, a + 2.4); g.stroke();
    }
    g.strokeStyle = '#ff6fb5'; g.lineWidth = s * 0.035;
    g.beginPath(); g.moveTo(s * 0.18, s * 0.5); g.bezierCurveTo(s * 0.4, s * 0.3, s * 0.6, s * 0.8, s * 0.84, s * 0.48); g.stroke();
  },
  // Bandit's lead coins.
  lead(g, s) {
    g.fillStyle = '#4c5266'; g.beginPath(); g.arc(s * 0.5, s * 0.47, s * 0.3, 0, 7); g.fill();
    g.fillStyle = '#8a91a6'; g.beginPath(); g.arc(s * 0.5, s * 0.44, s * 0.29, 0, 7); g.fill();
    star(g, s * 0.5, s * 0.45, s * 0.17); g.fillStyle = '#5c6378'; g.fill();
  },
  // Big Shot's gold bars: the stamp of the mint, and a glint.
  gold(g, s) {
    g.strokeStyle = '#b87410'; g.lineWidth = s * 0.045; g.lineJoin = 'round';
    box(g, s * 0.22, s * 0.24, s * 0.56, s * 0.42, s * 0.08); g.stroke();
    star(g, s * 0.5, s * 0.46, s * 0.15); g.fillStyle = '#b87410'; g.fill();
    g.fillStyle = '#ffffff'; sparkle(g, s * 0.76, s * 0.2, s * 0.13);
  },
  // Taxman's bills: a few lines nobody reads, and a red stamp.
  bill(g, s) {
    g.fillStyle = '#9fae83';
    for (const [y, w] of [[0.2, 0.44], [0.34, 0.6], [0.48, 0.3]]) g.fillRect(s * 0.2, s * y, s * w, s * 0.055);
    g.save(); g.translate(s * 0.64, s * 0.6); g.rotate(-0.3);
    g.strokeStyle = g.fillStyle = '#e0283f'; g.lineWidth = s * 0.05;
    g.beginPath(); g.arc(0, 0, s * 0.17, 0, 7); g.stroke();
    g.font = `${s * 0.24}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('%', 0, s * 0.015);
    g.restore();
  },
};

/** What sticks to a square: chewing gum, or one of Sweetheart's kisses. */
export function paintGum(g, s, kind) {
  g.save();
  g.lineJoin = g.lineCap = 'round';
  if (kind === 'kiss') {
    const lips = () => {
      g.beginPath();
      g.moveTo(s * 0.13, s * 0.44);
      g.bezierCurveTo(s * 0.24, s * 0.3, s * 0.36, s * 0.16, s * 0.5, s * 0.29);
      g.bezierCurveTo(s * 0.64, s * 0.16, s * 0.76, s * 0.3, s * 0.87, s * 0.44);
      g.bezierCurveTo(s * 0.74, s * 0.72, s * 0.26, s * 0.72, s * 0.13, s * 0.44);
      g.closePath();
    };
    lips(); g.strokeStyle = '#ffffff'; g.lineWidth = s * 0.15; g.stroke();
    lips(); g.fillStyle = '#e8125f'; g.fill();
    g.fillStyle = '#7a0a37';
    g.beginPath(); g.moveTo(s * 0.21, s * 0.44); g.quadraticCurveTo(s * 0.5, s * 0.36, s * 0.79, s * 0.44); g.quadraticCurveTo(s * 0.5, s * 0.55, s * 0.21, s * 0.44); g.fill();
    g.strokeStyle = '#ff8fb8'; g.lineWidth = s * 0.05;
    g.beginPath(); g.moveTo(s * 0.32, s * 0.3); g.lineTo(s * 0.4, s * 0.28); g.moveTo(s * 0.38, s * 0.6); g.lineTo(s * 0.56, s * 0.62); g.stroke();
    g.restore();
    return;
  }
  // A blob over the middle, with strings to the corners.
  const blob = (grow) => {
    g.beginPath();
    const n = 10;
    for (let k = 0; k <= n; k++) {
      const a = (k / n) * Math.PI * 2;
      const r = s * (k % 2 ? 0.27 : 0.4) + grow;
      const [x, y] = [s * 0.5 + Math.cos(a) * r, s * 0.47 + Math.sin(a) * r * 0.94];
      if (!k) { g.moveTo(x, y); continue; }
      const b = ((k - 0.5) / n) * Math.PI * 2;
      const q = s * 0.31 + grow;
      g.quadraticCurveTo(s * 0.5 + Math.cos(b) * q, s * 0.47 + Math.sin(b) * q * 0.94, x, y);
    }
    g.closePath();
  };
  blob(s * 0.035); g.fillStyle = '#a3125f'; g.fill();
  blob(0); g.fillStyle = fade(g, s * 0.1, s * 0.85, '#ffa3dc', '#ff52b4'); g.fill();
  g.beginPath(); g.arc(s * 0.54, s * 0.44, s * 0.19, 0, 7); g.fillStyle = fade(g, s * 0.24, s * 0.64, '#ffd3ef', '#ff7cc9'); g.fill();
  g.strokeStyle = 'rgba(163,18,95,.45)'; g.lineWidth = s * 0.03; g.stroke();
  g.strokeStyle = '#ffffff'; g.lineWidth = s * 0.055;
  g.beginPath(); g.arc(s * 0.54, s * 0.44, s * 0.12, 3.5, 4.5); g.stroke();
  g.restore();
}

/**
 * A stone: grey, or of its boss's own kind (`skin`). `hp` is only there for the ones that take more than one hit: a
 * whole one has bolts or a gold rim, and a last hit away it is cracked.
 */
function paintStone(g, s, hp, skin) {
  if (skin === 'slime') paintSlime(g, s); else paintTile(g, s, skin === 'cat' ? 'fur' : skin || (hp ? 'iron' : -1));
  g.save();
  box(g, s * 0.03, s * 0.03, s * 0.94, s * 0.87, s * 0.2); g.clip();
  if (skin) {
    SKIN_ART[skin]?.(g, s);
    if (hp > (skin === 'gold' ? 2 : 1)) { g.strokeStyle = skin === 'gold' ? '#ffffff' : '#ffc41c'; g.lineWidth = s * 0.075; box(g, s * 0.11, s * 0.1, s * 0.78, s * 0.72, s * 0.13); g.stroke(); }
  } else {
    g.fillStyle = hp ? 'rgba(20,26,58,.3)' : 'rgba(60,70,100,.28)';
    for (const [x, y, z] of DOTS) { g.beginPath(); g.ellipse(x * s, y * s, z * s * 1.1, z * s * 0.8, 0.4, 0, 7); g.fill(); }
    if (hp) {
      for (const [x, y] of [[0.2, 0.19], [0.8, 0.19], [0.2, 0.72], [0.8, 0.72]]) {
        g.fillStyle = '#2a3150'; g.beginPath(); g.arc(s * x, s * (y + 0.02), s * 0.09, 0, 7); g.fill();
        g.fillStyle = '#dfe6f7'; g.beginPath(); g.arc(s * x, s * y, s * 0.075, 0, 7); g.fill();
        g.fillStyle = '#ffffff'; g.beginPath(); g.arc(s * (x - 0.02), s * (y - 0.025), s * 0.028, 0, 7); g.fill();
      }
    }
  }
  if (hp === 1) crack(g, s);
  g.restore();
}
/** The crack a tough stone gets from its first hit. */
function crack(g, s) {
  g.lineJoin = g.lineCap = 'round';
  for (const [color, wide] of [['rgba(255,255,255,.55)', 0.12], ['#14184a', 0.065]]) {
    g.strokeStyle = color; g.lineWidth = s * wide;
    g.beginPath(); g.moveTo(s * 0.34, 0); g.lineTo(s * 0.48, s * 0.3); g.lineTo(s * 0.34, s * 0.52); g.lineTo(s * 0.62, s * 0.68); g.lineTo(s * 0.54, s); g.moveTo(s * 0.48, s * 0.3); g.lineTo(s * 0.8, s * 0.36); g.moveTo(s * 0.34, s * 0.52); g.lineTo(s * 0.08, s * 0.6); g.stroke();
  }
}

// ---------------------------------------------------------------- sprites

const cache = new Map();

/** A ready-drawn square, `s` device pixels wide. */
export function square(cell, s) {
  const size = Math.max(4, Math.round(s));
  const key = `${cell.c}|${cell.k || ''}|${cell.hp || ''}|${cell.s || ''}|${cell.g || ''}|${cell.glass || ''}|${size}|${symbols ? 1 : 0}`;
  let canvas = cache.get(key);
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    paintSquare(canvas.getContext('2d'), size, cell);
    if (cache.size > 500) cache.clear();
    cache.set(key, canvas);
  }
  return canvas;
}

/** Anything else that is drawn once and used often. `draw` gets a canvas of `w` by `h` pixels. */
export function drawn(key, w, h, draw) {
  const name = `${key}|${Math.round(w)}|${Math.round(h)}`;
  let canvas = cache.get(name);
  if (canvas) return canvas;
  canvas = document.createElement('canvas');
  canvas.width = Math.round(w); canvas.height = Math.round(h);
  draw(canvas.getContext('2d'), canvas.width, canvas.height);
  cache.set(name, canvas);
  return canvas;
}

/** The badge of a block that is big enough to crush stones: a hammer. `s` is its height in canvas pixels. */
export function hammer(s) {
  const size = Math.round(s);
  let canvas = cache.get(`hammer|${size}`);
  if (canvas) return canvas;
  canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  g.scale(size / 40, size / 40);
  g.beginPath(); g.arc(20, 20, 18, 0, 7); g.fillStyle = INK; g.fill();
  g.beginPath(); g.arc(20, 20, 15.5, 0, 7); g.fillStyle = '#ffc41c'; g.fill();
  g.beginPath(); g.arc(20, 18, 13, 0, 7); g.fillStyle = '#ffe25a'; g.globalAlpha = 0.6; g.fill(); g.globalAlpha = 1;
  g.translate(20, 21); g.rotate(0.62);
  const part = (x, y, w, h, r, fill) => { box(g, x, y, w, h, r); g.fillStyle = INK; g.strokeStyle = INK; g.lineWidth = 4.4; g.lineJoin = 'round'; g.stroke(); g.fillStyle = fill; g.fill(); };
  part(-2.2, -5, 4.4, 17, 2, '#b5773a');
  part(-8.5, -12, 17, 8.5, 2.6, '#dfe6f7');
  g.fillStyle = '#8794b3'; g.fillRect(-7, -6.4, 14, 2);
  cache.set(`hammer|${size}`, canvas);
  return canvas;
}

/** Draw a block with its top-left corner at (x, y), `cell` pixels per square. */
export function drawBlock(g, piece, x, y, cell, sharp = 1) {
  const sprite = square({ c: piece.c, glass: piece.glass }, cell * sharp);
  for (const [r, c] of SHAPES[piece.s].cells) g.drawImage(sprite, x + c * cell, y + r * cell, cell, cell);
}

/** A canvas element showing one block, for menus. `size` is its size in CSS pixels. */
export function blockCanvas(piece, size, maxCells = 3) {
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const shape = SHAPES[piece.s];
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.round(size * dpr);
  canvas.style.width = canvas.style.height = `${size}px`;
  const cell = Math.floor((size * dpr) / Math.max(maxCells, shape.w, shape.h));
  drawBlock(canvas.getContext('2d'), piece, (canvas.width - cell * shape.w) / 2, (canvas.height - cell * shape.h) / 2, cell);
  return canvas;
}

// ---------------------------------------------------------------- boards

// The cabinet around a board: its rim from top to bottom, then its front.
const FRAMES = {
  blue: ['#9db4ff', '#5468f2', '#3443c9', '#6d83ff', '#4355e4', '#2c39b4'],
  night: ['#b0a8ff', '#6a55ea', '#33209c', '#8672ff', '#5138cf', '#2a1882'],
  red: ['#ffc0b4', '#ff6a68', '#c42445', '#ff8d80', '#ea4356', '#a81a3c'],
  teal: ['#a5f3ea', '#2fc4c4', '#0e7f94', '#63dcd4', '#1ba9b4', '#0a6d84'],
  pink: ['#ffd3ec', '#ff79bf', '#cc3788', '#ff9fd4', '#ec5aa6', '#b02a74'],
  orange: ['#ffdca0', '#ff9a3c', '#cf5a10', '#ffbb62', '#f5822a', '#b84a0c'],
  violet: ['#dcb8ff', '#a45cf5', '#6a2cc4', '#bd86ff', '#8a43e6', '#5a22a8'],
  green: ['#c4f7a4', '#55cf58', '#1a8a42', '#8be873', '#38b84c', '#12743a'],
  gold: ['#ffe9b0', '#e8a83a', '#9c5a10', '#ffcf70', '#d98f22', '#8a4c0a'],
};

/**
 * The corners of one loop of a map's outline, moved `far` pixels away from the board.
 * Each has x, y and `out`: whether the cabinet sticks out there.
 */
function corners(loop, cell, pad, far) {
  const way = (k) => {
    const [a, b] = [loop[(k + loop.length) % loop.length], loop[(k + 1) % loop.length]];
    return [Math.sign(b[0] - a[0]), Math.sign(b[1] - a[1])];
  };
  return loop.map(([r, c], k) => {
    const [a, b] = [way(k - 1), way(k)];
    return { x: pad + c * cell + far * (a[0] + b[0]), y: pad + r * cell - far * (a[1] + b[1]), out: a[1] * b[0] - a[0] * b[1] > 0 };
  });
}

/**
 * The way around a map's board, holes and all, as a path on a canvas: `far` away from its squares. Corners that stick out
 * are `round`, the others `hollow`. These three count in 14ths of the frame, and with nothing given it is the outer edge.
 */
export function cabinetPath(g, map, cell, pad, far = 14, round = 19, hollow = 5) {
  const u = pad / 14;
  g.beginPath();
  for (const loop of map.loops) {
    const points = corners(loop, cell, pad, far * u);
    const last = points[points.length - 1];
    g.moveTo((last.x + points[0].x) / 2, (last.y + points[0].y) / 2);
    points.forEach((p, k) => { const to = points[(k + 1) % points.length]; g.arcTo(p.x, p.y, to.x, to.y, (p.out ? round : hollow) * u); });
    g.closePath();
  }
}

/** Paints the empty board of a map, from the top left corner of the canvas. `pad` is the width of its frame. */
export function paintCabinet(g, map, cell, pad) {
  const u = pad / 14;
  const tall = map.h * cell + pad * 2;
  const rim = FRAMES[map.frame];
  const layer = (far, round, hollow, fill) => { cabinetPath(g, map, cell, pad, far, round, hollow); g.fillStyle = fill; g.fill(); };
  layer(14, 19, 5, INK);
  layer(11.5, 17, 7, fade(g, 0, tall, rim[0], rim[1], rim[2]));
  g.translate(0, 0.5 * u);
  layer(9.5, 15, 8, fade(g, 0, tall, rim[3], rim[4], rim[5]));
  g.translate(0, -0.5 * u);
  layer(3, 9, 9, '#0e1342');

  const gap = Math.max(1, Math.round(cell * 0.03));
  const s = cell - gap * 2;
  for (const i of map.cells) {
    const [r, c] = [Math.floor(i / 8), i % 8];
    const [x, y] = [pad + c * cell + gap, pad + r * cell + gap];
    g.fillStyle = '#121850'; box(g, x, y, s, s, cell * 0.19); g.fill();
    g.fillStyle = (c + r) % 2 ? '#232d7e' : '#202973'; box(g, x, y + s * 0.07, s, s * 0.93, cell * 0.19); g.fill();
  }
}

/** Where the bulbs go: one for about every space, along every edge of the cabinet. [x, y, upright]: is it on a side, or at the top or the bottom? */
export function bulbSpots(map, cell, pad) {
  return map.loops.flatMap((loop) => {
    const points = corners(loop, cell, pad, pad / 2);
    return points.flatMap((a, k) => {
      const b = points[(k + 1) % points.length];
      const many = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / (cell * 0.93)));
      return Array.from({ length: many }, (_, i) => { const p = (i + 0.5) / many; return [a.x + (b.x - a.x) * p, a.y + (b.y - a.y) * p, a.x === b.x]; });
    });
  });
}

/** A map's board with its picture, as big as fits in `wide` by `high` pixels: for menus. */
export function mapCanvas(map, wide, high) {
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const cell = Math.max(4, Math.floor(Math.min((wide * dpr) / (map.w + 0.64), (high * dpr) / (map.h + 0.64))));
  const pad = Math.round(cell * 0.32);
  const canvas = document.createElement('canvas');
  canvas.width = map.w * cell + pad * 2;
  canvas.height = map.h * cell + pad * 2;
  canvas.style.width = `${canvas.width / dpr}px`;
  canvas.style.height = `${canvas.height / dpr}px`;
  const g = canvas.getContext('2d');
  paintCabinet(g, map, cell, pad);
  for (const [i, c] of map.picture) g.drawImage(square({ c }, cell), pad + (i % 8) * cell, pad + Math.floor(i / 8) * cell, cell, cell);
  return canvas;
}

const LIT = { single: [[2], []], double: [[1, 3], []], cross: [[2], [2]], triple: [[1, 2, 3], []], quad: [[1, 3], [1, 3]], megapop: [[0, 2, 4], [1, 3]] };
/** A little board with a pattern's lines lit up. */
export function patternCanvas(id, size) {
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.round(size * dpr);
  canvas.style.width = canvas.style.height = `${size}px`;
  const g = canvas.getContext('2d');
  const cell = Math.floor((canvas.width - 8 * dpr) / 5);
  const pad = (canvas.width - cell * 5) / 2;
  g.fillStyle = INK;
  g.beginPath(); g.roundRect(0, 0, canvas.width, canvas.height, 9 * dpr); g.fill();
  const [rows, cols] = LIT[id];
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      const [x, y] = [pad + c * cell, pad + r * cell];
      const on = rows.includes(r) || cols.includes(c);
      if (on) g.drawImage(square({ c: rows.includes(r) ? r % 5 : (c + 2) % 5 }, cell), x, y, cell, cell);
      else { g.fillStyle = '#27318a'; g.beginPath(); g.roundRect(x + dpr, y + dpr, cell - 2 * dpr, cell - 2 * dpr, 3 * dpr); g.fill(); }
    }
  }
  return canvas;
}

/** One square on a canvas of its own, for menus. */
export const squareCanvas = (cell, size) => {
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const from = square(cell, size * dpr);
  const c = document.createElement('canvas');
  c.width = from.width; c.height = from.height;
  c.style.width = c.style.height = `${size}px`;
  c.getContext('2d').drawImage(from, 0, 0);
  return c;
};

// ---------------------------------------------------------------- balloon letters, for the logo

/** One fat, shiny letter. Returns a canvas; the letter sits in its middle. */
export function balloon(letter, color, size, dpr = 1) {
  const s = Math.round(size * dpr);
  const pad = Math.round(s * 0.2);
  const face = document.createElement('canvas');
  const g = face.getContext('2d');
  g.font = `${s}px ${FONT}`;
  const wide = Math.ceil(g.measureText(letter).width);
  const [w, h] = [wide + pad * 2, Math.round(s * 0.7) + pad * 2];
  face.width = w; face.height = h;
  const p = paintOf(color);
  const [x, y] = [pad, pad + s * 0.7];
  const set = (ctx) => { ctx.font = `${s}px ${FONT}`; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round'; };

  // The colored face with its shine, on its own so the shine stays inside the letter
  set(g);
  g.fillStyle = fade(g, y - s * 0.7, y, p.lite, p.base, p.dark);
  g.strokeStyle = g.fillStyle; g.lineWidth = s * 0.035;
  g.strokeText(letter, x, y); g.fillText(letter, x, y);
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = 'rgba(255,255,255,.34)';
  g.beginPath(); g.ellipse(w * 0.42, y - s * 0.62, w * 0.62, s * 0.34, -0.06, 0, 7); g.fill();
  g.globalCompositeOperation = 'source-over';

  const out = document.createElement('canvas');
  out.width = w; out.height = h;
  const o = out.getContext('2d');
  set(o);
  o.strokeStyle = o.fillStyle = INK; o.lineWidth = s * 0.19;
  o.strokeText(letter, x, y + s * 0.05); o.strokeText(letter, x, y);
  o.strokeStyle = o.fillStyle = p.deep; o.lineWidth = s * 0.035;
  for (const d of [0.05, 0.035, 0.02]) { o.strokeText(letter, x, y + s * d); o.fillText(letter, x, y + s * d); }
  o.drawImage(face, 0, 0);
  out.letterWidth = wide / dpr;
  out.pad = pad / dpr;
  out.boxHeight = (s * 0.7) / dpr;
  out.dpr = dpr;
  return out;
}
