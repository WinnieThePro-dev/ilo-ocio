import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  SHAPE_SVG_PATHS,
  STAGE_H,
  STAGE_W,
  computeZoomViewBox,
  shapeSvgTransform,
} from './shapeMath.js';
import { getPlayerColor } from '../../data/colors.js';
import { CrownIcon, MascotFace } from '../../components/MascotFace.jsx';
import { audioEngine } from '../../audio/audioEngine.js';
import { useEscalatingBeep } from '../../hooks/useEscalatingBeep.js';
import { buildSpotlightTimeline, getSpotlightStage } from '../shared/revealSpotlight.js';

const GUIDE_SLIDES = [
  { img: '/images/guide-shape-1.png', num: 1, titleKey: 'shapeGuide1Title', bodyKey: 'shapeGuide1Body' },
  { img: '/images/guide-shape-2.png', num: 2, titleKey: 'shapeGuide2Title', bodyKey: 'shapeGuide2Body' },
  { img: '/images/guide-shape-3.png', num: 3, titleKey: 'shapeGuide3Title', bodyKey: 'shapeGuide3Body' },
];

export function GridLines({ idPrefix = 'sg' }) {
  const pidMajor = `${idPrefix}-major`;
  const pidMinor = `${idPrefix}-minor`;
  return (
    <>
      <defs>
        <pattern id={pidMinor} width="40" height="40" patternUnits="userSpaceOnUse">
          <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(79,102,176,0.12)" strokeWidth="1.2" />
        </pattern>
        <pattern id={pidMajor} width="160" height="160" patternUnits="userSpaceOnUse">
          <rect width="160" height="160" fill={`url(#${pidMinor})`} />
          <path d="M 160 0 L 0 0 0 160" fill="none" stroke="rgba(79,102,176,0.28)" strokeWidth="2.4" />
        </pattern>
      </defs>
      <rect x="-1200" y="-1200" width={STAGE_W + 2400} height={STAGE_H + 2400} fill={`url(#${pidMajor})`} />
    </>
  );
}

function ShapeSvgElement({ shape, fill = null, fillOpacity = 1, stroke = '#000000', strokeWidth = 4, dashed = false }) {
  if (!shape) return null;
  const d = SHAPE_SVG_PATHS[shape.type] || SHAPE_SVG_PATHS.square;
  return (
    <g transform={shapeSvgTransform(shape)}>
      <path
        d={d}
        fill={fill || shape.color || '#4F66B0'}
        fillOpacity={fillOpacity}
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
        strokeDasharray={dashed ? '12 8' : undefined}
        vectorEffect="non-scaling-stroke"
      />
    </g>
  );
}

function ComparisonSquare({ item, targetShape, total, shown, isWinner, t }) {
  const pc = getPlayerColor(item.colorIndex);
  const playerHex = pc ? pc.hex : '#F5831F';
  const zoom = useMemo(() => computeZoomViewBox(targetShape, item.guess), [targetShape, item.guess]);
  const tSize = total <= 1 ? 1 : (total - item.rank) / (total - 1);
  const flexGrow = (0.72 + tSize * 0.88).toFixed(3);
  const squarePct = Math.round(58 + tSize * 42);

  return (
    <div
      data-rank={item.rank}
      data-player-id={item.playerId}
      style={{ flexGrow }}
      className={`sg-square-col ${shown ? 'sg-square-col--shown' : ''}`}
    >
      <div className="sg-square-stage-wrap">
        <div
          className="cg-podium-stack"
          style={{ height: `${squarePct}%`, width: '100%', alignItems: 'center' }}
        >
          <div className="cg-podium-rank-row">
            {isWinner && <CrownIcon style={{ width: 28, height: 22 }} />}
            <span className={`cg-podium-rank-badge ${isWinner ? 'cg-podium-rank-badge--gold' : ''}`}>
              #{item.rank}
            </span>
          </div>

          <div
            className={`sg-square-frame ${isWinner ? 'sg-square-frame--winner' : ''}`}
            style={{ height: 'calc(100% - 34px)', maxHeight: '100%', maxWidth: '100%', width: 'auto' }}
          >
            <svg viewBox={zoom.viewBox} className="sg-grid-svg" preserveAspectRatio="xMidYMid slice">
              <GridLines idPrefix={`rev-${item.playerId}`} />
              {/* Solid opaque original target shape */}
              <ShapeSvgElement
                shape={targetShape}
                fill={targetShape.color || '#1E293B'}
                fillOpacity={1}
                stroke="#000000"
                strokeWidth={3.5}
              />
              {/* Player's translucent matched shape in THEIR lobby color! */}
              <ShapeSvgElement
                shape={item.guess}
                fill={playerHex}
                fillOpacity={0.56}
                stroke={playerHex}
                strokeWidth={4}
              />
            </svg>

            {zoom.offscreenAngle !== null && (
              <div className="sg-square-offscreen" style={{ border: `2px solid ${playerHex}` }}>
                <span
                  style={{
                    display: 'inline-block',
                    transform: `rotate(${zoom.offscreenAngle.toFixed(0)}deg)`,
                  }}
                >
                  →
                </span>
                <span>OFF</span>
              </div>
            )}

            <div className="sg-square-pct-badge" style={{ borderColor: playerHex }}>
              <span className="sg-square-pct">{item.accuracyPct.toFixed(1)}%</span>
              <span className="sg-square-pts">
                +{item.roundPoints} {t('ptsUnit')}
                {item.autoSubmitted ? ` • ${t('autoSubmittedTag')}` : ''}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Big full player-colored bottom name bar */}
      <div
        className="cg-podium-player"
        style={{
          backgroundColor: playerHex,
          color: pc ? pc.text : '#000000',
          borderColor: isWinner ? '#FFC82C' : '#FFFFFF',
        }}
      >
        <span
          className="player-chip-num"
          style={{
            width: 32,
            height: 32,
            fontSize: '1.05rem',
            background: 'rgba(255, 255, 255, 0.92)',
            color: '#000000',
            borderColor: '#000000',
            flexShrink: 0,
          }}
        >
          {item.number}
        </span>
        <span className="cg-podium-player-name">{item.nickname}</span>
      </div>
    </div>
  );
}

