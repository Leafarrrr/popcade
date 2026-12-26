// What only the last boss of a map does, and how it looks: Rivet's crane, Sprinkles in his tunnel, Sweetheart's broken
// hearts, Stoplight's lamp, the two bars of Spark & Splash, Mochi's box, and Bandit's reels. The rules for it are in
// rules.js, and Demo has a file of his own (demo.js).
//
// marks.js draws what is about to happen, and tricks.js shows it happen. Both have a table for each kind of thing, and
// here the last bosses add theirs: what hangs over a square (STICK), what makes squares tremble (UPSET, EDGY), what can
// be seen of a move that comes (PLAN), what the lamps do (LIGHTS), and how marks arrive (SHOWS). play.js calls the rest.
import * as G from './rules.js';
import * as arena from './arena.js';
import { FONT, INK, PIC, drawn, paintProp, picture, square, star } from './art.js';
import { BLUE, RED, SIGNS as SIGN } from './bosses.js';
import { calm, clamp, coinArt, out, rnd } from './fx.js';
import { EDGY, LIGHTS, OUT, PLAN, STICK, UPSET, above, drawOut, seen, shadow } from './marks.js';
import { buzz, sound } from './sound.js';
import { COMES, GOLDEN, SHOWS, arrive, done, feet, goHome, shade, swing, topple } from './tricks.js';
import { $, $$, middle } from './ui.js';

const isStone = (cell) => cell?.k === 'stone';
/** What the last bar of these phases can do besides its attack. */
const trickOf = (play) => G.phaseOf(play.run, play.view.bar).trick;
/** A place on the board, in squares from its top left corner, as a place on the page. */
const onPage = (play, c, r) => play.fromBoard(play.frameWide + c * play.css, play.frameWide + r * play.css);
/** The board as it would be with the block in hand, once its lines have popped. */
const boardWith = (play, ghost) => (ghost ? G.boardAfter(play.run, play.drag.slot, ghost.r, ghost.c, ghost) : play.view.board);
/** The boss does something with his whole body. */
const act = (play, frames, ms = 520) => swing(play.node.face, [{ transform: 'none' }, ...frames, { transform: 'none' }], { duration: ms, easing: 'ease-in-out' });

/** He throws stones at these squares, from (x, y) on the page: in a bow, one after the other. */
function hurl(play, cells, x, y, T, gap = 70) {
  const { view: v, css: s, fx } = play;
  const art = square(play.look(play.stoneAt({})), s * fx.dpr);
  cells.forEach((i, k) => {
    const [tx, ty] = play.spot(i);
    play.fly({
      wait: k * gap, life: T / 1000, front: true,
      draw(g, t, p) {
        shade(g, tx, ty, s, p * p);
        g.translate(x + (tx - x) * p, y + (ty - y) * p - Math.sin(Math.PI * p) * s * 1.6); g.rotate(6.283 * (1 - p));
        const q = s * (0.5 + 0.5 * p);
        g.drawImage(art, -q / 2, -q / 2, q, q);
      },
    });
    play.must(k * gap + T, () => { v.board[i] = play.stoneAt({}); play.start('drop', i, 360); play.paintLine(); if (k < 4) sound.stone(k); buzz.go(10); });
  });
}

// ================================================================ Rivet's crane

const [ROLL, AWAY] = [760, 620]; // ms, for the trolley to come in and to go
const HANG = 1.02;               // how far under the edge of the board his load hangs, in squares

const craneOf = (play) => play.view.moves?.find((m) => m.k === 'crane' && !m.off);
/** The first and the last column that his load can hang over: its left side, that is. */
const reachOf = (m) => { const all = G.spotsOf(m); return [all[0], all[all.length - 1]]; };
/** The column it hangs over now. */
const columnOf = (c) => G.spotsOf(c.m).reduce((a, b) => (Math.abs(b - c.x) < Math.abs(a - c.x) ? b : a));

/** The crane goes on: it rolls in, swings from side to side, waits where it was let go, or rolls away again. */
function runCrane(play, now) {
  const m = craneOf(play);
  let c = play.crane;
  if (m && (!c || c.away)) c = play.crane = { m, t0: now, last: now, phase: Math.random() < 0.5 ? 0 : Math.PI, x: 0, off: 0, tilt: 0, load: true };
  if (!c) return null;
  if (m) c.m = m; else if (c.load) c.away ||= now; // it was called off
  const dt = clamp((now - c.last) / 1000, 0, 0.05);
  c.last = now;
  const [low, high] = reachOf(c.m);
  const amp = (high - low) / 2;
  const was = c.x + c.off;
  if (c.held) c.x = c.held.from + (c.held.to - c.held.from) * out(clamp((now - c.held.t0) / 130, 0, 1));
  else if (!c.away) {
    if (now > c.t0 + ROLL && amp) c.phase += (dt * (3.4 + 0.4 * Math.min(4, play.view.bar)) * (calm() ? 0.6 : 1)) / amp; // so many columns a second, in the middle
    c.x = low + amp * (1 - Math.cos(c.phase));
  }
  const go = c.away ? clamp((now - c.away) / AWAY, 0, 1) : 0;
  c.off = go * go * (play.map.w + 4) - (1 - out(clamp((now - c.t0) / ROLL, 0, 1))) * (play.map.w / 2 + 5);
  // What hangs there lags behind, and swings.
  const v = dt ? (c.x + c.off - was) / dt : 0;
  c.tilt += (clamp(-v * 0.03, -0.22, 0.22) - c.tilt) * (1 - Math.exp(-dt * 8));
  if (go >= 1) play.crane = null;
  return play.crane;
}

/** His trolley, on the frame of the board: yellow, with black stripes, and two wheels. (x, y) is its middle. */
function drawTrolley(g, x, y, k) {
  g.save();
  g.translate(x, y); g.scale(k, k);
  for (const d of [-1, 1]) for (const [r, color] of [[8.5, INK], [5, '#c7cfe6']]) { g.fillStyle = color; g.beginPath(); g.arc(d * 15, 7, r, 0, 7); g.fill(); }
  g.fillStyle = INK; g.beginPath(); g.roundRect(-31, -17, 62, 22, 7); g.fill();
  g.beginPath(); g.roundRect(-27.5, -13.5, 55, 15, 4); g.fillStyle = '#ffc41c'; g.fill(); g.clip();
  g.fillStyle = INK;
  for (let q = -3; q < 5; q++) { g.beginPath(); g.moveTo(q * 16, -14); g.lineTo(q * 16 + 8, -14); g.lineTo(q * 16 - 2, 2); g.lineTo(q * 16 - 10, 2); g.closePath(); g.fill(); }
  g.restore();
}
/** Something hangs from here to there. */
function cable(g, k, ...points) {
  g.lineCap = g.lineJoin = 'round';
  for (const [wide, color] of [[6, INK], [2.4, '#c7cfe6']]) { g.strokeStyle = color; g.lineWidth = wide * k; g.beginPath(); points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }
}

/** Where his load would come down now: broken lines around its squares, gold on lines that it would fill, red where it would smash in. */
function drawLanding(play, g, now, { cells, smash, rows, cols }, alpha) {
  const { cell: s, pad, map } = play;
  const good = rows.length + cols.length > 0;
  if (good) {
    g.globalAlpha = alpha * (0.3 + 0.16 * Math.sin(now / 110)); g.fillStyle = '#ffe14a';
    for (const i of new Set([...rows.flatMap((n) => map.rows[n]), ...cols.flatMap((n) => map.cols[n])])) { g.beginPath(); g.roundRect(pad + G.colOf(i) * s + 1, pad + G.rowOf(i) * s + 1, s - 2, s - 2, s * 0.18); g.fill(); }
  }
  g.globalAlpha = alpha;
  g.lineWidth = Math.max(2, s * 0.06); g.setLineDash([s * 0.17, s * 0.12]); g.lineDashOffset = -now / 40;
  g.strokeStyle = good ? '#fff6b0' : smash ? '#ff5a6c' : '#ffd9a0';
  for (const i of cells) { g.beginPath(); g.roundRect(pad + (G.colOf(i) + 0.09) * s, pad + (G.rowOf(i) + 0.09) * s, s * 0.82, s * 0.82, s * 0.17); g.stroke(); }
  g.setLineDash([]);
}

