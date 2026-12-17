import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronRight,
  FolderInput,
  FolderMinus,
  GripVertical,
  ImageIcon,
  PencilLine,
  Plus,
  Ungroup,
} from "lucide-react";
import { type CSSProperties, type FormEvent, useEffect, useRef, useState } from "react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { plural } from "@/lib/format";
import { activeMachine, useMachine } from "@/lib/machine";
import { getPrefs, setPrefs, usePrefs } from "@/lib/prefs";
import { useRepoList, useRepos, useSetRepoLayout } from "@/lib/queries";
import { fileRepos, type RepoSection, renameGroup, sectionsOf, stepGroup, ungroup } from "@/lib/repo-groups";
import type { RepoRef } from "@/lib/types";
import { setUi, useUi } from "@/lib/ui";
import { cn } from "@/lib/utils";
import { RepoMark } from "./repo-color";
import { Tooltip, TooltipContent, TooltipTrigger } from "./ui/tooltip";

/** The sidebar's repos as sections, and a way to save new ones. */
export function useRepoSections() {
  const { data: repos } = useRepos();
  const { data: list } = useRepoList();
  const rows: RepoRef[] = repos ?? list ?? [];
  const sections = sectionsOf(rows);
  const set = useSetRepoLayout();
  const save = (next: RepoSection[], done?: string) => set.mutate({ sections: next, done });
  return { rows, sections, save, grouped: sections.length > 1 };
}

export function foldRepoGroup(name: string, folded: boolean) {
  const now = getPrefs().foldedRepoGroups;
  setPrefs({ foldedRepoGroups: folded ? [...new Set([...now, name])] : now.filter((g) => g !== name) });
}

/**
 * A repo group's heading in the sidebar: click folds it; its menu renames,
 * moves or dissolves the group. Folded, it shows its repos' marks instead.
 */
export function RepoGroupHeading({
  name,
  repos,
  first,
  over,
  onMenu,
  menuOpen,
  innerRef,
  style,
  drag,
  onStep,
  movable = false,
}: {
  name: string;
  repos: RepoRef[];
  first: boolean;
  over: boolean;
  onMenu: (at: { x: number; y: number }) => void;
  menuOpen: boolean;
  innerRef?: (el: HTMLElement | null) => void;
  /** The slide while a repo is dragged past it. */
  style?: CSSProperties;
  /** Pointer handlers that drag the whole group. */
  drag?: Record<string, unknown>;
  /** Alt-↑ / Alt-↓: the group up or down among the groups. */
  onStep?: (dir: -1 | 1) => void;
  /** There are other groups to move it among: show the grip. */
  movable?: boolean;
}) {
  const folded = usePrefs().foldedRepoGroups.includes(name);
  return (
    <button
      {...drag}
      ref={innerRef}
      style={style}
      type="button"
      aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
      aria-expanded={!folded}
      aria-label={`${name}, ${plural(repos.length, "repository", "repositories")}`}
      onClick={() => foldRepoGroup(name, !folded)}
      onContextMenu={(e) => {
        e.preventDefault();
        onMenu({ x: e.clientX, y: e.clientY });
      }}
      onKeyDown={(e) => {
        if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
          e.preventDefault();
          onStep?.(e.key === "ArrowUp" ? -1 : 1);
          return;
        }
        if (e.key !== "ContextMenu" && !(e.shiftKey && e.key === "F10")) return;
        e.preventDefault();
        const { left, bottom } = e.currentTarget.getBoundingClientRect();
        onMenu({ x: left + 24, y: bottom });
      }}
      className={cn(
        "group/heading relative mx-2 flex h-8 w-[calc(100%-16px)] shrink-0 items-center rounded-lg pr-2.5 pl-[10px] text-left text-[12.5px] transition-[background-color,color,box-shadow] duration-150",
        first ? "mt-1" : "mt-3",
        over
          ? "bg-bottle-soft text-bottle ring-1 ring-bottle/60 ring-inset"
          : menuOpen
            ? "bg-foreground/[0.045] text-foreground ring-1 ring-foreground/25 ring-inset"
            : "text-muted-foreground hover:bg-foreground/[0.035] hover:text-foreground",
      )}
    >
      {movable && (
        // Where the repo rows show theirs: this heading drags its whole group.
        <GripVertical
          aria-hidden
          className="pointer-events-none absolute top-1/2 -left-0.5 size-3 -translate-y-1/2 text-faint opacity-0 transition-opacity group-hover/heading:opacity-100"
        />
      )}
      {/* In the repos' mark column, so the name lines up with theirs. */}
      <GroupMark name={name} repos={repos} />
      <span className="min-w-0 truncate pl-[10px] text-[11px] font-semibold tracking-[0.06em] uppercase">{name}</span>
      <span className="ml-auto flex shrink-0 items-center">
        {folded ? (
          <span className="flex items-center gap-[3px] pl-2">
            {repos.slice(0, 4).map((r) => (
              <Tooltip key={r.root}>
                <TooltipTrigger asChild>
                  <span>
                    <RepoMark root={r.root} name={r.name} className="size-[14px] rounded-[4px] text-[8px]" />
                  </span>
                </TooltipTrigger>
                <TooltipContent side="top">{r.name}</TooltipContent>
              </Tooltip>
            ))}
            {repos.length > 4 && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="text-[11px] tabular-nums text-faint">+{repos.length - 4}</span>
                </TooltipTrigger>
                <TooltipContent side="top">
                  {repos
                    .slice(4)
                    .map((r) => r.name)
                    .join(", ")}
                </TooltipContent>
              </Tooltip>
            )}
          </span>
        ) : (
          <span className="text-[11px] tabular-nums text-faint opacity-0 transition-opacity group-hover/heading:opacity-100">
            {repos.length}
          </span>
        )}
        <ChevronRight
          aria-hidden
          className={cn(
            "ml-1.5 size-3.5 shrink-0 opacity-60 transition-transform duration-200 ease-out",
            !folded && "rotate-90",
          )}
        />
      </span>
    </button>
  );
}

