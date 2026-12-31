// "How it works": the rules in ten cards, each with a small picture drawn from the same art as the board.
import { INK, hammer, heart, mapCanvas, square } from './art.js';
import { boosterArt, chip, tokenArt } from './look.js';
import { hang } from './marks.js';
import * as G from './rules.js';

const SIZE = 84;
const STONE = { c: -1, k: 'stone' };

/** Gives a rule its picture: `draw(g)` works in a square of 84 by 84. */
function picture(draw) {
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE * dpr;
  canvas.style.width = canvas.style.height = `${SIZE}px`;
  canvas.setAttribute('aria-hidden', 'true');
  const g = canvas.getContext('2d');
  g.scale(dpr, dpr);
  g.fillStyle = '#232c86'; g.beginPath(); g.roundRect(0, 0, SIZE, SIZE, 14); g.fill();
  const put = (cell, x, y, s) => g.drawImage(square(cell, s * dpr), x, y, s, s);
  const text = (words, x, y, size, fill) => { g.font = `${size}px "Popcade"`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = size * 0.26; g.strokeStyle = INK; g.strokeText(words, x, y); g.fillStyle = fill; g.fillText(words, x, y); };
  const bar = (x, y, w, h, part, fill) => {
    g.fillStyle = INK; g.beginPath(); g.roundRect(x - 2.5, y - 2.5, w + 5, h + 5, h / 2 + 2.5); g.fill();
    if (part > 0) { g.fillStyle = fill; g.beginPath(); g.roundRect(x, y, w * part, h, h / 2); g.fill(); g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.roundRect(x + 3, y + 2, w * part - 6, h * 0.28, 2); g.fill(); }
  };
  draw(g, { put, text, bar, dpr });
  return canvas;
}

