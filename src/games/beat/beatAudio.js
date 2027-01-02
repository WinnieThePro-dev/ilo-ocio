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

// --- 5 Catchy K-Pop Song Arrangements (Full Drums + Sidechained Chords + Synth Bass + Hook!) ---
const SONG_ARRANGEMENTS = {
  royalpop: {
    // Candy Crush Pop — F Major bright dance-pop (Bbmaj7 -> C7 -> Am7 -> Dm7)
    chords: [
      { bar: 0, midis: [58, 62, 65, 69], bass: 46 },
      { bar: 1, midis: [60, 64, 67, 70], bass: 48 },
      { bar: 2, midis: [57, 60, 64, 67], bass: 45 },
      { bar: 3, midis: [62, 65, 69, 72], bass: 50 },
    ],
    // Catchy chorus pluck hook [stepIndex, midi, lenSteps]
    hook: [
      [0, 74, 2], [3, 77, 2], [6, 74, 2], [8, 72, 2], [11, 74, 2], [14, 72, 2],
      [16, 76, 2], [19, 79, 2], [22, 76, 2], [24, 74, 2], [27, 72, 2], [30, 70, 2],
      [32, 72, 2], [35, 76, 2], [38, 79, 2], [40, 76, 2], [43, 72, 2], [46, 76, 2],
      [48, 77, 2], [51, 74, 2], [54, 72, 2], [56, 74, 2], [59, 77, 2], [61, 81, 3],
    ],
    style: 'dance',
    bright: 2600,
  },
  seoulfunk: {
    // Midnight Disco — G Minor nu-disco funk (Gm9 -> C13 -> Fmaj7 -> D7)
    chords: [
      { bar: 0, midis: [55, 58, 62, 65, 69], bass: 43 },
      { bar: 1, midis: [60, 64, 67, 70, 74], bass: 48 },
      { bar: 2, midis: [53, 57, 60, 64], bass: 41 },
      { bar: 3, midis: [62, 66, 69, 72], bass: 50 },
    ],
    hook: [
      [0, 74, 2], [2, 77, 1], [4, 79, 2], [7, 77, 2], [10, 74, 2], [14, 72, 2],
      [16, 76, 2], [18, 79, 2], [22, 81, 2], [24, 79, 2], [28, 76, 2], [30, 74, 2],
      [32, 72, 2], [35, 74, 2], [38, 77, 2], [40, 81, 2], [44, 77, 2], [46, 74, 2],
      [48, 78, 2], [51, 74, 2], [54, 72, 2], [56, 74, 2], [60, 78, 2], [62, 81, 2],
    ],
    style: 'disco',
    bright: 2800,
  },
  dreamyrnb: {
    // Velvet Groove — Eb Major silky K-pop R&B (3 bars = 48 steps, Abmaj7 -> Gm7 -> Fm9/Bb13)
    chords: [
      { bar: 0, midis: [56, 60, 63, 67], bass: 44 },
      { bar: 1, midis: [55, 58, 62, 65], bass: 43 },
      { bar: 2, midis: [53, 56, 60, 63, 67], bass: 41 },
    ],
    hook: [
      [0, 75, 3], [4, 72, 2], [6, 75, 3], [10, 79, 3], [14, 77, 2],
      [16, 74, 3], [20, 70, 2], [22, 74, 3], [26, 75, 3], [30, 72, 2],
      [32, 72, 3], [36, 75, 2], [38, 77, 2], [40, 79, 3], [44, 82, 4],
    ],
    style: 'rnb',
    bright: 1900,
  },
  hypercrush: {
    // Cyber Crush — A Minor high-energy girl-crush (Am -> F -> C -> E7)
    chords: [
      { bar: 0, midis: [57, 60, 64, 69], bass: 45 },
      { bar: 1, midis: [53, 57, 60, 64], bass: 41 },
      { bar: 2, midis: [60, 64, 67, 72], bass: 48 },
      { bar: 3, midis: [52, 56, 59, 62], bass: 40 },
    ],
    hook: [
      [0, 81, 1], [2, 76, 1], [4, 79, 2], [6, 76, 2], [8, 81, 1], [10, 76, 1], [12, 74, 2], [14, 76, 2],
      [16, 77, 1], [18, 72, 1], [20, 76, 2], [22, 72, 2], [24, 77, 2], [28, 76, 2], [30, 72, 2],
      [32, 79, 1], [34, 76, 1], [36, 81, 2], [38, 79, 2], [40, 76, 2], [44, 79, 2], [46, 76, 2],
      [48, 80, 2], [50, 76, 2], [52, 79, 2], [56, 80, 2], [59, 83, 2], [62, 81, 2],
    ],
    style: 'crush',
    bright: 3100,
  },
  sunshine: {
    // Bubblegum Bounce — C Major upbeat bubbly chorus (Fmaj7 -> G6 -> Em7 -> Am9)
    chords: [
      { bar: 0, midis: [53, 57, 60, 64], bass: 41 },
      { bar: 1, midis: [55, 59, 62, 64], bass: 43 },
      { bar: 2, midis: [52, 55, 59, 62], bass: 40 },
      { bar: 3, midis: [57, 60, 64, 67, 71], bass: 45 },
    ],
    hook: [
      [0, 72, 2], [2, 76, 2], [4, 79, 2], [6, 76, 1], [8, 77, 2], [11, 76, 2], [14, 72, 2],
      [16, 74, 2], [18, 79, 2], [20, 81, 2], [22, 79, 2], [24, 76, 2], [28, 74, 2], [30, 72, 2],
      [32, 76, 2], [35, 79, 2], [38, 83, 2], [40, 79, 2], [44, 76, 2], [46, 74, 2],
      [48, 72, 2], [50, 76, 2], [52, 79, 2], [55, 81, 2], [58, 79, 2], [61, 84, 3],
    ],
    style: 'dance',
    bright: 2700,
  },
};

