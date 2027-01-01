import React, { useEffect, useState } from 'react';
import { APP_CONFIG } from '../config.js';
import { audioEngine } from '../audio/audioEngine.js';
import { MascotFace } from './MascotFace.jsx';

export function AboutModal({ open, onClose, lang, t }) {
  const [view, setView] = useState('info'); // info | feedback | sent
  const [focusIdx, setFocusIdx] = useState(0); // 0: Report Bug / Send Feedback | 1: Close
  const [category, setCategory] = useState('bug');
  const [message, setMessage] = useState('');
  const [contact, setContact] = useState('');
  const [sending, setSending] = useState(false);
  const [delivered, setDelivered] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const resetAndClose = () => {
    audioEngine.playSfx('modalClose');
    setView('info');
    setFocusIdx(0);
    setError('');
    setCopied(false);
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') {
        if (e.key === 'Escape') {
          e.preventDefault();
          resetAndClose();
        }
        return;
      }
      if (e.key === 'Escape' || e.key === 'Backspace') {
        e.preventDefault();
        resetAndClose();
        return;
      }
      if (view === 'info') {
        if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
          e.preventDefault();
          setFocusIdx(1);
          audioEngine.playSfx('hover');
        } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
          e.preventDefault();
          setFocusIdx(0);
          audioEngine.playSfx('hover');
        } else if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (focusIdx === 1) resetAndClose();
          else {
            audioEngine.playSfx('click');
            setView('feedback');
          }
        }
      } else if (view === 'sent' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        resetAndClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, view, focusIdx]);

  if (!open) return null;

  const handleSend = async (e) => {
    e.preventDefault();
    if (!message.trim()) {
      setError(t('feedbackRequired'));
      audioEngine.playSfx('error');
      return;
    }
    setError('');
    setSending(true);
    audioEngine.playSfx('click');

    const payload = {
      _subject: `[ilo ocio] ${category.toUpperCase()} feedback`,
      category,
      message: message.trim(),
      contact: contact.trim(),
      lang,
      app: APP_CONFIG.appName,
      version: APP_CONFIG.version,
    };

    try {
      // Option 1: Direct Formspree / custom endpoint configured in src/config.js
      if (APP_CONFIG.feedbackEndpoint) {
        const res = await fetch(APP_CONFIG.feedbackEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(payload),
        });
        setDelivered(res.ok);
        if (res.ok) {
          setMessage('');
          setContact('');
          audioEngine.playSfx('crownTransfer');
        } else {
          audioEngine.playSfx('error');
        }
        setView('sent');
        setSending(false);
        return;
      }

      // Option 2: Server-side forwarder (reads FORMSPREE_ENDPOINT env var)
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      setDelivered(Boolean(data.delivered));
      setView('sent');
      audioEngine.playSfx(data.delivered ? 'crownTransfer' : 'btnPop');
    } catch {
      setDelivered(false);
      setView('sent');
    } finally {
      setSending(false);
    }
  };

  const handleCopy = async () => {
    const text = `[ilo ocio - ${category.toUpperCase()}]\n${message.trim()}${contact ? `\nFrom: ${contact}` : ''}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      audioEngine.playSfx('click');
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  };

  const mailtoHref = APP_CONFIG.creator.email
    ? `mailto:${encodeURIComponent(APP_CONFIG.creator.email)}?subject=${encodeURIComponent(
        `[ilo ocio] ${category.toUpperCase()} feedback`
      )}&body=${encodeURIComponent(`${message.trim()}\n\n${contact ? `From: ${contact}` : ''}`)}`
    : null;

  const modes = t('aboutModes') || [];

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={t('aboutTitle')}
      onClick={resetAndClose}
    >
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">
            {view === 'info' ? t('aboutTitle') : t('feedbackTitle')}
          </h2>
          <button
            type="button"
            className={`icon-close-btn ${view === 'info' && focusIdx === 1 ? 'tv-focused' : ''}`}
            aria-label={t('close')}
            onMouseEnter={() => setFocusIdx(1)}
            onClick={resetAndClose}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" stroke="#000" strokeWidth="3.5" strokeLinecap="round">
              <line x1="6" y1="6" x2="18" y2="18" />
              <line x1="18" y1="6" x2="6" y2="18" />
            </svg>
          </button>
        </div>

        {view === 'info' && (
          <>
            <div className="about-section">
              <div className="about-heading">{t('aboutGameHeading')}</div>
              <p className="about-text">{t('aboutGameBody')}</p>
              <div className="mode-chips">
                {modes.map((m, i) => (
                  <span
                    key={i}
                    className="mode-chip"
                    style={{
                      background: ['#FFF0E0', '#FFE6EF', '#E7ECFA', '#E4F7EC', '#FFFBE0', '#F2ECFF'][i % 6],
                    }}
                  >
                    {m}
                  </span>
                ))}
              </div>
            </div>

            <div className="about-section">
              <div className="about-heading">{t('aboutCreatorHeading')}</div>
              <div className="creator-card">
                <MascotFace
                  ringColor="#000000"
                  eyeColor="#000000"
                  className="creator-avatar"
                />
                <div>
                  <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '1.18rem' }}>
                    {APP_CONFIG.creator.name}
                  </div>
                  <a
                    className="creator-handle"
                    href={APP_CONFIG.creator.githubUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {APP_CONFIG.creator.handle}
                  </a>
                  <p className="about-text" style={{ marginTop: 4, fontSize: '0.88rem' }}>
                    {t('aboutCreatorBio')}
                  </p>
                </div>
              </div>
            </div>

            <button
              type="button"
              id="open-feedback-btn"
              className={`pill-btn feedback-launch-btn ${focusIdx === 0 ? 'tv-focused' : ''}`}
              onMouseEnter={() => setFocusIdx(0)}
              onClick={() => {
                audioEngine.playSfx('click');
                setView('feedback');
              }}
            >
              {t('feedbackBtn')}
            </button>
          </>
        )}

        {view === 'feedback' && (
          <form onSubmit={handleSend}>
            <p className="about-text">{t('feedbackHint')}</p>

            <div className="feedback-tags" role="group">
              {['bug', 'idea', 'love', 'other'].map((key) => (
                <button
                  type="button"
                  key={key}
                  className={`feedback-tag ${category === key ? 'feedback-tag--active' : ''}`}
                  onClick={() => {
                    audioEngine.playSfx('hover');
                    setCategory(key);
                  }}
                >
                  {t('feedbackTags')[key]}
                </button>
              ))}
            </div>

            <textarea
              id="feedback-message"
              className="feedback-textarea"
              placeholder={t('feedbackPlaceholder')}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              maxLength={1800}
            />

            <input
              id="feedback-contact"
              type="text"
              className="feedback-input"
              placeholder={t('feedbackContactPlaceholder')}
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              maxLength={120}
            />

            {error && <div className="feedback-error">{error}</div>}

            <div className="feedback-actions">
              <button
                type="button"
                className="pill-btn"
                style={{ flex: 0.7, height: 52, background: '#FFFFFF' }}
                onClick={() => {
                  audioEngine.playSfx('click');
                  setView('info');
                }}
              >
                {t('feedbackBack')}
              </button>
              <button
                type="submit"
                id="feedback-send-btn"
                className="pill-btn"
                disabled={sending}
                style={{ flex: 1.5, height: 52, background: 'var(--hero-orange)', color: '#FFFFFF' }}
              >
                {sending ? t('feedbackSending') : t('feedbackSend')}
              </button>
            </div>
          </form>
        )}

        {view === 'sent' && (
          <div className="feedback-sent-box">
            <MascotFace ringColor="#000000" eyeColor="#000000" className="feedback-sent-mascot" />
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '1.6rem', marginBottom: 8 }}>
              {t('feedbackSentTitle')}
            </h3>
            <p className="about-text" style={{ marginBottom: 18 }}>
              {delivered ? t('feedbackSentBody') : t('feedbackDemoBody')}
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
              {!delivered && (
                <button
                  type="button"
                  className="pill-btn"
                  style={{ height: 48, padding: '0 20px', background: '#FFFFFF' }}
                  onClick={handleCopy}
                >
                  {copied ? t('feedbackCopied') : t('feedbackCopy')}
                </button>
              )}
              {!delivered && mailtoHref && (
                <a
                  href={mailtoHref}
                  className="pill-btn"
                  style={{ height: 48, padding: '0 20px', background: 'var(--hero-blue)', color: '#FFFFFF', textDecoration: 'none' }}
                >
                  {t('feedbackEmailApp')}
                </a>
              )}
              <button
                type="button"
                className="pill-btn"
                style={{ height: 48, padding: '0 26px', background: '#000000', color: '#FFFFFF' }}
                onClick={resetAndClose}
              >
                {t('close')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
