import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 820, height: 520 } });
  page.setDefaultTimeout(5000);
  const dialog = page.getByRole("dialog");
  const selected = (name) => dialog.getByRole("option", { selected: true, name });
  const press = (key) => page.keyboard.press(key);
  await page.goto("http://localhost:1420/#/repo/mono-3fa81c02?view=list");
  await page.getByText("Golden image", { exact: true }).first().waitFor();

  await press("Meta+k");
  await selected(/New clone/).waitFor();
  await page.keyboard.type("bill");
  await selected(/billing/).waitFor();
  await press("Enter");
  await dialog.getByPlaceholder("Search actions").waitFor();
  await press("Escape");
  await selected(/New clone/).waitFor();
  await press("Enter");
  await dialog.getByPlaceholder("Type a new or existing branch name").waitFor();
  await page.keyboard.type("feat/search");
  await selected(/New branch/).waitFor();
  await press("Tab");
  await press("Enter");
  await page.getByPlaceholder("Base ref").waitFor();
  await press("Escape");
  await page.getByPlaceholder("Base ref").waitFor({ state: "hidden" });
  await press("Escape");
  await dialog.waitFor({ state: "hidden" });

  const search = async (value) => {
    await press("Meta+k");
    await selected(/New clone/).waitFor();
    await page.keyboard.type(value);
  };
  await search("setup suggestions");
  await selected(/Setup suggestions/).click();
  const suggestions = page.getByRole("dialog", { name: "Setup suggestions" });
  const step = suggestions.getByRole("button", { name: /prisma generate/ });
  assert.equal(await step.getAttribute("aria-expanded"), "false");
  assert.equal(await suggestions.locator("pre").count(), 0);
  await step.click();
  await suggestions.getByText("Why this step?").click();
  await suggestions.getByText(/Seen in/).waitFor();
  await suggestions.getByRole("button", { name: "Add to my config" }).click();
  await suggestions.getByRole("button", { name: "Add step" }).waitFor();
  await suggestions.getByRole("button", { name: "Cancel" }).click();
  await press("Escape");
  await suggestions.waitFor({ state: "hidden" });
  await search("clone timings");
  await dialog.getByRole("option", { name: /Clone timings.*All repositories/ }).waitFor();
  await dialog.getByRole("option", { name: /Clone timings.*mono/ }).click();
  await page.getByText("Median clone time").waitFor();
  await search("clone timings");
  await dialog.getByRole("option", { name: /Clone timings.*All repositories/ }).click();
  await page.locator("summary").filter({ hasText: "mono" }).waitFor();
  await search("removal history");
  await selected(/Removal history/).click();
  await page.getByText("Copy restore command").first().waitFor();
  await press("Meta+o");
  await selected(/api/).waitFor();
  await page.keyboard.type("desk");
  await selected(/desk/).waitFor();
  await press("Enter");
  const warning = dialog.getByText(/missing from PATH/);
  await warning.waitFor();
  assert.ok(
    await warning.evaluate((el) => {
      const { x, y, width, height } = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(x + width / 2, y + height / 2));
    }),
  );
  const size = dialog.getByText(/Sparse, up to/);
  assert.equal(await size.isVisible(), false);
  await dialog.getByText("Storage locations").click();
  await size.waitFor();
  await dialog.getByRole("button", { name: "Back" }).click();
  await selected(/api/).waitFor();
} finally {
  await browser.close();
}
