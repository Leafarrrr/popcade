// Turns the art into things a page can show: stickers, buttons' icons and foil packs.
import { CHAMPS } from './champs.js';
import { BOOSTERS, BOSSES, CHAOS, FINAL_BOSS, POWERS } from './content.js';
import { K, R, STICKERS, W, Y, Yd, Yl, dot, line, starPath } from './stickers.js';
import { TILE, TILES } from './tiles.js';

// The painted crowns, in img/tiles: every one of them. A crown left off this list wears a badge with its initials.
const PAINTED = new Set(`
  abacus alarm album antfarm anvil avalanche backpack balloon baton battery beachball beadjar
  beanstalk bell bento berrypop boomerang bowling bracelet brush bubblewrap bulldozer buzzer camera
  capsule cart cassette cat chameleon champ checkerboard chemistry cherrypop chest claw clover
  coaster coinslot collector colorbomb comic compass confetti cooker copier crayons crystalball
  cubby cuckoo dartboard detector disco domino drumpad drumroll duck duster dye earthquake easel egg
  emergency encyclopedia fannypack fireworks flashcards forklift garagesale genie glitterbomb
  glowstick gong grabbag grapepop gumball gumdrop hermit hulahoop hummingbird jackbox jellybeans
  jellymold jumprope kaleido lemonade lemonpop licorice limepop lunchbox magichat magnet magnifier
  marbles matryoshka megaphone meteor metronome mirror moneytree mousetrap nightlight papercrown
  parachute pawnshop peashooter pencilcase periscope piggy piledriver pinata pinball pins pinwheel
  polish popcorn prism puppet purse pushpin racecar raffle record recycler reportcard rhinestones
  robot rocket roller safetynet sardines scoops sequins shredder shuffler skates slingshot slinky
  snooze snowglobe socks soda sparkler spinner spraycan sprinkles stainedglass stamp starstickers
  steamroller stopwatch straw swapmeet swiss tally teddy telescope tightrope timemachine tipjar
  tradingcards train trampoline treasuremap trophy tweezers unicorn vault vending volcano wagon
  walkie waterpistol windup wishbone wishingstar wrecker yoyo
  gluepot slimejar shoes lootbag pickaxe blindfold top shades pictureframe yolk wateringcan giantsack
  tophat gavel popper glove skeletonkey scepter thermos sugarbowl locket trafficlight paintballoon
  cardboardbox loadeddice whiteglove playertwo
`.trim().split(/\s+/));

// The painted pictures, one file each. What has none keeps its drawing from stickers.js.
// Every boss is painted too (Taxman and the Lock on sheet 62, the map champions on sheet 60); their drawings
// stay in stickers.js only as a fallback. So does every booster's but the Trash Monster's, which was painted from
// the start (sheet 75). The erase animation still draws its own rubber ('rubber' in stickers.js), not the whole badge.
const PICS = {};
for (const [list, folder] of [[TILES.filter((t) => PAINTED.has(t.id)), 'tiles'], [BOOSTERS, 'boosters'], [CHAOS, 'boosters'], [POWERS, 'powers'], [[...BOSSES, FINAL_BOSS], 'bosses'], [CHAMPS, 'bosses']]) {
  for (const { id } of list) PICS[id] = `img/${folder}/${id}.webp`;
}

