// Repo icons come in every framing: a glyph lost in a wide transparent
// margin, a full-bleed app icon, a logo on a circle. Before one becomes a
// repo's mark, it is cut to what it draws and squared, and measured: an icon
// that fills its square shows edge to edge; anything else sits on a tile.

export type TrimmedIcon = { src: string; fill: boolean };

/** Pixels with less alpha than this count as background. */
const ALPHA = 16;
/** A box this full of opaque pixels is a tile of its own (a rounded square is ~95%, a circle ~79%). */
const FULL = 0.88;

/** The opaque part of an RGBA image, and how much of that box is opaque. */
export function opaqueBox(rgba: Uint8ClampedArray, w: number, h: number) {
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  let n = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (rgba[(y * w + x) * 4 + 3] < ALPHA) continue;
      n++;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) return null;
  const bw = x1 - x0 + 1;
  const bh = y1 - y0 + 1;
  return { x: x0, y: y0, w: bw, h: bh, coverage: n / (bw * bh) };
}

/** Whether a trimmed box shows edge to edge: nearly square and nearly all opaque. */
export function fills(box: { w: number; h: number; coverage: number }) {
  const ratio = box.w / box.h;
  return box.coverage >= FULL && ratio > 0.9 && ratio < 1.1;
}

/**
 * `src` cropped to what it draws, centered on a transparent square, as a PNG
 * data URL. Where the browser won't let a canvas read the image back, the
 * image comes back as it was.
 */
export async function trimIcon(src: string, size = 96): Promise<TrimmedIcon> {
  const img = new Image();
  img.decoding = "async";
  img.src = src;
  try {
    await img.decode();
  } catch {
    return { src, fill: false };
  }
  // SVGs without a size report 0: draw them at the canvas size.
  const iw = img.naturalWidth || 256;
  const ih = img.naturalHeight || 256;
  const scale = 256 / Math.max(iw, ih);
  const w = Math.max(1, Math.round(iw * scale));
  const h = Math.max(1, Math.round(ih * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return { src, fill: false };
  ctx.drawImage(img, 0, 0, w, h);
  let box: ReturnType<typeof opaqueBox>;
  try {
    box = opaqueBox(ctx.getImageData(0, 0, w, h).data, w, h);
  } catch {
    return { src, fill: false };
  }
  if (!box) return { src, fill: false };
  const side = Math.max(box.w, box.h);
  const out = document.createElement("canvas");
  out.width = size;
  out.height = size;
  const o = out.getContext("2d");
  if (!o) return { src, fill: false };
  const k = size / side;
  o.imageSmoothingQuality = "high";
  o.drawImage(
    canvas,
    box.x,
    box.y,
    box.w,
    box.h,
    ((side - box.w) / 2) * k,
    ((side - box.h) / 2) * k,
    box.w * k,
    box.h * k,
  );
  return { src: out.toDataURL("image/png"), fill: fills(box) };
}
