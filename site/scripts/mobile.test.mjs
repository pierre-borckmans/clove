import assert from "node:assert/strict";
import test from "node:test";
import { preview } from "vite";
import { openPage } from "./test-browser.mjs";

async function mobilePage(t) {
  const page = await openPage(t, {
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  });
  if (!page) return;
  const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
  t.after(() => server.close());
  await page.goto(server.resolvedUrls.local[0]);
  await page.evaluate(() => document.fonts.ready);
  return page;
}

test("Every intro scene fits above its controls or beside them in landscape", async (t) => {
  const page = await mobilePage(t);
  if (!page) return;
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
