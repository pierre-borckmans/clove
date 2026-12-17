// Progressive enhancement for the prerendered page: copy buttons and the
// reveal-on-enter animations. Without it, the page shows everything, still.

import { appWelcome, openApp, openLink } from "./appWindow";
import { benchTooltips } from "./bench/tooltip";
import { introDebug } from "./introDebug";
import { introTimeline } from "./introTimeline";
import { leafDemos } from "./leafDemos";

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
    "[data-reveal], .draw, .fill, .clash, .chips, .gauge",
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
    { rootMargin: "0px 0px -12% 0px", threshold: 0.15 },
  );
  for (const el of els) io.observe(el);
}

function navState() {
  const links = document.getElementById("site-links");
  if (links && "popover" in links) {
    const compact = matchMedia("(max-width: 640px)");
    const layout = () => {
      links.popover = compact.matches ? "auto" : null;
    };
    layout();
    compact.addEventListener("change", layout);
  }
  const top = document.querySelector("[data-topnav]");
  if (!top || !("IntersectionObserver" in window)) return;
  new IntersectionObserver(([e]) =>
    document.documentElement.classList.toggle("scrolled", !e.isIntersecting),
  ).observe(top);
}

function tocSpy() {
  const links = [...document.querySelectorAll<HTMLAnchorElement>("[data-toc]")];
  const header = document.querySelector<HTMLElement>(".reference .topline");
  if (!header && !links.length) return;
  const heads = links
    .map((a) => document.getElementById(a.dataset.toc ?? ""))
    .filter((h): h is HTMLElement => !!h);
  const bar = document.querySelector<HTMLElement>(".report-bar");
  const intro = document.querySelector<HTMLElement>(".report .reference-head");
  const nav = document.querySelector<HTMLElement>(".report-nav, .chapter-layout .section-nav");
  const picker = document.createElement("select");
  if (nav) {
    picker.setAttribute("aria-label", nav.getAttribute("aria-label") ?? "Section");
    picker.add(new Option("Jump to…", ""));
    picker.options[0].disabled = true;
    for (const link of links) picker.add(new Option(link.textContent ?? "", link.hash));
    picker.onchange = () => {
      location.hash = picker.value;
    };
    nav.append(picker);
  }
  let queued = false;
  const update = () => {
    queued = false;
    let line = window.innerHeight * 0.3;
    const headerHeight = header?.offsetHeight ?? 0;
    header?.classList.toggle("at-start", window.scrollY <= 0);
    if (bar && intro)
      bar.classList.toggle("at-start", intro.getBoundingClientRect().bottom > headerHeight);
    const offset =
      headerHeight + (bar?.offsetHeight ?? (picker.offsetHeight ? (nav?.offsetHeight ?? 0) : 0));
    line = Math.max(line, offset + 32);
    // The last heading above a line a third of the way down the screen; at the
    // very bottom of the page, the last one.
    let current = heads[0];
    for (const h of heads) if (h.getBoundingClientRect().top <= line) current = h;
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4)
      current = heads[heads.length - 1];
    for (const a of links) {
      const active = a.dataset.toc === current?.id;
      if (active === a.classList.contains("active")) continue;
      a.classList.toggle("active", active);
      if (active) a.setAttribute("aria-current", "location");
      else a.removeAttribute("aria-current");
    }
    if (nav && current) {
      const value = current.getBoundingClientRect().top > line ? "" : `#${current.id}`;
      if (picker.value !== value) picker.value = value;
    }
  };
  window.addEventListener("resize", update);
  bar?.addEventListener("change", update);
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

/** The recorded CLI clips: loads the player the first time the frame comes
 * into view, then swaps clips from the tabs. */
