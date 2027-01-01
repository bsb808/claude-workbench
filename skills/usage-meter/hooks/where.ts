import type { EngineInterface } from 'claude-code'
import type { Line } from '../types'

// claude-opus-5-6 as "Opus 5.6".
const modelOf = (id: string) => {
  const [name = '', ...version] = id.replace(/^claude-/, '').replace(/\[.*\]$/, '').replace(/-\d{8}$/, '').split('-')
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${version.join('.')}`.trim()
}

// "main, 4 uncommitted, 3 ahead", from `git status --porcelain=v2 --branch`.
const gitOf = (status: string) => {
  const rows = status.split('\n').filter(row => row !== '')
  const head = rows.find(row => row.startsWith('# branch.head '))?.slice(14)
  const [, ahead, behind] = rows.find(row => row.startsWith('# branch.ab '))?.match(/\+(\d+) -(\d+)/) ?? []
  const files = rows.filter(row => !row.startsWith('#')).length
  return [
    head,
    files > 0 && `${files} uncommitted`,
    Number(ahead) > 0 && `${ahead} ahead`,
    Number(behind) > 0 && `${behind} behind`,
  ].filter(Boolean).join(', ')
}

// Model, folder and git state. Ahead and behind are as of the last fetch.
export async function whereOf($: EngineInterface): Promise<Line> {
  const cwd = await $.session.cwd()
  const git = await $.process
    .run(['git', '--no-optional-locks', 'status', '--porcelain=v2', '--branch'], { cwd, timeoutMs: 3000 })
    .catch(() => undefined)
  const parts = [modelOf(await $.session.model()), cwd.split('/').pop() || cwd, git?.exitCode === 0 ? gitOf(git.stdout) : '']
  return [{ text: parts.filter(part => part !== '').join(' · ') }]
}
