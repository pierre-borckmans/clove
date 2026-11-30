import type { ReactNode } from "react";
import { Casts } from "./casts";
import { CopyCommand, INSTALL, InstallOptions } from "./components";
import { Backdrop, FooterLinks, Nav } from "./layout";
import { VideoDialog, WatchButton } from "./video";
import {
  Clash,
  Cost,
  Detect,
  Empty,
  Fresh,
  Golden,
  Hacks,
  Internals,
  Kicker,
  L,
  Mark,
  Prompt,
  Race,
  Term,
  Window,
  Worktrees,
} from "./visuals";

function Beat({
  id,
  kicker,
  title,
  children,
  copy,
  kickerColor,
}: {
  id: string;
  kicker: string;
  title: ReactNode;
  copy?: ReactNode;
  children: ReactNode;
  kickerColor?: string;
}) {
  return (
    <section id={id} className="mx-auto max-w-[76rem] px-5 py-20 sm:px-8 sm:py-28">
      <div data-reveal>
        <Kicker color={kickerColor}>{kicker}</Kicker>
      </div>
      <h2
        data-reveal
        style={{ "--d": "80ms" } as React.CSSProperties}
        className="mt-4 max-w-[22ch] text-[2.3rem] leading-[1.05] font-normal tracking-[-0.02em] text-balance sm:text-[3.4rem]"
      >
        {title}
      </h2>
      {copy && (
        <p
          data-reveal
          style={{ "--d": "160ms" } as React.CSSProperties}
          className="mt-5 max-w-[40rem] text-[1.2rem] leading-[1.55] text-ink-2"
        >
          {copy}
        </p>
      )}
      <div className="mt-12">{children}</div>
    </section>
  );
}

const em = (s: string) => <i className="text-bottle">{s}</i>;

function Hero() {
  return (
    <header className="mx-auto max-w-[76rem] px-5 pt-14 pb-10 sm:px-8 sm:pt-24">
      <div data-reveal>
        <Kicker>
          copy-on-write git worktrees
          <span className="kicker-tail">
            <span className="max-sm:hidden">· </span>macOS and Linux
          </span>
        </Kicker>
      </div>
      <h1
        data-reveal
        style={{ "--d": "80ms" } as React.CSSProperties}
        className="mt-6 max-w-[14ch] text-[3.4rem] leading-[0.98] font-normal tracking-[-0.03em] sm:text-[5.6rem]"
      >
        Worktrees, {em("ready in a second.")}
      </h1>
      <p
        data-reveal
        style={{ "--d": "160ms" } as React.CSSProperties}
        className="mt-7 max-w-[38rem] text-[1.3rem] leading-[1.5] text-ink-2"
      >
        Dependencies, dev shell and local files: already there in every new git worktree. For you,
        and every agent you run.
      </p>
      <p
        data-reveal
        style={{ "--d": "200ms" } as React.CSSProperties}
        className="mt-5 font-mono text-[0.86rem] text-muted sm:hidden"
      >
        <span className="text-bottle">● 1.0s</span> per new worktree, down from{" "}
        <span className="text-peel">72s</span>
      </p>
      <div
        data-reveal
        style={{ "--d": "240ms" } as React.CSSProperties}
        className="mt-9 flex max-w-[50rem] flex-wrap items-center gap-3"
      >
        <div className="min-w-[min(20rem,100%)] flex-1">
          <CopyCommand cmd={INSTALL} wrap />
        </div>
        <WatchButton />
      </div>
      <div data-reveal style={{ "--d": "270ms" } as React.CSSProperties} className="mt-4">
        <InstallOptions />
      </div>
      <div data-reveal style={{ "--d": "300ms" } as React.CSSProperties} className="mt-14">
        <Race />
        <p className="mt-5 max-w-[46rem] text-[1rem] leading-[1.55] text-muted">
          Measured on Railway's monorepo, about 36k files, on macOS. The{" "}
          <a
            className="text-bottle underline decoration-bottle/40 underline-offset-4"
            href="/benchmarks/"
          >
            benchmarks
          </a>{" "}
          add 12 public repos and 4 other worktree tools, on macOS and Linux.
        </p>
      </div>
    </header>
  );
}

function Surfaces() {
  return (
    <Beat
      id="surfaces"
      kicker="three ways in"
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
        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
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
            <L at={1100} c="var(--bottle)">
              ● pr-1441 ready in 0.9s · starting claude
            </L>
          </Term>
        </div>
        <Casts />
      </div>
    </Beat>
  );
}

