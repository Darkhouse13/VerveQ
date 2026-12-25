/**
 * The attic: one 3D world for the whole app. It is loaded once, by the first
 * screen that wants it, and moves from screen to screen after that, so going
 * from one game to the next never loads, compiles or allocates it again.
 *
 * It is one room for everything, but only what a visit needs is got ready: the
 * one game someone came for, or all of them behind the home page (`load`).
 * Another game is made ready on the way in, from what is there already.
 *
 * `status` says whether to play in it:
 *   idle     nobody has asked for it yet
 *   loading  on its way
 *   on       ready
 *   off      this phone cannot run it, is too slow for it, lost it, or the player will not wait:
 *            every game falls back to its flat screen, and stays there
 */
import { createContext, useContext, useEffect, useState, useSyncExternalStore } from "react";
import type { AtticCue, AtticScene, AtticWorld } from "@/attic/world.js";
import { noteRoom } from "./perfVitals";
import { captureError } from "./sentry";

/** Versioned: nginx caches it for a year, so changed files ship under the next number. */
export const ATTIC_BASE = "/attic/v1/";

export type AtticStatus = "idle" | "loading" | "on" | "off";
type SoundModule = typeof import("@/attic/sound.js");

const SOUND = "vq.forgotten.sound";

let status: AtticStatus = "idle";
let progress = 0;
let bytesSince = 0;
let world: AtticWorld | null = null;
let canvas: HTMLCanvasElement | null = null;
let loading: Promise<boolean> | null = null;
/** What the last one to ask came for; "" is everything. */
let wanted: AtticScene = "";
let askedAt: number | null = null;
let sound: SoundModule | null = null;
let soundOn = false;
const listeners = new Set<() => void>();

function emit() {
  for (const l of [...listeners]) l();
}

function set(next: AtticStatus) {
  if (status === next) return;
  status = next;
  noteRoom(next);
  emit();
}

/** A connection that said so itself: do not make it ask for eight megabytes. */
export function slowConnection(): boolean {
  const c = (navigator as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return c?.saveData === true || /(^|-)2g$/.test(c?.effectiveType ?? "");
}

/** What the 3D needs to arrive while someone waits: about 5 MB. */
const TOO_SLOW_MBPS = 2.5;
/**
 * The speed at which this page itself arrived says at once that the 3D would
 * take far too long. False when the page came from the cache: nothing to go by.
 */
export function pageCameSlowly(): boolean {
  const entries = performance.getEntriesByType?.("resource") as PerformanceResourceTiming[] | undefined;
  const got = (entries ?? []).filter((e) => e.transferSize > 0 && e.responseStart > 0).sort((a, b) => a.responseStart - b.responseStart);
  let bytes = 0;
  let ms = 0;
  let until = 0;
  for (const e of got) {
    bytes += e.transferSize;
    ms += Math.max(0, e.responseEnd - Math.max(until, e.responseStart));
    until = Math.max(until, e.responseEnd);
  }
  return bytes > 100_000 && ms > 0 && (bytes * 8) / ms / 1000 < TOO_SLOW_MBPS;
}

export const reducedMotion = (): boolean => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/** Gives the phone its memory back, for good. */
function drop(next: "off") {
  const w = world;
  world = null;
  canvas?.remove();
  canvas = null;
  set(next);
  w?.dispose?.();
}

/** Every game goes on without it, so nobody would ever tell us. */
function failed(err: unknown): void {
  console.error("3D attic failed:", err);
  captureError(err, { tags: { part: "attic", scene: wanted || "home" } });
}

async function build(): Promise<boolean> {
  const c = document.createElement("canvas");
  c.setAttribute("aria-hidden", "true");
  c.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    if (canvas === c) drop("off");
  });
  canvas = c;
  try {
    const { createWorld } = await import("@/attic/world.js");
    // The banner, the flaps, the scoreboard and the shirts are painted with the page's fonts.
    const fonts = Promise.allSettled([
      document.fonts?.load("40px 'Bowlby One'"),
      document.fonts?.load("40px 'Bowlby One'", "ćğ"),
    ]);
    const made = await createWorld(
      c,
      (k) => {
        if (!bytesSince) bytesSince = performance.now();
        progress = k;
        if (status !== "off") emit();
      },
      { base: ATTIC_BASE, first: wanted, fonts },
    );
    made.calm(reducedMotion());
    made.size(window.innerWidth, window.innerHeight);
    // Not what was wanted when the download began: a tap on the home page may have come since.
    await made.warm(["FORGOTTEN", "CLUB"], wanted || undefined);
    if (canvas !== c || made.tooSlow()) {
      made.dispose?.();
      if (canvas === c) drop("off");
      return false;
    }
    world = made;
    noteRoom("on", made.info().tier);
    made.pause(!c.isConnected);
    window.matchMedia?.("(prefers-reduced-motion: reduce)").addEventListener?.("change", () => world?.calm(reducedMotion()));
    set("on");
    return true;
  } catch (err) {
    // A build given up on, or dropped with its lost picture, fails as a matter of course.
    if (canvas === c) failed(err);
    if (canvas === c) drop("off");
    return false;
  }
}

