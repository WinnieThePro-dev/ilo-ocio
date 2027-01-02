import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { BEAT_DURATION_MS, WAVEFORM_BINS, buildVoiceMemoBars } from './beatMath.js';
import { BeatPlaybackSession, preloadBeatHeySamples } from './beatAudio.js';
import { getPlayerColor } from '../../data/colors.js';
import { CrownIcon, MascotFace } from '../../components/MascotFace.jsx';
import { audioEngine } from '../../audio/audioEngine.js';

const ConcertStage3D = React.lazy(() => import('./ConcertStage3D.jsx'));

const GUIDE_SLIDES = [
  { img: '/images/guide-beat-1.png', num: 1, titleKey: 'beatGuide1Title', bodyKey: 'beatGuide1Body' },
  { img: '/images/guide-beat-2.png', num: 2, titleKey: 'beatGuide2Title', bodyKey: 'beatGuide2Body' },
  { img: '/images/guide-beat-3.png', num: 3, titleKey: 'beatGuide3Title', bodyKey: 'beatGuide3Body' },
];

export function BeatGameHost({
  roomState,
  clockOffsetMs = 0,
  beatLivePressRef,
  t,
  lang,
  onInstructionNav,
  onTriggerReplay,
  onNextRound,
  onPlayAgain,
  onBackToHub,
  onBackToLobby,
  hasController = false,
}) {
  const game = roomState?.game;
  const phase = game?.phase || 'instructions';
  const listenPass = game?.listenPass || 1;
  const page = game?.instructionPage || 0;
  const round = game?.round || 1;
  const totalRounds = game?.totalRounds || 3;
  const players = roomState?.players || [];
  const crownId = roomState?.crownPlayerId;
  const crownPlayer = players.find((p) => p.id === crownId);
  const roundResults = game?.roundResults || [];
  const targetNotes = game?.targetNotes || [];
  const crowdSlots = game?.crowdSlots || {};

  const [nowMs, setNowMs] = useState(() => Date.now() + clockOffsetMs);
  const [playbackPct, setPlaybackPct] = useState(0);
  const [noteActive, setNoteActive] = useState(null);
  const [isReplaying, setIsReplaying] = useState(false);
  const [replayPct, setReplayPct] = useState(-1);
  const [finalFocusIdx, setFinalFocusIdx] = useState(0);

  const playbackRef = useRef(null);
  const playbackElapsedRef = useRef(-1);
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

  // Exact left-to-right audience lane order shared by the 3D arena and bottom split podium!
  const laneOrderedPlayers = useMemo(() => {
    return players
      .slice()
      .sort((a, b) => {
        const la = crowdSlots[a.id]?.laneIndex;
        const lb = crowdSlots[b.id]?.laneIndex;
        if (typeof la === 'number' && typeof lb === 'number' && la !== lb) return la - lb;
        return (a.number || 0) - (b.number || 0);
      });
  }, [players, crowdSlots]);

  const resultsByPlayerId = useMemo(() => {
    const map = {};
    roundResults.forEach((rr) => {
      map[rr.playerId] = rr;
    });
    return map;
  }, [roundResults]);

  // Mute lobby BGM & preload real human "Hey!" MP3 samples immediately on mount!
  useEffect(() => {
    audioEngine.duckBgm(0, 0.12);
    preloadBeatHeySamples();
    return () => {
      playbackRef.current?.stop();
      playbackElapsedRef.current = -1;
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
    playbackElapsedRef.current = 0;

    const playerReplayTracks = laneOrderedPlayers.map((p) => {
      const res = resultsByPlayerId[p.id];
      return {
        events: res?.events || [],
        number: p.number || 1,
        pan: typeof crowdSlots[p.id]?.pan === 'number' ? crowdSlots[p.id].pan : 0,
      };
    });

    playbackRef.current?.play({
      grooveId: game.grooveId,
      notes: targetNotes,
      includeHeys: true,
      crowdGain: 0.58,
      playerReplayTracks,
      onElapsed: (ms) => {
        playbackElapsedRef.current = ms;
      },
      onProgress: (p) => setReplayPct(p * 100),
      onComplete: () => {
        playbackElapsedRef.current = -1;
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

  // Phase audio orchestrator (keyed on listenPass so Example 1 & Example 2 each trigger cleanly!)
  useEffect(() => {
    const key = `${round}_${phase}_${listenPass}`;
    if (lastPhaseRef.current === key) return;
    lastPhaseRef.current = key;

    // Stop any prior audio & reset 3D sync clock whenever switching phases
    playbackRef.current?.stop();
    playbackElapsedRef.current = -1;
    setIsReplaying(false);
    setReplayPct(-1);
    setNoteActive(null);
    setPlaybackPct(0);

    if (phase === 'listen' && game?.grooveId) {
      let cancelled = false;
      const startListen = () => {
        if (cancelled) return;
        playbackElapsedRef.current = 0;
        playbackRef.current?.play({
          grooveId: game.grooveId,
          notes: game.targetNotes || [],
          includeHeys: true,
          crowdGain: 1.0,
          onElapsed: (ms) => {
            playbackElapsedRef.current = ms;
          },
          onProgress: (p) => setPlaybackPct(p * 100),
          onNoteActive: (n) => setNoteActive(n),
          onComplete: () => {
            playbackElapsedRef.current = -1;
          },
        });
      };
      // Preload fast if not ready yet (53KB total!), otherwise play immediately
      preloadBeatHeySamples().finally(startListen);
      return () => {
        cancelled = true;
      };
    } else if (phase === 'listen_gap') {
      audioEngine.playSfx('beatReadyCue');
    } else if (phase === 'tap' && game?.grooveId) {
      // ONLY K-pop music — zero crowd Hey!s, zero extra SFX!
      playbackElapsedRef.current = 0;
      playbackRef.current?.play({
        grooveId: game.grooveId,
        notes: [],
        includeHeys: false,
        onElapsed: (ms) => {
          playbackElapsedRef.current = ms;
        },
        onProgress: (p) => setPlaybackPct(p * 100),
        onComplete: () => {
          playbackElapsedRef.current = -1;
        },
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
  }, [phase, listenPass, round, game?.grooveId, game?.revealAt, clockOffsetMs]);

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

  // Auto-replay concert (crowd original + each player's own voice & timing!) when drumroll ends
  const isDrumrolling = phase === 'reveal' && Boolean(game?.revealAt) && nowMs < game.revealAt;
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

  // Keyboard / TV remote navigation (locked strictly when a phone controller holds the crown!)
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
      } else if (phase === 'reveal' && !isDrumrolling) {
        if (k === 'r' || k === 'R') {
          e.preventDefault();
          onTriggerReplay ? onTriggerReplay() : startOriginalReplay();
        } else if (k === 'Enter' || k === ' ' || k === 'ArrowRight') {
          e.preventDefault();
          playbackRef.current?.stop();
          playbackElapsedRef.current = -1;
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
  }, [hasController, phase, isDrumrolling, finalFocusIdx, onInstructionNav, onTriggerReplay, onNextRound, onPlayAgain, onBackToHub, onBackToLobby, game?.grooveId, targetNotes]);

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

  const originalBars = useMemo(
    () => buildVoiceMemoBars(targetNotes, Math.min(WAVEFORM_BINS, 48), BEAT_DURATION_MS),
    [targetNotes]
  );

  const songBadgeInk = game?.grooveId === 'dreamyrnb' || game?.grooveColor === '#4F66B0' ? '#FFFFFF' : '#000000';
  const lockedLabel = t('hostLockedBadge', { name: crownPlayer?.nickname || t('crownLeader') });

  // --- Phase 1: 3-Page Illustrated Instructions ---
  if (phase === 'instructions') {
    const slide = GUIDE_SLIDES[page] || GUIDE_SLIDES[0];
    return (
      <div className={`cg-host ${hasController ? 'host-locked' : ''}`}>
        <header className="cg-topbar">
          <div className="cg-title-pill">
            <MascotFace ringColor="#000000" eyeColor="#000000" style={{ width: 28, height: 28 }} />
            <span>{lang === 'ko' ? '떼창 실화냐?!' : "Hey! You're Late!"}</span>
          </div>
          <div className="cg-step-pill">{t('colorGuideStep', { n: page + 1 })}</div>
          {hasController ? (
            <div className="host-control-pill">
              <CrownIcon style={{ width: 16, height: 12 }} />
              <span>{lockedLabel}</span>
            </div>
          ) : (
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
            <div className="host-control-pill" style={{ margin: '0 auto' }}>
              <CrownIcon style={{ width: 16, height: 12 }} />
              <span>{lockedLabel}</span>
            </div>
          ) : (
            <>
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
            </>
          )}
        </footer>
      </div>
    );
  }

  // --- Phase 2–6: Seamless Continuous 3D K-Pop Concert Arena! ---
  if (phase !== 'final') {
    const isHot = phase === 'listen' && Boolean(noteActive);
    const beatCount = game?.beatCount || 10;
    const beatPos = (playbackPct / 100) * beatCount;
    const onBeat = phase === 'tap' && (beatPos - Math.floor(beatPos)) < 0.24;
    const remSec = Math.max(0, Math.ceil(((100 - playbackPct) / 100) * (BEAT_DURATION_MS / 1000)));
    const screenId =
      phase === 'intro' ? 'beat-intro-screen' :
      phase === 'listen' ? 'beat-listen-screen' :
      phase === 'listen_gap' ? 'beat-listen-gap-screen' :
      phase === 'ready' ? 'beat-ready-screen' :
      phase === 'tap' ? 'beat-tap-screen' :
      'beat-reveal-screen';

    return (
      <div
        id={screenId}
        data-listen-pass={phase === 'listen' ? listenPass : undefined}
        className={`bg-concert-shell ${hasController ? 'host-locked' : ''}`}
      >
        {/* Full-viewport persistent 3D K-Pop Arena with 300 fans & exact ilo ocio ARMY-bomb lightsticks */}
        <Suspense fallback={<div className="bg-concert-loading" />}>
          <ConcertStage3D
            players={players}
            crowdSlots={crowdSlots}
            phase={phase === 'listen_gap' ? 'intro' : phase}
            isDrumrolling={isDrumrolling}
            songColor={game?.grooveColor || '#EF477A'}
            bpm={game?.bpm || 120}
            targetNotes={targetNotes}
            roundResults={roundResults}
            playbackElapsedRef={playbackElapsedRef}
            beatLivePressRef={beatLivePressRef}
          />
        </Suspense>

        {/* Subtle dim scrim only during Ready / Listen Gap / Drumroll so 3D arena still breathes behind */}
        {(phase === 'ready' || phase === 'listen_gap' || isDrumrolling) && <div className="bg-concert-scrim" aria-hidden="true" />}

        {/* Floating Top Broadcast HUD */}
        <header className="bg-concert-hud">
          <div className="bg-concert-hud-left">
            <span className="cg-pick-round-pill">{t('roundLabel', { n: round, total: totalRounds })}</span>
            <span
              className="bg-groove-badge"
              style={{ background: game?.grooveColor || '#F5831F', color: songBadgeInk, fontSize: '0.84rem' }}
            >
              {lang === 'ko' ? game?.grooveKoName : game?.grooveName} • {game?.bpm || 120} BPM
            </span>
          </div>

          <div className="bg-concert-hud-center">
            {phase === 'listen' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span className="cg-pick-round-pill" style={{ background: listenPass === 2 ? '#EF477A' : '#FFC82C', color: listenPass === 2 ? '#FFFFFF' : '#000000' }}>
                  {t('beatExamplePass', { n: listenPass })}
                </span>
                <span className={`bg-hey-pop ${isHot ? (noteActive?.isLong ? 'bg-hey-pop--long' : 'bg-hey-pop--active') : ''}`}>
                  {isHot ? (noteActive?.isLong ? t('beatHoldWord') : t('beatTapWord')) : t('beatListenTitle')}
                </span>
              </div>
            )}
            {phase === 'tap' && (
              <span className={`bg-tap-hud-pill ${onBeat ? 'bg-tap-hud-pill--beat' : ''}`}>
                {t('beatSilentHint')}
              </span>
            )}
            {phase === 'reveal' && !isDrumrolling && (
              <span className="bg-reveal-hud-title">{t('beatRevealTitle')}</span>
            )}
          </div>

          <div className="bg-concert-hud-right">
            {(phase === 'listen' || phase === 'tap') && (
              <div className="bg-concert-timer-box">
                <span className={`bg-concert-timer-num ${phase === 'tap' && onBeat ? 'bg-concert-timer-num--beat' : ''}`}>
                  {Math.max(phase === 'listen' ? 1 : 0, remSec)}
                </span>
                <div className="bg-concert-progress-track">
                  <div
                    className="bg-concert-progress-fill"
                    style={{
                      width: `${Math.max(0, Math.min(100, playbackPct))}%`,
                      background: phase === 'listen' ? '#FFC82C' : '#7AC79B',
                    }}
                  />
                </div>
              </div>
            )}

            {phase === 'reveal' && !isDrumrolling && (
              hasController ? (
                <div className="bg-concert-ctrl-cluster">
                  {isReplaying && (
                    <span className="bg-replay-pill-live">▶ {t('beatPlayingOriginal')}</span>
                  )}
                  <div className="host-control-pill">
                    <CrownIcon style={{ width: 16, height: 12 }} />
                    <span>{lockedLabel}</span>
                  </div>
                </div>
              ) : (
                <div className="bg-concert-ctrl-cluster">
                  <button
                    type="button"
                    id="beat-replay-btn"
                    className={`bg-replay-btn ${isReplaying ? 'bg-replay-btn--playing' : ''}`}
                    onClick={() => startOriginalReplay()}
                  >
                    {isReplaying ? `▶ ${t('beatPlayingOriginal')}` : `🔊 ${t('beatReplayBtn')}`}
                  </button>
                  <button
                    type="button"
                    id="beat-next-round-btn"
                    className="pill-btn cg-next-btn"
                    style={{ padding: '10px 20px', fontSize: '0.95rem' }}
                    onClick={() => {
                      playbackRef.current?.stop();
                      playbackElapsedRef.current = -1;
                      audioEngine.playSfx('click');
                      onNextRound();
                    }}
                  >
                    {round < totalRounds
                      ? `${t('nextRoundBtn', { n: round + 1, total: totalRounds })} →`
                      : `${t('seeFinalBtn')} →`}
                  </button>
                </div>
              )
            )}
          </div>
        </header>

        {/* Floating Intro Title Banner (upper stage sky) */}
        {phase === 'intro' && (
          <div className="bg-concert-overlay-center">
            <h1 className="cg-countdown-label bg-concert-hero-word">
              {t('beatListenClosely')}
            </h1>
            <p className="bg-concert-hero-sub">{t('beatListenTvSub')}</p>
          </div>
        )}

        {/* Between Example 1 & Example 2 */}
        {phase === 'listen_gap' && (
          <div className="bg-concert-overlay-center">
            <div className="bg-ready-word" style={{ color: '#FFC82C', fontSize: 'clamp(2.4rem, 5.5vw, 4.4rem)' }}>
              {t('beatOneMoreTime')}
            </div>
            <p className="bg-concert-hero-sub">{t('beatListenTvSub')}</p>
          </div>
        )}

        {/* Ready? -> 3 -> 2 -> 1 -> GO! Floating Cue */}
        {phase === 'ready' && (
          <div className="bg-concert-overlay-center">
            <div key={readyToken} className={`bg-ready-word ${readyToken === 'GO!' ? 'bg-ready-word--go' : ''}`}>
              {readyToken === 'READY?' ? t('beatReadyWord') : readyToken === 'GO!' ? t('beatGoWord') : readyToken}
            </div>
            <p className="bg-concert-hero-sub">{t('beatSilentHint')}</p>
          </div>
        )}

        {/* Reveal Drumroll Floating Banner */}
        {isDrumrolling && (
          <div id="beat-drumroll-box" className="bg-concert-overlay-center">
            <div className="bg-eq-bars bg-drumroll-eq">
              {Array.from({ length: 24 }).map((_, idx) => {
                const h = Math.round(20 + Math.abs(Math.sin(nowMs / 65 + idx * 0.65)) * 78);
                return <span key={idx} className="bg-eq-bar bg-eq-bar--lit" style={{ height: `${h}%` }} />;
              })}
            </div>
            <span className="cg-drumroll-pill">{t('drumrollBanner')}</span>
          </div>
        )}

        {/* Subtle Replay Timeline Ribbon above Bottom Split Podium */}
        {phase === 'reveal' && !isDrumrolling && (
          <div className="bg-concert-replay-strip" aria-hidden="true">
            <span className="bg-replay-strip-label">★ {t('beatOriginalTrack')}</span>
            <div className="bg-replay-strip-wave">
              {originalBars.map((h, i) => (
                <span
                  key={i}
                  className="bg-memo-bar"
                  style={{
                    height: `${Math.max(12, Math.round(h * 100))}%`,
                    backgroundColor: h > 0.14 ? '#FFC82C' : 'rgba(255,255,255,0.22)',
                  }}
                />
              ))}
              {replayPct >= 0 && replayPct <= 100 && (
                <span className="bg-playhead" style={{ left: `${replayPct.toFixed(2)}%` }} />
              )}
            </div>
          </div>
        )}

        {/* Bottom Split Podium Bar — Spliced identically to the invisible 3D audience lanes! */}
        {phase === 'reveal' && !isDrumrolling && (
          <footer
            id="beat-split-podium"
            className="bg-split-podium"
            style={{ gridTemplateColumns: `repeat(${Math.max(1, laneOrderedPlayers.length)}, minmax(0, 1fr))` }}
          >
            {laneOrderedPlayers.map((p) => {
              const item = resultsByPlayerId[p.id] || {
                playerId: p.id,
                nickname: p.nickname,
                number: p.number,
                colorIndex: p.colorIndex,
                rank: laneOrderedPlayers.length,
                accuracyPct: 0,
                roundPoints: 0,
              };
              const pc = getPlayerColor(item.colorIndex);
              const playerHex = pc ? pc.hex : '#EF477A';
              const ink = pc ? pc.text : '#FFFFFF';
              const isWinner = item.rank === 1;

              return (
                <div
                  key={p.id}
                  data-rank={item.rank}
                  data-player-id={p.id}
                  data-lane-index={crowdSlots[p.id]?.laneIndex ?? 0}
                  className={`bg-split-lane ${isWinner ? 'bg-split-lane--winner' : ''}`}
                  style={{ backgroundColor: playerHex, color: ink }}
                >
                  <div className="bg-split-rank-row">
                    <span className={`bg-split-rank-badge ${isWinner ? 'bg-split-rank-badge--gold' : ''}`}>
                      {isWinner && <CrownIcon style={{ width: 16, height: 12, marginRight: 4, verticalAlign: '-1px' }} />}
                      #{item.rank}
                    </span>
                  </div>

                  <div className="bg-split-player-row">
                    <span
                      className="player-chip-num bg-split-num"
                      style={{
                        background: 'rgba(255,255,255,0.92)',
                        color: '#000000',
                        borderColor: '#000000',
                      }}
                    >
                      {p.number}
                    </span>
                    <span className="bg-split-name">{p.nickname}</span>
                  </div>

                  <div className="bg-split-score-row">
                    <span className="bg-split-pct">{Number(item.accuracyPct || 0).toFixed(1)}%</span>
                    <span className="bg-split-pts">+{item.roundPoints || 0} {t('ptsUnit')}</span>
                  </div>
                </div>
              );
            })}
          </footer>
        )}

        {/* Quiet color legend chips during Tap so everyone immediately matches their lightstick color */}
        {phase === 'tap' && (
          <footer className="bg-tap-legend-strip">
            {laneOrderedPlayers.map((p) => {
              const pc = getPlayerColor(p.colorIndex);
              return (
                <div
                  key={p.id}
                  className="bg-tap-legend-chip"
                  style={{ backgroundColor: pc ? pc.hex : '#EF477A', color: pc ? pc.text : '#FFFFFF' }}
                >
                  <span className="bg-tap-legend-num">{p.number}</span>
                  <span className="bg-tap-legend-name">{p.nickname}</span>
                </div>
              );
            })}
          </footer>
        )}
      </div>
    );
  }

  // --- Phase 7: Final 3-Round Champion ---
  const champ = finalStandings[0];
  const totalFinal = finalPodiumOrder.length;

  return (
    <div id="beat-final-screen" className={`cg-host cg-final-screen ${hasController ? 'host-locked' : ''}`}>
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
                color: rh.grooveId === 'dreamyrnb' || rh.grooveColor === '#4F66B0' ? '#FFFFFF' : '#000000',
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
        {hasController ? (
          <div className="host-control-pill">
            <CrownIcon style={{ width: 16, height: 12 }} />
            <span>{lockedLabel}</span>
          </div>
        ) : (
          <>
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
          </>
        )}
      </footer>
    </div>
  );
}
