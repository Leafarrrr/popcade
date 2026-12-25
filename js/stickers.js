// The colors of the drawn pictures, and the strokes they are made of.
export const R = '#fb3b50'; export const Rl = '#ff7371'; export const Rd = '#c9183c';
export const Y = '#ffc41c'; export const Yl = '#ffe46a'; export const Yd = '#f09400';
export const G = '#33cb50'; export const Gl = '#86ee78'; export const Gd = '#0f9640';
export const B = '#1eb2ff'; export const Bl = '#8fe2ff'; export const Bd = '#0a78dc';
export const P = '#a34ffc'; export const Pl = '#cf95ff'; export const Pd = '#7020cc';
export const K = '#14184a'; export const W = '#fff';

const one = (n) => Math.round(n * 10) / 10;
export const line = (d, color, w = 3) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
export const dot = (x, y, r, color) => `<circle cx="${one(x)}" cy="${one(y)}" r="${r}" fill="${color}"/>`;
const spikes = (x, y, r, inner, n) => `M${Array.from({ length: n * 2 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / n; const d = i % 2 ? r * inner : r; return `${(x + Math.cos(a) * d).toFixed(1)} ${(y + Math.sin(a) * d).toFixed(1)}`; }).join('L')}z`;
export const starPath = (x, y, r, inner = 0.5) => spikes(x, y, r, inner, 5);
export const twinkle = (x, y, r, color = W) => `<path d="M${x} ${y - r}q${r * 0.14} ${r * 0.86} ${r} ${r}q${-r * 0.86} ${r * 0.14} ${-r} ${r}q${-r * 0.14} ${-r * 0.86} ${-r} ${-r}q${r * 0.86} ${-r * 0.14} ${r} ${-r}z" fill="${color}"/>`;
/** A tiny candy block. The three colors run from light to dark. */
export const mini = (x, y, s, [lite, base, dark]) => `<g transform="translate(${x} ${y}) scale(${s / 20})"><rect width="20" height="20" rx="5" fill="${dark}"/><rect width="20" height="17.5" rx="5" fill="${base}"/><rect x="3.5" y="3" width="13" height="11" rx="2.5" fill="${lite}"/><path d="M3 7.5q0-4.5 4.5-4.5" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/></g>`;
