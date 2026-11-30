// The landing page's visuals, as static HTML and SVG drawn from graph parts:
// rails, commit dots and boxed refs. Animation comes from CSS once an element
// is marked `.in` (see enhance.ts); without JS they show final.
import type { CSSProperties, ReactNode } from "react";

const d = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;

/** One colour per agent lane, the same everywhere on the page. `c` draws the
 * lane, `t` sets text in it. */
export const LANES = [
  { id: "claude", branch: "feat/login", dir: "feat-login", c: "var(--red)", t: "var(--red-t)" },
  { id: "codex", branch: "fix/race", dir: "fix-race", c: "var(--blue)", t: "var(--blue)" },
  { id: "cursor", branch: "agent/docs", dir: "agent-docs", c: "var(--amber)", t: "var(--amber-t)" },
  { id: "pi", branch: "agent/parser", dir: "agent-parser", c: "var(--violet)", t: "var(--violet)" },
] as const;
const lane = (id: string) => LANES.find((l) => l.id === id) ?? LANES[0];

export function Mark({ size = 40 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      aria-hidden="true"
      style={{ overflow: "visible" }}
    >
      <path
        d="M73.04 29.26 A31 31 0 1 0 73.04 70.74"
        fill="none"
        stroke="var(--ink)"
        strokeWidth={19}
        strokeLinecap="round"
      />
      <g transform="translate(53 51) rotate(16) scale(0.33) translate(-50 -49)">
        <path
          d="M50 8 C62 28 74 52 70 76 C68 90 32 90 30 76 C26 52 38 28 50 8Z"
          fill="var(--red)"
        />
      </g>
    </svg>
  );
}

/** An agent's tag on its lane: a boxed ref in the lane's colour. */
export function AgentTag({ id, className = "" }: { id: string; className?: string }) {
  const l = lane(id);
  return (
    <span className={`ref text-[0.78em] font-semibold ${className}`} style={{ color: l.t }}>
      {id}
    </span>
  );
}

/** A terminal: an ink bar with its title, real output on the sheet below.
 * With `wrap`, long lines wrap on a phone instead of scrolling sideways. */
export function Term({
  title,
  children,
  className = "",
  style,
  wrap = false,
}: {
  title: ReactNode;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  wrap?: boolean;
}) {
  return (
    <figure className={`term m-0 ${className}`} style={style}>
      <figcaption className="term-bar">
        <span className="truncate">{title}</span>
      </figcaption>
      <div
        className={`overflow-x-auto overflow-y-hidden px-4 py-3.5 font-mono text-[0.8rem] leading-[1.75] whitespace-pre sm:px-5 sm:text-[0.86rem] ${wrap ? "max-sm:whitespace-pre-wrap max-sm:[overflow-wrap:anywhere]" : ""}`}
      >
        {children}
      </div>
    </figure>
  );
}

/** A terminal line that lands after `at` ms once its section is in view. */
export function L({ at = 0, c, children }: { at?: number; c?: string; children: ReactNode }) {
  return (
    <div data-reveal style={{ ...d(at), color: c }}>
      {children}
    </div>
  );
}

export function Prompt({ cmd, args }: { cmd: string; args?: string }) {
  return (
    <>
      <span className="text-muted">❯ </span>
      <span className="font-bold text-ink">{cmd}</span>
      {args && <span className="text-ink-2"> {args}</span>}
    </>
  );
}

/* ---------------------------------------------------------------- clash */

