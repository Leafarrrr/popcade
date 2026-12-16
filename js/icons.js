// Turns the art into things a page can show: stickers, buttons' icons and foil packs.
import { B, Bd, G, Gd, Gl, K, P, Pd, Pl, R, Rd, Rl, STICKERS, Y, Yd, Yl, dot, line, mini, starPath, twinkle } from './stickers.js';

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

export const hasSticker = (id) => !!STICKERS[id];
export const sticker = (id) => {
  const art = STICKERS[id] || '';
  return `<svg class="sticker" viewBox="-3 -3 70 70" aria-hidden="true"><g class="drop">${art}</g><g class="halo">${art}</g><g>${art}</g></svg>`;
};
/** The same sticker as an image, to draw on a canvas. */
const images = {};
export function stickerImage(id) {
  if (!images[id]) {
    const style = '.h *{fill:#fff;stroke:#fff;stroke-width:7;stroke-linejoin:round;stroke-linecap:round}.h [fill=none]{fill:none;stroke-width:10}';
    images[id] = new Image();
    images[id].src = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="210" height="210" viewBox="-3 -3 70 70"><style>${style}</style><g class="h">${STICKERS[id]}</g>${STICKERS[id]}</svg>`)}`;
  }
  return images[id];
}

// ---------------------------------------------------------------- foil packs

// band: the crimped strips at the top and bottom; lite: the row of stars.
export const PACK_LOOK = {
  blocks: { colors: ['#6fdcff', '#1670f5'], dark: '#0a3fb4', band: '#d2f3ff', lite: '#c4f1ff', label: 'Blocks' },
  effects: { colors: ['#ff9ae2', '#e02f9c'], dark: '#8f0f68', band: '#ffdcf3', lite: '#ffd0f0', label: 'Effects' },
  patterns: { colors: ['#ffd95c', '#ff8412'], dark: '#b04400', band: '#fff0bc', lite: '#ffe56b', label: 'Patterns' },
  boosters: { colors: ['#cf9dff', '#7426ea'], dark: '#3c0d9c', band: '#eedcff', lite: '#e6cbff', label: 'Boosters' },
};
const SET = { r: [Rl, R, Rd], y: [Yl, Y, Yd], g: [Gl, G, Gd], b: ['#63d6ff', B, Bd], p: [Pl, P, Pd], n: ['#343f9c', '#27318a', '#1a2266'] };
const EMBLEM = {
  blocks: `${mini(26, 34, 17, SET.r)}${mini(43, 34, 17, SET.y)}${mini(26, 51, 17, SET.g)}${mini(43, 51, 17, SET.p)}`,
  effects: `${mini(24.5, 32, 37, SET.p)}${twinkle(43, 49, 17)}${twinkle(60, 35, 7, Yl)}${twinkle(27, 66, 6, Yl)}`,
  patterns: `<rect x="23.5" y="29.5" width="39" height="39" rx="8" fill="${K}"/>${['pbp', 'ryg', 'bpb'].map((row, r) => [...row].map((ch, c) => mini(25.25 + c * 12, 31.25 + r * 12, 11.5, SET[ch])).join('')).join('')}`,
  boosters: `<g transform="translate(17.5 25) scale(.6)">${STICKERS.hammer}</g><g transform="translate(37 40) scale(.5)">${STICKERS.doubleup}</g>`,
};
const zig = (y, dir) => Array.from({ length: 11 }, (_, i) => `L${(3 + (i + 0.5) * 7.27).toFixed(1)} ${y + dir * 4}L${(3 + (i + 1) * 7.27).toFixed(1)} ${y}`).join('');
// Light rays from the middle of the emblem, turned slowly by the stylesheet.
const RAYS = Array.from({ length: 12 }, (_, k) => {
  const a = ((k * 30 - 90) * Math.PI) / 180;
  const at = (t) => `${(43 + 95 * Math.cos(t)).toFixed(1)} ${(45 + 95 * Math.sin(t)).toFixed(1)}`;
  return `M43 45L${at(a)}L${at(a + 0.25)}Z`;
}).join('');
let packNo = 0;

