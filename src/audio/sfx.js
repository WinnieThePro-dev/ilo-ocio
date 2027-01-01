// Bespoke procedural Web Audio SFX inspired by Nintendo Switch & Apple UI feedback!

function now(ctx) {
  return ctx.currentTime;
}

function makeGain(ctx, value = 0.2) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(value, now(ctx));
  return g;
}

function playTone(ctx, dest, { type = 'sine', freq = 440, endFreq = null, start = 0, duration = 0.14, gain = 0.18, attack = 0.008 }) {
  const t = now(ctx) + start;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (endFreq !== null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + duration);
  }
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  osc.connect(g);
  g.connect(dest);
  osc.start(t);
  osc.stop(t + duration + 0.02);
}

function playNoise(ctx, dest, { start = 0, duration = 0.1, gain = 0.08, freq = 1800, type = 'bandpass', q = 1.5 }) {
  const bufferSize = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.setValueAtTime(freq, now(ctx) + start);
  filter.Q.setValueAtTime(q, now(ctx) + start);

  const g = ctx.createGain();
  const t = now(ctx) + start;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + duration);

  src.connect(filter);
  filter.connect(g);
  g.connect(dest);
  src.start(t);
  src.stop(t + duration + 0.02);
}

export const SFX = {
  // Subtle Apple/Switch hover tick
  hover(ctx, dest) {
    playTone(ctx, dest, { type: 'triangle', freq: 880, endFreq: 1080, duration: 0.04, gain: 0.06, attack: 0.004 });
  },

  // Juicy Nintendo Switch button press pop
  click(ctx, dest) {
    playTone(ctx, dest, { type: 'sine', freq: 540, endFreq: 860, duration: 0.075, gain: 0.18, attack: 0.004 });
    playTone(ctx, dest, { type: 'triangle', freq: 1120, endFreq: 640, duration: 0.055, gain: 0.07, attack: 0.003 });
  },

  // Heavy juicy Start button confirmation
  startPress(ctx, dest) {
    playTone(ctx, dest, { type: 'triangle', freq: 392, endFreq: 523.25, duration: 0.12, gain: 0.22 });
    playTone(ctx, dest, { type: 'sine', freq: 523.25, endFreq: 784, start: 0.06, duration: 0.18, gain: 0.24 });
    playTone(ctx, dest, { type: 'sine', freq: 1046.5, start: 0.11, duration: 0.26, gain: 0.15 });
  },

  // Toggle switch snap (like Switch Joy-Con click!)
  toggle(ctx, dest, isOn) {
    if (isOn) {
      playTone(ctx, dest, { type: 'sine', freq: 620, endFreq: 980, duration: 0.07, gain: 0.16 });
      playTone(ctx, dest, { type: 'triangle', freq: 1240, start: 0.04, duration: 0.06, gain: 0.08 });
    } else {
      playTone(ctx, dest, { type: 'sine', freq: 720, endFreq: 420, duration: 0.08, gain: 0.15 });
    }
  },

  // Modal open / close swoosh
  modalOpen(ctx, dest) {
    playNoise(ctx, dest, { duration: 0.12, gain: 0.05, freq: 1400, q: 1.0 });
    playTone(ctx, dest, { type: 'sine', freq: 440, endFreq: 740, duration: 0.12, gain: 0.12 });
  },
  modalClose(ctx, dest) {
    playTone(ctx, dest, { type: 'sine', freq: 620, endFreq: 320, duration: 0.1, gain: 0.11 });
  },

  // Mac trackpad tactile haptic click sound
  trackpadTap(ctx, dest) {
    playNoise(ctx, dest, { duration: 0.018, gain: 0.09, freq: 2600, q: 2.2 });
    playTone(ctx, dest, { type: 'sine', freq: 180, endFreq: 90, duration: 0.032, gain: 0.15, attack: 0.002 });
  },

  // --- Intro Logo Assembly Personality SFX ---

  // Letter chunks sliding & string-arrow spinning in
  letterSlide(ctx, dest, pitch = 1) {
    playNoise(ctx, dest, { duration: 0.14, gain: 0.06, freq: 950 * pitch, q: 1.2 });
    playTone(ctx, dest, { type: 'triangle', freq: 220 * pitch, endFreq: 420 * pitch, duration: 0.16, gain: 0.14 });
  },
  letterArrow(ctx, dest, pitch = 1) {
    playNoise(ctx, dest, { duration: 0.16, gain: 0.08, freq: 1850 * pitch, q: 2.0 });
    playTone(ctx, dest, { type: 'triangle', freq: 320 * pitch, endFreq: 980 * pitch, duration: 0.14, gain: 0.11, attack: 0.004 });
  },
  letterSpin(ctx, dest, pitch = 1) {
    playTone(ctx, dest, { type: 'sine', freq: 440 * pitch, endFreq: 780 * pitch, duration: 0.13, gain: 0.12, attack: 0.005 });
    playTone(ctx, dest, { type: 'triangle', freq: 880 * pitch, endFreq: 520 * pitch, start: 0.06, duration: 0.11, gain: 0.07 });
    playNoise(ctx, dest, { start: 0.02, duration: 0.11, gain: 0.04, freq: 2600 * pitch, q: 1.5 });
  },
  letterSnap(ctx, dest, pitch = 1) {
    playTone(ctx, dest, { type: 'sine', freq: 340 * pitch, endFreq: 190 * pitch, duration: 0.08, gain: 0.22, attack: 0.003 });
    playTone(ctx, dest, { type: 'triangle', freq: 680 * pitch, endFreq: 860 * pitch, duration: 0.06, gain: 0.09, attack: 0.003 });
  },
  // Lush instrumental orchestral chord fanfare for logo lock-in (zero voice!)
  introFanfare(ctx, dest) {
    // Punchy timpani thump
    playTone(ctx, dest, { type: 'sine', freq: 146.83, endFreq: 65.41, duration: 0.42, gain: 0.34, attack: 0.004 });
    // Warm orchestral chord swell (C major 9 rising shimmer)
    const brass = [261.63, 329.63, 392.0, 493.88, 587.33];
    brass.forEach((f, i) => {
      const t = now(ctx) + i * 0.02;
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc1.type = 'sawtooth';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(f, t);
      osc2.frequency.setValueAtTime(f * 2, t);
      osc1.detune.setValueAtTime((i % 2 === 0 ? -1 : 1) * 5, t);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(900, t);
      lp.frequency.exponentialRampToValueAtTime(3400, t + 0.14);
      lp.frequency.exponentialRampToValueAtTime(1400, t + 0.95);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.085, t + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.05);
      osc1.connect(lp);
      osc2.connect(lp);
      lp.connect(g);
      g.connect(dest);
      osc1.start(t);
      osc2.start(t);
      osc1.stop(t + 1.1);
      osc2.stop(t + 1.1);
    });
    // Sparkling bell crest
    [1046.5, 1318.51, 1567.98].forEach((f, i) => {
      playTone(ctx, dest, { type: 'sine', freq: f, start: 0.08 + i * 0.05, duration: 0.55, gain: 0.09, attack: 0.004 });
    });
    playNoise(ctx, dest, { duration: 0.22, gain: 0.055, freq: 4200, type: 'highpass' });
  },

  // Ball #1: Orange (The Hyper One) — fast zip + double boing!
  ballOrange(ctx, dest) {
    playNoise(ctx, dest, { duration: 0.16, gain: 0.09, freq: 2200, q: 1.6 });
    playTone(ctx, dest, { type: 'triangle', freq: 360, endFreq: 1180, duration: 0.14, gain: 0.16 });
    playTone(ctx, dest, { type: 'sine', freq: 660, endFreq: 940, start: 0.2, duration: 0.09, gain: 0.19 });
    playTone(ctx, dest, { type: 'sine', freq: 880, endFreq: 1320, start: 0.3, duration: 0.11, gain: 0.16 });
  },

  // Ball #2: Pink (The Graceful Diva) — dreamy harp glide + sparkle wink
  ballPink(ctx, dest) {
    const notes = [659.25, 830.61, 987.77, 1318.51];
    notes.forEach((f, i) => {
      playTone(ctx, dest, { type: 'sine', freq: f, start: i * 0.055, duration: 0.28, gain: 0.11, attack: 0.01 });
    });
    playTone(ctx, dest, { type: 'sine', freq: 1760, endFreq: 2093, start: 0.28, duration: 0.14, gain: 0.09 });
  },

  // Ball #3: Blue (The Heavy/Chill One) — falling slide + chunky thud + wobble
  ballBlue(ctx, dest) {
    playTone(ctx, dest, { type: 'sine', freq: 680, endFreq: 180, duration: 0.22, gain: 0.14 });
    // Chunky thud
    playTone(ctx, dest, { type: 'sine', freq: 155, endFreq: 48, start: 0.22, duration: 0.19, gain: 0.36, attack: 0.003 });
    playNoise(ctx, dest, { start: 0.22, duration: 0.07, gain: 0.11, freq: 520, type: 'lowpass' });
    // Wobble
    playTone(ctx, dest, { type: 'triangle', freq: 190, endFreq: 245, start: 0.33, duration: 0.11, gain: 0.12 });
  },

  // Ball #4: Mint (The Shy/Sneaky One) — tiptoe plucks + startled squeak + snug pop!
  ballMint(ctx, dest) {
    playTone(ctx, dest, { type: 'sine', freq: 520, start: 0.0, duration: 0.05, gain: 0.1 });
    playTone(ctx, dest, { type: 'sine', freq: 587, start: 0.1, duration: 0.05, gain: 0.1 });
    playTone(ctx, dest, { type: 'sine', freq: 659, start: 0.2, duration: 0.05, gain: 0.1 });
    playTone(ctx, dest, { type: 'triangle', freq: 1040, endFreq: 1480, start: 0.32, duration: 0.09, gain: 0.13 });
    playTone(ctx, dest, { type: 'sine', freq: 784, endFreq: 1046.5, start: 0.42, duration: 0.11, gain: 0.16 });
  },

  // Spider-Verse impact lock-in shimmer
  logoLockIn(ctx, dest) {
    playTone(ctx, dest, { type: 'sine', freq: 130.81, endFreq: 65.4, duration: 0.35, gain: 0.3, attack: 0.005 });
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      playTone(ctx, dest, { type: 'triangle', freq: f, start: i * 0.025, duration: 0.55, gain: 0.1 });
    });
    playNoise(ctx, dest, { duration: 0.16, gain: 0.07, freq: 3800, type: 'highpass' });
  },

  // Button pop-in
  btnPop(ctx, dest, idx = 0) {
    const f = [440, 523.25, 659.25][idx % 3];
    playTone(ctx, dest, { type: 'sine', freq: f * 0.8, endFreq: f * 1.15, duration: 0.09, gain: 0.14 });
  },

  // --- Loading Screen ---
  loadingIn(ctx, dest) {
    playTone(ctx, dest, { type: 'sine', freq: 260, endFreq: 520, duration: 0.35, gain: 0.14 });
    playNoise(ctx, dest, { duration: 0.25, gain: 0.04, freq: 1000, q: 0.8 });
  },
  loadingTick(ctx, dest, step = 0) {
    const freqs = [523.25, 587.33, 659.25, 783.99];
    const f = freqs[step % 4];
    playTone(ctx, dest, { type: 'triangle', freq: f, endFreq: f * 1.04, duration: 0.09, gain: 0.14, attack: 0.005 });
    playTone(ctx, dest, { type: 'sine', freq: f * 2, duration: 0.07, gain: 0.05 });
  },
  loadingOut(ctx, dest) {
    playTone(ctx, dest, { type: 'sine', freq: 523.25, endFreq: 1046.5, duration: 0.36, gain: 0.16 });
    playNoise(ctx, dest, { duration: 0.32, gain: 0.07, freq: 2200, q: 0.7 });
  },

  // --- Lobby & Multiplayer ---
  playerJoin(ctx, dest, playerNum = 1) {
    const base = 392 * Math.pow(1.06, Math.min(playerNum, 8));
    playTone(ctx, dest, { type: 'triangle', freq: base, duration: 0.12, gain: 0.16 });
    playTone(ctx, dest, { type: 'sine', freq: base * 1.25, start: 0.07, duration: 0.14, gain: 0.18 });
    playTone(ctx, dest, { type: 'sine', freq: base * 1.5, start: 0.14, duration: 0.22, gain: 0.18 });
  },

  colorPick(ctx, dest, colorIndex = 0) {
    const scale = [523.25, 587.33, 659.25, 698.46, 783.99, 880, 987.77, 1046.5, 523.25, 659.25, 783.99, 880];
    const f = scale[colorIndex % scale.length];
    playTone(ctx, dest, { type: 'sine', freq: f * 0.75, endFreq: f, duration: 0.09, gain: 0.22, attack: 0.004 });
    playTone(ctx, dest, { type: 'triangle', freq: f * 1.5, start: 0.05, duration: 0.14, gain: 0.11 });
    playTone(ctx, dest, { type: 'sine', freq: f * 2, start: 0.08, duration: 0.18, gain: 0.07 });
  },

  colorTaken(ctx, dest) {
    playTone(ctx, dest, { type: 'sawtooth', freq: 210, endFreq: 165, duration: 0.09, gain: 0.08 });
    playTone(ctx, dest, { type: 'sawtooth', freq: 175, endFreq: 130, start: 0.09, duration: 0.11, gain: 0.08 });
  },

  crownTransfer(ctx, dest) {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((f, i) => {
      playTone(ctx, dest, { type: 'triangle', freq: f, start: i * 0.06, duration: 0.34, gain: 0.14 });
      playTone(ctx, dest, { type: 'sine', freq: f * 2, start: i * 0.06 + 0.02, duration: 0.22, gain: 0.05 });
    });
  },

  gameStartFanfare(ctx, dest) {
    const chord = [
      { f: 523.25, s: 0 },
      { f: 659.25, s: 0.08 },
      { f: 783.99, s: 0.16 },
      { f: 1046.5, s: 0.26 },
      { f: 1318.5, s: 0.26 },
      { f: 1567.98, s: 0.26 },
    ];
    chord.forEach(({ f, s }) => {
      playTone(ctx, dest, { type: 'triangle', freq: f, start: s, duration: s >= 0.26 ? 0.6 : 0.18, gain: 0.14 });
    });
    playNoise(ctx, dest, { start: 0.26, duration: 0.2, gain: 0.06, freq: 4200, type: 'highpass' });
  },

  error(ctx, dest) {
    playTone(ctx, dest, { type: 'square', freq: 185, endFreq: 150, duration: 0.09, gain: 0.06 });
    playTone(ctx, dest, { type: 'square', freq: 150, endFreq: 120, start: 0.1, duration: 0.12, gain: 0.06 });
  },
};
