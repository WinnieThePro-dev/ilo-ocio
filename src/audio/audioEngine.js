import { ProceduralBGM } from './bgm.js';
import { SFX } from './sfx.js';

const STORAGE_KEY = 'ilo_ocio_prefs_v2';

const DEFAULT_PREFS = {
  lang: 'en',
  music: true,
  sfx: true,
};

export function loadPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw);
    return {
      lang: parsed.lang === 'ko' ? 'ko' : 'en',
      music: parsed.music !== false,
      sfx: parsed.sfx !== false,
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function savePrefs(prefs) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      lang: prefs.lang,
      music: prefs.music,
      sfx: prefs.sfx,
    }));
  } catch {}
}

/**
 * Silky-smooth anticipated raised-cosine bell envelope around a single drum hit.
 * - offset = posSec - beatTimeSec
 * - Rise (-0.048s -> +0.032s, 80ms): gentle ease-in-out rise, ZERO sudden snap!
 * - Settle (+0.032s -> +0.360s, 328ms): plush cosine release curve.
 */
export function evaluateSmoothBeatEnvelope(offset) {
  if (offset < -0.048 || offset > 0.36) return 0;
  if (offset <= 0.032) {
    const u = (offset + 0.048) / 0.08;
    return 0.5 - 0.5 * Math.cos(Math.PI * u);
  }
  const u = (offset - 0.032) / 0.328;
  return Math.pow(0.5 + 0.5 * Math.cos(Math.PI * u), 1.6);
}

/**
 * Binary search finding the index of the first beat with `beat.t >= targetSec`.
 */
