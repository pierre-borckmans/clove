import type { ReactNode } from "react";
import { byOs, bytes, done } from "./bench/data";
import { AgentPair, Fork, Prune, Setup, Threads } from "./Scenes";
import { CloneName, Mark } from "./visuals";

export type Topic = {
  id: string;
  label: string;
  title: string;
  body: string;
  command: string;
  href: string;
  link: string;
  Scene: () => ReactNode;
  icon: string;
};

function Rows({
  title,
  note,
  rows,
}: {
  title: string;
  note: string;
  rows: [ReactNode, ReactNode, ReactNode][];
}) {
  return (
    <figure className="scene records">
      <figcaption>
        {title}
        <b>{note}</b>
      </figcaption>
      {rows.map(([name, detail, status]) => (
        <div key={String(detail)}>
          {name}
          <span>{detail}</span>
          <b>{status}</b>
        </div>
      ))}
    </figure>
  );
}

function Trace({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <figure className="scene trace">
      <figcaption>
        {title}
        <b>{note}</b>
      </figcaption>
      {children}
    </figure>
  );
}
function Detection() {
  const projects = [
    ["web/pnpm-lock.yaml", "pnpm install"],
    ["api/uv.lock", "uv sync"],
    ["Cargo.toml", "cargo build"],
  ];
  return (
    <figure className="scene setup-plan">
      <figcaption>
        Detected in this repo <b>3 steps</b>
      </figcaption>
      {projects.map(([file, cmd]) => (
        <div key={file}>
          <code>{file}</code>
          <span>→</span>
          <code>{cmd}</code>
        </div>
      ))}
    </figure>
  );
}

function Refresh() {
  return (
    <figure className="scene setup-plan">
      <figcaption>
        Background refresh <b>1 of 3 steps rerun</b>
      </figcaption>
      {["pnpm-lock.yaml", "api/uv.lock", "proto/"].map((file, i) => (
        <div key={file}>
          <code>{file}</code>
          <span>{i === 0 ? "Changed" : "Unchanged"}</span>
          <b>{i === 0 ? "✓ Installed" : "Reused"}</b>
        </div>
      ))}
    </figure>
  );
}

function CustomStep() {
  return (
    <figure className="scene recipe">
      <figcaption>
        .clove.toml <b>Shared with the team</b>
      </figcaption>
      <code>[[add_step]]</code>
      <code>
        name = <b>"codegen"</b>
      </code>
      <code>
        warm = <b>"make generate"</b>
      </code>
      <code>
        setup = <b>"make generate"</b>
      </code>
      <code>
        watch = [<b>"proto/"</b>]
      </code>
    </figure>
  );
}

export const setup = [
  {
    id: "detect",
    label: "Auto-detect",
    title: "Start with your repo",
    body: "Clove reads your project files and lockfiles, including nested projects. Review the setup plan before it runs.",
    command: "clove init",
    href: "/docs/configuration/",
    link: "See supported toolchains",
    Scene: Detection,
    icon: "M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5M4 12h16",
  },
  {
    id: "suggest",
    label: "Suggestions",
    title: "Learn from agent sessions",
    body: "Clove finds setup commands that agents repeat across worktrees. Review the evidence locally before adding a step.",
    command: "clove suggest",
    href: "#suggestions",
    link: "Review an example",
    Scene: Setup,
    icon: "M3 18l11-11 3 3L6 21zM11 10l3 3M18 1v6m-3-3h6M6 3v5M3.5 5.5h5M18 14v6m-3-3h6",
  },
  {
    id: "refresh",
    label: "Refresh",
    title: "Stay warm between pulls",
    body: "After a pull, Clove refreshes the image in the background. Only affected steps rerun. Active worktrees stay untouched.",
    command: "clove refresh --follow",
    href: "/docs/freshness/",
    link: "How refresh works",
    Scene: Refresh,
    icon: "M20 5v6h-6M4 19v-6h6M4 9a8 8 0 0 1 16 2M20 15a8 8 0 0 1-16-2",
  },
  {
    id: "custom",
    label: "Custom steps",
    title: "Build what your repo needs",
    body: "Add a code generation step to .clove.toml. Watch the proto directory so a branch with new schemas gets fresh generated files.",
    command: "clove config",
    href: "/docs/configuration/",
    link: "Configure setup steps",
    Scene: CustomStep,
    icon: "m7 6-6 6 6 6m10-12 6 6-6 6M14 3l-4 18",
  },
];

