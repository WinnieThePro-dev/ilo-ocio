import React from 'react';

// Uniform stroke thickness (11.5px on 100×100 viewBox) across ALL floating symbols!
// All symbols draw solid #000 inside ONE shared .bg-symbols-layer (opacity + soft blur),
// so even crossing shapes NEVER darken where they overlap!
const STROKE = 11.5;

// Way larger (~2x), slower (55s–92s), drifting cleanly in and out of the viewport edges!
const FLOATING_ITEMS = [
  { kind: 'num', val: '6', top: '-12%', left: '-14%', size: 'clamp(170px, 25vw, 350px)', r0: -18, r1: 14,  dur: 62, delay: -8,  ax: '34vw',  ay: '24vh',  bx: '14vw',  by: '48vh' },
  { kind: 'num', val: '4', top: '-16%', left: '26%',  size: 'clamp(160px, 22vw, 310px)', r0: 14,  r1: -16, dur: 74, delay: -22, ax: '30vw',  ay: '34vh',  bx: '-26vw', by: '20vh' },
  { kind: 'num', val: '5', top: '-10%', left: '60%',  size: 'clamp(165px, 23vw, 325px)', r0: -22, r1: 10,  dur: 78, delay: -38, ax: '-28vw', ay: '32vh',  bx: '32vw',  by: '26vh' },
  { kind: 'num', val: '7', top: '-8%',  left: '86%',  size: 'clamp(170px, 24vw, 340px)', r0: -14, r1: 20,  dur: 68, delay: -14, ax: '-36vw', ay: '28vh',  bx: '16vw',  by: '44vh' },

  { kind: 'mascot',  top: '28%', left: '-16%', size: 'clamp(180px, 26vw, 360px)', r0: -12, r1: 18,  dur: 84, delay: -30, ax: '38vw',  ay: '-22vh', bx: '22vw',  by: '30vh' },
  { kind: 'crown',   top: '20%', left: '40%',  size: 'clamp(130px, 18vw, 250px)', r0: -16, r1: 14,  dur: 66, delay: -16, ax: '36vw',  ay: '26vh',  bx: '-32vw', by: '-24vh' },
  { kind: 'music',   top: '22%', left: '92%',  size: 'clamp(136px, 19vw, 260px)', r0: 14,  r1: -18, dur: 70, delay: -44, ax: '-38vw', ay: '24vh',  bx: '14vw',  by: '-26vh' },

  { kind: 'num', val: '2', top: '48%', left: '14%',  size: 'clamp(165px, 23vw, 320px)', r0: -18, r1: 14,  dur: 88, delay: -6,  ax: '40vw',  ay: '-30vh', bx: '-28vw', by: '26vh' },
  { kind: 'star',          top: '44%', left: '68%',  size: 'clamp(132px, 18vw, 246px)', r0: -24, r1: 30,  dur: 58, delay: -24, ax: '-34vw', ay: '-28vh', bx: '28vw',  by: '30vh' },
  { kind: 'refresh',       top: '56%', left: '84%',  size: 'clamp(176px, 25vw, 350px)', r0: -18, r1: 32,  dur: 92, delay: -34, ax: '-40vw', ay: '-32vh', bx: '18vw',  by: '22vh' },

  { kind: 'num', val: '1', top: '76%', left: '-12%', size: 'clamp(174px, 25vw, 345px)', r0: -24, r1: -4,  dur: 76, delay: -12, ax: '38vw',  ay: '-34vh', bx: '20vw',  by: '16vh' },
  { kind: 'clock',         top: '82%', left: '22%',  size: 'clamp(134px, 18vw, 252px)', r0: 12,  r1: -16, dur: 72, delay: -50, ax: '32vw',  ay: '-36vh', bx: '-28vw', by: '14vh' },
  { kind: 'num', val: '3', top: '74%', left: '46%',  size: 'clamp(165px, 23vw, 326px)', r0: 22,  r1: -8,  dur: 82, delay: -28, ax: '-34vw', ay: '-34vh', bx: '32vw',  by: '-18vh' },
  { kind: 'num', val: '8', top: '80%', left: '72%',  size: 'clamp(170px, 24vw, 340px)', r0: 16,  r1: -16, dur: 64, delay: -40, ax: '-36vw', ay: '-30vh', bx: '22vw',  by: '18vh' },
  { kind: 'pencil',        top: '76%', left: '94%',  size: 'clamp(136px, 19vw, 256px)', r0: -24, r1: 6,   dur: 60, delay: -18, ax: '-36vw', ay: '-28vh', bx: '-16vw', by: '-40vh' },
  { kind: 'dpad',          top: '38%', left: '52%',  size: 'clamp(130px, 17vw, 236px)', r0: 18,  r1: -18, dur: 56, delay: -36, ax: '-38vw', ay: '28vh',  bx: '34vw',  by: '-28vh' },
];

// Small crisp colored confetti dots matching the 4 hero colors (PDF Panel 2)
const CONFETTI_DOTS = [
  { color: '#F5831F', top: '14%', left: '17%', size: 15, dur: 26, delay: -1, ax: '16vw', ay: '12vh', bx: '-10vw', by: '20vh' },
  { color: '#EF477A', top: '22%', left: '28%', size: 13, dur: 28, delay: -4, ax: '-16vw', ay: '14vh', bx: '14vw', by: '-10vh' },
  { color: '#4F66B0', top: '34%', left: '22%', size: 17, dur: 24, delay: -2, ax: '20vw', ay: '-12vh', bx: '8vw', by: '16vh' },
  { color: '#7AC79B', top: '62%', left: '19%', size: 15, dur: 30, delay: -6, ax: '18vw', ay: '-18vh', bx: '-12vw', by: '-8vh' },
  { color: '#F5831F', top: '52%', left: '60%', size: 16, dur: 22, delay: -3, ax: '-18vw', ay: '-14vh', bx: '14vw', by: '12vh' },
  { color: '#EF477A', top: '70%', left: '72%', size: 17, dur: 27, delay: -5, ax: '-20vw', ay: '-14vh', bx: '12vw', by: '-18vh' },
  { color: '#7AC79B', top: '26%', left: '70%', size: 14, dur: 29, delay: -7, ax: '-18vw', ay: '16vh', bx: '16vw', by: '10vh' },
  { color: '#4F66B0', top: '12%', left: '48%', size: 14, dur: 31, delay: -2, ax: '18vw', ay: '18vh', bx: '-14vw', by: '12vh' },
  { color: '#F5831F', top: '86%', left: '40%', size: 15, dur: 25, delay: -8, ax: '20vw', ay: '-16vh', bx: '-16vw', by: '-12vh' },
  { color: '#EF477A', top: '82%', left: '84%', size: 13, dur: 24, delay: -3, ax: '-18vw', ay: '-18vh', bx: '-8vw', by: '-24vh' },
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
