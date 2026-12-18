import { useNavigate } from "@tanstack/react-router";
import { CalendarClock } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { PageTitle, PaneHeader } from "@/components/app-shell";
import { RepoMark } from "@/components/repo-color";
import { ControlsCard, FlowCard, FlowLegend, OpenControl, Timeline, TimelineLegend } from "@/components/schedule";
import { Segmented } from "@/components/segmented";
import { TerminalCommands } from "@/components/terminal-commands";
import { Skeleton } from "@/components/ui/skeleton";
import { useNow } from "@/hooks/use-now";
import { useRepos, useSchedule } from "@/lib/queries";
import { controlsOf, groupRepoTimers, settingTarget, splitFlows } from "@/lib/schedule";
import type { Control } from "@/lib/types";

/** `clove schedule`: what clove does on its own, how it works, and when it last ran and runs next. */
export function SchedulePage() {
  const { data, dataUpdatedAt, isLoading, refetch } = useSchedule();
  const [picked, setPicked] = useState<string | null>(null);
  // The backend's clock, ticking on between polls.
  const clientNow = useNow(true, 1000) / 1000;
  const now = data ? clientNow + (data.now - dataUpdatedAt / 1000) : clientNow;

  useEffect(() => {
    const again = () => void refetch();
    window.addEventListener("clove:refetch", again);
    return () => window.removeEventListener("clove:refetch", again);
  }, [refetch]);

  const repos = data?.repos ?? [];
  const repo = repos.find((r) => r.root === picked) ?? repos[0];
  const navigate = useNavigate();
  const { data: known = [] } = useRepos();
  const repoId = known.find((r) => r.root === repo?.root)?.id;
  const openControl = useCallback(
    (c: Control) =>
      void navigate(
        c.kind === "command"
          ? { to: "/settings", search: { key: "service" } }
          : { to: "/settings", search: { repo: repoId, scope: "repository", key: settingTarget(c) } },
      ),
    [navigate, repoId],
  );

  return (
    <>
      <PaneHeader>
        <PageTitle icon={<CalendarClock />}>Schedule</PageTitle>
        <span className="hidden text-[12.5px] text-muted-foreground @min-[760px]:inline">
          What clove does on its own, and when
        </span>
        <div data-tauri-drag-region className="h-full flex-1" />
        {repos.length > 1 && repo && (
          <Segmented
            label="Repository"
            value={repo.root}
            onChange={setPicked}
            options={repos.map((r) => ({
              value: r.root,
              label: r.repo,
              icon: <RepoMark root={r.root} name={r.repo} className="size-4 rounded-[4px]" />,
            }))}
          />
        )}
      </PaneHeader>
      <OpenControl.Provider value={openControl}>
        <div className="@container min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto flex max-w-[1120px] flex-col gap-10 px-6 pt-6 pb-16">
            {isLoading || !data ? (
              <>
                <Skeleton className="h-64 rounded-xl" />
                <Skeleton className="h-80 rounded-xl" />
              </>
            ) : (
              <>
                {repo && (
                  <section aria-labelledby="how-it-works" className="flex flex-col gap-4">
                    <header className="flex flex-col gap-2">
                      <h2 id="how-it-works" className="text-[16px] font-semibold tracking-tight">
                        How it works
                      </h2>
                      <p className="text-[13px] text-muted-foreground">
                        Each flow runs without you, with {repo.repo}'s values. Read top to bottom; click a setting to
                        change it.
                      </p>
                      <FlowLegend />
                    </header>
                    <div className="flex flex-col gap-3 @min-[820px]:hidden">
                      {repo.flows.map((f) => (
                        <FlowCard key={f.id} flow={f} />
                      ))}
                    </div>
                    <div className="hidden items-start gap-3 @min-[820px]:grid @min-[820px]:grid-cols-2">
                      {splitFlows(repo.flows).map((col) => (
                        <div key={col[0]?.id ?? "empty"} className="flex flex-col gap-3">
                          {col.map((f) => (
                            <FlowCard key={f.id} flow={f} />
                          ))}
                        </div>
                      ))}
                    </div>
                  </section>
                )}
                {repo && (
                  <section aria-labelledby="what-decides" className="flex flex-col gap-4">
                    <header className="flex flex-col gap-1">
                      <h2 id="what-decides" className="text-[16px] font-semibold tracking-tight">
                        What decides the timings
                      </h2>
                      <p className="text-[13px] text-muted-foreground">
                        Every value above, with what it is now: the ones you can change, and the ones built into clove.
                      </p>
                    </header>
                    <ControlsCard controls={controlsOf(data.machine, repo)} repo={repo.repo} />
                  </section>
                )}
                <section aria-labelledby="when" className="flex flex-col gap-4">
                  <header className="flex flex-col gap-1">
                    <h2 id="when" className="text-[16px] font-semibold tracking-tight">
                      When
                    </h2>
                    <p className="text-[13px] text-muted-foreground">
                      Each row is a timer: when it last happened and when it happens next, around now. Hover a row for
                      its rule, what decides it and the exact times.
                    </p>
                  </header>
                  <Timeline
                    machine={data.machine}
                    repo={
                      repo && {
                        name: (
                          <span className="flex items-center gap-1.5 normal-case tracking-normal text-foreground">
                            <RepoMark root={repo.root} name={repo.repo} className="size-4 rounded-[4px]" />
                            {repo.repo}
                          </span>
                        ),
                        groups: groupRepoTimers(repo.timers),
                      }
                    }
                    now={now}
                  />
                  <TimelineLegend />
                </section>
                <details className="text-[12px] text-muted-foreground">
                  <summary className="w-fit hover:text-bottle">View in a terminal</summary>
                  <TerminalCommands
                    commands={[
                      { command: "clove schedule", hint: "Current repository" },
                      { command: "clove schedule --all-repos", hint: "All repositories" },
                      { command: "clove schedule --json" },
                    ]}
                  />
                </details>
              </>
            )}
          </div>
        </div>
      </OpenControl.Provider>
    </>
  );
}
