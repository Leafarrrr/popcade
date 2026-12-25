// How an attack arrives: each boss brings it his own way. And what the tricks do that move the whole board, or take a
// block of the tray.
//
// A show for marks is planned first and played later: `show(play, list)` returns how long it takes, and what to do when
// it starts. Whatever is on its way, `arrive` puts it on the screen's board at the end, also when the show is skipped.
import * as G from './rules.js';
import * as arena from './arena.js';
import { FONT, INK, drawn, paintOf, paintProp, picture, prop, square } from './art.js';
import * as D from './demo.js';
import { calm, clamp, out, rnd, spring, tempo } from './fx.js';
import { gumArt, markArt, pusher, teeth, whatOf } from './marks.js';
import { SHAPES } from './shapes.js';
import { buzz, sound } from './sound.js';
import { bump, fmt, middle, move } from './ui.js';

const TAU = Math.PI * 2;
export const groupsOf = (all) => [...new Set(all.map((m) => m.g))].map((g) => all.filter((m) => m.g === g));
export const mean = (list) => list.reduce((s, n) => s + n, 0) / list.length;

/** The shadow of something above a square. `k`: from far away (0) to close (1). */
function shade(g, x, y, s, k) {
  g.globalAlpha = 0.1 + 0.32 * k;
  g.fillStyle = INK;
  g.beginPath(); g.ellipse(x, y + s * 0.06, s * (0.16 + 0.36 * k), s * (0.1 + 0.28 * k), 0, 0, 7); g.fill();
  g.globalAlpha = 1;
}
/** What is in the air, `s` canvas pixels wide: a square, a drop, a chip, a blob of gum. */
function flying(play, m, s) {
  if (m.way === 'gum') return gumArt(play.gum, s);
  const what = whatOf(play, m);
  if (typeof what !== 'string') return square(what, s);
  return drawn(`icon|${what}|${what === 'paw' && prop('paw') ? 1 : 0}`, s, s, (g) => { const a = markArt(what, false, s); const off = (a.width - s) / 2; g.beginPath(); g.rect(s * 0.17, s * 0.13, s * 0.66, s * 0.74); g.clip(); g.drawImage(a, -off, -off); });
}
/** A body that moves with what it does, and as fast. */
const swing = (node, frames, opts) => move(node, frames, { ...opts, duration: opts.duration / tempo.q });
/** The boss swings back and lets go. */
const throws = (play, ms = 460) => swing(play.node.face, [
  { transform: 'none' },
  { transform: 'translate(-9px, -10px) rotate(-24deg) scale(1.16)', offset: 0.42 },
  { transform: 'translate(20px, 22px) rotate(20deg) scale(1.34)', offset: 0.62 },
  { transform: 'none' },
], { duration: ms, easing: 'ease-in-out' });

// ================================================================ a mark is reached

/** What was marked is here: it lies on the board, or it bounces off the block that lies there. */
export function arrive(play, m, fast) {
  const { view: v, fx, css } = play;
  v.marks = v.marks?.filter((x) => x.i !== m.i || x.way !== m.way) || null;
  if (!v.marks?.length) v.marks = null;
  const pops = G.PARTS[m.way] === 'pop';
  const was = v.board[m.i];
  if (m.open) {
    if (m.way === 'gum') { if (was) v.board[m.i] = { ...was, g: 1 }; }
    else if (m.way === 'bite') v.board[m.i] = null;
    else if (m.way === 'lift') { v.board[m.i] = null; v.board[m.to] = was; }
    else if (m.way === 'nap' || m.way === 'stretch') v.board[m.i] = { ...play.stoneAt({}), s: 'cat', w: play.fight.link };
    else if (m.c != null) v.board[m.i] = { c: m.c };
    else if (m.way !== 'drip') v.board[m.i] = play.stoneAt(m);
  }
  play.paintSay();
  if (fast) return;
  const [x, y] = play.spot(m.i);
  if (m.open) {
    if (m.way === 'gum') {
      play.start('jelly', m.i, 520);
      fx.stars(x, y, 4, { power: 0.8, size: 12, colors: play.gum === 'kiss' ? ['#ff8fb8', '#fff'] : ['#ffa3dc', '#fff'], spread: css * 0.3 });
      sound.splat(); buzz.go(12);
      return;
    }
    if (m.way === 'grab') {
      play.start('jelly', m.i, 460);
      fx.orb(x, y, ...middle(play.node.face), { color: paintOf(was?.c).lite, size: 22, life: 0.42 });
      fx.cubes(x, y, css * 0.7, was?.c ?? 3, 3, 0.7);
      sound.square(m.k || 0); buzz.go(10);
      return;
    }
    if (m.way === 'bite') {
      if (was) play.start('pop', m.i, 200, { cell: was });
      fx.cubes(x, y, css * 0.8, was?.c ?? 3, 5, 0.9);
      sound.chomp(1); buzz.go(12);
      return;
    }
    if (m.way === 'drip') {
      fx.ring(x, y + css * 0.2, css * 0.1, css * 0.8, { color: play.actor.id === 'bandit' ? '#ffb3bd' : '#8fdcff', width: 7, life: 0.4 });
      fx.stars(x, y, 6, { power: 0.9, size: 12, colors: play.actor.id === 'bandit' ? ['#fb3b50', '#fff'] : ['#3fc1ff', '#a8ecff', '#fff'], spread: css * 0.2 });
      if (play.actor.id === 'bandit') sound.coin(); else sound.splash();
      buzz.go(8);
      return;
    }
    const color = m.c != null;
    play.start(m.way === 'ooze' ? 'grow' : 'drop', m.i, m.way === 'ooze' ? 420 : 360);
    if (!m.quiet) play.waves.push({ x: G.colOf(m.i) + 0.5, y: G.rowOf(m.i) + 0.5, t0: performance.now(), power: 0.12 });
    fx.stars(x, y + css * 0.35, m.quiet ? 3 : 5, { power: 0.8, size: 14, colors: color ? [paintOf(m.c).lite, '#fff'] : ['#eef1f8', '#c9d0e0', '#fff'], spread: css * 0.3, fall: 40 });
    if (m.quiet) return; // part of something bigger, that makes its own noise
    if (m.way === 'splat') { fx.cubes(x, y, css * 0.6, m.c, 4, 0.8); sound.splat(); } else if (color) sound.square(m.k || 0); else if (m.way === 'ooze') sound.grow(); else sound.stone(m.k);
    if (!color) play.punch(1.6);
    buzz.go(14);
    return;
  }
  if (pops || m.silent) return; // its square went in time: nothing is left to happen
  if (v.board[m.i]) play.start('jelly', m.i, 480);
  fx.ring(x, y, css * 0.35, css * 1.2, { color: '#7dffa0', width: 9 });
  fx.stars(x, y, 7, { power: 1.1, size: 14, colors: ['#fff', '#b8ffcb', '#43e06a'] });
  bounce(play, m, x, y);
  if (m.quiet && m.k > 2) return;
  sound.shield(m.k);
  buzz.go(9);
}

/** It bounces off the block that lay on its mark. */
function bounce(play, m, x, y) {
  const s = play.css;
  if (m.way === 'stomp' || m.way === 'nap') return;
  const side = x < innerWidth / 2 ? -1 : 1;
  const [vx, vy, spin] = [rnd(90, 210) * side, rnd(-430, -340), rnd(7, 11) * side];
  const guards = play.actor.id === 'king';
  const art = guards ? null : flying(play, m, s * play.fx.dpr);
  play.fx.add({
    life: 0.85,
    draw(g, t, p) {
      g.globalAlpha = p > 0.75 ? (1 - p) * 4 : 1;
      g.translate(x + vx * t, y + vy * t + 900 * t * t);
      g.rotate(spin * t);
      if (guards) guard(g, 0, 0, s * 0.95, 0); else g.drawImage(art, -s * 0.42, -s * 0.42, s * 0.84, s * 0.84);
    },
  }, true);
}

// ================================================================ how things arrive

