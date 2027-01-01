import { audioEngine } from '../../audio/audioEngine.js';
import { BASE_GROOVES, BEAT_DURATION_MS } from './beatMath.js';

function midiToHz(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Create reusable white-noise buffer once per AudioContext
const noiseCache = new WeakMap();
function getNoiseBuffer(ctx) {
  let buf = noiseCache.get(ctx);
  if (buf) return buf;
  const len = Math.floor(ctx.sampleRate * 0.5);
  buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  noiseCache.set(ctx, buf);
  return buf;
}

function hitKick(ctx, dest, t, gain = 0.62) {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(148, t);
  osc.frequency.exponentialRampToValueAtTime(44, t + 0.14);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.21);
  osc.connect(g);
  g.connect(dest);
  osc.start(t);
  osc.stop(t + 0.23);
}

function hitSnare(ctx, dest, t, gain = 0.26) {
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);
  const hp = ctx.createBiquadFilter();
  hp.type = 'bandpass';
  hp.frequency.setValueAtTime(2150, t);
  hp.Q.setValueAtTime(1.1, t);
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.0001, t);
  ng.gain.linearRampToValueAtTime(gain, t + 0.003);
  ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
  src.connect(hp);
  hp.connect(ng);
  ng.connect(dest);
  src.start(t);
  src.stop(t + 0.16);

  const osc = ctx.createOscillator();
  const og = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(195, t);
  osc.frequency.exponentialRampToValueAtTime(115, t + 0.065);
  og.gain.setValueAtTime(0.0001, t);
  og.gain.linearRampToValueAtTime(gain * 0.55, t + 0.003);
  og.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
  osc.connect(og);
  og.connect(dest);
  osc.start(t);
  osc.stop(t + 0.11);
}

function hitClap(ctx, dest, t, gain = 0.22) {
  [0, 0.011, 0.023].forEach((off, idx) => {
    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1650 + idx * 180, t + off);
    bp.Q.setValueAtTime(1.5, t + off);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t + off);
    g.gain.linearRampToValueAtTime(gain * (idx === 2 ? 0.95 : 0.65), t + off + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + off + (idx === 2 ? 0.12 : 0.032));
    src.connect(bp);
    bp.connect(g);
    g.connect(dest);
    src.start(t + off);
    src.stop(t + off + 0.14);
  });
}

function hitRim(ctx, dest, t, gain = 0.22) {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(980, t);
  osc.frequency.exponentialRampToValueAtTime(520, t + 0.028);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.042);
  osc.connect(g);
  g.connect(dest);
  osc.start(t);
  osc.stop(t + 0.05);
}

function hitHat(ctx, dest, t, open = false, gain = 0.11) {
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(open ? 6400 : 7800, t);
  const g = ctx.createGain();
  const dur = open ? 0.19 : 0.042;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(hp);
  hp.connect(g);
  g.connect(dest);
  src.start(t);
  src.stop(t + dur + 0.02);
}

function hitShaker(ctx, dest, t, gain = 0.075) {
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(5200, t);
  bp.Q.setValueAtTime(1.8, t);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
  src.connect(bp);
  bp.connect(g);
  g.connect(dest);
  src.start(t);
  src.stop(t + 0.07);
}

function scheduleGrooveDrums(ctx, dest, grooveId, t0) {
  const groove = BASE_GROOVES.find((g) => g.id === grooveId) || BASE_GROOVES[0];
  const stepDur = BEAT_DURATION_MS / 1000 / groove.totalSteps;

  for (let i = 0; i < groove.totalSteps; i++) {
    const step = i % 16;
    const t = t0 + i * stepDur;

    if (groove.id === 'boombap') {
      if (step === 0 || step === 7 || step === 10) hitKick(ctx, dest, t, step === 0 ? 0.62 : 0.48);
      if (step === 4 || step === 12) hitSnare(ctx, dest, t, 0.28);
      if (step % 2 === 0) hitHat(ctx, dest, t, step === 14, 0.09);
      if (step === 15) hitShaker(ctx, dest, t, 0.06);
    } else if (groove.id === 'house') {
      if (step % 4 === 0) hitKick(ctx, dest, t, 0.58);
      if (step === 4 || step === 12) hitClap(ctx, dest, t, 0.22);
      if (step % 4 === 2) hitHat(ctx, dest, t, true, 0.095);
      else hitHat(ctx, dest, t, false, 0.055);
    } else if (groove.id === 'latin') {
      if (step === 0 || step === 6 || step === 10 || step === 14) hitKick(ctx, dest, t, 0.46);
      if (step === 0 || step === 3 || step === 6 || step === 10 || step === 12) hitRim(ctx, dest, t, 0.22);
      if (step % 2 === 0) hitShaker(ctx, dest, t, step % 4 === 0 ? 0.08 : 0.05);
    } else if (groove.id === 'chillhop') {
      if (step === 0 || step === 5 || step === 10) hitKick(ctx, dest, t, 0.56);
      if (step === 8) hitSnare(ctx, dest, t, 0.27);
      if (step % 2 === 0) hitHat(ctx, dest, t, false, 0.08);
      if (step === 12) hitRim(ctx, dest, t, 0.16);
    } else {
      // reggaeton / dembow
      if (step % 4 === 0) hitKick(ctx, dest, t, 0.6);
      if (step === 3 || step === 6 || step === 11 || step === 14) hitSnare(ctx, dest, t, 0.24);
      if (step % 2 === 0) hitShaker(ctx, dest, t, 0.065);
      if (step === 12) hitClap(ctx, dest, t, 0.14);
    }
  }
}

