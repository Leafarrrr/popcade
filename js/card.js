// The picture a daily result is shared as: the Run Over (or You Win!) screen on one tall card, with the game's name
// above it and where to play under it. It is drawn in a space 390 wide, the phone screen the end screen was made
// for, so its sizes are the screen's own (see .tally in css/screens.css), then saved at 1080 × 1920.
import { INK, PAINT, drawBlock, square } from './art.js';
import { champName } from './champs.js';
import { LAST_STAGE, levelName } from './content.js';
import { mapBadge } from './looks.js';
import { MAP, MAPS } from './maps.js';
import { hash } from './rng.js';
import { fmt } from './ui.js';

const W = 390;
const H = 693.33; // 9 × 16
const U = 1080 / W; // pixels a unit
const FACE = '"Lilita One", "Popcade", system-ui, sans-serif';
const TAU = Math.PI * 2;

/** The daily's map: kept with the result, or worked out from the day the way the game picks it. */
const mapOf = (date, r) => MAP[r.map] || MAPS[hash(date) % MAPS.length];

/** "21 Dec", or "Dec 21", as the phone says dates. */
export function dayName(date) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

/** Where to play: this page, without index.html. */
export const link = () => `${location.origin}${location.pathname.replace(/index\.html$/, '')}`;

/** The words that go with the picture. */
export function cardText(date, r) {
  const how = r.won ? 'I beat every stage' : `I got to level ${levelName(r.stage, r.round)}`;
  return `Popcade Daily, ${dayName(date)}: ${how} with a best pop of ${fmt(r.best || 0)}. Can you beat it?`;
}

// ---------------------------------------------------------------- pictures

const loaded = {};
function pic(src) {
  loaded[src] ||= new Promise((done) => {
    const img = new Image();
    img.onload = () => done(img);
    img.onerror = () => done(null);
    img.src = src;
  });
  return loaded[src];
}
const badgeSrc = (id) => `data:image/svg+xml,${encodeURIComponent(mapBadge(id).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" '))}`;

/** A picture `h` units high with its middle at (x, y), or its top-left corner at (x, y) with `corner`. */
function put(g, img, x, y, h, { corner = false, w = img ? (h * img.width) / img.height : 0 } = {}) {
  if (!img) return w;
  g.drawImage(img, corner ? x : x - w / 2, corner ? y : y - h / 2, w, h);
  return w;
}

function round(g, x, y, w, h, r) {
  g.beginPath();
  g.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
}

/** Words with a dark edge. `fill` may be a gradient. */
function words(g, text, x, y, size, { fill = '#fff', edge = INK, line = 0, align = 'center', weight = 900, drop = 0 } = {}) {
  g.font = `${weight} ${size}px ${FACE}`;
  g.textAlign = align;
  g.textBaseline = 'alphabetic';
  g.lineJoin = 'round';
  if (line) {
    g.lineWidth = line;
    g.strokeStyle = edge;
    if (drop) g.strokeText(text, x, y + drop);
    g.strokeText(text, x, y);
  }
  g.fillStyle = fill;
  g.fillText(text, x, y);
  return g.measureText(text).width;
}

// ---------------------------------------------------------------- the sky

/** CSS's radial-gradient(rx ry at x y, color, transparent 72%). */
function glow(g, x, y, rx, ry, rgb, a) {
  g.save();
  g.translate(x, y);
  g.scale(1, ry / rx);
  const f = g.createRadialGradient(0, 0, 0, 0, 0, rx);
  f.addColorStop(0, `rgba(${rgb},${a})`);
  f.addColorStop(0.72, `rgba(${rgb},0)`);
  g.fillStyle = f;
  g.fillRect(-rx, -rx, rx * 2, rx * 2);
  g.restore();
}

