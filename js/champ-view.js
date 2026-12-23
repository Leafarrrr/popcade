// The champions on the screen. Their rules are in engine.js: this file draws what a champion has on the
// board (guards, a cage, a sleeping cat…), warns about its next move a tray ahead, and puts on a show
// whenever it does something. Every show can be skipped: a step that runs `fast` only sets the picture.
// The props are painted (img/props, see prop() in art.js); each keeps its old drawing for while it loads.
import * as E from './engine.js';
import { CHAMP, MOVES, RAGES } from './champs.js';
import { FONT, INK, PAINT, blockCanvas, heart, prop, sparkle } from './art.js';
import { BLUE, BOSS, BOSSES, POWER, PATTERN, RED, TOKEN, TOKENS, tokenOfMove } from './content.js';
import { calm, clamp, coinArt, out, rnd } from './fx.js';
import { sticker, stickerImage, tokenArt } from './icons.js';
import { buzz, sound } from './sound.js';
import { TILE } from './tiles.js';
import { $, bump, middle, move, openSheet } from './ui.js';
import * as arena from './arena.js';
import * as music from './music.js';

const TAU = Math.PI * 2;
/** The color of each move: the color of the token that brings it. */
const TOKEN_HUE = { white: '#ffffff', green: '#30c552', purple: '#a34ffc', black: '#252c58', gold: '#ffc41c' };
export const HUE = Array.from({ length: 7 }, (_, k) => TOKEN_HUE[TOKENS[tokenOfMove(k) - 1].id]);
const CREAM = '#fff6e8';
const SKIN = '#ffd7b0';

/**
 * Draws the painted prop `id` `h` tall, its point (ax, ay), in fractions of the picture, on (x, y); `flip`
 * mirrors it. False while the picture is still loading: the old drawing stands in for it then.
 */
function paintProp(g, id, x, y, h, ax = 0.5, ay = 0.5, flip = false) {
  const img = prop(id);
  if (!img) return false;
  const w = (h * img.naturalWidth) / img.naturalHeight;
  if (!flip) {
    g.drawImage(img, x - ax * w, y - ay * h, w, h);
    return true;
  }
  g.save();
  g.translate(x, y);
  g.scale(-1, 1);
  g.drawImage(img, -ax * w, -ay * h, w, h);
  g.restore();
  return true;
}

// ================================================================ what the screen keeps

/** The champion of the level on screen, as the rules have it. */
const rules = (play) => play.run?.level?.champ || null;
const knows = (v, m) => !!v && v.moves.includes(m);

/** The parts of a champion the screen draws, copied from the rules. */
function look(run, c) {
  return {
    guards: [...c.guards], cage: c.cage && { ...c.cage }, nap: c.nap, stretch: c.stretch && { ...c.stretch },
    red: [...c.red], yellow: E.champYellow(run), door: !!c.door, way: c.way, nextWay: c.nextWay, held: [...c.held],
    beat: c.beat, turn: c.turn, ban: c.ban?.pattern || null, plan: c.plan.map((a) => ({ ...a })), rage: c.rage,
    done: c.done, spun: c.spun.map((s) => s.id), toll: E.tollNow(run).length > 0,
  };
}

/** The play screen shows a level: is there a champion in it? */
export function enter(play) {
  const { run } = play;
  const c = rules(play);
  const bar = play.node.bossbar;
  bar.classList.remove('champ', 'rage');
  for (const name of ['data-champ', 'role', 'aria-label']) bar.removeAttribute(name);
  if (!c) {
    play.cv = null;
    // The last fight on Gold starts with the champion's music, until someone else takes it.
    if (run.round === 2 && run.boss?.champ && run.boss.demo > 0 && run.phase === 'ready') return;
    // In the middle of his fight it is his song, going on from where it was.
    if (E.hasQuirk(run, 'his') && run.phase === 'play' && !run.level.hit) music.play('demo', { again: true }); else music.stop();
    arena.show(null);
    return;
  }
  play.cv = {
    id: c.id, moves: [...c.moves], ...look(run, c),
    drop: new Map(), walk: new Map(), steps: [], fly: [], shouted: {},
    cageT0: 0, napT0: 0, napFrom: null, stretchT0: 0, doorT0: 0, turnT0: 0, stopT0: 0,
  };
  bar.classList.add('champ');
  bar.dataset.champ = c.id;
  bar.classList.toggle('rage', c.rage && !c.done);
  paintWhole(play);
  arena.show(c.id, { rage: c.rage && !c.done });
  if (c.done || run.phase === 'over' || run.phase === 'victory') music.stop();
  else music.play(c.id, { rage: c.rage, again: run.phase === 'play' });
}

/** Another screen takes over: the music fades, the arena goes. Entering a level again picks them back up. */
export function quiet(play) {
  const node = $('.shout', play.node.bossbar);
  if (node) { clearTimeout(node.timer); node.classList.remove('on'); }
  music.stop();
  arena.show(null);
}

/** After a move has been shown: the screen catches up with the rules. */
export function sync(play) {
  const c = rules(play);
  const v = play.cv;
  if (!c || !v) return;
  Object.assign(v, look(play.run, c));
  paintBar(play);
  // The last 30 seconds: the music climbs a key and the arena hurries.
  const end = !c.done && play.run.phase === 'play' && E.lastStretch(play.run);
  music.last(end);
  arena.last(end);
}

// ================================================================ the boss bar

/** The bar above the board: the champion, what it does now, and a pip for each of its moves. */
function paintWhole(play) {
  const v = play.cv;
  const def = CHAMP[v.id];
  const bar = play.node.bossbar;
  bar.hidden = false;
  bar.setAttribute('role', 'button');
  bar.setAttribute('aria-label', `${def.name}: tap to see the moves`);
  const pips = def.moves.map((m, k) => `<i class="${k < v.moves.length ? 'on' : ''}" style="--tok:${HUE[k]}"></i>`).join('');
  bar.innerHTML = `${sticker(v.id)}<span class="who"><b>${def.name}</b><small class="now"></small></span><span class="toks" aria-hidden="true">${pips}</span><q class="shout"></q>`;
  if (v.done) {
    bar.classList.add('bested');
    $('.who', bar).innerHTML = `<b>${def.name}</b><q>${def.bye}</q>`;
    play.popped = true;
  }
  paintBar(play);
}

function paintBar(play) {
  const v = play.cv;
  const now = $('.now', play.node.bossbar);
  if (v && now) now.textContent = status(play);
}

/** One line: what the champion is doing to the player now, and what it will do next tray. */
function status(play) {
  const v = play.cv;
  if (v.done) return '';
  const bits = [];
  if (v.ban) bits.push(`${PATTERN[v.ban].name} scores ×0`);
  if (knows(v, 'turns')) bits.push(v.turn === 'spark' ? 'Spark’s turn: blue scores 0' : 'Splash’s turn: red scores 0');
  if (knows(v, 'heartbeat') && !v.beat) bits.push('Between beats: ×½');
  if (v.way) bits.push(v.way === 'rows' ? 'Only columns clear' : 'Only rows clear');
  if (v.door) bits.push('Door shut');
  if (v.spun.length) bits.push(v.spun.map((id) => BOSS[id].name).join(' + '));
  const next = [...new Set(v.plan.map((a) => MOVES[a.m].name))];
  if (next.length) bits.push(`Next tray: ${next.join(', ')}`);
  return bits.join(' · ') || 'Tap to see the moves';
}

/** Tapping the bar shows every move: the ones in this fight, and the ones the next tokens bring. */
export function wire(play) {
  play.node.bossbar.addEventListener('click', () => {
    if (!play.cv || play.drag || !play.run) return;
    sound.tap();
    play.finish?.();
    showMoves(play.run);
  });
}

export function showMoves(run) {
  const def = CHAMP[run.boss.id];
  const have = E.champMoves(run).length;
  const rows = def.moves.map((m, k) => {
    const on = k < have;
    const n = tokenOfMove(k);
    return `<li class="${on ? 'on' : 'off'}">${tokenArt(n)}<div><b>${on ? MOVES[m].name : '???'}</b><span>${on ? MOVES[m].text : `Comes with the ${TOKENS[n - 1].name}.`}</span></div></li>`;
  }).join('');
  openSheet(def.name, `<ol class="movelist ${def.id}">${rows}</ol>`, { onDismiss: () => {}, cls: 'movesheet' });
}

/**
 * The moves on the boss screen before the fight, in the champion's own style, with the newest spelled out: the
 * ones the run's token brings (two with each token after the White), or with the Gold Token, which brings none, the last.
 */
export function introMoves(run) {
  const def = CHAMP[run.boss.id];
  const have = E.champMoves(run);
  const fresh = have.filter((m, k) => k > 0 && tokenOfMove(k) === run.difficulty);
  const told = fresh.length ? fresh : have.slice(-1);
  const list = have.map((m, k) => `<li class="${told.includes(m) ? 'new' : ''}" style="--tok:${HUE[k]};--i:${k}">${MOVES[m].name}</li>`).join('');
  return `<div class="moves ${def.id}"><ol>${list}</ol>${told.map((m) => `<p><b>${fresh.length ? 'New! ' : ''}${MOVES[m].name}:</b> ${MOVES[m].text}</p>`).join('')}</div>`;
}
/** Just the names, for the card of the stage. */
export const moveNames = (run) => E.champMoves(run).map((m) => MOVES[m].name).join(' · ');

// ================================================================ words

const VOICE = { mochi: () => sound.meow() };
/** The champion shouts the words of a move. Moves that come back often only shout every few trays. */
function shout(play, m, force = false) {
  const v = play.cv;
  if (!v || !MOVES[m]) return;
  const t = play.run.level.trayNo;
  if (!force && v.shouted[m] != null && t - v.shouted[m] < 3) return;
  v.shouted[m] = t;
  say(play, MOVES[m].shout);
}

export function say(play, text, { whisper = false, ms = 1800 } = {}) {
  const node = $('.shout', play.node.bossbar);
  if (!node || !text) return;
  node.textContent = text;
  node.classList.toggle('whisper', whisper);
  node.classList.remove('on');
  void node.offsetWidth; // start the pop again
  node.classList.add('on');
  clearTimeout(node.timer);
  node.timer = setTimeout(() => node.classList.remove('on'), ms);
  if (whisper) return;
  bump($('.sticker', play.node.bossbar), 1.25, 320);
  const v = play.cv;
  (VOICE[v?.id] || (() => sound.babble(text.split(' ').length)))();
}

// ================================================================ playing back the rules

export function on(play, e) {
  // The arena joins in when the move is shown, not when it is read.
  if (play.cv) play.step(0, (fast) => { if (!fast) arena.cue(e.t, e); });
  H[e.t]?.(play, e);
}

const now = () => performance.now();
/** A point on the board in page coordinates, for effects that fly on or off it. Fractions of a square are fine. */
function page(play, r, c) {
  const box = play.node.board.getBoundingClientRect();
  const frame = play.pad / play.dpr;
  return [box.left + frame + c * play.css, box.top + frame + r * play.css];
}
const pageOf = (play, i) => page(play, E.rowOf(i) + 0.5, E.colOf(i) + 0.5);