/** Out of the sky, one after another. What belongs together comes down together. Paper and confetti take their time. */
export function fall(play, all) {
  const light = (m) => m.way === 'dust' || !!m.bill;
  const T = play.actor.id === 'speedy' ? 300 : all.some(light) ? 620 : 400;
  const groups = groupsOf(all).sort((a, b) => mean(a.map((m) => G.colOf(m.i))) - mean(b.map((m) => G.colOf(m.i))));
  const GAP = groups.length > 6 ? 55 : groups.length > 4 ? 75 : 100;
  groups.forEach((list, k) => { for (const m of list) m.k = k; });
  return {
    ms: T + (groups.length - 1) * GAP,
    go(at) {
      play.later(at, () => sound.throw());
      const s = play.css;
      for (const m of all) {
        const [x, y] = play.spot(m.i);
        const art = flying(play, m, s * play.fx.dpr);
        const turn = m.way === 'drip' && play.actor.id !== 'bandit' ? 0 : rnd(1.4, 2.6) * (m.k % 2 ? 1 : -1);
        const flutter = light(m);
        const phase = rnd(0, TAU);
        play.fly({
          wait: at + m.k * GAP, life: T / 1000, front: true,
          draw(g, t, p) {
            const q = flutter ? 0.8 * p + 0.2 * p * p : p * p;
            shade(g, x, y, s, q);
            const [cy, k] = [-s + (y + s) * q, flutter ? 1.25 - 0.25 * q : 1.7 - 0.7 * q];
            if (flutter) {
              g.translate(x + Math.sin(t * 9 + phase) * s * 0.7 * (1 - p), cy); g.rotate(Math.cos(t * 9 + phase) * 0.6 * (1 - p)); g.scale(k * (0.55 + 0.45 * Math.abs(Math.cos(t * 7 * (1 - p)))), k);
              g.drawImage(art, -s / 2, -s / 2, s, s);
              return;
            }
            // The air rushing past it
            g.strokeStyle = '#fff'; g.lineCap = 'round';
            for (const [dx, len, w] of [[-0.3, 1.5, 3], [0.05, 2.3, 4], [0.34, 1.2, 3]]) {
              g.globalAlpha = 0.5 * q; g.lineWidth = w;
              g.beginPath(); g.moveTo(x + dx * s, cy - s * 0.75); g.lineTo(x + dx * s, cy - s * (0.75 + len * q)); g.stroke();
            }
            g.globalAlpha = Math.min(1, p * 6);
            g.translate(x, cy); g.rotate(turn * (1 - q)); g.scale(k, k);
            g.drawImage(art, -s / 2, -s / 2, s, s);
          },
        });
        play.must(at + m.k * GAP + T, () => arrive(play, m, false));
      }
    },
  };
}

/** The boss winds up and throws a whole clump. It turns through the air in one piece. */
function toss(play, all) {
  const [WIND, T, GAP] = [210, 460, 300];
  const groups = groupsOf(all);
  return {
    ms: WIND + T + (groups.length - 1) * GAP,
    go(start) {
      const s = play.css;
      const { fx, node } = play;
      const [x0, y0] = middle(node.face);
      groups.forEach((list, n) => {
        const at = start + n * GAP;
        const spots = list.map((m) => play.spot(m.i));
        const arts = list.map((m) => flying(play, m, s * fx.dpr));
        const [cx, cy] = [mean(spots.map((p) => p[0])), mean(spots.map((p) => p[1]))];
        play.later(at, () => throws(play, WIND * 2.2));
        play.later(at + WIND, () => { if (play.actor.id === 'mochi') sound.meow(); sound.throw(); });
        const turn = (cx > x0 + 60 ? 1 : -1) * TAU;
        play.fly({
          wait: at + WIND, life: T / 1000, front: true,
          draw(g, t, p) {
            const up = Math.sin(Math.PI * p) * (46 + s);
            const [x, y] = [x0 + (cx - x0) * p, y0 + (cy - y0) * (0.35 * p + 0.65 * p * p) - up];
            for (const [sx, sy] of spots) shade(g, sx, sy, s, p * p);
            const k = 0.3 + 0.7 * out(clamp(p * 1.7, 0, 1)) + 0.4 * Math.sin(Math.PI * p);
            g.translate(x, y); g.rotate(turn * (1 - p) * (1 - p)); g.scale(k, k);
            spots.forEach(([sx, sy], i) => g.drawImage(arts[i], sx - cx - s / 2, sy - cy - s / 2, s, s));
          },
        });
        list.forEach((m, k) => { m.k = k; m.quiet = true; play.must(at + WIND + T, () => arrive(play, m, false)); });
        if (list.some((m) => m.open)) play.later(at + WIND + T, () => { sound.thud(); sound.stone(1); fx.ring(cx, cy, s * 0.6, s * 2.3, { color: '#dfe5f2', width: 11 }); play.punch(6); buzz.go([20, 14, 30]); });
      });
    },
  };
}

/** Thrown one by one from his hands, in a high arc: gum, kisses, paint, gold, sugar, candy. */
function lob(play, all) {
  const [WIND, T] = [150, 430];
  const groups = groupsOf(all);
  const GAP = groups.length > 6 ? 60 : 85;
  groups.forEach((list, k) => { for (const m of list) m.k = k; });
  return {
    ms: WIND + T + (groups.length - 1) * GAP,
    go(at) {
      const s = play.css;
      const [x0, y0] = middle(play.node.face);
      throws(play, Math.max(420, WIND + groups.length * GAP + 160));
      if (play.gum === 'kiss' && all[0].way === 'gum') play.later(at, () => sound.pick());
      groups.forEach((list, n) => {
        const start = at + WIND + n * GAP;
        play.later(start, () => sound.throw());
        for (const m of list) {
          const [x, y] = play.spot(m.i);
          const art = flying(play, m, s * play.fx.dpr);
          const high = 40 + s + Math.abs(x - x0) * 0.12;
          const turn = m.way === 'gum' ? 0.4 : TAU * (x > x0 ? 1 : -1);
          play.fly({
            wait: start, life: T / 1000, front: true,
            draw(g, t, p) {
              const [cx, cy] = [x0 + (x - x0) * p, y0 + (y - y0) * (0.4 * p + 0.6 * p * p) - Math.sin(Math.PI * p) * high];
              shade(g, x, y, s, p * p);
              const wob = m.way === 'gum' ? 0.16 * Math.sin(t * 40) : 0;
              const k = 0.4 + 0.6 * out(clamp(p * 2, 0, 1)) + 0.45 * Math.sin(Math.PI * p);
              g.translate(cx, cy); g.rotate(turn * (1 - p)); g.scale(k * (1 + wob), k * (1 - wob));
              g.drawImage(art, -s / 2, -s / 2, s, s);
            },
          });
          play.must(start + T, () => arrive(play, m, false));
        }
      });
    },
  };
}

/** Slime needs no flight: it creeps over from the square beside it. */
function ooze(play, all) {
  const GAP = 110;
  all.forEach((m, k) => { m.k = k; });
  return {
    ms: 260 + all.length * GAP,
    go(at) {
      swing(play.node.face, Array.from({ length: 7 }, (_, k) => ({ transform: k % 2 ? 'scale(1.2, .84)' : 'scale(.9, 1.16)' })), { duration: 700, easing: 'ease-in-out' });
      all.forEach((m, k) => {
        const [x, y] = play.spot(m.i);
        play.later(at + k * GAP, () => { if (m.open) play.fx.stars(x, y, 5, { power: 0.7, size: 13, colors: ['#d8ff5c', '#8ed11a', '#fff'], spread: play.css * 0.4 }); });
        play.must(at + k * GAP + 90, () => arrive(play, m, false));
      });
    },
  };
}

/** He takes the color out of your squares, and it flies to him. */
function grab(play, all) {
  all.forEach((m, k) => { m.k = k; });
  return {
    ms: 260 + all.length * 80,
    go(at) {
      play.later(at, () => { swing(play.node.face, [{ transform: 'none' }, { transform: 'translate(10px, 14px) scale(1.3) rotate(8deg)', offset: 0.3 }, { transform: 'translate(0, -4px) scale(1.2)', offset: 0.7 }, { transform: 'none' }], { duration: 620 }); sound.swat(); });
      all.forEach((m, k) => play.must(at + 160 + k * 80, () => arrive(play, m, false)));
    },
  };
}

