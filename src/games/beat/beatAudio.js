import { audioEngine } from '../../audio/audioEngine.js';
import { BEAT_DURATION_MS, KPOP_SONGS } from './beatMath.js';

function midiToHz(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Reusable cached white-noise buffer & stereo stadium reverb impulse response per AudioContext
const noiseCache = new WeakMap();
function getNoiseBuffer(ctx) {
  let buf = noiseCache.get(ctx);
  if (buf) return buf;
  const len = Math.floor(ctx.sampleRate * 0.6);
  buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  noiseCache.set(ctx, buf);
  return buf;
}

const reverbIrCache = new WeakMap();
function getStadiumReverbIr(ctx) {
  let ir = reverbIrCache.get(ctx);
  if (ir) return ir;
  const dur = 0.42;
  const len = Math.floor(ctx.sampleRate * dur);
  ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const env = Math.pow(1 - t, 2.8) * (1 - Math.exp(-i / 180));
      const white = Math.random() * 2 - 1;
      lp = lp * 0.45 + white * 0.55; // warm glossy concert hall tail
      d[i] = lp * env * 0.72;
    }
  }
  reverbIrCache.set(ctx, ir);
  return ir;
}

// --- Punchy K-Pop Drum Kit ---
function hitKick(ctx, dest, t, gain = 0.62) {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(162, t);
  osc.frequency.exponentialRampToValueAtTime(48, t + 0.12);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.003);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
  osc.connect(g);
  g.connect(dest);
  osc.start(t);
  osc.stop(t + 0.22);

  // Subtle click transient for K-pop modern punch
  const click = ctx.createOscillator();
  const cg = ctx.createGain();
  click.type = 'triangle';
  click.frequency.setValueAtTime(920, t);
  click.frequency.exponentialRampToValueAtTime(190, t + 0.018);
  cg.gain.setValueAtTime(gain * 0.22, t);
  cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.024);
  click.connect(cg);
  cg.connect(dest);
  click.start(t);
  click.stop(t + 0.03);
}

function hitSnareClap(ctx, dest, reverbBus, t, gain = 0.24) {
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(2200, t);
  bp.Q.setValueAtTime(1.1, t);
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.0001, t);
  ng.gain.linearRampToValueAtTime(gain, t + 0.003);
  ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
  src.connect(bp);
  bp.connect(ng);
  ng.connect(dest);
  if (reverbBus) {
    const rs = ctx.createGain();
    rs.gain.value = 0.2;
    ng.connect(rs);
    rs.connect(reverbBus);
  }
  src.start(t);
  src.stop(t + 0.16);

  // Crisp pop body
  const osc = ctx.createOscillator();
  const og = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(215, t);
  osc.frequency.exponentialRampToValueAtTime(128, t + 0.055);
  og.gain.setValueAtTime(gain * 0.58, t);
  og.gain.exponentialRampToValueAtTime(0.0001, t + 0.085);
  osc.connect(og);
  og.connect(dest);
  osc.start(t);
  osc.stop(t + 0.1);

  // Stacked handclap flutter
  [0, 0.011, 0.022].forEach((off, idx) => {
    const c = ctx.createBufferSource();
    c.buffer = getNoiseBuffer(ctx);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(1750 + idx * 180, t + off);
    f.Q.setValueAtTime(1.6, t + off);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain * (idx === 2 ? 0.55 : 0.38), t + off);
    g.gain.exponentialRampToValueAtTime(0.0001, t + off + 0.09);
    c.connect(f);
    f.connect(g);
    g.connect(dest);
    c.start(t + off);
    c.stop(t + off + 0.11);
  });
}

function hitHat(ctx, dest, t, open = false, gain = 0.075) {
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(open ? 6200 : 8200, t);
  const g = ctx.createGain();
  const dur = open ? 0.16 : 0.036;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(hp);
  hp.connect(g);
  g.connect(dest);
  src.start(t);
  src.stop(t + dur + 0.02);
}