const H = {
  champStart(play) {
    play.step(0, (fast) => { if (!fast) bump($('.sticker', play.node.bossbar), 1.3, 360); });
  },

  champWarn(play, e) {
    play.step(0, (fast) => {
      const v = play.cv;
      if (!v) return;
      const old = new Set(v.plan.map((a) => `${a.m}@${a.at}`));
      v.plan = e.plan;
      v.yellow = e.yellow;
      paintBar(play);
      if (!fast && e.plan.some((a) => !old.has(`${a.m}@${a.at}`))) bump($('.now', play.node.bossbar), 1.08, 260);
    });
  },

  champSay(play, e) {
    play.step(e.move === 'wreck' ? 500 : 320, (fast) => {
      if (fast) return;
      shout(play, e.move, true);
      if (e.move === 'wreck') sound.crane();
    });
  },

  champCut(play, e) {
    play.step(520, (fast) => {
      play.setEq(e.points, e.boost, undefined, 0.4);
      play.setCall(e.name, `${e.text} Boost`);
      if (fast) return;
      const [x, y] = middle(play.node.eq);
      const decree = e.name === 'Royal Decree';
      play.fx.label(x, y - 36, `${e.name} ${e.text}`, { size: 24, colors: decree ? ['#f3e1ff', '#a34ffc'] : ['#ffe0ee', '#ff4fa3'], life: 1.1 });
      bump(play.node.eq, 0.9, 300);
      sound.deny();
    });
  },

  champRage(play) {
    play.step(1300, (fast) => {
      const v = play.cv;
      if (!v) return;
      v.rage = true;
      play.node.bossbar.classList.add('rage');
      arena.rage(true);
      music.rage(true);
      if (fast) return;
      const m = CHAMP[v.id].moves.find((x) => RAGES.has(x));
      const [x, y] = play.center();
      play.fx.boom(x, y, MOVES[m].shout, { sub: MOVES[m].name, color: '#fb3b50', lite: '#ffb3a6', size: Math.min(52, innerWidth / 7.4), life: 1.6 });
      play.fx.flash(0.3);
      play.punch(8);
      shout(play, m, true);
      sound.rage();
      buzz.go([60, 40, 90]);
    });
  },

  champStop(play) {
    play.step(0, (fast) => {
      const v = play.cv;
      if (!v) return;
      if (!fast) scatter(play);
      Object.assign(v, { done: true, stopT0: fast ? 0 : now(), guards: [], cage: null, nap: null, stretch: null, red: [], yellow: [], door: false, way: null, nextWay: null, held: [], ban: null, plan: [], spun: [], toll: false });
      play.node.bossbar.classList.remove('rage');
      play.paintShelf();
      paintBar(play);
      arena.rage(false);
      music.win();
    });
  },

  // ---- The Block King

  champBan(play, e) {
    play.step(e.pattern ? 950 : 0, (fast) => {
      const v = play.cv;
      if (!v) return;
      v.ban = e.pattern;
      paintBar(play);
      if (fast || !e.pattern) return;
      shout(play, 'decree', true);
      const [x, y] = play.center();
      play.fx.boom(x, y, `${PATTERN[e.pattern].name} banned!`, { sub: 'It scores ×0 this tray', color: '#a34ffc', lite: '#ffe14a', size: Math.min(44, innerWidth / 8.6), life: 1.45 });
      sound.fanfare();
      buzz.go([20, 30, 20]);
    });
  },

  champGuards(play, e) {
    play.step(e.fresh ? 1150 : 760, (fast) => {
      const v = play.cv;
      if (!v) return;
      const t = now();
      if (e.fresh) {
        if (!fast) e.fresh.forEach((i, k) => parachute(play, i, k * 170));
        if (!fast && !v.guards.length) shout(play, 'guards', true); // at half the goal the rage already said it
      } else if (!fast) {
        e.cells.forEach((to, k) => {
          const from = e.from[k];
          if (from === to) return;
          v.walk.set(to, { from, t0: t + k * 90 });
          prints(v, from, to, t + k * 90);
        });
        sound.stomp(4);
        shout(play, 'guards');
      }
      v.guards = [...e.cells];
    });
  },

  champCage(play, e) {
    play.step(950, (fast) => {
      const v = play.cv;
      if (!v) return;
      const node = play.tileNode(e.uid);
      const from = node && middle(node);
      v.cage = { at: e.at, uid: e.uid };
      v.cageT0 = fast ? 0 : now() + 380;
      play.paintShelf();
      if (fast) return;
      shout(play, 'confiscate', true);
      const tile = play.run.tiles.find((t) => t.uid === e.uid);
      if (from && tile) play.fx.orb(from[0], from[1], ...pageOf(play, e.at), { art: stickerImage(tile.id), size: 34, life: 0.42 });
      setTimeout(() => { if (!play.root.hidden) { sound.clang(); play.punch(3); } }, 560);
    });
  },

  champFree(play, e) {
    play.step(750, (fast) => {
      const v = play.cv;
      if (!v) return;
      v.cage = null;
      play.paintShelf();
      if (fast) return;
      const [x, y] = pageOf(play, e.at);
      play.fx.cubes(x, y, play.css, -1, 10, 1.3);
      play.fx.ring(x, y, 8, 70, { width: 10, color: '#ffe14a' });
      play.fx.label(x, y - 34, 'Freed!', { size: 28, colors: ['#ffffff', '#ffe14a'], life: 1 });
      const tile = play.run.tiles.find((t) => t.uid === e.uid);
      const node = play.tileNode(e.uid);
      if (tile && node) play.fx.orb(x, y, ...middle(node), { art: stickerImage(tile.id), size: 34, life: 0.5, done: () => bump(node, 1.3, 300) });
      sound.clang();
      sound.level(2);
      buzz.go([20, 20, 40]);
    });
  },

  champHail(play, e) {
    play.step(1100, (fast) => {
      play.paintShelf();
      if (fast) return;
      shout(play, 'allhail', true);
      const [x, y] = play.center();
      play.fx.boom(x, y, 'All hail!', { sub: e.freed ? 'Every crown bows, but the one you freed' : 'Every crown bows to the King', color: '#ffc41c', lite: '#fff6a8', size: Math.min(56, innerWidth / 7), life: 1.6 });
      for (const uid of e.uids) move(play.tileNode(uid), [{ transform: 'none' }, { transform: 'translateY(5px) rotate(-18deg) scale(.86)', offset: 0.5 }, { transform: 'none' }], { duration: 700, easing: 'ease-in-out' });
      sound.fanfare();
      play.punch(5);
    });
  },

  champBow(play, e) {
    play.step(420, (fast) => {
      if (fast) return;
      const t = now();
      for (const slot of e.slots) play.view.born[slot] = t - 60;
      shout(play, 'bow', true);
      sound.swap();
    });
  },

  // ---- Rivet

  champRise(play, e) {
    play.step(650, (fast) => {
      const { view } = play;
      const v = play.cv;
      if (!fast) for (const i of e.lost) { const [x, y] = pageOf(play, i); play.fx.cubes(x, y - play.css * 0.4, play.css, view.board[i]?.c ?? -1, 6, 1.2); }
      view.board = e.board.map((cell) => (cell ? { ...cell } : null));
      view.cat = e.cat;
      view.x = e.x ?? -1;
      if (fast) return;
      for (const i of play.map.cells) if (view.board[i]) play.start('shift', i, 480, { dy: 1, cell: view.board[i] });
      shout(play, e.m, e.m === 'topping');
      sound.crane();
      setTimeout(() => sound.thud(), 300);
      play.punch(e.m === 'topping' ? 7 : 4);
      buzz.go([30, 30, 50]);
    });
  },

  champHook(play, e) {
    play.step(560, (fast) => {
      const v = play.cv;
      if (fast || !v) return;
      v.fly.push({ kind: 'hook', col: e.col, t0: now(), dur: 1250 });
      shout(play, 'girder');
      sound.crane();
    });
  },

  champCoffee(play, e) {
    play.step(e.on ? 800 : 650, (fast) => {
      play.paintShelf();
      if (fast) return;
      const node = e.uid && play.tileNode(e.uid);
      const [x, y] = node ? middle(node) : play.center();
      if (e.on) {
        shout(play, 'coffee', true);
        // He hands it a coffee.
        const cup = prop('coffee');
        const boss = $('.sticker', play.node.bossbar);
        if (cup && boss) play.fx.orb(...middle(boss), x, y, { art: cup, size: 28, life: 0.5 });
        const what = e.power ? POWER[e.power]?.name : TILE[play.run.tiles.find((t) => t.uid === e.uid)?.id]?.name;
        if (what) play.fx.label(x, y - 30, `${what}: on a break`, { size: 20, colors: ['#fff3e0', '#c98a4b'], life: 1.4 });
        sound.grow();
      } else {
        play.fx.label(x, y - 30, 'Back to work!', { size: 24, colors: ['#ffffff', '#b8ff9a'], life: 1.1 });
        play.fx.stars(x, y, 10, { power: 1.1 });
        sound.level(1);
      }
    });
  },

  // ---- Sprinkles

  champEat(play, e) {
    const ms = { nibble: 620, bite: 1000, ball: 1000, paw: 460 }[e.how] || 520;
    play.step(ms, (fast) => {
      const { view } = play;
      const v = play.cv;
      if (!fast && v) {
        const t = now();
        const row = E.rowOf(e.cells[0]);
        const w = play.map.w;
        if (e.how === 'ball') v.fly.push({ kind: 'ball', row, t0: t, dur: 950 });
        else v.fly.push({ kind: e.how, cells: e.cells, t0: t, dur: e.how === 'bite' ? 800 : 600 });
        e.cells.forEach((i, n) => {
          const cell = view.board[i];
          if (!cell) return;
          // The ball knocks out each square as it reaches it.
          const wait = e.how === 'ball' ? 950 * ((E.colOf(i) + 1.5) / (w + 3)) : e.how === 'bite' ? 330 + n * 12 : 160 + n * 60;
          play.start(e.how === 'ball' ? 'fall' : 'pop', i, 520, { wait, cell });
          setTimeout(() => { if (!play.root.hidden) play.fx.cubes(...pageOf(play, i), play.css, cell.c, 4, e.how === 'ball' ? 1.6 : 0.9); }, wait);
        });
        ({ nibble: () => { shout(play, v.rage ? 'sugarrush' : 'nibble'); sound.chomp(2); },
          bite: () => { shout(play, 'bigbite', true); setTimeout(() => { sound.chomp(4); play.punch(8); }, 330); },
          ball: () => { sound.crane(); setTimeout(() => { sound.smash(); play.punch(9); buzz.go([60, 30, 60]); }, 420); },
          paw: () => { shout(play, 'donttouch'); sound.swat(); } })[e.how]?.();
      }
      for (const i of e.cells) view.board[i] = null;
    });
  },

  champDoor(play, e) {
    play.step(e.shut ? 700 : 300, (fast) => {
      const v = play.cv;
      if (!v) return;
      v.door = e.shut;
      v.doorT0 = fast ? 0 : now();
      paintBar(play);
      if (fast) return;
      if (e.shut) { shout(play, 'door', true); sound.slam(0.6); play.punch(3); } else sound.creak();
    });
  },

  champSteal(play, e) {
    play.step(700, (fast) => {
      const v = play.cv;
      const node = $(`[data-booster="${e.i}"]`, play.node.shelf);
      const from = node && middle(node);
      play.paintShelf();
      if (fast || !v) return;
      if (e.why === 'stash') {
        shout(play, 'stash', true);
        const hole = E.zonesOf(play.map).hole;
        if (from && hole) play.fx.orb(from[0], from[1], ...page(play, hole.r + hole.h * 0.7, hole.c + hole.w / 2), { art: stickerImage(e.id), size: 30, life: 0.55 });
        sound.chomp(1);
      } else {
        shout(play, 'iffits', true);
        sound.meow();
      }
    });
  },

  champGiveBack(play, e) {
    play.step(520, (fast) => {
      play.paintShelf();
      if (fast) return;
      const nodes = play.node.shelf.querySelectorAll('[data-booster]');
      const node = nodes[nodes.length - 1];
      if (!node) return;
      const [x, y] = middle(node);
      const hole = e.why === 'stash' && E.zonesOf(play.map).hole;
      if (hole) play.fx.orb(...page(play, hole.r + hole.h * 0.7, hole.c + hole.w / 2), x, y, { art: stickerImage(e.id), size: 30, life: 0.5 });
      play.fx.label(x, y - 30, 'Got it back!', { size: 20, colors: ['#ffffff', '#b8ff9a'], life: 1 });
      bump(node, 1.3, 320);
      sound.coin();
    });
  },

  // ---- Sweetheart

  champBeat(play, e) {
    play.step(0, (fast) => {
      const v = play.cv;
      if (!v) return;
      const was = v.beat;
      v.beat = e.beat;
      paintBar(play);
      if (fast) return;
      if (e.beat) sound.heart();
      if (e.beat !== was) {
        const [x, y] = play.center();
        play.fx.label(x, y - play.css * 2, e.beat ? 'Ba-dum!' : 'Between beats: ×½', { size: 24, colors: e.beat ? ['#ffe0ee', '#ff4fa3'] : ['#eef1f8', '#9aa3bd'], life: 1 });
      }
    });
  },

  champHold(play, e) {
    play.step(e.freed ? 420 : e.slots.length ? 650 : 0, (fast) => {
      const v = play.cv;
      if (!v) return;
      v.held = [...e.slots];
      if (fast) return;
      if (e.freed?.length) {
        for (const s of e.freed) {
          const [x, y] = play.slotCenter(s);
          play.fx.stars(x, y, 10, { power: 1.1, colors: ['#ff6fb5', '#ffd1e8', '#ffffff'], size: 15 });
          play.fx.label(x, y - 36, 'Free!', { size: 22, colors: ['#ffffff', '#ffb3d9'], life: 0.9 });
        }
        sound.level(1);
      } else if (e.slots.length) {
        shout(play, e.m || 'holdhand', true);
        for (const s of e.slots) play.fx.ring(...play.slotCenter(s), 6, 46, { width: 8, color: '#ff6fb5' });
        sound.heart();
      }
    });
  },

  champLove(play, e) {
    play.step(e.on ? 750 : 0, (fast) => {
      play.paintShelf();
      if (fast || !e.on) return;
      shout(play, 'bemine', true);
      const letter = prop('valentine');
      const boss = $('.sticker', play.node.bossbar);
      for (const uid of e.uids) {
        const node = play.tileNode(uid);
        if (!node) continue;
        const [x, y] = middle(node);
        if (letter && boss) play.fx.orb(...middle(boss), x, y, { art: letter, size: 32, life: 0.55 });
        play.fx.stars(x, y, 12, { power: 1.2, colors: ['#ff4fa3', '#ff9ad2', '#ffffff'], size: 16 });
        move(node, [{ transform: 'none' }, { transform: 'scale(1.3) rotate(-10deg)' }, { transform: 'none' }], { duration: 420 });
      }
      sound.level(3);
    });
  },

  // ---- Stoplight

  champLights(play, e) {
    play.step(e.red.length === 4 ? 950 : 260, (fast) => {
      const v = play.cv;
      if (!v) return;
      v.red = [...e.red];
      v.yellow = [...e.yellow];
      paintBar(play);
      if (fast) return;
      sound.ding();
      if (e.red.length === 4) {
        shout(play, 'gridlock', true);
        play.fx.boom(...play.center(), 'Gridlock!', { sub: 'Only the middle is open', color: '#fb3b50', lite: '#ffd23a', size: Math.min(54, innerWidth / 7), life: 1.5 });
        play.punch(5);
      } else shout(play, 'redlight');
    });
  },

  champTraffic(play, e) {
    play.step(850, (fast) => {
      const { view } = play;
      const v = play.cv;
      const across = E.rowOf(e.cells[0]) === E.rowOf(e.cells[1]);
      const lost = e.lost >= 0 ? view.board[e.lost] : null;
      e.cells.forEach((i, k) => { view.board[i] = e.board[k] ? { ...e.board[k] } : null; });
      if (fast || !v) return;
      for (const i of e.cells) if (view.board[i]) play.start('shift', i, 380, { dx: across ? -e.dir : 0, dy: across ? 0 : -e.dir, wait: 200, cell: view.board[i] });
      if (lost) {
        const [x, y] = pageOf(play, e.lost);
        setTimeout(() => { if (!play.root.hidden) play.fx.cubes(x + (across ? e.dir * play.css : 0), y + (across ? 0 : e.dir * play.css), play.css, lost.c, 9, 1.4); }, 380);
      }
      v.fly.push({ kind: 'car', cells: e.cells, dir: e.dir, across, t0: now(), dur: 850, paint: Math.floor(rnd(0, 5)) });
      shout(play, 'traffic');
      sound.honk();
    });
  },

  champOneWay(play, e) {
    play.step(e.next ? 520 : 0, (fast) => {
      const v = play.cv;
      if (!v) return;
      v.way = e.no;
      v.nextWay = e.next;
      paintBar(play);
      if (fast || !e.next) return;
      shout(play, 'oneway');
      const [x, y] = play.center();
      play.fx.label(x, y - play.css * 1.5, `Next tray: only ${e.next === 'rows' ? 'columns' : 'rows'}`, { size: 22, colors: ['#ffffff', '#8fd0ff'], life: 1.3 });
      sound.ding();
    });
  },

  champToll(play, e) {
    play.step(440, (fast) => {
      play.setCoins(e.coins);
      if (fast) return;
      const [x, y] = middle(play.node.coins);
      const [tx, ty] = pageOf(play, e.cells?.[0] ?? E.zonesOf(play.map).middle.values().next().value);
      play.fx.orb(x, y, tx, ty, { art: coinArt(), size: 24, life: 0.45 });
      play.fx.label(tx, ty - 30, 'Toll: −1 coin', { size: 20, colors: ['#fff6b0', '#ffc41c'], life: 1 });
      shout(play, 'toll');
      sound.coin();
    });
  },

  // ---- Spark & Splash

  champTurn(play, e) {
    play.step(e.tattle ? 850 : 320, (fast) => {
      const v = play.cv;
      if (!v) return;
      v.turn = e.turn;
      v.turnT0 = fast ? 0 : now();
      paintBar(play);
      play.paintShelf();
      if (fast) return;
      const spark = e.turn === 'spark';
      const [x, y] = play.center();
      play.fx.label(x, y - play.css * 2.2, `${spark ? 'Spark' : 'Splash'}’s turn!`, { size: 26, colors: spark ? ['#ffe0dc', '#fb3b50'] : ['#dff4ff', '#1eb2ff'], life: 1 });
      if (spark) sound.zap(); else sound.splash();
      if (e.tattle) shout(play, 'tattle', true);
    });
  },

  champKeep(play, e) {
    play.step(520, (fast) => {
      play.paintShelf();
      if (fast) return;
      shout(play, 'finders', true);
      for (const uid of [e.spark, e.splash]) bump(play.tileNode(uid), 1.35, 360);
    });
  },

  champPaint(play, e) {
    play.step(e.all ? 1050 : 700, (fast) => {
      const { view } = play;
      const t = now();
      e.cells.forEach((i, n) => {
        if (!view.board[i]) return;
        view.board[i] = { ...view.board[i], c: e.colors[n] };
        if (!fast) play.start('jelly', i, 560, { wait: n * (e.all ? 14 : 70) });
      });
      if (e.slots) for (const s of e.slots) view.born[s] = fast ? 0 : t + 120;
      if (fast) return;
      e.cells.forEach((i, n) => setTimeout(() => {
        if (!play.root.hidden) play.fx.stars(...pageOf(play, i), 5, { power: 0.8, size: 12, colors: [PAINT[e.colors[n]].lite, PAINT[e.colors[n]].base, '#ffffff'] });
      }, n * (e.all ? 14 : 70)));
      shout(play, e.all ? 'switcheroo' : play.cv?.rage ? 'teamup' : 'paintfight', e.all);
      sound.splash();
      sound.zap();
      if (e.all) {
        play.fx.boom(...play.center(), 'Switcheroo!', { sub: 'Red is blue and blue is red', color: '#a34ffc', lite: '#ffb3d9', size: Math.min(52, innerWidth / 7.4), life: 1.5 });
        play.punch(6);
      }
    });
  },

  // ---- Mochi

  champSwat(play, e) {
    play.step(620, (fast) => {
      const { view } = play;
      const id = view.tray[e.slot];
      view.tray[e.slot] = null;
      if (fast) return;
      const piece = id != null && E.pieceOf(play.run, id);
      const [x, y] = play.slotCenter(e.slot);
      if (piece) fling(play, piece, x, y);
      paw(play, x, y);
      shout(play, play.cv?.rage ? 'zoomies' : 'knock');
      sound.swat();
      buzz.go(25);
    });
  },

  champNap(play, e) {
    play.step(e.from == null ? 850 : 950, (fast) => {
      const v = play.cv;
      if (!v) return;
      v.napFrom = e.from;
      v.nap = e.at;
      v.napT0 = fast ? 0 : now();
      if (fast) return;
      shout(play, e.from != null && v.rage ? 'zoomies' : 'catnap');
      setTimeout(() => { if (!play.root.hidden) { sound.thud(); play.punch(2); } }, e.from == null ? 420 : 620);
    });
  },

  champStretch(play, e) {
    play.step(950, (fast) => {
      const v = play.cv;
      if (!v) return;
      v.stretch = { row: e.row, col: e.col };
      v.stretchT0 = fast ? 0 : now();
      if (fast) return;
      shout(play, 'stretch', true);
      sound.meow();
      play.punch(3);
    });
  },

  // ---- Bandit

  champSpin(play, e) {
    const f = play.run.level;
    // On the last tray the reels spin after every block: a quicker show.
    const wild = E.lastStretch(play.run) && knows(play.cv, 'spintowin');
    play.step(e.tricks.length ? (wild ? 800 : 1250) : 0, (fast) => {
      const v = play.cv;
      if (!v) return;
      if (e.gone) v.spun = v.spun.filter((id) => !e.gone.includes(id));
      for (const id of e.tricks) if (!v.spun.includes(id)) v.spun.push(id);
      paintBar(play);
      if (fast || !e.tricks.length) return;
      reels(play, e.tricks, wild ? 0.8 : 1.25);
      if (v.shouted.hotstreak !== f.trayNo) shout(play, wild ? 'spintowin' : v.rage && knows(v, 'loaded') ? 'loaded' : 'spin');
      sound.reel(wild ? 7 : 12);
    });
  },

  champCash(play, e) {
    play.step(850, (fast) => {
      play.setCoins(e.left);
      play.view.swaps = e.swaps;
      play.paintHud();
      if (fast) return;
      shout(play, 'cashout', true);
      const [x, y] = middle(play.node.coins);
      const [tx, ty] = middle($('.sticker', play.node.bossbar) || play.node.bossbar);
      for (let k = 0; k < e.coins; k++) play.fx.orb(x, y, tx, ty, { art: coinArt(), size: 24, life: 0.5, wait: k * 90 });
      play.fx.label(x, y + 30, e.coins ? `−${e.coins} coin${e.coins > 1 ? 's' : ''}` : e.swap ? '−1 swap' : 'Nothing to take!', { size: 22, colors: ['#fff6b0', '#ffc41c'], rise: -16, life: 1 });
      sound.cash();
    });
  },

  champCoins(play) {
    play.step(250, (fast) => { if (!fast) { shout(play, 'leadcoins'); sound.cash(); } });
  },
};