function sky(g, won, at) {
  const base = g.createLinearGradient(0, 0, 0, H);
  const stops = won
    ? ['#4a58cf', 0, '#6a62dc', 0.18, '#a179e0', 0.29, '#f2a7c4', 0.36, '#9f82de', 0.46, '#5d6dd0', 0.6, '#4459c2', 0.76, '#3446ad', 1]
    : ['#534cc1', 0, '#7655d3', 0.18, '#9c68da', 0.29, '#b07cdc', 0.35, '#7d6fd3', 0.46, '#5363c6', 0.6, '#3f55bb', 0.76, '#3446ad', 1];
  for (let i = 0; i < stops.length; i += 2) base.addColorStop(stops[i + 1], stops[i]);
  g.fillStyle = base;
  g.fillRect(0, 0, W, H);
  glow(g, 0, H * 0.79, W * 0.45, H * 0.12, '118,136,236', 0.55);
  glow(g, W, H * 0.77, W * 0.45, H * 0.12, '118,136,236', 0.55);
  glow(g, W / 2, at, W * 0.85, H * (won ? 0.26 : 0.24), won ? '255,224,120' : '255,178,232', won ? 0.85 : 0.78);
  // Slow sunbeams from behind the mascot.
  const f = g.createRadialGradient(W / 2, at, 4, W / 2, at, 560);
  f.addColorStop(0, 'rgba(255,255,255,.11)');
  f.addColorStop(1, 'rgba(255,255,255,.02)');
  g.fillStyle = f;
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU - 0.12;
    g.beginPath();
    g.moveTo(W / 2, at);
    g.arc(W / 2, at, 800, a, a + Math.PI / 14);
    g.closePath();
    g.fill();
  }
}

/** A four-pointed sparkle. */
function twinkle(g, x, y, r, color = '#fff') {
  const k = r * 0.16;
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(x, y - r);
  g.quadraticCurveTo(x + k, y - k, x + r, y);
  g.quadraticCurveTo(x + k, y + k, x, y + r);
  g.quadraticCurveTo(x - k, y + k, x - r, y);
  g.quadraticCurveTo(x - k, y - k, x, y - r);
  g.fill();
}

/** The same scatter every time. */
function scatter(n, seed) {
  let s = seed;
  const r = () => { s = (s * 1103515245 + 12345) >>> 0; return s / 4294967296; };
  return Array.from({ length: n }, () => [r(), r(), r(), r()]);
}

function sparkles(g) {
  for (const [a, b, c] of scatter(26, 7)) {
    g.globalAlpha = 0.35 + c * 0.5;
    twinkle(g, 8 + a * (W - 16), 10 + b * (H - 20), 2.5 + c * 4.5);
  }
  g.globalAlpha = 1;
}

function confetti(g) {
  for (const [a, b, c, d] of scatter(46, 41)) {
    g.save();
    g.translate(a * W, 8 + b * 330);
    g.rotate(c * TAU);
    g.fillStyle = PAINT[Math.floor(d * PAINT.length)].lite;
    g.globalAlpha = 0.9;
    g.fillRect(-4, -2, 8, 4.2);
    g.restore();
  }
}

// ---------------------------------------------------------------- the mascot and its toys

/** A block drawn once, so its drop shadow falls once. */
function toy(g, piece, x, y, box, tilt) {
  const cell = box / 2;
  const art = document.createElement('canvas');
  art.width = art.height = Math.ceil(box * U);
  drawBlock(art.getContext('2d'), piece, 0, 0, cell * U);
  g.save();
  g.translate(x + box / 2, y + box / 2);
  g.rotate(tilt);
  g.shadowColor = 'rgba(20,24,74,.3)';
  g.shadowOffsetY = 4 * U;
  g.drawImage(art, -box / 2, -box / 2, box, box);
  g.restore();
}

function hero(g, top, won, { face, star }) {
  toy(g, { shape: 'c2', color: 4 }, 34.5, top + 67.4, 51, -0.21);
  toy(g, { shape: 'q2', color: 3 }, 286, top + 71.9, 56, 0.16);
  if (won) {
    g.save();
    g.shadowColor = 'rgba(20,24,74,.28)';
    g.shadowOffsetY = 4 * U;
    put(g, face, W / 2 - 85, top - 7.2, 170.6, { corner: true, w: 170 });
    g.restore();
    return;
  }
  // The dizzy stars go round its head: the ones at the back first.
  const [cx, cy, rx, ry, tilt] = [W / 2, top + 55.4, 98, 24, -0.1745];
  const spot = (t) => [cx + rx * Math.cos(t) * Math.cos(tilt) - ry * Math.sin(t) * Math.sin(tilt), cy + rx * Math.cos(t) * Math.sin(tilt) + ry * Math.sin(t) * Math.cos(tilt)];
  const stars = [3.6, 5.1, 0.7, 2.0];
  g.save();
  g.translate(cx, cy);
  g.rotate(tilt);
  g.strokeStyle = 'rgba(255,232,150,.75)';
  g.lineWidth = 2;
  g.beginPath();
  g.ellipse(0, 0, rx, ry, 0, 0, TAU);
  g.stroke();
  g.restore();
  for (const t of stars.slice(0, 2)) put(g, star, ...spot(t), 20);
  put(g, face, W / 2 - 62, top - 16.4, 155.75, { corner: true, w: 125 });
  for (const t of stars.slice(2)) put(g, star, ...spot(t), 20);
}

