// What is kept on the phone: the run in progress, records, unlocks and settings.
import { LAST_STAGE, OPEN_TOKENS, TOKENS } from './content.js';
import { isValidSave } from './engine.js';
import { MAPS } from './maps.js';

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
  token: OPEN_TOKENS,                          // the number of the last token that is open
  won: {},                                     // map -> the hardest token it was won with
  daily: {},                                   // date -> result
  seen: {},                                    // hints already shown
  settings: { sound: true, buzz: true, fast: false, calm: false },
};

// Before there were tokens, difficulties opened one by one, starting with only the first.
const { difficulty = 1, ...saved } = read('meta') || {};
export const meta = {
  ...JSON.parse(JSON.stringify(FRESH)),
  token: Math.max(OPEN_TOKENS, difficulty + 1),
  ...saved,
  best: { ...FRESH.best, ...saved.best },
  settings: { ...FRESH.settings, ...saved.settings },
};
export const saveMeta = () => write('meta', meta);

// ---------------------------------------------------------------- runs. `slot` is 'run' or 'daily'.

export function loadRun(slot) {
  const run = read(slot);
  return isValidSave(run) ? run : null;
}
export const saveRun = (slot, run) => write(slot, run);
export const dropRun = (slot) => erase(slot);

export function eraseAll() {
  for (const key of ['meta', 'run', 'daily']) erase(key);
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
  if (run.round === 2 && run.phase === 'cleared') remember(meta.bosses, run.boss.id);
  meta.best.score = Math.max(meta.best.score, run.stats.score);
  meta.best.clear = Math.max(meta.best.clear, run.stats.best);
  meta.best.stage = Math.max(meta.best.stage, run.stage);
  meta.lines = Math.max(meta.lines, run.stats.mostLines);
  if (run.won && !run.countedWin) {
    run.countedWin = true;
    meta.wins++;
    const map = run.map || 'classic';            // a run from before there were maps has none
    meta.won[map] = Math.max(meta.won[map] || 0, run.difficulty);
    if (run.difficulty === meta.token && meta.token < TOKENS.length) run.opened = ++meta.token;
  }
  saveMeta();
  return MAPS.filter((m) => isOpen(m) && !before.includes(m));
}

// ---------------------------------------------------------------- the daily run

export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function finishDaily(run) {
  meta.daily = { [run.daily]: { stage: run.stage, round: run.round, won: run.won, best: run.stats.best } };
  saveMeta();
}

/** A result to paste into a chat: one square per stage. */
export function dailyText(date, result) {
  const full = result.won ? LAST_STAGE : result.stage - 1;
  const row = Array.from({ length: LAST_STAGE }, (_, i) => (i < full ? '\u{1F7E9}' : i === full ? '\u{1F7E5}' : '⬛')).join('');
  return `Popcade daily ${date}\n${row}\nBest pop: ${result.best.toLocaleString('en-US')}`;
}
