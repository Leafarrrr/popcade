// Paints glazed tiles on canvas. Each color has a pattern that joins up with its
// neighbours, so a filled board reads as one mosaic and color is never the only cue.
import { SHAPES } from './shapes.js';

export const PAINT = [
  { name: 'cobalt', light: '#5f93f5', mid: '#2f63d6', deep: '#1c3c9a', line: '#b4ccff' },
  { name: 'saffron', light: '#ffd766', mid: '#f5b22d', deep: '#c97a0e', line: '#fff2bf' },
  { name: 'tomato', light: '#ff8662', mid: '#e64b2f', deep: '#a82819', line: '#ffcdb8' },
  { name: 'jade', light: '#5fd6a8', mid: '#25a87e', deep: '#0f6a53', line: '#c6f5df' },
];
const CLAY = '#a9583a';
const CLAY_DARK = '#6f3522';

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

function rounded(g, x, y, w, h, r) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

// Same speckles every time for a given tile size.
function scatter(n, seed) {
  let a = seed;
  const next = () => { a = (Math.imul(a, 1103515245) + 12345) >>> 0; return (a >>> 8) / 16777216; };
  return Array.from({ length: n }, () => [next(), next(), next()]);
}
const SPECKS = scatter(16, 77);

// ---------------------------------------------------------------- patterns, on a unit square

const MOTIFS = [
  // Cobalt: quarter discs in the corners, making whole circles where four tiles meet.
  (g) => {
    for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { g.beginPath(); g.moveTo(x, y); g.arc(x, y, 0.34, 0, Math.PI * 2); g.fill(); }
    g.beginPath(); g.moveTo(0.5, 0.36); g.lineTo(0.64, 0.5); g.lineTo(0.5, 0.64); g.lineTo(0.36, 0.5); g.fill();
  },
  // Saffron: a diamond lattice.
  (g) => {
    g.lineWidth = 0.1;
    g.beginPath(); g.moveTo(0.5, 0.03); g.lineTo(0.97, 0.5); g.lineTo(0.5, 0.97); g.lineTo(0.03, 0.5); g.closePath(); g.stroke();
    g.beginPath(); g.arc(0.5, 0.5, 0.13, 0, Math.PI * 2); g.fill();
  },
  // Tomato: fish scales.
  (g) => {
    g.lineWidth = 0.1;
    for (const r of [0.3, 0.56, 0.82]) { g.beginPath(); g.arc(0.5, 1.02, r, Math.PI, 0); g.stroke(); }
  },
  // Jade: petals, making interlocking rings.
  (g) => {
    const petal = (x0, y0, x1, y1, bend) => {
      const mx = (x0 + x1) / 2; const my = (y0 + y1) / 2;
      const nx = (y1 - y0) * bend; const ny = (x0 - x1) * bend;
      g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(mx + nx, my + ny, x1, y1); g.quadraticCurveTo(mx - nx, my - ny, x0, y0); g.fill();
    };
    petal(0.5, 0.5, 0.03, 0.03, 0.5); petal(0.5, 0.5, 0.97, 0.03, 0.5);
    petal(0.5, 0.5, 0.03, 0.97, 0.5); petal(0.5, 0.5, 0.97, 0.97, 0.5);
  },
];

// ---------------------------------------------------------------- one tile

