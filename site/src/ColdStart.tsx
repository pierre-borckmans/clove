import type { CSSProperties } from "react";
import { byOs, bytes, done } from "./bench/data";
import { Mark as Tool } from "./brand-icons";
import { bladeIconTransform, blades } from "./LeafArt";
import { Mark } from "./visuals";

export const introLeadMs = 1900;
export const vignetteMs = 1800;

function benchmark() {
  const run = byOs.macos.find((row) => row.repo.id === "gitea");
  const time = run && done(run.cells["git-worktree"]);
  const disk = run && done(run.cells["git-worktree"], "disk_bytes");
  const cloneTime = run && done(run.cells.clove);
  const cloneDisk = run && done(run.cells.clove, "disk_bytes");
  return { time, disk, cloneTime, cloneDisk };
}

const { time, disk, cloneTime, cloneDisk } = benchmark();

function steps() {
  return [
    {
      id: "agents",
      actionMs: 7300,
      title: "You’re running",
      em: "multiple agents.",
      body: (
        <>
          <b>Claude</b> is adding passkeys while <b>Codex</b> fixes a caching bug.
        </>
      ),
    },
    {
      id: "checkout",
      actionMs: 4100,
      title: "But they share",
      em: "a checkout.",
      body: (
        <>
          <span className="initial-action">
            Claude starts editing the <b>login flow</b>.
          </span>{" "}
          <span className="consequence">
            Codex <b>switches branches</b>.
            <br />
            Claude’s edits land on the <strong>wrong branch</strong>.
          </span>
        </>
      ),
    },
    {
      id: "worktrees",
      actionMs: 3300,
      title: "So, you give each agent",
      em: "a worktree.",
      body: (
        <>
          Each agent gets a <b>separate directory</b> and can switch branches{" "}
          <strong>independently</strong>.
        </>
      ),
    },
    {
      id: "cold",
      actionMs: 3300,
      title: "But both worktrees",
      em: "start cold.",
      body: (
        <>
          Git brings <b>only the source code</b>.
          <br />
          Installed packages, generated files and your local <code>.env</code>{" "}
          <strong>stay behind</strong>.
        </>
      ),
    },
    {
      id: "setup",
      actionMs: 4700,
      title: "Each agent",
      em: "starts over.",
      body: (
        <>
          Claude sets up the <b>web app and API</b>.
          <br />
          Codex figures out how to <strong>generate Go code</strong> from <code>.proto</code> files.
        </>
      ),
    },
    {
      id: "tools",
      actionMs: 4100,
      title: "Codex can’t find",
      em: "buf.",
      body: (
        <>
          The Protobuf generator lives in the project’s <b>Nix shell</b>.
          <br />
          Codex <strong>hasn’t loaded it</strong>.
        </>
      ),
    },
    {
      id: "cost",
      actionMs: 3700,
      title: time ? `${time.toFixed(2)} seconds.` : "More time.",
      em: disk ? `${bytes(disk)} on disk.` : "More disk space.",
      body: (
        <>
          We checked out and built <a href="/benchmarks/#repo-gitea">Gitea on macOS</a> in a{" "}
          <b>fresh Git worktree</b>.
        </>
      ),
    },
    {
      id: "pressure",
      actionMs: 4600,
      title: "You add",
      em: "more worktrees.",
      body: (
        <>
          The fans spin up as your laptop <b>builds the same project again</b>.
          <br />
          Each copy <strong>takes up disk space</strong>.
        </>
      ),
    },
    {
      id: "sweep",
      actionMs: 4600,
      title: "Cleanup becomes",
      em: "a manual chore.",
      body: (
        <>
          You <b>check for local edits</b> and remove the worktree.
          <br />
          Repeat <strong>after every merge</strong>.
        </>
      ),
    },
    {
      id: "meet",
      actionMs: 3100,
      title: "Meet",
      em: "Clove.",
      body: (
        <>
          Your agents’ <strong>new best friend.</strong>
        </>
      ),
    },
    {
      id: "warm",
      actionMs: 6800,
      title: "Clove builds",
      em: "one golden image.",
      body: (
        <>
          <span className="initial-action">
            Starting from <code>main</code>, Clove{" "}
            <b>
              copies <code>.env</code>
            </b>{" "}
            and <strong>loads your tools</strong> through direnv or mise.
          </span>{" "}
          <span className="consequence">
            Clove <b>installs dependencies</b> and runs{" "}
            <strong>
              <code className="whitespace-nowrap">buf generate</code>
            </strong>{" "}
            inside the project’s Nix shell.
          </span>
        </>
      ),
    },
    {
      id: "clone",
      actionMs: 6100,
      title: time && cloneTime ? `${Math.round(time / cloneTime)}× faster.` : "Set up once.",
      em:
        disk && cloneDisk
          ? `${(100 * (1 - cloneDisk / disk)).toFixed(1)}% less disk.`
          : "Clone in seconds.",
      body: (
        <>
          <span className="initial-action">
            Each clone shares the golden image’s files through{" "}
            <strong className="whitespace-nowrap">copy-on-write</strong>, sparing your CPU another
            build.
          </span>{" "}
          <span className="consequence">
            Each clone gets the{" "}
            <b>
              latest <code>.env</code>
            </b>
            .
            <br />
            Clove reruns only the steps whose <strong>inputs changed</strong>.
          </span>
        </>
      ),
    },
    {
      id: "refresh",
      actionMs: 3900,
      title: "The golden image",
      em: "stays fresh.",
      body: (
        <>
          <span className="initial-action">
            After a pull, the Clove service checks for <b>changed inputs</b>.
          </span>{" "}
          <span className="consequence">
            Clove <strong>refreshes in the background</strong>.
            <br />
            Your active worktrees stay untouched.
          </span>
        </>
      ),
    },
    {
      id: "peace",
      actionMs: 3100,
      title: "At last,",
      em: "peace and quiet.",
      body: (
        <>
          Your agents keep <b>working in parallel</b>.
          <br />
          Your laptop gets a <strong>breather</strong>.
        </>
      ),
    },
  ];
}

