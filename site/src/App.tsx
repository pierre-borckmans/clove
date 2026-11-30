import type { ReactNode } from "react";
import { Casts } from "./casts";
import { CopyCommand, INSTALL, InstallOptions } from "./components";
import { Hero } from "./graph";
import { FooterLinks, Nav } from "./layout";
import { VideoDialog } from "./video";
import {
  Clash,
  Cost,
  Detect,
  Empty,
  Fresh,
  Golden,
  Hacks,
  Internals,
  L,
  Mark,
  Prompt,
  Race,
  Term,
  Window,
  Worktrees,
} from "./visuals";

/** A section as a commit on the trunk: its dot and its heading. */
/** How a section sits on the trunk. `stack`: heading, sentence, then the
 * work below. `split`: heading and sentence beside the work. `statement`:
 * one large line and the work, no sentence. */
type Shape = "stack" | "split" | "statement";

export function Commit({
  id,
  title,
  children,
  copy,
  shape = "stack",
  className = "",
}: {
  id: string;
  title: ReactNode;
  copy?: ReactNode;
  children?: ReactNode;
  shape?: Shape;
  className?: string;
}) {
  const head = (
    <>
      <h2
        className={`commit-head m-0 font-bold tracking-[-0.025em] ${
          shape === "statement"
            ? "max-w-[18ch] text-[2.5rem] leading-[1.02] sm:text-[4.4rem]"
            : "max-w-[24ch] text-[2rem] leading-[1.08] sm:text-[2.9rem]"
        }`}
      >
        {title}
      </h2>
      {copy && (
        <p className="mt-5 mb-0 max-w-[40rem] text-[1.1rem] leading-[1.6] text-ink-2 sm:text-[1.2rem]">
          {copy}
        </p>
      )}
    </>
  );
  if (shape === "split")
    return (
      <section id={id} className={`commit py-16 sm:py-24 ${className}`}>
        <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-14">
          <div className="min-w-0">{head}</div>
          <div className="min-w-0 lg:pt-2">{children}</div>
        </div>
      </section>
    );
  return (
    <section id={id} className={`commit py-16 sm:py-24 ${className}`}>
      {head}
      {children && <div className="mt-10 sm:mt-12">{children}</div>}
    </section>
  );
}

const em = (s: string) => s;

function Surfaces() {
  return (
    <Commit
      id="surfaces"
      title={<>Command line, terminal UI, {em("desktop app.")}</>}
      copy={
        <>
          The same features everywhere, on macOS and Linux. Every command also speaks{" "}
          <span className="whitespace-nowrap">--json</span>, for scripts and agents.
        </>
      }
    >
      <div className="grid gap-6">
        <Window
          title="clove · full-screen terminal UI"
          shot="tui-main"
          alt="The clove terminal UI listing clones with their branch, changes, age and size"
        />
        <div className="grid items-start gap-6 lg:grid-cols-[1.4fr_1fr]">
          <Window
            title="clove · desktop app"
            shot="app-repo"
            alt="The clove desktop app showing a repository's golden image and clones"
          />
          <Term title="~/src/mono">
            <L>
              <Prompt cmd="clove" args="ls" />
            </L>
            <L at={200} c="var(--muted)">
              {"NAME          CHANGES   OWN"}
            </L>
            <L at={300}>{"feat-login    modified   48M"}</L>
            <L at={400}>{"fix-race      clean      96M"}</L>
            <L at={500}>{"pr-1432       clean      12M"}</L>
            <L at={800}>
              <Prompt cmd="clove" args="new pr:1441 -x claude" />
            </L>
            <L at={1100} c="var(--ok)">
              ● pr-1441 ready in 0.9s · starting claude
            </L>
          </Term>
        </div>
        <Casts />
      </div>
    </Commit>
  );
}

function Feature({
  wide = false,
  id,
  cmd,
  title,
  copy,
  children,
}: {
  id: string;
  cmd: string;
  title: ReactNode;
  copy: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <section id={id} className="commit feature py-10 sm:py-14">
      <div
        className={`grid items-center gap-8 ${wide ? "" : "lg:grid-cols-[1fr_1.4fr] lg:gap-12"}`}
      >
        <div className="min-w-0">
          <h2 className="commit-head m-0 text-[1.75rem] leading-[1.12] font-bold tracking-[-0.02em] sm:text-[2.1rem]">
            {title}
          </h2>
          <p className="mt-4 mb-0 max-w-[40rem] text-[1.05rem] leading-[1.6] text-ink-2 sm:text-[1.1rem]">
            {copy}
          </p>
          <p className="mt-4 mb-0">
            <span className="ref text-[0.85rem] text-ink">{cmd}</span>
          </p>
        </div>
        <div className="min-w-0">{children}</div>
      </div>
    </section>
  );
}

