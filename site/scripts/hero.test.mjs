import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { preview } from "vite";

test("Feature map resets on blank clicks and respects motion preferences", async (t) => {
  const require = createRequire(new URL("../../apps/desktop/package.json", import.meta.url));
  let chromium;
  try {
    ({ chromium } = require("playwright"));
  } catch (error) {
    if (error.code !== "MODULE_NOT_FOUND") throw error;
    return t.skip("Requires the desktop Playwright installation");
  }
  if (!existsSync(chromium.executablePath())) return t.skip("Requires Playwright Chromium");
  const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
  t.after(() => server.close());
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ reducedMotion: "no-preference" });
  page.setDefaultTimeout(4000);
  await page.goto(server.resolvedUrls.local[0], { waitUntil: "domcontentloaded" });
  const selected = () => page.locator('input[name="feature"]:checked').getAttribute("id");
  const motion = () =>
    page.locator(".sky").evaluate((sky) => ({
      stars: ["::before", "::after"].map((layer) => getComputedStyle(sky, layer).animationName),
      leaf: getComputedStyle(sky.querySelector(".vein-light")).animationName,
      pollen: getComputedStyle(sky.querySelector(".pollen circle")).animationName,
    }));
  assert.deepEqual(await motion(), {
    stars: ["starlight", "starlight"],
    leaf: "light-vein",
    pollen: "pollen-drift",
  });
  await page.locator('label[for="select-setup"] span').click();
  assert.equal((await motion()).leaf, "none");
  await page.locator('label[for="setup-suggest"] span').click();
  assert.equal(await selected(), "setup-suggest");
  await page.locator(".leaf-detail:visible .scene-nav label").click();
  assert.equal(await selected(), "select-setup");
  await page.mouse.click(8, 8);
  assert.equal(await selected(), "overview");

  await page.emulateMedia({ reducedMotion: "reduce" });
  assert.deepEqual(await motion(), { stars: ["none", "none"], leaf: "none", pollen: "none" });
  await page.locator('label[for="select-agent"] span').click();
  await page.locator('label[for="agent-live"] .bud-icon').click();
  assert.equal(await selected(), "agent-live");
  await page.locator(".leaf-detail:visible h2").click();
  assert.equal(await selected(), "overview");
});
