// Paints the blocks, the logo and other canvas art.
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
// The squares the champions put on the board, each in colors of its own. None of them scores.
const TONES = {
  knight: { hi: '#ffffff', lite: '#e8eef9', base: '#bcc8de', dark: '#8794b3', deep: '#4f5a7a' },
  cement: { hi: '#efece6', lite: '#d3cec4', base: '#ada79b', dark: '#878175', deep: '#57524a' },
  sugar: { hi: '#ffffff', lite: '#ffffff', base: '#f1f2fc', dark: '#c9cce6', deep: '#8e93bf' },
  candy: { hi: '#ffe3f0', lite: '#ffbadb', base: '#ff8cc1', dark: '#ec4f98', deep: '#a8216a' },
  cone: { hi: '#ffd9a6', lite: '#ffab52', base: '#ff7d1f', dark: '#e0560a', deep: '#8f3104' },
  fort: { hi: '#ffcfc6', lite: '#ff9389', base: '#ec564e', dark: '#b8302f', deep: '#6e1a22' },
  fur: { hi: '#fffdf6', lite: '#fff3df', base: '#f8e2c2', dark: '#e2bf92', deep: '#a8805a' },
  lead: { hi: '#ccd1dd', lite: '#969db1', base: '#70778c', dark: '#4c5266', deep: '#2b2f3e' },
  concrete: { hi: '#e6e9ef', lite: '#c7ccd6', base: '#a5abb8', dark: '#7f8697', deep: '#4f5566' },
  girder: { hi: '#ffc6ab', lite: '#ff9469', base: '#f2592e', dark: '#c23a1a', deep: '#741d0c' },
  tear: { hi: '#ffffff', lite: '#dcf6ff', base: '#ace6ff', dark: '#6cc6f0', deep: '#2f8cc0' },
  crumb: { hi: '#ffe9be', lite: '#f7c880', base: '#e2a354', dark: '#b97a30', deep: '#7a4a18' },
  // A crown of yours he has set on the board.
  gilt: { hi: '#fff8cc', lite: '#ffe47a', base: '#ffc83a', dark: '#e09514', deep: '#8f5606' },
};
export const paintOf = (c) => PAINT[c] || TONES[c] || GREY;

/**
 * The painted pictures that canvases draw: the coin, and a few words and signs that fly over the board.
 * The board and the blocks are drawn in code. Until a picture is here, a drawn look stands in for it.
 */
export const PIC = {};
const loadPic = ([name, file]) => new Promise((done) => {
  const img = new Image();
  img.onload = () => { PIC[name] = img; done(); };
  img.onerror = () => done();
  img.src = `img/${file}.webp`;
});
/** The start waits for the coin. The rest are not needed before the first move. */
export const picsReady = loadPic(['coin', 'icons/coin']);
picsReady.then(() => Promise.all(Object.entries({ trayplus: 'icons/trayplus', sweep: 'titles/sweep', combo: 'titles/combo' }).map(loadPic)));

/**
 * The champions' painted props (img/props, sheets 63 and 64): guards, a cage, a cat asleep… And the parts of the
 * Trash Monster (sheet 75), so it can chew. They start loading after the coin, so they are there by the first fight.
 */
const PROPS = 'ball boots cage car chute coffee cone door guard heart hook light march monstercan monsterfront monsterlid mouse nap oneway paw reel splatblue splatred stretch swipe sword valentine';
const props = {};
/** A prop's picture once it has loaded. Null until then, and the old drawing stands in for it. */
export function prop(id) {
  let img = props[id];
  if (!img) {
    img = props[id] = new Image();
    img.src = `img/props/${id}.webp`;
  }
  return img.complete && img.naturalWidth ? img : null;
}
picsReady.then(() => { for (const id of PROPS.split(' ')) prop(id); });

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
const TWINKLES = [[0.3, 0.28, 0.2, '#fff'], [0.72, 0.36, 0.15, '#fff6b0'], [0.48, 0.62, 0.22, '#fff'], [0.22, 0.72, 0.12, '#ffd1f3'], [0.78, 0.74, 0.16, '#fff'], [0.54, 0.16, 0.1, '#d6fbff']];

