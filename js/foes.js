// The boss himself: how he comes on, what he says, how he takes a hit and how he goes. What he does to the board is in
// tricks.js. The board screen (play.js) calls these, and the rules know nothing of them.
import * as arena from './arena.js';
import { INK, heart, picture } from './art.js';
import * as D from './demo.js';
import { calm, clamp, tempo } from './fx.js';
import * as music from './music.js';
import { buzz, sound } from './sound.js';
import { $, bump, middle, move } from './ui.js';

// ============================================================ the boss himself

/** The fight begins. The boss screen has said who it is, and he has had his say there. */
export function enter(play) {
  if (!play.foe.boss) return;
  if (D.isHim(play)) { D.enter(play); return; }
  const { face } = play.node;
  move(face, [{ transform: 'translateY(-140px) scale(1.5)', opacity: 0 }, { transform: 'translateY(6px) scale(1.18, .8)', opacity: 1, offset: 0.6 }, { transform: 'translateY(-7px) scale(.94, 1.1)', offset: 0.8 }, { transform: 'none' }], { duration: 560, easing: 'ease-in' });
  play.punch(4);
  sound.boss();
  if (play.foe.last) { play.later(260, () => sound.fanfare()); arena.cue('champHail'); }
}

/** Something of his is on its way: he looks at it, and rubs his hands. */
export function taunt(play) {
  if (!play.foe.boss) return;
  move(play.node.face, [{ transform: 'none' }, { transform: 'translate(2px, -6px) rotate(-8deg) scale(1.08)', offset: 0.35 }, { transform: 'translate(2px, -4px) rotate(-5deg) scale(1.06)', offset: 0.7 }, { transform: 'none' }], { duration: 620, easing: 'ease-in-out' });
}
/** And there it comes. He has words to go with it, others for each of his bars. */
export function attacks(play) {
  if (!play.foe.boss) return;
  const { bar } = play.view;
  const { mark } = play.foe.talk;
  const first = !play.spoke.has(bar);
  if (!first && D.isHim(play)) return; // he types, and that takes a while
  play.spoke.add(bar);
  play.talk(mark[bar % mark.length], 1300, first);
}

/** Points hit him. `share`: how much of a bar they were. */
export function hurt(play, share) {
  const p = clamp(share, 0, 1);
  const { face } = play.node;
  const [x, y] = play.faceSpot();
  const far = 5 + p * 16;
  if (play.out) play.start('jelly', `m${play.outAt}`, 460); // out there it is him who gets it, not his picture
  move(face, [
    { transform: 'none' },
    { transform: `translate(${-far}px, ${far * 0.3}px) rotate(${-10 - p * 22}deg) scale(${1 - p * 0.18}, ${1 + p * 0.1})`, offset: 0.2 },
    { transform: `translate(${far * 0.6}px, ${-far * 0.2}px) rotate(${6 + p * 12}deg) scale(1.06)`, offset: 0.5 },
    { transform: `translate(${-far * 0.25}px, 0) rotate(-4deg)`, offset: 0.75 },
    { transform: 'none' },
  ], { duration: 320 + p * 220, easing: 'ease-out' });
  play.fx.ring(x, y, 12, 44 + p * 70, { width: 7 + p * 8, color: '#fff' });
  play.fx.cubes(x, y, 24, play.actor.skin || -1, 4 + Math.round(p * 9), 0.9 + p * 0.4);
  sound.punch(p);
  buzz.go(p > 0.3 ? [22, 18, 34] : 20);
  if (p > 0.3) play.punch(2 + p * 6);
}

/** One of his bars breaks. */
export function broke(play, e) {
  const { fx, node, foe } = play;
  const box = node.bars.children[e.bar - 1].getBoundingClientRect();
  for (let k = 0; k < 6; k++) fx.cubes(box.left + (box.width * (k + 0.5)) / 6, box.top + box.height / 2, box.height * 0.95, 0, 3, 1.15);
  fx.ring(box.left + box.width / 2, box.top + box.height / 2, 10, 90, { color: '#ff9aa8', width: 12, life: 0.45 });
  const more = foe.phases.length - e.bar;
  const [x, y] = play.center();
  fx.boom(x, y - play.css * 0.5, 'Bar broken!', { sub: more === 1 ? 'One more!' : `${more} more to go`, color: '#fb3b50', lite: '#ffb3a6', size: Math.min(46, innerWidth / 8.8), life: 1.15 });
  fx.flash(0.28);
  play.punch(9);
  sound.bar();
  buzz.go([30, 30, 50]);
  const { face } = node;
  move(face, Array.from({ length: 9 }, (_, k) => ({ transform: k === 0 || k === 8 ? 'none' : `translate(${k % 2 ? 7 : -7}px, ${k % 3 ? 3 : -4}px) rotate(${k % 2 ? 12 : -12}deg) scale(${1.24 - k * 0.02})` })), { duration: 620, easing: 'linear' });
  play.later(480, () => sound.rage());
  // A champion says what is next.
  const { shout } = foe.phases[e.bar];
  if (shout) play.later(700, () => play.talk(shout, 1900));
  arena.cue('champBan');
  if (D.isHim(play)) play.later(300, () => D.hits(play, e.bar));
  temper(play, e.bar);
}

