import type { SessionRateLimit } from 'claude-code'
import type { Span } from '../types'

const HOUR = 3_600_000
const WINDOWS: Record<string, { name: string; ms: number }> = {
  five_hour: { name: '5h', ms: 5 * HOUR },
  seven_day: { name: 'week', ms: 7 * 24 * HOUR },
}
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const CELLS = 30

export const nameOf = (limit: SessionRateLimit) => WINDOWS[limit.kind]?.name ?? limit.kind.replaceAll('_', ' ')

// "14:05", with the day in front when it is more than 20 hours off.
export const timeOf = (ms: number, now: number) => {
  const at = new Date(ms)
  const time = `${at.getHours()}:${String(at.getMinutes()).padStart(2, '0')}`
  return ms - now > 20 * HOUR ? `${DAYS[at.getDay()]} ${time}` : time
}

export const resetOf = (limit: SessionRateLimit) => {
  const ms = Date.parse(limit.resetsAt ?? '')
  return Number.isNaN(ms) ? undefined : ms
}

// Percent used at the reset, if the average pace so far holds. Undefined in
// the first tenth of a window, where the average says little.
export const forecastOf = (limit: SessionRateLimit, now: number) => {
  const window = WINDOWS[limit.kind]
  const reset = resetOf(limit)
  if (window === undefined || reset === undefined || limit.percentUsed <= 0) return undefined
  const elapsed = now - (reset - window.ms)
  if (elapsed < window.ms / 10 || now >= reset) return undefined
  return (limit.percentUsed * window.ms) / elapsed
}

// 950, 12k, 1.3M
export const tokensOf = (count: number) =>
  count < 1000 ? String(count) : count < 999_500 ? `${Math.round(count / 1000)}k` : `${(count / 1_000_000).toFixed(1)}M`

export const labelOf = (text: string): Span => ({ text: text.padEnd(9) })

// A bar of parts laid end to end, each a percent of the whole. Whatever is
// used shows at least one cell.
export const barOf = (parts: { percent: number; color: Span['color']; mark?: string }[]): Span[] => {
  let percent = 0
  let filled = 0
  const spans = parts.map(({ percent: part, color, mark = '█' }) => {
    percent += Math.max(0, part)
    const end = Math.min(CELLS, Math.max(filled, percent > 0 ? 1 : 0, Math.round((percent * CELLS) / 100)))
    const text = mark.repeat(end - filled)
    filled = end
    return { text, color }
  })
  return [...spans, { text: '░'.repeat(CELLS - filled) }].filter(span => span.text !== '')
}
