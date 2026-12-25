// Achievements: the list, and when each one is earned. Nothing here draws: the screens show them.
//
// Most are earned in a run, from the events a move returns and from the run as it is after it.
// Some follow from records the game kept before there were achievements, so a player who already
// won a run has that one from the start. They change nothing in the game itself.
import * as G from './rules.js';

/**
 * `pic`: the badge. ['icon', file] is a painted icon, ['boss', id] a boss sticker, ['pattern', id] a pattern,
 * ['token', n] a token, ['booster', id] a booster, ['power', id] a Blockprint, ['pack', kind] a pack and
 * ['block', color] a block drawn like the board's. `tag`: a few letters on the badge. `count`: how far along a long one is.
 * `hidden`: its name and what it is for stay "???" until it is earned.
 */
export const FEAT_GROUPS = [
  ['start', 'First steps'],
  ['big', 'Big moments'],
  ['shop', 'Crowns and the shop'],
  ['book', 'Collecting'],
  ['tokens', 'Tokens and the daily run'],
  ['secret', '???'],
];

/** The numbers some of them ask for. */
const TOP = { big: 1000, huge: 3000, mega: 6000, combo: 30, coins: 20, prints: 3, packs: 7, some: 25, most: 50, stage: 6 };
const GREEN = 2;
const PURPLE = 3;
const GOLD = G.TOKENS.length;

