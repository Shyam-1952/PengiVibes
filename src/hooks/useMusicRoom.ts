import { useCallback, useEffect, useRef, useState } from 'react'
import { API_BASE, songAudioUrl, wsUrl } from '../lib/format'
import type {
  AvatarStyle,
  BootstrapPayload,
  ChatMessage,
  FloatingHeart,
  ListeningSession,
  PlaybackState,
  Playlist,
  RepeatMode,
  RoomPresence,
  RoomTheme,
  SleepTimerMode,
  Song,
  UserId,
  UserProfile,
} from '../types'

const TOKEN_KEY = 'pengivibes_session_token'

export type SyncStatus = 'connecting' | 'synced' | 'reconnecting' | 'offline'

export function useMusicRoom() {
  const [token, setToken] = useState<string>(() => {
    try { return localStorage.getItem(TOKEN_KEY) || '' } catch { return '' }
  })
  const [me, setMe] = useState<UserId | null>(null)
  const [loading, setLoading] = useState<boolean>(Boolean(token))
  const [users, setUsers] = useState<Record<UserId, UserProfile> | null>(null)
  const [presence, setPresence] = useState<RoomPresence | null>(null)
  const [songs, setSongs] = useState<Song[]>([])
  const [playlists, setPlaylists] = useState<Playlist[]>([])
  const [favorites, setFavorites] = useState<Record<UserId, string[]>>({ Shyam: [], Penguin: [] })
  const [playback, setPlayback] = useState<PlaybackState>({
    songId: null,
    playlistId: null,
    queueSongIds: [],
    isPlaying: false,
    positionSec: 0,
    positionUpdatedAt: Date.now(),
    shuffle: false,
    repeatMode: 'all',
    updatedBy: null,
    seq: 1,
  })
  const [recentSongIds, setRecentSongIds] = useState<string[]>([])
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [listeningSessions, setListeningSessions] = useState<ListeningSession[]>([])
  const [theme, setTheme] = useState<RoomTheme>('aurora')
  const [sleepMode, setSleepMode] = useState<SleepTimerMode>(null)
  const [sleepEndsAt, setSleepEndsAt] = useState<number | null>(null)
  const [sleepRemainingSec, setSleepRemainingSec] = useState<number | null>(null)
  const [driveEnabled, setDriveEnabled] = useState(false)
  const [mode, setMode] = useState<'drive' | 'sample'>('sample')
  const [inRoom, setInRoom] = useState(false)
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('connecting')
  const [rttMs, setRttMs] = useState<number | null>(null)
  const [partnerTyping, setPartnerTyping] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [volume, setVolume] = useState(0.85)
  const [muted, setMuted] = useState(false)
  const [audioBlocked, setAudioBlocked] = useState(false)
  const [isBuffering, setIsBuffering] = useState(false)
  const [visualizerLevels, setVisualizerLevels] = useState<number[]>([])
  const [hearts, setHearts] = useState<FloatingHeart[]>([])
  const [toast, setToast] = useState<string>('')

  const wsRef = useRef<WebSocket | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const preloadAudioRef = useRef<HTMLAudioElement | null>(null)
  const preloadedSongIdRef = useRef<string | null>(null)
  const analyserRef = useRef<AnalyserNode | null>(null)
  const audioCtxRef = useRef<AudioContext | null>(null)
  const clockOffsetRef = useRef(0) // serverTime - localTime
  const playbackRef = useRef<PlaybackState>(playback)
  const songsRef = useRef<Song[]>(songs)
  const inRoomRef = useRef(inRoom)
  const sleepModeRef = useRef<SleepTimerMode>(null)
  const volumeRef = useRef(volume)
  const mutedRef = useRef(muted)
  const typingTimerRef = useRef<number | null>(null)
  const lastTypingSentRef = useRef(0)
  const tokenRef = useRef(token)
  const loadedSongIdRef = useRef<string | null>(null)

  playbackRef.current = playback
  songsRef.current = songs
  inRoomRef.current = inRoom
  tokenRef.current = token
  sleepModeRef.current = sleepMode
  volumeRef.current = volume
  mutedRef.current = muted

  const showToast = useCallback((text: string) => {
    setToast(text)
    window.setTimeout(() => setToast(curr => curr === text ? '' : curr), 3200)
  }, [])

  const spawnHearts = useCallback((emoji = '❤️', count = 1) => {
    const newOnes: FloatingHeart[] = Array.from({ length: count }).map((_, i) => ({
      id: `${Date.now()}-${Math.random()}-${i}`,
      emoji,
      x: 20 + Math.random() * 60,
    }))
    setHearts(prev => [...prev.slice(-14), ...newOnes])
    window.setTimeout(() => {
      const ids = new Set(newOnes.map(h => h.id))
      setHearts(prev => prev.filter(h => !ids.has(h.id)))
    }, 2400)
  }, [])

  const applyBootstrap = useCallback((data: BootstrapPayload) => {
    setMe(data.me)
    setUsers(data.users)
    setPresence(data.presence)
    setSongs(data.songs)
    setPlaylists(data.playlists)
    setFavorites(data.favorites)
    setPlayback(data.playback)
    setRecentSongIds(data.recentSongIds || [])
    setMessages(data.messages || [])
    setListeningSessions(data.listeningSessions || [])
    if (data.theme) setTheme(data.theme)
    setDriveEnabled(Boolean(data.driveEnabled))
    setMode(data.mode || 'sample')
    if (data.playback.serverTime) {
      clockOffsetRef.current = data.playback.serverTime - Date.now()
    }
  }, [])

  const computeExpectedPos = useCallback((pb: PlaybackState, song?: Song | null): number => {
    let pos = Number(pb.positionSec) || 0
    if (pb.isPlaying) {
      const serverNow = Date.now() + clockOffsetRef.current
      pos += Math.max(0, (serverNow - pb.positionUpdatedAt) / 1000)
    }
    const maxDur = song?.durationSec || duration || 0
    if (maxDur > 0) pos = Math.min(maxDur, pos)
    return Math.max(0, pos)
  }, [duration])

  const syncAudioElement = useCallback((pb: PlaybackState, forceSeek = false) => {
    const audio = audioRef.current
    if (!audio || !pb.songId) return
    const song = songsRef.current.find(s => s.id === pb.songId)
    if (!song) return

    if (loadedSongIdRef.current !== song.id) {
      loadedSongIdRef.current = song.id
      audio.src = songAudioUrl(song)
      audio.load()
      setDuration(song.durationSec || 0)
    }

    const expected = computeExpectedPos(pb, song)
    const drift = Math.abs((audio.currentTime || 0) - expected)
    // Never interrupt active buffering with a micro drift correction (prevents mobile stutter loops)
    const canCorrect = forceSeek || (!audio.seeking && audio.readyState >= 3 && drift > 2.0)
    if (canCorrect && drift > 0.45) {
      try {
        if (Number.isFinite(expected)) audio.currentTime = expected
        setCurrentTime(expected)
      } catch { /* metadata not loaded yet */ }
    }

    if (pb.isPlaying) {
      if (audio.paused) {
        audio.play()
          .then(() => setAudioBlocked(false))
          .catch(() => setAudioBlocked(true))
      }
    } else if (!audio.paused) {
      audio.pause()
    }
  }, [computeExpectedPos])

  // Attach single HTML5 Audio element + optional Web Audio visualizer
  useEffect(() => {
    const audio = new Audio()
    audio.preload = 'auto'
    audio.crossOrigin = 'anonymous'
    audio.volume = volume
    audioRef.current = audio

    const onTimeUpdate = () => setCurrentTime(audio.currentTime || 0)
    const onLoadedMeta = () => {
      const d = audio.duration
      if (Number.isFinite(d) && d > 0) {
        setDuration(d)
        const songId = loadedSongIdRef.current
        if (songId && wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'duration_report', songId, durationSec: d }))
        }
      }
      // Snap to exact synced position once metadata arrives
      syncAudioElement(playbackRef.current, true)
    }
    const onEnded = () => {
      if (sleepModeRef.current === 'track') {
        setSleepMode(null)
        setSleepEndsAt(null)
        setSleepRemainingSec(null)
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'playback_action', action: 'pause', positionSec: 0 }))
        }
        showToast('Sleep timer paused playback 🌙')
        return
      }
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({
          type: 'playback_action',
          action: 'ended',
          seq: playbackRef.current.seq,
        }))
      }
    }

    const onWaiting = () => setIsBuffering(true)
    const onCanPlay = () => setIsBuffering(false)
    const onPlaying = () => { setIsBuffering(false); setAudioBlocked(false) }
    const onPause = () => setIsBuffering(false)

    audio.addEventListener('timeupdate', onTimeUpdate)
    audio.addEventListener('loadedmetadata', onLoadedMeta)
    audio.addEventListener('ended', onEnded)
    audio.addEventListener('waiting', onWaiting)
    audio.addEventListener('canplay', onCanPlay)
    audio.addEventListener('playing', onPlaying)
    audio.addEventListener('pause', onPause)

    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate)
      audio.removeEventListener('loadedmetadata', onLoadedMeta)
      audio.removeEventListener('ended', onEnded)
      audio.removeEventListener('waiting', onWaiting)
      audio.removeEventListener('canplay', onCanPlay)
      audio.removeEventListener('playing', onPlaying)
      audio.removeEventListener('pause', onPause)
      audio.pause()
      audio.src = ''
      audioCtxRef.current?.close().catch(() => undefined)
      audioCtxRef.current = null
      analyserRef.current = null
    }
  }, [])

  // Sync volume (respects sleep timer fade-out when active)
  useEffect(() => {
    if (audioRef.current) {
      let factor = 1
      if (sleepRemainingSec !== null && sleepRemainingSec > 0 && sleepRemainingSec <= 15) {
        factor = Math.max(0.08, sleepRemainingSec / 15)
      }
      audioRef.current.volume = muted ? 0 : volume * factor
    }
  }, [volume, muted, sleepRemainingSec])

  // Sleep timer countdown ticker
  useEffect(() => {
    if (!sleepEndsAt || typeof sleepMode !== 'number') {
      setSleepRemainingSec(null)
      return
    }
    const tick = () => {
      const rem = Math.max(0, Math.ceil((sleepEndsAt - Date.now()) / 1000))
      setSleepRemainingSec(rem)
      if (rem <= 0) {
        setSleepMode(null)
        setSleepEndsAt(null)
        setSleepRemainingSec(null)
        if (audioRef.current) audioRef.current.volume = mutedRef.current ? 0 : volumeRef.current
        if (playbackRef.current.isPlaying && wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({
            type: 'playback_action',
            action: 'pause',
            positionSec: audioRef.current?.currentTime ?? 0,
          }))
        }
        showToast('Sweet dreams — sleep timer paused playback 🌙')
      }
    }
    tick()
    const id = window.setInterval(tick, 1000)
    return () => window.clearInterval(id)
  }, [sleepEndsAt, sleepMode, showToast])

  // Silent preload of the next track in queue for faster transitions
  useEffect(() => {
    if (!me || !songs.length) return
    const queue = playback.queueSongIds.length ? playback.queueSongIds : songs.map(s => s.id)
    const idx = queue.indexOf(playback.songId || '')
    const nextId = idx >= 0 && queue.length > 1 ? queue[(idx + 1) % queue.length] : null
    if (!nextId || preloadedSongIdRef.current === nextId) return
    const nextSong = songs.find(s => s.id === nextId)
    if (!nextSong) return
    if (!preloadAudioRef.current) {
      const pre = new Audio()
      pre.crossOrigin = 'anonymous'
      preloadAudioRef.current = pre
    }
    const saveData = Boolean((navigator as unknown as { connection?: { saveData?: boolean } }).connection?.saveData)
    preloadAudioRef.current.preload = saveData ? 'metadata' : 'auto'
    preloadedSongIdRef.current = nextId
    preloadAudioRef.current.src = songAudioUrl(nextSong)
    preloadAudioRef.current.load()
  }, [me, songs, playback.songId, playback.queueSongIds])

  // Apply room mood theme class on <html>
  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  // Lazy-enable Web Audio analyser on user gesture for live frequency bars
  const ensureVisualizer = useCallback(() => {
    const audio = audioRef.current
    if (!audio || analyserRef.current) {
      if (audioCtxRef.current?.state === 'suspended') {
        audioCtxRef.current.resume().catch(() => undefined)
      }
      return
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AudioCtx) return
      const ctx = new AudioCtx()
      const src = ctx.createMediaElementSource(audio)
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 64
      analyser.smoothingTimeConstant = 0.78
      src.connect(analyser)
      analyser.connect(ctx.destination)
      audioCtxRef.current = ctx
      analyserRef.current = analyser
    } catch { /* fallback to rhythmic bars */ }
  }, [])

  // Visualizer frame loop
  useEffect(() => {
    if (!playback.isPlaying) { setVisualizerLevels([]); return }
    let raf: number | null = null
    const data = new Uint8Array(32)
    const tick = () => {
      if (analyserRef.current) {
        analyserRef.current.getByteFrequencyData(data)
        const levels = Array.from({ length: 24 }, (_, i) => {
          const val = data[i % data.length] || 0
          return Math.min(1, val / 230)
        })
        const sum = levels.reduce((a, b) => a + b, 0)
        setVisualizerLevels(sum > 0.05 ? levels : [])
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => { if (raf !== null) cancelAnimationFrame(raf) }
  }, [playback.isPlaying])

  // Sync audio element whenever playback state or songs change
  useEffect(() => {
    if (!me) return
    syncAudioElement(playback, false)
  }, [playback, songs, me, syncAudioElement])

  // WebSocket connection with NTP ping & exponential auto-reconnect
  useEffect(() => {
    if (!token) {
      setMe(null)
      setLoading(false)
      return
    }
    let disposed = false
    let socket: WebSocket | null = null
    let reconnectTimer: number | null = null
    let pingTimer: number | null = null
    let attempt = 0

    const connect = () => {
      if (disposed) return
      setSyncStatus(attempt === 0 ? 'connecting' : 'reconnecting')
      socket = new WebSocket(wsUrl())
      wsRef.current = socket

      socket.onopen = () => {
        if (disposed) return
        attempt = 0
        socket?.send(JSON.stringify({ type: 'auth', token: tokenRef.current, inRoom: inRoomRef.current }))
        if (pingTimer) window.clearInterval(pingTimer)
        const doPing = () => {
          if (socket?.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({ type: 'ping', clientTs: Date.now() }))
          }
        }
        doPing()
        pingTimer = window.setInterval(doPing, 10_000)
      }

      socket.onmessage = ev => {
        if (disposed) return
        let msg: any
        try { msg = JSON.parse(ev.data) } catch { return }

        if (msg.type === 'pong') {
          const now = Date.now()
          const rtt = Math.max(0, now - Number(msg.clientTs || now))
          const estServerNow = Number(msg.serverTs || now) + rtt / 2
          clockOffsetRef.current = estServerNow - now
          setRttMs(Math.round(rtt))
          return
        }

        if (msg.type === 'auth_error') {
          localStorage.removeItem(TOKEN_KEY)
          setToken('')
          setMe(null)
          setLoading(false)
          return
        }

        if (msg.type === 'init') {
          applyBootstrap(msg as BootstrapPayload)
          setSyncStatus('synced')
          setLoading(false)
          return
        }

        if (msg.type === 'presence_updated' && msg.presence) {
          setPresence(msg.presence)
          return
        }

        if (msg.type === 'users_updated' && msg.users) {
          setUsers(msg.users)
          return
        }

        if (msg.type === 'theme_updated' && msg.theme) {
          setTheme(msg.theme)
          return
        }

        if (msg.type === 'library_updated') {
          setSongs(msg.songs || [])
          setPlaylists(msg.playlists || [])
          if (msg.favorites) setFavorites(msg.favorites)
          if (Array.isArray(msg.recentSongIds)) setRecentSongIds(msg.recentSongIds)
          if (typeof msg.driveEnabled === 'boolean') setDriveEnabled(msg.driveEnabled)
          return
        }

        if (msg.type === 'favorites_updated' && msg.favorites) {
          setFavorites(msg.favorites)
          return
        }

        if (msg.type === 'playlists_updated' && Array.isArray(msg.playlists)) {
          setPlaylists(msg.playlists)
          return
        }

        if (msg.type === 'song_duration' && msg.songId) {
          setSongs(prev => prev.map(s => s.id === msg.songId ? { ...s, durationSec: msg.durationSec } : s))
          return
        }

        if (msg.type === 'playback_sync' && msg.playback) {
          if (msg.playback.serverTime) clockOffsetRef.current = msg.playback.serverTime - Date.now()
          setPlayback(msg.playback)
          if (Array.isArray(msg.recentSongIds)) setRecentSongIds(msg.recentSongIds)
          syncAudioElement(msg.playback, msg.action === 'seek' || msg.trackChanged)
          if (msg.trackChanged) {
            spawnHearts('💖', 3)
          }
          return
        }

        if (msg.type === 'playback_beacon' && msg.playback) {
          if (msg.playback.serverTime) clockOffsetRef.current = msg.playback.serverTime - Date.now()
          const pb = msg.playback as PlaybackState
          if (pb.seq > playbackRef.current.seq || pb.songId !== playbackRef.current.songId || pb.isPlaying !== playbackRef.current.isPlaying) {
            setPlayback(pb)
            syncAudioElement(pb, false)
          } else {
            // Silent drift correction only (never interrupt buffering on mobile!)
            const audio = audioRef.current
            const song = songsRef.current.find(s => s.id === pb.songId)
            if (audio && pb.isPlaying && song && !audio.seeking && audio.readyState >= 3) {
              const expected = computeExpectedPos(pb, song)
              if (Math.abs((audio.currentTime || 0) - expected) > 2.2) {
                try { audio.currentTime = expected } catch { /* ignore */ }
              }
            }
          }
          return
        }

        if (msg.type === 'chat_message' && msg.message) {
          setMessages(prev => prev.some(m => m.id === msg.message.id) ? prev : [...prev, msg.message])
          return
        }

        if (msg.type === 'chat_reaction' && msg.messageId) {
          setMessages(prev => prev.map(m => m.id === msg.messageId ? { ...m, reactions: msg.reactions || {} } : m))
          return
        }

        if (msg.type === 'chat_delivered' && Array.isArray(msg.messageIds)) {
          const setIds = new Set<string>(msg.messageIds)
          setMessages(prev => prev.map(m => setIds.has(m.id) ? { ...m, deliveredAt: msg.deliveredAt || Date.now() } : m))
          return
        }

        if (msg.type === 'chat_read' && Array.isArray(msg.messageIds)) {
          const setIds = new Set<string>(msg.messageIds)
          setMessages(prev => prev.map(m => setIds.has(m.id) ? { ...m, readAt: msg.readAt || Date.now(), deliveredAt: m.deliveredAt || msg.readAt || Date.now() } : m))
          return
        }

        if (msg.type === 'chat_typing') {
          setPartnerTyping(Boolean(msg.active))
          if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current)
          if (msg.active) {
            typingTimerRef.current = window.setTimeout(() => setPartnerTyping(false), 3200)
          }
          return
        }

        if (msg.type === 'heart_reaction') {
          spawnHearts(msg.emoji || '❤️', 2)
          return
        }
      }

      socket.onclose = () => {
        if (pingTimer) { window.clearInterval(pingTimer); pingTimer = null }
        if (disposed) return
        setSyncStatus('reconnecting')
        const delay = Math.min(10_000, 900 * Math.pow(1.8, attempt))
        attempt += 1
        reconnectTimer = window.setTimeout(connect, delay)
      }

      socket.onerror = () => {
        socket?.close()
      }
    }

    const onOnline = () => {
      if (!disposed && (!wsRef.current || wsRef.current.readyState === WebSocket.CLOSED)) {
        attempt = 0
        connect()
      }
    }
    const onOffline = () => setSyncStatus('offline')
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)

    connect()
    return () => {
      disposed = true
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      if (pingTimer) window.clearInterval(pingTimer)
      if (reconnectTimer) window.clearTimeout(reconnectTimer)
      socket?.close()
      wsRef.current = null
    }
  }, [token, applyBootstrap, syncAudioElement, computeExpectedPos, spawnHearts])

  // Notify server when entering/leaving the dedicated Listening Room
  useEffect(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'room_state', inRoom }))
    }
  }, [inRoom])

  const login = async (username: string, password: string): Promise<string | null> => {
    const attempt = async () => {
      const ctrl = new AbortController()
      const timer = window.setTimeout(() => ctrl.abort(), 65_000)
      try {
        const res = await fetch(`${API_BASE}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: username.trim(), password }),
          signal: ctrl.signal,
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok || !data.token) {
          return { fatal: res.status === 401 || res.status === 429, error: data.error || 'Access denied. Only Shyam and Penguin can sign in.' }
        }
        localStorage.setItem(TOKEN_KEY, data.token)
        if (data.bootstrap) applyBootstrap(data.bootstrap)
        setToken(data.token)
        setLoading(false)
        return { fatal: true, error: null }
      } finally {
        window.clearTimeout(timer)
      }
    }

    try {
      const first = await attempt()
      if (first.fatal) return first.error
      // One gentle retry if server was waking up from sleep
      const second = await attempt()
      return second.error
    } catch {
      try {
        const retry = await attempt()
        return retry.error
      } catch {
        return 'Could not reach the PengiVibes server. Please check your internet and try again.'
      }
    }
  }

  const logout = () => {
    localStorage.removeItem(TOKEN_KEY)
    wsRef.current?.close()
    audioRef.current?.pause()
    loadedSongIdRef.current = null
    setToken('')
    setMe(null)
    setInRoom(false)
    setAudioBlocked(false)
  }

  const sendPlayback = useCallback((payload: Record<string, unknown>) => {
    ensureVisualizer()
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'playback_action', ...payload }))
    }
  }, [ensureVisualizer])

  const playSong = useCallback((songId: string, queueSongIds?: string[], playlistId?: string | null) => {
    setInRoom(true)
    sendPlayback({ action: 'load', songId, queueSongIds, playlistId: playlistId || null, autoPlay: true })
  }, [sendPlayback])

  const togglePlay = useCallback(() => {
    ensureVisualizer()
    setInRoom(true)
    if (playbackRef.current.isPlaying) {
      sendPlayback({ action: 'pause', positionSec: audioRef.current?.currentTime ?? currentTime })
    } else {
      sendPlayback({ action: 'play', positionSec: audioRef.current?.currentTime ?? currentTime })
    }
  }, [ensureVisualizer, sendPlayback, currentTime])

  const seekTo = useCallback((sec: number) => {
    if (audioRef.current) audioRef.current.currentTime = sec
    setCurrentTime(sec)
    sendPlayback({ action: 'seek', positionSec: sec })
  }, [sendPlayback])

  const nextTrack = useCallback(() => sendPlayback({ action: 'next' }), [sendPlayback])
  const prevTrack = useCallback(() => sendPlayback({ action: 'prev' }), [sendPlayback])
  const toggleShuffle = useCallback(() => sendPlayback({ action: 'shuffle', shuffle: !playbackRef.current.shuffle }), [sendPlayback])
  const cycleRepeat = useCallback(() => {
    const order: RepeatMode[] = ['all', 'one', 'off']
    const next = order[(order.indexOf(playbackRef.current.repeatMode) + 1) % order.length]
    sendPlayback({ action: 'repeat', repeatMode: next })
  }, [sendPlayback])

  const unlockAudio = useCallback(() => {
    ensureVisualizer()
    const audio = audioRef.current
    if (!audio) return
    audio.play().then(() => setAudioBlocked(false)).catch(() => undefined)
    syncAudioElement(playbackRef.current, true)
  }, [ensureVisualizer, syncAudioElement])

  const sendChat = useCallback((body: string, shared?: { songId: string; positionSec?: number }) => {
    const clean = body.trim()
    if ((!clean && !shared) || wsRef.current?.readyState !== WebSocket.OPEN) return
    wsRef.current.send(JSON.stringify({
      type: 'chat_send',
      body: clean,
      ...(shared ? { sharedSongId: shared.songId, sharedPositionSec: shared.positionSec } : {}),
    }))
    wsRef.current.send(JSON.stringify({ type: 'chat_typing', active: false }))
  }, [])

  const reactToMessage = useCallback((messageId: string, emoji: string) => {
    if (wsRef.current?.readyState !== WebSocket.OPEN) return
    wsRef.current.send(JSON.stringify({ type: 'chat_react', messageId, emoji }))
  }, [])

  const playNext = useCallback((songId: string) => {
    sendPlayback({ action: 'play_next', songId })
    showToast('Playing next ♪')
  }, [sendPlayback, showToast])

  const addToQueue = useCallback((songId: string) => {
    sendPlayback({ action: 'queue_add', songId })
    showToast('Added to queue ♪')
  }, [sendPlayback, showToast])

  const removeFromQueue = useCallback((songId: string) => {
    sendPlayback({ action: 'queue_remove', songId })
  }, [sendPlayback])

  const moveInQueue = useCallback((songId: string, dir: -1 | 1) => {
    sendPlayback({ action: 'queue_move', songId, dir })
  }, [sendPlayback])

  const setSleepTimer = useCallback((mode: SleepTimerMode) => {
    setSleepMode(mode)
    if (typeof mode === 'number') {
      setSleepEndsAt(Date.now() + mode * 60_000)
      showToast(`Sleep timer set for ${mode}m 🌙`)
    } else if (mode === 'track') {
      setSleepEndsAt(null)
      setSleepRemainingSec(null)
      showToast('Will pause after this track 🌙')
    } else {
      setSleepEndsAt(null)
      setSleepRemainingSec(null)
      showToast('Sleep timer turned off')
    }
  }, [showToast])

  const sendTyping = useCallback((active: boolean) => {
    if (wsRef.current?.readyState !== WebSocket.OPEN) return
    const now = Date.now()
    if (active && now - lastTypingSentRef.current < 1600) return
    lastTypingSentRef.current = now
    wsRef.current.send(JSON.stringify({ type: 'chat_typing', active }))
  }, [])

  const markMessagesRead = useCallback((ids?: string[]) => {
    if (wsRef.current?.readyState !== WebSocket.OPEN) return
    wsRef.current.send(JSON.stringify({ type: 'chat_read', messageIds: ids }))
  }, [])

  const sendHeart = useCallback((emoji = '❤️') => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'heart_reaction', emoji }))
    }
  }, [])

  const apiFetch = useCallback(async (path: string, init: RequestInit = {}) => {
    const res = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${tokenRef.current}`,
        ...(init.body && typeof init.body === 'string' ? { 'Content-Type': 'application/json' } : {}),
        ...(init.headers || {}),
      },
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`)
    return data
  }, [])

  const toggleFavorite = useCallback(async (songId: string) => {
    const data = await apiFetch('/api/favorites/toggle', { method: 'POST', body: JSON.stringify({ songId }) })
    if (data.favorites) setFavorites(data.favorites)
    showToast(data.added ? 'Added to favorites ❤️' : 'Removed from favorites')
  }, [apiFetch, showToast])

  const syncDrive = useCallback(async () => {
    const data = await apiFetch('/api/drive/sync', { method: 'POST' })
    showToast(data.source === 'drive' ? `Synced ${data.count} songs from Google Drive ✨` : `Refreshed library (${data.count} tracks)`)
  }, [apiFetch, showToast])

  const createPlaylist = useCallback(async (name: string, description = '') => {
    await apiFetch('/api/playlists', { method: 'POST', body: JSON.stringify({ name, description }) })
    showToast(`Created playlist "${name}"`)
  }, [apiFetch, showToast])

  const deletePlaylist = useCallback(async (id: string) => {
    await apiFetch(`/api/playlists/${encodeURIComponent(id)}`, { method: 'DELETE' })
    showToast('Playlist removed')
  }, [apiFetch, showToast])

  const updatePlaylist = useCallback(async (id: string, patch: { name?: string; description?: string }) => {
    await apiFetch(`/api/playlists/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(patch) })
    showToast('Playlist updated ✨')
  }, [apiFetch, showToast])

  const updateSong = useCallback(async (songId: string, patch: { title?: string; artist?: string; album?: string; category?: string; note?: string; lyrics?: string }) => {
    const data = await apiFetch(`/api/songs/${encodeURIComponent(songId)}`, { method: 'PATCH', body: JSON.stringify(patch) })
    if (data.song) {
      setSongs(prev => prev.map(s => s.id === songId ? data.song : s))
    }
    showToast('Song details saved ✨')
  }, [apiFetch, showToast])

  const deleteSong = useCallback(async (songId: string) => {
    await apiFetch(`/api/songs/${encodeURIComponent(songId)}`, { method: 'DELETE' })
    showToast('Song removed from Google Drive')
  }, [apiFetch, showToast])

  const changeTheme = useCallback(async (nextTheme: RoomTheme) => {
    setTheme(nextTheme)
    try {
      await apiFetch('/api/theme', { method: 'POST', body: JSON.stringify({ theme: nextTheme }) })
    } catch { /* keep local selection */ }
  }, [apiFetch])

  const addSongToPlaylist = useCallback(async (playlistId: string, songId: string) => {
    await apiFetch(`/api/playlists/${encodeURIComponent(playlistId)}/songs`, {
      method: 'POST',
      body: JSON.stringify({ songId }),
    })
    showToast('Added to playlist ♪')
  }, [apiFetch, showToast])

  const removeSongFromPlaylist = useCallback(async (playlistId: string, songId: string) => {
    await apiFetch(`/api/playlists/${encodeURIComponent(playlistId)}/songs/${encodeURIComponent(songId)}`, {
      method: 'DELETE',
    })
  }, [apiFetch])

  const updateProfile = useCallback(async (patch: { displayName?: string; bio?: string; avatarStyle?: AvatarStyle; currentPassword?: string; newPassword?: string }) => {
    const data = await apiFetch('/api/profile', { method: 'POST', body: JSON.stringify(patch) })
    if (data.users) setUsers(data.users)
    if (data.token) {
      localStorage.setItem(TOKEN_KEY, data.token)
      setToken(data.token)
    }
    showToast('Profile saved ✨')
  }, [apiFetch, showToast])

  const uploadSong = useCallback((
    file: File,
    meta: { title: string; artist: string; album: string; category: string },
    onProgress: (pct: number) => void,
  ): Promise<void> => {
    return new Promise((resolve, reject) => {
      const qs = new URLSearchParams({
        name: file.name,
        mimeType: file.type || 'audio/mpeg',
        title: meta.title,
        artist: meta.artist,
        album: meta.album,
        category: meta.category,
      })
      const xhr = new XMLHttpRequest()
      xhr.open('POST', `${API_BASE}/api/songs/upload?${qs.toString()}`)
      xhr.setRequestHeader('Authorization', `Bearer ${tokenRef.current}`)
      xhr.setRequestHeader('Content-Type', file.type || 'audio/mpeg')
      xhr.upload.onprogress = e => {
        if (e.lengthComputable && e.total > 0) onProgress(Math.round((e.loaded / e.total) * 100))
      }
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          showToast('Uploaded to Google Drive ✨')
          resolve()
        } else {
          let err = 'Upload failed'
          try { err = JSON.parse(xhr.responseText).error || err } catch { /* ignore */ }
          reject(new Error(err))
        }
      }
      xhr.onerror = () => reject(new Error('Network error during upload'))
      xhr.send(file)
    })
  }, [showToast])

  const currentSong = songs.find(s => s.id === playback.songId) || null
  const partnerId: UserId = me === 'Shyam' ? 'Penguin' : 'Shyam'

  // Lock-screen & Bluetooth earbud controls via MediaSession API
  useEffect(() => {
    if (!('mediaSession' in navigator) || !currentSong) return
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentSong.title,
        artist: currentSong.artist,
        album: currentSong.album || 'PengiVibes',
        artwork: currentSong.hasThumbnail
          ? [{ src: `${API_BASE}/api/thumb/${encodeURIComponent(currentSong.id)}?token=${encodeURIComponent(currentSong.streamToken)}`, sizes: '512x512' }]
          : [{ src: './favicon.svg', sizes: 'any', type: 'image/svg+xml' }],
      })
      navigator.mediaSession.playbackState = playback.isPlaying ? 'playing' : 'paused'
      navigator.mediaSession.setActionHandler('play', () => { if (!playbackRef.current.isPlaying) togglePlay() })
      navigator.mediaSession.setActionHandler('pause', () => { if (playbackRef.current.isPlaying) togglePlay() })
      navigator.mediaSession.setActionHandler('previoustrack', prevTrack)
      navigator.mediaSession.setActionHandler('nexttrack', nextTrack)
      navigator.mediaSession.setActionHandler('seekto', details => {
        if (typeof details.seekTime === 'number') seekTo(details.seekTime)
      })
      navigator.mediaSession.setActionHandler('seekbackward', () => seekTo(Math.max(0, (audioRef.current?.currentTime || 0) - 10)))
      navigator.mediaSession.setActionHandler('seekforward', () => seekTo((audioRef.current?.currentTime || 0) + 10))
    } catch { /* unsupported browser */ }
  }, [currentSong, playback.isPlaying, togglePlay, prevTrack, nextTrack, seekTo])

  useEffect(() => {
    if (!('mediaSession' in navigator) || !('setPositionState' in navigator.mediaSession)) return
    const dur = duration || currentSong?.durationSec || 0
    if (dur <= 0 || !Number.isFinite(dur)) return
    try {
      navigator.mediaSession.setPositionState({
        duration: dur,
        playbackRate: 1,
        position: Math.min(dur, Math.max(0, currentTime)),
      })
    } catch { /* ignore */ }
  }, [currentTime, duration, currentSong?.durationSec])

  return {
    me,
    partnerId,
    loading,
    users,
    presence,
    songs,
    playlists,
    favorites,
    playback,
    currentSong,
    recentSongIds,
    messages,
    listeningSessions,
    theme,
    changeTheme,
    sleepMode,
    sleepRemainingSec,
    setSleepTimer,
    driveEnabled,
    mode,
    inRoom,
    setInRoom,
    syncStatus,
    rttMs,
    partnerTyping,
    currentTime,
    duration,
    volume,
    setVolume,
    muted,
    setMuted,
    audioBlocked,
    isBuffering,
    unlockAudio,
    visualizerLevels,
    hearts,
    toast,
    showToast,
    login,
    logout,
    playSong,
    playNext,
    addToQueue,
    removeFromQueue,
    moveInQueue,
    togglePlay,
    seekTo,
    nextTrack,
    prevTrack,
    toggleShuffle,
    cycleRepeat,
    sendChat,
    reactToMessage,
    sendTyping,
    markMessagesRead,
    sendHeart,
    toggleFavorite,
    syncDrive,
    createPlaylist,
    updatePlaylist,
    deletePlaylist,
    updateSong,
    deleteSong,
    addSongToPlaylist,
    removeSongFromPlaylist,
    updateProfile,
    uploadSong,
  }
}
