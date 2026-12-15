import type { CSSProperties, ReactNode } from "react";
import { ColdStart, introLeadMs, Replay, vignetteMs } from "./ColdStart";
import { Blade, bladeIconTransform, blades, LeafIcon } from "./LeafArt";
import { AgentOverview, Experiments, Management, Review, SetupOverview, WarmImage } from "./Scenes";
import { LeafDetail, primaryReach, Sprouts } from "./Sprouts";
import * as topics from "./Topics";
import { Mark } from "./visuals";

const features = [
  {
    label: "Worktrees",
    id: "worktrees",
    topics: topics.worktrees,
    href: "#golden",
    Scene: WarmImage,
    title: "A warm start on every branch",
    body: "Each worktree shares unchanged files with one prepared image. Only the blocks you write take additional space.",
    command: "clove new feat/login",
    link: "See the numbers",
    icon: "M5 8v8m0-3c8 0 14 0 14-5M8 5a3 3 0 1 1-6 0 3 3 0 0 1 6 0m0 14a3 3 0 1 1-6 0 3 3 0 0 1 6 0M22 5a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
  },
  {
    label: "Agents",
    id: "agent",
    topics: topics.agents,
    href: "#agents",
    Scene: AgentOverview,
    title: "One worktree per agent",
    body: "Run Claude Code and Codex in parallel on separate branches. Follow both sessions and pick up where either agent left off.",
    command: "clove new fix/cache -x codex",
    link: "Explore integrations",
    icon: "M8 8l4 4-4 4m6 0h3M5 4h14q3 0 3 3v10q0 3-3 3H5q-3 0-3-3V7q0-3 3-3Z",
  },
  {
    label: "Setup",
    id: "setup",
    topics: topics.setup,
    href: "/docs/configuration/",
    Scene: SetupOverview,
    title: "Set up once, reuse everywhere",
    body: "Clove detects tools like uv, Go, Cargo and pnpm, even in nested projects. Add your own steps for builds and code generation.",
    command: "clove init",
    link: "Explore repo setup",
    icon: "M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0m7 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0",
  },
  {
    label: "Reviews",
    id: "prs",
    topics: topics.reviews,
    href: "#surfaces",
    Scene: Review,
    title: "From failing check to session",
    body: "See what needs attention on each pull request and resume the agent session that worked on it.",
    command: "clove prs",
    link: "See the app",
    icon: "M5 7v10M8 5a3 3 0 1 1-6 0 3 3 0 0 1 6 0m0 14a3 3 0 1 1-6 0 3 3 0 0 1 6 0m14 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0M19 16V9q0-4-4-4h-3m3-3-3 3 3 3",
  },
  {
    label: "Experiments",
    id: "forks",
    topics: topics.experiments,
    href: "/workflows/#fork",
    Scene: Experiments,
    title: "Try a change, keep a way back",
    body: "Checkpoint your work, fork it to test alternatives and compare the results. Rewind if you prefer the original. Forks and checkpoints are experimental.",
    command: "clove checkpoints feat-login",
    link: "Try an experiment",
    icon: "M5 8v1q0 3 3 3h8q3 0 3-3V8m-7 4v4M8 5a3 3 0 1 1-6 0 3 3 0 0 1 6 0m14 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0m-7 14a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
  },
  {
    label: "Management",
    id: "cleanup",
    topics: topics.management,
    href: "/docs/commands/#groups",
    Scene: Management,
    title: "Keep track of every worktree",
    body: "Group related branches, find a running server and see what’s taking up disk space. Prune worktrees once their PRs merge.",
    command: "clove groups",
    link: "Manage worktrees",
    icon: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  },
] as const;

export function LeafMark({ feature }: { feature: (typeof features)[number]["id"] }) {
  return (
    <svg className="leaf-mark" width="46" height="46" viewBox="-50 -50 100 100" aria-hidden="true">
      {features.map(({ id }, index) => (
        <use
          key={id}
          href={`#blade-${id}`}
          transform={`rotate(${index * 60}) scale(.212) translate(0 -45)`}
          color={id === feature ? "#c6f368" : "#286042"}
          opacity={id === feature ? 1 : 0.45}
        />
      ))}
      <circle r="7" fill="#e9ce76" />
    </svg>
  );
}

function LeafDefinitions() {
  return (
    <svg aria-hidden="true" width="0" height="0" className="absolute">
      <defs>
        <linearGradient id="leaf-glass" x1=".3" y1="0" x2=".65" y2="1">
          <stop stopColor="#5caa87" stopOpacity=".42" />
          <stop offset=".46" stopColor="#073e30" stopOpacity=".59" />
          <stop offset="1" stopColor="#03291e" stopOpacity=".72" />
        </linearGradient>
        <linearGradient id="leaf-rim" x1=".25" y1="0" x2=".75" y2="1">
          <stop stopColor="#f1ffd8" stopOpacity=".84" />
          <stop offset=".55" stopColor="#d2ffce" stopOpacity=".24" />
          <stop offset="1" stopColor="#b2f6c0" stopOpacity=".5" />
        </linearGradient>
        <linearGradient id="tissue" x1="0" x2="0.9" y1="0.2" y2="0.9">
          <stop stopColor="#b6ffab" stopOpacity=".84" />
          <stop offset=".35" stopColor="#56d899" stopOpacity=".52" />
          <stop offset=".67" stopColor="#087751" stopOpacity=".35" />
          <stop offset="1" stopColor="#7fde88" stopOpacity=".7" />
        </linearGradient>
        {features.map(({ id }) => (
          <Blade key={id} feature={id} />
        ))}
        <radialGradient id="pollen-light">
          <stop stopColor="#fffcc2" />
          <stop offset=".18" stopColor="#ffed89" />
          <stop offset=".28" stopColor="#ffdb6e" stopOpacity=".4" />
          <stop offset="1" stopColor="#ffdb6e" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="bulb-fill" cx=".35" cy=".2" r=".8">
          <stop stopColor="#fff4b6" />
          <stop offset="1" stopColor="#bc8d33" />
        </radialGradient>
      </defs>
    </svg>
  );
}

