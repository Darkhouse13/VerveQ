import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));
vi.mock("@/lib/installPrompt", () => ({ hasFinishedGame: () => true, isStandalone: () => false }));

import { answerAppQuestion, appQuestionDue, appQuestionShown } from "@/lib/appQuestion";

describe("would you use an app?", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 28, 12));
  });
  afterEach(() => vi.useRealTimers());

  it("is asked once a day, on three days at most", () => {
    for (let day = 28; day < 31; day++) {
      vi.setSystemTime(new Date(2026, 11, day, 12));
      expect(appQuestionDue()).toBe(true);
      appQuestionShown();
      expect(appQuestionDue()).toBe(false);
    }
    vi.setSystemTime(new Date(2027, 0, 5, 12));
    expect(appQuestionDue()).toBe(false);
  });

  it("is never asked again once answered", () => {
    appQuestionShown();
    answerAppQuestion("no");
    vi.setSystemTime(new Date(2026, 11, 29, 12));
    expect(appQuestionDue()).toBe(false);
  });
});