function paintSquare(g, s, { c, g: effect, k, hp, s: skin }) {
  if (k === 'slime') { paintSlime(g, s); return; }
  if (k === 'stone') { if (TONES[skin]) paintSkin(g, s, skin, hp); else paintStone(g, s, hp); return; }
  if (TONES[k]) { paintDead(g, s, k); return; }

  const p = paintOf(k === 'crown' ? 'gilt' : c);
  const pad = s * 0.022;
  const w = s - pad * 2;
  const lip = s * 0.075;
  const h = w - lip;
  const r = s * 0.2;
  const b = s * 0.15;
  const [x0, y0, x1, y1] = [pad, pad, pad + w, pad + h];

  g.fillStyle = effect === 'rainbow' ? '#4e1396' : p.deep;
  box(g, pad, pad, w, w, r); g.fill();

  g.save();
  box(g, x0, y0, w, h, r); g.clip();

  // Beveled sides: light from above.
  if (effect === 'rainbow') {
    const band = g.createLinearGradient(x0, y0, x1, y1);
    [...PAINT.map((q) => q.base), PAINT[0].base].forEach((col, i, all) => band.addColorStop(i / (all.length - 1), col));
    g.fillStyle = band; g.fillRect(0, 0, s, s);
    g.fillStyle = 'rgba(255,255,255,.55)'; poly(g, [[x0, y0], [x1, y0], [x1 - b, y0 + b], [x0 + b, y0 + b]]); g.fill();
    g.fillStyle = 'rgba(255,255,255,.22)'; poly(g, [[x0, y0], [x0 + b, y0 + b], [x0 + b, y1 - b], [x0, y1]]); g.fill();
    g.fillStyle = 'rgba(40,0,80,.14)'; poly(g, [[x1, y0], [x1, y1], [x1 - b, y1 - b], [x1 - b, y0 + b]]); g.fill();
    g.fillStyle = 'rgba(40,0,80,.3)'; poly(g, [[x0, y1], [x0 + b, y1 - b], [x1 - b, y1 - b], [x1, y1]]); g.fill();
  } else {
    g.fillStyle = p.base; g.fillRect(0, 0, s, s);
    g.fillStyle = p.hi; poly(g, [[x0, y0], [x1, y0], [x1 - b, y0 + b], [x0 + b, y0 + b]]); g.fill();
    g.fillStyle = p.lite; poly(g, [[x0, y0], [x0 + b, y0 + b], [x0 + b, y1 - b], [x0, y1]]); g.fill();
    g.globalAlpha = 0.6; g.fillStyle = p.dark; poly(g, [[x1, y0], [x1, y1], [x1 - b, y1 - b], [x1 - b, y0 + b]]); g.fill();
    g.globalAlpha = 1; g.fillStyle = p.dark; poly(g, [[x0, y1], [x0 + b, y1 - b], [x1 - b, y1 - b], [x1, y1]]); g.fill();
  }

  // The flat top, with a soft shine across it.
  const [fx, fy, fw, fh] = [x0 + b, y0 + b, w - b * 2, h - b * 2];
  g.save();
  box(g, fx, fy, fw, fh, r * 0.5); g.clip();
  if (effect !== 'rainbow') { g.fillStyle = fade(g, fy, fy + fh, p.lite, p.base); g.fillRect(fx, fy, fw, fh); }
  if (effect) paintEffect(g, effect, p, fx, fy, fw, fh);
  g.globalAlpha = effect === 'zap' || effect === 'lucky' ? 0.14 : 0.26;
  g.fillStyle = '#fff';
  g.beginPath(); g.moveTo(fx, fy); g.lineTo(fx + fw, fy); g.lineTo(fx + fw, fy + fh * 0.16);
  g.quadraticCurveTo(fx + fw * 0.45, fy + fh * 0.22, fx, fy + fh * 0.74); g.closePath(); g.fill();
  g.restore();

  if (effect === 'glitter') for (const [x, y, z, col] of TWINKLES) { g.fillStyle = col; sparkle(g, x0 + x * w, y0 + y * h, z * s); }

  // A shape for each color, for players who tell colors apart less easily. Effects with a picture of
  // their own get a small one in the corner.
  if (symbols && PAINT[c] && effect !== 'rainbow') {
    const big = !effect || effect === 'glitter' || effect === 'jelly';
    symbol(g, c, big ? fx + fw / 2 : fx + fw * 0.8, big ? fy + fh / 2 : fy + fh * 0.8, (big ? 0.27 : 0.15) * s, p.deep);
  }

  // Wet highlight in the corner
  g.globalAlpha = 0.95;
  g.strokeStyle = '#fff'; g.lineCap = 'round'; g.lineWidth = s * 0.055;
  g.beginPath(); g.moveTo(x0 + s * 0.085, y0 + s * 0.25); g.quadraticCurveTo(x0 + s * 0.085, y0 + s * 0.085, x0 + s * 0.25, y0 + s * 0.085); g.stroke();
  g.beginPath(); g.moveTo(x0 + s * 0.37, y0 + s * 0.082); g.lineTo(x0 + s * 0.39, y0 + s * 0.082); g.stroke();
  g.restore();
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

function paintEffect(g, effect, p, x, y, w, h) {
  const cx = x + w / 2;
  const cy = y + h / 2;
  if (effect === 'gem') {
    const rim = [[x, y], [cx, y], [x + w, y], [x + w, cy], [x + w, y + h], [cx, y + h], [x, y + h], [x, cy]];
    const shade = [0.78, 0.5, 0.12, 0, 0.02, 0.1, 0.34, 0.62];
    rim.forEach((a, i) => {
      const q = rim[(i + 1) % 8];
      poly(g, [a, q, [cx, cy]]);
      g.fillStyle = i === 3 || i === 4 ? p.dark : p.base; g.fill();
      g.globalAlpha = shade[i]; g.fillStyle = '#fff'; g.fill(); g.globalAlpha = 1;
    });
    const d = w * 0.27;
    poly(g, [[cx, cy - d], [cx + d, cy], [cx, cy + d], [cx - d, cy]]);
    g.fillStyle = p.hi; g.fill();
    g.fillStyle = '#fff'; sparkle(g, x + w * 0.76, y + h * 0.22, w * 0.3);
  } else if (effect === 'zap') {
    g.fillStyle = fade(g, y, y + h, p.deep, p.dark); g.fillRect(x, y, w, h);
    const pts = [[0.6, 0.02], [0.18, 0.58], [0.46, 0.58], [0.36, 0.98], [0.84, 0.38], [0.54, 0.38], [0.74, 0.02]].map(([a, b]) => [x + a * w, y + b * h]);
    g.lineJoin = 'round';
    poly(g, pts); g.strokeStyle = INK; g.lineWidth = w * 0.18; g.stroke();
    g.fillStyle = fade(g, y, y + h, '#fffbd0', '#ffe03a'); g.fill();
  } else if (effect === 'lucky') {
    g.fillStyle = fade(g, y, y + h, p.dark, p.deep); g.fillRect(x, y, w, h);
    g.beginPath(); g.arc(cx, cy + h * 0.03, w * 0.46, 0, 7); g.fillStyle = '#a85c00'; g.fill();
    g.beginPath(); g.arc(cx, cy - h * 0.02, w * 0.45, 0, 7); g.fillStyle = fade(g, y, y + h, '#fff3a0', '#ffb800'); g.fill();
    star(g, cx, cy, w * 0.32); g.lineJoin = 'round'; g.fillStyle = g.strokeStyle = '#e07b00'; g.lineWidth = w * 0.06; g.stroke(); g.fill();
  } else if (effect === 'jelly') {
    g.fillStyle = fade(g, y, y + h, 'rgba(255,255,255,.7)', 'rgba(255,255,255,.18)'); g.fillRect(x, y, w, h);
    for (const [a, b, z] of DOTS) {
      g.beginPath(); g.arc(x + a * w, y + b * h, z * w * 1.5, 0, 7);
      g.fillStyle = 'rgba(255,255,255,.5)'; g.fill();
      g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = w * 0.035; g.stroke();
    }
  }
}

function eye(g, x, y, r) {
  g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  g.fillStyle = INK; g.beginPath(); g.arc(x + r * 0.2, y + r * 0.22, r * 0.58, 0, 7); g.fill();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(x + r * 0.02, y - r * 0.02, r * 0.2, 0, 7); g.fill();
}

function paintSlime(g, s) {
  g.fillStyle = '#4c7a00'; box(g, s * 0.04, s * 0.1, s * 0.92, s * 0.87, s * 0.3); g.fill();
  g.fillStyle = fade(g, 0, s, '#d8ff5c', '#8ed11a'); box(g, s * 0.04, s * 0.05, s * 0.92, s * 0.84, s * 0.32); g.fill();
  g.fillStyle = 'rgba(255,255,255,.65)'; g.beginPath(); g.ellipse(s * 0.3, s * 0.18, s * 0.14, s * 0.06, -0.3, 0, 7); g.fill();
  eye(g, s * 0.34, s * 0.46, s * 0.13); eye(g, s * 0.66, s * 0.46, s * 0.13);
  g.strokeStyle = '#3f6400'; g.lineWidth = s * 0.055; g.lineCap = 'round';
  g.beginPath(); g.arc(s * 0.5, s * 0.6, s * 0.11, 0.2, Math.PI - 0.2); g.stroke();
}

function paintStone(g, s, hp) {
  paintSquare(g, s, { c: -1 });
  g.save();
  box(g, s * 0.03, s * 0.03, s * 0.94, s * 0.87, s * 0.2); g.clip();
  g.fillStyle = 'rgba(60,70,100,.28)';
  for (const [x, y, z] of DOTS) { g.beginPath(); g.ellipse(x * s, y * s, z * s * 1.1, z * s * 0.8, 0.4, 0, 7); g.fill(); }
  if (hp === 1) crack(g, s);
  g.restore();
}
/** The crack a stone gets from its first clear. */
function crack(g, s, color = '#333c57') {
  g.strokeStyle = color; g.lineWidth = s * 0.055; g.lineJoin = 'round'; g.lineCap = 'round';
  g.beginPath(); g.moveTo(s * 0.34, 0); g.lineTo(s * 0.48, s * 0.3); g.lineTo(s * 0.34, s * 0.52); g.lineTo(s * 0.62, s * 0.68); g.lineTo(s * 0.54, s); g.moveTo(s * 0.48, s * 0.3); g.lineTo(s * 0.74, s * 0.36); g.stroke();
}

export const heart = (g, x, y, r) => {
  g.beginPath();
  g.moveTo(x, y + r * 0.95);
  g.bezierCurveTo(x - r * 1.35, y + r * 0.1, x - r * 0.95, y - r * 1.05, x, y - r * 0.38);
  g.bezierCurveTo(x + r * 0.95, y - r * 1.05, x + r * 1.35, y + r * 0.1, x, y + r * 0.95);
  g.closePath();
};

/** What sets each champion's stone apart, drawn over its colored square. */
const SKIN_ART = {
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
  // Rivet's cement: a trowel's swirl and a few pebbles.
  cement(g, s) {
    g.strokeStyle = 'rgba(90,84,72,.5)'; g.lineWidth = s * 0.05; g.lineCap = 'round';
    g.beginPath(); g.arc(s * 0.5, s * 0.46, s * 0.22, 0.4, 4.6); g.stroke();
    g.beginPath(); g.arc(s * 0.5, s * 0.46, s * 0.1, 3.4, 7.6); g.stroke();
    g.fillStyle = 'rgba(90,84,72,.4)';
    for (const [x, y, z] of [[0.2, 0.74, 0.04], [0.8, 0.24, 0.035], [0.74, 0.76, 0.045]]) { g.beginPath(); g.arc(s * x, s * y, s * z, 0, 7); g.fill(); }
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
};

/** A stone of a champion's own kind: a look of its own, and the same crack once it has been cleared. */
function paintSkin(g, s, skin, hp) {
  paintSquare(g, s, { c: skin });
  g.save();
  box(g, s * 0.03, s * 0.03, s * 0.94, s * 0.87, s * 0.2); g.clip();
  SKIN_ART[skin]?.(g, s);
  if (hp === 1) crack(g, s, skin === 'lead' || skin === 'fort' ? '#14184a' : '#333c57');
  g.restore();
}

/** The squares that score nothing and go when their line clears: concrete, girders, tears and crumbs. */
const DEAD_ART = {
  concrete(g, s) {
    g.fillStyle = 'rgba(60,66,84,.3)';
    for (const [x, y, z] of DOTS) { g.beginPath(); g.arc(x * s, y * s, z * s * 0.55, 0, 7); g.fill(); }
    g.strokeStyle = '#9a5a2a'; g.lineWidth = s * 0.06; g.lineCap = 'round';
    g.beginPath(); g.moveTo(s * 0.3, s * 0.04); g.lineTo(s * 0.3, s * 0.2); g.moveTo(s * 0.7, s * 0.04); g.lineTo(s * 0.7, s * 0.2); g.stroke();
  },
  girder(g, s) {
    g.fillStyle = 'rgba(116,29,12,.55)';
    g.fillRect(0, s * 0.08, s, s * 0.12); g.fillRect(0, s * 0.68, s, s * 0.12);
    g.fillStyle = '#ffd9c8';
    for (const x of [0.2, 0.5, 0.8]) for (const y of [0.14, 0.74]) { g.beginPath(); g.arc(s * x, s * y, s * 0.04, 0, 7); g.fill(); }
  },
  tear(g, s) {
    g.beginPath(); g.moveTo(s * 0.5, s * 0.14);
    g.bezierCurveTo(s * 0.62, s * 0.34, s * 0.76, s * 0.46, s * 0.76, s * 0.58);
    g.arc(s * 0.5, s * 0.58, s * 0.26, 0, Math.PI);
    g.bezierCurveTo(s * 0.24, s * 0.46, s * 0.38, s * 0.34, s * 0.5, s * 0.14);
    g.fillStyle = '#ffffff'; g.fill();
    g.strokeStyle = '#2f8cc0'; g.lineWidth = s * 0.04; g.stroke();
    g.fillStyle = '#ace6ff'; g.beginPath(); g.arc(s * 0.44, s * 0.6, s * 0.08, 0, 7); g.fill();
  },
  crumb(g, s) {
    g.fillStyle = '#6a3a14';
    for (const [x, y, z] of [[0.3, 0.3, 0.07], [0.66, 0.24, 0.05], [0.56, 0.56, 0.08], [0.26, 0.68, 0.05], [0.76, 0.7, 0.06]]) { g.beginPath(); g.arc(s * x, s * y, s * z, 0, 7); g.fill(); }
  },
};
function paintDead(g, s, k) {
  paintSquare(g, s, { c: k });
  g.save();
  box(g, s * 0.03, s * 0.03, s * 0.94, s * 0.87, s * 0.2); g.clip();
  DEAD_ART[k](g, s);
  g.restore();
}

// ---------------------------------------------------------------- sprites

const cache = new Map();

/** A ready-drawn square, `s` device pixels wide. */
export function square(cell, s) {
  const size = Math.max(4, Math.round(s));
  const key = `${cell.c}|${cell.g || ''}|${cell.k || ''}|${cell.hp || ''}|${cell.s || ''}|${size}|${symbols ? 1 : 0}`;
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

/** Draw a block with its top-left corner at (x, y), `cell` pixels per square. */
export function drawBlock(g, piece, x, y, cell, sharp = 1) {
  const sprite = square({ c: piece.color, g: piece.effect }, cell * sharp);
  for (const [r, c] of SHAPES[piece.shape].cells) g.drawImage(sprite, x + c * cell, y + r * cell, cell, cell);
}

/** A canvas element showing one block, for menus. `size` is its size in CSS pixels. */
export function blockCanvas(piece, size, maxCells = 3) {
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const shape = SHAPES[piece.shape];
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
  teal: ['#a5f3ea', '#2fc4c4', '#0e7f94', '#63dcd4', '#1ba9b4', '#0a6d84'],
  pink: ['#ffd3ec', '#ff79bf', '#cc3788', '#ff9fd4', '#ec5aa6', '#b02a74'],
  red: ['#ffc0b4', '#ff6a68', '#c42445', '#ff8d80', '#ea4356', '#a81a3c'],
  night: ['#b0a8ff', '#6a55ea', '#33209c', '#8672ff', '#5138cf', '#2a1882'],
  orange: ['#ffdca0', '#ff9a3c', '#cf5a10', '#ffbb62', '#f5822a', '#b84a0c'],
  violet: ['#dcb8ff', '#a45cf5', '#6a2cc4', '#bd86ff', '#8a43e6', '#5a22a8'],
  green: ['#c4f7a4', '#55cf58', '#1a8a42', '#8be873', '#38b84c', '#12743a'],
  sun: ['#fffac0', '#ffe04a', '#d9a40c', '#fff08a', '#ffd52e', '#d39a08'],
  gold: ['#ffe9b0', '#e8a83a', '#9c5a10', '#ffcf70', '#d98f22', '#8a4c0a'],
};
const isEye = (hole) => hole.w === 1;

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
 * Paints the empty board of a map, from the top left corner of the canvas. `pad` is the width of its
 * frame. `stars`: the star spaces, which crowns can add to. `middle`: spaces with a target, for a Dartboard.
 */
export function paintCabinet(g, map, cell, pad, { stars = map.stars, middle = null } = {}) {
  const u = pad / 14;
  const tall = map.h * cell + pad * 2;
  const rim = FRAMES[map.frame];
  // Narrow holes are part of the cabinet: those are eyes.
  const solid = map.loops.filter((_, n) => !n || !isEye(map.holes[n - 1]));
  const layer = (loops, far, round, hollow, fill) => {
    g.beginPath();
    for (const loop of loops) {
      const points = corners(loop, cell, pad, far * u);
      const last = points[points.length - 1];
      g.moveTo((last.x + points[0].x) / 2, (last.y + points[0].y) / 2);
      points.forEach((p, k) => { const to = points[(k + 1) % points.length]; g.arcTo(p.x, p.y, to.x, to.y, (p.out ? round : hollow) * u); });
      g.closePath();
    }
    g.fillStyle = fill;
    g.fill();
  };
  layer(solid, 14, 19, 5, INK);
  layer(solid, 11.5, 17, 7, fade(g, 0, tall, rim[0], rim[1], rim[2]));
  g.translate(0, 0.5 * u);
  layer(solid, 9.5, 15, 8, fade(g, 0, tall, rim[3], rim[4], rim[5]));
  g.translate(0, -0.5 * u);
  layer(map.loops, 3, 9, 9, '#0e1342');

  const gap = Math.max(1, Math.round(cell * 0.03));
  const s = cell - gap * 2;
  for (const i of map.cells) {
    const [r, c] = [Math.floor(i / 8), i % 8];
    const [x, y] = [pad + c * cell + gap, pad + r * cell + gap];
    const bonus = stars.has(i);
    g.fillStyle = bonus ? '#5c2d06' : '#121850'; box(g, x, y, s, s, cell * 0.19); g.fill();
    g.fillStyle = bonus ? '#a85f10' : (c + r) % 2 ? '#232d7e' : '#202973'; box(g, x, y + s * 0.07, s, s * 0.93, cell * 0.19); g.fill();
    if (bonus) { star(g, x + s / 2, y + s * 0.55, s * 0.34); g.lineJoin = 'round'; g.fillStyle = g.strokeStyle = '#ffd23a'; g.lineWidth = s * 0.08; g.stroke(); g.fill(); }
    if (middle?.has(i)) target(g, x + s / 2, y + s * 0.53, s * (bonus ? 0.2 : 0.34), bonus ? 1 : 0.85);
  }
}

/** A Dartboard's mark: red and white rings. */
export function target(g, x, y, r, alpha = 1) {
  g.globalAlpha = alpha;
  [[1, '#14184a'], [0.86, '#fb3b50'], [0.6, '#fff'], [0.34, '#fb3b50']].forEach(([k, color]) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, r * k, 0, 7); g.fill(); });
  g.globalAlpha = 1;
}

/** Where the bulbs go: one for about every space, along every edge of the cabinet. */
export function bulbSpots(map, cell, pad) {
  return map.loops.flatMap((loop, n) => {
    if (n && isEye(map.holes[n - 1])) return [];
    const points = corners(loop, cell, pad, pad / 2);
    return points.flatMap((a, k) => {
      const b = points[(k + 1) % points.length];
      const many = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / (cell * 0.93)));
      return Array.from({ length: many }, (_, i) => { const p = (i + 0.5) / many; return [a.x + (b.x - a.x) * p, a.y + (b.y - a.y) * p]; });
    });
  });
}

/** The eyes of a board that has them. `look` is where they look: right and down, from -1 to 1. */
export function paintEyes(g, map, cell, pad, look = [0.2, 0.4]) {
  for (const hole of map.holes.filter(isEye)) {
    const [x, y] = [pad + (hole.c + 0.5) * cell, pad + (hole.r + hole.h / 2) * cell];
    const [rx, ry] = [cell * 0.36, hole.h * cell * 0.36];
    const oval = (cx, cy, a, b, fill) => { g.fillStyle = fill; g.beginPath(); g.ellipse(cx, cy, a, b, 0, 0, 7); g.fill(); };
    oval(x, y + cell * 0.03, rx + cell * 0.07, ry + cell * 0.08, INK);
    oval(x, y, rx, ry, '#fff');
    const [px, py] = [x + look[0] * rx * 0.42, y + look[1] * ry * 0.5];
    oval(px, py, rx * 0.56, rx * 0.72, INK);
    oval(px - rx * 0.18, py - rx * 0.28, rx * 0.2, rx * 0.22, '#fff');
  }
}

/** A picture of a map with a few blocks on it, for its card. At most `wide` by `high` CSS pixels. */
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
  paintEyes(g, map, cell, pad);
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