const diamond = "M-88 -4 -9 -39Q0 -43 9 -39L88 -4Q97 0 88 4L9 39Q0 43 -9 39L-88 4Q-97 0 -88 -4Z";

function Engraving() {
  return (
    <defs>
      <filter id="agent-white" colorInterpolationFilters="sRGB">
        <feFlood floodColor="white" />
        <feComposite in2="SourceAlpha" operator="in" />
      </filter>
      <linearGradient id="glass-edge">
        <stop stopColor="#cdffdc" stopOpacity=".5" />
        <stop offset=".46" stopColor="#cdffdc" stopOpacity=".12" />
        <stop offset=".51" stopColor="#cdffdc" stopOpacity=".57" />
        <stop offset="1" stopColor="#cdffdc" stopOpacity=".18" />
      </linearGradient>
      <linearGradient id="glass-face" x1="0" x2="1" y1="0" y2="1">
        <stop stopColor="#cdffdc" stopOpacity=".34" />
        <stop offset=".43" stopColor="#cdffdc" stopOpacity=".16" />
        <stop offset="1" stopColor="#cdffdc" stopOpacity=".04" />
      </linearGradient>
      <radialGradient id="halo">
        <stop stopColor="#96efb1" stopOpacity=".18" />
        <stop offset="1" stopColor="#cdffdc" stopOpacity="0" />
      </radialGradient>
      <pattern id="engraved-grid" width="32" height="14" patternUnits="userSpaceOnUse">
        <path d="M0 7 16 0 32 7 16 14Z" stroke="#faffde" strokeWidth=".6" opacity=".34" />
      </pattern>
      <g id="glass-layer" stroke="currentColor" strokeLinejoin="round">
        <path d={diamond} transform="translate(0 10)" fill="#0c201a" />
        <path
          d="M-92.5 0v10q0 2 4.5 4l79 35q9 4 18 0l79-35q4.5-2 4.5-4V0"
          fill="url(#glass-edge)"
        />
        <path d={diamond} fill="#0d231c" />
        <path d={diamond} fill="currentColor" fillOpacity=".2" />
        <path d={diamond} fill="url(#glass-face)" strokeWidth="1.6" />
        <path d={diamond} fill="url(#engraved-grid)" />
        <path d={diamond} transform="scale(.91 .86)" strokeOpacity=".4" />
        <path d="M-86 10 -8 45Q0 49 8 45L86 10" strokeDasharray="1 3" opacity=".74" />
      </g>
      <clipPath id="disk-shell">
        <path d="M-16 -12 A16 6 0 0 1 16 -12 V12 A16 6 0 0 1 -16 12Z" />
      </clipPath>
      <g id="branch-icon" stroke="currentColor" strokeWidth="1.8">
        <path d="M-6-4V5m0-2Q6 3 6-4" />
        <circle cx="-6" cy="-7" r="3" />
        <circle cx="-6" cy="8" r="3" />
        <circle cx="6" cy="-7" r="3" />
      </g>
      <g id="commit-node" fill="#12241d" stroke="currentColor" strokeWidth="2">
        <circle r="6" />
        <circle r="2" fill="currentColor" stroke="none" />
      </g>
      <path id="single-track" d="M0 78C0 -10 150 40 150 -68" pathLength="1" />
      <path id="setup-track" d="M0 156C0 106 88 100 150 92" pathLength="1" />
      <path id="branch-track" d="M0 156C0 52 150 98 150 12V-68" pathLength="1" />
    </defs>
  );
}

const copyEnv = ["env", "Copy .env", "#afdfac"];
const setupSteps = {
  claude: [["pnpm", "pnpm install", "#f7ca6b"], ["uv", "uv sync", "#e7a6eb"], copyEnv],
  codex: [["go", "go mod download", "#7ee1f1"], copyEnv, ["proto", "buf generate", "#b3c9ff"]],
};

function SetupIcon({ kind }: { kind: string }) {
  if (kind !== "proto" && kind !== "env") return <Tool name={kind} size={24} />;
  return (
    <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {kind === "proto" ? (
        <path d="M7 6 1 12 7 18M17 6 23 12 17 18M14 3 10 21" />
      ) : (
        <path d="M13 2H5a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V6l-4-4Zm-1 0v5h5M7 12h6M7 16h4M20 6h1v13" />
      )}
    </g>
  );
}

