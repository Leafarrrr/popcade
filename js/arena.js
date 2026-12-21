// The arena: in a champion's fight the sky behind the game turns into the champion's own place, and it moves
// to the champion's music. The King's guards float down on parachutes, Rivet's cranes swing girders over a
// building site, Sprinkles' bakery rains sprinkles… The arena only listens: what happens in the fight comes
// to it as cues, and the rules never look at it. With Reduce motion on it is one still picture.
import { INK, heart, prop, sparkle } from './art.js';
import { any, calm, clamp, coinArt, rnd } from './fx.js';
import * as music from './music.js';

const TAU = Math.PI * 2;
const FRAME = 1000 / 30; // a sky needs no more than 30 frames a second, and the battery is glad of it
const RED = '#fb3b50';
const GOLD = '#ffc41c';
const CREAM = '#fff6e8';

let canvas = null;
let g = null;
let scene = null;
let raf = 0;
let then = 0;
let W = 0;     // the size of the screen, in page pixels
let H = 0;
let S = 1;     // canvas pixels for each page pixel
let TOP = 0;   // the phone's status bar, over the top of the page
let OX = 0;    // the shake of this frame
let OY = 0;
const kept = new Map();

// ================================================================ what the game asks for

/** A champion's arena behind the game, or none. */
export function show(id, { rage = false } = {}) {
  if (!SCENES[id]) id = null;
  if (scene && scene.id === id) { scene.angry = rage; return; }
  stop();
  scene = null;
  if (!id) {
    canvas?.remove();
    delete document.body.dataset.arena;
    return;
  }
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.id = 'arena';
    canvas.setAttribute('aria-hidden', 'true');
    g = canvas.getContext('2d');
    addEventListener('resize', () => { if (scene) { fit(); if (calm()) draw(scene); } });
  }
  document.querySelector('#sky')?.append(canvas);
  document.body.dataset.arena = id;
  fit();
  scene = {
    id, def: SCENES[id], t: 0, k: 0, step: 0, rage: rage ? 1 : 0, angry: rage, last: false, more: 1,
    bits: [], timers: {}, flashes: [], shake: 0, sort: false, bpm: music.themes[id]?.bpm || 120,
  };
  scene.def.make?.(scene);
  then = 0;
  go();
}

/** At half the goal the champion gets angry, and so does its arena. */
export function rage(on) { if (scene) scene.angry = on; }

/** The last tray: everything a little faster. */
export function last(on) { if (scene) scene.last = on; }

/** Something happened in the fight: the arena joins in, if it has something for it. */
export function cue(name, e = {}) {
  const s = scene;
  if (!s || calm() || document.hidden) return;
  s.def.cue?.[name]?.(s, e);
}

// ================================================================ the frames

function fit() {
  S = Math.min(devicePixelRatio || 1, 2);
  W = innerWidth;
  H = innerHeight;
  canvas.width = Math.round(W * S);
  canvas.height = Math.round(H * S);
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:env(safe-area-inset-top,0px);visibility:hidden;pointer-events:none';
  document.body.append(probe);
  TOP = probe.offsetHeight;
  probe.remove();
}

function go() {
  if (raf || !scene) return;
  if (calm()) { update(scene, 0); draw(scene); return; }
  raf = requestAnimationFrame(frame);
}
function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; }

function frame(t) {
  raf = 0;
  const s = scene;
  if (!s) return;
  if (calm()) { draw(s); return; } // Reduce motion was switched on: this picture stays
  if (!then || t - then >= FRAME - 4) {
    update(s, then ? Math.min(0.1, (t - then) / 1000) : 0);
    draw(s);
    then = t;
  }
  raf = requestAnimationFrame(frame);
}

function update(s, dt) {
  s.t += dt;
  s.rage += ((s.angry ? 1 : 0) - s.rage) * Math.min(1, dt * 2.2);
  s.more = (1 + s.rage * 0.4) * (s.last ? 1.35 : 1);
  s.k = beat(s);
  s.kick = Math.max(0, (s.kick || 0) - dt * 2.4);
  s.def.tick?.(s, dt);
  moveBits(s, dt);
  s.flashes = s.flashes.filter((f) => (f.age += dt) < f.life);
  s.shake = Math.max(0, s.shake - dt * 28);
}

function draw(s) {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 1;
  g.clearRect(0, 0, canvas.width, canvas.height);
  OX = s.shake ? rnd(-s.shake, s.shake) : 0;
  OY = s.shake ? rnd(-s.shake, s.shake) : 0;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  s.def.draw(s);
  for (const f of s.flashes) wash(f.color, f.a * (1 - f.age / f.life));
  g.globalAlpha = 1;
}

/** How hard the music hits right now: 1 on each beat, falling away before the next. */
function beat(s) {
  const p = music.pulse();
  if (p && p.id === s.id) { s.step = p.step; return (1 - p.beat) ** 3; }
  const b = (s.t * s.bpm) / 60;
  s.step = Math.floor(b * 4);
  return (1 - (b % 1)) ** 3;
}

// ================================================================ drawing

/** Draw in page pixels from (x, y), turned by `a`. */
function at(x = 0, y = 0, a = 0, k = 1) {
  const c = Math.cos(a) * S * k;
  const n = Math.sin(a) * S * k;
  g.setTransform(c, n, -n, c, (x + OX) * S, (y + OY) * S);
}
const plain = () => at();

/** A kept picture, `w` wide, its middle on (x, y). `squash` narrows it, for a coin that spins. */
function blit(img, x, y, w, a = 0, alpha = 1, flip = false, squash = 1) {
  if (alpha <= 0.01 || !img) return;
  const h = (w * img.height) / img.width;
  const c = Math.cos(a) * S;
  const n = Math.sin(a) * S;
  const f = (flip ? -1 : 1) * squash;
  g.setTransform(c * f, n * f, -n, c, (x + OX) * S, (y + OY) * S);
  g.globalAlpha = alpha;
  g.drawImage(img, -w / 2, -h / 2, w, h);
  g.globalAlpha = 1;
}

/** A picture drawn once, `w` by `h` page pixels, and kept. */
function sprite(key, w, h, paint) {
  const name = `${key}@${S}`;
  let c = kept.get(name);
  if (!c) {
    c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w * S));
    c.height = Math.max(1, Math.ceil(h * S));
    const x = c.getContext('2d');
    x.scale(S, S);
    x.lineJoin = 'round';
    x.lineCap = 'round';
    paint(x, w, h);
    kept.set(name, c);
  }
  return c;
}

function box(x, l, t, w, h, r) {
  x.beginPath();
  x.moveTo(l + r, t);
  x.arcTo(l + w, t, l + w, t + h, r);
  x.arcTo(l + w, t + h, l, t + h, r);
  x.arcTo(l, t + h, l, t, r);
  x.arcTo(l, t, l + w, t, r);
  x.closePath();
}
/** Fill the path, then outline it in ink. */
function inked(x, fill, width = 2) {
  x.fillStyle = fill;
  x.fill();
  x.lineWidth = width;
  x.strokeStyle = INK;
  x.stroke();
}
/** The same numbers every time, for pictures that should not change from one fight to the next. */
function seeded(n) {
  let s = n;
  return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
}

/** The whole sky, tinted. */
function wash(color, a) {
  if (a < 0.01) return;
  plain();
  g.globalAlpha = a;
  g.fillStyle = color;
  g.fillRect(-40, -40, W + 80, H + 80);
  g.globalAlpha = 1;
}
/** A glow coming in from the edges of the screen. */
function edges(color, a) {
  if (a < 0.01) return;
  plain();
  const f = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.32, W / 2, H / 2, Math.hypot(W, H) * 0.62);
  f.addColorStop(0, `${color}00`);
  f.addColorStop(1, color);
  g.globalAlpha = a;
  g.fillStyle = f;
  g.fillRect(-40, -40, W + 80, H + 80);
  g.globalAlpha = 1;
}
function flash(s, color, a = 0.3, life = 0.45) { s.flashes.push({ color, a, life, age: 0 }); }

const glowArt = (color) => sprite(`glow${color}`, 40, 40, (x) => {
  const f = x.createRadialGradient(20, 20, 0, 20, 20, 20);
  f.addColorStop(0, '#fff');
  f.addColorStop(0.22, color);
  f.addColorStop(0.5, `${color}66`);
  f.addColorStop(1, `${color}00`);
  x.fillStyle = f;
  x.fillRect(0, 0, 40, 40);
});
function lamp(x, y, color, a, r = 20) { blit(glowArt(color), x, y, r * 2, 0, a); }

// ================================================================ things that fly

function add(s, p) {
  const bit = { x: 0, y: 0, vx: 0, vy: 0, ax: 0, ay: 0, r: 0, vr: 0, age: 0, life: 30, size: 20, z: 0, layer: 0, alpha: 1, swayF: 1, phase: rnd(0, TAU), ...p };
  s.bits.push(bit);
  s.sort = true;
  return bit;
}

function moveBits(s, dt) {
  s.bits = s.bits.filter((p) => {
    p.age += dt;
    p.vx += p.ax * dt;
    p.vy += p.ay * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.r += p.vr * dt;
    if (p.age >= p.life) return false;
    const m = p.size * 2 + 60;
    return p.y < H + m && p.y > -m - 300 && p.x > -m - 300 && p.x < W + m + 300;
  });
  if (s.sort) { s.bits.sort((a, b) => a.z - b.z); s.sort = false; }
}

