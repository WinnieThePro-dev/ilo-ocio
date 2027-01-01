import React from 'react';
import { EXACT_VECTORS } from '../data/exactVectors.js';

// Exact signature ilo ocio mascot face extracted straight from Win Kim's ilo_ocio.pdf!
// - When used as the standalone mascot icon (useExactMascot=true), renders the EXACT squishy thick donut ring + exact tilted round eyes!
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

/**
 * Exact Color Choice Swatch SVG extracted straight from Win Kim's ilo_ocio.pdf!
 * - When NOT chosen: thin outer black circle (r=50.85), generous white circle (r=47.23),
 *   solid colored circle (r=37.77, NO inner black border), NO eyes.
 * - When CHOSEN: thick chunky black outer circle (r=55.07), crisp white gap (r=39.35),
 *   solid colored circle (r=34.39, NO inner black border), AND the 2 exact off-center
 *   round #000000 eyes that spring-pop in!
 */
export function ColorSwatchSvg({ color, chosen = false, className = '', style = {} }) {
  const sw = EXACT_VECTORS.colorSwatch;
  const c = sw.center;
  const u = sw.unchosen;
  const ch = sw.chosen;

  return (
    <svg
      viewBox={sw.viewBox}
      className={`swatch-svg ${chosen ? 'swatch-svg--chosen' : ''} ${className}`}
      style={style}
      aria-hidden="true"
    >
      {/* Outer black ring */}
      <circle
        cx={c}
        cy={c}
        r={chosen ? ch.outerR : u.outerR}
        fill="#000000"
        className="swatch-ring-outer"
      />
      {/* Crisp white gap */}
      <circle
        cx={c}
        cy={c}
        r={chosen ? ch.whiteR : u.whiteR}
        fill="#FFFFFF"
        className="swatch-ring-white"
      />
      {/* Solid color fill — NO inner black border (matches PDF!) */}
      <circle
        cx={c}
        cy={c}
        r={chosen ? ch.colorR : u.colorR}
        fill={color.hex}
        className="swatch-ring-color"
      />
      {/* Two exact PDF off-center tilted round #000000 eyes — ONLY shown when chosen! */}
      <g
        className="swatch-eyes"
        style={{
          transformOrigin: `${(ch.eye1.cx + ch.eye2.cx) / 2}px ${(ch.eye1.cy + ch.eye2.cy) / 2}px`,
        }}
      >
        <circle
          cx={ch.eye1.cx}
          cy={ch.eye1.cy}
          r={ch.eye1.r}
          fill={color.eye || '#000000'}
          className="swatch-eye"
          style={{ transformOrigin: `${ch.eye1.cx}px ${ch.eye1.cy}px` }}
        />
        <circle
          cx={ch.eye2.cx}
          cy={ch.eye2.cy}
          r={ch.eye2.r}
          fill={color.eye || '#000000'}
          className="swatch-eye"
          style={{ transformOrigin: `${ch.eye2.cx}px ${ch.eye2.cy}px` }}
        />
      </g>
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
