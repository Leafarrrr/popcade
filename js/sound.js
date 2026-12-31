// All sound is made on the spot with Web Audio, so there is nothing to download.
// The kit: bubble pops, a toy xylophone, a soft kick and a clap.

let ctx = null;
let out = null;
let mix = null;   // everything that plays goes through here: the effects (after their volume), and the music
let noise = null;
let enabled = true;
let volume = 0.8;
let tunes = false; // music is wanted, even with the effects silent

function start() {
  if (ctx || !(enabled || tunes)) return;
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  try {
    // Mix with the player's own music and respect the silent switch on iPhone.
    if (navigator.audioSession) navigator.audioSession.type = 'ambient';
  } catch { /* not supported */ }
  ctx = new Audio();
  const squash = ctx.createDynamicsCompressor();
  squash.threshold.value = -15;
  squash.ratio.value = 5;
  squash.attack.value = 0.003;
  squash.release.value = 0.14;
  out = ctx.createGain();
  out.gain.value = volume;
  out.connect(squash).connect(ctx.destination);
  mix = squash;
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
}

function shape(gain, at, attack, peak, decay) {
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
}

function tone({ f, to, type = 'sine', wait = 0, attack = 0.003, decay = 0.15, v = 0.2, glide }) {
  if (!ctx || !enabled) return;
  const at = ctx.currentTime + wait;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(f, at);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, at + (glide || attack + decay));
  shape(gain, at, attack, v, decay);
  osc.connect(gain).connect(out);
  osc.start(at);
  osc.stop(at + attack + decay + 0.02);
}

function hiss({ f = 1000, to, q = 1, type = 'bandpass', wait = 0, attack = 0.002, decay = 0.1, v = 0.2 }) {
  if (!ctx || !enabled) return;
  const at = ctx.currentTime + wait;
  const src = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  src.buffer = noise;
  src.loop = true;
  filter.type = type;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(f, at);
  if (to) filter.frequency.exponentialRampToValueAtTime(to, at + attack + decay);
  shape(gain, at, attack, v, decay);
  src.connect(filter).connect(gain).connect(out);
  src.start(at, Math.random());
  src.stop(at + attack + decay + 0.02);
}

// A five-note scale: any run of notes sounds fine together.
const SCALE = [0, 2, 4, 7, 9];
const note = (n, base = 523.25) => base * 2 ** ((Math.floor(n / 5) * 12 + SCALE[((n % 5) + 5) % 5]) / 12);
/** Climbs with each square, then trills near the top instead of rising out of hearing. */
const climb = (n) => (n < 12 ? n : 7 + ((n - 7) % 5));

/** A bubble popping: the pitch jumps up in a blink. */
const bloop = (f, { wait = 0, v = 0.2, decay = 0.07 } = {}) => { tone({ f: f * 0.55, to: f * 1.25, glide: 0.035, wait, decay, v }); hiss({ f: 4200, q: 1.5, wait, decay: 0.014, v: v * 0.45 }); };
/** One bar of a toy xylophone. */
const bell = (f, { wait = 0, v = 0.15, decay = 0.28 } = {}) => { tone({ f, wait, decay, v }); tone({ f: f * 3.98, wait, decay: decay * 0.28, v: v * 0.3 }); tone({ f: Math.min(f * 9.1, 16000), wait, decay: 0.03, v: v * 0.12 }); }; // the click stays where speakers can play it
const kick = (v = 0.5, wait = 0) => tone({ f: 190, to: 46, glide: 0.09, wait, decay: 0.2, v });
const clap = (v = 0.3, wait = 0) => { for (const d of [0, 0.012, 0.026]) hiss({ f: 1500, q: 0.9, wait: wait + d, decay: 0.07, v }); };
const chord = (notes, { wait = 0, v = 0.09, decay = 0.5, gap = 0, base = 523.25 } = {}) => notes.forEach((n, i) => bell(note(n, base), { wait: wait + i * gap, v, decay }));

