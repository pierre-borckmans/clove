import { Link, useParams, useRouterState } from "@tanstack/react-router";
import {
  BrushCleaning,
  ChevronDown,
  GripVertical,
  HardDrive,
  History,
  Loader,
  Plus,
  Settings,
  Stethoscope,
  Trash2,
  Unplug,
  Wrench,
} from "lucide-react";
import { type KeyboardEvent, type PointerEvent, type ReactNode, useRef, useState } from "react";
import { bytes } from "@/lib/format";
import { useOpStates } from "@/lib/ops";
import { MOD } from "@/lib/platform";
import { setPrefs, usePrefs } from "@/lib/prefs";
import { useHistory, useRepoList, useRepos, useService, useSetRepoOrder, useTrash } from "@/lib/queries";
import { dropIndex, moveItem, shiftFor } from "@/lib/repo-order";
import { totalBytes } from "@/lib/trash";
import type { RepoRef, RepoSummary } from "@/lib/types";
import { setUi } from "@/lib/ui";
import { cn } from "@/lib/utils";
import { MachinesSection } from "./machine-switcher";
import { PointerMenu } from "./pointer-menu";
import { Shortcut } from "./shortcut";
import { DropdownMenuItem } from "./ui/dropdown-menu";
import { Skeleton } from "./ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "./ui/tooltip";

/** Widths of the sidebar, open and collapsed to a rail of icons. */
export const SIDEBAR = 224;
export const RAIL = 56;

/**
 * One layout for both widths. Every icon sits in a 40px slot centred on the
 * rail, so collapsing only narrows the sidebar over still icons: labels fade,
 * badges turn into dots on their icon, and tooltips take over the names.
 */
