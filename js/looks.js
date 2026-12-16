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

const xEye = (x, y) => stroke(`M${x - 9} ${y - 9}l18 18M${x + 9} ${y - 9}l-18 18`, K, 7.5);
const blush = (y) => `<ellipse cx="57" cy="${y}" rx="12" ry="7" fill="#ff7d9e" opacity=".55"/><ellipse cx="143" cy="${y}" rx="12" ry="7" fill="#ff7d9e" opacity=".55"/>`;

/** One floppy point of the jester hat, with a bell at its tip. Drawn for the left side. */
const flap = (fill, lite) => `${shape('M98 61C97 36 80 14 58 15C40 16 29 30 33 45C41 37 54 38 61 48C64 53 66 58 66 66Z', fill, 6)}${stroke('M47 26c12-6 27-3 38 9', lite, 5)}<circle class="bell" cx="32" cy="48" r="9" fill="#ffd23a" stroke="${K}" stroke-width="5"/>`;

// The face sits high on the block, so it still shows when the block peeks over a panel.
const FACES = {
  sad: () => `${blush(126)}${xEye(77, 110)}${xEye(123, 112)}
    ${stroke('M84 141c9-10 25-10 34 0', K, 7, 'class="frown"')}
    <g transform="rotate(28 141 91)"><rect x="120" y="82" width="42" height="18" rx="9" fill="#ffe1c0" stroke="${K}" stroke-width="4.5"/><rect x="134" y="84" width="14" height="14" rx="3" fill="#f5bd8a"/>${[[126, 88], [156, 88], [126, 94], [156, 94]].map(([x, y]) => dot(x, y, 1.4, '#e3a274')).join('')}</g>
    <path class="tear" d="M61 118c-6 9-9 14-9 18.5a9 9 0 0 0 18 0c0-4.5-3-9.5-9-18.5z" fill="#56c8ff" stroke="${K}" stroke-width="4.5" stroke-linejoin="round"/>`,
  music: () => `${blush(117)}${stroke('M63 104q13 12 26 0M111 104q13 12 26 0', K, 7)}${stroke('M90 121q10 9 20 0', K, 6.5)}`,
  win: () => `${blush(122)}${stroke('M63 110q13-15 26 0M111 110q13-15 26 0', K, 7)}
    <path d="M76 122h48c0 18-11 28-24 28s-24-10-24-28z" fill="${K}"/><path d="M87 142c7-7 19-7 26 0-4 5.5-8.5 8-13 8s-9-2.5-13-8z" fill="#ff6b8a"/>`,
};

// Hats sit on top of the block: the brim of the jester hat is at its top edge.
const HATS = {
  sad: () => `<g class="flap l">${flap(R, '#ff9b96')}</g>
    <g class="flap r"><g transform="translate(200 0) scale(-1 1)">${flap(P, '#cf9dff')}</g></g>
    <g class="flap m">${shape('M80 64C80 39 90 17 100 3C110 17 120 39 120 64Z', '#22c7c0', 6)}${stroke('M93 20c-5 11-8 24-8 38', '#8ff3e8', 4.5)}${shape('M100 25l8.5 13-8.5 13-8.5-13z', '#d8fff9', 3.5)}<circle class="bell" cx="100" cy="1" r="9.5" fill="#ffd23a" stroke="${K}" stroke-width="5"/></g>
    ${shape('M58 58Q100 45 142 58V73Q100 60 58 73Z', 'url(#GOLD)', 5)}${shape(starPath(100, 62, 11.5), '#ff9d1a', 3.4)}`,
  music: () => `${stroke('M42 118C34 52 70 24 100 24s66 28 58 94', K, 21)}${stroke('M42 118C34 52 70 24 100 24s66 28 58 94', '#9b4cf6', 11)}${stroke('M52 76c7-26 26-40 48-41', '#cfa4ff', 4)}
    ${[0, 1].map((side) => `<g class="cup ${side ? 'r' : 'l'}"><g transform="${side ? 'translate(200 -24) scale(-1 1)' : 'translate(0 -24)'}">${shape('M34 106h12a12 12 0 0 1 12 12v32a12 12 0 0 1-12 12H34a12 12 0 0 1-12-12v-32a12 12 0 0 1 12-12z', P, 6)}<rect x="46" y="112" width="11" height="44" rx="5.5" fill="${Pd}"/>${shape(starPath(36, 134, 8.5), '#ffd23a', 3)}</g></g>`).join('')}`,
  win: () => `<g transform="translate(0 -18)">${shape('M54 84L44 36l30 24 26-38 26 38 30-24-10 48z', 'url(#GOLD)', 6)}${stroke('M58 76c26-6 58-6 84 0', '#f39a00', 4)}
    ${dot(44, 36, 7, '#ffe66a')}${dot(100, 22, 7.5, '#ffe66a')}${dot(156, 36, 7, '#ffe66a')}
    <circle cx="100" cy="62" r="8" fill="${R}" stroke="${K}" stroke-width="4"/><circle cx="72" cy="68" r="6" fill="${B}" stroke="${K}" stroke-width="3.5"/><circle cx="128" cy="68" r="6" fill="${G}" stroke="${K}" stroke-width="3.5"/></g>`,
};

