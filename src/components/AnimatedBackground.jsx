import React from 'react';

// Uniform stroke thickness (12px on 100×100 viewBox) across ALL floating symbols!
// Includes numbers 1-8, mascot O face, circular arrow from PDF Panel 2,
// plus game-type symbols (music note, pencil, crown, stopwatch, star, sparkles).
const STROKE = 11.5;

const FLOATING_ITEMS = [
  { kind: 'num', val: '1', top: '72%', left: '-2%', size: 'clamp(90px, 14vw, 185px)', r0: -28, r1: -10, dur: 22, delay: -3, tx: 22, ty: -28 },
  { kind: 'num', val: '2', top: '28%', left: '34%', size: 'clamp(80px, 12vw, 158px)', r0: -18, r1: 6, dur: 19, delay: -7, tx: -18, ty: 24 },
  { kind: 'num', val: '3', top: '63%', left: '28%', size: 'clamp(82px, 13vw, 170px)', r0: 26, r1: 8, dur: 24, delay: -11, tx: 16, ty: -22 },
  { kind: 'num', val: '4', top: '-4%', left: '20%', size: 'clamp(78px, 11vw, 148px)', r0: 14, r1: -8, dur: 20, delay: -2, tx: 14, ty: 20 },
  { kind: 'num', val: '5', top: '0%', left: '52%', size: 'clamp(78px, 12vw, 152px)', r0: -22, r1: -4, dur: 23, delay: -8, tx: -20, ty: 18 },
  { kind: 'num', val: '6', top: '-3%', left: '2%', size: 'clamp(88px, 13vw, 170px)', r0: 24, r1: 6, dur: 21, delay: -5, tx: 20, ty: 22 },
  { kind: 'num', val: '7', top: '8%', left: '78%', size: 'clamp(86px, 13vw, 168px)', r0: -14, r1: 12, dur: 25, delay: -9, tx: -16, ty: 26 },
  { kind: 'num', val: '8', top: '76%', left: '54%', size: 'clamp(88px, 13vw, 172px)', r0: 16, r1: -10, dur: 20, delay: -13, tx: 22, ty: -18 },
  { kind: 'mascot', top: '36%', left: '2%', size: 'clamp(92px, 14vw, 176px)', r0: -12, r1: 10, dur: 22, delay: -4, tx: 24, ty: -16 },
  { kind: 'refresh', top: '54%', left: '78%', size: 'clamp(92px, 14vw, 176px)', r0: -18, r1: 24, dur: 26, delay: -6, tx: -18, ty: -24 },
  // Extra game-genre symbols matching uniform thickness:
  { kind: 'music', top: '16%', left: '90%', size: 'clamp(56px, 8vw, 108px)', r0: 12, r1: -12, dur: 17, delay: -1, tx: -14, ty: 18 },
  { kind: 'pencil', top: '72%', left: '88%', size: 'clamp(56px, 8vw, 104px)', r0: -25, r1: -5, dur: 18, delay: -10, tx: -16, ty: -14 },
  { kind: 'crown', top: '20%', left: '62%', size: 'clamp(52px, 7.5vw, 96px)', r0: -14, r1: 8, dur: 19, delay: -12, tx: 14, ty: 16 },
  { kind: 'clock', top: '82%', left: '18%', size: 'clamp(54px, 7.5vw, 98px)', r0: 10, r1: -10, dur: 21, delay: -7, tx: 12, ty: -20 },
  { kind: 'star', top: '44%', left: '64%', size: 'clamp(48px, 6.5vw, 84px)', r0: -20, r1: 22, dur: 16, delay: -2, tx: -12, ty: -16 },
  { kind: 'dpad', top: '54%', left: '44%', size: 'clamp(50px, 7vw, 88px)', r0: 18, r1: -6, dur: 20, delay: -14, tx: 18, ty: 14 },
];

// Small crisp colored confetti dots matching the 4 hero colors (PDF Panel 2)
const CONFETTI_DOTS = [
  { color: '#F5831F', top: '14%', left: '17%', size: 16, dur: 9, delay: -1, tx: 10, ty: -14 },
  { color: '#EF477A', top: '22%', left: '28%', size: 13, dur: 11, delay: -4, tx: -12, ty: 12 },
  { color: '#4F66B0', top: '34%', left: '22%', size: 18, dur: 10, delay: -2, tx: 14, ty: 10 },
  { color: '#7AC79B', top: '62%', left: '19%', size: 15, dur: 12, delay: -6, tx: -10, ty: -16 },
  { color: '#F5831F', top: '52%', left: '60%', size: 16, dur: 8, delay: -3, tx: 12, ty: -12 },
  { color: '#EF477A', top: '70%', left: '72%', size: 18, dur: 11, delay: -5, tx: -14, ty: 12 },
  { color: '#7AC79B', top: '26%', left: '70%', size: 14, dur: 9, delay: -7, tx: 10, ty: 14 },
  { color: '#4F66B0', top: '12%', left: '48%', size: 14, dur: 13, delay: -2, tx: -10, ty: 16 },
  { color: '#F5831F', top: '86%', left: '40%', size: 15, dur: 10, delay: -8, tx: 14, ty: -10 },
  { color: '#EF477A', top: '82%', left: '84%', size: 13, dur: 9, delay: -3, tx: -12, ty: -12 },
];

