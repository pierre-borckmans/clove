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
import { type MouseEvent, memo, type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { attentionText } from "@/lib/attention";
import { type CloneAction, type CloneActionId, pick } from "@/lib/clone-actions";
import type { TreeRow } from "@/lib/fork-tree";
import { bytes, since } from "@/lib/format";
import type { CloneInfo, CloneProcess, MergeCheck, SessionLink } from "@/lib/types";
import { setUi } from "@/lib/ui";
import { cn } from "@/lib/utils";
import { CloneMenu, CloneMenuItems } from "./clone-menu";
import { PointerMenu } from "./pointer-menu";
import { holders, InUse, busy as inUseBy } from "./processes";
import { SessionSubtitle, SessionsPill } from "./sessions";

export const COLS = cn(
  "grid h-[58px] items-center gap-x-2.5 px-3 grid-cols-[14px_16px_minmax(0,1fr)_112px_64px_52px]",
  "@min-[760px]:grid-cols-[14px_16px_minmax(0,1fr)_128px_74px_104px]",
  "@min-[1000px]:grid-cols-[14px_16px_minmax(0,1fr)_146px_150px_182px]",
  "@min-[1300px]:grid-cols-[14px_16px_minmax(0,1fr)_166px_178px_210px]",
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
  const state = busy ? "busy" : c.issue ? "warn" : !c.mounted ? "unmounted" : failed ? "warn" : "mounted";
  return (
    <div
      role="option"
      tabIndex={-1}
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
        "group rounded-lg transition-colors [contain-intrinsic-size:auto_58px] [content-visibility:auto]",
        COLS,
        picked ? "bg-bottle-soft" : "hover:bg-muted focus-within:bg-muted",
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
          <span className="flex items-center" role="img" aria-label={state}>
            <svg
              viewBox="0 0 18 18"
              className={cn(
                "size-[16px]",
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
        </TooltipContent>
      </Tooltip>

      <div className="flex min-w-0 items-center self-stretch overflow-hidden">
        {tree && tree.depth > 0 && <TreeGutter row={tree} />}
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-1 @min-[760px]:gap-1.5">
            <span
              title={c.name === c.branch ? `Branch: ${c.name}` : c.name}
              className={cn(
                "truncate text-[13.5px] font-[550] tracking-[-0.012em]",
                !c.mounted && "text-muted-foreground",
              )}
            >
              {c.name}
            </span>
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
                className="flex shrink-0 items-center gap-1 rounded px-1 text-[11.5px] text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
              >
                <ChevronRight className={cn("size-3 transition-transform", tree.open && "rotate-90")} />
                {tree.forks}
                <span className="hidden @min-[760px]:inline">fork{tree.forks === 1 ? "" : "s"}</span>
              </button>
            )}
            {apart && (
              <span
                title={
                  apart.group
                    ? `Filed in ${apart.group}; listed under its parent`
                    : "In no group; listed under its parent"
                }
                className="flex max-w-[25%] items-center gap-1 text-[11.5px] text-muted-foreground"
              >
                {apart.group ? (
                  <span className="size-2 rounded-full" style={{ background: apart.color }} />
                ) : (
                  <span className="size-2 rounded-full border border-muted-foreground/60" />
                )}
                <span className="truncate">{apart.group ?? "no group"}</span>
              </span>
            )}
            {c.operation && (
              <span
                title="Fix the conflicts and git add them, then Continue update from the menu (or Abort)"
                className="flex max-w-[44%] items-center gap-1 rounded-lg bg-amber/12 px-1.5 text-[11px] leading-[18px] text-amber"
              >
                <TriangleAlert className="size-3" />
                <span className="truncate">{c.operation}: conflicts</span>
              </span>
            )}
            {c.removing_when_free ? (
              <button
                type="button"
                title={
                  inUseBy(procs).length
                    ? `Waits for ${holders(inUseBy(procs))} to exit: show them`
                    : "Goes once nothing uses it"
                }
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
            ) : (
              c.mounted && <InUse root={root} name={c.name} procs={procs} />
            )}
            <SessionsPill root={root} name={c.name} links={links} />
            {c.issue && (
              <span className="flex max-w-[44%] items-center gap-1 rounded-lg bg-amber/12 px-1.5 text-[11px] leading-[18px] text-amber">
                <TriangleAlert className="size-3" />
                <span className="truncate" title={c.issue}>
                  {c.issue}
                </span>
              </span>
            )}
            {failed && (
              <span className="flex max-w-[44%] items-center gap-1 rounded-lg bg-amber/12 px-1.5 text-[11px] leading-[18px] text-amber">
                <TriangleAlert className="size-3" />
                <span className="truncate" title={c.failed_steps.join(", ")}>
                  {c.failed_steps.join(", ")} failed
                </span>
              </span>
            )}
          </div>
          <div className="mt-0.5 flex min-w-0 items-center gap-1.5 font-mono text-[11.5px] text-muted-foreground">
            {c.branch === c.name ? null : c.branch ? (
              <>
                <GitBranch className="size-3 shrink-0 text-faint" />
                <span className="truncate" title={c.branch}>
                  {c.branch}
                </span>
              </>
            ) : (
              <>
                <GitCommitHorizontal className="size-3 shrink-0 text-faint" />
                <span className="truncate">detached at {c.head?.slice(0, 8)}</span>
              </>
            )}
            {c.forked_from && (
              <span
                className="flex min-w-0 items-center gap-1 font-sans text-[11px] text-muted-foreground"
                title={`Forked from ${c.forked_from}`}
              >
                <GitFork className="size-3 shrink-0" /> <span className="truncate">{c.forked_from}</span>
              </span>
            )}
            <span className="hidden min-w-0 @min-[900px]:flex">
              <SessionSubtitle links={links} />
            </span>
            {stale && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="shrink-0 font-sans text-[11px] text-muted-foreground">
                    · gen {c.golden_generation}
                  </span>
                </TooltipTrigger>
                <TooltipContent>Made from an older golden image</TooltipContent>
              </Tooltip>
            )}
            {!!c.checkpoints && (
              <button
                type="button"
                title={`${c.checkpoints} checkpoint${c.checkpoints === 1 ? "" : "s"}: rewind…`}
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
            )}
          </div>
        </div>
      </div>

      <button
        type="button"
        disabled={!c.mounted}
        onClick={(e) => {
          e.stopPropagation();
          act("diff")?.run();
        }}
        title={c.mounted ? "View changes (D)" : undefined}
        className="-mx-1.5 flex min-w-0 items-center h-[44px] rounded-md px-1.5 text-left enabled:hover:bg-foreground/[0.04] disabled:cursor-default"
      >
        <Changes clone={c} check={check} />
      </button>

      <div className="grid items-center text-right text-[12px] text-muted-foreground tabular-nums @min-[1000px]:grid-cols-2">
        <span title={`Created ${new Date(c.created_at * 1000).toLocaleString()}`}>{since(c.created_at)}</span>
        <span
          className="text-[11.5px] text-muted-foreground/85 @min-[1000px]:text-[12px]"
          title={c.own_bytes === undefined ? "Measuring what it holds of its own" : "Disk space owned by this clone"}
        >
          {c.own_bytes === undefined ? "…" : bytes(c.own_bytes)}
        </span>
      </div>
      <div className="flex items-center justify-end gap-0.5">
        <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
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
  // The last PR check: merged leads, an open PR's number trails.
  const pr = check?.pr;
  const prParts: ReactNode[] = [];
  if (pr?.state === "merged")
    prParts.push(
      <span
        key="m"
        className="rounded-full bg-sage-soft px-1.5 text-[11px] leading-[17px] text-sage"
        title={check?.reason ?? `PR #${pr.number} merged`}
      >
        merged
      </span>,
    );
  const attention = attentionText(pr);
  // Needs attention: the PR leads, rose, with what it needs on hover.
  if (pr && attention)
    prParts.push(
      <span key="!" className="font-mono text-[11.5px] font-medium text-rose" title={attention}>
        #{pr.number}!
      </span>,
    );
  const openPr =
    pr?.state === "open" && !attention ? (
      <span key="o" className="font-mono text-[11.5px] text-muted-foreground" title={`PR #${pr.number} open`}>
        #{pr.number}
      </span>
    ) : null;
  if (!c.mounted)
    return (
      <span className="flex flex-wrap items-center gap-x-2 text-[12px] text-muted-foreground">
        {prParts}unmounted{openPr}
      </span>
    );
  const parts: ReactNode[] = [...prParts];
  if (c.ahead)
    parts.push(
      <span
        key="a"
        className="flex items-center gap-0.5 font-mono text-foreground/80"
        title={`${c.ahead} commits ahead of base`}
      >
        <ArrowUp className="size-3" />
        {c.ahead}
      </span>,
    );
  if (c.behind)
    parts.push(
      <span
        key="b"
        className="flex items-center gap-0.5 font-mono text-muted-foreground"
        title={`${c.behind} commits behind base`}
      >
        <ArrowDown className="size-3" />
        {c.behind}
      </span>,
    );
  // "modified" gets its own line under the commits and PR, so the column stays narrow.
  const modified = c.dirty && (
    <span className="flex items-center gap-1 text-amber">
      <span className="size-1.5 rounded-full bg-amber" />
      modified
    </span>
  );
  if (parts.length === 0 && !modified)
    return <span className="flex items-center gap-2.5 text-[12px] text-muted-foreground">clean{openPr}</span>;
  const commits = parts.length > 0 || openPr;
  return (
    <span className="flex min-w-0 flex-col justify-center gap-0.5 overflow-hidden text-[12px] tabular-nums">
      {commits && (
        <span className="flex min-w-0 flex-wrap items-center gap-x-1 @min-[760px]:gap-x-2">
          {parts}
          {openPr}
        </span>
      )}
      {modified}
    </span>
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
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={action.label}
          onClick={(e) => {
            e.stopPropagation();
            action.run();
          }}
          className={cn("size-7 text-muted-foreground hover:text-foreground [&_svg]:size-[15px]", className)}
        >
          <Icon />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{action.label}</TooltipContent>
    </Tooltip>
  );
}

const STEP = 14;

function TreeGutter({ row }: { row: TreeRow }) {
  const h = 58;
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
