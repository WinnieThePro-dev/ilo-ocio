import React from 'react';

// Uniform stroke thickness (11.5px on 100×100 viewBox) across ALL floating symbols!
// All symbols draw solid #000 inside ONE shared .bg-symbols-layer (opacity + soft blur),
// so even crossing shapes NEVER darken where they overlap!
const STROKE = 11.5;

// 10 massive, ultra-slow symbols drifting cleanly in and out of the screen edges!
// Note: .bg-symbols-layer is 50%×50% scaled 2× for lightweight GPU blur, so on-screen size is 2× listed size (240px–660px!).
const FLOATING_ITEMS = [
  { kind: 'num', val: '6', top: '-22%', left: '-18%', size: 'clamp(145px, 19.5vw, 330px)', r0: -18, r1: 12,  dur: 175, delay: -22, ax: '14vw',  ay: '10vh',  bx: '6vw',   by: '14vh' },
  { kind: 'num', val: '5', top: '-26%', left: '54%',  size: 'clamp(145px, 19.5vw, 325px)', r0: -20, r1: 10,  dur: 195, delay: -68, ax: '-13vw', ay: '12vh',  bx: '14vw',  by: '9vh' },
  { kind: 'mascot',        top: '18%',  left: '-24%', size: 'clamp(150px, 20vw, 330px)',   r0: -12, r1: 16,  dur: 220, delay: -44, ax: '16vw',  ay: '-9vh',  bx: '10vw',  by: '12vh' },
  { kind: 'crown',         top: '12%',  left: '34%',  size: 'clamp(120px, 16vw, 265px)',   r0: -14, r1: 12,  dur: 185, delay: -90, ax: '12vw',  ay: '11vh',  bx: '-14vw', by: '-9vh' },
  { kind: 'music',         top: '16%',  left: '78%',  size: 'clamp(122px, 16vw, 270px)',   r0: 14,  r1: -16, dur: 205, delay: -120, ax: '-15vw', ay: '10vh', bx: '9vw',   by: '-11vh' },

  { kind: 'num', val: '2', top: '44%',  left: '10%',  size: 'clamp(145px, 19vw, 320px)',   r0: -16, r1: 14,  dur: 235, delay: -18, ax: '16vw',  ay: '-12vh', bx: '-12vw', by: '11vh' },
  { kind: 'refresh',       top: '50%',  left: '76%',  size: 'clamp(148px, 19.5vw, 326px)', r0: -16, r1: 24,  dur: 215, delay: -84, ax: '-16vw', ay: '-13vh', bx: '10vw',  by: '9vh' },
  { kind: 'num', val: '1', top: '76%',  left: '-14%', size: 'clamp(146px, 19.5vw, 328px)', r0: -22, r1: -2,  dur: 190, delay: -54, ax: '15vw',  ay: '-14vh', bx: '9vw',   by: '8vh' },
  { kind: 'num', val: '8', top: '80%',  left: '48%',  size: 'clamp(146px, 19.5vw, 328px)', r0: 16,  r1: -14, dur: 160, delay: -102, ax: '-14vw', ay: '-12vh', bx: '12vw', by: '9vh' },
  { kind: 'pencil',        top: '74%',  left: '84%',  size: 'clamp(124px, 16vw, 270px)',   r0: -22, r1: 8,   dur: 150, delay: -36, ax: '-15vw', ay: '-13vh', bx: '-8vw',  by: '-14vh' },
];

// Small crisp colored confetti dots matching the 4 hero colors (PDF Panel 2) — slow & calm
const CONFETTI_DOTS = [
  { color: '#F5831F', top: '14%', left: '17%', size: 14, dur: 64, delay: -8,  ax: '12vw',  ay: '10vh',  bx: '-9vw',  by: '14vh' },
  { color: '#EF477A', top: '22%', left: '28%', size: 12, dur: 74, delay: -24, ax: '-12vw', ay: '11vh',  bx: '10vw',  by: '-9vh' },
  { color: '#4F66B0', top: '34%', left: '22%', size: 16, dur: 68, delay: -16, ax: '14vw',  ay: '-10vh', bx: '7vw',   by: '12vh' },
  { color: '#7AC79B', top: '62%', left: '19%', size: 14, dur: 82, delay: -36, ax: '13vw',  ay: '-14vh', bx: '-10vw', by: '-8vh' },
  { color: '#F5831F', top: '52%', left: '60%', size: 15, dur: 58, delay: -12, ax: '-13vw', ay: '-11vh', bx: '11vw',  by: '10vh' },
  { color: '#EF477A', top: '70%', left: '72%', size: 16, dur: 76, delay: -28, ax: '-14vw', ay: '-12vh', bx: '10vw',  by: '-13vh' },
  { color: '#7AC79B', top: '26%', left: '70%', size: 13, dur: 88, delay: -44, ax: '-13vw', ay: '12vh',  bx: '12vw',  by: '9vh' },
  { color: '#4F66B0', top: '12%', left: '48%', size: 13, dur: 78, delay: -18, ax: '12vw',  ay: '13vh',  bx: '-11vw', by: '10vh' },
  { color: '#F5831F', top: '86%', left: '40%', size: 14, dur: 66, delay: -32, ax: '14vw',  ay: '-12vh', bx: '-12vw', by: '-9vh' },
  { color: '#EF477A', top: '82%', left: '84%', size: 12, dur: 62, delay: -20, ax: '-13vw', ay: '-12vh', bx: '-7vw',  by: '-16vh' },
];

