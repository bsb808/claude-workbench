---
name: review-workflow
description: Process the author's review of a draft in one pass. Direct edits and inline `% CLAUDE:` notes are collected in document order, resolved together, and shown in a single VSCode diff. Use when the author says "/review-workflow", "PMR", "process my review", "process FILENAME" (e.g. "process lesson_ode_intro.m"), or asks to resolve the CLAUDE comments in a file. Also covers the follow-ups "resolved" and "skip #N, discuss".
---

# review-workflow

The author reviews a committed draft (`.tex`, `.m`, `.md` and so on) by editing it directly. They leave two kinds of input, freely mixed:

- **Direct edits** to the text. Review them and propose improvements.
- **`CLAUDE:` notes** in the file's own comment syntax, asking for something:

  ```latex
  \frac{dc}{dt} + 2c(t) = r(t), \qquad c(0) = 0 % CLAUDE: Should we remove the initial conditions?  Let's discuss.
  ```

Resolve everything in one top-to-bottom pass and show one diff. Do not stop after each item.

## Steps

### 1. Collect

If the author named a file, use it. Otherwise use the modified files from `git status --short`; if it is unclear which are part of the review, ask.

Read the author's edits **before** committing anything, since the commit empties this diff:

```bash
git diff HEAD -- path/to/file.tex
```

Find the notes with `grep -n 'CLAUDE:' path/to/file.tex`. A note may have been committed earlier, so search the file, not just the diff.

If there are no edits and no notes, say so and stop.

### 2. Commit the baseline

Commit the file as the author left it, notes included, with a short message. Commit only the files under review. The baseline is the left side of the diff, and it keeps the author's version recoverable.

### 3. List every item

Number the edits and notes together, in document order, one line each: what the author changed or asked, and what you propose. The numbers stay fixed for the whole review.

### 4. Apply all the proposals

Edit the file once for the whole set:

- For an edit, keep the author's meaning and position. Fix errors and improve wording only where it helps. Leave a good edit alone and say so.
- For a note, make the change it asks for and delete the note.
- For a note that asks a question or says to discuss, answer it in chat. Make a change only if the answer clearly calls for one; otherwise leave the note in place.

Do not commit this.

### 5. Open one diff

```bash
tmp=$(mktemp -d)
git show HEAD:path/to/file.tex > "$tmp/file_HEAD.tex"
code --diff "$tmp/file_HEAD.tex" path/to/file.tex
```

Put the temporary file outside the project, as above or in the session's scratch folder, so it never shows up in `git status`. Keep the original extension on the temporary file, or VSCode cannot identify the type and shows a binary warning. The left side is the baseline; the right side is the working file, which the author can edit.

Then stop and wait.

## What the author says next

| Author | Do this |
|---|---|
| "resolved" | Re-read the file, since the author may have changed or rejected hunks. Commit the result with a short message. Say if any `CLAUDE:` notes remain |
| "skip #N, discuss" | Put item N back to its baseline text, and talk it through in chat |
| "yes" to a typo or small fix | Apply it straight away; no new diff needed |

Push only when asked.

If the author asks how to use the diff editor, see [diff-editor.md](diff-editor.md).
