import { describe, expect, it } from "vitest";
import { arrange } from "./repo-order";

const r = (root: string) => ({ root });

describe("repo order", () => {
  it("arranges by the saved roots, others after as they came", () => {
    expect(arrange([r("/a"), r("/b"), r("/c")], ["/c", "/a"]).map((x) => x.root)).toEqual(["/c", "/a", "/b"]);
    expect(arrange([r("/a"), r("/b")], ["/gone"]).map((x) => x.root)).toEqual(["/a", "/b"]);
  });
});
