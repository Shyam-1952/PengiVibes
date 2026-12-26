import { useEffect, useState } from 'react'
import { Music2 } from 'lucide-react'
import { songThumbUrl } from '../lib/format'
import type { Song } from '../types'

export function Artwork({
  song,
  size = 'md',
  spinning = false,
  vinyl = false,
  className = '',
}: {
  song: Song | null | undefined
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'
  spinning?: boolean
  vinyl?: boolean
  className?: string
}) {
  const [imgFailed, setImgFailed] = useState(false)

  useEffect(() => {
    setImgFailed(false)
  }, [song?.id])

  const dims =
    size === 'xs' ? 'w-10 h-10 rounded-lg'
      : size === 'sm' ? 'w-11 h-11 rounded-xl'
        : size === 'lg' ? 'w-24 h-24 sm:w-28 sm:h-28 rounded-2xl'
          : size === 'xl' ? 'w-60 h-60 sm:w-72 sm:h-72 rounded-[28px]'
            : 'w-14 h-14 rounded-2xl'

  const iconSize = size === 'xs' ? 16 : size === 'sm' ? 18 : size === 'lg' ? 32 : size === 'xl' ? 72 : 22
  const from = song?.accentFrom || '#6d28d9'
  const to = song?.accentTo || '#ec4899'

  if (song?.hasThumbnail && !imgFailed) {
    return (
      <div className={`relative shrink-0 ${dims} ${className}`}>
        <img
          src={songThumbUrl(song)}
          alt={song.title}
          onError={() => setImgFailed(true)}
          className={`w-full h-full object-cover shadow-2xl ring-1 ring-white/15 ${
            vinyl ? 'rounded-full' : 'rounded-[inherit]'
          } ${spinning ? 'animate-[spin_20s_linear_infinite]' : ''}`}
        />
        {vinyl && (
          <span className="pointer-events-none absolute inset-0 m-auto w-9 h-9 rounded-full bg-[#090612] ring-2 ring-white/20 shadow-inner" />
        )}
      </div>
    )
  }

  return (
    <div
      className={`${dims} ${vinyl ? 'rounded-full' : ''} relative overflow-hidden flex items-center justify-center shrink-0 shadow-2xl ring-1 ring-white/15 ${className}`}
      style={{ background: `linear-gradient(135deg, ${from}, ${to})` }}
    >
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_26%_22%,rgba(255,255,255,0.34),transparent_52%)]" />
      <div className="absolute inset-0 bg-[linear-gradient(180deg,transparent_50%,rgba(0,0,0,0.3)_100%)]" />
      {vinyl && (
        <>
          <div className="absolute inset-4 rounded-full border border-white/15" />
          <div className="absolute inset-8 rounded-full border border-white/10" />
          <div className="absolute inset-12 rounded-full border border-white/10" />
        </>
      )}
      <div className={`relative z-10 text-white/95 drop-shadow-lg ${spinning && !vinyl ? 'scale-[1.03] transition-transform duration-500' : ''} ${spinning && vinyl ? 'animate-[spin_16s_linear_infinite]' : ''}`}>
        <Music2 size={iconSize} strokeWidth={1.65} />
      </div>
    </div>
  )
}
