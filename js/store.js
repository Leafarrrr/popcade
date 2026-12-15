// What is kept on the phone: the run in progress, records, unlocks and settings.
import { LAST_DAY, WORKSHOPS } from './content.js';
import { isValidSave } from './engine.js';

const PREFIX = 'overkiln.';
const memory = {};   // used when storage is blocked, for example in a private window

function read(key) {
  try {
    const text = localStorage.getItem(PREFIX + key);
    return text ? JSON.parse(text) : null;
  } catch {
    return memory[key] ?? null;
  }
}
function write(key, value) {
  memory[key] = value;
  try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch { /* keep the copy in memory */ }
}
function erase(key) {
  delete memory[key];
  try { localStorage.removeItem(PREFIX + key); } catch { /* nothing to do */ }
}

const FRESH = {
  tools: [],                                   // every tool ever owned, for the tile wall
  best: { heat: 0, clear: 0, day: 0 },
  runs: 0,
  wins: 0,
  lines: 0,                                    // most lines cleared at once
  year: 1,                                     // hardest year unlocked
  daily: {},                                   // date -> result
  seen: {},                                    // hints already shown
  settings: { sound: true, buzz: true, fast: false, calm: false },
};

const saved = read('meta') || {};
export const meta = {
  ...structuredClone(FRESH),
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

export function isOpen(workshop) {
  const need = workshop.unlock;
  if (!need) return true;
  if (need.key === 'day') return meta.best.day >= need.at;
  return meta[need.key] >= need.at;
}

/** Updates records from the run. Returns the workshops this opened. */
export function record(run) {
  const before = WORKSHOPS.filter(isOpen);
  for (const tool of run.tools) if (!meta.tools.includes(tool.id)) meta.tools.push(tool.id);
  meta.best.heat = Math.max(meta.best.heat, run.stats.heat);
  meta.best.clear = Math.max(meta.best.clear, run.stats.best);
  meta.best.day = Math.max(meta.best.day, run.day);
  meta.lines = Math.max(meta.lines, run.stats.mostLines);
  if (run.won && !run.countedWin) {
    run.countedWin = true;
    meta.wins++;
    if (run.year === meta.year && meta.year < 5) meta.year++;
  }
  saveMeta();
  return WORKSHOPS.filter((w) => isOpen(w) && !before.includes(w));
}

// ---------------------------------------------------------------- the daily run

export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function finishDaily(run) {
  const firings = (run.day - 1) * 3 + run.slot + (run.won ? 1 : 0);
  meta.daily = { [run.daily]: { day: run.day, slot: run.slot, won: run.won, best: run.stats.best, firings } };
  saveMeta();
}

export function dailyText(date, result) {
  const full = result.won ? LAST_DAY : result.day - 1;
  const row = Array.from({ length: LAST_DAY }, (_, i) => (i < full ? '\u{1F7E7}' : i === full ? '\u{1F7E5}' : '⬛')).join('');
  return `Overkiln daily ${date}\n${row}\nBest clear ${result.best.toLocaleString('en-US')}°`;
}
