import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { preview } from "vite";

const { chromium } = createRequire(new URL("../../apps/desktop/package.json", import.meta.url))(
  "playwright",
);
const out = process.argv[2] ?? "screenshots";
await mkdir(out, { recursive: true });

const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
try {
  const browser = await chromium.launch();
  try {
    for (const [device, width, height] of [
      ["desktop", 1440, 900],
      ["mobile", 390, 844],
    ]) {
      for (const colorScheme of ["light", "dark"]) {
        const page = await browser.newPage({
          viewport: { width, height },
          colorScheme,
          reducedMotion: "reduce",
        });
        await page.goto(`${server.resolvedUrls.local[0]}explore/#surfaces`);
        await page.locator('img[src="/shots/app-map.png"]').waitFor();
        await page.evaluate(async () => {
          window.scrollTo(0, 0);
          await document.fonts.ready;
          await Promise.all(
            Array.from(document.images, (image) => {
              image.loading = "eager";
              return image.decode();
            }),
          );
        });
        const path = `${out}/${device}-${colorScheme}.png`;
        await page.screenshot({ path, fullPage: true, animations: "disabled" });
        console.log(path);
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
} finally {
  await server.close();
}
