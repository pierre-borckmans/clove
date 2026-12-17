import { describe, expect, it } from "vitest";
import { fills, opaqueBox } from "./icon-trim";

/** A w×h RGBA image, opaque where `on(x, y)`. */
function image(w: number, h: number, on: (x: number, y: number) => boolean) {
  const px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (on(x, y)) px[(y * w + x) * 4 + 3] = 255;
  return px;
}

describe("icon trim", () => {
  it("finds the drawn part inside a transparent margin", () => {
    const box = opaqueBox(
      image(20, 20, (x, y) => x >= 5 && x < 15 && y >= 4 && y < 16),
      20,
      20,
    );
    expect(box).toEqual({ x: 5, y: 4, w: 10, h: 12, coverage: 1 });
    expect(
      opaqueBox(
        image(4, 4, () => false),
        4,
        4,
      ),
    ).toBeNull();
  });

  it("lets a full square fill the tile, and puts a circle or a wide logo on one", () => {
    const square = opaqueBox(
      image(40, 40, () => true),
      40,
      40,
    );
    const circle = opaqueBox(
      image(40, 40, (x, y) => (x - 19.5) ** 2 + (y - 19.5) ** 2 <= 400),
      40,
      40,
    );
    const wide = opaqueBox(
      image(40, 20, () => true),
      40,
      20,
    );
    expect(square && fills(square)).toBe(true);
    expect(circle && fills(circle)).toBe(false);
    expect(wide && fills(wide)).toBe(false);
  });
});
