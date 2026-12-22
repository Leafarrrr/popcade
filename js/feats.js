// Achievements: the list, and when each one is earned. Nothing here draws: the screens show them.
//
// Most are earned in a run, from the events a move returns and from the run as it is after it.
// Some follow from records the game kept before there were achievements, so a player who already
// beat the Block King has that one from the start. They change nothing in the game itself.
import { BOSSES, FINAL_BOSS, LAST_STAGE, TOKEN, levelName } from './content.js';
import { MAPS } from './maps.js';
import { TILE, TILES } from './tiles.js';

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

export const FEATS = [
  { id: 'firstpop', group: 'start', name: 'First Pop', text: 'Pop your first line.', pic: ['icon', 'lines'] },
  { id: 'goal', group: 'start', name: 'Goal!', text: 'Reach a level’s goal.', pic: ['icon', 'target'] },
  { id: 'boss', group: 'start', name: 'Boss Buster', text: 'Beat a boss.', pic: ['boss', 'sticky'] },
  { id: 'king', group: 'start', name: 'Crowned', text: 'Win a run.', pic: ['boss', 'king'] },
  { id: 'superpop', group: 'start', name: 'Superpop!', text: 'Reach twice a level’s goal.', pic: ['icon', 'x2'] },
  { id: 'sweep', group: 'start', name: 'Clean Sweep', text: 'Clear the whole board.', pic: ['icon', 'broom'] },

  { id: 'quad', group: 'big', name: 'Four at Once', text: 'Pop 4 or more lines at once.', pic: ['pattern', 'quad'] },
  { id: 'megapop', group: 'big', name: 'Megapop!', text: 'Pop 5 or more lines at once.', pic: ['pattern', 'megapop'] },
  { id: 'showoff', group: 'big', name: 'Show-off', text: 'Pop a Megapop on a boss level.', pic: ['boss', 'bigshot'] },
  { id: 'oneshot', group: 'big', name: 'One Shot', text: 'Beat a whole goal with one clear.', pic: ['icon', 'bolt'] },
  { id: 'clutch', group: 'big', name: 'Clutch', text: 'Reach the goal on your last tray.', pic: ['icon', 'stopwatch'] },
  { id: 'fever', group: 'big', name: 'Fever', text: 'Reach a 5 combo.', pic: ['icon', 'combo'], tag: '5' },
  { id: 'onfire', group: 'big', name: 'On Fire', text: 'Reach a 10 combo.', pic: ['icon', 'combo'], tag: '10' },
  { id: 'unstoppable', group: 'big', name: 'Unstoppable', text: 'Reach a 20 combo.', pic: ['icon', 'combo'], tag: '20' },
  { id: 'clear10k', group: 'big', name: 'Big Clear', text: 'Score 10,000 with one clear.', pic: ['icon', 'starsilver'], tag: '10K' },
  { id: 'clear100k', group: 'big', name: 'Huge Clear', text: 'Score 100,000 with one clear.', pic: ['icon', 'stargold'], tag: '100K' },
  { id: 'clear1m', group: 'big', name: 'Mega Clear', text: 'Score 1,000,000 with one clear.', pic: ['icon', 'medal'], tag: '1M' },
  { id: 'lines', group: 'big', name: 'Line Lover', text: 'Clear 1,000 lines in all.', pic: ['icon', 'lines'], tag: '1K', count: (m) => [m.count?.lines || 0, 1000] },

  { id: 'monument', group: 'shop', name: 'Monumental', text: 'Get a Monument crown.', pic: ['icon', 'crown'] },
  { id: 'build', group: 'shop', name: 'Build Master', text: 'Have 4 crowns of one build at once.', pic: ['icon', 'blocksup'] },
  { id: 'bricks', group: 'shop', name: 'Brick by Brick', text: 'Beat the Block King with only Brick crowns.', pic: ['block', 0] },
  { id: 'loaded', group: 'shop', name: 'Loaded', text: 'Have 50 coins at once.', pic: ['icon', 'coin'] },
  { id: 'plans', group: 'shop', name: 'Master Plan', text: 'Get 5 Blockprints in one run.', pic: ['power', 'allup'] },
  { id: 'packrat', group: 'shop', name: 'Pack Rat', text: 'Open 10 packs in one run.', pic: ['pack', 'tiles'] },
  { id: 'powerup', group: 'shop', name: 'Power Up', text: 'Use 3 boosters in one level.', pic: ['booster', 'hammer'] },
  { id: 'heads', group: 'shop', name: 'Heads!', text: 'Win a Coin Flip.', pic: ['booster', 'coinflip'] },
  { id: 'tails', group: 'shop', name: 'Tails…', text: 'Lose a Coin Flip.', pic: ['booster', 'coinflip'] },

  { id: 'crowns50', group: 'book', name: 'Crown Collector', text: 'Find 50 different crowns.', pic: ['icon', 'book'], tag: '50', count: (m) => [found(m), 50] },
  { id: 'crowns100', group: 'book', name: 'Crown Curator', text: 'Find 100 different crowns.', pic: ['icon', 'book'], tag: '100', count: (m) => [found(m), 100] },
  { id: 'bosses', group: 'book', name: 'Boss Collector', text: 'Beat every boss.', pic: ['boss', 'snatcher'], count: (m) => [beaten(m), ALL_BOSSES.length] },
  { id: 'explorer', group: 'book', name: 'Explorer', text: 'Open every map.', pic: ['icon', 'map'], count: (m, open) => [MAPS.filter(open).length, MAPS.length] },
  { id: 'tour', group: 'book', name: 'World Tour', text: 'Beat the Block King on 5 maps.', pic: ['icon', 'finish'], count: (m) => [wonOn(m), 5] },
  { id: 'endless', group: 'book', name: 'Never Stop', text: 'Reach stage 10.', pic: ['icon', 'trophy'], tag: '10' },

  { id: 'green', group: 'tokens', name: 'Green Light', text: 'Win with the Green Token.', pic: ['token', TOKEN.green] },
  { id: 'purple', group: 'tokens', name: 'Purple Reign', text: 'Win with the Purple Token.', pic: ['token', TOKEN.purple] },
  { id: 'gold', group: 'tokens', name: 'Gold Standard', text: 'Win with the Gold Token.', pic: ['token', TOKEN.gold] },
  { id: 'daily', group: 'tokens', name: 'Daily Popper', text: 'Finish a daily run.', pic: ['icon', 'daily'] },
  { id: 'dailywin', group: 'tokens', name: 'Daily Champ', text: 'Beat the Block King in a daily run.', pic: ['icon', 'daily'], tag: '★' },

  { id: 'knock', group: 'secret', name: 'Knock Knock', text: `Win ${levelName(LAST_STAGE, 2)} on Classic with the Gold Token.`, pic: ['icon', 'knock'], hidden: true },
  { id: 'playerone', group: 'secret', name: 'Player One', text: 'Beat him in his own game.', pic: ['icon', 'finish'], hidden: true },
];
export const FEAT = Object.fromEntries(FEATS.map((f) => [f.id, f]));

