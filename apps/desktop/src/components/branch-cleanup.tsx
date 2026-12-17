import { useMutation, useQueryClient } from "@tanstack/react-query";
import { GitBranch, Loader, Trash2 } from "lucide-react";
import { useState } from "react";
import { Tip } from "@/components/tip";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { branchOutcome, byGrade, isPicked, pickedNames } from "@/lib/cleanup";
import { plural, since } from "@/lib/format";
import { keys } from "@/lib/queries";
import { toast } from "@/lib/toast";
import type { BranchCheck, BranchGrade, Cleanup, RepoSummary } from "@/lib/types";
import { cn } from "@/lib/utils";

const GRADES: Record<BranchGrade, { tone: string; tip: string }> = {
  exact: { tone: "bg-sage/15 text-sage", tip: "The base has every file it changed, as it left them" },
  empty: { tone: "bg-muted text-muted-foreground", tip: "No commits the base lacks" },
  likely: {
    tone: "bg-amber/15 text-amber",
    tip: "Its change seems to be in the base; read the proof before ticking it",
  },
};

/**
 * Local branches no worktree has checked out, for the user to pick: never
 * deleted on their own. `stale`: the last check, shown while a fresh one runs.
 */
export function BranchCleanup({
  repo,
  branches,
  stale = false,
}: {
  repo: RepoSummary;
  branches: BranchCheck[];
  stale?: boolean;
}) {
  const qc = useQueryClient();
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const [confirming, setConfirming] = useState(false);
  const names = pickedNames(branches, toggled);
  const remove = useMutation({
    mutationFn: (names: string[]) => api.removeBranches(repo.root, names),
    onSuccess: (done) => {
      const drop = (c: Cleanup | null | undefined) =>
        c && { ...c, branches: c.branches.filter((b) => !done.removed.includes(b.branch)) };
      qc.setQueryData(keys.cleanup(repo.root), drop);
      qc.setQueryData(keys.cleanupCached(repo.root), drop);
      setToggled({});
      const { title, description, warn } = branchOutcome(repo.name, done);
      (warn ? toast.warning : toast.success)(title, {
        id: `branches:${repo.root}`,
        description,
        duration: warn ? Number.POSITIVE_INFINITY : undefined,
      });
    },
    onError: (e) => toast.error(`Deleting branches in ${repo.name} failed`, { description: String(e) }),
    onSettled: () =>
      qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== "cleanup" || q.queryKey[1] === repo.root }),
  });
  if (branches.length === 0) return null;

  return (
    <>
      <div className="flex items-center gap-3 bg-bottle-soft/60 px-5 py-2 text-[13px]">
        <span className="font-medium text-bottle">Local branches</span>
        <span className="text-[12px] text-muted-foreground">No worktree has them checked out</span>
        <div className="flex-1" />
        <Button
          variant="destructive"
          size="sm"
          className="h-7 gap-1.5 text-[12.5px]"
          disabled={stale || names.length === 0 || remove.isPending}
          onClick={() => setConfirming(true)}
        >
          {remove.isPending ? <Loader className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />}
          Delete {plural(names.length, "branch", "branches")}
        </Button>
      </div>
      <BranchList
        branches={branches}
        toggled={toggled}
        onToggle={(b, on) => setToggled((t) => ({ ...t, [b.branch]: on }))}
      />
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent width="md" className="gap-5">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-[15px]">
              Delete {plural(names.length, "branch", "branches")} in {repo.name}?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-[13px] leading-relaxed">
              Clove judges each one again first and keeps any it can no longer prove is in the base. History keeps the
              command that brings each back.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <ul className="selectable max-h-44 overflow-auto rounded-lg border px-3 py-2 font-mono text-[12.5px] leading-relaxed">
            {names.map((n) => (
              <li key={n} className="truncate">
                {n}
              </li>
            ))}
          </ul>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-8 text-[13px]">Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" className="h-8 text-[13px]" onClick={() => remove.mutate(names)}>
              Delete {plural(names.length, "branch", "branches")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export function BranchList({
  branches,
  toggled,
  onToggle,
}: {
  branches: BranchCheck[];
  toggled: Record<string, boolean>;
  onToggle: (b: BranchCheck, on: boolean) => void;
}) {
  return (
    <ul aria-label="Local branches">
      {byGrade(branches).map((b) => (
        <li
          key={b.branch}
          className="grid grid-cols-[16px_minmax(0,200px)_64px_minmax(0,1fr)_72px] items-start gap-3 border-b px-4 py-2.5 last:border-b-0"
        >
          <input
            type="checkbox"
            className="mt-[3px] size-3.5 accent-bottle"
            aria-label={`Delete ${b.branch}`}
            checked={isPicked(b, toggled)}
            onChange={(e) => onToggle(b, e.currentTarget.checked)}
          />
          <Tip content={b.upstream ? `${b.branch} at ${b.head}, tracks ${b.upstream}` : `${b.branch} at ${b.head}`}>
            <span className="flex min-w-0 items-center gap-1.5 text-[13px] font-medium">
              <GitBranch className="size-3.5 shrink-0 text-faint" />
              <span className="truncate font-mono text-[12.5px]">{b.branch}</span>
            </span>
          </Tip>
          <Tip content={GRADES[b.grade].tip}>
            <span
              className={cn(
                "w-fit rounded-full px-2 py-px text-[11.5px] font-medium leading-[18px]",
                GRADES[b.grade].tone,
              )}
            >
              {b.grade}
            </span>
          </Tip>
          <span className="selectable text-[12.5px] text-muted-foreground">{b.proof}</span>
          <Tip content={new Date(b.touched_at * 1000).toLocaleString()}>
            <span className="text-right text-[12px] text-faint tabular-nums">{since(b.touched_at)}</span>
          </Tip>
        </li>
      ))}
    </ul>
  );
}
