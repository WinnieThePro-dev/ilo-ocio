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
}) {
  const [leavingGate, setLeavingGate] = useState(false);
  const [introActive, setIntroActive] = useState(entered);
  const [replayKey, setReplayKey] = useState(0);
  const [buttonsReady, setButtonsReady] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);

  // If returning to Home from Lobby, play the assembly fresh & restart Home BGM!
  useEffect(() => {
    if (entered) {
      setIntroActive(true);
      setButtonsReady(false);
      // Let orchestra play cleanly first, then gently start Home BGM
      const bgmTimer = setTimeout(() => {
        audioEngine.startBgm('home');
      }, 2400);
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

  // Allow keyboard Enter/Space to unlock the splash effortlessly
  useEffect(() => {
    if (entered) return;
    const onKey = (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleEnter();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [entered, leavingGate]);

  const handleAssembled = () => {
    setButtonsReady(true);
    audioEngine.playSfx('btnPop', 0);
    setTimeout(() => audioEngine.playSfx('btnPop', 1), 90);
    setTimeout(() => audioEngine.playSfx('btnPop', 2), 160);
  };

  const handleReplayIntro = () => {
    audioEngine.stopBgm({ fade: 0.15 });
    audioEngine.playSfx('click');
    setButtonsReady(false);
    setReplayKey((k) => k + 1);
  };

  const quickToggleLang = () => {
    const next = prefs.lang === 'en' ? 'ko' : 'en';
    onUpdatePrefs({ lang: next });
    audioEngine.playSfx('toggle', true);
  };

  return (
    <>
      {/* Sleek black Tap-to-Play gate to guarantee audio & orchestra voice unlock */}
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
            <MascotFace fill="#FFFFFF" ringColor="#FFFFFF" ringWidth={2} eyeTilt={-14} />
          </div>
          <div className="enter-cta">
            <span aria-hidden="true">🔊</span>
            {t('tapToEnter')}
          </div>
          <div className="enter-sub">{t('tapToEnterSub')}</div>
        </div>
      )}

      <main className="home-screen">
        {/* Minimal top-right utility pills */}
        <div className={`home-topbar ${buttonsReady ? 'home-topbar--visible' : ''}`}>
          <button
            type="button"
            id="replay-intro-btn"
            className="top-mini-pill"
            onClick={handleReplayIntro}
            title={t('replayIntro')}
          >
            <span aria-hidden="true">↻</span>
            {t('replayIntro')}
          </button>
          <button
            type="button"
            id="quick-lang-btn"
            className="top-mini-pill"
            onClick={quickToggleLang}
          >
            {prefs.lang === 'en' ? '한국어' : 'EN'}
          </button>
        </div>

        {/* Animated Main Logo Assembly */}
        <MainLogoIntro
          active={introActive}
          replayKey={replayKey}
          onAssembled={handleAssembled}
        />

        {/* Tagline pill */}
        <div className={`home-tagline ${buttonsReady ? 'home-tagline--visible' : ''}`}>
          {t('tagline')}
        </div>

        {/* Exact requested button layout: big START on top, ABOUT & SETTINGS split 50/50 underneath */}
        <div className="home-actions">
          <button
            type="button"
            id="home-start-btn"
            className={`pill-btn home-btn-start ${buttonsReady ? 'home-btn-start--visible' : ''}`}
            onMouseEnter={() => audioEngine.playSfx('hover')}
            onClick={() => {
              audioEngine.playSfx('startPress');
              audioEngine.say('gameStart');
              onStart();
            }}
          >
            <span className="btn-dot-cluster" aria-hidden="true">
              <span className="btn-dot" style={{ background: '#F5831F' }} />
              <span className="btn-dot" style={{ background: '#EF477A' }} />
              <span className="btn-dot" style={{ background: '#4F66B0' }} />
              <span className="btn-dot" style={{ background: '#7AC79B' }} />
            </span>
            {t('start')}
          </button>

          <div className="home-actions-row">
            <button
              type="button"
              id="home-about-btn"
              className={`pill-btn home-btn-sub home-btn-sub--about ${buttonsReady ? 'is-visible' : ''}`}
              onMouseEnter={() => audioEngine.playSfx('hover')}
              onClick={() => {
                audioEngine.playSfx('modalOpen');
                setAboutOpen(true);
              }}
            >
              <span aria-hidden="true">✨</span>
              {t('about')}
            </button>

            <button
              type="button"
              id="home-settings-btn"
              className={`pill-btn home-btn-sub home-btn-sub--settings ${buttonsReady ? 'is-visible' : ''}`}
              onMouseEnter={() => audioEngine.playSfx('hover')}
              onClick={() => {
                audioEngine.playSfx('modalOpen');
                setSettingsOpen(true);
              }}
            >
              <span aria-hidden="true">⚙️</span>
              {t('settings')}
            </button>
          </div>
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
