// Small helpers shared by every screen, and the two things that can lie over one:
// a sheet (a panel with a sign on top) and a cover (the whole screen in one color).
import { BOOSTER, BOSS, FINAL_BOSS } from './content.js';
import { CHAMP } from './champs.js';
import { SLOT_MOVE, isWorn, moveTile, pocketSize, shelfSize } from './engine.js';
import { BACK, icon, painted, sticker } from './icons.js';
import { buzz, sound } from './sound.js';
import { BUILD, TIERS, TILE } from './tiles.js';

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

/** Turns "[b:+4 Boost]" into a colored word. */
export const words = (text) => text.replace(/\[(\w):([^\]]+)\]/g, '<b class="k-$1">$2</b>');
export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

const SUFFIX = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M']];
export function fmt(n) {
  if (n >= 1e15) return n.toExponential(2).replace('e+', 'e');
  if (n >= 1e7) {
    const [size, letter] = SUFFIX.find(([s]) => n >= s);
    const x = n / size;
    return `${x.toFixed(x >= 100 ? 0 : x >= 10 ? 1 : 2)}${letter}`;
  }
  return Math.round(n).toLocaleString('en-US');
}
export const fmtBoost = (n) => (n >= 100 ? fmt(n) : String(Math.round(n * 10) / 10));

const WILD = ['#fff3a6', '#ff8fd6'];
/**
 * The two colors behind a sticker. A crown with no picture yet wears its build's: the first build's
 * light one over the second's dark one for a duo, and gold to pink for a wild crown.
 */
export const colorsOf = (id) => {
  let [a, b] = BACK[id] || [];
  if (!a && TILE[id]) {
    const [one, two = one] = (TILE[id].builds || []).map((k) => BUILD[k].colors);
    [a, b] = one ? [one[0], two[1]] : WILD;
  }
  if (!a) [a, b] = ['#ffe25a', '#ffb01c'];
  return `--a:${a};--b:${b}`;
};
export const tag = (n, poor = false) => `<span class="tag ${poor ? 'poor' : ''}">${icon('coin')}${n}</span>`;
/**
 * A crown or booster as a picture. `cls`: the rarity (t0 to t3), or "round" for a booster. A painted
 * booster is a round badge already; a drawn one ("drawn") gets a disc to sit on.
 */
export const roundCls = (id) => (painted(id) ? 'round' : 'round drawn');
export const chip = (id, cls) => `<span class="tile ${cls === 'round' ? roundCls(id) : cls}" style="${colorsOf(id)}">${sticker(id)}</span>`;

/**
 * A crown's builds as little tags in their colors, then the build it also helps. A wild crown fits
 * any build. With `rarity`, a tag of the same kind says its rarity first.
 */
export function buildTags(def, helps = true, rarity = false) {
  const tag = (k) => `<i class="bt" style="--a:${BUILD[k].colors[0]};--b:${BUILD[k].colors[1]}">${BUILD[k].name}</i>`;
  const list = def.builds?.length ? def.builds.map(tag).join('') : '<i class="bt wild">Wild</i>';
  const tier = rarity ? `<i class="bt rar t${def.tier}">Rarity: ${TIERS[def.tier]}</i>` : '';
  const boss = def.boss ? `<i class="bt from">From ${bossName(def.boss)}</i>` : '';
  return `<span class="builds">${tier}${boss}${list}${helps && def.helps ? `<i class="bt helps">also helps ${BUILD[def.helps].name}</i>` : ''}</span>`;
}

/** Who leaves a boss crown behind, by name. He has none, in his fights or in his own game. */
export const bossName = (id) => (id === 'demo' || id === 'proto' ? '???' : CHAMP[id]?.name || BOSS[id]?.name || (id === FINAL_BOSS.id ? FINAL_BOSS.name : id));

// ---------------------------------------------------------------- moving things

const BOUNCE = 'cubic-bezier(.3, 1.8, .5, 1)';
export const move = (node, frames, opts = {}) => node?.animate?.(frames, { duration: 260, easing: BOUNCE, ...opts });
export const bump = (node, scale = 1.18, ms = 220) => move(node, [{ transform: 'scale(1)' }, { transform: `scale(${scale})`, offset: 0.3 }, { transform: 'scale(1)' }], { duration: ms, easing: 'ease-out' });
export const middle = (node) => { const b = node.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; };
/** The middle of the place something has on its cover, wherever it is on the way there. */
export const seat = (node) => [node.offsetLeft + node.offsetWidth / 2, node.offsetTop + node.offsetHeight / 2];

