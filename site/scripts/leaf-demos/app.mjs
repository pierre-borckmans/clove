import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";

import { createServer } from "vite";
import { tour, viewport } from "./movie.mjs";

import { revealDetails, workflows } from "./workflows.mjs";

const diff = JSON.parse(readFileSync(0, "utf8"));
const { DEMO_DESKTOP, DEMO_OUTPUT, DEMO_VERSION } = process.env;
if (!DEMO_DESKTOP || !DEMO_OUTPUT || !DEMO_VERSION)
  throw new Error("Run pnpm demos --app-only to resolve the current release.");
const root = `${DEMO_DESKTOP}/`;
const { chromium } = createRequire(`${root}package.json`)("playwright");
const out = `${DEMO_OUTPUT}/`;
mkdirSync(out, { recursive: true });

function loginRepo(repositories, snapshots) {
  const name = "feat-login";
  const branch = "feat/login";
  const repo = repositories.get("/Users/ada/src/mono");
  if (new URLSearchParams(location.search).has("workflows")) {
    repo.clones = repo.clones.filter((c) =>
      [
        "feat-onboarding-checklist",
        "fix-cache-stampede",
        "docs-api-guide",
        "feat-billing-v2",
      ].includes(c.name),
    );
    repo.worktrees = [];
    repo.prs = repo.prs.filter((pr) => repo.clones.some((c) => c.name === pr.clone));
    return { repos: new Map([[repo.status.root, repo]]), checkpoints: snapshots };
  }
  const parent = repo.clones[0];
  const clones = [name, "passkey", "magic-link"].map((id, i) => ({
    ...parent,
    id: `c10efe0${i}`,
    name: id,
    path: parent.path.replace(parent.name, id),
    branch: i ? `${branch}-${id}` : branch,
    group: null,
    forked_from: i ? name : undefined,
    checkpoints: i ? 0 : 2,
    port_offset: (i + 1) * 10,
    created_at: parent.created_at + i * 600,
  }));
  repo.clones = clones;
  repo.worktrees = [];
  const saved = [...snapshots.values()][0].map((cp, i) => ({
    ...cp,
    clone: name,
    branch,
    id: i ? "cp-1" : "before-refactor",
  }));
  return {
    repos: new Map([[repo.status.root, repo]]),
    checkpoints: new Map([[`${repo.status.root}\0${name}`, saved]]),
  };
}

