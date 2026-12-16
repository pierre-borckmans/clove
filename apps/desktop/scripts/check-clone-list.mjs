import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch();
try {
  for (const width of [820, 1180, 1440]) {
    const page = await browser.newPage({
      viewport: { width, height: 640 },
      colorScheme: width === 820 ? "light" : "dark",
    });
    page.setDefaultTimeout(5000);
    const button = (name) => page.getByRole("button", { name, exact: true });
    const row = page.getByRole("option", { selected: true });
    await page.goto("http://localhost:1420/#/repo/mono-3fa81c02?view=list");
    await button("Clone shortcuts").click();
    await page.getByRole("dialog", { name: "Clone shortcuts" }).waitFor();
    await page.keyboard.press("Escape");
    await button("Suggested group").click();
    await button("Create group").waitFor();
    await page.keyboard.press("Escape");
    await button("Expand forks").click();
    await button("Fold forks").click();
    await page.keyboard.press("/");
    await page.keyboard.type("cache");
    await page.keyboard.press("Enter");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Space");
    await button("Remove 1").waitFor();
    await button("Clear filter").click();
    await button("Clear").click();
    await page.getByRole("listbox", { name: "Clones" }).focus();
    for (let i = 0; i < 8; i++) await page.keyboard.press("ArrowDown");
    assert.ok(await row.evaluate((el) => el.getBoundingClientRect().bottom <= window.innerHeight));
    await row.getByRole("button", { name: "More actions" }).click();
    await page.getByRole("menuitem", { name: /Remove clone/ }).waitFor();
    await page.keyboard.press("Escape");
    assert.equal(await button("Other Git worktrees").getAttribute("aria-expanded"), "false");
    await button("Other Git worktrees").click();
    await button("Worktree actions").first().click();
    await page.getByRole("menuitem", { name: /Make it a clone/ }).waitFor();
    await page.close();
  }
} finally {
  await browser.close();
}
