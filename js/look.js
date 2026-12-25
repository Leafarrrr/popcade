// What crowns, boosters, Blockprints and packs look like: their painted pictures, the tags of their builds, their texts, and
// the shelf with the slots beside it.
import { BUILDS, CROWNS, N, RARITY, erupts, halfOf, here, lampsOf, matching, scoops, shelfOf, steps } from './crowns.js';
import { BOOSTER, CHAOS_IDS, slotsOf } from './goods.js';
import { phaseOf } from './rules.js';
import { starPath } from './stickers.js';

/** Each picture sits on its own color, picked to make it stand out. */
const [SUN, SKY, SEA, LEAF] = [['#ffe25a', '#ffb01c'], ['#7be3ff', '#2a95f8'], ['#5aa6ff', '#2a50e6'], ['#9af07a', '#2fbf4c']];
const [ROSE, CORAL, TEAL, NIGHT, VIOLET] = [['#ff9ad2', '#ee4a9a'], ['#ff8f78', '#f03a52'], ['#6fe0d2', '#12a7b4'], ['#7b6bff', '#3a22c9'], ['#b98bff', '#7a3ff0']];
const ORANGE = ['#ffb96b', '#f8791c'];
const BACK = {
  trampoline: LEAF, jumprope: TEAL, bubblewrap: SUN, jackbox: CORAL, rocket: SEA, slinky: LEAF,
  megaphone: SKY, soda: TEAL, scoops: SKY, trophy: CORAL, kaleido: TEAL, volcano: SKY,
  pickaxe: LEAF, anvil: ROSE, glove: SUN, piledriver: SKY, steamroller: NIGHT, gong: NIGHT,
  sardines: CORAL, parachute: SKY, tightrope: NIGHT, cooker: TEAL, record: SKY, safetynet: LEAF,
  cherrypop: SUN, roller: SUN, easel: NIGHT, chameleon: VIOLET, licorice: SKY, colorbomb: TEAL,
  yoyo: SKY, pins: LEAF, spinner: VIOLET, shuffler: SEA, lunchbox: TEAL, crystalball: TEAL,
  duck: SEA, tipjar: ROSE, egg: SEA, teddy: SKY, socks: SUN, buzzer: SEA,
  // What bosses leave behind.
  gluepot: SKY, slimejar: ROSE, shoes: LEAF, lootbag: LEAF, bulldozer: NIGHT, blindfold: TEAL, top: TEAL, shades: SEA, pictureframe: ROSE,
  yolk: SEA, wateringcan: ORANGE, giantsack: SKY, tophat: TEAL, gavel: SKY, popper: NIGHT, claw: VIOLET, skeletonkey: VIOLET,
  scepter: NIGHT, thermos: VIOLET, sugarbowl: SEA, locket: SKY, trafficlight: TEAL, paintballoon: SUN, cardboardbox: SEA, loadeddice: NIGHT,
  whiteglove: CORAL, playertwo: NIGHT,
  // Boosters, on the cards of a pack and in the shop. In their slots they have no square behind them.
  hammer: SKY, fresh: SUN, doubleup: VIOLET, patch: ROSE, spare: SEA, filler: SUN, paint: ORANGE, copycat: TEAL, wand: SEA, eraser: SKY,
  coinflip: SKY, blackhole: SKY, gravity: ORANGE, jackpot: VIOLET, devil: SUN, shrink: CORAL, sacrifice: TEAL, overtime: SUN, midas: VIOLET, dynamite: ROSE, monster: SUN,
};
export const colorsOf = (id) => { const [a, b] = BACK[id] || SUN; return `--a:${a};--b:${b}`; };
export const sticker = (id) => `<img class="sticker" src="img/tiles/${id}.webp" alt="" draggable="false">`;
/** A crown's picture on its colored square, with the rim of its rarity. */
export const chip = (id, more = '') => `<span class="tile t${CROWNS[id].rar}" style="${colorsOf(id)}">${sticker(id)}${more}</span>`;

