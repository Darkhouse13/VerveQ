/** One rule for every game: when to stop waiting for the 3D. */
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ eta: null as number | null, page: false, asked: null as number | null }));
vi.mock("@/lib/attic", () => ({ attic: { eta: () => state.eta, askedAt: () => state.asked }, pageCameSlowly: () => state.page }));
import { whenTooLong } from "@/lib/atticWait";

beforeEach(() => {
  vi.useFakeTimers();
  Object.assign(state, { eta: null, page: false, asked: null });
});
afterEach(() => vi.useRealTimers());

it("gives up once, eight seconds in at the latest", () => {
  const go = vi.fn();
  state.eta = 0; // everything is here, and still not ready
  whenTooLong(go);
  vi.advanceTimersByTime(7900);
  expect(go).not.toHaveBeenCalled();
  vi.advanceTimersByTime(5000);
  expect(go).toHaveBeenCalledTimes(1);
});

it("counts from the moment they came, not from when the bar appeared", () => {
  const go = vi.fn();
  state.eta = 0;
  state.asked = performance.now() - 3000; // signing in took three seconds, and the room was on its way
  whenTooLong(go);
  vi.advanceTimersByTime(4700);
  expect(go).not.toHaveBeenCalled();
  vi.advanceTimersByTime(800);
  expect(go).toHaveBeenCalledTimes(1);
});

it("does not wait for what is plainly too far away", () => {
  const go = vi.fn();
  state.eta = 30_000;
  whenTooLong(go);
  vi.advanceTimersByTime(300);
  expect(go).toHaveBeenCalledTimes(1);
});

it("says nothing after it is told to stop", () => {
  const go = vi.fn();
  whenTooLong(go)();
  vi.advanceTimersByTime(60_000);
  expect(go).not.toHaveBeenCalled();
});
