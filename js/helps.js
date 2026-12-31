// Crowns that do their work without paying for it: what each of them shows when it does. The points of all the others are
// counted up by the pop itself (play.js). `e` is the event of the rules: `k` is the crown's place on the shelf.
import * as D from './demo.js';
import * as G from './rules.js';
import { INK, paintOf } from './art.js';
import { calm, rnd } from './fx.js';
import { buzz, sound } from './sound.js';
import { $, bump, middle, plural } from './ui.js';

const FRAME = 14; // the strip of bulbs around the board, in CSS pixels
const GREEN = { colors: ['#fff', '#b8ff9a', '#4fd35c'] };

const ICE = { colors: ['#fff', '#c9efff', '#6cc6ff'] };
const HOT = { colors: ['#fff6b0', '#ff9a2e'] };

// ================================================================ crowns of two builds

/** A square turns into a marble, hops, and rolls down off the board. */
function roll(play, i, color, wait) {
  const { css, fx } = play;
  const [x, y] = play.spot(i);
  const { hi, lite, base, deep } = paintOf(color);
  const [r, vx, vy, turn, at] = [css * 0.4, rnd(-150, 150), rnd(-330, -190), rnd(-9, 9), wait / 1000];
  play.fly({
    life: at + 0.95, front: true,
    draw(g, t) {
      const u = t - at;
      if (u < 0) return;
      g.globalAlpha = Math.min(1, (0.95 - u) * 6);
      g.translate(x + vx * u, y + vy * u + 1050 * u * u);
      g.fillStyle = INK; g.beginPath(); g.arc(0, 0, r + 2.4, 0, 7); g.fill();
      const ball = g.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
      ball.addColorStop(0, hi || lite); ball.addColorStop(0.55, base || lite); ball.addColorStop(1, deep);
      g.fillStyle = ball; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
      g.save(); g.rotate(turn * u); g.strokeStyle = 'rgba(255, 255, 255, .75)'; g.lineWidth = r * 0.24; g.lineCap = 'round';
      g.beginPath(); g.arc(0, 0, r * 0.52, 0.5, 2.6); g.stroke(); g.restore();
      g.fillStyle = 'rgba(255, 255, 255, .9)'; g.beginPath(); g.arc(-r * 0.36, -r * 0.42, r * 0.17, 0, 7); g.fill();
    },
  });
}
function marbles(play, cells, color) {
  const { from } = play;
  const far = (i) => (from ? Math.hypot(G.colOf(i) + 0.5 - from.c, G.rowOf(i) + 0.5 - from.r) : 0);
  cells.slice().sort((a, b) => far(a) - far(b)).forEach((i, k) => {
    const wait = 40 + far(i) * 45;
    if (calm()) play.fx.ring(...play.spot(i), play.css * 0.2, play.css * 0.7, { color: paintOf(color).lite, width: 7 }); else roll(play, i, color, wait);
    if (k < 9) play.later(wait, () => sound.square(k));
  });
}
/** An iron ball on a chain swings along a line, right through the stones in it. */
function swing(play, way, n, wait) {
  const { css, fx } = play;
  const [a, b] = G.endsOf(way, G.lineOf(way, n));
  const at = (k) => (way === 'row' ? play.fromBoard(FRAME + k * css, FRAME + (n + 0.5) * css) : play.fromBoard(FRAME + (n + 0.5) * css, FRAME + k * css));
  const [[x0, y0], [x1, y1]] = [at(a - 1.4), at(b + 1.4)];
  const [r, start, life] = [css * 0.6, wait / 1000, 0.5];
  play.fly({
    life: start + life, front: true,
    draw(g, t) {
      const p = (t - start) / life;
      if (p < 0 || p > 1) return;
      const [x, y] = [x0 + (x1 - x0) * p, y0 + (y1 - y0) * p - (way === 'row' ? css * 0.7 * (2 * p - 1) ** 2 : 0)];
      const [hx, hy] = way === 'row' ? [(x0 + x1) / 2, y0 - css * 9] : [x, y - css * 9];
      g.lineCap = 'round';
      for (const [color, wide, dash] of [[INK, css * 0.2, []], ['#aab4cf', css * 0.1, [css * 0.16, css * 0.16]]]) { g.strokeStyle = color; g.lineWidth = wide; g.setLineDash(dash); g.beginPath(); g.moveTo(hx, hy); g.lineTo(x, y); g.stroke(); }
      g.setLineDash([]);
      g.fillStyle = INK; g.beginPath(); g.arc(x, y, r + 2.6, 0, 7); g.fill();
      const iron = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
      iron.addColorStop(0, '#cdd6ea'); iron.addColorStop(0.4, '#6f7c9e'); iron.addColorStop(1, '#333c5c');
      g.fillStyle = iron; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      g.fillStyle = 'rgba(255, 255, 255, .8)'; g.beginPath(); g.arc(x - r * 0.36, y - r * 0.4, r * 0.16, 0, 7); g.fill();
    },
  });
}
/** What some of them do together with a pop: a Wrecking Ball, a Domino Run and Marbles. */
export function byPop(play, e) {
  const own = (id) => play.own(id);
  const hit = own('wrecker') < 0 ? [] : e.broke.filter((i) => e.cells.includes(i));
  if (hit.length) {
    play.hop(own('wrecker'), 'Wrecked!', HOT);
    const lines = [...e.rows.map((n) => ['row', n]), ...e.cols.map((n) => ['col', n])].filter(([way, n]) => G.lineOf(way, n).some((i) => hit.includes(i)));
    if (!calm()) lines.slice(0, 3).forEach(([way, n], k) => swing(play, way, n, k * 110));
    play.later(150, () => { sound.clang(); play.punch(5 + hit.length); buzz.go([14, 20, 30]); });
  }
  const tips = e.extra.filter(({ by }) => by === 'domino').length;
  if (tips) {
    play.hop(own('domino'), `+${plural(tips, 'line')}`, HOT);
    for (let k = 0; k < 7; k++) play.later(110 + k * 34, () => sound.rattle(k));
    play.later(330, () => play.punch(2 + tips * 2));
  }
  const { along = [], color } = e.how || {};
  if (along.length) { play.hop(own('marbles'), 'Roll!', { colors: ['#fff', paintOf(color).lite] }); marbles(play, along, color); }
}

