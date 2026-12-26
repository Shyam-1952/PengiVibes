import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Check, Eye, EyeOff, Heart, Lock, Music2, Sparkles } from 'lucide-react'
import { API_BASE } from '../lib/format'

export function LoginScreen({
  onLogin,
}: {
  onLogin: (username: string, password: string) => Promise<string | null>
}) {
  const [username, setUsername] = useState<'Shyam' | 'Penguin'>('Shyam')
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [serverStatus, setServerStatus] = useState<'checking' | 'ready' | 'waking'>('checking')

  // Silently wake Render free-tier backend while the user types their password
  useEffect(() => {
    let active = true
    const slowTimer = window.setTimeout(() => {
      if (active) setServerStatus('waking')
    }, 2200)
    fetch(`${API_BASE}/healthz`, { cache: 'no-store' })
      .then(r => { if (active) setServerStatus(r.ok ? 'ready' : 'waking') })
      .catch(() => { if (active) setServerStatus('waking') })
      .finally(() => window.clearTimeout(slowTimer))
    return () => { active = false; window.clearTimeout(slowTimer) }
  }, [])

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
    <div className="min-h-[100dvh] aurora-bg flex items-center justify-center p-4 sm:p-5 py-[max(1.25rem,env(safe-area-inset-top))] relative overflow-hidden">
      {/* Ambient floating color orbs */}
      <motion.div
        animate={{ y: [0, -22, 0], x: [0, 14, 0], scale: [1, 1.06, 1] }}
        transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute -top-28 -left-24 w-[28rem] h-[28rem] rounded-full bg-violet-600/22 blur-[110px]"
      />
      <motion.div
        animate={{ y: [0, 24, 0], x: [0, -16, 0], scale: [1, 1.08, 1] }}
        transition={{ duration: 12, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute -bottom-28 -right-24 w-[28rem] h-[28rem] rounded-full bg-pink-600/20 blur-[110px]"
      />

      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 w-full max-w-[420px] glass-panel rounded-[26px] sm:rounded-[28px] p-6 sm:p-9"
      >
        <div className="flex flex-col items-center text-center mb-8">
          <div className="relative mb-5">
            <div className="absolute -inset-2 rounded-[22px] bg-gradient-to-br from-violet-500/40 via-fuchsia-500/35 to-rose-500/40 blur-xl" />
            <div className="relative w-16 h-16 rounded-2xl bg-gradient-to-br from-violet-500 via-fuchsia-500 to-rose-500 flex items-center justify-center shadow-[0_12px_36px_rgba(236,72,153,0.42)] ring-1 ring-white/25">
              <Music2 className="text-white" size={29} strokeWidth={2} />
            </div>
          </div>

          <h1 className="font-serif text-[34px] sm:text-[38px] font-semibold leading-none tracking-tight bg-gradient-to-r from-white via-pink-100 to-violet-200 bg-clip-text text-transparent">
            PengiVibes
          </h1>
          <p className="mt-2.5 text-[13px] text-zinc-400 flex items-center gap-1.5">
            <Sparkles size={13} className="text-pink-400" />
            Private synchronized listening room
            <Heart size={11} className="text-pink-400 fill-pink-400" />
          </p>
        </div>

        <form onSubmit={submit} className="space-y-5">
          <div>
            <span className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400 mb-2.5">
              Select Profile
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              {([
                { id: 'Shyam', label: 'Shyam', glyph: 'S', ring: 'from-violet-500 to-purple-500', tint: 'from-violet-500/18 to-fuchsia-500/10' },
                { id: 'Penguin', label: 'Penguin', glyph: '🐧', ring: 'from-pink-500 to-rose-500', tint: 'from-pink-500/18 to-rose-500/10' },
              ] as const).map(opt => {
                const active = username === opt.id
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => { setUsername(opt.id); setError('') }}
                    className={`relative flex items-center gap-3 p-3 rounded-2xl border transition-all duration-200 cursor-pointer ${
                      active
                        ? `border-pink-400/55 bg-gradient-to-br ${opt.tint} shadow-[0_8px_28px_rgba(236,72,153,0.18)]`
                        : 'border-white/[0.07] bg-white/[0.025] hover:bg-white/[0.05] hover:border-white/[0.12]'
                    }`}
                  >
                    <div className={`w-9 h-9 rounded-full bg-gradient-to-br ${opt.ring} flex items-center justify-center text-white font-bold text-sm shrink-0 shadow-md ring-2 ${active ? 'ring-white/30' : 'ring-transparent'}`}>
                      {opt.glyph}
                    </div>
                    <span className="text-sm font-semibold text-white">{opt.label}</span>
                    {active && (
                      <span className="ml-auto w-4.5 h-4.5 rounded-full bg-pink-400 text-[#090612] flex items-center justify-center shrink-0">
                        <Check size={11} strokeWidth={3} />
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          </div>

          <div>
            <label htmlFor="pv-password" className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400 mb-2">
              Private Password
            </label>
            <div className="relative">
              <input
                id="pv-password"
                type={showPw ? 'text' : 'password'}
                value={password}
                onChange={e => { setPassword(e.target.value); setError('') }}
                placeholder={`Enter ${username}'s password`}
                autoComplete="current-password"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                className="w-full h-12 pl-4 pr-11 rounded-xl bg-white/[0.04] border border-white/[0.09] text-base sm:text-sm text-white placeholder-zinc-500 focus:outline-none focus:bg-white/[0.06] focus:border-pink-400/65 focus:ring-2 focus:ring-pink-500/18 transition"
              />
              <button
                type="button"
                onClick={() => setShowPw(v => !v)}
                aria-label={showPw ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.08] transition cursor-pointer"
              >
                {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          {error && (
            <motion.p
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-xs text-rose-200 bg-rose-500/12 border border-rose-400/30 rounded-xl px-3.5 py-2.5"
            >
              {error}
            </motion.p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full h-12 rounded-xl font-semibold text-sm text-white bg-gradient-to-r from-violet-600 via-fuchsia-500 to-pink-500 hover:brightness-110 active:scale-[0.985] transition shadow-[0_12px_32px_rgba(192,132,252,0.3)] disabled:opacity-60 cursor-pointer"
          >
            {busy ? (serverStatus === 'waking' ? 'Waking up room…' : 'Entering room…') : 'Enter Our Music Room'}
          </button>

          {serverStatus === 'waking' && (
            <p className="flex items-center justify-center gap-2 text-[11px] text-amber-200/85">
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
              Waking up your private server (~30s on idle start)…
            </p>
          )}
        </form>

        <div className="mt-7 pt-5 border-t border-white/[0.07] flex items-center justify-between gap-2 text-[11px] text-zinc-500">
          <span className="inline-flex items-center gap-1.5">
            <Lock size={11} />
            Shyam &amp; Penguin only
          </span>
          <a href="./privacy.html" className="hover:text-pink-300 transition">
            Privacy Policy
          </a>
        </div>
      </motion.div>
    </div>
  )
}