function BuildCost() {
  return (
    <g className="setup-cost">
      <g transform="translate(-27 -11)" stroke="currentColor" strokeLinecap="round">
        <circle r="19" fill="#15291e" strokeWidth="2.4" />
        <path d="M0 -15v1M15 0h-1M0 15v-1M-15 0h1" strokeWidth="1.8" />
        <path className="clock-hour" d="M0 0L8 5" strokeWidth="3" />
        <path className="clock-minute" d="M0 0V-11" strokeWidth="2.4" />
        <circle r="2.1" fill="currentColor" stroke="none" />
      </g>
      <g transform="translate(27 -11)">
        <g clipPath="url(#disk-shell)">
          <path fill="#15291e" d="M-16-18H16V18H-16Z" />
          <g className="disk-fill">
            <path d="M-16-12H16V24H-16Z" fill="currentColor" fillOpacity=".8" />
            <ellipse cy="-12" rx="16" ry="6" fill="#ffebae" />
          </g>
        </g>
        <g stroke="currentColor" strokeWidth="2.3">
          <ellipse cy="-12" rx="16" ry="6" />
          <path d="M-16-12V12A16 6 0 0 0 16 12V-12" />
        </g>
        <path d="M-16-4a16 6 0 0 0 32 0M-16 4a16 6 0 0 0 32 0" stroke="#745c33" strokeWidth="1.6" />
      </g>
    </g>
  );
}

const branches = ["feat/login", "fix/cache", "docs/api", "fix/search"];

const warmSteps = [
  { title: "Copy local files", detail: ".env", icon: "env", color: "#a7eab3" },
  { title: "Load dev shell", detail: "direnv → Nix", icon: "shell", color: "#96dfec" },
  { title: "Install dependencies", detail: "uv · go · pnpm", icon: "packages", color: "#ffda8b" },
  { title: "Generate Go code", detail: "buf generate", icon: "proto", color: "#c7caff" },
];

function WarmIcon({ icon }: { icon: string }) {
  if (icon === "packages")
    return (
      <g transform="translate(-41 -12)">
        <g color="#e7a6eb">
          <Tool name="uv" size={24} />
        </g>
        <g color="#7ee1f1" transform="translate(27 -4)">
          <Tool name="go" size={32} />
        </g>
        <g color="#f7ca6b" transform="translate(62 0)">
          <Tool name="pnpm" size={24} />
        </g>
      </g>
    );
  if (icon === "shell")
    return (
      <path
        d="M-14-10 -4 0 -14 10M1 10H15"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    );
  return (
    <g transform="scale(1.45) translate(-12 -12)">
      <SetupIcon kind={icon} />
    </g>
  );
}

function PrepareImage() {
  return (
    <g className="prepare-image">
      <text className="init-command" y="-234">
        <tspan fill="#f3cf86">$</tspan> clove init
      </text>
      <circle r="60" stroke="#71915e" strokeWidth="3" strokeOpacity=".32" />
      {warmSteps.map(({ title, detail, icon, color }, i) => {
        const side = i % 2 ? 1 : -1;
        const upper = i < 2;
        const x = side * 177;
        const y = upper ? -158 : 86;
        const path = upper
          ? `M${x} -158 C${side * 56} -158 ${side * 99} -95 ${side * 42} -42`
          : `M${x} 86 C${side * 67} 86 ${side * 93} 91 ${side * 42} 42`;
        return (
          <g
            className="warm-step"
            key={icon}
            color={color}
            style={{ "--order": i } as CSSProperties}
          >
            <path
              className="warm-link"
              d={path}
              pathLength="1"
              stroke="currentColor"
              strokeOpacity=".68"
              strokeWidth="1.7"
            />
            <path className="track-light" d={path} pathLength="1" strokeWidth="3" />
            <path
              className="warm-arc"
              d="M-60 0A60 60 0 0 1 0-60"
              transform={`rotate(${[0, 90, 270, 180][i]})`}
              pathLength="1"
              stroke="#ffdb83"
              strokeWidth="3"
            />
            <g transform={`translate(${x} ${y})`}>
              <g className="warm-item">
                <ellipse rx="87" ry="69" fill="url(#halo)" />
                <rect
                  x={icon === "packages" ? -58 : -31}
                  y="-31"
                  width={icon === "packages" ? 116 : 62}
                  height="62"
                  rx="31"
                  fill="#102b20"
                  stroke="currentColor"
                  strokeOpacity=".66"
                  strokeWidth="1.5"
                />
                <WarmIcon icon={icon} />
                <text className="warm-name" y="65">
                  {title}
                </text>
                <text className="warm-detail" y="94">
                  {detail}
                </text>
              </g>
              <g transform={`translate(${icon === "packages" ? 50 : 23} -23)`}>
                <g className="warm-check">
                  <circle r="12" fill="#bcf1a2" stroke="#122d20" strokeWidth="2" />
                  <path
                    d="M-5 0L-1 4 5-4"
                    stroke="#113f28"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </g>
              </g>
            </g>
          </g>
        );
      })}
      <text className="image-ready" y="245">
        Golden image ready
      </text>
    </g>
  );
}

function CloneCost() {
  return (
    <g
      className="clone-cost"
      stroke="#d4ffa9"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect
        x="-40"
        y="-21"
        width="80"
        height="42"
        rx="21"
        className="medallion"
        strokeWidth="1.2"
      />
      <g transform="translate(-16 2)">
        <path d="M-3-15H3M0-15v3M9-9l2-2M-12-5h-5m3 5h-6m8 5h-4" />
        <circle r="11" fill="none" />
        <path className="stopwatch-hand" d="M0 0L6-5" strokeWidth="2.6" />
        <circle r="1.6" fill="#d4ffa9" stroke="none" />
      </g>
      <g transform="translate(17 0)">
        <path d="M-11 6v3a11 4 0 0 0 22 0V6a11 4 0 0 1-22 0Z" fill="#aaf284" stroke="none" />
        <ellipse rx="11" ry="4" cy="-9" />
        <path d="M-11-9V9a11 4 0 0 0 22 0V-9M-11 0a11 4 0 0 0 22 0" />
      </g>
    </g>
  );
}