/** Nibbles: teeth close on each square, and it is gone. */
function bite(play, all) {
  all.forEach((m, k) => { m.k = k; });
  const live = all.filter((m) => m.open);
  return {
    ms: live.length ? 340 + live.length * 120 : 60,
    go(at) {
      const s = play.css;
      live.forEach((m, k) => {
        const [x, y] = play.spot(m.i);
        play.fly({ wait: at + k * 120, life: 0.44, front: true, draw(g, t, p) { g.globalAlpha = p > 0.8 ? (1 - p) * 5 : 1; teeth(g, x, y, s * (1.5 - 0.5 * out(p)), clamp(p * 2, 0, 1)); } });
        play.must(at + k * 120 + 210, () => arrive(play, m, false));
      });
      for (const m of all) if (!m.open) play.must(at, () => arrive(play, m, false));
    },
  };
}

/** Rivet's crane lowers a whole girder on its hook. */
function crane(play, all) {
  const [T, GAP] = [640, 260];
  const groups = groupsOf(all);
  return {
    ms: T + (groups.length - 1) * GAP,
    go(start) {
      const s = play.css;
      groups.forEach((list, n) => {
        const at = start + n * GAP;
        const spots = list.map((m) => play.spot(m.i));
        const [cx, cy] = [mean(spots.map((p) => p[0])), mean(spots.map((p) => p[1]))];
        const arts = list.map((m) => flying(play, m, s * play.fx.dpr));
        play.later(at, () => sound.crane());
        play.fly({
          wait: at, life: (T + 420) / 1000, front: true,
          draw(g, t) {
            const p = clamp((t * 1000) / T, 0, 1);
            const up = clamp((t * 1000 - T) / 420, 0, 1);
            const y = -s * 2 + (cy + s * 2) * (1 - (1 - p) ** 2.2);
            const swing = Math.sin(t * 7) * 0.09 * (1 - p);
            const hook = y - s * 0.5 - (up ? up * up * (cy + s * 3) : 0);
            const x = cx + Math.sin(t * 7) * s * 0.4 * (1 - p);
            if (p < 1) for (const [sx, sy] of spots) shade(g, sx, sy, s, p);
            g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); g.moveTo(cx, -10); g.lineTo(x, hook - s * 0.7); g.stroke();
            g.strokeStyle = '#c9d0e0'; g.lineWidth = 2.2; g.stroke();
            paintProp(g, 'hook', x, hook - s * 0.75, s * 1.15, 0.52, 0);
            if (p >= 1) return;
            g.translate(x, y); g.rotate(swing);
            spots.forEach(([sx, sy], i) => g.drawImage(arts[i], sx - cx - s / 2, sy - cy - s / 2, s, s));
          },
        });
        list.forEach((m, k) => { m.k = k; m.quiet = true; play.must(at + T, () => arrive(play, m, false)); });
        if (list.some((m) => m.open)) play.later(at + T, () => { sound.clang(); sound.thud(); play.fx.ring(cx, cy, s * 0.6, s * 2.6, { color: '#ffd9c8', width: 11 }); play.punch(6); buzz.go([24, 14, 30]); });
      });
    },
  };
}

/** Which edge of the board these are closer to: 1 for the left one, -1 for the right one. */
const sideOf = (play, list) => (mean(list.map((m) => G.colOf(m.i))) < (play.map.w - 1) / 2 ? 1 : -1);
/** Along a row from the closer edge, hopping: Stoplight's barriers. */
function slideIn(play, all) {
  const runners = [];
  groupsOf(all).forEach((list, n) => {
    const side = sideOf(play, list);
    const far = (m) => (side > 0 ? G.colOf(m.i) : play.map.w - 1 - G.colOf(m.i));
    list.sort((a, b) => far(b) - far(a)).forEach((m, k) => { m.k = k; runners.push({ m, side, wait: n * 170 + k * 90, ms: 180 + far(m) * 52 }); });
  });
  return {
    ms: Math.max(...runners.map((r) => r.wait + r.ms)),
    go(at) {
      const s = play.css;
      play.later(at, () => { sound.honk(); throws(play); });
      for (const { m, side, wait, ms } of runners) {
        const [x, y] = play.spot(m.i);
        const from = side > 0 ? -s : innerWidth + s;
        const art = flying(play, m, s * play.fx.dpr);
        play.fly({
          wait: at + wait, life: ms / 1000, front: true,
          draw(g, t, p) {
            const hop = Math.abs(Math.sin(p * Math.PI * 3)) * s * 0.4 * (1 - p);
            shade(g, from + (x - from) * p, y + s * 0.35, s, 0.6);
            g.translate(from + (x - from) * p, y - hop); g.rotate(side * 0.2 * (1 - p));
            g.drawImage(art, -s / 2, -s / 2, s, s);
          },
        });
        play.must(at + wait + ms, () => arrive(play, m, false));
      }
    },
  };
}

// ---- something big comes down

/** All nine squares of this foot, whether there was anything on them or not. */
function patchOf(play, list) {
  const nine = play.view.marks?.filter((m) => m.way === 'foot' && m.g === list[0].g) || [];
  const cells = (nine.length ? nine : list).map((m) => m.i);
  const [rs, cs] = [cells.map(G.rowOf), cells.map(G.colOf)];
  return { r: (Math.min(...rs) + Math.max(...rs) + 1) / 2, c: (Math.min(...cs) + Math.max(...cs) + 1) / 2, cells };
}
function foot(play, all) {
  const [T, GAP] = [play.actor.id === 'rivet' ? 620 : 520, 380];
  const feet = groupsOf(all).map((list) => ({ list, ...patchOf(play, list) }));
  return {
    ms: T + (feet.length - 1) * GAP + 160,
    go(start) {
      const { fx, css: s } = play;
      feet.forEach(({ list, r, c, cells }, n) => {
        const at = start + n * GAP;
        const [x, y] = play.fromBoard(14 + c * s, 14 + r * s);
        const open = list.filter((m) => m.open);
        (COMES[play.actor.id] || COMES.giant)(play, at, T, x, y, s);
        play.must(at + T, () => {
          list.forEach((m, k) => { m.k = k; m.quiet = true; m.silent = true; arrive(play, m, false); });
          play.view.marks = play.view.marks?.filter((m) => m.way !== 'foot' || !cells.includes(m.i)) || null;
          fx.ring(x, y + s * 0.3, s, s * 3.6, { width: 16, life: 0.5, color: open.length ? '#fff' : '#7dffa0' });
          fx.stars(x, y + s, 14, { power: 1.4, size: 17, colors: ['#eef1f8', '#c9d0e0', '#fff'], spread: s * 1.2, fall: 60 });
          play.waves.push({ x: c, y: r, t0: performance.now(), power: 0.5 });
          play.punch(10);
          if (play.actor.id === 'mouse') sound.chomp(1);
          sound.smash();
          buzz.go([50, 30, 40]);
          if (!open.length) { play.later(120, () => { fx.label(x, y - s * 1.4, 'Missed!', { size: 32, colors: ['#fff', '#b8ff9a'], life: 1, rise: 20, tilt: -0.08 }); sound.shield(2); }); }
        });
      });
    },
  };
}
const COMES = {
  /** A shoe as big as nine squares. Its shadow comes first, then its sole. */
  giant(play, at, T, x, y, s) {
    play.later(at, () => sound.fly());
    play.fly({
      wait: at, life: (T + 420) / 1000, front: true,
      draw(g, t) {
        const ms = t * 1000;
        const p = clamp(ms / T, 0, 1);
        g.globalAlpha = 0.14 + 0.4 * p; g.fillStyle = INK;
        if (ms < T) { g.beginPath(); g.ellipse(x, y + s * 0.2, s * (0.5 + 1.1 * p), s * (0.4 + 1 * p), 0, 0, 7); g.fill(); }
        const q = clamp((ms - T * 0.55) / (T * 0.45), 0, 1);
        if (q <= 0) return;
        const up = clamp((ms - T - 170) / 250, 0, 1);
        const k = 1 + 2.6 * (1 - q * q) + 2.4 * up * up;
        g.globalAlpha = Math.min(1, q * 1.6) * (1 - up);
        g.translate(x, y - (1 - q * q) * s * 3 - up * s * 2); g.scale(k, k);
        if (!paintProp(g, 'boots', 0, 0, s * 2.9)) { g.fillStyle = '#343b5e'; for (const d of [-1, 1]) { g.beginPath(); g.ellipse(d * s * 0.7, d * s * 0.2, s * 0.55, s * 1.1, 0, 0, 7); g.fill(); } }
      },
    });
  },
  /** The wrecking ball swings in on its cable, hits, and swings on. */
  rivet(play, at, T, x, y, s) {
    play.later(at, () => sound.crane());
    const dir = x < innerWidth / 2 ? 1 : -1;
    play.fly({
      wait: at, life: (T + 460) / 1000, front: true,
      draw(g, t) {
        const p = (t * 1000 - T) / 520; // 0 when it hits
        const a = p < 0 ? -(((-p) ** 1.5)) * 1.2 : Math.sin(p * 1.6) * 0.95;
        const long = y + s * 2;
        const [px, py] = [x, -s * 2];
        const [bx, by] = [px + Math.sin(a) * long * dir, py + Math.cos(a) * long];
        g.globalAlpha = p > 0.6 ? clamp((0.88 - p) / 0.28, 0, 1) : 1;
        g.strokeStyle = INK; g.lineWidth = 7; g.lineCap = 'round';
        g.beginPath(); g.moveTo(px, py); g.lineTo(bx + s * 0.3 * dir, by - s * 0.9); g.stroke();
        if (!paintProp(g, 'ball', bx, by, s * 3, 0.45, 0.66, dir > 0)) { g.fillStyle = INK; g.beginPath(); g.arc(bx, by, s, 0, 7); g.fill(); }
      },
    });
  },
  /** Two jaws, one from above and one from below. */
  mouse(play, at, T, x, y, s) {
    play.later(at, () => sound.creak());
    play.fly({
      wait: at, life: (T + 340) / 1000, front: true,
      draw(g, t) {
        const ms = t * 1000;
        const shut = ms < T ? clamp((ms - T * 0.5) / (T * 0.5), 0, 1) ** 2 : 1 - clamp((ms - T - 90) / 250, 0, 1);
        g.globalAlpha = Math.min(1, ms / 140) * (ms > T + 200 ? clamp((T + 340 - ms) / 140, 0, 1) : 1);
        for (const d of [-1, 1]) {
          const edge = y + d * s * (0.12 + 1.9 * (1 - shut));
          g.fillStyle = '#ff8fc8'; g.strokeStyle = INK; g.lineWidth = s * 0.09; g.lineJoin = 'round';
          g.beginPath(); g.roundRect(x - s * 1.75, d < 0 ? edge - s * 0.95 : edge, s * 3.5, s * 0.95, s * 0.42); g.fill(); g.stroke();
          g.fillStyle = '#fff';
          for (let k = -3; k <= 3; k++) { const tx = x + k * s * 0.46; g.beginPath(); g.moveTo(tx - s * 0.2, edge); g.lineTo(tx, edge - d * s * 0.42); g.lineTo(tx + s * 0.2, edge); g.closePath(); g.fill(); g.stroke(); }
        }
      },
    });
  },
};

