const keySymbols: Record<string, string> = {
  Enter: "↵",
  Escape: "⎋",
  Tab: "⇥",
  Space: "␣",
  Backspace: "⌫",
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→",
};

function clock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}

function timeline(figure: HTMLElement, play: HTMLButtonElement) {
  function control<T extends HTMLElement>(selector: string) {
    const element = figure.querySelector<T>(selector);
    if (!element) throw new Error(`Missing recording control ${selector}`);
    return element;
  }
  const slider = control<HTMLInputElement>(".demo-strip input");
  const elapsed = control("[data-time]");
  const total = control("[data-duration]");
  const ticks = control(".demo-ticks");
  let frame = 0;
  let duration = 0;
  let position = () => 0;
  slider.disabled = true;
  total.textContent = "0:00";
  ticks.replaceChildren();

  function render(time: number) {
    slider.valueAsNumber = time;
    slider.style.setProperty("--played", duration ? `${(100 * time) / duration}%` : "0%");
    const label = clock(time);
    if (elapsed.textContent !== label) elapsed.textContent = label;
  }
  render(0);
  function update() {
    render(position() ?? 0);
    if (play.dataset.playing === "true") frame = requestAnimationFrame(update);
  }
  function sync() {
    cancelAnimationFrame(frame);
    if (duration && play.dataset.playing === "true") update();
  }
  function bind(seconds: number, read: () => number, seek: (time: number) => void) {
    duration = seconds;
    position = read;
    slider.max = String(seconds);
    slider.disabled = false;
    total.textContent = clock(Math.ceil(seconds));
    slider.oninput = () => {
      const time = slider.valueAsNumber;
      if (play.dataset.playing === "true") play.click();
      render(time);
      seek(time);
    };
    slider.onkeydown = (event) => {
      if (event.key === " ") {
        event.preventDefault();
        if (!event.repeat) play.click();
      } else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        slider.valueAsNumber += (event.key === "ArrowLeft" ? -1 : 1) * (event.shiftKey ? 1 : 0.1);
        slider.dispatchEvent(new Event("input"));
      }
    };
    sync();
  }
  function mark(times: number[]) {
    ticks.replaceChildren(
      ...times.slice(1).map((time) => {
        const tick = document.createElement("i");
        tick.style.left = `${(100 * time) / duration}%`;
        return tick;
      }),
    );
  }
  function close() {
    cancelAnimationFrame(frame);
    slider.oninput = slider.onkeydown = null;
  }
  return { bind, mark, sync, close };
}

function annotate(caption: HTMLElement, label: string) {
  const parts = label.split("`");
  caption.replaceChildren(
    ...parts.map((part, i) => {
      if (i % 2 === 0) return part;
      const key = document.createElement("kbd");
      key.textContent = keySymbols[part] ?? part;
      if (keySymbols[part]) key.setAttribute("aria-label", part);
      return key;
    }),
  );
}

