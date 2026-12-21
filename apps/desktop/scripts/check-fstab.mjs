// Linux setup in the browser build (mock backend): the /etc/fstab offer
// before a golden build, its fallback when pkexec can't ask, and moving
// clones that drifted from "live in". Start `pnpm dev` first.
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { chromium } from "playwright";

const base = process.argv[2] ?? "http://localhost:1420";
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1180, height: 760 }, colorScheme: "dark" });
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const button = (name) => page.getByRole("button", { name, exact: true });
  const invoke = (cmd, args) =>
    page.evaluate(
      async ([cmd, args]) => {
        const backend = performance
          .getEntriesByType("resource")
          .find((r) => new URL(r.name).pathname === "/src/mock/backend.ts");
        const { mockBackend } = await import(backend.name);
        return mockBackend.invoke(cmd, args);
      },
      [cmd, args],
    );
  const setUp = async (name, choose) => {
    await page.getByRole("button", { name: "Add repository" }).first().click();
    await page.getByRole("option").filter({ hasText: name }).first().click();
    await button("Build golden image").click();
    await page.getByText("clove needs your password to add a line to").waitFor();
    await choose();
  };

  // pkexec finds no polkit agent: the command to run in a terminal, then /run/media.
  await page.goto(`${base}/?linux=noagent#/`);
  await setUp("api", () => button("Add line").click());
  await page.getByText("The line wasn’t added: no polkit authentication agent").waitFor();
  await page.getByText("sudo tee -a /etc/fstab").waitFor();
  await button("Use /run/media").click();
  await page.getByText("You can keep working while Clove builds the image.").waitFor();
  await button("Run in background").click();

  // A Linux desktop: the line goes in, then the build starts.
  await page.goto(`${base}/?linux=1#/`);
  await setUp("api", () => button("Add line").click());
  await page.getByText("You can keep working while Clove builds the image.").waitFor();
  await button("Run in background").click();

  // Skipped: clones land under /run/media; "live in" changed later drifts.
  await setUp("desk", () => button("Use /run/media").click());
  await page.getByText("You can keep working while Clove builds the image.").waitFor();
  await button("Run in background").click();
  const root = "/Users/ada/code/desk";
  for (let i = 0; !(await invoke("repo_status", { root }).catch(() => null))?.golden; i++) {
    assert.ok(i < 60, "desk's golden image was never built");
    await new Promise((r) => setTimeout(r, 500));
  }
  assert.match((await invoke("repo_status", { root })).clone_root, /^\/run\/media\//);
  await invoke("config_set", { root, layer: "you", key: "clone_root", value: "/Users/ada/code/desk-clones" });

  // A hash change keeps the mock's state; a reload would forget it.
  await page.evaluate(() => {
    location.hash = "#/settings?scope=repository&repo=desk-5d1e0c9a&key=clone_root";
  });
  const note = page.getByText("clones live in /run/media/ada/clove-desk-5d1e0c9a");
  await note.waitFor({ state: "attached" });
  if (!(await note.isVisible()))
    await page.getByText("Clones", { exact: true }).filter({ visible: true }).first().click();
  await note.waitFor();
  await button("Move clones…").click();
  const dialog = page.getByRole("alertdialog");
  await dialog.getByText("Add a line to").waitFor();
  await dialog.getByText("Delete 0 clones and the golden image").waitFor();
  await dialog.getByRole("button", { name: "Move clones", exact: true }).click();
  await page.getByText("Clones of desk now live in their folder").waitFor({ timeout: 30000 });
  assert.equal((await invoke("repo_status", { root })).clone_root, "/Users/ada/code/desk-clones");
  assert.equal((await invoke("repo_status", { root })).live_in_drift, null);

  assert.deepEqual(errors, []);
  console.log("fstab checks passed");
} catch (e) {
  await browser
    .contexts()[0]
    ?.pages()[0]
    ?.screenshot({ path: `${tmpdir()}/check-fstab-failure.png` })
    .catch(() => {});
  throw e;
} finally {
  await browser.close();
}