const UI = {
  coin: `${dot(32, 35, 27, '#a85c00')}${dot(32, 31, 27, Y)}${dot(32, 31, 20.5, Yl)}<path d="${starPath(32, 32, 15.5, 0.52)}" fill="${Yd}" stroke="${Yd}" stroke-width="3" stroke-linejoin="round"/>`,
  swap: `<path d="M10 28C12 14 27 7 39 13l4-7 7 19-19 1 4-6c-8-3-14 0-16 8zM54 36c-2 14-17 21-29 15l-4 7-7-19 19-1-4 6c8 3 14 0 16-8z" fill="currentColor"/>`,
  bag: `<path d="M20 22c-9 8-13 18-13 25 0 8 5 12 25 12s25-4 25-12c0-7-4-17-13-25z" fill="currentColor"/><path d="M17 6c5 4 8 4 15 0 7 4 10 4 15 0-1 6-4 9-5 12H22c-1-3-4-6-5-12z" fill="currentColor"/>`,
  sound: `<path d="M8 24h11L34 11v42L19 40H8z" fill="currentColor"/>${line('M43 23c5 5 5 13 0 18M50 15c9 9 9 25 0 34', 'currentColor', 5.5)}`,
  mute: `<path d="M8 24h11L34 11v42L19 40H8z" fill="currentColor"/>${line('M43 25l14 14M57 25L43 39', 'currentColor', 6)}`,
  reroll: line('M50 24A21 21 0 1 0 53 36M51 9v16H35', 'currentColor', 7.5),
  next: line('M12 32h36M34 15l17 17-17 17', 'currentColor', 9),
  back: line('M52 32H16M30 15L13 32l17 17', 'currentColor', 9),
  left: line('M40 12L20 32l20 20', 'currentColor', 10),
  right: line('M24 12l20 20-20 20', 'currentColor', 10),
  close: line('M15 15l34 34M49 15L15 49', 'currentColor', 10),
  check: line('M11 34l14 14 28-32', 'currentColor', 10),
  pause: `<rect x="11" y="9" width="15" height="46" rx="6" fill="currentColor"/><rect x="38" y="9" width="15" height="46" rx="6" fill="currentColor"/>`,
  play: `<path d="M17 12c0-4 3.5-6 7-4l31 19.5c3.5 2.3 3.5 6.7 0 9L24 56c-3.5 2-7 0-7-4z" fill="currentColor"/>`,
  gear: `<path d="M27 4h10l1.6 7.2 5.2 2.2 6.3-4 7 7-4 6.3 2.2 5.2L62 29.5v8l-6.7 1.6-2.2 5.2 4 6.3-7 7-6.3-4-5.2 2.2L37 62H27l-1.6-6.2-5.2-2.2-6.3 4-7-7 4-6.3-2.2-5.2L2 37.5v-8l6.7-1.6 2.2-5.2-4-6.3 7-7 6.3 4 5.2-2.2zM32 22.5a11 11 0 1 0 0 22 11 11 0 0 0 0-22z" fill="currentColor" fill-rule="evenodd"/>`,
  help: `${line('M20 22c0-8 5.5-12 12-12s12.5 4 12.5 11c0 9-12 9-12 18', 'currentColor', 9)}${dot(32.5, 54, 5.6, 'currentColor')}`,
  share: `${line('M32 40V9M20 20L32 8l12 12', 'currentColor', 8)}${line('M16 31h-4v24h40V31h-4', 'currentColor', 8)}`,
  trash: `<path d="M13 23h38l-3 33a6 6 0 0 1-6 5H22a6 6 0 0 1-6-5zM8 12h16l3-6h10l3 6h16v7H8z" fill="currentColor"/>`,
  grid: `<rect x="7" y="7" width="22" height="22" rx="6" fill="currentColor"/><rect x="35" y="7" width="22" height="22" rx="6" fill="currentColor"/><rect x="7" y="35" width="22" height="22" rx="6" fill="currentColor"/><rect x="35" y="35" width="22" height="22" rx="6" fill="currentColor"/>`,
  lines: `<rect x="5" y="8" width="54" height="13" rx="5" fill="currentColor"/><rect x="5" y="43" width="54" height="13" rx="5" fill="currentColor"/>${[5, 24.5, 44].map((x) => `<rect x="${x}" y="25.5" width="15" height="13" rx="5" fill="currentColor" opacity=".45"/>`).join('')}`,
  phone: `<path d="M20 2h24a7 7 0 0 1 7 7v46a7 7 0 0 1-7 7H20a7 7 0 0 1-7-7V9a7 7 0 0 1 7-7zM20 11v36h24V11zM32 51a3.3 3.3 0 1 0 0 6.6A3.3 3.3 0 0 0 32 51z" fill="currentColor" fill-rule="evenodd"/>${line('M32 21v16M24 29h16', 'currentColor', 6)}`,
  day: `<path d="M13 9h38a7 7 0 0 1 7 7v36a7 7 0 0 1-7 7H13a7 7 0 0 1-7-7V16a7 7 0 0 1 7-7zM14 26v25h36V26z" fill="currentColor" fill-rule="evenodd"/>${line('M20 5v9M44 5v9', 'currentColor', 7)}<path d="${starPath(32, 39, 9.5)}" fill="currentColor"/>`,
  star: `<path d="${starPath(32, 35, 28, 0.52)}" fill="currentColor" stroke="currentColor" stroke-width="5" stroke-linejoin="round"/>`,
  bolt: `<path d="M37 3L11 35h16l-6 26 29-36H33z" fill="currentColor" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/>`,
  lock: `<rect x="12" y="28" width="40" height="30" rx="8" fill="currentColor"/>${line('M21 28v-7a11 11 0 0 1 22 0v7', 'currentColor', 6.5)}`,
};

