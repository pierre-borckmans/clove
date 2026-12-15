import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useCallback, useMemo, useRef } from "react";
import { useOpenSessions } from "@/components/sessions";
import { type CloneAction, type CloneEffects, cloneActions } from "@/lib/clone-actions";
import { resolveInTerminal, startOp } from "@/lib/ops";
import { usePrefs } from "@/lib/prefs";
import {
  checkpointNow,
  copyText,
  forkClone,
  openIn,
  useClones,
  useMountToggle,
  useRepoConfig,
  useRepoList,
  useSessions,
} from "@/lib/queries";
import type { CloneInfo } from "@/lib/types";
import { setBulbs, setUi } from "@/lib/ui";

/** Opens a clone's changes in the diff view. */
export function useOpenDiff(root: string) {
  const navigate = useNavigate();
  const repoId = useRepoList().data?.find((r) => r.root === root)?.id;
  return (c: CloneInfo) => {
    if (repoId && c.mounted) void navigate({ to: "/repo/$repoId/diff/$clone", params: { repoId, clone: c.name } });
  };
}

/**
 * A clone's actions, wired to the app; none for no clone. `sessions: false` skips the sessions
 * query (the popover never shows that action and shouldn't poll the index).
 */
export function useCloneActions(root: string, c: CloneInfo | undefined, { sessions = true } = {}): CloneAction[] {
  return useCloneActionsFor(root, { sessions, resolver: !!c?.operation })(c);
}

/**
 * {@link useCloneActions} for many clones: a list asks once, not once per
 * row. `resolver`: some clone stopped on conflicts, so read the repo's resolver.
 */
export function useCloneActionsFor(
  root: string,
  { sessions = true, resolver: needResolver = false } = {},
): (c: CloneInfo | undefined) => CloneAction[] {
  const prefs = usePrefs();
  const mount = useMountToggle(root);
  const openDiff = useOpenDiff(root);
  const openSessions = useOpenSessions(root);
  const qc = useQueryClient();
  const clones = useClones(root).data ?? NO_CLONES;
  const linked = useSessions(sessions ? root : undefined).data;
  const resolver = useRepoConfig(needResolver ? root : undefined).data?.config.update?.resolver;
  // The effects read these when they run, so the builder below stays the same
  // across renders and memoized rows can skip theirs.
  const live = useRef({ mount: mount.mutate, openDiff, openSessions, qc });
  live.current = { mount: mount.mutate, openDiff, openSessions, qc };
  const fx = useMemo<CloneEffects>(
    () => ({
      openIn: (path, app) => void openIn(path, app),
      copyText: (text, toast) => void copyText(text, toast),
      openDiff: (c) => live.current.openDiff(c),
      openSessions: (clone, id) => live.current.openSessions(clone, id),
      startOp: (req) => void startOp(req),
      resolve: resolveInTerminal,
      checkpoint: (r, name) => void checkpointNow(live.current.qc, r, name),
      fork: forkClone,
      mount: (v) => live.current.mount(v),
      setUi,
      setBulbs,
    }),
    [],
  );
  const { editor, terminal } = prefs;
  return useCallback(
    (c: CloneInfo | undefined) => {
      if (!c) return [];
      const links = linked ? (linked[c.name] ?? []) : undefined;
      return cloneActions(
        c,
        { root, clones, editor, terminal, links, resolver: c.operation ? resolver : undefined },
        fx,
      );
    },
    [root, clones, editor, terminal, linked, resolver, fx],
  );
}

const NO_CLONES: CloneInfo[] = [];
