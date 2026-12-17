import { useMutation, useMutationState, useQueryClient } from "@tanstack/react-query";
import { GitBranch, Loader2, RotateCcw, Trash2, X } from "lucide-react";
import { useState } from "react";
import { PageTitle, PaneHeader } from "@/components/app-shell";
import { Empty } from "@/components/empty";
import { RepoMark } from "@/components/repo-color";
import { TerminalCommands } from "@/components/terminal-commands";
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
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { bytes, since } from "@/lib/format";
import { activeMachine, useMachine } from "@/lib/machine";
import { keys, useTrash } from "@/lib/queries";
import { restoreFromTrash } from "@/lib/restore";
import { toast } from "@/lib/toast";
import { byRepo, expiresIn, isNameClash, measuring, REMOVED_BY, restoreAsName, totalBytes } from "@/lib/trash";
import type { TrashRow } from "@/lib/types";
import { cn } from "@/lib/utils";

/** What to confirm: one entry, or a repo's whole trash. */
type Confirm = { kind: "one"; row: TrashRow } | { kind: "all"; root: string; repo: string; rows: TrashRow[] };

function usePendingPurges() {
  const machine = useMachine();
  return useMutationState({
    filters: { mutationKey: ["trash-purge", machine], status: "pending" },
    select: (mutation) => mutation.state.variables as Confirm,
  });
}

function deleting(c: Confirm, root: string, id?: string) {
  return c.kind === "all" ? c.root === root : c.row.root === root && (!id || c.row.id === id);
}

function usePurge() {
  const qc = useQueryClient();
  const machine = useMachine();
  return useMutation({
    mutationKey: ["trash-purge", machine],
    mutationFn: async (c: Confirm) => {
      const root = c.kind === "one" ? c.row.root : c.root;
      let id: string | number | undefined;
      const slow = setTimeout(() => {
        id = toast.loading(c.kind === "one" ? `Deleting ${c.row.name}…` : `Emptying trash for ${c.repo}…`);
      }, 600);
      try {
        const deleted = c.kind === "one" ? await api.purgeTrash(root, c.row.id) : await api.emptyTrash(root);
        if (machine === activeMachine()) {
          const ids = new Set(deleted.map((item) => item.id));
          qc.setQueryData<TrashRow[]>(keys.trash, (rows) =>
            rows?.filter((row) => row.root !== root || !ids.has(row.id)),
          );
        }
        const subject = c.kind === "one" ? c.row.name : `${deleted.length} clone${deleted.length === 1 ? "" : "s"}`;
        toast.success(deleted.length ? `Deleted ${subject} for good` : "Trash was already empty", {
          id,
          description: deleted.length && !measuring(deleted) ? `Freed ${bytes(totalBytes(deleted))}` : undefined,
        });
      } catch (e) {
        toast.error("Could not delete from the trash", { id, description: String(e) });
        throw e;
      } finally {
        clearTimeout(slow);
        for (const queryKey of [
          keys.history,
          keys.status(root),
          keys.stats,
          keys.diskUsage(root),
          keys.diskUsageAll,
          keys.deinitPlan(root),
        ]) {
          void qc.invalidateQueries({ queryKey });
        }
        await qc.invalidateQueries({ queryKey: keys.trash });
      }
    },
  });
}

function TrashProgress({ children }: { children: string }) {
  return (
    <span
      role="status"
      className="inline-flex shrink-0 items-center gap-2 rounded-md bg-bottle-soft px-2.5 py-1 text-[12px] font-medium text-bottle"
    >
      <Loader2 className="size-3.5 animate-spin" aria-hidden />
      {children}
    </span>
  );
}

