import { useQueryClient } from "@tanstack/react-query";
import { KeyRound, Loader, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { PathCode } from "@/components/path-code";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { api } from "@/lib/api";
import { tildify } from "@/lib/format";
import { fstabFailure } from "@/lib/fstab";
import { startOp } from "@/lib/ops";
import { keys } from "@/lib/queries";
import { toast } from "@/lib/toast";
import type { FstabPlan } from "@/lib/types";
import { setUi, useUi } from "@/lib/ui";
import { TerminalCommands } from "./terminal-commands";

type Failure = { why: string; command: string };

/** Asks pkexec for the line; on failure keeps why and the command to run in a terminal. */
export function useFstabAdd(root: string) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const settle = async <T,>(f: () => Promise<T>) => {
    setBusy(true);
    try {
      return await f();
    } finally {
      setBusy(false);
      void qc.invalidateQueries({ queryKey: keys.fstabPlan(root) });
      void qc.invalidateQueries({ queryKey: keys.status(root) });
    }
  };
  /** True once /etc/fstab has the line. */
  const add = () =>
    settle(async () => {
      try {
        const failed = fstabFailure(await api.addFstabLine(root));
        setFailure(failed);
        return !failed;
      } catch (e) {
        setFailure({ why: String(e), command: "" });
        return false;
      }
    });
  /** After running the command by hand: true when /etc/fstab has the line now. */
  const recheck = () =>
    settle(async () => {
      const left = await api.fstabPlan(root).catch(() => null);
      if (left) toast.info("/etc/fstab has no line for this repo yet");
      return !left;
    });
  return { busy, failure, add, recheck };
}

/** What the line does, and what happens without it. */
export function FstabOffer({ plan, failure }: { plan: FstabPlan; failure: Failure | null }) {
  return (
    <div className="flex min-w-0 flex-col gap-3 text-[13px] leading-relaxed">
      <p>
        clove needs your password to add a line to <code className="rounded border bg-muted px-1">/etc/fstab</code> so
        clones live in <span className="font-mono">{tildify(plan.folder)}</span>.
      </p>
      <PathCode path={plan.line} />
      <p className="text-[12.5px] text-muted-foreground">
        Without it, your desktop mounts the repo’s volume under /run/media, and clones live there whatever “live in”
        says.
      </p>
      {failure && <FstabFailure failure={failure} />}
    </div>
  );
}

/** Why pkexec didn't add the line, and the command that adds it from a terminal. */
export function FstabFailure({ failure }: { failure: Failure }) {
  return (
    <div className="flex min-w-0 gap-2.5 rounded-lg border border-amber/30 bg-amber/[0.07] px-3 py-2.5 text-[12.5px]">
      <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber" />
      <div className="min-w-0 [overflow-wrap:anywhere]">
        <div className="font-medium">The line wasn’t added: {failure.why}.</div>
        {failure.command && (
          <>
            <div className="mt-1 text-muted-foreground">Run this in a terminal, then check again:</div>
            <TerminalCommands commands={[{ command: failure.command }]} />
          </>
        )}
      </div>
    </div>
  );
}

/**
 * The fstab offer with its buttons: add the line (the system asks for the
 * password), or go on without it. `next` runs once the line is in, or skipped.
 */
export function FstabStep({
  root,
  plan,
  next,
  cancel,
}: {
  root: string;
  plan: FstabPlan;
  next: () => void;
  cancel: () => void;
}) {
  const { busy, failure, add, recheck } = useFstabAdd(root);
  return (
    <>
      <div className="overflow-y-auto px-5 py-4">
        <FstabOffer plan={plan} failure={failure} />
      </div>
      <div className="flex shrink-0 items-center justify-end gap-2 border-t px-5 py-3">
        <Button variant="ghost" size="sm" className="mr-auto" disabled={busy} onClick={cancel}>
          Cancel
        </Button>
        <Button variant="ghost" size="sm" disabled={busy} onClick={next}>
          Use /run/media
        </Button>
        {failure?.command ? (
          <Button size="sm" disabled={busy} onClick={() => void recheck().then((ok) => ok && next())}>
            {busy && <Loader className="size-3.5 animate-spin" />}
            Check again
          </Button>
        ) : (
          <Button size="sm" autoFocus disabled={busy} onClick={() => void add().then((ok) => ok && next())}>
            {busy ? <Loader className="size-3.5 animate-spin" /> : <KeyRound className="size-3.5" />}
            {busy ? "Waiting for your password…" : "Add line"}
          </Button>
        )}
      </div>
    </>
  );
}

/** The fstab offer before a golden build started outside "Add repository" (a repo set up again). */
export function FstabDialog() {
  const req = useUi((s) => s.fstab);
  const close = () => setUi({ fstab: null });
  return (
    <Dialog open={!!req} onOpenChange={(o) => !o && close()}>
      <DialogContent width="lg" className="flex max-h-[calc(85dvh-1rem)] flex-col gap-0 bg-popover p-0">
        <DialogTitle className="px-5 pt-5 text-[17px] tracking-tight">
          Let clones live in {req && tildify(req.plan.folder)}?
        </DialogTitle>
        <DialogDescription className="sr-only">
          Adds the /etc/fstab line that mounts this repository's clones where its settings say, then builds its golden
          image.
        </DialogDescription>
        {req && (
          <FstabStep
            key={req.root}
            root={req.root}
            plan={req.plan}
            cancel={close}
            next={() => {
              close();
              startOp({ kind: "init", root: req.root }).catch((e) =>
                toast.error(`Could not set up ${req.name}`, { description: String(e) }),
              );
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
