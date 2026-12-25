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
