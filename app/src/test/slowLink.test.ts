import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { setLink, SLOW_MS, useSlowLink, type LinkState } from "@/lib/slowLink";

let tell: (s: LinkState) => void = () => {};
const waiting = (since: Date | null) => ({ timeOfOldestInflightRequest: since }) as LinkState;

beforeEach(() => {
  vi.useFakeTimers();
  setLink({
    connectionState: () => waiting(null),
    subscribeToConnectionState: (cb) => {
      tell = cb;
      return () => {};
    },
  });
});
afterEach(() => {
  setLink(null);
  vi.useRealTimers();
});

it("says nothing about an ordinary answer, and speaks up when one is slow", () => {
  const { result } = renderHook(() => useSlowLink());
  act(() => tell(waiting(new Date())));
  act(() => void vi.advanceTimersByTime(SLOW_MS - 100));
  expect(result.current).toBe(false);
  act(() => tell(waiting(null)));
  act(() => void vi.advanceTimersByTime(SLOW_MS * 2));
  expect(result.current).toBe(false);

  act(() => tell(waiting(new Date())));
  act(() => void vi.advanceTimersByTime(SLOW_MS + 50));
  expect(result.current).toBe(true);
  act(() => tell(waiting(null)));
  expect(result.current).toBe(false);
});

it("works without a client", () => {
  setLink(null);
  expect(renderHook(() => useSlowLink()).result.current).toBe(false);
});