export function Sidebar({ compact = false }: { compact?: boolean }) {
  const { data: repos } = useRepos();
  // Names from the quick list until `repos` has each one's state.
  const { data: list } = useRepoList();
  const rows: (RepoRef & Partial<RepoSummary>)[] = repos ?? list ?? [];
  const ops = useOpStates();
  const params = useParams({ strict: false }) as { repoId?: string };
  const path = useRouterState({ select: (s) => s.location.pathname });
  const { toolsOpen } = usePrefs();
  const toolsActive = ["/disk", "/trash", "/doctor"].includes(path);
  const showTools = compact || toolsOpen;
  const running = ops.filter((o) => o.status === "running");
  const prunable = repos?.reduce((a, r) => a + r.prunable, 0) ?? 0;
  const { data: history } = useHistory();
  const { data: trash = [] } = useTrash();
  const autoPruned = history?.filter((e) => e.by === "auto-prune" && Date.now() / 1000 - e.at < 86_400).length ?? 0;
  const { data: serviceOn } = useService();
  const drag = useRepoDrag(
    rows.map((r) => r.root),
    compact,
  );
  const [menu, setMenu] = useState<{ x: number; y: number; repo: RepoRef } | null>(null);

  return (
    <aside className="flex h-full shrink-0 flex-col" style={{ width: SIDEBAR }}>
      <nav className="mt-3 flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto">
        <MachinesSection compact={compact} />
        <div
          className="group/section flex items-center justify-between overflow-hidden px-5 mb-1 shrink-0 transition-[height] duration-200 ease-out"
          style={{ height: compact ? 8 : 24 }}
        >
          <Fade compact={compact} className="text-[12px] font-medium text-muted-foreground">
            Repositories
          </Fade>
          <button
            type="button"
            aria-label="Add repository"
            title={`Add repository (${MOD}O)`}
            tabIndex={compact ? -1 : 0}
            onClick={() => setUi({ addRepo: true })}
            className={cn(
              "rounded p-1 text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground",
              compact && "invisible",
            )}
          >
            <Plus className="size-4" />
          </button>
        </div>
        <div className="flex flex-col transition-[gap] duration-200 ease-out" style={{ gap: compact ? 4 : 1 }}>
          {rows.map((r, i) => {
            const busy = running.some((o) => o.req.root === r.root) || r.refreshing;
            const active = params.repoId === r.id;
            return (
              <div
                key={r.id}
                {...drag.props(i)}
                data-menu-open={menu?.repo.id === r.id ? "" : undefined}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setMenu({ x: e.clientX, y: e.clientY, repo: r });
                }}
              >
                <Item
                  compact={compact}
                  active={active}
                  link={{ to: "/repo/$repoId", params: { repoId: r.id } }}
                  icon={<RepoMark name={r.name} active={active} />}
                  dot={
                    busy || r.generation === undefined
                      ? null
                      : r.generation === null
                        ? undefined
                        : r.error
                          ? "bg-destructive"
                          : r.stale
                            ? "bg-amber"
                            : "bg-sage"
                  }
                  spinning={busy}
                  big
                  label={r.name}
                  tip={
                    <>
                      {r.name}
                      {!!r.clones && <span className="ml-1.5 text-faint">{r.clones} clones</span>}
                      {i < 9 && <Shortcut keys={`mod+${i + 1}`} className="ml-1.5" />}
                    </>
                  }
                  right={
                    <>
                      {busy ? (
                        <Loader className="size-3 animate-spin text-bottle [animation-duration:1.4s]" />
                      ) : r.generation === undefined ? (
                        <Skeleton className="h-2 w-5 group-hover:hidden" />
                      ) : (
                        <RepoState repo={r as RepoSummary} />
                      )}
                      {!busy && i < 9 && (
                        <span className="hidden font-mono text-[11px] text-faint group-hover:inline">
                          {MOD}
                          {i + 1}
                        </span>
                      )}
                    </>
                  }
                />
                {!compact && rows.length > 1 && (
                  <GripVertical
                    aria-hidden
                    className="pointer-events-none absolute top-1/2 left-1.5 size-3 -translate-y-1/2 text-faint opacity-0 transition-opacity group-hover/repo:opacity-100 group-data-[dragging]/repo:opacity-100"
                  />
                )}
              </div>
            );
          })}
          {compact && (
            <Item
              compact={compact}
              onClick={() => setUi({ addRepo: true })}
              muted
              icon={<Plus />}
              label="Add repository…"
              tip={
                <>
                  Add repository… <Shortcut keys="mod+o" className="ml-1.5" />
                </>
              }
            />
          )}
        </div>
      </nav>

      {menu && (
        <PointerMenu at={menu} onClose={() => setMenu(null)}>
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => setUi({ removeRepo: { root: menu.repo.root, name: menu.repo.name } })}
          >
            <Unplug /> Remove from clove…
          </DropdownMenuItem>
        </PointerMenu>
      )}

      <div className="flex flex-col pb-3 transition-[gap] duration-200 ease-out" style={{ gap: compact ? 4 : 1 }}>
        <Item
          compact={compact}
          active={path === "/cleanup"}
          link={{ to: "/cleanup" }}
          icon={<BrushCleaning />}
          label="Cleanup"
          dot={prunable > 0 ? "bg-sage" : undefined}
          tip={prunable > 0 ? `Cleanup · ${prunable} merged` : "Cleanup"}
          right={
            prunable > 0 ? (
              <span className="rounded-full px-1 text-[11.5px] leading-[18px] text-sage">{prunable} merged</span>
            ) : null
          }
        />
        <Item
          compact={compact}
          active={path === "/history"}
          link={{ to: "/history" }}
          icon={<History />}
          label="History"
          dot={autoPruned > 0 ? "bg-amber" : undefined}
          tip={autoPruned > 0 ? `History · ${autoPruned} pruned today` : "History"}
          right={
            autoPruned > 0 ? (
              <span
                title="Auto-pruned in the last day"
                className="rounded-full px-1 text-[11.5px] leading-[18px] text-amber"
              >
                {autoPruned} pruned
              </span>
            ) : null
          }
        />
        <div>
          <button
            type="button"
            inert={compact}
            aria-controls="sidebar-tools"
            aria-expanded={showTools}
            className={cn(
              "mx-2 flex w-[calc(100%-16px)] items-center overflow-hidden rounded-lg text-[13px] text-foreground/85 transition-[height,opacity,background-color] duration-200 ease-out hover:bg-foreground/5",
              compact ? "h-0 opacity-0" : "h-[36px]",
            )}
            onClick={() => setPrefs({ toolsOpen: !toolsOpen })}
            title="Doctor, Disk usage, Trash"
          >
            <Wrench className="mx-[13px] size-4 text-muted-foreground" />
            <span className={cn(toolsActive && !showTools && "font-semibold text-bottle")}>Tools</span>
            <ChevronDown
              className={cn(
                "ml-auto mr-3 size-3.5 text-muted-foreground transition-transform duration-200 ease-out",
                showTools && "rotate-180",
              )}
            />
          </button>
          <div
            id="sidebar-tools"
            aria-hidden={!showTools}
            inert={!showTools}
            className={cn(
              "grid transition-[grid-template-rows,opacity] duration-200 ease-out",
              showTools ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
            )}
          >
            <div
              className={cn(
                "flex min-h-0 flex-col overflow-hidden transition-[padding,gap] duration-200 ease-out",
                compact ? "gap-[4px]" : "pl-[22px]",
              )}
            >
              <Item
                compact={compact}
                active={path === "/doctor"}
                link={{ to: "/doctor" }}
                icon={<Stethoscope />}
                label="Doctor"
              />
              <Item
                compact={compact}
                active={path === "/disk"}
                link={{ to: "/disk" }}
                icon={<HardDrive />}
                label="Disk usage"
              />
              <Item
                compact={compact}
                active={path === "/trash"}
                link={{ to: "/trash" }}
                icon={<Trash2 />}
                count={trash.length}
                label="Trash"
                tip={trash.length ? `Trash · ${trash.length} · ${bytes(totalBytes(trash))}` : "Trash"}
                right={
                  trash.length > 0 ? (
                    <span
                      title="Held by removed clones until they expire"
                      className="rounded-full bg-foreground/[0.06] px-1.5 font-mono text-[10.5px] leading-[18px] text-muted-foreground"
                    >
                      {bytes(totalBytes(trash))}
                    </span>
                  ) : null
                }
              />
            </div>
          </div>
        </div>
        <div className="mx-4 my-2 border-t border-sidebar-line" />
        <Item
          compact={compact}
          active={path === "/settings"}
          link={{ to: "/settings", search: params.repoId ? { repo: params.repoId } : {} }}
          icon={<Settings />}
          label="Settings"
          dot={serviceOn ? "bg-sage" : undefined}
          tip={`Settings · background service ${serviceOn ? "on" : "off"}`}
          right={<ServiceState />}
        />
      </div>
    </aside>
  );
}