function drawBits(s, layer = 0) {
  for (const p of s.bits) {
    if (p.layer !== layer) continue;
    const swing = p.sway ? Math.sin(p.age * p.swayF + p.phase) * p.sway : 0;
    let a = p.alpha;
    if (p.fadeIn) a *= clamp(p.age / p.fadeIn, 0, 1);
    if (p.fadeOut) a *= clamp((p.life - p.age) / p.fadeOut, 0, 1);
    if (a <= 0.01) continue;
    const turn = p.r + (p.tilt ? Math.cos(p.age * p.swayF + p.phase) * p.tilt : 0);
    if (p.paint) p.paint(s, p, a, swing, turn);
    else blit(p.img, p.x + swing, p.y, p.size, turn, a, p.flip, p.spin ? Math.max(0.14, Math.abs(Math.cos(p.age * p.spin + p.phase))) : 1);
  }
  g.globalAlpha = 1;
}

/** Calls `fn` about `rate` times a second, never quite evenly. */
function every(s, key, rate, dt, fn) {
  if (rate <= 0) return;
  let left = s.timers[key] ?? rnd(0, 1 / rate);
  left -= dt;
  while (left <= 0) { left += rnd(0.55, 1.45) / rate; fn(); }
  s.timers[key] = left;
}

/** A soft puff that grows and goes. */
function puff(s, x, y, color = '#fff6e0', size = rnd(12, 24)) {
  add(s, {
    x, y, vx: rnd(-50, 50), vy: -rnd(20, 70), size, life: rnd(0.8, 1.3), fadeOut: 0.8, z: 6, color,
    paint: (_, p, a) => { plain(); g.globalAlpha = a * 0.75; g.fillStyle = p.color; g.beginPath(); g.arc(p.x, p.y, p.size * (0.6 + p.age), 0, TAU); g.fill(); },
  });
}

/** Little lines of light that fly and fall. */
function sparks(s, x, y, n, { power = 1, colors = ['#fff7c2', '#ffe14a', '#ffb020'], up = true } = {}) {
  for (let k = 0; k < n; k++) {
    const a = up ? rnd(-Math.PI * 0.95, -Math.PI * 0.05) : rnd(0, TAU);
    const v = rnd(90, 280) * power;
    add(s, {
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, ay: 560, life: rnd(0.45, 0.95), fadeOut: 0.35, z: 7, color: any(colors), size: 2,
      paint: (_, p, al) => {
        plain();
        g.globalAlpha = al;
        g.strokeStyle = p.color;
        g.lineWidth = 2.2;
        g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035); g.stroke();
      },
    });
  }
}

/** Bunting along the top of the screen, hanging under the status bar. */
function bunting(s, colors, size = 20) {
  const n = Math.max(6, Math.ceil(W / (size * 1.35)));
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const f = i / n;
    pts.push([-8 + f * (W + 16), TOP - 4 + Math.sin(f * Math.PI) * 22 + Math.sin(s.t * 1.6 + f * 7) * 1.6]);
  }
  plain();
  g.strokeStyle = INK;
  g.lineWidth = 1.6;
  g.beginPath();
  pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y));
  g.stroke();
  for (let i = 0; i < n; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[i + 1];
    const swing = Math.sin(s.t * 2.3 + i * 0.9) * (0.14 + s.rage * 0.2);
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    g.beginPath();
    g.moveTo(x1 + 1.5, y1);
    g.lineTo(x2 - 1.5, y2);
    g.lineTo(mx + Math.sin(swing) * size, my + Math.cos(swing) * size);
    g.closePath();
    g.fillStyle = colors[i % colors.length];
    g.fill();
    g.stroke();
  }
}

// ================================================================ the Block King: his court

/** A guard under his parachute, or falling without it: the painted ones, once their pictures have loaded. */
const guardArt = (falling = false) => {
  const man = prop(falling ? 'march' : 'guard');
  const chute = prop('chute');
  if (!man || (!falling && !chute)) return drawnGuardArt(falling);
  return sprite(falling ? 'guardfall+' : 'guard+', 64, 100, (x) => {
    const mh = falling ? 64 : 42;
    const mw = (mh * man.naturalWidth) / man.naturalHeight;
    if (falling) {
      x.drawImage(man, 32 - mw / 2, 50 - mh / 2, mw, mh);
      return;
    }
    const cw = 60;
    const ch = (cw * chute.naturalHeight) / chute.naturalWidth;
    x.drawImage(chute, 32 - cw / 2, 1, cw, ch);
    x.drawImage(man, 32 - 0.44 * mw, 1 + ch * 0.93, mw, mh);
  });
};
const drawnGuardArt = (falling = false) => sprite(falling ? 'guardfall' : 'guard', 64, 100, (x) => {
  if (!falling) {
    canopy(x);
    x.lineWidth = 1.2;
    x.strokeStyle = INK;
    x.beginPath();
    for (const c of [6, 19, 45, 58]) { x.moveTo(c, 33); x.lineTo(c < 32 ? 27 : 37, 66); }
    x.stroke();
  }
  // Arms up to the cords, or flailing.
  for (const d of [-1, 1]) {
    const hand = falling ? [32 + d * 17, 56] : [32 + d * 5, 64];
    for (const [color, w] of [[INK, 6], ['#e8344a', 3.2]]) {
      x.strokeStyle = color; x.lineWidth = w;
      x.beginPath(); x.moveTo(32 + d * 6, 72); x.lineTo(...hand); x.stroke();
    }
  }
  // Legs and boots.
  for (const d of [-1, 1]) {
    x.strokeStyle = INK; x.lineWidth = 3.2;
    x.beginPath(); x.moveTo(32 + d * 4, 84); x.lineTo(32 + d * (falling ? 8 : 5), 93); x.stroke();
    x.beginPath(); x.ellipse(32 + d * (falling ? 9 : 6), 94, 3.6, 2.4, 0, 0, TAU); x.fillStyle = INK; x.fill();
  }
  // The tunic, with a gold belt.
  box(x, 24, 68, 16, 18, 4); inked(x, '#e8344a', 2);
  x.fillStyle = GOLD; x.fillRect(25, 78, 14, 3);
  // The head, the helmet and its plume.
  x.beginPath(); x.arc(32, 61, 7.5, 0, TAU); inked(x, '#ffd7b0', 2);
  x.fillStyle = INK;
  if (falling) { x.beginPath(); x.arc(32, 64.5, 2, 0, TAU); x.fill(); }
  for (const d of [-1, 1]) { x.beginPath(); x.arc(32 + d * 2.6, 61, 1.1, 0, TAU); x.fill(); }
  x.beginPath(); x.moveTo(32, 59); x.arc(32, 59.5, 8.6, Math.PI, 0); x.closePath(); inked(x, '#dfe6f4', 2);
  x.beginPath(); x.ellipse(32, 48.5, 3, 5, 0, 0, TAU); inked(x, RED, 1.6);
  // The spear.
  x.strokeStyle = '#8a5a2b'; x.lineWidth = 2.2;
  x.beginPath(); x.moveTo(falling ? 52 : 45, 95); x.lineTo(falling ? 58 : 49, 55); x.stroke();
  x.beginPath(); x.moveTo(falling ? 58 : 49, 49); x.lineTo(falling ? 61.5 : 52.5, 57); x.lineTo(falling ? 55 : 46, 56); x.closePath(); inked(x, '#dfe6f4', 1.4);
});

/** A parachute, red and white, with a scalloped edge. */
function canopy(x) {
  x.beginPath();
  x.moveTo(5, 32);
  x.bezierCurveTo(5, 2, 59, 2, 59, 32);
  for (let i = 0; i < 4; i++) { const a = 59 - i * 13.5; x.quadraticCurveTo(a - 6.75, 38, a - 13.5, 32); }
  x.closePath();
  x.save();
  x.clip();
  for (let i = 0; i < 4; i++) { x.fillStyle = i % 2 ? '#fff' : RED; x.fillRect(5 + i * 13.5, 0, 13.5, 40); }
  x.fillStyle = 'rgba(255,255,255,.4)';
  x.beginPath(); x.ellipse(21, 13, 9, 4.5, -0.5, 0, TAU); x.fill();
  x.restore();
  x.lineWidth = 2.4;
  x.strokeStyle = INK;
  x.stroke();
}
const canopyArt = () => prop('chute') || sprite('canopy', 64, 40, canopy);

const crownArt = () => sprite('crown', 30, 24, (x) => {
  x.beginPath();
  x.moveTo(3, 20); x.lineTo(3, 7); x.lineTo(9.5, 12.5); x.lineTo(15, 3); x.lineTo(20.5, 12.5); x.lineTo(27, 7); x.lineTo(27, 20); x.closePath();
  inked(x, GOLD, 2);
  x.fillStyle = RED; x.beginPath(); x.arc(15, 15, 2.6, 0, TAU); x.fill();
  x.fillStyle = 'rgba(255,255,255,.65)'; x.fillRect(6, 16.5, 4, 1.8);
});

function guard(s, y = -110, near = rnd(0, 1)) {
  const z = 0.5 + near * 0.5;
  add(s, { kind: 'guard', img: guardArt(), x: rnd(22, W - 22), y, vy: 30 + z * 32, size: 74 * z, z, alpha: 0.45 + z * 0.55, sway: 10 + z * 12, swayF: rnd(0.8, 1.3), tilt: 0.14, life: 90 });
}
function crown(s, x, y, v = 1) {
  add(s, { img: crownArt(), x, y, vx: rnd(-40, 40) * v, vy: rnd(40, 170) * v, ay: 280, r: rnd(-0.6, 0.6), vr: rnd(-4, 4), size: rnd(18, 30), z: 2, life: 9 });
}

