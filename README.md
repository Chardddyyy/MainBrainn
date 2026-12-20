# Main Brain

**Main Brain** is a local-first, voice-controlled AI Command Center and Visual AI Office built with Node.js (ESM), built-in SQLite (`node:sqlite`), Three.js, and HTML5 Canvas. It combines a conversational voice AI (powered by Gemini + ElevenLabs), a living top-down 2D architectural AI office with 10 specialized agents and support staff, a unified platform Summary Hub, native device notifications, and real-world Gmail & Zapier automation.

---

## Project Evolution (What Happened)

Main Brain started as a single monolithic HTML prototype (`main-brain.html`) with broken placeholder voice bindings and no persistence. It was rebuilt from the ground up into a clean, modular, zero-framework web application:

1. **Modular Architecture & Persistence**: Split into a Node.js ESM backend (`server/`) with a built-in SQLite database (`data/mainbrain.db`) and a vanilla ES-module frontend (`public/`).
2. **Reliable Cross-Device Voice Engine**: Replaced flaky browser Web Speech API calls with a `16 kHz` anti-aliased, high-pass-filtered, normalized WAV capture pipeline sent in a single fast round-trip to **Gemini 3.5 Flash Lite** (`/api/voice`), paired with **ElevenLabs** (`/api/tts`) for natural spoken replies and instant-stop control.
3. **3-Page Instant SPA**: Streamlined navigation into three distraction-free views — **Home** (3D orb + voice/text bar), **Office** (static architectural floor plan), and **Summary** (monochrome dark-glass platform cards).
4. **Living AI Office**: Built a realistic top-down office floor plan with doorway-only corridor pathfinding (zero wall clipping), 30-second team meetings, clickable inspectors for all 14 staff members, creator-before-poster workflow enforcement, and per-agent custom task assignment.
5. **Real-World Integrations & Security Hardening**: Wired real Gmail sending (with explicit approval card + voice confirmation), native OS/browser device notifications, Zapier Messenger/Page automation, strict CSP/CSRF/rate-limiting headers, and full secret isolation (`.env` and `data/` strictly gitignored).

---

## Key Features

### 1. Home — 3D Voice Orb & Conversational AI
- **3D Organic Wireframe Orb** (`public/js/orb3d.js`): Three.js blue-to-magenta animated orb with a full-viewport particle field spread across all pages.
- **Hands-Free Wake Phrases & Mic Clarity** (`public/js/voice.js`):
  - Wake phrases: `"Hey Brain"`, `"Hi Brain"`, `"Hi AI"`, `"Hey AI"`, or `"Main Brain"`.
  - `16 kHz` mono WAV with box-filter anti-aliasing, 1-pole high-pass room-noise filter, and gentle peak normalization.
  - **Instant Stop**: Clicking **Stop** while listening, thinking, or speaking aborts in-flight requests and stops audio immediately.
- **Home-Page Real Gmail Approval**: Say or type `"Hi AI, I want to send email to someone@gmail.com and say hi"` to open an editable **Confirm Email** card right on Home. Click **Approve & Send Email** (or say **"Approve"** / **"Yes"**) to send via your connected Gmail account.
- **Native Device Notifications**: Click **Enable Alerts** in the navbar to receive OS/browser notifications when emails need approval, emails are delivered, or a 30-second team meeting starts.