function Feature({
  kicker,
  title,
  copy,
  children,
  flip = false,
}: {
  kicker: string;
  title: ReactNode;
  copy: string;
  children: ReactNode;
  flip?: boolean;
}) {
  return (
    <div
      className={`grid items-center gap-10 py-10 ${flip ? "lg:grid-cols-[1.4fr_1fr]" : "lg:grid-cols-[1fr_1.4fr]"}`}
    >
      <div className={`min-w-0 ${flip ? "lg:order-2" : ""}`}>
        <div data-reveal>
          <Kicker>{kicker}</Kicker>
        </div>
        <h3
          data-reveal
          style={{ "--d": "80ms" } as React.CSSProperties}
          className="mt-4 text-[2.1rem] leading-[1.1] font-normal tracking-[-0.015em]"
        >
          {title}
        </h3>
        <p
          data-reveal
          style={{ "--d": "160ms" } as React.CSSProperties}
          className="mt-4 text-[1.1rem] leading-[1.55] text-ink-2"
        >
          {copy}
        </p>
      </div>
      <div className={`min-w-0 ${flip ? "lg:order-1" : ""}`}>{children}</div>
    </div>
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
    <section id="features" className="mx-auto max-w-[76rem] px-5 py-16 sm:px-8">
      <Feature
        kicker="clove agents install"
        title={<>Your {em("agents")} reach for clove on their own.</>}
        copy="One command teaches Claude Code, Codex, OpenCode and Pi to use clones. In repos clove manages, Claude Code and OpenCode use clones for their own worktrees, and OpenCode and Pi get clove_new, clove_list and clove_remove tools. After a clove upgrade, what it installed is brought up to date on the next run."
      >
        <Term title="~/src/mono">
          <L>
            <Prompt cmd="clove" args="agents install" />
          </L>
          <L at={250} c="var(--bottle)">
            ✓ Claude Code worktree hooks
          </L>
          <L at={400} c="var(--bottle)">
            ✓ Codex instructions
          </L>
          <L at={550} c="var(--bottle)">
            ✓ OpenCode plugin
          </L>
          <L at={700} c="var(--bottle)">
            ✓ Pi extension
          </L>
        </Term>
      </Feature>
      <Feature
        flip
        kicker="clove sessions"
        title={<>Every agent session, {em("linked to its clone.")}</>}
        copy="clove reads Claude Code, Codex, pi and Antigravity logs on your machine, and shows which sessions made or worked in each clone. Read one as a conversation, follow a live one as the agent writes, or resume it in a terminal. Nothing leaves your machine."
      >
        <Window
          title="clove · agent sessions"
          shot="app-sessions"
          alt="The clove app's sessions page: a clone's agent sessions on the left, a conversation on the right"
        />
      </Feature>
      <Feature
        kicker="clove suggest"
        title={<>Setup steps, {em("learned from your agents.")}</>}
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
          <L at={1150} c="var(--bottle)">
            {'   [[add_step]] name = "build-api-deps" ...'}
          </L>
        </Term>
      </Feature>
      <Feature
        flip
        kicker="clove prs"
        title={<>Pull requests that need you, {em("and your agents.")}</>}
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
            <span style={{ color: "var(--red)" }}>● CI failing in rust-linux</span>
            {"  ✻ claude 3c1f9a02"}
          </L>
          <L at={450}>
            {"feat-onboarding-checklist  #1450  "}
            <span style={{ color: "var(--muted)" }}>-</span>
            {"                        ✻ claude 7be04d11 "}
            <span style={{ color: "var(--bottle)" }}>●</span>
          </L>
          <L at={550}>
            {"chore-bump-vite            #1428  "}
            <span style={{ color: "var(--bottle)" }}>merged</span>
            {"                   -"}
          </L>
        </Term>
      </Feature>
      <div className="mt-16 grid gap-x-10 gap-y-12 border-t border-rule pt-14 sm:grid-cols-2 lg:grid-cols-3">
        <div data-reveal>
          <h3 className="text-[2.1rem] leading-[1.1] font-normal tracking-[-0.015em]">
            And the {em("rest of the day.")}
          </h3>
          <p className="mt-4 text-[1.1rem] leading-[1.55] text-ink-2">
            Every one of these is in the CLI, the TUI and the app.
          </p>
        </div>
        {MORE.map(({ cmd, title, copy, href }, i) => (
          <div key={cmd} data-reveal style={{ "--d": `${(i + 1) * 60}ms` } as React.CSSProperties}>
            <p className="font-mono text-[0.8rem] text-bottle">{cmd}</p>
            <h3 className="mt-2 text-[1.35rem] leading-[1.25] font-normal tracking-[-0.01em]">
              {title}
            </h3>
            <p className="mt-2 text-[1rem] leading-[1.55] text-ink-2">{copy}</p>
            <a
              href={href}
              aria-label={`${cmd} in the docs`}
              className="mt-2 inline-flex min-h-[44px] items-center font-mono text-[0.8rem] text-bottle"
            >
              in the docs →
            </a>
          </div>
        ))}
      </div>
    </section>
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
    <Beat
      id="limits"
      kicker="limits"
      kickerColor="var(--peel)"
      title={<>What it {em("doesn't do yet.")}</>}
    >
      <div className="grid gap-x-10 gap-y-8 sm:grid-cols-2">
        {LIMITS.map(([head, body], i) => (
          <div
            key={head}
            data-reveal
            style={{ "--d": `${i * 60}ms` } as React.CSSProperties}
            className="border-t border-rule pt-5"
          >
            <h3 className="text-[1.35rem] leading-[1.25] font-normal tracking-[-0.01em]">
              <span className="text-peel">✗</span> {head}
            </h3>
            <p className="mt-2 text-[1rem] leading-[1.55] text-ink-2">{body}</p>
          </div>
        ))}
      </div>
      <a
        href="/docs/limits/"
        className="mt-6 inline-flex min-h-[44px] items-center font-mono text-[0.85rem] text-bottle"
      >
        every known limit, in the docs →
      </a>
    </Beat>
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
    <Beat
      id="prior-art"
      kicker="built on, and alongside"
      title={<>Built on git and {em("your file system.")}</>}
      copy="git and the file system do the heavy lifting. Other tools cover parts of this too, and some do them better."
    >
      <div className="grid gap-10">
        <div>
          <p className="mb-3 font-mono text-[0.8rem] text-muted">built on</p>
          <div className="grid gap-3 sm:grid-cols-3">
            {BUILT_ON.map(([name, what, href]) => (
              <a key={name} href={href} className="glass block px-5 py-3 no-underline">
                <div className="font-mono text-[1rem] text-ink">
                  <span className="text-bottle">✓</span> {name}
                </div>
                <div className="text-[0.9rem] text-muted">{what}</div>
              </a>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-3 font-mono text-[0.8rem] text-muted">alongside</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {ALONGSIDE.map(([name, what, href]) => (
              <a key={name} href={href} className="glass block px-5 py-3 no-underline">
                <div className="font-mono text-[1rem] text-ink">{name}</div>
                <div className="text-[0.9rem] leading-[1.45] text-ink-2">{what}</div>
              </a>
            ))}
            <a
              href="/docs/#prior-art"
              className="flex min-h-[44px] items-center px-5 py-3 font-mono text-[0.85rem] text-bottle"
            >
              the full list, with what each does better →
            </a>
          </div>
        </div>
      </div>
    </Beat>
  );
}

