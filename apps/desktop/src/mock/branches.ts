import type { BranchCheck, BranchRemoval, Removed } from "@/lib/types";

const now = () => Math.floor(Date.now() / 1000);

/** Local branches outside every worktree, one of each grade, per repo root. */
const checks = new Map<string, BranchCheck[]>([
  [
    "/Users/ada/src/mono",
    [
      {
        branch: "chore/bump-vite",
        head: "9f3c2a1",
        grade: "exact",
        proof: "origin/main has every file it changed, as it left them (3 files)",
        touched_at: now() - 26 * 3600,
        upstream: "origin/chore/bump-vite",
      },
      {
        branch: "feat/onboarding-checklist-a",
        head: "51be0d7",
        grade: "likely",
        proof: "origin/main has its 4 commits' changes, applied in a different order (squash of PR #1438)",
        touched_at: now() - 5 * 86_400,
      },
      {
        branch: "release/2.14",
        head: "e4d1b88",
        grade: "empty",
        proof: "no commits that origin/main lacks",
        touched_at: now() - 3 * 86_400,
        upstream: "origin/release/2.14",
      },
    ],
  ],
]);

const removedLog: Removed[] = [];

/** Branches the second look keeps, so the warning toast has a case. */
const RECHECK: Record<string, string> = {
  "feat/onboarding-checklist-a": "a commit since the last check is not in origin/main",
};

export const mockBranchChecks = (root: string): BranchCheck[] => checks.get(root) ?? [];

/** Like clove: each is judged again first, and one no longer proven stays. */
export function mockRemoveBranches(root: string, repo: string, names: string[]): BranchRemoval {
  const all = mockBranchChecks(root);
  const out: BranchRemoval = { removed: [], kept: [] };
  for (const name of names) {
    const b = all.find((x) => x.branch === name);
    if (!b) out.kept.push(`kept ${name}: no such branch`);
    else if (RECHECK[name]) out.kept.push(`kept ${name}: ${RECHECK[name]}`);
    else {
      out.removed.push(name);
      removedLog.unshift({
        repo,
        root,
        at: now(),
        kind: "branch",
        name,
        path: root,
        branch: name,
        head: b.head,
        by: "prune",
        reason: `${b.grade}: ${b.proof}`,
        branch_deleted: true,
        restore: `git branch ${name} ${b.head}`,
        in_trash: false,
      });
    }
  }
  checks.set(
    root,
    all.filter((b) => !out.removed.includes(b.branch)),
  );
  return out;
}

export const mockRemovedBranches = (): Removed[] => removedLog;
