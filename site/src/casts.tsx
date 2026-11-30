// Recorded CLI clips (scripts/recordings). Each rests on its last screen, as
// text read from the recording at build time; the play button runs it in
// asciinema-player, which then rests on its last frame. Without JS the first
// clip's last screen shows.
import checkpointCast from "../public/casts/checkpoint.cast?raw";
import lsCast from "../public/casts/ls.cast?raw";
import newCast from "../public/casts/new.cast?raw";
import trashCast from "../public/casts/trash.cast?raw";
import { PlayIcon } from "./video";

/** The text a recording leaves on screen: each line as its last redraw. */
function lastScreen(cast: string): string {
  const out = cast
    .split("\n")
    .slice(1)
    .filter((l) => l.trim())
    .map((l) => JSON.parse(l) as [number, string, string])
    .filter(([, kind]) => kind === "o")
    .map(([, , data]) => data)
    .join("");
  // biome-ignore lint/suspicious/noControlCharactersInRegex: ANSI escapes
  const screen = out.split(/\x1b\[2J/).at(-1) ?? out;
  return (
    screen
      // biome-ignore lint/suspicious/noControlCharactersInRegex: ANSI escapes
      .replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "")
      .split("\n")
      .map((line) => line.split("\r").filter(Boolean).at(-1) ?? "")
      .join("\n")
      .trimEnd()
  );
}
export const CASTS = [
  { id: "new", label: "new", still: lastScreen(newCast) },
  { id: "checkpoint", label: "checkpoint", still: lastScreen(checkpointCast) },
  { id: "trash", label: "rm · restore", still: lastScreen(trashCast) },
  { id: "ls", label: "ls · ps", still: lastScreen(lsCast) },
];

export function Casts() {
  return (
    <figure data-reveal data-casts className="term m-0">
      <div className="term-bar flex-wrap py-2">
        <span>clove · command line</span>
        <span
          data-cast-tabs
          hidden
          className="ml-auto flex flex-wrap gap-1.5 max-sm:grid max-sm:basis-full max-sm:grid-cols-2"
        >
          <button
            type="button"
            data-cast-play
            className="cast-tab cast-play inline-flex cursor-pointer items-center gap-2 font-mono text-[0.78rem] max-sm:min-h-[44px] max-sm:justify-center"
          >
            <PlayIcon onFrame size={18} />
            play
          </button>
          {CASTS.map((c, i) => (
            <button
              key={c.id}
              type="button"
              data-cast={c.id}
              aria-pressed={i === 0}
              className="cast-tab cursor-pointer font-mono text-[0.78rem] max-sm:min-h-[44px]"
            >
              {c.label}
            </button>
          ))}
        </span>
      </div>
      <figcaption className="border-b border-rule px-4 py-2.5 text-[0.95rem] leading-[1.5] text-ink-2">
        Recorded on Linux with btrfs and a small demo repo, so a clone takes milliseconds. The 1.0s
        at the top of the page is a monorepo of about 36k files, on macOS.
      </figcaption>
      <div data-cast-screen className="cast-screen">
        {CASTS.map((c, i) => (
          <pre key={c.id} data-still={c.id} hidden={i > 0} className="cast-still m-0">
            {c.still}
          </pre>
        ))}
        <div data-cast-player hidden />
      </div>
    </figure>
  );
}
