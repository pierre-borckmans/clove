import examples from "./data/leaf-demos.json";

const surfaces = [
  ["cli", "CLI", "Command line", "M4 5l7 7-7 7m9-1h7"],
  ["tui", "TUI", "Terminal interface", "M3 4h18v16H3zM3 9h18M10 9v11"],
  ["app", "App", "Desktop app", "M3 4h18v12H3zM12 16v4m-5 0h10"],
];

function DemoIcon({ d }: { d: string }) {
  return (
    <svg
      aria-hidden="true"
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={d} />
    </svg>
  );
}

export function LeafDemo({ id }: { id: keyof typeof examples }) {
  const example: { image: string; app: string; cli?: string; tui?: string } = examples[id];
  return (
    <figure className="scene-demo" data-demo={id} data-surface="app">
      <div className="demo-toolbar" hidden>
        <fieldset aria-label="View example in">
          {surfaces
            .filter(([surface]) => surface in example)
            .map(([surface, label, title, path]) => (
              <button
                type="button"
                key={surface}
                disabled={!example.cli}
                data-view={surface}
                title={title}
                aria-pressed={surface === "app"}
              >
                <DemoIcon d={path} />
                {label}
              </button>
            ))}
        </fieldset>
        <button
          type="button"
          data-play=""
          aria-label="Play recording"
          title="Play recording"
          hidden
        >
          <DemoIcon d="M6 4l13 8-13 8Z" />
          <DemoIcon d="M8 5v14m8-14v14" />
        </button>
        <div className="demo-strip">
          <div className="demo-ticks" aria-hidden="true" />
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            defaultValue="0"
            aria-label="Recording position"
            disabled
          />
        </div>
        <span className="demo-clock" aria-hidden="true">
          <span data-time="">0:00</span> / <span data-duration="">0:00</span>
        </span>
        <button type="button" data-expand="" aria-label="Enlarge example" title="Enlarge example">
          <DemoIcon d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6" />
          <DemoIcon d="M5 5l14 14m0-14L5 19" />
        </button>
      </div>
      <div className="demo-window">
        <div className="demo-stage">
          <img src={`/demos/${id}.png`} alt={example.image} loading="lazy" />
          <div data-terminal="" inert aria-hidden="true" />
        </div>
      </div>
      <figcaption>
        <span data-cue="" />
        <span data-hint="cli">{example.cli}</span>
        <span data-hint="app">{example.app}</span>
        <span data-hint="tui">{example.tui}</span>
      </figcaption>
    </figure>
  );
}
