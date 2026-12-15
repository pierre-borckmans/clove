import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { releaseHistory } from "./releases.mjs";

test("Each PR belongs to the first published tag containing its merge commit", () => {
  const prior = { tag: "v1.0.0", title: "Worktrees", summary: "Try `clove new`." };
  const entry = { tag_name: prior.tag, published_at: "2026-01-01T22:00:00Z" };
  const included = { number: 42, title: "feat: worktrees", author: "a-dev", commit: "abc" };
  const history = releaseHistory(
    [
      { ...entry, tag_name: "v1.0.1", published_at: "2026-01-02T00:00:00Z" },
      entry,
      { ...entry, tag_name: "v2.0.0", draft: true },
      { ...entry, tag_name: "v2.0.1", prerelease: true },
      { ...entry, tag_name: "nightly" },
    ],
    [prior],
    [included, { ...included, number: 43, commit: "unreleased" }],
    (_, older) => (older ? ["other", "abc"] : ["abc"]),
  );
  assert.deepEqual(
    history.map((r) => r.tag),
    ["v1.0.1", "v1.0.0"],
  );
  assert.deepEqual(history[0].pulls, []);
  assert.deepEqual(history[1], { ...prior, published: entry.published_at, pulls: [included] });
  assert.throws(() => releaseHistory([], [prior], []), /No published/);
});

test("The release snapshot contains unique versions, newest first", async () => {
  const releases = JSON.parse(
    await readFile(new URL("../src/data/releases.json", import.meta.url), "utf8"),
  );
  assert.equal(new Set(releases.map((r) => r.tag)).size, releases.length);
  assert.equal(releases.at(-1).tag, "v0.1.0");
  const commits = new Set();
  for (const [i, r] of releases.entries()) {
    for (const pull of r.pulls) {
      assert.match(pull.commit, /^[a-f0-9]{40}$/);
      assert.ok(!commits.has(pull.commit));
      commits.add(pull.commit);
    }
    if (i) assert.ok(releases[i - 1].published >= r.published);
    assert.ok(r.summary || r.pulls.length, r.tag);
    assert.equal(new Set(r.pulls.map((p) => p.number)).size, r.pulls.length);
  }
});