function SymbolGlyph({ item }) {
  switch (item.kind) {
    case 'num':
      return (
        <svg viewBox="0 0 100 100" fill="none">
          <text
            x="50"
            y="78"
            textAnchor="middle"
            fill="currentColor"
            style={{
              fontFamily: 'Fredoka, Nunito, sans-serif',
              fontSize: '96px',
              fontWeight: 700,
            }}
          >
            {item.val}
          </text>
        </svg>
      );
    case 'mascot':
      return (
        <svg viewBox="0 0 100 100" fill="none">
          <circle cx="50" cy="50" r="36" stroke="currentColor" strokeWidth={STROKE} />
          <g transform="rotate(-14 50 50)">
            <ellipse cx="40" cy="50" rx="5.5" ry="7.8" fill="currentColor" />
            <ellipse cx="60" cy="48" rx="5.5" ry="7.8" fill="currentColor" />
          </g>
        </svg>
      );
    case 'refresh':
      return (
        <svg viewBox="0 0 100 100" fill="none">
          <path
            d="M78 36 A33 33 0 1 0 82 58"
            stroke="currentColor"
            strokeWidth={STROKE}
            strokeLinecap="round"
          />
          <path
            d="M66 18 L81 36 L60 40"
            stroke="currentColor"
            strokeWidth={STROKE}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'music':
      return (
        <svg viewBox="0 0 100 100" fill="none">
          <path
            d="M42 72 V24 L80 16 V62"
            stroke="currentColor"
            strokeWidth={STROKE}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="30" cy="74" r="12" fill="currentColor" />
          <circle cx="68" cy="64" r="12" fill="currentColor" />
        </svg>
      );
    case 'pencil':
      return (
        <svg viewBox="0 0 100 100" fill="none">
          <path
            d="M20 80 L28 56 L68 16 L84 32 L44 72 Z"
            stroke="currentColor"
            strokeWidth={STROKE}
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'crown':
      return (
        <svg viewBox="0 0 100 100" fill="none">
          <path
            d="M16 74 L12 32 L36 48 L50 22 L64 48 L88 32 L84 74 Z"
            stroke="currentColor"
            strokeWidth={STROKE}
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'clock':
      return (
        <svg viewBox="0 0 100 100" fill="none">
          <circle cx="50" cy="54" r="31" stroke="currentColor" strokeWidth={STROKE} />
          <path d="M50 38 V54 L62 62" stroke="currentColor" strokeWidth={STROKE} strokeLinecap="round" strokeLinejoin="round" />
          <line x1="38" y1="14" x2="62" y2="14" stroke="currentColor" strokeWidth={STROKE} strokeLinecap="round" />
        </svg>
      );
    case 'star':
      return (
        <svg viewBox="0 0 100 100" fill="none">
          <path
            d="M50 14 L61 38 L86 41 L67 59 L72 84 L50 71 L28 84 L33 59 L14 41 L39 38 Z"
            stroke="currentColor"
            strokeWidth={STROKE}
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'dpad':
      return (
        <svg viewBox="0 0 100 100" fill="none">
          <line x1="50" y1="18" x2="50" y2="82" stroke="currentColor" strokeWidth={STROKE + 2} strokeLinecap="round" />
          <line x1="18" y1="50" x2="82" y2="50" stroke="currentColor" strokeWidth={STROKE + 2} strokeLinecap="round" />
        </svg>
      );
    default:
      return null;
  }
}

export function AnimatedBackground({ calm = false }) {
  return (
    <div className="bg-canvas" aria-hidden="true">
      <div className="bg-blob bg-blob--mint" />
      <div className="bg-blob bg-blob--blue" />
      <div className="bg-blob bg-blob--pink" />
      <div className="bg-blob bg-blob--orange" />
      <div className="bg-halftone" />
      <div className="bg-symbols" style={{ opacity: calm ? 0.52 : 1 }}>
        {FLOATING_ITEMS.map((item, idx) => (
          <div
            key={idx}
            className="bg-symbol"
            style={{
              top: item.top,
              left: item.left,
              width: item.size,
              height: item.size,
              '--r0': `${item.r0}deg`,
              '--r1': `${item.r1}deg`,
              '--dur': `${item.dur}s`,
              '--delay': `${item.delay}s`,
              '--tx': `${item.tx}px`,
              '--ty': `${item.ty}px`,
            }}
          >
            <SymbolGlyph item={item} />
          </div>
        ))}
        {CONFETTI_DOTS.map((d, idx) => (
          <div
            key={`dot-${idx}`}
            className="bg-dot"
            style={{
              background: d.color,
              top: d.top,
              left: d.left,
              width: d.size,
              height: d.size,
              '--dur': `${d.dur}s`,
              '--delay': `${d.delay}s`,
              '--tx': `${d.tx}px`,
              '--ty': `${d.ty}px`,
            }}
          />
        ))}
      </div>
    </div>
  );
}
