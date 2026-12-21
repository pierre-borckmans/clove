import { describe, expect, it } from "vitest";
import { canMove, fstabFailure } from "./fstab";

const drift = (fstab_at: string | null) => ({
  configured: "/home/ada/code/clones",
  actual: "/run/media/ada/clove-app-1",
  fix: "",
  fstab_at,
});

describe("fstab", () => {
  it("moves clones when /etc/fstab has no line yet, or one at clone_root", () => {
    expect(canMove(drift(null))).toBe(true);
    expect(canMove(drift("/home/ada/code/clones"))).toBe(true);
    expect(canMove(drift("/home/ada/old"))).toBe(false);
  });

  it("keeps the terminal command when pkexec couldn't add the line", () => {
    expect(fstabFailure({ outcome: "added" })).toBeNull();
    expect(fstabFailure({ outcome: "already_there" })).toBeNull();
    expect(
      fstabFailure({ outcome: "not_added", why: "no agent", command: "printf x | sudo tee -a /etc/fstab" }),
    ).toEqual({ why: "no agent", command: "printf x | sudo tee -a /etc/fstab" });
  });
});
