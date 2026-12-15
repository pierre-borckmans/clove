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
    for (const id of [
      "agents",
      "checkout",
      "worktrees",
      "cold",
      "setup",
      "tools",
      "cost",
      "pressure",
      "sweep",
      "warm",
      "clone",
    ]) {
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
    ["codex", ["go mod download", "Copy .env", "buf generate"]],
  ])
    assert.deepEqual(
      await page.locator(`.${agent} .install-action text`).allTextContents(),
      commands,
    );
  assert.match(await page.locator('[data-beat="tools"]').textContent(), /Nix shell/);
  assert.match(
    await page.locator('[data-beat="warm"]').textContent(),
    /direnv or mise.*buf generate/,
  );
  for (const beat of ["cold", "warm", "clone"])
    assert.ok(
      (await page.locator(`[data-beat="${beat}"] code`).allTextContents()).includes(".env"),
    );
  await page.locator('[data-jump="cost"]').click();
  await page.getByRole("button", { name: "Play intro" }).click();
  const advance = () =>
    page.locator('[aria-current="step"] i').evaluate((el) => el.getAnimations()[0].finish());
  await advance();
  await page.locator('[data-beat="pressure"]').waitFor();
  const names = await page.locator(".build-branch").allTextContents();
  assert.equal(names.length, 4);
  assert.deepEqual(await page.locator(".ready-clones text").allTextContents(), names);
  await advance();
  await page.locator('[data-beat="sweep"]').waitFor();
  assert.match(await page.locator(".story-beat:visible p").textContent(), /check for local edits/);
  await advance();
  await page.locator('[data-beat="warm"]').waitFor();
  assert.deepEqual(await page.locator(".warm-detail").allTextContents(), [
    ".env",
    "direnv → Nix",
    "uv · go · pnpm",
    "buf generate",
  ]);
  assert.equal(
    await page.locator(".ready-clones").evaluate((el) => getComputedStyle(el).opacity),
    "0",
  );
  await advance();
  await page.locator('[data-beat="clone"]').waitFor();
  assert.equal(await scene(), "clone");
  assert.equal(await page.locator(".fresh-leaf .clone-cost .stopwatch-hand").count(), names.length);
  assert.match(
    await page.locator(".story-beat:visible p").textContent(),
    /golden image.*copy-on-write/,
  );
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll(".golden-source, .ready-clones text")].every(
        (el) => getComputedStyle(el).opacity === "1",
      ),
    undefined,
    { timeout: 7300 },
  );
  assert.equal(
    await page.locator(".worktree-load").evaluate((el) => getComputedStyle(el).opacity),
    "0",
  );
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
      breeze: getComputedStyle(sky.querySelector(".blade")).animationName,
      pollen: getComputedStyle(sky.querySelector(".pollen circle")).animationName,
    }));
  assert.deepEqual(await motion(), {
    stars: ["starlight", "starlight"],
    leaf: "light-vein",
    breeze: "leaf-breeze",
    pollen: "pollen-drift",
  });
  await page.locator('label[for="select-setup"] span').click();
  assert.equal((await motion()).leaf, "none");
  const growth = await page.locator(".leaf-group:has(input:checked)").evaluate((group) => {
    const stem = getComputedStyle(group.querySelector(".primary-stem"));
    const delays = [...group.querySelectorAll(".stem")].map((el) =>
      parseFloat(getComputedStyle(el).animationDelay),
    );
    return { duration: parseFloat(stem.transitionDuration), delays };
  });
  assert.ok(growth.duration > 0);
  assert.ok(growth.delays[0] >= growth.duration);
  assert.ok(growth.delays.every((delay, i) => !i || delay > growth.delays[i - 1]));
  await page.locator('label[for="setup-suggest"] span').click();
  assert.equal(await selected(), "setup-suggest");
  await page.waitForFunction(() => {
    const group = document.querySelector(".leaf-group:has(input:checked)");
    const still = (selector) =>
      getComputedStyle(group.querySelector(selector)).getPropertyValue("--bend") === "0deg";
    return still(".blade") && still(".topic-choice:checked + .sprout .bud");
  });
  assert.match(
    await page
      .locator(".sprout:visible .bud")
      .first()
      .evaluate((el) => getComputedStyle(el).animationName),
    /leaf-breeze/,
  );
  const checkJoins = async () => {
    const gaps = await page
      .locator(".leaf-group:has(input:checked) .sprout")
      .evaluateAll((sprouts) =>
        sprouts.map((sprout) => {
          const stem = sprout.querySelector(".stem");
          const tip = stem
            .getPointAtLength(stem.getTotalLength())
            .matrixTransform(stem.getScreenCTM());
          const bud = sprout.querySelector(".bud");
          const root = new DOMPoint(0, 0).matrixTransform(bud.getScreenCTM());
          return Math.hypot(tip.x - root.x, tip.y - root.y);
        }),
      );
    assert.equal(gaps.length, 4);
    assert.ok(
      gaps.every((gap) => gap < 0.1),
      gaps.join(", "),
    );
  };
  await checkJoins();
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
  await page.locator('[data-jump="warm"]').click();
  assert.equal(await scene(), "warm");
  assert.equal(
    await page.locator(".image-ready").evaluate((el) => getComputedStyle(el).opacity),
    "1",
  );
  await page.locator('[data-jump="clone"]').click();
  assert.equal(await scene(), "clone");
  assert.equal(
    await page.locator(".golden-source").evaluate((el) => getComputedStyle(el).opacity),
    "1",
  );
  await page.keyboard.press("Escape");
  assert.deepEqual(await motion(), {
    stars: ["none", "none"],
    leaf: "none",
    breeze: "none",
    pollen: "none",
  });
  for (const id of ["worktrees", "prs", "cleanup", "forks", "setup", "agent"]) {
    await page.locator(`label[for="select-${id}"] span`).click();
    await checkJoins();
  }
  const icons = await page.locator(".specimen:visible .medallion").evaluateAll((badges) =>
    badges.map((badge) => {
      const leaf = badge.closest(".blade, .bud");
      const use = leaf.querySelector("use");
      const outline = use
        ? document.querySelector(`${use.getAttribute("href")} path`)
        : leaf.querySelector("path");
      const frame = (use ?? outline).getScreenCTM().inverse().multiply(badge.getScreenCTM());
      if (use) frame.f -= use.y.baseVal.value;
      const radius = badge.r.baseVal.value;
      return Array.from({ length: 16 }, (_, i) => {
        const angle = (i * Math.PI) / 8;
        const edge = new DOMPoint(radius * Math.cos(angle), radius * Math.sin(angle));
        return outline.isPointInFill(edge.matrixTransform(frame));
      }).every(Boolean);
    }),
  );
  assert.equal(icons.length, 10);
  assert.ok(icons.every(Boolean), "Icon rims stay inside all six leaf and four bud shapes");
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
  await page.goto(`${server.resolvedUrls.local[0]}?t=70.605`, { waitUntil: "domcontentloaded" });
  const slider = page.getByRole("slider", { name: "Scrub intro" });
  const time = page.getByLabel("Time in seconds");
  const layer = () =>
    page
      .locator(".fresh-leaf")
      .first()
      .evaluate((el) => getComputedStyle(el).scale);
  await slider.waitFor();
  const first = await layer();
  assert.notEqual(first, "none");
  assert.equal(await time.inputValue(), "70.605");
  const box = await slider.boundingBox();
  const move = (fraction) =>
    page.mouse.move(box.x + box.width * fraction, box.y + box.height / 2, { steps: 5 });
  await move(0);
  await page.mouse.down();
  const middle = await page.locator("[data-jump]").evaluateAll(
    (buttons, end) => {
      let ms = 0;
      return Object.fromEntries(
        buttons.map(({ dataset }) => {
          const duration = Number(dataset.ms);
          const fraction = (ms + duration / 2) / end;
          ms += duration;
          return [dataset.jump, fraction];
        }),
      );
    },
    Number(await slider.getAttribute("max")),
  );
  for (const [scene, fraction] of [
    ...Object.entries(middle),
    ["clone", 1],
    ["cold", middle.cold],
    ["agents", 0],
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
    page.locator(".git-lane .setup-cost").evaluateAll((groups) =>
      groups.map((group) => {
        const transform = (selector) =>
          new DOMMatrix(getComputedStyle(group.querySelector(selector)).transform);
        return { disk: transform(".disk-fill").m42, hand: transform(".clock-minute").a };
      }),
    );
  await enterTime(35.8);
  assert.equal(await opacity(".tool-error"), 0);
  await enterTime(37.5);
  assert.equal(await opacity(".tool-error"), 1);
  assert.equal(await opacity(".shell-status"), 0);
  await enterTime(38.8);
  assert.equal(await opacity(".shell-status"), 1);
  assert.equal(await opacity(".codex .codegen"), 1);
  assert.ok((await opacity(".git-lane.claude")) < 0.5);
  await enterTime(43.3);
  const [building, waiting] = await meters();
  assert.ok(building.disk > 0 && building.disk < waiting.disk);
  assert.notEqual(building.hand, waiting.hand);
  await enterTime(44.4);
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
    [43.1, ".setup-cost"],
  ]) {
    await enterTime(seconds);
    assert.equal(await opacity(`.claude ${selector}`), 1, selector);
    assert.equal(await opacity(`.codex ${selector}`), 0, selector);
  }
  const pressure = () =>
    page.locator(".used-space").evaluate((el) => parseFloat(getComputedStyle(el).scale));
  await enterTime(48.9);
  const two = await pressure();
  assert.equal(await opacity(".extra-build.fourth"), 0);
  assert.equal(await opacity(".extra-build:not(.fourth)"), 0);
  await enterTime(50.2);
  const three = await pressure();
  assert.equal(await opacity(".extra-build:not(.fourth)"), 1);
  assert.equal(await opacity(".extra-build.fourth"), 0);
  assert.equal(await opacity(".disk-warning"), 0);
  await enterTime(51.8);
  assert.ok(two < three && three < (await pressure()));
  assert.equal(await opacity(".extra-build.fourth"), 1);
  assert.equal(await opacity(".disk-warning"), 1);
  const full = await pressure();
  await enterTime(54.78);
  assert.equal(await opacity(".fourth .merged-badge"), 1);
  assert.equal(await pressure(), full);
  await enterTime(56.4);
  assert.equal(await opacity(".broom"), 1);
  assert.equal(await opacity(".extra-build:not(.fourth) .old-worktree"), 0);
  assert.equal(await opacity(".fourth .old-worktree"), 1);
  assert.equal(await pressure(), three);
  await enterTime(58.25);
  assert.equal(await opacity(".fourth .old-worktree"), 0);
  assert.equal(await opacity(".space-recovered"), 1);
  assert.equal(await pressure(), two);
  await enterTime(51.8);
  assert.equal(await pressure(), full);
  assert.equal(await opacity(".extra-build:not(.fourth) .old-worktree"), 1);
  assert.equal(await opacity(".broom"), 0);
  for (const [seconds, count] of [
    [60.5, 0],
    [61.9, 1],
    [63.2, 2],
    [64.55, 3],
    [65.9, 4],
  ]) {
    await enterTime(seconds);
    assert.equal(await opacity(".ready-clones"), 0);
    assert.equal(await opacity(".image-ready"), 0);
    const checks = await page
      .locator(".warm-check")
      .evaluateAll(
        (nodes) => nodes.filter((node) => getComputedStyle(node).opacity === "1").length,
      );
    assert.equal(checks, count);
  }
  await enterTime(66.8);
  assert.equal(await opacity(".image-ready"), 1);
  assert.equal(await opacity(".ready-clones"), 0);
  await enterTime(70.605);
  assert.equal(await opacity(".prepare-image"), 0);
  assert.equal(await opacity(".worktree-load"), 0);
  assert.equal(await opacity(".golden-source"), 1);
  assert.ok((await opacity(".sprouting-clone:first-child .fresh-leaf")) > 0);
  assert.equal(await opacity(".sprouting-clone:last-child .fresh-leaf"), 0);
  await page.keyboard.press("ArrowDown");
  assert.equal(await time.inputValue(), "75.300");
  await page.keyboard.press("Home");
  assert.equal(await time.inputValue(), "0.000");
  await page.locator('[data-jump="worktrees"]').click();
  await page.keyboard.press("Space");
  await page.getByRole("button", { name: "Pause intro" }).waitFor();
  await page.keyboard.press("Space");
  await page.getByRole("button", { name: "Play intro", exact: true }).waitFor();
  await time.fill("70.605");
  await time.press("Enter");
  assert.equal(await layer(), first);
  assert.equal(new URL(page.url()).searchParams.get("t"), "70.605");
  await time.fill("76.4");
  await time.press("Enter");
  await slider.press("Space");
  await slider.waitFor({ state: "hidden" });
  await page.locator("h1").waitFor();
});
