import React, { useEffect, useState } from 'react';
import { MainLogoIntro } from '../components/MainLogoIntro.jsx';
import { MascotFace } from '../components/MascotFace.jsx';
import { SettingsModal } from '../components/SettingsModal.jsx';
import { AboutModal } from '../components/AboutModal.jsx';
import { audioEngine } from '../audio/audioEngine.js';

export function HomeScreen({
  entered,
  onEnter,
  onStart,
  prefs,
  onUpdatePrefs,
  t,
  hasController = false,
  crownName = '',
}) {
  const [leavingGate, setLeavingGate] = useState(false);
  const [introActive, setIntroActive] = useState(entered);
  const [replayKey, setReplayKey] = useState(0);
  const [buttonsReady, setButtonsReady] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [tvFocus, setTvFocus] = useState('start'); // start | about | settings | replay | lang

  // Play the assembly fresh & let the orchestral fanfare land before starting Party Lobby.mp3!
  useEffect(() => {
    if (entered) {
      setIntroActive(true);
      setButtonsReady(false);
      const bgmTimer = setTimeout(() => {
        audioEngine.startBgm('home');
      }, 2560);
      return () => clearTimeout(bgmTimer);
    }
  }, [entered, replayKey]);

  const handleEnter = () => {
    if (leavingGate) return;
    audioEngine.unlock();
    audioEngine.playSfx('click');
    setLeavingGate(true);
    setTimeout(() => {
      onEnter();
      setIntroActive(true);
    }, 280);
  };

  // Allow Enter / Space / Arrow keys / Remote to pass the Tap-to-Play gate!
  useEffect(() => {
    if (entered || hasController) return;
    const onKey = (e) => {
      if (
        e.key === 'Enter' ||
        e.key === ' ' ||
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown' ||
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight'
      ) {
        e.preventDefault();
        handleEnter();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [entered, leavingGate, hasController]);

  const handleAssembled = () => {
    setButtonsReady(true);
    setTvFocus('start');
    audioEngine.playSfx('btnPop', 0);
    setTimeout(() => audioEngine.playSfx('btnPop', 1), 90);
    setTimeout(() => audioEngine.playSfx('btnPop', 2), 160);
  };

  const handleReplayIntro = () => {
    if (hasController) return;
    audioEngine.stopBgm({ fade: 0.15 });
    audioEngine.playSfx('click');
    setButtonsReady(false);
    setReplayKey((k) => k + 1);
  };

  const quickToggleLang = () => {
    if (hasController) return;
    const next = prefs.lang === 'en' ? 'ko' : 'en';
    onUpdatePrefs({ lang: next });
    audioEngine.playSfx('toggle', true);
  };

  // TV Remote / Arrow-Key navigation (disabled once main phone controller joins!)
  useEffect(() => {
    if (!entered || !buttonsReady || settingsOpen || aboutOpen || hasController) return;

    const onKey = (e) => {
      const k = e.key;
      const moveFocus = (next) => {
        if (next !== tvFocus) {
          setTvFocus(next);
          audioEngine.playSfx('hover');
        }
      };

      if (k === 'ArrowDown' || k === 's' || k === 'S') {
        e.preventDefault();
        if (tvFocus === 'replay') moveFocus('start');
        else if (tvFocus === 'lang') moveFocus('start');
        else if (tvFocus === 'start') moveFocus('about');
      } else if (k === 'ArrowUp' || k === 'w' || k === 'W') {
        e.preventDefault();
        if (tvFocus === 'about' || tvFocus === 'settings') moveFocus('start');
        else if (tvFocus === 'start') moveFocus('replay');
      } else if (k === 'ArrowRight' || k === 'd' || k === 'D') {
        e.preventDefault();
        if (tvFocus === 'about') moveFocus('settings');
        else if (tvFocus === 'replay') moveFocus('lang');
      } else if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
        e.preventDefault();
        if (tvFocus === 'settings') moveFocus('about');
        else if (tvFocus === 'lang') moveFocus('replay');
      } else if (k === 'Enter' || k === ' ') {
        e.preventDefault();
        if (tvFocus === 'start') {
          audioEngine.playSfx('startPress');
          onStart();
        } else if (tvFocus === 'about') {
          audioEngine.playSfx('modalOpen');
          setAboutOpen(true);
        } else if (tvFocus === 'settings') {
          audioEngine.playSfx('modalOpen');
          setSettingsOpen(true);
        } else if (tvFocus === 'replay') {
          handleReplayIntro();
        } else if (tvFocus === 'lang') {
          quickToggleLang();
        }
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [entered, buttonsReady, settingsOpen, aboutOpen, tvFocus, prefs.lang, hasController]);

  return (
    <>
      {/* Sleek black Tap-to-Play gate to unlock Web Audio reliably */}
      {!entered && (
        <div
          id="enter-gate"
          className={`enter-gate ${leavingGate ? 'enter-gate--leaving' : ''}`}
          role="button"
          tabIndex={0}
          onClick={handleEnter}
          aria-label={t('tapToEnter')}
        >
          <div className="enter-mascot-wrap">
            <MascotFace ringColor="#FFFFFF" eyeColor="#FFFFFF" />
          </div>
          <div className="enter-cta">
            {t('tapToEnter')}
          </div>
          <div className="enter-sub">{t('tapToEnterSub')}</div>
        </div>
      )}

      <main className={`home-screen ${hasController ? 'host-locked' : ''}`}>
        {/* Minimal top-right utility pills */}
        <div className={`home-topbar ${buttonsReady ? 'home-topbar--visible' : ''}`}>
          <button
            type="button"
            id="replay-intro-btn"
            className={`top-mini-pill ${!hasController && tvFocus === 'replay' ? 'tv-focused' : ''}`}
            disabled={hasController}
            onMouseEnter={() => { if (!hasController) setTvFocus('replay'); }}
            onClick={handleReplayIntro}
            title={t('replayIntro')}
          >
            {t('replayIntro')}
          </button>
          <button
            type="button"
            id="quick-lang-btn"
            className={`top-mini-pill ${!hasController && tvFocus === 'lang' ? 'tv-focused' : ''}`}
            disabled={hasController}
            onMouseEnter={() => { if (!hasController) setTvFocus('lang'); }}
            onClick={quickToggleLang}
          >
            {prefs.lang === 'en' ? '한국어' : 'EN'}
          </button>
        </div>

        {/* Animated Main Logo Assembly + Real-Time Music Beat Bounce */}
        <MainLogoIntro
          active={introActive}
          replayKey={replayKey}
          onAssembled={handleAssembled}
        />

        {/* Exact requested button layout: big START on top, ABOUT & SETTINGS split 50/50 underneath */}
        <div className="home-actions">
          <button
            type="button"
            id="home-start-btn"
            className={`pill-btn home-btn-start ${buttonsReady ? 'home-btn-start--visible' : ''} ${!hasController && tvFocus === 'start' ? 'tv-focused' : ''}`}
            disabled={hasController}
            onMouseEnter={() => {
              if (hasController) return;
              setTvFocus('start');
              audioEngine.playSfx('hover');
            }}
            onClick={() => {
              if (hasController) return;
              audioEngine.playSfx('startPress');
              onStart();
            }}
          >
            {t('start')}
          </button>

          <div className="home-actions-row">
            <button
              type="button"
              id="home-about-btn"
              className={`pill-btn home-btn-sub home-btn-sub--about ${buttonsReady ? 'is-visible' : ''} ${!hasController && tvFocus === 'about' ? 'tv-focused' : ''}`}
              disabled={hasController}
              onMouseEnter={() => {
                if (hasController) return;
                setTvFocus('about');
                audioEngine.playSfx('hover');
              }}
              onClick={() => {
                if (hasController) return;
                audioEngine.playSfx('modalOpen');
                setAboutOpen(true);
              }}
            >
              {t('about')}
            </button>

            <button
              type="button"
              id="home-settings-btn"
              className={`pill-btn home-btn-sub home-btn-sub--settings ${buttonsReady ? 'is-visible' : ''} ${!hasController && tvFocus === 'settings' ? 'tv-focused' : ''}`}
              disabled={hasController}
              onMouseEnter={() => {
                if (hasController) return;
                setTvFocus('settings');
                audioEngine.playSfx('hover');
              }}
              onClick={() => {
                if (hasController) return;
                audioEngine.playSfx('modalOpen');
                setSettingsOpen(true);
              }}
            >
              {t('settings')}
            </button>
          </div>
        </div>

        <div className={`tv-nav-hint ${buttonsReady ? 'tv-nav-hint--visible' : ''}`}>
          {hasController ? t('homeLockedHint', { name: crownName || 'Leader' }) : t('tvNavHint')}
        </div>
      </main>

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        prefs={prefs}
        onUpdatePrefs={onUpdatePrefs}
        t={t}
      />

      <AboutModal
        open={aboutOpen}
        onClose={() => setAboutOpen(false)}
        lang={prefs.lang}
        t={t}
      />
    </>
  );
}