function drawCrane(play, g, now, ghost) {
  const c = runCrane(play, now);
  if (!c) return;
  const { cell: s, pad, run, map, near } = play;
  const { m } = c;
  const k = s / 41;
  const [mid, rail] = [pad + (c.x + c.off + m.wide / 2) * s, 17 * k + play.dpr];
  c.fall = c.ball = null;
  g.save();
  if (c.load && !c.away) {
    const board = G.strewn(run, boardWith(play, ghost));
    const col = columnOf(c);
    c.fall = G.fallOf(run, m, col, board);
    if (m.ball) { const next = board.slice(); for (const i of c.fall.cells) next[i] = play.stoneAt(); c.ball = G.ballOf(m, col, next).cells; }
    if (!c.held) drawLanding(play, g, now, c.fall, clamp((now - c.t0 - ROLL / 2) / 300, 0, 1) * (0.55 + 0.35 * near));
  }
  const lag = c.tilt * s * 1.5;
  if (m.ball && (c.load || c.away)) {
    // A wrecking ball swings along on the other side.
    const [low, high] = reachOf(m);
    const x = pad + ((1 - (c.x - low) / Math.max(1, high - low)) * (map.w - 2) + 1 + c.off) * s;
    cable(g, k, [x, rail], [x - lag, pad + s * 0.4]);
    if (c.load) { g.save(); g.globalAlpha = 0.72 + 0.2 * near; g.translate(x - lag, pad + s * 0.95); g.rotate(-0.62 - c.tilt); paintProp(g, 'ball', 0, 0, s * 1.75, 0.45, 0.66); g.restore(); }
    drawTrolley(g, x, rail, k * 0.8);
  }
  cable(g, k, [mid, rail], [mid + lag * 0.6, pad + s * 0.24]);
  if (c.load) {
    // Over the block in hand it gets out of the way of the eyes.
    const over = ghost?.cells.some((i) => G.rowOf(i) < HANG + m.high && G.colOf(i) > c.x - 1 && G.colOf(i) < c.x + m.wide);
    g.save();
    g.translate(mid + lag, pad + HANG * s); g.rotate(c.tilt * 0.6);
    for (const d of m.wide > 1 ? [-1, 1] : [0]) cable(g, k * 0.8, [-lag * 0.4, -s * 0.2], [d * (m.wide / 2 - 0.35) * s, s * 0.12]);
    g.globalAlpha = (0.68 + 0.22 * near) * (over ? 0.5 : 1);
    const art = square({ c: -1, k: 'stone', s: 'girder' }, s);
    for (let r = 0; r < m.high; r++) for (let q = 0; q < m.wide; q++) g.drawImage(art, (q - m.wide / 2) * s, r * s, s, s);
    g.restore();
  }
  paintProp(g, 'hook', mid + lag * 0.6, pad + s * 0.08, s * 0.98, 0.52, 0);
  drawTrolley(g, mid, rail, k);
  g.restore();
}
/** What his load would smash, or his ball hit, trembles. */
UPSET.crane = (play, m, now, { shiver }) => {
  const c = play.crane;
  if (!c?.fall || c.held) return;
  const { cells, smash, rows, cols } = c.fall;
  if (smash) for (const i of cells) shiver(i, 1.3);
  if (!(rows.length + cols.length)) for (const i of c.ball || []) shiver(i);
};

const falling = {
  /** He lets go of his load, and it falls. */
  crane(play, e) {
    const T = 430;
    play.step(T + (e.good ? 130 : 380), (fast) => {
      const { view: v, fx, css: s } = play;
      const c = play.crane;
      const [col, row] = [Math.min(...e.cells.map(G.colOf)), Math.min(...e.cells.map(G.rowOf))];
      done(play, 'crane');
      const land = () => {
        const had = e.cells.map((i) => v.board[i]);
        for (const i of e.cells) v.board[i] = e.stones.includes(i) ? play.stoneAt({}) : { c: -1, k: 'beam' };
        play.paintLine();
        return had;
      };
      if (e.good) play.cheer = ['Perfect drop!', 'His girders, your points'];
      if (fast) { land(); play.crane = null; return; }
      if (c) { c.load = false; c.away = performance.now() + T * 0.7; }
      const [x0, y0] = onPage(play, e.at, HANG);
      const [, y1] = onPage(play, col, row);
      const art = square({ c: -1, k: 'stone', s: 'girder' }, s * fx.dpr);
      play.fly({
        life: T / 1000, front: true,
        draw(g, t, p) {
          const y = y0 + (y1 - y0) * p * p;
          for (const i of e.cells) shade(g, ...play.spot(i), s, p);
          for (const i of e.cells) g.drawImage(art, x0 + (G.colOf(i) - col) * s, y + (G.rowOf(i) - row) * s, s, s);
        },
      });
      sound.fly();
      act(play, [{ transform: 'translateY(-10px) rotate(-10deg) scale(1.12)', offset: 0.3 }, { transform: 'translateY(9px) rotate(8deg) scale(1.2, .9)', offset: 0.62 }], 620);
      play.must(T, () => {
        const had = land();
        const spots = e.cells.map((i) => play.spot(i));
        const [cx, cy] = [0, 1].map((k) => spots.reduce((sum, p) => sum + p[k], 0) / spots.length);
        e.cells.forEach((i, k) => {
          play.start('jelly', i, 420);
          if (!had[k]) return;
          if (isStone(had[k])) play.rubble(i, had[k]); else fx.cubes(...play.spot(i), s * 0.9, had[k].c, 5, 1.15);
        });
        const floor = Math.max(...spots.map((p) => p[1]));
        for (const [x, y] of spots) if (y === floor) fx.stars(x, y + s * 0.42, 3, { size: 14, power: 1, colors: ['#ffd9a0', '#fff'], spread: s * 0.3 });
        fx.ring(cx, cy, s * 0.7, s * 3.4, { width: 14, color: '#ffd9a0' });
        play.waves.push({ x: col + (G.colOf(e.cells[e.cells.length - 1]) - col + 1) / 2, y: row + 0.5, t0: performance.now(), power: 0.5 });
        play.punch(e.smash ? 11 : 8);
        sound.clang(); sound.thud();
        if (e.smash) { sound.smash(); fx.label(cx, cy - s * 0.9, 'Crash!', { size: 32, colors: ['#fff', '#ff8a5a'], life: 0.95, rise: 18, tilt: -0.08 }); }
        buzz.go([30, 16, 40]);
      });
      arena.cue('champHook');
    });
  },
  /** And his wrecking ball hits what it finds on the other side. */
  ball(play, { left, cells, broke }) {
    const T = 600;
    const all = [...cells, ...broke];
    play.step(T + 420, (fast) => {
      const { view: v, fx, css: s, map } = play;
      const hit = () => {
        const had = all.map((i) => v.board[i]);
        for (const i of broke) v.board[i] = null;
        for (const i of cells) v.board[i] = play.stoneAt({});
        play.paintLine();
        return had;
      };
      if (fast) { hit(); return; }
      const top = all.length ? Math.min(...all.map(G.rowOf)) : map.h - 2;
      const [x, y] = onPage(play, left + 1, Math.min(top, map.h - 2) + 1);
      COMES.rivet(play, 0, T, x, y, s * 0.8);
      play.must(T, () => {
        const had = hit();
        all.forEach((i, k) => {
          if (broke.includes(i)) { play.start('pop', i, 220, { cell: had[k] }); play.rubble(i, had[k]); return; }
          play.start('drop', i, 380);
          fx.cubes(...play.spot(i), s * 0.8, had[k]?.c ?? -1, 5, 1.1);
        });
        fx.ring(x, y, s * 0.6, s * 3, { width: 14, color: '#fff' });
        fx.label(x, y - s * 1.2, all.length ? 'Wham!' : 'Missed!', { size: 32, colors: all.length ? ['#fff', '#ff8a5a'] : ['#fff', '#b8ff9a'], life: 0.95, rise: 18, tilt: 0.08 });
        play.punch(all.length ? 11 : 4);
        sound.smash();
        if (broke.length) sound.shatter(broke.length);
        buzz.go([40, 20, 50]);
      });
    });
  },
};

// ================================================================ Sprinkles in his tunnel

/** He is after this square: there he is, see-through, right over it. */
STICK.burrow = (play, g, m, x, y, now, p, alpha) => {
  const { cell: s } = play;
  g.globalAlpha = alpha * seen(play);
  drawOut(g, 'mouse', x + s / 2, y + s * 0.93, s, { up: above(play, now, m.i, p) + 0.12, turn: 0.06 * Math.sin(now / 240) });
};
/** The squares he eats with the next block that is placed. `ghost`: as if that were the block in hand. */
function nibbles(play, ghost) {
  const { fight: { guest }, seq, view: v } = play;
  if (!guest || seq.busy || v.board[guest.i]?.k !== 'mouse' || ghost?.men.includes(guest.i)) return [];
  const board = boardWith(play, ghost).slice();
  const food = (i) => !!board[i] && !isStone(board[i]);
  const all = [];
  let { i, d } = guest;
  while (all.length < guest.eats) {
    const [to, way] = G.nose(i, d, food);
    if (to < 0) break;
    all.push(to);
    board[i] = null; board[to] = v.board[guest.i];
    [i, d] = [to, way];
  }
  return all;
}
EDGY.push((play, now, { shiver, ghost }) => { for (const i of nibbles(play, ghost)) shiver(i, 1.2); });

/** He dives out of his picture, right into your squares. If the one he was after has popped, he stays where he is. */
SHOWS.burrow = (play, all) => {
  const [m] = all;
  const T = 470;
  return {
    ms: m.open ? T + 260 : 60,
    go(at) {
      if (!m.open) { play.must(at, () => arrive(play, m, false)); return; }
      const { css: s, fx, node: { face } } = play;
      const [x0, y0] = middle(face);
      const [x1, y1] = feet(play, m.i, 1);
      const [big, small] = [face.offsetHeight, s * OUT.mouse.high];
      const img = picture(OUT.mouse.pic);
      play.must(at, () => { play.out = 'mouse'; play.outAt = m.i; face.style.opacity = 0; });
      play.fly({
        wait: at, life: T / 1000, front: true,
        draw(g, t, p) {
          if (!img) return;
          const h = big + (small - big) * p;
          const w = (h * img.naturalWidth) / img.naturalHeight;
          shade(g, x1, y1 - s * 0.4, s, p);
          g.translate(x0 + (x1 - x0) * p, y0 + (y1 - h / 2 - y0) * p - Math.sin(Math.PI * p) * 90); g.rotate(-6.283 * p);
          g.drawImage(img, -w / 2, -h / 2, w, h);
        },
      });
      play.later(at, () => sound.fly());
      play.must(at + T, () => {
        const was = play.view.board[m.i];
        arrive(play, m, true);
        play.view.fed = 1;
        play.start('drop', `m${m.i}`, 420);
        const [x, y] = play.spot(m.i);
        fx.cubes(x, y, s * 0.8, was?.c ?? 3, 8, 1.1);
        fx.ring(x, y, s * 0.4, s * 1.8, { width: 9 });
        fx.label(x, y - s * 1.1, 'Crunch!', { size: 24, colors: ['#fff6a0', '#ffc41c'], life: 0.85, rise: 14, tilt: -0.08 });
        sound.chomp(2); play.punch(4); buzz.go([16, 20, 16]);
      });
    },
  };
};