/** Mochi jumps off his picture and curls up, if there is room for him. */
function nap(play, all) {
  const T = 560;
  const open = all.every((m) => m.open);
  const spots = all.map((m) => m.i);
  return {
    ms: T + (open ? 200 : 420),
    go(at) {
      const { css: s, fx, node } = play;
      const [rs, cs] = [spots.map(G.rowOf), spots.map(G.colOf)];
      const [w, h] = [Math.max(...cs) - Math.min(...cs) + 1, Math.max(...rs) - Math.min(...rs) + 1];
      const [x, y] = play.fromBoard(14 + (Math.min(...cs) + w / 2) * s, 14 + (Math.max(...rs) + 1) * s);
      const [x0, y0] = middle(node.face);
      const img = prop('nap');
      const tall = Math.min(h * s * 0.94, w * s * 0.98 * (img ? img.naturalHeight / img.naturalWidth : 0.7));
      play.later(at, () => sound.meow());
      play.fly({
        wait: at, life: (T + (open ? 0 : 420)) / 1000, front: true,
        draw(g, t) {
          const ms = t * 1000;
          const p = clamp(ms / T, 0, 1);
          const away = clamp((ms - T) / 420, 0, 1); // no bed for him here
          const k = 0.4 + 0.6 * p + 0.25 * Math.sin(Math.PI * p);
          const cx = x0 + (x - x0) * p + (x0 - x) * away;
          const cy = y0 + 20 + (y - y0 - 20) * (0.4 * p + 0.6 * p * p) - Math.sin(Math.PI * p) * s * 1.6 + (y0 + 20 - y) * away - Math.sin(Math.PI * away) * s * 1.6;
          g.globalAlpha = 1 - away * away;
          g.translate(cx, cy); g.rotate((1 - p) * -0.5 + away * 5); g.scale(k, k);
          paintProp(g, 'nap', 0, 0, tall, 0.5, 1);
        },
      });
      play.must(at + T, () => {
        all.forEach((m, k) => { m.k = k; m.quiet = true; arrive(play, m, false); });
        play.waves.push({ x: mean(cs) + 0.5, y: mean(rs) + 0.5, t0: performance.now(), power: 0.4 });
        play.punch(5);
        if (open) { sound.thud(); fx.stars(x, y - tall / 2, 12, { power: 1, size: 16, colors: ['#fff6e8', '#fff', '#ffd9a0'], spread: s }); } else { sound.meow(); fx.label(x, y - tall, 'No bed!', { size: 28, colors: ['#fff', '#b8ff9a'], life: 1, rise: 24 }); }
        buzz.go([20, 20, 20]);
      });
    },
  };
}
/** Or he lies down along a line, longer and longer. */
function stretch(play, all) {
  const list = [...all].sort((a, b) => a.i - b.i);
  list.forEach((m, k) => { m.k = k; m.quiet = k > 0; });
  return {
    ms: 200 + list.length * 90,
    go(at) {
      play.later(at, () => sound.meow());
      list.forEach((m, k) => play.must(at + 120 + k * 90, () => arrive(play, m, false)));
    },
  };
}

// ---- the King

/** A royal guard on his feet at (x, y), `s` tall. `step` counts his steps; `side` 1 or -1 lets him run that way. */
function guard(g, x, y, s, step, side = 0) {
  const img = prop(side ? 'march' : 'guard') || prop('guard');
  g.save();
  g.translate(x, y);
  g.globalAlpha *= 0.28; g.fillStyle = INK;
  g.beginPath(); g.ellipse(0, s * 0.42, s * 0.3, s * 0.08, 0, 0, 7); g.fill();
  g.globalAlpha /= 0.28;
  g.translate(0, -Math.abs(Math.sin(step * Math.PI)) * s * 0.16);
  g.rotate(Math.sin(step * Math.PI) * 0.09);
  if (side < 0) g.scale(-1, 1);
  if (img) { const h = s * 1.12; const w = (h * img.naturalWidth) / img.naturalHeight; g.drawImage(img, -w * 0.45, s * 0.46 - h, w, h); } else { g.fillStyle = '#fb3b50'; g.beginPath(); g.roundRect(-s * 0.25, -s * 0.4, s * 0.5, s * 0.8, s * 0.2); g.fill(); }
  g.restore();
}