export function scheduleTrumpetNote(ctx, dest, startTime, durationSec, midi = 67) {
  const dur = Math.max(0.085, durationSec);
  const freq = midiToHz(midi);

  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const osc3 = ctx.createOscillator();
  osc1.type = 'sawtooth';
  osc2.type = 'sawtooth';
  osc3.type = 'triangle';
  osc1.frequency.setValueAtTime(freq, startTime);
  osc2.frequency.setValueAtTime(freq, startTime);
  osc3.frequency.setValueAtTime(freq, startTime);
  osc1.detune.setValueAtTime(-5, startTime);
  osc2.detune.setValueAtTime(6, startTime);

  // Subtle brass lip pitch scoop on attack
  osc1.frequency.setValueAtTime(freq * 0.985, startTime);
  osc1.frequency.exponentialRampToValueAtTime(freq, startTime + 0.025);

  // Gentle 5.4Hz vibrato on sustained notes (> 220ms)
  if (dur > 0.22) {
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.setValueAtTime(5.4, startTime);
    lfoGain.gain.setValueAtTime(0.0001, startTime);
    lfoGain.gain.linearRampToValueAtTime(freq * 0.008, startTime + Math.min(0.24, dur * 0.45));
    lfo.connect(lfoGain);
    lfoGain.connect(osc1.frequency);
    lfoGain.connect(osc2.frequency);
    lfo.start(startTime);
    lfo.stop(startTime + dur + 0.06);
  }

  // Resonant brass lowpass envelope (420 -> 3400 -> 2100 Hz, Q = 2.4)
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.setValueAtTime(2.4, startTime);
  lp.frequency.setValueAtTime(420, startTime);
  lp.frequency.exponentialRampToValueAtTime(3400, startTime + 0.032);
  lp.frequency.exponentialRampToValueAtTime(2100, startTime + Math.min(dur, 0.18));
  lp.frequency.exponentialRampToValueAtTime(1450, startTime + dur);

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, startTime);
  g.gain.linearRampToValueAtTime(0.21, startTime + 0.018);
  g.gain.linearRampToValueAtTime(0.16, startTime + Math.min(dur * 0.4, 0.09));
  g.gain.setValueAtTime(0.155, Math.max(startTime + 0.02, startTime + dur - 0.03));
  g.gain.exponentialRampToValueAtTime(0.0001, startTime + dur + 0.035);

  const triMix = ctx.createGain();
  triMix.gain.value = 0.6;
  osc1.connect(lp);
  osc2.connect(lp);
  osc3.connect(triMix);
  triMix.connect(lp);
  lp.connect(g);
  g.connect(dest);

  osc1.start(startTime);
  osc2.start(startTime);
  osc3.start(startTime);
  osc1.stop(startTime + dur + 0.05);
  osc2.stop(startTime + dur + 0.05);
  osc3.stop(startTime + dur + 0.05);
}

/**
 * Sample-accurate 7.0s groove + optional brass trumpet playback session.
 * Connects directly to `audioEngine.masterGain` so audio stays crisp even while lobby BGM is muted!
 */
export class BeatPlaybackSession {
  constructor() {
    this._gain = null;
    this._rafId = null;
    this._endTimer = null;
    this._active = false;
  }

  play({ grooveId, notes = [], includeTrumpet = true, onProgress, onNoteActive, onComplete }) {
    this.stop();

    const ctx = audioEngine.ensureContext();
    if (!ctx || !audioEngine.masterGain) {
      // Fallback visual progress timer if AudioContext is unavailable
      this._active = true;
      const start = performance.now();
      const tick = () => {
        if (!this._active) return;
        const elapsedMs = performance.now() - start;
        const p = Math.max(0, Math.min(1, elapsedMs / BEAT_DURATION_MS));
        onProgress?.(p, elapsedMs);
        const curNote = includeTrumpet ? notes.find((n) => elapsedMs >= n.startMs && elapsedMs <= n.endMs) || null : null;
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

    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.95, ctx.currentTime);
    bus.connect(audioEngine.masterGain);
    this._gain = bus;
    this._active = true;

    const t0 = ctx.currentTime + 0.04;
    scheduleGrooveDrums(ctx, bus, grooveId, t0);

    if (includeTrumpet) {
      for (const n of notes) {
        scheduleTrumpetNote(
          ctx,
          bus,
          t0 + n.startMs / 1000,
          (n.endMs - n.startMs) / 1000,
          n.noteMidi || 67
        );
      }
    }

    const tick = () => {
      if (!this._active) return;
      const elapsedMs = Math.max(0, (ctx.currentTime - t0) * 1000);
      const progress = Math.max(0, Math.min(1, elapsedMs / BEAT_DURATION_MS));
      onProgress?.(progress, elapsedMs);
      if (includeTrumpet) {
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
    }, BEAT_DURATION_MS + 220);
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
