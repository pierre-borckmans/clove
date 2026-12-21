import { useNavigate, useSearch } from "@tanstack/react-router";
import { ChevronDown, ChevronUp, Copy, Gauge, History } from "lucide-react";
import { useState } from "react";
import { PageTitle, PaneHeader } from "@/components/app-shell";
import { CloneTimings } from "@/components/clone-timings";
import { Disclosure } from "@/components/disclosure";
import { Empty } from "@/components/empty";
import { RepoMark } from "@/components/repo-color";
import { Segmented } from "@/components/segmented";
import { TerminalCommands } from "@/components/terminal-commands";
import { Tip } from "@/components/tip";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { since } from "@/lib/format";
import { copyText, useHistory } from "@/lib/queries";
import { REMOVED_BY } from "@/lib/trash";
import type { Removed } from "@/lib/types";
import { cn } from "@/lib/utils";
import { RestoreButton } from "@/routes/trash";

/** `clove log --all-repos`: what clove removed, when, by what, why, and how to get the branch back. */
export function HistoryPage() {
  const { data, isLoading } = useHistory();
  const { view = "removed" } = useSearch({ from: "/shell/history" });
  const navigate = useNavigate();
  return (
    <>
      <PaneHeader>
        <PageTitle icon={<History />}>History</PageTitle>
        <div data-tauri-drag-region className="h-full flex-1" />
        <Segmented
          label="History view"
          value={view}
          onChange={(next) => void navigate({ to: "/history", search: next === "timings" ? { view: next } : {} })}
          options={[
            { value: "removed", label: "Removed" },
            { value: "timings", label: "Clone timings", icon: <Gauge /> },
          ]}
        />
      </PaneHeader>
      <div key={view} className="@container min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-[860px] flex-col gap-4 px-6 pt-5 pb-16">
          {view === "timings" ? (
            <CloneTimings />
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
            <RemovalHistory entries={data} />
          )}
          <details className="text-[12px] text-muted-foreground">
            <summary className="w-fit hover:text-bottle">View in a terminal</summary>
            <TerminalCommands
              commands={
                view === "timings"
                  ? [{ command: "clove stats --all-repos" }]
                  : [
                      { command: "clove log --all-repos", hint: "All repositories" },
                      { command: "clove log --json", hint: "Current repository as JSON" },
                    ]
              }
            />
          </details>
        </div>
      </div>
    </>
  );
}

const PAGE_SIZE = 8;

function RemovalHistory({ entries }: { entries: Removed[] }) {
  const [limit, setLimit] = useState(PAGE_SIZE);
  const remaining = Math.max(0, entries.length - limit);
  return (
    <section aria-label="Removal history" className="overflow-hidden rounded-xl border bg-card">
      <RemovalList entries={entries.slice(0, PAGE_SIZE)} />
      {Array.from({ length: Math.ceil(entries.length / PAGE_SIZE) - 1 }, (_, i) => {
        const start = (i + 1) * PAGE_SIZE;
        return (
          <Disclosure key={start} open={start < limit}>
            <div className="border-t">
              <RemovalList entries={entries.slice(start, start + PAGE_SIZE)} />
            </div>
          </Disclosure>
        );
      })}
      {entries.length > PAGE_SIZE && (
        <div className="flex items-center gap-2 border-t bg-muted/30 px-5 py-2 text-[12px] text-muted-foreground">
          <span role="status" className="mr-auto tabular-nums">
            {remaining ? `${remaining} more removal${remaining === 1 ? "" : "s"}` : `${entries.length} removals`}
          </span>
          {limit > PAGE_SIZE && (
            <Button variant="ghost" size="sm" className="text-[12px]" onClick={() => setLimit(PAGE_SIZE)}>
              Show less <ChevronUp />
            </Button>
          )}
          {remaining > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="text-[12px] text-bottle"
              onClick={() => setLimit(limit + PAGE_SIZE)}
            >
              Show more <ChevronDown />
            </Button>
          )}
        </div>
      )}
    </section>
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
              {e.kind === "branch" && <span className="text-faint"> (branch)</span>}
              <span className="text-faint"> · {e.repo}</span>
            </span>
            <span className="truncate text-[12px] text-muted-foreground">
              {(e.kind === "branch" ? [e.reason] : [e.reason, e.branch ?? "detached"]).filter(Boolean).join(" · ")}
            </span>
          </span>
          {e.in_trash && e.trash ? (
            <RestoreButton root={e.root} id={e.trash} name={e.name} />
          ) : e.restore ? (
            <Tip content={<span className="font-mono">{e.restore}</span>}>
              <button
                type="button"
                onClick={() => void copyText(e.restore as string, "Command copied")}
                className="flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-[12px] text-muted-foreground transition-colors hover:bg-foreground/[0.045] hover:text-foreground"
              >
                Copy restore command
                <Copy className="size-3" />
              </button>
            </Tip>
          ) : e.kind === "mount" ? (
            <span className="shrink-0 text-[12px] text-faint">mounts again on use</span>
          ) : e.branch && !e.branch_deleted ? (
            <span className="shrink-0 text-[12px] text-faint">branch kept</span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
