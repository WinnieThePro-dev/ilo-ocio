import React from 'react';
import { getPlayerColor } from '../data/colors.js';
import { EXACT_VECTORS } from '../data/exactVectors.js';
import { CrownIcon } from './MascotFace.jsx';

/**
 * Exact cursor component extracted straight from Win Kim's ilo_ocio.pdf!
 * - Uses GPU-composited transform (forwarded via ref for ZERO-LAG 120fps movement!)
 * - Continuous smooth morph (0..1) driven directly inside LobbyScreen's rAF loop:
 *     0 = exact chunky black ring + colored disc (`cursorStatic`)
 *     1 = exact asymmetric Illustrator teardrop WITH the 2 tiny eyes on the tip (`cursorMoving`)
 */
export const PlayerCursor = React.forwardRef(function PlayerCursor(
  { player, isCrown, tappedAt },
  ref
) {
  const color = getPlayerColor(player.colorIndex);
  const fill = color ? color.hex : '#FFFFFF';
  const textColor = color ? color.text : '#000000';

  const st = EXACT_VECTORS.cursorStatic;
  const mv = EXACT_VECTORS.cursorMoving;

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

        {/* Stationary exact PDF circle (smoothly cross-faded & scaled via rAF) */}
        <svg viewBox={st.viewBox} className="player-cursor-shape cursor-mode-static">
          <path d={st.paths[0].d} fill="#000000" fillRule="evenodd" />
          <path d={st.paths[1].d} fill={fill} />
        </svg>

        {/* Moving exact PDF asymmetric teardrop WITH tiny cute eyes on the tip! */}
        <svg viewBox={mv.viewBox} className="player-cursor-shape cursor-mode-moving">
          <g
            className="cursor-teardrop-rotator"
            style={{ transformOrigin: `${mv.paths[1].cx}px ${mv.paths[1].cy}px` }}
          >
            <path d={mv.paths[0].d} fill="#000000" fillRule="evenodd" />
            <path d={mv.paths[1].d} fill={fill} />
            <g
              className="cursor-tip-eyes"
              style={{
                transformOrigin: `${(mv.paths[2].cx + mv.paths[3].cx) / 2}px ${(mv.paths[2].cy + mv.paths[3].cy) / 2}px`,
              }}
            >
              <path d={mv.paths[2].d} fill="#000000" />
              <path d={mv.paths[3].d} fill="#000000" />
            </g>
          </g>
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