/** The King's guards: down a column, along a row, or out of the sky by parachute. */
function march(play, all) {
  // Work out when each of them arrives, before anything moves: the step has to know how long it takes.
  const walkers = [];
  groupsOf(all).forEach((list, n) => {
    const { way } = list[0];
    const start = n * 170;
    if (way === 'col') {
      list.sort((a, b) => G.rowOf(b.i) - G.rowOf(a.i)).forEach((m, k) => walkers.push({ m, way, wait: start + k * 140, ms: (G.rowOf(m.i) + 1.4) * 74 }));
    } else if (way === 'row') {
      const side = sideOf(play, list);
      const far = (m) => (side > 0 ? G.colOf(m.i) : play.map.w - 1 - G.colOf(m.i));
      list.sort((a, b) => far(b) - far(a)).forEach((m, k) => walkers.push({ m, way, side, wait: start + k * 140, ms: (far(m) + 1.6) * 74 }));
    } else list.sort((a, b) => G.rowOf(b.i) - G.rowOf(a.i) || a.i - b.i).forEach((m, k) => walkers.push({ m, way: 'chute', wait: start + k * 85, ms: 760 }));
  });
  walkers.sort((a, b) => a.wait + a.ms - b.wait - b.ms).forEach((w, k) => { w.m.k = k % 5; });
  const total = Math.max(...walkers.map((w) => w.wait + w.ms));
  return {
    ms: total,
    go(at) {
      const s = play.css;
      play.later(at, () => { if (walkers.some((w) => w.way === 'chute')) sound.chute(); else sound.fanfare(); });
      swing(play.node.face, [{ transform: 'none' }, { transform: 'translate(-4px, -9px) rotate(-14deg) scale(1.18)', offset: 0.3 }, { transform: 'translate(12px, 8px) rotate(13deg) scale(1.22)', offset: 0.55 }, { transform: 'none' }], { duration: 560, easing: 'ease-in-out' });
      const [, top] = play.fromBoard(0, 0);
      for (const { m, way, side, wait, ms } of walkers) {
        const [x, y] = play.spot(m.i);
        const phase = rnd(0, 6);
        play.fly({
          wait: at + wait, life: ms / 1000, front: true,
          draw(g, t, p) {
            if (way === 'chute') {
              // He floats down swinging, and folds his parachute just before he lands.
              const open = clamp((1 - p) / 0.14, 0, 1);
              const swing = Math.sin(t * 6 + phase) * 0.16 * (1 - p);
              shade(g, x, y, s, p);
              g.translate(x + Math.sin(t * 3 + phase) * 9 * (1 - p), -s * 2 + (y + s * 2) * (0.85 * p + 0.15 * p * p));
              g.rotate(swing);
              const img = prop('chute');
              if (img) { const h = s * 1.25; const w = (h * img.naturalWidth) / img.naturalHeight; g.save(); g.translate(0, -s * 0.42); g.scale(0.3 + 0.7 * open, 0.5 + 0.5 * open); g.globalAlpha = clamp(open * 2.5, 0, 1); g.drawImage(img, -w / 2, -h * 0.967, w, h); g.restore(); }
              guard(g, 0, 0, s, 0);
              return;
            }
            const step = (p * ms) / 105;
            const grow = clamp(p * 6, 0, 1);
            g.globalAlpha = grow;
            if (way === 'col') guard(g, x, top - s * 0.4 + (y - top + s * 0.4) * p, s * (0.5 + 0.5 * grow), step);
            else { const from = side > 0 ? -s : innerWidth + s; guard(g, from + (x - from) * p, y, s, step, side); }
          },
        });
        play.must(at + wait + ms, () => arrive(play, m, false));
      }
      if (walkers.some((w) => w.way !== 'chute')) for (let t = 90; t < total - 60; t += 130) play.later(at + t, () => sound.stomp());
    },
  };
}

/** His last bar: the King leaves his picture, jumps out of sight and comes down on the board himself. */
function stomp(play, all, { perfect }) {
  const [UP, HANG, DOWN, STAND, HOME] = [330, 380, 150, 170, 460];
  const hit = UP + HANG + DOWN;
  return {
    ms: hit + 130,
    go(at) {
      const { fx, node } = play;
      const { face } = node;
      const s = play.css;
      const [rows, cols] = [all.map((m) => G.rowOf(m.i)), all.map((m) => G.colOf(m.i))];
      const [ax, ay] = play.spot(G.at(Math.min(...rows), Math.min(...cols)));
      const [bx, by] = play.spot(G.at(Math.max(...rows), Math.max(...cols)));
      const [cx, cy] = [(ax + bx) / 2, (ay + by) / 2];
      const [x0, y0] = middle(face);
      const small = face.offsetHeight * 1.04;
      const big = s * 3.5;
      const [king, dazed] = [picture('bosses/king'), picture('bosses/kingdazed')];
      if (king) play.later(at, () => { face.style.opacity = 0; });
      play.fly({
        wait: at, life: (hit + STAND + HOME) / 1000, front: true,
        draw(g, t) {
          const ms = t * 1000;
          const pic = (img, x, y, h, turn = 0, sx = 1, sy = 1) => {
            if (!img) return;
            const w = (h * img.naturalWidth) / img.naturalHeight;
            g.translate(x, y); g.rotate(turn); g.scale(sx, sy); g.drawImage(img, -w / 2, -h, w, h);
          };
          if (ms < UP) {
            // Down in the knees, then up and away
            const p = ms / UP;
            const q = clamp((p - 0.35) / 0.65, 0, 1);
            const low = p < 0.35 ? Math.sin((Math.PI * p) / 0.7) : 1 - q;
            pic(king, x0 + 14 * q, y0 + small / 2 - q * q * (y0 + small * 3), small * (1 + q * 0.8), 0, 1 + 0.2 * low, 1 - 0.26 * low);
          } else if (ms < hit) {
            const p = (ms - UP) / (HANG + DOWN);
            const q = clamp((ms - UP - HANG) / DOWN, 0, 1);
            // Only his shadow, bigger and bigger
            g.globalAlpha = 0.18 + 0.4 * p; g.fillStyle = INK;
            g.beginPath(); g.ellipse(cx, cy + s * 0.5, s * (0.4 + 1.5 * p), s * (0.3 + 1.1 * p), 0, 0, 7); g.fill();
            g.globalAlpha = 1;
            if (q > 0) pic(king, cx, -20 + (cy + s * 1.5 + 20) * q, big, 0, 0.86, 1.2);
          } else {
            const p = ms - hit;
            if (perfect) {
              // Blocked, by every square: he bounces off, and sees stars
              const q = clamp(p / (STAND + HOME), 0, 1);
              const y = cy + s * 1.5 + (y0 + small / 2 - cy - s * 1.5) * q - Math.sin(Math.PI * q) * 90;
              pic(dazed || king, cx + (x0 - cx) * q, y, big + (small - big) * q, -TAU * q);
            } else if (p < STAND) {
              const k = Math.exp(-p / 60) * Math.cos(p / 26);
              pic(king, cx, cy + s * 1.5, big, 0, 1 + 0.3 * k, 1 - 0.36 * k);
            } else {
              const q = clamp((p - STAND) / HOME, 0, 1);
              const e = q * q * (3 - 2 * q);
              pic(king, cx + (x0 - cx) * e, cy + s * 1.5 + (y0 + small / 2 - cy - s * 1.5) * e - Math.sin(Math.PI * q) * 80, big + (small - big) * e, -0.25 * Math.sin(Math.PI * q));
            }
          }
        },
      });
      play.later(at, () => sound.throw());
      play.later(at + UP * 0.35, () => sound.grow());
      play.later(at + UP + 60, () => sound.fly());
      all.forEach((m, k) => { m.k = k; m.quiet = true; play.must(at + hit, () => arrive(play, m, false)); });
      play.must(at + hit, () => {
        fx.ring(cx, cy + s * 0.4, s, s * 5.2, { width: 20, life: 0.55 });
        fx.ring(cx, cy + s * 0.4, s, s * 3.6, { width: 9, color: '#ffe14a', life: 0.45, wait: 60 });
        for (let k = 0; k < 7; k++) fx.cubes(cx + rnd(-1.6, 1.6) * s, cy + s * rnd(0.6, 1.5), s * 0.9, 'knight', 2, 1.25);
        fx.stars(cx, cy + s, 18, { power: 1.7, size: 18, colors: ['#eef1f8', '#c9d0e0', '#fff'], spread: s, fall: 60 });
        fx.flash(0.3);
        play.waves.push({ x: (cx - ax) / s + Math.min(...cols) + 0.5, y: (cy - ay) / s + Math.min(...rows) + 0.5, t0: performance.now(), power: 0.62 });
        play.punch(12);
        sound.smash();
        buzz.go([60, 30, 60]);
        if (perfect) fx.label(cx, cy - s, 'Ow!', { size: 40, colors: ['#fff', '#ffc41c'], life: 0.9, rise: 40, tilt: -0.1 });
      });
      play.must(at + hit + STAND + HOME - 20, () => { face.style.opacity = ''; bump(face, 1.3, 280); });
    },
  };
}

// ---- which one it is

