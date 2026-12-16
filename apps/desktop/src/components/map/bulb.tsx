import { useMemo } from "react";
import { RosetteArt } from "@/components/rosette";
import { MAX_AGE } from "./geometry";

/** The bulb's rim, at its widest. */
export const BULB_R = 72;
const LOBES = 6;
/** The innermost a generation's contour goes. */
const PLATE_R = 15;

/** A small deterministic random sequence. */
export function seeded(seed: number) {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The bulb's shape for a seed: the rim's radius at any angle, and where its lobes are. */
export function bulbShape(seed: number) {
  const rnd = seeded(seed);
  const turn = rnd() * Math.PI * 2;
  const amp = Array.from({ length: LOBES }, () => 0.8 + rnd() * 0.4);
  const width = (Math.PI * 2) / LOBES;
  /** Which lobe an angle falls in, and how far across it (0 to 1). */
  const lobeAt = (theta: number) => {
    const t = (((theta - turn) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const k = Math.floor(t / width);
    return { k, u: t / width - k };
  };
  const rim = (theta: number) => {
    const { k, u } = lobeAt(theta);
    // A bulge mid-lobe, a crease where two lobes meet.
    const bulge = Math.sin(Math.PI * u) ** 0.65;
    return BULB_R * (0.94 + 0.06 * bulge * amp[k]);
  };
  return { turn, width, rim, lobeAt };
}
export type BulbShape = ReturnType<typeof bulbShape>;

/**
 * Where a generation's contour sits along `theta`: the newest at the rim,
 * each older one deeper toward the root plate (MAX_AGE deepest).
 */
export function contourRadius(shape: BulbShape, age: number, theta: number) {
  const f = 1 - Math.min(age, MAX_AGE) * 0.2;
  return PLATE_R + (shape.rim(theta) - PLATE_R) * f;
}

/** A generation's contour as a path: the rim itself for the current image. */
export function contourPath(shape: BulbShape, age: number) {
  return closed((t) => contourRadius(shape, age, t));
}

const fmt = (n: number) => n.toFixed(2);
function closed(r: (theta: number) => number, n = 216) {
  const pts = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return `${fmt(Math.cos(a) * r(a))} ${fmt(Math.sin(a) * r(a))}`;
  });
  return `M ${pts.join(" L ")} Z`;
}

export function BulbArt({ seed, breathRef }: { seed: number; breathRef?: React.RefObject<SVGGElement | null> }) {
  const outline = useMemo(() => rimPath(seed), [seed]);
  return (
    <g className="map-bulb-art" ref={breathRef}>
      <path className="map-image-disc map-bulb-outline" d={outline} />
      <g transform="scale(1.3)">
        <RosetteArt variant="map" />
      </g>
    </g>
  );
}

/** The bulb's rim as a path, for the skin that forms round it while the image refreshes. */
export const rimPath = (seed: number) => closed(bulbShape(seed).rim);
