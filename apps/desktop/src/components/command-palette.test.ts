import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// PickerGroup flattens the results while a query is typed, which mounts the
// items again mid-search. cmdk scores an item without a `value` before it has
// read its text, so the item would never match.
describe("command palette items", () => {
  it("each have an explicit value", () => {
    const src = readFileSync(new URL("./command-palette.tsx", import.meta.url), "utf8");
    const items = [...src.matchAll(/<CommandItem\b([\s\S]*?)(onSelect|>)/g)];
    expect(items.length).toBeGreaterThan(20);
    const missing = items.filter((m) => !/\bvalue=/.test(m[1])).map((m) => src.slice(0, m.index).split("\n").length);
    expect(missing, "lines with a <CommandItem> without value").toEqual([]);
  });
});
