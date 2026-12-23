import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

const OUR_SONGS_ID = 'our-songs'

const PALETTES = [
  ['#7c3aed', '#ec4899'],
  ['#6366f1', '#f43f5e'],
  ['#9333ea', '#f472b6'],
  ['#4f46e5', '#d946ef'],
  ['#be185d', '#8b5cf6'],
  ['#0f172a', '#a855f7'],
]

export function paletteForSeed(seed) {
  const h = crypto.createHash('sha256').update(String(seed || 'song')).digest()[0]
  return PALETTES[h % PALETTES.length]
}

function defaultState() {
  const now = Date.now()
  return {
    users: {
      Shyam: {
        id: 'Shyam',
        displayName: 'Shyam',
        avatarStyle: 'violet',
        bio: 'Always saving the best songs for us.',
        passwordHash: null,
        passwordChangedAt: 0,
        lastSeenAt: 0,
        updatedAt: now,
      },
      Penguin: {
        id: 'Penguin',
        displayName: 'Penguin',
        avatarStyle: 'rose',
        bio: 'Listening from my favorite corner.',
        passwordHash: null,
        passwordChangedAt: 0,
        lastSeenAt: 0,
        updatedAt: now,
      },
    },
    songs: [],
    playlists: [
      {
        id: OUR_SONGS_ID,
        name: 'Our Songs ❤️',
        description: 'Our favorite songs that feel like home.',
        isSystem: true,
        createdBy: 'Shyam',
        songIds: [],
        createdAt: now,
        updatedAt: now,
      },
    ],
    playback: {
      songId: null,
      playlistId: null,
      queueSongIds: [],
      isPlaying: false,
      positionSec: 0,
      positionUpdatedAt: now,
      shuffle: false,
      repeatMode: 'all',
      updatedBy: null,
      seq: 1,
    },
    favorites: {
      Shyam: [],
      Penguin: [],
    },
    messages: [],
    listeningSessions: [],
    totalTogetherSec: 0,
    recentSongIds: [],
  }
}

export class LocalDatabase {
  constructor(dbPath) {
    this.dbPath = dbPath
    this.state = defaultState()
    this.saveTimer = null
    this.load()
  }

  load() {
    try {
      if (!fs.existsSync(this.dbPath)) {
        this.saveSync()
        return
      }
      const parsed = JSON.parse(fs.readFileSync(this.dbPath, 'utf8'))
      const def = defaultState()
      this.state = {
        ...def,
        ...parsed,
        users: {
          Shyam: { ...def.users.Shyam, ...(parsed.users?.Shyam || {}) },
          Penguin: { ...def.users.Penguin, ...(parsed.users?.Penguin || {}) },
        },
        playlists: Array.isArray(parsed.playlists) && parsed.playlists.length
          ? parsed.playlists
          : def.playlists,
        playback: { ...def.playback, ...(parsed.playback || {}) },
        favorites: {
          Shyam: Array.isArray(parsed.favorites?.Shyam) ? parsed.favorites.Shyam : [],
          Penguin: Array.isArray(parsed.favorites?.Penguin) ? parsed.favorites.Penguin : [],
        },
        songs: Array.isArray(parsed.songs) ? parsed.songs : [],
        messages: Array.isArray(parsed.messages) ? parsed.messages : [],
        listeningSessions: Array.isArray(parsed.listeningSessions) ? parsed.listeningSessions : [],
        recentSongIds: Array.isArray(parsed.recentSongIds) ? parsed.recentSongIds : [],
        totalTogetherSec: Number(parsed.totalTogetherSec) || 0,
      }
      // Always ensure system playlist "Our Songs ❤️" exists
      if (!this.state.playlists.some(p => p.id === OUR_SONGS_ID)) {
        this.state.playlists.unshift(def.playlists[0])
      }
    } catch (err) {
      console.warn('Could not load DB, initializing fresh state:', err.message)
      this.state = defaultState()
      this.saveSync()
    }
  }

  saveSync() {
    try {
      fs.mkdirSync(path.dirname(this.dbPath), { recursive: true })
      const tmp = `${this.dbPath}.tmp`
      fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf8')
      fs.renameSync(tmp, this.dbPath)
    } catch (err) {
      console.error('DB save failed:', err.message)
    }
  }

