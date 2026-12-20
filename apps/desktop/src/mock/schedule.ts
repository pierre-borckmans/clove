// `schedule` for the mock: the shape of a real `clove schedule --json`, moved
// to now. mono has everything to show (a due auto-prune, a trash long enough
// to fold), clove a stale golden image, site its refresh turned off.

import type { Control, Flow, Schedule, Timer } from "@/lib/types";

type Repo = { name: string; root: string; base: string };
type Trashed = { root: string; name: string; at: number; expires_at?: number | null };

const MIN = 60;
const HOUR = 3600;
const DAY = 86_400;

const set = (name: string, value: string): Control => ({ kind: "setting", name, value });
const fixed = (name: string, value: string): Control => ({ kind: "fixed", name, value });
const every = (value: string): Control => ({ kind: "command", name: "clove service install --every", value });

function machine(now: number): Timer[] {
  return [
    {
      id: "service-mount",
      scope: "machine",
      kind: "on_event",
      name: "Mount at login",
      does: "mounts every clone again after a restart",
      rule: "at login",
      note: "logs to ~/.clove/logs/dev.clove.mount.log",
    },
    {
      id: "service-refresh",
      scope: "machine",
      kind: "every",
      name: "Refresh agent",
      does: "fetches each repo's base when due, re-judges branches, rebuilds a stale golden image, refills the spare clone",
      rule: "when a fetch writes a repo's FETCH_HEAD, and every 5m",
      period_secs: 5 * MIN,
      controls: [every("5m")],
      last: now - 165,
      next: now + 135,
    },
    {
      id: "service-prs",
      scope: "machine",
      kind: "every",
      name: "PR watcher",
      does: "asks GitHub about every clone's PR, empties expired trash, auto-prunes merged clones",
      rule: "every 1m",
      period_secs: MIN,
      controls: [fixed("PR watcher interval", "1m")],
      last: now - 22,
      next: now + 38,
    },
    {
      id: "update-check",
      scope: "machine",
      kind: "every",
      name: "Update check",
      does: "looks for a new clove release (the CLI, the terminal UI and the app share one answer)",
      rule: "every 5m, while one of them runs",
      period_secs: 5 * MIN,
      controls: [fixed("update check interval", "5m")],
      last: now - 130,
      next: now + 170,
    },
  ];
}

function flows(base: string, refreshOff: string | undefined): Flow[] {
  return [
    {
      id: "new-clone",
      title: "Making a clone",
      summary: `\`clove new\` starts from the golden image, on an up-to-date ${base}`,
      steps: [
        {
          text: `fetch ${base}, unless the last fetch is more recent than 5m`,
          controls: [set("fetch_interval", "5m"), set("fetch", "on")],
        },
        { text: "copy the golden image: about a second, whatever the repo's size" },
        {
          text: "rerun only the setup steps whose watched files changed since the image was built",
          controls: [set("[[add_step]] watch", "")],
        },
      ],
    },
    {
      id: "golden-refresh",
      title: "Keeping the golden image fresh",
      summary: "the refresh agent rebuilds a stale image in the background, so clones rerun less",
      off: refreshOff,
      steps: [
        {
          text: "the refresh agent wakes",
          wait: "when a fetch writes FETCH_HEAD, and every 5m",
          controls: [every("5m")],
        },
        { text: `it fetches ${base} if the last fetch is older than 5m`, controls: [set("fetch_interval", "5m")] },
        {
          text: `the image is stale once it is 1d old, 3 commits behind ${base}, or a step's watched files changed`,
          controls: [set("refresh.max_age", "1d"), set("refresh.max_behind", "3")],
        },
        {
          text: "it rebuilds the image, rerunning only the steps whose inputs changed, then refills the spare clone",
          controls: [set("refresh.auto", refreshOff ? "off" : "on")],
        },
      ],
    },
    {
      id: "merged-clone",
      title: "After a PR merges",
      summary: "a merged, clean clone goes to the trash on its own, then for good",
      steps: [
        {
          text: "the PR watcher asks GitHub about every clone's PR",
          wait: "every 1m",
          controls: [fixed("PR watcher interval", "1m")],
        },
        {
          text: "a clone counts as done when its PR merged, its tip is what merged, and it has no uncommitted changes",
        },
        {
          text: "it waits until git has been quiet in the clone: creating it, a commit, a checkout or staging restart the clock",
          wait: "1h quiet",
          controls: [set("prune.auto", "on"), fixed("auto-prune quiet time", "1h")],
        },
        {
          text: "it keeps a merged clone until it is prune.min_age old, measured from when it was created; 0 prunes at any age",
          wait: "min age 0s",
          controls: [set("prune.min_age", "0s")],
        },
        { text: "it moves the clone to the trash; `clove restore` brings it back" },
        {
          text: "the service deletes it for good, sooner if the disk runs low",
          wait: "1d later",
          controls: [set("trash.keep", "1d"), set("trash.min_free", "10%, up to 50G")],
        },
      ],
    },
    {
      id: "branches",
      title: "Old branches",
      summary: `branches outside clones whose change ${base} already has show up in cleanup`,
      steps: [
        { text: "the refresh agent judges each local branch no worktree has checked out", wait: "on each run" },
        {
          text: "a verdict is kept while the branch doesn't move; one with work the base lacks is judged again at most every 1h",
          controls: [fixed("partial branch recheck", "1h")],
        },
        { text: "cleanup lists the exact, likely and empty ones; nothing is deleted until you pick" },
      ],
    },
  ];
}