/** The rest of the day, kept short: a heading, a sentence and where to read more. */
const MORE: { cmd: string; title: ReactNode; copy: ReactNode; href: string }[] = [
  {
    cmd: "clove update",
    title: <>Up to date, with {em("your agent")} resolving the conflicts.</>,
    copy: "Rebases a clone onto the latest base and reruns only the setup steps that changed. Rebase conflicts go to Claude, Codex or any command you set.",
    href: "/docs/commands/#updating-a-clone",
  },
  {
    cmd: "clove prune · restore",
    title: <>Merged pull requests, {em("cleaned up.")}</>,
    copy: "Clones whose PR merged, squash merges included, are pruned by hand or on their own. A removed clone waits 7 days in the trash, and clove restore brings it back with its uncommitted files and checkpoints.",
    href: "/docs/cleanup/",
  },
  {
    cmd: "clove checkpoint · rewind · fork",
    title: (
      <>
        Save a clone {"mid\u2011work"}, {em("rewind or fork it.")}
      </>
    ),
    copy: "A checkpoint freezes a clone with its uncommitted and ignored files in about 0.05s. Rewind takes about 1.5s, and fork starts new clones from it.",
    href: "/docs/commands/#commands",
  },
  {
    cmd: "clove ps",
    title: <>What runs in a clone, {em("stopped before it goes.")}</>,
    copy: "Shells, dev servers, editors and agents in a clone, with their ports. Removing the clone stops them first.",
    href: "/docs/commands/#processes-using-a-clone",
  },
  {
    cmd: "clove env · teardown",
    title: <>Every clone {em("on its own ports.")}</>,
    copy: "Each clone has a port offset no other clone has and a CLOVE_ID that survives renames. A step's teardown stops what its setup started.",
    href: "/docs/configuration/#clone-identity-and-teardown",
  },
];

