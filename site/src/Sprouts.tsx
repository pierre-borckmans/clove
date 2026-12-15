import { type CSSProperties, Fragment } from "react";
import { Bud, budRoot } from "./LeafArt";
import type { Topic } from "./Topics";

export const primaryReach = 26;

const diagonal = [
  { x: 478, y: 194, labelX: 485, labelY: 146, angle: 44, spread: [31, -25], handle: 44 },
  { x: 532, y: 285, labelX: 532, labelY: 250, angle: 77, spread: [38, -7], handle: 34 },
  { x: 526, y: 378, labelX: 528, labelY: 415, angle: 112, spread: [34, 12], handle: 32 },
  { x: 422, y: 454, labelX: 428, labelY: 512, angle: 156, spread: [19, 25], handle: 27 },
];

const vertical = [
  { x: 82, y: 115, labelX: 82, labelY: 76, angle: -70, spread: [-23, -38], handle: 48 },
  { x: 216, y: 69, labelX: 206, labelY: 20, angle: -54, spread: [-5, -24], handle: 20 },
  { x: 384, y: 69, labelX: 394, labelY: 20, angle: 54, spread: [5, -24], handle: 20 },
  { x: 518, y: 115, labelX: 518, labelY: 76, angle: 70, spread: [23, -38], handle: 48 },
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
  const placeX = (x: number) => (flipX ? 600 - x : x);
  const placeY = (y: number) => (flipY ? 540 - y : y);
  const radians = (index * Math.PI) / 3;
  const sin = Math.sin(radians);
  const cos = Math.cos(radians);
  const tipX = 4 * cos + (219 + primaryReach) * sin;
  const tipY = 4 * sin - (219 + primaryReach) * cos;
  const zoom = upright ? 0.82 : 0.86;
  const rootX = tipX * zoom + (upright ? 0 : flipX ? 74 : -74);
  const rootY = tipY * zoom + (upright ? 49 * cos : flipY ? 33 : -33);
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
    const labelX = placeX(slot.labelX);
    const labelY = placeY(slot.labelY);
    const angle = (flipX ? -1 : 1) * (flipY ? 180 - slot.angle : slot.angle);
    const direction = (angle * Math.PI) / 180;
    const dx = Math.sin(direction);
    const dy = -Math.cos(direction);
    const baseX = placeX(slot.x) - budRoot * dx;
    const baseY = placeY(slot.y) - budRoot * dy;
    const handleX = baseX - slot.handle * dx;
    const handleY = baseY - slot.handle * dy;
    const startX = 300 + rootX;
    const startY = 270 + rootY;
    const spreadX = startX + (flipX ? -1 : 1) * slot.spread[0];
    const spreadY = startY + (flipY ? -1 : 1) * slot.spread[1];
    const curve = `M${startX} ${startY}C${spreadX} ${spreadY} ${handleX} ${handleY} ${baseX} ${baseY}`;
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
              "--angle": `${angle}deg`,
              "--delay": `calc(var(--grow-time) + ${i * 95}ms)`,
              "--clearance": labelY < placeY(slot.y) ? "-0.42em" : "0.42em",
            } as CSSProperties
          }
        >
          <svg viewBox="0 0 600 540" aria-hidden="true">
            <path className="stem" d={curve} pathLength={1} fill="none" strokeLinecap="round" />
            <g transform={`translate(${baseX} ${baseY}) rotate(${angle})`}>
              <g className="bud">
                <g transform={`translate(0 -${budRoot})`}>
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
