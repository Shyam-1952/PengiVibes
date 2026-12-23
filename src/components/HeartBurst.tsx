import { AnimatePresence, motion } from 'framer-motion'
import type { FloatingHeart } from '../types'

export function HeartBurst({ hearts }: { hearts: FloatingHeart[] }) {
  return (
    <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden" aria-hidden="true">
      <AnimatePresence>
        {hearts.map(h => (
          <motion.div
            key={h.id}
            initial={{ opacity: 0, y: 20, scale: 0.6 }}
            animate={{ opacity: [0, 1, 1, 0], y: -260, scale: [0.6, 1.35, 1.15, 0.9] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 2.2, ease: 'easeOut' }}
            className="absolute bottom-28 text-3xl drop-shadow-[0_0_16px_rgba(244,114,182,0.85)]"
            style={{ left: `${h.x}%` }}
          >
            {h.emoji}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}
