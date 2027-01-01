import { useEffect } from 'react';
import { audioEngine } from '../audio/audioEngine.js';

/**
 * Fires escalating timer beeps (faster + higher pitched) as `endsAtMs` approaches 0.
 * Self-rescheduling timeout cleans up immediately on deactivation or unmount.
 */
export function useEscalatingBeep({ active, endsAtMs, clockOffsetMs = 0, windowMs = 10000 }) {
  useEffect(() => {
    if (!active || !endsAtMs) return undefined;

    let timer = null;
    let cancelled = false;

    const schedule = () => {
      if (cancelled) return;
      const rem = endsAtMs - (Date.now() + clockOffsetMs);
      if (rem <= 0) return;

      if (rem > windowMs) {
        timer = setTimeout(schedule, Math.max(20, rem - windowMs));
        return;
      }

      const progress = Math.max(0, Math.min(1, 1 - rem / windowMs));
      audioEngine.playSfx('urgentBeep', progress);

      if (rem > 140) {
        const intervalMs = Math.round(155 + 845 * Math.pow(1 - progress, 1.55));
        timer = setTimeout(schedule, Math.min(intervalMs, Math.max(80, rem - 40)));
      }
    };

    schedule();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [active, endsAtMs, clockOffsetMs, windowMs]);
}
