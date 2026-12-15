// Small helpers shared by every screen.
import { PATRON, PERK, SUPPLY, TOOL } from './content.js';
import { hasTool, pocketSize, shelfSize } from './engine.js';
import { icon } from './icons.js';
import { sound } from './sound.js';

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

/** Turns "[f:+4 Fire]" into a colored word. */
export const words = (text) => text.replace(/\[(\w):([^\]]+)\]/g, '<span class="k-$1">$2</span>');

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
export const deg = (n) => `${fmt(n)}°`;
export const fmtFire = (n) => (n >= 100 ? fmt(n) : String(Math.round(n * 10) / 10));

export const ui = (id, cls = '') => `<span class="ui ${cls}">${icon(id)}</span>`;
export const coins = (n) => `<span class="price">${n}${ui('coin', 'coin')}</span>`;

// ---------------------------------------------------------------- tiles

export const toolTile = (id, extra = '', inner = '') => `<span class="tile t${TOOL[id].tier} ${extra}">${icon(id)}${inner}</span>`;
export const supplyTile = (id) => `<span class="tile supply">${icon(id)}</span>`;
export const patronTile = (id) => `<span class="tile patron">${icon(id)}</span>`;
export const perkTile = (id) => `<span class="tile perk">${icon(id)}</span>`;

/** The row of tools and supplies, used while playing and in the market. */
export function shelfHTML(run) {
  const size = shelfSize(run);
  const pockets = pocketSize(run);
  const parts = [];
  for (let i = 0; i < size; i++) {
    const tool = run.tools[i];
    if (!tool) { parts.push('<i class="slot"></i>'); continue; }
    const def = TOOL[tool.id];
    const badge = def.badge ? `<em class="badge" style="font-style:normal">${def.badge(tool, run)}</em>` : '';
    const state = `${tool.lent ? 'lent' : ''} ${!tool.lent && def.ready?.(tool, run) ? 'ready' : ''}`;
    parts.push(`<button data-tool="${tool.uid}" aria-label="${def.name}" class="tile t${def.tier} ${state}">${icon(tool.id)}${badge}</button>`);
  }
  for (let i = 0; i < pockets; i++) {
    const id = run.supplies[i];
    const gap = i === 0 ? 'gap' : '';
    parts.push(id === undefined ? `<i class="slot pocket ${gap}"></i>` : `<button data-supply="${i}" aria-label="${SUPPLY[id].name}" class="tile supply ${gap}">${icon(id)}</button>`);
  }
  return { html: parts.join(''), n: size + pockets };
}

export function fillShelf(node, run) {
  const { html, n } = shelfHTML(run);
  node.style.setProperty('--n', n);
  node.innerHTML = html;
}

export const nameOf = { tool: (id) => TOOL[id].name, supply: (id) => SUPPLY[id].name, perk: (id) => PERK[id].name, patron: (id) => PATRON[id]?.name };
export { hasTool };

// ---------------------------------------------------------------- sheets and messages

const overlay = $('#overlay');
let onDismiss = null;

/** Opens a panel. With `dismiss`, tapping outside closes it and calls that function. */
export function openSheet(html, { center = false, dismiss = null, cls = '' } = {}) {
  overlay.className = center ? 'center' : '';
  overlay.innerHTML = `<div class="sheet ${cls}" role="dialog" aria-modal="true">${html}</div>`;
  overlay.hidden = false;
  onDismiss = dismiss;
  const message = $('#toast');
  if (!message.classList.contains('click')) message.classList.remove('on');
  return overlay.firstElementChild;
}
export function closeSheet() {
  overlay.hidden = true;
  overlay.innerHTML = '';
  onDismiss = null;
}
export const sheetOpen = () => !overlay.hidden;
export function dismissSheet() {
  if (!onDismiss) return false;
  const fn = onDismiss;
  closeSheet();
  fn();
  return true;
}
overlay.addEventListener('pointerdown', (e) => { if (e.target === overlay) overlay.armed = true; });
overlay.addEventListener('pointerup', (e) => {
  if (e.target === overlay && overlay.armed) dismissSheet();
  overlay.armed = false;
});

let toastTimer = 0;
export function toast(text, { action, onAction, ms = 2200 } = {}) {
  const node = $('#toast');
  node.textContent = text;
  node.classList.toggle('click', !!action);
  if (action) {
    const b = document.createElement('button');
    b.textContent = action;
    b.onclick = onAction;
    node.append(b);
  }
  node.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.remove('on', 'click'), ms);
}

/** Calls the function named in data-do when a button inside `root` is pressed. */
export function wire(root, actions) {
  root.onclick = (e) => {
    const b = e.target.closest('[data-do]');
    if (!b || !root.contains(b) || b.disabled) return;
    const fn = actions[b.dataset.do];
    if (!fn) return;
    sound.tap();
    fn(b.dataset.arg, b);
  };
}

export function bump(node, scale = 1.16) {
  node.animate?.([{ transform: 'scale(1)' }, { transform: `scale(${scale})` }, { transform: 'scale(1)' }], { duration: 170, easing: 'ease-out' });
}
