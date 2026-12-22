import type { CSSProperties } from "react";
import { bladeIconTransform } from "./LeafArt";

function QuietAgents() {
  const shoots = [
    ["claude", "worktrees", -96, -100, -42, 0.9, "#38b67d", 38],
    ["codex", "setup", 96, -100, 42, 0.9, "#83cc63", 60],
    ["pi", "agent", -33, -115, -15, 0.82, "#a1dd65", 63],
    ["agy", "prs", 33, -115, 15, 0.82, "#8fd664", 42],
    ["opencode", "cleanup", -168, -70, -74, 0.77, "#64c66b", 32],
    ["t3-code", "forks", 168, -70, 74, 0.77, "#35af7a", 39],
  ] as const;
  return (
    <g className="quiet-agents">
      {shoots.map(([agent, leaf, x, y, angle, scale, color, size], i) => (
        <g
          key={agent}
          style={
            {
              "--grow": `${1340 + i * 320}ms`,
              "--sprout": `${420 + [1, 2, 0, 0, 3, 4][i] * 115}ms`,
            } as CSSProperties
          }
        >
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
                    href={`${import.meta.env.BASE_URL}agents/${agent}.svg`}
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

export function Laptop({ quiet = false }: { quiet?: boolean }) {
  return (
    <g className="laptop">
      <defs>
        <filter id="agent-white" colorInterpolationFilters="sRGB">
          <feFlood floodColor="white" />
          <feComposite in2="SourceAlpha" operator="in" />
        </filter>
        <radialGradient id="halo">
          <stop stopColor="#96efb1" stopOpacity=".18" />
          <stop offset="1" stopColor="#cdffdc" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="laptop-rim">
          <stop stopColor="#648576" />
          <stop offset=".08" stopColor="#d2e8c1" />
          <stop offset=".5" stopColor="#81a898" />
          <stop offset=".92" stopColor="#e2ecbd" />
          <stop offset="1" stopColor="#537367" />
        </linearGradient>
        {!quiet && (
          <>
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
          </>
        )}
      </defs>
      <ellipse cy="183" rx="240" ry="64" fill="url(#halo)" />
      <QuietAgents />
      {!quiet && (
        <g className="exhaust">
          <use href="#airflow" />
          <use href="#airflow" transform="scale(-1 1)" />
        </g>
      )}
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
      {!quiet && (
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
      )}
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
      {!quiet && (
        <>
          <text className="disk-warning" y="243">
            Disk nearly full
          </text>
          <text className="space-recovered" y="243">
            Disk space reclaimed
          </text>
        </>
      )}
    </g>
  );
}
