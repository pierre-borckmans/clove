import assert from "node:assert/strict";
import test from "node:test";
import { preview } from "vite";
import { openPage } from "./test-browser.mjs";

test("Sticky reference navigation keeps section targets clear on desktop and mobile", async (t) => {
  const page = await openPage(t);
  if (!page) return;
  const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
  t.after(() => server.close());
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 800 });
    for (const [route, id] of [
      ["benchmarks", "disk"],
      ["workflows", "review"],
      ["releases", "v0.1.34"],
      ["docs", "quick-start"],
    ]) {
      await page.goto(`${server.resolvedUrls.local[0]}${route}/`);
      await page.evaluate(() => document.fonts.ready);
      const picker = page.locator(".report-nav select,.section-nav select");
      const link = page.locator(`[data-toc="${id}"]`);
      if ((await picker.isVisible()) && route !== "releases") await picker.selectOption(`#${id}`);
      else if (await link.isVisible()) await link.click();
      else
        await page.evaluate((id) => {
          location.hash = id;
        }, id);
      await page.waitForFunction((id) => location.hash === `#${id}`, id);
      const [top, bottom, heading, overflow] = await page.evaluate((id) => {
        const header = document.querySelector(".topline").getBoundingClientRect();
        const bar = document.querySelector(".report-bar, .chapter-layout .section-nav:has(select)");
        const compact = bar?.matches(".report-bar") || bar?.querySelector("select")?.offsetHeight;
        return [
          header.top,
          compact ? bar.getBoundingClientRect().bottom : header.bottom,
          document.getElementById(id).getBoundingClientRect().top,
          document.documentElement.scrollWidth - window.innerWidth,
        ];
      }, id);
      assert.equal(top, 0);
      assert.ok(
        heading >= bottom - 1 && heading < 350,
        `${route} at ${width}: ${heading}, ${bottom}`,
      );
      assert.equal(overflow, 0, route);
      if (route === "benchmarks") {
        await page.locator("label[for=os-macos]").click();
        assert.equal(await page.locator("#os-macos").isChecked(), true);
        assert.equal(
          (await page.locator(".report-bar").boundingBox()).y,
          (await page.locator(".topline").boundingBox()).height,
        );
      }
    }
  }
});

test("Release leaves and carets toggle only their own connected PRs", async (t) => {
  const page = await openPage(t);
  if (!page) return;
  const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
  t.after(() => server.close());
  await page.goto(`${server.resolvedUrls.local[0]}releases/`);
  const release = page.locator('[id="v0.1.50"]');
  const leaf = release.locator(".release-toggle");
  const summary = release.locator("summary");
  const details = release.locator("details");
  assert.equal(await page.locator("details[open]").count(), 0);
  for (const width of [1280, 320]) {
    await page.setViewportSize({ width, height: 800 });
    await page.emulateMedia({ reducedMotion: width === 320 ? "reduce" : "no-preference" });
    await leaf.click();
    await release.locator("details[open]").waitFor();
    await page.waitForFunction(
      () =>
        document.querySelector("details[open] ul")?.getAnimations({ subtree: true }).length === 0,
    );
    assert.equal(await leaf.getAttribute("aria-expanded"), "true");
    assert.equal(await page.locator("details[open]").count(), 1);
    assert.equal(await details.locator(".pull-link:visible").count(), 4);
    assert.equal(await details.locator(".pull-commit:visible").count(), 4);
    const gaps = await release.evaluate((entry) => {
      const point = (path, length) =>
        path.getPointAtLength(length).matrixTransform(path.getScreenCTM());
      const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
      let stem = entry.querySelector(".release-branch path");
      return [...entry.querySelectorAll(".branch-leaf")].flatMap((svg) => {
        const twig = svg.querySelector("path");
        const leaf = new DOMPoint(0, 0).matrixTransform(svg.querySelector("use").getScreenCTM());
        const joint = point(stem, stem.getTotalLength());
        stem = svg.querySelector("line");
        return [
          distance(joint, point(twig, 0)),
          distance(point(twig, twig.getTotalLength()), leaf),
          ...(stem ? [distance(joint, point(stem, 0))] : []),
        ];
      });
    });
    assert.ok(
      gaps.every((gap) => gap < 0.1),
      gaps.join(","),
    );
    await summary.click();
    await release.locator("details:not([open])").waitFor();
    assert.equal(await leaf.getAttribute("aria-expanded"), "false");
    assert.equal(await page.locator("details[open]").count(), 0);
  }
});

test("Docs preserve the sidebar position across topics and respect reduced motion", async (t) => {
  const page = await openPage(t);
  if (!page) return;
  const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
  t.after(() => server.close());
  await page.setViewportSize({ width: 1366, height: 640 });
  await page.goto(`${server.resolvedUrls.local[0]}docs/`);
  await page.evaluate(() => document.fonts.ready);
  const nav = page.locator(".guide-nav");
  const y = await nav.evaluate((el) => {
    el.scrollTop = el.scrollHeight;
    return el.scrollTop;
  });
  assert.ok(y > 0);
  const topic = '.guide-desktop a[href="/docs/limits/"]';
  await page.locator(topic).click();
  await page.waitForURL("**/docs/limits/");
  await page.locator(`${topic}[aria-current="page"]`).waitFor();
  assert.ok(Math.abs((await nav.evaluate((el) => el.scrollTop)) - y) <= 1);
  const transition = () => nav.evaluate((el) => getComputedStyle(el).viewTransitionName);
  assert.equal(await transition(), "guide-navigation");
  await page.emulateMedia({ reducedMotion: "reduce" });
  assert.equal(await transition(), "none");
});
