// Everything that flies, pops or flashes: one see-through canvas over the whole page.
//
// Each effect is a small object with a start time, a life in seconds and a draw function
// that gets its age. Nothing is stepped frame by frame, so effects look the same on a fast
// phone, a slow one, and in a tab that only draws now and then.
import { FONT, INK, PAINT, PIC, burst, paintOf, sparkle, square, star } from './art.js';

const TAU = Math.PI * 2;
export const rnd = (a, b) => a + Math.random() * (b - a);
export const any = (list) => list[Math.floor(Math.random() * list.length)];
export const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
export const out = (p) => 1 - (1 - p) ** 3;
/** Runs from 0 to 1, shoots past the end and settles. */
export const spring = (p) => (p <= 0 ? 0 : p >= 1 ? 1 : 1 - Math.exp(-6.2 * p) * Math.cos(10.5 * p));
/** Less motion: from the game's own settings or the phone's. */
export const motion = { less: false };
const still = matchMedia('(prefers-reduced-motion: reduce)');
export const calm = () => motion.less || still.matches;

/**
 * How fast time runs for what is being set off right now. With a higher game speed, whatever has to be somewhere in
 * time runs faster: what flies, and what waits for it. Sparks and words keep their own time.
 */
export const tempo = { q: 1 };
export function paced(q, fn) {
  const was = tempo.q;
  tempo.q = q;
  try { return fn(); } finally { tempo.q = was; }
}

// ---------------------------------------------------------------- ready-drawn pieces

const store = new Map();
function kept(key, make) {
  let x = store.get(key);
  if (!x) {
    if (store.size > 260) store.clear();
    x = make();
    store.set(key, x);
  }
  return x;
}

function canvasOf(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w);
  c.height = Math.ceil(h);
  draw(c.getContext('2d'));
  return c;
}

/** Fat outlined words. `size` is in canvas pixels; `colors` runs from top to bottom. */
export function lettering(text, size, colors = ['#fff', '#fff'], edge = INK) {
  return kept(`t|${text}|${size}|${colors}|${edge}`, () => {
    const probe = kept('probe', () => document.createElement('canvas').getContext('2d'));
    probe.font = `${size}px ${FONT}`;
    const wide = probe.measureText(text).width;
    const pad = size * 0.26;
    return canvasOf(wide + pad * 2, size + pad * 2, (g) => {
      g.font = `${size}px ${FONT}`;
      g.lineJoin = 'round';
      g.textBaseline = 'alphabetic';
      const y = pad + size * 0.82;
      g.strokeStyle = g.fillStyle = edge;
      g.lineWidth = size * 0.3;
      g.strokeText(text, pad, y + size * 0.08);
      g.strokeText(text, pad, y);
      const f = g.createLinearGradient(0, y - size * 0.7, 0, y);
      colors.forEach((c, i) => f.addColorStop(colors.length === 1 ? 0 : i / (colors.length - 1), c));
      g.fillStyle = f;
      g.fillText(text, pad, y);
    });
  });
}

const twinkle = (color) => kept(`s|${color}`, () => canvasOf(64, 64, (g) => { g.fillStyle = color; sparkle(g, 32, 32, 32); }));
const starlet = (color) => kept(`5|${color}`, () => canvasOf(64, 64, (g) => {
  star(g, 32, 34, 26);
  g.lineJoin = 'round'; g.lineWidth = 7; g.strokeStyle = INK; g.stroke(); g.fillStyle = color; g.fill();
}));
const glow = (color) => kept(`g|${color}`, () => canvasOf(64, 64, (g) => {
  const f = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  f.addColorStop(0, '#fff'); f.addColorStop(0.28, color); f.addColorStop(0.34, `${color}88`); f.addColorStop(1, `${color}00`);
  g.fillStyle = f; g.fillRect(0, 0, 64, 64);
}));
export const coinArt = () => (PIC.coin ? kept('coin+', () => canvasOf(64, 68, (g) => g.drawImage(PIC.coin, 1.5, 1, 61, 64))) : drawnCoin());
const drawnCoin = () => kept('coin', () => canvasOf(64, 68, (g) => {
  g.fillStyle = INK; g.beginPath(); g.arc(32, 35, 32, 0, TAU); g.fill();
  g.fillStyle = '#a85c00'; g.beginPath(); g.arc(32, 36, 27, 0, TAU); g.fill();
  g.fillStyle = '#ffc41c'; g.beginPath(); g.arc(32, 31.500, 27, 0, TAU); g.fill();
  g.fillStyle = '#ffe66a'; g.beginPath(); g.arc(32, 31.500, 20.500, 0, TAU); g.fill();
  star(g, 32, 33, 15); g.lineJoin = 'round'; g.lineWidth = 3; g.fillStyle = g.strokeStyle = '#f09400'; g.stroke(); g.fill();
}));

