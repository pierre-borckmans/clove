import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import {
  Activity,
  ArrowUpCircle,
  ChevronRight,
  Clapperboard,
  Loader,
  MessageSquare,
  Monitor,
  Moon,
  PanelLeft,
  Search,
  Sun,
  X,
} from "lucide-react";
import type { ReactNode } from "react";
import { RepoMark } from "@/components/repo-color";
import { cycleAppearance } from "@/hooks/use-theme";
import { api } from "@/lib/api";
import { isTauri } from "@/lib/bridge";
import { useMachine } from "@/lib/machine";
import { useOpStates } from "@/lib/ops";
import { isMac } from "@/lib/platform";
import { setPrefs, usePrefs } from "@/lib/prefs";
import { useClones, useRepo, useUpgrade } from "@/lib/queries";

import { getUi, setUi } from "@/lib/ui";
import { cn } from "@/lib/utils";
import { AppPicker } from "./app-picker";
import { GithubIcon, REPO_URL } from "./github-icon";
import { Glyph } from "./glyph";
import { machineColor, machineIcon } from "./machine-switcher";
import { Shortcut } from "./shortcut";
import { labelHidden, Tip } from "./tip";
import { Tooltip, TooltipContent, TooltipTrigger } from "./ui/tooltip";
import { skew } from "./upgrade-dialog";

export const BAR = 46;
const LIGHTS = isMac ? 84 : 12;

/** Words beside a title-bar icon: shown only when the bar has room for them. */
const WIDE = "hidden @min-[1400px]:inline";

export function TitleBar() {
  const collapsed = usePrefs().sidebarCollapsed;
  return (
    <div
      data-tauri-drag-region
      // A container: in a narrow window the status items fall back to their icons.
      className="@container relative grid shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 pr-3"
      style={{ height: BAR, paddingLeft: LIGHTS }}
    >
      {/* Stand-ins for the traffic lights when the UI runs in a browser. */}
      {!isTauri && isMac && (
        <span className="pointer-events-none absolute top-1/2 left-[18px] flex -translate-y-1/2 gap-2">
          {["#ff5f57", "#febc2e", "#28c840"].map((c) => (
            <span key={c} className="size-3 rounded-full" style={{ background: c }} />
          ))}
        </span>
      )}
      <div data-tauri-drag-region className="flex min-w-0 items-center gap-1.5">
        <Crumbs />
        <BarButton
          label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          keys="mod+b"
          onClick={() => setPrefs({ sidebarCollapsed: !collapsed })}
        >
          <PanelLeft />
        </BarButton>
        <WatchIntro />
      </div>
      <div data-tauri-drag-region className="flex min-w-0 items-center gap-1.5">
        <button
          type="button"
          onClick={() => setUi({ palette: true })}
          className="flex h-[30px] w-[clamp(200px,30vw,410px)] items-center gap-2 rounded-md border border-sidebar-line bg-background/70 px-2.5 text-[12.5px] text-muted-foreground transition-colors hover:bg-background/80 hover:text-foreground"
        >
          <Search className="size-3.5 shrink-0" />
          <span className="flex-1 truncate text-left">Search or run a command</span>
          <Shortcut keys="mod+k" className="[&_kbd]:h-4 [&_kbd]:min-w-4 [&_kbd]:text-[10px]" />
        </button>
      </div>
      <div
        data-tauri-drag-region
        className="flex min-w-0 items-center justify-end gap-1.5 @min-[1100px]:gap-3 whitespace-nowrap"
      >
        <OpenHere />
        <div aria-live="polite" className="empty:hidden">
          <Upgrade />
        </div>
        <Running />
        <BarButton label="Send feedback" onClick={() => setUi({ feedback: true })}>
          <MessageSquare />
        </BarButton>
        <BarButton label="clove on GitHub" onClick={() => void api.openUrl(REPO_URL)}>
          <GithubIcon />
        </BarButton>
        <AppearanceButton />
      </div>
    </div>
  );
}

