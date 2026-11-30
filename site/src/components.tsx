export const REPO = "https://github.com/pierre-borckmans/clove";
export const INSTALL = "brew install pierre-borckmans/tap/clove";

/** The other ways in, under the brew command. */
export function InstallOptions() {
  return (
    <p className="font-mono text-[0.86rem] leading-[1.8] text-muted">
      or <code className="raw text-ink-2">npm i -g @pborck/clove</code> · the desktop app, Linux
      packages and more:{" "}
      <a className="text-bottle" href="/docs/#install">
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
    <div
      className={`flex min-h-[44px] items-stretch overflow-hidden rounded-md border border-rule bg-[rgba(11,16,13,0.85)] font-mono backdrop-blur text-[0.8rem] ${className}`}
    >
      <span className="select-none py-3 pr-2 pl-4 text-bottle" aria-hidden="true">
        $
      </span>
      <code
        className={`raw min-w-0 flex-1 py-3 pr-4 ${wrap ? "[overflow-wrap:anywhere]" : "overflow-x-auto whitespace-nowrap"}`}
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
      <button
        type="button"
        data-copy={cmd}
        hidden
        className="w-[5.2rem] shrink-0 cursor-pointer border-l border-rule text-center text-muted hover:text-ink"
      >
        copy
      </button>
    </div>
  );
}