function NextComparison({ disk = false }: { disk?: boolean }) {
  const run = byOs.macos.find((r) => r.repo.id === "next.js");
  const metric = disk ? "disk_bytes" : "ready_s";
  const plain = run && done(run.cells["git-worktree"], metric);
  const clove = run && done(run.cells.clove, metric);
  if (!plain || !clove) return <figure className="scene">Next.js results pending</figure>;
  return (
    <figure className="scene mini-compare">
      <figcaption>
        Next.js · macOS <b>{disk ? "Added disk" : "Ready in"}</b>
      </figcaption>
      {[plain, clove].map((value, i) => (
        <div key={i ? "clove" : "git"}>
          <span>{i ? "Clove" : "Git + setup"}</span>
          <b>{disk ? bytes(value) : `${value.toFixed(2)} s`}</b>
          <div>
            <i style={{ width: `${(100 * value) / Math.max(plain, clove)}%` }} />
          </div>
        </div>
      ))}
      <small>Warm-cache medians, excluding one-time setup.</small>
    </figure>
  );
}

function SuiteSample() {
  const rows = byOs.macos.flatMap(({ repo, cells }): [string, string, string][] => {
    const a = done(cells["git-worktree"]),
      b = done(cells.clove);
    return a && b && ["next.js", "mastodon", "jellyfin"].includes(repo.id)
      ? [[repo.id, `${a.toFixed(2)} s`, `${b.toFixed(2)} s`]]
      : [];
  });
  return (
    <Rows
      title="macOS · warm caches"
      note="Median time"
      rows={[[<b key="repo">Repo</b>, "Git + setup", "Clove"], ...rows]}
    />
  );
}

export const worktrees = [
  {
    id: "cow",
    label: "Copy-on-write",
    title: "Share the starting point",
    body: "Both worktrees read the same blocks on disk. Edit a file on one branch and only the changed blocks need new space.",
    command: "clove new feat/login",
    href: "/docs/internals/",
    link: "See how APFS and btrfs work",
    icon: "M12 2 2 7l10 5 10-5zM2 12l10 5 10-5M2 17l10 5 10-5",
    Scene: () => (
      <figure className="scene blocks">
        <figcaption>
          Two worktrees <b>One changed block</b>
        </figcaption>
        {["feat/login", "fix/cache"].map((name) => (
          <div key={name}>
            <CloneName>{name}</CloneName>
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
          </div>
        ))}
        <small>Green blocks are shared. Gold marks the edit.</small>
      </figure>
    ),
  },
  {
    id: "speed",
    label: "Speed",
    title: "Skip the reinstall",
    body: "Start from a prepared image with dependencies and caches in place. Clove reruns setup only where the inputs changed.",
    command: "clove new fix/cache",
    href: "#golden",
    link: "Compare setup times",
    icon: "M13 2 4 14h7l-1 8 10-13h-8z",
    Scene: () => <NextComparison />,
  },
  {
    id: "sharing",
    label: "Shared disk",
    title: "Keep the bytes you need",
    body: "A new worktree can contain gigabytes of dependencies while adding only megabytes to your disk. Here’s the cost for Next.js.",
    command: "clove du",
    href: "/docs/disk-usage/",
    link: "Understand shared blocks",
    icon: "M3 6a9 4 0 1 0 18 0 9 4 0 1 0-18 0v12a9 4 0 1 0 18 0V6M3 12a9 4 0 1 0 18 0",
    Scene: () => <NextComparison disk />,
  },
  {
    id: "bench",
    label: "Benchmarks",
    title: "See where it saves time",
    body: "Compare creating a ready worktree across real repositories. The advantage varies with how much setup each branch can reuse.",
    command: "clove stats",
    href: "/benchmarks/",
    link: "Explore all benchmarks",
    icon: "M3 3v18h18M8 16v-5m5 5V5m5 11V8",
    Scene: SuiteSample,
  },
];

