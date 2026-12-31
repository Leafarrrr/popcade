// Art for the full screens: the yellow block that cheers you on, its hands, big titles with depth,
// sparkles, small icons, map badges, stars for the levels, and the floating islands of the stage screen.
// Everything has the same thick dark outline as the buttons.
import { FONT, INK, square } from './art.js';
import { B, Bd, Bl, G, Gd, Gl, K, P, Pd, Pl, R, Rd, Rl, Y, Yd, Yl, dot, mini, starPath, twinkle } from './stickers.js';

let made = 0;
const key = (prefix) => `${prefix}${made++}`;
const svg = (box, inner, cls = '') => `<svg class="${cls}" viewBox="${box}" aria-hidden="true">${inner}</svg>`;
const stroke = (d, color, w, extra = '') => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
const shape = (d, fill, w = 5, extra = '') => `<path d="${d}" fill="${fill}" stroke="${K}" stroke-width="${w}" stroke-linejoin="round" ${extra}/>`;
const SET = { r: [Rl, R, Rd], y: [Yl, Y, Yd], g: [Gl, G, Gd], b: [Bl, B, Bd], p: [Pl, P, Pd] };
const gold = (id) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff07a"/><stop offset=".55" stop-color="#ffc61f"/><stop offset="1" stop-color="#f39a00"/></linearGradient>`;

// ---------------------------------------------------------------- the mascot

const MASCOT = { sad: 'over', music: 'settings', win: 'win' };

/**
 * The yellow block. `mood`: sad (a jester hat and a bandage), music (headphones) or win (a crown).
 * It stands on its feet, so a panel in front of it hides its legs.
 */
export const mascot = (mood) => `<img class="mascot ${mood}" src="img/mascot/${MASCOT[mood]}.webp" alt="" draggable="false">`;

/**
 * Two white mittens holding on to the edge of a panel, as in the Run Over mockup: rounded pills a little
 * tilted, white at the top shading to periwinkle, with two slanted lines between the fingers.
 * Drawn in a 190 × 30 box whose units are the mockup's CSS pixels.
 */
export const hands = () => {
  const g = key('h');
  const shade = `<linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6f4f8"/><stop offset=".3" stop-color="#ececf8"/><stop offset=".55" stop-color="#e0e3fc"/><stop offset=".8" stop-color="#cfdbff"/><stop offset=".94" stop-color="#c2d5ff"/><stop offset="1" stop-color="#cddfff"/></linearGradient>`;
  // [middle x, middle y, tilt in degrees, which way the finger lines lean]
  const hand = ([x, y, tilt, lean], i) => `<g transform="translate(${x} ${y}) rotate(${tilt})"><g class="hand h${i}">`
    + `<rect x="-16.5" y="-10.25" width="33" height="20.5" rx="10.25" fill="url(#${g})" stroke="${K}" stroke-width="5" paint-order="stroke"/>`
    + `${stroke(`M${-5.6 * lean} 1.5L${-6.2 * lean} 10.4M${5.2 * lean} 1.8L${4.7 * lean} 10.6`, '#7686b3', 1.6)}</g></g>`;
  return svg('0 0 190 30', `<defs>${shade}</defs>${[[24.75, 15.5, 6, 1], [165.25, 15.4, -7, -1]].map(hand).join('')}`, 'hands');
};

/** A music note for the headphones to float away: the big one, or the small one. */
export const note = (small) => `<img class="note" src="img/scenery/${small ? 'note2' : 'note1'}.webp" alt="" draggable="false">`;

// ---------------------------------------------------------------- big titles

const LETTERING = {
  white: { face: ['#ffffff', '#ffffff', '#cdeeff'], deep: '#6ea9ee' },
  gold: { face: ['#fff38a', '#ffd23a', '#ffa812'], deep: '#d06400' },
};
const probe = document.createElement('canvas').getContext('2d');