const BIG_ONES = new Set(['clump', 'slab', 'stomp']);
/** Which show brings these marks: by what they are, and whose. */
function showOf(play, { way }) {
  const { id, boss } = play.actor;
  switch (way) {
    case 'foot': return foot;
    case 'gum': case 'gold': case 'splat': return lob;
    case 'grab': return grab;
    case 'bite': return bite;
    case 'ooze': return ooze;
    case 'nap': return nap;
    case 'stretch': return stretch;
    case 'drip': case 'dust': case 'bill': return fall;
    default:
  }
  if (id === 'king') return way === 'stomp' ? stomp : march;
  if (id === 'rivet' && way === 'row') return crane;
  if (id === 'stoplight' && way === 'row') return slideIn;
  if (id === 'mouse' || id === 'sweetheart') return lob;
  return boss && BIG_ONES.has(way) ? toss : fall;
}
/** What the arena behind the game does about it. */
const CUES = { foot: 'champSay', row: 'champHook', bite: 'champEat', gum: 'champLove', drip: 'champLove', splat: 'champPaint', nap: 'champNap', stretch: 'champStretch' };

/** Brings what was marked to the board, each boss his own way. */
export function land(play, e) {
  let all = [...e.came.map((m) => ({ ...m, open: true })), ...e.met.filter((m) => !m.off).map((m) => ({ ...m, open: false }))].sort((a, b) => a.g - b.g);
  if (D.isHim(play)) { all = D.land(play, all); if (!all.length) { play.step(60, () => { play.view.marks = null; }); return; } } // what he does by hand
  const shows = new Map();
  for (const list of groupsOf(all)) { const show = showOf(play, list[0]); shows.set(show, [...(shows.get(show) || []), ...list]); }
  const plans = [...shows].map(([show, list], n) => ({ at: n * 180, cue: CUES[list[0].way], ...show(play, list, e) }));
  const total = Math.max(0, ...plans.map((p) => p.at + p.ms));
  play.step(total + 130, (fast) => {
    if (fast) { for (const m of all) arrive(play, m, true); return; }
    for (const p of plans) { p.go(p.at); if (p.cue) play.later(p.at, () => arena.cue(p.cue, { move: 'wreck' })); }
  });
  play.step(0, () => { play.view.marks = null; });
}

// ================================================================ the tricks that move everything

/** A square that goes over the edge, tumbling. `a`: which way it was pushed. */
function tumble(play, i, cell, a, wait = 0) {
  if (!cell) return;
  const [x, y] = play.spot(i);
  const s = play.css;
  const art = square(play.look(cell), s * play.fx.dpr);
  const [vx, vy, turn] = [Math.cos(a) * rnd(190, 260) + rnd(-40, 40), Math.sin(a) * rnd(190, 260) - rnd(140, 220), rnd(5, 9) * (Math.random() < 0.5 ? -1 : 1)];
  play.fx.add({ life: 0.9, wait, draw(g, t, p) { g.globalAlpha = p > 0.7 ? (1 - p) / 0.3 : 1; g.translate(x + vx * t, y + vy * t + 780 * t * t); g.rotate(turn * t); g.drawImage(art, -s / 2, -s / 2, s, s); } }, true);
}
/** One of the moves to come has come. */
const done = (play, k) => { const v = play.view; if (v.moves) { const n = v.moves.findIndex((m) => m.k === k); if (n >= 0) v.moves = v.moves.filter((_, i) => i !== n); } };
/** The whole board turns around itself, or left and right change places. `way`: how, on a board of this shape. */
function whirl(play, k, way) {
  const dur = { quarter: 660, half: 760, flip: 600 }[way];
  play.step(dur + 130, (fast) => {
    const { view: v, fx, map } = play;
    const was = v.board;
    v.board = was.slice();
    for (const i of map.cells) v.board[map.ways[way][i]] = was[i];
    done(play, k);
    if (fast) return;
    play.anims.clear();
    if (!calm()) play.twist = { way, t0: performance.now(), dur: dur / tempo.q };
    swing(play.node.face, [{ transform: 'none' }, { transform: 'scale(1.25) rotate(180deg)', offset: 0.5 }, { transform: 'scale(1) rotate(360deg)' }], { duration: dur, easing: 'ease-in-out' });
    const [x, y] = play.center();
    fx.ring(x, y, play.css * 0.5, play.css * 5, { width: 14, color: '#fff', life: 0.6 });
    sound.swat();
    play.later(dur * 0.45, () => sound.fly());
    play.later(dur, () => { play.punch(6); sound.land(); buzz.go([18, 18, 30]); for (const i of map.cells) if (v.board[i] && !play.anims.has(i)) play.start('jelly', i, 380); });
    arena.cue('champPaint');
  });
}

