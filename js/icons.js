// The small pictures on buttons, drawn in the color of the text beside them.
import { dot, line, starPath } from './stickers.js';

const UI = {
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

export const icon = (id) => (id === 'coin'
  ? '<img class="icon coin" src="img/icons/coin.webp" alt="" draggable="false">'
  : `<svg class="icon" viewBox="0 0 64 64" aria-hidden="true">${UI[id] || ''}</svg>`);
