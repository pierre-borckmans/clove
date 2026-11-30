// Progressive enhancement for the prerendered page: copy buttons and the
// reveal-on-enter animations, the hero graph. Without it, the page shows everything, still.

import { benchTooltips } from "./bench/tooltip";
import { forkGraph } from "./fork-live";

function copyButtons() {
  for (const b of document.querySelectorAll<HTMLButtonElement>("[data-copy]")) {
    if (!navigator.clipboard) continue;
    b.hidden = false;
    const original = b.innerHTML;
    b.addEventListener("click", async () => {
      await navigator.clipboard.writeText(b.dataset.copy ?? "");
      b.textContent = "copied";
      setTimeout(() => {
        b.innerHTML = original;
      }, 1500);
    });
  }
}

/** Marks elements `.in` the first time they enter the viewport. Plays once;
 * it reads scroll position, never sets it. */
function reveals() {
  const els = document.querySelectorAll<HTMLElement>(
    "[data-reveal], .commit, .draw, .fill, .clash, .chips, .gauge",
  );
  if (!("IntersectionObserver" in window)) {
    for (const el of els) el.classList.add("in");
    return;
  }
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.classList.add("in");
        io.unobserve(e.target);
      }
    },
    { threshold: 0 },
  );
  for (const el of els) io.observe(el);
}

/** Highlights the docs section being read in "on this page". Reads the
 * scroll position, never sets it. */
function tocSpy() {
  const links = [...document.querySelectorAll<HTMLAnchorElement>("[data-toc]")];
  if (!links.length) return;
  const heads = links
    .map((a) => document.getElementById(a.dataset.toc ?? ""))
    .filter((h): h is HTMLElement => !!h);
  let queued = false;
  const update = () => {
    queued = false;
    const line = window.innerHeight * 0.3;
    // The last heading above a line a third of the way down the screen; at the
    // very bottom of the page, the last one.
    let current = heads[0];
    for (const h of heads) if (h.getBoundingClientRect().top <= line) current = h;
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4)
      current = heads[heads.length - 1];
    for (const a of links) a.classList.toggle("active", a.dataset.toc === current?.id);
  };
  window.addEventListener(
    "scroll",
    () => {
      if (!queued) {
        queued = true;
        requestAnimationFrame(update);
      }
    },
    { passive: true },
  );
  update();
}

/** The intro video overlay: opens from the hero, closes the way it opened,
 * and pauses when closed. */
function videoDialog() {
  const button = document.querySelector<HTMLButtonElement>("[data-watch]");
  const dialog = document.querySelector<HTMLDialogElement>("[data-video-dialog]");
  if (!button || !dialog || typeof dialog.showModal !== "function") return;
  const video = dialog.querySelector("video");
  const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const close = () => {
    if (!dialog.open || dialog.classList.contains("closing")) return;
    video?.pause();
    if (reduced()) return dialog.close();
    dialog.classList.add("closing");
    dialog.addEventListener(
      "animationend",
      () => {
        dialog.classList.remove("closing");
        dialog.close();
      },
      { once: true },
    );
  };

  button.hidden = false;
  button.addEventListener("click", () => {
    dialog.showModal();
    video?.play().catch(() => {});
  });
  dialog.querySelector("[data-video-close]")?.addEventListener("click", close);
  // A click on the dimmed backdrop (the dialog itself, not its content) closes it.
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) close();
  });
  // Esc: animate out instead of the browser's instant close.
  dialog.addEventListener("cancel", (e) => {
    e.preventDefault();
    close();
  });
}

const CAST_COLS = 90;
const CAST_ROWS = 21;

/** The recorded CLI clips: loads the player the first time the frame comes
 * into view, then swaps clips from the tabs. */
function casts() {
  const frame = document.querySelector<HTMLElement>("[data-casts]");
  const screen = frame?.querySelector<HTMLElement>("[data-cast-screen]");
  const tabs = frame?.querySelector<HTMLElement>("[data-cast-tabs]");
  if (!frame || !screen || !tabs || !("IntersectionObserver" in window)) return;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const narrow = window.matchMedia("(max-width: 640px)").matches;

  type Player = { dispose(): void };
  let lib: Promise<typeof import("asciinema-player")> | undefined;
  let player: Player | undefined;
  const show = async (id: string) => {
    lib ??= Promise.all([
      import("asciinema-player"),
      import("asciinema-player/dist/bundle/asciinema-player.css"),
    ]).then(([m]) => m);
    const { create } = await lib;
    player?.dispose();
    screen.replaceChildren();
    player = create(`/casts/${id}.cast`, screen, {
      autoPlay: !still,
      loop: !still,
      idleTimeLimit: 2,
      // Every clip in the same box, sized to the longest one (21 lines, 88
      // columns), so switching tabs never moves the page. The text keeps its
      // size; on a phone it scrolls sideways.
      cols: CAST_COLS,
      rows: CAST_ROWS,
      fit: false,
      terminalFontSize: narrow ? "12px" : "14px",
      theme: "clove",
      terminalFontFamily: "var(--font-mono)",
      poster: still ? "npt:0:6" : undefined,
    });
    for (const b of tabs.querySelectorAll<HTMLButtonElement>("[data-cast]"))
      b.setAttribute("aria-pressed", String(b.dataset.cast === id));
  };

  tabs.hidden = false;
  for (const b of tabs.querySelectorAll<HTMLButtonElement>("[data-cast]"))
    b.addEventListener("click", () => show(b.dataset.cast ?? "new"));
  const io = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    io.disconnect();
    show("new");
  });
  io.observe(frame);
}

/** The header's light/dark switch. It stores an explicit choice; until then
 * the page follows the system. */
function themeSwitch() {
  const root = document.documentElement;
  const dark = window.matchMedia("(prefers-color-scheme: dark)");
  const isDark = () => (root.dataset.theme ? root.dataset.theme === "dark" : dark.matches);
  for (const b of document.querySelectorAll<HTMLButtonElement>("[data-theme-switch]")) {
    b.hidden = false;
    const sync = () => b.setAttribute("aria-pressed", String(isDark()));
    sync();
    dark.addEventListener("change", sync);
    b.addEventListener("click", () => {
      const next = isDark() ? "light" : "dark";
      root.dataset.theme = next;
      try {
        localStorage.setItem("theme", next);
      } catch {}
      sync();
    });
  }
}

export function enhance() {
  themeSwitch();
  videoDialog();
  casts();
  tocSpy();
  copyButtons();
  reveals();
  forkGraph();
  benchTooltips();
}
