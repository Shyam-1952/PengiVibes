# PengiVibes

A private, dark-luxury, real-time synchronized music listening room exclusively for **Shyam** and **Penguin**.

## What's Included

- **Strict 2-User Private Auth**: Only `Shyam` and `Penguin` can sign in (no public signup). Salted `scrypt` password hashing, HMAC-SHA256 session tokens, brute-force lockout, origin enforcement, and security headers.
- **Server-Authoritative Real-Time Sync Engine**: WebSocket sync with NTP-style RTT clock offset estimation, monotonic `seq` versioning, periodic 3s drift-correction beacons, automatic reconnect recovery, and live sync/RTT status pill.
- **Google Drive Music & State Persistence**: Backend-only OAuth2 integration (`server/drive.js`) supporting:
  - Audio storage (`MP3`, `WAV`, `M4A`, `FLAC`, `OGG`, `AAC`, `OPUS`, `WEBM`) inside `PengiVibes/Music` (or `GOOGLE_DRIVE_MUSIC_FOLDER_ID`).
  - HTTP Range (`206`) audio proxy streaming using short-lived 2-hour scoped stream tokens (never making Drive files public!), proxied album thumbnails with gradient fallbacks, and multipart/resumable in-app upload.
  - Persistent `users.json` (Shyam & Penguin profiles + salted `scrypt` password hashes) synced on startup, Drive sync, and `/api/profile` updates.
  - Persistent `state.json` (playlists, favorites, chat history, listening sessions, total shared listening duration, recent tracks, playback queue/position, and per-song play counts/durations/accents) with debounced saves and graceful shutdown flush so free-tier container restarts never lose data.
- **Built-in Sample Tracks**: Ships with 4 playable stereo ambient WAV tracks in `server/sample-tracks/` so synchronized playback, seeking, playlists, visualizer, and chat work immediately before connecting Google Drive.
- **Private Real-Time Chat**: Instant 1-to-1 messaging with typing indicators, double-tick read receipts, emoji picker, timestamps, and responsive mobile drawer.
- **Romantic Shared Experience**: `"Our Songs ❤️"` protected playlist, shared favorites, `"Listening Together ❤️"` live indicator, shared listening duration counter, floating heart animation on new track start, animated Web Audio spectrum visualizer, and fullscreen Now Playing studio.
- **Privacy Policy Page**: Included at `public/privacy.html` (served at `/privacy.html`) for Google OAuth verification.
- **PostgreSQL / Supabase Schema**: Optional DDL + Row Level Security (RLS) policies in `supabase/schema.sql`.

## Local Development

```bash
# 1. Install frontend & backend dependencies
npm install
npm run server:install

# 2. Start the backend server (default http://localhost:8787)
npm run server
# Dev default passwords: Shyam / shyam123, Penguin / penguin123
# (Override via SHYAM_PASSWORD and PENGUIN_PASSWORD)

# 3. Start the Vite frontend in another terminal (http://localhost:5173)
npm run dev
```

## Connecting Google Drive Storage

1. Create/select a Google Cloud project and enable **Google Drive API**.
2. Configure OAuth Consent Screen (you can point Privacy Policy URL to `https://shyam-1952.github.io/PengiVibes/privacy.html`).
3. Create an OAuth Client ID with redirect URI `http://127.0.0.1:53684/callback`.
4. Run:
   ```bash
   cd server
   GOOGLE_DRIVE_CLIENT_ID="your-id" GOOGLE_DRIVE_CLIENT_SECRET="your-secret" node get-drive-token.js
   ```
   *(To read an existing folder you uploaded manually, pass `GOOGLE_DRIVE_SCOPE="https://www.googleapis.com/auth/drive.readonly"` — note that writing `users.json`, `state.json`, and uploading tracks requires the default `drive.file` scope.)*
5. Set these env vars on your server (or Render):
   - `GOOGLE_DRIVE_CLIENT_ID`
   - `GOOGLE_DRIVE_CLIENT_SECRET`
   - `GOOGLE_DRIVE_REFRESH_TOKEN`
   - `GOOGLE_DRIVE_MUSIC_FOLDER_ID` *(optional — auto-creates `PengiVibes/Music`)*
   - `GOOGLE_DRIVE_APP_FOLDER` *(optional — defaults to `PengiVibes`)*
6. Click the **Refresh / Sync** icon in PengiVibes to sync users, app state, and songs!

## Production Deployment

### 1. Backend on Render
Use the included `render.yaml` Blueprint (or create a Web Service with Root Directory `server`, Build Command `npm install`, Start Command `npm start`, Health Check Path `/healthz`). Required env vars:
- `NODE_ENV=production`
- `SHYAM_PASSWORD`
- `PENGUIN_PASSWORD`
- `SESSION_SECRET` (long random string)
- `ALLOWED_ORIGINS` (e.g. `https://shyam-1952.github.io`)
- Google Drive OAuth vars above

`/healthz` returns:
```json
{ "ok": true, "app": "PengiVibes", "driveEnabled": true, "usersDriveSynced": true, "stateDriveSynced": true, "songsCount": 12 }
```

### 2. Frontend on GitHub Pages
`.github/workflows/deploy-pages.yml` builds and deploys `dist/` automatically on pushes to `main`.
1. In GitHub repo **Settings → Pages**, set **Source** to **GitHub Actions**.
2. In **Settings → Secrets and variables → Actions → Variables**, add:
   - `VITE_API_URL` = your Render HTTPS URL (e.g. `https://pengivibes-server.onrender.com`)
   - `VITE_WS_URL` = *(optional — auto-derived as `wss://<host>/ws` from `VITE_API_URL`)*
3. Trigger the **Deploy to GitHub Pages** workflow (or push to `main`).