/** Gets the room ready for one more scene. */
async function ensure(scene: AtticScene): Promise<boolean> {
  const w = world;
  if (!w) return false;
  if (w.has(scene)) return true;
  await w.ready(scene).catch(failed);
  if (world !== w || !w.has(scene)) return false;
  if (w.tooSlow()) {
    drop("off");
    return false;
  }
  emit();
  return true;
}

export const attic = {
  status: () => status,
  progress: () => progress,
  /** Roughly how many more ms it will take, at the speed so far. Null before there is a speed to judge by. */
  eta(): number | null {
    // The room is here, and only the next game has to be got ready in it: that is not judged by the download's clock.
    if (world) return 0;
    const ms = performance.now() - bytesSince;
    return bytesSince && ms > 600 && progress > 0 ? (ms / progress) * (1 - progress) : null;
  },
  /** Since when someone has been waiting for the scene asked for last. */
  askedAt: () => askedAt,
  world: () => world,

  /** Loads it once, and makes it ready for `scene` ("": all of them). False when this phone cannot show it. */
  load(scene: AtticScene = ""): Promise<boolean> {
    if (status === "off") return Promise.resolve(false);
    if (askedAt === null || wanted !== scene) askedAt = performance.now();
    wanted = scene;
    if (!loading) {
      set("loading");
      loading = build();
    }
    return loading.then((ok) => ok && ensure(scene));
  },
  /** Whether `scene` can be shown this moment. */
  has: (scene: AtticScene): boolean => status === "on" && (world?.has(scene) ?? false),

  /** The player will not wait, or chose the plain screens. */
  giveUp() {
    if (status !== "on") drop("off");
  },

  /** Puts the picture inside `host`, behind everything. The returned function takes it out again. */
  hang(host: HTMLElement, className: string): () => void {
    const c = canvas;
    if (!c || !world) return () => undefined;
    c.className = className;
    host.prepend(c);
    world.pause(false);
    return () => {
      // The next screen may already have taken it.
      if (c.parentNode !== host) return;
      c.remove();
      world?.pads.use(null);
      world?.pause(true);
      // It crawled on the screen that is being left: the next ones are flat.
      if (world?.tooSlow()) drop("off");
    };
  },

  subscribe(l: () => void): () => void {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  },

  // ---- sound: off until asked for, then remembered on this device ----
  soundOn: () => soundOn,
  soundWanted(): boolean {
    try {
      return localStorage.getItem(SOUND) === "1";
    } catch {
      return false;
    }
  },
  /** Must start inside a tap: browsers only let a tap make sound. */
  async switchSound(on: boolean, remember = false): Promise<void> {
    if (remember) {
      try {
        localStorage.setItem(SOUND, on ? "1" : "0");
      } catch {
        // Storage blocked.
      }
    }
    soundOn = on;
    emit();
    try {
      sound ??= await import("@/attic/sound.js");
      if (soundOn === on) await sound.sound(on);
    } catch (err) {
      console.warn("Sound failed:", err);
    }
  },
  loadSound(): void {
    void import("@/attic/sound.js").then((m) => (sound = m)).catch(() => undefined);
  },
  play: (name: string, gain?: number) => sound?.play(name, gain),
  cues: (list: AtticCue[]) => {
    if (list.length) sound?.cues(list);
  },
  bed: (list: Record<string, number>) => sound?.bed(list),
  hush: () => sound?.hush(),
};

export function useAtticStatus(): AtticStatus {
  return useSyncExternalStore(attic.subscribe, attic.status, attic.status);
}
/** Whether the room can show `scene` now ("": the home page, which shows them all). */
export function useAtticHas(scene: AtticScene): boolean {
  return useSyncExternalStore(attic.subscribe, () => attic.has(scene), () => attic.has(scene));
}
/** This visit to a game is played flat although the attic may still arrive: nothing changes under a player's hands (AtticGate). */
export const AtticFlat = createContext(false);
/** Whether the screen that asks is played in 3D. */
export function useIn3d(): boolean {
  const flat = useContext(AtticFlat);
  return useAtticStatus() === "on" && !flat;
}
export function useAtticProgress(): number {
  return useSyncExternalStore(attic.subscribe, attic.progress, attic.progress);
}
export function useAtticSound(): boolean {
  return useSyncExternalStore(attic.subscribe, attic.soundOn, attic.soundOn);
}

/** A verdict is played out in the scene for `ms` before what follows it: true while it is. Never in the flat screens. */
export function useAtticHold(active: boolean, ms: number): boolean {
  const on = useIn3d();
  const [over, setOver] = useState(false);
  useEffect(() => {
    if (!active) {
      setOver(false);
      return;
    }
    if (!on) return;
    const id = window.setTimeout(() => setOver(true), ms);
    return () => window.clearTimeout(id);
  }, [active, on, ms]);
  return on && active && !over;
}

const BED = { attic_loop: 1, crowd_murmur: 0.5 };
/** The speaker button: only a tap may start sound. */
export function toggleAtticSound(): void {
  void attic.switchSound(!attic.soundOn(), true).then(() => attic.soundOn() && attic.bed(BED));
}
/** Sound that was on last time comes back with the first tap. */
export function useAtticSoundBack(): void {
  useEffect(() => {
    if (!attic.soundWanted() || attic.soundOn()) return;
    const on = () => void attic.switchSound(true).then(() => attic.bed(BED));
    window.addEventListener("pointerdown", on, { once: true });
    return () => window.removeEventListener("pointerdown", on);
  }, []);
}