/** Sunbeams turning slowly round a point. */
function rays(cx, cy, n, turn, color) {
  plain();
  g.fillStyle = color;
  g.beginPath();
  const R = Math.hypot(W, H) * 1.2;
  const w = (Math.PI / n) * 0.5;
  for (let i = 0; i < n; i++) {
    const a = turn + (i * TAU) / n;
    g.moveTo(cx, cy);
    g.lineTo(cx + Math.cos(a - w) * R, cy + Math.sin(a - w) * R);
    g.lineTo(cx + Math.cos(a + w) * R, cy + Math.sin(a + w) * R);
    g.closePath();
  }
  g.fill();
}

/** His castle along the bottom, with lit windows and a flag on each tower. */
function castle(s) {
  const top = H - Math.min(92, H * 0.11);
  const towers = [0.08, 0.5, 0.92].map((f) => W * f);
  const high = (x) => towers.some((t) => Math.abs(x - t) < 24);
  plain();
  g.beginPath();
  g.moveTo(-12, H + 12);
  let x = -12;
  let up = false;
  while (x < W + 12) {
    const y = (high(x) ? top - 30 : top) - (up ? 9 : 0);
    const nx = x + (up ? 12 : 9);
    g.lineTo(x, y);
    g.lineTo(nx, y);
    x = nx;
    up = !up;
  }
  g.lineTo(W + 12, H + 12);
  g.closePath();
  g.fillStyle = '#1e0f5c';
  g.fill();
  towers.forEach((t, i) => {
    g.fillStyle = `rgba(255, 210, 90, ${0.7 + 0.3 * s.k})`;
    box(g, t - 5, top - 16, 10, 15, 5);
    g.fill();
    flag(s, t, top - 39, i * 2);
  });
}
function flag(s, x, y, phase) {
  plain();
  g.strokeStyle = INK;
  g.lineWidth = 2;
  g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 26); g.stroke();
  const wave = (k) => Math.sin(s.t * (5 + s.rage * 4) + phase + k * 0.9) * 2 * (k / 6);
  g.beginPath();
  for (let k = 0; k <= 6; k++) g.lineTo(x + k * 4, y - 26 + wave(k));
  for (let k = 6; k >= 0; k--) g.lineTo(x + k * 4, y - 14 + wave(k));
  g.closePath();
  g.fillStyle = RED;
  g.fill();
  g.lineWidth = 1.6;
  g.stroke();
}

const KING = {
  make(s) { for (let k = 0; k < 6; k++) guard(s, rnd(-60, H * 0.85)); },
  tick(s, dt) {
    every(s, 'guard', 0.5 * s.more, dt, () => guard(s));
    if (s.rage > 0.5) every(s, 'crown', 2.4 * s.rage, dt, () => crown(s, rnd(0, W), -30));
  },
  draw(s) {
    rays(W / 2, TOP + H * 0.12, 16, s.t * (0.04 + s.rage * 0.22), `rgba(255, 220, 110, ${0.08 + 0.07 * s.k})`);
    castle(s);
    drawBits(s);
    bunting(s, [RED, GOLD, '#fff', '#a34ffc']);
    edges('#ff2a4a', s.rage * 0.42 * (0.7 + 0.3 * s.k));
  },
  cue: {
    // Each guard that lands on the board came down on a parachute: so do more, behind it.
    champGuards(s, e) { if (e.fresh) for (let k = 0; k < e.fresh.length + 2; k++) guard(s, -100 - k * 80, 1); },
    champBan(s) { for (let k = 0; k < 16; k++) crown(s, rnd(0, W), rnd(-120, -20)); flash(s, '#ffe14a', 0.22); },
    champHail(s) { for (let k = 0; k < 30; k++) crown(s, rnd(0, W), rnd(-200, -20)); flash(s, '#ffe14a', 0.3); s.shake = 5; },
    champStop(s) {
      // The parachutes let go, and down they all go.
      for (const p of s.bits.filter((b) => b.kind === 'guard')) {
        add(s, { img: canopyArt(), x: p.x, y: p.y - p.size * 0.3, vx: rnd(-40, 40), vy: -rnd(50, 110), vr: rnd(-1.4, 1.4), size: p.size, z: p.z, alpha: p.alpha, life: 5, fadeOut: 1.5 });
        Object.assign(p, { kind: 'falling', img: guardArt(true), vy: 40, ay: 720, vr: rnd(-5, 5), sway: 0, tilt: 0 });
      }
      for (let k = 0; k < 18; k++) crown(s, rnd(0, W), rnd(-150, -20));
    },
  },
};

// ================================================================ Rivet: the building site

const STEEL = '#5a3418';

const girderArt = () => sprite('girder', 100, 22, (x) => {
  x.fillStyle = '#b8401c';
  x.fillRect(4, 7, 92, 8);
  box(x, 2, 2, 96, 6, 2); inked(x, '#e8572a', 2);
  box(x, 2, 14, 96, 6, 2); inked(x, '#e8572a', 2);
  x.fillStyle = INK;
  for (let i = 0; i < 6; i++) { x.beginPath(); x.arc(12 + i * 15.2, 11, 1.9, 0, TAU); x.fill(); }
  x.fillStyle = 'rgba(255,255,255,.45)';
  x.fillRect(6, 3.4, 86, 1.6);
});

/** Two rails with zigzag bracing between them, from one point to another. */
function truss(x1, y1, x2, y2, w, step) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const nx = (-(y2 - y1) / len) * (w / 2);
  const ny = ((x2 - x1) / len) * (w / 2);
  g.beginPath();
  g.moveTo(x1 + nx, y1 + ny); g.lineTo(x2 + nx, y2 + ny);
  g.moveTo(x1 - nx, y1 - ny); g.lineTo(x2 - nx, y2 - ny);
  const n = Math.max(1, Math.round(len / step));
  for (let i = 0; i < n; i++) {
    const a = i / n;
    const b = (i + 1) / n;
    const d = i % 2 ? 1 : -1;
    g.moveTo(x1 + (x2 - x1) * a + nx * d, y1 + (y2 - y1) * a + ny * d);
    g.lineTo(x1 + (x2 - x1) * b - nx * d, y1 + (y2 - y1) * b - ny * d);
  }
  g.stroke();
}

/** A tower crane, its arm out over the screen, swinging a girder on its hook. */
function crane(s, side, x0, top, reach, phase) {
  plain();
  g.strokeStyle = STEEL;
  g.lineWidth = 2.2;
  truss(x0, H + 30, x0, top, 15, 17);
  const tail = x0 - side * 46;
  const end = x0 + side * reach;
  truss(tail, top, end, top, 11, 15);
  g.beginPath();
  g.moveTo(x0 - 7, top - 5); g.lineTo(x0, top - 36); g.lineTo(x0 + 7, top - 5);
  g.moveTo(x0, top - 36); g.lineTo(end, top - 5);
  g.moveTo(x0, top - 36); g.lineTo(tail, top - 5);
  g.stroke();
  g.fillStyle = STEEL;
  g.fillRect(Math.min(tail, tail + side * 26), top + 5, 26, 16);
  box(g, x0 - 7 + side * 9, top + 6, 14, 12, 3);
  inked(g, GOLD, 1.6);
  // The trolley rides out and back; the hook swings under it.
  const tx = x0 + side * reach * (0.5 + 0.32 * Math.sin(s.t * 0.21 + phase));
  const L = H * 0.2 + Math.sin(s.t * 0.33 + phase) * H * 0.07;
  const a = Math.sin(s.t * (1.2 + s.rage) + phase) * (0.07 + s.rage * 0.1);
  const hx = tx + Math.sin(a) * L;
  const hy = top + 6 + Math.cos(a) * L;
  plain();
  g.strokeStyle = STEEL;
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(tx, top + 6); g.lineTo(hx, hy);
  const b = a * 0.6;
  g.moveTo(hx, hy); g.lineTo(hx - Math.cos(b) * 32, hy + 9 - Math.sin(b) * 32);
  g.moveTo(hx, hy); g.lineTo(hx + Math.cos(b) * 32, hy + 9 + Math.sin(b) * 32);
  g.stroke();
  g.fillStyle = STEEL;
  g.fillRect(tx - 6, top + 2, 12, 6);
  blit(girderArt(), hx, hy + 13, 86, b);
  // The light on top blinks with the music.
  lamp(x0, top - 38, '#ff3b2f', 0.3 + 0.7 * s.k, 16);
}

/** Unfinished buildings, far off: just their steel. */
function frames() {
  plain();
  g.strokeStyle = 'rgba(160, 80, 10, .28)';
  g.lineWidth = 3;
  g.beginPath();
  for (const [l, w, h] of [[0.05, 0.24, 0.42], [0.4, 0.3, 0.56], [0.78, 0.22, 0.34]]) {
    const x0 = W * l;
    const x1 = x0 + W * w;
    const y0 = H - H * h;
    for (let k = 0; k <= 4; k++) { const x = x0 + ((x1 - x0) * k) / 4; g.moveTo(x, H); g.lineTo(x, y0); }
    for (let y = H; y >= y0 - 1; y -= 30) { g.moveTo(x0, y); g.lineTo(x1, y); }
  }
  g.stroke();
}