const eating = {
  /** A block is placed, and he eats on: from square to square, and he gets fatter all the time. */
  gnaw(play, { steps }) {
    const T = steps.length > 2 ? 190 : 230;
    steps.forEach(({ from, to, c }, k) => play.step(T, (fast) => {
      const { view: v, fx, css: s } = play;
      const was = v.board[to];
      v.board[from] = null;
      v.board[to] = { c: -1, k: 'mouse' };
      v.fed++;
      play.outAt = to;
      play.paintLine();
      if (fast) return;
      play.start('step', `m${to}`, T * 1.15, { dx: G.colOf(from) - G.colOf(to), dy: G.rowOf(from) - G.rowOf(to), high: 0.5 });
      if (was) play.start('lie', to, (T * 0.75) / 0.72, { was });
      const [x, y] = play.spot(to);
      fx.cubes(x, y, s * 0.75, c, 5, 0.95, T * 0.75);
      play.later(T * 0.75, () => { sound.chomp(1); buzz.go(9); });
      if (k === steps.length - 1 && steps.length > 1) fx.label(x, y - s * 1.2, 'Munch munch!', { size: 20, colors: ['#fff6a0', '#ffc41c'], life: 0.8, rise: 12, tilt: 0.06, wait: T * 0.75 });
    }));
  },
  /** Nothing left to eat, or his line has popped: he faints, and all of it comes back out. */
  faint(play, { i, ate, popped, gain }) {
    play.step(popped ? 560 : 860, (fast) => {
      const { view: v, fx, css: s } = play;
      v.fed = 0;
      if (v.board[i]?.k === 'mouse') v.board[i] = null;
      play.paintLine();
      if (fast) return;
      const [x, y] = play.spot(i);
      if (!popped) {
        play.leaving = true;
        goHome(play, 'mouse', i, true, 180);
        const [cx, cy] = play.center();
        fx.boom(cx, cy - s * 0.8, 'Out of snacks!', { ...GOLDEN, sub: 'Now it all comes back out', size: Math.min(44, innerWidth / 9), life: 1.15 });
        play.punch(5);
      }
      const [tx, ty] = middle(play.node.face);
      const many = Math.min(18, ate.length);
      for (let k = 0; k < many; k++) {
        const { c } = ate[ate.length - 1 - k];
        fx.orb(x, y, tx, ty, { art: square({ c: c < 0 ? 1 : c }, s * 0.5 * fx.dpr), size: s * 0.5, life: 0.5, wait: 60 + k * 26, bend: rnd(-150, 150) });
        if (k < 6) play.later(60 + k * 60, () => sound.square(k));
      }
      fx.cubes(x, y, s * 0.8, ate[0]?.c ?? 1, 8, 1.3);
      play.throwNumber(gain, x, clamp(y - s, 120, innerHeight - 200), popped ? 60 : 240);
      buzz.go([20, 20, 20, 20, 40]);
    });
  },
  /** He has had enough, and goes home. Behind him his tunnel is full of sugar. */
  spit(play, { i, cells }) {
    const [T, GAP] = [380, 60];
    play.step(T + GAP * cells.length + 220, (fast) => {
      const { view: v, fx, css: s } = play;
      v.fed = 0;
      v.board[i] = null;
      if (fast) { for (const k of cells) v.board[k] = play.stoneAt({}); play.paintLine(); return; }
      const [x, y] = play.spot(i);
      play.leaving = true;
      goHome(play, 'mouse', i, false, 120);
      fx.label(x, y - s, 'Burp!', { size: 28, colors: ['#fff', '#ffc1e6'], life: 1, rise: 20, tilt: -0.1 });
      sound.splat();
      hurl(play, cells, x, y, T, GAP);
      if (cells.length) play.later(T, () => play.punch(4));
    });
  },
};

// ================================================================ Sweetheart's broken hearts

// Each of her hearts has a color of its own, so that everyone sees which two halves belong together.
const TINTS = [null, '#8a2bff', '#ff9a00'];
const TEAR = [[0, -0.5], [0.075, -0.25], [-0.07, -0.07], [0.08, 0.13], [-0.03, 0.3], [0, 0.6]];
/** The left side (-1) or the right one (1) of a heart that is `h` high, torn apart down its middle, or all of it (0). Null while the picture is loading. */
function tornArt(side, k, h) {
  const img = picture('props/heart');
  if (!img) return null;
  const w = (h * img.naturalWidth) / img.naturalHeight;
  return drawn(`torn|${side}|${k}`, w * 1.16, h * 1.16, (g, W, H) => {
    g.translate(W / 2, H / 2);
    const tear = () => TEAR.forEach(([x, y], n) => (n ? g.lineTo(x * h, y * h) : g.moveTo(x * h, y * h)));
    g.save();
    if (side) { g.beginPath(); tear(); g.lineTo(side * W, H); g.lineTo(side * W, -H); g.closePath(); g.clip(); }
    g.drawImage(img, -w / 2, -h / 2, w, h);
    if (TINTS[k]) { g.globalCompositeOperation = 'source-atop'; g.globalAlpha = 0.55; g.fillStyle = TINTS[k]; g.fillRect(-W, -H, W * 2, H * 2); }
    g.globalCompositeOperation = 'source-atop'; g.globalAlpha = 1; g.strokeStyle = INK; g.lineWidth = h * 0.13; g.lineJoin = 'round';
    if (side) { g.beginPath(); tear(); g.stroke(); }
    g.restore();
  });
}
/** One half, with its own middle on (x, y); `whole`: with the middle of the heart there. `sharp`: how high the picture is that gets shrunk. */
function drawTorn(g, side, k, x, y, h, turn, sharp, whole = false) {
  const art = tornArt(side, k % TINTS.length, sharp);
  if (!art) return;
  const z = h / sharp;
  g.save();
  g.translate(x, y); g.rotate(turn); g.scale(z, z);
  g.drawImage(art, -art.width / 2 - (whole ? 0 : side * art.width * 0.19), -art.height / 2);
  g.restore();
}
/** Two quick beats, and a rest. */
const beating = (now, k = 0) => { const t = ((now + k * 310) / 1050) % 1; return 1 + 0.13 * (Math.exp(-(((t - 0.12) / 0.05) ** 2)) + 0.7 * Math.exp(-(((t - 0.3) / 0.06) ** 2))); };

STICK.half = (play, g, m, x, y, now, p, alpha) => {
  const { cell: s } = play;
  g.globalAlpha = alpha * (0.78 + 0.2 * play.near);
  drawTorn(g, m.side, m.g, x + s / 2, y + s / 2 - above(play, now, m.i, p) * s * 0.4, s * 1.16 * beating(now, m.g), m.side * 0.16, s * 1.2);
};
/** A half that has popped waits for the other one, where it was. */
function drawTornOnes(play, g, now) {
  const { view: v, cell: s, pad } = play;
  for (const m of play.landing ? [] : v.marks || []) {
    if (m.way !== 'half' || !m.off) continue;
    g.globalAlpha = 0.74 + 0.2 * Math.sin(now / 210);
    drawTorn(g, m.side, m.g, pad + (G.colOf(m.i) + 0.5) * s, pad + (G.rowOf(m.i) + 0.5 - 0.1 * Math.sin(now / 320)) * s, s * 0.92, m.side * 0.16 + 0.08 * Math.sin(now / 260), s * 1.2);
  }
}
/** These marks are done with. It gives them back. */
function strikeOut(play, which) {
  const { view: v } = play;
  const all = (v.marks || []).filter(which);
  v.marks = v.marks?.filter((m) => !which(m)) || null;
  if (!v.marks?.length) v.marks = null;
  return all;
}
/** Small hearts go up from here. */
function flutter(play, x, y, n, wait = 0) {
  const img = picture('props/heart');
  for (let k = 0; img && k < n; k++) play.fx.pic(x + rnd(-1.6, 1.6) * play.css, y + rnd(-0.6, 0.9) * play.css, img, { height: rnd(16, 30), life: rnd(0.8, 1.3), wait: wait + k * 45, rise: rnd(60, 130), tilt: rnd(-0.4, 0.4) });
}

/** Nobody popped a half in time: both of them turn to stone. */
SHOWS.half = (play, all) => {
  const T = 280;
  const open = all.filter((m) => m.open);
  return {
    ms: open.length ? T + 240 : 60,
    go(at) {
      play.later(at, () => sound.crack());
      for (const m of all) {
        play.must(at + (m.open ? T : 0), () => {
          arrive(play, m, true);
          if (!m.open) return;
          play.start('drop', m.i, 380);
          play.fx.cubes(...play.spot(m.i), play.css * 0.7, 0, 6, 1.1);
        });
      }
      if (open.length) play.later(at + T, () => { sound.stone(1); play.punch(4); buzz.go([16, 20, 16]); });
    },
  };
};

