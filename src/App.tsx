import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowRight,
  Clock,
  Disc3,
  Heart,
  Home,
  Library,
  ListMusic,
  LogOut,
  MessageCircle,
  Music2,
  Palette,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react'
import { Artwork } from './components/Artwork'
import { Avatar } from './components/Avatar'
import { ChatPanel } from './components/ChatPanel'
import { HeartBurst } from './components/HeartBurst'
import { LoginScreen } from './components/LoginScreen'
import { PlayerBar } from './components/PlayerBar'
import { ProfileModal } from './components/ProfileModal'
import { QueuePanel } from './components/QueuePanel'
import { SongDetailModal } from './components/SongDetailModal'
import { UploadModal } from './components/UploadModal'
import { useMusicRoom } from './hooks/useMusicRoom'
import { formatDurationLong, formatTime, greetingFor } from './lib/format'
import type { RoomTheme, Song } from './types'

type View = 'home' | 'library' | 'favorites' | 'memories' | `playlist:${string}`

const THEME_OPTIONS: { id: RoomTheme; label: string; swatch: string }[] = [
  { id: 'aurora', label: 'Aurora', swatch: 'from-violet-500 via-fuchsia-500 to-pink-500' },
  { id: 'rose', label: 'Midnight Rose', swatch: 'from-rose-500 via-pink-500 to-fuchsia-600' },
  { id: 'ocean', label: 'Ocean Dusk', swatch: 'from-sky-400 via-cyan-400 to-indigo-500' },
  { id: 'sunset', label: 'Golden Sunset', swatch: 'from-orange-400 via-rose-500 to-purple-500' },
]

