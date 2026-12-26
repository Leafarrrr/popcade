// The title screen: the painted logo drops in, over a pile of blocks you can pop.
import { PAINT, balloon, square } from './art.js';

import { calm, clamp, rnd } from './fx.js';
import { icon } from './icons.js';
import { titleState } from './screens.js';
import { buzz, sound } from './sound.js';
import { titlePlay } from './story.js';
import { $, move } from './ui.js';

// The painted logo starts loading with the game. If it never comes, the logo is drawn in balloon letters.
const LOGO = new Image();
const logoReady = new Promise((ok) => { LOGO.onload = () => ok(true); LOGO.onerror = () => ok(false); });
LOGO.src = 'img/titles/logo.webp';

const PILE = [
  'p.......g',
  'pp.....gg',
  'bpy...rgy',
  'bbyyrrrby',
  'bgggypbby',
];
const shown = (height) => PILE.slice(height < 520 ? 2 : height < 610 ? 1 : 0);
const COLOR = { r: 0, y: 1, g: 2, b: 3, p: 4 };

const bounce = (p) => {
  if (p < 0.6) return (p / 0.6) ** 2;
  if (p < 0.84) return 1 - 0.11 * (1 - ((p - 0.72) / 0.12) ** 2);
  return 1 - 0.03 * (1 - ((p - 0.92) / 0.08) ** 2);
};

export class Title {
  constructor(app) {
    this.app = app;
    this.fx = app.fx;
    this.root = $('#title');
    this.logo = $('#logo');
    this.canvas = $('#pile');
    this.g = this.canvas.getContext('2d');
    this.blocks = [];
    this.canvas.addEventListener('pointerdown', (e) => this.poke(e));
    this.fx.hooks.add((now) => this.frame(now));
  }

  /** `fresh`: the logo and the pile drop in. */
  enter(fresh = true) {
    this.paint(fresh);
    this.layout(fresh || !this.blocks.length);
    clearInterval(this.idle);
    this.idle = setInterval(() => {
      if (this.root.hidden) { clearInterval(this.idle); return; }
      const tops = this.blocks.filter((b) => !this.blocks.some((o) => o.c === b.c && o.r < b.r));
      const b = tops[Math.floor(rnd(0, tops.length))];
      if (b && !b.gone && !b.held) { b.hop = performance.now(); this.fx.wake(); }
    }, 750);
    titlePlay(this); // after the end he plays with these blocks
  }

  /** The buttons depend on what is saved. */
  paint(fresh) {
    const { level, note, installed } = titleState();
    const node = $('#start');
    const daily = `<button class="candy stack" data-do="daily"><img class="corner" src="img/icons/daily.webp" alt="" draggable="false"><span>Daily</span><small>${note}</small></button>`;
    node.innerHTML = (level
      ? `<button class="candy go big stack main" data-do="resume"><span>Continue</span><small>${level}</small></button><div class="duo"><button class="candy blue" data-do="play"><span>New run</span></button>${daily}</div>`
      : `<button class="candy go big main" data-do="play"><span>Play</span></button>${daily}`)
      + (installed ? '' : `<button class="link install" data-do="install">${icon('phone')}Add to home screen</button>`);
    if (fresh) [...node.children].forEach((b, i) => move(b, [{ transform: 'scale(0)' }, { transform: 'none' }], { duration: 420, delay: 560 + i * 90, fill: 'backwards' }));
  }

  /** Lays the title out again, but only if its size changed since the last time. */
  refit() {
    if (this.root.hidden) return;
    const { width, height } = this.root.getBoundingClientRect();
    if ([width, height, window.devicePixelRatio].join() !== this.fitted) this.layout();
  }

  layout(fresh = false) {
    if (this.root.hidden) return;
    const { width, height } = this.root.getBoundingClientRect();
    this.fitted = [width, height, window.devicePixelRatio].join();
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    this.dpr = dpr;
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    // On a phone the pile reaches both edges of the screen. In a wide window none of its blocks may be cut off.
    this.size = Math[width < window.innerWidth ? 'floor' : 'ceil'](this.canvas.width / PILE[0].length);
    const pile = shown(height);
    this.rows = pile.length;
    const now = performance.now();
    if (fresh) {
      this.blocks = pile.flatMap((row, r) => [...row].map((ch, c) => (ch === '.' ? null : { r, c, color: COLOR[ch], t0: now + 160 + c * 42 + (pile.length - r) * 95 + rnd(0, 50) })).filter(Boolean));
      if (!calm()) [420, 560, 700].forEach((ms) => setTimeout(() => { if (!this.root.hidden) sound.land(); }, ms));
    }
    this.letters(fresh);
    this.fx.wake();
  }

  letters(fresh) {
    const drawn = (this.drawn = {});
    logoReady.then((ok) => {
      if (this.drawn !== drawn) return; // laid out again while the picture loaded
      const { clientWidth: w, clientHeight: h } = this.logo;
      this.logo.innerHTML = '';
      if (ok) this.painted(fresh, w, h);
      else this.balloons(fresh, w, h);
    });
  }

