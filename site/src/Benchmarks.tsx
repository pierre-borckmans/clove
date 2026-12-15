// /benchmarks/: the suite (scripts/bench, bench-suite.json), then bench_new per
// release (bench-history.json). See docs/benchmarks.md.
//
// The macOS/Linux switch is two radios at the top of <main>; CSS shows the
// blocks for the checked one (`data-os`). No JavaScript, so it prerenders.
import type { ReactNode } from "react";
import { DotPlot, delay, diskAxis, Legend, Marker, OsSwitch, timeAxis } from "./bench/charts";
import {
  byOs,
  bytes,
  CROSS_CHECK,
  cloveVersion,
  defaultOs,
  done,
  hostOf,
  machineById,
  machineLine,
  OS_LABEL,
  OSES,
  type Os,
  runOn,
  STYLE,
  type Summary,
  seconds,
  suite,
  summarize,
  times,
  tools,
  versionOf,
} from "./bench/data";
import { Releases, releasePlatforms } from "./bench/releases";
import { RepoCards } from "./bench/repos";
import { Mark } from "./brand-icons";
import { REPO } from "./components";
import { Footer, Nav } from "./Product";

const code = (s: string) => <code className="font-mono text-[0.88em] text-ink">{s}</code>;

const TIME_IDS = ["git-worktree", "worktrunk", "gtr", "wtp", "rift", "clove-spare", "clove"];
const DISK_IDS = ["git-worktree", "worktrunk", "gtr", "wtp", "rift", "clove"];
const idsFor = (os: Os, ids: string[]) =>
  ids.filter((id) => byOs[os].some((r) => r.cells[id].kind !== "unsupported"));

function values(metric: "ready_s" | "disk_bytes", ids: string[]) {
  const out: number[] = [];
  for (const os of OSES)
    for (const run of byOs[os])
      for (const id of ids) {
        const c = run.cells[id];
        const v = c.kind === "ok" ? c.r[metric]?.median : undefined;
        if (v !== undefined) out.push(v);
      }
  return out;
}

/* ---------------------------------------------------------------- hero */

function HeroStats({ os, s }: { os: Os; s: Summary }) {
  const machines = [...new Set(byOs[os].map((r) => r.machine).filter((m) => m !== null))];
  const host = hostOf(machines);
  const pending = byOs[os]
    .filter((r) => done(r.cells.clove) === null || done(r.cells["git-worktree"]) === null)
    .map((r) => r.repo.id);
  return (
    <div data-os={os}>
      {s.repos ? (
        <dl className="bench-numbers">
          <div>
            <dt>Faster than Git + setup</dt>
            <dd>
              <strong>{s.vsWorktree ? times(s.vsWorktree) : "–"}</strong>
              <small>
                Median across {s.repos} repositories
                {s.vsWorktreeSpare ? `, or ${times(s.vsWorktreeSpare)} with a spare` : ""}
              </small>
            </dd>
          </div>
          <div>
            <dt>Faster than the best alternative</dt>
            <dd>
              <strong>{s.vsBest ? times(s.vsBest) : "–"}</strong>
              <small>Median speedup over the fastest other tool on each repo</small>
            </dd>
          </div>
          <div>
            <dt>New disk per worktree</dt>
            <dd>
              <strong>{s.diskClove !== null ? bytes(s.diskClove) : "–"}</strong>
              <small>
                Median across {s.diskRepos} repos vs{" "}
                {s.diskWorktree !== null ? bytes(s.diskWorktree) : "–"} for Git + setup
              </small>
            </dd>
          </div>
          <div>
            <dt>Repos where Clove was fastest</dt>
            <dd>
              <strong>
                {s.cloveFastest} <span>of {s.compared}</span>
              </strong>
              <small>
                {s.even.length ? `Within 5% on ${s.even.join(", ")}. ` : ""}
                {s.slower.length ? `Slower on ${s.slower.join(", ")}.` : ""}
                {!s.slower.length && !s.even.length ? "Fastest on every completed repo" : ""}
              </small>
            </dd>
          </div>
        </dl>
      ) : (
        <p>No {OS_LABEL[os]} results yet.</p>
      )}
      <div className="run-notes">
        <details>
          <summary>Test environment</summary>
          <p>
            {machines.map((m) => machineLine(m)).join(". ")}
            {host ? ` on one ${host}` : ""}. Clove {cloveVersion()} ran without a spare unless
            indicated.
          </p>
        </details>
        {pending.length > 0 && (
          <p>
            Incomplete on {OS_LABEL[os]} — {pending.join(", ")}.
          </p>
        )}
      </div>
    </div>
  );
}
function Section({
  id,
  title,
  copy,
  aside,
  children,
}: {
  id: string;
  title: string;
  copy: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} className="report-section">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
        <div className="min-w-0 max-w-[44rem]">
          <h2 className="m-0 text-[1.9rem] leading-[1.1] font-semibold tracking-[-0.04em] sm:text-[2.5rem]">
            {title}
          </h2>
          <div className="mt-4 text-[1.02rem] leading-[1.6] text-ink-2">{copy}</div>
        </div>
        {aside}
      </div>
      <div className="mt-8">{children}</div>
    </section>
  );
}

