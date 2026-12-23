import { useState } from 'react'
import { motion } from 'framer-motion'
import { Heart, Lock, Music2, Sparkles } from 'lucide-react'

export function LoginScreen({
  onLogin,
}: {
  onLogin: (username: string, password: string) => Promise<string | null>
}) {
  const [username, setUsername] = useState<'Shyam' | 'Penguin'>('Shyam')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!password.trim()) {
      setError('Enter your private password.')
      return
    }
    setBusy(true)
    setError('')
    const err = await onLogin(username, password)
    setBusy(false)
    if (err) setError(err)
  }

  return (
    <div className="min-h-screen aurora-bg flex items-center justify-center p-5 relative overflow-hidden">
      {/* Subtle floating ambient orbs */}
      <motion.div
        animate={{ y: [0, -18, 0], scale: [1, 1.05, 1] }}
        transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute -top-24 -left-24 w-96 h-96 rounded-full bg-violet-600/20 blur-3xl"
      />
      <motion.div
        animate={{ y: [0, 22, 0], scale: [1, 1.08, 1] }}
        transition={{ duration: 11, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute -bottom-24 -right-24 w-96 h-96 rounded-full bg-pink-600/18 blur-3xl"
      />

      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.5, ease: 'easeOut' }}
        className="relative w-full max-w-md glass-panel rounded-3xl p-8 sm:p-10"
      >
        <div className="flex flex-col items-center text-center mb-8">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-violet-500 via-fuchsia-500 to-rose-500 flex items-center justify-center shadow-[0_12px_40px_rgba(236,72,153,0.4)] mb-4">
            <Music2 className="text-white" size={30} />
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold tracking-tight bg-gradient-to-r from-white via-pink-100 to-violet-200 bg-clip-text text-transparent">
            TogetherTunes
          </h1>
          <p className="mt-2 text-sm text-zinc-400 flex items-center gap-1.5">
            <Sparkles size={13} className="text-pink-400" />
            Our private listening room
            <Heart size={12} className="text-pink-400 fill-pink-400" />
          </p>
        </div>

        <form onSubmit={submit} className="space-y-5">
          <div>
            <span className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2.5">
              Choose your profile
            </span>
            <div className="grid grid-cols-2 gap-3">
              {([
                { id: 'Shyam', label: 'Shyam', glyph: 'S', ring: 'from-violet-500 to-purple-500' },
                { id: 'Penguin', label: 'Penguin', glyph: '🐧', ring: 'from-pink-500 to-rose-500' },
              ] as const).map(opt => {
                const active = username === opt.id
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => { setUsername(opt.id); setError('') }}
                    className={`flex items-center gap-3 p-3 rounded-2xl border transition-all cursor-pointer ${
                      active
                        ? 'border-pink-400/60 bg-white/10 shadow-[0_0_24px_rgba(236,72,153,0.22)]'
                        : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.06]'
                    }`}
                  >
                    <div className={`w-9 h-9 rounded-full bg-gradient-to-br ${opt.ring} flex items-center justify-center text-white font-bold text-sm shrink-0`}>
                      {opt.glyph}
                    </div>
                    <span className="text-sm font-semibold text-white">{opt.label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <div>
            <label htmlFor="tt-password" className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2">
              Private password
            </label>
            <input
              id="tt-password"
              type="password"
              value={password}
              onChange={e => { setPassword(e.target.value); setError('') }}
              placeholder={`Enter ${username}'s password`}
              autoComplete="current-password"
              autoFocus
              className="w-full h-12 px-4 rounded-xl bg-white/[0.05] border border-white/10 text-white placeholder-zinc-500 focus:outline-none focus:border-pink-400/70 focus:ring-2 focus:ring-pink-500/20 transition"
            />
          </div>

          {error && (
            <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-400/25 rounded-xl px-3.5 py-2.5">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full h-12 rounded-xl font-semibold text-sm text-white bg-gradient-to-r from-violet-600 via-fuchsia-500 to-pink-500 hover:brightness-110 active:scale-[0.99] transition shadow-[0_12px_32px_rgba(168,85,247,0.38)] disabled:opacity-60 cursor-pointer"
          >
            {busy ? 'Entering room…' : 'Enter Our Music Room'}
          </button>
        </form>

        <div className="mt-7 pt-5 border-t border-white/10 flex items-center justify-center gap-2 text-[11px] text-zinc-500">
          <Lock size={12} />
          Exclusively for Shyam &amp; Penguin · No public signup
        </div>
      </motion.div>
    </div>
  )
}