/** Yellow and black stripes along the bottom, creeping along. */
function hazard(s, h = 13) {
  plain();
  const y = H - h;
  g.fillStyle = '#ffd21f';
  g.fillRect(0, y, W, h);
  g.fillStyle = '#1d1a2e';
  const off = (s.t * (24 + s.rage * 60)) % 28;
  g.beginPath();
  for (let x = -56 + off; x < W + 28; x += 28) { g.moveTo(x, H); g.lineTo(x + 14, H); g.lineTo(x + 14 + h, y); g.lineTo(x + h, y); g.closePath(); }
  g.fill();
  g.fillStyle = INK;
  g.fillRect(0, y - 2, W, 2);
}

function wreckingBall(s) {
  const p = (s.t - s.wreck.t0) / 1.7;
  if (p >= 1) { s.wreck = null; return; }
  const L = H * 0.52;
  const a = s.wreck.dir * (-1.25 + 2.5 * (0.5 - Math.cos(p * Math.PI) / 2));
  const bx = W / 2 + Math.sin(a) * L;
  const by = -60 + Math.cos(a) * L;
  plain();
  g.strokeStyle = INK;
  g.lineWidth = 4;
  g.setLineDash([7, 5]);
  g.beginPath(); g.moveTo(W / 2, -60); g.lineTo(bx, by); g.stroke();
  g.setLineDash([]);
  g.beginPath(); g.arc(bx, by, 34, 0, TAU); inked(g, '#3b3548', 3);
  g.fillStyle = 'rgba(255,255,255,.28)';
  g.beginPath(); g.arc(bx - 11, by - 11, 10, 0, TAU); g.fill();
}

function beam(s, y = -40) {
  add(s, { img: girderArt(), x: rnd(0, W), y, vy: rnd(70, 120), ay: 60, r: rnd(-0.4, 0.4), vr: rnd(-0.9, 0.9), size: rnd(60, 96), z: rnd(0, 1), alpha: 0.92, life: 30 });
}
const weld = (s) => sparks(s, Math.random() < 0.5 ? rnd(8, W * 0.22) : rnd(W * 0.78, W - 8), rnd(H * 0.2, H * 0.85), 12);

const RIVET = {
  make(s) { beam(s, rnd(0, H * 0.4)); beam(s, rnd(H * 0.3, H * 0.7)); },
  tick(s, dt) {
    every(s, 'beam', 0.25 * s.more, dt, () => beam(s));
    every(s, 'weld', 0.8 * s.more, dt, () => weld(s));
  },
  draw(s) {
    frames();
    crane(s, -1, W * 0.1, TOP + H * 0.1, W * 0.66, 0);
    crane(s, 1, W * 0.9, TOP + H * 0.2, W * 0.6, 2.1);
    drawBits(s);
    if (s.wreck) wreckingBall(s);
    hazard(s);
    if (s.rage > 0.05) {
      // The night shift: warning lights turning at the top corners.
      for (const [x, ph] of [[14, 0], [W - 14, Math.PI]]) {
        const a = s.t * 4 + ph;
        plain();
        g.globalAlpha = s.rage * 0.22;
        g.fillStyle = '#ffb020';
        g.beginPath(); g.moveTo(x, TOP + 14); g.arc(x, TOP + 14, H * 0.7, a - 0.2, a + 0.2); g.closePath(); g.fill();
        g.globalAlpha = 1;
        lamp(x, TOP + 14, '#ff8a00', s.rage, 18);
      }
    }
  },
  cue: {
    champRise(s) { s.shake = 7; for (let k = 0; k < 12; k++) puff(s, rnd(0, W), H - 8); beam(s); beam(s); },
    champSay(s, e) { if (e.move === 'wreck') s.wreck = { t0: s.t, dir: any([-1, 1]) }; },
    champHook(s) { beam(s); },
    champCoffee(s) { for (let k = 0; k < 6; k++) puff(s, rnd(W * 0.2, W * 0.8), H * 0.9, '#ffffff', rnd(8, 14)); },
    champStop(s) { for (let k = 0; k < 6; k++) sparks(s, rnd(W * 0.1, W * 0.9), rnd(H * 0.1, H * 0.7), 22, { power: 1.6, up: false }); },
  },
};

// ================================================================ Sprinkles: the bakery

const SPRINKLES = ['#ff4f6d', '#ffd23a', '#3fc8ff', '#5fdc6a', '#ffffff', '#a36bff', '#ff8a3d'];
const sprinkleArt = (c) => sprite(`spr${c}`, 16, 7, (x) => { box(x, 1, 1, 14, 5, 2.5); inked(x, c, 1.3); });

const donutArt = (k) => sprite(`donut${k}`, 120, 120, (x) => {
  x.beginPath(); x.arc(60, 62, 55, 0, TAU); x.moveTo(77, 62); x.arc(60, 62, 17, 0, TAU, true);
  inked(x, '#eda55a', 3);
  x.beginPath();
  for (let i = 0; i <= 60; i++) {
    const a = (i / 60) * TAU;
    const r = 47 + Math.sin(a * 7) * 4 + Math.sin(a * 3 + 1) * 2;
    x[i ? 'lineTo' : 'moveTo'](60 + Math.cos(a) * r, 58 + Math.sin(a) * r);
  }
  x.closePath();
  x.moveTo(83, 58); x.arc(60, 58, 23, 0, TAU, true);
  inked(x, ['#ff6fb5', '#7a4128', '#9a6cf0'][k], 2.5);
  const r = seeded(k * 99 + 7);
  for (let i = 0; i < 16; i++) {
    const a = r() * TAU;
    const d = 30 + r() * 12;
    x.save();
    x.translate(60 + Math.cos(a) * d, 58 + Math.sin(a) * d);
    x.rotate(r() * TAU);
    box(x, -4.5, -1.5, 9, 3, 1.5);
    x.fillStyle = SPRINKLES[Math.floor(r() * SPRINKLES.length)];
    x.fill();
    x.restore();
  }
  x.strokeStyle = 'rgba(255,255,255,.6)';
  x.lineWidth = 4;
  x.beginPath(); x.arc(60, 58, 38, -2.6, -1.9); x.stroke();
});

const mouseArt = () => sprite('mouse', 50, 30, (x) => {
  x.beginPath(); x.ellipse(21, 18, 17, 10, 0, 0, TAU); inked(x, '#b9804f', 2);
  x.beginPath(); x.moveTo(32, 11); x.quadraticCurveTo(46, 15, 47, 20); x.quadraticCurveTo(40, 26, 31, 24); x.closePath(); inked(x, '#b9804f', 2);
  x.beginPath(); x.arc(31, 8, 6.5, 0, TAU); inked(x, '#b9804f', 2);
  x.fillStyle = '#ffb3c8';
  x.beginPath(); x.arc(31, 8, 3.4, 0, TAU); x.fill();
  x.beginPath(); x.arc(47, 19.5, 2.2, 0, TAU); x.fill();
  x.fillStyle = INK;
  x.beginPath(); x.arc(38.5, 15.5, 1.6, 0, TAU); x.fill();
});

const crumbArt = () => sprite('crumb', 12, 12, (x) => {
  x.beginPath(); x.moveTo(2, 5); x.lineTo(6, 1.5); x.lineTo(10.5, 4); x.lineTo(9.5, 9.5); x.lineTo(4, 10.5); x.closePath();
  inked(x, '#d08c4a', 1.4);
});

function sprinkle(s, y = -12, fast = 1) {
  add(s, {
    img: sprinkleArt(any(SPRINKLES)), x: rnd(0, W), y, vy: rnd(50, 95) * s.more * fast, vx: rnd(-12, 12), r: rnd(0, TAU), vr: rnd(-3, 3) * (1 + 2 * s.rage),
    size: 12, life: 40, sway: 6, swayF: rnd(1, 2), z: rnd(0, 1),
  });
}
function crumbs(s, x, y, n) {
  for (let k = 0; k < n; k++) add(s, { img: crumbArt(), x, y, vx: rnd(-160, 160), vy: rnd(-260, -60), ay: 620, r: rnd(0, TAU), vr: rnd(-8, 8), size: rnd(7, 12), life: 3, z: 3 });
}
/** A mouse runs along the bottom of the screen, tail and all. */
function scurry(s) {
  const right = Math.random() < 0.5;
  add(s, {
    kind: 'mouse', x: right ? -40 : W + 40, y: H - rnd(16, 26), vx: (right ? 1 : -1) * rnd(150, 210) * (1 + s.rage * 0.8), size: 42, life: 14, z: 5, layer: 1,
    paint: (_, p, a) => {
      const dir = Math.sign(p.vx);
      const bob = Math.abs(Math.sin(p.age * 24)) * 3;
      plain();
      g.globalAlpha = a;
      g.strokeStyle = '#ff9bbf';
      g.lineWidth = 2.4;
      g.beginPath();
      g.moveTo(p.x - dir * 14, p.y + 2 - bob);
      g.quadraticCurveTo(p.x - dir * 30, p.y - 12 + Math.sin(p.age * 20) * 5, p.x - dir * 40, p.y - 4);
      g.stroke();
      blit(mouseArt(), p.x, p.y - bob, p.size, 0, a, dir < 0);
    },
  });
}