function Outro() {
  return (
    <footer className="mx-auto max-w-[76rem] px-5 pt-24 pb-16 text-center sm:px-8">
      <div
        data-reveal
        className="flex items-center justify-center gap-4 text-[4rem] tracking-[-0.03em] sm:text-[6rem]"
      >
        <Mark size={90} /> clove
      </div>
      <p
        data-reveal
        style={{ "--d": "100ms" } as React.CSSProperties}
        className="mt-2 text-[1.6rem] text-muted"
      >
        Worktrees, {em("ready in a second.")}
      </p>
      <div
        data-reveal
        style={{ "--d": "200ms" } as React.CSSProperties}
        className="mx-auto mt-10 max-w-[34rem] text-left"
      >
        <CopyCommand cmd={INSTALL} wrap />
        <div className="mt-3">
          <InstallOptions />
        </div>
      </div>
      <div
        data-reveal
        style={{ "--d": "260ms" } as React.CSSProperties}
        className="mt-5 flex justify-center gap-2 font-mono text-[0.8rem] text-muted"
      >
        <span className="rounded-full border border-rule px-3 py-1">macOS</span>
        <span className="rounded-full border border-rule px-3 py-1">Linux</span>
      </div>
      <div className="mt-16">
        <FooterLinks />
      </div>
    </footer>
  );
}

