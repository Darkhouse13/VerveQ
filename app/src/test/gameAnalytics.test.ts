import { beforeEach, describe, expect, it, vi } from "vitest";

const trackMock = vi.hoisted(() => vi.fn());
vi.mock("../lib/analytics", () => ({ track: trackMock, trackOnExit: trackMock }));

import {
  __resetRunsForTest,
  abandonRun,
  armExitAbandonReporting,
  completeRun,
  hasRunInProgress,
  isRealIdentity,
  noteQuestionAnswered,
  resumeRun,
  startRun,
} from "../lib/gameAnalytics";
import { classifyEntrySource } from "../lib/entrySource";

const eventNames = () => trackMock.mock.calls.map((c) => c[0]);
const lastPayload = () => trackMock.mock.calls.at(-1)?.[1];

beforeEach(() => {
  trackMock.mockClear();
  __resetRunsForTest();
  sessionStorage.clear();
});

describe("game_started fires on the action, never on routing", () => {
  it("is silent without a resolved server session (a bare navigation)", () => {
    // The artifact that broke the last analysis: arriving at a mode URL must
    // produce nothing at all until the server actually mints a session.
    startRun(null, "career-path", { accountState: "loggedOut" });
    startRun(undefined, "career-path", { accountState: "loggedOut" });
    startRun("", "career-path", { accountState: "loggedOut" });
    expect(trackMock).not.toHaveBeenCalled();
  });

  it("fires once per session, so a re-render or retry cannot double-count", () => {
    startRun("sess_1", "career-path", { accountState: "loggedOut" });
    startRun("sess_1", "career-path", { accountState: "loggedOut" });
    startRun("sess_1", "career-path", { accountState: "loggedOut" });
    expect(eventNames()).toEqual(["game_started"]);
  });

  it("keeps the 10-path challenge in its own analytics mode", () => {
    startRun("ladder_1", "career-path-ladder", {
      accountState: "loggedOut",
      startTrigger: "user_action",
    });
    for (let index = 0; index < 10; index++) noteQuestionAnswered("ladder_1");
    completeRun("ladder_1", { score: 7000, questionsAnswered: 10 });
    expect(eventNames()).toEqual(["game_started", "game_completed"]);
    expect(trackMock.mock.calls[0][1]).toMatchObject({
      mode: "career-path-ladder",
      start_trigger: "user_action",
    });
    expect(trackMock.mock.calls[1][1]).toMatchObject({
      mode: "career-path-ladder",
      questions_answered: 10,
    });
  });

  it("counts a genuinely new server session as a new game (Next player)", () => {
    startRun("sess_1", "career-path", { accountState: "loggedOut" });
    completeRun("sess_1", { score: 1 });
    startRun("sess_2", "career-path", { accountState: "loggedOut" });
    expect(eventNames()).toEqual([
      "game_started",
      "game_completed",
      "game_started",
    ]);
  });

  it("marks game_started as auto by default, since arriving IS starting", () => {
    startRun("sess_1", "career-path", { accountState: "loggedOut" });
    expect(lastPayload()).toMatchObject({ start_trigger: "auto" });
  });

  it("does not orphan a live run when a re-fire mints a new session", () => {
    // Career Path / Higher-Lower / VerveGrid re-run startGame on a locale
    // switch, minting a fresh server session mid-game. The displaced run must
    // report, not leak.
    startRun("sess_1", "verve-grid", { accountState: "fullAccount" });
    noteQuestionAnswered("sess_1");
    startRun("sess_2", "verve-grid", { accountState: "fullAccount" });

    expect(eventNames()).toEqual([
      "game_started",
      "game_abandoned",
      "game_started",
    ]);
    expect(trackMock.mock.calls[1][1]).toMatchObject({
      mode: "verve-grid",
      questions_answered_before_exit: 1,
    });
    // and the displaced run must not pin this true for the tab's whole life
    expect(hasRunInProgress()).toBe(true);
    completeRun("sess_2", { score: 3 });
    expect(hasRunInProgress()).toBe(false);
  });

  it("does not re-abandon an already-completed run when the next game starts", () => {
    startRun("sess_1", "career-path", { accountState: "loggedOut" });
    completeRun("sess_1", { score: 5 });
    startRun("sess_2", "career-path", { accountState: "loggedOut" });
    expect(eventNames()).toEqual([
      "game_started",
      "game_completed",
      "game_started",
    ]);
  });
});

