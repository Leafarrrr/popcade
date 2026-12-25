// Small helpers for every screen, and the two things that can lie over one: a sheet (a panel with a sign on top) and
// a cover (the whole screen in one color).
import { icon } from './icons.js';
import { sound } from './sound.js';

export { icon };
export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const SUFFIX = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M']];
/** 12,500, and 12.5M once it gets too long to read. */
export function fmt(n) {
  if (n >= 1e15) return n.toExponential(2).replace('e+', 'e');
  if (n >= 1e7) {
    const [size, letter] = SUFFIX.find(([s]) => n >= s);
    const x = n / size;
    return `${x.toFixed(x >= 100 ? 0 : x >= 10 ? 1 : 2)}${letter}`;
  }
  return Math.round(n).toLocaleString('en-US');
}
/** ×1.4 */
export const times = (n) => `×${Math.round(n * 10) / 10}`;
/** "a Gong", "an Anvil" */
export const one = (name) => `${/^[AEIOU]/.test(name) ? 'an' : 'a'} ${name}`;
export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export const HEART = 'M20 35C8 26 3 20 3 12.5C3 7 7.2 3 12 3c3.4 0 6.400 1.800 8 5c1.600-3.200 4.600-5 8-5c4.800 0 9 4 9 9.500C37 20 32 26 20 35z';
/** One heart: red while it is there, a dark hollow once it is lost. */
export const heartSvg = (on = true, cls = '') => `<svg viewBox="0 0 40 38" class="${on ? '' : 'lost'} ${cls}" aria-hidden="true"><path d="${HEART}" fill="#2b3480" stroke="#14184a" stroke-width="4" stroke-linejoin="round"/><path class="full" d="${HEART}" fill="#fb3b50" stroke="#14184a" stroke-width="4" stroke-linejoin="round"/><path class="shine" d="M9 13c0-3 1.800-4.800 4.200-5" fill="none" stroke="#fff" stroke-width="3.400" stroke-linecap="round" opacity=".85"/></svg>`;

// ---------------------------------------------------------------- moving things

const BOUNCE = 'cubic-bezier(.3, 1.8, .5, 1)';
export const move = (node, frames, opts = {}) => node?.animate?.(frames, { duration: 260, easing: BOUNCE, ...opts });
export const bump = (node, scale = 1.18, ms = 220) => move(node, [{ transform: 'scale(1)' }, { transform: `scale(${scale})`, offset: 0.3 }, { transform: 'scale(1)' }], { duration: ms, easing: 'ease-out' });
export const middle = (node) => { const b = node.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; };
/** The middle of the place something has on its cover, wherever it is on the way there. */
export const seat = (node) => [node.offsetLeft + node.offsetWidth / 2, node.offsetTop + node.offsetHeight / 2];

/** Calls the action named in data-do with the button itself when something inside `root` is pressed. */
export function press(e, root, actions) {
  const node = e.target.closest('[data-do]');
  if (!node || !root.contains(node) || node.disabled || !actions[node.dataset.do]) return;
  sound.unlock();
  if (!('quiet' in node.dataset)) sound.tap(); // a quiet button makes a sound of its own
  actions[node.dataset.do](node);
}
export const wire = (root, actions) => root.addEventListener('click', (e) => press(e, root, actions));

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

// ---------------------------------------------------------------- sheets

const sheet = $('#sheet');
let dismiss = null;
/**
 * A panel over the screen. `onDismiss` runs when the player closes it or taps beside it. With null there is no way
 * out but its buttons.
 */
export function openSheet(title, html, { actions = {}, onDismiss = () => {}, cls = '' } = {}) {
  dismiss = onDismiss;
  const x = onDismiss ? `<button class="candy red knob x" data-do="x" aria-label="Close">${icon('close')}</button>` : '';
  sheet.innerHTML = `<div class="paper ${cls}" role="dialog" aria-modal="true" aria-label="${title}"><h2 class="fat sign">${title}</h2>${x}${html}</div>`;
  sheet.hidden = false;
  sheet.onclick = (e) => { if (e.target === sheet && dismiss) { sound.tap(); dismissSheet(); } else press(e, sheet, { x: dismissSheet, ...actions }); };
  return sheet.firstElementChild;
}
export const sheetOpen = () => !sheet.hidden;
export function closeSheet() { sheet.hidden = true; sheet.innerHTML = ''; dismiss = null; }
/** Closes the sheet the way a tap beside it does. False if there is none, or if the player has to choose something. */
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
  fitCover();
  cover.onclick = (e) => press(e, cover, actions);
  return cover;
}
/** A card with a lot on it gets tighter, step by step, until all of it is on this screen. The bigger screens fit themselves. */
export function fitCover() {
  cover.classList.remove('tight', 'tighter');
  if (!cover.matches('.deal, .won, .ready')) return;
  const kids = [...cover.children].filter((node) => !node.matches('.rays') && node.offsetHeight);
  if (!kids.length) return;
  const high = () => { const last = kids.at(-1); return last.offsetTop + last.offsetHeight - kids[0].offsetTop; };
  for (const cls of ['tight', 'tighter']) {
    if (high() <= cover.clientHeight - 20) return;
    cover.classList.add(cls);
  }
}
window.addEventListener('resize', () => { if (!cover.hidden) fitCover(); });
export const coverOpen = () => !cover.hidden;
/** `soft`: its color fades away over what is under it, instead of being gone at once. */
export function closeCover(soft = false) {
  if (soft && !cover.hidden) {
    const veil = document.createElement('i');
    veil.className = 'veil';
    veil.style.backgroundImage = getComputedStyle(cover).backgroundImage;
    cover.after(veil);
    move(veil, [{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'ease-out', fill: 'forwards' });
    setTimeout(() => veil.remove(), 220);
  }
  cover.hidden = true;
  cover.innerHTML = '';
  cover.className = '';
  cover.onclick = null;
}

// ---------------------------------------------------------------- short messages

let toastTimer = 0;
let toastAt = 0;
/**
 * A short message at the bottom. `action`: { label, run } adds a button. `over`: something it may cover, instead of being
 * in its usual place.
 */
export function toast(html, ms = 2400, action = null, over = null) {
  const node = $('#toast');
  node.innerHTML = html + (action ? `<button class="candy go small"><span>${action.label}</span></button>` : '');
  node.style.cssText = over ? `top:${over.getBoundingClientRect().bottom - 3 - node.offsetHeight}px;bottom:auto` : '';
  node.classList.add('on');
  node.classList.toggle('asks', !!action);
  node.classList.toggle('high', /won|deal|ready|sour|runover|settings/.test(cover.className)); // the buttons are further down there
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
