// Linux: the /etc/fstab line that mounts a repo's volume at clone_root
// (clove_core::fstab). Without it udisks mounts it under /run/media.

import { api } from "./api";
import { startOp } from "./ops";
import type { FstabOutcome, LiveInDrift } from "./types";
import { setUi } from "./ui";

/** Builds the golden image, first offering the /etc/fstab line when the repo needs one. */
export async function startInit(root: string, name: string): Promise<void> {
  // A clove too old to know the command answers as macOS does: no line needed.
  const plan = await api.fstabPlan(root).catch(() => null);
  if (plan) setUi({ fstab: { root, name, plan } });
  else await startOp({ kind: "init", root });
}

/** The app can move the clones: /etc/fstab mounts the image at clone_root already, or has no line it would need to change. */
export function canMove(d: LiveInDrift): boolean {
  return !d.fstab_at || d.fstab_at === d.configured;
}

/** What to show after asking pkexec for the line; null when it is in /etc/fstab. */
export function fstabFailure(o: FstabOutcome): { why: string; command: string } | null {
  return o.outcome === "not_added" ? { why: o.why, command: o.command } : null;
}
