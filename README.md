# TogetherTunes

A private, dark-luxury, real-time synchronized music listening room exclusively for **Shyam** and **Penguin**.

## What's Included

- **Strict 2-User Private Auth**: Only `Shyam` and `Penguin` can sign in (no public signup). Salted `scrypt` password hashing, HMAC-SHA256 session tokens, brute-force lockout, origin enforcement, and security headers.
- **Server-Authoritative Real-Time Sync Engine**: WebSocket sync with NTP-style RTT clock offset estimation, monotonic `seq` versioning, periodic 3s drift-correction beacons, automatic reconnect recovery, and live sync/RTT status pill.
- **Google Drive Music Integration**: Backend-only OAuth2 integration (`server/drive.js`) supporting `MP3`, `WAV`, `M4A`, `FLAC`, and `OGG` inside `TogetherTunes/Music` (or `GOOGLE_DRIVE_MUSIC_FOLDER_ID`), HTTP Range (`206`) audio proxy streaming using short-lived 2-hour scoped stream tokens (never making Drive files public!), proxied album thumbnails with graceful gradient fallbacks, and in-app audio upload.
- **Built-in Sample Tracks**: Ships with 4 playable stereo ambient WAV tracks in `server/sample-tracks/` so synchronized playback, seeking, playlists, visualizer, and chat work immediately before connecting Google Drive.
- **Private Real-Time Chat**: Instant 1-to-1 messaging with typing indicators, double-tick read receipts, emoji picker, timestamps, and responsive mobile drawer.
- **Romantic Shared Experience**: `"Our Songs ❤️"` protected playlist, shared favorites, `"Listening Together ❤️"` live indicator, shared listening duration counter, floating heart animation on new track start, animated Web Audio spectrum visualizer, and fullscreen Now Playing studio.
- **PostgreSQL / Supabase Schema**: Complete DDL + Row Level Security (RLS) policies in `supabase/schema.sql`.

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

## Connecting Google Drive Music Storage

1. Create/select a Google Cloud project and enable **Google Drive API**.
2. Create an OAuth Client ID with redirect URI `http://127.0.0.1:53684/callback`.
3. Run:
   ```bash
   cd server
   GOOGLE_DRIVE_CLIENT_ID="your-id" GOOGLE_DRIVE_CLIENT_SECRET="your-secret" node get-drive-token.js
   ```
   *(To read an existing folder you uploaded manually, pass `GOOGLE_DRIVE_SCOPE="https://www.googleapis.com/auth/drive.readonly"`.)*
4. Set these env vars on your server (or Render):
   - `GOOGLE_DRIVE_CLIENT_ID`
   - `GOOGLE_DRIVE_CLIENT_SECRET`
   - `GOOGLE_DRIVE_REFRESH_TOKEN`
   - `GOOGLE_DRIVE_MUSIC_FOLDER_ID` *(optional — auto-creates `TogetherTunes/Music`)*
5. Click the **Refresh / Sync** icon in TogetherTunes to load your songs!

## Production Deployment (Render)

`render.yaml` is pre-configured for the server. Run `npm run build` first (or serve the built `dist/` bundle directly from `server/server.js`!). Required production env vars:
- `SHYAM_PASSWORD`
- `PENGUIN_PASSWORD`
- `SESSION_SECRET`
- `ALLOWED_ORIGINS`
