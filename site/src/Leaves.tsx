import { type CSSProperties, Fragment, type ReactNode } from "react";
import { AgentPair, Fork, Prune, Review, Setup, WarmImage } from "./Scenes";
import { Mark } from "./visuals";

const features = [
  {
    label: "Worktrees",
    id: "worktrees",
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
    href: "#agents",
    Scene: AgentPair,
    title: "One worktree per agent",
    body: "Give Claude Code and Codex separate branches. Use each worktree’s port offset to run both dev servers at once.",
    command: "clove new fix/cache -x codex",
    link: "Explore integrations",
    icon: "M8 8l4 4-4 4m6 0h3M5 4h14q3 0 3 3v10q0 3-3 3H5q-3 0-3-3V7q0-3 3-3Z",
  },
  {
    label: "Setup",
    id: "setup",
    href: "#suggestions",
    Scene: Setup,
    title: "Learn from agent sessions",
    body: "Clove finds setup commands that agents repeat across worktrees. Review the evidence locally before adding a step.",
    command: "clove suggest",
    link: "Review an example",
    icon: "M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0m7 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0",
  },
  {
    label: "Pull requests",
    id: "prs",
    href: "#surfaces",
    Scene: Review,
    title: "From failing check to session",
    body: "See what needs attention on each pull request and resume the agent session that worked on it.",
    command: "clove prs",
    link: "See the app",
    icon: "M5 7v10M8 5a3 3 0 1 1-6 0 3 3 0 0 1 6 0m0 14a3 3 0 1 1-6 0 3 3 0 0 1 6 0m14 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0M19 16V9q0-4-4-4h-3m3-3-3 3 3 3",
  },
  {
    label: "Forks",
    id: "forks",
    href: "/workflows/#fork",
    Scene: Fork,
    title: "Try two approaches",
    body: "Fork the current state of a worktree, including local edits. Both forks start with the same files and evolve independently.",
    command: "clove fork feat-login login-passkey login-link",
    link: "Explore experimental forks",
    icon: "M5 8v1q0 3 3 3h8q3 0 3-3V8m-7 4v4M8 5a3 3 0 1 1-6 0 3 3 0 0 1 6 0m14 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0m-7 14a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
  },
  {
    label: "Cleanup",
    id: "cleanup",
    href: "/workflows/#cleanup",
    Scene: Prune,
    title: "Clean up after a merge",
    body: "Prune merged worktrees and keep local edits safe. Restore a removed worktree while it’s in the trash.",
    command: "clove prune",
    link: "Configure cleanup",
    icon: "M3 6h18M9 6V3h6v3m-10 0 1 13q0 2 2 2h8q2 0 2-2l1-13M10 10v7m4-7v7",
  },
] as const;

export function LeafMark({ feature }: { feature: (typeof features)[number]["id"] }) {
  return (
    <svg className="leaf-mark" width="46" height="46" viewBox="-50 -50 100 100" aria-hidden="true">
      {features.map(({ id }, index) => (
        <use
          key={id}
          href="#blade"
          transform={`rotate(${index * 60}) scale(.212) translate(0 -45)`}
          color={id === feature ? "#c6f368" : "#286042"}
          opacity={id === feature ? 1 : 0.45}
        />
      ))}
      <circle r="7" fill="#e9ce76" />
    </svg>
  );
}