/** A soft ball of fire, from white-hot (0) to dull red (2). */
const ember = (heat) => kept(`ember${heat}`, () => canvasOf(64, 64, (g) => {
  const [core, mid, rim] = [['#fffbe6', '#ffe36a', 'rgba(255,160,40,0)'], ['#ffe14a', '#ff8a1a', 'rgba(255,70,20,0)'], ['#ff8a1a', '#f02e1e', 'rgba(140,10,20,0)']][heat];
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, core); grad.addColorStop(0.42, mid); grad.addColorStop(1, rim);
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
}));

// ---------------------------------------------------------------- the canvas

export class FX {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.back = [];           // behind a block being dragged
    this.front = [];          // in front of it
    this.hooks = new Set();   // other things to draw each frame; return true to keep going
    this.held = null;
    this.frame = this.frame.bind(this);
    this.resize();
  }

  /** Resizes only if the window changed since the last time. */
  refit() {
    if (window.innerWidth !== this.w || window.innerHeight !== this.h || Math.min(2, window.devicePixelRatio || 1) !== this.dpr) this.resize();
  }

  resize() {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.wake();
  }

  clear() { this.back = []; this.front = []; this.wake(); }
  get busy() { return this.back.length > 0 || this.front.length > 0 || !!this.wipe; }

  wake() {
    if (this.running) return;
    this.running = true;
    requestAnimationFrame(this.frame);
  }

  /** `q`: how fast its own time runs, if not as usual. */
  add(p, front = false) {
    p.t0 = performance.now() + (p.wait || 0) / tempo.q;
    const list = front ? this.front : this.back;
    const over = p.top ? -1 : list.findIndex((x) => x.top); // words over the board stay on top
    if (over < 0) list.push(p); else list.splice(over, 0, p);
    if (list.length > 460) list.splice(0, list.length - 460);
    this.wake();
    return p;
  }

  frame(now) {
    let more = false;
    const { g, dpr } = this;
    const guard = (fn) => {
      try { return fn(); } catch (err) { setTimeout(() => { throw err; }); return false; } // report it, but keep drawing
    };
    for (const hook of this.hooks) more = guard(() => hook(now)) || more;

    g.setTransform(1, 0, 0, 1, 0, 0);
    if (this.used) g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.used = false;
    const run = (list) => list.filter((p) => {
      const t = ((now - p.t0) / 1000) * (p.q || 1);
      if (t < 0) return true;
      if (t >= p.life) { p.end?.(); return false; }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.globalAlpha = 1;
      guard(() => p.draw(g, t, t / p.life));
      this.used = true;
      return true;
    });
    // Ending one effect can start another, so add to whatever the lists have become.
    const back = this.back; this.back = []; this.back.unshift(...run(back));
    if (this.held) {
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.globalAlpha = 1;
      guard(() => this.held(g, now));
      this.used = true;
      more = true;
    }
    const front = this.front; this.front = []; this.front.unshift(...run(front));
    if (this.wipe) { g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalAlpha = 1; guard(() => this.drawWipe(g, now)); this.used = true; }

    if (more || this.busy || this.used) requestAnimationFrame(this.frame);
    else this.running = false;
  }

  // -------------------------------------------------------------- effects

  /** Tiny blocks thrown up and out, after `wait` ms. */
  cubes(x, y, size, color, n, power = 1, wait = 0) {
    for (let i = 0; i < n; i++) {
      const a = rnd(-Math.PI * 1.08, Math.PI * 0.08);
      const v = rnd(90, 330) * power;
      const [vx, vy] = [Math.cos(a) * v, Math.sin(a) * v - 60 * power];
      const s = size * rnd(0.2, 0.42);
      const spin = rnd(-11, 11);
      const art = square({ c: color }, 34);
      this.add({
        life: rnd(0.5, 0.85), wait,
        draw(g, t, p) {
          const k = s * (p > 0.65 ? (1 - p) / 0.35 : 1);
          g.translate(x + vx * t, y + vy * t + 780 * t * t);
          g.rotate(spin * t);
          g.drawImage(art, -k / 2, -k / 2, k, k);
        },
      });
    }
  }

  stars(x, y, n, { power = 1, size = 18, colors = ['#fff', '#ffe14a', '#8fe2ff', '#ff9ad2'], spread = 0, five = false, fall = 120, wait = 0 } = {}) {
    for (let i = 0; i < n; i++) {
      const a = rnd(0, TAU);
      const v = rnd(60, 260) * power;
      const [x0, y0] = [x + rnd(-spread, spread), y + rnd(-spread, spread)];
      const s = size * rnd(0.6, 1.3);
      const spin = rnd(-5, 5);
      const art = (five ? starlet : twinkle)(any(colors));
      this.add({
        life: rnd(0.45, 0.95), wait,
        draw(g, t, p) {
          const go = (1 - Math.exp(-4 * t)) / 4;
          const k = s * (p < 0.2 ? p / 0.2 : 1 - ((p - 0.2) / 0.8) ** 2);
          g.translate(x0 + Math.cos(a) * v * go, y0 + Math.sin(a) * v * go + fall * t * t);
          g.rotate(spin * t);
          g.drawImage(art, -k / 2, -k / 2, k, k);
        },
      });
    }
  }

  /**
   * Flames licking up from a strip `w` wide whose bottom edge is at (x, y), for `life` seconds:
   * the score on fire. They burn hardest at first and die down.
   */
  fire(x, y, w, { life = 2.2, rate = 80, size = 30, wait = 0 } = {}) {
    if (calm()) return;
    const fx = this;
    let made = 0;
    this.add({
      life, wait,
      draw(g, t, p) {
        const want = Math.floor(t * rate * (1.25 - p * 0.6));
        for (; made < want; made++) fx.flame(x + rnd(0, w), y + rnd(-3, 4), size * (1.1 - p * 0.55));
      },
    }, true);
  }

  flame(x, y, size) {
    const s = size * rnd(0.7, 1.25);
    const rise = rnd(70, 150);
    const sway = rnd(-1, 1);
    const phase = rnd(0, TAU);
    this.add({
      life: rnd(0.42, 0.78),
      draw(g, t, p) {
        const k = s * (p < 0.15 ? 0.55 + p * 3 : 1 - (p - 0.15) * 0.95);
        const heat = p < 0.28 ? 0 : p < 0.62 ? 1 : 2;
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = Math.min(1, (1 - p) * 1.35);
        g.translate(x + Math.sin(phase + t * 9) * 4 + sway * 16 * t, y - rise * t - 30 * t * t);
        g.scale(0.82, 1.18); // a flame is taller than it is wide
        g.drawImage(ember(heat), -k / 2, -k / 2, k, k);
        g.globalCompositeOperation = 'source-over';
      },
    }, true);
  }

  ring(x, y, r0, r1, { color = '#fff', width = 8, life = 0.38, wait = 0 } = {}) {
    this.add({
      life, wait,
      draw(g, t, p) {
        g.globalAlpha = 1 - p;
        g.strokeStyle = color;
        g.lineWidth = Math.max(0.5, width * (1 - p));
        g.beginPath(); g.arc(x, y, r0 + (r1 - r0) * out(p), 0, TAU); g.stroke();
      },
    });
  }

  /** A flash of light along a row or column, growing out of (ox, oy). */
  beam(x, y, w, h, ox, oy, color, wait = 0, tilt = 0) {
    const flat = w > h;
    this.add({
      life: 0.42, wait,
      draw(g, t, p) {
        const grow = out(clamp(p / 0.35, 0, 1));
        const thin = 1 - clamp((p - 0.2) / 0.8, 0, 1) ** 1.6;
        if (tilt) { g.translate(ox, oy); g.rotate(tilt); g.translate(-ox, -oy); }
        const bar = (extra, fill, alpha) => {
          let [a, b, c, d] = [x, y, w, h];
          if (flat) { a = ox + (x - ox) * grow; c = w * grow; d = h * thin * extra; b = y + (h - d) / 2; } else { b = oy + (y - oy) * grow; d = h * grow; c = w * thin * extra; a = x + (w - c) / 2; }
          g.globalAlpha = alpha * (1 - p * p);
          g.fillStyle = fill;
          g.beginPath(); g.roundRect(a, b, Math.max(1, c), Math.max(1, d), Math.min(c, d) / 2); g.fill();
        };
        bar(1.25, color, 0.55);
        bar(0.8, '#fff', 0.95);
      },
    }, true);
  }

  /** A glowing dot that swoops from one place to another. */
  orb(x, y, tx, ty, { color = '#ffffff', size = 15, life = 0.36, wait = 0, art = null, done = null, bend = rnd(-70, 70) } = {}) {
    const [cx, cy] = [(x + tx) / 2 + bend, (y + ty) / 2 + rnd(10, 60)];
    const at = (q) => { const k = 1 - q; return [k * k * x + 2 * k * q * cx + q * q * tx, k * k * y + 2 * k * q * cy + q * q * ty]; };
    const img = art || glow(color);
    this.add({
      life, wait, end: done, q: tempo.q,
      draw(g, t, p) {
        const q = p * p * (1.6 - 0.6 * p);
        for (let i = art ? 0 : 3; i >= 0; i--) {
          const [a, b] = at(Math.max(0, q - i * 0.045));
          const s = size * (art ? 1 : 1.5 - i * 0.3);
          g.globalAlpha = i ? 0.5 - i * 0.12 : 1;
          g.drawImage(img, a - s / 2, b - s / 2, s, s * (img.height / img.width));
        }
      },
    }, true);
  }

  /** Words that pop up, hang for a moment and fade. */
  label(x, y, text, { size = 22, colors = ['#fff', '#fff'], life = 0.75, rise = 26, tilt = 0, wait = 0, edge = INK, max = Infinity } = {}) {
    const art = lettering(text, Math.round(size * this.dpr), colors, edge);
    const fit = Math.min(1, max / (art.width / this.dpr));
    const [w, h] = [(art.width / this.dpr) * fit, (art.height / this.dpr) * fit];
    const half = Math.min(this.w / 2, w * 0.57 + 2); // for a moment it is bigger than that
    const keep = clamp(x, half, this.w - half);
    this.add({
      life, wait,
      draw(g, t, p) {
        const k = spring(t / 0.34);
        g.globalAlpha = p > 0.75 ? (1 - p) / 0.25 : 1;
        g.translate(keep, y - rise * out(p));
        g.rotate(tilt);
        g.scale(k, k);
        g.drawImage(art, -w / 2, -h / 2, w, h);
      },
    }, true);
  }

  /** The comic-book star with a word on it. */
  boom(x, y, text, { sub = '', color = '#ffc41c', lite = '#fff08a', size = 46, life = 1.05, wait = 0, tilt = rnd(-0.1, -0.04) } = {}) {
    const { dpr } = this;
    const art = lettering(text, Math.round(size * dpr), ['#fff', '#fff6cf']);
    const small = sub ? lettering(sub, Math.round(size * 0.5 * dpr), ['#ffe96a', '#ffb81c']) : null;
    const [w, h] = [art.width / dpr, art.height / dpr];
    const rx = w / 2 + size * 0.62;
    const ry = size * (sub ? 1.36 : 1.08);
    const keep = clamp(x, Math.min(rx, this.w / 2), Math.max(this.w - rx, this.w / 2));
    // A long line under the words shrinks to stay on the screen.
    const fit = small ? Math.min(1, (2 * Math.min(keep, this.w - keep) - 14) / (small.width / dpr)) : 1;
    const spin = rnd(0, 1);
    const sign = this.sign = { // the last one: words can wait until it is gone
      life, wait,
      draw(g, t, p) {
        const gone = clamp((t - (life - 0.16)) / 0.16, 0, 1);
        const k = spring(t / 0.42) * (1 - gone * gone);
        if (k <= 0.01) return;
        g.translate(keep, y);
        g.rotate(tilt * (1 + 1.6 * Math.exp(-9 * t) * Math.cos(26 * t)));
        g.scale(k, k);
        g.lineJoin = 'round';
        const turn = spin + t * 0.25;
        burst(g, 0, 4, rx + 9, ry + 9, 15, 0.8, turn); g.fillStyle = INK; g.fill();
        burst(g, 0, 0, rx + 4, ry + 4, 15, 0.8, turn); g.fillStyle = '#fff'; g.fill();
        burst(g, 0, 0, rx - 4, ry - 4, 15, 0.8, turn); g.fillStyle = color; g.fill();
        burst(g, 0, 0, rx * 0.72, ry * 0.7, 15, 0.8, -turn); g.fillStyle = lite; g.globalAlpha = 0.55; g.fill(); g.globalAlpha = 1;
        g.drawImage(art, -w / 2, -h / 2 - (sub ? size * 0.2 : 0), w, h);
        if (small) {
          const [sw, sh] = [(small.width / dpr) * fit, (small.height / dpr) * fit];
          const s = spring((t - 0.13) / 0.34);
          if (s > 0) g.drawImage(small, (-sw * s) / 2, size * 0.28, sw * s, sh * s);
        }
      },
    };
    return this.add(sign, true);
  }

  /** A big number that pops, waits, then shoots off to where it counts. */
  number(x, y, text, tx, ty, { size = 52, wait = 0.42, fly = 0.26, done = null, colors = ['#fffbe0', '#ffe14a', '#ffb01c'] } = {}) {
    const art = lettering(text, Math.round(size * this.dpr), colors);
    const [w, h] = [art.width / this.dpr, art.height / this.dpr];
    const keep = clamp(x, w / 2 + 2, this.w - w / 2 - 2);
    this.add({
      life: wait + fly, end: done, q: tempo.q,
      draw(g, t) {
        const q = clamp((t - wait) / fly, 0, 1) ** 2.2;
        const k = spring(t / 0.36) * (1 - 0.6 * q);
        g.translate(keep + (tx - keep) * q, y + (ty - y) * q);
        g.rotate(-0.05 * (1 - q) + 0.1 * Math.exp(-8 * t) * Math.sin(30 * t));
        g.scale(k, k);
        g.drawImage(art, -w / 2, -h / 2, w, h);
      },
    }, true);
  }

  /**
   * A number that adds up before it flies off. `steps` are [ms, text, hot], the first of them at 0: with each one it
   * jumps, and with a hot one, the combo, it jumps higher and glows.
   */
  tally(x, y, steps, tx, ty, { size = 44, hold = 0.34, fly = 0.2, wait = 0, colors = ['#fffbe0', '#ffe14a', '#ffb01c'], done = null } = {}) {
    const { dpr } = this;
    const all = steps.map(([ms, text, hot]) => ({ at: ms / 1000, hot, art: lettering(text, Math.round(size * dpr), hot ? ['#fff6b0', '#ffc41c', '#ff5a1a'] : colors) }));
    const last = all[all.length - 1].at;
    const wide = Math.max(...all.map(({ art }) => art.width)) / dpr;
    const keep = clamp(x, wide / 2 + 2, this.w - wide / 2 - 2);
    this.add({
      life: last + hold + fly, wait, end: done, q: tempo.q,
      draw(g, t) {
        let step = all[0];
        for (const s of all) if (t >= s.at) step = s;
        const [w, h] = [step.art.width / dpr, step.art.height / dpr];
        const q = clamp((t - last - hold) / fly, 0, 1) ** 2.2;
        const jump = step.at ? 1 + (step.hot ? 0.45 : 0.2) * (1 - out(clamp((t - step.at) / 0.22, 0, 1))) : spring(t / 0.36);
        const k = jump * (1 - 0.6 * q);
        g.translate(keep + (tx - keep) * q, y + (ty - y) * q);
        g.rotate(-0.05 * (1 - q) + 0.1 * Math.exp(-8 * t) * Math.sin(30 * t));
        g.scale(k, k);
        g.drawImage(step.art, -w / 2, -h / 2, w, h);
      },
    }, true);
  }

  /** A net thrown over a row or column: it springs open, holds for a moment and is gone. */
  net(x, y, w, h, { life = 0.62, wait = 0 } = {}) {
    const mesh = Math.min(w, h) / 2;
    this.add({
      life, wait,
      draw(g, t, p) {
        const k = 0.6 + 0.4 * spring(t / 0.3);
        g.save();
        g.globalAlpha = Math.min(1, p * 9) * (p > 0.72 ? (1 - p) / 0.28 : 1);
        g.translate(x + w / 2, y + h / 2); g.scale(k, k); g.translate(-w / 2, -h / 2);
        g.beginPath(); g.roundRect(-2, -2, w + 4, h + 4, 12); g.save(); g.clip();
        g.fillStyle = 'rgba(79, 211, 92, .3)'; g.fillRect(-2, -2, w + 4, h + 4);
        for (const [color, width] of [[INK, 6], ['#fff', 2.6]]) {
          g.strokeStyle = color; g.lineWidth = width;
          g.beginPath();
          for (let s = -h; s < w + h; s += mesh) { g.moveTo(s, 0); g.lineTo(s + h, h); g.moveTo(s + h, 0); g.lineTo(s, h); }
          g.stroke();
        }
        g.restore();
        for (const [color, width] of [[INK, 8], ['#7eea74', 4]]) { g.strokeStyle = color; g.lineWidth = width; g.beginPath(); g.roundRect(-2, -2, w + 4, h + 4, 12); g.stroke(); }
        g.restore();
      },
    }, true);
  }

  /** A painted picture that springs in, hangs for a moment and fades. `height` is in CSS pixels. */
  pic(x, y, img, { height = 60, life = 1, wait = 0, rise = 14, tilt = 0 } = {}) {
    const w = height * (img.width / img.height);
    const keep = clamp(x, Math.min(w / 2 + 4, this.w / 2), Math.max(this.w - w / 2 - 4, this.w / 2));
    this.add({
      life, wait,
      draw(g, t, p) {
        const k = spring(t / 0.38);
        g.globalAlpha = p > 0.8 ? (1 - p) / 0.2 : 1;
        g.translate(keep, y - rise * out(p));
        g.rotate(tilt * (1 + 1.5 * Math.exp(-8 * t) * Math.cos(24 * t)));
        g.scale(k, k);
        g.drawImage(img, -w / 2, -height / 2, w, height);
      },
    }, true);
  }

  /** A coin thrown up, flipping over and over, that lands where it started. */
  toss(x, y, life = 0.84) {
    const art = coinArt();
    this.add({
      life,
      draw(g, t, p) {
        const up = 4 * p * (1 - p); // 0, up to 1, back to 0
        const s = 62 + 44 * up;
        g.globalAlpha = 0.25 * (1 - up);
        g.fillStyle = INK;
        g.beginPath(); g.ellipse(x, y + 40, 30 * (1 - up * 0.5), 8, 0, 0, TAU); g.fill();
        g.globalAlpha = 1;
        g.translate(x, y - up * 170);
        g.scale(Math.max(0.04, Math.abs(Math.cos(p * Math.PI * 9))), 1);
        g.drawImage(art, -s / 2, -s / 2, s, s * (art.height / art.width));
      },
    }, true);
  }

  confetti(n = 90) {
    if (calm()) n = Math.min(n, 14);
    for (let i = 0; i < n; i++) {
      const left = i % 2 === 0;
      const x0 = left ? -10 : this.w + 10;
      const y0 = this.h * rnd(0.55, 0.85);
      const a = left ? rnd(-1.35, -0.5) : rnd(-Math.PI + 0.5, -Math.PI + 1.35);
      const v = rnd(0.9, 2.5) * Math.max(this.w, 360);
      const color = any(PAINT);
      const kind = i % 3;
      const s = rnd(9, 16);
      const [spin, flip, sway] = [rnd(-8, 8), rnd(5, 12), rnd(10, 34)];
      const art = kind === 0 ? square({ c: PAINT.indexOf(color) }, 34) : kind === 1 ? starlet(color.base) : null;
      this.add({
        life: rnd(1.6, 2.9), wait: rnd(0, 320),
        draw(g, t, p) {
          const go = (1 - Math.exp(-2.6 * t)) / 2.6;
          g.globalAlpha = p > 0.85 ? (1 - p) / 0.15 : 1;
          g.translate(x0 + Math.cos(a) * v * go + Math.sin(t * 3 + i) * sway, y0 + Math.sin(a) * v * go + 190 * t * t * 0.62);
          g.rotate(spin * t);
          if (art) g.drawImage(art, -s / 2, -s / 2, s, s);
          else { g.scale(1, Math.cos(flip * t)); g.fillStyle = color.lite; g.fillRect(-s / 2, -s / 3, s, s * 0.66); }
        },
      }, true);
    }
  }

  flash(alpha = 0.3, color = '#fff', life = 0.22) {
    if (calm()) return;
    const { w, h } = this;
    this.add({ life, draw(g, t, p) { g.globalAlpha = alpha * (1 - p); g.fillStyle = color; g.fillRect(0, 0, w, h); } }, true);
  }

  // -------------------------------------------------------------- changing screens

  /** Blocks pile up until they fill the page, `mid` runs behind them, then they pop away. */
  cover(mid, done) {
    const IN = calm() ? 60 : 380;
    const size = Math.ceil(this.w / Math.max(5, Math.round(this.w / 78)));
    const [cols, rows] = [Math.ceil(this.w / size), Math.ceil(this.h / size)];
    const cells = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) cells.push({ r, c, color: (r * 3 + c * 2 + Math.floor(rnd(0, 2))) % 5, late: ((rows - r) / rows) * 0.5 + rnd(0, 0.16) });
    }
    const wipe = { t0: performance.now(), cells, size, IN, half: false };
    this.wipe = wipe;
    this.wake();
    setTimeout(() => {
      mid();
      // Start popping only once the new screen has been drawn, however long that takes.
      const part = () => {
        if (wipe.half) return;
        wipe.half = true;
        wipe.t0 = performance.now();
        this.wake();
        setTimeout(() => { if (this.wipe === wipe) this.wipe = null; this.wake(); done?.(); }, IN + 20);
      };
      requestAnimationFrame(() => requestAnimationFrame(part));
      setTimeout(part, 500);
    }, IN + 10);
  }

  drawWipe(g, now) {
    const { cells, size, IN, half, t0 } = this.wipe;
    const p = (now - t0) / IN;
    for (const { r, c, color, late } of cells) {
      const q = clamp((p - late * (half ? 0.8 : 1)) / 0.36, 0, 1);
      const k = half ? 1 - q * q : spring(q);
      if (k <= 0.01) continue;
      const s = size * k * 1.02;
      const art = square({ c: color }, size * this.dpr);
      g.fillStyle = paintOf(color).deep;
      if (k >= 1) g.fillRect(c * size, r * size, size + 0.5, size + 0.5);
      g.drawImage(art, (c + 0.5) * size - s / 2, (r + 0.5) * size - s / 2, s, s);
    }
  }
}