export const agents = [
  {
    id: "integrations",
    label: "Integrations",
    title: "Teach your agents Clove",
    body: "One command installs the integration for each agent. In managed repos, Claude Code can use Clove for its own worktrees and subagents.",
    command: "clove agents install",
    href: "/docs/agents/",
    link: "See what gets installed",
    icon: "M8 3v5m8-5v5M5 8h14v4a7 7 0 0 1-14 0zM12 19v3",
    Scene: () => (
      <figure className="scene integrations-demo">
        {["Claude Code", "Codex", "OpenCode", "Pi"].map((name, i) => (
          <div key={name}>
            <strong>{name}</strong>
            <span>{["Worktree hooks", "AGENTS.md", "Plugin", "Extension"][i]}</span>
          </div>
        ))}
      </figure>
    ),
  },
  {
    id: "parallel",
    label: "Parallel runs",
    title: "Two branches, two servers",
    body: "Let each dev server use its own worktree’s port offset. Run both versions side by side and keep the original checkout free.",
    command: "pnpm dev --port $((5173 + CLOVE_PORT_OFFSET))",
    href: "/workflows/#agents",
    link: "Set up parallel servers",
    icon: "M3 4h7v16H3zM14 4h7v16h-7z",
    Scene: AgentPair,
  },
  {
    id: "sessions",
    label: "Sessions",
    title: "Find the right conversation",
    body: "Clove links local agent sessions to the worktrees they created or worked in. Resume a finished session in its original folder.",
    command: "clove sessions --all",
    href: "/docs/commands/#agent-sessions",
    link: "How session linking works",
    icon: "M3 4h18v13H9l-6 4zM7 9h10M7 13h6",
    Scene: () => (
      <Rows
        title="Linked sessions"
        note="On this machine"
        rows={[
          [<CloneName key="login">feat/login</CloneName>, "Claude Code", "Live"],
          [<CloneName key="cache">fix/cache</CloneName>, "Codex", "Resume"],
          [<CloneName key="docs">docs/api</CloneName>, "Pi", "Resume"],
        ]}
      />
    ),
  },
  {
    id: "live",
    label: "Live view",
    title: "Follow the work as it happens",
    body: "Read a running session in the desktop app. See prompts, file edits and command output, with subagents nested under their parent.",
    command: "clove sessions",
    href: "/workflows/#agents",
    link: "See the conversation viewer",
    icon: "M2 12h5l3-9 4 18 3-9h5",
    Scene: () => (
      <Trace title="Claude Code · feat/login" note="● Live">
        <span>Add a passkey fallback.</span>
        <code>+ edit src/login.ts</code>
        <code>$ pnpm test login</code>
        <b>✓ 8 tests passed</b>
      </Trace>
    ),
  },
];

