import React, { useEffect, useRef, useState } from 'react';
import {
  ANGLE_MAX,
  ANGLE_MIN,
  ANGLE_STAGE_H,
  ANGLE_STAGE_W,
  RAY_LEN,
  VERTEX_X,
  VERTEX_Y,
  buildAngleArcPath,
  buildAngleWedgePath,
  clampAngle,
  getBaseTip,
  getRayTip,
} from './angleMath.js';
import { GridLines } from '../shape/ShapeGameHost.jsx';
import { AngleTipComparisonSvg } from './AngleGameHost.jsx';
import { getPlayerColor } from '../../data/colors.js';
import { CrownIcon } from '../../components/MascotFace.jsx';
import { audioEngine } from '../../audio/audioEngine.js';

export function AngleGameController({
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
  const myColor = getPlayerColor(joinedPlayer?.colorIndex)?.hex || '#EF477A';
  const baseTilt = game?.baseTilt || 0;

  const [angle, setAngle] = useState(60);
  const [submitted, setSubmitted] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now() + clockOffsetMs);
  const [nextEnabled, setNextEnabled] = useState(false);

  const boardRef = useRef(null);
  const draggingRef = useRef(false);
  const angleRef = useRef(60);
  angleRef.current = angle;
  const lastDraftAtRef = useRef(0);
  const lastRoundKeyRef = useRef('');
  const lastTickSecRef = useRef(-1);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now() + clockOffsetMs), 100);
    return () => clearInterval(id);
  }, [clockOffsetMs]);

  useEffect(() => {
    const resetKey = `${roomState?.code}_angle_${round}_reset`;
    if (phase === 'countdown' || phase === 'show') {
      if (lastRoundKeyRef.current !== resetKey) {
        lastRoundKeyRef.current = resetKey;
        setSubmitted(false);
        angleRef.current = 60;
        setAngle(60);
        setNextEnabled(false);
      }
    } else if (phase === 'pick') {
      const alreadyInServer = game?.submittedIds?.includes(joinedPlayer?.id);
      if (alreadyInServer && !submitted) {
        setSubmitted(true);
      } else if (!alreadyInServer && initialDraft && typeof initialDraft.angle === 'number' && lastRoundKeyRef.current !== `${resetKey}_draft`) {
        lastRoundKeyRef.current = `${resetKey}_draft`;
        const restored = clampAngle(initialDraft.angle);
        angleRef.current = restored;
        setAngle(restored);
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
    const targetMs = game?.revealOverviewAt || 0;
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
  }, [phase, game?.revealSkipped, game?.revealOverviewAt, clockOffsetMs]);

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

  const sendDraft = (val, force = false) => {
    if (!socket || phase !== 'pick' || submitted) return;
    const now = performance.now();
    if (!force && now - lastDraftAtRef.current < 240) return;
    lastDraftAtRef.current = now;
    socket.emit('angle:draft', { angle: val });
  };

  const applyAngle = (raw, forceDraft = false) => {
    const clean = Math.round(clampAngle(raw) * 10) / 10;
    angleRef.current = clean;
    setAngle(clean);
    sendDraft(clean, forceDraft);
  };

  const updateAngleFromPointer = (clientX, clientY) => {
    const rect = boardRef.current?.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height) return;
    const svgX = ((clientX - rect.left) / rect.width) * ANGLE_STAGE_W;
    const svgY = ((clientY - rect.top) / rect.height) * ANGLE_STAGE_H;
    const dx = svgX - VERTEX_X;
    const dy = svgY - VERTEX_Y;
    if (Math.hypot(dx, dy) < 28) return;

    const baseRad = (baseTilt * Math.PI) / 180;
    const rawRad = Math.atan2(dy, dx);
    let deltaDeg = (((baseRad - rawRad) * 180) / Math.PI) % 360;
    if (deltaDeg < 0) deltaDeg += 360;
    if (deltaDeg > 180) {
      deltaDeg = deltaDeg >= 270 ? ANGLE_MIN : ANGLE_MAX;
    }
    applyAngle(deltaDeg);
  };

  const handleSubmit = () => {
    if (!socket || submitted) return;
    audioEngine.unlock();
    audioEngine.playSfx('pickerLockIn');
    audioEngine.vibrate([16, 26, 40]);
    const val = angleRef.current;
    setSubmitted(true);
    socket.emit('angle:submit', { angle: val }, (res) => {
      if (res && !res.ok) setSubmitted(false);
    });
  };

  // --- Phase 1: Instructions ---
  if (phase === 'instructions') {
    const page = game?.instructionPage || 0;
    const slides = [
      { title: t('angleGuide1Title'), body: t('angleGuide1Body'), img: '/images/guide-angle-1.png' },
      { title: t('angleGuide2Title'), body: t('angleGuide2Body'), img: '/images/guide-angle-2.png' },
      { title: t('angleGuide3Title'), body: t('angleGuide3Body'), img: '/images/guide-angle-3.png' },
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
                    socket?.emit('angle:instruction-nav', { action: 'prev' });
                  }}
                >
                  ← {t('prevStep')}
                </button>
                <button
                  type="button"
                  id="ctrl-guide-next"
                  className="cg-ctrl-action-btn cg-ctrl-action-btn--primary"
                  style={{ background: '#EF477A' }}
                  onClick={() => {
                    audioEngine.playSfx('slideFlip');
                    audioEngine.vibrate(14);
                    socket?.emit('angle:instruction-nav', { action: 'next' });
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
                  socket?.emit('angle:instruction-nav', { action: 'skip' });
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
          <p className="cg-ctrl-card-sub">{t('angleLookAtTvSub')}</p>
        </div>
      </div>
    );
  }

  // --- Phase 4: Pick (Touch Protractor Board + Fine Slider w/ NO degree readout!) ---
  if (phase === 'pick') {
    const serverLocked = Boolean(submitted || game?.submittedIds?.includes(joinedPlayer?.id));
    if (serverLocked) {
      return (
        <div className="cg-ctrl">
          <div className="cg-ctrl-row">
            <span className="cg-ctrl-round">{t('roundLabel', { n: round, total: totalRounds })}</span>
            <span className={`cg-ctrl-timer ${secLeft <= 5 ? 'cg-ctrl-timer--red' : ''}`}>{secLeft}s</span>
          </div>
          <div className="cg-ctrl-card" id="ctrl-angle-locked-secret">
            <div className="cg-ctrl-score-pill" style={{ background: '#166534', color: '#FFFFFF', borderColor: '#000' }}>
              ✓ {t('statusLockedIn')}
            </div>
            <div className="cg-secret-lock-box">
              <svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke="#0F172A" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <rect x="4" y="11" width="16" height="10" rx="2" fill="#E2E8F0" />
                <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                <circle cx="12" cy="16" r="1.6" fill="#0F172A" />
              </svg>
            </div>
            <div className="cg-ctrl-card-title">{t('angleLockedSecret')}</div>
            <p className="cg-ctrl-card-sub">
              {t('waitingOthersPick', { count: game?.submittedIds?.length || 1, total: players.length })}
            </p>
          </div>
        </div>
      );
    }

    const bTip = getBaseTip(baseTilt);
    const tTip = getRayTip(baseTilt, angle);
    const topLeftTip = getRayTip(baseTilt, 180);

    return (
      <div className="cg-ctrl" style={{ gap: 10 }}>
        <div className="cg-ctrl-row">
          <span className="cg-ctrl-round">{round}/{totalRounds}</span>
          <span className="sg-ctrl-tip">{t('angleGestureHint')}</span>
          <span className={`cg-ctrl-timer ${secLeft <= 5 ? 'cg-ctrl-timer--red' : ''}`}>{secLeft}s</span>
        </div>

        <div
          ref={boardRef}
          id="ctrl-angle-board"
          className="ag-ctrl-board"
          onPointerDown={(e) => {
            e.preventDefault();
            audioEngine.unlock();
            draggingRef.current = true;
            try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch {}
            updateAngleFromPointer(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (!draggingRef.current) return;
            e.preventDefault();
            updateAngleFromPointer(e.clientX, e.clientY);
          }}
          onPointerUp={() => {
            draggingRef.current = false;
            sendDraft(angleRef.current, true);
          }}
          onPointerCancel={() => {
            draggingRef.current = false;
          }}
        >
          <svg viewBox={`0 0 ${ANGLE_STAGE_W} ${ANGLE_STAGE_H}`} className="ag-svg" preserveAspectRatio="xMidYMid meet">
            <GridLines idPrefix="ctrl-ag" />
            <path
              d={`M ${bTip.x.toFixed(1)} ${bTip.y.toFixed(1)} A ${RAY_LEN} ${RAY_LEN} 0 0 0 ${topLeftTip.x.toFixed(1)} ${topLeftTip.y.toFixed(1)}`}
              fill="none"
              stroke="rgba(79,102,176,0.28)"
              strokeWidth="4"
              strokeDasharray="16 14"
            />
            <path d={buildAngleWedgePath(baseTilt, angle, 155)} fill={myColor} fillOpacity="0.22" />
            <path d={buildAngleArcPath(baseTilt, angle, 155)} fill="none" stroke={myColor} strokeWidth="6" strokeLinecap="round" />
            <line x1={VERTEX_X} y1={VERTEX_Y} x2={bTip.x} y2={bTip.y} stroke="#0F172A" strokeWidth="14" strokeLinecap="round" />
            <circle cx={bTip.x} cy={bTip.y} r="10" fill="#0F172A" />
            <line x1={VERTEX_X} y1={VERTEX_Y} x2={tTip.x} y2={tTip.y} stroke="#000000" strokeWidth="18" strokeLinecap="round" />
            <line x1={VERTEX_X} y1={VERTEX_Y} x2={tTip.x} y2={tTip.y} stroke={myColor} strokeWidth="11" strokeLinecap="round" />
            <circle cx={tTip.x} cy={tTip.y} r="28" fill={myColor} stroke="#000000" strokeWidth="6" />
            <circle cx={tTip.x} cy={tTip.y} r="8" fill="#FFFFFF" />
            <circle cx={VERTEX_X} cy={VERTEX_Y} r="18" fill="#FFFFFF" stroke="#000000" strokeWidth="7" />
          </svg>
        </div>

        <div className="ag-ctrl-panel">
          <div className="ag-slider-label-row">
            <span>{t('angleFineSlider')}</span>
            <span>{t('angleNoCheatTag')}</span>
          </div>
          <input
            id="angle-slider"
            type="range"
            min={ANGLE_MIN}
            max={ANGLE_MAX}
            step={0.1}
            value={angle}
            style={{ '--thumb-color': myColor }}
            className="sg-range"
            onChange={(e) => applyAngle(Number(e.target.value), true)}
          />
          <div className="ag-nudge-row">
            <button type="button" className="ag-nudge-btn" onClick={() => applyAngle(angleRef.current - 1, true)}>-1°</button>
            <button type="button" className="ag-nudge-btn" onClick={() => applyAngle(angleRef.current - 0.5, true)}>-0.5°</button>
            <button type="button" className="ag-nudge-btn" onClick={() => applyAngle(angleRef.current + 0.5, true)}>+0.5°</button>
            <button type="button" className="ag-nudge-btn" onClick={() => applyAngle(angleRef.current + 1, true)}>+1°</button>
          </div>
        </div>

        <button
          type="button"
          id="ctrl-angle-submit"
          className="cg-ctrl-submit-btn"
          onClick={handleSubmit}
        >
          {t('submitAngle')} ✓
        </button>
      </div>
    );
  }

  // --- Phase 5: Reveal (Spoiler-free during Spotlight -> Mini Tip Zoom on Overview!) ---
  if (phase === 'reveal') {
    const isOverview =
      Boolean(game?.revealSkipped) ||
      (game?.revealOverviewAt ? nowMs >= game.revealOverviewAt : false);
    const myRes = game?.roundResults?.find((r) => r.playerId === joinedPlayer?.id);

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
            <p className="cg-ctrl-card-sub" style={{ fontWeight: 900, color: '#EF477A' }}>
              {statusLabel}
            </p>
            {isCrown && (
              <button
                type="button"
                id="ctrl-angle-skip-spotlight"
                className="cg-ctrl-action-btn cg-ctrl-action-btn--gold"
                style={{ width: '100%', marginTop: 10 }}
                onClick={() => {
                  audioEngine.playSfx('click');
                  audioEngine.vibrate(14);
                  socket?.emit('angle:skip-spotlight');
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
          {myRes && (
            <div className="sg-ctrl-mini-square" style={{ position: 'relative' }}>
              <AngleTipComparisonSvg
                baseTilt={game?.baseTilt || 0}
                targetAngle={game?.targetAngle || 60}
                targetColor={game?.rayColor || '#EF477A'}
                guessAngle={myRes.guessAngle}
                playerHex={myColor}
                idPrefix="ctrl-ag-rev"
                showMiniInset={true}
              />
            </div>
          )}
          <div className="cg-ctrl-card-title">
            +{myRes?.roundPoints || 0} {t('ptsUnit')}
          </div>
          <div className="cg-ctrl-card-sub">
            {(game?.targetAngle || 0).toFixed(1)}° vs {(myRes?.guessAngle || 0).toFixed(1)}° (Δ{(myRes?.errDeg || 0).toFixed(1)}°)
          </div>
          {isCrown ? (
            <button
              type="button"
              id="ctrl-angle-next-round"
              className="cg-ctrl-action-btn cg-ctrl-action-btn--primary"
              style={{ width: '100%', background: '#EF477A' }}
              disabled={!nextEnabled}
              onClick={() => {
                audioEngine.playSfx('click');
                audioEngine.vibrate(18);
                socket?.emit('angle:next-round');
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
              id="ctrl-angle-play-again"
              className="cg-ctrl-action-btn cg-ctrl-action-btn--primary"
              style={{ background: '#EF477A' }}
              onClick={() => {
                audioEngine.playSfx('startPress');
                socket?.emit('angle:play-again');
              }}
            >
              {t('playAgainBtn')}
            </button>
            <div className="cg-ctrl-btn-row">
              <button
                type="button"
                id="ctrl-angle-back-hub"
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
                id="ctrl-angle-back-lobby"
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
