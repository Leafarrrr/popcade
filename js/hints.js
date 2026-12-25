// What the player is told, and when: each thing the first time it matters, one at a time, and long enough to read it.
// And what everything around the board says about itself when it is tapped.
import * as D from './demo.js';
import * as L from './lesson.js';
import * as G from './rules.js';
import { calm } from './fx.js';
import { $, bump, fmt, plural, times } from './ui.js';

const isStone = (cell) => cell?.k === 'stone';
/** How long a hint stays, however quickly the player goes on. */
const reading = (html) => 900 + 26 * html.replace(/<[^>]+>/g, '').length;
/** Two of them are no he. */
const HE = { sweetheart: ['She', 'she is'], twins: ['They', 'they are'] };

/** What a map does its own way, told on the first tray that is played on it. */
const TWIST = {
  tower: 'A full column counts as <b>2 lines</b> on this board!',
  donut: 'Lines jump over the hole. And you start with <b>2 boosters</b>!',
  heart: 'Short lines and <b>5 hearts</b>! But there is room for only 4 crowns.',
  crossroads: '<b>4 small blocks</b> to a tray here, and none of them has a hammer.',
  zigzag: 'On this board all your blocks are <b>blue or red</b>!',
  jumbo: 'A big board, with room for <b>6 crowns</b>. But you have only 2 hearts!',
  jackpot: 'Pop <b>3 lines at once</b> on this board and you win 7 coins!',
};
/** What happens to the whole board. */
const MOVE = {
  quarter: 'The whole board turns after this tray!',
  half: 'The whole board turns upside down after this tray!',
  flip: 'Left and right change places after this tray!',
  push: 'After this tray that line is pushed along. The last square falls off!',
  floor: 'After this tray a new floor pushes everything up. The top row falls off!',
  light: 'The glowing lines can’t pop after this tray. Full ones wait until the light changes.',
};

