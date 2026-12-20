import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronRight,
  Clock3,
  Ellipsis,
  GitBranch,
  GitCommitHorizontal,
  GitFork,
  History,
  TriangleAlert,
} from "lucide-react";
import { type MouseEvent, memo, useState } from "react";
import { PrIcon } from "@/components/map/pr-icon";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { attentionText } from "@/lib/attention";
import { type CloneAction, type CloneActionId, pick, shortcutText } from "@/lib/clone-actions";
import type { TreeRow } from "@/lib/fork-tree";
import { bytes, since } from "@/lib/format";
import type { CloneInfo, CloneProcess, MergeCheck, SessionLink } from "@/lib/types";
import { setUi } from "@/lib/ui";
import { cn } from "@/lib/utils";
import { CloneMenu, CloneMenuItems } from "./clone-menu";
import { PointerMenu } from "./pointer-menu";
import { holders, InUse, busy as inUseBy } from "./processes";
import { SessionSubtitle, SessionsPill } from "./sessions";
import { Tip, truncated } from "./tip";

export const COLS = cn(
  "grid min-h-[68px] items-center gap-x-2.5 px-3 grid-cols-[14px_30px_minmax(0,1fr)_112px_64px_28px]",
  "@min-[760px]:grid-cols-[14px_32px_minmax(0,1fr)_150px_108px_28px] @min-[760px]:gap-x-3",
  "@min-[1000px]:grid-cols-[14px_34px_minmax(0,1fr)_190px_158px_28px] @min-[1000px]:gap-x-4",
  "@min-[1300px]:grid-cols-[14px_34px_minmax(0,1fr)_220px_184px_28px]",
);

/** A row's pick box: shown on hover, or once any is picked. */
export function PickBox({
  checked,
  visible,
  label,
  onToggle,
}: {
  checked: boolean;
  visible: boolean;
  label: string;
  onToggle: (range: boolean) => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={checked}
      aria-label={label}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        onToggle(e.shiftKey);
      }}
      className={cn(
        "flex size-4 items-center justify-center rounded-[4px] border transition-opacity focus-visible:opacity-100",
        checked ? "border-primary bg-primary text-primary-foreground" : "border-foreground/25 bg-background",
        checked || visible ? "opacity-100" : "opacity-0 group-hover:opacity-100",
      )}
    >
      {checked && <Check className="size-3" strokeWidth={3} />}
    </button>
  );
}

/** The drag payload of clone rows: their names, as JSON. */
export const CLONES_MIME = "application/x-clove-clones";

/** Re-renders only when what it shows changes: a list can hold hundreds. */
export const CloneRow = memo(CloneRowView, (a, b) => {
  for (const k of Object.keys(b) as (keyof CloneRowProps)[]) {
    if (k !== "apart" && a[k] !== b[k]) return false;
  }
  return a.apart?.group === b.apart?.group && a.apart?.color === b.apart?.color && !a.apart === !b.apart;
});

type CloneRowProps = {
  id: string;
  clone: CloneInfo;
  root: string;
  /** Its actions: the list's one builder, shared by every row. */
  actionsFor: (c: CloneInfo) => CloneAction[];
  /** The agent sessions linked to it. */
  links: SessionLink[] | undefined;
  /** Its place in the fork tree, when the list shows one. */
  tree?: TreeRow;
  /** Folds its forks when `open` (they show now), else unfolds them; `all`: its whole subtree (Option-click). */
  onToggle: (name: string, open: boolean, all: boolean) => void;
  selected: boolean;
  picked: boolean;
  picking: boolean;
  busy: boolean;
  stale: boolean;
  check?: MergeCheck;
  /** The processes using it, from the last scan. */
  procs?: CloneProcess[];
  onPick: (name: string, range: boolean) => void;
  onSelect: (name: string, e: MouseEvent) => void;
  /** What dragging it carries to a group's section: it, or every picked clone. */
  dragNames?: (name: string) => string[];
  /** A fork filed apart from the section it lists in (its parent's): its own group. */
  apart?: { group: string | null; color?: string };
};

