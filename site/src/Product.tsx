import type { CSSProperties } from "react";
import { byOs, bytes, done, suite } from "./bench/data";
import { Casts } from "./casts";
import { Command, REPO } from "./components";
import { GithubIcon } from "./icons";
import { BranchLeaf } from "./LeafArt";
import { LeafMark } from "./Leaves";
import { CloneName, Mark, SuggestionLabel } from "./visuals";

export function Nav({ current }: { current?: "workflows" | "docs" | "benchmarks" | "releases" }) {
  return (
    <nav className="topline wrap" aria-label="Main">
      <a className="wordmark" href="/">
        <Mark size={39} />
        clove
      </a>
      <button
        className="nav-toggle"
        type="button"
        popoverTarget="site-links"
        aria-label="Site menu"
      >
        <svg
          aria-hidden="true"
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
        >
          <path d="M3 7h18M3 12h18M3 17h18" />
          <path d="M5 5l14 14M19 5 5 19" />
        </svg>
      </button>
      <div id="site-links">
        <a href="/workflows/" aria-current={current === "workflows" ? "page" : undefined}>
          Workflows
        </a>
        <a href="/benchmarks/" aria-current={current === "benchmarks" ? "page" : undefined}>
          Benchmarks
        </a>
        <a href="/releases/" aria-current={current === "releases" ? "page" : undefined}>
          Releases
        </a>
      </div>
      <a href="/docs/" aria-current={current === "docs" ? "page" : undefined}>
        Docs
      </a>
      <a href={REPO} aria-label="GitHub">
        <GithubIcon size={19} />
        <span>GitHub</span>
      </a>
    </nav>
  );
}

export function Footer() {
  return (
    <footer className="wrap">
      <a className="wordmark" href="/">
        <Mark size={34} />
        clove
      </a>
      <span>Open source under MIT</span>
      <a href="/workflows/">Workflows</a>
      <a href="/benchmarks/">Benchmarks</a>
      <a href="/releases/">Releases</a>
      <a href="/docs/#quick-start">Quick start</a>
      <a href={REPO}>GitHub</a>
    </footer>
  );
}

function Comparison() {
  const run = byOs.macos.find((r) => r.repo.id === "next.js");
  if (!run) return null;
  const plain = run.cells["git-worktree"];
  const { clove } = run.cells;
  const gitTime = done(plain),
    cloveTime = done(clove);
  const gitDisk = done(plain, "disk_bytes"),
    cloveDisk = done(clove, "disk_bytes");
  if (!gitTime || !cloveTime || !gitDisk || !cloveDisk) return null;
  function measure(label: string, value: number, max: number) {
    return (
      <td>
        {label}
        <span aria-hidden="true">
          <i style={{ width: `${(100 * value) / max}%` }} />
        </span>
      </td>
    );
  }
  const timeMax = Math.max(gitTime, cloveTime);
  const diskMax = Math.max(gitDisk, cloveDisk);
  return (
    <figure className="comparison">
      <figcaption>Next.js on macOS</figcaption>
      <table>
        <thead>
          <tr>
            <th scope="col">New worktree</th>
            <th scope="col">Ready in</th>
            <th scope="col">Added disk</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Git + setup</th>
            {measure(`${gitTime.toFixed(2)} s`, gitTime, timeMax)}
            {measure(bytes(gitDisk), gitDisk, diskMax)}
          </tr>
          <tr>
            <th scope="row">
              <code>clove new</code>
            </th>
            {measure(`${cloveTime.toFixed(2)} s`, cloveTime, timeMax)}
            {measure(bytes(cloveDisk), cloveDisk, diskMax)}
          </tr>
        </tbody>
      </table>
      <p>Medians with warm package caches, excluding initial setup. Disk usage is approximate.</p>
      <a href="/benchmarks/">Compare all {suite.repos.length} repositories</a>
    </figure>
  );
}

const harnesses = {
  "Claude Code": "claude",
  Codex: "codex",
  OpenCode: "opencode",
  Pi: "pi",
  "T3 Code": "t3-code",
  Antigravity: "agy",
};

function Harness({ name }: { name: keyof typeof harnesses }) {
  const icon = harnesses[name];
  return (
    <span className="harness">
      <img src={`/agents/${icon}.svg`} alt="" width="24" height="24" className={`mark-${icon}`} />
      {name}
    </span>
  );
}