function Bloom() {
  return (
    <g className="bloom">
      <circle r="245" fill="url(#halo)" />
      <circle r="231" stroke="#caffb7" opacity=".34" strokeDasharray="1 7" />
      <circle r="202" stroke="#beffb2" opacity=".13" />
      {Object.keys(blades).map((id, i) => (
        <g key={id} transform={`rotate(${i * 60})`} style={{ "--order": i } as CSSProperties}>
          <g transform="translate(0 -42)">
            <g className="bloom-leaf">
              <use
                href={`#blade-${id}`}
                color={["#9bdc66", "#39b780", "#277e57", "#21865b", "#37b082", "#7fc854"][i]}
              />
            </g>
          </g>
          <g transform="rotate(30)">
            <g className="bloom-spark">
              <circle cy="-202" r="13" fill="url(#pollen-light)" />
              <path
                d="M0 -216 Q1 -203 9 -202 Q1 -201 0 -188 Q-1 -201 -9 -202 Q-1 -203 0 -216"
                fill="#ffe59a"
              />
            </g>
          </g>
        </g>
      ))}
    </g>
  );
}

function BuildComparison() {
  if (!time || !cloneTime || !disk || !cloneDisk) return null;
  return (
    <g className="clone-numbers">
      <text y="109">Gitea on macOS</text>
      <path d="M0 125v23" stroke="#bce3bd" strokeOpacity=".32" />
      {[
        [`${time.toFixed(2)} s`, `${cloneTime.toFixed(2)} s`],
        [bytes(disk), bytes(cloneDisk)],
      ].map(([before, after], i) => (
        <g key={before} transform={`translate(${i ? 130 : -114} 137)`}>
          <g
            transform="translate(-109 0)"
            stroke="#9cd8b0"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {i ? (
              <path d="M-10-6a10 4 0 0 0 20 0a10 4 0 0 0-20 0v12a10 4 0 0 0 20 0v-12M-10 0a10 4 0 0 0 20 0" />
            ) : (
              <>
                <circle r="10" />
                <path d="M0-6V0L4 2" />
              </>
            )}
          </g>
          <text x="-18" y="7" textAnchor="end">
            {before}
          </text>
          <path
            d="M-6 0H10M5 -5L10 0 5 5"
            stroke="#92bb9e"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <text className="clone-result" x="22" y="7" textAnchor="start">
            {after}
          </text>
        </g>
      ))}
    </g>
  );
}

function ImageRefresh() {
  return (
    <g className="image-refresh">
      <g className="update-input">
        <use href="#branch-icon" x="-209" y="-2" color="#b4eeca" />
        <text className="update-branch" x="-161" y="5">
          main
        </text>
        <text className="update-file" x="-174" y="33">
          go.mod changed
        </text>
      </g>
      <g stroke="#baf19c" strokeLinecap="round" strokeLinejoin="round">
        <path className="update-trace" pathLength="1" strokeWidth="2" d="M-113 0 H-58" />
        <g className="refresh-ring" strokeWidth="3">
          <path d="M-51 -12 A53 53 0 0 1 50 -18 l-12 -6 M50 -18 l2 -13 M51 12 A53 53 0 0 1-50 18l12 6M-50 18l-2 13" />
        </g>
        <path className="update-trace outgoing" pathLength="1" strokeWidth="2" d="M58 0 H106" />
      </g>
      <g className="update-ready">
        <circle cx="130" r="12" fill="#b9f299" />
        <path
          d="M125 0l4 4 7-8"
          stroke="#143722"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <text x="154" y="7" textAnchor="start">
          Up to date
        </text>
      </g>
    </g>
  );
}

function ReadyClones() {
  const leaves = ["worktrees", "setup", "agent", "cleanup"] as const;
  return (
    <g className="ready-clones">
      {branches.map((branch, i) => {
        const side = i % 2 ? 1 : -1;
        const upper = i < 2;
        const x = side * (upper ? 32 : 46);
        const y = upper ? -59 : 52;
        const angle = side * (upper ? 30 : 67);
        return (
          <g className="sprouting-clone" key={branch} style={{ "--order": i } as CSSProperties}>
            <path
              className="clone-stem"
              d={upper ? `M0 108Q0-32 ${x} ${y}` : `M0 108Q${side * 7} 72 ${x} ${y}`}
              pathLength="1"
              stroke="#addd89"
              strokeWidth="3"
            />
            <g transform={`translate(${x} ${y}) rotate(${angle})`}>
              <g className="fresh-leaf">
                <use href={`#blade-${leaves[i]}`} />
                <g transform={bladeIconTransform(leaves[i], angle)}>
                  <CloneCost />
                </g>
              </g>
            </g>
            <text x={side * (upper ? 126 : 217)} y={upper ? -231 : -43}>
              {branch}
            </text>
          </g>
        );
      })}
    </g>
  );
}

