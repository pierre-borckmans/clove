import { describe, expect, it } from "vitest";
import {
  axisX,
  changeCommand,
  controlsOf,
  fold,
  groupRepoTimers,
  human,
  settingTarget,
  splitFlows,
  whenParts,
} from "./schedule";
import type { Timer } from "./types";

const timer = (over: Partial<Timer> = {}): Timer => ({
  id: "service-refresh",
  scope: "machine",
  kind: "every",
  name: "Refresh agent",
  does: "refreshes",
  rule: "every 5m",
  ...over,
});

const NOW = 1_800_000_000;

describe("axisX", () => {
  it("puts now in the middle and a day either way at the edges", () => {
    expect(axisX(NOW, NOW)).toBe(0.5);
    expect(axisX(NOW - 86_400, NOW)).toBe(0);
    expect(axisX(NOW + 86_400, NOW)).toBe(1);
  });

  it("pins what lies past the horizon to the edge", () => {
    expect(axisX(NOW - 5 * 86_400, NOW)).toBe(0);
    expect(axisX(NOW + 5 * 86_400, NOW)).toBe(1);
  });

  it("is a log scale, symmetric round now", () => {
    const fiveMin = axisX(NOW + 300, NOW) - 0.5;
    const hour = axisX(NOW + 3600, NOW) - 0.5;
    // Five minutes get an eighth of the axis, not the 5/1440 of a linear one.
    expect(fiveMin).toBeCloseTo(Math.log(6) / Math.log(1441) / 2);
    expect(hour).toBeGreaterThan(fiveMin);
    expect(axisX(NOW - 3600, NOW)).toBeCloseTo(1 - axisX(NOW + 3600, NOW));
  });
});

describe("human", () => {
  it("writes durations as the CLI does", () => {
    expect(human(45)).toBe("45s");
    expect(human(12 * 60 + 5)).toBe("12m");
    expect(human(3 * 3600)).toBe("3h");
    expect(human(3 * 3600 + 20 * 60)).toBe("3h20m");
    expect(human(23 * 3600 + 6 * 60)).toBe("23h06m");
    expect(human(2 * 86_400)).toBe("2d");
  });
});

describe("whenParts", () => {
  it("says when it ran and when it runs next", () => {
    expect(whenParts(timer({ last: NOW - 180, next: NOW + 120 }), NOW)).toEqual({
      last: "ran 3m ago",
      next: "next in 2m",
    });
  });

  it("names what a due row waits on, in the row's own words", () => {
    const prune = timer({ id: "auto-prune", scope: "clone", kind: "after", last: NOW - 4000, next: NOW - 400 });
    expect(whenParts(prune, NOW)).toEqual({
      last: "last git activity 1h06m ago",
      next: "due: the next PR watcher tick",
    });
  });

  it("gives an event's rule, and says when a timer never ran", () => {
    expect(whenParts(timer({ kind: "on_event", rule: "at login" }), NOW)).toEqual({ next: "at login" });
    expect(whenParts(timer(), NOW)).toEqual({ next: "hasn't run yet" });
    expect(whenParts(timer({ id: "branch-checks", last: NOW - 660 }), NOW)).toEqual({ last: "ran 11m ago" });
  });
});

describe("fold", () => {
  const trash = (n: number) =>
    Array.from({ length: n }, (_, i) =>
      timer({ id: "trash-expiry", scope: "trash", subject: `c${i}`, last: NOW - i, next: NOW + 1000 * (i + 1) }),
    );

  it("keeps short lists whole, a single extra row included", () => {
    expect(fold(trash(3), 2)).toEqual({ shown: trash(3), hidden: [] });
  });

  it("folds the rest and spans when they come due", () => {
    const f = fold(trash(5), 2);
    expect(f.shown.map((t) => t.subject)).toEqual(["c0", "c1"]);
    expect(f.hidden.map((t) => t.subject)).toEqual(["c2", "c3", "c4"]);
    expect([f.soonest, f.latest]).toEqual([NOW + 3000, NOW + 5000]);
  });
});

describe("groupRepoTimers", () => {
  it("splits a repo's rows by scope and drops empty groups", () => {
    const groups = groupRepoTimers([
      timer({ id: "fetch", scope: "repo" }),
      timer({ id: "trash-expiry", scope: "trash" }),
    ]);
    expect(groups.map((g) => g.id)).toEqual(["repo", "trash"]);
  });
});

describe("controlsOf", () => {
  it("lists each control once, settings before commands before built-in values", () => {
    const fixed = { kind: "fixed", name: "PR watcher interval", value: "1m" } as const;
    const keep = { kind: "setting", name: "trash.keep", value: "1d" } as const;
    const every = { kind: "command", name: "clove service install --every", value: "5m" } as const;
    const got = controlsOf([timer({ controls: [fixed, every] })], {
      flows: [{ id: "f", title: "f", summary: "", steps: [{ text: "x", controls: [fixed, keep] }] }],
      timers: [timer({ controls: [keep] })],
    });
    expect(got.map((c) => c.name)).toEqual(["trash.keep", "clove service install --every", "PR watcher interval"]);
  });
});

describe("settingTarget and changeCommand", () => {
  it("link a key to its row, a step's watch list to the steps, the service flag to the service", () => {
    expect(settingTarget({ kind: "setting", name: "fetch_interval", value: "5m" })).toBe("fetch_interval");
    expect(settingTarget({ kind: "setting", name: "[[add_step]] watch", value: "" })).toBe("steps");
    expect(settingTarget({ kind: "command", name: "clove service install --every", value: "5m" })).toBe("service");
    expect(changeCommand({ kind: "setting", name: "fetch_interval", value: "5m" })).toBe(
      "clove config set fetch_interval <value>",
    );
    expect(changeCommand({ kind: "fixed", name: "auto-prune quiet time", value: "1h" })).toBeNull();
  });
});

describe("splitFlows", () => {
  it("puts each flow in the shorter column, so the first two start side by side", () => {
    const flow = (id: string, steps: number) => ({
      id,
      title: id,
      summary: "",
      steps: Array.from({ length: steps }, (_, i) => ({ text: `${i}` })),
    });
    const [a, b] = splitFlows([flow("clone", 3), flow("refresh", 4), flow("merged", 5), flow("branches", 3)]);
    expect(a.map((f) => f.id)).toEqual(["clone", "merged"]);
    expect(b.map((f) => f.id)).toEqual(["refresh", "branches"]);
  });
});
