import { APP_CONFIG } from '../config.js';

// Upgraded jitter-free Web Audio lookahead BGM composer!
// Vibe: Funky, joyful Nintendo Switch × Sony Spider-Verse pop-lounge groove
// with lush electric-piano chords, syncopated marimba/kalimba melody,
// bouncy octave bass, punchy kick/rim/hat percussion, warm lowpass & subtle delay send!
//
// Still auto-loads custom MP3 files from /audio/bgm-home.mp3 or /audio/bgm-lobby.mp3
// when APP_CONFIG.useCustomAudioFiles is set to true.

const N = {
  F2: 87.31, G2: 98.0, A2: 110.0, B2: 123.47,
  C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.0, A3: 220.0, B3: 246.94,
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.0, B5: 987.77,
  C6: 1046.5, D6: 1174.66, E6: 1318.51,
};

// 8-bar progression (64 eighth-note steps): Cmaj9 → Am7 → Dm9 → G13 | Em7 → A7 → Dm9 → G9sus4
const HOME_CHORDS = [
  [N.E4, N.G4, N.B4, N.D5],   // Cmaj9
  [N.C4, N.E4, N.G4, N.B4],   // Am9/7
  [N.F4, N.A4, N.C5, N.E5],   // Dm9
  [N.F4, N.A4, N.B4, N.E5],   // G13
  [N.D4, N.G4, N.B4, N.D5],   // Em7
  [N.C4, N.E4, N.G4, N.B4],   // A7-ish bright pop lift (Am7/C# tension softened)
  [N.F4, N.A4, N.C5, N.E5],   // Dm9
  [N.C4, N.F4, N.G4, N.A4],   // G9sus4
];

const HOME_MELODY = [
  // A section (bars 1–4)
  N.G5, 0, N.E5, N.G5, N.A5, 0, N.G5, N.E5,
  N.C5, 0, N.D5, N.E5, N.G5, 0, 0, N.E5,
  N.F5, 0, N.A5, N.G5, N.E5, 0, N.D5, N.C5,
  N.D5, 0, N.E5, N.G5, N.A5, 0, N.G5, 0,
  // B section (bars 5–8 — upbeat climax!)
  N.B5, 0, N.A5, N.G5, N.E5, 0, N.G5, N.A5,
  N.C6, 0, N.A5, N.G5, N.E5, 0, 0, N.G5,
  N.A5, 0, N.G5, N.F5, N.E5, 0, N.D5, N.C5,
  N.D5, 0, N.F5, N.E5, N.D5, 0, N.C5, 0,
];

const HOME_BASS = [
  N.C3, 0, N.C4, 0, N.C3, 0, N.G3, 0,
  N.A2, 0, N.A3, 0, N.A2, 0, N.E3, 0,
  N.D3, 0, N.D4, 0, N.D3, 0, N.A3, 0,
  N.G2, 0, N.G3, 0, N.G2, 0, N.B2, 0,
  N.E3, 0, N.E4, 0, N.E3, 0, N.B2, 0,
  N.A2, 0, N.A3, 0, N.A2, 0, N.C3, 0,
  N.D3, 0, N.D4, 0, N.F3, 0, N.A3, 0,
  N.G2, 0, N.G3, 0, N.D3, 0, N.G2, 0,
];

// Chill Spider-Verse lo-fi party lounge (Lobby, 104 BPM, 64 steps)
// Fmaj9 → Em7 → Dm9 → Cmaj9 × 2 with mellow plucky variation
const LOBBY_CHORDS = [
  [N.E4, N.G4, N.A4, N.C5],
  [N.D4, N.G4, N.B4, N.D5],
  [N.C4, N.E4, N.F4, N.A4],
  [N.E4, N.G4, N.B4, N.D5],
  [N.E4, N.G4, N.A4, N.C5],
  [N.D4, N.G4, N.B4, N.D5],
  [N.F4, N.A4, N.C5, N.E5],
  [N.E4, N.G4, N.B4, N.C5],
];

