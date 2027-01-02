// What the trick of a build looks like in a fight: the pockets and the bonus blocks under the tray, the full line that
// waits, the stones that blow up, and the color the player picks. What the tricks do is in sets.js and rules.js.
import * as G from './rules.js';
import { FONT, INK, blockCanvas, paintOf, square, squareCanvas } from './art.js';
import { calm, clamp } from './fx.js';
import { SHAPES } from './shapes.js';
import { buzz, sound } from './sound.js';
import { $, $$, bump, middle, move, plural } from './ui.js';

const GOLD = { colors: ['#fff6b0', '#ffc41c'] };
/** The badge of a build beside the crowns: it hops when its trick does something. */
export const nudge = (play, build) => { const node = $(`.bset.${build}`, play.node.shelf); if (node && !calm()) bump(node, 1.22, 420); };

// ================================================================ beside the tray: pockets and bonus blocks

/** So many squares of a block fit across a pocket. A bonus block is bigger than that. */
const across = (piece) => (piece.bonus ? 1.4 : Math.max(3, SHAPES[piece.s].w, SHAPES[piece.s].h));
const inside = (node) => node.clientWidth * 0.8;
const BONUS = { s: 'dot', c: 1, bonus: 1 };
/** Will a crown do something with the next block that comes out of a pocket? Each of them does that once a tray. */
const loaded = (run) => (G.has(run, 'slingshot') && !run.fight.shot) || (G.has(run, 'marbles') && !run.fight.rolled);
/** The line around some squares that hang together, as one path. */
export function outline(g, { pad, cell: s, map }, cells) {
  const own = new Set(cells);
  g.beginPath();
  for (const i of cells) {
    const [r, c] = [G.rowOf(i), G.colOf(i)];
    const [x, y] = [pad + c * s, pad + r * s];
    for (const [dr, dc, x0, y0, x1, y1] of [[-1, 0, 0, 0, s, 0], [1, 0, 0, s, s, s], [0, -1, 0, 0, 0, s], [0, 1, s, 0, s, s]]) {
      const [rr, cc] = [r + dr, c + dc];
      if (rr < 0 || cc < 0 || rr >= map.h || cc >= map.w || !own.has(G.at(rr, cc))) { g.moveTo(x + x0, y + y0); g.lineTo(x + x1, y + y1); }
    }
  }
}
/** Shows them as the screen has them now. A block that is in the player's hand, or on its way back, is left out. */
export function paintSide(play) {
  const { node: { side, low }, run, view: { kept, combo } } = play;
  const every = G.setOf(run, 'streak', G.T.bonus);
  const [pockets, gifts] = ['pocket', 'bonus'].map((what) => kept.flatMap((p, k) => (p[what] ? [k] : [])));
  const count = Math.max(G.setOf(run, 'juggle', G.T.pockets), pockets.length);
  const pile = every > 0 || gifts.length > 0;
  // The places themselves are only drawn anew when there are more or fewer of them, or when another block belongs to one.
  const key = [play.fitted, count, pile, every, gifts[0], ...pockets].join();
  if (play.sideKey !== key) {
    play.sideKey = key;
    const place = (cls, k, j, more = '') => `<button class="${cls} ${k == null ? '' : 'full'}" ${k == null ? '' : `data-kept="${k}"`} ${j < 0 ? '' : `data-pocket="${j}"`} aria-label="${j < 0 ? 'Bonus blocks' : k == null ? 'An empty pocket' : 'A block in your pocket'}">${more}</button>`;
    side.hidden = !count && !pile;
    side.innerHTML = (pile ? place('pile', gifts[0] ?? null, -1, `<b></b><i>${'<u></u>'.repeat(every)}</i>`) : '') + Array.from({ length: count }, (_, j) => place('pock', pockets[j], j)).join('');
    if (pile && !gifts.length) { const ghost = blockCanvas(BONUS, inside($('.pile', side)), across(BONUS)); ghost.className = 'ghost'; $('.pile', side).prepend(ghost); } // what it is going to be
    // On a small phone the buttons beside them make room.
    low.classList.remove('lean', 'leaner');
    for (const cls of ['lean', 'leaner']) if (!side.hidden && low.scrollWidth > low.clientWidth + 1) low.classList.add(cls);
  }
  if (side.hidden) return;
  const away = [play.drag, play.back].find((x) => x?.slot >= G.KEPT)?.slot - G.KEPT;
  for (const node of $$('[data-kept]', side)) {
    const k = Number(node.dataset.kept);
    // The next bonus block shows while the first one of the pile is in hand.
    const piece = k !== away ? kept[k] : kept[k].bonus ? kept[gifts[1]] : null;
    const glass = !!piece && !!play.look({ c: piece.c }).glass;
    const stone = piece?.rock != null ? play.look(play.stoneAt()) : null;
    const look = piece ? `${piece.s} ${piece.c} ${glass} ${stone ? piece.rock : ''}` : '';
    if (node.look !== look) {
      node.look = look;
      $('canvas', node)?.remove();
      if (piece) node.prepend(blockCanvas({ ...piece, glass, stone }, inside(node), across(piece)));
    }
    if (piece) $('canvas', node).classList.toggle('dim', !play.goes(piece, G.KEPT + k));
    node.classList.toggle('loaded', !!piece?.pocket && loaded(run)); // a crown does something with it
  }
  if (!pile) return;
  const left = gifts.length - (gifts.includes(away) ? 1 : 0);
  $('.pile b', side).textContent = left > 1 ? `×${left}` : '';
  $$('.pile u', side).forEach((node, k) => node.classList.toggle('on', k < combo % every));
}
/** Where a block beside the tray lies on the page, and how big its squares are there: [x, y, size]. */
export function nest(play, slot, piece) {
  const node = $(`[data-kept="${slot - G.KEPT}"]`, play.node.side) || $('.pile', play.node.side);
  return node ? [...middle(node), inside(node) / across(piece)] : [...middle(play.node.side), 6];
}
/** The pocket under the finger that drags a block of the tray: where it is, and the block in it that would come out (`to`). */
export function pocketOver(play) {
  const { drag: d, node: { side } } = play;
  if (!d || d.slot >= G.KEPT || side.hidden || d.moved < 7) return null;
  const at = $$('.pock', side).find((node) => { const box = node.getBoundingClientRect(); return d.y > box.top - 10 && d.x > box.left - 5 && d.x < box.right + 5; });
  if (!at) return null;
  const full = at.dataset.kept != null;
  const node = full ? at : $('.pock:not(.full)', side); // an empty one is as good as another: they fill up from the left
  const [x, y] = middle(node);
  return { node, x, y, size: inside(node) / across({ s: d.piece.s }), to: full ? G.KEPT + Number(at.dataset.kept) : null };
}
/** The block in hand came over a pocket, or left it. */
export function hover(play, over) {
  for (const node of $$('.pock.hot', play.node.side)) node.classList.remove('hot');
  play.drag.over = over;
  if (!over) return;
  play.drag.pocket = over; // where it slips in, and out of again
  over.node.classList.add('hot');
  sound.tease(1);
  buzz.go(7);
}
/** An empty place beside the tray was tapped. */
export function tapPlace(play, node) {
  sound.unlock();
  if (play.fight?.phase !== 'play' || play.seq.busy) return;
  sound.tap();
  if (node.dataset.pocket != null) { askPocket(play, node); return; }
  const every = G.setOf(play.run, 'streak', G.T.bonus);
  play.hint(`Bonus blocks land here: one for every <b>${every}${every === 3 ? 'rd' : 'th'} pop</b> of a combo.`, 3000);
}
/** An empty pocket was tapped: the next block that is tapped goes into it. Dragging one onto the board works all the same. */
function askPocket(play, node) {
  if (play.aim?.pocket) { play.setAim(null); return; }
  play.setAim({ name: 'Pocket', ask: 'Tap the block to keep.', tray: true, pocket: true, go: (slot, at) => put(play, slot, node, at) });
}
/** A block of the tray flies into a pocket, from where the finger let go of it: `at` is that place, and its size there. */
function put(play, slot, node, at) {
  const piece = play.fight.tray[slot];
  const [tx, ty] = middle(node);
  const tsize = inside(node) / across({ s: piece.s });
  if (!play.act(() => G.stash(play.run, slot))) return false;
  play.app.seen('set-juggle');
  play.back = { piece, slot, ...at, tx, ty, tsize, tilt: 0, t0: performance.now(), ms: 150, land: true };
  play.hold();
  return true;
}

