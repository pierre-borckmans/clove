// Every Tauri command by name, with its arguments (as the webview sends them;
// Tauri maps camelCase to the Rust snake_case) and its result. `api.ts` and the
// mock backend are both typed against this, so either drifting fails tsc.
// Rust's `()` crosses as `null`.

import type {
  AgentsSetResult,
  AgentsState,
  AgentsUpdated,
  AllUsage,
  AppId,
  BranchRemoval,
  Check,
  Checkpoint,
  Cleanup,
  CloneDiff,
  CloneGroup,
  CloneInfo,
  CloneProcesses,
  CloneSessions,
  ConversationPage,
  DeinitPlan,
  Discovered,
  Feedback,
  FeedbackDefaults,
  FstabOutcome,
  FstabPlan,
  Groups,
  Hello,
  IconCandidate,
  IconData,
  InitPreview,
  Inside,
  Layer,
  Machine,
  MergeCheck,
  OpRequest,
  OtherWorktree,
  RefreshProgress,
  Refs,
  Removed,
  Renamed,
  RenderInfo,
  RepoCandidate,
  RepoConfig,
  RepoRef,
  RepoStats,
  RepoStatus,
  RepoSummary,
  RepoUsage,
  Restored,
  Schedule,
  SessionSourceInfo,
  SetupSuggestions,
  ShellStatus,
  Stopped,
  TrashItem,
  TrashRow,
  Upgraded,
  UpgradeState,
} from "./types";

type None = Record<string, never>;
type Root = { root: string };
type Clone = { root: string; name: string };