/** `clove trash --all-repos`: removed clones that can still come back, with their files. */
export function TrashPage() {
  const { data, isLoading } = useTrash();
  const purge = usePurge();
  const pending = usePendingPurges();
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const rows = data ?? [];
  const groups = byRepo(rows);
  const now = Date.now() / 1000;

  return (
    <>
      <PaneHeader>
        <PageTitle icon={<Trash2 />}>Trash</PageTitle>
        <span className="text-[12.5px] text-muted-foreground">
          Restore clones and their files before they expire{rows.length ? ` · ${bytes(totalBytes(rows))} held` : ""}
        </span>
        <div data-tauri-drag-region className="h-full flex-1" />
      </PaneHeader>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-[860px] flex-col gap-4 px-6 pt-5 pb-16">
          {isLoading ? (
            <Skeleton className="h-40 rounded-xl" />
          ) : groups.length === 0 ? (
            <div className="rounded-xl border border-dashed">
              <Empty icon={<Trash2 />} title="The trash is empty">
                You can restore removed clones from here, including their uncommitted changes and ignored files.
              </Empty>
            </div>
          ) : (
            groups.map((g) => {
              const emptying = pending.some((c) => c.kind === "all" && c.root === g.root);
              return (
                <section key={g.root} className="overflow-hidden rounded-xl border bg-card">
                  <div className="flex items-center gap-2.5 border-b px-5 py-4">
                    <RepoMark root={g.root} name={g.repo} />
                    <span className="text-[16px] font-semibold tracking-tight">{g.repo}</span>
                    <span className="text-[12px] text-muted-foreground tabular-nums">
                      {g.rows.length} clone{g.rows.length === 1 ? "" : "s"} · {bytes(totalBytes(g.rows))}
                    </span>
                    <div className="flex-1" />
                    {emptying ? (
                      <TrashProgress>Emptying trash…</TrashProgress>
                    ) : (
                      <Button
                        variant="ghost"
                        size="xs"
                        disabled={pending.some((c) => deleting(c, g.root))}
                        className="text-muted-foreground"
                        onClick={() => setConfirm({ kind: "all", root: g.root, repo: g.repo, rows: g.rows })}
                      >
                        <Trash2 /> Empty trash
                      </Button>
                    )}
                  </div>
                  <ul aria-busy={emptying} className="transition-opacity aria-busy:opacity-55">
                    {g.rows.map((r) => (
                      <TrashEntryRow
                        key={r.id}
                        row={r}
                        now={now}
                        emptying={emptying}
                        purging={!emptying && pending.some((c) => deleting(c, r.root, r.id))}
                        onDelete={() => setConfirm({ kind: "one", row: r })}
                      />
                    ))}
                  </ul>
                </section>
              );
            })
          )}
          <details className="text-[12px] leading-relaxed text-muted-foreground">
            <summary className="mb-2 w-fit hover:text-bottle">When does clove empty the trash?</summary>
            <p>
              The background service deletes each clone after{" "}
              <code className="rounded bg-muted px-1 py-0.5 text-foreground">trash.keep</code> (one day by default). If
              free space falls below{" "}
              <code className="rounded bg-muted px-1 py-0.5 text-foreground">trash.min_free</code>, the oldest clones go
              first.
            </p>
            <TerminalCommands
              commands={[
                { command: "clove trash", hint: "List removed clones" },
                { command: "clove restore NAME", hint: "Restore a clone by name" },
                { command: "clove gc", hint: "Preview cleanup" },
                { command: "clove trash empty", hint: "Permanently empty this repo’s trash" },
              ]}
            />
          </details>
        </div>
      </div>
      <AlertDialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent width="sm" className="gap-5">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-[15px]">
              {confirm?.kind === "one" ? (
                <>
                  Delete <span className="font-mono">{confirm.row.name}</span> for good?
                </>
              ) : (
                `Empty the trash of ${confirm?.repo}?`
              )}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-[13px] leading-relaxed">
              {confirm?.kind === "one"
                ? `Its files, uncommitted ones included, can't come back after.${confirm.row.bytes === undefined ? "" : ` Frees ${bytes(confirm.row.bytes)}.`}`
                : confirm
                  ? `${confirm.rows.length} removed clone${confirm.rows.length === 1 ? "" : "s"} can't come back after.${measuring(confirm.rows) ? "" : ` Frees ${bytes(totalBytes(confirm.rows))}.`}`
                  : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-8 text-[13px]">Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              className="h-8 text-[13px]"
              onClick={() => confirm && purge.mutate(confirm)}
            >
              {confirm?.kind === "one" ? "Delete" : "Empty trash"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function TrashEntryRow({
  row: r,
  now,
  emptying,
  purging,
  onDelete,
}: {
  row: TrashRow;
  now: number;
  emptying: boolean;
  purging: boolean;
  onDelete: () => void;
}) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  // Set when the name is taken now: restore under this one instead.
  const [asName, setAsName] = useState<string | null>(null);

  const restore = async () => {
    setBusy(true);
    try {
      await api.restoreTrash(r.root, r.id, asName);
      toast.success(`${asName ?? r.name} is back`);
      setAsName(null);
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      if (isNameClash(message) && asName === null) setAsName(restoreAsName(r.name, []));
      else toast.error(`Could not restore ${r.name}`, { description: message });
    } finally {
      setBusy(false);
      void qc.invalidateQueries();
    }
  };

  return (
    <li className="flex items-center gap-3 border-b px-5 py-4 text-[13px] last:border-b-0">
      <span className={cn("size-1.5 shrink-0 rounded-full", r.by === "auto-prune" ? "bg-amber" : "bg-faint")} />
      <span className="w-[72px] shrink-0 text-[12px] text-faint">{since(r.at)}</span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate">
          <span className={r.by === "auto-prune" ? "text-amber" : "text-muted-foreground"}>{REMOVED_BY[r.by]} </span>
          <span className="font-medium">{r.name}</span>
          {r.reason && <span className="text-faint"> · {r.reason}</span>}
        </span>
        <span className="flex min-w-0 items-center gap-1.5 truncate text-[12px] text-muted-foreground">
          <GitBranch className="size-3 shrink-0 text-faint" />
          <span className="truncate font-mono text-[11.5px]">{r.branch ?? "detached"}</span>
          {r.branch && r.branch_deleted && <span className="text-faint">(deleted, comes back)</span>}
          {r.checkpoints > 0 && (
            <span className="text-faint">
              · {r.checkpoints} checkpoint{r.checkpoints === 1 ? "" : "s"}
            </span>
          )}
          <span className="text-faint">· {expiresIn(r.expires_at, now)}</span>
        </span>
      </span>
      {r.bytes === undefined ? (
        <span className="calm-in shrink-0 text-[11px] text-faint">measuring</span>
      ) : (
        <span className="shrink-0 font-mono text-[12px] text-muted-foreground tabular-nums">{bytes(r.bytes)}</span>
      )}
      {purging ? (
        <TrashProgress>Deleting…</TrashProgress>
      ) : asName !== null ? (
        <form
          inert={emptying}
          className="flex shrink-0 items-center gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            void restore();
          }}
        >
          <Tip content={`A clone named ${r.name} exists now`}>
            <span className="text-[12px] text-amber">name taken, as</span>
          </Tip>
          <Input
            autoFocus
            value={asName}
            onChange={(e) => setAsName(e.target.value)}
            className="h-6 w-[150px] font-mono text-[12px]"
          />
          <Button type="submit" size="xs" disabled={busy || !asName.trim()}>
            Restore
          </Button>
          <Tip content="Cancel">
            <Button type="button" variant="ghost" size="icon-xs" aria-label="Cancel" onClick={() => setAsName(null)}>
              <X />
            </Button>
          </Tip>
        </form>
      ) : (
        <>
          <Button size="xs" variant="outline" disabled={busy || emptying} onClick={() => void restore()}>
            <RotateCcw /> Restore
          </Button>
          <Tip content="Delete for good">
            <Button
              size="icon-xs"
              variant="ghost"
              className="text-muted-foreground"
              disabled={busy || emptying}
              aria-label={`Delete ${r.name} for good`}
              onClick={onDelete}
            >
              <Trash2 />
            </Button>
          </Tip>
        </>
      )}
    </li>
  );
}

/** A history row's way back: the clone with its files, while it is still in the trash. */
export function RestoreButton({ root, id, name }: { root: string; id: string; name: string }) {
  const qc = useQueryClient();
  const pending = usePendingPurges();
  return (
    <Tip content="Bring the clone back with its files, from the trash">
      <Button
        disabled={pending.some((c) => deleting(c, root, id))}
        size="xs"
        variant="outline"
        className="shrink-0"
        onClick={() => void restoreFromTrash(qc, root, id, name)}
      >
        <RotateCcw /> Restore
      </Button>
    </Tip>
  );
}
