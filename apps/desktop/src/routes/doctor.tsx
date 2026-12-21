import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  ChevronDown,
  ChevronRight,
  CircleCheck,
  CircleX,
  Laptop,
  Loader,
  RefreshCw,
  Stethoscope,
  TriangleAlert,
} from "lucide-react";
import { PageTitle, PaneHeader } from "@/components/app-shell";
import { DoctorCleanup } from "@/components/doctor-cleanup";
import { PathCode } from "@/components/path-code";
import { RepoMark } from "@/components/repo-color";
import { TerminalCommands } from "@/components/terminal-commands";
import { Tip, truncated } from "@/components/tip";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { doctorFix } from "@/lib/doctor";
import { startInit } from "@/lib/fstab";
import { startOp, useOpStates } from "@/lib/ops";
import { THIS_MACHINE } from "@/lib/platform";
import { keys, useAgentsToggle, useConfigSet, useRepos } from "@/lib/queries";
import { toast } from "@/lib/toast";
import type { Check, RepoRef } from "@/lib/types";
import { setUi } from "@/lib/ui";
import { cn } from "@/lib/utils";

export function DoctorPage() {
  const { data: repos = [] } = useRepos();
  const machine = useQuery({ queryKey: keys.doctorMachine, queryFn: api.doctorMachine });
  const perRepo = useQueries({
    queries: repos.map((r) => ({ queryKey: keys.doctorRepo(r.root), queryFn: () => api.doctorRepo(r.root) })),
  });
  const all = [machine, ...perRepo];
  const fetching = all.some((q) => q.isFetching);
  const checks = all.flatMap((q) => q.data ?? []);
  const problems = checks.filter((c) => c.level !== "ok").length + all.filter((q) => q.error).length;

  return (
    <>
      <PaneHeader>
        <PageTitle icon={<Stethoscope />}>Doctor</PageTitle>
        <span className="text-[12.5px] text-muted-foreground">
          {fetching && checks.length === 0
            ? "Checking…"
            : problems === 0
              ? "Everything looks right"
              : `${problems} issue${problems === 1 ? "" : "s"}`}
        </span>
        <div data-tauri-drag-region className="h-full flex-1" />
        <Button
          variant="outline"
          size="sm"
          className="h-7 gap-1.5 text-[12.5px]"
          onClick={() => {
            for (const q of all) void q.refetch();
          }}
        >
          <RefreshCw className={cn("size-3.5", fetching && "animate-spin")} />
          Run again
        </Button>
      </PaneHeader>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-[860px] flex-col gap-3 px-7 pt-7 pb-16">
          <Section
            icon={<Laptop className="size-4 text-muted-foreground" />}
            title={THIS_MACHINE}
            checks={machine.data}
            error={machine.error}
          />
          {repos.map((r, i) => (
            <Section
              key={r.id}
              icon={<RepoMark root={r.root} name={r.name} />}
              title={r.name}
              repo={r}
              checks={perRepo[i]?.data}
              error={perRepo[i]?.error}
            />
          ))}
        </div>
      </div>
    </>
  );
}

function Section({
  icon,
  title,
  repo,
  checks,
  error,
}: {
  icon: React.ReactNode;
  title: string;
  repo?: RepoRef;
  checks?: Check[];
  error?: unknown;
}) {
  const passed = checks?.filter((c) => c.level === "ok") ?? [];
  const problems = checks?.filter((c) => c.level !== "ok") ?? [];
  return (
    <section className="overflow-hidden rounded-xl border bg-card">
      <details className="group">
        <summary className="flex list-none items-center gap-3 px-5 py-4 hover:bg-accent/40">
          {icon}
          <Tip content={title} when={truncated}>
            <span className="max-w-[40%] shrink-0 truncate text-[15px] font-semibold tracking-tight">{title}</span>
          </Tip>
          {repo && <PathCode compact path={repo.root} className="text-[11.5px] text-muted-foreground" />}
          <span className="flex-1" />
          {problems.length > 0 && (
            <span className="shrink-0 text-[12.5px] text-amber">
              {problems.length} issue{problems.length === 1 ? "" : "s"}
            </span>
          )}
          {checks && (
            <span className="flex shrink-0 items-center gap-1.5 text-[12.5px] text-sage">
              <CircleCheck className="size-4" />
              {passed.length} passed
            </span>
          )}
          {passed.length > 0 && (
            <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
          )}
        </summary>
        <div className="border-t">
          {passed.map((c) => (
            <CheckRow key={c.name + c.detail} check={c} repo={repo} />
          ))}
        </div>
      </details>
      {error ? (
        <div className="px-5 py-3 font-mono text-[12px] text-destructive">{String(error)}</div>
      ) : !checks ? (
        <Skeleton className="mx-5 mb-4 h-4 w-1/2" />
      ) : (
        problems.length > 0 && (
          <div className="border-t bg-amber/5">
            {problems.map((c) => (
              <CheckRow key={c.name + c.detail} check={c} repo={repo} />
            ))}
          </div>
        )
      )}
    </section>
  );
}

