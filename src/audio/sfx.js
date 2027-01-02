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

  // --- Game Hub & Color Sensitivity Game ---
  slideFlip(ctx, dest) {
    playNoise(ctx, dest, { duration: 0.11, gain: 0.065, freq: 1600, q: 1.1 });
    playTone(ctx, dest, { type: 'triangle', freq: 420, endFreq: 760, duration: 0.09, gain: 0.12, attack: 0.004 });
  },

  randomSpin(ctx, dest) {
    const notes = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1318.51];
    notes.forEach((f, i) => {
      playTone(ctx, dest, { type: 'triangle', freq: f, start: i * 0.045, duration: 0.11, gain: 0.12, attack: 0.004 });
    });
    playNoise(ctx, dest, { start: 0.24, duration: 0.14, gain: 0.05, freq: 3400, type: 'highpass' });
  },

  countdownTick(ctx, dest, num = 3) {
    const pitchMap = { 3: 392.0, 2: 493.88, 1: 587.33 };
    const f = pitchMap[num] || 440;
    playTone(ctx, dest, { type: 'triangle', freq: f, endFreq: f * 0.96, duration: 0.18, gain: 0.28, attack: 0.004 });
    playTone(ctx, dest, { type: 'sine', freq: f * 0.5, endFreq: f * 0.38, duration: 0.2, gain: 0.22, attack: 0.004 });
    playNoise(ctx, dest, { duration: 0.035, gain: 0.08, freq: 1800, q: 2.0 });
  },

  countdownGo(ctx, dest) {
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((f, i) => {
      playTone(ctx, dest, { type: 'triangle', freq: f, start: i * 0.015, duration: 0.36, gain: 0.16, attack: 0.004 });
    });
    playTone(ctx, dest, { type: 'sine', freq: 196, endFreq: 98, duration: 0.28, gain: 0.28, attack: 0.004 });
    playNoise(ctx, dest, { duration: 0.14, gain: 0.06, freq: 3800, type: 'highpass' });
  },

  showTick(ctx, dest, secLeft = 6) {
    const urgent = secLeft <= 3;
    const f = urgent ? 987.77 : 740;
    playTone(ctx, dest, { type: 'sine', freq: f, endFreq: f * 0.9, duration: 0.06, gain: urgent ? 0.16 : 0.09, attack: 0.003 });
    if (urgent) {
      playTone(ctx, dest, { type: 'triangle', freq: f * 1.5, duration: 0.05, gain: 0.06, attack: 0.003 });
    }
  },

  colorHide(ctx, dest) {
    playNoise(ctx, dest, { duration: 0.18, gain: 0.1, freq: 1100, q: 0.9 });
    playTone(ctx, dest, { type: 'sine', freq: 680, endFreq: 190, duration: 0.18, gain: 0.2, attack: 0.004 });
    playTone(ctx, dest, { type: 'triangle', freq: 340, endFreq: 140, start: 0.03, duration: 0.16, gain: 0.11 });
  },

  pickerLockIn(ctx, dest) {
    playTone(ctx, dest, { type: 'sine', freq: 587.33, endFreq: 880, duration: 0.09, gain: 0.2, attack: 0.004 });
    playTone(ctx, dest, { type: 'triangle', freq: 1174.66, start: 0.055, duration: 0.16, gain: 0.12, attack: 0.004 });
    playTone(ctx, dest, { type: 'sine', freq: 1567.98, start: 0.09, duration: 0.2, gain: 0.08, attack: 0.004 });
  },

  timerUrgent(ctx, dest, secLeft = 5) {
    const boost = Math.max(0, 6 - secLeft) * 0.015;
    playTone(ctx, dest, { type: 'square', freq: 880 + (6 - secLeft) * 55, endFreq: 720, duration: 0.065, gain: 0.065 + boost, attack: 0.003 });
    playTone(ctx, dest, { type: 'sine', freq: 220, endFreq: 140, duration: 0.075, gain: 0.16, attack: 0.003 });
  },

  drumroll(ctx, dest, durationSec = 2.65) {
    // Realistic crescendo snare drumroll (~42 rapid hits, accelerating spacing, L/R stick variation)
    const sampleRate = ctx.sampleRate;
    const noiseLen = Math.floor(sampleRate * 0.065);
    const noiseBuf = ctx.createBuffer(1, noiseLen, sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const baseTime = now(ctx);
    let elapsed = 0;
    let step = 0;
    while (elapsed < durationSec) {
      const progress = Math.min(1, elapsed / durationSec);
      const spacing = 0.076 - 0.032 * progress; // 76ms -> 44ms
      const hitGain = 0.035 + 0.23 * Math.pow(progress, 1.85);
      const hitTime = baseTime + elapsed;
      const isRightStick = step % 2 === 0;

      // Snare wire burst
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime((isRightStick ? 2450 : 2280) + progress * 480, hitTime);
      bp.Q.setValueAtTime(1.4, hitTime);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, hitTime);
      ng.gain.linearRampToValueAtTime(hitGain, hitTime + 0.003);
      ng.gain.exponentialRampToValueAtTime(0.0001, hitTime + 0.048);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(dest);
      src.start(hitTime);
      src.stop(hitTime + 0.055);

      // Subtle snare shell thump
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.type = 'triangle';
      const shellFreq = (isRightStick ? 196 : 182) + progress * 24;
      osc.frequency.setValueAtTime(shellFreq, hitTime);
      osc.frequency.exponentialRampToValueAtTime(105, hitTime + 0.036);
      og.gain.setValueAtTime(0.0001, hitTime);
      og.gain.linearRampToValueAtTime(hitGain * 0.48, hitTime + 0.003);
      og.gain.exponentialRampToValueAtTime(0.0001, hitTime + 0.04);
      osc.connect(og);
      og.connect(dest);
      osc.start(hitTime);
      osc.stop(hitTime + 0.046);

      elapsed += spacing;
      step += 1;
    }
  },

  revealTada(ctx, dest) {
    // Deep timpani drop
    playTone(ctx, dest, { type: 'sine', freq: 155.56, endFreq: 65.41, duration: 0.55, gain: 0.36, attack: 0.004 });
    // Rich major-9th brass/bell swell
    const chord = [261.63, 329.63, 392.0, 493.88, 587.33];
    const baseTime = now(ctx);
    chord.forEach((f, i) => {
      const t = baseTime + i * 0.015;
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc1.type = 'sawtooth';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(f, t);
      osc2.frequency.setValueAtTime(f * 2, t);
      osc1.detune.setValueAtTime((i % 2 === 0 ? -1 : 1) * 4, t);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(850, t);
      lp.frequency.exponentialRampToValueAtTime(3800, t + 0.1);
      lp.frequency.exponentialRampToValueAtTime(1600, t + 0.9);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.09, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.0);
      osc1.connect(lp);
      osc2.connect(lp);
      lp.connect(g);
      g.connect(dest);
      osc1.start(t);
      osc2.start(t);
      osc1.stop(t + 1.05);
      osc2.stop(t + 1.05);
    });
    // Cymbal shimmer crash
    playNoise(ctx, dest, { duration: 0.42, gain: 0.085, freq: 4400, type: 'highpass', q: 0.7 });
    playNoise(ctx, dest, { duration: 0.65, gain: 0.045, freq: 7200, type: 'highpass', q: 0.6 });
  },

  podiumPop(ctx, dest, stepIdx = 0, total = 2) {
    const pent = [392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    const ratio = total <= 1 ? 1 : stepIdx / (total - 1);
    const idx = Math.min(pent.length - 1, Math.round(ratio * (pent.length - 2)));
    const f = pent[idx];
    playTone(ctx, dest, { type: 'sine', freq: f * 0.78, endFreq: f, duration: 0.12, gain: 0.22, attack: 0.004 });
    playTone(ctx, dest, { type: 'triangle', freq: f * 2, start: 0.03, duration: 0.14, gain: 0.09, attack: 0.004 });
  },

  roundWin(ctx, dest) {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
    notes.forEach((f, i) => {
      playTone(ctx, dest, { type: 'triangle', freq: f, start: i * 0.055, duration: 0.34, gain: 0.14, attack: 0.004 });
      playTone(ctx, dest, { type: 'sine', freq: f * 2, start: i * 0.055 + 0.015, duration: 0.2, gain: 0.055 });
    });
    playNoise(ctx, dest, { start: 0.22, duration: 0.2, gain: 0.05, freq: 5200, type: 'highpass' });
  },

  finalFanfare(ctx, dest) {
    // Celebratory 5-round champion victory fanfare!
    playTone(ctx, dest, { type: 'sine', freq: 130.81, endFreq: 65.41, duration: 0.5, gain: 0.32, attack: 0.004 });
    const fanfare = [
      { f: 523.25, s: 0.0, d: 0.16 },
      { f: 659.25, s: 0.12, d: 0.16 },
      { f: 783.99, s: 0.24, d: 0.16 },
      { f: 1046.5, s: 0.38, d: 0.9 },
      { f: 1318.51, s: 0.38, d: 0.9 },
      { f: 1567.98, s: 0.38, d: 0.9 },
      { f: 783.99, s: 0.38, d: 0.9 },
      { f: 523.25, s: 0.38, d: 0.9 },
    ];
    fanfare.forEach(({ f, s, d }) => {
      playTone(ctx, dest, { type: 'triangle', freq: f, start: s, duration: d, gain: s >= 0.38 ? 0.12 : 0.16, attack: 0.005 });
    });
    [1046.5, 1318.51, 1567.98, 2093.0].forEach((f, i) => {
      playTone(ctx, dest, { type: 'sine', freq: f, start: 0.52 + i * 0.06, duration: 0.65, gain: 0.075, attack: 0.004 });
    });
    playNoise(ctx, dest, { start: 0.38, duration: 0.48, gain: 0.075, freq: 4800, type: 'highpass' });
  },

  // --- Escalating Time-Limit Beeps (faster + higher as deadline nears!) ---
  urgentBeep(ctx, dest, progress = 0) {
    const p = Math.max(0, Math.min(1, progress));
    const freq = 560 * Math.pow(2.35, p); // 560Hz -> 1316Hz
    const dur = 0.095 - 0.045 * p; // 95ms -> 50ms
    const gain = 0.11 + 0.1 * p;
    playTone(ctx, dest, { type: 'triangle', freq, endFreq: freq * 1.03, duration: dur, gain, attack: 0.003 });
    playTone(ctx, dest, { type: 'sine', freq: freq * 0.5, endFreq: freq * 0.52, duration: dur * 1.05, gain: gain * 0.55, attack: 0.003 });
    if (p > 0.55) {
      playNoise(ctx, dest, { duration: 0.018, gain: 0.04 + 0.04 * (p - 0.55), freq: 2900 + p * 1200, type: 'bandpass', q: 2.0 });
    }
  },

  // --- Spotlight Reveal SFX (#3 -> #2 -> Mini-Drumroll -> #1 -> Overview) ---
  spotlightPop(ctx, dest, rank = 3) {
    if (rank === 3) {
      playTone(ctx, dest, { type: 'sine', freq: 130.81, endFreq: 73.42, duration: 0.32, gain: 0.28, attack: 0.004 });
      [392.0, 587.33, 783.99].forEach((f, i) => {
        playTone(ctx, dest, { type: 'triangle', freq: f, start: i * 0.035, duration: 0.42, gain: 0.13, attack: 0.005 });
      });
    } else {
      playTone(ctx, dest, { type: 'sine', freq: 146.83, endFreq: 82.41, duration: 0.36, gain: 0.3, attack: 0.004 });
      [440.0, 554.37, 659.25, 880.0].forEach((f, i) => {
        playTone(ctx, dest, { type: 'triangle', freq: f, start: i * 0.035, duration: 0.48, gain: 0.14, attack: 0.005 });
      });
      playNoise(ctx, dest, { start: 0.06, duration: 0.24, gain: 0.05, freq: 4400, type: 'highpass' });
    }
  },

  miniDrumroll(ctx, dest, durationSec = 1.72) {
    const sampleRate = ctx.sampleRate;
    const noiseLen = Math.floor(sampleRate * 0.06);
    const noiseBuf = ctx.createBuffer(1, noiseLen, sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const baseTime = now(ctx);
    let elapsed = 0;
    let step = 0;
    while (elapsed < durationSec) {
      const progress = Math.min(1, elapsed / durationSec);
      const spacing = 0.068 - 0.032 * progress; // 68ms -> 36ms
      const hitGain = 0.05 + 0.25 * Math.pow(progress, 1.75);
      const hitTime = baseTime + elapsed;
      const isRightStick = step % 2 === 0;

      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime((isRightStick ? 2550 : 2350) + progress * 550, hitTime);
      bp.Q.setValueAtTime(1.45, hitTime);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, hitTime);
      ng.gain.linearRampToValueAtTime(hitGain, hitTime + 0.0025);
      ng.gain.exponentialRampToValueAtTime(0.0001, hitTime + 0.044);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(dest);
      src.start(hitTime);
      src.stop(hitTime + 0.05);

      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime((isRightStick ? 204 : 188) + progress * 32, hitTime);
      osc.frequency.exponentialRampToValueAtTime(108, hitTime + 0.034);
      og.gain.setValueAtTime(0.0001, hitTime);
      og.gain.linearRampToValueAtTime(hitGain * 0.5, hitTime + 0.0025);
      og.gain.exponentialRampToValueAtTime(0.0001, hitTime + 0.038);
      osc.connect(og);
      og.connect(dest);
      osc.start(hitTime);
      osc.stop(hitTime + 0.044);

      elapsed += spacing;
      step += 1;
    }
  },

  spotlightFirstWin(ctx, dest) {
    // Timpani drop
    playTone(ctx, dest, { type: 'sine', freq: 164.81, endFreq: 65.41, duration: 0.6, gain: 0.38, attack: 0.004 });
    // Rich brassy major-9 swell
    const chord = [261.63, 329.63, 392.0, 493.88, 587.33];
    const baseTime = now(ctx);
    chord.forEach((f, i) => {
      const t = baseTime + i * 0.015;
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
      lp.frequency.setValueAtTime(920, t);
      lp.frequency.exponentialRampToValueAtTime(4200, t + 0.1);
      lp.frequency.exponentialRampToValueAtTime(1700, t + 1.0);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.095, t + 0.038);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.15);
      osc1.connect(lp);
      osc2.connect(lp);
      lp.connect(g);
      g.connect(dest);
      osc1.start(t);
      osc2.start(t);
      osc1.stop(t + 1.2);
      osc2.stop(t + 1.2);
    });
    // Ascending victory arpeggio
    [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98].forEach((f, i) => {
      playTone(ctx, dest, { type: 'triangle', freq: f, start: 0.08 + i * 0.055, duration: 0.42, gain: 0.125, attack: 0.004 });
      playTone(ctx, dest, { type: 'sine', freq: f * 2, start: 0.09 + i * 0.055, duration: 0.28, gain: 0.05 });
    });
    // Cymbal shimmer crash
    playNoise(ctx, dest, { duration: 0.48, gain: 0.09, freq: 4400, type: 'highpass', q: 0.7 });
    playNoise(ctx, dest, { duration: 0.72, gain: 0.05, freq: 7200, type: 'highpass', q: 0.6 });
  },

  overviewWhoosh(ctx, dest) {
    playNoise(ctx, dest, { duration: 0.22, gain: 0.075, freq: 1500, type: 'bandpass', q: 0.9 });
    playTone(ctx, dest, { type: 'sine', freq: 587.33, endFreq: 880.0, duration: 0.16, gain: 0.14, attack: 0.005 });
    playTone(ctx, dest, { type: 'triangle', freq: 880.0, start: 0.08, duration: 0.22, gain: 0.11, attack: 0.005 });
  },

  beatReadyCue(ctx, dest) {
    const baseTime = now(ctx);
    [293.66, 440.0].forEach((f, i) => {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc1.type = 'sawtooth';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(f, baseTime);
      osc2.frequency.setValueAtTime(f * 1.004, baseTime);
      osc1.detune.setValueAtTime(i === 0 ? -4 : 4, baseTime);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(480, baseTime);
      lp.frequency.exponentialRampToValueAtTime(2100, baseTime + 0.35);
      lp.frequency.exponentialRampToValueAtTime(900, baseTime + 0.78);
      g.gain.setValueAtTime(0.0001, baseTime);
      g.gain.linearRampToValueAtTime(0.11, baseTime + 0.12);
      g.gain.exponentialRampToValueAtTime(0.0001, baseTime + 0.85);
      osc1.connect(lp);
      osc2.connect(lp);
      lp.connect(g);
      g.connect(dest);
      osc1.start(baseTime);
      osc2.start(baseTime);
      osc1.stop(baseTime + 0.9);
      osc2.stop(baseTime + 0.9);
    });
  },

  // --- Angle Round 5 Realistic Chaos Interruption SFX ---
  gooSplash(ctx, dest) {
    // Thick wet impact splat + descending lowpass bubble squelch + tiny droplet pops
    playNoise(ctx, dest, { duration: 0.24, gain: 0.24, freq: 640, type: 'bandpass', q: 0.9 });
    playTone(ctx, dest, { type: 'sine', freq: 240, endFreq: 72, duration: 0.22, gain: 0.34, attack: 0.004 });
    [0.05, 0.11, 0.17, 0.23].forEach((off, i) => {
      playTone(ctx, dest, {
        type: 'sine',
        freq: 360 + i * 115,
        endFreq: 690 + i * 95,
        start: off,
        duration: 0.075,
        gain: 0.11,
        attack: 0.005,
      });
    });
  },

  gooSlideOff(ctx, dest) {
    playTone(ctx, dest, { type: 'sine', freq: 440, endFreq: 95, duration: 0.58, gain: 0.16, attack: 0.04 });
    playNoise(ctx, dest, { duration: 0.52, gain: 0.09, freq: 520, type: 'bandpass', q: 1.5 });
    playTone(ctx, dest, { type: 'sine', freq: 310, endFreq: 180, start: 0.24, duration: 0.14, gain: 0.09 });
  },

  theaterFootsteps(ctx, dest) {
    // Muffled cinema carpet footsteps + low projector fan ambience
    [0.12, 0.58, 1.05, 1.55, 2.08].forEach((t, i) => {
      playTone(ctx, dest, {
        type: 'sine',
        freq: 92 + (i % 2) * 8,
        endFreq: 42,
        start: t,
        duration: 0.14,
        gain: 0.16,
        attack: 0.008,
      });
      playNoise(ctx, dest, { start: t, duration: 0.09, gain: 0.06, freq: 420, type: 'lowpass' });
    });
    playNoise(ctx, dest, { duration: 2.2, gain: 0.025, freq: 260, type: 'bandpass', q: 0.7 });
  },

  theaterAngryCrowd(ctx, dest) {
    // Multi-voice irritated cinema audience: low groans, "Shhh!" hisses, annoyed murmurs, cough
    const baseTime = now(ctx);
    // "Hey! Sit down!" low murmur formant swells
    [
      { start: 0.15, f0: 145, f1: 112, dur: 0.38, g: 0.11 },
      { start: 0.42, f0: 210, f1: 165, dur: 0.34, g: 0.095 },
      { start: 0.85, f0: 132, f1: 102, dur: 0.46, g: 0.115 },
      { start: 1.4, f0: 248, f1: 188, dur: 0.32, g: 0.09 },
      { start: 1.95, f0: 158, f1: 118, dur: 0.44, g: 0.11 },
      { start: 2.55, f0: 192, f1: 140, dur: 0.36, g: 0.095 },
    ].forEach((v) => {
      const osc = ctx.createOscillator();
      const bp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(v.f0, baseTime + v.start);
      osc.frequency.linearRampToValueAtTime(v.f1, baseTime + v.start + v.dur);
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(v.f0 * 3.8, baseTime + v.start);
      bp.Q.value = 3.2;
      g.gain.setValueAtTime(0.0001, baseTime + v.start);
      g.gain.linearRampToValueAtTime(v.g, baseTime + v.start + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0001, baseTime + v.start + v.dur);
      osc.connect(bp);
      bp.connect(g);
      g.connect(dest);
      osc.start(baseTime + v.start);
      osc.stop(baseTime + v.start + v.dur + 0.03);
    });
    // Realistic "Shhhh!" hisses
    [0.55, 1.65, 2.85].forEach((s) => {
      playNoise(ctx, dest, { start: s, duration: 0.42, gain: 0.075, freq: 3400, type: 'bandpass', q: 1.8 });
    });
    // Indignant throat clear / cough
    playNoise(ctx, dest, { start: 1.18, duration: 0.09, gain: 0.12, freq: 1100, type: 'bandpass', q: 1.2 });
    playNoise(ctx, dest, { start: 1.31, duration: 0.11, gain: 0.1, freq: 950, type: 'bandpass', q: 1.3 });
  },

  theaterRunOut(ctx, dest) {
    // Startled gasp + hurried receding footsteps
    playNoise(ctx, dest, { duration: 0.12, gain: 0.09, freq: 2100, type: 'bandpass', q: 1.6 });
    [0.12, 0.24, 0.36, 0.49, 0.63, 0.78].forEach((t, i) => {
      const fade = Math.max(0.04, 0.16 * (1 - i * 0.13));
      playTone(ctx, dest, { type: 'sine', freq: 108, endFreq: 48, start: t, duration: 0.09, gain: fade, attack: 0.004 });
      playNoise(ctx, dest, { start: t, duration: 0.06, gain: fade * 0.45, freq: 520, type: 'lowpass' });
    });
  },

  lcdCrackImpact(ctx, dest) {
    // Crisp glass crack snap + high-voltage IPS glitch zap + brief electric hum
    playNoise(ctx, dest, { duration: 0.09, gain: 0.28, freq: 4200, type: 'highpass', q: 0.8 });
    playTone(ctx, dest, { type: 'sawtooth', freq: 980, endFreq: 140, duration: 0.14, gain: 0.16, attack: 0.002 });
    playNoise(ctx, dest, { start: 0.06, duration: 0.18, gain: 0.14, freq: 2600, type: 'bandpass', q: 2.2 });
    playTone(ctx, dest, { type: 'square', freq: 120, endFreq: 60, start: 0.05, duration: 0.45, gain: 0.06, attack: 0.01 });
    [0.18, 0.29].forEach((t) => {
      playNoise(ctx, dest, { start: t, duration: 0.05, gain: 0.09, freq: 5100, type: 'bandpass', q: 2.5 });
    });
  },

  catHopMeow(ctx, dest, leaving = false) {
    if (leaving) {
      playNoise(ctx, dest, { duration: 0.07, gain: 0.14, freq: 1900, type: 'bandpass', q: 1.0 }); // playful shoo clap
      playTone(ctx, dest, { type: 'triangle', freq: 620, endFreq: 420, start: 0.06, duration: 0.18, gain: 0.12 });
      return;
    }
    // Soft paw thud
    playTone(ctx, dest, { type: 'sine', freq: 130, endFreq: 58, duration: 0.11, gain: 0.18 });
    // Expressive cat "Mrow?"
    const baseTime = now(ctx) + 0.14;
    const osc = ctx.createOscillator();
    const bp = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(420, baseTime);
    osc.frequency.exponentialRampToValueAtTime(680, baseTime + 0.12);
    osc.frequency.exponentialRampToValueAtTime(510, baseTime + 0.34);
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1100, baseTime);
    bp.frequency.exponentialRampToValueAtTime(1750, baseTime + 0.14);
    bp.frequency.exponentialRampToValueAtTime(980, baseTime + 0.34);
    bp.Q.value = 3.6;
    g.gain.setValueAtTime(0.0001, baseTime);
    g.gain.linearRampToValueAtTime(0.14, baseTime + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, baseTime + 0.36);
    osc.connect(bp);
    bp.connect(g);
    g.connect(dest);
    osc.start(baseTime);
    osc.stop(baseTime + 0.39);
  },

  stickySlapPeel(ctx, dest, peeling = false) {
    if (peeling) {
      playNoise(ctx, dest, { duration: 0.28, gain: 0.11, freq: 2400, type: 'bandpass', q: 1.4 });
      playTone(ctx, dest, { type: 'sine', freq: 520, endFreq: 890, duration: 0.22, gain: 0.07 });
      return;
    }
    // Crisp paper slap + brief fly buzz
    playNoise(ctx, dest, { duration: 0.065, gain: 0.22, freq: 1850, type: 'bandpass', q: 0.85 });
    playTone(ctx, dest, { type: 'sine', freq: 210, endFreq: 110, duration: 0.08, gain: 0.18 });
    playTone(ctx, dest, { type: 'sawtooth', freq: 168, endFreq: 192, start: 0.28, duration: 0.32, gain: 0.025 });
  },
};
