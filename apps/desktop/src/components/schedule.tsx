import {
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Clock,
  CopyPlus,
  GitBranch,
  GitMerge,
  Lock,
  PowerOff,
  RefreshCw,
  SquareTerminal,
  Workflow,
} from "lucide-react";
import { createContext, Fragment, type ReactNode, useContext, useState } from "react";
import { Tip } from "@/components/tip";
import {
  axisX,
  changeCommand,
  type Folded,
  fold,
  HORIZON,
  human,
  isDue,
  TICKS,
  type TimerGroup,
  TRASH_ROWS,
  whenParts,
} from "@/lib/schedule";
import type { Control, Flow, Timer } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Text with `code` spans, as clove-core writes commands in its sentences. */
export function Ticked({ text }: { text: string }) {
  return text.split(/(`[^`]+`)/).map((part, i) =>
    part.startsWith("`") && part.endsWith("`") && part.length > 1 ? (
      <code key={i} className="rounded-[4px] bg-muted px-1 py-px font-mono text-[0.92em] text-foreground">
        {part.slice(1, -1)}
      </code>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  );
}

/** Opens the settings page on a control. None: the chips don't link (tests, tooltips). */
export const OpenControl = createContext<((c: Control) => void) | null>(null);

const CHIP =
  "inline-flex max-w-full items-center gap-1 rounded-md border px-1.5 py-px text-[11.5px] leading-[18px] [&_svg]:size-3 [&_svg]:shrink-0";

const KIND_TIP: Record<Control["kind"], string> = {
  setting: "A setting: click to change it in Settings",
  command: "Set for the whole machine when the service is installed: click for the service settings",
  fixed: "Built into clove: no setting changes it",
};

/** What a control is and how to change it, for its tooltip. */
function ControlTip({ c }: { c: Control }) {
  const cmd = changeCommand(c);
  return (
    <div className="flex max-w-[20rem] flex-col gap-1 py-0.5 text-[12px]">
      <span className="font-medium">{KIND_TIP[c.kind]}</span>
      {c.kind === "fixed" && (
        <span className="opacity-80">
          The {c.name} is {c.value}.
        </span>
      )}
      {cmd && (
        <span className="opacity-80">
          Or in a terminal: <code className="font-mono">{cmd}</code>
        </span>
      )}
      {c.name.startsWith("[[") && <span className="opacity-80">Each step's watch list, in .clove.toml.</span>}
    </div>
  );
}

/**
 * A setting (sage, links to Settings), a machine-wide command (outlined,
 * links to the service) or a built-in value (dashed, with a lock).
 */
export function ControlChip({ c }: { c: Control }) {
  const open = useContext(OpenControl);
  if (c.kind === "fixed")
    return (
      <Tip content={<ControlTip c={c} />}>
        <span data-control="fixed" className={cn(CHIP, "border-dashed border-foreground/20 text-muted-foreground")}>
          <Lock aria-hidden="true" />
          <span className="font-medium text-foreground/80 tabular-nums">{c.value}</span>
          <span>fixed</span>
        </span>
      </Tip>
    );
  const body = (
    <>
      {c.kind === "command" && <SquareTerminal aria-hidden="true" className="opacity-70" />}
      <span className="truncate font-mono">{c.name}</span>
      {c.value && (
        <span className="font-semibold text-foreground tabular-nums">
          {c.kind === "setting" ? "= " : ""}
          {c.value}
        </span>
      )}
      {open && <ArrowUpRight aria-hidden="true" className="opacity-50 transition-opacity group-hover:opacity-100" />}
    </>
  );
  const look =
    c.kind === "setting" ? "border-sage/30 bg-sage-soft text-bottle" : "border-border bg-muted/60 text-foreground/80";
  return (
    <Tip content={<ControlTip c={c} />}>
      {open ? (
        <button
          type="button"
          data-control={c.kind}
          onClick={() => open(c)}
          className={cn(
            CHIP,
            look,
            "group cursor-pointer transition-colors hover:border-bottle/50 hover:bg-bottle-soft",
          )}
        >
          {body}
        </button>
      ) : (
        <span data-control={c.kind} className={cn(CHIP, look)}>
          {body}
        </span>
      )}
    </Tip>
  );
}

/** A wait; `fixed`: the built-in value that times it, marked with a lock. */
export function WaitChip({ children, fixed }: { children: ReactNode; fixed?: Control }) {
  const chip = (
    <span className="inline-flex items-center gap-1 rounded-full border border-amber/25 bg-amber/10 px-2 py-px text-[11.5px] leading-[18px] font-medium text-amber [&_svg]:size-3">
      <Clock aria-hidden="true" />
      {children}
      {fixed && (
        <span
          data-control="fixed"
          className="ml-0.5 flex items-center gap-0.5 border-l border-amber/25 pl-1.5 font-normal opacity-80"
        >
          <Lock aria-hidden="true" />
          fixed
        </span>
      )}
    </span>
  );
  return fixed ? <Tip content={<ControlTip c={fixed} />}>{chip}</Tip> : chip;
}

function OffBanner({ why, className }: { why: string; className?: string }) {
  return (
    <div
      role="note"
      className={cn(
        "flex items-start gap-2 rounded-lg border border-amber/25 bg-amber/10 px-3 py-2 text-[12.5px] text-amber [&_svg]:mt-0.5 [&_svg]:size-3.5 [&_svg]:shrink-0",
        className,
      )}
    >
      <PowerOff aria-hidden="true" />
      <span>
        <span className="font-semibold">Off:</span> <Ticked text={why} />
      </span>
    </div>
  );
}

/**
 * One background behaviour as a chain of steps down a rail. A step's wait
 * sits on the rail just above it: the time that passes before it happens.
 */
const FLOW_ICONS: Record<string, typeof Workflow> = {
  "new-clone": CopyPlus,
  "golden-refresh": RefreshCw,
  "merged-clone": GitMerge,
  branches: GitBranch,
};

export function FlowCard({ flow }: { flow: Flow }) {
  const Icon = FLOW_ICONS[flow.id] ?? Workflow;
  return (
    <section
      aria-label={flow.title}
      data-off={flow.off ? "" : undefined}
      className="flex flex-col gap-3 rounded-xl border bg-card px-5 pt-4 pb-5"
    >
      <header className="flex items-start gap-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-bottle/20 bg-bottle-soft text-bottle">
          <Icon aria-hidden="true" className="size-4" />
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3 className="text-[14px] font-semibold tracking-tight">{flow.title}</h3>
          <p className="text-[12.5px] leading-relaxed text-muted-foreground">
            <Ticked text={flow.summary} />
          </p>
        </div>
      </header>
      {flow.off && <OffBanner why={flow.off} />}
      <ol className={cn("flex flex-col", flow.off && "opacity-60")}>
        {flow.steps.map((s, i) => {
          const pinned = s.wait ? s.controls?.find((c) => c.kind === "fixed") : undefined;
          const chips = (s.controls ?? []).filter((c) => c !== pinned);
          return (
            <li key={s.text} className="flex flex-col">
              {s.wait && (
                <div className="flex items-center gap-3">
                  <span aria-hidden="true" className="flex w-[22px] shrink-0 justify-center self-stretch">
                    <span className={cn("w-px border-l border-dashed border-amber/60", i === 0 ? "mt-1" : "")} />
                  </span>
                  <span className="py-1.5">
                    <WaitChip fixed={pinned}>{s.wait}</WaitChip>
                  </span>
                </div>
              )}
              <div className="flex gap-3">
                <span className="flex w-[22px] shrink-0 flex-col items-center">
                  <span className="flex size-[22px] shrink-0 items-center justify-center rounded-full border border-bottle/30 bg-bottle-soft text-[11.5px] font-semibold tabular-nums text-bottle">
                    {i + 1}
                  </span>
                  {i < flow.steps.length - 1 && (
                    <span aria-hidden="true" className="w-px flex-1 bg-border" style={{ minHeight: 10 }} />
                  )}
                </span>
                <div className={cn("flex min-w-0 flex-1 flex-col gap-1.5 pt-0.5", i < flow.steps.length - 1 && "pb-3")}>
                  <p className="text-[13px] leading-[1.5]">
                    <Ticked text={s.text} />
                  </p>
                  {chips.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {chips.map((c) => (
                        <ControlChip key={c.name} c={c} />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** How the chips on the flows read. */
export function FlowLegend() {
  return (
    <p className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[12px] text-muted-foreground">
      <span className="flex items-center gap-1.5">
        <WaitChip>wait</WaitChip> time before the step
      </span>
      <span className="flex items-center gap-1.5">
        <span className={cn(CHIP, "border-sage/30 bg-sage-soft font-mono text-bottle")}>setting</span> you can change it
      </span>
      <span className="flex items-center gap-1.5">
        <span className={cn(CHIP, "border-border bg-muted/60 text-foreground/80")}>
          <SquareTerminal aria-hidden="true" className="opacity-70" />
          <span className="font-mono">command</span>
        </span>
        set when the service is installed
      </span>
      <span className="flex items-center gap-1.5">
        <span className={cn(CHIP, "border-dashed border-foreground/20 text-muted-foreground")}>
          <Lock aria-hidden="true" />
          fixed
        </span>
        built into clove
      </span>
    </p>
  );
}

function ControlRow({ c, children }: { c: Control; children?: ReactNode }) {
  const open = useContext(OpenControl);
  return (
    <li className="grid min-h-9 grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 border-b border-dashed px-4 py-1.5 last:border-b-0">
      <Tip content={c.kind === "fixed" ? undefined : <ControlTip c={c} />}>
        <span className="flex min-w-0 items-baseline gap-2">
          <span className={cn("truncate text-[12.5px]", c.kind !== "fixed" && "font-mono")}>{c.name}</span>
          {children}
        </span>
      </Tip>
      <span className="text-[12.5px] font-semibold tabular-nums">
        {c.value || <span className="font-normal text-faint">per step</span>}
      </span>
      {c.kind === "fixed" ? (
        <Lock aria-hidden="true" className="size-3.5 text-faint" />
      ) : open ? (
        <button
          type="button"
          onClick={() => open(c)}
          className="flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[12px] text-bottle hover:bg-bottle-soft [&_svg]:size-3.5"
        >
          Change <ArrowUpRight aria-hidden="true" />
        </button>
      ) : (
        <span />
      )}
    </li>
  );
}

/**
 * Every value the flows and timers use, split in two: what you can change
 * (and where), and what is built into clove.
 */
export function ControlsCard({ controls, repo }: { controls: Control[]; repo: string }) {
  const changeable = controls.filter((c) => c.kind !== "fixed");
  const fixed = controls.filter((c) => c.kind === "fixed");
  return (
    <section
      aria-label="What decides the timings"
      className="grid overflow-hidden rounded-xl border bg-card @min-[820px]:grid-cols-[3fr_2fr]"
    >
      <div className="flex flex-col">
        <header className="border-b px-4 pt-3 pb-2">
          <h3 className="text-[13px] font-semibold">You can change</h3>
          <p className="text-[12px] text-muted-foreground">
            {repo}'s settings, here or with <code className="font-mono text-[11.5px]">clove config set</code>; the
            service's interval is for the whole machine
          </p>
        </header>
        <ul>
          {changeable.map((c) => (
            <ControlRow key={c.name} c={c}>
              {c.kind === "command" && <span className="shrink-0 text-[11px] text-faint">machine-wide</span>}
            </ControlRow>
          ))}
        </ul>
      </div>
      <div className="flex flex-col border-t bg-muted/25 @min-[820px]:border-t-0 @min-[820px]:border-l">
        <header className="border-b px-4 pt-3 pb-2">
          <h3 className="flex items-center gap-1.5 text-[13px] font-semibold">
            <Lock aria-hidden="true" className="size-3.5 text-muted-foreground" />
            Built into clove
          </h3>
          <p className="text-[12px] text-muted-foreground">Constants in clove's code: no setting changes them</p>
        </header>
        <ul>
          {fixed.map((c) => (
            <ControlRow key={c.name} c={c} />
          ))}
        </ul>
      </div>
    </section>
  );
}

const pct = (f: number) => `${(f * 100).toFixed(3)}%`;

const AXIS_LABEL = (secs: number) => (secs === HORIZON ? "1d" : human(secs));

/** The tick labels over the track column: a day ago, now, a day ahead. */
export function Axis({ className }: { className?: string }) {
  const ticks = [...TICKS.map((s) => -s), 0, ...[...TICKS].reverse()];
  return (
    <div aria-hidden="true" className={cn("relative h-5 text-[11px] tabular-nums text-faint", className)}>
      {ticks.map((s) => {
        const x = axisX(s, 0);
        const edge = x === 0 ? "start" : x === 1 ? "end" : "mid";
        return (
          <span
            key={s}
            data-tick={s}
            className={cn(
              "absolute top-0 whitespace-nowrap",
              edge === "mid" && "-translate-x-1/2",
              edge === "end" && "-translate-x-full",
              s === 0 && "font-semibold text-bottle",
            )}
            style={{ left: pct(x) }}
          >
            {s === 0 ? "now" : s === -HORIZON ? "1d ago" : s === HORIZON ? "in 1d" : AXIS_LABEL(Math.abs(s))}
          </span>
        );
      })}
    </div>
  );
}

/** The faint tick lines and the now line, under every row's marks. */
function Grid() {
  return (
    <>
      {TICKS.flatMap((s) => [-s, s]).map((s) => (
        <line
          key={s}
          x1={pct(axisX(s, 0))}
          x2={pct(axisX(s, 0))}
          y1="0"
          y2="100%"
          stroke="var(--border)"
          strokeDasharray="2 3"
        />
      ))}
      <line x1="50%" x2="50%" y1="0" y2="100%" stroke="var(--bottle)" strokeOpacity="0.55" strokeWidth="1.5" />
    </>
  );
}

function Diamond({ x, className, size = 5 }: { x: number; className?: string; size?: number }) {
  return (
    <svg x={pct(x)} y="50%" overflow="visible" className={className} aria-hidden="true">
      <path d={`M0 ${-size} L${size} 0 L0 ${size} L${-size} 0Z`} />
    </svg>
  );
}

/** A row's marks: ● when it last happened, ◆ when it happens next, the line between. */
export function Track({ timer, now }: { timer: Timer; now: number }) {
  const due = isDue(timer, now);
  const last = timer.last !== undefined ? axisX(timer.last, now) : undefined;
  const next = timer.next !== undefined ? (due ? 0.5 : axisX(timer.next, now)) : undefined;
  return (
    <svg className="block h-[34px] w-full overflow-visible" aria-hidden="true">
      <Grid />
      <line x1="0" x2="100%" y1="50%" y2="50%" stroke="var(--border)" />
      {last !== undefined && next !== undefined && (
        <line
          data-span=""
          x1={pct(Math.min(last, next))}
          x2={pct(Math.max(last, next))}
          y1="50%"
          y2="50%"
          stroke={due ? "var(--amber)" : "var(--bottle)"}
          strokeOpacity="0.7"
          strokeWidth="2"
        />
      )}
      {last !== undefined && <circle data-mark="last" cx={pct(last)} cy="50%" r="4" fill="var(--bottle)" />}
      {next !== undefined &&
        (due ? (
          <g data-mark="due">
            <circle cx="50%" cy="50%" r="9" fill="var(--amber)" fillOpacity="0.18" />
            <Diamond x={0.5} size={6} className="fill-amber" />
          </g>
        ) : (
          <g data-mark="next">
            <Diamond x={next} className="fill-card stroke-bottle [stroke-width:1.75]" />
          </g>
        ))}
    </svg>
  );
}

const dateTime = (unix: number) =>
  new Date(unix * 1000).toLocaleString(undefined, {
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

/** What hovering a row tells: what it does, the rule, the setting, the exact times. */
export function TimerDetails({ timer, now }: { timer: Timer; now: number }) {
  return (
    <div className="flex max-w-[26rem] flex-col gap-1.5 py-1 text-[12px] leading-snug">
      <p>
        <span className="font-semibold">{timer.name}</span>
        {timer.subject && <span className="font-mono opacity-80"> · {timer.subject}</span>}
      </p>
      <p className="opacity-85">
        <Ticked text={timer.does} />
      </p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
        <dt className="opacity-60">Rule</dt>
        <dd>{timer.rule}</dd>
        {(timer.controls ?? []).map((c) => (
          <Fragment key={c.name}>
            <dt className="opacity-60">
              {c.kind === "fixed" ? "Fixed" : c.kind === "command" ? "Command" : "Setting"}
            </dt>
            <dd>
              <span className={cn(c.kind !== "fixed" && "font-mono")}>{c.name}</span>
              {c.value && <span className="font-semibold"> {c.kind === "setting" ? `= ${c.value}` : c.value}</span>}
            </dd>
          </Fragment>
        ))}
        {timer.last !== undefined && (
          <>
            <dt className="opacity-60">Last</dt>
            <dd className="tabular-nums">{dateTime(timer.last)}</dd>
          </>
        )}
        {timer.next !== undefined && (
          <>
            <dt className="opacity-60">Next</dt>
            <dd className="tabular-nums">
              {dateTime(timer.next)}
              {timer.next <= now && " (due)"}
            </dd>
          </>
        )}
      </dl>
      {timer.note && <p className="opacity-75">{timer.note}</p>}
      {timer.off && <p className="font-medium text-amber">Off: {timer.off}</p>}
    </div>
  );
}

const ROW = "grid grid-cols-[minmax(150px,200px)_minmax(0,1fr)_minmax(150px,210px)] items-center gap-x-4 px-5";

export function TimerRow({ timer, now }: { timer: Timer; now: number }) {
  const due = isDue(timer, now);
  const { last, next } = whenParts(timer, now);
  return (
    <Tip content={<TimerDetails timer={timer} now={now} />} side="bottom" align="start">
      <div
        // biome-ignore lint/a11y/noNoninteractiveTabindex: focus shows the row's details, as hover does.
        tabIndex={0}
        data-timer={timer.id}
        data-due={due ? "" : undefined}
        data-off={timer.off ? "" : undefined}
        className={cn(
          ROW,
          "py-1 outline-none transition-colors hover:bg-accent/40 focus-visible:bg-accent/50",
          due && "bg-amber/[0.06]",
          timer.off && "opacity-50",
        )}
      >
        <div className="flex min-w-0 flex-col">
          <span className="flex items-center gap-1.5 truncate text-[13px] font-medium">
            {timer.name}
            {timer.off && (
              <span className="rounded-full border border-amber/30 px-1.5 text-[10.5px] leading-4 font-semibold text-amber">
                off
              </span>
            )}
          </span>
          {timer.subject && (
            <span className="truncate font-mono text-[11.5px] text-muted-foreground">{timer.subject}</span>
          )}
        </div>
        <Track timer={timer} now={now} />
        <div className="flex min-w-0 flex-col text-[12px] tabular-nums leading-snug">
          {next && <span className={cn(due ? "font-medium text-amber" : "truncate text-foreground/85")}>{next}</span>}
          {last && <span className="truncate text-muted-foreground">{last}</span>}
        </div>
      </div>
    </Tip>
  );
}

/** The trash rows past the first few, as one row of diamonds and a range. */
function FoldedRow({
  hidden,
  soonest,
  latest,
  now,
  open,
  onToggle,
}: {
  hidden: Timer[];
  soonest?: number;
  latest?: number;
  now: number;
  open: boolean;
  onToggle: () => void;
}) {
  const a = soonest !== undefined ? axisX(soonest, now) : undefined;
  const b = latest !== undefined ? axisX(latest, now) : undefined;
  const range =
    soonest !== undefined && latest !== undefined
      ? soonest === latest
        ? `deleted in ${human(soonest - now)}`
        : `deleted in ${human(soonest - now)} to ${human(latest - now)}`
      : null;
  return (
    <div data-folded={hidden.length} className={cn(ROW, "py-1")}>
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex w-fit items-center gap-1 rounded-md px-1.5 py-1 -ml-1.5 text-[12.5px] text-bottle hover:bg-bottle-soft [&_svg]:size-3.5"
      >
        {open ? (
          <>
            Show fewer <ChevronUp />
          </>
        ) : (
          <>
            +{hidden.length} more in the trash <ChevronDown />
          </>
        )}
      </button>
      {open ? (
        <span />
      ) : (
        <svg className="block h-[34px] w-full overflow-visible" aria-hidden="true">
          <Grid />
          <line x1="0" x2="100%" y1="50%" y2="50%" stroke="var(--border)" />
          {a !== undefined && b !== undefined && (
            <rect
              x={pct(Math.min(a, b))}
              width={pct(Math.max(Math.abs(b - a), 0.004))}
              y="35%"
              height="30%"
              rx="3"
              fill="var(--bottle)"
              fillOpacity="0.16"
            />
          )}
          {hidden.map(
            (t) =>
              t.next !== undefined && (
                <Diamond
                  key={`${t.subject}-${t.next}`}
                  x={isDue(t, now) ? 0.5 : axisX(t.next, now)}
                  size={4}
                  className="fill-card stroke-bottle [stroke-width:1.5]"
                />
              ),
          )}
        </svg>
      )}
      <span className="truncate text-[12px] text-muted-foreground tabular-nums">{open ? "" : range}</span>
    </div>
  );
}

/** Rows, with the trash past the first few folded into one. */
export function TimerRows({ timers, now, foldTrash }: { timers: Timer[]; now: number; foldTrash?: boolean }) {
  const [open, setOpen] = useState(false);
  const f: Folded = foldTrash ? fold(timers, TRASH_ROWS) : { shown: timers, hidden: [] };
  const rows = open ? timers : f.shown;
  return (
    <>
      {rows.map((t) => (
        <TimerRow key={`${t.id}-${t.subject ?? ""}-${t.last ?? ""}`} timer={t} now={now} />
      ))}
      {f.hidden.length > 0 && (
        <FoldedRow
          hidden={f.hidden}
          soonest={f.soonest}
          latest={f.latest}
          now={now}
          open={open}
          onToggle={() => setOpen(!open)}
        />
      )}
    </>
  );
}

export function GroupHeading({ title, hint, icon }: { title: ReactNode; hint?: string; icon?: ReactNode }) {
  return (
    <div className={cn(ROW, "border-t pt-3 pb-1 first:border-t-0")}>
      <h3 className="col-span-3 flex items-center gap-2 text-[12px] font-semibold tracking-wide text-muted-foreground uppercase">
        {icon}
        {title}
        {hint && <span className="font-normal tracking-normal normal-case text-faint">· {hint}</span>}
      </h3>
    </div>
  );
}

/** The "When" card: a shared log-scale axis, then rows by group. */
export function Timeline({
  machine,
  repo,
  now,
}: {
  machine: Timer[];
  repo?: { name: ReactNode; groups: TimerGroup[] };
  now: number;
}) {
  return (
    <section aria-label="Timeline" className="overflow-hidden rounded-xl border bg-card pb-2">
      <div className={cn(ROW, "sticky top-0 border-b bg-card/95 pt-3 pb-1.5 backdrop-blur")}>
        <span className="text-[11.5px] text-faint">Timer</span>
        <Axis />
        <span className="text-[11.5px] text-faint">When</span>
      </div>
      <GroupHeading title="This machine" hint="the background service, for every repository" />
      <TimerRows timers={machine} now={now} />
      {repo?.groups.map((g) => (
        <Fragment key={g.id}>
          <GroupHeading
            title={
              g.id === "repo" ? (
                repo.name
              ) : (
                <>
                  {repo.name} <span className="text-faint">/</span> {g.title}
                </>
              )
            }
            hint={g.hint}
          />
          <TimerRows timers={g.timers} now={now} foldTrash={g.id === "trash"} />
        </Fragment>
      ))}
    </section>
  );
}

export function TimelineLegend() {
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-muted-foreground">
      <span className="flex items-center gap-1.5">
        <svg aria-hidden="true" width="10" height="10">
          <circle cx="5" cy="5" r="4" fill="var(--bottle)" />
        </svg>
        last time
      </span>
      <span className="flex items-center gap-1.5">
        <svg aria-hidden="true" width="12" height="12" overflow="visible">
          <path d="M6 1 L11 6 L6 11 L1 6Z" className="fill-card stroke-bottle [stroke-width:1.75]" />
        </svg>
        next time
      </span>
      <span className="flex items-center gap-1.5">
        <svg aria-hidden="true" width="12" height="12" overflow="visible">
          <path d="M6 0 L12 6 L6 12 L0 6Z" className="fill-amber" />
        </svg>
        due now, waiting on whatever runs it
      </span>
      <span className="opacity-60">dimmed: turned off</span>
      <span className="text-faint">
        Log scale, a day each way: the next minutes get as much room as the next hours.
      </span>
    </p>
  );
}