const LOBBY_MELODY = [
  N.A4, 0, 0, N.C5, N.E5, 0, N.D5, 0,
  N.B4, 0, 0, N.G4, N.A4, 0, 0, 0,
  N.F4, 0, N.A4, 0, N.C5, 0, N.A4, 0,
  N.G4, 0, 0, N.B4, N.D5, 0, 0, 0,
  N.C5, 0, 0, N.E5, N.G5, 0, N.E5, 0,
  N.D5, 0, 0, N.B4, N.G4, 0, 0, 0,
  N.A4, 0, N.C5, 0, N.E5, 0, N.G5, 0,
  N.E5, 0, N.D5, 0, N.C5, 0, 0, 0,
];

const LOBBY_BASS = [
  N.F2, 0, 0, N.C3, 0, 0, N.F3, 0,
  N.E3, 0, 0, N.B2, 0, 0, N.E3, 0,
  N.D3, 0, 0, N.A2, 0, 0, N.D3, 0,
  N.C3, 0, 0, N.G2, 0, 0, N.B2, 0,
  N.F2, 0, 0, N.C3, 0, 0, N.A2, 0,
  N.E3, 0, 0, N.B2, 0, 0, N.G2, 0,
  N.D3, 0, 0, N.A2, 0, 0, N.F3, 0,
  N.C3, 0, 0, N.G2, 0, 0, N.C3, 0,
];

export class ProceduralBGM {
  constructor() {
    this.timer = null;
    this.step = 0;
    this.nextNoteTime = 0;
    this.mode = null;
    this.ctx = null;
    this.bus = null;
    this.delaySend = null;
    this.noiseBuffer = null;
    this.bufferCache = new Map();
    this.bufferSource = null;
    this.customGain = null;
  }

