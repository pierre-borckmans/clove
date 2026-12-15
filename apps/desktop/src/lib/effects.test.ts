import { describe, expect, it } from "vitest";
import { decideEffects, judgeFrames, needsProbe } from "./effects";
import type { RenderInfo } from "./types";

const info = (gpu: RenderInfo["gpu"]): RenderInfo => ({
  gpu,
  source: gpu === "unknown" ? "heuristic" : "webkit",
  view_transitions: false,
  reasons: [],
});
const frames = (gap: number, n = 30) => Array.from({ length: n }, (_, i) => i * gap);

describe("decideEffects", () => {
  it("follows Full and Reduced whatever the renderer", () => {
    expect(decideEffects("full", info("software"), "slow")).toBe("full");
    expect(decideEffects("reduced", info("hardware"), "ok")).toBe("reduced");
  });

  it("keeps every effect in Auto on the GPU, macOS included", () => {
    expect(decideEffects("auto", info("hardware"), null)).toBe("full");
    expect(decideEffects("auto", { ...info("hardware"), source: "platform" }, "slow")).toBe("full");
  });

  it("reduces in Auto when WebKit paints on the CPU", () => {
    expect(decideEffects("auto", info("software"), null)).toBe("reduced");
  });

  it("lets the frame probe decide when the renderer is unknown", () => {
    expect(decideEffects("auto", info("unknown"), null)).toBe("full");
    expect(decideEffects("auto", info("unknown"), "ok")).toBe("full");
    expect(decideEffects("auto", info("unknown"), "slow")).toBe("reduced");
  });

  it("stays full before the backend answers", () => {
    expect(decideEffects("auto", null, null)).toBe("full");
  });
});

describe("needsProbe", () => {
  it("probes only in Auto, with an unknown renderer, once", () => {
    expect(needsProbe("auto", info("unknown"), null)).toBe(true);
    expect(needsProbe("auto", info("unknown"), "ok")).toBe(false);
    expect(needsProbe("auto", info("software"), null)).toBe(false);
    expect(needsProbe("auto", info("hardware"), null)).toBe(false);
    expect(needsProbe("full", info("unknown"), null)).toBe(false);
    expect(needsProbe("auto", null, null)).toBe(false);
  });
});

describe("judgeFrames", () => {
  it("passes 60 and 144 Hz", () => {
    expect(judgeFrames(frames(16.7), 500)).toBe("ok");
    expect(judgeFrames(frames(6.9, 72), 500)).toBe("ok");
  });

  it("calls frames over 25 ms at the median slow", () => {
    expect(judgeFrames(frames(40, 13), 500)).toBe("slow");
  });

  it("ignores a few long frames", () => {
    const stamps = frames(16.7);
    stamps.splice(5, 3);
    expect(judgeFrames(stamps, 500)).toBe("ok");
  });

  it("calls too few frames slow once the time is up, and undecided before", () => {
    expect(judgeFrames([0, 200, 450], 520)).toBe("slow");
    expect(judgeFrames([0, 16], 40)).toBeNull();
  });
});