export const sound = {
  /** Browsers only allow sound after a touch. Call this from one. */
  unlock() {
    start();
    if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
  },
  get on() { return enabled; },
  /** From 0 (silent) to 1 (loudest). Sound itself starts with the next touch. */
  setVolume(v) {
    volume = v;
    enabled = v > 0;
    if (out) out.gain.setTargetAtTime(v, ctx.currentTime, 0.015);
  },
  sleep() { if (ctx) ctx.suspend().catch(() => {}); },
  wake() { if (ctx && (enabled || tunes)) ctx.resume().catch(() => {}); },

  tap() { bloop(760, { v: 0.16 }); },
  pick() { bloop(620, { v: 0.2 }); tone({ f: 500, to: 900, decay: 0.07, v: 0.07, type: 'triangle' }); },
  back() { tone({ f: 520, to: 300, decay: 0.1, v: 0.12, type: 'triangle' }); },
  /** The held block snaps to a line it would finish. */
  tease(lines) { for (let i = 0; i < Math.min(lines, 4); i++) bell(note(5 + i * 2), { wait: i * 0.035, v: 0.05, decay: 0.12 }); },
  place(size = 3) {
    kick(0.34 + size * 0.02);
    hiss({ f: 2100, q: 1.6, decay: 0.03, v: 0.28 });
    bloop(300 - size * 12, { v: 0.2, wait: 0.012 });
  },
  lines(n) {
    kick(0.5); clap(0.1 + n * 0.05);
    hiss({ f: 600, to: 5200, q: 0.8, attack: 0.03, decay: 0.2, v: 0.12 });
    chord([0, 2, 4, 5, 7].slice(0, Math.min(5, n + 1)), { v: 0.08, decay: 0.45, base: 261.6 });
  },
  /** `lift`: in a combo fever every pop sits a step higher. */
  square(step, lift = 0) { const f = note(climb(step) + lift); bloop(f, { v: 0.15 }); bell(f, { v: 0.085, decay: 0.16 }); },
  tile(kind, step) {
    if (kind === 'times') { kick(0.28); bell(note(step + 3), { v: 0.14 }); bell(note(step + 5), { wait: 0.055, v: 0.14, decay: 0.34 }); hiss({ f: 1800, to: 6400, q: 0.8, attack: 0.03, decay: 0.14, v: 0.06 }); } else if (kind === 'coin') this.coin();
    else if (kind === 'points') { bell(note(step), { v: 0.15 }); bloop(note(step, 261.6), { v: 0.1 }); } else { bell(note(step + 2), { v: 0.14 }); tone({ f: note(step + 2, 261.6), decay: 0.12, v: 0.06, type: 'square' }); }
  },
  /** Points land in the bar. power: the share of it they fill. */
  slam(power = 1) {
    const p = Math.min(1, power);
    kick(0.6 + p * 0.3); clap(0.24 + p * 0.2);
    hiss({ type: 'lowpass', f: 900 + p * 2600, to: 200, q: 0.4, decay: 0.2 + p * 0.35, v: 0.2 + p * 0.2 });
    chord([0, 2, 4, 5, 7, 9].slice(0, 3 + Math.round(p * 3)), { v: 0.09, gap: 0.018, decay: 0.5 });
  },
  count(step) { bell(note(5 + (step % 5)), { v: 0.045, decay: 0.07 }); },
  fly() { hiss({ f: 900, to: 4200, q: 1, attack: 0.08, decay: 0.16, v: 0.1 }); },
  allClear() { chord([0, 2, 4, 5, 7, 9, 10, 12], { v: 0.1, gap: 0.05, decay: 0.6 }); clap(0.3); clap(0.3, 0.2); kick(0.6); },
  goal() {
    [[0, 0], [0.11, 2], [0.22, 4], [0.33, 5], [0.5, 4], [0.61, 7]].forEach(([wait, n]) => { bell(note(n), { wait, v: 0.15, decay: 0.4 }); tone({ f: note(n, 261.6), wait, decay: 0.16, v: 0.07, type: 'square' }); });
    kick(0.5); kick(0.5, 0.33); clap(0.26, 0.22); clap(0.34, 0.61);
    chord([0, 2, 4, 7], { wait: 0.61, v: 0.1, decay: 0.9 });
  },
  coin() { bell(1318, { v: 0.1, decay: 0.08 }); bell(1975, { wait: 0.06, v: 0.11, decay: 0.26 }); },
  buy() { hiss({ f: 3200, q: 3, decay: 0.03, v: 0.2 }); hiss({ f: 2600, q: 3, wait: 0.07, decay: 0.03, v: 0.2 }); bell(1568, { wait: 0.1, v: 0.14 }); bell(2093, { wait: 0.16, v: 0.16, decay: 0.45 }); },
  deal() { for (let i = 0; i < 3; i++) bloop(420 + i * 130, { wait: i * 0.07, v: 0.15 }); },
  swap() { hiss({ f: 900, to: 3600, q: 1, decay: 0.14, v: 0.16 }); bloop(540, { wait: 0.1, v: 0.18 }); },
  grow() { tone({ f: 300, to: 820, decay: 0.12, v: 0.12 }); bloop(900, { wait: 0.1, v: 0.1 }); },
  splat() { tone({ f: 420, to: 120, decay: 0.16, v: 0.24 }); hiss({ type: 'lowpass', f: 900, to: 240, decay: 0.14, v: 0.22 }); },
  deny() { tone({ f: 190, decay: 0.09, v: 0.12, type: 'square' }); tone({ f: 150, wait: 0.1, decay: 0.14, v: 0.12, type: 'square' }); },
  land() { kick(0.28); bloop(330, { v: 0.14 }); },
  wipe() { for (let i = 0; i < 9; i++) bloop(300 + i * 70, { wait: i * 0.045, v: 0.08 }); },
  wipeOut() { for (let i = 0; i < 7; i++) bloop(820 - i * 70, { wait: i * 0.04, v: 0.06 }); },
  rattle(step = 0) { hiss({ f: 2600 + step * 260, q: 2.5, decay: 0.035, v: 0.16 }); tone({ f: 190 + step * 24, decay: 0.05, v: 0.14, type: 'triangle' }); },
  rip() { hiss({ f: 1400, to: 7000, q: 0.7, attack: 0.01, decay: 0.28, v: 0.4 }); kick(0.5, 0.1); chord([0, 4, 7, 9], { wait: 0.12, v: 0.09, gap: 0.03 }); },
  flip(i) { hiss({ f: 3000, q: 1.4, decay: 0.05, v: 0.2 }); bell(note(4 + i * 2), { wait: 0.06, v: 0.12 }); },
  level(step = 0) { [4, 5, 7, 9].forEach((n, i) => bell(note(n + step), { wait: i * 0.06, v: 0.13, decay: 0.3 })); },
  boss() { [[0, 130], [0.16, 130], [0.32, 155], [0.52, 98]].forEach(([wait, f]) => { tone({ f, wait, decay: 0.2, v: 0.16, type: 'square' }); kick(0.4, wait); }); },
  /** One clear beat the whole goal: the score catches fire. */
  fire() {
    hiss({ type: 'lowpass', f: 300, to: 2600, q: 0.6, attack: 0.12, decay: 0.5, v: 0.34 });
    for (let i = 0; i < 9; i++) hiss({ f: 1800 + Math.random() * 3200, q: 3, wait: 0.05 + i * 0.06 + Math.random() * 0.04, decay: 0.02, v: 0.09 });
    kick(0.45, 0.04);
    chord([0, 4, 7, 9], { wait: 0.1, v: 0.07, gap: 0.04, decay: 0.5, base: 392 });
  },
  /** The goal on the very last tray: a heartbeat, the fanfare, and a whistle on top. */
  clutch() {
    kick(0.7); kick(0.5, 0.13);
    setTimeout(() => this.goal(), 190);
    hiss({ f: 800, to: 7000, q: 1.2, attack: 0.2, wait: 0.2, decay: 0.2, v: 0.12 });
    chord([7, 9, 12, 14], { wait: 1, v: 0.09, gap: 0.05, decay: 0.7 });
  },
  /** A combo of 5 starts a fever. */
  fever() {
    hiss({ f: 500, to: 6000, q: 0.7, attack: 0.18, decay: 0.24, v: 0.16 });
    chord([0, 2, 4, 7, 9, 12], { wait: 0.1, v: 0.07, gap: 0.035, decay: 0.35, base: 659.25 });
  },
  /** A boss talking: a few quick blips, one per word. */
  babble(words = 4) {
    for (let i = 0; i < Math.min(words, 7); i++) {
      const f = 150 + Math.random() * 120;
      tone({ f, to: f * (0.8 + Math.random() * 0.5), glide: 0.06, wait: i * 0.085, decay: 0.06, v: 0.1, type: 'square' });
    }
  },
  /** A beaten boss bursts. */
  bossPop() {
    bloop(240, { v: 0.3 }); hiss({ f: 2400, q: 0.9, decay: 0.12, v: 0.3 }); kick(0.5);
    tone({ f: 620, to: 180, glide: 0.4, wait: 0.08, decay: 0.42, v: 0.11, type: 'triangle' });
  },
  /** An achievement. */
  achieve() {
    [0, 2, 4, 7, 9].forEach((n, i) => bell(note(n + 5), { wait: i * 0.055, v: 0.11, decay: 0.32 }));
    bell(note(12), { wait: 0.3, v: 0.12, decay: 0.8 });
    hiss({ f: 5200, q: 2, wait: 0.28, decay: 0.3, v: 0.05 });
  },
  lose() { [5, 4, 2, 0].forEach((n, i) => { bell(note(n, 261.6), { wait: i * 0.17, v: 0.16, decay: 0.4 }); tone({ f: note(n, 130.8), wait: i * 0.17, decay: 0.18, v: 0.08, type: 'triangle' }); }); },

  // The one who plays when nobody does: thin, old sounds, unlike the rest of the kit.
  /** A letter typed on the glass. Rubbing one out (-1) beeps lower. */
  beep(n) { tone({ f: n < 0 ? 330 : 880 + (n % 3) * 40, decay: 0.035, v: 0.05, type: 'square' }); },
  /** A knuckle on the glass. */
  knock() { tone({ f: 150, to: 70, glide: 0.06, decay: 0.12, v: 0.5 }); hiss({ type: 'lowpass', f: 1600, to: 300, decay: 0.08, v: 0.35 }); tone({ f: 1250, decay: 0.05, v: 0.05, type: 'triangle' }); },
  /** A palm flat on the glass. */
  slap() { hiss({ f: 1800, to: 500, q: 0.7, decay: 0.12, v: 0.5 }); kick(0.45); tone({ f: 2600, decay: 0.08, v: 0.03, type: 'triangle' }); },
  /** A burst of static, like a television between channels. */
  fuzz() { hiss({ type: 'highpass', f: 2600, attack: 0.01, decay: 0.42, v: 0.22 }); hiss({ f: 700, q: 0.5, attack: 0.01, decay: 0.3, v: 0.12 }); },
  /** The low hum of lights going out. */
  hum() { tone({ f: 55, to: 41, glide: 0.9, attack: 0.05, decay: 0.9, v: 0.14, type: 'sawtooth' }); hiss({ type: 'lowpass', f: 300, to: 90, attack: 0.04, decay: 0.8, v: 0.1 }); },
  /** Something reaching in. */
  creak() { hiss({ f: 380, to: 900, q: 6, attack: 0.08, decay: 0.3, v: 0.08 }); },
  /** A hand sweeping the board clean. */
  belt() { hiss({ type: 'lowpass', f: 1100, to: 420, decay: 0.08, v: 0.09 }); tone({ f: 150, to: 118, decay: 0.06, v: 0.07, type: 'triangle' }); },
  rumble() { hiss({ type: 'lowpass', f: 260, to: 90, attack: 0.06, decay: 0.42, v: 0.4 }); tone({ f: 58, to: 40, glide: 0.3, attack: 0.04, decay: 0.4, v: 0.12, type: 'triangle' }); },
  sweep() { hiss({ f: 500, to: 3800, q: 0.8, attack: 0.12, decay: 0.5, v: 0.22 }); for (let i = 0; i < 6; i++) bloop(700 - i * 60, { wait: 0.15 + i * 0.07, v: 0.07 }); },

  // The champions: one sound for each thing they do.
  /** A guard's boots. */
  stomp(n = 1) { for (let i = 0; i < n; i++) { kick(0.22, i * 0.13); hiss({ type: 'lowpass', f: 700, to: 200, wait: i * 0.13, decay: 0.06, v: 0.16 }); } },
  /** Parachutes opening. */
  chute() { hiss({ f: 400, to: 1800, q: 0.6, attack: 0.25, decay: 0.35, v: 0.12 }); tone({ f: 880, to: 1320, wait: 0.05, decay: 0.2, v: 0.04, type: 'triangle' }); },
  /** Royal trumpets. */
  fanfare() { [[0, 0], [0.12, 4], [0.24, 7], [0.4, 12]].forEach(([wait, n]) => { tone({ f: 392 * 2 ** (n / 12), wait, decay: wait > 0.3 ? 0.45 : 0.1, v: 0.07, type: 'square' }); tone({ f: 196 * 2 ** (n / 12), wait, decay: 0.12, v: 0.05, type: 'sawtooth' }); }); },
  /** Iron bars. */
  clang() { tone({ f: 620, decay: 0.5, v: 0.1, type: 'square' }); tone({ f: 931, decay: 0.4, v: 0.08 }); tone({ f: 1480, decay: 0.25, v: 0.06 }); hiss({ type: 'highpass', f: 3000, decay: 0.08, v: 0.2 }); kick(0.3); },
  /** A crane's ratchet. */
  crane() { for (let i = 0; i < 7; i++) hiss({ f: 2600, q: 4, wait: i * 0.05, decay: 0.02, v: 0.14 }); tone({ f: 300, to: 160, wait: 0.1, decay: 0.3, v: 0.06, type: 'sawtooth' }); },
  /** Something heavy lands. */
  thud() { kick(0.65); hiss({ type: 'lowpass', f: 900, to: 120, decay: 0.2, v: 0.3 }); },
  /** The wrecking ball. */
  smash() { kick(0.9); hiss({ f: 1200, to: 300, q: 0.4, decay: 0.45, v: 0.45 }); for (let i = 0; i < 6; i++) bloop(500 - i * 50, { wait: 0.05 + i * 0.05, v: 0.08 }); },
  /** Little teeth. */
  chomp(n = 2) { for (let i = 0; i < n; i++) { hiss({ type: 'lowpass', f: 2400, to: 400, wait: i * 0.14, decay: 0.05, v: 0.3 }); tone({ f: 500, to: 260, wait: i * 0.14, decay: 0.06, v: 0.1, type: 'triangle' }); } },
  /** A little door slams. */
  door() { kick(0.5); hiss({ type: 'lowpass', f: 1400, to: 200, decay: 0.12, v: 0.35 }); tone({ f: 1900, wait: 0.06, decay: 0.05, v: 0.05, type: 'square' }); },
  /** A heartbeat. */
  heart() { kick(0.32); kick(0.24, 0.16); },
  /** A car horn. */
  honk() { for (const f of [392, 494]) tone({ f, attack: 0.01, decay: 0.28, v: 0.06, type: 'square' }); for (const f of [392, 494]) tone({ f, wait: 0.34, attack: 0.01, decay: 0.2, v: 0.05, type: 'square' }); },
  /** A traffic light changes. */
  ding() { bell(1046.5, { v: 0.09, decay: 0.3 }); },
  /** Spark's lightning. */
  zap() { tone({ f: 1900, to: 240, glide: 0.18, decay: 0.2, v: 0.07, type: 'square' }); hiss({ type: 'highpass', f: 4000, decay: 0.16, v: 0.14 }); },
  /** Splash's water. */
  splash() { hiss({ f: 2400, to: 500, q: 0.7, decay: 0.3, v: 0.22 }); for (let i = 0; i < 4; i++) bloop(900 + Math.random() * 500, { wait: 0.06 + i * 0.06, v: 0.06 }); },
  /** A cat. */
  meow() { tone({ f: 540, to: 880, glide: 0.18, attack: 0.03, decay: 0.2, v: 0.08, type: 'triangle' }); tone({ f: 880, to: 470, glide: 0.3, wait: 0.2, decay: 0.3, v: 0.07, type: 'triangle' }); },
  /** A swipe of a paw. */
  swat() { hiss({ f: 800, to: 4200, q: 0.9, attack: 0.03, decay: 0.12, v: 0.3 }); bloop(300, { wait: 0.08, v: 0.15 }); },
  /** The reels of a slot machine. */
  reel(n = 12) { for (let i = 0; i < n; i++) hiss({ f: 3600, q: 5, wait: i * (0.04 + i * 0.004), decay: 0.015, v: 0.16 }); bell(1568, { wait: n * 0.06, v: 0.12 }); },
  /** Coins taken away. */
  cash() { [2093, 1760, 1568, 1318].forEach((f, i) => bell(f, { wait: i * 0.07, v: 0.08, decay: 0.12 })); },
  // Marks, stones, hearts and bars.
  /** Marks appear: watch out. */
  mark() { for (const [wait, f] of [[0, 880], [0.13, 698]]) { tone({ f, wait, decay: 0.12, v: 0.09, type: 'square' }); bell(f, { wait, v: 0.07, decay: 0.14 }); } },
  /** A mark is covered in time. */
  cover() { bell(1318, { v: 0.12, decay: 0.12 }); bell(1760, { wait: 0.06, v: 0.14, decay: 0.3 }); },
  /** Something big is thrown. */
  throw() { hiss({ f: 500, to: 2600, q: 0.8, attack: 0.05, decay: 0.2, v: 0.2 }); tone({ f: 240, to: 520, glide: 0.18, decay: 0.2, v: 0.07, type: 'triangle' }); },
  /** A stone lands. */
  stone(k = 0) { kick(0.5); tone({ f: 128 - k * 6, to: 74, glide: 0.07, decay: 0.12, v: 0.24, type: 'triangle' }); hiss({ type: 'lowpass', f: 1500, to: 260, q: 0.6, decay: 0.12, v: 0.3 }); },
  /** A tough stone cracks. */
  crack() { hiss({ f: 3000, q: 2.4, decay: 0.03, v: 0.4 }); hiss({ f: 1700, q: 1.6, wait: 0.035, decay: 0.06, v: 0.3 }); tone({ f: 300, to: 140, decay: 0.07, v: 0.12, type: 'square' }); },
  /** Stones go to pieces. */
  shatter(n = 1) {
    kick(0.45); hiss({ f: 1400, to: 380, q: 0.6, decay: 0.24, v: 0.34 });
    for (let i = 0; i < 4 + Math.min(n, 6); i++) hiss({ f: 1200 + Math.random() * 2600, q: 3, wait: 0.03 + i * 0.032 + Math.random() * 0.02, decay: 0.028, v: 0.16 });
  },
  /** A stone bounces off a block. */
  shield(k = 0) { tone({ f: 1046 + k * 120, decay: 0.24, v: 0.09, type: 'triangle' }); tone({ f: 1572 + k * 180, decay: 0.16, v: 0.06 }); hiss({ type: 'highpass', f: 4200, decay: 0.05, v: 0.2 }); },
  /** Points hit a boss. */
  punch(p = 0.3) { kick(0.6 + Math.min(0.3, p)); hiss({ f: 900 + p * 900, to: 260, q: 0.6, decay: 0.1 + p * 0.1, v: 0.36 }); tone({ f: 260 + p * 160, to: 90, glide: 0.08, decay: 0.12, v: 0.18, type: 'square' }); },
  /** A bar breaks. */
  bar() {
    kick(0.8); clap(0.34); hiss({ type: 'highpass', f: 2600, decay: 0.32, v: 0.24 });
    for (let i = 0; i < 9; i++) tone({ f: 1900 + Math.random() * 2600, wait: 0.02 + i * 0.03, decay: 0.09, v: 0.035, type: 'triangle' });
    chord([0, 2, 4, 7], { wait: 0.16, v: 0.1, gap: 0.05, decay: 0.55, base: 392 });
  },
  /** A heart is lost. */
  ouch() {
    kick(0.95); hiss({ type: 'lowpass', f: 1500, to: 150, q: 0.5, decay: 0.5, v: 0.44 });
    [[0, 392], [0.12, 330], [0.25, 262]].forEach(([wait, f]) => tone({ f, to: f * 0.94, wait: 0.12 + wait, decay: 0.22, v: 0.12, type: 'square' }));
    for (let i = 0; i < 6; i++) hiss({ f: 2600 + Math.random() * 2400, q: 4, wait: 0.03 + i * 0.03, decay: 0.03, v: 0.13 });
  },
  /** A heart comes back. */
  heal() { [0, 2, 4, 5, 7].forEach((n, i) => bell(note(n + 5), { wait: i * 0.07, v: 0.13, decay: 0.34 })); kick(0.35, 0.3); },
  /** A champion gets angry. */
  rage() { tone({ f: 120, to: 62, glide: 0.6, attack: 0.03, decay: 0.7, v: 0.16, type: 'sawtooth' }); hiss({ type: 'lowpass', f: 500, to: 2200, attack: 0.1, decay: 0.6, v: 0.25 }); kick(0.7); kick(0.5, 0.3); },
};