// ================================================================ squares a champion puts on the board

/** Squares that fall in from the top rather than grow in place. */
export const falls = (e) => e.kind === 'girder' || e.skin === 'lead';

const SPROUT = {
  knight: { m: 'knighted', colors: ['#ffffff', '#ffe14a', '#c9d0e0'], noise: () => { sound.fanfare(); } },
  cement: { m: 'cement', colors: ['#d3cec4', '#ada79b'], noise: () => sound.thud() },
  sugar: { m: 'sugar', colors: ['#ffffff', '#9fe6ff', '#ffd1f3'], noise: () => sound.level(4) },
  candy: { m: 'candy', colors: ['#ff8cc1', '#ffe3f0', '#ffffff'], noise: () => sound.level(3) },
  cone: { m: 'roadblock', colors: ['#ff7d1f', '#ffffff'], noise: () => sound.thud() },
  fort: { m: 'fort', colors: ['#ec564e', '#1eb2ff', '#ffffff'], noise: () => sound.stomp(3) },
  fur: { m: 'hairballs', colors: ['#fff3df', '#e2bf92'], noise: () => sound.swat() },
  lead: { colors: ['#969db1', '#4c5266'], noise: () => setTimeout(() => sound.clang(), 380) },
  girder: { colors: ['#ff9469', '#f2592e'], noise: () => setTimeout(() => { sound.thud(); }, 380) },
  tear: { m: 'tears', colors: ['#dcf6ff', '#6cc6f0', '#ffffff'], noise: () => sound.splash() },
  crumb: { m: 'crumbs', colors: ['#f7c880', '#b97a30'], noise: () => sound.chomp(1) },
};
/** The show for a champion's squares landing. False if they are not a champion's. */
export function sprouted(play, e) {
  const look = SPROUT[e.skin || e.kind];
  if (!look) return false;
  if (look.m) shout(play, look.m);
  look.noise();
  const wait = falls(e) ? 380 : 0;
  setTimeout(() => {
    if (play.root.hidden) return;
    for (const i of e.cells) play.fx.stars(...pageOf(play, i), 7, { power: 0.9, size: 13, colors: look.colors });
    if (falls(e)) play.punch(3);
  }, wait);
  return true;
}

// ================================================================ shows on the effects layer

/** A guard floats down under a parachute and lands on his square. */
function parachute(play, i, wait) {
  const v = play.cv;
  const life = 1.05;
  const [tx, ty] = pageOf(play, i);
  const s = play.css;
  const x0 = tx + rnd(-70, 70);
  const y0 = -s * 1.4;
  v.drop.set(i, now() + wait + life * 1000);
  setTimeout(() => { if (!play.root.hidden) sound.chute(); }, wait);
  play.fx.add({
    life, wait,
    draw(g, t, p) {
      const k = 1 - (1 - p) ** 2;
      const x = x0 + (tx - x0) * k + Math.sin(p * 10) * 10 * (1 - p);
      const y = y0 + (ty - y0) * k;
      g.translate(x, y);
      g.rotate(Math.sin(p * 10 + 1) * 0.22 * (1 - p));
      if (p < 0.94) paintChute(g, s, 1 - clamp((p - 0.82) / 0.12, 0, 1));
      paintGuard(g, s * 0.92, 0, 0);
    },
    end() {
      if (play.root.hidden) return;
      play.fx.cubes(tx, ty + s * 0.35, s * 0.7, -1, 5, 0.6);
      sound.stomp(1);
      play.wake();
    },
  }, true);
}

/** Everything the champion had on the board runs, flies or hops away once the goal is reached. */
function scatter(play) {
  const v = play.cv;
  const s = play.css;
  for (const i of v.guards) toss(play, ...pageOf(play, i), (g) => paintGuard(g, s * 0.92, 0.5, 0, true));
  if (v.cage) {
    const [x, y] = pageOf(play, v.cage.at);
    play.fx.cubes(x, y, s, -1, 10, 1.4);
  }
  if (v.nap != null) {
    const [x, y] = page(play, E.rowOf(v.nap) + 1.5, E.colOf(v.nap) + 1.5);
    // He hops off awake: his own picture.
    const me = stickerImage('mochi');
    toss(play, x, y, (g) => { if (me.complete && me.naturalWidth) g.drawImage(me, -s * 1.1, -s * 1.1, s * 2.2, s * 2.2); else paintMochi(g, s, now(), true); }, 1.2);
    sound.meow();
  }
  if (v.guards.length) sound.stomp(3);
}

/** Something thrown up and off the screen, spinning. `paint` draws it around 0,0. */
function toss(play, x, y, paint, life = 0.9) {
  const [vx, vy, spin] = [rnd(-160, 160), rnd(-520, -380), rnd(-6, 6)];
  play.fx.add({
    life,
    draw(g, t) {
      g.translate(x + vx * t, y + vy * t + 900 * t * t);
      g.rotate(spin * t);
      paint(g, t);
    },
  }, true);
}

/** A block Mochi knocked off the tray, flying away. */
function fling(play, piece, x, y) {
  const art = blockCanvas(piece, play.traySize() / play.dpr * 3, 3);
  const size = parseFloat(art.style.width);
  const dir = Math.random() < 0.5 ? -1 : 1;
  play.fx.add({
    life: 0.8,
    draw(g, t) {
      g.translate(x + dir * 420 * t, y - 260 * t + 900 * t * t);
      g.rotate(dir * 7 * t);
      g.drawImage(art, -size / 2, -size / 2, size, size);
    },
  }, true);
}

/** Mochi's paw swiping across a spot. */
function paw(play, x, y) {
  const s = play.css;
  play.fx.add({
    life: 0.42,
    draw(g, t, p) {
      g.translate(x - s * 1.6 + s * 3.2 * out(p), y + s * 0.2 - Math.sin(p * Math.PI) * s * 0.6);
      g.rotate(-0.5 + p);
      g.globalAlpha = p > 0.75 ? (1 - p) / 0.25 : 1;
      swipe(g, s * 1.2);
    },
  }, true);
}