function Crumbs() {
  const params = useParams({ strict: false }) as { repoId?: string; clone?: string };
  const { repo } = useRepo(params.repoId);
  const machine = useMachine();
  return (
    <nav
      aria-label="Location"
      className="flex min-w-0 items-center gap-1 overflow-hidden text-[12.5px] text-muted-foreground"
    >
      <Tooltip>
        <TooltipTrigger asChild>
          <Link
            to="/"
            className={cn(
              CRUMB,
              "flex shrink-0 items-center gap-1 text-[19px] font-bold tracking-[-0.055em] text-foreground",
            )}
          >
            <Glyph className="size-[22px]" />
            clove
          </Link>
        </TooltipTrigger>
        <TooltipContent side="bottom">
          <Version />
        </TooltipContent>
      </Tooltip>
      {machine && <MachineCrumb name={machine} />}
      {params.clone && repo && (
        <>
          <ChevronRight className="size-3 shrink-0 text-faint" />
          <Link to="/repo/$repoId" params={{ repoId: repo.id }} className={cn(CRUMB, "flex items-center gap-1.5")}>
            <RepoMark root={repo.root} name={repo.name} className="size-4 rounded-[4.5px] text-[9px]" />
            {repo.name}
          </Link>
        </>
      )}
    </nav>
  );
}

const CRUMB = "truncate rounded px-1 py-0.5 transition-colors hover:bg-foreground/[0.06] hover:text-foreground";

/** "Open in" for what's on screen: the open clone, else the repo's root. */
function OpenHere() {
  const params = useParams({ strict: false }) as { repoId?: string; clone?: string };
  const { repo } = useRepo(params.repoId);
  const clone = useClones(params.clone ? repo?.root : undefined).data?.find((c) => c.name === params.clone);
  const target = params.clone
    ? clone && { path: clone.path, name: clone.name }
    : repo && { path: repo.root, name: repo.name };
  if (!target) return null;
  return (
    <div className="flex shrink-0 items-center gap-1 border-r border-sidebar-line pr-2">
      <AppPicker kind="editor" target={target ?? null} />
      <AppPicker kind="terminal" target={target ?? null} />
    </div>
  );
}

/** Operations in flight, or once they're done, a way back to them; opens the activity panel. */
function Running() {
  const ops = useOpStates();
  const running = ops.filter((o) => o.status === "running");
  const failed = ops.some((o) => o.status === "error");
  if (running.length === 0) {
    if (ops.length === 0) return null;
    return (
      <span className="relative flex">
        <BarButton label="Recent activity" onClick={() => setUi({ activity: !getUi().activity })}>
          <Activity />
        </BarButton>
        {failed && (
          <span className="pointer-events-none absolute top-1 right-1 size-1.5 rounded-full bg-destructive ring-[1.5px] ring-sidebar" />
        )}
      </span>
    );
  }
  return (
    <button
      type="button"
      aria-label={`${running.length} running`}
      onClick={() => setUi({ activity: !getUi().activity })}
      className="flex shrink-0 items-center gap-1.5 rounded-md px-1.5 py-0.5 text-[12px] text-bottle transition-colors hover:bg-bottle-soft"
    >
      <Loader className="size-3 animate-spin [animation-duration:1.4s]" />
      {running.length}
      <span className={WIDE}>running</span>
    </button>
  );
}

/** A newer clove, one installed but not running, or a CLI on another version. */
function Upgrade() {
  const { data: s } = useUpgrade();
  const latest = s?.available && !s.restart_to ? s.latest?.version : undefined;

  if (!s) return null;
  const cli = skew(s);
  if (latest) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label={`Update to v${latest}`}
            onClick={() => setUi({ upgrade: true })}
            className="flex shrink-0 items-center gap-1.5 rounded-md bg-bottle-soft px-2.5 py-1 font-medium text-[12px] text-bottle transition-opacity hover:opacity-90"
          >
            <ArrowUpCircle className="size-3.5" />
            <span className="hidden @min-[790px]:inline">Update</span>
            <span className={WIDE}> to v{latest}</span>
          </button>
        </TooltipTrigger>
        <TooltipContent side="bottom">clove v{latest} is out. See what's new and update.</TooltipContent>
      </Tooltip>
    );
  }
  const [label, tip] = s.restart_to
    ? [`restart for ${s.restart_to}`, `clove ${s.restart_to} is installed; this window still runs ${s.current}.`]
    : cli
      ? [`CLI ${cli}`, `The clove CLI is ${cli}, this app ${s.current}.`]
      : [null, null];
  if (!label) return null;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={label}
          onClick={() => setUi({ upgrade: true })}
          className="flex shrink-0 items-center gap-1.5 rounded-md px-1.5 py-0.5 text-[12px] text-amber transition-colors hover:bg-amber/10"
        >
          <ArrowUpCircle className="size-3.5" />
          <span className={WIDE}>{label}</span>
        </button>
      </TooltipTrigger>
      <TooltipContent side="bottom">{tip}</TooltipContent>
    </Tooltip>
  );
}

