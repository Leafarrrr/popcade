// What the player is told, and when: each thing the first time it matters, one at a time, and long enough to read it.
// And what everything around the board says about itself when it is tapped.
import * as D from './demo.js';
import * as L from './lesson.js';
import * as G from './rules.js';
import { calm } from './fx.js';
import { words } from './look.js';
import { $, bump, fmt, plural, times } from './ui.js';

const isStone = (cell) => cell?.k === 'stone';
/** How long a hint stays, however quickly the player goes on. */
const reading = (html) => 900 + 26 * html.replace(/<[^>]+>/g, '').length;
/** Two of them are no he. What they do, and what they are after. */
const HE = { sweetheart: ['She', 'She is', 'wants'], twins: ['They', 'They are', 'want'] };

/** What a map does its own way, told on the first tray that is played on it. */
const TWIST = {
  tower: 'A full column counts as <b>2 lines</b> on this board!',
  donut: 'Lines jump over the hole. And you start with <b>2 boosters</b>!',
  heart: 'Short lines and <b>5 hearts</b>, but room for only 4 crowns.',
  crossroads: '<b>4 small blocks</b> to a tray here, and none has a hammer.',
  zigzag: 'On this board all your blocks are <b>blue or red</b>!',
  jumbo: 'A big board and room for <b>6 crowns</b>, but only 2 hearts!',
  jackpot: 'Pop <b>3 lines at once</b> on this board and win 7 coins!',
};
/** What a level with a rule of its own is about. */
const LEVELS = {
  golden: 'Only <b>golden</b> lines fill the bar here. Others still pop, but they pay nothing!',
  belts: 'The rows with arrows <b>move along</b> after every block. Plan one step ahead!',
  dropzone: 'Blocks <b>fall</b> when you let go. And when a row pops, all above it comes down!',
  huge: 'Only <b>big blocks</b> here, but just <b>2 to a tray</b>. Keep some room!',
};
/** What a crown of two builds lets a block do, the first time it can. */
function* duos({ run, fight: f }) {
  const pocket = f.kept?.some((p) => p.pocket);
  if (pocket && G.has(run, 'slingshot') && !f.shot) yield ['duo-slingshot', 'Your pocket is loaded! Drag its block <b>onto anything</b> to smash it.'];
  if (pocket && G.has(run, 'marbles') && !f.rolled) yield ['duo-marbles', 'Drop the block from your pocket next to <b>squares of its color</b>: all of them pop!'];
  if (G.has(run, 'jellymold')) yield ['duo-jelly', `Blocks can lie on ${G.N.jelly} squares of <b>their own color</b> now. Try it!`];
  if (G.alleysOf(run).length) yield ['duo-bowling', 'See the ball? Put a block at <b>that end of its row</b>, and the whole row pops!'];
  if (G.hueOf(run) != null && G.has(run, 'stainedglass')) yield ['duo-glass', 'Your color is <b>glass</b>! When it pops, it blows up all that touches it.'];
  if (G.has(run, 'checkerboard')) yield ['duo-checker', `Fill a <b>3×3 square</b>: it pops too, and counts as ${G.N.nine} lines!`];
  if (G.has(run, 'disco')) yield ['duo-disco', `A line with <b>${G.N.disco} squares of one color</b> pops, even with gaps in it!`];
  if (G.has(run, 'boomerang') && G.pocketRoom(run)) yield ['duo-boomerang', `Pop <b>${G.N.back} lines</b> with one block, and it comes back to your pocket!`];
  if (G.has(run, 'bracelet')) yield ['duo-bracelet', `Let <b>${G.N.chain} squares of one color</b> touch: they pop like a line!`];
  if (G.magic(run)) yield ['duo-hat', 'Your Swap button is <b>magic</b> now! Each swap only takes 1 pop off your combo.'];
  if (G.canPluck(run) && f.board.some((cell) => cell && !cell.k)) yield ['duo-tweezers', 'Once a tray, <b>drag a square</b> off the board into any gap. Try it!'];
}
/** What happens to the whole board. */
const MOVE = {
  quarter: 'The whole board turns after this tray!',
  half: 'The board turns upside down after this tray!',
  flip: 'Left and right change places after this tray!',
  push: 'That line gets pushed along. Its last square falls off!',
  crane: 'It falls when your tray is empty. Pick the right moment for your <b>last block</b>!',
  brush: 'Those rows turn <b>red</b> and <b>blue</b>. Red squares hurt Spark, blue ones Splash!',
  light: 'After this tray other lines can’t pop. Full ones wait there!',
  tumble: 'Everything falls to the low side after this tray. Build there!',
  king: 'He lands on that shadow. Fill a line through him: <b>strike</b>!',
};

