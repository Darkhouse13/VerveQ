/**
 * Leaving the page costs at most the question that was open, never the game
 * (2026-12-25). Of the last 1,500 daily games, 39% of quizzes and 49% of
 * Survival runs had been thrown away by the old rule.
 */
import { readFileSync } from "node:fs";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAntiCheat } from "@/hooks/useAntiCheat";

const left = vi.fn();
function Game() {
  useAntiCheat(left);
  return null;
}
function page(state: "hidden" | "visible") {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
  act(() => void document.dispatchEvent(new Event("visibilitychange")));
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  page("visible");
  cleanup();
  left.mockClear();
  vi.useRealTimers();
});

describe("leaving the page", () => {
  it("a look at a message costs nothing", () => {
    render(<Game />);
    page("hidden");
    vi.advanceTimersByTime(2500);
    page("visible");
    expect(left).not.toHaveBeenCalled();
  });

  it("is judged once, on the way back", () => {
    render(<Game />);
    page("hidden");
    vi.advanceTimersByTime(60_000);
    expect(left).not.toHaveBeenCalled();
    page("visible");
    expect(left).toHaveBeenCalledTimes(1);
  });

  it("no daily can be ended by it", () => {
    const quiz = readFileSync("src/hooks/useDailyQuiz.ts", "utf8");
    expect(quiz).not.toContain("dailyChallenge.forfeit");
    expect(quiz).toContain("handleCheck(null)");
    expect(readFileSync("convex/survivalSessions.ts", "utf8")).not.toContain("dailyForfeit");
  });

  it("games with no board have no such rule at all", () => {
    for (const file of [
      "src/hooks/useVerveGrid.ts",
      "src/pages/shell/play/HigherLowerPlayScreen.tsx",
      "src/pages/shell/play/CareerPathClassicGame.tsx",
    ]) {
      expect(readFileSync(file, "utf8"), file).not.toContain("useAntiCheat");
    }
  });
});