/** A foil pack. The top strip is its own group (.lid) so it can be torn off. */
export function packArt(kind) {
  const { colors: [a, b], dark, band, lite, label } = PACK_LOOK[kind];
  const id = `pk${packNo++}`;
  const crimp = (y) => Array.from({ length: 13 }, (_, i) => `<path d="M${7 + i * 6} ${y}v9" stroke="${dark}" stroke-width="2" opacity=".3"/>`).join('');
  const edge = zig(112, 1).split('L').reverse().filter(Boolean).map((p) => `L${p}`).join('');
  const bag = `M3 19H83V112${edge}L3 112z`;
  const lid = `M3 9${zig(9, -1)}L83 22H3z`;
  const stars = [17.5, 29, 40.5, 52, 63.5].map((x) => `<path d="${starPath(x + 2.5, 93, 3.7, 0.5)}" fill="${lite}"/>`).join('');
  return `<svg viewBox="0 0 86 124" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2=".3" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient><clipPath id="${id}c"><path d="${bag}"/></clipPath></defs>
    <g class="bag"><path d="${bag}" fill="${K}" stroke="${K}" stroke-width="6" stroke-linejoin="round" transform="translate(0 3)"/><path d="${bag}" fill="url(#${id})" stroke="${K}" stroke-width="5" stroke-linejoin="round" paint-order="stroke"/>
      <g clip-path="url(#${id}c)"><path class="burst" d="${RAYS}" fill="#fff" opacity=".2"/><path d="M3 24L60 19H83L28 100H3z" fill="#fff" opacity=".12"/><path d="M66 19h9L22 100h-9z" fill="#fff" opacity=".2"/>
        <path d="M3 101H83V124H3z" fill="${band}"/>${crimp(103)}<path d="M3 101H83" stroke="${dark}" stroke-width="2" opacity=".4"/></g>
      <circle cx="43" cy="47" r="27" fill="${dark}" opacity=".35"/><circle cx="43" cy="45" r="26" fill="#fff7e8" stroke="${dark}" stroke-opacity=".3" stroke-width="2"/><g transform="translate(0 -4)">${EMBLEM[kind]}</g>
      ${stars}<g class="glints">${twinkle(13, 31, 4.6, '#fff')}${twinkle(73, 66, 3.8, '#fff')}${twinkle(72, 27, 3, '#fff')}</g>
      <text x="43" y="85.5" text-anchor="middle" font-family="Popcade" font-size="${label.length > 7 ? 14.5 : 16.5}" fill="#fff" stroke="${K}" stroke-width="5" stroke-linejoin="round" paint-order="stroke">${label}</text></g>
    <g class="lid" style="transform-box:fill-box;transform-origin:50% 100%"><path d="${lid}" fill="${band}" stroke="${K}" stroke-width="5" stroke-linejoin="round" paint-order="stroke"/>${crimp(10)}</g></svg>`;
}

// ---------------------------------------------------------------- tokens

// For each token: its inner disc, its rim, its side, the notches and the star.
const TOKEN_LOOK = [
  ['#ffffff', '#e3eafb', '#8f9fca', '#4f7dff', '#9db0de'],
  ['#b5f0ff', '#2f9dff', '#0a4fae', '#ffffff', '#1a7be0'],
  ['#c6ff9c', '#30c552', '#0a6d31', '#ffffff', '#1ba045'],
  ['#ffc0b4', '#fb3b50', '#8f0f33', '#ffffff', '#d81f42'],
  ['#e9c8ff', '#a34ffc', '#541aa6', '#ffffff', '#7d2ddb'],
  ['#ffe0a3', '#ff8c1a', '#a84300', '#ffffff', '#e86a00'],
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
export const icon = (id) => `<svg class="icon" viewBox="0 0 64 64" aria-hidden="true">${UI[id] || ''}</svg>`;

/** Each tile and booster sits on its own color, picked to make its sticker stand out. */
const SUN = ['#ffe25a', '#ffb01c']; const SKY = ['#7be3ff', '#2a95f8']; const SEA = ['#5aa6ff', '#2a50e6']; const LEAF = ['#9af07a', '#2fbf4c'];
const ROSE = ['#ff9ad2', '#ee4a9a']; const CORAL = ['#ff8f78', '#f03a52']; const ORANGE = ['#ffb96b', '#f8791c']; const TEAL = ['#6fe0d2', '#12a7b4'];
const NIGHT = ['#7b6bff', '#3a22c9']; const VIOLET = ['#b98bff', '#7a3ff0'];
export const BACK = {
  bubblewrap: SUN, megaphone: SKY, cherrypop: SUN, lemonpop: NIGHT, limepop: ROSE, berrypop: ORANGE, grapepop: LEAF, straw: SKY, boomerang: LEAF, marbles: SUN,
  yoyo: ROSE, sparkler: NIGHT, tipjar: ROSE, piggy: LEAF, detector: TEAL, train: LEAF, soda: TEAL, scoops: SKY, pinwheel: VIOLET, balloon: SUN,
  cat: SKY, trampoline: LEAF, lunchbox: TEAL, disco: NIGHT, roller: SUN, record: SKY, backpack: ORANGE, beanstalk: SKY, jackbox: CORAL, alarm: SKY, glowstick: NIGHT,
  claw: VIOLET, recycler: LEAF, trophy: CORAL, pinball: SEA, wagon: LEAF, parachute: SKY, camera: ORANGE, wrecker: ROSE, comic: CORAL, coaster: SKY,
  spinner: VIOLET, robot: SUN, magnet: SKY, champ: CORAL, rocket: SEA, kaleido: TEAL, pinata: SKY, popcorn: SEA,
  hammer: SKY, fresh: SUN, doubleup: VIOLET, patch: ROSE, spare: SEA, filler: SUN, paint: ORANGE, copycat: TEAL, wand: SEA,
};
