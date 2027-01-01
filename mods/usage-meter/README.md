# usage-meter

A small Claude Code mod that keeps your plan limits and context as progress bars under the prompt, below the model,
folder and git state. For detail, use `/usage` and `/context`.

```
Opus 5.6 · notes · main, 4 uncommitted, 3 ahead
week     ██████▒▒▒▒▒▒▒▒░░░░░░░░░░░░░░░░   20%  → 48% by Fri 15:00
context  ████████░░░░░░░░░░░░░░░░░░░░░░   27%  260k of 967k, then auto-compacts
         ■ instructions 15k  ■ tools 21k  ■ messages 224k  cache cold
```

| Row | Shows |
|---|---|
| `where` | Model, folder, branch, uncommitted files, and commits ahead of or behind the remote as of the last fetch. Updated as Claude works, not when you change something elsewhere. |
| `limits` | One bar per plan limit Claude Code reports (`5h`, `week`), shared by all your sessions. Solid is used. Shaded is where it is heading by the reset, at the average pace so far; the forecast starts once a tenth of the window has passed. Yellow from 75% or when on pace to run out, red from 90%. |
| `context` | This session's conversation, against the size at which Claude Code compacts it automatically. |
| `types` | What fills the context. Instructions: system prompt, memory files, skills. Tools: tool definitions. Messages: everything else, tool output included. Instructions and tools are estimates. |

- `cache cold` means the next message has to process the whole context again, which uses more of your limit. Nothing is lost.
- Limits appear after a session's first reply if Claude Code has no reading yet.
- It draws in the terminal only, and makes no network or model calls.

Choose the rows and their order with the `rows` option, under usage-meter in `/config`.

## Extending it

Add a function to `ROWS` in `hooks/rows.ts`, then name it in the `rows` option. The status line area holds five rows.
Check a change with `claude plugin validate .` and `claude plugin test .`