/** The repo whose mark stands for a group, per machine; none: the grid. */
export function useGroupIcon(name: string) {
  const { groupIcons } = usePrefs();
  const key = JSON.stringify([useMachine(), name]);
  return {
    root: groupIcons[key] as string | undefined,
    choose: (root: string | null) => {
      const next = { ...groupIcons };
      if (root) next[key] = root;
      else delete next[key];
      setPrefs({ groupIcons: next });
    },
    /** Keeps the pick when the group is renamed. */
    rename: (to: string) => {
      const v = groupIcons[key];
      if (!v) return;
      const next = { ...groupIcons };
      delete next[key];
      next[JSON.stringify([activeMachine(), to])] = v;
      setPrefs({ groupIcons: next });
    },
  };
}

/**
 * A group's mark, as big as a repo's: the mark of the repo picked for it,
 * or by default its first four repos' marks in a 2×2 grid, like an app
 * folder.
 */
export function GroupMark({
  name,
  repos,
  active,
  grid = false,
  className,
}: {
  name: string;
  repos: RepoRef[];
  active?: boolean;
  /** The grid even when a repo's mark is picked: the picker's preview. */
  grid?: boolean;
  className?: string;
}) {
  const { root } = useGroupIcon(name);
  const picked = grid ? undefined : repos.find((r) => r.root === root);
  if (picked) return <RepoMark root={picked.root} name={picked.name} active={active} className={className} />;
  const shown = repos.slice(0, 4);
  // One repo: its mark. Two: side by side. Three or four: a 2×2 grid.
  if (shown.length === 1)
    return <RepoMark root={shown[0].root} name={shown[0].name} active={active} className={className} />;
  return (
    <span
      className={cn(
        "grid size-[20px] shrink-0 grid-cols-2 content-center gap-[1.5px] rounded-[6px] p-[2px]",
        shown.length > 2 && "grid-rows-2",
        active ? "bg-foreground/[0.14]" : "bg-foreground/[0.08]",
        className,
      )}
    >
      {shown.map((r) => (
        <RepoMark
          key={r.root}
          root={r.root}
          name={r.name}
          // The stronger tint, so a mark this small still reads as its colour.
          active
          className="aspect-square size-auto w-full rounded-[2.5px] text-[0px]"
        />
      ))}
    </span>
  );
}

