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
  await image.click();
  await click(/Switch machine/);
  await visible("homelab");
  await pressEscape();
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
  await click("List");
  await visible("Golden image");
  await link("Settings");
  await click("Repository");
  await visible("Config files");
  await page.locator("summary").filter({ hasText: "Clones" }).click();
  assert.ok(await page.locator("details[open]").count());
  await click("General");
  await button("System").waitFor();
  await link("History");
  await visible("Copy restore command");
  await click("Clone timings");
  await page.locator("summary").filter({ hasText: "mono" }).click();
  await visible("Median time per step");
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
  }
  await page.goto(`${base}popover`);
  await click("Clones in mono");
  assert.equal(await button("Clones in mono").getAttribute("aria-expanded"), "false");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