export const FEATS = [
  { id: 'firstpop', group: 'start', name: 'First Pop', text: 'Pop your first line.', pic: ['icon', 'lines'] },
  { id: 'goal', group: 'start', name: 'Filled Up!', text: 'Fill the bar of a level.', pic: ['icon', 'target'] },
  { id: 'boss', group: 'start', name: 'Boss Buster', text: 'Beat a boss.', pic: ['boss', 'sticky'] },
  { id: 'king', group: 'start', name: 'Crowned', text: 'Win a run.', pic: ['boss', 'king'] },
  { id: 'superpop', group: 'start', name: 'Two at Once', text: 'Pop 2 lines at once.', pic: ['icon', 'x2'] },
  { id: 'sweep', group: 'start', name: 'Clean Sweep', text: 'Clear the whole board.', pic: ['icon', 'broom'] },

  { id: 'quad', group: 'big', name: 'Four at Once', text: 'Pop 4 or more lines at once.', pic: ['pattern', 'quad'] },
  { id: 'megapop', group: 'big', name: 'Megapop!', text: 'Pop 5 or more lines at once.', pic: ['pattern', 'megapop'] },
  { id: 'showoff', group: 'big', name: 'Show-off', text: 'Pop a Megapop in a boss fight.', pic: ['boss', 'bigshot'] },
  { id: 'oneshot', group: 'big', name: 'One Shot', text: 'Fill a whole bar with one pop.', pic: ['icon', 'bolt'] },
  { id: 'clutch', group: 'big', name: 'Clutch', text: 'Win a fight on your last heart.', pic: ['icon', 'stopwatch'] },
  { id: 'fever', group: 'big', name: 'Fever', text: 'Get your combo to ×2.', pic: ['icon', 'combo'], tag: '×2' },
  { id: 'onfire', group: 'big', name: 'On Fire', text: 'Get your combo to ×3.', pic: ['icon', 'combo'], tag: '×3' },
  { id: 'unstoppable', group: 'big', name: 'Unstoppable', text: `Pop ${TOP.combo} times in one combo.`, pic: ['icon', 'combo'], tag: String(TOP.combo) },
  { id: 'clear10k', group: 'big', name: 'Big Pop', text: 'Score 1,000 points with one pop.', pic: ['icon', 'starsilver'], tag: '1K' },
  { id: 'clear100k', group: 'big', name: 'Huge Pop', text: 'Score 3,000 points with one pop.', pic: ['icon', 'stargold'], tag: '3K' },
  { id: 'clear1m', group: 'big', name: 'Monster Pop', text: 'Score 6,000 points with one pop.', pic: ['icon', 'medal'], tag: '6K' },
  { id: 'lines', group: 'big', name: 'Line Lover', text: 'Pop 1,000 lines in all.', pic: ['icon', 'lines'], tag: '1K', count: (m) => [m.count?.lines || 0, 1000] },

  { id: 'monument', group: 'shop', name: 'Monumental', text: 'Get a Monument crown.', pic: ['icon', 'crown'] },
  { id: 'build', group: 'shop', name: 'Build Master', text: 'Have 4 crowns of one build at once.', pic: ['icon', 'blocksup'] },
  { id: 'bricks', group: 'shop', name: 'Brick by Brick', text: 'Win a run with only Brick crowns.', pic: ['block', 0] },
  { id: 'loaded', group: 'shop', name: 'Loaded', text: `Have ${TOP.coins} coins at once.`, pic: ['icon', 'coin'] },
  { id: 'plans', group: 'shop', name: 'Master Plan', text: `Get ${TOP.prints} Blockprints in one run.`, pic: ['power', 'allup'] },
  { id: 'packrat', group: 'shop', name: 'Pack Rat', text: `Open ${TOP.packs} packs in one run.`, pic: ['pack', 'tiles'] },
  { id: 'powerup', group: 'shop', name: 'Power Up', text: 'Use 2 boosters in one fight.', pic: ['booster', 'hammer'] },
  { id: 'heads', group: 'shop', name: 'Heads!', text: 'Win a Coin Flip.', pic: ['booster', 'coinflip'] },
  { id: 'tails', group: 'shop', name: 'Tails…', text: 'Lose a Coin Flip.', pic: ['booster', 'coinflip'] },

  { id: 'crowns50', group: 'book', name: 'Crown Collector', text: `Find ${TOP.some} different crowns.`, pic: ['icon', 'book'], tag: String(TOP.some), count: (m) => [found(m), TOP.some] },
  { id: 'crowns100', group: 'book', name: 'Crown Curator', text: `Find ${TOP.most} different crowns.`, pic: ['icon', 'book'], tag: String(TOP.most), count: (m) => [found(m), TOP.most] },
  { id: 'bosses', group: 'book', name: 'Boss Collector', text: 'Beat every boss.', pic: ['boss', 'snatcher'], count: (m) => [beaten(m), ALL_BOSSES.length] },
  { id: 'explorer', group: 'book', name: 'Explorer', text: 'Open every map.', pic: ['icon', 'map'], count: (m, open) => [G.MAPS.filter(open).length, G.MAPS.length] },
  { id: 'tour', group: 'book', name: 'World Tour', text: 'Win a run on 5 maps.', pic: ['icon', 'finish'], count: (m) => [wonOn(m), 5] },
  { id: 'endless', group: 'book', name: 'Never Stop', text: `Reach stage ${TOP.stage}.`, pic: ['icon', 'trophy'], tag: String(TOP.stage) },

  { id: 'green', group: 'tokens', name: 'Green Light', text: 'Win with the Green Token.', pic: ['token', GREEN] },
  { id: 'purple', group: 'tokens', name: 'Purple Reign', text: 'Win with the Purple Token.', pic: ['token', PURPLE] },
  { id: 'gold', group: 'tokens', name: 'Gold Standard', text: 'Win with the Gold Token.', pic: ['token', GOLD] },
  { id: 'daily', group: 'tokens', name: 'Daily Popper', text: 'Finish a daily run.', pic: ['icon', 'daily'] },
  { id: 'dailywin', group: 'tokens', name: 'Daily Champ', text: 'Win a daily run.', pic: ['icon', 'daily'], tag: '★' },

  { id: 'knock', group: 'secret', name: 'Knock Knock', text: 'Win 3-3 with the Gold Token.', pic: ['icon', 'knock'], hidden: true },
  { id: 'playerone', group: 'secret', name: 'Player One', text: 'Beat him in his own game.', pic: ['icon', 'finish'], hidden: true },
];
export const FEAT = Object.fromEntries(FEATS.map((f) => [f.id, f]));

const ALL_BOSSES = [...G.BOSSES[1], ...G.BOSSES[2], ...G.CHAMPS];
const found = (m) => G.LIST.filter((d) => m.tiles.includes(d.id)).length;
const beaten = (m) => ALL_BOSSES.filter((id) => m.bosses.includes(id)).length;
const wonOn = (m) => Object.values(m.won).filter((n) => n > 0).length;
const topWin = (m) => Math.max(0, ...Object.values(m.won));

/** Room in the save for achievements: when each was earned, totals across runs, and the ones not looked at yet. */
export function ready(meta) {
  meta.feats ||= {};
  meta.count ||= {};
  meta.fresh ||= [];
  return meta;
}

export const earned = (meta) => FEATS.filter((f) => meta.feats?.[f.id]).length;

/** What this fight has seen, for the deeds that take more than one move. It starts again with each fight. */
export function tallyOf(run) {
  const { at } = run.fights[run.n];
  if (run.tally?.at !== at) run.tally = { at, used: 0, swaps: 0 };
  return run.tally;
}

