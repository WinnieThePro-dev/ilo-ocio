import React, { useEffect, useRef, useState } from 'react';
import { PLAYER_COLORS, getPlayerColor } from '../data/colors.js';
import { MascotFace, ColorSwatchSvg, CrownIcon } from '../components/MascotFace.jsx';
import { PlayerCursor, buildTeardropPath } from '../components/PlayerCursor.jsx';
import { ScribbleQRCode } from '../components/ScribbleQRCode.jsx';
import { audioEngine } from '../audio/audioEngine.js';

function smoothstep(v) {
  const x = Math.max(0, Math.min(1, v));
  return x * x * (3 - 2 * x);
}

// Force-field that keeps player cursors (including crown above & name pill below) from covering the QR code!
function pushOutsideQr(px, py, qrRect, vw, vh) {
  if (!qrRect || qrRect.width === 0 || qrRect.height === 0) return { px, py };
  const padX = 56;
  const padTop = 64;
  const padBottom = 64;
  const l = qrRect.left - padX;
  const r = qrRect.right + padX;
  const t = qrRect.top - padTop;
  const b = qrRect.bottom + padBottom;

  if (px <= l || px >= r || py <= t || py >= b) return { px, py };

  const candidates = [];
  if (l >= 24) candidates.push({ px: l, py, d: px - l });
  if (r <= vw - 24) candidates.push({ px: r, py, d: r - px });
  if (t >= 24) candidates.push({ px, py: t, d: py - t });
  if (b <= vh - 24) candidates.push({ px, py: b, d: b - py });
  if (candidates.length === 0) {
    return { px: Math.min(vw - 24, r), py };
  }
  candidates.sort((a, c) => a.d - c.d);
  return { px: candidates[0].px, py: candidates[0].py };
}