export default function App() {
  const room = useMusicRoom()
  const [view, setView] = useState<View>('home')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('All')
  const [favTab, setFavTab] = useState<'shared' | 'mine' | 'partner'>('shared')
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [chatOpenMobile, setChatOpenMobile] = useState(false)
  const [playerExpanded, setPlayerExpanded] = useState(false)
  const [showUpload, setShowUpload] = useState(false)
  const [showProfile, setShowProfile] = useState(false)
  const [editingSong, setEditingSong] = useState<Song | null>(null)
  const [dockTab, setDockTab] = useState<'chat' | 'queue'>('chat')
  const [newPlName, setNewPlName] = useState('')
  const [showNewPl, setShowNewPl] = useState(false)
  const [editingPlName, setEditingPlName] = useState<string | null>(null)
  const [playlistMenuSongId, setPlaylistMenuSongId] = useState<string | null>(null)
  const [syncingDrive, setSyncingDrive] = useState(false)

  // Desktop keyboard shortcuts (ignored while typing inside form inputs)
  useEffect(() => {
    if (!room.me) return
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const tag = target?.tagName?.toLowerCase()
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) return
      if (e.metaKey || e.ctrlKey || e.altKey) return

      if (e.code === 'Space') {
        e.preventDefault()
        room.togglePlay()
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        room.seekTo(room.currentTime + 5)
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        room.seekTo(Math.max(0, room.currentTime - 5))
      } else if (e.key.toLowerCase() === 'm') {
        room.setMuted(m => !m)
      } else if (e.key.toLowerCase() === 'f') {
        setPlayerExpanded(v => !v)
      } else if (e.key.toLowerCase() === 'l' && room.currentSong) {
        room.toggleFavorite(room.currentSong.id)
      } else if (e.key.toLowerCase() === 'n') {
        room.nextTrack()
      } else if (e.key.toLowerCase() === 'p') {
        room.prevTrack()
      } else if (e.key === 'Escape') {
        setPlayerExpanded(false)
        setPlaylistMenuSongId(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [room.me, room.currentTime, room.currentSong, room.togglePlay, room.seekTo, room.setMuted, room.toggleFavorite, room.nextTrack, room.prevTrack])

  const meUser = room.me && room.users ? room.users[room.me] : null
  const partnerUser = room.users ? room.users[room.partnerId] : null
  const myFavs = room.me ? (room.favorites[room.me] || []) : []
  const partnerFavs = room.favorites[room.partnerId] || []
  const sharedFavIds = useMemo(() => {
    const pSet = new Set(partnerFavs)
    return myFavs.filter(id => pSet.has(id))
  }, [myFavs, partnerFavs])

  const categories = useMemo(() => {
    const s = new Set<string>(['All'])
    room.songs.forEach(song => { if (song.category) s.add(song.category) })
    return Array.from(s)
  }, [room.songs])

  const filteredSongs = useMemo(() => {
    const q = search.trim().toLowerCase()
    return room.songs.filter(song => {
      if (category !== 'All' && song.category !== category) return false
      if (!q) return true
      return (
        song.title.toLowerCase().includes(q) ||
        song.artist.toLowerCase().includes(q) ||
        song.album.toLowerCase().includes(q) ||
        song.category.toLowerCase().includes(q)
      )
    })
  }, [room.songs, search, category])

  const recentSongs = useMemo(
    () => room.recentSongIds.map(id => room.songs.find(s => s.id === id)).filter((s): s is Song => Boolean(s)),
    [room.recentSongIds, room.songs],
  )

  const topPlayedSongs = useMemo(
    () => [...room.songs].sort((a, b) => (b.playCount || 0) - (a.playCount || 0)).slice(0, 5),
    [room.songs],
  )
  const notedSongs = useMemo(() => room.songs.filter(s => s.note && s.note.trim().length > 0), [room.songs])

  const ourSongsPlaylist = room.playlists.find(p => p.id === 'our-songs') || room.playlists[0] || null
  const activePlaylist = view.startsWith('playlist:')
    ? room.playlists.find(p => p.id === view.slice('playlist:'.length)) || null
    : null

  const unreadChatCount = room.me
    ? room.messages.filter(m => m.senderId !== room.me && !m.readAt).length
    : 0

  if (room.loading) {
    return (
      <div className="min-h-[100dvh] aurora-bg flex flex-col items-center justify-center gap-4">
        <div className="relative">
          <div className="absolute -inset-2 rounded-2xl bg-gradient-to-br from-violet-500/40 to-pink-500/40 blur-xl animate-pulse" />
          <div className="relative w-14 h-14 rounded-2xl bg-gradient-to-br from-violet-500 to-pink-500 flex items-center justify-center shadow-[0_0_40px_rgba(236,72,153,0.4)] ring-1 ring-white/25">
            <Music2 className="text-white" size={26} />
          </div>
        </div>
        <p className="text-xs font-medium tracking-wide text-zinc-400">Connecting to your private room…</p>
      </div>
    )
  }

  if (!room.me || !room.users || !room.presence || !meUser || !partnerUser) {
    return <LoginScreen onLogin={room.login} />
  }

  const users = room.users
  const presence = room.presence
  const myPresence = presence[room.me]
  const partnerPresence = presence[room.partnerId]
  const heroFrom = room.currentSong?.accentFrom || '#7c3aed'
  const heroTo = room.currentSong?.accentTo || '#ec4899'
  const currentDur = Math.max(room.duration || room.currentSong?.durationSec || 0, 1)
  const heroPct = Math.min(100, Math.max(0, (Math.min(currentDur, Math.max(0, room.currentTime)) / currentDur) * 100))

  const viewTitle =
    view === 'home' ? 'Dashboard'
      : view === 'library' ? 'Music Library'
        : view === 'favorites' ? 'Favorites'
          : view === 'memories' ? 'Memories & Vibes'
            : activePlaylist?.name || 'Playlist'

  const handleSyncDrive = async () => {
    setSyncingDrive(true)
    try { await room.syncDrive() }
    catch (err) { room.showToast(err instanceof Error ? err.message : 'Sync failed') }
    finally { setSyncingDrive(false) }
  }

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newPlName.trim()) return
    await room.createPlaylist(newPlName.trim())
    setNewPlName('')
    setShowNewPl(false)
  }

  const handleListenTogether = () => {
    room.setInRoom(true)
    if (room.currentSong) {
      if (!room.playback.isPlaying) room.togglePlay()
      setPlayerExpanded(true)
    } else if (room.songs[0]) {
      room.playSong(room.songs[0].id, room.songs.map(s => s.id))
      setPlayerExpanded(true)
    }
  }

  const playlistMenuSong = playlistMenuSongId ? room.songs.find(s => s.id === playlistMenuSongId) || null : null

  const renderSongRow = (
    song: Song,
    queueIds: string[],
    playlistId?: string | null,
    index?: number,
    compact = false,
  ) => {
    const active = room.playback.songId === song.id
    const playingHere = active && room.playback.isPlaying
    const isFav = myFavs.includes(song.id)
    const partnerLiked = partnerFavs.includes(song.id)

    return (
      <div
        key={song.id}
        className={`group relative flex items-center gap-2.5 sm:gap-3 ${compact ? 'px-2 sm:px-2.5 py-2' : 'px-2.5 sm:px-3 py-2.5'} min-h-[56px] rounded-xl transition-colors ${
          active
            ? 'bg-gradient-to-r from-violet-600/18 via-fuchsia-500/10 to-transparent ring-1 ring-inset ring-pink-400/20'
            : 'hover:bg-white/[0.045] active:bg-white/[0.06]'
        }`}
      >
        {/* Index / Animated EQ / Hover Play (omitted in compact dashboard cards to keep titles uncut) */}
        {index !== undefined && !compact && (
          <button
            type="button"
            onClick={() => playingHere ? room.togglePlay() : room.playSong(song.id, queueIds, playlistId)}
            aria-label={playingHere ? `Pause ${song.title}` : `Play ${song.title}`}
            className="hidden sm:flex w-6 h-6 items-center justify-center shrink-0 cursor-pointer"
          >
            {playingHere ? (
              <span className="flex items-end gap-[2.5px] h-3.5 group-hover:hidden">
                <span className="eq-bar" />
                <span className="eq-bar" />
                <span className="eq-bar" />
              </span>
            ) : (
              <span className={`text-xs font-mono tabular-nums group-hover:hidden ${active ? 'text-pink-300 font-semibold' : 'text-zinc-500'}`}>
                {index + 1}
              </span>
            )}
            <span className="hidden group-hover:flex text-white">
              {playingHere ? <Pause size={13} fill="currentColor" /> : <Play size={13} fill="currentColor" className="ml-0.5" />}
            </span>
          </button>
        )}

        {/* Artwork (with mobile live EQ overlay when active) */}
        <button
          type="button"
          onClick={() => playingHere ? room.togglePlay() : room.playSong(song.id, queueIds, playlistId)}
          className="relative shrink-0 cursor-pointer"
          aria-label={`Play ${song.title}`}
        >
          <Artwork song={song} size={compact ? 'xs' : 'sm'} />
          {playingHere && (
            <span className="sm:hidden absolute inset-0 rounded-xl bg-black/50 flex items-center justify-center">
              <span className="flex items-end gap-[2.5px] h-3.5">
                <span className="eq-bar" />
                <span className="eq-bar" />
                <span className="eq-bar" />
              </span>
            </span>
          )}
        </button>

        {/* Title & Artist */}
        <div
          className="min-w-0 flex-1 cursor-pointer"
          onClick={() => playingHere ? room.togglePlay() : room.playSong(song.id, queueIds, playlistId)}
        >
          <div className="flex items-center gap-2 min-w-0">
            <p className={`text-[13px] font-semibold truncate leading-tight ${active ? 'text-pink-200' : 'text-zinc-100'}`}>
              {song.title}
            </p>
            {partnerLiked && isFav && (
              <span className="hidden sm:inline-flex shrink-0 text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md bg-pink-500/15 text-pink-300 ring-1 ring-inset ring-pink-400/20">
                Both
              </span>
            )}
          </div>
          <p className="text-[11.5px] text-zinc-400 truncate mt-0.5 leading-tight">
            {song.artist}{!compact ? ` · ${song.album}` : ''}
          </p>
        </div>

        {/* Format badge */}
        {!compact && (
          <span className="hidden md:inline-flex w-12 justify-center text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md bg-white/[0.045] text-zinc-400 ring-1 ring-inset ring-white/[0.05] shrink-0">
            {song.format}
          </span>
        )}

        {/* Duration */}
        <span className="hidden sm:inline-block text-[11.5px] font-mono tabular-nums text-zinc-500 w-11 text-right shrink-0">
          {song.durationSec ? formatTime(song.durationSec) : '—'}
        </span>

        {/* Actions */}
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => room.toggleFavorite(song.id)}
            aria-label="Favorite"
            className={`w-8 h-8 rounded-lg flex items-center justify-center transition cursor-pointer ${
              isFav ? 'text-pink-400 hover:bg-pink-500/12' : 'text-zinc-500 sm:text-zinc-600 sm:opacity-70 group-hover:opacity-100 hover:text-pink-300 hover:bg-white/[0.06]'
            }`}
          >
            <Heart size={15} className={isFav ? 'fill-pink-400' : ''} />
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setPlaylistMenuSongId(v => v === song.id ? null : song.id)}
              aria-label="Add to playlist"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-400 sm:text-zinc-500 hover:text-white hover:bg-white/[0.08] transition cursor-pointer"
            >
              <Plus size={15} />
            </button>
            <AnimatePresence>
              {playlistMenuSongId === song.id && (
                <motion.div
                  initial={{ opacity: 0, y: 4, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.96 }}
                  transition={{ duration: 0.14 }}
                  className="hidden sm:block absolute right-0 top-9 w-56 menu-popover rounded-2xl p-1.5 z-30"
                >
                  <button
                    type="button"
                    onClick={() => { setPlaylistMenuSongId(null); room.playNext(song.id) }}
                    className="w-full text-left px-2.5 py-1.5 rounded-xl text-xs text-zinc-200 hover:bg-white/[0.08] flex items-center gap-2 transition cursor-pointer"
                  >
                    <Play size={12} className="text-pink-400" /> Play Next
                  </button>
                  <button
                    type="button"
                    onClick={() => { setPlaylistMenuSongId(null); room.addToQueue(song.id) }}
                    className="w-full text-left px-2.5 py-1.5 rounded-xl text-xs text-zinc-200 hover:bg-white/[0.08] flex items-center gap-2 transition cursor-pointer"
                  >
                    <ListMusic size={12} className="text-violet-300" /> Add to Queue
                  </button>
                  <button
                    type="button"
                    onClick={() => { setPlaylistMenuSongId(null); setEditingSong(song) }}
                    className="w-full text-left px-2.5 py-1.5 rounded-xl text-xs text-zinc-200 hover:bg-white/[0.08] flex items-center gap-2 transition cursor-pointer"
                  >
                    <Pencil size={12} className="text-zinc-400" /> Edit / Memory / Lyrics
                  </button>
                  <div className="my-1 border-t border-white/[0.07]" />
                  <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-500">Add to playlist</p>
                  {room.playlists.map(pl => {
                    const has = pl.songIds.includes(song.id)
                    return (
                      <button
                        key={pl.id}
                        type="button"
                        onClick={() => {
                          setPlaylistMenuSongId(null)
                          if (has) room.removeSongFromPlaylist(pl.id, song.id)
                          else room.addSongToPlaylist(pl.id, song.id)
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-xl text-xs text-zinc-200 hover:bg-white/[0.08] flex items-center justify-between transition cursor-pointer"
                      >
                        <span className="truncate">{pl.name}</span>
                        {has && <span className="text-pink-400 text-[11px] font-bold">✓</span>}
                      </button>
                    )
                  })}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {playlistId && (
            <button
              type="button"
              onClick={() => room.removeSongFromPlaylist(playlistId, song.id)}
              aria-label="Remove from playlist"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>
      </div>
    )
  }

  const renderTracklistHeader = () => (
    <div className="hidden sm:flex items-center gap-3 px-3 pb-2 mb-1 border-b border-white/[0.055] text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
      <span className="w-6 text-center">#</span>
      <span className="w-11 shrink-0" />
      <span className="flex-1">Title</span>
      <span className="hidden md:inline-block w-12 text-center">Format</span>
      <span className="w-11 text-right">Time</span>
      <span className="w-[62px]" />
    </div>
  )

  const playlistDurationSec = activePlaylist
    ? activePlaylist.songIds.reduce((sum, id) => sum + (room.songs.find(s => s.id === id)?.durationSec || 0), 0)
    : 0

  const SidebarContent = (
    <div className="flex flex-col w-full min-w-0 h-full px-3.5 py-4 gap-6 overflow-hidden">
      {/* Brand */}
      <div className="flex items-center justify-between gap-2 px-1.5">
        <button
          type="button"
          onClick={() => { setView('home'); setMobileNavOpen(false) }}
          className="flex items-center gap-3 text-left cursor-pointer"
        >
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-500 via-fuchsia-500 to-rose-500 flex items-center justify-center shadow-[0_8px_24px_rgba(236,72,153,0.32)] ring-1 ring-white/20 shrink-0">
            <Music2 className="text-white" size={18} strokeWidth={2.1} />
          </div>
          <div>
            <h1 className="font-serif text-[19px] font-semibold leading-none text-white tracking-tight">PengiVibes</h1>
            <p className="text-[10px] font-medium text-pink-300/75 mt-1 tracking-wide">Shyam &amp; Penguin</p>
          </div>
        </button>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          aria-label="Close navigation"
          className="md:hidden p-1.5 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
        >
          <X size={16} />
        </button>
      </div>

      {/* Primary Nav */}
      <nav className="space-y-0.5">
        <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500">Menu</p>
        {([
          { id: 'home' as View, label: 'Dashboard', icon: Home },
          { id: 'library' as View, label: 'Music Library', icon: Library, badge: room.songs.length },
          { id: 'favorites' as View, label: 'Favorites', icon: Heart, badge: sharedFavIds.length || undefined },
          { id: 'memories' as View, label: 'Memories & Vibes', icon: Palette },
        ]).map(item => {
          const Icon = item.icon
          const active = view === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => { setView(item.id); setMobileNavOpen(false) }}
              className={`relative w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] font-medium transition cursor-pointer ${
                active
                  ? 'bg-white/[0.08] text-white'
                  : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04]'
              }`}
            >
              {active && (
                <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-r-full bg-gradient-to-b from-violet-400 to-pink-400" />
              )}
              <Icon size={16} className={active ? 'text-pink-300' : 'text-zinc-500'} />
              <span className="flex-1 text-left">{item.label}</span>
              {item.badge !== undefined && (
                <span className="text-[10px] font-mono tabular-nums text-zinc-500">{item.badge}</span>
              )}
            </button>
          )
        })}
      </nav>

      {/* Playlists */}
      <div className="flex-1 min-h-0 flex flex-col">
        <div className="flex items-center justify-between px-3 mb-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500">Playlists</span>
          <button
            type="button"
            onClick={() => setShowNewPl(v => !v)}
            aria-label="New playlist"
            title="New playlist"
            className="p-1 rounded-lg hover:bg-white/10 text-zinc-500 hover:text-pink-300 transition cursor-pointer"
          >
            <Plus size={14} />
          </button>
        </div>

        <AnimatePresence>
          {showNewPl && (
            <motion.form
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              onSubmit={handleCreatePlaylist}
              className="mb-2 flex gap-1.5 px-1 overflow-hidden"
            >
              <input
                value={newPlName}
                onChange={e => setNewPlName(e.target.value)}
                placeholder="Playlist name…"
                autoFocus
                className="flex-1 h-9 sm:h-8 px-2.5 rounded-lg bg-white/[0.05] border border-white/10 text-base sm:text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-pink-400/60 min-w-0"
              />
              <button type="submit" className="px-2.5 h-8 rounded-lg bg-pink-500/85 hover:bg-pink-500 text-white text-xs font-semibold transition cursor-pointer">
                Add
              </button>
            </motion.form>
          )}
        </AnimatePresence>

        <div className="flex-1 overflow-y-auto space-y-0.5 pr-1">
          {room.playlists.map(pl => {
            const v: View = `playlist:${pl.id}`
            const active = view === v
            return (
              <button
                key={pl.id}
                type="button"
                onClick={() => { setView(v); setMobileNavOpen(false) }}
                className={`relative w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[12.5px] font-medium transition cursor-pointer ${
                  active ? 'bg-white/[0.08] text-pink-200' : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04]'
                }`}
              >
                {active && (
                  <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-4 rounded-r-full bg-gradient-to-b from-violet-400 to-pink-400" />
                )}
                <ListMusic size={14} className={pl.isSystem ? 'text-pink-400 shrink-0' : 'text-zinc-500 shrink-0'} />
                <span className="truncate flex-1 text-left">{pl.name}</span>
                <span className="text-[10px] font-mono tabular-nums text-zinc-500">{pl.songIds.length}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Footer */}
      <div className="space-y-2.5 pt-3 pb-[max(0px,env(safe-area-inset-bottom))] border-t border-white/[0.065] shrink-0">
        <button
          type="button"
          onClick={() => { setShowUpload(true); setMobileNavOpen(false) }}
          className="w-full h-9 rounded-xl glass-btn text-xs font-semibold text-zinc-200 flex items-center justify-center gap-2 cursor-pointer"
        >
          <Upload size={13} className="text-pink-400" /> Upload Song
        </button>

        <div className="flex items-center justify-between gap-2 px-1">
          <button
            type="button"
            onClick={() => { setShowProfile(true); setMobileNavOpen(false) }}
            className="flex items-center gap-2.5 min-w-0 flex-1 text-left rounded-xl p-1 -ml-1 hover:bg-white/[0.04] transition cursor-pointer"
          >
            <Avatar user={meUser} size="sm" online={myPresence.online} inRoom={myPresence.inRoom} />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate leading-tight">{meUser.displayName}</p>
              <p className="text-[10px] text-zinc-500 truncate mt-0.5 leading-tight">{meUser.bio || 'Profile & password'}</p>
            </div>
          </button>
          <button
            type="button"
            onClick={room.logout}
            aria-label="Log out"
            title="Log out"
            className="p-2 rounded-xl hover:bg-rose-500/12 text-zinc-500 hover:text-rose-300 transition cursor-pointer"
          >
            <LogOut size={14} />
          </button>
        </div>
      </div>
    </div>
  )

  return (
    <div className="h-[100dvh] w-full overflow-hidden aurora-bg flex flex-col">
      <HeartBurst hearts={room.hearts} />

      {/* Toast Notification */}
      <AnimatePresence>
        {room.toast && (
          <motion.div
            initial={{ opacity: 0, y: -14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -14, scale: 0.96 }}
            className="fixed top-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full glass-panel text-xs font-semibold text-pink-200 ring-1 ring-pink-400/25"
          >
            {room.toast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main 3-Column Studio Shell (no z-index trap so dropdown z-30 stays above backdrop z-20) */}
      <div className="relative flex-1 flex min-h-0 overflow-hidden">
        {/* Desktop Left Sidebar */}
        <aside className="hidden md:flex w-[224px] xl:w-[244px] shrink-0 overflow-hidden border-r border-white/[0.065] bg-[#07050e]/75 backdrop-blur-xl">
          {SidebarContent}
        </aside>

        {/* Mobile Nav Drawer */}
        <AnimatePresence>
          {mobileNavOpen && (
            <div className="fixed inset-0 z-50 md:hidden bg-black/65 backdrop-blur-sm" onClick={() => setMobileNavOpen(false)}>
              <motion.aside
                initial={{ x: '-100%' }}
                animate={{ x: 0 }}
                exit={{ x: '-100%' }}
                transition={{ type: 'spring', damping: 30, stiffness: 300 }}
                onClick={e => e.stopPropagation()}
                className="w-72 h-full glass-panel border-y-0 border-l-0"
              >
                {SidebarContent}
              </motion.aside>
            </div>
          )}
        </AnimatePresence>

        {/* Center Main Stage */}
        <main className="flex-1 flex flex-col min-w-0 min-h-0">
          {/* Unified Top Header Bar (matches Chat header height 64px on desktop) */}
          <header className="min-h-[56px] sm:h-[64px] pt-[env(safe-area-inset-top)] px-3.5 sm:px-6 border-b border-white/[0.065] flex items-center justify-between gap-2.5 shrink-0 bg-[#07050e]/55 backdrop-blur-md">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => { setView('home'); setMobileNavOpen(false) }}
                className="md:hidden w-8 h-8 rounded-xl bg-gradient-to-br from-violet-500 via-fuchsia-500 to-rose-500 flex items-center justify-center shadow-md ring-1 ring-white/20 shrink-0 cursor-pointer"
                aria-label="PengiVibes home"
              >
                <Music2 size={15} className="text-white" strokeWidth={2.2} />
              </button>

              <span className="text-[14px] sm:text-[13px] font-semibold text-white sm:text-zinc-200 truncate">{viewTitle}</span>

              {presence.listeningTogether ? (
                <div className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-full bg-pink-500/15 ring-1 ring-inset ring-pink-400/35 text-[10px] sm:text-[11px] font-semibold text-pink-200 shrink-0">
                  <Heart size={10} className="fill-pink-400 text-pink-400 animate-pulse" />
                  <span className="hidden sm:inline">Together Live</span>
                  <span className="sm:hidden">Live</span>
                </div>
              ) : (
                <div className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.04] ring-1 ring-inset ring-white/[0.07] text-[11px] text-zinc-400 shrink-0">
                  <span className={`w-1.5 h-1.5 rounded-full ${room.driveEnabled ? 'bg-emerald-400' : 'bg-violet-400'}`} />
                  {room.driveEnabled ? 'Drive Linked' : 'Sample Mode'}
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {/* Compact telemetry chip */}
              <div className="hidden sm:inline-flex items-center gap-3 h-8 px-3 rounded-full bg-white/[0.035] ring-1 ring-inset ring-white/[0.07] text-[11px] tabular-nums">
                <span className="inline-flex items-center gap-1.5 text-zinc-300">
                  <Clock size={11} className="text-pink-400" />
                  {formatDurationLong(presence.totalTogetherSec)}
                </span>
                <span className="w-px h-3 bg-white/10" />
                {room.syncStatus === 'synced' ? (
                  <span className="inline-flex items-center gap-1.5 text-emerald-300 font-medium">
                    <Wifi size={11} />
                    {room.rttMs !== null ? `${room.rttMs}ms` : 'Synced'}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-amber-300 font-medium animate-pulse">
                    <WifiOff size={11} />
                    {room.syncStatus === 'reconnecting' ? 'Syncing' : 'Offline'}
                  </span>
                )}
              </div>

              {/* Mobile sync status dot */}
              <span
                title={room.syncStatus === 'synced' ? `Synced${room.rttMs !== null ? ` · ${room.rttMs}ms` : ''}` : 'Reconnecting'}
                className="sm:hidden inline-flex items-center justify-center w-8 h-8 rounded-xl bg-white/[0.035] ring-1 ring-inset ring-white/[0.07]"
              >
                {room.syncStatus === 'synced' ? (
                  <Wifi size={13} className="text-emerald-400" />
                ) : (
                  <WifiOff size={13} className="text-amber-400 animate-pulse" />
                )}
              </span>

              <button
                type="button"
                onClick={() => setChatOpenMobile(true)}
                aria-label="Open chat"
                className="hidden md:flex xl:hidden relative w-8 h-8 rounded-xl glass-btn text-zinc-300 hover:text-white items-center justify-center cursor-pointer"
              >
                <MessageCircle size={14} />
                {unreadChatCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-pink-500 text-[9px] font-bold text-white flex items-center justify-center">
                    {unreadChatCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={handleSyncDrive}
                disabled={syncingDrive}
                title="Sync songs & state from Google Drive"
                aria-label="Sync Google Drive"
                className="w-8 h-8 rounded-xl glass-btn text-zinc-300 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <RefreshCw size={14} className={syncingDrive ? 'animate-spin' : ''} />
              </button>

              <button
                type="button"
                onClick={() => setShowProfile(true)}
                aria-label="Open profile"
                className="md:hidden shrink-0 cursor-pointer"
              >
                <Avatar user={meUser} size="xs" online={myPresence.online} inRoom={myPresence.inRoom} />
              </button>
            </div>
          </header>

          {/* Scrollable View Body */}
          <div className="flex-1 overflow-y-auto px-3.5 sm:px-7 py-4 sm:py-6 min-h-0">
            <div className="max-w-5xl mx-auto space-y-5 sm:space-y-6 pb-3 sm:pb-4">
              {/* HOME / DASHBOARD */}
              {view === 'home' && (
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.28 }} className="space-y-6">
                  {/* Dynamic Bento Hero */}
                  <section
                    className="relative overflow-hidden rounded-[22px] sm:rounded-[26px] border border-white/[0.08] p-4 sm:p-7 shadow-[0_24px_64px_rgba(0,0,0,0.42)]"
                    style={{
                      background: `radial-gradient(ellipse 55% 80% at 88% 25%, ${heroFrom}30, transparent 65%), radial-gradient(ellipse 45% 70% at 20% 95%, ${heroTo}1e, transparent 65%), linear-gradient(145deg, rgba(22,16,38,0.86) 0%, rgba(11,8,20,0.92) 100%)`,
                    }}
                  >
                    <div className="relative grid grid-cols-1 2xl:grid-cols-[minmax(0,1fr)_292px] gap-4 sm:gap-5 items-center">
                      {/* Left editorial greeting */}
                      <div className="space-y-3 sm:space-y-3.5 min-w-0">
                        <div className="inline-flex items-center gap-1.5 text-[10px] sm:text-[10.5px] font-semibold uppercase tracking-[0.16em] text-pink-300/90 whitespace-nowrap">
                          <Sparkles size={11} /> Our Private Music Room
                        </div>
                        <h2 className="font-serif text-[28px] sm:text-[38px] xl:text-[40px] font-semibold text-white tracking-tight leading-[1.1] whitespace-nowrap">
                          {greetingFor(meUser.displayName)} <span className="text-pink-400">❤️</span>
                        </h2>
                        <p className="text-[13px] sm:text-[13.5px] text-zinc-300/85 leading-relaxed max-w-lg">
                          {partnerPresence.inRoom
                            ? `${partnerUser.displayName} is inside the room right now — press play to listen beat-for-beat in sync.`
                            : partnerPresence.online
                              ? `${partnerUser.displayName} is online. Queue up a favorite track and share the moment.`
                              : 'Every beat stays locked in sync whenever you and your favorite person tune in together.'}
                        </p>
                        <div className="pt-1 flex flex-wrap items-center gap-2 sm:gap-2.5">
                          <button
                            type="button"
                            onClick={handleListenTogether}
                            className="inline-flex items-center justify-center gap-1.5 sm:gap-2 h-10 px-3.5 sm:px-5 rounded-xl bg-gradient-to-r from-violet-600 via-fuchsia-500 to-pink-500 text-white text-[12px] sm:text-[13px] font-semibold whitespace-nowrap shadow-[0_10px_28px_rgba(236,72,153,0.34)] hover:brightness-110 active:scale-[0.98] transition cursor-pointer shrink-0"
                          >
                            <Disc3 size={15} className={room.playback.isPlaying ? 'animate-spin' : ''} />
                            Listen Together
                          </button>
                          <button
                            type="button"
                            onClick={() => setView('library')}
                            className="inline-flex items-center justify-center gap-1.5 sm:gap-2 h-10 px-3.5 sm:px-4 rounded-xl glass-btn text-[12px] sm:text-[13px] font-medium text-zinc-200 whitespace-nowrap cursor-pointer shrink-0"
                          >
                            <Library size={14} /> Library ({room.songs.length})
                          </button>
                        </div>
                      </div>

                      {/* Right integrated Now Playing spotlight + dual avatars */}
                      <div className="rounded-2xl bg-black/35 backdrop-blur-xl border border-white/[0.08] p-4 space-y-3.5 shadow-inner min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-pink-300/90 whitespace-nowrap">
                            {room.playback.isPlaying ? 'Now Playing' : 'Ready to Play'}
                          </span>
                          <div className="flex items-center -space-x-1.5 shrink-0">
                            <Avatar user={users.Shyam} size="xs" inRoom={presence.Shyam.inRoom} glow={presence.listeningTogether} />
                            <Avatar user={users.Penguin} size="xs" inRoom={presence.Penguin.inRoom} glow={presence.listeningTogether} />
                          </div>
                        </div>

                        {room.currentSong ? (
                          <>
                            <div className="flex items-center gap-3.5">
                              <button type="button" onClick={() => setPlayerExpanded(true)} className="shrink-0 cursor-pointer">
                                <Artwork song={room.currentSong} size="md" spinning={room.playback.isPlaying} />
                              </button>
                              <div className="min-w-0 flex-1">
                                <p className="text-sm font-semibold text-white truncate">{room.currentSong.title}</p>
                                <p className="text-xs text-zinc-400 truncate mt-0.5">{room.currentSong.artist}</p>
                              </div>
                              <button
                                type="button"
                                onClick={room.togglePlay}
                                aria-label={room.playback.isPlaying ? 'Pause' : 'Play'}
                                className="w-9 h-9 rounded-full bg-white text-[#090612] flex items-center justify-center shrink-0 hover:scale-105 active:scale-95 transition cursor-pointer"
                              >
                                {room.playback.isPlaying ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" className="ml-0.5" />}
                              </button>
                            </div>
                            <div className="space-y-1.5">
                              <div className="h-1 rounded-full bg-white/[0.1] overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-violet-400 to-pink-400 transition-[width] duration-300"
                                  style={{ width: `${heroPct}%` }}
                                />
                              </div>
                              <div className="flex justify-between text-[10px] font-mono tabular-nums text-zinc-500">
                                <span>{formatTime(room.currentTime)}</span>
                                <span>{formatTime(room.duration || room.currentSong.durationSec)}</span>
                              </div>
                            </div>
                          </>
                        ) : (
                          <p className="text-xs text-zinc-400 py-4 text-center">Upload songs or pick a track from your library.</p>
                        )}
                      </div>
                    </div>
                  </section>

                  {/* Compact Bento Stat Row */}
                  <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    {([
                      { label: 'Songs in Library', value: String(room.songs.length), sub: room.driveEnabled ? 'Google Drive' : 'Built-in samples', icon: Music2, accent: 'text-violet-300' },
                      { label: 'Shared Favorites', value: String(sharedFavIds.length), sub: `${myFavs.length} yours · ${partnerFavs.length} partner`, icon: Heart, accent: 'text-pink-300' },
                      { label: 'Time Together', value: formatDurationLong(presence.totalTogetherSec), sub: 'Synced listening', icon: Clock, accent: 'text-fuchsia-300' },
                      { label: 'Room Presence', value: presence.listeningTogether ? 'Live' : (partnerPresence.online ? 'Ready' : 'Solo'), sub: partnerPresence.inRoom ? `${partnerUser.displayName} in room` : partnerPresence.online ? `${partnerUser.displayName} online` : `${partnerUser.displayName} away`, icon: Sparkles, accent: 'text-emerald-300' },
                    ]).map(stat => {
                      const Icon = stat.icon
                      return (
                        <div key={stat.label} className="surface-elevated rounded-2xl p-3.5 sm:p-4">
                          <div className="flex items-center justify-between gap-2 mb-1.5 sm:mb-2">
                            <span className="text-[10.5px] sm:text-[11px] font-medium text-zinc-400 truncate">{stat.label}</span>
                            <Icon size={13} className={`${stat.accent} shrink-0`} />
                          </div>
                          <p className="text-lg sm:text-xl font-bold text-white tabular-nums tracking-tight">{stat.value}</p>
                          <p className="text-[10.5px] sm:text-[11px] text-zinc-500 mt-0.5 truncate">{stat.sub}</p>
                        </div>
                      )
                    })}
                  </section>

                  {/* Balanced 2-Column Track Cards */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    {ourSongsPlaylist && (
                      <section className="surface-elevated rounded-3xl p-5 flex flex-col gap-3">
                        <div className="flex items-center justify-between gap-3 pb-2 border-b border-white/[0.055]">
                          <div className="min-w-0">
                            <h3 className="text-[15px] font-semibold text-white truncate">{ourSongsPlaylist.name}</h3>
                            <p className="text-[11.5px] text-zinc-400 truncate mt-0.5">{ourSongsPlaylist.description}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setView(`playlist:${ourSongsPlaylist.id}`)}
                            className="inline-flex items-center gap-1 text-[11.5px] text-pink-300 hover:text-pink-200 font-semibold shrink-0 cursor-pointer"
                          >
                            Open <ArrowRight size={12} />
                          </button>
                        </div>
                        <div className="space-y-0.5">
                          {ourSongsPlaylist.songIds.slice(0, 4).map((id, i) => {
                            const s = room.songs.find(x => x.id === id)
                            return s ? renderSongRow(s, ourSongsPlaylist.songIds, null, i, true) : null
                          })}
                          {ourSongsPlaylist.songIds.length === 0 && (
                            <p className="text-xs text-zinc-500 py-6 text-center">Save your special songs here with the + button.</p>
                          )}
                        </div>
                      </section>
                    )}

                    <section className="surface-elevated rounded-3xl p-5 flex flex-col gap-3">
                      <div className="flex items-center justify-between gap-3 pb-2 border-b border-white/[0.055]">
                        <div className="min-w-0">
                          <h3 className="text-[15px] font-semibold text-white truncate">Recently Played</h3>
                          <p className="text-[11.5px] text-zinc-400 truncate mt-0.5">Pick up where you left off</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setView('library')}
                          className="inline-flex items-center gap-1 text-[11.5px] text-pink-300 hover:text-pink-200 font-semibold shrink-0 cursor-pointer"
                        >
                          All songs <ArrowRight size={12} />
                        </button>
                      </div>
                      <div className="space-y-0.5">
                        {(recentSongs.length ? recentSongs : room.songs).slice(0, 4).map((s, i) =>
                          renderSongRow(s, room.songs.map(x => x.id), null, i, true),
                        )}
                      </div>
                    </section>
                  </div>
                </motion.div>
              )}

              {/* MUSIC LIBRARY */}
              {view === 'library' && (
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                    <div>
                      <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-white tracking-tight">Music Library</h2>
                      <p className="text-[13px] text-zinc-400 mt-1">
                        {room.songs.length} tracks · {room.driveEnabled ? 'Streamed privately from Google Drive' : 'Built-in sample tracks'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowUpload(true)}
                      className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl bg-gradient-to-r from-violet-600 to-pink-500 text-white text-xs font-semibold shadow-[0_8px_24px_rgba(236,72,153,0.3)] hover:brightness-110 transition cursor-pointer shrink-0"
                    >
                      <Upload size={14} /> Upload Song
                    </button>
                  </div>

                  {/* Search & Filter Chips */}
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <div className="relative flex-1">
                      <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500" />
                      <input
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                        placeholder="Search songs, artists, albums…"
                        className="w-full h-11 sm:h-10 pl-10 pr-4 rounded-xl bg-white/[0.04] border border-white/[0.08] text-base sm:text-[13px] text-white placeholder-zinc-500 focus:outline-none focus:bg-white/[0.06] focus:border-pink-400/55 transition"
                      />
                    </div>
                    <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                      {categories.map(cat => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setCategory(cat)}
                          className={`px-3.5 h-10 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                            category === cat
                              ? 'bg-white text-[#090612] shadow-md'
                              : 'glass-btn text-zinc-400 hover:text-white'
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="surface-elevated rounded-3xl p-3 sm:p-4">
                    {filteredSongs.length === 0 ? (
                      <p className="text-center text-sm text-zinc-500 py-12">No songs match your search.</p>
                    ) : (
                      <>
                        {renderTracklistHeader()}
                        <div className="space-y-0.5">
                          {filteredSongs.map((song, i) => renderSongRow(song, filteredSongs.map(s => s.id), null, i))}
                        </div>
                      </>
                    )}
                  </div>
                </motion.div>
              )}

              {/* FAVORITES */}
              {view === 'favorites' && (
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
                  <div>
                    <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-white tracking-tight">Favorites <span className="text-pink-400">❤️</span></h2>
                    <p className="text-[13px] text-zinc-400 mt-1">Songs loved by you, {partnerUser.displayName}, or both of you.</p>
                  </div>

                  <div className="inline-flex p-1 rounded-xl bg-white/[0.04] ring-1 ring-inset ring-white/[0.07]">
                    {([
                      { id: 'shared', label: `Shared · ${sharedFavIds.length}` },
                      { id: 'mine', label: `${meUser.displayName} · ${myFavs.length}` },
                      { id: 'partner', label: `${partnerUser.displayName} · ${partnerFavs.length}` },
                    ] as const).map(tab => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setFavTab(tab.id)}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold tabular-nums transition cursor-pointer ${
                          favTab === tab.id ? 'bg-white text-[#090612] shadow-sm' : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <div className="surface-elevated rounded-3xl p-3 sm:p-4">
                    {(() => {
                      const ids = favTab === 'shared' ? sharedFavIds : favTab === 'mine' ? myFavs : partnerFavs
                      const list = ids.map(id => room.songs.find(s => s.id === id)).filter((s): s is Song => Boolean(s))
                      return list.length === 0 ? (
                        <p className="text-center text-sm text-zinc-500 py-12">Tap the heart icon on any song to save it here.</p>
                      ) : (
                        <>
                          {renderTracklistHeader()}
                          <div className="space-y-0.5">{list.map((s, i) => renderSongRow(s, ids, null, i))}</div>
                        </>
                      )
                    })()}
                  </div>
                </motion.div>
              )}

              {/* MEMORIES & VIBES */}
              {view === 'memories' && (
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
                  <div>
                    <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-white tracking-tight">Memories &amp; Vibes <span className="text-pink-400">✨</span></h2>
                    <p className="text-[13px] text-zinc-400 mt-1">Customize your shared room mood and revisit your favorite moments together.</p>
                  </div>

                  {/* Shared Mood Theme Switcher */}
                  <section className="surface-elevated rounded-3xl p-5 space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-white">Shared Room Mood</h3>
                        <p className="text-xs text-zinc-400 mt-0.5">Changes the atmosphere live for both Shyam &amp; Penguin.</p>
                      </div>
                      <Palette size={16} className="text-pink-300" />
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {THEME_OPTIONS.map(t => {
                        const active = room.theme === t.id
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => room.changeTheme(t.id)}
                            className={`flex items-center gap-2.5 p-3 rounded-2xl border transition cursor-pointer ${
                              active
                                ? 'border-pink-400/60 bg-white/[0.08] shadow-lg'
                                : 'border-white/[0.07] bg-white/[0.025] hover:bg-white/[0.055]'
                            }`}
                          >
                            <span className={`w-6 h-6 rounded-full bg-gradient-to-br ${t.swatch} shrink-0 ring-2 ${active ? 'ring-white/60' : 'ring-white/10'}`} />
                            <span className="text-xs font-semibold text-white truncate">{t.label}</span>
                          </button>
                        )
                      })}
                    </div>
                  </section>

                  {/* Stats Summary */}
                  <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    {([
                      { label: 'Together Time', value: formatDurationLong(presence.totalTogetherSec), sub: 'Live synced clock' },
                      { label: 'Shared Sessions', value: String(room.listeningSessions.length), sub: 'Recent hangouts' },
                      { label: 'Messages Shared', value: String(room.messages.length), sub: 'Private room chat' },
                      { label: 'Saved Memories', value: String(notedSongs.length), sub: 'Songs with notes' },
                    ]).map(stat => (
                      <div key={stat.label} className="surface-elevated rounded-2xl p-4">
                        <p className="text-[11px] font-medium text-zinc-400">{stat.label}</p>
                        <p className="text-xl font-bold text-white tabular-nums mt-1">{stat.value}</p>
                        <p className="text-[10.5px] text-zinc-500 mt-0.5">{stat.sub}</p>
                      </div>
                    ))}
                  </section>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    {/* Top Played */}
                    <section className="surface-elevated rounded-3xl p-5 space-y-3">
                      <h3 className="text-sm font-semibold text-white pb-2 border-b border-white/[0.06]">Top Played Together</h3>
                      <div className="space-y-1.5">
                        {topPlayedSongs.map((s, idx) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => room.playSong(s.id, topPlayedSongs.map(x => x.id))}
                            className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-white/[0.05] text-left transition cursor-pointer"
                          >
                            <span className="w-5 text-xs font-mono tabular-nums text-pink-300 text-center">{idx + 1}</span>
                            <Artwork song={s} size="xs" />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold text-white truncate">{s.title}</p>
                              <p className="text-[10.5px] text-zinc-400 truncate">{s.artist}</p>
                            </div>
                            <span className="text-[11px] font-mono tabular-nums text-zinc-400 shrink-0">{s.playCount || 0} plays</span>
                          </button>
                        ))}
                      </div>
                    </section>

                    {/* Memory Notes */}
                    <section className="surface-elevated rounded-3xl p-5 space-y-3">
                      <h3 className="text-sm font-semibold text-white pb-2 border-b border-white/[0.06]">Song Memory Notes ❤️</h3>
                      {notedSongs.length === 0 ? (
                        <p className="text-xs text-zinc-500 py-8 text-center">
                          Tap <strong>+</strong> on any song → <strong>Edit / Memory / Lyrics</strong> to attach a sweet memory note.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {notedSongs.map(s => (
                            <div key={s.id} className="p-3 rounded-2xl bg-white/[0.03] border border-white/[0.06] space-y-1.5">
                              <div className="flex items-center gap-2.5">
                                <Artwork song={s} size="xs" />
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs font-semibold text-white truncate">{s.title}</p>
                                  <p className="text-[10.5px] text-zinc-400 truncate">{s.artist}</p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setEditingSong(s)}
                                  className="p-1.5 rounded-lg text-zinc-500 hover:text-white cursor-pointer"
                                  aria-label="Edit note"
                                >
                                  <Pencil size={12} />
                                </button>
                              </div>
                              <p className="text-xs text-pink-100/90 italic leading-relaxed">&ldquo;{s.note}&rdquo;</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  </div>
                </motion.div>
              )}

              {/* PLAYLIST DETAIL */}
              {activePlaylist && (
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
                  <div
                    className="relative overflow-hidden rounded-[26px] border border-white/[0.08] p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5"
                    style={{
                      background: `radial-gradient(ellipse 60% 90% at 15% 20%, ${heroFrom}35, transparent 65%), linear-gradient(145deg, rgba(22,16,38,0.88) 0%, rgba(11,8,20,0.94) 100%)`,
                    }}
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-violet-500 via-fuchsia-500 to-rose-500 flex items-center justify-center shadow-[0_12px_32px_rgba(236,72,153,0.35)] ring-1 ring-white/20 shrink-0">
                        <ListMusic size={32} className="text-white" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-pink-300/90">
                          {activePlaylist.isSystem ? 'Shared Playlist' : 'Playlist'}
                        </p>
                        {editingPlName !== null && !activePlaylist.isSystem ? (
                          <form
                            onSubmit={async e => {
                              e.preventDefault()
                              const nextName = editingPlName.trim()
                              setEditingPlName(null)
                              if (nextName && nextName !== activePlaylist.name) {
                                await room.updatePlaylist(activePlaylist.id, { name: nextName })
                              }
                            }}
                            className="flex items-center gap-2 mt-1"
                          >
                            <input
                              value={editingPlName}
                              onChange={e => setEditingPlName(e.target.value)}
                              autoFocus
                              onBlur={() => setEditingPlName(null)}
                              className="h-9 px-3 rounded-xl bg-white/[0.08] border border-pink-400/50 text-base sm:text-lg font-semibold text-white focus:outline-none"
                            />
                          </form>
                        ) : (
                          <div className="flex items-center gap-2 min-w-0">
                            <h2 className="font-serif text-2xl sm:text-4xl font-semibold text-white truncate mt-0.5">{activePlaylist.name}</h2>
                            {!activePlaylist.isSystem && (
                              <button
                                type="button"
                                onClick={() => setEditingPlName(activePlaylist.name)}
                                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
                                aria-label="Rename playlist"
                              >
                                <Pencil size={14} />
                              </button>
                            )}
                          </div>
                        )}
                        <p className="text-xs text-zinc-400 mt-1 tabular-nums">
                          {activePlaylist.songIds.length} songs{playlistDurationSec > 0 ? ` · ${formatDurationLong(playlistDurationSec)}` : ''}
                          {activePlaylist.description ? ` · ${activePlaylist.description}` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {activePlaylist.songIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => room.playSong(activePlaylist.songIds[0], activePlaylist.songIds, activePlaylist.id)}
                          className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-white text-[#090612] text-sm font-semibold hover:scale-[1.02] active:scale-[0.98] transition shadow-lg cursor-pointer"
                        >
                          <Play size={15} fill="currentColor" /> Play All
                        </button>
                      )}
                      {!activePlaylist.isSystem && (
                        <button
                          type="button"
                          onClick={async () => { await room.deletePlaylist(activePlaylist.id); setView('home') }}
                          className="w-10 h-10 rounded-xl glass-btn text-zinc-400 hover:text-rose-400 flex items-center justify-center cursor-pointer"
                          aria-label="Delete playlist"
                        >
                          <Trash2 size={16} />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="surface-elevated rounded-3xl p-3 sm:p-4">
                    {activePlaylist.songIds.length === 0 ? (
                      <p className="text-center text-sm text-zinc-500 py-12">This playlist is empty — add songs from the Music Library using +.</p>
                    ) : (
                      <>
                        {renderTracklistHeader()}
                        <div className="space-y-0.5">
                          {activePlaylist.songIds.map((id, i) => {
                            const s = room.songs.find(x => x.id === id)
                            return s ? renderSongRow(s, activePlaylist.songIds, activePlaylist.id, i) : null
                          })}
                        </div>
                      </>
                    )}
                  </div>
                </motion.div>
              )}
            </div>
          </div>
        </main>

        {/* Desktop Right Dock: Chat & Shared Queue Tabs (only >= xl so 1024px tablets stay spacious!) */}
        <aside className="hidden xl:flex w-[300px] 2xl:w-[340px] shrink-0 border-l border-white/[0.065] bg-[#07050e]/75 backdrop-blur-xl flex-col min-h-0">
          <div className="h-[64px] px-3 border-b border-white/[0.065] flex items-center gap-1 shrink-0 bg-[#07050e]/40 backdrop-blur-md">
            <button
              type="button"
              onClick={() => setDockTab('chat')}
              className={`flex-1 h-9 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                dockTab === 'chat' ? 'bg-white/[0.1] text-white' : 'text-zinc-500 hover:text-zinc-200'
              }`}
            >
              <MessageCircle size={13} /> Chat
              {unreadChatCount > 0 && dockTab !== 'chat' && (
                <span className="min-w-4 h-4 px-1 rounded-full bg-pink-500 text-[9px] font-bold text-white flex items-center justify-center">
                  {unreadChatCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setDockTab('queue')}
              className={`flex-1 h-9 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                dockTab === 'queue' ? 'bg-white/[0.1] text-white' : 'text-zinc-500 hover:text-zinc-200'
              }`}
            >
              <ListMusic size={13} /> Queue
            </button>
          </div>
          <div className="flex-1 min-h-0 flex flex-col">
            {dockTab === 'chat' ? (
              <ChatPanel
                me={room.me}
                partner={partnerUser}
                partnerPresence={partnerPresence}
                messages={room.messages}
                songs={room.songs}
                currentSong={room.currentSong}
                currentTime={room.currentTime}
                typing={room.partnerTyping}
                open={dockTab === 'chat'}
                onSend={room.sendChat}
                onReact={room.reactToMessage}
                onPlaySharedSong={(songId, pos) => {
                  room.playSong(songId, room.songs.map(s => s.id))
                  if (typeof pos === 'number' && pos > 0) window.setTimeout(() => room.seekTo(pos), 450)
                }}
                onTyping={room.sendTyping}
                onMarkRead={room.markMessagesRead}
              />
            ) : (
              <QueuePanel
                songs={room.songs}
                playback={room.playback}
                onPlaySong={(songId, q) => room.playSong(songId, q)}
                onTogglePlay={room.togglePlay}
                onMove={room.moveInQueue}
                onRemove={room.removeFromQueue}
              />
            )}
          </div>
        </aside>

        {/* Slide-Over Chat Drawer (< xl) */}
        <AnimatePresence>
          {chatOpenMobile && (
            <div className="fixed inset-0 z-50 xl:hidden bg-black/65 backdrop-blur-sm flex justify-end" onClick={() => setChatOpenMobile(false)}>
              <motion.aside
                initial={{ x: '100%' }}
                animate={{ x: 0 }}
                exit={{ x: '100%' }}
                transition={{ type: 'spring', damping: 30, stiffness: 300 }}
                onClick={e => e.stopPropagation()}
                className="w-full max-w-sm h-full glass-panel border-y-0 border-r-0"
              >
                <ChatPanel
                  me={room.me}
                  partner={partnerUser}
                  partnerPresence={partnerPresence}
                  messages={room.messages}
                  songs={room.songs}
                  currentSong={room.currentSong}
                  currentTime={room.currentTime}
                  typing={room.partnerTyping}
                  open={chatOpenMobile}
                  onClose={() => setChatOpenMobile(false)}
                  onSend={room.sendChat}
                  onReact={room.reactToMessage}
                  onPlaySharedSong={(songId, pos) => {
                    room.playSong(songId, room.songs.map(s => s.id))
                    setChatOpenMobile(false)
                    if (typeof pos === 'number' && pos > 0) window.setTimeout(() => room.seekTo(pos), 450)
                  }}
                  onTyping={room.sendTyping}
                  onMarkRead={room.markMessagesRead}
                />
              </motion.aside>
            </div>
          )}
        </AnimatePresence>
      </div>

      {/* Persistent Bottom Player Dock */}
      <PlayerBar
        song={room.currentSong}
        playback={room.playback}
        users={users}
        presence={presence}
        currentTime={room.currentTime}
        duration={room.duration}
        volume={room.volume}
        muted={room.muted}
        isFav={room.currentSong ? myFavs.includes(room.currentSong.id) : false}
        visualizerLevels={room.visualizerLevels}
        audioBlocked={room.audioBlocked}
        isBuffering={room.isBuffering}
        expanded={playerExpanded}
        unreadChat={unreadChatCount}
        sleepMode={room.sleepMode}
        sleepRemainingSec={room.sleepRemainingSec}
        onSetSleepTimer={room.setSleepTimer}
        onEditSong={song => { setPlayerExpanded(false); setEditingSong(song) }}
        onSetExpanded={setPlayerExpanded}
        onTogglePlay={room.togglePlay}
        onPrev={room.prevTrack}
        onNext={room.nextTrack}
        onSeek={room.seekTo}
        onToggleShuffle={room.toggleShuffle}
        onCycleRepeat={room.cycleRepeat}
        onVolumeChange={room.setVolume}
        onToggleMute={() => room.setMuted(m => !m)}
        onToggleFav={() => { if (room.currentSong) room.toggleFavorite(room.currentSong.id) }}
        onSendHeart={() => room.sendHeart('❤️')}
        onUnlockAudio={room.unlockAudio}
        onToggleChat={() => setChatOpenMobile(v => !v)}
      />

      {/* Native-Style Mobile Bottom Navigation Bar (< md) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden relative z-30 border-t border-white/[0.07] bg-[#080611]/95 backdrop-blur-2xl pb-[max(0.35rem,env(safe-area-inset-bottom))] pt-1 px-2 grid grid-cols-5 shrink-0"
      >
        {([
          { id: 'home', label: 'Home', icon: Home, active: view === 'home', onClick: () => setView('home') },
          { id: 'library', label: 'Library', icon: Library, active: view === 'library', onClick: () => setView('library') },
          { id: 'favorites', label: 'Favorites', icon: Heart, active: view === 'favorites', onClick: () => setView('favorites') },
          { id: 'playlists', label: 'Playlists', icon: ListMusic, active: view.startsWith('playlist:') || mobileNavOpen, onClick: () => setMobileNavOpen(true) },
          { id: 'chat', label: 'Chat', icon: MessageCircle, active: chatOpenMobile, badge: unreadChatCount, onClick: () => setChatOpenMobile(true) },
        ] as const).map(tab => {
          const Icon = tab.icon
          const badge = 'badge' in tab ? tab.badge : 0
          return (
            <button
              key={tab.id}
              type="button"
              onClick={tab.onClick}
              className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl transition cursor-pointer ${
                tab.active ? 'text-pink-300' : 'text-zinc-500 active:text-zinc-200'
              }`}
            >
              <span className="relative">
                <Icon size={19} className={tab.active && tab.id === 'favorites' ? 'fill-pink-400 text-pink-400' : ''} strokeWidth={tab.active ? 2.2 : 1.8} />
                {badge > 0 && (
                  <span className="absolute -top-1.5 -right-2 min-w-4 h-4 px-1 rounded-full bg-pink-500 text-[9px] font-bold text-white flex items-center justify-center shadow-md">
                    {badge}
                  </span>
                )}
              </span>
              <span className={`text-[10px] font-medium ${tab.active ? 'text-white' : ''}`}>{tab.label}</span>
              {tab.active && (
                <span className="absolute -top-1 w-5 h-[2px] rounded-full bg-gradient-to-r from-violet-400 to-pink-400" />
              )}
            </button>
          )
        })}
      </nav>

      {/* Mobile Add-to-Playlist Bottom Sheet */}
      <AnimatePresence>
        {playlistMenuSong && (
          <div className="sm:hidden fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-end" onClick={() => setPlaylistMenuSongId(null)}>
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 300 }}
              onClick={e => e.stopPropagation()}
              className="w-full glass-panel rounded-t-[28px] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-3"
            >
              <div className="w-10 h-1 rounded-full bg-white/20 mx-auto" />
              <div className="flex items-center gap-3 pb-2 border-b border-white/[0.07]">
                <Artwork song={playlistMenuSong} size="xs" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-white truncate">{playlistMenuSong.title}</p>
                  <p className="text-xs text-zinc-400 truncate">Add to playlist</p>
                </div>
                <button type="button" onClick={() => setPlaylistMenuSongId(null)} className="p-1.5 rounded-lg text-zinc-400">
                  <X size={16} />
                </button>
              </div>
              <div className="space-y-1 max-h-[50dvh] overflow-y-auto">
                <button
                  type="button"
                  onClick={() => { setPlaylistMenuSongId(null); room.playNext(playlistMenuSong.id) }}
                  className="w-full h-11 px-3 rounded-xl bg-white/[0.04] active:bg-white/[0.09] flex items-center gap-2.5 text-sm text-zinc-100 cursor-pointer"
                >
                  <Play size={15} className="text-pink-400" /> Play Next
                </button>
                <button
                  type="button"
                  onClick={() => { setPlaylistMenuSongId(null); room.addToQueue(playlistMenuSong.id) }}
                  className="w-full h-11 px-3 rounded-xl bg-white/[0.04] active:bg-white/[0.09] flex items-center gap-2.5 text-sm text-zinc-100 cursor-pointer"
                >
                  <ListMusic size={15} className="text-violet-300" /> Add to Queue
                </button>
                <button
                  type="button"
                  onClick={() => { setPlaylistMenuSongId(null); setEditingSong(playlistMenuSong) }}
                  className="w-full h-11 px-3 rounded-xl bg-white/[0.04] active:bg-white/[0.09] flex items-center gap-2.5 text-sm text-zinc-100 cursor-pointer"
                >
                  <Pencil size={15} className="text-zinc-300" /> Edit / Memory / Lyrics
                </button>
                <div className="my-2 border-t border-white/[0.07]" />
                {room.playlists.map(pl => {
                  const has = pl.songIds.includes(playlistMenuSong.id)
                  return (
                    <button
                      key={pl.id}
                      type="button"
                      onClick={() => {
                        setPlaylistMenuSongId(null)
                        if (has) room.removeSongFromPlaylist(pl.id, playlistMenuSong.id)
                        else room.addSongToPlaylist(pl.id, playlistMenuSong.id)
                      }}
                      className="w-full h-11 px-3 rounded-xl bg-white/[0.03] active:bg-white/[0.08] flex items-center justify-between text-sm text-zinc-100 cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2.5 truncate">
                        <ListMusic size={15} className={pl.isSystem ? 'text-pink-400' : 'text-zinc-400'} />
                        <span className="truncate">{pl.name}</span>
                      </span>
                      {has ? <span className="text-pink-400 font-bold text-xs">Added ✓</span> : <Plus size={15} className="text-zinc-500" />}
                    </button>
                  )
                })}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modals */}
      {showUpload && (
        <UploadModal
          driveEnabled={room.driveEnabled}
          onUpload={room.uploadSong}
          onClose={() => setShowUpload(false)}
        />
      )}

      {showProfile && (
        <ProfileModal
          user={meUser}
          onSave={room.updateProfile}
          onClose={() => setShowProfile(false)}
        />
      )}

      {editingSong && (
        <SongDetailModal
          song={editingSong}
          onSave={room.updateSong}
          onDelete={room.deleteSong}
          onClose={() => setEditingSong(null)}
        />
      )}

      {/* Desktop click-outside closer for playlist popover */}
      {playlistMenuSongId && (
        <button
          type="button"
          className="hidden sm:block fixed inset-0 z-20 cursor-default"
          aria-label="Close menu"
          onClick={() => setPlaylistMenuSongId(null)}
        />
      )}
    </div>
  )
}
