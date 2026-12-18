// The page the main window was on, so the app opens there again: kept in
// localStorage per machine, since each has its own repos.

import type { AnyRouter } from "@tanstack/react-router";
import { activeMachine } from "./machine";

const KEY = "clove.lastPage";

const keyFor = (machine: string | null) => (machine ? `${KEY}:${machine}` : KEY);

/**
 * What to remember of `href` (a path with its search): a clone's diff or
 * sessions reopen on its repo, since the clone may be gone by then; the
 * popover is its own window and the home page only redirects.
 */
export function restorable(href: string): string | null {
  const path = href.split(/[?#]/)[0];
  if (path === "/" || path === "" || path.startsWith("/popover")) return null;
  const clone = path.match(/^(\/repo\/[^/]+)\/(diff|sessions)\//);
  return clone ? clone[1] : href;
}

export function lastPage(machine = activeMachine()): string | null {
  try {
    return localStorage.getItem(keyFor(machine));
  } catch {
    return null;
  }
}

function remember(href: string, machine = activeMachine()) {
  const keep = restorable(href);
  if (!keep) return;
  try {
    localStorage.setItem(keyFor(machine), keep);
  } catch {
    // Private mode: the app opens on its first repo next time.
  }
}

/**
 * Opens the main window where it was last, unless something asked for a page
 * (a deep link), then remembers each page it shows.
 */
export function restoreLastPage(router: AnyRouter) {
  const asked = router.history.location.pathname;
  const last = lastPage();
  if ((asked === "/" || asked === "") && last) router.history.replace(last);
  return router.subscribe("onResolved", ({ toLocation }) => remember(toLocation.href));
}