function CloneRowView({
  id,
  clone: c,
  root,
  tree,
  onToggle,
  selected,
  picked,
  picking,
  busy,
  stale,
  check,
  procs,
  onPick,
  onSelect,
  dragNames,
  apart,
  actionsFor,
  links,
}: CloneRowProps) {
  const [menuAt, setMenuAt] = useState<{ x: number; y: number } | null>(null);
  const actions = actionsFor(c);
  const act = (id: CloneActionId) => pick(actions, id);

  const failed = c.failed_steps.length > 0;
  const created = new Date(c.created_at * 1000).toLocaleString();
  const state = busy ? "busy" : c.issue ? "warn" : !c.mounted ? "unmounted" : failed ? "warn" : "mounted";
  return (
    // biome-ignore lint/a11y/useFocusableInteractive: The listbox owns focus and tracks this row via aria-activedescendant.
    <div
      id={id}
      role="option"
      aria-selected={selected}
      data-selected={selected}
      onMouseDown={(e) => onSelect(c.name, e)}
      onContextMenu={(e) => {
        // Right-click: the ••• menu's items, at the pointer (the mouse-down selected the row).
        e.preventDefault();
        setMenuAt({ x: e.clientX, y: e.clientY });
      }}
      onDoubleClick={(e) => {
        if (!(e.target as Element).closest("button")) act("open-editor")?.run();
      }}
      draggable={!!dragNames}
      onDragStart={(e) => {
        if (!dragNames) return;
        e.dataTransfer.setData(CLONES_MIME, JSON.stringify(dragNames(c.name)));
        e.dataTransfer.effectAllowed = "move";
      }}
      className={cn(
        "group relative mt-1.5 rounded-xl border border-border/70 transition-colors [contain-intrinsic-size:auto_68px] [content-visibility:auto]",
        COLS,
        picked
          ? "border-bottle/35 bg-bottle-soft"
          : "bg-card hover:border-bottle/25 hover:bg-muted has-[.clone-action:focus-visible]:bg-muted",
        selected &&
          "group-focus/clones:bg-bottle-soft before:absolute before:inset-y-4 before:left-0 before:w-[3px] before:rounded-full group-focus-visible/clones:before:bg-bottle",
        busy && "opacity-55",
        tree?.context && "opacity-50",
      )}
    >
      {menuAt && (
        <PointerMenu at={menuAt} onClose={() => setMenuAt(null)}>
          <CloneMenuItems clone={c} root={root} />
        </PointerMenu>
      )}
      <PickBox
        checked={picked}
        visible={picking}
        label={`Select ${c.name}`}
        onToggle={(range) => onPick(c.name, range)}
      />
      <Tooltip>
        <TooltipTrigger asChild>
          <span
            className={cn(
              "flex aspect-square items-center justify-center rounded-[10px]",
              state === "warn" ? "bg-amber/10" : state === "unmounted" ? "bg-muted" : "bg-bottle-soft",
            )}
            role="img"
            aria-label={state}
          >
            <svg
              viewBox="0 0 18 18"
              className={cn(
                "size-[17px]",
                state === "warn" ? "text-amber" : state === "unmounted" ? "text-faint" : "text-sage",
                busy && "animate-pulse",
              )}
              aria-hidden
            >
              <path
                d="M3.3 14.8C0 5.2 9.3 5.2 15.1 1.8Q15.6 15.7 3.3 14.8Z"
                fill={state === "unmounted" ? "none" : "currentColor"}
                stroke="currentColor"
                strokeLinejoin="round"
              />
              <path d="M3.2 15Q6 10 13.8 4Q6 12 4 15Z" fill="var(--background)" />
            </svg>
          </span>
        </TooltipTrigger>
        <TooltipContent side="right">
          {busy
            ? "Removing…"
            : c.issue
              ? `${c.issue}. Cleanup finishes removing it.`
              : !c.mounted
                ? "Unmounted. Mount it to use the worktree."
                : failed
                  ? `Setup failed: ${c.failed_steps.join(", ")}`
                  : "Mounted"}
          <div className="mt-1 opacity-80">
            Created {created}
            {c.own_bytes !== undefined && ` · ${bytes(c.own_bytes)} on disk`}
          </div>
        </TooltipContent>
      </Tooltip>

      <div className="flex min-w-0 items-center self-stretch overflow-hidden">
        {tree && tree.depth > 0 && <TreeGutter row={tree} />}
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-1 @min-[760px]:gap-1.5">
            <Tip content={c.name === c.branch ? `Branch: ${c.name}` : c.name} when={truncated}>
              <span
                className={cn(
                  "min-w-0 truncate text-[14px] font-semibold tracking-[-0.015em]",
                  !c.mounted && "text-muted-foreground",
                )}
              >
                {c.name}
              </span>
            </Tip>
            {tree && tree.forks > 0 && (
              <button
                type="button"
                aria-expanded={tree.open}
                aria-label={tree.open ? `Fold ${c.name}'s forks` : `Show ${c.name}'s forks`}
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggle(c.name, tree.open, e.altKey);
                }}
                className="flex shrink-0 items-center gap-1 rounded-md bg-foreground/5 px-1.5 py-0.5 text-[11.5px] text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
              >
                <ChevronRight className={cn("size-3 transition-transform", tree.open && "rotate-90")} />
                {tree.forks}
                <span className="hidden @min-[760px]:inline">fork{tree.forks === 1 ? "" : "s"}</span>
              </button>
            )}
            {apart && (
              <Tip
                content={
                  apart.group
                    ? `Filed in ${apart.group}; listed under its parent`
                    : "In no group; listed under its parent"
                }
              >
                <span className="flex max-w-[25%] items-center gap-1 text-[11.5px] text-muted-foreground">
                  {apart.group ? (
                    <span className="size-2 rounded-full" style={{ background: apart.color }} />
                  ) : (
                    <span className="size-2 rounded-full border border-muted-foreground/60" />
                  )}
                  <span className="truncate">{apart.group ?? "no group"}</span>
                </span>
              </Tip>
            )}
            {c.operation && (
              <Tip content="Fix the conflicts and git add them, then Continue update from the menu (or Abort)">
                <span className="flex max-w-[44%] items-center gap-1 rounded-lg bg-amber/12 px-1.5 text-[11px] leading-[18px] text-amber">
                  <TriangleAlert className="size-3" />
                  <span className="truncate">{c.operation}: conflicts</span>
                </span>
              </Tip>
            )}
            {c.removing_when_free ? (
              <Tip
                content={
                  inUseBy(procs).length
                    ? `Waits for ${holders(inUseBy(procs))} to exit: show them`
                    : "Goes once nothing uses it"
                }
              >
                <button
                  type="button"
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    setUi({ processes: { root, clone: c.name } });
                  }}
                  aria-label="Removing when free"
                  className="shrink-0 max-w-[42%] h-[18px] truncate rounded-full bg-foreground/[0.06] px-1.5 text-[11px] leading-[18px] text-muted-foreground hover:bg-foreground/[0.1] hover:text-foreground"
                >
                  <Clock3 className="size-3 @min-[760px]:hidden" />
                  <span className="hidden @min-[760px]:inline">
                    Removing when free{inUseBy(procs).length ? ` · waits on ${holders(inUseBy(procs))}` : ""}
                  </span>
                </button>
              </Tip>
            ) : (
              c.mounted && <InUse root={root} name={c.name} procs={procs} />
            )}
            <SessionsPill root={root} name={c.name} links={links} />
            {c.issue && (
              <span className="flex max-w-[44%] items-center gap-1 rounded-lg bg-amber/12 px-1.5 text-[11px] leading-[18px] text-amber">
                <TriangleAlert className="size-3" />
                <Tip content={c.issue} when={truncated}>
                  <span className="truncate">{c.issue}</span>
                </Tip>
              </span>
            )}
            {failed && (
              <span className="flex max-w-[44%] items-center gap-1 rounded-lg bg-amber/12 px-1.5 text-[11px] leading-[18px] text-amber">
                <TriangleAlert className="size-3" />
                <Tip content={`${c.failed_steps.join(", ")} failed`} when={truncated}>
                  <span className="truncate">{c.failed_steps.join(", ")} failed</span>
                </Tip>
              </span>
            )}
          </div>
          <div className="mt-1 flex min-w-0 items-center gap-2 font-mono text-[11.5px] text-muted-foreground empty:hidden">
            {c.branch === c.name ? null : c.branch ? (
              <Tip content={c.branch} when={truncated}>
                <span className="inline-flex min-w-0 items-center gap-1.5 rounded-md bg-foreground/[0.045] px-1.5 py-0.5">
                  <GitBranch className="size-3 shrink-0" />
                  <span className="truncate">{c.branch}</span>
                </span>
              </Tip>
            ) : (
              <>
                <GitCommitHorizontal className="size-3 shrink-0 text-faint" />
                <span className="truncate">detached at {c.head?.slice(0, 8)}</span>
              </>
            )}
            {c.forked_from && (
              <Tip content={`Forked from ${c.forked_from}`}>
                <span className="flex min-w-0 items-center gap-1 font-sans text-[11px] text-muted-foreground">
                  <GitFork className="size-3 shrink-0" /> <span className="truncate">{c.forked_from}</span>
                </span>
              </Tip>
            )}
            {links?.length && c.name === c.branch && !c.forked_from ? <SessionSubtitle links={links} /> : null}
            {stale && (
              <Tip content="Made from an older golden image">
                <span className="shrink-0 rounded-md border px-1.5 font-sans text-[10.5px] leading-[16px] text-faint">
                  Gen {c.golden_generation}
                </span>
              </Tip>
            )}
            {!!c.checkpoints && (
              <Tip content={`${c.checkpoints} checkpoint${c.checkpoints === 1 ? "" : "s"}: rewind…`}>
                <button
                  type="button"
                  aria-label={`${c.checkpoints} checkpoint${c.checkpoints === 1 ? "" : "s"}: rewind`}
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    setUi({ rewind: { root, clone: c } });
                  }}
                  className="flex shrink-0 items-center gap-1 rounded px-1 text-[11px] leading-[18px] font-sans text-muted-foreground hover:bg-bottle-soft hover:text-bottle"
                >
                  <History className="size-3" />
                  {c.checkpoints}
                </button>
              </Tip>
            )}
          </div>
        </div>
      </div>

      <Tip content={<ChangesTip clone={c} check={check} />}>
        <button
          type="button"
          data-col="changes"
          disabled={!c.mounted}
          onClick={(e) => {
            e.stopPropagation();
            act("diff")?.run();
          }}
          className="-mx-1.5 flex min-w-0 items-center min-h-[44px] rounded-md px-1.5 text-left enabled:hover:bg-foreground/[0.04] disabled:cursor-default"
        >
          <Changes clone={c} check={check} />
        </button>
      </Tip>

      <div className="grid items-center gap-y-1 text-right text-[12px] text-muted-foreground tabular-nums transition-opacity group-hover:opacity-0 group-has-[.clone-action:focus-visible]:opacity-0 @min-[1000px]:grid-cols-2">
        {/* No tooltips here: on hover the row's actions cover these two. */}
        <span>{since(c.created_at)}</span>
        <span data-col="size" className="text-[11.5px] text-muted-foreground/85 @min-[1000px]:text-[12px]">
          {c.own_bytes === undefined ? "…" : bytes(c.own_bytes)}
        </span>
      </div>
      <div className="relative flex items-center justify-end">
        <div className="absolute right-full flex items-center gap-0.5 pr-0.5 opacity-0 transition-opacity group-hover:opacity-100 has-focus-visible:opacity-100">
          {INLINE.map(({ id, className }) => {
            const a = act(id);
            return a?.enabled ? <RowAction key={id} action={a} className={className} /> : null;
          })}
        </div>
        <CloneMenu clone={c} root={root}>
          <Button
            variant="ghost"
            size="icon-sm"
            className="size-7 text-muted-foreground data-[state=open]:bg-accent"
            aria-label="More actions"
          >
            <Ellipsis className="size-4" />
          </Button>
        </CloneMenu>
      </div>
    </div>
  );
}