/** Calls the function named in data-do when something inside `root` is pressed. */
export function wire(root, actions) {
  root.addEventListener('click', (e) => press(e, root, actions));
}
function press(e, root, actions) {
  const b = e.target.closest('[data-do]');
  if (!b || !root.contains(b) || b.disabled) return;
  const fn = actions[b.dataset.do];
  if (!fn) return;
  sound.unlock();
  if (!('quiet' in b.dataset)) sound.tap();
  fn(b.dataset.arg, b);
}

// ---------------------------------------------------------------- the shelf

/**
 * What the player owns: crowns on the left, boosters on the right, and a slot for each one more
 * that fits. Used while playing and in the shop. Returns how many columns and rows that takes.
 */
// Badges for what a champion is doing to a crown or a booster.
const INKY = 'stroke="#14184a" stroke-width="2.4" stroke-linejoin="round"';

const WHY = {
  hail: `<path d="M3 18l1.5-10 5 5L12 5l2.5 8 5-5L21 18z" fill="#ffc41c" ${INKY}/>`,
  spark: `<path d="M13 2L5 13h6l-2 9 9-12h-6z" fill="#fb3b50" ${INKY}/>`,
  splash: `<path d="M12 2c3 5 7 9 7 13a7 7 0 0 1-14 0c0-4 4-8 7-13z" fill="#1eb2ff" ${INKY}/>`,
  stash: `<path d="M3 21v-7a9 9 0 0 1 18 0v7z" fill="#3a1f2b" ${INKY}/><circle cx="9.5" cy="15" r="1.6" fill="#fff"/><circle cx="14.5" cy="15" r="1.6" fill="#fff"/>`,
  box: `<path d="M3 9l4-5 3 4h4l3-4 4 5v12H3z" fill="#fff6e8" ${INKY}/><path d="M8 14q1.5 1.5 3 0M13 14q1.5 1.5 3 0" fill="none" stroke="#14184a" stroke-width="1.8" stroke-linecap="round"/>`,
};
// A crown in the King's cage, on Rivet's coffee break or reading Sweetheart's Valentine wears the painted prop.
const WHY_PROP = { cage: 'cage', coffee: 'coffee', love: 'valentine' };
const why = (kind) => (WHY_PROP[kind]
  ? `<img class="why ${kind}" src="img/props/${WHY_PROP[kind]}.webp" alt="" draggable="false">`
  : `<svg class="why ${kind}" viewBox="0 0 24 24" aria-hidden="true">${WHY[kind]}</svg>`);

export function fillShelf(node, run) {
  // A champion at work can be keeping crowns from working, and boosters in its hole or under its cat.
  const champ = run.level?.champ && !run.level.champ.done ? run.level.champ : null;
  const away = champ?.away || [];
  const twin = (uid) => (champ?.keep?.spark === uid ? 'spark' : champ?.keep?.splash === uid ? 'splash' : '');
  const tiles = Math.max(shelfSize(run), run.tiles.length);
  const boosters = Math.max(pocketSize(run), run.boosters.length + away.length);
  const rows = tiles + boosters > 8 ? 2 : 1;
  const [left, right] = [tiles, boosters].map((n) => Math.ceil(n / rows));
  node.classList.toggle('two', rows > 1);
  node.style.setProperty('--all', left + right);

  const tile = (_, i) => {
    const me = run.tiles[i];
    if (!me) return '<i class="slot"></i>';
    const def = TILE[me.id];
    const count = def.badge?.(me, run);
    const badge = def.badge ? `<span class="badge ${count === 'Free' ? 'free' : ''}">${count}</span>` : '';
    const state = me.grabbed ? 'grabbed' : me.lent ? 'lent' : me.off ? 'off' : def.ready?.(me, run) ? 'ready' : '';
    const who = twin(me.uid);
    const mark = me.off ? why(me.off === 'twin' ? who || 'spark' : me.off) : who ? why(who) : '';
    return `<button data-tile="${me.uid}" aria-label="${def.name}${me.off ? ', not working' : ''}" class="tile t${def.tier} ${state} ${who ? `kept ${who}` : ''}" style="${colorsOf(me.id)}">${sticker(me.id)}${badge}${mark}</button>`;
  };
  const booster = (_, i) => {
    const id = run.boosters[i];
    const gone = !id && away[i - run.boosters.length];
    if (gone) return `<i class="slot away" aria-label="${BOOSTER[gone.id].name}: taken"><span class="tile ${roundCls(gone.id)}" style="${colorsOf(gone.id)}">${sticker(gone.id)}</span>${why(gone.why)}</i>`;
    if (!id) return '<i class="slot"><img src="img/boosters/empty.webp" alt="" draggable="false"></i>';
    // A Genie Lamp brings each booster back once. One that came back wears a mark: it goes for good next time.
    const worn = isWorn(run, i);
    return `<button data-booster="${i}" aria-label="Booster: ${BOOSTER[id].name}${worn ? ', last use' : ''}" class="tile ${roundCls(id)} ${worn ? 'worn' : ''}" style="${colorsOf(id)}">${sticker(id)}</button>`;
  };
  node.innerHTML = `<div class="tiles" style="--n:${left}">${Array.from({ length: tiles }, tile).join('')}</div><div class="pockets" style="--n:${right}">${Array.from({ length: boosters }, booster).join('')}</div>`;
  return `${left + right}x${rows}`;
}

