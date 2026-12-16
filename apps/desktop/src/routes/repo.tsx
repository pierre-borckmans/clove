import { useQueryClient } from "@tanstack/react-query";
import { useParams, useSearch } from "@tanstack/react-router";
import { Copy, HardDrive, List, Network, Plus } from "lucide-react";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { PaneHeader } from "@/components/app-shell";
import { CloneList, CloneListSkeleton } from "@/components/clone-list";
import { DiskUsageView } from "@/components/disk-usage";
import { GoldenCard, GoldenCardSkeleton } from "@/components/golden-card";
import { GroupFilter, useGroupFilter } from "@/components/group-filter";
import { RepoGraph } from "@/components/repo-graph";
import { Segmented } from "@/components/segmented";
import { Shortcut } from "@/components/shortcut";
import { SuggestionsBadge } from "@/components/suggestions";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { WorktreeList } from "@/components/worktree-list";
import { api } from "@/lib/api";
import { tildify } from "@/lib/format";
import { setPrefs, usePrefs } from "@/lib/prefs";
import { checkPrs, copyPath, keys, useClones, useRepo, useStatus, useWorktrees } from "@/lib/queries";
import { withTransition } from "@/lib/transition";
import { passesFilter, setGroupFilter, setUi } from "@/lib/ui";

export type RepoView = "map" | "list" | "disk";

