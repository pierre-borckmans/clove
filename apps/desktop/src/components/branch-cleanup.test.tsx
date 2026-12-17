import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { pickedNames } from "@/lib/cleanup";
import type { BranchCheck, RepoSummary } from "@/lib/types";
import { BranchCleanup, BranchList } from "./branch-cleanup";

const branch = (name: string, grade: BranchCheck["grade"], over: Partial<BranchCheck> = {}): BranchCheck => ({
  branch: name,
  head: "abc1234",
  grade,
  proof: `${grade} proof`,
  touched_at: 1_700_000_000,
  ...over,
});

const branches = [
  branch("feat-likely", "likely", { proof: "origin/main has its changes, squashed" }),
  branch("feat-exact", "exact"),
  branch("feat-empty", "empty"),
];

const repo = { name: "api", root: "/code/api" } as RepoSummary;

const rows = (toggled: Record<string, boolean> = {}) =>
  renderToStaticMarkup(
    <TooltipProvider>
      <BranchList branches={branches} toggled={toggled} onToggle={() => {}} />
    </TooltipProvider>,
  )
    .split('<li class="grid')
    .slice(1);
const row = (html: string[], name: string) => html.find((r) => r.includes(`Delete ${name}"`)) ?? "";

describe("branch cleanup", () => {
  it("ticks exact branches only, surest first", () => {
    const html = rows();
    expect(html.map((r) => r.match(/aria-label="Delete ([^"]+)"/)?.[1])).toEqual([
      "feat-exact",
      "feat-likely",
      "feat-empty",
    ]);
    expect(row(html, "feat-exact")).toContain('checked=""');
    for (const name of ["feat-likely", "feat-empty"]) expect(row(html, name)).not.toContain('checked=""');
    expect(row(html, "feat-likely")).toContain("origin/main has its changes, squashed");
  });

  it("lets likely and empty branches be ticked, and exact ones unticked", () => {
    const html = rows({ "feat-likely": true, "feat-empty": true, "feat-exact": false });
    expect(row(html, "feat-likely")).toContain('checked=""');
    expect(row(html, "feat-empty")).toContain('checked=""');
    expect(row(html, "feat-exact")).not.toContain('checked=""');
    expect(html.join("")).not.toContain('disabled=""');
  });

  it("deletes only the checked branches", () => {
    expect(pickedNames(branches, {})).toEqual(["feat-exact"]);
    expect(pickedNames(branches, { "feat-likely": true, "feat-exact": false })).toEqual(["feat-likely"]);
  });

  it("offers to delete the default picks, and shows nothing without branches", () => {
    const render = (list: BranchCheck[]) =>
      renderToStaticMarkup(
        <QueryClientProvider client={new QueryClient()}>
          <TooltipProvider>
            <BranchCleanup repo={repo} branches={list} />
          </TooltipProvider>
        </QueryClientProvider>,
      );
    expect(render(branches)).toContain("Delete 1 branch<");
    expect(render([])).toBe("");
  });
});
