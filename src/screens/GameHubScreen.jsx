import React, { useEffect, useRef, useState } from 'react';
import { GAME_CATEGORIES, GAMES_BY_CATEGORY } from '../games/catalog.js';
import { getPlayerColor } from '../data/colors.js';
import { CrownIcon, MascotFace } from '../components/MascotFace.jsx';
import { PlayerCursor, buildTeardropPath } from '../components/PlayerCursor.jsx';
import { audioEngine } from '../audio/audioEngine.js';

function smoothstep(v) {
  const x = Math.max(0, Math.min(1, v));
  return x * x * (3 - 2 * x);
}

export function GameHubScreen({
  roomState,
  cursorTargetsRef,
  tappedMap,
  lastClickEvent,
  lang,
  t,
  onBackToLobby,
  onToggleRandom,
  onSelectCategory,
  onLaunchGame,
  hasController = false,
}) {
  const [tvFocus, setTvFocus] = useState('game-color'); // back | randomToggle | playRandom | cat-<id> | game-color
  const iconRef = useRef(null);
  const backBtnRef = useRef(null);
  const randomBtnRef = useRef(null);
  const playRandomBtnRef = useRef(null);
  const catBtnRefs = useRef({});
  const gameBtnRefs = useRef({});
  const cursorElsRef = useRef({});
  const domCacheRef = useRef({});
  const smoothedRef = useRef({});
  const playersRef = useRef([]);

  const players = roomState?.players || [];
  playersRef.current = players;
  const crownId = roomState?.crownPlayerId;
  const crownPlayer = players.find((p) => p.id === crownId);
  const allRandomMode = Boolean(roomState?.allRandomMode);
  const selectedCategory = roomState?.selectedCategory || 'precision';
  const activeCatObj = GAME_CATEGORIES.find((c) => c.id === selectedCategory) || GAME_CATEGORIES[0];

  // Zero-lag RAF loop for top-left beat icon + GPU-composited player cursors
  useEffect(() => {
    let rafId = null;
    let lastTick = performance.now();

    const tick = (now) => {
      const dt = Math.min(0.05, Math.max(0.004, (now - lastTick) / 1000));
      lastTick = now;

      if (iconRef.current) {
        const { pulse, direction } = audioEngine.sampleBeat(dt);
        const sc = 1 + 0.16 * pulse;
        const dy = -5 * pulse;
        const rot = direction * 7 * pulse;
        iconRef.current.style.transform = `translateY(${dy.toFixed(2)}px) scale(${sc.toFixed(3)}) rotate(${rot.toFixed(2)}deg)`;
      }

      const morphInAlpha = 1 - Math.exp(-20 * dt);
      const morphOutAlpha = 1 - Math.exp(-11 * dt);
      const rotAlpha = 1 - Math.exp(-22 * dt);
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const list = playersRef.current;
      const targets = cursorTargetsRef.current;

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

        const isP2P = target.transport === 'p2p';
        const posAlpha = 1 - Math.exp((isP2P ? -95 : -54) * dt);
        const leadFrames = !isP2P && target.moving ? Math.min(1.0, Math.max(0, (now - (target.updatedAt || now)) / 16.67)) : 0;
        const targetX = Math.max(0.02, Math.min(0.98, target.x + (target.vx || 0) * leadFrames * 0.45));
        const targetY = Math.max(0.03, Math.min(0.97, target.y + (target.vy || 0) * leadFrames * 0.45));

        const dx = targetX - cur.x;
        const dy = targetY - cur.y;
        cur.x += dx * posAlpha;
        cur.y += dy * posAlpha;
        el.style.transform = `translate3d(${cur.x * vw}px, ${cur.y * vh}px, 0)`;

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
            const desired = (Math.atan2(moveY, moveX) * 180) / Math.PI + 90;
            const diff = ((desired - cur.angle + 540) % 360) - 180;
            cur.angle += diff * rotAlpha;
          }
        } else if (now > cur.stopUntil) {
          cur.morph += (0 - cur.morph) * morphOutAlpha;
        }

        const e = smoothstep(Math.max(0, Math.min(1, cur.morph)));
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
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Crown-only phone cursor click hit-testing (guarded against stale clicks across remounts!)
  const mountedAtRef = useRef(Date.now());
  const consumedClickTsRef = useRef(lastClickEvent?.ts || 0);
  useEffect(() => {
    if (!lastClickEvent) return;
    if (lastClickEvent.ts <= consumedClickTsRef.current || lastClickEvent.ts < mountedAtRef.current) return;
    consumedClickTsRef.current = lastClickEvent.ts;
    const { playerId, x, y } = lastClickEvent;
    if (playerId !== crownId) {
      audioEngine.playSfx('hover');
      return;
    }
    const cx = x * window.innerWidth;
    const cy = y * window.innerHeight;
    const hit = (el) => {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return cx >= r.left - 4 && cx <= r.right + 4 && cy >= r.top - 4 && cy <= r.bottom + 4;
    };

    if (hit(backBtnRef.current)) {
      audioEngine.playSfx('click');
      onBackToLobby();
      return;
    }
    if (hit(randomBtnRef.current)) {
      audioEngine.playSfx('toggle', !allRandomMode);
      onToggleRandom();
      return;
    }
    if (allRandomMode && hit(playRandomBtnRef.current)) {
      audioEngine.playSfx('randomSpin');
      onLaunchGame('random');
      return;
    }
    for (const cat of GAME_CATEGORIES) {
      if (hit(catBtnRefs.current[cat.id])) {
        audioEngine.playSfx('click');
        onSelectCategory(cat.id);
        return;
      }
    }
    const activeGamesList = GAMES_BY_CATEGORY[selectedCategory] || [];
    const activePlayable = activeGamesList.filter((g) => g.playable);
    if (activePlayable.length > 0) {
      for (const pg of activePlayable) {
        if (hit(gameBtnRefs.current[pg.id])) {
          audioEngine.playSfx('startPress');
          onLaunchGame(pg.id);
          return;
        }
      }
    }
  }, [lastClickEvent]);

  // TV Remote / Arrow-key navigation
  useEffect(() => {
    const activeGamesList = GAMES_BY_CATEGORY[selectedCategory] || [];
    const activePlayable = activeGamesList.filter((g) => g.playable);
    const firstPlayableFocus = activePlayable[0] ? `game-${activePlayable[0].id}` : null;

    const onKey = (e) => {
      const k = e.key;
      const move = (next) => {
        if (next && next !== tvFocus) {
          setTvFocus(next);
          audioEngine.playSfx('hover');
        }
      };

      const catIdx = GAME_CATEGORIES.findIndex((c) => `cat-${c.id}` === tvFocus);
      const gameIdx = activePlayable.findIndex((g) => `game-${g.id}` === tvFocus);

      if (k === 'Escape' || k === 'Backspace') {
        e.preventDefault();
        audioEngine.playSfx('click');
        onBackToLobby();
      } else if (k === 'ArrowRight' || k === 'd' || k === 'D') {
        e.preventDefault();
        if (tvFocus === 'back') move('randomToggle');
        else if (tvFocus === 'randomToggle') move(allRandomMode ? 'playRandom' : firstPlayableFocus);
        else if (catIdx !== -1 && firstPlayableFocus) move(firstPlayableFocus);
        else if (gameIdx !== -1 && gameIdx < activePlayable.length - 1) {
          move(`game-${activePlayable[gameIdx + 1].id}`);
        }
      } else if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
        e.preventDefault();
        if (tvFocus === 'playRandom') move('randomToggle');
        else if (tvFocus === 'randomToggle') move('back');
        else if (gameIdx > 0) move(`game-${activePlayable[gameIdx - 1].id}`);
        else if (gameIdx === 0) move(`cat-${selectedCategory}`);
      } else if (k === 'ArrowDown' || k === 's' || k === 'S') {
        e.preventDefault();
        if (tvFocus === 'back') move(`cat-${selectedCategory}`);
        else if (tvFocus === 'randomToggle' || tvFocus === 'playRandom') {
          move(firstPlayableFocus || `cat-${selectedCategory}`);
        } else if (catIdx !== -1 && catIdx < GAME_CATEGORIES.length - 1) {
          const nextCat = GAME_CATEGORIES[catIdx + 1];
          move(`cat-${nextCat.id}`);
          onSelectCategory(nextCat.id);
        }
      } else if (k === 'ArrowUp' || k === 'w' || k === 'W') {
        e.preventDefault();
        if (catIdx > 0) {
          const prevCat = GAME_CATEGORIES[catIdx - 1];
          move(`cat-${prevCat.id}`);
          onSelectCategory(prevCat.id);
        } else if (catIdx === 0) {
          move('back');
        } else if (gameIdx !== -1) {
          move('randomToggle');
        }
      } else if (k === 'Enter' || k === ' ') {
        e.preventDefault();
        if (tvFocus === 'back') {
          audioEngine.playSfx('click');
          onBackToLobby();
        } else if (tvFocus === 'randomToggle') {
          audioEngine.playSfx('toggle', !allRandomMode);
          onToggleRandom();
        } else if (tvFocus === 'playRandom' && allRandomMode) {
          audioEngine.playSfx('randomSpin');
          onLaunchGame('random');
        } else if (catIdx !== -1) {
          audioEngine.playSfx('click');
          onSelectCategory(GAME_CATEGORIES[catIdx].id);
        } else if (gameIdx !== -1) {
          audioEngine.playSfx('startPress');
          onLaunchGame(activePlayable[gameIdx].id);
        }
      }
    };
    if (hasController) return;
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tvFocus, allRandomMode, selectedCategory, hasController]);

  return (
    <div className={`hub-screen ${hasController ? 'host-locked' : ''}`}>
      {/* Top Bar: Back | Title | All Random Mode Toggle | Squad */}
      <header className="hub-header">
        <div className="hub-header-left">
          <button
            ref={backBtnRef}
            type="button"
            id="hub-back-btn"
            className={`lobby-back-btn ${!hasController && tvFocus === 'back' ? 'tv-focused' : ''}`}
            onMouseEnter={() => { if (!hasController) setTvFocus('back'); }}
            onClick={() => {
              if (hasController) return;
              audioEngine.playSfx('click');
              onBackToLobby();
            }}
          >
            ← {t('hubBackLobby')}
          </button>
          <h1 className="hub-title-badge">
            <span
              ref={iconRef}
              style={{ display: 'inline-flex', width: 40, height: 40, transformOrigin: 'center center' }}
            >
              <MascotFace ringColor="#000000" eyeColor="#000000" style={{ width: 40, height: 40 }} />
            </span>
            {t('hubTitle')}
          </h1>
        </div>

        <div className="hub-random-bar">
          <button
            ref={randomBtnRef}
            type="button"
            id="hub-random-toggle"
            aria-pressed={allRandomMode}
            className={`hub-random-toggle ${allRandomMode ? 'hub-random-toggle--on' : ''} ${!hasController && tvFocus === 'randomToggle' ? 'tv-focused' : ''}`}
            onMouseEnter={() => { if (!hasController) setTvFocus('randomToggle'); }}
            onClick={() => {
              if (hasController) return;
              audioEngine.playSfx('toggle', !allRandomMode);
              onToggleRandom();
            }}
          >
            <span>{t('allRandomMode')}</span>
            <span className={`hub-toggle-switch ${allRandomMode ? 'hub-toggle-switch--on' : ''}`}>
              <span className="hub-toggle-knob" />
            </span>
          </button>

          {allRandomMode && (
            <button
              ref={playRandomBtnRef}
              type="button"
              id="hub-play-random-btn"
              className={`pill-btn hub-play-random-btn ${!hasController && tvFocus === 'playRandom' ? 'tv-focused' : ''}`}
              onMouseEnter={() => { if (!hasController) setTvFocus('playRandom'); }}
              onClick={() => {
                if (hasController) return;
                audioEngine.playSfx('randomSpin');
                onLaunchGame('random');
              }}
            >
              {t('playRandomBtn')}
            </button>
          )}
        </div>

        <div className="hub-squad-mini">
          {players.map((p) => {
            const c = getPlayerColor(p.colorIndex);
            return (
              <div
                key={p.id}
                className={`hub-mini-chip ${p.connected === false ? 'hub-mini-chip--offline' : ''}`}
                style={{ background: c ? c.hex : '#FFFFFF', color: c ? c.text : '#000000' }}
                title={p.nickname}
              >
                {p.id === crownId && <CrownIcon className="hub-mini-crown" />}
                {p.number}
              </div>
            );
          })}
        </div>
      </header>

      {/* Main 2-Column Stage */}
      <section className="hub-main">
        {/* Left Game Categories */}
        <aside className="hub-rail" aria-label={t('gameTypesLabel')}>
          <div className="hub-rail-label">{t('gameTypesLabel')}</div>
          {GAME_CATEGORIES.map((cat) => {
            const active = selectedCategory === cat.id;
            const catPlayableCount = (GAMES_BY_CATEGORY[cat.id] || []).filter((g) => g.playable).length;
            return (
              <button
                key={cat.id}
                ref={(el) => (catBtnRefs.current[cat.id] = el)}
                type="button"
                id={`hub-cat-${cat.id}`}
                style={{ '--cat-accent': cat.accent }}
                className={`hub-cat-btn ${active ? 'hub-cat-btn--active' : ''} ${!cat.playable ? 'hub-cat-btn--soon' : ''} ${!hasController && tvFocus === `cat-${cat.id}` ? 'tv-focused' : ''}`}
                onMouseEnter={() => { if (!hasController) setTvFocus(`cat-${cat.id}`); }}
                onClick={() => {
                  if (hasController) return;
                  audioEngine.playSfx('click');
                  onSelectCategory(cat.id);
                }}
              >
                <div>
                  <div className="hub-cat-title">{lang === 'ko' ? cat.ko : cat.en}</div>
                  <div className="hub-cat-sub">{lang === 'ko' ? cat.en : cat.ko}</div>
                </div>
                <span className={`hub-cat-pill ${cat.playable ? '' : 'hub-cat-pill--soon'}`}>
                  {cat.playable ? t('playableCount', { n: catPlayableCount }) : t('soonTag')}
                </span>
              </button>
            );
          })}
        </aside>

        {/* Right Games Stage */}
        <div className="hub-stage">
          <div className="hub-stage-head">
            <h2 className="hub-stage-title">
              <span>{lang === 'ko' ? activeCatObj.ko : activeCatObj.en}</span>
              <span className="hub-stage-ko">{lang === 'ko' ? activeCatObj.en : activeCatObj.ko}</span>
            </h2>
            {activeCatObj.playable && (
              <p className="hub-stage-desc">
                {lang === 'ko' ? activeCatObj.descKo : activeCatObj.descEn}
              </p>
            )}
          </div>

          {GAMES_BY_CATEGORY[selectedCategory] ? (
            <div className="hub-games-grid">
              {GAMES_BY_CATEGORY[selectedCategory].map((game) => {
                if (game.playable) {
                  const isShape = game.id === 'shape';
                  const isAngle = game.id === 'angle';
                  const isBeat = game.id === 'beat';
                  const isTime = game.id === 'time';
                  const focusKey = `game-${game.id}`;
                  const modClass = isShape
                    ? 'hub-game-card--shape'
                    : isAngle
                    ? 'hub-game-card--angle'
                    : isBeat
                    ? 'hub-game-card--beat'
                    : isTime
                    ? 'hub-game-card--time'
                    : '';

                  return (
                    <button
                      key={game.id}
                      ref={(el) => (gameBtnRefs.current[game.id] = el)}
                      type="button"
                      id={`hub-game-${game.id}`}
                      className={`hub-game-card hub-game-card--playable ${modClass} ${!hasController && tvFocus === focusKey ? 'tv-focused' : ''}`}
                      onMouseEnter={() => { if (!hasController) setTvFocus(focusKey); }}
                      onClick={() => {
                        if (hasController) return;
                        audioEngine.playSfx('startPress');
                        onLaunchGame(game.id);
                      }}
                    >
                      <div>
                        {isShape ? (
                          <div className="hub-game-shape-preview" aria-hidden="true">
                            <svg width="20" height="20" viewBox="-100 -100 200 200">
                              <polygon points="0,-88 86,68 -86,68" fill="#7AC79B" stroke="#000" strokeWidth="16" strokeLinejoin="round" />
                            </svg>
                            <svg width="20" height="20" viewBox="-100 -100 200 200">
                              <polygon points="0,-90 22,-28 88,-28 34,12 54,78 0,38 -54,78 -34,12 -88,-28 -22,-28" fill="#F5831F" stroke="#000" strokeWidth="14" strokeLinejoin="round" />
                            </svg>
                            <svg width="20" height="20" viewBox="-100 -100 200 200">
                              <circle cx="0" cy="0" r="76" fill="#EF477A" stroke="#000" strokeWidth="16" />
                            </svg>
                          </div>
                        ) : isAngle ? (
                          <div className="hub-game-angle-preview" aria-hidden="true">
                            <svg width="100%" height="26" viewBox="0 0 180 26">
                              <path d="M 80 22 L 106 22 A 26 26 0 0 0 98 3 Z" fill="rgba(245,131,31,0.34)" />
                              <line x1="80" y1="22" x2="148" y2="22" stroke="#0F172A" strokeWidth="3.5" strokeLinecap="round" />
                              <line x1="80" y1="22" x2="124" y2="4" stroke="#EF477A" strokeWidth="4" strokeLinecap="round" />
                              <circle cx="124" cy="4" r="3.2" fill="#EF477A" stroke="#000" strokeWidth="1.5" />
                              <circle cx="80" cy="22" r="3.5" fill="#FFFFFF" stroke="#000" strokeWidth="2" />
                            </svg>
                          </div>
                        ) : isBeat ? (
                          <div className="hub-game-wave-preview" aria-hidden="true">
                            {[24, 58, 92, 65, 32, 85, 96, 40, 22, 74, 88, 72, 34, 62, 95, 48, 26, 78, 86, 36, 20, 64].map((h, idx) => (
                              <span
                                key={idx}
                                style={{
                                  flex: 1,
                                  height: `${h}%`,
                                  borderRadius: 99,
                                  background: idx % 3 === 0 ? '#FFC82C' : '#EF477A',
                                }}
                              />
                            ))}
                          </div>
                        ) : isTime ? (
                          <div className="hub-game-time-preview" aria-hidden="true">
                            <span>00.000</span>
                            <span style={{ color: '#FFC82C' }}>→</span>
                            <span>??.???s</span>
                          </div>
                        ) : (
                          <div className="hub-game-spectrum" aria-hidden="true" />
                        )}
                        <div className="hub-game-top">
                          <span className="hub-sense-tag">
                            {lang === 'ko' ? game.koSense : game.enSense}
                          </span>
                          <span className="hub-rounds-tag">
                            {t('roundsTag', { n: game.rounds })}
                          </span>
                        </div>
                        <div className="hub-game-name">
                          {lang === 'ko' ? game.koName : game.enName}
                        </div>
                        <p className="hub-game-desc">
                          {lang === 'ko' ? game.koDesc : game.enDesc}
                        </p>
                      </div>

                      <div className="hub-game-cta-row">
                        <span className="hub-game-sub-alt">
                          {lang === 'ko' ? game.enName : game.koName}
                        </span>
                        <span className="hub-play-badge">{t('playGameBtn')} →</span>
                      </div>
                    </button>
                  );
                }

                return (
                  <div
                    key={game.id}
                    id={`hub-game-${game.id}`}
                    className="hub-game-card hub-game-card--locked"
                    aria-disabled="true"
                  >
                    <div className="hub-game-locked-bg">
                      <span className="hub-sense-tag">
                        {lang === 'ko' ? game.koSense : game.enSense}
                      </span>
                      <div className="hub-game-name">
                        {lang === 'ko' ? game.koName : game.enName}
                      </div>
                      <span className="hub-game-sub-alt">
                        {lang === 'ko' ? game.enName : game.koName}
                      </span>
                    </div>
                    <div className="hub-coming-soon-center">
                      <span className="hub-coming-soon-pill">{t('comingSoon')}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="hub-category-soon">
              <span className="hub-category-soon-badge">{t('comingSoon')}</span>
              <p className="hub-category-soon-sub">{t('comingSoonCategorySub')}</p>
            </div>
          )}
        </div>
      </section>

      <footer className="hub-footer">
        <div className="hub-leader-hint">
          <CrownIcon style={{ width: 20, height: 15 }} />
          <span>{t('leaderPicksHint', { name: crownPlayer?.nickname || 'Leader' })}</span>
        </div>
      </footer>

      {/* Live player cursors */}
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