function CheckRow({ check: c, repo }: { check: Check; repo?: RepoRef }) {
  const fix = doctorFix(c);
  const passed = c.level === "ok";
  return (
    <div className="@container border-b px-5 py-4 last:border-b-0">
      <div className="flex items-start gap-3">
        {passed ? (
          <CircleCheck className="mt-0.5 size-4 shrink-0 text-sage" />
        ) : c.level === "warn" ? (
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber" />
        ) : (
          <CircleX className="mt-0.5 size-4 shrink-0 text-destructive" />
        )}
        <div className="min-w-0 flex-1">
          <div
            className={cn(
              "flex gap-2",
              passed ? "items-baseline" : "flex-col @min-[520px]:flex-row @min-[520px]:items-center @min-[520px]:gap-6",
            )}
          >
            <div className={cn("min-w-0", passed ? "w-28 shrink-0" : "flex-1")}>
              <span className="block text-[13px] font-medium first-letter:uppercase">{c.name}</span>
              {!passed && (
                <p className="selectable mt-1 text-[13px] leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
                  {fix.summary ?? c.detail}
                </p>
              )}
            </div>
            {passed && (
              <p className="selectable text-[13px] text-muted-foreground [overflow-wrap:anywhere]">{c.detail}</p>
            )}
            {fix.action && (
              <div className="shrink-0">
                <DoctorAction repo={repo} action={fix.action} />
              </div>
            )}
          </div>
          {(fix.command || fix.advice) && (
            <details className="group/fix mt-2 text-[12px] text-muted-foreground">
              <summary className="flex w-fit list-none items-center gap-1 font-medium hover:text-foreground">
                <ChevronRight className="size-3.5 transition-transform group-open/fix:rotate-90" />
                Details
              </summary>
              {fix.summary && <p className="selectable mt-2 leading-relaxed [overflow-wrap:anywhere]">{c.detail}</p>}
              {fix.command && <TerminalCommands commands={[{ command: fix.command }]} />}
              {fix.advice && <p className="selectable mt-2 leading-relaxed [overflow-wrap:anywhere]">{fix.advice}</p>}
            </details>
          )}
        </div>
      </div>
    </div>
  );
}

function DoctorAction({
  repo,
  action,
}: {
  repo?: RepoRef;
  action: NonNullable<ReturnType<typeof doctorFix>["action"]>;
}) {
  const qc = useQueryClient();
  const agents = useAgentsToggle();
  const config = useConfigSet(repo?.root ?? "");
  const build = useMutation({
    mutationFn: ({ kind, root }: { kind: "init" | "refresh"; root: string }) =>
      kind === "init" ? startInit(root, repo?.name ?? root) : startOp({ kind, root }).then(() => undefined),
    onError: (e) => toast.error("Couldn’t start the build", { description: String(e) }),
  });
  const running = useOpStates().some(
    (o) => o.req.root === repo?.root && (o.req.kind === "refresh" || o.req.kind === "init") && o.status === "running",
  );
  if (action.kind === "agents" && !repo) {
    return (
      <Button
        variant="outline"
        size="sm"
        disabled={agents.isPending}
        onClick={() =>
          agents.mutate(true, { onSettled: () => void qc.invalidateQueries({ queryKey: keys.doctorMachine }) })
        }
      >
        {agents.isPending ? "Installing…" : "Install instructions"}
      </Button>
    );
  }
  if (!repo) return null;
  const { root } = repo;
  switch (action.kind) {
    case "cleanup":
      return <DoctorCleanup repo={repo} />;
    case "trash":
      return (
        <Button size="sm" variant="outline" asChild>
          <Link to="/trash">Review trash</Link>
        </Button>
      );
    case "limit":
      return (
        <Button
          size="sm"
          variant="outline"
          disabled={config.isPending}
          onClick={() =>
            config.mutate(
              {
                layer: "you",
                key: "nested_installs",
                value: action.value,
                layerLabel: `your settings for ${repo.name}`,
              },
              { onSuccess: () => void qc.invalidateQueries() },
            )
          }
        >
          {config.isPending ? "Saving…" : `Raise limit to ${action.value}`}
        </Button>
      );
    case "move":
      return (
        <Button size="sm" variant="outline" onClick={() => setUi({ moveClones: { root, name: repo.name } })}>
          Move clones…
        </Button>
      );
    case "init":
    case "refresh": {
      const kind = action.kind;
      const busy = running || build.isPending;
      return (
        <Button size="sm" variant="outline" disabled={busy} onClick={() => build.mutate({ kind, root })}>
          {busy ? (
            <>
              <Loader className="size-3.5 animate-spin" />
              Building…
            </>
          ) : kind === "init" ? (
            "Build golden image"
          ) : (
            "Refresh golden image"
          )}
        </Button>
      );
    }
  }
}