function casts() {
  const frame = document.querySelector<HTMLElement>("[data-casts]");
  const screen = frame?.querySelector<HTMLElement>("[data-cast-screen]");
  const tabs = frame?.querySelector<HTMLElement>("[data-cast-tabs]");
  if (!frame || !screen || !tabs || !("IntersectionObserver" in window)) return;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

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
      fit: "both",
      terminalLineHeight: 1.15,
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

function placeGuideNav() {
  const sidebar = document.querySelector<HTMLElement>(".guide-nav");
  const current = sidebar?.querySelector<HTMLElement>(".guide-desktop [aria-current]");
  if (!sidebar || !current?.offsetHeight) return;
  const key = "clove-guide-scroll";
  try {
    if (document.referrer.startsWith(`${location.origin}/docs/`)) {
      sidebar.scrollTop = Number(sessionStorage.getItem(key));
    }
  } catch {}
  window.addEventListener("pagehide", () => {
    try {
      sessionStorage.setItem(key, String(sidebar.scrollTop));
    } catch {}
  });
  const row = current.getBoundingClientRect();
  const bounds = sidebar.getBoundingClientRect();
  if (row.bottom > bounds.bottom) sidebar.scrollTop += row.bottom - bounds.bottom + 12;
  if (row.top < bounds.top) sidebar.scrollTop -= bounds.top - row.top + 6;
}

function guideSearch() {
  const input = document.querySelector<HTMLInputElement>("[data-guide-search]");
  const results = document.querySelector<HTMLElement>("[data-guide-results]");
  if (!input || !results) return;
  const topics = document.querySelector<HTMLDetailsElement>(".guide-mobile");
  const links = [...results.querySelectorAll("a")];
  const empty = results.querySelector("p");
  const filter = () => {
    const query = input.value.toLowerCase().trim();
    results.hidden = !query;
    let found = false;
    for (const link of links) {
      link.hidden = !link.textContent.toLowerCase().includes(query);
      if (!link.hidden) found = true;
    }
    if (empty) empty.hidden = found;
  };
  if (topics) {
    const dismiss = () => {
      topics.open = false;
      input.value = "";
      filter();
    };
    document.addEventListener("click", (event) => {
      if (
        matchMedia("(max-width: 880px)").matches &&
        event.target instanceof Element &&
        !event.target.closest(".guide-nav") &&
        (topics.open || !results.hidden)
      )
        dismiss();
    });
    input.addEventListener("focus", () => {
      topics.open = false;
    });
    topics.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      dismiss();
      topics.querySelector("summary")?.focus();
    });
  }
  input.hidden = false;
  input.addEventListener("input", filter);
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") results.querySelector<HTMLAnchorElement>("a:not([hidden])")?.click();
  });
  results.addEventListener("click", () => {
    input.value = "";
    filter();
  });
  filter();
}

/**
 * Runs `start` once the page is on screen. Arriving through a view transition
 * (the landing page's "Watch intro"), the new page runs before it is shown and
 * while the old one fades out, so the intro would open part way through.
 */
function startWhenShown(start: () => void) {
  let transition = false;
  let started = false;
  const go = () => {
    if (!started) start();
    started = true;
  };
  addEventListener(
    "pagereveal",
    (event) => {
      const shown = (event as Event & { viewTransition?: ViewTransition | null }).viewTransition;
      if (!shown) return;
      transition = true;
      shown.finished.finally(go);
    },
    { once: true },
  );
  // pagereveal fires before animation frames: no transition by then, start.
  requestAnimationFrame(() => {
    if (!transition) go();
  });
}

