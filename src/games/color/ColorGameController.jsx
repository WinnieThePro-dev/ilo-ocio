import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  clamp,
  getContrastInk,
  hsvToRgb,
  rgbToHex,
  rgbToHsv,
} from './colorMath.js';
import { CrownIcon } from '../../components/MascotFace.jsx';
import { audioEngine } from '../../audio/audioEngine.js';

export function ColorGameController({
  socket,
  roomState,
  joinedPlayer,
  isCrown,
  initialSubmission = null,
  initialDraft = null,
  clockOffsetMs = 0,
  t,
  lang,
}) {
  const game = roomState?.game;
  const phase = game?.phase || 'instructions';
  const round = game?.round || 1;
  const totalRounds = game?.totalRounds || 5;
  const players = roomState?.players || [];
  const crownPlayer = players.find((p) => p.id === roomState?.crownPlayerId);

  const [mode, setMode] = useState('palette'); // palette | rgb
  const [hsv, setHsv] = useState(() => ({ h: 0, s: 0, v: 55 }));
  const [submittedHex, setSubmittedHex] = useState(null);
  const [draggingSv, setDraggingSv] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now() + clockOffsetMs);
  const [nextEnabled, setNextEnabled] = useState(false);

  const svCanvasRef = useRef(null);
  const svWrapRef = useRef(null);
  const hueTrackRef = useRef(null);
  const lastDraftAtRef = useRef(0);
  const lastRoundKeyRef = useRef('');
  const lastTickSecRef = useRef(-1);
  const draggingSvRef = useRef(false);
  const draggingHueRef = useRef(false);
  const hsvRef = useRef(hsv);
  hsvRef.current = hsv;

  // High-frequency synced timer tick
  useEffect(() => {
    const id = setInterval(() => {
      setNowMs(Date.now() + clockOffsetMs);
    }, 100);
    return () => clearInterval(id);
  }, [clockOffsetMs]);

  // Reset picker state on each new round (restore draft/submission on auto-reconnect!)
  useEffect(() => {
    const key = `${roomState?.code}_${round}_${phase}`;
    if (phase === 'countdown' || phase === 'show') {
      if (lastRoundKeyRef.current !== `${roomState?.code}_${round}_reset`) {
        lastRoundKeyRef.current = `${roomState?.code}_${round}_reset`;
        setSubmittedHex(null);
        setHsv({ h: 0, s: 0, v: 55 });
        setMode('palette');
        setNextEnabled(false);
      }
    } else if (phase === 'pick') {
      const alreadyInServer = game?.submittedIds?.includes(joinedPlayer?.id);
      if (alreadyInServer && initialSubmission && !submittedHex) {
        setSubmittedHex(initialSubmission.hex);
      } else if (!alreadyInServer && initialDraft && key !== lastRoundKeyRef.current) {
        lastRoundKeyRef.current = key;
        setHsv({
          h: clamp(initialDraft.h, 0, 360),
          s: clamp(initialDraft.s, 0, 100),
          v: clamp(initialDraft.v, 0, 100),
        });
      }
    }
  }, [phase, round, roomState?.code, joinedPlayer?.id, initialSubmission, initialDraft]);

  // Keep Next Round button gently gated for 1.2s after reveal so nobody double-taps past podium
  useEffect(() => {
    if (phase !== 'reveal' || !game?.revealAt) {
      setNextEnabled(false);
      return;
    }
    const msUntilEnable = Math.max(0, game.revealAt + 1200 - (Date.now() + clockOffsetMs));
    const timer = setTimeout(() => setNextEnabled(true), msUntilEnable);
    return () => clearTimeout(timer);
  }, [phase, game?.revealAt, clockOffsetMs]);

  const rgb = useMemo(() => hsvToRgb(hsv.h, hsv.s, hsv.v), [hsv.h, hsv.s, hsv.v]);
  const hex = useMemo(() => rgbToHex(rgb.r, rgb.g, rgb.b), [rgb.r, rgb.g, rgb.b]);
  const contrastInk = useMemo(() => getContrastInk(hex), [hex]);

  // Subtle haptic countdown pulses on phone
  const secLeft = game?.phaseEndsAt ? Math.max(0, Math.ceil((game.phaseEndsAt - nowMs) / 1000)) : 0;
  useEffect(() => {
    if ((phase === 'countdown' || phase === 'show' || (phase === 'pick' && secLeft <= 5)) && secLeft > 0) {
      const key = `${phase}_${secLeft}`;
      if (lastTickSecRef.current !== key) {
        lastTickSecRef.current = key;
        if (!submittedHex) {
          audioEngine.vibrate(phase === 'pick' ? 14 : 8);
        }
      }
    }
  }, [phase, secLeft, submittedHex]);

  // Render crisp 2D HSV Saturation × Brightness canvas for current hue
  useEffect(() => {
    if (phase !== 'pick' || submittedHex || mode !== 'palette') return;
    const canvas = svCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    if (!w || !h) return;

    ctx.clearRect(0, 0, w, h);
    // Base pure hue fill
    const pure = hsvToRgb(hsv.h, 100, 100);
    ctx.fillStyle = `rgb(${pure.r}, ${pure.g}, ${pure.b})`;
    ctx.fillRect(0, 0, w, h);

    // Horizontal white -> transparent (Saturation)
    const satGrad = ctx.createLinearGradient(0, 0, w, 0);
    satGrad.addColorStop(0, 'rgba(255,255,255,1)');
    satGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = satGrad;
    ctx.fillRect(0, 0, w, h);

    // Vertical transparent -> black (Value / Brightness)
    const valGrad = ctx.createLinearGradient(0, 0, 0, h);
    valGrad.addColorStop(0, 'rgba(0,0,0,0)');
    valGrad.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.fillStyle = valGrad;
    ctx.fillRect(0, 0, w, h);
  }, [phase, submittedHex, mode, hsv.h]);

  const sendDraft = (nextHsv, force = false) => {
    if (!socket || phase !== 'pick' || submittedHex) return;
    const now = performance.now();
    if (!force && now - lastDraftAtRef.current < 320) return;
    lastDraftAtRef.current = now;
    socket.emit('color:draft', nextHsv);
  };

  const updateHsv = (next, forceDraft = false) => {
    const clean = {
      h: Math.round(clamp(next.h, 0, 360) * 10) / 10,
      s: Math.round(clamp(next.s, 0, 100) * 10) / 10,
      v: Math.round(clamp(next.v, 0, 100) * 10) / 10,
    };
    hsvRef.current = clean;
    setHsv(clean);
    sendDraft(clean, forceDraft);
  };

  const pickSvAt = (clientX, clientY, forceDraft = false) => {
    const el = svWrapRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const s = clamp(((clientX - r.left) / r.width) * 100, 0, 100);
    const v = clamp((1 - (clientY - r.top) / r.height) * 100, 0, 100);
    updateHsv({ h: hsvRef.current.h, s, v }, forceDraft);
  };

  const pickHueAt = (clientX, forceDraft = false) => {
    const el = hueTrackRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const h = clamp(((clientX - r.left) / r.width) * 360, 0, 360);
    // UX polish: if user drags Hue while neutral gray (s=0), bump saturation so color pops!
    const nextS = hsvRef.current.s < 2 ? 65 : hsvRef.current.s;
    updateHsv({ h, s: nextS, v: hsvRef.current.v }, forceDraft);
  };

  const updateRgbChannel = (channel, value) => {
    const nextRgb = { ...rgb, [channel]: Math.round(clamp(value, 0, 255)) };
    const nextHsv = rgbToHsv(nextRgb.r, nextRgb.g, nextRgb.b);
    updateHsv(nextHsv, true);
  };

  const handleSubmitColor = () => {
    if (!socket || submittedHex) return;
    audioEngine.unlock();
    audioEngine.playSfx('pickerLockIn');
    audioEngine.vibrate([16, 26, 40]);
    const payload = { ...hsvRef.current };
    setSubmittedHex(hex);
    socket.emit('color:submit', payload, (res) => {
      if (res?.ok && res.hex) {
        setSubmittedHex(res.hex);
      } else if (res && !res.ok) {
        setSubmittedHex(null);
      }
    });
  };

  // --- Phase 1: Instructions ---
  if (phase === 'instructions') {
    const page = game?.instructionPage || 0;
    const slides = [
      { title: t('colorGuide1Title'), body: t('colorGuide1Body'), img: '/images/guide-color-1.png' },
      { title: t('colorGuide2Title'), body: t('colorGuide2Body'), img: '/images/guide-color-2.png' },
      { title: t('colorGuide3Title'), body: t('colorGuide3Body'), img: '/images/guide-color-3.png' },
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
                    socket?.emit('color:instruction-nav', { action: 'prev' });
                  }}
                >
                  ← {t('prevStep')}
                </button>
                <button
                  type="button"
                  id="ctrl-guide-next"
                  className="cg-ctrl-action-btn cg-ctrl-action-btn--primary"
                  onClick={() => {
                    audioEngine.playSfx('slideFlip');
                    audioEngine.vibrate(14);
                    socket?.emit('color:instruction-nav', { action: 'next' });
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
                  socket?.emit('color:instruction-nav', { action: 'skip' });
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

  // --- Phase 2 & 3: Countdown / Show (Look at the Big Screen!) ---
  if (phase === 'countdown' || phase === 'show') {
    return (
      <div className="cg-ctrl">
        <div className="cg-ctrl-card">
          <span className="cg-ctrl-round">{t('roundLabel', { n: round, total: totalRounds })}</span>
          <div className="cg-ctrl-big-num">{secLeft > 0 ? secLeft : 1}</div>
          <div className="cg-ctrl-card-title">
            {phase === 'countdown' ? t('getReady') : t('lookAtTvTitle')}
          </div>
          <p className="cg-ctrl-card-sub">{t('lookAtTvSub')}</p>
        </div>
      </div>
    );
  }

  // --- Phase 4: Pick (Ultra-detailed HSV Palette + Fine RGB!) ---
  if (phase === 'pick') {
    const serverLocked = Boolean(submittedHex || game?.submittedIds?.includes(joinedPlayer?.id));
    if (serverLocked) {
      return (
        <div className="cg-ctrl">
          <div className="cg-ctrl-row">
            <span className="cg-ctrl-round">{t('roundLabel', { n: round, total: totalRounds })}</span>
            <span className={`cg-ctrl-timer ${secLeft <= 5 ? 'cg-ctrl-timer--red' : secLeft <= 10 ? 'cg-ctrl-timer--amber' : ''}`}>
              {secLeft}s
            </span>
          </div>
          <div className="cg-ctrl-card" id="ctrl-color-locked-secret">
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
            <div className="cg-ctrl-card-title">{t('colorLockedSecret')}</div>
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

    const pureHueHex = (() => {
      const p = hsvToRgb(hsv.h, 100, 100);
      return rgbToHex(p.r, p.g, p.b);
    })();

    return (
      <div className="cg-ctrl">
        {/* Top Row: Round | Mode Switch | Timer */}
        <div className="cg-ctrl-row">
          <span className="cg-ctrl-round">{round}/{totalRounds}</span>

          <div className="cg-mode-tabs">
            <button
              type="button"
              id="ctrl-tab-palette"
              className={`cg-mode-tab ${mode === 'palette' ? 'cg-mode-tab--active' : ''}`}
              onClick={() => {
                audioEngine.playSfx('hover');
                setMode('palette');
              }}
            >
              {t('paletteTab')}
            </button>
            <button
              type="button"
              id="ctrl-tab-rgb"
              className={`cg-mode-tab ${mode === 'rgb' ? 'cg-mode-tab--active' : ''}`}
              onClick={() => {
                audioEngine.playSfx('hover');
                setMode('rgb');
              }}
            >
              {t('fineRgbTab')}
            </button>
          </div>

          <span
            id="ctrl-color-timer"
            className={`cg-ctrl-timer ${secLeft <= 5 ? 'cg-ctrl-timer--red' : secLeft <= 10 ? 'cg-ctrl-timer--amber' : ''}`}
          >
            {secLeft}s
          </span>
        </div>

        {/* Live Color Preview Bar */}
        <div
          id="ctrl-color-preview"
          className="cg-ctrl-preview"
          style={{ background: hex, color: contrastInk }}
        >
          <span className="cg-ctrl-preview-hex">{hex}</span>
          <span className="cg-ctrl-preview-vals">
            H:{Math.round(hsv.h)}° S:{Math.round(hsv.s)}% B:{Math.round(hsv.v)}%
            <br />
            R:{rgb.r} G:{rgb.g} B:{rgb.b}
          </span>
        </div>

        {mode === 'palette' ? (
          <>
            {/* 2D Saturation × Brightness Canvas with magnified loupe */}
            <div
              ref={svWrapRef}
              id="color-sv-canvas-wrap"
              className="cg-sv-wrap"
              onPointerDown={(e) => {
                e.preventDefault();
                audioEngine.unlock();
                try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch {}
                draggingSvRef.current = true;
                setDraggingSv(true);
                pickSvAt(e.clientX, e.clientY, false);
              }}
              onPointerMove={(e) => {
                if (!draggingSvRef.current) return;
                e.preventDefault();
                pickSvAt(e.clientX, e.clientY, false);
              }}
              onPointerUp={(e) => {
                if (!draggingSvRef.current) return;
                draggingSvRef.current = false;
                setDraggingSv(false);
                pickSvAt(e.clientX, e.clientY, true);
              }}
              onPointerCancel={() => {
                draggingSvRef.current = false;
                setDraggingSv(false);
                sendDraft(hsvRef.current, true);
              }}
            >
              <canvas
                ref={svCanvasRef}
                id="color-sv-canvas"
                className="cg-sv-canvas"
                width={320}
                height={260}
              />
              <div
                className="cg-sv-crosshair"
                style={{
                  left: `${hsv.s}%`,
                  top: `${100 - hsv.v}%`,
                  background: hex,
                }}
              />
              {draggingSv && (
                <div
                  className="cg-sv-loupe"
                  style={{
                    left: `${hsv.s}%`,
                    top: `${100 - hsv.v}%`,
                    background: hex,
                  }}
                />
              )}
            </div>

            {/* 360° Precision Hue Slider */}
            <div className="cg-hue-wrap">
              <div className="cg-hue-label">
                <span>{t('hueLabel')}</span>
                <span>{Math.round(hsv.h)}°</span>
              </div>
              <div
                ref={hueTrackRef}
                id="color-hue-slider"
                className="cg-hue-track"
                onPointerDown={(e) => {
                  e.preventDefault();
                  audioEngine.unlock();
                  try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch {}
                  draggingHueRef.current = true;
                  pickHueAt(e.clientX, false);
                }}
                onPointerMove={(e) => {
                  if (!draggingHueRef.current) return;
                  e.preventDefault();
                  pickHueAt(e.clientX, false);
                }}
                onPointerUp={(e) => {
                  if (!draggingHueRef.current) return;
                  draggingHueRef.current = false;
                  pickHueAt(e.clientX, true);
                }}
                onPointerCancel={() => {
                  draggingHueRef.current = false;
                  sendDraft(hsvRef.current, true);
                }}
              >
                <div
                  className="cg-hue-thumb"
                  style={{
                    left: `${(hsv.h / 360) * 100}%`,
                    background: pureHueHex,
                  }}
                />
              </div>
            </div>
          </>
        ) : (
          /* Fine RGB Mode: 0–255 sliders + surgical -1 / +1 buttons */
          <div className="cg-rgb-panel">
            {[
              { key: 'r', label: 'RED (R)', bg: `linear-gradient(90deg, rgb(0,${rgb.g},${rgb.b}), rgb(255,${rgb.g},${rgb.b}))` },
              { key: 'g', label: 'GREEN (G)', bg: `linear-gradient(90deg, rgb(${rgb.r},0,${rgb.b}), rgb(${rgb.r},255,${rgb.b}))` },
              { key: 'b', label: 'BLUE (B)', bg: `linear-gradient(90deg, rgb(${rgb.r},${rgb.g},0), rgb(${rgb.r},${rgb.g},255))` },
            ].map((ch) => (
              <div key={ch.key} className="cg-rgb-row">
                <div className="cg-rgb-head">
                  <span>{ch.label}</span>
                  <span>{rgb[ch.key]} / 255</span>
                </div>
                <div className="cg-rgb-controls">
                  <button
                    type="button"
                    className="cg-nudge-btn"
                    onClick={() => updateRgbChannel(ch.key, rgb[ch.key] - 1)}
                  >
                    −1
                  </button>
                  <input
                    type="range"
                    id={`ctrl-rgb-${ch.key}`}
                    min={0}
                    max={255}
                    value={rgb[ch.key]}
                    className="cg-rgb-range"
                    style={{ background: ch.bg }}
                    onChange={(e) => updateRgbChannel(ch.key, Number(e.target.value))}
                  />
                  <button
                    type="button"
                    className="cg-nudge-btn"
                    onClick={() => updateRgbChannel(ch.key, rgb[ch.key] + 1)}
                  >
                    +1
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <button
          type="button"
          id="ctrl-color-submit"
          className="cg-ctrl-submit-btn"
          onClick={handleSubmitColor}
        >
          {t('submitColor')} ✓
        </button>
      </div>
    );
  }

  // --- Phase 5: Reveal (Drumroll -> Personal Result + Crown Next Round!) ---
  if (phase === 'reveal') {
    const isDrumrolling = game?.revealAt && nowMs < game.revealAt;
    const myRes = game?.roundResults?.find((r) => r.playerId === joinedPlayer?.id);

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
              <div className="cg-ctrl-compare">
                <div className="cg-ctrl-compare-box">
                  <div className="cg-ctrl-compare-swatch" style={{ background: game?.targetColor?.hex || '#888' }} />
                  <span className="cg-ctrl-compare-label">{t('targetColorTag')}</span>
                </div>
                <div className="cg-ctrl-compare-box">
                  <div className="cg-ctrl-compare-swatch" style={{ background: myRes?.submittedHex || '#888' }} />
                  <span className="cg-ctrl-compare-label">{t('yourPickLabel')}</span>
                </div>
              </div>
              <div className="cg-ctrl-card-title">
                +{myRes?.roundPoints || 0} {t('ptsUnit')}
              </div>

              {isCrown ? (
                <button
                  type="button"
                  id="ctrl-next-round"
                  className="cg-ctrl-action-btn cg-ctrl-action-btn--primary"
                  style={{ width: '100%', marginTop: 4 }}
                  disabled={!nextEnabled}
                  onClick={() => {
                    audioEngine.playSfx('click');
                    audioEngine.vibrate(18);
                    socket?.emit('color:next-round');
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
            </>
          )}
        </div>
      </div>
    );
  }

  // --- Phase 6: Final 5-Round Champion ---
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
              id="ctrl-play-again"
              className="cg-ctrl-action-btn cg-ctrl-action-btn--primary"
              onClick={() => {
                audioEngine.playSfx('startPress');
                socket?.emit('color:play-again');
              }}
            >
              {t('playAgainBtn')}
            </button>
            <div className="cg-ctrl-btn-row">
              <button
                type="button"
                id="ctrl-back-hub"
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
                id="ctrl-back-lobby"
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
