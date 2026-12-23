import { useQueryClient } from "@tanstack/react-query";
import { Outlet, useNavigate, useParams } from "@tanstack/react-router";
import { useEffect } from "react";
import { Toaster } from "@/components/ui/sonner";
import { useHotkey } from "@/hooks/use-hotkey";
import { cycleAppearance } from "@/hooks/use-theme";
import { listen } from "@/lib/bridge";
import { useMachine } from "@/lib/machine";
import { setPrefs, usePrefs } from "@/lib/prefs";
import {
  keys,
  useAgentsUpdateToasts,
  useAutoPruneToasts,
  useCheckUpgradeNow,
  useRepoChanges,
  useRepoList,
  useUpgrade,
} from "@/lib/queries";
import { getUi, setUi } from "@/lib/ui";
import { AddRepoDialog } from "./add-repo-dialog";
import { CloseCloneDialog } from "./close-clone-dialog";
import { CommandPalette } from "./command-palette";
import { FeedbackDialog } from "./feedback-dialog";
import { FstabDialog } from "./fstab-step";
import { GroupEditDialog, GroupPickDialog } from "./groups";
import { MoveClonesDialog } from "./move-clones-dialog";
import { NewCloneDialog } from "./new-clone-dialog";
import { OpsPanel } from "./ops-panel";
import { ProcessesDialog } from "./processes";
import { RemoveCloneDialog } from "./remove-clone-dialog";
import { RemoveRepoDialog } from "./remove-repo-dialog";
import { RenameCloneDialog } from "./rename-clone-dialog";
import { RepoGroupNameDialog } from "./repo-groups";
import { RewindDialog } from "./rewind-dialog";
import { Shortcut } from "./shortcut";
import { RAIL, SIDEBAR, Sidebar } from "./sidebar";
import { SuggestionsDialog } from "./suggestions";
import { Tip } from "./tip";
import { TitleBar } from "./title-bar";
import { UpgradeDialog } from "./upgrade-dialog";
import { AdoptDialog, RemoveWorktreeDialog } from "./worktree-dialogs";