// ---------------------------------------------------------------- the panel

function rivet(g, x, y) {
  const f = g.createRadialGradient(x, y, 0, x, y, 5.6);
  const at = (n) => n / 5.6;
  f.addColorStop(0, '#fff0a0');
  f.addColorStop(at(1.3), '#fff0a0');
  f.addColorStop(at(2), '#ffbf2e');
  f.addColorStop(at(3.3), '#ffbf2e');
  f.addColorStop(at(3.7), '#c27400');
  f.addColorStop(at(4.2), INK);
  f.addColorStop(at(5), INK);
  f.addColorStop(1, 'rgba(20,24,74,0)');
  g.fillStyle = f;
  g.beginPath();
  g.arc(x, y, 5.6, 0, TAU);
  g.fill();
}

/** The navy slab in its light blue rim, with its lip, rivets and the dotted seam. */
function slab(g, x, y, w, h) {
  const [r, b] = [24, 5.5];
  g.save();
  g.shadowColor = 'rgba(10,14,60,.3)';
  g.shadowBlur = 18 * U;
  g.shadowOffsetY = 12 * U;
  round(g, x - 2.5, y + 2.5, w + 5, h + 5, r + 2.5);
  g.fillStyle = INK;
  g.fill();
  g.restore();
  round(g, x, y + 5, w, h, r);
  g.fillStyle = '#27368c';
  g.fill();
  round(g, x - 2.5, y - 2.5, w + 5, h + 5, r + 2.5);
  g.fillStyle = INK;
  g.fill();
  const rim = g.createLinearGradient(0, y, 0, y + h);
  rim.addColorStop(0, '#e0f7ff');
  rim.addColorStop(6 / h, '#b4d6ff');
  rim.addColorStop(15 / h, '#5b7fe6');
  rim.addColorStop(0.78, '#4a6cdb');
  rim.addColorStop(1, '#3a4fbd');
  round(g, x, y, w, h, r);
  g.fillStyle = rim;
  g.fill();
  g.lineWidth = 1.5;
  g.strokeStyle = 'rgba(166,204,255,.8)';
  round(g, x + 0.75, y + 0.75, w - 1.5, h - 1.5, r - 0.75);
  g.stroke();
  const navy = g.createLinearGradient(0, y + b, 0, y + h - b);
  navy.addColorStop(0, '#0e1c52');
  navy.addColorStop(1, '#1a2968');
  round(g, x + b, y + b, w - 2 * b, h - 2 * b, r - b);
  g.fillStyle = navy;
  g.fill();
  g.lineWidth = 2.5;
  g.strokeStyle = INK;
  round(g, x + b + 1.25, y + b + 1.25, w - 2 * b - 2.5, h - 2 * b - 2.5, r - b - 1.25);
  g.stroke();
  for (const [rx, ry] of [[x + 4.5, y + 4.5], [x + w - 4.5, y + 4.5], [x + 4.5, y + h - 4.5], [x + w - 4.5, y + h - 4.5]]) rivet(g, rx, ry);
  g.fillStyle = 'rgba(255,255,255,.8)';
  for (let sx = x + 18 + 14; sx < x + w - 18; sx += 28) {
    g.beginPath();
    g.arc(sx, y + h + 2.6, 1.3, 0, TAU);
    g.fill();
  }
}

/** Two white mittens holding on to the top of the panel. */
function mittens(g, cx, top) {
  const shade = g.createLinearGradient(0, -10.25, 0, 10.25);
  [['#f6f4f8', 0], ['#ececf8', 0.3], ['#e0e3fc', 0.55], ['#cfdbff', 0.8], ['#c2d5ff', 0.94], ['#cddfff', 1]].forEach(([c, at]) => shade.addColorStop(at, c));
  for (const [x, y, tilt, lean] of [[24.75, 15.5, 6, 1], [165.25, 15.4, -7, -1]]) {
    g.save();
    g.translate(cx - 95 + x, top + y);
    g.rotate((tilt * Math.PI) / 180);
    round(g, -16.5, -10.25, 33, 20.5, 10.25);
    g.lineWidth = 5;
    g.strokeStyle = INK;
    g.stroke();
    g.fillStyle = shade;
    g.fill();
    g.strokeStyle = '#7686b3';
    g.lineWidth = 1.6;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-5.6 * lean, 1.5); g.lineTo(-6.2 * lean, 10.4);
    g.moveTo(5.2 * lean, 1.8); g.lineTo(4.7 * lean, 10.6);
    g.stroke();
    g.restore();
  }
}