/**
 * Drag a repo row to reorder the repos, or ⌥↑ / ⌥↓ on a focused one. The
 * order is clove-core's, so the CLI and the TUI list them the same way.
 */
function useRepoDrag(roots: string[], compact: boolean) {
  const setOrder = useSetRepoOrder();
  const [drag, setDrag] = useState<{ from: number; y: number; dy: number; id: number } | null>(null);
  // A drag ends with a click on the row it started from; that click must not navigate.
  const dragged = useRef(false);
  const pitch = compact ? RAIL_ITEM + 4 : ITEM_HEIGHT + 1;
  const over = drag ? dropIndex(drag.from, drag.dy, pitch, roots.length) : null;
  const move = (from: number, to: number) => {
    if (to !== from && to >= 0 && to < roots.length) setOrder.mutate(moveItem(roots, from, to));
  };

  const props = (i: number) => ({
    onPointerDown: (e: PointerEvent) => {
      dragged.current = false;
      if (e.button === 0) setDrag({ from: i, y: e.clientY, dy: Number.NaN, id: e.pointerId });
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      if (!drag || drag.id !== e.pointerId) return;
      const dy = e.clientY - drag.y;
      if (Number.isNaN(drag.dy)) {
        if (Math.abs(dy) < 4) return;
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      const max = (roots.length - 1 - drag.from) * pitch;
      setDrag({ ...drag, dy: Math.max(-drag.from * pitch, Math.min(max, dy)) });
    },
    onPointerUp: () => {
      if (drag && !Number.isNaN(drag.dy) && over !== null) {
        dragged.current = true;
        move(drag.from, over);
      }
      setDrag(null);
    },
    onPointerCancel: () => setDrag(null),
    onClickCapture: (e: { preventDefault(): void; stopPropagation(): void }) => {
      if (!dragged.current) return;
      dragged.current = false;
      e.preventDefault();
      e.stopPropagation();
    },
    // Links are natively draggable; that would cancel the pointer events.
    onDragStart: (e: { preventDefault(): void }) => e.preventDefault(),
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key === "Escape" && drag) setDrag(null);
      if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
      e.preventDefault();
      move(i, i + (e.key === "ArrowUp" ? -1 : 1));
    },
    "aria-keyshortcuts": "Alt+ArrowUp Alt+ArrowDown",
    "data-dragging": drag && !Number.isNaN(drag.dy) && drag.from === i ? "" : undefined,
    className:
      // A right-clicked row keeps a hover tint plus a ring while its menu is open,
      // so it reads as the menu's row without looking like the active repo.
      "group/repo relative data-[dragging]:z-10 data-[dragging]:cursor-grabbing data-[dragging]:[&>:first-child]:bg-foreground/[0.07] data-[dragging]:[&>:first-child]:shadow-md data-[menu-open]:[&>:first-child]:bg-foreground/[0.045] data-[menu-open]:[&>:first-child]:text-foreground data-[menu-open]:[&>:first-child]:ring-1 data-[menu-open]:[&>:first-child]:ring-foreground/25 data-[menu-open]:[&>:first-child]:ring-inset",
    style:
      drag && !Number.isNaN(drag.dy) && over !== null
        ? {
            transform: `translateY(${i === drag.from ? drag.dy : shiftFor(i, drag.from, over, pitch)}px)`,
            transition: i === drag.from ? "none" : "transform 150ms ease-out",
          }
        : undefined,
  });
  return { props };
}