const server = await createServer({
  root,
  configFile: `${root}vite.config.ts`,
  optimizeDeps: { include: ["@pierre/diffs", "@pierre/diffs/react"] },
  server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false },
  plugins: [
    {
      name: "leaf-demo-repo",
      enforce: "pre",
      transform(code, id) {
        if (!id.endsWith("/src/mock/backend.ts")) return;
        return code
          .replace(/const MOCK_(CURRENT|LATEST) = "[^"]+";/g, `const MOCK_$1 = "${DEMO_VERSION}";`)
          .replace(
            "const repos = seed();",
            `${loginRepo.toString()}\nconst { repos, checkpoints } = loginRepo(seed(),seedCheckpoints());`,
          )
          .replace("const checkpoints = seedCheckpoints();", "");
      },
    },
  ],
});
await server.listen();
const browser = await chromium.launch();
try {
  const p = await browser.newPage({
    viewport,
    colorScheme: "dark",
    reducedMotion: "reduce",
    deviceScaleFactor: 3,
  });
  p.setDefaultTimeout(7500);
  p.on("pageerror", console.error);
  const url = `${server.resolvedUrls.local[0]}?theme=dark&diff=/fixture.json#/repo/mono-3fa81c02`;
  const focus = async (name, anchor, dx, dy, width, height) => {
    await anchor.waitFor();
    await p.mouse.move(0, 0);
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(500);
    const box = await anchor.boundingBox();

    const frameHeight = (width * viewport.height) / viewport.width;
    const x = Math.max(0, Math.min(viewport.width - width, Math.round(box.x + dx)));
    const y = Math.max(
      0,
      Math.min(viewport.height - frameHeight, Math.round(box.y + dy + (height - frameHeight) / 2)),
    );
    await p.screenshot({ path: `${out}${name}.png`, clip: { x, y, width, height: frameHeight } });
  };
  await p.route(`${server.resolvedUrls.local[0]}fixture.json`, (r) => r.fulfill({ json: diff }));
  const button = (name) => p.getByRole("button", { name, exact: true });
  const text = (value) => p.getByText(value, { exact: true }).first();
  const parent = button("Clone feat-login");
  const saved = p.getByRole("list", { name: "Checkpoints" });
  const menu = (name) => p.getByRole("menuitem", { name });
  const record = async (id, steps, opening) => {
    if (process.argv.length > 2 && !process.argv.slice(2).includes(id)) return;
    await p.goto(opening ? url.replace("diff=/fixture.json", "workflows=1") : url);
    await p.addStyleTag({ content: "[data-sonner-toaster]{display:none!important}" });
    await button("Map").click();
    await button("Fit map").click();
    const movie = await tour(p, out + id, opening ?? "Find feat-login on the map.");
    try {
      await steps(movie.shot);
    } catch (error) {
      await movie.cancel();
      throw error;
    }
    await movie.finish(Boolean(opening));
    await p.goto("about:blank");
  };
  const selectWorktree = async (shot) => {
    await shot(parent, "Select the worktree with local edits.", {
      span: 752,
      dy: -13,
      pad: -7,
      hold: 1.05,
    });
    await parent.click();
  };
  const choose = async (shot, name, caption) => {
    const item = menu(name);
    await shot(item, caption, {
      span: 680,
      center: p.getByRole("menu"),
      dy: 10,
      hover: true,
      cut: true,
      pad: 3,
      hold: 1.1,
    });
    await item.click();
  };
  const more = async (shot) => {
    await selectWorktree(shot);
    await choose(shot, /^More/, "Open More in the radial menu.");
  };
  const showSaved = async (shot, id, caption) => {
    await revealDetails(p, shot);
    const row = saved.getByRole("listitem").filter({ hasText: id });
    await shot(row, caption, { span: 700, dy: -19, pad: 3, hold: 2.4 });
  };
  await record("forks", async (shot) => {
    await button("Fold feat-login's forks").click();
    await button("Clone passkey").waitFor({ state: "hidden" });
    const expand = button("Show 2 forks of feat-login");
    await shot(expand, "Click +2 to reveal both forks.", { span: 722, dx: 30, dy: -67, pad: 3 });
    await expand.click();
    await button("Clone passkey").waitFor();
    await focus("forks", parent, -284, -112, 620, 276);
    await shot(parent, "Both forks inherit the edits in feat-login.", {
      span: 674,
      dy: 6,
      mark: false,
      hold: 1.3,
    });
    await shot(button("Clone passkey"), "Try passkeys in one fork.", {
      span: 658,
      dx: -53,
      dy: -60,
      pad: -8,
      hold: 1,
    });
    await shot(button("Clone magic-link"), "Try a magic link in the other.", {
      span: 658,
      dx: 53,
      dy: -60,
      pad: -8,
      hold: 1.6,
    });
  });
  await record("checkpoint", async (shot) => {
    await more(shot);
    await choose(shot, /^Checkpoint/, "Choose Checkpoint to save your local edits.");
    await showSaved(shot, "cp-2", "The new checkpoint appears in the inspector.");
    await focus("checkpoint", saved, -132, -77, 580, 226);
  });
  await record("rewind", async (shot) => {
    await more(shot);
    await choose(shot, /^Rewind/, "Choose Rewind to see the saved checkpoints.");
    const cp = p.getByRole("dialog").getByRole("listitem").filter({ hasText: "before-refactor" });
    await focus("rewind", p.getByRole("dialog"), -100, -12, 660, 294);
    await shot(cp, "Restore before-refactor.", { span: 724, dy: -51, cut: true });
    await cp.getByRole("button", { name: "Rewind", exact: true }).click();
    await showSaved(shot, "before-rewind", "Clove keeps the work you replaced.");
  });
  await record("fork", async (shot) => {
    await selectWorktree(shot);
    await choose(shot, /^Fork/, "Choose Fork from the radial menu.");
    const child = button("Clone feat-login-a");
    await child.waitFor();
    await p.keyboard.press("Escape");
    await button("Fit map").click();
    await shot(child, "The new fork inherits your uncommitted edits.", {
      span: 738,
      dx: 116,
      dy: -18,
      pad: -7,
      hold: 2.3,
      cut: true,
    });
    await focus("fork", child, -190, -149, 680, 302);
  });
  await record("diff", async (shot) => {
    await selectWorktree(shot);
    await choose(shot, /^View changes/, "Open the worktree’s changes.");
    await text("session.ts").waitFor();
    await button("Unified").click();
    const group = button("Group by package");
    const fileList = { center: group, span: 800, dx: 153, dy: 109, pad: 2 };
    await shot(group, "In Changes, group the files by package.", {
      overview: true,
      ...fileList,
    });
    await group.click();
    await shot(
      p.getByRole("button", { name: /^packages\/auth/ }),
      "Expand the auth package.",
      fileList,
    );
    await text("packages/auth").click();
    const file = p.getByRole("button", { name: /^M session\.ts/ });
    await shot(file, "Select session.ts to inspect the change.", fileList);
    await file.click();
    const path = text("packages/auth/session.ts");
    await shot(path, "The session limit doubles from 3,600 to 7,200.", {
      span: 645,
      dx: -25,
      dy: 5,
      hold: 3,
      mark: false,
    });
    await focus("diff", path, -315, -176, 820, 360);
  });
  await workflows(p, (id, opening, steps) => record(id, steps, opening));
} finally {
  await browser.close();
  await server.close();
}
