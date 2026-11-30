// The hero graph, live: lanes isolate on hover, focus or tap, and the
// recorded fork run replays on load and on demand. Without JS the
// prerendered final graph stays as it is.

export function forkGraph() {
  const fork = document.querySelector<HTMLElement>("[data-fork]");
  if (!fork) return;
  const lanes = [...fork.querySelectorAll<HTMLButtonElement>("[data-lane-btn]")];
  const paths = [...fork.querySelectorAll<SVGPathElement>("path[data-lane]")];
  let pinned: string | null = null;
  let pointer = "mouse";

  const show = (id: string | null) => {
    if (id) fork.dataset.sel = id;
    else delete fork.dataset.sel;
    for (const b of lanes) {
      b.classList.toggle("on", b.dataset.laneBtn === id);
      b.setAttribute("aria-pressed", String(b.dataset.laneBtn === pinned));
    }
    for (const p of paths) p.classList.toggle("on", p.dataset.lane === id);
  };

  for (const b of lanes) {
    const id = b.dataset.laneBtn ?? "";
    b.addEventListener("pointerenter", (e) => {
      if (e.pointerType === "mouse" && !pinned) show(id);
    });
    b.addEventListener("pointerleave", (e) => {
      if (e.pointerType === "mouse" && !pinned) show(null);
    });
    b.addEventListener("focus", () => {
      if (!pinned) show(id);
    });
    b.addEventListener("blur", () => {
      if (!pinned) show(null);
    });
    b.addEventListener("pointerdown", (e) => {
      pointer = e.pointerType;
    });
    b.addEventListener("click", (e) => {
      pinned = pinned === id ? null : id;
      // Unpinned from the keyboard, the lane keeps focus and stays shown; with
      // a mouse it stays shown while hovered; a second tap clears it.
      const keep = e.detail === 0 || (pointer === "mouse" && b.matches(":hover"));
      show(pinned ?? (keep ? id : null));
    });
  }
  fork.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !pinned) return;
    pinned = null;
    show(null);
  });

  // The replay: same lines, same times, every time.
  const clock = fork.querySelector<HTMLElement>("[data-clock]");
  const replay = fork.querySelector<HTMLButtonElement>("[data-replay]");
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let frame = 0;
  const play = () => {
    fork.classList.remove("play");
    void fork.offsetWidth;
    fork.classList.add("play");
    if (!clock || still) return;
    cancelAnimationFrame(frame);
    const t0 = performance.now();
    const tick = (now: number) => {
      const t = Math.min((now - t0) / 1000, 1);
      clock.textContent = `${t.toFixed(t < 1 ? 2 : 1)}s`;
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  };
  if (replay && !still) {
    replay.hidden = false;
    replay.addEventListener("click", play);
  }
  requestAnimationFrame(play);
}
