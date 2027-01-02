import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getContrastInk } from './colorMath.js';
import { getPlayerColor } from '../../data/colors.js';
import { CrownIcon, MascotFace } from '../../components/MascotFace.jsx';
import { audioEngine } from '../../audio/audioEngine.js';
import { useEscalatingBeep } from '../../hooks/useEscalatingBeep.js';

const GUIDE_SLIDES = [
  { img: '/images/guide-color-1.png', num: 1, titleKey: 'colorGuide1Title', bodyKey: 'colorGuide1Body' },
  { img: '/images/guide-color-2.png', num: 2, titleKey: 'colorGuide2Title', bodyKey: 'colorGuide2Body' },
  { img: '/images/guide-color-3.png', num: 3, titleKey: 'colorGuide3Title', bodyKey: 'colorGuide3Body' },
];

export function ColorGameHost({
  roomState,
  clockOffsetMs = 0,
  t,
  lang,
  onInstructionNav,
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
  const players = roomState?.players || [];
  const crownId = roomState?.crownPlayerId;
  const crownPlayer = players.find((p) => p.id === crownId);
  const roundResults = game?.roundResults || [];
  const submittedIds = game?.submittedIds || [];

  const [nowMs, setNowMs] = useState(() => Date.now() + clockOffsetMs);
  const [revealedCount, setRevealedCount] = useState(0);
  const [finalFocusIdx, setFinalFocusIdx] = useState(0); // 0 play again | 1 hub | 2 lobby

  const spectrumCanvasRef = useRef(null);
  const lastPhaseRef = useRef('');
  const lastPageRef = useRef(-1);
  const lastTickKeyRef = useRef('');
  const lastSubCountRef = useRef(0);
  const revealPlayedKeyRef = useRef('');
  const drumrollPlayedKeyRef = useRef('');
  const finalPlayedRef = useRef(false);

  // Synced high-frequency clock for timers & drumroll reveal
  useEffect(() => {
    const id = setInterval(() => {
      setNowMs(Date.now() + clockOffsetMs);
    }, 50);
    return () => clearInterval(id);
  }, [clockOffsetMs]);

  // Duck BGM smoothly during gameplay so SFX & drumroll pop! Restore on unmount.
  useEffect(() => {
    if (phase === 'reveal') {
      const drumrolling = game?.revealAt && Date.now() + clockOffsetMs < game.revealAt;
      audioEngine.duckBgm(drumrolling ? 0.1 : 0.45, 0.25);
    } else if (phase === 'final') {
      audioEngine.duckBgm(0.55, 0.4);
    } else {
      audioEngine.duckBgm(0.3, 0.3);
    }
  }, [phase, game?.revealAt, clockOffsetMs]);

  useEffect(() => {
    return () => {
      audioEngine.duckBgm(1.0, 0.35);
    };
  }, []);

  // Phase transition SFX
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
      if (game?.revealAt && Date.now() + clockOffsetMs < game.revealAt && drumrollPlayedKeyRef.current !== phaseKey) {
        drumrollPlayedKeyRef.current = phaseKey;
        audioEngine.playSfx('drumroll', Math.max(0.8, (game.revealAt - (Date.now() + clockOffsetMs)) / 1000 - 0.08));
      }
    } else if (phase === 'final' && !finalPlayedRef.current) {
      finalPlayedRef.current = true;
      audioEngine.playSfx('finalFanfare');
    }
    if (phase !== 'final') {
      finalPlayedRef.current = false;
    }
  }, [phase, round, game?.revealAt, clockOffsetMs]);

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

  // Submission chime whenever a new player locks in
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

  // Countdown tick SFX
  const secLeft = game?.phaseEndsAt ? Math.max(0, Math.ceil((game.phaseEndsAt - nowMs) / 1000)) : 0;
  useEffect(() => {
    if (secLeft <= 0) return;
    const key = `${round}_${phase}_${secLeft}`;
    if (lastTickKeyRef.current === key) return;
    lastTickKeyRef.current = key;

    if (phase === 'countdown' && secLeft <= 3) {
      audioEngine.playSfx('countdownTick', secLeft);
    } else if (phase === 'show' && secLeft <= 6) {
      audioEngine.playSfx('showTick', secLeft);
    }
  }, [phase, round, secLeft]);

  // Reveal moment + staggered podium pops (left-to-right worst -> 1st place on RIGHT!)
  const isDrumrolling = phase === 'reveal' && game?.revealAt && nowMs < game.revealAt;
  useEffect(() => {
    if (phase !== 'reveal' || isDrumrolling) return;
    const key = `${round}_revealed`;
    if (revealPlayedKeyRef.current === key) return;
    revealPlayedKeyRef.current = key;

    audioEngine.duckBgm(0.42, 0.3);
    audioEngine.playSfx('revealTada');

    const total = roundResults.length;
    const timers = [];
    for (let i = 0; i < total; i++) {
      timers.push(
        setTimeout(() => {
          setRevealedCount(i + 1);
          if (i === total - 1) {
            audioEngine.playSfx('roundWin');
          } else {
            audioEngine.playSfx('podiumPop', i, total);
          }
        }, 300 + i * 260)
      );
    }
    return () => timers.forEach(clearTimeout);
  }, [phase, isDrumrolling, round, roundResults.length]);

  // All-possible-colours shimmering canvas animation during drumroll!
  useEffect(() => {
    if (!isDrumrolling) return;
    const canvas = spectrumCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let rafId = null;
    const start = performance.now();

    const draw = (tNow) => {
      const elapsed = (tNow - start) / 1000;
      const w = canvas.width;
      const h = canvas.height;
      const hueShift = (elapsed * 310) % 360;

      // Full sweeping multi-stop rainbow across X + lightness/saturation mosaic tiles
      const grad = ctx.createLinearGradient(0, 0, w, 0);
      for (let i = 0; i <= 8; i++) {
        const stopHue = (hueShift + i * 45) % 360;
        grad.addColorStop(i / 8, `hsl(${stopHue}, 92%, 56%)`);
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Vertical saturation/brightness sweep
      const vGrad = ctx.createLinearGradient(0, 0, 0, h);
      vGrad.addColorStop(0, 'rgba(255,255,255,0.42)');
      vGrad.addColorStop(0.5, 'rgba(255,255,255,0)');
      vGrad.addColorStop(1, 'rgba(0,0,0,0.42)');
      ctx.fillStyle = vGrad;
      ctx.fillRect(0, 0, w, h);

      // Dynamic sparkling swatch grid showing all possible tones
      const cols = 10;
      const rows = 4;
      const cw = w / cols;
      const ch = h / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const wave = Math.sin(elapsed * 11 + c * 0.9 + r * 1.4);
          if (wave > 0.35) {
            const tileHue = (hueShift * 1.4 + c * 36 + r * 70) % 360;
            const tileLight = 28 + ((r + Math.floor(elapsed * 8)) % 4) * 18;
            ctx.fillStyle = `hsla(${tileHue}, 95%, ${tileLight}%, 0.72)`;
            ctx.fillRect(c * cw + 3, r * ch + 3, cw - 6, ch - 6);
          }
        }
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [isDrumrolling]);

  // TV Remote / Keyboard controls for Instructions, Reveal Next Round, and Final Screen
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
  }, [phase, isDrumrolling, finalFocusIdx, hasController, onInstructionNav, onNextRound, onPlayAgain, onBackToHub, onBackToLobby]);

  const podiumOrder = useMemo(() => {
    // Strictly WORST on LEFT -> 1ST PLACE on RIGHT!
    return roundResults.slice().sort((a, b) => b.rank - a.rank);
  }, [roundResults]);

  const finalStandings = useMemo(() => {
    const arr = players
      .map((p) => {
        const stats = game?.totals?.[p.id] || { points: 0, avgAccuracy: 0, wins: 0, totalSubmitMs: Number.MAX_SAFE_INTEGER };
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

  const finalPodiumOrder = useMemo(() => {
    return finalStandings.slice().sort((a, b) => b.rank - a.rank);
  }, [finalStandings]);

  // --- PHASE 1: 3-Page Illustrated Instructions ---
  if (phase === 'instructions') {
    const slide = GUIDE_SLIDES[page] || GUIDE_SLIDES[0];
    return (
      <div className="cg-host">
        <header className="cg-topbar">
          <div className="cg-title-pill">
            <MascotFace ringColor="#000000" eyeColor="#000000" style={{ width: 28, height: 28 }} />
            <span>{lang === 'ko' ? '색깔 실화냐?!' : 'Hue Kidding Me?'}</span>
          </div>
          <div className="cg-step-pill">{t('colorGuideStep', { n: page + 1 })}</div>
          {hasController ? (
            <span />
          ) : (
            <button
              type="button"
              id="color-skip-btn"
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
            <div className="cg-guide-num">{slide.num}</div>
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
                id="color-guide-back-hub"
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
                  id="color-guide-prev-btn"
                  className="lobby-back-btn"
                  disabled={page === 0}
                  style={{ opacity: page === 0 ? 0.4 : 1 }}
                  onClick={() => onInstructionNav('prev')}
                >
                  ← {t('prevStep')}
                </button>
                <button
                  type="button"
                  id="color-guide-next-btn"
                  className="pill-btn cg-next-btn"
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

  // --- PHASE 2: 3-2-1 Countdown ---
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

  // --- PHASE 3: FULLSCREEN RANDOM COLOUR (6 seconds!) ---
  if (phase === 'show') {
    const durationMs = 6000;
    const remMs = Math.max(0, (game?.phaseEndsAt || nowMs) - nowMs);
    const pct = Math.max(0, Math.min(100, (remMs / durationMs) * 100));
    const displaySec = Math.min(6, Math.max(1, Math.ceil(remMs / 1000)));
    const targetHex = game?.targetColor?.hex || '#F5831F';

    return (
      <div
        id="color-fullscreen-show"
        className="cg-fullscreen-color"
        style={{ backgroundColor: targetHex }}
      >
        <div className="cg-show-pill">
          {t('roundLabel', { n: round, total: totalRounds })} • {t('memorizeColor')}
        </div>
        <div className="cg-show-timer-wrap">
          <span id="color-show-countdown" className="cg-show-timer-num">{displaySec}</span>
          <div className="cg-timer-bar-track">
            <div className="cg-timer-bar-fill" style={{ width: `${pct}%` }} />
          </div>
        </div>
      </div>
    );
  }

  // --- PHASE 4: Pick (Color Hidden on TV — Neutral Dark Studio!) ---
  if (phase === 'pick') {
    const durationMs = 30000;
    const remMs = Math.max(0, (game?.phaseEndsAt || nowMs) - nowMs);
    const pct = Math.max(0, Math.min(100, (remMs / durationMs) * 100));
    const displaySec = Math.max(0, Math.ceil(remMs / 1000));
    const urgentClass = displaySec <= 5 ? 'red' : displaySec <= 10 ? 'amber' : '';

    return (
      <div className="cg-host cg-host--studio">
        <header className="cg-pick-header">
          <span className="cg-pick-round-pill">{t('roundLabel', { n: round, total: totalRounds })}</span>
          <span id="color-submitted-progress" className="cg-pick-progress-pill">
            {t('submittedProgress', { count: submittedIds.length, total: players.length })}
          </span>
        </header>

        <section className="cg-pick-hero">
          <h1 className="cg-pick-title">{t('pickNowTitle')}</h1>
          <p className="cg-pick-sub">{t('pickNowSub')}</p>
          <div id="color-pick-timer" className={`cg-pick-timer-num ${urgentClass ? `cg-pick-timer-num--${urgentClass}` : ''}`}>
            {displaySec}
          </div>
          <div className="cg-pick-bar-wrap">
            <div
              className={`cg-pick-bar-fill ${urgentClass ? `cg-pick-bar-fill--${urgentClass}` : ''}`}
              style={{ width: `${pct}%` }}
            />
          </div>
        </section>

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
                  {done ? `✓ ${t('statusLockedIn')}` : t('statusPicking')}
                </span>
              </div>
            );
          })}
        </footer>
      </div>
    );
  }

  // --- PHASE 5: REVEAL (Drumroll -> Big Target Square + Right=1st Biggest Podium!) ---
  if (phase === 'reveal') {
    const targetHex = game?.targetColor?.hex || '#F5831F';
    const targetInk = getContrastInk(targetHex);
    const total = podiumOrder.length;
    const allShown = !isDrumrolling && revealedCount >= total;

    return (
      <div className="cg-host cg-reveal-screen">
        <header className="cg-reveal-header">
          <span className="cg-reveal-round-tag">{t('roundLabel', { n: round, total: totalRounds })}</span>
          <h1 id="color-reveal-headline" className="cg-reveal-title">{t('rightColorWas')}</h1>
        </header>

        {/* Big Upper Rectangle: All possible colors during drumroll -> locks to RIGHT colour! */}
        <div
          id="color-reveal-target-box"
          className={`cg-reveal-target-box ${!isDrumrolling ? 'cg-reveal-target-box--locked' : ''}`}
          style={!isDrumrolling ? { backgroundColor: targetHex, color: targetInk } : undefined}
        >
          {isDrumrolling ? (
            <>
              <canvas
                ref={spectrumCanvasRef}
                id="color-spectrum-canvas"
                className="cg-spectrum-canvas"
                width={960}
                height={260}
              />
              <span className="cg-drumroll-pill">{t('drumrollBanner')}</span>
            </>
          ) : (
            <div className={`cg-target-chip ${targetInk === '#000000' ? 'cg-target-chip--light' : ''}`}>
              <span>{t('targetColorTag')}</span>
              <span id="color-reveal-target-hex" className="cg-target-hex">{targetHex}</span>
            </div>
          )}
        </div>

        {/* Bottom Podium: WORST on LEFT -> 1ST PLACE on RIGHT (BIGGEST!) */}
        <section id="color-podium-area" className="cg-podium-area">
          {podiumOrder.map((item, idx) => {
            const pc = getPlayerColor(item.colorIndex);
            const ink = getContrastInk(item.submittedHex);
            const shown = !isDrumrolling && idx < revealedCount;
            const tSize = total <= 1 ? 1 : (total - item.rank) / (total - 1);
            const flexGrow = (0.76 + tSize * 0.84).toFixed(3);
            const heightPct = Math.round(52 + tSize * 48);
            const isWinner = item.rank === 1;

            return (
              <div
                key={item.playerId}
                data-rank={item.rank}
                data-player-id={item.playerId}
                style={{ flexGrow }}
                className={`cg-podium-col ${shown ? 'cg-podium-col--shown' : ''} ${isWinner ? 'cg-podium-col--winner' : ''}`}
              >
                <div className="cg-podium-swatch-wrap">
                  <div className="cg-podium-stack" style={{ height: `${heightPct}%` }}>
                    <div className="cg-podium-rank-row">
                      {isWinner && <CrownIcon style={{ width: 28, height: 22 }} />}
                      <span className={`cg-podium-rank-badge ${isWinner ? 'cg-podium-rank-badge--gold' : ''}`}>
                        #{item.rank}
                      </span>
                    </div>
                    <div
                      className={`cg-podium-swatch ${isWinner ? 'cg-podium-swatch--winner' : ''}`}
                      style={{
                        backgroundColor: item.submittedHex,
                        color: ink,
                      }}
                    >
                      <span className="cg-podium-acc">{item.accuracyPct.toFixed(1)}%</span>
                      <span className="cg-podium-pts">+{item.roundPoints} {t('ptsUnit')}</span>
                      {item.autoSubmitted && (
                        <span className="cg-podium-auto">{t('autoSubmittedTag')}</span>
                      )}
                    </div>
                  </div>
                </div>

                <div
                  className="cg-podium-player"
                  style={{
                    backgroundColor: pc ? pc.hex : '#FFFFFF',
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
          })}
        </section>

        <footer className="cg-reveal-footer">
          <span className="cg-reveal-waiting">
            {isDrumrolling
              ? ''
              : t('waitingLeaderNext', { name: crownPlayer?.nickname || 'Leader' })}
          </span>
          {!isDrumrolling && (
            <button
              type="button"
              id="color-next-round-btn"
              className="pill-btn cg-next-btn"
              style={{ opacity: allShown ? 1 : 0.72 }}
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

  // --- PHASE 6: Final 5-Round Champion Celebration ---
  const champ = finalStandings[0];
  const totalFinal = finalPodiumOrder.length;

  return (
    <div id="color-final-screen" className="cg-host cg-final-screen">
      <header className="cg-final-header">
        <span className="cg-final-badge">
          <CrownIcon style={{ width: 18, height: 14, verticalAlign: '-2px', marginRight: 6 }} />
          {t('finalChampionBadge')}
        </span>
        <h1 className="cg-final-title">{t('finalWinnerTitle', { name: champ?.nickname || 'Winner' })}</h1>
      </header>

      {/* Final Podium (1st place biggest on RIGHT!) */}
      <section className="cg-podium-area" style={{ flex: 1.35, paddingTop: 28 }}>
        {finalPodiumOrder.map((p) => {
          const pc = getPlayerColor(p.colorIndex);
          const bgHex = pc ? pc.hex : '#F5831F';
          const ink = getContrastInk(bgHex);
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

      {/* 5-Round Color History Strip */}
      <div className="cg-history-strip">
        {(game?.roundHistory || []).map((rh) => (
          <div key={rh.round} className="cg-history-chip">
            <span className="cg-history-dot" style={{ background: rh.targetHex }} />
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
              id="color-play-again-btn"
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
              id="color-back-hub-btn"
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
              id="color-back-lobby-btn"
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
