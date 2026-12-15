import type { ReactNode } from "react";
import { Blade } from "./LeafArt";

function Illustration({ chart }: { chart: boolean }) {
  return (
    <svg className="reference-art" viewBox="0 0 310 180" aria-hidden="true" fill="none">
      <defs>
        <linearGradient id="tissue" x1="0" x2=".95" y1=".15" y2=".9">
          <stop stopColor="#ccffa1" stopOpacity=".84" />
          <stop offset=".5" stopColor="#56d899" stopOpacity=".48" />
          <stop offset="1" stopColor="#146942" stopOpacity=".35" />
        </linearGradient>
        <Blade feature="worktrees" />
      </defs>
      {chart ? (
        <>
          <path
            d="M12 30H296M12 70H296M12 110H296"
            stroke="#a9dfa4"
            strokeDasharray="1 6"
            opacity=".4"
          />
          <path d="M12 150H296" stroke="#a9dfa4" opacity=".45" />
          {[0.28, 0.43, 0.59, 0.76].map((scale, i) => (
            <g key={scale} transform={`translate(${29 + i * 73} 150)`}>
              <use
                href="#blade-worktrees"
                color={i === 3 ? "#c5f47c" : "#085138"}
                transform={`rotate(12) scale(${scale})`}
              />
              <circle r="3" fill="#edcf72" />
            </g>
          ))}
        </>
      ) : (
        <>
          <path d="M10 90H292M155 8V172" stroke="#a9dfa4" strokeDasharray="1 6" opacity=".4" />
          <path
            d="M20 90H146M80 90C120 90 107 30 154 30M80 90C120 90 107 150 154 150"
            stroke="#8bd89a"
            strokeWidth="1.5"
          />
          <circle cx="20" cy="90" r="13" stroke="#edcf72" opacity=".5" />
          <circle cx="20" cy="90" r="8" fill="#edcf72" />
          <circle cx="80" cy="90" r="4" fill="#112d20" stroke="#bafac0" />
          <use
            href="#blade-worktrees"
            color="#0b533c"
            transform="translate(154 30) rotate(81) scale(.45)"
          />
          <use
            href="#blade-worktrees"
            color="#bbf375"
            transform="translate(146 90) rotate(89) scale(.76)"
          />
          <use
            href="#blade-worktrees"
            color="#0b533c"
            transform="translate(154 150) rotate(97) scale(.45)"
          />
        </>
      )}
    </svg>
  );
}

export function ReferenceHead({
  title,
  chart = false,
  children,
}: {
  title: ReactNode;
  chart?: boolean;
  children: ReactNode;
}) {
  return (
    <header className="reference-head">
      <div>
        <h1>{title}</h1>
        <p>{children}</p>
      </div>
      <Illustration chart={chart} />
    </header>
  );
}
