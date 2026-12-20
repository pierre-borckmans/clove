import { describe, expect, it } from "vitest";
import { prSpec } from "./pr-spec";

describe("prSpec", () => {
  it("reads pr:N and GitHub PR URLs", () => {
    expect(prSpec("pr:123")).toEqual({ number: 123, repo: null });
    expect(prSpec(" pr:#9 ")).toEqual({ number: 9, repo: null });
    expect(prSpec("https://github.com/acme/mono/pull/42")).toEqual({ number: 42, repo: "acme/mono" });
    expect(prSpec("https://github.com/acme/mono/pull/42/files#r1")).toEqual({ number: 42, repo: "acme/mono" });
  });

  it("leaves branch names and other URLs alone", () => {
    for (const s of ["feat/login", "pr/12", "pr:x", "https://github.com/acme/mono/issues/4"]) {
      expect(prSpec(s)).toBeNull();
    }
  });
});