/** What the screen shows for each of these events. play.js looks here for everything it has no show of its own for. */
export const ON = {
  spin(play, e) { whirl(play, 'spin', e.way); },
  flip(play, e) { whirl(play, 'flip', e.way); },

  /** A car, or a paw, shoves a whole line one square on. */
  push(play, { way, by, lane }) {
    const a = way === 'row' ? (by > 0 ? 0 : Math.PI) : by > 0 ? Math.PI / 2 : -Math.PI / 2;
    const [COME, SHOVE] = [260, 250];
    play.step(COME + SHOVE + 170, (fast) => {
      const { view: v } = play;
      const was = lane.map((i) => v.board[i]);
      const go = () => lane.forEach((i, k) => { v.board[i] = k ? was[k - 1] : null; });
      done(play, 'push');
      if (fast) { go(); return; }
      const s = play.css;
      const [x0, y0] = play.spot(lane[0]);
      const [ux, uy] = [Math.cos(a), Math.sin(a)];
      play.fly({
        life: (COME + SHOVE + 260) / 1000, front: true,
        draw(g, t) {
          const ms = t * 1000;
          const k = ms < COME ? -3.4 + 2.4 * (ms / COME) ** 1.6 : ms < COME + SHOVE ? -1 + out((ms - COME) / SHOVE) : -3.4 * ((ms - COME - SHOVE) / 260) ** 2;
          pusher(play, g, x0 + ux * k * s, y0 + uy * k * s, s * 1.12, a);
        },
      });
      if (play.actor.id === 'mochi') play.later(40, () => sound.meow()); else play.later(20, () => sound.honk());
      play.must(COME, () => {
        go();
        // Each comes from the square before it, which may be on the other side of a hole.
        lane.forEach((i, k) => { if (k && v.board[i]) play.start('shift', i, SHOVE, { dx: G.colOf(lane[k - 1]) - G.colOf(i), dy: G.rowOf(lane[k - 1]) - G.rowOf(i) }); });
        const end = lane.length - 1;
        tumble(play, lane[end], was[end], a);
        const [ex, ey] = play.spot(lane[end]);
        if (was[end]) play.fx.stars(ex + ux * s * 0.5, ey + uy * s * 0.5, 6, { power: 1, size: 13 });
        sound.swat(); sound.land();
        play.punch(4);
        buzz.go([14, 20, 20]);
      });
      arena.cue(play.actor.id === 'mochi' ? 'champSwat' : 'champTraffic');
    });
  },

  /** A new floor comes up from below, and everything goes up one. */
  floor(play, { gaps }) {
    play.step(760, (fast) => {
      const { view: v, map: { cols } } = play;
      const was = v.board;
      v.board = was.slice();
      cols.forEach((line, c) => line.forEach((i, k) => { v.board[i] = k + 1 < line.length ? was[line[k + 1]] : gaps.includes(c) ? null : { c: -1, s: 'floor' }; }));
      done(play, 'floor');
      if (fast) return;
      play.anims.clear();
      cols.forEach((line, c) => {
        line.forEach((i, k) => { if (v.board[i]) play.start('shift', i, 520, { dx: 0, dy: k + 1 < line.length ? G.rowOf(line[k + 1]) - G.rowOf(i) : 1, wait: c * 14 }); });
        tumble(play, line[0], was[line[0]], -Math.PI / 2, 60);
        const [x, y] = play.spot(line[line.length - 1]);
        play.fx.stars(x, y + play.css / 2 - 6, 2, { power: 0.9, size: 14, colors: ['#e6e9ef', '#c7ccd6', '#fff'], fall: 60 });
      });
      swing(play.node.wrap, Array.from({ length: 9 }, (_, k) => ({ transform: k === 0 || k === 8 ? 'none' : `translate(${k % 2 ? 3 : -3}px, ${k % 3 ? 2 : -2}px)` })), { duration: 480, easing: 'linear' });
      sound.crane();
      play.later(420, () => { sound.thud(); play.punch(5); });
      buzz.go([20, 20, 20, 20, 40]);
      arena.cue('champRise');
    });
  },

  /** Lines that can't pop from now on. */
  freeze(play, e) {
    const some = e.rows.length + e.cols.length > 0;
    play.step(some ? 520 : 0, (fast) => {
      const { view: v, fx, css: s } = play;
      const same = JSON.stringify(v.frozen) === JSON.stringify({ rows: e.rows, cols: e.cols });
      v.frozen = { rows: e.rows, cols: e.cols };
      done(play, 'light');
      play.paintDoes();
      if (fast || !some || same) return;
      const [x, y] = play.center();
      const { id } = play.actor;
      if (id === 'judge') {
        const rows = e.cols.length > 0;
        fx.boom(x, y - s * 0.4, rows ? 'Only rows!' : 'Only columns!', { sub: rows ? 'Columns have to wait' : 'Rows have to wait', color: '#2f8dff', lite: '#b8dcff', size: Math.min(46, innerWidth / 8.6), life: 1.15 });
        for (const k of [0, 130]) play.later(k, () => { sound.knock(); play.punch(4); });
        swing(play.node.face, [{ transform: 'none' }, { transform: 'translateY(-10px) rotate(-14deg) scale(1.2)', offset: 0.3 }, { transform: 'translateY(8px) rotate(10deg) scale(1.1)', offset: 0.5 }, { transform: 'none' }], { duration: 420 });
        return;
      }
      const cells = [...new Set([...e.rows.flatMap((n) => G.lineOf('row', n)), ...e.cols.flatMap((n) => G.lineOf('col', n))])];
      for (const i of cells) if (Math.random() < 0.6) fx.stars(...play.spot(i), 1, { power: 0.6, size: 14, colors: id === 'frame' ? ['#fff6b0', '#ffc41c'] : ['#ff9aa8', '#fff'], spread: s * 0.4 });
      if (id === 'frame') { sound.clang(); fx.label(x, y, e.rows.length + e.cols.length > 3 ? 'All framed!' : 'Framed!', { size: 34, colors: ['#fff6b0', '#ffc41c'], life: 0.95 }); } else { sound.ding(); fx.label(x, y, 'Red light!', { size: 34, colors: ['#fff', '#ff8a9e'], life: 0.95 }); arena.cue('champLights'); }
      buzz.go(14);
    });
  },
  thaw(play, e, next) {
    play.step(next?.t === 'pop' ? 260 : 60, (fast) => {
      const { view: v, fx } = play;
      const { rows, cols } = v.frozen;
      v.frozen = { rows: [], cols: [] };
      play.paintDoes();
      if (next?.t !== 'pop') return;
      play.from = play.middleOf();
      if (fast) return;
      const [x, y] = play.center();
      fx.label(x, y - play.css * 2.6, 'Now it pops!', { size: 30, colors: ['#fff', '#b8ff9a'], life: 1, rise: 10 });
      for (const i of [...rows.flatMap((n) => G.lineOf('row', n)), ...cols.flatMap((n) => G.lineOf('col', n))]) if (v.board[i]) play.start('hop', i, 360);
      sound.ding();
    });
  },

  /** Points run out of the bar again. */
  leak(play, e) {
    play.step(e.cells.length ? 460 : 340, (fast) => {
      const { view: v, fx, node } = play;
      v.bar = e.bar;
      v.left = e.left;
      if (fast) { play.paintBars(); return; }
      const [tx, ty] = middle(node.bars.children[e.bar] || node.bars);
      e.cells.forEach((i, k) => fx.orb(...play.spot(i), tx, ty, { color: play.actor.id === 'bandit' ? '#ff8a9e' : '#63d6ff', size: 20, life: 0.34, wait: k * 40 }));
      play.later(e.cells.length ? 330 : 60, () => {
        play.paintBars();
        bump(node.bars, 1.05, 300);
        fx.label(tx, ty + 24, e.left > e.was ? `−${fmt(e.left - e.was)}` : 'Already full!', { size: e.left > e.was ? 26 : 19, colors: ['#dff6ff', '#4fb8ff'], life: 1.1, rise: -12 });
        fx.ring(tx, ty, 8, 60, { color: '#8fdcff', width: 8 });
        sound.back();
        buzz.go([16, 24, 16]);
      });
    });
  },

  // ---- the tray

  /** He takes the block he wanted, and throws it on the board as stones. */
  snatch(play, e) {
    const [TAKE, HOLD, T] = [280, 170, 420];
    const ms = TAKE + HOLD + T;
    let piece = null;
    play.step(ms + 140, (fast) => {
      const { view: v, fx, css: s, node } = play;
      piece = v.tray[e.slot];
      v.tray[e.slot] = null;
      const marks = v.marks || [];
      v.marks = marks.filter((m) => m.way !== 'snatch');
      if (!v.marks.length && !v.moves?.length) v.marks = null;
      const put = (quick) => {
        e.cells.forEach((i, k) => { v.board[i] = play.stoneAt({}); if (quick) return; play.start('drop', i, 360); play.rubble(i, null); if (k < 3) play.later(k * 40, () => sound.stone(k)); });
      };
      if (fast || !piece) { put(true); return; }
      const [x0, y0] = play.slotCenter(e.slot);
      const [x1, y1] = middle(node.face);
      const shape = SHAPES[piece.s];
      const art = square({ c: piece.c }, s * fx.dpr);
      const small = play.traySize(piece) / play.dpr;
      play.fly({
        life: TAKE / 1000, front: true,
        draw(g, t, p) {
          const k = p * p;
          const q = small * (1 - 0.35 * p);
          g.translate(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k - Math.sin(Math.PI * p) * 30); g.rotate(-p * 3);
          for (const [r, c] of shape.cells) g.drawImage(art, (c - shape.w / 2) * q, (r - shape.h / 2) * q, q, q);
        },
      });
      swing(node.face, [{ transform: 'none' }, { transform: 'translate(8px, 20px) scale(1.35)', offset: 0.3 }, { transform: 'scale(1.1, .9)', offset: 0.42 }, { transform: 'translate(-9px, -10px) rotate(-24deg) scale(1.2)', offset: 0.55 }, { transform: 'translate(18px, 20px) rotate(18deg) scale(1.3)', offset: 0.68 }, { transform: 'none' }], { duration: ms, easing: 'ease-in-out' });
      sound.swat();
      play.later(TAKE, () => { sound.chomp(2); fx.cubes(x1, y1, 20, piece.c, 6, 0.9); });
      play.later(TAKE + HOLD, () => sound.throw());
      const stone = square(play.stoneAt({}), s * fx.dpr);
      for (const i of e.cells) {
        const [x, y] = play.spot(i);
        play.fly({ wait: TAKE + HOLD, life: T / 1000, front: true, draw(g, t, p) { shade(g, x, y, s, p * p); g.translate(x1 + (x - x1) * p, y1 + (y - y1) * (0.35 * p + 0.65 * p * p) - Math.sin(Math.PI * p) * (40 + s)); g.rotate(TAU * (1 - p)); const k = 0.5 + 0.5 * p + 0.3 * Math.sin(Math.PI * p); g.scale(k, k); g.drawImage(stone, -s / 2, -s / 2, s, s); } });
      }
      play.must(ms, () => { put(false); play.punch(5); play.paintSay(); buzz.go([20, 20, 30]); });
      arena.cue('champSteal');
    });
  },
  /** Too late: that block is on the board already. */
  outwit(play, e, next) {
    play.step(0, (fast) => {
      const { view: v } = play;
      v.marks = v.marks?.filter((m) => m.way !== 'snatch') || null;
      v.moves = v.moves?.filter((m) => m.k !== 'trade') || null;
      if (v.marks && !v.marks.length && !v.moves?.length) v.marks = null;
      v.tray = v.tray.map((p) => (p?.want ? { ...p, want: undefined } : p));
      play.paintSay();
      if (fast || next?.from !== 'tray') return;
      const [x, y] = middle(play.node.face);
      play.fx.label(x + 46, y + 30, 'Too late!', { size: 24, colors: ['#fff', '#b8ff9a'], life: 1.1, rise: -10, tilt: -0.06 });
      swing(play.node.face, [{ transform: 'none' }, { transform: 'rotate(-14deg) translateY(5px) scale(.92)', offset: 0.4 }, { transform: 'rotate(10deg) scale(.96)', offset: 0.7 }, { transform: 'none' }], { duration: 480 });
      sound.level(1);
    });
  },
  /** A hidden block shows itself, or a chain comes off. */
  open(play, e) {
    play.step(e.why === 'bar' ? 0 : 150, (fast) => {
      const { view: v, fx } = play;
      for (const k of e.slots) {
        const p = v.tray[k];
        if (!p) continue;
        const { tied, held } = p;
        v.tray[k] = { ...p, hid: undefined, tied: undefined, held: undefined };
        if (fast) continue;
        if (held) { D.letGo(play, k, p); sound.pick(); continue; }
        v.born[k] = performance.now();
        const [x, y] = play.slotCenter(k);
        if (tied) {
          if (play.actor.id === 'sweetheart') { fx.cubes(x, y, 24, 0, 8, 1); sound.splat(); } else { fx.cubes(x, y, 20, 'lead', 8, 1.1); fx.cubes(x, y, 18, 1, 4, 1); sound.clang(); }
          fx.label(x, y - 34, 'Free!', { size: 24, colors: ['#fff', '#b8ff9a'], life: 0.9 });
        } else { fx.ring(x, y, 10, 60, { color: '#d9a6ff', width: 9 }); fx.stars(x, y, 7, { power: 0.9, size: 14 }); sound.flip(1); }
        buzz.go(10);
      }
    });
  },

  /** An attack that doesn't come. */
  calm(play, e) {
    play.step(e.why === 'skip' ? 420 : 520, (fast) => {
      const { view: v, fx } = play;
      const gone = v.marks || [];
      if (e.why !== 'skip') { v.marks = null; v.moves = null; v.tray = v.tray.map((p) => (p?.want ? { ...p, want: undefined } : p)); }
      v.wait = play.fight.wait;
      play.paintNext();
      play.paintSay();
      if (fast) return;
      for (const m of gone) { const [x, y] = play.spot(m.i); fx.ring(x, y, play.css * 0.5, play.css * 0.1, { color: '#7dffa0', width: 8 }); fx.stars(x, y, 2, { power: 0.7, size: 12, colors: ['#b8ffcb', '#fff'] }); }
      const [x, y] = play.center();
      const [word, sub] = { skip: ['No attack!', 'Your Spare Tray held it off'], now: ['Called off!', ''], next: ['Spare Tray!', 'The next attack won’t come'], rest: ['Overtime!', `No attacks for ${e.trays} trays`] }[e.why];
      fx.boom(x, y, word, { sub, color: '#2fc94d', lite: '#b8ff9a', size: Math.min(46, innerWidth / 8.4), life: 1.2 });
      sound.level(1);
      buzz.go(14);
    });
  },
};

