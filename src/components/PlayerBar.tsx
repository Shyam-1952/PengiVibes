import type { CSSProperties } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ChevronDown,
  Heart,
  Maximize2,
  MessageCircle,
  Pause,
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
import type { PlaybackState, RoomPresence, Song, UserProfile } from '../types'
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
  expanded,
  unreadChat,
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
  expanded: boolean
  unreadChat: number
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
  const effectiveDur = Math.max(duration || song?.durationSec || 0, 1)
  const clampedTime = Math.min(effectiveDur, Math.max(0, currentTime))
  const progressPct = Math.min(100, Math.max(0, (clampedTime / effectiveDur) * 100))
  const volPct = (muted ? 0 : volume) * 100
  const accentFrom = song?.accentFrom || '#7c3aed'
  const accentTo = song?.accentTo || '#ec4899'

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
            className="fixed inset-0 z-40 flex flex-col p-5 sm:p-8 overflow-y-auto bg-[#06050c]"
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
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl glass-btn text-xs font-semibold text-zinc-200 cursor-pointer"
              >
                <ChevronDown size={16} /> Minimize
              </button>

              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full glass-btn text-xs font-medium">
                {presence.listeningTogether ? (
                  <>
                    <Heart size={12} className="fill-pink-400 text-pink-400 animate-pulse" />
                    <span className="text-pink-200">Listening Together</span>
                  </>
                ) : (
                  <span className="text-zinc-300">Now Playing Studio</span>
                )}
              </div>

              <button
                type="button"
                onClick={onSendHeart}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl glass-btn text-pink-300 hover:text-pink-200 text-xs font-semibold cursor-pointer"
              >
                <Heart size={13} className="fill-pink-400/70" /> React
              </button>
            </div>

            <div className="relative z-10 flex-1 flex flex-col items-center justify-center max-w-lg w-full mx-auto py-8 gap-6">
              {/* Dual synced avatars */}
              <div className="flex items-center -space-x-2.5">
                <Avatar user={users.Shyam} size="md" online={presence.Shyam.online} inRoom={presence.Shyam.inRoom} glow={presence.listeningTogether} />
                <div className="relative z-10 w-7 h-7 rounded-full bg-gradient-to-br from-pink-500 to-rose-500 flex items-center justify-center shadow-[0_0_20px_rgba(244,114,182,0.75)] ring-2 ring-[#07050f]">
                  <Heart size={12} className="text-white fill-white" />
                </div>
                <Avatar user={users.Penguin} size="md" online={presence.Penguin.online} inRoom={presence.Penguin.inRoom} glow={presence.listeningTogether} />
              </div>

              {/* Hero artwork */}
              <div className="relative my-1">
                <div
                  className="pointer-events-none absolute -inset-8 rounded-full blur-3xl opacity-70 transition-all duration-1000"
                  style={{ background: `linear-gradient(135deg, ${accentFrom}66, ${accentTo}66)` }}
                />
                <Artwork song={song} size="xl" spinning={playback.isPlaying} vinyl={Boolean(playback.isPlaying)} className="relative" />
              </div>

              <div className="text-center w-full px-2">
                <h2 className="font-serif text-2xl sm:text-4xl font-semibold text-white tracking-tight truncate">
                  {song?.title || 'Select a song to start'}
                </h2>
                <p className="text-sm text-zinc-300/80 mt-1.5 truncate">
                  {song ? `${song.artist} · ${song.album}` : 'Your synchronized queue is ready'}
                </p>
              </div>

              <Visualizer levels={visualizerLevels} playing={playback.isPlaying} bars={30} height={46} className="w-full max-w-sm" />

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
                  {playback.isPlaying ? <Pause size={27} fill="currentColor" /> : <Play size={27} fill="currentColor" className="ml-1" />}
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
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Persistent Bottom Player Dock */}
      <footer className="relative z-30 bg-[#090712]/90 backdrop-blur-2xl border-t border-white/[0.07] shrink-0 pb-[env(safe-area-inset-bottom)]">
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
                {playback.isPlaying ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" className="ml-0.5" />}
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
            <div className="hidden xl:flex items-center -space-x-2 mr-1" title={presence.listeningTogether ? 'Listening together!' : 'Room members'}>
              <Avatar user={users.Shyam} size="xs" online={presence.Shyam.online} inRoom={presence.Shyam.inRoom} glow={presence.listeningTogether} />
              <Avatar user={users.Penguin} size="xs" online={presence.Penguin.online} inRoom={presence.Penguin.inRoom} glow={presence.listeningTogether} />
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
              className="relative lg:hidden p-2 rounded-xl glass-btn text-zinc-200 cursor-pointer"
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