function LeafPlate() {
  const shape = "M0 0C-66-22-70-95 4-174C10-133 104-42 0 0Z";
  return (
    <svg className="engraving" viewBox="-300 -270 600 540" aria-hidden="true">
      <defs>
        <linearGradient id="tissue" x1="0" x2="0.9" y1="0.2" y2="0.9">
          <stop stopColor="#b6ffab" stopOpacity=".84" />
          <stop offset=".35" stopColor="#56d899" stopOpacity=".52" />
          <stop offset=".67" stopColor="#087751" stopOpacity=".35" />
          <stop offset="1" stopColor="#7fde88" stopOpacity=".7" />
        </linearGradient>
        <g id="blade">
          <path d={shape} fill="currentColor" />
          <path d={shape} fill="url(#tissue)" stroke="#bafac0" strokeOpacity=".76" />
          {Array.from({ length: 37 }, (_, i) => {
            const t = i / 36;
            return (
              <path
                key={String(t)}
                fill="none"
                stroke={i % 4 ? "#d9ffd2" : "#ddff92"}
                strokeWidth={i % 4 ? 0.6 : 1.1}
                opacity={0.24 + 0.22 * Math.cos(t * 7)}
                d={`M0 0 C${-66 + 170 * t} ${-22 - 20 * t} ${-70 + 80 * t} ${-95 - 38 * t} 4-174`}
              />
            );
          })}
          <path
            d="M0 0 C 22 -41 -22 -74 4 -174"
            stroke="#f4ffe4"
            strokeWidth="1.25"
            opacity=".7"
            fill="none"
          />
        </g>
        <radialGradient id="bulb-fill" cx=".35" cy=".2" r=".8">
          <stop stopColor="#fff4b6" />
          <stop offset="1" stopColor="#bc8d33" />
        </radialGradient>
      </defs>
      <g fill="none" stroke="#b1ecb6">
        <circle r="219" opacity=".25" strokeDasharray="1 6" />
        <circle r="189" opacity=".12" />
        <circle r="107" opacity=".25" strokeDasharray="1 5" />
        {features.map(({ id }, i) => (
          <g key={id} transform={`rotate(${i * 60 + 30})`}>
            <path d="M0 -46 Q-6 -144 0 -208" opacity=".22" />
            <path d="M-5 -189h10M0 -184v-10" opacity=".66" />
            <circle cy="-219" r="2" fill="#cae9bb" opacity=".7" />
            <path d="M-23 -43 Q-38 -99 0 -150 Q37 -98 23 -43" opacity=".23" />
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
    <fieldset className="botanical wrap">
      <legend className="sr-only">Explore Clove features</legend>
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
      {features.map(({ id, label, icon, title, body, link, command, href, Scene }, i) => {
        const angle = i * 60;
        const rad = (angle * Math.PI) / 180;
        return (
          <Fragment key={id}>
            <input
              className="sr-only"
              type="radio"
              name="feature"
              id={`select-${id}`}
              aria-controls={`about-${id}`}
              aria-describedby={`description-${id}`}
            />
            <label
              htmlFor={`select-${id}`}
              className="specimen"
              style={{ "--order": i } as CSSProperties}
            >
              <svg viewBox="-300 -270 600 540" aria-hidden="true">
                <g transform={`rotate(${angle})`}>
                  <g className="blade">
                    <use href="#blade" y="-45" />
                    <g transform={`translate(0 -126) rotate(${-angle})`}>
                      <circle r="23" className="medallion" />
                      <path
                        d={icon}
                        transform="translate(-12 -12)"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.7"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </g>
                  </g>
                </g>
              </svg>
              <span
                style={{
                  left: `${50 + 40 * Math.sin(rad) * 1.12}%`,
                  top: `${50 - (i % 3 ? 49 : 45) * Math.cos(rad)}%`,
                }}
              >
                {label}
              </span>
            </label>
            <div className="leaf-detail" id={`about-${id}`}>
              <div>
                <div className="scene-nav">
                  <label htmlFor="overview">← Overview</label>
                  <span className="leaf-number">
                    0{i + 1} / 0{features.length} · {label}
                  </span>
                </div>
                <h2>{title}</h2>
              </div>
              <p id={`description-${id}`}>{body}</p>
              <Scene />
              <div className="leaf-example">
                <code>{command}</code>
                <a href={href}>
                  {link} <span aria-hidden="true">→</span>
                </a>
              </div>
            </div>
          </Fragment>
        );
      })}
      <div className="leaf-hint" aria-hidden="true">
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
        Select a leaf to explore
      </div>
    </fieldset>
  );
}
