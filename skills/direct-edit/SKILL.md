---
name: direct-edit
description: Let background Claude Code jobs edit a repo's own checkout directly instead of being forced into a git worktree, or restore the guard. Use when the author says "/direct-edit", "write directly to the repo", "work on main", "no worktree", "turn off worktree isolation", "bgIsolation", or when a background job's Edit/Write is refused with "hasn't isolated its changes yet" in a repo the author reviews in place (notes repos, workspace companion repos).
---

# direct-edit

Background jobs (`claude --bg`) refuse Edit/Write in a shared checkout until the session moves into a git worktree. That protects parallel jobs from each other, but it is the wrong default for repos the author reviews in place as work proceeds — workspace companion repos, notes repos, docs-in-progress. There a worktree branch hides the changes and forces a merge later.

The opt-out is one key in the directory's local settings:

```json
{ "worktree": { "bgIsolation": "none" } }
```

It goes in `.claude/settings.local.json`, not `settings.json`, so it is personal and never committed. A line `**/.claude/settings.local.json` in `~/.config/git/ignore` makes git ignore it in every repo; the script reports whether that is working.

## Doing it

```bash
python3 ${CLAUDE_SKILL_DIR}/isolation.py status DIR [DIR ...]
python3 ${CLAUDE_SKILL_DIR}/isolation.py off    DIR [DIR ...]
python3 ${CLAUDE_SKILL_DIR}/isolation.py on     DIR [DIR ...]
```

The script merges into an existing `settings.local.json` (keeping any `permissions` already there) and reports whether git ignores the file.

Set it on both the repo and, for a workspace layout like `~/<proj>_ws/tools/<proj>-workspace`, the workspace root — sessions are scoped by their starting directory, so a job started at `~/<proj>_ws` reads the root's settings.

## Steps

1. Confirm the author wants direct edits for this repo (they asked, or the refusal hit a repo they review in place). Do not turn the guard off on your own initiative.
2. Run `off` on the repo and its workspace root. Check the output says `git-ignored`; if not, stop and tell the author before anything gets committed.
3. Record it in the project's memory as a feedback memory (`feedback-<repo>-work-on-main`): edit and commit on `main` in the author's checkout, no worktree or side branch unless asked; the setting's location and date. Add the pointer line to `MEMORY.md`.
4. Tell the author it takes effect for sessions started after the change. The current session still has the guard loaded. If the author has explicitly asked for direct writes now, finish this session's edits with shell writes in the checkout, and say so.
5. If a worktree was already created for the blocked work and has no changes, remove it (ExitWorktree `remove`).

## Working on main afterwards

Before editing, check `git status` for the author's uncommitted edits in the same file and work alongside them; never revert them or sweep them into a commit unread. Commit with a short message; push only if the repo's memory or the author says to.