describe("is_authenticated does not trust the tab-local guest", () => {
  it("treats a logged-out visitor as unauthenticated", () => {
    startRun("sess_1", "career-path", { accountState: "loggedOut" });
    expect(lastPayload()).toMatchObject({
      mode: "career-path",
      is_authenticated: false,
      account_state: "loggedOut",
    });
  });

  it("treats a real server identity as authenticated", () => {
    for (const state of ["usernameOnly", "fullAccount", "needsUsername"] as const) {
      expect(isRealIdentity(state)).toBe(true);
    }
    expect(isRealIdentity("loggedOut")).toBe(false);
    // Auth settling must never be reported as a signed-in user.
    expect(isRealIdentity("loading")).toBe(false);
  });
});

describe("completed vs abandoned are distinguishable and mutually exclusive", () => {
  it("reports a completion with score, duration and result", () => {
    startRun("sess_1", "higher-lower", { accountState: "fullAccount" });
    noteQuestionAnswered("sess_1");
    noteQuestionAnswered("sess_1");
    completeRun("sess_1", { score: 42, result: "win" });

    expect(eventNames()).toEqual(["game_started", "game_completed"]);
    expect(lastPayload()).toMatchObject({
      mode: "higher-lower",
      score: 42,
      questions_answered: 2,
      result: "win",
    });
    expect(lastPayload()?.duration_seconds).toBeTypeOf("number");
  });

  it("does NOT report an abandon after a completion (late unmount)", () => {
    startRun("sess_1", "quiz", { accountState: "fullAccount" });
    completeRun("sess_1", { score: 10 });
    // The unmount cleanup always runs when leaving the results screen.
    abandonRun("sess_1");
    expect(eventNames()).toEqual(["game_started", "game_completed"]);
  });

  it("reports an abandon with progress when leaving mid-game", () => {
    startRun("sess_1", "survival", { accountState: "usernameOnly" });
    noteQuestionAnswered("sess_1");
    noteQuestionAnswered("sess_1");
    noteQuestionAnswered("sess_1");
    abandonRun("sess_1");

    expect(eventNames()).toEqual(["game_started", "game_abandoned"]);
    expect(lastPayload()).toMatchObject({
      mode: "survival",
      questions_answered_before_exit: 3,
    });
  });

  it("does not double-report when terminal branches converge", () => {
    // Survival has four callers of goToResults; Higher/Lower defers one by
    // 1200ms. Only the first may report.
    startRun("sess_1", "survival", { accountState: "fullAccount" });
    completeRun("sess_1", { score: 5 });
    completeRun("sess_1", { score: 5 });
    expect(eventNames()).toEqual(["game_started", "game_completed"]);
  });

  it("ignores unmount cleanup for a game that never started", () => {
    abandonRun(null);
    abandonRun("never_seen");
    expect(trackMock).not.toHaveBeenCalled();
  });

  it("tracks whether any run is live, for the exit funnel", () => {
    expect(hasRunInProgress()).toBe(false);
    startRun("sess_1", "blitz", { accountState: "fullAccount" });
    expect(hasRunInProgress()).toBe(true);
    completeRun("sess_1", {});
    expect(hasRunInProgress()).toBe(false);
  });
});