function Agents() {
  const integrations = [
    [
      "Claude Code",
      "Native hooks",
      <>
        Run <code>claude --worktree</code> as usual. Clove prepares a worktree for Claude and one
        for each subagent that requests it.
      </>,
    ],
    [
      "Codex",
      "AGENTS.md",
      <>
        Clove teaches Codex to create worktrees with <code>clove new</code> and check pull requests
        with <code>clove prs --json</code>.
      </>,
    ],
    [
      "OpenCode",
      "Plugin",
      "OpenCode uses Clove as its worktree provider in managed repositories. Agents can create, list and remove worktrees directly.",
    ],
    [
      "Pi",
      "Extension",
      "Pi gets tools to create, list and remove worktrees, plus updates when a pull request needs attention.",
    ],
    [
      "T3 Code",
      "t3.json",
      <>
        On macOS, configure <code>worktreeLayout</code> in <code>t3.json</code>. Clove prepares a
        worktree in the folder T3 Code picks for each thread.
      </>,
    ],
    [
      "Antigravity",
      "Sessions",
      <>
        Nothing to install. Clove reads Antigravity’s sessions, shows each one as a conversation and
        resumes it with <code>agy --conversation</code>.
      </>,
    ],
  ] as const;
  return (
    <section data-reveal className="feature wrap" id="agents">
      <div>
        <div className="feature-tag">
          <LeafMark feature="agent" />
          <code className="feature-cmd">clove agents install</code>
        </div>
        <h2>One worktree per agent.</h2>
        <p>
          Let Claude Code upgrade a dependency while Codex runs the test suite on another branch.
          Each agent can edit files, install packages and build independently.
        </p>
        <p>
          Running two dev servers? Use each worktree’s <code>CLOVE_PORT_OFFSET</code> to give them
          different ports.
        </p>
        <a className="read-more" href="/workflows/#agents">
          Run agents side by side
        </a>
      </div>
      <div className="integrations">
        {integrations.map(([name, type, text], i) => (
          <details
            key={name}
            open={i === 0}
            name="integration"
            style={{ "--order": i } as CSSProperties}
          >
            <summary>
              <BranchLeaf index={i} count={integrations.length} />
              <Harness name={name} />
              <span className="integration-type">{type}</span>
            </summary>
            <p>
              {text}{" "}
              <a
                className="read-more"
                href={`/docs/agents/#${name.toLowerCase().replace(" ", "-")}`}
              >
                Setup details
              </a>
            </p>
          </details>
        ))}
      </div>
    </section>
  );
}

function Suggestions() {
  return (
    <section data-reveal className="feature wrap" id="suggestions">
      <div>
        <div className="feature-tag">
          <LeafMark feature="setup" />
          <code className="feature-cmd">clove suggest</code>
        </div>
        <h2>Your agents already know the setup.</h2>
        <p>
          Clove reads local session history to find installs, builds and code generation steps your
          agents keep repeating.
        </p>
        <p>
          Generate the Prisma client in two worktrees and Clove can suggest it as a setup step. You
          choose what to add. Your logs stay on your machine.
        </p>
        <a className="read-more" href="/docs/suggestions/">
          How Clove finds setup steps
        </a>
      </div>
      <figure className="evidence">
        <figcaption>
          Example <span>3 sessions · 3 worktrees</span>
        </figcaption>
        <strong>Missing Prisma client</strong>
        <ul>
          {[
            ["feat/login", "Claude Code"],
            ["fix/cache", "Codex"],
            ["feat/billing", "Pi"],
          ].map(([branch, agent]) => (
            <li key={branch}>
              <CloneName>{branch}</CloneName>
              <span>{agent} · Tests passed</span>
            </li>
          ))}
        </ul>
        <div className="proposal">
          <SuggestionLabel>Suggested setup step</SuggestionLabel>
          <code>pnpm exec prisma generate</code>
          <details>
            <summary>Review configuration</summary>
            <pre>
              <code>{`[[add_step]]
name = "prisma-generate"
warm = "pnpm exec prisma generate"
setup = "pnpm exec prisma generate"
watch = ["prisma"]`}</code>
            </pre>
          </details>
        </div>
      </figure>
    </section>
  );
}

