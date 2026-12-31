// Boosters in a fight: what one does, pointing at the spot where it goes, and the show each of them puts on.
import * as G from './rules.js';
import { heartHome } from './foes.js';
import { INK, paintOf, picture, prop, square } from './art.js';
import { calm, clamp, coinArt, rnd, spring } from './fx.js';
import { sink } from './ground.js';
import { boosterTag, words } from './look.js';
import { SHAPES } from './shapes.js';
import { buzz, sound } from './sound.js';
import { arrive, fall } from './tricks.js';
import { $, bump, middle, move, one, plural, toast } from './ui.js';

const isStone = (cell) => cell?.k === 'stone';
/** The Eraser's rubber by itself, without the block it rubs out in its painting. */
let rubber = null;
function rubberArt() {
  if (rubber) return rubber.complete && rubber.naturalWidth ? rubber : null;
  const shine = (d) => `<path d="${d}" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" opacity=".8"/>`;
  const part = (x, y, w, h, r, color) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${color}"/>`;
  const art = `<g transform="translate(-2 3)"><g transform="rotate(-32 34 28)">${part(9, 19, 48, 25, 7.5, '#d63a87')}${part(9, 16, 48, 24, 7.5, '#ff6fb5')}${part(26, 14, 19, 30, 4, '#0a78dc')}${part(26, 14, 19, 26, 4, '#1eb2ff')}${shine('M14 21h7')}${shine('M29.5 19.5h11')}${shine('M48.5 21h4.5')}</g></g>`;
  rubber = new Image();
  rubber.src = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="192" height="192"><g fill="#14184a" stroke="#14184a" stroke-width="5" stroke-linejoin="round">${art.replace(/ fill="[^"]+"/g, '').replace(/<path[^>]*>/g, '')}</g>${art}</svg>`)}`;
  return null;
}

// ================================================================ what one does

/** Why a booster can't be used right now. */
const NOT_NOW = {
  hammer: 'There is nothing to smash.', gravity: 'The board is empty.', blackhole: 'The board is empty.', paint: 'There is nothing to paint.', eraser: 'There is nothing to rub out.',
  filler: 'There is no empty spot.', wand: 'There is no line it can pop.', doubleup: 'Your next pop pays double already.', midas: 'Your next pop has it already.', spare: 'The next attack is called off already.',
  patch: 'You have all your hearts.', devil: 'You need more than one heart for this.', sacrifice: 'You have no crown to give.', shrink: 'Your blocks are that small already.', copycat: 'There is no other block left.', monster: 'There is nothing for it to eat.',
};
/** The panel of a booster on the shelf, with a button to use it. */
export function boosterPanel(play, k) {
  const id = play.run.boosters[k];
  const def = G.BOOSTER[id];
  const can = G.canUse(play.run, id);
  picture(`boosters/${id}`); // ready to fly by the time it is used
  if (id === 'eraser') rubberArt();
  if (id === 'monster') for (const p of ['monstercan', 'monsterfront', 'monsterlid']) prop(p);
  return `<h3 class="fat">${def.name}</h3><span class="builds">${boosterTag(id)}</span><p>${words(def.text)}</p>${can ? '' : `<small>${id === 'sacrifice' && play.run.crowns.length ? 'You have every Tower that is open so far.' : NOT_NOW[id] || 'Not right now.'}</small>`}<button class="candy ${can ? 'go' : 'off'} small use" data-use="${k}"><span>Use it</span></button>`;
}

/** Uses it right away, or asks first where it should go. */
export function useBooster(play, k) {
  const { run } = play;
  const id = run.boosters[k];
  if (!id || !G.canUse(run, id)) { sound.deny(); return; }
  const { aim, name, ask } = G.BOOSTER[id];
  if (aim === 'none') { play.act(() => G.use(run, k)); return; }
  buzz.go(8);
  play.setAim({ name, ask, id, tray: aim === 'block', at: -1, can: (spot) => G.canUse(run, id, spot), go: (spot) => play.act(() => G.use(run, k, spot)) });
}

// ================================================================ pointing at the board

/** The squares a booster would reach from here. */
function reach(play, id, i) {
  const { map: { cells }, fight: { board } } = play;
  const near = (far) => cells.filter((j) => Math.abs(G.rowOf(i) - G.rowOf(j)) <= far && Math.abs(G.colOf(i) - G.colOf(j)) <= far);
  switch (id) {
    case 'hammer': return near(1);
    case 'blackhole': return near(2);
    case 'dynamite': return cells.filter((j) => G.rowOf(j) === G.rowOf(i) || G.colOf(j) === G.colOf(i));
    case 'paint': return board.flatMap((cell, j) => (cell ? [j] : []));
    case 'eraser': return board.flatMap((cell, j) => (cell && !isStone(cell) && cell.c === board[i]?.c ? [j] : []));
    default: return [i];
  }
}
/** Where the booster in hand can go. Under a finger: everything it would reach from there. */
export function drawAim(play, g, now) {
  const { aim, cell: s, pad, map } = play;
  if (!aim?.id || aim.tray) return;
  const beat = 0.5 + 0.5 * Math.sin(now / 200);
  const ring = (i, color, alpha, wide) => { g.globalAlpha = alpha; g.strokeStyle = color; g.lineWidth = s * wide; g.beginPath(); g.roundRect(pad + G.colOf(i) * s + s * 0.07, pad + G.rowOf(i) * s + s * 0.07, s * 0.86, s * 0.86, s * 0.17); g.stroke(); };
  if (aim.at < 0) {
    const any = G.BOOSTER[aim.id].aim === 'cell';
    // Any spot will do: an example wanders around the middle.
    if (any) {
      const [r, c] = [(map.h - 1) / 2 + 1.6 * Math.sin(now / 900), (map.w - 1) / 2 + 2 * Math.cos(now / 1150)];
      const far = (i) => Math.hypot(G.rowOf(i) - r, G.colOf(i) - c);
      const spot = map.cells.reduce((a, b) => (far(b) < far(a) ? b : a));
      for (const j of reach(play, aim.id, spot)) ring(j, '#ffe14a', 0.3 + 0.35 * beat, 0.08);
    } else for (const i of map.cells) if (aim.can(i)) ring(i, '#fff', 0.25 + 0.5 * (0.5 + 0.5 * Math.sin(now / 200 - (G.rowOf(i) + G.colOf(i)) * 0.6)), 0.07);
    g.globalAlpha = 1;
    return;
  }
  const good = aim.can(aim.at);
  const cells = good ? reach(play, aim.id, aim.at) : [aim.at];
  for (const i of cells) {
    g.globalAlpha = 0.24 + 0.16 * beat; g.fillStyle = good ? '#ffe14a' : '#ff3b55';
    g.beginPath(); g.roundRect(pad + G.colOf(i) * s + s * 0.04, pad + G.rowOf(i) * s + s * 0.04, s * 0.92, s * 0.92, s * 0.2); g.fill();
    ring(i, INK, 0.9, 0.15); ring(i, good ? '#ffe14a' : '#ff5a6e', 1, 0.075);
  }
  // A finger hides the square it points at: a big ring around it shows which one it is.
  const [x, y] = [pad + (G.colOf(aim.at) + 0.5) * s, pad + (G.rowOf(aim.at) + 0.5) * s];
  g.globalAlpha = 1;
  for (const [wide, color] of [[0.2, INK], [0.1, '#fff']]) { g.strokeStyle = color; g.lineWidth = s * wide; g.beginPath(); g.arc(x, y, s * (0.98 + 0.05 * beat), 0, 7); g.stroke(); }
}

// ================================================================ the shows

const later = (play, list, ms, fn) => list.forEach((x, k) => play.later(ms(x, k), () => fn(x, k)));
/** The painted Trash Monster, with the middle of its mouth at (0, 0), in the pixels of its sheet: the can is 567 wide. */
function trashMonster(g, gape, slide, gaze, inside) {
  const [can, front, lid] = ['monstercan', 'monsterfront', 'monsterlid'].map(prop);
  if (can) g.drawImage(can, -288, -121, 577, 535);
  inside();
  if (front) g.drawImage(front, -288, -121, 577, 535);
  if (!lid) return;
  g.save();
  g.translate(267 + slide, 39 - gape);
  g.rotate((gape * Math.PI) / 180);
  g.scale(0.92, 0.92);
  g.drawImage(lid, -611, -308, 642, 347);
  const spot = (x, y, r, color) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
  for (const x of [-367, -211]) { spot(x + gaze[0], gaze[1] - 110, 27, '#02021f'); spot(x + gaze[0] - 12, gaze[1] - 118, 7.5, '#fff'); }
  g.restore();
}

const SMASH = {
  /** A 3×3, gone with one blow. */
  hammer(play, e) {
    play.step(470, (fast) => {
      const { view: v, fx, css } = play;
      const had = e.cells.map((i) => v.board[i]);
      const go = () => { for (const i of e.cells) v.board[i] = null; play.spare(e.cells); play.paintLine(); };
      if (fast) { go(); return; }
      const [x, y] = play.spot(e.spot);
      const img = picture('boosters/hammer');
      // It swings down once.
      if (img) play.fly({ life: 0.3, front: true, draw(g, t, p) { const q = clamp(p / 0.6, 0, 1); g.globalAlpha = p > 0.8 ? (1 - p) * 5 : 1; g.translate(x + css * 0.9, y + css * 0.5); g.rotate(0.9 - 1.5 * q * q * q); const h = css * 2.7; g.drawImage(img, -h * 0.62, -h * 0.72, h, h); } });
      play.must(170, () => {
        go();
        e.cells.forEach((i, k) => { const cell = had[k]; if (!cell) return; play.start('pop', i, 220, { cell }); if (isStone(cell)) play.rubble(i, cell); else fx.cubes(...play.spot(i), css, cell.c, 5, 1.4); });
        play.waves.push({ x: G.colOf(e.spot) + 0.5, y: G.rowOf(e.spot) + 0.5, t0: performance.now(), power: 0.5 });
        fx.boom(x, y, 'Smash!', { color: '#fb3b50', lite: '#ffb3a6', size: Math.min(44, innerWidth / 8), life: 0.85 });
        fx.ring(x, y, css, css * 3.4, { width: 18 });
        play.punch(9);
        sound.slam(0.9); sound.splat();
        buzz.go([30, 20, 50]);
      });
    });
  },
  /** Everything in a 5×5 is pulled into the middle. A stone is what is left of it. */
  blackhole(play, e) {
    play.step(700, (fast) => {
      const { view: v, fx, css } = play;
      const had = e.cells.map((i) => v.board[i]);
      for (const i of e.cells) v.board[i] = null;
      play.spare(e.cells);
      const last = () => { v.board[e.spot] = play.stoneAt({}); play.paintLine(); };
      if (fast) { last(); return; }
      const [x, y] = play.spot(e.spot);
      e.cells.forEach((i, k) => {
        const cell = had[k];
        if (!cell) return;
        play.start('suck', i, 380, { cell, dx: G.colOf(e.spot) - G.colOf(i), dy: G.rowOf(e.spot) - G.rowOf(i), wait: 40 * Math.hypot(G.colOf(e.spot) - G.colOf(i), G.rowOf(e.spot) - G.rowOf(i)) });
        fx.orb(...play.spot(i), x, y, { color: paintOf(cell.c).lite, size: 16, life: 0.42, bend: rnd(-40, 40) });
      });
      for (let k = 0; k < 3; k++) fx.ring(x, y, css * 3.2, css * 0.2, { width: 16, color: k % 2 ? '#cf95ff' : '#7020cc', life: 0.4, wait: k * 110 });
      play.fly({ life: 0.56, front: false, draw(g, t, p) { const r = css * 0.95 * Math.sin(Math.PI * Math.min(1, p * 1.05)); g.translate(x, y); g.rotate(-t * 9); g.fillStyle = '#7020cc'; g.beginPath(); g.ellipse(0, 0, r * 1.35, r * 1.05, 0, 0, 7); g.fill(); g.fillStyle = '#0c0633'; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); } });
      sound.fly();
      play.must(470, () => {
        last();
        play.start('drop', e.spot, 360);
        fx.ring(x, y, css * 0.4, css * 4, { width: 22, color: '#fff', life: 0.45 });
        fx.boom(x, y - css * 1.2, 'Black Hole!', { color: '#7020cc', lite: '#cf95ff', size: Math.min(42, innerWidth / 8.6), life: 1.05 });
        if (e.gain) play.throwNumber(e.gain, x, y + css * 0.7, 120);
        play.punch(9);
        sound.slam(1);
        buzz.go([40, 20, 60]);
      });
    });
  },
  /** One color is rubbed out, square by square. */
  eraser(play, e) {
    const list = [...e.cells].sort((a, b) => a - b);
    const GAP = Math.min(70, 560 / Math.max(1, list.length));
    play.step(260 + list.length * GAP + 200, (fast) => {
      const { view: v, fx, css } = play;
      const wipe = (i) => { v.board[i] = null; play.spare([i]); };
      if (fast) { list.forEach(wipe); return; }
      const img = rubberArt();
      const spots = list.map((i) => play.spot(i));
      play.fly({
        life: (200 + list.length * GAP) / 1000, front: true,
        draw(g, t, p) {
          if (!img) return;
          const at = clamp((t * 1000) / GAP, 0, spots.length - 1);
          const [a, b] = [spots[Math.floor(at)], spots[Math.min(spots.length - 1, Math.ceil(at))]];
          const q = at % 1;
          const big = css * 1.7;
          g.globalAlpha = p > 0.88 ? (1 - p) / 0.12 : Math.min(1, p * 12);
          g.translate(a[0] + (b[0] - a[0]) * q + Math.sin(t * 46) * css * 0.22, a[1] + (b[1] - a[1]) * q - big * 0.16);
          g.rotate(-0.45 + 0.16 * Math.sin(t * 46));
          g.drawImage(img, -big / 2, -big / 2, big, big);
        },
      });
      list.forEach((i, k) => play.must(70 + k * GAP, () => {
        const cell = v.board[i];
        wipe(i);
        if (cell) play.start('pop', i, 200, { cell });
        fx.cubes(...play.spot(i), css * 0.6, e.c, 3, 0.7);
        if (k % 2 === 0) sound.swat();
      }));
      play.later(120 + list.length * GAP, () => { const [x, y] = play.center(); fx.label(x, y, 'Erased!', { size: 36, colors: ['#fff', '#ffb6da'], life: 1 }); play.paintLine(); buzz.go([12, 20, 30]); });
    });
  },
};