const loving = {
  /** Both halves in time: they fly together, and the heart is whole again. */
  whole(play, { g: k, cells }) {
    const JOIN = 380;
    play.step(1000, (fast) => {
      const two = strikeOut(play, (m) => m.way === 'half' && m.g === k);
      if (fast) return;
      const { fx, css: s } = play;
      const spots = cells.map((i) => play.spot(i));
      const [cx, cy] = play.center();
      const [mx, my] = [0, 1].map((n) => (spots[0][n] + spots[1][n]) / 2 * 0.5 + (n ? cy : cx) * 0.5);
      const sharp = s * 2.7 * fx.dpr;
      play.fly({
        life: 1.15, front: true,
        draw(g, t, p) {
          const q = clamp((t * 1000) / JOIN, 0, 1);
          const e = q * q * (3 - 2 * q);
          const after = Math.max(0, t - JOIN / 1000);
          const h = s * (1.1 + 1.5 * e) * (after ? 1 + 0.2 * Math.exp(-3.4 * after) * Math.cos(after * 17) : 1);
          g.globalAlpha = p > 0.84 ? (1 - p) / 0.16 : 1;
          if (after) { drawTorn(g, 0, k, mx, my, h, 0, sharp, true); return; }
          spots.forEach(([x, y], n) => {
            const side = two[n]?.side ?? (n ? 1 : -1);
            const apart = side * h * 0.2 * (1 - e);
            drawTorn(g, side, k, x + (mx - x) * e + apart, y + (my - y) * e - Math.sin(Math.PI * q) * s * 0.7, h, side * 0.16 * (1 - e) + side * 6.283 * (1 - e) * e, sharp, true);
          });
        },
      });
      sound.fly();
      play.later(JOIN, () => {
        fx.boom(mx, my - s * 2.1, 'Whole again!', { color: '#ff4f94', lite: '#ffc0dc', size: Math.min(44, innerWidth / 9), life: 0.85 });
        fx.ring(mx, my, s * 0.6, s * 3.4, { width: 14, color: '#ff8fb8' });
        fx.flash(0.18, '#ff8fb8');
        flutter(play, mx, my, 9, 40);
        sound.heart(); sound.ding(); play.punch(5); buzz.go([30, 60, 40]);
      });
      arena.cue('champLove');
    });
  },
  /** Only one half in time. The other one breaks, and she cries. */
  cry(play, { hearts, cells }) {
    const T = 380;
    play.step(T + 260, (fast) => {
      const { view: v, fx, css: s } = play;
      const alone = strikeOut(play, (m) => m.way === 'half' && hearts.includes(m.g)).filter((m) => !m.off);
      const put = () => { for (const i of cells) v.board[i] = play.stoneAt({}); play.paintLine(); };
      if (fast) { put(); return; }
      for (const m of alone) {
        const [x, y] = play.spot(m.i);
        play.fly({ life: T / 1000, front: true, draw(g, t, p) { drawTorn(g, m.side, m.g, x + Math.sin(t * 78) * s * 0.09 * p, y - s * 0.1, s * (1.06 + 0.24 * p), m.side * 0.16 + Math.sin(t * 60) * 0.12 * p, s * 1.4 * fx.dpr); } });
      }
      act(play, [-1, 1, -1, 1, -1, 1].map((d) => ({ transform: `translateX(${d * 5}px) rotate(${d * 7}deg) scale(1.08, .96)` })), 560);
      play.must(T, () => {
        put();
        cells.forEach((i) => { const [x, y] = play.spot(i); play.start('drop', i, 380); fx.cubes(x, y, s * 0.8, 0, 9, 1.3); fx.label(x, y - s * 0.9, 'Snap!', { size: 26, colors: ['#fff', '#ff8fb8'], life: 0.85, rise: 16, tilt: -0.1 }); });
        sound.crack(); play.later(70, () => sound.stone(2)); play.punch(5); buzz.go([20, 30, 20]);
      });
    });
  },
};

// ================================================================ Stoplight's lamp

const needOf = (play) => G.phaseOf(play.run, play.view.bar).trick.need || 1;
/** On red the lamps around the board are red. On green every line that pops lights up some of them, from the top on, and once all of them are lit he is out. */
LIGHTS.stoplight = (play, now) => {
  const { view: { lamp }, map, pad, cell: s, drag } = play;
  if (!lamp) return null;
  if (lamp.on === 'red') {
    const beat = drag?.ghost?.n ? 70 : 330; // about to pop on red? Careful!
    return () => ({ k: 0.66 + 0.34 * Math.sin(now / beat), hue: 'red' });
  }
  const [mx, my] = [pad + (map.w * s) / 2, pad + (map.h * s) / 2];
  const lit = lamp.n / needOf(play);
  const next = drag?.ghost?.n ? Math.min(1, (lamp.n + drag.ghost.n) / needOf(play)) : lit;
  return (x, y) => {
    const at = (Math.atan2(x - mx, my - y) / 6.2832 + 1) % 1; // from the top, the way a clock goes
    if (at < lit) return { k: 1, hue: 'gold' };
    return { k: at < next ? 0.6 + 0.4 * Math.sin(now / 80) : 0.62 + 0.2 * Math.sin(now / 300 + at * 6.2832 * 3), hue: at < next ? 'gold' : 'green' };
  };
};
/** His picture with the green light on, and his eyes in it. */
let greenFace = null;
function greenPicture() {
  const img = picture('bosses/stoplight');
  if (greenFace || !img) return greenFace;
  const [w, h] = [img.naturalWidth, img.naturalHeight];
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d');
  g.drawImage(img, 0, 0);
  const r = h * 0.085;
  const disc = (x, y, size, color) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, size, 0, 7); g.fill(); };
  // Red is off…
  disc(w * 0.51, h * 0.373, r, '#3b3d49');
  g.fillStyle = 'rgba(255, 255, 255, .3)'; g.beginPath(); g.ellipse(w * 0.51 - r * 0.35, h * 0.373 - r * 0.4, r * 0.3, r * 0.18, -0.5, 0, 7); g.fill();
  // …and green is on.
  g.save(); g.translate(w * 0.503, h * 0.767);
  g.shadowColor = '#4dff7a'; g.shadowBlur = 26; disc(0, 0, r * 1.06, '#25d850'); disc(0, 0, r * 1.06, '#25d850'); g.shadowBlur = 0;
  g.fillStyle = '#fff';
  for (const d of [-1, 1]) { g.beginPath(); g.moveTo(d * 0.62 * r, -0.3 * r); g.lineTo(d * 0.14 * r, 0.02 * r); g.quadraticCurveTo(d * 0.3 * r, 0.42 * r, d * 0.56 * r, 0.2 * r); g.closePath(); g.fill(); }
  g.restore();
  greenFace = canvas.toDataURL();
  return greenFace;
}
/** He looks like his light. While he is knocked out, he has a picture for that. */
function lightUp(play) {
  if (play.foe.id !== 'stoplight') return;
  const { view: v } = play;
  const want = v.knock || !v.lamp ? '' : v.lamp.on;
  if (play.litAs === want) return;
  const src = want === 'green' ? greenPicture() : 'img/bosses/stoplight.webp';
  if (want && !src) return; // the picture is still loading
  play.litAs = want;
  if (want) $('img', play.node.face).src = src;
}

const traffic = {
  /** His light changes. The first time, it says what that means. */
  lamp(play, { on, first }) {
    const quick = first || G.phaseOf(play.run, play.view.bar).trick.lamp === 2; // in the last bar it changes with every block
    const news = !play.spoke.has(`light ${on}`);
    play.spoke.add(`light ${on}`);
    play.step(news ? 1000 : quick ? 130 : 420, (fast) => {
      play.view.lamp = { on, n: 0 };
      play.paintLine();
      play.paintCombo();
      play.paintFever(); // the glow behind the board has the color of his light
      if (fast) return;
      const { fx, css: s, node: { face } } = play;
      const [x, y] = middle(face);
      const green = on === 'green';
      const color = green ? '#3dff6e' : '#ff4a4a';
      act(play, green ? [{ transform: 'translateY(-13px) scale(1.14)', offset: 0.35 }, { transform: 'translateY(0) scale(1.1, .9)', offset: 0.65 }] : [{ transform: 'scale(1.2) rotate(-5deg)', offset: 0.3 }, { transform: 'scale(1.16) rotate(5deg)', offset: 0.6 }], quick ? 320 : 480);
      fx.ring(x, y, 10, 74, { width: 10, color });
      if (green) sound.ding(); else sound.honk();
      buzz.go(green ? 12 : [18, 24, 18]);
      if (news) {
        const [cx, cy] = play.center();
        fx.boom(cx, cy - s * 0.6, green ? 'Green light!' : 'Red light!', { color: green ? '#22c94e' : '#ff3d3d', lite: green ? '#c6ffd2' : '#ffc4b8', sub: green ? 'Now pops count double' : 'Pop now, and cones come down', size: Math.min(46, innerWidth / 8.8), life: 1.35 });
      } else if (!quick) fx.label(x + 30, y + 34, green ? 'Go!' : 'Stop!', { size: 24, colors: ['#fff', color], life: 0.8, rise: -10, tilt: 0.06 });
      arena.cue('champTraffic');
    });
  },
  /** Lines have popped on green, and more of the lamps around the board are lit. */
  lamps(play, { n, need }) {
    play.step(n >= need ? 260 : 0, (fast) => {
      const { view: { lamp }, fx } = play;
      if (lamp) lamp.n = n;
      if (fast) return;
      const [x] = play.center();
      const [, y] = onPage(play, 0, 0);
      fx.label(x, y + 4, n >= need ? 'All lit!' : `${n} of ${need}`, { size: 25, colors: ['#fff6b0', '#ffc41c'], life: 0.95, rise: 6 });
      sound.goal?.();
    });
  },
  /** Lines have popped on red: he throws cones. */
  cones(play, { cells }) {
    const [T, GAP] = [420, 80];
    play.step(T + GAP * cells.length + 150, (fast) => {
      if (fast) { for (const i of cells) play.view.board[i] = play.stoneAt({}); play.paintLine(); return; }
      const [x, y] = middle(play.node.face);
      play.fx.label(x + 56, y + 38, 'It was red!', { size: 21, colors: ['#fff', '#ff6a5a'], life: 1, rise: -10, tilt: -0.05 });
      act(play, [{ transform: 'rotate(-16deg) scale(1.1)', offset: 0.25 }, { transform: 'rotate(18deg) scale(1.22)', offset: 0.55 }], 520);
      sound.honk();
      hurl(play, cells, x, y, T, GAP);
    });
  },
};