/** Name, words and picture. Words that depend on the run are a function of it; without one they tell the usual numbers. */
const RULES = [
  ['Fill the bar', 'Fill a row or a column with blocks and it pops. Pops fill the bar, and a full bar wins!', (g, { put, bar }) => {
    g.shadowColor = '#fff'; g.shadowBlur = 9;
    for (let c = 0; c < 4; c++) put({ c: [3, 3, 1, 1][c] }, 6 + c * 18, 22, 18);
    g.shadowBlur = 0;
    bar(9, 57, 66, 11, 0.68, '#ffc41c');
  }],
  ['Collect crowns', (run) => `A crown adds points to your pops, or bends a rule. You can hold ${run ? G.shelfOf(run) : `${G.SHELF} on most maps`}. Two crowns of one build turn on a trick, and more of them make it better! A two-colored crown counts for two builds.`, () => `<span class="shot three">${['trampoline', 'jackbox', 'rocket'].map((id) => chip(id)).join('')}</span>`],
  ['Pop big, pop often', `1 line pays ${G.PAY[1]}, but 5 at once pay ${G.PAY[5].toLocaleString('en-US')}. Pop again within 3 blocks and every pop pays more, up to ×3.`, (g, { text }) => {
    text('Combo', SIZE / 2, 22, 18, '#fff'); text('×1.4', SIZE / 2, 45, 27, '#ffe14a');
    [1, 1, 0].forEach((on, k) => { g.beginPath(); g.arc(28 + k * 14, 67, 5, 0, 7); g.fillStyle = on ? '#ffe14a' : INK; g.fill(); g.lineWidth = 2; g.strokeStyle = INK; g.stroke(); });
  }],
  ['Stop the attacks', `What hangs over the board comes down after this tray. Put a block under it, and it’s stopped. If one of your squares trembles, pop it in time. Stop everything for +${G.BLOCKED}. Some bosses even get knocked out, and then your pops count double!`, (g, { put, dpr }) => {
    const s = 33;
    g.fillStyle = '#161d63';
    for (const x of [7, 44]) { g.beginPath(); g.roundRect(x, 43, s, s, 7); g.fill(); }
    hang(g, square(STONE, s * dpr * 1.2), 7, 43, s, 0.62, 0.92);
    put({ c: 1 }, 44, 43, s);
    g.strokeStyle = '#9dff8a'; g.lineWidth = 3; g.beginPath(); g.roundRect(45.5, 44.5, s - 3, s - 3, 6); g.stroke();
  }],
  ['Break the stones', (run) => `A stone stops its row and column. Pop a line right beside it, or drop a block with a hammer on it.${run && G.rulesOf(run).tough > 1 ? ' Here it takes 2 hits.' : ''}`, (g, { put, dpr }) => {
    put(STONE, 10, 30, 42);
    g.drawImage(hammer(42 * dpr), 40, 7, 40, 40);
  }],
  ['Hearts', 'Nothing fits and no swaps left? You lose a heart, all stones crumble, and a tray of small blocks comes.', (g, { put }) => {
    heart(g, 42, 30, 24.5); g.fillStyle = INK; g.fill();
    heart(g, 42, 30, 20); g.fillStyle = '#fb3b50'; g.fill();
    g.fillStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.ellipse(33, 23, 4, 2.6, -0.7, 0, 7); g.fill();
    put({ c: 0 }, 9, 61, 15); put({ c: 1 }, 31, 61, 15); put({ c: 1 }, 46, 61, 15); put({ c: 4 }, 67, 61, 12);
  }],
  ['Boosters', 'A booster works once. Tap one beside your crowns to see what it does and to use it. Red ones are chaos boosters: strong, but with a catch.', () => `<span class="shot three">${['hammer', 'doubleup', 'dynamite'].map((id) => `<span class="tile round">${boosterArt(id)}</span>`).join('')}</span>`],
  ['Blockprints', 'The golden ticket in the shop. It works for the whole run! A new one comes after each boss, and never the same one twice.', (g) => {
    const ticket = (inset) => {
      const [x, y, w, h, n] = [10 + inset, 19 + inset, 64 - 2 * inset, 45 - 2 * inset, 8 + inset * 0.6];
      g.beginPath(); g.moveTo(x + 6, y); g.lineTo(x + w - 6, y); g.arcTo(x + w, y, x + w, y + 6, 6); g.arc(x + w + inset * 0.6, 41.5, n, -Math.PI / 2, Math.PI / 2, true);
      g.arcTo(x + w, y + h, x + w - 6, y + h, 6); g.lineTo(x + 6, y + h); g.arcTo(x, y + h, x, y + h - 6, 6); g.arc(x - inset * 0.6, 41.5, n, Math.PI / 2, -Math.PI / 2, true); g.arcTo(x, y, x + 6, y, 6); g.closePath();
    };
    g.lineJoin = 'round';
    ticket(0); g.fillStyle = INK; g.strokeStyle = INK; g.lineWidth = 5; g.stroke(); g.fill();
    ticket(0); g.fillStyle = '#ffd766'; g.fill();
    ticket(4.5); g.strokeStyle = '#c4842a'; g.lineWidth = 1.7; g.setLineDash([3.6, 3.6]); g.stroke(); g.setLineDash([]);
    g.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5; const r = k % 2 ? 6 : 12.5; g.lineTo(42 + Math.cos(a) * r, 42.5 + Math.sin(a) * r); } g.closePath();
    g.strokeStyle = INK; g.lineWidth = 4.5; g.stroke(); g.fillStyle = '#ff8a1c'; g.fill();
  }],
  ['Nine fights', 'Every win pays coins for the shop. Every third fight is a boss with 3 bars, and one level before it has a rule of its own. The last is a champion with 5 bars and one big trick: beat it, and it’s knocked out! One pop breaks one bar at most. Beat a boss to get a heart back.', (g, { bar, text }) => {
    bar(7, 50, 20, 11, 0, ''); bar(32, 50, 20, 11, 0.55, '#fb3b50'); bar(57, 50, 20, 11, 1, '#fb3b50');
    text('Boss', SIZE / 2, 27, 23, '#ffb3a6');
  }],
  ['Maps and tokens', `Each of the ${G.MAPS.length} maps has a board, a twist and a champion of its own. Win a run to open the next token there: the same map, only harder.`, () => `<span class="shot maps">${tokenArt(3)}</span>`],
];

export const helpHtml = (run) => `<ul class="rules">${RULES.map(([name, words]) => `<li><span class="shot"></span><span><b>${name}</b>${typeof words === 'function' ? words(run) : words}</span></li>`).join('')}</ul>`;
export function helpPictures(root) {
  root.querySelectorAll('.rules .shot').forEach((node, k) => {
    const [, , draw] = RULES[k];
    if (draw.length) node.replaceWith(picture(draw)); else node.outerHTML = draw(); // crowns have pictures of their own
  });
  root.querySelector('.shot.maps').prepend(mapCanvas(G.MAP.heart, 66, 58));
}
