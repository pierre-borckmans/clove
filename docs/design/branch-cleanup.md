# Branch cleanup

[← README](../../README.md)

Clones clean up after themselves: `clove prune` and auto-prune remove one once its PR is merged. Everything else in a repo piles up. Local branches whose worktree is long gone, the scaffolding branches agents hang their worktrees on, slices an agent cut and then folded into another PR, plain worktrees another tool made. Branch cleanup finds the ones whose work is already in the base and lets you delete them.

The question it answers is the one that matters before deleting, and only branches where the answer is yes are listed: **is this branch's change already in the base?** Not "is its PR merged", and not "is it an ancestor of the base". The first needs GitHub and a PR. The second fails on every squash merge, which is how most repos merge.

```
clove prune --branches                  # list, then delete the exact ones after asking
clove prune --branches --likely --empty # also the likely and empty ones
clove prune --branches feat-x feat-y    # only these
clove prune --branches --json
```

The core API is `absorbed::judge` (`crates/clove-core/src/absorbed.rs`) for the content check, and `Clove::branch_checks`, `branch_checks_cached` and `remove_branches` (`crates/clove-core/src/branches.rs`). The TUI's cleanup view and the app's Cleanup tab show the same list.

## Scope

Repos clove manages. In each, two kinds of things:

- **Local branches no worktree has checked out.** Not the base's own branch, nor any branch the main checkout, a clone, the golden image or a plain worktree holds.
- **Plain git worktrees** (another tool's, or `git worktree add`). These were already in `clove prune` on a merged PR's proof. The content check is now a second proof, so one with no PR, or a closed one, can go too.

Clones are out of scope. Their PR-based prune and auto-prune stay as they are.

## The content check

`judge(root, base, tip)` compares `tip` with `base` from the commit where they diverged (`mb = merge-base base tip`). The proofs run from strictest to loosest, and the first that holds decides:

1. **No commits of its own.** `tip` is `mb`. Grade **empty**: nothing to lose, but it may be fresh work, so it's judged by age, not deleted by default.
2. **Merging changes nothing.** `git merge-tree --write-tree base tip` returns the base's own tree. Grade **exact**. This catches a fresh squash merge without reading any history.
3. **The base has every file the branch changed, as the branch left it.** For each path in `git diff --raw mb tip`, the tip's blob (or its deletion) appears as a post-image in `git log --raw mb..base -- <paths>`. Grade **exact**. This catches a squash whose lines the base rewrote later, which makes step 2 conflict. One `git log` per branch, no patches read.
4. **Every changed line shows up in the base's changes since `mb`.** For the files step 3 didn't settle, each of the branch's hunks (`git diff -U0`) must have all its added lines among the lines the base's patches added to that file (`git log -p -U0 mb..base`), and all its removed lines among the ones they removed. Grade **likely**. This catches a squash that landed together with other work in the same file, so no base version equals the branch's.
5. Otherwise grade **partial**, with the **residual**: the hunks step 4 couldn't find, summed per file as `+added −removed`. That is the branch's real change against the base, and what deleting it would lose. Partial branches aren't cleanup candidates: listings leave them out, and deleting one by name is refused.

Rules that keep step 4 honest:

- A hunk counts only if at least one of its lines has 6 letters or digits or more. A hunk of `}` or `end` proves nothing on its own.
- Lines are compared trimmed, so reindenting doesn't hide a match. Blank lines are skipped.
- A binary file, or a file whose history patch is over 64 MiB, isn't read: it stays in the residual, marked unread.

### Uncommitted edits

A worktree's edits are judged the same way, through a commit that holds them. `absorbed::snapshot` copies the worktree's index to a temporary file (so git's stat cache spares unchanged files), runs `git add -A` against it with `GIT_INDEX_FILE`, writes the tree, and makes a commit on top of HEAD with `commit-tree`. The worktree's own index and files are never touched. The snapshot judged exact or empty means the base already has the edits. The worktree is still kept for review, with a reason saying so: edits can change between the check and the removal, and nothing re-judges them at that moment.

### Measured on a real repo

On a monorepo merging about 200 PRs a day, each check ran against PR heads fetched as if they were stale local branches:

| set | count | merge no-op (2) | files in history (3) | lines in history (4) | partial |
|---|---|---|---|---|---|
| merged, last 2 days | 60 | 48 | 10 | 2 | 0 |
| merged, about a week ago | 51 | 19 | 28 | 4 | 0 |
| merged, about four weeks ago | 50 | 8 | 37 | 5 | 0 |
| open PRs | 40 | 0 | 0 | 0 | 40 |
| closed without merging | 7 | 0 | 0 | 0 | 7 |

No merged branch came out partial, and no unmerged one came out anything else. Step 2 settles fewer branches as they age, because the base rewrites their lines; step 3 takes over. The median check took under 0.1s. The slowest took 4.2s, almost all of it reading patches in step 4.

## Grades, and what each lets you do

| grade | cleanup | `--branches` |
|---|---|---|
| exact | ticked | deleted after asking |
| likely | shown with its proof, unticked | with `--likely` |
| empty | unticked, with its age | with `--empty` |
| partial | not shown | refused, even by name |

Cleanup only shows what can be removed safely. Whether to throw away work the base lacks is a call to make with `git branch -D`, not a cleanup suggestion. Nothing deletes on its own: the service keeps the list current, and you pick.

## Cost

- **Cache.** `~/.clove/repos/<id>/branches.json` keeps each branch's verdict with the tip and base commits it judged. A verdict is reused while the tip is unchanged and either the base is unchanged too or the grade can't change as the base moves on: exact, likely and empty only get truer. Partial ones are judged again when the base moves. The file is only rewritten when a verdict changes, because the app lists cleanup again on every state change it sees.
- **Background.** The service's refresh agent runs `branch_checks_background` on each tick, after its fetch, at background priority. It judges a partial branch again at most once an hour, even when the base moves more often: a large one reads megabytes of patches each time, and its work rarely lands between two ticks. Opening cleanup judges fresh and shows the cached list meanwhile; `clove prune --branches` judges fresh.
- **Parallel.** Four branches at a time.

## Deleting

`remove_branches(names)` judges each branch again from scratch, never from the cache, and refuses a partial one. It deletes with `git update-ref -d refs/heads/<b> <tip>`, so if the branch moved since the check, git refuses. Each deletion lands in `clove log` with its grade, proof, and the `git branch <b> <commit>` that brings it back. git keeps unreachable commits for at least two weeks (`gc.pruneExpire`), and the content is in the base anyway.

## Not done

- Remote branches. Deleting `origin/x` is a push; out of scope.
- Repos clove doesn't manage.
- Clones without a PR. A clone could go on the content proof too, but auto-prune would then delete clones without one, which needs its own decision.
