import { describe, expect, it } from "vitest";
import { doctorFix, missingTrashFolder } from "./doctor";

const check = (name: string, fix: string) => doctorFix({ name, level: "warn", detail: "", fix });

describe("Doctor actions", () => {
  it("separates the personal setting from alternative guidance", () => {
    const result = check(
      "nested installs",
      "clove config set nested_installs 109 (or add [[add_step]] entries for the ones you work on)",
    );
    expect(result.command).toBe("clove config set nested_installs 109");
    expect(result.action).toEqual({ kind: "limit", value: "109" });
    expect(result.advice).toContain("[[add_step]]");
  });
  it("only offers known operations for corresponding checks", () => {
    expect(check("agents", "clove agents install").action?.kind).toBe("agents");
    expect(check("golden", "clove refresh").action?.kind).toBe("refresh");
    expect(check("golden", "clove init").action?.kind).toBe("init");
    expect(check("trash", "clove trash empty").action?.kind).toBe("trash");
    expect(check("leftovers", "clove gc --apply").action?.kind).toBe("cleanup");
    expect(check("other", "clove gc --apply").action).toBeUndefined();
    for (const n of ["-1", "0", "4294967296", "5 && true", "12\nclove gc --apply"])
      expect(check("nested installs", `clove config set nested_installs ${n}`).action).toBeUndefined();
    expect(check("kernel", "sudo modprobe btrfs").action).toBeUndefined();
    expect(check("live in", "`clove deinit --all` (it deletes the clones), then `clove init`").action?.kind).toBe(
      "move",
    );
    const fstab =
      "printf '\\n%s\\n' '/home/u/.clove/repos/a-1/pool.btrfs /home/u/a.clove btrfs loop,user 0 0' | sudo tee -a /etc/fstab";
    expect(check("mounting", fstab).command).toBe(fstab);
    expect(check("tool", "use another tool").command).toBeUndefined();
  });
  it("distinguishes manual review from recoverable trash", () => {
    expect(missingTrashFolder("trash entry fond-basil-a-1 lost its clone folder; left alone")).toBe(true);
    expect(missingTrashFolder("remove half-made trash entry fond-basil-a-1")).toBe(false);
  });
});
