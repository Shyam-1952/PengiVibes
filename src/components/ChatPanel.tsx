import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, CheckCheck, Lock, Send, Smile, X } from 'lucide-react'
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
      <div className="min-h-[60px] sm:h-[64px] pt-[env(safe-area-inset-top)] px-4 border-b border-white/[0.065] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <Avatar user={partner} size="sm" online={partnerPresence.online} inRoom={partnerPresence.inRoom} />
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-white truncate leading-tight">{partner.displayName}</p>
            <p className="text-[11px] text-zinc-400 truncate mt-0.5 leading-tight">
              {typing ? (
                <span className="text-pink-300 font-medium">typing…</span>
              ) : partnerPresence.inRoom ? (
                <span className="text-pink-300">Listening with you ❤️</span>
              ) : partnerPresence.online ? (
                <span className="text-emerald-300">Online now</span>
              ) : (
                'Away'
              )}
            </p>
          </div>
        </div>
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close chat"
            className="w-8 h-8 rounded-xl glass-btn text-zinc-300 hover:text-white flex items-center justify-center cursor-pointer"
          >
            <X size={15} />
          </button>
        ) : (
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-white/[0.04] border border-white/[0.06] text-[10px] font-medium text-zinc-500">
            <Lock size={9} /> Private
          </span>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-3.5 py-4 min-h-0">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-violet-500/20 to-pink-500/20 border border-white/[0.08] flex items-center justify-center text-xl mb-3">
              💌
            </div>
            <p className="text-sm font-semibold text-zinc-200">Say hi to {partner.displayName}</p>
            <p className="text-xs text-zinc-500 mt-1 max-w-[200px] leading-relaxed">
              Your private notes stay right alongside the music you share.
            </p>
          </div>
        ) : (
          <div className="flex flex-col">
            <div className="flex justify-center mb-4">
              <span className="px-2.5 py-1 rounded-full bg-white/[0.035] border border-white/[0.05] text-[10px] font-medium text-zinc-500">
                Private synced chat
              </span>
            </div>

            {messages.map((m, idx) => {
              const mine = m.senderId === me
              const prev = messages[idx - 1]
              const next = messages[idx + 1]
              const sameAsPrev = prev && prev.senderId === m.senderId && m.createdAt - prev.createdAt < 180_000
              const sameAsNext = next && next.senderId === m.senderId && next.createdAt - m.createdAt < 180_000

              const corners = mine
                ? `rounded-2xl ${sameAsPrev ? 'rounded-tr-md' : ''} ${sameAsNext ? 'rounded-br-md' : 'rounded-br-sm'}`
                : `rounded-2xl ${sameAsPrev ? 'rounded-tl-md' : ''} ${sameAsNext ? 'rounded-bl-md' : 'rounded-bl-sm'}`

              return (
                <motion.div
                  key={m.id}
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18 }}
                  className={`flex flex-col ${mine ? 'items-end' : 'items-start'} ${sameAsPrev ? 'mt-1' : 'mt-3'}`}
                >
                  <div
                    className={`max-w-[84%] px-3.5 py-2 text-[13px] leading-[1.45] break-words ${corners} ${
                      mine
                        ? 'bg-gradient-to-br from-violet-600/95 via-fuchsia-600/90 to-pink-500/90 text-white shadow-[0_6px_20px_rgba(192,132,252,0.18)]'
                        : 'bg-white/[0.065] border border-white/[0.075] text-zinc-100'
                    }`}
                  >
                    {m.body}
                  </div>
                  {!sameAsNext && (
                    <div className="mt-1 px-1 flex items-center gap-1 text-[10px] text-zinc-500 tabular-nums">
                      <span>{formatMsgTime(m.createdAt)}</span>
                      {mine && (
                        m.readAt
                          ? <CheckCheck size={12} className="text-sky-400" />
                          : m.deliveredAt
                            ? <CheckCheck size={12} className="text-zinc-400" />
                            : <Check size={12} className="text-zinc-500" />
                      )}
                    </div>
                  )}
                </motion.div>
              )
            })}
          </div>
        )}

        {typing && (
          <div className="mt-3 inline-flex items-center gap-2 px-3 py-2 rounded-2xl rounded-bl-sm bg-white/[0.05] border border-white/[0.07] text-[11px] text-pink-200/90">
            <span className="inline-flex gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-pink-400 animate-bounce" />
              <span className="w-1.5 h-1.5 rounded-full bg-pink-400 animate-bounce [animation-delay:0.15s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-pink-400 animate-bounce [animation-delay:0.3s]" />
            </span>
            {partner.displayName}
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Composer */}
      <div className="p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-white/[0.065] relative shrink-0">
        <AnimatePresence>
          {showEmoji && (
            <motion.div
              initial={{ opacity: 0, y: 8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ duration: 0.14 }}
              className="absolute bottom-[68px] left-3 right-3 glass-panel rounded-2xl p-2 grid grid-cols-8 gap-0.5 z-20"
            >
              {EMOJIS.map(em => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setDraft(d => d + em)}
                  className="h-8 rounded-lg hover:bg-white/10 text-base flex items-center justify-center transition cursor-pointer"
                >
                  {em}
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-1.5 p-1.5 rounded-2xl bg-white/[0.045] border border-white/[0.085] focus-within:border-pink-400/50 focus-within:bg-white/[0.06] transition"
        >
          <button
            type="button"
            onClick={() => setShowEmoji(v => !v)}
            aria-label="Emoji"
            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition cursor-pointer ${
              showEmoji ? 'bg-pink-500/20 text-pink-300' : 'text-zinc-400 hover:text-white hover:bg-white/[0.07]'
            }`}
          >
            <Smile size={16} />
          </button>
          <input
            value={draft}
            onChange={e => {
              setDraft(e.target.value)
              onTyping(Boolean(e.target.value.trim()))
            }}
            placeholder={`Message ${partner.displayName}…`}
            className="flex-1 h-9 sm:h-8 px-1.5 bg-transparent text-base sm:text-[13px] text-white placeholder-zinc-500 focus:outline-none min-w-0"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            aria-label="Send message"
            className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-500 to-pink-500 text-white flex items-center justify-center shrink-0 disabled:opacity-35 hover:brightness-110 active:scale-95 transition shadow-[0_4px_14px_rgba(236,72,153,0.35)] cursor-pointer"
          >
            <Send size={14} />
          </button>
        </form>
      </div>
    </div>
  )
}