  /** The painted logo, as wide as the screen allows, with a shine that sweeps across it now and then. */
  painted(fresh, w, h) {
    const ratio = LOGO.naturalWidth / LOGO.naturalHeight;
    const width = Math.min(w * 0.94, h * 0.86 * ratio);
    const pic = document.createElement('div');
    pic.className = 'pic';
    pic.style.cssText = `width:${width}px;top:${(h - width / ratio) / 2}px`; // in the middle of the logo's space
    pic.innerHTML = `<img src="${LOGO.src}" alt="" draggable="false"><i></i>`;
    this.logo.append(pic);
    if (fresh) move(pic, [{ transform: `translateY(${-h - 160}px) rotate(-0.25rad)` }, { transform: 'translateY(0) scale(1.1, .8)', offset: 0.62 }, { transform: 'translateY(-14px) scale(.96, 1.06)', offset: 0.8 }, { transform: 'none' }], { duration: 680, delay: 60, fill: 'backwards', easing: 'cubic-bezier(.4, 0, .6, 1)' });
  }

  /** The logo drawn in code, letter by letter. */
  balloons(fresh, w, h) {
    const big = Math.min(w * 0.37, h * 0.56);
    let n = 0;
    const line = (text, colors, size, top, tilt) => {
      const art = [...text].map((ch, i) => balloon(ch, colors[i], size, this.dpr));
      const gap = -size * 0.015;
      let x = (w - art.reduce((s, a) => s + a.letterWidth + gap, -gap)) / 2;
      art.forEach((a, i) => {
        a.style.cssText = `left:${x - a.pad}px;top:${top - a.pad}px;width:${a.width / this.dpr}px;height:${a.height / this.dpr}px;rotate:${tilt[i]}rad;--i:${n}`;
        this.logo.append(a);
        if (fresh) move(a, [{ transform: `translateY(${-h - 160}px) rotate(${rnd(-0.7, 0.7)}rad)` }, { transform: 'translateY(0) scale(1.14, .8)', offset: 0.62 }, { transform: 'translateY(-14px) scale(.95, 1.07)', offset: 0.8 }, { transform: 'none' }], { duration: 620, delay: 60 + n * 75, fill: 'backwards', easing: 'cubic-bezier(.4, 0, .6, 1)' });
        x += a.letterWidth + gap;
        n++;
      });
    };
    line('POP', [0, 1, 2], big, h * 0.05, [-0.09, 0.05, 0.08]);
    line('CADE', [3, 4, 0, 1], big * 0.82, h * 0.05 + big * 0.79, [-0.06, 0.04, -0.04, 0.07]);
  }

  place(b) { return [b.c * this.size, this.canvas.height - (this.rows - b.r) * this.size]; }

  frame(now) {
    if (this.root.hidden || !this.size) return false;
    const { g, size, canvas } = this;
    g.clearRect(0, 0, canvas.width, canvas.height);
    let more = false;
    for (const b of this.blocks) {
      if (b.gone || b.held) continue; // in his hand
      const p = (now - b.t0) / 720;
      if (p < 1) more = true;
      if (p <= 0) continue;
      const [x, y] = this.place(b);
      let top = y - (1 - bounce(clamp(p, 0, 1))) * (y + size * 2);
      let squash = p > 0.58 && p < 0.72 ? Math.sin(((p - 0.58) / 0.14) * Math.PI) * 0.2 : 0;
      if (b.hop) {
        const q = (now - b.hop) / 460;
        if (q >= 1) b.hop = 0;
        else { more = true; top -= Math.sin(Math.PI * q) * size * 0.55; squash = q > 0.86 ? (1 - q) * 1.1 : -Math.sin(Math.PI * q) * 0.06; }
      }
      const [w, h] = [size * (1 + squash * 0.7), size * (1 - squash)];
      g.drawImage(square({ c: b.color }, size), x + (size - w) / 2, top + size - h, w, h);
    }
    return more;
  }

  /** Tap a block to pop it. Another one drops in. */
  poke(e) {
    sound.unlock();
    const box = this.canvas.getBoundingClientRect();
    const [px, py] = [(e.clientX - box.left) * this.dpr, (e.clientY - box.top) * this.dpr];
    const hit = this.blocks.find((b) => { const [x, y] = this.place(b); return !b.gone && !b.held && performance.now() > b.t0 + 600 && px >= x && px < x + this.size && py >= y && py < y + this.size; });
    if (!hit) return;
    const size = this.size / this.dpr;
    const [x, y] = [box.left + (hit.c + 0.5) * size, box.top + (this.place(hit)[1] / this.dpr) + size / 2];
    hit.gone = true;
    this.fx.cubes(x, y, size, hit.color, 9, 1.3);
    this.fx.stars(x, y, 7, { power: 1.3 });
    this.fx.ring(x, y, size * 0.3, size * 1.3, { color: PAINT[hit.color].hi });
    sound.square(this.popped = ((this.popped || 0) + 1) % 12);
    buzz.go(12);
    setTimeout(() => { hit.gone = false; hit.color = Math.floor(rnd(0, 5)); hit.t0 = performance.now(); this.fx.wake(); }, 650);
  }
}
