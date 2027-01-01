import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BEAT_DURATION_MS, WAVEFORM_BINS, buildVoiceMemoBars } from './beatMath.js';
import { BeatPlaybackSession } from './beatAudio.js';
import { getPlayerColor } from '../../data/colors.js';
import { CrownIcon, MascotFace } from '../../components/MascotFace.jsx';
import { audioEngine } from '../../audio/audioEngine.js';

const GUIDE_SLIDES = [
  { img: '/images/guide-beat-1.png', num: 1, titleKey: 'beatGuide1Title', bodyKey: 'beatGuide1Body' },
  { img: '/images/guide-beat-2.png', num: 2, titleKey: 'beatGuide2Title', bodyKey: 'beatGuide2Body' },
  { img: '/images/guide-beat-3.png', num: 3, titleKey: 'beatGuide3Title', bodyKey: 'beatGuide3Body' },
];

function CrowdCheerSvg({ color = '#0F172A' }) {
  return (
    <svg width="64" height="64" viewBox="0 0 64 64" fill="none" stroke={color} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
      {/* K-pop glowing star lightstick */}
      <line x1="20" y1="54" x2="31" y2="34" strokeWidth="7" stroke="#0F172A" />
      <line x1="20" y1="54" x2="31" y2="34" strokeWidth="3.5" stroke="#F8FAFC" />
      <circle cx="38" cy="22" r="14" fill="#FFF7ED" stroke={color} strokeWidth="3.5" />
      <polygon points="38,13 41,19 47,20 42.5,24 43.8,30 38,27 32.2,30 33.5,24 29,20 35,19" fill="#EF477A" stroke={color} strokeWidth="2" strokeLinejoin="round" />
      {/* Crowd cheer wave rays */}
      <path d="M54 14a16 16 0 0 1 0 18" stroke="#0F172A" strokeWidth="3" />
      <path d="M12 16a12 12 0 0 0-2 14" stroke="#0F172A" strokeWidth="3" />
    </svg>
  );
}

function MemoWaveform({ bars, color, playheadPct = -1 }) {
  return (
    <div className="bg-track-wave">
      {bars.map((h, i) => (
        <span
          key={i}
          className="bg-memo-bar"
          style={{
            height: `${Math.max(8, Math.round(h * 100))}%`,
            backgroundColor: h > 0.14 ? color : 'rgba(255,255,255,0.22)',
          }}
        />
      ))}
      {playheadPct >= 0 && playheadPct <= 100 && (
        <span className="bg-playhead" style={{ left: `${playheadPct.toFixed(2)}%` }} />
      )}
    </div>
  );
}

