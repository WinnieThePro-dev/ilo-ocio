import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  TIME_PICK_MS,
  formatSecondsSigned,
  formatStopwatch,
} from './timeMath.js';
import { TimeStopwatchSession } from './timeAudio.js';
import { getPlayerColor } from '../../data/colors.js';
import { CrownIcon, MascotFace } from '../../components/MascotFace.jsx';
import { audioEngine } from '../../audio/audioEngine.js';

const GUIDE_SLIDES = [
  { img: '/images/guide-time-1.png', num: 1, titleKey: 'timeGuide1Title', bodyKey: 'timeGuide1Body' },
  { img: '/images/guide-time-2.png', num: 2, titleKey: 'timeGuide2Title', bodyKey: 'timeGuide2Body' },
  { img: '/images/guide-time-3.png', num: 3, titleKey: 'timeGuide3Title', bodyKey: 'timeGuide3Body' },
];

export function TimeGameHost({
  roomState,
  timeRunSpec,
  clockOffsetMs = 0,
  t,
  lang,
  onInstructionNav,
  onRunComplete,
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
  const totalRounds = game?.totalRounds || 2;
  const players = roomState?.players || [];
  const crownId = roomState?.crownPlayerId;
  const crownPlayer = players.find((p) => p.id === crownId);
  const submittedIds = game?.submittedIds || [];
  const roundResults = game?.roundResults || [];

  const [nowMs, setNowMs] = useState(() => Date.now() + clockOffsetMs);
  const [runElapsedMs, setRunElapsedMs] = useState(0);
  const [fadeAlpha, setFadeAlpha] = useState(0);
  const [runStopped, setRunStopped] = useState(false);
  const [finalFocusIdx, setFinalFocusIdx] = useState(0);

  const sessionRef = useRef(null);
  const onRunCompleteRef = useRef(onRunComplete);
  onRunCompleteRef.current = onRunComplete;
  const startedRunKeyRef = useRef('');
  const lastPageRef = useRef(-1);
  const lastCountRef = useRef(0);
  const lastTickRef = useRef(-1);
  const drumrollKeyRef = useRef('');
  const revealPlayedKeyRef = useRef('');
  const finalPlayedRef = useRef(false);

  if (!sessionRef.current) {
    sessionRef.current = new TimeStopwatchSession();
  }

  useEffect(() => {
    audioEngine.duckBgm(0, 0.14);
    return () => {
      sessionRef.current?.stop();
      audioEngine.duckBgm(1.0, 0.35);
    };
  }, []);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now() + clockOffsetMs), 45);
    return () => clearInterval(id);
  }, [clockOffsetMs]);

  // Guide flip SFX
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

  const secLeft = game?.phaseEndsAt ? Math.max(0, Math.ceil((game.phaseEndsAt - nowMs) / 1000)) : 0;

  // Countdown tick SFX
  useEffect(() => {
    if (phase !== 'countdown') {
      lastCountRef.current = 0;
      return;
    }
    const c = Math.min(3, Math.max(1, secLeft || 1));
    if (c !== lastCountRef.current) {
      lastCountRef.current = c;
      audioEngine.playSfx('countdownTick', c);
    }
  }, [phase, secLeft]);

  // Hardware-clock stopwatch run (only host receives private timeRunSpec before reveal!)
  useEffect(() => {
    if (phase !== 'run') {
      sessionRef.current?.stop();
      startedRunKeyRef.current = '';
      setRunElapsedMs(0);
      setFadeAlpha(0);
      setRunStopped(false);
      return;
    }
    if (!timeRunSpec || timeRunSpec.round !== round) return;
    const key = `${round}_${timeRunSpec.targetMs}`;
    if (startedRunKeyRef.current === key) return;
    startedRunKeyRef.current = key;

    setRunElapsedMs(0);
    setFadeAlpha(0);
    setRunStopped(false);

    let advanceTimer = null;
    sessionRef.current?.start({
      targetMs: timeRunSpec.targetMs,
      fadeStartMs: timeRunSpec.fadeStartMs,
      fadeEndMs: timeRunSpec.fadeEndMs,
      onFrame: ({ elapsedMs, fadeAlpha: fa, stopped }) => {
        setRunElapsedMs(elapsedMs);
        setFadeAlpha(fa);
        if (stopped) setRunStopped(true);
      },
      onStop: () => {
        setRunStopped(true);
        advanceTimer = setTimeout(() => {
          onRunCompleteRef.current?.(round);
        }, 1050);
      },
    });

    return () => {
      if (advanceTimer) clearTimeout(advanceTimer);
    };
  }, [phase, round, timeRunSpec]);

  // Escalating final-10s urgency beep during guessing phase
  useEffect(() => {
    if (phase !== 'pick' || !game?.phaseEndsAt) {
      lastTickRef.current = -1;
      return;
    }
    let alive = true;
    let timer = null;
    const step = () => {
      if (!alive) return;
      const remMs = Math.max(0, game.phaseEndsAt - (Date.now() + clockOffsetMs));
      if (remMs <= 0) return;
      if (remMs <= 10000) {
        const urgency = 1 - remMs / 10000;
        const interval = Math.max(150, Math.round(920 - urgency * 770));
        audioEngine.playSfx('timerUrgent', urgency);
        timer = setTimeout(step, interval);
      } else {
        timer = setTimeout(step, Math.max(120, remMs - 10000));
      }
    };
    step();
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [phase, round, game?.phaseEndsAt, clockOffsetMs]);

  // Drumroll & tada SFX on reveal
  const isDrumrolling = phase === 'reveal' && Boolean(game?.revealAt) && nowMs < game.revealAt;
  useEffect(() => {
    const key = `${round}_${phase}`;
    if (phase === 'reveal') {
      if (game?.revealAt && Date.now() + clockOffsetMs < game.revealAt && drumrollKeyRef.current !== key) {
        drumrollKeyRef.current = key;
        const dur = Math.max(0.8, (game.revealAt - (Date.now() + clockOffsetMs)) / 1000 - 0.08);
        audioEngine.playSfx('drumroll', dur);
      }
      if (!isDrumrolling && revealPlayedKeyRef.current !== key) {
        revealPlayedKeyRef.current = key;
        audioEngine.playSfx('revealTada');
      }
    } else if (phase === 'final' && !finalPlayedRef.current) {
      finalPlayedRef.current = true;
      audioEngine.playSfx('finalFanfare');
    }
    if (phase !== 'final') finalPlayedRef.current = false;
  }, [phase, round, isDrumrolling, game?.revealAt, clockOffsetMs]);

  // TV remote navigation when no phone controller holds the crown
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
  }, [hasController, phase, isDrumrolling, finalFocusIdx, onInstructionNav, onNextRound, onPlayAgain, onBackToHub, onBackToLobby]);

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

  const lockedLabel = t('hostLockedBadge', { name: crownPlayer?.nickname || t('crownLeader') });

  // --- Phase 1: 3-Page Illustrated Instructions ---
  if (phase === 'instructions') {
    const slide = GUIDE_SLIDES[page] || GUIDE_SLIDES[0];
    return (
      <div className={`cg-host ${hasController ? 'host-locked' : ''}`}>
        <header className="cg-topbar">
          <div className="cg-title-pill">
            <MascotFace ringColor="#000000" eyeColor="#000000" style={{ width: 28, height: 28 }} />
            <span>{lang === 'ko' ? '대충 5초 됐겠지' : "Time's Up... Maybe"}</span>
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
              id="time-skip-btn"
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
            <div className="cg-guide-num" style={{ background: '#7AC79B', color: '#000000' }}>{slide.num}</div>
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
                id="time-guide-back-hub"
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
                  id="time-guide-prev-btn"
                  className="lobby-back-btn"
                  disabled={page === 0}
                  style={{ opacity: page === 0 ? 0.4 : 1 }}
                  onClick={() => onInstructionNav('prev')}
                >
                  ← {t('prevStep')}
                </button>
                <button
                  type="button"
                  id="time-guide-next-btn"
                  className="pill-btn cg-next-btn"
                  style={{ background: '#7AC79B', color: '#000000' }}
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
      <div id="time-countdown-screen" className="cg-host">
        <div className="cg-countdown-stage">
          <span className="cg-round-badge">{t('roundLabel', { n: round, total: totalRounds })}</span>
          <span className="tg-run-badge">{t('timeRunBadge')}</span>
          <div key={countDisplay} className="cg-countdown-ring">
            <span className="cg-countdown-num">{countDisplay}</span>
          </div>
          <div className="cg-countdown-label">{t('getReady')}</div>
        </div>
      </div>
    );
  }

  // --- Phase 3: Hardware-Clock Stopwatch + Fade to Pure #000000 Pitch Black ---
  if (phase === 'run') {
    const visPct = Math.max(0, Math.min(100, Math.round((1 - fadeAlpha) * 100)));
    return (
      <div id="time-run-screen" className="tg-run-screen">
        <div className="tg-run-hud">
          <div className="tg-run-top-row">
            <span className="cg-pick-round-pill">{t('roundLabel', { n: round, total: totalRounds })}</span>
            <span className="tg-run-badge">{t('timeRunBadge')}</span>
          </div>

          <div className="tg-clock-bezel">
            <div className="tg-clock-digits" id="time-stopwatch-digits">
              {formatStopwatch(runElapsedMs)}
              <span className="tg-clock-digits--unit">s</span>
            </div>
            <div className="tg-fade-meter" aria-hidden="true">
              <div className="tg-fade-meter-fill" style={{ width: `${visPct}%` }} />
            </div>
          </div>

          <div className="tg-run-sub">{t('timeWatchSub')}</div>
        </div>

        {/* Pure #000000 Blackout Veil — fades completely to pitch black in 3–5s */}
        <div
          id="time-blackout-veil"
          className="tg-blackout-veil"
          data-fade-alpha={fadeAlpha.toFixed(3)}
          style={{ opacity: fadeAlpha.toFixed(3) }}
        >
          {runStopped && (
            <div id="time-stop-flash" className="tg-stop-flash">
              {t('timeStopFlash')}
            </div>
          )}
        </div>
      </div>
    );
  }

  // --- Phase 4: 25s Guessing Phase ---
  if (phase === 'pick') {
    const pct = Math.max(0, Math.min(100, (secLeft / (TIME_PICK_MS / 1000)) * 100));
    const urgent = secLeft <= 10;

    return (
      <div id="time-pick-screen" className="cg-host cg-host--studio">
        <header className="cg-pick-topbar">
          <span className="cg-pick-round-pill">{t('roundLabel', { n: round, total: totalRounds })}</span>
          <span className="cg-show-pill">{t('submittedProgress', { count: submittedIds.length, total: players.length })}</span>
          <div className={`cg-pick-timer-box ${urgent ? 'cg-pick-timer-box--urgent' : ''}`}>
            <span className="cg-pick-timer-num">{secLeft}</span>
            <div className="cg-pick-progress-track">
              <div
                className="cg-pick-progress-fill"
                style={{ width: `${pct}%`, background: urgent ? '#EF477A' : '#7AC79B' }}
              />
            </div>
          </div>
        </header>

        <section className="tg-run-hud" style={{ flex: 1, justifyContent: 'center' }}>
          <div className="tg-clock-bezel">
            <div className="tg-clock-digits tg-clock-digits--mystery">
              ??.???
              <span className="tg-clock-digits--unit">s</span>
            </div>
          </div>
          <h1 className="cg-countdown-label" style={{ textAlign: 'center', fontSize: 'clamp(1.6rem, 3.2vw, 2.4rem)' }}>
            {t('timePickTitle')}
          </h1>
          <div className="cg-player-chip-grid" style={{ maxWidth: 920 }}>
            {players.map((p) => {
              const pc = getPlayerColor(p.colorIndex);
              const done = submittedIds.includes(p.id);
              return (
                <div
                  key={p.id}
                  className={`cg-pick-chip ${done ? 'cg-pick-chip--done' : ''}`}
                  style={{ borderColor: pc ? pc.hex : '#000000' }}
                >
                  <span
                    className="player-chip-num"
                    style={{
                      width: 28,
                      height: 28,
                      fontSize: '0.9rem',
                      background: pc ? pc.hex : '#7AC79B',
                      color: pc ? pc.text : '#000000',
                    }}
                  >
                    {p.number}
                  </span>
                  <span style={{ fontWeight: 900 }}>{p.nickname}</span>
                  <span className={`cg-pick-status ${done ? 'cg-pick-status--done' : ''}`}>
                    {done ? `✓ ${t('statusLockedIn')}` : t('statusTyping')}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    );
  }

  // --- Phase 5: Drumroll -> Top Exact Time + Vertical Best-to-Worst List ---
  if (phase === 'reveal') {
    const targetMs = game?.targetMs || 10000;
    return (
      <div id="time-reveal-screen" className={`cg-host cg-host--studio ${hasController ? 'host-locked' : ''}`}>
        <header className="cg-pick-topbar">
          <span className="cg-pick-round-pill">{t('roundLabel', { n: round, total: totalRounds })}</span>
          <span className="tg-run-badge">{t('exactTimeWas')}</span>
          {hasController ? (
            <div className="host-control-pill">
              <CrownIcon style={{ width: 16, height: 12 }} />
              <span>{lockedLabel}</span>
            </div>
          ) : (
            !isDrumrolling && (
              <button
                type="button"
                id="time-next-round-btn"
                className="pill-btn cg-next-btn"
                style={{ background: '#7AC79B', color: '#000000', padding: '10px 22px', fontSize: '0.96rem' }}
                onClick={() => {
                  audioEngine.playSfx('click');
                  onNextRound();
                }}
              >
                {round < totalRounds
                  ? `${t('nextRoundBtn', { n: round + 1, total: totalRounds })} →`
                  : `${t('seeFinalBtn')} →`}
              </button>
            )
          )}
        </header>

        {isDrumrolling ? (
          <div className="cg-countdown-stage" id="time-drumroll-box">
            <div className="tg-clock-bezel">
              <div className="tg-clock-digits tg-clock-digits--mystery">
                {formatStopwatch(((nowMs * 13) % 13000) + 7000)}
                <span className="tg-clock-digits--unit">s</span>
              </div>
            </div>
            <span className="cg-drumroll-pill">{t('drumrollBanner')}</span>
          </div>
        ) : (
          <section className="tg-reveal-wrap">
            <div className="tg-answer-hero" id="time-answer-hero">
              <span className="tg-answer-label">{t('exactTimeWas')}.....</span>
              <span className="tg-answer-value">
                {formatStopwatch(targetMs)}s
              </span>
            </div>

            <div className="tg-rank-list" id="time-rank-list">
              {roundResults.map((item) => {
                const pc = getPlayerColor(item.colorIndex);
                const bgHex = pc ? pc.hex : '#7AC79B';
                const ink = pc ? pc.text : '#000000';
                const isWinner = item.rank === 1;
                const hasGuess = item.guessMs !== null && item.guessMs !== undefined;

                return (
                  <div
                    key={item.playerId}
                    data-rank={item.rank}
                    className={`tg-rank-row ${isWinner ? 'tg-rank-row--winner' : ''}`}
                    style={{ backgroundColor: bgHex, color: ink }}
                  >
                    <span className={`tg-rank-badge ${isWinner ? 'tg-rank-badge--gold' : ''}`}>
                      {isWinner && <CrownIcon style={{ width: 15, height: 11 }} />}
                      #{item.rank}
                    </span>

                    <div className="tg-rank-player">
                      <span
                        className="player-chip-num"
                        style={{
                          width: 30,
                          height: 30,
                          fontSize: '0.96rem',
                          background: 'rgba(255,255,255,0.94)',
                          color: '#000000',
                          borderColor: '#000000',
                          flexShrink: 0,
                        }}
                      >
                        {item.number}
                      </span>
                      <span className="tg-rank-name">{item.nickname}</span>
                    </div>

                    <span className="tg-rank-guess">
                      {hasGuess ? `${formatStopwatch(item.guessMs)}s` : t('timeNoGuess')}
                    </span>

                    <span className="tg-rank-diff">
                      {!hasGuess ? '—' : item.errMs < 50 ? t('timeExactBadge') : formatSecondsSigned(item.diffMs)}
                    </span>

                    <div className="tg-rank-score">
                      <span className="tg-rank-pct">{Number(item.accuracyPct || 0).toFixed(1)}%</span>
                      <span className="tg-rank-pts">+{item.roundPoints || 0} {t('ptsUnit')}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>
    );
  }

  // --- Phase 6: Final 2-Round Champion Podium ---
  const champ = finalStandings[0];
  const totalFinal = finalPodiumOrder.length;

  return (
    <div id="time-final-screen" className={`cg-host cg-final-screen ${hasController ? 'host-locked' : ''}`}>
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
          const bgHex = pc ? pc.hex : '#7AC79B';
          const ink = pc ? pc.text : '#000000';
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
                padding: '2px 8px',
                borderRadius: 6,
                background: '#7AC79B',
                color: '#000000',
                fontWeight: 900,
                fontSize: '0.8rem',
                border: '2px solid #000000',
              }}
            >
              R{rh.round} • {formatStopwatch(rh.targetMs)}s
            </span>
            <span style={{ color: '#94A3B8' }}>
              {rh.winnerNickname} ({rh.winnerAccuracy.toFixed(0)}%)
            </span>
          </div>
        ))}
      </div>

      <footer className="cg-guide-actions" style={{ justifyContent: 'center', gap: 12 }}>
        {hasController ? (
          <div className="host-control-pill">
            <CrownIcon style={{ width: 16, height: 12 }} />
            <span>{lockedLabel}</span>
          </div>
        ) : (
          <>
            <button
              type="button"
              id="time-play-again-btn"
              className={`pill-btn cg-next-btn ${finalFocusIdx === 0 ? 'btn-tv-focused' : ''}`}
              style={{ background: '#7AC79B', color: '#000000' }}
              onClick={() => {
                audioEngine.playSfx('startPress');
                onPlayAgain();
              }}
            >
              {t('playAgainBtn')}
            </button>
            <button
              type="button"
              id="time-final-hub-btn"
              className={`lobby-back-btn ${finalFocusIdx === 1 ? 'btn-tv-focused' : ''}`}
              onClick={() => {
                audioEngine.playSfx('click');
                onBackToHub();
              }}
            >
              {t('backToHubBtn')}
            </button>
            <button
              type="button"
              id="time-final-lobby-btn"
              className={`lobby-back-btn ${finalFocusIdx === 2 ? 'btn-tv-focused' : ''}`}
              onClick={() => {
                audioEngine.playSfx('click');
                onBackToLobby();
              }}
            >
              {t('backToLobbyBtn')}
            </button>
          </>
        )}
      </footer>
    </div>
  );
}