export function RepoPage() {
  const { view: asked, groups: askedGroups } = useSearch({ from: "/shell/repo/$repoId" });
  const { repoView } = usePrefs();
  const [view, setView] = useState<RepoView>(asked ?? repoView);
  const { repoId } = useParams({ from: "/shell/repo/$repoId" });
  // A link to a tab (the disk page's) picks it, even with the page already open.
  useEffect(() => {
    if (asked) setView(asked);
  }, [asked]);
  const { repo, isLoading, data: summaries } = useRepo(repoId);
  // As many placeholder rows as the repo has clones, once `repos` knows.
  const rows = Math.min(summaries?.find((r) => r.id === repoId)?.clones || 3, 8);
  const status = useStatus(repo?.root);
  const clones = useClones(repo?.root);
  const worktrees = useWorktrees(repo?.root);
  const qc = useQueryClient();
  // The list and the map show only the groups the header's filter picks.
  const filter = useGroupFilter(repo?.root);
  const shown = useMemo(() => clones.data?.filter((c) => passesFilter(filter, c.group)), [clones.data, filter]);
  const root = repo?.root;
  useEffect(() => {
    if (!root || !askedGroups) return;
    // A rewritten URL may come back with `~` escaped, or with the page's own query stuck on.
    const names = String(askedGroups)
      .split("?")[0]
      .split(",")
      .map((g: string) => {
        try {
          return decodeURIComponent(g);
        } catch {
          return g;
        }
      });
    setGroupFilter(root, names.filter(Boolean));
  }, [root, askedGroups]);

  useEffect(() => {
    const refetch = () => {
      // Ask git again rather than reuse what the backend remembers.
      void api.forgetCache().then(() => {
        void status.refetch();
        void clones.refetch();
        void worktrees.refetch();
      });
      if (repo) {
        void checkPrs(qc, repo.root, true).catch(() => {});
        void qc.invalidateQueries({ queryKey: keys.processes(repo.root) });
      }
    };
    window.addEventListener("clove:refetch", refetch);
    return () => window.removeEventListener("clove:refetch", refetch);
  }, [status, clones, worktrees, repo, qc]);

  if (!repo) {
    return (
      <>
        <PaneHeader>
          {isLoading ? (
            <>
              <Skeleton className="size-5 rounded-[5px]" />
              <Skeleton className="h-4 w-32" />
            </>
          ) : (
            <span>Repository not found</span>
          )}
        </PaneHeader>
        {isLoading ? (
          <Body golden={<GoldenCardSkeleton />} clones={<CloneListSkeleton rows={rows} />} />
        ) : (
          <div className="flex-1" />
        )}
      </>
    );
  }

  return (
    <>
      <header data-tauri-drag-region className="pane-header @container flex shrink-0 items-center">
        <div
          data-tauri-drag-region
          className="mx-auto flex min-h-[82px] w-full max-w-[1080px] items-center gap-2 px-6 @min-[760px]:gap-4 @min-[760px]:px-9 @min-[1500px]:max-w-[1440px]"
        >
          <div data-tauri-drag-region className="flex min-w-0 flex-1 flex-col items-start">
            <h1
              className="max-w-full truncate text-[25px] leading-tight font-semibold tracking-[-0.045em]"
              title={repo.name}
            >
              {repo.name}
            </h1>
            <button
              type="button"
              onClick={() => void copyPath(repo.root)}
              className="group mt-1 flex max-w-full items-center gap-1.5 rounded font-mono text-[11.5px] text-muted-foreground hover:text-bottle"
              title={`Copy path · ${repo.root}`}
            >
              <span className="truncate">{tildify(repo.root)}</span>
              <Copy className="size-3 shrink-0 opacity-0 group-hover:opacity-70" />
            </button>
          </div>
          <SuggestionsBadge root={repo.root} />
          {view !== "disk" && <GroupFilter root={repo.root} clones={clones.data ?? []} />}
          <Segmented
            label="Repository view"
            value={view}
            compactLabels
            transitionName="repo-view-tabs"
            options={[
              { value: "list", label: "List", icon: <List /> },
              { value: "map", label: "Map", icon: <Network /> },
              { value: "disk", label: "Disk", icon: <HardDrive /> },
            ]}
            // To the map: the map fades itself in, so skip the crossfade (it would
            // freeze that fade on a blank snapshot). Back to the list: crossfade.
            onChange={(next) => {
              if (next !== "disk") setPrefs({ repoView: next });
              if (next === "map") setView(next);
              else withTransition(() => setView(next));
            }}
          />
          <Button
            size="sm"
            className="h-[34px] gap-1.5 rounded-lg px-3 text-[13px] font-semibold"
            onClick={() => setUi({ newClone: { root: repo.root } })}
          >
            <Plus className="size-4" />
            New clone
            <Shortcut
              keys="mod+n"
              className="ml-1 hidden @min-[830px]:inline-flex [&_kbd]:border-current/15 [&_kbd]:bg-transparent [&_kbd]:text-current/75"
            />
          </Button>
        </div>
      </header>
      {view === "disk" ? (
        <Body golden={<DiskUsageView key={repo.root} root={repo.root} />} clones={null} />
      ) : view === "map" && status.data && shown ? (
        <RepoGraph key={repo.id} status={status.data} clones={shown} worktrees={worktrees.data ?? []} />
      ) : (
        <Body
          golden={status.data ? <GoldenCard key={repo.id} status={status.data} /> : <GoldenCardSkeleton />}
          clones={
            shown ? (
              <CloneList
                key={repo.id}
                root={repo.root}
                clones={shown}
                goldenGeneration={status.data?.golden?.generation ?? null}
              />
            ) : (
              <CloneListSkeleton rows={rows} />
            )
          }
          worktrees={worktrees.data && <WorktreeList root={repo.root} worktrees={worktrees.data} />}
        />
      )}
    </>
  );
}

function Body({ golden, clones, worktrees }: { golden: ReactNode; clones: ReactNode; worktrees?: ReactNode }) {
  return (
    // A container, so the list can use a wide pane (sidebar collapsed or not).
    <div className="@container min-h-0 flex-1 scroll-pt-[52px] overflow-y-auto">
      <div className="mx-auto flex max-w-[1080px] flex-col gap-8 px-6 pt-1 pb-24 @min-[760px]:px-9 @min-[1500px]:max-w-[1440px]">
        {golden}
        {clones}
        {worktrees}
      </div>
    </div>
  );
}