function PlotCard({
  metric,
  title,
  ids,
}: {
  metric: "ready_s" | "disk_bytes";
  title: string;
  ids: string[];
}) {
  const v = values(metric, ids);
  const axis = metric === "ready_s" ? timeAxis(v) : diskAxis(v);
  return (
    <figure data-reveal className="glass m-0 min-w-0 px-4 py-5 sm:px-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <figcaption className="font-mono text-[0.78rem] text-ink">{title}</figcaption>
        {OSES.map((os) => (
          <div key={os} data-os={os}>
            <Legend ids={idsFor(os, ids)} />
          </div>
        ))}
      </div>
      {OSES.map((os) => (
        <DotPlot
          key={os}
          os={os}
          runs={byOs[os]}
          metric={metric}
          axis={axis}
          ids={idsFor(os, ids)}
        />
      ))}
    </figure>
  );
}

/* ---------------------------------------------------------------- contenders */

const ABOUT: Record<string, ReactNode> = {
  "git-worktree": (
    <>
      {code("git worktree add -b")}, copy the env files, run the setup script. What you'd do by
      hand. The baseline.
    </>
  ),
  clove: (
    <>
      {code("clove new")} clones a golden image that {code("clove init")} built once, with
      dependencies and build outputs in it. Setup steps whose inputs didn't change are skipped.
    </>
  ),
  "clove-spare": (
    <>
      The same, with a clone already mounted before the run, untimed. macOS only: on Linux a clone
      is a btrfs snapshot, with nothing to mount.
    </>
  ),
  worktrunk: (
    <>
      {code("wt switch --create")} with two blocking hooks: one reflinks every ignored file from the
      main checkout, the other runs the setup script.
    </>
  ),
  gtr: (
    <>
      {code("git gtr new")}, set to copy the env files and the dependency folders from the main
      checkout, then run the setup script as its post-create hook.
    </>
  ),
  wtp: (
    <>
      {code("wtp add -b")} with post-create hooks that copy the env files and run the setup script.
      It copies byte by byte, so dependency folders aren't copied.
    </>
  ),
  rift: (
    <>
      {code("rift create --copy-all")} makes a copy-on-write copy of the whole warm checkout. Then{" "}
      {code("git switch -c")} and the setup script. It needs reflinks: btrfs or XFS on Linux.
    </>
  ),
};

function Contenders() {
  return (
    <ul className="m-0 grid list-none gap-3 p-0 md:grid-cols-2">
      {tools.map((t, i) => {
        const s = STYLE[t.id];
        const v = versionOf(t);
        return (
          <li
            key={t.id}
            data-reveal
            style={delay((i % 2) * 70)}
            className={`glass min-w-0 px-5 py-4 ${t.id === "clove" ? "glow-green" : ""}`}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <a
                href={t.url}
                className="inline-flex items-center gap-2 font-mono text-[0.9rem] text-ink no-underline hover:text-bottle"
              >
                <MarkerFor id={t.id} />
                {t.label}
              </a>
              {v && <span className="font-mono text-[0.66rem] text-dim">{v}</span>}
            </div>
            <p className="mt-2 mb-0 text-[0.92rem] leading-[1.5] text-ink-2">{ABOUT[t.id]}</p>
            <span className="sr-only">{s.short}</span>
          </li>
        );
      })}
    </ul>
  );
}

function MarkerFor({ id }: { id: string }) {
  const s = STYLE[id];
  return <Marker shape={s.shape} color={s.color} size={12} />;
}

/* ---------------------------------------------------------------- cross-check */

