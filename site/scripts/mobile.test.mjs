import assert from "node:assert/strict";
import test from "node:test";
import { preview } from "vite";
import { openPage } from "./test-browser.mjs";

async function mobilePage(t, load = (page, url) => page.goto(url)) {
  const page = await openPage(t, {
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  });
  if (!page) return;
  const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
  t.after(() => server.close());
  await load(page, server.resolvedUrls.local[0]);
  await page.evaluate(() => document.fonts.ready);
  return page;
}

test("First load and replay start with an empty stage, even during the handoff to the map", async (t) => {
  const page = await mobilePage(t, async (page, url) => {
    const { promise, resolve } = Promise.withResolvers();
    await page.route("**/assets/*.js", async (route) => {
      await promise;
      await route.continue();
    });
    try {
      await page.goto(`${url}explore/?intro`, { waitUntil: "commit" });
      await page.locator(".git-graph").waitFor({ state: "attached" });
      assert.equal(await page.locator(".git-graph").isVisible(), false);
      assert.equal(await page.locator(".story-controls").isVisible(), false);
    } finally {
      resolve();
    }
    await page.waitForLoadState("domcontentloaded");
  });
  if (!page) return;
  const assertClean = async () => {
    assert.equal(await page.locator(".botanical").getAttribute("data-scene"), "agents");
    assert.equal(await page.locator(".git-graph").isVisible(), true);
    const visible = await page
      .locator(
        ".lane-commits, .worktree, .git-history, .ready-clones, .bloom, .prepare-image, .worktree-load, .agent-badge, .git-base",
      )
      .evaluateAll((nodes) =>
        nodes
          .filter((el) => getComputedStyle(el).opacity !== "0")
          .map((el) => el.getAttribute("class")),
      );
    assert.deepEqual(visible, []);
    assert.equal(await page.locator(".git-graph").evaluate((el) => el.getAnimations().length), 0);
    assert.equal(await page.locator(".story-stamp").textContent(), "");
  };
  await assertClean();
  assert.deepEqual(await page.locator(".intro-speed option").allTextContents(), [
    "1×",
    "1.25×",
    "1.5×",
    "2×",
  ]);
  for (const scene of ["worktrees", "peace"]) {
    await page.locator(`[data-jump="${scene}"]`).tap();
    await page.locator(".skip-intro").tap();
    if (scene === "peace") await page.locator(".git-graph").waitFor({ state: "hidden" });
    await page.locator(".replay-intro").evaluate((button) => button.click());
    await assertClean();
  }
});

test("Every intro scene fits above its controls or beside them in landscape", async (t) => {
  const page = await mobilePage(t);
  if (!page) return;
  await page.locator(".watch-intro").tap();
  await page.waitForURL("**/explore/");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => {
    const button = document.querySelector(".play-intro");
    const { x, y, width, height } = button.getBoundingClientRect();
    return button.contains(document.elementFromPoint(x + width / 2, y + height / 2));
  });
  await page.locator(".play-intro").tap();
  for (const [width, height] of [
    [320, 568],
    [375, 667],
    [430, 932],
    [768, 1024],
    [568, 320],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height });
    const broken = await page.evaluate(() => {
      const bounds = (selector) => document.querySelector(selector).getBoundingClientRect();
      return [...document.querySelectorAll("[data-jump]")].flatMap((button) => {
        button.click();
        const diagram = bounds(".git-graph");
        const controls = bounds(".story-controls");
        const text = bounds(".story-beat:not([hidden])");
        const fits = [diagram, controls, text].every(
          (r) =>
            r.left >= -1 && r.top >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1,
        );
        const apart = controls.right <= diagram.left + 1 || controls.top >= diagram.bottom - 1;
        return fits && apart ? [] : [button.dataset.jump];
      });
    });
    assert.deepEqual(broken, [], `${width} × ${height}: ${broken}`);
  }
});

test("The phone menu and sticky guide picker work by touch and adapt to rotation", async (t) => {
  const page = await mobilePage(t);
  if (!page) return;
  await page.emulateMedia({ reducedMotion: "reduce" });
  const menu = page.getByRole("button", { name: "Site menu" });
  const benchmarks = page.locator('#site-links [href="/benchmarks/"]');
  assert.equal(await benchmarks.isVisible(), false);
  await menu.tap();
  await benchmarks.tap();
  await page.waitForURL("**/benchmarks/");
  await page.locator('.topline [href="/docs/"]').tap();
  await page.waitForURL("**/docs/");
  await page.evaluate(() => window.scrollTo(0, 1000));
  const summary = page.locator(".guide-mobile summary");
  const heading = await page.locator(".topline").boundingBox();
  assert.ok(Math.abs((await summary.boundingBox()).y - heading.height) < 10);
  await summary.tap();
  await page.locator('.guide-mobile a[href="/docs/agents/"]').tap();
  await page.waitForURL("**/docs/agents/");
  await page.locator(".guide-search input").fill("fork");
  await page.locator(".guide-results a:visible").first().tap();
  await page.waitForURL("**/docs/design/checkpoints/");
  await menu.tap();
  await page.setViewportSize({ width: 844, height: 390 });
  await menu.waitFor({ state: "hidden" });
  assert.ok(await benchmarks.isVisible());
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 844);
});