/** The yellow block. `mood`: sad (a jester hat and a bandage), music (headphones) or win (a crown). */
export function mascot(mood) {
  const id = key('m');
  const body = `<rect x="36" y="64" width="128" height="128" rx="32"`;
  return svg('-10 -20 220 216', `<defs><linearGradient id="${id}y" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff4a6"/><stop offset=".4" stop-color="#ffdd48"/><stop offset="1" stop-color="#ffbe1d"/></linearGradient>${gold(`${id}g`)}<clipPath id="${id}c">${body}/></clipPath></defs>
    <g class="lump">${body} fill="url(#${id}y)"/><g clip-path="url(#${id}c)"><rect x="30" y="176" width="140" height="22" fill="#f5a300"/><path d="M36 64h86c-36 6-66 32-86 72z" fill="#fff" opacity=".26"/></g>${body} fill="none" stroke="${K}" stroke-width="7"/>
    ${stroke('M53 104c0-15 8-23 23-24', '#fff', 7)}<g class="face">${FACES[mood]()}</g></g>
    <g class="hat">${HATS[mood]().replaceAll('url(#GOLD)', `url(#${id}g)`)}</g>`, `mascot ${mood}`);
}

/** Two white mittens holding on to the edge of a panel. */
export const hands = () => svg('0 0 300 48', [42, 258].map((x, i) => `<g class="hand h${i}">${shape(`M${x - 30} 44c-2-24 11-38 30-38s32 14 30 38z`, '#eef0ff', 5)}${stroke(`M${x - 9} 30v11M${x + 9} 30v11`, '#a9b1e4', 4)}${stroke(`M${x - 18} 20c4-6 10-8 15-8`, '#fff', 4)}</g>`).join(''), 'hands');

/** A music note for the headphones to float away. */
export const note = (two) => svg('0 0 40 44', two
  ? `${shape('M12 34V10l22-5v24', 'none', 9)}${stroke('M12 34V10l22-5v24', Y, 4.5)}<ellipse cx="8" cy="35" rx="7.5" ry="6" fill="${Y}" stroke="${K}" stroke-width="4"/><ellipse cx="30" cy="30" rx="7.5" ry="6" fill="${Y}" stroke="${K}" stroke-width="4"/>`
  : `${stroke('M24 34V6c4 6 12 6 12 14', K, 9)}${stroke('M24 34V6c4 6 12 6 12 14', Y, 4.5)}<ellipse cx="18" cy="35" rx="8.5" ry="6.5" fill="${Y}" stroke="${K}" stroke-width="4"/>`, 'note');

// ---------------------------------------------------------------- big titles

const LETTERING = {
  white: { face: ['#ffffff', '#ffffff', '#cdeeff'], deep: '#6ea9ee' },
  gold: { face: ['#fff38a', '#ffd23a', '#ffa812'], deep: '#d06400' },
};
const probe = document.createElement('canvas').getContext('2d');

function letter(ch, size, look) {
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const s = size * dpr;
  probe.font = `${s}px ${FONT}`;
  const wide = probe.measureText(ch).width;
  const pad = Math.ceil(s * 0.16);
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(wide + pad * 2);
  canvas.height = Math.ceil(s * 1.06 + pad * 2);
  const g = canvas.getContext('2d');
  g.font = `${s}px ${FONT}`;
  g.lineJoin = 'round';
  const [x, y, depth] = [pad, pad + s * 0.78, s * 0.1];
  g.fillStyle = g.strokeStyle = INK;
  g.lineWidth = s * 0.22;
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

/** Draws the titles placed with title(). Call once the node is on the page. */
export function paintTitles(root) {
  const nodes = [...root.querySelectorAll('.big3d[data-parts]')];
  const draw = () => nodes.forEach((node) => {
    if (!node.isConnected) return;
    const size = parseFloat(getComputedStyle(node).fontSize) || 48;
    const parts = JSON.parse(node.dataset.parts);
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
  // Canvas text has no fallback: if the font was still on its way, draw again once it is here.
  if (document.fonts && !document.fonts.check(`20px ${FONT}`)) document.fonts.load(`20px ${FONT}`).then(draw, () => {});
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
  shake: `${stroke('M10 20c-5 8-5 16 0 24M4 16c-7 11-7 21 0 32M54 20c5 8 5 16 0 24M60 16c7 11 7 21 0 32', '#f0a6ff', 4)}<g transform="rotate(-8 32 32)">${mini(16, 16, 32, SET.p)}<rect x="16" y="16" width="32" height="32" rx="8" fill="none" stroke="${K}" stroke-width="3.5"/></g>`,
  bolt: shape('M38 4L12 36h17l-6 24 29-34H35z', 'url(#GOLD)', 4),
  feather: `${shape('M52 6C30 8 16 22 14 44l6 2C30 40 44 28 52 6z', '#2ed3c6', 4)}${stroke('M48 12C36 24 24 36 10 56', K, 4.5)}${stroke('M44 16C36 24 28 32 18 46', '#a8fff4', 3)}`,
  buzz: `${shape('M24 8h16a6 6 0 0 1 6 6v36a6 6 0 0 1-6 6H24a6 6 0 0 1-6-6V14a6 6 0 0 1 6-6z', '#3fb4ff', 4)}<rect x="22" y="14" width="20" height="30" rx="3" fill="#bdeaff"/>${dot(32, 50, 2.6, K)}${stroke('M10 22l-4 5 4 5-4 5M54 22l4 5-4 5 4 5', '#5ee8ff', 3.5)}`,
  gear: `<path d="M27 4h10l1.6 7.2 5.2 2.2 6.3-4 7 7-4 6.3 2.2 5.2L62 29.5v8l-6.7 1.6-2.2 5.2 4 6.3-7 7-6.3-4-5.2 2.2L37 62H27l-1.6-6.2-5.2-2.2-6.3 4-7-7 4-6.3-2.2-5.2L2 37.5v-8l6.7-1.6 2.2-5.2-4-6.3 7-7 6.3 4 5.2-2.2zM32 22.5a11 11 0 1 0 0 22 11 11 0 0 0 0-22z" fill="#dce9ff" stroke="${K}" stroke-width="3" fill-rule="evenodd"/>${dot(32, 33.5, 7, '#3f7cf0')}`,
  retry: `${stroke('M50 25A20 20 0 0 0 14 22M14 39a20 20 0 0 0 36 3', K, 13)}${stroke('M50 25A20 20 0 0 0 14 22M14 39a20 20 0 0 0 36 3', '#fff', 6.5)}${shape('M7 12l16 3-10 12z', '#fff', 3.5)}${shape('M57 52l-16-3 10-12z', '#fff', 3.5)}`,
  chevron: `${stroke('M22 12l20 20-20 20', K, 14)}${stroke('M22 12l20 20-20 20', '#fff', 7)}`,
  // Two arrows chasing each other round, for Reroll
  sync: `${stroke('M15.9 36.5A17 17 0 0 1 45 21', K, 7)}<path d="M51.5 27.6L49.8 13.4 37.6 23.9z" fill="${K}" stroke="${K}" stroke-width="2.5" stroke-linejoin="round"/>${stroke('M48.1 23.5A17 17 0 0 1 19 39', K, 7)}<path d="M12.5 32.4L14.2 46.6 26.4 36.1z" fill="${K}" stroke="${K}" stroke-width="2.5" stroke-linejoin="round"/>`,
  // The little stars either side of the shop sign
  pip: `<path d="${starPath(32, 34, 26, 0.5)}" fill="#fff4c2" stroke="#b86a00" stroke-width="6" stroke-linejoin="round"/>`,
  tick: `${stroke('M11 33l14 14 28-30', K, 15)}${stroke('M11 33l14 14 28-30', '#fff', 8)}`,
  bag: `${shape('M20 24c-9 8-13 17-13 24 0 9 6 12 25 12s25-3 25-12c0-7-4-16-13-24z', '#fff4d8', 4.5)}${shape('M18 7c5 4 9 4 14 0 5 4 9 4 14 0-1 7-4 10-6 14H24c-2-4-5-7-6-14z', '#fff4d8', 4.5)}${shape(starPath(32, 43, 10), '#ffc41c', 3)}`,
  star: `${shape(starPath(32, 35, 28, 0.48), 'url(#GOLD)', 5)}${stroke('M21 27l5-8', '#fff', 4)}`,
};
/** A small picture with an outline, for rows and buttons. */
export const art = (id) => { const g = key('i'); return svg('0 0 64 64', `<defs>${gold(g)}</defs>${ICONS[id].replaceAll('url(#GOLD)', `url(#${g})`)}`, `art ${id}`); };

/** A padlock whose shackle can spring open. */
export const padlock = () => { const g = key('l'); return svg('0 0 44 52', `<defs>${gold(g)}</defs><g class="shackle">${stroke('M12 25v-9a10 10 0 0 1 20 0v9', K, 10)}${stroke('M12 25v-9a10 10 0 0 1 20 0v9', '#dfe6f4', 4.5)}</g><g class="lockbody">${shape('M8 22h28a5 5 0 0 1 5 5v17a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5V27a5 5 0 0 1 5-5z', `url(#${g})`, 4.5)}<circle cx="22" cy="33" r="4" fill="${K}"/><path d="M20.5 35h3l1 7h-5z" fill="${K}"/></g>`, 'padlock'); };

/** A faceted star, lit from the top left. `kind`: silver or gold. */
export function bigStar(kind) {
  const [hi, lo, edge] = kind === 'gold' ? ['#fff3a6', '#f29600', '#a85c00'] : ['#ffffff', '#c3d1e6', '#8fa1c4'];
  const mix = (t) => { const a = parseInt(hi.slice(1), 16); const b = parseInt(lo.slice(1), 16); return `#${[16, 8, 0].map((s) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t).toString(16).padStart(2, '0')).join('')}`; };
  const pts = Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5; const d = i % 2 ? 13 : 29; return [32 + Math.cos(a) * d, 35 + Math.sin(a) * d]; });
  const facets = pts.map((p, i) => {
    const q = pts[(i + 1) % 10];
    const mid = Math.atan2((p[1] + q[1]) / 2 - 35, (p[0] + q[0]) / 2 - 32);
    const t = (1 - Math.cos(mid - (-2.3))) / 2; // light from the upper left
    return `<path d="M32 35L${p[0].toFixed(1)} ${p[1].toFixed(1)}L${q[0].toFixed(1)} ${q[1].toFixed(1)}z" fill="${mix(0.08 + t * 0.85)}"/>`;
  }).join('');
  const outline = `M${pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}z`;
  return svg('0 0 64 68', `<ellipse cx="32" cy="64" rx="20" ry="3.5" fill="${K}" opacity=".18"/><path d="${outline}" fill="${edge}" stroke="${edge}" stroke-width="7" stroke-linejoin="round" transform="translate(0 2)"/>${facets}<path d="${outline}" fill="none" stroke="${edge}" stroke-width="3.5" stroke-linejoin="round"/>${twinkle(46, 16, 6, '#fff')}`, `bigstar ${kind}`);
}

// ---------------------------------------------------------------- maps

const DOUGH = '#f2b765';
const MAP_ART = {
  classic: `${mini(9, 9, 22, SET.r)}${mini(33, 9, 22, SET.y)}${mini(9, 33, 22, SET.g)}${mini(33, 33, 22, SET.b)}`,
  tower: `${mini(21, 2, 21, SET.b)}${mini(21, 22, 21, SET.y)}${mini(21, 42, 21, SET.g)}`,
  donut: `<path d="M32 6a27 27 0 1 1 0 54 27 27 0 0 1 0-54zm0 18a9 9 0 1 0 0 18 9 9 0 0 0 0-18z" fill="${DOUGH}" stroke="${K}" stroke-width="4" fill-rule="evenodd"/><path d="M32 10c8 0 15 3 19 9 3 4 4 9 2 13-2 3-5 1-7 4s-3 5-7 4c-2-3-1-6-7-6s-8 6-13 4c-3-2-2-5-5-6-4-1-6-3-5-7 2-9 11-15 23-15zm0 14a9 9 0 1 0 0 18 9 9 0 0 0 0-18z" fill="#ff74b5" fill-rule="evenodd"/>${[[20, 18, Y, 30], [40, 16, B, -20], [48, 28, '#fff', 60], [16, 32, G, -50], [30, 14, '#fff', 10], [44, 38, Y, 40]].map(([x, y, c, a]) => `<rect x="${x - 3.5}" y="${y - 1.3}" width="7" height="2.6" rx="1.3" fill="${c}" transform="rotate(${a} ${x} ${y})"/>`).join('')}<circle cx="32" cy="33" r="9" fill="none" stroke="${K}" stroke-width="4"/>`,
  heart: `${shape('M32 57C11 43 5 32 5 22a13.5 13.5 0 0 1 27-4 13.5 13.5 0 0 1 27 4c0 10-6 21-27 35z', R, 4)}${stroke('M13 19c1-5 5-8 10-8', '#fff', 4)}`,
  bullseye: `<circle cx="32" cy="32" r="27" fill="${R}" stroke="${K}" stroke-width="4"/><circle cx="32" cy="32" r="19" fill="#fff"/><circle cx="32" cy="32" r="12" fill="${R}"/><circle cx="32" cy="32" r="5" fill="#fff"/>`,
  crossroads: `${mini(22, 3, 20, SET.y)}${mini(3, 22, 20, SET.b)}${mini(22, 22, 20, SET.r)}${mini(41, 22, 20, SET.g)}${mini(22, 41, 20, SET.p)}`,
  zigzag: `${mini(3, 34, 18, SET.b)}${mini(17, 18, 18, SET.r)}${mini(31, 34, 18, SET.b)}${mini(45, 18, 18, SET.r)}`,
  jumbo: `${mini(4, 8, 40, SET.g)}${mini(42, 40, 19, SET.y)}`,
  smiley: `<circle cx="32" cy="32" r="27" fill="${Y}" stroke="${K}" stroke-width="4"/><ellipse cx="23" cy="26" rx="4" ry="6" fill="${K}"/><ellipse cx="41" cy="26" rx="4" ry="6" fill="${K}"/>${stroke('M18 38c7 10 21 10 28 0', K, 5)}${stroke('M12 22c2-6 6-10 12-12', '#fff6b0', 4)}`,
  jackpot: `<ellipse cx="32" cy="46" rx="24" ry="9" fill="${Yd}" stroke="${K}" stroke-width="4"/><ellipse cx="32" cy="38" rx="24" ry="9" fill="${Yd}" stroke="${K}" stroke-width="4"/><circle cx="32" cy="26" r="21" fill="${Y}" stroke="${K}" stroke-width="4"/><circle cx="32" cy="26" r="15" fill="${Yl}"/>${shape(starPath(32, 27, 10), Yd, 2)}`,
};
/** A little picture of a map, for lines of text. */
export const mapBadge = (id) => svg('0 0 64 64', MAP_ART[id] || MAP_ART.classic, 'mapbadge');

/**
 * A small picture of a board, with what the boss puts on it: stones, a frame that never clears.
 * Returns a canvas `size` CSS pixels on its longer side.
 */
export function boardPreview(map, quirks, seed, size) {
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
  // The same stones every time this stage is shown, picked from the seed.
  let s = 0;
  for (const ch of `${seed}`) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  const r = () => { s = (s * 1103515245 + 12345) >>> 0; return s / 4294967296; };
  const stones = new Set();
  if (quirks.includes('blockhead')) {
    const want = Math.round(map.cells.length / 8);
    const pool = [...map.cells];
    while (stones.size < want && pool.length) stones.add(pool.splice(Math.floor(r() * pool.length), 1)[0]);
  }
  const framed = quirks.includes('frame');
  const stone = square({ c: -1, k: 'stone', hp: 2 }, cell - 2);
  for (const i of map.cells) {
    const [x, y] = [pad + (i % 8) * cell, pad + Math.floor(i / 8) * cell];
    if (stones.has(i)) { g.drawImage(stone, x + 1, y + 1, cell - 2, cell - 2); continue; }
    const edge = framed && map.edge.has(i);
    g.fillStyle = edge ? '#c98a12' : '#3a4d9c';
    g.beginPath(); g.roundRect(x + 1.5 * dpr, y + 1.5 * dpr, cell - 3 * dpr, cell - 3 * dpr, cell * 0.22); g.fill();
    g.fillStyle = edge ? '#ffcf3a' : '#4b60b0';
    g.beginPath(); g.roundRect(x + 1.5 * dpr, y + 1.5 * dpr, cell - 3 * dpr, (cell - 3 * dpr) * 0.55, cell * 0.22); g.fill();
  }
  return canvas;
}

// ---------------------------------------------------------------- the stage screen's sky

/** The grass on an island: flat on top, dripping over the edge below. */
const GRASS = (() => {
  const xs = [110, 101, 91, 81, 71, 60, 50, 40, 30, 20, 10];
  return xs.slice(1).reduce((d, b, k) => { const a = xs[k]; const deep = k % 2 ? 5 : 9; return `${d}C${a - 1} ${26 + deep} ${b + 1} ${26 + deep} ${b} 26`; }, 'M10 26V12c0-5 3-8 8-8h84c5 0 8 3 8 8v14') + 'z';
})();

/** A floating island: grass on top of a few stone blocks, `rows` of them from the top down. */
export function island(rows = [3, 1]) {
  const w = 120;
  const blocks = rows.map((n, r) => Array.from({ length: n }, (_, c) => { const x = w / 2 - (n * 22) / 2 + c * 22; const y = 30 + r * 21; return `<rect x="${x + 1}" y="${y}" width="20" height="19" rx="4" fill="#6b82b8" stroke="${K}" stroke-width="3"/><rect x="${x + 4}" y="${y + 3}" width="14" height="7" rx="2.5" fill="#9cb1db"/>`; }).join('')).join('');
  return svg(`0 0 ${w} ${34 + rows.length * 21}`, `${blocks}${shape(GRASS, '#57c93f', 3.5)}<path d="M14 9c0-2 2-3 4-3h84c2 0 4 1 4 3v4H14z" fill="#a8f27a"/>`, 'island');
}

/** A little red flag on a pole. */
export const flag = () => svg('0 0 64 84', `<rect x="7" y="10" width="6" height="72" rx="3" fill="#dfe6f4" stroke="${K}" stroke-width="3"/>${dot(10, 9, 6, '#ffd23a')}<circle cx="10" cy="9" r="6" fill="none" stroke="${K}" stroke-width="3"/><g class="cloth">${shape('M13 14c14-7 26 5 44-1-4 9-4 18 0 27-18 6-30-6-44 1z', R, 4)}${shape(starPath(33, 27, 6.5), '#ffd23a', 2)}</g>`, 'flag');

/** A soft cloud. A shaded one is white on top and takes its color underneath. */
const PUFF = 'M18 78c-14 0-18-18-6-25 0-14 14-22 27-16 6-16 26-22 40-12 9-16 34-18 46-4 12-8 32-2 34 14 14-2 26 10 22 25 10 4 10 18-2 18z';
export function cloud(cls = '', shaded = false) {
  if (!shaded) return svg('0 0 200 80', `<path d="${PUFF}" fill="currentColor"/>`, `cloud ${cls}`);
  const g = key('c');
  return svg('0 0 200 80', `<defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset=".22" stop-color="#fff"/><stop offset=".8" stop-color="currentColor"/></linearGradient></defs><path d="${PUFF}" fill="url(#${g})"/>`, `cloud ${cls}`);
}

/** The level marker: a green arrow pointing down. */
export const pointer = () => svg('0 0 40 30', shape('M6 4h28a3 3 0 0 1 2.4 4.8L22.4 26a3 3 0 0 1-4.8 0L3.6 8.8A3 3 0 0 1 6 4z', '#57d64a', 4) + '<path d="M9 8h22l-3 4H12z" fill="#b8ff8a"/>', 'pointer');