// ================================================================ Bandit's reels

const SYMBOL = {
  rocks: (g, s) => g.drawImage(square({ c: -1, k: 'stone', s: 'lead' }, s), -s / 2, -s / 2, s, s),
  gum: (g, s) => g.drawImage(gumArt('gum', s), -s * 0.6, -s * 0.56, s * 1.2, s * 1.2),
  chips: (g, s) => { const a = markArt('chip', false, s); g.save(); g.beginPath(); g.arc(0, 0, s * 0.37, 0, TAU); g.clip(); g.drawImage(a, -a.width / 2, -a.height / 2); g.restore(); },
  spin: (g, s) => { for (const [wide, color] of [[0.26, INK], [0.14, '#a34ffc']]) { g.strokeStyle = color; g.lineWidth = s * wide; g.lineCap = 'round'; g.beginPath(); g.arc(0, 0, s * 0.3, -0.6, 4); g.stroke(); g.beginPath(); g.moveTo(s * 0.08, -s * 0.34); g.lineTo(s * 0.27, -s * 0.16); g.lineTo(s * 0.4, -s * 0.38); g.stroke(); } },
  theft: (g, s) => { g.drawImage(square({ c: 3 }, s), -s * 0.62, -s * 0.4, s * 0.7, s * 0.7); g.drawImage(square({ c: -1, k: 'stone' }, s), -s * 0.08, -s * 0.24, s * 0.7, s * 0.7); },
  foot: (g, s) => paintProp(g, 'boots', 0, 0, s * 1.05),
  push: (g, s) => paintProp(g, 'car', 0, 0, s * 0.72, 0.55, 0.5),
  confetti: (g, s) => { [[-0.3, -0.24, 0], [0.24, -0.3, 1], [0, 0.06, 2], [-0.3, 0.32, 3], [0.32, 0.26, 4]].forEach(([x, y, c]) => g.drawImage(square({ c }, s), (x - 0.18) * s, (y - 0.18) * s, s * 0.36, s * 0.36)); },
};
/** His reels go round over the board, and stop one after another on what comes next. */
export function spinReels(play, ids) {
  const [FIRST, MORE, SHOW] = [620, 330, 480];
  const total = FIRST + (ids.length - 1) * MORE + SHOW;
  play.step(total, (fast) => {
    if (fast) return;
    const { fx } = play;
    const [cx, cy] = play.center();
    const s = Math.min(play.css * 2.7, innerWidth * 0.33);
    const all = Object.keys(SYMBOL);
    const strips = ids.map((id) => [...G.shuffled({ rng: Math.floor(Math.random() * 1e9) }, all.filter((x) => x !== id)).slice(0, 5), id]);
    play.fly({
      life: total / 1000, front: true,
      draw(g, t) {
        const ms = t * 1000;
        const pop = spring(clamp(ms / 260, 0, 1)) * (1 - clamp((ms - total + 160) / 160, 0, 1) ** 2);
        g.translate(cx, cy); g.scale(pop, pop);
        ids.forEach((id, n) => {
          const stop = FIRST + n * MORE;
          const x = (n - (ids.length - 1) / 2) * s * 1.12;
          const p = clamp(ms / stop, 0, 1);
          const far = 5 * (1 + n) * out(p);
          g.save();
          g.translate(x, ms > stop ? -Math.sin(clamp((ms - stop) / 220, 0, 1) * Math.PI) * s * 0.06 : 0);
          g.fillStyle = INK; g.beginPath(); g.roundRect(-s * 0.4, -s * 0.44, s * 0.8, s * 0.88, s * 0.12); g.fill();
          g.save();
          g.beginPath(); g.roundRect(-s * 0.35, -s * 0.39, s * 0.7, s * 0.78, s * 0.08); g.clip();
          g.fillStyle = '#fffdf4'; g.fillRect(-s, -s, s * 2, s * 2);
          // The strip ends on its last picture, however many times it goes round.
          const at = 5 * (1 + n) - far;
          for (let k = Math.floor(at) - 1; k <= at + 1.5; k++) {
            const sym = strips[n][(((5 - k) % 6) + 6) % 6];
            g.save(); g.translate(0, (at - k) * s * 0.74); SYMBOL[sym](g, s * 0.5); g.restore();
          }
          g.restore();
          if (!paintProp(g, 'reel', 0, 0, s * 1.06)) { g.strokeStyle = '#ffc41c'; g.lineWidth = s * 0.08; g.beginPath(); g.roundRect(-s * 0.4, -s * 0.44, s * 0.8, s * 0.88, s * 0.12); g.stroke(); }
          if (ms > stop) {
            const { name } = G.REELS.find((r) => r.id === id);
            g.font = `${s * 0.25}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
            g.strokeStyle = INK; g.lineWidth = s * 0.09; g.strokeText(name, 0, s * 0.66); g.fillStyle = '#ffe14a'; g.fillText(name, 0, s * 0.66);
          }
          g.restore();
        });
      },
    });
    sound.reel(12 + ids.length * 5);
    ids.forEach((id, n) => play.later(FIRST + n * MORE, () => { sound.ding(); sound.knock(); buzz.go(16); fx.stars(cx + (n - (ids.length - 1) / 2) * s * 1.12, cy, 8, { power: 1.2, size: 16, five: true, colors: ['#ffe14a', '#fff'] }); }));
    arena.cue('champSpin', { tricks: ids });
  });
}
