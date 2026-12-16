import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1480, height: 1600 }, colorScheme: "dark" });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const button = (name) => page.getByRole("button", { name, exact: true });
  const base = "http://localhost:1420/";
  const checkMotion = async (trigger) => {
    const samples = await trigger.evaluate(async (el) => {
      const panel = el.closest("details, section");
      const sample = () => {
        const { height, left, right } = panel.getBoundingClientRect();
        return { height, left, right };
      };
      const frames = [sample()];
      el.click();
      const start = performance.now();
      while (performance.now() - start < 320) {
        await new Promise(requestAnimationFrame);
        frames.push(sample());
      }
      return frames;
    });
    const first = samples[0];
    const last = samples.at(-1);
    assert.ok(samples.every((s) => s.left === first.left && s.right === first.right));
    assert.notEqual(first.height, last.height);
    assert.ok(samples.some((s) => s.height !== first.height && s.height !== last.height));
  };
  await page.goto(`${base}#/repo/mono-3fa81c02?view=list`);
  const image = page.locator(".golden-summary button[aria-expanded]");
  await page.getByRole("listbox", { name: "Clones" }).waitFor();
  await page.evaluate(() => document.fonts.ready);
  await checkMotion(image);
  assert.equal(await image.getAttribute("aria-expanded"), "true");
  await checkMotion(image);
  assert.equal(await page.getByText("Generation 14", { exact: true }).count(), 0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await image.click();
  assert.equal(await page.locator(".golden-summary ~ .disclosure").evaluate((el) => el.getAnimations().length), 0);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await button("Map").click();
  await page.getByRole("group", { name: "Clone states" }).waitFor();
  assert.equal(await button("Legend").count(), 0);
  await page.getByText("Older image", { exact: true }).waitFor();
  for (const skin of ["peeled", "modified", "merged", "bruised", "unmounted"]) {
    const state =
      skin === "peeled" ? ".map-skin-peeled:not(.map-skin-modified, .map-skin-merged)" : `.map-skin-${skin}`;
    const paths = (selector) =>
      page
        .locator(selector)
        .evaluateAll((els) =>
          els.map((el) =>
            Array.from(el.querySelectorAll("path"), (path) => [path.getAttribute("d"), getComputedStyle(path).fill]),
          ),
        );
    const [legend] = await paths(`span${state} .map-piece-svg`);
    const leaves = await paths(`.map-clone${state} .map-piece-svg`);
    assert.ok(legend && leaves.length, skin);
    for (const leaf of leaves) assert.deepEqual(leaf, legend);
  }
  await page.setViewportSize({ width: 1180, height: 820 });
  await page.goto(`${base}?prslow=2600#/cleanup`);
  const summary = page.locator("summary").filter({ hasText: /Checking repositories|Checks complete/ });
  await page.getByText("Checking repositories", { exact: true }).waitFor();
  const top = await summary.boundingBox();
  await checkMotion(summary);
  const checks = page.locator("details[open] li");
  const names = await checks.evaluateAll((rows) => rows.map((r) => r.children[1].textContent));
  assert.ok(names.length > 1);
  await page.getByText("Checks complete", { exact: true }).waitFor();
  assert.deepEqual(await checks.evaluateAll((rows) => rows.map((r) => r.children[1].textContent)), names);
  await checkMotion(summary);
  assert.deepEqual(await summary.boundingBox(), top);

  await page.evaluate(async () => {
    const backend = performance
      .getEntriesByType("resource")
      .find((r) => new URL(r.name).pathname === "/src/mock/backend.ts");
    const { mockBackend } = await import(backend.name);
    const invoke = mockBackend.invoke;
    mockBackend.invoke = async (cmd, args) => {
      if (cmd !== "history") return invoke(cmd, args);
      const [row] = await invoke(cmd, args);
      return Array.from({ length: 17 }, (_, i) => ({ ...row, by: "hand", name: `removed-${i}`, at: row.at - i }));
    };
  });
  await button("Tools").click();
  await page.getByRole("link", { name: "History", exact: true }).click();
  const history = page.getByRole("region", { name: "Removal history" });
  const entries = history.getByRole("listitem");
  await history.getByText("9 more removals").waitFor();
  assert.equal(await entries.count(), 8);
  await button("Show more").click();
  await history.getByText("1 more removal", { exact: true }).waitFor();
  assert.equal(await entries.count(), 16);
  await button("Show more").click();
  await entries.last().getByText("removed-16", { exact: true }).waitFor();
  assert.equal(await entries.count(), 17);
  assert.equal(await button("Show more").count(), 0);
  await button("Show less").click();
  await history.getByText("removed-8", { exact: true }).waitFor({ state: "detached" });
  assert.equal(await entries.count(), 8);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
