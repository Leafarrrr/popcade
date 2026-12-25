// Crowns you have to earn. Some crowns start locked, and each one opens after a deed that has to do
// with what it does. Every boss leaves a crown of its own too (crowns.js, `boss`), which opens the first
// time that boss is beaten. A locked crown never turns up in a run: newRun gets the list (run.locked).
// Nothing here draws: the screens show it.
import * as G from './rules.js';

/** The deed that opens each locked crown that isn't a boss's. */
export const DEEDS = {
  // Monuments: most players open these three in their first run or two, so what bosses leave behind is soon varied
  slinky: 'Get your combo to [x:×3].',
  safetynet: 'Pop a line with the board [k:80% full].',
  colorbomb: 'Pop [k:12 squares] of one color at once.',
  // and this one in one run out of five
  volcano: 'Pop [k:4 lines] at once.',
  // Towers
  kaleido: 'Pop [k:3 lines] at once, rows and columns together.',
  steamroller: 'Crush [k:4 stones] with one block.',
  record: 'Win a fight with the board [k:60% full].',
  lunchbox: 'Beat a boss [k:without a swap].',
  buzzer: 'Beat a boss with the [k:last block] of a tray.',
  // Stacks
  teddy: 'Win a fight on your [k:last heart].',
};

/** True once this boss has been beaten. 'demo' is him, beaten in his own fight; 'proto', him in his own game. */
const beat = (meta, boss) => (boss === 'demo' ? (meta.story?.won || 0) > 0 : boss === 'proto' ? !!meta.story?.beaten : meta.bosses.includes(boss));

/**
 * Room in the save: `freed` lists the crowns opened by a deed, and the boss crowns already shown as opened.
 * The first time, the crowns of bosses beaten before there were boss crowns open quietly, with no banner. And what a
 * player from before the new rules could already get stays open.
 */
export function ready(meta) {
  meta.freed ||= [];
  if (!meta.bossCrowns) {
    meta.bossCrowns = true;
    for (const d of G.LIST) if (d.boss && beat(meta, d.boss) && !meta.freed.includes(d.id)) meta.freed.push(d.id);
  }
  return meta;
}

/** True while this crown is locked for this player. */
export function isLocked(meta, id) {
  const d = G.CROWNS[id];
  if (!d || (meta.freed || []).includes(id)) return false;
  return d.boss ? !beat(meta, d.boss) : id in DEEDS;
}

/** Every crown still locked for this player, for a new run. */
export const lockedIds = (meta) => G.LIST.filter((d) => isLocked(meta, d.id)).map((d) => d.id);

/** What opens a locked crown, in words. A hidden boss says nothing until it is beaten. */
export function lockText(id) {
  const d = G.CROWNS[id];
  if (d.boss) return d.hidden ? 'Beat [k:???] to open it.' : `Beat [k:${G.FIGHTS[d.boss].name}] to open it.`;
  return DEEDS[id] || '';
}

/**
 * Opens what a run and the records call for. `events`: what the last move returned. Changes `meta`, and returns the
 * crowns opened just now. A run from the test panel opens none by a deed; boss crowns follow the records, which a
 * test run leaves alone.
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

  const beaten = !!run?.fight && !!G.FIGHTS[run.fight.id].boss && (events || []).some((e) => e.t === 'won');
  for (const e of events || []) {
    if (e.t === 'pop') {
      deed('slinky', G.timesOf(run, e.combo) >= 3);
      deed('volcano', e.n >= 4);
      deed('safetynet', e.full >= 0.8);
      deed('colorbomb', e.top >= 12);
      deed('kaleido', e.rows.length > 0 && e.cols.length > 0 && e.rows.length + e.cols.length >= 3);
      deed('buzzer', !!e.how.last && beaten);
    } else if (e.t === 'place') {
      deed('steamroller', e.crushed.length >= 4);
    } else if (e.t === 'won') {
      const { fight } = run;
      deed('record', fight.board.filter(Boolean).length + e.stones.length >= 0.6 * G.mapOf(run).cells.length);
      deed('lunchbox', beaten && !fight.used);
      deed('teddy', e.hearts - (e.healed ? 1 : 0) === 1);
    }
  }
  for (const d of G.LIST) if (d.boss && beat(meta, d.boss)) open(d.id);
  return got;
}
