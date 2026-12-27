/**
 * Forgotten Club's screen where a browser run cannot easily go: answers that
 * fail to send, the clock running out over a dead connection, and coming back.
 * No WebGL here, so it also plays on the drawn pitch throughout.
 */
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { getFunctionName } from "convex/server";

type Mutation = Mock<(args: unknown) => Promise<unknown>>;
const shares = vi.hoisted(() => ({ query: async () => [] as Array<number | null> }));
const backend = vi.hoisted(() => ({ queries: {} as Record<string, unknown>, mutations: {} as Record<string, unknown> }));
vi.mock("convex/react", () => ({
  useQuery: (ref: unknown, args: unknown) => (args === "skip" ? undefined : backend.queries[getFunctionName(ref as never)]),
  // The end page asks once how common each answer is by now.
  useConvex: () => shares,
  useMutation: (ref: unknown) => backend.mutations[getFunctionName(ref as never)] ?? (async () => ({})),
}));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ accountState: "anonymous" }) }));
vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));
vi.mock("@/lib/gameAnalytics", () => ({ startRun: vi.fn(), resumeRun: vi.fn(), noteQuestionAnswered: vi.fn(), completeRun: vi.fn(), abandonRun: vi.fn() }));
vi.mock("@/hooks/useStreakLinkClaim", () => ({ useStreakLinkClaim: () => true }));
vi.mock("@/attic/world.js", () => ({ hold: () => {}, createWorld: async () => { throw new Error("no WebGL"); } }));
vi.mock("@/attic/sound.js", () => ({ sound: async () => {}, play: () => {}, cues: () => {}, bed: () => {}, hush: () => {} }));

import ForgottenClubPlayScreen from "@/pages/shell/play/ForgottenClubPlayScreen";

const LOOK = { skin: 1, hair: 1, style: "crop" };
const KIT = { p: "plain", a: "#112233", b: "#112233", s: "#112233", k: "#112233" };
const CLUB = { id: "basel", name: "Basel", short: "Basel", kit: KIT, pts: 4 };
const player = (i: number) => ({ first: "Mo", last: `Player${i}`, no: 9 + i, look: LOOK });
const reveal = (i: number, right = true) => ({
  ...player(i), end: right ? "right" : "timeout", pts: right ? 4 : 0, club: right ? CLUB : null, fixed: false, clubs: [CLUB],
});
function session(at: number, { open = false, leftMs = 30_000 } = {}) {
  return {
    sessionId: "s1", kind: "daily", dateKey: "2027-01-10", edition: 3, status: at >= 5 ? "completed" : "active",
    score: at * 4, maxScore: 25, roundIndex: at, totalRounds: 5, pending: at >= 5 ? null : { opened: open },
    question: open ? { ...player(at), leftMs } : null, history: Array.from({ length: at }, (_, i) => reveal(i)),
  };
}
const over = (at: number, right = true) => ({ status: "over", applied: true, late: false, reveal: reveal(at, right), session: session(at + 1) });