/** The window of the painted slot reel, in fractions of the picture: left, top, right, bottom. */
const REEL = [0.235, 0.195, 0.765, 0.805];
/** Bandit's reels: a window of spinning boss stickers that stops on the tricks it landed on. */
function reels(play, tricks, life) {
  const [x, y] = play.center();
  const s = Math.min(70, play.css * 1.9);
  const pool = BOSSES.map((b) => b.id);
  const n = tricks.length;
  play.fx.add({
    life,
    draw(g, t, p) {
      g.globalAlpha = p > 0.85 ? (1 - p) / 0.15 : 1;
      g.translate(x, y);
      const pop = p < 0.12 ? out(p / 0.12) : 1;
      g.scale(pop, pop);
      // Reel k's stickers, `size` across and `high` apart, around (cx, cy).
      const roll = (k, id, cx, cy, size, high) => {
        const stop = 0.45 + k * 0.12;
        if (p < stop) {
          // Still spinning: stickers fly by, slowing down.
          const turn = (t * (14 - 10 * (p / stop))) % 1;
          for (const [j, dy] of [[0, -1], [1, 0], [2, 1]]) {
            const img = stickerImage(pool[(Math.floor(t * 14) + j + k * 3) % pool.length]);
            if (img.complete && img.naturalWidth) g.drawImage(img, cx - size / 2, cy + (dy + turn) * high - size / 2, size, size);
          }
        } else {
          const land = clamp((p - stop) / 0.1, 0, 1);
          const img = stickerImage(id);
          const big = size * (1 + 0.25 * Math.sin(land * Math.PI));
          if (img.complete && img.naturalWidth) g.drawImage(img, cx - big / 2, cy - big / 2, big, big);
        }
      };
      const frame = prop('reel');
      if (frame) {
        // A painted slot window for each reel, lit with bulbs.
        const fh = s * 1.55;
        const fw = (fh * frame.naturalWidth) / frame.naturalHeight;
        const gap = s * 0.06;
        tricks.forEach((id, k) => {
          const cx = -(n * fw + (n - 1) * gap) / 2 + fw / 2 + k * (fw + gap);
          g.drawImage(frame, cx - fw / 2, -fh / 2, fw, fh);
          const [wx, wy, ww, wh] = [cx - fw / 2 + REEL[0] * fw, -fh / 2 + REEL[1] * fh, (REEL[2] - REEL[0]) * fw, (REEL[3] - REEL[1]) * fh];
          g.save();
          g.beginPath(); g.roundRect(wx, wy, ww, wh, ww * 0.14); g.clip();
          roll(k, id, cx, wy + wh / 2, Math.min(ww, wh) * 0.86, wh);
          g.restore();
        });
        return;
      }
      const w = s * n + 16 + (n - 1) * 8;
      g.fillStyle = INK;
      g.beginPath(); g.roundRect(-w / 2 - 6, -s / 2 - 12, w + 12, s + 24, 18); g.fill();
      g.fillStyle = '#ffc41c';
      g.beginPath(); g.roundRect(-w / 2 - 2, -s / 2 - 8, w + 4, s + 16, 15); g.fill();
      tricks.forEach((id, k) => {
        const cx = -w / 2 + 8 + s / 2 + k * (s + 8);
        g.save();
        g.beginPath(); g.roundRect(cx - s / 2, -s / 2, s, s, 10); g.fillStyle = '#fff'; g.fill(); g.clip();
        roll(k, id, cx, 0, s * 0.8, s);
        g.restore();
      });
    },
    end() {
      if (play.root.hidden) return;
      play.fx.boom(x, y, tricks.map((id) => BOSS[id].name).join(' + '), { sub: 'Tap the boss bar to read it', color: '#ffc41c', lite: '#fff6a8', size: Math.min(40, innerWidth / 9.5), life: 1.5 });
      sound.ding();
    },
  }, true);
  setTimeout(() => sound.ding(), 700);
}

/** Footprints left behind by a marching guard. */
function prints(v, from, to, t0) {
  const [r0, c0, r1, c1] = [E.rowOf(from), E.colOf(from), E.rowOf(to), E.colOf(to)];
  const n = Math.max(2, Math.round(Math.hypot(r1 - r0, c1 - c0) * 2));
  const a = Math.atan2(r1 - r0, c1 - c0);
  for (let k = 0; k < n; k++) {
    const q = k / n;
    v.steps.push({ r: r0 + 0.5 + (r1 - r0) * q, c: c0 + 0.5 + (c1 - c0) * q, a, side: k % 2, t0: t0 + q * 600 });
  }
  if (v.steps.length > 60) v.steps.splice(0, v.steps.length - 60);
}

// ================================================================ drawing on the board

/** While a champion is at work there is always something moving: draw every frame. */
export function live(play, t) {
  const v = play.cv;
  return !!v && (!v.done || v.fly.length > 0 || t < v.stopT0 + 900);
}

/** Under the squares: the color of the turn, red arms, the toll and the heart. */
export function drawUnder(play, g, t) {
  const v = play.cv;
  if (!v || v.done) return;
  const { cell: s, map } = play;
  const fill = (cells, color) => { g.fillStyle = color; for (const i of cells) g.fillRect(X(play, E.colOf(i)), Y(play, E.rowOf(i)), s, s); };
  if (knows(v, 'heartbeat')) paintBeat(play, g, t, v);
  if (knows(v, 'turns')) {
    const q = clamp((t - v.turnT0) / 420, 0, 1);
    g.globalAlpha = 0.16 * q;
    fill(map.cells, v.turn === 'spark' ? '#fb3b50' : '#1eb2ff');
    g.globalAlpha = 1;
  }
  if (v.red.length || v.yellow.length) {
    const z = E.zonesOf(map);
    for (const arm of v.red) { g.globalAlpha = 0.3; fill(z.arms[arm], '#ff2f4a'); hatch(play, g, z.arms[arm], 'rgba(120,0,20,.28)'); }
    const blink = 0.5 + 0.5 * Math.sin(t / 220);
    for (const arm of v.yellow.filter((a) => !v.red.includes(a))) { g.globalAlpha = 0.12 + 0.12 * blink; fill(z.arms[arm], '#ffd23a'); }
    g.globalAlpha = 1;
  }
  if (v.toll && play.run.coins < 1) {
    g.globalAlpha = 0.28;
    fill(E.zonesOf(map).middle, '#ff2f4a');
    hatch(play, g, [...E.zonesOf(map).middle], 'rgba(120,0,20,.25)');
    g.globalAlpha = 1;
  }
  if (v.door) {
    const z = E.zonesOf(map);
    const cells = [...z.jumps.rows.flatMap((n) => map.rows[n]), ...z.jumps.cols.flatMap((n) => map.cols[n])];
    g.globalAlpha = 0.16;
    fill(new Set(cells), '#8a4b2a');
    g.globalAlpha = 1;
  }
  if (v.stretch) {
    const cells = new Set([...map.rows[v.stretch.row], ...map.cols[v.stretch.col]]);
    g.globalAlpha = 0.2;
    fill(cells, '#ffb36b');
    g.globalAlpha = 1;
  }
}

/** Over the squares: everything the champion has on the board, its warnings, and its moves as they happen. */
export function drawOver(play, g, t) {
  const v = play.cv;
  if (!v) return;
  v.fly = v.fly.filter((f) => t < f.t0 + f.dur);
  v.steps = v.steps.filter((f) => t < f.t0 + 2200);
  g.save();
  if (play.map.id === 'donut') paintHole(play, g, t, v); // he lives there, beaten or not
  if (!v.done) {
    if (knows(v, 'turns')) dimOff(play, g, v);
    paintPlan(play, g, t, v);
    paintSteps(play, g, t, v);
    if (play.map.id === 'crossroads') paintRoads(play, g, t, v);
    for (const i of v.guards) paintGuardAt(play, g, t, v, i);
    if (v.cage) paintCage(play, g, t, v);
    if (v.stretch) paintStretch(play, g, t, v);
    if (v.nap != null) paintNap(play, g, t, v);
  }
  for (const f of v.fly) FLY[f.kind]?.(play, g, t, f);
  g.restore();
}

/** In the tray: hearts on the blocks Sweetheart is holding. */
export function drawTray(play, g, t) {
  const v = play.cv;
  if (!v || !v.held.length || v.done) return;
  const { width, height } = play.node.tray;
  const n = play.view.tray.length;
  if (!n) return;
  const slot = width / n;
  const r = Math.min(slot, height) * 0.2;
  for (const i of v.held) {
    if (play.view.tray[i] == null) continue;
    const [x, y] = [slot * (i + 0.5), height / 2];
    g.save();
    g.globalAlpha = 0.34;
    g.fillStyle = '#ff4fa3';
    g.beginPath(); g.roundRect(x - slot * 0.42, y - height * 0.42, slot * 0.84, height * 0.84, r); g.fill();
    g.globalAlpha = 1;
    // A ribbon around it, and a heart-shaped lock.
    g.strokeStyle = '#ff4fa3'; g.lineWidth = r * 0.36; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x - slot * 0.4, y - height * 0.3); g.lineTo(x + slot * 0.4, y + height * 0.3); g.stroke();
    const beat = 1 + 0.08 * Math.max(0, Math.sin(t / 160));
    if (!paintProp(g, 'heart', x, y, r * 2.3 * beat)) {
      heart(g, x, y, r * 1.25 * beat);
      g.fillStyle = INK; g.fill();
      heart(g, x, y - r * 0.06, r * 1.05 * beat);
      g.fillStyle = '#ff4fa3'; g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(x - r * 0.35, y - r * 0.4, r * 0.2, 0, TAU); g.fill();
    }
    g.restore();
  }
}

const X = (play, c) => play.pad + c * play.cell;
const Y = (play, r) => play.pad + r * play.cell;
const centerOf = (play, i) => [X(play, E.colOf(i) + 0.5), Y(play, E.rowOf(i) + 0.5)];

function hatch(play, g, cells, color) {
  const s = play.cell;
  g.save();
  g.beginPath();
  for (const i of cells) g.rect(X(play, E.colOf(i)), Y(play, E.rowOf(i)), s, s);
  g.clip();
  g.strokeStyle = color; g.lineWidth = s * 0.08; g.globalAlpha = 1;
  const { width, height } = play.node.board;
  g.beginPath();
  for (let x = -height; x < width; x += s * 0.42) { g.moveTo(x, 0); g.lineTo(x + height, height); }
  g.stroke();
  g.restore();
}

/** In Spark's turn blue scores nothing, and in Splash's red doesn't: those squares go dim. */
function dimOff(play, g, v) {
  const off = v.turn === 'spark' ? BLUE : RED;
  const s = play.cell;
  g.fillStyle = 'rgba(20,24,74,.42)';
  for (const i of play.map.cells) {
    const cell = play.view.board[i];
    if (!cell || cell.k || cell.c !== off || play.anims.has(i)) continue;
    g.beginPath(); g.roundRect(X(play, E.colOf(i)) + s * 0.04, Y(play, E.rowOf(i)) + s * 0.04, s * 0.92, s * 0.86, s * 0.2); g.fill();
  }
}

/** The big heart behind the Heart's squares: it beats on her trays, and goes grey between. */
function paintBeat(play, g, t, v) {
  const { width, height } = play.node.board;
  const p = (t % 1100) / 1100;
  const bump2 = (c) => Math.exp(-((p - c) ** 2) / 0.003);
  const pulse = v.beat ? Math.max(bump2(0.06), 0.7 * bump2(0.24)) : 0;
  const r = Math.min(width, height) * 0.27 * (1 + 0.1 * pulse);
  const img = v.beat ? prop('heart') : greyHeart();
  if (img) {
    const w = r * 2.1;
    const h = (w * img.height) / img.width;
    g.save();
    // On the beat it glows pink through the squares; between beats it is a faint grey ghost.
    if (v.beat) g.globalCompositeOperation = 'screen';
    g.globalAlpha = v.beat ? 0.3 + 0.4 * pulse : 0.2;
    g.drawImage(img, width / 2 - w / 2, height / 2 - h / 2 + r * 0.04, w, h);
    g.restore();
    return;
  }
  heart(g, width / 2, height / 2, r);
  g.fillStyle = v.beat ? `rgba(255,79,163,${0.16 + 0.24 * pulse})` : 'rgba(130,136,160,.16)';
  g.fill();
}

let grey = null;
/** The painted heart gone grey, for between Sweetheart's beats. Null until the heart has loaded. */
function greyHeart() {
  if (grey) return grey;
  const img = prop('heart');
  if (!img) return null;
  grey = document.createElement('canvas');
  grey.width = img.naturalWidth;
  grey.height = img.naturalHeight;
  const x = grey.getContext('2d');
  x.drawImage(img, 0, 0);
  const d = x.getImageData(0, 0, grey.width, grey.height);
  for (let i = 0; i < d.data.length; i += 4) {
    const l = 0.3 * d.data[i] + 0.59 * d.data[i + 1] + 0.11 * d.data[i + 2];
    d.data[i] = 30 + l * 0.72;
    d.data[i + 1] = 34 + l * 0.72;
    d.data[i + 2] = 60 + l * 0.7;
  }
  x.putImageData(d, 0, 0);
  return grey;
}

/** What the champion will do next tray, marked on the board. */
function paintPlan(play, g, t, v) {
  const s = play.cell;
  const pulse = 0.55 + 0.45 * Math.sin(t / 170);
  for (const a of v.plan) {
    const mark = MARK[a.m];
    if (!mark) continue;
    g.save();
    g.globalAlpha = 0.5 + 0.5 * pulse;
    mark(play, g, t, a, s, pulse);
    g.restore();
  }
}

/** A dashed square, the shape of most warnings. */
function dashed(g, x, y, s, color, width = 0.07) {
  g.setLineDash([s * 0.14, s * 0.1]);
  g.strokeStyle = color; g.lineWidth = s * width;
  g.beginPath(); g.roundRect(x + s * 0.08, y + s * 0.08, s * 0.84, s * 0.84, s * 0.2); g.stroke();
  g.setLineDash([]);
}
const eachCell = (play, cells, fn) => { for (const i of cells || []) fn(X(play, E.colOf(i)), Y(play, E.rowOf(i)), i); };

