import crypto from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { Readable } from 'node:stream'
import { fileURLToPath, URL } from 'node:url'
import { WebSocketServer } from 'ws'
import { LocalDatabase } from './db.js'
import { DriveMusicClient, listLocalSampleSongs } from './drive.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const LEGACY_DB_PATH = path.join(__dirname, 'data', 'togethertunes-db.json')
const DEFAULT_DB_PATH = path.join(__dirname, 'data', 'pengivibes-db.json')
const DB_PATH = process.env.PV_DB_PATH || process.env.TT_DB_PATH || DEFAULT_DB_PATH
if (!process.env.PV_DB_PATH && !process.env.TT_DB_PATH && !fs.existsSync(DEFAULT_DB_PATH) && fs.existsSync(LEGACY_DB_PATH)) {
  try {
    fs.mkdirSync(path.dirname(DEFAULT_DB_PATH), { recursive: true })
    fs.copyFileSync(LEGACY_DB_PATH, DEFAULT_DB_PATH)
  } catch (err) {
    console.warn('Could not migrate legacy DB file:', err.message)
  }
}
const SAMPLE_DIR = path.join(__dirname, 'sample-tracks')
const PORT = Number(process.env.PORT || 8787)
const MAX_AUDIO_UPLOAD_BYTES = Number(process.env.MAX_AUDIO_UPLOAD_BYTES || 150 * 1024 * 1024)
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000
const STREAM_TOKEN_TTL_MS = 2 * 60 * 60 * 1000
const AUTH_LOCKOUT_WINDOW_MS = 15 * 60 * 1000
const AUTH_MAX_FAILS_IP = 60
const AUTH_MAX_FAILS_ACCOUNT = 12
const MAX_PASSWORD_LEN = 128
const MAX_WS_MSGS_PER_WINDOW = 40
const WS_FLOOD_WINDOW_MS = 5000
const SERVER_START_MS = Date.now()
const AUDIO_EXT_ALLOWLIST = new Set(['.mp3', '.wav', '.m4a', '.flac', '.ogg', '.aac', '.opus', '.webm'])
const AUDIO_MIME_ALLOWLIST = new Set([
  'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/wave',
  'audio/mp4', 'audio/x-m4a', 'audio/m4a', 'audio/aac', 'audio/flac',
  'audio/x-flac', 'audio/ogg', 'audio/opus', 'audio/webm',
])

const ACCOUNT_IDS = ['Shyam', 'Penguin']
const SHYAM_PASSWORD = process.env.SHYAM_PASSWORD || (process.env.NODE_ENV === 'production' ? '' : 'shyam123')
const PENGUIN_PASSWORD = process.env.PENGUIN_PASSWORD || (process.env.NODE_ENV === 'production' ? '' : 'penguin123')
if (!SHYAM_PASSWORD || !PENGUIN_PASSWORD) {
  throw new Error('Set SHYAM_PASSWORD and PENGUIN_PASSWORD in production before starting PengiVibes.')
}

// Cryptographic key separation via HKDF-SHA256: session tokens and audio stream tokens
// use distinct derived signing keys so neither token class can ever forge the other.
const masterKeyMaterial = crypto
  .createHash('sha256')
  .update(process.env.SESSION_SECRET || `pengivibes-v1\0${SHYAM_PASSWORD}\0${PENGUIN_PASSWORD}`)
  .digest()
const sessionSigningKey = Buffer.from(crypto.hkdfSync('sha256', masterKeyMaterial, Buffer.from('pengivibes-session-salt'), Buffer.from('session-token-v2'), 32))
const streamSigningKey = Buffer.from(crypto.hkdfSync('sha256', masterKeyMaterial, Buffer.from('pengivibes-stream-salt'), Buffer.from('stream-token-v2'), 32))
const DUMMY_SCRYPT_HASH = `${crypto.randomBytes(16).toString('hex')}:${crypto.scryptSync('dummy-timing-guard', Buffer.alloc(16, 1), 64).toString('hex')}`

// Allow all network origins (mobile browsers, PWAs, WebViews, LAN, GitHub Pages).
// All private routes remain strictly protected by HMAC session & stream tokens.
const isAllowedOrigin = () => true

const db = new LocalDatabase(DB_PATH)
const drive = new DriveMusicClient()
const envPasswords = { Shyam: SHYAM_PASSWORD, Penguin: PENGUIN_PASSWORD }
let usersDriveSynced = false
let stateDriveSynced = false
let stateDriveSaveTimer = null
let stateDriveDirty = false
let lastStateDriveSavedAt = 0
const usersSockets = new Map() // userId -> Set<WebSocket>
const authFailIp = new Map()
const authFailAcct = new Map()
const apiRateMap = new Map() // key -> timestamps[]

const safeDecode = raw => {
  try { return decodeURIComponent(raw) } catch { return null }
}

const stripControlChars = (str, maxLen = 2000) =>
  String(str || '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, maxLen)

const checkRateLimit = (map, key, max, windowMs) => {
  const now = Date.now()
  const list = (map.get(key) || []).filter(ts => ts > now - windowMs)
  if (list.length >= max) {
    map.set(key, list)
    return false
  }
  list.push(now)
  map.set(key, list.slice(-Math.max(max + 5, 20)))
  return true
}

const safeLog = (level, event, meta = {}) => {
  const entry = { ts: new Date().toISOString(), level, event, ...meta }
  if (level === 'error') console.error(JSON.stringify(entry))
  else if (level === 'warn') console.warn(JSON.stringify(entry))
  else console.log(JSON.stringify(entry))
}

const constantTimeEqual = (a, b) => {
  const ha = crypto.createHash('sha256').update(String(a)).digest()
  const hb = crypto.createHash('sha256').update(String(b)).digest()
  return crypto.timingSafeEqual(ha, hb)
}

const hashPassword = plain => {
  const salt = crypto.randomBytes(16)
  const derived = crypto.scryptSync(String(plain), salt, 64)
  return `${salt.toString('hex')}:${derived.toString('hex')}`
}

const verifyPasswordHash = (plain, stored) => {
  const [saltHex, hashHex] = String(stored || '').split(':')
  if (!saltHex || !hashHex) return false
  try {
    const actual = crypto.scryptSync(String(plain), Buffer.from(saltHex, 'hex'), 64)
    const expected = Buffer.from(hashHex, 'hex')
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected)
  } catch {
    return false
  }
}

const verifyUserPassword = (userId, plain) => {
  if (typeof plain !== 'string' || plain.length === 0 || plain.length > MAX_PASSWORD_LEN) return false
  const storedHash = db.state.users[userId]?.passwordHash
  if (storedHash) return verifyPasswordHash(plain, storedHash)
  return constantTimeEqual(plain, envPasswords[userId])
}

const resolveUserId = raw => {
  const needle = String(raw || '').trim().toLowerCase()
  if (!needle) return null
  for (const id of ACCOUNT_IDS) {
    if (id.toLowerCase() === needle) return id
    if ((db.state.users[id]?.displayName || id).trim().toLowerCase() === needle) return id
  }
  return null
}

const partnerOf = id => (id === 'Shyam' ? 'Penguin' : 'Shyam')
const getClientIp = req => {
  const fwd = req.headers['x-forwarded-for']
  if (typeof fwd === 'string' && fwd.trim()) return fwd.split(',')[0].trim()
  return req.socket?.remoteAddress || 'unknown'
}

const checkLockout = (map, key, max) => {
  const now = Date.now()
  const list = (map.get(key) || []).filter(ts => ts > now - AUTH_LOCKOUT_WINDOW_MS)
  map.set(key, list)
  if (list.length >= max) {
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((list[0] + AUTH_LOCKOUT_WINDOW_MS - now) / 1000)) }
  }
  return { allowed: true, retryAfterSec: 0 }
}

const recordFail = (ip, acct) => {
  const now = Date.now()
  if (ip) authFailIp.set(ip, [...(authFailIp.get(ip) || []), now].slice(-50))
  if (acct) authFailAcct.set(acct, [...(authFailAcct.get(acct) || []), now].slice(-50))
}

