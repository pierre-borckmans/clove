export function sceneStarts(jumps: HTMLButtonElement[]) {
  const starts = [0];
  for (const jump of jumps) starts.push(starts[starts.length - 1] + Number(jump.dataset.ms));
  return starts;
}

export function resetScene(map: HTMLElement, showStep: (index: number) => void, index: number) {
  // Seed CSS transitions from the preceding scene even when seeking backwards.
  map.classList.add("intro-reset");
  showStep(Math.max(0, index - 1));
  map.getBoundingClientRect();
  map.classList.remove("intro-reset");
}

export function introTimeline(
  map: HTMLElement,
  jumps: HTMLButtonElement[],
  showStep: (index: number) => void,
  setPaused: (paused: boolean) => void,
) {
  function control<T extends HTMLElement>(selector: string) {
    const element = map.querySelector<T>(selector);
    if (!element) throw new Error(`Missing intro control ${selector}`);
    return element;
  }
  const timeline = control(".story-timeline");
  const speed = control<HTMLSelectElement>(".intro-speed");
  const stamp = control(".story-stamp");
  const starts = sceneStarts(jumps);
  const end = starts[jumps.length];
  let index = 0;
  let animations: Animation[] = [];
  let prepared = false;
  let resume = false;
  let position = 0;
  let hidePreview = 0;

  function applySpeed() {
    for (const animation of animations) animation.playbackRate = Number(speed.value);
  }
  speed.addEventListener("change", applySpeed);

  function enter(i: number) {
    index = i;
    showStep(i);
    animations = map.getAnimations({ subtree: true });
    applySpeed();
    prepared = false;
  }

  function pause(paused: boolean) {
    setPaused(paused);
    for (const animation of animations) {
      if (paused) animation.pause();
      else if (
        Number(animation.currentTime) < Number(animation.effect?.getComputedTiming().endTime)
      )
        animation.play();
    }
    if (!paused) prepared = false;
  }

  function start(paused: boolean) {
    window.clearTimeout(hidePreview);
    stamp.textContent = "";
    timeline.classList.remove("scrubbing", "key-seek");
    resetScene(map, showStep, 0);
    enter(0);
    pause(paused);
  }

  function toggle() {
    pause(!map.classList.contains("intro-paused"));
  }

  function seek(ms: number) {
    position = Math.max(0, Math.min(end - 1, Math.round(ms)));
    const i = starts.findLastIndex((start) => start <= position);
    if (!prepared || i !== index) {
      resetScene(map, showStep, i);
      enter(i);
      pause(true);
      prepared = true;
    }
    for (const animation of animations) animation.currentTime = position - starts[i];
  }

  function preview(ms: number) {
    const tenths = Math.round(ms / 100);
    const seconds = ((tenths % 600) / 10).toFixed(1).padStart(4, "0");
    stamp.textContent = `${Math.floor(tenths / 600)}:${seconds}`;
    timeline.style.setProperty("--cursor", `${(ms / end) * 100}%`);
  }

  function point(event: PointerEvent) {
    const { left, width } = timeline.getBoundingClientRect();
    const ms = end * Math.max(0, Math.min(1, (event.clientX - left) / width));
    preview(ms);
    if (timeline.hasPointerCapture(event.pointerId)) seek(ms);
  }
  timeline.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    resume = !map.classList.contains("intro-paused");
    timeline.setPointerCapture(event.pointerId);
    timeline.classList.add("scrubbing");
    point(event);
  });
  timeline.addEventListener("pointermove", (event) => {
    if (event.isPrimary) point(event);
  });
  timeline.addEventListener("pointerup", (event) => {
    if (timeline.hasPointerCapture(event.pointerId)) point(event);
  });
  timeline.addEventListener("lostpointercapture", () => {
    jumps[index].focus({ preventScroll: true });
    timeline.classList.remove("scrubbing");
    if (resume && position < end - 1) pause(false);
  });

  for (const [i, jump] of jumps.entries()) {
    jump.addEventListener("click", (event) => {
      if (event.detail) return;
      const playing = !map.classList.contains("intro-paused");
      seek(starts[i]);
      if (playing) pause(false);
    });
  }
  timeline.addEventListener("keydown", (event) => {
    if (event.key === " ") {
      event.preventDefault();
      if (!event.repeat) toggle();
      return;
    }
    const clock = jumps[index].querySelector("i")?.getAnimations()[0];
    const now = starts[index] + Number(clock?.currentTime ?? 0);
    const step = event.shiftKey ? 1000 : 100;
    const keys: Record<string, number> = {
      ArrowLeft: now - step,
      ArrowRight: now + step,
      Home: 0,
      End: end,
      PageUp: starts[Math.max(0, index - 1)],
      PageDown: starts[index + 1],
    };
    if (!Object.hasOwn(keys, event.key)) return;
    event.preventDefault();
    seek(keys[event.key]);
    jumps[index].focus({ preventScroll: true });
    preview(position);
    timeline.classList.add("key-seek");
    window.clearTimeout(hidePreview);
    hidePreview = window.setTimeout(() => timeline.classList.remove("key-seek"), 900);
  });
  return { start, enter, toggle, seek, starts };
}