const MARK = {
  guards: (play, g, t, a, s) => eachCell(play, a.cells, (x, y) => { dashed(g, x, y, s, '#ffe14a'); boots(g, x + s / 2, y + s / 2, s, -Math.PI / 2); }),
  knighted: (play, g, t, a, s) => eachCell(play, a.cells, (x, y) => { dashed(g, x, y, s, '#ffffff'); sword(g, x + s / 2, y + s / 2, s * 0.7); }),
  cement: (play, g, t, a, s) => eachCell(play, a.cells, (x, y) => { dashed(g, x, y, s, '#d3cec4'); g.fillStyle = 'rgba(160,154,140,.5)'; g.beginPath(); g.ellipse(x + s / 2, y + s * 0.62, s * 0.3, s * 0.16, 0, 0, TAU); g.fill(); }),
  nibble: (play, g, t, a, s) => eachCell(play, a.cells, (x, y) => { dashed(g, x, y, s, '#ff8fc8'); sniff(g, x + s / 2, y + s / 2, s, t); }),
  sugar: (play, g, t, a, s) => eachCell(play, a.cells, (x, y) => { dashed(g, x, y, s, '#ffffff'); g.fillStyle = '#fff'; sparkle(g, x + s / 2, y + s / 2, s * 0.22); }),
  candy: (play, g, t, a, s) => eachCell(play, a.cells, (x, y) => { dashed(g, x, y, s, '#ff8cc1'); if (paintProp(g, 'heart', x + s / 2, y + s / 2, s * 0.44)) return; heart(g, x + s / 2, y + s / 2, s * 0.22); g.strokeStyle = '#ff4fa3'; g.lineWidth = s * 0.06; g.stroke(); }),
  roadblock: (play, g, t, a, s) => eachCell(play, a.cells, (x, y) => { dashed(g, x, y, s, '#ff7d1f'); cone(g, x + s / 2, y + s * 0.55, s * 0.5); }),
  paintfight: (play, g, t, a, s) => eachCell(play, a.cells, (x, y, i) => {
    const cell = play.view.board[i];
    const other = cell?.c === RED ? BLUE : RED;
    dashed(g, x, y, s, PAINT[other].lite);
    splat(g, x + s / 2, y + s / 2, s * 0.26, other);
  }),
  fort: (play, g, t, a, s) => eachCell(play, a.cells, (x, y) => { dashed(g, x, y, s, '#ffffff'); g.fillStyle = 'rgba(236,86,78,.5)'; g.fillRect(x + s * 0.25, y + s * 0.3, s * 0.25, s * 0.2); g.fillStyle = 'rgba(30,178,255,.5)'; g.fillRect(x + s * 0.5, y + s * 0.5, s * 0.25, s * 0.2); }),
  hairballs: (play, g, t, a, s) => eachCell(play, a.cells, (x, y) => { dashed(g, x, y, s, CREAM); g.strokeStyle = '#d9b383'; g.lineWidth = s * 0.05; g.beginPath(); g.arc(x + s / 2, y + s / 2, s * 0.16, 0, 5); g.stroke(); }),
  catnap: (play, g, t, a, s) => {
    const [x, y] = [X(play, E.colOf(a.spot)), Y(play, E.rowOf(a.spot))];
    g.setLineDash([s * 0.2, s * 0.12]);
    g.strokeStyle = CREAM; g.lineWidth = s * 0.08;
    g.beginPath(); g.roundRect(x + s * 0.1, y + s * 0.1, s * 2.8, s * 2.8, s * 0.5); g.stroke();
    g.setLineDash([]);
    for (const [px, py, r] of [[0.7, 2.3, -0.4], [1.3, 1.6, -0.3], [1.9, 1.0, -0.4], [2.4, 0.5, -0.3]]) { g.save(); g.translate(x + px * s, y + py * s); g.rotate(r); paintPaw(g, s * 0.5, true); g.restore(); }
  },
  stretch: (play, g, t, a, s) => {
    g.setLineDash([s * 0.2, s * 0.12]);
    g.strokeStyle = '#ffb36b'; g.lineWidth = s * 0.08;
    const map = play.map;
    for (const line of [map.rows[a.row], map.cols[a.col]]) {
      const [first, last] = [line[0], line[line.length - 1]];
      g.beginPath(); g.roundRect(X(play, E.colOf(first)) + s * 0.1, Y(play, E.rowOf(first)) + s * 0.1, X(play, E.colOf(last) + 1) - X(play, E.colOf(first)) - s * 0.2, Y(play, E.rowOf(last) + 1) - Y(play, E.rowOf(first)) - s * 0.2, s * 0.4); g.stroke();
    }
    g.setLineDash([]);
  },
  bigbite: (play, g, t, a, s) => {
    eachCell(play, a.cells, (x, y) => { g.fillStyle = 'rgba(255,79,163,.18)'; g.fillRect(x, y, s, s); });
    const xs = a.cells.map((i) => E.colOf(i));
    const ys = a.cells.map((i) => E.rowOf(i));
    const [x0, y0, x1, y1] = [X(play, Math.min(...xs)), Y(play, Math.min(...ys)), X(play, Math.max(...xs) + 1), Y(play, Math.max(...ys) + 1)];
    g.fillStyle = '#fff'; g.strokeStyle = INK; g.lineWidth = s * 0.05;
    const n = Math.max(3, Math.round((x1 - x0) / s) * 2);
    for (let k = 0; k < n; k++) {
      const x = x0 + ((k + 0.5) / n) * (x1 - x0);
      for (const [yy, d] of [[y0, 1], [y1, -1]]) { g.beginPath(); g.moveTo(x - s * 0.14, yy); g.lineTo(x, yy + d * s * 0.32); g.lineTo(x + s * 0.14, yy); g.closePath(); g.fill(); g.stroke(); }
    }
  },
  traffic: (play, g, t, a, s) => {
    const across = E.rowOf(a.cells[0]) === E.rowOf(a.cells[1]);
    eachCell(play, a.cells, (x, y, i) => {
      g.fillStyle = 'rgba(255,240,150,.22)'; g.fillRect(x, y, s, s);
      g.save(); g.translate(x + s / 2, y + s / 2); g.rotate(across ? (a.dir > 0 ? 0 : Math.PI) : (a.dir > 0 ? Math.PI / 2 : -Math.PI / 2));
      const k = ((t / 400) % 1) * s * 0.3;
      g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-s * 0.2 + k, -s * 0.18); g.lineTo(s * 0.12 + k, 0); g.lineTo(-s * 0.2 + k, s * 0.18); g.closePath(); g.fill();
      g.restore();
    });
    // Headlights where the car comes from.
    const start = a.dir > 0 ? a.cells[0] : a.cells[a.cells.length - 1];
    const [cx, cy] = centerOf(play, start);
    const [ox, oy] = across ? [-a.dir * s * 0.8, 0] : [0, -a.dir * s * 0.8];
    for (const k of [-1, 1]) {
      const [lx, ly] = across ? [cx + ox, cy + k * s * 0.22] : [cx + k * s * 0.22, cy + oy];
      const glow = g.createRadialGradient(lx, ly, 0, lx, ly, s * 0.7);
      glow.addColorStop(0, 'rgba(255,250,200,.95)'); glow.addColorStop(1, 'rgba(255,250,200,0)');
      g.fillStyle = glow; g.beginPath(); g.arc(lx, ly, s * 0.7, 0, TAU); g.fill();
    }
  },
  girder: (play, g, t, a, s) => { for (const col of a.cols) hookAt(play, g, col, s * (0.4 + 0.1 * Math.sin(t / 200)), s, true); },
  leadcoins: (play, g, t, a, s) => {
    for (const col of a.cols) {
      const x = X(play, col + 0.5);
      g.setLineDash([s * 0.1, s * 0.14]); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = s * 0.05;
      g.beginPath(); g.moveTo(x, play.pad); g.lineTo(x, play.pad + s * play.map.h); g.stroke(); g.setLineDash([]);
      const img = coinArt();
      const r = s * 0.36;
      g.drawImage(img, x - r, play.pad + s * 0.15 + Math.sin(t / 180) * s * 0.06, r * 2, r * 2.1);
    }
  },
  newfloor: (play, g, t, a, s) => floorWarn(play, g, t, a, s),
  topping: (play, g, t, a, s) => floorWarn(play, g, t, a, s),
  wreck: (play, g, t, a, s) => {
    const map = play.map;
    const top = map.rows.find((line) => line.some((i) => play.view.board[i]));
    if (!top) return;
    const y = Y(play, E.rowOf(top[0]) + 0.5);
    const swing = Math.sin(t / 300) * s * 0.8;
    const x = X(play, -0.2) + swing;
    ball(g, x, y, s * 0.42, x - s);
  },
};

function floorWarn(play, g, t, a, s) {
  const map = play.map;
  const bottom = map.h - 1;
  const rise = ((t / 600) % 1) * s * 0.25;
  for (let c = 0; c < map.w; c++) {
    const x = X(play, c + 0.5);
    const y = Y(play, bottom + 0.75) - rise;
    if (a.gaps.includes(c)) {
      g.fillStyle = '#ffe14a'; g.beginPath(); g.moveTo(x, y - s * 0.3); g.lineTo(x + s * 0.18, y - s * 0.2); g.lineTo(x, y - s * 0.1); g.closePath(); g.fill();
      g.strokeStyle = INK; g.lineWidth = s * 0.04; g.beginPath(); g.moveTo(x, y - s * 0.32); g.lineTo(x, y + s * 0.1); g.stroke();
      continue;
    }
    g.fillStyle = 'rgba(255,255,255,.85)';
    g.beginPath(); g.moveTo(x, y - s * 0.28); g.lineTo(x + s * 0.2, y - s * 0.04); g.lineTo(x + s * 0.08, y - s * 0.04); g.lineTo(x + s * 0.08, y + s * 0.12); g.lineTo(x - s * 0.08, y + s * 0.12); g.lineTo(x - s * 0.08, y - s * 0.04); g.lineTo(x - s * 0.2, y - s * 0.04); g.closePath(); g.fill();
  }
}

function paintSteps(play, g, t, v) {
  const s = play.cell;
  const img = prop('boots');
  for (const f of v.steps) {
    const age = (t - f.t0) / 2200;
    if (age < 0) continue;
    g.globalAlpha = (img ? 0.6 : 0.45) * (1 - age);
    g.save();
    g.translate(X(play, f.c), Y(play, f.r));
    g.rotate(f.a + Math.PI / 2);
    const dx = (f.side ? 1 : -1) * s * 0.1;
    if (img) {
      // One boot of the painted pair: its left half, or its right.
      const [W, H] = [img.naturalWidth, img.naturalHeight];
      const [sx, sy, sw, sh] = f.side ? [W * 0.514, 0, W * 0.486, H * 0.78] : [0, H * 0.2, W * 0.494, H * 0.8];
      const h = s * 0.28;
      const w = (h * sw) / sh;
      g.drawImage(img, sx, sy, sw, sh, dx - w / 2, -h / 2, w, h);
    } else {
      g.fillStyle = INK;
      g.beginPath(); g.ellipse(dx, 0, s * 0.06, s * 0.1, 0, 0, TAU); g.fill();
    }
    g.restore();
  }
  g.globalAlpha = 1;
}

function paintGuardAt(play, g, t, v, i) {
  if (t < (v.drop.get(i) || 0)) return; // still floating down
  const s = play.cell;
  let [x, y] = centerOf(play, i);
  let step = 0;
  let march = 0; // while he marches: 1 to the right, -1 to the left
  const walk = v.walk.get(i);
  if (walk) {
    const p = (t - walk.t0) / 620;
    if (p >= 1) v.walk.delete(i);
    else if (p >= 0) {
      const [fx, fy] = centerOf(play, walk.from);
      const k = p * p * (3 - 2 * p);
      march = x < fx ? -1 : 1;
      x = fx + (x - fx) * k;
      y = fy + (y - fy) * k;
      step = p * 3;
    } else [x, y] = centerOf(play, walk.from);
  }
  const idle = (t / 900 + i * 0.37) % 1;
  const look = Math.sin(t / 1300 + i) > 0.6 ? 1 : Math.sin(t / 1300 + i) < -0.6 ? -1 : 0;
  g.save();
  g.translate(x, y + s * 0.02 + (step ? 0 : Math.sin(idle * TAU) * s * 0.015));
  paintGuard(g, s * 0.9, step % 1, march || look, !!march);
  g.restore();
}

function paintCage(play, g, t, v) {
  const s = play.cell;
  const { at, uid } = v.cage;
  let [x, y] = centerOf(play, at);
  const p = v.cageT0 ? clamp((t - v.cageT0) / 380, 0, 1) : 1;
  if (v.cageT0 && t < v.cageT0) return;
  y -= (1 - p * p) * s * 2.4;
  const tile = play.run.tiles.find((k) => k.uid === uid);
  const cage = prop('cage');
  if (tile) {
    // The crown, behind the bars.
    const img = stickerImage(tile.id);
    const [cy, r] = cage ? [y - s * 0.06, s * 0.3] : [y, s * 0.34];
    if (img.complete && img.naturalWidth) g.drawImage(img, x - r, cy - r, r * 2, r * 2);
  }
  if (cage) {
    paintProp(g, 'cage', x, y, s * 0.98);
    return;
  }
  const [w, h] = [s * 0.86, s * 0.9];
  g.lineCap = 'round';
  for (const [color, width] of [[INK, 0.11], ['#9aa3bd', 0.06]]) {
    g.strokeStyle = color; g.lineWidth = s * width;
    g.beginPath();
    for (let k = 0; k < 5; k++) { const bx = x - w / 2 + (k * w) / 4; g.moveTo(bx, y - h / 2); g.lineTo(bx, y + h / 2); }
    g.stroke();
  }
  g.fillStyle = INK;
  g.beginPath(); g.roundRect(x - w / 2 - s * 0.05, y - h / 2 - s * 0.08, w + s * 0.1, s * 0.15, s * 0.06); g.fill();
  g.beginPath(); g.roundRect(x - w / 2 - s * 0.05, y + h / 2 - s * 0.07, w + s * 0.1, s * 0.15, s * 0.06); g.fill();
  // The padlock.
  g.fillStyle = '#ffc41c'; g.strokeStyle = INK; g.lineWidth = s * 0.04;
  g.beginPath(); g.roundRect(x - s * 0.13, y + h * 0.18, s * 0.26, s * 0.22, s * 0.05); g.fill(); g.stroke();
  g.beginPath(); g.arc(x, y + h * 0.18, s * 0.08, Math.PI, TAU); g.stroke();
}