export const ON = {
  /** It leaves its slot and flies to where it does its work. */
  use(play, e) {
    play.step(230, (fast) => {
      const node = $(`[data-booster="${e.k}"]`, play.node.shelf);
      const from = node && middle(node);
      const size = node?.offsetWidth || 40;
      play.shelfKey = '';
      play.keepShelf = e.id === 'sacrifice' && !fast && !!node;
      if (play.keepShelf) node.style.visibility = 'hidden'; else play.paintShelf();
      if (fast || !from) return;
      const img = picture(`boosters/${e.id}`);
      const { aim } = G.BOOSTER[e.id];
      const [tx, ty] = aim === 'block' ? play.slotCenter(e.spot) : e.spot != null ? play.spot(e.spot) : play.center();
      const [x, y] = from;
      if (img) play.fly({ life: 0.25, front: true, draw(g, t, p) { const k = p * p * (3 - 2 * p); const h = size * (1 + 0.9 * Math.sin(Math.PI * p * 0.8)); g.globalAlpha = p > 0.85 ? (1 - p) / 0.15 : 1; g.translate(x + (tx - x) * k, y + (ty - y) * k - Math.sin(Math.PI * p) * 26); g.rotate(p * 5); g.drawImage(img, -h / 2, -h / 2, h, h); } });
      sound.throw();
      buzz.go(14);
    });
  },
  smash(play, e) { SMASH[e.id](play, e); },

  /** The whole tray changes: new blocks, copies of one, or little ones. */
  tray(play, e) {
    const { view: v, fx } = play;
    if (e.id === 'fresh') {
      play.step(230, (fast) => {
        const old = v.tray;
        v.tray = old.map(() => null);
        if (fast) return;
        old.forEach((piece, i) => {
          if (!piece) return;
          const [x, y] = play.slotCenter(i);
          const shape = SHAPES[piece.s];
          const s = play.traySize(piece) / play.dpr;
          const art = square({ c: piece.c }, s * fx.dpr);
          const turn = rnd(-2, 2);
          play.fly({ life: 0.4, wait: i * 30, front: true, draw(g, t, p) { g.globalAlpha = 1 - p * p; g.translate(x + turn * 20 * p, y - 30 * Math.sin(Math.PI * p) + 120 * p * p); g.rotate(turn * p); for (const [r, c] of shape.cells) g.drawImage(art, (c - shape.w / 2) * s, (r - shape.h / 2) * s, s, s); } });
        });
        sound.wipeOut?.();
      });
    }
    play.step(430, (fast) => {
      const was = v.tray;
      const now = performance.now();
      v.tray = e.tray.map((p) => p && { ...p });
      v.need = e.need;
      const fresh = v.tray.map((p, i) => !!p && (!was[i] || was[i].s !== p.s || was[i].c !== p.c));
      v.born = v.tray.map((_, i) => (fresh[i] && !fast ? now + i * 70 : 0));
      play.paintLine();
      if (fast) return;
      fresh.forEach((is, i) => { if (!is) return; const [x, y] = play.slotCenter(i); fx.ring(x, y, 56, 6, { width: 10, color: '#ffe14a', life: 0.34, wait: i * 70 }); fx.stars(x, y, 7, { power: 0.9, wait: i * 70 }); });
      const [x, y] = play.slotCenter(Math.floor((play.slots - 1) / 2));
      const word = { fresh: 'New tray!', copycat: 'Copied!', shrink: 'Shrink!' }[e.id];
      fx.label(x, y - 52, word, { size: 32, colors: ['#fff6b0', '#ffc41c'], life: 1.1 });
      if (e.id === 'shrink') { sound.back(); sound.grow(); } else sound.deal();
      buzz.go(20);
    });
  },

  /** The next pop is charged. */
  charge(play, e) {
    play.step(640, (fast) => {
      play.view[e.id === 'midas' ? 'midas' : 'double'] = true;
      play.paintCombo();
      if (fast) return;
      const [x, y] = play.center();
      const midas = e.id === 'midas';
      if (midas) play.fx.flash(0.22, '#ffe14a');
      play.fx.boom(x, y, midas ? 'Midas Touch!' : 'Double Up!', { sub: midas ? `Next pop: ${G.B.midas} coins a line` : 'Your next pop pays double', color: midas ? '#ffb31a' : '#ff8d1a', lite: midas ? '#fff6a8' : '#ffe08a', size: Math.min(42, innerWidth / 8.8), life: 1.25 });
      play.fx.stars(...middle(play.node.combo), 10, { power: 1.1, size: 15, five: true });
      bump(play.node.combo, 1.2, 380);
      sound.tile('times', 6);
      buzz.go(16);
    });
  },

  heal(play, e) {
    play.step(760, (fast) => {
      const { view: v } = play;
      if (fast) { v.hearts = e.hearts; play.paintHearts(); return; }
      heartHome(play, play.center(), e.hearts);
      sound.grow();
    });
  },

  fill(play, e) {
    play.step(280, (fast) => {
      const { view: v, fx, css } = play;
      v.board[e.spot] = { c: e.c };
      play.from = { c: G.colOf(e.spot) + 0.5, r: G.rowOf(e.spot) + 0.5, color: e.c };
      play.paintLine();
      if (fast) return;
      play.start('drop', e.spot, 380);
      const [x, y] = play.spot(e.spot);
      fx.ring(x, y, css * 0.3, css * 1.3, { width: 9 });
      fx.stars(x, y, 7, { power: 0.9, size: 13, colors: ['#fff', paintOf(e.c).hi] });
      sound.place(1);
      buzz.go(12);
    });
  },

  /** Color runs over the whole board from one square. */
  paint(play, e) {
    const far = (i) => Math.hypot(G.rowOf(i) - G.rowOf(e.spot), G.colOf(i) - G.colOf(e.spot));
    const most = Math.max(0, ...e.cells.map(far));
    play.step(most * 52 + 260, (fast) => {
      const { view: v, fx, css } = play;
      const put = (i) => {
        const was = v.board[i];
        if (!fast && G.walks(was)) play.fling(i, was); // nobody stays to be painted
        v.board[i] = { c: e.c, ...(was?.g ? { g: 1 } : {}) };
      };
      play.from = { c: G.colOf(e.spot) + 0.5, r: G.rowOf(e.spot) + 0.5, color: e.c };
      if (fast) { e.cells.forEach((i) => put(i)); return; }
      const { lite, hi } = paintOf(e.c);
      fx.ring(...play.spot(e.spot), css * 0.5, css * 8, { width: 18, color: lite, life: 0.6 });
      for (const i of e.cells) play.must(far(i) * 52, () => { put(i); play.start('jelly', i, 420); fx.stars(...play.spot(i), 2, { power: 0.7, size: 12, colors: [hi, '#fff'], spread: css * 0.3 }); });
      sound.splat();
      play.later(160, () => sound.splash());
      buzz.go([14, 20, 14]);
    });
  },

  /** A wand's stars run along the fullest line. What is on it pops right after. */
  zap(play, e) {
    play.step(420, (fast) => {
      const { way, n } = e.line;
      play.from = play.middleOf(e.line);
      if (fast) return;
      const { fx } = play;
      later(play, G.lineOf(way, n), (_, k) => k * 38, (i) => { const [x, y] = play.spot(i); fx.stars(x, y, 4, { power: 0.8, size: 17, five: true, colors: ['#fff6b0', '#ffc41c', '#fff'] }); fx.ring(x, y, play.css * 0.2, play.css * 0.75, { color: '#ffe14a', width: 6, life: 0.3 }); });
      for (let k = 0; k < 4; k++) play.later(k * 80, () => sound.count(k * 2));
      buzz.go(16);
    });
  },

  coin(play, e) {
    play.step(calm() ? 200 : 880, (fast) => { if (fast) return; play.fx.toss(...play.center(), 0.84); sound.flip(0); play.later(420, () => sound.flip(3)); });
    play.step(560, (fast) => {
      if (fast) return;
      const [x, y] = play.center();
      const { fx } = play;
      fx.boom(x, y, e.heads ? 'Heads!' : 'Tails!', { sub: e.heads ? 'You win a third!' : 'You lose a third', color: e.heads ? '#ffc41c' : '#6f7fd8', lite: e.heads ? '#fff08a' : '#cdd6ff', size: Math.min(54, innerWidth / 7), life: 1.25 });
      if (e.heads) { fx.confetti(34); sound.allClear(); buzz.go([20, 30, 50]); } else { sound.splat(); sound.back(); buzz.go([40, 60, 40]); }
      play.punch(e.heads ? 6 : 3);
    });
  },

  /** Everything drops to the bottom of its column. Lines that fill up pop after. */
  gravity(play, e) {
    if (e.own) { sink(play, e); return; } // no booster did this
    play.step(640, (fast) => {
      const { view: v } = play;
      const was = v.board.slice();
      for (const [from] of e.falls) v.board[from] = null;
      for (const [from, to] of e.falls) { v.board[to] = was[from]; if (!fast) play.start('slide', to, 540, { rise: G.rowOf(to) - G.rowOf(from), wait: rnd(0, 70) }); }
      if (v.marks) v.marks = e.marks.map((m) => ({ ...m, t0: 0 }));
      play.from = { c: play.map.w / 2, r: play.map.h - 0.5, color: 4 };
      play.paintLine();
      if (fast) return;
      const [x, y] = play.center();
      play.fx.boom(x, y - play.css * 2.2, 'Gravity!', { color: '#a34ffc', lite: '#e2bdff', size: Math.min(46, innerWidth / 8), life: 1 });
      sound.fly();
      play.later(420, () => { play.punch(7); sound.land(); buzz.go([20, 20, 40]); });
    });
  },

  /** A Jackpot's price: stones. */
  drop(play, e) {
    const all = e.cells.map((i, g) => ({ i, g, way: 'one', open: true }));
    const plan = fall(play, all);
    play.step(plan.ms + 140, (fast) => { if (fast) all.forEach((m) => arrive(play, m, true)); else plan.go(0); });
  },

  deal2(play, e) {
    play.step(1080, (fast) => {
      const { view: v, fx, node } = play;
      v.hearts = e.hearts;
      if (fast) { play.paintHearts(); return; }
      const [x, y] = play.center();
      fx.flash(0.32, '#ff3b50');
      fx.boom(x, y, 'Deal!', { sub: `All patterns +${e.up} levels`, color: '#d61f45', lite: '#ff8a9e', size: Math.min(54, innerWidth / 7), life: 1.5 });
      sound.boss();
      play.later(420, () => {
        const [hx, hy] = middle(node.hearts.children[e.hearts]);
        play.paintHearts();
        fx.cubes(hx, hy, 34, 0, 14, 1.1);
        fx.ring(hx, hy, 12, 110, { color: '#ff5a6e', width: 13, life: 0.5 });
        sound.ouch();
        play.punch(6);
        buzz.go([60, 40, 60]);
      });
      play.later(620, () => sound.level(3));
    });
  },

  /** One crown goes, and another takes its place. */
  trade(play, e) {
    // The old crown may have brought a heart or some lights, and the new one may bring some.
    const others = () => { Object.assign(play.view, { hearts: e.hearts, lamps: e.lamps }); play.paintHearts(); play.paintCombo(); };
    play.step(1100, (fast) => {
      play.shelfKey = '';
      if (fast) { play.keepShelf = false; play.paintShelf(); others(); return; }
      const { fx } = play;
      const node = play.crownNode(e.k);
      const [x, y] = node ? middle(node) : play.center();
      if (node) move(node, Array.from({ length: 8 }, (_, n) => ({ transform: `translate(${n % 2 ? 4 : -4}px, ${n % 3 ? 2 : -2}px) scale(${1 + n * 0.04})` })), { duration: 320, easing: 'linear' });
      sound.boss();
      play.must(330, () => {
        play.shelfKey = '';
        play.keepShelf = false;
        play.paintShelf();
        others();
        fx.cubes(x, y, 44, 0, 12, 1.2);
        fx.ring(x, y, 10, 96, { width: 14, color: '#ffe14a' });
        fx.stars(x, y, 18, { power: 1.6, five: true, colors: ['#fff6b0', '#ffc41c', '#ff9ad2'] });
        move(play.crownNode(e.k), [{ transform: 'scale(0) rotate(-40deg)' }, { transform: 'scale(1.4) rotate(10deg)', offset: 0.6 }, { transform: 'none' }], { duration: 560 });
        sound.splat();
        play.later(260, () => sound.level(2));
        toast(`Your ${G.CROWNS[e.old].name} became ${one(G.CROWNS[e.id].name)}!`, 3400);
        buzz.go([30, 20, 40]);
      });
    });
  },

  /** A fuse burns, then a row and a column go up. */
  fuse(play, e) {
    play.step(540, (fast) => {
      play.from = { c: G.colOf(e.spot) + 0.5, r: G.rowOf(e.spot) + 0.5, color: 0 };
      if (fast) return;
      const { fx, css } = play;
      const [x, y] = play.spot(e.spot);
      const img = picture('boosters/dynamite');
      if (img) play.fly({ life: 0.36, front: true, draw(g, t, p) { const h = css * (1.5 + 0.35 * p + 0.08 * Math.sin(t * 60)); g.translate(x, y); g.rotate(Math.sin(t * 50) * 0.08); g.drawImage(img, -h / 2, -h / 2, h, h); } });
      fx.ring(x, y, 6, css * 1.4, { width: 8, color: '#ffe14a', life: 0.3 });
      fx.stars(x, y, 10, { power: 0.9, colors: ['#ffe14a', '#ff8d1a', '#fff'] });
      sound.rattle(4);
      play.later(350, () => {
        fx.flash(0.4, '#fff1c4');
        fx.ring(x, y, css * 0.5, css * 6, { width: 26, color: '#ff8d1a', life: 0.5 });
        fx.cubes(x, y, css, 0, 14, 1.8);
        play.waves.push({ x: G.colOf(e.spot) + 0.5, y: G.rowOf(e.spot) + 0.5, t0: performance.now(), power: 0.9 });
        play.punch(10);
        sound.slam(1.2); sound.splat();
        buzz.go([60, 30, 80]);
      });
    });
  },

  /** The Trash Monster pops up over the tray with its lid open. The stones jump in, then the biggest block, and it chews. */
  eat(play, e) {
    const count = e.cells.length + (e.slot >= 0 ? 1 : 0);
    const GAP = clamp(0.9 / Math.max(1, count), 0.055, 0.2);
    const last = 0.62 + (count - 1) * GAP + (e.slot >= 0 ? 0.12 : 0);
    play.step((last + 0.74) * 1000, (fast) => {
      const { view: v, fx, css } = play;
      const food = e.cells.map((i, k) => { const [x, y] = play.spot(i); const cell = play.look(v.board[i] || play.stoneAt({})); return { i, x, y, cells: [[0, 0]], w: 1, h: 1, s: css, color: cell.s || -1, art: square(cell, css * fx.dpr), leaves: 0.24 + k * GAP, lands: 0.62 + k * GAP }; });
      if (e.slot >= 0 && v.tray[e.slot]) {
        const p = v.tray[e.slot];
        const [x, y] = play.slotCenter(e.slot);
        const s = play.traySize(p) / play.dpr;
        food.push({ slot: e.slot, x, y, ...SHAPES[p.s], s, color: p.c, art: square({ c: p.c }, s * fx.dpr), leaves: last - 0.38, lands: last });
      }
      const take = (f) => { if (f.slot != null) { v.tray[f.slot] = null; v.need = Math.min(v.need, v.tray.filter(Boolean).length); } else v.board[f.i] = null; };
      if (fast || !food.length) { food.forEach(take); play.paintLine(); return; }
      const box = play.node.tray.getBoundingClientRect();
      const u = Math.min(130, innerWidth * 0.32) / 567; // one pixel of its sheet
      const [x, y] = [box.left + box.width / 2, box.top + box.height * 0.3]; // the middle of its mouth
      const life = last + 0.74;
      /** The way of a bite: over the left of the mouth, where the lid is open, and down into it. */
      const way = (f, p) => { const mix = (from, over, to) => (1 - p) ** 2 * from + 2 * p * (1 - p) * over + p * p * to; return [mix(f.x, x - 330 * u - Math.max(0, f.x - x) / 2, x - 30 * u), mix(f.y, Math.min(f.y, y - 640 * u), y + 70 * u)]; };
      const toss = (g, f, p) => {
        const [px, py] = way(f, p);
        const s = f.s * (1 - 0.55 * p);
        g.save();
        g.translate(px, py); g.rotate(p * 2.6);
        for (const [r, c] of f.cells) g.drawImage(f.art, (c - f.w / 2) * s, (r - f.h / 2) * s, s, s);
        g.restore();
      };
      const gaze = [0, 0];
      let before = 0;
      play.fly({
        life, front: true,
        draw(g, t) {
          const left = food.filter((f) => t < f.lands);
          const ways = left.filter((f) => t >= f.leaves).map((f) => [f, clamp((t - f.leaves) / (f.lands - 0.05 - f.leaves), 0, 1)]);
          const done = food.filter((f) => t >= f.lands);
          const since = done.length ? t - done[done.length - 1].lands : -1; // the last bite was this long ago
          const chew = left.length ? 0 : Math.max(0, 1 - since / 0.62);
          const gone = clamp((t - life + 0.16) / 0.16, 0, 1);
          const up = spring(clamp(t / 0.42, 0, 1)) * (1 - gone * gone);
          // The lid is open while there is food, slams on the last of it, and goes up and down as it chews.
          const gape = left.length ? 42 * spring(clamp((t - 0.08) / 0.4, 0, 1)) * (since < 0 ? 1 : 1 - 0.3 * Math.exp(-since * 14)) : 15 * chew * Math.abs(Math.sin(since * 16));
          const squash = since < 0 ? 0 : (left.length ? 0.07 : 0.15) * Math.exp(-since * 9) * Math.cos(since * 30) + 0.05 * chew * Math.cos(since * 32);
          let want = [26 * chew * Math.cos(since * 20), 26 * chew * Math.sin(since * 20)]; // it rolls its eyes while it chews
          if (left.length) { const [fx0, fy0] = ways.length ? way(...ways[0]) : [left[0].x, left[0].y]; const [dx, dy] = [fx0 - x, fy0 - y + 90 * u]; const far = Math.max(1, Math.hypot(dx, dy)) / 34; want = [dx / far, dy / far]; }
          const ease = 1 - Math.exp((before - t) * 24);
          before = t;
          gaze.forEach((n, i) => { gaze[i] += (want[i] - n) * ease; });
          const page = g.getTransform();
          g.save();
          g.translate(x, y + 408 * u); // it stands on the tray, and squashes down to it
          g.rotate(left.length ? 0.04 * Math.sin(t * 20) : 0.05 * chew * Math.sin(since * 16));
          g.scale(u * up * (1 + squash * 0.6), u * up * (1 - squash));
          g.translate(0, -408);
          trashMonster(g, gape, 14 * chew * Math.sin(since * 16), gaze, () => { g.save(); g.setTransform(page); for (const [f, p] of ways) if (p >= 0.5) toss(g, f, p); g.restore(); });
          g.restore();
          for (const [f, p] of ways) if (p < 0.5) toss(g, f, p);
        },
      });
      food.forEach((f, k) => {
        play.must(f.leaves * 1000, () => { take(f); play.paintLine(); play.wake(); });
        play.later(f.lands * 1000, () => { fx.cubes(x - 30 * u, y + 10 * u, 24, f.color, 4, 0.8); if (k % 2 === 0 || count < 6) sound.chomp(1); buzz.go(14); });
      });
      [0.2, 0.39, 0.59].forEach((s, n) => play.later((last + s) * 1000, () => { sound.rattle(n); fx.cubes(x, y + 40 * u, 15, food[n % food.length].color, 3, 0.7); }));
      play.later((last + 0.1) * 1000, () => fx.label(x, y - 350 * u, 'Yum!', { size: 32, colors: ['#eaffd0', '#86ee78'], life: 1.05 }));
      sound.grow();
    });
  },

  /** Coins, from gold bars, a Midas Touch or a prize of the map: they fly to the corner, where the count shows for a moment. */
  coins(play, e) {
    const big = e.from === 'jackpot' || e.from === 'prize';
    play.step(big ? 760 : 260, (fast) => {
      const { till } = play.node;
      const count = () => { $('b', till).textContent = e.have; };
      if (fast) { count(); return; }
      const { fx } = play;
      const from = e.cells.length ? e.cells.map((i) => play.spot(i)) : [play.center()];
      till.hidden = false;
      $('b', till).textContent = e.have - e.coins;
      const [tx, ty] = middle($('img', till));
      const many = Math.min(12, e.coins);
      for (let k = 0; k < many; k++) {
        const [x, y] = from[k % from.length];
        fx.orb(x + rnd(-14, 14), y + rnd(-14, 14), tx, ty, { art: coinArt(), size: 26, life: 0.5, wait: k * 55, done: () => { if (play.root.hidden) return; sound.coin(); $('b', till).textContent = Math.round(e.have - e.coins + (e.coins * (k + 1)) / many); bump(till, 1.12, 140); } });
      }
      const [x, y] = big ? play.center() : from[0];
      if (big) {
        if (play.shout) play.shout.life = 0; // one sign at a time
        fx.boom(x, y, 'Jackpot!', { sub: `+${e.coins} coins`, color: '#ffc41c', lite: '#fff08a', size: Math.min(52, innerWidth / 7.4), life: 1.2 });
        fx.confetti(30);
        sound.allClear();
      }
      else fx.label(x, y, `+${plural(e.coins, 'coin')}`, { size: 25, colors: ['#fff6b0', '#ffc41c'], life: 1, rise: 24, wait: 120 });
      buzz.go([14, 20, 14]);
      clearTimeout(play.tillTimer);
      play.tillTimer = setTimeout(() => { till.hidden = true; }, 1700 + many * 55);
    });
  },
};
