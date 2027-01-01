import { expect, mock, test } from 'claude-code/testing'

const NOW = Date.parse('2026-12-28T05:05:00Z')

const world = (on: any) => {
  const seen = { five: 30, isWarm: true, git: 0, tokens: 450_000 as number | undefined, total: 440_000 }
  const clock = mock.clock(on, { now: NOW })
  on('session.usage', () => ({
    value: {
      startedAt: 0,
      promptCache: { isWarm: seen.isWarm, expiresAt: clock.now() + 600_000, ttl: '1h', recacheTokens: 450_000 },
      context: {
        window: 1_000_000, tokens: seen.tokens, percent: 45,
        breakdown: {
          rawMaxTokens: 1_000_000, totalTokens: seen.total, autoCompactThreshold: 900_000,
          categories: [
            { id: 'system_tools', name: 'System tools', tokens: 60_000, kind: 'used' },
            { id: 'skills', name: 'Skills', tokens: 90_000, kind: 'used' },
            { id: 'messages', name: 'Messages', tokens: 290_000, kind: 'used' },
            { id: 'mcp_tools_deferred', name: 'MCP tools', tokens: 99_000, kind: 'deferred' },
            { id: 'free_space', name: 'Free space', tokens: 560_000, kind: 'free' },
          ],
        },
      },
      rateLimits: [
        // Three of five hours gone.
        { kind: 'five_hour', percentUsed: seen.five, resetsAt: '2026-12-28T07:05:00Z' },
        // Just opened: too early for a forecast.
        { kind: 'seven_day', percentUsed: 1, resetsAt: '2027-01-04T04:00:00Z' },
      ],
    },
  }))
  on('session.cwd', () => ({ value: '/home/me/notes' }))
  on('session.model', () => ({ value: 'claude-opus-5-6' }))
  on('process.run', () => ({
    value: {
      exitCode: seen.git, stderr: '', isStdoutTruncated: false, isStderrTruncated: false,
      stdout: '# branch.oid abc\n# branch.head main\n# branch.upstream origin/main\n# branch.ab +3 -0\n1 .M N... a.md\n? b/\n',
    },
  }))
  on('session.compact', () => ({ messages: SAID }))
  on('session.end', (_: any, e: any) => ({ sessionId: e.sessionId }))
  on('session.measure', (_: any, e: any) => ({ changed: e.changed }))
  return Object.assign(seen, { clock })
}

const measure = ($: any) => $.session.measure({ context: { window: 1 }, rateLimits: [], changed: ['rateLimits'] })
const mount = ($: any) =>
  $.ui.mount({
    plugin: 'usage-meter', component: 'StatusLine', surface: 'terminal',
    props: { text: null, isManaged: false, isWorking: false, maxRows: 5, columns: 100 },
  })
const cells = (count: number, mark: string) => mark.repeat(count)

const SAID = [{ role: 'user', text: 'Hello', toolUses: [] }]

test('draws a bar per limit, the context by type, and a cold cache', async ($, on) => {
  const seen = world(on)
  await measure($)
  const ui = await mount($)
  const has = async (text: RegExp) => expect((await ui.find({ type: 'Text', text }))?.text).toMatch(text)
  // 30% used, heading for 50%: 9 cells, then 6.
  await has(new RegExp(`^5h +${cells(9, '█')}${cells(6, '▒')}${cells(15, '░')} +30%  → 50% by \\d+:05$`))
  await has(new RegExp(`^week +█${cells(29, '░')} +1%  resets \\w{3} \\d+:00$`))
  await has(new RegExp(`^context +${cells(15, '█')}${cells(15, '░')} +50%  450k of 900k, then auto-compacts$`))
  // Messages are the rest of the measured total, not the estimate.
  await has(/■ instructions 90k  ■ tools 60k  ■ messages 300k  $/)
  // Cold ten minutes on, with nobody at the keyboard.
  seen.isWarm = false
  await seen.clock.advance(602_000)
  await has(/messages 300k  cache cold$/)
  await ui.unmount()
})

test('says where the session is, without git outside a repository', async ($, on) => {
  const seen = world(on)
  const first = async () => {
    await measure($)
    const ui = await mount($)
    const line = await ui.find({ type: 'Text', text: /^Opus/ })
    await ui.unmount()
    return line?.text
  }
  expect(await first()).toBe('Opus 5.6 · notes · main, 2 uncommitted, 3 ahead')
  seen.git = 128
  expect(await first()).toBe('Opus 5.6 · notes')
})

test('follows a compact and a clear without waiting for a reply', async ($, on) => {
  const seen = world(on)
  await measure($)
  const ui = await mount($)
  // Only once the hooks are done is the last response's figure dropped.
  await ($ as any).session.compact({ trigger: 'manual', messages: SAID })
  seen.tokens = undefined
  seen.total = 180_000
  await seen.clock.advance(1_000)
  expect((await ui.find({ type: 'Text', text: /^context/ }))?.text).toMatch(/20%  180k of 900k/)
  await ($ as any).session.end({ reason: 'clear', sessionId: 's' })
  seen.total = 153_000
  await seen.clock.advance(1_000)
  expect((await ui.find({ type: 'Text', text: /^context/ }))?.text).toMatch(/17%  153k of 900k/)
  await ui.unmount()
})

test('a limit turns yellow when on pace to run out, red at 90%', async ($, on) => {
  const seen = world(on)
  const colorAt = async (five: number) => {
    seen.five = five
    await measure($)
    const ui = await mount($)
    const bar: any = await ui.find({ type: 'Text', text: /^█+$/ })
    await ui.unmount()
    return bar?.props.color
  }
  expect(await colorAt(30)).toBe('success')
  expect(await colorAt(65)).toBe('warning')
  expect(await colorAt(92)).toBe('error')
})
