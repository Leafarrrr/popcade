// The music: a quiet song for the game itself, one for every champion, one for him, and one for his own game. All of it
// is original, made for Popcade. It plays through the same speakers as the sound effects, a bit under them, and in the
// last stretch of a last fight it hurries. When a champion's song can't be had, a little band made in code plays its
// theme: it gets wilder when the champion is angry, and climbs a key at the end.
import { audio } from './sound.js';

const LOOK = 0.14;   // how far ahead notes are scheduled, in seconds
const TICK = 30;     // how often the scheduler wakes, in milliseconds
const SLOW = 240;    // and for a song, which only has to be told in time that it goes round
const LOUD = 0.75;   // the whole band, at full Music volume
let level = 0.7;     // the Music volume setting, from 0 to 1
let now = null;      // the theme playing
let want = null;     // a theme asked for before sound could start
let timer = 0;
let rest = 0;        // no song begins before this moment: a fanfare rings out, or another song runs down
let master = null;   // the Music volume
let rig = null;      // for the tests: a context of their own to play into

const ctxOf = () => (rig || audio).ctx;
const noiseOf = () => (rig || audio).noise;
/** The Music volume knob, made once sound has started. */
function band() {
  const ctx = audio.ctx;
  if (!ctx || !audio.mix) return null;
  if (!master || master.context !== ctx) {
    master = ctx.createGain();
    master.gain.value = level * LOUD;
    master.connect(audio.mix);
  }
  return master;
}

// ================================================================ writing music down

const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** "C#5" as a MIDI number. */
function midi(name) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!m) throw new Error(`Not a note: ${name}`);
  return 12 * (Number(m[3]) + 1) + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

/** A tune: one word for each sixteenth. A note, '-' to hold the one before, '.' for nothing. */
function tune(text) {
  if (!text) return null;
  const words = text.replace(/\|/g, ' ').trim().split(/\s+/);
  return words.map((w, k) => {
    if (w === '.' || w === '-') return null;
    let len = 1;
    while (words[k + len] === '-') len++;
    return { m: midi(w), len };
  });
}

