# AGENTS.md — ilo ocio

Guide for any AI coding tool (Antigravity, Google AI Studio, Cursor, Claude Code, Codex, etc.) opening this repository.

## Project Summary
**ilo ocio (일로 오시오)** is a 2–8 player local family party game.
- **Host screen (`/`)**: TV/laptop view with animated Home Screen, Settings, About/Feedback, Loading Screen, and Lobby (QR code + 12 color choices + live cursors + crown).
- **Phone controller (`/play?room=CODE`)**: Portrait-locked smartphone controller with English nickname join, Apple Magic Trackpad-style physics, haptics, and crown transfer with confirmation.
- **Scope constraint**: Do **not** build mini-games unless the user explicitly asks for them. Currently `ReadyScreen.jsx` is the clean handoff screen when Start Game is pressed with ≥2 players.

## Design System
- Palette tokens live in `src/styles/tokens.css` (extracted directly from the creator's `ilo_ocio.pdf`).
- Visual inspiration: **Spider-Verse** snappy impact energy & subtle print warmth + **Gartic Phone** friendly chunky outlines & cards.
- Animation inspiration: **Nintendo Switch** snappy spring overshoot + **Apple ad** buttery fluidity.
- Voice & audio inspiration: **Rhythm Heaven Groove** + **Super Mario Party Jamboree**.
- All UI styling uses **Vanilla CSS** (no Tailwind).

## Key Files
- `server.js` — Express 5 + Socket.IO server managing rooms, join order (`1`–`8`), exclusive colors, real-time cursor/click events, crown transfer, LAN IP detection, and `/api/feedback`.
- `src/config.js` — Creator bio, feedback email/Formspree endpoint, room constants.
- `src/data/colors.js` — Exact 12 player colors (EN/KR names + eye tilt angles).
- `src/i18n.js` — Full English (`en`) and Korean (`ko`) translations.
- `src/audio/` — Procedural Web Audio engine: `audioEngine.js`, `bgm.js`, `sfx.js`, `voice.js` (also auto-detects optional drop-in files in `public/audio/`).
- `src/screens/` — `HomeScreen.jsx`, `LobbyScreen.jsx`, `ControllerScreen.jsx`, `ReadyScreen.jsx`.
- `src/components/` — `AnimatedBackground.jsx`, `MainLogoIntro.jsx`, `LoadingScreen.jsx`, `PlayerCursor.jsx`, `MascotFace.jsx`, `SimpleLogo.jsx`, `SettingsModal.jsx`, `AboutModal.jsx`, `CrownTransferModal.jsx`, `LandscapeGuard.jsx`.

## Commands
- `npm install` — install dependencies
- `npm run build` — build Vite production bundle into `dist/`
- `npm start` — run Express + Socket.IO serving `dist/` on port `3000` (listens on `0.0.0.0` so Wi-Fi phones can connect)
- `npm run dev` — run Vite dev server (proxies `/socket.io` and `/api` to `localhost:3000`)

## Adding a Future Mini-Game
1. Keep the existing room/player/crown Socket.IO state model in `server.js`.
2. Add a game selector view replacing `ReadyScreen.jsx`, keeping `en` + `ko` strings in `src/i18n.js` and audio hooks in `src/audio/`.
3. Respect the player's `musicEnabled`, `voiceEnabled`, and `sfxEnabled` settings.