// ================================================================ the two bars of Spark & Splash

const TWIN = [['Spark', '#fb3b50', '#ffc2c8', '#ff5a6c'], ['Splash', '#1f8fff', '#c4e6ff', '#5cc4ff']];
const HALVES = ['red', 'blue'].map((color, k) => `<div class="half ${color}"><i class="trail"></i><i class="fill"></i><i class="peek"></i><span>${TWIN[k][0]}</span></div>`).join('');
/** Whose square this is: Spark's (0), Splash's (1), or nobody's (-1). */
const toneOf = (cell) => (!cell || cell.k ? -1 : cell.c === RED ? 0 : cell.c === BLUE ? 1 : -1);

export function paintDuo(play, seg, k) {
  const { view: v, node: { bars } } = play;
  const on = k === v.bar && !!v.duo;
  if (k === v.bar) bars.classList.toggle('split', on);
  seg.classList.toggle('on', on);
  if (!on) return false;
  const full = G.phaseOf(play.run, k).size / 2;
  $$('.half', seg).forEach((node, h) => { node.style.setProperty('--full', clamp((100 * v.duo.left[h]) / full, 0, 100)); node.classList.toggle('down', v.duo.left[h] <= 0); });
  return true;
}
/** What the block in hand would take off each of the two bars. It is counted like in rules.js: the red squares hurt Spark, the blue ones Splash, the others both. */
export function peekDuo(play, seg, gain) {
  const { view: v, drag } = play;
  const { ghost, piece } = drag || {};
  if (!v.duo || !ghost) return false;
  const own = new Set([...ghost.cells, ...ghost.twin]);
  const tones = [...ghost.lines].map((i) => (own.has(i) ? toneOf(piece) : v.board[i] ? toneOf(v.board[i]) : -2)).filter((h) => h > -2);
  const [red, blue] = [0, 1].map((h) => tones.filter((x) => x === h).length);
  const { left } = v.duo;
  const lost = Math.min(gain, v.left);
  const a = Math.min(left[0], Math.max(Math.round((lost * (red + (tones.length - red - blue) / 2)) / (tones.length || 1)), lost - left[1]));
  const full = G.phaseOf(play.run, v.bar).size / 2;
  $$('.half', seg).forEach((node, h) => {
    const [part, peek] = [h ? lost - a : a, $('.peek', node)];
    peek.style.left = `${(100 * (left[h] - part)) / full}%`;
    peek.style.width = `${(100 * part) / full}%`;
    peek.classList.toggle('on', part > 0);
  });
  return true;
}
/** Every red square that pops hits Spark, and every blue one Splash. */
export function popped(play, e, gone, far) {
  const halves = play.view.duo ? $$('.on .half', play.node.bars) : [];
  if (halves.length < 2) return;
  let n = 0;
  for (const [i, cell] of gone) {
    const h = toneOf(cell);
    if (h < 0 || n++ > 13) continue;
    play.fx.orb(...play.spot(i), ...middle(halves[h]), { color: TWIN[h][3], size: 18, life: 0.42, wait: 100 + far(i) * 38 });
  }
}
/** Whoever is down is only half there. */
function fadeTwin(play) {
  const { view: v, node: { face } } = play;
  if (play.foe.id !== 'twins') return;
  const out = v.duo && !v.knock ? v.duo.out : -1;
  if (play.pale === out) return;
  play.pale = out;
  const mask = out < 0 ? '' : `linear-gradient(90deg, rgba(0, 0, 0, ${out ? 1 : 0.3}) 44%, rgba(0, 0, 0, ${out ? 0.3 : 1}) 56%)`;
  const img = $('img', face);
  img.style.webkitMaskImage = mask; img.style.maskImage = mask;
}

const splatOf = (c) => picture(`props/splat${c === BLUE ? 'blue' : 'red'}`);
const hueOf = (c) => TWIN[c === BLUE ? 1 : 0][3];
/** These rows get painted: a breath of the color lies on them, and the paint for it hangs over their ends. */
PLAN.brush = (play, g, now, m) => {
  const { cell: s, pad, map } = play;
  m.rows.forEach(({ r, c }, n) => {
    g.fillStyle = hueOf(c);
    for (const i of map.rows[r]) { g.globalAlpha = 0.2 + 0.09 * Math.sin(now / 260 - G.colOf(i) * 0.7); g.beginPath(); g.roundRect(pad + G.colOf(i) * s + 1, pad + r * s + 1, s - 2, s - 2, s * 0.18); g.fill(); }
    const img = splatOf(c);
    if (!img) return;
    const end = map.rows[r][n % 2 ? map.rows[r].length - 1 : 0];
    const h = s * 0.95;
    g.globalAlpha = seen(play);
    g.save(); g.translate(pad + (G.colOf(end) + 0.5) * s, pad + (r + 0.5 - above(play, now, r) * 0.6) * s); g.rotate(0.16 * Math.sin(now / 300 + r));
    g.drawImage(img, (-h * img.naturalWidth) / img.naturalHeight / 2, -h / 2, (h * img.naturalWidth) / img.naturalHeight, h);
    g.restore();
  });
};
const dye = (play, i, c) => { const cell = play.view.board[i]; if (!cell || cell.k) return; const { was, ...rest } = cell; play.view.board[i] = { ...rest, c }; };

const painting = {
  duo(play, { duo }) {
    play.step(0, (fast) => {
      play.view.duo = { left: duo.slice(), out: -1 };
      play.paintBars();
      play.paintLine();
      if (!fast) for (const node of $$('.on .half', play.node.bars)) swing(node, [{ transform: 'scale(.4, .7)' }, { transform: 'scale(1.06, 1.14)', offset: 0.55 }, { transform: 'none' }], { duration: 420, easing: 'ease-out' });
    });
  },
  /** One of the two is down. Now the other one, before a whole tray is over! */
  down(play, { k }) {
    const [name, color, lite] = TWIN[k];
    play.step(880, (fast) => {
      const { view: v, fx, css: s } = play;
      if (v.duo) { v.duo.out = k; v.duo.left[k] = 0; }
      play.paintBars();
      play.paintLine();
      if (fast) return;
      const [x, y] = play.center();
      fx.boom(x, y - s * 0.6, `${name} is down!`, { color, lite, sub: `Quick, now ${TWIN[1 - k][0]}!`, size: Math.min(44, innerWidth / 9), life: 1.15 });
      const half = $$('.on .half', play.node.bars)[k];
      if (half) { const [hx, hy] = middle(half); fx.ring(hx, hy, 10, 70, { width: 10, color: lite }); fx.stars(hx, hy, 9, { power: 1, size: 14, colors: [lite, '#fff'] }); }
      act(play, [{ transform: `rotate(${k ? 15 : -15}deg) scale(1.1, .9)`, offset: 0.4 }], 620);
      sound.knock?.(); sound.level(1); play.punch(5); buzz.go([20, 20, 40]);
    });
  },
  /** The other one has helped the first one up again. */
  up(play, { k, bar, left, duo }) {
    const [name, , lite, glow] = TWIN[k];
    play.step(620, (fast) => {
      const { view: v, fx } = play;
      Object.assign(v, { bar, left });
      if (v.duo) Object.assign(v.duo, { out: -1, left: duo.slice() });
      play.paintBars();
      play.paintLine();
      if (fast) return;
      const half = $$('.on .half', play.node.bars)[k];
      if (half) { const [x, y] = middle(half); fx.ring(x, y, 60, 8, { width: 9, color: glow }); fx.label(x, y + 30, `${name} is up again!`, { size: 22, colors: ['#fff', lite], life: 1.1, rise: -8 }); }
      act(play, [{ transform: 'translateY(8px) scale(1.12, .84)', offset: 0.3 }, { transform: 'translateY(-16px) scale(.96, 1.1)', offset: 0.6 }], 560);
      sound.heal(); buzz.go([14, 20, 14]);
    });
  },
  /** Both bars at once! */
  doubleko(play) {
    play.step(620, (fast) => {
      if (fast) return;
      const { fx, css: s } = play;
      const [x, y] = play.center();
      fx.boom(x, y - s * 0.6, 'Double K.O.!', { ...GOLDEN, sub: 'Both of them at once', size: Math.min(50, innerWidth / 8), life: 1.2 });
      fx.confetti(40);
      sound.goal?.(); play.punch(8); buzz.go([30, 20, 30, 20, 60]);
    });
  },
  /** One row turns red, and one blue. */
  brush(play, { lines }) {
    const [T, GAP] = [400, 130];
    play.step(T + GAP + 330, (fast) => {
      const { fx, css: s, map, node: { face } } = play;
      done(play, 'brush');
      if (fast) { for (const { c, cells } of lines) for (const i of cells) dye(play, i, c); play.paintLine(); return; }
      const [x0, y0] = middle(face);
      act(play, [{ transform: 'rotate(-12deg) scale(1.1)', offset: 0.25 }, { transform: 'rotate(12deg) scale(1.16)', offset: 0.6 }], 600);
      lines.forEach(({ r, c }, n) => {
        const row = map.rows[r];
        const mid = row[row.length >> 1];
        const [x1, y1] = play.spot(mid);
        const img = splatOf(c);
        const wide = (h) => (h * img.naturalWidth) / img.naturalHeight;
        const paint = (g, x, y, h, turn) => { g.translate(x, y); g.rotate(turn); g.drawImage(img, -wide(h) / 2, -h / 2, wide(h), h); };
        if (img) {
          play.fly({ wait: n * GAP, life: T / 1000, front: true, draw(g, t, p) { paint(g, x0 + (x1 - x0) * p, y0 + (y1 - y0) * p - Math.sin(Math.PI * p) * 80, s * (0.7 + 1.1 * p), 7 * p * (n ? -1 : 1)); } });
          play.fly({ wait: n * GAP + T, life: 0.42, front: true, draw(g, t, p) { g.globalAlpha = 1 - p * p; g.translate(x1, y1); g.scale(1 + 2.4 * out(p), 1 + 0.2 * out(p)); g.drawImage(img, -wide(s * 1.8) / 2, -s * 0.9, wide(s * 1.8), s * 1.8); } });
        }
        play.later(n * GAP + T, () => { sound.splat(); play.punch(3); fx.stars(x1, y1, 8, { power: 1.2, size: 15, colors: [hueOf(c), '#fff'], spread: s }); buzz.go(14); });
        for (const i of row) play.must(n * GAP + T + Math.abs(G.colOf(i) - G.colOf(mid)) * 42, () => { if (!play.view.board[i]) return; dye(play, i, c); play.start('jelly', i, 380); play.paintLine(); });
      });
      arena.cue('champPaint');
    });
  },
  /** Red turns blue, and blue turns red. */
  switch(play, { cells }) {
    play.step(460, (fast) => {
      const { view: v, fx } = play;
      const turn = (i) => { const cell = v.board[i]; if (toneOf(cell) >= 0) v.board[i] = { ...cell, c: cell.c === RED ? BLUE : RED }; };
      if (fast) { cells.forEach(turn); play.paintLine(); return; }
      for (const i of cells) play.must(G.colOf(i) * 36, () => { turn(i); play.start('jelly', i, 360); });
      const [x, y] = middle(play.node.face);
      fx.label(x + 36, y + 34, 'Swap!', { size: 25, colors: ['#fff', '#ffb8d0', '#8fd0ff'], life: 0.85, rise: -10, tilt: 0.06 });
      act(play, [{ transform: 'scaleX(.1)', offset: 0.35 }, { transform: 'scaleX(1.12)', offset: 0.7 }], 420);
      sound.swap(); buzz.go([10, 20, 10]);
    });
  },
};

