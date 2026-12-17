import assert from "node:assert/strict";
import { chromium } from "playwright";

// Repo groups in the sidebar, against the mock: menus, folding, and drags
// onto a repo, into a group and out of it. SHOTS=<dir> saves screenshots.
const shots = process.env.SHOTS;
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2 });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const shot = (name) => shots && page.locator("aside").screenshot({ path: `${shots}/${name}.png` });
  const repo = (name) => page.locator("aside").getByRole("link", { name, exact: true });
  const heading = (name) => page.locator("aside").getByRole("button", { name: new RegExp(`^${name}, `) });
  // A closing dialog keeps the page aria-hidden for a moment: read the list after it.
  const order = async () => {
    await page.getByRole("alertdialog").waitFor({ state: "detached" });
    return orderNow();
  };
  const orderNow = () =>
    page
      .locator("aside nav")
      .evaluate((nav) =>
        [...nav.querySelectorAll("a[href*='/repo/'], button[aria-expanded][aria-label*=', ']")]
          .filter((el) => !el.closest("[aria-hidden='true']"))
          .map((el) =>
            el.tagName === "A" ? el.getAttribute("aria-label") : `# ${el.getAttribute("aria-label").split(",")[0]}`,
          ),
      );
  // Drags with the mouse, in steps, as a pointer would.
  const drag = async (from, to, at = 0.5) => {
    const a = await from.boundingBox();
    const b = await to.boundingBox();
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2 + 6, { steps: 2 });
    await page.mouse.move(b.x + b.width / 2, b.y + b.height * at, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(200);
  };

  await page.goto("http://localhost:1420/#/repo/mono-3fa81c02?view=list");
  await repo("mono").waitFor();
  assert.deepEqual(await order(), ["clove", "mono", "site"], "no groups: a flat list");

  // Menu: a new group.
  await repo("clove").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Move to group" }).hover();
  await page.getByRole("menuitem", { name: "New group…" }).click();
  await page.getByLabel("Group name").fill("Work");
  await page.keyboard.press("Enter");
  await heading("Work").waitFor();
  assert.deepEqual(await order(), ["mono", "site", "# Work", "clove"]);

  // Onto an ungrouped repo: name a new group of the two.
  await drag(repo("site"), repo("mono"));
  await page.getByRole("heading", { name: "Group mono and site" }).waitFor();
  await page.getByLabel("Group name").fill("Personal");
  await page.keyboard.press("Enter");
  await heading("Personal").waitFor();
  assert.deepEqual(await order(), ["# Work", "clove", "# Personal", "mono", "site"]);
  await shot("1-groups");

  // Onto a grouped repo: into its group, after it.
  await drag(repo("site"), repo("clove"));
  assert.deepEqual(await order(), ["# Work", "clove", "site", "# Personal", "mono"]);

  // On an open group's heading: first in it.
  await drag(repo("clove"), heading("Personal"));
  assert.deepEqual(await order(), ["# Work", "site", "# Personal", "clove", "mono"]);

  // Alt-arrow crosses a group's edge.
  await repo("clove").focus();
  await page.keyboard.press("Alt+ArrowUp");
  await page.waitForTimeout(200);
  assert.deepEqual(await order(), ["# Work", "site", "clove", "# Personal", "mono"]);
  await shot("2-moved");

  // Folding hides a group's repos, but keeps the one you're in (mono).
  await drag(repo("clove"), heading("Personal"));
  await heading("Personal").click();
  await page.waitForTimeout(250);
  assert.deepEqual(await order(), ["# Work", "site", "# Personal", "mono"]);
  await shot("3-folded");
  // Onto a folded heading: into the group, at its end.
  await drag(repo("site"), heading("Personal"));
  assert.deepEqual(await order(), ["# Personal", "mono"]);
  await heading("Personal").click();
  await page.waitForTimeout(250);
  assert.deepEqual(await order(), ["# Personal", "clove", "mono", "site"]);

  // A heading's menu renames, moves and ungroups.
  await repo("mono").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Move to group" }).hover();
  await page.getByRole("menuitem", { name: "New group…" }).click();
  await page.getByLabel("Group name").fill("Work");
  await page.keyboard.press("Enter");
  await heading("Work").waitFor();
  await heading("Work").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Move up" }).click();
  await page.waitForTimeout(200);
  assert.deepEqual(await order(), ["# Work", "mono", "# Personal", "clove", "site"]);
  // Dragging a heading moves the whole group.
  await drag(heading("Personal"), heading("Work"), 0.2);
  assert.deepEqual(await order(), ["# Personal", "clove", "site", "# Work", "mono"]);
  await heading("Personal").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Rename…" }).click();
  await page.getByLabel("Group name").fill("Work");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(200);
  assert.deepEqual(await order(), ["# Work", "mono", "clove", "site"], "renamed onto Work: merged");
  await heading("Work").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Ungroup" }).click();
  await page.waitForTimeout(200);
  assert.deepEqual(await order(), ["mono", "clove", "site"]);
  // Collapsed, a group is one tile; hovering it lists its repos beside the rail.
  await repo("clove").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Move to group" }).hover();
  await page.getByRole("menuitem", { name: "New group…" }).click();
  await page.getByLabel("Group name").fill("Rail");
  await page.keyboard.press("Enter");
  await heading("Rail").waitFor();
  await repo("mono").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Move to group" }).hover();
  await page.getByRole("menuitem", { name: "Rail" }).click();
  await page.waitForTimeout(200);
  assert.deepEqual(await order(), ["site", "# Rail", "clove", "mono"]);
  await page.getByRole("button", { name: "Toggle sidebar" }).click();
  await page.waitForTimeout(300);
  const tile = page.locator("aside").getByRole("button", { name: "Rail", exact: true });
  await tile.hover();
  const pop = page.getByRole("dialog");
  await pop.getByRole("link", { name: "clove" }).waitFor();
  await page.mouse.move(900, 700);
  await pop.waitFor({ state: "detached" });
  await tile.click();
  // In the popover: drag mono above clove.
  await drag(pop.getByRole("link", { name: "mono" }), pop.getByRole("link", { name: "clove" }), 0.3);
  await tile.click();
  assert.deepEqual(
    await pop.getByRole("link").evaluateAll((as) => as.map((a) => a.querySelector(".truncate")?.textContent)),
    ["mono", "clove"],
  );
  // Out of it, onto the ungrouped site in the rail: ungrouped, before site.
  await drag(pop.getByRole("link", { name: "clove" }), repo("site"), 0.3);
  // Onto another group's tile: into that group.
  await repo("site").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Move to group" }).hover();
  await page.getByRole("menuitem", { name: "New group…" }).click();
  await page.getByLabel("Group name").fill("Other");
  await page.keyboard.press("Enter");
  await page.getByRole("alertdialog").waitFor({ state: "detached" });
  await tile.click();
  await drag(
    pop.getByRole("link", { name: "mono" }),
    page.locator("aside").getByRole("button", { name: "Other", exact: true }),
  );
  await page.getByRole("button", { name: "Toggle sidebar" }).click();
  await page.waitForTimeout(300);
  assert.deepEqual(await order(), ["clove", "# Other", "site", "mono"]);
  assert.deepEqual(errors, []);
  console.log("repo groups: ok");
} finally {
  await browser.close();
}