function paintNap(play, g, t, v) {
  const s = play.cell;
  const spot = (i) => [X(play, E.colOf(i) + 1.5), Y(play, E.rowOf(i) + 1.5)];
  let [x, y] = spot(v.nap);
  let squash = 1;
  if (v.napT0 && t < v.napT0 + 700) {
    const p = clamp((t - v.napT0) / 700, 0, 1);
    if (v.napFrom == null) {
      const k = Math.min(1, p / 0.6);
      y -= (1 - k * k) * s * 4;
      if (p > 0.6) squash = 1 - 0.16 * Math.sin(((p - 0.6) / 0.4) * Math.PI);
    } else {
      const [fx, fy] = spot(v.napFrom);
      const k = p * p * (3 - 2 * p);
      x = fx + (x - fx) * k;
      y = fy + (y - fy) * k - Math.sin(p * Math.PI) * s * 1.8;
    }
  }
  g.save();
  g.translate(x, y);
  g.scale(1 / squash, squash);
  const img = prop('nap');
  if (img) {
    // Curled up on his three squares, breathing from his feet up.
    const w = s * 2.9;
    const h = (w * img.naturalHeight) / img.naturalWidth;
    g.translate(0, s * 0.95);
    g.scale(1, 1 + 0.03 * Math.sin(t / 650));
    g.drawImage(img, -w / 2, -h, w, h);
  } else paintMochi(g, s, t, false);
  g.restore();
  // Zzz.
  g.font = `${s * 0.34}px ${FONT}`;
  g.textAlign = 'center';
  g.lineJoin = 'round';
  for (let k = 0; k < 3; k++) {
    const p = (t / 1100 + k / 3) % 1;
    const zx = x - s * 0.2 + p * s * 0.9;
    const zy = y - s * 1.0 - p * s * 1.0;
    g.globalAlpha = Math.sin(p * Math.PI);
    g.font = `${s * (0.26 + p * 0.22)}px ${FONT}`;
    g.strokeStyle = INK; g.lineWidth = s * 0.08; g.strokeText('z', zx, zy);
    g.fillStyle = '#fff'; g.fillText('z', zx, zy);
  }
  g.globalAlpha = 1;
}

function paintStretch(play, g, t, v) {
  const s = play.cell;
  const map = play.map;
  const p = v.stretchT0 ? out(clamp((t - v.stretchT0) / 520, 0, 1)) : 1;
  const [cx, cy] = [X(play, v.stretch.col + 0.5), Y(play, v.stretch.row + 0.5)];
  const row = map.rows[v.stretch.row];
  const col = map.cols[v.stretch.col];
  const ends = [
    [X(play, E.colOf(row[0]) + 0.35), cy, Math.PI], [X(play, E.colOf(row[row.length - 1]) + 0.65), cy, 0],
    [cx, Y(play, E.rowOf(col[0]) + 0.35), -Math.PI / 2], [cx, Y(play, E.rowOf(col[col.length - 1]) + 0.65), Math.PI / 2],
  ];
  g.lineCap = 'round';
  for (const [color, width] of [[INK, 0.66], [CREAM, 0.52]]) {
    g.strokeStyle = color; g.lineWidth = s * width;
    g.beginPath();
    for (const [ex, ey] of ends) { g.moveTo(cx, cy); g.lineTo(cx + (ex - cx) * p, cy + (ey - cy) * p); }
    g.stroke();
  }
  for (const [ex, ey, a] of ends) {
    g.save(); g.translate(cx + (ex - cx) * p, cy + (ey - cy) * p); g.rotate(a + Math.PI / 2); paintPaw(g, s * 0.62); g.restore();
  }
  if (!paintProp(g, 'stretch', cx, cy, s * (0.8 + 0.5 * p))) { g.save(); g.translate(cx, cy); g.scale(0.55, 0.55); paintMochiHead(g, s, t, 'yawn'); g.restore(); }
}

/** Sprinkles in his hole in the middle of the Donut: he peeks out, and shuts his door. */
function paintHole(play, g, t, v) {
  const hole = E.zonesOf(play.map).hole;
  if (!hole) return;
  const s = play.cell;
  const [x, y] = [X(play, hole.c + hole.w / 2), Y(play, hole.r + hole.h)];
  const k = s * Math.min(hole.w, hole.h) * 0.5;
  // The doorway: an arch at the bottom of the hole.
  const arch = () => { g.beginPath(); g.moveTo(x - k * 0.62, y - k * 0.08); g.lineTo(x - k * 0.62, y - k * 0.7); g.arc(x, y - k * 0.7, k * 0.62, Math.PI, TAU); g.lineTo(x + k * 0.62, y - k * 0.08); g.closePath(); };
  arch(); g.fillStyle = '#3a1f2b'; g.fill();
  let shut = false;
  if (!v.door) {
    g.save();
    arch(); g.clip();
    const peek = 0.5 + 0.5 * Math.sin(t / 900);
    const img = prop('mouse');
    if (img) {
      // All the way up, his paws are on the doorstep.
      const w = k * 1.16;
      const h = (w * img.naturalHeight) / img.naturalWidth;
      g.drawImage(img, x - w / 2, y - k * 0.08 + h * 0.04 - h + (1 - peek) * h * 0.38, w, h);
    } else {
      g.translate(x, y - k * (0.42 + 0.3 * peek));
      paintMouse(g, k * 1.1, t);
    }
    g.restore();
  } else if (prop('door')) {
    // His door swings shut on its hinges.
    const p = v.doorT0 ? clamp((t - v.doorT0) / 260, 0, 1) : 1;
    const img = prop('door');
    const w = k * 1.27;
    const h = (w * img.naturalHeight) / img.naturalWidth;
    g.save();
    g.translate(x - k * 0.62, 0); g.scale(out(p), 1); g.translate(-(x - k * 0.62), 0);
    g.drawImage(img, x - w / 2, y - k * 0.04 - h, w, h);
    g.restore();
    shut = p >= 1;
  } else {
    const p = v.doorT0 ? clamp((t - v.doorT0) / 260, 0, 1) : 1;
    g.save();
    g.translate(x - k * 0.62, 0); g.scale(out(p), 1); g.translate(-(x - k * 0.62), 0);
    arch(); g.fillStyle = '#b9733f'; g.fill();
    g.strokeStyle = '#7a4520'; g.lineWidth = k * 0.06;
    g.beginPath();
    for (const dx of [-0.3, 0, 0.3]) { g.moveTo(x + dx * k, y - k * 0.1); g.lineTo(x + dx * k, y - k * 1.25); }
    g.stroke();
    g.fillStyle = '#ffc41c'; g.beginPath(); g.arc(x + k * 0.38, y - k * 0.6, k * 0.08, 0, TAU); g.fill();
    g.restore();
    // A little sign: closed.
    g.fillStyle = '#fb3b50'; g.strokeStyle = INK; g.lineWidth = k * 0.05;
    g.beginPath(); g.roundRect(x - k * 0.42, y - k * 1.05, k * 0.84, k * 0.32, k * 0.08); g.fill(); g.stroke();
    g.fillStyle = '#fff'; g.fillRect(x - k * 0.26, y - k * 0.92, k * 0.52, k * 0.07);
  }
  if (shut) return; // the painted door has its own outline
  g.strokeStyle = INK; g.lineWidth = k * 0.07;
  arch(); g.stroke();
}

/** The Crossroads: a traffic light for each arm, the toll on the middle, and the one-way signs. */
function paintRoads(play, g, t, v) {
  const s = play.cell;
  const z = E.zonesOf(play.map);
  const box = (cells) => {
    const rs = cells.map((i) => E.rowOf(i));
    const cs = cells.map((i) => E.colOf(i));
    return { r0: Math.min(...rs), r1: Math.max(...rs) + 1, c0: Math.min(...cs), c1: Math.max(...cs) + 1 };
  };
  if (knows(v, 'redlight') || knows(v, 'gridlock')) {
    const spots = {
      top: (b) => [b.c0 - 0.5, (b.r0 + b.r1) / 2],
      right: (b) => [(b.c0 + b.c1) / 2, b.r0 - 0.9],
      bottom: (b) => [b.c1 + 0.5, (b.r0 + b.r1) / 2],
      left: (b) => [(b.c0 + b.c1) / 2, b.r1 + 0.9],
    };
    for (const arm of ['top', 'right', 'bottom', 'left']) {
      if (!z.arms[arm].length) continue;
      const [c, r] = spots[arm](box(z.arms[arm]));
      const lit = v.red.includes(arm) ? 0 : v.yellow.includes(arm) ? 1 : 2;
      trafficLight(g, X(play, c), Y(play, r), s * 0.5, lit, t);
    }
  }
  if (v.toll && z.middle.size) {
    const b = box([...z.middle]);
    const [x, y] = [X(play, (b.c0 + b.c1) / 2), Y(play, b.r0)];
    g.setLineDash([s * 0.16, s * 0.1]);
    g.strokeStyle = '#ffc41c'; g.lineWidth = s * 0.07;
    g.beginPath(); g.roundRect(X(play, b.c0) + s * 0.05, Y(play, b.r0) + s * 0.05, (b.c1 - b.c0) * s - s * 0.1, (b.r1 - b.r0) * s - s * 0.1, s * 0.3); g.stroke();
    g.setLineDash([]);
    const r = s * 0.3;
    g.drawImage(coinArt(), x - r, y - r * 1.05, r * 2, r * 2.1);
  }
  if (v.way || v.nextWay) {
    const top = z.arms.top.length ? box(z.arms.top) : { r0: 0, c0: 0 };
    const [x, y] = [X(play, top.c0 - 1.45), Y(play, Math.max(0.8, top.r0 + 0.8))];
    if (v.way) oneWay(g, x, y, s * 0.62, v.way, 1);
    if (v.nextWay) oneWay(g, x, y + s * (v.way ? 0.95 : 0), s * (v.way ? 0.46 : 0.62), v.nextWay, 0.55 + 0.45 * Math.sin(t / 160));
  }
}

// ---- the moves as they happen

const FLY = {
  hook(play, g, t, f) {
    const p = (t - f.t0) / f.dur;
    const s = play.cell;
    const line = play.map.cols[f.col];
    let k = 0;
    while (k < line.length && !play.view.board[line[k]]) k++;
    const low = Y(play, Math.max(0, k - 3));
    const reach = p < 0.4 ? out(p / 0.4) : p < 0.6 ? 1 : 1 - (p - 0.6) / 0.4;
    hookAt(play, g, f.col, play.pad + (low - play.pad) * reach, s, false);
  },
  ball(play, g, t, f) {
    const p = (t - f.t0) / f.dur;
    const s = play.cell;
    const { width } = play.node.board;
    const x = -s + (width + 2 * s) * p;
    const y = Y(play, f.row + 0.5) - Math.sin(p * Math.PI) * s * 0.3;
    ball(g, x, y, s * 0.55, x - s * 1.2, p * 9);
  },
  nibble(play, g, t, f) {
    const p = (t - f.t0) / f.dur;
    const s = play.cell;
    for (const i of f.cells) {
      const [x, y] = centerOf(play, i);
      const bite = Math.abs(Math.sin(p * Math.PI * 3));
      g.globalAlpha = p > 0.8 ? (1 - p) / 0.2 : 1;
      teeth(g, x, y, s * 0.7, bite);
    }
    g.globalAlpha = 1;
  },
  bite(play, g, t, f) {
    const p = (t - f.t0) / f.dur;
    const s = play.cell;
    const xs = f.cells.map((i) => E.colOf(i));
    const ys = f.cells.map((i) => E.rowOf(i));
    const [x0, y0, x1, y1] = [X(play, Math.min(...xs)), Y(play, Math.min(...ys)), X(play, Math.max(...xs) + 1), Y(play, Math.max(...ys) + 1)];
    const shut = p < 0.42 ? out(p / 0.42) : 1 - (p - 0.42) / 0.58;
    const mid = (y0 + y1) / 2;
    const gap = (y1 - y0) * 0.75 * (1 - shut);
    g.globalAlpha = p > 0.8 ? (1 - p) / 0.2 : 1;
    for (const [d, yy] of [[1, mid - gap / 2 - s * 0.5], [-1, mid + gap / 2 + s * 0.5]]) {
      g.fillStyle = '#ff8fc8'; g.strokeStyle = INK; g.lineWidth = s * 0.08;
      g.beginPath(); g.roundRect(x0 - s * 0.3, yy - s * 0.5, x1 - x0 + s * 0.6, s, s * 0.45); g.fill(); g.stroke();
      const n = Math.max(3, Math.round((x1 - x0) / s) * 2);
      g.fillStyle = '#fff'; g.lineWidth = s * 0.05;
      for (let k = 0; k < n; k++) {
        const x = x0 + ((k + 0.5) / n) * (x1 - x0);
        g.beginPath(); g.moveTo(x - s * 0.16, yy + d * s * 0.45); g.lineTo(x, yy + d * s * 0.85); g.lineTo(x + s * 0.16, yy + d * s * 0.45); g.closePath(); g.fill(); g.stroke();
      }
    }
    g.globalAlpha = 1;
  },
  paw(play, g, t, f) {
    const p = (t - f.t0) / f.dur;
    const s = play.cell;
    for (const i of f.cells) {
      const [x, y] = centerOf(play, i);
      g.save();
      g.globalAlpha = p > 0.75 ? (1 - p) / 0.25 : 1;
      g.translate(x - s + 2 * s * out(p), y - Math.sin(p * Math.PI) * s * 0.5);
      g.rotate(-0.6 + p);
      swipe(g, s * 1.05);
      g.restore();
    }
  },
  car(play, g, t, f) {
    const p = (t - f.t0) / f.dur;
    const s = play.cell;
    const line = f.dir > 0 ? f.cells : [...f.cells].reverse();
    const [ax, ay] = centerOf(play, line[0]);
    const [bx, by] = centerOf(play, line[line.length - 1]);
    const n = line.length;
    const q = -1.5 + (n + 2) * p;
    const k = q / Math.max(1, n - 1);
    const [x, y] = [ax + (bx - ax) * k, ay + (by - ay) * k];
    g.save();
    g.translate(x, y);
    const a = Math.atan2(by - ay, bx - ax);
    g.rotate(a);
    if (Math.cos(a) < -0.01) g.scale(1, -1); // driving left: still right side up
    car(g, s, PAINT[f.paint]);
    g.restore();
  },
};