function QuietAgents() {
  const shoots = [
    ["claude", "worktrees", -65, -96, -40, 0.96, "#38b67d", 38],
    ["codex", "setup", 65, -96, 40, 0.96, "#83cc63", 60],
    ["pi", "agent", 0, -117, 0, 0.82, "#a1dd65", 63],
    ["opencode", "cleanup", -158, -80, -68, 0.84, "#64c66b", 32],
    ["t3-code", "forks", 158, -80, 68, 0.84, "#35af7a", 39],
  ] as const;
  return (
    <g className="quiet-agents">
      {shoots.map(([agent, leaf, x, y, angle, scale, color, size], i) => (
        <g key={agent} style={{ "--grow": `${1340 + i * 320}ms` } as CSSProperties}>
          <path
            d={
              Math.abs(angle) > 60
                ? `M${x * 0.17} -30 C${x * 0.31} -87 ${x * 0.72} -45 ${x} ${y}`
                : `M${x * 0.2} -30 Q${x * 0.48} ${y + 27} ${x} ${y}`
            }
            pathLength="1"
            stroke="#bce789"
            strokeWidth="3"
          />
          <g transform={`translate(${x} ${y}) rotate(${angle}) scale(${scale})`}>
            <g className="quiet-leaf">
              <use href={`#blade-${leaf}`} color={color} />
              <g transform={bladeIconTransform(leaf, angle)}>
                <circle r="33" fill="#0b3025" fillOpacity=".87" stroke="#dcffc2" />
                <g filter={agent === "codex" ? "url(#agent-white)" : undefined}>
                  <image
                    href={`/agents/${agent}.svg`}
                    x={-size / 2}
                    y={-size / 2}
                    width={size}
                    height={size}
                  />
                </g>
              </g>
            </g>
          </g>
        </g>
      ))}
    </g>
  );
}

function QuietScreen() {
  return (
    <g className="quiet-screen" clipPath="url(#landscape)">
      <defs>
        <clipPath id="landscape">
          <rect x="-142" y="-25" width="284" height="180" rx="9" />
        </clipPath>
        <linearGradient id="dawn" x2="0" y2="1">
          <stop stopColor="#154b47" />
          <stop offset=".46" stopColor="#77b694" />
          <stop offset=".7" stopColor="#ffe7a4" />
        </linearGradient>
      </defs>
      <rect x="-142" y="-25" width="284" height="180" fill="url(#dawn)" />
      <path d="M-145 76 Q-94 48 -36 80 T145 54V156H-145Z" fill="#65a777" />
      <path d="M145 70 C61 50 19 120 -145 93 V156H145Z" fill="#387e60" />
      <path d="M-145 82 C-57 71 -16 143 145 116 V156H-145Z" fill="#225747" />
      <path d="M145 95 C60 88 -26 161 -145 127 V156H145Z" fill="#123d36" />
      <path
        className="birds"
        d="M67 20q6 0 9 6q2-6 10-7m-32 19q4 0 6 4q2-5 7-5m28-27q4 0 6 4q2-4 6-5"
        stroke="#d7f4df"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </g>
  );
}

function Laptop() {
  return (
    <g className="laptop">
      <defs>
        <linearGradient id="laptop-rim">
          <stop stopColor="#648576" />
          <stop offset=".08" stopColor="#d2e8c1" />
          <stop offset=".5" stopColor="#81a898" />
          <stop offset=".92" stopColor="#e2ecbd" />
          <stop offset="1" stopColor="#537367" />
        </linearGradient>
        <linearGradient id="capacity" gradientUnits="userSpaceOnUse" x1="-92" x2="116">
          <stop stopColor="#b6e6ad" />
          <stop offset=".55" stopColor="#ffd583" />
          <stop offset="1" stopColor="#ff785c" />
        </linearGradient>
        <radialGradient id="turbine">
          <stop stopColor="#ffae6a" />
          <stop offset="1" stopColor="#ff9252" stopOpacity="0" />
        </radialGradient>
        <path id="fan-blade" d="M-5-7Q-19-24-4-37Q6-39 14-34Q-3-31 1-8Z" />
        <path id="storage-segments" d="M-92 125H116" strokeWidth="17" strokeDasharray="5 3" />
        <clipPath id="used-space">
          <rect className="used-space" x="-92" y="115" width="208" height="20" />
        </clipPath>
        <g id="airflow" stroke="#ffc37d" strokeLinecap="round" strokeWidth="2">
          <path pathLength="1" d="M157 144C216 144 182 74 266 73" />
          <path pathLength="1" d="M167 157C233 157 206 104 284 104" />
          <path pathLength="1" d="M187 170C244 170 239 137 272 137" />
        </g>
      </defs>
      <ellipse cy="183" rx="240" ry="64" fill="url(#halo)" />
      <QuietAgents />
      <g className="exhaust">
        <use href="#airflow" />
        <use href="#airflow" transform="scale(-1 1)" />
      </g>
      <rect
        x="-150"
        y="-33"
        width="300"
        height="196"
        rx="15"
        fill="#162621"
        stroke="url(#laptop-rim)"
        strokeWidth="3"
      />
      <rect x="-142" y="-25" width="284" height="180" rx="9" fill="#081b15" stroke="#5c806c" />
      <g className="laptop-load">
        {[-65, 65].map((x) => (
          <g key={x} transform={`translate(${x} 49)`}>
            <circle className="fan-heat" r="73" fill="url(#turbine)" />
            <circle r="48" stroke="#ffcd91" strokeDasharray="1 5" strokeWidth="4" />
            <circle r="42" stroke="#f1ca89" fill="#12241e" fillOpacity=".85" />
            <g className="rotor" fill="#ffca86">
              {Array.from({ length: 10 }, (_, i) => i * 36).map((angle) => (
                <use key={angle} href="#fan-blade" transform={`rotate(${angle})`} />
              ))}
            </g>
            <circle r="9" stroke="#ffda94" fill="#305046" strokeWidth="2" />
          </g>
        ))}
        <g stroke="#dbe8c7" strokeWidth="2" strokeLinejoin="round">
          <path d="M-122 126l4-11h16l4 11m-21-2h18q3 0 3 3v4q0 3-3 3h-18q-3 0-3-3v-4q0-3 3-3Z" />
          <path d="M-117 129h3m2 0h2" />
        </g>
        <use href="#storage-segments" stroke="#385547" />
        <use href="#storage-segments" stroke="url(#capacity)" clipPath="url(#used-space)" />
      </g>
      <QuietScreen />
      <path d="M-24-25h48v4q0 5-6 5h-36q-6 0-6-5Z" fill="#283f35" />
      <circle cy="-21" r="2" fill="#91af9f" />
      <g stroke="url(#laptop-rim)" strokeLinejoin="round">
        <path
          d="M-150 161H150L185 188Q185 198 168 198H-168Q-185 198-185 188Z"
          fill="#45655b"
          strokeWidth="2"
        />
        <path d="M-150 161H150L185 188H-185Z" fill="#729286" />
      </g>
      <path d="M-129 165H129L145 177H-145Z" fill="#213b32" />
      <path d="M-133 169H133M-139 173H139" stroke="#769484" />
      <path d="M-137 171H137" stroke="#769484" strokeWidth="12" strokeDasharray="1 13" />
      <path d="M-31 180H31L34 186H-34Z" fill="#a2bcaa" />
      <path d="M-30 189H30L26 193H-26Z" fill="#19342c" />
      <text className="disk-warning" y="243">
        Disk nearly full
      </text>
      <text className="space-recovered" y="243">
        Disk space reclaimed
      </text>
    </g>
  );
}

