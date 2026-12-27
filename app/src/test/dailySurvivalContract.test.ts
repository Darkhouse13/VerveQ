import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";

const authState = vi.hoisted(() => ({ userId: "user_1" }));

vi.mock("@convex-dev/auth/server", () => ({
  getAuthUserId: vi.fn(async () => authState.userId),
}));

import * as survivalSessions from "../../convex/survivalSessions";
import * as games from "../../convex/games";
import * as dailyChallenge from "../../convex/dailyChallenge";

function handlerOf<T>(fn: T): (ctx: unknown, args: unknown) => Promise<unknown> {
  const registered = fn as {
    _handler?: (ctx: unknown, args: unknown) => Promise<unknown>;
  };
  if (typeof registered._handler !== "function") {
    throw new Error("not a Convex registered function with an accessible handler");
  }
  return registered._handler;
}

/**
 * Minimal stateful fake db for the daily-survival flows. Tables are keyed by
 * generated ids; get() returns CLONES so a handler reading a doc after
 * patching it can't be corrupted by shared references (see repo test lore).
 */
function makeFakeDb(seed: Record<string, Record<string, unknown>> = {}) {
  const docs = new Map<string, Record<string, unknown>>();
  const tableOf = new Map<string, string>();
  let counter = 0;
  for (const [id, doc] of Object.entries(seed)) {
    docs.set(id, { ...doc, _id: id });
    tableOf.set(id, String(doc._table));
  }
  const rowsIn = (table: string) =>
    [...docs.entries()]
      .filter(([id]) => tableOf.get(id) === table)
      .map(([, doc]) => ({ ...doc }));
  return {
    docs,
    db: {
      get: async (id: string) => {
        const doc = docs.get(id);
        return doc ? { ...doc } : null;
      },
      insert: async (table: string, doc: Record<string, unknown>) => {
        counter += 1;
        const id = `${table}_${counter}`;
        docs.set(id, { ...doc, _id: id });
        tableOf.set(id, table);
        return id;
      },
      patch: async (id: string, patch: Record<string, unknown>) => {
        const doc = docs.get(id);
        if (!doc) throw new Error(`patch: missing ${id}`);
        docs.set(id, { ...doc, ...patch });
      },
      delete: async (id: string) => {
        docs.delete(id);
        tableOf.delete(id);
      },
      query: (table: string) => ({
        withIndex: (
          _index: string,
          select: (q: { eq: (field: string, value: unknown) => unknown }) => unknown,
        ) => {
          const filters: Record<string, unknown> = {};
          const builder = {
            eq(field: string, value: unknown) {
              filters[field] = value;
              return builder;
            },
          };
          select(builder);
          const matches = () =>
            rowsIn(table).filter((row) =>
              Object.entries(filters).every(([field, value]) => row[field] === value),
            );
          return {
            collect: async () => matches(),
            first: async () => matches()[0] ?? null,
          };
        },
      }),
    },
  };
}

const FULL_USER = {
  _table: "users",
  username: "user_1",
  isAnonymous: true,
  isGuest: false,
};

/** A name with the right initials that nobody has: a real miss, not a slip. */
const nobody = (initials: string) => [...initials].map((c) => `${c}xqzwv`).join(" ");