export function leafDemos(map: HTMLElement) {
  let preferred = "app";
  try {
    const saved = localStorage.getItem("clove-surface");
    if (saved === "cli" || saved === "tui") preferred = saved;
  } catch {}

  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let wantsPlayback = !reduced.matches;
  reduced.addEventListener("change", () => {
    if (!reduced.matches) return;
    map
      .querySelector<HTMLButtonElement>(
        'input:checked + .specimen + .leaf-detail [data-play][data-playing="true"]',
      )
      ?.click();
    wantsPlayback = false;
  });
  let dispose: (() => void) | undefined;
  let revision = 0;

  async function show(figure?: HTMLElement | null) {
    const current = ++revision;
    dispose?.();
    dispose = undefined;
    if (!figure) return;
    const surface = figure.querySelector(`[data-view="${preferred}"]`) ? preferred : "app";
    figure.dataset.surface = surface;
    for (const button of figure.querySelectorAll<HTMLButtonElement>("[data-view]")) {
      button.setAttribute("aria-pressed", String(button.dataset.view === surface));
    }
    const play = figure.querySelector<HTMLButtonElement>("[data-play]");
    const screen = figure.querySelector<HTMLElement>("[data-terminal]");
    const caption = figure.querySelector<HTMLElement>("[data-cue]");
    if (!screen || !play || !caption) return;
    const base = `/demos/${figure.dataset.demo}`;
    const strip = timeline(figure, play);
    play.onclick = null;
    screen.parentElement?.scrollTo(0, 0);
    play.hidden = false;
    caption.replaceChildren();
    play.disabled = true;
    const playing = (active: boolean) => {
      if (current !== revision) return;
      wantsPlayback = active;
      if (play.dataset.playing === String(active)) return;
      play.title = active ? "Pause recording" : "Play recording";
      play.setAttribute("aria-label", play.title);
      play.dataset.playing = String(active);
      strip.sync();
    };
    playing(wantsPlayback);
    if (surface === "app") {
      const video = document.createElement("video");
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.preload = "metadata";
      let showingPoster = !wantsPlayback;
      if (showingPoster) {
        const image = figure.querySelector("img");
        if (image) {
          image.loading = "eager";
          caption.textContent = image.alt;
        }
        video.poster = `${base}.png`;
      }
      video.src = `${base}.mp4`;
      const cues = document.createElement("track");
      cues.kind = "metadata";
      cues.src = `${base}.vtt`;
      video.append(cues);
      screen.before(video);
      cues.track.mode = "hidden";
      const markSteps = () => {
        if (video.duration && cues.track.cues)
          strip.mark(Array.from(cues.track.cues, (cue) => cue.startTime));
      };
      cues.onload = markSteps;
      video.onloadedmetadata = () => {
        strip.bind(
          video.duration,
          () => video.currentTime,
          (time) => {
            video.currentTime = time;
          },
        );
        markSteps();
      };
      const showCue = () => {
        if (showingPoster || current !== revision) return;
        const cue = cues.track.activeCues?.[0] as VTTCue | undefined;
        if (cue) annotate(caption, cue.text);
      };
      cues.track.oncuechange = showCue;
      video.onplaying = video.onseeked = () => {
        if (!showingPoster) return;
        showingPoster = false;
        caption.replaceChildren();
        showCue();
      };
      video.onplay = () => playing(true);
      video.onpause = () => playing(false);
      video.onerror = () => {
        video.remove();
        play.hidden = true;
      };
      const start = () => video.play().catch(() => playing(false));
      play.disabled = false;
      play.onclick = () => {
        playing(!wantsPlayback);
        if (wantsPlayback) start();
        else video.pause();
      };
      if (wantsPlayback) start();
      dispose = () => {
        strip.close();
        video.onloadedmetadata = null;
        cues.onload = null;
        cues.track.oncuechange = null;
        video.onerror = null;
        video.pause();
        video.remove();
        video.removeAttribute("src");
        video.load();
      };
      return;
    }
    try {
      const [{ create }, , response] = await Promise.all([
        import("asciinema-player"),
        import("asciinema-player/dist/bundle/asciinema-player.css"),
        fetch(`${base}-${surface}.cast`),
      ]);
      if (!response.ok) throw new Error();
      const data = await response.text();
      if (current !== revision) return;
      const lines = data.trimEnd().split("\n");
      const last = JSON.parse(lines.at(-1) ?? "[]")[0];
      const markers = lines
        .slice(1)
        .map((line) => JSON.parse(line) as [number, string, string])
        .filter(([, type]) => type === "m");
      const cast = create({ data }, screen, {
        controls: false,
        autoPlay: wantsPlayback,
        loop: true,
        fit: "both",
        cursorMode: "hidden",
        terminalFontFamily: "Menlo, Consolas, monospace",
        terminalLineHeight: surface === "tui" ? 1.125 : 1.4,
        terminalFontSize: "16px",
        theme: "clove",
        preload: true,
      });
      let poster = !wantsPlayback;
      if (poster) void cast.seek(last - 0.1);
      const keys = document.createElement("div");
      keys.className = "demo-keys";
      if (surface === "tui") screen.append(keys);
      dispose = () => {
        strip.close();
        cast.dispose();
        screen.replaceChildren();
      };
      let previous: string | undefined;
      const showCue = (label: string) => {
        if (current !== revision || previous === label) return;
        previous = label;
        annotate(caption, label);
        keys.replaceChildren(
          ...Array.from(caption.querySelectorAll("kbd"), (key) => key.cloneNode(true)),
        );
      };
      cast.addEventListener("marker", ({ label }) => showCue(label));
      strip.bind(
        last,
        () => cast.getCurrentTime(),
        (time) => {
          poster = false;
          void cast.seek(Math.min(time, last - 0.001));
          showCue(markers.findLast(([start]) => start <= time)?.[2] ?? markers[0]?.[2] ?? "");
        },
      );
      strip.mark(markers.map(([time]) => time));
      cast.addEventListener("play", () => playing(true));
      cast.addEventListener("pause", () => playing(false));
      play.disabled = false;
      play.onclick = () => {
        playing(!wantsPlayback);
        if (poster) {
          poster = false;
          void cast.seek(0);
        }
        if (wantsPlayback) cast.play();
        else cast.pause();
      };
    } catch {
      if (current === revision) screen.textContent = "Recording unavailable. Try the app view.";
    }
  }

  for (const figure of map.querySelectorAll<HTMLElement>("[data-demo]")) {
    const toolbar = figure.querySelector<HTMLElement>(".demo-toolbar");
    const expand = figure.querySelector<HTMLButtonElement>("[data-expand]");
    if (!toolbar || !expand) continue;
    toolbar.hidden = false;
    for (const button of toolbar.querySelectorAll<HTMLButtonElement>("[data-view]")) {
      button.addEventListener("click", () => {
        if (button.dataset.view === figure.dataset.surface) return;
        preferred = button.dataset.view ?? "app";
        try {
          localStorage.setItem("clove-surface", preferred);
        } catch {}
        show(figure);
      });
    }
    expand.addEventListener("click", () => {
      const opened = figure.closest("dialog");
      if (opened) return opened.close();
      const dialog = document.createElement("dialog");
      dialog.className = "demo-dialog";
      dialog.setAttribute("aria-label", "Feature example");
      dialog.addEventListener("keydown", (event) => event.stopPropagation());
      dialog.addEventListener("click", (event) => {
        if (event.target === dialog) dialog.close();
      });
      const viewport = figure.querySelector<HTMLElement>(".demo-window");
      const zoom = document.createElement("button");
      zoom.type = "button";
      zoom.className = "demo-zoom";
      zoom.textContent = "2×";
      zoom.setAttribute("aria-label", "Double recording size");
      zoom.setAttribute("aria-pressed", "false");
      zoom.onclick = () => {
        const enlarged = zoom.getAttribute("aria-pressed") !== "true";
        zoom.setAttribute("aria-pressed", String(enlarged));
        if (viewport) viewport.scrollLeft = (viewport.scrollWidth - viewport.clientWidth) / 2;
      };
      toolbar.insertBefore(zoom, expand);
      dialog.addEventListener("close", () => {
        zoom.remove();
        dialog.replaceWith(figure);
        expand.title = "Enlarge example";
        expand.setAttribute("aria-label", expand.title);
        expand.focus({ preventScroll: true });
      });
      figure.replaceWith(dialog);
      dialog.append(figure);
      expand.title = "Close example";
      expand.setAttribute("aria-label", expand.title);
      dialog.showModal();
      expand.focus();
    });
  }
  return () => show(map.querySelector("input:checked + .specimen + .leaf-detail [data-demo]"));
}