/** Four lanes, one checkout: every agent's branch runs into the same HEAD. */
export function Clash() {
  const side = (ids: string[], right: boolean) => (
    <div className="grid gap-4">
      {ids.map((id, i) => {
        const l = lane(id);
        return (
          <div
            key={id}
            data-reveal
            style={d(100 + i * 90)}
            className={`flex items-center gap-3 font-mono text-[0.95rem] ${right ? "md:flex-row-reverse" : ""}`}
          >
            <span className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ background: l.c }} />
            <span className="whitespace-nowrap">
              <AgentTag id={id} /> wants {l.branch}
            </span>
            <span className="hidden h-[5px] flex-1 md:block" style={{ background: l.c }} />
          </div>
        );
      })}
    </div>
  );
  return (
    <div className="clash grid items-center gap-5 md:grid-cols-[1fr_1.3fr_1fr] md:gap-0">
      {side(["claude", "cursor"], false)}
      <div className="core rounded-[4px] border-2 border-ink bg-sheet px-5 py-5 font-mono sm:px-6">
        <div className="text-[0.85rem] text-muted">~/src/mono · the only checkout</div>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-[1.4rem]">
          <span className="ref ref-fill text-[0.75em]">HEAD</span>
          <span className="text-muted">→</span>
          <span className="ref text-[0.75em] font-semibold" style={{ color: "var(--blue)" }}>
            fix/race
          </span>
        </div>
        <div className="mt-3 text-[0.85rem] leading-[1.8]">
          <L at={600} c="var(--ink-2)">
            codex ❯ git checkout fix/race
          </L>
          <L at={1100} c="var(--red-t)">
            ✗ claude's login fix, now on codex's fix/race
          </L>
        </div>
      </div>
      {side(["codex", "pi"], true)}
    </div>
  );
}

/* ---------------------------------------------------------------- worktrees */

