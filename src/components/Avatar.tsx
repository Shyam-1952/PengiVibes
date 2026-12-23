import { avatarGradient } from '../lib/format'
import type { UserProfile } from '../types'

export function Avatar({
  user,
  size = 'md',
  online,
  inRoom,
  glow,
}: {
  user: UserProfile
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'
  online?: boolean
  inRoom?: boolean
  glow?: boolean
}) {
  const sizeClass =
    size === 'xs' ? 'w-7 h-7 text-xs'
      : size === 'sm' ? 'w-9 h-9 text-sm'
        : size === 'lg' ? 'w-14 h-14 text-xl'
          : size === 'xl' ? 'w-16 h-16 text-2xl'
            : 'w-11 h-11 text-base'

  const dotClass = size === 'xs' || size === 'sm' ? 'w-2.5 h-2.5' : 'w-3.5 h-3.5'
  const glyph = user.id === 'Penguin' ? '🐧' : (user.displayName?.[0] || 'S').toUpperCase()

  return (
    <div className="relative inline-flex shrink-0">
      <div
        className={`${sizeClass} rounded-full bg-gradient-to-br ${avatarGradient(user.avatarStyle)} flex items-center justify-center font-bold text-white shadow-lg ring-2 ${
          glow
            ? 'ring-pink-400/80 shadow-pink-500/40'
            : inRoom
              ? 'ring-violet-400/60 shadow-violet-500/30'
              : 'ring-white/15'
        } transition-all duration-300`}
      >
        {glyph}
      </div>
      {online !== undefined && (
        <span
          className={`absolute -bottom-0.5 -right-0.5 ${dotClass} rounded-full border-2 border-[#0b0816] ${
            inRoom ? 'bg-pink-400 shadow-[0_0_8px_rgba(244,114,182,0.9)]' : online ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.85)]' : 'bg-zinc-600'
          }`}
        />
      )}
    </div>
  )
}