/** The big tricks of the last bosses, each the first time it is seen. */
function* tricks(play) {
  const { view: v } = play;
  if (v.spin) yield ['reels', 'Tap anywhere to stop a reel. <b>Three of a kind</b> is the jackpot!'];
  if (v.board.some((cell) => cell?.k === 'mouse')) yield ['mouse', 'He eats on with every block you place. <b>Pop a line through him!</b>'];
  if (v.duo?.out >= 0) yield ['duo-out', 'Now quick, the other one! After a whole tray they help each other up.'];
  else if (v.duo) yield ['duo', 'Red squares hurt Spark, blue ones Splash. Break <b>both bars</b> close together!'];
  if (v.lamp?.on === 'red') yield ['lamp-red', 'On <b>red</b>, a pop brings cones down on you. Build up, and wait for green!'];
  if (v.lamp?.on === 'green') yield ['lamp-green', 'On <b>green</b>, pops count double! Light every lamp around the board to beat him.'];
  if (v.marks?.some((m) => m.way === 'half')) yield ['half', 'Pop <b>both halves</b> in time, and she melts. Only one? She cries her bar full!'];
  if (play.distracted) yield ['box', 'He can’t resist a hole of <b>2×2</b>! If he fills your line, he’s out.'];
  if (v.his && !v.knock) yield ['his-turn', 'After each tray he plays a block, too. Finish a line with it, and it’s <b>yours</b>!'];
}