function Changes({ clone: c, check }: { clone: CloneInfo; check?: MergeCheck }) {
  const pr = check?.pr;
  const attention = attentionText(pr);
  const changes = c.mounted && !!(c.ahead || c.behind);
  return (
    <span className="flex min-w-0 flex-col items-start gap-1 text-[11.5px] leading-[14px] tabular-nums @min-[760px]:leading-[16px]">
      <span className="flex min-w-0 flex-wrap items-center gap-1 empty:hidden">
        {pr && (
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium",
              attention
                ? "bg-rose/10 text-rose"
                : pr.state === "merged"
                  ? "bg-[color:var(--tone-violet)]/10 text-[color:var(--tone-violet)]"
                  : pr.state === "open"
                    ? "bg-sage-soft text-sage"
                    : "bg-foreground/5 text-muted-foreground",
            )}
          >
            <PrIcon state={pr.state} className="size-3.5" />
            <span className="sr-only">PR {pr.state}</span>#{pr.number}
            {pr.state !== "open" && (
              <span
                aria-hidden
                className={cn("hidden", c.dirty || !c.mounted ? "@min-[1000px]:inline" : "@min-[760px]:inline")}
              >
                {pr.state}
              </span>
            )}
            {attention && <TriangleAlert className="size-3.5" />}
          </span>
        )}
        {!c.mounted ? (
          <span className="rounded-md bg-foreground/5 px-1.5 py-0.5 text-muted-foreground">Unmounted</span>
        ) : c.dirty ? (
          <span className="inline-flex items-center gap-1 rounded-md bg-amber/10 px-1.5 py-0.5 font-medium text-amber">
            <span className="size-1.5 rounded-full bg-amber" />
            Modified
          </span>
        ) : !pr && !changes ? (
          <span className="inline-flex items-center gap-1 rounded-md bg-sage-soft px-1.5 py-0.5 text-sage">
            <Check className="size-3" />
            Clean
          </span>
        ) : null}
      </span>
      {changes && (
        <span className="inline-flex items-center gap-2 rounded-md bg-foreground/[0.045] px-1.5 py-0.5 font-mono text-muted-foreground">
          {!!c.ahead && (
            <span className="inline-flex items-center gap-0.5 text-foreground/85">
              <ArrowUp className="size-3" />
              {c.ahead}
            </span>
          )}
          {!!c.behind && (
            <span className="inline-flex items-center gap-0.5">
              <ArrowDown className="size-3" />
              {c.behind}
            </span>
          )}
        </span>
      )}
    </span>
  );
}

