import type { CSSProperties } from "react";
import { byOs, bytes, done } from "./bench/data";
import { Mark as Tool } from "./brand-icons";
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
      body: "Claude is adding passkeys while Codex fixes a caching bug.",
    },
    {
      id: "checkout",
      actionMs: 4100,
      title: "But they share",
      em: "a checkout.",
      body: (
        <>
          <span className="initial-action">Claude starts editing the login flow.</span>{" "}
          <span className="consequence">
            Codex switches branches. Claude’s edits land on the wrong one.
          </span>
        </>
      ),
    },
    {
      id: "worktrees",
      actionMs: 3300,
      title: "So, you give each agent",
      em: "a worktree.",
      body: "Each agent gets a separate directory and can switch branches independently.",
    },
    {
      id: "cold",
      actionMs: 3300,
      title: "But both worktrees",
      em: "start cold.",
      body: (
        <>
          Git brings the source code. Installed packages, generated files and your local{" "}
          <code>.env</code> stay behind.
        </>
      ),
    },
    {
      id: "setup",
      actionMs: 4700,
      title: "Each agent",
      em: "starts over.",
      body: "Claude sets up the web app and API. Codex figures out how to generate Go code from .proto files.",
    },
    {
      id: "tools",
      actionMs: 4100,
      title: "Codex can’t find",
      em: "buf.",
      body: "The Protobuf generator lives in the project’s Nix shell. Codex hasn’t loaded it.",
    },
    {
      id: "cost",
      actionMs: 3700,
      title: time ? `${time.toFixed(2)} seconds.` : "More time.",
      em: disk ? `${bytes(disk)} on disk.` : "More disk space.",
      body: (
        <>
          To check out and build <a href="/benchmarks/#repo-gitea">Gitea on macOS</a> in a fresh Git
          worktree.
        </>
      ),
    },
    {
      id: "pressure",
      actionMs: 6100,
      title: "You add",
      em: "more worktrees.",
      body: (
        <>
          <span className="initial-action">
            The fans spin up as your laptop builds the same project again. Each copy takes up space.
          </span>{" "}
          <span className="consequence">
            Even after you merge, you still have to clear out the old worktrees.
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
            Clove prepares one golden image. Its{" "}
            <span className="whitespace-nowrap">copy-on-write</span> clones reuse dependencies and
            spare your CPU a rebuild.
          </span>{" "}
          <span className="consequence">
            Clove copies <code>.env</code> and runs setup through direnv or mise. Now{" "}
            <code className="whitespace-nowrap">buf generate</code> works.
          </span>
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

function ReadyClones() {
  const leaves = ["worktrees", "setup", "agent", "cleanup"];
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
                <g transform={`translate(0 -79) rotate(${-angle})`}>
                  <circle r="19" fill="#143e2c" stroke="#d0ffa2" />
                  <path
                    d="M-8 0L-2 6 9-6"
                    stroke="#d3ffa6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="3"
                  />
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
      <path d="M-24-25h48v4q0 5-6 5h-36q-6 0-6-5Z" fill="#283f35" />
      <circle cy="-21" r="2" fill="#91af9f" />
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
          <text x={i ? 225 : -225} y="-230">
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
          <text x={i ? 75 : -75} y="-230">
            {branch}
          </text>
          <g transform={`translate(${i ? 75 : -75} -180) scale(.7)`}>
            {[60, 45, 30, 15, 0].map((y) => (
              <use key={y} href="#glass-layer" y={y} />
            ))}
            <BuildCost />
          </g>
        </g>
      ))}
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
            <g stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <circle cx="12" cy="12" r="10" />
              <path d="M9 9l6 6m0-6-6 6" />
            </g>
            <text x="36" y="18" textAnchor="start">
              command not found
            </text>
            <g className="shell-status">
              <path
                d="M4 40l7 7-7 7m10 0h8"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <text x="36" y="53" textAnchor="start">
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
                      ? "M-105-89a10 4 0 1 0 20 0a10 4 0 1 0-20 0v15a10 4 0 0 0 20 0v-15m-20 7a10 4 0 0 0 20 0"
                      : "M-83-86a6 6 0 1 1-12 0a6 6 0 1 1 12 0l11 11m-5-5 4-4m-1 7 3-3"
                  }
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <text x="15" y="-75">
                  {i ? "Fix the cache key" : "Add passkeys"}
                </text>
              </g>
              <g className="branch-name">
                <use href="#branch-icon" x="-66" y="-85" />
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
          <text y="73">Golden image</text>
          {time && disk && cloneTime && cloneDisk ? (
            <g className="clone-numbers">
              <text y="114">Gitea on macOS</text>
              <text y="145">
                {time.toFixed(2)} s → {cloneTime.toFixed(2)} s  ·  {bytes(disk)} →{" "}
                {bytes(cloneDisk)}
              </text>
            </g>
          ) : null}
        </g>
        <g className="head-ref">
          <text className="head-before" y="111">
            HEAD → feat/login
          </text>
          <g className="head-after">
            <text y="111">HEAD → fix/cache</text>
            <path
              d="M-112 91 -100 113H-124Z"
              stroke="#ffb492"
              strokeLinejoin="round"
              strokeWidth="1.8"
            />
            <path d="M-112 99v5m0 4v.5" stroke="#ffb492" strokeLinecap="round" strokeWidth="2" />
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
        <div className="intro-vignette" aria-hidden="true" />
        {story.map(({ id, title, em, body }, i) => (
          <div className="story-beat" data-beat={id} key={id} hidden={i !== 0}>
            <h2>
              {title} <em>{em}</em>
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