function Broom() {
  return (
    <g className="broom" strokeLinejoin="round" strokeLinecap="round">
      <defs>
        <linearGradient id="straw" x2="1" y2=".3">
          <stop stopColor="#e3a652" />
          <stop offset=".46" stopColor="#ffe99e" />
          <stop offset="1" stopColor="#cd813c" />
        </linearGradient>
      </defs>
      <path d="M0-51V-143" stroke="#ffe0a2" strokeWidth="10" />
      <path d="M2-51V-142" stroke="#b37c45" strokeWidth="4" />
      <circle cy="-142" r="2" fill="#573e2b" />
      <path
        d="M-14-47Q-13-61 0-61Q13-61 14-47L32-6Q5 5-36-5Q-19-24-14-47Z"
        fill="url(#straw)"
        stroke="#ffdf95"
        strokeWidth="2"
      />
      <path
        d="M-24-4Q-14-17-10-37M-12-2Q-6-21-5-38M-2-2L1-27M9-2L6-36M21-4L11-39"
        stroke="#aa652d"
        strokeWidth="2"
        opacity=".8"
      />
      <path
        d="M-15-49Q0-45 15-49L18-39Q0-34-18-39Z"
        fill="#256953"
        stroke="#adf6c3"
        strokeWidth="2"
      />
      <path d="M-17-33Q0-28 17-33" stroke="#875229" strokeWidth="2" />
    </g>
  );
}

function WorktreeLoad() {
  return (
    <g className="worktree-load">
      {branches.slice(0, 2).map((branch, i) => (
        <g key={branch}>
          <g
            transform={`scale(${i ? 1 : -1} 1)`}
            stroke={i ? "#8edfcc" : "#f4a47f"}
            strokeWidth="2"
          >
            <path d="M225-112C225-54 110-88 110-28" />
          </g>
          <text className="build-branch" x={i ? 225 : -225} y="-230">
            {branch}
          </text>
        </g>
      ))}
      {branches.slice(2).map((branch, i) => (
        <g key={branch} className={i ? "extra-build fourth" : "extra-build"}>
          <path
            d={i ? "M75-112Q75-72 38-28" : "M-75-112Q-75-72-38-28"}
            stroke="currentColor"
            strokeWidth="2"
          />
          <g transform={`translate(${i ? 75 : -75} -180)`}>
            <g className="old-worktree">
              <text className="build-branch" y="-50">
                {branch}
              </text>
              <g transform="scale(.7)">
                {[60, 45, 30, 15, 0].map((y) => (
                  <use key={y} href="#glass-layer" y={y} />
                ))}
                <BuildCost />
              </g>
              <g className="merged-badge">
                <rect
                  x="-53"
                  y="-19"
                  width="106"
                  height="33"
                  rx="16.5"
                  stroke="#bbeaa5"
                  fill="#13392e"
                />
                <text y="5">Merged</text>
              </g>
            </g>
            <g className="sweep-dust" fill="#ffd185">
              <circle cx="-24" cy="33" r="3" />
              <circle cx="2" cy="12" r="2" />
              <path d="M-7 43l4 4-4 4-4-4ZM25 20l5 5-5 5-5-5Z" />
              <path
                d="M-29 17Q-5 36 33 32M8 41Q25 44 43 37"
                stroke="#ffe39d"
                strokeWidth="1.8"
                fill="none"
                strokeLinecap="round"
              />
            </g>
          </g>
        </g>
      ))}
      <Broom />
      <Laptop />
    </g>
  );
}

