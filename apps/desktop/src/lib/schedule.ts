// The schedule page's time axis and words, kept apart from React so tests can
// pin them. Mirrors `clove schedule` (crates/clove-cli/src/cmd/schedule.rs).

import type { Control, Flow, Timer } from "./types";

/** The axis spans this far into the past and the future, in seconds. */
export const HORIZON = 86_400;

/** Tick marks, in seconds from now, each side. */
export const TICKS = [86_400, 4 * 3600, 3600, 300] as const;

/**
 * Where `at` sits on the axis, from 0 (a day ago) through 0.5 (now) to 1 (a
 * day ahead). Log scale, so a minute and a day both get room; past the
 * horizon it pins to the edge.
 */
export function axisX(at: number, now: number): number {
  const d = at - now;
  const scale = (s: number) => Math.log1p(s / 60) / Math.log1p(HORIZON / 60);
  return 0.5 + (Math.sign(d) * Math.min(1, scale(Math.min(Math.abs(d), HORIZON)))) / 2;
}

/** Compact duration, as the CLI writes it: "45s", "12m", "3h20m", "2d". */
export function human(secs: number): string {
  const s = Math.max(0, Math.floor(secs));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86_400) {
    const m = Math.floor((s % 3600) / 60);
    return m ? `${Math.floor(s / 3600)}h${String(m).padStart(2, "0")}m` : `${Math.floor(s / 3600)}h`;
  }
  return `${Math.floor(s / 86_400)}d`;
}

export const isDue = (t: Timer, now: number) => t.next !== undefined && t.next <= now;

/** The verb for `last`, in the words that fit the row. */
export function lastVerb(t: Timer): string {
  switch (t.id) {
    case "fetch":
      return "fetched";
    case "golden-age":
      return "built";
    case "auto-prune":
      return "last git activity";
    case "trash-expiry":
      return "removed";
    default:
      return "ran";
  }
}

/** What a due row waits on. */
export function dueText(t: Timer, now: number): string {
  switch (t.id) {
    case "fetch":
      return "due: the next clone or agent run fetches";
    case "golden-age":
      return "stale: the next agent run rebuilds it";
    case "auto-prune":
      return "due: the next PR watcher tick";
    case "trash-expiry":
      return "due: the next service tick";
    default:
      return `due ${human(now - (t.next ?? now))} ago`;
  }
}

/** "ran 3m ago", "next in 57m", or why there is no clock. */
export function whenParts(t: Timer, now: number): { last?: string; next?: string } {
  const last = t.last !== undefined ? `${lastVerb(t)} ${ago(now - t.last)}` : undefined;
  if (t.next !== undefined) return { last, next: t.next <= now ? dueText(t, now) : `next in ${human(t.next - now)}` };
  if (t.kind === "on_event") return { last, next: t.rule };
  return { last, next: last ? undefined : "hasn't run yet" };
}

function ago(secs: number): string {
  return secs < 45 ? "just now" : `${human(secs)} ago`;
}

/** Trash rows past this many fold into one summary row. */
export const TRASH_ROWS = 2;

export type Folded = { shown: Timer[]; hidden: Timer[]; soonest?: number; latest?: number };

/** Keeps the first `keep` timers, and sums up the rest by when they come due. */
export function fold(timers: Timer[], keep = TRASH_ROWS): Folded {
  // One more than `keep` would fold a single row into a summary as tall as itself.
  if (timers.length <= keep + 1) return { shown: timers, hidden: [] };
  const hidden = timers.slice(keep);
  const nexts = hidden.flatMap((t) => (t.next === undefined ? [] : [t.next]));
  return {
    shown: timers.slice(0, keep),
    hidden,
    soonest: nexts.length ? Math.min(...nexts) : undefined,
    latest: nexts.length ? Math.max(...nexts) : undefined,
  };
}

export type TimerGroup = { id: string; title: string; hint: string; timers: Timer[] };

/** A repo's rows, by what they are about: the repo, its clones, its trash. */
export function groupRepoTimers(timers: Timer[]): TimerGroup[] {
  const of = (scope: Timer["scope"]) => timers.filter((t) => t.scope === scope);
  return [
    { id: "repo", title: "Repository", hint: "its base branch, golden image and branches", timers: of("repo") },
    { id: "clone", title: "Clones", hint: "merged clones waiting to be pruned", timers: of("clone") },
    { id: "trash", title: "Trash", hint: "removed clones waiting to be deleted for good", timers: of("trash") },
  ].filter((g) => g.timers.length > 0);
}

const ORDER: Record<Control["kind"], number> = { setting: 0, command: 1, fixed: 2 };

/**
 * Every control a repo's flows and timers name, once each: settings, then
 * commands, then what is built in. Mirrors `clove_core::schedule::controls`.
 */
export function controlsOf(machine: Timer[], repo: { flows: Flow[]; timers: Timer[] }): Control[] {
  const all = [
    ...repo.flows.flatMap((f) => f.steps.flatMap((s) => s.controls ?? [])),
    ...[...machine, ...repo.timers].flatMap((t) => t.controls ?? []),
  ];
  const out: Control[] = [];
  for (const c of all) if (!out.some((o) => o.name === c.name)) out.push(c);
  return out.sort((a, b) => ORDER[a.kind] - ORDER[b.kind]);
}

/** Where on the settings page a control lives: its key, or the row or section that holds it. */
export function settingTarget(c: Control): string {
  if (c.kind === "command") return "service";
  return c.name.startsWith("[[") ? "steps" : c.name;
}

/** How `clove` changes it from a terminal, or null when nothing does. */
export function changeCommand(c: Control): string | null {
  if (c.kind === "fixed") return null;
  if (c.kind === "command") return `${c.name} <every>`;
  return c.name.startsWith("[[") ? null : `clove config set ${c.name} <value>`;
}

/** About how tall a flow card is: its header, then each step with its wait and chips. */
const flowHeight = (f: Flow) =>
  3 + f.steps.reduce((n, s) => n + 1.5 + (s.wait ? 1 : 0) + ((s.controls ?? []).length ? 1 : 0), 0);

/**
 * Flows into two columns, each to the shorter one so far: the columns end
 * about level, and the first two flows sit side by side at the top.
 */
export function splitFlows(flows: Flow[]): [Flow[], Flow[]] {
  const cols: [Flow[], Flow[]] = [[], []];
  const h = [0, 0];
  for (const f of flows) {
    const i = h[0] <= h[1] ? 0 : 1;
    cols[i].push(f);
    h[i] += flowHeight(f);
  }
  return cols;
}