export const hasSticker = (id) => !!(PICS[id] || STICKERS[id] || TILE[id]);
/** True when the sticker is a painted picture, not a drawing from stickers.js. */
export const painted = (id) => !!PICS[id];
export const sticker = (id) => {
  if (PICS[id]) return `<img class="sticker pic" src="${PICS[id]}" alt="" draggable="false">`;
  if (!STICKERS[id] && TILE[id]) return crownBadge(id);
  const art = STICKERS[id] || '';
  return `<svg class="sticker" viewBox="-3 -3 70 70" aria-hidden="true"><g class="drop">${art}</g><g class="halo">${art}</g><g>${art}</g></svg>`;
};
/** The same sticker as an image, to draw on a canvas. */
const images = {};
export function stickerImage(id) {
  if (!images[id]) {
    images[id] = new Image();
    if (PICS[id]) images[id].src = PICS[id];
    else {
      const style = '.h *{fill:#fff;stroke:#fff;stroke-width:7;stroke-linejoin:round;stroke-linecap:round}.h [fill=none]{fill:none;stroke-width:10}';
      images[id].src = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="210" height="210" viewBox="-3 -3 70 70"><style>${style}</style><g class="h">${STICKERS[id]}</g>${STICKERS[id]}</svg>`)}`;
    }
  }
  return images[id];
}

// ---------------------------------------------------------------- crowns with no picture yet

