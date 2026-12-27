/** On a daily, statistics and error reporting wait for the first round. */
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const load = () => import("@/lib/gameUp");
beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  window.history.replaceState(null, "", "/");
});

it("waits on a daily until the round shows, and runs once", async () => {
  window.history.replaceState(null, "", "/whos-older?ref=reel");
  const { whenGameUp, markGameUp } = await load();
  const fn = vi.fn();
  whenGameUp(fn);
  expect(fn).not.toHaveBeenCalled();
  markGameUp();
  markGameUp();
  vi.runAllTimers();
  expect(fn).toHaveBeenCalledTimes(1);
  whenGameUp(fn);
  expect(fn).toHaveBeenCalledTimes(2);
});
it("does not wait for a round that never comes", async () => {
  window.history.replaceState(null, "", "/daily");
  const { whenGameUp } = await load();
  const fn = vi.fn();
  whenGameUp(fn);
  vi.advanceTimersByTime(4999);
  expect(fn).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(fn).toHaveBeenCalledTimes(1);
});
it("waits for nothing on pages without a daily", async () => {
  for (const p of ["/", "/home", "/games/whos-older/", "/arena/ABCD"]) {
    window.history.replaceState(null, "", p);
    const { whenGameUp } = await load();
    const fn = vi.fn();
    whenGameUp(fn);
    expect(fn, p).toHaveBeenCalledTimes(1);
  }
});

it("says how long the first round took, on a daily opened from a link", async () => {
  window.history.replaceState(null, "", "/older?ref=reel");
  const { firstRoundWait, markGameUp } = await load();
  expect(firstRoundWait()).toEqual({ path: "/older", ms: null });
  // Moving on to another page doesn't change what was opened.
  window.history.replaceState(null, "", "/home");
  vi.spyOn(performance, "now").mockReturnValue(1834.4);
  markGameUp();
  vi.spyOn(performance, "now").mockReturnValue(9000);
  markGameUp();
  expect(firstRoundWait()).toEqual({ path: "/older", ms: 1834 });
  vi.restoreAllMocks();
});
it("times nothing elsewhere, or in a tab opened in the background", async () => {
  expect((await load()).firstRoundWait()).toBeNull();
  vi.resetModules();
  window.history.replaceState(null, "", "/older");
  const hidden = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
  expect((await load()).firstRoundWait()).toBeNull();
  hidden.mockRestore();
});
it("sends the wait with the page's speed summary", async () => {
  const trackOnExit = vi.fn();
  vi.doMock("@/lib/analytics", () => ({ trackOnExit }));
  vi.stubGlobal("PerformanceObserver", class { static supportedEntryTypes = []; });
  window.history.replaceState(null, "", "/older");
  const { markGameUp } = await load();
  (await import("@/lib/perfVitals")).armPerfVitals();
  markGameUp();
  window.dispatchEvent(new Event("pagehide"));
  expect(trackOnExit).toHaveBeenCalledWith("perf_vitals", expect.objectContaining({ opened_on: "/older", first_round_ms: expect.any(Number) }));
  vi.unstubAllGlobals();
  vi.doUnmock("@/lib/analytics");
});
it("says whether a phone had the 3D, though it measures nothing else", async () => {
  const trackOnExit = vi.fn();
  vi.doMock("@/lib/analytics", () => ({ trackOnExit }));
  vi.stubGlobal("PerformanceObserver", class { static supportedEntryTypes = []; });
  window.history.replaceState(null, "", "/home");
  await load();
  const { armPerfVitals, noteFlat, noteRoom, noteRoomEnd, noteRoomFor, noteRoomPace, whyFlat } = await import("@/lib/perfVitals");
  armPerfVitals();
  noteRoomPace({ bench: 61.5, beat: 0 });
  noteRoom("on", 1);
  noteRoomFor("home");
  // The first reason is the one that counts: what follows comes of it.
  noteFlat("line");
  noteFlat("tap");
  noteRoomEnd("lost");
  window.dispatchEvent(new Event("pagehide"));
  expect(trackOnExit).toHaveBeenCalledWith("perf_vitals", expect.objectContaining({ room: "on", room_for: "home", room_one_by_one: false, room_level: 1, room_test_ms: 61.5, room_beat_ms: null, flat_why: "line", room_why: "lost", interaction_count: 0 }));
  expect(whyFlat()).toBe("line");
  vi.unstubAllGlobals();
  vi.doUnmock("@/lib/analytics");
});

it("reports a phone that hides the page and never closes it, and no more than it has to", async () => {
  vi.resetModules();
  const trackOnExit = vi.fn();
  vi.doMock("@/lib/analytics", () => ({ trackOnExit }));
  vi.stubGlobal("PerformanceObserver", class { static supportedEntryTypes = []; });
  const seen = vi.spyOn(document, "visibilityState", "get");
  const hide = (hidden: boolean) => {
    seen.mockReturnValue(hidden ? "hidden" : "visible");
    document.dispatchEvent(new Event("visibilitychange"));
  };
  const { armPerfVitals, noteRoom, noteFlat, whyFlat } = await import("@/lib/perfVitals");
  armPerfVitals();
  expect(whyFlat()).toBeNull();
  noteRoom("kept-off");
  expect(whyFlat()).toBe("kept-off");
  hide(true);
  // Closed right after, or put away again with nothing new: not said twice.
  window.dispatchEvent(new Event("pagehide"));
  hide(false);
  hide(true);
  expect(trackOnExit).toHaveBeenCalledTimes(1);
  noteFlat("tap");
  hide(true);
  expect(trackOnExit).toHaveBeenCalledTimes(2);
  const [first, second] = trackOnExit.mock.calls.map(([, sent]) => sent);
  expect([first.report, second.report]).toEqual([1, 2]);
  expect(second.page).toBe(first.page);
  seen.mockRestore();
  vi.unstubAllGlobals();
  vi.doUnmock("@/lib/analytics");
});
