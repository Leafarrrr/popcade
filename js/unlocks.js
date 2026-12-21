// Crowns you have to earn. Some crowns start locked, and each one opens after a deed that has to do
// with what it does. Every boss leaves a crown of its own too (tiles.js, `boss`), which opens the first
// time that boss is beaten. A locked crown never turns up in a run: newRun gets the list (run.locked).
// Nothing here draws: the screens show it.
import { TILE, TILES } from './tiles.js';

/** The deed that opens each locked crown that isn't a boss's. */
export const DEEDS = {
  // Monuments
  slinky: 'Reach a 10 combo.',
  volcano: 'Pop 5 lines at once.',
  safetynet: 'Clear lines with the board 85% full.',
  unicorn: 'Clear all five colors at once.',
  chest: 'Clear 5 squares with effects at once.',
  timemachine: 'Reach a goal on your very last tray.',
  encyclopedia: 'Get a pattern to level 5.',
  moneytree: 'Hold 30 coins at once.',
  // Towers
  kaleido: 'Clear 2 rows and 2 columns at once.',
  slingshot: 'Clear lines right after 4 misses in a row.',
  colorbomb: 'Clear 2 lines of one color at once.',
  mousetrap: 'Clear lines with a 1-square block.',
  earthquake: 'Pop 3 lines at once with a block of 5 squares or more.',
  bracelet: 'Clear 3 different effects at once.',
  copier: 'Use the same booster twice in one level.',
  racecar: 'Reach a goal with 5 trays to spare.',
  popcorn: 'Clear the same pattern 3 times in a row. Singles don\u2019t count.',
  compass: 'Clear 2 edge rows or columns at once.',
  wrecker: 'Clear lines with a Slab, the 3 by 3 block.',
  avalanche: 'Pop 3 lines at once and leave the board half full.',
  // Stacks
  swiss: 'Have crowns of 5 different builds at once.',
  duster: 'Clear the whole board.',
};

/** True once this boss has been beaten. 'demo' is him, beaten in his own fight; 'proto', him in his own game. */
const beat = (meta, boss) => (boss === 'demo' ? (meta.story?.won || 0) > 0 : boss === 'proto' ? !!meta.story?.beaten : meta.bosses.includes(boss));

/**
 * Room in the save: `freed` lists the crowns opened by a deed, and the boss crowns already shown as opened.
 * The first time, the crowns of bosses beaten before there were boss crowns open quietly, with no banner.
 */
export function ready(meta) {
  meta.freed ||= [];
  if (!meta.bossCrowns) {
    meta.bossCrowns = true;
    for (const t of TILES) if (t.boss && beat(meta, t.boss) && !meta.freed.includes(t.id)) meta.freed.push(t.id);
  }
  return meta;
}

/** True while this crown is locked for this player. */
export function isLocked(meta, id) {
  const t = TILE[id];
  if (!t) return false;
  if (t.boss) return !beat(meta, t.boss);
  return id in DEEDS && !(meta.freed || []).includes(id);
}

/** Every crown still locked for this player, for a new run. */
export const lockedIds = (meta) => TILES.filter((t) => isLocked(meta, t.id)).map((t) => t.id);

/** What opens a locked crown, in words. A hidden boss says nothing until it is beaten. */
export function lockText(id, bossName) {
  const t = TILE[id];
  if (t.boss) return t.hidden ? 'Beat ??? to open it.' : `Beat ${bossName(t.boss)} to open it.`;
  return DEEDS[id] || '';
}

/**
 * Opens what a run and the records call for. `events`: what the last move returned. Changes `meta` (and
 * the run's own tally), and returns the crowns opened just now. A run from the test panel opens none by
 * a deed; boss crowns follow the records, which a test run leaves alone.
 */
export function check(meta, run = null, events = []) {
  ready(meta);
  const got = [];
  const open = (id, yes = true) => {
    if (!yes || meta.freed.includes(id)) return;
    meta.freed.push(id);
    got.push(id);
  };
  const deed = (id, yes = true) => { if (!run?.test && id in DEEDS) open(id, yes); };

  for (const e of events || []) {
    if (e.t === 'lines') {
      deed('slinky', e.combo >= 10);
      deed('kaleido', e.rows.length >= 2 && e.cols.length >= 2);
    } else if (e.t === 'score') {
      deed('volcano', e.lines >= 5);
      deed('duster', !!e.clean);
      const d = e.deed;
      if (!d) continue;
      deed('safetynet', d.full >= 0.85);
      deed('unicorn', d.colors >= 5);
      deed('chest', d.effects >= 5);
      deed('slingshot', d.misses >= 4);
      deed('colorbomb', d.mono >= 2);
      deed('mousetrap', d.size === 1);
      deed('earthquake', d.size >= 5 && e.lines >= 3);
      deed('bracelet', d.kinds >= 3);
      deed('compass', d.edge >= 2);
      deed('wrecker', d.size >= 9);
      deed('avalanche', e.lines >= 3 && d.left >= 0.5);
    } else if (e.t === 'hit' || e.t === 'superpop') {
      deed('timemachine', e.spare === 0);
      deed('racecar', e.spare >= 5);
    } else if (e.t === 'booster' && run) {
      // Counted per level: the list starts again when the level does.
      const t = (run.tally ||= {});
      const at = `${run.stage}-${run.round}`;
      if (t.lockAt !== at) { t.lockAt = at; t.ids = []; }
      deed('copier', t.ids.includes(e.id));
      t.ids.push(e.id);
    }
  }

  if (run) {
    deed('moneytree', run.coins >= 30);
    deed('encyclopedia', Math.max(...Object.values(run.patterns)) >= 5);
    const s = run.level?.streak;
    deed('popcorn', !!s && s.id !== 'single' && s.n >= 3);
    deed('swiss', new Set(run.tiles.flatMap((t) => TILE[t.id]?.builds || [])).size >= 5);
  }
  for (const t of TILES) if (t.boss && beat(meta, t.boss)) open(t.id);
  return got;
}
