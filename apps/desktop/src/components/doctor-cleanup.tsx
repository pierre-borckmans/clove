import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader } from "lucide-react";
import { useState } from "react";
import { PathCode } from "@/components/path-code";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { missingTrashFolder } from "@/lib/doctor";
import { useMachine } from "@/lib/machine";
import { keys, openIn, useStatus } from "@/lib/queries";
import { toast } from "@/lib/toast";
import type { RepoRef } from "@/lib/types";

export function DoctorCleanup({ repo }: { repo: RepoRef }) {
  const { root } = repo;
  const [open, setOpen] = useState(false);
  const local = !useMachine();
  const qc = useQueryClient();
  const preview = useQuery({
    queryKey: keys.gc(root),
    queryFn: () => api.gc(root, false),
    enabled: open,
    staleTime: 0,
    refetchOnWindowFocus: false,
  });
  const actions = preview.data ?? [];
  const manual = actions.some(missingTrashFolder);
  const canApply = actions.some((a) => !missingTrashFolder(a));
  const folder = useStatus(open && manual ? root : undefined).data?.state;
  const cleanup = useMutation({
    mutationFn: async () => {
      const current = await api.gc(root, false);
      if (current.join("\n") !== actions.join("\n")) {
        qc.setQueryData(keys.gc(root), current);
        throw new Error("The cleanup list changed. Review it again before applying.");
      }
      return api.gc(root, true);
    },
    onSuccess: async () => {
      setOpen(false);
      toast.success(`Cleanup finished for ${repo.name}`);
      await qc.invalidateQueries();
    },
  });
  const busy = cleanup.isPending;
  return (
    <>
      <Button
        size="sm"
        variant="outline"
        onClick={() => {
          cleanup.reset();
          setOpen(true);
        }}
      >
        Review cleanup
      </Button>
      <AlertDialog
        open={open}
        onOpenChange={(v) => {
          if (!busy) setOpen(v);
        }}
      >
        <AlertDialogContent className="gap-4">
          <AlertDialogHeader>
            <AlertDialogTitle>Cleanup for {repo.name}</AlertDialogTitle>
            <AlertDialogDescription>
              {preview.isFetching
                ? "Checking for leftovers…"
                : preview.error
                  ? String(preview.error)
                  : canApply
                    ? "Review these changes before continuing. Deletions are permanent."
                    : manual
                      ? "Clove can’t recover the missing clone folder. Cleanup leaves the entry untouched."
                      : "There’s nothing left to clean up."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {!preview.isFetching && !preview.error && actions.length > 0 && (
            <>
              <ul className="selectable max-h-[34vh] divide-y overflow-auto rounded-lg border bg-card text-[13px] [overflow-wrap:anywhere]">
                {actions.map((a) => {
                  const path = a.match(/^(remove empty mount point) (\/.+)$/);
                  return (
                    <li key={a} className="px-3 py-2.5 first-letter:uppercase">
                      {path ? (
                        <>
                          {path[1]}
                          <PathCode path={path[2]} className="mt-1" />
                        </>
                      ) : (
                        a
                      )}
                    </li>
                  );
                })}
              </ul>
              {manual && folder && (
                <div className="space-y-2">
                  <PathCode path={`${folder}/trash`} />
                  {local && (
                    <Button variant="outline" size="sm" onClick={() => void openIn(`${folder}/trash`, "finder")}>
                      Open trash folder
                    </Button>
                  )}
                </div>
              )}
            </>
          )}
          {cleanup.error && (
            <p role="alert" className="text-[13px] text-destructive">
              {String(cleanup.error)}
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>{canApply ? "Cancel" : "Close"}</AlertDialogCancel>
            {canApply && !preview.isFetching && !preview.error && (
              <Button variant="destructive" disabled={busy} onClick={() => cleanup.mutate()}>
                {busy && <Loader className="size-4 animate-spin" />}
                {busy ? "Cleaning up…" : "Apply cleanup"}
              </Button>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
