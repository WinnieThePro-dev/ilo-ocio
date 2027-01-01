import React from 'react';
import { EXACT_VECTORS } from '../data/exactVectors.js';

// Exact signature ilo ocio mascot face extracted straight from Win Kim's ilo_ocio.pdf!
// - When used as the standalone mascot icon (ringOnly=false), renders the EXACT squishy thick donut ring + exact tilted round eyes!
// - When used inside the 12 color swatches (filledDisc=true), renders the exact colored circle + exact round dot eyes matching the PDF tilt!
export function MascotFace({
  fill = '#FFFFFF',
  ringColor = '#000000',
  eyeColor = '#000000',
  ringWidth = 0,
  useExactMascot = false,
  className = '',
  style = {},
}) {
  if (useExactMascot) {
    const m = EXACT_VECTORS.mascot;
    return (
      <svg viewBox={m.viewBox} className={className} style={style} aria-hidden="true">
        {/* Path 0 is the exact squishy thick donut ring; paths 1 & 2 are the exact tilted round eyes */}
        <path d={m.paths[0].d} fill={ringColor} fillRule="evenodd" />
        <path d={m.paths[1].d} fill={eyeColor} />
        <path d={m.paths[2].d} fill={eyeColor} />
      </svg>
    );
  }

  // Exact PDF color swatch / inner circle look: tiny round eyes tilted slightly UP-RIGHT (+14° in screen coords, matching PDF!)
  const r = ringWidth > 0 ? 50 - ringWidth / 2 : 49;
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} aria-hidden="true">
      <circle
        cx="50"
        cy="50"
        r={r}
        fill={fill}
        stroke={ringWidth > 0 ? ringColor : 'none'}
        strokeWidth={ringWidth}
      />
      <circle cx="42.2" cy="52.4" r="4.4" fill={eyeColor} />
      <circle cx="57.8" cy="48.1" r="4.4" fill={eyeColor} />
    </svg>
  );
}

// Crisp golden crown icon for the Leader (Player who controls the game)
export function CrownIcon({ className = '', style = {} }) {
  return (
    <svg viewBox="0 0 40 30" className={className} style={style} aria-hidden="true">
      <path
        d="M4 25 L2 8 L12.5 15 L20 3 L27.5 15 L38 8 L36 25 Z"
        fill="#FFC82C"
        stroke="#000000"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      <circle cx="2" cy="7" r="2.6" fill="#FFC82C" stroke="#000000" strokeWidth="2.2" />
      <circle cx="20" cy="3" r="2.8" fill="#EF477A" stroke="#000000" strokeWidth="2.2" />
      <circle cx="38" cy="7" r="2.6" fill="#FFC82C" stroke="#000000" strokeWidth="2.2" />
      <line x1="8" y1="21" x2="32" y2="21" stroke="#000000" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}