export function AppShell() {
  const navigate = useNavigate();
  const machine = useMachine();
  useRepoChanges();
  useAutoPruneToasts();
  useAgentsUpdateToasts();
  useUpgradeWatch();
  const { data: repos } = useRepoList();
  const params = useParams({ strict: false }) as { repoId?: string };
  const current = repos?.find((r) => r.id === params.repoId);

  useHotkey({ key: "k", meta: true }, () => setUi({ palette: !getUi().palette }));
  useHotkey({ key: "n", meta: true }, () =>
    setUi({ newClone: { root: current?.root ?? repos?.[0]?.root ?? null }, palette: false }),
  );
  useHotkey({ key: "o", meta: true }, () => setUi({ addRepo: true, palette: false }));
  useHotkey({ key: ",", meta: true }, () => {
    setUi({ palette: false });
    void navigate({ to: "/settings", search: current ? { repo: current.id } : {} });
  });
  const collapsed = usePrefs().sidebarCollapsed;
  const toggleSidebar = () => setPrefs({ sidebarCollapsed: !collapsed });
  useHotkey({ key: "b", meta: true }, toggleSidebar);
  useHotkey({ key: "l", meta: true, shift: true }, cycleAppearance);
  // The webview would reload on ⌘R; refetch instead.
  useHotkey({ key: "r", meta: true }, () => window.dispatchEvent(new Event("clove:refetch")));
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey) return;
      const n = Number(e.key);
      if (n >= 1 && n <= 9 && repos?.[n - 1]) {
        e.preventDefault();
        void navigate({ to: "/repo/$repoId", params: { repoId: repos[n - 1].id } });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [repos, navigate]);

  // The menu-bar popover asks the main window to show a repo or open a dialog.
  useEffect(() => {
    const un = [
      listen<string>("navigate", (to) => void navigate({ to })),
      listen<string>("action", (a) => {
        if (a.startsWith("new-clone")) {
          const root = a.split(":").slice(1).join(":") || null;
          setUi({ newClone: { root } });
        }
        if (a === "add-repo") setUi({ addRepo: true });
        if (a === "feedback") setUi({ feedback: true, palette: false });
      }),
    ];
    return () => {
      for (const p of un) void p.then((f) => f());
    };
  }, [navigate]);

  return (
    <div className="flex h-full flex-col bg-sidebar">
      <TitleBar />
      <div className="flex min-h-0 flex-1">
        <div
          className="h-full shrink-0 overflow-hidden transition-[width] duration-200 ease-out"
          style={{ width: collapsed ? RAIL : SIDEBAR }}
        >
          <Sidebar compact={collapsed} />
        </div>
        <Tip
          side="right"
          content={
            <>
              {collapsed ? "Expand sidebar" : "Collapse sidebar"} <Shortcut keys="mod+b" className="ml-1" />
            </>
          }
        >
          <button
            type="button"
            aria-label="Toggle sidebar"
            aria-expanded={!collapsed}
            tabIndex={-1}
            onClick={toggleSidebar}
            className="relative z-10 my-4 -ml-2 -mr-1 w-3 shrink-0 cursor-w-resize after:absolute after:inset-y-0 after:right-1 after:w-0.5 after:rounded-full after:transition-colors hover:after:bg-bottle/40 aria-[expanded=false]:cursor-e-resize"
          />
        </Tip>
        <main className="relative mr-2 mb-2 flex min-w-0 flex-1 flex-col overflow-hidden rounded-[16px] bg-background shadow-[var(--pane-shadow)]">
          <div key={machine ?? ""} className="route-view flex min-h-0 flex-1 flex-col">
            <Outlet />
          </div>
          <OpsPanel />
        </main>
      </div>
      <CommandPalette />
      <NewCloneDialog />
      <SuggestionsDialog />
      <AddRepoDialog />
      <RemoveCloneDialog />
      <RewindDialog />
      <RenameCloneDialog />
      <GroupPickDialog />
      <GroupEditDialog />
      <RepoGroupNameDialog />
      <CloseCloneDialog />
      <ProcessesDialog />
      <RemoveWorktreeDialog />
      <AdoptDialog />
      <RemoveRepoDialog />
      <FstabDialog />
      <MoveClonesDialog />
      <UpgradeDialog />
      <FeedbackDialog />
      <Toaster position="bottom-right" offset={{ right: 16, bottom: 16 }} />
    </div>
  );
}

/**
 * Update checks beyond the query's own poll: "Check for Updates…" from the
 * app or tray menu, a recheck after the Mac wakes (a timer that fell far
 * behind), and the dialog after a failed update relaunched the app.
 */
function useUpgradeWatch() {
  const qc = useQueryClient();
  const { mutate: checkNow } = useCheckUpgradeNow();
  const { data } = useUpgrade();
  const failed = !!data?.upgrade_error;
  useEffect(() => {
    if (failed) setUi({ upgrade: true });
  }, [failed]);
  useEffect(() => {
    const un = listen("check-updates", () => checkNow());
    let last = Date.now();
    const timer = window.setInterval(() => {
      const now = Date.now();
      if (now - last > 3 * 60_000) void qc.invalidateQueries({ queryKey: keys.upgrade });
      last = now;
    }, 60_000);
    return () => {
      void un.then((f) => f());
      window.clearInterval(timer);
    };
  }, [qc, checkNow]);
}

/** A page's title in its header, with the icon its sidebar entry uses. */
export function PageTitle({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <h1 className="flex items-center gap-2 shrink-0 text-[23px] font-semibold tracking-[-0.045em]">
      <span className="flex text-bottle [&_svg]:size-5" aria-hidden="true">
        {icon}
      </span>
      {children}
    </h1>
  );
}

export function PaneHeader({ children }: { children: React.ReactNode }) {
  return (
    // .pane-header keeps the header out of screen transitions (styles.css).
    <header
      data-tauri-drag-region
      className="pane-header @container flex h-[66px] shrink-0 items-center gap-4 border-b px-7"
    >
      {children}
    </header>
  );
}
