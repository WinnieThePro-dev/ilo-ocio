import React from 'react';
import { getPlayerColor } from '../data/colors.js';
import { CrownIcon } from './MascotFace.jsx';

/**
 * Exact cursor design from ilo_ocio.pdf:
 * - Stationary: circular badge (white if no color picked yet, player's color if chosen) + bold number inside
 * - Moving: morphs into a velocity-oriented teardrop pointer pointing where the player moves!
 * - First joined / current Leader wears a floating animated golden crown!
 */
export function PlayerCursor({
  player,
  motion,
  isCrown,
  tappedAt,
}) {
  const color = getPlayerColor(player.colorIndex);
  const fill = color ? color.hex : '#FFFFFF';
  const textColor = color ? color.text : '#000000';

  const vx = motion?.vx || 0;
  const vy = motion?.vy || 0;
  const speed = Math.hypot(vx, vy);
  const isMoving = Boolean(motion?.moving) || speed > 0.012;
  // Angle in degrees where the teardrop nose points (right = 0, up = -90)
  const angleDeg = isMoving ? (Math.atan2(vy, vx) * 180) / Math.PI : -90;
  const stretch = isMoving ? Math.min(1.24, 1 + speed * 0.45) : 1;

  // Position in viewport % (px transform for 60fps silky smoothness!)
  const px = (motion?.x ?? player.x ?? 0.5) * 100;
  const py = (motion?.y ?? player.y ?? 0.5) * 100;

  // Teardrop path points to the RIGHT (+x) by default so rotating by angleDeg points cleanly in travel direction!
  const teardropPath =
    'M 86 50 C 70 30, 58 14, 42 14 C 22 14, 8 30, 8 50 C 8 70, 22 86, 42 86 C 58 86, 70 70, 86 50 Z';

  return (
    <div
      className="player-cursor"
      style={{
        left: `${px}%`,
        top: `${py}%`,
        transform: 'translate(0, 0)',
        zIndex: isCrown ? 52 : 46 + player.number,
      }}
    >
      <div className="player-cursor-anchor">
        {tappedAt && <div key={tappedAt} className="cursor-tap-ripple" style={{ borderColor: fill }} />}

        {isCrown && <CrownIcon className="player-cursor-crown" />}

        <svg
          viewBox="0 0 100 100"
          className="player-cursor-shape"
          style={{
            transform: isMoving
              ? `rotate(${angleDeg}deg) scaleX(${stretch}) scaleY(${1 / Math.sqrt(stretch)})`
              : 'scale(1)',
          }}
        >
          {isMoving ? (
            <path
              d={teardropPath}
              fill={fill}
              stroke="#000000"
              strokeWidth="9"
              strokeLinejoin="round"
            />
          ) : (
            <circle
              cx="50"
              cy="50"
              r="38"
              fill={fill}
              stroke="#000000"
              strokeWidth="9"
            />
          )}
        </svg>

        {/* Upright player number stays always readable! */}
        <span className="player-cursor-num" style={{ color: textColor }}>
          {player.number}
        </span>

        <span className="player-cursor-name">{player.nickname}</span>
      </div>
    </div>
  );
}
