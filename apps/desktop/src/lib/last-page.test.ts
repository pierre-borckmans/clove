import { beforeEach, describe, expect, it, vi } from "vitest";
import { lastPage, restorable } from "./last-page";

describe("restorable", () => {
  it("keeps pages and their tabs", () => {
    expect(restorable("/repo/abc?view=map")).toBe("/repo/abc?view=map");
    expect(restorable("/history?view=timings")).toBe("/history?view=timings");
    expect(restorable("/settings?repo=abc&scope=repository")).toBe("/settings?repo=abc&scope=repository");
  });

  it("reopens a clone's diff or sessions on its repo, which outlives the clone", () => {
    expect(restorable("/repo/abc/diff/feat-x")).toBe("/repo/abc");
    expect(restorable("/repo/abc/sessions/feat-x?id=1")).toBe("/repo/abc");
  });

  it("skips the home page and the popover", () => {
    expect(restorable("/")).toBeNull();
    expect(restorable("/popover")).toBeNull();
  });
});

describe("lastPage", () => {
  beforeEach(() => {
    const m = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
    });
  });

  it("is kept per machine", () => {
    localStorage.setItem("clove.lastPage", "/trash");
    localStorage.setItem("clove.lastPage:mini", "/doctor");
    expect(lastPage(null)).toBe("/trash");
    expect(lastPage("mini")).toBe("/doctor");
    expect(lastPage("other")).toBeNull();
  });
});
