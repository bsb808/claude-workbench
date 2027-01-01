import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'
import { linesOf } from './rows'
import { whereOf } from './where'

// Change the tag when the shape of a line changes.
const lines = atom({ plugin: 'usage-meter', key: 'lines' } as const, [], { shape: 'lines-1' })

let expiry: { cancel: () => void } | undefined

const refresh = async ($: EngineInterface, rows: readonly string[]) => {
  const now = await $.clock.now()
  // `summary` is counted on this machine: no requests, no tokens.
  const usage = await $.session.usage({ breakdown: 'summary' })
  const where = await whereOf($)
  await update($, lines, () => linesOf(rows, { ...usage, now, where }))
  // Nothing fires when the cache goes cold, so look again just after.
  expiry?.cancel()
  const left = usage.promptCache?.isWarm ? (usage.promptCache.expiresAt ?? 0) - now : 0
  if (left > 0) expiry = $.clock.after(left + 1000, () => refresh($, rows))
}

export const register: Register = (on, options) => {
  const rows = String(options?.rows || 'where,limits,context,types').split(',').map(id => id.trim())

  on('session.start', async ($, e, next) => {
    const result = await next(e)
    await refresh($, rows)
    return result
  })

  on('session.measure', async ($, e, next) => {
    await refresh($, rows)
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    await refresh($, rows)
    return result
  })

  // Both take effect only after these hooks return, and nothing fires then.
  on('session.compact', async ($, e, next) => {
    const result = await next(e)
    $.clock.after(1000, () => refresh($, rows))
    return result
  })

  on('session.end', { reason: 'clear' }, async ($, e, next) => {
    const result = await next(e)
    $.clock.after(1000, () => refresh($, rows))
    return result
  })

  on('ui.render', { component: 'StatusLine' }, async ($, e, next) => {
    const drawn = await read($, lines)
    if (drawn.length === 0) return next(e)
    const { Box, Text } = $.ui.resolve(e)
    return (
      <Box flexDirection="column">
        {await next(e)}
        {drawn.map(line => (
          <Text wrap="truncate">
            {line.map(({ text, color }) => (color ? <Text color={color}>{text}</Text> : <Text dimColor>{text}</Text>))}
          </Text>
        ))}
      </Box>
    )
  })
}