/** Pink frosting along the top, dripping. */
function frosting(s) {
  const base = TOP + 12;
  const n = Math.max(5, Math.round(W / 46));
  plain();
  g.beginPath();
  g.moveTo(-6, -6);
  g.lineTo(-6, base);
  for (let i = 0; i < n; i++) {
    const x0 = (i / n) * W;
    const x1 = ((i + 1) / n) * W;
    const mid = (x0 + x1) / 2;
    const w = (x1 - x0) * 0.24;
    const len = 10 + (Math.sin(i * 12.9898) * 0.5 + 0.5) * 30 + Math.sin(s.t * 0.8 + i) * 5 + s.k * 2;
    g.lineTo(mid - w * 1.7, base);
    g.bezierCurveTo(mid - w, base, mid - w, base + len, mid, base + len);
    g.bezierCurveTo(mid + w, base + len, mid + w, base, mid + w * 1.7, base);
  }
  g.lineTo(W + 6, base);
  g.lineTo(W + 6, -6);
  g.closePath();
  inked(g, '#ff5fa8', 2.5);
  g.strokeStyle = 'rgba(255,255,255,.55)';
  g.lineWidth = 3;
  g.beginPath(); g.moveTo(10, base - 5); g.lineTo(W * 0.3, base - 5); g.stroke();
  const r = seeded(5);
  for (let i = 0; i < Math.round(W / 22); i++) {
    at(r() * W, TOP * 0.3 + r() * (base - TOP * 0.3 - 4), r() * TAU);
    box(g, -4, -1.4, 8, 2.8, 1.4);
    g.fillStyle = SPRINKLES[Math.floor(r() * SPRINKLES.length)];
    g.fill();
  }
}

/** A row of donuts peeking up from the bottom, bouncing to the music. */
function donuts(s) {
  const n = W > 500 ? 5 : 4;
  const size = Math.min(150, (W / n) * 1.25);
  for (let i = 0; i < n; i++) {
    const x = (W * (i + 0.5)) / n;
    const hop = (i % 2 === s.step % 8 >> 2 ? s.k : 0) * 6;
    blit(donutArt(i % 3), x, H - size * 0.06 - hop, size, Math.sin(s.t * 0.5 + i) * 0.08);
  }
}

const MOUSE = {
  make(s) { for (let k = 0; k < 34; k++) sprinkle(s, rnd(-20, H)); },
  tick(s, dt) {
    every(s, 'sprinkle', 12 * s.more, dt, () => sprinkle(s));
    every(s, 'mouse', 0.15 + s.rage * 0.6, dt, () => scurry(s));
  },
  draw(s) {
    drawBits(s);
    donuts(s);
    drawBits(s, 1);
    frosting(s);
    edges('#ff2d8a', s.rage * 0.3 * (0.7 + 0.3 * s.k));
  },
  cue: {
    champEat(s) { crumbs(s, rnd(W * 0.15, W * 0.85), TOP + rnd(60, 140), 16); scurry(s); },
    champDoor(s) { scurry(s); },
    champSteal(s) { scurry(s); scurry(s); },
    champStop(s) { for (let k = 0; k < 60; k++) sprinkle(s, rnd(-H * 0.3, 0), 2.4); },
  },
};

// ================================================================ Sweetheart: the love parlor

const balloonArt = (c) => sprite(`bal${c}`, 48, 52, (x) => {
  heart(x, 24, 24, 20);
  inked(x, c, 2.4);
  x.fillStyle = 'rgba(255,255,255,.55)';
  x.beginPath(); x.ellipse(14.5, 15, 5, 3, -0.7, 0, TAU); x.fill();
  x.beginPath(); x.moveTo(20.5, 49); x.lineTo(27.5, 49); x.lineTo(24, 43); x.closePath(); inked(x, c, 1.5);
});
const brokenArt = () => sprite('broken', 52, 50, (x) => {
  const zig = [[26, 4], [22, 14], [29, 22], [22, 31], [27, 40], [26, 48]];
  for (const d of [-1, 1]) {
    x.save();
    x.translate(d * 3, d * 1.2);
    x.beginPath();
    x.moveTo(d < 0 ? -6 : 58, -6);
    zig.forEach(([a, b]) => x.lineTo(a, b));
    x.lineTo(d < 0 ? -6 : 58, 56);
    x.closePath();
    x.clip();
    heart(x, 26, 24, 20);
    inked(x, '#c94a8a', 2.4);
    x.beginPath(); zig.forEach(([a, b], i) => x[i ? 'lineTo' : 'moveTo'](a, b)); x.stroke();
    x.restore();
  }
});
const tearArt = () => sprite('tear', 16, 22, (x) => {
  x.beginPath();
  x.moveTo(8, 1);
  x.bezierCurveTo(14, 9, 15, 12, 15, 14.5);
  x.arc(8, 14.5, 7, 0, Math.PI);
  x.bezierCurveTo(1, 12, 2, 9, 8, 1);
  x.closePath();
  inked(x, '#7fd0ff', 1.6);
  x.fillStyle = 'rgba(255,255,255,.7)';
  x.beginPath(); x.ellipse(5.5, 14, 1.6, 2.6, 0.3, 0, TAU); x.fill();
});
const miniHeartArt = (c) => sprite(`mh${c}`, 26, 26, (x) => { heart(x, 13, 13, 10.5); inked(x, c, 1.8); });
const LOVE = ['#fb3b50', '#ff7ac0', '#ffffff', '#c8a2ff', '#ff4fa3'];

function balloon(s, y = H + 50) {
  const c = any(LOVE);
  add(s, {
    kind: 'balloon', img: balloonArt(c), color: c, x: rnd(18, W - 18), y, vy: -rnd(26, 44) * s.more, size: rnd(30, 46), sway: 10, swayF: rnd(0.7, 1.1), tilt: 0.12, life: 80, z: rnd(0, 1),
    paint: (_, p, a, swing, turn) => {
      const bx = p.x + swing;
      const by = p.y + p.size * 0.52;
      plain();
      g.globalAlpha = a * 0.8;
      g.strokeStyle = INK;
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(bx, by);
      g.quadraticCurveTo(bx + Math.sin(p.age * 2 + p.phase) * 8, by + 18, bx - swing * 0.4, by + 38);
      g.stroke();
      blit(p.img, bx, p.y, p.size, turn, a);
    },
  });
}
function heartsOut(s, x, y, n, power = 1) {
  for (let k = 0; k < n; k++) {
    const a = rnd(-Math.PI * 0.9, -Math.PI * 0.1);
    const v = rnd(120, 320) * power;
    add(s, { img: miniHeartArt(any(LOVE)), x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, ay: 300, r: rnd(-0.4, 0.4), vr: rnd(-3, 3), size: rnd(14, 24), life: 3, fadeOut: 0.8, z: 5 });
  }
}

const SWEETHEART = {
  make(s) {
    for (let k = 0; k < 8; k++) balloon(s, rnd(H * 0.1, H));
    const r = seeded(21);
    s.glints = Array.from({ length: 14 }, () => [r() * W, TOP + r() * (H - TOP), 4 + r() * 6, r() * TAU]);
  },
  tick(s, dt) {
    if (s.rage < 0.5) every(s, 'balloon', 0.75 * s.more, dt, () => balloon(s));
    else {
      every(s, 'broken', 0.9, dt, () => add(s, { img: brokenArt(), x: rnd(20, W - 20), y: -40, vy: rnd(40, 70), r: rnd(-0.3, 0.3), vr: rnd(-0.8, 0.8), size: rnd(30, 44), sway: 8, swayF: 1, life: 40, z: rnd(0, 1) }));
      every(s, 'tear', 5, dt, () => add(s, { img: tearArt(), x: rnd(0, W), y: -20, vy: rnd(170, 260), size: rnd(9, 14), life: 10, z: 2, alpha: 0.85 }));
    }
  },
  draw(s) {
    // A big heart behind everything, beating with the music.
    const r = W * 0.5 * (1 + 0.05 * s.k + 0.1 * s.kick);
    plain();
    heart(g, W / 2, H * 0.43, r);
    g.fillStyle = 'rgba(255,255,255,.1)';
    g.fill();
    g.lineWidth = 9;
    g.strokeStyle = `rgba(255,255,255,${0.16 + 0.22 * s.k + 0.3 * s.kick})`;
    g.stroke();
    heart(g, W / 2, H * 0.43, r * 0.72);
    g.lineWidth = 5;
    g.strokeStyle = 'rgba(255,255,255,.12)';
    g.stroke();
    g.fillStyle = '#fff';
    for (const [x, y, size, ph] of s.glints) {
      g.globalAlpha = Math.max(0, Math.sin(s.t * 1.8 + ph)) ** 2 * 0.9;
      sparkle(g, x, y, size, 0);
    }
    g.globalAlpha = 1;
    drawBits(s);
    wash('#4b2aa8', s.rage * 0.3); // heartache: everything goes blue
  },
  cue: {
    champBeat(s, e) { if (e.beat) s.kick = 1; },
    champLove(s) { heartsOut(s, W / 2, H * 0.86, 18); },
    champHold(s) { s.kick = 0.7; },
    champStop(s) {
      for (const p of s.bits.filter((b) => b.kind === 'balloon')) { heartsOut(s, p.x, p.y, 4, 0.6); p.life = 0; }
      heartsOut(s, W / 2, H * 0.9, 24, 1.3);
      s.angry = false;
    },
  },
};

// ================================================================ Stoplight: the city at rush hour

const ROAD = 40;
const LIGHTS = ['#33d17a', '#ffd21f', '#ff3b4f'];

