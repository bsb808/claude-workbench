# Claude Code notifications — mechanism

Findings from the docs at code.claude.com/docs/en/{hooks,hooks-guide,terminal-config}, checked 2026-09-19 against Claude Code on Linux under the VS Code extension.

## Three mechanisms, and which one to reach for

There is a built-in notification path, a settings key that redirects it, and a hook. They are independent, and on most setups only the hook does anything.

**Built-in desktop notification.** Claude Code fires one when it thinks you are away. It reaches your OS notification centre only in Ghostty, Kitty and iTerm2, and iTerm2 needs Settings > Profiles > Terminal > Notification Center Alerts, then Filter Alerts > "Send escape sequence-generated alerts". Everywhere else, including the VS Code integrated terminal and the VS Code extension, nothing arrives. The notification travels over SSH, so a remote session still alerts the machine in front of you. Inside tmux it needs `set -g allow-passthrough on`.

**`preferredNotifChannel`.** A top-level settings key. Values: `auto`, `iterm2`, `terminal_bell`, `iterm2_with_bell`, `kitty`, `ghostty`, `notifications_disabled`. Setting it to `terminal_bell` rings the bell instead of trying for a desktop notification, which is the fix for a terminal that is not one of the three. It does nothing in the VS Code extension, which is not a terminal.

**Hooks.** Run an arbitrary command. Work everywhere. This is what the skill installs.

Hooks run alongside the built-in notification rather than replacing it, so on Ghostty/Kitty/iTerm2 you can end up with two alerts.

## The two events worth hooking

### `Notification`

Fires when Claude Code wants your attention. The matcher filters on notification type:

| Matcher | Fires when |
|---|---|
| `permission_prompt` | a permission prompt, or a sandboxed command's network request, has waited ~6s |
| `idle_prompt` | Claude finished responding ~60s ago and you have not typed |
| `auth_success` | authentication completes |
| `agent_needs_input` | a background session starts waiting on input while agent view is open |
| `agent_completed` | a background session finishes or fails, while agent view is open |
| `quota_auto_resume_fired` | Claude Code resumes a task after a usage limit paused it |
| `quota_auto_resume_stale` | a usage limit reset while the computer slept >30 min; waiting on Enter |
| `quota_auto_resume_disabled` | Claude Code gave up waiting on a usage limit |
| `elicitation_dialog` | an MCP server opened a form and you have not typed for ~6s |
| `elicitation_url_dialog` | an MCP server wants a browser URL opened, same delay |
| `elicitation_complete` | a URL-mode elicitation is reported complete |
| `elicitation_response` | an elicitation response goes back to the server |

An empty matcher fires on all of them. Alternatives are separated with `|`. Input JSON carries `notification_type` plus event-specific fields.

`permission_prompt` is timed differently in a terminal than in Claude Desktop, the VS Code extension and other Agent SDK hosts.

### `Stop`

Fires when Claude finishes responding, after all tool calls. No matcher support — every turn, always. Input carries `last_assistant_message` and `tool_calls`.

Two traps. It fires on every turn, not only at task completion, so it is louder than it sounds. And exit code 2 blocks the stop and makes Claude keep working, which is a real feature but an easy way to wedge a session: Claude Code overrides a Stop hook after it blocks eight times in a row. A notification hook should always exit 0.

`Stop` does not fire on user interrupts. API errors fire `StopFailure` instead.

## Shape of a hook

```json
{
  "hooks": {
    "Notification": [
      {
        "matcher": "permission_prompt|idle_prompt",
        "hooks": [
          { "type": "command", "command": "notify-send 'Claude Code' 'needs your attention'", "async": true }
        ]
      }
    ]
  }
}
```

`hooks` is one object; each event is a key inside it. Adding a second event means another key, never a second `hooks` object. Several handlers in one group all run, in parallel.

`async: true` runs the command in the background so a one-second sound does not lengthen every turn. Without it the turn waits. Default timeout for a command hook is 10 minutes, overridable per hook with `timeout`.

Scope follows the normal settings precedence: `~/.claude/settings.json` for all projects, `.claude/settings.json` for one project and committable, `.claude/settings.local.json` for one project and gitignored. `"disableAllHooks": true` turns everything off, including the status line.

## Platform commands

| | Linux | macOS | Windows |
|---|---|---|---|
| Popup | `notify-send 'Claude Code' 'msg'` | `osascript -e 'display notification "msg" with title "Claude Code"'` | a PowerShell `MessageBox` (a dialog, not a toast, and it opens behind the terminal) |
| Sound | `paplay /usr/share/sounds/freedesktop/stereo/complete.oga` | `afplay /System/Library/Sounds/Glass.aiff` | — |

On a typical Ubuntu desktop `notify-send` and `paplay` are present, and the freedesktop sound theme is at `/usr/share/sounds/freedesktop/stereo/` (`complete.oga`, `message.oga`, `bell.oga`, `dialog-information.oga`, …).

`notify-send` needs a notification daemon, so it does nothing on a headless server, over plain SSH or in most containers. If missing, install `libnotify-bin`. On macOS `osascript` routes through Script Editor, which fails silently until Script Editor is granted notification permission in System Settings > Notifications — and macOS never prompts for it, so it has to be granted by hand after running `osascript -e 'display notification "test"'` once.

## Verifying

`/hooks` lists everything configured, grouped by event, with source file and command. It is read-only; edits go in the JSON.

The menu is also the reload lever. The settings file watcher only watches directories that held a settings file when the session started, so a freshly created `.claude/settings.json` may not be picked up. Opening `/hooks` reloads config.

Neither `Stop` nor `Notification` can be proven to fire from inside the turn that installs them — both fire after it. So an install can be verified as written and syntactically valid, but not as firing. Check the JSON instead:

```bash
jq -e '.hooks.Stop[].hooks[] | select(.type=="command") | .command' ~/.claude/settings.json
```

Exit 0 and the command printed means correct. Exit 4 means the matcher does not match; exit 5 means malformed JSON or wrong nesting. A broken settings.json silently disables every setting in that file, not just the hooks.

For live execution detail, `claude --debug-file /tmp/claude.log` then `tail -f /tmp/claude.log`, or `/debug` mid-session.

## Why a hook that looks right does nothing

- **The shell profile prints something.** Shell-form hooks get `sh -c`, which in some configurations sources a profile. An unconditional `echo` in `~/.bashrc` prepends text to the hook's stdout, so it no longer starts with `{` and any JSON output is ignored, silently, on exit 0. Guard profile output with `if [[ $- == *i* ]]`.
- **Not executable.** `chmod +x` the script.
- **Relative path.** Use an absolute path or `${CLAUDE_PROJECT_DIR}`.
- **Matcher case.** Matchers are case-sensitive.
- **Invalid JSON.** Trailing commas and comments are not allowed, and one bad file disables all of its settings.

Silent success is by design: the UI shows nothing unless a hook errors or runs slowly.

## Related, not covered here

Mobile push (`inputNeededNotifEnabled`, `agentPushNotifEnabled`) is a separate claude.ai-account path, not a hook. `type: "http"` hooks POST the event JSON to a URL, which is the route to a phone or a shared service. `statusMessage` on a hook changes the spinner text while it runs.
