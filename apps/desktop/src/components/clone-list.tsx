import { ChevronsDownUp, ChevronsUpDown, FolderInput, Keyboard, Plus, Search, Sprout, Trash2, X } from "lucide-react";
import { Fragment, type ReactNode, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Disclosure } from "@/components/disclosure";
import { forest, isFolded } from "@/components/map/lineage";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { useCloneActionsFor } from "@/hooks/use-clone-actions";
import { useHotkey } from "@/hooks/use-hotkey";
import { type TreeRow, treeRows } from "@/lib/fork-tree";
import { sections } from "@/lib/groups";
import { FILE_MANAGER } from "@/lib/platform";
import { APP_LABELS, usePrefs } from "@/lib/prefs";
import { useGroupColors, useGroups, usePrCheck, useProcesses, usePrs, useSessions } from "@/lib/queries";
import type { CloneInfo } from "@/lib/types";
import { setBulbs, setGroupFilter, setUi, useUi } from "@/lib/ui";
import { cn } from "@/lib/utils";
import { useCloneListKeys } from "./clone-list-keys";
import { CloneRow, COLS } from "./clone-row";
import { Empty } from "./empty";
import { GroupHeader, GroupSuggestionButton } from "./group-header";
import { Shortcut } from "./shortcut";
import { Tip } from "./tip";

