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
    for (const id of ["agents", "checkout", "worktrees", "cold", "setup", "cost", "clone"]) {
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
    /generate Go code from \.proto files/,
  );
  for (const [agent, commands] of [
    ["claude", ["pnpm install", "uv sync", "Copy .env"]],
    ["codex", ["go mod download", "buf generate", "Copy .env"]],
  ])
    assert.deepEqual(
      await page.locator(`.${agent} .install-action text`).allTextContents(),
      commands,
    );
  for (const beat of ["cold", "clone"])
    assert.equal(await page.locator(`[data-beat="${beat}"] code`).textContent(), ".env");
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
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll(".golden-source, .clone-ready")].every(
        (el) => getComputedStyle(el).opacity === "1",
      ),
    undefined,
    { timeout: 7300 },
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
  await page.goto(`${server.resolvedUrls.local[0]}?t=42.185`, { waitUntil: "domcontentloaded" });
  const slider = page.getByRole("slider", { name: "Scrub intro" });
  const time = page.getByLabel("Time in seconds");
  const layer = () =>
    page
      .locator(".shared-blocks")
      .first()
      .evaluate((el) => getComputedStyle(el).translate);
  await slider.waitFor();
  const first = await layer();
  assert.equal(await time.inputValue(), "42.185");
  const box = await slider.boundingBox();
  const move = (fraction) =>
    page.mouse.move(box.x + box.width * fraction, box.y + box.height / 2, { steps: 5 });
  await move(0);
  await page.mouse.down();
  for (const [fraction, scene] of [
    [0.27, "checkout"],
    [0.39, "worktrees"],
    [0.51, "cold"],
    [0.63, "setup"],
    [0.76, "cost"],
    [0.89, "clone"],
    [1, "clone"],
    [0.51, "cold"],
    [0, "agents"],
  ]) {
    await move(fraction);
    assert.equal(await page.locator(".botanical").getAttribute("data-scene"), scene);
    assert.equal(await page.locator(".plant").isVisible(), fraction === 1);
  }
  await page.mouse.up();
  assert.equal(await time.inputValue(), "0.000");
  assert.equal(await slider.evaluate((el) => getComputedStyle(el).outlineStyle), "none");
  await page.keyboard.press("ArrowDown");
  assert.equal(await time.inputValue(), "11.000");
  await page.keyboard.press("ArrowUp");
  assert.equal(await time.inputValue(), "0.000");
  await page.keyboard.press("ArrowRight");
  assert.equal(await time.inputValue(), "0.017");
  await slider.press("Shift+ArrowRight");
  assert.equal(await time.inputValue(), "0.117");
  const enterTime = async (seconds) => {
    await time.fill(String(seconds));
    await time.press("Enter");
  };
  const opacity = (selector) =>
    page.locator(selector).evaluate((el) => Number(getComputedStyle(el).opacity));
  await enterTime(0.9);
  assert.equal(await opacity(".story-beat:visible h2"), 0);
  const shade = await opacity(".intro-vignette");
  assert.ok(shade > 0 && shade < 1);
  await enterTime(2.25);
  assert.ok((await opacity(".story-beat:visible h2")) > 0.95);
  assert.equal(await opacity(".story-beat:visible p"), 0);
  await enterTime(3.6);
  assert.equal(await opacity(".story-beat:visible p"), 1);
  assert.equal(await opacity(".git-base"), 0);
  assert.equal(await opacity(".claude .agent-badge"), 0);
  const meters = () =>
    page.locator(".setup-cost").evaluateAll((groups) =>
      groups.map((group) => {
        const transform = (selector) =>
          new DOMMatrix(getComputedStyle(group.querySelector(selector)).transform);
        return { disk: transform(".disk-fill").m42, hand: transform(".clock-minute").a };
      }),
    );
  await enterTime(37.3);
  const [building, waiting] = await meters();
  assert.ok(building.disk > 0 && building.disk < waiting.disk);
  assert.notEqual(building.hand, waiting.hand);
  await enterTime(38.4);
  const [done, second] = await meters();
  assert.ok(Math.abs(done.disk) < 0.001);
  assert.ok(second.disk > 0 && second.disk < waiting.disk);
  assert.notEqual(second.hand, done.hand);
  for (const [agent, offset] of [
    ["claude", 0],
    ["codex", 3.08],
  ]) {
    const curve = () =>
      page
        .locator(`.${agent} .curve-reveal`)
        .evaluate((el) => parseFloat(getComputedStyle(el).strokeDashoffset));
    await enterTime(4.5 + offset);
    const progress = await curve();
    assert.ok(progress > 0 && progress < 1);
    assert.equal(await opacity(`.${agent} .agent-badge`), 0);
    await enterTime(5.8 + offset);
    assert.ok(Math.abs(await curve()) < 0.001);
    assert.equal(await opacity(`.${agent} .agent-badge`), 1);
    assert.equal(await opacity(`.${agent} .assignment`), 0);
    await enterTime(6.18 + offset);
    assert.ok((await opacity(`.${agent} .assignment`)) > 0);
    assert.equal(await opacity(`.${agent} .assignment text`), 0);
    await enterTime(6.9 + offset);
    assert.equal(await opacity(`.${agent} .assignment text`), 1);
    assert.equal(await opacity(`.${agent} .assignment`), 1);
  }
  assert.deepEqual(await page.locator(".source-code text").allTextContents(), [
    "Worktree",
    "Worktree",
  ]);
  for (const [seconds, selector] of [
    [20.1, ".worktree"],
    [25.4, ".missing-deps"],
    [31.2, ".repeat-setup"],
    [37.1, ".setup-cost"],
    [44.7, ".clone-ready"],
  ]) {
    await enterTime(seconds);
    assert.equal(await opacity(`.claude ${selector}`), 1, selector);
    assert.equal(await opacity(`.codex ${selector}`), 0, selector);
  }
  await page.keyboard.press("ArrowDown");
  assert.equal(await time.inputValue(), "46.600");
  await page.keyboard.press("Home");
  assert.equal(await time.inputValue(), "0.000");
  await page.locator('[data-jump="worktrees"]').click();
  await page.keyboard.press("Space");
  await page.getByRole("button", { name: "Pause intro" }).waitFor();
  await page.keyboard.press("Space");
  await page.getByRole("button", { name: "Play intro", exact: true }).waitFor();
  await time.fill("42.185");
  await time.press("Enter");
  assert.equal(await layer(), first);
  assert.equal(new URL(page.url()).searchParams.get("t"), "42.185");
  await time.fill("47.7");
  await time.press("Enter");
  await slider.press("Space");
  await slider.waitFor({ state: "hidden" });
  await page.locator("h1").waitFor();
});
