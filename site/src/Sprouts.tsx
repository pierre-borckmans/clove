import { type CSSProperties, Fragment } from "react";
import { Bud } from "./LeafArt";
import type { Topic } from "./Topics";

export const primaryReach = 26;

const diagonal = [
  { x: 478, y: 194, labelX: 485, labelY: 146, angle: 44, curve: "C422 305 421 249 478 194" },
  { x: 532, y: 285, labelX: 532, labelY: 250, angle: 77, curve: "C437 332 461 301 532 285" },
  { x: 526, y: 378, labelX: 528, labelY: 415, angle: 112, curve: "C425 367 466 353 526 378" },
  { x: 422, y: 454, labelX: 428, labelY: 512, angle: 156, curve: "C394 380 401 398 422 454" },
];

const vertical = [
  { x: 82, y: 115, labelX: 82, labelY: 76, angle: -70, curve: "C239 130 147 139 82 115" },
  { x: 224, y: 80, labelX: 212, labelY: 20, angle: -35, curve: "C271 110 252 112 224 80" },
  { x: 376, y: 80, labelX: 388, labelY: 20, angle: 35, curve: "C329 110 348 112 376 80" },
  { x: 518, y: 115, labelX: 518, labelY: 76, angle: 70, curve: "C361 130 453 139 518 115" },
];

export function Sprouts({
  feature,
  parent,
  topics,
  index,
}: {
  feature: string;
  parent: string;
  topics: Topic[];
  index: number;
}) {
  const upright = index % 3 === 0;
  const flipX = index > 3;
  const flipY = index === 1 || index === 3 || index === 5;
  const mirror = `translate(${flipX ? 600 : 0} ${flipY ? 540 : 0}) scale(${flipX ? -1 : 1} ${flipY ? -1 : 1})`;
  const radians = (index * Math.PI) / 3;
  const sin = Math.sin(radians);
  const cos = Math.cos(radians);
  const tipX = 4 * cos + (219 + primaryReach) * sin;
  const tipY = 4 * sin - (219 + primaryReach) * cos;
  const zoom = upright ? 0.82 : 0.86;
  const rootX = tipX * zoom + (upright ? 0 : flipX ? 74 : -74);
  const rootY = tipY * zoom + (upright ? 49 * cos : flipY ? 33 : -33);
  const ox = 300 + (flipX ? -rootX : rootX);
  const oy = 270 + (flipY ? -rootY : rootY);
  const anchor = {
    "--root-x": `${rootX / 6}%`,
    "--root-y": `${rootY / 5.4}%`,
    "--tip-x": `${tipX / 6}%`,
    "--tip-y": `${tipY / 5.4}%`,
    "--blade-x": `${(tipX - (45 + primaryReach) * sin) / 6}%`,
    "--blade-y": `${(tipY + (45 + primaryReach) * cos) / 5.4}%`,
    "--reach-x": `${(primaryReach * sin) / 6}%`,
    "--reach-y": `${(-primaryReach * cos) / 5.4}%`,
  };
  return topics.map((topic, i) => {
    const { id, label, icon } = topic;
    const slot = upright ? vertical[i] : diagonal[flipY ? 3 - i : i];
    const x = flipX ? 600 - slot.x : slot.x;
    const y = flipY ? 540 - slot.y : slot.y;
    const labelX = flipX ? 600 - slot.labelX : slot.labelX;
    const labelY = flipY ? 540 - slot.labelY : slot.labelY;
    const angle = (flipX ? -1 : 1) * (flipY ? 180 - slot.angle : slot.angle);
    return (
      <Fragment key={id}>
        <input
          type="radio"
          name="feature"
          className="sr-only topic-choice"
          id={`${feature}-${id}`}
          aria-controls={`detail-${id}`}
          aria-describedby={`description-${id}`}
        />
        <label
          className="specimen sprout"
          htmlFor={`${feature}-${id}`}
          style={
            {
              ...anchor,
              "--delay": `calc(var(--grow-time) + ${i * 95}ms)`,
              "--clearance": labelY < y ? "-0.42em" : "0.42em",
            } as CSSProperties
          }
        >
          <svg viewBox="0 0 600 540" aria-hidden="true">
            <path
              transform={mirror}
              className="stem"
              d={`M${ox} ${oy} ${slot.curve}`}
              pathLength={1}
              fill="none"
              strokeLinecap="round"
            />
            <g transform={`translate(${x} ${y}) rotate(${angle})`}>
              <g className="bud">
                <circle r="37" fill="transparent" />
                <Bud index={i} />
                <g className="bud-icon" transform={`rotate(${-angle})`}>
                  <circle r="16.5" fill="#103523" />
                  <path
                    d={icon}
                    transform="translate(-12 -12)"
                    stroke="#efffda"
                    strokeWidth="1.9"
                    fill="none"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </g>
              </g>
            </g>
          </svg>
          <span style={{ left: `${labelX / 6}%`, top: `${labelY / 5.4}%` }}>{label}</span>
        </label>
        <LeafDetail
          topic={topic}
          back={`select-${feature}`}
          parent={parent}
          order={i + 1}
          total={topics.length}
        />
      </Fragment>
    );
  });
}

export function LeafDetail({
  topic,
  back = "overview",
  parent = "Overview",
  order,
  total,
}: {
  topic: Topic;
  back?: string;
  parent?: string;
  order: number;
  total: number;
}) {
  const { id, label, title, body, Scene, command, href, link } = topic;
  return (
    <div className="leaf-detail" id={`${back === "overview" ? "about" : "detail"}-${id}`}>
      <div>
        <div className="scene-nav">
          <label htmlFor={back}>← {parent}</label>
          <span className="leaf-number">
            {label} · 0{order} / 0{total}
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
  );
}
