import { APP_CONFIG } from '../config.js';

// Joyful Nintendo Switch / Mario Party inspired procedural BGM scheduler!
// Automatically uses /audio/bgm-home.mp3 or /audio/bgm-lobby.mp3 if the user drops custom files in public/audio/ and enables APP_CONFIG.useCustomAudioFiles.

const NOTE = {
  C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.0, A3: 220.0, B3: 246.94,
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.0, B5: 987.77,
  C6: 1046.5,
};

// Upbeat bubbly party melody (Home)
const HOME_MELODY = [
  NOTE.E5, 0, NOTE.G5, NOTE.A5, NOTE.G5, 0, NOTE.E5, NOTE.C5,
  NOTE.D5, 0, NOTE.F5, NOTE.E5, NOTE.D5, 0, 0, 0,
  NOTE.E5, 0, NOTE.G5, NOTE.C6, NOTE.B5, 0, NOTE.A5, NOTE.G5,
  NOTE.F5, 0, NOTE.E5, NOTE.D5, NOTE.C5, 0, 0, 0,
];

const HOME_BASS = [
  NOTE.C3, 0, 0, 0, NOTE.G3, 0, 0, 0,
  NOTE.F3, 0, 0, 0, NOTE.G3, 0, 0, 0,
  NOTE.A3, 0, 0, 0, NOTE.E3, 0, 0, 0,
  NOTE.F3, 0, NOTE.G3, 0, NOTE.C3, 0, 0, 0,
];

const HOME_CHORDS = [
  [NOTE.C4, NOTE.E4, NOTE.G4],
  [NOTE.F4, NOTE.A4, NOTE.C5],
  [NOTE.A3, NOTE.C4, NOTE.E4],
  [NOTE.F4, NOTE.G4, NOTE.B4],
];

// Slightly groovier, calmer melody (Lobby — lets players chat & pick colors!)
const LOBBY_MELODY = [
  NOTE.G4, 0, NOTE.B4, 0, NOTE.D5, 0, NOTE.C5, 0,
  NOTE.A4, 0, 0, NOTE.E4, NOTE.G4, 0, 0, 0,
  NOTE.F4, 0, NOTE.A4, 0, NOTE.C5, 0, NOTE.B4, 0,
  NOTE.G4, 0, NOTE.D5, 0, NOTE.E5, 0, 0, 0,
];

const LOBBY_BASS = [
  NOTE.C3, 0, 0, NOTE.G3, 0, 0, NOTE.E3, 0,
  NOTE.A3, 0, 0, NOTE.E3, 0, 0, NOTE.C3, 0,
  NOTE.F3, 0, 0, NOTE.C3, 0, 0, NOTE.F3, 0,
  NOTE.G3, 0, 0, NOTE.D3, 0, 0, NOTE.G3, 0,
];

export class ProceduralBGM {
  constructor() {
    this.timer = null;
    this.step = 0;
    this.mode = null; // 'home' | 'lobby'
    this.ctx = null;
    this.dest = null;
    this.customAudio = null;
    this.customChecked = new Map();
  }

  async checkCustomFile(name) {
    if (!APP_CONFIG.useCustomAudioFiles) return null;
    if (this.customChecked.has(name)) return this.customChecked.get(name);
    const url = `/audio/${name}.mp3`;
    try {
      const res = await fetch(url, { method: 'HEAD' });
      const ok = res.ok && (res.headers.get('content-type') || '').includes('audio');
      this.customChecked.set(name, ok ? url : null);
      return ok ? url : null;
    } catch {
      this.customChecked.set(name, null);
      return null;
    }
  }

  async start(ctx, dest, mode = 'home') {
    if (this.mode === mode && (this.timer || this.customAudio)) return;
    this.stop();
    this.ctx = ctx;
    this.dest = dest;
    this.mode = mode;
    this.step = 0;

    // Check if the creator dropped in a custom MP3 file
    const customUrl = await this.checkCustomFile(mode === 'lobby' ? 'bgm-lobby' : 'bgm-home');
    if (this.mode !== mode) return;
    if (customUrl) {
      const audio = new Audio(customUrl);
      audio.loop = true;
      audio.volume = 0.42;
      this.customAudio = audio;
      audio.play().catch(() => {});
      return;
    }

    const bpm = mode === 'lobby' ? 112 : 124;
    const stepMs = (60 / bpm / 2) * 1000; // eighth notes

    const playStep = () => {
      if (!this.ctx || !this.dest || this.mode !== mode) return;
      if (this.ctx.state !== 'running') return;
      const t = this.ctx.currentTime;
      const idx = this.step % 32;

      const melody = mode === 'lobby' ? LOBBY_MELODY : HOME_MELODY;
      const bass = mode === 'lobby' ? LOBBY_BASS : HOME_BASS;

      // Marimba-like melody
      const mFreq = melody[idx];
      if (mFreq) {
        const osc = this.ctx.createOscillator();
        const over = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        over.type = 'triangle';
        osc.frequency.setValueAtTime(mFreq, t);
        over.frequency.setValueAtTime(mFreq * 2, t);

        const vol = mode === 'lobby' ? 0.08 : 0.11;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(vol, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);

        const overGain = this.ctx.createGain();
        overGain.gain.setValueAtTime(0.025, t);
        overGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);

        osc.connect(g);
        over.connect(overGain);
        overGain.connect(g);
        g.connect(this.dest);
        osc.start(t);
        over.start(t);
        osc.stop(t + 0.26);
        over.stop(t + 0.16);
      }

      // Warm bouncy bass
      const bFreq = bass[idx];
      if (bFreq) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(bFreq, t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(mode === 'lobby' ? 0.11 : 0.14, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
        osc.connect(g);
        g.connect(this.dest);
        osc.start(t);
        osc.stop(t + 0.3);
      }

      // Soft warm Rhodes pad chord on beat 1 of each bar
      if (idx % 8 === 0) {
        const chord = HOME_CHORDS[(idx / 8) % HOME_CHORDS.length];
        chord.forEach((f) => {
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(f, t);
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(mode === 'lobby' ? 0.028 : 0.036, t + 0.09);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 1.35);
          osc.connect(g);
          g.connect(this.dest);
          osc.start(t);
          osc.stop(t + 1.4);
        });
      }

      // Light shaker / woodblock groove on off-beats
      if (idx % 2 === 1) {
        const bufferSize = Math.floor(this.ctx.sampleRate * 0.035);
        const buf = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        const filt = this.ctx.createBiquadFilter();
        filt.type = 'highpass';
        filt.frequency.setValueAtTime(5200, t);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(idx % 4 === 3 ? 0.035 : 0.018, t + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
        src.connect(filt);
        filt.connect(g);
        g.connect(this.dest);
        src.start(t);
        src.stop(t + 0.04);
      }

      this.step++;
    };

    playStep();
    this.timer = setInterval(playStep, stepMs);
  }

  stop() {
    this.mode = null;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.customAudio) {
      try {
        this.customAudio.pause();
        this.customAudio.currentTime = 0;
      } catch {}
      this.customAudio = null;
    }
  }
}
