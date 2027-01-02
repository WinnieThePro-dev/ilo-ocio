import { audioEngine } from '../../audio/audioEngine.js';

function playToneBeep(ctx, dest, t, { freqStart, freqEnd = null, dur = 0.14, gain = 0.34, type = 'sine' }) {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, t);
  if (freqEnd !== null && freqEnd !== freqStart) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t + dur);
  }
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.005);
  g.gain.setValueAtTime(gain * 0.92, Math.max(t + 0.01, t + dur - 0.03));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.02);
  osc.connect(g);
  g.connect(dest);
  osc.start(t);
  osc.stop(t + dur + 0.04);
}

/**
 * Hardware-clock-accurate stopwatch audio & blackout-curve session for Time Guessing!
 * Uses AudioContext.currentTime (crystal audio clock) when available, guaranteeing true real-time
 * duration between the start BEEP, fading low-tone BOOPs, and the stop BEEP.
 */
export class TimeStopwatchSession {
  constructor() {
    this._rafId = null;
    this._endTimer = null;
    this._gain = null;
    this._active = false;
  }

  start({ targetMs, fadeStartMs, fadeEndMs, onFrame, onStop }) {
    this.stop();
    this._active = true;
    const totalSec = Math.max(0.5, targetMs / 1000);
    const ctx = audioEngine.ensureContext();

    const computeFadeAlpha = (elapsedMs) => {
      if (elapsedMs <= fadeStartMs) return 0;
      if (elapsedMs >= fadeEndMs) return 1;
      const p = (elapsedMs - fadeStartMs) / Math.max(1, fadeEndMs - fadeStartMs);
      // Smooth ease-in-out curve into pure #000000 blackout
      return p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
    };

    if (ctx && audioEngine.masterGain) {
      const bus = ctx.createGain();
      bus.gain.setValueAtTime(0.95, ctx.currentTime);
      bus.connect(audioEngine.masterGain);
      this._gain = bus;

      const startAudioTime = ctx.currentTime;
      const perfT0 = performance.now() + 60;
      const t0 = startAudioTime + 0.06;

      // 1) Crisp start BEEP at exact t0!
      playToneBeep(ctx, bus, t0, { freqStart: 1046.5, dur: 0.125, gain: 0.36, type: 'triangle' });
      playToneBeep(ctx, bus, t0, { freqStart: 2093, dur: 0.08, gain: 0.11, type: 'sine' });

      // 2) Low-tone rhythmic BOOPs every 500ms fading smoothly with screen visibility!
      for (let ms = 500; ms < fadeEndMs + 100 && ms < targetMs - 400; ms += 500) {
        const vis = Math.max(0, 1 - computeFadeAlpha(ms));
        if (vis <= 0.02) continue;
        const baseGain = ms % 1000 === 0 ? 0.34 : 0.22;
        const g = baseGain * Math.pow(vis, 1.15);
        playToneBeep(ctx, bus, t0 + ms / 1000, {
          freqStart: 196,
          freqEnd: 168,
          dur: 0.115,
          gain: g,
          type: 'sine',
        });
      }

      // 3) Crisp unmistakable stop BEEP at exact hardware clock t0 + targetMs!
      const tStop = t0 + totalSec;
      playToneBeep(ctx, bus, tStop, { freqStart: 1318.5, dur: 0.18, gain: 0.4, type: 'triangle' });
      playToneBeep(ctx, bus, tStop, { freqStart: 1760, dur: 0.15, gain: 0.22, type: 'sine' });

      let stoppedSent = false;
      const tick = () => {
        if (!this._active) return;
        const audioAdvancing = ctx.state === 'running' && ctx.currentTime > startAudioTime + 0.002;
        const elapsedMs = Math.max(0, audioAdvancing ? (ctx.currentTime - t0) * 1000 : performance.now() - perfT0);
        const clamped = Math.min(targetMs, elapsedMs);
        const fadeAlpha = computeFadeAlpha(clamped);
        const stopped = elapsedMs >= targetMs;
        onFrame?.({ elapsedMs: clamped, fadeAlpha, stopped });

        if (stopped) {
          if (!stoppedSent) {
            stoppedSent = true;
            onStop?.();
          }
          // Let stop beep ring cleanly for 280ms before releasing loop
          if (elapsedMs >= targetMs + 280) {
            this._active = false;
            this._rafId = null;
            return;
          }
        }
        this._rafId = requestAnimationFrame(tick);
      };
      this._rafId = requestAnimationFrame(tick);

      // Backup timer if browser throttles RAF
      this._endTimer = setTimeout(() => {
        if (!stoppedSent && this._active) {
          stoppedSent = true;
          onFrame?.({ elapsedMs: targetMs, fadeAlpha: 1, stopped: true });
          onStop?.();
        }
      }, targetMs + 220);
      return;
    }

    // Fallback monotonic clock if AudioContext is locked/unavailable
    const perfStart = performance.now();
    let stoppedSent = false;
    const tickFallback = () => {
      if (!this._active) return;
      const elapsedMs = Math.max(0, performance.now() - perfStart);
      const clamped = Math.min(targetMs, elapsedMs);
      const fadeAlpha = computeFadeAlpha(clamped);
      const stopped = elapsedMs >= targetMs;
      onFrame?.({ elapsedMs: clamped, fadeAlpha, stopped });
      if (stopped) {
        if (!stoppedSent) {
          stoppedSent = true;
          onStop?.();
        }
        this._active = false;
        this._rafId = null;
        return;
      }
      this._rafId = requestAnimationFrame(tickFallback);
    };
    this._rafId = requestAnimationFrame(tickFallback);
    this._endTimer = setTimeout(() => {
      if (!stoppedSent && this._active) {
        stoppedSent = true;
        onFrame?.({ elapsedMs: targetMs, fadeAlpha: 1, stopped: true });
        onStop?.();
      }
    }, targetMs + 220);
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
        }, 70);
      } catch {
        try { bus.disconnect(); } catch {}
      }
    }
  }
}
