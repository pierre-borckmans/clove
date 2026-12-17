import type { FileDiffMetadata } from "@pierre/diffs";
import { useQuery } from "@tanstack/react-query";
import { ImageOff } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import { api } from "@/lib/api";
import { bytes } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Image types the webview shows, by extension. */
export const IMAGE = /\.(png|jpe?g|gif|webp|avif|bmp|ico|svg)$/i;

type Shot = { url: string | null | undefined; loading: boolean; size?: [number, number] };

/**
 * A changed image. In a split diff, `side` names the column: each shows its
 * own version. In unified, a changed image is one frame with a divider to
 * swipe between the two; an added or deleted one is just that version.
 */
export function ImageDiff({
  root,
  name,
  mergeBase,
  file,
  side,
}: {
  root: string;
  name: string;
  mergeBase: string;
  file: FileDiffMetadata;
  side?: "deletions" | "additions";
}) {
  const hasBefore = file.type !== "new" && side !== "additions";
  const hasAfter = file.type !== "deleted" && side !== "deletions";
  const before = useShot(root, name, mergeBase, file.prevName ?? file.name, hasBefore);
  const after = useShot(root, name, null, file.name, hasAfter);
  const label = file.name.split("/").pop() ?? file.name;

  return (
    <div className="flex flex-col gap-1.5 p-3 font-sans">
      {hasBefore && hasAfter ? (
        <Swipe before={before} after={after} alt={label} />
      ) : (
        <Frame>
          <Img shot={hasBefore ? before : after} alt={label} />
        </Frame>
      )}
      <figcaption className="flex items-center gap-4 whitespace-nowrap text-[11.5px] text-muted-foreground">
        {hasBefore && <Caption label="Before" tone="text-rose" shot={before} />}
        {hasAfter && <Caption label="After" tone="text-sage" shot={after} className={hasBefore ? "ml-auto" : ""} />}
      </figcaption>
    </div>
  );
}

function useShot(root: string, name: string, rev: string | null, path: string, enabled: boolean) {
  const q = useQuery({
    queryKey: ["clone-image", root, name, rev, path],
    queryFn: () => api.cloneImage(root, name, rev, path),
    staleTime: rev ? Number.POSITIVE_INFINITY : 0,
    enabled,
  });
  const [size, setSize] = useState<[number, number]>();
  const shot: Shot = { url: q.data, loading: q.isLoading, size };
  return Object.assign(shot, { onSize: setSize });
}

type LiveShot = ReturnType<typeof useShot>;

function Frame({ children, className, ...rest }: { children: ReactNode } & React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "checkerboard relative flex h-72 items-center justify-center overflow-hidden rounded-md border border-border/60",
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

function Img({
  shot,
  alt,
  className,
  style,
}: {
  shot: LiveShot;
  alt: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  if (!shot.url)
    return shot.loading ? null : (
      <span className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
        <ImageOff className="size-3.5" /> No preview
      </span>
    );
  return (
    <img
      src={shot.url}
      alt={alt}
      draggable={false}
      onLoad={(e) => shot.onSize([e.currentTarget.naturalWidth, e.currentTarget.naturalHeight])}
      className={cn("max-h-full max-w-full object-contain", className)}
      style={style}
    />
  );
}

/** Both versions in one frame; Before left of the divider, After right of it. */
function Swipe({ before, after, alt }: { before: LiveShot; after: LiveShot; alt: string }) {
  const [at, setAt] = useState(50);
  const frame = useRef<HTMLDivElement>(null);
  const follow = (x: number) => {
    const r = frame.current?.getBoundingClientRect();
    if (r && r.width > 0) setAt(Math.min(100, Math.max(0, ((x - r.left) / r.width) * 100)));
  };
  // Both fill the frame, so the clip and the divider share its coordinates.
  const layer = "absolute inset-0 size-full";
  return (
    <Frame
      ref={frame}
      className="cursor-ew-resize touch-none select-none"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        follow(e.clientX);
      }}
      onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && follow(e.clientX)}
    >
      <Img shot={before} alt={`${alt}, before`} className={layer} />
      <Img shot={after} alt={`${alt}, after`} className={layer} style={{ clipPath: `inset(0 0 0 ${at}%)` }} />
      <div
        role="slider"
        tabIndex={0}
        aria-label="Swipe between before and after"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(at)}
        onKeyDown={(e) => {
          const by = e.key === "ArrowLeft" ? -5 : e.key === "ArrowRight" ? 5 : 0;
          if (!by) return;
          e.preventDefault();
          setAt((v) => Math.min(100, Math.max(0, v + by)));
        }}
        className="group absolute inset-y-0 w-px -translate-x-1/2 bg-foreground/70 outline-none"
        style={{ left: `${at}%` }}
      >
        <span className="absolute top-1/2 left-1/2 flex size-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-card text-[10px] text-muted-foreground shadow-sm group-focus-visible:ring-2 group-focus-visible:ring-ring">
          ⇔
        </span>
      </div>
    </Frame>
  );
}

function Caption({ label, tone, shot, className }: { label: string; tone: string; shot: Shot; className?: string }) {
  return (
    <span className={cn("flex items-center gap-2", className)}>
      <span className={cn("font-medium", tone)}>{label}</span>
      {shot.size && (
        <span className="font-mono tabular-nums">
          {shot.size[0]}×{shot.size[1]}
        </span>
      )}
      {shot.url && <span className="font-mono tabular-nums">{bytes(dataUrlBytes(shot.url))}</span>}
    </span>
  );
}

/** The decoded size of a base64 data URL. */
export function dataUrlBytes(url: string): number {
  const b64 = url.slice(url.indexOf(",") + 1);
  const pad = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0;
  return (b64.length * 3) / 4 - pad;
}
