// The desktop app's welcome window shows the landing page and the intro
// (scripts/app-welcome.mjs) with Tauri's IPC injected. In a browser there is no
// app: links open in a new tab and leaving does nothing.

type Ipc = { invoke(cmd: string, args?: Record<string, unknown>): Promise<unknown> };
const ipc = () => (window as { __TAURI_INTERNALS__?: Ipc }).__TAURI_INTERNALS__;

/** Closes the welcome window and opens the app's main one. */
export function openApp() {
  void ipc()?.invoke("welcome_done");
}

/** A site link opens in the browser, not in the welcome window. */
export function openLink(href: string) {
  const url = new URL(href, "https://clove.fast").href;
  const app = ipc();
  if (app) void app.invoke("open_url", { url });
  else open(url, "_blank");
}

/** The welcome page's "Open Clove", and Escape, leave for the app. */
export function appWelcome() {
  const open = document.querySelector("[data-open-app]");
  if (!open) return;
  open.addEventListener("click", (event) => {
    event.preventDefault();
    openApp();
  });
  addEventListener("keydown", (event) => {
    if (event.key === "Escape") openApp();
  });
}