  ensureNoiseBuffer(ctx) {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 0.15);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buf;
    return buf;
  }

  setupBus(ctx, dest) {
    const warmLp = ctx.createBiquadFilter();
    warmLp.type = 'lowpass';
    warmLp.frequency.value = 5200;
    warmLp.Q.value = 0.6;
    warmLp.connect(dest);

    // Subtle spatial echo send so marimba & chords feel wide and studio-produced
    const delay = ctx.createDelay(0.6);
    delay.delayTime.value = 0.24;
    const fb = ctx.createGain();
    fb.gain.value = 0.22;
    const wet = ctx.createGain();
    wet.gain.value = 0.18;
    const delayLp = ctx.createBiquadFilter();
    delayLp.type = 'lowpass';
    delayLp.frequency.value = 2400;

    delay.connect(delayLp);
    delayLp.connect(fb);
    fb.connect(delay);
    delayLp.connect(wet);
    wet.connect(dest);

    this.bus = warmLp;
    this.delaySend = delay;
  }

  loadAudioBuffer(ctx, url) {
    if (!APP_CONFIG.useCustomAudioFiles || !ctx) return Promise.resolve(null);
    if (this.bufferCache.has(url)) return this.bufferCache.get(url);

    const promise = (async () => {
      try {
        const res = await fetch(url);
        if (!res.ok) return null;
        const arrayBuf = await res.arrayBuffer();
        return await ctx.decodeAudioData(arrayBuf);
      } catch {
        return null;
      }
    })();

    this.bufferCache.set(url, promise);
    return promise;
  }

  preload(ctx) {
    if (!APP_CONFIG.useCustomAudioFiles || !ctx) return;
    this.loadAudioBuffer(ctx, '/audio/bgm-home.mp3');
    this.loadAudioBuffer(ctx, '/audio/bgm-lobby.mp3');
  }

  scheduleKick(t, gain = 0.28) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, t);
    osc.frequency.exponentialRampToValueAtTime(44, t + 0.11);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    osc.connect(g);
    g.connect(this.bus);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  scheduleRim(t, gain = 0.12) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.ensureNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1850, t);
    bp.Q.setValueAtTime(1.8, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.065);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.bus);
    src.start(t);
    src.stop(t + 0.075);

    const body = ctx.createOscillator();
    const bg = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(340, t);
    body.frequency.exponentialRampToValueAtTime(180, t + 0.04);
    bg.gain.setValueAtTime(gain * 0.45, t);
    bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
    body.connect(bg);
    bg.connect(this.bus);
    body.start(t);
    body.stop(t + 0.05);
  }

  scheduleHat(t, gain = 0.045, open = false) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.ensureNoiseBuffer(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(6800, t);
    const g = ctx.createGain();
    const dur = open ? 0.11 : 0.032;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.bus);
    src.start(t);
    src.stop(t + dur + 0.01);
  }

  scheduleChordStab(t, chord, duration, gain = 0.052) {
    const ctx = this.ctx;
    chord.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const over = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'triangle';
      over.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      over.frequency.setValueAtTime(f * 2, t);
      osc.detune.setValueAtTime((idx - 1.5) * 4, t);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2200, t);
      lp.frequency.exponentialRampToValueAtTime(900, t + duration);

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(gain, t + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0001, t + duration);

      const overG = ctx.createGain();
      overG.gain.value = 0.25;

      osc.connect(lp);
      over.connect(overG);
      overG.connect(lp);
      lp.connect(g);
      g.connect(this.bus);
      g.connect(this.delaySend);
      osc.start(t);
      over.start(t);
      osc.stop(t + duration + 0.03);
      over.stop(t + duration + 0.03);
    });
  }

  scheduleMelody(t, freq, duration, gain = 0.12) {
    const ctx = this.ctx;
    // Marimba / kalimba woody pop
    const osc = ctx.createOscillator();
    const click = ctx.createOscillator();
    const g = ctx.createGain();
    const cg = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    click.type = 'triangle';
    click.frequency.setValueAtTime(freq * 3, t);

    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);

    cg.gain.setValueAtTime(0.0001, t);
    cg.gain.linearRampToValueAtTime(gain * 0.22, t + 0.003);
    cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);

    osc.connect(g);
    click.connect(cg);
    cg.connect(g);
    g.connect(this.bus);
    g.connect(this.delaySend);
    osc.start(t);
    click.start(t);
    osc.stop(t + duration + 0.03);
    click.stop(t + 0.06);
  }

  scheduleBass(t, freq, duration, gain = 0.19) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const sub = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    sub.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    sub.frequency.setValueAtTime(freq, t);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(580, t);
    lp.frequency.exponentialRampToValueAtTime(210, t + duration);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    const subG = ctx.createGain();
    subG.gain.value = 0.65;

    osc.connect(lp);
    sub.connect(subG);
    subG.connect(lp);
    lp.connect(g);
    g.connect(this.bus);
    osc.start(t);
    sub.start(t);
    osc.stop(t + duration + 0.03);
    sub.stop(t + duration + 0.03);
  }

  scheduleStep(stepIndex, t, mode, eighthSec) {
    const idx = stepIndex % 64;
    const barIdx = Math.floor(idx / 8);
    const stepInBar = idx % 8;
    const isLobby = mode === 'lobby';
    const swing = stepInBar % 2 === 1 ? eighthSec * 0.14 : 0; // tasteful funky swing!
    const ts = t + swing;

    const chords = isLobby ? LOBBY_CHORDS : HOME_CHORDS;
    const melody = isLobby ? LOBBY_MELODY : HOME_MELODY;
    const bass = isLobby ? LOBBY_BASS : HOME_BASS;

    // Electric piano stabs: beat 1 + playful syncopated off-beat on '&' of 2
    if (stepInBar === 0) {
      this.scheduleChordStab(ts, chords[barIdx], eighthSec * (isLobby ? 5.8 : 2.8), isLobby ? 0.036 : 0.048);
    } else if (!isLobby && (stepInBar === 3 || stepInBar === 6)) {
      this.scheduleChordStab(ts, chords[barIdx], eighthSec * 1.4, 0.032);
    } else if (isLobby && stepInBar === 5) {
      this.scheduleChordStab(ts, chords[barIdx], eighthSec * 2.2, 0.025);
    }

    // Melody
    const mFreq = melody[idx];
    if (mFreq) {
      this.scheduleMelody(ts, mFreq, eighthSec * 1.45, isLobby ? 0.085 : 0.125);
    }

    // Bass
    const bFreq = bass[idx];
    if (bFreq) {
      this.scheduleBass(ts, bFreq, eighthSec * (isLobby ? 2.1 : 1.45), isLobby ? 0.15 : 0.19);
    }

    // Drums
    if (!isLobby) {
      if (stepInBar === 0 || stepInBar === 4 || (stepInBar === 6 && barIdx % 2 === 1)) {
        this.scheduleKick(t, 0.25);
      }
      if (stepInBar === 2 || stepInBar === 6) {
        this.scheduleRim(t, 0.11);
      }
      this.scheduleHat(ts, stepInBar % 2 === 1 ? 0.042 : 0.024, stepInBar === 7);
    } else {
      if (stepInBar === 0 || stepInBar === 5) {
        this.scheduleKick(t, 0.16);
      }
      if (stepInBar === 4) {
        this.scheduleRim(t, 0.075);
      }
      if (stepInBar % 2 === 1) {
        this.scheduleHat(ts, 0.028, stepInBar === 7);
      }
    }
  }

  async start(ctx, dest, mode = 'home') {
    if (this.mode === mode && (this.timer || this.bufferSource)) return;
    this.stop();
    this.ctx = ctx;
    this.mode = mode;
    this.step = 0;

    if (APP_CONFIG.useCustomAudioFiles) {
      const url = mode === 'lobby' ? '/audio/bgm-lobby.mp3' : '/audio/bgm-home.mp3';
      const buffer = await this.loadAudioBuffer(ctx, url);
      if (this.mode !== mode) return;
      if (buffer) {
        try {
          const customGain = ctx.createGain();
          customGain.gain.value = 0.55;
          customGain.connect(dest);

          const src = ctx.createBufferSource();
          src.buffer = buffer;
          src.loop = true;
          src.connect(customGain);
          src.start(0);

          this.customGain = customGain;
          this.bufferSource = src;
          return;
        } catch {
          // Fall through cleanly to procedural synth fallback
        }
      }
    }

    this.setupBus(ctx, dest);
    const bpm = mode === 'lobby' ? 104 : 118;
    const eighthSec = 60 / bpm / 2;
    this.nextNoteTime = ctx.currentTime + 0.05;

    // Jitter-free lookahead scheduler (25ms interval, schedules 120ms ahead!)
    const lookaheadMs = 25;
    const scheduleAheadSec = 0.12;

    const scheduler = () => {
      if (!this.ctx || this.mode !== mode) return;
      if (this.ctx.state !== 'running') {
        this.nextNoteTime = this.ctx.currentTime + 0.05;
        return;
      }
      while (this.nextNoteTime < this.ctx.currentTime + scheduleAheadSec) {
        this.scheduleStep(this.step, this.nextNoteTime, mode, eighthSec);
        this.nextNoteTime += eighthSec;
        this.step = (this.step + 1) % 64;
      }
    };

    scheduler();
    this.timer = setInterval(scheduler, lookaheadMs);
  }

  stop() {
    this.mode = null;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.bufferSource) {
      try {
        this.bufferSource.stop();
      } catch {}
      try {
        this.bufferSource.disconnect();
      } catch {}
      this.bufferSource = null;
    }
    if (this.customGain) {
      try {
        this.customGain.disconnect();
      } catch {}
      this.customGain = null;
    }
  }
}