/** What the Changes cell's badges mean, in one tooltip for the whole button. Never empty: `Tip` would show a blank bubble. */
export function ChangesTip({ clone: c, check }: { clone: CloneInfo; check?: MergeCheck }) {
  const pr = check?.pr;
  const counts = c.mounted
    ? [
        c.ahead ? `${c.ahead} commit${c.ahead === 1 ? "" : "s"} ahead of base` : "",
        c.behind ? `${c.behind} commit${c.behind === 1 ? "" : "s"} behind base` : "",
      ].filter(Boolean)
    : [];
  return (
    <>
      {pr && (
        <div>
          {[`PR #${pr.number} ${pr.state}`, pr.title, attentionText(pr) ?? check?.reason].filter(Boolean).join(" · ")}
        </div>
      )}
      {counts.length > 0 && <div>{counts.join(", ")}</div>}
      <div className="opacity-80">{c.mounted ? "View changes (D)" : "Mount it to see its changes (M)"}</div>
    </>
  );
}

/** The row's inline buttons, left to right; Update only at the widest. */
const INLINE: { id: CloneActionId; className: string }[] = [
  { id: "open-terminal", className: "hidden @min-[760px]:inline-flex" },
  { id: "open-editor", className: "hidden @min-[760px]:inline-flex" },
  { id: "diff", className: "hidden @min-[1000px]:inline-flex" },
  { id: "update", className: "hidden @min-[1300px]:inline-flex" },
  { id: "reveal", className: "hidden @min-[1000px]:inline-flex" },
  { id: "copy-path", className: "hidden @min-[1000px]:inline-flex" },
  { id: "remove", className: "hover:bg-destructive/10 hover:text-destructive" },
];