function LeafPlate() {
  return (
    <svg className="engraving" viewBox="-300 -270 600 540" aria-hidden="true">
      <g fill="none" stroke="#b1ecb6">
        <circle r="219" opacity=".25" strokeDasharray="1 6" />
        <circle r="189" opacity=".12" />
        <circle r="107" opacity=".25" strokeDasharray="1 5" />
        {features.map(({ id }, i) => (
          <g key={id} transform={`rotate(${i * 60 + 30})`}>
            <path d="M0 -46 Q-6 -144 0 -208" opacity=".22" />
            <path d="M-5 -189h10M0 -184v-10" opacity=".66" />
            <circle className={`tick-${i}`} cy="-219" r="2" fill="#cae9bb" opacity=".7" />
            <path d="M-23 -43 Q-38 -99 0 -150 Q37 -98 23 -43" opacity=".23" />
          </g>
        ))}
      </g>
      <g className="pollen" fill="url(#pollen-light)">
        {features.map(({ id }, i) => (
          <g key={id} transform={`rotate(${i * 60 + 30})`}>
            <circle r="7" cx="-7" cy="-109" style={{ animationDelay: `${-i * 2.7}s` }} />
            <circle r="4.5" cx="16" cy="-164" style={{ animationDelay: `${-i * 3.4 - 1.8}s` }} />
          </g>
        ))}
      </g>
      <g className="bulb">
        <circle className="core" r="43" fill="#10261c" stroke="#e9d67d" strokeOpacity=".65" />
        <circle r="38" fill="url(#bulb-fill)" stroke="#fff9be" />
        <circle r="32" fill="none" stroke="#8e651b" strokeOpacity=".6" strokeDasharray="1 3" />
        <g
          transform="translate(-23 -23)"
          style={{ "--ink": "#173621", "--bottle": "#815f1f" } as CSSProperties}
        >
          <Mark size={46} />
        </g>
      </g>
    </svg>
  );
}

export function Leaves({ children }: { children: ReactNode }) {
  return (
    <fieldset
      className="botanical wrap"
      data-scene="agents"
      style={{ "--reading": `${introLeadMs}ms`, "--vignette": `${vignetteMs}ms` } as CSSProperties}
    >
      <legend className="sr-only">Explore Clove features</legend>
      <LeafDefinitions />
      <input
        className="sr-only"
        type="radio"
        name="feature"
        id="overview"
        aria-label="Clove overview"
        aria-controls="introduction"
        defaultChecked
      />
      <label className="plant" htmlFor="overview">
        <span className="sr-only">Clove overview</span>
        <LeafPlate />
      </label>
      {children}
      <ColdStart />
      {features.map((feature, i) => {
        const { id, label, icon, topics } = feature;
        const angle = i * 60;
        const rad = (angle * Math.PI) / 180;
        return (
          <div key={id} className="leaf-group" data-side={["n", "ne", "se", "s", "sw", "nw"][i]}>
            <input
              className="sr-only"
              type="radio"
              name="feature"
              id={`select-${id}`}
              aria-controls={`about-${id}`}
              aria-label={label}
              aria-describedby={`description-${id}`}
            />
            <label
              htmlFor={`select-${id}`}
              className="specimen primary"
              style={{ "--order": i, "--reach": `${primaryReach}px` } as CSSProperties}
            >
              <svg viewBox="-300 -270 600 540" aria-hidden="true">
                <g transform={`rotate(${angle})`}>
                  <path
                    className="primary-stem"
                    d={`M0-42C4-51-4-60 0-${46 + primaryReach}`}
                    fill="none"
                    stroke="#bce58a"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                  <g className="blade">
                    <use href={`#blade-${id}`} y="-45" />
                    <path
                      className="vein-light"
                      d={blades[id].rib}
                      transform="translate(0 -45)"
                      pathLength="100"
                      fill="none"
                      stroke="#fff9af"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeDasharray="14 120"
                    />
                    <g transform={bladeIconTransform(id, angle, -45)}>
                      <LeafIcon icon={icon} />
                    </g>
                  </g>
                </g>
              </svg>
              <span
                style={{
                  left: `var(--label-x, ${50 + 35 * Math.sin(rad)}%)`,
                  top: `var(--label-y, ${50 - (i % 3 ? 58 : 45) * Math.cos(rad)}%)`,
                }}
              >
                {label}
              </span>
            </label>
            <LeafDetail topic={feature} order={i + 1} total={features.length} />
            <Sprouts feature={id} parent={label} topics={topics} index={i} />
          </div>
        );
      })}
      <div className="leaf-hint">
        <svg
          aria-hidden="true"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinejoin="round"
        >
          <path d="M5 4 21 11 14 13 12 21Z" />
        </svg>
        <span className="main-hint">Select a leaf to explore</span>
        <span className="topic-hint">Select a smaller leaf for details</span>
        <Replay />
      </div>
    </fieldset>
  );
}
