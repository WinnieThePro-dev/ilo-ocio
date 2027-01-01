import React from 'react';

// Uniform stroke thickness (11.5px on 100×100 viewBox) across ALL floating symbols!
// CRITICAL FIX: Every SVG draws SOLID #000000 strokes/fills, and translucency (`opacity: 0.14`)
// is applied to the OUTER `.bg-symbol` wrapper (`isolation: isolate`) so arrowheads, stems,
// and note heads NEVER double-overlap into darker patches!
const STROKE = 11.5;

// Well-separated lanes + wide slow drifting flight paths so shapes float/fly slowly around
const FLOATING_ITEMS = [
  { kind: 'num', val: '6', top: '4%',  left: '3%',  size: 'clamp(82px, 11.5vw, 152px)', r0: -18, r1: 12,  dur: 32, delay: -4,  ax: '22vw', ay: '14vh', bx: '10vw', by: '26vh' },
  { kind: 'num', val: '4', top: '2%',  left: '28%', size: 'clamp(76px, 10.5vw, 140px)', r0: 14,  r1: -14, dur: 36, delay: -11, ax: '20vw', ay: '18vh', bx: '-12vw', by: '10vh' },
  { kind: 'num', val: '5', top: '4%',  left: '56%', size: 'clamp(78px, 11vw, 144px)',   r0: -20, r1: 6,   dur: 38, delay: -19, ax: '-18vw', ay: '16vh', bx: '14vw', by: '22vh' },
  { kind: 'num', val: '7', top: '6%',  left: '82%', size: 'clamp(82px, 11.5vw, 150px)', r0: -12, r1: 18,  dur: 34, delay: -7,  ax: '-24vw', ay: '18vh', bx: '-8vw', by: '28vh' },

  { kind: 'mascot',  top: '36%', left: '4%',  size: 'clamp(86px, 12vw, 160px)', r0: -12, r1: 16,  dur: 40, delay: -15, ax: '26vw', ay: '-14vh', bx: '14vw', by: '16vh' },
  { kind: 'crown',   top: '28%', left: '42%', size: 'clamp(56px, 7.5vw, 102px)', r0: -16, r1: 10, dur: 33, delay: -8,  ax: '24vw', ay: '18vh',  bx: '-20vw', by: '-12vh' },
  { kind: 'music',   top: '30%', left: '84%', size: 'clamp(60px, 8vw, 108px)',  r0: 14,  r1: -16, dur: 35, delay: -22, ax: '-26vw', ay: '16vh', bx: '-14vw', by: '-16vh' },

  { kind: 'num', val: '2', top: '52%', left: '22%', size: 'clamp(78px, 11vw, 146px)', r0: -18, r1: 12,  dur: 42, delay: -3,  ax: '28vw', ay: '-20vh', bx: '-12vw', by: '14vh' },
  { kind: 'star',          top: '50%', left: '66%', size: 'clamp(54px, 7vw, 96px)',   r0: -24, r1: 28,  dur: 30, delay: -12, ax: '-22vw', ay: '-18vh', bx: '14vw', by: '18vh' },
  { kind: 'refresh',       top: '58%', left: '80%', size: 'clamp(84px, 12vw, 158px)', r0: -18, r1: 30,  dur: 44, delay: -17, ax: '-28vw', ay: '-22vh', bx: '-10vw', by: '12vh' },

  { kind: 'num', val: '1', top: '76%', left: '2%',  size: 'clamp(86px, 12vw, 160px)', r0: -24, r1: -4,  dur: 39, delay: -6,  ax: '26vw', ay: '-22vh', bx: '14vw', by: '-8vh' },
  { kind: 'clock',         top: '78%', left: '24%', size: 'clamp(58px, 7.5vw, 100px)', r0: 12, r1: -14, dur: 37, delay: -25, ax: '22vw', ay: '-24vh', bx: '-12vw', by: '-10vh' },
  { kind: 'num', val: '3', top: '74%', left: '46%', size: 'clamp(80px, 11vw, 148px)', r0: 22,  r1: -6,  dur: 41, delay: -14, ax: '-22vw', ay: '-24vh', bx: '20vw', by: '-12vh' },
  { kind: 'num', val: '8', top: '78%', left: '68%', size: 'clamp(82px, 11.5vw, 154px)', r0: 16, r1: -14, dur: 35, delay: -20, ax: '-24vw', ay: '-20vh', bx: '10vw', by: '-26vh' },
  { kind: 'pencil',        top: '76%', left: '88%', size: 'clamp(58px, 7.5vw, 102px)', r0: -24, r1: 4,  dur: 31, delay: -9,  ax: '-24vw', ay: '-18vh', bx: '-12vw', by: '-28vh' },
  { kind: 'dpad',          top: '44%', left: '54%', size: 'clamp(52px, 6.8vw, 90px)',  r0: 18,  r1: -18, dur: 29, delay: -18, ax: '-26vw', ay: '20vh',  bx: '22vw', by: '-16vh' },
];

// Small crisp colored confetti dots matching the 4 hero colors (PDF Panel 2)
const CONFETTI_DOTS = [
  { color: '#F5831F', top: '14%', left: '17%', size: 15, dur: 20, delay: -1, ax: '14vw', ay: '10vh', bx: '-8vw', by: '18vh' },
  { color: '#EF477A', top: '22%', left: '28%', size: 13, dur: 22, delay: -4, ax: '-14vw', ay: '14vh', bx: '12vw', by: '-8vh' },
  { color: '#4F66B0', top: '34%', left: '22%', size: 17, dur: 19, delay: -2, ax: '18vw', ay: '-10vh', bx: '6vw', by: '14vh' },
  { color: '#7AC79B', top: '62%', left: '19%', size: 15, dur: 24, delay: -6, ax: '16vw', ay: '-16vh', bx: '-10vw', by: '-8vh' },
  { color: '#F5831F', top: '52%', left: '60%', size: 16, dur: 18, delay: -3, ax: '-16vw', ay: '-12vh', bx: '12vw', by: '12vh' },
  { color: '#EF477A', top: '70%', left: '72%', size: 17, dur: 21, delay: -5, ax: '-18vw', ay: '-14vh', bx: '10vw', by: '-16vh' },
  { color: '#7AC79B', top: '26%', left: '70%', size: 14, dur: 23, delay: -7, ax: '-16vw', ay: '14vh', bx: '14vw', by: '8vh' },
  { color: '#4F66B0', top: '12%', left: '48%', size: 14, dur: 25, delay: -2, ax: '16vw', ay: '16vh', bx: '-12vw', by: '10vh' },
  { color: '#F5831F', top: '86%', left: '40%', size: 15, dur: 20, delay: -8, ax: '18vw', ay: '-14vh', bx: '-14vw', by: '-10vh' },
  { color: '#EF477A', top: '82%', left: '84%', size: 13, dur: 19, delay: -3, ax: '-16vw', ay: '-16vh', bx: '-6vw', by: '-22vh' },
];

function SymbolGlyph({ item }) {
  // Always draw SOLID #000000 — parent .bg-symbol applies opacity once as a flattened group!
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
      // Single clean merged silhouette feel (solid stroke inside isolated opacity group -> ZERO dark overlap!)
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
      // Solid #000000 stems + heads inside isolated opacity group -> ZERO dark overlap!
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
      <div className="bg-symbols" style={{ opacity: calm ? 0.62 : 1 }}>
        {/* Single flattened opacity group: ZERO dark double-overlap even when flying symbols cross! */}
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