function scheduleKpopSong(ctx, musicBus, reverbBus, songId, t0) {
  const song = KPOP_SONGS.find((s) => s.id === songId) || KPOP_SONGS[0];
  const arr = SONG_ARRANGEMENTS[song.id] || SONG_ARRANGEMENTS.royalpop;
  const stepDur = BEAT_DURATION_MS / 1000 / song.totalSteps;
  const barDur = stepDur * 16;

  // 1) Drums + collect exact kick times for lush sidechain pump
  const kickTimes = [];
  for (let i = 0; i < song.totalSteps; i++) {
    const step = i % 16;
    const t = t0 + i * stepDur;
    const isLastTwo = i >= song.totalSteps - 2;

    if (i === 0 || i === 32) {
      hitCrash(ctx, musicBus, reverbBus, t, 0.08);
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
      // Bright dance-pop / bubblegum bounce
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

  // 2) Chords + Bouncy Octave Bassline
  for (const ch of arr.chords) {
    const chT = t0 + ch.bar * barDur;
    if (arr.style === 'rnb') {
      playElectricPiano(ctx, musicBus, reverbBus, chT, barDur - 0.04, ch.midis, 0.075);
      playChordPad(ctx, musicBus, reverbBus, chT, barDur - 0.04, ch.midis, {
        sidechainSteps: kickTimes,
        stepDur,
        bright: arr.bright,
        gain: 0.045,
      });
    } else {
      playChordPad(ctx, musicBus, reverbBus, chT, barDur - 0.04, ch.midis, {
        sidechainSteps: kickTimes,
        stepDur,
        bright: arr.bright,
        gain: 0.068,
      });
      // Bright chord stab accent on beat 2.5
      playElectricPiano(ctx, musicBus, reverbBus, chT + 6 * stepDur, stepDur * 2.5, ch.midis.slice(1), 0.048);
    }

    // Bouncy K-pop synth bass pattern (root + octave jump!)
    const bassSteps = arr.style === 'rnb'
      ? [[0, 0, 4], [6, 0, 2], [8, 12, 2], [10, 0, 4]]
      : [[0, 0, 2], [2, 12, 1.5], [4, 0, 2], [6, 12, 1.5], [8, 0, 2], [10, 12, 1.5], [12, 0, 2], [14, 12, 1.5]];
    for (const [st, semi, len] of bassSteps) {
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

// --- Realistic 12-Voice Stadium Crowd Cheering "HEY!" / "HEEEEY!" Synthesizer ---
export function scheduleCrowdHey(ctx, vocalBus, reverbBus, startTime, durationSec, rootMidi = 65, isLong = false) {
  const dur = Math.max(0.11, durationSec);
  const voiceCount = 12;
  const noiseBuf = getNoiseBuffer(ctx);

  // Subtle hype crowd clap / stadium air burst on shout onset
  const air = ctx.createBufferSource();
  air.buffer = noiseBuf;
  const airBp = ctx.createBiquadFilter();
  airBp.type = 'bandpass';
  airBp.frequency.setValueAtTime(1950, startTime);
  airBp.Q.value = 0.85;
  const airG = ctx.createGain();
  airG.gain.setValueAtTime(0.0001, startTime);
  airG.gain.linearRampToValueAtTime(0.14, startTime + 0.012);
  airG.gain.exponentialRampToValueAtTime(0.0001, startTime + Math.min(0.11, dur * 0.6));
  air.connect(airBp);
  airBp.connect(airG);
  airG.connect(vocalBus);
  if (reverbBus) airG.connect(reverbBus);
  air.start(startTime);
  air.stop(startTime + 0.14);

  // Harmonized stadium shout chord degrees (root, +5th, +octave)
  const harmOffsets = [0, 0, 0, 7, 7, 12];

  for (let v = 0; v < voiceCount; v++) {
    const isFemale = v >= 6;
    const stagger = (v / voiceCount) * 0.022 + Math.random() * 0.008; // natural 0..28ms human onset spread
    const t = startTime + stagger;
    const vDur = Math.max(0.095, dur - stagger * 0.55 + (Math.random() - 0.5) * 0.018);

    // Pitch & formant scaling per voice
    const baseMidi = rootMidi - (isFemale ? 0 : 12) + harmOffsets[v % harmOffsets.length];
    const targetHz = midiToHz(baseMidi + (Math.random() - 0.5) * 0.28);
    const formantScale = isFemale
      ? 1.12 + (v - 6) * 0.022
      : 0.94 + v * 0.018;

    // 1) Breath aspiration "[h]" attack (28..45ms)
    const hDur = isLong ? 0.044 : 0.028;
    const hSrc = ctx.createBufferSource();
    hSrc.buffer = noiseBuf;
    const hBp = ctx.createBiquadFilter();
    hBp.type = 'bandpass';
    hBp.frequency.setValueAtTime((1750 + Math.random() * 550) * (isFemale ? 1.12 : 0.96), t);
    hBp.Q.value = 1.6;
    const hG = ctx.createGain();
    hG.gain.setValueAtTime(0.0001, t);
    hG.gain.linearRampToValueAtTime(0.032, t + 0.008);
    hG.gain.exponentialRampToValueAtTime(0.0001, t + hDur);
    hSrc.connect(hBp);
    hBp.connect(hG);

    // 2) Glottal excitation source (sawtooth + triangle + faint vocal breath noise)
    const glottalBus = ctx.createGain();
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'triangle';

    // Energetic crowd shout scoop (-1.5 semitones -> target -> cheerful slight tail drop!)
    osc1.frequency.setValueAtTime(targetHz * 0.917, t);
    osc1.frequency.exponentialRampToValueAtTime(targetHz, t + 0.032);
    osc2.frequency.setValueAtTime(targetHz * 0.917, t);
    osc2.frequency.exponentialRampToValueAtTime(targetHz, t + 0.032);
    if (vDur > 0.14) {
      const dropStart = t + vDur * 0.82;
      osc1.frequency.setValueAtTime(targetHz, dropStart);
      osc1.frequency.exponentialRampToValueAtTime(targetHz * (isLong ? 0.96 : 0.93), t + vDur);
      osc2.frequency.setValueAtTime(targetHz, dropStart);
      osc2.frequency.exponentialRampToValueAtTime(targetHz * (isLong ? 0.96 : 0.93), t + vDur);
    }

    // Group vibrato on sustained "HEEEEY!" (> 280ms)
    if (vDur > 0.28) {
      const lfo = ctx.createOscillator();
      const lfoG = ctx.createGain();
      lfo.frequency.setValueAtTime(5.2 + Math.random() * 1.0, t);
      lfoG.gain.setValueAtTime(0.0001, t);
      lfoG.gain.linearRampToValueAtTime(targetHz * 0.014, t + 0.14);
      lfo.connect(lfoG);
      lfoG.connect(osc1.frequency);
      lfoG.connect(osc2.frequency);
      lfo.start(t);
      lfo.stop(t + vDur + 0.04);
    }

    const vBreath = ctx.createBufferSource();
    vBreath.buffer = noiseBuf;
    vBreath.loop = true;
    const vbG = ctx.createGain();
    vbG.gain.value = 0.085;
    vBreath.connect(vbG);
    vbG.connect(glottalBus);
    osc1.connect(glottalBus);
    osc2.connect(glottalBus);

    // 3) 3-Formant Diphthong Vocal Tract ([e] -> [ɪ] for unmistakable "HEY!")
    const sweepStart = t + Math.min(0.06, vDur * 0.18);
    const sweepEnd = t + Math.min(vDur * 0.88, isLong ? vDur * 0.72 : vDur * 0.82);

    const formants = [
      { f0: 540 * formantScale, f1: 385 * formantScale, q: 5.5, g: 1.0 },
      { f0: 1820 * formantScale, f1: 2340 * formantScale, q: 7.0, g: 0.68 },
      { f0: 2780 * formantScale, f1: 2880 * formantScale, q: 8.5, g: 0.34 },
    ];

    const voiceOut = ctx.createGain();
    voiceOut.gain.setValueAtTime(0.0001, t);
    voiceOut.gain.linearRampToValueAtTime(0.11, t + 0.022);
    voiceOut.gain.setValueAtTime(0.098, Math.max(t + 0.025, t + vDur - 0.042));
    voiceOut.gain.exponentialRampToValueAtTime(0.0001, t + vDur + 0.02);

    for (const fm of formants) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = fm.q;
      bp.frequency.setValueAtTime(fm.f0, t);
      bp.frequency.setValueAtTime(fm.f0, sweepStart);
      bp.frequency.exponentialRampToValueAtTime(fm.f1, Math.max(sweepStart + 0.03, sweepEnd));
      const fg = ctx.createGain();
      fg.gain.value = fm.g;
      glottalBus.connect(bp);
      bp.connect(fg);
      fg.connect(voiceOut);
    }

    hG.connect(voiceOut);

    // Wide concert crowd stereo panning
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (pan) {
      pan.pan.setValueAtTime(-0.65 + (v / (voiceCount - 1)) * 1.3, t);
      voiceOut.connect(pan);
      pan.connect(vocalBus);
      if (reverbBus) {
        const rs = ctx.createGain();
        rs.gain.value = 0.28;
        pan.connect(rs);
        rs.connect(reverbBus);
      }
    } else {
      voiceOut.connect(vocalBus);
      if (reverbBus) voiceOut.connect(reverbBus);
    }

    hSrc.start(t);
    hSrc.stop(t + hDur + 0.02);
    vBreath.start(t);
    vBreath.stop(t + vDur + 0.03);
    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + vDur + 0.03);
    osc2.stop(t + vDur + 0.03);
  }
}

// --- 8 Distinct Solo Player "Hey!" Voice Profiles (different gender, pitch & formant timbre!) ---
export const PLAYER_VOICE_PROFILES = [
  { label: 'M-Baritone', pitchOffset: -7, formantScale: 0.84, bright: 1.0 },
  { label: 'F-Soprano', pitchOffset: 12, formantScale: 1.22, bright: 1.15 },
  { label: 'M-Tenor', pitchOffset: -2, formantScale: 0.96, bright: 1.08 },
  { label: 'F-Alto', pitchOffset: 5, formantScale: 1.12, bright: 1.02 },
  { label: 'M-Bass', pitchOffset: -12, formantScale: 0.78, bright: 0.95 },
  { label: 'F-Pop', pitchOffset: 9, formantScale: 1.18, bright: 1.18 },
  { label: 'M-Bright', pitchOffset: 2, formantScale: 1.01, bright: 1.12 },
  { label: 'F-Sweet', pitchOffset: 15, formantScale: 1.26, bright: 1.2 },
];

export function schedulePlayerSoloHey(
  ctx,
  vocalBus,
  reverbBus,
  startTime,
  durationSec,
  playerNumber = 1,
  panValue = 0,
  baseRootMidi = 65,
  isLong = false
) {
  const dur = Math.max(0.11, durationSec);
  const profile = PLAYER_VOICE_PROFILES[(Math.max(1, playerNumber) - 1) % PLAYER_VOICE_PROFILES.length];
  const noiseBuf = getNoiseBuffer(ctx);
  const targetHz = midiToHz(baseRootMidi + profile.pitchOffset);
  const fs = profile.formantScale;

  // Breath "[h]" attack
  const hDur = isLong ? 0.048 : 0.03;
  const hSrc = ctx.createBufferSource();
  hSrc.buffer = noiseBuf;
  const hBp = ctx.createBiquadFilter();
  hBp.type = 'bandpass';
  hBp.frequency.setValueAtTime(1850 * fs, startTime);
  hBp.Q.value = 1.6;
  const hG = ctx.createGain();
  hG.gain.setValueAtTime(0.0001, startTime);
  hG.gain.linearRampToValueAtTime(0.09, startTime + 0.008);
  hG.gain.exponentialRampToValueAtTime(0.0001, startTime + hDur);
  hSrc.connect(hBp);
  hBp.connect(hG);

  // Expressive solo glottal source
  const glottalBus = ctx.createGain();
  const o1 = ctx.createOscillator();
  const o2 = ctx.createOscillator();
  o1.type = 'sawtooth';
  o2.type = 'triangle';
  o1.frequency.setValueAtTime(targetHz * 0.90, startTime);
  o1.frequency.exponentialRampToValueAtTime(targetHz, startTime + 0.035);
  o2.frequency.setValueAtTime(targetHz * 0.90, startTime);
  o2.frequency.exponentialRampToValueAtTime(targetHz, startTime + 0.035);

  if (dur > 0.14) {
    const dropAt = startTime + dur * 0.8;
    o1.frequency.setValueAtTime(targetHz, dropAt);
    o1.frequency.exponentialRampToValueAtTime(targetHz * (isLong ? 0.955 : 0.92), startTime + dur);
    o2.frequency.setValueAtTime(targetHz, dropAt);
    o2.frequency.exponentialRampToValueAtTime(targetHz * (isLong ? 0.955 : 0.92), startTime + dur);
  }
  if (dur > 0.25) {
    const lfo = ctx.createOscillator();
    const lfoG = ctx.createGain();
    lfo.frequency.setValueAtTime(5.6 + ((playerNumber % 3) * 0.45), startTime);
    lfoG.gain.setValueAtTime(0.0001, startTime);
    lfoG.gain.linearRampToValueAtTime(targetHz * 0.017, startTime + 0.12);
    lfo.connect(lfoG);
    lfoG.connect(o1.frequency);
    lfoG.connect(o2.frequency);
    lfo.start(startTime);
    lfo.stop(startTime + dur + 0.04);
  }

  const vBreath = ctx.createBufferSource();
  vBreath.buffer = noiseBuf;
  vBreath.loop = true;
  const vbG = ctx.createGain();
  vbG.gain.value = 0.07;
  vBreath.connect(vbG);
  vbG.connect(glottalBus);
  o1.connect(glottalBus);
  o2.connect(glottalBus);

  // Clear solo [e] -> [ɪ] diphthong formants
  const sweepStart = startTime + Math.min(0.055, dur * 0.18);
  const sweepEnd = startTime + Math.min(dur * 0.9, isLong ? dur * 0.72 : dur * 0.82);
  const voiceOut = ctx.createGain();
  voiceOut.gain.setValueAtTime(0.0001, startTime);
  voiceOut.gain.linearRampToValueAtTime(0.28, startTime + 0.02);
  voiceOut.gain.setValueAtTime(0.25, Math.max(startTime + 0.024, startTime + dur - 0.04));
  voiceOut.gain.exponentialRampToValueAtTime(0.0001, startTime + dur + 0.025);

  [
    { f0: 540 * fs, f1: 380 * fs, q: 5.0, g: 1.0 },
    { f0: 1840 * fs, f1: 2360 * fs, q: 6.8, g: 0.72 * profile.bright },
    { f0: 2790 * fs, f1: 2900 * fs, q: 8.2, g: 0.36 * profile.bright },
  ].forEach((fm) => {
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = fm.q;
    bp.frequency.setValueAtTime(fm.f0, startTime);
    bp.frequency.setValueAtTime(fm.f0, sweepStart);
    bp.frequency.exponentialRampToValueAtTime(fm.f1, Math.max(sweepStart + 0.028, sweepEnd));
    const fg = ctx.createGain();
    fg.gain.value = fm.g;
    glottalBus.connect(bp);
    bp.connect(fg);
    fg.connect(voiceOut);
  });
  hG.connect(voiceOut);

  const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  if (pan) {
    pan.pan.setValueAtTime(Math.max(-0.9, Math.min(0.9, panValue)), startTime);
    voiceOut.connect(pan);
    pan.connect(vocalBus);
    if (reverbBus) {
      const rs = ctx.createGain();
      rs.gain.value = 0.24;
      pan.connect(rs);
      rs.connect(reverbBus);
    }
  } else {
    voiceOut.connect(vocalBus);
    if (reverbBus) voiceOut.connect(reverbBus);
  }

  hSrc.start(startTime);
  hSrc.stop(startTime + hDur + 0.02);
  vBreath.start(startTime);
  vBreath.stop(startTime + dur + 0.04);
  o1.start(startTime);
  o2.start(startTime);
  o1.stop(startTime + dur + 0.04);
  o2.stop(startTime + dur + 0.04);
}

/**
 * Sample-accurate 7.0s K-Pop Base Music + optional 12-Voice Crowd Cheering "Hey!" + per-player solo voices!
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
