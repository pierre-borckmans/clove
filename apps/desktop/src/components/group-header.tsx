import { ChevronRight, Ellipsis, Sparkles } from "lucide-react";
import { type DragEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { GroupSuggestion } from "@/lib/types";
import { foldGroup } from "@/lib/ui";
import { cn } from "@/lib/utils";
import { CLONES_MIME } from "./clone-row";
import { ColorDotPicker, GroupMenuItems, useFileClones } from "./groups";
import { PointerMenu } from "./pointer-menu";

/** Takes clone rows dropped on it into `group` (null: out of theirs). */
export function useCloneDrop(root: string, group: string | null) {
  const file = useFileClones(root);
  const [over, setOver] = useState(false);
  const carries = (e: DragEvent) => e.dataTransfer.types.includes(CLONES_MIME);
  return {
    over,
    props: {
      onDragOver: (e: DragEvent) => {
        if (!carries(e)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        setOver(true);
      },
      onDragLeave: () => setOver(false),
      onDrop: (e: DragEvent) => {
        setOver(false);
        if (!carries(e)) return;
        e.preventDefault();
        try {
          const names: string[] = JSON.parse(e.dataTransfer.getData(CLONES_MIME));
          if (names.length) void file(names, group);
        } catch {
          // Not ours after all.
        }
      },
    },
  };
}

/**
 * A group's section header in the clone list: fold it, see its count, drop
 * clones on it; its menu renames, recolours or dissolves the group. The
 * ungrouped get one too, so clones can be dropped out of their group.
 */
export function GroupHeader({
  root,
  group,
  color,
  count,
  folded,
}: {
  root: string;
  group: string | null;
  color?: string;
  count: number;
  folded: boolean;
}) {
  const [menuAt, setMenuAt] = useState<{ x: number; y: number } | null>(null);
  const drop = useCloneDrop(root, group);
  return (
    <div
      {...drop.props}
      onContextMenu={(e) => {
        if (!group) return;
        e.preventDefault();
        setMenuAt({ x: e.clientX, y: e.clientY });
      }}
      className={cn(
        "group/head flex h-[36px] items-center gap-2 rounded-lg px-3 text-[13px] transition-colors not-first:mt-3 first:mt-1 mb-0.5",
        drop.over ? "bg-bottle-soft ring-1 ring-bottle" : "bg-foreground/[0.035] hover:bg-foreground/[0.06]",
      )}
    >
      {menuAt && group && (
        <PointerMenu at={menuAt} onClose={() => setMenuAt(null)}>
          <GroupMenuItems root={root} name={group} />
        </PointerMenu>
      )}
      {group ? (
        <>
          <button
            type="button"
            aria-expanded={!folded}
            aria-label={folded ? `Show ${group}` : `Fold ${group}`}
            onClick={() => foldGroup(root, group, !folded)}
            className="-ml-1 flex items-center rounded px-1 py-0.5 hover:bg-foreground/[0.05]"
          >
            <ChevronRight
              className={cn("size-3.5 text-muted-foreground transition-transform", !folded && "rotate-90")}
            />
          </button>
          <ColorDotPicker root={root} name={group} color={color ?? "currentColor"} />
          <button
            type="button"
            onClick={() => foldGroup(root, group, !folded)}
            className="truncate rounded px-0.5 font-semibold hover:bg-foreground/[0.05]"
            tabIndex={-1}
          >
            {group}
          </button>
        </>
      ) : (
        <span className="flex items-center gap-2 pl-[46px] text-muted-foreground">No group</span>
      )}
      <span className="text-[12px] text-muted-foreground tabular-nums">{count}</span>
      <div className="flex-1" />
      {group && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`${group} options`}
              className="size-6 opacity-0 group-hover/head:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100"
            >
              <Ellipsis className="size-3.5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <GroupMenuItems root={root} name={group} />
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}

const DISMISSED_KEY = "clove.dismissedGroupSuggestions";

function dismissed(): string[] {
  try {
    return JSON.parse(localStorage.getItem(DISMISSED_KEY) ?? "[]");
  } catch {
    return [];
  }
}

/** Offers to group ungrouped clones whose branches share a word; never applied by itself. */
export function GroupSuggestionButton({ root, suggestions }: { root: string; suggestions?: GroupSuggestion[] }) {
  const file = useFileClones(root);
  const [gone, setGone] = useState(dismissed);
  const key = (s: GroupSuggestion) => `${root}\0${s.name}\0${s.clones.join(",")}`;
  const s = suggestions?.find((x) => !x.existing && !gone.includes(key(x)));
  if (!s) return null;
  const dismiss = () => {
    const next = [...gone, key(s)];
    setGone(next);
    try {
      localStorage.setItem(DISMISSED_KEY, JSON.stringify(next.slice(-50)));
    } catch {
      // Private mode: it comes back next time.
    }
  };
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Suggested group"
          title={`Suggested group: ${s.name}`}
          className="text-bottle"
        >
          <Sparkles />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[284px] rounded-xl text-[13px]" aria-label="Suggested group">
        <h3 className="font-semibold [overflow-wrap:anywhere]">
          Group {s.clones.length} clones as {s.name}?
        </h3>
        <ul className="my-3 max-h-40 overflow-auto text-[12.5px] text-muted-foreground [overflow-wrap:anywhere]">
          {s.clones.map((name) => (
            <li key={name}>{name}</li>
          ))}
        </ul>
        <div className="flex justify-end gap-1">
          <Button variant="ghost" size="sm" onClick={dismiss}>
            Dismiss
          </Button>
          <Button size="sm" onClick={() => void file(s.clones, s.name)}>
            Create group
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
