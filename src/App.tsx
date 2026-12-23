import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Clock,
  Disc3,
  Heart,
  Home,
  Library,
  ListMusic,
  LogOut,
  Menu,
  Music2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Wifi,
  WifiOff,
} from 'lucide-react'
import { Artwork } from './components/Artwork'
import { Avatar } from './components/Avatar'
import { ChatPanel } from './components/ChatPanel'
import { HeartBurst } from './components/HeartBurst'
import { LoginScreen } from './components/LoginScreen'
import { PlayerBar } from './components/PlayerBar'
import { ProfileModal } from './components/ProfileModal'
import { UploadModal } from './components/UploadModal'
import { useMusicRoom } from './hooks/useMusicRoom'
import { formatDurationLong, formatTime, greetingFor } from './lib/format'
import type { Song } from './types'

type View = 'home' | 'library' | 'favorites' | `playlist:${string}`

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
  const [newPlName, setNewPlName] = useState('')
  const [showNewPl, setShowNewPl] = useState(false)
  const [playlistMenuSongId, setPlaylistMenuSongId] = useState<string | null>(null)
  const [syncingDrive, setSyncingDrive] = useState(false)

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

  const ourSongsPlaylist = room.playlists.find(p => p.id === 'our-songs') || room.playlists[0] || null
  const activePlaylist = view.startsWith('playlist:')
    ? room.playlists.find(p => p.id === view.slice('playlist:'.length)) || null
    : null

  const unreadChatCount = room.me
    ? room.messages.filter(m => m.senderId !== room.me && !m.readAt).length
    : 0

  if (room.loading) {
    return (
      <div className="min-h-screen aurora-bg flex flex-col items-center justify-center gap-4">
        <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-violet-500 to-pink-500 flex items-center justify-center animate-pulse shadow-[0_0_40px_rgba(236,72,153,0.45)]">
          <Music2 className="text-white" size={26} />
        </div>
        <p className="text-sm text-zinc-400">Connecting to your private room…</p>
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

  const renderSongRow = (song: Song, queueIds: string[], playlistId?: string | null, index?: number) => {
    const active = room.playback.songId === song.id
    const playingHere = active && room.playback.isPlaying
    const isFav = myFavs.includes(song.id)
    const partnerLiked = partnerFavs.includes(song.id)

    return (
      <div
        key={song.id}
        className={`group relative flex items-center gap-3 px-3 py-2.5 rounded-2xl transition ${
          active
            ? 'bg-gradient-to-r from-violet-600/22 to-pink-500/14 border border-pink-400/25'
            : 'hover:bg-white/[0.05] border border-transparent'
        }`}
      >
        <button
          type="button"
          onClick={() => playingHere ? room.togglePlay() : room.playSong(song.id, queueIds, playlistId)}
          className="relative shrink-0 cursor-pointer"
          aria-label={`Play ${song.title}`}
        >
          <Artwork song={song} size="sm" spinning={playingHere} />
          <span className={`absolute inset-0 rounded-xl bg-black/45 flex items-center justify-center transition ${playingHere ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}>
            {playingHere ? <Pause size={16} className="text-white" fill="currentColor" /> : <Play size={16} className="text-white ml-0.5" fill="currentColor" />}
          </span>
        </button>

        {index !== undefined && (
          <span className="hidden sm:inline w-5 text-xs text-zinc-500 font-mono text-center">{index + 1}</span>
        )}

        <div className="min-w-0 flex-1 cursor-pointer" onClick={() => playingHere ? room.togglePlay() : room.playSong(song.id, queueIds, playlistId)}>
          <div className="flex items-center gap-2 min-w-0">
            <p className={`text-sm font-semibold truncate ${active ? 'text-pink-200' : 'text-white'}`}>
              {song.title}
            </p>
            {partnerLiked && isFav && (
              <span className="hidden sm:inline-flex shrink-0 text-[10px] px-1.5 py-0.5 rounded-full bg-pink-500/18 text-pink-300 border border-pink-400/20">
                Both ❤️
              </span>
            )}
          </div>
          <p className="text-xs text-zinc-400 truncate">
            {song.artist} · {song.album}
          </p>
        </div>

        <span className="hidden md:inline text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-white/[0.06] text-zinc-400">
          {song.format}
        </span>

        <span className="hidden sm:inline text-xs font-mono text-zinc-500 w-11 text-right">
          {song.durationSec ? formatTime(song.durationSec) : '—'}
        </span>

        <button
          type="button"
          onClick={() => room.toggleFavorite(song.id)}
          aria-label="Favorite"
          className={`p-1.5 rounded-lg transition cursor-pointer ${isFav ? 'text-pink-400' : 'text-zinc-500 hover:text-pink-300'}`}
        >
          <Heart size={15} className={isFav ? 'fill-pink-400' : ''} />
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => setPlaylistMenuSongId(v => v === song.id ? null : song.id)}
            aria-label="Add to playlist"
            className="p-1.5 rounded-lg text-zinc-500 hover:text-white hover:bg-white/10 transition cursor-pointer"
          >
            <Plus size={15} />
          </button>
          <AnimatePresence>
            {playlistMenuSongId === song.id && (
              <motion.div
                initial={{ opacity: 0, y: 4, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.96 }}
                className="absolute right-0 top-9 w-48 glass-panel rounded-2xl p-1.5 z-30"
              >
                <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">Add to playlist</p>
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
                      className="w-full text-left px-2.5 py-1.5 rounded-xl text-xs text-zinc-200 hover:bg-white/10 flex items-center justify-between cursor-pointer"
                    >
                      <span className="truncate">{pl.name}</span>
                      {has && <span className="text-pink-400 text-[10px]">✓</span>}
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
            className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 transition cursor-pointer"
          >
            <Trash2 size={14} />
          </button>
        )}
      </div>
    )
  }

  const SidebarContent = (
    <div className="flex flex-col h-full p-4 gap-5">
      {/* Brand */}
      <div className="flex items-center gap-3 px-2 pt-1">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-500 via-fuchsia-500 to-rose-500 flex items-center justify-center shadow-[0_8px_24px_rgba(236,72,153,0.35)]">
          <Music2 className="text-white" size={20} />
        </div>
        <div>
          <h1 className="font-serif text-lg font-semibold leading-none text-white">TogetherTunes</h1>
          <p className="text-[10px] text-pink-300/80 mt-0.5">Shyam &amp; Penguin</p>
        </div>
      </div>

      {/* Main Nav */}
      <nav className="space-y-1">
        {([
          { id: 'home' as View, label: 'Dashboard', icon: Home },
          { id: 'library' as View, label: 'Music Library', icon: Library },
          { id: 'favorites' as View, label: 'Favorites', icon: Heart },
        ]).map(item => {
          const Icon = item.icon
          const active = view === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => { setView(item.id); setMobileNavOpen(false) }}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition cursor-pointer ${
                active
                  ? 'bg-gradient-to-r from-violet-600/30 to-pink-500/20 text-white border border-pink-400/25'
                  : 'text-zinc-400 hover:text-white hover:bg-white/[0.05] border border-transparent'
              }`}
            >
              <Icon size={17} className={active ? 'text-pink-300' : ''} />
              {item.label}
            </button>
          )
        })}
      </nav>

      {/* Playlists */}
      <div className="flex-1 min-h-0 flex flex-col">
        <div className="flex items-center justify-between px-2 mb-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">Playlists</span>
          <button
            type="button"
            onClick={() => setShowNewPl(v => !v)}
            aria-label="New playlist"
            className="p-1 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-pink-300 cursor-pointer"
          >
            <Plus size={14} />
          </button>
        </div>

        {showNewPl && (
          <form onSubmit={handleCreatePlaylist} className="mb-2 flex gap-1.5 px-1">
            <input
              value={newPlName}
              onChange={e => setNewPlName(e.target.value)}
              placeholder="Playlist name…"
              autoFocus
              className="flex-1 h-8 px-2.5 rounded-lg bg-white/[0.06] border border-white/10 text-xs text-white focus:outline-none focus:border-pink-400/60 min-w-0"
            />
            <button type="submit" className="px-2.5 h-8 rounded-lg bg-pink-500/80 text-white text-xs font-semibold cursor-pointer">
              Add
            </button>
          </form>
        )}

        <div className="flex-1 overflow-y-auto space-y-1 pr-1">
          {room.playlists.map(pl => {
            const v: View = `playlist:${pl.id}`
            const active = view === v
            return (
              <button
                key={pl.id}
                type="button"
                onClick={() => { setView(v); setMobileNavOpen(false) }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition cursor-pointer ${
                  active ? 'bg-white/10 text-pink-200' : 'text-zinc-400 hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                <ListMusic size={14} className={pl.isSystem ? 'text-pink-400 shrink-0' : 'shrink-0'} />
                <span className="truncate flex-1 text-left">{pl.name}</span>
                <span className="text-[10px] text-zinc-500">{pl.songIds.length}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Drive & Profile Footer */}
      <div className="space-y-2 pt-3 border-t border-white/10 shrink-0">
        <button
          type="button"
          onClick={() => { setShowUpload(true); setMobileNavOpen(false) }}
          className="w-full h-9 rounded-xl glass-card text-xs font-semibold text-zinc-200 flex items-center justify-center gap-2 cursor-pointer"
        >
          <Upload size={14} className="text-pink-400" /> Upload to Drive
        </button>

        <div className="flex items-center justify-between gap-2 px-1 pt-1">
          <button
            type="button"
            onClick={() => { setShowProfile(true); setMobileNavOpen(false) }}
            className="flex items-center gap-2.5 min-w-0 flex-1 text-left hover:opacity-90 cursor-pointer"
          >
            <Avatar user={meUser} size="sm" online={myPresence.online} inRoom={myPresence.inRoom} />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">{meUser.displayName}</p>
              <p className="text-[10px] text-zinc-400 truncate">{meUser.bio || 'Edit profile'}</p>
            </div>
          </button>
          <button
            type="button"
            onClick={room.logout}
            aria-label="Log out"
            title="Log out"
            className="p-2 rounded-xl hover:bg-white/10 text-zinc-400 hover:text-rose-300 cursor-pointer"
          >
            <LogOut size={15} />
          </button>
        </div>
      </div>
    </div>
  )

  return (
    <div className="h-screen w-screen overflow-hidden aurora-bg flex flex-col">
      <HeartBurst hearts={room.hearts} />

      {/* Toast */}
      <AnimatePresence>
        {room.toast && (
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            className="fixed top-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full glass-panel text-xs font-semibold text-pink-200 border border-pink-400/30"
          >
            {room.toast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main 3-Column Shell */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Desktop Sidebar */}
        <aside className="hidden md:flex w-64 shrink-0 border-r border-white/[0.07] bg-black/25 backdrop-blur-xl">
          {SidebarContent}
        </aside>

        {/* Mobile Nav Drawer */}
        <AnimatePresence>
          {mobileNavOpen && (
            <div className="fixed inset-0 z-50 md:hidden bg-black/60 backdrop-blur-sm" onClick={() => setMobileNavOpen(false)}>
              <motion.aside
                initial={{ x: '-100%' }}
                animate={{ x: 0 }}
                exit={{ x: '-100%' }}
                transition={{ type: 'spring', damping: 28, stiffness: 280 }}
                onClick={e => e.stopPropagation()}
                className="w-72 h-full glass-panel border-y-0 border-l-0"
              >
                {SidebarContent}
              </motion.aside>
            </div>
          )}
        </AnimatePresence>

        {/* Center Main Content */}
        <main className="flex-1 flex flex-col min-w-0 min-h-0">
          {/* Top Bar */}
          <header className="px-4 sm:px-6 py-3.5 border-b border-white/[0.06] flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="md:hidden p-2 rounded-xl glass-card text-zinc-200 cursor-pointer"
                aria-label="Open menu"
              >
                <Menu size={18} />
              </button>

              {presence.listeningTogether ? (
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-gradient-to-r from-violet-600/35 to-pink-500/35 border border-pink-400/35 text-xs font-semibold text-pink-100 shadow-[0_0_20px_rgba(236,72,153,0.2)]">
                  <Heart size={12} className="fill-pink-400 text-pink-400 animate-pulse" />
                  Listening Together
                </div>
              ) : (
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full glass-card text-xs text-zinc-300">
                  <span className={`w-2 h-2 rounded-full ${room.driveEnabled ? 'bg-emerald-400' : 'bg-violet-400'}`} />
                  {room.driveEnabled ? 'Google Drive Connected' : 'Sample Library Mode'}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <div className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full glass-card text-[11px] text-zinc-300">
                <Clock size={12} className="text-pink-400" />
                {formatDurationLong(presence.totalTogetherSec)} together
              </div>

              <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full glass-card text-[11px]">
                {room.syncStatus === 'synced' ? (
                  <>
                    <Wifi size={12} className="text-emerald-400" />
                    <span className="text-emerald-300 font-medium hidden sm:inline">
                      Synced{room.rttMs !== null ? ` · ${room.rttMs}ms` : ''}
                    </span>
                  </>
                ) : (
                  <>
                    <WifiOff size={12} className="text-amber-400 animate-pulse" />
                    <span className="text-amber-300 font-medium hidden sm:inline">
                      {room.syncStatus === 'reconnecting' ? 'Syncing…' : 'Offline'}
                    </span>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={handleSyncDrive}
                disabled={syncingDrive}
                title="Refresh songs from Google Drive"
                aria-label="Sync Google Drive"
                className="p-2 rounded-xl glass-card text-zinc-300 hover:text-white cursor-pointer"
              >
                <RefreshCw size={15} className={syncingDrive ? 'animate-spin' : ''} />
              </button>
            </div>
          </header>

          {/* Scrollable View Body */}
          <div className="flex-1 overflow-y-auto px-4 sm:px-7 py-6 space-y-8 min-h-0">
            {/* HOME / DASHBOARD */}
            {view === 'home' && (
              <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-8 max-w-5xl mx-auto">
                {/* Hero Greeting Banner */}
                <section className="relative overflow-hidden rounded-3xl glass-panel p-6 sm:p-8">
                  <div className="pointer-events-none absolute -right-12 -top-12 w-72 h-72 rounded-full bg-gradient-to-br from-pink-500/25 to-violet-600/25 blur-3xl" />
                  <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
                    <div className="space-y-3 max-w-xl">
                      <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-pink-300/90">
                        <Sparkles size={12} /> Our Private Music Room
                      </div>
                      <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-white tracking-tight">
                        {greetingFor(meUser.displayName)} <span className="text-pink-400">❤️</span>
                      </h2>
                      <p className="text-sm text-zinc-300/90 leading-relaxed">
                        {partnerPresence.inRoom
                          ? `${partnerUser.displayName} is inside the music room right now — press play to listen in perfect sync.`
                          : partnerPresence.online
                            ? `${partnerUser.displayName} is online. Start a song and invite them to listen together.`
                            : 'Every beat stays locked in sync whenever you and your favorite person are together.'}
                      </p>
                      <div className="pt-2 flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={handleListenTogether}
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 via-fuchsia-500 to-pink-500 text-white text-sm font-semibold shadow-[0_10px_28px_rgba(236,72,153,0.4)] hover:brightness-110 active:scale-[0.98] transition cursor-pointer"
                        >
                          <Disc3 size={17} className={room.playback.isPlaying ? 'animate-spin' : ''} />
                          Listen Together
                        </button>
                        <button
                          type="button"
                          onClick={() => setView('library')}
                          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl glass-card text-sm font-medium text-zinc-200 cursor-pointer"
                        >
                          <Library size={15} /> Browse Library ({room.songs.length})
                        </button>
                      </div>
                    </div>

                    {/* Dual Presence Card */}
                    <div className="flex flex-col gap-3 shrink-0 lg:w-64">
                      {([
                        { user: users.Shyam, p: presence.Shyam },
                        { user: users.Penguin, p: presence.Penguin },
                      ]).map(({ user, p }) => (
                        <div key={user.id} className="glass-card rounded-2xl p-3 flex items-center gap-3">
                          <Avatar user={user} size="sm" online={p.online} inRoom={p.inRoom} glow={presence.listeningTogether} />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-white truncate">{user.displayName}</p>
                            <p className="text-[11px] text-zinc-400 truncate">
                              {p.inRoom ? '🎧 In the room' : p.online ? '🟢 Online' : 'Offline'}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </section>

                {/* Currently Playing Card */}
                {room.currentSong && (
                  <section className="glass-card rounded-3xl p-5 flex flex-col sm:flex-row items-start sm:items-center gap-5">
                    <button type="button" onClick={() => setPlayerExpanded(true)} className="shrink-0 cursor-pointer">
                      <Artwork song={room.currentSong} size="lg" spinning={room.playback.isPlaying} />
                    </button>
                    <div className="min-w-0 flex-1">
                      <span className="text-[10px] font-bold uppercase tracking-widest text-pink-300">
                        {room.playback.isPlaying ? 'Now Playing Together' : 'Paused Together'}
                      </span>
                      <h3 className="text-xl font-semibold text-white truncate mt-0.5">{room.currentSong.title}</h3>
                      <p className="text-sm text-zinc-400 truncate">{room.currentSong.artist} · {room.currentSong.album}</p>
                    </div>
                    <button
                      type="button"
                      onClick={room.togglePlay}
                      className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-sm font-semibold inline-flex items-center gap-2 transition cursor-pointer shrink-0"
                    >
                      {room.playback.isPlaying ? <><Pause size={15} fill="currentColor" /> Pause</> : <><Play size={15} fill="currentColor" /> Resume</>}
                    </button>
                  </section>
                )}

                {/* Featured Playlist + Quick Favorites */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  {ourSongsPlaylist && (
                    <section className="glass-card rounded-3xl p-5 flex flex-col gap-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <h3 className="text-base font-semibold text-white">{ourSongsPlaylist.name}</h3>
                          <p className="text-xs text-zinc-400">{ourSongsPlaylist.description}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setView(`playlist:${ourSongsPlaylist.id}`)}
                          className="text-xs text-pink-300 hover:text-pink-200 font-semibold cursor-pointer"
                        >
                          Open →
                        </button>
                      </div>
                      <div className="space-y-1">
                        {ourSongsPlaylist.songIds.slice(0, 3).map((id, i) => {
                          const s = room.songs.find(x => x.id === id)
                          return s ? renderSongRow(s, ourSongsPlaylist.songIds, null, i) : null
                        })}
                        {ourSongsPlaylist.songIds.length === 0 && (
                          <p className="text-xs text-zinc-500 py-4 text-center">Add your special songs from the library with the + button.</p>
                        )}
                      </div>
                    </section>
                  )}

                  <section className="glass-card rounded-3xl p-5 flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-base font-semibold text-white">Recently Played</h3>
                        <p className="text-xs text-zinc-400">Your latest shared listening moments</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setView('favorites')}
                        className="text-xs text-pink-300 hover:text-pink-200 font-semibold cursor-pointer"
                      >
                        Favorites ({myFavs.length}) →
                      </button>
                    </div>
                    <div className="space-y-1">
                      {(recentSongs.length ? recentSongs : room.songs).slice(0, 3).map((s, i) =>
                        renderSongRow(s, room.songs.map(x => x.id), null, i),
                      )}
                    </div>
                  </section>
                </div>
              </motion.div>
            )}

            {/* MUSIC LIBRARY */}
            {view === 'library' && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-5 max-w-5xl mx-auto">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div>
                    <h2 className="font-serif text-3xl font-semibold text-white">Music Library</h2>
                    <p className="text-sm text-zinc-400 mt-1">
                      {room.songs.length} songs · {room.driveEnabled ? 'Streamed privately from Google Drive' : 'Built-in sample tracks (connect Google Drive to stream your MP3/WAV/M4A library)'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowUpload(true)}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-pink-500 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Upload size={14} /> Upload Song
                    </button>
                  </div>
                </div>

                {/* Search & Category Chips */}
                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-1">
                    <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500" />
                    <input
                      value={search}
                      onChange={e => setSearch(e.target.value)}
                      placeholder="Search songs, artists, albums…"
                      className="w-full h-11 pl-10 pr-4 rounded-xl bg-white/[0.05] border border-white/10 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-pink-400/60"
                    />
                  </div>
                  <div className="flex gap-1.5 overflow-x-auto pb-1">
                    {categories.map(cat => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategory(cat)}
                        className={`px-3.5 h-11 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                          category === cat
                            ? 'bg-gradient-to-r from-violet-600/80 to-pink-500/80 text-white'
                            : 'glass-card text-zinc-400 hover:text-white'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="glass-panel rounded-3xl p-2 sm:p-3 space-y-1">
                  {filteredSongs.length === 0 ? (
                    <p className="text-center text-sm text-zinc-500 py-10">No songs match your search.</p>
                  ) : (
                    filteredSongs.map((song, i) => renderSongRow(song, filteredSongs.map(s => s.id), null, i))
                  )}
                </div>
              </motion.div>
            )}

            {/* FAVORITES */}
            {view === 'favorites' && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-5 max-w-5xl mx-auto">
                <div>
                  <h2 className="font-serif text-3xl font-semibold text-white">Favorite Songs ❤️</h2>
                  <p className="text-sm text-zinc-400 mt-1">Songs loved by you, {partnerUser.displayName}, or both of you.</p>
                </div>

                <div className="flex gap-2">
                  {([
                    { id: 'shared', label: `Shared (${sharedFavIds.length})` },
                    { id: 'mine', label: `${meUser.displayName}'s (${myFavs.length})` },
                    { id: 'partner', label: `${partnerUser.displayName}'s (${partnerFavs.length})` },
                  ] as const).map(tab => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFavTab(tab.id)}
                      className={`px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                        favTab === tab.id ? 'bg-gradient-to-r from-violet-600 to-pink-500 text-white' : 'glass-card text-zinc-400 hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="glass-panel rounded-3xl p-2 sm:p-3 space-y-1">
                  {(() => {
                    const ids = favTab === 'shared' ? sharedFavIds : favTab === 'mine' ? myFavs : partnerFavs
                    const list = ids.map(id => room.songs.find(s => s.id === id)).filter((s): s is Song => Boolean(s))
                    return list.length === 0 ? (
                      <p className="text-center text-sm text-zinc-500 py-10">Tap the heart icon on any song to save it here.</p>
                    ) : list.map((s, i) => renderSongRow(s, ids, null, i))
                  })()}
                </div>
              </motion.div>
            )}

            {/* PLAYLIST DETAIL */}
            {activePlaylist && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-5 max-w-5xl mx-auto">
                <div className="glass-panel rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-violet-600 via-fuchsia-500 to-rose-500 flex items-center justify-center shadow-lg shrink-0">
                      <ListMusic size={28} className="text-white" />
                    </div>
                    <div>
                      <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-white">{activePlaylist.name}</h2>
                      <p className="text-xs text-zinc-400 mt-1">{activePlaylist.description || `${activePlaylist.songIds.length} songs`}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {activePlaylist.songIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => room.playSong(activePlaylist.songIds[0], activePlaylist.songIds, activePlaylist.id)}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-pink-500 text-white text-sm font-semibold cursor-pointer"
                      >
                        <Play size={15} fill="currentColor" /> Play All
                      </button>
                    )}
                    {!activePlaylist.isSystem && (
                      <button
                        type="button"
                        onClick={async () => { await room.deletePlaylist(activePlaylist.id); setView('home') }}
                        className="p-2.5 rounded-xl glass-card text-zinc-400 hover:text-rose-400 cursor-pointer"
                        aria-label="Delete playlist"
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                </div>

                <div className="glass-panel rounded-3xl p-2 sm:p-3 space-y-1">
                  {activePlaylist.songIds.length === 0 ? (
                    <p className="text-center text-sm text-zinc-500 py-10">This playlist is empty — add songs from the Music Library using +.</p>
                  ) : (
                    activePlaylist.songIds.map((id, i) => {
                      const s = room.songs.find(x => x.id === id)
                      return s ? renderSongRow(s, activePlaylist.songIds, activePlaylist.id, i) : null
                    })
                  )}
                </div>
              </motion.div>
            )}
          </div>
        </main>

        {/* Desktop Right Chat Dock */}
        <aside className="hidden lg:flex w-80 xl:w-88 shrink-0 border-l border-white/[0.07] bg-black/25 backdrop-blur-xl flex-col min-h-0">
          <ChatPanel
            me={room.me}
            partner={partnerUser}
            partnerPresence={partnerPresence}
            messages={room.messages}
            typing={room.partnerTyping}
            open={true}
            onSend={room.sendChat}
            onTyping={room.sendTyping}
            onMarkRead={room.markMessagesRead}
          />
        </aside>

        {/* Mobile Chat Slide-Over Drawer */}
        <AnimatePresence>
          {chatOpenMobile && (
            <div className="fixed inset-0 z-50 lg:hidden bg-black/60 backdrop-blur-sm flex justify-end" onClick={() => setChatOpenMobile(false)}>
              <motion.aside
                initial={{ x: '100%' }}
                animate={{ x: 0 }}
                exit={{ x: '100%' }}
                transition={{ type: 'spring', damping: 28, stiffness: 280 }}
                onClick={e => e.stopPropagation()}
                className="w-full max-w-sm h-full glass-panel border-y-0 border-r-0"
              >
                <ChatPanel
                  me={room.me}
                  partner={partnerUser}
                  partnerPresence={partnerPresence}
                  messages={room.messages}
                  typing={room.partnerTyping}
                  open={chatOpenMobile}
                  onClose={() => setChatOpenMobile(false)}
                  onSend={room.sendChat}
                  onTyping={room.sendTyping}
                  onMarkRead={room.markMessagesRead}
                />
              </motion.aside>
            </div>
          )}
        </AnimatePresence>
      </div>

      {/* Persistent Now Playing Bar */}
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
        expanded={playerExpanded}
        unreadChat={unreadChatCount}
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

      {/* Subtle corner close helper if playlist menu left open */}
      {playlistMenuSongId && (
        <button
          type="button"
          className="fixed inset-0 z-20 cursor-default"
          aria-label="Close menu"
          onClick={() => setPlaylistMenuSongId(null)}
        />
      )}
    </div>
  )
}
