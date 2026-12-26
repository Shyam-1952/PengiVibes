import { useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Upload, X } from 'lucide-react'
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
  const [file, setFile] = useState<File | null>(null)
  const [title, setTitle] = useState('')
  const [artist, setArtist] = useState('')
  const [album, setAlbum] = useState('')
  const [category, setCategory] = useState('Our Vibe')
  const [pct, setPct] = useState<number | null>(null)
  const [err, setErr] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  const pickFile = (f: File | undefined) => {
    if (!f) return
    setFile(f)
    const stem = f.name.replace(/\.[^.]+$/, '')
    if (stem.includes(' - ')) {
      const [a, ...rest] = stem.split(' - ')
      setArtist(a.trim())
      setTitle(rest.join(' - ').trim())
    } else {
      setTitle(stem)
    }
    setErr('')
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!file) { setErr('Pick an MP3, WAV, or M4A file first.'); return }
    setPct(0)
    setErr('')
    try {
      await onUpload(file, { title, artist, album, category }, setPct)
      onClose()
    } catch (error) {
      setPct(null)
      setErr(error instanceof Error ? error.message : 'Upload failed')
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        className="w-full max-w-md glass-panel rounded-t-[28px] sm:rounded-3xl p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-6 max-h-[92dvh] overflow-y-auto"
      >
        <div className="w-10 h-1 rounded-full bg-white/20 mx-auto mb-4 sm:hidden" />
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-lg font-semibold text-white">Add Song to Google Drive</h3>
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
            className="w-full py-5 px-4 rounded-2xl border border-dashed border-white/20 hover:border-pink-400/60 bg-white/[0.03] flex flex-col items-center gap-1.5 text-center transition cursor-pointer"
          >
            <Upload size={22} className="text-pink-400" />
            <span className="text-sm font-medium text-zinc-200">{file ? file.name : 'Choose MP3, WAV, or M4A audio file'}</span>
            <span className="text-xs text-zinc-500">{file ? formatBytes(file.size) : 'Private Google Drive storage · Up to 150 MB'}</span>
          </button>
          <input ref={inputRef} type="file" accept="audio/*,.mp3,.wav,.m4a,.flac,.ogg" className="hidden" onChange={e => pickFile(e.target.files?.[0])} />

          <input value={title} onChange={e => setTitle(e.target.value)} placeholder="Song title" className="w-full h-11 sm:h-10 px-3.5 rounded-xl bg-white/[0.05] border border-white/10 text-base sm:text-sm text-white focus:outline-none focus:border-pink-400/60" />
          <input value={artist} onChange={e => setArtist(e.target.value)} placeholder="Artist" className="w-full h-11 sm:h-10 px-3.5 rounded-xl bg-white/[0.05] border border-white/10 text-base sm:text-sm text-white focus:outline-none focus:border-pink-400/60" />
          <div className="grid grid-cols-2 gap-2.5">
            <input value={album} onChange={e => setAlbum(e.target.value)} placeholder="Album" className="h-11 sm:h-10 px-3.5 rounded-xl bg-white/[0.05] border border-white/10 text-base sm:text-sm text-white focus:outline-none focus:border-pink-400/60" />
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
              <p className="text-[11px] text-zinc-400 text-right">{pct}% uploaded</p>
            </div>
          )}

          {err && <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-400/25 rounded-xl px-3 py-2">{err}</p>}

          <button
            type="submit"
            disabled={!driveEnabled || !file || pct !== null}
            className="w-full h-11 rounded-xl font-semibold text-sm text-white bg-gradient-to-r from-violet-600 to-pink-500 hover:brightness-110 disabled:opacity-45 cursor-pointer"
          >
            {pct !== null ? 'Uploading…' : 'Upload to Google Drive'}
          </button>
        </form>
      </motion.div>
    </div>
  )
}