function RowAction({ action, className }: { action: CloneAction; className?: string }) {
  const Icon = action.icon;
  const keys = shortcutText(action.keys);
  return (
    <Tip content={keys ? `${action.label} (${keys})` : action.label}>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={action.label}
        onClick={(e) => {
          e.stopPropagation();
          action.run();
        }}
        className={cn("clone-action size-7 text-muted-foreground hover:text-foreground [&_svg]:size-[15px]", className)}
      >
        <Icon />
      </Button>
    </Tip>
  );
}

const STEP = 14;

function TreeGutter({ row }: { row: TreeRow }) {
  const h = 68;
  const w = row.depth * STEP;
  return (
    <svg width={w} height={h} className="shrink-0 text-border" aria-hidden="true">
      {row.rails.map((on, k) =>
        on ? <line key={k} x1={k * STEP + 7} x2={k * STEP + 7} y1={0} y2={h} stroke="currentColor" /> : null,
      )}
      {/* Its own connector: ├ or └ into its row. */}
      <line
        x1={(row.depth - 1) * STEP + 7}
        x2={(row.depth - 1) * STEP + 7}
        y1={0}
        y2={row.last ? h / 2 : h}
        stroke="currentColor"
      />
      <line x1={(row.depth - 1) * STEP + 7} x2={w} y1={h / 2} y2={h / 2} stroke="currentColor" />
    </svg>
  );
}
