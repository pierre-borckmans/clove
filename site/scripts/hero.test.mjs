import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { createServer, preview } from "vite";
import { openPage } from "./test-browser.mjs";

test("Escape skips both the first intro and a replay without clicking the controls", async (t) => {
  const page = await openPage(t);
  if (!page) return;
  const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
  t.after(() => server.close());
  await page.goto(server.resolvedUrls.local[0]);
  await page.getByRole("link", { name: "Watch intro" }).click();
  await page.waitForURL("**/explore/");

  const skip = async () => {
    await page.locator(".story-controls").waitFor();
    await page.keyboard.press("Escape");
    assert.equal(await page.locator(".story-controls").isVisible(), false);
    assert.equal(await page.locator(".plant").isVisible(), true);
    assert.equal(await page.locator("#overview:focus").count(), 1);
  };
  await skip();
  await page.getByRole("button", { name: "Replay intro" }).click();
  await skip();
});

test("Git intro leads to the feature map and respects motion preferences", async (t) => {
  const page = await openPage(t);
  if (!page) return;
  const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
  t.after(() => server.close());
  await page.goto(server.resolvedUrls.local[0], { waitUntil: "domcontentloaded" });
  await page.getByRole("link", { name: "Watch intro" }).click();
  await page.waitForURL("**/explore/");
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
      "meet",
      "warm",
      "clone",
      "refresh",
      "peace",
    ]) {
      await page.locator(`[data-jump="${id}"]`).click();
      assert.equal(await scene(), id);
      if (id === "checkout") {
        const gaps = await page
          .locator(".assignment, .branch-name, .head-after")
          .evaluateAll((items) =>
            items.map(
              (item) =>
                item.querySelector("text").getBBox().x -
                item.querySelector("use, path").getBBox().x -
                item.querySelector("use, path").getBBox().width,
            ),
          );
        assert.ok(
          gaps.every((gap) => gap >= 5),
          gaps.join(","),
        );
      }
      if (id === "tools") {
        const timings = await page.evaluate(() =>
          [
            ".tool-branches path:first-child",
            ".tool-message",
            '[data-beat="tools"] h2',
            ".tool-branches path:last-child",
            ".shell-status",
            '[data-beat="tools"] p',
          ].map((selector) =>
            parseFloat(getComputedStyle(document.querySelector(selector)).animationDelay),
          ),
        );
        assert.ok(
          timings.every((delay, i) => i === 0 || delay > timings[i - 1]),
          timings.join(","),
        );
      }
      assert.ok(await page.locator(".story-beat:visible p :is(b, strong)").count(), id);
      if (
        [
          "checkout",
          "cold",
          "setup",
          "tools",
          "pressure",
          "sweep",
          "clone",
          "refresh",
          "peace",
        ].includes(id)
      ) {
        assert.equal(await page.locator(".story-beat:visible p br").count(), 1, id);
      }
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
  await page.locator('[data-beat="meet"]').waitFor();
  assert.equal(await page.locator(".meet-name .wordmark svg").count(), 1);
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
  await page.locator('[data-beat="refresh"]').waitFor();
  await advance();
  await page.locator('[data-beat="peace"]').waitFor();
  assert.deepEqual(
    await page
      .locator(".quiet-agents image")
      .evaluateAll((images) => images.map((image) => image.getAttribute("href"))),
    ["claude", "codex", "pi", "opencode", "t3-code"].map((agent) => `/agents/${agent}.svg`),
  );
  assert.equal(await page.locator(".laptop-load").isVisible(), false);
  assert.equal(await page.locator(".disk-warning").isVisible(), false);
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
  const drifts = await page.locator(".sky").evaluate((sky) =>
    sky
      .getAnimations({ subtree: true })
      .filter((a) => a.animationName === "starlight")
      .map((a) => new Set(a.effect.getKeyframes().map((frame) => frame.transform)).size),
  );
  assert.equal(drifts.length, 2);
  assert.ok(drifts.every((positions) => positions > 1));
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

test("The intro seeks within and across chapters while preserving playback speed and pause", async (t) => {
  const page = await openPage(t);
  if (!page) return;
  const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
  t.after(() => server.close());
  await page.goto(`${server.resolvedUrls.local[0]}explore/?intro`);
  await page.evaluate(() => document.fonts.ready);
  await page.locator(".play-intro").click();
  const speed = page.getByLabel("Intro playback speed");
  await page.mouse.move(0, 0);
  for (const control of await page.locator(".story-controls :is(button, select)").all()) {
    await control.focus();
    assert.equal(await control.evaluate((el) => getComputedStyle(el).outlineStyle), "none");
    assert.equal(await page.locator(".story-stamp").isVisible(), false);
  }
  await speed.selectOption("2");
  const timeline = page.locator(".story-timeline");
  const box = await timeline.boundingBox();
  const durations = await page
    .locator("[data-jump]")
    .evaluateAll((buttons) =>
      buttons.map((button) => [button.dataset.jump, Number(button.dataset.ms)]),
    );
  const duration = durations.reduce((sum, [, ms]) => sum + ms, 0);
  const move = (ms) => page.mouse.move(box.x + (box.width * ms) / duration, box.y + box.height / 2);
  const current = timeline.locator('[aria-current="step"]');
  const clock = () => current.locator("i").evaluate((el) => el.getAnimations()[0].currentTime);
  const scene = () => current.getAttribute("data-jump");
  await move(0);
  await page.mouse.down();
  let start = 0;
  for (const [name, ms] of durations) {
    await move(start + ms / 2);
    assert.equal(await scene(), name);
    assert.ok(Math.abs((await clock()) - ms / 2) < 20);
    assert.deepEqual(await timeline.boundingBox(), box);
    start += ms;
  }
  const fourth = page.locator(".extra-build.fourth");
  await move(51800);
  assert.equal(await fourth.evaluate((el) => getComputedStyle(el).opacity), "1");
  await move(48500);
  assert.equal(await fourth.evaluate((el) => getComputedStyle(el).opacity), "0");
  await page.mouse.up();
  const before = await clock();
  await page.keyboard.press("ArrowRight");
  assert.equal(await clock(), before + 100);
  await page.keyboard.press("Shift+ArrowLeft");
  assert.equal(await clock(), before - 900);
  await page.keyboard.press("Space");
  await move(38000);
  await page.mouse.down();
  await move(39700);
  await page.mouse.up();
  await page.locator('[data-jump="cost"][aria-current]').waitFor();
  const rates = () =>
    page
      .locator(".botanical")
      .evaluate((el) => [
        ...new Set(el.getAnimations({ subtree: true }).map((a) => a.playbackRate)),
      ]);
  assert.deepEqual(await rates(), [2]);
  await speed.selectOption("1.5");
  assert.deepEqual(await rates(), [1.5]);
  await page.getByRole("button", { name: "Pause intro" }).click();
  await page.keyboard.press("Tab");
  await page.keyboard.press("End");
  assert.equal(await scene(), "peace");
  await page.keyboard.press("Home");
  assert.equal(await scene(), "agents");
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
  await page.goto(`${server.resolvedUrls.local[0]}?t=75.605`, { waitUntil: "domcontentloaded" });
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
  assert.equal(await time.inputValue(), "75.605");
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
    ["peace", 1],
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
  await enterTime(34.85);
  assert.equal(await opacity(".tool-message"), 0);
  await enterTime(35.6);
  assert.equal(await opacity(".tool-message"), 1);
  assert.equal(await opacity(".story-beat:visible h2"), 0);
  await enterTime(36.3);
  assert.equal(await opacity(".story-beat:visible h2"), 1);
  assert.equal(await opacity(".shell-status"), 0);
  await enterTime(38.8);
  assert.equal(await opacity(".shell-status"), 1);
  assert.equal(await opacity(".codex .codegen"), 1);
  assert.ok((await opacity(".git-lane.claude")) < 0.5);
  await enterTime(41.6);
  assert.equal(await opacity(".codex .repeat-setup"), 0);
  assert.equal(await opacity(".build-question"), 1);
  assert.equal(await opacity(".build-question + span"), 0);
  await enterTime(43.3);
  assert.equal(await opacity(".build-question"), 0);
  assert.equal(await opacity(".build-question + span"), 1);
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
  assert.equal(await opacity(".intro-green"), 0);
  await enterTime(60.4);
  assert.equal(await opacity(".meet-name .wordmark span"), 1);
  assert.equal(await opacity(".bloom"), 0);
  await enterTime(63.3);
  assert.equal(await opacity(".intro-green"), 1);
  assert.equal(await opacity(".bloom"), 1);
  for (const [seconds, count] of [
    [65.5, 0],
    [66.9, 1],
    [68.2, 2],
    [69.55, 3],
    [70.9, 4],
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
  await enterTime(71.8);
  assert.equal(await opacity(".image-ready"), 1);
  assert.equal(await opacity(".ready-clones"), 0);
  await enterTime(75.605);
  assert.equal(await opacity(".prepare-image"), 0);
  assert.equal(await opacity(".worktree-load"), 0);
  assert.equal(await opacity(".golden-source"), 1);
  assert.ok((await opacity(".sprouting-clone:first-child .fresh-leaf")) > 0);
  assert.equal(await opacity(".sprouting-clone:last-child .fresh-leaf"), 0);
  await page.keyboard.press("ArrowDown");
  assert.equal(await time.inputValue(), "80.300");
  await enterTime(83.4);
  assert.equal(await opacity(".refresh-ring"), 1);
  assert.equal(await opacity(".update-ready"), 0);
  await enterTime(85.5);
  assert.equal(await opacity(".refresh-ring"), 0);
  assert.equal(await opacity(".update-ready"), 1);
  await enterTime(90.5);
  assert.equal(await opacity(".laptop"), 1);
  assert.equal(await opacity(".ready-clones"), 0);
  assert.equal(await page.locator(".quiet-screen").isVisible(), true);
  await page.keyboard.press("Home");
  assert.equal(await time.inputValue(), "0.000");
  await page.locator('[data-jump="worktrees"]').click();
  await page.keyboard.press("Space");
  await page.getByRole("button", { name: "Pause intro" }).waitFor();
  await page.keyboard.press("Space");
  await page.getByRole("button", { name: "Play intro", exact: true }).waitFor();
  await time.fill("75.605");
  await time.press("Enter");
  assert.equal(await layer(), first);
  assert.equal(new URL(page.url()).searchParams.get("t"), "75.605");
  await time.fill("92.2");
  await time.press("Enter");
  await slider.press("Space");
  await slider.waitFor({ state: "hidden" });
  await page.locator("h1").waitFor();
});

test("Experiments keeps the viewing preference and plays only the current leaf", async (t) => {
  const page = await openPage(t);
  if (!page) return;
  const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
  t.after(() => server.close());
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`${server.resolvedUrls.local[0]}explore/#select-forks`);
  const demo = page.locator("[data-demo]:visible");
  const select = (name) => page.locator(`label[for="${name}"] span`).click();
  const view = (name) => demo.locator(`[data-view="${name}"]`).click();
  const surface = () => demo.locator("[aria-pressed=true]").getAttribute("data-view");
  const terminal = demo.locator(".ap-term");
  const play = demo.locator("[data-play]");
  const expand = demo.locator("[data-expand]");
  assert.equal(await surface(), "app");
  for (const id of ["forks", "fork", "checkpoint", "rewind", "diff"]) {
    if (id !== "forks") {
      await select(`forks-${id}`);
      assert.equal(await surface(), "tui");
    }
    await view("app");
    const image = demo.locator("img");
    assert.equal(await image.getAttribute("src"), `/demos/${id}.png`);
    await image.evaluate((img) => img.decode());
    assert.equal(await play.isVisible(), true);
    assert.equal(await demo.locator("video").evaluate((v) => v.paused), true);
    for (const choice of ["cli", "tui"]) {
      await view(choice);
      await terminal.waitFor();
      await page.waitForFunction(() =>
        document.querySelector("[data-demo] .ap-term")?.textContent?.trim(),
      );
      assert.equal(await page.locator("[data-demo] .ap-term").count(), 1);
      assert.equal(await demo.locator(".ap-overlay-start").isVisible(), false);
      assert.equal(await play.getAttribute("aria-label"), "Play recording");
    }
  }
  await play.click();
  await demo.locator('[data-playing="true"]').waitFor();
  await play.click();
  await demo.locator('[data-playing="false"]').waitFor();
  await expand.click();
  assert.ok(await page.locator(".demo-dialog").isVisible());
  await page.keyboard.press("Escape");
  await page.locator(".demo-dialog").waitFor({ state: "detached" });
  assert.equal(await demo.getAttribute("data-demo"), "diff");
  await select("select-setup");
  assert.equal(await page.locator("[data-demo] .ap-term").count(), 0);
  await select("select-forks");
  assert.equal(await surface(), "tui");
  await view("cli");
  await page.reload();
  assert.equal(await surface(), "cli");
  await page.setViewportSize({ width: 390, height: 844 });
  await terminal.waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  await expand.click();
  const stage = demo.locator(".demo-stage");
  const edges = await stage.evaluate((el) => {
    const player = el.querySelector(".ap-player");
    const start = player.getBoundingClientRect().left - el.getBoundingClientRect().left;
    el.scrollLeft = el.scrollWidth;
    const end = el.getBoundingClientRect().right - player.getBoundingClientRect().right;
    return { start, end };
  });
  assert.ok(edges.start >= -1 && edges.end >= -1, JSON.stringify(edges));
  await expand.click();
  await page.locator(".demo-dialog").waitFor({ state: "detached" });
  await page.mouse.click(5, 5);
  assert.ok(await page.locator("#overview").isChecked());
  assert.deepEqual(errors, []);
});

test("Diff loops the guided tour from the clone list through the changed lines", async (t) => {
  const page = await openPage(t);
  if (!page) return;
  const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
  t.after(() => server.close());
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${server.resolvedUrls.local[0]}explore/#forks-diff`);
  const demo = page.locator("[data-demo=diff]");
  const play = demo.locator("[data-play]");
  const video = demo.locator("video");
  const cue = (text, timeout = 4000) =>
    demo.locator("[data-cue]").filter({ hasText: text }).waitFor({ timeout });
  await cue("Find feat-login");
  assert.ok(await video.evaluate((v) => v.muted && v.loop && !v.paused));
  await cue("Open the worktree", 6000);
  await play.click();
  await demo.locator('[data-playing="false"]').waitFor();
  await video.evaluate((v) => {
    v.currentTime = v.duration - 0.8;
  });
  await cue("7,200");
  await play.click();
  await cue("Find feat-login");
  await demo.locator('[data-view="tui"]').click();
  assert.equal(await page.locator("[data-demo] video").count(), 0);
  await cue("clone list");
  const terminal = demo.locator(".ap-term");
  const fullScreen = /repos.*clones.*feat-login.*TIMINGS.*v changes.*q quit/s;
  assert.match(await terminal.textContent(), fullScreen);
  const bounds = await terminal.boundingBox();
  await cue("View the three", 5500);
  assert.deepEqual(await terminal.boundingBox(), bounds);
  assert.equal(await demo.locator("[data-cue] kbd").textContent(), "v");
  assert.equal(await demo.locator(".demo-keys kbd").textContent(), "v");
  await cue("Expand packages/auth", 6500);
  assert.equal(await demo.locator(".demo-keys kbd").textContent(), "↵");
  await cue("session limits", 9500);
  assert.match(await terminal.textContent(), /maxAge.*3600.*maxAge.*7200/s);
  await cue("clone list");
  assert.match(await terminal.textContent(), fullScreen);
  await demo.locator('[data-view="cli"]').click();
  await cue("Inspect the patch", 7000);
  await terminal.filter({ hasText: /3600.*7200/s }).waitFor();
  await cue("Group changes");
  assert.deepEqual(errors, []);
});

test("Switching recording tabs preserves both playback and the toolbar state", async (t) => {
  const page = await openPage(t);
  if (!page) return;
  const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
  t.after(() => server.close());
  await page.goto(`${server.resolvedUrls.local[0]}explore/#forks-diff`);
  const demo = page.locator("[data-demo=diff]");
  const play = demo.locator("[data-play]");
  await demo.locator("video").evaluate((v) => v.play());
  await play.evaluate((button) => {
    new MutationObserver(() => (button.dataset.changed = "true")).observe(button, {
      attributes: true,
      attributeFilter: ["data-playing"],
    });
  });
  for (const playing of [true, false, true]) {
    if ((await play.getAttribute("data-playing")) !== String(playing)) {
      await play.click();
      await demo.locator(`[data-playing="${playing}"]`).waitFor();
      await play.evaluate((button) => delete button.dataset.changed);
    }
    for (const surface of ["tui", "cli", "app"]) {
      await demo.locator(`[data-view="${surface}"]`).click();
      if (surface === "app") {
        assert.equal(await demo.locator("video").evaluate((v) => v.paused), !playing);
      } else {
        await demo.locator(".ap-term").filter({ hasText: /\S/ }).waitFor();
        if (playing) await demo.locator("[data-cue]").filter({ hasText: /\S/ }).waitFor();
      }
      assert.equal(
        await play.getAttribute("aria-label"),
        playing ? "Pause recording" : "Play recording",
      );
      assert.equal(await play.getAttribute("data-changed"), null);
    }
  }
});

const demos = JSON.parse(
  readFileSync(new URL("../src/data/leaf-demos.json", import.meta.url), "utf8"),
);

test("Every tour has a source release and full terminal dimensions", () => {
  const read = (file) => readFileSync(new URL(`../public/demos/${file}`, import.meta.url), "utf8");
  const versions = JSON.parse(read("versions.json"));
  for (const [id, example] of Object.entries(demos)) {
    assert.match(read(`${id}.vtt`), /^WEBVTT/);
    const files = example.tui ? [".mp4", "-cli.cast", "-tui.cast"] : [".mp4"];
    for (const suffix of files) {
      assert.ok(existsSync(new URL(`../public/demos/${id}${suffix}`, import.meta.url)));
      const version = versions[id + suffix];
      assert.match(version.tag, /^v\d+\.\d+\.\d+$/);
      assert.match(version.commit, /^[a-f0-9]{40}$/);
    }
    if (!example.tui) continue;
    const markers = read(`${id}-tui.cast`)
      .trim()
      .split("\n")
      .slice(1)
      .map((line) => JSON.parse(line))
      .filter(([, type]) => type === "m")
      .map(([time]) => time);
    assert.ok(markers.length > 1 && markers.every((time, i) => !i || time > markers[i - 1]), id);
    const [header, first] = read(`${id}-tui.cast`)
      .split("\n", 2)
      .map((line) => JSON.parse(line));
    assert.deepEqual(header, { version: 2, width: 136, height: 40 });
    assert.ok(first[2].includes("\x1b[?1049h"));
  }
});

test("Tour scrubber seeks in both directions and keeps the key and caption in sync", async (t) => {
  const page = await openPage(t);
  if (!page) return;
  const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
  t.after(() => server.close());
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${server.resolvedUrls.local[0]}explore/#forks-diff`);
  const demo = page.locator("[data-demo=diff]");
  const slider = demo.getByRole("slider");
  const cue = demo.locator("[data-cue]");
  const key = demo.locator(".demo-keys kbd");
  const seek = async (position, caption) => {
    await demo.locator(".demo-ticks i").first().waitFor({ state: "attached" });
    const stage = await demo.locator(".demo-stage").boundingBox();
    assert.ok(Math.abs(stage.width / stage.height - 20 / 11) < 0.01);
    const rect = await slider.boundingBox();
    await slider.click({ position: { x: rect.width * position, y: rect.height / 2 } });
    await cue.filter({ hasText: caption }).waitFor();
    assert.equal(await demo.locator("[data-play]").getAttribute("data-playing"), "false");
  };
  await seek(0.9, "7,200");
  await seek(0.25, "Open the worktree");
  await demo.locator('[data-view="tui"]').click();
  await seek(0.61, "Expand packages/auth");
  assert.equal(await key.textContent(), "↵");
  await demo
    .locator(".ap-term")
    .filter({ hasText: /packages\/auth.*session\.ts/s })
    .waitFor();
  await seek(0.04, "clone list");
  await demo
    .locator(".ap-term")
    .filter({ hasText: /repos.*clones/s })
    .waitFor();
  assert.equal(await key.count(), 0);
  const position = await slider.inputValue();
  await slider.press("Shift+ArrowRight");
  assert.equal(Number(await slider.inputValue()), Number(position) + 1);
  await demo.locator('[data-view="cli"]').click();
  await seek(0.91, "Inspect the patch");
  await demo
    .locator(".ap-term")
    .filter({ hasText: /3600.*7200/s })
    .waitFor();
  await seek(0.12, "Group changes");
  await slider.press("Space");
  await demo.locator('[data-playing="true"]').waitFor();
  assert.deepEqual(errors, []);
});

test("Leaf tours load on demand and a desktop-only view preserves the terminal preference", async (t) => {
  const page = await openPage(t);
  if (!page) return;
  const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
  t.after(() => server.close());
  await page.emulateMedia({ reducedMotion: "reduce" });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const assets = [];
  page.on("request", (r) => {
    if (r.url().includes("/demos/")) assets.push(r.url());
  });
  await page.goto(`${server.resolvedUrls.local[0]}explore/#agent-sessions`);
  const demo = page.locator("[data-demo]:visible");
  await demo.locator("video").waitFor();
  assert.ok(
    assets.every((url) => url.includes("/sessions.")),
    assets.join(", "),
  );
  const entries = await page
    .locator("[data-demo]")
    .evaluateAll((nodes) =>
      nodes.map((el) => [
        el.dataset.demo,
        el.closest(".leaf-detail").previousElementSibling.htmlFor,
      ]),
    );
  assert.deepEqual(entries.map(([id]) => id).sort(), Object.keys(demos).sort());
  await demo.locator('[data-view="tui"]').click();
  for (const [id, hash] of entries) {
    await page.evaluate((hash) => {
      location.hash = hash;
    }, hash);
    await page.locator(`[data-demo="${id}"]`).waitFor();
    assert.equal(await demo.getAttribute("data-surface"), demos[id].tui ? "tui" : "app");
    if (demos[id].tui) {
      await demo.locator(".ap-term").filter({ hasText: /\S/ }).waitFor();
      await demo.locator('[data-view="cli"]').click();
      await demo.locator(".ap-term").filter({ hasText: /clove/ }).waitFor();
      await demo.locator('[data-view="app"]').click();
    } else {
      assert.equal(await demo.locator("[data-view]").count(), 1);
    }
    await demo.locator("img").evaluate((img) => img.decode());
    await demo.locator("input[type=range]:enabled").waitFor();
    assert.equal(await demo.locator("video").evaluate((video) => video.paused), true);
    if (demos[id].tui) await demo.locator('[data-view="tui"]').click();
  }
  assert.deepEqual(errors, []);
});