const SHAPES = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], dim: [0, 3, 6], m6: [0, 3, 7, 9] };
/** "Bbm7": its root, low enough for a bass, and its notes above that root. */
function chord(name) {
  const m = /^([A-G][#b]?)(.*)$/.exec(name);
  let root = midi(`${m[1]}3`);
  if (root > 54) root -= 12; // keep every bass note between F#2 and F#3
  return { root, tones: SHAPES[m[2]] };
}

/**
 * A bass or a beat: one letter for each sixteenth. For a bass, R is the root, O the root an octave up,
 * F the fifth, T the third and S the seventh. For an arpeggio, 1 to 4 count up the chord. '-' holds.
 */
function rhythm(text) {
  if (!text) return null;
  const chars = [...text];
  return chars.map((ch, k) => {
    if (ch === '.' || ch === '-') return null;
    let len = 1;
    while (chars[k + len] === '-') len++;
    return { ch, len };
  });
}
const BASS = { R: () => 0, O: () => 12, F: () => 7, T: (c) => c.tones[1], S: (c) => c.tones[3] ?? 12 };
const toneOf = (c, d) => { const k = Number(d) - 1; return c.tones[k % c.tones.length] + 12 * Math.floor(k / c.tones.length); };

// ================================================================ the themes

// Each theme: its speed, how its instruments sound, and two parts of four bars, A and B, played in `order`.
const THEMES = {
  // The Block King: a pompous royal march, all trumpets and drums.
  king: {
    bpm: 132, tonic: 60, order: 'AABA',
    lead: { wave: 'sawtooth', vol: 0.085, cut: 2600, decay: 0.2, sus: 0.6, release: 0.08, brass: true },
    bass: { wave: 'square', vol: 0.055, cut: 800, decay: 0.15, sus: 0.45 },
    rageDrums: { kick: 'X...x...X...x.x.', hat: 'x.x.x.x.x.x.x.x.', snare: '....x..x....x.xx' },
    parts: {
      A: {
        chords: 'Cm Cm Ab G',
        lead: `C5 - - . G4 - C5 - Eb5 - G5 - - - Eb5 - | F5 - Eb5 - D5 - C5 - D5 - - - G4 - - -
               C5 - - . Ab4 - C5 - Eb5 - Ab5 - - - G5 F5 | G5 - - - D5 - B4 - G4 - B4 - D5 - F5 -`,
        bass: 'R...F...R...F...',
        drums: { kick: 'X.......x.......', snare: '....x.......x.x.', hat: '..x...x...x...x.' },
      },
      B: {
        chords: 'Ab Bb Eb G',
        lead: `Eb5 - Ab5 - C6 - - - Bb5 - Ab5 - G5 - Ab5 - | F5 - - - D5 - F5 - Bb5 - - - Ab5 G5 F5 D5
               Eb5 - G5 - Bb5 - Eb6 - - - D6 - C6 - Bb5 - | D6 - - - B5 - G5 - F5 - D5 - B4 - - -`,
        bass: 'R...F...R...F.F.',
        drums: { kick: 'X.......x.......', snare: '....x.......x.x.', tom: 'x.......x.......', hat: '..x...x...x...x.' },
      },
    },
  },
  // Rivet: a funky building-site groove, with an anvil for a cowbell.
  rivet: {
    bpm: 140, tonic: 64, order: 'AABA',
    lead: { wave: 'square', vol: 0.08, cut: 3400, decay: 0.12, sus: 0.35, release: 0.05 },
    bass: { wave: 'sawtooth', vol: 0.06, cut: 900, decay: 0.12, sus: 0.4 },
    rageDrums: { kick: 'x..x..x.x.x..x.x', hat: 'xxxxxxxxxxxxxxxx' },
    parts: {
      A: {
        chords: 'Em7 Em7 A7 Em7',
        lead: `E5 . E5 G5 . A5 . B5 - . A5 G5 . E5 . D5 | E5 - - . . . B4 . D5 . E5 - - . . .
               C#5 . C#5 E5 . G5 . A5 - . G5 E5 . C#5 . A4 | B4 - . D5 . E5 - . G5 . F#5 - E5 - D5 -`,
        bass: 'R.R.O.R..RO.R.F.',
        drums: { kick: 'x..x..x...x..x..', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', clank: '.......x.......x' },
      },
      B: {
        chords: 'C D Em B7',
        lead: `G5 - - . E5 - G5 - C6 - . B5 - G5 . E5 | F#5 - - . D5 - F#5 - A5 - . G5 - F#5 . D5
               E5 . G5 . B5 . E6 - - - D6 . B5 . G5 . | F#5 - D#5 - B4 - A5 - - - F#5 - D#5 - B4 -`,
        bass: 'R.R.O.R..RO.R.F.',
        drums: { kick: 'x..x..x...x..x..', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', clank: '...x.......x...x' },
      },
    },
  },
  // Sprinkles: a sneaky tiptoe tune, plucked, that scurries up and down.
  mouse: {
    bpm: 152, tonic: 65, order: 'AABA',
    lead: { wave: 'square', vol: 0.09, cut: 2200, decay: 0.09, sus: 0.16, release: 0.04 },
    bass: { wave: 'triangle', vol: 0.11, decay: 0.08, sus: 0.1, release: 0.04 },
    rageTempo: 1.12,
    rageDrums: { kick: 'x...x...x...x...', hat: 'x.xxx.xxx.xxx.xx' },
    parts: {
      A: {
        chords: 'Fm Fm Db C7',
        lead: `F4 . Ab4 . C5 . Ab4 . F4 . E4 . F4 . . . | C5 . Db5 . C5 . Ab4 . G4 . Ab4 . G4 . F4 .
               F4 . Ab4 . Db5 . F5 . Eb5 . Db5 . C5 . Ab4 . | G4 . Bb4 . E5 . G5 . F5 E5 Eb5 D5 Db5 . C5 .`,
        bass: 'R...F...R...F...',
        drums: { kick: 'x.......x.......', rim: '....x.......x...', hat: '..x...x...x...x.' },
      },
      B: {
        chords: 'Bbm Fm Db C',
        lead: `Db5 - - . Bb4 . Db5 . F5 - - . Eb5 . Db5 . | C5 - - . Ab4 . C5 . F5 - - . E5 . F5 .
               Ab5 . F5 . Db5 . F5 . Ab5 . Bb5 . Ab5 . F5 . | E5 . . G5 . . C6 . . . . . C5 . . .`,
        bass: 'R.......F...R...',
        drums: { kick: 'x.......x.......', rim: '....x.......x...', hat: '..x...x...x...x.' },
      },
    },
  },
  // Sweetheart: a music box over a heartbeat. When her heart sinks, it slows down.
  sweetheart: {
    bpm: 112, tonic: 57, order: 'AABA',
    lead: { wave: 'triangle', vol: 0.13, decay: 0.45, sus: 0.1, release: 0.3, bell: true },
    bass: { wave: 'triangle', vol: 0.1, decay: 0.5, sus: 0.4, release: 0.2 },
    arp: { wave: 'sine', vol: 0.03, decay: 0.2, sus: 0.05, release: 0.15 },
    rageTempo: 0.9,
    rageDrums: { kick: 'X.x.....X.x.....', open: '....x.......x...' },
    parts: {
      A: {
        chords: 'Am F C E',
        lead: `E5 - - - A5 - - - C6 - B5 - A5 - - - | C6 - - - A5 - - - F5 - - - E5 - D5 -
               E5 - - - G5 - - - C6 - D6 - E6 - - - | D6 - - - B5 - - - G#5 - - - B5 - - -`,
        bass: 'R-------F-------',
        arp: '1.2.3.2.4.3.2.3.',
        drums: { kick: 'x.x.....x.x.....' },
      },
      B: {
        chords: 'Dm Am F E7',
        lead: `F5 - A5 - D6 - - - C6 - A5 - F5 - - - | E5 - A5 - C6 - - - B5 - A5 - E5 - - -
               F5 - A5 - C6 - F6 - E6 - - - C6 - A5 - | G#5 - - - B5 - - - E6 - - - D6 - B5 -`,
        bass: 'R-------F-------',
        arp: '1.2.3.2.4.3.2.3.',
        drums: { kick: 'x.x.....x.x.....', clap: '............x...' },
      },
    },
  },
  // Stoplight: a night drive down the highway, neon and synths.
  stoplight: {
    bpm: 128, tonic: 62, order: 'AABA',
    lead: { wave: 'sawtooth', vol: 0.085, cut: 2200, decay: 0.3, sus: 0.6, release: 0.14, vib: 0.006 },
    bass: { wave: 'sawtooth', vol: 0.055, cut: 700, decay: 0.1, sus: 0.5 },
    arp: { wave: 'square', vol: 0.016, cut: 2600, decay: 0.06, sus: 0.2 },
    rageTempo: 1.06,
    rageDrums: { hat: 'xxxxxxxxxxxxxxxx', clap: '....x.......x...' },
    parts: {
      A: {
        chords: 'Dm Bb F C',
        lead: `D5 - - - - - A4 - D5 - F5 - - - E5 - | D5 - - - - - - - . . F5 - G5 - A5 -
               C6 - - - A5 - - - F5 - - - A5 - G5 - | E5 - - - - - - - . . C5 - D5 - E5 -`,
        bass: 'R.O.R.O.R.O.R.O.',
        arp: '1324132413241324',
        drums: { kick: 'x...x...x...x...', snare: '....X.......X...', open: '..x...x...x...x.' },
      },
      B: {
        chords: 'Gm Bb Dm A',
        lead: `G5 - - - Bb5 - - - D6 - - - C6 - Bb5 - | A5 - - - F5 - - - D5 - - - F5 - A5 -
               D6 - - - - - C6 - A5 - - - F5 - A5 - | C#6 - - - - - - - E6 - - - A5 - - -`,
        bass: 'R.O.R.O.R.O.R.O.',
        arp: '1324132413241324',
        drums: { kick: 'x...x...x...x...', snare: '....X.......X...', open: '..x...x...x...x.' },
      },
    },
  },
  // Spark & Splash: two voices that argue, one on each side, and can't even agree on the key.
  twins: {
    bpm: 160, tonic: 55, order: 'AABA',
    lead: { wave: 'square', vol: 0.075, cut: 3600, decay: 0.1, sus: 0.4, release: 0.05, pan: -0.55 },
    lead2: { wave: 'triangle', vol: 0.14, decay: 0.12, sus: 0.45, release: 0.05, pan: 0.55 },
    bass: { wave: 'square', vol: 0.045, cut: 900, decay: 0.08, sus: 0.4 },
    rageDrums: { hat: 'xxxxxxxxxxxxxxxx', kick: 'x...x...x.x.x...' },
    parts: {
      A: {
        chords: 'Gm Gm Eb D',
        lead: `G5 . Bb5 . D6 . C6 Bb5 . . . . . . . . | G5 . Bb5 . D6 . F6 . Eb6 . D6 . . . . .
               Eb6 . D6 . C6 . Bb5 . . . . . . . . . | D6 . A5 . F#5 . A5 . D6 - - - . . . .`,
        lead2: `. . . . . . . . A5 . G5 . F#5 . G5 . | . . . . . . . . . . . . C6 . Bb5 .
                . . . . . . . . Bb5 . G5 . Eb5 . G5 . | . . . . . . . . . . . . F#5 . A5 .`,
        bass: 'R.O.R.O.R.O.R.O.',
        drums: { kick: 'x...x...x...x...', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' },
      },
      B: {
        chords: 'G C G D',
        lead: `B5 . D6 . G6 . . . . . . . . . . . | C6 . E6 . G6 . . . . . . . . . . .
               D6 . B5 . G5 . B5 . D6 . G6 . . . . . | A5 . F#5 . D5 . . . . . . . . . . .`,
        lead2: `. . . . . . . . G5 . B5 . D6 . . . | . . . . . . . . E5 . G5 . C6 . . .
                . . . . . . . . . . . . B5 . D6 . | . . . . . . . . F#5 . A5 . D6 - - -`,
        bass: 'R.O.R.O.R.O.R.O.',
        drums: { kick: 'x...x...x...x...', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' },
      },
    },
  },
  // Mochi: a lazy jazz lounge on brushes. The zoomies play it at double speed.
  mochi: {
    bpm: 104, tonic: 58, swing: 0.6, order: 'AABA',
    lead: { wave: 'triangle', vol: 0.13, decay: 0.3, sus: 0.5, release: 0.12, vib: 0.004 },
    bass: { wave: 'triangle', vol: 0.12, decay: 0.25, sus: 0.3, release: 0.06 },
    rageTempo: 1.5,
    rageDrums: { kick: 'x...x...x...x...', hat: 'x.x.x.x.x.x.x.x.' },
    parts: {
      A: {
        chords: 'Bbmaj7 Gm7 Cm7 F7',
        lead: `D5 - - - F5 - - - A5 - G5 - F5 - - - | D5 - - - Bb4 - - - G4 - - - . . A4 -
               Bb4 - C5 - Eb5 - - - G5 - - - F5 - Eb5 - | D5 - - - C5 - - - A4 - - - . . . .`,
        bass: 'R...T...F...S...',
        drums: { kick: 'x.......x.......', brush: '....x.......x...', hat: 'x...x.x.x...x.x.' },
      },
      B: {
        chords: 'Ebmaj7 Edim Bb F7',
        lead: `G5 - - - Bb5 - - - D6 - - - Bb5 - G5 - | G5 - - - E5 - - - Bb4 - - - C#5 - E5 -
               F5 - - - D5 - - - Bb4 - - - D5 - F5 - | Eb5 - - - C5 - - - A4 - - - F4 - - -`,
        bass: 'R...T...F...S...',
        drums: { kick: 'x.......x.......', brush: '....x.......x...', hat: 'x...x.x.x...x.x.' },
      },
    },
  },
  // Bandit: a showdown on the casino floor, galloping, with a twangy guitar.
  bandit: {
    bpm: 138, tonic: 57, order: 'AABA',
    lead: { wave: 'sawtooth', vol: 0.085, cut: 2800, decay: 0.2, sus: 0.35, release: 0.1, vib: 0.008 },
    bass: { wave: 'square', vol: 0.05, cut: 850, decay: 0.1, sus: 0.35 },
    rageDrums: { hat: 'xxxxxxxxxxxxxxxx', bell: 'x.......x.......' },
    parts: {
      A: {
        chords: 'Am Am Dm E',
        lead: `A4 - - E5 - - A5 - - - G#5 - A5 - B5 - | C6 - B5 - A5 - - - E5 - - - . . . .
               D5 - - F5 - - A5 - - - G#5 - F5 - E5 - | E5 - - - G#5 - - - B5 - - - D6 - C6 B5`,
        bass: 'R..R..R.R..R..F.',
        drums: { kick: 'x..x..x.x..x..x.', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' },
      },
      B: {
        chords: 'F G Am E7',
        lead: `C6 - - - A5 - - - F5 - - - A5 - C6 - | D6 - - - B5 - - - G5 - - - B5 - D6 -
               E6 - - - C6 - - - A5 - - - C6 - E6 - | F6 - E6 - D6 - C6 - B5 - A5 - G#5 - - -`,
        bass: 'R..R..R.R..R..F.',
        drums: { kick: 'x..x..x.x..x..x.', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', bell: 'x...............' },
      },
    },
  },
};

const RAGE_ARP = rhythm('1324132413241324');
const ARP = { wave: 'square', vol: 0.016, cut: 2800, decay: 0.05, sus: 0.2 };

// Read every theme once: the tunes as notes, the chords as roots.
for (const theme of Object.values(THEMES)) {
  for (const part of Object.values(theme.parts)) {
    part.chords = part.chords.split(' ').map(chord);
    part.lead = tune(part.lead);
    part.lead2 = tune(part.lead2);
    part.bass = rhythm(part.bass);
    part.arp = rhythm(part.arp);
    part.drums = Object.fromEntries(Object.entries(part.drums).map(([k, v]) => [k, [...v]]));
  }
  if (theme.rageDrums) theme.rageDrums = Object.fromEntries(Object.entries(theme.rageDrums).map(([k, v]) => [k, [...v]]));
}
/** The bosses on the way to a champion have no song: the band plays for them, in a mood that suits each. */
const BAND = {
  king: ['taxman', 'judge'], rivet: ['blockhead', 'giant'], mouse: ['thief', 'peekaboo', 'snatcher'], sweetheart: ['leaky'],
  stoplight: ['speedy', 'dizzy'], twins: ['double', 'frame'], mochi: ['sticky', 'slimeball', 'pooper'], bandit: ['bigshot', 'lock'],
};
for (const [theme, bosses] of Object.entries(BAND)) for (const id of bosses) THEMES[id] = THEMES[theme];
/** For the tests: every theme's parts, read. */
export const themes = THEMES;

// ================================================================ instruments

/** One note. `o`: its wave, volume, filter, envelope, vibrato and side. */
function synth(bus, at, f, dur, o) {
  const ctx = ctxOf();
  const attack = o.attack ?? 0.008;
  const decay = Math.min(o.decay ?? 0.2, Math.max(0.01, dur - attack));
  const release = o.release ?? 0.05;
  const end = Math.max(at + dur, at + attack + decay);
  const osc = ctx.createOscillator();
  osc.type = o.wave || 'square';
  osc.frequency.setValueAtTime(f, at);
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, at);
  amp.gain.exponentialRampToValueAtTime(o.vol, at + attack);
  amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.vol * (o.sus ?? 0.5)), at + attack + decay);
  amp.gain.setTargetAtTime(0.0001, end, release);
  let tail = osc;
  if (o.cut) {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = o.cut;
    lp.Q.value = o.q ?? 0.8;
    osc.connect(lp);
    tail = lp;
  }
  tail.connect(amp);
  let out = amp;
  if (o.pan && ctx.createStereoPanner) {
    const side = ctx.createStereoPanner();
    side.pan.value = o.pan;
    amp.connect(side);
    out = side;
  }
  out.connect(bus);
  const stop = end + release * 6;
  if (o.vib) {
    const lfo = ctx.createOscillator();
    const depth = ctx.createGain();
    lfo.frequency.value = 5.6;
    depth.gain.value = f * o.vib;
    lfo.connect(depth).connect(osc.frequency);
    lfo.start(at + 0.07);
    lfo.stop(stop);
  }
  osc.start(at);
  osc.stop(stop);
}

function noiseHit(bus, at, { type = 'highpass', f = 7000, q = 0.7, vol = 0.05, attack = 0.001, decay = 0.04 }) {
  const ctx = ctxOf();
  const src = ctx.createBufferSource();
  src.buffer = noiseOf();
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = f;
  filter.Q.value = q;
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, at);
  amp.gain.exponentialRampToValueAtTime(vol, at + attack);
  amp.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  src.connect(filter).connect(amp).connect(bus);
  src.start(at, Math.random() * 0.5);
  src.stop(at + attack + decay + 0.02);
}

function thump(bus, at, { f = 160, to = 50, vol = 0.4, decay = 0.22, wave = 'sine' }) {
  const ctx = ctxOf();
  const osc = ctx.createOscillator();
  osc.type = wave;
  osc.frequency.setValueAtTime(f, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + Math.min(0.1, decay));
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, at);
  amp.gain.exponentialRampToValueAtTime(vol, at + 0.003);
  amp.gain.exponentialRampToValueAtTime(0.0001, at + decay);
  osc.connect(amp).connect(bus);
  osc.start(at);
  osc.stop(at + decay + 0.02);
}

/** The drum kit. `k`: how hard, 1 or more for an accent. */
const KIT = {
  kick: (bus, at, k) => { thump(bus, at, { vol: 0.3 * k }); noiseHit(bus, at, { type: 'lowpass', f: 1400, vol: 0.05 * k, decay: 0.012 }); },
  snare: (bus, at, k) => { noiseHit(bus, at, { type: 'bandpass', f: 1900, vol: 0.12 * k, decay: 0.13 }); thump(bus, at, { f: 240, to: 170, vol: 0.07 * k, decay: 0.07, wave: 'triangle' }); },
  hat: (bus, at, k) => noiseHit(bus, at, { f: 8000, vol: 0.035 * k, decay: 0.03 }),
  open: (bus, at, k) => noiseHit(bus, at, { f: 7000, vol: 0.035 * k, decay: 0.16 }),
  clap: (bus, at, k) => { for (const d of [0, 0.011, 0.024]) noiseHit(bus, at + d, { type: 'bandpass', f: 1500, q: 0.9, vol: 0.08 * k, decay: 0.06 }); },
  clank: (bus, at, k) => { for (const f of [1250, 1873]) thump(bus, at, { f, to: f * 0.98, vol: 0.03 * k, decay: 0.16, wave: 'square' }); noiseHit(bus, at, { f: 5000, vol: 0.04 * k, decay: 0.05 }); },
  tom: (bus, at, k) => thump(bus, at, { f: 200, to: 110, vol: 0.26 * k, decay: 0.2 }),
  brush: (bus, at, k) => noiseHit(bus, at, { type: 'lowpass', f: 2600, vol: 0.045 * k, attack: 0.02, decay: 0.14 }),
  rim: (bus, at, k) => thump(bus, at, { f: 1700, to: 1600, vol: 0.045 * k, decay: 0.03, wave: 'square' }),
  bell: (bus, at, k) => synth(bus, at, 1568, 0.05, { wave: 'sine', vol: 0.045 * k, decay: 0.3, sus: 0.002, release: 0.25 }),
};

// ================================================================ songs
//
// The songs were made for Popcade with Suno. `home` is the game's own: it plays on the title, in the shop, in every
// level and against the bosses that have no song. Every last fight has one: each champion, and whoever takes the fight
// over with the Gold Token, who plays `machine` in a game of his own. A song is a sound file of a few MB. A run
// downloads the ones it needs early (`bring`), and before one can play it has to be unpacked (`ready`). Besides the
// one that plays only one is kept unpacked: that takes about 50 MB.
//
// A song goes round for as long as it is wanted. Each round starts `round` seconds after the one before, right on the
// beat, while the end of that one rings out. `vol` puts it as loud as the band, `key` is its keynote and `hurry` how
// much faster, and so higher, it gets in the last stretch. `beats` are some of its beats, as [second, beat], and
// `count` how many a round has, for the pictures that move with the music. A song that is `low` stays far below the
// sounds of the game, about a third as strong as the others, and goes on when a fight is won.

export const SONGS = {
  home: {
    // Its last hit falls on the first beat of the next round.
    file: 'music/candy-cane-arcade.mp3', vol: 0.15, round: 96.42, key: 60, hurry: 1, low: true,
    count: 164, beats: [[0.293, 0], [96.711, 164]],
  },
  king: {
    file: 'music/the-kings-last-stand.mp3', vol: 0.43, round: 147.16, key: 61, hurry: 1.06,
    count: 286, beats: [[0.126, 0], [33.201, 64], [72.826, 141], [133.406, 259], [146.771, 285]],
  },
  rivet: {
    file: 'music/built-like-a-tower.mp3', vol: 0.46, round: 108.76, key: 64, hurry: 1.06,
    count: 260, beats: [[0.176, 0], [92.651, 221], [108.516, 259]],
  },
  mouse: {
    file: 'music/donut-dash.mp3', vol: 0.48, round: 102.41, key: 65, hurry: 1.06,
    count: 256, beats: [[0.201, 0], [102.211, 255]],
  },
  sweetheart: {
    file: 'music/sticky-tango.mp3', vol: 0.44, round: 180.62, key: 57, hurry: 1.06, count: 360,
    beats: [[0.306, 0], [0.816, 1], [13.476, 26], [37.666, 74], [80.891, 160], [140.866, 280], [164.301, 327], [175.816, 350], [178.921, 356], [180.921, 360]],
  },
  stoplight: {
    file: 'music/red-light-rush.mp3', vol: 0.44, round: 132.02, key: 60, hurry: 1.06,
    count: 288, beats: [[0.201, 0], [0.666, 1], [24.111, 52], [128.616, 280], [132.221, 288]],
  },
  twins: {
    // Its last chord falls on the first beat of the next round.
    file: 'music/red-vs.mp3', vol: 0.47, round: 63.79, key: 55, hurry: 1.06,
    count: 176, beats: [[0.196, 0], [13.286, 36], [64.351, 177]],
  },
  mochi: {
    file: 'music/zoomies-naptime.mp3', vol: 0.46, round: 88.55, key: 58, hurry: 1.06, count: 148,
    beats: [[0.086, 0], [6.056, 10], [7.166, 12], [21.486, 36], [47.241, 79], [47.946, 80], [76.146, 127], [77.261, 129], [88.041, 147]],
  },
  bandit: {
    file: 'music/the-cheaters-jackpot.mp3', vol: 0.45, round: 95.2, key: 64, hurry: 1.06,
    count: 224, beats: [[0.356, 0], [67.996, 159], [95.136, 223]],
  },
  demo: {
    file: 'music/3-am-arcade.mp3', vol: 0.42, round: 124.23, key: 58, hurry: 1,
    count: 246, beats: [[0.056, 0], [31.786, 63], [95.311, 190], [111.751, 221], [124.781, 247]],
  },
  machine: {
    // It ends with the lonely music box it begins with, so it starts over once that has rung out.
    file: 'music/the-machine-wakes-up.mp3', vol: 0.42, round: 164.65, key: 55, hurry: 1.06, count: 333,
    beats: [[0.481, 0], [1.001, 1], [54.886, 109], [73.676, 147], [109.016, 219], [149.496, 302], [152.091, 307], [160.641, 324], [164.501, 332]],
  },
};
let unpacked = null; // the song that can play now: { id, buffer, wait }
const brought = new Set(); // the songs downloaded since the game was opened

/** Downloads songs well before their fight. From then on the offline copy has them too (sw.js). */
export function bring(ids) {
  if (level <= 0) return; // with the music off there is nothing to download
  for (const id of ids) {
    const file = SONGS[id]?.file;
    if (!file || brought.has(file)) continue;
    brought.add(file);
    fetch(file).then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(res.status))).catch(() => brought.delete(file)); // no connection: the next screen tries again
  }
}

/** Fetches a song and unpacks it, so it can start the moment its fight does. Resolves to it, or to nothing. */
export function ready(id) {
  const song = SONGS[id];
  if (!song || level <= 0) return Promise.resolve(null); // with the music off there is nothing to get ready
  if (unpacked?.id === id) return unpacked.wait;
  const it = { id, buffer: null, wait: null };
  unpacked = it;
  it.wait = (async () => {
    try {
      const res = await fetch(song.file);
      if (!res.ok) throw new Error(`${song.file}: ${res.status}`);
      it.buffer = await unpack(await res.arrayBuffer());
    } catch {
      if (unpacked === it) unpacked = null; // no connection: the next fight tries again
    }
    return it.buffer;
  })();
  return it.wait;
}

function unpack(data) {
  // Before the first touch there are no speakers to unpack it for yet.
  const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const ctx = audio.ctx || new Offline(2, 1, 48000);
  return new Promise((done, fail) => { ctx.decodeAudioData(data, done, fail)?.catch?.(fail); });
}

/** Puts a song on, from its start or from where it was, as soon as it is unpacked. */
async function start(s, from = 0) {
  const buffer = await ready(s.id);
  if (now !== s || s.ending || s.buffer || level <= 0) return;
  if (!buffer) {
    // It can't be had, without a connection say: then the band plays the champion's own theme.
    if (!THEMES[s.id]) return;
    Object.assign(s, { song: null, full: 1, at: audio.ctx.currentTime + 0.08 });
    if (!s.fading) s.bus.gain.setTargetAtTime(1, audio.ctx.currentTime, 0.3);
    wake();
    return;
  }
  const at = Math.max(audio.ctx.currentTime + 0.03, rest);
  Object.assign(s, { buffer, t0: at, p0: from, laps: 1 });
  // From its start it opens as it was made. Somewhere in the middle it is faded in.
  if (!s.fading) { if (from) s.bus.gain.setTargetAtTime(s.full, at, 0.15); else s.bus.gain.setValueAtTime(s.full, at); }
  spin(s, at, from);
}

/** One round of a song, from `from` seconds into it. */
function spin(s, at, from) {
  const src = audio.ctx.createBufferSource();
  src.buffer = s.buffer;
  src.playbackRate.value = s.rate;
  src.connect(s.bus);
  src.start(at, from);
  const one = { src, at };
  s.rounds.push(one);
  src.onended = () => { s.rounds = s.rounds.filter((o) => o !== one); src.disconnect(); };
}

/** Where a song has got to, in seconds, as if it never went round. */
const placeOf = (s, t) => s.p0 + Math.max(0, t - s.t0) * s.rate;

/** The next round of a song is lined up a little before its time. */
function goRound(s) {
  if (!s.buffer) return;
  const t = audio.ctx.currentTime;
  const at = s.t0 + (s.laps * s.song.round - s.p0) / s.rate;
  if (at > t + 1) return;
  spin(s, Math.max(at, t), Math.max(0, t - at) * s.rate);
  s.laps++;
}

/** A song plays faster, and so higher, or as it was made. */
function speed(s, rate) {
  if (s.rate === rate) return;
  const t = audio.ctx.currentTime;
  if (s.buffer) Object.assign(s, { p0: placeOf(s, t), t0: t });
  s.rate = rate;
  for (const o of s.rounds) {
    if (o.at > t) { o.src.stop(); s.laps--; } // lined up, but not begun: it will be again, on the new beat
    else o.src.playbackRate.setTargetAtTime(rate, t, 0.08);
  }
}

/** Like a tape that runs down: slower and lower, until it stops. */
function runDown(s, seconds) {
  const t = audio.ctx.currentTime;
  for (const o of s.rounds) {
    if (o.at > t) { o.src.stop(); continue; }
    o.src.playbackRate.cancelScheduledValues(t);
    o.src.playbackRate.setValueAtTime(s.rate, t);
    o.src.playbackRate.linearRampToValueAtTime(0.05, t + seconds);
  }
  end(s, seconds * 0.6, seconds * 0.12);
  rest = t + seconds;
}

/** Which beat a song is on, counted on through every round. */
function beatOf(s, t) {
  const { round, beats, count } = s.song;
  const at = placeOf(s, t);
  const lap = Math.floor(at / round);
  const x = at - lap * round;
  let k = 1;
  while (k < beats.length - 1 && beats[k][0] < x) k++;
  const [[t0, b0], [t1, b1]] = [beats[k - 1], beats[k]];
  return Math.max(0, lap * count + b0 + ((x - t0) * (b1 - b0)) / (t1 - t0));
}

// ================================================================ playing

const tempo = (s) => s.theme.bpm * (s.rage ? s.theme.rageTempo || 1.08 : 1);

/** Everything that sounds on one sixteenth. */
function playStep(s, at, step) {
  const th = s.theme;
  const k = s.step % 64;
  const part = th.parts[th.order[Math.floor(s.step / 64) % th.order.length]];
  const c = part.chords[Math.floor(k / 16)];
  const j = k % 16;
  const up = s.last ? 2 : 0; // the last stretch: up a key
  for (const voice of ['lead', 'lead2']) {
    const n = part[voice]?.[k];
    if (!n) continue;
    const o = th[voice];
    const dur = n.len * step * 0.95;
    synth(s.bus, at, hz(n.m + up), dur, o);
    if (o.brass) synth(s.bus, at, hz(n.m + up - 12), dur, { ...o, vol: o.vol * 0.55 });
    if (o.bell) synth(s.bus, at, hz(n.m + up + 24), Math.min(dur, 0.2), { wave: 'sine', vol: o.vol * 0.22, decay: 0.15, sus: 0.002, release: 0.1 });
    if (s.rage && voice === 'lead') synth(s.bus, at, hz(n.m + up + 12), dur, { ...o, vol: o.vol * 0.3 });
  }
  const b = part.bass?.[j];
  if (b) synth(s.bus, at, hz(c.root + up + BASS[b.ch](c)), b.len * step * 0.9, th.bass);
  const arp = part.arp || (s.rage ? RAGE_ARP : null);
  const a = arp?.[j];
  if (a) synth(s.bus, at, hz(c.root + 24 + up + toneOf(c, a.ch)), step * 0.9, th.arp || ARP);
  const drums = s.rage && th.rageDrums ? { ...part.drums, ...th.rageDrums } : part.drums;
  for (const lane in drums) {
    const hit = drums[lane][j];
    if (hit === 'x' || hit === 'X') KIT[lane](s.bus, at, hit === 'X' ? 1.3 : 1);
  }
}

/** The next look at what has to be played: in a blink for the band, and in a while for a song. */
function wake() {
  clearTimeout(timer);
  timer = setTimeout(() => { tick(); if (now || want) wake(); }, now && !now.song ? TICK : SLOW);
}
function tick() {
  const ctx = audio.ctx;
  if (!ctx) return;
  if (want && band()) { const w = want; want = null; begin(w.id, w); }
  const s = now;
  if (!s) return;
  if (s.song) { goRound(s); return; }
  if (ctx.state !== 'running') { s.at = ctx.currentTime + 0.06; return; }
  if (s.at < ctx.currentTime - 0.25) s.at = ctx.currentTime + 0.03; // the page was asleep: carry on from here
  while (s.at < ctx.currentTime + LOOK) {
    const step = 15 / tempo(s);
    const swing = s.step % 4 === 2 ? (s.theme.swing || 0) * step : 0;
    if (level > 0 && !s.ending) playStep(s, s.at + swing, step);
    s.marks.push([s.at + swing, s.step, step]);
    if (s.marks.length > 24) s.marks.shift();
    s.at += step;
    s.step++;
  }
}

function begin(id, { rage = false, again = false } = {}) {
  const ctx = audio.ctx;
  const song = SONGS[id];
  const bus = ctx.createGain();
  bus.gain.setValueAtTime(0.0001, ctx.currentTime);
  bus.connect(band());
  now = { id, song, theme: THEMES[id], full: song ? song.vol : 1, step: 0, at: ctx.currentTime + 0.08, rage, last: false, bus, ending: false, marks: [], rounds: [], rate: 1 };
  if (song) start(now, again ? song.left || 0 : 0);
  else bus.gain.setTargetAtTime(1, ctx.currentTime, 0.3);
}

/** Lets the theme ring out for `after` seconds, then fades it. */
function end(s, after = 0, fade = 0.25) {
  if (now === s) now = null;
  const ctx = audio.ctx;
  if (!ctx || !s.bus) return;
  s.ending = true;
  clearTimeout(s.gone);
  s.bus.gain.cancelScheduledValues(ctx.currentTime);
  s.bus.gain.setTargetAtTime(0.0001, ctx.currentTime + after, fade);
  setTimeout(() => {
    for (const o of s.rounds) { try { o.src.stop(); } catch { /* it has ended */ } }
    try { s.bus.disconnect(); } catch { /* already gone */ }
  }, (after + fade * 8) * 1000);
  if (!s.song) return;
  if (s.buffer) s.song.left = placeOf(s, ctx.currentTime) % s.song.round;
  // Unpacked it is big: it goes when nothing has asked for it again in a while.
  setTimeout(() => { if (unpacked?.id === s.id && now?.id !== s.id && want?.id !== s.id) unpacked = null; }, 20000);
}

// ================================================================ what the game asks for

/** Starts a champion's theme or a song, or keeps it going if it is already playing. `again`: a song goes on from where it was. */
export function play(id, { rage = false, again = false } = {}) {
  if (!THEMES[id] && !SONGS[id]) return;
  const s = now;
  if (s && s.id === id && !s.ending) {
    // Coming back to the same fight: the theme was only fading.
    s.rage = rage;
    if (s.fading) {
      clearTimeout(s.gone);
      s.fading = false;
      s.bus.gain.cancelScheduledValues(audio.ctx.currentTime);
      s.bus.gain.setTargetAtTime(s.full, audio.ctx.currentTime, 0.1);
    }
    if (s.song && !s.buffer) start(s, again ? s.song.left || 0 : 0); // it could not be had the last time: maybe now
    return;
  }
  if (s) end(s, 0, 0.12);
  if (band()) begin(id, { rage, again }); else { want = { id, rage, again }; ready(id); } // it is there by the first touch
  wake();
}

/** Fades the music out. A play() of the same theme right after keeps it going. */
export function stop() {
  want = null;
  const s = now;
  if (!s || s.fading) return;
  const ctx = audio.ctx;
  s.fading = true;
  s.bus.gain.cancelScheduledValues(ctx.currentTime);
  s.bus.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.2);
  s.gone = setTimeout(() => { if (now === s) end(s, 0, 0.05); }, 900);
}