### 2. Office — Living Architectural AI Floor Plan
- **Fixed, Non-Zooming Layout** (`public/js/office.js`): Locked aspect-ratio floor plan (`1120 × 680`) with exact letterbox-compensated click mapping on desktop and mobile.
- **Rooms**: `WATCHING ROOM`, `MEETING ROOM`, `BOSS SUITE`, `CONTENT & VIDEO STUDIO`, `COMMAND CENTER` (live radar sweep, data arcs, scrolling waveform, KPI ring), `GAMING ROOM`, `DINING & PANTRY`, and `SERVER & COMMS`.
- **14 Clickable Characters** (click outside the inspector box or press `Esc` to auto-close):
  - **Boss**: Executive overview of all connected platforms and completed runs.
  - **AI Manager**: Actively patrols departments to verify agent progress and completion; clicking opens a full **Team Facilitation Report** + **Call Team Check-In**.
  - **Office Janitor & Coffee Rover**: Patrol rooms through doors with live current duty and next planned task details.
  - **10 Specialized AI Agents** (each supports custom task assignment and shows current office activity + next planned duty even when idle):
    1. `2D Story Anim` — 2D animation story creator
    2. `Affiliate Video` — Product affiliate promotion video creator
    3. `GTA6 Clipper` — GTA 6 highlight clipper
    4. `TikTok Poster` — Posts affiliate videos *(enforces waiting for `Affiliate Video` first)*
    5. `FB Reels Poster` — Posts completed videos to Facebook Reels *(waits for creators)*
    6. `Discord Poster` — Posts completed videos to Discord *(waits for creators)*
    7. `IT Portfolio` — Promotes IT skills & portfolio on Facebook/business pages
    8. `Email Priority` — Prioritizes Gmail & drafts/sends real emails on approval
    9. `Google Cal` — Summarizes Google Calendar schedule & flags conflicts
    10. `Messenger AI` — Summarizes & auto-responds to Page Messenger chats
- **30-Second Team Meetings**: Say or type `"set a meeting on the agents"` (or `"call a meeting"`) to gather Boss, AI Manager, and all active agents into the Meeting Room with a live `30s` countdown before they return to their desks.

### 3. Summary — Unified Platform Hub
- Clean monochrome dark-glass cards displaying structured `Who · Time · Details` feeds for **Gmail**, **Google Calendar**, **Facebook Messenger**, and **Facebook Page Notifications**.

---

## Tech Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Runtime & Server** | Node.js `v24+` (native ESM, `node:http`) | Zero-dependency HTTP/API server bound to `127.0.0.1:3000` |
| **Database** | Built-in `node:sqlite` (`DatabaseSync`) | Persistent local SQLite DB (`data/mainbrain.db`, WAL mode) |
| **3D Graphics** | Three.js (`three` v0.187) | Home 3D organic wireframe orb & global particle field |
| **2D Office Engine** | HTML5 Canvas 2D | Top-down architectural office, doorway pathfinding, live Command Center |
| **AI Brain & STT** | Google Gemini API (`gemini-3.5-flash-lite`) | Single-call audio transcription + reply, agent task drafting, email parsing |
| **Text-to-Speech** | ElevenLabs SDK (`@elevenlabs/elevenlabs-js`) | Streaming MP3 voice playback (`eleven_flash_v2_5`) via Web Audio API |
| **Email & Automation** | Gmail CLI (`gmail`) + Zapier Workflows | Real Gmail sending (with approval) & 24/7 Facebook Messenger auto-responder |

---

## Folder & File Structure

```text
MainBrain/
├── .env                    # Local secrets (GITIGNORED — never commit)
├── .env.example            # Safe template showing required environment variables
├── .gitignore              # Excludes .env, data/, *.db*, node_modules/
├── package.json            # Scripts & minimal dependencies (three, @elevenlabs/elevenlabs-js)
├── README.md               # Developer documentation (this file)
├── data/
│   └── mainbrain.db        # Local SQLite database (auto-created on startup, GITIGNORED)
├── server/
│   ├── index.js            # HTTP server, security headers, CSRF/rate-limit, REST API routes
│   ├── db.js               # SQLite schema, seed data, dependency checks, state queries
│   ├── brain.js            # Command router, Gemini STT/chat, math evaluator, email draft parser
│   └── elevenlabs.js       # ElevenLabs TTS streaming wrapper
└── public/
    ├── index.html          # 3-page SPA shell (Home, Office, Summary)
    ├── css/
    │   └── style.css       # Dark-glass styling, responsive layout, fixed non-zooming Office
    └── js/
        ├── api.js          # Fetch wrapper for all backend API endpoints
        ├── app.js          # Router, Office Inspector, Device Alerts, Email Approval, boot
        ├── office.js       # 2D Canvas office renderer, doorway pathfinding, click hit-testing
        ├── orb3d.js        # Three.js 3D voice orb & full-page particle system
        └── voice.js        # 16kHz high-pass WAV mic capture, wake-word loop, ElevenLabs player
```

