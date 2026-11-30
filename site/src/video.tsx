// The intro video, in an overlay opened from the hero. It never autoplays and
// loads nothing until opened. Until the final export is in public/video/, the
// overlay shows the poster and a note.

/** Flip to true once public/video/clove-intro.mp4 (and .vtt) are in. */
const READY = true;
const SRC = "/video/clove-intro.mp4";
const CAPTIONS = "/video/clove-intro.vtt";
const POSTER = "/video/poster.jpg";
const LENGTH = "3:37";

const WATCH_CLASS =
  "inline-flex min-h-[44px] cursor-pointer items-center gap-3 rounded-[4px] border-[1.5px] border-ink bg-transparent px-4 py-2 font-mono text-[0.85rem] text-ink no-underline transition-colors hover:bg-sheet";

/** A drawn play mark: a triangle in a disc. `onFrame` sets it for a dark
 * terminal title bar. */
export function PlayIcon({ onFrame = false, size = 24 }: { onFrame?: boolean; size?: number }) {
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-full ${onFrame ? "bg-[var(--on-frame)]" : "bg-ink"}`}
      style={{ width: size, height: size }}
    >
      {/* A triangle's visual centre sits left of its box centre; nudge it right. */}
      <svg width="9" height="10" viewBox="0 0 9 10" aria-hidden="true" style={{ marginLeft: 2 }}>
        <path
          d="M0.5 0.8v8.4a0.6 0.6 0 0 0 0.9 0.5l7-4.2a0.6 0.6 0 0 0 0-1L1.4 0.3a0.6 0.6 0 0 0-0.9 0.5z"
          fill={onFrame ? "var(--frame)" : "var(--paper)"}
        />
      </svg>
    </span>
  );
}

/** Opens the overlay once JS runs; without JS, a plain link to the file. */
export function WatchButton() {
  return (
    <>
      <button type="button" data-watch hidden className={WATCH_CLASS}>
        <PlayIcon />
        Watch the intro <span className="text-muted">· {LENGTH}</span>
      </button>
      <noscript>
        <a href={SRC} className={WATCH_CLASS}>
          <PlayIcon />
          Watch the intro <span className="text-muted">· {LENGTH}</span>
        </a>
      </noscript>
    </>
  );
}

export function VideoDialog() {
  return (
    <dialog data-video-dialog className="video-dialog" aria-label="clove intro video">
      <div className="video-frame">
        {READY ? (
          <video controls preload="none" poster={POSTER} playsInline>
            <source src={SRC} type="video/mp4" />
            <track default kind="captions" srcLang="en" label="English" src={CAPTIONS} />
          </video>
        ) : (
          <div className="relative">
            <img src={POSTER} alt="" className="block w-full" />
            <div className="absolute inset-x-0 bottom-0 bg-ink px-6 py-4 font-mono text-[0.85rem] text-paper">
              The intro video lands here soon.
            </div>
          </div>
        )}
      </div>
      <button type="button" data-video-close className="video-close" aria-label="Close">
        ×
      </button>
    </dialog>
  );
}
