import { plural, since } from "./format";
import type { BranchCheck, BranchGrade, BranchRemoval, BusyClone, CheckProgress } from "./types";

/** What a cleanup's PR check is doing, in words. */
export function progressText(p: CheckProgress | undefined): string {
  if (!p) return "Looking at clones…";
  if (p.stage === "git_hub") return `Asking GitHub about ${p.branches} branch${p.branches === 1 ? "" : "es"}…`;
  if (p.total === 0) return "Finishing…";
  return `Checking ${p.total} merged clone${p.total === 1 ? "" : "s"} for changes… ${p.done} of ${p.total}`;
}

/** The header of a listing replayed from the last check. */
export function staleNote(checkedAt: number | null): string {
  const age = checkedAt ? since(checkedAt) : null;
  const from = !age ? "the last check" : age === "just now" ? "a moment ago" : age;
  return `PR states from ${from}, checking…`;
}

/** "busy: Ghostty · zsh 71193": who holds a clone, short. */
export function busyNote(b: BusyClone): string {
  if (b.holders.length === 0) return "busy";
  return `busy: ${b.holders.map((h) => (h.app ? `${h.app} · ${h.command} ${h.pid}` : `${h.command} ${h.pid}`)).join(", ")}`;
}

/** "Kept my-feature" and what to do: who holds it, then the way out. */
export function keptBusy(b: BusyClone): { title: string; description: string } {
  const why = b.reason.charAt(0).toUpperCase() + b.reason.slice(1);
  return { title: `Kept ${b.clone}`, description: `${why}. Close it, or force remove.` };
}

/** Surest first: what is safest to delete leads. */
const GRADE_ORDER: BranchGrade[] = ["exact", "likely", "empty"];

export const byGrade = (branches: BranchCheck[]) =>
  [...branches].sort((a, b) => GRADE_ORDER.indexOf(a.grade) - GRADE_ORDER.indexOf(b.grade));

/** Picked: what the user ticked or unticked, else exact ones only. */
export const isPicked = (b: BranchCheck, toggled: Record<string, boolean>) => toggled[b.branch] ?? b.grade === "exact";

export const pickedNames = (branches: BranchCheck[], toggled: Record<string, boolean>) =>
  branches.filter((b) => isPicked(b, toggled)).map((b) => b.branch);

/** The toast after deleting branches; `warn` when some were kept. */
export function branchOutcome(
  repo: string,
  done: BranchRemoval,
): { title: string; description?: string; warn: boolean } {
  const kept = done.kept.length ? `Kept: ${done.kept.map((k) => k.replace(/^kept /, "")).join(". ")}` : "";
  const removed = done.removed.length ? `Deleted ${done.removed.join(", ")}.` : "";
  return {
    title: done.removed.length
      ? `Deleted ${plural(done.removed.length, "branch", "branches")} in ${repo}`
      : `No branches deleted in ${repo}`,
    description: [removed, kept].filter(Boolean).join(" ") || undefined,
    warn: !!kept,
  };
}
