# Review Workflow

A git-diff-based process for reviewing and refining chapter/assignment drafts collaboratively with an AI assistant (Claude).

## Overview

Reviews happen in a single top-to-bottom pass that handles both kinds of author input together:

- **Direct text edits** — the author edits the file directly; Claude reviews those changes and proposes improvements
- **`% CLAUDE:` comments** — inline action requests that Claude resolves in a single batch

Claude works through the file from top to bottom, collecting all edits and comments, then applies all proposed changes at once and opens a single diff editor for the author to review.

---

## Author Commits Current Draft

User should `git commit` the current draft files to demarcate the initial draft(s) to be reviewed.

---

## Author Reviews: Modifications and Comments

User reviews the file (e.g., `.tex` or `.m` file). The review takes the form of two types of changes:

1. **Revisions** — direct modifications to the text.
2. **Comments** — inline action requests for Claude, typically starting with `% CLAUDE:`, e.g.,
```latex
\frac{dc}{dt} + 2c(t) = r(t), \qquad c(0) = 0 % CLAUDE: Should we remove the initial conditions?  Let's discuss.
```

---

## Author Initiates Processing of Review

Tell Claude any of:
- *"process my review"*
- *"PMR"*
- *"process FILENAME"* (e.g. `process lesson_ode_intro.m`)

---

## Claude Leads Merge

Claude:
- Commits the current file as the baseline
- Scans the file top to bottom, collecting all direct edits (via `git diff`) and all `% CLAUDE:` comments, in document order
- Lists every item, numbered in document order
- Applies **all** proposed resolutions to the file at once
- Opens a single diff editor showing the full set of changes

Author reviews all hunks in the VSCode diff editor (accept, reject, or edit individual hunks), then:
- Tell Claude: *"resolved"* to commit the accepted result
- Tell Claude: *"skip #N, discuss"* to defer a specific item for chat

---

## Opening the Diff Editor

```bash
git show HEAD:path/to/file.tex > /tmp/file_HEAD.tex
code --diff /tmp/file_HEAD.tex path/to/file.tex
```

- **Left side** — committed baseline (read-only)
- **Right side** — proposed changes (editable)

The `.tex` extension on the temp file is required — without it VSCode cannot identify the file type and shows a binary warning.

---

## Diff Editor Controls

Hover over a changed hunk in the right-hand pane to reveal gutter icons:

| Action | Effect |
|--------|--------|
| Accept Incoming | Keep the right side (proposed change) |
| Accept Current | Keep the left side (baseline) |
| Accept Both | Keep both versions stacked |

Controls are mouse-driven in the gutter (left edge of the line numbers). No default keyboard shortcuts — add them via `keybindings-help` if desired.

---

## Committing After Review

Claude commits the accepted result with a short message. To push at the end of a session:

```bash
git push
```

---

## Reviewing Code on GitHub — `GH:` Tags and Edits

A companion workflow for pull-request review. The same habit — read in the editor, leave notes inline — but the notes end up on the pull request, anchored to the exact file and line.

Two things you can leave behind, freely mixed:

- **A `GH:` tag** — a note in the file's own comment syntax. Becomes an inline review comment.
- **A direct text edit** — rewrite the line the way you think it should read. Becomes a *suggested change*, which the PR author applies with one click.

Review the PR branch locally and drop `GH:` tags inside each file's native comment syntax:

```python
# GH: hardcodes the model name, so this breaks for a second instance
```

```xml
<!-- GH: this header says there's no buoyancy, but the plugin is 30 lines below -->
```

Appended to a line of code, the tag anchors to that line; on its own line, it anchors to the next line below. `GH[3-6]:` anchors to a block.

To suggest wording instead of describing it, just edit the text. Each run of changed lines becomes one suggestion. Put a `GH:` tag in the same place and it becomes the prose above the suggestion, saying why.

Then say `/pr-comments` (or `PGC`). Claude finds the PR for the branch, collects every tag and every edit, maps working-tree line numbers back to the commit, writes a draft, and opens it in VSCode. Nothing is posted until you say `post`. After posting it strips the tags; your edits are stashed rather than discarded, since they are real work and the review now carries them.

Three things worth knowing. Inline anchors only work inside the PR's diff — a tag or edit on an unchanged line of a partly-changed file gets collected into a GENERAL block and posted as an ordinary PR comment instead, and a suggestion that lands there loses its apply button. A suggestion replaces whole lines, so a one-word change re-posts the whole line; in hard-wrapped prose Claude widens the anchor to the paragraph and reflows it, moving no words, and says so in the draft. And the tree should hold nothing but your review — commit or stash unrelated work first, so every hunk Claude finds is something you meant to send.

Full behavior lives in the `pr-comments` skill ([SKILL.md](../skills/pr-comments/SKILL.md)).

---

## Answering a Review on Your Own PR

The reverse direction: a reviewer has commented on your PR and you want to answer each comment. Say `/pr-replies` (or `PRR`) with the PR number. Claude takes the open inline threads one at a time, then the review summaries and general PR comments, skipping any you have already answered on GitHub. A summary is split into its points, and gets one reply that covers those needing an answer. For each, it checks the comment against the source, proposes a reply and, if warranted, a change. It writes the reply to its own file, with the reviewer's comment quoted above a "posted below this line" marker, and opens it in VSCode. Edit it, then say `next`. A change is committed once you approve it, and the reply cites the commit hash. On `post`, Claude pushes the commits and posts each reply: inline on its own thread, or as a PR comment linking to the review for a summary.

Full behavior lives in the `pr-replies` skill ([SKILL.md](../skills/pr-replies/SKILL.md)).

---

## Setup

Import this file from `~/.claude/CLAUDE.md` so it is active in every project:

```markdown
@~/WorkingCopies/claude-workbench/docs/review_workflow.md
```

To use it in one project only, add the same line to that project's `CLAUDE.md`. Claude Code reads the file fresh each session, and asks once per project to approve the import.

---

## Quick Reference

| You say | Claude does |
|---------|-------------|
| "process my review" / "PMR" / "process FILENAME" | Commits baseline, lists all items, applies all proposals at once, opens one diff |
| "resolved" | Commits the accepted result |
| "skip #N, discuss" | Defers item #N for chat |
| "yes" (to a typo/fix) | Applies the fix immediately, no diff needed |
| "/pr-comments" / "PGC" | Collects `GH:` tags and text edits, opens an editable draft; posts inline comments and suggested changes only after you say "post" |
| "post" (to a pr-comments draft) | Posts the review, verifies the anchors, strips the tags, stashes the edits |
| "/pr-replies" / "PRR" | Works through a reviewer's open threads, review summaries and general comments on your PR one at a time: verifies, drafts a reply file, commits agreed changes |
| "next" / "post" (to pr-replies) | Moves to the next item / pushes the fix commits and posts each reply, inline on its thread or as a PR comment for a summary |