/** What matters right now: an attack that is new, or something that stands in the way. The most pressing first. */
function* pressing(play) {
  const { fight: f, view: v, actor: foe, map } = play;
  const [he, heIs] = HE[foe.id] || ['He', 'he is'];
  if (play.hurt) yield ['heart', `Nothing fit, and that cost <b>a heart</b>. ${play.hurt.stones ? 'All stones crumbled, and here' : 'Here'} are ${plural(f.tray.filter(Boolean).length, 'small block')} to go on with!`];
  if (v.marks) {
    const own = [...(v.moves || []).filter((m) => !m.off).map((m) => m.k), ...v.marks.map((m) => m.way)].filter((way) => D.HINTS[way]);
    for (const way of own) yield [`his-${way}`, D.HINTS[way]];
    const kinds = new Set(v.marks.filter((m) => !D.HINTS[m.way]).map((m) => G.PARTS[m.way]));
    if (kinds.has('cover')) yield ['mark', 'Something lands on every red mark after this tray. Put a block on a mark to stop it!'];
    if (kinds.has('pop')) yield ['mark-pop', `Red corners on one of your squares: ${heIs} after it. Pop it before this tray is empty!`];
    if (kinds.has('clear')) yield ['mark-foot', 'He comes down on this big square. Keep it empty: he only hurts blocks under him.'];
    if (kinds.has('tray')) yield ['mark-tray', `${he} want${he === 'They' ? '' : 's'} the red block in your tray. Place it first, or it comes back as stones.`];
    const k = v.moves?.[0]?.k;
    if (k && !D.HINTS[k]) {
      const way = { spin: map.spins, flip: map.flips }[k] || k; // not every board can turn a quarter
      yield [`move-${way === 'quarter' ? 'spin' : way}`, MOVE[way]];
    }
  }
  const hid = f.tray.filter((p) => p?.hid).length;
  if (hid === 1 && G.has(play.run, 'blindfold')) yield ['blind', 'Your Blindfold hides one block of each tray. Place another one to turn it over.'];
  else if (hid) yield ['hid', 'He hides some of your blocks. Each block you place turns one over.'];
  const held = f.tray.filter((p) => p?.held).length;
  if (held) yield ['his-held', held > 1 ? D.HINTS.held2 : D.HINTS.held];
  if (f.board.some((cell) => cell?.k === 'p2')) yield ['his-grey', 'The dark squares are Player 2’s. They fill a line too, but each one takes <b>10%</b> off its pop!'];
  if (play.run.crowns.some((me) => !G.here(me))) yield ['his-crown', 'Your crown lies on the board, and there it does nothing. <b>Pop its line</b> to get it back!'];
  if (f.tray.some((p) => p?.tied)) yield ['tied', 'A block of your tray is tied up. Pop a line to free it, or swap it.'];
  if (v.ripe) yield ['set-bigpop', `A full line, and it waits for <b>${plural(v.ripe.left, 'block')}</b>! Fill another one to pop both together. Or tap it to pop it now.`];
  if (v.kept.some((p) => p.bonus)) yield ['set-streak', 'A <b>bonus block</b>! Keep it, and drag it onto the board whenever you like.'];
  if (v.frozen.rows.length + v.frozen.cols.length) yield ['frozen', foe.id === 'judge' ? 'Only the lines with blue arrows can pop. Full ones wait their turn.' : 'The marked lines can’t pop right now. Full ones wait, and pop later!'];
  if (f.board.some((cell) => cell?.g)) yield ['gum', `A square with ${play.gum === 'kiss' ? 'a kiss' : 'gum'} on it needs two pops: the first one cleans it.`];
  if (f.board.some(isStone)) yield ['stone', 'A stone stops its row and column. Pop a line right beside it to break it!'];
  // A block fits nowhere, but others do: that is what swaps are for.
  if (v.swaps > 0 && !v.binned && f.tray.some((p, k) => p && !p.held && !G.slotGoes(play.run, k))) yield ['swap', 'A faded block fits nowhere. Tap <b>Swap</b>, then the block, to trade it!'];
}
/** What is good to know: one thing to a tray, and only while nothing is coming down. */
function* restful(play) {
  const { run, fight: f, view: v, foe, map } = play;
  const stones = f.board.some(isStone);
  if (foe.boss && f.no === 1) yield ['boss', `A boss! Break all <b>${foe.phases.length} bars</b> to win. One pop breaks one of them at most.`];
  if (run.stats.blocks < 1) yield ['three', `Now you get <b>${plural(f.tray.length, 'block')}</b> at a time. Use them all, and new ones come.`];
  if (TWIST[map.id]) yield [`map-${map.id}`, TWIST[map.id]];
  if (run.stats.pops > 0) yield ['bar', foe.boss ? 'Pops empty his red bars. Break them all to win!' : 'Pops fill the yellow bar. Fill it up to win!'];
  // The trick of a build, the first time it is on.
  const [set] = G.setsOf(run);
  if (set) yield ['set', `Your ${G.BUILDS[set.build].name} crowns have a <b>trick</b> together. Tap ${G.BUILDS[set.build].name.toUpperCase()} to see what it does!`];
  const pockets = G.setOf(run, 'juggle', G.T.pockets);
  if (G.pocketRoom(run)) yield ['set-juggle', `You have ${pockets > 1 ? `<b>${pockets} pockets</b>` : 'a <b>pocket</b>'} under your blocks. Drag a block into ${pockets > 1 ? 'one' : 'it'} to keep it for later!`];
  if (stones && G.gradeOf(run, 'smash')) yield ['set-smash', `Your stones are <b>bombs</b>! Break one, and it blows up ${G.gradeOf(run, 'smash') > 1 ? 'all the squares around it' : 'the squares beside it'}.`];
  if (v.combo && G.brim(run)) yield ['set-brink', 'Your board is so full that your combo <b>can’t run out</b> now!'];
  if (stones && f.tray.some((p) => p && G.hammer(run, p.s))) yield ['big', 'A block with a hammer can land on stones and crush them.'];
  if (stones && play.tough > 1) yield ['tough', 'Stones take <b>2 hits</b> in this run. The first one only cracks them.'];
  if (run.crowns.length && f.no > 1) yield ['crown', run.crowns.length > 1 ? 'Your <b>crowns</b> sit over the board. Tap one to see what it does!' : 'Your <b>crown</b> sits over the board. Tap it to see what it does!'];
  if (run.boosters.length) yield ['booster', 'The round pictures are <b>boosters</b>. Tap one to see what it does and to use it!'];
  if (v.swaps > 0 && !v.binned && f.no > 2) yield ['swap', 'Don’t like a block? Tap <b>Swap</b>, then the block, to trade it!'];
  if (v.combo > 1) yield ['combo', `Pop again within ${G.lampsOf(run)} blocks: every pop in a row pays more.`];
  if (G.has(run, 'spinner')) yield ['spinner', 'Tap a block to turn it. One block of each tray can turn.'];
  if (f.no > 3) yield ['ask', 'Tap the hearts, the bar or a face to see what it is about.'];
}