export function rage(on) { if (now) now.rage = on; }
export function last(on) {
  if (!now) return;
  now.last = on;
  if (now.song) speed(now, on ? now.song.hurry : 1);
}

export function setVolume(v) {
  level = v;
  audio.want(v > 0);
  if (master) master.gain.setTargetAtTime(v * LOUD, master.context.currentTime, 0.08);
  if (v > 0 && now?.song && !now.buffer) start(now); // it was off when this song's turn came
}

/** A taste of the music at the volume just set, for the slider. */
export function taste() {
  const out = band();
  if (!out || level <= 0) return;
  const at = audio.ctx.currentTime + 0.02;
  const o = { wave: 'square', vol: 0.06, cut: 2400, decay: 0.08, sus: 0.3, release: 0.05 };
  [0, 4, 7, 12].forEach((d, i) => synth(out, at + i * 0.07, hz(72 + d), 0.07, o));
}

/** Where the music is, for pictures that move with it: how far into the beat (0 to 1), and the sixteenth. */
export function pulse() {
  const s = now;
  const ctx = audio.ctx;
  if (!s || !ctx || s.ending || s.fading || ctx.state !== 'running') return null;
  const t = ctx.currentTime;
  if (s.song) {
    if (!s.buffer) return null;
    const n = beatOf(s, t);
    return { id: s.id, step: Math.floor(n * 4), beat: n % 1 };
  }
  for (let k = s.marks.length - 1; k >= 0; k--) {
    const [at, step, len] = s.marks[k];
    if (at > t) continue;
    return { id: s.id, step, beat: ((step % 4) + Math.min(1, (t - at) / len)) / 4 };
  }
  return null;
}

