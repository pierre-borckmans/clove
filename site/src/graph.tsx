// The hero: the golden trunk forks four agent lanes and a free spare, each
// on its own curve. Prerendered as the final graph; graph.ts replays the recorded run
// and makes the lanes selectable.
import type { CSSProperties } from "react";
import { CopyCommand, INSTALL, InstallOptions } from "./components";
import { WatchButton } from "./video";
import { LANES, RUN, SKIPPED } from "./visuals";

const GEN = 14;
const TIME = "1.0s";

type Lane = { id: string; branch: string; dir: string; c: string; t: string; free?: boolean };
const ALL: Lane[] = [
  ...LANES,
  { id: "spare", branch: "spare", dir: "spare", c: "var(--rule-2)", t: "var(--muted)", free: true },
];

/* Desktop geometry, in px from the content box's left edge (the trunk is at
   --tx = 56). Lanes sit 90px apart; the furthest one leaves the trunk first,
   so no two curves cross. Each runs the full height of the column. */
const DX = [146, 236, 326, 416, 506];
const D_H = 820;
const departs = (i: number) => 108 + (DX.length - 1 - i) * 30;
const settles = (i: number) => departs(i) + 70;
/* Phone geometry: rows under the golden node, 44px apart. */
const M_TX = 22;
const M_ROW0 = 58;
const M_ROW = 44;

function ForkLines() {
  return (
    <>
      <svg className="fork-svg fork-d" width="560" height={D_H} aria-hidden="true">
        {ALL.map((l, i) => {
          const y = departs(i);
          return (
            <path
              key={l.id}
              data-lane={l.id}
              d={`M56 ${y} C56 ${y + 40}, ${DX[i]} ${y + 30}, ${DX[i]} ${settles(i)} L${DX[i]} ${D_H}`}
              pathLength={1}
              stroke={l.free ? "var(--dim)" : l.c}
              strokeWidth={l.free ? 4 : 6}
              strokeDasharray={l.free ? "0.012 0.012" : undefined}
              style={{ "--i": DX.length - 1 - i } as CSSProperties}
            />
          );
        })}
      </svg>
      <svg className="fork-svg fork-m" width="80" height="290" aria-hidden="true">
        {ALL.map((l, i) => {
          const y = M_ROW0 + i * M_ROW + 22;
          return (
            <path
              key={l.id}
              data-lane={l.id}
              d={`M${M_TX} ${y - 30} Q${M_TX} ${y}, ${M_TX + 26} ${y} L${M_TX + 36} ${y}`}
              pathLength={1}
              stroke={l.free ? "var(--rule-2)" : l.c}
              strokeWidth={l.free ? 3 : 5}
              strokeDasharray={l.free ? "0.06 0.06" : undefined}
            />
          );
        })}
      </svg>
    </>
  );
}

function LaneButton({ l, i }: { l: Lane; i: number }) {
  const style = {
    "--c": l.c,
    "--ct": l.t,
    "--x": `${DX[i]}px`,
    "--top": `${settles(i)}px`,
    "--y": `${M_ROW0 + i * M_ROW}px`,
  } as CSSProperties;
  return (
    <button
      type="button"
      className="lane"
      data-lane-btn={l.id}
      data-free={l.free ? "" : undefined}
      aria-pressed="false"
      aria-label={
        l.free
          ? "spare clone, mounted ahead of time, no agent on it yet: show what it is"
          : `${l.id} on ${l.branch}, ready in ${TIME}: show its recipe`
      }
      style={style}
    >
      <span className="lane-rail" />
      <span className="lane-tip" />
      <span className="lane-label" aria-hidden="true">
        {l.free ? (
          <>
            <span className="ref text-[0.95em]">spare</span> free
          </>
        ) : (
          <>
            <span className="ref text-[0.95em]">{l.id}</span>
            {l.branch} · {TIME}
          </>
        )}
      </span>
    </button>
  );
}

/** Per-lane text, shown for the selected lane by CSS (`data-who`). */
function Who({ pick }: { pick: (l: Lane) => string }) {
  return (
    <>
      <span data-who="">{pick(ALL[0])}</span>
      {ALL.map((l) => (
        <span key={l.id} data-who={l.id}>
          {pick(l)}
        </span>
      ))}
    </>
  );
}

const at = (ms: number) => ({ "--at": `${ms}ms` }) as CSSProperties;

/** What the selected clone ran and what it skipped. The run lines and times
 * are the recorded `clove new` below; the skipped steps are what git
 * worktree add plus setup costs, from the cost section. */
