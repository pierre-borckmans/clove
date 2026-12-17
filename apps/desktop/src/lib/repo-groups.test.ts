import { describe, expect, it } from "vitest";
import {
  applyLayout,
  type DropMark,
  dropOnto,
  dropTarget,
  fileRepos,
  layoutOf,
  moveGroup,
  moveRepo,
  renameGroup,
  sectionsOf,
  stepGroup,
  stepRepo,
  ungroup,
} from "./repo-groups";

const rows = [
  { root: "/a" },
  { root: "/b", group: "work" },
  { root: "/c", group: "work" },
  { root: "/d", group: "side" },
];
const S = sectionsOf(rows);

describe("repo groups", () => {
  it("splits the list into sections, ungrouped first even when empty", () => {
    expect(S).toEqual([
      { group: null, roots: ["/a"] },
      { group: "work", roots: ["/b", "/c"] },
      { group: "side", roots: ["/d"] },
    ]);
    expect(sectionsOf([{ root: "/x", group: "g" }])[0]).toEqual({ group: null, roots: [] });
    expect(layoutOf(S)).toEqual({
      ungrouped: ["/a"],
      groups: [
        { name: "work", repos: ["/b", "/c"] },
        { name: "side", repos: ["/d"] },
      ],
    });
  });

  it("moves repos between groups and drops emptied groups", () => {
    expect(moveRepo(S, "/d", "work", 1)).toEqual([
      { group: null, roots: ["/a"] },
      { group: "work", roots: ["/b", "/d", "/c"] },
    ]);
    expect(moveRepo(S, "/a", "new").at(-1)).toEqual({ group: "new", roots: ["/a"] });
    expect(fileRepos(S, ["/b", "/c"], null)[0].roots).toEqual(["/a", "/b", "/c"]);
  });

  it("steps a repo over section edges", () => {
    expect(stepRepo(S, "/b", -1)[0].roots).toEqual(["/a", "/b"]);
    expect(stepRepo(S, "/c", 1)[2].roots).toEqual(["/c", "/d"]);
    expect(stepRepo(S, "/b", 1)[1].roots).toEqual(["/c", "/b"]);
    expect(stepRepo(S, "/d", 1)).toEqual(S);
  });

  it("renames, merges, ungroups and reorders groups", () => {
    expect(renameGroup(S, "side", "Personal")[2].group).toBe("Personal");
    expect(renameGroup(S, "side", "work")).toEqual([
      { group: null, roots: ["/a"] },
      { group: "work", roots: ["/b", "/c", "/d"] },
    ]);
    expect(ungroup(S, "work")[0].roots).toEqual(["/a", "/b", "/c"]);
    expect(stepGroup(S, "side", -1).map((s) => s.group)).toEqual([null, "side", "work"]);
    expect(stepGroup(S, "work", -1)).toEqual(S);
    expect(moveGroup(S, "side", 0).map((s) => s.group)).toEqual([null, "side", "work"]);
    expect(moveGroup(S, "work", 9).map((s) => s.group)).toEqual([null, "side", "work"]);
  });

  it("applies a layout to cached rows", () => {
    const out = applyLayout(rows, moveRepo(S, "/a", "side", 0));
    expect(out.map((r) => [r.root, r.group])).toEqual([
      ["/b", "work"],
      ["/c", "work"],
      ["/a", "side"],
      ["/d", "side"],
    ]);
  });

  it("finds where a drag lands", () => {
    // Without /a, which is being dragged.
    const rest = moveRepo(S, "/a", "x").slice(0, -1);
    const marks: DropMark[] = [
      { kind: "head", group: "work", folded: false, top: 40, bottom: 60 },
      { kind: "repo", root: "/b", group: "work", index: 0, top: 60, bottom: 96 },
      { kind: "repo", root: "/c", group: "work", index: 1, top: 96, bottom: 132 },
      { kind: "head", group: "side", folded: true, top: 140, bottom: 160 },
    ];
    expect(dropTarget(marks, 10, rest)).toEqual({ group: null, index: 0 });
    expect(dropTarget(marks, 50, rest)).toEqual({ group: "work", index: 0 });
    expect(dropTarget(marks, 62, rest)).toEqual({ group: "work", index: 0 });
    expect(dropTarget(marks, 78, rest)).toEqual({ onto: "/b", group: "work" });
    expect(dropTarget(marks, 100, rest)).toEqual({ group: "work", index: 1 });
    expect(dropTarget(marks, 130, rest)).toEqual({ group: "work", index: 2 });
    expect(dropTarget(marks, 150, rest)).toEqual({ group: "side", index: 1 });
    expect(dropTarget(marks, 300, rest)).toEqual({ group: "side", index: 1 });
  });

  it("drops a repo onto another: into its group, after it", () => {
    expect(dropOnto(S, "/d", "/b")?.[1]).toEqual({ group: "work", roots: ["/b", "/d", "/c"] });
    expect(dropOnto(S, "/b", "/c")?.[1]).toEqual({ group: "work", roots: ["/c", "/b"] });
    expect(dropOnto(S, "/d", "/a")).toBeNull();
  });
});
