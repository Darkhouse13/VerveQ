/**
 * The attic: one 3D world for the whole app. It is loaded once, by the first
 * screen that wants it, and moves from screen to screen after that, so going
 * from one game to the next never loads, compiles or allocates it again.
 *
 * It is one room for everything, but only what a visit needs is got ready: the
 * one game someone came for, or the front page (`load`). Another game is made
 * ready on the way in, from what is there already.
 *
 * `status` says whether to play in it:
 *   idle     nobody has asked for it yet
 *   loading  on its way
 *   on       ready
 *   off      this phone cannot run it, is too slow for it (now, or on its last visit), lost it, or the player will not wait:
 *            every game falls back to its flat screen, and stays there
 */
import { createContext, useContext, useEffect, useState, useSyncExternalStore } from "react";
import type { AtticCue, AtticScene, AtticWorld } from "@/attic/world.js";
import { phoneCrawled, phoneIsFlat, phoneKeptUp, phoneLevel, phoneWasLate } from "./atticPhone";
import { noteFlat, noteRoom, noteRoomEnd, noteRoomFor, noteRoomPace } from "./perfVitals";
import { captureError } from "./sentry";

/** Versioned: nginx caches it for a year, so changed files ship under the next number. */
export const ATTIC_BASE = "/attic/v1/";

export type AtticStatus = "idle" | "loading" | "on" | "off";
type SoundModule = typeof import("@/attic/sound.js");

const SOUND = "vq.forgotten.sound";

let status: AtticStatus = phoneIsFlat() ? "off" : "idle";
if (status === "off") noteRoom("kept-off");
let progress = 0;
let bytesSince = 0;
let world: AtticWorld | null = null;
/** The world while it is being got ready. */
let making: AtticWorld | null = null;
let engine: typeof import("@/attic/world.js") | null = null;
let holding = false;
/** The game on screen is played flat, whatever has become ready since. */
let flat = false;
let rest: number | undefined;
/** How long this phone has been at work on the files, in ms: only while someone looks and nothing holds it. Null before they are here and after. */
let worked: number | null = null;
let hungAt = 0;
let canvas: HTMLCanvasElement | null = null;
let loading: Promise<boolean> | null = null;
/** What the last one to ask came for; "" is the front page. */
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
export const slowConnection = (): boolean => connectionSays() !== null;
function connectionSays(): "saver" | "2g" | null {
  const c = (navigator as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (c?.saveData === true) return "saver";
  return /(^|-)2g$/.test(c?.effectiveType ?? "") ? "2g" : null;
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

/** Why it went, for the statistics. */
type Why = "late" | "crawled" | "lost" | "failed" | "asked" | "saver" | "2g";

/** Gives the phone its memory back, for good. */
function drop(why: Why) {
  if (status !== "off") noteRoomEnd(why);
  const w = world ?? making;
  if (w) noteRoomPace(w.info());
  world = making = null;
  worked = null;
  hold(false);
  canvas?.remove();
  canvas = null;
  set("off");
  w?.dispose?.();
}

/** It came too late on this phone, even at its plainest: flat now, and the next time from the start. */
function crawled() {
  phoneCrawled();
  drop("crawled");
}

/** Someone plays flat while the rest of the 3D is still being made: making it can wait, their taps cannot. */
function hold(v: boolean) {
  holding = v;
  engine?.hold(v);
}

/**
 * How long a phone may work on the files before it is plainly not up to it. Begun on the front page it may take longer: nobody
 * waits there, and a game picked meanwhile is not to pay for it (an iPhone lost the 3D two seconds before it was done, December 2026).
 */
const WORK_MS = 10_000;
const WORK_FRONT_MS = 20_000;
/** At work this long when a player's patience ends, it is the phone that is slow and not the line. */
const WORK_SLOW_MS = 4500;
/** The progress bar from here on: all effects are made, and only a last look is left. */
const NEARLY = 0.95;
/** The progress bar here: all files have come (0.9, give or take the rounding), and the phone makes the room of them. */
const FILES_IN = 0.895;
/** The result of a flat game comes up first; then the 3D is made while they read it. */
const REST_MS = 1500;
function watchWork(mine: HTMLCanvasElement) {
  let last = performance.now();
  worked = 0;
  const enough = wanted ? WORK_MS : WORK_FRONT_MS;
  // A phone that was locked or in another app has not been at work: count from when they are back.
  const back = () => (last = performance.now());
  document.addEventListener("visibilitychange", back);
  const stop = () => {
    window.clearInterval(id);
    document.removeEventListener("visibilitychange", back);
  };
  const id = window.setInterval(() => {
    const now = performance.now();
    if (canvas !== mine || worked === null || world) return stop();
    if (!holding && !document.hidden) worked += now - last;
    last = now;
    if (worked < enough) return;
    stop();
    phoneWasLate();
    drop("late");
  }, 500);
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
    if (canvas === c) drop("lost");
  });
  canvas = c;
  try {
    engine = await import("@/attic/world.js");
    engine.hold(holding);
    // The banner, the flaps, the scoreboard and the shirts are painted with the page's fonts.
    const fonts = Promise.allSettled([
      document.fonts?.load("40px 'Bowlby One'"),
      document.fonts?.load("40px 'Bowlby One'", "ćğ"),
    ]);
    const made = await engine.createWorld(
      c,
      (k) => {
        if (!bytesSince) bytesSince = performance.now();
        progress = k;
        // Only until it is ready: what is fetched for later reports here too, while someone plays.
        if (k >= FILES_IN && worked === null && canvas === c && !world) watchWork(c);
        if (status !== "off") emit();
      },
      { base: ATTIC_BASE, first: wanted, fonts, level: phoneLevel() },
    );
    // Given up on in the meantime.
    if (canvas !== c) {
      made.dispose?.();
      return false;
    }
    making = made;
    made.calm(reducedMotion());
    made.size(window.innerWidth, window.innerHeight);
    // Not what was wanted when the download began: a tap on the home page may have come since.
    noteRoomFor(wanted || "home");
    await made.warm(["FORGOTTEN", "CLUB"], wanted || undefined);
    if (canvas !== c || made.tooSlow()) {
      if (canvas === c) crawled();
      else made.dispose?.();
      return false;
    }
    world = made;
    making = null;
    worked = null;
    noteRoom("on", made.info().tier);
    made.pause(!c.isConnected);
    window.matchMedia?.("(prefers-reduced-motion: reduce)").addEventListener?.("change", () => world?.calm(reducedMotion()));
    set("on");
    return true;
  } catch (err) {
    // A build given up on, or dropped with its lost picture, fails as a matter of course.
    if (canvas === c) failed(err);
    if (canvas === c) drop("failed");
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
    crawled();
    return false;
  }
  emit();
  return true;
}

