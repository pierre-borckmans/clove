import {
  Check,
  ChevronsUpDown,
  Cloud,
  GitBranch,
  GitCommitHorizontal,
  GitPullRequest,
  Plus,
  Shuffle,
  Tag,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { branchSuggestion, cloneName, validBranch } from "@/lib/branch-name";
import { since } from "@/lib/format";
import { startOp } from "@/lib/ops";
import { prSpec } from "@/lib/pr-spec";
import { useBranchCandidates, useClones, useRefs, useRepos } from "@/lib/queries";
import type { GitRef } from "@/lib/types";
import { setUi, useUi } from "@/lib/ui";
import { CommandPicker } from "./command-picker";
import { RepoMark } from "./repo-color";
import { Shortcut } from "./shortcut";
import { Tip, truncated } from "./tip";

export function NewCloneDialog() {
  const newClone = useUi((s) => s.newClone);
  const open = !!newClone;
  return (
    <Dialog open={open} onOpenChange={(o) => !o && setUi({ newClone: null })}>
      <DialogContent
        width="lg"
        className="top-[15%] flex max-h-[calc(85dvh-1rem)] translate-y-0 flex-col gap-0 overflow-hidden bg-popover p-0"
      >
        <DialogDescription className="sr-only">
          Pick a branch or type a new one. The clone is copied from the golden image.
        </DialogDescription>
        {newClone && <NewCloneForm initialRoot={newClone.root} initialBranch={newClone.branch} />}
      </DialogContent>
    </Dialog>
  );
}

function NewCloneForm({ initialRoot, initialBranch }: { initialRoot: string | null; initialBranch?: string }) {
  const { data: repos } = useRepos();
  const [root, setRoot] = useState(initialRoot ?? repos?.[0]?.root ?? "");
  const repo = repos?.find((r) => r.root === root);
  const { data: refs } = useRefs(root);
  const { data: candidates } = useBranchCandidates(root);
  const { data: clones } = useClones(root);
  const [query, setQuery] = useState(initialBranch ?? "");
  const [base, setBase] = useState<string | null>(null);
  const [setup, setSetup] = useState(true);

  useEffect(() => {
    if (!root && repos?.[0]) setRoot(repos[0].root);
  }, [repos, root]);

  const effectiveBase = base ?? refs?.base ?? "origin/main";
  // pr:N comes from the configured base's remote.
  const configured = refs?.base ?? "origin/main";
  const prRemote = configured.includes("/") ? configured.slice(0, configured.indexOf("/")) : "origin";
  const q = query.trim();
  const pr = prSpec(q);
  const prLike = !pr && /^(pr:|https?:\/\/)/i.test(q);
  const taken = new Map((clones ?? []).filter((c) => c.branch).map((c) => [c.branch as string, c.name]));

  // Existing branches show once you type: an empty field means "new branch",
  // and only branches worth a clone are offered (same rules as the CLI/TUI).
  const { local, remote } = useMemo(() => {
    if (!q) return { local: [], remote: [] };
    const all = refs?.refs ?? [];
    const ok = new Map((candidates ?? []).map((c) => [c.name, c.remote]));
    const match = (n: string) => n.toLowerCase().includes(q.toLowerCase());
    return {
      local: all.filter((r) => r.kind === "local" && ok.get(r.name) === false && match(r.name)).slice(0, 30),
      remote: all
        .filter((r) => r.kind === "remote" && r.name.includes("/"))
        .map((r) => ({ ...r, short: r.name.slice(r.name.indexOf("/") + 1) }))
        .filter((r) => ok.get(r.short) === true && match(r.short))
        .slice(0, 30),
    };
  }, [refs, candidates, q]);

  // Git refuses names like "feat/ my idea": offer the closest valid one
  // without rewriting what's typed.
  const newBranch = validBranch(q) ? q : branchSuggestion(q);

  const exists = refs?.refs.some(
    (r) => (r.kind === "local" && r.name === q) || (r.kind === "remote" && r.name.endsWith(`/${q}`)),
  );

  if (!root && repos?.length === 0) {
    return (
      <div className="space-y-4 p-6">
        <DialogTitle className="text-[19px] tracking-tight">New clone</DialogTitle>
        <p className="text-[13px] text-muted-foreground">Add a Git repository to create your first clone.</p>
        <Button onClick={() => setUi({ newClone: null, addRepo: true })}>Add repository…</Button>
      </div>
    );
  }

  const create = (opts: { branch?: string; detach?: boolean; fresh?: boolean }) => {
    if (!root) return;
    void startOp({
      kind: "new",
      root,
      branch: opts.branch ?? null,
      base: opts.fresh || opts.detach ? effectiveBase : null,
      detach: opts.detach ?? false,
      no_setup: !setup,
    });
    setUi({ newClone: null });
  };

  return (
    <>
      <div className="flex items-center gap-2 px-5 pt-5 pr-12 pb-3">
        <DialogTitle className="shrink-0 text-[19px] tracking-tight">New clone</DialogTitle>
        {repo && <span className="text-muted-foreground">in</span>}
        {repos && repos.length > 1 ? (
          <RepoPicker
            value={root}
            onChange={(v) => {
              if (v !== root) setBase(null);
              setRoot(v);
            }}
          />
        ) : (
          <span className="truncate font-medium">{repo?.name}</span>
        )}
        {repo?.generation != null && (
          <span className="ml-auto shrink-0 text-[12px] text-muted-foreground">Golden image #{repo.generation}</span>
        )}
      </div>
      <CommandPicker
        shouldFilter={false}
        autoFocus
        value={query}
        onValueChange={setQuery}
        aria-label="Branch name"
        placeholder="Type a branch name, pr:123 or a pull request URL"
      >
        <CommandEmpty className="px-5 py-6 text-center text-[13px] text-muted-foreground">
          {prLike
            ? "Type the pull request's number after pr:, or paste its GitHub URL."
            : taken.has(q)
              ? `Already cloned as ${taken.get(q)}.`
              : "No available branches match."}
        </CommandEmpty>
        {pr && (
          <CommandGroup>
            <CommandItem
              value={`pr:${pr.number}`}
              disabled={taken.has(`pr/${pr.number}`)}
              onSelect={() => create({ branch: q })}
            >
              <span className="flex size-6 items-center justify-center rounded-md bg-bottle-soft text-bottle">
                <GitPullRequest className="!size-3.5 !text-bottle" />
              </span>
              <span className="min-w-0 truncate">
                Pull request <span className="font-mono font-medium">#{pr.number}</span>
                <span className="text-muted-foreground"> {pr.repo ? `of ${pr.repo}` : `from ${prRemote}`}</span>
              </span>
              <span className="ml-auto shrink-0 font-mono text-[11.5px] text-muted-foreground">
                {taken.has(`pr/${pr.number}`) ? `cloned as ${taken.get(`pr/${pr.number}`)}` : `→ pr-${pr.number}`}
              </span>
            </CommandItem>
          </CommandGroup>
        )}
        {q && !exists && !pr && !prLike && (
          <CommandGroup>
            <CommandItem
              value={`create:${q}`}
              disabled={!newBranch}
              onSelect={() => create({ branch: newBranch, fresh: true })}
            >
              <span className="flex size-6 items-center justify-center rounded-md bg-bottle-soft text-bottle">
                <Plus className="!size-3.5 !text-bottle" />
              </span>
              <span className="min-w-0 truncate">
                New branch <span className="font-mono font-medium">{q}</span>
                <span className="text-muted-foreground"> from </span>
                <span className="font-mono text-muted-foreground">{effectiveBase}</span>
              </span>
              {!newBranch ? (
                <span className="ml-auto shrink-0 text-[12px] text-muted-foreground">Not a valid branch name</span>
              ) : (
                <Tip
                  content={newBranch === q ? cloneName(q) : `Git can't take "${q}". Creates ${newBranch}`}
                  when={newBranch === q ? truncated : undefined}
                >
                  <span className="ml-auto max-w-[42%] truncate font-mono text-[11.5px] text-muted-foreground">
                    {newBranch !== q && `branch: ${newBranch} `}→ {cloneName(newBranch)}
                  </span>
                </Tip>
              )}
            </CommandItem>
          </CommandGroup>
        )}
        {local.length > 0 && (
          <CommandGroup heading="Branches">
            {local.map((r) => (
              <RefItem
                key={r.name}
                r={r}
                label={r.name}
                taken={taken.get(r.name)}
                onSelect={() => create({ branch: r.name })}
              />
            ))}
          </CommandGroup>
        )}
        {remote.length > 0 && (
          <CommandGroup heading="Remote branches">
            {remote.map((r) => (
              <RefItem
                key={r.name}
                r={r}
                label={r.short}
                remote
                taken={taken.get(r.short)}
                onSelect={() => create({ branch: r.short })}
              />
            ))}
          </CommandGroup>
        )}
        {!q && (
          <CommandGroup>
            <CommandItem value="detach" onSelect={() => create({ detach: true })}>
              <GitCommitHorizontal />
              <Tip content={effectiveBase} when={truncated}>
                <span className="truncate">
                  Detached HEAD at <span className="font-mono">{effectiveBase}</span>
                </span>
              </Tip>
              <span className="ml-auto shrink-0 text-[12px] text-muted-foreground">For reviews and experiments</span>
            </CommandItem>
            <CommandItem value="generated" onSelect={() => create({ fresh: true })}>
              <Shuffle />
              <span>Create a branch with a generated name</span>
            </CommandItem>
            <CommandItem value="pull-request" onSelect={() => setQuery("pr:")}>
              <GitPullRequest />
              <span>Check out a pull request</span>
              <span className="ml-auto shrink-0 text-[12px] text-muted-foreground">pr:123 or its GitHub URL</span>
            </CommandItem>
          </CommandGroup>
        )}
      </CommandPicker>
      <div className="flex shrink-0 items-center gap-5 border-t px-5 py-3">
        <BasePicker refs={refs?.refs ?? []} value={effectiveBase} onChange={setBase} />
        <label className="flex items-center gap-2 text-[12px] text-muted-foreground">
          <Switch tabIndex={0} checked={setup} onCheckedChange={setSetup} size="sm" />
          Run setup steps
        </label>
        <div className="flex-1" />
        <span className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
          <Shortcut keys="enter" /> Create
        </span>
      </div>
    </>
  );
}

function RefItem({
  r,
  label,
  remote,
  taken,
  onSelect,
}: {
  r: GitRef;
  label: string;
  remote?: boolean;
  taken?: string;
  onSelect: () => void;
}) {
  return (
    <CommandItem value={`${r.kind}:${r.name}`} onSelect={onSelect} disabled={!!taken}>
      {remote ? <Cloud /> : <GitBranch />}
      <Tip content={label} when={truncated}>
        <span className="max-w-[55%] truncate font-mono text-[12.5px]">{label}</span>
      </Tip>
      <span className="min-w-0 truncate text-[12px] text-muted-foreground">{r.subject}</span>
      <span className="ml-auto max-w-[40%] truncate pl-3 text-[11.5px] text-muted-foreground tabular-nums">
        {taken ? `cloned as ${taken}` : since(r.date)}
      </span>
    </CommandItem>
  );
}

function BasePicker({ refs, value, onChange }: { refs: GitRef[]; value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tip content={value} when={truncated}>
        <PopoverTrigger asChild>
          <button
            type="button"
            tabIndex={0}
            aria-label={`Base ref: ${value}`}
            className="flex h-8 max-w-[52%] items-center gap-1.5 rounded-md border px-2 text-[12px] text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/30"
          >
            From <span className="truncate font-mono text-foreground">{value}</span>
            <ChevronsUpDown className="size-3 shrink-0 opacity-60" />
          </button>
        </PopoverTrigger>
      </Tip>
      <PopoverContent align="start" className="w-72 p-0">
        <Command>
          <CommandInput placeholder="Base ref" className="h-9 text-[13px]" />
          <CommandList className="max-h-64">
            <CommandEmpty className="py-4 text-center text-[12px]">No match.</CommandEmpty>
            <CommandGroup>
              {refs.map((r) => (
                <CommandItem
                  key={`${r.kind}:${r.name}`}
                  value={r.name}
                  onSelect={() => {
                    onChange(r.name);
                    setOpen(false);
                  }}
                  className="text-[12.5px]"
                >
                  {r.kind === "tag" ? <Tag /> : r.kind === "remote" ? <Cloud /> : <GitBranch />}
                  <Tip content={r.name} when={truncated}>
                    <span className="truncate font-mono">{r.name}</span>
                  </Tip>
                  {r.name === value && <Check className="ml-auto" />}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

function RepoPicker({ value, onChange }: { value: string; onChange: (root: string) => void }) {
  const { data: repos } = useRepos();
  const [open, setOpen] = useState(false);
  const current = repos?.find((r) => r.root === value);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          tabIndex={0}
          aria-label={`Repository: ${current?.name ?? "Choose"}`}
          className="flex min-w-0 items-center gap-1.5 rounded-md bg-muted px-2 py-1 font-medium hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
        >
          {current && <RepoMark root={current.root} name={current.name} className="size-4 text-[9px]" />}
          <span className="truncate">{current?.name ?? "Choose"}</span>
          <ChevronsUpDown className="size-3 shrink-0 opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-56 p-1">
        {repos?.map((r) => (
          <button
            type="button"
            key={r.id}
            onClick={() => {
              onChange(r.root);
              setOpen(false);
            }}
            className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-[13px] hover:bg-accent"
          >
            <RepoMark root={r.root} name={r.name} />
            <span className="truncate">{r.name}</span>
            {r.root === value && <Check className="ml-auto size-3.5" />}
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
}