/** Text that fades out as the sidebar collapses; its space stays so nothing shifts. */
export function Fade({ compact, className, children }: { compact: boolean; className?: string; children: ReactNode }) {
  return (
    <span
      aria-hidden={compact || undefined}
      className={cn("truncate transition-opacity duration-150", compact && "opacity-0", className)}
    >
      {children}
    </span>
  );
}

/** A collapsed item: a square, as the rail always was. */
const RAIL_ITEM = 36;
const ITEM_HEIGHT = 36;

const ITEM =
  "group flex shrink-0 items-center overflow-hidden rounded-lg text-[13.5px] transition-[width,height,margin,background-color,color] duration-200 ease-out [&_svg]:size-4";

type LinkTarget =
  | { to: "/repo/$repoId"; params: { repoId: string } }
  | { to: "/doctor" | "/cleanup" | "/history" | "/trash" | "/disk" }
  | { to: "/settings"; search: { repo?: string } };

/**
 * A sidebar row: icon slot, label, and whatever sits on the right. Its width
 * shrinks to the icon slot with the sidebar; the tooltip only shows then.
 */
export function Item({
  compact,
  active = false,
  muted = false,
  link,
  onClick,
  icon,
  label,
  right,
  dot,
  count = 0,
  spinning = false,
  big = false,
  tip,
}: {
  compact: boolean;
  active?: boolean;
  muted?: boolean;
  link?: LinkTarget;
  onClick?: () => void;
  icon: ReactNode;
  label: string;
  right?: ReactNode;
  /** A status dot on the icon, shown only when collapsed. */
  dot?: string | null;
  /** A number on the icon's corner, open or collapsed. */
  count?: number;
  spinning?: boolean;
  /** Repo tiles grow more than line icons. */
  big?: boolean;
  tip?: ReactNode;
}) {
  const className = cn(
    ITEM,
    active
      ? "bg-bottle-soft font-semibold text-bottle [&_svg]:text-bottle"
      : cn(
          "hover:bg-foreground/[0.045] hover:text-foreground [&_svg]:text-muted-foreground",
          muted ? "text-muted-foreground" : "text-foreground/85",
        ),
  );
  // Collapsed: 36px squares centred on the rail. Open: full-width rows.
  // The icon slot keeps its centre on the rail's axis in both.
  const style = compact
    ? { width: RAIL_ITEM, height: RAIL_ITEM, marginLeft: (RAIL - RAIL_ITEM) / 2 }
    : { width: "calc(100% - 16px)", height: ITEM_HEIGHT, marginLeft: 8 };
  const inner = (
    <>
      <span
        className="flex shrink-0 items-center justify-center transition-[width] duration-200 ease-out"
        style={{ width: compact ? RAIL_ITEM : RAIL - 16 }}
      >
        {/* Grows with the collapse; the dot and spinner ride its corner. */}
        <span
          className="relative flex transition-transform duration-200 ease-out"
          style={{ transform: compact && big ? `scale(${22 / 18})` : undefined }}
        >
          {icon}
          {spinning && (
            <Loader
              className={cn(
                "!size-2.5 absolute -right-1 -bottom-1 animate-spin rounded-full bg-sidebar !text-bottle transition-opacity duration-200 [animation-duration:1.4s]",
                compact ? "opacity-100" : "opacity-0",
              )}
            />
          )}
          {count > 0 && (
            <span className="absolute -top-1.5 -right-2 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-muted-foreground px-[3px] font-mono text-[9px] leading-none font-medium text-sidebar ring-[1.5px] ring-sidebar">
              {count > 99 ? "99+" : count}
            </span>
          )}
          {dot && (
            <span
              className={cn(
                "absolute -top-0.5 -right-0.5 size-[5px] rounded-full ring-[1.5px] ring-sidebar transition-opacity duration-200",
                dot,
                compact ? "opacity-100" : "opacity-0",
              )}
            />
          )}
        </span>
      </span>
      <Fade compact={compact} className="min-w-0 flex-1 text-left">
        {label}
      </Fade>
      <span
        className={cn(
          "flex shrink-0 items-center gap-1.5 pr-3 transition-opacity duration-150",
          compact && "pointer-events-none opacity-0",
        )}
      >
        {right}
      </span>
    </>
  );
  const row = link ? (
    <Link
      to={link.to as never}
      params={("params" in link ? link.params : undefined) as never}
      search={("search" in link ? link.search : undefined) as never}
      aria-label={label}
      className={className}
      style={style}
    >
      {inner}
    </Link>
  ) : (
    <button type="button" aria-label={label} onClick={onClick} className={className} style={style}>
      {inner}
    </button>
  );
  // The tooltip stays mounted either way, so collapsing never remounts the row.
  return (
    <Tooltip open={compact ? undefined : false}>
      <TooltipTrigger asChild>{row}</TooltipTrigger>
      <TooltipContent side="right">{tip ?? label}</TooltipContent>
    </Tooltip>
  );
}

