---
name: session-status
description: One-screen dashboard of every Claude Code session on this machine (background, VS Code panel, terminal), with state, age and project, plus what needs attention. Use when the author says "/session-status", "session status", "what sessions are running", or asks what agents/sessions are open or active.
---

# session-status

Linux only: the script reads `/proc` and calls `ss`. Run it and show its table verbatim in a code block:

```bash
python3 -I ${CLAUDE_SKILL_DIR}/session_status.py
```

Then add at most five short lines, only for what applies:

- Sessions in state `working`: name them; nothing to do.
- Background sessions `done` but still running: they finished and are waiting for the author. Give `claude attach <ID>`.
- Idle `panel` or `term` sessions older than a day: candidates to close. A closed session stays in history and comes back with `claude --resume`.
- `parked` sessions: the conversation moved to the background job shown in ID; the process is a leftover, and it may still hold an IDE connection. Closing its terminal tab frees it.
- Finished background sessions (the last line): `claude attach <id>` reopens one, `claude rm <id>` deletes it.

Columns: WHERE is `bg` (owned by the claude daemon), `panel` (a VS Code Claude panel tab) or `term:<app>` (a `claude` typed in a terminal; `gnome` means TERM_PROGRAM was unset, which is GNOME Terminal). KIND is Claude Code's own label: `interactive` (owned by its terminal or panel) or `background` (owned by the daemon). STATE is `working`, `idle`, `done` (a background job that finished but is still running) or `parked`. IDE is the VS Code workspace the session is connected to, `panel` for a panel tab (which lives inside its VS Code window), or `-`. Whether someone is currently viewing a background session isn't shown: only the daemon knows. ID is the short id for `claude attach` on `bg` rows and the start of the session id on the others, which `claude --resume <ID>` takes as a search term in its picker.

Do not stop, kill or remove sessions unless the author asks.