/** "Watch intro", shaped like Update, until it's closed: then only the palette offers it. */
function WatchIntro() {
  if (usePrefs().watchIntroHidden) return null;
  return (
    // The × slides in on hover or keyboard focus, so the pill stays as quiet as Update.
    <span className="group ml-1 flex shrink-0 items-center rounded-md bg-bottle-soft font-medium text-[12px] text-bottle">
      <Tip content="Watch intro" when={labelHidden}>
        <button
          type="button"
          aria-label="Watch intro"
          onClick={() => void api.openWelcome()}
          className="flex items-center gap-1.5 rounded-md py-1 pr-2.5 pl-2.5 transition-[padding,opacity] group-focus-within:pr-1.5 group-hover:pr-1.5 hover:opacity-80"
        >
          <Clapperboard className="size-3.5" />
          <span className="hidden @min-[790px]:inline">Watch intro</span>
        </button>
      </Tip>
      <Tip content="Hide. Watch the intro stays in the command palette.">
        <button
          type="button"
          aria-label="Hide Watch intro"
          onClick={() => setPrefs({ watchIntroHidden: true })}
          className="flex max-w-0 self-stretch items-center overflow-hidden rounded-r-md border-bottle/20 opacity-0 transition-[max-width,opacity,padding] group-focus-within:max-w-6 group-focus-within:border-l group-focus-within:px-1.5 group-focus-within:opacity-70 group-hover:max-w-6 group-hover:border-l group-hover:px-1.5 group-hover:opacity-70 hover:opacity-100!"
        >
          <X className="size-3" />
        </button>
      </Tip>
    </span>
  );
}

const APPEARANCE = {
  system: { icon: <Monitor />, label: "Appearance: system" },
  light: { icon: <Sun />, label: "Appearance: light" },
  dark: { icon: <Moon />, label: "Appearance: dark" },
} as const;

/** Cycles system, light, dark; the icon shows the current choice. */
function AppearanceButton() {
  const a = APPEARANCE[usePrefs().appearance];
  return (
    <BarButton label={a.label} keys="mod+shift+l" onClick={cycleAppearance}>
      {a.icon}
    </BarButton>
  );
}

function Version() {
  const { data } = useQuery({
    queryKey: ["app-version"],
    queryFn: async () =>
      isTauri ? (await import("@tauri-apps/api/app")).getVersion() : (await import("@/mock/backend")).mockAppVersion(),
    staleTime: Number.POSITIVE_INFINITY,
  });
  return <span className="font-mono text-[11px]">{data ? `clove v${data}` : "clove"}</span>;
}

function BarButton({
  label,
  keys,
  onClick,
  children,
}: {
  label: string;
  keys?: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={label}
          onClick={onClick}
          className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground [&_svg]:size-4"
        >
          {children}
        </button>
      </TooltipTrigger>
      <TooltipContent side="bottom">
        {label}
        {keys && <Shortcut keys={keys} className="ml-1.5" />}
      </TooltipContent>
    </Tooltip>
  );
}

/** The machine shown, in its own icon and colour. */
function MachineCrumb({ name }: { name: string }) {
  const { data } = useQuery({ queryKey: ["machine-list"], queryFn: api.machines, staleTime: 5000 });
  const m = data?.find((x) => x.name === name) ?? null;
  const Icon = machineIcon(m ?? { icon: null });
  const color = machineColor(m);
  return (
    <span
      className="flex min-w-0 items-center gap-1 rounded px-1.5 py-0.5 font-medium"
      style={{ color, backgroundColor: `${color}1f` }}
    >
      <Icon className="size-3" />
      <span className="truncate">{name}</span>
    </span>
  );
}