/** git's answer: one worktree per branch, each in its own folder. */
export function Worktrees() {
  const trees: [string, string, string][] = [
    ["~/src/mono", "main", "you"],
    ["~/src/feat-login", "feat/login", "claude"],
    ["~/src/fix-race", "fix/race", "codex"],
    ["~/src/agent-parser", "agent/parser", "pi"],
  ];
  return (
    <div className="grid items-center gap-8 lg:grid-cols-[1.2fr_1fr]">
      <div className="grid gap-5">
        <p className="m-0 text-[1.5rem] leading-[1.3] font-medium">
          <span className="font-mono text-[0.85rem] text-muted">you: </span>
          "Duh. I'm not a caveman."
        </p>
        <Term title="~/src/mono" wrap>
          <L at={200}>
            <Prompt cmd="git" args="worktree add ../feat-login -b feat/login" />
          </L>
          <L at={500} c="var(--ink-2)">
            Preparing worktree (new branch 'feat/login')
          </L>
          <L at={650} c="var(--ink-2)">
            HEAD is now at c9483ee feat(api): rate limits per team
          </L>
          <L at={900} c="var(--ok)">
            ✓ ready in 0.9s
          </L>
        </Term>
      </div>
      <ul className="m-0 grid list-none p-0">
        {trees.map(([dir, branch, who], i) => {
          const c = who === "you" ? "var(--ink)" : lane(who).c;
          return (
            <li
              key={dir}
              data-reveal
              style={d(300 + i * 140)}
              className="flex items-center gap-4 border-b border-rule py-3 font-mono first:border-t"
            >
              <span className="h-4 w-4 shrink-0 rounded-full" style={{ background: c }} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[0.95rem]">{dir}</div>
                <div className="text-[0.8rem] text-muted">{branch}</div>
              </div>
              {who === "you" ? (
                <span className="ref text-[0.75rem] text-ink">you</span>
              ) : (
                <AgentTag id={who} />
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ---------------------------------------------------------------- empty */

export function Empty() {
  const missing: [string, string][] = [
    ["dependencies", "node_modules · .venv · target/"],
    ["dev shell", "nix · mise · direnv"],
    ["local files", ".env · certs · local config"],
  ];
  return (
    <div className="grid items-center gap-8 lg:grid-cols-[1.5fr_1fr]">
      <Term title="~/src/feat-login" wrap>
        <L>
          <Prompt cmd="make" args="dev" />
        </L>
        <L at={300} c="var(--red-t)">
          sh: next: command not found
        </L>
        <L at={450} c="var(--red-t)">
          ModuleNotFoundError: No module named 'fastapi'
        </L>
        <L at={600} c="var(--red-t)">
          protoc: command not found
        </L>
        <L at={1200} c="var(--muted)">
          · a tumbleweed rolls by
        </L>
      </Term>
      <ul className="m-0 grid list-none p-0">
        {missing.map(([label, hint], i) => (
          <li
            key={label}
            data-reveal
            style={d(300 + i * 150)}
            className="border-b border-rule py-3.5 first:border-t"
          >
            <div className="font-mono text-[1.05rem]">
              <span className="text-red">✗ </span>
              <span className="line-through decoration-[var(--red)] decoration-2">{label}</span>
            </div>
            <div className="mt-1 pl-[2ch] font-mono text-[0.85rem] text-muted">{hint}</div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------------------------------------------------------------- hacks */

export function Hacks() {
  // kind, text, time, tag, tag colour
  const rows: [string, string, string, string, string][] = [
    ["say", "This worktree has no dependencies. Setting it up first.", "", "", ""],
    ["run", "pnpm install", "31s", "REINSTALL", "var(--amber-t)"],
    ["run", "direnv allow && nix develop", "41s", "REINSTALL", "var(--amber-t)"],
    ["err", "can't run lint here: eslint isn't installed", "", "GAVE UP", "var(--red-t)"],
    ["err", "can't regenerate the protos here: buf not on PATH", "", "GAVE UP", "var(--red-t)"],
    ["run", "cd ../mono && make proto && cp -r gen ../feat-login/", "", "HACK", "var(--red-t)"],
    ["run", "ln -s ../mono/node_modules node_modules", "", "HACK", "var(--red-t)"],
  ];
  const mark = { say: "●", run: "❯", err: "✗" } as const;
  return (
    <Term title="claude · feat/login" wrap>
      {rows.map(([kind, text, time, tag, col], i) => (
        <L key={text} at={i * 160}>
          <div className="flex items-baseline gap-x-4">
            <span
              className="min-w-0 flex-1 pl-[2ch] -indent-[2ch]"
              style={{
                color:
                  kind === "err" ? "var(--red-t)" : kind === "say" ? "var(--ink)" : "var(--ink-2)",
              }}
            >
              {mark[kind as keyof typeof mark]} {text}
            </span>
            {time && <span className="shrink-0 text-ink">{time}</span>}
            {tag && (
              <span
                className="ref shrink-0 text-[0.76rem] font-semibold tracking-wider"
                style={{ color: col }}
              >
                {tag}
              </span>
            )}
          </div>
        </L>
      ))}
    </Term>
  );
}

/* ---------------------------------------------------------------- cost */

export function Bar({
  w,
  color,
  at = 0,
  h = 8,
}: {
  w: number;
  color: string;
  at?: number;
  h?: number;
}) {
  return (
    <div className="fill overflow-hidden bg-[rgba(21,24,27,0.07)]" style={{ height: h, ...d(at) }}>
      <i style={{ "--w": `${w}%`, background: color } as CSSProperties} />
    </div>
  );
}

export function Cost() {
  const rows: [string, number, number][] = [
    ["dev shell · nix + direnv", 41, 57],
    ["dependencies · pnpm, uv, cargo", 30, 42],
    ["local files · .env", 1, 2],
  ];
  return (
    <div className="grid items-center gap-10 lg:grid-cols-[1.4fr_1fr]">
      <div className="grid gap-7 font-mono text-[0.9rem]">
        {rows.map(([label, s, w], i) => (
          <div key={label} data-reveal style={d(i * 200)}>
            <div className="mb-2 flex justify-between gap-4 text-ink-2">
              <span>{label}</span>
              <span className="text-ink">{s}s</span>
            </div>
            <Bar w={w} color="var(--red)" at={200 + i * 400} />
          </div>
        ))}
        <div className="flex justify-between gap-4 border-t-[1.5px] border-ink pt-3 text-ink">
          <span>per new worktree</span>
          <span className="font-bold">72s · +3.1 GB</span>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-3 max-sm:gap-2">
        <Clock />
        <Disk />
        <Fan />
      </div>
    </div>
  );
}

const GAUGE = 124;

function Tile({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="panel flex min-w-0 flex-col items-center px-2 pt-3 pb-4 sm:px-4">
      <div className="mb-2 w-full font-mono text-[0.78rem] text-muted">{label}</div>
      {children}
    </div>
  );
}

/** A stopwatch running past a full minute, to 72s. */
function Clock() {
  const r = 52;
  return (
    <Tile label="time">
      <svg
        className="gauge h-auto w-full max-w-[124px]"
        width={GAUGE}
        height={GAUGE}
        viewBox="-70 -70 140 140"
        aria-hidden="true"
      >
        <circle r={r} fill="none" stroke="rgba(21,24,27,0.08)" strokeWidth={14} />
        {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => (
          <line
            key={deg}
            y1={-r + 11}
            y2={-r + 15}
            stroke="var(--dim)"
            strokeWidth={2}
            transform={`rotate(${deg})`}
          />
        ))}
        <circle
          r={r}
          fill="none"
          stroke="var(--red)"
          strokeWidth={14}
          pathLength={1}
          className="seg"
          transform="rotate(-90)"
          style={{ "--seg": "1 0", ...d(300) } as CSSProperties}
        />
        <circle
          r={r - 14}
          fill="none"
          stroke="var(--ink)"
          strokeWidth={6}
          pathLength={1}
          className="seg"
          transform="rotate(-90)"
          style={{ "--seg": "0.2 0.8", ...d(1000) } as CSSProperties}
        />
        <g className="hand" style={{ "--rot": "432deg" } as CSSProperties}>
          <line y2={-r + 20} stroke="var(--ink)" strokeWidth={3} strokeLinecap="round" />
        </g>
        <circle r={4} fill="var(--ink)" />
        <text
          y={30}
          textAnchor="middle"
          fill="var(--ink)"
          fontFamily="var(--font-mono)"
          fontWeight={700}
          fontSize={17}
        >
          72s
        </text>
      </svg>
      <div className="mt-2 text-center font-mono text-[0.78rem] text-red">per worktree</div>
    </Tile>
  );
}

/** A storage ring filling up, one worktree's setup at a time. */
function Disk() {
  const used = 0.55;
  const per = 0.1;
  const r = 52;
  const arc = (start: number, len: number, color: string, at: number, base = false) => (
    <circle
      key={start}
      r={r}
      fill="none"
      stroke={color}
      strokeWidth={14}
      pathLength={1}
      className={base ? undefined : "seg"}
      strokeDasharray={base ? `${len} ${1 - len}` : undefined}
      strokeDashoffset={-start}
      transform="rotate(-90)"
      style={{ "--seg": `${len - 0.008} ${1 - len + 0.008}`, ...d(at) } as CSSProperties}
    />
  );
  return (
    <Tile label="disk">
      <svg
        className="gauge h-auto w-full max-w-[124px]"
        width={GAUGE}
        height={GAUGE}
        viewBox="-70 -70 140 140"
        aria-hidden="true"
      >
        <circle r={r} fill="none" stroke="rgba(21,24,27,0.08)" strokeWidth={14} />
        {arc(0, used, "var(--rule-2)", 0, true)}
        {[0, 1, 2, 3].map((i) =>
          arc(used + i * per, per, i === 3 ? "var(--red-t)" : "var(--red)", 500 + i * 420),
        )}
        <text
          y={-2}
          textAnchor="middle"
          fill="var(--red-t)"
          fontFamily="var(--font-mono)"
          fontWeight={700}
          fontSize={17}
        >
          1.4 GB
        </text>
        <text
          y={17}
          textAnchor="middle"
          fill="var(--muted)"
          fontFamily="var(--font-mono)"
          fontSize={12}
        >
          free
        </text>
      </svg>
      <div className="mt-2 text-center font-mono text-[0.78rem] text-red">+3.1 GB each</div>
    </Tile>
  );
}

/** A laptop fan that spins up when the section comes into view. */
function Fan() {
  return (
    <Tile label="fan">
      <svg
        className="fan h-auto w-full max-w-[124px] text-red"
        width={GAUGE}
        height={GAUGE}
        viewBox="-60 -60 120 120"
        aria-hidden="true"
      >
        <circle r={56} fill="none" stroke="var(--ink)" strokeWidth={3} />
        <g className="blades">
          {[0, 51, 103, 154, 206, 257, 309].map((a) => (
            <path
              key={a}
              transform={`rotate(${a})`}
              d="M0 -7 C 16 -12, 38 -30, 44 -12 C 47 -1, 24 3, 0 7 Z"
              fill="var(--red)"
            />
          ))}
        </g>
        <circle r={9} fill="var(--paper)" stroke="var(--ink)" strokeWidth={3} />
      </svg>
      <div className="mt-2 text-center font-mono text-[0.78rem] text-red">6,800 rpm</div>
    </Tile>
  );
}

/* ---------------------------------------------------------------- golden */

/** The golden commit forks one wire per clone. Each draws in WIRE_MS, its
 * clone lands as it arrives, then the next one starts. */
const WIRE_AT = 600;
const WIRE_MS = 500;
const WIRE_GAP = 450;
const W = 200;
const H = 256;
function Wires({ ys, colors }: { ys: number[]; colors: string[] }) {
  return (
    <svg
      className="draw"
      width={W}
      height={H}
      viewBox={`0 0 ${W} ${H}`}
      aria-hidden="true"
      style={{ overflow: "visible" }}
    >
      {ys.map((y, i) => {
        const y0 = H / 2;
        const p = `M 0 ${y0} C ${W / 2} ${y0}, ${W / 2} ${y}, ${W} ${y}`;
        return (
          <path
            key={p}
            className="wire"
            d={p}
            pathLength={1}
            fill="none"
            stroke={colors[i]}
            strokeWidth={6}
            strokeLinecap="round"
            style={{ ...d(WIRE_AT + i * WIRE_GAP), "--dur": `${WIRE_MS}ms` } as CSSProperties}
          />
        );
      })}
    </svg>
  );
}

export function Golden() {
  const clones: [string, string][] = [
    ["feat/login", "var(--red)"],
    ["agent/parser", "var(--violet)"],
    ["fix/race", "var(--blue)"],
    ["pr/4053", "var(--amber)"],
  ];
  return (
    <div className="grid items-center gap-y-6 lg:grid-cols-[1fr_200px_0.9fr]">
      <div className="relative z-10 rounded-[4px] border-[3px] border-ink bg-sheet px-6 py-6">
        <div className="flex items-center gap-3 text-[1.7rem] font-bold tracking-[-0.02em]">
          <span className="inline-block h-6 w-6 rounded-full border-[6px] border-ink" />
          golden image
        </div>
        <div className="mt-3 font-mono text-[0.88rem] leading-[1.9]">
          <div className="text-muted">
            <span className="ref text-[0.85em] text-ink">main</span> @ c9483ee
          </div>
          <div>
            <span className="text-ok">✓</span> dependencies · pnpm, uv, cargo
          </div>
          <div>
            <span className="text-ok">✓</span> dev shell · nix, mise, direnv
          </div>
          <div>
            <span className="text-ok">✓</span> local files · .env
          </div>
        </div>
      </div>
      {/* Four rows of equal height, 1rem apart: the wires end on their centres. */}
      <div className="hidden lg:block">
        <Wires ys={[26, 94, 162, 230]} colors={clones.map(([, c]) => c)} />
      </div>
      <div className="grid gap-4">
        <p className="m-0 font-mono text-[0.85rem] text-muted lg:hidden">copy-on-write clones</p>
        {clones.map(([cl, c], i) => (
          <div
            key={cl}
            data-reveal
            style={d(WIRE_AT + i * WIRE_GAP + WIRE_MS - 200)}
            className="flex h-[3.25rem] items-center gap-3 rounded-[4px] border-[1.5px] border-ink bg-sheet px-4 font-mono text-[0.95rem]"
          >
            <span className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ background: c }} />
            <span className="flex-1">{cl}</span>
            <span className="text-ok">+6 MB</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- detect */

export function Detect() {
  const tools: [string, string][] = [
    ["mise", "tool versions"],
    ["direnv", "environment"],
    ["nix", "dev shell"],
    ["pnpm", "node"],
    ["bun", "node"],
    ["yarn", "node"],
    ["npm", "node"],
    ["uv", "python"],
    ["cargo", "rust"],
    [".env", "local files"],
  ];
  return (
    <div className="grid items-center gap-8 lg:grid-cols-[1.4fr_1fr]">
      <ul className="chips m-0 grid list-none grid-cols-2 gap-2.5 p-0 sm:grid-cols-3 md:grid-cols-5">
        {tools.map(([n, kind], i) => (
          <li
            key={n}
            className="chip-lit rounded-[4px] border-[1.5px] border-ink bg-sheet px-3 py-2.5 font-mono"
            style={d(i * 110)}
          >
            <div className="text-[1rem] font-semibold">
              <span className="text-ok">✓</span> {n}
            </div>
            <div className="text-[0.78rem] text-muted">{kind}</div>
          </li>
        ))}
      </ul>
      <Term title=".clove.toml · shared with the team">
        <L at={1200} c="var(--muted)">
          [[add_step]]
        </L>
        <L at={1300}>name = "codegen"</L>
        <L at={1400}>warm = "make proto"</L>
        <L at={1500}>setup = "make proto"</L>
        <L at={1600} c="var(--amber-t)">
          watch = ["proto/"]
        </L>
      </Term>
    </div>
  );
}

/* ---------------------------------------------------------------- fresh */

export function Fresh() {
  const steps: [string, string, boolean][] = [
    ["pnpm", "unchanged · reused", false],
    ["cargo", "unchanged · reused", false],
    ["codegen", "proto/ changed · rerun", true],
  ];
  return (
    <div className="grid items-center gap-6 lg:grid-cols-[0.9fr_1.2fr_0.9fr]">
      <Term title="~/src/mono">
        <L>
          <Prompt cmd="git" args="pull" />
        </L>
        <L at={400} c="var(--ink-2)">
          Fast-forward · 12 commits
        </L>
      </Term>
      <div className="rounded-[4px] border-[3px] border-ink bg-sheet px-5 py-5 sm:px-6">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-[1.5rem] font-bold tracking-[-0.02em]">golden image</span>
          <span className="font-mono text-[0.85rem]">
            <span className="text-muted line-through">gen 14</span>{" "}
            <span className="ref text-[0.9em] text-ink">gen 15</span>
          </span>
        </div>
        {steps.map(([n, what, ran], i) => (
          <L key={n} at={900 + i * 300} c={ran ? "var(--amber-t)" : "var(--ink-2)"}>
            <div className="flex gap-3 font-mono text-[0.85rem] leading-[2]">
              <span className="w-4">{ran ? "↻" : "✓"}</span>
              <span className="w-[4.5rem] text-ink">{n}</span>
              <span>{what}</span>
            </div>
          </L>
        ))}
        <div className="mt-4">
          <Bar w={100} color="var(--ink)" at={800} h={6} />
        </div>
      </div>
      <ul className="m-0 grid list-none p-0">
        {LANES.slice(0, 3).map((l, i) => (
          <li
            key={l.id}
            data-reveal
            style={d(300 + i * 120)}
            className="flex items-center gap-3 border-b border-rule py-3 font-mono text-[0.9rem] first:border-t"
          >
            <span className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ background: l.c }} />
            <span className="flex-1">{l.branch}</span>
            <span className="text-[0.8rem] text-ok">● working</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------------------------------------------------------------- internals */

function Pool({
  os,
  fs,
  caption,
  golden,
  goldenSub,
  link,
  cloneSub,
  chips,
}: {
  os: string;
  fs: string;
  caption: string;
  golden: string;
  goldenSub: string;
  link: string;
  cloneSub: string;
  chips: string[];
}) {
  return (
    <div className="min-w-0">
      <div className="mb-4 flex items-baseline gap-3">
        <span className="text-[2.1rem] font-bold tracking-[-0.02em]">{os}</span>
        <span className="ref text-[0.8rem] text-ink">{fs}</span>
      </div>
      <div className="mb-3 font-mono text-[0.85rem] text-muted">{caption}</div>
      <div className="rounded-[4px] border-[3px] border-ink bg-sheet px-4 py-3 font-mono">
        <div className="text-[1rem] font-semibold">{golden}</div>
        <div className="text-[0.8rem] text-muted">{goldenSub}</div>
      </div>
      <div className="my-2 ml-5 flex items-center gap-3">
        <span className="h-7 w-[5px] bg-ink" />
        <span className="font-mono text-[0.8rem] text-ink-2">{link}</span>
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        {LANES.slice(0, 3).map((l, i) => (
          <div
            key={l.id}
            data-reveal
            style={d(400 + i * 120)}
            className="min-w-0 rounded-[4px] border-[1.5px] border-ink bg-sheet px-2.5 py-2 font-mono"
          >
            <div className="flex items-center gap-1.5 text-[0.85rem]">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: l.c }} />
              <span className="truncate">{l.dir}</span>
            </div>
            <div className="text-[0.76rem] text-muted max-sm:hidden">{cloneSub}</div>
          </div>
        ))}
      </div>
      <ul className="mt-4 flex list-none flex-wrap gap-2 p-0">
        {chips.map((c) => (
          <li key={c} className="ref text-[0.82rem] text-ink">
            {c}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Internals() {
  return (
    <div className="grid gap-12 md:grid-cols-2 md:gap-10">
      <Pool
        os="macOS"
        fs="APFS"
        caption="disk images · one per clone"
        golden="golden.img"
        goldenSub="the warmed image"
        link="clonefile(2)"
        cloneSub="image clone"
        chips={["one syscall, any repo size", "mounted in ~0.7s"]}
      />
      <Pool
        os="Linux"
        fs="btrfs"
        caption="pool.btrfs · mounted once per repo"
        golden=".clove-golden"
        goldenSub="subvolume"
        link="subvolume snapshot"
        cloneSub="snapshot"
        chips={["~8 ms per clone", "no mount per clone"]}
      />
    </div>
  );
}

/* ---------------------------------------------------------------- numbers */

/** The recorded `clove new` on a 36k-file monorepo. The hero's recipe replays
 * these same lines and times. */
export const RUN: [string, string][] = [
  ["clone image", "0.00s"],
  ["mount", "0.70s"],
  ["checkout", "0.21s"],
];
export const UNCHANGED = ["direnv", "pnpm"];
/** What a plain `git worktree add` would run instead, from the cost section. */
export const SKIPPED: [string, number][] = [
  ["dev shell · nix + direnv", 41],
  ["dependencies · pnpm, uv, cargo", 30],
  ["local files · .env", 1],
];

export function Race() {
  return (
    <div className="grid items-center gap-6 lg:grid-cols-[1.1fr_1fr]">
      <Term title="~/src/mono">
        <L>
          <Prompt cmd="clove" args="new feat/login" />
        </L>
        {RUN.map(([step, t], i) => (
          <L key={step} at={300 + i * 100}>
            {`  ✓ ${step.padEnd(15)}${t}`}
          </L>
        ))}
        {UNCHANGED.map((s, i) => (
          <L key={s} at={600 + i * 100} c="var(--muted)">
            {`  · setup ${s.padEnd(9)}unchanged`}
          </L>
        ))}
        <L at={1000} c="var(--ok)">
          <span className="font-bold">● feat-login ready in 1.0s</span>
        </L>
      </Term>
      <div className="panel px-5 py-6 font-mono sm:px-7">
        <div className="mb-2 flex justify-between gap-3 text-[0.85rem] text-ink-2">
          <span>git worktree + setup</span>
          <span className="text-red">72s · 3.1 GB</span>
        </div>
        <Bar w={100} color="var(--red)" at={300} h={12} />
        <div className="mt-6 mb-2 flex justify-between gap-3 text-[0.85rem] text-ink-2">
          <span>clove new</span>
          <span className="font-bold text-ink">1.0s · 6 MB</span>
        </div>
        <Bar w={1.4} color="var(--ink)" at={300} h={12} />
        <div className="mt-6 border-t-[1.5px] border-ink pt-4 font-sans text-[1.7rem] leading-[1.2] font-bold tracking-[-0.02em] text-balance">
          70× faster, 500× less disk
        </div>
        <div className="mt-2 text-[0.9rem] text-ok">Δ −71.0s · −3.1 GB per worktree</div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- shots */

/** Pixel sizes of the screenshots in public/shots, so they reserve their space. */
const SHOT_SIZES: Record<string, [number, number]> = {
  "app-repo": [2880, 1800],
  "app-sessions": [2880, 1800],
  "tui-main": [2576, 1136],
};

/** A screenshot in an ink frame. `shot` names a PNG in public/shots with a
 * WebP next to it; the PNGs stay for the README, which links them. */
export function Window({
  title,
  shot,
  alt,
  className = "",
}: {
  title: string;
  shot: string;
  alt: string;
  className?: string;
}) {
  const [width, height] = SHOT_SIZES[shot] ?? [];
  return (
    <figure className={`term m-0 ${className}`}>
      <figcaption className="term-bar">{title}</figcaption>
      <picture>
        <source srcSet={`/shots/${shot}.webp`} type="image/webp" />
        <img
          src={`/shots/${shot}.png`}
          alt={alt}
          width={width}
          height={height}
          loading="lazy"
          className="block h-auto w-full"
        />
      </picture>
    </figure>
  );
}