export function ShapeGameHost({
  roomState,
  clockOffsetMs = 0,
  t,
  lang,
  onInstructionNav,
  onSkipSpotlight,
  onNextRound,
  onPlayAgain,
  onBackToHub,
  onBackToLobby,
  hasController = false,
}) {
  const game = roomState?.game;
  const phase = game?.phase || 'instructions';
  const page = game?.instructionPage || 0;
  const round = game?.round || 1;
  const totalRounds = game?.totalRounds || 3;
  const players = roomState?.players || [];
  const crownId = roomState?.crownPlayerId;
  const crownPlayer = players.find((p) => p.id === crownId);
  const roundResults = game?.roundResults || [];
  const submittedIds = game?.submittedIds || [];

  const [nowMs, setNowMs] = useState(() => Date.now() + clockOffsetMs);
  const [revealedCount, setRevealedCount] = useState(0);
  const [finalFocusIdx, setFinalFocusIdx] = useState(0);

  const lastPhaseRef = useRef('');
  const lastPageRef = useRef(-1);
  const lastTickKeyRef = useRef('');
  const lastSubCountRef = useRef(0);
  const lastSpotlightStageRef = useRef('');
  const finalPlayedRef = useRef(false);

  useEffect(() => {
    const id = setInterval(() => {
      setNowMs(Date.now() + clockOffsetMs);
    }, 50);
    return () => clearInterval(id);
  }, [clockOffsetMs]);

  const spotlightTimeline = useMemo(() => {
    if (phase !== 'reveal') return null;
    const startMs = game?.revealStartedAt || game?.phaseStartedAt || nowMs;
    return buildSpotlightTimeline(roundResults, startMs);
  }, [phase, round, game?.revealStartedAt, game?.phaseStartedAt, roundResults]);

  const spotlightStage = useMemo(() => {
    if (!spotlightTimeline) return null;
    return getSpotlightStage(spotlightTimeline, nowMs, Boolean(game?.revealSkipped));
  }, [spotlightTimeline, nowMs, game?.revealSkipped]);

  const isOverview = phase === 'reveal' && spotlightStage?.type === 'overview';

  useEffect(() => {
    if (phase === 'final') {
      audioEngine.duckBgm(0.55, 0.4);
    } else if (phase !== 'reveal') {
      audioEngine.duckBgm(0.3, 0.3);
    }
  }, [phase]);

  useEffect(() => {
    return () => audioEngine.duckBgm(1.0, 0.35);
  }, []);

  useEffect(() => {
    const phaseKey = `${round}_${phase}`;
    if (lastPhaseRef.current === phaseKey) return;
    const prev = lastPhaseRef.current;
    lastPhaseRef.current = phaseKey;

    if (phase === 'show') {
      audioEngine.playSfx('countdownGo');
    } else if (phase === 'pick') {
      lastSubCountRef.current = 0;
      if (prev.endsWith('_show')) audioEngine.playSfx('colorHide');
    } else if (phase === 'reveal') {
      setRevealedCount(0);
      lastSpotlightStageRef.current = '';
    } else if (phase === 'final' && !finalPlayedRef.current) {
      finalPlayedRef.current = true;
      audioEngine.playSfx('finalFanfare');
    }
    if (phase !== 'final') {
      finalPlayedRef.current = false;
    }
  }, [phase, round]);

  useEffect(() => {
    if (phase === 'instructions') {
      if (lastPageRef.current !== -1 && lastPageRef.current !== page) {
        audioEngine.playSfx('slideFlip');
      }
      lastPageRef.current = page;
    } else {
      lastPageRef.current = -1;
    }
  }, [phase, page]);

  useEffect(() => {
    if (phase === 'pick' && submittedIds.length > lastSubCountRef.current) {
      audioEngine.playSfx('pickerLockIn');
    }
    lastSubCountRef.current = submittedIds.length;
  }, [phase, submittedIds.length]);

  useEscalatingBeep({
    active: phase === 'pick' && Boolean(game?.phaseEndsAt),
    endsAtMs: game?.phaseEndsAt,
    clockOffsetMs,
    windowMs: 10000,
  });

  const secLeft = game?.phaseEndsAt ? Math.max(0, Math.ceil((game.phaseEndsAt - nowMs) / 1000)) : 0;
  useEffect(() => {
    if (secLeft <= 0) return;
    const key = `${round}_${phase}_${secLeft}`;
    if (lastTickKeyRef.current === key) return;
    lastTickKeyRef.current = key;

    if (phase === 'countdown' && secLeft <= 3) {
      audioEngine.playSfx('countdownTick', secLeft);
    } else if (phase === 'show' && secLeft <= 7) {
      audioEngine.playSfx('showTick', secLeft);
    }
  }, [phase, round, secLeft]);

  // Trigger dramatic SFX on each spotlight transition (#3 -> #2 -> miniDrumroll -> #1 -> overview)
  useEffect(() => {
    if (phase !== 'reveal' || !spotlightStage) return;
    const stageKey = `${round}_${spotlightStage.type}_${spotlightStage.rank || 0}`;
    if (lastSpotlightStageRef.current === stageKey) return;
    lastSpotlightStageRef.current = stageKey;

    if (spotlightStage.type === 'spotlight' && spotlightStage.rank === 3) {
      audioEngine.duckBgm(0.22, 0.25);
      audioEngine.playSfx('spotlightPop', 3);
    } else if (spotlightStage.type === 'spotlight' && spotlightStage.rank === 2) {
      audioEngine.duckBgm(0.22, 0.25);
      audioEngine.playSfx('spotlightPop', 2);
    } else if (spotlightStage.type === 'miniDrumroll') {
      audioEngine.duckBgm(0.08, 0.2);
      audioEngine.playSfx('miniDrumroll', 1.15);
    } else if (spotlightStage.type === 'spotlight' && spotlightStage.rank === 1) {
      audioEngine.duckBgm(0.35, 0.25);
      audioEngine.playSfx('spotlightFirstWin');
    } else if (spotlightStage.type === 'overview') {
      audioEngine.duckBgm(0.42, 0.3);
      audioEngine.playSfx('overviewWhoosh');
      setRevealedCount(roundResults.length);
    }
  }, [phase, round, spotlightStage, roundResults.length]);

  useEffect(() => {
    if (hasController) return;
    const onKey = (e) => {
      const k = e.key;
      if (phase === 'instructions') {
        if (k === 'ArrowRight' || k === 'd' || k === 'D' || k === 'Enter' || k === ' ') {
          e.preventDefault();
          onInstructionNav('next');
        } else if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
          e.preventDefault();
          onInstructionNav('prev');
        } else if (k === 's' || k === 'S' || k === 'Escape') {
          e.preventDefault();
          onInstructionNav('skip');
        }
      } else if (phase === 'reveal' && !isOverview) {
        if (k === 's' || k === 'S' || k === 'Escape') {
          e.preventDefault();
          audioEngine.playSfx('click');
          onSkipSpotlight?.();
        }
      } else if (phase === 'reveal' && isOverview) {
        if (k === 'Enter' || k === ' ' || k === 'ArrowRight') {
          e.preventDefault();
          audioEngine.playSfx('click');
          onNextRound();
        }
      } else if (phase === 'final') {
        if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
          e.preventDefault();
          setFinalFocusIdx((i) => Math.max(0, i - 1));
          audioEngine.playSfx('hover');
        } else if (k === 'ArrowRight' || k === 'd' || k === 'D') {
          e.preventDefault();
          setFinalFocusIdx((i) => Math.min(2, i + 1));
          audioEngine.playSfx('hover');
        } else if (k === 'Enter' || k === ' ') {
          e.preventDefault();
          audioEngine.playSfx('click');
          if (finalFocusIdx === 0) onPlayAgain();
          else if (finalFocusIdx === 1) onBackToHub();
          else onBackToLobby();
        } else if (k === 'Escape') {
          e.preventDefault();
          audioEngine.playSfx('click');
          onBackToHub();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, isOverview, finalFocusIdx, hasController, onInstructionNav, onSkipSpotlight, onNextRound, onPlayAgain, onBackToHub, onBackToLobby]);

  const podiumOrder = useMemo(
    () => roundResults.slice().sort((a, b) => b.rank - a.rank),
    [roundResults]
  );

  const finalStandings = useMemo(() => {
    const arr = players
      .map((p) => {
        const stats = game?.totals?.[p.id] || {
          points: 0,
          avgAccuracy: 0,
          wins: 0,
          totalSubmitMs: Number.MAX_SAFE_INTEGER,
        };
        return { ...p, ...stats };
      })
      .sort(
        (a, b) =>
          b.points - a.points ||
          (a.totalSubmitMs ?? Number.MAX_SAFE_INTEGER) - (b.totalSubmitMs ?? Number.MAX_SAFE_INTEGER) ||
          b.avgAccuracy - a.avgAccuracy ||
          a.number - b.number
      );
    return arr.map((item, idx) => ({ ...item, rank: idx + 1 }));
  }, [players, game?.totals]);

  const finalPodiumOrder = useMemo(
    () => finalStandings.slice().sort((a, b) => b.rank - a.rank),
    [finalStandings]
  );

  // --- Phase 1: 3-Page Illustrated Instructions ---
  if (phase === 'instructions') {
    const slide = GUIDE_SLIDES[page] || GUIDE_SLIDES[0];
    return (
      <div className="cg-host">
        <header className="cg-topbar">
          <div className="cg-title-pill">
            <MascotFace ringColor="#000000" eyeColor="#000000" style={{ width: 28, height: 28 }} />
            <span>{lang === 'ko' ? '대충 맞지 않아?!' : 'Out of Shape!'}</span>
          </div>
          <div className="cg-step-pill">{t('colorGuideStep', { n: page + 1 })}</div>
          {hasController ? (
            <div className="host-control-pill">
              <CrownIcon style={{ width: 16, height: 12 }} />
              <span>{t('hostLockedBadge', { name: crownPlayer?.nickname || 'Leader' })}</span>
            </div>
          ) : (
            <button
              type="button"
              id="shape-skip-btn"
              className="cg-skip-btn"
              onClick={() => {
                audioEngine.playSfx('click');
                onInstructionNav('skip');
              }}
            >
              {t('skipInstructions')} ⏭
            </button>
          )}
        </header>

        <section key={page} className="cg-guide-card">
          <div className="cg-guide-art-frame">
            <img src={slide.img} alt={t(slide.titleKey)} className="cg-guide-art-img" />
          </div>
          <div className="cg-guide-copy">
            <div className="cg-guide-num" style={{ background: '#4F66B0' }}>{slide.num}</div>
            <h1 className="cg-guide-title">{t(slide.titleKey)}</h1>
            <p className="cg-guide-body">{t(slide.bodyKey)}</p>
            <div className="cg-guide-dots" aria-hidden="true">
              {GUIDE_SLIDES.map((s, idx) => (
                <span key={s.num} className={`cg-guide-dot ${idx === page ? 'cg-guide-dot--active' : ''}`} />
              ))}
            </div>
          </div>
        </section>

        <footer className="cg-guide-actions">
          {hasController ? (
            <div className="host-control-pill">
              <CrownIcon style={{ width: 18, height: 14 }} />
              <span>{t('hostLockedBadge', { name: crownPlayer?.nickname || 'Leader' })}</span>
            </div>
          ) : (
            <>
              <button
                type="button"
                id="shape-guide-back-hub"
                className="lobby-back-btn"
                onClick={() => {
                  audioEngine.playSfx('click');
                  onBackToHub();
                }}
              >
                ← {t('backToHubBtn')}
              </button>
              <div className="cg-guide-actions-right">
                <button
                  type="button"
                  id="shape-guide-prev-btn"
                  className="lobby-back-btn"
                  disabled={page === 0}
                  style={{ opacity: page === 0 ? 0.4 : 1 }}
                  onClick={() => onInstructionNav('prev')}
                >
                  ← {t('prevStep')}
                </button>
                <button
                  type="button"
                  id="shape-guide-next-btn"
                  className="pill-btn cg-next-btn"
                  style={{ background: '#4F66B0' }}
                  onClick={() => onInstructionNav('next')}
                >
                  {page < 2 ? `${t('nextStep')} →` : `${t('startRound1')} →`}
                </button>
              </div>
            </>
          )}
        </footer>
      </div>
    );
  }

  // --- Phase 2: 3-2-1 Countdown ---
  if (phase === 'countdown') {
    const countDisplay = Math.min(3, Math.max(1, secLeft || 1));
    return (
      <div className="cg-host">
        <div className="cg-countdown-stage">
          <span className="cg-round-badge">{t('roundLabel', { n: round, total: totalRounds })}</span>
          <div key={countDisplay} className="cg-countdown-ring">
            <span className="cg-countdown-num">{countDisplay}</span>
          </div>
          <div className="cg-countdown-label">{t('getReady')}</div>
        </div>
      </div>
    );
  }

  // --- Phase 3: Show ALL 3 Shapes on Blueprint Grid (7 seconds!) ---
  if (phase === 'show') {
    const durationMs = 7000;
    const remMs = Math.max(0, (game?.phaseEndsAt || nowMs) - nowMs);
    const pct = Math.max(0, Math.min(100, (remMs / durationMs) * 100));
    const displaySec = Math.min(7, Math.max(1, Math.ceil(remMs / 1000)));
    const shapes = game?.shapes || [];

    return (
      <div id="shape-show-screen" className="cg-host cg-host--studio">
        <div className="sg-show-wrap">
          <div className="sg-show-topbar">
            <span className="cg-pick-round-pill">{t('roundLabel', { n: round, total: totalRounds })}</span>
            <span className="cg-show-pill">{t('memorizeShapes')}</span>
            <span className="cg-pick-round-pill" style={{ background: '#4F66B0' }}>
              3 {lang === 'ko' ? '개' : 'SHAPES'}
            </span>
          </div>

          <div className="sg-show-stage-box">
            <div className="sg-grid-stage">
              <svg viewBox={`0 0 ${STAGE_W} ${STAGE_H}`} className="sg-grid-svg" preserveAspectRatio="xMidYMid meet">
                <GridLines idPrefix="show-grid" />
                {shapes.map((s) => (
                  <ShapeSvgElement key={s.id} shape={s} stroke="#000000" strokeWidth={5} />
                ))}
              </svg>
            </div>
          </div>

          <div className="sg-show-bar">
            <span id="shape-show-countdown" className="cg-show-timer-num" style={{ minWidth: 36, textAlign: 'center' }}>
              {displaySec}
            </span>
            <div className="cg-timer-bar-track" style={{ flex: 1 }}>
              <div className="cg-timer-bar-fill" style={{ width: `${pct}%`, background: '#7AC79B' }} />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // --- Phase 4: Pick (2 Shapes Remain — 1 Missing! 60 seconds!) ---
  if (phase === 'pick') {
    const durationMs = 60000;
    const remMs = Math.max(0, (game?.phaseEndsAt || nowMs) - nowMs);
    const pct = Math.max(0, Math.min(100, (remMs / durationMs) * 100));
    const displaySec = Math.max(0, Math.ceil(remMs / 1000));
    const urgentClass = displaySec <= 8 ? 'red' : displaySec <= 15 ? 'amber' : '';
    const remainingShapes = game?.remainingShapes || [];

    return (
      <div id="shape-pick-screen" className="cg-host cg-host--studio">
        <header className="cg-pick-header">
          <span className="cg-pick-round-pill">{t('roundLabel', { n: round, total: totalRounds })}</span>
          <span style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(1.05rem, 2.2vw, 1.55rem)', textAlign: 'center' }}>
            {t('shapePickTitle')}
          </span>
          <span id="shape-submitted-progress" className="cg-pick-progress-pill">
            {t('submittedProgress', { count: submittedIds.length, total: players.length })}
          </span>
        </header>

        <div className="sg-pick-body">
          <div className="sg-pick-stage-box">
            <div className="sg-grid-stage">
              <svg viewBox={`0 0 ${STAGE_W} ${STAGE_H}`} className="sg-grid-svg" preserveAspectRatio="xMidYMid meet">
                <GridLines idPrefix="pick-grid" />
                {remainingShapes.map((s) => (
                  <ShapeSvgElement key={s.id} shape={s} stroke="#000000" strokeWidth={5} />
                ))}
              </svg>
            </div>
          </div>

          <aside className="sg-pick-sidebar">
            <div
              id="shape-pick-timer"
              className={`cg-pick-timer-num ${urgentClass ? `cg-pick-timer-num--${urgentClass}` : ''}`}
              style={{ fontSize: 'clamp(3.2rem, 10vh, 5.4rem)' }}
            >
              {displaySec}
            </div>
            <div className="cg-pick-bar-wrap" style={{ width: '100%' }}>
              <div
                className={`cg-pick-bar-fill ${urgentClass ? `cg-pick-bar-fill--${urgentClass}` : ''}`}
                style={{ width: `${pct}%` }}
              />
            </div>
            <p className="cg-pick-sub" style={{ marginTop: 4, fontSize: '0.86rem' }}>
              {t('shapePickSub')}
            </p>
          </aside>
        </div>

        <footer className="cg-pick-roster">
          {players.map((p) => {
            const c = getPlayerColor(p.colorIndex);
            const done = submittedIds.includes(p.id);
            return (
              <div key={p.id} className={`cg-status-card ${done ? 'cg-status-card--done' : ''}`}>
                <div className="cg-status-player">
                  <span
                    className="player-chip-num"
                    style={{ background: c ? c.hex : '#FFF', color: c ? c.text : '#000', flexShrink: 0 }}
                  >
                    {p.number}
                  </span>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {p.nickname}
                  </span>
                </div>
                <span className={`cg-status-badge ${done ? 'cg-status-badge--done' : ''}`}>
                  {done ? `✓ ${t('statusLockedIn')}` : t('statusPlacing')}
                </span>
              </div>
            );
          })}
        </footer>
      </div>
    );
  }

  // --- Phase 5: REVEAL (Spotlight #3 -> #2 -> Mini-Drumroll -> #1 -> Overview!) ---
  if (phase === 'reveal') {
    const targetShape = game?.targetShape;
    const total = podiumOrder.length;
    const activeStage = spotlightStage || { type: 'overview' };
    const showingOverview = activeStage.type === 'overview';
    const showingMiniDrum = activeStage.type === 'miniDrumroll';
    const spotItem = activeStage.type === 'spotlight' ? activeStage.item : null;

    if (spotItem) {
      const pc = getPlayerColor(spotItem.colorIndex);
      const playerHex = pc ? pc.hex : '#F5831F';
      const ink = pc ? pc.text : '#000000';
      const zoom = computeZoomViewBox(targetShape, spotItem.guess);
      const tier = activeStage.rank === 1 ? 'gold' : activeStage.rank === 2 ? 'silver' : 'bronze';
      const tierLabel =
        activeStage.rank === 1
          ? t('spotlightRank1')
          : activeStage.rank === 2
          ? t('spotlightRank2')
          : t('spotlightRank3');

      return (
        <div id="shape-reveal-screen" className="cg-host cg-reveal-screen">
          <header className="cg-reveal-header" style={{ flexDirection: 'column', gap: 4 }}>
            <span className="cg-reveal-round-tag">{t('roundLabel', { n: round, total: totalRounds })}</span>
            <h1 id="shape-reveal-headline" className="cg-reveal-title">{t('rightSpotWas')}</h1>
          </header>

          <section id="shape-spotlight-stage" className="spot-stage" data-rank={activeStage.rank}>
            <div key={`${round}-spot-${activeStage.rank}`} className="spot-card">
              <div className="spot-rank-row">
                {activeStage.rank === 1 && <CrownIcon style={{ width: 38, height: 28 }} />}
                <span className={`spot-rank-pill spot-rank-pill--${tier}`}>{tierLabel}</span>
              </div>

              <div className={`spot-frame spot-frame--${tier}`}>
                <svg viewBox={zoom.viewBox} className="sg-grid-svg" preserveAspectRatio="xMidYMid slice">
                  <GridLines idPrefix={`spot-sg-${activeStage.rank}`} />
                  <ShapeSvgElement
                    shape={targetShape}
                    fill={targetShape?.color || '#1E293B'}
                    fillOpacity={1}
                    stroke="#000000"
                    strokeWidth={4}
                  />
                  <ShapeSvgElement
                    shape={spotItem.guess}
                    fill={playerHex}
                    fillOpacity={0.56}
                    stroke={playerHex}
                    strokeWidth={4.5}
                  />
                </svg>

                {zoom.offscreenAngle !== null && (
                  <div className="sg-square-offscreen" style={{ border: `2px solid ${playerHex}` }}>
                    <span style={{ display: 'inline-block', transform: `rotate(${zoom.offscreenAngle.toFixed(0)}deg)` }}>
                      →
                    </span>
                    <span>OFF</span>
                  </div>
                )}

                <div className="spot-pct-badge" style={{ borderColor: playerHex }}>
                  <span className="spot-pct">{spotItem.accuracyPct.toFixed(1)}%</span>
                  <span className="spot-pts">
                    +{spotItem.roundPoints} {t('ptsUnit')}
                    {spotItem.autoSubmitted ? ` • ${t('autoSubmittedTag')}` : ''}
                  </span>
                </div>
              </div>

              <div
                className={`spot-name-bar ${activeStage.rank === 1 ? 'spot-name-bar--gold' : ''}`}
                style={{ backgroundColor: playerHex, color: ink }}
              >
                <span
                  className="player-chip-num"
                  style={{
                    width: 36,
                    height: 36,
                    fontSize: '1.15rem',
                    background: 'rgba(255,255,255,0.92)',
                    color: '#000000',
                    borderColor: '#000000',
                    flexShrink: 0,
                  }}
                >
                  {spotItem.number}
                </span>
                <span className="spot-name-text">{spotItem.nickname}</span>
              </div>
            </div>
          </section>

          <footer className="cg-reveal-footer">
            <div className="sg-legend-row">
              <span className="sg-legend-item">
                <span className="sg-legend-swatch" style={{ background: targetShape?.color || '#1E293B' }} />
                {t('originalOpaqueLegend')}
              </span>
              <span className="sg-legend-item">
                <span className="sg-legend-swatch sg-legend-swatch--translucent" style={{ background: playerHex }} />
                {t('yourMatchLegend')}
              </span>
            </div>
            {hasController ? (
              <div className="host-control-pill">
                <CrownIcon style={{ width: 16, height: 12 }} />
                <span>{t('hostLockedBadge', { name: crownPlayer?.nickname || 'Leader' })}</span>
              </div>
            ) : (
              <button
                type="button"
                id="shape-spotlight-skip"
                className="spot-skip-btn"
                onClick={() => {
                  audioEngine.playSfx('click');
                  onSkipSpotlight?.();
                }}
              >
                {t('skipRevealBtn')} ›
              </button>
            )}
          </footer>
        </div>
      );
    }

    if (showingMiniDrum) {
      return (
        <div id="shape-reveal-screen" className="cg-host cg-reveal-screen">
          <header className="cg-reveal-header" style={{ flexDirection: 'column', gap: 4 }}>
            <span className="cg-reveal-round-tag">{t('roundLabel', { n: round, total: totalRounds })}</span>
            <h1 id="shape-reveal-headline" className="cg-reveal-title">{t('spotlightMiniDrum')}</h1>
          </header>

          <div id="shape-mini-drumroll" className="spot-mini-drumroll">
            <svg viewBox="0 0 800 500" className="sg-grid-svg" style={{ position: 'absolute', inset: 0 }}>
              <GridLines idPrefix="minidrum-sg" />
              <g transform="translate(400, 250)">
                <g className="sg-drumroll-shape">
                  <path
                    d={SHAPE_SVG_PATHS[targetShape?.type || 'star']}
                    fill={targetShape?.color || '#4F66B0'}
                    fillOpacity="0.28"
                    stroke="#000000"
                    strokeWidth="6"
                    strokeDasharray="14 10"
                    transform="scale(1.55)"
                  />
                </g>
              </g>
            </svg>
            <div className="spot-drum-crown">
              <CrownIcon style={{ width: 64, height: 48 }} />
            </div>
            <span className="cg-drumroll-pill">{t('drumrollBanner')}</span>
          </div>

          <footer className="cg-reveal-footer">
            <span />
            {hasController ? (
              <div className="host-control-pill">
                <CrownIcon style={{ width: 16, height: 12 }} />
                <span>{t('hostLockedBadge', { name: crownPlayer?.nickname || 'Leader' })}</span>
              </div>
            ) : (
              <button
                type="button"
                id="shape-spotlight-skip"
                className="spot-skip-btn"
                onClick={() => {
                  audioEngine.playSfx('click');
                  onSkipSpotlight?.();
                }}
              >
                {t('skipRevealBtn')} ›
              </button>
            )}
          </footer>
        </div>
      );
    }

    return (
      <div id="shape-reveal-screen" className="cg-host cg-reveal-screen">
        <header className="cg-reveal-header" style={{ flexDirection: 'column', gap: 4 }}>
          <span className="cg-reveal-round-tag">{t('roundLabel', { n: round, total: totalRounds })}</span>
          <h1 id="shape-reveal-headline" className="cg-reveal-title">{t('rightSpotWas')}</h1>
          <div className="sg-legend-row">
            <span className="sg-legend-item">
              <span className="sg-legend-swatch" style={{ background: targetShape?.color || '#1E293B' }} />
              {t('originalOpaqueLegend')}
            </span>
            <span className="sg-legend-item">
              <span className="sg-legend-swatch sg-legend-swatch--translucent" />
              {t('yourMatchLegend')}
            </span>
          </div>
        </header>

        <section id="shape-reveal-squares" className="sg-reveal-squares">
          {podiumOrder.map((item) => (
            <ComparisonSquare
              key={item.playerId}
              item={item}
              targetShape={targetShape}
              total={total}
              shown={showingOverview || revealedCount >= total}
              isWinner={item.rank === 1}
              t={t}
            />
          ))}
        </section>

        <footer className="cg-reveal-footer">
          <span className="cg-reveal-waiting">
            {t('waitingLeaderNext', { name: crownPlayer?.nickname || 'Leader' })}
          </span>
          {hasController ? (
            <div className="host-control-pill">
              <CrownIcon style={{ width: 16, height: 12 }} />
              <span>{t('hostLockedBadge', { name: crownPlayer?.nickname || 'Leader' })}</span>
            </div>
          ) : (
            <button
              type="button"
              id="shape-next-round-btn"
              className="pill-btn cg-next-btn"
              onClick={() => {
                audioEngine.playSfx('click');
                onNextRound();
              }}
            >
              {round < totalRounds
                ? `${t('nextRoundBtn', { n: round + 1, total: totalRounds })} →`
                : `${t('seeFinalBtn')} →`}
            </button>
          )}
        </footer>
      </div>
    );
  }

  // --- Phase 6: Final 3-Round Champion ---
  const champ = finalStandings[0];
  const totalFinal = finalPodiumOrder.length;

  return (
    <div id="shape-final-screen" className="cg-host cg-final-screen">
      <header className="cg-final-header">
        <span className="cg-final-badge">
          <CrownIcon style={{ width: 18, height: 14, verticalAlign: '-2px', marginRight: 6 }} />
          {t('finalChampionBadge')}
        </span>
        <h1 className="cg-final-title">{t('finalWinnerTitle', { name: champ?.nickname || 'Winner' })}</h1>
      </header>

      <section className="cg-podium-area" style={{ flex: 1.35, paddingTop: 28 }}>
        {finalPodiumOrder.map((p) => {
          const pc = getPlayerColor(p.colorIndex);
          const bgHex = pc ? pc.hex : '#4F66B0';
          const ink = pc ? pc.text : '#FFFFFF';
          const tSize = totalFinal <= 1 ? 1 : (totalFinal - p.rank) / (totalFinal - 1);
          const flexGrow = (0.78 + tSize * 0.85).toFixed(3);
          const heightPct = Math.round(52 + tSize * 48);
          const isWinner = p.rank === 1;

          return (
            <div
              key={p.id}
              data-rank={p.rank}
              style={{ flexGrow }}
              className={`cg-podium-col cg-podium-col--shown ${isWinner ? 'cg-podium-col--winner' : ''}`}
            >
              <div className="cg-podium-swatch-wrap">
                <div className="cg-podium-stack" style={{ height: `${heightPct}%` }}>
                  <div className="cg-podium-rank-row">
                    {isWinner && <CrownIcon style={{ width: 32, height: 24 }} />}
                    <span className={`cg-podium-rank-badge ${isWinner ? 'cg-podium-rank-badge--gold' : ''}`}>
                      #{p.rank}
                    </span>
                  </div>
                  <div
                    className={`cg-podium-swatch ${isWinner ? 'cg-podium-swatch--winner' : ''}`}
                    style={{ backgroundColor: bgHex, color: ink }}
                  >
                    <span className="cg-podium-acc">{p.points}</span>
                    <span className="cg-podium-pts">
                      {t('ptsUnit')} • {(p.avgAccuracy || 0).toFixed(1)}%
                    </span>
                    <span className="cg-podium-pts">{t('winsCountLabel', { n: p.wins || 0 })}</span>
                  </div>
                </div>
              </div>

              <div
                className="cg-podium-player"
                style={{
                  backgroundColor: bgHex,
                  color: ink,
                  borderColor: isWinner ? '#FFC82C' : '#FFFFFF',
                }}
              >
                <span
                  className="player-chip-num"
                  style={{
                    width: 32,
                    height: 32,
                    fontSize: '1.05rem',
                    background: 'rgba(255, 255, 255, 0.92)',
                    color: '#000000',
                    borderColor: '#000000',
                    flexShrink: 0,
                  }}
                >
                  {p.number}
                </span>
                <span className="cg-podium-player-name">{p.nickname}</span>
              </div>
            </div>
          );
        })}
      </section>

      <div className="cg-history-strip">
        {(game?.roundHistory || []).map((rh) => (
          <div key={rh.round} className="cg-history-chip">
            <svg width="26" height="26" viewBox="-110 -110 220 220" style={{ background: '#F8FAFC', borderRadius: 6, border: '2px solid #FFF' }}>
              <path
                d={SHAPE_SVG_PATHS[rh.targetShape?.type || 'square']}
                fill={rh.targetShape?.color || '#4F66B0'}
                stroke="#000"
                strokeWidth="12"
              />
            </svg>
            <span>R{rh.round}</span>
            <span style={{ color: '#94A3B8' }}>
              {rh.winnerNickname} ({rh.winnerAccuracy.toFixed(0)}%)
            </span>
          </div>
        ))}
      </div>

      <footer className="cg-final-actions">
        {hasController ? (
          <div className="host-control-pill">
            <CrownIcon style={{ width: 18, height: 14 }} />
            <span>{t('hostLockedBadge', { name: crownPlayer?.nickname || 'Leader' })}</span>
          </div>
        ) : (
          <>
            <button
              type="button"
              id="shape-play-again-btn"
              className={`pill-btn cg-next-btn ${finalFocusIdx === 0 ? 'tv-focused' : ''}`}
              onMouseEnter={() => setFinalFocusIdx(0)}
              onClick={() => {
                audioEngine.playSfx('startPress');
                onPlayAgain();
              }}
            >
              {t('playAgainBtn')}
            </button>
            <button
              type="button"
              id="shape-back-hub-btn"
              className={`pill-btn ${finalFocusIdx === 1 ? 'tv-focused' : ''}`}
              style={{ height: 54, padding: '0 24px', background: '#FFFFFF', color: '#000000' }}
              onMouseEnter={() => setFinalFocusIdx(1)}
              onClick={() => {
                audioEngine.playSfx('click');
                onBackToHub();
              }}
            >
              {t('backToHubBtn')}
            </button>
            <button
              type="button"
              id="shape-back-lobby-btn"
              className={`pill-btn ${finalFocusIdx === 2 ? 'tv-focused' : ''}`}
              style={{ height: 54, padding: '0 24px', background: '#334155', color: '#FFFFFF', borderColor: '#FFFFFF' }}
              onMouseEnter={() => setFinalFocusIdx(2)}
              onClick={() => {
                audioEngine.playSfx('click');
                onBackToLobby();
              }}
            >
              ← {t('backToLobbyBtn')}
            </button>
          </>
        )}
      </footer>
    </div>
  );
}
