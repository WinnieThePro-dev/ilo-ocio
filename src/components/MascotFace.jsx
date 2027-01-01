import React from 'react';

// Signature ilo ocio mascot face: circle with two cute tilted oval eyes (from ilo_ocio.pdf!)
export function MascotFace({
  fill = '#FFFFFF',
  ringColor = '#000000',
  eyeColor = '#000000',
  ringWidth = 10,
  eyeTilt = -14,
  blink = false,
  className = '',
  style = {},
}) {
  const innerR = 50 - ringWidth / 2;
  return (
    <svg
      viewBox="0 0 100 100"
      className={className}
      style={style}
      aria-hidden="true"
    >
      <circle
        cx="50"
        cy="50"
        r={innerR}
        fill={fill}
        stroke={ringColor}
        strokeWidth={ringWidth}
      />
      {blink ? (
        <>
          <line
            x1="34"
            y1="52"
            x2="45"
            y2="49"
            stroke={eyeColor}
            strokeWidth="5.2"
            strokeLinecap="round"
          />
          <line
            x1="54"
            y1="47"
            x2="65"
            y2="44"
            stroke={eyeColor}
            strokeWidth="5.2"
            strokeLinecap="round"
          />
        </>
      ) : (
        <g transform={`rotate(${eyeTilt} 50 49)`}>
          <ellipse cx="40" cy="50" rx="5.2" ry="7.4" fill={eyeColor} />
          <ellipse cx="60" cy="48" rx="5.2" ry="7.4" fill={eyeColor} />
        </g>
      )}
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