function repoTimers(
  base: string,
  now: number,
  o: { fetched: number; built: number; gen: number; behind: number; branches: number; refreshOff?: string },
): Timer[] {
  return [
    {
      id: "fetch",
      scope: "repo",
      kind: "after",
      name: "Fetch the base",
      does: `\`git fetch\` of ${base}, by \`clove new\` or the refresh agent`,
      rule: "at most every 5m: one made sooner is skipped",
      period_secs: 5 * MIN,
      controls: [set("fetch_interval", "5m"), set("fetch", "on")],
      last: now - o.fetched,
      next: now - o.fetched + 5 * MIN,
    },
    {
      id: "golden-age",
      scope: "repo",
      kind: "after",
      name: "Golden image",
      does: "goes stale, and the refresh agent rebuilds it; commits on the base and changed step inputs make it stale sooner",
      rule: "stale 1d after it was built",
      period_secs: DAY,
      controls: [
        set("refresh.max_age", "1d"),
        set("refresh.max_behind", "3"),
        set("refresh.auto", o.refreshOff ? "off" : "on"),
      ],
      last: now - o.built,
      next: now - o.built + DAY,
      note: `gen ${o.gen} · ${o.behind} commit${o.behind === 1 ? "" : "s"} behind ${base} (stale past 3)`,
      off: o.refreshOff,
    },
    {
      id: "branch-checks",
      scope: "repo",
      kind: "every",
      name: "Branch check",
      does: "judges local branches outside worktrees against the base, for cleanup",
      rule: "on each refresh agent run; a branch with work the base lacks at most every 1h",
      controls: [fixed("partial branch recheck", "1h")],
      last: now - o.branches,
    },
  ];
}

function autoPrune(now: number, subject: string, quietFor: number, pr: number): Timer {
  return {
    id: "auto-prune",
    scope: "clone",
    kind: "after",
    name: "Auto-prune",
    does: "removes the merged clone to the trash, on the PR watcher's next tick after this",
    rule: "1h after the last git activity in it",
    period_secs: HOUR,
    controls: [set("prune.auto", "on"), fixed("auto-prune quiet time", "1h")],
    last: now - quietFor,
    next: now - quietFor + HOUR,
    subject,
    note: `PR #${pr} merged`,
  };
}

function trashExpiry(subject: string, at: number, expires?: number | null): Timer {
  return {
    id: "trash-expiry",
    scope: "trash",
    kind: "after",
    name: "Trash",
    does: "deletes the entry for good (sooner when the disk runs low, past trash.min_free)",
    rule: "1d after it was removed",
    period_secs: DAY,
    controls: [set("trash.keep", "1d"), set("trash.min_free", "10%, up to 50G")],
    last: at,
    next: expires ?? at + DAY,
    subject,
  };
}

/** `trash`: what the mock's trash holds, so both pages agree on mono's first entries. */
export function mockSchedule(repos: Repo[], trash: Trashed[]): Schedule {
  const now = Math.floor(Date.now() / 1000);
  const refreshOff = "refresh.auto is off: `clove refresh` rebuilds it";
  return {
    now,
    machine: machine(now),
    repos: repos.map((r) => {
      const inTrash = trash
        .filter((t) => t.root === r.root)
        .map((t) => trashExpiry(t.name, t.at, t.expires_at))
        .sort((a, b) => (a.next ?? 0) - (b.next ?? 0));
      if (r.name === "mono") {
        const extra: [string, number][] = [
          ["feat-invoice-pdf", 4 * HOUR],
          ["chore-bump-eslint", 6 * HOUR + 20 * MIN],
          ["fix-tz-offset", 9 * HOUR + 5 * MIN],
          ["spike-edge-cache", 15 * HOUR],
        ];
        for (const [name, ago] of extra) inTrash.push(trashExpiry(name, now - ago));
        inTrash.sort((a, b) => (a.next ?? 0) - (b.next ?? 0));
        return {
          repo: r.name,
          root: r.root,
          flows: flows(r.base, undefined),
          timers: [
            ...repoTimers(r.base, now, { fetched: 175, built: 17 * MIN, gen: 465, behind: 1, branches: 11 * MIN }),
            autoPrune(now, "docs-api-guide", 64 * MIN, 1437),
            autoPrune(now, "chore-bump-vite", 36 * MIN, 1428),
            ...inTrash,
          ],
        };
      }
      const off = r.name === "site" ? refreshOff : undefined;
      return {
        repo: r.name,
        root: r.root,
        flows: flows(r.base, off),
        timers: [
          ...repoTimers(
            r.base,
            now,
            r.name === "site"
              ? { fetched: 2 * HOUR, built: 3 * DAY, gen: 12, behind: 9, branches: 2 * HOUR, refreshOff: off }
              : { fetched: 40, built: DAY + 2 * HOUR, gen: 88, behind: 4, branches: 3 * MIN },
          ),
          ...inTrash,
        ],
      };
    }),
  };
}
