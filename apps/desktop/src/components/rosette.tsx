import { memo, useId } from "react";
import { C_PATH, CLOVE_PATH } from "./glyph";

export function Rosette({ className }: { className?: string }) {
  return (
    <svg viewBox="-76 -58 152 116" aria-hidden="true" className={className}>
      <RosetteArt />
    </svg>
  );
}

export const RosetteArt = memo(function RosetteArt({ variant = "standalone" }: { variant?: "standalone" | "map" }) {
  const guides = variant === "standalone";
  const id = useId();
  const leaf = `${id}-leaf`;
  return (
    <g fill="none">
      <defs>
        <linearGradient id={`${id}-green`} x1="0" x2=".28" y1="0" y2="1">
          <stop stopColor="#c9fc9f" />
          <stop offset=".45" stopColor="#42ae73" />
          <stop offset="1" stopColor="#0d5037" />
        </linearGradient>
        <radialGradient id={`${id}-gold`} cx=".4" cy=".27" r=".7">
          <stop stopColor="#ffffc2" />
          <stop offset=".54" stopColor="#ffde6e" />
          <stop offset="1" stopColor="#e9a537" />
        </radialGradient>
        <radialGradient id={`${id}-halo`}>
          <stop offset=".22" stopColor="#fff19f" stopOpacity=".65" />
          <stop offset=".48" stopColor="#f8d055" stopOpacity=".2" />
          <stop offset="1" stopColor="#d2cd54" stopOpacity="0" />
        </radialGradient>
        <g id={leaf}>
          <path
            d="M0 -12C-18 -21 -7 -36 2 -51C12 -32 18 -24 0 -12Z"
            stroke="#bcefb0"
            strokeWidth=".55"
            fill={`url(#${id}-green)`}
          />
          {guides ? (
            Array.from({ length: 13 }, (_, i) => (
              <path
                key={String(i + 1)}
                d={`M0 -12C${-17 + i * 2.7} ${-21 - i * 0.26} ${-6 + i * 1.35} ${-36 + i * 0.3} 2 -51`}
                stroke={i === 6 ? "#feffad" : "#d4ffbe"}
                opacity={i === 6 ? ".95" : ".5"}
                strokeWidth={i === 6 ? ".65" : ".34"}
              />
            ))
          ) : (
            <path d="M0 -15 Q-2 -29 1 -45" stroke="#feffbf" strokeWidth=".7" opacity=".6" />
          )}
        </g>
      </defs>
      {guides && (
        <g stroke="currentColor" opacity=".42" strokeWidth=".55">
          <circle r="50" />
          <circle r="57" strokeDasharray="1 3" />
          <path d="M-70 0H70M0 -58V58M-49 -29L49 29M-49 29L49 -29" />
        </g>
      )}
      {[0, 60, 120, 180, 240, 300].map((angle) => (
        <g key={angle} transform={`rotate(${angle})`}>
          {guides && <circle cx="50" r="1.25" fill="currentColor" />}
          <use href={`#${leaf}`} />
        </g>
      ))}
      <g transform={guides ? undefined : "scale(1.34)"}>
        <circle r="32" fill={`url(#${id}-halo)`} />
        <circle r="13.4" fill="#10261c" stroke="#fae285" strokeWidth=".45" />
        <circle r="12" stroke="#ffe597" strokeWidth=".7" fill={`url(#${id}-gold)`} />
        <circle r="10.5" stroke="#8e651b" strokeOpacity=".6" strokeDasharray=".6 1.5" strokeWidth=".4" />
        <g transform="translate(-8 -8) scale(.16)">
          <path d={C_PATH} stroke="#143f28" strokeWidth="19" strokeLinecap="round" />
          <path d={CLOVE_PATH} transform="translate(53 51) rotate(16) scale(.33) translate(-50 -49)" fill="#b5771f" />
        </g>
      </g>
    </g>
  );
});
