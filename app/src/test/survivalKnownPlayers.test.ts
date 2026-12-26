/**
 * Survival asks for players people know, and accepts the legends (2026-12-25).
 * Before: "ZZ" refused Zinedine Zidane, and one round in three had a single
 * accepted answer nobody had heard of.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("@convex-dev/auth/server", () => ({ getAuthUserId: vi.fn(async () => "u1") }));

import known from "../../convex/data/known_players.json";
import { ensureDailySurvivalChallenge, initialsOf, submitGuess } from "../../convex/survivalSessions";
import also from "../../convex/data/survival_also.json";
import { build, buildAlso, initialsOf as builtInitials } from "../../scripts/build-known-players.mjs";

type Row = { date: string; survivalChallenges: Array<{ initials: string; primaryPlayer: string; validPlayers: string[] }> };
const fame = new Map((known as Array<{ name: string; fame?: number }>).map((p) => [p.name, p.fame]));

function ctx(rows: Row[] = []) {
  return {
    db: {
      insert: async (_t: string, doc: Row) => void rows.push({ ...doc, _id: `r${rows.length}` } as never),
      query: () => ({
        withIndex: (_n: string, f: (q: unknown) => unknown) => {
          const want: Record<string, unknown> = {};
          const q = { eq: (k: string, v: unknown) => ((want[k] = v), q) };
          f(q);
          return { collect: async () => rows.filter((r) => r.date === want.date) };
        },
      }),
    },
  };
}

describe("Survival's players", () => {
  it("the list is built from the other games' lists as they are now", () => {
    expect(known).toEqual(build());
    expect(also).toEqual(buildAlso(known));
    for (const p of known) expect(builtInitials(p.name)).toBe(initialsOf(p.name));
  });

  it("a month of daily runs: known names only, easier first, nothing twice in ten days", async () => {
    const rows: Row[] = [];
    for (let d = 1; d <= 30; d++) await ensureDailySurvivalChallenge(ctx(rows) as never, `2027-01-${String(d).padStart(2, "0")}`);
    expect(rows).toHaveLength(30);
    rows.forEach((row, i) => {
      const day = row.survivalChallenges;
      expect(day).toHaveLength(10);
      for (const r of day) {
        expect(fame.get(r.primaryPlayer), r.primaryPlayer).toBeGreaterThan(0);
        expect(r.initials).toMatch(/^[A-Z]{2,3}$/);
      }
      for (const r of day.slice(0, 4)) expect(fame.get(r.primaryPlayer)).toBeLessThanOrEqual(90);
      const lately = rows.slice(Math.max(0, i - 10), i).flatMap((x) => x.survivalChallenges.map((c) => c.initials));
      expect(day.filter((r) => lately.includes(r.initials))).toEqual([]);
    });
  });

  it.each([
    ["ZZ", "Zinedine Zidane"],
    ["TH", "Thierry Henry"],
    ["DM", "maradona"],
    ["JC", "Johan Cruyff"],
    ["RB", "Roberto Baggio"],
    ["MO", "Martin Odegaard"],
    ["GB", "George Best"],
    ["GB", "best"],
    ["HK", "kane"],
    ["LM", "modric"],
    ["AA", "Álvaro Arbeloa"],
    ["PR", "Paolo Rosi"],
    ["DL", "Denis Law"],
    ["TA", "Tony Adams"],
  ])("%s takes %s", async (initials, guess) => {
    const session = {
      _id: "s1",
      userId: "u1",
      sport: "football",
      round: 1,
      score: 0,
      lives: 3,
      usedInitials: [initials],
      gameOver: false,
      expiresAt: Date.now() + 60_000,
      currentChallenge: { initials, round: 1, difficulty: "Easy", validPlayers: ["Nobody Known"], primaryPlayer: "Nobody Known" },
    };
    const run = (submitGuess as unknown as { _handler: (c: unknown, a: unknown) => Promise<{ correct: boolean }> })._handler;
    const res = await run({ db: { get: async () => session, patch: async () => {} } }, { sessionId: "s1", guess });
    expect(res.correct).toBe(true);
  });
});