export function CloneList({
  root,
  clones,
  goldenGeneration,
}: {
  root: string;
  clones: CloneInfo[];
  goldenGeneration: number | null;
}) {
  const [filter, setFilter] = useState("");
  const filtered = useUi((s) => !!s.groupFilter[root]?.length);
  const listRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const filterRef = useRef<HTMLInputElement>(null);

  const { data: prs } = usePrs(root);
  usePrCheck(root);
  const { data: procs } = useProcesses(root);
  // Asked once for the list: per row, hundreds of rows meant thousands of query observers.
  const actionsFor = useCloneActionsFor(root, { resolver: clones.some((c) => c.operation) });
  const linked = useSessions(root).data;

  const openList = useUi((s) => s.openBulbs[root]);
  const closedList = useUi((s) => s.closedBulbs[root]);
  // Forks sit under their parent, a level in per fork of a fork; a branch is
  // never split. A filter keeps a match's ancestors (dimmed) for the path.
  const tree = useMemo(
    () => treeRows(clones, filter, new Set(openList ?? []), new Set(closedList ?? [])),
    [clones, filter, openList, closedList],
  );
  const treeShown = tree.some((r) => r.depth > 0 || r.forks > 0);
  // With groups, a section each (ungrouped last); a fork stays with its top clone.
  const grouped = clones.some((c) => c.group);
  const groups = useGroups(root).data;
  const colors = useGroupColors(root);
  const foldedList = useUi((s) => s.foldedGroups[root]);
  const folded = useMemo(() => new Set(foldedList ?? []), [foldedList]);
  const secs = useMemo(() => {
    if (!grouped) return [{ group: null, items: tree }];
    let top: string | null = null;
    const tagged = tree.map((r) => {
      if (r.depth === 0) top = r.clone.group ?? null;
      return { r, g: top };
    });
    return sections(tagged, (t) => t.g).map((s) => ({ group: s.group, items: s.items.map((t) => t.r) }));
  }, [tree, grouped]);
  // The rows the keys move over: folded sections' rows are out of reach.
  const rows: TreeRow[] = useMemo(
    () => secs.flatMap((s) => (s.group !== null && folded.has(s.group) ? [] : s.items)),
    [secs, folded],
  );
  const shown = useMemo(() => rows.map((r) => r.clone), [rows]);
  const indexOf = useMemo(() => new Map(shown.map((c, i) => [c.name, i])), [shown]);
  // Every clone with forks, for expanding or collapsing them all (shared with the map's bulbs).
  const lineage = useMemo(() => forest(clones), [clones]);
  const parents = useMemo(() => clones.filter((c) => (lineage.kids.get(c.name) ?? []).length), [clones, lineage]);
  const allOpen = parents.every((c) => !isFolded(lineage, c.name, new Set(openList ?? []), new Set(closedList ?? [])));
  const setAllForks = (open: boolean) =>
    setBulbs(
      root,
      parents.map((c) => c.name),
      open,
    );
  /** A clone and every fork under it that has forks: Option-click folds or unfolds them all. */
  const subtreeParents = (name: string): string[] => [
    name,
    ...(lineage.kids.get(name) ?? []).flatMap((k) =>
      (lineage.kids.get(k.name) ?? []).length ? subtreeParents(k.name) : [],
    ),
  ];

  const list = useCloneListKeys({ root, clones, rows, parents, setAllForks });
  const { selected, setSelected, picked, setPicked, pickedClones, removing, removePicked } = list;
  // Rows are memoized: hand them handlers that stay the same and read the list as it is now.
  const live = useRef({ list, indexOf, picked, subtreeParents });
  live.current = { list, indexOf, picked, subtreeParents };
  const handlers = useMemo(
    () => ({
      toggle: (name: string, open: boolean, all: boolean) =>
        setBulbs(root, all ? live.current.subtreeParents(name) : [name], !open),
      pick: (name: string, range: boolean) => {
        const { list, indexOf } = live.current;
        const i = indexOf.get(name) ?? 0;
        if (range) list.pickRange(i);
        else list.togglePick(i);
      },
      select: (name: string, e: { metaKey: boolean; ctrlKey: boolean; shiftKey: boolean }) => {
        live.current.list.select(live.current.indexOf.get(name) ?? 0, e);
      },
      dragNames: (name: string) => {
        const { picked } = live.current;
        return picked.has(name) ? [...picked] : [name];
      },
    }),
    [root],
  );

  useHotkey({ key: "/" }, () => filterRef.current?.focus());

  const optionId = (c: CloneInfo) => `${listId}-${encodeURIComponent(c.name)}`;
  const selectedId = shown[selected] ? optionId(shown[selected]) : undefined;
  useLayoutEffect(() => {
    if (selectedId && document.activeElement === listRef.current) {
      document.getElementById(selectedId)?.scrollIntoView({ block: "nearest" });
    }
  }, [selectedId]);

  if (clones.length === 0 && filtered) {
    return (
      <Empty
        icon={<FolderInput />}
        title="No clones in these groups"
        action={
          <Button variant="outline" onClick={() => setGroupFilter(root, [])}>
            Show all groups
          </Button>
        }
      />
    );
  }
  if (clones.length === 0) {
    return (
      <Empty
        className="[&>div:first-child]:border-none [&>div:first-child]:bg-bottle-soft [&>div:first-child]:text-bottle [&>div:first-child]:shadow-none [&>h3]:text-[18px]"
        icon={<Sprout />}
        title="No clones yet"
        action={
          <Button onClick={() => setUi({ newClone: { root } })} className="gap-2">
            <Plus className="size-4" /> New clone
            <Shortcut
              keys="mod+n"
              className="ml-1 [&_kbd]:border-current/15 [&_kbd]:bg-transparent [&_kbd]:text-current"
            />
          </Button>
        }
      >
        Create a worktree from the golden image with dependencies already installed.
      </Empty>
    );
  }

  const forks = new Map<string, TreeRow[]>();
  for (const row of tree) {
    if (!row.parent) continue;
    const siblings = forks.get(row.parent) ?? [];
    siblings.push(row);
    forks.set(row.parent, siblings);
  }
  function renderRow(row: TreeRow, group: string | null): ReactNode {
    const c = row.clone;
    const i = indexOf.get(c.name);
    return (
      <Fragment key={c.name}>
        <CloneRow
          id={optionId(c)}
          clone={c}
          root={root}
          tree={treeShown ? row : undefined}
          onToggle={handlers.toggle}
          selected={i === selected}
          picked={picked.has(c.name)}
          picking={picked.size > 0}
          busy={removing.has(c.name)}
          stale={goldenGeneration !== null && c.golden_generation < goldenGeneration}
          check={prs?.get(c.name)}
          procs={procs?.[c.name]}
          onPick={handlers.pick}
          onSelect={handlers.select}
          dragNames={handlers.dragNames}
          actionsFor={actionsFor}
          links={linked?.[c.name]}
          apart={
            grouped && row.depth > 0 && (c.group ?? null) !== group
              ? { group: c.group ?? null, color: c.group ? colors.get(c.group) : undefined }
              : undefined
          }
        />
        {row.forks > 0 && (
          <Disclosure open={row.open}>{forks.get(c.name)?.map((child) => renderRow(child, group))}</Disclosure>
        )}
      </Fragment>
    );
  }

  return (
    <section>
      <div className="sticky top-0 z-10 -mt-2 flex flex-wrap items-center gap-1 border-b bg-background pt-2 pb-3">
        <div className={cn("flex items-center gap-2", pickedClones.length > 0 && "hidden @min-[760px]:flex")}>
          <h2 className="mr-1.5 text-[18px] font-semibold tracking-tight">Clones</h2>
          <Tip content={`${clones.filter((c) => c.mounted).length} mounted`}>
            <span className="text-[14px] text-muted-foreground tabular-nums">{clones.length}</span>
          </Tip>
        </div>
        <div className="flex-1" />
        {pickedClones.length > 0 && (
          <fieldset className="flex items-center gap-1.5" aria-label="Selected clones">
            <Button variant="ghost" size="sm" className="h-7 text-[12.5px]" onClick={() => setPicked(new Set())}>
              Clear
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-7 gap-1.5 text-[12.5px]"
              onClick={() => setUi({ groupPick: { root, clones: pickedClones.map((c) => c.name) } })}
            >
              <FolderInput className="size-3.5" /> Group {pickedClones.length}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 gap-1.5 text-[12.5px] text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={removePicked}
            >
              <Trash2 className="size-3.5" /> Remove {pickedClones.length}
            </Button>
          </fieldset>
        )}
        <div className={cn("flex items-center gap-1", pickedClones.length > 0 && "hidden @min-[940px]:flex")}>
          <GroupSuggestionButton root={root} suggestions={groups?.suggestions} />
          {parents.length > 0 && (
            <Tip content={allOpen ? "Fold forks" : "Expand forks"}>
              <Button
                variant="ghost"
                size="icon-sm"
                className="text-muted-foreground"
                aria-label={allOpen ? "Fold forks" : "Expand forks"}
                onClick={() => setAllForks(!allOpen)}
              >
                {allOpen ? <ChevronsDownUp /> : <ChevronsUpDown />}
              </Button>
            </Tip>
          )}
          <Shortcuts forks={parents.length > 0} picked={pickedClones.length} />
        </div>
        <div className="relative ml-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            ref={filterRef}
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              setSelected(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setFilter("");
                listRef.current?.focus({ preventScroll: true });
              }
              if (e.key === "ArrowDown" || e.key === "Enter") {
                e.preventDefault();
                listRef.current?.focus({ preventScroll: true });
                if (selectedId) document.getElementById(selectedId)?.scrollIntoView({ block: "nearest" });
              }
            }}
            aria-label="Filter clones"
            placeholder="Filter clones"
            className="h-9 w-[154px] @min-[800px]:w-[202px] rounded-lg border bg-card/60 pr-8 pl-8 text-[12.5px] outline-none transition-colors placeholder:text-muted-foreground focus:border-ring focus:ring-[3px] focus:ring-ring/20"
          />
          {filter ? (
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label="Clear filter"
              className="absolute top-1/2 right-1.5 -translate-y-1/2 text-muted-foreground"
              onClick={() => {
                setFilter("");
                filterRef.current?.focus();
              }}
            >
              <X />
            </Button>
          ) : (
            <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2">
              <Shortcut keys="/" />
            </span>
          )}
        </div>
      </div>
      <div
        ref={listRef}
        role="listbox"
        tabIndex={0}
        aria-label="Clones"
        aria-activedescendant={selectedId}
        onKeyDown={list.onKeyDown}
        className="group/clones pt-1 outline-none"
      >
        {secs.map((s) => {
          const isFolded = s.group !== null && folded.has(s.group);
          return (
            <Fragment key={s.group ?? "\0"}>
              {grouped && (
                <GroupHeader
                  root={root}
                  group={s.group}
                  color={s.group ? colors.get(s.group) : undefined}
                  count={clones.filter((c) => (c.group ?? null) === s.group).length}
                  folded={isFolded}
                />
              )}
              <Disclosure open={!isFolded}>
                {s.items.filter((r) => !r.depth).map((row) => renderRow(row, s.group))}
              </Disclosure>
            </Fragment>
          );
        })}
        {tree.length === 0 && (
          <div className="px-4 py-6 text-center text-[12.5px] text-muted-foreground [overflow-wrap:anywhere]">
            No clone matches “{filter}”.
          </div>
        )}
      </div>
    </section>
  );
}

