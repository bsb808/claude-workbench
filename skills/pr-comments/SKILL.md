---
name: pr-comments
description: Turn a local review into one GitHub PR review — `GH:` tagged notes become inline comments, and direct text edits become committable suggested changes, each anchored to the exact file and line. Use when the author says "/pr-comments", "PGC", "post my GH comments", "post my inline comments", "post my edits as suggestions", or asks to push locally-tagged or locally-edited review notes to a pull request. Always opens an editable draft for approval before anything is posted.
---

# pr-comments

Turn a local review into one GitHub PR review, anchored to the exact files and lines.

The author reviews the PR branch in their editor and leaves two kinds of input, freely mixed:

- **`GH:` tags** — a note in the file's own comment syntax. Becomes an inline review comment.
- **Direct text edits** — the author rewrites the line the way they think it should read. Becomes a suggested change, which the PR author applies with one click.

Nothing reaches GitHub until the author approves an editable draft.

## The two inputs

### Tags become comments

A `GH:` token inside the file's own native comment syntax. The tag never changes shape across languages — only the comment characters around it do.

```
<!-- GH: this header contradicts the buoyancy plugin below -->     SDF / XML / xacro / HTML
# GH: hardcodes the model name, breaks multi-instance              Python / YAML / CMake / shell
// GH: off-by-one on the last segment                              C / C++ / JS
% GH: should this cite Fossen instead?                             LaTeX
```

Two placements, with different anchors:

- Appended to a line of code — anchors to that line.
- On its own line — anchors to the next non-blank, non-tag line below it.

Explicit range, when the note is about a block: `GH[3-6]:` anchors to lines 3–6. The range is always in the file's own numbering as the author sees it.

A tag body runs to the end of the comment. For multi-line notes, either continue inside the same comment block or use several consecutive tag lines, which merge into one comment body.

### Edits become suggestions

The author changes the text in place. Each contiguous run of changed lines becomes one suggestion, anchored to the lines it replaces:

````
```suggestion
The first run creates a config file in your home directory and starts
```
````

GitHub renders that as a diff with a "Commit suggestion" button. The rules that follow from that mechanism:

