import React from 'react';

// Simple 4-dot clover logo inside a crisp white organic border (matching ilo_ocio.pdf loading screen!)
export function SimpleLogo({ className = '', style = {} }) {
  return (
    <svg viewBox="0 0 120 120" className={className} style={style} aria-hidden="true">
      {/* Crisp white clover backing surrounding the 4 colored balls */}
      <g fill="#FFFFFF">
        <circle cx="40" cy="40" r="28" />
        <circle cx="80" cy="40" r="28" />
        <circle cx="40" cy="80" r="28" />
        <circle cx="80" cy="80" r="28" />
        <rect x="34" y="34" width="52" height="52" rx="14" />
      </g>
      {/* Subtle dark clover separator so the 4 balls pop cleanly */}
      <g>
        {/* Top-left: Orange */}
        <circle cx="40" cy="40" r="20.5" fill="#F5831F" stroke="#000000" strokeWidth="3.5" />
        <g transform="rotate(-12 40 40)">
          <ellipse cx="35.5" cy="40.5" rx="2.4" ry="3.4" fill="#000000" />
          <ellipse cx="44.5" cy="39.5" rx="2.4" ry="3.4" fill="#000000" />
        </g>

        {/* Top-right: Pink */}
        <circle cx="80" cy="40" r="20.5" fill="#EF477A" stroke="#000000" strokeWidth="3.5" />
        <g transform="rotate(-10 80 40)">
          <ellipse cx="75.5" cy="40.5" rx="2.4" ry="3.4" fill="#000000" />
          <ellipse cx="84.5" cy="39.5" rx="2.4" ry="3.4" fill="#000000" />
        </g>

        {/* Bottom-left: Blue */}
        <circle cx="40" cy="80" r="20.5" fill="#4F66B0" stroke="#000000" strokeWidth="3.5" />
        <g transform="rotate(-14 40 80)">
          <ellipse cx="35.5" cy="80.5" rx="2.4" ry="3.4" fill="#000000" />
          <ellipse cx="44.5" cy="79.5" rx="2.4" ry="3.4" fill="#000000" />
        </g>

        {/* Bottom-right: Mint */}
        <circle cx="80" cy="80" r="20.5" fill="#7AC79B" stroke="#000000" strokeWidth="3.5" />
        <g transform="rotate(-8 80 80)">
          <ellipse cx="75.5" cy="80.5" rx="2.4" ry="3.4" fill="#000000" />
          <ellipse cx="84.5" cy="79.5" rx="2.4" ry="3.4" fill="#000000" />
        </g>
      </g>
    </svg>
  );
}
