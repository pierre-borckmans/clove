import { ChevronDown, Copy, Gauge, History, History as HistoryIcon } from "lucide-react";
import { useState } from "react";
import { PageTitle, PaneHeader } from "@/components/app-shell";
import { Empty } from "@/components/empty";
import { Segmented } from "@/components/segmented";
import { RepoMark } from "@/components/repo-color";
import { Skeleton } from "@/components/ui/skeleton";
import { since } from "@/lib/format";
import { copyText, useHistory, useStats } from "@/lib/queries";
import { REMOVED_BY } from "@/lib/trash";
import type { Created, Removed, RepoStats } from "@/lib/types";
import { cn } from "@/lib/utils";
import { RestoreButton } from "@/routes/trash";

/** `clove log --all-repos`: what clove removed, when, by what, why, and how to get the branch back. */
export function HistoryPage() {
  const { data, isLoading } = useHistory();
  const [view, setView] = useState<"removed" | "timings">("removed");
  return (
    <>
      <PaneHeader>
        <PageTitle icon={<HistoryIcon />}>History</PageTitle>
        <div data-tauri-drag-region className="h-full flex-1" />
        <Segmented
          label="History view"
          value={view}
          onChange={setView}
          options={[
            { value: "removed", label: "Removed" },
            { value: "timings", label: "Clone timings", icon: <Gauge /> },
          ]}
        />
      </PaneHeader>
      <div key={view} className="@container min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-[860px] flex-col gap-4 px-6 pt-5 pb-16">
          {view === "timings" ? (
            <Timings />
          ) : isLoading ? (
            <Skeleton className="h-40 rounded-xl" />
          ) : !data?.length ? (
            <div className="rounded-xl border border-dashed">
              <Empty icon={<History />} title="Nothing removed yet">
                Removals by hand, by cleanup, by auto-prune and by coding agents show up here, with the command that
                brings a deleted branch back.
              </Empty>
            </div>
          ) : (
            <section className="overflow-hidden rounded-xl border bg-card">
              <RemovalList entries={data} />
            </section>
          )}
          <details className="text-[12px] text-muted-foreground">
            <summary className="w-fit hover:text-bottle">View in a terminal</summary>
            <code className="selectable mt-2 block">
              {view === "timings" ? "clove stats --all-repos" : "clove log --all-repos"}
            </code>
            {view === "removed" && <code className="selectable mt-1 block">clove log --json</code>}
          </details>
        </div>
      </div>
    </>
  );
}

