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
    const list = page.getByRole("listbox", { name: "Clones" });
    await page.goto("http://localhost:1420/#/repo/mono-3fa81c02?view=list");
    const first = list.getByRole("option").filter({ hasText: "hotfix-cache-headers" }).first();
    const more = first.getByRole("button", { name: "More actions" });
    const menu = page.getByRole("menu");
    const away = page.getByRole("heading", { name: "Clones", exact: true });
    const checkIdle = async () => {
      await menu.waitFor({ state: "hidden" });
      await page.waitForFunction(
        (el) => {
          const size = el.querySelector('[data-col="size"]');
          const action = el.querySelector(".clone-action");
          return (
            size &&
            action &&
            getComputedStyle(size.parentElement).opacity === "1" &&
            getComputedStyle(action.parentElement).opacity === "0"
          );
        },
        await first.elementHandle(),
      );
    };
    await more.waitFor();
    const outside = await away.boundingBox();
    await more.click();
    await menu.waitFor();
    await page.mouse.click(outside.x + 2, outside.y + 2);
    await checkIdle();
    assert.ok(await more.evaluate((el) => el !== document.activeElement));
    await more.focus();
    await page.keyboard.press("Enter");
    await menu.waitFor();
    await page.keyboard.press("Escape");
    await checkIdle();
    assert.ok(await more.evaluate((el) => el === document.activeElement));
    const bounds = await first.boundingBox();
    await first.click({ button: "right", position: { x: bounds.width - 24, y: bounds.height / 2 } });
    await menu.waitFor();
    await page.waitForFunction(
      (el) => {
        const { top, right, bottom, left } = el.getBoundingClientRect();
        return top >= 0 && left >= 0 && right <= innerWidth && bottom <= innerHeight;
      },
      await menu.elementHandle(),
    );
    await page.keyboard.press("Escape");
    await page.getByText("hotfix-cache-headers", { exact: true }).click();
    const clicked = await row.getAttribute("id");
    await page.keyboard.press("ArrowDown");
    assert.ok(await list.evaluate((el) => el === document.activeElement));
    assert.notEqual(await row.getAttribute("id"), clicked);
    assert.equal(await list.getAttribute("aria-activedescendant"), await row.getAttribute("id"));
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
    await list.focus();
    for (let i = 0; i < 8; i++) await page.keyboard.press("ArrowDown");
    assert.ok(await row.evaluate((el) => el.getBoundingClientRect().bottom <= window.innerHeight));
    await row.getByRole("button", { name: "More actions" }).click();
    await page.getByRole("menuitem", { name: /Remove clone/ }).waitFor();
    await page.keyboard.press("Escape");
    assert.equal(await button("Other Git worktrees").getAttribute("aria-expanded"), "false");
    await button("Other Git worktrees").click();
    await button("Worktree actions").first().click();
    await page.getByRole("menuitem", { name: /Make it a clone/ }).waitFor();
    await page.goto("http://localhost:1420/?prcases=1#/repo/clove-91c2d7e4");
    const modified = page.getByRole("option").filter({ hasText: "pr-open-modified" });
    await modified.getByText("Modified", { exact: true }).waitFor();
    await modified.getByText(/#201/).waitFor();
    assert.ok(
      await modified.evaluate((el) => {
        const rect = el.getBoundingClientRect();
        const status = el.querySelector('[data-col="changes"]').getBoundingClientRect();
        return status.top >= rect.top && status.bottom <= rect.bottom && el.scrollWidth <= el.clientWidth;
      }),
    );
    await page.close();
  }
} finally {
  await browser.close();
}