export const reviews = [
  {
    id: "tracking",
    label: "Pull requests",
    title: "See every pull request",
    body: "Check which branches are ready to merge and which need another pass. Clove links GitHub activity to your local worktrees.",
    command: "clove prs --all",
    href: "/docs/commands/#prs-that-need-attention",
    link: "See what Clove tracks",
    icon: "M4 5h16M4 12h16M4 19h16",
    Scene: () => (
      <Rows
        title="Pull requests"
        note="Across repos"
        rows={[
          ["#42", "fix/cache", "CI failing"],
          ["#43", "feat/login", "In review"],
          ["#45", "docs/api", "Merged"],
        ]}
      />
    ),
  },
  {
    id: "checks",
    label: "Checks",
    title: "Trace a failing check",
    body: "Find the failed job by name, see the agent behind the branch and resume its session to investigate.",
    command: "clove prs",
    href: "/workflows/#review",
    link: "Follow a failing PR",
    icon: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M8 12l3 3 6-7",
    Scene: () => (
      <figure className="scene">
        <div className="review-line">
          <strong>
            #42 · <CloneName>fix/cache</CloneName>
          </strong>
          <span>1 failed job</span>
        </div>
        <div className="checks">
          <span>✓ lint</span>
          <span>✓ build</span>
          <span>× rust-linux</span>
        </div>
        <div className="scene-result">
          <strong>Codex</strong>
          <span>Cache invalidation</span>
        </div>
      </figure>
    ),
  },
  {
    id: "alerts",
    label: "PR alerts",
    title: "Tell the agent what changed",
    body: "Claude Code and Pi get PR updates through hooks. Codex and OpenCode receive instructions to check the same status from the CLI.",
    command: "clove prs --json",
    href: "/docs/commands/#prs-that-need-attention",
    link: "Explore PR notifications",
    icon: "M5 10a7 7 0 0 1 14 0v5l2 3H3l2-3zM10 21h4",
    Scene: () => (
      <Trace title="PR #42 · changes requested" note="Claude Code">
        <span>New review thread on cache.ts</span>
        <code>Handle an empty cache key.</code>
        <b>→ Context for the next turn</b>
      </Trace>
    ),
  },
  {
    id: "conflicts",
    label: "Conflicts",
    title: "Resolve conflicts in place",
    body: "When an update stops, fix the files yourself or hand them to your configured agent. Review the result before you push.",
    command: "clove update feat-login --resolve",
    href: "/docs/commands/#updating-a-clone",
    link: "Update a worktree",
    icon: "M4 4c9 0 7 16 16 16M4 20c9 0 7-16 16-16M15 4h5v5m-5 11h5v-5",
    Scene: () => (
      <Trace title="Rebase paused" note="2 conflicts">
        <code>src/login.ts</code>
        <code>pnpm-lock.yaml</code>
        <span>Resolve with Claude?</span>
        <b>$ clove update --continue</b>
      </Trace>
    ),
  },
];
export const experiments = [
  {
    id: "fork",
    label: "Fork",
    title: "Try two approaches",
    body: "Fork a worktree with its uncommitted edits and ignored files intact. Try passkeys in one fork and magic links in the other.",
    command: "clove fork feat-login login-passkey login-link",
    href: "/workflows/#fork",
    link: "Explore experimental forks",
    icon: "M5 4v4q0 4 4 4h6q4 0 4-4V4M12 12v8M2 7l3-3 3 3m8 0 3-3 3 3",
    Scene: Fork,
  },
  {
    id: "checkpoint",
    label: "Checkpoint",
    title: "Save the whole worktree",
    body: "Take a local snapshot before a refactor. A checkpoint keeps your working files, including untracked files and ignored build outputs.",
    command: "clove checkpoint feat-login before-refactor",
    href: "/docs/design/checkpoints/",
    link: "How checkpoints work",
    icon: "M5 3h14v18l-7-5-7 5zM9 8h6",
    Scene: () => (
      <Trace title="feat-login" note="before-refactor">
        <code>✓ src/login.ts</code>
        <code>✓ tests/passkey.ts</code>
        <code>✓ build/</code>
        <b>Saved locally · no commit needed</b>
      </Trace>
    ),
  },
  {
    id: "rewind",
    label: "Rewind",
    title: "Go back to a known state",
    body: "Rewind to a named checkpoint. Clove saves your current state as before-rewind so you can undo the rewind too.",
    command: "clove rewind feat-login before-refactor",
    href: "/docs/design/checkpoints/",
    link: "See how to rewind safely",
    icon: "M3 12l8-7v14zM12 12l8-7v14z",
    Scene: () => (
      <figure className="scene">
        <div className="twins">
          <div className="branch-node">
            <code>before-refactor</code>
            <span>↶ Restored</span>
          </div>
          <div className="branch-node">
            <code>before-rewind</code>
            <span>Saved for later</span>
          </div>
        </div>
        <figcaption>
          Undo with <code>clove rewind feat-login before-rewind</code>
        </figcaption>
      </figure>
    ),
  },
  {
    id: "diff",
    label: "Diff",
    title: "See what changed by package",
    body: "Compare the worktree with its base branch. Get a single breakdown of committed changes, local edits and new files.",
    command: "clove diff feat-login --packages",
    href: "/docs/commands/#commands",
    link: "Explore diff options",
    icon: "M4 4h16v16H4zM8 8h8M8 15h8M12 12v6",
    Scene: () => (
      <Rows
        title="feat-login vs main"
        note="Changed lines"
        rows={[
          [<code key="api">packages/api</code>, "+42", "−12"],
          [<code key="web">apps/web</code>, "+86", "−31"],
          [<code key="test">tests</code>, "+29", "−0"],
        ]}
      />
    ),
  },
];

