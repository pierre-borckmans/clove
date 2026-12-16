import { describe, expect, it } from "vitest";
import type { Pr } from "@/lib/types";
import { clone } from "@/test/fixtures";
import { cloneState } from "./geometry";

const pr: Pr = { state: "open", number: 31, title: "Test", url: "", head_oid: "abc" };

describe("map status labels", () => {
  it("keeps routine git status and PRs for the detailed label", () => {
    const branch = clone("branch", { ahead: 2, behind: 3 });
    expect(cloneState(branch, pr, false)).toEqual([]);
    expect(cloneState(branch, pr)).toEqual([
      { arrow: "up", text: "2" },
      { arrow: "down", text: "3" },
      { text: "31", pr: "open" },
    ]);
  });

  it("keeps warnings and local edits visible in the overview", () => {
    const attention = { summary: "Checks failed", reasons: [] };
    expect(cloneState(clone("a", { dirty: true }), { ...pr, attention }, false)).toEqual([
      { text: "31!", tone: "rose", pr: "open" },
      { text: "modified", tone: "amber" },
    ]);
    expect(cloneState(clone("b", { failed_steps: ["test"] }), null, false)).toEqual([
      { text: "test failed", tone: "amber" },
    ]);
    expect(cloneState(clone("c", { mounted: false }), null, false)).toEqual([{ text: "unmounted" }]);
  });
});