const signToken = (payloadObj, key) => {
  const enriched = {
    iss: 'pengivibes',
    aud: 'pengivibes-client',
    iat: Date.now(),
    jti: crypto.randomUUID(),
    ...payloadObj,
  }
  const payload = Buffer.from(JSON.stringify(enriched)).toString('base64url')
  const sig = crypto.createHmac('sha256', key).update(payload).digest('base64url')
  return `${payload}.${sig}`
}

const verifyToken = (token, key) => {
  if (typeof token !== 'string' || token.length > 2048) return null
  const parts = token.split('.')
  if (parts.length !== 2) return null
  const [payload, sig] = parts
  if (!payload || !sig) return null
  const expected = crypto.createHmac('sha256', key).update(payload).digest('base64url')
  const sb = Buffer.from(sig)
  const eb = Buffer.from(expected)
  if (sb.length !== eb.length || !crypto.timingSafeEqual(sb, eb)) return null
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
    if (!parsed || parsed.iss !== 'pengivibes' || parsed.aud !== 'pengivibes-client') return null
    if (typeof parsed.exp !== 'number' || parsed.exp <= Date.now()) return null
    return parsed
  } catch {
    return null
  }
}

const createSessionToken = userId => signToken({
  purpose: 'session',
  user: userId,
  pv: db.state.users[userId]?.passwordChangedAt || 0,
  exp: Date.now() + SESSION_TTL_MS,
}, sessionSigningKey)

const verifySessionToken = token => {
  const p = verifyToken(token, sessionSigningKey)
  if (!p || p.purpose !== 'session' || !ACCOUNT_IDS.includes(p.user)) return null
  if ((p.pv || 0) < (db.state.users[p.user]?.passwordChangedAt || 0)) return null
  return { user: p.user }
}

const createStreamToken = (userId, songId) => signToken({
  purpose: 'audio_stream',
  user: userId,
  songId,
  exp: Date.now() + STREAM_TOKEN_TTL_MS,
}, streamSigningKey)

const verifyStreamToken = (token, songId) => {
  const p = verifyToken(token, streamSigningKey)
  if (!p || p.purpose !== 'audio_stream' || !ACCOUNT_IDS.includes(p.user) || p.songId !== songId) return null
  return { user: p.user }
}

// Compute authoritative current playback position in seconds
function computePlaybackSnapshot() {
  const pb = db.state.playback
  const now = Date.now()
  const song = db.state.songs.find(s => s.id === pb.songId) || null
  let pos = Number(pb.positionSec) || 0
  if (pb.isPlaying && song) {
    pos += Math.max(0, (now - pb.positionUpdatedAt) / 1000)
    if (song.durationSec && song.durationSec > 0 && pos >= song.durationSec) {
      pos = song.durationSec
    }
  }
  return {
    ...pb,
    positionSec: Number(pos.toFixed(3)),
    serverTime: now,
  }
}

function getPresence() {
  const build = id => {
    const set = usersSockets.get(id)
    let online = false
    let inRoom = false
    let deviceCount = 0
    if (set) {
      for (const s of set) {
        if (s.readyState === 1) {
          online = true
          deviceCount += 1
          if (s.inRoom) inRoom = true
        }
      }
    }
    return {
      id,
      online,
      inRoom,
      deviceCount,
      lastSeenAt: db.state.users[id]?.lastSeenAt || 0,
    }
  }
  const Shyam = build('Shyam')
  const Penguin = build('Penguin')
  const listeningTogether = Shyam.inRoom && Penguin.inRoom && db.state.playback.isPlaying
  return { Shyam, Penguin, listeningTogether, totalTogetherSec: db.state.totalTogetherSec }
}

function decorateSongForUser(song, userId) {
  return {
    id: song.id,
    source: song.source,
    title: song.title,
    artist: song.artist,
    album: song.album,
    category: song.category,
    mimeType: song.mimeType,
    format: song.format,
    sizeBytes: song.sizeBytes,
    durationSec: song.durationSec,
    hasThumbnail: song.hasThumbnail,
    accentFrom: song.accentFrom,
    accentTo: song.accentTo,
    playCount: song.playCount || 0,
    lastPlayedAt: song.lastPlayedAt || null,
    addedBy: song.addedBy || 'Shyam',
    note: song.note || '',
    lyrics: song.lyrics || '',
    streamToken: createStreamToken(userId, song.id),
  }
}

function buildBootstrap(userId) {
  return {
    me: userId,
    users: db.publicUsers(),
    presence: getPresence(),
    songs: db.state.songs.map(s => decorateSongForUser(s, userId)),
    playlists: db.state.playlists,
    favorites: db.state.favorites,
    playback: computePlaybackSnapshot(),
    recentSongIds: db.state.recentSongIds,
    messages: db.state.messages.slice(-150),
    listeningSessions: db.state.listeningSessions.slice(-50),
    theme: db.state.theme || 'aurora',
    driveEnabled: drive.isEnabled(),
    mode: drive.isEnabled() ? 'drive' : 'sample',
  }
}

function ensureHashedPassword(userId) {
  const u = db.state.users[userId]
  if (!u.passwordHash && envPasswords[userId]) {
    u.passwordHash = hashPassword(envPasswords[userId])
    u.passwordChangedAt = u.passwordChangedAt || Date.now()
    u.updatedAt = Date.now()
    return true
  }
  return false
}

function serializeUsersForDrive() {
  const users = {}
  for (const id of ACCOUNT_IDS) {
    ensureHashedPassword(id)
    const u = db.state.users[id]
    users[id] = {
      id,
      displayName: u.displayName || id,
      avatarStyle: ['violet', 'rose', 'indigo', 'emerald'].includes(u.avatarStyle) ? u.avatarStyle : (id === 'Shyam' ? 'violet' : 'rose'),
      bio: u.bio || '',
      passwordHash: u.passwordHash,
      passwordChangedAt: Number(u.passwordChangedAt) || 0,
      lastSeenAt: Number(u.lastSeenAt) || 0,
      updatedAt: Number(u.updatedAt) || Date.now(),
    }
  }
  return {
    version: 1,
    updatedAt: Date.now(),
    users,
  }
}

async function persistUsersToDrive() {
  if (!drive.isEnabled()) return { saved: false, reason: 'drive_disabled' }
  await drive.saveUsersFile(serializeUsersForDrive())
  usersDriveSynced = true
  return { saved: true }
}

async function syncUsersWithDrive({ pushIfMissing = true } = {}) {
  if (!drive.isEnabled()) return { synced: false, reason: 'drive_disabled' }
  const loaded = await drive.loadUsersFile()
  let needsPush = false
  let changedLocal = false

  if (loaded.exists && loaded.data?.users && typeof loaded.data.users === 'object') {
    for (const id of ACCOUNT_IDS) {
      const remote = loaded.data.users[id]
      const local = db.state.users[id]
      if (!remote || typeof remote !== 'object') {
        needsPush = true
        continue
      }
      const remoteHasHash = typeof remote.passwordHash === 'string' && remote.passwordHash.includes(':')
      const remoteUpdatedAt = Number(remote.updatedAt) || 0
      const localUpdatedAt = Number(local.updatedAt) || 0

      if ((remoteHasHash && !local.passwordHash) || remoteUpdatedAt >= localUpdatedAt) {
        if (typeof remote.displayName === 'string' && remote.displayName.trim()) local.displayName = remote.displayName.trim().slice(0, 28)
        if (['violet', 'rose', 'indigo', 'emerald'].includes(remote.avatarStyle)) local.avatarStyle = remote.avatarStyle
        if (typeof remote.bio === 'string') local.bio = remote.bio.trim().slice(0, 100)
        if (remoteHasHash) {
          local.passwordHash = remote.passwordHash
          local.passwordChangedAt = Number(remote.passwordChangedAt) || 0
        }
        local.lastSeenAt = Math.max(Number(local.lastSeenAt) || 0, Number(remote.lastSeenAt) || 0)
        local.updatedAt = Math.max(localUpdatedAt, remoteUpdatedAt)
        changedLocal = true
      } else if (local.passwordHash && localUpdatedAt > remoteUpdatedAt) {
        needsPush = true
      }
      if (!local.passwordHash) {
        ensureHashedPassword(id)
        needsPush = true
        changedLocal = true
      }
    }
  } else {
    for (const id of ACCOUNT_IDS) {
      if (ensureHashedPassword(id)) changedLocal = true
    }
    needsPush = true
  }

  if (changedLocal) db.saveSync()
  if (pushIfMissing && needsPush) {
    await persistUsersToDrive()
    return { synced: true, action: loaded.exists ? 'updated' : 'seeded' }
  }
  usersDriveSynced = true
  return { synced: true, action: 'loaded' }
}

