# claude-workbench

My working Claude Code setup: my skills, a mod and a review workflow. Take whatever is useful. It is built around my own habits (VSCode, GitHub, mostly Linux), so expect to change things, and I don't promise support.

**Start with these:**

- [**Review workflow**](#review-workflow): edit a draft in place, leave `% CLAUDE:` notes, and settle everything in one diff.
- [**pr-comments**](#pr-comments) and [**pr-replies**](#pr-replies): the two sides of a GitHub code review, done from the editor.
- [**usage-meter**](#usage-meter): plan limits and context as bars under the prompt.

| | What it does |
|---|---|
| **Docs** | |
| [Review workflow](#review-workflow) | Refine a document with Claude through git diffs |
| **Skills** | |
| [pr-comments](#pr-comments) | Turn notes and edits in your checkout into one GitHub review |
| [pr-replies](#pr-replies) | Answer a reviewer's comments on your PR, one at a time |
| [session-status](#session-status) | List every Claude Code session on the machine |
| [notifications](#notifications) | Choose when Claude Code pings you |
| [direct-edit](#direct-edit) | Let background jobs edit a checkout without a worktree |
| **Mod** | |
| [usage-meter](#usage-meter) | Show limits and context under the prompt |

The examples below use made-up projects and numbers.

---

## Docs

### Review workflow

[docs/review_workflow.md](docs/review_workflow.md)

**Problem:** describing edits to a document in chat is slower than making them, and it is hard to see everything Claude changed.

Commit the draft, then edit the file directly and leave notes where you want help:

```latex
The controller is stable for all gains. % CLAUDE: Is this true? Check against eq. 4.
```

Say `PMR` ("process my review"). Claude lists every edit and note in order, applies a proposal for each one, and opens a single diff in VSCode. You accept, reject or change each hunk, then say `resolved` to commit.

**Why it works this way:** git already records exactly what I changed, so my edits are the instructions. One diff at the end takes less attention than a question for every item.

**Specific to me:** the `%` comment character (LaTeX and MATLAB) and VSCode as the diff editor.

---

## Skills

### pr-comments

[skills/pr-comments](skills/pr-comments/SKILL.md) · `/pr-comments` or `PGC`

**Problem:** I read code in my editor, but review comments have to be placed line by line in the browser.

Check out the PR branch and mark it up. A `GH:` tag becomes an inline comment, and a direct edit becomes a suggested change the author can apply with one click:

```python
retries = 3  # GH: is this enough on a slow connection?
```

Claude works out the file and line for each one and opens a draft to edit:

````text
repo: OWNER/REPO
pr: 12
event: COMMENT

@@ client/upload.py:41
is this enough on a slow connection?

@@ docs/getting-started.md:8
```suggestion
The first run creates a config file in your home directory.
```
````

Nothing is sent until you say `post`.

**Why it works this way:** the comments go out under my name, so I always see the draft, and Claude never rewrites my wording. After posting, tags are removed but edits are stashed, because they are real work.

**Specific to me:** the draft opens with `code`. Needs the GitHub CLI, `gh`.

### pr-replies

[skills/pr-replies](skills/pr-replies/SKILL.md) · `/pr-replies` or `PRR`

**Problem:** answering a long review means checking each comment, fixing some of them, and remembering which commit fixed what.

Claude takes one comment at a time. It checks the comment against the source, proposes a reply and, if needed, a change, then opens a reply file:

```markdown
<!-- REVIEWER COMMENT (context only, not posted) -->
> #2 of 5 · reviewer · client/upload.py:41
>
> is this enough on a slow connection?

<!-- ===== REPLY BELOW THIS LINE IS POSTED ===== -->

Good catch. It gave up after about 3 seconds. Now it backs off for up to a minute (4f2a91c).
```

Edit it and say `next`. On `post`, Claude pushes the commits first, so every hash resolves, and then posts each reply on its own thread.

**Why it works this way:** a reviewer can be wrong, so each comment is verified before anyone agrees with it. Threads are left for the reviewer to resolve.

**Specific to me:** replies open with `code`. Needs `gh`.

### session-status

[skills/session-status](skills/session-status/SKILL.md) · `/session-status`

**Problem:** with sessions in terminals, VSCode and the background, I lose track of which are working and which are waiting for me.

```text
WHERE         KIND         STATE    AGE  IDE  NAME                     DIR           ID
bg            background   working  12m  -    fix flaky upload test    ~/src/webapp  a1b2c3d4
term:vscode   interactive  busy     40m  -    edit meeting notes       ~/notes       1a2b3c4d
bg            background   done     3h   -    draft release notes      ~/src/webapp  9f8e7d6c
term:ghostty  interactive  idle     26h  -    plan database migration  ~/src/api     5e4d3c2b

4 running (2 bg, 2 term); 1 finished background: update dependencies [77aa88bb]
```

Claude adds a few lines on what needs attention.

**Why it works this way:** it wraps `claude agents` and adds where each session lives. It also shows sessions whose conversation moved to the background while the old process kept running, which `claude agents` hides.

**Specific to me:** Linux only. It also reads some internal Claude Code files, so an update could break parts of it.

### notifications

[skills/notifications](skills/notifications/SKILL.md) · `/notifications`

**Problem:** I want a ping when Claude has been waiting for me, and silence when I'm sitting right there.

| Mode | Pings |
|---|---|
| `off` | never |
| `turn-end` | after every reply |
| `away` | when a permission prompt or a finished reply has been waiting |
| `both` | both of the above |

**Why it works this way:** it installs ordinary hooks with a script instead of having Claude edit settings by hand. The script changes only the `hooks` key, keeps a backup, and leaves hooks you wrote yourself alone. [reference.md](skills/notifications/reference.md) covers how notifications work and why a hook that looks right can do nothing.

**Specific to me:** the choice of sounds. Works on Linux and macOS.

### direct-edit

[skills/direct-edit](skills/direct-edit/SKILL.md) · `/direct-edit`

**Problem:** background jobs won't edit your checkout; they move to a git worktree first. That's right for parallel coding, but not for notes and documents I review in place.

```text
$ python3 isolation.py off ~/notes
/home/me/notes: bgIsolation=none  [git-ignored]
Takes effect in sessions started after this change; restart running ones.
```

**Why it works this way:** it sets one key in `.claude/settings.local.json`, so the choice applies to one folder and is never committed. The script warns you if git is not ignoring that file.

**Specific to me:** it also has Claude save a note in the project's memory to work on `main`.

---

## Mod

### usage-meter

[mods/usage-meter](mods/usage-meter/README.md)

**Problem:** `/usage` and `/context` tell you where you stand, but only when you think to ask.

![Five lines under the prompt: model, folder and git state, then bars for the 5-hour limit, the weekly limit and the context, and a key to what fills the context](images/usage-meter.png)

Solid is what you have used. Shaded is where you are heading by the reset at your average pace. The context bar shows what fills it, and `cache cold` warns that the next message will cost more.

**Why it works this way:** the forecast matters more than the percentage. 50% used is fine the day before a reset and a problem the day after one.

**This one is code, not instructions.** A mod runs inside Claude Code with your permissions. To see what it does before loading it, run `claude plugin validate mods/usage-meter`. It runs `git status` and makes no network or model calls.

**Specific to me:** which rows show, and in what order. Both are options in `/config`.

---

## My setup

On a new machine:

```bash
git clone https://github.com/bsb808/claude-workbench.git ~/WorkingCopies/claude-workbench

# Skills
mkdir -p ~/.claude/skills
for s in pr-comments pr-replies session-status notifications direct-edit; do
  ln -sfn ~/WorkingCopies/claude-workbench/skills/$s ~/.claude/skills/$s
done

# Mod: Claude Code loads these from ~/.claude/skills too
ln -sfn ~/WorkingCopies/claude-workbench/mods/usage-meter ~/.claude/skills/usage-meter

# Review workflow, in every project
echo '@~/WorkingCopies/claude-workbench/docs/review_workflow.md' >> ~/.claude/CLAUDE.md
```

The links mean that an edit in this repo takes effect in every project.

## License

[MIT](LICENSE)
