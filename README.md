# Main Brain

A local-first voice AI command center featuring a 3D organic voice orb, hands-free wake-word detection (`"Hey"`, `"MainBrain"`, `"Brain"`), 10 custom workflow agents with creator-before-poster dependency enforcement, project progress tracking, ElevenLabs Text-to-Speech, Gemini audio understanding, and SQLite persistence.

## Features

- **Full-Screen 3D Voice Orb & Multi-Page Navigation**: Dedicated pages for **Home**, **Team**, **Progress**, **Queue**, and **Activity** with zero scroll clutter and responsive desktop/mobile support.
- **Hands-Free Voice + Barge-In**: Uses native `MediaRecorder` + adaptive room-noise silence detection + Gemini audio understanding, with live interrupt/barge-in while thinking or speaking.
- **10 Custom AI Agents & Dependency Gate**:
  - *Video & Content Studio*: 2D Animation Story Creator, Affiliate Promo Creator, GTA 6 Video Clipper
  - *Posting & Growth Desk*: TikTok Affiliate Poster, Facebook Reels Poster, Discord Poster *(automatically wait until upstream creators finish)*, IT Portfolio & FB Page Promoter
  - *Inbox, Schedule & Comms*: Priority Email Manager, Google Calendar Summarizer, Messenger Auto-Responder
- **Local SQLite Database**: Persists agents, projects, queue items, activity logs, and settings in `data/mainbrain.db` (excluded from Git).
- **Security Hardened**: Binds to `127.0.0.1` by default, strict CSP & security headers, same-origin CSRF protection, rate limiting on AI/TTS routes, pure safe math parser (no `eval`), and `.env` / `data/` excluded via `.gitignore`.

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and add your keys:
   ```bash
   cp .env.example .env
   ```
   Set `ELEVENLABS_API_KEY` and `GEMINI_API_KEY` in `.env` (or configure them in **Settings** in the UI).
3. Start the server:
   ```bash
   npm start
   ```
4. Open **http://localhost:3000**.