// ================================================================ a full line that waits

/** The line that waits for another one glows, and a number at its end counts the blocks it still waits for. */
export function drawRipe(play, g, now) {
  const { view: { ripe }, drag, cell: s, pad, dpr } = play;
  const coming = drag?.ghost?.waits; // … and the one that the block in hand would fill
  for (const line of [ripe, !ripe && coming]) {
    if (!line) continue;
    const q = calm() ? 0.6 : 0.5 + 0.5 * Math.sin(now / 170);
    const r = 11.5 * dpr * (1 + 0.05 * q);
    const edges = (path) => { g.globalAlpha = 1; g.lineJoin = g.lineCap = 'round'; for (const [wide, color] of [[s * 0.17, INK], [s * 0.09, line === ripe ? '#ffe14a' : '#fff']]) { g.lineWidth = wide; g.strokeStyle = color; path(); g.stroke(); } };
    const count = (x, y) => {
      g.fillStyle = INK; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      g.fillStyle = '#ffe14a'; g.beginPath(); g.arc(x, y, r * 0.8, 0, 7); g.fill();
      g.fillStyle = INK; g.font = `400 ${Math.round(r * 1.25)}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(String(line.left), x, y + r * 0.05);
    };
    for (const own of line.areas || []) {
      g.globalAlpha = 0.12 + 0.2 * q; g.fillStyle = '#fff6b0';
      for (const i of own) g.fillRect(pad + G.colOf(i) * s, pad + G.rowOf(i) * s, s, s);
      edges(() => outline(g, play, own));
      const corner = own.reduce((a, b) => (G.rowOf(b) < G.rowOf(a) || (G.rowOf(b) === G.rowOf(a) && b > a) ? b : a)); // at the right end of its top edge
      count(Math.min(pad + (G.colOf(corner) + 1) * s, g.canvas.width - r - 1), Math.max(pad + G.rowOf(corner) * s, r + 1));
    }
    for (const [way, list] of [['row', line.rows], ['col', line.cols]]) for (const n of list) {
      const [a, b] = G.endsOf(way, G.lineOf(way, n));
      const flat = way === 'row';
      const [x, y, w, h] = flat ? [pad + a * s, pad + n * s, (b - a) * s, s] : [pad + n * s, pad + a * s, s, (b - a) * s];
      const box = (by) => { g.beginPath(); g.roundRect(x - by, y - by, w + by * 2, h + by * 2, s * 0.22 + by); };
      g.globalAlpha = 0.12 + 0.2 * q; g.fillStyle = '#fff6b0'; box(0); g.fill();
      if (!calm()) {
        // A gleam runs along it.
        const p = ((now / 1000) % 1.6) / 0.9;
        if (p < 1) {
          g.save(); box(0); g.clip();
          const at = (flat ? x : y) + (flat ? w : h) * (p * 1.3 - 0.15);
          g.globalAlpha = 0.55; g.fillStyle = '#fff';
          g.translate(flat ? at : x + w / 2, flat ? y + h / 2 : at); g.rotate(flat ? 0.35 : -0.35);
          if (flat) g.fillRect(-s * 0.16, -s, s * 0.32, s * 2); else g.fillRect(-s, -s * 0.16, s * 2, s * 0.32);
          g.restore();
        }
      }
      edges(() => box(s * 0.02));
      // The number sits on the edge of the board, where it hides no square.
      // While the block in hand lies over that end, it sits on the other one.
      const over = line !== ripe && drag.ghost.cells.some((i) => (flat ? G.rowOf(i) === n && G.colOf(i) === b - 1 : G.colOf(i) === n && G.rowOf(i) === a));
      const far = flat !== over; // at the right end, or at the bottom
      const edge = flat ? (far ? Math.min(x + w + r * 0.35, g.canvas.width - r - 1) : Math.max(x - r * 0.35, r + 1)) : far ? Math.min(y + h + r * 0.35, g.canvas.height - r - 1) : Math.max(y - r * 0.35, r + 1);
      const [cx, cy] = flat ? [edge, y + h / 2] : [x + w / 2, edge];
      count(cx, cy);
    }
  }
  g.globalAlpha = 1;
}
/** The player taps the board: is it the line that waits? Then it pops now. */
export function tapLine(play, e) {
  const { ripe } = play.view;
  if (!ripe || play.aim || play.drag || play.shut === e || play.fight?.phase !== 'play') return false;
  const [bx, by] = play.toBoard(e.clientX, e.clientY);
  const [c, r] = [(bx - play.frameWide) / play.css, (by - play.frameWide) / play.css];
  const near = (list, at, along, all) => list.some((n) => at > n - 0.3 && at < n + 1.3 && along > -0.8 && along < all + 0.8);
  const on = r >= 0 && c >= 0 && ripe.areas?.some((own) => own.includes(G.at(Math.floor(r), Math.floor(c))));
  if (!on && !near(ripe.rows, r, c, play.map.w) && !near(ripe.cols, c, r, play.map.h)) return false;
  play.from = null;
  if (!play.act(() => G.release(play.run))) return false;
  play.app.seen('set-bigpop');
  return true;
}

// ================================================================ stones are bombs

/** Stones go off, one after another. `blown`: the squares they take along, `had`: what was there. `wait(i)`: when a stone breaks. `glass`: those that are glass, and only burst. */
export function blast(play, from, blown, had, wait, { word = true, glass = [] } = {}) {
  const { fx, css } = play;
  const far = (i, j) => Math.hypot(G.rowOf(i) - G.rowOf(j), G.colOf(i) - G.colOf(j));
  const near = (i) => from.reduce((a, b) => (far(b, i) < far(a, i) ? b : a), from[0]);
  const bombs = [...new Set(blown.map(near))];
  bombs.forEach((i, k) => {
    const [x, y] = play.spot(i);
    const ms = wait(i);
    if (glass.includes(i)) { fx.ring(x, y, css * 0.3, css * 1.6, { color: '#fff', width: 7, life: 0.34, wait: ms }); return; }
    fx.ring(x, y, css * 0.3, css * 1.9, { color: '#ffe14a', width: 13, life: 0.42, wait: ms });
    fx.ring(x, y, css * 0.15, css * 1.25, { color: '#fff', width: 8, life: 0.34, wait: ms + 40 });
    fx.stars(x, y, 7, { power: 1.2, size: 16, colors: ['#fff6b0', '#ffc41c', '#ff7a1a', '#fff'], wait: ms });
    play.later(ms, () => { play.waves.push({ x: G.colOf(i) + 0.5, y: G.rowOf(i) + 0.5, t0: performance.now(), power: 0.55 }); if (k < 3) { sound.slam(0.7); sound.splat(); buzz.go([24, 20, 40]); } play.wake(); });
  });
  for (const i of blown) {
    const cell = had(i);
    const b = near(i);
    const ms = wait(b) + 50 * far(i, b);
    play.start('pop', i, 260, { cell, wait: ms });
    fx.cubes(...play.spot(i), css, cell ? (cell.s || cell.c) : 3, 4, 1.25, ms + 40);
  }
  if (!word || play.shot || !bombs.length) return; // what came out of a Slingshot has a word already
  const [x, y] = play.spot(bombs[0]);
  const size = Math.min(38, innerWidth / 10);
  const [left, top] = play.fromBoard(0, 0);
  fx.boom(clamp(x, left + size * 2.4, innerWidth - left - size * 2.4), Math.max(top + size, y - css * 0.4), 'Boom!', { color: '#ffb31a', lite: '#fff6a8', size, life: 0.85, wait: wait(bombs[0]) + 60 });
  nudge(play, 'smash');
}

// ================================================================ your color

const NAMES = ['Red', 'Yellow', 'Green', 'Blue', 'Purple'];
/** Before a fight the player picks a color, over the board. It stays there until they did. */
export function askColor(play) {
  const { hues } = play.node;
  const { run } = play;
  if (!hues.hidden) return;
  const n = G.setOf(run, 'paint', G.T.tint);
  const all = n > 9 || G.has(run, 'easel');
  hues.innerHTML = `<div><b class="fat">Pick your color!</b><span>${G.huesOf(run).map((c) => `<button data-hue="${c}" class="${run.hue === c ? 'last' : ''}" style="--k:${c}" aria-label="${NAMES[c]}"></button>`).join('')}</span><small>${all ? 'All your blocks get it.' : `${plural(n, 'block')} of every tray ${n > 1 ? 'have' : 'has'} it.`}</small></div>`;
  for (const node of $$('button', hues)) node.append(squareCanvas({ c: Number(node.dataset.hue), glass: G.has(run, 'stainedglass') }, 40));
  hues.hidden = false;
  sound.deal();
}
export function closeColor(play) { play.node.hues.hidden = true; play.node.hues.innerHTML = ''; }
export function pickColor(play, c) {
  if (play.fight?.phase !== 'play' || !play.fight.asks) { closeColor(play); return; }
  if (play.act(() => G.dye(play.run, c))) { closeColor(play); play.app.seen('set-paint'); }
}

// ================================================================ playing it back

export const ON = {
  /** A single square flies from the pop to its place beside the tray. */
  bonus(play, e) {
    play.step(420, (fast) => {
      const { view: v, fx, node: { side } } = play;
      const put = () => { v.kept.push({ ...e.piece }); paintSide(play); };
      paintSide(play);
      const pile = $('.pile', side);
      if (fast || !pile) { put(); return; }
      $$('u', pile).forEach((node) => node.classList.add('on')); // the last dot
      const [tx, ty] = middle(pile);
      const [x, y] = play.from ? play.fromBoard(play.frameWide + play.from.c * play.css, play.frameWide + play.from.r * play.css) : play.center();
      fx.label(clamp(tx, 74, innerWidth - 74), ty - 42, 'Bonus block!', { size: 23, colors: ['#fff', '#ffd59a', '#ff9a2e'], life: 1.1, rise: 8, wait: 120 });
      fx.orb(x, y, tx, ty, { art: square({ c: e.piece.c }, 44), size: 22, life: 0.34, bend: 30 });
      nudge(play, 'streak');
      sound.throw();
      play.must(330, () => {
        put();
        fx.ring(tx, ty, 8, 40, { width: 8, color: paintOf(e.piece.c).lite });
        fx.stars(tx, ty, 8, { power: 0.9, size: 14, five: true });
        bump($('.pile', side), 1.35, 380);
        sound.level(1);
        buzz.go([12, 24, 12]);
      });
    });
  },

  /** A block goes into a pocket. When there was one in it already, the two trade places. */
  stash(play, e) {
    const { view: v } = play;
    play.step(130, () => { v.tray[e.slot] = null; if (!e.back) v.need--; play.paintLine(); });
    play.step(150, (fast) => {
      v.kept[e.to - G.KEPT] = { ...e.piece, pocket: 1 };
      if (e.back) { v.tray[e.slot] = { ...e.back }; v.born[e.slot] = fast ? 0 : performance.now(); }
      paintSide(play);
      if (fast) return;
      const node = $(`[data-kept="${e.to - G.KEPT}"]`, play.node.side);
      if (node) { move(node, [{ transform: 'none' }, { transform: 'translateY(5px) scale(1.12, .84)', offset: 0.3 }, { transform: 'translateY(-4px) scale(.94, 1.1)', offset: 0.62 }, { transform: 'none' }], { duration: 340 }); play.fx.stars(...middle(node), 5, { power: 0.7, size: 12 }); }
      nudge(play, 'juggle');
      sound.swat();
      buzz.go(14);
    });
  },

  /** A line is full, and it waits. */
  ripe(play, e) {
    play.step(e.first ? 330 : 40, (fast) => {
      const { view: v, fx, css } = play;
      v.ripe = { rows: e.rows, cols: e.cols, areas: e.areas || [], left: e.left };
      if (fast || !e.first) return;
      const line = e.rows.length ? G.lineOf('row', e.rows[0]) : e.cols.length ? G.lineOf('col', e.cols[0]) : e.areas[0];
      line.forEach((i, k) => { if (v.board[i]) play.start('hop', i, 360, { wait: k * 26 }); });
      const [x, y] = play.spot(line[line.length >> 1]);
      fx.label(x, y - css * 0.9, 'Wait for it…', { size: 26, ...GOLD, life: 1, rise: 10 });
      nudge(play, 'bigpop');
      sound.tile('times', 1);
      buzz.go([10, 20, 10]);
    });
  },

  /** A stone was crushed, and no line popped with it: it blows up all the same. */
  blast(play, e, next) {
    play.wordy = false;
    const gain = next?.t === 'hit' && next.from === 'boom' ? next.gain : 0;
    play.step(420, (fast) => {
      const { view: v } = play;
      const had = new Map([...e.blown, ...e.broke].map((i) => [i, v.board[i]]));
      for (const i of had.keys()) v.board[i] = null;
      play.spare(e.saved);
      play.paintLine();
      if (fast) return;
      const wait = () => 40;
      blast(play, [...e.from, ...e.broke], e.blown, (i) => had.get(i), wait);
      e.broke.forEach((i, k) => { play.start('pop', i, 200, { cell: had.get(i), wait: 60 + k * 30 }); play.rubble(i, had.get(i), 80 + k * 30); });
      if (gain) { const [x, y] = play.spot(e.from[0]); play.throwNumber(gain, x, y + play.css * 0.9, 120); }
      play.punch(5);
    });
  },

  /** On a board this full the combo doesn't mind a block that pops nothing. */
  steady(play, e) {
    play.step(0, (fast) => {
      play.view.lamps = e.lamps;
      play.paintCombo();
      if (fast) return;
      const lamps = $('.lamps', play.node.combo);
      bump(lamps, 1.3, 320);
      if (play.calmed || e.red) return; // saying it once a fight is enough, and on a red light it isn't the crown's doing
      play.calmed = true;
      const [x, y] = middle(lamps);
      play.fx.label(x - 8, y + 20, 'Steady!', { size: 20, colors: ['#fff', '#e2c8ff', '#b98bff'], life: 0.9, rise: -8 });
      nudge(play, 'brink');
      sound.shield(0);
    });
  },

  /** A block that fits nowhere shrinks until it does. */
  squeeze(play, e) {
    play.step(280, (fast) => {
      if (fast) return;
      const [x, y] = play.slotCenter(e.slot);
      play.fx.ring(x, y, 60, 8, { width: 11, color: '#c79bff', life: 0.34 });
      sound.back();
      buzz.go([20, 30, 20]);
    });
    play.step(460, (fast) => {
      const { view: v, fx } = play;
      v.tray[e.slot] = { ...e.piece };
      v.born[e.slot] = fast ? 0 : performance.now();
      if (fast) return;
      const [x, y] = play.slotCenter(e.slot);
      fx.stars(x, y, 9, { power: 1, colors: ['#fff', '#e2c8ff', '#b98bff'] });
      fx.label(x, y - 46, 'Shrunk to fit!', { size: 25, colors: ['#fff', '#e2c8ff', '#b98bff'], life: 1.3, rise: 10 });
      nudge(play, 'brink');
      sound.grow();
    });
  },

  /** The blocks of the tray get the color. */
  dye(play, e) {
    play.step(420, (fast) => {
      const { view: v, fx } = play;
      const was = v.tray;
      v.tray = e.tray.map((p) => p && { ...p });
      if (fast) return;
      const { lite, hi } = paintOf(e.c);
      v.tray.forEach((p, k) => {
        if (!p || (was[k]?.c === p.c)) return;
        const [x, y] = play.slotCenter(k);
        v.born[k] = performance.now() + k * 60;
        fx.ring(x, y, 10, 54, { width: 11, color: lite, wait: k * 60 });
        fx.stars(x, y, 12, { power: 1.1, size: 15, colors: [hi, lite, '#fff'], wait: k * 60 });
      });
      nudge(play, 'paint');
      sound.splash();
      buzz.go(16);
    });
  },
};