// ================================================================ Mochi's box

/** The rows and columns that he would fill by sitting in these squares. */
function filledBy(play, board, cells) {
  const { map, view: v } = play;
  const mine = new Set(cells);
  const full = (line) => line.some((i) => mine.has(i)) && line.every((i) => mine.has(i) || (board[i] && !isStone(board[i])));
  const pick = (lines, cold = []) => lines.flatMap((line, n) => (!cold.includes(n) && line.length && full(line) ? [n] : []));
  return { rows: pick(map.rows, v.frozen?.rows), cols: pick(map.cols, v.frozen?.cols) };
}
/** Is there a hole of 2×2 that he can't resist? He sits in it instead of doing what he had in mind. */
function boxNow(play, ghost) {
  const { view: v, run } = play;
  if (!v.marks || v.knock || play.landing || play.out || !trickOf(play).box) return null;
  const board = boardWith(play, ghost);
  const box = G.boxOf(run, board);
  return box && { ...box, ...filledBy(play, board, box.cells) };
}
/** His box, with him in it, see-through: gold, and with the lines that will pop, if he fills any. */
function drawBox(play, g, now, ghost) {
  const box = boxNow(play, ghost);
  const key = box ? box.cells.join() : '';
  if (play.boxAt?.key !== key) { play.boxAt = { key, t0: now }; play.paintLine(); }
  // A cat with a box has no eyes for anything else. Without one, he remembers what he wanted to do.
  if (play.distracted && !box) for (const m of play.view.marks || []) m.t0 = now;
  play.distracted = !!box;
  if (!box) return;
  const { cell: s, pad, map, near } = play;
  const good = box.rows.length + box.cols.length > 0;
  const at = (i) => [pad + G.colOf(i) * s, pad + G.rowOf(i) * s];
  if (good) {
    g.globalAlpha = 0.26 + 0.14 * Math.sin(now / 130); g.fillStyle = '#ffe14a';
    for (const i of new Set([...box.rows.flatMap((n) => map.rows[n]), ...box.cols.flatMap((n) => map.cols[n])])) { const [x, y] = at(i); g.beginPath(); g.roundRect(x + 1, y + 1, s - 2, s - 2, s * 0.18); g.fill(); }
  }
  const [x, y] = at(Math.min(...box.cells));
  const w = s * 2;
  const p = clamp((now - play.boxAt.t0) / 260, 0, 1);
  const pop = 1 + 0.22 * Math.sin(Math.PI * p) * (1 - p) - 0.5 * (1 - out(p));
  const line = Math.max(2, s * 0.06);
  g.save();
  g.translate(x + w / 2, y + w * 0.96); g.scale(pop, pop);
  g.lineJoin = 'round'; g.lineWidth = line; g.strokeStyle = INK;
  g.globalAlpha = 0.86 * p;
  // The back of the box, him, its front, and its flaps.
  g.fillStyle = '#7a4a22'; g.beginPath(); g.roundRect(-w * 0.43, -w * 0.62, w * 0.86, w * 0.58, s * 0.1); g.fill(); g.stroke();
  g.globalAlpha = (0.72 + 0.2 * near) * p;
  drawOut(g, 'loaf', 0, -w * 0.18 - Math.abs(Math.sin(now / 420)) * s * 0.05, s * 0.74, { up: 0, turn: 0.05 * Math.sin(now / 420) });
  g.globalAlpha = 0.92 * p;
  g.fillStyle = good ? '#f2b04a' : '#d6985a'; g.beginPath(); g.roundRect(-w * 0.46, -w * 0.36, w * 0.92, w * 0.36, s * 0.1); g.fill(); g.stroke();
  g.fillStyle = good ? '#ffd98a' : '#ecc08a'; g.fillRect(-s * 0.16, -w * 0.36 + line, s * 0.32, w * 0.36 - line * 2);
  g.fillStyle = good ? '#ffc766' : '#e3ab6e';
  for (const d of [-1, 1]) { g.beginPath(); g.moveTo(d * w * 0.46, -w * 0.34); g.lineTo(d * w * 0.54, -w * 0.5); g.lineTo(d * w * 0.3, -w * 0.47); g.lineTo(d * w * 0.24, -w * 0.34); g.closePath(); g.fill(); g.stroke(); }
  g.restore();
}

/** His paw hangs over a square, ready to swat it. (x, y) is its top left corner. */
function drawPaw(play, g, i, x, y, now, p, alpha) {
  const { cell: s } = play;
  const up = above(play, now, i, p);
  shadow(g, x, y, s, s, s, up, alpha, 0.5);
  g.globalAlpha = alpha * (0.76 + 0.2 * play.near);
  g.save();
  g.translate(x + s / 2, y + s * (0.46 - up)); g.rotate(0.2 * Math.sin(now / 170 + i));
  paintProp(g, 'paw', 0, 0, s * 0.98);
  g.restore();
}
STICK.swat = (play, g, m, x, y, now, p, alpha) => drawPaw(play, g, m.i, x, y, now, p, alpha);
/** In the last bar he looks at one square all the time, and swats it with the next block. */
const eyed = (play, ghost) => {
  const { view: v, seq } = play;
  const i = v.paw;
  return i == null || seq.busy || v.knock || !v.board[i] || isStone(v.board[i]) || ghost?.lines.has(i) || ghost?.blown.has(i) ? -1 : i;
};
EDGY.push((play, now, { shiver, ghost }) => { const i = eyed(play, ghost); if (i >= 0) shiver(i, 1.3); });
function drawEyed(play, g, now, ghost) {
  const i = eyed(play, ghost);
  if (i < 0) return;
  if (play.pawAt?.i !== i) play.pawAt = { i, t0: now };
  const p = clamp((now - play.pawAt.t0) / 300, 0, 1);
  drawPaw(play, g, i, play.pad + G.colOf(i) * play.cell, play.pad + G.rowOf(i) * play.cell, now, p, p);
}

const SWIPE = 190; // ms, until his paw is there
/** His arm comes in from the side, and what was on this square goes over the edge. `clear`: takes it off the board. */
function swatOff(play, i, at, clear) {
  const { fx, css: s, map } = play;
  const [x, y] = play.spot(i);
  const d = G.colOf(i) < map.w / 2 ? -1 : 1; // off to the side that is nearer
  play.fly({
    wait: at, life: (SWIPE + 190) / 1000, front: true,
    draw(g, t) {
      const q = (t * 1000) / SWIPE;
      const far = q < 1 ? -d * (1 - q * q) * s * 2.4 : d * out(clamp(q - 1, 0, 1)) * s * 0.9;
      g.globalAlpha = q < 0.3 ? q / 0.3 : q > 1.5 ? clamp((2 - q) / 0.5, 0, 1) : 1;
      g.translate(x + far, y - s * 0.1); g.rotate(d * (q < 1 ? -0.5 * (1 - q) : 0.35 * (q - 1)));
      paintProp(g, 'swipe', 0, 0, s * 1.55, 0.5, 0.5, d < 0);
    },
  });
  play.must(at + SWIPE, () => {
    const was = play.view.board[i];
    clear();
    if (!was) return;
    topple(play, i, was, d > 0 ? 0 : Math.PI);
    fx.stars(x + d * s * 0.4, y, 5, { power: 0.9, size: 13, colors: ['#fff', '#ffe9c9'] });
    sound.swat(); play.punch(3); buzz.go(12);
  });
}
SHOWS.swat = (play, all) => {
  const GAP = 150;
  const open = all.filter((m) => m.open);
  return {
    ms: open.length ? (open.length - 1) * GAP + SWIPE + 230 : 60,
    go(at) {
      for (const m of all) if (!m.open) play.must(at, () => arrive(play, m, true));
      open.forEach((m, k) => swatOff(play, m.i, at + k * GAP, () => arrive(play, m, true)));
      if (open.length) play.later(at + SWIPE, () => { const [x, y] = play.spot(open[0].i); play.fx.label(x, y - play.css, '*swat*', { size: 24, colors: ['#fff', '#ffd9a0'], life: 0.8, rise: 16, tilt: -0.1 }); });
    },
  };
};