  scheduleSave() {
    if (this.saveTimer) return
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null
      this.saveSync()
    }, 150)
  }

  publicUsers() {
    const pick = u => ({
      id: u.id,
      displayName: u.displayName,
      avatarStyle: u.avatarStyle,
      bio: u.bio || '',
      lastSeenAt: u.lastSeenAt || 0,
    })
    return {
      Shyam: pick(this.state.users.Shyam),
      Penguin: pick(this.state.users.Penguin),
    }
  }

  upsertSongs(incomingSongs) {
    const existingById = new Map(this.state.songs.map(s => [s.id, s]))
    const next = incomingSongs.map(song => {
      const prev = existingById.get(song.id)
      const [accentFrom, accentTo] = paletteForSeed(song.title + song.artist)
      return {
        ...song,
        durationSec: song.durationSec ?? prev?.durationSec ?? null,
        playCount: prev?.playCount ?? 0,
        lastPlayedAt: prev?.lastPlayedAt ?? null,
        accentFrom: prev?.accentFrom || accentFrom,
        accentTo: prev?.accentTo || accentTo,
      }
    })
    const incomingIds = new Set(next.map(s => s.id))
    this.state.songs = next

    // Prune deleted songs from queue/favorites/playlists cleanly
    this.state.playback.queueSongIds = this.state.playback.queueSongIds.filter(id => incomingIds.has(id))
    if (this.state.playback.songId && !incomingIds.has(this.state.playback.songId)) {
      this.state.playback.songId = next[0]?.id || null
      this.state.playback.isPlaying = false
      this.state.playback.positionSec = 0
    }
    this.state.favorites.Shyam = this.state.favorites.Shyam.filter(id => incomingIds.has(id))
    this.state.favorites.Penguin = this.state.favorites.Penguin.filter(id => incomingIds.has(id))
    this.state.recentSongIds = this.state.recentSongIds.filter(id => incomingIds.has(id))
    for (const pl of this.state.playlists) {
      pl.songIds = (pl.songIds || []).filter(id => incomingIds.has(id))
    }

    // Seed "Our Songs ❤️" with sample tracks if it's brand new & empty
    const ourSongs = this.state.playlists.find(p => p.id === OUR_SONGS_ID)
    if (ourSongs && ourSongs.songIds.length === 0 && next.length > 0 && !this.state._seededOurSongs) {
      ourSongs.songIds = next.slice(0, Math.min(4, next.length)).map(s => s.id)
      this.state._seededOurSongs = true
    }

    // Initialize default queue & current song if unset
    if (!this.state.playback.songId && next.length > 0) {
      this.state.playback.songId = next[0].id
      this.state.playback.queueSongIds = next.map(s => s.id)
      this.state.playback.positionSec = 0
      this.state.playback.positionUpdatedAt = Date.now()
    } else if (this.state.playback.queueSongIds.length === 0 && next.length > 0) {
      this.state.playback.queueSongIds = next.map(s => s.id)
    }

    this.scheduleSave()
    return this.state.songs
  }

  recordSongPlayed(songId) {
    const song = this.state.songs.find(s => s.id === songId)
    if (!song) return
    song.playCount = (song.playCount || 0) + 1
    song.lastPlayedAt = Date.now()
    this.state.recentSongIds = [songId, ...this.state.recentSongIds.filter(id => id !== songId)].slice(0, 12)
    this.scheduleSave()
  }

  toggleFavorite(userId, songId) {
    const list = new Set(this.state.favorites[userId] || [])
    let added = false
    if (list.has(songId)) {
      list.delete(songId)
    } else {
      list.add(songId)
      added = true
    }
    this.state.favorites[userId] = Array.from(list)
    this.scheduleSave()
    return { added, favorites: this.state.favorites }
  }

  createPlaylist({ name, description, createdBy }) {
    const now = Date.now()
    const pl = {
      id: crypto.randomUUID(),
      name: String(name || 'Untitled').trim().slice(0, 60),
      description: String(description || '').trim().slice(0, 160),
      isSystem: false,
      createdBy,
      songIds: [],
      createdAt: now,
      updatedAt: now,
    }
    this.state.playlists.push(pl)
    this.scheduleSave()
    return pl
  }

  updatePlaylist(id, patch) {
    const pl = this.state.playlists.find(p => p.id === id)
    if (!pl) return null
    if (typeof patch.name === 'string' && patch.name.trim() && !pl.isSystem) {
      pl.name = patch.name.trim().slice(0, 60)
    }
    if (typeof patch.description === 'string') {
      pl.description = patch.description.trim().slice(0, 160)
    }
    pl.updatedAt = Date.now()
    this.scheduleSave()
    return pl
  }

  deletePlaylist(id) {
    const pl = this.state.playlists.find(p => p.id === id)
    if (!pl || pl.isSystem) return { deleted: false, protected: Boolean(pl?.isSystem) }
    this.state.playlists = this.state.playlists.filter(p => p.id !== id)
    this.scheduleSave()
    return { deleted: true }
  }

  addSongToPlaylist(playlistId, songId) {
    const pl = this.state.playlists.find(p => p.id === playlistId)
    const song = this.state.songs.find(s => s.id === songId)
    if (!pl || !song) return null
    if (!pl.songIds.includes(songId)) {
      pl.songIds.push(songId)
      pl.updatedAt = Date.now()
      this.scheduleSave()
    }
    return pl
  }

  removeSongFromPlaylist(playlistId, songId) {
    const pl = this.state.playlists.find(p => p.id === playlistId)
    if (!pl) return null
    pl.songIds = pl.songIds.filter(id => id !== songId)
    pl.updatedAt = Date.now()
    this.scheduleSave()
    return pl
  }

  appendMessage({ senderId, recipientId, body, delivered }) {
    const now = Date.now()
    const msg = {
      id: crypto.randomUUID(),
      senderId,
      recipientId,
      body: String(body || '').trim().slice(0, 2000),
      createdAt: now,
      deliveredAt: delivered ? now : null,
      readAt: null,
    }
    this.state.messages.push(msg)
    if (this.state.messages.length > 2000) {
      this.state.messages = this.state.messages.slice(-2000)
    }
    this.scheduleSave()
    return msg
  }

  markMessagesRead(readerId, ids) {
    const idSet = Array.isArray(ids) && ids.length ? new Set(ids) : null
    const now = Date.now()
    const changedIds = []
    for (const m of this.state.messages) {
      if (m.recipientId !== readerId || m.readAt) continue
      if (idSet && !idSet.has(m.id)) continue
      m.deliveredAt = m.deliveredAt || now
      m.readAt = now
      changedIds.push(m.id)
    }
    if (changedIds.length) this.scheduleSave()
    return { changedIds, readAt: now }
  }

  markMessagesDelivered(recipientId) {
    const now = Date.now()
    const changedIds = []
    for (const m of this.state.messages) {
      if (m.recipientId !== recipientId || m.deliveredAt) continue
      m.deliveredAt = now
      changedIds.push(m.id)
    }
    if (changedIds.length) this.scheduleSave()
    return { changedIds, deliveredAt: now }
  }

  recordTogetherTick(secondsDelta, songId) {
    if (secondsDelta <= 0) return this.state.totalTogetherSec
    this.state.totalTogetherSec = Math.round(this.state.totalTogetherSec + secondsDelta)
    const last = this.state.listeningSessions[this.state.listeningSessions.length - 1]
    const now = Date.now()
    if (last && last.together && !last.endedAt && last.songId === songId && now - (last.lastTickAt || last.startedAt) < 15_000) {
      last.durationSec += secondsDelta
      last.lastTickAt = now
    } else {
      this.state.listeningSessions.push({
        id: crypto.randomUUID(),
        songId: songId || null,
        startedAt: now,
        lastTickAt: now,
        endedAt: null,
        durationSec: secondsDelta,
        together: true,
      })
      if (this.state.listeningSessions.length > 500) {
        this.state.listeningSessions = this.state.listeningSessions.slice(-500)
      }
    }
    this.scheduleSave()
    return this.state.totalTogetherSec
  }

  closeActiveTogetherSession() {
    const last = this.state.listeningSessions[this.state.listeningSessions.length - 1]
    if (last && !last.endedAt) {
      last.endedAt = Date.now()
      this.scheduleSave()
    }
  }
}

export { OUR_SONGS_ID }