/** He gets angrier with each bar he loses, and so does his music in the last one. */
export function temper(play, bar) {
  const all = play.foe.phases.length;
  arena.rage(bar >= Math.ceil(all / 2));
  arena.last(bar === all - 1);
  music.last(bar === all - 1);
}

/** A heart is lost. */
export function gloat(play) {
  if (!play.foe.boss || play.run.hearts <= 0) return;
  play.later(380, () => { play.talk(play.foe.talk.gloat); laugh(play); });
}
const laugh = (play) => move(play.node.face, Array.from({ length: 9 }, (_, k) => ({ transform: k % 2 ? 'translateY(-9px) scale(1.16, 1.2) rotate(4deg)' : 'translateY(2px) scale(1.12, 1) rotate(-4deg)' })), { duration: 900, easing: 'ease-in-out' });

/** The last heart is gone: he has won. */
export function wins(play) {
  music.lose();
  if (!play.foe.boss) return;
  play.talk(play.foe.talk.wins, 2600);
  laugh(play);
}

/** Everything he had marked was blocked. He says so once. */
export function blocked(play) {
  if (!play.foe.boss || play.spoke.has('blocked')) return;
  play.spoke.add('blocked');
  play.later(500, () => play.talk(play.foe.talk.blocked));
}

/** The last bar is broken: he bursts, and a heart comes back. */
export function beaten(play, e, fast) {
  const { fx, node } = play;
  const { face } = node;
  if (D.isHim(play)) { D.beaten(play, e, fast, heartHome); return; }
  if (fast) { face.style.opacity = 0; return; }
  music.win();
  arena.cue('champStop');
  play.talk(play.foe.talk.bye, 1900);
  const [cx, cy] = play.center();
  fx.boom(cx, cy, play.foe.last ? 'You did it!' : 'Boss beaten!', { color: '#ffb31a', lite: '#fff6a8', size: Math.min(54, innerWidth / 8.8), life: 1.6 });
  if (play.foe.last && picture(`bosses/${play.foe.id}dazed`)) $('img', face).src = `img/bosses/${play.foe.id}dazed.webp`;
  if (calm()) face.style.opacity = 0;
  else {
    move(face, [...Array.from({ length: 10 }, (_, k) => ({ transform: `translate(${k % 2 ? 5 : -5}px, ${k % 3 ? 2 : -3}px) rotate(${k % 2 ? 9 : -9}deg) scale(${1 + k * 0.035})` })), { transform: 'scale(1.6) rotate(12deg)', opacity: 1 }, { transform: 'scale(0) rotate(-40deg)', opacity: 0 }], { duration: 960, easing: 'ease-in', fill: 'forwards' });
  }
  play.later(900, () => {
    const [x, y] = middle(face);
    for (let c = 0; c < 5; c++) fx.cubes(x, y, 42, c, 4, 1.25);
    fx.stars(x, y, 16, { power: 1.4, size: 21, five: true });
    fx.ring(x, y, 10, 110, { width: 12 });
    play.punch(8);
    sound.bossPop();
    buzz.go([30, 20, 40]);
    if (e.healed) play.later(120, () => heartHome(play, [x, y], e.hearts)); // the heart he took flies back
  });
}

/** A heart flies from here to its place in the row, and is back. `hearts`: how many there are then. */
export function heartHome(play, [x, y], hearts) {
  const { fx, node } = play;
  const to = node.hearts.children[hearts - 1];
  const [tx, ty] = middle(to);
  fx.add({
    life: 0.62, q: tempo.q,
    draw(g, t, p) {
      const k = p * p * (3 - 2 * p);
      const r = 17 + 13 * Math.sin(Math.PI * p);
      g.translate(x + (tx - x) * k, y + (ty - y) * k + 74 * Math.sin(Math.PI * p));
      g.rotate(0.3 * Math.sin(t * 18));
      heart(g, 0, 0, r * 1.18); g.fillStyle = INK; g.fill();
      heart(g, 0, 0, r); g.fillStyle = '#fb3b50'; g.fill();
      g.globalAlpha = 0.8; g.fillStyle = '#fff'; g.beginPath(); g.ellipse(-r * 0.42, -r * 0.34, r * 0.2, r * 0.13, -0.7, 0, 7); g.fill();
    },
    end() {
      if (play.root.hidden) return;
      play.view.hearts = Math.max(play.view.hearts, hearts);
      play.paintHearts();
      bump(to, 1.7, 420);
      fx.ring(tx, ty, 10, 60, { color: '#ff9aa8' });
      fx.stars(tx, ty, 10, { power: 1.1, colors: ['#fff', '#ff9aa8', '#ffd1d8'] });
      sound.heal();
      buzz.go([12, 30, 20]);
    },
  }, true);
}