function Features() {
  return (
    <div id="features">
      <Feature
        id="agents"
        cmd="clove agents install"
        title="Your agents reach for clove on their own."
        copy="One command teaches Claude Code, Codex, OpenCode and Pi to use clones. In repos clove manages, Claude Code and OpenCode use clones for their own worktrees, and OpenCode and Pi get clove_new, clove_list and clove_remove tools. After a clove upgrade, what it installed is brought up to date on the next run."
      >
        <Term title="~/src/mono">
          <L>
            <Prompt cmd="clove" args="agents install" />
          </L>
          <L at={250} c="var(--ok)">
            ✓ Claude Code worktree hooks
          </L>
          <L at={400} c="var(--ok)">
            ✓ Codex instructions
          </L>
          <L at={550} c="var(--ok)">
            ✓ OpenCode plugin
          </L>
          <L at={700} c="var(--ok)">
            ✓ Pi extension
          </L>
        </Term>
      </Feature>
      <Feature
        id="sessions"
        cmd="clove sessions"
        title="Every agent session, linked to its clone."
        copy="clove reads Claude Code, Codex, pi and Antigravity logs on your machine, and shows which sessions made or worked in each clone. Read one as a conversation, follow a live one as the agent writes, or resume it in a terminal. Nothing leaves your machine."
      >
        <Window
          title="clove · agent sessions"
          shot="app-sessions"
          alt="The clove app's sessions page: a clone's agent sessions on the left, a conversation on the right"
        />
      </Feature>
      <Feature
        id="suggest"
        cmd="clove suggest"
        title="Setup steps, learned from your agents."
        copy="Agents in fresh clones keep building workspace packages, generating clients and installing stray projects by hand. clove reads their sessions, finds the fixes that showed up in more than one clone, and turns each into an [[add_step]] with its evidence. Ask an agent to tune clove and it tests them in a throwaway clone first."
      >
        <Term title="~/src/mono">
          <L>
            <Prompt cmd="clove" args="suggest" />
          </L>
          <L at={250} c="var(--muted)">
            mono: read 41 agent sessions that ran in 23 clones
          </L>
          <L at={450}>1. prisma-generate-packages-api high</L>
          <L at={550} c="var(--muted)">
            {"   ran ×6 npx prisma generate"}
          </L>
          <L at={650} c="var(--muted)">
            {"   after ×3 Error: Cannot find module '.prisma/client/default'"}
          </L>
          <L at={850}>2. build-api-deps high</L>
          <L at={950} c="var(--muted)">
            {"   ran ×4 pnpm --filter '@acme/api^...' build"}
          </L>
          <L at={1150} c="var(--ok)">
            {'   [[add_step]] name = "build-api-deps" ...'}
          </L>
        </Term>
      </Feature>
      <Feature
        wide
        id="prs"
        cmd="clove prs"
        title="Pull requests that need you, and your agents."
        copy="Failing checks, requested changes, open review threads and conflicts show on the clone in the TUI and the app. clove prs lists them with the agent session that owns each clone. Claude Code and Pi are told on their next prompt or tool call, and once more when the PR is merged or closed."
      >
        <Term title="~/src/mono">
          <L>
            <Prompt cmd="clove" args="prs" />
          </L>
          <L at={250} c="var(--muted)">
            {"CLONE                      PR     NEEDS                    AGENT"}
          </L>
          <L at={350}>
            {"fix-cache-stampede         #1441  "}
            <span style={{ color: "var(--red-t)" }}>● CI failing in rust-linux</span>
            {"  ✻ claude 3c1f9a02"}
          </L>
          <L at={450}>
            {"feat-onboarding-checklist  #1450  "}
            <span style={{ color: "var(--muted)" }}>-</span>
            {"                        ✻ claude 7be04d11 "}
            <span style={{ color: "var(--ok)" }}>●</span>
          </L>
          <L at={550}>
            {"chore-bump-vite            #1428  "}
            <span style={{ color: "var(--ok)" }}>merged</span>
            {"                   -"}
          </L>
        </Term>
      </Feature>
      <Commit
        id="rest-of-day"
        title="And the rest of the day."
        copy="Every one of these is in the CLI, the TUI and the app."
      >
        <ul className="m-0 grid list-none gap-x-10 gap-y-2 p-0 md:grid-cols-2">
          {MORE.map(({ cmd, title, copy, href }) => (
            <li
              key={cmd}
              className={`border-t-[1.5px] border-ink pt-4 pb-4 ${cmd.startsWith("clove prune") ? "merge" : ""}`}
            >
              <h3 className="m-0 text-[1.3rem] leading-[1.25] font-bold tracking-[-0.01em]">
                {title}
              </h3>
              <p className="mt-2 mb-0 text-[1rem] leading-[1.6] text-ink-2">{copy}</p>
              <a
                href={href}
                aria-label={`${cmd} in the docs`}
                className="mt-1 inline-flex min-h-[44px] items-center gap-3 font-mono text-[0.85rem] text-ink no-underline hover:underline"
              >
                <span className="ref text-[0.95em]">{cmd}</span>
                <span className="text-link">in the docs →</span>
              </a>
            </li>
          ))}
        </ul>
      </Commit>
    </div>
  );
}

/** What clove doesn't do yet, from docs/limits.md. */
const LIMITS: [string, string][] = [
  ["No Windows.", "clove runs on macOS and Linux."],
  [
    "Linux needs btrfs and loop devices.",
    "Clones live in a btrfs image mounted through a loop device, so the kernel needs both.",
  ],
  [
    "Rust on macOS rebuilds some crates.",
    "Build outputs point into the golden image, so cargo rebuilds some crates in a clone.",
  ],
  [
    "clove init costs more than one worktree.",
    "It runs your full setup once to build the golden image. For a single worktree, git worktree add is cheaper.",
  ],
];

function Limits() {
  return (
    <Commit id="limits" shape="split" title="What it doesn't do yet.">
      <ul className="m-0 grid list-none gap-x-10 p-0 sm:grid-cols-2">
        {LIMITS.map(([head, body]) => (
          <li key={head} className="border-t-[1.5px] border-ink pt-4 pb-6">
            <h3 className="m-0 text-[1.3rem] leading-[1.25] font-bold tracking-[-0.01em]">
              <span className="text-red">✗</span> {head}
            </h3>
            <p className="mt-2 mb-0 text-[1rem] leading-[1.6] text-ink-2">{body}</p>
          </li>
        ))}
      </ul>
      <a
        href="/docs/limits/"
        className="link inline-flex min-h-[44px] items-center font-mono text-[0.9rem]"
      >
        every known limit, in the docs →
      </a>
    </Commit>
  );
}

