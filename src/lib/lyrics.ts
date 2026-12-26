export type LyricLine = {
  timeSec: number | null
  text: string
}

const LRC_LINE = /^\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]\s*(.*)$/

export function parseLyrics(raw?: string): { synced: boolean; lines: LyricLine[] } {
  const clean = (raw || '').replace(/\r\n/g, '\n').trim()
  if (!clean) return { synced: false, lines: [] }

  const rawLines = clean.split('\n')
  const syncedLines: LyricLine[] = []
  let timestampHits = 0

  for (const line of rawLines) {
    const trimmed = line.trim()
    if (!trimmed) continue
    // Ignore LRC metadata tags like [ar:Artist] [ti:Title]
    if (/^\[(ar|ti|al|by|offset|length):/i.test(trimmed)) continue
    const match = LRC_LINE.exec(trimmed)
    if (match) {
      timestampHits += 1
      const min = Number(match[1])
      const sec = Number(match[2])
      const fracStr = match[3] || '0'
      const frac = Number(fracStr) / Math.pow(10, fracStr.length)
      const text = match[4].trim()
      if (text) syncedLines.push({ timeSec: min * 60 + sec + frac, text })
    }
  }

  if (timestampHits >= 2 && syncedLines.length > 0) {
    syncedLines.sort((a, b) => (a.timeSec ?? 0) - (b.timeSec ?? 0))
    return { synced: true, lines: syncedLines }
  }

  return {
    synced: false,
    lines: rawLines.map(l => ({ timeSec: null, text: l.trim() })).filter(l => l.text.length > 0),
  }
}

export function findActiveLyricIndex(lines: LyricLine[], currentSec: number): number {
  let active = -1
  for (let i = 0; i < lines.length; i += 1) {
    const t = lines[i].timeSec
    if (t !== null && t <= currentSec + 0.15) active = i
    else if (t !== null && t > currentSec + 0.15) break
  }
  return active
}
