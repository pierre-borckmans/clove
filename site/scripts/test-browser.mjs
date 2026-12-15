import { existsSync } from "node:fs";
import { createRequire } from "node:module";
export async function openPage(t, options = {}) {
  const require = createRequire(new URL("../../apps/desktop/package.json", import.meta.url));
  let chromium;
  try {
    ({ chromium } = require("playwright"));
  } catch (error) {
    if (error.code !== "MODULE_NOT_FOUND") throw error;
    return t.skip("Requires the desktop Playwright installation");
  }
  if (!existsSync(chromium.executablePath())) return t.skip("Requires Playwright Chromium");
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ reducedMotion: "no-preference", ...options });
  page.setDefaultTimeout(4000);
  return page;
}
