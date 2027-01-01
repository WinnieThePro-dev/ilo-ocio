# ilo ocio (일로 오시오)

A joyful **2–8 player local family party game** where everyone uses their smartphone as a wireless Mac-style trackpad controller!

> Built from scratch with React, Vite, Vanilla CSS, Express, Socket.IO, and procedural Web Audio (no external API keys required).

## Features Included So Far

- **Animated Home Screen**
  - Slowly drifting pastel mesh gradient + uniform-stroke translucent floating symbols + confetti dots
  - Logo assembly intro animation where the 4 colored balls each show their own personality (Hyper Orange, Graceful Pink, Heavy/Chill Blue, Shy Mint)
  - Orchestral **"ilo ocio!" (일로 오시오)** intro chord & voice + playful Nintendo Switch / Rhythm Heaven-inspired baby-like voice cues
  - Joyful looping procedural BGM + bespoke SFX for every animation and button
  - Chunky tactile **Start**, **About**, and **Settings** buttons
- **Settings**
  - Instant **English / 한국어** language toggle
  - **Music**, **Voice**, and **Sound Effects** On/Off toggles (saved in `localStorage`)
- **About & Bug/Feedback Reporter**
  - Game overview & creator info (`src/config.js`)
  - Easy 1-tap feedback / bug reporter wired for automatic email sending (configure `FEEDBACK_ENDPOINT` in `src/config.js` or `FORMSPREE_ENDPOINT` env var!)
- **Loading Screen**
  - Pure black fade with the simple 4-dot clover logo rotating **90° clockwise** every second
  - Scale `small → normal` entrance and `normal → large` fade exit; BGM pauses cleanly during loading
- **Lobby Screen (TV / Laptop Host)**
  - Big scannable QR code on the left (auto-detects local Wi-Fi IP when running on your computer!)
  - **12 exclusive color choices** with signature tilted mascot eyes (unselected thin border → selected chunky black border)
  - Up to **8 numbered player cursors** (`1`–`8` by join order) that morph from circles to **velocity-stretched teardrops** when moving
  - **Golden Crown** on the first joined player; **Start Game** unlocks when **2+ players** join
  - Subtle **Open Test Phone** button for single-device testing
- **Phone Controller (`/play?room=CODE`)**
  - **Portrait-locked** (won't turn sideways, with a friendly upright prompt fallback)
  - **English-only nickname** join screen
  - Huge **Apple Magic Trackpad**-style touch pad (relative deltas, velocity acceleration curve, inertial momentum, tap-to-click, tactile click feedback)
  - **Haptic feedback** (`navigator.vibrate`) + sound effects
  - **Give Crown** menu with player list & confirmation modal for the leader

*(Mini-games are intentionally NOT built yet — ready to add Rhythm, 4D, Mafia, Reaction Time, Drawing, and more!)*

## Running Locally

```bash
npm install
npm run build
npm start
```

Then open `http://localhost:3000` on your TV/laptop. The server prints your Wi-Fi IP so phones on the same network can scan the QR code and join instantly!

## Optional Custom Audio

Drop `.mp3` / `.wav` files into `public/audio/` (see `public/audio/README.md`) to replace any procedural BGM or voice line with studio recordings.

## Configuring Automatic Feedback Email

Edit `src/config.js` and paste your email / Formspree endpoint into `FEEDBACK_ENDPOINT` (or set the `FORMSPREE_ENDPOINT` environment variable when running `server.js`).
