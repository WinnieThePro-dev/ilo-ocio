import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ANGLE_STAGE_H,
  ANGLE_STAGE_W,
  RAY_LEN,
  VERTEX_X,
  VERTEX_Y,
  buildAngleArcPath,
  buildAngleWedgePath,
  computeTipZoomViewBox,
  getBaseTip,
  getRayTip,
} from './angleMath.js';
import { getPlayerColor } from '../../data/colors.js';
import { CrownIcon, MascotFace } from '../../components/MascotFace.jsx';
import { audioEngine } from '../../audio/audioEngine.js';
import { useEscalatingBeep } from '../../hooks/useEscalatingBeep.js';
import { buildSpotlightTimeline, getSpotlightStage } from '../shared/revealSpotlight.js';
import { AngleRound5Overlay } from './AngleRound5Overlay.jsx';

const GUIDE_SLIDES = [
  { img: '/images/guide-angle-1.png', num: 1, titleKey: 'angleGuide1Title', bodyKey: 'angleGuide1Body' },
  { img: '/images/guide-angle-2.png', num: 2, titleKey: 'angleGuide2Title', bodyKey: 'angleGuide2Body' },
  { img: '/images/guide-angle-3.png', num: 3, titleKey: 'angleGuide3Title', bodyKey: 'angleGuide3Body' },
];

export function AngleTipComparisonSvg({
  baseTilt,
  targetAngle,
  targetColor,
  guessAngle,
  playerHex,
  idPrefix = 'ag-tip',
  showMiniInset = false,
  isSpotlight = false,
}) {
  const zoom = useMemo(
    () => computeTipZoomViewBox(baseTilt, targetAngle, guessAngle),
    [baseTilt, targetAngle, guessAngle]
  );
  const tTip = zoom.targetTip;
  const gTip = zoom.guessTip;
  const bTip = getBaseTip(baseTilt);

  return (
    <>
      <svg viewBox={zoom.viewBox} className="ag-svg" preserveAspectRatio="xMidYMid slice">
        {/* Faint dashed reference arc passing through the exact ray tip radius */}
        <circle
          cx={VERTEX_X}
          cy={VERTEX_Y}
          r={RAY_LEN}
          fill="none"
          stroke="rgba(79,102,176,0.38)"
          strokeWidth="3"
          strokeDasharray="12 10"
          vectorEffect="non-scaling-stroke"
        />

        {/* Solid opaque original target line + bullseye tip */}
        <line
          x1={VERTEX_X}
          y1={VERTEX_Y}
          x2={tTip.x}
          y2={tTip.y}
          stroke="#000000"
          strokeWidth="16"
          strokeLinecap="round"
        />
        <line
          x1={VERTEX_X}
          y1={VERTEX_Y}
          x2={tTip.x}
          y2={tTip.y}
          stroke={targetColor || '#EF477A'}
          strokeWidth="9.5"
          strokeLinecap="round"
        />
        <circle cx={tTip.x} cy={tTip.y} r="17" fill={targetColor || '#EF477A'} stroke="#000000" strokeWidth="5" />
        <circle cx={tTip.x} cy={tTip.y} r="6" fill="#FFFFFF" />

        {/* Translucent player guess line + glowing tip */}
        <g opacity="0.68">
          <line
            x1={VERTEX_X}
            y1={VERTEX_Y}
            x2={gTip.x}
            y2={gTip.y}
            stroke={playerHex}
            strokeWidth="12"
            strokeLinecap="round"
          />
          <circle cx={gTip.x} cy={gTip.y} r="15" fill={playerHex} stroke="#000000" strokeWidth="4" />
          <circle cx={gTip.x} cy={gTip.y} r="5" fill="#FFFFFF" />
        </g>
      </svg>

      {zoom.offscreenAngle !== null && (
        <>
          <div className="sg-square-offscreen" style={{ border: `2px solid ${playerHex}` }}>
            <span style={{ display: 'inline-block', transform: `rotate(${zoom.offscreenAngle.toFixed(0)}deg)` }}>→</span>
            <span>OFF</span>
          </div>
          {showMiniInset && (
            <div className={`ag-mini-inset ${isSpotlight ? 'ag-mini-inset--spot' : ''}`}>
              <svg viewBox={`0 0 ${ANGLE_STAGE_W} ${ANGLE_STAGE_H}`} className="ag-svg">
                <line x1={VERTEX_X} y1={VERTEX_Y} x2={bTip.x} y2={bTip.y} stroke="#0F172A" strokeWidth="28" strokeLinecap="round" />
                <line x1={VERTEX_X} y1={VERTEX_Y} x2={tTip.x} y2={tTip.y} stroke={targetColor || '#EF477A'} strokeWidth="26" strokeLinecap="round" />
                <line x1={VERTEX_X} y1={VERTEX_Y} x2={gTip.x} y2={gTip.y} stroke={playerHex} strokeWidth="24" strokeOpacity="0.8" strokeLinecap="round" />
                <circle cx={VERTEX_X} cy={VERTEX_Y} r="36" fill="#0F172A" />
              </svg>
            </div>
          )}
        </>
      )}
    </>
  );
}