function paintTile(g, s, { c, g: glaze, k, hp, faint }) {
  const pad = s * 0.03;
  const w = s - pad * 2;
  const lip = s * (glaze === 'stone' ? 0.13 : 0.095);
  const h = w - lip;
  const r = s * 0.15;

  if (k === 'weed') return paintWeed(g, s);
  if (k === 'brick') return paintBrick(g, s, hp);

  const p = PAINT[c] || { light: '#d9d3c6', mid: '#b9b1a2', deep: '#877f72', line: '#f4f0e6' };

  // The unglazed clay body shows along the bottom edge.
  g.fillStyle = CLAY_DARK;
  rounded(g, pad, pad, w, w, r); g.fill();
  g.fillStyle = CLAY;
  rounded(g, pad, pad, w, w - s * 0.028, r); g.fill();

  // Glaze face
  g.save();
  rounded(g, pad, pad, w, h, r);
  g.clip();
  const face = g.createLinearGradient(0, pad, 0, pad + h);
  face.addColorStop(0, p.light); face.addColorStop(0.38, p.mid); face.addColorStop(1, p.deep);
  g.fillStyle = face;
  g.fillRect(0, 0, s, s);

  g.save();
  g.translate(pad, pad);
  g.scale(w, h);
  g.globalAlpha = glaze === 'gold' ? 1 : faint ? 0.17 : 0.5;
  g.fillStyle = g.strokeStyle = glaze === 'gold' ? '#ffe08a' : p.line;
  (MOTIFS[c] || (() => {}))(g);
  g.restore();

  if (glaze) paintGlaze(g, s, glaze, pad, w, h, r);

  // Wet shine along the top edge
  g.globalAlpha = 0.5;
  g.strokeStyle = '#fff';
  g.lineWidth = s * 0.035;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(pad + r * 0.55, pad + h * 0.36);
  g.quadraticCurveTo(pad + s * 0.075, pad + s * 0.075, pad + w * 0.42, pad + s * 0.075);
  g.stroke();
  g.globalAlpha = 1;
  g.restore();
}

function paintGlaze(g, s, glaze, pad, w, h, r) {
  if (glaze === 'stone') {
    g.fillStyle = 'rgba(40,24,18,.2)';
    g.fillRect(0, 0, s, s);
    for (const [x, y, z] of SPECKS) {
      g.fillStyle = z > 0.45 ? '#2c1a14' : '#f6ead6';
      g.beginPath(); g.arc(pad + x * w, pad + y * h, s * (0.02 + z * 0.028), 0, 7); g.fill();
    }
  } else if (glaze === 'ember') {
    const hot = g.createRadialGradient(s / 2, pad + h / 2, s * 0.12, s / 2, pad + h / 2, s * 0.66);
    hot.addColorStop(0, 'rgba(255,120,20,0)'); hot.addColorStop(0.55, 'rgba(255,120,20,.5)'); hot.addColorStop(1, '#ffdc7a');
    g.fillStyle = hot;
    g.fillRect(0, 0, s, s);
    g.strokeStyle = '#fff1b8'; g.lineWidth = s * 0.04; g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(pad, pad + h * 0.62); g.lineTo(s * 0.34, s * 0.5); g.lineTo(s * 0.48, s * 0.62); g.lineTo(s * 0.66, s * 0.36); g.lineTo(s, s * 0.3);
    g.moveTo(s * 0.48, s * 0.62); g.lineTo(s * 0.56, s);
    g.stroke();
  } else if (glaze === 'gold') {
    const gold = g.createLinearGradient(0, 0, s, s);
    gold.addColorStop(0, '#fff3b8'); gold.addColorStop(0.5, '#e2a11f'); gold.addColorStop(1, '#ffe694');
    g.strokeStyle = gold; g.lineWidth = s * 0.17;
    rounded(g, pad, pad, w, h, r); g.stroke();
  } else if (glaze === 'wax') {
    g.fillStyle = 'rgba(255,252,240,.34)';
    g.fillRect(0, 0, s, s);
    g.fillStyle = 'rgba(255,252,240,.82)';
    g.beginPath();
    g.moveTo(0, 0); g.lineTo(s, 0); g.lineTo(s, s * 0.3);
    g.bezierCurveTo(s * 0.9, s * 0.3, s * 0.92, s * 0.5, s * 0.8, s * 0.5);
    g.bezierCurveTo(s * 0.68, s * 0.5, s * 0.72, s * 0.28, s * 0.58, s * 0.28);
    g.bezierCurveTo(s * 0.44, s * 0.28, s * 0.5, s * 0.68, s * 0.36, s * 0.68);
    g.bezierCurveTo(s * 0.22, s * 0.68, s * 0.28, s * 0.36, s * 0.14, s * 0.36);
    g.bezierCurveTo(s * 0.06, s * 0.36, s * 0.06, s * 0.42, 0, s * 0.42);
    g.fill();
  } else if (glaze === 'pearl') {
    const sheen = g.createLinearGradient(0, 0, s, s);
    sheen.addColorStop(0, '#ffe3ee'); sheen.addColorStop(0.3, '#d6f3ff'); sheen.addColorStop(0.55, '#fffbe0'); sheen.addColorStop(0.8, '#dffbe6'); sheen.addColorStop(1, '#e9ddff');
    g.fillStyle = sheen;
    const m = s * 0.13;
    rounded(g, pad + m, pad + m, w - m * 2, h - m * 2, r * 0.7); g.fill();
    // All four colors in the middle
    PAINT.forEach((q, i) => {
      g.fillStyle = q.mid;
      g.beginPath(); g.moveTo(s / 2, pad + h / 2); g.arc(s / 2, pad + h / 2, s * 0.19, (i * Math.PI) / 2, ((i + 1) * Math.PI) / 2); g.fill();
    });
  } else if (glaze === 'crackle') {
    g.fillStyle = 'rgba(255,255,255,.18)';
    g.fillRect(0, 0, s, s);
    g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = s * 0.032; g.lineJoin = 'round';
    const web = [[[0, 0.3], [0.3, 0.36], [0.46, 0.14], [0.5, 0]], [[0.3, 0.36], [0.36, 0.62], [0.14, 0.78], [0, 0.74]], [[0.36, 0.62], [0.64, 0.58], [0.74, 0.32], [1, 0.26]], [[0.46, 0.14], [0.74, 0.32]], [[0.64, 0.58], [0.8, 0.78], [1, 0.74]], [[0.14, 0.78], [0.3, 1]], [[0.8, 0.78], [0.66, 1]]];
    for (const line of web) { g.beginPath(); line.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](pad + x * w, pad + y * h)); g.stroke(); }
  }
}