/** Someone has played in it: what that showed about this phone is kept. A glance shows nothing. */
function remember() {
  if (!world) return;
  noteRoomPace(world.info());
  if (world.tooSlow()) phoneCrawled();
  else if (performance.now() - hungAt > 20_000) phoneKeptUp(world.info().tier);
}
// They may never come back to this page.
if (typeof document !== "undefined")
  document.addEventListener("visibilitychange", () => document.hidden && canvas?.isConnected && remember(), true);

export const attic = {
  status: () => status,
  progress: () => progress,
  /** Roughly how many more ms it will take, at the speed so far. Null before there is a speed to judge by. */
  eta(): number | null {
    // What is left is the phone's own work, which the download's clock says nothing about: it stood still while someone played flat.
    if (world || progress >= FILES_IN) return (world ?? making)?.left() ?? 0;
    const ms = performance.now() - bytesSince;
    return bytesSince && ms > 600 && progress > 0 ? (ms / progress) * (1 - progress) : null;
  },
  /** Since when someone has been waiting for the scene asked for last. */
  askedAt: () => askedAt,
  world: () => world,

  /** Loads it once, and makes it ready for `scene` ("": the front page). False when this phone cannot show it. */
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

  /** The player will not wait, or the phone is to save data, or its line is a very slow one. */
  giveUp() {
    if (status !== "on") drop(connectionSays() ?? "asked");
  },

  /**
   * The gate stopped waiting and a flat game begins. A slow line may still bring the 3D for the next
   * screen, but nothing is made of it while they play. A slow phone is spared the rest.
   */
  playFlat(why = "line") {
    noteFlat(why);
    flat = true;
    if (status !== "loading" || worked === null || worked < WORK_SLOW_MS || progress >= NEARLY) return hold(true);
    phoneWasLate();
    drop("late");
  },
  /** They leave the flat screens. Who comes back to the same game waits anew. */
  goOn() {
    flat = false;
    window.clearTimeout(rest);
    askedAt = null;
    hold(false);
  },
  /** A run begins or is over. Between two flat ones there is time to make the 3D, so that the next game has it. */
  between(over: boolean) {
    window.clearTimeout(rest);
    if (!flat) return;
    if (over) rest = window.setTimeout(() => hold(false), REST_MS);
    else hold(true);
  },
  /** What the game on screen is played in. */
  in3d: () => status === "on" && !flat,

  /** Puts the picture inside `host`, behind everything. The returned function takes it out again. */
  hang(host: HTMLElement, className: string): () => void {
    const c = canvas;
    if (!c || !world) return () => undefined;
    c.className = className;
    host.prepend(c);
    hungAt = performance.now();
    world.pause(false);
    return () => {
      // The next screen may already have taken it.
      if (c.parentNode !== host) return;
      c.remove();
      world?.pads.use(null);
      world?.pause(true);
      // It crawled on the screen that is being left: the next ones are flat.
      remember();
      if (world?.tooSlow()) drop("crawled");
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
/** Whether the room can show `scene` now ("": the front page). */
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
