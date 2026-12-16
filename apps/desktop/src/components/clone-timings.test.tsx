import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { RepoStats } from "@/lib/types";
import { mockStats } from "@/mock/stats";
import { TimingOverview } from "./clone-timings";

function repo(): RepoStats {
  return mockStats({ name: "project", root: "/project", golden: null }, [], 12);
}
function html(data: RepoStats) {
  return renderToStaticMarkup(
    <TooltipProvider>
      <TimingOverview data={data} />
    </TooltipProvider>,
  );
}
describe("repository timings", () => {
  it("can show completed removals before any clone timings exist", () => {
    const data = repo();
    data.operations = [
      {
        operation: "remove",
        runs: 1,
        median_ms: 140,
        p90_ms: 140,
        recent: [{ at: 100, total_ms: 140, method: "trash" }],
      },
    ];
    const result = html(data);
    expect(result).toContain("Moved to Trash");
    expect(result).toContain("0.14s");
    expect(result).not.toContain("Median clone time");
    expect(result).not.toContain("NaN");
  });

  it("explains how often a step ran, including for older backends without operation records", () => {
    const data = repo();
    delete data.operations;
    Object.assign(data.stats, {
      clones: 347,
      fast: 189,
      reran: 152,
      median_ms: 2800,
      clean_median_ms: 860,
      steps: [{ step: "setup direnv", runs: 6, median_ms: 20000, p90_ms: 30000, max_ms: 30000 }],
    });
    const result = html(data);
    expect(result).toContain("54%");
    expect(result).toContain("0.86s without setup reruns");
    expect(result).toContain("6 of 347 clones");
    expect(result).not.toContain("<details open");
  });
});
