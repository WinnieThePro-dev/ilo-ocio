import React, { useEffect, useState } from 'react';
import { SimpleLogo } from './SimpleLogo.jsx';
import { audioEngine } from '../audio/audioEngine.js';

/**
 * Pure black loading screen (matches ilo_ocio.pdf):
 * - BGM stops cleanly while loading
 * - Logo enters small → normal with spring fade
 * - Every ~1 second, the 4 colored balls & white contour rotate 90° clockwise
 * - Exits normal → large fade, then black screen fades away!
 */
export function LoadingScreen({ visible, onComplete, durationMs = 2600 }) {
  const [stage, setStage] = useState('hidden'); // hidden | in | hold | out
  const [rotation, setRotation] = useState(0);

  useEffect(() => {
    if (!visible) {
      setStage('hidden');
      setRotation(0);
      return;
    }

    // Remove BGM during loading screen as requested!
    audioEngine.stopBgm({ fade: 0.25 });
    audioEngine.playSfx('loadingIn');
    setRotation(0);
    setStage('in');

    const holdTimer = setTimeout(() => setStage('hold'), 420);

    // Rotate 90° clockwise every 1 second!
    let step = 0;
    const rotInterval = setInterval(() => {
      step += 1;
      setRotation(step * 90);
      audioEngine.playSfx('loadingTick', step);
    }, 950);

    const outTimer = setTimeout(() => {
      clearInterval(rotInterval);
      setStage('out');
      audioEngine.playSfx('loadingOut');
    }, Math.max(1200, durationMs - 520));

    const doneTimer = setTimeout(() => {
      setStage('hidden');
      if (typeof onComplete === 'function') onComplete();
    }, durationMs);

    return () => {
      clearTimeout(holdTimer);
      clearTimeout(outTimer);
      clearTimeout(doneTimer);
      clearInterval(rotInterval);
    };
  }, [visible, durationMs]);

  if (!visible && stage === 'hidden') return null;

  return (
    <div className={`loading-overlay loading-overlay--${stage}`} role="status" aria-label="Loading">
      <div className={`loading-logo-wrap loading-logo-wrap--${stage}`}>
        <div
          className="loading-logo-spinner"
          style={{ transform: `rotate(${rotation}deg)` }}
        >
          <SimpleLogo />
        </div>
      </div>
    </div>
  );
}