/** A crown's text, with the words that count in color. */
export const words = (text) => text.replace(/\[(\w):([^\]]+)\]/g, '<b class="k-$1">$2</b>');
/** The same as plain words, for a screen reader. */
export const plain = (text) => text.replace(/\[\w:([^\]]+)\]/g, '$1');

export const COIN = '<img class="icon coin" src="img/icons/coin.webp" alt="" draggable="false">';
export const tag = (n, poor = false) => `<span class="tag ${poor ? 'poor' : ''}">${COIN}${n}</span>`;
export const buildTag = (build) => `<i class="bt ${build}" style="--a:${BUILDS[build].colors[0]};--b:${BUILDS[build].colors[1]}">${BUILDS[build].name}</i>`;
/** A name for a card, with the letters of its longest word, so that the styles can make it fit. */
export const nameTag = (name) => `<b style="--n:${Math.max(...name.split(/[\s-]/).map((word) => word.length))}">${name}</b>`;
/** How rare a crown is and which build it belongs to, as two tags. */
export const tagsOf = (id) => `<span class="builds"><i class="bt rar t${CROWNS[id].rar}"><span class="long">Rarity: </span>${RARITY[CROWNS[id].rar].name}</i>${buildTag(CROWNS[id].build)}</span>`;
/** Which of the player's crowns are of the same build as this one, in a line under what it does. */
export function friends(run, id) {
  const { build } = CROWNS[id];
  const own = build === 'wild' ? [] : run.crowns.filter((me) => me.id !== id && CROWNS[me.id].build === build);
  return own.length ? `<small class="fits">Same build as your ${CROWNS[own[0].id].name}${own.length > 1 ? ` and ${own.length - 1} more` : ''}.</small>` : '';
}

/** The painted face of a boss or a champion. */
export const bossArt = (id) => `<img class="sticker" src="img/bosses/${id}.webp" alt="" draggable="false">`;
/** A Blockprint's painted picture. */
export const powerArt = (id) => `<img class="sticker" src="img/powers/${id}.webp" alt="" draggable="false">`;
/** A booster's painted badge. */
export const boosterArt = (id) => `<img class="sticker" src="img/boosters/${id}.webp" alt="" draggable="false">`;
/** Which sort of booster it is, as a tag. */
export const boosterTag = (id) => (CHAOS_IDS.has(id) ? '<i class="bt" style="--a:#ff8a9e;--b:#d61f45">Chaos booster</i>' : '<i class="bt" style="--a:#d8a2ff;--b:#8a35ee">Booster</i>');

/**
 * What a crown on the shelf shows during a fight: a number on its corner, and whether it is `ready` to do something with
 * the next pop, or `spent` for this fight.
 */
export function signOf(run, me) {
  const f = run.fight;
  const up = (n) => (n ? `+${n}` : '');
  if (CROWNS[me.id].grows) return { text: up(me.up) };
  if (me.id === 'egg') return { text: N.egg - me.n };
  if (f?.phase !== 'play') return { text: '' };
  const full = () => f.board.filter(Boolean).length >= halfOf(run);
  switch (me.id) {
    case 'bubblewrap': return { text: f.combo ? up(Math.min(N.bubbleTop, N.bubble * (f.combo + 1))) : '' };
    case 'jackbox': return { text: '', ready: f.combo % 3 === 2 };
    case 'soda': return { text: up(Math.min(N.sodaTop, N.soda * f.dry)) };
    case 'scoops': return { text: N.scoop - (me.n % N.scoop), ready: scoops(run) };
    case 'volcano': return { text: N.erupt - (me.n % N.erupt), ready: erupts(run) };
    case 'pins': return { text: '', ready: f.armed };
    case 'shuffler': return { text: up(N.shuffle * f.used) };
    case 'tightrope': case 'safetynet': return { text: '', ready: full() };
    case 'parachute': return { text: '', spent: f.saved };
    case 'socks': return { text: '', ready: matching(run) };
    case 'buzzer': return { text: '', ready: f.need === 1 };
    case 'jumprope': return { text: '', ready: f.combo > 0 && f.lamps < lampsOf(run) - 2 };
    case 'slinky': return { text: N.steps - (f.combo % N.steps), ready: steps(run) };
    case 'shoes': return { text: '', ready: f.again > 0 };
    case 'top': return { text: up(Math.min(N.topTop, N.top * f.calm)) };
    case 'shades': return { text: up(Math.min(N.shadesTop, N.shades * run.coins)) };
    case 'scepter': return { text: up(N.scepter * run.crowns.filter(here).length) };
    case 'locket': return { text: up(N.locket * run.hearts) };
    case 'sugarbowl': return { text: '', ready: f.left <= phaseOf(run).size / 2 };
    case 'trafficlight': { const left = (N.green - (f.no % N.green)) % N.green; return { text: left || '', ready: !left }; }
    case 'loadeddice': return { text: me.up || '' };
    case 'claw': return { text: '', ready: f.no % N.claw === N.claw - 1 };
    case 'slimejar': return { text: '', ready: f.no % N.slime === N.slime - 1 };
    case 'whiteglove': return { text: '', ready: f.no % N.hand === N.hand - 1 };
    case 'playertwo': return { text: `×${N.two}`, ready: true };
    default: return { text: '' };
  }
}

