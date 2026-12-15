export function introDebug(
  map: HTMLElement,
  showStep: (index: number) => void,
  reveal: () => void,
  setPaused: (paused: boolean) => void,
  complete: () => void,
) {
  const root = document.documentElement.classList;
  function control<T extends Element>(selector: string) {
    const node = map.querySelector<T>(selector);
    if (!node) throw new Error(`Missing intro control ${selector}`);
    return node;
  }
  const graph = control<SVGSVGElement>(".git-graph");
  const slider = control<HTMLInputElement>(".intro-scrub");
  const time = control<HTMLInputElement>(".intro-time");
  const jumps = [...map.querySelectorAll<HTMLButtonElement>("[data-jump]")];
  const starts = [0];
  for (const jump of jumps) starts.push(starts[starts.length - 1] + Number(jump.dataset.ms));
  const end = starts[starts.length - 1] + 1400;
  slider.max = String(end);
  control(".intro-duration").textContent = `/ ${(end / 1000).toFixed(3)}s`;
  for (const [i, jump] of jumps.entries()) {
    jump.style.left = `${(100 * starts[i]) / end}%`;
    jump.title = `${starts[i] / 1000}s · ${jump.getAttribute("aria-label")}`;
  }
  let scene = -1;
  let position = 0;
  let frame = 0;
  let animations: Animation[] = [];
  const stars = map.parentElement?.getAnimations() ?? [];
  let pending = 0;
  function timestamp(value?: number) {
    window.clearTimeout(pending);
    const url = new URL(location.href);
    if (value === undefined) url.searchParams.delete("t");
    else url.searchParams.set("t", (value / 1000).toFixed(3));
    history.replaceState(history.state, "", url);
  }

  function prepare(i: number) {
    // CSS transitions need the same starting style even when seeking backwards.
    for (const animation of animations) animation.cancel();
    root.add("cold-start");
    map.classList.remove("from-git");
    map.classList.add("intro-reset");
    showStep(Math.max(0, i - 1));
    graph.getBoundingClientRect();
    map.classList.remove("intro-reset");
    if (i === jumps.length) reveal();
    else showStep(i);
    animations = map.getAnimations({ subtree: true });
    for (const animation of animations) animation.pause();
    scene = i;
  }

  function render(ms: number) {
    position = Math.max(0, Math.min(end, Math.round(ms)));
    const i = starts.findLastIndex((start) => start <= position);
    if (i !== scene) prepare(i);
    for (const animation of animations) {
      animation.currentTime = position - starts[i];
    }
    for (const star of stars) star.currentTime = position;
    slider.value = String(position);
    slider.style.setProperty("--played", `${(100 * position) / end}%`);
    if (document.activeElement !== time) time.value = (position / 1000).toFixed(3);
  }

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    setPaused(true);
  }
  function finish() {
    if (scene < 0) return;
    stop();
    timestamp();
    map.classList.remove("editing-intro");
    for (const animation of [...stars, ...animations]) {
      if (Number(animation.currentTime) < Number(animation.effect?.getComputedTiming().endTime))
        animation.play();
    }
    if (scene < jumps.length) reveal();
    scene = -1;
    complete();
  }
  function play() {
    if (position === end) render(0);
    timestamp();
    setPaused(false);
    const origin = performance.now() - position;
    function tick(now: number) {
      render(now - origin);
      if (position === end) finish();
      else frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
  }
  function seek(ms: number) {
    stop();
    render(ms);
    pending = window.setTimeout(() => timestamp(position), 100);
  }
  function start(at?: number) {
    stop();
    scene = -1;
    map.classList.add("editing-intro");
    for (const star of stars) star.pause();
    if (at !== undefined) seek(at);
    else {
      render(0);
      play();
    }
  }
  function toggle() {
    if (frame) seek(position);
    else play();
  }
  function drag(event: PointerEvent) {
    const rect = slider.getBoundingClientRect();
    const thumb = 14;
    seek((end * (event.clientX - rect.left - thumb / 2)) / (rect.width - thumb));
  }
  slider.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    slider.focus({ preventScroll: true });
    slider.setPointerCapture(event.pointerId);
    drag(event);
  });
  slider.addEventListener("pointermove", (event) => {
    if (slider.hasPointerCapture(event.pointerId)) drag(event);
  });
  slider.addEventListener("pointerup", (event) => {
    if (!slider.hasPointerCapture(event.pointerId)) return;
    drag(event);
    timestamp(position);
  });
  slider.addEventListener("input", () => seek(slider.valueAsNumber));
  time.addEventListener("focus", () => {
    seek(position);
    time.select();
  });
  time.addEventListener("keydown", (event) => {
    if (event.key === "Enter") slider.focus({ preventScroll: true });
  });
  time.addEventListener("blur", () => {
    if (scene < 0) return;
    const value = Number.parseFloat(time.value.replace(",", "."));
    seek(Number.isFinite(value) ? value * 1000 : position);
    timestamp(position);
  });
  document.addEventListener("keydown", (event) => {
    if (
      scene < 0 ||
      event.altKey ||
      event.metaKey ||
      event.ctrlKey ||
      event.target === time ||
      event.defaultPrevented
    )
      return;
    if (
      event.target instanceof Element &&
      event.target.closest("a, button, input, textarea, [contenteditable]") &&
      !event.target.closest(".story-controls")
    )
      return;
    const key = event.key;
    if (key === " " || event.code === "Space") {
      event.preventDefault();
      if (!event.repeat) toggle();
      return;
    }
    const previous = starts[Math.max(0, scene - 1)];
    const next = starts[scene + 1] ?? end;
    const jumpsByKey: Record<string, number> = {
      Home: 0,
      End: end,
      ArrowUp: previous,
      ArrowDown: next,
      PageUp: previous,
      PageDown: next,
    };
    if (Object.hasOwn(jumpsByKey, key)) {
      event.preventDefault();
      seek(jumpsByKey[key]);
    } else if (key === "ArrowLeft" || key === "ArrowRight") {
      event.preventDefault();
      const direction = key === "ArrowLeft" ? -1 : 1;
      seek(
        event.shiftKey
          ? position + direction * 100
          : ((Math.round((position * 60) / 1000) + direction) * 1000) / 60,
      );
    }
  });
  for (const [i, jump] of jumps.entries()) jump.addEventListener("click", () => seek(starts[i]));
  map.querySelector(".play-intro")?.addEventListener("click", toggle);
  map.querySelector(".skip-intro")?.addEventListener("click", finish);
  map.querySelector(".replay-intro")?.addEventListener("click", () => {
    start();
    map.closest(".sky")?.scrollIntoView();
  });
  const requested = new URL(location.href).searchParams.get("t");
  if (requested !== null && Number.isFinite(Number(requested))) start(Number(requested) * 1000);
  else if (root.contains("cold-start")) start();
  return finish;
}