/** For the tests: `bars` bars of a theme, played into a context of their own, ready to render. */
export function record(ctx, noise, id, { bars = 8, rage = false, last = false, voices = null } = {}) {
  rig = { ctx, noise };
  try {
    const s = { id, theme: THEMES[id], step: 0, at: 0.05, rage, last, bus: ctx.destination };
    const keep = THEMES[id];
    const theme = voices ? { ...keep, parts: Object.fromEntries(Object.entries(keep.parts).map(([k, p]) => [k, Object.fromEntries(Object.entries(p).map(([v, x]) => [v, voices.includes(v) || v === 'chords' ? x : v === 'drums' ? {} : null]))])), rageDrums: voices.includes('drums') ? keep.rageDrums : null } : keep;
    s.theme = theme;
    while (s.step < bars * 16) {
      const step = 15 / tempo(s);
      const swing = s.step % 4 === 2 ? (theme.swing || 0) * step : 0;
      playStep(s, s.at + swing, step);
      s.at += step;
      s.step++;
    }
    return s.at;
  } finally {
    rig = null;
  }
}

/** The champion is beaten: a fanfare, and the music ends. The game's own song just goes on. */
export function win() {
  const s = now;
  if (!s || !audio.ctx || s.fading || s.song?.low) return;
  const { song, theme = THEMES.king } = s;
  const at = audio.ctx.currentTime + 0.04;
  let { bus } = s;
  if (song) {
    // The song makes way, and the band plays the fanfare in its key.
    bus = audio.ctx.createGain();
    bus.connect(band());
    setTimeout(() => bus.disconnect(), 4000);
    end(s, 0, 0.09);
  } else end(s, 1.2, 0.3);
  const root = song ? song.key + (s.rate > 1 ? 1 : 0) : theme.tonic + (s.last ? 2 : 0);
  const lead = { ...theme.lead, pan: 0, vol: theme.lead.vol * 1.25, sus: 0.6 };
  [0, 4, 7, 12].forEach((d, i) => synth(bus, at + i * 0.09, hz(root + 12 + d), i === 3 ? 0.9 : 0.09, lead));
  for (const d of [0, 4, 7]) synth(bus, at + 0.27, hz(root + d), 0.9, { ...theme.bass, wave: 'triangle', vol: 0.07, sus: 0.6 });
  KIT.kick(bus, at + 0.27, 1.2);
  KIT.clap(bus, at + 0.27, 1.2);
  rest = at + 1.4;
}