let guess: Mutation;
let startDaily: Mutation;
const id = (name: string) => screen.getByTestId(`forgotten-club-${name}`);
const has = (name: string) => screen.queryByTestId(`forgotten-club-${name}`) !== null;
const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
/** Lets promises and lazy imports settle until `ok`. */
async function until(ok: () => boolean) {
  for (let i = 0; i < 60 && !ok(); i++) await pass(20);
  expect(ok()).toBe(true);
}
function mount(daily: unknown = null) {
  backend.queries = {
    "forgottenClub:getToday": { dateKey: "2027-01-10", edition: 3, daily, standing: null, streak: null, missed: [], challenges: [] },
  };
  backend.mutations = { "forgottenClub:guess": guess, "forgottenClub:startDaily": startDaily };
  render(<MemoryRouter initialEntries={["/forgotten-club"]}><ForgottenClubPlayScreen /></MemoryRouter>);
}
async function playing() {
  mount();
  await until(() => has("play"));
  fireEvent.click(id("play"));
  await until(() => has("player"));
}
const type = (value: string) => fireEvent.change(id("answer"), { target: { value } });

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  sessionStorage.clear();
  guess = vi.fn(async () => over(0));
  startDaily = vi.fn(async () => ({ created: true, session: session(0, { open: true }) }));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("answers", () => {
  it("sends two quick taps once", async () => {
    await playing();
    type("Basel");
    fireEvent.click(id("shoot"));
    fireEvent.click(id("shoot"));
    await until(() => has("hit"));
    expect(guess).toHaveBeenCalledTimes(1);
  });

  it("keeps the word and the clock when an answer does not go through", async () => {
    guess.mockRejectedValueOnce(new Error("down"));
    await playing();
    type("Basel");
    await pass(4000);
    fireEvent.click(id("shoot"));
    await until(() => id("feedback").textContent !== "");
    expect(id("feedback").textContent).toBe("forgottenClub.failed");
    expect((id("answer") as HTMLInputElement).value).toBe("Basel");
    expect(Number(id("clock").textContent)).toBeLessThanOrEqual(26);
    fireEvent.click(id("shoot"));
    await until(() => has("hit"));
  });

  it("offers the clubs a vague word may mean, and sends the one picked", async () => {
    guess.mockResolvedValueOnce({ status: "pick", options: [{ id: "a", name: "Sporting CP" }, { id: "b", name: "Sporting Gijón" }] });
    await playing();
    type("sporting");
    fireEvent.click(id("shoot"));
    await until(() => has("slips"));
    fireEvent.click(screen.getByText("Sporting Gijón"));
    await until(() => has("hit"));
    expect(guess.mock.calls[1][0]).toMatchObject({ roundIndex: 0, clubId: "b" });
  });
});

describe("the clock running out", () => {
  it("sends what is in the box, and keeps trying until it is through", async () => {
    guess.mockRejectedValueOnce(new Error("down")).mockRejectedValueOnce(new Error("down"));
    await playing();
    type("Bas");
    await pass(29_000);
    expect(guess).not.toHaveBeenCalled();
    await pass(6000);
    await until(() => has("hit"));
    expect(guess).toHaveBeenCalledTimes(3);
    for (const [args] of guess.mock.calls) expect(args).toMatchObject({ text: "Bas", final: true, elapsedMs: 30_000 });
  });

  it("does not lose the answer when the server stays away: Try again sends it once more", async () => {
    guess.mockRejectedValue(new Error("down"));
    await playing();
    type("Basel");
    await pass(50_000);
    await until(() => has("retry"));
    guess.mockReset().mockResolvedValue(over(0));
    cleanup();
    startDaily.mockResolvedValue({ created: false, session: session(1) });
    mount(session(0));
    await until(() => has("play"));
    expect(guess.mock.calls[0][0]).toMatchObject({ text: "Basel", final: true, elapsedMs: 30_000 });
    expect(sessionStorage.getItem("vq.forgotten.sent")).toBeNull();
  });

  it("a word being checked as time runs out does not hide the last word", async () => {
    let answer: (v: unknown) => void = () => {};
    guess.mockImplementationOnce(() => new Promise((r) => (answer = r)));
    await playing();
    type("Lille");
    await pass(29_500);
    fireEvent.click(id("shoot"));
    type("Basel");
    await pass(1000);
    expect(guess).toHaveBeenCalledTimes(1);
    answer({ status: "wrong", name: "Lille" });
    await until(() => has("hit"));
    expect(guess.mock.calls[1][0]).toMatchObject({ text: "Basel", final: true });
  });
});

