import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../dist/", import.meta.url);
const html = (path) => readFile(new URL(`${path}index.html`, root), "utf8");

const sitemap = await readFile(new URL("sitemap.xml", root), "utf8");
const paths = [...sitemap.matchAll(/<loc>https:\/\/clove\.fast\/([^<]*)<\/loc>/g)].map(
  ([, path]) => path,
);

test("Core pages are published", () => {
  for (const path of [
    "",
    "explore/",
    "workflows/",
    "docs/",
    "docs/reference/commands/",
    "docs/reference/configuration/",
    "docs/design/checkpoints/",
    "benchmarks/",
    "releases/",
  ])
    assert.ok(paths.includes(path), path);
});

for (const path of paths) {
  test(`Links and images on /${path} resolve in the static build`, async () => {
    const page = await html(path);
    assert.match(page, /<h1[ >]/);
    assert.match(page, /href="\/workflows\/"/);
    assert.match(page, /href="\/releases\/"/);
    for (const [, url] of page.matchAll(/(?:href|src)="([/#][^"]*)"/g)) {
      const [pathWithQuery, fragment] = url.split("#");
      const [file] = pathWithQuery.split("?");
      if (file && !file.endsWith("/")) {
        await access(new URL(file.slice(1), root));
        continue;
      }
      const target = file ? await html(file.slice(1)) : page;
      if (fragment) assert.ok(target.includes(`id="${fragment}"`), url);
    }
  });
}

test("Command examples keep continuation lines and flags", async () => {
  const guide = await html("docs/commands/");
  assert.match(guide, /class="cmdref-row"/);
  assert.match(guide, /--packages/);
  assert.match(guide, /deletes for good instead/);
});

test("The Explore page exposes agent setup and a reviewable suggestion without JavaScript", async () => {
  const page = await html("explore/");
  for (const agent of ["claude-code", "codex", "opencode", "pi", "t3-code"]) {
    assert.ok(page.includes(`href="/docs/agents/#${agent}"`), agent);
  }
  assert.match(page, /<summary>Review configuration<\/summary>\s*<pre><code>\[\[add_step\]\]/);
  assert.match(page, /pnpm exec prisma generate/);
});

test("The Explore page compares setup time and additional disk from the benchmark suite", async () => {
  const page = await html("explore/");
  const suite = JSON.parse(
    await readFile(new URL("../src/data/bench-suite.json", import.meta.url), "utf8"),
  );
  const comparison = page.match(/<figure class="comparison">([\s\S]*?)<\/figure>/)?.[1];
  assert.ok(comparison);
  const gitea = (tool) =>
    suite.results.find((r) => r.machine === "macos-tart" && r.repo === "gitea" && r.tool === tool);
  for (const tool of ["git-worktree", "clove"]) {
    const run = suite.results.find(
      (r) => r.machine === "macos-tart" && r.repo === "next.js" && r.tool === tool,
    );
    assert.ok(comparison.includes(`${run.ready_s.median.toFixed(2)} s`));
    assert.ok(comparison.includes(`${Math.round(run.disk_bytes.median / 2 ** 20)} MB`));
  }
  const git = gitea("git-worktree");
  const clove = gitea("clove");
  const numbers = page.split('class="clone-numbers"')[1].split('class="image-refresh"')[0];
  assert.deepEqual(
    [...numbers.matchAll(/<text[^>]*>([^<]+)<\/text>/g)].map((match) => match[1]),
    [
      "Gitea on macOS",
      ...[git, clove].map((run) => `${run.ready_s.median.toFixed(2)} s`),
      ...[git, clove].map((run) => `${Math.round(run.disk_bytes.median / 2 ** 20)} MB`),
    ],
  );
  const cost = page.split('data-beat="cost"')[1].split("</h2>")[0];
  assert.ok(cost.includes(`${git.ready_s.median.toFixed(2)} seconds`));
  assert.ok(cost.includes(`${Math.round(git.disk_bytes.median / 2 ** 20)} MB`));
  const clone = page.split('data-beat="clone"')[1].split("</h2>")[0];
  assert.ok(clone.includes(`${Math.round(git.ready_s.median / clove.ready_s.median)}× faster`));
  assert.ok(
    clone.includes(
      `${(100 * (1 - clove.disk_bytes.median / git.disk_bytes.median)).toFixed(1)}% less disk`,
    ),
  );
});

test("Every leaf has a labelled control, visual example and destination", async () => {
  const page = await html("explore/");
  assert.match(page, /id="overview"[^>]+checked/);
  const controls = [...page.matchAll(/id="select-([a-z]+)" aria-controls="about-\1"/g)];
  assert.equal(controls.length, 6);
  for (const [, id] of controls) {
    assert.ok(page.includes(`for="select-${id}"`), id);
    const example = page.split(`id="about-${id}"`)[1].split('class="leaf-example"')[0];
    assert.match(example, /<figure class="scene/);
    assert.ok(example.includes(`id="description-${id}"`));
    assert.ok(example.includes('for="overview"'));
  }
});

test("Each feature opens four topics with examples and a way back", async () => {
  const page = await html("explore/");
  const topics = {
    worktrees: ["cow", "speed", "sharing", "bench"],
    agent: ["integrations", "parallel", "sessions", "live"],
    setup: ["detect", "suggest", "refresh", "custom"],
    prs: ["tracking", "checks", "alerts", "conflicts"],
    forks: ["fork", "checkpoint", "rewind", "diff"],
    cleanup: ["map", "processes", "usage", "prune"],
  };
  for (const [feature, ids] of Object.entries(topics)) {
    for (const id of ids) {
      assert.ok(page.includes(`id="${feature}-${id}" aria-controls="detail-${id}"`), id);
      assert.ok(page.includes(`for="${feature}-${id}"`), id);
      const detail = page.split(`id="detail-${id}"`)[1].split('class="leaf-example"')[0];
      assert.match(detail, /<figure class="scene/);
      assert.ok(detail.includes(`for="select-${feature}"`), id);
      assert.ok(detail.includes(`id="description-${id}"`), id);
    }
  }
});
