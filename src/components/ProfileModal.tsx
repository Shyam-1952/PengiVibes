import { useState } from 'react'
import { motion } from 'framer-motion'
import { X } from 'lucide-react'
import type { AvatarStyle, UserProfile } from '../types'
import { Avatar } from './Avatar'

export function ProfileModal({
  user,
  onSave,
  onClose,
}: {
  user: UserProfile
  onSave: (patch: { displayName?: string; bio?: string; avatarStyle?: AvatarStyle; currentPassword?: string; newPassword?: string }) => Promise<void>
  onClose: () => void
}) {
  const [displayName, setDisplayName] = useState(user.displayName)
  const [bio, setBio] = useState(user.bio)
  const [avatarStyle, setAvatarStyle] = useState<AvatarStyle>(user.avatarStyle)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setErr('')
    try {
      await onSave({
        displayName,
        bio,
        avatarStyle,
        ...(newPassword ? { currentPassword, newPassword } : {}),
      })
      onClose()
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Could not update profile')
    } finally {
      setBusy(false)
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
          <h3 className="text-lg font-semibold text-white">Your Profile</h3>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-400 cursor-pointer"><X size={18} /></button>
        </div>

        <form onSubmit={submit} className="space-y-4">
          <div className="flex items-center gap-4">
            <Avatar user={{ ...user, displayName, avatarStyle }} size="lg" glow />
            <div className="flex gap-2">
              {(['violet', 'rose', 'indigo', 'emerald'] as AvatarStyle[]).map(st => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setAvatarStyle(st)}
                  className={`w-8 h-8 rounded-full border-2 cursor-pointer ${
                    avatarStyle === st ? 'border-white scale-110' : 'border-transparent opacity-70'
                  } ${
                    st === 'violet' ? 'bg-gradient-to-br from-violet-500 to-pink-500'
                      : st === 'rose' ? 'bg-gradient-to-br from-pink-500 to-rose-500'
                        : st === 'indigo' ? 'bg-gradient-to-br from-indigo-500 to-purple-500'
                          : 'bg-gradient-to-br from-emerald-400 to-cyan-500'
                  }`}
                  aria-label={`Theme ${st}`}
                />
              ))}
            </div>
          </div>

          <input value={displayName} onChange={e => setDisplayName(e.target.value)} maxLength={28} placeholder="Display name" className="w-full h-11 sm:h-10 px-3.5 rounded-xl bg-white/[0.05] border border-white/10 text-base sm:text-sm text-white focus:outline-none focus:border-pink-400/60" />
          <input value={bio} onChange={e => setBio(e.target.value)} maxLength={100} placeholder="Short mood / bio" className="w-full h-11 sm:h-10 px-3.5 rounded-xl bg-white/[0.05] border border-white/10 text-base sm:text-sm text-white focus:outline-none focus:border-pink-400/60" />

          <div className="pt-3 border-t border-white/10 space-y-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">Change password (optional)</p>
            <input type="password" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} placeholder="Current password" className="w-full h-11 sm:h-10 px-3.5 rounded-xl bg-white/[0.05] border border-white/10 text-base sm:text-sm text-white focus:outline-none focus:border-pink-400/60" />
            <input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="New password (min 6 chars)" className="w-full h-11 sm:h-10 px-3.5 rounded-xl bg-white/[0.05] border border-white/10 text-base sm:text-sm text-white focus:outline-none focus:border-pink-400/60" />
          </div>

          {err && <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-400/25 rounded-xl px-3 py-2">{err}</p>}

          <button type="submit" disabled={busy} className="w-full h-11 rounded-xl font-semibold text-sm text-white bg-gradient-to-r from-violet-600 to-pink-500 hover:brightness-110 disabled:opacity-50 cursor-pointer">
            {busy ? 'Saving…' : 'Save Profile'}
          </button>
        </form>
      </motion.div>
    </div>
  )
}