const carArt = (c) => sprite(`car${c}`, 60, 34, (x) => {
  x.beginPath(); x.moveTo(14, 15); x.lineTo(20, 4); x.lineTo(40, 4); x.lineTo(47, 15); x.closePath(); inked(x, c, 2);
  x.fillStyle = '#c9f0ff';
  x.beginPath(); x.moveTo(19, 14); x.lineTo(22.5, 7.5); x.lineTo(29, 7.5); x.lineTo(29, 14); x.closePath(); x.fill();
  x.beginPath(); x.moveTo(32, 14); x.lineTo(32, 7.5); x.lineTo(38.5, 7.5); x.lineTo(42.5, 14); x.closePath(); x.fill();
  box(x, 3, 14, 54, 12, 5); inked(x, c, 2);
  x.fillStyle = '#fff3a0'; x.beginPath(); x.arc(54, 19, 2.6, 0, TAU); x.fill();
  x.fillStyle = RED; x.fillRect(3.8, 17, 3, 4);
  for (const wx of [16, 44]) {
    x.beginPath(); x.arc(wx, 27, 5.5, 0, TAU); inked(x, '#2b2d42', 2);
    x.fillStyle = '#c9cfe0'; x.beginPath(); x.arc(wx, 27, 2.2, 0, TAU); x.fill();
  }
});

/** The skyline, far and near, with its windows lit. Made for the size of the screen. */
function city() {
  const high = Math.min(170, H * 0.22);
  const img = sprite(`city${Math.round(W)}x${Math.round(high)}`, W, high, (x) => {
    const r = seeded(11);
    x.fillStyle = '#5a64dc';
    for (let l = -10; l < W;) { const w = 26 + r() * 34; const h = high * (0.4 + r() * 0.55); x.fillRect(l, high - h, w, h); l += w + 2; }
    for (let l = -6; l < W;) {
      const w = 30 + r() * 40;
      const h = high * (0.25 + r() * 0.45);
      x.fillStyle = '#2b2f8f';
      x.fillRect(l, high - h, w, h);
      x.fillStyle = 'rgba(255, 224, 102, .85)';
      for (let wy = high - h + 8; wy < high - 8; wy += 12) for (let wx = l + 6; wx < l + w - 8; wx += 10) if (r() < 0.45) x.fillRect(wx, wy, 5, 6);
      l += w + 3;
    }
  });
  blit(img, W / 2, H - ROAD - high / 2, W);
}

function road(s) {
  plain();
  g.fillStyle = '#2a2c55';
  g.fillRect(-10, H - ROAD, W + 20, ROAD + 10);
  g.fillStyle = '#c9cfe0';
  g.fillRect(-10, H - ROAD, W + 20, 3);
  g.fillStyle = '#ffd21f';
  const off = (s.t * (90 + s.rage * 120)) % 36;
  for (let x = -36 + off; x < W + 36; x += 36) g.fillRect(x, H - ROAD / 2 - 1.5, 18, 3);
}

/** The light that runs the city: green, then yellow, then red, with the bars of the music. */
function lightNow(s) {
  if (s.green) return 0;
  if (s.redUntil > s.t) return 2;
  const bar = Math.floor(s.step / (s.rage > 0.5 ? 8 : 16)) % 4;
  return [0, 0, 1, 2][bar];
}
function signal(s, lit) {
  const x = W - 26;
  const top = H - ROAD - Math.min(170, H * 0.22) - 30;
  plain();
  g.fillStyle = '#3b3f6b';
  g.fillRect(x - 2.5, top + 50, 5, H - ROAD - top - 50);
  box(g, x - 13, top - 18, 26, 70, 8);
  inked(g, '#ffd21f', 2.4);
  [2, 1, 0].forEach((k, i) => {
    const y = top - 4 + i * 21;
    g.beginPath(); g.arc(x, y, 8, 0, TAU);
    g.fillStyle = k === lit ? LIGHTS[k] : '#3b3f6b';
    g.fill();
    g.lineWidth = 1.6; g.strokeStyle = INK; g.stroke();
    if (k === lit) lamp(x, y, LIGHTS[k], 0.75 + 0.25 * s.k, 26);
  });
}

function car(s, fast = 1) {
  const lane = Math.random() < 0.5 ? 0 : 1;
  const dir = lane ? -1 : 1;
  add(s, {
    kind: 'car', img: carArt(any(['#fb3b50', '#ffc41c', '#30c552', '#2f9dff', '#ffffff', '#a34ffc'])), x: dir > 0 ? -50 : W + 50, y: H - (lane ? 12 : 27),
    vx: dir * rnd(110, 190) * (1 + s.rage) * fast, size: 46, flip: dir < 0, z: lane ? 4 : 3, life: 20, layer: 1,
  });
}
function streak(s) {
  const dir = Math.random() < 0.5 ? 1 : -1;
  const len = rnd(120, 240);
  add(s, {
    x: dir > 0 ? -len : W + len, y: rnd(TOP + 40, H * 0.72), vx: dir * rnd(420, 720) * (1 + s.rage * 0.6), size: len, life: 4, color: dir > 0 ? '#fff6c2' : '#ff6b7a', alpha: 0.5,
    paint: (_, p, a) => {
      plain();
      const tail = p.x - Math.sign(p.vx) * p.size;
      const f = g.createLinearGradient(tail, 0, p.x, 0);
      f.addColorStop(0, `${p.color}00`);
      f.addColorStop(1, p.color);
      g.globalAlpha = a;
      g.strokeStyle = f;
      g.lineWidth = 3;
      g.beginPath(); g.moveTo(tail, p.y); g.lineTo(p.x, p.y); g.stroke();
    },
  });
}

const STOPLIGHT = {
  make(s) { s.redUntil = 0; for (let k = 0; k < 3; k++) car(s); for (const p of s.bits) p.x = rnd(0, W); },
  tick(s, dt) {
    const lit = lightNow(s);
    // Red: the cars wait. The sky's streaks never do.
    every(s, 'car', lit === 2 ? 0 : (0.6 + s.rage * 1.5) * s.more, dt, () => car(s));
    every(s, 'streak', (1.4 + s.rage * 3) * s.more, dt, () => streak(s));
  },
  draw(s) {
    const lit = lightNow(s);
    wash(LIGHTS[lit], 0.09 + 0.05 * s.k);
    drawBits(s);
    city();
    road(s);
    drawBits(s, 1);
    signal(s, lit);
  },
  cue: {
    champLights(s) { s.redUntil = s.t + 1.4; flash(s, '#ff3b4f', 0.18); },
    champTraffic(s) { for (let k = 0; k < 3; k++) car(s, 1.4); },
    champToll(s) { flash(s, '#ffd21f', 0.15); },
    champStop(s) { s.green = true; for (const p of s.bits) if (p.kind === 'car') p.vx *= 3; },
  },
};

// ================================================================ Spark & Splash: one sky, two sides

const emberArt = () => sprite('ember', 18, 18, (x) => {
  const f = x.createRadialGradient(9, 9, 0, 9, 9, 9);
  f.addColorStop(0, '#fffbe0'); f.addColorStop(0.35, '#ffd23a'); f.addColorStop(1, 'rgba(255,120,30,0)');
  x.fillStyle = f;
  x.fillRect(0, 0, 18, 18);
});
const bubbleArt = () => sprite('bubble', 24, 24, (x) => {
  x.beginPath(); x.arc(12, 12, 10, 0, TAU);
  x.fillStyle = 'rgba(255,255,255,.18)'; x.fill();
  x.lineWidth = 2; x.strokeStyle = 'rgba(255,255,255,.9)'; x.stroke();
  x.fillStyle = '#fff'; x.beginPath(); x.ellipse(8, 8, 2.6, 1.6, -0.7, 0, TAU); x.fill();
});

/** Where the line between the two sides is, at height y. */
function divide(s, y) {
  const amp = 13 + s.rage * 6 * Math.sin(s.t * 18);
  const t = (((y + s.t * 46) % 44) + 44) % 44 / 44;
  return W / 2 + s.lean * W * 0.09 + amp * (t < 0.5 ? t * 4 - 1 : 3 - t * 4);
}
function halves(s) {
  const ys = [];
  for (let y = -44; y <= H + 44; y += 11) ys.push(y);
  plain();
  const left = g.createLinearGradient(0, 0, 0, H);
  left.addColorStop(0, '#ffb347'); left.addColorStop(0.5, '#ff4d3d'); left.addColorStop(1, '#c81e45');
  const right = g.createLinearGradient(0, 0, 0, H);
  right.addColorStop(0, '#7fe0ff'); right.addColorStop(0.5, '#3d8bff'); right.addColorStop(1, '#2742c9');
  for (const [side, fill] of [[-1, left], [1, right]]) {
    g.beginPath();
    g.moveTo(side < 0 ? -10 : W + 10, -50);
    for (const y of ys) g.lineTo(divide(s, y), y);
    g.lineTo(side < 0 ? -10 : W + 10, H + 50);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
    // The side whose turn it is shines with the beat.
    const mine = s.turn === (side < 0 ? 'spark' : 'splash');
    if (mine) { g.fillStyle = `rgba(255,255,255,${0.1 * s.k})`; g.fill(); }
  }
  g.beginPath();
  ys.forEach((y, i) => g[i ? 'lineTo' : 'moveTo'](divide(s, y), y));
  g.strokeStyle = INK; g.lineWidth = 8; g.stroke();
  g.strokeStyle = '#fff'; g.lineWidth = 3.5; g.stroke();
}