function AngleComparisonSquare({ item, target, total, shown, isWinner, t }) {
  const pc = getPlayerColor(item.colorIndex);
  const playerHex = pc ? pc.hex : '#F5831F';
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
        <div className="cg-podium-stack" style={{ height: `${squarePct}%`, width: '100%', alignItems: 'center' }}>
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
            <AngleTipComparisonSvg
              baseTilt={target?.baseTilt || 0}
              targetAngle={target?.targetAngle || 60}
              targetColor={target?.color || '#EF477A'}
              guessAngle={item.guessAngle}
              playerHex={playerHex}
              idPrefix={`ag-rev-${item.playerId}`}
              showMiniInset={true}
            />

            <div className="sg-square-pct-badge" style={{ borderColor: playerHex }}>
              <span className="sg-square-pct">{item.accuracyPct.toFixed(1)}%</span>
              <span className="sg-square-pts">
                +{item.roundPoints} {t('ptsUnit')}
                {item.autoSubmitted ? ` • ${t('autoSubmittedTag')}` : ''}
              </span>
              <span className="ag-angle-diff-pill">
                {item.guessAngle.toFixed(1)}° (Δ{item.errDeg.toFixed(1)}°)
              </span>
            </div>
          </div>
        </div>
      </div>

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
            background: 'rgba(255,255,255,0.92)',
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

export function AngleGameHost({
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
  const totalRounds = game?.totalRounds || 5;
  const twist = game?.twist || 'normal';
  const twistParams = game?.twistParams || null;
  const round5Event = game?.round5Event || null;
  const players = roomState?.players || [];
  const crownId = roomState?.crownPlayerId;
  const crownPlayer = players.find((p) => p.id === crownId);
  const roundResults = game?.roundResults || [];
  const submittedIds = game?.submittedIds || [];

  const [nowMs, setNowMs] = useState(() => Date.now() + clockOffsetMs);
  const [finalFocusIdx, setFinalFocusIdx] = useState(0);

  const lastPhaseRef = useRef('');
  const lastPageRef = useRef(-1);
  const lastTickKeyRef = useRef('');
  const lastSubCountRef = useRef(0);
  const lastSpotlightStageRef = useRef('');
  const finalPlayedRef = useRef(false);

  // Use crisp ~60fps RAF loop during Show twists so float/rotate & slit scan animate butter-smoothly
  useEffect(() => {
    const smooth = phase === 'show' && (twist === 'float_rotate' || twist === 'slit_scan');
    if (smooth) {
      let rafId = null;
      const tick = () => {
        setNowMs(Date.now() + clockOffsetMs);
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(rafId);
    }
    const id = setInterval(() => setNowMs(Date.now() + clockOffsetMs), 50);
    return () => clearInterval(id);
  }, [clockOffsetMs, phase, twist]);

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
    if (phase === 'final') audioEngine.duckBgm(0.55, 0.4);
    else if (phase !== 'reveal') audioEngine.duckBgm(0.3, 0.3);
  }, [phase]);

  useEffect(() => () => audioEngine.duckBgm(1.0, 0.35), []);

  useEffect(() => {
    const key = `${round}_${phase}`;
    if (lastPhaseRef.current === key) return;
    const prev = lastPhaseRef.current;
    lastPhaseRef.current = key;

    const evType = round5Event?.type;
    if (phase === 'countdown' && twist === 'round5_event' && evType) {
      if (evType === 'goo') setTimeout(() => audioEngine.playSfx('gooSplash'), 560);
      else if (evType === 'shadow') audioEngine.playSfx('theaterFootsteps');
      else if (evType === 'broken_lcd') setTimeout(() => audioEngine.playSfx('lcdCrackImpact'), 820);
      else if (evType === 'cat') setTimeout(() => audioEngine.playSfx('catHopMeow', false), 650);
      else if (evType === 'sticky_note') setTimeout(() => audioEngine.playSfx('stickySlapPeel', false), 760);
    } else if (phase === 'show') {
      audioEngine.playSfx('countdownGo');
      if (twist === 'round5_event' && evType === 'shadow') {
        audioEngine.playSfx('theaterAngryCrowd');
      }
    } else if (phase === 'pick') {
      lastSubCountRef.current = 0;
      if (prev.endsWith('_show')) audioEngine.playSfx('colorHide');
      if (twist === 'round5_event' && evType) {
        if (evType === 'goo') audioEngine.playSfx('gooSlideOff');
        else if (evType === 'shadow') audioEngine.playSfx('theaterRunOut');
        else if (evType === 'cat') audioEngine.playSfx('catHopMeow', true);
        else if (evType === 'sticky_note') audioEngine.playSfx('stickySlapPeel', true);
      }
    } else if (phase === 'reveal') {
      lastSpotlightStageRef.current = '';
    } else if (phase === 'final' && !finalPlayedRef.current) {
      finalPlayedRef.current = true;
      audioEngine.playSfx('finalFanfare');
    }
    if (phase !== 'final') finalPlayedRef.current = false;
  }, [phase, round, twist, round5Event]);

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
    } else if (phase === 'show' && secLeft <= 5) {
      audioEngine.playSfx('showTick', secLeft);
    }
  }, [phase, round, secLeft]);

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
    }
  }, [phase, round, spotlightStage]);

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
      .map((p) => ({
        ...p,
        ...(game?.totals?.[p.id] || {
          points: 0,
          avgAccuracy: 0,
          wins: 0,
          totalSubmitMs: Number.MAX_SAFE_INTEGER,
        }),
      }))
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
            <span>{lang === 'ko' ? '각이 안 나오네?!' : 'Acute Crisis!'}</span>
          </div>
          <div className="cg-step-pill">{t('colorGuideStep', { n: page + 1 })}</div>
          {hasController ? (
            <span />
          ) : (
            <button
              type="button"
              id="angle-skip-btn"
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
            <div className="cg-guide-num" style={{ background: '#EF477A' }}>{slide.num}</div>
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
                id="angle-guide-back-hub"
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
                  id="angle-guide-prev-btn"
                  className="lobby-back-btn"
                  disabled={page === 0}
                  style={{ opacity: page === 0 ? 0.4 : 1 }}
                  onClick={() => onInstructionNav('prev')}
                >
                  ← {t('prevStep')}
                </button>
                <button
                  type="button"
                  id="angle-guide-next-btn"
                  className="pill-btn cg-next-btn"
                  style={{ background: '#EF477A' }}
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

  // --- Phase 2: 3-2-1 Countdown (Round 5 mounts the interruption stage early so it enters cinematically!) ---
  if (phase === 'countdown') {
    const countDisplay = Math.min(3, Math.max(1, secLeft || 1));
    if (twist === 'round5_event' && round5Event) {
      return (
        <div id="angle-countdown-screen" className="cg-host cg-host--studio">
          <div className="sg-show-wrap">
            <div className="sg-show-topbar">
              <span className="cg-pick-round-pill">{t('roundLabel', { n: round, total: totalRounds })}</span>
              <span className="ag-twist-badge ag-twist-badge--r5">{t('angleTwistR5Badge')}</span>
              <span className="cg-pick-round-pill" style={{ background: '#EF477A' }}>{countDisplay}</span>
            </div>

            <div className="sg-show-stage-box">
              <div className="ag-stage-frame">
                <AngleRound5Overlay
                  event={round5Event}
                  phase="countdown"
                  phaseStartedAt={game?.phaseStartedAt}
                  countdownMs={3800}
                  clockOffsetMs={clockOffsetMs}
                />
                <div className="ag-countdown-overlay">
                  <div key={countDisplay} className="ag-countdown-overlay-ring">
                    <span className="ag-countdown-overlay-num">{countDisplay}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="cg-countdown-label" style={{ textAlign: 'center' }}>{t('getReady')}</div>
          </div>
        </div>
      );
    }

    return (
      <div id="angle-countdown-screen" className="cg-host">
        <div className="cg-countdown-stage">
          <span className="cg-round-badge">{t('roundLabel', { n: round, total: totalRounds })}</span>
          {twist === 'float_rotate' && <span className="ag-twist-badge">{t('angleTwistFloatBadge')}</span>}
          {twist === 'slit_scan' && <span className="ag-twist-badge">{t('angleTwistSlitBadge')}</span>}
          <div key={countDisplay} className="cg-countdown-ring">
            <span className="cg-countdown-num">{countDisplay}</span>
          </div>
          <div className="cg-countdown-label">{t('getReady')}</div>
        </div>
      </div>
    );
  }

  // --- Phase 3: Show Angle (5 seconds — with R3 float/rotate, R4 blurred 1/6 slit scan, R5 live chaos!) ---
  if (phase === 'show') {
    const durationMs = 5000;
    const elapsedMs = Math.max(0, nowMs - (game?.phaseStartedAt || nowMs));
    const remMs = Math.max(0, (game?.phaseEndsAt || nowMs) - nowMs);
    const pct = Math.max(0, Math.min(100, (remMs / durationMs) * 100));
    const displaySec = Math.min(5, Math.max(1, Math.ceil(remMs / 1000)));
    const baseTilt = game?.baseTilt || 0;
    const targetAngle = game?.targetAngle || 60;
    const rayColor = game?.rayColor || '#EF477A';
    const bTip = getBaseTip(baseTilt);
    const tTip = getRayTip(baseTilt, targetAngle);

    // Round 3: smoothly float + gently rotate both angle lines together (keeping true angle constant!)
    let groupTransform = undefined;
    if (twist === 'float_rotate' && twistParams) {
      const tSec = elapsedMs / 1000;
      const seed = (twistParams.floatSeed || 1) * 0.13;
      const dx = Math.sin(tSec * 1.15 + seed) * Math.min(140, twistParams.ampX || 120);
      const dy = Math.sin(tSec * 1.72 + seed * 1.7) * Math.min(48, twistParams.ampY || 48);
      const rot = (twistParams.rotDir || 1) * tSec * (twistParams.rotSpeedDegPerSec || 13);
      groupTransform = `translate(${(VERTEX_X + dx).toFixed(1)} ${(500 + dy).toFixed(1)}) rotate(${rot.toFixed(2)}) scale(0.68) translate(${-VERTEX_X} ${-VERTEX_Y})`;
    }

    // Round 4: two blurred matte-black curtains leaving an exact 1/6 (16.67%) open slit sweeping across!
    let slitOverlay = null;
    if (twist === 'slit_scan' && twistParams) {
      const slitPct = 100 / 6; // exact 1/6 open window
      const prog = Math.max(0, Math.min(1, elapsedMs / durationMs));
      // Smooth back-and-forth sweep so player sees both tips cleanly
      const sweep = 0.5 - 0.5 * Math.cos(prog * Math.PI * 2);
      const directed = (twistParams.slitDir || 1) > 0 ? sweep : 1 - sweep;
      const startPct = 6 + directed * (88 - slitPct);
      const endPct = startPct + slitPct;
      if (twistParams.slitAxis === 'horizontal') {
        slitOverlay = (
          <>
            <div className="ag-slit-curtain" style={{ top: -24, bottom: -24, left: -24, width: `calc(${startPct.toFixed(2)}% + 24px)` }} />
            <div className="ag-slit-curtain" style={{ top: -24, bottom: -24, left: `${endPct.toFixed(2)}%`, right: -24 }} />
          </>
        );
      } else {
        slitOverlay = (
          <>
            <div className="ag-slit-curtain" style={{ left: -24, right: -24, top: -24, height: `calc(${startPct.toFixed(2)}% + 24px)` }} />
            <div className="ag-slit-curtain" style={{ left: -24, right: -24, top: `${endPct.toFixed(2)}%`, bottom: -24 }} />
          </>
        );
      }
    }

    return (
      <div id="angle-show-screen" className="cg-host cg-host--studio" data-twist={twist}>
        <div className="sg-show-wrap">
          <div className="sg-show-topbar">
            <span className="cg-pick-round-pill">{t('roundLabel', { n: round, total: totalRounds })}</span>
            {twist === 'float_rotate' ? (
              <span className="ag-twist-badge">{t('angleTwistFloatBadge')}</span>
            ) : twist === 'slit_scan' ? (
              <span className="ag-twist-badge">{t('angleTwistSlitBadge')}</span>
            ) : twist === 'round5_event' ? (
              <span className="ag-twist-badge ag-twist-badge--r5">{t('angleTwistR5Badge')}</span>
            ) : (
              <span className="cg-show-pill">{t('memorizeAngle')}</span>
            )}
            <span className="cg-pick-round-pill" style={{ background: '#EF477A' }}>5s</span>
          </div>

          <div className="sg-show-stage-box">
            <div className="ag-stage-frame">
              <svg viewBox={`0 0 ${ANGLE_STAGE_W} ${ANGLE_STAGE_H}`} className="ag-svg" preserveAspectRatio="xMidYMid meet">
                <g transform={groupTransform}>
                  <circle
                    cx={VERTEX_X}
                    cy={VERTEX_Y}
                    r={RAY_LEN}
                    fill="none"
                    stroke="rgba(79,102,176,0.18)"
                    strokeWidth="3"
                    strokeDasharray="14 14"
                  />
                  <path d={buildAngleWedgePath(baseTilt, targetAngle, 165)} fill={rayColor} fillOpacity="0.24" />
                  <path d={buildAngleArcPath(baseTilt, targetAngle, 165)} fill="none" stroke={rayColor} strokeWidth="6" strokeLinecap="round" />
                  {/* Dark Base Line */}
                  <line x1={VERTEX_X} y1={VERTEX_Y} x2={bTip.x} y2={bTip.y} stroke="#0F172A" strokeWidth="14" strokeLinecap="round" />
                  <circle cx={bTip.x} cy={bTip.y} r="10" fill="#0F172A" />
                  {/* Vibrant Target Angle Ray */}
                  <line x1={VERTEX_X} y1={VERTEX_Y} x2={tTip.x} y2={tTip.y} stroke="#000000" strokeWidth="18" strokeLinecap="round" />
                  <line x1={VERTEX_X} y1={VERTEX_Y} x2={tTip.x} y2={tTip.y} stroke={rayColor} strokeWidth="11" strokeLinecap="round" />
                  <circle cx={tTip.x} cy={tTip.y} r="16" fill={rayColor} stroke="#000000" strokeWidth="5" />
                  <circle cx={tTip.x} cy={tTip.y} r="5.5" fill="#FFFFFF" />
                  {/* Vertex Pin */}
                  <circle cx={VERTEX_X} cy={VERTEX_Y} r="18" fill="#FFFFFF" stroke="#000000" strokeWidth="7" />
                </g>
              </svg>

              {slitOverlay}

              {twist === 'round5_event' && round5Event && (
                <AngleRound5Overlay
                  event={round5Event}
                  phase="show"
                  phaseStartedAt={game?.phaseStartedAt}
                  countdownMs={3800}
                  clockOffsetMs={clockOffsetMs}
                />
              )}
            </div>
          </div>

          <div className="sg-show-bar">
            <span id="angle-show-countdown" className="cg-show-timer-num" style={{ minWidth: 36, textAlign: 'center' }}>
              {displaySec}
            </span>
            <div className="cg-timer-bar-track" style={{ flex: 1 }}>
              <div className="cg-timer-bar-fill" style={{ width: `${pct}%`, background: '#EF477A' }} />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // --- Phase 4: Pick (Base Line Only on TV — 20 seconds; Round 5 exits smoothly!) ---
  if (phase === 'pick') {
    const durationMs = 20000;
    const remMs = Math.max(0, (game?.phaseEndsAt || nowMs) - nowMs);
    const pct = Math.max(0, Math.min(100, (remMs / durationMs) * 100));
    const displaySec = Math.max(0, Math.ceil(remMs / 1000));
    const urgentClass = displaySec <= 5 ? 'red' : displaySec <= 10 ? 'amber' : '';
    const baseTilt = game?.baseTilt || 0;
    const bTip = getBaseTip(baseTilt);
    const topLeftTip = getRayTip(baseTilt, 180);

    return (
      <div id="angle-pick-screen" className="cg-host cg-host--studio">
        <header className="cg-pick-header">
          <span className="cg-pick-round-pill">{t('roundLabel', { n: round, total: totalRounds })}</span>
          <span style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(1.05rem, 2.2vw, 1.55rem)', textAlign: 'center' }}>
            {t('anglePickTitle')}
          </span>
          <span id="angle-submitted-progress" className="cg-pick-progress-pill">
            {t('submittedProgress', { count: submittedIds.length, total: players.length })}
          </span>
        </header>

        <div className="sg-pick-body">
          <div className="sg-pick-stage-box">
            <div className="ag-stage-frame" style={{ borderColor: '#FFFFFF' }}>
              <svg viewBox={`0 0 ${ANGLE_STAGE_W} ${ANGLE_STAGE_H}`} className="ag-svg" preserveAspectRatio="xMidYMid meet">
                <path
                  d={`M ${bTip.x.toFixed(1)} ${bTip.y.toFixed(1)} A ${RAY_LEN} ${RAY_LEN} 0 0 0 ${topLeftTip.x.toFixed(1)} ${topLeftTip.y.toFixed(1)}`}
                  fill="none"
                  stroke="rgba(79,102,176,0.28)"
                  strokeWidth="4"
                  strokeDasharray="16 14"
                />
                <line x1={VERTEX_X} y1={VERTEX_Y} x2={bTip.x} y2={bTip.y} stroke="#0F172A" strokeWidth="14" strokeLinecap="round" />
                <circle cx={bTip.x} cy={bTip.y} r="10" fill="#0F172A" />
                <circle cx={VERTEX_X} cy={VERTEX_Y} r="18" fill="#FFFFFF" stroke="#000000" strokeWidth="7" />
              </svg>

              {twist === 'round5_event' && round5Event && (
                <AngleRound5Overlay
                  event={round5Event}
                  phase="pick"
                  phaseStartedAt={game?.phaseStartedAt}
                  countdownMs={3800}
                  clockOffsetMs={clockOffsetMs}
                />
              )}
            </div>
          </div>

          <aside className="sg-pick-sidebar">
            <div
              id="angle-pick-timer"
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
              {t('anglePickSub')}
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
                  <span className="player-chip-num" style={{ background: c ? c.hex : '#FFF', color: c ? c.text : '#000', flexShrink: 0 }}>
                    {p.number}
                  </span>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {p.nickname}
                  </span>
                </div>
                <span className={`cg-status-badge ${done ? 'cg-status-badge--done' : ''}`}>
                  {done ? `✓ ${t('statusLockedIn')}` : t('statusAiming')}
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
    const target = {
      baseTilt: game?.baseTilt || 0,
      targetAngle: game?.targetAngle || 60,
      color: game?.rayColor || '#EF477A',
    };
    const total = podiumOrder.length;
    const activeStage = spotlightStage || { type: 'overview' };
    const showingMiniDrum = activeStage.type === 'miniDrumroll';
    const spotItem = activeStage.type === 'spotlight' ? activeStage.item : null;

    if (spotItem) {
      const pc = getPlayerColor(spotItem.colorIndex);
      const playerHex = pc ? pc.hex : '#F5831F';
      const ink = pc ? pc.text : '#000000';
      const tier = activeStage.rank === 1 ? 'gold' : activeStage.rank === 2 ? 'silver' : 'bronze';
      const tierLabel =
        activeStage.rank === 1
          ? t('spotlightRank1')
          : activeStage.rank === 2
          ? t('spotlightRank2')
          : t('spotlightRank3');

      return (
        <div id="angle-reveal-screen" className="cg-host cg-reveal-screen">
          <header className="cg-reveal-header" style={{ flexDirection: 'column', gap: 4 }}>
            <span className="cg-reveal-round-tag">{t('roundLabel', { n: round, total: totalRounds })}</span>
            <h1 id="angle-reveal-headline" className="cg-reveal-title">
              {t('rightAngleWas', { deg: target.targetAngle.toFixed(1) })}
            </h1>
          </header>

          <section id="angle-spotlight-stage" className="spot-stage" data-rank={activeStage.rank}>
            <div key={`${round}-spot-${activeStage.rank}`} className="spot-card">
              <div className="spot-rank-row">
                {activeStage.rank === 1 && <CrownIcon style={{ width: 38, height: 28 }} />}
                <span className={`spot-rank-pill spot-rank-pill--${tier}`}>{tierLabel}</span>
              </div>

              <div className={`spot-frame spot-frame--${tier}`}>
                <AngleTipComparisonSvg
                  baseTilt={target.baseTilt}
                  targetAngle={target.targetAngle}
                  targetColor={target.color}
                  guessAngle={spotItem.guessAngle}
                  playerHex={playerHex}
                  idPrefix={`ag-spot-${activeStage.rank}`}
                  showMiniInset={true}
                  isSpotlight={true}
                />

                <div className="spot-pct-badge" style={{ borderColor: playerHex }}>
                  <span className="spot-pct">{spotItem.accuracyPct.toFixed(1)}%</span>
                  <span className="spot-pts">
                    +{spotItem.roundPoints} {t('ptsUnit')}
                    {spotItem.autoSubmitted ? ` • ${t('autoSubmittedTag')}` : ''}
                  </span>
                  <span className="ag-angle-diff-pill">
                    {target.targetAngle.toFixed(1)}° vs {spotItem.guessAngle.toFixed(1)}° (Δ{spotItem.errDeg.toFixed(1)}°)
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
                <span className="sg-legend-swatch" style={{ background: target.color }} />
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
                id="angle-spotlight-skip"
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
        <div id="angle-reveal-screen" className="cg-host cg-reveal-screen">
          <header className="cg-reveal-header" style={{ flexDirection: 'column', gap: 4 }}>
            <span className="cg-reveal-round-tag">{t('roundLabel', { n: round, total: totalRounds })}</span>
            <h1 id="angle-reveal-headline" className="cg-reveal-title">{t('spotlightMiniDrum')}</h1>
          </header>

          <div id="angle-mini-drumroll" className="spot-mini-drumroll">
            <svg viewBox="0 0 800 500" className="ag-svg" style={{ position: 'absolute', inset: 0 }}>
              <line x1="250" y1="360" x2="610" y2="360" stroke="#0F172A" strokeWidth="10" strokeLinecap="round" />
              <circle cx="250" cy="360" r="14" fill="#FFFFFF" stroke="#000" strokeWidth="6" />
              <g style={{ transformOrigin: '250px 360px' }} className="sg-drumroll-shape">
                <line x1="250" y1="360" x2="540" y2="170" stroke={target.color} strokeWidth="11" strokeDasharray="16 12" strokeLinecap="round" />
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
                id="angle-spotlight-skip"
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
      <div id="angle-reveal-screen" className="cg-host cg-reveal-screen">
        <header className="cg-reveal-header" style={{ flexDirection: 'column', gap: 4 }}>
          <span className="cg-reveal-round-tag">{t('roundLabel', { n: round, total: totalRounds })}</span>
          <h1 id="angle-reveal-headline" className="cg-reveal-title">
            {t('rightAngleWas', { deg: target.targetAngle.toFixed(1) })}
          </h1>
          <div className="sg-legend-row">
            <span className="sg-legend-item">
              <span className="sg-legend-swatch" style={{ background: target.color }} />
              {t('originalOpaqueLegend')}
            </span>
            <span className="sg-legend-item">
              <span className="sg-legend-swatch sg-legend-swatch--translucent" />
              {t('yourMatchLegend')}
            </span>
          </div>
        </header>

        <section id="angle-reveal-squares" className="sg-reveal-squares">
          {podiumOrder.map((item) => (
            <AngleComparisonSquare
              key={item.playerId}
              item={item}
              target={target}
              total={total}
              shown={true}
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
              id="angle-next-round-btn"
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

  // --- Phase 6: Final 5-Round Champion ---
  const champ = finalStandings[0];
  const totalFinal = finalPodiumOrder.length;

  return (
    <div id="angle-final-screen" className="cg-host cg-final-screen">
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
          const bgHex = pc ? pc.hex : '#EF477A';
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
                    background: 'rgba(255,255,255,0.92)',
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
            <span
              style={{
                padding: '2px 7px',
                borderRadius: 6,
                background: rh.color || '#EF477A',
                color: '#FFFFFF',
                fontWeight: 900,
                fontSize: '0.76rem',
                border: '2px solid #000',
              }}
            >
              {rh.targetAngle?.toFixed(0)}°
            </span>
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
              id="angle-play-again-btn"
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
              id="angle-back-hub-btn"
              className={`lobby-back-btn ${finalFocusIdx === 1 ? 'tv-focused' : ''}`}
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
              id="angle-back-lobby-btn"
              className={`lobby-back-btn ${finalFocusIdx === 2 ? 'tv-focused' : ''}`}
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
