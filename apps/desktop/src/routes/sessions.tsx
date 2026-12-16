import { Link, useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { ArrowLeft, MessagesSquare, PanelLeft } from "lucide-react";
import { useState } from "react";
import { PaneHeader } from "@/components/app-shell";
import { Conversation } from "@/components/conversation";
import { Empty } from "@/components/empty";
import { ParentRow, SessionRow, sessionTree } from "@/components/sessions";
import { Shortcut } from "@/components/shortcut";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useHotkey } from "@/hooks/use-hotkey";
import { useRepo, useSessions } from "@/lib/queries";

/**
 * A clone's agent sessions: the sessions linked to the clone list on the
 * left, the open conversation fills the rest. The open one is in the URL, so back
 * and forward walk between sessions and subagents.
 */
export function SessionsPage() {
  const { repoId, clone } = useParams({ from: "/shell/repo/$repoId/sessions/$clone" });
  const { id } = useSearch({ from: "/shell/repo/$repoId/sessions/$clone" });
  const navigate = useNavigate();
  const [sessionsOpen, setSessionsOpen] = useState(() => window.innerWidth >= 1024);
  const { repo } = useRepo(repoId);
  const { data, isLoading } = useSessions(repo?.root);
  const links = data?.[clone] ?? [];
  // With none picked, the newest readable session (the list is newest first).
  const shown = id ?? links.find((l) => l.can_read)?.id;
  const open = (next: string) =>
    void navigate({ to: "/repo/$repoId/sessions/$clone", params: { repoId, clone }, search: { id: next } });
  const back = () => void navigate({ to: "/repo/$repoId", params: { repoId } });
  useHotkey({ key: "Escape" }, back);

  return (
    <>
      <PaneHeader>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon-sm" className="-ml-1.5 size-7 text-muted-foreground" asChild>
              <Link to="/repo/$repoId" params={{ repoId }} aria-label="Back to clones">
                <ArrowLeft className="size-4" />
              </Link>
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            Back <Shortcut keys="escape" className="ml-1" />
          </TooltipContent>
        </Tooltip>
        <Button
          variant="ghost"
          size="icon-sm"
          className="text-muted-foreground"
          aria-label="Session list"
          title={sessionsOpen ? "Hide session list" : "Show session list"}
          aria-expanded={sessionsOpen}
          onClick={() => setSessionsOpen(!sessionsOpen)}
        >
          <PanelLeft />
        </Button>
        <h1 className="truncate text-[16px] font-semibold tracking-tight">
          Agent sessions in <span className="font-medium text-muted-foreground">{clone}</span>
        </h1>
      </PaneHeader>
      <div className="flex min-h-0 flex-1">
        <aside
          inert={!sessionsOpen}
          className="flex w-[300px] max-w-[40%] shrink-0 flex-col overflow-clip border-r bg-muted/20 transition-[max-width,opacity] duration-200 ease-out inert:max-w-0 inert:border-transparent inert:opacity-0"
          aria-label={`Agent sessions in ${clone}`}
        >
          <div className="shrink-0 px-4 pt-3 pb-2 text-[11.5px] leading-relaxed text-faint">
            Session logs stay on this machine.
          </div>
          <ul className="flex min-h-0 flex-1 flex-col overflow-y-auto px-2 pb-3">
            {isLoading && <Skeleton className="mx-2 h-4 w-48" />}
            {sessionTree(links).map((r) =>
              r.kind === "parent" ? (
                <ParentRow key={`parent:${r.id}`} row={r} onOpen={open} selected={r.id === shown} />
              ) : (
                <SessionRow
                  key={`${r.link.source}:${r.link.id}`}
                  link={r.link}
                  onOpen={open}
                  selected={r.link.id === shown}
                  guides={r}
                />
              ),
            )}
          </ul>
        </aside>
        <main className="flex min-w-0 flex-1 flex-col">
          {shown ? (
            <Conversation key={shown} id={shown} onOpen={open} sessions={links} />
          ) : isLoading ? (
            <div className="p-5">
              <Skeleton className="h-4 w-64" />
            </div>
          ) : (
            <Empty icon={<MessagesSquare />} title="No conversation to show" className="flex-1">
              {links.length
                ? "None of the linked sessions has a log clove can read."
                : "No agent session ran in this clone, on its branch, or made it."}
            </Empty>
          )}
        </main>
      </div>
    </>
  );
}