function splat(s, x, y, color) {
  const r = seeded(Math.floor(rnd(1, 9999)));
  const blobs = Array.from({ length: 7 }, () => [rnd(-1, 1), rnd(-1, 1), 0.25 + r() * 0.35]);
  add(s, {
    x, y, size: rnd(30, 52), life: 3.2, fadeOut: 1.2, z: 1, color, blobs,
    paint: (_, p, a) => {
      plain();
      g.globalAlpha = a * 0.85;
      g.fillStyle = p.color;
      const grow = Math.min(1, p.age * 8);
      g.beginPath(); g.arc(p.x, p.y, p.size * 0.5 * grow, 0, TAU); g.fill();
      for (const [dx, dy, k] of p.blobs) { g.beginPath(); g.arc(p.x + dx * p.size * 0.75 * grow, p.y + dy * p.size * 0.75 * grow, p.size * k * 0.5, 0, TAU); g.fill(); }
    },
  });
}

function bolt(s) {
  const pts = [];
  for (let y = -10; y <= H + 10; y += 26) pts.push([divide(s, y) + rnd(-18, 18), y]);
  add(s, {
    x: 0, y: 0, size: 1, life: 0.28, z: 9, pts,
    paint: (_, p, a) => {
      plain();
      g.globalAlpha = a;
      g.beginPath();
      p.pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y));
      g.strokeStyle = '#c77dff'; g.lineWidth = 8; g.stroke();
      g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke();
    },
  });
}

const TWINS = {
  make(s) {
    s.lean = 0;
    s.want = 0;
    s.turn = null;
    for (let k = 0; k < 16; k++) { TWINS.ember(s, rnd(0, H)); TWINS.bubble(s, rnd(0, H)); }
  },
  ember(s, y = H + 10) {
    add(s, { img: emberArt(), x: rnd(0, divide(s, y) - 12), y, vy: -rnd(40, 95) * s.more, size: rnd(10, 18), sway: 8, swayF: rnd(2, 4), life: 30, z: rnd(0, 1), alpha: 0.9 });
  },
  bubble(s, y = H + 10) {
    add(s, { img: bubbleArt(), x: rnd(divide(s, y) + 12, W), y, vy: -rnd(30, 70) * s.more, size: rnd(10, 22), sway: 10, swayF: rnd(1, 2), life: 40, z: rnd(0, 1), alpha: 0.85 });
  },
  tick(s, dt) {
    s.lean += (s.want - s.lean) * Math.min(1, dt * 3);
    every(s, 'ember', (8 + s.rage * 8) * s.more, dt, () => TWINS.ember(s));
    every(s, 'bubble', (6 + s.rage * 6) * s.more, dt, () => TWINS.bubble(s));
    if (s.rage > 0.5) every(s, 'bolt', 1.3, dt, () => bolt(s));
  },
  draw(s) {
    halves(s);
    drawBits(s);
    wash('#9b4dff', s.rage * 0.18 * (0.6 + 0.4 * s.k)); // teaming up: the two sides go purple together
  },
  cue: {
    champTurn(s, e) { s.turn = e.turn; s.want = e.turn === 'spark' ? 1 : -1; },
    champPaint(s) {
      for (let k = 0; k < 4; k++) {
        splat(s, rnd(W * 0.55, W - 10), rnd(TOP + 30, H - 30), '#ff4d3d');
        splat(s, rnd(10, W * 0.45), rnd(TOP + 30, H - 30), '#3d8bff');
      }
    },
    champStop(s) { s.want = 0; s.turn = null; for (let k = 0; k < 4; k++) bolt(s); },
  },
};

// ================================================================ Mochi: a sunny room with a cat in it

const PAW = '#3f6b3a';
const pawArt = () => sprite('paw', 22, 22, (x) => {
  x.fillStyle = PAW;
  x.beginPath(); x.ellipse(11, 14.5, 6, 5, 0, 0, TAU); x.fill();
  for (const [a, b] of [[4.2, 8], [8.2, 4.2], [13.8, 4.2], [17.8, 8]]) { x.beginPath(); x.arc(a, b, 2.5, 0, TAU); x.fill(); }
});
const yarnArt = (c) => sprite(`yarn${c}`, 44, 44, (x) => {
  x.beginPath(); x.arc(22, 22, 19, 0, TAU); inked(x, c, 2.4);
  x.save();
  x.beginPath(); x.arc(22, 22, 19, 0, TAU); x.clip();
  x.strokeStyle = 'rgba(20,24,74,.35)';
  x.lineWidth = 1.6;
  for (let k = -3; k <= 3; k++) { x.beginPath(); x.ellipse(22 + k * 6, 22, 6, 24, 0.5, 0, TAU); x.stroke(); }
  for (let k = -2; k <= 2; k++) { x.beginPath(); x.ellipse(22, 22 + k * 7, 26, 5, -0.3, 0, TAU); x.stroke(); }
  x.restore();
  x.fillStyle = 'rgba(255,255,255,.5)';
  x.beginPath(); x.ellipse(15, 14, 5, 3, -0.7, 0, TAU); x.fill();
});
const bigPawArt = () => sprite('bigpaw', 120, 110, (x) => {
  // An arm from the right edge, and the paw on the end of it.
  box(x, 50, 36, 80, 40, 20); inked(x, CREAM, 3);
  x.beginPath(); x.ellipse(46, 56, 34, 30, 0, 0, TAU); inked(x, CREAM, 3);
  x.fillStyle = '#ffb36b';
  x.beginPath(); x.ellipse(84, 44, 16, 8, 0.2, 0, TAU); x.fill();
  x.fillStyle = '#ffb3c8';
  x.beginPath(); x.ellipse(44, 64, 13, 11, 0, 0, TAU); x.fill();
  for (const [a, b] of [[22, 48], [28, 33], [41, 27], [55, 31]]) { x.beginPath(); x.arc(a, b, 5.5, 0, TAU); x.fill(); }
});
const YARN = ['#ff7ac0', '#5fb8ff', '#ffd23a', '#a36bff'];

function walker(s) {
  const fromLeft = Math.random() < 0.5;
  const zoom = s.rage > 0.5;
  s.walkers.push({
    x: fromLeft ? -20 : W + 20, y: rnd(TOP + 40, H * 0.92), a: (fromLeft ? 0 : Math.PI) + rnd(-0.35, 0.35),
    v: (zoom ? rnd(260, 380) : rnd(55, 80)), side: 1, next: 0, every: zoom ? 0.09 : 0.36, turn: rnd(-0.4, 0.4), zoom,
  });
}
function walk(s, dt) {
  s.walkers = s.walkers.filter((w) => {
    w.a += Math.sin(s.t * (w.zoom ? 6 : 0.9) + w.turn * 10) * dt * (w.zoom ? 3 : 0.5);
    w.x += Math.cos(w.a) * w.v * dt;
    w.y += Math.sin(w.a) * w.v * dt;
    w.next -= dt;
    if (w.next <= 0) {
      w.next += w.every;
      w.side = -w.side;
      const nx = -Math.sin(w.a) * 7 * w.side;
      const ny = Math.cos(w.a) * 7 * w.side;
      add(s, { img: pawArt(), x: w.x + nx, y: w.y + ny, r: w.a + Math.PI / 2, size: 16, life: w.zoom ? 1.6 : 3.4, fadeOut: 1.2, fadeIn: 0.08, alpha: 0.32, z: 0 });
    }
    return w.x > -60 && w.x < W + 60 && w.y > -60 && w.y < H + 60;
  });
}
function yarn(s) {
  const right = Math.random() < 0.5;
  const size = rnd(30, 44);
  add(s, {
    kind: 'yarn', img: yarnArt(any(YARN)), x: right ? -size : W + size, y: H - size / 2 - 6, vx: (right ? 1 : -1) * rnd(50, 90) * (1 + s.rage * 1.5), size, life: 30, z: 3, layer: 1, hop: rnd(0, TAU),
    paint: (_, p, a) => {
      const bounce = Math.abs(Math.sin(s.t * (3 + s.rage * 4) + p.hop)) * (8 + s.rage * 20);
      const y = p.y - bounce;
      plain();
      g.globalAlpha = a;
      g.strokeStyle = 'rgba(20,24,74,.45)';
      g.lineWidth = 1.6;
      const back = -Math.sign(p.vx);
      g.beginPath();
      g.moveTo(p.x + back * p.size * 0.4, y + p.size * 0.3);
      g.bezierCurveTo(p.x + back * p.size * 1.2, p.y + p.size * 0.5, p.x + back * p.size * 1.8, p.y + p.size * 0.2 + Math.sin(p.age * 3) * 5, p.x + back * p.size * 2.6, p.y + p.size * 0.45);
      g.stroke();
      blit(p.img, p.x, y, p.size, (p.x / (p.size / 2)) % TAU, a);
    },
  });
}
function zee(s) {
  add(s, {
    x: rnd(W * 0.6, W * 0.9), y: H * 0.85, vy: -rnd(40, 60), size: rnd(18, 28), sway: 14, swayF: 1.6, life: 3.4, fadeIn: 0.3, fadeOut: 1.2, z: 8, layer: 1,
    paint: (_, p, a, swing) => {
      at(p.x + swing, p.y, -0.2, 0.6 + p.age * 0.25);
      g.globalAlpha = a;
      g.font = `${p.size}px "Popcade", system-ui, sans-serif`;
      g.textAlign = 'center';
      g.lineWidth = 5;
      g.strokeStyle = INK;
      g.strokeText('z', 0, 0);
      g.fillStyle = '#fff';
      g.fillText('z', 0, 0);
    },
  });
}
/** The zoomies: something cream and orange, too fast to see. */
function zoom(s) {
  const right = Math.random() < 0.5;
  const y = rnd(TOP + 60, H * 0.9);
  add(s, {
    x: right ? -80 : W + 80, y, vx: (right ? 1 : -1) * rnd(700, 950), vy: rnd(-60, 60), size: 40, life: 2, z: 7, layer: 1,
    paint: (_, p, a) => {
      const d = -Math.sign(p.vx);
      plain();
      g.globalAlpha = a * 0.6;
      g.strokeStyle = '#fff';
      g.lineWidth = 3;
      g.beginPath();
      for (const k of [-10, 0, 10]) { g.moveTo(p.x + d * 30, p.y + k); g.lineTo(p.x + d * (70 + Math.abs(k) * -2), p.y + k); }
      g.stroke();
      g.globalAlpha = a;
      g.beginPath(); g.ellipse(p.x, p.y, 26, 13, 0, 0, TAU); inked(g, CREAM, 2.4);
      g.fillStyle = '#ffb36b';
      g.beginPath(); g.ellipse(p.x + d * 8, p.y - 4, 9, 6, 0, 0, TAU); g.fill();
    },
  });
}