function hitCrash(ctx, dest, reverbBus, t, gain = 0.085) {
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(5200, t);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.54);
  src.connect(hp);
  hp.connect(g);
  g.connect(dest);
  if (reverbBus) g.connect(reverbBus);
  src.start(t);
  src.stop(t + 0.58);
}

// --- Lush Glossy K-Pop Synth Instruments ---
function playChordPad(ctx, dest, reverbBus, t, durSec, midis, { sidechainSteps = [], stepDur = 0.11, bright = 2200, gain = 0.06 } = {}) {
  const chordBus = ctx.createGain();
  chordBus.gain.setValueAtTime(0.0001, t);
  chordBus.gain.linearRampToValueAtTime(1.0, t + 0.025);
  chordBus.gain.setValueAtTime(1.0, Math.max(t + 0.03, t + durSec - 0.05));
  chordBus.gain.exponentialRampToValueAtTime(0.0001, t + durSec + 0.06);

  // Sidechain pump on every kick beat so the K-pop track breathes & bounces!
  for (const scT of sidechainSteps) {
    if (scT >= t - 0.01 && scT < t + durSec) {
      const start = Math.max(t, scT);
      chordBus.gain.setValueAtTime(0.32, start);
      chordBus.gain.linearRampToValueAtTime(1.0, Math.min(t + durSec, start + stepDur * 2.2));
    }
  }

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 1.4;
  lp.frequency.setValueAtTime(bright * 0.55, t);
  lp.frequency.exponentialRampToValueAtTime(bright, t + 0.045);
  lp.frequency.exponentialRampToValueAtTime(bright * 0.65, t + durSec);

  chordBus.connect(lp);
  lp.connect(dest);
  if (reverbBus) {
    const rs = ctx.createGain();
    rs.gain.value = 0.28;
    lp.connect(rs);
    rs.connect(reverbBus);
  }

  midis.forEach((m, i) => {
    const f = midiToHz(m);
    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    o1.type = 'sawtooth';
    o2.type = 'triangle';
    o1.frequency.setValueAtTime(f, t);
    o2.frequency.setValueAtTime(f, t);
    o1.detune.setValueAtTime(i % 2 === 0 ? -7 : 7, t);
    o2.detune.setValueAtTime(i % 2 === 0 ? 5 : -5, t);
    const g = ctx.createGain();
    g.gain.value = gain / Math.max(1, midis.length * 0.55);
    o1.connect(g);
    o2.connect(g);
    g.connect(chordBus);
    o1.start(t);
    o2.start(t);
    o1.stop(t + durSec + 0.08);
    o2.stop(t + durSec + 0.08);
  });
}

function playSynthBass(ctx, dest, t, durSec, midi, gain = 0.24) {
  const f = midiToHz(midi);
  const o1 = ctx.createOscillator();
  const o2 = ctx.createOscillator();
  o1.type = 'sawtooth';
  o2.type = 'sine';
  o1.frequency.setValueAtTime(f, t);
  o2.frequency.setValueAtTime(f * 0.5, t);

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 2.6;
  lp.frequency.setValueAtTime(f * 5.2, t);
  lp.frequency.exponentialRampToValueAtTime(Math.max(180, f * 1.9), t + durSec);

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + durSec);

  o1.connect(lp);
  o2.connect(lp);
  lp.connect(g);
  g.connect(dest);
  o1.start(t);
  o2.start(t);
  o1.stop(t + durSec + 0.02);
  o2.stop(t + durSec + 0.02);
}

function playKpopPluck(ctx, dest, reverbBus, t, durSec, midi, gain = 0.14) {
  const f = midiToHz(midi);
  const o1 = ctx.createOscillator();
  const o2 = ctx.createOscillator();
  o1.type = 'triangle';
  o2.type = 'sine';
  o1.frequency.setValueAtTime(f, t);
  o2.frequency.setValueAtTime(f * 2, t); // sparkling K-pop octave overtone!

  const g1 = ctx.createGain();
  const g2 = ctx.createGain();
  g1.gain.setValueAtTime(0.0001, t);
  g1.gain.linearRampToValueAtTime(gain, t + 0.004);
  g1.gain.exponentialRampToValueAtTime(0.0001, t + durSec);

  g2.gain.setValueAtTime(0.0001, t);
  g2.gain.linearRampToValueAtTime(gain * 0.42, t + 0.003);
  g2.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(durSec, 0.16));

  o1.connect(g1);
  o2.connect(g2);
  g1.connect(dest);
  g2.connect(dest);
  if (reverbBus) {
    const rs = ctx.createGain();
    rs.gain.value = 0.25;
    g1.connect(rs);
    rs.connect(reverbBus);
  }
  o1.start(t);
  o2.start(t);
  o1.stop(t + durSec + 0.03);
  o2.stop(t + durSec + 0.03);
}

