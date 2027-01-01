import React from 'react';

/**
 * Custom ilo ocio icon pack — designed to match Win Kim's exact ilo_ocio.pdf aesthetic:
 * chunky #000 outlines, crisp white gaps, exact 4 hero colors (#F5831F, #EF477A, #4F66B0, #7AC79B),
 * rounded playful geometry, and signature tilted round dot eyes!
 */

export function AboutIcon({ size = 24, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" className={className} aria-hidden="true">
      <circle cx="20" cy="20" r="17" fill="#7AC79B" stroke="#000000" strokeWidth="3.8" />
      <circle cx="20" cy="20" r="11.5" fill="#FFFFFF" />
      {/* Cute signature ilo-ocio dot + 'i' exclamation-free info charm */}
      <circle cx="20" cy="14" r="2.9" fill="#EF477A" stroke="#000000" strokeWidth="1.6" />
      <rect x="17.2" y="19.2" width="5.6" height="9" rx="2.8" fill="#000000" />
    </svg>
  );
}

export function SettingsIcon({ size = 24, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" className={className} aria-hidden="true">
      {/* Playful chunky gear with ilo-ocio mascot ring + tilted dot eyes inside! */}
      <path
        d="M17.2 4 H22.8 L24 8.7 A12 12 0 0 1 28.4 10.6 L32.6 8.1 L36.6 12.1 L34.1 16.3 A12 12 0 0 1 36 20.7 L40 21.9 V27.5 L36 28.7 A12 12 0 0 1 34.1 33.1 L36.6 37.3 L32.6 41.3 L28.4 38.8 A12 12 0 0 1 24 40.7 L22.8 45.4 H17.2 L16 40.7 A12 12 0 0 1 11.6 38.8 L7.4 41.3 L3.4 37.3 L5.9 33.1 A12 12 0 0 1 4 28.7 L0 27.5 V21.9 L4 20.7 A12 12 0 0 1 5.9 16.3 L3.4 12.1 L7.4 8.1 L11.6 10.6 A12 12 0 0 1 16 8.7 Z"
        transform="translate(2 0.2) scale(0.9 0.8)"
        fill="#EF477A"
        stroke="#000000"
        strokeWidth="4.2"
        strokeLinejoin="round"
      />
      <circle cx="20" cy="20" r="8.6" fill="#FFFFFF" stroke="#000000" strokeWidth="3.2" />
      <circle cx="17.2" cy="20.8" r="1.9" fill="#000000" />
      <circle cx="22.8" cy="19.1" r="1.9" fill="#000000" />
    </svg>
  );
}