/** The landing page's sections, for the rail on the right. */
const RAIL: [string, string][] = [
  ["clash", "the problem"],
  ["worktrees", "worktrees"],
  ["empty", "but empty"],
  ["hacks", "the hacks"],
  ["cost", "the cost"],
  ["golden", "golden image"],
  ["detect", "detection"],
  ["fresh", "always warm"],
  ["internals", "under the hood"],
  ["surfaces", "three ways in"],
  ["features", "features"],
  ["limits", "limits"],
  ["prior-art", "prior art"],
];

/** A quiet rail of dots: where you are on the page. Labels show on hover and keyboard focus. */
function Rail() {
  return (
    <nav className="rail" aria-label="Sections">
      {RAIL.map(([id, label]) => (
        <a key={id} href={`#${id}`} data-toc={id} className="rail-dot">
          <span className="rail-label">{label}</span>
        </a>
      ))}
    </nav>
  );
}

export function App() {
  return (
    <>
      <Backdrop />
      <Nav />
      <Hero />
      <Rail />
      <VideoDialog />
      <main>
        <Beat
          id="clash"
          kicker="the problem"
          kickerColor="var(--red)"
          title={<>A few agents, {em("one checkout.")}</>}
          copy="Every agent works on its own branch. In one checkout, one switches branches under another, and your login fix lands on another agent's branch."
        >
          <Clash />
        </Beat>
        <Beat
          id="worktrees"
          kicker="the fix git already has"
          title={<>One worktree per branch, {em("one folder each.")}</>}
          copy="git worktree add gives every branch its own folder, all sharing one repository. Each agent works in its own, and nobody switches branches under anyone. A new one takes about a second."
        >
          <Worktrees />
        </Beat>
        <Beat
          id="empty"
          kicker="but"
          kickerColor="var(--red)"
          title="git worktree add starts empty."
          copy="A fresh worktree has the tracked files and nothing else: no dependencies, no dev shell, and none of your local files."
        >
          <Empty />
        </Beat>
        <Beat
          id="hacks"
          kicker="so your agent improvises"
          kickerColor="var(--peel)"
          title={<>Reinstall everything, or {em("hack around it.")}</>}
          copy="It reinstalls in every worktree, or gives up and reaches back into your main checkout. And the next agent rediscovers all of it, from scratch."
        >
          <Hacks />
        </Beat>
        <Beat
          id="cost"
          kicker="every new worktree"
          kickerColor="var(--peel)"
          title="Over a minute and gigabytes of disk, each time."
          copy={
            <>
              Measured on Railway's monorepo: about 36k files, ~4.5k npm packages and a nix flake
              dev shell. Your laptop fan has opinions. The{" "}
              <a
                className="text-bottle underline decoration-bottle/40 underline-offset-4"
                href="/benchmarks/"
              >
                benchmarks
              </a>{" "}
              run the same comparison on 12 public repos.
            </>
          }
        >
          <Cost />
        </Beat>
        <Beat
          id="golden"
          kicker="how it works"
          title={<>One golden image. {em("Copy‑on‑write")} clones of it.</>}
          copy="The golden image is a ready copy of your repo: one worktree of your base branch with everything installed and warmed, kept fresh as the base moves. Each new worktree is a clone of it that shares every block until it changes, registered as a regular git worktree."
        >
          <Golden />
        </Beat>
        <Beat
          id="detect"
          kicker="detected, then configurable"
          title={<>Your toolchain, {em("found on its own.")}</>}
          copy="mise, direnv and nix, pnpm, bun, yarn, npm, deno, uv, Poetry, PDM, Bundler, Composer, Go, Gradle, Maven, .NET, Dart and Flutter, Mix, SwiftPM, CocoaPods, Zig and cargo, plus your local files like .env. Anything else is a step in .clove.toml, shared with your team."
        >
          <Detect />
        </Beat>
        <Beat
          id="fresh"
          kicker="always warm"
          title={<>Stays warm {em("on its own.")}</>}
          copy="Each time you fetch or pull, a background service checks the golden image. If a step's inputs changed on the base, it builds the next generation of the image, rerunning only those steps. Existing clones keep working, untouched."
        >
          <Fresh />
        </Beat>
        <Beat
          id="internals"
          kicker="under the hood"
          title={<>What your file system {em("already does well.")}</>}
          copy="On macOS, each clone is an APFS disk image copied whole by a single clonefile call. On Linux, it's a btrfs snapshot, taken in a few milliseconds."
        >
          <Internals />
        </Beat>
        <Surfaces />
        <Features />
        <Limits />
        <PriorArt />
      </main>
      <Outro />
    </>
  );
}
