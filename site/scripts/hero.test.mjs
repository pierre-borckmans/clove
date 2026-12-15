import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { createServer, preview } from "vite";

async function openPage(t) {
  const require = createRequire(new URL("../../apps/desktop/package.json", import.meta.url));
  let chromium;
  try {
    ({ chromium } = require("playwright"));
  } catch (error) {
    if (error.code !== "MODULE_NOT_FOUND") throw error;
    return t.skip("Requires the desktop Playwright installation");
  }
  if (!existsSync(chromium.executablePath())) return t.skip("Requires Playwright Chromium");
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ reducedMotion: "no-preference" });
  page.setDefaultTimeout(4000);
  return page;
}

test("Git intro leads to the feature map and respects motion preferences", async (t) => {
  const page = await openPage(t);
  if (!page) return;
  const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
  t.after(() => server.close());
  await page.goto(server.resolvedUrls.local[0], { waitUntil: "domcontentloaded" });
  assert.equal(await page.locator(".intro-scrub").count(), 0);
  const scene = () => page.locator(".story-beat:visible").getAttribute("data-beat");
  assert.equal(await scene(), "agents");
  assert.equal(await page.locator(".plant").isVisible(), false);
  assert.equal(await page.locator(".git-graph").isVisible(), true);
  await page.getByRole("button", { name: "Pause intro" }).click();
  assert.equal(
    await page
      .locator('[aria-current="step"] i')
      .evaluate((el) => getComputedStyle(el).animationPlayState),
    "paused",
  );
  await page.evaluate(() => document.fonts.ready);
  for (const [width, height] of [
    [390, 844],
    [1280, 720],
  ]) {
    await page.setViewportSize({ width, height });
    const diagram = page.locator(".git-graph");
    const start = await diagram.boundingBox();
    assert.equal(await page.locator(".lead-in").isVisible(), false);
    for (const id of ["agents", "worktrees", "cold", "setup", "cost", "clone"]) {
      await page.locator(`[data-jump="${id}"]`).click();
      assert.equal(await scene(), id);
      for (const target of [
        page.locator(".story-beat:visible h2"),
        diagram,
        page.locator(".story-controls"),
      ]) {
        const bounds = await target.boundingBox();
        assert.ok(Math.abs(bounds.x + bounds.width / 2 - width / 2) < 1, id);
        assert.ok(bounds.y + bounds.height <= height, id);
      }
      assert.ok(Math.abs((await diagram.boundingBox()).y - start.y) < 1, id);
    }
  }
  assert.match(
    await page.locator('[data-beat="setup"]').textContent(),
    /Go, Python and JavaScript/,
  );
  await page.locator('[data-jump="cost"]').click();
  await page.getByRole("button", { name: "Play intro" }).click();
  const advance = () =>
    page.locator('[aria-current="step"] i').evaluate((el) => el.getAnimations()[0].finish());
  await advance();
  await page.locator('[data-beat="clone"]').waitFor();
  assert.equal(await scene(), "clone");
  assert.match(
    await page.locator(".story-beat:visible p").textContent(),
    /golden image.*copy-on-write/,
  );
  await page.waitForFunction(() =>
    [...document.querySelectorAll(".golden-source, .clone-ready")].every(
      (el) => getComputedStyle(el).opacity === "1",
    ),
  );
  const [left, right] = await page
    .locator(".shared-blocks")
    .evaluateAll((groups) => groups.map((g) => g.getBoundingClientRect().x));
  assert.ok(Math.abs(left - right) < 1);
  await advance();
  await page.locator("h1").waitFor();
  await page.locator(".git-graph").waitFor({ state: "hidden" });
  await page.getByRole("button", { name: "Replay intro" }).click();
  assert.equal(await scene(), "agents");
  await page.getByRole("button", { name: "Skip to Clove" }).click();
  await page.reload({ waitUntil: "domcontentloaded" });
  assert.equal(await page.locator(".opening").isVisible(), false);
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
  await page.evaluate(() => sessionStorage.removeItem("clove-intro"));
  await page.reload({ waitUntil: "domcontentloaded" });
  assert.equal(await page.locator(".opening").isVisible(), false);
  await page.getByRole("button", { name: "Replay intro" }).click();
  await page.locator('[data-jump="cold"]').click();
  assert.equal(await scene(), "cold");
  await page.locator('[data-jump="clone"]').click();
  assert.equal(await scene(), "clone");
  assert.equal(
    await page.locator(".golden-source").evaluate((el) => getComputedStyle(el).opacity),
    "1",
  );
  await page.keyboard.press("Escape");
  assert.deepEqual(await motion(), { stars: ["none", "none"], leaf: "none", pollen: "none" });
  await page.locator('label[for="select-agent"] span').click();
  await page.locator('label[for="agent-live"] .bud-icon').click();
  assert.equal(await selected(), "agent-live");
  await page.locator(".leaf-detail:visible h2").click();
  assert.equal(await selected(), "overview");
});

test("Dev scrubber keeps a single drag across scenes and restores exact timestamps", async (t) => {
  const page = await openPage(t);
  if (!page) return;
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = "development";
  t.after(() => {
    if (previous === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous;
  });
  const server = await createServer({
    cacheDir: "node_modules/.vite-intro-test",
    server: { host: "127.0.0.1", port: 0 },
  });
  t.after(() => server.close());
  await server.listen();
  await page.goto(`${server.resolvedUrls.local[0]}?t=20.385`, { waitUntil: "domcontentloaded" });
  const slider = page.getByRole("slider", { name: "Scrub intro" });
  const time = page.getByLabel("Time in seconds");
  const layer = () =>
    page
      .locator(".shared-blocks")
      .first()
      .evaluate((el) => getComputedStyle(el).translate);
  await slider.waitFor();
  const first = await layer();
  assert.equal(await time.inputValue(), "20.385");
  const box = await slider.boundingBox();
  const move = (fraction) =>
    page.mouse.move(box.x + box.width * fraction, box.y + box.height / 2, { steps: 5 });
  await move(0);
  await page.mouse.down();
  for (const [fraction, scene] of [
    [0.2, "worktrees"],
    [0.33, "cold"],
    [0.5, "setup"],
    [0.67, "cost"],
    [0.85, "clone"],
    [1, "clone"],
    [0.33, "cold"],
    [0, "agents"],
  ]) {
    await move(fraction);
    assert.equal(await page.locator(".botanical").getAttribute("data-scene"), scene);
    assert.equal(await page.locator(".plant").isVisible(), fraction === 1);
  }
  await page.mouse.up();
  assert.equal(await time.inputValue(), "0.000");
  await slider.press("ArrowRight");
  assert.equal(await time.inputValue(), "0.017");
  await slider.press("Shift+ArrowRight");
  assert.equal(await time.inputValue(), "0.117");
  await time.fill("20.385");
  await time.press("Enter");
  assert.equal(await layer(), first);
  assert.equal(new URL(page.url()).searchParams.get("t"), "20.385");
  await time.fill("26.4");
  await time.press("Enter");
  await slider.press("Space");
  await slider.waitFor({ state: "hidden" });
  await page.locator("h1").waitFor();
});
