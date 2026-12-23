import { useState } from 'react'
import { Music2 } from 'lucide-react'
import { songThumbUrl } from '../lib/format'
import type { Song } from '../types'

export function Artwork({
  song,
  size = 'md',
  spinning = false,
  className = '',
}: {
  song: Song | null | undefined
  size?: 'sm' | 'md' | 'lg' | 'xl'
  spinning?: boolean
  className?: string
}) {
  const [imgFailed, setImgFailed] = useState(false)
  const dims =
    size === 'sm' ? 'w-11 h-11 rounded-xl'
      : size === 'lg' ? 'w-20 h-20 rounded-2xl'
        : size === 'xl' ? 'w-64 h-64 sm:w-72 sm:h-72 rounded-3xl'
          : 'w-14 h-14 rounded-2xl'

  const iconSize = size === 'sm' ? 18 : size === 'lg' ? 28 : size === 'xl' ? 76 : 22
  const from = song?.accentFrom || '#6d28d9'
  const to = song?.accentTo || '#ec4899'

  if (song?.hasThumbnail && !imgFailed) {
    return (
      <img
        src={songThumbUrl(song)}
        alt={song.title}
        onError={() => setImgFailed(true)}
        className={`${dims} object-cover shadow-xl ring-1 ring-white/10 shrink-0 ${spinning ? 'animate-[spin_22s_linear_infinite]' : ''} ${className}`}
      />
    )
  }

  return (
    <div
      className={`${dims} relative overflow-hidden flex items-center justify-center shrink-0 shadow-xl ring-1 ring-white/12 ${className}`}
      style={{ background: `linear-gradient(135deg, ${from}, ${to})` }}
    >
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_25%,rgba(255,255,255,0.28),transparent_55%)]" />
      <div className={`relative z-10 text-white/90 drop-shadow-md ${spinning ? 'animate-pulse' : ''}`}>
        <Music2 size={iconSize} strokeWidth={1.7} />
      </div>
    </div>
  )
}