export function LobbyScreen({
  roomState,
  cursorTargetsRef,
  tappedMap,
  lastClickEvent,
  lang,
  t,
  onBack,
  onStartGame,
  onAssignColorFromHost,
  hasController = false,
}) {
  const [joinUrl, setJoinUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [tvFocus, setTvFocus] = useState('back'); // back | copy | testPhone | start

  const swatchRefs = useRef({});
  const swatchRectsRef = useRef({});
  const qrFrameRef = useRef(null);
  const qrRectRef = useRef(null);
  const cursorElsRef = useRef({});
  const domCacheRef = useRef({});
  const smoothedRef = useRef({});
  const startBtnRef = useRef(null);
  const backBtnRef = useRef(null);
  const lobbyIconRef = useRef(null);
  const playersRef = useRef([]);

  const roomCode = roomState?.code || '----';
  const players = roomState?.players || [];
  playersRef.current = players;
  const crownId = roomState?.crownPlayerId;
  const uncoloredPlayers = players.filter((p) => p.colorIndex === null || p.colorIndex === undefined);
  const allColored = players.length > 0 && uncoloredPlayers.length === 0;
  const canStart = players.length >= 2 && allColored;

  // Build real scannable join URL using detected LAN IP if running on localhost!
  useEffect(() => {
    if (!roomCode || roomCode === '----') return;
    let active = true;

    async function buildUrl() {
      let baseOrigin = window.location.origin;
      const host = window.location.hostname;
      if (host === 'localhost' || host === '127.0.0.1') {
        try {
          const res = await fetch('/api/info');
          const info = await res.json();
          if (info.localIps && info.localIps.length > 0 && window.location.port === String(info.port)) {
            baseOrigin = `${window.location.protocol}//${info.localIps[0]}:${info.port}`;
          }
        } catch {}
      }
      const url = `${baseOrigin}/play?room=${encodeURIComponent(roomCode)}`;
      if (active) setJoinUrl(url);
    }

    buildUrl();
    return () => {
      active = false;
    };
  }, [roomCode]);

  // Cache swatch & QR frame bounding rects on mount/resize so hit-testing & force-field NEVER thrash layout!
  useEffect(() => {
    const updateRects = () => {
      const map = {};
      for (const c of PLAYER_COLORS) {
        const el = swatchRefs.current[c.index];
        if (el) map[c.index] = el.getBoundingClientRect();
      }
      swatchRectsRef.current = map;
      qrRectRef.current = qrFrameRef.current ? qrFrameRef.current.getBoundingClientRect() : null;
    };
    updateRects();
    const timer1 = setTimeout(updateRects, 350);
    const timer2 = setTimeout(updateRects, 900);
    window.addEventListener('resize', updateRects);
    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
      window.removeEventListener('resize', updateRects);
    };
  }, [players.length, joinUrl]);

  // Silky 60-120fps requestAnimationFrame loop driving BOTH:
  // 1) Top-left mascot icon real-time beat-bounce synced to Social Lounge.mp3
  // 2) Live player cursors with dt-independent smoothing & true parametric beak morph
  useEffect(() => {
    let rafId = null;
    let lastTick = performance.now();

    const tick = (now) => {
      const dt = Math.min(0.05, Math.max(0.004, (now - lastTick) / 1000));
      lastTick = now;

      // Top-left Lobby icon dances smoothly on large drum beats of Social Lounge.mp3!
      if (lobbyIconRef.current) {
        const { pulse, direction } = audioEngine.sampleBeat(dt);
        const sc = 1 + 0.17 * pulse;
        const dy = -5.5 * pulse;
        const rot = direction * 7.5 * pulse;
        lobbyIconRef.current.style.transform = `translateY(${dy.toFixed(2)}px) scale(${sc.toFixed(3)}) rotate(${rot.toFixed(2)}deg)`;
      }

      const morphInAlpha = 1 - Math.exp(-20 * dt);
      const morphOutAlpha = 1 - Math.exp(-11 * dt);
      const rotAlpha = 1 - Math.exp(-22 * dt);

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const list = playersRef.current;
      const targets = cursorTargetsRef.current;
      const rects = swatchRectsRef.current;
      const hoveredIndices = new Set();

      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        const el = cursorElsRef.current[p.id];
        if (!el) continue;

        let dom = domCacheRef.current[p.id];
        if (!dom || dom.root !== el) {
          dom = {
            root: el,
            outerPath: el.querySelector('.cursor-outer-path'),
            whitePath: el.querySelector('.cursor-white-path'),
            rotator: el.querySelector('.cursor-morph-rotator'),
            eyes: el.querySelector('.cursor-tip-eyes'),
          };
          domCacheRef.current[p.id] = dom;
        }

        const target = targets[p.id] || {
          x: p.x ?? 0.5,
          y: p.y ?? 0.5,
          vx: 0,
          vy: 0,
          moving: false,
          transport: 'net',
          updatedAt: 0,
        };
        let cur = smoothedRef.current[p.id];
        if (!cur) {
          cur = { x: target.x, y: target.y, morph: 0, angle: 0, stopUntil: 0, lastE: -1 };
          smoothedRef.current[p.id] = cur;
        }

        // Transport-aware crisp tracking: P2P locks virtually instantly (~10ms); NET uses crisp
        // response plus tiny capped velocity lead (zero overshoot, zero rubber-band feel!)
        const isP2P = target.transport === 'p2p';
        const posAlpha = 1 - Math.exp((isP2P ? -95 : -54) * dt);
        const leadFrames = !isP2P && target.moving ? Math.min(1.0, Math.max(0, (now - (target.updatedAt || now)) / 16.67)) : 0;
        const targetX = Math.max(0.02, Math.min(0.98, target.x + (target.vx || 0) * leadFrames * 0.45));
        const targetY = Math.max(0.03, Math.min(0.97, target.y + (target.vy || 0) * leadFrames * 0.45));

        const dx = targetX - cur.x;
        const dy = targetY - cur.y;
        cur.x += dx * posAlpha;
        cur.y += dy * posAlpha;

        let px = cur.x * vw;
        let py = cur.y * vh;
        const pushed = pushOutsideQr(px, py, qrRectRef.current, vw, vh);
        if (pushed.px !== px || pushed.py !== py) {
          px = pushed.px;
          py = pushed.py;
          cur.x = px / vw;
          cur.y = py / vh;
        }
        el.style.transform = `translate3d(${px}px, ${py}px, 0)`;

        // Detect active movement with slight hysteresis hold so morph never flickers
        const vmag = Math.hypot(target.vx || 0, target.vy || 0);
        const stepDist = Math.hypot(dx, dy);
        const isMovingNow =
          (Boolean(target.moving) && now - (target.updatedAt || 0) < 150) ||
          vmag > 0.004 ||
          stepDist > 0.002;

        if (isMovingNow) {
          cur.stopUntil = now + 120;
          cur.morph += (1 - cur.morph) * morphInAlpha;
          const moveX = Math.abs(target.vx || 0) > 0.0005 ? target.vx : dx;
          const moveY = Math.abs(target.vy || 0) > 0.0005 ? target.vy : dy;
          if (Math.hypot(moveX, moveY) > 0.0007) {
            const travelDeg = (Math.atan2(moveY, moveX) * 180) / Math.PI;
            const desired = travelDeg + 90;
            const diff = ((desired - cur.angle + 540) % 360) - 180;
            cur.angle += diff * rotAlpha;
          }
        } else if (now > cur.stopUntil) {
          cur.morph += (0 - cur.morph) * morphOutAlpha;
        }

        // True liquid shape morph: beak physically sticks out & retracts (ZERO opacity cross-fade!)
        const m = Math.max(0, Math.min(1, cur.morph));
        const e = smoothstep(m);

        if (Math.abs(e - cur.lastE) > 0.003) {
          cur.lastE = e;
          if (dom.outerPath) dom.outerPath.setAttribute('d', buildTeardropPath(55, 44, e));
          if (dom.whitePath) dom.whitePath.setAttribute('d', buildTeardropPath(41, 38, e));
          if (dom.eyes) {
            const eyeScale = Math.max(0, Math.min(1, (e - 0.18) / 0.82));
            dom.eyes.style.transform = `translateY(${(14 * (1 - eyeScale)).toFixed(2)}px) scale(${eyeScale.toFixed(3)})`;
          }
        }
        if (dom.rotator) {
          dom.rotator.style.transform = `rotate(${cur.angle.toFixed(1)}deg)`;
        }

        // Check cached swatch hover directly on DOM class (zero React re-render!)
        for (const c of PLAYER_COLORS) {
          const r = rects[c.index];
          if (r && px >= r.left - 8 && px <= r.right + 8 && py >= r.top - 8 && py <= r.bottom + 8) {
            hoveredIndices.add(c.index);
          }
        }
      }

      for (const c of PLAYER_COLORS) {
        const el = swatchRefs.current[c.index];
        if (!el) continue;
        if (hoveredIndices.has(c.index) && !el.classList.contains('color-swatch-btn--chosen')) {
          el.classList.add('color-swatch-btn--hovered');
        } else {
          el.classList.remove('color-swatch-btn--hovered');
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Hit-test remote phone trackpad taps/clicks (guarded against stale clicks across remounts!)
  const mountedAtRef = useRef(Date.now());
  const consumedClickTsRef = useRef(lastClickEvent?.ts || 0);
  useEffect(() => {
    if (!lastClickEvent) return;
    if (lastClickEvent.ts <= consumedClickTsRef.current || lastClickEvent.ts < mountedAtRef.current) return;
    consumedClickTsRef.current = lastClickEvent.ts;
    const { playerId, x, y } = lastClickEvent;
    const cx = x * window.innerWidth;
    const cy = y * window.innerHeight;

    for (const c of PLAYER_COLORS) {
      const el = swatchRefs.current[c.index];
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (cx >= r.left - 10 && cx <= r.right + 10 && cy >= r.top - 10 && cy <= r.bottom + 10) {
        onAssignColorFromHost(playerId, c.index);
        return;
      }
    }

    if (playerId === crownId && backBtnRef.current) {
      const r = backBtnRef.current.getBoundingClientRect();
      if (cx >= r.left - 8 && cx <= r.right + 8 && cy >= r.top - 8 && cy <= r.bottom + 8) {
        audioEngine.playSfx('click');
        onBack();
        return;
      }
    }

    if (playerId === crownId && startBtnRef.current) {
      const r = startBtnRef.current.getBoundingClientRect();
      if (cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom) {
        onStartGame();
      }
    }
  }, [lastClickEvent]);

  const handleCopyLink = async () => {
    if (hasController) return;
    try {
      await navigator.clipboard.writeText(joinUrl || `${window.location.origin}/play?room=${roomCode}`);
      setCopied(true);
      audioEngine.playSfx('click');
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  };

  const handleOpenTestPhone = () => {
    if (hasController) return;
    audioEngine.playSfx('click');
    const url = `${window.location.origin}/play?room=${encodeURIComponent(roomCode)}`;
    window.open(url, `ilo_ocio_phone_${Date.now()}`, 'width=410,height=780,menubar=no,toolbar=no');
  };

  // TV Remote / Arrow-key navigation (disabled once main phone controller joins!)
  useEffect(() => {
    if (hasController) return;
    const onKey = (e) => {
      const k = e.key;
      const move = (next) => {
        if (next !== tvFocus) {
          setTvFocus(next);
          audioEngine.playSfx('hover');
        }
      };

      if (k === 'Escape' || k === 'Backspace') {
        e.preventDefault();
        audioEngine.playSfx('click');
        onBack();
      } else if (k === 'ArrowDown' || k === 's' || k === 'S') {
        e.preventDefault();
        if (tvFocus === 'back') move('copy');
        else if ((tvFocus === 'copy' || tvFocus === 'testPhone') && canStart) move('start');
      } else if (k === 'ArrowUp' || k === 'w' || k === 'W') {
        e.preventDefault();
        if (tvFocus === 'start') move('copy');
        else if (tvFocus === 'copy' || tvFocus === 'testPhone') move('back');
      } else if (k === 'ArrowRight' || k === 'd' || k === 'D') {
        e.preventDefault();
        if (tvFocus === 'copy') move('testPhone');
        else if (tvFocus === 'testPhone' && canStart) move('start');
        else if (tvFocus === 'back') move('copy');
      } else if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
        e.preventDefault();
        if (tvFocus === 'start') move('testPhone');
        else if (tvFocus === 'testPhone') move('copy');
        else if (tvFocus === 'copy') move('back');
      } else if (k === 'Enter' || k === ' ') {
        e.preventDefault();
        if (tvFocus === 'back') {
          audioEngine.playSfx('click');
          onBack();
        } else if (tvFocus === 'copy') {
          handleCopyLink();
        } else if (tvFocus === 'testPhone') {
          handleOpenTestPhone();
        } else if (tvFocus === 'start' && canStart) {
          onStartGame();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tvFocus, canStart, joinUrl, roomCode, hasController]);

  return (
    <div className={`lobby-screen ${hasController ? 'host-locked' : ''}`}>
      {/* Top Header */}
      <header className="lobby-header">
        <div className="lobby-header-left">
          <button
            ref={backBtnRef}
            type="button"
            id="lobby-back-btn"
            className={`lobby-back-btn ${!hasController && tvFocus === 'back' ? 'tv-focused' : ''}`}
            onMouseEnter={() => { if (!hasController) setTvFocus('back'); }}
            onClick={() => {
              if (hasController) return;
              audioEngine.playSfx('click');
              onBack();
            }}
          >
            ← {t('back')}
          </button>
          <h1 className="lobby-title-badge">
            <span
              ref={lobbyIconRef}
              className="lobby-beat-icon"
              style={{ display: 'inline-flex', width: 42, height: 42, transformOrigin: 'center center' }}
            >
              <MascotFace ringColor="#000000" eyeColor="#000000" style={{ width: 42, height: 42 }} />
            </span>
            {t('lobbyTitle')}
          </h1>
        </div>
        <div className="lobby-count-pill">
          {t('playersJoined')}: {players.length} / 8
        </div>
      </header>

      {/* Main Two-Column Grid: BIG SCRIBBLE QR LEFT | 12 COLOR CHOICES RIGHT */}
      <section className="lobby-main">
        {/* Left: Hand-drawn Scribble QR Code */}
        <div className="qr-panel">
          <div className="qr-heading">{t('scanTitle')}</div>
          <p className="qr-sub">{t('scanSub')}</p>

          <div ref={qrFrameRef} className="qr-frame">
            {joinUrl ? (
              <ScribbleQRCode value={joinUrl} alt={`QR code to join room ${roomCode}`} />
            ) : (
              <MascotFace ringColor="#000000" eyeColor="#000000" style={{ width: 88, height: 88 }} />
            )}
          </div>

          <div className="room-code-bar">
            <span className="room-code-label">{t('roomCode')}</span>
            <span className="room-code-value">{roomCode}</span>
          </div>

          <div className="qr-helper-row">
            <button
              type="button"
              className={`qr-mini-btn ${!hasController && tvFocus === 'copy' ? 'tv-focused' : ''}`}
              disabled={hasController}
              onMouseEnter={() => { if (!hasController) setTvFocus('copy'); }}
              onClick={handleCopyLink}
            >
              {copied ? t('linkCopied') : t('copyLink')}
            </button>
            <button
              type="button"
              id="open-test-phone-btn"
              className={`qr-mini-btn ${!hasController && tvFocus === 'testPhone' ? 'tv-focused' : ''}`}
              disabled={hasController}
              onMouseEnter={() => { if (!hasController) setTvFocus('testPhone'); }}
              onClick={handleOpenTestPhone}
            >
              {t('openTestPhone')}
            </button>
          </div>
        </div>

        {/* Right: 12 Color Choices (EXACT PDF 3 × 4 grid: no eyes when unchosen, thick ring + exact eyes when chosen!) */}
        <div className="colors-panel">
          <div className="colors-header">
            <div className="colors-title">{t('colorsTitle')}</div>
            <p className="colors-sub">{t('colorsSub')}</p>
          </div>

          <div className="color-grid">
            {PLAYER_COLORS.map((color) => {
              const owner = players.find((p) => p.colorIndex === color.index);
              const isChosen = Boolean(owner);

              return (
                <button
                  key={color.id}
                  ref={(el) => (swatchRefs.current[color.index] = el)}
                  type="button"
                  id={`color-swatch-${color.index}`}
                  aria-label={`${lang === 'ko' ? color.ko : color.en}${isChosen ? ` (${t('taken')})` : ''}`}
                  className={`color-swatch-btn ${isChosen ? 'color-swatch-btn--chosen' : ''}`}
                  onClick={() => {
                    if (hasController) return;
                    const uncolored = players.find((p) => p.colorIndex === null);
                    if (owner) {
                      audioEngine.playSfx('colorTaken');
                    } else if (uncolored) {
                      onAssignColorFromHost(uncolored.id, color.index);
                    } else {
                      audioEngine.playSfx('hover');
                    }
                  }}
                >
                  <ColorSwatchSvg color={color} chosen={isChosen} />
                  {owner && (
                    <span className="color-swatch-badge" title={owner.nickname}>
                      {owner.number}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Bottom Roster Strip + Start Game Button */}
      <footer className="lobby-footer">
        <div className="roster-strip">
          {players.length === 0 ? (
            <span className="roster-empty">{t('waitingPlayers')}</span>
          ) : (
            players.map((p) => {
              const c = getPlayerColor(p.colorIndex);
              const isCrown = p.id === crownId;
              const needsColor = p.colorIndex === null || p.colorIndex === undefined;
              const isOffline = p.connected === false;
              return (
                <div
                  key={p.id}
                  className={`player-chip ${needsColor ? 'player-chip--needs-color' : ''} ${isOffline ? 'player-chip--reconnecting' : ''}`}
                >
                  <span
                    className="player-chip-num"
                    style={{
                      background: c ? c.hex : '#FFFFFF',
                      color: c ? c.text : '#000000',
                    }}
                  >
                    {p.number}
                  </span>
                  <span>{p.nickname}</span>
                  {isOffline && (
                    <span className="player-chip-status player-chip-status--offline">
                      {t('reconnectingSeat')}
                    </span>
                  )}
                  {!isOffline && needsColor && (
                    <span className="player-chip-status">{t('pickColorBadge')}</span>
                  )}
                  {isCrown && <CrownIcon style={{ width: 22, height: 17 }} />}
                </div>
              );
            })
          )}
        </div>

        <div className="lobby-start-wrap">
          <span className={`lobby-start-hint ${players.length >= 2 && !allColored ? 'lobby-start-hint--warn' : ''}`}>
            {players.length < 2
              ? t('needMorePlayers')
              : !allColored
              ? t('needAllColors', { count: uncoloredPlayers.length })
              : t('readyToStart')}
          </span>
          <button
            ref={startBtnRef}
            type="button"
            id="lobby-start-game-btn"
            className={`pill-btn lobby-start-btn ${!hasController && tvFocus === 'start' && canStart ? 'tv-focused' : ''}`}
            disabled={!canStart}
            onMouseEnter={() => { if (!hasController && canStart) setTvFocus('start'); }}
            onClick={() => {
              if (hasController) return;
              onStartGame();
            }}
          >
            {t('startGame')} →
          </button>
        </div>
      </footer>

      {/* Live zero-lag GPU-composited Player Cursors! */}
      <div className="cursors-layer" aria-hidden="true">
        {players.map((p) => (
          <div
            key={p.id}
            style={{ opacity: p.connected === false ? 0.35 : 1, transition: 'opacity 0.25s ease' }}
          >
            <PlayerCursor
              ref={(el) => {
                if (el) cursorElsRef.current[p.id] = el;
                else delete cursorElsRef.current[p.id];
              }}
              player={p}
              isCrown={p.id === crownId}
              tappedAt={tappedMap[p.id]}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