const MOCHI = {
  make(s) {
    s.walkers = [];
    s.zz = 0;
    const r = seeded(31);
    s.dots = Array.from({ length: 16 }, () => [r() * W, TOP + r() * (H - TOP), 20 + r() * 50]);
    walker(s);
    for (let k = 0; k < 2; k++) { yarn(s); s.bits[s.bits.length - 1].x = rnd(W * 0.2, W * 0.8); }
  },
  tick(s, dt) {
    every(s, 'walk', (0.24 + s.rage * 0.9) * s.more, dt, () => walker(s));
    walk(s, dt);
    every(s, 'yarn', 0.08 + s.rage * 0.25, dt, () => yarn(s));
    if (s.zz > 0) { s.zz -= dt; every(s, 'z', 1.8, dt, () => zee(s)); }
    if (s.rage > 0.5) every(s, 'zoom', 0.7, dt, () => zoom(s));
  },
  draw(s) {
    plain();
    g.fillStyle = 'rgba(255,255,255,.2)';
    for (const [x, y, r] of s.dots) { g.beginPath(); g.arc(x, y, r * (1 + 0.04 * s.k), 0, TAU); g.fill(); }
    drawBits(s);
    drawBits(s, 1);
    if (s.swat) {
      const p = (s.t - s.swat) / 0.9;
      if (p >= 1) s.swat = 0;
      else blit(bigPawArt(), W + 60 - Math.sin(p * Math.PI) * W * 0.55, H * 0.36, 150, -0.3 * Math.sin(p * Math.PI));
    }
  },
  cue: {
    champNap(s) { s.zz = 7; },
    champSwat(s) { s.swat = s.t; },
    champStretch(s) { s.zz = 0; },
    champStop(s) { s.zz = 0; for (let k = 0; k < 4; k++) yarn(s); },
  },
};

// ================================================================ Bandit: the casino floor

const symbolArt = (kind) => sprite(`sym${kind}`, 40, 40, (x) => {
  if (kind === 'cherry') {
    x.strokeStyle = '#2f8a3a'; x.lineWidth = 2.6;
    x.beginPath(); x.moveTo(13, 25); x.quadraticCurveTo(17, 10, 27, 6); x.moveTo(28, 26); x.quadraticCurveTo(27, 14, 27, 6); x.stroke();
    x.beginPath(); x.ellipse(31, 8, 6, 3, -0.4, 0, TAU); inked(x, '#5fdc6a', 1.4);
    for (const [a, b] of [[12, 28], [28, 29]]) { x.beginPath(); x.arc(a, b, 8, 0, TAU); inked(x, RED, 2); x.fillStyle = 'rgba(255,255,255,.6)'; x.beginPath(); x.arc(a - 3, b - 3, 2.2, 0, TAU); x.fill(); }
  } else if (kind === 'seven') {
    x.font = '900 36px "Popcade", system-ui, sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.lineWidth = 6; x.strokeStyle = INK; x.strokeText('7', 20, 22);
    x.fillStyle = RED; x.fillText('7', 20, 22);
  } else if (kind === 'bell') {
    x.beginPath(); x.moveTo(20, 4); x.bezierCurveTo(31, 4, 31, 17, 33, 26); x.lineTo(36, 31); x.lineTo(4, 31); x.lineTo(7, 26); x.bezierCurveTo(9, 17, 9, 4, 20, 4); x.closePath();
    inked(x, GOLD, 2.2);
    x.beginPath(); x.arc(20, 34, 4, 0, TAU); inked(x, '#f09400', 1.8);
  } else if (kind === 'bar') {
    box(x, 3, 11, 34, 18, 4); inked(x, '#fff', 2.2);
    x.font = '900 13px "Popcade", system-ui, sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = INK; x.fillText('BAR', 20, 20.5);
  } else {
    x.beginPath(); x.moveTo(20, 4); x.lineTo(35, 16); x.lineTo(20, 36); x.lineTo(5, 16); x.closePath(); inked(x, '#4fd8ff', 2.2);
    x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = 1.6;
    x.beginPath(); x.moveTo(5, 16); x.lineTo(35, 16); x.moveTo(13, 9); x.lineTo(20, 16); x.lineTo(27, 9); x.stroke();
  }
});
const SYMBOLS = ['cherry', 'seven', 'bell', 'bar', 'gem'];

function coin(s, x = rnd(0, W), y = -30, vx = rnd(-20, 20), vy = rnd(60, 140)) {
  add(s, { img: coinArt(), x, y, vx, vy, ay: 220, size: rnd(18, 28), spin: rnd(5, 9), life: 10, z: rnd(1, 2) });
}
function symbol(s, y = -40, x = rnd(20, W - 20)) {
  add(s, { img: symbolArt(any(SYMBOLS)), x, y, vy: rnd(30, 55) * s.more, r: rnd(-0.3, 0.3), vr: rnd(-0.5, 0.5), size: rnd(26, 38), sway: 6, swayF: 1, life: 60, z: 0, alpha: 0.85 });
}

/** Marquee bulbs all round the screen, chasing each other with the music. */
function bulbs(s) {
  const gap = 22;
  const spots = [];
  const left = 7;
  const right = W - 7;
  const top = TOP + 4;
  const bottom = H - 7;
  for (let x = left; x < right; x += gap) spots.push([x, top]);
  for (let y = top; y < bottom; y += gap) spots.push([right, y]);
  for (let x = right; x > left; x -= gap) spots.push([x, bottom]);
  for (let y = bottom; y > top; y -= gap) spots.push([left, y]);
  const all = s.jackpot > s.t || (s.rage > 0.5 && s.k > 0.5);
  const lit = [];
  plain();
  g.beginPath();
  spots.forEach(([x, y], i) => {
    if (all || (i + s.step) % 3 === 0) lit.push([x, y]);
    else { g.moveTo(x + 3.5, y); g.arc(x, y, 3.5, 0, TAU); }
  });
  g.fillStyle = '#7a2a1c';
  g.fill();
  for (const [x, y] of lit) lamp(x, y, s.rage > 0.5 ? '#ff6b3d' : '#ffe680', 1, 11);
}

function spotlights(s) {
  for (const [x, base, ph] of [[0, -0.9, 0], [W, -Math.PI + 0.9, 2]]) {
    const a = base + Math.sin(s.t * 0.7 + ph) * 0.45;
    plain();
    const f = g.createRadialGradient(x, H, 0, x, H, H * 1.1);
    f.addColorStop(0, 'rgba(255,255,255,.22)');
    f.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = f;
    g.beginPath(); g.moveTo(x, H); g.arc(x, H, H * 1.1, a - 0.16, a + 0.16); g.closePath(); g.fill();
  }
}

const BANDIT = {
  make(s) { for (let k = 0; k < 6; k++) symbol(s, rnd(0, H)); s.jackpot = 0; },
  tick(s, dt) {
    every(s, 'coin', (0.9 + s.rage * 6) * s.more, dt, () => coin(s));
    every(s, 'symbol', 0.5 * s.more, dt, () => symbol(s));
  },
  draw(s) {
    spotlights(s);
    drawBits(s);
    bulbs(s);
    edges('#ffc41c', s.rage * 0.25 * s.k);
  },
  cue: {
    champSpin(s, e) { if (e.tricks?.length) { s.jackpot = s.t + 0.8; for (let k = 0; k < 6; k++) symbol(s, rnd(-120, -30)); } },
    champCash(s) { for (let k = 0; k < 14; k++) coin(s, W / 2 + rnd(-40, 40), H - 30, rnd(-160, 160), -rnd(380, 620)); },
    champToll(s) { s.jackpot = s.t + 0.4; },
    champStop(s) {
      s.jackpot = s.t + 3;
      for (let k = 0; k < 36; k++) coin(s, rnd(0, W), rnd(-200, -20), rnd(-40, 40), rnd(80, 220));
    },
  },
};

const SCENES = { king: KING, rivet: RIVET, mouse: MOUSE, sweetheart: SWEETHEART, stoplight: STOPLIGHT, twins: TWINS, mochi: MOCHI, bandit: BANDIT };
/** For the tests. */
export const scenes = SCENES;