const lounging = {
  /** If it fits, he sits. */
  sit(play, { cells, good }) {
    const T = 520;
    play.step(T + (good ? 420 : 620), (fast) => {
      const { view: v, fx, css: s, node: { face } } = play;
      v.marks = v.moves = null;
      const put = () => { for (const i of cells) v.board[i] = { c: -1, k: 'loaf', w: play.fight.link }; play.paintLine(); };
      if (fast) { put(); return; }
      const first = Math.min(...cells);
      const img = picture(OUT.loaf.pic);
      const [x0, y0] = middle(face);
      const [x1, y1] = feet(play, first, 2);
      const [big, small] = [face.offsetHeight * 0.8, s * OUT.loaf.high];
      play.out = 'loaf'; play.outAt = first; face.style.opacity = 0;
      play.fly({
        life: T / 1000, front: true,
        draw(g, t, p) {
          if (!img) return;
          const h = big + (small - big) * p;
          const w = (h * img.naturalWidth) / img.naturalHeight;
          for (const i of cells) shade(g, ...play.spot(i), s, p);
          // He is a cat: long in the air, and flat when he gets there.
          const long = Math.sin(Math.PI * p) * 0.3;
          g.translate(x0 + (x1 - x0) * p, y0 + (y1 - h / 2 - y0) * p - Math.sin(Math.PI * p) * 120); g.rotate(Math.sin(Math.PI * 2 * p) * 0.35); g.scale(1 + long, 1 - long * 0.6);
          g.drawImage(img, -w / 2, -h / 2, w, h);
        },
      });
      sound.fly();
      play.must(T, () => {
        put();
        play.start('drop', `m${first}`, 520);
        fx.ring(x1, y1 - s * 0.7, s * 0.6, s * 2.6, { width: 12 });
        fx.stars(x1, y1, 8, { power: 0.9, size: 14, colors: ['#e3ab6e', '#fff'], spread: s });
        if (!good) fx.label(x1, y1 - s * 2.3, 'If it fits, he sits.', { size: 23, colors: ['#fff', '#ffd9a0'], life: 1.1, rise: 14, tilt: -0.05 }); // or else his sign says it
        sound.meow(); play.punch(5); buzz.go([20, 30, 14]);
      });
      arena.cue('champNap');
    });
  },
  /** With every block he swats a square, and then he looks at the next one. */
  swat(play, { cells, next }) {
    play.step(cells.length ? SWIPE + 170 : 0, (fast) => {
      const { view: v } = play;
      v.paw = next;
      for (const i of cells) if (fast) v.board[i] = null; else swatOff(play, i, 0, () => { v.board[i] = null; play.paintLine(); });
    });
  },
};

// ================================================================ Bandit's reels

const [SNAP, FADE] = [130, 260];
/** How fast each reel goes, in signs a second. From bar to bar he gets faster. */
const paceOf = (play, k) => (4.4 + 0.85 * Math.min(4, play.view.bar) + [0, 0.5, -0.35][k]) * (calm() ? 0.6 : 1);
/** His machine starts, or goes on where it was. */
const spinUp = (play, got = []) => ({ t0: performance.now(), last: performance.now(), pos: [0, 1, 2].map((k) => k * 1.7), got: got.map(() => ({ t0: 0 })) });
function runReels(play, now) {
  const { spin } = play.view;
  if (!spin) { play.reels = null; return null; }
  const r = (play.reels ||= spinUp(play, spin.got));
  const dt = clamp((now - r.last) / 1000, 0, 0.05);
  r.last = now;
  for (let k = 0; k < 3; k++) {
    const stop = r.got[k];
    if (!stop) { r.pos[k] += dt * paceOf(play, k) * out(clamp((now - r.t0) / 500, 0.15, 1)); continue; }
    if (stop.to == null) { stop.to = Math.max(0, spin.strips[k].indexOf(spin.got[k])); stop.from = stop.to; } // it stood still already
    const p = clamp((now - stop.t0) / SNAP, 0, 1);
    r.pos[k] = stop.from + (stop.to - stop.from) * out(p);
  }
  return r;
}
/** One of the signs on his reels, `h` high. */
function drawSign(play, g, sign, x, y, h) {
  if (sign === 'coin') { const img = PIC.coin; if (img) g.drawImage(img, x - (h * img.naturalWidth) / img.naturalHeight / 2, y - h / 2, (h * img.naturalWidth) / img.naturalHeight, h); return; }
  if (sign === 'heart') { paintProp(g, 'heart', x, y, h * 0.94); return; }
  if (sign === 'star') {
    g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = h * 0.14; star(g, x, y + h * 0.03, h * 0.47); g.stroke();
    g.fillStyle = '#ffd23a'; g.fill(); g.fillStyle = 'rgba(255, 255, 255, .55)'; star(g, x - h * 0.02, y - h * 0.03, h * 0.24); g.fill();
    return;
  }
  const art = square(sign === 'stone' ? { c: -1, k: 'stone' } : { c: -1, k: 'stone', s: sign }, h);
  g.drawImage(art, x - h / 2, y - h / 2, h, h);
}
/** How many of the reels that have stopped show the same sign, and which. */
function samesOf(spin) { const [a, b] = spin?.got || []; return spin.got.length > 1 && spin.got.every((x) => x === a) ? { n: spin.got.length, sign: a } : { n: 0, sign: b }; }