/**
 * The shelf: a button for each crown, and round ones for the boosters in a box of their own beside them. Free places show
 * too. `on`: what is picked, 'own2' or 'boo0'. A fight by itself has no boosters, and no box for them. `keep`: what hasn't
 * changed stays as it is, see refill().
 */
export function fillShelf(node, run, on = '', keep = false) {
  const { crowns, boosters } = run;
  const tiles = Math.max(shelfOf(run), crowns.length);
  const pockets = run.fights.length > 1 || boosters.length ? Math.max(slotsOf(run), boosters.length) : 0;
  const crown = (me, k) => `<button data-own="${k}" class="tile t${CROWNS[me.id].rar} ${on === `own${k}` ? 'on' : ''}" style="${colorsOf(me.id)}" aria-label="${CROWNS[me.id].name}">${sticker(me.id)}<span class="badge">${signOf(run, me).text}</span></button>`;
  const booster = (id, k) => `<button data-booster="${k}" class="tile round ${on === `boo${k}` ? 'on' : ''}" aria-label="${BOOSTER[id].name}">${boosterArt(id)}</button>`;
  const row = (n, list, one, free) => Array.from({ length: n }, (_, k) => (list[k] ? one(list[k], k) : free));
  const halves = [['tiles', tiles, row(tiles, crowns, crown, '<i class="slot"></i>')]];
  if (pockets) halves.push(['pockets', pockets, row(pockets, boosters, booster, '<i class="slot"><img src="img/boosters/empty.webp" alt="" draggable="false"></i>')]);
  const box = (cls, n, list) => `<div class="${cls}" style="--n:${n}">${list.join('')}</div>`;
  node.style.setProperty('--all', tiles + pockets);
  node.classList.toggle('alone', !pockets);
  if (!keep) { node.innerHTML = halves.map((half) => box(...half)).join(''); return; }
  refill(node, halves.map(([cls, n]) => box(cls, n, [])));
  halves.forEach(([, , list], k) => refill(node.children[k], list));
}
/**
 * Fills `box` with these pieces of HTML, each of them one element. One that is there already and hasn't changed stays as it
 * is, so its pictures and whatever it is doing go on, also when there are more or fewer in front of it now. Gives back the
 * elements that are new.
 */
export function refill(box, pieces) {
  const made = [];
  let at = box.firstElementChild;
  const drop = (end) => { while (at !== end) { const next = at.nextElementSibling; at.remove(); at = next; } };
  for (const piece of pieces) {
    let old = at;
    while (old && old.piece !== piece) old = old.nextElementSibling;
    if (old) { drop(old); at = old.nextElementSibling; continue; } // what stood in front of it is gone
    if (at) at.insertAdjacentHTML('beforebegin', piece); else box.insertAdjacentHTML('beforeend', piece);
    const node = at ? at.previousElementSibling : box.lastElementChild;
    node.piece = piece;
    made.push(node);
  }
  drop(null);
  return made;
}

// ---------------------------------------------------------------- tokens


