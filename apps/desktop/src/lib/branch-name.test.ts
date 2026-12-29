import { describe, expect, it } from "vitest";
import { branchSuggestion, cloneName, validBranch } from "./branch-name";
import cases from "./branch-names.json";

// branch-names.json is also checked against clove-core and git by
// crates/clove-core/tests/branch_names.rs.
describe("branch names", () => {
  it.each(cases)("$raw", ({ raw, valid, suggestion, name }) => {
    expect(validBranch(raw)).toBe(valid);
    expect(branchSuggestion(raw)).toBe(suggestion);
    expect(cloneName(suggestion)).toBe(name);
  });
});
