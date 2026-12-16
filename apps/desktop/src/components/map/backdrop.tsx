import { useLayoutEffect, useRef } from "react";
import { useTheme } from "@/hooks/use-theme";

// WebKit rounds CSS gradient stops into visible rings at this contrast.
// Dither the final colour before rounding, sharing the noise across RGB.
export function paintBackdrop(pixels: Uint8ClampedArray, width: number, height: number, dark: boolean) {
  let seed = 127;
  let i = 0;
  for (let y = 0; y < height; y++) {
    const dy = (y / height - 0.46) / 0.54;
    for (let x = 0; x < width; x++) {
      const dx = (x / width) * 2 - 1;
      const distance = Math.sqrt((dx * dx + dy * dy) / 2);
      const glow = Math.max(0, 1 - distance / (dark ? 0.73 : 0.7));
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const noise = (seed >>> 8) / 0x1000000 - 0.5;
      if (dark) {
        const shade = 4 * Math.min(1, (0.5 * x) / width + (0.75 * y) / height);
        const base = 22 - shade + noise;
        pixels[i++] = base + (14 + shade) * glow * 0.25;
        pixels[i++] = base + 3 + (55 + shade) * glow * 0.25;
        pixels[i++] = base + 2 + (34 + shade) * glow * 0.25;
      } else {
        pixels[i++] = 252 - 20 * glow + noise;
        pixels[i++] = 253 - 10 * glow + noise;
        pixels[i++] = 249 - 21 * glow + noise;
      }
      pixels[i++] = 255;
    }
  }
}

export function MapBackdrop() {
  const ref = useRef<HTMLCanvasElement>(null);
  const theme = useTheme();
  useLayoutEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d", { alpha: false });
    if (!canvas || !ctx) return;
    const draw = () => {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (!width || !height) return;
      canvas.width = width;
      canvas.height = height;
      const image = ctx.createImageData(width, height);
      paintBackdrop(image.data, width, height, theme === "dark");
      ctx.putImageData(image, 0, 0);
    };
    draw();
    let timer: number;
    const observer = new ResizeObserver(() => {
      clearTimeout(timer);
      if (canvas.clientWidth !== canvas.width || canvas.clientHeight !== canvas.height)
        timer = window.setTimeout(draw, 100);
    });
    observer.observe(canvas);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, [theme]);
  return (
    <div aria-hidden className="map-backdrop pointer-events-none absolute inset-0">
      <canvas ref={ref} className="block h-full w-full [image-rendering:pixelated]" />
    </div>
  );
}