/** For White, Green, Purple, Black and Gold: the disc, the rim, the side, the notches and the star. */
const TOKEN_LOOK = [
  ['#ffffff', '#e3eafb', '#8f9fca', '#4f7dff', '#9db0de'],
  ['#c6ff9c', '#30c552', '#0a6d31', '#ffffff', '#1ba045'],
  ['#e9c8ff', '#a34ffc', '#541aa6', '#ffffff', '#7d2ddb'],
  ['#4d5688', '#252c58', '#0a0d2b', '#ffd23a', '#ffd23a'],
  ['#fff8c4', '#ffc41c', '#a85f00', '#ffffff', '#ee8d00'],
];
/** An arcade token. `n` is its number, from 1. */
export function tokenArt(n) {
  const [disc, rim, side, notch, star] = TOKEN_LOOK[n - 1];
  const dot = (y, r, color) => `<circle cx="32" cy="${y}" r="${r}" fill="${color}"/>`;
  const notches = Array.from({ length: 8 }, (_, i) => `<rect x="27" y="4.5" width="10" height="8.5" rx="2" fill="${notch}" transform="rotate(${i * 45} 32 32)"/>`).join('');
  return `<svg class="token" viewBox="0 0 64 68" aria-hidden="true">${dot(36, 31, '#14184a')}${dot(32, 31, '#14184a')}${dot(36, 28, side)}${dot(32, 28, rim)}${notches}${dot(32, 18.5, side)}${dot(33, 17, disc)}<path d="${starPath(32, 34, 11.5, 0.52)}" fill="${star}" stroke="${star}" stroke-width="3" stroke-linejoin="round"/></svg>`;
}

// ---------------------------------------------------------------- small pictures for the shop

const art = (inner, cls) => `<svg class="art ${cls}" viewBox="0 0 64 64" aria-hidden="true">${inner}</svg>`;
export const PIP = art(`<path d="${starPath(32, 34, 26, 0.5)}" fill="#fff4c2" stroke="#b86a00" stroke-width="6" stroke-linejoin="round"/>`, 'pip');
export const ROUND = art('<path d="M6.35 27.02A26.13 26.13 0 0 1 48.8 11.98M57.65 36.98A26.13 26.13 0 0 1 15.2 52.02" fill="none" stroke="#14184a" stroke-width="9.6" stroke-linecap="round"/><path d="M54.04 20.36V4.55L37 20.36zM9.96 43.64V59.45L27 43.64z" fill="#14184a" stroke="#14184a" stroke-width="4.27" stroke-linejoin="round"/>', 'reroll');
export const CHEVRON = art('<path d="M22 12l20 20-20 20" fill="none" stroke="#14184a" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/><path d="M22 12l20 20-20 20" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>', 'chevron');
/**
 * A pack: two copies of its painting, the bag and the strip on top that tears off. Where it tears differs with its size,
 * in parts of its height.
 */
const RIP = { normal: 15.89, chunk: 11.02, cluster: 8.71 };
export const packFile = (id, size = 'normal') => `packs/${id}${size === 'normal' ? '' : `-${size}`}`;
export const packArt = (id, size = 'normal') => { const img = (cls) => `<img class="${cls}" src="img/${packFile(id, size)}.webp" alt="" draggable="false">`; return `<span class="foil" style="--rip:${RIP[size]}%">${img('bag')}${img('lid')}</span>`; };
export const PACK_TINT = { patterns: ['#ffd06b', '#f57a12'], boosters: ['#d8a2ff', '#8a35ee'], tiles: ['#7ff0dc', '#13a99c'], chaos: ['#ff8a9e', '#d61f45'] };
/** Twinkling stars scattered over a box. The same `seed` always gives the same sky. */
export function sparkles(n, seed = 7) {
  let s = seed;
  const r = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  return `<div class="sparks" aria-hidden="true">${Array.from({ length: n }, () => `<i style="left:${(r() * 96 + 2).toFixed(1)}%;top:${(r() * 96 + 2).toFixed(1)}%;--s:${(7 + r() * 9).toFixed(1)}px;--d:${(-r() * 4).toFixed(2)}s;--t:${(1.8 + r() * 2.2).toFixed(2)}s"></i>`).join('')}</div>`;
}