- A suggestion replaces **whole lines**. A one-word change still emits the entire line, with its exact original indentation.
- The anchor range must lie **entirely inside the PR's diff**. A suggestion that cannot anchor inline cannot be a suggestion at all — see step 4.
- An empty ```suggestion block deletes the anchored lines. That is how a pure deletion is expressed.
- A pure insertion has no lines to replace, so the anchor widens backwards by one line and that line is repeated at the top of the suggestion body.

An edit and a tag can sit in the same hunk: the tag becomes the prose above the suggestion, saying why. Tag text is never included in suggestion content.

## Steps

### 1. Find the PR

Infer from the current branch: `gh pr view --json number,headRepository,baseRefName,author`. If the branch has no PR, or several match, ask which one rather than guessing.

Record `owner/repo`, the PR number, and the PR author's login. Get the head SHA — step 3 needs it — with `gh api repos/<owner>/<repo>/pulls/<n> --jq .head.sha`. Do not ask `gh pr view` for `headRefOid`; that field is not in every `gh` build and the command fails outright.

### 2. Collect tags and edits

Tags: `git grep -n 'GH:'` — not plain `grep -r`, which also walks untracked scratch files and gitignored build output and will collect tags the author never meant to post.

Two sources of false positives to drop before going further:

- Documentation that describes this convention. Any file explaining `GH:` tags contains literal examples — this skill's own `SKILL.md` is one. Skip tags inside fenced code blocks, and skip files that document the convention outright.
- Real code that happens to contain the string, e.g. a `GH:` prefix in log output or a URL. A tag only counts when `GH:` opens the comment body, immediately after the comment characters.

Edits: `git status --short` for the modified files, then per file

```bash
git diff --no-ext-diff --no-color -U0 -- <path>
```

`-U0` is required: it keeps each edit its own hunk, so one edit becomes one suggestion. Never pass `-w` or `-b`, which hide whitespace-only changes the suggestion must carry.

If both sets are empty, say so and stop — do not proceed to an empty draft.

Strip the surrounding comment syntax from tag bodies. Keep the author's wording verbatim — this posts under their name. Fix nothing beyond obvious trailing whitespace, and never rewrite their phrasing.

### 3. Map to HEAD lines and classify each hunk

This step is mandatory and silently wrong if skipped.

First confirm the local checkout is the commit GitHub will anchor against: `git rev-parse HEAD` must equal the head SHA from step 1. If they differ the branch moved — someone pushed, or the local branch is behind — and every line number computed below maps to the wrong commit. Stop and tell the author to pull (or check out the PR head with `gh pr checkout <n>`) before continuing. This failure is invisible in the draft: the anchors look plausible and land on unrelated code.

Then read the line numbers straight out of the hunk headers rather than counting shifts by hand. For a hunk `@@ -a,b +c,d @@` (an omitted `,b` or `,d` means 1):

- HEAD lines replaced: `a` through `a+b-1`. When `b == 0` this is an insertion point *after* HEAD line `a`.
- Working-tree replacement: lines `c` through `c+d-1`.

Classify the hunk by stripping any `GH:` tag from each added line and comparing what is left with the removed lines:

- **Stripped added lines equal the removed lines** → the hunk is tags only. Emit comments, anchored by the tag placement rules. Whole-line tag insertions (`b == 0`) anchor to the next non-blank, non-tag line below.
- **They differ** → the hunk is a content edit. Emit a suggestion whose body is the stripped added lines, in order. Any tag bodies found in the same hunk become the prose above it.

That comparison is what keeps tag text out of suggestion content. Never build a suggestion body from raw working-tree lines.

Then verify each anchor against the commit — the content at the computed HEAD lines must be what the author meant to replace:

```bash
git show HEAD:<path> | sed -n '<start>,<end>p'
```

For a suggestion, that output must equal the hunk's removed lines exactly. If it does not, the map is wrong; stop rather than posting.

#### Widening a suggestion

Two cases where the raw hunk is not the right anchor:

- **Pure insertion** (`b == 0`): there is nothing to replace. Anchor to HEAD line `a` and begin the suggestion body with that line unchanged, then the inserted lines.
- **Hard-wrapped prose**: a short edit inside a wrapped paragraph leaves the paragraph ragged, because the hunk covers only the line the author touched. Widen the anchor to the whole paragraph and reflow it to the file's existing width.

Reflowing may move words between lines. It must not change, add or remove a single word — that is still the author's text. Say in the draft that the block was reflowed, and show the full body so they can see it before it goes out.

### 4. Sort inline from general

Inline anchors only work inside the PR's diff. An anchor on an unchanged line of a partly-changed file returns 422.

Check each file's hunks:

```bash
gh api repos/<owner>/<repo>/pulls/<n>/files --paginate \
  --jq '.[] | select(.filename=="<path>") | .patch'
