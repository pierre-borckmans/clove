import type { Check } from "./types";

type Fix = {
  summary?: string;
  command?: string;
  advice?: string;
  action?: { kind: "limit"; value: string } | { kind: "cleanup" | "trash" | "refresh" | "init" | "agents" | "move" };
};

export function doctorFix({ name, level, fix, detail }: Check): Fix {
  if (!fix || level === "ok") return {};
  if (name === "nested installs") {
    const match =
      /^clove config set nested_installs ([1-9]\d{0,9})(?: \(or add \[\[add_step\]\] entries for the ones you work on\))?$/.exec(
        fix,
      );
    if (match && Number(match[1]) <= 0xffffffff) {
      const current = /nested_installs \((\d+)\)/.exec(detail)?.[1];
      return {
        summary: `Clove skipped dependencies for nested projects over the limit${current ? ` of ${current}` : ""}. Raising it affects only your setup for this repository.`,
        command: `clove config set nested_installs ${match[1]}`,
        advice: "To include only selected projects, add an [[add_step]] entry for each one.",
        action: { kind: "limit", value: match[1] },
      };
    }
  }
  if (name === "leftovers" && fix === "clove gc --apply") {
    return {
      summary: missingTrashFolder(detail)
        ? "A trash entry lost its clone folder. Clove leaves it untouched for manual review."
        : "Review what Clove can recover or remove in this repository.",
      command: fix,
      action: { kind: "cleanup" },
    };
  }
  if (name === "agents" && fix === "clove agents install") return { command: fix, action: { kind: "agents" } };
  if (name === "trash" && fix === "clove trash empty") return { command: fix, action: { kind: "trash" } };
  if (name === "golden") {
    if (fix === "clove init") return { command: fix, action: { kind: "init" } };
    if (fix === "clove refresh" || fix.startsWith("clove refresh (or let the next ")) {
      return {
        command: "clove refresh",
        action: { kind: "refresh" },
        advice: fix.length > 13 ? "You can also let the next clone start a refresh." : undefined,
      };
    }
  }
  // Linux: clones drifted from clone_root (clove_core::live_in).
  if (name === "live in") return { advice: fix, action: { kind: "move" } };
  if (name === "spare clone" && fix.startsWith("clove spare (tries again)"))
    return { command: "clove spare", advice: "To stop keeping a spare, turn off spare in Settings." };
  return /^(clove [a-z-]+|sudo [^\n]+|printf '\\n%s\\n' '[^'\n]+' \| sudo tee -a \/etc\/fstab)$/.test(fix)
    ? { command: fix }
    : { advice: fix };
}

export const missingTrashFolder = (line: string) => /^trash entry [^;]+ lost its clone folder; left alone$/.test(line);