/**
 * Tap a crown on the shelf to read about it, drag it to another place to change the order.
 * `host` says which run it is, and what to do after a tap or a move.
 */
export function wireShelf(node, host) {
  let d = null;
  // Where a crown belongs on the shelf, also while it is still sliding there.
  const home = (n) => [n.offsetLeft + n.offsetWidth / 2, n.offsetTop + n.offsetHeight / 2];
  node.addEventListener('pointerdown', (e) => {
    const tile = e.target.closest('[data-tile]');
    if (d || !tile || e.button > 0) return;
    d = { node: tile, uid: Number(tile.dataset.tile), x: e.clientX, y: e.clientY, from: home(tile), pointer: e.pointerId, moved: false };
  });
  window.addEventListener('pointermove', (e) => {
    if (!d || e.pointerId !== d.pointer) return;
    if (!d.node.isConnected) { d = null; return; } // the shelf was drawn again
    const run = host.run();
    const [dx, dy] = [e.clientX - d.x, node.classList.contains('two') ? e.clientY - d.y : 0];
    if (!d.moved) {
      if (Math.hypot(dx, dy) < 9 || run.tiles.length < 2 || !host.free()) return;
      d.moved = true;
      d.node.classList.add('lifted');
      sound.pick();
    }
    const [x, y] = [d.from[0] + dx, d.from[1] + dy];
    const all = $$('[data-tile]', node);
    const was = all.map(home);
    const far = was.map(([a, b]) => Math.hypot(a - x, b - y));
    const i = all.indexOf(d.node);
    const to = far.indexOf(Math.min(...far));
    if (far[to] < far[i] - d.node.offsetWidth * 0.2) {
      // Take that place, and let the others slide over.
      const dir = Math.sign(to - i);
      let k = i;
      while (k !== to && moveTile(run, d.uid, dir) === 'ok') k += dir;
      if (k === i) {
        // A Mirror can't leave the crown that gives it a booster slot while every slot is full.
        if (!d.told) { d.told = true; sound.deny(); toast(SLOT_MOVE, 2800); }
        return;
      }
      if (dir > 0) all[k].after(d.node); else all[k].before(d.node);
      all.forEach((other, k) => {
        const now = home(other);
        if (other === d.node || (now[0] === was[k][0] && now[1] === was[k][1])) return;
        move(other, [{ transform: `translate(${was[k][0] - now[0]}px, ${was[k][1] - now[1]}px)` }, { transform: 'none' }], { duration: 200, easing: 'ease-out' });
      });
      sound.tease(1);
      buzz.go(6);
    }
    const [hx, hy] = home(d.node);
    d.node.style.transform = `translate(${x - hx}px, ${y - hy - 7}px) scale(1.12)`;
  });
  const drop = (e) => {
    if (!d || e.pointerId !== d.pointer) return;
    const { node: tile, moved } = d;
    d = null;
    if (!moved) return;
    tile.classList.remove('lifted');
    move(tile, [{ transform: tile.style.transform }, { transform: 'none' }], { duration: 240 });
    tile.style.transform = '';
    sound.place(2);
    quiet = performance.now();
    host.moved();
  };
  let quiet = -1e9; // letting go of a dragged crown also counts as a click
  window.addEventListener('pointerup', drop);
  window.addEventListener('pointercancel', drop);
  node.addEventListener('click', (e) => {
    const b = e.target.closest('[data-tile], [data-booster], .slot');
    if (!b || performance.now() - quiet < 350) return;
    sound.unlock();
    sound.tap();
    if (b.dataset.tile) host.tile(Number(b.dataset.tile));
    else if (b.dataset.booster) host.booster(Number(b.dataset.booster));
    else toast(b.closest('.tiles') ? 'An empty crown slot. Crowns from the shop fill it.' : 'An empty booster slot. Boosters from the shop fill it, and so do Chaos Packs.', 2800);
  });
}

