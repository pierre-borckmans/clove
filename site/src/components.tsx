export const REPO = "https://github.com/pierre-borckmans/clove";
export const INSTALL = "brew install pierre-borckmans/tap/clove";

/** A short hash for a section, the same on every build. */
export function hashOf(id: string): string {
  let h = 0x811c9dc5;
  for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, "0").slice(0, 7);
}

/** The other ways in, under the brew command. */
export function InstallOptions() {
  return (
    <p className="font-mono text-[0.85rem] leading-[1.8] text-muted">
      or <code className="text-ink">npm i -g @pborck/clove</code> · the desktop app, Linux packages
      and more:{" "}
      <a className="link" href="/docs/#install">
        all install options
      </a>
    </p>
  );
}

/** A command with a copy button. The button only appears once JS runs. With
 * `wrap`, a long command breaks after a slash instead of scrolling. */
export function CopyCommand({
  cmd,
  wrap = false,
  className = "",
}: {
  cmd: string;
  wrap?: boolean;
  className?: string;
}) {
  return (
    <div className={`cmd text-[0.85rem] sm:text-[0.95rem] ${className}`}>
      <span className="select-none py-3 pr-2 pl-4 text-muted" aria-hidden="true">
        $
      </span>
      <code
        className={`min-w-0 flex-1 self-center py-3 pr-4 ${wrap ? "[overflow-wrap:anywhere]" : "overflow-x-auto whitespace-nowrap"}`}
      >
        {wrap
          ? cmd.split(/(\/| )/).map((part, i) =>
              part === "/" ? (
                // biome-ignore lint/suspicious/noArrayIndexKey: the parts of a fixed string
                <span key={i}>
                  /<wbr />
                </span>
              ) : part === " " ? (
                " "
              ) : (
                // biome-ignore lint/suspicious/noArrayIndexKey: the parts of a fixed string
                <span key={i} className="whitespace-nowrap">
                  {part}
                </span>
              ),
            )
          : cmd}
      </code>
      <button type="button" data-copy={cmd} hidden>
        copy
      </button>
    </div>
  );
}
