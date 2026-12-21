import { Loader, TriangleAlert } from "lucide-react";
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
import { Switch } from "@/components/ui/switch";
import { needsForce, risks } from "@/lib/deinit";
import { plural, tildify } from "@/lib/format";
import { canMove } from "@/lib/fstab";
import { startOp } from "@/lib/ops";
import { useDeinitPlan, useFstabPlan, useStatus } from "@/lib/queries";
import { toast } from "@/lib/toast";
import { setUi, useUi } from "@/lib/ui";
import { FstabFailure, useFstabAdd } from "./fstab-step";

/**
 * Linux: clones live where the repo's volume first mounted (udisks picks
 * /run/media), not in clone_root. Moving them deletes every clone and the
 * golden image, then builds it again there (clove_core::Clove::move_live_in),
 * so it refuses while a clone holds work and asks to confirm the deletion.
 */
export function MoveClonesDialog() {
  const req = useUi((s) => s.moveClones);
  return (
    <AlertDialog open={!!req} onOpenChange={(o) => !o && setUi({ moveClones: null })}>
      <AlertDialogContent width="lg" className="gap-5">
        {req && <MoveBody key={req.root} root={req.root} name={req.name} />}
      </AlertDialogContent>
    </AlertDialog>
  );
}

function MoveBody({ root, name }: { root: string; name: string }) {
  const status = useStatus(root);
  const plan = useDeinitPlan(root);
  const fstab = useFstabPlan(root);
  const add = useFstabAdd(root);
  const [sure, setSure] = useState(false);
  const d = status.data?.live_in_drift ?? null;
  const p = plan.data;
  const risky = p ? needsForce(p) : [];
  const needLine = !!fstab.data;
  const movable = !!d && canMove(d);
  const n = p?.clones.length ?? 0;
  const ready = movable && !!p && risky.length === 0 && (sure || n === 0) && !fstab.isLoading && !add.busy;

  const go = async () => {
    if (needLine && !(await add.add())) return;
    setUi({ moveClones: null });
    startOp({ kind: "move_live_in", root }).catch((e) =>
      toast.error(`Could not move the clones of ${name}`, { description: String(e) }),
    );
  };

  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle className="text-[15px]">
          Move the clones of <span className="font-mono">{name}</span>?
        </AlertDialogTitle>
        <AlertDialogDescription className="w-full min-w-0 text-[13px] leading-relaxed [overflow-wrap:anywhere]">
          {d ? (
            <>
              Clones live in <span className="font-mono">{tildify(d.actual)}</span>, where the repo’s volume first
              mounted, not in <span className="font-mono">{tildify(d.configured)}</span> as “live in” says.
            </>
          ) : status.isLoading ? (
            "Checking where clones live…"
          ) : (
            "Clones already live where “live in” says."
          )}
        </AlertDialogDescription>
      </AlertDialogHeader>

      {d && !movable && (
        <p className="rounded-lg border border-amber/30 bg-amber/[0.07] px-3 py-2.5 text-[12.5px] leading-relaxed [overflow-wrap:anywhere]">
          /etc/fstab already mounts this repo’s image at <span className="font-mono">{tildify(d.fstab_at ?? "")}</span>.
          To move the clones: {d.fix}.
        </p>
      )}

      {d && movable && (
        <div className="flex min-w-0 flex-col gap-3 text-[12.5px] leading-relaxed">
          <ol className="list-decimal space-y-1 pl-5">
            {needLine && (
              <li>
                Add a line to <code className="rounded border bg-muted px-1">/etc/fstab</code> so the volume mounts in{" "}
                {tildify(d.configured)}. clove asks for your password.
              </li>
            )}
            <li>
              Delete {p ? plural(n, "clone") : "the clones"} and the golden image. Branches and their commits stay.
            </li>
            <li>Build the golden image again; new clones go in {tildify(d.configured)}.</li>
          </ol>
          {needLine && fstab.data && <PathCode path={fstab.data.line} />}
          {plan.error && <div className="font-mono text-[12px] text-destructive">{String(plan.error)}</div>}
          {!p && !plan.error && (
            <div className="flex items-center gap-2 text-muted-foreground">
              <Loader className="size-3.5 animate-spin" /> Checking the clones for uncommitted and unpushed work…
            </div>
          )}
          {risky.length > 0 && (
            <div className="flex min-w-0 gap-2.5 rounded-lg border border-amber/30 bg-amber/[0.07] px-3 py-2.5">
              <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber" />
              <div className="min-w-0">
                <div className="font-medium">
                  {risky.length === 1
                    ? `${risky[0].name} holds work that only exists there, or is in use.`
                    : `${risky.length} clones hold work that only exists there, or are in use.`}{" "}
                  Commit and push it, or remove {risky.length === 1 ? "that clone" : "those clones"}, then move.
                </div>
                <ul className="selectable mt-1 max-h-32 overflow-y-auto text-muted-foreground">
                  {risky.map((c) => (
                    <li key={c.name} className="[overflow-wrap:anywhere]">
                      <span className="font-mono">{c.name}</span>: {risks(c).join(" · ")}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
          {p && risky.length === 0 && n > 0 && (
            <label className="flex items-start gap-2 text-muted-foreground">
              <Switch checked={sure} onCheckedChange={setSure} className="mt-0.5 scale-[0.8]" />
              Delete {plural(n, "clone")} to move them; none holds uncommitted or unpushed work
            </label>
          )}
          {add.failure && <FstabFailure failure={add.failure} />}
        </div>
      )}

      <AlertDialogFooter>
        <AlertDialogCancel className="h-8 text-[13px]" disabled={add.busy}>
          Cancel
        </AlertDialogCancel>
        <Button variant="destructive" className="h-8 text-[13px]" disabled={!ready} onClick={() => void go()}>
          {add.busy && <Loader className="size-3.5 animate-spin" />}
          {add.busy ? "Waiting for your password…" : "Move clones"}
        </Button>
      </AlertDialogFooter>
    </>
  );
}
