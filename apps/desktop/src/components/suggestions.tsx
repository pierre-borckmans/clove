import { Boxes, ChevronDown, Copy, Folder, Package, Terminal } from "lucide-react";
import { useState } from "react";
import { Disclosure } from "@/components/disclosure";
import { Tip, truncated } from "@/components/tip";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api } from "@/lib/api";
import { useApplySuggestion, useSuggestions } from "@/lib/queries";
import { toast } from "@/lib/toast";
import type { SetupSuggestion } from "@/lib/types";
import { setUi, useUi } from "@/lib/ui";
import { cn } from "@/lib/utils";

export function SuggestionWand() {
  return (
    <svg viewBox="0 0 24 24" width="1.3em" height="1.3em" fill="currentColor" aria-hidden="true">
      <path
        d="M3 18.5 14 7.5 16.5 10 5.5 21Z M11 10.5l2.5 2.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="m18.5 0 1.2 3.3L23 4.5l-3.3 1.2L18.5 9l-1.2-3.3L14 4.5l3.3-1.2ZM7 2l1 3 3 1-3 1-1 3-1-3-3-1 3-1Zm11 11 1 3 3 1-3 1-1 3-1-3-3-1 3-1Z" />
    </svg>
  );
}

export function SuggestionsBadge({ root }: { root: string }) {
  const { data } = useSuggestions(root);
  const n = data?.suggestions.length ?? 0;
  if (!n) return null;
  return (
    <Tip content="Setup suggestions from commands agents ran in multiple clones">
      <button
        type="button"
        onClick={() => setUi({ suggestions: root })}
        aria-label={`${n} setup suggestion${n === 1 ? "" : "s"}`}
        className="group inline-flex h-[34px] shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-amber/20 bg-gradient-to-r from-amber/12 to-amber/5 px-2.5 text-[12.5px] font-medium text-amber transition-colors hover:border-amber/40 hover:bg-amber/10 dark:text-[#e9cf87] motion-safe:[&_svg]:transition-transform motion-safe:hover:[&_svg]:-rotate-12"
      >
        <SuggestionWand />
        <span className="hidden @min-[960px]:inline">Review setup</span>
        <span className="tabular-nums @min-[960px]:rounded-full @min-[960px]:bg-amber/15 @min-[960px]:px-1.5 @min-[960px]:text-[11px]">
          {n}
        </span>
      </button>
    </Tip>
  );
}