// ================================================================ painters

function blob(g, fill, edge, width) {
  g.fillStyle = fill; g.fill();
  if (edge) { g.strokeStyle = edge; g.lineWidth = width; g.stroke(); }
}

/**
 * A royal guard in a square of size `s` around 0,0, standing on its floor. `step` walks him from 0 to 1;
 * `look` turns him (below 0, to the left); `march` shows him mid-stride.
 */
export function paintGuard(g, s, step = 0, look = 0, march = false) {
  if (!prop(march ? 'march' : 'guard')) { drawnGuard(g, s, step, look); return; }
  g.save();
  g.fillStyle = 'rgba(20,24,74,.25)';
  g.beginPath(); g.ellipse(0, s * 0.42, s * 0.28, s * 0.07, 0, 0, TAU); g.fill();
  g.translate(0, -Math.abs(Math.sin(step * Math.PI)) * s * 0.08);
  paintProp(g, march ? 'march' : 'guard', 0, s * 0.45, s * 1.02, march ? 0.45 : 0.44, 0.99, look < 0);
  g.restore();
}

/** The guard as he was drawn before he was painted: he stands in while the picture loads. */
function drawnGuard(g, s, step = 0, look = 0) {
  g.save();
  g.scale(s, s);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  const w = 0.055;
  g.fillStyle = 'rgba(20,24,74,.25)';
  g.beginPath(); g.ellipse(0, 0.42, 0.28, 0.07, 0, 0, TAU); g.fill();
  g.translate(0, -Math.abs(Math.sin(step * Math.PI)) * 0.08);
  // The spear.
  g.strokeStyle = INK; g.lineWidth = 0.09;
  g.beginPath(); g.moveTo(0.3, 0.38); g.lineTo(0.3, -0.4); g.stroke();
  g.strokeStyle = '#b5773a'; g.lineWidth = 0.045; g.stroke();
  g.beginPath(); g.moveTo(0.3, -0.58); g.lineTo(0.38, -0.4); g.lineTo(0.22, -0.4); g.closePath();
  blob(g, '#eef1f8', INK, w);
  // Legs, a red coat with a gold belt, and hands.
  const swing = Math.sin(step * TAU) * 0.06;
  g.fillStyle = INK;
  g.beginPath(); g.roundRect(-0.15 + swing, 0.2, 0.12, 0.22, 0.05); g.fill();
  g.beginPath(); g.roundRect(0.03 - swing, 0.2, 0.12, 0.22, 0.05); g.fill();
  g.beginPath(); g.roundRect(-0.23, -0.06, 0.46, 0.34, 0.12); blob(g, '#fb3b50', INK, w);
  g.fillStyle = '#ffc41c'; g.fillRect(-0.2, 0.1, 0.4, 0.06);
  for (const x of [-0.25, 0.27]) { g.beginPath(); g.arc(x, 0.1, 0.065, 0, TAU); blob(g, SKIN, INK, w * 0.8); }
  // Head, helmet and plume.
  g.beginPath(); g.arc(0, -0.2, 0.17, 0, TAU); blob(g, SKIN, INK, w);
  g.beginPath(); g.arc(0, -0.24, 0.19, Math.PI, TAU); g.closePath(); blob(g, '#c9d0e0', INK, w);
  g.fillStyle = '#fff'; g.beginPath(); g.ellipse(-0.07, -0.34, 0.05, 0.03, -0.5, 0, TAU); g.fill();
  g.beginPath(); g.ellipse(0, -0.47, 0.06, 0.1, 0, 0, TAU); blob(g, '#fb3b50', INK, w * 0.8);
  g.fillStyle = INK;
  for (const x of [-0.065, 0.065]) { g.beginPath(); g.arc(x + look * 0.03, -0.16, 0.03, 0, TAU); g.fill(); }
  g.restore();
}

/** A parachute over a guard. `open` folds it, from 1 to 0. */
function paintChute(g, s, open = 1) {
  if (prop('chute')) {
    // Its strings meet over his helmet, and it folds down onto him.
    g.save();
    g.translate(0, -s * 0.5);
    g.scale(0.3 + 0.7 * open, 0.5 + 0.5 * open);
    g.globalAlpha *= clamp(open * 2.5, 0, 1);
    paintProp(g, 'chute', 0, 0, s * 1.2, 0.5, 0.967);
    g.restore();
    return;
  }
  g.save();
  g.scale(s, s);
  const [rx, ry, top] = [0.12 + 0.62 * open, 0.06 + 0.36 * open, -1.0];
  g.strokeStyle = INK; g.lineWidth = 0.025;
  g.beginPath();
  for (const [hx, ex] of [[-0.25, -rx], [0.27, rx], [-0.25, -rx * 0.3], [0.27, rx * 0.3]]) { g.moveTo(hx, 0.08); g.lineTo(ex, top); }
  g.stroke();
  for (let k = 0; k < 6; k++) {
    g.beginPath(); g.moveTo(0, top);
    g.ellipse(0, top, rx, ry, 0, Math.PI + (k * Math.PI) / 6, Math.PI + ((k + 1) * Math.PI) / 6);
    g.closePath();
    g.fillStyle = k % 2 ? '#fb3b50' : '#ffffff'; g.fill();
  }
  g.beginPath(); g.ellipse(0, top, rx, ry, 0, Math.PI, TAU); g.closePath();
  g.strokeStyle = INK; g.lineWidth = 0.05; g.stroke();
  g.restore();
}

/** Mochi asleep, three squares wide, around 0,0. */
function paintMochi(g, s, t, awake) {
  g.save();
  g.scale(s, s);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  const w = 0.09;
  g.fillStyle = 'rgba(20,24,74,.25)';
  g.beginPath(); g.ellipse(0.1, 1.12, 1.3, 0.24, 0, 0, TAU); g.fill();
  // The tail, curled around the front.
  for (const [color, width] of [[INK, 0.42], [CREAM, 0.27]]) {
    g.strokeStyle = color; g.lineWidth = width;
    g.beginPath(); g.moveTo(1.15, 0.45); g.quadraticCurveTo(1.5, 1.08, 0.35, 1.02); g.stroke();
  }
  // The body breathes.
  g.save();
  g.translate(0.15, 0.32);
  g.scale(1, 1 + 0.035 * Math.sin(t / 650));
  g.beginPath(); g.ellipse(0, 0, 1.2, 0.76, 0, 0, TAU); blob(g, CREAM, INK, w);
  g.clip();
  g.fillStyle = '#ffb36b'; g.beginPath(); g.ellipse(0.5, -0.45, 0.55, 0.4, 0.3, 0, TAU); g.fill();
  g.fillStyle = '#6b6f85'; g.beginPath(); g.ellipse(-0.1, -0.7, 0.34, 0.24, -0.2, 0, TAU); g.fill();
  g.restore();
  for (const x of [-0.78, -0.38]) { g.beginPath(); g.ellipse(x, 0.98, 0.2, 0.13, 0, 0, TAU); blob(g, CREAM, INK, w * 0.8); }
  g.translate(-0.62, -0.12);
  paintMochiHead(g, 1, t, awake ? 'awake' : 'asleep');
  g.restore();
}

/** Mochi's head, `s` a square. `face`: asleep, awake or yawn. */
function paintMochiHead(g, s, t, face) {
  g.save();
  g.scale(s, s);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  const w = 0.09;
  for (const d of [-1, 1]) {
    g.beginPath(); g.moveTo(d * 0.52, -0.18); g.lineTo(d * 0.44, -0.86); g.lineTo(d * 0.06, -0.46); g.closePath(); blob(g, CREAM, INK, w);
    g.beginPath(); g.moveTo(d * 0.42, -0.3); g.lineTo(d * 0.4, -0.7); g.lineTo(d * 0.16, -0.46); g.closePath(); g.fillStyle = '#ffb3c8'; g.fill();
  }
  g.beginPath(); g.ellipse(0, 0, 0.6, 0.52, 0, 0, TAU); blob(g, CREAM, INK, w);
  g.save(); g.clip(); g.fillStyle = '#ffb36b'; g.beginPath(); g.ellipse(0.38, -0.42, 0.34, 0.28, 0.4, 0, TAU); g.fill(); g.restore();
  g.strokeStyle = INK; g.lineWidth = 0.07;
  if (face === 'awake') {
    g.fillStyle = INK;
    for (const x of [-0.22, 0.22]) { g.beginPath(); g.ellipse(x, -0.04, 0.08, 0.12, 0, 0, TAU); g.fill(); }
  } else {
    for (const x of [-0.22, 0.22]) { g.beginPath(); g.arc(x, -0.06, 0.11, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); }
  }
  g.fillStyle = '#ff8fb8';
  g.beginPath(); g.moveTo(-0.07, 0.1); g.lineTo(0.07, 0.1); g.lineTo(0, 0.18); g.closePath(); g.fill();
  if (face === 'yawn') { g.beginPath(); g.ellipse(0, 0.3, 0.12, 0.1, 0, 0, TAU); g.fillStyle = '#c2185b'; g.fill(); g.stroke(); }
  else { g.beginPath(); g.arc(-0.06, 0.2, 0.06, 0, Math.PI); g.arc(0.06, 0.2, 0.06, 0, Math.PI); g.stroke(); }
  g.globalAlpha = 0.5; g.fillStyle = '#ff9ec0';
  for (const x of [-0.36, 0.36]) { g.beginPath(); g.ellipse(x, 0.16, 0.1, 0.06, 0, 0, TAU); g.fill(); }
  g.globalAlpha = 1;
  g.lineWidth = 0.035;
  g.beginPath();
  for (const d of [-1, 1]) for (const dy of [-0.05, 0.06]) { g.moveTo(d * 0.4, 0.14 + dy * 0.5); g.lineTo(d * 0.78, 0.1 + dy * 1.6); }
  g.stroke();
  g.restore();
}

/** A cat's paw with pink beans. `ghost`: only an outline, for paw prints. */
function paintPaw(g, s, ghost = false) {
  if (prop('paw')) {
    g.save();
    if (ghost) g.globalAlpha *= 0.7;
    paintProp(g, 'paw', 0, 0, s * 0.86);
    g.restore();
    return;
  }
  g.save();
  g.scale(s, s);
  const toes = [[-0.24, -0.22], [-0.08, -0.32], [0.08, -0.32], [0.24, -0.22]];
  if (ghost) {
    g.fillStyle = 'rgba(255,246,232,.8)';
    g.beginPath(); g.ellipse(0, 0.06, 0.2, 0.16, 0, 0, TAU); g.fill();
    for (const [x, y] of toes) { g.beginPath(); g.arc(x, y + 0.06, 0.07, 0, TAU); g.fill(); }
    g.restore();
    return;
  }
  g.beginPath(); g.ellipse(0, 0, 0.38, 0.34, 0, 0, TAU); blob(g, CREAM, INK, 0.08);
  g.fillStyle = '#ff9ec0';
  g.beginPath(); g.ellipse(0, 0.08, 0.14, 0.11, 0, 0, TAU); g.fill();
  for (const [x, y] of toes) { g.beginPath(); g.arc(x * 0.9, y * 0.7, 0.06, 0, TAU); g.fill(); }
  g.restore();
}

/** Mochi's paw mid-swipe around 0,0, leading to the right. */
function swipe(g, s) {
  if (!paintProp(g, 'swipe', 0, 0, s, 0.3, 0.42, true)) paintPaw(g, s * 0.75);
}

/** Sprinkles peeking out: a grey mouse in a pink frosting cap with sprinkles. */
function paintMouse(g, s, t) {
  g.save();
  g.scale(s, s);
  g.lineJoin = 'round';
  const w = 0.07;
  for (const d of [-1, 1]) {
    g.beginPath(); g.arc(d * 0.4, -0.34, 0.26, 0, TAU); blob(g, '#b9bfd0', INK, w);
    g.beginPath(); g.arc(d * 0.4, -0.34, 0.15, 0, TAU); g.fillStyle = '#ffb3c8'; g.fill();
  }
  g.beginPath(); g.ellipse(0, 0, 0.44, 0.4, 0, 0, TAU); blob(g, '#c9cede', INK, w);
  // The frosting cap.
  g.beginPath();
  g.moveTo(-0.38, -0.14);
  g.quadraticCurveTo(-0.36, -0.46, 0, -0.44);
  g.quadraticCurveTo(0.36, -0.46, 0.38, -0.14);
  for (let k = 0; k <= 6; k++) g.quadraticCurveTo(0.38 - (k + 0.5) * (0.76 / 7), -0.04 * (k % 2 ? 1 : 3), 0.38 - (k + 1) * (0.76 / 7), -0.14);
  g.closePath(); blob(g, '#ff8fc8', INK, w * 0.8);
  for (const [x, y, a, c] of [[-0.2, -0.3, 0.4, '#ffe14a'], [0.02, -0.36, -0.5, '#1eb2ff'], [0.2, -0.26, 0.9, '#2fc94d'], [-0.06, -0.2, 1.4, '#fff'], [0.14, -0.16, -0.2, '#a34ffc']]) {
    g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = c; g.fillRect(-0.05, -0.015, 0.1, 0.03); g.restore();
  }
  // A blink now and then.
  const blink = (t % 3200) < 140;
  g.fillStyle = INK;
  for (const d of [-1, 1]) {
    if (blink) { g.fillRect(d * 0.15 - 0.06, 0.02, 0.12, 0.025); continue; }
    g.beginPath(); g.ellipse(d * 0.15, 0.02, 0.06, 0.08, 0, 0, TAU); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(d * 0.15 - 0.02, -0.01, 0.02, 0, TAU); g.fill(); g.fillStyle = INK;
  }
  g.fillStyle = '#ff6f9d'; g.beginPath(); g.arc(0, 0.16, 0.05, 0, TAU); g.fill();
  g.strokeStyle = INK; g.lineWidth = 0.025;
  g.beginPath();
  for (const d of [-1, 1]) for (const dy of [-0.03, 0.04]) { g.moveTo(d * 0.12, 0.17 + dy); g.lineTo(d * 0.5, 0.12 + dy * 2.4); }
  g.stroke();
  g.restore();
}