function Worktree({ agent }: { agent: keyof typeof setupSteps }) {
  return (
    <g className="worktree">
      <ellipse cy="36" rx="131" ry="81" fill="url(#halo)" />
      <g className="shared-blocks">
        {[60, 45, 30, 15].map((y) => (
          <use key={y} href="#glass-layer" y={y} />
        ))}
      </g>
      <use className="source-layer" href="#glass-layer" y="12" />
      <g className="source-code">
        <path
          d="M-13-7 -26 2 -13 11M13-7 26 2 13 11M5-12 -5 16"
          stroke="currentColor"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <text y="99">Worktree</text>
      </g>
      <g className="missing-deps">
        <path
          d={diamond}
          transform="translate(0 -20)"
          fill="#112d21"
          fillOpacity=".87"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeDasharray="4 5"
        />
        <path
          d="M-8 -29 8 -13M8 -29 -8 -13"
          stroke="currentColor"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <text y="121">{agent === "claude" ? "No packages" : "No .env"}</text>
      </g>
      <g className="repeat-setup">
        {setupSteps[agent].map(([tool, cmd, fill], i) => (
          <g key={tool} transform={`translate(-104 ${i * 35 - 53})`} color={fill}>
            <g className={tool === "proto" ? "install-action codegen" : "install-action"}>
              <SetupIcon kind={tool} />
              <text x="36" y="18" textAnchor="start">
                {cmd}
              </text>
            </g>
          </g>
        ))}
        {agent === "codex" && (
          <g className="tool-error" transform="translate(-104 -18)">
            <g className="tool-branches" stroke="#88b8ac" strokeWidth="1.6" strokeLinecap="round">
              <path pathLength="1" d="M12 -7V12H29" />
              <path pathLength="1" d="M12 12V39Q12 47 20 47H29" />
            </g>
            <g className="tool-message">
              <g stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <circle cx="45" cy="12" r="9" />
                <path d="M42 9l6 6m0-6-6 6" />
              </g>
              <text x="64" y="18" textAnchor="start">
                command not found
              </text>
            </g>
            <g className="shell-status">
              <path
                d="M37 40l7 7-7 7m10 0h8"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <text x="64" y="53" textAnchor="start">
                Nix shell inactive
              </text>
            </g>
          </g>
        )}
      </g>
      <BuildCost />
      <text className="build-label" y="149">
        Local build
      </text>
    </g>
  );
}

const projectCurve = "M0 156C0 88 150 138 150 55";