export function SuggestionsDialog() {
  const root = useUi((s) => s.suggestions);
  const { data, error, isLoading } = useSuggestions(root ?? undefined);
  const [selected, setSelected] = useState<string | null>(null);
  return (
    <Dialog
      open={!!root}
      onOpenChange={(open) => {
        if (!open) {
          setUi({ suggestions: null });
          setSelected(null);
        }
      }}
    >
      <DialogContent
        width="lg"
        className="flex max-h-[min(82dvh,720px)] flex-col gap-0 overflow-hidden rounded-2xl bg-popover p-0"
      >
        <DialogHeader className="shrink-0 gap-2 border-b px-7 pt-6 pb-5">
          <div className="flex items-center gap-2 text-[12px] font-medium text-amber dark:text-[#e9cf87]">
            <SuggestionWand /> <span className="max-w-[85%] truncate">{data?.repo ?? "Golden image"}</span>
          </div>
          <DialogTitle className="text-[20px] font-semibold tracking-tight">Setup suggestions</DialogTitle>
          <DialogDescription className="text-[13px]">
            Run common setup commands in the golden image so new clones start ready.
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 overflow-y-auto [scrollbar-gutter:stable]">
          {data?.suggestions.length && root ? (
            <ul className="divide-y" aria-label="Setup suggestions">
              {data.suggestions.map((s) => (
                <SuggestionRow
                  key={s.name}
                  root={root}
                  s={s}
                  expanded={selected === s.name}
                  toggle={() => setSelected(selected === s.name ? null : s.name)}
                />
              ))}
            </ul>
          ) : (
            <p className="px-7 py-9 text-center text-[13px] text-muted-foreground">
              {isLoading
                ? "Looking for repeated commands…"
                : error
                  ? "Couldn’t load setup suggestions."
                  : "No setup suggestions right now."}
            </p>
          )}
        </div>
        {data && (
          <div className="flex shrink-0 items-center justify-between gap-3 border-t bg-muted/40 px-7 py-3.5 text-[12px] text-muted-foreground">
            <span>
              {data.sessions} agent session{data.sessions === 1 ? "" : "s"} across {data.clones} clone
              {data.clones === 1 ? "" : "s"}
            </span>
            <span>
              {data.partial
                ? "Still scanning…"
                : `${data.suggestions.length} suggestion${data.suggestions.length === 1 ? "" : "s"}`}
            </span>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

const kinds = { install: Package, codegen: Boxes, build: Terminal };

function SuggestionRow({
  root,
  s,
  expanded,
  toggle,
}: {
  root: string;
  s: SetupSuggestion;
  expanded: boolean;
  toggle: () => void;
}) {
  const e = s.evidence;
  const Icon = kinds[s.kind];
  const command = s.step.warm || s.step.setup || s.name;
  const prefix = `cd ${s.dir} && `;
  const shown = command.startsWith(prefix) ? command.slice(prefix.length) : command;
  return (
    <li>
      <button
        type="button"
        className="group flex w-full items-center gap-4 px-7 py-5 text-left hover:bg-accent/40 aria-expanded:bg-bottle-soft"
        aria-expanded={expanded}
        onClick={toggle}
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-bottle/10 bg-bottle-soft text-bottle">
          <Icon className="size-5" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1.5">
          <Tip content={shown} when={truncated}>
            <span className="truncate font-mono text-[13px] font-medium">{shown}</span>
          </Tip>
          <span className="flex items-center gap-2 text-[12px] text-muted-foreground">
            <Folder className="size-3.5 shrink-0" />
            <Tip content={s.dir} when={truncated}>
              <span className="truncate">{s.dir || "Repository root"}</span>
            </Tip>
            <span className="shrink-0">
              · {e.clones.length} clone{e.clones.length === 1 ? "" : "s"}
            </span>
          </span>
        </span>
        <span className={cn("shrink-0 text-[11.5px]", s.confidence === "high" ? "text-sage" : "text-muted-foreground")}>
          {s.confidence[0].toUpperCase() + s.confidence.slice(1)} confidence
        </span>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-aria-expanded:rotate-180" />
      </button>
      <Disclosure open={expanded}>
        <SuggestionDetails s={s} root={root} />
      </Disclosure>
    </li>
  );
}

function SuggestionDetails({ root, s }: { root: string; s: SetupSuggestion }) {
  const apply = useApplySuggestion(root);
  const [confirm, setConfirm] = useState(false);
  const e = s.evidence;
  const copy = () =>
    void api
      .copy(s.toml)
      .then(() => toast.success("Copied the step", { id: "copied" }))
      .catch((err) => toast.error("Couldn’t copy", { description: String(err) }));
  return (
    <div className="space-y-4 px-7 py-5 text-[12.5px]">
      <div className="flex items-center justify-between gap-3">
        <span className="text-muted-foreground">
          {s.scope === "team" ? "Can also be shared in .clove.toml" : "Uses paths specific to this machine"}
        </span>
        <Button variant="ghost" size="sm" className="h-7 text-[12px]" onClick={copy}>
          <Copy /> Copy config
        </Button>
      </div>
      <pre className="selectable max-h-44 overflow-y-auto whitespace-pre-wrap rounded-xl border bg-background p-4 font-mono text-[12px] leading-relaxed [overflow-wrap:anywhere]">
        {s.toml.trimEnd()}
      </pre>
      <details className="group text-muted-foreground">
        <summary className="flex list-none items-center gap-1.5 font-medium text-foreground hover:text-bottle">
          <ChevronDown className="size-3.5 -rotate-90 transition-transform group-open:rotate-0" />
          Why this step?
        </summary>
        <div className="mt-3 space-y-2 leading-relaxed [overflow-wrap:anywhere]">
          {e.fixes > 0 && (
            <p>
              Fixed a missing artifact in {e.fixes} clone{e.fixes === 1 ? "" : "s"}.
            </p>
          )}
          {e.confirmed > 0 && (
            <p>
              A failing command passed afterward in {e.confirmed} clone{e.confirmed === 1 ? "" : "s"}.
            </p>
          )}
          {e.early > 0 && (
            <p>
              Agents ran it before the first edit in {e.early} clone{e.early === 1 ? "" : "s"}.
            </p>
          )}
          {e.commands.map((c) => (
            <p key={c.text}>
              Ran {c.count}× <code className="text-foreground">{c.text}</code>
            </p>
          ))}
          {e.errors.map((c) => (
            <p key={c.text}>
              After {c.count}× <code className="text-rose">{c.text}</code>
            </p>
          ))}
          <p>Seen in {e.clones.join(", ")}</p>
          <p>Ask an agent to “tune clove for this repo” to test this step first.</p>
        </div>
      </details>
      <div className="flex items-center justify-end gap-2 border-t pt-4">
        {confirm ? (
          <>
            <span className="mr-auto text-muted-foreground">Add this step to your personal config for this repo?</span>
            <Button size="sm" variant="ghost" onClick={() => setConfirm(false)} disabled={apply.isPending}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={apply.isPending}
              onClick={() => apply.mutate(s.name, { onSettled: () => setConfirm(false) })}
            >
              {apply.isPending ? "Adding…" : "Add step"}
            </Button>
          </>
        ) : (
          <Button size="sm" onClick={() => setConfirm(true)}>
            Add to my config
          </Button>
        )}
      </div>
    </div>
  );
}