// A sound is never worth stopping the game for: one that can't play (a number it can't use, a browser that says
// no) is left out, and the show goes on without it.
for (const [name, d] of Object.entries(Object.getOwnPropertyDescriptors(sound))) {
  if (typeof d.value !== 'function') continue;
  const play = d.value;
  sound[name] = function (...args) {
    try {
      return play.apply(this, args);
    } catch {
      return undefined;
    }
  };
}

/** For the music: the same speakers and the same noise, once sound has started. */
export const audio = {
  get ctx() { return ctx; },
  get out() { return out; },
  get mix() { return mix; },
  get noise() { return noise; },
  get on() { return enabled; },
  /** The music has a volume of its own: with it up, sound starts even when the effects are silent. */
  want(on) { tunes = on; },
};

// iPhones have no vibrate(), but newer ones give a little tap when a switch control flips.
// A hidden one is flipped for each buzz. Where that does nothing, nothing happens.
const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let toggle = null;
let tapped = 0;
function tap() {
  if (performance.now() - tapped < 60) return;
  tapped = performance.now();
  if (!toggle) {
    toggle = document.createElement('label');
    toggle.setAttribute('aria-hidden', 'true');
    toggle.style.display = 'none';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('switch', '');
    toggle.append(input);
    document.head.append(toggle);
  }
  toggle.click();
}

/** Short vibration, where the phone supports it. */
export const buzz = {
  on: true,
  can: !!navigator.vibrate || apple,
  go(pattern) {
    // Browsers refuse, and complain, until the player has touched the page.
    if (!this.on || navigator.userActivation?.hasBeenActive === false) return;
    try {
      if (navigator.vibrate) navigator.vibrate(pattern);
      else if (apple) tap();
    } catch { /* ignore */ }
  },
};