function GitGraph() {
  return (
    <svg
      className="git-graph"
      viewBox="-300 -270 600 540"
      aria-hidden="true"
      fill="none"
      textAnchor="middle"
    >
      <Engraving />
      <WorktreeLoad />
      <g className="git-history" stroke="#a2d8af">
        <path d="M0 -240V159" strokeDasharray="2 7" />
        {[-195, -112, -29, 54].map((y) => (
          <use key={y} href="#commit-node" y={y} color="#7caf90" />
        ))}
      </g>
      {(["claude", "codex"] as const).map((agent, i) => (
        <g key={agent} className={`git-lane ${agent}`}>
          <g transform={`scale(${i ? 1 : -1} 1)`}>
            <g className="lane-paths" stroke="currentColor" strokeWidth="2">
              <g className="project-track">
                <mask
                  id={`grow-${agent}`}
                  maskUnits="userSpaceOnUse"
                  x="-4"
                  y="51"
                  width="158"
                  height="110"
                >
                  <path
                    className="curve-reveal"
                    d={projectCurve}
                    pathLength="1"
                    stroke="white"
                    strokeWidth="6"
                    strokeDasharray="1"
                  />
                </mask>
                <path d={projectCurve} strokeDasharray="2 5" mask={`url(#grow-${agent})`} />
                <path className="track-light" d={projectCurve} pathLength="1" />
              </g>
              <g className="shared-track">
                <use href="#single-track" />
                <use className="track-light" href="#single-track" />
              </g>
              <g className="setup-track">
                <use href="#setup-track" />
                <use className="track-light" href="#setup-track" />
              </g>
              <g className="split-track">
                <use href="#branch-track" />
                <use className="track-light" href="#branch-track" />
              </g>
            </g>
          </g>
          <g className="agent-column">
            <g className="agent-badge">
              <circle cy="-194" r="95" fill="url(#halo)" />
              <circle
                cy="-194"
                r="51"
                stroke="currentColor"
                opacity=".7"
                strokeDasharray="1 7"
                strokeWidth="3"
              />
              <circle cy="-194" r="43" stroke="currentColor" fill="#0c211b" strokeOpacity=".8" />
              <circle cy="-194" r="39" fill="url(#glass-face)" opacity=".55" />
              <g filter={i ? "url(#agent-white)" : undefined}>
                <image
                  href={`/agents/${agent}.svg`}
                  x={i ? -38 : -24}
                  y={-194 - (i ? 38 : 24)}
                  width={i ? 76 : 48}
                  height={i ? 76 : 48}
                />
              </g>
              <text y="-112">{i ? "Codex" : "Claude Code"}</text>
              <g className="assignment">
                <path
                  d={
                    i
                      ? "M-101-89a10 4 0 1 0 20 0a10 4 0 1 0-20 0v15a10 4 0 0 0 20 0v-15m-20 7a10 4 0 0 0 20 0"
                      : "M-73-86a6 6 0 1 1-12 0a6 6 0 1 1 12 0l11 11m-5-5 4-4m-1 7 3-3"
                  }
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <text x="16" y="-75">
                  {i ? "Fix the cache key" : "Add passkeys"}
                </text>
              </g>
              <g className="branch-name">
                <use href="#branch-icon" x={i ? -64 : -70} y="-85" />
                <text className="git-ref" x="14" y="-79">
                  {branches[i]}
                </text>
              </g>
            </g>
            <g className="lane-commits">
              <use href="#commit-node" y="-53" />
              <use href="#commit-node" y="9" />
              <use href="#commit-node" y="32" />
            </g>
            <Worktree agent={agent} />
          </g>
        </g>
      ))}
      <Bloom />
      <PrepareImage />
      <ReadyClones />
      <g className="git-base">
        <g className="git-mark">
          <circle className="branch-switch" r="52" stroke="currentColor" strokeWidth="1.5" />
          <ellipse rx="168" ry="118" fill="url(#halo)" />
          <use href="#glass-layer" y="16" />
          <image href="/git.png" x="-39" y="-52" width="78" height="78" />
        </g>
        <g className="golden-source">
          <circle r="100" fill="url(#halo)" />
          <circle r="45" fill="#10261c" stroke="#e9d67d" />
          <circle r="39" fill="url(#bulb-fill)" stroke="#fff9be" />
          <circle r="33" stroke="#8e651b" strokeOpacity=".6" strokeDasharray="1 3" />
          <g transform="translate(-23 -23)">
            <Mark size={46} />
          </g>
          <text className="image-label" y="73">
            Golden image
          </text>
          <BuildComparison />
          <ImageRefresh />
        </g>
        <g className="head-ref">
          <text className="head-before" y="111">
            HEAD → feat/login
          </text>
          <g className="head-after" transform="translate(16 0)">
            <text y="111">HEAD → fix/cache</text>
            <path
              d="M-128 91 -116 113H-140Z"
              stroke="#ffb492"
              strokeLinejoin="round"
              strokeWidth="1.8"
            />
            <path d="M-128 99v5m0 4v.5" stroke="#ffb492" strokeLinecap="round" strokeWidth="2" />
          </g>
        </g>
        <text className="project-ref" y="99">
          Your project
        </text>
        <text className="main-ref" y="99">
          main
        </text>
      </g>
    </svg>
  );
}

export function ColdStart() {
  const story = steps();
  return (
    <>
      <section className="opening" aria-label="Why Clove">
        <div className="intro-green" aria-hidden="true" />
        <div className="intro-vignette" aria-hidden="true" />
        {story.map(({ id, title, em, body }, i) => (
          <div className="story-beat" data-beat={id} key={id} hidden={i !== 0}>
            <h2>
              {id === "cost" && (
                <span className="build-question" aria-hidden="true">
                  What does <em>one build cost?</em>
                </span>
              )}
              {id === "meet" ? (
                <span className="meet-name">
                  {title}{" "}
                  <span className="wordmark">
                    <Mark size={39} />
                    <span>clove</span>
                  </span>
                </span>
              ) : (
                <span>
                  {title} <em>{em}</em>
                </span>
              )}
            </h2>
            <p>{body}</p>
          </div>
        ))}
        <div className="story-controls">
          <button type="button" className="play-intro" aria-label="Pause intro">
            <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true">
              <path className="pause" d="M3 2h3v12H3zM10 2h3v12h-3z" />
              <path className="play" d="M3 1l11 7-11 7z" />
            </svg>
          </button>
          <div className="story-timeline">
            {story.map(({ id, title, em, actionMs }, i) => (
              <button
                type="button"
                key={id}
                aria-current={i === 0 ? "step" : undefined}
                aria-label={`${title} ${em}`}
                data-jump={id}
                data-ms={introLeadMs + actionMs + (i === 0 ? vignetteMs : 0)}
              >
                <i />
              </button>
            ))}
          </div>
          {import.meta.env.DEV && (
            <>
              <input
                type="range"
                className="intro-scrub"
                min="0"
                step="1"
                defaultValue="0"
                aria-label="Scrub intro"
                title="← → Frame · Shift + ← → 0.1s · ↑ ↓ Scene · Space Play / Pause"
              />
              <span className="intro-clock">
                <input
                  type="text"
                  inputMode="decimal"
                  className="intro-time"
                  aria-label="Time in seconds"
                  title="Enter seconds and press Return"
                />
                <span className="intro-duration" />
              </span>
            </>
          )}
          <button type="button" className="skip-intro">
            <span className="skip-label">Skip to Clove</span>
            <span className="explore-label">Explore Clove</span> <span aria-hidden="true">→</span>
          </button>
        </div>
      </section>
      <GitGraph />
    </>
  );
}

export function Replay() {
  return (
    <button type="button" className="replay-intro">
      <svg
        aria-hidden="true"
        viewBox="0 0 20 20"
        width="15"
        height="15"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M3 9a7 7 0 1 1 1.5 5M3 4v5h5" />
      </svg>{" "}
      Replay intro
    </button>
  );
}
