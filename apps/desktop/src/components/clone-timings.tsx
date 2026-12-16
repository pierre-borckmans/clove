import { Link } from "@tanstack/react-router";
import { ArrowUpRight, ChevronDown, ChevronRight, Gauge, Info } from "lucide-react";
import { useState } from "react";
import { Disclosure } from "@/components/disclosure";
import { Empty } from "@/components/empty";
import { RepoMark } from "@/components/repo-color";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { since } from "@/lib/format";
import { useStats } from "@/lib/queries";
import type { Created, GoldenBuild, OperationStat, OperationTiming, RepoStats, Stats } from "@/lib/types";
import { cn } from "@/lib/utils";

const FAST_MS = 5000;

function secs(ms: number): string {
  if (ms < 100) return ms > 0 && ms < 1 ? "<1ms" : `${Math.round(ms)}ms`;
  if (ms < 1000) return `${(ms / 1000).toFixed(2)}s`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.floor(ms / 60_000)}m${String(Math.floor((ms % 60_000) / 1000)).padStart(2, "0")}s`;
}

function TimingBars({ data, compact = false }: { data: RepoStats; compact?: boolean }) {
  const scale = Math.max(1, ...data.created.map((run) => run.total_ms));
  return (
    <span className={cn("flex items-end", compact ? "h-7 gap-[2px]" : "h-[38px] gap-[3px]")} aria-hidden>
      {data.created
        .slice(0, 12)
        .reverse()
        .map((c) => (
          <span
            key={`${c.at}-${c.name}`}
            className={cn(
              "rounded-sm",
              compact ? "w-[3px]" : "w-[5px]",
              c.total_ms < FAST_MS ? "bg-bottle/65" : "bg-amber",
            )}
            style={{ height: `${Math.max(7, Math.min(100, (c.total_ms / scale) * 100))}%` }}
          />
        ))}
    </span>
  );
}

export function TimingPreview({ root, id }: { root: string; id: string }) {
  const { data } = useStats();
  const timing = data?.find((r) => r.root === root);
  if (!timing?.stats.clones) return null;
  return (
    <Link
      to="/repo/$repoId"
      params={{ repoId: id }}
      search={{ view: "timings" }}
      className="group flex shrink-0 items-center gap-3 rounded-lg px-3 py-1.5 hover:bg-foreground/5"
    >
      <TimingBars data={timing} compact />
      <span className="flex flex-col gap-0.5 text-[12px]">
        <span className="font-medium group-hover:text-bottle">Clone timings</span>
        <span className="text-[11.5px] text-muted-foreground">
          <strong className="font-medium text-foreground tabular-nums">{secs(timing.stats.median_ms)}</strong> median
        </span>
      </span>
      <ChevronRight className="size-3.5 text-muted-foreground group-hover:text-bottle" />
    </Link>
  );
}

export function CloneTimings({ root }: { root?: string }) {
  const { data, isLoading, error, refetch } = useStats();
  if (isLoading) return <Skeleton className="h-56 rounded-xl" />;
  if (error && !data)
    return (
      <Empty
        icon={<Gauge />}
        title="Couldn’t load timings"
        action={
          <button type="button" className="text-bottle" onClick={() => void refetch()}>
            Try again
          </button>
        }
      >
        {String(error)}
      </Empty>
    );
  const repos =
    data?.filter(
      (r) => (!root || r.root === root) && (r.stats.clones || r.stats.golden_builds || r.operations?.length),
    ) ?? [];
  const empty = (
    <div className="rounded-xl border border-dashed">
      <Empty icon={<Gauge />} title="No timings yet">
        Build a golden image or create a clone to start recording timings.
      </Empty>
    </div>
  );
  if (!root) return repos.length ? repos.map((r) => <RepoTimings key={r.root} data={r} />) : empty;
  const repo = repos[0];
  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h2 className="text-[18px] font-semibold tracking-tight">Clone timings</h2>
        <Link
          to="/history"
          search={{ view: "timings" }}
          className="flex items-center gap-1 rounded-md px-2 py-1 text-[12.5px] text-muted-foreground hover:bg-muted hover:text-bottle"
        >
          All repositories <ArrowUpRight className="size-3.5" />
        </Link>
      </div>
      {repo ? <TimingOverview key={repo.root} data={repo} /> : empty}
    </section>
  );
}

function RepoTimings({ data }: { data: RepoStats }) {
  const { repo, stats: s } = data;
  return (
    <details className="group/repo overflow-hidden rounded-xl border bg-card">
      <summary className="flex list-none items-center gap-4 px-5 py-5 hover:bg-accent/40">
        <RepoMark root={data.root} name={repo} className="size-8 text-[14px]" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[16px] font-semibold tracking-tight">{repo}</span>
          <span className="text-[12.5px] text-muted-foreground">
            {s.clones ? `${s.fast} of ${s.clones} under 5 seconds` : "Operation timings"}
          </span>
        </span>
        {s.clones > 0 && (
          <>
            <TimingBars data={data} />
            <span className="flex min-w-[78px] flex-col items-end">
              <span className="text-[18px] font-semibold tracking-tight tabular-nums">{secs(s.median_ms)}</span>
              <span className="text-[12px] text-muted-foreground">Median</span>
            </span>
          </>
        )}
        <ChevronDown className="size-4 text-muted-foreground transition-transform group-open/repo:rotate-180" />
      </summary>
      <div className="border-t bg-background p-4">
        <TimingOverview data={data} />
      </div>
    </details>
  );
}

function Share({
  label,
  count,
  total,
  amber = false,
}: {
  label: string;
  count: number;
  total: number;
  amber?: boolean;
}) {
  const percent = (100 * count) / total;
  return (
    <div className="flex items-center gap-4">
      <svg viewBox="0 0 42 42" className="hidden size-12 shrink-0 -rotate-90 @min-[660px]/stats:block" aria-hidden>
        <circle
          cx="21"
          cy="21"
          r="17"
          stroke="currentColor"
          strokeWidth="4"
          fill="none"
          className="text-foreground/[0.07]"
        />
        <circle
          cx="21"
          cy="21"
          r="17"
          stroke="currentColor"
          strokeWidth="4"
          fill="none"
          className={amber ? "text-amber" : "text-sage"}
          pathLength="100"
          strokeDasharray={`${percent} 100`}
          strokeLinecap={percent >= 5 && percent <= 95 ? "round" : "butt"}
        />
      </svg>
      <div>
        <div className="flex items-center gap-1">
          {label}
          {amber && (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label="What counts as a setup rerun?"
                  className="p-0.5 hover:text-foreground"
                >
                  <Info className="size-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent>Clove counts a rerun when setup takes more than one second in a clone.</TooltipContent>
            </Tooltip>
          )}
        </div>
        <div className="my-1 text-[25px] font-semibold tracking-tight text-foreground">{Math.round(percent)}%</div>
        <div>
          {count} of {total} clone{total === 1 ? "" : "s"}
        </div>
      </div>
    </div>
  );
}

const labels: Record<string, string> = {
  create: "Create clone",
  golden: "Build golden image",
  remove: "Remove clone",
  restore: "Restore clone",
  purge: "Purge from Trash",
  update: "Update clone",
  checkpoint: "Create checkpoint",
  rewind: "Rewind clone",
  mount: "Mount",
  unmount: "Unmount",
  fork: "Fork",
  remove_worktree: "Remove worktree",
};
const labelFor = (id: string) => labels[id] ?? id.replaceAll("_", " ");
type Run = Created | GoldenBuild | OperationTiming;
type Series = Pick<OperationStat, "operation" | "runs" | "median_ms"> & { p90_ms?: number; recent: Run[] };

function seriesFor({ stats: s, created, golden_builds, operations = [] }: RepoStats) {
  const series: Series[] = [];
  if (s.clones)
    series.push({ operation: "create", runs: s.clones, median_ms: s.median_ms, p90_ms: s.p90_ms, recent: created });
  const remove = operations.find((op) => op.operation === "remove");
  if (remove) series.push(remove);
  if (s.golden_builds && s.golden_median_ms !== null)
    series.push({
      operation: "golden",
      runs: s.golden_builds,
      median_ms: s.golden_median_ms,
      recent: golden_builds.slice(0, 12),
    });
  return [...series, ...operations.filter((op) => op.operation !== "remove")];
}

export function TimingOverview({ data }: { data: RepoStats }) {
  const s = data.stats;
  const [picked, setPicked] = useState("");
  const [more, setMore] = useState(false);
  const series = seriesFor(data);
  const current = series.find((row) => row.operation === picked) ?? series[0];
  if (!current) return null;
  const operationRow = (row: Series) => (
    <button
      type="button"
      key={row.operation}
      aria-pressed={row === current}
      onClick={() => setPicked(row.operation)}
      className="grid w-full grid-cols-[1fr_48px_70px] items-center rounded-lg px-3 py-3 text-right hover:bg-foreground/5 aria-pressed:bg-bottle-soft aria-pressed:text-bottle"
    >
      <span className="text-left text-[12.5px] font-medium">{labelFor(row.operation)}</span>
      <span>{row.runs}</span>
      <span className="font-medium text-foreground">{secs(row.median_ms)}</span>
    </button>
  );
  return (
    <div className="@container/stats flex flex-col gap-4 text-[12px] text-muted-foreground tabular-nums">
      {s.clones > 0 && (
        <div className="golden-summary grid grid-cols-[1.25fr_1fr_1fr] items-center gap-3 rounded-2xl border px-5 py-6 @min-[760px]/stats:px-8">
          <div>
            <div>Median clone time</div>
            <div className="text-[31px] font-semibold tracking-[-0.045em] text-foreground">{secs(s.median_ms)}</div>
            <div>
              {s.clean_median_ms !== null && s.clean_median_ms !== s.median_ms && s.reran
                ? `${secs(s.clean_median_ms)} without setup reruns`
                : `${s.clones} recorded clone${s.clones === 1 ? "" : "s"}`}
            </div>
          </div>
          <Share label="Under 5 seconds" count={s.fast} total={s.clones} />
          <Share label="Setup reruns" count={s.reran} total={s.clones} amber />
        </div>
      )}
      <div className="overflow-hidden rounded-2xl border bg-card">
        <div className="grid @min-[680px]/stats:grid-cols-[minmax(290px,40%)_1fr]">
          <div className="border-b p-4 @min-[680px]/stats:border-r @min-[680px]/stats:border-b-0">
            <div className="mb-2 grid grid-cols-[1fr_48px_70px] items-center px-3 text-right text-[11.5px]">
              <h3 className="text-left text-[13px] font-medium text-foreground">Operation</h3>
              <span>Runs</span>
              <span>Median</span>
            </div>
            {series.slice(0, 4).map(operationRow)}
            <Disclosure open={more}>{series.slice(4).map(operationRow)}</Disclosure>
            {series.length > 4 && (
              <button
                type="button"
                onClick={() => {
                  if (more && series.indexOf(current) >= 4) setPicked("");
                  setMore(!more);
                }}
                aria-expanded={more}
                className="mt-1 flex items-center gap-1 px-3 py-1.5 hover:text-foreground"
              >
                {more ? "Show less" : `All ${series.length} operations`}
                <ChevronDown className={cn("size-3.5 transition-transform", more && "rotate-180")} />
              </button>
            )}
          </div>
          <RunChart series={current} />
        </div>
        <RunList key={current.operation} series={current} />
      </div>
      {s.steps.length > 0 && <StepDetails stats={s} />}
    </div>
  );
}

function runLabel(run: Run, operation: string) {
  if ("name" in run) return run.name;
  if ("generation" in run) return `Generation ${run.generation} · ${run.commit.slice(0, 8)}`;
  if (run.method === "trash") return "Moved to Trash";
  if (run.method === "permanent") return "Deleted permanently";
  return labelFor(operation);
}

function RunChart({ series }: { series: Series }) {
  const runs = [...series.recent].reverse();
  if (!runs.length) return null;
  if (runs.length === 1) {
    const run = runs[0];
    return (
      <div className="flex flex-col items-start justify-center gap-2 p-6">
        <span>Latest run</span>
        <span className="text-[27px] font-semibold tracking-tight text-foreground">{secs(run.total_ms)}</span>
        <span className="[overflow-wrap:anywhere]">
          {runLabel(run, series.operation)} · {since(run.at)}
        </span>
      </div>
    );
  }
  const max = Math.max(...runs.map((run) => run.total_ms));
  return (
    <div className="flex min-w-0 flex-col justify-center gap-4 p-6">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[13px] font-medium text-foreground">{labelFor(series.operation)}</h3>
        <span>Last {runs.length} runs</span>
      </div>
      <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-[11px]">
        <div className="flex flex-col justify-between text-right">
          <span>{secs(max)}</span>
          <span>0s</span>
        </div>
        <div className="relative flex h-[112px] items-end justify-around border-y bg-linear-to-t from-bottle/[0.025]">
          <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed" />
          {runs.map((run, i) => (
            <Tooltip key={`${run.at}-${i}`}>
              <TooltipTrigger asChild>
                <div className="relative flex h-full flex-1 items-end justify-center px-1 hover:bg-bottle-soft">
                  <span
                    className={cn(
                      "w-full max-w-[26px] rounded-t-[5px] bg-linear-to-t from-sage/60 to-bottle/85",
                      i === runs.length - 1 && "from-sage to-bottle",
                    )}
                    style={{ height: `${(100 * run.total_ms) / Math.max(1, max)}%`, minHeight: 3 }}
                  />
                </div>
              </TooltipTrigger>
              <TooltipContent className="max-w-[280px] px-3 py-2">
                <div className="font-medium">{runLabel(run, series.operation)}</div>
                <div className="mt-1 opacity-80">
                  {secs(run.total_ms)} · {since(run.at)}
                </div>
              </TooltipContent>
            </Tooltip>
          ))}
        </div>
        <div className="col-start-2 flex justify-between">
          <span>{since(runs[0].at)}</span>
          <span>{since(runs[runs.length - 1].at)}</span>
        </div>
      </div>
    </div>
  );
}

function RunList({ series }: { series: Series }) {
  if (!series.recent.length) return null;
  return (
    <details className="group/runs border-t">
      <summary className="flex list-none items-center gap-2 px-5 py-3.5 hover:bg-foreground/[0.03]">
        <ChevronRight className="size-4 transition-transform group-open/runs:rotate-90" />
        {series.operation === "create" ? "Recent clones" : "Recent runs"}
        {series.p90_ms !== undefined && (
          <span className="ml-auto">
            90th percentile <span className="ml-1 font-medium text-foreground">{secs(series.p90_ms)}</span>
          </span>
        )}
      </summary>
      <ul className="divide-y border-t px-6">
        {series.recent.map((run, i) => {
          const title = runLabel(run, series.operation);
          const timings = "timings" in run ? run.timings : [];
          const row = (
            <span className="flex min-w-0 items-center gap-3 py-3">
              {timings.length > 0 && (
                <ChevronRight className="size-3.5 shrink-0 transition-transform group-open/run:rotate-90" />
              )}
              <span className="min-w-0 flex-1 text-foreground [overflow-wrap:anywhere]">{title}</span>
              <span title={new Date(run.at * 1000).toLocaleString()}>{since(run.at)}</span>
              <span className="w-16 text-right font-medium text-foreground">{secs(run.total_ms)}</span>
            </span>
          );
          return (
            <li key={`${run.at}-${i}`}>
              {timings.length ? (
                <details className="group/run">
                  <summary className="list-none hover:text-bottle">{row}</summary>
                  <div className="mb-3 grid gap-2 rounded-lg bg-background px-4 py-3">
                    {timings.map((t, index) => (
                      <div
                        key={`${t.step}-${index}`}
                        className="grid grid-cols-[minmax(0,1.3fr)_60px_1fr] items-center gap-3"
                      >
                        <span className="[overflow-wrap:anywhere]">{t.step}</span>
                        <span className="text-right">{secs(t.ms)}</span>
                        <DurationBar step={t.step} ms={t.ms} max={run.total_ms} />
                      </div>
                    ))}
                  </div>
                </details>
              ) : (
                row
              )}
            </li>
          );
        })}
      </ul>
    </details>
  );
}

function StepDetails({ stats: s }: { stats: Stats }) {
  const max = Math.max(1, ...s.steps.map((step) => step.median_ms));
  return (
    <details className="group/steps overflow-hidden rounded-xl border bg-card">
      <summary className="flex list-none items-center gap-2 px-5 py-4 text-[13px] font-medium text-foreground hover:bg-foreground/[0.03]">
        <ChevronRight className="size-4 text-muted-foreground transition-transform group-open/steps:rotate-90" />
        <span>Median time per step</span>
        <span className="ml-auto text-[12px] font-normal text-muted-foreground">
          {s.steps.length} clone step{s.steps.length === 1 ? "" : "s"}
        </span>
      </summary>
      <div className="border-t px-5 pt-4 pb-5">
        <p className="mb-4">Each median includes only the clones that ran that step.</p>
        <ul className="divide-y">
          {s.steps.map((step) => (
            <li
              key={step.step}
              className="grid grid-cols-[minmax(0,1.3fr)_60px_minmax(0,1fr)_112px] items-center gap-3 py-2.5"
            >
              <span className="text-foreground [overflow-wrap:anywhere]">{step.step}</span>
              <span
                className="text-right font-medium text-foreground"
                title={`90th percentile ${secs(step.p90_ms)} · slowest ${secs(step.max_ms)}`}
              >
                {secs(step.median_ms)}
              </span>
              <DurationBar step={step.step} ms={step.median_ms} max={max} />
              <span className="text-right">
                {step.runs} of {s.clones} clone{s.clones === 1 ? "" : "s"}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}

function DurationBar({ step, ms, max }: { step: string; ms: number; max: number }) {
  const setup = step.startsWith("setup ") || step.startsWith("warm ");
  return (
    <span aria-hidden className="h-1.5 rounded-full bg-foreground/5">
      <span
        className={cn("block h-full rounded-full", ms > 0 && "min-w-[2px]", setup ? "bg-amber/80" : "bg-sage")}
        style={{ width: `${Math.min(100, (ms / Math.max(1, max)) * 100)}%` }}
      />
    </span>
  );
}
