/** The Draw on the pages that list today's games: its state, and never a crash when it is closed. */
import { describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";

vi.unmock("@/hooks/useDrawToday");
const query = vi.hoisted(() => vi.fn());
vi.mock("convex/react", () => {
  const client = { query };
  return { useConvex: () => client };
});

import { useDrawToday } from "@/hooks/useDrawToday";
import { nextTodayFrom, TODAY_ORDER } from "@/components/shell/play/result/nextToday";

describe("useDrawToday", () => {
  it("counts the opponents beaten", async () => {
    query.mockResolvedValue({ playState: "done", fixtures: [1, 2, 3, 4, 5], run: { rounds: [{ cleared: true }, { cleared: true }, { cleared: false }] } });
    const { result } = renderHook(() => useDrawToday(true));
    await waitFor(() => expect(result.current).toEqual({ state: "done", beaten: 2, of: 5 }));
  });

  it("stays unknown when The Draw is closed, and asks nothing without a session", async () => {
    query.mockReset().mockRejectedValue(new Error("closed"));
    const closed = renderHook(() => useDrawToday(true));
    await waitFor(() => expect(query).toHaveBeenCalledTimes(1));
    expect(closed.result.current).toBeUndefined();
    renderHook(() => useDrawToday(false));
    expect(query).toHaveBeenCalledTimes(1);
  });
});

describe("next today", () => {
  it("leads through The Draw like every other daily", () => {
    expect(TODAY_ORDER).toContain("draw");
    expect(nextTodayFrom("quiz", {})).toEqual({ kind: "game", game: "draw", route: "/draw" });
    expect(nextTodayFrom("quiz", { draw: true })).toMatchObject({ game: "survival" });
  });
});
