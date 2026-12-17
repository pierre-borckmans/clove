import { Command } from "./components";
import { Footer, Nav } from "./Product";
import { ReferenceHead } from "./ReferenceHead";
import { SectionNav } from "./SectionNav";

const chapters = [
  ["agents", "Parallel agents"],
  ["review", "PRs and conflicts"],
  ["fork", "Checkpoints and forks"],
  ["cleanup", "Cleanup and restore"],
  ["disk", "Disk usage"],
  ["setup", "Repo setup"],
  ["machines", "Remote machines"],
];

function Shot({ id, alt }: { id: string; alt: string }) {
  const [width, height] =
    id === "app-sessions" ? [2880, 1800] : id === "tui-conflict" ? [2072, 1136] : [2360, 1320];
  const url = `/shots/${id}.png`;
  return (
    <a className="workflow-shot" href={url}>
      <img width={width} height={height} loading="lazy" src={url} alt={alt} />
    </a>
  );
}

export function Workflows() {
  return (
    <div className="home reference walkthrough">
      <Nav current="workflows" />
      <main className="workflows wrap">
        <ReferenceHead
          title={
            <>
              Clove <em>workflows</em>
            </>
          }
        >
          Run agents in parallel, review their changes and clean up after a merge. Start in a
          repository you’ve <a href="/docs/#quick-start">set up with Clove</a>.
        </ReferenceHead>
        <div className="chapter-layout">
          <SectionNav title="Workflows" links={chapters} />
          <div>
            <section id="agents">
              <h2>Give each agent its own branch</h2>
              <p>
                Start these commands in separate terminals. Each agent gets a regular Git worktree,
                so one can change dependencies while the other runs tests.
              </p>
              <Command>clove new feat/login -x claude</Command>
              <Command>clove new fix/cache -x codex</Command>
              <p>
                Run <code>clove sessions</code> to find a conversation later. Clove reads local logs
                from Claude Code, Codex, Pi and Antigravity.
              </p>
              <Shot
                id="app-sessions"
                alt="A worktree’s Claude Code and Codex sessions, with a live conversation open"
              />
              <details>
                <summary>Run two dev servers without a port conflict</summary>
                <p>
                  Use the worktree’s <code>CLOVE_PORT_OFFSET</code> when you choose a port. For
                  example, with <a href="/docs/commands/#shell-integration">shell integration</a>{" "}
                  enabled, run this inside each Vite project.
                </p>
                <Command>pnpm dev --port $((5173 + CLOVE_PORT_OFFSET))</Command>
                <p>
                  <code>clove ps</code> shows the process and port in each worktree.{" "}
                  <a href="/docs/configuration/#clone-identity-and-teardown">
                    Configure ports and teardown
                  </a>
                </p>
              </details>
              <p>
                Run <code>clove agents install</code> to{" "}
                <a href="/docs/agents/">connect Claude Code, Codex, OpenCode or Pi</a>. Learn how to{" "}
                <a href="/docs/commands/#agent-sessions">resume a session</a> in its worktree.
              </p>
            </section>
            <section id="review">
              <h2>Find the agent behind a failing PR</h2>
              <p>
                Run <code>clove prs</code> to see failed checks, unresolved threads, requested
                changes and merge conflicts alongside the associated session. Claude Code and Pi can
                receive updates through hooks. Codex and OpenCode use <code>clove prs --json</code>.
              </p>
              <p>
                To bring a branch up to date, run <code>clove update feat-login</code>. If the
                rebase stops, resolve the conflict yourself or ask a coding agent to work through it
                in that worktree.
              </p>
              <Shot
                id="tui-conflict"
                alt="The terminal UI offering to resolve a rebase conflict in two files with Claude"
              />
              <p>
                <a href="/docs/commands/#prs-that-need-attention">PR notifications</a> and{" "}
                <a href="/docs/commands/#updating-a-clone">update settings</a>
              </p>
            </section>
            <section id="fork">
              <h2>Try two approaches before you commit</h2>
              <p>
                Save a checkpoint of your login work, then fork the current state into two
                worktrees. Both start with your uncommitted changes, ignored files and Git index.
              </p>
              <Command>clove checkpoint feat-login before-refactor</Command>
              <Command>clove fork feat-login login-passkey login-link</Command>
              <p>
                To put the original back, run <code>clove rewind feat-login before-refactor</code>.
                By default Clove keeps the state it replaces as <code>before-rewind</code>.
              </p>
              <p>
                Checkpoints and forks are experimental.{" "}
                <a href="/docs/design/checkpoints/">Read the rules and known limits</a> or{" "}
                <a href="/explore/#forks-rewind">watch a rewind</a>.
              </p>
            </section>
            <section id="cleanup">
              <h2>Clean up after a merge</h2>
              <p>
                <code>clove prune</code> checks GitHub for merged pull requests, including squash
                merges. It leaves worktrees with local edits or newer commits for you to review.
                Automatic cleanup is opt-in.
              </p>
              <p>
                Old branches and worktrees outside your clones are judged on content instead: is
                their change already in the base? <code>clove prune --branches</code> lists only
                those, grades each one exact, likely or empty, and deletes only what you pick.{" "}
                <a href="/docs/design/branch-cleanup/">See how the check works</a>.
              </p>
              <Shot
                id="app-trash"
                alt="Clove’s trash lists two removed worktrees, why they were removed and how long they can be restored"
              />
              <p>
                Use <code>clove log</code> to find a removed worktree and{" "}
                <code>clove restore feat-login</code> to recover it while it’s in the trash. Clove
                keeps entries for a day by default. Low disk space can shorten that window.
              </p>
              <a href="/docs/cleanup/">Configure cleanup and retention</a>
            </section>
            <section id="disk">
              <h2>See what you’d actually free</h2>
              <p>
                Adding up folder sizes counts the same data many times. In this example, 293 GB of
                files occupy 35 GB. The Disk view and <code>clove du</code> separate shared data
                from the space each worktree uses on its own.
              </p>
              <Shot
                id="disk-usage"
                alt="Disk usage treemap breaking down 35 GB across the golden image and individual worktrees"
              />
              <p>
                <a href="/docs/disk-usage/">How Clove measures disk usage on macOS and Linux</a>
              </p>
            </section>
            <section id="setup">
              <h2>Turn repeated fixes into setup steps</h2>
              <p>
                If agents keep generating a Prisma client or building a workspace package by hand,
                run <code>clove suggest</code>. It finds repeated fixes in local session logs and
                shows the commands and errors behind each suggestion.
              </p>
              <Command>clove config</Command>
              <Command>clove suggest</Command>
              <p>
                Review the detected tools with <code>clove config</code>. Share custom steps in{" "}
                <code>.clove.toml</code>. Run <code>clove service install</code> to keep the
                prepared worktree up to date after fetches without touching existing clones.
              </p>
              <p>
                <a href="/docs/configuration/">Toolchain detection</a>,{" "}
                <a href="/docs/suggestions/">setup suggestions</a> and{" "}
                <a href="/docs/freshness/">background refresh</a>
              </p>
            </section>
            <section id="machines">
              <h2>Keep the worktrees on another machine</h2>
              <p>
                Use the desktop app on your laptop while a Linux box or another Mac holds the repo.
                Add the SSH destination once and switch machines from the sidebar, the terminal UI
                or the command line.
              </p>
              <Shot
                id="app-machines"
                alt="Editing the SSH destination of a remote Linux machine in Clove"
              />
              <p>
                With a machine named <code>lab</code>, run <code>clove on lab ls</code> to list its
                worktrees or <code>clove on lab</code> to open its terminal UI.
              </p>
              <a href="/docs/machines/">Set up a remote machine</a>
            </section>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
