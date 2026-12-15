import { byOs, bytes, done, suite } from "./bench/data";
import { Casts } from "./casts";
import { REPO } from "./components";
import { GithubIcon } from "./icons";
import { LeafMark } from "./Leaves";
import { CloneName, Mark, SuggestionLabel } from "./visuals";

export function Nav({ current }: { current?: "workflows" | "docs" | "benchmarks" | "releases" }) {
  return (
    <nav className="topline wrap" aria-label="Main">
      <a className="wordmark" href="/">
        <Mark size={39} />
        clove
      </a>
      <a href="/workflows/" aria-current={current === "workflows" ? "page" : undefined}>
        Workflows
      </a>
      <a href="/benchmarks/" aria-current={current === "benchmarks" ? "page" : undefined}>
        Benchmarks
      </a>
      <a href="/releases/" aria-current={current === "releases" ? "page" : undefined}>
        Releases
      </a>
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

function Agents() {
  const integrations = [
    [
      "Claude Code",
      "Native hooks",
      "Run claude --worktree as usual. Clove prepares that worktree and any worktrees Claude creates for subagents.",
    ],
    [
      "Codex",
      "AGENTS.md",
      "Clove adds instructions for Codex to create worktrees with clove new and check PRs with clove prs --json.",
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
  ];
  return (
    <section className="feature wrap" id="agents">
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
          <details key={name} open={i === 0} name="integration">
            <summary>
              {name}
              <span>{type}</span>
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
    <section className="feature wrap" id="suggestions">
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
  return (
    <section className="tour wrap" id="surfaces">
      <div className="feature-tag">
        <LeafMark feature="prs" />
        <code className="feature-cmd">clove prs</code>
      </div>
      <h2>Which branch needs you?</h2>
      <p>
        Spot failing checks, review requests and merge conflicts. Resume the agent session behind
        each pull request.
      </p>
      <fieldset>
        <legend className="sr-only">Explore Clove by interface</legend>
        <input type="radio" name="screen" defaultChecked id="app-repo" className="sr-only" />
        <label htmlFor="app-repo">Desktop app</label>
        <input type="radio" name="screen" id="tui-main" className="sr-only" />
        <label htmlFor="tui-main">Terminal UI</label>
        <input type="radio" name="screen" id="cli" className="sr-only" />
        <label htmlFor="cli">Command line</label>
        <div className="previews">
          <a href="/shots/app-repo.png">
            <img
              loading="lazy"
              width="2880"
              height="1800"
              src="/shots/app-repo.png"
              alt="The Clove desktop app with branches grouped by task, pull request status and disk usage"
            />
          </a>
          <a href="/shots/tui-main.png">
            <img
              loading="lazy"
              width="2576"
              height="1136"
              src="/shots/tui-main.png"
              alt="The terminal UI shows a failed check on the fix-cache-stampede branch and lists its worktree details"
            />
          </a>
          <Casts />
        </div>
      </fieldset>
      <nav className="tasks" aria-label="Featured workflows">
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
    <main>
      <section className="mechanism" id="golden">
        <div className="wrap">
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
      <Surfaces />
      <section className="try-it wrap" id="start">
        <div>
          <h2>Try it on a branch.</h2>
          <p>After installing Clove, run these commands from a Git repository on macOS or Linux.</p>
          <a href="/releases/">Releases</a>
          <a href="/docs/#quick-start">Quick start and requirements</a>
        </div>
        <dl>
          <dt>
            <code>clove init</code>
          </dt>
          <dd>Review the detected setup and prepare the base worktree.</dd>
          <dt>
            <code>clove new feat/login</code>
          </dt>
          <dd>Create a separate worktree for the login branch.</dd>
          <dt>
            <code>clove agents install</code>
          </dt>
          <dd>
            Optionally teach Claude Code, Codex, OpenCode and Pi to use Clove.{" "}
            <a href="/docs/agents/">See what changes</a>
          </dd>
        </dl>
      </section>
    </main>
  );
}
