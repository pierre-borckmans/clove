---
name: release
description: Cut a clove release, then open the PR that adds it to the site's release notes. Use when asked to release, ship a version or tag one, or to catch up the Releases page.
---

# Release

A release is a pushed `vX.Y.Z` tag on `main`; `.github/workflows/release.yml` does the rest (RELEASING.md). The site's Releases page reads `site/src/data/releases.json`, which only changes through the notes PR this skill opens. To only catch up the page, start at step 3.

## 1. Pick the commit and version

```sh
git fetch -q --tags origin
last=$(git describe --tags --abbrev=0 origin/main)
git log --oneline "$last"..origin/main
```

Empty log: nothing to release, stop and say so. Otherwise the version is `$last` with the patch bumped, unless the user named one.

Done when the `ci` run on `origin/main`'s head is `success` (`gh run list --branch main --workflow ci --limit 1`). Wait for a running one with `gh run watch <id> --exit-status`. A failed one: stop and report it.

## 2. Tag

```sh
git tag -m vX.Y.Z vX.Y.Z <sha>   # the sha CI passed on
git push origin vX.Y.Z
```

Then wait for the run's `release` job: done when `gh release view vX.Y.Z` succeeds. The sync in step 3 skips unpublished releases.

## 3. Sync the notes

Work in a clone: `clove new notes/vX.Y.Z -b origin/main --json`, then in its `site/`:

```sh
git fetch -q --tags origin
pnpm releases:data
```

The script adds every published release missing from the JSON, with its PRs, and keeps existing entries. Each new entry needs a `title` and `summary`, placed after `published`. Read every PR in the entry (`gh pr view <n> --json title,body`) before writing them.

- **Title**: sentence case, at most about seven words, naming what a user gets: "Choose where a worktree lives", "Faster Cargo builds and a Linux crash fix".
- **Summary**: one or two sentences on what changed for someone using clove, with a number when the PR measured one. Commands, flags and paths go in backticks; the page renders them as code. Plain straight quotes, no PR numbers.
- Lead with CLI, TUI and desktop app changes. Site, CI and docs PRs get no mention unless they are all the release has.
- Read the newest few existing entries and match their voice.

Done when every entry has both fields and these pass in `site/`:

```sh
npx --yes @biomejs/biome@2.6.9 format --write src/data/releases.json
node --test scripts/releases.test.mjs
pnpm lint
```

## 4. Open the PR

Commit `site/src/data/releases.json` as `docs(site): add vX.Y.Z to the release notes`, push, and open the PR with each new title and summary in the body.

## 5. Report

Watch the release run to the end (`gh run watch <id> --exit-status`; the `app` and `cask` jobs wait on Apple's notarization, which can take an hour). Report each failed job, the release URL and the notes PR URL.