/**
 * Earns what a run and the records call for. `events`: what the last move returned, if anything.
 * `open`: whether a map is open. `when`: the date to keep. Changes `meta` (and the run's own tally),
 * and returns the ids earned just now, in the order they were earned.
 */
export function check(meta, run = null, events = [], { open = () => false, when = '' } = {}) {
  ready(meta);
  const got = [];
  const test = !!run?.test; // a run from the test panel earns secrets only
  const earn = (id, yes = true) => {
    if (!yes || meta.feats[id] || !FEAT[id] || (test && FEAT[id].group !== 'secret')) return;
    meta.feats[id] = when || true;
    meta.fresh.push(id);
    got.push(id);
  };
  const boss = !!run?.fight && !!G.FIGHTS[run.fight.id].boss;

  for (const e of events || []) {
    if (e.t === 'pop') {
      const times = G.timesOf(run, e.combo);
      meta.count.lines = (meta.count.lines || 0) + e.n;
      earn('firstpop');
      earn('superpop', e.n >= 2);
      earn('quad', e.n >= 4);
      earn('megapop', e.n >= 5);
      earn('showoff', e.n >= 5 && boss);
      earn('fever', times >= 2);
      earn('onfire', times >= 3);
      earn('unstoppable', e.combo >= TOP.combo);
      earn('clear10k', e.gain >= TOP.big);
      earn('clear100k', e.gain >= TOP.huge);
      earn('clear1m', e.gain >= TOP.mega);
    } else if (e.t === 'sweep') {
      earn('sweep');
    } else if (e.t === 'hit') {
      earn('oneshot', e.from === 'pop' && e.left === 0 && e.was.left >= G.sizesOf(run)[e.was.bar]);
    } else if (e.t === 'bar' || e.t === 'won') {
      earn('goal');
      earn('clutch', e.t === 'won' && e.hearts - (e.healed ? 1 : 0) === 1);
      earn('knock', e.t === 'won' && run.fight.id === G.LAST && !G.mapOf(run).proto); // the last fight with the Gold Token, not his own game
    } else if (e.t === 'coin') {
      earn(e.heads ? 'heads' : 'tails');
    } else if (e.t === 'use') {
      earn('powerup', ++tallyOf(run).used >= 2);
    }
  }

  if (run) {
    const { crowns } = run;
    earn('monument', crowns.some((me) => G.CROWNS[me.id].rar === 3));
    earn('build', G.buildsOf(run).some(([, n]) => n >= 4));
    earn('loaded', run.coins >= TOP.coins);
    earn('plans', Object.values(run.powers).filter(Boolean).length >= TOP.prints);
    earn('packrat', run.stats.packs >= TOP.packs);
    if (run.won) {
      earn('bricks', crowns.length > 0 && crowns.every((me) => G.CROWNS[me.id].rar === 0));
      earn('dailywin', !!run.daily);
    }
    earn('daily', !!run.daily && (run.won || run.fight?.phase === 'lost'));
  }

  // What the records show.
  earn('firstpop', meta.best.pop > 0);
  earn('goal', meta.best.stage > 1 || meta.bosses.length > 0);
  earn('boss', meta.bosses.length > 0);
  earn('king', meta.wins > 0);
  earn('superpop', meta.lines >= 2);
  earn('quad', meta.lines >= 4);
  earn('megapop', meta.lines >= 5);
  earn('clear10k', meta.best.pop >= TOP.big);
  earn('clear100k', meta.best.pop >= TOP.huge);
  earn('clear1m', meta.best.pop >= TOP.mega);
  earn('lines', (meta.count.lines || 0) >= 1000);
  earn('crowns50', found(meta) >= TOP.some);
  earn('crowns100', found(meta) >= TOP.most);
  earn('bosses', beaten(meta) === ALL_BOSSES.length);
  earn('explorer', G.MAPS.every(open));
  earn('tour', wonOn(meta) >= 5);
  earn('endless', meta.best.stage >= TOP.stage);
  earn('green', topWin(meta) >= GREEN);
  earn('purple', topWin(meta) >= PURPLE);
  earn('gold', topWin(meta) >= GOLD);
  earn('daily', Object.keys(meta.daily).length > 0);
  earn('dailywin', Object.values(meta.daily).some((d) => d?.won));
  earn('knock', (meta.story?.won || 0) > 0);
  earn('playerone', !!meta.story?.beaten);
  return got;
}
