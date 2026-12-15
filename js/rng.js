// Seeded random numbers. A run stores the state of each stream, so a saved run
// carries on exactly where it stopped and a daily seed is the same for everyone.

export function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  return h >>> 0;
}

/** Next number in [0, 1) from one named stream. */
export function roll(run, stream) {
  const a = (run.rng[stream] + 0x6d2b79f5) | 0;
  run.rng[stream] = a;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const rollInt = (run, stream, n) => Math.floor(roll(run, stream) * n);

export const pick = (run, stream, list) => list[rollInt(run, stream, list.length)];

export function shuffle(run, stream, list) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = rollInt(run, stream, i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Pick from [{ w: weight, ... }]. */
export function pickWeighted(run, stream, list) {
  const total = list.reduce((sum, x) => sum + x.w, 0);
  let n = roll(run, stream) * total;
  for (const x of list) {
    n -= x.w;
    if (n < 0) return x;
  }
  return list[list.length - 1];
}

const SEED_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function randomSeed() {
  let s = '';
  for (let i = 0; i < 7; i++) s += SEED_CHARS[Math.floor(Math.random() * SEED_CHARS.length)];
  return s;
}