export const management = [
  {
    id: "map",
    label: "Clone map",
    title: "Group related worktrees",
    body: "In the desktop app, group worktrees by project and follow their forks on the canvas. Option-drag a worktree to fork it.",
    command: "clove group feat-login fix-cache billing",
    href: "/docs/commands/#groups",
    link: "Organize groups",
    icon: "M9 2h6v6H9zM2 16h6v6H2zM16 16h6v6h-6zM12 8v4M5 16v-4h14v4",
    Scene: () => (
      <figure className="scene">
        <div className="scene-result">
          <strong>
            <Mark size={24} />
            Billing
          </strong>
          <span>2 worktrees</span>
        </div>
        <Threads />
        <div className="twins">
          <div className="branch-node">
            <CloneName>feat-login</CloneName>
          </div>
          <div className="branch-node">
            <CloneName>fix-cache</CloneName>
          </div>
        </div>
      </figure>
    ),
  },
  {
    id: "processes",
    label: "Processes",
    title: "Find the server on that port",
    body: "See which worktree owns a running process, what launched it and where it’s listening. Stop the right server before removing a worktree.",
    command: "clove ps --all",
    href: "/docs/commands/#processes-using-a-clone",
    link: "Inspect running processes",
    icon: "M3 4h18v13H3zM8 21h8M12 17v4M6 11h3l2-4 3 7 2-3h2",
    Scene: () => (
      <Rows
        title="Listening processes"
        note="Port"
        rows={[
          [<CloneName key="login">feat/login</CloneName>, "Vite · 35m", ":5183"],
          [<CloneName key="cache">fix/cache</CloneName>, "Vite · 12m", ":5273"],
          [<CloneName key="docs">docs/api</CloneName>, "Node · 6m", ":3000"],
        ]}
      />
    ),
  },
  {
    id: "usage",
    label: "Disk usage",
    title: "Count shared blocks once",
    body: "Folder sizes count shared files again and again. Clove measures physical usage and estimates how much space each removal would free.",
    command: "clove du --all-repos",
    href: "/workflows/#disk",
    link: "Read the disk report",
    icon: "M2 14l4-9h12l4 9v5H2zM2 14h20M16 17h2",
    Scene: () => (
      <figure className="scene mini-compare">
        <figcaption>
          Example disk report <b>All repositories</b>
        </figcaption>
        <div>
          <span>Sum of folder sizes</span>
          <b>293 GB</b>
          <div>
            <i style={{ width: "100%" }} />
          </div>
        </div>
        <div>
          <span>Actual disk usage</span>
          <b>35 GB</b>
          <div>
            <i style={{ width: "11.95%" }} />
          </div>
        </div>
      </figure>
    ),
  },
  {
    id: "prune",
    label: "Cleanup",
    title: "Clean up after a merge",
    body: "Prune merged worktrees and keep local edits safe. Restore a removed worktree while it’s in the trash.",
    command: "clove prune",
    href: "/workflows/#cleanup",
    link: "Configure cleanup",
    icon: "M3 6h18M9 6V3h6v3m-10 0 1 13q0 2 2 2h8q2 0 2-2l1-13M10 10v7m4-7v7",
    Scene: Prune,
  },
];
