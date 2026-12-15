// All sound is made on the spot with Web Audio, so there is nothing to download.

let ctx = null;
let out = null;
let noiseBuffer = null;
let bed = null;
let enabled = true;

function start() {
  if (ctx || !enabled) return;
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  try {
    // Mix with the player's own music and respect the silent switch on iPhone.
    if (navigator.audioSession) navigator.audioSession.type = 'ambient';
  } catch { /* not supported */ }
  ctx = new Audio();
  const squash = ctx.createDynamicsCompressor();
  squash.threshold.value = -16;
  squash.ratio.value = 5;
  squash.attack.value = 0.004;
  squash.release.value = 0.16;
  out = ctx.createGain();
  out.gain.value = 0.75;
  out.connect(squash).connect(ctx.destination);

  noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
}

function shape(gain, at, attack, peak, decay) {
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
}

function tone({ f, to, type = 'sine', wait = 0, attack = 0.003, decay = 0.15, v = 0.2 }) {
  if (!ctx || !enabled) return;
  const at = ctx.currentTime + wait;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(f, at);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, at + attack + decay);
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
  src.buffer = noiseBuffer;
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
/** Climbs with each tile, then trills near the top instead of rising out of hearing. */
const climb = (n) => (n < 13 ? n : 8 + ((n - 8) % 5));
const note = (n, base = 392) => base * 2 ** ((Math.floor(n / 5) * 12 + SCALE[((n % 5) + 5) % 5]) / 12);

