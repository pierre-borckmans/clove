import { useQueryClient } from "@tanstack/react-query";
import { TriangleAlert } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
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
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { api } from "@/lib/api";
import { CloveError } from "@/lib/errors";
import { toast } from "@/lib/toast";
import { setUi, useUi } from "@/lib/ui";
import { Segmented } from "./segmented";

type What = "clone" | "branch";

const WHAT = [
  { value: "clone", label: "Clone" },
  { value: "branch", label: "Branch only" },
] as const;

/** As clove_core::repo::sanitize_name: what the name will really be. */
function sanitize(s: string) {
  return s.replace(/[^A-Za-z0-9._-]/g, "-").replace(/^[-.]+|[-.]+$/g, "");
}

/**
 * Renames one clone (`clove rename`). The folder moves, so processes working
 * in the clone would lose their working directory: clove refuses and names
 * them, and "Rename anyway" passes force. "Branch only" renames just the
 * branch (`clove rename <clone> --branch <b>`), which disturbs nothing.
 */
export function RenameCloneDialog() {
  const rename = useUi((s) => s.rename);
  const qc = useQueryClient();
  const c = rename?.clone;
  const [what, setWhat] = useState<What>("clone");
  const [name, setName] = useState("");
  const [branch, setBranch] = useState("");
  const [keepBranch, setKeepBranch] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inUse, setInUse] = useState(false);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (rename) {
      setWhat("clone");
      setName(rename.clone.name);
      setBranch(rename.clone.branch ?? "");
      setKeepBranch(false);
      setError(null);
      setInUse(false);
      setBusy(false);
      // After the dialog's own focus handling.
      requestAnimationFrame(() => input.current?.select());
    }
  }, [rename]);

  const target = sanitize(name.trim());
  const newBranch = branch.trim();
  const branchOnly = what === "branch" && !!c?.branch;
  const ready = branchOnly
    ? !!newBranch && !/\s/.test(newBranch) && newBranch !== c?.branch
    : !!target && target !== c?.name;
  const close = () => setUi({ rename: null });

  const pick = (w: What) => {
    setWhat(w);
    setError(null);
    setInUse(false);
    requestAnimationFrame(() => input.current?.select());
  };

  const submitBranch = async () => {
    if (!rename || !ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      const done = await api.renameBranch(rename.root, rename.clone.name, newBranch);
      close();
      toast.success(`Renamed branch ${done.old_branch} → ${done.clone.branch}`, {
        description: done.pushed
          ? `${done.pushed} keeps the old name, and so does any pull request from it.`
          : undefined,
      });
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
      void qc.invalidateQueries();
    }
  };

  const submit = async (force: boolean) => {
    if (branchOnly) return submitBranch();
    if (!rename || !ready || busy) return;
    setBusy(true);
    setError(null);
    setInUse(false);
    try {
      const done = await api.rename(rename.root, rename.clone.name, name.trim(), keepBranch, force);
      close();
      const note =
        done.branch_renamed && done.old_branch && done.clone.branch
          ? `Branch ${done.old_branch} → ${done.clone.branch}.`
          : done.branch_note
            ? `${done.branch_note.charAt(0).toUpperCase()}${done.branch_note.slice(1)}.`
            : undefined;
      toast.success(`Renamed ${done.from} to ${done.clone.name}`, { description: note });
    } catch (e) {
      setError(String(e));
      setInUse(e instanceof CloveError && e.kind === "in_use");
    } finally {
      setBusy(false);
      void qc.invalidateQueries();
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submit(false);
  };

  return (
    <AlertDialog open={!!rename} onOpenChange={(o) => !o && close()}>
      <AlertDialogContent width="md" className="gap-5">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-[15px]">
            Rename <span className="font-mono">{c?.name}</span>
          </AlertDialogTitle>
          <AlertDialogDescription className="text-[13px] leading-relaxed">
            {branchOnly
              ? "Only the branch gets a new name. The clone keeps its name and folder, so what works in it carries on. If the branch was pushed, the remote branch and any pull request keep the old name."
              : c?.placed
                ? "It stays in the folder it was made in (clove new --path); its disk image and git registration move to the new name."
                : "Its folder, disk image and git registration move to the new name, so its path changes."}
          </AlertDialogDescription>
        </AlertDialogHeader>

        {c?.branch && (
          <div className="flex">
            <Segmented label="What to rename" value={what} options={WHAT} onChange={pick} />
          </div>
        )}

        <form onSubmit={onSubmit} className="flex flex-col gap-1.5">
          {branchOnly ? (
            <Input
              ref={input}
              value={branch}
              onChange={(e) => {
                setBranch(e.target.value);
                setError(null);
              }}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              aria-label="New branch name"
              aria-invalid={!!error || /\s/.test(newBranch)}
              className="font-mono text-[13px]"
            />
          ) : (
            <Input
              ref={input}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              aria-label="New name"
              aria-invalid={!!error || (!!name.trim() && !target)}
              className="font-mono text-[13px]"
            />
          )}
          {!branchOnly && target && target !== name.trim() && (
            <span className="text-[12px] text-muted-foreground">
              It will be named <span className="font-mono">{target}</span>.
            </span>
          )}
        </form>

        {c?.branch && !branchOnly && (
          <label className="flex items-center justify-between gap-4 rounded-lg border px-3 py-2.5">
            <span className="text-[13px]">
              Keep branch <span className="font-mono text-[12.5px]">{c.branch}</span> as it is
              <span className="block text-[12px] text-muted-foreground">
                Otherwise it follows the new name when it was named after the clone and was never pushed.
              </span>
            </span>
            <Switch checked={keepBranch} onCheckedChange={setKeepBranch} />
          </label>
        )}

        {error && (
          <div className="flex gap-2.5 rounded-lg border border-amber/30 bg-amber/[0.07] px-3 py-2.5 text-[12.5px] leading-relaxed">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber" />
            <div className="selectable">{error}</div>
          </div>
        )}

        <AlertDialogFooter>
          <AlertDialogCancel className="h-8 text-[13px]">Cancel</AlertDialogCancel>
          {inUse ? (
            <Button variant="destructive" className="h-8 text-[13px]" disabled={busy} onClick={() => void submit(true)}>
              Rename anyway
            </Button>
          ) : (
            <Button className="h-8 text-[13px]" disabled={busy || !ready} onClick={() => void submit(false)}>
              Rename
            </Button>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