// ---------------------------------------------------------------- sheets

const sheet = $('#sheet');
let dismiss = null;

/** A panel over the screen. `dismiss` runs when the player taps beside it; leave it out to force a choice. */
export function openSheet(title, html, { actions = {}, onDismiss = null, cls = '' } = {}) {
  dismiss = onDismiss;
  const x = onDismiss ? `<button class="candy red knob x" data-do="x" aria-label="Close">${icon('close')}</button>` : '';
  sheet.innerHTML = `<div class="paper ${cls}" role="dialog" aria-modal="true" aria-label="${title}"><h2 class="fat sign">${title}</h2>${x}${html}</div>`;
  sheet.hidden = false;
  sheet.onclick = (e) => {
    if (e.target === sheet && dismiss) { sound.tap(); dismissSheet(); } else press(e, sheet, { x: dismissSheet, ...actions });
  };
  return sheet.firstElementChild;
}
export const sheetOpen = () => !sheet.hidden;
export function closeSheet() {
  sheet.hidden = true;
  sheet.innerHTML = '';
  dismiss = null;
}
/** Closes the sheet the way a tap beside it does. False if the player has to choose something. */
export function dismissSheet() {
  if (!dismiss) return false;
  const after = dismiss;
  closeSheet();
  after();
  return true;
}

// ---------------------------------------------------------------- covers

const cover = $('#cover');

/** Fills the screen with one color and slow rays. `actions` as in wire(). */
export function openCover(cls, html, actions = {}, glow = 0.2) {
  cover.className = cls;
  cover.innerHTML = `<canvas class="rays"></canvas>${html}`;
  paintRays($('.rays', cover), glow, 900);
  cover.hidden = false;
  cover.onclick = (e) => press(e, cover, actions);
  return cover;
}
export const coverOpen = () => !cover.hidden;
export function closeCover() {
  cover.hidden = true;
  cover.innerHTML = '';
  cover.className = '';
  cover.onclick = null;
}

/** Faint sunbeams, for the sky and behind covers. */
export function paintRays(canvas, alpha = 0.1, size = 480) {
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  g.scale(size / 480, size / 480);
  const f = g.createRadialGradient(240, 240, 10, 240, 240, 240);
  f.addColorStop(0, `rgba(255,255,255,${alpha * 1.6})`);
  f.addColorStop(1, `rgba(255,255,255,${alpha * 0.5})`);
  g.fillStyle = f;
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    g.beginPath(); g.moveTo(240, 240); g.arc(240, 240, 340, a, a + Math.PI / 14); g.closePath(); g.fill();
  }
}

// ---------------------------------------------------------------- toasts

let toastTimer = 0;
let toastAt = 0;
/** A short message at the bottom. `action`: { label, run } adds a button. */
export function toast(html, ms = 2400, action = null) {
  const node = $('#toast');
  node.innerHTML = html + (action ? `<button class="candy go small"><span>${action.label}</span></button>` : '');
  node.classList.add('on');
  node.classList.toggle('asks', !!action);
  node.classList.toggle('high', /win|sour|runover|settings/.test(cover.className)); // the buttons are further down there
  if (action) $('button', node).onclick = () => { node.classList.remove('on', 'asks'); action.run(); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.remove('on', 'asks'), ms);
  toastAt = performance.now();
}
// Pressing anything sends a message away, once there was time to see it.
window.addEventListener('pointerdown', () => {
  const { classList } = $('#toast');
  if (!classList.contains('asks') && performance.now() - toastAt > 700) classList.remove('on');
}, true);
