import { Navigate } from "@tanstack/react-router";
import { Clapperboard, FolderPlus } from "lucide-react";
import { Rosette } from "@/components/rosette";
import { Shortcut } from "@/components/shortcut";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { useRepoList } from "@/lib/queries";
import { setUi } from "@/lib/ui";

export function HomePage() {
  const { data: repos, isLoading, error } = useRepoList();
  if (repos?.[0]) return <Navigate to="/repo/$repoId" params={{ repoId: repos[0].id }} replace />;
  if (isLoading) return null;
  return (
    <div
      data-tauri-drag-region
      className="welcome flex min-h-0 flex-1 flex-col items-center justify-center gap-4 overflow-y-auto p-8 text-center"
    >
      <Rosette className="h-[clamp(115px,23vh,220px)] shrink-0 text-bottle" />
      <h1 className="text-[30px] font-semibold tracking-[-0.05em]">
        {error ? "Could not read clove’s state" : "Add your first repository"}
      </h1>
      <p className="selectable max-w-[390px] text-[14px] leading-relaxed text-muted-foreground">
        {error
          ? String(error)
          : "Choose a local Git checkout. Clove builds a golden image with your dependencies installed so each new worktree starts ready to use."}
      </p>
      <Button onClick={() => setUi({ addRepo: true })} className="mt-2 h-11 gap-2 rounded-lg px-4 text-[14px]">
        <FolderPlus className="size-4" />
        Add repository
        <Shortcut keys="mod+o" className="ml-1 [&_kbd]:border-current/15 [&_kbd]:bg-transparent [&_kbd]:text-current" />
      </Button>
      {!error && (
        <Button variant="ghost" onClick={() => void api.openWelcome()} className="gap-2 text-muted-foreground">
          <Clapperboard className="size-4" />
          Watch the intro
        </Button>
      )}
    </div>
  );
}
