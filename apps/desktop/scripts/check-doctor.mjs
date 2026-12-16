import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1180, height: 820 }, colorScheme: "dark" });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.goto("http://localhost:1420/#/trash");
  await button("Empty trash").waitFor();
  await page.evaluate(async () => {
    const backend = performance
      .getEntriesByType("resource")
      .find((r) => new URL(r.name).pathname === "/src/mock/backend.ts");
    const { mockBackend } = await import(backend.name);
    const invoke = mockBackend.invoke;
    const lost = "trash entry fond-basil-a-1 lost its clone folder; left alone";
    window.applied = [];
    mockBackend.invoke = async (cmd, args) => {
      if (cmd === "copy_text") {
        window.copied = args.text;
        return null;
      }
      if (cmd === "config_set") {
        window.saved = args;
        return "Limit updated";
      }
      if (cmd === "gc") {
        if (args.apply) window.applied.push(args.root);
        if (args.root.endsWith("/clove")) return [lost];
        if (window.changed && !args.apply) return ["remove old golden gen-13"];
      }
      const data = await invoke(cmd, args);
      if (cmd === "doctor_repo") {
        if (args.root.endsWith("/clove"))
          return [...data, { name: "leftovers", level: "warn", detail: lost, fix: "clove gc --apply" }];
        if (args.root.endsWith("/mono") && !window.saved)
          return [
            ...data,
            {
              name: "nested installs",
              level: "warn",
              detail:
                "more nested projects than nested_installs (25) for go (109), so clones get none of their dependencies: common/go, common/go/network",
              fix: "clove config set nested_installs 109 (or add [[add_step]] entries for the ones you work on)",
            },
          ];
      }
      return data;
    };
  });
  await button("Tools").click();
  await page.getByRole("link", { name: "Doctor" }).click();
  const limit = button("Raise limit to 109");
  await limit.waitFor();
  const copy = button("Copy clove config set nested_installs 109");
  assert.ok(!(await copy.isVisible()));
  await page
    .locator("div")
    .filter({ has: limit })
    .filter({ has: page.locator("summary") })
    .last()
    .locator("summary")
    .last()
    .click();
  await copy.click();
  assert.equal(await page.evaluate(() => window.copied), "clove config set nested_installs 109");
  await limit.click();
  await limit.waitFor({ state: "detached" });
  assert.deepEqual(await page.evaluate(() => window.saved), {
    root: "/Users/ada/src/mono",
    key: "nested_installs",
    layer: "you",
    value: "109",
  });
  await page.setViewportSize({ width: 820, height: 660 });
  const review = (name) =>
    page
      .locator("section")
      .filter({ has: page.locator("summary").getByText(name, { exact: true }) })
      .getByRole("button", { name: "Review cleanup" })
      .last();
  await review("clove").click();
  await button("Open trash folder").waitFor();
  assert.equal(await button("Apply cleanup").count(), 0);
  await page.getByRole("alertdialog").getByRole("button", { name: "Close" }).click();
  await review("mono").click();
  await button("Apply cleanup").waitFor();
  await button("Cancel").click();
  await review("mono").click();
  await button("Apply cleanup").waitFor();
  await page.evaluate(() => {
    window.changed = true;
  });
  await button("Apply cleanup").click();
  await page.getByText(/The cleanup list changed/).waitFor();
  assert.deepEqual(await page.evaluate(() => window.applied), []);
  await button("Cancel").click();
  await page.evaluate(() => {
    window.changed = false;
  });
  await review("mono").click();
  await button("Apply cleanup").click();
  await page.getByRole("alertdialog").waitFor({ state: "detached" });
  await review("mono").waitFor({ state: "detached" });
  assert.deepEqual(await page.evaluate(() => window.applied), ["/Users/ada/src/mono"]);
  assert.deepEqual(errors, []);
  console.log("Doctor actions passed");
} finally {
  await browser.close();
}
