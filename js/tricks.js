// How an attack arrives: a boss brings it himself, each his own way, and on a level it falls out of the sky. And what the
// tricks do that move the whole board, walk over it, or take a block of the tray.
//
// A show for marks is planned first and played later: `show(play, list)` returns how long it takes, and what to do when
// it starts. Whatever is on its way, `arrive` puts it on the screen's board at the end, also when the show is skipped.
import * as G from './rules.js';
import * as arena from './arena.js';
import { FONT, INK, paintOf, paintProp, picture, prop, square } from './art.js';
import * as D from './demo.js';
import { calm, clamp, out, rnd, spring, tempo } from './fx.js';
import { artOf, drawGuard, drawKing, gumArt, pusher, teeth } from './marks.js';
import { SHAPES } from './shapes.js';
import { buzz, sound } from './sound.js';
import { bump, fmt, middle, move, plural } from './ui.js';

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
    else if (m.d) v.board[m.i] = { c: -1, k: 'guard', d: m.d };
    else if (m.c != null) v.board[m.i] = { c: m.c };
    else if (m.way !== 'drip') v.board[m.i] = play.stoneAt(m);
  }
  play.paintLine();
  if (fast) return;
  const [x, y] = play.spot(m.i);
  if (m.open) {
    if (m.d) {
      play.start('drop', `m${m.i}`, 320);
      fx.stars(x, y + css * 0.45, 3, { power: 0.7, size: 12, colors: ['#eef1f8', '#c9d0e0', '#fff'], spread: css * 0.3 });
      if (!m.quiet) { sound.stomp(); play.punch(3); buzz.go([14, 20, 14]); }
      return;
    }
    if (m.way === 'gum') {
      play.start('jelly', m.i, 520);
      fx.stars(x, y, 4, { power: 0.8, size: 12, colors: play.gum === 'kiss' ? ['#ff8fb8', '#fff'] : ['#ffa3dc', '#fff'], spread: css * 0.3 });
      sound.splat(); buzz.go(12);
      return;
    }
    if (m.way === 'grab') {
      play.start('jelly', m.i, 460);
      fx.orb(x, y, ...play.faceSpot(), { color: paintOf(was?.c).lite, size: 22, life: 0.42 });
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
  if (m.way === 'nap') return;
  const side = x < innerWidth / 2 ? -1 : 1;
  const [vx, vy, spin] = [rnd(90, 210) * side, rnd(-430, -340), rnd(7, 11) * side];
  const art = m.d ? null : artOf(play, m, s * play.fx.dpr);
  play.fx.add({
    life: 0.85,
    draw(g, t, p) {
      g.globalAlpha = p > 0.75 ? (1 - p) * 4 : 1;
      g.translate(x + vx * t, y + vy * t + 900 * t * t);
      g.rotate(spin * t);
      if (m.d) drawGuard(g, 0, s * 0.62, s, m.d, { air: true }); else g.drawImage(art, -s * 0.42, -s * 0.42, s * 0.84, s * 0.84);
    },
  }, true);
}

// ================================================================ how things arrive

/** Out of the sky, one after another. What belongs together comes down together. */
export function fall(play, all) {
  const T = 400;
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
        const art = artOf(play, m, s * play.fx.dpr);
        const turn = rnd(1.4, 2.6) * (m.k % 2 ? 1 : -1);
        play.fly({
          wait: at + m.k * GAP, life: T / 1000, front: true,
          draw(g, t, p) {
            const q = p * p;
            shade(g, x, y, s, q);
            const [cy, k] = [-s + (y + s) * q, 1.7 - 0.7 * q];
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
      const { fx } = play;
      const [x0, y0] = play.faceSpot();
      groups.forEach((list, n) => {
        const at = start + n * GAP;
        const spots = list.map((m) => play.spot(m.i));
        const arts = list.map((m) => artOf(play, m, s * fx.dpr));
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
        if (list.some((m) => m.open)) play.later(at + WIND + T, () => { const big = Math.min(1, list.length / 4); sound.thud(); sound.stone(1); fx.ring(cx, cy, s * 0.6, s * (1.3 + big), { color: '#dfe5f2', width: 11 }); play.punch(6 * big); buzz.go([20, 14, 30]); });
      });
    },
  };
}

/** Thrown one after another from his hands, in a high arc. Paper flutters down like leaves. Who has two heads throws with both at once. */
function lob(play, all) {
  const leaf = (m) => m.way === 'dust' || !!m.bill;
  const quick = play.actor.id === 'speedy';
  const [WIND, T] = [quick ? 90 : 150, quick ? 290 : all.some(leaf) ? 680 : 430];
  const groups = groupsOf(all);
  const GAP = groups.length > 6 ? 60 : 85;
  groups.forEach((list, k) => { for (const m of list) m.k = k; });
  return {
    ms: WIND + T + (groups.length - 1) * GAP,
    go(at) {
      const s = play.css;
      const [fx0, y0] = play.faceSpot();
      const [mx] = play.center();
      throws(play, Math.max(420, WIND + groups.length * GAP + 160));
      if (play.gum === 'kiss' && all[0].way === 'gum') play.later(at, () => sound.pick());
      groups.forEach((list, n) => {
        const start = at + WIND + n * GAP;
        play.later(start, () => sound.throw());
        for (const m of list) {
          const [x, y] = play.spot(m.i);
          const x0 = m.way === 'mirror' ? fx0 + play.node.face.offsetWidth * (x < mx ? -0.24 : 0.24) : fx0;
          const art = artOf(play, m, s * play.fx.dpr);
          const high = 40 + s + Math.abs(x - x0) * 0.12;
          const turn = m.way === 'gum' ? 0.4 : m.way === 'drip' && play.actor.id !== 'bandit' ? 0 : TAU * (x > x0 ? 1 : -1);
          const phase = rnd(0, TAU);
          const flat = leaf(m);
          play.fly({
            wait: start, life: T / 1000, front: true,
            draw(g, t, p) {
              shade(g, x, y, s, p * p);
              const wob = m.way === 'gum' ? 0.16 * Math.sin(t * 40) : 0;
              const k = 0.4 + 0.6 * out(clamp(p * 2, 0, 1)) + (flat ? 0.2 : 0.45) * Math.sin(Math.PI * p);
              if (flat) {
                const swing = 1 - p;
                g.translate(x0 + (x - x0) * out(clamp(p * 1.5, 0, 1)) + Math.sin(t * 9 + phase) * s * 0.6 * swing, y0 + (y - y0) * p * p - Math.sin(Math.PI * p ** 0.6) * high);
                g.rotate(Math.cos(t * 9 + phase) * 0.6 * swing); g.scale(k * (0.5 + 0.5 * Math.abs(Math.cos(t * 7 * swing))), k);
              } else {
                g.translate(x0 + (x - x0) * p, y0 + (y - y0) * (0.4 * p + 0.6 * p * p) - Math.sin(Math.PI * p) * high);
                g.rotate(turn * (1 - p)); g.scale(k * (1 + wob), k * (1 - wob));
              }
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
        const arts = list.map((m) => artOf(play, m, s * play.fx.dpr));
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
        const art = artOf(play, m, s * play.fx.dpr);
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

/** His guards hop in over the edge of the board, all of them in step. Whoever finds a block in his way flies off again. */
function parade(play, all) {
  const T = 660;
  const list = [...all].sort((a, b) => a.i - b.i);
  list.forEach((m, k) => { m.k = k % 5; m.quiet = k > 0; });
  return {
    ms: T,
    go(at) {
      const s = play.css;
      play.later(at, () => sound.fanfare());
      swing(play.node.face, [{ transform: 'none' }, { transform: 'translate(-4px, -9px) rotate(-14deg) scale(1.14)', offset: 0.3 }, { transform: 'translate(12px, 8px) rotate(13deg) scale(1.16)', offset: 0.55 }, { transform: 'none' }], { duration: 600, easing: 'ease-in-out' });
      for (const m of list) {
        const [dr, dc] = G.STEP[m.d];
        const [x, y] = play.spot(m.i);
        play.fly({
          wait: at, life: T / 1000, front: true,
          draw(g, t, p) {
            const far = 1.7 * (1 - p) * s;
            const step = p * 3 * Math.PI;
            g.globalAlpha = Math.min(1, p * 5);
            drawGuard(g, x - dc * far, y + s * 0.43 - dr * far, s, m.d, { up: 0.3 * Math.abs(Math.sin(step)), turn: 0.09 * Math.sin(step) });
          },
        });
        play.must(at + T, () => arrive(play, m, false));
      }
      for (const k of [1, 2]) play.later(at + (T * k) / 3, () => sound.stomp());
    },
  };
}

/** Where the King's feet are when `i` is the top left one of his four squares. */
const feet = (play, i) => { const [x, y] = play.spot(i); return [x + play.css / 2, y + play.css * 1.43]; };
/**
 * He leaves the board and goes back into his picture, after `wait` ms: with a jump, or head over heels if he was `struck`.
 * It gives the time this takes.
 */
export function goHome(play, i, struck, wait = 0) {
  const { face } = play.node;
  const [x, y] = feet(play, i);
  const s = play.css;
  const T = struck ? 760 : 520;
  const [x1, y1] = middle(face);
  const small = face.offsetHeight;
  play.fly({
    life: (wait + T) / 1000, front: true,
    draw(g, t) {
      const p = clamp((t * 1000 - wait) / T, 0, 1);
      if (!p) { drawKing(g, x, y, s); return; }
      const img = (struck && picture('bosses/kingdazed')) || picture('bosses/king');
      const h = s * 2.42 + (small - s * 2.42) * p;
      const w = img ? (h * img.naturalWidth) / img.naturalHeight : h;
      g.translate(x + (x1 - x) * p, y - s * 1.2 + (y1 - y + s * 1.2) * p - Math.sin(Math.PI * p) * (struck ? 110 : 60));
      g.rotate(struck ? -TAU * out(p) : -0.25 * Math.sin(Math.PI * p));
      if (img) g.drawImage(img, -w / 2, -h / 2, w, h);
    },
  });
  if (struck) play.later(wait, () => { sound.clang(); play.fx.stars(x, y - s, 12, { power: 1.4, size: 18, five: true, colors: ['#ffe14a', '#fff'], spread: s }); });
  play.must(wait + T, () => { play.out = play.leaving = false; face.style.opacity = ''; bump(face, 1.3, 280); });
  return wait + T;
}

// ---- which one it is

/** Which show brings these marks: by what they are, and whose. `list`: those that belong together. */
function showOf(play, list) {
  const [{ way, d }] = list;
  const { id, boss } = play.actor;
  if (d) return parade;
  switch (way) {
    case 'foot': return foot;
    case 'grab': return grab;
    case 'bite': return bite;
    case 'ooze': return ooze;
    case 'nap': return nap;
    case 'stretch': return stretch;
    default:
  }
  if (id === 'rivet' && way === 'row') return crane;
  if (id === 'stoplight' && way === 'row') return slideIn;
  if (!boss || D.isHim(play)) return fall; // nobody has seen him throw anything
  return list.length > 1 && way !== 'mirror' ? toss : lob;
}
/** What the arena behind the game does about it. */
const CUES = { foot: 'champSay', row: 'champHook', bite: 'champEat', gum: 'champLove', drip: 'champLove', splat: 'champPaint', nap: 'champNap', stretch: 'champStretch' };

/** Brings what was marked to the board, each boss his own way. */
export function land(play, e) {
  let all = [...e.came.map((m) => ({ ...m, open: true })), ...e.met.filter((m) => !m.off).map((m) => ({ ...m, open: false }))].sort((a, b) => a.g - b.g);
  if (D.isHim(play)) { all = D.land(play, all); if (!all.length) { play.step(60, () => { play.view.marks = null; }); return; } } // what he does by hand
  const shows = new Map();
  for (const list of groupsOf(all)) { const show = showOf(play, list); shows.set(show, [...(shows.get(show) || []), ...list]); }
  const plans = [...shows].map(([show, list], n) => ({ at: n * 180, cue: CUES[list[0].way], ...show(play, list, e) }));
  const total = Math.max(0, ...plans.map((p) => p.at + p.ms));
  play.step(total + 130, (fast) => {
    if (fast) { for (const m of all) arrive(play, m, true); return; }
    for (const p of plans) { p.go(p.at); if (p.cue) play.later(p.at, () => arena.cue(p.cue, { move: 'wreck' })); }
  });
  play.step(0, () => { play.view.marks = null; });
}

// ================================================================ the tricks that move everything

/** A square that goes over the edge, turning. `a`: which way it was pushed. */
function topple(play, i, cell, a, wait = 0) {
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

const GOLDEN = { color: '#ffb31a', lite: '#fff6a8' };
/** What it is called when guards, or the King, are in a line that pops: the word, and what happened. For play.js as well. */
export const strikeWords = (guards, king) => [king ? 'King down!' : 'Strike!', king ? 'Right off his feet' : `${plural(guards, 'guard')} bowled over`];

/** What the screen shows for each of these events. play.js looks here for everything it has no show of its own for. */
export const ON = {
  spin(play, e) { whirl(play, 'spin', e.way); },
  flip(play, e) { whirl(play, 'flip', e.way); },

  /**
   * Dizzy jumps, and swings the whole board round with him: what was its side is down now, and everything on it falls
   * there. A board that can't be turned gets tipped over to that side, and back.
   */
  tumble(play, { side, way, falls, stones }) {
    const turn = side === 'right' ? 1 : -1;
    const far = ([i, to]) => Math.abs(G.colOf(i) - G.colOf(to)) + Math.abs(G.rowOf(i) - G.rowOf(to));
    const time = (n) => 250 + 78 * n; // of a fall, with its landing
    const long = falls.length ? time(Math.max(...falls.map(far))) : 0;
    const still = calm();
    const [WIND, SWING] = still ? [0, 0] : [300, way ? 540 : 340];
    const [at, back] = [WIND + SWING, way || still ? 0 : 420];
    const land = () => {
      const { view: v, map } = play;
      const was = v.board;
      const board = way ? was.map(() => null) : was.slice();
      if (way) for (const i of map.cells) board[map.ways[way][i]] = was[i];
      const cells = falls.map(([i]) => board[i]);
      for (const [i] of falls) board[i] = null;
      falls.forEach(([, to], k) => { board[to] = cells[k]; });
      const before = stones.map((i) => board[i]);
      for (const i of stones) board[i] = play.stoneAt({});
      v.board = board;
      done(play, 'tumble');
      return before;
    };
    play.step(at + long + back + 90, (fast) => {
      const { fx, css: s, node, map } = play;
      if (fast) { land(); play.unswing(); return; }
      const { offsetWidth: w, offsetHeight: h } = node.board;
      const [from] = play.lean;
      const to = turn * (way ? Math.PI / 2 : 0.4);
      // However it is turned, its corners stay on the screen.
      const fit = (a) => { const [c, q] = [Math.abs(Math.cos(a)), Math.abs(Math.sin(a))]; return Math.min(1, (innerWidth - 8) / (w * c + h * q), (node.wrap.clientHeight + 110) / (w * q + h * c)); };
      const soft = (p) => p * p * (3 - 2 * p);
      const kick = (p) => { const q = 1 - p; return 1 - q * q * (2.1 * q - 1.1); }; // a bit too far, and back
      if (!still) {
        play.swingBy(at + (way ? 0 : long + back), (ms) => {
          let a = to;
          if (ms < WIND) a = from + (-0.17 * turn - from) * soft(ms / WIND);
          else if (ms < at) a = -0.17 * turn + (to + 0.17 * turn) * kick((ms - WIND) / SWING);
          else if (!way) a = to * (1 - kick(clamp((ms - at - long) / back, 0, 1)));
          const k = fit(a);
          return [a, k, k];
        });
        if (way) play.swing.turn = turn;
        const high = node.face.offsetHeight * 0.5;
        swing(node.face, [
          { transform: 'none' }, { transform: 'translateY(4px) scale(1.14, .82)', offset: 0.16 },
          { transform: `translateY(${-high}px) rotate(${turn * 170}deg) scale(.96, 1.08)`, offset: 0.52 },
          { transform: `translateY(0) rotate(${turn * 360}deg)`, offset: 0.84 }, { transform: `translateY(4px) rotate(${turn * 360}deg) scale(1.16, .82)`, offset: 0.91 }, { transform: `rotate(${turn * 360}deg)` },
        ], { duration: at + 60, easing: 'linear' });
        sound.creak();
        play.later(WIND, () => { sound.fly(); sound.swat(); });
      }
      play.must(at, () => {
        const before = land();
        if (way) play.unswing();
        const times = new Set();
        for (const [i, k] of falls) {
          const n = far([i, k]);
          const stone = stones.indexOf(k);
          play.start('tumble', k, time(n), { dx: G.colOf(i) - G.colOf(k), dy: G.rowOf(i) - G.rowOf(k), ...(stone < 0 ? {} : { was: before[stone] }) });
          const hit = time(n) * 0.72;
          const [x, y] = way ? play.spot(k) : [0, 0];
          if (way && (G.rowOf(k) === map.h - 1 || !map.on[G.at(G.rowOf(k) + 1, G.colOf(k))])) fx.stars(x, y + s * 0.42, 2, { power: 0.8, size: 13, colors: ['#fff', '#cfe6ff'], spread: s * 0.4, wait: hit });
          if (stone >= 0 && way) fx.cubes(x, y, s * 0.6, -1, 2, 0.7, hit);
          times.add(n);
        }
        for (const n of times) play.later(time(n) * 0.72, () => { sound.land(); play.punch(1.5 + n * 0.7); buzz.go(12); });
        if (stones.length) play.later(long * 0.72, () => { sound.stone(1); sound.stone(2); });
      });
      if (!way && !still) play.must(at + long + back, () => play.unswing());
      arena.cue('champPaint');
    });
  },

  // ---- who walks on it

  /** Everybody takes a step: who has room goes on, and the others run against whatever is in their way. */
  march(play, { steps, stays, king }) {
    play.step(king ? 440 : steps.length ? 330 : 250, (fast) => {
      const { view: v, fx, css: s } = play;
      const men = steps.map(([from]) => v.board[from]);
      for (const [from] of steps) v.board[from] = null;
      steps.forEach(([, to], k) => { v.board[to] = men[k]; });
      const under = king ? king.crushed.map((i) => v.board[i]) : [];
      if (king) {
        const cell = { c: -1, k: 'king', d: king.d };
        for (const i of king.from) v.board[i] = null;
        for (const i of king.to) v.board[i] = cell;
        [play.kingAt] = king.to;
      }
      play.paintLine();
      if (fast) return;
      const step = (a, b, more) => play.start('step', `m${b}`, king ? 420 : 320, { dx: G.colOf(a) - G.colOf(b), dy: G.rowOf(a) - G.rowOf(b), ...more });
      for (const [a, b] of steps) step(a, b);
      for (const i of stays) { const [dy, dx] = G.STEP[v.board[i]?.d] || [0, 0]; play.start('bump', `m${i}`, 320, { dx, dy }); }
      if (steps.length || king) play.later(king ? 350 : 260, () => { sound.stomp(); play.punch(king ? 6 : 1.4); buzz.go(king ? 24 : 6); });
      if (!king) return;
      step(king.from[0], king.to[0], { high: G.rowOf(Math.min(king.from[0], king.to[0])) ? 0.7 : 0.25 }); // his crown needs the room
      king.crushed.forEach((i, k) => {
        play.start('lie', i, 350 / 0.72, { was: under[k] }); // until his feet are on it
        fx.cubes(...play.spot(i), s * 0.9, under[k] ? under[k].s || under[k].c : -1, 6, 1.1, 350);
      });
      if (king.crushed.length) play.later(350, () => sound.smash());
    });
  },
  /** They were in a line that popped, and flew off with it (play.js). Now the points for that. */
  strike(play, e) {
    const shown = play.wordy; // the pop had the word for it already
    play.step(shown ? 240 : 560, (fast) => {
      if (fast) return;
      const { fx, css: s } = play;
      const [x, y] = play.center();
      const [word, sub] = strikeWords(e.guards, e.king);
      if (!shown) fx.boom(x, y - s * 0.6, word, { ...GOLDEN, sub, size: Math.min(48, innerWidth / 8.2), life: 1 });
      play.throwNumber(e.gain, x, y + s * 1.2, shown ? 0 : 90);
      if (play.actor.id === 'king') play.talk(e.king ? 'Ow! My crown!' : 'My guards!', 1300);
      sound.level(2);
    });
  },
  /** Guards who are still there when the next ones come turn to stone. And where the King stood there is a statue of him. */
  dig(play, { cells }) {
    play.step(play.out ? 540 : 340, (fast) => {
      const { view: v, fx, css: s } = play;
      const king = cells.some((i) => v.board[i]?.k === 'king');
      if (king && !fast) goHome(play, play.kingAt, false);
      for (const i of cells) v.board[i] = play.stoneAt({});
      play.paintLine();
      if (fast) return;
      cells.forEach((i, k) => {
        const [x, y] = play.spot(i);
        play.start('drop', i, 380, { wait: k * 30 });
        fx.stars(x, y, 4, { power: 0.8, size: 14, colors: ['#eef1f8', '#c9d0e0', '#fff'], spread: s * 0.3, wait: k * 30 });
        if (k < 3) play.later(k * 60, () => sound.stone(k));
      });
      buzz.go([16, 20, 16]);
    });
  },
  /** The King has had enough: he leaves his picture, jumps out of sight and comes down on the board himself. There he stays. */
  king(play, { cells, d, crushed }) {
    const [UP, HANG, DOWN] = [330, 380, 150];
    const hit = UP + HANG + DOWN;
    play.step(hit + 420, (fast) => {
      const { view: v, fx, node: { face }, css: s } = play;
      const stand = () => {
        const cell = { c: -1, k: 'king', d };
        for (const i of cells) v.board[i] = cell;
        done(play, 'king');
        play.kingAt = Math.min(...cells);
        play.paintLine();
      };
      play.out = true;
      face.style.opacity = 0;
      if (fast) { stand(); return; }
      const at = Math.min(...cells);
      const [cx, cy] = feet(play, at);
      const [x0, y0] = middle(face);
      const small = face.offsetHeight;
      const king = picture('bosses/king');
      play.fly({
        life: hit / 1000, front: true,
        draw(g, t) {
          const ms = t * 1000;
          const pic = (x, y, h, sx = 1, sy = 1) => {
            if (!king) return;
            const w = (h * king.naturalWidth) / king.naturalHeight;
            g.translate(x, y); g.scale(sx, sy); g.drawImage(king, -w / 2, -h, w, h);
          };
          if (ms < UP) {
            // Down in the knees, then up and away
            const p = ms / UP;
            const q = clamp((p - 0.35) / 0.65, 0, 1);
            const low = p < 0.35 ? Math.sin((Math.PI * p) / 0.7) : 1 - q;
            pic(x0 + 14 * q, y0 + small / 2 - q * q * (y0 + small * 2), small * (1 + q * 0.6), 1 + 0.2 * low, 1 - 0.26 * low);
            return;
          }
          // Only his shadow, bigger and bigger, and then all of him
          const p = (ms - UP) / (HANG + DOWN);
          const q = clamp((ms - UP - HANG) / DOWN, 0, 1);
          g.globalAlpha = 0.18 + 0.4 * p; g.fillStyle = INK;
          g.beginPath(); g.ellipse(cx, cy - s * 0.2, s * (0.4 + 1 * p), s * (0.2 + 0.6 * p), 0, 0, 7); g.fill();
          g.globalAlpha = 1;
          if (q > 0) pic(cx, (cy + 20) * q - 20, s * 2.42, 0.86, 1.2);
        },
      });
      sound.throw();
      play.later(UP * 0.35, () => sound.grow());
      play.later(UP + 60, () => sound.fly());
      play.must(hit, () => {
        const under = crushed.map((i) => v.board[i]);
        stand();
        play.start('drop', `m${at}`, 460);
        fx.ring(cx, cy - s * 0.4, s * 0.8, s * 4.6, { width: 18, life: 0.55 });
        fx.ring(cx, cy - s * 0.4, s * 0.8, s * 3.2, { width: 9, color: '#ffe14a', life: 0.45, wait: 60 });
        crushed.forEach((i, k) => fx.cubes(...play.spot(i), s * 0.9, under[k] ? under[k].s || under[k].c : -1, 6, 1.25));
        fx.stars(cx, cy, 16, { power: 1.6, size: 18, colors: ['#eef1f8', '#c9d0e0', '#fff'], spread: s, fall: 60 });
        fx.flash(0.3);
        play.waves.push({ x: G.colOf(at) + 1, y: G.rowOf(at) + 1, t0: performance.now(), power: 0.62 });
        play.punch(12);
        sound.smash();
        buzz.go([60, 30, 60]);
      });
      arena.cue('champHail');
    });
  },

  // ---- beaten at his own trick

  /** He is out for a tray, and everything that pops counts double. */
  knock(play) {
    play.step(1150, (fast) => {
      const { view: v, fx, css: s, node } = play;
      v.marks = v.moves = null;
      v.knock = Math.max(1, play.fight.knock);
      play.hush(); // that leaves him speechless
      play.daze();
      if (fast) return;
      const [x, y] = play.center();
      const [px, py] = play.faceSpot();
      fx.boom(x, y - s * 0.6, 'Knocked out!', { ...GOLDEN, sub: 'Pops count double!', size: Math.min(50, innerWidth / 8.4), life: 1.6 });
      fx.ring(px, py, 14, 120, { width: 15, color: '#fff' });
      fx.ring(px, py, 10, 84, { width: 9, color: '#ffe14a', wait: 70 });
      fx.stars(px, py, 14, { power: 1.4, size: 19, five: true, colors: ['#ffe14a', '#fff6b0', '#fff'] });
      swing(node.face, [
        { transform: 'none' }, { transform: 'translate(-10px, -16px) rotate(-24deg) scale(1.16)', offset: 0.16 }, { transform: 'translate(6px, 8px) rotate(20deg) scale(1.1, .82)', offset: 0.38 },
        { transform: 'translate(-3px, 2px) rotate(-12deg) scale(1.03)', offset: 0.6 }, { transform: 'rotate(7deg)', offset: 0.8 }, { transform: 'none' },
      ], { duration: 900, easing: 'ease-in-out' });
      fx.flash(0.3);
      play.punch(9);
      sound.bossPop();
      play.later(200, () => sound.level(3));
      buzz.go([40, 30, 40, 30, 70]);
      arena.cue('champBan');
    });
  },
  /** And up again. */
  wake(play) {
    play.step(300, (fast) => {
      play.view.knock = 0;
      play.daze();
      if (fast) return;
      swing(play.node.face, Array.from({ length: 8 }, (_, k) => ({ transform: k === 0 || k === 7 ? 'none' : `translateX(${k % 2 ? 6 : -6}px) rotate(${k % 2 ? 9 : -9}deg) scale(1.06)` })), { duration: 420, easing: 'linear' });
      sound.rattle();
    });
  },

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
        topple(play, lane[end], was[end], a);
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
        topple(play, line[0], was[line[0]], -Math.PI / 2, 60);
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
      play.paintLine();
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
      play.paintLine();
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
      play.must(ms, () => { put(false); play.punch(5); play.paintLine(); buzz.go([20, 20, 30]); });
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
      play.paintLine();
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
      play.paintLine();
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
  chips: (g, s) => g.drawImage(artOf({ actor: { id: 'bandit' } }, { way: 'drip' }, s), -s / 2, -s / 2),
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