---

## Getting Started (For Developers)

### Prerequisites
- **Node.js 24+** (uses built-in `node:sqlite` and `--env-file=.env`)
- A **Gemini API Key** (`GEMINI_API_KEY`)
- An **ElevenLabs API Key** (`ELEVENLABS_API_KEY`)
- *(Optional)* Authenticated `gmail` CLI on `PATH` for real Gmail sending

### Setup & Run
```bash
# 1. Install dependencies
npm install

# 2. Create your local .env from the template
cp .env.example .env
# Edit .env and fill in ELEVENLABS_API_KEY and GEMINI_API_KEY (never commit .env!)

# 3. Start the local server
npm start
```
Open **http://localhost:3000** in Chrome, Edge, or Safari.

---

## REST API Reference

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/state` | Returns full state: agents, queue, logs, projects, summaries, settings, stats |
| `POST` | `/api/command` | Processes text commands (`{ text }`), returns reply, triggered agents, or `pendingAction` |
| `POST` | `/api/voice` | Single-call audio transcription + command execution (`{ audioBase64, mimeType, mode }`) |
| `POST` | `/api/tts` | Streams ElevenLabs MP3 audio for `{ text }` |
| `POST` | `/api/agents/:id/run` | Runs an agent with optional custom `{ task }`; enforces creator-before-poster dependencies |
| `POST` | `/api/agents/:id/toggle` | Enables or disables an agent (`{ is_enabled }`) |
| `POST` | `/api/actions/send-email` | Sends a real Gmail (`{ to, subject, body }`) after explicit user confirmation |
| `GET/POST/PATCH/DELETE` | `/api/queue`, `/api/projects` | Manages draft queue items and tracked projects |
| `PATCH` | `/api/settings` | Updates non-sensitive UI preferences only (API keys cannot be modified via HTTP) |

---

## Security Architecture

- **Localhost-Only Binding**: Server binds strictly to `127.0.0.1` (not exposed to LAN/internet).
- **Zero Secrets in Git**: `.env`, `data/`, and `*.db*` are strictly ignored in `.gitignore`. API keys are never exposed in client JS or writable over HTTP.
- **Security Headers**: Strict `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, and `Permissions-Policy`.
- **CSRF & Rate Limiting**: All `/api/*` routes enforce same-origin checks (`Origin`/`Referer`) and per-IP rate limiting (`120 req/min`).
- **Safe Execution**: Pure recursive-descent math parser (no `eval()` or `new Function()`), path-traversal & dotfile blocking on static files, and `execFile()` argument arrays (no shell interpolation) for Gmail CLI calls.
- **Explicit Approval Gate**: Real external email sends require explicit confirmation (button click or voice approval) before dispatching.

---

## Troubleshooting

| Issue | Cause & Solution |
| :--- | :--- |
| **AI replies in text but has no voice** | Check ElevenLabs credits (`HTTP 401 quota_exceeded` means your monthly character quota is used up). Top up credits or update `ELEVENLABS_API_KEY` in `.env` and restart `npm start`. |
| **Custom Voice Library voice falls back** | ElevenLabs Free plans return `HTTP 402` for Voice Library API voices; upgrading to Starter+ automatically activates your custom voice ID in `server/elevenlabs.js`. |
| **Microphone not capturing** | Allow microphone permission for `http://localhost:3000` in your browser address bar, then click **Speak** once to unlock the browser `AudioContext`. |
| **Real Gmail send fails** | Ensure the `gmail` CLI is installed and authenticated on your machine (`gmail auth status`). |
| **Device notifications not appearing** | Click **Enable Alerts** in the top navigation bar and allow notifications in both Chrome and macOS System Settings → Notifications. |