function paintWeed(g, s) {
  g.fillStyle = '#26331c';
  rounded(g, s * 0.05, s * 0.05, s * 0.9, s * 0.9, s * 0.2); g.fill();
  g.fillStyle = '#4c6b2c';
  for (const [x, y, z] of SPECKS) { g.beginPath(); g.arc(s * (0.16 + x * 0.68), s * (0.16 + y * 0.68), s * (0.07 + z * 0.08), 0, 7); g.fill(); }
  g.strokeStyle = '#a3cf5c'; g.lineWidth = s * 0.06; g.lineCap = 'round';
  for (const [x, bx, ty] of [[0.5, 0.5, 0.16], [0.46, 0.2, 0.34], [0.54, 0.8, 0.3]]) {
    g.beginPath(); g.moveTo(s * x, s * 0.82); g.quadraticCurveTo(s * x, s * 0.5, s * bx, s * ty); g.stroke();
  }
}

function paintBrick(g, s, hp) {
  g.fillStyle = '#1c1210';
  rounded(g, s * 0.03, s * 0.03, s * 0.94, s * 0.94, s * 0.1); g.fill();
  const bricks = [[0.07, 0.08, 0.5, 0.26], [0.61, 0.08, 0.32, 0.26], [0.07, 0.38, 0.28, 0.26], [0.39, 0.38, 0.54, 0.26], [0.07, 0.68, 0.5, 0.25], [0.61, 0.68, 0.32, 0.25]];
  bricks.forEach(([x, y, w, h], i) => {
    g.fillStyle = ['#8a5a4a', '#74493b', '#7d5143', '#8f6050', '#6d4437', '#84564a'][i];
    rounded(g, s * x, s * y, s * w, s * h, s * 0.035); g.fill();
  });
  if (hp === 1) {
    g.strokeStyle = '#1c1210'; g.lineWidth = s * 0.055; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(s * 0.3, s * 0.03); g.lineTo(s * 0.46, s * 0.34); g.lineTo(s * 0.34, s * 0.52); g.lineTo(s * 0.6, s * 0.72); g.lineTo(s * 0.54, s * 0.97); g.stroke();
  }
}

