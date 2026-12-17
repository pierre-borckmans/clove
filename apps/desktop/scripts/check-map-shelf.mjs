import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch();
const base = "http://localhost:1420/#/";
try {
  const page = await browser.newPage({ viewport: { width: 1180, height: 760 }, colorScheme: "dark" });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const click = (name) => page.getByRole("button", { name, exact: typeof name === "string" }).click();

  await page.goto(`${base}repo/mono-3fa81c02`);
  await click("Map");
  await page.evaluate(async () => {
    const backend = performance
      .getEntriesByType("resource")
      .find((r) => new URL(r.name).pathname === "/src/mock/backend.ts");
    const { mockBackend } = await import(backend.name);
    const list = await mockBackend.invoke("worktrees", { root: "/Users/ada/src/mono" });
    for (const name of [
      "master-error-ACCESS_DENIED-user-lacks-comment-create-permission",
      "master-verbose-error-logging",
      "release-0.9.x",
    ]) {
      list.push({ ...list[0], name, path: `/Users/ada/src/${name}`, branch: name, pr: null });
    }
  });
  await page.goto(`${base}trash`);
  await page.goto(`${base}repo/mono-3fa81c02`);
  await click(/^Worktrees/);
  await page.getByText("release-0.9.x", { exact: true }).waitFor();

  for (const [width, height] of [
    [820, 520],
    [640, 480],
  ]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(300);
    const fit = await page.evaluate(() => {
      const shelf = document.querySelector(".map-shelf").getBoundingClientRect();
      const map = document.querySelector(".map-viewport").getBoundingClientRect();
      const el = document.querySelector(".map-shelf");
      return { overflow: shelf.right - map.right, scrolls: el.scrollWidth > el.clientWidth };
    });
    assert.ok(fit.overflow <= 0, `shelf sticks out of the map by ${fit.overflow}px at ${width}x${height}`);
    assert.ok(fit.scrolls, `shelf should scroll inside the map at ${width}x${height}`);
  }
  assert.deepEqual(errors, []);
  console.log("map shelf: stays inside the map and scrolls at 820x520 and 640x480");
} finally {
  await browser.close();
}