function playElectricPiano(ctx, dest, reverbBus, t, durSec, midis, gain = 0.07) {
  midis.forEach((m) => {
    const f = midiToHz(m);
    const o = ctx.createOscillator();
    const tine = ctx.createOscillator();
    o.type = 'sine';
    tine.type = 'triangle';
    o.frequency.setValueAtTime(f, t);
    tine.frequency.setValueAtTime(f * 3, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + durSec);
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(gain * 0.16, t);
    tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    o.connect(g);
    tine.connect(tg);
    g.connect(dest);
    tg.connect(dest);
    if (reverbBus) {
      const rs = ctx.createGain();
      rs.gain.value = 0.28;
      g.connect(rs);
      rs.connect(reverbBus);
    }
    o.start(t);
    tine.start(t);
    o.stop(t + durSec + 0.04);
    tine.stop(t + 0.2);
  });
}

// --- 5 Catchy K-Pop Song Arrangements scaled cleanly to 5.0s (32 / 40 / 48 steps) ---
const SONG_ARRANGEMENTS = {
  royalpop: {
    // Candy Crush Pop — 120 BPM, 40 steps (2.5 bars), F Major (Bbmaj7 -> C7 -> Am7)
    chords: [
      { bar: 0, midis: [58, 62, 65, 69], bass: 46 },
      { bar: 1, midis: [60, 64, 67, 70], bass: 48 },
      { bar: 2, midis: [57, 60, 64, 67], bass: 45 },
    ],
    hook: [
      [0, 74, 2], [3, 77, 2], [6, 74, 2], [8, 72, 2], [11, 74, 2], [14, 72, 2],
      [16, 76, 2], [19, 79, 2], [22, 76, 2], [24, 74, 2], [27, 72, 2], [30, 70, 2],
      [32, 72, 2], [35, 76, 2], [37, 81, 3],
    ],
    style: 'dance',
    bright: 2600,
  },
  seoulfunk: {
    // Midnight Disco — 120 BPM, 40 steps (2.5 bars), G Minor (Gm9 -> C13 -> Fmaj7)
    chords: [
      { bar: 0, midis: [55, 58, 62, 65, 69], bass: 43 },
      { bar: 1, midis: [60, 64, 67, 70, 74], bass: 48 },
      { bar: 2, midis: [53, 57, 60, 64], bass: 41 },
    ],
    hook: [
      [0, 74, 2], [2, 77, 1], [4, 79, 2], [7, 77, 2], [10, 74, 2], [14, 72, 2],
      [16, 76, 2], [18, 79, 2], [22, 81, 2], [24, 79, 2], [28, 76, 2], [30, 74, 2],
      [32, 72, 2], [35, 74, 2], [37, 77, 3],
    ],
    style: 'disco',
    bright: 2800,
  },
  dreamyrnb: {
    // Velvet Groove — 96 BPM, 32 steps (2 bars), Eb Major (Abmaj7 -> Gm7)
    chords: [
      { bar: 0, midis: [56, 60, 63, 67], bass: 44 },
      { bar: 1, midis: [55, 58, 62, 65], bass: 43 },
    ],
    hook: [
      [0, 75, 3], [4, 72, 2], [6, 75, 3], [10, 79, 3], [14, 77, 2],
      [16, 74, 3], [20, 70, 2], [22, 74, 3], [26, 75, 3], [29, 79, 3],
    ],
    style: 'rnb',
    bright: 1900,
  },
  hypercrush: {
    // Cyber Crush — 144 BPM, 48 steps (3 bars), A Minor (Am -> F -> C)
    chords: [
      { bar: 0, midis: [57, 60, 64, 69], bass: 45 },
      { bar: 1, midis: [53, 57, 60, 64], bass: 41 },
      { bar: 2, midis: [60, 64, 67, 72], bass: 48 },
    ],
    hook: [
      [0, 81, 1], [2, 76, 1], [4, 79, 2], [6, 76, 2], [8, 81, 1], [10, 76, 1], [12, 74, 2], [14, 76, 2],
      [16, 77, 1], [18, 72, 1], [20, 76, 2], [22, 72, 2], [24, 77, 2], [28, 76, 2], [30, 72, 2],
      [32, 79, 1], [34, 76, 1], [36, 81, 2], [38, 79, 2], [40, 76, 2], [44, 79, 2], [46, 84, 2],
    ],
    style: 'crush',
    bright: 3100,
  },
  sunshine: {
    // Bubblegum Bounce — 120 BPM, 40 steps (2.5 bars), C Major (Fmaj7 -> G6 -> Em7)
    chords: [
      { bar: 0, midis: [53, 57, 60, 64], bass: 41 },
      { bar: 1, midis: [55, 59, 62, 64], bass: 43 },
      { bar: 2, midis: [52, 55, 59, 62], bass: 40 },
    ],
    hook: [
      [0, 72, 2], [2, 76, 2], [4, 79, 2], [6, 76, 1], [8, 77, 2], [11, 76, 2], [14, 72, 2],
      [16, 74, 2], [18, 79, 2], [20, 81, 2], [22, 79, 2], [24, 76, 2], [28, 74, 2], [30, 72, 2],
      [32, 76, 2], [35, 79, 2], [37, 84, 3],
    ],
    style: 'dance',
    bright: 2700,
  },
};