/** One letter with an outline and depth. `font` is a CSS font list; `line` and `deep` are the outline and the depth, in letter sizes. */
function letter(ch, size, look, { font = FONT, weight = '', line = 0.22, deep = 0.1 } = {}) {
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const s = size * dpr;
  probe.font = `${weight} ${s}px ${font}`;
  const wide = probe.measureText(ch).width;
  const pad = Math.ceil(s * 0.16);
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(wide + pad * 2);
  canvas.height = Math.ceil(s * 1.06 + pad * 2);
  const g = canvas.getContext('2d');
  g.font = `${weight} ${s}px ${font}`;
  g.lineJoin = 'round';
  const [x, y, depth] = [pad, pad + s * 0.78, s * deep];
  g.fillStyle = g.strokeStyle = INK;
  g.lineWidth = s * line;
  g.strokeText(ch, x, y + depth);
  g.fillText(ch, x, y + depth);
  g.strokeText(ch, x, y);
  g.fillStyle = look.deep;
  g.fillText(ch, x, y + depth * 0.75);
  const f = g.createLinearGradient(0, y - s * 0.7, 0, y);
  look.face.forEach((c, i) => f.addColorStop(i / (look.face.length - 1), c));
  g.fillStyle = f;
  g.fillText(ch, x, y);
  canvas.style.width = `${canvas.width / dpr}px`;
  canvas.style.height = `${canvas.height / dpr}px`;
  canvas.style.margin = `0 ${-pad / dpr}px`;
  return canvas;
}

/** A title: `parts` is a list of [words, 'white' or 'gold']. The size comes from the node's font size. */
export function title(parts) {
  const text = parts.map(([words]) => words).join(' ');
  return `<h2 class="big3d" aria-label="${text}" data-parts='${JSON.stringify(parts)}'></h2>`;
}

/** Titles with painted letters in img/titles, by their words. "Stage 4" is the painted word and a drawn number. */
const PAINTED_TITLES = { shop: 'shop', 'run over': 'runover', 'you win!': 'youwin', settings: 'settings' };
/** A painted word from img/titles. */
export const titlePic = (file, cls = '') => `<img class="tpic ${cls}" src="img/titles/${file}.webp" alt="" draggable="false">`;
/** A headline in painted letters, read out as `words`. */
export const paintedHead = (file, words, cls = '') => `<h2 class="headline pichead ${cls}" aria-label="${words}">${titlePic(file)}</h2>`;

/** Draws the titles placed with title(). Call once the node is on the page. */
export function paintTitles(root) {
  const nodes = [...root.querySelectorAll('.big3d[data-parts]')];
  const draw = () => nodes.forEach((node) => {
    if (!node.isConnected) return;
    const size = parseFloat(getComputedStyle(node).fontSize) || 48;
    const parts = JSON.parse(node.dataset.parts);
    const words = parts.map(([w]) => w).join(' ').toLowerCase();
    const stage = words.match(/^stage (\d+)$/);
    if (PAINTED_TITLES[words] || stage) {
      node.classList.add('painted');
      node.innerHTML = stage ? `<i style="--i:0">${titlePic('stage')}</i><b class="gap"></b>` : `<i style="--i:0">${titlePic(PAINTED_TITLES[words])}</i>`;
      // The stage number in gold, in the round heavy type of the buttons with a thinner outline, like the 4 of the mockup
      const ui = getComputedStyle(node).getPropertyValue('--ui').trim() || 'system-ui, sans-serif';
      [...(stage?.[1] || '')].forEach((d, k) => {
        const box = Object.assign(document.createElement('i'), { className: 'digit' });
        box.style.setProperty('--i', k + 1);
        box.append(letter(d, size, LETTERING.gold, { font: ui, weight: 900, line: 0.165, deep: 0.098 }));
        node.append(box);
      });
      return;
    }
    let i = 0;
    node.replaceChildren();
    parts.forEach(([words, look], k) => {
      if (k) node.append(Object.assign(document.createElement('b'), { className: 'gap' }));
      for (const ch of words.toUpperCase()) {
        if (ch === ' ') { node.append(Object.assign(document.createElement('b'), { className: 'gap' })); continue; }
        const box = document.createElement('i');
        box.style.setProperty('--i', i++);
        box.append(letter(ch, size, LETTERING[look]));
        node.append(box);
      }
    });
  });
  draw();
  // Canvas text has no fallback: if a font was still on its way, draw again once it is here.
  if (!document.fonts || !nodes.length) return;
  const ui = getComputedStyle(nodes[0]).getPropertyValue('--ui').trim();
  const late = [`20px ${FONT}`, ...(ui ? [`900 20px ${ui}`] : [])].filter((f) => !document.fonts.check(f));
  if (late.length) Promise.all(late.map((f) => document.fonts.load(f))).then(draw, () => {});
}

