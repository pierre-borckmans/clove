export async function revealDetails(page, shot) {
  const panel = page.getByRole("region", { name: "Details" });
  const details = panel.getByRole("button", { name: "Details", exact: true });
  await details.or(panel.getByRole("heading")).first().waitFor();
  if ((await details.isVisible()) && (await details.getAttribute("aria-expanded")) === "false") {
    await shot(details, "Open Details in the inspector.", { span: 840, cut: true });
    await details.click();
  }
}

export async function workflows(p, record) {
  const role = (role, name) => p.getByRole(role, { name, exact: true });
  const button = (name) => role("button", name);
  const text = (value) => p.getByText(value, { exact: true }).first();
  const heading = (name) => role("heading", name);
  const clone = (name) => button(`Clone ${name}`);
  const image = button(/golden image.*generation/i);
  const onboarding = clone("feat-onboarding-checklist");
  const cache = clone("fix-cache-stampede");
  const open = async (shot, target, label, options = {}) => {
    await shot(target, label, { span: 788, ...options });
    await target.click();
  };
  const radial = async (shot, name, label) => {
    await open(shot, role("menuitem", name), label, {
      center: p.getByRole("menu"),
      span: 680,
      hover: true,
      cut: true,
      pad: 3,
    });
  };
  const inspect = async (shot, item, label) => {
    await open(shot, item, label, { pad: -6, span: 820 });
  };
  const finish = async (shot, item, label, options = {}) => {
    await item.scrollIntoViewIfNeeded();
    await shot(item, label, { span: 782, hold: 2.45, ...options });
  };

  await record("speed", "Start from your project’s map.", async (shot) => {
    await open(shot, button(/New clone/), "Choose New clone.");
    const input = p.getByRole("combobox");
    await input.fill("fix/cache");
    await shot(input, "Name the new branch and press Enter.", { span: 760, dy: 45, cut: true });
    await input.press("Enter");
    await clone("fix-cache").waitFor();
    await button("Fit map").click();
    await finish(shot, clone("fix-cache"), "The new branch is ready in its own worktree.", {
      span: 920,
      pad: -6,
      cut: true,
    });
  });

  await record("suggest", "Look for setup suggestions in your repository.", async (shot) => {
    await open(shot, button("2 setup suggestions"), "Review commands your agents repeat.");
    const suggestion = button(/npx prisma generate/);
    await p.getByRole("dialog").waitFor();
    if (await suggestion.count()) {
      await open(shot, suggestion, "Review the Prisma step for packages/api.", {
        span: 880,
        cut: true,
      });
    }
    const evidence = p
      .getByRole("listitem")
      .filter({ hasText: "prisma-generate-packages-api" })
      .first();
    await shot(evidence, "Four worktrees needed the same generated client.", {
      span: 900,
      cut: true,
      pad: 1,
    });
    await finish(
      shot,
      button("Add to my config").first(),
      "Add the suggested step to your personal config.",
      { center: evidence, span: 860 },
    );
  });

  await record("refresh", "Check whether your golden image is current.", async (shot) => {
    await inspect(shot, image, "The image is 23 commits behind main.");
    await radial(shot, /^Refresh image/, "Refresh the golden image.");
    const progress = role("list", "Refresh steps");
    await shot(progress, "Follow the build while your worktrees stay open.", {
      span: 780,
      dy: -38,
      cut: true,
    });
    await button(/golden image.*generation 15/i).waitFor({ timeout: 15000 });
    await button(/golden image.*generation 15/i).click();
    await revealDetails(p, shot);
    await finish(
      shot,
      heading("Warm steps"),
      "The next worktree starts from the refreshed image.",
      { dy: -45 },
    );
  });

  await record("sessions", "Find the worktree you want to resume.", async (shot) => {
    await inspect(shot, onboarding, "Select the onboarding branch.");
    await radial(shot, /^Agent sessions/, "Open its linked agent sessions.");
    const previous = p.getByRole("listitem").filter({ hasText: "Review the checklist PR" }).first();
    await shot(previous, "Find the earlier Codex review.", { span: 844, dy: -60, cut: true });
    await previous.getByText("Review the checklist PR", { exact: true }).click();
    await finish(
      shot,
      button("Resume in terminal").last(),
      "Resume the review in its original directory.",
      { dy: 163, span: 820 },
    );
  });

  await record("live", "Follow a running Claude Code session.", async (shot) => {
    await inspect(shot, onboarding, "Open the worktree where Claude is running.");
    await radial(shot, /^Agent sessions/, "Read the conversation from local logs.");
    await shot(
      heading(/Onboarding checklist:/),
      "The active conversation opens alongside the session list.",
      { overview: true, span: 1000, dy: 171 },
    );
    const child = text("Build the checklist component and its tests");
    await open(shot, child, "Select the subagent working on tests.", { span: 788 });
    await finish(
      shot,
      heading(/Build the checklist/),
      "See the subagent’s own prompts and tool calls.",
      { span: 960, dy: 181, dx: 160, mark: false },
    );
  });

  await record("tracking", "Review the branches in this repository.", async (shot) => {
    await open(shot, button("List"), "Switch to List for a branch-by-branch view.");
    await shot(
      p
        .getByTitle(/^PR #1441 open/)
        .or(button("#1441! 1"))
        .first(),
      "PR #1441 needs attention.",
      {
        span: 1040,
        dy: 65,
        dx: -45,
        cut: true,
      },
    );
    await finish(
      shot,
      p
        .getByTitle(/^PR #1437 merged/)
        .or(button("merged 1 4"))
        .first(),
      "The docs change has already merged.",
      {
        span: 1040,
        dy: -105,
        dx: -45,
      },
    );
  });

  await record("checks", "Look for a worktree marked with an exclamation point.", async (shot) => {
    await inspect(shot, cache, "Inspect the cache fix on PR #1441.");
    await revealDetails(p, shot);
    await shot(p.getByText(/CI failing in rust-linux/).first(), "The rust-linux job failed.", {
      span: 1080,
      cut: true,
    });
    const session = role("list", "Agent sessions in fix-cache-stampede")
      .getByRole("listitem")
      .first();
    await finish(shot, session, "Resume the session that worked on the cache.", {
      span: 1180,
      pad: 2,
    });
  });

  await record("cleanup", "Start with all four worktrees on the map.", async (shot) => {
    await open(shot, button("List"), "Switch to List to compare their status.");
    const filter = button(/^Group filter/);
    await open(shot, filter, "Filter worktrees by group.", { span: 865, dy: 99, cut: true });
    const entry = p.getByText("onboarding", { exact: true }).filter({ visible: true }).last();
    await open(shot, entry, "Show the onboarding group.", { span: 800, dy: 80 });
    await p.keyboard.press("Escape");
    await finish(shot, heading("Clones"), "Only worktrees in this group remain visible.", {
      span: 1080,
      dx: 366,
      dy: -5,
      mark: false,
    });
  });

  await record("map", "Organize related worktrees on the map.", async (shot) => {
    await inspect(shot, onboarding, "Select the onboarding checklist.");
    await radial(shot, /^Move to group/, "Choose Move to group.");
    const name = role("textbox", "Group name");
    await name.fill("launch");
    await open(shot, button("Create group"), "Create a group called launch.", {
      span: 764,
      dy: -84,
      cut: true,
    });
    await name.waitFor({ state: "hidden" });
    await role("region", "Repository map").click({ position: { x: 26, y: 36 } });
    await button("Fit map").click();
    await finish(shot, button(/^Group launch,/), "The worktree now belongs to launch.", {
      span: 795,
      dy: -32,
      cut: true,
    });
  });

  await record("processes", "Find the process using a worktree.", async (shot) => {
    await inspect(shot, onboarding, "Inspect the onboarding worktree.");
    await revealDetails(p, shot);
    const processes = role("list", "Processes in feat-onboarding-checklist");
    await processes.scrollIntoViewIfNeeded();
    await shot(processes, "Two processes are using this worktree.", { span: 1080, cut: true });
    await finish(
      shot,
      processes.getByRole("listitem").last(),
      "The Node server is listening on port 5173.",
      { span: 1180, dy: -52, pad: 2 },
    );
  });

  await record("usage", "Measure this repository’s disk usage.", async (shot) => {
    await open(shot, button("Disk"), "Switch from Map to Disk.");
    const summary = p
      .locator("section")
      .filter({ hasText: "File total" })
      .last()
      .or(p.getByText(/Its files add up/))
      .first();
    await shot(summary, "100 GB of files occupy 24 GB on disk.", {
      span: 1010,
      dy: 107,
      overview: true,
    });
    await open(shot, button("Radial"), "Switch to the radial chart.", { span: 940, dy: 120 });
    await finish(shot, role("group", "Chart"), "Compare each clone’s share of the total.", {
      span: 1120,
      dy: 119,
      dx: -352,
      mark: false,
    });
  });

  await record("prune", "Review what can go after a merge.", async (shot) => {
    await open(shot, role("link", "Cleanup"), "Open Cleanup to review merged branches.", {
      span: 755,
    });
    const busy = p.getByRole("listitem").filter({ hasText: "docs-api-guide" }).first();
    await shot(busy, "The docs worktree still has an open shell.", { span: 1110, cut: true });
    const kept = p.getByRole("listitem").filter({ hasText: "feat-billing-v2" }).first();
    await finish(shot, kept, "Clove keeps the two commits made after the merge.", { span: 1110 });
  });
}
