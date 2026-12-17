import assert from "node:assert/strict";
import { chromium } from "playwright";

// Repo icons, against the mock: the picker offers what the repo tracks, a
// pick shows in the sidebar and stays after a reload, Letter resets it.
// SHOTS=<dir> saves screenshots.
const shots = process.env.SHOTS;
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 }, deviceScaleFactor: 2 });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const repo = (name) => page.locator("aside").getByRole("link", { name, exact: true });
  const mark = (name) => repo(name).locator("img");
  const openIcons = async (name) => {
    await repo(name).click({ button: "right" });
    await page.getByRole("menuitem", { name: /^Icon/ }).hover();
  };

  await page.goto("http://localhost:1420/#/repo/mono-3fa81c02?view=list");
  await repo("clove").waitFor();
  assert.equal(await mark("clove").count(), 0, "no icon until one is picked");

  await openIcons("clove");
  const choices = page.getByRole("menuitem", { name: /\.(svg|png)$/ });
  await choices.first().waitFor();
  assert.equal(await choices.count(), 3);
  if (shots) await page.screenshot({ path: `${shots}/icons-picker.png` });
  await page.getByRole("menuitem", { name: "brand/icon.svg" }).click();
  await mark("clove").waitFor();
  assert.match(await mark("clove").getAttribute("src"), /^data:image\/png;base64,/, "trimmed to a PNG");
  if (shots) await page.locator("aside nav").screenshot({ path: `${shots}/icons-sidebar.png` });

  await page.reload();
  await mark("clove").waitFor();

  await openIcons("site");
  await page.getByText("No favicon, logo or app icon tracked in this repo.").waitFor();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");

  // A click on the mark opens the icon and colour menu, without opening the repo.
  const before = page.url();
  await repo("mono").getByRole("button", { name: "Icon and color" }).click();
  await page.getByRole("menuitem", { name: "packages/frontend/public/favicon.ico" }).click();
  await mark("mono").waitFor();
  assert.equal(page.url(), before);
  if (shots) await page.locator("aside nav").screenshot({ path: `${shots}/icons-two.png` });

  await openIcons("clove");
  await page.getByRole("menuitem", { name: "Letter" }).click();
  await page.waitForTimeout(200);
  assert.equal(await mark("clove").count(), 0, "Letter goes back to the letter");
  assert.deepEqual(errors, []);
  console.log("repo icons: ok");
} finally {
  await browser.close();
}
