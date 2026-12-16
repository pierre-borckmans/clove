import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1660, height: 840 }, colorScheme: "dark" });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const repo = (name) => page.getByRole("link", { name, exact: true });
  const radio = (name) => page.getByRole("menuitemradio", { name, exact: true });
  const tint = (name) =>
    repo(name)
      .locator("span.uppercase")
      .evaluate((el) => el.style.background);
  await page.addInitScript(() => {
    const icon = 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"/>';
    window.__mockAppIcons = { vscode: icon, terminal: icon };
  });
  await page.goto("http://localhost:1420/#/repo/mono-3fa81c02?view=map");
  await page.locator(".map-world").waitFor();
  const icons = page.locator('button[aria-label^="Open mono in"] img');
  await icons.nth(1).waitFor();
  assert.deepEqual(await icons.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().width)), [25, 25]);
  const suggestions = page.getByRole("button", { name: /setup suggestions/ });
  await suggestions.waitFor();
  const pane = await page.locator(".pane-header").boundingBox();
  const cta = await suggestions.boundingBox();
  assert.ok(Math.abs(pane.x + pane.width / 2 - (cta.x + cta.width / 2)) < 1);
  await suggestions.click();
  await page.getByRole("dialog", { name: "Setup suggestions" }).waitFor();
  await page.keyboard.press("Escape");
  const legend = page.getByRole("group", { name: "Clone states" });
  await legend.waitFor();
  assert.equal(await legend.locator(":scope > span").count(), 6);
  assert.ok((await legend.boundingBox()).height < 25);
  const initial = await tint("mono");
  const other = await tint("site");
  await repo("mono").click({ button: "right" });
  assert.equal(await radio("Automatic").getAttribute("aria-checked"), "true");
  await radio("plum").click();
  const custom = await tint("mono");
  assert.notEqual(initial, custom);
  assert.equal(other, await tint("site"));
  await page
    .getByTitle("Collapse sidebar", { exact: true })
    .and(page.getByRole("button", { name: "Toggle sidebar" }))
    .click();
  await page.reload();
  await page.locator(".map-world").waitFor();
  assert.equal(await tint("mono"), custom);
  await repo("mono").click({ button: "right" });
  assert.equal(await radio("plum").getAttribute("aria-checked"), "true");
  await page.getByRole("menuitem", { name: "Custom color…" }).click();
  const hex = page.getByRole("textbox", { name: "Hex color" });
  await hex.fill("abcdef");
  const save = page.getByRole("button", { name: "Save color" });
  await hex.fill("abc");
  assert.ok(await save.isDisabled());
  await hex.fill("#012345");
  await save.click();
  await page.reload();
  await page.locator(".map-world").waitFor();
  const tile = repo("mono").locator("span.uppercase");
  assert.deepEqual(await tile.evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(el).color]), [
    "rgb(1, 35, 69)",
    "rgb(255, 255, 255)",
  ]);
  await repo("mono").click({ button: "right" });
  await radio("Automatic").click();
  assert.equal(await tint("mono"), initial);
  await repo("mono").focus();
  await page.keyboard.press("Shift+F10");
  await page.getByRole("menuitem", { name: /Remove from clove/ }).click();
  const dialog = page.getByRole("alertdialog");
  await dialog.locator('code[title="/Users/ada/src/mono"]').waitFor();
  assert.ok(
    await dialog
      .locator("code")
      .first()
      .evaluate((el) => {
        el.textContent = `~/${"some-project-name/".repeat(12)}`;
        return el.scrollWidth <= el.clientWidth && getComputedStyle(el).display === "block";
      }),
  );
  await dialog.getByRole("button", { name: "Cancel" }).click();
  assert.deepEqual(errors, []);
  console.log("Repository appearance passed");
} finally {
  await browser.close();
}
