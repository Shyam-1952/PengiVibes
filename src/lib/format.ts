import type { AvatarStyle, Song } from '../types'

export const API_BASE = ((import.meta as unknown as { env?: { VITE_API_URL?: string } }).env?.VITE_API_URL || '').replace(/\/+$/, '')

export function wsUrl(): string {
  const configured = (import.meta as unknown as { env?: { VITE_WS_URL?: string } }).env?.VITE_WS_URL
  if (configured) return configured
  if (API_BASE) {
    return `${API_BASE.replace(/^http/i, 'ws')}/ws`
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${proto}//${window.location.host}/ws`
}

export function songAudioUrl(song: Song): string {
  return `${API_BASE}/api/audio/${encodeURIComponent(song.id)}?token=${encodeURIComponent(song.streamToken)}`
}

export function songThumbUrl(song: Song): string {
  return `${API_BASE}/api/thumb/${encodeURIComponent(song.id)}?token=${encodeURIComponent(song.streamToken)}`
}

export function formatTime(sec: number | null | undefined): string {
  if (!Number.isFinite(sec) || (sec ?? 0) < 0) return '0:00'
  const total = Math.floor(sec || 0)
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

export function formatDurationLong(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec || 0))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const rem = s % 60
  if (h > 0) return `${h}h ${m}m`
  if (m > 0) return `${m}m ${rem}s`
  return `${rem}s`
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  let v = bytes
  let i = 0
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i += 1 }
  return `${v >= 100 || i === 0 ? Math.round(v) : v.toFixed(1)} ${units[i]}`
}

export function formatMsgTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

export function avatarGradient(style: AvatarStyle): string {
  switch (style) {
    case 'rose': return 'from-pink-500 via-rose-500 to-fuchsia-500'
    case 'indigo': return 'from-indigo-500 via-blue-500 to-purple-500'
    case 'emerald': return 'from-emerald-400 via-teal-500 to-cyan-500'
    default: return 'from-violet-500 via-purple-500 to-pink-500'
  }
}

export function greetingFor(name: string): string {
  const hr = new Date().getHours()
  if (hr < 5) return `Late nights with you, ${name}`
  if (hr < 12) return `Hey ${name}`
  if (hr < 18) return `Hey ${name}`
  return `Hey ${name}`
}