export function BeatGameHost({
  roomState,
  clockOffsetMs = 0,
  t,
  lang,
  onInstructionNav,
  onTriggerReplay,
  onNextRound,
  onPlayAgain,
  onBackToHub,
  onBackToLobby,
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
  const targetNotes = game?.targetNotes || [];

  const [nowMs, setNowMs] = useState(() => Date.now() + clockOffsetMs);
  const [playbackPct, setPlaybackPct] = useState(0);
  const [noteActive, setNoteActive] = useState(null);
  const [isReplaying, setIsReplaying] = useState(false);
  const [replayPct, setReplayPct] = useState(-1);
  const [finalFocusIdx, setFinalFocusIdx] = useState(0);

  const playbackRef = useRef(null);
  const lastPhaseRef = useRef('');
  const lastPageRef = useRef(-1);
  const lastReadyCueRef = useRef('');
  const drumrollKeyRef = useRef('');
  const autoReplayKeyRef = useRef('');
  const lastReplaySeqRef = useRef(game?.replaySeq || 0);
  const finalPlayedRef = useRef(false);

  if (!playbackRef.current) {
    playbackRef.current = new BeatPlaybackSession();
  }

  // Mute lobby BGM completely on mount so K-pop songs & crowd Hey!s are crystal clear!
  useEffect(() => {
    audioEngine.duckBgm(0, 0.12);
    return () => {
      playbackRef.current?.stop();
      audioEngine.duckBgm(1.0, 0.35);
    };
  }, []);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now() + clockOffsetMs), 40);
    return () => clearInterval(id);
  }, [clockOffsetMs]);

  const startOriginalReplay = () => {
    if (!game?.grooveId || !targetNotes.length) return;
    setIsReplaying(true);
    setReplayPct(0);
    playbackRef.current?.play({
      grooveId: game.grooveId,
      notes: targetNotes,
      includeHeys: true,
      onProgress: (p) => setReplayPct(p * 100),
      onComplete: () => {
        setIsReplaying(false);
        setReplayPct(-1);
      },
    });
  };

  // Slide flip SFX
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

  // Phase audio orchestrator
  useEffect(() => {
    const key = `${round}_${phase}`;
    if (lastPhaseRef.current === key) return;
    lastPhaseRef.current = key;

    // Stop any prior audio whenever switching phases
    playbackRef.current?.stop();
    setIsReplaying(false);
    setReplayPct(-1);
    setNoteActive(null);
    setPlaybackPct(0);

    if (phase === 'listen' && game?.grooveId) {
      playbackRef.current?.play({
        grooveId: game.grooveId,
        notes: game.targetNotes || [],
        includeHeys: true,
        onProgress: (p) => setPlaybackPct(p * 100),
        onNoteActive: (n) => setNoteActive(n),
      });
    } else if (phase === 'tap' && game?.grooveId) {
      // ONLY K-pop music — zero crowd Hey!s, zero extra SFX!
      playbackRef.current?.play({
        grooveId: game.grooveId,
        notes: [],
        includeHeys: false,
        onProgress: (p) => setPlaybackPct(p * 100),
      });
    } else if (phase === 'reveal') {
      if (game?.revealAt && Date.now() + clockOffsetMs < game.revealAt && drumrollKeyRef.current !== key) {
        drumrollKeyRef.current = key;
        const dur = Math.max(0.8, (game.revealAt - (Date.now() + clockOffsetMs)) / 1000 - 0.08);
        audioEngine.playSfx('drumroll', dur);
      }
    } else if (phase === 'final' && !finalPlayedRef.current) {
      finalPlayedRef.current = true;
      audioEngine.playSfx('finalFanfare');
    }

    if (phase !== 'final') {
      finalPlayedRef.current = false;
    }
  }, [phase, round, game?.grooveId, game?.revealAt, clockOffsetMs]);

  // Ready? -> 3 -> 2 -> 1 -> GO! Audio Sequence
  const readyElapsedMs = phase === 'ready' && game?.phaseStartedAt ? Math.max(0, nowMs - game.phaseStartedAt) : 0;
  let readyToken = 'READY?';
  if (readyElapsedMs >= 3100) readyToken = 'GO!';
  else if (readyElapsedMs >= 2400) readyToken = '1';
  else if (readyElapsedMs >= 1700) readyToken = '2';
  else if (readyElapsedMs >= 1000) readyToken = '3';

  useEffect(() => {
    if (phase !== 'ready') {
      lastReadyCueRef.current = '';
      return;
    }
    const cueKey = `${round}_${readyToken}`;
    if (lastReadyCueRef.current === cueKey) return;
    lastReadyCueRef.current = cueKey;

    if (readyToken === 'READY?') audioEngine.playSfx('beatReadyCue');
    else if (readyToken === '3') audioEngine.playSfx('countdownTick', 3);
    else if (readyToken === '2') audioEngine.playSfx('countdownTick', 2);
    else if (readyToken === '1') audioEngine.playSfx('countdownTick', 1);
    else if (readyToken === 'GO!') audioEngine.playSfx('countdownGo');
  }, [phase, round, readyToken]);

  // Auto-replay original sound when reveal drumroll finishes!
  const isDrumrolling = phase === 'reveal' && game?.revealAt && nowMs < game.revealAt;
  useEffect(() => {
    if (phase !== 'reveal' || isDrumrolling) return;
    const key = `${round}_beat_reveal_done`;
    if (autoReplayKeyRef.current === key) return;
    autoReplayKeyRef.current = key;
    audioEngine.playSfx('revealTada');
    const timer = setTimeout(() => {
      startOriginalReplay();
    }, 520);
    return () => clearTimeout(timer);
  }, [phase, isDrumrolling, round]);

  // Crown-triggered Replay from phone
  useEffect(() => {
    const seq = game?.replaySeq || 0;
    if (seq > lastReplaySeqRef.current) {
      lastReplaySeqRef.current = seq;
      if (phase === 'reveal' && !isDrumrolling) {
        startOriginalReplay();
      }
    }
  }, [game?.replaySeq, phase, isDrumrolling]);

  // Keyboard / TV remote navigation
  useEffect(() => {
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
      } else if (phase === 'reveal' && !isDrumrolling) {
        if (k === 'r' || k === 'R') {
          e.preventDefault();
          startOriginalReplay();
        } else if (k === 'Enter' || k === ' ' || k === 'ArrowRight') {
          e.preventDefault();
          playbackRef.current?.stop();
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
  }, [phase, isDrumrolling, finalFocusIdx, onInstructionNav, onNextRound, onPlayAgain, onBackToHub, onBackToLobby, game?.grooveId, targetNotes]);

  const originalBars = useMemo(
    () => buildVoiceMemoBars(targetNotes, WAVEFORM_BINS, BEAT_DURATION_MS),
    [targetNotes]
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
            <span>{lang === 'ko' ? '떼창 실화냐?!' : "Hey! You're Late!"}</span>
          </div>
          <div className="cg-step-pill">{t('colorGuideStep', { n: page + 1 })}</div>
          <button
            type="button"
            id="beat-skip-btn"
            className="cg-skip-btn"
            onClick={() => {
              audioEngine.playSfx('click');
              onInstructionNav('skip');
            }}
          >
            {t('skipInstructions')} ⏭
          </button>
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
          <button
            type="button"
            id="beat-guide-back-hub"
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
              id="beat-guide-prev-btn"
              className="lobby-back-btn"
              disabled={page === 0}
              style={{ opacity: page === 0 ? 0.4 : 1 }}
              onClick={() => onInstructionNav('prev')}
            >
              ← {t('prevStep')}
            </button>
            <button
              type="button"
              id="beat-guide-next-btn"
              className="pill-btn cg-next-btn"
              style={{ background: '#EF477A' }}
              onClick={() => onInstructionNav('next')}
            >
              {page < 2 ? `${t('nextStep')} →` : `${t('startRound1')} →`}
            </button>
          </div>
        </footer>
      </div>
    );
  }

  // --- Phase 2: Round Groove Intro (2.2s) ---
  if (phase === 'intro') {
    return (
      <div id="beat-intro-screen" className="cg-host cg-host--studio">
        <div className="bg-stage-panel">
          <span className="cg-round-badge">{t('roundLabel', { n: round, total: totalRounds })}</span>
          <span className="bg-groove-badge" style={{ background: game?.grooveColor || '#F5831F', color: game?.grooveId === 'dreamyrnb' ? '#FFFFFF' : '#000000' }}>
            {lang === 'ko' ? game?.grooveKoName : game?.grooveName} • {game?.bpm} BPM
          </span>
          <h1 className="cg-countdown-label" style={{ fontSize: 'clamp(2.2rem, 5vw, 3.6rem)' }}>
            {t('beatListenClosely')}
          </h1>
          <CrowdCheerSvg />
        </div>
      </div>
    );
  }

  // --- Phase 3: Listen to K-Pop Song + Crowd Hey!s (7.0s) ---
  if (phase === 'listen') {
    const eqCount = 24;
    const isHot = Boolean(noteActive);
    const noteOffset = noteActive ? ((noteActive.noteMidi || 67) % 12) / 12 : 0.5;
    const centerBar = Math.round(4 + noteOffset * (eqCount - 8));

    return (
      <div id="beat-listen-screen" className="cg-host cg-host--studio">
        <header className="cg-pick-header">
          <span className="cg-pick-round-pill">{t('roundLabel', { n: round, total: totalRounds })}</span>
          <span className="cg-show-pill">{t('beatListenTitle')}</span>
          <span className="bg-groove-badge" style={{ background: game?.grooveColor || '#F5831F', color: game?.grooveId === 'dreamyrnb' ? '#FFFFFF' : '#000000', fontSize: '0.84rem' }}>
            {lang === 'ko' ? game?.grooveKoName : game?.grooveName}
          </span>
        </header>

        <div className="bg-stage-panel">
          <div className="bg-trumpet-stage">
            <div className={`bg-trumpet-icon ${isHot ? 'bg-trumpet-icon--hot' : ''}`}>
              <CrowdCheerSvg />
            </div>
            <div className="bg-eq-bars" aria-hidden="true">
              {Array.from({ length: eqCount }).map((_, idx) => {
                const dist = Math.abs(idx - centerBar);
                const h = isHot
                  ? Math.max(22, Math.round(98 - dist * 9 + Math.sin(nowMs / 45 + idx) * 14))
                  : Math.round(14 + Math.abs(Math.sin(nowMs / 240 + idx * 0.7)) * 22);
                return (
                  <span
                    key={idx}
                    className={`bg-eq-bar ${isHot && dist < 8 ? 'bg-eq-bar--lit' : ''}`}
                    style={{ height: `${h}%` }}
                  />
                );
              })}
            </div>
            <span className={`bg-hey-pop ${isHot ? (noteActive?.isLong ? 'bg-hey-pop--long' : 'bg-hey-pop--active') : ''}`}>
              {isHot ? (noteActive?.isLong ? t('beatHoldWord') : t('beatTapWord')) : 'HEY?'}
            </span>
          </div>

          <div className="sg-show-bar" style={{ width: 'min(640px, 86vw)' }}>
            <span className="cg-show-timer-num" style={{ minWidth: 42, textAlign: 'center' }}>
              {Math.max(1, Math.ceil(((100 - playbackPct) / 100) * 7))}
            </span>
            <div className="cg-timer-bar-track" style={{ flex: 1 }}>
              <div className="cg-timer-bar-fill" style={{ width: `${Math.max(0, Math.min(100, playbackPct))}%`, background: '#FFC82C' }} />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // --- Phase 4: Ready? -> 3, 2, 1, GO! ---
  if (phase === 'ready') {
    return (
      <div id="beat-ready-screen" className="cg-host cg-host--studio">
        <div className="bg-stage-panel">
          <span className="cg-round-badge">{t('roundLabel', { n: round, total: totalRounds })}</span>
          <div key={readyToken} className={`bg-ready-word ${readyToken === 'GO!' ? 'bg-ready-word--go' : ''}`}>
            {readyToken === 'READY?' ? t('beatReadyWord') : readyToken === 'GO!' ? t('beatGoWord') : readyToken}
          </div>
          <p className="cg-pick-sub">{t('beatSilentHint')}</p>
        </div>
      </div>
    );
  }

  // --- Phase 5: Tap Phase (7.0s — Base Beat Only!) ---
  if (phase === 'tap') {
    const beatCount = game?.beatCount || 12;
    const beatPos = (playbackPct / 100) * beatCount;
    const onBeat = (beatPos - Math.floor(beatPos)) < 0.24;
    const remSec = Math.max(0, Math.ceil(((100 - playbackPct) / 100) * 7));

    return (
      <div id="beat-tap-screen" className="cg-host cg-host--studio">
        <header className="cg-pick-header">
          <span className="cg-pick-round-pill">{t('roundLabel', { n: round, total: totalRounds })}</span>
          <span style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(1.05rem, 2.2vw, 1.55rem)', textAlign: 'center' }}>
            {t('beatTapTitle')}
          </span>
          <span className="bg-groove-badge" style={{ background: game?.grooveColor || '#7AC79B', fontSize: '0.84rem' }}>
            {game?.bpm || 103} BPM
          </span>
        </header>

        <div className="bg-stage-panel">
          <div className={`bg-beat-pulse-ring ${onBeat ? 'bg-beat-pulse-ring--beat' : ''}`}>
            <span className="cg-show-timer-num" style={{ fontSize: '3.6rem' }}>{remSec}</span>
          </div>

          <div className="sg-show-bar" style={{ width: 'min(640px, 86vw)' }}>
            <div className="cg-timer-bar-track" style={{ flex: 1 }}>
              <div className="cg-timer-bar-fill" style={{ width: `${Math.max(0, Math.min(100, playbackPct))}%`, background: '#7AC79B' }} />
            </div>
          </div>

          <p className="cg-pick-sub" style={{ maxWidth: 520 }}>{t('beatSilentHint')}</p>
        </div>

        <footer className="cg-pick-roster">
          {players.map((p) => {
            const c = getPlayerColor(p.colorIndex);
            return (
              <div key={p.id} className="cg-status-card">
                <div className="cg-status-player">
                  <span className="player-chip-num" style={{ background: c ? c.hex : '#FFF', color: c ? c.text : '#000', flexShrink: 0 }}>
                    {p.number}
                  </span>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {p.nickname}
                  </span>
                </div>
                <span className="cg-status-badge">{t('statusTapping')}</span>
              </div>
            );
          })}
        </footer>
      </div>
    );
  }

  // --- Phase 6: REVEAL (Drumroll -> Horizontally Split Voice-Memo Waveforms!) ---
  if (phase === 'reveal') {
    if (isDrumrolling) {
      return (
        <div id="beat-reveal-screen" className="cg-host cg-reveal-screen">
          <header className="cg-reveal-header" style={{ flexDirection: 'column', gap: 4 }}>
            <span className="cg-reveal-round-tag">{t('roundLabel', { n: round, total: totalRounds })}</span>
            <h1 className="cg-reveal-title">{t('beatRevealTitle')}</h1>
          </header>

          <div id="beat-drumroll-box" className="bg-stage-panel">
            <div className="bg-eq-bars" style={{ maxWidth: 660 }}>
              {Array.from({ length: 32 }).map((_, idx) => {
                const h = Math.round(18 + Math.abs(Math.sin(nowMs / 65 + idx * 0.65)) * 78);
                return <span key={idx} className="bg-eq-bar bg-eq-bar--lit" style={{ height: `${h}%` }} />;
              })}
            </div>
            <span className="cg-drumroll-pill">{t('drumrollBanner')}</span>
          </div>

          <footer className="cg-reveal-footer"><span /></footer>
        </div>
      );
    }

    return (
      <div id="beat-reveal-screen" className="cg-host cg-reveal-screen">
        <header className="cg-reveal-header" style={{ flexDirection: 'column', gap: 6 }}>
          <span className="cg-reveal-round-tag">{t('roundLabel', { n: round, total: totalRounds })}</span>
          <h1 className="cg-reveal-title">{t('beatRevealTitle')}</h1>
        </header>

        <section id="beat-tracks-stack" className="bg-tracks-stack">
          {/* Top Row: ORIGINAL */}
          <div id="beat-track-original" className="bg-track-row bg-track-row--original">
            <div className="bg-track-meta" style={{ background: '#FFC82C', color: '#0F172A' }}>
              <div className="bg-track-meta-left">
                <span className="bg-track-rank" style={{ background: '#000', color: '#FFC82C' }}>★</span>
                <span className="bg-track-name">{t('beatOriginalTrack')}</span>
              </div>
              <span className="bg-track-pts" style={{ color: '#0F172A' }}>
                {targetNotes.length} {lang === 'ko' ? '회' : 'heys'}
              </span>
            </div>
            <MemoWaveform bars={originalBars} color="#FFC82C" playheadPct={replayPct} />
          </div>

          {/* Ranked Player Rows: BEST (#1) at top -> WORST (#N) at bottom */}
          {roundResults.map((item) => {
            const pc = getPlayerColor(item.colorIndex);
            const playerHex = pc ? pc.hex : '#F5831F';
            const ink = pc ? pc.text : '#FFFFFF';
            const bars = buildVoiceMemoBars(item.events || [], WAVEFORM_BINS, BEAT_DURATION_MS);

            return (
              <div
                key={item.playerId}
                data-rank={item.rank}
                data-player-id={item.playerId}
                className="bg-track-row"
              >
                <div className="bg-track-meta" style={{ background: playerHex, color: ink }}>
                  <div className="bg-track-meta-left">
                    <span className="bg-track-rank">
                      {item.rank === 1 && <CrownIcon style={{ width: 16, height: 12, marginRight: 3, verticalAlign: '-1px' }} />}
                      #{item.rank}
                    </span>
                    <span className="bg-track-name">{item.nickname}</span>
                  </div>
                  <div className="bg-track-score">
                    <span className="bg-track-pct">{item.accuracyPct.toFixed(1)}%</span>
                    <span className="bg-track-pts">+{item.roundPoints} {t('ptsUnit')}</span>
                  </div>
                </div>
                <MemoWaveform bars={bars} color={playerHex} playheadPct={replayPct} />
              </div>
            );
          })}
        </section>

        <footer className="cg-reveal-footer">
          <button
            type="button"
            id="beat-replay-btn"
            className={`bg-replay-btn ${isReplaying ? 'bg-replay-btn--playing' : ''}`}
            onClick={() => {
              startOriginalReplay();
            }}
          >
            {isReplaying ? `▶ ${t('beatPlayingOriginal')}` : `🔊 ${t('beatReplayBtn')}`}
          </button>

          <button
            type="button"
            id="beat-next-round-btn"
            className="pill-btn cg-next-btn"
            onClick={() => {
              playbackRef.current?.stop();
              audioEngine.playSfx('click');
              onNextRound();
            }}
          >
            {round < totalRounds
              ? `${t('nextRoundBtn', { n: round + 1, total: totalRounds })} →`
              : `${t('seeFinalBtn')} →`}
          </button>
        </footer>
      </div>
    );
  }

  // --- Phase 7: Final 3-Round Champion ---
  const champ = finalStandings[0];
  const totalFinal = finalPodiumOrder.length;

  return (
    <div id="beat-final-screen" className="cg-host cg-final-screen">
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
                background: rh.grooveColor || '#EF477A',
                color: '#000000',
                fontWeight: 900,
                fontSize: '0.76rem',
                border: '2px solid #000',
              }}
            >
              {rh.grooveName}
            </span>
            <span>R{rh.round}</span>
            <span style={{ color: '#94A3B8' }}>
              {rh.winnerNickname} ({rh.winnerAccuracy.toFixed(0)}%)
            </span>
          </div>
        ))}
      </div>

      <footer className="cg-final-actions">
        <button
          type="button"
          id="beat-play-again-btn"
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
          id="beat-back-hub-btn"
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
          id="beat-back-lobby-btn"
          className={`lobby-back-btn ${finalFocusIdx === 2 ? 'tv-focused' : ''}`}
          onMouseEnter={() => setFinalFocusIdx(2)}
          onClick={() => {
            audioEngine.playSfx('click');
            onBackToLobby();
          }}
        >
          ← {t('backToLobbyBtn')}
        </button>
      </footer>
    </div>
  );
}
