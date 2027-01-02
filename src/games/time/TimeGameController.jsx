import React, { useEffect, useRef, useState } from 'react';
import { formatSecondsSigned, formatStopwatch, sanitizeTimeGuessMs } from './timeMath.js';
import { CrownIcon } from '../../components/MascotFace.jsx';
import { audioEngine } from '../../audio/audioEngine.js';

export function TimeGameController({
  socket,
  roomState,
  joinedPlayer,
  isCrown,
  clockOffsetMs = 0,
  t,
}) {
  const game = roomState?.game;
  const phase = game?.phase || 'instructions';
  const round = game?.round || 1;
  const totalRounds = game?.totalRounds || 2;
  const players = roomState?.players || [];
  const crownPlayer = players.find((p) => p.id === roomState?.crownPlayerId);
  const submittedIds = game?.submittedIds || [];

  const [nowMs, setNowMs] = useState(() => Date.now() + clockOffsetMs);
  const [inputStr, setInputStr] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const lastRoundKeyRef = useRef('');
  const draftValRef = useRef('');
  draftValRef.current = inputStr;

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now() + clockOffsetMs), 60);
    return () => clearInterval(id);
  }, [clockOffsetMs]);

  useEffect(() => {
    const key = `${roomState?.code}_time_${round}_${phase}`;
    if (phase === 'countdown' || phase === 'run') {
      if (lastRoundKeyRef.current !== `${roomState?.code}_time_${round}_reset`) {
        lastRoundKeyRef.current = `${roomState?.code}_time_${round}_reset`;
        setInputStr('');
        setSubmitted(false);
      }
    } else if (phase === 'pick' && lastRoundKeyRef.current !== key) {
      lastRoundKeyRef.current = key;
      setInputStr('');
      setSubmitted(submittedIds.includes(joinedPlayer?.id));
    }
  }, [phase, round, roomState?.code, submittedIds, joinedPlayer?.id]);

  // Keep live draft synced in case the 25s timer expires before player taps Submit
  const pushDraft = (nextStr) => {
    const ms = sanitizeTimeGuessMs(nextStr);
    if (ms !== null && socket && !submitted) {
      socket.emit('time:draft', { guessMs: ms });
    }
  };

  const applyKey = (k) => {
    if (phase !== 'pick' || submitted) return;
    audioEngine.playSfx('click');
    audioEngine.vibrate(8);

    setInputStr((prev) => {
      let next = prev;
      if (k === 'CLEAR') {
        next = '';
      } else if (k === 'DEL') {
        next = prev.slice(0, -1);
      } else if (k === '.') {
        if (prev.includes('.')) return prev;
        next = prev === '' ? '0.' : `${prev}.`;
      } else if (/^\d$/.test(k)) {
        if (prev.includes('.')) {
          const [, dec] = prev.split('.');
          if (dec.length >= 3) return prev;
          next = `${prev}${k}`;
        } else {
          if (prev.length >= 2) return prev;
          next = prev === '0' ? k : `${prev}${k}`;
        }
      }
      if (next !== prev) pushDraft(next);
      return next;
    });
  };

  const submitGuess = () => {
    if (phase !== 'pick' || submitted || !socket) return;
    const ms = sanitizeTimeGuessMs(draftValRef.current);
    if (ms === null) return;
    audioEngine.playSfx('startPress');
    audioEngine.vibrate(18);
    setSubmitted(true);
    socket.emit('time:submit', { guessMs: ms }, (res) => {
      if (!res?.ok) setSubmitted(false);
    });
  };

  // Support laptop/USB/phone hardware keyboard entry during guessing!
  useEffect(() => {
    if (phase !== 'pick' || submitted) return;
    const onKey = (e) => {
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        applyKey(e.key);
      } else if (e.key === '.') {
        e.preventDefault();
        applyKey('.');
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        applyKey('DEL');
      } else if (e.key === 'Escape') {
        e.preventDefault();
        applyKey('CLEAR');
      } else if (e.key === 'Enter') {
        e.preventDefault();
        submitGuess();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, submitted, socket]);

  // --- Phase 1: Instructions ---
  if (phase === 'instructions') {
    const page = game?.instructionPage || 0;
    const slides = [
      { title: t('timeGuide1Title'), body: t('timeGuide1Body'), img: '/images/guide-time-1.png' },
      { title: t('timeGuide2Title'), body: t('timeGuide2Body'), img: '/images/guide-time-2.png' },
      { title: t('timeGuide3Title'), body: t('timeGuide3Body'), img: '/images/guide-time-3.png' },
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
                    socket?.emit('time:instruction-nav', { action: 'prev' });
                  }}
                >
                  ← {t('prevStep')}
                </button>
                <button
                  type="button"
                  id="ctrl-guide-next"
                  className="cg-ctrl-action-btn cg-ctrl-action-btn--primary"
                  style={{ background: '#7AC79B', color: '#000000' }}
                  onClick={() => {
                    audioEngine.playSfx('slideFlip');
                    audioEngine.vibrate(14);
                    socket?.emit('time:instruction-nav', { action: 'next' });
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
                  socket?.emit('time:instruction-nav', { action: 'skip' });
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

  // --- Phase 2 & 3: Countdown / Run ---
  if (phase === 'countdown' || phase === 'run') {
    const remSec = game?.phaseEndsAt ? Math.max(1, Math.ceil((game.phaseEndsAt - nowMs) / 1000)) : 3;
    return (
      <div className="cg-ctrl">
        <div className="cg-ctrl-card">
          <span className="cg-ctrl-round">{t('roundLabel', { n: round, total: totalRounds })}</span>
          {phase === 'countdown' ? (
            <div className="cg-ctrl-big-num" style={{ color: '#7AC79B' }}>
              {Math.min(3, remSec)}
            </div>
          ) : (
            <div className="cg-ctrl-card-title" style={{ fontSize: '1.55rem' }}>{t('lookAtTvTitle')}</div>
          )}
          <p className="cg-ctrl-card-sub">{t('timeWatchSub')}</p>
        </div>
      </div>
    );
  }

  // --- Phase 4: Custom Tactile Numeric Keypad (25s) ---
  if (phase === 'pick') {
    const remSec = game?.phaseEndsAt ? Math.max(0, Math.ceil((game.phaseEndsAt - nowMs) / 1000)) : 25;
    const isLocked = submitted || submittedIds.includes(joinedPlayer?.id);

    if (isLocked) {
      return (
        <div className="cg-ctrl">
          <div className="cg-ctrl-card" id="ctrl-time-locked-secret">
            <span className="cg-ctrl-round">{t('roundLabel', { n: round, total: totalRounds })}</span>
            <div className="cg-ctrl-card-title">✓ {t('colorLockedTitle')}</div>
            <p className="cg-ctrl-card-sub">{t('timeLockedSecret')}</p>
            <p className="cg-ctrl-card-sub" style={{ marginTop: 4 }}>
              {t('waitingOthersPick', { count: submittedIds.length, total: players.length })}
            </p>
          </div>
        </div>
      );
    }

    const canSubmit = sanitizeTimeGuessMs(inputStr) !== null;
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'DEL'];

    return (
      <div className="cg-ctrl" style={{ gap: 10 }}>
        <div className="cg-ctrl-row">
          <span className="cg-ctrl-round">{round}/{totalRounds}</span>
          <span className="sg-ctrl-tip">{t('timeInputHint')}</span>
          <span className="cg-ctrl-timer">{remSec}s</span>
        </div>

        <div className="tg-ctrl-display" id="ctrl-time-readout">
          <span className="tg-ctrl-value">{inputStr || '0.00'}</span>
          <span className="tg-ctrl-unit">s</span>
        </div>

        <div className="tg-keypad">
          {keys.map((k) => (
            <button
              key={k}
              type="button"
              id={k === '.' ? 'ctrl-time-key-dot' : k === 'DEL' ? 'ctrl-time-key-del' : `ctrl-time-key-${k}`}
              className={`tg-key ${k === '.' ? 'tg-key--accent' : k === 'DEL' ? 'tg-key--del' : ''}`}
              onClick={() => applyKey(k)}
            >
              {k === 'DEL' ? '⌫' : k}
            </button>
          ))}
        </div>

        <div className="cg-ctrl-btn-row" style={{ width: '100%' }}>
          <button
            type="button"
            id="ctrl-time-clear"
            className="cg-ctrl-action-btn"
            style={{ flex: 0.4 }}
            onClick={() => applyKey('CLEAR')}
          >
            {t('timeClearBtn')}
          </button>
          <button
            type="button"
            id="ctrl-time-submit"
            className="cg-ctrl-action-btn cg-ctrl-action-btn--primary"
            style={{ flex: 0.6, background: '#7AC79B', color: '#000000', opacity: canSubmit ? 1 : 0.45 }}
            disabled={!canSubmit}
            onClick={submitGuess}
          >
            {t('submitTime')}
          </button>
        </div>
      </div>
    );
  }

  // --- Phase 5: Reveal ---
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
                {t('youPlacedLabel', { rank: myRes?.rank || 1 })} • {Number(myRes?.accuracyPct || 0).toFixed(1)}%
              </div>
              <div className="cg-ctrl-card-title">
                {myRes?.guessMs !== null && myRes?.guessMs !== undefined
                  ? `${formatStopwatch(myRes.guessMs)}s (${formatSecondsSigned(myRes.diffMs)})`
                  : t('timeNoGuess')}
              </div>
              <div className="cg-ctrl-card-sub">
                +{myRes?.roundPoints || 0} {t('ptsUnit')} • {t('exactTimeWas')}: {formatStopwatch(game?.targetMs || 0)}s
              </div>

              {isCrown ? (
                <button
                  type="button"
                  id="ctrl-time-next-round"
                  className="cg-ctrl-action-btn cg-ctrl-action-btn--primary"
                  style={{ width: '100%', background: '#7AC79B', color: '#000000', marginTop: 8 }}
                  onClick={() => {
                    audioEngine.playSfx('click');
                    audioEngine.vibrate(18);
                    socket?.emit('time:next-round');
                  }}
                >
                  {round < totalRounds
                    ? `${t('nextRoundBtn', { n: round + 1, total: totalRounds })} →`
                    : `${t('seeFinalBtn')} →`}
                </button>
              ) : (
                <p className="cg-ctrl-card-sub" style={{ marginTop: 8 }}>
                  {t('waitingLeaderNext', { name: crownPlayer?.nickname || 'Leader' })}
                </p>
              )}
            </>
          )}
        </div>
      </div>
    );
  }

  // --- Phase 6: Final 2-Round Champion ---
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
              id="ctrl-time-play-again"
              className="cg-ctrl-action-btn cg-ctrl-action-btn--primary"
              style={{ background: '#7AC79B', color: '#000000' }}
              onClick={() => {
                audioEngine.playSfx('startPress');
                socket?.emit('time:play-again');
              }}
            >
              {t('playAgainBtn')}
            </button>
            <div className="cg-ctrl-btn-row">
              <button
                type="button"
                id="ctrl-time-back-hub"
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
                id="ctrl-time-back-lobby"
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
