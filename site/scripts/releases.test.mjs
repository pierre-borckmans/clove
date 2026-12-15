import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { releaseHistory } from "./releases.mjs";

test("Refreshing published releases preserves editorial notes and links each change once", () => {
  const prior = { tag: "v1.0.0", title: "Worktrees", summary: "Try `clove new`." };
  const entry = {
    tag_name: prior.tag,
    published_at: "2026-01-01T22:00:00Z",
    body: [
      "## What's Changed",
      "* feat: worktrees by @a-dev in https://github.com/pierre-borckmans/clove/pull/42",
      "## New Contributors",
      "* @a-dev made their first contribution in https://github.com/pierre-borckmans/clove/pull/42",
    ].join("\r\n"),
  };
  const history = releaseHistory(
    [
      entry,
      { ...entry, tag_name: "v1.0.1", body: null, published_at: "2026-01-02T00:00:00Z" },
      { ...entry, tag_name: "v2.0.0", draft: true },
      { ...entry, tag_name: "v2.0.1", prerelease: true },
      { ...entry, tag_name: "nightly" },
    ],
    [prior],
  );
  assert.deepEqual(
    history.map((r) => r.tag),
    ["v1.0.1", "v1.0.0"],
  );
  assert.deepEqual(history[0].pulls, []);
  assert.deepEqual(history[1], {
    ...prior,
    published: entry.published_at,
    pulls: [{ number: 42, title: "feat: worktrees", author: "a-dev" }],
  });
  assert.throws(() => releaseHistory([], [prior]), /No published/);
});

test("The release snapshot contains unique versions, newest first", async () => {
  const releases = JSON.parse(
    await readFile(new URL("../src/data/releases.json", import.meta.url), "utf8"),
  );
  assert.equal(new Set(releases.map((r) => r.tag)).size, releases.length);
  assert.equal(releases.at(-1).tag, "v0.1.0");
  for (const [i, r] of releases.entries()) {
    if (i) assert.ok(releases[i - 1].published >= r.published);
    assert.ok(r.summary || r.pulls.length, r.tag);
    assert.equal(new Set(r.pulls.map((p) => p.number)).size, r.pulls.length);
  }
});
