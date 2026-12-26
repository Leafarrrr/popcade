// What is kept on the phone: the runs in progress, records, unlocks and settings.
import { BOOSTER, CROWNS, FIGHTS, LAST, MAP, MAPS, POWER, mapOf, mend, openTo, reachOf, stageAt } from './rules.js';

const PREFIX = 'popcade.';
const memory = {};   // holds what could not be saved, for example in a private window

function read(key) {
  if (key in memory) return memory[key];
  try { return JSON.parse(localStorage.getItem(PREFIX + key)); } catch { return null; }
}
function write(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
    delete memory[key];
  } catch { memory[key] = value; }
}
function erase(key) {
  delete memory[key];
  try { localStorage.removeItem(PREFIX + key); } catch { /* nothing to do */ }
}

const FRESH = {
  rules: 3,                                    // the rules these records are from: the ones of 3.0
  tiles: [],                                   // every crown ever owned, for the sticker book
  bosses: [],                                  // every boss ever beaten, also for the book
  best: { pop: 0, stage: 0 },                  // the biggest pop, and the stage reached
  runs: 0,
  wins: 0,
  lines: 0,                                    // most lines popped at once
  won: {},                                     // map -> the hardest token it was won with, which opens the next
  daily: {},                                   // date -> result
  known: {},                                   // hints that have been read
  met: [],                                     // the bosses of the last runs, so that a new one brings others
  feats: {},                                   // achievement -> the date it was earned
  fresh: [],                                   // achievements not looked at yet
  freed: [],                                   // locked crowns opened, by a deed or by beating their boss (unlocks.js)
  tokens: 5,                                   // how many tokens every map has: 8 before 2.12, when `won` counted out of 8
  count: {},                                   // totals across runs, such as lines popped
  // Volume and shake in percent, speed as how many times faster everything plays.
  settings: { volume: 80, music: 70, shake: 100, speed: 1, calm: false, buzz: true, symbols: false },
};
export const SPEEDS = [1, 1.5, 2, 3];

// Version 2.0 had difficulties instead of tokens. Version 2.1 kept one row of tokens for all the maps, with the
// first three open from the start. Now every map has a row of its own. Tokens past those three that no map's
// wins explain were opened in 2.0, which only had the classic board, so that is where they stay open.
const stored = read('meta');
const { difficulty = 1, token = Math.max(3, difficulty + 1), ...saved } = stored || {};
// Music came in 2.9. Someone who had turned the sound all the way down gets no music either.
if (saved.settings && !('music' in saved.settings) && (saved.settings.sound === false || Number(saved.settings.volume) === 0)) saved.settings.music = 0;
export const meta = {
  ...JSON.parse(JSON.stringify(FRESH)),
  ...saved,
  best: { ...FRESH.best, ...saved.best },
  settings: { ...FRESH.settings, ...saved.settings },
};
if (token > 3 && Math.max(0, ...Object.values(meta.won)) < token - 1) meta.won.classic = token - 1;
// Before 2.12 every map had 8 tokens: White, Blue, Green, Red, Purple, Orange, Black and Gold. Now it has the White,
// Green, Purple, Black and Gold, each as hard as it was. A win counts as the hardest of them at or below it, so no map
// shuts a token it had open, and the token chosen last becomes the one the win before it opens now.
if (stored && saved.tokens !== 5) {
  const fromEight = (n) => [0, 1, 1, 2, 2, 3, 3, 4, 5][Math.max(0, Math.min(8, Math.floor(Number(n) || 0)))];
  for (const map of Object.keys(meta.won)) meta.won[map] = fromEight(meta.won[map]);
  if (meta.last?.difficulty) meta.last.difficulty = openTo(fromEight(meta.last.difficulty - 1));
  meta.tokens = 5;
}
// Before 2.3 sound was on or off, and scoring normal or fast.
{
  const s = meta.settings;
  if ('sound' in s) { if (s.sound === false) s.volume = 0; delete s.sound; }
  if ('fast' in s) { if (s.fast) s.speed = 2; delete s.fast; }
  s.volume = Math.max(0, Math.min(100, Math.round(Number(s.volume) / 10) * 10 || 0));
  s.music = Math.max(0, Math.min(100, Math.round(Number(s.music) / 10) * 10 || 0));
  s.shake = Math.max(0, Math.min(100, Math.round(Number(s.shake) / 10) * 10 || 0));
  if (!SPEEDS.includes(s.speed)) s.speed = 1;
}
// 3.0 came with new rules: runs of 3 stages instead of 6, and points on another scale. Every map that was open, every
// token, crown and achievement stays. A run from before can't go on, and only the biggest pop starts again.
/** What somebody who has played before should hear once: 'run' when a run of theirs can't go on, or else 'new'. */
export let returned = '';
if (stored && saved.rules !== 3) {
  if (meta.runs > 0) {
    returned = ['run', 'daily'].some((slot) => { const run = read(slot); return run && run.v < 6; }) ? 'run' : 'new';
    meta.returned = returned;
  }
  const { stage = 0, clear = 0 } = saved.best || {};
  meta.best = { pop: 0, stage: stage >= 5 ? 3 : stage >= 4 ? 2 : stage ? 1 : 0, old: { stage, clear } };
  meta.daily = {};
  // These crowns were never locked before (the last two belong to bosses now), so they stay open for whoever has played.
  if (meta.runs > 0) meta.freed = [...new Set([...meta.freed, 'steamroller', 'record', 'lunchbox', 'buzzer', 'teddy', 'bulldozer', 'claw'])];
  meta.rules = 3;
  for (const slot of ['run', 'daily', 'test']) if (read(slot)?.v < 6) erase(slot);
  write('meta', meta);
}
returned = meta.returned || '';
export const saveMeta = () => write('meta', meta);