function heroIntro(map: HTMLElement, overview: HTMLInputElement) {
  const opening = map.querySelector<HTMLElement>(".opening");
  const pause = map.querySelector<HTMLButtonElement>(".play-intro");
  if (!opening || !pause) return;
  const root = document.documentElement.classList;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const steps = [...opening.querySelectorAll<HTMLElement>("[data-beat]")];
  const jumps = [...opening.querySelectorAll<HTMLButtonElement>("[data-jump]")];
  let index = 0;
  let handoff: Animation | undefined;
  /** In the desktop app's welcome window, the intro ends in the app, not the feature map. */
  const embedded = root.contains("embed");
  function reveal() {
    const graph = map.querySelector<SVGSVGElement>(".git-graph");
    const start = graph?.getBoundingClientRect();
    root.remove("cold-start");
    if (!reduced.matches && graph && start) {
      map.classList.add("from-git");
      const end = graph.getBoundingClientRect();
      const dx = start.x - end.x + (start.width - end.width) / 2;
      const dy = start.y - end.y + (start.height - end.height) / 2;
      handoff = graph.animate(
        [
          { transform: `translate(${dx}px, ${dy}px) scale(${start.width / end.width})` },
          { transform: "none" },
        ],
        { duration: 600, easing: "cubic-bezier(.44,0,.2,1)" },
      );
    }
  }
  function complete() {
    if (opening?.contains(document.activeElement)) overview.focus({ preventScroll: true });
  }
  function showClove() {
    if (!root.contains("cold-start")) return;
    reveal();
    complete();
  }
  function showStep(i: number) {
    index = i;
    map.dataset.scene = steps[i].dataset.beat;
    map.style.setProperty("--beat-time", `${jumps[i].dataset.ms}ms`);
    steps.forEach((s, n) => {
      s.hidden = n !== i;
      if (n === i) jumps[n].setAttribute("aria-current", "step");
      else jumps[n].removeAttribute("aria-current");
    });
  }
  function setPaused(paused: boolean) {
    map.classList.toggle("intro-paused", paused);
    pause?.setAttribute("aria-label", paused ? "Play intro" : "Pause intro");
  }
  const play = () => {
    handoff?.cancel();
    map.classList.remove("from-git");
    root.add("cold-start");
    player.start(reduced.matches);
    (reduced.matches ? jumps[0] : pause).focus({ preventScroll: true });
  };
  if (import.meta.env.DEV && !reduced.matches && new URLSearchParams(location.search).has("t")) {
    const finish = introDebug(map, showStep, reveal, setPaused, complete);
    reduced.addEventListener("change", finish);
    return finish;
  }
  const player = introTimeline(map, jumps, showStep, setPaused);
  map.classList.add("intro-ready");
  /** "Watch the intro" in the app: the intro's "Meet clove" scene, bloomed and
   * still, then the intro from the start. */
  function titleCard() {
    const meet = steps.findIndex((s) => s.dataset.beat === "meet");
    player.seek(player.starts[meet + 1] - 1);
    startWhenShown(() =>
      setTimeout(() => {
        map.classList.add("title-card-out");
        setTimeout(() => {
          root.remove("title-card");
          map.classList.remove("title-card-out");
          play();
        }, 600);
      }, 2500),
    );
  }
  if (root.contains("cold-start")) {
    const url = new URL(location.href);
    url.searchParams.delete("intro");
    history.replaceState(history.state, "", url);
    if (root.contains("title-card")) titleCard();
    else startWhenShown(play);
  }
  opening.addEventListener("animationend", (event) => {
    if (
      event.animationName === "story-progress" &&
      root.contains("cold-start") &&
      jumps[index].contains(event.target as Node)
    ) {
      if (index + 1 < steps.length) player.enter(index + 1);
      else if (embedded) openApp();
      else showClove();
    }
  });
  pause.addEventListener("click", player.toggle);
  if (embedded) {
    const skip = opening.querySelector(".skip-intro");
    skip?.addEventListener("click", openApp);
    // The app is already Clove: there's nothing to skip to but the intro's end.
    const skipLabel = skip?.querySelector(".skip-label");
    if (skipLabel) skipLabel.textContent = "Skip intro";
    addEventListener("keydown", (event) => {
      if (event.key === "Escape") openApp();
    });
    opening.addEventListener("click", (event) => {
      const link = (event.target as Element).closest<HTMLAnchorElement>("a[href]");
      if (!link) return;
      event.preventDefault();
      openLink(link.getAttribute("href") ?? "");
    });
    return;
  }
  opening.querySelector(".skip-intro")?.addEventListener("click", showClove);
  map.querySelector(".replay-intro")?.addEventListener("click", () => {
    play();
    map.scrollIntoView({ block: "nearest", behavior: reduced.matches ? "instant" : "smooth" });
  });
  reduced.addEventListener("change", showClove);
  return showClove;
}