/** What matters right now: an attack that is new, or something that stands in the way. The most pressing first. */
function* pressing(play) {
  const { fight: f, view: v, actor: foe, map } = play;
  const [he, heIs, wants] = HE[foe.id] || ['He', 'He is', 'wants'];
  if (play.hurt) yield ['heart', `That cost <b>a heart</b>! ${play.hurt.stones ? 'But all stones are gone, and here' : 'Here'} are ${plural(f.tray.filter(Boolean).length, 'small block')}.`];
  if (LEVELS[play.foe.id]) yield [`level-${play.foe.id}`, LEVELS[play.foe.id]];
  yield* tricks(play);
  if (v.marks) {
    const own = [...(v.moves || []).filter((m) => !m.off).map((m) => m.k), ...v.marks.map((m) => m.way)].filter((way) => D.HINTS[way]);
    for (const way of own) yield [way === 'slam' ? 'his-shake' : `his-${way}`, D.HINTS[way]]; // a slam was something else before 3.4: who knows that one gets to read this
    const ways = new Set(v.marks.map((m) => m.way));
    if (ways.has('guard') || ways.has('flank')) yield ['guards', 'Block their way in, or trap a guard in a full line: <b>strike</b>!'];
    const kinds = new Set(v.marks.filter((m) => !D.HINTS[m.way] && !m.d).map((m) => G.PARTS[m.way]));
    if (G.trapsOf(play.run).length) yield ['duo-trap', 'That one comes down in a small gap. <b>Leave it open</b>: the trap snaps, and its row and column pop!'];
    if (kinds.has('cover')) yield ['mark', 'It lands there after this tray. Put a block in its place first!'];
    if (kinds.has('pop') && !ways.has('half')) yield ['mark-pop', `${heIs} after your shaking squares. Pop them before this tray is empty!`];
    if (kinds.has('clear')) yield ['mark-foot', `${he} come${he === 'They' ? '' : 's'} down on that shadow. Keep it empty, and nothing breaks!`];
    if (kinds.has('tray')) yield ['mark-tray', `${he} ${wants} the shaking block. Place it first, or it comes back as stones!`];
    const k = v.moves?.[0]?.k;
    if (k && !D.HINTS[k]) {
      const way = { flip: map.flips }[k] || k; // not every board can change its sides
      if (MOVE[way]) yield [`move-${way}`, MOVE[way]];
    }
  }
  if (v.knock) yield ['knock', 'You beat his trick! Pop all you can: it counts <b>double</b> now.'];
  const hid = f.tray.filter((p) => p?.hid).length;
  if (hid === 1 && G.has(play.run, 'blindfold')) yield ['blind', 'Your Blindfold hides one block. Place another one to turn it over.'];
  else if (hid) yield ['hid', 'He hides some of your blocks. Each one you place turns one over.'];
  const held = f.tray.filter((p) => p?.held).length;
  if (held) yield ['his-held', held > 1 ? D.HINTS.held2 : D.HINTS.held];
  if (f.board.some((cell) => cell?.k === 'p2')) yield ['his-grey', 'The dark squares are Player 2’s. Each one takes <b>10%</b> off its pop!'];
  if (play.run.crowns.some((me) => !G.here(me))) yield ['his-crown', 'Your crown lies on the board. <b>Pop its line</b> to get it back!'];
  if (f.tray.some((p) => p?.tied)) yield ['tied', 'That block is tied up. Pop a line to free it, or swap it.'];
  if (v.ripe) yield ['set-bigpop', `A full line, and it waits for <b>${plural(v.ripe.left, 'block')}</b>! Fill another one to pop both.`];
  if (v.kept.some((p) => p.bonus)) yield ['set-streak', 'A <b>bonus block</b>! It waits beside Swap. Use it whenever you like.'];
  if (v.frozen.rows.length + v.frozen.cols.length) yield ['frozen', foe.id === 'judge' ? 'Only the lines with blue lamps can pop. Full ones wait their turn.' : 'Lines at the golden side can’t pop. Full ones wait!'];
  if (f.board.some((cell) => cell?.g)) yield ['gum', `A square with ${play.gum === 'kiss' ? 'a kiss' : 'gum'} needs two pops: the first one cleans it.`];
  if (f.board.some(isStone)) yield ['stone', 'A stone stops its lines. Pop a line right beside it to break it!'];
  // A block fits nowhere, but others do: that is what swaps are for.
  if (G.canSwap(play.run) && f.tray.some((p, k) => p && !p.held && !G.slotGoes(play.run, k))) yield ['swap', 'A faded block fits nowhere. Tap <b>Swap</b>, then the block!'];
}
/** What is good to know: one thing to a tray, and only while nothing is coming down. */
function* restful(play) {
  const { run, fight: f, view: v, foe, map } = play;
  const stones = f.board.some(isStone);
  if (foe.boss && f.no === 1) yield ['boss', `A boss! Break all <b>${foe.phases.length} bars</b>. One pop breaks one at most.`];
  if (run.stats.blocks < 1) yield ['three', `Now you get <b>${plural(f.tray.length, 'block')}</b> at a time. Use them all, and new ones come.`];
  if (TWIST[map.id]) yield [`map-${map.id}`, TWIST[map.id]];
  if (run.stats.pops > 0) yield ['bar', foe.boss ? 'Pops empty his red bars. Break them all to win!' : 'Pops fill the yellow bar. Fill it up to win!'];
  // The trick of a build, the first time it is on.
  const [set] = G.setsOf(run);
  if (set) yield ['set', `Your ${G.BUILDS[set.build].name} crowns have a <b>trick</b>. Tap ${G.BUILDS[set.build].name.toUpperCase()} to see it!`];
  const pockets = G.setOf(run, 'juggle', G.T.pockets);
  if (G.pocketRoom(run)) yield ['set-juggle', `You have ${pockets > 1 ? `<b>${pockets} pockets</b>` : 'a <b>pocket</b>'}! Drag a block into ${pockets > 1 ? 'one' : 'it'} to keep it for later.`];
  if (stones && G.gradeOf(run, 'smash')) yield ['set-smash', `Your stones are <b>bombs</b>! Break one, and it blows up what is ${G.gradeOf(run, 'smash') > 1 ? 'around' : 'beside'} it.`];
  if (v.combo && G.brim(run)) yield ['set-brink', 'Your board is so full that your combo <b>can’t run out</b>!'];
  if (stones && f.tray.some((p) => p && G.hammer(run, p.s))) yield ['big', 'A block with a hammer can land on stones and crush them.'];
  if (stones && play.tough > 1) yield ['tough', 'Stones take <b>2 hits</b> in this run. The first one only cracks them.'];
  if (run.crowns.length && f.no > 1) yield ['crown', run.crowns.length > 1 ? 'Your <b>crowns</b> sit over the board. Tap one to see what it does!' : 'Your <b>crown</b> sits over the board. Tap it to see what it does!'];
  if (run.boosters.length) yield ['booster', 'The round pictures are <b>boosters</b>. Tap one to see what it does!'];
  if (v.swaps > 0 && !v.binned && f.no > 2) yield ['swap', 'Don’t like a block? Tap <b>Swap</b>, then the block!'];
  if (v.combo > 1) yield ['combo', `Pop again within ${G.lampsOf(run)} blocks: every pop in a row pays more.`];
  yield* duos(play);
  if (G.has(run, 'spinner')) yield ['spinner', 'Tap a block to turn it. One block of each tray can turn.'];
  if (f.no > 3) yield ['ask', 'Tap the hearts, a bar or a face to see what it is about.'];
}