/** The score against the goal: a light rim, a dark well, and a red fill, or green once the goal is met. */
function meter(g, x, y, score, goal, full) {
  const [w, h] = [309, 31];
  round(g, x, y, w, h, h / 2);
  g.fillStyle = '#0c1850';
  g.fill();
  g.lineWidth = 3.5;
  g.strokeStyle = '#08124a';
  round(g, x + 1.75, y + 1.75, w - 3.5, h - 3.5, h / 2 - 1.75);
  g.stroke();
  g.lineWidth = 1.5;
  g.strokeStyle = '#4963a6';
  round(g, x + 0.75, y + 0.75, w - 1.5, h - 1.5, h / 2 - 0.75);
  g.stroke();
  const p = full ? 1 : Math.max(0, Math.min(1, goal ? score / goal : 0));
  if (p > 0) {
    const [fx, fy, fh] = [x + 4, y + 4, h - 8];
    const fw = Math.max(fh, (w - 8) * p);
    const f = g.createLinearGradient(0, fy, 0, fy + fh);
    const stops = full ? ['#b8ff8a', 0, '#54da52', 0.45, '#23b13f', 1] : ['#ee9389', 0, '#f87a74', 0.22, '#fa5858', 0.45, '#ed4e66', 0.75, '#d24265', 1];
    for (let i = 0; i < stops.length; i += 2) f.addColorStop(stops[i + 1], stops[i]);
    g.save();
    round(g, fx, fy, fw, fh, fh / 2);
    g.fillStyle = f;
    g.fill();
    g.clip();
    g.fillStyle = full ? 'rgba(235,255,220,.45)' : 'rgba(255,220,215,.45)';
    g.fillRect(fx, fy, fw, 2.5);
    g.fillStyle = full ? 'rgba(10,100,40,.3)' : 'rgba(140,12,48,.35)';
    g.fillRect(fx, fy + fh - 1.5, fw, 1.5);
    g.restore();
  }
  const text = goal ? `${fmt(score)} / ${fmt(goal)}` : fmt(score);
  words(g, text, x + w / 2, y + h / 2 + 6.8, 19, { line: 3.8 });
}

/** One candy square for each stage: green for the ones cleared, red where the run ended, dark slots for the rest. */
function stages(g, y, cleared, ended) {
  const [s, gap] = [30, 9];
  const left = (W - (LAST_STAGE * s + (LAST_STAGE - 1) * gap)) / 2;
  for (let i = 0; i < LAST_STAGE; i++) {
    const x = left + i * (s + gap);
    const lit = i < cleared || i === ended;
    if (lit) {
      g.save();
      g.shadowColor = 'rgba(4,8,40,.55)';
      g.shadowOffsetY = 2.5 * U;
      g.drawImage(square({ c: i < cleared ? 2 : 0 }, Math.round(s * U)), x, y, s, s);
      g.restore();
    } else {
      round(g, x + 1, y + 1, s - 2, s - 2, 8);
      g.fillStyle = '#0a1446';
      g.fill();
      g.lineWidth = 1.5;
      g.strokeStyle = '#33478f';
      g.stroke();
    }
    words(g, String(i + 1), x + s / 2, y + s / 2 + 5.6, 16, lit ? { line: 3.4 } : { fill: '#3b5199' });
  }
}

/** The rows under the meter: an icon, what it is, and the number on the right. */
function facts(g, x, y, rows) {
  const [w, h] = [302.5, 33.75];
  rows.forEach(([img, iw, ih, label, value, gold, badge], k) => {
    const top = y + k * h;
    const mid = top + h / 2;
    if (k) {
      g.fillStyle = '#3c4d8e';
      g.fillRect(x, top - 0.5, w, 1);
    }
    put(g, img, x + 16.5, mid, ih, { w: iw });
    words(g, label, x + 33 + 11, mid + 6.3, 18.5, { fill: '#dbf1ff', align: 'left', weight: 800 });
    const vw = words(g, value, x + w, mid + 7, 20.6, { fill: gold ? '#ffd84a' : '#fff', align: 'right' });
    if (badge) put(g, badge, x + w - vw - 11 - 43, mid, 34);
  });
}

// ---------------------------------------------------------------- the card

/**
 * The card for a finished daily. `r` is what finishDaily keeps: stage, round, won, best, and from 2.13.0 also map,
 * score, goal, lines, sweeps, clock and record. Returns a canvas 1080 × 1920.
 */
