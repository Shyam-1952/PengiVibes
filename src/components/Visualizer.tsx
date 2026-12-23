import { motion } from 'framer-motion'

export function Visualizer({
  levels,
  playing,
  bars = 20,
  height = 40,
  className = '',
}: {
  levels: number[]
  playing: boolean
  bars?: number
  height?: number
  className?: string
}) {
  return (
    <div
      className={`flex items-end justify-center gap-[3px] ${className}`}
      style={{ height }}
      aria-hidden="true"
    >
      {Array.from({ length: bars }).map((_, idx) => {
        const real = levels[idx] ?? 0
        const pct = playing ? Math.max(18, Math.min(100, Math.round(real * 100))) : 12
        return (
          <motion.span
            key={idx}
            className="w-[3px] sm:w-1 rounded-full bg-gradient-to-t from-violet-500 via-fuchsia-400 to-pink-300"
            animate={
              playing && real === 0
                ? { height: ['20%', `${45 + ((idx * 17) % 50)}%`, '24%'] }
                : { height: `${pct}%` }
            }
            transition={
              playing && real === 0
                ? { duration: 0.75 + (idx % 5) * 0.14, repeat: Infinity, ease: 'easeInOut' }
                : { duration: 0.12, ease: 'easeOut' }
            }
          />
        )
      })}
    </div>
  )
}
