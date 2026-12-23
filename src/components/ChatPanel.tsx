import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, CheckCheck, Send, Smile, X } from 'lucide-react'
import { formatMsgTime } from '../lib/format'
import type { ChatMessage, PresenceEntry, UserId, UserProfile } from '../types'
import { Avatar } from './Avatar'

const EMOJIS = ['❤️', '🥺', '🥰', '✨', '🎵', '🎶', '💜', '🐧', '🌙', '🔥', '😂', '🫂', '💖', '🎧', '🌹', '💫']

export function ChatPanel({
  me,
  partner,
  partnerPresence,
  messages,
  typing,
  open,
  onClose,
  onSend,
  onTyping,
  onMarkRead,
}: {
  me: UserId
  partner: UserProfile
  partnerPresence: PresenceEntry
  messages: ChatMessage[]
  typing: boolean
  open: boolean
  onClose?: () => void
  onSend: (text: string) => void
  onTyping: (active: boolean) => void
  onMarkRead: (ids?: string[]) => void
}) {
  const [draft, setDraft] = useState('')
  const [showEmoji, setShowEmoji] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length, typing, open])

  useEffect(() => {
    if (!open) return
    const unread = messages.filter(m => m.senderId !== me && !m.readAt).map(m => m.id)
    if (unread.length) onMarkRead(unread)
  }, [messages, me, open, onMarkRead])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!draft.trim()) return
    onSend(draft)
    setDraft('')
    setShowEmoji(false)
  }

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <Avatar user={partner} size="sm" online={partnerPresence.online} inRoom={partnerPresence.inRoom} />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white truncate">{partner.displayName}</p>
            <p className="text-[11px] text-zinc-400 truncate">
              {typing ? (
                <span className="text-pink-300 font-medium">typing…</span>
              ) : partnerPresence.inRoom ? (
                <span className="text-pink-300">Listening with you ❤️</span>
              ) : partnerPresence.online ? (
                <span className="text-emerald-300">Online</span>
              ) : (
                'Offline'
              )}
            </p>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close chat"
            className="w-8 h-8 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white flex items-center justify-center transition cursor-pointer"
          >
            <X size={16} />
          </button>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 min-h-0">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4 text-zinc-500">
            <span className="text-3xl mb-2">💌</span>
            <p className="text-sm font-medium text-zinc-300">Say hi to {partner.displayName}</p>
            <p className="text-xs mt-1">Share thoughts while your song plays in sync.</p>
          </div>
        ) : (
          messages.map(m => {
            const mine = m.senderId === me
            return (
              <motion.div
                key={m.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[82%] px-3.5 py-2.5 text-[13px] leading-relaxed break-words shadow-md ${
                    mine
                      ? 'rounded-2xl rounded-br-sm bg-gradient-to-br from-violet-600/90 to-pink-500/85 text-white'
                      : 'rounded-2xl rounded-bl-sm bg-white/[0.08] border border-white/10 text-zinc-100'
                  }`}
                >
                  {m.body}
                </div>
                <div className="mt-1 px-1 flex items-center gap-1 text-[10px] text-zinc-500">
                  <span>{formatMsgTime(m.createdAt)}</span>
                  {mine && (
                    m.readAt
                      ? <CheckCheck size={12} className="text-sky-400" />
                      : m.deliveredAt
                        ? <CheckCheck size={12} className="text-zinc-400" />
                        : <Check size={12} className="text-zinc-500" />
                  )}
                </div>
              </motion.div>
            )
          })
        )}
        {typing && (
          <div className="flex items-center gap-1.5 text-xs text-pink-300/90 px-1">
            <span className="inline-flex gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-pink-400 animate-bounce" />
              <span className="w-1.5 h-1.5 rounded-full bg-pink-400 animate-bounce [animation-delay:0.15s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-pink-400 animate-bounce [animation-delay:0.3s]" />
            </span>
            {partner.displayName} is typing…
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Composer */}
      <div className="p-3 border-t border-white/10 relative shrink-0">
        <AnimatePresence>
          {showEmoji && (
            <motion.div
              initial={{ opacity: 0, y: 8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              className="absolute bottom-16 left-3 right-3 glass-panel rounded-2xl p-2.5 grid grid-cols-8 gap-1 z-20"
            >
              {EMOJIS.map(em => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setDraft(d => d + em)}
                  className="h-8 rounded-lg hover:bg-white/10 text-base flex items-center justify-center cursor-pointer"
                >
                  {em}
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowEmoji(v => !v)}
            aria-label="Emoji"
            className="w-9 h-9 rounded-xl bg-white/[0.05] hover:bg-white/10 text-zinc-300 flex items-center justify-center shrink-0 transition cursor-pointer"
          >
            <Smile size={17} />
          </button>
          <input
            value={draft}
            onChange={e => {
              setDraft(e.target.value)
              onTyping(Boolean(e.target.value.trim()))
            }}
            placeholder={`Message ${partner.displayName}…`}
            className="flex-1 h-9 px-3.5 rounded-xl bg-white/[0.06] border border-white/10 text-[13px] text-white placeholder-zinc-500 focus:outline-none focus:border-pink-400/60 transition min-w-0"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            aria-label="Send message"
            className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-500 to-pink-500 text-white flex items-center justify-center shrink-0 disabled:opacity-40 hover:brightness-110 transition cursor-pointer"
          >
            <Send size={15} />
          </button>
        </form>
      </div>
    </div>
  )
}