export function RemovalList({ entries }: { entries: Removed[] }) {
  return (
    <ul>
      {entries.map((e) => (
        <li
          key={`${e.root}-${e.at}-${e.name}`}
          className="flex items-center gap-3 border-b px-5 py-4 text-[13px] last:border-b-0 hover:bg-accent/30"
        >
          <span className={cn("size-1.5 shrink-0 rounded-full", e.by === "auto-prune" ? "bg-amber" : "bg-faint")} />
          <span className="w-[72px] shrink-0 text-[12px] text-faint">{since(e.at)}</span>
          <RepoMark root={e.root} name={e.repo} />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate">
              <span className={e.by === "auto-prune" ? "text-amber" : "text-muted-foreground"}>
                {REMOVED_BY[e.by]}{" "}
              </span>
              <span className="font-medium">{e.name}</span>
              {e.kind === "worktree" && <span className="text-faint"> (git worktree)</span>}
              <span className="text-faint"> · {e.repo}</span>
            </span>
            <span className="truncate text-[12px] text-muted-foreground">
              {[e.reason, e.branch ?? "detached"].filter(Boolean).join(" · ")}
            </span>
          </span>
          {e.in_trash && e.trash ? (
            <RestoreButton root={e.root} id={e.trash} name={e.name} />
          ) : e.restore ? (
            <button
              type="button"
              title={`Copy command · ${e.restore}`}
              onClick={() => void copyText(e.restore as string, "Command copied")}
              className="flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-[12px] text-muted-foreground transition-colors hover:bg-foreground/[0.045] hover:text-foreground"
            >
              Copy restore command
              <Copy className="size-3" />
            </button>
          ) : e.branch && !e.branch_deleted ? (
            <span className="shrink-0 text-[12px] text-faint">branch kept</span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

const FAST_MS = 5000;
const RERAN_MS = 1000;

function secs(ms: number): string {
  if (ms < 1000) return `${(ms / 1000).toFixed(2)}s`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.floor(ms / 60_000)}m${String(Math.floor((ms % 60_000) / 1000)).padStart(2, "0")}s`;
}

const setupMs = (c: Created) => c.timings.filter((t) => t.step.startsWith("setup ")).reduce((n, t) => n + t.ms, 0);
const stepMs = (c: Created, step: string) => c.timings.find((t) => t.step === step)?.ms ?? 0;

/** `clove stats`: per repo with clones, how long they take and where the time goes. */
function Timings() {
  const { data, isLoading } = useStats();
  const repos = data?.filter((r) => r.stats.clones > 0) ?? [];
  if (isLoading) return <Skeleton className="h-56 rounded-xl" />;
  return (
    <>
      {repos.length === 0 ? (
        <div className="rounded-xl border border-dashed">
          <Empty icon={<Gauge />} title="No clones made yet">
            Create a clone to see how long each step takes.
          </Empty>
        </div>
      ) : (
        repos.map((r) => <RepoTimings key={r.root} data={r} />)
      )}
    </>
  );
}

function RepoTimings({ data: { root, repo, stats: s, created } }: { data: RepoStats }) {
  // One scale for the whole card: a clone that reran nothing. Setup reruns
  // overflow it, which is the point.
  const scale = Math.max(1, s.clean_median_ms ?? s.median_ms);
  const steps = s.steps.filter((x) => x.max_ms >= 5);
  return (
    <details className="group overflow-hidden rounded-xl border bg-card">
      <summary className="flex list-none items-center gap-4 px-5 py-5 hover:bg-accent/40">
        <RepoMark root={root} name={repo} className="size-8 text-[14px]" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[16px] font-semibold tracking-tight">{repo}</span>
          <span className="text-[12.5px] text-muted-foreground">
            {s.fast} of {s.clones} under {secs(FAST_MS)}
          </span>
        </span>
        <span className="flex h-[38px] items-end gap-[3px]" aria-hidden="true">
          {created
            .slice(0, 24)
            .reverse()
            .map((c) => (
              <span
                key={`${c.at}-${c.name}`}
                className={cn("w-[5px] rounded-sm", c.total_ms < FAST_MS ? "bg-bottle/65" : "bg-amber")}
                style={{ height: `${Math.max(4, Math.min(100, (c.total_ms / (scale * 2)) * 100))}%` }}
              />
            ))}
        </span>
        <span className="flex min-w-[78px] flex-col items-end">
          <span className="text-[18px] font-semibold tracking-tight tabular-nums">{secs(s.median_ms)}</span>
          <span className="text-[12px] text-muted-foreground">Median</span>
        </span>
        <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <div className="flex gap-5 border-t px-5 py-3 text-[13px] text-muted-foreground tabular-nums">
        <span>
          90th percentile <strong className="text-foreground">{secs(s.p90_ms)}</strong>
        </span>
        {s.clean_median_ms !== null && (
          <span>
            Clove itself <strong className="text-foreground">{secs(s.clean_median_ms)}</strong>
          </span>
        )}
      </div>
      {s.reran > 0 && (
        <p className="border-b px-4 py-2 text-[12px] text-muted-foreground">
          <span className="text-amber">
            Setup reran in {s.reran} of {s.clones}
          </span>{" "}
          (over {secs(RERAN_MS)}): those branches changed what the golden image had set up, so a step ran again in the
          clone.
        </p>
      )}
      <div className="grid grid-cols-1 gap-6 px-5 py-4 @min-[760px]:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div>
          <h3 className="mb-3 text-[13px] font-medium">Median time per step</h3>
          <ul className="flex flex-col gap-2">
            {steps.map((x) => {
              const over = x.median_ms > scale;
              const setup = x.step.startsWith("setup ");
              return (
                <li key={x.step} className="grid grid-cols-[112px_44px_minmax(0,1fr)] items-center gap-2 text-[12px]">
                  <span className="truncate text-muted-foreground" title={x.step}>
                    {x.step}
                  </span>
                  <span className="text-right font-mono tabular-nums">{secs(x.median_ms)}</span>
                  <span
                    className="flex items-center gap-1.5"
                    title={`p90 ${secs(x.p90_ms)} · ran in ${x.runs} of ${s.clones}`}
                  >
                    <span
                      className={cn(
                        "h-1.5 rounded-full",
                        setup ? "bg-amber/70" : "bg-bottle/70",
                        over && "rounded-r-none",
                      )}
                      style={{ width: `${Math.min(100, (x.median_ms / scale) * 100)}%`, minWidth: 3 }}
                    />
                    {over && <span className="text-[10px] text-amber">▸</span>}
                    {x.runs < s.clones && (
                      <span className="shrink-0 text-[10.5px] text-faint">
                        {x.runs}/{s.clones}
                      </span>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="max-md:mt-3">
          <h3 className="mb-3 text-[13px] font-medium">Recent</h3>
          <ul className="flex flex-col gap-2">
            {created.map((c) => (
              <CreatedRow key={`${c.at}-${c.name}`} c={c} scale={scale} />
            ))}
          </ul>
          <div className="mt-3 flex gap-3 text-[11.5px] text-faint">
            {[
              ["bg-bottle", "mount"],
              ["bg-sage/60", "checkout"],
              ["bg-amber/80", "setup"],
              ["bg-foreground/25", "other"],
            ].map(([c, l]) => (
              <span key={l} className="flex items-center gap-1">
                <span className={cn("size-2 rounded-sm", c)} />
                {l}
              </span>
            ))}
          </div>
        </div>
      </div>
    </details>
  );
}

/** One creation: its total, and a bar split into mount, checkout, setup and the rest. */
function CreatedRow({ c, scale }: { c: Created; scale: number }) {
  const mount = stepMs(c, "mount");
  const checkout = stepMs(c, "checkout");
  const setup = setupMs(c);
  const other = Math.max(0, c.total_ms - mount - checkout - setup);
  // Twice the scale fits the row; past it the bar is cut and says so.
  const room = scale * 2;
  const part = (ms: number) => `${(Math.min(ms, room) / room) * 100}%`;
  const cut = c.total_ms > room;
  const tone = c.total_ms < FAST_MS ? "text-sage" : setup > RERAN_MS ? "text-amber" : "text-destructive";
  return (
    <li
      className="grid grid-cols-[64px_minmax(0,1fr)_46px_minmax(0,1fr)] items-center gap-2 text-[12px]"
      title={c.timings.map((t) => `${t.step} ${secs(t.ms)}`).join(" · ")}
    >
      <span className="text-[11.5px] text-faint">{since(c.at)}</span>
      <span className="truncate font-medium">{c.name}</span>
      <span className={cn("text-right font-mono tabular-nums", tone)}>{secs(c.total_ms)}</span>
      <span className="flex h-2 items-center overflow-hidden rounded-full bg-foreground/[0.05]">
        <span className="h-full bg-bottle" style={{ width: part(mount) }} />
        <span className="h-full bg-sage/60" style={{ width: part(checkout) }} />
        <span className="h-full bg-amber/80" style={{ width: part(setup) }} />
        <span className="h-full bg-foreground/25" style={{ width: part(other) }} />
        {cut && <span className="ml-auto pr-0.5 text-[9px] leading-none text-amber">▸</span>}
      </span>
    </li>
  );
}
