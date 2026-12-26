import { useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Check, Upload, X } from 'lucide-react'
import { formatBytes } from '../lib/format'

export function UploadModal({
  driveEnabled,
  onUpload,
  onClose,
}: {
  driveEnabled: boolean
  onUpload: (file: File, meta: { title: string; artist: string; album: string; category: string }, onProgress: (pct: number) => void) => Promise<void>
  onClose: () => void
}) {
  const [files, setFiles] = useState<File[]>([])
  const [title, setTitle] = useState('')
  const [artist, setArtist] = useState('')
  const [album, setAlbum] = useState('')
  const [category, setCategory] = useState('Our Vibe')
  const [dragging, setDragging] = useState(false)
  const [pct, setPct] = useState<number | null>(null)
  const [currentIdx, setCurrentIdx] = useState(0)
  const [doneCount, setDoneCount] = useState(0)
  const [err, setErr] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  const parseName = (name: string) => {
    const stem = name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim()
    if (stem.includes(' - ')) {
      const [a, ...rest] = stem.split(' - ')
      return { artist: a.trim(), title: rest.join(' - ').trim() }
    }
    return { artist: '', title: stem }
  }

  const pickFiles = (list: FileList | File[] | null | undefined) => {
    if (!list) return
    const arr = Array.from(list).filter(f => f.type.startsWith('audio/') || /\.(mp3|wav|m4a|flac|ogg|aac|opus|webm)$/i.test(f.name))
    if (!arr.length) { setErr('Choose valid MP3, WAV, M4A, FLAC, or OGG audio files.'); return }
    setFiles(arr)
    if (arr.length === 1) {
      const parsed = parseName(arr[0].name)
      setTitle(parsed.title)
      setArtist(parsed.artist)
    } else {
      setTitle('')
      setArtist('')
    }
    setDoneCount(0)
    setErr('')
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!files.length) { setErr('Pick at least one audio file first.'); return }
    setPct(0)
    setErr('')
    setDoneCount(0)
    try {
      for (let i = 0; i < files.length; i += 1) {
        setCurrentIdx(i)
        const f = files[i]
        const parsed = parseName(f.name)
        await onUpload(
          f,
          {
            title: files.length === 1 ? (title || parsed.title) : parsed.title,
            artist: files.length === 1 ? (artist || parsed.artist) : parsed.artist,
            album,
            category,
          },
          p => setPct(Math.round(((i * 100) + p) / files.length)),
        )
        setDoneCount(i + 1)
      }
      onClose()
    } catch (error) {
      setPct(null)
      setErr(error instanceof Error ? error.message : 'Upload failed')
    }
  }

  const totalSize = files.reduce((s, f) => s + f.size, 0)

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        className="w-full max-w-md glass-panel rounded-t-[28px] sm:rounded-3xl p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-6 max-h-[92dvh] overflow-y-auto"
      >
        <div className="w-10 h-1 rounded-full bg-white/20 mx-auto mb-4 sm:hidden" />
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-lg font-semibold text-white">Add Songs to Google Drive</h3>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-400 cursor-pointer"><X size={18} /></button>
        </div>

        {!driveEnabled && (
          <p className="mb-4 text-xs text-amber-200/90 bg-amber-500/10 border border-amber-400/25 rounded-xl px-3 py-2.5">
            Google Drive OAuth variables aren&apos;t configured on the server yet. Set <code>GOOGLE_DRIVE_CLIENT_ID</code>, <code>GOOGLE_DRIVE_CLIENT_SECRET</code>, and <code>GOOGLE_DRIVE_REFRESH_TOKEN</code> to upload directly to Drive.
          </p>
        )}

        <form onSubmit={submit} className="space-y-3.5">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            onDragOver={e => { e.preventDefault(); setDragging(true) }}
            onDragLeave={() => setDragging(false)}
            onDrop={e => { e.preventDefault(); setDragging(false); pickFiles(e.dataTransfer.files) }}
            className={`w-full py-6 px-4 rounded-2xl border border-dashed flex flex-col items-center gap-1.5 text-center transition cursor-pointer ${
              dragging ? 'border-pink-400 bg-pink-500/12' : 'border-white/20 hover:border-pink-400/60 bg-white/[0.03]'
            }`}
          >
            <Upload size={22} className="text-pink-400" />
            <span className="text-sm font-medium text-zinc-200">
              {files.length === 0
                ? 'Drop audio files or tap to browse'
                : files.length === 1
                  ? files[0].name
                  : `${files.length} songs selected`}
            </span>
            <span className="text-xs text-zinc-500 tabular-nums">
              {files.length > 0 ? `${formatBytes(totalSize)} total · Multi-file supported` : 'MP3, WAV, M4A, FLAC, OGG · Up to 150 MB each'}
            </span>
          </button>
          <input ref={inputRef} type="file" multiple accept="audio/*,.mp3,.wav,.m4a,.flac,.ogg,.aac,.opus" className="hidden" onChange={e => pickFiles(e.target.files)} />

          {files.length <= 1 && (
            <>
              <input value={title} onChange={e => setTitle(e.target.value)} placeholder="Song title" className="w-full h-11 sm:h-10 px-3.5 rounded-xl bg-white/[0.05] border border-white/10 text-base sm:text-sm text-white focus:outline-none focus:border-pink-400/60" />
              <input value={artist} onChange={e => setArtist(e.target.value)} placeholder="Artist" className="w-full h-11 sm:h-10 px-3.5 rounded-xl bg-white/[0.05] border border-white/10 text-base sm:text-sm text-white focus:outline-none focus:border-pink-400/60" />
            </>
          )}

          {files.length > 1 && (
            <div className="max-h-28 overflow-y-auto space-y-1 px-1">
              {files.map((f, i) => (
                <div key={`${f.name}-${i}`} className="flex items-center justify-between text-[11px] text-zinc-400 gap-2">
                  <span className="truncate">{f.name}</span>
                  {i < doneCount ? <Check size={12} className="text-emerald-400 shrink-0" /> : <span className="shrink-0 tabular-nums">{formatBytes(f.size)}</span>}
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <input value={album} onChange={e => setAlbum(e.target.value)} placeholder="Album (optional)" className="h-11 sm:h-10 px-3.5 rounded-xl bg-white/[0.05] border border-white/10 text-base sm:text-sm text-white focus:outline-none focus:border-pink-400/60" />
            <select value={category} onChange={e => setCategory(e.target.value)} className="h-11 sm:h-10 px-3 rounded-xl bg-[#161026] border border-white/10 text-base sm:text-sm text-white focus:outline-none focus:border-pink-400/60">
              <option>Our Vibe</option>
              <option>Romantic</option>
              <option>Late Night</option>
              <option>Acoustic</option>
              <option>Chill</option>
              <option>Memories</option>
            </select>
          </div>

          {pct !== null && (
            <div className="space-y-1">
              <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                <div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-pink-500 transition-all" style={{ width: `${pct}%` }} />
              </div>
              <p className="text-[11px] text-zinc-400 text-right tabular-nums">
                {files.length > 1 ? `Uploading ${currentIdx + 1}/${files.length} · ` : ''}{pct}%
              </p>
            </div>
          )}

          {err && <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-400/25 rounded-xl px-3 py-2">{err}</p>}

          <button
            type="submit"
            disabled={!driveEnabled || !files.length || pct !== null}
            className="w-full h-11 rounded-xl font-semibold text-sm text-white bg-gradient-to-r from-violet-600 to-pink-500 hover:brightness-110 disabled:opacity-45 cursor-pointer"
          >
            {pct !== null ? 'Uploading…' : files.length > 1 ? `Upload ${files.length} Songs` : 'Upload to Google Drive'}
          </button>
        </form>
      </motion.div>
    </div>
  )
}
