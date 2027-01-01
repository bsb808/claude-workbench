import type { SessionUsage } from 'claude-code'
import type { Line, Span } from '../types'
import { barOf, forecastOf, labelOf, nameOf, resetOf, timeOf, tokensOf } from './format'

type Reading = SessionUsage & { now: number; where: Line }

const TYPES: { name: string; color: Span['color']; ids: string[] }[] = [
  { name: 'instructions', color: 'success', ids: ['system_prompt', 'memory_files', 'skills'] },
  { name: 'tools', color: 'claude', ids: ['system_tools', 'mcp_tools', 'mcp_instructions', 'custom_agents'] },
]

// The context by type. Messages are whatever the fixed parts leave.
const contextOf = ({ context }: Reading) => {
  const { breakdown } = context
  const total = context.tokens ?? breakdown?.totalTokens
  if (total === undefined) return undefined
  const fixed = TYPES.map(({ name, color, ids }) => ({
    name,
    color,
    tokens: (breakdown?.categories ?? [])
      .filter(({ id, kind }) => kind === 'used' && id !== undefined && ids.includes(id))
      .reduce((sum, { tokens }) => sum + tokens, 0),
  }))
  const messages = Math.max(0, total - fixed.reduce((sum, { tokens }) => sum + tokens, 0))
  const types = [...fixed, { name: 'messages', color: 'suggestion' as const, tokens: messages }]
  return { total, types, compactsAt: breakdown?.autoCompactThreshold, full: breakdown?.autoCompactThreshold ?? context.window }
}

const percentOf = (percent: number): Span => ({ text: ` ${Math.round(percent)}%`.padStart(6) })

// To add a row: add it here, then name it in the `rows` option.
const ROWS: Record<string, (reading: Reading) => Line[]> = {
  where: ({ where }) => [where],

  // Solid is used; shaded is where it is heading by the reset.
  limits: ({ rateLimits, now }) =>
    rateLimits.map(limit => {
      const used = limit.percentUsed
      const forecast = forecastOf(limit, now)
      const reset = resetOf(limit)
      const color = used >= 90 ? 'error' : used >= 75 || (forecast ?? 0) > 100 ? 'warning' : 'success'
      const when = reset === undefined ? '' : timeOf(reset, now)
      return [
        labelOf(nameOf(limit)),
        ...barOf([{ percent: used, color }, { percent: (forecast ?? used) - used, color, mark: '▒' }]),
        percentOf(used),
        { text: forecast !== undefined ? `  → ${Math.round(forecast)}% by ${when}` : when && `  resets ${when}` },
      ]
    }),

  context: reading => {
    const context = contextOf(reading)
    if (context === undefined) return []
    const { total, types, full, compactsAt } = context
    return [[
      labelOf('context'),
      ...barOf(types.map(({ tokens, color }) => ({ percent: (100 * tokens) / full, color }))),
      percentOf((100 * total) / full),
      { text: `  ${tokensOf(total)} of ${tokensOf(full)}${compactsAt === undefined ? '' : ', then auto-compacts'}` },
    ]]
  },

  types: reading => {
    const context = contextOf(reading)
    if (context === undefined) return []
    const cache = reading.promptCache
    return [[
      labelOf(''),
      ...context.types.flatMap(({ name, color, tokens }) => [{ text: '■', color }, { text: ` ${name} ${tokensOf(tokens)}  ` }]),
      ...(cache && !cache.isWarm ? [{ text: 'cache cold', color: 'warning' as const }] : []),
    ]]
  },
}

export const linesOf = (ids: readonly string[], reading: Reading) => ids.flatMap(id => ROWS[id]?.(reading) ?? [])