// ---------------------------------------------------------------- sparkles

/** Twinkling four-point stars scattered over a box. The same `seed` gives the same sky. */
export function sparkles(n, seed = 7) {
  let s = seed;
  const r = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  return `<div class="sparks" aria-hidden="true">${Array.from({ length: n }, () => `<i style="left:${(r() * 96 + 2).toFixed(1)}%;top:${(r() * 96 + 2).toFixed(1)}%;--s:${(7 + r() * 9).toFixed(1)}px;--d:${(-r() * 4).toFixed(2)}s;--t:${(1.8 + r() * 2.2).toFixed(2)}s"></i>`).join('')}</div>`;
}

// ---------------------------------------------------------------- small icons

const ICONS = {
  trophy: `${shape('M16 10h32v15c0 11-7 18-16 18s-16-7-16-18z', 'url(#GOLD)', 4.5)}${stroke('M16 15H8c0 10 4 15 10 16M48 15h8c0 10-4 15-10 16', K, 4.5)}${shape('M27 42h10l2 9H25z', Yd, 4)}${shape('M18 51h28a3 3 0 0 1 3 3v4H15v-4a3 3 0 0 1 3-3z', '#c97a00', 4)}${shape(starPath(32, 25, 8), '#ff9d1a', 2.5)}`,
  lines: `${[0, 1].map((r) => [0, 1, 2].map((c) => `<rect x="${5 + c * 16}" y="${24 + r * 16}" width="13" height="13" rx="3.5" fill="${r ? '#16a9e0' : '#3fe0f0'}" stroke="${K}" stroke-width="2.5"/>`).join('')).join('')}${twinkle(52, 14, 10, '#fff')}`,
  sweeps: `${shape(twinkle(25, 34, 22, '').match(/d="([^"]+)"/)[1], '#ffd23a', 3.5)}${shape(twinkle(50, 17, 11, '').match(/d="([^"]+)"/)[1], '#8fe2ff', 3)}${twinkle(52, 48, 7, '#fff')}`,
  dice: `<g transform="rotate(-10 32 32)">${shape('M16 8h32a8 8 0 0 1 8 8v32a8 8 0 0 1-8 8H16a8 8 0 0 1-8-8V16a8 8 0 0 1 8-8z', '#f3f5ff', 4.5)}<path d="M10 46V16a6 6 0 0 1 6-6" fill="none" stroke="#fff" stroke-width="3"/><rect x="8" y="44" width="48" height="12" rx="6" fill="#c9d0ec" opacity=".7"/>${[[20, 20], [44, 20], [32, 32], [20, 44], [44, 44]].map(([x, y]) => dot(x, y, 4.8, K)).join('')}</g>`,
  copy: `${stroke('M22 14h20a6 6 0 0 1 6 6v22', '#9fd8ff', 5)}<rect x="12" y="22" width="28" height="32" rx="6" fill="none" stroke="#9fd8ff" stroke-width="5"/>`,
  speaker: `${shape('M8 24h10l14-12v40L18 40H8z', '#ffd23a', 4)}${stroke('M40 24c4 5 4 11 0 16M47 17c8 9 8 21 0 30', '#ffd23a', 5)}`,
  // Two notes, beamed: the Music volume
  tune: `${stroke('M26 16v31M52 10v31', '#b8327f', 9)}${stroke('M26 16v31M52 10v31', '#ff8ad8', 5)}<path d="M23.5 11l31-7.5v11l-31 7.5z" fill="#ff8ad8" stroke="#b8327f" stroke-width="3" stroke-linejoin="round"/>
    <ellipse cx="17.5" cy="48" rx="10" ry="7.8" transform="rotate(-20 17.5 48)" fill="#ff8ad8" stroke="#b8327f" stroke-width="3"/><ellipse cx="43.5" cy="42" rx="10" ry="7.8" transform="rotate(-20 43.5 42)" fill="#ff8ad8" stroke="#b8327f" stroke-width="3"/>
    <ellipse cx="14" cy="45.5" rx="3.4" ry="2.2" transform="rotate(-20 14 45.5)" fill="#fff" opacity=".85"/><ellipse cx="40" cy="39.5" rx="3.4" ry="2.2" transform="rotate(-20 40 39.5)" fill="#fff" opacity=".85"/>`,
  shake: `${stroke('M10 20c-5 8-5 16 0 24M4 16c-7 11-7 21 0 32M54 20c5 8 5 16 0 24M60 16c7 11 7 21 0 32', '#f0a6ff', 4)}<g transform="rotate(-8 32 32)">${mini(16, 16, 32, SET.p)}<rect x="16" y="16" width="32" height="32" rx="8" fill="none" stroke="${K}" stroke-width="3.5"/></g>`,
  bolt: shape('M38 4L12 36h17l-6 24 29-34H35z', 'url(#GOLD)', 4),
  feather: `${shape('M52 6C30 8 16 22 14 44l6 2C30 40 44 28 52 6z', '#2ed3c6', 4)}${stroke('M48 12C36 24 24 36 10 56', K, 4.5)}${stroke('M44 16C36 24 28 32 18 46', '#a8fff4', 3)}`,
  buzz: `${shape('M24 8h16a6 6 0 0 1 6 6v36a6 6 0 0 1-6 6H24a6 6 0 0 1-6-6V14a6 6 0 0 1 6-6z', '#3fb4ff', 4)}<rect x="22" y="14" width="20" height="30" rx="3" fill="#bdeaff"/>${dot(32, 50, 2.6, K)}${stroke('M10 22l-4 5 4 5-4 5M54 22l4 5-4 5 4 5', '#5ee8ff', 3.5)}`,
  gear: `<path d="M27 4h10l1.6 7.2 5.2 2.2 6.3-4 7 7-4 6.3 2.2 5.2L62 29.5v8l-6.7 1.6-2.2 5.2 4 6.3-7 7-6.3-4-5.2 2.2L37 62H27l-1.6-6.2-5.2-2.2-6.3 4-7-7 4-6.3-2.2-5.2L2 37.5v-8l6.7-1.6 2.2-5.2-4-6.3 7-7 6.3 4 5.2-2.2zM32 22.5a11 11 0 1 0 0 22 11 11 0 0 0 0-22z" fill="#dce9ff" stroke="${K}" stroke-width="3" fill-rule="evenodd"/>${dot(32, 33.5, 7, '#3f7cf0')}`,
  // Two thick white arrows going round, each with a square-cornered head, as on the Retry button of the mockup
  retry: `${stroke('M14.1 30.4A18 18 0 0 1 41 16.4M49.9 33.6A18 18 0 0 1 23 47.6', '#fff', 7.5)}<path d="M50.8 4.7V23.5H33.7zM13.2 59.3V40.5H30.3z" fill="#fff" stroke="#fff" stroke-width="2" stroke-linejoin="round"/>`,
  chevron: `${stroke('M22 12l20 20-20 20', K, 14)}${stroke('M22 12l20 20-20 20', '#fff', 7)}`,
  // A short, thick arrow pointing left, for Back
  arrowback: `${stroke('M39 19L25 32l14 13', K, 19)}${stroke('M39 19L25 32l14 13', '#fff', 10)}`,
  // Two arrows chasing each other round, for Reroll
  sync: `${stroke('M15.9 36.5A17 17 0 0 1 45 21', K, 7)}<path d="M51.5 27.6L49.8 13.4 37.6 23.9z" fill="${K}" stroke="${K}" stroke-width="2.5" stroke-linejoin="round"/>${stroke('M48.1 23.5A17 17 0 0 1 19 39', K, 7)}<path d="M12.5 32.4L14.2 46.6 26.4 36.1z" fill="${K}" stroke="${K}" stroke-width="2.5" stroke-linejoin="round"/>`,
  // The Reroll button's arrows, traced from the shop mockup: two thick arcs round one middle, each ending in a square-cornered arrowhead
  reroll: `<path d="M6.35 27.02A26.13 26.13 0 0 1 48.8 11.98M57.65 36.98A26.13 26.13 0 0 1 15.2 52.02" fill="none" stroke="${K}" stroke-width="9.6" stroke-linecap="round"/><path d="M54.04 20.36V4.55L37 20.36zM9.96 43.64V59.45L27 43.64z" fill="${K}" stroke="${K}" stroke-width="4.27" stroke-linejoin="round"/>`,
  // The little stars either side of the shop sign
  pip: `<path d="${starPath(32, 34, 26, 0.5)}" fill="#fff4c2" stroke="#b86a00" stroke-width="6" stroke-linejoin="round"/>`,
  tick: `${stroke('M11 33l14 14 28-30', K, 15)}${stroke('M11 33l14 14 28-30', '#fff', 8)}`,
  bag: `${shape('M20 24c-9 8-13 17-13 24 0 9 6 12 25 12s25-3 25-12c0-7-4-16-13-24z', '#fff4d8', 4.5)}${shape('M18 7c5 4 9 4 14 0 5 4 9 4 14 0-1 7-4 10-6 14H24c-2-4-5-7-6-14z', '#fff4d8', 4.5)}${shape(starPath(32, 43, 10), '#ffc41c', 3)}`,
  star: `${shape(starPath(32, 35, 28, 0.48), 'url(#GOLD)', 5)}${stroke('M21 27l5-8', '#fff', 4)}`,
};
/** A small picture with an outline, for rows and buttons. */
// The icons that have a painted picture in img/icons
const ART_PICS = { trophy: 'trophy', lines: 'lines', sweeps: 'sparkles', dice: 'dice', copy: 'copy', speaker: 'sound', shake: 'shake', bolt: 'bolt', feather: 'feather', buzz: 'vibrate', gear: 'cog', bag: 'backpack' };
/** A painted icon from img/icons, the size of the text around it. */
export const iconPic = (file, cls = '') => `<img class="icon pic ${cls}" src="img/icons/${file}.webp" alt="" draggable="false">`;
export const art = (id) => {
  if (ART_PICS[id]) return `<img class="art ${id}" src="img/icons/${ART_PICS[id]}.webp" alt="" draggable="false">`;
  const g = key('i'); return svg('0 0 64 64', `<defs>${gold(g)}</defs>${ICONS[id].replaceAll('url(#GOLD)', `url(#${g})`)}`, `art ${id}`);
};

/** A padlock whose shackle can spring open. */
export const padlock = () => { const g = key('l'); return svg('0 0 44 52', `<defs>${gold(g)}</defs><g class="shackle">${stroke('M12 25v-9a10 10 0 0 1 20 0v9', K, 10)}${stroke('M12 25v-9a10 10 0 0 1 20 0v9', '#dfe6f4', 4.5)}</g><g class="lockbody">${shape('M8 22h28a5 5 0 0 1 5 5v17a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5V27a5 5 0 0 1 5-5z', `url(#${g})`, 4.5)}<circle cx="22" cy="33" r="4" fill="${K}"/><path d="M20.5 35h3l1 7h-5z" fill="${K}"/></g>`, 'padlock'); };

/** A faceted star with its shadow, painted. `kind`: silver or gold. */
export const bigStar = (kind) => `<img class="bigstar ${kind}" src="img/icons/star${kind}.webp" alt="" draggable="false">`;

/** What the levels with a rule of their own look like on a card: a golden line, a belt, a block that falls, and a big one. */
const floor = `<rect x="5" y="7" width="54" height="51" rx="10" fill="#26329a" stroke="${K}" stroke-width="5"/>`;
const holes = (rows) => rows.flatMap((y) => [10.5, 25.5, 40.5].map((x) => `<rect x="${x}" y="${y}" width="13" height="12" rx="3.4" fill="#3b4bc4"/>`)).join('');
const arrow = (x, y, d) => shape(`M${x} ${y - 7}l${9 * d} 7l${-9 * d} 7z`, '#7fd8ff', 4);
const LEVEL_ART = {
  golden: `${floor}${holes([12, 42])}<rect x="1.5" y="24" width="61" height="17" rx="6" fill="url(#GOLD)" stroke="${K}" stroke-width="5"/>${stroke('M8 28h34', '#fff', 2.6, 'opacity=".85"')}<path d="${starPath(32, 33, 13.5)}" fill="#fff3a0" stroke="${K}" stroke-width="4" stroke-linejoin="round"/>`,
  belts: `${floor}${holes([12, 42])}<rect x="3" y="24.5" width="58" height="16" fill="#59b6ff" stroke="${K}" stroke-width="4.5"/>${stroke('M11 27.5l5 5l-5 5M42 27.5l5 5l-5 5', '#e8f7ff', 3.4)}${mini(21, 24, 17, SET.r)}${arrow(59, 32.5, 1)}${arrow(-4, 32.5, 1)}`,
  dropzone: `${floor}${holes([12])}${mini(9, 41, 14.5, SET.g)}${mini(24.5, 41, 14.5, SET.b)}${stroke('M17 11v7M47 11v7', '#9fc4ff', 3.4, 'opacity=".7"')}${mini(24.5, 1, 15, SET.r)}${mini(24.5, 15.5, 15, SET.r)}${stroke('M24.5 32.5l7.5 7l7.5-7', K, 8)}${stroke('M24.5 32.5l7.5 7l7.5-7', '#fff', 4)}`,
  huge: `<rect x="4" y="4" width="56" height="56" rx="10" fill="${K}"/>${[0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => mini(6.5 + c * 17.2, 6.5 + r * 17.2, 16.6, SET.p))).join('')}`,
};
/** The picture of a level: a star, or what its own rule is about. */
export const levelPic = (id, kind) => { if (!LEVEL_ART[id]) return bigStar(kind); const g = key('v'); return svg('-1 0 66 64', `<defs>${gold(g)}</defs>${LEVEL_ART[id].replaceAll('url(#GOLD)', `url(#${g})`)}`, `bigstar ${id}`); };

// ---------------------------------------------------------------- maps

const DOUGH = '#f2b765';
const MAP_ART = {
  classic: `${mini(9, 9, 22, SET.r)}${mini(33, 9, 22, SET.y)}${mini(9, 33, 22, SET.g)}${mini(33, 33, 22, SET.b)}`,
  tower: `${mini(21, 2, 21, SET.b)}${mini(21, 22, 21, SET.y)}${mini(21, 42, 21, SET.g)}`,
  donut: `<path d="M32 6a27 27 0 1 1 0 54 27 27 0 0 1 0-54zm0 18a9 9 0 1 0 0 18 9 9 0 0 0 0-18z" fill="${DOUGH}" stroke="${K}" stroke-width="4" fill-rule="evenodd"/><path d="M32 10c8 0 15 3 19 9 3 4 4 9 2 13-2 3-5 1-7 4s-3 5-7 4c-2-3-1-6-7-6s-8 6-13 4c-3-2-2-5-5-6-4-1-6-3-5-7 2-9 11-15 23-15zm0 14a9 9 0 1 0 0 18 9 9 0 0 0 0-18z" fill="#ff74b5" fill-rule="evenodd"/>${[[20, 18, Y, 30], [40, 16, B, -20], [48, 28, '#fff', 60], [16, 32, G, -50], [30, 14, '#fff', 10], [44, 38, Y, 40]].map(([x, y, c, a]) => `<rect x="${x - 3.5}" y="${y - 1.3}" width="7" height="2.6" rx="1.3" fill="${c}" transform="rotate(${a} ${x} ${y})"/>`).join('')}<circle cx="32" cy="33" r="9" fill="none" stroke="${K}" stroke-width="4"/>`,
  heart: `${shape('M32 57C11 43 5 32 5 22a13.5 13.5 0 0 1 27-4 13.5 13.5 0 0 1 27 4c0 10-6 21-27 35z', R, 4)}${stroke('M13 19c1-5 5-8 10-8', '#fff', 4)}`,
  crossroads: `${mini(22, 3, 20, SET.y)}${mini(3, 22, 20, SET.b)}${mini(22, 22, 20, SET.r)}${mini(41, 22, 20, SET.g)}${mini(22, 41, 20, SET.p)}`,
  zigzag: `${mini(3, 34, 18, SET.b)}${mini(17, 18, 18, SET.r)}${mini(31, 34, 18, SET.b)}${mini(45, 18, 18, SET.r)}`,
  jumbo: `${mini(4, 8, 40, SET.g)}${mini(42, 40, 19, SET.y)}`,
  jackpot: `<ellipse cx="32" cy="46" rx="24" ry="9" fill="${Yd}" stroke="${K}" stroke-width="4"/><ellipse cx="32" cy="38" rx="24" ry="9" fill="${Yd}" stroke="${K}" stroke-width="4"/><circle cx="32" cy="26" r="21" fill="${Y}" stroke="${K}" stroke-width="4"/><circle cx="32" cy="26" r="15" fill="${Yl}"/>${shape(starPath(32, 27, 10), Yd, 2)}`,
};
/** A little picture of a map, for lines of text. */
export const mapBadge = (id) => svg('0 0 64 64', MAP_ART[id] || MAP_ART.classic, 'mapbadge');

/**
 * A small picture of a board, with what lies on it when the fight begins: a color, or -1 for a stone, or null where
 * nothing does. Returns a canvas `size` CSS pixels on its longer side.
 */
export function boardPreview(map, begins, size) {
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const cell = Math.floor((size * dpr) / Math.max(map.w, map.h));
  const pad = Math.round(cell * 0.35);
  const canvas = document.createElement('canvas');
  canvas.width = map.w * cell + pad * 2;
  canvas.height = map.h * cell + pad * 2;
  canvas.style.width = `${canvas.width / dpr}px`;
  canvas.style.height = `${canvas.height / dpr}px`;
  const g = canvas.getContext('2d');
  g.fillStyle = '#2a3c86';
  g.beginPath(); g.roundRect(0, 0, canvas.width, canvas.height, cell * 0.6); g.fill();
  g.strokeStyle = '#5274de'; g.lineWidth = Math.max(1, dpr * 1.5); g.stroke();
  for (const i of map.cells) {
    const [x, y] = [pad + (i % 8) * cell, pad + Math.floor(i / 8) * cell];
    const c = begins[i] ?? null;
    if (c !== null) { g.drawImage(square(c < 0 ? { c, k: 'stone' } : { c }, cell - 1), x + 0.5, y + 0.5, cell - 1, cell - 1); continue; }
    g.fillStyle = '#3a4d9c';
    g.beginPath(); g.roundRect(x + 1.5 * dpr, y + 1.5 * dpr, cell - 3 * dpr, cell - 3 * dpr, cell * 0.22); g.fill();
    g.fillStyle = '#4b60b0';
    g.beginPath(); g.roundRect(x + 1.5 * dpr, y + 1.5 * dpr, cell - 3 * dpr, (cell - 3 * dpr) * 0.55, cell * 0.22); g.fill();
  }
  return canvas;
}

// ---------------------------------------------------------------- the stage screen's sky

/** A floating island: grass on stone blocks. `n`: which of the three, or 'flag' for the one with a flag on it. */
export const island = (n) => `<img class="island" src="img/scenery/${n === 'flag' ? 'flag' : `island${n}`}.webp" alt="" draggable="false">`;

/** A soft cloud. A shaded one is white on top and takes its color underneath. */
const PUFF = 'M18 78c-14 0-18-18-6-25 0-14 14-22 27-16 6-16 26-22 40-12 9-16 34-18 46-4 12-8 32-2 34 14 14-2 26 10 22 25 10 4 10 18-2 18z';
export function cloud(cls = '', shaded = false) {
  if (!shaded) return svg('0 0 200 80', `<path d="${PUFF}" fill="currentColor"/>`, `cloud ${cls}`);
  const g = key('c');
  return svg('0 0 200 80', `<defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset=".22" stop-color="#fff"/><stop offset=".8" stop-color="currentColor"/></linearGradient></defs><path d="${PUFF}" fill="url(#${g})"/>`, `cloud ${cls}`);
}

/** The level marker: a green arrow pointing down. */
export const pointer = () => svg('0 0 40 30', shape('M6 4h28a3 3 0 0 1 2.4 4.8L22.4 26a3 3 0 0 1-4.8 0L3.6 8.8A3 3 0 0 1 6 4z', '#57d64a', 4) + '<path d="M9 8h22l-3 4H12z" fill="#b8ff8a"/>', 'pointer');