/** "Icon" in a group heading's menu: the grid, or one of its repos' marks. */
function GroupIconSub({ name }: { name: string }) {
  const { rows } = useRepoSections();
  const repos = rows.filter((r) => r.group === name);
  const { root, choose } = useGroupIcon(name);
  const picked = repos.some((r) => r.root === root) ? root : undefined;
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        <ImageIcon className="size-4 text-muted-foreground" /> Icon
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="w-56">
        <DropdownMenuItem onSelect={() => choose(null)}>
          <GroupMark name={name} repos={repos} grid className="size-4 rounded-[4px] p-[1.5px]" />
          Its repos, as a grid
          {!picked && <Check className="ml-auto size-3.5" />}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {repos.map((r) => (
          <DropdownMenuItem key={r.root} onSelect={() => choose(r.root)}>
            <RepoMark root={r.root} name={r.name} className="size-4 rounded-[4px] text-[9px]" />
            <span className="truncate">{r.name}</span>
            {picked === r.root && <Check className="ml-auto size-3.5" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}

/** A group heading's menu. */
export function RepoGroupMenuItems({ name }: { name: string }) {
  const { sections, save } = useRepoSections();
  const at = sections.findIndex((s) => s.group === name);
  const count = sections[at]?.roots.length ?? 0;
  return (
    <>
      <DropdownMenuItem onSelect={() => setUi({ repoGroupName: { rename: name } })}>
        <PencilLine className="size-4 text-muted-foreground" /> Rename…
      </DropdownMenuItem>
      <GroupIconSub name={name} />
      <DropdownMenuItem disabled={at <= 1} onSelect={() => save(stepGroup(sections, name, -1))}>
        <ArrowUp className="size-4 text-muted-foreground" /> Move up
      </DropdownMenuItem>
      <DropdownMenuItem
        disabled={at < 1 || at >= sections.length - 1}
        onSelect={() => save(stepGroup(sections, name, 1))}
      >
        <ArrowDown className="size-4 text-muted-foreground" /> Move down
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        onSelect={() =>
          save(ungroup(sections, name), `${name} is gone; its ${plural(count, "repository", "repositories")} stay`)
        }
      >
        <Ungroup className="size-4 text-muted-foreground" /> Ungroup
      </DropdownMenuItem>
    </>
  );
}

/** "Move to group" in a repo's menu: the groups, a new one, or out of its own. */
export function MoveRepoToGroupSub({ repo }: { repo: RepoRef }) {
  const { sections, save } = useRepoSections();
  const groups = sections.filter((s) => s.group !== null);
  const current = repo.group ?? null;
  const file = (g: string | null) =>
    save(fileRepos(sections, [repo.root], g), g ? `Moved ${repo.name} to ${g}` : `${repo.name} is ungrouped`);
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        <FolderInput className="size-4 text-muted-foreground" /> Move to group
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="w-56">
        {groups.map((g) => (
          <DropdownMenuItem key={g.group} disabled={g.group === current} onSelect={() => file(g.group)}>
            <span className="truncate">{g.group}</span>
            {g.group === current ? (
              <Check className="ml-auto size-3.5" />
            ) : (
              <span className="ml-auto text-[11.5px] text-muted-foreground tabular-nums">{g.roots.length}</span>
            )}
          </DropdownMenuItem>
        ))}
        {groups.length > 0 && <DropdownMenuSeparator />}
        <DropdownMenuItem onSelect={() => setUi({ repoGroupName: { roots: [repo.root] } })}>
          <Plus className="size-4 text-muted-foreground" /> New group…
        </DropdownMenuItem>
        {current && (
          <DropdownMenuItem onSelect={() => file(null)}>
            <FolderMinus className="size-4 text-muted-foreground" /> Remove from group
          </DropdownMenuItem>
        )}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}

/** Names a new group for repos, or renames one (into an existing name: merged). */
export function RepoGroupNameDialog() {
  const req = useUi((s) => s.repoGroupName);
  const { rows, sections, save } = useRepoSections();
  const folded = usePrefs().foldedRepoGroups;
  const [name, setName] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const renaming = req && "rename" in req ? req.rename : null;
  const { rename: renameIcon } = useGroupIcon(renaming ?? "");
  const roots = req && "roots" in req ? req.roots : [];
  useEffect(() => {
    if (!req) return;
    setName("rename" in req ? req.rename : "");
    requestAnimationFrame(() => input.current?.select());
  }, [req]);
  const close = () => setUi({ repoGroupName: null });
  const typed = name.trim();
  const valid = typed.length > 0 && typed.length <= 40 && !typed.includes("/");
  const exists = sections.some((s) => s.group === typed && s.group !== renaming);
  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (!valid || !req) return;
    close();
    if (renaming) {
      if (typed === renaming) return;
      if (folded.includes(renaming)) foldRepoGroup(typed, true);
      renameIcon(typed);
      save(
        renameGroup(sections, renaming, typed),
        exists ? `Merged ${renaming} into ${typed}` : `Renamed ${renaming} to ${typed}`,
      );
    } else {
      foldRepoGroup(typed, false);
      const who =
        roots.length === 1
          ? (rows.find((r) => r.root === roots[0])?.name ?? "it")
          : plural(roots.length, "repository", "repositories");
      save(fileRepos(sections, roots, typed), `Moved ${who} to ${typed}`);
    }
  };
  return (
    <AlertDialog open={!!req} onOpenChange={(o) => !o && close()}>
      <AlertDialogContent width="sm" className="gap-5">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-[15px]">
            {renaming
              ? `Rename ${renaming}`
              : roots.length > 1
                ? `Group ${roots.map((r) => rows.find((x) => x.root === r)?.name ?? "?").join(" and ")}`
                : "New repository group"}
          </AlertDialogTitle>
          <AlertDialogDescription className="text-[13px] leading-relaxed">
            {renaming
              ? "Its repositories move with it. Renaming to an existing group merges them."
              : "Groups sort the sidebar into sections, here and in the CLI and TUI. They stay on this computer."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <form onSubmit={submit}>
          <Input
            ref={input}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Work, Personal, Clients…"
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            aria-label="Group name"
            className="text-[13px]"
          />
          <p className="mt-2 h-4 text-[12px] text-muted-foreground">
            {typed.includes("/")
              ? "Group names can't hold a slash."
              : typed.length > 40
                ? "40 characters at most."
                : exists
                  ? renaming
                    ? `${typed} exists: the two merge.`
                    : `Adds to ${typed}.`
                  : ""}
          </p>
        </form>
        <AlertDialogFooter>
          <AlertDialogCancel className="h-8 text-[13px]">Cancel</AlertDialogCancel>
          <Button className="h-8 text-[13px]" disabled={!valid} onClick={() => submit()}>
            {renaming ? "Rename" : "Create group"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