export async function drawCard(date, r) {
  const won = !!r.won;
  const map = mapOf(date, r);
  if (document.fonts) await Promise.all([`900 40px ${FACE}`, `800 40px ${FACE}`].map((f) => document.fonts.load(f).catch(() => null)));
  const [logo, head, face, star, trophy, lines, sweeps, daily, record, badge] = await Promise.all([
    pic('img/titles/logo.webp'), pic(`img/titles/${won ? 'youwin' : 'runover'}.webp`), pic(`img/mascot/${won ? 'win' : 'over'}.webp`), pic('img/icons/stargold.webp'),
    pic('img/icons/trophy.webp'), pic('img/icons/lines.webp'), pic('img/icons/sparkles.webp'), pic('img/icons/daily.webp'), pic('img/titles/record.webp'), pic(badgeSrc(map.id)),
  ]);
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  const g = canvas.getContext('2d');
  g.scale(U, U);

  const top = 162; // the mascot's box, as on the end screen
  const at = top + 135.4; // the panel
  sky(g, won, top + 62);
  sparkles(g);
  if (won) confetti(g);
  put(g, logo, W / 2, 49, 68);
  hero(g, top, won, { face, star });
  put(g, head, W / 2, 124, won ? 62 : 66);

  // The panel and what is on it.
  const ph = 332;
  slab(g, 10.25, at, 369.5, ph);
  mittens(g, W / 2, at - 20);
  const c = at + 20;
  g.font = `800 20.6px ${FACE}`;
  const where = [map.name, won ? `Stage ${LAST_STAGE}` : `Level ${levelName(r.stage, r.round).replace('-', '\u2013')}`];
  const [w1, w2] = where.map((t) => g.measureText(t).width);
  let x = W / 2 - 10.4 - (34 - 5 + 11 + w1 + 11 + 16.4 + 11 + w2) / 2;
  put(g, badge, x, c + 12.5 - 17, 34, { corner: true, w: 34 });
  x += 34 - 5 + 11;
  words(g, where[0], x, c + 12.5 + 5.4, 20.6, { align: 'left', weight: 800 });
  x += w1 + 11 + 8.4;
  g.fillStyle = '#8fb2ff';
  g.beginPath();
  g.arc(x + 3, c + 12.5 - 0.8, 3, 0, TAU);
  g.fill();
  x += 6 + 2 + 11;
  words(g, where[1], x, c + 12.5 + 5.4, 20.6, { align: 'left', weight: 800 });

  const why = won ? `${champName(map.id)} beaten!` : r.clock ? 'Out of time!' : 'Out of trays!';
  const gold = g.createLinearGradient(0, c + 31, 0, c + 31 + 26);
  gold.addColorStop(0.2, '#fff38a');
  gold.addColorStop(0.55, '#f8d64a');
  gold.addColorStop(0.85, '#fbbd2a');
  words(g, why, W / 2, c + 52.5, 28.5, { fill: gold, line: 3.6, drop: 1.5 });

  meter(g, W / 2 - 154.5, c + 67.5, r.goal ? r.score || 0 : r.best || 0, r.goal || 0, won);
  stages(g, c + 110.5, won ? LAST_STAGE : r.stage - 1, won ? -1 : r.stage - 1);
  facts(g, 40.25, c + 151, [
    [trophy, 35.2, 28.3, 'Best clear', fmt(r.best || 0), true, r.record ? record : null],
    [lines, 27.3, 20.3, 'Lines cleared', r.lines == null ? '\u2013' : fmt(r.lines), false],
    [sweeps, 26.8, 27.8, 'Clean sweeps', r.sweeps == null ? '\u2013' : fmt(r.sweeps), false],
    [daily, 27, 25.7, 'Daily', dayName(date), false],
  ]);

  // Where to play.
  const end = at + ph + 5;
  words(g, 'Can you beat it?', W / 2, end + 27, 22, { line: 4.4, drop: 2 });
  words(g, link().replace(/^https?:\/\//, '').replace(/\/$/, ''), W / 2, end + 47, 14.5, { fill: '#d6e4ff', line: 3.4 });
  return canvas;
}

/** The card as a PNG file to share, and a link to show it on the page. */
export async function cardFile(date, r) {
  const canvas = await drawCard(date, r);
  const blob = await new Promise((done) => canvas.toBlob(done, 'image/png'));
  if (!blob) return null;
  return { file: new File([blob], `popcade-daily-${date}.png`, { type: 'image/png' }), url: URL.createObjectURL(blob) };
}
