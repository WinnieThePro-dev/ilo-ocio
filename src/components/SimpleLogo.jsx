import React from 'react';
import { EXACT_VECTORS } from '../data/exactVectors.js';

/**
 * EXACT simple 4-dot clover logo extracted straight from Win Kim's ilo_ocio.pdf!
 * - Outer black border (id === 1): STATIONARY
 * - White clover surround (id === 5) + 4 colored balls (ids 6, 2, 4, 3): ROTATE clockwise!
 * - Two cute center eyes (ids 7, 8): STAY STILL on top!
 */
export function SimpleLogo({ rotation = 0, className = '', style = {} }) {
  const s = EXACT_VECTORS.simpleLogo;
  const byId = Object.fromEntries(s.paths.map((p) => [p.id, p]));
  const cloverCenter = byId[5];

  return (
    <svg viewBox={s.viewBox} className={className} style={style} aria-hidden="true">
      {/* 1. Stationary outer black shape */}
      <path d={byId[1].d} fill={byId[1].fill} fillRule="evenodd" />

      {/* 2. Rotating white clover + 4 colored circles */}
      <g
        className="simple-logo-balls"
        style={{
          transform: `rotate(${rotation}deg)`,
          transformOrigin: `${cloverCenter.cx}px ${cloverCenter.cy}px`,
        }}
      >
        <path d={byId[5].d} fill={byId[5].fill} fillRule="evenodd" />
        {[6, 2, 4, 3].map((id) => (
          <path key={id} d={byId[id].d} fill={byId[id].fill} fillRule="evenodd" />
        ))}
      </g>

      {/* 3. Stationary eyes on top — NEVER rotate! */}
      <path d={byId[7].d} fill={byId[7].fill} />
      <path d={byId[8].d} fill={byId[8].fill} />
    </svg>
  );
}