function boots(g, x, y, s, a) {
  g.save(); g.translate(x, y); g.rotate(a + Math.PI / 2);
  if (!paintProp(g, 'boots', 0, 0, s * 0.6)) {
    g.fillStyle = 'rgba(20,24,74,.6)';
    for (const [dx, dy] of [[-0.11, 0.08], [0.11, -0.1]]) { g.beginPath(); g.ellipse(dx * s, dy * s, s * 0.07, s * 0.12, 0, 0, TAU); g.fill(); }
  }
  g.restore();
}

function sword(g, x, y, s) {
  if (paintProp(g, 'sword', x, y, s * 1.05)) return;
  g.save(); g.translate(x, y); g.rotate(-Math.PI / 4);
  g.lineCap = 'round';
  g.strokeStyle = INK; g.lineWidth = s * 0.16; g.beginPath(); g.moveTo(0, -s * 0.45); g.lineTo(0, s * 0.3); g.stroke();
  g.strokeStyle = '#eef1f8'; g.lineWidth = s * 0.08; g.beginPath(); g.moveTo(0, -s * 0.42); g.lineTo(0, s * 0.2); g.stroke();
  g.strokeStyle = '#ffc41c'; g.lineWidth = s * 0.1; g.beginPath(); g.moveTo(-s * 0.18, s * 0.2); g.lineTo(s * 0.18, s * 0.2); g.stroke();
  g.restore();
}

function sniff(g, x, y, s, t) {
  g.strokeStyle = '#ffffff'; g.lineWidth = s * 0.05; g.lineCap = 'round';
  for (let k = 0; k < 3; k++) {
    const p = (t / 700 + k / 3) % 1;
    g.globalAlpha *= 1;
    g.beginPath(); g.arc(x, y, s * (0.1 + p * 0.25), -0.8, 0.8); g.stroke();
  }
}

function cone(g, x, y, s) {
  if (paintProp(g, 'cone', x, y - s * 0.1, s * 1.25)) return;
  g.fillStyle = '#ff7d1f'; g.strokeStyle = INK; g.lineWidth = s * 0.08;
  g.beginPath(); g.moveTo(x, y - s * 0.5); g.lineTo(x + s * 0.3, y + s * 0.3); g.lineTo(x - s * 0.3, y + s * 0.3); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#fff'; g.fillRect(x - s * 0.17, y - s * 0.05, s * 0.34, s * 0.1);
}

/** A splat of paint `c`, red or blue. */
function splat(g, x, y, r, c) {
  if (paintProp(g, c === RED ? 'splatred' : 'splatblue', x, y, r * 2.5)) return;
  g.fillStyle = PAINT[c].base;
  g.beginPath();
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * TAU;
    const rr = r * (k % 2 ? 0.62 : 1);
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath(); g.fill();
}

/** Rivet's wrecking ball, its middle on (x, y) and `r` round, on a cable from (top, 0). `spin` turns the drawn one. */
function ball(g, x, y, r, top, spin = 0) {
  const img = prop('ball');
  g.lineCap = 'round';
  g.strokeStyle = INK;
  if (img) {
    // The painted ball hangs from its chain, and the cable goes on from the chain's end.
    const w = r / 0.33;
    const h = (w * img.naturalHeight) / img.naturalWidth;
    g.lineWidth = r * 0.16;
    g.beginPath(); g.moveTo(top, 0); g.lineTo(x - 0.3 * w, y - 0.66 * h); g.stroke();
    paintProp(g, 'ball', x, y, h, 0.45, 0.68, true);
    return;
  }
  g.lineWidth = r * 0.19;
  g.beginPath(); g.moveTo(top, 0); g.lineTo(x, y); g.stroke();
  g.save(); g.translate(x, y); g.rotate(spin);
  g.fillStyle = INK; g.beginPath(); g.arc(0, 0, r * 1.08, 0, TAU); g.fill();
  g.fillStyle = '#4c5266'; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
  g.fillStyle = '#8a91a6'; g.beginPath(); g.arc(-r * 0.3, -r * 0.32, r * 0.34, 0, TAU); g.fill();
  g.restore();
}

function teeth(g, x, y, s, bite) {
  g.fillStyle = '#ffffff'; g.strokeStyle = INK; g.lineWidth = s * 0.06;
  const gap = s * 0.18 * (1 - bite);
  for (const d of [-1, 1]) {
    g.beginPath(); g.roundRect(x - s * 0.17, y + d * gap - (d < 0 ? s * 0.3 : 0), s * 0.16, s * 0.3, s * 0.05); g.fill(); g.stroke();
    g.beginPath(); g.roundRect(x + s * 0.01, y + d * gap - (d < 0 ? s * 0.3 : 0), s * 0.16, s * 0.3, s * 0.05); g.fill(); g.stroke();
  }
}

/** Rivet's crane hook, hanging down a column to `y`. `ghost`: a warning, with a dashed girder under it. */
function hookAt(play, g, col, y, s, ghost) {
  const x = X(play, col + 0.5);
  const img = prop('hook');
  let under = y + s * 0.26; // where a girder hangs from it
  g.lineCap = 'round';
  if (img) {
    // A steel cable from the top, and the painted hook on it.
    const h = s * (ghost ? 0.8 : 1);
    const w = (h * img.naturalWidth) / img.naturalHeight;
    g.strokeStyle = INK; g.lineWidth = s * 0.09;
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x, y + h * 0.04); g.stroke();
    g.strokeStyle = '#c9d0e0'; g.lineWidth = s * 0.04; g.stroke();
    g.drawImage(img, x - 0.535 * w, y, w, h);
    under = y + h * 0.93;
  } else {
    g.strokeStyle = INK; g.lineWidth = s * 0.07;
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x, y); g.stroke();
    g.lineWidth = s * 0.1;
    g.beginPath(); g.arc(x - s * 0.1, y + s * 0.12, s * 0.14, -Math.PI / 2, Math.PI * 0.8); g.stroke();
    g.strokeStyle = '#ffc41c'; g.lineWidth = s * 0.05; g.stroke();
  }
  if (!ghost) {
    g.fillStyle = '#f2592e'; g.strokeStyle = INK; g.lineWidth = s * 0.05;
    g.beginPath(); g.roundRect(x - s * 0.42, under, s * 0.84, s * 0.22, s * 0.05); g.fill(); g.stroke();
    return;
  }
  const line = play.map.cols[col];
  let k = 0;
  while (k < line.length && !play.view.board[line[k]]) k++;
  for (const i of line.slice(Math.max(0, k - 3), k)) dashed(g, X(play, E.colOf(i)), Y(play, E.rowOf(i)), s, '#ff9469');
}

/** The lamps of the painted traffic light, red, yellow and green: their middles, in fractions of the picture. */
const LAMPS = [[0.495, 0.192], [0.505, 0.403], [0.486, 0.601]];
function trafficLight(g, x, y, s, lit, t) {
  const img = prop('light');
  if (img) {
    // The painted light, its middle lamp on (x, y), and the lit one glowing over its dark lamp.
    const h = s * 2.7;
    const w = (h * img.naturalWidth) / img.naturalHeight;
    const [x0, y0] = [x - 0.495 * w, y - 0.403 * h];
    g.drawImage(img, x0, y0, w, h);
    const on = ['#ff2f4a', '#ffd23a', '#2fe36a'][lit];
    const [lx, ly] = [x0 + LAMPS[lit][0] * w, y0 + LAMPS[lit][1] * h];
    const r = h * 0.072;
    const glow = g.createRadialGradient(lx, ly, 0, lx, ly, r * 3.8);
    glow.addColorStop(0, on); glow.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalAlpha = 0.5 + (lit === 1 ? 0.3 * Math.sin(t / 140) : 0);
    g.fillStyle = glow; g.beginPath(); g.arc(lx, ly, r * 3.8, 0, TAU); g.fill();
    g.globalAlpha = 1;
    g.fillStyle = on; g.beginPath(); g.arc(lx, ly, r, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.arc(lx - r * 0.32, ly - r * 0.32, r * 0.3, 0, TAU); g.fill();
    return;
  }
  g.fillStyle = INK;
  g.beginPath(); g.roundRect(x - s * 0.42, y - s * 1.2, s * 0.84, s * 2.4, s * 0.3); g.fill();
  g.fillStyle = '#2b2f4a';
  g.beginPath(); g.roundRect(x - s * 0.34, y - s * 1.12, s * 0.68, s * 2.24, s * 0.24); g.fill();
  const colors = [['#ff2f4a', '#5a1420'], ['#ffd23a', '#5a4a10'], ['#2fe36a', '#124a24']];
  colors.forEach(([on, off], k) => {
    const cy = y + (k - 1) * s * 0.72;
    const live = k === lit;
    if (live) {
      const glow = g.createRadialGradient(x, cy, 0, x, cy, s * 0.9);
      glow.addColorStop(0, on); glow.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = 0.5 + (k === 1 ? 0.3 * Math.sin(t / 140) : 0);
      g.fillStyle = glow; g.beginPath(); g.arc(x, cy, s * 0.9, 0, TAU); g.fill();
      g.globalAlpha = 1;
    }
    g.fillStyle = live ? on : off;
    g.beginPath(); g.arc(x, cy, s * 0.26, 0, TAU); g.fill();
    if (live) { g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.arc(x - s * 0.08, cy - s * 0.08, s * 0.08, 0, TAU); g.fill(); }
  });
}

/** A blue road sign: the arrow shows the lines that can still clear. */
function oneWay(g, x, y, s, way, alpha) {
  g.save();
  g.globalAlpha = alpha;
  const img = prop('oneway');
  if (img) {
    // The painted sign's blue panel, without its post, so that it can point down too.
    const [W, H] = [img.naturalWidth, img.naturalHeight];
    const [sx, sy, sw, sh] = [W * 0.035, H * 0.198, W * 0.93, H * 0.5];
    const w = s * 1.5;
    const h = (w * sh) / sw;
    g.translate(x, y);
    if (way === 'rows') g.rotate(Math.PI / 2);
    g.drawImage(img, sx, sy, sw, sh, -w / 2, -h / 2, w, h);
    g.restore();
    return;
  }
  g.fillStyle = '#fff'; g.beginPath(); g.roundRect(x - s * 0.62, y - s * 0.62, s * 1.24, s * 1.24, s * 0.2); g.fill();
  g.fillStyle = '#1e6dff'; g.beginPath(); g.roundRect(x - s * 0.52, y - s * 0.52, s * 1.04, s * 1.04, s * 0.14); g.fill();
  g.translate(x, y);
  if (way === 'rows') g.rotate(Math.PI / 2); // rows can't clear: the arrow points down the columns
  g.fillStyle = '#fff';
  g.beginPath(); g.moveTo(-s * 0.36, -s * 0.08); g.lineTo(s * 0.1, -s * 0.08); g.lineTo(s * 0.1, -s * 0.24); g.lineTo(s * 0.4, 0); g.lineTo(s * 0.1, s * 0.24); g.lineTo(s * 0.1, s * 0.08); g.lineTo(-s * 0.36, s * 0.08); g.closePath(); g.fill();
  g.restore();
}

/** A little car, one square long, driving to the right. */
function car(g, s, paint) {
  g.fillStyle = 'rgba(20,24,74,.3)'; g.beginPath(); g.ellipse(0, s * 0.3, s * 0.55, s * 0.12, 0, 0, TAU); g.fill();
  if (paintProp(g, 'car', 0, 0, s * 0.74, 0.6, 0.55)) return;
  g.fillStyle = INK;
  for (const dx of [-0.3, 0.3]) { g.beginPath(); g.arc(dx * s, s * 0.22, s * 0.13, 0, TAU); g.fill(); }
  g.beginPath(); g.roundRect(-s * 0.56, -s * 0.18, s * 1.12, s * 0.42, s * 0.14); g.fillStyle = paint.base; g.fill(); g.strokeStyle = INK; g.lineWidth = s * 0.06; g.stroke();
  g.beginPath(); g.roundRect(-s * 0.28, -s * 0.42, s * 0.56, s * 0.3, s * 0.12); g.fillStyle = paint.lite; g.fill(); g.stroke();
  g.fillStyle = '#bfe9ff'; g.fillRect(-s * 0.2, -s * 0.36, s * 0.16, s * 0.18); g.fillRect(s * 0.04, -s * 0.36, s * 0.16, s * 0.18);
  g.fillStyle = '#fff6a8'; g.beginPath(); g.arc(s * 0.5, -s * 0.02, s * 0.07, 0, TAU); g.fill();
}

// ================================================================ the end of the fight

/** The champion beat the player: it gloats on the bar. */
export function lost(play) {
  const v = play.cv;
  if (!v) return;
  play.step(0, (fast) => {
    const def = CHAMP[v.id];
    const words = $('.who', play.node.bossbar);
    if (words) words.innerHTML = `<b>${def.name}</b><q>${def.gloat}</q>`;
    music.lose();
    if (!fast) { bump($('.sticker', play.node.bossbar), 1.4, 420); say(play, def.gloat); }
  });
}

/** The player beat the champion. After a win with the Black Token it whispers something about the Gold one. */
export function won(play) {
  const v = play.cv;
  if (!v || play.run.difficulty < TOKEN.black) return;
  const def = CHAMP[v.id];
  setTimeout(() => { if (play.cv === v && !play.root.hidden) say(play, def.hint, { whisper: true, ms: 4200 }); }, calm() ? 600 : 3400);
}