/** The hardest token that can be played on this map. */
export const topToken = (map) => openTo(meta.won[map]);

// ---------------------------------------------------------------- runs. `slot` is 'run', 'daily' or 'test'.

/** Is this a run of these rules, with nothing in it that isn't there any more? */
const isRun = (run) => run?.v === 6 && !!MAP[run.map] && run.fights?.length > 0 && run.fights.every(({ id }) => FIGHTS[id])
  && run.crowns.every(({ id }) => CROWNS[id]) && run.boosters.every((id) => BOOSTER[id]) && Object.keys(run.powers).every((id) => POWER[id]);

export function loadRun(slot) {
  const run = read(slot);
  return isRun(run) ? mend(run) : null;
}
export const saveRun = (slot, run) => write(slot, run);
export const dropRun = (slot) => erase(slot);

export function eraseAll() {
  for (const key of ['meta', 'run', 'daily', 'test']) erase(key);
}

// ---------------------------------------------------------------- unlocks and records

/** What a map waits for: `most` lines at once, a `stage`, or a number of `wins`. */
const REACHED = { most: () => meta.lines, stage: () => meta.best.stage, wins: () => meta.wins };
export const isOpen = ({ unlock }) => !unlock || REACHED[unlock.key]() >= unlock.at;

const remember = (list, id) => { if (!list.includes(id)) list.push(id); };
/** The last fight of a run has been won. */
export const hasWon = (run) => run.fight?.phase === 'won' && run.n + 1 >= run.fights.length;

/** Updates records from the run. Returns the maps this opened. */
export function record(run) {
  const before = MAPS.filter(isOpen);
  const { proto } = mapOf(run);
  const { id, as } = run.fights[run.n];
  const beaten = run.fight?.phase === 'won';
  for (const me of run.crowns) remember(meta.tiles, me.id);
  // His game is one fight against him: it reaches no stage and beats no champion.
  if (beaten && FIGHTS[id].boss && !proto && (as || id) !== LAST) remember(meta.bosses, as || id);
  meta.best.pop = Math.max(meta.best.pop, run.stats.best);
  if (!proto) meta.best.stage = Math.max(meta.best.stage, stageAt(run.fights[Math.min(run.n + (beaten ? 1 : 0), run.fights.length - 1)].at));
  meta.lines = Math.max(meta.lines, run.stats.most);
  if (hasWon(run) && !run.won) {
    run.won = true;
    if (!proto) {
      meta.wins++;
      const top = topToken(run.map);
      meta.won[run.map] = Math.max(meta.won[run.map] || 0, run.token || 1);
      if (topToken(run.map) > top) run.opened = topToken(run.map);
    }
  }
  saveMeta();
  const opened = MAPS.filter((m) => isOpen(m) && !before.includes(m));
  // The end of the run shows what it opened.
  if (opened.length) run.unlocked = [...(run.unlocked || []), ...opened.map((m) => m.id)];
  return opened;
}
/** The bosses of a run that has just begun. The next one brings others. */
export function meet(run) {
  meta.met = [...run.fights.map(({ id, as }) => as || id).filter((id) => FIGHTS[id].boss), ...meta.met].slice(0, 12);
}

// ---------------------------------------------------------------- the daily run

export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** What a finished daily keeps: enough to draw its picture again later, to share (js/card.js). */
export function dailyResult(run) {
  const { stats: s, before = {} } = run;
  const { id, as, at } = run.fights[run.n];
  const { score, goal } = run.fight ? reachOf(run) : { score: 0, goal: 0 };
  return {
    at, foe: as || id, won: !!run.won, best: s.best, map: run.map, score, goal, lines: s.lines, sweeps: s.sweeps,
    record: s.best > 0 && before.pop > 0 && s.best > before.pop,
  };
}

export function finishDaily(run) {
  meta.daily = { [run.daily]: dailyResult(run) };
  saveMeta();
}

/** The end of a link that opens a daily somebody sends: which day it is of, and how far they got. */
export const dailyLink = (date, { won, at }) => `?daily=${date}&to=${won ? 'end' : at}`;
/** What such a link says: { date, at, won }. Null for every other address. */
export function sentDaily(search) {
  const ask = new URLSearchParams(search);
  const [date, to] = [ask.get('daily') || '', ask.get('to') || ''];
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || !/^(\d{1,2}-[123]|end)$/.test(to)) return null;
  return { date, at: to, won: to === 'end' };
}
/** Who got further in a daily: 1 is `a`, -1 is `b`, and 0 is a draw. */
export function further(a, b) {
  const far = ({ won, at }) => (won ? 999 : at.split('-').reduce((n, x) => n * 3 + Number(x), 0));
  return Math.sign(far(a) - far(b));
}
