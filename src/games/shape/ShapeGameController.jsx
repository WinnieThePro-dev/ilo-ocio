import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  SHAPE_SVG_PATHS,
  SIZE_MAX,
  SIZE_MIN,
  STAGE_H,
  STAGE_W,
  clamp,
  computeZoomViewBox,
  normalizeDeg,
  shapeSvgTransform,
} from './shapeMath.js';
import { getPlayerColor } from '../../data/colors.js';
import { CrownIcon } from '../../components/MascotFace.jsx';
import { audioEngine } from '../../audio/audioEngine.js';
import { GridLines } from './ShapeGameHost.jsx';

export function ShapeGameController({
  socket,
  roomState,
  joinedPlayer,
  isCrown,
  initialDraft = null,
  clockOffsetMs = 0,
  t,
}) {
  const game = roomState?.game;
  const phase = game?.phase || 'instructions';
  const round = game?.round || 1;
  const totalRounds = game?.totalRounds || 3;
  const players = roomState?.players || [];
  const crownPlayer = players.find((p) => p.id === roomState?.crownPlayerId);
  const myColor = getPlayerColor(joinedPlayer?.colorIndex)?.hex || '#F5831F';

  const [guess, setGuess] = useState({ x: 50, y: 50, size: 48, rotation: 0 });
  const [submitted, setSubmitted] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now() + clockOffsetMs);
  const [nextEnabled, setNextEnabled] = useState(false);

  const stageRef = useRef(null);
  const pointersRef = useRef(new Map());
  const gestureRef = useRef(null);
  const guessRef = useRef(guess);
  guessRef.current = guess;
  const lastDraftAtRef = useRef(0);
  const lastRoundKeyRef = useRef('');
  const lastTickSecRef = useRef(-1);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now() + clockOffsetMs), 100);
    return () => clearInterval(id);
  }, [clockOffsetMs]);

  // Reset state on each new round; restore draft on auto-reconnect
  useEffect(() => {
    const resetKey = `${roomState?.code}_shape_${round}_reset`;
    if (phase === 'countdown' || phase === 'show') {
      if (lastRoundKeyRef.current !== resetKey) {
        lastRoundKeyRef.current = resetKey;
        setSubmitted(false);
        const def = { x: 50, y: 50, size: 48, rotation: 0 };
        guessRef.current = def;
        setGuess(def);
        pointersRef.current.clear();
        gestureRef.current = null;
        setNextEnabled(false);
      }
    } else if (phase === 'pick') {
      const alreadyInServer = game?.submittedIds?.includes(joinedPlayer?.id);
      if (alreadyInServer && !submitted) {
        setSubmitted(true);
      } else if (!alreadyInServer && initialDraft && lastRoundKeyRef.current !== `${resetKey}_draft`) {
        lastRoundKeyRef.current = `${resetKey}_draft`;
        const restored = {
          x: clamp(initialDraft.x ?? 50, 2, 98),
          y: clamp(initialDraft.y ?? 50, 2, 98),
          size: clamp(initialDraft.size ?? 48, SIZE_MIN, SIZE_MAX),
          rotation: normalizeDeg(initialDraft.rotation ?? 0),
        };
        guessRef.current = restored;
        setGuess(restored);
      }
    }
  }, [phase, round, roomState?.code, joinedPlayer?.id, initialDraft]);

  useEffect(() => {
    if (phase !== 'reveal') {
      setNextEnabled(false);
      return;
    }
    if (game?.revealSkipped) {
      setNextEnabled(true);
      return;
    }
    const targetMs = game?.revealOverviewAt || game?.revealAt || 0;
    if (!targetMs) {
      setNextEnabled(true);
      return;
    }
    const ms = Math.max(0, targetMs - (Date.now() + clockOffsetMs));
    if (ms === 0) {
      setNextEnabled(true);
      return;
    }
    const timer = setTimeout(() => setNextEnabled(true), ms);
    return () => clearTimeout(timer);
  }, [phase, game?.revealSkipped, game?.revealOverviewAt, game?.revealAt, clockOffsetMs]);

  const secLeft = game?.phaseEndsAt ? Math.max(0, Math.ceil((game.phaseEndsAt - nowMs) / 1000)) : 0;
  useEffect(() => {
    if ((phase === 'countdown' || phase === 'show' || (phase === 'pick' && secLeft <= 5)) && secLeft > 0) {
      const key = `${phase}_${secLeft}`;
      if (lastTickSecRef.current !== key) {
        lastTickSecRef.current = key;
        if (!submitted) audioEngine.vibrate(phase === 'pick' ? 14 : 8);
      }
    }
  }, [phase, secLeft, submitted]);

  const sendDraft = (next, force = false) => {
    if (!socket || phase !== 'pick' || submitted) return;
    const now = performance.now();
    if (!force && now - lastDraftAtRef.current < 260) return;
    lastDraftAtRef.current = now;
    socket.emit('shape:draft', next);
  };

  const applyGuess = (patch, forceDraft = false) => {
    const cur = guessRef.current;
    const next = {
      x: Math.round(clamp(patch.x !== undefined ? patch.x : cur.x, 2, 98) * 10) / 10,
      y: Math.round(clamp(patch.y !== undefined ? patch.y : cur.y, 2, 98) * 10) / 10,
      size: Math.round(clamp(patch.size !== undefined ? patch.size : cur.size, SIZE_MIN, SIZE_MAX) * 10) / 10,
      rotation: Math.round(normalizeDeg(patch.rotation !== undefined ? patch.rotation : cur.rotation)),
    };
    guessRef.current = next;
    setGuess(next);
    sendDraft(next, forceDraft);
  };

  // Simultaneous 1-finger pan + 2-finger pinch-size & twist-rotate engine!
  const initGestureFromPointers = () => {
    const pts = Array.from(pointersRef.current.values());
    const g = guessRef.current;
    if (pts.length === 1) {
      gestureRef.current = {
        mode: 'pan',
        startX: pts[0].x,
        startY: pts[0].y,
        baseGuess: { ...g },
      };
    } else if (pts.length >= 2) {
      const [a, b] = pts;
      const midX = (a.x + b.x) * 0.5;
      const midY = (a.y + b.y) * 0.5;
      const dist = Math.max(12, Math.hypot(b.x - a.x, b.y - a.y));
      const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
      gestureRef.current = {
        mode: 'pinch',
        startMidX: midX,
        startMidY: midY,
        startDist: dist,
        startAngle: angle,
        baseGuess: { ...g },
      };
    } else {
      gestureRef.current = null;
    }
  };

  const onStagePointerDown = (e) => {
    e.preventDefault();
    audioEngine.unlock();
    try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch {}
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    initGestureFromPointers();
  };

  const onStagePointerMove = (e) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    e.preventDefault();
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const gest = gestureRef.current;
    const rect = stageRef.current?.getBoundingClientRect();
    if (!gest || !rect || !rect.width || !rect.height) return;

    const pts = Array.from(pointersRef.current.values());
    if (gest.mode === 'pan' && pts.length === 1) {
      const dxPct = ((pts[0].x - gest.startX) / rect.width) * 100;
      const dyPct = ((pts[0].y - gest.startY) / rect.height) * 100;
      applyGuess({
        x: gest.baseGuess.x + dxPct,
        y: gest.baseGuess.y + dyPct,
      });
    } else if (gest.mode === 'pinch' && pts.length >= 2) {
      const [a, b] = pts;
      const midX = (a.x + b.x) * 0.5;
      const midY = (a.y + b.y) * 0.5;
      const dist = Math.max(12, Math.hypot(b.x - a.x, b.y - a.y));
      const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;

      const dxPct = ((midX - gest.startMidX) / rect.width) * 100;
      const dyPct = ((midY - gest.startMidY) / rect.height) * 100;
      const ratio = dist / gest.startDist;
      const nextSize = gest.baseGuess.size * ratio;
      const dAngle = angle - gest.startAngle;

      applyGuess({
        x: gest.baseGuess.x + dxPct,
        y: gest.baseGuess.y + dyPct,
        size: nextSize,
        rotation: gest.baseGuess.rotation + dAngle,
      });
    }
  };

  const onStagePointerUp = (e) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size > 0) {
      initGestureFromPointers();
    } else {
      gestureRef.current = null;
      sendDraft(guessRef.current, true);
    }
  };

  const handleSubmitShape = () => {
    if (!socket || submitted) return;
    audioEngine.unlock();
    audioEngine.playSfx('pickerLockIn');
    audioEngine.vibrate([16, 26, 40]);
    const payload = { ...guessRef.current };
    setSubmitted(true);
    socket.emit('shape:submit', payload, (res) => {
      if (res && !res.ok) setSubmitted(false);
    });
  };

  // --- Phase 1: Instructions ---
  if (phase === 'instructions') {
    const page = game?.instructionPage || 0;
    const slides = [
      { title: t('shapeGuide1Title'), body: t('shapeGuide1Body'), img: '/images/guide-shape-1.png' },
      { title: t('shapeGuide2Title'), body: t('shapeGuide2Body'), img: '/images/guide-shape-2.png' },
      { title: t('shapeGuide3Title'), body: t('shapeGuide3Body'), img: '/images/guide-shape-3.png' },
    ];
    const cur = slides[page] || slides[0];

    return (
      <div className="cg-ctrl">
        <div className="cg-ctrl-card">
          <span className="cg-ctrl-round">{t('colorGuideStep', { n: page + 1 })}</span>
          <img src={cur.img} alt={cur.title} className="cg-ctrl-guide-img" />
          <div className="cg-ctrl-card-title">{cur.title}</div>
          <p className="cg-ctrl-card-sub">{cur.body}</p>
          {isCrown ? (
            <>
              <div className="cg-ctrl-btn-row" style={{ marginTop: 6 }}>
                <button
                  type="button"
                  id="ctrl-guide-prev"
                  className="cg-ctrl-action-btn"
                  disabled={page === 0}
                  onClick={() => {
                    audioEngine.playSfx('slideFlip');
                    audioEngine.vibrate(10);
                    socket?.emit('shape:instruction-nav', { action: 'prev' });
                  }}
                >
                  ← {t('prevStep')}
                </button>
                <button
                  type="button"
                  id="ctrl-guide-next"
                  className="cg-ctrl-action-btn cg-ctrl-action-btn--primary"
                  style={{ background: '#4F66B0' }}
                  onClick={() => {
                    audioEngine.playSfx('slideFlip');
                    audioEngine.vibrate(14);
                    socket?.emit('shape:instruction-nav', { action: 'next' });
                  }}
                >
                  {page < 2 ? `${t('nextStep')} →` : `${t('startRound1')} →`}
                </button>
              </div>
              <button
                type="button"
                id="ctrl-guide-skip"
                className="cg-ctrl-action-btn cg-ctrl-action-btn--gold"
                style={{ width: '100%' }}
                onClick={() => {
                  audioEngine.playSfx('click');
                  audioEngine.vibrate(16);
                  socket?.emit('shape:instruction-nav', { action: 'skip' });
                }}
              >
                {t('skipInstructions')} ⏭
              </button>
            </>
          ) : (
            <div className="cg-ctrl-card-sub" style={{ marginTop: 8, color: '#0F172A' }}>
              {t('leaderReadingRules', { name: crownPlayer?.nickname || 'Leader' })}
            </div>
          )}
        </div>
      </div>
    );
  }

  // --- Phase 2 & 3: Countdown / Show ---
  if (phase === 'countdown' || phase === 'show') {
    return (
      <div className="cg-ctrl">
        <div className="cg-ctrl-card">
          <span className="cg-ctrl-round">{t('roundLabel', { n: round, total: totalRounds })}</span>
          <div className="cg-ctrl-big-num">{secLeft > 0 ? secLeft : 1}</div>
          <div className="cg-ctrl-card-title">
            {phase === 'countdown' ? t('getReady') : t('lookAtTvTitle')}
          </div>
          <p className="cg-ctrl-card-sub">{t('shapeLookAtTvSub')}</p>
        </div>
      </div>
    );
  }

  // --- Phase 4: Pick (Multi-Touch Grid Stage + 4 Precision Scrollbars!) ---
  if (phase === 'pick') {
    const serverLocked = Boolean(submitted || game?.submittedIds?.includes(joinedPlayer?.id));
    if (serverLocked) {
      return (
        <div className="cg-ctrl">
          <div className="cg-ctrl-row">
            <span className="cg-ctrl-round">{t('roundLabel', { n: round, total: totalRounds })}</span>
            <span className={`cg-ctrl-timer ${secLeft <= 8 ? 'cg-ctrl-timer--red' : secLeft <= 15 ? 'cg-ctrl-timer--amber' : ''}`}>
              {secLeft}s
            </span>
          </div>
          <div className="cg-ctrl-card" id="ctrl-shape-locked-secret">
            <div className="cg-ctrl-score-pill" style={{ background: '#166534' }}>
              ✓ {t('colorLockedTitle')}
            </div>
            <div
              style={{
                width: 92,
                height: 92,
                borderRadius: 18,
                background: '#F1F5F9',
                border: '3px solid #0F172A',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '6px 0',
              }}
              aria-hidden="true"
            >
              <svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke="#0F172A" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <rect x="4" y="11" width="16" height="10" rx="2" fill="#0F172A" />
                <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                <circle cx="12" cy="16" r="1.4" fill="#FFFFFF" stroke="none" />
              </svg>
            </div>
            <div className="cg-ctrl-card-title">{t('shapeLockedSecret')}</div>
            <p className="cg-ctrl-card-sub">
              {t('waitingOthersPick', {
                count: game?.submittedIds?.length || 1,
                total: players.length,
              })}
            </p>
          </div>
        </div>
      );
    }

    const spec = game?.missingShapeSpec || { type: 'star', stretchX: 1, stretchY: 1, color: '#4F66B0' };
    const remainingShapes = game?.remainingShapes || [];
    const activeShapeObj = { ...spec, ...guess };

    return (
      <div className="cg-ctrl">
        <div className="cg-ctrl-row">
          <span className="cg-ctrl-round">{round}/{totalRounds}</span>
          <span className="sg-ctrl-tip">{t('shapeGestureHint')}</span>
          <span
            id="ctrl-shape-timer"
            className={`cg-ctrl-timer ${secLeft <= 8 ? 'cg-ctrl-timer--red' : secLeft <= 15 ? 'cg-ctrl-timer--amber' : ''}`}
          >
            {secLeft}s
          </span>
        </div>

        {/* Interactive Multi-Touch Grid Canvas (1 finger: pan, 2 fingers: scale + rotate!) */}
        <div
          ref={stageRef}
          id="shape-touch-stage"
          className="sg-ctrl-stage"
          onPointerDown={onStagePointerDown}
          onPointerMove={onStagePointerMove}
          onPointerUp={onStagePointerUp}
          onPointerCancel={onStagePointerUp}
          onContextMenu={(e) => e.preventDefault()}
        >
          <svg viewBox={`0 0 ${STAGE_W} ${STAGE_H}`} className="sg-grid-svg" preserveAspectRatio="xMidYMid meet">
            <GridLines idPrefix="ctrl-grid" />
            {/* Faint reference outlines of the 2 remaining shapes */}
            {remainingShapes.map((s) => (
              <g key={s.id} transform={shapeSvgTransform(s)}>
                <path
                  d={SHAPE_SVG_PATHS[s.type] || SHAPE_SVG_PATHS.square}
                  fill={s.color}
                  fillOpacity="0.32"
                  stroke="#0F172A"
                  strokeOpacity="0.4"
                  strokeWidth="3"
                  vectorEffect="non-scaling-stroke"
                />
              </g>
            ))}
            {/* Player's movable target shape */}
            <g transform={shapeSvgTransform(activeShapeObj)}>
              <path
                d={SHAPE_SVG_PATHS[spec.type] || SHAPE_SVG_PATHS.star}
                fill={myColor}
                fillOpacity="0.72"
                stroke="#0F172A"
                strokeWidth="4"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
              <circle cx="0" cy="0" r="8" fill="#FFFFFF" stroke="#0F172A" strokeWidth="3" vectorEffect="non-scaling-stroke" />
            </g>
          </svg>
        </div>

        {/* 4 Bottom Scrollbars: X, Y, SIZE, ROTATION */}
        <div className="sg-ctrl-sliders">
          <div className="sg-slider-row">
            <label htmlFor="shape-slider-x" className="sg-slider-label">{t('sliderX')}</label>
            <input
              id="shape-slider-x"
              type="range"
              min={2}
              max={98}
              step={0.2}
              value={guess.x}
              style={{ '--thumb-color': myColor }}
              className="sg-range"
              onChange={(e) => applyGuess({ x: Number(e.target.value) }, true)}
            />
            <span className="sg-slider-val">{Math.round(guess.x)}%</span>
          </div>

          <div className="sg-slider-row">
            <label htmlFor="shape-slider-y" className="sg-slider-label">{t('sliderY')}</label>
            <input
              id="shape-slider-y"
              type="range"
              min={2}
              max={98}
              step={0.2}
              value={guess.y}
              style={{ '--thumb-color': myColor }}
              className="sg-range"
              onChange={(e) => applyGuess({ y: Number(e.target.value) }, true)}
            />
            <span className="sg-slider-val">{Math.round(guess.y)}%</span>
          </div>

          <div className="sg-slider-row">
            <label htmlFor="shape-slider-size" className="sg-slider-label">{t('sliderSize')}</label>
            <input
              id="shape-slider-size"
              type="range"
              min={SIZE_MIN}
              max={SIZE_MAX}
              step={0.5}
              value={guess.size}
              style={{ '--thumb-color': myColor }}
              className="sg-range"
              onChange={(e) => applyGuess({ size: Number(e.target.value) }, true)}
            />
            <span className="sg-slider-val">{Math.round(guess.size)}</span>
          </div>

          <div className="sg-slider-row">
            <label htmlFor="shape-slider-rot" className="sg-slider-label">{t('sliderRot')}</label>
            <input
              id="shape-slider-rot"
              type="range"
              min={0}
              max={360}
              step={1}
              value={guess.rotation}
              style={{ '--thumb-color': myColor }}
              className="sg-range"
              onChange={(e) => applyGuess({ rotation: Number(e.target.value) }, true)}
            />
            <span className="sg-slider-val">{Math.round(guess.rotation)}°</span>
          </div>
        </div>

        <button
          type="button"
          id="ctrl-shape-submit"
          className="cg-ctrl-submit-btn"
          onClick={handleSubmitShape}
        >
          {t('submitShape')} ✓
        </button>
      </div>
    );
  }

  // --- Phase 5: Reveal (Spotlight #3 -> #2 -> Mini-Drumroll -> #1 -> Overview!) ---
  if (phase === 'reveal') {
    const isOverview =
      Boolean(game?.revealSkipped) ||
      (game?.revealOverviewAt ? nowMs >= game.revealOverviewAt : false);
    const myRes = game?.roundResults?.find((r) => r.playerId === joinedPlayer?.id);
    const targetShape = game?.targetShape;
    const zoom = myRes && targetShape ? computeZoomViewBox(targetShape, myRes.guess) : null;

    if (!isOverview) {
      const startMs = game?.revealStartedAt || game?.phaseStartedAt || nowMs;
      const elapsed = Math.max(0, nowMs - startMs);
      const count = game?.roundResults?.length || 0;
      let statusLabel = t('spotlightRank1');
      if (count >= 3 && elapsed < 3000) statusLabel = t('spotlightRank3');
      else if (count >= 2 && elapsed < (count >= 3 ? 6000 : 3000)) statusLabel = t('spotlightRank2');
      else if (elapsed < (count >= 3 ? 7800 : count >= 2 ? 4800 : 1800)) statusLabel = t('spotlightMiniDrum');

      return (
        <div className="cg-ctrl">
          <div className="cg-ctrl-card">
            <span className="cg-ctrl-round">{t('roundLabel', { n: round, total: totalRounds })}</span>
            <div className="cg-ctrl-card-title">{t('watchBigScreen')}</div>
            <p className="cg-ctrl-card-sub" style={{ fontWeight: 900, color: '#4F66B0' }}>
              {statusLabel}
            </p>
            {isCrown && (
              <button
                type="button"
                id="ctrl-shape-skip-spotlight"
                className="cg-ctrl-action-btn cg-ctrl-action-btn--gold"
                style={{ width: '100%', marginTop: 10 }}
                onClick={() => {
                  audioEngine.playSfx('click');
                  audioEngine.vibrate(14);
                  socket?.emit('shape:skip-spotlight');
                }}
              >
                {t('skipRevealBtn')} ›
              </button>
            )}
          </div>
        </div>
      );
    }

    return (
      <div className="cg-ctrl">
        <div className="cg-ctrl-card">
          <span className="cg-ctrl-round">{t('roundLabel', { n: round, total: totalRounds })}</span>
          <div className={`cg-ctrl-score-pill ${myRes?.rank === 1 ? 'cg-ctrl-score-pill--gold' : ''}`}>
            {myRes?.rank === 1 && <CrownIcon style={{ width: 16, height: 12, marginRight: 5, verticalAlign: 'middle' }} />}
            {t('youPlacedLabel', { rank: myRes?.rank || 1 })} • {myRes?.accuracyPct?.toFixed(1)}%
          </div>
          {zoom && targetShape && myRes && (
            <div className="sg-ctrl-mini-square">
              <svg viewBox={zoom.viewBox} className="sg-grid-svg" preserveAspectRatio="xMidYMid slice">
                <GridLines idPrefix="ctrl-rev" />
                <g transform={shapeSvgTransform(targetShape)}>
                  <path
                    d={SHAPE_SVG_PATHS[targetShape.type]}
                    fill={targetShape.color || '#1E293B'}
                    stroke="#000"
                    strokeWidth="4"
                    vectorEffect="non-scaling-stroke"
                  />
                </g>
                <g transform={shapeSvgTransform(myRes.guess)}>
                  <path
                    d={SHAPE_SVG_PATHS[myRes.guess.type]}
                    fill={myColor}
                    fillOpacity="0.58"
                    stroke={myColor}
                    strokeWidth="4"
                    vectorEffect="non-scaling-stroke"
                  />
                </g>
              </svg>
            </div>
          )}
          <div className="cg-ctrl-card-title">
            +{myRes?.roundPoints || 0} {t('ptsUnit')}
          </div>

          {isCrown ? (
            <button
              type="button"
              id="ctrl-shape-next-round"
              className="cg-ctrl-action-btn cg-ctrl-action-btn--primary"
              style={{ width: '100%', background: '#4F66B0' }}
              disabled={!nextEnabled}
              onClick={() => {
                audioEngine.playSfx('click');
                audioEngine.vibrate(18);
                socket?.emit('shape:next-round');
              }}
            >
              {round < totalRounds
                ? `${t('nextRoundBtn', { n: round + 1, total: totalRounds })} →`
                : `${t('seeFinalBtn')} →`}
            </button>
          ) : (
            <p className="cg-ctrl-card-sub">
              {t('waitingLeaderNext', { name: crownPlayer?.nickname || 'Leader' })}
            </p>
          )}
        </div>
      </div>
    );
  }

  // --- Phase 6: Final 3-Round Champion ---
  const sortedFinal = players
    .map((p) => ({
      ...p,
      ...(game?.totals?.[p.id] || { points: 0, avgAccuracy: 0, wins: 0, totalSubmitMs: Number.MAX_SAFE_INTEGER }),
    }))
    .sort(
      (a, b) =>
        b.points - a.points ||
        (a.totalSubmitMs ?? Number.MAX_SAFE_INTEGER) - (b.totalSubmitMs ?? Number.MAX_SAFE_INTEGER) ||
        b.avgAccuracy - a.avgAccuracy ||
        a.number - b.number
    );
  const myFinalRank = Math.max(1, sortedFinal.findIndex((p) => p.id === joinedPlayer?.id) + 1);
  const myTotals = sortedFinal.find((p) => p.id === joinedPlayer?.id);

  return (
    <div className="cg-ctrl">
      <div className="cg-ctrl-card">
        <div className={`cg-ctrl-score-pill ${myFinalRank === 1 ? 'cg-ctrl-score-pill--gold' : ''}`}>
          {myFinalRank === 1 ? (
            <>
              <CrownIcon style={{ width: 16, height: 12, marginRight: 5, verticalAlign: 'middle' }} />
              {t('finalChampionBadge')}
            </>
          ) : (
            t('youPlacedLabel', { rank: myFinalRank })
          )}
        </div>
        <div className="cg-ctrl-big-num">{myTotals?.points || 0}</div>
        <div className="cg-ctrl-card-sub">
          {t('ptsUnit')} • {t('avgAccuracyLabel')}: {(myTotals?.avgAccuracy || 0).toFixed(1)}%
        </div>
        {isCrown ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%', marginTop: 8 }}>
            <button
              type="button"
              id="ctrl-shape-play-again"
              className="cg-ctrl-action-btn cg-ctrl-action-btn--primary"
              style={{ background: '#4F66B0' }}
              onClick={() => {
                audioEngine.playSfx('startPress');
                socket?.emit('shape:play-again');
              }}
            >
              {t('playAgainBtn')}
            </button>
            <div className="cg-ctrl-btn-row">
              <button
                type="button"
                id="ctrl-shape-back-hub"
                className="cg-ctrl-action-btn"
                onClick={() => {
                  audioEngine.playSfx('click');
                  socket?.emit('game:back-to-hub');
                }}
              >
                {t('backToHubBtn')}
              </button>
              <button
                type="button"
                id="ctrl-shape-back-lobby"
                className="cg-ctrl-action-btn"
                onClick={() => {
                  audioEngine.playSfx('click');
                  socket?.emit('game:back-to-lobby');
                }}
              >
                {t('backToLobbyBtn')}
              </button>
            </div>
          </div>
        ) : (
          <p className="cg-ctrl-card-sub" style={{ marginTop: 8 }}>
            {t('waitingLeaderNext', { name: crownPlayer?.nickname || 'Leader' })}
          </p>
        )}
      </div>
    </div>
  );
}