test("The full flower fits on a phone and expanded recordings pan independently of controls", async (t) => {
  const page = await mobilePage(t);
  if (!page) return;
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.locator(".explore").tap();
  const plant = await page.locator(".plant").boundingBox();
  assert.ok(plant.y + plant.height <= 844);
  await page.locator('label[for="select-forks"] span').tap();
  await page.locator('label[for="forks-diff"] span').tap();
  const demo = page.locator('[data-demo="diff"]');
  await demo.locator("[data-expand]").tap();
  const zoom = demo.locator(".demo-zoom");
  await zoom.tap();
  const viewport = demo.locator(".demo-window");
  const canPan = await viewport.evaluate(
    (el) => el.scrollWidth === 2 * el.clientWidth && el.scrollLeft > 0,
  );
  assert.ok(canPan);
  const caption = demo.locator("[data-cue]");
  assert.equal(await caption.textContent(), await demo.locator("img").getAttribute("alt"));
  await demo.locator("[data-play]").tap();
  await caption.filter({ hasText: "Find feat-login" }).waitFor();
  await demo.locator("[data-play]").tap();
  await demo.locator('[data-view="tui"]').tap();
  await demo.locator(".ap-term").waitFor();
  assert.equal(await demo.locator("[data-play]").getAttribute("data-playing"), "false");
  await zoom.tap();
  assert.ok(await viewport.evaluate((el) => el.scrollWidth === el.clientWidth));
  await demo.locator("[data-expand]").tap();
  await page.locator(".demo-dialog").waitFor({ state: "detached" });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
});

test("The welcome page fits on one screen and Explore skips the intro", async (t) => {
  const page = await mobilePage(t);
  if (!page) return;
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [568, 320],
    [768, 1024],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    const dimensions = await page.evaluate(() => [
      document.documentElement.scrollWidth,
      document.documentElement.scrollHeight,
    ]);
    assert.deepEqual(dimensions, [width, height]);
    for (const selector of [".watch-intro", ".explore"]) {
      const box = await page.locator(selector).boundingBox();
      assert.ok(box.y >= 0 && box.y + box.height <= height, selector);
    }
  }
  assert.equal(await page.locator(".opening, .product, footer").count(), 0);
  assert.equal(await page.locator(".quiet-agents image").count(), 5);
  await page.getByRole("link", { name: "Explore Clove" }).tap();
  await page.waitForURL("**/explore/");
  await page.locator(".plant").waitFor();
  assert.equal(await page.locator(".story-controls").isVisible(), false);
  await page.goBack();
  await page.locator(".watch-intro").waitFor();
  await page.goto(new URL("/#select-forks", page.url()).href);
  await page.waitForURL("**/explore/#select-forks");
  assert.ok(await page.locator("#select-forks").isChecked());
});

test("The laptop arrives before the stems and leaves, with a still version for reduced motion", async (t) => {
  const page = await mobilePage(t);
  if (!page) return;
  const timings = await page.locator(".welcome-laptop").evaluate((laptop) => {
    const start = (node) => Number.parseFloat(getComputedStyle(node).animationDelay);
    return {
      laptop: getComputedStyle(laptop).animationName,
      pulse: getComputedStyle(laptop.querySelector(".watch-intro"), "::before").animationName,
      shoots: [...laptop.querySelectorAll(".quiet-agents > g")].map((shoot) => [
        start(shoot.querySelector("path")),
        start(shoot.querySelector(".quiet-leaf")),
      ]),
    };
  });
  assert.equal(timings.laptop, "laptop-arrival");
  assert.equal(timings.pulse, "play-pulse");
  assert.equal(new Set(timings.shoots.map(([stem]) => stem)).size, 5);
  for (const [stem, leaf] of timings.shoots) assert.ok(leaf > stem && stem > 0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  assert.equal(
    await page
      .locator(".welcome-laptop")
      .evaluate((el) => el.getAnimations({ subtree: true }).length),
    0,
  );
  assert.equal(await page.locator(".quiet-leaf:visible").count(), 5);
});
