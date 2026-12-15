// Sparks, shards and floating numbers on a canvas that covers the whole screen.

const MAX_BITS = 260;

export class FX {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.bits = [];
    this.labels = [];
    this.calm = false;
    this.dirty = false;
    this.resize();
  }

  resize() {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
  }

  get busy() { return this.bits.length > 0 || this.labels.length > 0; }

  clear() {
    this.bits = [];
    this.labels = [];
    this.g.setTransform(1, 0, 0, 1, 0, 0);
    this.g.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  add(bit) { if (this.bits.length < MAX_BITS) this.bits.push(bit); }

  /** A tile breaking up. */
  shards(x, y, size, colors, n = 5, power = 1) {
    if (this.calm) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = (70 + Math.random() * 190) * power;
      this.add({ kind: 'shard', x: x + (Math.random() - 0.5) * size * 0.6, y: y + (Math.random() - 0.5) * size * 0.6, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 110 * power, spin: (Math.random() - 0.5) * 16, a, s: size * (0.1 + Math.random() * 0.17), color: colors[i % colors.length], life: 0.45 + Math.random() * 0.35, t: 0 });
    }
  }

  /** Sparks that drift up like a fire. */
  embers(x, y, spread, n = 8, power = 1) {
    if (this.calm) return;
    for (let i = 0; i < n; i++) {
      this.add({ kind: 'ember', x: x + (Math.random() - 0.5) * spread, y: y + (Math.random() - 0.5) * spread * 0.4, vx: (Math.random() - 0.5) * 60, vy: -(60 + Math.random() * 210) * power, s: 1.2 + Math.random() * 2.4, sway: Math.random() * 6, color: ['#fff0bf', '#ffc45c', '#ff8a3d', '#f25a2a'][Math.floor(Math.random() * 4)], life: 0.7 + Math.random() * 0.9, t: 0 });
    }
  }

  label(x, y, text, { size = 20, color = '#f4f0e6', life = 0.75, rise = 34, edge = '#10171b', pop = 1.35 } = {}) {
    const half = size * 0.3 * text.length;
    this.labels.push({ x: Math.min(this.w - half - 6, Math.max(half + 6, x)), y, text, size, color, life, rise, edge, pop, t: 0 });
  }

  /** Moves everything on by dt seconds and draws it. `extra` draws the dragged shape. */
  frame(dt, extra) {
    const { g, dpr } = this;
    if (!this.busy && !extra && !this.dirty) return;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.dirty = this.busy || !!extra;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);

    this.bits = this.bits.filter((b) => (b.t += dt) < b.life);
    for (const b of this.bits) {
      const p = b.t / b.life;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      g.globalAlpha = 1 - p * p;
      g.fillStyle = b.color;
      if (b.kind === 'shard') {
        b.vy += 900 * dt;
        b.a += b.spin * dt;
        const c = Math.cos(b.a) * b.s;
        const s = Math.sin(b.a) * b.s;
        g.beginPath();
        g.moveTo(b.x - c, b.y - s); g.lineTo(b.x + s * 0.8, b.y - c * 0.8); g.lineTo(b.x + c, b.y + s); g.lineTo(b.x - s * 0.5, b.y + c * 0.5);
        g.fill();
      } else {
        b.x += Math.sin(b.t * 7 + b.sway) * 22 * dt;
        g.beginPath();
        g.arc(b.x, b.y, b.s * (1 - p * 0.6), 0, 7);
        g.fill();
      }
    }
    g.globalAlpha = 1;

    if (extra) extra(g);

    this.labels = this.labels.filter((l) => (l.t += dt) < l.life);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    for (const l of this.labels) {
      const p = l.t / l.life;
      const grow = p < 0.16 ? 0.5 + (l.pop - 0.5) * (p / 0.16) : p < 0.32 ? l.pop - (l.pop - 1) * ((p - 0.16) / 0.16) : 1;
      g.globalAlpha = p > 0.7 ? (1 - p) / 0.3 : 1;
      g.font = `${l.size * (this.calm ? 1 : grow)}px "Overkiln Display", system-ui`;
      const y = l.y - l.rise * (1 - (1 - p) ** 3);
      g.strokeStyle = l.edge;
      g.lineWidth = Math.max(4, l.size * 0.22);
      g.strokeText(l.text, l.x, y);
      g.fillStyle = l.color;
      g.fillText(l.text, l.x, y);
    }
    g.globalAlpha = 1;
  }
}