/** Everything has been shown, and it is the player's turn: is there anything to say? */
export function coach(play) {
  if (L.on(play)) { L.coach(play); return; }
  const { run, fight: f, app: { known } } = play;
  if (f.phase === 'play' && G.stuck(run)) {
    const [swaps, boosters, pocket] = [f.swaps > 0 && !f.binned && f.board.some((cell) => !cell), G.helpers(run).length > 0, G.pocketHelps(run)];
    play.node.bin.classList.toggle('need', swaps);
    const keep = `Nothing fits! Drag ${f.need > 1 ? 'your blocks into your <b>pockets</b>' : 'a block into your <b>pocket</b>'}`;
    play.hint(pocket ? `${keep}${swaps ? ', or tap <b>Swap</b>' : ''}.` : swaps ? `Nothing fits! Tap <b>Swap</b>, then a block${boosters ? ', or use a booster' : ''}.` : 'Nothing fits! Use a <b>booster</b> <button class="link" data-do="giveup">or lose a heart</button>');
    return;
  }
  const next = (list) => { for (const it of list) if (!known[it[0]]) return it; return null; };
  const now = next(pressing(play));
  if (now) { play.hinted = f.no; if (play.reading?.key !== now[0]) say(play, now, true); return; }
  if (!known.drag) { if (!play.tip) play.hint('Drag a block onto the board. Fill a row or a column to pop it!'); return; }
  if (play.tip || play.view.marks || play.hinted === f.no) return;
  const it = next(restful(play));
  if (!it) return;
  play.hinted = f.no;
  say(play, it, false);
}
/** Puts a hint up. It has been read once its time is over: if something cuts it short, it comes again another time. */
function say(play, [key, html], must) {
  play.hint(html);
  const me = { key, html, must, until: performance.now() + reading(html), going: false };
  play.reading = me;
  if (key === 'swap') bump(play.node.bin, 1.12, 420);
  play.later(reading(html), () => {
    if (play.reading !== me || document.hidden) return;
    play.app.seen(key);
    if (me.going) clear(play);
  });
}
function clear(play) { play.tip = play.reading = null; play.paintSay(); }

/** The player goes on. A hint that hasn't been up for long stays a little. */
export function goOn(play) {
  const { reading: me } = play;
  play.hurt = null;
  if (me && performance.now() < me.until) me.going = true; else play.tip = play.reading = null;
}
/** Something is coming: whatever is only good to know waits. */
export function giveWay(play) { if (play.reading && !play.reading.must) { play.hinted = null; clear(play); } }

// ================================================================ tapped

/** What a thing around the board is about: its name, what there is to know, and how it stands. */
const ABOUT = {
  hearts: () => ['Hearts', 'When none of your blocks fit, you lose one. Then all stones crumble, and you get small blocks. When the last one is gone, it’s over.', 'Beat a boss to get one back.'],
  combo({ run, view: v }) {
    const [next, top] = [G.timesOf(run, v.combo + 1), G.timesOf(run, 99)];
    return ['Combo', `Every pop in a row pays more. Your next one pays <b>${times(next)}</b>${next < top ? `, and it goes up to ${times(top)}` : ', and that is the most'}.`,
      v.combo ? (G.brim(run) ? 'Your board is so full that it can’t run out right now.' : `${plural(v.lamps, 'block')} left to pop again, or it ends. The dots count them.`) : `It starts with a pop. Then you have ${plural(G.lampsOf(run), 'block')} to pop again.`];
  },
  bar({ foe, view: v }) {
    const left = `${fmt(v.left)} points to go`;
    if (!foe.boss) return ['The bar', 'Pops fill it up. When it is full, you win!', `${left}.`];
    return ['His bars', `Pops empty them, one after another. Break all ${foe.phases.length} to win!`, `${left} on this one. One pop breaks one bar at most, and what is left over counts for the next.`];
  },
  next(play) {
    const { view: v } = play;
    if (v.marks) return ['Next attack', 'It comes when this tray is empty. The red marks show where, so you can stop it!', ''];
    return ['Next attack', `It comes after ${plural(v.wait + 1, 'tray')}. One tray before that, red marks show where.`, ''];
  },
  foe(play) {
    const { foe, view: v, run, guest } = play;
    if (guest === '') return null; // nobody is there
    const { does } = G.phaseOf(run, v.bar);
    if (!foe.boss) return [foe.name, `${does}. Put a block on the red marks, and no stone can land there!`, ''];
    const who = G.FIGHTS[guest] || (v.who ? play.actor : foe);
    return [who.name, who.text, `Bar ${v.bar + 1} of ${foe.phases.length}: ${guest ? D.doesOf(play) : does}`];
  },
};
/** The panel for one of them. Nothing if there is nothing to say. */
export function about(play, key) {
  const [name, text, more] = (play.fight?.phase === 'play' && !L.on(play) && ABOUT[key]?.(play)) || [];
  if (!name) return '';
  play.app.seen('ask');
  if (!calm()) bump($(`[data-ask="${key}"]`, play.root), 1.05, 260);
  return `<h3 class="fat">${name}</h3><p>${text}</p>${more ? `<small>${more}</small>` : ''}`;
}