export const HELPS = {
  /** All of its color rolls away, without a line. */
  marbles(play, e) {
    play.step(420, (fast) => {
      const { view: v } = play;
      const gone = new Map(e.cells.map((i) => [i, v.board[i]]));
      for (const i of e.cells) v.board[i] = null;
      for (const m of v.marks || []) if (e.saved.includes(m.i) && G.PARTS[m.way] === 'pop') m.off = true;
      play.paintLine();
      if (fast) return;
      play.hop(e.k, 'Roll!', { colors: ['#fff', paintOf(e.color).lite] });
      for (const i of e.cells) play.start('pop', i, 170, { cell: gone.get(i), wait: 20 });
      marbles(play, e.cells, e.color);
      buzz.go(16);
    });
  },
  /** A block out of a pocket hits what is in its way. */
  slingshot(play, e) {
    play.step(130, (fast) => {
      if (fast) return;
      play.hop(e.k, 'Bullseye!', HOT);
      const n = e.cells.length || 1;
      const [c, r] = e.cells.reduce((s, i) => [s[0] + (G.colOf(i) + 0.5) / n, s[1] + (G.rowOf(i) + 0.5) / n], [0, 0]);
      const [x, y] = play.fromBoard(FRAME + c * play.css, FRAME + r * play.css);
      play.fx.ring(x, y, play.css * 0.5, play.css * 3, { width: 13, color: '#fff', life: 0.42 });
      play.fx.label(x, y - play.css * 0.6, 'Smash!', { size: 30, colors: ['#fff', '#ffc41c'], life: 0.9, rise: 26, tilt: -0.08 });
      sound.smash();
      play.punch(6 + n);
      buzz.go([16, 20, 34]);
    });
  },
  /** A block sinks into squares of its own color. */
  jellymold(play, e) {
    play.step(90, (fast) => {
      if (fast) return;
      play.hop(e.k, 'Squish!', { colors: ['#fff', paintOf(e.color).lite] });
      for (const i of e.cells) { play.start('jelly', i, 520); play.fx.stars(...play.spot(i), 6, { power: 1, size: 13, colors: ['#fff', paintOf(e.color).hi], spread: play.css * 0.3 }); }
      sound.splat();
      buzz.go(14);
    });
  },
  /** All that is above the row comes down: the fall itself is the next event. */
  avalanche(play, e) {
    play.step(60, (fast) => {
      if (fast) return;
      play.hop(e.k, 'Avalanche!', ICE);
      const { view: v, map, fx, css } = play;
      if (!calm()) for (const i of map.cells) if (v.board[i] && Math.random() < 0.4) fx.stars(...play.spot(i), 1, { power: 0.5, size: 13, colors: ['#fff', '#d6f1ff'], spread: css * 0.4 });
      sound.rumble();
    });
  },
  /** The combo doesn't end. */
  slinky(play, e) {
    play.step(0, (fast) => {
      play.view.lamps = e.lamps;
      play.paintCombo();
      if (fast) return;
      play.hop(e.k, 'Goes on!', GREEN);
      sound.swat();
    });
  },
  /** Most of the combo sticks. */
  gluepot(play, e) {
    play.step(0, (fast) => {
      play.view.lamps = e.lamps;
      play.paintCombo();
      if (fast) return;
      play.hop(e.k, 'Sticks!', GREEN);
      sound.splat();
    });
  },
  /** A net flies from the shelf over the line it is about to pop. */
  safetynet(play, e) {
    play.step(430, (fast) => {
      if (fast) return;
      const { css, fx } = play;
      const [left, top] = play.fromBoard(FRAME, FRAME);
      const { way, n } = e.line;
      const [a, b] = G.endsOf(way, G.lineOf(way, n));
      play.from = play.middleOf(e.line);
      play.hop(e.k, 'Catch!', GREEN);
      if (way === 'row') fx.net(left + a * css, top + n * css, (b - a) * css, css); else fx.net(left + n * css, top + a * css, css, (b - a) * css);
      sound.throw();
      buzz.go(14);
    });
  },
  /** Nothing fits, and no heart is lost. */
  parachute(play, e) {
    play.step(1050, (fast) => {
      play.view.marks = play.view.moves = null;
      if (fast) { play.crumble(e.stones, true); return; }
      play.hop(e.k);
      play.fx.boom(...play.center(), 'Parachute!', { sub: 'You keep your heart', color: '#1eb2ff', lite: '#a8ecff', size: Math.min(50, innerWidth / 7.6), life: 1.5 });
      play.crumble(e.stones, false, 260);
      play.paintLine();
      play.later(750, () => play.sign(e.k, { spent: true }));
      sound.chute();
      buzz.go([20, 30, 20]);
    });
  },
  /** Slime drips off the shelf, and fills a gap. */
  slimejar(play, e) {
    const land = () => {
      play.view.board[e.i] = { c: e.c };
      play.from = { c: G.colOf(e.i) + 0.5, r: G.rowOf(e.i) + 0.5, color: e.c };
      play.paintLine();
    };
    play.step(430, (fast) => {
      if (fast) { land(); return; }
      const { fx, css } = play;
      const [x, y] = play.spot(e.i);
      const node = play.crownNode(e.k);
      const [fx0, fy0] = node ? middle(node) : [x, y - css * 3];
      play.hop(e.k, 'Slime!', { colors: ['#fff', '#d8ff5c', '#7cb812'] });
      fx.orb(fx0, fy0, x, y, { color: '#a8e02e', size: css * 0.62, life: 0.3 });
      play.must(300, () => {
        land();
        play.start('drop', e.i, 380);
        fx.ring(x, y, css * 0.3, css * 1.2, { width: 8, color: '#d8ff5c' });
        fx.stars(x, y, 6, { power: 0.9, size: 13, colors: ['#fff', paintOf(e.c).hi, '#d8ff5c'] });
        sound.splat();
        buzz.go(12);
      });
    });
  },
  /** A bar is broken, and coins fall out: they fly by themselves (gear.js). */
  lootbag(play, e) { play.step(0, (fast) => { if (!fast) play.hop(e.k); }); },
  /** One more swap. */
  skeletonkey(play, e) {
    play.step(0, (fast) => {
      const { swaps, bin } = play.node;
      play.view.swaps = e.swaps;
      swaps.textContent = e.swaps;
      bin.classList.remove('off');
      if (fast) return;
      play.hop(e.k, '+1 swap', GREEN);
      play.later(240, () => { bump(bin, 1.14, 320); sound.grow(); });
    });
  },
  /** One of the blocks that have just come pops a line. */
  claw(play, e) {
    play.step(0, (fast) => {
      if (fast) return;
      play.hop(e.k, 'Got one!', GREEN);
      const box = play.node.tray.getBoundingClientRect();
      const [x, y] = [box.left + (box.width * (e.slot + 0.5)) / play.view.tray.length, box.top + box.height / 2];
      play.later(180, () => {
        play.fx.ring(x, y, box.height * 0.2, box.height * 0.55, { width: 7, color: '#d4ff8a' });
        play.fx.stars(x, y, 6, { power: 0.9, size: 13, colors: ['#fff', '#d4ff8a', '#8ee84d'], spread: box.height * 0.25 });
        sound.crane();
      });
    });
  },
  /** His hand is on the player's side. */
  whiteglove(play, e) { D.helps(play, e); },
};

/** A Loaded Dice shows what the next pop pays. */
export function rolls(play, e) {
  play.step(60, (fast) => {
    play.sign(e.k, { text: e.up });
    if (fast) return;
    play.later(320, () => {
      const node = play.crownNode(e.k);
      if (!node || play.root.hidden) return;
      play.hop(e.k, e.up === 6 ? 'Six!' : '', { colors: ['#fff', '#ffe27a', '#ffb31a'] });
      bump($('.badge', node), 1.7, 420);
      sound.flip(e.up);
    });
  });
}
