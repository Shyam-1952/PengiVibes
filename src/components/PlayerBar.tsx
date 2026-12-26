import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ChevronDown,
  FileText,
  Heart,
  Loader2,
  Maximize2,
  MessageCircle,
  Moon,
  Pause,
  Pencil,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { formatTime } from '../lib/format'
import { findActiveLyricIndex, parseLyrics } from '../lib/lyrics'
import type { PlaybackState, RoomPresence, SleepTimerMode, Song, UserProfile } from '../types'
import { Artwork } from './Artwork'
import { Avatar } from './Avatar'
import { Visualizer } from './Visualizer'

export function PlayerBar({
  song,
  playback,
  users,
  presence,
  currentTime,
  duration,
  volume,
  muted,
  isFav,
  visualizerLevels,
  audioBlocked,
  isBuffering,
  expanded,
  unreadChat,
  sleepMode,
  sleepRemainingSec,
  onSetSleepTimer,
  onEditSong,
  onSetExpanded,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onToggleShuffle,
  onCycleRepeat,
  onVolumeChange,
  onToggleMute,
  onToggleFav,
  onSendHeart,
  onUnlockAudio,
  onToggleChat,
}: {
  song: Song | null
  playback: PlaybackState
  users: Record<'Shyam' | 'Penguin', UserProfile>
  presence: RoomPresence
  currentTime: number
  duration: number
  volume: number
  muted: boolean
  isFav: boolean
  visualizerLevels: number[]
  audioBlocked: boolean
  isBuffering?: boolean
  expanded: boolean
  unreadChat: number
  sleepMode: SleepTimerMode
  sleepRemainingSec: number | null
  onSetSleepTimer: (mode: SleepTimerMode) => void
  onEditSong: (song: Song) => void
  onSetExpanded: (v: boolean) => void
  onTogglePlay: () => void
  onPrev: () => void
  onNext: () => void
  onSeek: (sec: number) => void
  onToggleShuffle: () => void
  onCycleRepeat: () => void
  onVolumeChange: (v: number) => void
  onToggleMute: () => void
  onToggleFav: () => void
  onSendHeart: () => void
  onUnlockAudio: () => void
  onToggleChat: () => void
}) {
  const [studioTab, setStudioTab] = useState<'art' | 'lyrics'>('art')
  const [showSleepMenu, setShowSleepMenu] = useState(false)
  const activeLyricRef = useRef<HTMLButtonElement>(null)

  const parsedLyrics = useMemo(() => parseLyrics(song?.lyrics), [song?.lyrics])
  const activeLyricIdx = useMemo(
    () => parsedLyrics.synced ? findActiveLyricIndex(parsedLyrics.lines, currentTime) : -1,
    [parsedLyrics, currentTime],
  )

  useEffect(() => {
    if (studioTab === 'lyrics' && expanded && activeLyricIdx >= 0) {
      activeLyricRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [activeLyricIdx, studioTab, expanded])

  const effectiveDur = Math.max(duration || song?.durationSec || 0, 1)
  const clampedTime = Math.min(effectiveDur, Math.max(0, currentTime))
  const progressPct = Math.min(100, Math.max(0, (clampedTime / effectiveDur) * 100))
  const volPct = (muted ? 0 : volume) * 100
  const accentFrom = song?.accentFrom || '#7c3aed'
  const accentTo = song?.accentTo || '#ec4899'

  const sleepLabel = sleepMode === 'track'
    ? 'Track'
    : sleepRemainingSec !== null
      ? `${Math.floor(sleepRemainingSec / 60)}:${String(sleepRemainingSec % 60).padStart(2, '0')}`
      : null

  return (
    <>
      {/* Fullscreen Now Playing Studio */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ opacity: 0, y: '100%' }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 280 }}
            className="fixed inset-0 z-40 flex flex-col px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:p-8 overflow-y-auto bg-[#06050c] min-h-[100dvh]"
          >
            {/* Dynamic song-tinted atmospheric backdrop */}
            <div
              className="pointer-events-none fixed inset-0 transition-all duration-1000"
              style={{
                background: `radial-gradient(ellipse 65% 55% at 50% 35%, ${accentFrom}38, transparent 65%), radial-gradient(ellipse 55% 45% at 75% 70%, ${accentTo}26, transparent 65%), linear-gradient(180deg, #07050f 0%, #05040a 100%)`,
              }}
            />

            <div className="relative z-10 flex items-center justify-between gap-3 max-w-4xl w-full mx-auto">
              <button
                type="button"
                onClick={() => onSetExpanded(false)}
                aria-label="Minimize player"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl glass-btn text-xs font-semibold text-zinc-200 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ChevronDown size={16} />
                <span className="hidden sm:inline">Minimize</span>
              </button>

              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full glass-btn text-[11px] sm:text-xs font-medium whitespace-nowrap shrink-0">
                {presence.listeningTogether ? (
                  <>
                    <Heart size={11} className="fill-pink-400 text-pink-400 animate-pulse shrink-0" />
                    <span className="text-pink-200 hidden sm:inline">Listening Together</span>
                    <span className="text-pink-200 sm:hidden">Together</span>
                  </>
                ) : (
                  <>
                    <span className="text-zinc-300 hidden sm:inline">Now Playing Studio</span>
                    <span className="text-zinc-300 sm:hidden">Studio</span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setStudioTab(t => t === 'art' ? 'lyrics' : 'art')}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl glass-btn text-xs font-semibold cursor-pointer ${studioTab === 'lyrics' ? 'text-pink-200 ring-1 ring-pink-400/40' : 'text-zinc-200'}`}
                >
                  <FileText size={13} />
                  <span className="hidden sm:inline">{studioTab === 'lyrics' ? 'Artwork' : 'Lyrics'}</span>
                </button>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowSleepMenu(v => !v)}
                    className={`inline-flex items-center gap-1 px-2.5 py-2 rounded-xl glass-btn text-xs font-semibold cursor-pointer ${sleepMode ? 'text-amber-300' : 'text-zinc-200'}`}
                    aria-label="Sleep timer"
                  >
                    <Moon size={13} />
                    {sleepLabel && <span className="font-mono tabular-nums text-[10.5px]">{sleepLabel}</span>}
                  </button>
                  <AnimatePresence>
                    {showSleepMenu && (
                      <motion.div
                        initial={{ opacity: 0, y: 4, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 4, scale: 0.96 }}
                        className="absolute right-0 top-11 w-44 menu-popover rounded-2xl p-1.5 z-30"
                      >
                        <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-500">Sleep timer</p>
                        {([
                          { v: null, label: 'Off' },
                          { v: 15, label: '15 minutes' },
                          { v: 30, label: '30 minutes' },
                          { v: 60, label: '60 minutes' },
                          { v: 'track', label: 'End of track' },
                        ] as { v: SleepTimerMode; label: string }[]).map(opt => (
                          <button
                            key={String(opt.v)}
                            type="button"
                            onClick={() => { onSetSleepTimer(opt.v); setShowSleepMenu(false) }}
                            className={`w-full text-left px-2.5 py-1.5 rounded-xl text-xs flex items-center justify-between cursor-pointer ${
                              sleepMode === opt.v ? 'bg-pink-500/20 text-pink-200' : 'text-zinc-200 hover:bg-white/10'
                            }`}
                          >
                            <span>{opt.label}</span>
                            {sleepMode === opt.v && <span>✓</span>}
                          </button>
                        ))}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
                <button
                  type="button"
                  onClick={onSendHeart}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl glass-btn text-pink-300 hover:text-pink-200 text-xs font-semibold cursor-pointer"
                >
                  <Heart size={13} className="fill-pink-400/70" />
                  <span className="hidden sm:inline">React</span>
                </button>
              </div>
            </div>

            <div className="relative z-10 flex-1 flex flex-col items-center justify-center max-w-lg w-full mx-auto py-4 sm:py-8 gap-4 sm:gap-5">
              {/* Dual synced avatars */}
              <div className="flex items-center -space-x-2">
                <Avatar user={users.Shyam} size="sm" inRoom={presence.Shyam.inRoom} glow={presence.listeningTogether} />
                <div className="relative z-10 w-6 h-6 rounded-full bg-gradient-to-br from-pink-500 to-rose-500 flex items-center justify-center shadow-[0_0_20px_rgba(244,114,182,0.75)] ring-2 ring-[#07050f]">
                  <Heart size={11} className="text-white fill-white" />
                </div>
                <Avatar user={users.Penguin} size="sm" inRoom={presence.Penguin.inRoom} glow={presence.listeningTogether} />
              </div>

              {/* Artwork OR Synced Lyrics */}
              {studioTab === 'art' ? (
                <div className="relative my-0.5 sm:my-1">
                  <div
                    className="pointer-events-none absolute -inset-7 sm:-inset-8 rounded-full blur-3xl opacity-70 transition-all duration-1000"
                    style={{ background: `linear-gradient(135deg, ${accentFrom}66, ${accentTo}66)` }}
                  />
                  <Artwork song={song} size="xl" spinning={playback.isPlaying} vinyl={Boolean(playback.isPlaying)} className="relative !w-52 !h-52 sm:!w-72 sm:!h-72" />
                </div>
              ) : (
                <div className="w-full h-56 sm:h-72 rounded-3xl bg-black/30 border border-white/[0.08] p-5 overflow-y-auto no-scrollbar text-center space-y-3">
                  {parsedLyrics.lines.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center gap-3 text-zinc-400">
                      <FileText size={28} className="opacity-45" />
                      <p className="text-sm font-medium text-zinc-200">No lyrics added yet</p>
                      {song && (
                        <button
                          type="button"
                          onClick={() => onEditSong(song)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl glass-btn text-xs font-semibold text-pink-200 cursor-pointer"
                        >
                          <Pencil size={12} /> Add Lyrics / .lrc
                        </button>
                      )}
                    </div>
                  ) : (
                    parsedLyrics.lines.map((line, i) => {
                      const isActive = parsedLyrics.synced && i === activeLyricIdx
                      return (
                        <button
                          key={`${i}-${line.text.slice(0, 12)}`}
                          ref={isActive ? activeLyricRef : undefined}
                          type="button"
                          onClick={() => { if (line.timeSec !== null) onSeek(line.timeSec) }}
                          className={`block w-full text-center transition-all duration-300 ${
                            line.timeSec !== null ? 'cursor-pointer' : 'cursor-default'
                          } ${
                            isActive
                              ? 'text-lg sm:text-xl font-bold text-white scale-[1.03] drop-shadow-[0_0_16px_rgba(244,114,182,0.5)]'
                              : parsedLyrics.synced
                                ? 'text-sm sm:text-base text-zinc-500 hover:text-zinc-300'
                                : 'text-sm sm:text-base text-zinc-200/90'
                          }`}
                        >
                          {line.text}
                        </button>
                      )
                    })
                  )}
                </div>
              )}

              <div className="text-center w-full px-2">
                <h2 className="font-serif text-2xl sm:text-4xl font-semibold text-white tracking-tight truncate">
                  {song?.title || 'Select a song to start'}
                </h2>
                <p className="text-[13px] sm:text-sm text-zinc-300/80 mt-1 sm:mt-1.5 truncate">
                  {song ? `${song.artist} · ${song.album}` : 'Your synchronized queue is ready'}
                </p>
                {song?.note && (
                  <p className="mt-2 inline-flex items-center gap-1.5 max-w-full px-3 py-1 rounded-full bg-pink-500/12 border border-pink-400/20 text-[11px] text-pink-200 truncate">
                    <Heart size={10} className="fill-pink-400 shrink-0" />
                    <span className="truncate">{song.note}</span>
                  </p>
                )}
              </div>

              <Visualizer levels={visualizerLevels} playing={playback.isPlaying} bars={26} height={38} className="w-full max-w-sm" />

              {/* Filled seek bar */}
              <div className="w-full space-y-1.5">
                <input
                  type="range"
                  min={0}
                  max={effectiveDur}
                  step={0.5}
                  value={clampedTime}
                  onChange={e => onSeek(Number(e.target.value))}
                  style={{ '--slider-pct': `${progressPct}%` } as CSSProperties}
                  className="tt-slider always-thumb w-full"
                  aria-label="Seek timeline"
                />
                <div className="flex justify-between text-[11px] text-zinc-400 font-mono tabular-nums">
                  <span>{formatTime(clampedTime)}</span>
                  <span>{formatTime(duration || song?.durationSec)}</span>
                </div>
              </div>

              {/* Transport controls */}
              <div className="flex items-center justify-center gap-5 sm:gap-7">
                <button
                  type="button"
                  onClick={onToggleShuffle}
                  aria-label="Shuffle"
                  className={`p-2 rounded-full transition cursor-pointer ${playback.shuffle ? 'text-pink-400 bg-pink-500/12' : 'text-zinc-400 hover:text-white'}`}
                >
                  <Shuffle size={19} />
                </button>
                <button
                  type="button"
                  onClick={onPrev}
                  aria-label="Previous"
                  className="p-2.5 rounded-full text-zinc-200 hover:bg-white/10 transition cursor-pointer"
                >
                  <SkipBack size={23} fill="currentColor" />
                </button>
                <button
                  type="button"
                  onClick={onTogglePlay}
                  aria-label={playback.isPlaying ? 'Pause' : 'Play'}
                  className="w-16 h-16 rounded-full bg-gradient-to-br from-violet-500 via-fuchsia-500 to-pink-500 text-white flex items-center justify-center shadow-[0_14px_40px_rgba(236,72,153,0.48)] hover:scale-105 active:scale-95 transition cursor-pointer ring-1 ring-white/25"
                >
                  {isBuffering ? <Loader2 size={26} className="animate-spin" /> : playback.isPlaying ? <Pause size={27} fill="currentColor" /> : <Play size={27} fill="currentColor" className="ml-1" />}
                </button>
                <button
                  type="button"
                  onClick={onNext}
                  aria-label="Next"
                  className="p-2.5 rounded-full text-zinc-200 hover:bg-white/10 transition cursor-pointer"
                >
                  <SkipForward size={23} fill="currentColor" />
                </button>
                <button
                  type="button"
                  onClick={onCycleRepeat}
                  aria-label="Repeat"
                  className={`p-2 rounded-full transition cursor-pointer ${playback.repeatMode !== 'off' ? 'text-pink-400 bg-pink-500/12' : 'text-zinc-400 hover:text-white'}`}
                >
                  {playback.repeatMode === 'one' ? <Repeat1 size={19} /> : <Repeat size={19} />}
                </button>
              </div>

              {/* Mobile quick actions strip */}
              <div className="flex sm:hidden items-center justify-center gap-3 pt-1 w-full">
                <button
                  type="button"
                  onClick={onToggleFav}
                  disabled={!song}
                  className={`flex-1 h-10 rounded-xl glass-btn text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer ${isFav ? 'text-pink-300' : 'text-zinc-200'}`}
                >
                  <Heart size={14} className={isFav ? 'fill-pink-400 text-pink-400' : ''} />
                  {isFav ? 'Favorited' : 'Favorite'}
                </button>
                <button
                  type="button"
                  onClick={() => { onSetExpanded(false); onToggleChat() }}
                  className="relative flex-1 h-10 rounded-xl glass-btn text-xs font-semibold text-zinc-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <MessageCircle size={14} />
                  Chat
                  {unreadChat > 0 && (
                    <span className="min-w-4 h-4 px-1 rounded-full bg-pink-500 text-[10px] font-bold text-white flex items-center justify-center">
                      {unreadChat}
                    </span>
                  )}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile Floating Mini-Player Pill (< md) */}
      <div className="md:hidden relative z-30 px-2.5 pb-1.5 pt-1 shrink-0">
        {audioBlocked && playback.isPlaying && (
          <button
            type="button"
            onClick={onUnlockAudio}
            className="w-full mb-1.5 py-2 px-3 rounded-xl bg-gradient-to-r from-violet-600/90 to-pink-500/90 text-white text-xs font-semibold text-center shadow-lg cursor-pointer"
          >
            Tap to join live audio playback in sync 🎧
          </button>
        )}
        <div
          className="relative overflow-hidden rounded-2xl border border-white/[0.11] shadow-[0_12px_32px_rgba(0,0,0,0.5)] backdrop-blur-2xl"
          style={{
            background: `linear-gradient(125deg, ${accentFrom}38 0%, rgba(16,12,28,0.92) 55%, ${accentTo}24 100%)`,
          }}
        >
          <div className="flex items-center gap-2.5 p-2 pr-2.5">
            <button
              type="button"
              onClick={() => onSetExpanded(true)}
              className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
              aria-label="Open Now Playing Studio"
            >
              <Artwork song={song} size="xs" spinning={playback.isPlaying} />
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold text-white truncate leading-tight">
                  {song?.title || 'No song selected'}
                </p>
                <p className="text-[11px] text-zinc-300/80 truncate mt-0.5 leading-tight">
                  {song ? `${song.artist}${presence.listeningTogether ? ' · Together ❤️' : ''}` : 'Tap to browse & play'}
                </p>
              </div>
            </button>

            <div className="flex items-center gap-1 shrink-0">
              {song && (
                <button
                  type="button"
                  onClick={onToggleFav}
                  aria-label="Toggle favorite"
                  className={`w-9 h-9 rounded-xl flex items-center justify-center transition cursor-pointer ${isFav ? 'text-pink-400' : 'text-zinc-300/80'}`}
                >
                  <Heart size={17} className={isFav ? 'fill-pink-400' : ''} />
                </button>
              )}
              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={playback.isPlaying ? 'Pause' : 'Play'}
                className="w-9 h-9 rounded-full bg-white text-[#090612] flex items-center justify-center shadow-md active:scale-95 transition cursor-pointer"
              >
                {isBuffering ? <Loader2 size={16} className="animate-spin" /> : playback.isPlaying ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" className="ml-0.5" />}
              </button>
              <button
                type="button"
                onClick={onNext}
                aria-label="Next track"
                className="w-8 h-9 rounded-xl text-zinc-200 flex items-center justify-center active:scale-95 transition cursor-pointer"
              >
                <SkipForward size={16} fill="currentColor" />
              </button>
            </div>
          </div>

          {/* Hairline bottom progress track */}
          <div className="h-[2px] w-full bg-white/[0.08]">
            <div
              className="h-full bg-gradient-to-r from-violet-400 via-fuchsia-400 to-pink-400 transition-[width] duration-300 ease-linear"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Desktop Persistent Bottom Player Dock (>= md) */}
      <footer className="hidden md:block relative z-30 bg-[#090712]/90 backdrop-blur-2xl border-t border-white/[0.07] shrink-0">
        {/* Razor-thin top-edge live progress bar (always visible, great on mobile) */}
        <div className="absolute top-0 left-0 right-0 h-[2px] bg-white/[0.05] overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-violet-500 via-fuchsia-400 to-pink-400 transition-[width] duration-300 ease-linear"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {audioBlocked && playback.isPlaying && (
          <button
            type="button"
            onClick={onUnlockAudio}
            className="w-full py-1.5 px-3 bg-gradient-to-r from-violet-600/85 to-pink-500/85 text-white text-xs font-semibold text-center cursor-pointer"
          >
            Tap to join live audio playback in sync 🎧
          </button>
        )}

        <div className="h-[74px] px-3 sm:px-5 grid grid-cols-[minmax(0,1fr)_auto_auto] md:grid-cols-[minmax(0,1fr)_minmax(280px,1.25fr)_minmax(0,1fr)] items-center gap-3">
          {/* Left: Track Info */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => onSetExpanded(true)}
              className="group relative shrink-0 cursor-pointer"
              aria-label="Open Now Playing Studio"
            >
              <Artwork song={song} size="sm" />
              <span className="absolute inset-0 rounded-xl bg-black/45 opacity-0 group-hover:opacity-100 flex items-center justify-center transition">
                <Maximize2 size={14} className="text-white" />
              </span>
            </button>

            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-white truncate leading-tight">
                {song?.title || 'No song selected'}
              </p>
              <p className="text-[11px] text-zinc-400 truncate mt-0.5 leading-tight">
                {song ? `${song.artist}${presence.listeningTogether ? ' · Together ❤️' : ''}` : 'Pick a track to listen together'}
              </p>
            </div>

            {song && (
              <button
                type="button"
                onClick={onToggleFav}
                aria-label="Toggle favorite"
                className={`hidden sm:inline-flex p-1.5 rounded-lg transition shrink-0 cursor-pointer ${
                  isFav ? 'text-pink-400 hover:bg-pink-500/12' : 'text-zinc-500 hover:text-pink-300 hover:bg-white/[0.06]'
                }`}
              >
                <Heart size={15} className={isFav ? 'fill-pink-400' : ''} />
              </button>
            )}
          </div>

          {/* Center: Dead-centered Transport + Filled Seek Bar */}
          <div className="flex flex-col items-center justify-center gap-0.5 w-full max-w-xl mx-auto">
            <div className="flex items-center gap-1.5 sm:gap-3">
              <button
                type="button"
                onClick={onToggleShuffle}
                aria-label="Shuffle"
                className={`hidden sm:inline-flex p-1.5 rounded-lg transition cursor-pointer ${
                  playback.shuffle ? 'text-pink-400 bg-pink-500/12' : 'text-zinc-500 hover:text-white'
                }`}
              >
                <Shuffle size={14} />
              </button>
              <button
                type="button"
                onClick={onPrev}
                aria-label="Previous"
                className="p-1.5 rounded-lg text-zinc-300 hover:text-white hover:bg-white/[0.06] transition cursor-pointer"
              >
                <SkipBack size={17} fill="currentColor" />
              </button>
              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={playback.isPlaying ? 'Pause' : 'Play'}
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white text-[#090612] flex items-center justify-center shadow-[0_6px_22px_rgba(255,255,255,0.2)] hover:scale-105 active:scale-95 transition cursor-pointer"
              >
                {isBuffering ? <Loader2 size={17} className="animate-spin" /> : playback.isPlaying ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" className="ml-0.5" />}
              </button>
              <button
                type="button"
                onClick={onNext}
                aria-label="Next"
                className="p-1.5 rounded-lg text-zinc-300 hover:text-white hover:bg-white/[0.06] transition cursor-pointer"
              >
                <SkipForward size={17} fill="currentColor" />
              </button>
              <button
                type="button"
                onClick={onCycleRepeat}
                aria-label="Repeat"
                className={`hidden sm:inline-flex p-1.5 rounded-lg transition cursor-pointer ${
                  playback.repeatMode !== 'off' ? 'text-pink-400 bg-pink-500/12' : 'text-zinc-500 hover:text-white'
                }`}
              >
                {playback.repeatMode === 'one' ? <Repeat1 size={14} /> : <Repeat size={14} />}
              </button>
            </div>

            <div className="hidden md:flex items-center gap-2 w-full">
              <span className="text-[10px] font-mono tabular-nums text-zinc-500 w-8 text-right">{formatTime(clampedTime)}</span>
              <input
                type="range"
                min={0}
                max={effectiveDur}
                step={0.5}
                value={clampedTime}
                onChange={e => onSeek(Number(e.target.value))}
                style={{ '--slider-pct': `${progressPct}%` } as CSSProperties}
                className="tt-slider flex-1"
                aria-label="Playback position"
              />
              <span className="text-[10px] font-mono tabular-nums text-zinc-500 w-8">{formatTime(duration || song?.durationSec)}</span>
            </div>
          </div>

          {/* Right: Presence, Visualizer, Volume, Actions */}
          <div className="flex items-center justify-end gap-1.5 sm:gap-2.5">
            <div className="hidden xl:flex items-center -space-x-1.5 mr-1 shrink-0" title={presence.listeningTogether ? 'Listening together!' : 'Room members'}>
              <Avatar user={users.Shyam} size="xs" inRoom={presence.Shyam.inRoom} glow={presence.listeningTogether} />
              <Avatar user={users.Penguin} size="xs" inRoom={presence.Penguin.inRoom} glow={presence.listeningTogether} />
            </div>

            <div className="hidden lg:flex mr-1">
              <Visualizer levels={visualizerLevels} playing={playback.isPlaying} bars={9} height={18} />
            </div>

            <div className="hidden md:flex items-center gap-1.5">
              <button
                type="button"
                onClick={onToggleMute}
                aria-label="Mute"
                className="p-1 text-zinc-400 hover:text-white transition cursor-pointer"
              >
                {muted || volume === 0 ? <VolumeX size={15} /> : <Volume2 size={15} />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={muted ? 0 : volume}
                onChange={e => { onVolumeChange(Number(e.target.value)); if (muted) onToggleMute() }}
                style={{ '--slider-pct': `${volPct}%` } as CSSProperties}
                className="tt-slider w-20"
                aria-label="Volume"
              />
            </div>

            <button
              type="button"
              onClick={onSendHeart}
              aria-label="Send heart reaction"
              title="Send heart reaction"
              className="hidden sm:inline-flex p-1.5 rounded-lg text-pink-400/85 hover:text-pink-300 hover:bg-pink-500/12 transition cursor-pointer"
            >
              <Heart size={15} className="fill-pink-400/65" />
            </button>

            <button
              type="button"
              onClick={onToggleChat}
              aria-label="Toggle chat"
              className="relative xl:hidden p-2 rounded-xl glass-btn text-zinc-200 cursor-pointer"
            >
              <MessageCircle size={15} />
              {unreadChat > 0 && (
                <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-pink-500 text-[10px] font-bold text-white flex items-center justify-center shadow-md">
                  {unreadChat}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onSetExpanded(true)}
              aria-label="Expand player"
              title="Full screen studio"
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.06] transition cursor-pointer"
            >
              <Maximize2 size={14} />
            </button>
          </div>
        </div>
      </footer>
    </>
  )
}