export const sound = {
  /** Browsers only allow sound after a touch. Call this from one. */
  unlock() {
    start();
    if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
  },
  setOn(on) {
    enabled = on;
    if (!on) this.fire(0);
  },
  sleep() { if (ctx) ctx.suspend().catch(() => {}); },
  wake() { if (ctx && enabled) ctx.resume().catch(() => {}); },

  tap() { tone({ f: 620, to: 480, decay: 0.05, v: 0.1, type: 'triangle' }); },
  pick() { tone({ f: 520, to: 760, decay: 0.06, v: 0.1, type: 'triangle' }); hiss({ f: 3800, decay: 0.02, v: 0.06 }); },
  back() { tone({ f: 420, to: 300, decay: 0.08, v: 0.09, type: 'triangle' }); },
  place(size = 3) {
    const low = 250 - size * 13;
    tone({ f: low, to: low * 0.6, decay: 0.1, v: 0.42 });
    hiss({ f: 2400, q: 1.4, decay: 0.035, v: 0.3 });
    tone({ f: 1180 + Math.random() * 220, decay: 0.055, v: 0.07, type: 'triangle' });
  },
  lines(n) {
    hiss({ f: 500, to: 2600, q: 0.8, attack: 0.05, decay: 0.16, v: 0.16 });
    for (let i = 0; i < Math.min(n, 5); i++) tone({ f: note(i * 2, 196), wait: i * 0.045, decay: 0.26, v: 0.13, type: 'triangle' });
  },
  tile(step) {
    const f = note(climb(step));
    tone({ f, decay: 0.15, v: 0.13, type: 'triangle' });
    tone({ f: f * 3, decay: 0.05, v: 0.025 });
  },
  tool(kind, step) {
    if (kind === 'times') {
      tone({ f: note(step + 5), decay: 0.2, v: 0.14, type: 'triangle' });
      tone({ f: note(step + 8), wait: 0.06, decay: 0.28, v: 0.14, type: 'triangle' });
      hiss({ f: 900, to: 3600, q: 0.7, attack: 0.03, decay: 0.18, v: 0.1 });
    } else if (kind === 'coin') this.coin();
    else if (kind === 'clay') tone({ f: note(step, 262), to: note(step, 262) * 0.9, decay: 0.13, v: 0.2 });
    else { tone({ f: note(step + 3), decay: 0.17, v: 0.14, type: 'triangle' }); hiss({ f: 1400, to: 2800, decay: 0.1, v: 0.07 }); }
  },
  /** power: the heat gained as a share of the target. */
  heat(power) {
    const p = Math.min(1, power);
    hiss({ type: 'lowpass', f: 380, to: 1500 + p * 3200, q: 0.5, attack: 0.04, decay: 0.28 + p * 0.5, v: 0.26 + p * 0.26 });
    tone({ f: 125, to: 42, attack: 0.005, decay: 0.24 + p * 0.45, v: 0.3 + p * 0.3 });
    if (p > 0.2) for (let i = 0; i < 4; i++) tone({ f: note(i * 2 + 2, 262), wait: 0.03 + i * 0.05, decay: 0.4, v: 0.09, type: 'triangle' });
  },
  hit() { [0, 2, 4, 5, 7].forEach((n, i) => tone({ f: note(n, 330), wait: i * 0.075, decay: 0.5, v: 0.15, type: 'triangle' })); },
  overkiln() {
    hiss({ type: 'lowpass', f: 200, to: 6000, q: 0.6, attack: 0.34, decay: 0.9, v: 0.5 });
    tone({ f: 70, to: 34, wait: 0.3, decay: 1.1, v: 0.6 });
    [0, 2, 4, 5, 7, 9, 10].forEach((n, i) => {
      tone({ f: note(n, 262), wait: 0.3 + i * 0.07, decay: 0.8, v: 0.13, type: 'triangle' });
      tone({ f: note(n, 524), wait: 0.33 + i * 0.07, decay: 0.6, v: 0.05 });
    });
  },
  coin() { tone({ f: 1320, decay: 0.07, v: 0.09, type: 'triangle' }); tone({ f: 1760, wait: 0.06, decay: 0.2, v: 0.1, type: 'triangle' }); },
  buy() { this.coin(); tone({ f: 240, to: 180, wait: 0.02, decay: 0.12, v: 0.25 }); },
  deal() { for (let i = 0; i < 3; i++) hiss({ f: 1900 + i * 260, q: 2, wait: i * 0.05, decay: 0.04, v: 0.12 }); },
  toss() { hiss({ f: 2600, to: 700, q: 1, decay: 0.16, v: 0.2 }); tone({ f: 190, to: 120, wait: 0.08, decay: 0.1, v: 0.25 }); },
  smash() {
    hiss({ f: 1700, q: 0.5, decay: 0.3, v: 0.5 });
    tone({ f: 150, to: 50, decay: 0.28, v: 0.5 });
    for (let i = 0; i < 5; i++) hiss({ f: 2400 + Math.random() * 2600, q: 5, wait: 0.05 + Math.random() * 0.25, decay: 0.05, v: 0.16 });
  },
  sprout() { tone({ f: 330, to: 560, decay: 0.12, v: 0.12, type: 'triangle' }); },
  cool() { hiss({ type: 'highpass', f: 5200, to: 2600, attack: 0.02, decay: 0.55, v: 0.09 }); },
  deny() { tone({ f: 170, to: 130, decay: 0.12, v: 0.22, type: 'square' }); },
  level() { [4, 5, 7].forEach((n, i) => tone({ f: note(n, 392), wait: i * 0.07, decay: 0.3, v: 0.13, type: 'triangle' })); },
  lose() {
    [7, 5, 4, 2, 0].forEach((n, i) => tone({ f: note(n, 196), wait: i * 0.16, decay: 0.55, v: 0.15, type: 'triangle' }));
    hiss({ type: 'lowpass', f: 900, to: 120, attack: 0.05, decay: 1.4, v: 0.18 });
  },

  /** The kiln itself: a low roar with crackles that grow with the heat. 0 turns it off. */
  fire(level) {
    if (!ctx || (!enabled && !bed)) return;
    if (!bed) {
      if (level <= 0) return;
      const src = ctx.createBufferSource();
      const low = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      src.buffer = noiseBuffer;
      src.loop = true;
      low.type = 'lowpass';
      low.frequency.value = 160;
      gain.gain.value = 0;
      src.connect(low).connect(gain).connect(out);
      src.start();
      bed = { low, gain, level: 0 };
      const crackle = () => {
        if (bed.level > 0 && enabled && ctx.state === 'running') hiss({ f: 1600 + Math.random() * 2800, q: 4, decay: 0.02 + Math.random() * 0.02, v: 0.02 + bed.level * 0.06 });
        setTimeout(crackle, 220 + Math.random() * (1500 - bed.level * 1000));
      };
      crackle();
    }
    bed.level = level;
    const at = ctx.currentTime;
    bed.gain.gain.setTargetAtTime(level > 0 ? 0.05 + level * 0.11 : 0, at, 0.5);
    bed.low.frequency.setTargetAtTime(150 + level * 320, at, 0.5);
  },
};

/** Short vibration, where the phone supports it. */
export const buzz = {
  on: true,
  go(pattern) {
    // Browsers refuse, and complain, until the player has touched the page.
    if (!this.on || !navigator.vibrate || navigator.userActivation?.hasBeenActive === false) return;
    try { navigator.vibrate(pattern); } catch { /* ignore */ }
  },
  supported: typeof navigator !== 'undefined' && 'vibrate' in navigator,
};
