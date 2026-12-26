// Crowns that do their work without paying for it: what each of them shows when it does. The points of all the others are
// counted up by the pop itself (play.js). `e` is the event of the rules: `k` is the crown's place on the shelf.
import * as D from './demo.js';
import * as G from './rules.js';
import { paintOf } from './art.js';
import { buzz, sound } from './sound.js';
import { $, bump, middle } from './ui.js';

const FRAME = 14; // the strip of bulbs around the board, in CSS pixels
const GREEN = { colors: ['#fff', '#b8ff9a', '#4fd35c'] };

export const HELPS = {
  /** The combo doesn't end. */
  slinky(play, e) {
    play.step(0, (fast) => {
      play.view.lamps = e.lamps;
      play.paintCombo();
      if (fast) return;
      play.hop(e.k, 'Goes on!', GREEN);
      sound.swat();
    });
  },
  /** Most of the combo sticks. */
  gluepot(play, e) {
    play.step(0, (fast) => {
      play.view.lamps = e.lamps;
      play.paintCombo();
      if (fast) return;
      play.hop(e.k, 'Sticks!', GREEN);
      sound.splat();
    });
  },
  /** A net flies from the shelf over the line it is about to pop. */
  safetynet(play, e) {
    play.step(430, (fast) => {
      if (fast) return;
      const { css, fx } = play;
      const [left, top] = play.fromBoard(FRAME, FRAME);
      const { way, n } = e.line;
      const [a, b] = G.endsOf(way, G.lineOf(way, n));
      play.from = play.middleOf(e.line);
      play.hop(e.k, 'Catch!', GREEN);
      if (way === 'row') fx.net(left + a * css, top + n * css, (b - a) * css, css); else fx.net(left + n * css, top + a * css, css, (b - a) * css);
      sound.throw();
      buzz.go(14);
    });
  },
  /** Nothing fits, and no heart is lost. */
  parachute(play, e) {
    play.step(1050, (fast) => {
      play.view.marks = play.view.moves = null;
      if (fast) { play.crumble(e.stones, true); return; }
      play.hop(e.k);
      play.fx.boom(...play.center(), 'Parachute!', { sub: 'You keep your heart', color: '#1eb2ff', lite: '#a8ecff', size: Math.min(50, innerWidth / 7.6), life: 1.5 });
      play.crumble(e.stones, false, 260);
      play.paintLine();
      play.later(750, () => play.sign(e.k, { spent: true }));
      sound.chute();
      buzz.go([20, 30, 20]);
    });
  },
  /** Slime drips off the shelf, and fills a gap. */
  slimejar(play, e) {
    const land = () => {
      play.view.board[e.i] = { c: e.c };
      play.from = { c: G.colOf(e.i) + 0.5, r: G.rowOf(e.i) + 0.5, color: e.c };
      play.paintLine();
    };
    play.step(430, (fast) => {
      if (fast) { land(); return; }
      const { fx, css } = play;
      const [x, y] = play.spot(e.i);
      const node = play.crownNode(e.k);
      const [fx0, fy0] = node ? middle(node) : [x, y - css * 3];
      play.hop(e.k, 'Slime!', { colors: ['#fff', '#d8ff5c', '#7cb812'] });
      fx.orb(fx0, fy0, x, y, { color: '#a8e02e', size: css * 0.62, life: 0.3 });
      play.must(300, () => {
        land();
        play.start('drop', e.i, 380);
        fx.ring(x, y, css * 0.3, css * 1.2, { width: 8, color: '#d8ff5c' });
        fx.stars(x, y, 6, { power: 0.9, size: 13, colors: ['#fff', paintOf(e.c).hi, '#d8ff5c'] });
        sound.splat();
        buzz.go(12);
      });
    });
  },
  /** A bar is broken, and coins fall out: they fly by themselves (gear.js). */
  lootbag(play, e) { play.step(0, (fast) => { if (!fast) play.hop(e.k); }); },
  /** One more swap. */
  skeletonkey(play, e) {
    play.step(0, (fast) => {
      const { swaps, bin } = play.node;
      play.view.swaps = e.swaps;
      swaps.textContent = e.swaps;
      bin.classList.remove('off');
      if (fast) return;
      play.hop(e.k, '+1 swap', GREEN);
      play.later(240, () => { bump(bin, 1.14, 320); sound.grow(); });
    });
  },
  /** One of the blocks that have just come pops a line. */
  claw(play, e) {
    play.step(0, (fast) => {
      if (fast) return;
      play.hop(e.k, 'Got one!', GREEN);
      const box = play.node.tray.getBoundingClientRect();
      const [x, y] = [box.left + (box.width * (e.slot + 0.5)) / play.view.tray.length, box.top + box.height / 2];
      play.later(180, () => {
        play.fx.ring(x, y, box.height * 0.2, box.height * 0.55, { width: 7, color: '#d4ff8a' });
        play.fx.stars(x, y, 6, { power: 0.9, size: 13, colors: ['#fff', '#d4ff8a', '#8ee84d'], spread: box.height * 0.25 });
        sound.crane();
      });
    });
  },
  /** His hand is on the player's side. */
  whiteglove(play, e) { D.helps(play, e); },
};

/** A Loaded Dice shows what the next pop pays. */
export function rolls(play, e) {
  play.step(60, (fast) => {
    play.sign(e.k, { text: e.up });
    if (fast) return;
    play.later(320, () => {
      const node = play.crownNode(e.k);
      if (!node || play.root.hidden) return;
      play.hop(e.k, e.up === 6 ? 'Six!' : '', { colors: ['#fff', '#ffe27a', '#ffb31a'] });
      bump($('.badge', node), 1.7, 420);
      sound.flip(e.up);
    });
  });
}
