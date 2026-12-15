import assert from "node:assert/strict";
import test from "node:test";
import { preview } from "vite";
import { openPage } from "./test-browser.mjs";

test("The first product section switches between the map, terminal UI and CLI", async (t) => {
  const page = await openPage(t);
  if (!page) return;
  const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
  t.after(() => server.close());
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`${server.resolvedUrls.local[0]}explore/#surfaces`);
  const tour = page.locator("main > section:first-child");
  const zoom = tour.locator("a.surface-zoom:visible");
  assert.equal(await tour.getAttribute("id"), "surfaces");
  assert.equal(await zoom.getAttribute("href"), "/shots/app-map.png");
  assert.equal(await tour.locator("[data-casts]").isVisible(), false);

  const side = tour.locator('label[for="tui-main"]');
  const box = await side.boundingBox();
  await side.click({ position: { x: box.width - 30, y: box.height / 2 } });
  assert.equal(await zoom.getAttribute("href"), "/shots/tui-main.png");

  await page.setViewportSize({ width: 390, height: 800 });
  await tour.locator("#tui-main").press("ArrowRight");
  await tour.locator("[data-cast-screen] .ap-player").waitFor();
  assert.equal(await tour.locator("#cli").isChecked(), true);
  assert.equal(await zoom.count(), 0);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  await tour.locator("#cli").press("ArrowRight");
  assert.equal(await zoom.getAttribute("href"), "/shots/app-map.png");
});

test("The interface carousel keeps the same frame and workflow position as clips load", async (t) => {
  const page = await openPage(t, { reducedMotion: "reduce" });
  if (!page) return;
  const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
  t.after(() => server.close());
  await page.goto(`${server.resolvedUrls.local[0]}explore/#surfaces`);
  await page.evaluate(() => document.fonts.ready);
  const frames = page.locator(".previews");
  const layout = () =>
    frames.evaluate((el) => ({
      heights: [...el.children].map((panel) => panel.offsetHeight),
      below: document.querySelector(".tour .tasks").offsetTop,
    }));
  for (const width of [1553, 1000, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    const initial = await layout();
    assert.equal(new Set(initial.heights).size, 1);
    for (const view of ["tui-main", "cli", "app-repo"]) {
      await page.locator(`[name=screen]#${view}`).evaluate((button) => button.click());
      assert.deepEqual(await layout(), initial);
      if (view === "cli") {
        for (const clip of ["new", "checkpoint", "trash", "ls"]) {
          await page.locator(`[data-cast="${clip}"]`).click();
          await frames.locator(".ap-term").waitFor();
          assert.deepEqual(await layout(), initial);
        }
      }
    }
  }
});

test("Agent branches open individually and distinguish T3 Code from agents install", async (t) => {
  const page = await openPage(t);
  if (!page) return;
  const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
  t.after(() => server.close());
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`${server.resolvedUrls.local[0]}explore/#agents`);
  const list = page.locator(".integrations");
  assert.equal(await list.locator(".branch-leaf").count(), 5);
  assert.ok(
    await list
      .locator("summary img")
      .evaluateAll((icons) => icons.length === 5 && icons.every((icon) => icon.naturalWidth > 0)),
  );
  for (const width of [1280, 320]) {
    await page.setViewportSize({ width, height: 800 });
    await list.getByText("T3 Code", { exact: true }).click();
    const open = list.locator("details[open]");
    assert.equal(await open.count(), 1);
    assert.match(await open.textContent(), /macOS.*worktreeLayout.*t3\.json/s);
    assert.equal(await open.locator("a").getAttribute("href"), "/docs/agents/#t3-code");
    await open.locator("summary").click();
    assert.equal(await open.count(), 0);
    const install = page.locator("#start dd").filter({ hasText: "See what changes" });
    assert.equal(await install.locator(".harness").count(), 4);
    const link = await install.getByRole("link").boundingBox();
    const pi = await install.locator(".mark-pi").boundingBox();
    assert.ok(link.y > pi.y + pi.height);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
  }
});

test("Setup command blocks copy just the command on narrow screens", async (t) => {
  const page = await openPage(t);
  if (!page) return;
  const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
  t.after(() => server.close());
  await page.setViewportSize({ width: 320, height: 800 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (value) => {
          window.copiedCommand = value;
        },
      },
    });
  });
  await page.goto(`${server.resolvedUrls.local[0]}explore/#start`);
  for (const command of ["clove init", "clove new feat/login", "clove agents install"]) {
    const block = page.locator("#start .workflow-command").filter({ hasText: command });
    assert.equal(await block.locator("pre code").textContent(), command);
    await block.getByRole("button", { name: `Copy ${command}`, exact: true }).click();
    assert.equal(await page.evaluate(() => window.copiedCommand), command);
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
});
