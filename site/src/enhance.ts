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

/** The recorded CLI clips: tabs pick a clip's resting screen; play loads
 * asciinema-player (once) and runs that clip, keeping the text in place until
 * the player is actually playing, so the frame never goes blank. */
function casts() {
  const frame = document.querySelector<HTMLElement>("[data-casts]");
  const tabs = frame?.querySelector<HTMLElement>("[data-cast-tabs]");
  const host = frame?.querySelector<HTMLElement>("[data-cast-player]");
  const play = frame?.querySelector<HTMLButtonElement>("[data-cast-play]");
  if (!frame || !tabs || !host || !play) return;
  const narrow = window.matchMedia("(max-width: 640px)").matches;
  const stills = [...frame.querySelectorAll<HTMLElement>("[data-still]")];
  const buttons = [...tabs.querySelectorAll<HTMLButtonElement>("[data-cast]")];

  type Player = { dispose(): void; addEventListener(name: string, cb: () => void): void };
  let lib: Promise<typeof import("asciinema-player")> | undefined;
  let player: Player | undefined;
  let current = "new";

  const rest = (id: string) => {
    current = id;
    player?.dispose();
    player = undefined;
    host.replaceChildren();
    host.hidden = true;
    for (const s of stills) s.hidden = s.dataset.still !== id;
    for (const b of buttons) b.setAttribute("aria-pressed", String(b.dataset.cast === id));
  };

  const run = async () => {
    const id = current;
    lib ??= Promise.all([
      import("asciinema-player"),
      import("asciinema-player/dist/bundle/asciinema-player.css"),
    ]).then(([m]) => m);
    const { create } = await lib;
    if (id !== current) return;
    player?.dispose();
    host.replaceChildren();
    const p = create(`/casts/${id}.cast`, host, {
      autoPlay: true,
      loop: false,
      idleTimeLimit: 2,
      cols: CAST_COLS,
      rows: CAST_ROWS,
      fit: false,
      terminalFontSize: narrow ? "12px" : "14px",
      theme: "clove",
      terminalFontFamily: "var(--font-mono)",
    }) as Player;
    player = p;
    p.addEventListener("playing", () => {
      if (player !== p) return;
      host.hidden = false;
      for (const s of stills) s.hidden = true;
    });
  };

  tabs.hidden = false;
  for (const b of buttons) b.addEventListener("click", () => rest(b.dataset.cast ?? "new"));
  play.addEventListener("click", run);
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