function serializeStateForDrive() {
  return {
    version: 1,
    updatedAt: Number(db.state.stateUpdatedAt) || Date.now(),
    playlists: db.state.playlists,
    favorites: db.state.favorites,
    messages: db.state.messages.slice(-2000),
    listeningSessions: db.state.listeningSessions.slice(-500),
    totalTogetherSec: db.state.totalTogetherSec,
    recentSongIds: db.state.recentSongIds,
    theme: db.state.theme || 'aurora',
    playback: {
      ...db.state.playback,
      isPlaying: false,
      positionSec: computePlaybackSnapshot().positionSec,
      positionUpdatedAt: Date.now(),
    },
    songMeta: db.captureSongMeta(),
    seededOurSongs: Boolean(db.state._seededOurSongs),
  }
}

async function persistStateToDrive() {
  if (!drive.isEnabled()) return { saved: false, reason: 'drive_disabled' }
  stateDriveDirty = false
  if (stateDriveSaveTimer) {
    clearTimeout(stateDriveSaveTimer)
    stateDriveSaveTimer = null
  }
  try {
    await drive.saveStateFile(serializeStateForDrive())
    stateDriveSynced = true
    lastStateDriveSavedAt = Date.now()
    return { saved: true }
  } catch (err) {
    stateDriveDirty = true
    throw err
  }
}

function scheduleStateDriveSave(delayMs = 2000) {
  if (!drive.isEnabled()) return
  stateDriveDirty = true
  if (stateDriveSaveTimer) return
  stateDriveSaveTimer = setTimeout(() => {
    stateDriveSaveTimer = null
    persistStateToDrive().catch(err => {
      console.warn('Could not persist state.json to Google Drive:', err.message)
    })
  }, delayMs)
}

async function syncStateWithDrive({ pushIfMissing = true } = {}) {
  if (!drive.isEnabled()) return { synced: false, reason: 'drive_disabled' }
  if (stateDriveDirty) {
    await persistStateToDrive()
    return { synced: true, action: 'flushed' }
  }
  const loaded = await drive.loadStateFile()
  const localUpdatedAt = Number(db.state.stateUpdatedAt) || 0

  if (loaded.exists && loaded.data && typeof loaded.data === 'object') {
    const remoteUpdatedAt = Number(loaded.data.updatedAt) || 0
    if (remoteUpdatedAt >= localUpdatedAt) {
      db.applyDriveState(loaded.data)
      db.saveSync()
      stateDriveSynced = true
      return { synced: true, action: 'loaded' }
    }
    if (pushIfMissing) {
      await persistStateToDrive()
      return { synced: true, action: 'updated' }
    }
  } else if (pushIfMissing) {
    await persistStateToDrive()
    return { synced: true, action: 'seeded' }
  }
  stateDriveSynced = true
  return { synced: true, action: 'loaded' }
}

async function syncLibrary() {
  if (drive.isEnabled()) {
    const driveSongs = await drive.listSongs()
    if (driveSongs.length > 0) {
      db.upsertSongs(driveSongs)
      return { source: 'drive', count: driveSongs.length }
    }
  }
  const samples = listLocalSampleSongs(SAMPLE_DIR)
  db.upsertSongs(samples)
  return { source: drive.isEnabled() ? 'drive-empty-fallback' : 'sample', count: samples.length }
}

const send = (ws, payload) => {
  if (ws?.readyState === 1) ws.send(JSON.stringify(payload))
}

const sendToUser = (userId, payload, exclude = null) => {
  const set = usersSockets.get(userId)
  if (!set) return 0
  let count = 0
  for (const s of set) {
    if (s !== exclude && s.readyState === 1) {
      send(s, payload)
      count += 1
    }
  }
  return count
}

const broadcastAll = payload => {
  for (const set of usersSockets.values()) {
    for (const s of set) send(s, payload)
  }
}

const broadcastSongs = () => {
  for (const id of ACCOUNT_IDS) {
    sendToUser(id, {
      type: 'library_updated',
      songs: db.state.songs.map(s => decorateSongForUser(s, id)),
      playlists: db.state.playlists,
      favorites: db.state.favorites,
      recentSongIds: db.state.recentSongIds,
      driveEnabled: drive.isEnabled(),
    })
  }
}

const broadcastPresence = () => broadcastAll({ type: 'presence_updated', presence: getPresence() })

function advanceTrack(direction, actorId) {
  const pb = db.state.playback
  const queue = pb.queueSongIds.length ? pb.queueSongIds : db.state.songs.map(s => s.id)
  if (!queue.length) return null
  if (pb.shuffle && direction > 0 && queue.length > 1) {
    const choices = queue.filter(id => id !== pb.songId)
    pb.songId = choices[Math.floor(Math.random() * choices.length)]
  } else {
    const idx = queue.indexOf(pb.songId)
    const nextIdx = idx === -1 ? 0 : (idx + direction + queue.length) % queue.length
    pb.songId = queue[nextIdx]
  }
  pb.positionSec = 0
  pb.positionUpdatedAt = Date.now()
  pb.isPlaying = true
  pb.updatedBy = actorId
  pb.seq += 1
  db.recordSongPlayed(pb.songId)
  db.markStateChanged()
  db.scheduleSave()
  scheduleStateDriveSave()
  return pb.songId
}

const AUDIO_CACHE_DIR = path.join(os.tmpdir(), 'pengivibes-audio-cache')
const MAX_AUDIO_CACHE_BYTES = Number(process.env.MAX_AUDIO_CACHE_BYTES || 250 * 1024 * 1024)
const audioCacheInflight = new Map() // driveFileId -> Promise<string | null>
try { fs.mkdirSync(AUDIO_CACHE_DIR, { recursive: true }) } catch { /* ignore */ }

function cachedAudioPath(driveFileId) {
  const safe = String(driveFileId || '').replace(/[^a-zA-Z0-9_-]/g, '')
  return path.join(AUDIO_CACHE_DIR, `${safe}.bin`)
}

function pruneAudioCache() {
  try {
    const entries = fs.readdirSync(AUDIO_CACHE_DIR)
      .filter(n => n.endsWith('.bin'))
      .map(name => {
        const p = path.join(AUDIO_CACHE_DIR, name)
        const st = fs.statSync(p)
        return { p, size: st.size, mtimeMs: st.mtimeMs }
      })
      .sort((a, b) => a.mtimeMs - b.mtimeMs)
    let total = entries.reduce((s, e) => s + e.size, 0)
    while (total > MAX_AUDIO_CACHE_BYTES && entries.length > 0) {
      const oldest = entries.shift()
      try { fs.unlinkSync(oldest.p); total -= oldest.size } catch { /* ignore */ }
    }
  } catch { /* ignore */ }
}

