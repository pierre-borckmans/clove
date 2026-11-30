// Recorded CLI clips (scripts/recordings), played by asciinema-player once the
// frame scrolls into view. Until then, and without JS, the first clip's last
// screen shows as text, read from the recording at build time.
import newCast from "../public/casts/new.cast?raw";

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
  return (
    out
      // biome-ignore lint/suspicious/noControlCharactersInRegex: ANSI escapes
      .replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "")
      .split("\n")
      .map((line) => line.split("\r").filter(Boolean).at(-1) ?? "")
      .join("\n")
      .trimEnd()
  );
}
const FIRST_SCREEN = lastScreen(newCast);

export const CASTS = [
  { id: "new", label: "new" },
  { id: "checkpoint", label: "checkpoint" },
  { id: "trash", label: "rm · restore" },
  { id: "ls", label: "ls · ps" },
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
        <pre className="cast-still m-0">{FIRST_SCREEN}</pre>
      </div>
    </figure>
  );
}