describe("Daily Survival contract", () => {
  it("shares a per-round emoji grid, like the daily quiz", () => {
    const screen = readFileSync(
      "src/pages/shell/play/SurvivalPlayScreen.tsx",
      "utf8",
    );
    expect(screen).toContain("dailyOutcomesRef");
    for (const emoji of ["🟩", "🟨", "🟥", "⬜"]) {
      expect(screen).toContain(emoji);
    }
    expect(screen).toContain("shareString: dailyOutcomesRef.current.join(");
    for (const locale of ["en", "es", "fr", "pt"]) {
      const screens = JSON.parse(
        readFileSync(`src/i18n/locales/${locale}/screens.json`, "utf8"),
      );
      expect(screens.dailyResult.shareSurvival).toContain("{{emoji}}");
    }
  });

  it("is actually rendered on the home page, not just present in tile data", () => {
    // Regression pin: the tile existed in COMPETE_MODE_TILES while the screen
    // rendered from its own key lists, so the mode shipped with no visible
    // entry point. The screen must look the tile up AND print its copy.
    //
    // On the home page it stands under More games since 2026-12-24: the shelf
    // holds the five games the 3D camera flies to.
    const tiles = readFileSync("src/pages/shell/competeModeTiles.ts", "utf8");
    const games = readFileSync("src/components/shell/home/frontGames.ts", "utf8");
    const page = readFileSync("src/components/shell/home/HomeFront.tsx", "utf8");
    expect(tiles).toMatch(/PLAY_MORE_KEYS\s*=\s*\[[^\]]*"dailySurvival"/);
    expect(games).toContain("tilesByKeys(PLAY_MORE_KEYS)");
    expect(page).toContain("{MORE.map(");
    expect(page).toContain("modes.${g.key}.desc");
  });

  // FR-1B: identity tier, not username tier. Daily Survival never writes ELO
  // and keys its one-attempt-per-day rule on `userId`, so a nameless anonymous
  // session plays; the name claim moves to the result screen.
  it("admits a nameless anonymous identity", async () => {
    authState.userId = "bare_user";
    const fake = makeFakeDb({
      bare_user: { _table: "users", isAnonymous: true },
    });

    const started = (await handlerOf(survivalSessions.startDailyGame)(
      { db: fake.db },
      {},
    )) as { resumed: boolean; challenge: { initials: string } };
    expect(started.resumed).toBe(false);
    expect(started.challenge.initials.length).toBeGreaterThanOrEqual(2);
  });

  it("still rejects a run with no session at all", async () => {
    authState.userId = null;
    const fake = makeFakeDb({});
    await expect(
      handlerOf(survivalSessions.startDailyGame)({ db: fake.db }, {}),
    ).rejects.toThrow(/not authenticated/i);
  });

  it("serves every player the same frozen run and enforces one attempt per day", async () => {
    authState.userId = "user_1";
    const fake = makeFakeDb({
      user_1: FULL_USER,
      user_2: { ...FULL_USER, username: "user_2" },
    });

    const first = (await handlerOf(survivalSessions.startDailyGame)(
      { db: fake.db },
      {},
    )) as { challenge: { initials: string }; resumed: boolean };
    expect(first.resumed).toBe(false);
    expect(first.challenge.initials.length).toBeGreaterThanOrEqual(2);

    // The generated queue is frozen on ONE dailyChallenges row with 10 rounds.
    const rows = [...fake.docs.values()].filter(
      (d) => d.mode === "survival" && Array.isArray(d.survivalChallenges),
    );
    expect(rows).toHaveLength(1);
    const queue = rows[0].survivalChallenges as Array<{ initials: string }>;
    expect(queue).toHaveLength(10);
    expect(first.challenge.initials).toBe(queue[0].initials);

    // A second player faces the exact same round 1.
    authState.userId = "user_2";
    const second = (await handlerOf(survivalSessions.startDailyGame)(
      { db: fake.db },
      {},
    )) as { challenge: { initials: string } };
    expect(second.challenge.initials).toBe(queue[0].initials);

    // user_2 finished their session (simulate gameOver) — replay is refused.
    const session2 = [...fake.docs.entries()].find(
      ([, d]) => d._table === undefined && d.dailyDate && d.userId === "user_2",
    );
    // (sessions were inserted by the handler; find via dailyAttemptId link)
    const attempt2 = [...fake.docs.values()].find(
      (d) => d.userId === "user_2" && d.mode === "survival" && "completed" in d,
    )!;
    await fake.db.patch(String(attempt2._id), { completed: true });
    await expect(
      handlerOf(survivalSessions.startDailyGame)({ db: fake.db }, {}),
    ).rejects.toThrow(/already attempted/i);
    void session2;
  });

  it("a death BANKS the score into the attempt; the run completes, never forfeits", async () => {
    authState.userId = "user_1";
    const fake = makeFakeDb({ user_1: FULL_USER });
    const start = (await handlerOf(survivalSessions.startDailyGame)(
      { db: fake.db },
      {},
    )) as { sessionId: string };

    // Drop to the last life with banked points, then commit a wrong guess.
    await fake.db.patch(start.sessionId, { lives: 1, score: 240 });
    const { initials } = (fake.docs.get(start.sessionId) as { currentChallenge: { initials: string } }).currentChallenge;
    const res = (await handlerOf(survivalSessions.submitGuess)(
      { db: fake.db },
      { sessionId: start.sessionId, guess: nobody(initials) },
    )) as { correct: boolean; gameOver: boolean };
    expect(res.correct).toBe(false);
    expect(res.gameOver).toBe(true);

    const attempt = [...fake.docs.values()].find(
      (d) => d.mode === "survival" && "completed" in d,
    )!;
    expect(attempt.completed).toBe(true);
    expect(attempt.forfeited).toBe(false);
    expect(attempt.score).toBe(240);
  });

  // Half of all daily runs used to be thrown away here (Nov–Dec 2026: 309 of
  // 603), on phones that had only shown a message.
  it("leaving the page costs this round's points, never the run", async () => {
    authState.userId = "user_1";
    const fake = makeFakeDb({ user_1: FULL_USER });
    const start = (await handlerOf(survivalSessions.startDailyGame)({ db: fake.db }, {})) as { sessionId: string };
    await fake.db.patch(start.sessionId, { score: 180 });
    const leave = () =>
      handlerOf(survivalSessions.penalizeTabSwitch)({ db: fake.db }, { sessionId: start.sessionId, currentRound: 1 });

    expect(await leave()).toMatchObject({ penalized: true, gameOver: false, lives: 3, potValue: 10 });
    // Again in the same round: nothing more to lose.
    expect(await leave()).toMatchObject({ penalized: false, gameOver: false, lives: 3 });

    expect(fake.docs.get(start.sessionId)).toMatchObject({ gameOver: false, score: 180, lives: 3 });
    const attempt = [...fake.docs.values()].find((d) => d.mode === "survival" && "completed" in d)!;
    expect(attempt).toMatchObject({ completed: false, forfeited: false });
  });

  it("a run left half way waits all day, and home knows it", async () => {
    authState.userId = "user_1";
    const fake = makeFakeDb({ user_1: FULL_USER });
    const start = (await handlerOf(survivalSessions.startDailyGame)({ db: fake.db }, {})) as { sessionId: string };
    await fake.db.patch(start.sessionId, { round: 4, score: 300, expiresAt: Date.now() - 1 });
    const today = { sport: "football", mode: "survival" };
    expect(await handlerOf(dailyChallenge.getAttemptStatus)({ db: fake.db }, today)).toMatchObject({
      resumable: true,
      completed: false,
      score: 300,
    });
    // Unfinished: the answers stay shut.
    expect(await handlerOf(dailyChallenge.getReview)({ db: fake.db }, today)).toBeNull();
    expect(await handlerOf(survivalSessions.startDailyGame)({ db: fake.db }, {})).toMatchObject({ resumed: true, round: 4, score: 300 });
  });

  it("always goes on: three skips are free, each one after that costs a life, and says who it was", async () => {
    authState.userId = "user_1";
    const fake = makeFakeDb({ user_1: FULL_USER });
    const { sessionId } = (await handlerOf(survivalSessions.startDailyGame)({ db: fake.db }, {})) as { sessionId: string };
    const names = ([...fake.docs.values()].find((d) => Array.isArray(d.survivalChallenges))!.survivalChallenges as Array<{ primaryPlayer: string }>).map((c) => c.primaryPlayer);
    const told: unknown[] = [];
    for (let round = 1; round <= 6; round++) {
      const r = (await handlerOf(survivalSessions.skipChallenge)({ db: fake.db }, { sessionId, round })) as Record<string, unknown>;
      told.push([r.skipsLeft, r.lives, r.gameOver, r.passed]);
      // The same tap again takes nothing.
      if (round < 6) expect(await handlerOf(survivalSessions.skipChallenge)({ db: fake.db }, { sessionId, round })).toBeNull();
    }
    expect(told).toEqual([
      [2, 3, false, names[0]],
      [1, 3, false, names[1]],
      [0, 3, false, names[2]],
      [0, 2, false, names[3]],
      [0, 1, false, names[4]],
      [0, 0, true, names[5]],
    ]);
    const attempt = [...fake.docs.values()].find((d) => d.mode === "survival" && "completed" in d)!;
    expect(attempt).toMatchObject({ completed: true, forfeited: false });
  });

  it("a finished run shows every round: what was said, and the player it was", async () => {
    authState.userId = "user_1";
    const fake = makeFakeDb({ user_1: FULL_USER });
    const { sessionId } = (await handlerOf(survivalSessions.startDailyGame)({ db: fake.db }, {})) as { sessionId: string };
    const rounds = [...fake.docs.values()].find((d) => Array.isArray(d.survivalChallenges))!.survivalChallenges as Array<{
      initials: string;
      primaryPlayer: string;
    }>;
    await handlerOf(survivalSessions.submitGuess)({ db: fake.db }, { sessionId, guess: rounds[0].primaryPlayer });
    await handlerOf(survivalSessions.skipChallenge)({ db: fake.db }, { sessionId });
    await fake.db.patch(sessionId, { lives: 1 });
    await handlerOf(survivalSessions.submitGuess)({ db: fake.db }, { sessionId, guess: nobody(rounds[2].initials) });

    const review = (await handlerOf(dailyChallenge.getReview)({ db: fake.db }, { sport: "football", mode: "survival" })) as {
      correctCount: number;
      forfeited: boolean;
      items: Array<Record<string, unknown>>;
    };
    expect(review).toMatchObject({ correctCount: 1, forfeited: false });
    expect(review.items).toHaveLength(10);
    expect(review.items.slice(0, 4).map((r) => r.outcome)).toEqual(["right", "skip", "wrong", "none"]);
    expect(review.items[2]).toMatchObject({ prompt: rounds[2].initials, answer: rounds[2].primaryPlayer, yours: nobody(rounds[2].initials) });
  });

  it("completeSurvival refuses daily sessions — no ELO from the daily", async () => {
    authState.userId = "user_1";
    const fake = makeFakeDb({
      user_1: { ...FULL_USER, isAnonymous: false },
      session_daily: {
        _table: "survivalSessions",
        userId: "user_1",
        sport: "football",
        score: 300,
        round: 4,
        gameOver: true,
        expiresAt: Date.now() + 60_000,
        dailyDate: "2026-07-07",
      },
    });

    await expect(
      handlerOf(games.completeSurvival)(
        { db: fake.db },
        { sessionId: "session_daily" },
      ),
    ).rejects.toThrow(/not ranked/i);
  });

  it("cash-out (endRun) completes the daily attempt with the banked score", async () => {
    authState.userId = "user_1";
    const fake = makeFakeDb({ user_1: FULL_USER });
    const start = (await handlerOf(survivalSessions.startDailyGame)(
      { db: fake.db },
      {},
    )) as { sessionId: string };
    await fake.db.patch(start.sessionId, { score: 120 });

    const res = (await handlerOf(survivalSessions.endRun)(
      { db: fake.db },
      { sessionId: start.sessionId },
    )) as { gameOver: boolean; score: number };
    expect(res.gameOver).toBe(true);
    expect(res.score).toBe(120);

    const attempt = [...fake.docs.values()].find(
      (d) => d.mode === "survival" && "completed" in d,
    )!;
    expect(attempt.completed).toBe(true);
    expect(attempt.forfeited).toBe(false);
    expect(attempt.score).toBe(120);
  });
});
