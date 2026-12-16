// The stats `clove_core::stats` computes, for the browser mock.
import type { CloneInfo, Created, OperationStat, RepoStats, RepoStatus, Stats } from "@/lib/types";

const RERAN_MS = 1000;
const FAST_MS = 5000;

function pct(values: number[], p: number): number | null {
  if (!values.length) return null;
  const v = [...values].sort((a, b) => a - b);
  return v[Math.min(v.length, Math.max(1, Math.ceil((p / 100) * v.length))) - 1];
}

const setup = (c: Created) => c.timings.filter((t) => t.step.startsWith("setup ")).reduce((n, t) => n + t.ms, 0);
const untimed = (c: Created) => Math.max(0, c.total_ms - c.timings.reduce((n, t) => n + t.ms, 0));

function operations(at: number): OperationStat[] {
  return [
    { operation: "remove", runs: [631, 489, 760, 1120, 485, 542, 881, 628, 491, 410, 489, 592] },
    { operation: "checkpoint", runs: [187, 221, 152] },
    { operation: "restore", runs: [1100, 910, 1158, 2045] },
    { operation: "update", runs: [2350, 1900] },
  ].map(({ operation, runs }) => ({
    operation,
    runs: runs.length,
    median_ms: pct(runs, 50) ?? 0,
    p90_ms: pct(runs, 90) ?? 0,
    recent: runs.map((total_ms, i) => ({
      at: at - i * 1200,
      total_ms,
      method: operation === "remove" ? (i % 3 === 0 ? "permanent" : "trash") : undefined,
    })),
  }));
}

export function mockStats(
  { name: repo, root, golden }: Pick<RepoStatus, "name" | "root" | "golden">,
  clones: CloneInfo[],
  limit: number,
): RepoStats {
  const builds = golden
    ? [
        {
          at: golden.created_at,
          generation: golden.generation,
          commit: golden.commit,
          base: golden.base,
          total_ms: golden.timings.reduce((n, t) => n + t.ms, 0),
          timings: golden.timings,
        },
      ]
    : [];
  const created: Created[] = clones
    .map((c) => ({
      at: c.created_at,
      name: c.name,
      branch: c.branch,
      base: "origin/main",
      golden_generation: c.golden_generation,
      total_ms: c.total_ms ?? c.timings.reduce((n, t) => n + t.ms, 0),
      timings: c.timings,
      failed_steps: c.failed_steps,
    }))
    .sort((a, b) => b.at - a.at);
  const totals = created.map((c) => c.total_ms);
  const order: string[] = [];
  for (const c of [...created].reverse()) for (const t of c.timings) if (!order.includes(t.step)) order.push(t.step);
  const stat = (step: string, values: number[]) => ({
    step,
    runs: values.length,
    median_ms: pct(values, 50) ?? 0,
    p90_ms: pct(values, 90) ?? 0,
    max_ms: Math.max(0, ...values),
  });
  const steps = order.map((s) =>
    stat(
      s,
      created.flatMap((c) => c.timings.filter((t) => t.step === s).map((t) => t.ms)),
    ),
  );
  if (created.length) steps.push(stat("untimed", created.map(untimed)));
  const stats: Stats = {
    clones: created.length,
    median_ms: pct(totals, 50) ?? 0,
    p90_ms: pct(totals, 90) ?? 0,
    fastest_ms: totals.length ? Math.min(...totals) : 0,
    slowest_ms: Math.max(0, ...totals),
    fast: totals.filter((t) => t < FAST_MS).length,
    reran: created.filter((c) => setup(c) > RERAN_MS).length,
    clean_median_ms: pct(
      created.filter((c) => setup(c) <= RERAN_MS).map((c) => c.total_ms),
      50,
    ),
    steps,
    golden_builds: builds.length,
    golden_median_ms: builds[0]?.total_ms ?? null,
  };
  return {
    repo,
    root,
    stats,
    created: created.slice(0, limit),
    golden_builds: builds,
    operations: repo === "mono" && golden ? operations(golden.created_at) : [],
  };
}