```

Files added by the PR have every line in the diff. For modified files, only lines inside a hunk qualify, and a multi-line anchor must be inside a single hunk end to end.

Anything that fails goes into a GENERAL block, posted as one ordinary PR comment quoting the file and line. A suggestion that lands there loses its apply button — quote it as a fenced `diff` block instead of a `suggestion` block, and say plainly in the draft that it is not applicable in one click and why.

### 5. Write the draft and open it

Write to the session scratchpad as `pr-comments-draft.md`:

````
<!-- Edit freely, then tell Claude "post". Delete a whole @@ block to drop that comment. -->

repo: OWNER/REPO
pr: 12
event: COMMENT

@@ docs/getting-started.md:8-10
```suggestion
The first run creates a config file in your home directory and starts
the server on port 8080. Later runs reuse that file, so edit it to
change the port.
```

@@ config/defaults.yaml:7
Body markdown. May span lines and contain headings or code fences.

@@ GENERAL
Notes that could not be anchored inline, and why.
````

`@@` at column 0 delimits blocks; a body needing a literal `@@` line indents it. A block may hold prose, a suggestion, or prose followed by a suggestion.

If suggestion content itself contains a triple backtick, fence the suggestion with four backticks so the block does not close early. Check this before writing the draft — Markdown files and anything embedding shell examples routinely trip it.

`event` is `COMMENT`, `APPROVE` or `REQUEST_CHANGES` — default to `COMMENT`, and never upgrade it without the author saying so. Suggestions do not imply `REQUEST_CHANGES`; a suggestion posts perfectly well on a `COMMENT` review. GitHub rejects `APPROVE` and `REQUEST_CHANGES` on the author's own PR with a 422, so when the PR author from step 1 is the current user, `COMMENT` is the only valid event — say so rather than letting the post fail.

Open it: `code <path-to-draft>`.

Then stop and wait. Do not post in the same turn as writing the draft. Say plainly that nothing has been sent yet.

### 6. Post

On "post" / "ready" / equivalent, re-read the draft from disk — the author has almost certainly edited it — and build the review payload:

```json
{
  "event": "COMMENT",
  "body": "<short framing, or omit>",
  "comments": [
    {"path": "...", "line": 7, "side": "RIGHT", "body": "..."},
    {"path": "...", "start_line": 3, "start_side": "RIGHT", "line": 6, "side": "RIGHT", "body": "..."}
  ]
}
```

A suggestion is an ordinary comment whose body carries the fenced block; there is no separate API for it. Build the payload with a JSON writer, never by string-pasting — suggestion bodies contain newlines, backticks and quotes that must survive as JSON.

Post it as one review carrying every inline comment, not one call per comment:

```bash
gh api --method POST repos/<owner>/<repo>/pulls/<n>/reviews --input "$(pwd)/review.json"
```

Both explicit parts matter. Without `--method POST`, `gh api` issues a GET and dies with `unexpected end of JSON input` — a confusing error that looks like a malformed payload when nothing was sent at all. And `--input` wants a path it can resolve, so pass an absolute one.

If a post fails for any reason, check whether it partly landed before retrying — `gh api .../pulls/<n>/reviews` and `.../comments` — so a retry cannot double-post.

Post any GENERAL block separately with `gh pr comment`.

If the API rejects an anchor, do not retry blindly — re-check that line against the diff hunks and move it to GENERAL if it genuinely is not in the diff.

### 7. Verify, then clean up

Confirm each comment landed where intended:

```bash
gh api repos/<owner>/<repo>/pulls/<n>/comments --paginate \
  --jq '.[] | select(.user.login=="<author>") | "\(.path):\(.start_line // .line)-\(.line)  \(.html_url)"'
```

Only after that, clean the working tree.

Tags are throwaway — remove them without asking. Appended tags: strip the tag, keep the code and its original trailing whitespace. Whole-line tags: delete the line.

Edits are not throwaway. They are authored prose that now lives in the review, and discarding them is irreversible locally. Do not revert them silently. Default to stashing, which clears the tree and keeps the work recoverable:

```bash
git stash push -m "pr-comments: suggestions posted to PR <n>" -- <paths>
```

Offer the two alternatives plainly: discard with `git checkout --`, or keep the edits and leave the tree dirty. Let the author choose.

Then `git status --short` to show where the tree ended up, and `git grep -n 'GH:'` to prove no tags survive.

Report the review URL and one line per comment showing where it anchored.

## Rules

Never post without showing the draft first, even when the author seems to be asking for a single obvious comment. The draft step is the point of the workflow.

Never edit the author's wording. These post under their GitHub account. Reflowing a hard-wrapped block is the one permitted transformation, it moves no words, and it is always disclosed in the draft.

Never let tag text reach a suggestion body. The classification in step 3 is what prevents it; if a hunk is ambiguous, ask rather than guess — a leaked tag becomes a one-click commit into someone else's branch.

Never touch tags or edits in files the author did not intend for this PR — if one sits in a file outside the PR, surface it in GENERAL and say so rather than dropping it silently.

Watch for `@`-mentions in tag bodies. A handle that resolves to a real but unrelated GitHub user sends them a notification that cannot be recalled. Verify with `gh api users/<handle>` and flag anything that looks unintended before posting.
