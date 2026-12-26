import { useState } from 'react'
import { motion } from 'framer-motion'
import { FileText, Sparkles, Trash2, X } from 'lucide-react'
import { formatBytes, formatTime } from '../lib/format'
import type { Song } from '../types'
import { Artwork } from './Artwork'

export function SongDetailModal({
  song,
  onSave,
  onDelete,
  onClose,
}: {
  song: Song
  onSave: (songId: string, patch: { title: string; artist: string; album: string; category: string; note: string; lyrics: string }) => Promise<void>
  onDelete: (songId: string) => Promise<void>
  onClose: () => void
}) {
  const [title, setTitle] = useState(song.title)
  const [artist, setArtist] = useState(song.artist)
  const [album, setAlbum] = useState(song.album)
  const [category, setCategory] = useState(song.category || 'Our Vibe')
  const [note, setNote] = useState(song.note || '')
  const [lyrics, setLyrics] = useState(song.lyrics || '')
  const [tab, setTab] = useState<'details' | 'lyrics'>('details')
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [err, setErr] = useState('')

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) { setErr('Title is required.'); return }
    setBusy(true)
    setErr('')
    try {
      await onSave(song.id, { title: title.trim(), artist: artist.trim(), album: album.trim(), category, note, lyrics })
      onClose()
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Could not save changes')
    } finally {
      setBusy(false)
    }
  }

  const handleDelete = async () => {
    setBusy(true)
    setErr('')
    try {
      await onDelete(song.id)
      onClose()
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Delete failed')
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        className="w-full max-w-lg glass-panel rounded-t-[28px] sm:rounded-3xl p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-6 max-h-[92dvh] overflow-y-auto"
      >
        <div className="w-10 h-1 rounded-full bg-white/20 mx-auto mb-4 sm:hidden" />

        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-3 min-w-0">
            <Artwork song={song} size="md" />
            <div className="min-w-0">
              <h3 className="text-base font-semibold text-white truncate">{song.title}</h3>
              <p className="text-xs text-zinc-400 truncate tabular-nums">
                {song.format} · {formatBytes(song.sizeBytes)} {song.durationSec ? `· ${formatTime(song.durationSec)}` : ''} · {song.playCount || 0} plays
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-400 cursor-pointer shrink-0">
            <X size={18} />
          </button>
        </div>

        {/* Tabs */}
        <div className="inline-flex p-1 rounded-xl bg-white/[0.04] ring-1 ring-inset ring-white/[0.07] mb-4">
          <button
            type="button"
            onClick={() => setTab('details')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              tab === 'details' ? 'bg-white text-[#090612]' : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Sparkles size={12} /> Details &amp; Memory
          </button>
          <button
            type="button"
            onClick={() => setTab('lyrics')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              tab === 'lyrics' ? 'bg-white text-[#090612]' : 'text-zinc-400 hover:text-white'
            }`}
          >
            <FileText size={12} /> Synced Lyrics
          </button>
        </div>

        <form onSubmit={submit} className="space-y-3.5">
          {tab === 'details' ? (
            <>
              <input value={title} onChange={e => setTitle(e.target.value)} maxLength={80} placeholder="Song title" className="w-full h-11 sm:h-10 px-3.5 rounded-xl bg-white/[0.05] border border-white/10 text-base sm:text-sm text-white focus:outline-none focus:border-pink-400/60" />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input value={artist} onChange={e => setArtist(e.target.value)} maxLength={80} placeholder="Artist" className="h-11 sm:h-10 px-3.5 rounded-xl bg-white/[0.05] border border-white/10 text-base sm:text-sm text-white focus:outline-none focus:border-pink-400/60" />
                <input value={album} onChange={e => setAlbum(e.target.value)} maxLength={80} placeholder="Album" className="h-11 sm:h-10 px-3.5 rounded-xl bg-white/[0.05] border border-white/10 text-base sm:text-sm text-white focus:outline-none focus:border-pink-400/60" />
              </div>
              <select value={category} onChange={e => setCategory(e.target.value)} className="w-full h-11 sm:h-10 px-3 rounded-xl bg-[#161026] border border-white/10 text-base sm:text-sm text-white focus:outline-none focus:border-pink-400/60">
                <option>Our Vibe</option>
                <option>Romantic</option>
                <option>Late Night</option>
                <option>Acoustic</option>
                <option>Chill</option>
                <option>Memories</option>
              </select>
              <div>
                <label className="block text-[10.5px] font-semibold uppercase tracking-[0.14em] text-pink-300/90 mb-1.5">
                  Memory Note ❤️
                </label>
                <textarea
                  value={note}
                  onChange={e => setNote(e.target.value)}
                  maxLength={400}
                  rows={3}
                  placeholder="Write a sweet memory attached to this song…"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.05] border border-white/10 text-base sm:text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-pink-400/60 resize-none"
                />
              </div>
            </>
          ) : (
            <div>
              <p className="text-[11px] text-zinc-400 mb-2">
                Paste plain lyrics or timestamped <code className="text-pink-300">.lrc</code> format (e.g. <code className="text-zinc-300">[00:18.50] Hold me close tonight</code>) for glowing live sync in the studio!
              </p>
              <textarea
                value={lyrics}
                onChange={e => setLyrics(e.target.value)}
                rows={10}
                placeholder={'[00:12.00] First line of the song...\n[00:18.40] Second line highlights automatically!'}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.05] border border-white/10 text-base sm:text-xs font-mono leading-relaxed text-white placeholder-zinc-500 focus:outline-none focus:border-pink-400/60 resize-y"
              />
            </div>
          )}

          {err && <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-400/25 rounded-xl px-3 py-2">{err}</p>}

          <div className="flex items-center gap-2.5 pt-1">
            <button type="submit" disabled={busy} className="flex-1 h-11 rounded-xl font-semibold text-sm text-white bg-gradient-to-r from-violet-600 to-pink-500 hover:brightness-110 disabled:opacity-50 cursor-pointer">
              {busy ? 'Saving…' : 'Save Changes'}
            </button>
            {song.source === 'drive' && !confirmDelete && (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="w-11 h-11 rounded-xl glass-btn text-zinc-400 hover:text-rose-400 flex items-center justify-center cursor-pointer shrink-0"
                title="Delete from Google Drive"
                aria-label="Delete song"
              >
                <Trash2 size={16} />
              </button>
            )}
          </div>

          {confirmDelete && song.source === 'drive' && (
            <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-rose-500/10 border border-rose-400/30">
              <span className="text-xs text-rose-200">Move this track to Google Drive trash?</span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button type="button" onClick={() => setConfirmDelete(false)} className="px-2.5 py-1 rounded-lg bg-white/10 text-xs text-zinc-200 cursor-pointer">Cancel</button>
                <button type="button" disabled={busy} onClick={handleDelete} className="px-2.5 py-1 rounded-lg bg-rose-500 text-xs font-semibold text-white cursor-pointer">Delete</button>
              </div>
            </div>
          )}
        </form>
      </motion.div>
    </div>
  )
}
