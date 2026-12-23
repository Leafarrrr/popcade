// What is kept on the phone: the run in progress, records, unlocks and settings.
import { fromEight, openTo } from './content.js';
import { easeFight, fitCrowns, fitRun, fitTrays, isValidSave } from './engine.js';
import { MAP, MAPS } from './maps.js';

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
  tiles: [],                                   // every tile ever owned, for the sticker book
  bosses: [],                                  // every boss ever beaten, also for the book
  best: { score: 0, clear: 0, stage: 0 },
  runs: 0,
  wins: 0,
  lines: 0,                                    // most lines cleared at once
  won: {},                                     // map -> the hardest token it was won with, which opens the next
  daily: {},                                   // date -> result
  seen: {},                                    // hints already shown
  feats: {},                                   // achievement -> the date it was earned
  fresh: [],                                   // achievements not looked at yet
  freed: [],                                   // locked crowns opened, by a deed or by beating their boss (unlocks.js)
  tokens: 5,                                   // how many tokens every map has: 8 before 2.12, when `won` counted out of 8
  count: {},                                   // totals across runs, such as lines cleared
  // Volume and shake in percent, speed as how many times faster scoring plays.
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
  for (const map of Object.keys(meta.won)) meta.won[map] = fromEight(meta.won[map]);
  if (meta.last?.difficulty) meta.last.difficulty = nextOfEight(meta.last.difficulty);
  meta.tokens = 5;
  write('meta', meta);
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
export const saveMeta = () => write('meta', meta);

/** A token from the time of 8 tokens that opened after a win with the one before it: the token that win opens now. */
function nextOfEight(n) { return openTo(fromEight(n - 1)); }

/** The hardest token that can be played on this map. */
export const topToken = (map) => openTo(meta.won[map]);

// ---------------------------------------------------------------- runs. `slot` is 'run', 'daily' or 'test'.

export function loadRun(slot) {
  const run = read(slot);
  // A run saved before 2.12 counts its token out of 8: it goes on with the hardest of the 5 at or below it. The
  // token a won run opened is the one that win opens now.
  if (run?.v === 3) {
    run.difficulty = Math.max(1, fromEight(run.difficulty));
    if (run.opened) run.opened = nextOfEight(run.opened);
    run.v = 4;
  }
  // Before 2.15 the last fights had far bigger goals and less time.
  if (run?.v === 4) {
    easeFight(run);
    run.v = 5;
  }
  if (!isValidSave(run)) return null;
  // Bullseye and Smiley were taken out in 2.7.1. Both were 8 by 8, so a run on one goes on, on the Classic board.
  if (!MAP[run.map]) run.map = 'classic';
  // Before 2.13 runs were 7 stages long, and crowns that grow for good had no cap. Before 2.14 the last fight's trays
  // never ran out.
  const fits = [fitRun(run), fitTrays(run), fitCrowns(run)];
  if (fits.some(Boolean)) write(slot, run);
  return run;
}
export const saveRun = (slot, run) => write(slot, run);
export const dropRun = (slot) => erase(slot);

export function eraseAll() {
  for (const key of ['meta', 'run', 'daily', 'test']) erase(key);
}

// ---------------------------------------------------------------- unlocks and records

export function isOpen(map) {
  const need = map.unlock;
  if (!need) return true;
  if (need.key === 'stage') return meta.best.stage >= need.at;
  return meta[need.key] >= need.at;
}

const remember = (list, id) => { if (!list.includes(id)) list.push(id); };

/** Updates records from the run. Returns the maps this opened. */
export function record(run) {
  const before = MAPS.filter(isOpen);
  for (const tile of run.tiles) remember(meta.tiles, tile.id);
  // His game starts at its last fight, against him: it reaches no stage and beats no champion.
  if (run.round === 2 && run.phase === 'cleared' && !run.proto) remember(meta.bosses, run.boss.id);
  meta.best.score = Math.max(meta.best.score, run.stats.score);
  meta.best.clear = Math.max(meta.best.clear, run.stats.best);
  if (!run.proto) meta.best.stage = Math.max(meta.best.stage, run.stage);
  meta.lines = Math.max(meta.lines, run.stats.mostLines);
  if (run.won && !run.countedWin) {
    run.countedWin = true;
    meta.wins++;
    const map = run.map || 'classic';            // a run from before there were maps has none
    const top = topToken(map);
    meta.won[map] = Math.max(meta.won[map] || 0, run.difficulty);
    if (topToken(map) > top) run.opened = topToken(map);
  }
  saveMeta();
  const opened = MAPS.filter((m) => isOpen(m) && !before.includes(m));
  // The end of the run shows what it opened.
  if (opened.length) run.unlocked = [...(run.unlocked || []), ...opened.map((m) => m.id)];
  return opened;
}

// ---------------------------------------------------------------- the daily run

export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** What a finished daily keeps: enough to draw its picture again later, to share (js/card.js). */
export function dailyResult(run) {
  const { stats: s, before = {} } = run;
  const { score, goal } = run.level || { score: s.score, goal: s.score };
  return {
    stage: run.stage, round: run.round, won: !!run.won, best: s.best,
    map: run.map, score, goal, lines: s.lines, sweeps: s.sweeps || 0, clock: !!run.level?.clock,
    record: s.best > 0 && before.clear > 0 && s.best > before.clear,
  };
}

export function finishDaily(run) {
  meta.daily = { [run.daily]: dailyResult(run) };
  saveMeta();
}
