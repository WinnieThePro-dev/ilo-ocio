import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BEAT_DURATION_MS, buildVoiceMemoBars } from './beatMath.js';
import { getPlayerColor } from '../../data/colors.js';
import { CrownIcon } from '../../components/MascotFace.jsx';
import { audioEngine } from '../../audio/audioEngine.js';

export function BeatGameController({
  socket,
  roomState,
  joinedPlayer,
  isCrown,
  clockOffsetMs = 0,
  t,
  lang,
}) {
  const game = roomState?.game;
  const phase = game?.phase || 'instructions';
  const round = game?.round || 1;
  const totalRounds = game?.totalRounds || 3;
  const players = roomState?.players || [];
  const crownPlayer = players.find((p) => p.id === roomState?.crownPlayerId);
  const myColor = getPlayerColor(joinedPlayer?.colorIndex)?.hex || '#EF477A';

  const [nowMs, setNowMs] = useState(() => Date.now() + clockOffsetMs);
  const [pressedCount, setPressedCount] = useState(0);
  const [tapCount, setTapCount] = useState(0);
  const [ripples, setRipples] = useState([]);
  const [submitted, setSubmitted] = useState(false);

  const localStartRef = useRef(null);
  const eventsRef = useRef([]);
  const activeNotesRef = useRef(new Map()); // pointerId -> index in eventsRef
  const lastRoundKeyRef = useRef('');
  const submittedRef = useRef(false);
  submittedRef.current = submitted;

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now() + clockOffsetMs), 50);
    return () => clearInterval(id);
  }, [clockOffsetMs]);

  // Reset cleanly on each new round & anchor monotonic timer at tap start!
  useEffect(() => {
    const key = `${roomState?.code}_beat_${round}_${phase}`;
    if (phase === 'intro' || phase === 'listen' || phase === 'listen_gap' || phase === 'ready') {
      if (lastRoundKeyRef.current !== `${roomState?.code}_beat_${round}_reset`) {
        lastRoundKeyRef.current = `${roomState?.code}_beat_${round}_reset`;
        eventsRef.current = [];
        activeNotesRef.current.clear();
        localStartRef.current = null;
        setPressedCount(0);
        setTapCount(0);
        setSubmitted(false);
        setRipples([]);
      }
    } else if (phase === 'tap' && lastRoundKeyRef.current !== key) {
      lastRoundKeyRef.current = key;
      const elapsedServer = game?.phaseStartedAt
        ? Math.max(0, Math.min(450, (Date.now() + clockOffsetMs) - game.phaseStartedAt))
        : 0;
      localStartRef.current = performance.now() - elapsedServer;
      eventsRef.current = [];
      activeNotesRef.current.clear();
      setPressedCount(0);
      setTapCount(0);
      setSubmitted(false);
    }
  }, [phase, round, roomState?.code, game?.phaseStartedAt, clockOffsetMs]);

  const flushSubmit = () => {
    if (submittedRef.current || !socket) return;
    submittedRef.current = true;
    setSubmitted(true);
    setPressedCount(0);
    // Close any still-held note cleanly at 5000ms
    const list = eventsRef.current;
    for (const idx of activeNotesRef.current.values()) {
      if (list[idx] && list[idx].endMs === null) {
        list[idx].endMs = BEAT_DURATION_MS;
      }
    }
    activeNotesRef.current.clear();
    const clean = list.map((e) => ({
      startMs: Math.round(e.startMs),
      endMs: Math.round(e.endMs === null ? BEAT_DURATION_MS : e.endMs),
    }));
    socket.emit('beat:live-press', { pressed: false });
    socket.emit('beat:submit', { events: clean });
  };

  // Auto-submit silently when the 5.0s tap window ends
  useEffect(() => {
    if (phase !== 'tap' || !game?.phaseEndsAt) return;
    const remMs = Math.max(0, game.phaseEndsAt - (Date.now() + clockOffsetMs));
    const timer = setTimeout(flushSubmit, remMs);
    return () => clearTimeout(timer);
  }, [phase, round, game?.phaseEndsAt, clockOffsetMs]);

  // Safety release of live lightstick press on phase exit / unmount
  useEffect(() => {
    return () => {
      if (socket && activeNotesRef.current.size > 0) {
        socket.emit('beat:live-press', { pressed: false });
      }
    };
  }, [socket, phase]);

  const getElapsedTapMs = () => {
    const base = localStartRef.current ?? performance.now();
    return Math.max(0, Math.min(BEAT_DURATION_MS, performance.now() - base));
  };

  // 100% SILENT Tap & Hold handler — ZERO audioEngine.playSfx, ZERO audioEngine.vibrate!
  const onPadPointerDown = (e) => {
    e.preventDefault();
    if (phase !== 'tap' || submittedRef.current) return;
    try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch {}
    const tNow = getElapsedTapMs();
    const list = eventsRef.current;

    // Alternating 2-finger rapid drumming: close any prior open note right before starting this one!
    for (const [pid, idx] of activeNotesRef.current.entries()) {
      if (pid !== e.pointerId && list[idx] && list[idx].endMs === null) {
        list[idx].endMs = Math.max(list[idx].startMs + 25, tNow - 10);
      }
    }
    activeNotesRef.current.clear();

    const newIdx = list.length;
    list.push({ startMs: tNow, endMs: null });
    activeNotesRef.current.set(e.pointerId, newIdx);
    setPressedCount(activeNotesRef.current.size);
    setTapCount(list.length);
    socket?.compress(false).volatile.emit('beat:live-press', { pressed: true });

    const rect = e.currentTarget.getBoundingClientRect();
    const rid = `${Date.now()}_${Math.random()}`;
    setRipples((prev) => [...prev.slice(-4), { id: rid, x: e.clientX - rect.left, y: e.clientY - rect.top }]);
    setTimeout(() => {
      setRipples((prev) => prev.filter((r) => r.id !== rid));
    }, 520);
  };

  const onPadPointerUp = (e) => {
    if (phase !== 'tap') return;
    const idx = activeNotesRef.current.get(e.pointerId);
    if (idx === undefined) return;
    const tNow = getElapsedTapMs();
    const list = eventsRef.current;
    if (list[idx] && list[idx].endMs === null) {
      list[idx].endMs = Math.max(list[idx].startMs + 25, tNow);
    }
    activeNotesRef.current.delete(e.pointerId);
    setPressedCount(activeNotesRef.current.size);
    if (activeNotesRef.current.size === 0) {
      socket?.compress(false).volatile.emit('beat:live-press', { pressed: false });
    }

    if (!submittedRef.current && socket) {
      const snap = list.map((ev) => ({
        startMs: Math.round(ev.startMs),
        endMs: Math.round(ev.endMs === null ? tNow : ev.endMs),
      }));
      socket.emit('beat:draft', { events: snap });
    }
  };

  // --- Phase 1: Instructions ---
  if (phase === 'instructions') {
    const page = game?.instructionPage || 0;
    const slides = [
      { title: t('beatGuide1Title'), body: t('beatGuide1Body'), img: '/images/guide-beat-1.png' },
      { title: t('beatGuide2Title'), body: t('beatGuide2Body'), img: '/images/guide-beat-2.png' },
      { title: t('beatGuide3Title'), body: t('beatGuide3Body'), img: '/images/guide-beat-3.png' },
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
                    socket?.emit('beat:instruction-nav', { action: 'prev' });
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
                    socket?.emit('beat:instruction-nav', { action: 'next' });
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
                  socket?.emit('beat:instruction-nav', { action: 'skip' });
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

  // --- Phase 2 & 3: Intro / Listen (Example 1 & 2) / Gap ---
  if (phase === 'intro' || phase === 'listen' || phase === 'listen_gap') {
    const passNum = game?.listenPass || 1;
    return (
      <div className="cg-ctrl">
        <div className="cg-ctrl-card">
          <span className="cg-ctrl-round">
            {t('roundLabel', { n: round, total: totalRounds })}
            {phase === 'listen' ? ` • ${t('beatExamplePass', { n: passNum })}` : ''}
          </span>
          <div className="cg-ctrl-card-title" style={{ fontSize: '1.5rem' }}>
            {phase === 'listen_gap' ? t('beatOneMoreTime') : t('beatListenTvTitle')}
          </div>
          <p className="cg-ctrl-card-sub">{t('beatListenTvSub')}</p>
          <span className="bg-groove-badge" style={{ background: game?.grooveColor || '#F5831F', marginTop: 8 }}>
            {lang === 'ko' ? game?.grooveKoName : game?.grooveName}
          </span>
        </div>
      </div>
    );
  }

  // --- Phase 4: Ready? -> 3, 2, 1, GO! (Silent on phone!) ---
  if (phase === 'ready') {
    const elapsed = game?.phaseStartedAt ? Math.max(0, nowMs - game.phaseStartedAt) : 0;
    let tok = t('beatReadyWord');
    if (elapsed >= 3100) tok = t('beatGoWord');
    else if (elapsed >= 2400) tok = '1';
    else if (elapsed >= 1700) tok = '2';
    else if (elapsed >= 1000) tok = '3';

    return (
      <div className="cg-ctrl">
        <div className="cg-ctrl-card">
          <span className="cg-ctrl-round">{t('roundLabel', { n: round, total: totalRounds })}</span>
          <div className="cg-ctrl-big-num" style={{ color: tok === t('beatGoWord') ? '#16A34A' : '#EF477A' }}>
            {tok}
          </div>
          <p className="cg-ctrl-card-sub">{t('beatSilentHint')}</p>
        </div>
      </div>
    );
  }

  // --- Phase 5: Giant 100% SILENT Tap & Hold Pad (5.0s) ---
  if (phase === 'tap') {
    const remSec = game?.phaseEndsAt ? Math.max(0, Math.ceil((game.phaseEndsAt - nowMs) / 1000)) : 5;
    if (submitted) {
      return (
        <div className="cg-ctrl">
          <div className="cg-ctrl-card">
            <span className="cg-ctrl-round">{t('roundLabel', { n: round, total: totalRounds })}</span>
            <div className="cg-ctrl-card-title">{t('beatDoneTitle')}</div>
            <p className="cg-ctrl-card-sub">{t('lookAtTvTitle')}</p>
          </div>
        </div>
      );
    }

    return (
      <div className="cg-ctrl" style={{ gap: 10 }}>
        <div className="cg-ctrl-row">
          <span className="cg-ctrl-round">{round}/{totalRounds}</span>
          <span className="sg-ctrl-tip">{t('beatPadSilentPill')}</span>
          <span className="cg-ctrl-timer">{remSec}s</span>
        </div>

        <button
          type="button"
          id="ctrl-beat-pad"
          className={`bg-ctrl-pad ${pressedCount > 0 ? 'bg-ctrl-pad--pressed' : ''}`}
          onPointerDown={onPadPointerDown}
          onPointerUp={onPadPointerUp}
          onPointerCancel={onPadPointerUp}
          onContextMenu={(e) => e.preventDefault()}
        >
          {ripples.map((r) => (
            <span key={r.id} className="bg-ctrl-ripple" style={{ left: r.x, top: r.y }} />
          ))}
          <div className="bg-ctrl-pad-circle">
            {pressedCount > 0 ? t('beatHoldWord') : t('beatTapWord')}
          </div>
          <div style={{ fontFamily: 'var(--font-body)', fontWeight: 900, fontSize: '0.88rem', opacity: 0.85 }}>
            {t('beatPadSub')}
          </div>
          <div style={{ fontFamily: 'var(--font-num), var(--font-display)', fontSize: '0.86rem', opacity: 0.72 }}>
            {tapCount} {lang === 'ko' ? '탭' : 'taps'}
          </div>
        </button>
      </div>
    );
  }

  // --- Phase 6: Reveal (Drumroll -> Mini Stacked Waveforms + Replay + Next) ---
  if (phase === 'reveal') {
    const isDrumrolling = game?.revealAt && nowMs < game.revealAt;
    const myRes = game?.roundResults?.find((r) => r.playerId === joinedPlayer?.id);
    const origBars = buildVoiceMemoBars(game?.targetNotes || [], 48, BEAT_DURATION_MS);
    const myBars = buildVoiceMemoBars(myRes?.events || [], 48, BEAT_DURATION_MS);

    return (
      <div className="cg-ctrl">
        <div className="cg-ctrl-card">
          <span className="cg-ctrl-round">{t('roundLabel', { n: round, total: totalRounds })}</span>
          {isDrumrolling ? (
            <>
              <div className="cg-ctrl-card-title">{t('drumrollBanner')}</div>
              <p className="cg-ctrl-card-sub">{t('lookAtTvTitle')}</p>
            </>
          ) : (
            <>
              <div className={`cg-ctrl-score-pill ${myRes?.rank === 1 ? 'cg-ctrl-score-pill--gold' : ''}`}>
                {myRes?.rank === 1 && <CrownIcon style={{ width: 16, height: 12, marginRight: 5, verticalAlign: 'middle' }} />}
                {t('youPlacedLabel', { rank: myRes?.rank || 1 })} • {myRes?.accuracyPct?.toFixed(1)}%
              </div>

              <div className="bg-ctrl-mini-wave-box">
                <div className="bg-ctrl-mini-wave-row">
                  {origBars.map((h, i) => (
                    <span key={i} className="bg-memo-bar" style={{ height: `${Math.max(10, Math.round(h * 100))}%`, backgroundColor: h > 0.14 ? '#FFC82C' : 'rgba(255,255,255,0.22)' }} />
                  ))}
                </div>
                <div className="bg-ctrl-mini-wave-row">
                  {myBars.map((h, i) => (
                    <span key={i} className="bg-memo-bar" style={{ height: `${Math.max(10, Math.round(h * 100))}%`, backgroundColor: h > 0.14 ? myColor : 'rgba(255,255,255,0.22)' }} />
                  ))}
                </div>
              </div>

              <div className="cg-ctrl-card-title">
                +{myRes?.roundPoints || 0} {t('ptsUnit')}
              </div>

              {isCrown ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%' }}>
                  <button
                    type="button"
                    id="ctrl-beat-replay"
                    className="cg-ctrl-action-btn cg-ctrl-action-btn--gold"
                    style={{ width: '100%' }}
                    onClick={() => socket?.emit('beat:replay')}
                  >
                    🔊 {t('beatReplayBtn')}
                  </button>
                  <button
                    type="button"
                    id="ctrl-beat-next-round"
                    className="cg-ctrl-action-btn cg-ctrl-action-btn--primary"
                    style={{ width: '100%', background: '#EF477A' }}
                    onClick={() => {
                      audioEngine.playSfx('click');
                      audioEngine.vibrate(18);
                      socket?.emit('beat:next-round');
                    }}
                  >
                    {round < totalRounds
                      ? `${t('nextRoundBtn', { n: round + 1, total: totalRounds })} →`
                      : `${t('seeFinalBtn')} →`}
                  </button>
                </div>
              ) : (
                <p className="cg-ctrl-card-sub">
                  {t('waitingLeaderNext', { name: crownPlayer?.nickname || 'Leader' })}
                </p>
              )}
            </>
          )}
        </div>
      </div>
    );
  }

  // --- Phase 7: Final 3-Round Champion ---
  const sortedFinal = players
    .map((p) => ({
      ...p,
      ...(game?.totals?.[p.id] || { points: 0, avgAccuracy: 0, wins: 0 }),
    }))
    .sort((a, b) => b.points - a.points || b.avgAccuracy - a.avgAccuracy || a.number - b.number);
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
              id="ctrl-beat-play-again"
              className="cg-ctrl-action-btn cg-ctrl-action-btn--primary"
              style={{ background: '#EF477A' }}
              onClick={() => {
                audioEngine.playSfx('startPress');
                socket?.emit('beat:play-again');
              }}
            >
              {t('playAgainBtn')}
            </button>
            <div className="cg-ctrl-btn-row">
              <button
                type="button"
                id="ctrl-beat-back-hub"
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
                id="ctrl-beat-back-lobby"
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