describe("coming back", () => {
  it("shows an open question at once, with the word typed and the time left", async () => {
    sessionStorage.setItem("vq.forgotten.draft", JSON.stringify({ sessionId: "s1", roundIndex: 2, text: "Bas" }));
    startDaily.mockResolvedValue({ created: false, session: session(2, { open: true, leftMs: 11_000 }) });
    mount(session(2));
    await until(() => has("player"));
    expect(startDaily).toHaveBeenCalledWith({ open: false });
    expect(id("player").textContent).toBe("Player2");
    expect((id("answer") as HTMLInputElement).value).toBe("Bas");
    expect(Number(id("clock").textContent)).toBeLessThanOrEqual(11);
  });

  it("offers a way on when the game cannot load", async () => {
    startDaily.mockRejectedValueOnce(new Error("down"));
    mount(session(1));
    await until(() => has("retry"));
    startDaily.mockResolvedValue({ created: false, session: session(1) });
    fireEvent.click(id("retry"));
    await until(() => has("play"));
    expect(id("play").textContent).toBe("forgottenClub.resume");
  });

  it("says so when the server has not answered yet", async () => {
    mount();
    cleanup();
    backend.queries = {};
    render(<MemoryRouter><ForgottenClubPlayScreen /></MemoryRouter>);
    expect(has("waiting")).toBe(false);
    await pass(6500);
    expect(id("waiting").textContent).toContain("common.noConnection");
  });

  it("opens a finished day on its result, even when no photo can be made", async () => {
    mount(session(5));
    await until(() => has("score"));
    expect(id("score").textContent).toBe("20/25");
    expect(has("play")).toBe(false);
  });
});

describe("a friend's link from another day", () => {
  const challenge = {
    challengeId: "c1", own: false, isToday: false, dateKey: "2027-01-05", edition: 1, name: "Ana", score: 9, total: 25, myResult: null,
  };
  function visit(info: unknown) {
    backend.queries = {
      "forgottenClub:getToday": { dateKey: "2027-01-10", edition: 6, daily: null, standing: null, streak: null, missed: [], challenges: [] },
      "forgottenClub:getChallenge": info,
    };
    const startChallenge = vi.fn(async () => ({ created: true, session: { ...session(0, { open: true }), kind: "challenge", dateKey: "2027-01-05" } }));
    backend.mutations = { "forgottenClub:guess": guess, "forgottenClub:startDaily": startDaily, "forgottenClub:startChallenge": startChallenge };
    render(<MemoryRouter initialEntries={["/forgotten-club?c=c1"]}><ForgottenClubPlayScreen /></MemoryRouter>);
    return startChallenge;
  }

  it("plays that day's five, not today's", async () => {
    const startChallenge = visit(challenge);
    await until(() => has("play"));
    expect(id("play").textContent).toBe("forgottenClub.playEdition");
    fireEvent.click(id("play"));
    await until(() => has("player"));
    expect(startChallenge).toHaveBeenCalledWith({ challengeId: "c1", open: true });
    expect(startDaily).not.toHaveBeenCalled();
  });

  it("a link that leads nowhere just opens today's", async () => {
    visit(null);
    await until(() => has("play"));
    expect(id("play").textContent).toBe("forgottenClub.play");
  });
});

describe("a day that was missed", () => {
  function visit(day: unknown) {
    backend.queries = {
      "forgottenClub:getToday": { dateKey: "2027-01-10", edition: 6, daily: null, standing: null, streak: null, missed: [], challenges: [] },
      "forgottenClub:pastDay": day,
    };
    const startPast = vi.fn(async () => ({ created: true, session: { ...session(0, { open: true }), kind: "challenge", dateKey: "2027-01-05" } }));
    backend.mutations = { "forgottenClub:guess": guess, "forgottenClub:startDaily": startDaily, "forgottenClub:startPast": startPast };
    render(<MemoryRouter initialEntries={["/forgotten-club?day=2027-01-05"]}><ForgottenClubPlayScreen /></MemoryRouter>);
    return startPast;
  }

  it("opens on that day and plays its five", async () => {
    const startPast = visit({ dateKey: "2027-01-05", edition: 1, started: false });
    await until(() => has("play"));
    expect(id("play").textContent).toBe("forgottenClub.playEdition");
    fireEvent.click(id("play"));
    await until(() => has("player"));
    expect(startPast).toHaveBeenCalledWith({ dateKey: "2027-01-05", open: true });
    expect(startDaily).not.toHaveBeenCalled();
  });

  it("a date without an edition just opens today's", async () => {
    visit(null);
    await until(() => has("play"));
    expect(id("play").textContent).toBe("forgottenClub.play");
  });
});
