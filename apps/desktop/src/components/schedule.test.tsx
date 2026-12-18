import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { Flow, Timer } from "@/lib/types";
import { Axis, FlowCard, TimerRow, TimerRows } from "./schedule";

const NOW = 1_800_000_000;

const timer = (over: Partial<Timer> = {}): Timer => ({
  id: "fetch",
  scope: "repo",
  kind: "after",
  name: "Fetch the base",
  does: "`git fetch` of origin/main",
  rule: "at most every 5m",
  controls: [{ kind: "setting", name: "fetch_interval", value: "5m" }],
  ...over,
});

const render = (node: React.ReactNode) => renderToStaticMarkup(<TooltipProvider>{node}</TooltipProvider>);

describe("TimerRow", () => {
  it("draws the last time, the next one and the line between", () => {
    const html = render(<TimerRow timer={timer({ last: NOW - 120, next: NOW + 180 })} now={NOW} />);
    expect(html).toContain('data-mark="last"');
    expect(html).toContain('data-mark="next"');
    expect(html).toContain("data-span");
    expect(html).toContain("next in 3m");
    expect(html).toContain("fetched 2m ago");
    expect(html).not.toContain("data-due");
  });

  it("puts a due row's mark on now and says what it waits on", () => {
    const html = render(<TimerRow timer={timer({ last: NOW - 600, next: NOW - 300 })} now={NOW} />);
    expect(html).toContain("data-due");
    expect(html).toContain('data-mark="due"');
    expect(html).not.toContain('data-mark="next"');
    expect(html).toContain("due: the next clone or agent run fetches");
  });

  it("dims a row that's off and says so", () => {
    const html = render(<TimerRow timer={timer({ off: "fetch is off", last: NOW - 60, next: NOW + 240 })} now={NOW} />);
    expect(html).toContain("data-off");
    expect(html).toContain("opacity-50");
    expect(html).toMatch(/>off</);
  });

  it("shows whom a row is about", () => {
    const html = render(
      <TimerRow timer={timer({ id: "auto-prune", scope: "clone", subject: "fix-login", last: NOW - 60 })} now={NOW} />,
    );
    expect(html).toContain("fix-login");
  });
});

describe("TimerRows", () => {
  const trash = Array.from({ length: 5 }, (_, i) =>
    timer({
      id: "trash-expiry",
      scope: "trash",
      name: "Trash",
      subject: `gone-${i}`,
      last: NOW - 3600,
      next: NOW + 3600 * (i + 2),
    }),
  );

  it("folds a long trash into a summary row", () => {
    const html = render(<TimerRows timers={trash} now={NOW} foldTrash />);
    expect(html.match(/data-timer="trash-expiry"/g)).toHaveLength(2);
    expect(html).toContain('data-folded="3"');
    expect(html).toContain("+3 more in the trash");
    expect(html).toContain("deleted in 4h to 6h");
    expect(html).not.toContain("gone-4");
  });

  it("lists every row when not folding", () => {
    const html = render(<TimerRows timers={trash} now={NOW} />);
    expect(html.match(/data-timer="trash-expiry"/g)).toHaveLength(5);
    expect(html).not.toContain("data-folded");
  });
});

describe("Axis", () => {
  it("labels a day ago, the 4h, 1h and 5m ticks, and now", () => {
    const html = renderToStaticMarkup(<Axis />);
    for (const label of ["1d ago", "4h", "1h", "5m", "now", "in 1d"]) expect(html).toContain(`>${label}<`);
    expect(html).toContain("left:50.000%");
  });
});

describe("FlowCard", () => {
  const flow: Flow = {
    id: "merged-clone",
    title: "After a PR merges",
    summary: "a merged clone goes to the trash",
    steps: [
      { text: "the PR watcher asks GitHub", wait: "every 1m" },
      { text: "it moves the clone to the trash; `clove restore` brings it back" },
      {
        text: "it waits for git to go quiet",
        wait: "1h quiet",
        controls: [{ kind: "fixed", name: "auto-prune quiet time", value: "1h" }],
      },
      {
        text: "the service deletes it",
        wait: "1d later",
        controls: [
          { kind: "setting", name: "trash.keep", value: "1d" },
          { kind: "setting", name: "trash.min_free", value: "10%" },
        ],
      },
    ],
  };

  it("numbers the steps, with their waits, settings and built-in values", () => {
    const html = render(<FlowCard flow={flow} />);
    expect(html).toContain("every 1m");
    expect(html).toContain("1d later");
    expect(html).toContain('data-control="setting"');
    expect(html).toContain(">trash.keep<");
    expect(html).toContain(">trash.min_free<");
    expect(html).toContain('data-control="fixed"');
    expect(html).toContain("<code");
    expect(html).toContain(">clove restore<");
    expect(html).not.toContain("data-off");
  });

  it("says why a flow is off", () => {
    const html = render(<FlowCard flow={{ ...flow, off: "prune.auto is off" }} />);
    expect(html).toContain("data-off");
    expect(html).toContain("prune.auto is off");
  });
});
