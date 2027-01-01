import React from 'react';
import { EXACT_VECTORS } from '../data/exactVectors.js';

// EXACT simple 4-dot clover logo extracted straight from Win Kim's ilo_ocio.pdf!
// Includes the exact outer black shape, white clover surround, 4 colored balls, AND the 2 cute center eyes!
export function SimpleLogo({ className = '', style = {} }) {
  const s = EXACT_VECTORS.simpleLogo;
  return (
    <svg viewBox={s.viewBox} className={className} style={style} aria-hidden="true">
      {s.paths.map((p) => (
        <path
          key={p.id}
          d={p.d}
          fill={p.fill}
          fillRule="evenodd"
        />
      ))}
    </svg>
  );
}
