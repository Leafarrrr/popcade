// Sticker art, drawn as SVG on a 64 x 64 sheet. Stickers get a white edge by being drawn
// twice: first fat and white (see .halo in the styles), then for real on top. Lines wider
// than about 7 need class "thick", or the edge would be thinner than the line.

export const R = '#fb3b50'; export const Rl = '#ff7371'; export const Rd = '#c9183c';
export const Y = '#ffc41c'; export const Yl = '#ffe46a'; export const Yd = '#f09400';
export const G = '#33cb50'; export const Gl = '#86ee78'; export const Gd = '#0f9640';
export const B = '#1eb2ff'; export const Bl = '#8fe2ff'; export const Bd = '#0a78dc';
export const P = '#a34ffc'; export const Pl = '#cf95ff'; export const Pd = '#7020cc';
export const K = '#14184a'; export const W = '#fff'; export const S = '#dfe6f4'; export const Sd = '#9aa7c4';
const O = '#ff8d1a'; const Ol = '#ffc06a'; const Od = '#d9600a';
const PK = '#ff6fb5'; const PKl = '#ffb6da'; const PKd = '#d63a87';
const T = '#14c3b2'; const Td = '#0a8a86';
const BR = '#b06a2c'; const BRl = '#e8b06b'; const BRd = '#6f3d12';
const CREAM = '#fff3cf'; const WOOD = '#f2c98a'; const SKIN = '#ffd7a6'; const SKINd = '#f3b47c';

const one = (n) => Math.round(n * 10) / 10;
const shine = (d, w = 3) => `<path d="${d}" fill="none" stroke="${W}" stroke-width="${w}" stroke-linecap="round" opacity=".8"/>`;
export const line = (d, color, w = 3) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const tube = (d, color, w) => `<path class="thick" d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
export const dot = (x, y, r, color) => `<circle cx="${one(x)}" cy="${one(y)}" r="${r}" fill="${color}"/>`;
const oval = (x, y, rx, ry, color) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${color}"/>`;
const rect = (x, y, w, h, r, color) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${color}"/>`;
const spin = (deg, art, x = 32, y = 32) => `<g transform="rotate(${deg} ${x} ${y})">${art}</g>`;
const spikes = (x, y, r, inner, n, turn = 0) => `M${Array.from({ length: n * 2 }, (_, i) => { const a = turn - Math.PI / 2 + (i * Math.PI) / n; const d = i % 2 ? r * inner : r; return `${(x + Math.cos(a) * d).toFixed(1)} ${(y + Math.sin(a) * d).toFixed(1)}`; }).join('L')}z`;
export const starPath = (x, y, r, inner = 0.5) => spikes(x, y, r, inner, 5);
const burstPath = (x, y, r, inner, n, turn) => spikes(x, y, r, inner, n, turn);
export const twinkle = (x, y, r, color = W) => `<path d="M${x} ${y - r}q${r * 0.14} ${r * 0.86} ${r} ${r}q${-r * 0.86} ${r * 0.14} ${-r} ${r}q${-r * 0.14} ${-r * 0.86} ${-r} ${-r}q${r * 0.86} ${-r * 0.14} ${r} ${-r}z" fill="${color}"/>`;
/** A tiny candy block. The three colors run from light to dark. */
export const mini = (x, y, s, [lite, base, dark]) => `<g transform="translate(${x} ${y}) scale(${s / 20})"><rect width="20" height="20" rx="5" fill="${dark}"/><rect width="20" height="17.5" rx="5" fill="${base}"/><rect x="3.5" y="3" width="13" height="11" rx="2.5" fill="${lite}"/><path d="M3 7.5q0-4.5 4.5-4.5" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/></g>`;
/** An eye that looks (dx, dy) away from straight ahead. */
const eye = (x, y, r, dx = 0, dy = 0) => `${dot(x, y, r, W)}${dot(x + r * dx, y + r * dy, one(r * 0.56), K)}${dot(x + r * (dx - 0.22), y + r * (dy - 0.26), one(r * 0.2), W)}`;

// ---------------------------------------------------------------- parts used by one or two stickers

const LOOP = 'M16 61V36C16 14 47 13 47 30S24 43 24 28 40 7 58 7';
const ARROWS = '<path d="M12 27C14 14 28 8 39 13l4-6 6 18-18 1 4-6c-8-3-13 0-15 7z" fill="%a"/><path d="M52 37c-2 13-16 19-27 14l-4 6-6-18 18-1-4 6c8 3 13 0 15-7z" fill="%b"/>';
const JIG = 'M6 17h14c-4-5-3-15 8-15s12 10 8 15h13v13c5-4 14-3 14 7.5S54 49 49 45v15H35c4-5 2-12-7-12s-11 7-7 12H6V45c5 4 12 2 12-7.5S11 26 6 30z';
const marble = (x, y, r, color, ribbon) => `${dot(x, y, r, color)}${line(`M${one(x - r * 0.6)} ${one(y + r * 0.42)}c${one(r * 0.35)} ${one(-r * 1.2)} ${one(r * 0.8)} ${one(r * 0.75)} ${one(r * 1.2)} ${one(-r * 0.7)}`, ribbon, one(r * 0.36))}${dot(x - r * 0.38, y - r * 0.46, one(r * 0.2), W)}`;
const stick = (color, lite) => `${rect(25, -1, 14, 58, 7, color)}${rect(29, 4, 6, 41, 3, lite)}${rect(25, 49, 14, 14, 5, S)}${rect(25, 49, 14, 4, 1, Sd)}`;
const fringe = (x, y, w, h, color) => { const n = Math.max(1, Math.round(w / 4.4)); const half = (w / n / 2).toFixed(2); return `<path d="M${x} ${y}h${w}v${h - 3.5}${`l-${half} 3.5l-${half} -3.5`.repeat(n)}z" fill="${color}"/>`; };
const swirl = (x, y) => `M${x} ${y}c.4-2.2 4-1.8 4 1.2 0 3.6-5 4.6-7.2 1.6-2.6-3.6-.2-8.6 4.2-8.6 3.4 0 6 2.2 6.4 5.4`;
const imp = (x, y, [lite, base, dark], look) => `<path d="M${x - 14} ${y - 10}c-4-6-4-12-1-18 3 6 8 8 12 10zM${x + 14} ${y - 10}c4-6 4-12 1-18-3 6-8 8-12 10z" fill="${Y}"/>${dot(x, y + 1.5, 19.5, dark)}${dot(x, y, 19, base)}<path d="M${x - 18.6} ${y - 4}a19 19 0 0 1 37.2 0c-12-6-25-6-37.2 0z" fill="${lite}"/>
    ${eye(x - 7, y - 1, 5, look * 0.35, 0.2)}${eye(x + 7, y - 1, 5, look * 0.35, 0.2)}${line(`M${x - 14} ${y - 9}l9 3.5M${x + 14} ${y - 9}l-9 3.5`, K, 3.4)}<path d="M${x - 9} ${y + 7}h18c-1 6-5 8-9 8s-8-2-9-8z" fill="${K}"/><path d="M${x - 6} ${y + 7}h4l-2 3.5zM${x + 2} ${y + 7}h4l-2 3.5z" fill="${W}"/>`;
const catBlock = (x, y, s, [lite, base, dark]) => { const k = s / 40; return `<g transform="translate(${x} ${y}) scale(${k.toFixed(3)})"><path d="M3 14L4-5l14 9zM37 14L36-5 22 4z" fill="${dark}"/><path d="M7 8l.5-7 6 4zM33 8l-.5-7-6 4z" fill="#ff8ab4"/><rect width="40" height="40" rx="9" fill="${dark}"/><rect width="40" height="35.5" rx="9" fill="${base}"/><rect x="6" y="5" width="28" height="24" rx="5" fill="${lite}"/>
    ${dot(13.5, 16, 3, K)}${dot(26.5, 16, 3, K)}<path d="M18 20.5h4L20 23z" fill="#f0609f"/>${line('M20 23.5c-1 2-3.5 2-4.5.5M20 23.5c1 2 3.5 2 4.5.5', K, 1.8)}</g>`; };
const icePop = (main, light, dark) => `<g transform="translate(32 32) rotate(17) scale(1.16) translate(-32 -32.5)">
  <rect x="28" y="44" width="8" height="15" rx="4" fill="${WOOD}"/>
  <path d="M32 6c-9.5 0-15 6-15 14.5V42a5 5 0 0 0 5 5h20a5 5 0 0 0 5-5V20.5C47 12 41.5 6 32 6z" fill="${main}"/>
  <path d="M17 33h30v9a5 5 0 0 1-5 5H22a5 5 0 0 1-5-5z" fill="${dark}"/>
  ${line('M26.5 19v19M37.5 19v19', dark, 4)}${shine('M21.5 24v-3.5c0-5 2.5-8.5 6.5-9.8', 3.2)}
  ${dot(42, 40, 1.8, light)}${dot(22.5, 41, 1.5, light)}</g>`;

// The Eraser's rubber on its own, as in its painting: pink at both ends, in a blue sleeve. The erase
// animation rubs it over the block; the Eraser's drawn sticker (only a fallback now) adds a ghost block and crumbs.
const RUBBER = spin(-32, `<rect x="9" y="19" width="48" height="25" rx="7.5" fill="${PKd}"/><rect x="9" y="16" width="48" height="24" rx="7.5" fill="${PK}"/>
  <rect x="26" y="14" width="19" height="30" rx="4" fill="${Bd}"/><rect x="26" y="14" width="19" height="26" rx="4" fill="${B}"/>
  ${shine('M14 21h7', 2.6)}${shine('M29.5 19.5h11', 2.6)}${shine('M48.5 21h4.5', 2.6)}`, 34, 28);