function Recipe() {
  let t = 0;
  const run = RUN.map(([step, time]) => {
    t += Number.parseFloat(time) * 1000;
    return { step, time, at: t };
  });
  const saved = SKIPPED.reduce((s, [, n]) => s + n, 0);
  return (
    <figure className="recipe term" aria-live="polite">
      <figcaption className="term-bar">
        <span className="min-w-0 truncate">
          <span className="text-[var(--on-frame-dim)]">❯ </span>
          clove new <Who pick={(l) => (l.free ? "--spare" : l.branch)} />
        </span>
        <button type="button" data-replay hidden className="replay-btn">
          replay <span data-clock>{TIME}</span>
        </button>
      </figcaption>
      <div className="recipe-body">
        <p className="m-0 mb-1 truncate text-muted">
          ~/src/mono.clove/
          <Who pick={(l) => l.dir} />
        </p>
        <div className="spare-only text-ink-2">
          <p className="m-0">
            A spare is a clone mounted ahead of time, with no agent on it yet. The next{" "}
            <b className="text-ink">clove new</b> takes it and skips the 0.70s mount.
          </p>
          <p className="m-0 mt-2 text-muted">
            Spares are macOS only: on Linux a clone is a btrfs snapshot, with nothing to mount.
          </p>
        </div>
        <div className="run-only">
          {run.map((r) => (
            <div key={r.step} className="row" data-at style={at(r.at)}>
              <span className="text-ok">✓</span>
              <span>{r.step}</span>
              <span>{r.time}</span>
            </div>
          ))}
          <div className="row font-bold text-ok" data-at style={at(1000)}>
            <span>●</span>
            <span>ready</span>
            <span>{TIME}</span>
          </div>
          <div className="row skip-head" data-at style={at(1200)}>
            <span />
            <span>skipped, in the golden image</span>
            <span />
          </div>
          {SKIPPED.map(([step, s], i) => (
            <div key={step} className="row text-ink-2" data-at style={at(1300 + i * 100)}>
              <span className="text-muted">–</span>
              <span>{step}</span>
              <span>−{s}s</span>
            </div>
          ))}
          <div className="row mt-1 font-bold" data-at style={at(1700)}>
            <span>Δ</span>
            <span className="font-normal text-ink-2">vs git worktree add, {saved}s</span>
            <span>−{(saved - 1).toFixed(1)}s</span>
          </div>
        </div>
      </div>
    </figure>
  );
}

export function Hero() {
  return (
    <section className="fork hero" data-fork aria-labelledby="hero-title">
      <figure
        className="fork-graph m-0"
        aria-label={`Golden image, generation ${GEN}, forking four agent worktrees and one spare`}
      >
        <ForkLines />
        <span className="golden-node" />
        <span className="golden-label" aria-hidden="true">
          <b className="text-[1.05rem] text-ink">golden · gen {GEN}</b>
          <span className="block text-[0.82rem] text-muted">deps, codegen, dev shell</span>
        </span>
        {ALL.map((l, i) => (
          <LaneButton key={l.id} l={l} i={i} />
        ))}
      </figure>
      <div className="hero-copy">
        <h1
          id="hero-title"
          className="m-0 max-w-[15ch] text-[2.2rem] leading-[1.03] font-bold tracking-[-0.03em] sm:text-[3rem] lg:text-[clamp(3rem,4.6vw,4.3rem)]"
        >
          Every agent gets its own branch, already set up.
        </h1>
        <p className="mt-4 mb-0 max-w-[34ch] text-[1.1rem] leading-[1.45] text-ink-2 sm:mt-5 sm:text-[1.3rem]">
          Four agents, four worktrees, one golden image. Dependencies, codegen and the dev shell are
          there before the first prompt. Copy‑on‑write, on macOS and Linux.
        </p>
        <div className="mt-5 max-w-[36rem] sm:mt-7">
          <CopyCommand cmd={INSTALL} wrap />
        </div>
        <a
          href="/benchmarks/"
          className="group mt-4 block max-w-[36rem] font-mono text-ink no-underline sm:mt-5"
        >
          <span className="block text-[1.05rem] font-bold text-ok sm:text-[1.2rem]">
            Δ −71.0s · −3.1 GB
          </span>
          <span className="block text-[0.85rem] leading-[1.5] text-ink-2">
            per worktree, vs git worktree add plus setup on a 36k-file monorepo.{" "}
            <span className="text-link underline decoration-[color-mix(in_srgb,var(--link)_40%,transparent)] group-hover:decoration-current">
              benchmarks →
            </span>
          </span>
        </a>
        <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
          <WatchButton />
        </div>
        <div className="mt-3 max-w-[36rem]">
          <InstallOptions />
        </div>
      </div>
      <Recipe />
    </section>
  );
}
