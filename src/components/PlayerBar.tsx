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

  return (
    <>
      {/* Fullscreen Now Playing Studio */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ opacity: 0, y: '100%' }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 260 }}
            className="fixed inset-0 z-40 aurora-bg flex flex-col p-5 sm:p-8 overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => onSetExpanded(false)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl glass-card text-xs font-semibold text-zinc-200 cursor-pointer"
              >
                <ChevronDown size={16} /> Back
              </button>
              <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full glass-card text-xs font-medium">
                {presence.listeningTogether ? (
                  <span className="text-pink-300">Listening Together ❤️</span>
                ) : (
                  <span className="text-zinc-300">Private Music Room</span>
                )}
              </div>
              <button
                type="button"
                onClick={onSendHeart}
                className="px-3.5 py-2 rounded-xl glass-card text-pink-300 hover:text-pink-200 text-xs font-semibold cursor-pointer"
              >
                Send ❤️
              </button>
            </div>

            <div className="flex-1 flex flex-col items-center justify-center max-w-xl w-full mx-auto py-8 gap-6">
              {/* Both avatars glowing together */}
              <div className="flex items-center -space-x-3">
                <Avatar user={users.Shyam} size="md" online={presence.Shyam.online} inRoom={presence.Shyam.inRoom} glow={presence.listeningTogether} />
                <div className="relative z-10 w-8 h-8 rounded-full bg-gradient-to-br from-pink-500 to-rose-500 flex items-center justify-center shadow-[0_0_20px_rgba(244,114,182,0.8)]">
                  <Heart size={14} className="text-white fill-white" />
                </div>
                <Avatar user={users.Penguin} size="md" online={presence.Penguin.online} inRoom={presence.Penguin.inRoom} glow={presence.listeningTogether} />
              </div>

              <div className="relative">
                <div className="absolute -inset-6 rounded-full bg-gradient-to-tr from-violet-600/35 via-fuchsia-500/25 to-pink-500/35 blur-3xl" />
                <Artwork song={song} size="xl" spinning={playback.isPlaying} className="relative" />
              </div>

              <div className="text-center">
                <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-white">
                  {song?.title || 'Select a song to start'}
                </h2>
                <p className="text-sm text-zinc-400 mt-1">
                  {song ? `${song.artist} · ${song.album}` : 'Your synchronized queue is ready'}
                </p>
              </div>

              <Visualizer levels={visualizerLevels} playing={playback.isPlaying} bars={28} height={52} className="w-full max-w-sm" />

              {/* Seek bar */}
              <div className="w-full space-y-2">
                <input
                  type="range"
                  min={0}
                  max={effectiveDur}
                  step={0.5}
                  value={clampedTime}
                  onChange={e => onSeek(Number(e.target.value))}
                  className="tt-slider w-full"
                  aria-label="Seek timeline"
                />
                <div className="flex justify-between text-xs text-zinc-400 font-mono">
                  <span>{formatTime(clampedTime)}</span>
                  <span>{formatTime(duration || song?.durationSec)}</span>
                </div>
              </div>

              {/* Controls */}
              <div className="flex items-center justify-center gap-4 sm:gap-6">
                <button type="button" onClick={onToggleShuffle} aria-label="Shuffle" className={`p-2 rounded-full transition cursor-pointer ${playback.shuffle ? 'text-pink-400' : 'text-zinc-400 hover:text-white'}`}>
                  <Shuffle size={20} />
                </button>
                <button type="button" onClick={onPrev} aria-label="Previous" className="p-2.5 rounded-full text-zinc-200 hover:bg-white/10 transition cursor-pointer">
                  <SkipBack size={24} fill="currentColor" />
                </button>
                <button
                  type="button"
                  onClick={onTogglePlay}
                  aria-label={playback.isPlaying ? 'Pause' : 'Play'}
                  className="w-16 h-16 rounded-full bg-gradient-to-br from-violet-500 via-fuchsia-500 to-pink-500 text-white flex items-center justify-center shadow-[0_12px_36px_rgba(236,72,153,0.48)] hover:scale-105 active:scale-95 transition cursor-pointer"
                >
                  {playback.isPlaying ? <Pause size={28} fill="currentColor" /> : <Play size={28} fill="currentColor" className="ml-1" />}
                </button>
                <button type="button" onClick={onNext} aria-label="Next" className="p-2.5 rounded-full text-zinc-200 hover:bg-white/10 transition cursor-pointer">
                  <SkipForward size={24} fill="currentColor" />
                </button>
                <button type="button" onClick={onCycleRepeat} aria-label="Repeat" className={`p-2 rounded-full transition cursor-pointer ${playback.repeatMode !== 'off' ? 'text-pink-400' : 'text-zinc-400 hover:text-white'}`}>
                  {playback.repeatMode === 'one' ? <Repeat1 size={20} /> : <Repeat size={20} />}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Persistent Bottom Bar */}
      <footer className="relative z-30 glass-panel border-x-0 border-b-0 px-3 sm:px-5 py-2.5 shrink-0">
        {audioBlocked && playback.isPlaying && (
          <button
            type="button"
            onClick={onUnlockAudio}
            className="w-full mb-2 py-1.5 px-3 rounded-xl bg-gradient-to-r from-violet-600/80 to-pink-500/80 text-white text-xs font-semibold text-center cursor-pointer"
          >
            Tap to join live audio playback in sync 🎧
          </button>
        )}

        <div className="flex items-center justify-between gap-3">
          {/* Left: Song info + dual avatars */}
          <div className="flex items-center gap-3 min-w-0 flex-1 sm:max-w-[34%]">
            <button type="button" onClick={() => onSetExpanded(true)} className="shrink-0 cursor-pointer">
              <Artwork song={song} size="sm" spinning={playback.isPlaying} />
            </button>
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-white truncate">
                {song?.title || 'No song selected'}
              </p>
              <p className="text-[11px] text-zinc-400 truncate">
                {song ? `${song.artist}${presence.listeningTogether ? ' · Together ❤️' : ''}` : 'Pick a track to listen together'}
              </p>
            </div>
            {song && (
              <button
                type="button"
                onClick={onToggleFav}
                aria-label="Toggle favorite"
                className={`p-1.5 rounded-lg transition shrink-0 cursor-pointer ${isFav ? 'text-pink-400' : 'text-zinc-500 hover:text-pink-300'}`}
              >
                <Heart size={16} className={isFav ? 'fill-pink-400' : ''} />
              </button>
            )}
          </div>

          {/* Center: Controls + shared timeline */}
          <div className="flex flex-col items-center gap-1 flex-1 max-w-lg">
            <div className="flex items-center gap-2 sm:gap-3.5">
              <button
                type="button"
                onClick={onToggleShuffle}
                aria-label="Shuffle"
                className={`hidden sm:inline-flex p-1.5 rounded-lg transition cursor-pointer ${playback.shuffle ? 'text-pink-400' : 'text-zinc-500 hover:text-white'}`}
              >
                <Shuffle size={15} />
              </button>
              <button type="button" onClick={onPrev} aria-label="Previous" className="p-1.5 text-zinc-300 hover:text-white transition cursor-pointer">
                <SkipBack size={18} fill="currentColor" />
              </button>
              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={playback.isPlaying ? 'Pause' : 'Play'}
                className="w-10 h-10 rounded-full bg-gradient-to-br from-violet-500 to-pink-500 text-white flex items-center justify-center shadow-[0_0_20px_rgba(236,72,153,0.4)] hover:scale-105 active:scale-95 transition cursor-pointer"
              >
                {playback.isPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" className="ml-0.5" />}
              </button>
              <button type="button" onClick={onNext} aria-label="Next" className="p-1.5 text-zinc-300 hover:text-white transition cursor-pointer">
                <SkipForward size={18} fill="currentColor" />
              </button>
              <button
                type="button"
                onClick={onCycleRepeat}
                aria-label="Repeat"
                className={`hidden sm:inline-flex p-1.5 rounded-lg transition cursor-pointer ${playback.repeatMode !== 'off' ? 'text-pink-400' : 'text-zinc-500 hover:text-white'}`}
              >
                {playback.repeatMode === 'one' ? <Repeat1 size={15} /> : <Repeat size={15} />}
              </button>
            </div>

            <div className="hidden sm:flex items-center gap-2.5 w-full">
              <span className="text-[10px] font-mono text-zinc-400 w-9 text-right">{formatTime(clampedTime)}</span>
              <input
                type="range"
                min={0}
                max={effectiveDur}
                step={0.5}
                value={clampedTime}
                onChange={e => onSeek(Number(e.target.value))}
                className="tt-slider flex-1"
                aria-label="Playback position"
              />
              <span className="text-[10px] font-mono text-zinc-400 w-9">{formatTime(duration || song?.durationSec)}</span>
            </div>
          </div>

          {/* Right: Dual avatars + visualizer + volume + expand */}
          <div className="flex items-center justify-end gap-2 sm:gap-3 flex-1 sm:max-w-[34%]">
            <div className="hidden xl:flex items-center -space-x-2" title={presence.listeningTogether ? 'Listening together!' : 'Room members'}>
              <Avatar user={users.Shyam} size="xs" online={presence.Shyam.online} inRoom={presence.Shyam.inRoom} glow={presence.listeningTogether} />
              <Avatar user={users.Penguin} size="xs" online={presence.Penguin.online} inRoom={presence.Penguin.inRoom} glow={presence.listeningTogether} />
            </div>

            <div className="hidden lg:flex">
              <Visualizer levels={visualizerLevels} playing={playback.isPlaying} bars={10} height={22} />
            </div>

            <div className="hidden md:flex items-center gap-1.5">
              <button type="button" onClick={onToggleMute} aria-label="Mute" className="text-zinc-400 hover:text-white transition cursor-pointer">
                {muted || volume === 0 ? <VolumeX size={16} /> : <Volume2 size={16} />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={muted ? 0 : volume}
                onChange={e => { onVolumeChange(Number(e.target.value)); if (muted) onToggleMute() }}
                className="tt-slider w-20"
                aria-label="Volume"
              />
            </div>

            <button
              type="button"
              onClick={onSendHeart}
              aria-label="Send heart reaction"
              title="Send heart"
              className="hidden sm:inline-flex p-1.5 rounded-lg text-pink-400 hover:bg-pink-500/15 transition cursor-pointer"
            >
              <Heart size={16} className="fill-pink-400/70" />
            </button>

            <button
              type="button"
              onClick={onToggleChat}
              aria-label="Toggle chat"
              className="relative lg:hidden p-2 rounded-xl bg-white/[0.06] text-zinc-200 cursor-pointer"
            >
              <MessageCircle size={16} />
              {unreadChat > 0 && (
                <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-pink-500 text-[10px] font-bold text-white flex items-center justify-center">
                  {unreadChat}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onSetExpanded(true)}
              aria-label="Expand player"
              title="Full screen player"
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white transition cursor-pointer"
            >
              <Maximize2 size={15} />
            </button>
          </div>
        </div>
      </footer>
    </>
  )
}