function warmAudioCache(driveFileId, maxSizeBytes = 60 * 1024 * 1024) {
  const target = cachedAudioPath(driveFileId)
  if (fs.existsSync(target) || audioCacheInflight.has(driveFileId)) return
  if (maxSizeBytes && maxSizeBytes > 60 * 1024 * 1024) return
  const task = (async () => {
    const tmp = `${target}.${process.pid}.${Date.now()}.tmp`
    try {
      const info = await drive.openAudioStream(driveFileId)
      if (!info || !info.webStream) return
      const out = fs.createWriteStream(tmp)
      const reader = Readable.fromWeb(info.webStream)
      await new Promise((resolve, reject) => {
        reader.pipe(out)
        reader.on('error', reject)
        out.on('error', reject)
        out.on('finish', resolve)
      })
      fs.renameSync(tmp, target)
      pruneAudioCache()
    } catch {
      try { fs.unlinkSync(tmp) } catch { /* ignore */ }
    } finally {
      audioCacheInflight.delete(driveFileId)
    }
  })()
  audioCacheInflight.set(driveFileId, task)
}

function setSecurityHeaders(req, res, requestId) {
  if (requestId) res.setHeader('X-Request-Id', requestId)
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none')
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), interest-cohort=()')
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
  }
  // Required for cross-origin mobile/desktop audio & thumbnail streaming from GitHub Pages/PWA
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin')
  const origin = req.headers.origin
  res.setHeader('Access-Control-Allow-Origin', origin || '*')
  res.setHeader('Vary', 'Origin')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS, HEAD')
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, Range')
  res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Content-Length, Accept-Ranges, X-Request-Id')
  res.setHeader('Access-Control-Max-Age', '86400')
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': String(Buffer.byteLength(body)),
    'Cache-Control': 'no-store',
  })
  res.end(body)
}

const readBody = (req, maxBytes = 64 * 1024) => new Promise((resolve, reject) => {
  const chunks = []
  let total = 0
  req.on('data', chunk => {
    total += chunk.length
    if (total > maxBytes) { req.destroy(); reject(Object.assign(new Error('Payload too large'), { statusCode: 413 })); return }
    chunks.push(chunk)
  })
  req.on('end', () => resolve(Buffer.concat(chunks)))
  req.on('error', reject)
})

const readJson = async (req, res, maxBytes = 64 * 1024) => {
  try {
    const raw = (await readBody(req, maxBytes)).toString('utf8')
    return JSON.parse(raw || '{}')
  } catch (err) {
    sendJson(res, err?.statusCode || 400, { error: err?.statusCode === 413 ? 'Payload too large' : 'Invalid JSON' })
    return null
  }
}

const streamToTempFile = (req, maxBytes) => new Promise((resolve, reject) => {
  const tempPath = path.join(os.tmpdir(), `pv-upload-${crypto.randomUUID()}.bin`)
  const out = fs.createWriteStream(tempPath)
  let total = 0
  let failed = false
  const fail = err => {
    if (failed) return
    failed = true
    out.destroy()
    fs.unlink(tempPath, () => undefined)
    reject(err)
  }
  req.on('data', chunk => {
    total += chunk.length
    if (total > maxBytes) { req.destroy(); fail(Object.assign(new Error('Audio file exceeds upload limit'), { statusCode: 413 })); return }
    if (!out.write(chunk)) { req.pause(); out.once('drain', () => { if (!failed) req.resume() }) }
  })
  req.on('end', () => { if (!failed) out.end(() => resolve({ filePath: tempPath, totalSize: total })) })
  req.on('error', fail)
  out.on('error', fail)
})

function streamLocalFileWithRange(req, res, filePath, contentType) {
  const stat = fs.statSync(filePath)
  const total = stat.size
  const range = req.headers.range
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range)
    if (!match) { res.writeHead(416, { 'Content-Range': `bytes */${total}` }).end(); return }
    const start = match[1] ? Number(match[1]) : 0
    const end = match[2] ? Math.min(total - 1, Number(match[2])) : total - 1
    if (start >= total || start > end) { res.writeHead(416, { 'Content-Range': `bytes */${total}` }).end(); return }
    res.writeHead(206, {
      'Content-Type': contentType,
      'Content-Length': String(end - start + 1),
      'Content-Range': `bytes ${start}-${end}/${total}`,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'private, max-age=86400, immutable',
      'Cross-Origin-Resource-Policy': 'cross-origin',
    })
    fs.createReadStream(filePath, { start, end }).pipe(res)
  } else {
    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': String(total),
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'private, max-age=86400, immutable',
      'Cross-Origin-Resource-Policy': 'cross-origin',
    })
    fs.createReadStream(filePath).pipe(res)
  }
}

