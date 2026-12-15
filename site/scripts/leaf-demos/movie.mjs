import { spawn } from "node:child_process";
import { once } from "node:events";
import { writeFileSync } from "node:fs";

const fps = 24;
export const viewport = { width: 1280, height: 704 };
const { width, height } = viewport;

function timestamp(frame) {
  return new Date(Math.round((frame * 1000) / fps)).toISOString().slice(11, 23);
}

export async function tour(page, path, opening) {
  const film = await page.context().browser().newPage();
  const canvas = await film.evaluateHandle(
    ({ width, height }) => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      return canvas.getContext("2d");
    },
    { width, height },
  );
  const encoder = spawn(
    "ffmpeg",
    [
      "-loglevel",
      "error",
      "-y",
      "-f",
      "image2pipe",
      "-framerate",
      String(fps),
      "-c:v",
      "mjpeg",
      "-i",
      "pipe:0",
      "-an",
      "-c:v",
      "libx264",
      // Bound the decoding work when dragging the scrubber backwards.
      "-g",
      String(fps / 2),
      "-preset",
      "fast",
      "-crf",
      "15",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      `${path}.mp4`,
    ],
    { stdio: ["pipe", "ignore", "inherit"] },
  );
  const done = once(encoder, "close");
  let frame = 0;
  let subtitles = "WEBVTT\n\n";
  let previous;
  async function shot(
    target,
    caption,
    {
      span = 420,
      dx = 0,
      dy = 0,
      hold = 1.65,
      pad = 5,
      cut = false,
      mark = true,
      overview = false,
      center = target,
      hover = false,
    } = {},
  ) {
    await target.waitFor();
    await page.mouse.move(0, 0);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(550);
    if (hover) {
      await target.hover();
      await page.waitForTimeout(220);
    }
    const box = await target.boundingBox();
    const anchor = await center.boundingBox();
    const camera = (w) => {
      const h = (w * height) / width;
      const clamp = (n, max) => Math.max(0, Math.min(n, max));
      return {
        x: clamp(anchor.x + anchor.width / 2 + dx - w / 2, viewport.width - w),
        y: clamp(anchor.y + anchor.height / 2 + dy - h / 2, viewport.height - h),
        w,
      };
    };
    const to = camera(span);
    const wide = !previous || overview;
    const fullWidth = viewport.width * 1.035;
    const from = wide
      ? {
          x: (viewport.width - fullWidth) / 2,
          y: (viewport.height - (fullWidth * height) / width) / 2,
          w: fullWidth,
        }
      : cut
        ? to
        : previous;
    const intro = !previous ? 36 : overview ? 18 : 0;
    const travel = wide ? 1.25 : 0.85;
    previous = to;
    const source = await page.screenshot();
    const still = await film.evaluateHandle(async (data) => {
      const img = new Image();
      img.src = `data:image/png;base64,${data}`;
      await img.decode();
      return img;
    }, source.toString("base64"));
    const count = intro + Math.round((hold + travel) * fps);
    if (!frame) subtitles += `${timestamp(0)} --> ${timestamp(intro)}\n${opening}\n\n`;
    subtitles += `${timestamp(frame || intro)} --> ${timestamp(frame + count)}\n${caption}\n\n`;
    const render = await film.evaluateHandle(
      ({ canvas: ctx, still: img, box, from, to, scale, mark, pad, travel }) => {
        const { width, height } = ctx.canvas;
        ctx.imageSmoothingQuality = "high";
        const smooth = (t) => t * t * (3 - 2 * t);
        return (t) => {
          const eased = smooth(Math.min(1, t / travel));
          const w = from.w * (to.w / from.w) ** eased;
          const progress = from.w === to.w ? eased : (w - from.w) / (to.w - from.w);
          const x = from.x + (to.x - from.x) * progress;
          const y = from.y + (to.y - from.y) * progress;
          const k = width / w;
          ctx.fillStyle = "#0e1e18";
          ctx.fillRect(0, 0, width, height);
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(-x * k, -y * k, (img.width / scale) * k, (img.height / scale) * k, 14 * k);
          ctx.clip();
          ctx.drawImage(img, -x * k, -y * k, (img.width / scale) * k, (img.height / scale) * k);
          ctx.restore();
          if (mark && t > travel - 0.38) {
            ctx.save();
            ctx.globalAlpha = smooth(Math.min(1, (t - travel + 0.38) / 0.52));
            ctx.strokeStyle = "#f1d586";
            ctx.lineWidth = 3.5;
            ctx.beginPath();
            ctx.roundRect(
              (box.x - x - pad) * k,
              (box.y - y - pad) * k,
              (box.width + 2 * pad) * k,
              (box.height + 2 * pad) * k,
              Math.max(14, Math.min(22, (pad + 3) * k)),
            );
            ctx.stroke();
            ctx.fillStyle = "#ffe1980b";
            ctx.fill();
            ctx.restore();
          }
          return ctx.canvas.toDataURL("image/jpeg", 0.97).split(",")[1];
        };
      },
      {
        canvas,
        still,
        box,
        from,
        to,
        scale: await page.evaluate(() => devicePixelRatio),
        mark,
        pad,
        travel,
      },
    );
    let jpeg;
    for (let i = 0; i < count; i++) {
      const elapsed = (i - intro) / fps;
      if (!jpeg || (elapsed > 0 && elapsed <= travel + 0.2))
        jpeg = Buffer.from(
          await render.evaluate((draw, t) => draw(t), Math.max(0, elapsed)),
          "base64",
        );
      if (!encoder.stdin.write(jpeg)) await once(encoder.stdin, "drain");
    }
    await render.dispose();
    await still.dispose();
    frame += count;
  }
  async function finish(poster) {
    if (poster) {
      const png = await canvas.evaluate((ctx) => ctx.canvas.toDataURL("image/png").split(",")[1]);
      writeFileSync(`${path}.png`, Buffer.from(png, "base64"));
    }
    encoder.stdin.end();
    const [code] = await done;
    await film.close();
    if (code !== 0) throw new Error(`Could not encode ${path}`);
    writeFileSync(`${path}.vtt`, `${subtitles.trimEnd()}\n`);
    console.log(path.split("/").pop(), frame / fps);
  }
  return {
    shot,
    finish,
    cancel: async () => {
      encoder.stdin.end();
      encoder.kill("SIGKILL");
      await film.close();
    },
  };
}