const SMALL_WORDS = new Set(['a', 'an', 'in', 'of', 'the']);
/** "Pea Shooter" gives PS, "Metronome" gives M. */
export function initials(name) {
  const words = name.replace(/['\u2019]s\b/g, '').split(/[\s-]+/).filter((w) => /\w/.test(w) && !SMALL_WORDS.has(w.toLowerCase()));
  return (words.length > 1 ? words[0][0] + words[words.length - 1][0] : (words[0] || '?')[0]).toUpperCase();
}

const CROWN = 'M15 27L11.5 10l10 8L32 6.5l10.5 11.5 10-8L49 27z';
const badges = {};
/** A gold crown over the crown's initials. It sits on its build's colors: see colorsOf in ui.js. */
function crownBadge(id) {
  if (!badges[id]) {
    const text = initials(TILE[id].name);
    const word = (dy, fill) => `<text x="32" y="${58 + dy}" font-size="${text.length > 1 ? 29 : 34}" text-anchor="middle" fill="${fill}" stroke="${K}" stroke-width="7" stroke-linejoin="round" paint-order="stroke">${text}</text>`;
    badges[id] = `<svg class="sticker crownart" viewBox="0 0 64 64" aria-hidden="true">
      <path d="${CROWN}" transform="translate(0 2.6)" fill="${K}" stroke="${K}" stroke-width="5" stroke-linejoin="round" opacity=".3"/>
      <path d="${CROWN}" fill="${Y}" stroke="${K}" stroke-width="3.4" stroke-linejoin="round"/>
      <path d="M14.5 23.5h35" stroke="${Yd}" stroke-width="3"/><path d="M16 14.5l3 8.5" stroke="${Yl}" stroke-width="2.6" stroke-linecap="round"/>
      ${dot(11.5, 10, 3, R)}${dot(32, 6.5, 3.2, W)}${dot(52.5, 10, 3, R)}
      <g opacity=".32">${word(2.8, K)}</g>${word(0, W)}
    </svg>`;
  }
  return badges[id];
}

// ---------------------------------------------------------------- foil packs

// The colors of each kind of pack, the same as its foil: behind the cards while it opens, and on
// the shop's cards of the same kind. The order sets the cover's class, pack0 to pack5.
export const PACK_LOOK = {
  blocks: { colors: ['#6fdcff', '#1670f5'], label: 'Blocks' },
  effects: { colors: ['#ff9ad2', '#e8318c'], label: 'Effects' },
  patterns: { colors: ['#ffd06b', '#f57a12'], label: 'Patterns' },
  boosters: { colors: ['#d8a2ff', '#8a35ee'], label: 'Boosters' },
  tiles: { colors: ['#7ff0dc', '#13a99c'], label: 'Crowns' },
  chaos: { colors: ['#ff8a9e', '#d61f45'], label: 'Chaos' },
};

// Where the crimped strip at the top ends (the middle of the seal under it), as a share of the
// picture's height. Bigger packs fill more of their picture, so their strip starts higher.
const RIP = { normal: 15.89, chunk: 11.02, cluster: 8.71 };

/**
 * A foil pack: its picture twice. The top copy shows only the crimped strip (.lid), so it can be
 * torn off. `size`: normal, chunk or cluster.
 */
export function packArt(kind, size = 'normal') {
  const rip = RIP[size] || RIP.normal;
  const file = `img/packs/${kind}${rip === RIP.normal ? '' : `-${size}`}.webp`;
  const pic = (cls) => `<img class="${cls}" src="${file}" alt="" draggable="false">`;
  return `<span class="foil" style="--rip:${rip}%" aria-hidden="true">${pic('bag')}${pic('lid')}</span>`;
}

// ---------------------------------------------------------------- tokens

// For each token, White, Green, Purple, Black and Gold: its inner disc, its rim, its side, the notches and the star.
const TOKEN_LOOK = [
  ['#ffffff', '#e3eafb', '#8f9fca', '#4f7dff', '#9db0de'],
  ['#c6ff9c', '#30c552', '#0a6d31', '#ffffff', '#1ba045'],
  ['#e9c8ff', '#a34ffc', '#541aa6', '#ffffff', '#7d2ddb'],
  ['#4d5688', '#252c58', '#0a0d2b', '#ffd23a', '#ffd23a'],
  ['#fff8c4', '#ffc41c', '#a85f00', '#ffffff', '#ee8d00'],
];

/** An arcade token. `n` is its number, from 1. */
export function tokenArt(n) {
  const [disc, rim, side, notch, mark] = TOKEN_LOOK[n - 1];
  const notches = Array.from({ length: 8 }, (_, i) => `<rect x="27" y="4.5" width="10" height="8.5" rx="2" fill="${notch}" transform="rotate(${i * 45} 32 32)"/>`).join('');
  return `<svg class="token" viewBox="0 0 64 68" aria-hidden="true">${dot(32, 36, 31, K)}${dot(32, 32, 31, K)}${dot(32, 36, 28, side)}${dot(32, 32, 28, rim)}${notches}${dot(32, 32, 18.5, side)}${dot(32, 33, 17, disc)}<path d="${starPath(32, 34, 11.5, 0.52)}" fill="${mark}" stroke="${mark}" stroke-width="3" stroke-linejoin="round"/></svg>`;
}

export const ICONS = Object.keys(UI);
export const icon = (id) => (id === 'coin'
  ? '<img class="icon coin" src="img/icons/coin.webp" alt="" draggable="false">'
  : `<svg class="icon" viewBox="0 0 64 64" aria-hidden="true">${UI[id] || ''}</svg>`);

/** Each painted crown and booster sits on its own color, picked to make its sticker stand out. */
const SUN = ['#ffe25a', '#ffb01c']; const SKY = ['#7be3ff', '#2a95f8']; const SEA = ['#5aa6ff', '#2a50e6']; const LEAF = ['#9af07a', '#2fbf4c'];
const ROSE = ['#ff9ad2', '#ee4a9a']; const CORAL = ['#ff8f78', '#f03a52']; const ORANGE = ['#ffb96b', '#f8791c']; const TEAL = ['#6fe0d2', '#12a7b4'];
const NIGHT = ['#7b6bff', '#3a22c9']; const VIOLET = ['#b98bff', '#7a3ff0'];
export const BACK = {
  bubblewrap: SUN, megaphone: SKY, cherrypop: SUN, lemonpop: NIGHT, limepop: ROSE, berrypop: ORANGE, grapepop: LEAF, straw: SKY, boomerang: LEAF, marbles: SUN,
  yoyo: SKY, sparkler: NIGHT, tipjar: ROSE, piggy: LEAF, detector: TEAL, train: LEAF, soda: TEAL, scoops: SKY, pinwheel: VIOLET, balloon: SUN,
  cat: SKY, trampoline: LEAF, lunchbox: TEAL, disco: NIGHT, roller: SUN, record: SKY, backpack: ORANGE, beanstalk: SKY, jackbox: CORAL, alarm: SKY, glowstick: NIGHT,
  claw: VIOLET, recycler: SKY, trophy: CORAL, pinball: SEA, wagon: LEAF, parachute: SKY, camera: TEAL, wrecker: ROSE, comic: CORAL, coaster: SKY,
  spinner: VIOLET, robot: SUN, magnet: SKY, champ: CORAL, rocket: SEA, kaleido: TEAL, pinata: SKY, popcorn: SUN,
  // The crowns painted for 2.6.1: each one's color is the one furthest from the colors of its picture.
  peashooter: ROSE, jumprope: TEAL, metronome: LEAF, tally: LEAF, waterpistol: VIOLET, slinky: LEAF, bell: NIGHT,
  duster: SEA, bowling: LEAF, volcano: SKY, cooker: TEAL, tightrope: NIGHT, sardines: CORAL, slingshot: VIOLET,
  safetynet: LEAF, brush: SEA, dye: SUN, chameleon: VIOLET, spraycan: LEAF, licorice: SKY, easel: NIGHT,
  gumball: LEAF, crayons: TEAL, confetti: VIOLET, beachball: VIOLET, sprinkles: LEAF, stainedglass: CORAL,
  prism: ROSE, unicorn: LEAF, jellybeans: LEAF, antfarm: SEA, gumdrop: SKY, tweezers: TEAL, mousetrap: TEAL,
  abacus: TEAL, matryoshka: VIOLET, anvil: ROSE, bulldozer: NIGHT, stamp: SEA, bento: SKY, piledriver: SKY,
  steamroller: NIGHT, meteor: SEA, gong: NIGHT, treasuremap: VIOLET, dartboard: VIOLET, starstickers: LEAF,
  telescope: VIOLET, hulahoop: SUN, compass: SEA, magnifier: ROSE, snowglobe: LEAF, polish: ROSE, battery: ROSE,
  sequins: SKY, beadjar: LEAF, jellymold: NIGHT, clover: CORAL, rhinestones: TEAL, bracelet: SKY, glitterbomb: TEAL,
  chest: NIGHT, periscope: ROSE, shredder: ORANGE, cubby: VIOLET, pins: LEAF, fannypack: TEAL, shuffler: SEA,
  crystalball: TEAL, raffle: SEA, purse: NIGHT, cart: TEAL, lemonade: SKY, vault: ROSE, moneytree: SEA,
  pencilcase: ROSE, grabbag: SKY, windup: VIOLET, capsule: LEAF, magichat: TEAL, album: TEAL, chemistry: ORANGE,
  copier: CORAL, fireworks: LEAF, genie: ROSE, skates: SEA, nightlight: SKY, snooze: LEAF, stopwatch: CORAL,
  racecar: VIOLET, cuckoo: NIGHT, timemachine: SKY, walkie: VIOLET, flashcards: SUN, reportcard: NIGHT,
  drumpad: VIOLET, cassette: CORAL, tradingcards: LEAF, encyclopedia: ROSE, papercrown: NIGHT, egg: SEA,
  collector: NIGHT, swapmeet: VIOLET, garagesale: SEA, socks: SUN, hermit: NIGHT, mirror: ROSE, baton: LEAF,
  puppet: SKY, domino: ORANGE, avalanche: ORANGE, colorbomb: TEAL, earthquake: VIOLET, buzzer: SEA, checkerboard: SKY,
  hummingbird: ORANGE, drumroll: LEAF, pushpin: SKY, wishingstar: SEA, vending: LEAF, emergency: CORAL,
  coinslot: TEAL, pawnshop: NIGHT, forklift: VIOLET, duck: SEA, teddy: SKY, swiss: TEAL, wishbone: NIGHT,
  hammer: SKY, fresh: SUN, doubleup: VIOLET, patch: ROSE, spare: SEA, filler: SUN, paint: ORANGE, copycat: TEAL, wand: SEA, eraser: SKY,
  coinflip: SKY, blackhole: SKY, gravity: ORANGE, jackpot: VIOLET, devil: SUN, shrink: CORAL, sacrifice: TEAL, overtime: SUN, midas: VIOLET, dynamite: ROSE, monster: SUN,
};
