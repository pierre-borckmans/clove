import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const page = (path) => readFile(new URL(`../dist/${path}/index.html`, import.meta.url), "utf8");

test("Workflows expose each command separately for copying into its own terminal", async () => {
  const html = await page("workflows");
  const commands = [
    ...html.matchAll(
      /<div class="workflow-command"><pre><code>([^<]+)<\/code><\/pre><button [^>]*data-copy="([^"]+)"/g,
    ),
  ];
  assert.ok(commands.length > 2);
  for (const [, shown, copied] of commands) assert.equal(copied, shown);
  assert.deepEqual(
    commands.slice(0, 2).map(([, command]) => command),
    ["clove new feat/login -x claude", "clove new fix/cache -x codex"],
  );
});

test("One platform selector controls the benchmark summary and plots", async () => {
  const html = await page("benchmarks");
  assert.equal((html.match(/<fieldset class="os-switch/g) ?? []).length, 1);
  for (const os of ["macos", "linux"]) {
    assert.ok(html.includes(`id="os-${os}"`));
    assert.ok(html.includes(`for="os-${os}"`));
    assert.ok(html.includes(`class="report-summary" data-os="${os}"`));
    assert.equal(html.split(`class="dotplot" data-os="${os}"`).length, 3);
  }
  for (const [, id] of html.matchAll(/data-toc="([^"]+)"/g)) {
    assert.ok(html.includes(`<section id="${id}"`), id);
  }
});