function scheduleKpopSong(ctx, musicBus, reverbBus, songId, t0) {
  const song = KPOP_SONGS.find((s) => s.id === songId) || KPOP_SONGS[0];
  const arr = SONG_ARRANGEMENTS[song.id] || SONG_ARRANGEMENTS.royalpop;
  const totalSec = BEAT_DURATION_MS / 1000;
  const stepDur = totalSec / song.totalSteps;
  const barDur = stepDur * 16;

  // 1) Drums + collect exact kick times for lush sidechain pump
  const kickTimes = [];
  for (let i = 0; i < song.totalSteps; i++) {
    const step = i % 16;
    const t = t0 + i * stepDur;
    const isLastTwo = i >= song.totalSteps - 2;

    if (i === 0 || (i === 16 && song.totalSteps >= 32)) {
      hitCrash(ctx, musicBus, reverbBus, t, i === 0 ? 0.08 : 0.055);
    }

    if (arr.style === 'rnb') {
      if (step === 0 || step === 6 || step === 10) {
        hitKick(ctx, musicBus, t, 0.56);
        kickTimes.push(t);
      }
      if (step === 4 || step === 12) hitSnareClap(ctx, musicBus, reverbBus, t, 0.22);
      if (step % 2 === 0) hitHat(ctx, musicBus, t, step === 14, 0.068);
    } else if (arr.style === 'disco') {
      if (step % 4 === 0) {
        hitKick(ctx, musicBus, t, 0.58);
        kickTimes.push(t);
      }
      if (step === 4 || step === 12) hitSnareClap(ctx, musicBus, reverbBus, t, 0.25);
      hitHat(ctx, musicBus, t, step % 4 === 2, step % 4 === 2 ? 0.095 : 0.048);
    } else if (arr.style === 'crush') {
      if (step === 0 || step === 4 || step === 8 || step === 12 || step === 14) {
        hitKick(ctx, musicBus, t, step % 4 === 0 ? 0.62 : 0.44);
        kickTimes.push(t);
      }
      if (step === 4 || step === 12 || isLastTwo) {
        hitSnareClap(ctx, musicBus, reverbBus, t, isLastTwo ? 0.19 : 0.26);
      }
      hitHat(ctx, musicBus, t, step === 10, step % 2 === 0 ? 0.072 : 0.042);
    } else {
      if (step % 4 === 0) {
        hitKick(ctx, musicBus, t, 0.6);
        kickTimes.push(t);
      }
      if (step === 4 || step === 12 || isLastTwo) {
        hitSnareClap(ctx, musicBus, reverbBus, t, isLastTwo ? 0.18 : 0.24);
      }
      if (step % 4 === 2) hitHat(ctx, musicBus, t, true, 0.088);
      else if (step % 2 === 0) hitHat(ctx, musicBus, t, false, 0.055);
    }
  }

  // 2) Chords + Bouncy Octave Bassline (clamped cleanly to 5.0s!)
  for (const ch of arr.chords) {
    const startOffset = ch.bar * barDur;
    if (startOffset >= totalSec - 0.05) continue;
    const chT = t0 + startOffset;
    const chDur = Math.min(barDur, totalSec - startOffset) - 0.03;

    if (arr.style === 'rnb') {
      playElectricPiano(ctx, musicBus, reverbBus, chT, chDur, ch.midis, 0.075);
      playChordPad(ctx, musicBus, reverbBus, chT, chDur, ch.midis, {
        sidechainSteps: kickTimes,
        stepDur,
        bright: arr.bright,
        gain: 0.045,
      });
    } else {
      playChordPad(ctx, musicBus, reverbBus, chT, chDur, ch.midis, {
        sidechainSteps: kickTimes,
        stepDur,
        bright: arr.bright,
        gain: 0.068,
      });
      if (startOffset + 6 * stepDur < totalSec - 0.08) {
        playElectricPiano(ctx, musicBus, reverbBus, chT + 6 * stepDur, stepDur * 2.5, ch.midis.slice(1), 0.048);
      }
    }

    const bassSteps = arr.style === 'rnb'
      ? [[0, 0, 4], [6, 0, 2], [8, 12, 2], [10, 0, 4]]
      : [[0, 0, 2], [2, 12, 1.5], [4, 0, 2], [6, 12, 1.5], [8, 0, 2], [10, 12, 1.5], [12, 0, 2], [14, 12, 1.5]];
    for (const [st, semi, len] of bassSteps) {
      if (startOffset + st * stepDur >= totalSec - 0.04) continue;
      playSynthBass(ctx, musicBus, chT + st * stepDur, stepDur * len, ch.bass + semi, 0.22);
    }
  }

  // 3) Catchy Sparkling K-Pop Melody Hook
  for (const [st, midi, lenSteps] of arr.hook) {
    if (st >= song.totalSteps) continue;
    playKpopPluck(
      ctx,
      musicBus,
      reverbBus,
      t0 + st * stepDur,
      Math.max(0.11, lenSteps * stepDur * 1.15),
      midi,
      0.135
    );
  }
}

