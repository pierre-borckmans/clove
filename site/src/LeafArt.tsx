import { CLOVE_PATH } from "./visuals";

type Outline = [number, number, number, number];

export const blades = {
  worktrees: {
    center: [-1.5, -76],
    left: [-66, -22, -70, -95],
    right: [104, -42, 10, -133],
    rib: "M0 0C22-41-22-74 4-174",
    motif: "M-4.3-103Q-19-115-17-138M-4.35-120Q-12-131-10-149M5.6-37Q22-49 23-68",
    threads: 36,
    accent: 4,
  },
  agent: {
    center: [3.3, -76.9],
    left: [-74, -33, -34, -125],
    right: [77, -30, 54, -87],
    rib: "M0 0C-15-58 26-99 4-174",
    motif: "M0 0C-26-61 24-105 4-174M0 0C-4-55 28-91 4-174",
    threads: 30,
    accent: 6,
  },
  setup: {
    center: [-1.1, -80.1],
    left: [-62, -26, -79, -111],
    right: [90, -37, 41, -111],
    rib: "M0 0C15-53-16-113 4-174",
    motif: "M-2-104Q16-110 21-138M-2.86-120Q10-126 14-152M4.2-31Q-19-36-30-63M4-44Q-12-51-20-72",
    threads: 34,
    accent: 5,
  },
  prs: {
    center: [0.7, -76.7],
    left: [-80, -35, -42, -112],
    right: [84, -35, 38, -110],
    rib: "M0 0Q-5-81 4-174",
    motif: "M0 0Q-26-81 4-174M0 0Q24-81 4-174",
    threads: 32,
    accent: 4,
  },
  forks: {
    center: [-2.6, -77.7],
    left: [-66, -25, -72, -88],
    right: [89, -41, 18, -143],
    rib: "M0 0C32-57-34-98 4-174",
    motif: "M-6-103Q-23-119-16-139M-8-119Q-15-129-11-149M8.9-39Q23-50 25-71",
    threads: 30,
    accent: 5,
  },
  cleanup: {
    center: [6.1, -77],
    left: [-76, -34, -33, -119],
    right: [92, -43, 59, -89],
    rib: "M0 0C-23-37 33-109 4-174",
    motif: "M10.25-105Q24-119 23-141M12.2-122Q19-132 15-151M-5-33Q-21-46-21-67",
    threads: 36,
    accent: 6,
  },
} satisfies Record<
  string,
  {
    center: [number, number];
    left: Outline;
    right: Outline;
    rib: string;
    motif: string;
    threads: number;
    accent: number;
  }
>;

const iconPull = 0.16;

export function bladeIconTransform(feature: keyof typeof blades, angle: number, offsetY = 0) {
  const [x, y] = blades[feature].center;
  return `translate(${x * (1 - iconPull)} ${y * (1 - iconPull) + offsetY}) rotate(${-angle})`;
}

export function LeafIcon({ icon, small = false }: { icon: string; small?: boolean }) {
  return (
    <g className={small ? "bud-icon" : "blade-icon"}>
      <circle r={small ? 16.5 : 23} className="medallion" />
      <path
        d={icon}
        transform="translate(-12 -12)"
        fill="none"
        stroke="#f1ffe6"
        strokeWidth={small ? 1.9 : 1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  );
}

export function BranchLeaf({ index, count }: { index: number; count: number }) {
  return (
    <svg aria-hidden="true" className="branch-leaf">
      {index < count - 1 && <line x1="0" x2="0" y1="0" y2="100%" />}
      <g className="branch-shoot">
        <path vectorEffect="non-scaling-stroke" d="M0 0 C0 19 10 27 19 25" />
        <g transform="translate(19 25) rotate(67) scale(.17)">
          <use href={index % 2 ? "#blade-forks" : "#blade-agent"} />
        </g>
      </g>
    </svg>
  );
}

export function Blade({ feature }: { feature: keyof typeof blades }) {
  const { left, right, rib, motif, threads, accent } = blades[feature];
  const shape = `M0 0C${left} 4-174C${right[2]} ${right[3]} ${right[0]} ${right[1]} 0 0Z`;
  return (
    <g id={`blade-${feature}`}>
      <path d={shape} fill="currentColor" />
      <path d={shape} fill="url(#tissue)" stroke="#bafac0" strokeOpacity=".76" />
      <g fill="none" strokeLinecap="round">
        {Array.from({ length: threads - 1 }, (_, index) => {
          const i = index + 1;
          const t = i / threads;
          const curve = left.map((n, j) => (n + (right[j] - n) * t).toFixed(1));
          const bright = i % accent === 0;
          return (
            <path
              key={String(t)}
              stroke={bright ? "#ddff92" : "#d9ffd2"}
              strokeWidth={bright ? 1.1 : 0.6}
              opacity={(0.24 + 0.22 * Math.cos(t * 7)).toFixed(2)}
              d={`M0 0C${curve} 4-174`}
            />
          );
        })}
        <path d={motif} stroke="#dcffa8" opacity=".57" strokeWidth="1.05" />
        <path d={rib} stroke="#f4ffe4" strokeWidth="1.25" opacity=".7" />
      </g>
    </g>
  );
}

const budCenterY = 55;
export const budRoot = 86 - budCenterY;

const buds = [
  {
    center: [50, 54.6],
    shape: CLOVE_PATH,
    veins: "M50 10Q38 50 50 86M50 10Q18 74 50 86M50 10Q81 68 50 86",
  },
  {
    center: [50.8, 56.3],
    shape: "M53 8C60 35 81 62 67 79C60 90 38 90 32 77C22 55 42 38 53 8Z",
    veins:
      "M53 9C60 35 39 61 50 86M53 9C50 40 23 62 50 86M53 9C68 41 72 69 50 86M53 9C61 47 62 66 50 86",
  },
  {
    center: [50.2, 55.5],
    shape: "M46 8C58 26 79 53 71 73C64 92 32 90 29 73C24 46 46 28 46 8Z",
    veins:
      "M46 9C37 36 62 59 50 86M46 9C61 33 83 63 50 86M46 9C44 34 19 63 50 86M48 33Q55 31 58 26M52 73Q43 73 37 63",
  },
  {
    center: [50.1, 55.3],
    shape: "M51 8C57 28 73 42 69 69C66 94 32 90 30 71C27 42 47 28 51 8Z",
    veins: "M51 10Q58 47 50 86M51 10Q19 60 50 86M51 10Q78 58 50 86M51 10Q35 55 50 86",
  },
];
export function Bud({ index, angle, icon }: { index: number; angle: number; icon: string }) {
  const {
    shape,
    veins,
    center: [x, y],
  } = buds[index];
  const iconX = x + (50 - x) * iconPull;
  const iconY = y + (86 - y) * iconPull;
  return (
    <g transform={`translate(-50 -${budCenterY})`}>
      <path d={shape} fill="currentColor" stroke="#aeeba6" strokeWidth="1.3" />
      <path d={shape} fill="url(#tissue)" opacity=".55" />
      <path d={veins} fill="none" stroke="#e5ffef" strokeWidth=".65" opacity=".3" />
      <g transform={`translate(${iconX} ${iconY}) rotate(${-angle})`}>
        <LeafIcon icon={icon} small />
      </g>
    </g>
  );
}
