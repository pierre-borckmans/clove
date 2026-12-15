// Visual effects: full, or reduced where the webview paints on the CPU
// (WebKitGTK without its GPU path), where blurs and big soft shadows cost
// every frame. Settings picks Auto, Full or Reduced; Auto asks the backend how
// the webview renders and, when it can't tell, times a few frames.

import { useSyncExternalStore } from "react";
import { invoke, isTauri } from "./bridge";
import { isMac } from "./platform";
import { getPrefs, type Prefs, subscribePrefs } from "./prefs";
import type { RenderInfo } from "./types";

export type EffectsPref = Prefs["effects"];
export type Effects = "full" | "reduced";
/** The frame probe's verdict; null when it hasn't run or couldn't tell. */
export type FrameVerdict = "slow" | "ok" | null;

/** Frames slower than this, at the median, mean the probe's blur doesn't keep up. */
export const SLOW_FRAME_MS = 25;
const PROBE_MS = 500;
const MIN_FRAMES = 6;

/** What Auto picks: Reduced when WebKit paints on the CPU, or when it can't say and frames are slow. */
export function decideEffects(pref: EffectsPref, info: RenderInfo | null, probe: FrameVerdict): Effects {
  if (pref !== "auto") return pref;
  if (info?.gpu === "software") return "reduced";
  if (info?.gpu === "unknown" && probe === "slow") return "reduced";
  return "full";
}

/** Whether Auto still needs the frame probe to decide. */
export function needsProbe(pref: EffectsPref, info: RenderInfo | null, probe: FrameVerdict): boolean {
  return pref === "auto" && info?.gpu === "unknown" && probe === null;
}

/**
 * Judges frame timestamps (ms) taken over the probe: slow when the median gap
 * is over SLOW_FRAME_MS, or when too few frames came at all.
 */
export function judgeFrames(stamps: number[], elapsed: number): FrameVerdict {
  if (stamps.length < MIN_FRAMES + 1) return elapsed >= PROBE_MS ? "slow" : null;
  const gaps = stamps
    .slice(1)
    .map((t, i) => t - stamps[i])
    .sort((a, b) => a - b);
  return gaps[Math.floor(gaps.length / 2)] > SLOW_FRAME_MS ? "slow" : "ok";
}

export type EffectsState = {
  pref: EffectsPref;
  effects: Effects;
  info: RenderInfo | null;
  probe: FrameVerdict;
};

const PROBE_KEY = "clove.effects.probe";
const LAST_KEY = "clove.effects.last";

let info: RenderInfo | null = null;
let probe: FrameVerdict = readProbe();
let state: EffectsState = compute();
const subs = new Set<() => void>();

function readProbe(): FrameVerdict {
  try {
    const v = localStorage.getItem(PROBE_KEY);
    return v === "slow" || v === "ok" ? v : null;
  } catch {
    return null;
  }
}

function compute(): EffectsState {
  const pref = getPrefs().effects;
  // Until it can decide, Auto keeps what it picked last time: no flash of blur.
  let effects = decideEffects(pref, info, probe);
  if (pref === "auto" && (!info || needsProbe(pref, info, probe))) {
    try {
      if (localStorage.getItem(LAST_KEY) === "reduced") effects = "reduced";
    } catch {}
  }
  return { pref, effects, info, probe };
}

function apply() {
  state = compute();
  document.documentElement.dataset.effects = state.effects;
  if (info && state.pref === "auto") {
    try {
      localStorage.setItem(LAST_KEY, state.effects);
    } catch {}
  }
  for (const s of subs) s();
  if (needsProbe(state.pref, info, probe) && !probing && document.documentElement.dataset.window !== "popover") {
    probing = true;
    void whenVisible()
      .then(() => new Promise((r) => setTimeout(r, 1200)))
      .then(probeFrames)
      .then((v) => {
        probing = false;
        if (!v) return;
        probe = v;
        try {
          localStorage.setItem(PROBE_KEY, v);
        } catch {}
        apply();
      });
  }
}
let probing = false;

function whenVisible(): Promise<void> {
  if (document.visibilityState === "visible") return Promise.resolve();
  return new Promise((resolve) => {
    const on = () => {
      if (document.visibilityState !== "visible") return;
      document.removeEventListener("visibilitychange", on);
      resolve();
    };
    document.addEventListener("visibilitychange", on);
  });
}

/**
 * Times frames for PROBE_MS with a blurred panel moving a pixel each frame,
 * nearly transparent, so every frame repaints a blur as the app's own would.
 */
function probeFrames(): Promise<FrameVerdict> {
  return new Promise((resolve) => {
    const el = document.createElement("div");
    el.setAttribute("aria-hidden", "true");
    el.dataset.effectsProbe = "";
    el.style.cssText =
      "position:fixed;right:0;bottom:0;width:480px;height:320px;pointer-events:none;z-index:2147483647;" +
      "opacity:0.02;background:rgb(128 128 128/0.3);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px)";
    document.body.append(el);
    const stamps: number[] = [];
    const t0 = performance.now();
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      el.remove();
      resolve(document.visibilityState === "visible" ? judgeFrames(stamps, performance.now() - t0) : null);
    };
    const tick = (t: number) => {
      if (done) return;
      stamps.push(t);
      el.style.transform = `translateX(${-(stamps.length % 2)}px)`;
      if (t - t0 < PROBE_MS) requestAnimationFrame(tick);
      else finish();
    };
    requestAnimationFrame(tick);
    // A frame that never comes is an answer too.
    setTimeout(finish, PROBE_MS * 3);
  });
}

// Linux (WebKitGTK 2.50, 2.52) crashes on a view transition when it can't
// composite on the GPU (#124): they stay off until WebKit itself reports its
// DMA-BUF renderer in use.
const viewTransition = typeof Document === "undefined" ? undefined : Document.prototype.startViewTransition;

/** Applies the effects now and on every change; on Linux, asks the backend how WebKit renders. */
export function setupEffects() {
  if (isTauri && !isMac) delete (Document.prototype as { startViewTransition?: unknown }).startViewTransition;
  // Frames are timed afresh each launch; the popover takes the main window's verdict.
  if (document.documentElement.dataset.window !== "popover") {
    probe = null;
    try {
      localStorage.removeItem(PROBE_KEY);
    } catch {}
  }
  apply();
  subscribePrefs(apply);
  window.addEventListener("storage", (e) => {
    if (e.key !== PROBE_KEY) return;
    probe = readProbe();
    apply();
  });
  void invoke("render_info")
    .then((r) => {
      info = r;
      if (r.view_transitions && viewTransition && !Document.prototype.startViewTransition) {
        Document.prototype.startViewTransition = viewTransition;
      }
    })
    .catch(() => {
      info = { gpu: "unknown", source: "heuristic", view_transitions: false, reasons: [] };
    })
    .finally(apply);
}

export function useEffects(): EffectsState {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => state,
  );
}
