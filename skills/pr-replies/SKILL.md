---
name: pr-replies
description: Answer a reviewer's comments on your own GitHub pull request, one at a time, inline threads first and then review summaries and general PR comments. Verify each comment, propose a reply with or without a code change, commit any change so the reply can cite its hash, and post only after the author says "post", with inline replies on their own threads and summary replies as PR comments that link to the review. Use when the author says "/pr-replies", "PRR", "review response", "respond to the review on PR N", "go through the comments on PR N", or asks to reply to reviewer comments. The reverse direction of pr-comments, which posts the author's own review of someone else's PR.
---

# pr-replies

Work through a reviewer's comments on the author's PR, one item at a time. An item is an inline thread, a review summary (the body submitted with a review) or a general PR comment. Each reply is drafted in its own file the author edits in VSCode. Code changes are committed locally as they are agreed, and each reply that comes with a change cites the commit hash. Nothing reaches GitHub until the author says "post".

## Steps

### 1. Collect the open items

Fetch threads, review summaries and general comments in one GraphQL query, since REST does not expose resolution state:

```bash
gh api graphql -f query='query{viewer{login} repository(owner:"OWNER",name:"REPO"){pullRequest(number:N){
  headRefName
  reviews(first:100){nodes{databaseId url author{login __typename} state submittedAt body}}
  comments(first:100){nodes{databaseId url author{login __typename} createdAt isMinimized body}}
  reviewThreads(first:100){nodes{id isResolved isOutdated path line originalLine
    comments(first:20){nodes{databaseId author{login} body diffHunk}}}}}}}'
```

Number the threads in the order GitHub returns them and keep that numbering for the whole session, so "#5" means the same thread throughout. Skip threads that are resolved or already carry a reply from the author. The author often answers some threads directly on GitHub mid-session, so re-fetch before starting each thread rather than trusting the first list.

Summaries and general comments are numbered separately, S1, S2 and so on in date order, so the thread numbers do not shift. Skip:

- reviews with an empty body; GitHub creates one for every inline reply
- anything by the author, by a bot (`__typename` is `Bot`), or minimized
- anything already answered. GitHub keeps no link between a summary and its answer, so read the author's later PR comments: one that links to the item's `url`, quotes it, or plainly responds to its points counts as an answer. When unsure, ask.

Report the counts in chat: open threads, open summaries and comments, and what was skipped.

### 2. Get onto the PR branch

The fixes are commits on the PR's head branch, so the checkout must be on it and level with the remote. Check before the first edit:

- If the checkout is on another branch, ask before switching. Untracked files carry over; confirm none sits on a path the PR branch tracks.
- If the local branch has diverged from the remote (`git rev-list --left-right --count HEAD...origin/BRANCH`), it is usually a stale copy from before a rebase. `git range-diff -s origin/BRANCH...HEAD` shows whether every local-only commit has an `=` twin on the remote. If so, rename the stale branch to `BRANCH-prerebase-backup` and recreate it with `git switch -c BRANCH --track origin/BRANCH`. Do not `reset --hard`. Report the backup so the author can delete it.
- Fetch again before committing. If the author pushed in the meantime, rebase the local fix commits onto the remote, and update every hash already written into a reply, since rebasing changes them.

### 3. One item at a time

Do the inline threads first, then the summaries and general comments, which often refer back to them.

For each summary or general comment, first split it into its points and list them in chat, each labeled:

- **Action:** needs a fix or an answer
- **Covered:** already raised in an inline thread
- **No reply:** praise or context

If there are no action points, say so and move on without drafting a reply. Otherwise work through the action points with the steps below. A point need not be fixed in this PR: deferring it is a normal outcome, but record it somewhere the reply can name, such as an issue or a plan in the repository.

For each open thread or action point:

1. In chat, show the reviewer's comment and the code it is anchored to.
2. Verify the comment before agreeing or disagreeing with it. Read the source it refers to (upstream code, the library's actual return values, the rest of the file), and run things in the real environment where that is cheap. Look for the same problem elsewhere: a stale name in one place is often stale in three. Say in chat what was checked and what was found.
3. If a change is warranted, make it in the working tree, test what can be tested, and show the diff. Commit only when the author approves it. Say what could not be verified from here, such as anything needing a GUI or a running simulator.
4. Write the reply file and open it with plain `code <file>` (not `code --diff`, whose right pane does not save). For a summary, add each action point's bullet to its one file, and open it once every point is worked through.
5. Wait for "next". Then read the file back and carry any edits forward.

### 4. The reply file

One file per thread, and one per summary or general comment (not one per point), under the session scratchpad: `replies/NN-<pr>-<slug>.md`, or `replies/SN-<pr>-<slug>.md` for a summary. The reviewer's comment goes at the top so the author is sure which thread a reply answers, then a marker, then the reply:

```markdown
<!-- REVIEWER COMMENT (context only, not posted) -->
> #5 of 6 · reviewer-login · path/to/file.py:125
>
> the reviewer's comment, quoted

<!-- ===== REPLY BELOW THIS LINE IS POSTED ===== -->

The reply text.
```

For a summary or general comment, quote it whole above the marker, with its `url` in place of the file and line. The reply opens by linking to what it answers, since it is posted as a separate PR comment, and then takes the action points in order:

```markdown
<!-- REVIEWER COMMENT (context only, not posted) -->
> S1 of 2 · reviewer-login · https://github.com/OWNER/REPO/pull/N#pullrequestreview-ID
>
> the whole summary, quoted

<!-- ===== REPLY BELOW THIS LINE IS POSTED ===== -->

On [your review](https://github.com/OWNER/REPO/pull/N#pullrequestreview-ID):

- **First point:** what was done, with the commit hash.
- **Second point:** deferred, and where it is recorded.
```

Only the text below the marker is posted. When the reply comes with a change, it names the commit hash. Until the commit exists, write `COMMIT_HASH` and fill it in after committing.

Draft in the author's collegial voice: credit the catch, give the reason briefly, and say what changed. When the author rewrites a draft, keep their words and their position and fix only grammar and typos. The posted reply is theirs, not a better version of it.

### 5. Post

On "post":

1. Re-read every reply file and extract the text below the marker. Fetch the items again; if one has a new reply, show it to the author before posting on that item.
2. Push the fix commits to the PR branch first, so each cited hash resolves on GitHub.
3. Post each reply inline on its own thread, never gathered into one PR comment:

   ```bash
   gh api repos/OWNER/REPO/pulls/N/comments/FIRST_COMMENT_ID/replies -F body=@reply.body
   ```

   `FIRST_COMMENT_ID` is the `databaseId` of the thread's first comment.
4. After the inline replies, post each summary reply as a PR comment, one per item:

   ```bash
   gh api repos/OWNER/REPO/issues/N/comments -F body=@reply.body
   ```
5. Report each posted reply's URL. Do not resolve threads; the reviewer does that.