export function SoundIcon({ size = 22, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" className={className} aria-hidden="true">
      <path
        d="M6 15 H13 L23 7 V33 L13 25 H6 Z"
        fill="#F5831F"
        stroke="#000000"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      <path d="M28.5 14 A8.5 8.5 0 0 1 28.5 26" fill="none" stroke="#000000" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M33 9 A15 15 0 0 1 33 31" fill="none" stroke="#4F66B0" strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  );
}

export function ReplayIcon({ size = 18, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" className={className} aria-hidden="true">
      <path
        d="M31 14 A13 13 0 1 0 32.5 23"
        fill="none"
        stroke="#000000"
        strokeWidth="4.6"
        strokeLinecap="round"
      />
      <path
        d="M25.5 6.5 L32 14.5 L23 16.5"
        fill="none"
        stroke="#F5831F"
        strokeWidth="4.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FeedbackIcon({ size = 22, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" className={className} aria-hidden="true">
      <rect x="4" y="8" width="32" height="24" rx="7" fill="#FFFFFF" stroke="#000000" strokeWidth="3.6" />
      <path d="M7 11 L20 22 L33 11" fill="none" stroke="#000000" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="31" cy="10" r="5" fill="#EF477A" stroke="#000000" strokeWidth="2.8" />
    </svg>
  );
}

export function PartySparkIcon({ size = 24, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" className={className} aria-hidden="true">
      <circle cx="13" cy="14" r="6.5" fill="#F5831F" stroke="#000000" strokeWidth="3.2" />
      <circle cx="27" cy="14" r="6.5" fill="#EF477A" stroke="#000000" strokeWidth="3.2" />
      <circle cx="13" cy="27" r="6.5" fill="#4F66B0" stroke="#000000" strokeWidth="3.2" />
      <circle cx="27" cy="27" r="6.5" fill="#7AC79B" stroke="#000000" strokeWidth="3.2" />
      <circle cx="18.2" cy="20.8" r="2.2" fill="#000000" />
      <circle cx="22.4" cy="19.5" r="2.2" fill="#000000" />
    </svg>
  );
}

export function PlayersIcon({ size = 20, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" className={className} aria-hidden="true">
      <circle cx="15" cy="16" r="8" fill="#F5831F" stroke="#FFFFFF" strokeWidth="2.6" />
      <circle cx="13.2" cy="16.5" r="1.4" fill="#000000" />
      <circle cx="17.2" cy="15.4" r="1.4" fill="#000000" />
      <circle cx="26" cy="23" r="8.5" fill="#7AC79B" stroke="#FFFFFF" strokeWidth="2.6" />
      <circle cx="24" cy="23.5" r="1.5" fill="#000000" />
      <circle cx="28.2" cy="22.3" r="1.5" fill="#000000" />
    </svg>
  );
}

export function LinkIcon({ size = 16, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" className={className} aria-hidden="true">
      <rect x="4" y="13" width="19" height="14" rx="7" fill="none" stroke="#000000" strokeWidth="4.4" transform="rotate(-35 13 20)" />
      <rect x="17" y="13" width="19" height="14" rx="7" fill="none" stroke="#4F66B0" strokeWidth="4.4" transform="rotate(-35 27 20)" />
    </svg>
  );
}

export function PhoneIcon({ size = 16, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" className={className} aria-hidden="true">
      <rect x="9" y="3" width="22" height="34" rx="6" fill="#7AC79B" stroke="#000000" strokeWidth="3.8" />
      <rect x="13" y="8" width="14" height="20" rx="2.5" fill="#FFFFFF" stroke="#000000" strokeWidth="2.4" />
      <circle cx="20" cy="32.2" r="2.1" fill="#000000" />
    </svg>
  );
}

export function GlobeIcon({ size = 20, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" className={className} aria-hidden="true">
      <circle cx="20" cy="20" r="15" fill="#FFFFFF" stroke="#000000" strokeWidth="3.6" />
      <ellipse cx="20" cy="20" rx="7" ry="15" fill="none" stroke="#000000" strokeWidth="3" />
      <line x1="5" y1="20" x2="35" y2="20" stroke="#000000" strokeWidth="3" />
    </svg>
  );
}

export function MusicIcon({ size = 20, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" className={className} aria-hidden="true">
      <path d="M16 28 V9 L32 6 V24" fill="none" stroke="#000000" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="11.5" cy="29" r="5.5" fill="#FFFFFF" stroke="#000000" strokeWidth="3.2" />
      <circle cx="27.5" cy="25" r="5.5" fill="#FFFFFF" stroke="#000000" strokeWidth="3.2" />
    </svg>
  );
}

export function SfxIcon({ size = 20, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" className={className} aria-hidden="true">
      <path
        d="M5 15 H12 L22 7 V33 L12 25 H5 Z"
        fill="#FFFFFF"
        stroke="#000000"
        strokeWidth="3.4"
        strokeLinejoin="round"
      />
      <path d="M27.5 14 A8 8 0 0 1 27.5 26" fill="none" stroke="#FFFFFF" strokeWidth="3.8" strokeLinecap="round" />
      <path d="M32 9 A14.5 14.5 0 0 1 32 31" fill="none" stroke="#FFFFFF" strokeWidth="3.6" strokeLinecap="round" />
    </svg>
  );
}