/** Clone count and a dot for the golden image: sage when fresh, amber when stale; "set up" before init. */
function RepoState({ repo: r }: { repo: RepoSummary }) {
  if (r.error) return <span className="size-1.5 rounded-full bg-destructive" title={r.error} />;
  if (r.generation === null) return <span className="text-[11px] text-amber group-hover:hidden">set up</span>;
  return (
    <span
      className="flex items-center gap-1.5 group-hover:hidden"
      title={r.stale ? "Golden image is stale: a new clone would redo work" : "Golden image is fresh"}
    >
      <span className="text-[12px] tabular-nums text-muted-foreground">{r.clones || ""}</span>
      <span className={cn("size-1.5 rounded-full", r.stale ? "bg-amber" : "bg-sage")} />
    </span>
  );
}

function ServiceState() {
  const { data: on } = useService();
  if (on === undefined) return null;
  return (
    <span
      className={cn("flex items-center gap-1 text-[11px]", on ? "text-sage" : "text-faint")}
      title="Background service"
    >
      <span className={cn("size-1.5 rounded-full", on ? "bg-sage" : "border border-faint")} />
      {on ? "on" : "off"}
    </span>
  );
}

/** A small monogram tile, tinted from the name so repos are easy to tell apart. */
export function RepoMark({ name, active, className }: { name: string; active?: boolean; className?: string }) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  const hues = [36, 132, 178, 232, 300, 75, 265, 150, 195, 72, 326];
  const hue = hues[h % hues.length];
  return (
    <span
      className={cn(
        "flex size-[20px] shrink-0 items-center justify-center rounded-[6px] text-[11px] font-semibold uppercase leading-none",
        className,
      )}
      style={{
        background: `oklch(0.69 0.11 ${hue} / ${active ? 0.34 : 0.2})`,
        color: `color-mix(in oklab, oklch(0.64 0.16 ${hue}) 55%, var(--foreground))`,
      }}
    >
      {name.slice(0, 1)}
    </span>
  );
}