function Surfaces() {
  const views = [
    ["cli", "CLI", "Command line", "M4 5l7 7-7 7m9-1h7"],
    ["app-repo", "App", "Desktop app", "M3 4h18v12H3zM12 16v4m-5 0h10"],
    ["tui-main", "TUI", "Terminal interface", "M3 4h18v16H3zM3 9h18M10 9v11"],
  ];
  return (
    <section className="tour" id="surfaces">
      <h2>
        From the terminal <em>to the desktop.</em>
      </h2>
      <p>
        Create a worktree in your shell. Track its pull request in the terminal UI or on the map.
      </p>
      <fieldset>
        <legend className="sr-only">Explore Clove by interface</legend>
        {views.map(([id, name, title, icon]) => (
          <label key={id} className="surface-choice" title={title}>
            <input
              type="radio"
              name="screen"
              defaultChecked={id === "app-repo"}
              id={id}
              className="sr-only"
              aria-label={title}
            />
            <svg
              aria-hidden="true"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d={icon} />
            </svg>
            {name}
          </label>
        ))}
        <div className="previews" data-reveal>
          <div className="preview cli-view">
            <label htmlFor="cli" aria-hidden="true">
              <img loading="lazy" src="/shots/cli-new.png" alt="" width="1060" height="570" />
            </label>
            <Casts />
          </div>
          <div className="preview app-view">
            <label className="surface-select" htmlFor="app-repo" aria-hidden="true">
              <span className="sr-only">Show desktop app</span>
            </label>
            <img
              loading="lazy"
              width="1236"
              height="680"
              src="/shots/app-map.png"
              alt="Clove’s desktop map shows four worktrees and the status of each pull request"
            />
            <a className="surface-zoom" href="/shots/app-map.png">
              <span className="sr-only">View the full-size map</span>
            </a>
          </div>
          <div className="preview tui-view">
            <label className="surface-select" htmlFor="tui-main" aria-hidden="true">
              <span className="sr-only">Show terminal UI</span>
            </label>
            <img
              loading="lazy"
              width="2576"
              height="1136"
              src="/shots/tui-main.png"
              alt="The terminal UI shows a failed check on the fix-cache-stampede branch and lists its worktree details"
            />
            <a className="surface-zoom" href="/shots/tui-main.png">
              <span className="sr-only">View the full-size terminal UI</span>
            </a>
          </div>
        </div>
      </fieldset>
      <nav data-reveal className="tasks" aria-label="Featured workflows">
        <a href="/workflows/#review">
          <LeafMark feature="prs" />
          <strong>Pick up a PR</strong>
          <span>Find the session behind a failing PR and continue where it left off.</span>
        </a>
        <a href="/workflows/#fork">
          <LeafMark feature="forks" />
          <strong>Fork uncommitted work</strong>
          <span>
            Try another approach in a new worktree or rewind to a checkpoint. Experimental.
          </span>
        </a>
        <a href="/workflows/#cleanup">
          <LeafMark feature="cleanup" />
          <strong>Clean up after merge</strong>
          <span>
            Enable automatic pruning and restore removed worktrees while they’re in the trash.
          </span>
        </a>
      </nav>
    </section>
  );
}

export function Product() {
  return (
    <main className="product">
      <Surfaces />
      <section className="mechanism" id="golden">
        <div data-reveal className="wrap">
          <div>
            <div className="feature-tag">
              <LeafMark feature="worktrees" />
              <code className="feature-cmd">clove init</code>
            </div>
            <h2>One install. Many worktrees.</h2>
            <p>
              Clove prepares a base image with dependencies, build caches and local files like{" "}
              <code>.env</code>. Each new worktree shares the same disk blocks until it writes to
              them.
            </p>
            <p>
              Clove detects Python, Rust, Go, JavaScript, Java and more. Change a lockfile and Clove
              reruns just the steps that depend on it.
            </p>
            <a href="/docs/internals/">How copy-on-write works</a>
          </div>
          <Comparison />
        </div>
      </section>
      <Agents />
      <Suggestions />
      <section data-reveal className="try-it wrap" id="start">
        <div>
          <h2>Try it on a branch.</h2>
          <p>After installing Clove, run these commands from a Git repository on macOS or Linux.</p>
          <div className="setup-links">
            <a href="/docs/#quick-start">Quick start and requirements</a>
            <a href="/releases/">Releases</a>
          </div>
        </div>
        <dl>
          <dt>
            <Command>clove init</Command>
          </dt>
          <dd>Review the detected setup and prepare the base worktree.</dd>
          <dt>
            <Command>clove new feat/login</Command>
          </dt>
          <dd>Create a separate worktree for the login branch.</dd>
          <dt>
            <Command>clove agents install</Command>
          </dt>
          <dd>
            Optional setup for <Harness name="Claude Code" />, <Harness name="Codex" />,{" "}
            <Harness name="OpenCode" /> and <Harness name="Pi" />.
            <a className="agent-changes" href="/docs/agents/">
              See what changes
            </a>
          </dd>
          <dt>
            <Harness name="T3 Code" /> on macOS
          </dt>
          <dd>
            Set up a worktree per thread in{" "}
            <a href="/docs/agents/#t3-code">
              <code>t3.json</code>
            </a>
            .
          </dd>
        </dl>
      </section>
    </main>
  );
}