describe("a game left and picked up again is one game", () => {
  it("counts the finish of a run the player went back to", () => {
    startRun("sess_1", "verve-grid", { accountState: "fullAccount" });
    noteQuestionAnswered("sess_1");
    abandonRun("sess_1");
    expect(hasRunInProgress()).toBe(false);

    resumeRun("sess_1", "verve-grid", 1);
    expect(lastPayload()).toEqual({ mode: "verve-grid", questions_answered_before: 1, same_visit: true });
    expect(hasRunInProgress()).toBe(true);
    noteQuestionAnswered("sess_1");
    completeRun("sess_1", { score: 8 });

    expect(eventNames()).toEqual(["game_started", "game_abandoned", "game_resumed", "game_completed"]);
    expect(lastPayload()).toMatchObject({ score: 8, questions_answered: 2, resumed: true });
  });

  it("counts the finish of a run begun before the page was loaded anew", () => {
    resumeRun("sess_1", "missing-letters", 4);
    noteQuestionAnswered("sess_1");
    completeRun("sess_1", { score: 9 });
    expect(eventNames()).toEqual(["game_resumed", "game_completed"]);
    expect(lastPayload()).toMatchObject({ questions_answered: 5, resumed: true });
  });

  it("starting the same session again after leaving it picks it up", () => {
    startRun("draw-12", "draw", { accountState: "fullAccount" });
    abandonRun("draw-12");
    startRun("draw-12", "draw", { accountState: "fullAccount" });
    expect(eventNames()).toEqual(["game_started", "game_abandoned", "game_resumed"]);
  });

  it("stays silent while the run is open, and once it is finished", () => {
    startRun("sess_1", "daily", { accountState: "fullAccount" });
    resumeRun("sess_1", "daily", 0);
    completeRun("sess_1", { score: 3 });
    resumeRun("sess_1", "daily", 0);
    abandonRun("sess_1");
    expect(eventNames()).toEqual(["game_started", "game_completed"]);
  });

  it("the time away is not time played", () => {
    vi.useFakeTimers();
    try {
      startRun("sess_1", "daily", { accountState: "fullAccount" });
      vi.advanceTimersByTime(10_000);
      abandonRun("sess_1");
      vi.advanceTimersByTime(600_000);
      resumeRun("sess_1", "daily", 0);
      vi.advanceTimersByTime(5_000);
      completeRun("sess_1", {});
      expect(lastPayload()?.duration_seconds).toBe(15);
    } finally {
      vi.useRealTimers();
    }
  });

  it("a page brought back by the browser goes on with the game it had", () => {
    armExitAbandonReporting();
    startRun("sess_1", "higher-lower", { accountState: "fullAccount" });
    window.dispatchEvent(new Event("pagehide"));
    expect(hasRunInProgress()).toBe(false);
    window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }));
    completeRun("sess_1", { score: 6 });
    expect(lastPayload()).toMatchObject({ mode: "higher-lower", score: 6, resumed: true });
  });
});

describe("entry_source reads the door, not the destination", () => {
  it("classifies share/invite doors", () => {
    expect(classifyEntrySource("/s/d/DQTESTLINK01", "")).toBe("share-link");
    expect(classifyEntrySource("/duel/DQTESTLINK01", "")).toBe("share-link");
    expect(classifyEntrySource("/arena/X7K2P9", "")).toBe("share-link");
    expect(classifyEntrySource("/arena/X7K2P9", "")).toBe("share-link");
    expect(classifyEntrySource("/career-path", "?ref=daily_share")).toBe(
      "share-link",
    );
  });

  it("classifies homepage, profile and direct doors", () => {
    expect(classifyEntrySource("/", "")).toBe("homepage");
    expect(classifyEntrySource("/home", "")).toBe("homepage");
    expect(classifyEntrySource("/home", "")).toBe("homepage");
    expect(classifyEntrySource("/profile", "")).toBe("profile");
    expect(classifyEntrySource("/rivals/j5762abcdef", "")).toBe("profile");
    expect(classifyEntrySource("/career-path", "?ref=play")).toBe("direct");
    expect(classifyEntrySource("/daily", "")).toBe("direct");
  });
});