function lowerBoundBeat(beats, targetSec) {
  let lo = 0;
  let hi = beats.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (beats[mid].t < targetSec) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.bgmGain = null;
    this.sfxGain = null;
    this.bgm = new ProceduralBGM();
    this.prefs = loadPrefs();
    this.desiredBgmMode = null;
    this.bgmDuckFactor = 1;

    // Smooth large-drum beat timeline state
    this.beatPulse = 0;
    this.beatCount = 0;
    this.lastStrength = 0;
    this.lastBeatKey = null;
    this.lastSampleMs = 0;

    // Lazy hidden iOS 17.4+/18+ Safari Taptic Engine switch element
    this._iosHapticLabel = null;
  }

  ensureContext() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.88;
      this.masterGain.connect(this.ctx.destination);

      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = this.prefs.music ? 0.58 : 0;
      this.bgmGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.prefs.sfx ? 0.92 : 0;
      this.sfxGain.connect(this.masterGain);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock() {
    const ctx = this.ensureContext();
    if (ctx) {
      this.bgm.preload(ctx);
    }
    return ctx;
  }

  /**
   * Samples the smooth raised-cosine beat envelope synced directly to the offline-analyzed
   * large kick-drum timestamps of the playing track (independent of music output volume!).
   * Deduplicates calls within 8ms so Home & Lobby icons share the exact same beat pulse per frame.
   */
  sampleBeat(dtSec = 0.016) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this.lastSampleMs < 8) {
      return {
        pulse: this.beatPulse,
        beatCount: this.beatCount,
        direction: this.beatCount % 2 === 0 ? 1 : -1,
        strength: this.lastStrength,
      };
    }
    this.lastSampleMs = now;
    const dt = Math.min(0.05, Math.max(0.004, dtSec));

    if (
      !this.prefs.music ||
      !this.desiredBgmMode ||
      !this.ctx ||
      this.ctx.state !== 'running'
    ) {
      this.beatPulse *= Math.exp(-10 * dt);
      this.lastStrength = 0;
      return {
        pulse: this.beatPulse,
        beatCount: this.beatCount,
        direction: this.beatCount % 2 === 0 ? 1 : -1,
        strength: 0,
      };
    }

    const timeline = this.bgm.getBeatTimeline(this.ctx);
    if (!timeline || !timeline.beats || timeline.beats.length === 0) {
      this.beatPulse *= Math.exp(-10 * dt);
      return {
        pulse: this.beatPulse,
        beatCount: this.beatCount,
        direction: this.beatCount % 2 === 0 ? 1 : -1,
        strength: this.lastStrength,
      };
    }

    const { isCustom, posSec, duration, beats } = timeline;
    let targetPulse = 0;
    let peakStrength = 0;
    let triggeredBeat = null;

    // Check beats near posSec (and handle seamless loop wraparound for custom MP3 tracks)
    const idx = lowerBoundBeat(beats, posSec - 0.38);
    for (let i = Math.max(0, idx - 1); i < beats.length; i++) {
      const b = beats[i];
      const offset = posSec - b.t;
      if (offset < -0.06) break;
      const env = evaluateSmoothBeatEnvelope(offset);
      if (env > 0) {
        const contrib = env * b.strength;
        if (contrib > targetPulse) {
          targetPulse = contrib;
          peakStrength = b.strength;
        }
      }
      if (offset >= 0 && offset <= 0.08) {
        triggeredBeat = b.t;
      }
    }

    // Handle loop boundary when posSec is near 0 or near track duration
    if (isCustom && duration > 1) {
      if (posSec < 0.38) {
        const tailIdx = lowerBoundBeat(beats, duration - 0.38);
        for (let i = tailIdx; i < beats.length; i++) {
          const b = beats[i];
          const offset = posSec + (duration - b.t);
          const env = evaluateSmoothBeatEnvelope(offset);
          if (env > 0) {
            const contrib = env * b.strength;
            if (contrib > targetPulse) {
              targetPulse = contrib;
              peakStrength = b.strength;
            }
          }
        }
      }
      if (duration - posSec < 0.06) {
        for (let i = 0; i < Math.min(3, beats.length); i++) {
          const b = beats[i];
          const offset = posSec - duration - b.t;
          if (offset < -0.06) break;
          const env = evaluateSmoothBeatEnvelope(offset);
          if (env > 0) {
            const contrib = env * b.strength;
            if (contrib > targetPulse) {
              targetPulse = contrib;
              peakStrength = b.strength;
            }
          }
        }
      }
    }

    if (triggeredBeat !== null && triggeredBeat !== this.lastBeatKey) {
      this.lastBeatKey = triggeredBeat;
      this.beatCount += 1;
    }

    targetPulse = Math.min(1.0, targetPulse);
    const alpha = 1 - Math.exp(-26 * dt);
    this.beatPulse += (targetPulse - this.beatPulse) * alpha;
    if (peakStrength > 0) this.lastStrength = peakStrength;

    return {
      pulse: this.beatPulse,
      beatCount: this.beatCount,
      direction: this.beatCount % 2 === 0 ? 1 : -1,
      strength: this.lastStrength,
    };
  }

  applyPrefs(nextPrefs) {
    this.prefs = {
      lang: nextPrefs.lang === 'ko' ? 'ko' : 'en',
      music: Boolean(nextPrefs.music),
      sfx: Boolean(nextPrefs.sfx),
    };
    savePrefs(this.prefs);
    if (this.ctx) {
      const t = this.ctx.currentTime;
      this.bgmGain.gain.setTargetAtTime(this.prefs.music ? 0.58 * this.bgmDuckFactor : 0, t, 0.08);
      this.sfxGain.gain.setTargetAtTime(this.prefs.sfx ? 0.92 : 0, t, 0.04);
    }
    if (!this.prefs.music) {
      this.bgm.stop();
    } else if (this.desiredBgmMode && this.ctx) {
      this.bgm.start(this.ctx, this.bgmGain, this.desiredBgmMode);
    }
  }

  duckBgm(factor = 1, rampSec = 0.2) {
    this.bgmDuckFactor = Math.max(0, Math.min(1, factor));
    if (!this.ctx || !this.bgmGain) return;
    const target = this.prefs.music ? 0.58 * this.bgmDuckFactor : 0;
    this.bgmGain.gain.setTargetAtTime(target, this.ctx.currentTime, Math.max(0.03, rampSec * 0.45));
  }

  startBgm(mode = 'home') {
    this.desiredBgmMode = mode;
    this.bgmDuckFactor = 1;
    if (!this.prefs.music) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.bgmGain.gain.setTargetAtTime(0.58, ctx.currentTime, 0.25);
    this.bgm.start(ctx, this.bgmGain, mode);
  }

  stopBgm({ fade = 0.2 } = {}) {
    this.desiredBgmMode = null;
    if (!this.ctx) {
      this.bgm.stop();
      return;
    }
    this.bgmGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, fade * 0.4);
    setTimeout(() => {
      if (!this.desiredBgmMode) this.bgm.stop();
    }, fade * 1000);
  }

  playSfx(name, ...args) {
    if (!this.prefs.sfx) return;
    const ctx = this.ensureContext();
    if (!ctx || typeof SFX[name] !== 'function') return;
    SFX[name](ctx, this.sfxGain, ...args);
  }

  _triggerIosHaptic() {
    if (typeof document === 'undefined' || !document.body) return;
    try {
      if (!this._iosHapticLabel) {
        const id = 'ilo-ocio-ios-haptic-switch';
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.id = id;
        input.setAttribute('switch', '');
        input.setAttribute('aria-hidden', 'true');
        input.style.cssText = 'position:fixed;left:-9999px;top:-9999px;opacity:0;pointer-events:none;width:1px;height:1px;';

        const label = document.createElement('label');
        label.htmlFor = id;
        label.setAttribute('aria-hidden', 'true');
        label.style.cssText = 'position:fixed;left:-9999px;top:-9999px;opacity:0;pointer-events:none;width:1px;height:1px;';

        document.body.appendChild(input);
        document.body.appendChild(label);
        this._iosHapticLabel = label;
      }
      this._iosHapticLabel.click();
    } catch {}
  }

  vibrate(pattern = 12) {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        const ok = navigator.vibrate(pattern);
        if (ok) return;
      } catch {}
    }
    // iPhone / iOS 17.4+ Safari Taptic Engine fallback via hidden <input type="checkbox" switch>
    this._triggerIosHaptic();
  }
}

export const audioEngine = new AudioEngine();