/** A song runs down like a tape, and stops. */
export function sink() {
  want = null;
  if (now?.song && audio.ctx && !now.fading) runDown(now, 1.5); else stop();
}

/** The champion won: the tune sinks, and stops. */
export function lose() {
  const s = now;
  if (!s || !audio.ctx || s.fading) return;
  if (s.song) { runDown(s, 1.8); return; }
  const at = audio.ctx.currentTime + 0.04;
  const root = s.theme.tonic + (s.last ? 2 : 0);
  const lead = { ...s.theme.lead, pan: 0, sus: 0.5, release: 0.2 };
  [7, 6, 5, 0].forEach((d, i) => synth(s.bus, at + i * 0.32, hz(root + d), i === 3 ? 1.1 : 0.28, lead));
  end(s, 1.6, 0.4);
}

/** Someone else takes the fight: the record scratches, and everything stops. */
export function cut() {
  const s = now;
  want = null;
  if (!s || !audio.ctx) return;
  const ctx = audio.ctx;
  const at = ctx.currentTime;
  const out = band();
  noiseHit(out, at, { type: 'bandpass', f: 3000, q: 1.2, vol: 0.3, decay: 0.09 });
  noiseHit(out, at + 0.09, { type: 'bandpass', f: 900, q: 1.2, vol: 0.25, decay: 0.12 });
  if (s.song) { runDown(s, 0.5); return; }
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(hz(s.theme.tonic + 12), at);
  osc.frequency.exponentialRampToValueAtTime(40, at + 0.5);
  amp.gain.setValueAtTime(0.06, at);
  amp.gain.exponentialRampToValueAtTime(0.0001, at + 0.5);
  osc.connect(amp).connect(out);
  osc.start(at);
  osc.stop(at + 0.55);
  end(s, 0, 0.03);
}
