import { trackOnExit } from "./analytics";
import { firstRoundWait } from "./gameUp";

/**
 * Field responsiveness telemetry — the missing evidence for "the app doesn't
 * respond to my taps". Until now the product captured no INP, no long-task,
 * no interaction timing of any kind, so responsiveness complaints could not be
 * confirmed or dismissed from data.
 *
 * Posture matches the rest of the analytics layer: no-op unless analytics
 * initialized (prod + key), no PII, and one summary event — `perf_vitals`, sent
 * via sendBeacon when the page is put away. Phones often drop a hidden page
 * without ever closing it (only 22% of iPhone players were heard of while this
 * waited for pagehide, December 2026), so it goes out as soon as the page is
 * hidden. Whoever comes back and plays on is reported again, up to REPORTS
 * times: every report covers the whole visit so far, `report` counts them, and
 * the last one of a page (`page`) is the one to read.
 *
 * Captured:
 *  - worst_inp_ms / p_high_inp_count — worst event-timing duration and how
 *    many interactions exceeded 200ms (the "needs improvement" INP line)
 *  - long_task_count / long_task_total_ms — main-thread stalls >50ms
 *  - room — whether the games were played in 3D ("kept-off": an earlier visit showed that this phone is too slow)
 *  - room_why — why it ended ("late", "crawled", "lost", "failed", "asked", "saver", "2g"), and
 *    flat_why — why a game began without waiting for it ("page", "line", "tap")
 *  - room_files_ms / _built_ms / _compiled_ms / _drawn_ms / _ready_ms — when each step of making it ready was done
 *  - room_for — what it was made ready for first: a game, or "home"
 *  - room_one_by_one — its graphics driver makes effects only while the page stands still (cheap Androids)
 *  - room_level — the picture quality this phone was given, 0 (best) to 4
 *  - room_test_ms — how long one picture took while it was made ready (what a slow phone is judged by), and
 *    room_beat_ms — the time from one to the next at play: whether that test is fair
 *  - opened_on / first_round_ms — on a daily opened from a link, how long until
 *    the first round showed (null: none did, they left first or had played today)
 *  - device class context (memory, cores, connection) to separate "slow
 *    phone" from "broken app"
 */

const REPORTS = 4;

let armed = false;

/** When a step of the 3D room was done, in ms since the page opened (marks set by src/attic). */
const roomAt = (step: string): number | null => {
  const at = performance.getEntriesByName?.(`attic:${step}`)[0]?.startTime;
  return at === undefined ? null : Math.round(at);
};

/** How the 3D room went on this visit: "on", or "off" where every game is flat. Null when it was never asked for or is still on its way. */
let room: "on" | "off" | "kept-off" | null = null;
let level: number | null = null;
let roomFor: string | null = null;
export const noteRoomFor = (scene: string): void => void (roomFor = scene);
export const noteRoom = (status: string, quality?: number): void => {
  level = quality ?? level;
  room = status === "on" || status === "off" || status === "kept-off" ? status : room;
};

let pace: { bench: number; beat: number } | null = null;
export const noteRoomPace = (p: { bench: number; beat: number }): void => void (pace = p);

let roomWhy: string | null = null;
let flatWhy: string | null = null;
export const noteRoomEnd = (why: string): void => void (roomWhy ??= why);
export const noteFlat = (why: string): void => void (flatWhy ??= why);

/** Why there is no 3D on this visit, as far as is known: what a flat game says of itself when it starts. */
export const whyFlat = (): string | null => flatWhy ?? roomWhy ?? (room === "kept-off" ? room : null);

export function armPerfVitals(): void {
  if (armed || typeof PerformanceObserver === "undefined") return;
  armed = true;

  let worstInpMs = 0;
  let highInpCount = 0;
  let interactionCount = 0;
  let longTaskCount = 0;
  let longTaskTotalMs = 0;

  const supported = PerformanceObserver.supportedEntryTypes ?? [];

  if (supported.includes("event")) {
    try {
      const eventObserver = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          // Only discrete input interactions carry an interactionId.
          const id = (entry as PerformanceEntry & { interactionId?: number })
            .interactionId;
          if (!id) continue;
          interactionCount += 1;
          if (entry.duration > worstInpMs) worstInpMs = entry.duration;
          if (entry.duration > 200) highInpCount += 1;
        }
      });
      // durationThreshold floor is 16ms in the spec; 40 keeps the callback
      // quiet for normal interactions while catching everything sluggish.
      eventObserver.observe({ type: "event", buffered: true, durationThreshold: 40 } as PerformanceObserverInit);
    } catch {
      /* older browser — fine, the summary just omits INP */
    }
  }

  if (supported.includes("longtask")) {
    try {
      const longTaskObserver = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          longTaskCount += 1;
          longTaskTotalMs += entry.duration;
        }
      });
      longTaskObserver.observe({ type: "longtask", buffered: true });
    } catch {
      /* older browser */
    }
  }

  const page = Math.random().toString(36).slice(2, 10);
  let reports = 0;
  let told = "";
  const report = () => {
    if (reports === REPORTS) return;
    // Nothing measured and nothing to contextualize — skip the empty event.
    const wait = firstRoundWait();
    // An iPhone counts no long tasks, and older ones no taps: whether it had the 3D is worth knowing by itself.
    if (interactionCount === 0 && longTaskCount === 0 && !wait && !room && !flatWhy) return;
    // Leaving a page hides it and then closes it: said once.
    const now = [interactionCount, longTaskCount, room, roomWhy, flatWhy, wait?.ms].join();
    if (now === told) return;
    told = now;
    reports += 1;
    const nav = navigator as Navigator & {
      deviceMemory?: number;
      connection?: { effectiveType?: string };
    };
    trackOnExit("perf_vitals", {
      page,
      report: reports,
      worst_inp_ms: Math.round(worstInpMs),
      high_inp_count: highInpCount,
      interaction_count: interactionCount,
      long_task_count: longTaskCount,
      long_task_total_ms: Math.round(longTaskTotalMs),
      room,
      room_why: roomWhy,
      room_for: roomFor,
      room_one_by_one: roomAt("onebyone") !== null,
      flat_why: flatWhy,
      room_files_ms: roomAt("files"),
      room_built_ms: roomAt("toys"),
      room_compiled_ms: roomAt("compiled"),
      room_drawn_ms: roomAt("drawn"),
      room_ready_ms: roomAt("ready"),
      room_level: level,
      room_test_ms: pace?.bench || null,
      room_beat_ms: pace?.beat || null,
      opened_on: wait?.path ?? null,
      first_round_ms: wait?.ms ?? null,
      device_memory_gb: nav.deviceMemory ?? null,
      cpu_cores: navigator.hardwareConcurrency ?? null,
      connection_type: nav.connection?.effectiveType ?? null,
    });
  };
  window.addEventListener("pagehide", report);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") report();
  });
}