const ALL_BOSSES = [...BOSSES.map((b) => b.id), FINAL_BOSS.id];
const found = (m) => TILES.filter((t) => m.tiles.includes(t.id)).length;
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

  for (const e of events || []) {
    if (e.t === 'lines') {
      const big = e.pattern === 'quad' || e.pattern === 'megapop';
      earn('firstpop');
      earn('quad', big);
      earn('megapop', e.pattern === 'megapop');
      earn('showoff', e.pattern === 'megapop' && run?.round === 2);
      earn('fever', e.combo >= 5);
      earn('onfire', e.combo >= 10);
      earn('unstoppable', e.combo >= 20);
    } else if (e.t === 'score') {
      meta.count.lines = (meta.count.lines || 0) + (e.lines || 0);
      earn('clear10k', e.gain >= 1e4);
      earn('clear100k', e.gain >= 1e5);
      earn('clear1m', e.gain >= 1e6);
      earn('oneshot', !!run?.level && e.gain >= run.level.goal);
      earn('sweep', !!e.clean);
    } else if (e.t === 'hit' || e.t === 'superpop') {
      earn('goal');
      earn('superpop', e.t === 'superpop');
      earn('clutch', e.spare === 0);
      earn('knock', !!run?.level?.quirks.includes('his') && !run.proto); // the last fight with the Gold Token, not his own game
    } else if (e.t === 'flip') {
      earn(e.heads ? 'heads' : 'tails');
    } else if (e.t === 'booster' && run) {
      // Counted per level: the tally starts again when the level does.
      const t = (run.tally ||= {});
      const at = `${run.stage}-${run.round}`;
      if (t.at !== at) { t.at = at; t.used = 0; }
      t.used++;
      earn('powerup', t.used >= 3);
    } else if (e.t === 'opened' && run) {
      const t = (run.tally ||= {});
      t.packs = (t.packs || 0) + 1;
      earn('packrat', t.packs >= 10);
    }
  }

  if (run) {
    const tiles = run.tiles || [];
    earn('monument', tiles.some((t) => TILE[t.id]?.tier === 3));
    const per = {};
    for (const t of tiles) for (const b of TILE[t.id]?.builds || []) per[b] = (per[b] || 0) + 1;
    earn('build', Object.values(per).some((n) => n >= 4));
    earn('loaded', run.coins >= 50);
    earn('plans', Object.values(run.powers || {}).reduce((sum, n) => sum + n, 0) >= 5);
    if (run.phase === 'victory') {
      earn('bricks', tiles.length > 0 && tiles.every((t) => TILE[t.id]?.tier === 0));
      earn('dailywin', !!run.daily);
    }
    earn('daily', !!run.daily && (run.phase === 'over' || run.phase === 'victory'));
  }

  // What the records show.
  earn('firstpop', meta.best.clear > 0);
  earn('goal', meta.best.stage > 1 || meta.bosses.length > 0);
  earn('boss', meta.bosses.length > 0);
  earn('king', meta.wins > 0);
  earn('quad', meta.lines >= 4);
  earn('megapop', meta.lines >= 5);
  earn('clear10k', meta.best.clear >= 1e4);
  earn('clear100k', meta.best.clear >= 1e5);
  earn('clear1m', meta.best.clear >= 1e6);
  earn('lines', (meta.count.lines || 0) >= 1000);
  earn('crowns50', found(meta) >= 50);
  earn('crowns100', found(meta) >= 100);
  earn('bosses', beaten(meta) === ALL_BOSSES.length);
  earn('explorer', MAPS.every(open));
  earn('tour', wonOn(meta) >= 5);
  earn('endless', meta.best.stage >= 10);
  earn('green', topWin(meta) >= TOKEN.green);
  earn('purple', topWin(meta) >= TOKEN.purple);
  earn('gold', topWin(meta) >= TOKEN.gold);
  earn('daily', Object.keys(meta.daily).length > 0);
  earn('dailywin', Object.values(meta.daily).some((d) => d?.won));
  earn('knock', (meta.story?.won || 0) > 0);
  earn('playerone', !!meta.story?.beaten);
  return got;
}