// ---------------------------------------------------------------- sprites

const cache = new Map();

/** A ready-drawn tile, `s` device pixels wide. */
export function tileSprite(cell, s) {
  const size = Math.max(4, Math.round(s));
  const key = `${cell.c}|${cell.g || ''}|${cell.k || ''}|${cell.hp || ''}|${size}`;
  let canvas = cache.get(key);
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    paintTile(canvas.getContext('2d'), size, cell);
    if (cache.size > 400) cache.clear();
    cache.set(key, canvas);
  }
  return canvas;
}

/** Draw a shape with its top-left corner at (x, y), `cell` pixels per tile. */
export function drawShape(g, piece, x, y, cell) {
  const sprite = tileSprite({ c: piece.color, g: piece.glaze }, cell);
  for (const [r, c] of SHAPES[piece.shape].cells) g.drawImage(sprite, x + c * cell, y + r * cell, cell, cell);
}

/** A canvas element showing one shape, for menus. `box` is its size in CSS pixels. */
export function shapeCanvas(piece, box, maxCells = 5) {
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const shape = SHAPES[piece.shape];
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.round(box * dpr);
  canvas.style.width = canvas.style.height = `${box}px`;
  const g = canvas.getContext('2d');
  const cell = Math.floor((box * dpr) / Math.max(maxCells, shape.w, shape.h));
  drawShape(g, piece, (canvas.width - cell * shape.w) / 2, (canvas.height - cell * shape.h) / 2, cell);
  return canvas;
}

/** One letter of the game's name on a glazed tile. */
export function letterTile(letter, color, box) {
  const s = Math.round(box * Math.min(3, window.devicePixelRatio || 1));
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = s;
  const g = canvas.getContext('2d');
  paintTile(g, s, { c: color, faint: true });
  g.font = `${s * 0.72}px "Overkiln Display"`;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.fillStyle = 'rgba(8, 14, 18, .42)';
  g.fillText(letter, s * 0.5, s * 0.745);
  g.fillStyle = '#fffaf0';
  g.fillText(letter, s * 0.5, s * 0.71);
  return canvas;
}

/** The workshop cat, asleep on its cell. */
export function drawCat(g, x, y, s, t = 0) {
  const breathe = 1 + Math.sin(t / 700) * 0.025;
  g.save();
  g.translate(x + s / 2, y + s * 0.9);
  g.scale(s, s * breathe);
  g.fillStyle = 'rgba(0,0,0,.35)';
  g.beginPath(); g.ellipse(0, 0.02, 0.42, 0.07, 0, 0, 7); g.fill();
  const body = new Path2D('M-.38 0C-.44-.26-.28-.5 0-.5c.3 0 .44.24.39.5z');
  const head = new Path2D('M-.36-.2c0-.07 0-.2.02-.32l.11.08c.06-.02.13-.02.19 0l.11-.08C.09-.4.1-.28.09-.2.07-.06-.34-.06-.36-.2z');
  g.lineWidth = 0.05; g.lineJoin = 'round';
  g.strokeStyle = '#12181c';
  g.fillStyle = '#f3efe5';
  g.stroke(body); g.fill(body);
  g.fillStyle = '#e58a3a';
  g.save(); g.clip(body); g.beginPath(); g.ellipse(0.2, -0.46, 0.2, 0.16, 0.3, 0, 7); g.fill(); g.restore();
  g.fillStyle = '#f3efe5';
  g.stroke(head); g.fill(head);
  g.strokeStyle = '#12181c'; g.lineWidth = 0.035; g.lineCap = 'round';
  g.beginPath(); g.arc(-0.235, -0.25, 0.045, 0.2, Math.PI - 0.2); g.stroke();
  g.beginPath(); g.arc(-0.045, -0.25, 0.045, 0.2, Math.PI - 0.2); g.stroke();
  g.restore();
}