export type Commands = {
  repos: { args: None; result: RepoSummary[] };
  repo_list: { args: None; result: RepoRef[] };
  set_repo_order: { args: { roots: string[] }; result: null };
  repo_icons: { args: Root; result: IconCandidate[] };
  repo_icon: { args: Root & { path: string }; result: IconData };
  set_repo_layout: { args: { ungrouped: string[]; groups: { name: string; repos: string[] }[] }; result: null };
  forget_cache: { args: None; result: null };
  repo_status: { args: Root; result: RepoStatus };
  clones: { args: Root & { status: boolean }; result: CloneInfo[] };
  worktrees: { args: Root & { status: boolean }; result: OtherWorktree[] };
  refs: { args: Root; result: Refs };
  doctor_machine: { args: None; result: Check[] };
  doctor_repo: { args: Root; result: Check[] };
  gc: { args: Root & { apply: boolean }; result: string[] };
  mount_clone: { args: Clone; result: string };
  unmount_clone: { args: Clone & { force: boolean }; result: null };
  rename_clone: { args: Clone & { newName: string; keepBranch: boolean; force: boolean }; result: Renamed };
  rename_branch: { args: Clone & { branch: string }; result: Renamed };
  clone_groups: { args: Root; result: Groups };
  /** Null `group` takes the clones out of theirs. */
  set_group: { args: Root & { clones: string[]; group: string | null }; result: string[] };
  rename_group: { args: Root & { name: string; newName: string }; result: CloneGroup };
  set_group_color: { args: Root & { name: string; color: string }; result: CloneGroup };
  ungroup: { args: Root & { name: string }; result: string[] };
  discover: { args: { dir: string }; result: Discovered };
  repo_candidates: { args: None; result: RepoCandidate[] };
  init_preview: { args: { dir: string }; result: InitPreview };
  /** Linux: the /etc/fstab line the repo needs; null when it has one, and on macOS. */
  fstab_plan: { args: { dir: string }; result: FstabPlan | null };
  /** Adds it through pkexec: the desktop's polkit agent asks for the password. */
  add_fstab_line: { args: { dir: string }; result: FstabOutcome };
  installed_apps: { args: None; result: AppId[] };
  app_icon: { args: { id: AppId }; result: string | null };
  open_in: { args: { path: string; app: AppId }; result: null };
  copy_text: { args: { text: string }; result: null };
  resolve_in_terminal: { args: Clone & { terminal: AppId }; result: null };
  repo_config: { args: Root; result: RepoConfig };
  edit_config: { args: { path: string }; result: null };
  config_set: { args: Root & { layer: Layer; key: string; value: string | null }; result: string };
  service_status: { args: None; result: boolean };
  service_set: { args: { install: boolean }; result: boolean };
  agents_status: { args: None; result: AgentsState };
  agents_set: { args: { install: boolean }; result: AgentsSetResult };
  agents_update: { args: None; result: AgentsUpdated | null };
  history: { args: { limit: number }; result: Removed[] };
  /** Every timer and flow clove runs on its own; reads state files only, cheap to poll. */
  schedule: { args: None; result: Schedule };
  trash: { args: None; result: TrashRow[] };
  trash_restore: { args: Root & { query: string; asName: string | null }; result: Restored };
  trash_purge: { args: Root & { id: string }; result: TrashItem[] };
  trash_empty: { args: Root & { olderThan: number | null }; result: TrashItem[] };
  deinit_plan: { args: Root; result: DeinitPlan };
  stats: { args: { limit: number }; result: RepoStats[] };
  disk_usage: { args: Root; result: RepoUsage };
  disk_usage_all: { args: None; result: AllUsage };
  /** `what`: a clone's name, `golden`, or `main` (the main checkout). */
  disk_usage_inside: { args: Root & { what: string }; result: Inside };
  prs: { args: Root; result: MergeCheck[] };
  check_prs: { args: Root & { force: boolean }; result: MergeCheck[] };
  /** Asks the running golden build to stop; null when none runs. */
  cancel_refresh: { args: Root; result: RefreshProgress | null };
  /** The golden build running now, with its steps; cheap enough to poll every second. */
  refresh_progress: { args: Root; result: RefreshProgress | null };
  /** The last `lines` lines of the running (or last) build's log. */
  refresh_log: { args: Root & { lines: number }; result: string[] };
  branch_candidates: { args: Root; result: { name: string; remote: boolean }[] };
  cleanup: { args: Root & { apply: boolean }; result: Cleanup };
  /** The last PR check as a listing, at once; null before the first. */
  cleanup_cached: { args: Root; result: Cleanup | null };
  /** Deletes the named branches, each judged again first: one no longer proven in the base is kept, with why. */
  remove_branches: { args: Root & { names: string[] }; result: BranchRemoval };
  clone_diff: { args: Clone; result: CloneDiff };
  clone_file: { args: Clone & { rev: string | null; path: string }; result: string };
  clone_image: { args: Clone & { rev: string | null; path: string }; result: string | null };
  list_checkpoints: { args: Clone; result: Checkpoint[] };
  clone_env: { args: Clone; result: string };
  checkpoint_clone: { args: Clone & { label: string | null }; result: Checkpoint };
  drop_checkpoint: { args: Clone & { id: string }; result: null };
  clone_processes: { args: Root; result: CloneProcesses };
  stop_processes: { args: Clone & { pids: number[] | null; kill: boolean }; result: Stopped };
  session_sources: { args: None; result: SessionSourceInfo[] };
  clone_sessions: { args: Root; result: CloneSessions };
  setup_suggestions: { args: Root; result: SetupSuggestions };
  apply_suggestion: { args: Root & { name: string }; result: string };
  session_conversation: {
    args: { id: string; end: number | null; limit: number; start: number | null };
    result: ConversationPage;
  };
  session_watch: { args: { id: string }; result: null };
  session_unwatch: { args: { id: string }; result: null };
  session_paths: { args: { cwd: string; paths: string[] }; result: [string, string][] };
  resume_session: { args: { id: string; terminal: AppId }; result: string };
  shell_status: { args: None; result: ShellStatus };
  shell_install: { args: None; result: ShellStatus };
  start_op: { args: { op: OpRequest }; result: string };
  upgrade_status: { args: None; result: UpgradeState };
  render_info: { args: None; result: RenderInfo };
  check_upgrade: { args: { force: boolean }; result: UpgradeState };
  clear_upgrade_error: { args: None; result: null };
  upgrade_cli: { args: None; result: Upgraded };
  start_upgrade: { args: { appOnly: boolean }; result: null };
  restart_app: { args: None; result: null };
  open_release: { args: { url: string }; result: null };
  open_url: { args: { url: string }; result: null };
  feedback_defaults: { args: None; result: FeedbackDefaults };
  send_feedback: { args: { feedback: Feedback }; result: number };
  machines: { args: None; result: Machine[] };
  machine_save: { args: { previous: string | null; machine: Machine }; result: Machine[] };
  machine_remove: { args: { name: string }; result: Machine[] };
  machine_connect: { args: { name: string }; result: Hello };
  machine_install: { args: { name: string }; result: Machine[] };
  set_active_machine: { args: { machine: string | null }; result: null };
  open_main: { args: { route?: string; action?: string }; result: null };
  open_welcome: { args: None; result: null };
  hide_popover: { args: None; result: null };
  quit: { args: None; result: null };
};

export type Command = keyof Commands;
export type CommandArgs<K extends Command> = Commands[K]["args"];
export type CommandResult<K extends Command> = Commands[K]["result"];

/** Commands without arguments may leave them out. */
export type ArgsParam<K extends Command> = CommandArgs<K> extends None ? [args?: None] : [args: CommandArgs<K>];

/** What a backend (the mock) provides for each command. */
export type CommandHandlers = {
  [K in Command]: (args: CommandArgs<K>) => CommandResult<K> | Promise<CommandResult<K>>;
};
