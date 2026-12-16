import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1180, height: 650 }, colorScheme: "dark" });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const button = (name) => page.getByRole("button", { name, exact: true });
  const confirm = (name) => page.getByRole("alertdialog").getByRole("button", { name, exact: true }).click();
  const status = (text) => page.getByRole("status").filter({ hasText: text });
  const finish = (fail = false) => page.evaluate((fail) => window.finishDelete(fail), fail);

  await page.goto("http://localhost:1420/#/trash");
  await button("Empty trash").waitFor();
  await page.evaluate(async () => {
    const backend = performance
      .getEntriesByType("resource")
      .find((r) => new URL(r.name).pathname === "/src/mock/backend.ts");
    const { mockBackend } = await import(backend.name);
    const invoke = mockBackend.invoke;
    mockBackend.invoke = async (cmd, args) => {
      if (cmd === "copy_text") {
        window.copiedText = args.text;
        return null;
      }
      if (cmd === "trash_purge" || cmd === "trash_empty") {
        await new Promise((resolve, reject) => {
          window.finishDelete = (fail) => (fail ? reject(new Error("Disk busy")) : resolve());
        });
      }
      return invoke(cmd, args);
    };
  });

  const remove = button("Delete agent-parser for good");
  await remove.click();
  await confirm("Delete");
  await status("Deleting…").waitFor();
  assert.ok(await button("Empty trash").isDisabled());
  assert.equal(await remove.count(), 0);
  await page.getByText("Deleting agent-parser…", { exact: true }).waitFor();
  await button("Tools").click();
  await page.getByRole("link", { name: "History", exact: true }).click();
  const historyRow = page.getByRole("listitem").filter({ hasText: "agent-parser" });
  assert.ok(await historyRow.getByRole("button", { name: "Restore", exact: true }).isDisabled());
  await page.goBack();
  await status("Deleting…").waitFor();
  await finish(true);
  await page.getByText("Disk busy", { exact: true }).waitFor();
  await remove.click();
  await confirm("Delete");
  await status("Deleting…").waitFor();
  await finish();
  await page.getByText("Freed 210 MB", { exact: true }).waitFor();
  await page.getByText("agent-parser", { exact: true }).waitFor({ state: "hidden" });

  await button("Empty trash").click();
  await confirm("Empty trash");
  await status("Emptying trash…").waitFor();
  assert.ok(await button("Restore").isDisabled());
  assert.ok(await button("Delete fix-login-redirect for good").isDisabled());
  await page.getByText("Emptying trash for mono…", { exact: true }).waitFor();
  await finish();
  await page.getByText("The trash is empty", { exact: true }).waitFor();
  await page.getByText("Freed 38 MB", { exact: true }).waitFor();
  await page.setViewportSize({ width: 820, height: 650 });
  const help = page.locator("details").filter({ hasText: "When does clove empty the trash?" });
  await help.locator("summary").click();
  assert.deepEqual(await help.locator("pre code").allTextContents(), [
    "clove trash",
    "clove restore NAME",
    "clove gc",
    "clove trash empty",
  ]);
  assert.ok(await help.evaluate((el) => el.scrollWidth <= el.clientWidth));
  await button("Copy clove trash").click();
  assert.equal(await page.evaluate(() => window.copiedText), "clove trash");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
