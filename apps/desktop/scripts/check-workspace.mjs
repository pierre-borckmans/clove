import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch();
const base = "http://localhost:1420/#/";
const repo = "repo/mono-3fa81c02";
try {
  const page = await browser.newPage({ viewport: { width: 820, height: 520 }, colorScheme: "dark" });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (msg) => {
    if (msg.type() === "error" && msg.text().includes("Cannot update a component")) errors.push(msg.text());
  });
  const button = (name) => page.getByRole("button", { name, exact: typeof name === "string" });
  const click = (name) => button(name).click();
  const link = (name) => page.getByRole("link", { name, exact: true }).click();
  const visible = (text) => page.getByText(text, { exact: true }).filter({ visible: true }).first().waitFor();
  const pressEscape = () => page.keyboard.press("Escape");
  await page.goto(base + repo);
  await visible("Golden image");
  assert.equal(await button("List").getAttribute("aria-pressed"), "true");
  const image = button(/^Golden image/);
  assert.equal(await image.getAttribute("aria-expanded"), "false");
  await image.click();
  await visible("Generation 14");
  await page.getByText("pnpm", { exact: true }).first().hover();
  const tip = page.locator('[data-slot="tooltip-content"]');
  const path = tip.getByText("pnpm-lock.yaml", { exact: true }).first();
  assert.ok(
    await path.evaluate((el) => {
      el.textContent = `packages/${"nested/".repeat(20)}pnpm-lock.yaml`;
      const grid = el.parentElement;
      return grid.scrollWidth <= grid.clientWidth && el.scrollWidth <= el.clientWidth;
    }),
  );
  await pressEscape();
  await image.click();
  const rail = page.getByTitle("Collapse sidebar", { exact: true }).and(button("Toggle sidebar"));
  await rail.click();
  const expand = page.getByTitle("Expand sidebar", { exact: true }).and(button("Toggle sidebar"));
  assert.equal(await expand.getAttribute("aria-expanded"), "false");
  await expand.click();
  assert.equal(await rail.getAttribute("aria-expanded"), "true");
  await click(/Switch machine/);
  await visible("homelab");
  await pressEscape();
  await click("Disk");
  const tabs = page.getByRole("group", { name: "Repository view" });
  const highlight = tabs.locator(".segmented-highlight");
  assert.equal(await highlight.evaluate((el) => getComputedStyle(el).viewTransitionName), "none");
  await page.waitForFunction(() => {
    const disk = document.querySelector('button[aria-label="Disk"][aria-pressed="true"]');
    const marker = disk?.closest("fieldset")?.querySelector(".segmented-highlight");
    if (!disk || !marker) return false;
    const a = disk.getBoundingClientRect();
    const b = marker.getBoundingClientRect();
    return Math.abs(a.left - b.left) < 1 && Math.abs(a.right - b.right) < 1;
  });
  await click("Map");
  await click("Legend");
  await page.getByRole("switch", { name: "Show full clone status" }).click();
  await pressEscape();
  await click(/^Worktrees/);
  await visible("mono-docs-rewrite");
  await page.reload();
  await click("Legend");
  assert.equal(await page.getByRole("switch", { name: "Show full clone status" }).isChecked(), true);
  await pressEscape();
  await page.setViewportSize({ width: 1660, height: 740 });
  const map = await page.locator(".repo-map").boundingBox();
  // The header's left edge: the repo's mark, then its name.
  const title = await page.locator(".pane-header h1").locator("xpath=../..").boundingBox();
  const action = await page
    .locator(".pane-header")
    .getByRole("button", { name: /New clone/ })
    .boundingBox();
  assert.ok(title.x - map.x >= 28 && title.x - map.x <= 36);
  assert.ok(Math.abs(title.x - map.x - (map.x + map.width - action.x - action.width)) < 1);
  await page.setViewportSize({ width: 1180, height: 740 });
  const name = "spike-search-indexer-rewrite-with-incremental-segments";
  for (const zoom of ["Zoom in", "Zoom out"]) {
    await click(zoom);
    await click(`Clone ${name}`);
    const label = page.locator(".map-radial-name");
    await label.waitFor();
    assert.equal(await label.textContent(), name);
    await page.waitForFunction(() => {
      const title = document.querySelector(".map-radial-name");
      const disc = document.querySelector(".map-radial-disc");
      if (!title || !disc) return false;
      const rect = title.getBoundingClientRect();
      const bounds = document.querySelector(".repo-map").getBoundingClientRect();
      const gap = disc.getBoundingClientRect().top - rect.bottom;
      return (
        gap > 0 &&
        gap <= 10 &&
        rect.left >= bounds.left &&
        rect.right <= bounds.right &&
        rect.top >= bounds.top &&
        title.scrollWidth <= title.clientWidth
      );
    });
    await pressEscape();
    await label.waitFor({ state: "hidden" });
  }
  await click(/^Golden image, generation/);
  await page.getByRole("link", { name: /Clone timings.*median/ }).click();
  await visible("Median clone time");
  assert.equal(await button("Timings").getAttribute("aria-pressed"), "true");
  const steps = page.locator("summary").filter({ hasText: "Median time per step" });
  assert.equal(await page.getByText("setup pnpm", { exact: true }).isVisible(), false);
  await steps.click();
  await visible("setup pnpm");
  await visible("1 of 21 clones");
  await steps.click();
  await click(/^Remove clone 12/);
  await page.locator("summary").filter({ hasText: "Recent runs" }).click();
  await visible("Moved to Trash");
  await visible("Deleted permanently");
  await click(/^Build golden image/);
  await visible("Latest run");
  await click("All 6 operations");
  await click(/^Restore clone 4/);
  await visible("Last 4 runs");
  await link("All repositories");
  await page.locator("summary").filter({ hasText: "mono" }).click();
  await visible("Median time per step");
  await page.goto(base + repo);
  await button("List").waitFor();
  await page.evaluate(() => document.activeViewTransition?.finished);
  await page.setViewportSize({ width: 820, height: 520 });
  await click("List");
  await visible("Golden image");
  await link("Settings");
  await click("Repository");
  await visible("Config files");
  await page.locator("summary").filter({ hasText: "Clones" }).click();
  assert.ok(await page.locator("details[open]").count());
  await click("General");
  await button("System").waitFor();
  await page.getByRole("switch", { name: "Background service" }).waitFor();
  assert.equal(await page.getByRole("link", { name: /^Service (on|off)$/ }).count(), 0);
  await page.getByRole("navigation", { name: "Location" }).getByRole("link", { name: "clove", exact: true }).hover();
  await page
    .locator('[data-slot="tooltip-content"]')
    .filter({ hasText: /clove v/ })
    .first()
    .waitFor();
  await pressEscape();
  const trash = page.getByRole("link", { name: "Trash", exact: true });
  const history = page.getByRole("link", { name: "History", exact: true });
  await trash.waitFor();
  assert.equal(await history.count(), 0);
  await click("Tools");
  await page.locator("#sidebar-tools").getByRole("link", { name: "History", exact: true }).waitFor();
  await link("History");
  await visible("Copy restore command");
  await click("Clone timings");
  await page.locator("summary").filter({ hasText: "mono" }).click();
  await visible("Median time per step");
  const doctor = page.getByRole("link", { name: "Doctor", exact: true });
  await doctor.waitFor();
  assert.ok((await doctor.boundingBox()).x > (await button("Tools").boundingBox()).x);
  await click("Tools");
  assert.equal(await doctor.count(), 0);
  assert.equal(await history.count(), 0);
  await trash.waitFor();
  await click("Tools");
  await link("Doctor");
  await visible("leftovers");
  await page.locator("summary").first().click();
  await visible("disk images");
  await link("Disk usage");
  await visible("~/.clove");
  await link("Trash");
  await visible("agent-parser");
  for (const [route, name] of [
    ["diff", "Changed files"],
    ["sessions", "Session list"],
  ]) {
    await page.goto(`${base + repo}/${route}/feat-onboarding-checklist`);
    await button(name).waitFor();
    assert.equal(await button(name).getAttribute("aria-expanded"), "false");
    await click(name);
    assert.equal(await button(name).getAttribute("aria-expanded"), "true");
    if (route === "diff") {
      await button("Group by package").waitFor();
      await page.keyboard.press("g");
      const group = button(/^packages\/auth/);
      await group.click();
      await button(/^M jwt\.ts/).waitFor();
      assert.equal(await group.getAttribute("aria-expanded"), "true");
      await group.click();
      assert.equal(await group.getAttribute("aria-expanded"), "false");
    }
  }
  await page.goto(`${base}popover`);
  await click("Clones in mono");
  assert.equal(await button("Clones in mono").getAttribute("aria-expanded"), "false");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