const server = http.createServer(async (req, res) => {
  const requestId = crypto.randomUUID().slice(0, 12)
  setSecurityHeaders(req, res, requestId)
  try {
    if (req.method === 'OPTIONS') {
      res.writeHead(204).end(); return
    }

    let parsedUrl
    try { parsedUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`) }
    catch { sendJson(res, 400, { error: 'Invalid URL', requestId }); return }
    const pathname = parsedUrl.pathname

    if (req.method === 'GET' && (pathname === '/' || pathname === '/healthz')) {
      let cacheBytes = 0
      try {
        for (const f of fs.readdirSync(AUDIO_CACHE_DIR)) {
          if (f.endsWith('.bin')) cacheBytes += fs.statSync(path.join(AUDIO_CACHE_DIR, f)).size
        }
      } catch { /* ignore */ }
      sendJson(res, 200, {
        ok: true,
        app: 'PengiVibes',
        version: '2.0.0',
        uptimeSec: Math.floor((Date.now() - SERVER_START_MS) / 1000),
        driveEnabled: drive.isEnabled(),
        usersDriveSynced,
        stateDriveSynced,
        songsCount: db.state.songs.length,
        activeConnections: wss.clients.size,
        cacheBytes,
      })
      return
    }

    if (req.method === 'POST' && pathname === '/api/auth/login') {
      const ip = getClientIp(req)
      const body = await readJson(req, res, 8 * 1024)
      if (!body) return
      const userId = resolveUserId(body.username)
      const lockIp = checkLockout(authFailIp, ip, AUTH_MAX_FAILS_IP)
      const lockAcct = userId ? checkLockout(authFailAcct, userId, AUTH_MAX_FAILS_ACCOUNT) : { allowed: true }
      if (!lockIp.allowed || !lockAcct.allowed) {
        safeLog('warn', 'auth_lockout', { ip, userId: userId || 'unknown', requestId })
        sendJson(res, 429, { error: 'Too many failed attempts. Please wait before trying again.', requestId }); return
      }
      const pw = typeof body.password === 'string' ? body.password : ''
      if (!userId) {
        // Constant-time dummy scrypt to prevent account-name timing side channel
        verifyPasswordHash(pw.slice(0, MAX_PASSWORD_LEN), DUMMY_SCRYPT_HASH)
        recordFail(ip, null)
        sendJson(res, 401, { error: 'Only Shyam and Penguin can enter this private room.', requestId }); return
      }
      if (!pw || !verifyUserPassword(userId, pw)) {
        recordFail(ip, userId)
        safeLog('warn', 'auth_failed', { ip, userId, requestId })
        sendJson(res, 401, { error: 'Only Shyam and Penguin can enter this private room.', requestId }); return
      }
      authFailAcct.delete(userId)
      db.state.users[userId].lastSeenAt = Date.now()
      db.scheduleSave()
      const token = createSessionToken(userId)
      safeLog('info', 'auth_success', { ip, userId, requestId })
      sendJson(res, 200, { ok: true, user: userId, token, bootstrap: buildBootstrap(userId) })
      return
    }

    // Audio & Thumbnail streaming use short-lived scoped stream tokens in query strings
    if (req.method === 'GET' && (pathname.startsWith('/api/audio/') || pathname.startsWith('/api/thumb/'))) {
      const isAudio = pathname.startsWith('/api/audio/')
      const songId = safeDecode(pathname.slice(isAudio ? '/api/audio/'.length : '/api/thumb/'.length))
      if (!songId) { sendJson(res, 400, { error: 'Invalid song ID', requestId }); return }
      const qToken = parsedUrl.searchParams.get('token') || ''
      const authHeader = req.headers.authorization || ''
      const session = (authHeader.startsWith('Bearer ') ? verifySessionToken(authHeader.slice(7).trim()) : null)
        || verifyStreamToken(qToken, songId)
      if (!session) { sendJson(res, 401, { error: 'Unauthorized stream token', requestId }); return }

    const song = db.state.songs.find(s => s.id === songId)
    if (!song) { sendJson(res, 404, { error: 'Song not found' }); return }

    if (!isAudio) {
      if (song.source !== 'drive' || !song.driveFileId) { res.writeHead(404).end(); return }
      try {
        const thumb = await drive.fetchThumbnail(song.driveFileId)
        if (!thumb) { res.writeHead(404).end(); return }
        res.writeHead(200, { 'Content-Type': thumb.contentType, 'Cache-Control': 'private, max-age=86400' })
        res.end(thumb.buffer)
      } catch { res.writeHead(502).end() }
      return
    }

    if (song.source === 'sample') {
      const safeFile = path.basename(song.fileName || '')
      const fullPath = path.join(SAMPLE_DIR, safeFile)
      if (!fs.existsSync(fullPath)) { sendJson(res, 404, { error: 'Sample file missing' }); return }
      streamLocalFileWithRange(req, res, fullPath, song.mimeType || 'audio/wav')
      return
    }

    // Serve from local SSD cache for instant zero-buffer seeking & dual-user sync
    const cachedPath = cachedAudioPath(song.driveFileId)
    if (fs.existsSync(cachedPath)) {
      try {
        const now = new Date()
        fs.utimes(cachedPath, now, now, () => undefined)
        streamLocalFileWithRange(req, res, cachedPath, song.mimeType || 'audio/mpeg')
        return
      } catch { /* fall through to Drive stream */ }
    }

    try {
      const info = await drive.openAudioStream(song.driveFileId, req.headers.range)
      if (!info || !info.webStream) { sendJson(res, 404, { error: 'Drive audio not found' }); return }
      const headers = {
        'Content-Type': info.contentType,
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'private, max-age=86400, immutable',
        'Cross-Origin-Resource-Policy': 'cross-origin',
      }
      if (info.contentLength) headers['Content-Length'] = info.contentLength
      if (info.contentRange) headers['Content-Range'] = info.contentRange
      res.writeHead(info.status, headers)
      const stream = Readable.fromWeb(info.webStream)
      res.on('close', () => { if (!res.writableEnded) stream.destroy() })
      stream.on('error', () => { if (!res.headersSent) res.writeHead(502); res.end() })
      stream.pipe(res)
      // Warm local cache in background for both listeners & instant seeking
      warmAudioCache(song.driveFileId, song.sizeBytes || 0)
    } catch (err) {
      if (!res.headersSent) sendJson(res, 502, { error: err.message || 'Drive streaming error' })
      else res.end()
    }
    return
  }

  // All remaining /api/* routes require a Bearer session token
  if (pathname.startsWith('/api/')) {
    const auth = req.headers.authorization || ''
    const session = auth.startsWith('Bearer ') ? verifySessionToken(auth.slice(7).trim()) : null
    if (!session) { sendJson(res, 401, { error: 'Unauthorized' }); return }
    const userId = session.user

    if (req.method === 'GET' && pathname === '/api/bootstrap') {
      sendJson(res, 200, buildBootstrap(userId)); return
    }

    if (req.method === 'GET' && pathname.startsWith('/api/audio-token/')) {
      const songId = safeDecode(pathname.slice('/api/audio-token/'.length))
      if (!songId) { sendJson(res, 400, { error: 'songId required', requestId }); return }
      sendJson(res, 200, { songId, streamToken: createStreamToken(userId, songId) }); return
    }

    if (req.method === 'POST' && pathname === '/api/drive/sync') {
      if (!checkRateLimit(apiRateMap, `sync:${userId}`, 10, 60_000)) {
        sendJson(res, 429, { error: 'Sync rate limit reached. Try again in a minute.', requestId }); return
      }
      try {
        const usersSync = await syncUsersWithDrive().catch(err => ({ synced: false, error: err.message }))
        const stateSync = await syncStateWithDrive().catch(err => ({ synced: false, error: err.message }))
        const result = await syncLibrary()
        broadcastSongs()
        sendJson(res, 200, { ok: true, ...result, usersSync, stateSync, songs: db.state.songs.map(s => decorateSongForUser(s, userId)) })
      } catch (err) {
        sendJson(res, 502, { error: err.message || 'Drive sync failed' })
      }
      return
    }

    if (req.method === 'POST' && pathname === '/api/songs/upload') {
      if (!drive.isEnabled()) {
        sendJson(res, 503, { error: 'Connect Google Drive env vars on the server to upload songs.' }); return
      }
      if (!checkRateLimit(apiRateMap, `upload:${userId}`, 20, 60_000)) {
        sendJson(res, 429, { error: 'Upload rate limit reached. Please wait a moment.', requestId }); return
      }
      const rawName = path.basename(String(parsedUrl.searchParams.get('name') || 'track.mp3'))
      const ext = path.extname(rawName).toLowerCase()
      const rawMime = String(parsedUrl.searchParams.get('mimeType') || req.headers['content-type'] || '').split(';')[0].trim().toLowerCase()
      if (!AUDIO_EXT_ALLOWLIST.has(ext) && !AUDIO_MIME_ALLOWLIST.has(rawMime)) {
        sendJson(res, 415, { error: 'Only audio files (MP3, WAV, M4A, FLAC, OGG, AAC, OPUS, WEBM) are allowed.', requestId }); return
      }
      const resolvedMime = AUDIO_MIME_ALLOWLIST.has(rawMime) ? rawMime : 'audio/mpeg'
      let temp = null
      try {
        temp = await streamToTempFile(req, MAX_AUDIO_UPLOAD_BYTES)
        if (temp.totalSize < 64) {
          sendJson(res, 400, { error: 'Uploaded file appears empty or corrupt.', requestId }); return
        }
        const song = await drive.uploadAudioFromFile({
          fileName: stripControlChars(rawName, 140) || 'track.mp3',
          mimeType: resolvedMime,
          filePath: temp.filePath,
          totalSize: temp.totalSize,
          title: stripControlChars(parsedUrl.searchParams.get('title') || '', 80),
          artist: stripControlChars(parsedUrl.searchParams.get('artist') || '', 80),
          album: stripControlChars(parsedUrl.searchParams.get('album') || '', 80),
          category: stripControlChars(parsedUrl.searchParams.get('category') || '', 40),
          uploadedBy: userId,
        })
        if (!db.state.songs.some(s => s.id === song.id)) {
          db.state.songs.push({ ...song, playCount: 0, lastPlayedAt: null, accentFrom: '#7c3aed', accentTo: '#ec4899' })
        }
        db.captureSongMeta()
        db.markStateChanged()
        db.scheduleSave()
        scheduleStateDriveSave()
        broadcastSongs()
        sendJson(res, 200, { ok: true, song: decorateSongForUser(song, userId) })
      } catch (err) {
        sendJson(res, err.statusCode || 502, { error: err.message || 'Upload failed' })
      } finally {
        if (temp?.filePath) fs.unlink(temp.filePath, () => undefined)
      }
      return
    }

    if (req.method === 'PATCH' && pathname.match(/^\/api\/songs\/[^/]+$/)) {
      const songId = decodeURIComponent(pathname.slice('/api/songs/'.length))
      const body = await readJson(req, res, 128 * 1024)
      if (!body) return
      const existing = db.state.songs.find(s => s.id === songId)
      if (!existing) { sendJson(res, 404, { error: 'Song not found' }); return }
      const updated = db.updateSong(songId, body)
      if (existing.source === 'drive' && existing.driveFileId && drive.isEnabled() && (body.title !== undefined || body.artist !== undefined || body.album !== undefined || body.category !== undefined)) {
        drive.updateSongMetadata(existing.driveFileId, {
          title: updated.title,
          artist: updated.artist,
          album: updated.album,
          category: updated.category,
        }).catch(err => console.warn('Could not sync Drive appProperties:', err.message))
      }
      scheduleStateDriveSave()
      broadcastSongs()
      sendJson(res, 200, { ok: true, song: decorateSongForUser(updated, userId) })
      return
    }

    if (req.method === 'DELETE' && pathname.match(/^\/api\/songs\/[^/]+$/)) {
      const songId = safeDecode(pathname.slice('/api/songs/'.length))
      if (!songId) { sendJson(res, 400, { error: 'Invalid song ID', requestId }); return }
      const existing = db.state.songs.find(s => s.id === songId)
      if (!existing) { sendJson(res, 404, { error: 'Song not found' }); return }
      if (existing.source !== 'drive') {
        sendJson(res, 403, { error: 'Built-in sample tracks cannot be deleted.' }); return
      }
      if (existing.driveFileId && drive.isEnabled()) {
        try { await drive.trashSong(existing.driveFileId) }
        catch (err) { sendJson(res, 502, { error: err.message || 'Could not delete file from Google Drive' }); return }
        drive.metaCache?.delete(existing.driveFileId)
        try { fs.unlinkSync(cachedAudioPath(existing.driveFileId)) } catch { /* ignore */ }
      }
      db.removeSong(songId)
      scheduleStateDriveSave()
      broadcastSongs()
      broadcastAll({ type: 'playback_sync', playback: computePlaybackSnapshot(), actor: userId, action: 'queue_update', trackChanged: false, recentSongIds: db.state.recentSongIds })
      sendJson(res, 200, { ok: true })
      return
    }

    if (req.method === 'POST' && pathname === '/api/theme') {
      const body = await readJson(req, res)
      if (!body) return
      const theme = db.setTheme(body.theme)
      if (!theme) { sendJson(res, 400, { error: 'Invalid theme' }); return }
      scheduleStateDriveSave()
      broadcastAll({ type: 'theme_updated', theme, by: userId })
      sendJson(res, 200, { ok: true, theme })
      return
    }

    if (req.method === 'POST' && pathname === '/api/favorites/toggle') {
      const body = await readJson(req, res)
      if (!body) return
      if (typeof body.songId !== 'string' || !db.state.songs.some(s => s.id === body.songId)) {
        sendJson(res, 404, { error: 'Song not found', requestId }); return
      }
      const result = db.toggleFavorite(userId, body.songId)
      scheduleStateDriveSave()
      broadcastAll({ type: 'favorites_updated', favorites: result.favorites })
      sendJson(res, 200, { ok: true, ...result }); return
    }

    if (req.method === 'POST' && pathname === '/api/playlists') {
      const body = await readJson(req, res)
      if (!body) return
      if (!body.name?.trim()) { sendJson(res, 400, { error: 'Playlist name required' }); return }
      const playlist = db.createPlaylist({ name: body.name, description: body.description, createdBy: userId })
      scheduleStateDriveSave()
      broadcastAll({ type: 'playlists_updated', playlists: db.state.playlists })
      sendJson(res, 200, { ok: true, playlist }); return
    }

    if (req.method === 'PATCH' && pathname.startsWith('/api/playlists/')) {
      const id = decodeURIComponent(pathname.slice('/api/playlists/'.length))
      const body = await readJson(req, res)
      if (!body) return
      const playlist = db.updatePlaylist(id, body)
      if (!playlist) { sendJson(res, 404, { error: 'Playlist not found' }); return }
      scheduleStateDriveSave()
      broadcastAll({ type: 'playlists_updated', playlists: db.state.playlists })
      sendJson(res, 200, { ok: true, playlist }); return
    }

    if (req.method === 'DELETE' && pathname.match(/^\/api\/playlists\/[^/]+$/)) {
      const id = decodeURIComponent(pathname.slice('/api/playlists/'.length))
      const r = db.deletePlaylist(id)
      if (r.protected) { sendJson(res, 403, { error: 'Our Songs ❤️ is a protected shared playlist.' }); return }
      if (!r.deleted) { sendJson(res, 404, { error: 'Playlist not found' }); return }
      scheduleStateDriveSave()
      broadcastAll({ type: 'playlists_updated', playlists: db.state.playlists })
      sendJson(res, 200, { ok: true }); return
    }

    if (req.method === 'POST' && pathname.match(/^\/api\/playlists\/[^/]+\/songs$/)) {
      const id = decodeURIComponent(pathname.split('/')[3])
      const body = await readJson(req, res)
      if (!body) return
      const playlist = db.addSongToPlaylist(id, body.songId)
      if (!playlist) { sendJson(res, 404, { error: 'Playlist or song not found' }); return }
      scheduleStateDriveSave()
      broadcastAll({ type: 'playlists_updated', playlists: db.state.playlists })
      sendJson(res, 200, { ok: true, playlist }); return
    }

    if (req.method === 'DELETE' && pathname.match(/^\/api\/playlists\/[^/]+\/songs\/[^/]+$/)) {
      const parts = pathname.split('/')
      const plId = decodeURIComponent(parts[3])
      const songId = decodeURIComponent(parts[5])
      const playlist = db.removeSongFromPlaylist(plId, songId)
      if (!playlist) { sendJson(res, 404, { error: 'Playlist not found' }); return }
      scheduleStateDriveSave()
      broadcastAll({ type: 'playlists_updated', playlists: db.state.playlists })
      sendJson(res, 200, { ok: true, playlist }); return
    }

    if (req.method === 'POST' && pathname === '/api/profile') {
      const body = await readJson(req, res)
      if (!body) return
      const u = db.state.users[userId]
      const prev = { ...u }
      if (typeof body.displayName === 'string' && body.displayName.trim()) {
        u.displayName = body.displayName.trim().slice(0, 28)
      }
      if (typeof body.bio === 'string') u.bio = body.bio.trim().slice(0, 100)
      if (['violet', 'rose', 'indigo', 'emerald'].includes(body.avatarStyle)) u.avatarStyle = body.avatarStyle
      if (typeof body.newPassword === 'string' && body.newPassword) {
        if (body.newPassword.length < 6 || body.newPassword.length > MAX_PASSWORD_LEN) {
          sendJson(res, 400, { error: 'Password must be between 6 and 128 characters.', requestId }); return
        }
        if (!verifyUserPassword(userId, String(body.currentPassword || ''))) {
          sendJson(res, 403, { error: 'Current password is incorrect.', requestId }); return
        }
        u.passwordHash = hashPassword(body.newPassword)
        u.passwordChangedAt = Date.now()
      }
      u.updatedAt = Date.now()
      let usersSavedToDrive = false
      if (drive.isEnabled()) {
        try {
          await persistUsersToDrive()
          usersSavedToDrive = true
        } catch (err) {
          safeLog('warn', 'users_drive_persist_failed', { error: err.message, requestId })
          if (body.newPassword) {
            db.state.users[userId] = prev
            sendJson(res, 502, { error: 'Password could not be saved to Google Drive. Please try again.', requestId }); return
          }
        }
      }
      db.saveSync()
      // Revoke all existing WebSocket sessions for this user immediately on password rotation
      if (body.newPassword) {
        const active = usersSockets.get(userId)
        if (active) {
          for (const s of active) {
            try { s.close(4001, 'Password updated') } catch { /* ignore */ }
          }
        }
        safeLog('info', 'password_rotated', { userId, requestId })
      }
      broadcastAll({ type: 'users_updated', users: db.publicUsers() })
      const newToken = body.newPassword ? createSessionToken(userId) : undefined
      sendJson(res, 200, { ok: true, users: db.publicUsers(), usersSavedToDrive, ...(newToken ? { token: newToken } : {}) })
      return
    }

    sendJson(res, 404, { error: 'Not found', requestId })
    return
  }

  // Serve built frontend static assets in production (dist/) with strict path-traversal guard
  const distDir = path.resolve(__dirname, '..', 'dist')
  if (req.method === 'GET' && fs.existsSync(distDir)) {
    const safeRel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '')
    const candidate = path.resolve(distDir, safeRel)
    if ((candidate === distDir || candidate.startsWith(distDir + path.sep)) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      const ext = path.extname(candidate).toLowerCase()
      const mimeMap = {
        '.html': 'text/html; charset=utf-8',
        '.js': 'application/javascript; charset=utf-8',
        '.css': 'text/css; charset=utf-8',
        '.svg': 'image/svg+xml',
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.webp': 'image/webp',
        '.ico': 'image/x-icon',
        '.woff2': 'font/woff2',
        '.json': 'application/json; charset=utf-8',
        '.webmanifest': 'application/manifest+json; charset=utf-8',
        '.txt': 'text/plain; charset=utf-8',
      }
      res.writeHead(200, { 'Content-Type': mimeMap[ext] || 'application/octet-stream' })
      fs.createReadStream(candidate).pipe(res)
      return
    }
    const indexHtml = path.join(distDir, 'index.html')
    if (fs.existsSync(indexHtml)) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      fs.createReadStream(indexHtml).pipe(res)
      return
    }
  }

  sendJson(res, 404, { error: 'Not found', requestId })
  } catch (err) {
    safeLog('error', 'unhandled_http_error', { requestId, method: req.method, url: req.url, error: err?.message || String(err) })
    if (!res.headersSent) sendJson(res, 500, { error: 'Internal server error', requestId })
    else res.end()
  }
})

server.requestTimeout = 120_000
server.headersTimeout = 30_000
server.keepAliveTimeout = 65_000

const wss = new WebSocketServer({
  server,
  path: '/ws',
  maxPayload: 256 * 1024,
  verifyClient: (info, cb) => {
    if (info.origin && !isAllowedOrigin(info.origin)) { cb(false, 403, 'Origin not allowed'); return }
    cb(true)
  },
})

wss.on('connection', ws => {
  let userId = null
  let msgTimestamps = []
  ws.isAlive = true
  ws.inRoom = false
  const authTimer = setTimeout(() => { if (!userId && ws.readyState === 1) ws.close(4001, 'Auth timeout') }, 15_000)

  ws.on('pong', () => { ws.isAlive = true })

  ws.on('message', raw => {
    const nowTs = Date.now()
    msgTimestamps = msgTimestamps.filter(t => t > nowTs - WS_FLOOD_WINDOW_MS)
    if (msgTimestamps.length >= MAX_WS_MSGS_PER_WINDOW) {
      safeLog('warn', 'ws_flood_guard', { userId: userId || 'anon' })
      return
    }
    msgTimestamps.push(nowTs)
    let msg
    try { msg = JSON.parse(raw.toString()) } catch { return }
    if (!msg || typeof msg !== 'object') return

    if (msg.type === 'ping') {
      send(ws, { type: 'pong', clientTs: msg.clientTs || 0, serverTs: Date.now() })
      return
    }

    if (msg.type === 'auth') {
      const verified = verifySessionToken(msg.token)
      if (!verified) { send(ws, { type: 'auth_error', error: 'Invalid session' }); ws.close(4001); return }
      clearTimeout(authTimer)
      userId = verified.user
      ws.inRoom = Boolean(msg.inRoom)
      if (!usersSockets.has(userId)) usersSockets.set(userId, new Set())
      usersSockets.get(userId).add(ws)
      db.state.users[userId].lastSeenAt = Date.now()
      db.scheduleSave()

      const { changedIds, deliveredAt } = db.markMessagesDelivered(userId)
      if (changedIds.length) {
        sendToUser(partnerOf(userId), { type: 'chat_delivered', messageIds: changedIds, deliveredAt })
      }
      send(ws, { type: 'init', ...buildBootstrap(userId), serverTime: Date.now() })
      broadcastPresence()
      return
    }

    if (!userId) return

    if (msg.type === 'room_state') {
      ws.inRoom = Boolean(msg.inRoom)
      broadcastPresence()
      return
    }

    if (msg.type === 'playback_action') {
      const pb = db.state.playback
      const now = Date.now()
      const currentSnap = computePlaybackSnapshot()
      const action = msg.action
      let trackChanged = false

      if (action === 'play') {
        if (!pb.songId && db.state.songs.length) pb.songId = db.state.songs[0].id
        if (typeof msg.positionSec === 'number' && Number.isFinite(msg.positionSec)) {
          pb.positionSec = Math.max(0, msg.positionSec)
        } else {
          pb.positionSec = currentSnap.positionSec
        }
        pb.isPlaying = true
        pb.positionUpdatedAt = now
      } else if (action === 'pause') {
        pb.positionSec = typeof msg.positionSec === 'number' && Number.isFinite(msg.positionSec)
          ? Math.max(0, msg.positionSec)
          : currentSnap.positionSec
        pb.isPlaying = false
        pb.positionUpdatedAt = now
      } else if (action === 'seek') {
        const song = db.state.songs.find(s => s.id === pb.songId)
        const target = Math.max(0, Number(msg.positionSec) || 0)
        pb.positionSec = song?.durationSec ? Math.min(song.durationSec, target) : target
        pb.positionUpdatedAt = now
      } else if (action === 'load' && typeof msg.songId === 'string') {
        const exists = db.state.songs.some(s => s.id === msg.songId)
        if (!exists) return
        trackChanged = pb.songId !== msg.songId
        pb.songId = msg.songId
        pb.playlistId = typeof msg.playlistId === 'string' ? msg.playlistId : null
        if (Array.isArray(msg.queueSongIds) && msg.queueSongIds.length) {
          const validSet = new Set(db.state.songs.map(s => s.id))
          pb.queueSongIds = msg.queueSongIds.filter(id => validSet.has(id))
        }
        pb.positionSec = 0
        pb.positionUpdatedAt = now
        pb.isPlaying = msg.autoPlay !== false
        db.recordSongPlayed(msg.songId)
      } else if (action === 'next') {
        trackChanged = Boolean(advanceTrack(1, userId))
      } else if (action === 'prev') {
        if (currentSnap.positionSec > 4) {
          pb.positionSec = 0
          pb.positionUpdatedAt = now
        } else {
          trackChanged = Boolean(advanceTrack(-1, userId))
        }
      } else if (action === 'shuffle') {
        pb.shuffle = Boolean(msg.shuffle)
      } else if (action === 'repeat' && ['off', 'all', 'one'].includes(msg.repeatMode)) {
        pb.repeatMode = msg.repeatMode
      } else if (action === 'play_next' && typeof msg.songId === 'string') {
        if (!db.state.songs.some(s => s.id === msg.songId)) return
        const baseQ = pb.queueSongIds.length ? [...pb.queueSongIds] : db.state.songs.map(s => s.id)
        const filtered = baseQ.filter(id => id !== msg.songId)
        const curIdx = filtered.indexOf(pb.songId)
        filtered.splice(curIdx >= 0 ? curIdx + 1 : 0, 0, msg.songId)
        pb.queueSongIds = filtered
      } else if (action === 'queue_add' && typeof msg.songId === 'string') {
        if (!db.state.songs.some(s => s.id === msg.songId)) return
        const baseQ = pb.queueSongIds.length ? [...pb.queueSongIds] : db.state.songs.map(s => s.id)
        if (!baseQ.includes(msg.songId)) baseQ.push(msg.songId)
        pb.queueSongIds = baseQ
      } else if (action === 'queue_remove' && typeof msg.songId === 'string') {
        if (msg.songId === pb.songId) return
        pb.queueSongIds = pb.queueSongIds.filter(id => id !== msg.songId)
      } else if (action === 'queue_move' && typeof msg.songId === 'string' && (msg.dir === -1 || msg.dir === 1)) {
        const baseQ = pb.queueSongIds.length ? [...pb.queueSongIds] : db.state.songs.map(s => s.id)
        const idx = baseQ.indexOf(msg.songId)
        const target = idx + msg.dir
        if (idx < 0 || target < 0 || target >= baseQ.length) return
        const tmp = baseQ[idx]
        baseQ[idx] = baseQ[target]
        baseQ[target] = tmp
        pb.queueSongIds = baseQ
      } else if (action === 'ended') {
        // Ignore duplicate 'ended' events emitted by both users simultaneously
        if (typeof msg.seq === 'number' && msg.seq !== pb.seq) return
        if (pb.repeatMode === 'one') {
          pb.positionSec = 0
          pb.positionUpdatedAt = now
          pb.isPlaying = true
        } else if (pb.repeatMode === 'all') {
          trackChanged = Boolean(advanceTrack(1, userId))
        } else {
          const queue = pb.queueSongIds.length ? pb.queueSongIds : db.state.songs.map(s => s.id)
          const idx = queue.indexOf(pb.songId)
          if (idx >= 0 && idx < queue.length - 1) trackChanged = Boolean(advanceTrack(1, userId))
          else { pb.isPlaying = false; pb.positionSec = 0; pb.positionUpdatedAt = now }
        }
      } else {
        return
      }

      pb.updatedBy = userId
      pb.seq += 1
      db.markStateChanged()
      db.scheduleSave()
      scheduleStateDriveSave()
      broadcastAll({
        type: 'playback_sync',
        playback: computePlaybackSnapshot(),
        actor: userId,
        action,
        trackChanged,
        recentSongIds: db.state.recentSongIds,
      })
      broadcastPresence()
      return
    }

    if (msg.type === 'chat_send') {
      const text = String(msg.body || '').trim()
      const sharedSongId = typeof msg.sharedSongId === 'string' && db.state.songs.some(s => s.id === msg.sharedSongId) ? msg.sharedSongId : undefined
      if (!text && !sharedSongId) return
      const partner = partnerOf(userId)
      const partnerOnline = Boolean(usersSockets.get(partner)?.size)
      const entry = db.appendMessage({
        senderId: userId,
        recipientId: partner,
        body: text || 'Listen to this track ❤️',
        delivered: partnerOnline,
        sharedSongId,
        sharedPositionSec: typeof msg.sharedPositionSec === 'number' ? msg.sharedPositionSec : undefined,
      })
      scheduleStateDriveSave()
      broadcastAll({ type: 'chat_message', message: entry })
      return
    }

    if (msg.type === 'chat_react' && typeof msg.messageId === 'string') {
      const updated = db.toggleMessageReaction(msg.messageId, userId, msg.emoji)
      if (updated) {
        scheduleStateDriveSave()
        broadcastAll({ type: 'chat_reaction', messageId: updated.id, reactions: updated.reactions || {} })
      }
      return
    }

    if (msg.type === 'chat_typing') {
      sendToUser(partnerOf(userId), { type: 'chat_typing', from: userId, active: Boolean(msg.active) })
      return
    }

    if (msg.type === 'chat_read') {
      const { changedIds, readAt } = db.markMessagesRead(userId, msg.messageIds)
      if (changedIds.length) {
        scheduleStateDriveSave()
        sendToUser(partnerOf(userId), { type: 'chat_read', by: userId, messageIds: changedIds, readAt })
      }
      return
    }

    if (msg.type === 'duration_report' && typeof msg.songId === 'string' && typeof msg.durationSec === 'number') {
      const song = db.state.songs.find(s => s.id === msg.songId)
      if (song && msg.durationSec > 1 && (!song.durationSec || Math.abs(song.durationSec - msg.durationSec) > 1)) {
        song.durationSec = Number(msg.durationSec.toFixed(2))
        db.captureSongMeta()
        db.markStateChanged()
        db.scheduleSave()
        scheduleStateDriveSave(5000)
        broadcastAll({ type: 'song_duration', songId: song.id, durationSec: song.durationSec })
      }
      return
    }

    if (msg.type === 'heart_reaction') {
      broadcastAll({ type: 'heart_reaction', from: userId, emoji: String(msg.emoji || '❤️').slice(0, 8), id: crypto.randomUUID() })
      return
    }
  })

  const cleanup = () => {
    clearTimeout(authTimer)
    if (!userId) return
    const set = usersSockets.get(userId)
    if (set) {
      set.delete(ws)
      if (set.size === 0) {
        usersSockets.delete(userId)
        db.state.users[userId].lastSeenAt = Date.now()
        db.scheduleSave()
      }
    }
    broadcastPresence()
  }
  ws.on('close', cleanup)
  ws.on('error', cleanup)
})

// Periodic drift-sync beacon + shared listening session timer (every 3s)
const syncInterval = setInterval(() => {
  for (const client of wss.clients) {
    if (client.isAlive === false) { client.terminate(); continue }
  }
  const presence = getPresence()
  if (presence.listeningTogether) {
    db.recordTogetherTick(3, db.state.playback.songId)
    if (Date.now() - lastStateDriveSavedAt >= 30_000) {
      scheduleStateDriveSave(5000)
    }
    broadcastAll({ type: 'presence_updated', presence: getPresence() })
  } else {
    db.closeActiveTogetherSession()
  }
  if (wss.clients.size > 0) {
    broadcastAll({ type: 'playback_beacon', playback: computePlaybackSnapshot() })
  }
}, 3000)

// WebSocket ping keepalive (every 25s)
const pingInterval = setInterval(() => {
  for (const client of wss.clients) {
    client.isAlive = false
    client.ping()
  }
}, 25_000)

server.on('close', () => {
  clearInterval(syncInterval)
  clearInterval(pingInterval)
  clearInterval(gcInterval)
})

// Periodic garbage collection for rate-limit & lockout maps (prevents unbounded growth)
const gcInterval = setInterval(() => {
  const cutoff = Date.now() - AUTH_LOCKOUT_WINDOW_MS
  for (const map of [authFailIp, authFailAcct, apiRateMap]) {
    for (const [k, list] of map.entries()) {
      const kept = list.filter(ts => ts > cutoff)
      if (kept.length === 0) map.delete(k)
      else map.set(k, kept)
    }
  }
}, 5 * 60_000)
gcInterval.unref()

process.on('unhandledRejection', err => {
  safeLog('error', 'unhandled_rejection', { error: err?.message || String(err) })
})
process.on('uncaughtException', err => {
  safeLog('error', 'uncaught_exception', { error: err?.message || String(err) })
})

await syncUsersWithDrive().then(r => {
  if (r.synced) console.log(`Users synced with Google Drive users.json (${r.action})`)
}).catch(err => console.warn('Initial users.json sync warning:', err.message))
await syncStateWithDrive().then(r => {
  if (r.synced) console.log(`State synced with Google Drive state.json (${r.action})`)
}).catch(err => console.warn('Initial state.json sync warning:', err.message))
await syncLibrary().catch(err => console.warn('Initial library sync warning:', err.message))

let shuttingDown = false
const handleShutdown = async signal => {
  if (shuttingDown) return
  shuttingDown = true
  console.log(`Received ${signal}, flushing state...`)
  db.closeActiveTogetherSession()
  db.saveSync()
  if (drive.isEnabled() && stateDriveDirty) {
    await persistStateToDrive().catch(err => console.warn('Shutdown state.json flush failed:', err.message))
  }
  server.close(() => process.exit(0))
  setTimeout(() => process.exit(0), 5000).unref()
}
process.on('SIGTERM', () => { void handleShutdown('SIGTERM') })
process.on('SIGINT', () => { void handleShutdown('SIGINT') })

server.listen(PORT, '0.0.0.0', () => {
  console.log(`PengiVibes server listening on http://0.0.0.0:${PORT} (drive=${drive.isEnabled() ? 'enabled' : 'sample-mode'}, usersDriveSynced=${usersDriveSynced}, stateDriveSynced=${stateDriveSynced}, songs=${db.state.songs.length})`)
})