/** Everything has been shown, and it is the player's turn: is there anything to say? */
export function coach(play) {
  if (L.on(play)) { L.coach(play); return; }
  const { run, fight: f, app: { known } } = play;
  if (f.phase === 'play' && G.stuck(run)) {
    const [swaps, boosters, pocket, pluck] = [G.canSwap(run) && f.board.some((cell) => !cell), G.helpers(run).length > 0, G.pocketHelps(run), G.pluckHelps(run)];
    play.node.bin.classList.toggle('need', swaps);
    const keep = `Nothing fits! Drag ${f.need > 1 ? 'blocks into your <b>pockets</b>' : 'a block into your <b>pocket</b>'}`;
    play.hint(pocket ? `${keep}${swaps ? ', or tap <b>Swap</b>' : ''}.` : pluck ? `Nothing fits! Drag <b>a square</b> off the board into a gap${swaps ? ', or tap <b>Swap</b>' : ''}.` : swaps ? `Nothing fits! Tap <b>Swap</b>, then a block${boosters ? ', or use a booster' : ''}.` : 'Nothing fits! Use a <b>booster</b> <button class="link" data-do="giveup">or lose a heart</button>');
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
function clear(play) { play.tip = play.reading = null; play.paintLine(); }
/** What a hint asked for has been done: it can go. */
export function did(play, key) { if (play.reading?.key === key) { play.app.seen(key); clear(play); } }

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
  foe(play) {
    const { foe, view: v, run, guest } = play;
    if (guest === '') return null; // nobody is there
    const { does } = G.phaseOf(run, v.bar);
    if (LEVELS[foe.id]) return [foe.name, LEVELS[foe.id], 'A few stones land as well. You see where one tray before: put a block there, and it can’t land!'];
    if (!foe.boss) return [foe.name, `${does}. One tray before, you see where: put a block there, and it can’t land!`, ''];
    const who = G.FIGHTS[guest] || (v.who ? play.actor : foe);
    return [who.name, `${who.text}${who.knock ? ` ${words(who.knock)}` : ''}`, `Bar ${v.bar + 1} of ${foe.phases.length}: ${guest ? D.doesOf(play) : does}`];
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
