# What clove does on its own, and when

[← README](../README.md)

Some of clove's work happens without a command: a background service fetches, rebuilds golden images, watches pull requests, removes merged clones and empties the trash. This page lists every one of those timers, the rule that times it, and what decides it: a setting you can change, or a value built into clove that nothing changes.

To see them with your own settings, and when each last ran and runs next:

```
clove schedule              # this repo: how the timers chain, then a timeline around now
clove schedule --all-repos
clove schedule --json
```

The terminal UI has the same view (`w`), and so does the desktop app (**Tools → Schedule**).

```text
How it works

  After a PR merges · a merged, clean clone goes to the trash on its own, then for good
    1 the PR watcher asks GitHub about every clone's PR  ⏱ every 1m  1m fixed
    2 a clone counts as done when its PR merged, its tip is what merged, and it has no uncommitted changes
    3 it waits until git has been quiet in the clone: creating it, a commit, a checkout or staging restart the clock  ⏱ 1h quiet  prune.auto=on  1h fixed
    4 it moves the clone to the trash; `clove restore` brings it back
    5 the service deletes it for good, sooner if the disk runs low  ⏱ 1d later  trash.keep=1d  trash.min_free=10%, up to 50G


When
                      1d      1h    5m   now  5m    1h       1d
mono
  Fetch the base      ················●───┼──◆·················  fetched 2m ago · next in 2m
  Golden image        ············●───────┼───────────────────◆  built 16m ago · next in 23h43m
  Auto-prune          ··········●─────────┼────────◆···········  last git activity 35m ago · next in 24m
  Trash               ··········●─────────┼───────────────────◆  removed 33m ago · next in 23h26m

● last time  ◆ next time  ! due now   axis: log scale, 1d each way

What you can change
    fetch_interval                 5m              clove config set fetch_interval <value>
    prune.auto                     on              clove config set prune.auto <value>
    trash.keep                     1d              clove config set trash.keep <value>
    clove service install --every  5m              rerun `clove service install --every <every>`
Built into clove
    PR watcher interval            1m
    auto-prune quiet time          1h
```

Each step and timer names what decides it. `key=value` is a setting with its value now: change it with `clove config set`, or in the app, where each one links to its row in **Settings**. `clove service install --every` is set for the whole machine when you install the service. A value marked `fixed` is built into clove, and no setting changes it.

The axis is logarithmic, so a minute and a day fit on one line: the marks are 5 minutes, 1 hour and 1 day either side of now. A `!` on now means the time has come and the thing is waiting for whatever runs it, usually the service's next tick.

## The background service

`clove service install` sets up three agents (launchd on macOS, systemd user units on Linux). Everything below that says "the service" needs them; `clove schedule` says when they aren't installed.

| Agent | Runs | What it does |
|---|---|---|
| Mount | at login | mounts every clone again after a restart, except clones idle past `mount.idle_after` |
| Refresh | when a fetch writes any repo's `FETCH_HEAD`, and every 4h (`clove service install --every 30m`, 5m at least) | fetches each base when due, judges branches, rebuilds stale golden images, refills spare clones |
| PR watcher | every 60s | asks GitHub about each clone's PR, empties expired trash, auto-prunes merged clones, unmounts idle clones |

The refresh agent's two triggers work together. Any fetch, yours or clove's, wakes it at once; the timer catches repos nobody fetches in.

## Making a clone

```text
clove new ──▶ fetch the base? ──▶ copy the golden image ──▶ rerun changed steps
              only if the last         about a second          steps whose watched
              fetch is older than                              files changed since
              fetch_interval (5m)                              the image was built
```

`fetch_interval` keeps back-to-back `clove new` from paying a fetch each. The refresh agent fetches on the same rule, so with the service installed and `--every` at or under `fetch_interval`, `clove new` rarely fetches at all.

## Keeping the golden image fresh

```text
refresh agent wakes ──▶ fetch if due ──▶ stale? ──────────────────────▶ rebuild in the background
on fetch, every 4h      fetch_interval   1d old           (max_age)      only changed steps rerun,
                                         3+ commits behind (max_behind)  then the spare is refilled
                                         a step's watched files changed
```

A stale image still works: clones made from it rerun the steps whose inputs changed. Freshness only decides how much a new clone reruns. Rebuilds run at background priority. [Freshness](freshness.md) covers the rules in full.

## After a PR merges

```text
PR merged ──▶ PR watcher sees it ──▶ clean, tip = what merged? ──▶ quiet for 1h ──▶ trash ──▶ deleted
              within 1m (every 60s)   uncommitted changes keep it   creation, commits,  restore   1d later
                                                                    checkouts, staging  works     (trash.keep)
                                                                    restart the clock
```

Only with `prune.auto = true` (off by default); without it, `clove prune` removes merged clones when you run it, with no wait. The hour of quiet isn't configurable yet. A clone something holds open (a shell, an editor) goes as soon as it's free. The trash goes sooner than `trash.keep` when the disk holding clones has less free space than `trash.min_free`. See [Cleaning up](cleanup.md).

## Idle clones

```text
PR watcher looks ──▶ nothing runs in it, no git activity ──▶ unmounted, ──▶ stays unmounted ──▶ clove path, cd, run
every 60s            and no write to its files for           files kept      at login           or the app mounts
                     mount.idle_after                        (clove log)                        it again
```

Only with `mount.idle_after` set (`0`, the default, keeps every clone mounted), and on macOS, where each clone is a disk image of its own. A process in the clone (a shell, an editor's terminal, a dev server, an agent) keeps it mounted; git's fsmonitor doesn't, since clove stops it anyway. The quiet time runs from the newest of git's activity (what auto-prune waits on) and the last write to the clone's disk image file, which any edit or build moves. Mounting it, by hand or by using it, starts the clock again. See [limits](limits.md) for why it exists and what a shell left in an unmounted clone sees.

## Old branches

The refresh agent judges local branches outside clones on each run. A verdict stands while the branch doesn't move; a branch holding work the base lacks is judged again at most hourly. Cleanup lists the ones whose change is already in the base, and deletes only the ones you pick. See [Branch cleanup](design/branch-cleanup.md).

## Every timing, in one table

### Settings you can change

| What | Default | Setting |
|---|---|---|
| Base fetch, at most once per | 5m | `fetch_interval` (`fetch` turns it off) |
| Refresh agent's timer | 4h | `clove service install --every` |
| Golden image stale after | 1d | `refresh.max_age` |
| Golden image stale past | 100 commits behind | `refresh.max_behind` |
| Background rebuilds of a stale image | on | `refresh.auto` |
| Auto-prune of merged clones | off | `prune.auto` |
| Unmount clones idle for | off (`0`) | `mount.idle_after` |
| Trash kept for | 1d | `trash.keep` |
| Trash emptied early below | 10% free, 50 GiB at most | `trash.min_free` |
| Agent sessions read for setup suggestions | 30d | `CLOVE_SESSIONS_DAYS` (environment) |

### Built into clove

These are constants in clove's code. No setting changes them.

| What | Value |
|---|---|
| PR watcher | every 60s |
| Auto-prune waits for git quiet | 1h |
| Branch with work the base lacks, judged again in the background | 1h |
| Clone and trash sizes measured again | 1h, or 60s after a change |
| Without the PR watcher, the app and TUI trust the last PR check | 5m |
| An agent session hears about its removed clone for | 3d |
| A PR check older than this isn't told to an agent | 1h |
| Update check | every 5m while the CLI, TUI or app runs (a cheap request); GitHub's API only for a new release, or hourly as a fallback; the "update available" hint once a day |