/** Prior art, short: the full list lives in the README. */
const BUILT_ON: [string, string, string][] = [
  ["git worktree", "every clone is a regular one", "https://git-scm.com/docs/git-worktree"],
  [
    "APFS clonefile",
    "copies the image on macOS",
    "https://keith.github.io/xcode-man-pages/clonefile.2.html",
  ],
  [
    "btrfs snapshots",
    "make the clones on Linux",
    "https://btrfs.readthedocs.io/en/latest/Subvolumes.html",
  ],
];
const ALONGSIDE: [string, string, string][] = [
  [
    "worktrunk",
    "Worktrees for agents, copies ignored files file by file. Any file system.",
    "https://github.com/max-sixty/worktrunk",
  ],
  [
    "Grove",
    "The closest idea: a warm golden copy, cloned per workspace. macOS for now.",
    "https://github.com/chrisbanes/grove",
  ],
  [
    "rift",
    "Copy-on-write workspaces of your live working state, uncommitted changes included.",
    "https://github.com/anomalyco/rift",
  ],
  [
    "Conductor",
    "A worktree per agent, with a review UI clove doesn't have.",
    "https://www.conductor.build",
  ],
  [
    "container-use",
    "A container per agent, so processes and ports are isolated too.",
    "https://github.com/dagger/container-use",
  ],
];