function CrossCheck() {
  if (!CROSS_CHECK.length) return null;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {CROSS_CHECK.map((mid, k) => {
        const m = machineById.get(mid);
        if (!m) return null;
        const os = m.os as Os;
        const rows = suite.repos
          .map((repo) => ({
            ci: runOn(repo, mid),
            vm: byOs[os]?.find((r) => r.repo.id === repo.id),
          }))
          .filter(
            ({ ci }) => ci.cells.clove.kind === "ok" && ci.cells["git-worktree"].kind === "ok",
          );
        return (
          <div key={mid} data-reveal style={delay(k * 80)} className="glass min-w-0 px-5 py-5">
            <p className="m-0 flex items-center gap-2 font-mono text-[0.8rem] text-ink">
              <Mark name={os} size={14} />
              {m.runner}
            </p>
            <p className="mt-1 mb-0 font-mono text-[0.64rem] leading-[1.6] text-dim">
              {m.cpu}, {m.cpus} CPUs, {m.mem_gb} GB, {m.fs}
            </p>
            <table className="mt-4 w-full border-collapse font-mono text-[0.72rem]">
              <thead>
                <tr className="text-left text-[0.62rem] text-dim">
                  <th className="pb-1.5 font-normal">repo</th>
                  <th className="pb-1.5 text-right font-normal">worktree</th>
                  <th className="pb-1.5 text-right font-normal">clove</th>
                  <th className="pb-1.5 text-right font-normal">here</th>
                  <th className="pb-1.5 text-right font-normal">on the VM</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ ci, vm }) => {
                  const g = ci.cells["git-worktree"];
                  const c = ci.cells.clove;
                  if (g.kind !== "ok" || c.kind !== "ok" || !g.r.ready_s || !c.r.ready_s)
                    return null;
                  const vmG = vm ? done(vm.cells["git-worktree"]) : null;
                  const vmC = vm ? done(vm.cells.clove) : null;
                  const partial = g.partial || c.partial;
                  return (
                    <tr key={ci.repo.id} className="border-t border-rule">
                      <td className="py-1.5 text-ink-2">
                        {ci.repo.id}
                        {partial && <span className="text-dim"> *</span>}
                      </td>
                      <td className="py-1.5 text-right text-muted">
                        {seconds(g.r.ready_s.median)}
                      </td>
                      <td className="py-1.5 text-right text-bottle">
                        {seconds(c.r.ready_s.median)}
                      </td>
                      <td className="py-1.5 text-right text-ink">
                        {times(g.r.ready_s.median / c.r.ready_s.median)}
                      </td>
                      <td className="py-1.5 text-right text-muted">
                        {vmG !== null && vmC !== null ? times(vmG / vmC) : "-"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {rows.some(({ ci }) =>
              Object.values(ci.cells).some((c) => c.kind === "ok" && c.partial),
            ) && (
              <p className="mt-3 mb-0 font-mono text-[0.62rem] leading-[1.6] text-dim">
                * stopped at GitHub's 6 hour job limit, before every run was done: gtr took over an
                hour per worktree there.
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

/* ---------------------------------------------------------------- page */

function Item({ children }: { children: ReactNode }) {
  return <li className="border-l-2 border-bottle/30 pl-4">{children}</li>;
}

export function Benchmarks() {
  const first = defaultOs();
  const summaries = { macos: summarize("macos"), linux: summarize("linux") };
  const generated = suite.generated_at.slice(0, 10);
  return (
    <div className="home report">
      <Nav current="benchmarks" />
      <div className="bench">
        {OSES.map((os) => (
          <input
            key={os}
            className="os-radio"
            type="radio"
            name="bench-os"
            id={`os-${os}`}
            defaultChecked={os === first}
            aria-label={OS_LABEL[os]}
          />
        ))}
        <header className="report-head">
          <div className="report-title">
            <h1>Worktree benchmarks</h1>
            <OsSwitch />
          </div>
          <p>
            How long until you can run the code? We compared Clove, Git and four other tools on{" "}
            {suite.repos.length} repositories, including dependency installs, code generation and
            builds.
          </p>
          {OSES.map((os) => (
            <HeroStats key={os} os={os} s={summaries[os]} />
          ))}
        </header>
        <nav className="report-nav" aria-label="Benchmark sections">
          {[
            ["time", "Setup time"],
            ["disk", "Disk space"],
            ["repos", "Repositories"],
            ["contenders", "Tools"],
            ["ci", "GitHub Actions"],
            ["releases", "Releases"],
            ["method", "Method"],
          ].map(([id, label]) => (
            <a key={id} href={`#${id}`} data-toc={id}>
              {label}
            </a>
          ))}
        </nav>
        <main>
          <Section
            id="time"
            title="Time to a usable worktree"
            copy={
              <>
                Each mark shows one tool’s median time with warm package caches. Further left is
                faster. The time axis uses a logarithmic scale. Select a repository for its full
                results.
              </>
            }
            aside={<OsSwitch />}
          >
            <PlotCard metric="ready_s" title="Median time" ids={TIME_IDS} />
          </Section>
          <Section
            id="disk"
            title="New disk per worktree"
            copy={
              <>
                How much free space the volume lost once the worktree was ready. Copies that share
                blocks with the main checkout cost almost nothing. Other processes write to the same
                disk, so anything under 20 MB is noise.
              </>
            }
            aside={<OsSwitch />}
          >
            <PlotCard metric="disk_bytes" title="Median disk usage" ids={DISK_IDS} />
          </Section>
          <Section
            id="repos"
            title="Results by repository"
            copy={
              <>
                The bar shows the median and the thin line spans the middle half of the runs. Expand
                a repository’s setup to see which commands ran.
              </>
            }
            aside={<OsSwitch />}
          >
            <RepoCards repos={suite.repos} />
          </Section>
          <Section
            id="contenders"
            title="What each tool does"
            copy={
              <>
                Every tool runs the same setup script, set up the way its docs recommend. The full
                configs are in each result file.
              </>
            }
          >
            <Contenders />
          </Section>
          <Section
            id="ci"
            title="On GitHub's runners"
            copy={
              <>
                The same suite on GitHub Actions, on fewer repos. These runners are small shared
                VMs, slower and noisier than the VMs above. The last column is the same speed-up
                measured on the VM, for comparison.
              </>
            }
          >
            <CrossCheck />
          </Section>
          <Section
            id="releases"
            aside={releasePlatforms.length > 1 ? <OsSwitch /> : null}
            title={
              releasePlatforms.length === 1
                ? `Release history on ${OS_LABEL[releasePlatforms[0]]}`
                : "Performance across releases"
            }
            copy="We run each release’s CLI on the same synthetic monorepo with 36,000 tracked files, 100,000 ignored files and a uv project. Expand the smaller repo below for comparison."
          >
            <Releases />
          </Section>
          <Section
            id="method"
            title="How it was measured"
            copy={
              <>
                For the complete setup and rerun instructions, see{" "}
                <a className="text-bottle" href="/docs/benchmarks/">
                  the benchmark guide
                </a>
                .
              </>
            }
          >
            <ul className="m-0 grid max-w-[46rem] list-none gap-4 p-0 text-[0.98rem] leading-[1.55] text-ink-2">
              <Item>
                We time worktree creation, copying local files, installing dependencies and the code
                generation and builds each repository requires. A run counts only if it passes the
                final check. The timer excludes starting services and databases.
              </Item>
              <Item>
                Every contender runs the same setup script. Package caches are warmed first, so
                downloads aren't timed.
              </Item>
              <Item>
                One warm-up, then up to seven timed runs per tool. The order rotates each round, so
                machine noise spreads over every tool.
              </Item>
              <Item>
                Each repository lists the one-time cost of {code("clove init")} separately. The
                charts measure subsequent worktrees.
              </Item>
              <Item>We ran the virtual machines on one Mac. Absolute times vary by hardware.</Item>
            </ul>
            <p className="mt-8 font-mono text-[0.7rem] leading-[1.8] text-dim">
              data {generated}:{" "}
              <a
                className="text-muted hover:text-ink"
                href={`${REPO}/blob/main/site/src/data/bench-suite.json`}
              >
                bench-suite.json
              </a>{" "}
              · harness:{" "}
              <a className="text-muted hover:text-ink" href={`${REPO}/tree/main/scripts/bench`}>
                scripts/bench
              </a>{" "}
              · raw results:{" "}
              <a
                className="text-muted hover:text-ink"
                href={`${REPO}/tree/main/scripts/bench/results`}
              >
                scripts/bench/results
              </a>
            </p>
          </Section>
        </main>
      </div>
      <Footer />
    </div>
  );
}