function Shortcuts({ forks, picked }: { forks: boolean; picked: number }) {
  const prefs = usePrefs();
  return (
    <Popover>
      <Tip content="Clone shortcuts">
        <PopoverTrigger asChild>
          <Button variant="ghost" size="icon-sm" className="text-muted-foreground" aria-label="Clone shortcuts">
            <Keyboard />
          </Button>
        </PopoverTrigger>
      </Tip>
      <PopoverContent
        align="end"
        className="grid w-[300px] max-h-[var(--radix-popover-content-available-height)] grid-cols-2 gap-3 overflow-y-auto rounded-xl text-[12px]"
        aria-label="Clone shortcuts"
      >
        <h3 className="col-span-2 text-[14px] font-semibold">Clone shortcuts</h3>
        <Hint keys="up+down" label="move" />
        <Hint keys="/" label="filter" />
        <Hint keys="enter" label={APP_LABELS[prefs.editor]} />
        <Hint keys="t" label={APP_LABELS[prefs.terminal]} />
        <Hint keys="f" label={FILE_MANAGER} />
        <Hint keys="d" label="changes" />
        <Hint keys="u" label="update" />
        <Hint keys="c" label="copy path" />
        <Hint keys="m" label="mount / unmount" />
        <Hint keys="r" label="rename" />
        <Hint keys="g" label="group" />
        <Hint keys="space" label="select" />
        {forks && <Hint keys="left+right" label="forks" />}
        <Hint keys="mod+backspace" label={picked ? `remove ${picked}` : "remove"} />
      </PopoverContent>
    </Popover>
  );
}

/** The list's frame while clones load: their status runs git in every clone. */
export function CloneListSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <section aria-busy>
      <div className="mb-3 flex h-9 items-center gap-3">
        <h2 className="text-[18px] font-semibold tracking-tight">Clones</h2>
        <Skeleton className="h-3 w-6" />
      </div>
      <div className="border-t">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className={cn("mt-1.5 rounded-xl border border-border/70 bg-card", COLS)}>
            <span />
            <Skeleton className="size-8 rounded-[10px]" />
            <div className="flex flex-col gap-1.5">
              <Skeleton className="h-3.5 w-40" />
              <Skeleton className="h-3 w-28" />
            </div>
            <Skeleton className="h-3 w-20" />
            <Skeleton className="ml-auto h-3 w-12" />
            <span />
          </div>
        ))}
      </div>
    </section>
  );
}

function Hint({ keys, label }: { keys: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <Shortcut keys={keys} className="[&_kbd]:h-4 [&_kbd]:min-w-4 [&_kbd]:text-[10px]" />
      {label}
    </span>
  );
}