export const STICKERS = {
  // An arcade's second-player panel: a stick and two buttons, and a big 2.
  playertwo: `<g transform="rotate(-8 32 32)">${rect(5, 24, 54, 34, 9, K)}${rect(5, 24, 54, 30, 9, '#3a3f58')}${rect(9, 28, 46, 3, 1.5, '#565c78')}
    ${tube('M20 44V27', Sd, 4.5)}${dot(20, 24, 7.5, Rd)}${dot(20, 23, 7, R)}${dot(17.5, 20.5, 2.4, Rl)}
    ${dot(36, 42, 5.5, Bd)}${dot(36, 40.5, 5.5, B)}${dot(34.5, 39, 1.6, Bl)}${dot(49, 38, 5.5, Yd)}${dot(49, 36.5, 5.5, Y)}${dot(47.5, 35, 1.6, Yl)}
    ${tube('M33.5 7.5c2.5-5.5 13-5 12.5 1.5-.4 5.5-12.5 10-12.5 14h13.5', Yd, 6.5)}${tube('M33.5 6.5c2.5-5.5 13-5 12.5 1.5-.4 5.5-12.5 10-12.5 14h13.5', Y, 4.5)}</g>`,
  bubblewrap: `<g transform="rotate(-9 32 32)"><rect x="9" y="9" width="46" height="46" rx="9" fill="${B}"/>
    ${[19, 32, 45].flatMap((y) => [19, 32, 45].map((x) => (x === 32 && y === 45
    ? `${dot(x, y, 5.5, Bd)}${line(`M${x - 2} ${y - 1.5}l4 3M${x + 2} ${y - 1.5}l-4 3`, Bl, 1.8)}`
    : `${dot(x, y, 5.8, '#d8f6ff')}${dot(x - 1.7, y - 1.9, 1.9, W)}`))).join('')}</g>`,

  megaphone: `<path d="M20 38l4.5 14.5h7.5L28.5 39z" fill="${Yd}"/>
    <path d="M14 26L41 11v40L14 38z" fill="${R}"/><path d="M14 26L41 11v19.5H14z" fill="${Rl}"/>
    <rect x="7" y="25" width="10" height="14" rx="4" fill="${Rd}"/>
    <ellipse cx="41" cy="31" rx="6" ry="20.5" fill="${Y}"/><ellipse cx="42" cy="31" rx="3" ry="13" fill="${Yd}"/>
    ${line('M51 19l5.5-4M53 31h6.5M51 43l5.5 4', Y, 4)}`,

  cherrypop: icePop(R, '#ffb1a8', Rd),
  lemonpop: icePop(Y, '#fff6b4', Yd),
  limepop: icePop(G, '#c2faab', Gd),
  berrypop: icePop(B, '#b4f1ff', Bd),
  grapepop: icePop(P, '#e9c2ff', Pd),

  soda: `${dot(22, 9, 3.5, W)}${dot(42, 8, 2.8, W)}${dot(32, 6, 4, Bl)}
    <path d="M22 17h20l3 6v27l-3 6H22l-3-6V23z" fill="${R}"/><path d="M22 17h7v39h-7l-3-6V23z" fill="${Rl}"/>
    <path d="M19 31c6-5 10 4 16 0s8-3 10-2v11c-5-2-7 2-12 3s-9-3-14 0z" fill="${W}"/>
    <path d="${starPath(32, 37, 5.5)}" fill="${Y}"/>
    <ellipse cx="32" cy="17" rx="10.5" ry="3.8" fill="${S}"/><ellipse cx="32" cy="17" rx="5" ry="1.7" fill="${Sd}"/>
    ${line('M12 28c-3 5-3 13 0 18M52 28c3 5 3 13 0 18', Y, 3.5)}`,

  balloon: `${line('M32 48c-5 4 5 6 0 12', S, 2.6)}
    <path d="M32 5C21 5 14 13 14 24c0 12 9 21 18 21s18-9 18-21C50 13 43 5 32 5z" fill="${P}"/>
    <path d="M44 10c4 4 6 9 6 14 0 12-9 21-18 21-3 0-6-1-8.5-2.6C38 41 46 28 44 10z" fill="${Pd}"/>
    <path d="M28 49.5l4-5.5 4 5.5z" fill="${Pd}"/>${shine('M21 23c0-6 3-10 8-11.5', 4)}${dot(21.5, 29, 2, 'rgba(255,255,255,.8)')}`,

  piggy: `${dot(31, 10, 7, Y)}<path d="${starPath(31, 10, 4)}" fill="${Yd}"/>
    <rect x="17" y="45" width="8" height="11" rx="3.5" fill="#f0609f"/><rect x="36" y="45" width="8" height="11" rx="3.5" fill="#f0609f"/>
    ${line('M11 33c-5-1-5-7-1-7', '#f0609f', 3)}
    <ellipse cx="31" cy="36" rx="21" ry="16.5" fill="#ff9aca"/><ellipse cx="31" cy="42" rx="17" ry="9.5" fill="#ff80ba"/>
    <path d="M36 19l10-5 1 11z" fill="#f0609f"/><rect x="24" y="20.5" width="13" height="3.6" rx="1.8" fill="${K}"/>
    <ellipse cx="51" cy="37" rx="6.5" ry="7.5" fill="#ffc4e0"/>${dot(50, 35, 1.5, '#c93d7e')}${dot(50, 39.5, 1.5, '#c93d7e')}
    ${dot(41, 31, 2.6, K)}${dot(41.9, 30.1, 0.9, W)}${shine('M16 31c1.5-4 4-6 7.5-7', 3)}`,

  yoyo: `${line('M31 22c0-9 15-5 16-14', S, 3)}<circle cx="47.5" cy="7.5" r="3.5" fill="none" stroke="${S}" stroke-width="2.6"/>
    ${dot(31, 37, 20.5, Bd)}${dot(31, 35, 20, B)}${dot(31, 35, 13, Y)}${dot(31, 35, 8, W)}<path d="${starPath(31, 35.3, 6)}" fill="${R}"/>
    ${shine('M15.5 33c.8-6.5 4.8-11 10-12.6', 3.6)}`,

  disco: `${line('M32 4v12', S, 3)}<rect x="28" y="12" width="8" height="5" rx="2" fill="${Sd}"/>
    ${dot(32, 36, 21, '#8fa3e0')}
    ${[[17.5, 25, 8, 7, Rl], [27, 22, 9.5, 7, W], [38, 23, 8, 7, Bl], [13.5, 33.5, 8, 7.5, W], [23, 31, 8.5, 8, Pl], [33.5, 31, 9, 8, Yl], [44, 32.5, 6.5, 7.5, Rl], [17, 43, 7.5, 7, Yl], [26, 41, 9, 8, Bl], [37, 41, 8, 7.5, W], [28, 50.5, 8.5, 4.5, Pl]].map(([x, y, w, h, c]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.8" fill="${c}"/>`).join('')}
    <path d="M47 21.5A21 21 0 0 1 20 53.3 24 24 0 0 0 47 21.5z" fill="${K}" opacity=".2"/>
    ${twinkle(13, 15, 9, Yl)}${twinkle(54, 14, 7)}${twinkle(55, 54, 6, Yl)}`,

  jackbox: `${line('M32 37l7-3-14-3 14-3-12-3', S, 3.4)}
    ${dot(32, 18, 9.5, '#ffd7a6')}<path d="M22 14.5C24 6 29 5 31 1.5 34 5 40 6 42 14.5c-6-3-14-3-20 0z" fill="${P}"/>${dot(31, 3.5, 3.2, Y)}
    ${dot(28.5, 17.5, 1.7, K)}${dot(35.5, 17.5, 1.7, K)}${line('M28 22c2.5 2.6 5.5 2.6 8 0', Rd, 2.4)}${dot(32, 20, 1.9, R)}
    <path d="M12 37l6-8h28l6 8z" fill="${Bd}"/><rect x="12" y="36" width="40" height="22" rx="4" fill="${B}"/><rect x="12" y="50" width="40" height="8" rx="4" fill="${Bd}"/>
    <path d="${starPath(32, 46.5, 8)}" fill="${Yl}"/>${line('M52 47h5v-5', Sd, 3)}${dot(57, 40.5, 3, R)}`,

  cat: `${line('M49 46c9 0 9-13 1-12', '#f07d1a', 6)}
    <path d="M14 54c-4-12 5-25 20-25s21 12 17 25c-1 3-36 3-37 0z" fill="#ffa63d"/>
    ${line('M36 30.5v7M42.5 33l-2 6', '#f07d1a', 3.4)}
    <path d="M10 22l1-13 9 6h9l9-6 1 13c1 13-6 18-14.5 18S9 35 10 22z" fill="#ffb95c"/>
    <path d="M14 19.5l.5-5 4 2.7zM35 19.5l-.5-5-4 2.7z" fill="#ff8ab4"/>
    ${line('M15.5 26.5c1.5 2 4 2 5.5 0M28 26.5c1.5 2 4 2 5.5 0', K, 2.4)}<path d="M22.7 30.5h3.6l-1.8 2.2z" fill="#f0609f"/>
    ${line('M24.5 33c-1 1.6-3 1.6-4 .4M24.5 33c1 1.6 3 1.6 4 .4', K, 1.7)}
    ${line('M46 8h8l-8 9h8', Pd, 3.4)}${line('M56 21h5l-5 5.4h5', P, 2.6)}`,

  trophy: `${line('M19 15h-8c0 10 3.5 14.5 11 15.5M45 15h8c0 10-3.5 14.5-11 15.5', Yd, 4.6)}
    <path d="M17 8h30v15c0 11-6 18-15 18s-15-7-15-18z" fill="${Y}"/><path d="M37 8h10v15c0 11-6 18-15 18 5-7 6.5-20 5-33z" fill="${Yd}"/>
    <rect x="28" y="39" width="8" height="9" fill="${Yd}"/><path d="M20 47h24l3 10H17z" fill="${P}"/><rect x="17" y="53" width="30" height="5" rx="2.5" fill="${Pd}"/>
    <path d="${starPath(31, 22.5, 8.5)}" fill="${W}"/>${shine('M21.5 13v9', 3)}`,

  rocket: `<g transform="rotate(34 32 32)"><path d="M26.5 46c-1 8 5.5 15 5.5 15s6.5-7 5.5-15z" fill="${Y}"/><path d="M29.3 46c-.5 5 2.7 9 2.7 9s3.2-4 2.7-9z" fill="${W}"/>
    <path d="M23 28l-9 11v9l10-6zM41 28l9 11v9l-10-6z" fill="${R}"/>
    <path d="M32 2c8 7 10.5 15.5 10.5 25v16h-21V27C21.5 17.5 24 9 32 2z" fill="${W}"/><path d="M37 8c4 5.5 5.5 12 5.5 19v16H36C40 31 40 18 37 8z" fill="${S}"/>
    <path d="M32 2c4.5 4 7.3 8.5 8.9 13.5H23.1C24.7 10.5 27.5 6 32 2z" fill="${R}"/>
    ${dot(32, 25.5, 6.2, Bd)}${dot(32, 25.5, 4.2, Bl)}<rect x="24" y="42" width="16" height="4.5" rx="2" fill="${Sd}"/></g>`,

  magnet: `<path d="M9 16h15v17a8 8 0 0 0 16 0V16h15v17a23 23 0 0 1-46 0z" fill="${R}"/><path d="M40 33V16h15v17a23 23 0 0 1-23 23V41a8 8 0 0 0 8-8z" fill="${Rd}"/>
    <rect x="9" y="12" width="15" height="11" rx="2.5" fill="${W}"/><rect x="40" y="12" width="15" height="11" rx="2.5" fill="${S}"/>
    ${shine('M14 28v6c0 4.5 2 8 5 10.5', 3.2)}${line('M16.5 7V3M27 9l2.5-3.5M47.5 7V3M37 9l-2.5-3.5', Y, 3.6)}`,

  popcorn: `${dot(51, 9, 4.6, CREAM)}${dot(54, 12.5, 3.6, Yl)}
    ${[[20, 22, 7.5], [31, 17, 8.5], [43, 21, 7.5], [26, 26, 7.5], [38, 26, 7.5]].map(([x, y, r], i) => `${dot(x, y, r, CREAM)}${dot(x + 2.5, y + 2, r * 0.5, i % 2 ? Yl : '#ffe9a0')}`).join('')}
    <path d="M13 28h38l-5.5 30h-27z" fill="${W}"/><path d="M13 28h8.5l2 30h-5zM29 28h7l-.9 30h-5.2zM43 28h8l-5.5 30h-5z" fill="${R}"/>
    <path d="M12 25.5h40v5.5H12z" fill="${Rd}"/>`,

  // ---------------------------------------------------------- bosses
  slimeball: `<path d="M32 7C16 7 7 18 7 33c0 6-4 8-4 13 0 6 5 9 10 7 2 5 8 5 11 2 3 5 11 5 14 0 3 4 9 3 11-2 6 2 11-1 11-7 0-5-3-7-3-13C57 18 48 7 32 7z" fill="#7cbf12"/>
    <path d="M32 7C16 7 7 18 7 33c0 3-1 5-2 7 4 3 9 1 12-3 4 6 11 6 15 1 4 5 10 4 13-1 3 4 8 5 12 2-1-2 0-4 0-6C57 18 48 7 32 7z" fill="#c4f53a"/>
    ${dot(22.5, 27, 8.5, W)}${dot(41.5, 27, 8.5, W)}${dot(24.5, 28.5, 4.6, K)}${dot(39.5, 28.5, 4.6, K)}${dot(23, 26.5, 1.7, W)}${dot(38, 26.5, 1.7, W)}
    ${line('M13 16.5l12 4.5M51 16.5l-12 4.5', '#4c7a00', 4.2)}
    <path d="M19 38.5h26c-1 8-7 11.5-13 11.5s-12-3.5-13-11.5z" fill="#2f4d00"/><path d="M23 38.5h6l-3 5zM35 38.5h6l-3 5z" fill="${W}"/><path d="M26 47.5c3-3 9-3 12 0-3.5 2.6-8.5 2.6-12 0z" fill="#ff7a9a"/>
    ${shine('M15 20c2-3 4-5 7-6', 3)}`,

  // ---------------------------------------------------------- blockprints
  extratray: `${[[6, R, Rd], [24, Y, Yd], [42, G, Gd]].map(([x, c, d]) => `<rect x="${x}" y="11" width="16" height="17" rx="4" fill="${d}"/><rect x="${x}" y="11" width="16" height="14.5" rx="4" fill="${c}"/>`).join('')}
    <path d="M4 31h56l-5 10H9z" fill="${P}"/>${line('M32 46v12M26 52h12', Gd, 5.5)}`,
  swapper: ARROWS.replace('%a', B).replace('%b', R),
  shelf: `<rect x="5" y="42" width="54" height="8" rx="4" fill="${P}"/><rect x="11" y="50" width="6" height="8" rx="3" fill="${Pd}"/><rect x="47" y="50" width="6" height="8" rx="3" fill="${Pd}"/>
    <rect x="8" y="20" width="20" height="21" rx="5" fill="${Y}"/><path d="${starPath(18, 30.5, 7)}" fill="${W}"/><rect x="35" y="20" width="20" height="21" rx="5" fill="${W}"/><rect x="36.5" y="21.5" width="17" height="18" rx="4" fill="${Pl}" opacity=".45"/>${line('M45 25.5v10M40 30.5h10', Pd, 3.8)}`,
  heavy: `<rect x="12" y="28" width="40" height="8" rx="3" fill="${Sd}"/><rect x="11" y="15" width="11" height="34" rx="5" fill="${P}"/><rect x="42" y="15" width="11" height="34" rx="5" fill="${P}"/><rect x="4" y="21" width="9" height="22" rx="4" fill="${Pd}"/><rect x="51" y="21" width="9" height="22" rx="4" fill="${Pd}"/>${shine('M15.5 21v12M46.5 21v12', 3)}`,
  turbo: `<path d="M38 3L12 35h15l-5 26 30-35H35z" fill="${Yd}"/><path d="M38 3L12 35h15l-3.5 18L46 26H33z" fill="${Yl}"/>`,
  keeper: `<path d="M32 57C10 43 6 31 8 22c2-10 17-13 24-2 7-11 22-8 24 2 2 9-2 21-24 35z" fill="${R}"/><path d="M50 14c4 2 6 5 6 8 2 9-2 21-24 35C48 42 54 28 50 14z" fill="${Rd}"/>${shine('M15 27c-.5-5 3-9 8-9', 4)}`,
  allup: `<path d="M32 4l18 18H40v12H24V22H14z" fill="${G}"/><path d="M32 4l18 18H40v12h-8z" fill="${Gd}"/>${['#86ee78', G, Gd].map((c, i) => `<rect x="${24 - i * 0}" y="${38 + i * 7.5}" width="16" height="5" rx="2.5" fill="${c}"/>`).join('')}`,
  payday: `${[46, 37, 28].map((y, i) => `<ellipse cx="${30 + i * 2}" cy="${y + 5}" rx="20" ry="8.5" fill="#b86a00"/><ellipse cx="${30 + i * 2}" cy="${y}" rx="20" ry="8.5" fill="${Y}"/>`).join('')}<path d="${starPath(34, 28, 8, 0.5)}" transform="matrix(1 0 0 .45 0 15.4)" fill="${Yd}"/>${twinkle(51, 12, 8)}${twinkle(14, 14, 6, Yl)}`,
  window: `<rect x="10" y="22" width="44" height="34" rx="4" fill="${Bd}"/><rect x="15" y="30" width="34" height="20" rx="3" fill="${Bl}"/><path d="M8 10h48l4 15H4z" fill="${W}"/>${[4, 22.7, 41.3].map((x, i) => `<path d="M${[8, 24, 40][i]} 10h8l${[0, 1, 2][i]} 15h-${[11, 9.5, 9.5][i]}z" fill="${R}"/>`).join('')}<path d="${starPath(32, 41, 8)}" fill="${Y}"/>`,
  coupons: `<g transform="rotate(-10 32 32)"><path d="M6 18h52v9a5 5 0 0 0 0 10v9H6v-9a5 5 0 0 0 0-10z" fill="${G}"/>${line('M20 22v4M20 30v4M20 38v4', W, 2.8)}${line('M32 41l15-18', W, 4)}${dot(33.5, 26, 3.7, W)}${dot(45.5, 38, 3.7, W)}</g>`,

  // ---------------------------------------------------------- more tiles: common
  straw: `${tube(LOOP, W, 9)}<path class="thick" d="${LOOP}" fill="none" stroke="${R}" stroke-width="9" stroke-dasharray="6.5 7"/>`,

  boomerang: `${spin(-24, `<path d="M6 51C8 25 19 8 32 8s24 17 26 43c.4 6-7 8.5-10.5 3.5C41 45 38 31 32 31S23 45 16.5 54.5C13 59.5 5.6 57 6 51z" fill="${O}"/>
    <path d="M32 8c13 0 24 17 26 43 .4 6-7 8.5-10.5 3.5C49 38 43 17 32 8z" fill="${Od}"/>
    ${line('M12.5 32l10 5M9.5 42l9.5 5M51.5 32l-10 5M54.5 42l-9.5 5', W, 4)}${shine('M20 21c2.5-3.4 5-5.6 8-6.4', 3.2)}`)}
    ${line('M45 7c6 2.5 10.5 6.5 13 12M43 60c4-1 7.5-3 10-6.5', Yl, 3.8)}`,

  marbles: `${marble(43, 18, 14, G, Yl)}${marble(21, 40, 18.5, B, Yl)}${marble(49, 47, 12.5, R, W)}`,

  sparkler: `${line('M12 61L33 31', Sd, 4.5)}${Array.from({ length: 10 }, (_, i) => spin(i * 36, line(`M38 ${i % 2 ? 9 : 4}V15`, i % 2 ? O : Y, 4.2), 38, 23)).join('')}
    ${twinkle(38, 23, 17, Yl)}${dot(38, 23, 6, W)}${twinkle(56, 49, 7, Yl)}${twinkle(13, 12, 7, PKl)}`,

  tipjar: `${dot(32, 6, 6.5, Yd)}${dot(32, 5, 6.5, Y)}${dot(32, 5, 3, Yl)}
    <path d="M17 20h30c5 4 7 8 7 14v18a8 8 0 0 1-8 8H18a8 8 0 0 1-8-8V34c0-6 2-10 7-14z" fill="#c9f1ff"/>
    ${[[19, 54], [32, 55], [45, 54], [25, 49.5], [39, 49.5]].map(([x, y]) => `${oval(x, y + 1.5, 8, 4.3, Yd)}${oval(x, y, 8, 4.3, Y)}`).join('')}
    <rect x="13" y="14" width="38" height="8" rx="4" fill="${B}"/><rect x="13" y="14" width="38" height="4" rx="2" fill="${Bl}"/>
    <rect x="18" y="27" width="28" height="15" rx="4.5" fill="${W}"/><path d="M32 39.5c-7-4-7.5-9.5-3.5-9.8 1.7 0 2.8.9 3.5 2.1.7-1.2 1.8-2.1 3.5-2.1 4 .3 3.5 5.8-3.5 9.8z" fill="${R}"/>${shine('M14.5 44V34.5c0-3 .8-5 2-6.5', 2.8)}`,

  detector: `${line('M20 46L46 13', Sd, 5.5)}${line('M41 7l13 10', P, 8)}${spin(-52, rect(28, 25, 15, 10, 3, Pd), 35.5, 30)}
    ${oval(19, 51, 18, 9.5, Rd)}${oval(19, 48, 18, 9.5, R)}${oval(19, 47.5, 9, 4.2, W)}${shine('M5.5 46c1.5-3 4-4.5 7.5-5.4', 2.8)}
    ${line('M43 42c4.5 3 6.5 8 6 14M51 36c7 5 10 13 9 21', Y, 4.2)}`,

  train: `${dot(19, 8, 5.5, W)}${dot(9.5, 5, 4, S)}
    <rect x="14" y="17" width="10" height="12" fill="${Yd}"/><rect x="11" y="13" width="16" height="6.5" rx="3" fill="${Y}"/>
    <rect x="8" y="25" width="32" height="20" rx="7" fill="${Rd}"/><rect x="8" y="25" width="32" height="13" rx="6.5" fill="${R}"/>${shine('M13 30.5h9', 3)}
    <rect x="33" y="15" width="22" height="31" rx="3" fill="${B}"/><rect x="38" y="21" width="12" height="11" rx="2.5" fill="#d8f6ff"/><rect x="30" y="9" width="28" height="8" rx="4" fill="${Bd}"/>
    <path d="M9 42L1 56h13z" fill="${Y}"/><rect x="7" y="42" width="50" height="7" rx="3" fill="${P}"/>
    ${[19, 34, 49].map((x) => `${dot(x, 52, 8.5, Yd)}${dot(x, 52, 5.8, Yl)}${dot(x, 52, 2.4, Rd)}`).join('')}`,

  scoops: `<path d="M16 35h32L32 63z" fill="${BRl}"/><path d="M32 35h16L32 63z" fill="#cf8f4a"/>${line('M23 38l14 13M41 38L27 51M33 37l7.5 7', BR, 2.2)}
    <path d="M15 33c-1 6 2 8.5 4.5 8.5s3-3.5 5.5-3.5 3 6 7 6 4.5-5.5 7-5.5 3 3 5.5 3 5-3 4.5-8.5A17 17 0 0 0 32 15a17 17 0 0 0-17 18z" fill="${PK}"/>
    ${dot(32, 17, 13, '#b9f5d4')}<path d="M41 8a13 13 0 0 1-13 21.5C37 27 42 18 41 8z" fill="#7fdcae"/>${[[27, 15], [34, 21], [36, 12], [26, 23]].map(([x, y]) => dot(x, y, 1.9, BRd)).join('')}
    ${dot(31, 3.5, 5, R)}${dot(29.5, 2, 1.5, W)}${shine('M19 30c.6-3 1.8-5 3.6-6.6', 3)}`,

  pinwheel: `${line('M32 28v33', BRl, 5.5)}
    ${[[R, Rd], [Y, Yd], [G, Gd], [B, Bd]].map(([c, d], i) => spin(i * 90, `<path d="M32 26V1c12 1 20 9 20 18-4 5-12 7-20 7z" fill="${c}"/><path d="M32 26V1l11 16z" fill="${d}"/>`, 32, 26)).join('')}
    ${dot(32, 26, 5, W)}${dot(32, 26, 2.2, K)}`,

  // ---------------------------------------------------------- uncommon
  trampoline: `${line('M11 45L6 60M53 45l5 15M25 52l-2 9M39 52l2 9', Sd, 4.5)}
    ${oval(32, 46, 29, 11, Bd)}${oval(32, 43.5, 29, 11, B)}${oval(32, 43.5, 21.5, 7, '#27318a')}${Array.from({ length: 12 }, (_, i) => dot(32 + Math.cos(i * 0.524) * 25.3, 43.5 + Math.sin(i * 0.524) * 9, 1.7, W)).join('')}
    ${dot(32, 15, 12.5, R)}<path d="M32 2.5a12.5 12.5 0 0 1 12.4 11c-8 2.5-16 1.5-22.9-3A12.5 12.5 0 0 1 32 2.5z" fill="${W}"/>${dot(32, 15, 4.5, Y)}
    ${line('M12 29V17M8 21l4-4.5 4 4.5M52 29V17M48 21l4-4.5 4 4.5', Yl, 3.6)}`,

  lunchbox: `${line('M22 20v-5a7 7 0 0 1 7-7h6a7 7 0 0 1 7 7v5', Rd, 6)}
    <rect x="5" y="19" width="54" height="40" rx="10" fill="${Rd}"/><rect x="5" y="19" width="54" height="36" rx="10" fill="${R}"/><rect x="5" y="32" width="54" height="6" fill="${W}"/>
    <rect x="13" y="28" width="10" height="13" rx="3" fill="${Yd}"/><rect x="13" y="28" width="10" height="10.5" rx="3" fill="${Y}"/><rect x="41" y="28" width="10" height="13" rx="3" fill="${Yd}"/><rect x="41" y="28" width="10" height="10.5" rx="3" fill="${Y}"/>
    <path d="${starPath(32, 46, 7.5)}" fill="${Yl}"/>${shine('M11 27c.5-2 1.8-3.2 4-3.5h6', 3.2)}`,

  roller: `${line('M49 16h7v17H31v8', Sd, 5)}<rect x="25.5" y="39" width="11" height="23" rx="5" fill="${Yd}"/><rect x="25.5" y="39" width="7.5" height="23" rx="3.7" fill="${Y}"/>
    <path d="M9 22h35v8a3.8 3.8 0 0 1-7.6 0v-2a3 3 0 0 0-6 0v10a3.8 3.8 0 0 1-7.6 0v-9a3 3 0 0 0-6 0v2a3.8 3.8 0 0 1-7.8 0z" fill="${P}"/>
    <rect x="5" y="5" width="45" height="22" rx="7" fill="${P}"/><rect x="5" y="5" width="45" height="9" rx="4.5" fill="${Pl}"/><rect x="45" y="5" width="5" height="22" rx="2.5" fill="${Pd}"/>`,

  record: `<rect x="3" y="7" width="43" height="50" rx="5" fill="${Od}"/><rect x="3" y="7" width="39" height="50" rx="5" fill="${O}"/>${line('M9 15h9M9 22h5', Yl, 3.4)}
    ${dot(39, 32, 23, '#232a68')}${[18.5, 14.5].map((r) => `<circle cx="39" cy="32" r="${r}" fill="none" stroke="#4a55ad" stroke-width="1.6"/>`).join('')}
    <path d="M39 32L55 15.5a23 23 0 0 1 6 10zM39 32L23 48.5a23 23 0 0 1-6-10z" fill="#8d9af0" opacity=".55"/>
    ${dot(39, 32, 9.5, PK)}<path d="${starPath(39, 32.3, 6)}" fill="${Yl}"/>${dot(39, 32, 1.8, K)}`,

  backpack: `${line('M25 12V9.5a7 7 0 0 1 14 0V12', Gd, 5.5)}<rect x="4" y="31" width="11" height="23" rx="5" fill="${Gd}"/><rect x="49" y="31" width="11" height="23" rx="5" fill="${Gd}"/>
    <path d="M11 32c0-14 8-22 21-22s21 8 21 22v21a8 8 0 0 1-8 8H19a8 8 0 0 1-8-8z" fill="${G}"/><path d="M11 32c0-14 8-22 21-22s21 8 21 22c-12 4-30 4-42 0z" fill="${Gl}"/>
    <rect x="17" y="39" width="30" height="18" rx="6" fill="${Yd}"/><rect x="17" y="39" width="30" height="15.5" rx="6" fill="${Y}"/>${line('M22 44.5h20', Yd, 3)}${dot(36, 45, 3, W)}
    <path d="${starPath(32, 23, 8)}" fill="${W}"/>`,

  beanstalk: `${tube('M33 49C19 41 46 34 33 24S31 9 42 4', Gd, 7)}
    <path d="M36 37c3-10 14-13 24-10-2 10-13 15-24 10z" fill="${G}"/><path d="M28 29C24 19 13 17 4 20c3 10 14 14 24 9z" fill="${Gl}"/><path d="M38 15c4-8 13-9 21-6-3 8-13 11-21 6z" fill="${Gl}"/>
    ${line('M41 35c5-2 9-4 13-5M23 27c-4-2-8-3.6-12-4.5', W, 1.8)}${line('M42 4c5-4 10 0 7 3', Gd, 3)}
    <path d="M19 51h26l-3.5 12h-19z" fill="${O}"/><path d="M34 51h11l-3.5 12H34z" fill="${Od}"/><rect x="16" y="46" width="32" height="8" rx="4" fill="${Ol}"/>`,

  alarm: `${line('M16 54l-5 7M48 54l5 7', Rd, 6)}${line('M32 12V6', Sd, 4.5)}<rect x="26" y="1" width="12" height="6" rx="3" fill="${Sd}"/>
    ${spin(-38, '<path d="M4 13a9.5 9.5 0 0 1 19 0z" fill="#ffc41c"/>', 13.5, 13)}${spin(38, '<path d="M41 13a9.5 9.5 0 0 1 19 0z" fill="#ffc41c"/>', 50.5, 13)}
    ${dot(32, 36.5, 23, Rd)}${dot(32, 35, 22.5, R)}${dot(32, 35, 16, W)}${[[32, 23.5], [43.5, 35], [32, 46.5], [20.5, 35]].map(([x, y]) => dot(x, y, 1.7, Sd)).join('')}
    ${line('M32 35V26M32 35l7 4.5', K, 3.8)}${dot(32, 35, 2.8, Rd)}${shine('M13.5 33c.8-6 4-10.5 9-13', 3)}`,

  glowstick: `${spin(38, stick('#ff5fb4', '#ffd0ea'))}${spin(-38, stick('#5cf03c', '#e2ffd0'))}${twinkle(32, 8, 8, W)}${twinkle(57, 30, 6, Yl)}${twinkle(7, 30, 6, Yl)}`,

  claw: `${line('M32 0v10', Sd, 5.5)}
    <path d="${starPath(32, 45, 19, 0.56)}" fill="${Y}" stroke="${Y}" stroke-width="4" stroke-linejoin="round"/>${dot(27, 43, 2.2, K)}${dot(37, 43, 2.2, K)}${line('M28.5 48c2 2 5 2 7 0', K, 2.2)}
    <rect x="19" y="9" width="26" height="13" rx="6" fill="${Rd}"/><rect x="19" y="9" width="26" height="9.5" rx="4.7" fill="${R}"/>
    ${line('M23 20C8 24 5 37 14 48l7 1M41 20c15 4 18 17 9 28l-7 1', S, 5.5)}${line('M32 22v8', S, 5.5)}${shine('M25 12.5h8', 2.6)}`,

  recycler: `<path d="M12 22h40l-4 34a6 6 0 0 1-6 5H22a6 6 0 0 1-6-5z" fill="${B}"/><path d="M41 22h11l-4 34a6 6 0 0 1-6 5h-4z" fill="${Bd}"/>
    <rect x="25" y="5" width="14" height="10" rx="4" fill="${Bd}"/><rect x="7" y="12" width="50" height="11" rx="5.5" fill="${Bd}"/><rect x="7" y="12" width="50" height="7.5" rx="3.7" fill="${Bl}"/>
    <g transform="translate(18.5 27.5) scale(.42)">${ARROWS.replace(/%a|%b/g, W)}</g>`,

  pinball: `${line('M49 27l7-3.5M50 38l8 2M43 49l5 6', Y, 4.2)}${dot(27, 39, 23.5, Rd)}${dot(27, 36.5, 23, R)}${dot(27, 36.5, 16.5, W)}${dot(27, 36.5, 12.5, Y)}<path d="${starPath(27, 37, 9)}" fill="${R}"/>
    ${dot(51, 13, 10.5, '#7583ad')}${dot(50, 12, 10, S)}${dot(47, 8.8, 3, W)}${shine('M8 35c.8-7 4.5-12 10.5-14.6', 3.4)}`,

  wagon: `${line('M49 36L59 12', Sd, 5)}${line('M53 9l10 4.5', P, 6)}${mini(11, 9, 19, [Yl, Y, Yd])}${mini(31, 14, 14, [Gl, G, Gd])}
    <path d="M4 27h48l-3.5 18a5 5 0 0 1-5 4h-31a5 5 0 0 1-5-4z" fill="${Rd}"/><path d="M4 27h48l-2.5 13H6.5z" fill="${R}"/><rect x="1" y="24" width="54" height="8" rx="4" fill="${Rl}"/>
    ${[15, 41].map((x) => `${dot(x, 52, 9.5, '#3a438c')}${dot(x, 52, 5, W)}${dot(x, 52, 2, '#3a438c')}`).join('')}`,

  parachute: `${line('M6 29l23 20M58 29L35 49M22 29l8 19M42 29l-8 19', S, 2.6)}
    <path d="M3 30C3 12 15 2 32 2s29 10 29 28c-4-4-10.5-4-14.5 0-4-4-10.5-4-14.5 0-4-4-10.5-4-14.5 0C13.5 26 7 26 3 30z" fill="${R}"/>
    <path d="M32 2c-9 4-14 14-14.5 28 4-4 10.5-4 14.5 0 4-4 10.5-4 14.5 0C46 16 41 6 32 2z" fill="${W}"/><path d="M32 2c-3 6-4.3 15-4.3 25.2 1.6.5 3.1 1.4 4.3 2.8 1.2-1.4 2.7-2.3 4.3-2.8C36.3 17 35 8 32 2z" fill="${Y}"/>
    ${mini(23, 45, 18, [Pl, P, Pd])}${shine('M9 20c1.5-5 4-8.5 7.5-11', 3)}`,

  camera: `<rect x="15" y="42" width="34" height="20" rx="3" fill="${W}"/><rect x="19" y="43" width="26" height="14" fill="${Bl}"/><path d="M19 57l8-9 6 6 4-3.5 8 6.5z" fill="${G}"/>
    <rect x="23" y="6" width="18" height="12" rx="4" fill="${Sd}"/><rect x="5" y="13" width="54" height="34" rx="9" fill="${Sd}"/><rect x="5" y="13" width="54" height="30.5" rx="9" fill="${W}"/>
    ${[[R, 0], [Y, 3], [G, 6], [B, 9]].map(([c, y]) => `<rect x="5" y="${21 + y}" width="54" height="3.2" fill="${c}"/>`).join('')}
    ${dot(34, 27.5, 13.5, '#2a3377')}${dot(34, 27.5, 9.5, Bd)}${dot(34, 27.5, 5.5, K)}${dot(30.5, 23.5, 3, W)}<rect x="9" y="16" width="11" height="8" rx="2.5" fill="${Yl}"/>${dot(52, 18, 3.6, R)}`,

  wrecker: `<path d="${burstPath(21, 45, 21, 0.62, 9)}" fill="${Y}"/><path d="${burstPath(21, 45, 13, 0.62, 9, 0.35)}" fill="${O}"/>
    ${[[59, 3], [52.5, 9.5], [46, 16]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4" fill="none" stroke="${Sd}" stroke-width="3.6"/>`).join('')}
    ${dot(32, 33, 18.5, '#37417f')}${dot(32, 31.5, 18, '#5f6cb4')}<path d="M44 18a18 18 0 0 1-22 28.4C35 45 45 33 44 18z" fill="#47528f"/>${dot(25, 24, 4.2, '#c3cdfa')}
    ${mini(2, 50, 10, [Rl, R, Rd])}${mini(13, 55, 8, [Bl, B, Bd])}`,

  comic: `${spin(-7, `<rect x="14" y="8" width="42" height="53" rx="3" fill="${Sd}"/><rect x="12" y="6" width="42" height="53" rx="3" fill="${W}"/><rect x="9" y="4" width="42" height="53" rx="3" fill="${B}"/><rect x="9" y="4" width="7" height="53" rx="3" fill="${Bd}"/>
    <path d="${burstPath(33, 32, 21, 0.66, 11)}" fill="${Y}"/><path d="${burstPath(33, 32, 15.5, 0.7, 11, 0.3)}" fill="${Yl}"/>
    <text x="33" y="37" text-anchor="middle" font-family="Popcade, sans-serif" font-size="14" fill="${R}">POW</text>${line('M21 10h22', W, 4)}`)}`,

  coaster: `${line('M9 61V50M22 61V54M42 61V54M55 61V50', S, 3.8)}${line('M32 61V6', S, 3.2)}
    ${tube('M-1 54H27C44 54 53 43 53 29S44 5 32 5 11 15 11 29s9 25 26 25h28', Rd, 8)}${line('M-1 52.5H27C43 52.5 51.5 42 51.5 29S43 6.5 32 6.5 12.5 16 12.5 29 21 52.5 37 52.5h28', Rl, 2.4)}
    ${spin(-52, `<rect x="4" y="12" width="17" height="12" rx="5" fill="${Yd}"/><rect x="4" y="12" width="17" height="9" rx="4.5" fill="${Y}"/>`, 12.5, 18)}${spin(-14, `<rect x="20" y="-3" width="17" height="12" rx="5" fill="${Gd}"/><rect x="20" y="-3" width="17" height="9" rx="4.5" fill="${G}"/>`, 28, 3)}${spin(28, `<rect x="38" y="2" width="18" height="13" rx="5" fill="${Bd}"/><rect x="38" y="2" width="18" height="10" rx="5" fill="${B}"/>${dot(52, 7, 2.2, Yl)}`, 47, 8)}
    ${twinkle(59, 24, 5, Yl)}`,

  // ---------------------------------------------------------- rare
  spinner: `${[R, Y, G].map((c, i) => spin(i * 120, `<rect x="21" y="3" width="22" height="33" rx="11" fill="${c}"/>`, 32, 35)).join('')}${dot(32, 35, 14, B)}
    ${[0, 120, 240].map((a) => spin(a, `${dot(32, 14.5, 6.8, S)}${dot(32, 14.5, 3.2, '#4b5590')}`, 32, 35)).join('')}${dot(32, 35, 8.5, S)}${dot(32, 35, 5, W)}${dot(32, 35, 2.2, B)}
    ${line('M7 24c1.5-6 4.5-10.5 9-14M57 24c-1.5-6-4.5-10.5-9-14', Yl, 3.6)}`,

  robot: `${line('M32 9V4', Sd, 4)}${dot(32, 3.5, 4.3, R)}<rect x="7" y="17" width="8" height="12" rx="3" fill="${Sd}"/><rect x="49" y="17" width="8" height="12" rx="3" fill="${Sd}"/>
    ${line('M15 43c-6 1-9 5-9 11M49 43c6 1 9 5 9 11', Sd, 5.5)}<rect x="19" y="55" width="11" height="7" rx="3" fill="${Sd}"/><rect x="34" y="55" width="11" height="7" rx="3" fill="${Sd}"/>
    <rect x="16" y="36" width="32" height="22" rx="7" fill="${Bd}"/><rect x="16" y="36" width="32" height="19" rx="7" fill="${B}"/><rect x="22" y="42" width="20" height="9" rx="3" fill="${W}"/>${dot(27, 46.5, 2.3, R)}${dot(32, 46.5, 2.3, Y)}${dot(37, 46.5, 2.3, G)}
    <rect x="12" y="8" width="40" height="29" rx="9" fill="${Bd}"/><rect x="12" y="8" width="40" height="26" rx="9" fill="${Bl}"/><rect x="17" y="14" width="30" height="16" rx="6" fill="${K}"/>
    ${dot(25, 20.5, 4, Yl)}${dot(39, 20.5, 4, Yl)}${line('M27.5 26c2.5 1.6 6.5 1.6 9 0', Yl, 2.4)}`,

  champ: `<path d="M0 20l16-2v28L0 44zM64 20l-16-2v28l16-2z" fill="${P}"/><path d="M0 40l16 2v4L0 44zM64 40l-16 2v4l16-2z" fill="${Pd}"/>${dot(10, 32, 6.5, Yd)}${dot(10, 31, 6, Yl)}${dot(54, 32, 6.5, Yd)}${dot(54, 31, 6, Yl)}
    <path d="${burstPath(32, 33, 25, 0.86, 14)}" fill="${Yd}"/>${dot(32, 32, 20.5, Y)}${dot(32, 32, 15.5, R)}<path d="${starPath(32, 33, 11.5)}" fill="${Yl}"/>${shine('M15.5 29c1-5.5 4-9.5 8.5-12', 3)}`,

  kaleido: `${spin(45, `<rect x="28" y="17" width="33" height="20" rx="5" fill="${Pd}"/><rect x="28" y="17" width="33" height="12.5" rx="5" fill="${P}"/><rect x="56" y="15" width="7" height="24" rx="3" fill="${Yd}"/><rect x="43" y="17" width="5" height="20" fill="${Y}"/>`, 26, 27)}
    ${dot(25, 27, 24.5, Yd)}${dot(25, 26, 24, Y)}${dot(25, 26, 20, W)}
    ${[R, Y, G, B, P, PK].map((c, i) => spin(i * 60, `<path d="M25 26L15 8.7a20 20 0 0 1 20 0z" fill="${c}"/>`, 25, 26)).join('')}
    ${[0, 1, 2, 3, 4, 5].map((i) => spin(30 + i * 60, `<path d="M25 26l-4.7-10 4.7-5 4.7 5z" fill="${W}" opacity=".9"/>`, 25, 26)).join('')}${[Yl, PKl].map((c, i) => `<path d="${starPath(25, 26, 8 - i * 4, 0.6)}" fill="${c}"/>`).join('')}`,

  pinata: `${line('M30 27V-2', S, 2.6)}${line('M12 29c-6 0-8 5-9 11', R, 5)}
    ${[[12, R], [20, B], [33, G], [40, P]].map(([x, c]) => fringe(x, 43, 8, 11, c) + fringe(x, 51, 8, 11, Y)).join('')}
    ${fringe(9, 40, 41, 9, B)}${fringe(9, 34, 41, 9, G)}${fringe(9, 28, 41, 9, Y)}${fringe(10, 23, 38, 8, R)}
    <path d="M39 12L35-1l9 5 4 8z" fill="${P}"/>${fringe(37, 18, 14, 9, P)}${fringe(37, 13, 24, 9, PK)}${fringe(37, 7, 21, 9, O)}${dot(47.5, 13, 2.4, K)}${dot(48.2, 12.2, 0.8, W)}<rect x="55" y="12" width="7.5" height="9" rx="3" fill="${PKl}"/>${dot(60, 15.5, 1.1, PKd)}`,

  // ---------------------------------------------------------- one more blockprint
  belt: `<path d="M0 26c20 5 44 5 64 0v13c-20 5-44 5-64 0z" fill="${Od}"/><path d="M0 26c20 5 44 5 64 0v8c-20 5-44 5-64 0z" fill="${O}"/>
    <rect x="5" y="24" width="15" height="27" rx="5" fill="${Bd}"/><rect x="5" y="24" width="15" height="24" rx="5" fill="${B}"/><rect x="3" y="22" width="19" height="11" rx="4" fill="${Bl}"/>${dot(12.5, 33, 2.3, Y)}
    <rect x="44" y="24" width="15" height="27" rx="5" fill="${Gd}"/><rect x="44" y="24" width="15" height="24" rx="5" fill="${G}"/><rect x="42" y="22" width="19" height="11" rx="4" fill="${Gl}"/>${dot(51.5, 33, 2.3, Y)}
    <rect x="24" y="22" width="16" height="24" rx="4.5" fill="${Yd}"/><rect x="24" y="22" width="16" height="21.5" rx="4.5" fill="${Y}"/><path d="M34 26l-6 8h4l-2 6 6.5-8H32z" fill="${R}"/>
    ${twinkle(32, 9, 9, Yl)}${twinkle(52, 11, 6)}${twinkle(13, 11, 6)}`,

  // ---------------------------------------------------------- boosters
  hammer: `${spin(38, `<rect x="27" y="24" width="10" height="41" rx="5" fill="${Yd}"/><rect x="27" y="24" width="6.5" height="41" rx="3.2" fill="${Y}"/>
    <rect x="12" y="3" width="40" height="23" rx="5" fill="${Rd}"/><rect x="12" y="3" width="40" height="19" rx="5" fill="${R}"/>${line('M24 5v18M32 5v18M40 5v18', Rd, 2.6)}
    <rect x="5" y="0" width="12" height="29" rx="5" fill="${Pd}"/><rect x="5" y="0" width="12" height="25" rx="5" fill="${P}"/><rect x="47" y="0" width="12" height="29" rx="5" fill="${Pd}"/><rect x="47" y="0" width="12" height="25" rx="5" fill="${P}"/>${shine('M9 6v9', 3)}`)}`,

  fresh: `${spin(8, `<g transform="translate(-7 -7) scale(1.22)">${ARROWS.replace('%a', G).replace('%b', Gd)}</g>`)}${mini(21.5, 21, 21, [Yl, Y, Yd])}`,

  doubleup: `<path d="${burstPath(32, 32, 34, 0.78, 12)}" fill="${O}"/><path d="${burstPath(32, 32, 26, 0.78, 12, 0.26)}" fill="${Yl}"/>
    <text x="31.5" y="43.5" text-anchor="middle" font-family="Popcade, sans-serif" font-size="32" fill="${R}" stroke="${W}" stroke-width="5" stroke-linejoin="round" paint-order="stroke">×2</text>`,

  patch: `${mini(6, 8, 24, [Bl, B, Bd])}${mini(34, 32, 24, [Gl, G, Gd])}${spin(-42, `<rect x="0" y="21" width="64" height="23" rx="11.5" fill="#e8955f"/><rect x="0" y="20" width="64" height="21.5" rx="10.7" fill="#ffbe94"/><rect x="21" y="20" width="22" height="21.5" fill="#ffe3cf"/>
    ${[[9, 27], [15, 34], [9, 34], [15, 27], [49, 27], [55, 34], [49, 34], [55, 27]].map(([x, y]) => dot(x, y, 1.5, '#e8955f')).join('')}${line('M28 31h8M32 27v8', R, 4)}`)}`,

  spare: `<text x="32" y="28" text-anchor="middle" font-family="Popcade, sans-serif" font-size="34" fill="${Yl}" stroke="${Od}" stroke-width="5" stroke-linejoin="round" paint-order="stroke">+1</text>
    ${mini(8, 31, 15.5, [Rl, R, Rd])}${mini(24.5, 31, 15.5, [Bl, B, Bd])}${mini(41, 31, 15.5, [Gl, G, Gd])}<path d="M2 46h60l-5 13a4 4 0 0 1-4 2.5H11A4 4 0 0 1 7 59z" fill="${Pd}"/><path d="M2 46h60l-3 8H5z" fill="${P}"/>`,

  filler: `<path d="${JIG}" fill="${Pd}" transform="translate(0 2.5)"/><path d="${JIG}" fill="${P}"/><path d="${JIG}" fill="${Pl}" opacity=".55" transform="translate(6.5 7) scale(.78)"/>${shine('M8.5 34V24c0-2 1-3.2 3-3.5h5', 3)}`,

  paint: `${line('M11 24C11 1 53 1 53 24', Sd, 4.2)}<path d="M10 23h44l-5 33a7 7 0 0 1-7 6H22a7 7 0 0 1-7-6z" fill="${S}"/><path d="M42 23h12l-5 33a7 7 0 0 1-7 6h-4z" fill="${Sd}"/>
    <path d="M9 24c1 4 0 13 4 13s3-6 5.5-6 2 18 7 18 3.5-15 7-15 3 6 6 6 3.5-9 7-9 3 2 5 2 3.5-5 4.5-9z" fill="${B}"/>${oval(32, 23, 23, 8, Bd)}${oval(32, 22, 22, 6.8, Bl)}${shine('M25 41v-9', 2.8)}`,

  copycat: `${catBlock(26, 6, 34, [Pl, P, Pd])}${catBlock(2, 24, 37, [Yl, Y, Yd])}`,

  wand: `${spin(-40, `<rect x="27.5" y="22" width="9" height="46" rx="4.5" fill="${Pd}"/><rect x="27.5" y="22" width="6" height="46" rx="3" fill="${P}"/><rect x="27.5" y="59" width="9" height="9" rx="4" fill="${W}"/>`, 32, 32)}
    <path d="${starPath(23, 22, 21, 0.54)}" fill="${Yd}" stroke="${Yd}" stroke-width="4" stroke-linejoin="round" transform="translate(0 1.8)"/><path d="${starPath(23, 22, 21, 0.54)}" fill="${Y}" stroke="${Y}" stroke-width="4" stroke-linejoin="round"/>
    ${dot(18.5, 21, 2.3, K)}${dot(28, 21, 2.3, K)}${line('M20 26c2 2 4.5 2 6.5 0', K, 2.2)}${twinkle(54, 13, 9, Yl)}${twinkle(10, 54, 7, PKl)}${twinkle(57, 34, 5)}`,

  // A pink eraser in its blue sleeve, rubbing out a block: only crumbs and a ghost of it are left.
  eraser: `<g opacity=".42">${mini(3, 36, 24, [Gl, G, Gd])}</g>
    ${RUBBER}
    ${rect(30, 50, 7, 4.5, 2.2, PK)}${rect(39, 56, 5.5, 3.6, 1.8, PKl)}${rect(25, 58, 4.5, 3.2, 1.6, PKd)}${twinkle(57, 52, 6, PKl)}${twinkle(7, 9, 5)}`,
  // The rubber alone, in the middle: what the erase animation rubs over the block.
  rubber: `<g transform="translate(-2 3)">${RUBBER}</g>`,

  // ---------------------------------------------------------- chaos boosters (the game shows their painted badges)
  coinflip: `${line('M5 26C7 13 15 5 26 3', W, 3.6)}<path d="M24-1.5l8 4.5-7.5 5z" fill="${W}"/>${line('M59 38c-2 13-10 21-21 23', W, 3.6)}<path d="M40 65.5l-8-4.5 7.5-5z" fill="${W}"/>
    ${spin(-16, `${oval(35.5, 32, 17, 24, Yd)}${rect(30, 8, 5.5, 48, 0, Yd)}${oval(30, 32, 17, 24, Y)}${oval(30, 32, 12, 18.5, Yl)}
    <text x="30" y="43" text-anchor="middle" font-family="Popcade, sans-serif" font-size="30" fill="${Yd}">?</text>`)}${shine('M19 25c1-5 3-9 6-11', 3)}`,

  blackhole: `${dot(32, 34, 27, '#3a0f73')}${dot(32, 32, 27, Pd)}
    ${[0, 120, 240].map((a) => spin(a, line('M32 6c13 0 23 9 23 21', Pl, 4.6))).join('')}${[60, 180, 300].map((a) => spin(a, line('M32 13c8 0 14 5 15 12', P, 3.6))).join('')}
    ${dot(32, 32, 11, K)}<circle cx="32" cy="32" r="11" fill="none" stroke="${PKl}" stroke-width="2.6"/>
    ${spin(-25, mini(1, 1, 14, [Bl, B, Bd]), 8, 8)}${spin(30, mini(50, 49, 12, [Yl, Y, Yd]), 56, 55)}${twinkle(57, 8, 6, PKl)}${twinkle(6, 57, 5)}`,

  gravity: `${mini(3, 43, 19, [Rl, R, Rd])}${mini(22.5, 43, 19, [Yl, Y, Yd])}${mini(42, 43, 19, [Gl, G, Gd])}
    ${mini(22.5, 16, 19, [Bl, B, Bd])}${line('M26.5 4v7M32 1.5v9.5M37.5 4v7', W, 3.2)}
    ${line('M8 5v25M2 24l6 7 6-7', P, 5.5)}${line('M56 5v25M50 24l6 7 6-7', P, 5.5)}`,

  jackpot: `<rect x="2" y="9" width="60" height="42" rx="11" fill="${Rd}"/><rect x="2" y="7" width="60" height="40" rx="11" fill="${R}"/>
    ${[7.5, 25, 42.5].map((x) => rect(x, 13, 14, 28, 4.5, W)).join('')}
    ${[14.5, 32, 49.5].map((x) => `<text x="${x}" y="36" text-anchor="middle" font-family="Popcade, sans-serif" font-size="23" fill="${Y}" stroke="${Od}" stroke-width="3" stroke-linejoin="round" paint-order="stroke">7</text>`).join('')}
    ${[[19, 56], [32, 58.5], [45, 56]].map(([x, y]) => `${dot(x, y + 1.2, 7, Yd)}${dot(x, y, 7, Y)}${dot(x, y, 4, Yl)}`).join('')}${twinkle(58, 4, 6, Yl)}${twinkle(5, 3, 5)}`,

  devil: `<path d="M13 22C6 15 5 6 9 0c2 8 8 11 14 12zM51 22c7-7 8-16 4-22-2 8-8 11-14 12z" fill="#8f0f33"/>
    ${dot(31, 37, 23, Rd)}${dot(31, 35, 23, R)}<path d="M8.5 32a23 23 0 0 1 45 0c-14-7-31-7-45 0z" fill="${Rl}"/>
    ${eye(22, 33, 5.5, 0.45, 0.15)}${eye(40, 33, 5.5, 0.45, 0.15)}${line('M13 24l12 5M49 24l-12 5', K, 3.6)}
    <path d="M18 43c8 6 18 6 26 0-2 8-7 12-13 12s-11-4-13-12z" fill="${K}"/><path d="M22 44.5l3 4.5 2.5-3.5zM35 45.5l2.5 3.5 3-4.5z" fill="${W}"/>
    <g transform="rotate(14 54 52)"><rect x="46" y="41" width="16" height="21" rx="2.5" fill="${CREAM}"/>${line('M49.5 46h9M49.5 50.5h9M49.5 56c2-2.5 4 1.5 7.5-2', BRd, 1.7)}</g>`,

  shrink: `<rect x="4" y="4" width="56" height="56" rx="13" fill="none" stroke="${W}" stroke-width="3.6" stroke-dasharray="8 6"/>
    ${mini(22, 22, 20, [Pl, P, Pd])}${['M9 9l9 9M18 11v7h-7', 'M55 9l-9 9M46 11v7h7', 'M9 55l9-9M18 53v-7h-7', 'M55 55l-9-9M46 53v-7h7'].map((d) => line(d, Y, 4.4)).join('')}`,

  sacrifice: `<path d="M32 1C40 13 53 21 53 39a21 21 0 0 1-42 0c0-8 3.5-13 8-17 0 6 3 9 6 10-2-8 2-20 7-31z" fill="${O}"/>
    <path d="M32 18c4 7 11 11 11 22a11 11 0 0 1-22 0c0-6 3-9.5 5.5-11.5 0 4 2 6.5 4 6.5-1-5 0-12 1.5-17z" fill="${Y}"/>
    ${rect(19, 35, 26, 26, 7, Td)}${rect(19, 35, 26, 23.5, 7, T)}${line('M33.5 36l-5 8.5 6 4-4.5 8.5', K, 2.8)}${shine('M23 48v-6.5', 2.6)}${twinkle(56, 9, 6, Yl)}${twinkle(8, 12, 5)}`,

  overtime: `${rect(25, 0, 12, 7, 3, Sd)}${rect(28.5, 5, 5, 6, 1, Sd)}${spin(42, rect(45, 7, 7, 10, 3, Sd), 31, 35)}
    ${dot(31, 37, 24, Bd)}${dot(31, 35, 24, B)}${dot(31, 35, 18.5, W)}${line('M31 35V22M31 35l8 5', K, 3.6)}${dot(31, 35, 3.2, R)}
    <text x="51" y="63" text-anchor="middle" font-family="Popcade, sans-serif" font-size="24" fill="${Yl}" stroke="${Od}" stroke-width="5" stroke-linejoin="round" paint-order="stroke">+3</text>`,

  midas: `<path d="M5 45l7-8h13l7 8-13.5 15z" fill="${Bd}"/><path d="M5 45l7-8h13l7 8z" fill="${Bl}"/><path d="M12 37l6.5 8 6.5-8M5 45h27M18.5 45v15" fill="none" stroke="${W}" stroke-width="1.6" opacity=".85"/>
    <rect x="31" y="15" width="26" height="28" rx="10" fill="${Yd}"/><rect x="31" y="14" width="26" height="26" rx="10" fill="${Y}"/>
    <rect x="8" y="15" width="31" height="10" rx="5" fill="${Yd}"/><rect x="8" y="14" width="31" height="9" rx="4.5" fill="${Y}"/>
    ${spin(-32, rect(30, 3, 10, 16, 5, Y), 35, 12)}${line('M37 30h14M37 35.5h14', Yd, 2.4)}<rect x="54" y="11" width="9" height="33" rx="3.5" fill="${W}"/>${shine('M13 17.5h10', 2.2)}
    ${twinkle(10, 31, 5, Yl)}${twinkle(36, 54, 6, Yl)}${twinkle(4, 7, 4)}`,

  dynamite: `${line('M32.5 18c0-7 4-10 9-10s8-2 10-5', BRd, 3.2)}<path d="${burstPath(53, 4, 8.5, 0.45, 8)}" fill="${Y}"/>${dot(53, 4, 3, W)}
    ${[12, 26, 40].map((x) => `${rect(x, 18, 13, 43, 5, Rd)}${rect(x, 18, 13, 40, 5, R)}${shine(`M${x + 3.5} 23v11`, 2.4)}`).join('')}
    ${rect(9, 30, 47, 7, 2, K)}${rect(9, 46, 47, 7, 2, K)}`,

  // ---------------------------------------------------------- more bosses
  sticky: `${tube('M17 22C14 12 10 8 3 4M47 22c3-10 7-14 14-18', PK, 7)}
    <path d="M32 8c15 0 24 10 24 24 0 6 5 9 5 14 0 5-4 7-8 5-1 8-9 9-12 4-2 6-12 6-14 0-3 5-11 4-12-4-4 2-8 0-8-5 0-5 5-8 5-14C12 18 19 8 32 8z" fill="${PKd}"/>
    <path d="M32 8c15 0 24 10 24 24 0 4 2.5 6.5 4 9.5-3 3.5-8 2-10-1-3 6-10 6-13 1-3 4-9 4-12 0-3 5-10 5-13-1-2.5 3-6 3-8-.5C5.5 38 12 37 12 32 12 18 19 8 32 8z" fill="${PK}"/>
    ${eye(23, 27, 7.5, 0.25, 0.2)}${eye(41, 27, 7.5, -0.25, 0.2)}<path d="M14.5 25.5a8.5 8.5 0 0 1 17 1.5zM49.5 25.5a8.5 8.5 0 0 0-17 1.5z" fill="${PKd}"/>
    ${dot(33, 44, 11.5, '#ffd3ea')}<path d="M41.5 36.5a11.5 11.5 0 0 1-16 16c8-1 15-8 16-16z" fill="#ff9fd0"/>${dot(29, 39.5, 2.8, W)}${shine('M18 16c2-2 4.5-3.2 7.5-3.8', 3.4)}`,

  speedy: `${line('M-1 21h13M-3 33h9M0 45h12', Yl, 4.5)}
    ${dot(36, 33, 26.5, Rd)}${dot(36, 31, 26, R)}<path d="M28 6.3c5-1.7 11-1.7 16 0L42 24H30z" fill="${W}"/><path d="M32.5 5.2h7L38.5 24h-5z" fill="${B}"/>
    <path d="M13 23h46c4 4 3.5 15 0 19H21c-8-3-10-13-8-19z" fill="${K}"/><path d="M17 26h41c2.5 3.5 2 10 0 13H24c-6-2-8-8-7-13z" fill="#8fe2ff"/>
    ${dot(32, 32, 5.8, W)}${dot(48, 32, 5.8, W)}${dot(34, 33, 3.2, K)}${dot(50, 33, 3.2, K)}${line('M25 25.5l11 3.5M55 25.5L44 29', K, 4)}
    ${line('M31 50c5 3 13 3 18-1.5', W, 3.8)}${shine('M16 17c2.5-3.5 5.5-6 9-7.6', 3.6)}`,

  thief: `<path d="M9 25C9 9 18 2 32 2s23 7 23 23z" fill="${P}"/><path d="M12 14.5h40l2 6H10zM20 5h24l5 5H15z" fill="${W}"/>
    <path d="M11 26h42v12c0 14-9 23-21 23S11 52 11 38z" fill="${SKIN}"/><path d="M53 26v12c0 14-9 23-21 23 10-5 15-16 14-35z" fill="${SKINd}"/><rect x="6" y="19" width="52" height="10" rx="5" fill="${Pd}"/>
    <path d="M6 29h52v9c-2 7-9 10-16 9-4.5-.7-6.5-4-10-4s-5.5 3.3-10 4c-7 1-14-2-16-9z" fill="${K}"/>
    ${dot(21, 37, 6.2, W)}${dot(43, 37, 6.2, W)}${dot(23.5, 37.5, 3.2, K)}${dot(45.5, 37.5, 3.2, K)}${line('M14 30.5l11 3.5M50 30.5L39 34', K, 3.5)}
    ${line('M24 52c5 4 12 3.5 17-2.5', Rd, 3.6)}${[[52, 56, R], [58, 49, Y], [60, 58, B]].map(([x, y, c]) => dot(x, y, 4.2, c)).join('')}`,

  blockhead: `<rect x="5" y="7" width="54" height="54" rx="12" fill="#5f6b88"/><rect x="5" y="5" width="54" height="51" rx="12" fill="#9aa5bf"/><path d="M5 17A12 12 0 0 1 17 5h30a12 12 0 0 1 12 12v2H5z" fill="#cdd6e8"/>
    ${line('M46 6l-5 8 6 5-3 7M8 44l6-3 3 5', '#5f6b88', 3)}${[[13, 12], [30, 10], [52, 34], [10, 34]].map(([x, y]) => oval(x, y, 2.6, 1.9, '#7d89a6')).join('')}
    ${dot(21, 31, 7, W)}${dot(43, 31, 7, W)}${dot(23, 32, 3.7, K)}${dot(41, 32, 3.7, K)}<path d="M10 20l20 6v5l-20-4zM54 20l-20 6v5l20-4z" fill="#3d4763"/>
    <rect x="15" y="41" width="34" height="11" rx="4" fill="${K}"/><path d="M18 41h7v6h-7zM28.5 41h7v6h-7zM39 41h7v6h-7z" fill="${W}"/>`,

  peekaboo: `<path d="M32 3C16 3 8 14 8 31v25c0 5 5 6 8 2.5l3-3.5 6.5 6 6.5-6 6.5 6 6.5-6 3 3.5c3 3.5 8 2.5 8-2.5V31C56 14 48 3 32 3z" fill="#b9cdf6"/><path d="M32 3C16 3 8 14 8 31v22c3 3 6 2 8-1l3-3.5 6.5 6 6.5-6 6 5.5c8-8 12-34 4-48A22 22 0 0 0 32 3z" fill="#f1f6ff"/>
    ${eye(42, 25, 7.5, -0.2, 0.25)}<path d="M22 39h20c0 8-4 12.5-10 12.5S22 47 22 39z" fill="${K}"/><path d="M26 48c3-3.5 9-3.5 12 0-3.5 4.5-8.5 4.5-12 0z" fill="#ff7a9a"/>
    ${dot(48, 37, 3.8, PKl)}<path d="M9 33c0-6 1-12 5-13 2-.5 2.5 1 2.6 2 .5-3 2-4.3 3.9-4.3s2.8 1.6 2.9 3.3c1-1.8 2.3-2.3 3.8-2 2.2.5 2.6 3 2.2 6C28.5 32 25 37 18 37c-4 0-9-1-9-4z" fill="#cfdffc"/>${line('M16.6 22.5l1 5M23.4 21.5l-.5 5.5', '#93aee6', 2.2)}${shine('M14 15c2-3.5 4.5-6 8-7.4', 3.4)}`,

  dizzy: `${dot(32, 40, 23.5, Od)}${dot(32, 38, 23, O)}<path d="M32 15a23 23 0 0 1 22.5 18c-14-9-31-9-45 0A23 23 0 0 1 32 15z" fill="${Ol}"/>
    ${dot(22, 35, 9, W)}${dot(42, 35, 9, W)}${line(swirl(22, 35), K, 2.5)}${line(swirl(42, 35), K, 2.5)}${line('M21 51c2.5-4 5 2.5 8-.5s4.5-3.5 7.5 0 4.5 1.5 6.5-1.5', K, 3.6)}
    <ellipse cx="32" cy="10" rx="27" ry="7" fill="none" stroke="${W}" stroke-width="2.6" opacity=".8"/><path d="${starPath(7, 11, 8)}" fill="${Y}"/><path d="${starPath(32, 5, 8)}" fill="${Yl}"/><path d="${starPath(57, 11, 8)}" fill="${Y}"/>`,

  bigshot: `<path d="M11 26h42v12c0 14-9 23-21 23S11 52 11 38z" fill="${SKIN}"/><path d="M53 26v12c0 14-9 23-21 23 10-5 15-16 14-35z" fill="${SKINd}"/>
    <path d="M15 22L13-1h38l-2 23z" fill="#2b3484"/><path d="M39-1h12l-2 23H38z" fill="#1d2463"/><path d="M14.3 13h35.4l-.7 8H15z" fill="${R}"/><rect x="4" y="19" width="56" height="8.5" rx="4.2" fill="#2b3484"/>
    ${eye(22, 35, 6, 0.15, 0.1)}${line('M14 29.5l12 1.5', BRd, 3.8)}${dot(43, 36, 9.5, Yd)}${dot(43, 35, 9.5, Y)}${dot(43, 35, 7, W)}${dot(42, 35.5, 3.5, K)}${dot(41, 34, 1.2, W)}${line('M52 37c3 6 3 12 0 18', Y, 2.6)}
    <path d="M32 45c4-5 13-4 18 3-5-1-8 4.5-14 3-2-.5-3.4-1.6-4-3-.6 1.4-2 2.5-4 3-6 1.5-9-4-14-3 5-7 14-8 18-3z" fill="${BRd}"/>${line('M28 54.5c2.5 1.3 5.5 1.3 8 0', Rd, 3)}`,

  frame: `<rect x="1" y="3" width="62" height="60" rx="9" fill="${Yd}"/><rect x="1" y="1" width="62" height="58" rx="9" fill="${Y}"/><rect x="5.5" y="5.5" width="53" height="49" rx="5" fill="none" stroke="${Yl}" stroke-width="3"/>
    ${[[7, 7], [57, 7], [7, 53], [57, 53]].map(([x, y]) => `${dot(x, y, 6.5, Od)}${dot(x, y - 1, 5.5, Yl)}`).join('')}<rect x="12" y="12" width="40" height="36" rx="4" fill="${Td}"/><rect x="12" y="15" width="40" height="33" rx="4" fill="${T}"/>
    ${dot(23, 28, 7, W)}${dot(41, 28, 7, W)}${dot(24.5, 29.5, 3.7, K)}${dot(39.5, 29.5, 3.7, K)}${line('M15 18.5l13 5M49 18.5l-13 5', K, 4.4)}<path d="M20 39h24v1.5c0 3.5-5 5-12 5s-12-1.5-12-5z" fill="${K}"/><path d="M23 39h5l-2.5 4zM36 39h5l-2.5 4z" fill="${W}"/>`,

  double: `${imp(43, 39, [Bl, B, Bd], -1)}${imp(21, 36, [Rl, R, Rd], 1)}`,

  leaky: `<path d="M32-1C42 12 57 25 57 41a25 23 0 0 1-50 0C7 25 22 12 32-1z" fill="${Bd}"/><path d="M32-1C42 12 57 25 57 41c0 5-1.5 9-4 12.5C46 60 14 60 9 49a23 23 0 0 1-2-8C7 25 22 12 32-1z" fill="${B}"/><path d="M32-1c-4 10-13 24-15 36-1 6-4 8-9.8 8.5L7 41C7 25 22 12 32-1z" fill="${Bl}"/>
    ${eye(24, 36, 6.5, 0.2, 0.2)}${eye(42, 36, 6.5, -0.2, 0.2)}${line('M16 26.5l12 3.5M50 26.5L38 30', '#084a96', 4)}<path d="M22 47c6-4 15-4 21 0-2 6-6 8-10.5 8S24 53 22 47z" fill="${K}"/><path d="M26 45.3l2.5 4 2.5-4.6zM35 44.7l2.5 4.6 2.5-3.7z" fill="${W}"/>
    ${spin(38, '<rect x="35" y="11" width="19" height="9" rx="4.5" fill="#ffbe94"/><rect x="41.5" y="11" width="6" height="9" fill="#ffe3cf"/>', 44, 15)}
    <path d="M4 52c3 4 4.5 6 4.5 8.5a4.5 4.5 0 0 1-9 0C-.5 58 1 56 4 52zM60 46c3 4 4.5 6 4.5 8.5a4.5 4.5 0 0 1-9 0c0-2.5 1.5-4.5 4.5-8.5z" fill="${Bl}"/>`,

  giant: `<path d="M16 16C6 14 1 7 3-2c6 5 14 5 20 9zM48 16c10-2 15-9 13-18-6 5-14 5-20 9z" fill="${CREAM}"/>${oval(5, 34, 6, 8, Td)}${oval(59, 34, 6, 8, Td)}
    <path d="M6 31C6 14 16 5 32 5s26 9 26 26v9c0 14-11 22-26 22S6 54 6 40z" fill="${Td}"/><path d="M6 31C6 14 16 5 32 5s26 9 26 26v5c0 14-11 22-26 22S6 50 6 36z" fill="${T}"/>
    ${dot(32, 27, 12.5, W)}${dot(32, 29, 7, '#ffb31a')}${dot(32, 29, 4.2, K)}${dot(28.5, 24, 2.6, W)}${line('M17 17c9-7 21-7 30 0', '#075c5c', 6.5)}
    <path d="M15 43c11 3 23 3 34 0-1 9-8 14-17 14S16 52 15 43z" fill="${K}"/><path d="M18 45l3.5-11 5 12zM37.5 46l5-12L46 45z" fill="${W}"/>${shine('M11.5 27c1-6 4-10.5 8.5-13', 3.4)}`,

  // The Lock: a padlock that won't let a booster through.
  lock: `${tube('M19 31V20a13 13 0 0 1 26 0v11', Sd, 9)}${tube('M19 31V20a13 13 0 0 1 26 0v11', S, 4.5)}
    <rect x="8" y="27" width="48" height="35" rx="11" fill="${Yd}"/><rect x="8" y="27" width="48" height="31" rx="11" fill="${Y}"/>${shine('M14.5 34v11', 3)}
    ${eye(23, 40, 5.5, 0.15, 0.2)}${eye(41, 40, 5.5, -0.15, 0.2)}${line('M15.5 32.5l11 4M48.5 32.5l-11 4', '#6a3a14', 3.6)}
    <path d="M32 46.5a4 4 0 0 1 2.3 7.3L36 59.5h-8l1.7-5.7A4 4 0 0 1 32 46.5z" fill="${K}"/>`,
  // Taxman: a coin in a top hat and a monocle.
  taxman: `${dot(32, 41, 22.5, Yd)}${dot(32, 39, 22.5, Y)}${dot(32, 39, 16, Yl)}
    <rect x="12" y="15.5" width="40" height="6.5" rx="3.2" fill="${K}"/><path d="M19 17V3.5a3 3 0 0 1 3-3h20a3 3 0 0 1 3 3V17z" fill="${K}"/><rect x="19" y="10.5" width="26" height="4.5" fill="${R}"/>
    ${eye(24, 38, 4.8, 0.1, 0.15)}${eye(40, 38, 4.8, -0.1, 0.15)}<circle cx="40" cy="38" r="7.2" fill="none" stroke="${Yd}" stroke-width="2.6"/>${line('M46.5 42.5l3.5 11', Yd, 2.2)}
    ${line('M17.5 31l10 2.5M46.5 31l-10 2.5', '#6a3a14', 3.4)}${line('M25 50.5c4.5-3 9.5-3 14 0', Rd, 3.4)}`,
  // ---- The champions, drawn until they are painted.
  // Rivet: a yellow boxy robot in a hard hat, one big eye, caution stripes and a crane arm with a hook.
  rivet: `${tube('M50 43L59 27', Sd, 6)}${tube('M50 43L59 27', S, 3)}${line('M59 27v8.5', K, 1.6)}${line('M59 35.5c0 4.5-5 4.8-5 1', K, 2.4)}
    ${rect(11, 22, 42, 38, 9, Yd)}${rect(11, 22, 42, 35, 9, Y)}<path d="M11 46h42v6H11z" fill="${K}"/><path d="M15 46h5l-3.5 6h-5zM26 46h5l-3.5 6h-5zM37 46h5l-3.5 6h-5zM48 46h5v1.5L50.5 52h-5z" fill="${Yl}"/>
    ${dot(32, 34.5, 11.5, Sd)}${eye(32, 34.5, 9.5, 0.12, 0.1)}${[[16, 27], [48, 27], [16, 41], [48, 41]].map(([x, y]) => dot(x, y, 1.8, Yd)).join('')}
    ${rect(7, 19, 50, 5.5, 2.7, Od)}<path d="M13 20a19 15 0 0 1 38 0z" fill="${O}"/>${rect(28.5, 5.5, 7, 15, 3.5, Ol)}${shine('M18 16c1.5-3.5 4-6 7.5-7.5', 2.6)}`,
  // Sprinkles: a round brown mouse with big front teeth and sprinkles in his fur, peeking out of his door.
  mouse: `${dot(13, 19, 10, BRd)}${dot(51, 19, 10, BRd)}${dot(13, 19, 6, PKl)}${dot(51, 19, 6, PKl)}
    ${dot(32, 38, 21, BRd)}${dot(32, 36, 21, BR)}${oval(32, 43, 13, 10, BRl)}
    ${spin(25, rect(19, 21, 7, 2.6, 1.3, R))}${spin(-30, rect(38, 19, 7, 2.6, 1.3, B))}${spin(70, rect(26, 16, 7, 2.6, 1.3, Y))}${spin(-60, rect(42, 30, 6, 2.4, 1.2, G))}
    ${eye(24.5, 32, 4.6, 0.1, 0.15)}${eye(39.5, 32, 4.6, -0.1, 0.15)}${oval(32, 40.5, 3.6, 2.7, PK)}
    ${line('M20 41l-12-2.5M20 44.5l-12 2M44 41l12-2.5M44 44.5l12 2', K, 1.4)}${rect(28.3, 44, 7.4, 7.5, 1.6, W)}${line('M32 44v7.5', Sd, 1.2)}
    <path d="M1 56c6-7 56-7 62 0v8H1z" fill="#c97f3a"/><path d="M1 56c6-7 56-7 62 0v2.5c-3 2-5 2-7 0-3-2-5 3-8 1-3-2-6 2-9 0-3-2-6 2-9 0-3-2-6 2-9 0-3-2-6 2-8 0-4-2-6 2-9 0-2 2-4 2-6 0z" fill="${PK}"/>`,
  // Sweetheart: a glossy pink candy heart with big sparkly eyes, rosy cheeks and a bow.
  sweetheart: `<path d="M32 60C11 46 5 35 5 25a13.5 13.5 0 0 1 27-4 13.5 13.5 0 0 1 27 4c0 10-6 21-27 35z" fill="${PKd}"/><path d="M32 57C11 43 5 32 5 22a13.5 13.5 0 0 1 27-4 13.5 13.5 0 0 1 27 4c0 10-6 21-27 35z" fill="${PK}"/>
    ${shine('M11.5 20c.8-4 3.5-7 7.5-7.5', 3.2)}${eye(23, 30, 6.4, 0.05, 0.12)}${eye(41, 30, 6.4, -0.05, 0.12)}${dot(25.5, 32.5, 1.3, W)}${dot(43.5, 32.5, 1.3, W)}
    ${oval(15.5, 39, 4.5, 2.8, '#ff4f8a')}${oval(48.5, 39, 4.5, 2.8, '#ff4f8a')}${line('M27.5 40c2.8 3.2 6.2 3.2 9 0', K, 2.6)}
    <path d="M37 3l9 6.5-9 6.5zM55 3l-9 6.5 9 6.5z" fill="${R}"/>${dot(46, 9.5, 3.3, Rd)}
    <path d="M7 13c-3.2-2.4-4.8-4-4.8-6.3a2.6 2.6 0 0 1 4.8-1.3 2.6 2.6 0 0 1 4.8 1.3c0 2.3-1.6 3.9-4.8 6.3z" fill="${PKl}"/>`,
  // Stoplight: a chunky traffic light in a cap, three round eyes (the red one lit), a whistle and white gloves.
  stoplight: `${rect(28, 50, 8, 13, 2, Sd)}<path d="M50 63l5-15h2l5 15z" fill="${O}"/>${rect(51.5, 55, 9, 3, 1, W)}
    ${rect(9, 18, 46, 36, 11, Yd)}${rect(9, 18, 46, 33, 11, Y)}
    ${dot(19, 32, 7.5, K)}${dot(32, 32, 7.5, K)}${dot(45, 32, 7.5, K)}${dot(19, 32, 6, R)}${dot(20, 32.8, 2.6, K)}${dot(18, 30.2, 1.5, W)}${dot(32, 32, 6, '#7a6516')}${dot(45, 32, 6, '#1f6b3c')}
    ${line('M11.5 22.5l12 3.5', K, 3.4)}${rect(26, 41.5, 12, 6, 3, S)}${dot(37.5, 44.5, 3.6, S)}${dot(37.5, 44.5, 1.3, Sd)}${line('M26.5 44.5c-4 1-7 3-9 7', R, 1.6)}
    <path d="M1 27a6 6 0 0 1 12 0v9a6 6 0 0 1-12 0z" fill="${W}"/>${line('M4 24v6M7 23v7M10 24v6', Sd, 1.2)}
    ${rect(11, 14, 42, 5.5, 2.7, K)}<path d="M15 15c3-11 31-11 34 0z" fill="#2b3484"/>${dot(32, 9.5, 2.8, Y)}`,
  // Spark & Splash: two blocky imps elbowing each other, red with lightning hair, blue with wavy hair.
  twins: `${spin(-9, `${rect(4, 25, 29, 31, 8, Rd)}${rect(4, 25, 29, 28, 8, R)}${rect(8, 29, 21, 14, 4, Rl)}<path d="M5 28l2.5-13 4.5 6 3-11 4 9 4-10 2.5 10 4.5-6-1.5 15z" fill="${Y}"/>
      ${eye(13, 36, 4.2, 0.5, 0.1)}${eye(24, 36, 4.2, 0.5, 0.1)}${line('M11 31l5 1.8M26 31l-5 1.8', K, 2.4)}${line('M12 45.5c3.5 2.5 8 2.5 11-.5', K, 2.6)}`, 18, 40)}
    ${spin(9, `${rect(31, 27, 29, 31, 8, Bd)}${rect(31, 27, 29, 28, 8, B)}${rect(35, 31, 21, 14, 4, Bl)}<path d="M30 33c0-9 5-12 9-9 2-6 8-6 10-1 3-5 9-3 10 3 2 1 2.5 4 1 7-3-3-6-3-8 0-2-3-6-3-8 0-2-3-6-3-8 0-2-2-4-2-6 0z" fill="${Bl}"/>
      ${eye(40, 38, 4.2, -0.5, 0.1)}${eye(51, 38, 4.2, -0.5, 0.1)}${line('M38 33l5 1.8M53 33l-5 1.8', K, 2.4)}${line('M40 47.5c3 2.5 7.5 2.5 11 0', K, 2.6)}`, 46, 42)}`,
  // Mochi: an enormous fluffy cream cat, curled like a loaf, eyes half shut, with a little bell.
  mochi: `${tube('M54 50c8-2 9-12 2-15', '#e6c9a8', 9)}${tube('M54 50c8-2 9-12 2-15', CREAM, 5)}
    ${rect(3, 32, 56, 29, 14, '#e6c9a8')}${rect(3, 30, 56, 28, 14, CREAM)}${oval(13, 42, 7, 6, '#ffb36b')}
    <path d="M16 23l1-15 11 9zM48 23l-1-15-11 9z" fill="${CREAM}"/><path d="M18.5 19l.5-7 5.5 4.5zM45.5 19l-.5-7-5.5 4.5z" fill="#ffb3c8"/>
    ${dot(32, 30, 17.5, CREAM)}${oval(43, 19.5, 7.5, 5.5, '#ffb36b')}${oval(21, 17.5, 5.5, 4, '#6b6f85')}
    ${line('M21 29.5c2.6 1.8 5.4 1.8 8 0M35 29.5c2.6 1.8 5.4 1.8 8 0', K, 2.6)}<path d="M29.8 34h4.4L32 36.6z" fill="#f0609f"/>${line('M32 36.8c-1 2.2-3.6 2.2-4.6.6M32 36.8c1 2.2 3.6 2.2 4.6.6', K, 1.8)}
    ${line('M20 45c8 3.5 16 3.5 24 0', R, 3.6)}${dot(32, 48.5, 4.6, Y)}${line('M29 49.5h6', Yd, 1.4)}${dot(32, 51, 1, K)}
    ${oval(22, 57, 6.5, 4, CREAM)}${oval(42, 57, 6.5, 4, CREAM)}${dot(22, 57.5, 1.6, '#ffb3c8')}${dot(42, 57.5, 1.6, '#ffb3c8')}`,
  // Bandit: a chrome-and-gold slot machine in a robber's mask, a lever arm and a tray of coins.
  bandit: `${tube('M49 42h7V17', Sd, 5)}${dot(56, 13, 5.5, Rd)}${dot(56, 12, 5.5, R)}${dot(54.5, 10.5, 1.6, W)}
    ${rect(8, 11, 42, 49, 10, Sd)}${rect(8, 11, 42, 46, 10, S)}<path d="M11 14c3-10 33-10 36 0z" fill="${Y}"/>${dot(29, 8.5, 2.6, R)}
    ${rect(12, 22, 34, 19, 4, K)}${rect(13.6, 23.6, 9.4, 15.8, 2, W)}${rect(24.3, 23.6, 9.4, 15.8, 2, W)}${rect(35, 23.6, 9.4, 15.8, 2, W)}
    <path d="M5 26c10-3.5 38-3.5 48 0v7.5c-10 3.5-38 3.5-48 0z" fill="${K}"/><path d="M5.5 28L0 24.5l1.5 9z" fill="${K}"/>
    ${eye(18.3, 30, 3.8, 0.35, 0)}${eye(39.7, 30, 3.8, 0.35, 0)}${line('M31 35c-.5-.6-1.2-.8-2-.8-1.1 0-1.9.5-1.9 1.3 0 1.7 4 .9 4 2.6 0 .8-.8 1.3-2 1.3-.9 0-1.7-.3-2.2-.9M29 33.3v6.2', R, 1.4)}
    <path d="M17 45h24c-2 6.5-6.5 8.5-12 8.5S19 51.5 17 45z" fill="${K}"/>${rect(30.5, 45, 4.5, 4, 1, Y)}
    ${rect(13, 56, 32, 6.5, 2.5, Yd)}${dot(19, 57, 3.4, Y)}${dot(26.5, 58, 3.4, Y)}${dot(35, 57, 3.4, Y)}${dot(41, 58.5, 3, Yl)}`,

  judge: `<path d="M3 64c0-12 10-17 29-17s29 5 29 17z" fill="#2b3484"/><path d="M22 47l10 12 10-12z" fill="${W}"/>${dot(32, 32, 18, SKIN)}<path d="M45 20a18 18 0 0 1-17 29.5C40 47 46 34 45 20z" fill="${SKINd}"/>
    ${[[11, 46], [53, 46], [9, 35], [55, 35], [12, 24], [52, 24], [19, 14], [45, 14]].map(([x, y]) => `${dot(x, y, 8.5, Sd)}${dot(x, y - 1.2, 8, W)}`).join('')}${dot(32, 10, 11.5, Sd)}${dot(32, 9, 11, W)}${line('M26 9c2-3 4-4 6-4M11 34h5M48 34h5M12 45h5M47 45h5', Sd, 2.6)}
    ${eye(25, 32, 5, 0.1, 0.25)}${eye(39, 32, 5, -0.1, 0.25)}${line('M18.5 25.5l11 3M45.5 25.5l-11 3', '#6a3a14', 3.8)}${line('M26 44c3.5-3.5 8.5-3.5 12 0', Rd, 3.6)}
    ${spin(-38, `<rect x="45" y="52" width="4.5" height="17" rx="2" fill="${BRl}"/><rect x="37" y="43" width="21" height="12" rx="4" fill="${BR}"/><rect x="37" y="43" width="5" height="12" rx="2.5" fill="${Y}"/><rect x="53" y="43" width="5" height="12" rx="2.5" fill="${Y}"/>`, 47, 55)}`,

  pooper: `${line('M16 57l-2 6M27 58l-2 6M38 58l-2 6M49 57l-2 6', Bl, 4.5)}
    ${[[15, 41, 13.5], [49, 41, 13.5], [32, 34, 19]].map(([x, y, r]) => dot(x, y + 2, r, '#6c7aa6')).join('')}<rect x="13" y="38" width="38" height="18.5" rx="9" fill="#6c7aa6"/>${[[15, 40, 13], [49, 40, 13], [32, 33, 18.5]].map(([x, y, r]) => dot(x, y, r, '#9fadd2')).join('')}<rect x="13" y="38" width="38" height="15" rx="7.5" fill="#9fadd2"/>
    ${spin(-12, `<path d="M20 20L32-4l12 24c-7 3.5-17 3.5-24 0z" fill="${P}"/><path d="M26 8l4.5-9h3L41 14c-5 0-11-2-15-6z" fill="${Y}"/>${dot(32, -3, 4.5, R)}`, 32, 16)}
    ${dot(24, 34, 6.5, W)}${dot(40, 34, 6.5, W)}${dot(24, 36, 3.4, K)}${dot(40, 36, 3.4, K)}<path d="M16.5 33a7.5 7.5 0 0 1 15 0zM32.5 33a7.5 7.5 0 0 1 15 0z" fill="#6c7aa6"/>${line('M25 48.5c4-5 10-5 14 0', K, 3.8)}`,

  snatcher: `${tube('M18 43C14 52 8 47 3 55M27 46c-1 8-6 8-8 15M38 46c1 8 4 9 4 15', Pd, 8)}
    <path d="M30 2C14 2 6 12 6 25c0 10 5 13 7 21h34c2-8 7-11 7-21C54 12 46 2 30 2z" fill="${Pd}"/><path d="M30 2C14 2 6 12 6 25c0 8 3 11.5 5.3 16.5 12 4 25.4 4 37.4 0C51 36.5 54 33 54 25 54 12 46 2 30 2z" fill="${P}"/>
    ${eye(21, 25, 7.5, 0.3, 0.2)}${eye(40, 25, 7.5, 0.1, 0.25)}${line('M11 14.5l14 5M50 14.5l-14 5', '#3f0f80', 4.6)}<path d="M20 37c7 2.5 14 2.5 21 0-1 5-5 7.5-10.5 7.5S21 42 20 37z" fill="${K}"/><path d="M24 38l2.5 4 2.5-3.4zM33 38.6l2.5 3.4 2.5-4z" fill="${W}"/>${shine('M12 20c1.5-5 4.5-8.5 9-10.5', 3.6)}
    <rect x="41" y="41" width="22" height="22" rx="6" fill="${Yd}"/><rect x="41" y="41" width="22" height="19.5" rx="6" fill="${Y}"/><path d="${starPath(52, 51, 7)}" fill="${W}"/>${line('M44 44c-4 5-2 12 5 13', P, 6)}${dot(43, 49, 1.6, Pl)}${dot(44.5, 54, 1.6, Pl)}`,

  king: `<path d="M1 64c0-18 5-28 12-33h38c7 5 12 15 12 33z" fill="${Rd}"/><path d="M1 64c0-18 5-28 12-33h5L9 64zM63 64c0-18-5-28-12-33h-5l9 33z" fill="${R}"/>
    <rect x="9" y="18" width="46" height="43" rx="10" fill="${Bd}"/><rect x="9" y="18" width="46" height="39" rx="10" fill="${B}"/><rect x="14" y="23" width="36" height="28" rx="6" fill="#63d6ff"/>
    <path d="M9 20L5-1l14 9L32-3l13 11L59-1l-4 21z" fill="${Yd}"/><path d="M9 17L5-1l14 9L32-3l13 11L59-1l-4 18c-15 3.5-31 3.5-46 0z" fill="${Y}"/>${dot(32, 11, 4, R)}${dot(18, 13, 3, G)}${dot(46, 13, 3, P)}${dot(5, -1, 3, Yl)}${dot(59, -1, 3, Yl)}${dot(32, -3, 3.4, Yl)}
    ${dot(23, 34, 7, W)}${dot(41, 34, 7, W)}${dot(25, 35, 3.8, K)}${dot(39, 35, 3.8, K)}${line('M14 24.5l14 5.5M50 24.5L36 30', K, 4.6)}<path d="M18 44h28c0 7-6 10-14 10s-14-3-14-10z" fill="${K}"/><path d="M21 44h6v4h-6zM29 44h6v4.5h-6zM37 44h6v4h-6z" fill="${W}"/>`,
};