function SymbolGlyph({ item }) {
  switch (item.kind) {
    case 'num':
      return (
        <svg viewBox="0 0 100 100" fill="none">
          <text
            x="50"
            y="80"
            textAnchor="middle"
            fill="#000000"
            style={{
              fontFamily: "var(--font-num), 'HeadLineA', 'Black Han Sans', sans-serif",
              fontSize: '96px',
              fontWeight: 400,
            }}
          >
            {item.val}
          </text>
        </svg>
      );
    case 'mascot':
      return (
        <svg viewBox="0 0 100 100" fill="none">
          <circle cx="50" cy="50" r="36" stroke="#000000" strokeWidth={STROKE + 3} />
          <circle cx="42" cy="52" r="5" fill="#000000" />
          <circle cx="58" cy="48" r="5" fill="#000000" />
        </svg>
      );
    case 'refresh':
      return (
        <svg viewBox="0 0 100 100" fill="none">
          <path
            d="M78 36 A33 33 0 1 0 82 58"
            stroke="#000000"
            strokeWidth={STROKE}
            strokeLinecap="round"
          />
          <path
            d="M66 18 L81 36 L60 40"
            stroke="#000000"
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
            stroke="#000000"
            strokeWidth={STROKE}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="30" cy="74" r="12.5" fill="#000000" />
          <circle cx="68" cy="64" r="12.5" fill="#000000" />
        </svg>
      );
    case 'pencil':
      return (
        <svg viewBox="0 0 100 100" fill="none">
          <path
            d="M20 80 L28 56 L68 16 L84 32 L44 72 Z"
            stroke="#000000"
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
            stroke="#000000"
            strokeWidth={STROKE}
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'clock':
      return (
        <svg viewBox="0 0 100 100" fill="none">
          <circle cx="50" cy="54" r="31" stroke="#000000" strokeWidth={STROKE} />
          <path d="M50 38 V54 L62 62" stroke="#000000" strokeWidth={STROKE} strokeLinecap="round" strokeLinejoin="round" />
          <line x1="38" y1="14" x2="62" y2="14" stroke="#000000" strokeWidth={STROKE} strokeLinecap="round" />
        </svg>
      );
    case 'star':
      return (
        <svg viewBox="0 0 100 100" fill="none">
          <path
            d="M50 14 L61 38 L86 41 L67 59 L72 84 L50 71 L28 84 L33 59 L14 41 L39 38 Z"
            stroke="#000000"
            strokeWidth={STROKE}
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'dpad':
      return (
        <svg viewBox="0 0 100 100" fill="none">
          <line x1="50" y1="18" x2="50" y2="82" stroke="#000000" strokeWidth={STROKE + 2} strokeLinecap="round" />
          <line x1="18" y1="50" x2="82" y2="50" stroke="#000000" strokeWidth={STROKE + 2} strokeLinecap="round" />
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
      <div className="bg-halftone-corners" />
      <div className="bg-symbols" style={{ opacity: calm ? 0.65 : 1 }}>
        {/* Single flattened opacity + cinematic soft blur layer: ZERO dark overlap! */}
        <div className="bg-symbols-layer">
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
                '--ax': item.ax,
                '--ay': item.ay,
                '--bx': item.bx,
                '--by': item.by,
              }}
            >
              <SymbolGlyph item={item} />
            </div>
          ))}
        </div>
        <div className="bg-dots-layer">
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
                '--ax': d.ax,
                '--ay': d.ay,
                '--bx': d.bx,
                '--by': d.by,
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