function featureLeaves() {
  const map = document.querySelector<HTMLElement>(".botanical");
  const overview = map?.querySelector<HTMLInputElement>("#overview");
  if (!map || !overview) return;
  const showClove = heroIntro(map, overview);
  const showDemo = leafDemos(map);
  function openLinkedLeaf() {
    const linked = document.getElementById(location.hash.slice(1));
    if (linked instanceof HTMLInputElement && linked.name === "feature" && map?.contains(linked)) {
      showClove?.();
      linked.checked = true;
    }
    showDemo();
  }
  openLinkedLeaf();
  window.addEventListener("hashchange", openLinkedLeaf);

  document.addEventListener("click", (event) => {
    if (event.defaultPrevented || !(event.target instanceof Element)) return;
    if (
      event.target.closest(
        "a, button, input, label, select, textarea, summary, dialog, [role=button], [contenteditable], [data-cast-screen], [data-demo], .story-controls",
      )
    )
      return;
    if (window.getSelection()?.isCollapsed === false) return;
    showClove?.();
    if (overview.checked) return;
    // Reset without triggering the change handler's scroll when reading further down.
    overview.checked = true;
    showDemo();
  });

  map.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    showClove?.();
    const back =
      map
        .querySelector<HTMLInputElement>(".topic-choice:checked")
        ?.closest(".leaf-group")
        ?.querySelector<HTMLInputElement>("input") ?? overview;
    back.click();
    back.focus({ preventScroll: true });
  });
  map.addEventListener("change", (event) => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement) || input.name !== "feature") return;
    showDemo();
    const detail = document.getElementById(input.getAttribute("aria-controls") ?? "");
    if (
      detail &&
      (detail.getBoundingClientRect().top < 0 ||
        detail.getBoundingClientRect().bottom > window.innerHeight)
    ) {
      detail.scrollIntoView({
        block: "nearest",
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      });
    }
  });
}

function releaseBranches() {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  for (const leaf of document.querySelectorAll<HTMLButtonElement>(".release-toggle")) {
    const details = document.getElementById(leaf.getAttribute("aria-controls") ?? "");
    const summary = details?.querySelector("summary");
    const list = details?.querySelector("ul");
    if (!(details instanceof HTMLDetailsElement) || !summary || !list) continue;
    const reach = 280;
    const step = Math.min(105, 540 / Math.max(1, list.children.length - 1));
    details.closest("article")?.style.setProperty("--reach", `${reach}ms`);
    list.style.setProperty("--step", `${step}ms`);
    list.querySelectorAll("li").forEach((row, i) => {
      row.style.setProperty("--sprout", `${reach + i * step}ms`);
    });
    let motion: Animation | undefined;
    leaf.hidden = false;
    leaf.onclick = () => summary.click();
    details.ontoggle = () =>
      leaf.setAttribute(
        "aria-expanded",
        String(details.open && !details.hasAttribute("data-closing")),
      );
    summary.onclick = (event) => {
      event.preventDefault();
      const opening = !details.open || details.hasAttribute("data-closing");
      const fresh = !details.open;
      const from = fresh ? 0 : list.getBoundingClientRect().height;
      const opacity = fresh ? "1" : getComputedStyle(list).opacity;
      if (motion) {
        motion.onfinish = null;
        motion.cancel();
        motion = undefined;
      }
      leaf.setAttribute("aria-expanded", String(opening));
      if (reduced.matches) {
        details.open = opening;
        details.removeAttribute("data-closing");
        return;
      }
      details.open = true;
      details.toggleAttribute("data-closing", !opening);
      const height = list.scrollHeight;
      motion = list.animate(
        [
          { height: `${from}px`, opacity },
          { height: opening ? `${height}px` : "0px", opacity: opening ? 1 : 0 },
        ],
        {
          delay: fresh ? reach - 35 : 0,
          duration: fresh ? 330 + (list.children.length - 1) * step : 235,
          fill: "backwards",
          easing: "cubic-bezier(.22,.7,.25,1)",
        },
      );
      motion.onfinish = () => {
        details.open = opening;
        details.removeAttribute("data-closing");
        motion = undefined;
      };
    };
  }
}

export function enhance() {
  releaseBranches();
  featureLeaves();
  guideSearch();
  placeGuideNav();
  videoDialog();
  casts();
  tocSpy();
  copyButtons();
  reveals();
  navState();
  benchTooltips();
  appWelcome();
}