function PriorArt() {
  return (
    <Commit
      id="prior-art"
      shape="split"
      title="Built on git and your file system."
      copy="git and the file system do the heavy lifting. Other tools cover parts of this too, and some do them better."
    >
      <div className="grid gap-10">
        <div>
          <h3 className="m-0 mb-3 font-mono text-[0.85rem] font-semibold text-ink">built on</h3>
          <ul className="m-0 grid list-none gap-x-6 p-0 sm:grid-cols-3">
            {BUILT_ON.map(([name, what, href]) => (
              <li key={name} className="border-t-[1.5px] border-ink">
                <a href={href} className="block py-3 text-ink no-underline hover:underline">
                  <span className="font-mono text-[1rem] font-semibold">
                    <span className="text-ok">✓</span> {name}
                  </span>
                  <span className="block text-[0.95rem] text-ink-2">{what}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="m-0 mb-3 font-mono text-[0.85rem] font-semibold text-ink">alongside</h3>
          <ul className="m-0 grid list-none gap-x-6 p-0 sm:grid-cols-2 lg:grid-cols-3">
            {ALONGSIDE.map(([name, what, href]) => (
              <li key={name} className="border-t border-rule-2">
                <a href={href} className="block py-3 text-ink no-underline hover:underline">
                  <span className="font-mono text-[1rem] font-semibold">{name}</span>
                  <span className="block text-[0.95rem] leading-[1.5] text-ink-2">{what}</span>
                </a>
              </li>
            ))}
            <li className="border-t border-rule-2">
              <a
                href="/docs/#prior-art"
                className="link flex min-h-[44px] items-center py-3 font-mono text-[0.9rem]"
              >
                the full list, with what each does better →
              </a>
            </li>
          </ul>
        </div>
      </div>
    </Commit>
  );
}

/** The last commit: HEAD, where the trunk ends. */
function Outro() {
  return (
    <section
      id="install"
      className="commit head-commit pt-16 pb-20 sm:pt-24"
      aria-labelledby="outro-title"
    >
      <h2
        id="outro-title"
        className="commit-head m-0 flex flex-wrap items-center gap-x-4 gap-y-2 text-[3.4rem] leading-none font-bold tracking-[-0.04em] sm:text-[5rem]"
      >
        <Mark size={64} /> clove
        <span className="ref ref-fill self-center text-[0.9rem] tracking-normal">HEAD → main</span>
      </h2>
      <p className="mt-4 mb-0 text-[1.5rem] font-medium text-ink-2">
        Worktrees, ready in a second.
      </p>
      <div className="mt-8 max-w-[36rem]">
        <CopyCommand cmd={INSTALL} wrap />
        <div className="mt-3">
          <InstallOptions />
        </div>
      </div>
      <p className="mt-5 mb-0 flex gap-2 font-mono text-[0.85rem]">
        <span className="ref text-ink">macOS</span>
        <span className="ref text-ink">Linux</span>
      </p>
    </section>
  );
}

/** A ref tag set on the trunk, the way git names a branch. */
function TrunkRef({ children }: { children: ReactNode }) {
  return (
    <p className="trunk-ref commit m-0 pt-10 sm:pt-14">
      <span className="ref ref-fill text-[0.85rem]">{children}</span>
    </p>
  );
}

/** Where the page turns from the problem to clove: the trunk crosses the
 * screen and runs down the right side from here. */
function Crossing() {
  return (
    <div className="crossing">
      <svg
        className="crossing-line draw"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M0 0 C0 58, 100 42, 100 100"
          fill="none"
          stroke="var(--ink)"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <h2 className="crossing-label m-0">clove solves all of this.</h2>
    </div>
  );
}

export function App() {
  return (
    <>
      <Nav />
      <VideoDialog />
      <main className="wrap">
        <div className="history">
          <div className="side side-left">
            <Hero />
            <TrunkRef>the problem</TrunkRef>
            <Commit
              id="clash"
              title={<>A few agents, {em("one checkout.")}</>}
              copy="Every agent works on its own branch. In one checkout, one switches branches under another, and your login fix lands on another agent's branch."
            >
              <Clash />
            </Commit>
            <Commit
              id="worktrees"
              title={<>One worktree per branch, {em("one folder each.")}</>}
              copy="git worktree add gives every branch its own folder, all sharing one repository. Each agent works in its own, and nobody switches branches under anyone. A new one takes about a second."
            >
              <Worktrees />
            </Commit>
            <Commit
              id="empty"
              shape="statement"
              title="git worktree add starts empty."
              copy="A fresh worktree has the tracked files and nothing else: no dependencies, no dev shell, and none of your local files."
            >
              <Empty />
            </Commit>
            <Commit
              id="hacks"
              title={<>Reinstall everything, or {em("hack around it.")}</>}
              copy="It reinstalls in every worktree, or gives up and reaches back into your main checkout. And the next agent rediscovers all of it, from scratch."
            >
              <Hacks />
            </Commit>
            <Commit
              id="cost"
              shape="statement"
              title="Over a minute and gigabytes of disk, each time."
              copy={
                <>
                  Measured on a large monorepo: about 36k files, ~4.5k npm packages and a nix flake
                  dev shell. Your laptop fan has opinions. The{" "}
                  <a className="link" href="/benchmarks/">
                    benchmarks
                  </a>{" "}
                  run the same comparison on 12 public repos.
                </>
              }
            >
              <Cost />
            </Commit>
          </div>
          <Crossing />
          <div className="side side-right">
            <Commit
              id="race"
              title="clove new, next to git worktree add."
              copy={
                <>
                  Measured on a monorepo of about 36k files, on macOS. The{" "}
                  <a className="link" href="/benchmarks/">
                    benchmarks
                  </a>{" "}
                  add 12 public repos and 4 other worktree tools, on macOS and Linux.
                </>
              }
            >
              <Race />
            </Commit>
            <Commit
              id="golden"
              title={<>One golden image. {em("Copy‑on‑write")} clones of it.</>}
              copy="The golden image is a ready copy of your repo: one worktree of your base branch with everything installed and warmed, kept fresh as the base moves. Each new worktree is a clone of it that shares every block until it changes, registered as a regular git worktree."
            >
              <Golden />
            </Commit>
            <Commit
              id="detect"
              title={<>Your toolchain, {em("found on its own.")}</>}
              copy="mise, direnv and nix, pnpm, bun, yarn, npm, deno, uv, Poetry, PDM, Bundler, Composer, Go, Gradle, Maven, .NET, Dart and Flutter, Mix, SwiftPM, CocoaPods, Zig and cargo, plus your local files like .env. Anything else is a step in .clove.toml, shared with your team."
            >
              <Detect />
            </Commit>
            <Commit
              id="fresh"
              title={<>Stays warm {em("on its own.")}</>}
              copy="Each time you fetch or pull, a background service checks the golden image. If a step's inputs changed on the base, it builds the next generation of the image, rerunning only those steps. Existing clones keep working, untouched."
            >
              <Fresh />
            </Commit>
            <Commit
              id="internals"
              title={<>What your file system {em("already does well.")}</>}
              copy="On macOS, each clone is an APFS disk image copied whole by a single clonefile call. On Linux, it's a btrfs snapshot, taken in a few milliseconds."
            >
              <Internals />
            </Commit>
            <Surfaces />
            <Features />
            <Limits />
            <PriorArt />
            <Outro />
          </div>
        </div>
      </main>
      <footer className="pt-6 pb-14">
        <FooterLinks />
      </footer>
    </>
  );
}
