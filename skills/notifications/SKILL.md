---
name: notifications
description: Turn Claude Code's desktop and sound notifications on or off, and choose when they fire. Use when the author says "/notifications", "notifications on", "notifications off", "turn off the sound", "that beeping", "ping me when you're done", "notify me when you need input", or asks why Claude Code is or is not alerting them. Installs and removes Stop and Notification hooks in ~/.claude/settings.json; works on Linux and macOS.
---

# notifications

Claude Code can ring, pop up a desktop notification, or stay silent. This skill switches between those without hand-editing settings.

## The four modes

| Mode | Fires | Good for |
|---|---|---|
| `off` | never | pairing, screen sharing, a quiet room |
| `turn-end` | after every reply | short back-and-forth work where each turn matters |
| `away` | permission prompt unanswered ~6s, or ~60s idle after a reply | long tasks you walk away from |
| `both` | both of the above | maximum nagging |

`away` is the one that matches how the feature was designed. `turn-end` is louder and does not care whether you are watching.

## Doing it

```bash
python3 ${CLAUDE_SKILL_DIR}/toggle.py status
python3 ${CLAUDE_SKILL_DIR}/toggle.py away
```

That is the whole interface. The script detects Linux vs macOS, rewrites only the `hooks` key of `~/.claude/settings.json`, and leaves a `.bak` beside it. Other settings are untouched, and hooks the author wrote by hand on the same events are left alone: removal matches on the exact command strings this script installs.

Useful flags: `--dry-run` prints the resulting hooks block without writing, `--settings PATH` targets a different settings file, `--platform linux|darwin` overrides detection.

After switching, tell the author that if nothing fires they should open `/hooks` once, which reloads config, or restart the session. The settings watcher usually picks the change up live, but `Stop` and `Notification` both fire outside the turn that edited the file, so it cannot be verified from inside that turn. Do not claim it is working; say it is installed.

## What actually gets written

`turn-end` installs a `Stop` hook, which fires every time Claude finishes responding, with no matcher available. `away` installs a `Notification` hook matched on `permission_prompt|idle_prompt`. Everything is `async: true` so the sound never delays the turn.

Linux uses `paplay` with the freedesktop sound theme and `notify-send`; macOS uses `afplay` and `osascript`. See [reference.md](reference.md) for the full mechanism: every notification matcher, the `preferredNotifChannel` setting, which terminals get desktop notifications for free, and the failure modes.

## When the ask is not one of the four modes

The modes are shorthand, not a limit. If the author wants something else — a different sound, a notification only when a background agent finishes, a webhook to a phone — read [reference.md](reference.md), write the hook directly into `~/.claude/settings.json`, and pipe-test the command before installing it:

```bash
echo '{}' | <the command>; echo "exit=$?"
```

A hook that silently does nothing is worse than no hook. If the new shape is one worth keeping, add it to `COMMANDS` and `MODES` in `toggle.py` rather than leaving it as a one-off edit, so it survives the next toggle.

## Portability

The script writes to `~/.claude/settings.json`, which is per-machine. The notification preference is a property of the machine you are sitting at, so do not sync it with the skill.