// --- Real Recorded/Neural Human Crowd & Solo "Hey!" MP3 Sample Loader ---
const HEY_SAMPLE_URLS = {
  crowdShort1: '/audio/hey/crowd-short-1.mp3',
  crowdShort2: '/audio/hey/crowd-short-2.mp3',
  crowdLong: '/audio/hey/crowd-long.mp3',
  solo: [
    '/audio/hey/solo-1.mp3',
    '/audio/hey/solo-2.mp3',
    '/audio/hey/solo-3.mp3',
    '/audio/hey/solo-4.mp3',
    '/audio/hey/solo-5.mp3',
    '/audio/hey/solo-6.mp3',
    '/audio/hey/solo-7.mp3',
    '/audio/hey/solo-8.mp3',
  ],
};

const rawBytesCache = new Map();
const decodedCtxCache = new WeakMap();
let preloadPromise = null;
let crowdShortToggle = 0;

function getDecodedMap(ctx) {
  let map = decodedCtxCache.get(ctx);
  if (!map) {
    map = new Map();
    decodedCtxCache.set(ctx, map);
  }
  return map;
}

async function fetchSampleBytes(url) {
  if (rawBytesCache.has(url)) return rawBytesCache.get(url);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} loading ${url}`);
  const buf = await res.arrayBuffer();
  rawBytesCache.set(url, buf);
  return buf;
}

export async function preloadBeatHeySamples(explicitCtx = null) {
  const ctx = explicitCtx || audioEngine.ensureContext();
  if (!ctx) return false;
  const decoded = getDecodedMap(ctx);
  const allUrls = [
    HEY_SAMPLE_URLS.crowdShort1,
    HEY_SAMPLE_URLS.crowdShort2,
    HEY_SAMPLE_URLS.crowdLong,
    ...HEY_SAMPLE_URLS.solo,
  ];
  if (allUrls.every((u) => decoded.has(u))) return true;

  if (!preloadPromise) {
    preloadPromise = Promise.all(
      allUrls.map(async (url) => {
        try {
          const raw = await fetchSampleBytes(url);
          if (!decoded.has(url)) {
            const copy = raw.slice(0);
            const audioBuf = await ctx.decodeAudioData(copy);
            decoded.set(url, audioBuf);
          }
        } catch (err) {
          console.warn('[beatAudio] sample preload failed:', url, err?.message || err);
        }
      })
    ).finally(() => {
      preloadPromise = null;
    });
  }
  await preloadPromise;
  return decoded.has(HEY_SAMPLE_URLS.crowdShort1);
}

function playDecodedHeyBuffer(ctx, buf, dest, reverbBus, startTime, durSec, { gain = 0.9, pan = 0, rate = 1.0, fadeTail = 0.08 } = {}) {
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.playbackRate.setValueAtTime(rate, startTime);

  const g = ctx.createGain();
  const playDur = Math.max(0.12, Math.min(buf.duration / rate, durSec + fadeTail));
  g.gain.setValueAtTime(0.0001, startTime);
  g.gain.linearRampToValueAtTime(gain, startTime + 0.008);
  g.gain.setValueAtTime(gain * 0.95, Math.max(startTime + 0.015, startTime + playDur - fadeTail));
  g.gain.exponentialRampToValueAtTime(0.0001, startTime + playDur + 0.025);

  src.connect(g);
  const panNode = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  if (panNode) {
    panNode.pan.setValueAtTime(Math.max(-0.92, Math.min(0.92, pan)), startTime);
    g.connect(panNode);
    panNode.connect(dest);
    if (reverbBus) {
      const rs = ctx.createGain();
      rs.gain.value = 0.24;
      panNode.connect(rs);
      rs.connect(reverbBus);
    }
  } else {
    g.connect(dest);
    if (reverbBus) g.connect(reverbBus);
  }
  src.start(startTime);
  src.stop(startTime + playDur + 0.04);
}

function playAirFallback(ctx, dest, startTime, durSec, gain = 0.16) {
  const air = ctx.createBufferSource();
  air.buffer = getNoiseBuffer(ctx);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(1400, startTime);
  bp.Q.value = 1.2;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, startTime);
  g.gain.linearRampToValueAtTime(gain, startTime + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, startTime + Math.max(0.12, durSec));
  air.connect(bp);
  bp.connect(g);
  g.connect(dest);
  air.start(startTime);
  air.stop(startTime + Math.max(0.15, durSec + 0.03));
}

// --- Real Human Stadium Crowd Cheering "HEY!" / "HEEEEY!" ---
export function scheduleCrowdHey(ctx, vocalBus, reverbBus, startTime, durationSec, _rootMidi = 65, isLong = false) {
  const decoded = getDecodedMap(ctx);
  const url = isLong
    ? HEY_SAMPLE_URLS.crowdLong
    : (crowdShortToggle++ % 2 === 0 ? HEY_SAMPLE_URLS.crowdShort1 : HEY_SAMPLE_URLS.crowdShort2);
  const buf = decoded.get(url);

  if (buf) {
    const rate = isLong
      ? 0.98 + Math.random() * 0.04
      : 0.97 + Math.random() * 0.07;
    playDecodedHeyBuffer(ctx, buf, vocalBus, reverbBus, startTime, Math.max(0.22, durationSec), {
      gain: isLong ? 0.96 : 0.92,
      pan: 0,
      rate,
      fadeTail: isLong ? 0.16 : 0.11,
    });
    return;
  }
  playAirFallback(ctx, vocalBus, startTime, durationSec, 0.14);
}

// --- 8 Distinct Real Human Solo Player "Hey!" Profiles ---
export const PLAYER_VOICE_PROFILES = [
  { label: 'Andrew (M)', url: HEY_SAMPLE_URLS.solo[0] },
  { label: 'Aria (F)', url: HEY_SAMPLE_URLS.solo[1] },
  { label: 'Guy (M)', url: HEY_SAMPLE_URLS.solo[2] },
  { label: 'Jenny (F)', url: HEY_SAMPLE_URLS.solo[3] },
  { label: 'Ryan (M)', url: HEY_SAMPLE_URLS.solo[4] },
  { label: 'Sonia (F)', url: HEY_SAMPLE_URLS.solo[5] },
  { label: 'Eric (M)', url: HEY_SAMPLE_URLS.solo[6] },
  { label: 'Ava (F)', url: HEY_SAMPLE_URLS.solo[7] },
];

export function schedulePlayerSoloHey(
  ctx,
  vocalBus,
  reverbBus,
  startTime,
  durationSec,
  playerNumber = 1,
  panValue = 0,
  _baseRootMidi = 65,
  isLong = false
) {
  const decoded = getDecodedMap(ctx);
  const idx = (Math.max(1, playerNumber) - 1) % HEY_SAMPLE_URLS.solo.length;
  const buf = decoded.get(HEY_SAMPLE_URLS.solo[idx]) || decoded.get(HEY_SAMPLE_URLS.crowdShort1);

  if (buf) {
    playDecodedHeyBuffer(ctx, buf, vocalBus, reverbBus, startTime, Math.max(0.18, durationSec), {
      gain: isLong ? 0.85 : 0.8,
      pan: panValue,
      rate: isLong ? 0.86 : 0.99 + ((idx % 3) - 1) * 0.02,
      fadeTail: isLong ? 0.14 : 0.09,
    });
    return;
  }
  playAirFallback(ctx, vocalBus, startTime, durationSec, 0.1);
}

/**
 * Sample-accurate 5.0s K-Pop Base Music + real human crowd cheering "Hey!" + per-player solo voices!
 * Connects through mastering compressor & stereo stadium reverb straight to `audioEngine.masterGain`.
 */
export class BeatPlaybackSession {
  constructor() {
    this._gain = null;
    this._rafId = null;
    this._endTimer = null;
    this._active = false;
  }

  play({
    grooveId,
    notes = [],
    includeTrumpet = true,
    includeHeys,
    crowdGain = 1.0,
    playerReplayTracks = [],
    onProgress,
    onElapsed,
    onNoteActive,
    onComplete,
  }) {
    this.stop();
    const playHeys = includeHeys !== undefined ? includeHeys : includeTrumpet;

    const ctx = audioEngine.ensureContext();
    if (!ctx || !audioEngine.masterGain) {
      this._active = true;
      const start = performance.now();
      const tick = () => {
        if (!this._active) return;
        const elapsedMs = performance.now() - start;
        const p = Math.max(0, Math.min(1, elapsedMs / BEAT_DURATION_MS));
        onProgress?.(p, elapsedMs);
        onElapsed?.(elapsedMs);
        const curNote = playHeys ? notes.find((n) => elapsedMs >= n.startMs && elapsedMs <= n.endMs) || null : null;
        onNoteActive?.(curNote);
        if (elapsedMs >= BEAT_DURATION_MS) {
          this.stop();
          onComplete?.();
          return;
        }
        this._rafId = requestAnimationFrame(tick);
      };
      this._rafId = requestAnimationFrame(tick);
      return;
    }

    const song = KPOP_SONGS.find((s) => s.id === grooveId) || KPOP_SONGS[0];

    // Master output bus with warm pop compression + isolated session stadium reverb
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.95, ctx.currentTime);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -12;
    comp.knee.value = 12;
    comp.ratio.value = 4;
    comp.attack.value = 0.004;
    comp.release.value = 0.14;
    comp.connect(bus);
    bus.connect(audioEngine.masterGain);

    const reverbSend = ctx.createGain();
    reverbSend.gain.value = 0.34;
    const reverbNode = ctx.createConvolver();
    reverbNode.buffer = getStadiumReverbIr(ctx);
    reverbSend.connect(reverbNode);
    reverbNode.connect(comp);

    const musicBus = ctx.createGain();
    musicBus.gain.setValueAtTime(1.0, ctx.currentTime);
    musicBus.connect(comp);

    const vocalBus = ctx.createGain();
    vocalBus.gain.setValueAtTime(Math.max(0, Math.min(1.5, crowdGain)), ctx.currentTime);
    vocalBus.connect(comp);

    const soloBus = ctx.createGain();
    soloBus.gain.setValueAtTime(0.92, ctx.currentTime);
    soloBus.connect(comp);

    this._gain = bus;
    this._active = true;

    const t0 = ctx.currentTime + 0.04;
    scheduleKpopSong(ctx, musicBus, reverbSend, grooveId, t0);

    if (playHeys && notes.length > 0) {
      for (const n of notes) {
        const s = t0 + n.startMs / 1000;
        const durSec = (n.endMs - n.startMs) / 1000;
        musicBus.gain.setTargetAtTime(0.76, s, 0.02);
        musicBus.gain.setTargetAtTime(1.0, s + durSec, 0.09);

        scheduleCrowdHey(ctx, vocalBus, reverbSend, s, durSec, n.noteMidi || song.keyRootMidi, Boolean(n.isLong || durSec >= 0.34));
      }
    }

    // In Result Replay: every player shouts their OWN distinct voice whenever THEIR avatar moved!
    if (Array.isArray(playerReplayTracks) && playerReplayTracks.length > 0) {
      for (const tr of playerReplayTracks) {
        const events = Array.isArray(tr.events) ? tr.events : [];
        const pNum = tr.number || 1;
        const pan = typeof tr.pan === 'number' ? tr.pan : 0;
        for (const ev of events) {
          const s = t0 + Math.max(0, ev.startMs) / 1000;
          const durSec = Math.max(0.11, (ev.endMs - ev.startMs) / 1000);
          schedulePlayerSoloHey(
            ctx,
            soloBus,
            reverbSend,
            s,
            durSec,
            pNum,
            pan,
            song.keyRootMidi,
            durSec >= 0.34
          );
        }
      }
    }

    const tick = () => {
      if (!this._active) return;
      const elapsedMs = Math.max(0, (ctx.currentTime - t0) * 1000);
      const progress = Math.max(0, Math.min(1, elapsedMs / BEAT_DURATION_MS));
      onProgress?.(progress, elapsedMs);
      onElapsed?.(elapsedMs);
      if (playHeys) {
        const activeNote = notes.find((n) => elapsedMs >= n.startMs && elapsedMs <= n.endMs) || null;
        onNoteActive?.(activeNote);
      } else {
        onNoteActive?.(null);
      }
      if (elapsedMs >= BEAT_DURATION_MS + 60) {
        this.stop();
        onComplete?.();
        return;
      }
      this._rafId = requestAnimationFrame(tick);
    };
    this._rafId = requestAnimationFrame(tick);

    this._endTimer = setTimeout(() => {
      if (this._active) {
        this.stop();
        onComplete?.();
      }
    }, BEAT_DURATION_MS + 240);
  }

  stop() {
    this._active = false;
    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    if (this._endTimer) {
      clearTimeout(this._endTimer);
      this._endTimer = null;
    }
    if (this._gain) {
      const bus = this._gain;
      this._gain = null;
      try {
        const ctx = bus.context;
        bus.gain.cancelScheduledValues(ctx.currentTime);
        bus.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.015);
        setTimeout(() => {
          try { bus.disconnect(); } catch {}
        }, 80);
      } catch {
        try { bus.disconnect(); } catch {}
      }
    }
  }
}