export function drawReels(play, g, now) {
  const r = runReels(play, now);
  if (!r) return;
  const { cell: s, pad, map, view: { spin } } = play;
  const [W, H] = [map.w * s, map.h * s];
  const come = out(clamp((now - r.t0) / 300, 0, 1));
  const a = come * (r.gone ? 1 - clamp((now - r.gone) / FADE, 0, 1) : 1);
  const same = samesOf(spin);
  g.save();
  g.globalAlpha = 0.72 * a; g.fillStyle = '#0b0a2c'; g.beginPath(); for (const i of map.cells) g.rect(pad + G.colOf(i) * s - 1, pad + G.rowOf(i) * s - 1, s + 2, s + 2); g.fill();
  g.globalAlpha = a;
  const h = Math.min(H * 0.62, (W * 1.05) / 3 / 0.866);
  const [mx, my] = [pad + W / 2, pad + H * 0.45 - (1 - come) * H * 0.5];
  const step = h * 0.4;
  for (let k = 0; k < 3; k++) {
    const x = mx + (k - 1) * h * 0.83;
    const stop = r.got[k];
    const [ww, wh] = [h * 0.47, h * 0.63];
    const kick = stop?.t0 ? Math.exp(-(now - stop.t0) / 160) * 0.07 : 0;
    const won = same.n > 2 ? 0.05 * Math.sin(now / 60) : 0;
    g.save();
    g.translate(x, my); g.scale(1 + kick + won, 1 + kick + won); g.translate(-x, -my);
    paintProp(g, 'reel', x, my, h);
    g.save();
    g.beginPath(); g.roundRect(x - ww / 2, my - wh / 2, ww, wh, h * 0.05); g.clip();
    g.fillStyle = stop ? '#fffbe8' : '#fff'; g.fillRect(x - ww / 2, my - wh / 2, ww, wh);
    const mid = Math.round(r.pos[k]);
    for (let q = -2; q <= 2; q++) {
      const strip = spin.strips[k];
      const sign = strip[(((mid - q) % strip.length) + strip.length) % strip.length];
      drawSign(play, g, sign, x, my + (q + (r.pos[k] - mid)) * step, h * 0.32);
    }
    const dark = g.createLinearGradient(0, my - wh / 2, 0, my + wh / 2);
    for (const [at, alpha] of [[0, 0.6], [0.3, 0], [0.7, 0], [1, 0.6]]) dark.addColorStop(at, `rgba(20, 24, 74, ${alpha})`);
    g.fillStyle = dark; g.fillRect(x - ww / 2, my - wh / 2, ww, wh);
    g.restore();
    g.restore();
  }
  // The line that counts, with an arrow on either side.
  for (const d of [-1, 1]) {
    const x = mx + d * h * 1.27 - d * h * 0.03 * Math.sin(now / 120);
    g.fillStyle = '#ffd23a'; g.strokeStyle = INK; g.lineWidth = h * 0.035; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(x, my - h * 0.09); g.lineTo(x - d * h * 0.12, my); g.lineTo(x, my + h * 0.09); g.closePath(); g.stroke(); g.fill();
  }
  const word = r.gone ? '' : same.n === 2 ? 'One more!' : spin.got.length > 2 ? '' : 'Tap to stop!';
  if (word) {
    const big = 1 + 0.05 * Math.sin(now / (same.n ? 70 : 170));
    const size = Math.min(s * 0.62, (W * 1.5) / word.length);
    g.translate(mx, my + h * 0.72); g.scale(big, big);
    g.font = `900 ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.strokeStyle = INK; g.lineWidth = size * 0.3; g.strokeText(word, 0, 0);
    g.fillStyle = same.n ? '#ffe14a' : '#fff'; g.fillText(word, 0, 0);
  }
  g.restore();
}
/** Around the board his lamps run in all colors while the reels go round. */
LIGHTS.bandit = (play, now) => {
  const { view: { spin }, map, pad, cell: s } = play;
  if (!spin) return null;
  const same = samesOf(spin).n;
  const [mx, my] = [pad + (map.w * s) / 2, pad + (map.h * s) / 2];
  return (x, y) => {
    const at = Math.atan2(x - mx, my - y) / 6.2832 + 1;
    if (same) return { k: Math.sin(now / (same > 2 ? 45 : 90) + Math.floor(at * 24) * 3.14) > 0 ? 1 : 0.15, hue: 'gold' };
    const q = (at * 6 - now / 260) % 1;
    return { k: 0.25 + 0.75 * (q < 0 ? q + 1 : q), hue: ['gold', 'pink', 'blue'][Math.floor(at * 6) % 3] };
  };
};

/** A finger on the screen. True: it was meant for his machine, and nothing else may have it. */
export function tap(play, e) {
  const now = performance.now();
  if (e.type === 'click') return now - (play.tapped ?? -1e4) < 600; // the same finger again
  const { view: v, reels: r } = play;
  if (!v.spin || !r || r.gone || play.fight.phase !== 'play' || e.target.closest?.('[data-do="pause"], [data-do="help"]')) return false;
  play.tapped = now;
  if (now - r.t0 < 260 || v.spin.got.length > 2 || !play.fight.spin) return true;
  play.act(() => G.stop(play.run, r.pos[v.spin.got.length]));
  return true;
}

const gambling = {
  /** The board turns into his slot machine. */
  reels(play, { strips }) {
    play.step(320, (fast) => {
      play.view.spin = { strips: strips.map((strip) => strip.slice()), got: [] };
      play.reels = spinUp(play);
      play.paintLine();
      if (fast) return;
      act(play, [{ transform: 'translateY(9px) rotate(-10deg) scale(1.12, .92)', offset: 0.3 }, { transform: 'translateY(-9px) rotate(8deg) scale(1.08)', offset: 0.65 }], 560);
      sound.reel(12); buzz.go([10, 24, 10, 24, 10]);
      arena.cue('champSpin', { tricks: [1] });
    });
  },
  /** One of them stops. */
  stop(play, { k, sign }) {
    const last = k === 2;
    const { spin } = play.view;
    const won = last && spin && spin.got.every((x) => x === sign);
    play.step(last ? (won ? 420 : 700) : 90, (fast) => {
      const { view: v, reels: r, fx } = play;
      if (!v.spin) return;
      v.spin.got.push(sign);
      if (r) {
        const from = r.pos[k];
        const strip = v.spin.strips[k];
        let to = Math.round(from);
        while (strip[((to % strip.length) + strip.length) % strip.length] !== sign) to++;
        r.got[k] = { t0: performance.now(), from, to };
      }
      if (fast) return;
      const [x0] = onPage(play, 0, 0);
      const [x1, y1] = onPage(play, play.map.w, play.map.h * 0.45);
      const h = Math.min(play.map.h * play.css * 0.62, ((x1 - x0) * 1.05) / 3 / 0.866);
      const [x, y] = [(x0 + x1) / 2 + (k - 1) * h * 0.83, y1];
      fx.label(x, y - h * 0.62, SIGN[sign]?.name || sign, { size: 22, colors: ['#fff', '#ffe14a'], life: last ? 0.9 : 0.75, rise: 10 });
      fx.stars(x, y, 5, { power: 0.8, size: 13, colors: ['#ffe14a', '#fff'] });
      sound.clang(); sound.count?.(k); play.punch(3); buzz.go(16);
      if (last && !won) play.later(440, () => { if (play.reels) play.reels.gone = performance.now(); });
    });
    if (last && !won) play.step(0, () => { play.view.spin = play.reels = null; play.paintLine(); });
  },
  /** Three of a kind! */
  jackpot(play) {
    play.step(1350, (fast) => {
      const { view: v, fx, css: s } = play;
      if (fast) { v.spin = play.reels = null; return; }
      const [x, y] = play.center();
      fx.boom(x, y - s * 0.4, 'JACKPOT!', { ...GOLDEN, sub: 'Three of a kind', size: Math.min(62, innerWidth / 6.6), life: 1.5 });
      fx.flash(0.35, '#ffe14a');
      fx.confetti(46);
      const [tx, ty] = middle(play.node.face);
      for (let k = 0; k < 16; k++) fx.orb(x + rnd(-2.6, 2.6) * s, y + rnd(-1, 1) * s, tx, ty, { art: coinArt(), size: 27, life: 0.6, wait: 240 + k * 42, bend: rnd(-170, 170) });
      sound.cash(); play.later(260, () => sound.cash()); play.later(120, () => sound.level(4));
      play.punch(9); buzz.go([30, 20, 30, 20, 30, 20, 80]);
      arena.cue('champCash');
      play.later(1050, () => { if (play.reels) play.reels.gone = performance.now(); });
      play.must(1330, () => { v.spin = play.reels = null; });
    });
  },
};

// ================================================================ what play.js calls

/** A fight begins, or goes on. */
export function enter(play) {
  play.crane = play.reels = play.boxAt = play.pawAt = null;
  play.litAs = play.pale = null;
  play.distracted = false;
  const { bars } = play.node;
  bars.classList.remove('split');
  bars.style.setProperty('--dot', bars.children.length > 5 ? '6px' : '10px');
  if (play.foe.boss) [...bars.children].forEach((seg, k) => { if (G.phaseOf(play.run, k).trick.duo) seg.insertAdjacentHTML('beforeend', HALVES); });
}
/** The screen goes away. */
export function quiet(play) { play.crane = play.reels = null; }
/** The screen shows what the rules say: for whatever these bosses have. */
export function sync(play) {
  const { fight: f, view: v } = play;
  v.lamp = f.lamp ? { ...f.lamp } : null;
  v.duo = f.duo ? { ...f.duo, left: f.duo.left.slice() } : null;
  v.spin = f.spin ? { strips: f.spin.strips, got: f.spin.got.slice() } : null;
  v.his = f.his?.slice() || null;
  v.paw = f.paw ?? null;
  v.fuse = f.fuse || 1;
  v.fed = f.guest?.ate.length || 0;
  if (!v.spin) play.reels = null;
  if (play.crane?.held && craneOf(play)) play.crane.held = null; // it is still there, so it goes on
}
/** A new bar begins. */
export function renew(play) {
  const { view: v } = play;
  const { size, trick } = G.phaseOf(play.run, v.bar);
  Object.assign(v, { lamp: null, spin: null, paw: null, fed: 0, duo: trick.duo ? { left: [Math.ceil(size / 2), Math.floor(size / 2)], out: -1 } : null });
  play.reels = null;
}
/** What the line beside him says, if one of these tricks has the say. */
export function lineOf(play) {
  const { view: v } = play;
  if (v.spin) return ['Tap to stop his reels!', 'soon'];
  if (v.duo?.out >= 0) return [`${TWIN[v.duo.out][0]} is down! Now ${TWIN[1 - v.duo.out][0]}!`, 'out'];
  if (v.board.some((cell) => cell?.k === 'mouse')) return ['Pop the rows around him!', 'soon'];
  if (!v.marks && v.board.some((cell) => cell?.k === 'loaf')) return ['Pop his row to knock him out!', 'soon'];
  if (v.lamp) return v.lamp.on === 'red' ? ['Red light: don’t pop!', 'red'] : ['Green light: pops ×2!', 'safe'];
  const halves = G.heartsOn(v.marks);
  if (halves.length && halves.every((two) => two.every((m) => m.off))) return ['Both halves!', 'safe'];
  if (halves.length) return halves.some((two) => two.some((m) => m.off) && !two.every((m) => m.off)) ? ['Now the other half!', 'soon'] : [v.fuse > 1 ? 'Pop both halves in 2 trays!' : 'Pop both halves in this tray!', 'soon'];
  const box = boxNow(play, play.drag?.ghost);
  if (box) {
    const { rows: { length: a }, cols: { length: b } } = box;
    return a + b ? [`He’ll fill your ${a && b ? 'lines' : a ? `row${a > 1 ? 's' : ''}` : `column${b > 1 ? 's' : ''}`}!`, 'safe'] : ['He likes that box!', 'soon'];
  }
  return null;
}
/** Is something of his moving that needs every picture the phone can draw? */
export const live = (play) => !!(play.crane || play.reels || play.view.spin || craneOf(play));
/** What is over the board, on top of all that marks.js draws. */
export function draw(play, g, now, ghost) {
  for (const part of [drawBox, drawEyed, drawCrane]) { g.save(); part(play, g, now, ghost); g.restore(); }
  g.save(); drawTornOnes(play, g, now); g.restore();
  lightUp(play);
  fadeTwin(play);
}
/** The player is about to make a move: what hangs on the crane falls where it is right now. */
export function steer(play) { const c = play.crane; if (c && craneOf(play) && !c.held) G.aim(play.run, columnOf(c)); }
/** And that is what comes of it. The crane waits there until it is its turn. */
export function hold(play, events) {
  const { crane: c } = play;
  const e = events.find((x) => x.t === 'crane');
  if (e && c && !c.held) c.held = { from: c.x, to: e.at, t0: performance.now() };
}

/** What the screen shows for each of these events. */
export const ON = { ...falling, ...eating, ...loving, ...traffic, ...painting, ...lounging, ...gambling };
/** On the last one's turn the lamps run in violet (demo.js). */
LIGHTS[G.LAST] = (play, now) => {
  if (now > (play.turn || 0)) return null;
  const [mx, my] = [play.pad + (play.map.w * play.cell) / 2, play.pad + (play.map.h * play.cell) / 2];
  return (x, y) => { const at = (Math.atan2(y - my, x - mx) / Math.PI) * 1.5 - now / 420; return { k: Math.max(0.1, 1 - (at - Math.floor(at)) * 1.5), hue: 'violet' }; };
};
