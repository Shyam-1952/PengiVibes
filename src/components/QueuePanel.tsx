import { ArrowDown, ArrowUp, ListMusic, Pause, Play, Trash2 } from 'lucide-react'
import { formatDurationLong, formatTime } from '../lib/format'
import type { PlaybackState, Song } from '../types'
import { Artwork } from './Artwork'

export function QueuePanel({
  songs,
  playback,
  onPlaySong,
  onTogglePlay,
  onMove,
  onRemove,
}: {
  songs: Song[]
  playback: PlaybackState
  onPlaySong: (songId: string, queueSongIds: string[]) => void
  onTogglePlay: () => void
  onMove: (songId: string, dir: -1 | 1) => void
  onRemove: (songId: string) => void
}) {
  const queueIds = playback.queueSongIds.length ? playback.queueSongIds : songs.map(s => s.id)
  const queueSongs = queueIds.map(id => songs.find(s => s.id === id)).filter((s): s is Song => Boolean(s))
  const totalSec = queueSongs.reduce((sum, s) => sum + (s.durationSec || 0), 0)

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="px-4 py-3 border-b border-white/[0.065] flex items-center justify-between gap-2 shrink-0">
        <div>
          <p className="text-xs font-semibold text-white">Shared Queue</p>
          <p className="text-[10.5px] text-zinc-500 tabular-nums mt-0.5">
            {queueSongs.length} tracks{totalSec > 0 ? ` · ${formatDurationLong(totalSec)}` : ''}
          </p>
        </div>
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/[0.04] ring-1 ring-inset ring-white/[0.06] text-[10px] text-zinc-400">
          <ListMusic size={10} className="text-pink-400" /> Synced
        </span>
      </div>

      <div className="flex-1 overflow-y-auto px-2.5 py-2.5 space-y-1 min-h-0">
        {queueSongs.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-5 text-zinc-500">
            <ListMusic size={26} className="mb-2 opacity-50" />
            <p className="text-xs font-medium text-zinc-300">Queue is empty</p>
            <p className="text-[11px] mt-1">Play any song or tap &ldquo;Play Next&rdquo; to queue it up.</p>
          </div>
        ) : (
          queueSongs.map((song, idx) => {
            const active = song.id === playback.songId
            const playing = active && playback.isPlaying
            return (
              <div
                key={song.id}
                className={`group flex items-center gap-2 px-2 py-1.5 rounded-xl transition ${
                  active ? 'bg-gradient-to-r from-violet-600/20 to-pink-500/10 ring-1 ring-inset ring-pink-400/20' : 'hover:bg-white/[0.045]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => active ? onTogglePlay() : onPlaySong(song.id, queueIds)}
                  className="relative shrink-0 cursor-pointer"
                  aria-label={`Play ${song.title}`}
                >
                  <Artwork song={song} size="xs" />
                  <span className={`absolute inset-0 rounded-lg bg-black/45 flex items-center justify-center transition ${playing ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}>
                    {playing ? <Pause size={13} className="text-white" fill="currentColor" /> : <Play size={13} className="text-white ml-0.5" fill="currentColor" />}
                  </span>
                </button>
                <div className="min-w-0 flex-1 cursor-pointer" onClick={() => active ? onTogglePlay() : onPlaySong(song.id, queueIds)}>
                  <p className={`text-xs font-semibold truncate ${active ? 'text-pink-200' : 'text-zinc-100'}`}>{song.title}</p>
                  <p className="text-[10.5px] text-zinc-400 truncate">
                    {song.artist} {song.durationSec ? `· ${formatTime(song.durationSec)}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => onMove(song.id, -1)}
                    aria-label="Move up"
                    className="p-1 rounded-md text-zinc-500 hover:text-white disabled:opacity-20 cursor-pointer"
                  >
                    <ArrowUp size={12} />
                  </button>
                  <button
                    type="button"
                    disabled={idx === queueSongs.length - 1}
                    onClick={() => onMove(song.id, 1)}
                    aria-label="Move down"
                    className="p-1 rounded-md text-zinc-500 hover:text-white disabled:opacity-20 cursor-pointer"
                  >
                    <ArrowDown size={12} />
                  </button>
                  {!active && (
                    <button
                      type="button"
                      onClick={() => onRemove(song.id)}
                      aria-label="Remove from queue"
                      className="p-1 rounded-md text-zinc-500 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
