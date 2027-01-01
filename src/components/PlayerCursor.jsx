import React from 'react';
import { getPlayerColor } from '../data/colors.js';
import { CrownIcon } from './MascotFace.jsx';

/**
 * Pure parametric 4-segment cubic Bezier circle-to-teardrop morph!
 * - Centered at (0, 0) pointing straight UP (-Y).
 * - At m = 0: exact perfect circle of radius R.
 * - As m -> 1: the top vertex smoothly extrudes outward to -(R + ext) like a liquid beak,
 *   while the bottom half stays a clean round circle hugging the inner colored disc!
 */
export function buildTeardropPath(R, ext, m) {
  const t = Math.max(0, Math.min(1, m));
  const k = 0.5522847;
  const tipY = -(R + t * ext);
  const tipK = R * k * (1 - 0.62 * t);
  const sideX = R * (1 - 0.06 * t);
  const sideY = -(R * k + t * ext * 0.42);
  const botK = R * k;

  return [
    `M 0 ${tipY.toFixed(2)}`,
    `C ${tipK.toFixed(2)} ${tipY.toFixed(2)}, ${sideX.toFixed(2)} ${sideY.toFixed(2)}, ${R.toFixed(2)} 0`,
    `C ${R.toFixed(2)} ${botK.toFixed(2)}, ${botK.toFixed(2)} ${R.toFixed(2)}, 0 ${R.toFixed(2)}`,
    `C ${(-botK).toFixed(2)} ${R.toFixed(2)}, ${(-R).toFixed(2)} ${botK.toFixed(2)}, ${(-R).toFixed(2)} 0`,
    `C ${(-sideX).toFixed(2)} ${sideY.toFixed(2)}, ${(-tipK).toFixed(2)} ${tipY.toFixed(2)}, 0 ${tipY.toFixed(2)}`,
    'Z',
  ].join(' ');
}

/**
 * Zero-clipping, true shape-morphing cursor (NO opacity cross-fade!):
 * - Single square viewBox="-120 -120 240 240" with overflow: visible so the beak NEVER clips at any angle!
 * - Outer black shell & white ring physically extrude into a smooth teardrop pointer when moving.
 * - Two tiny round #000 eyes ride smoothly out into the protruding white beak!
 * - Inner colored disc & upright HeadLineA number stay crisp and centered at (0, 0).
 */
export const PlayerCursor = React.forwardRef(function PlayerCursor(
  { player, isCrown, tappedAt },
  ref
) {
  const color = getPlayerColor(player.colorIndex);
  const fill = color ? color.hex : '#FFFFFF';
  const textColor = color ? color.text : '#000000';

  return (
    <div
      ref={ref}
      className="player-cursor"
      style={{
        zIndex: isCrown ? 52 : 46 + player.number,
        transform: `translate3d(${(player.x ?? 0.5) * window.innerWidth}px, ${(player.y ?? 0.5) * window.innerHeight}px, 0)`,
      }}
    >
      <div className="player-cursor-anchor">
        {tappedAt && (
          <div key={tappedAt} className="cursor-tap-ripple" style={{ borderColor: fill }} />
        )}

        {isCrown && <CrownIcon className="player-cursor-crown" />}

        <svg
          viewBox="-120 -120 240 240"
          className="player-cursor-svg"
          style={{ overflow: 'visible' }}
          aria-hidden="true"
        >
          <g className="cursor-morph-rotator">
            <path className="cursor-outer-path" d={buildTeardropPath(55, 44, 0)} fill="#000000" />
            <path className="cursor-white-path" d={buildTeardropPath(41, 38, 0)} fill="#FFFFFF" />
            <g
              className="cursor-tip-eyes"
              style={{ transformOrigin: '0px -56px', transform: 'translateY(14px) scale(0)' }}
            >
              <circle cx="-11" cy="-54" r="5.8" fill="#000000" />
              <circle cx="11" cy="-58" r="5.8" fill="#000000" />
            </g>
          </g>
          <circle cx="0" cy="0" r="35" fill={fill} />
        </svg>

        {/* Always-upright exact HeadLineA player number! */}
        <span className="player-cursor-num" style={{ color: textColor }}>
          {player.number}
        </span>

        <span className="player-cursor-name">{player.nickname}</span>
      </div>
    </div>
  );
});
