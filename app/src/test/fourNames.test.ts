import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const authMock = vi.hoisted(() => ({ getAuthUserId: vi.fn(async () => null as string | null) }));
vi.mock("@convex-dev/auth/server", () => ({ getAuthUserId: authMock.getAuthUserId }));

import * as careerPath from "../../convex/careerPath";
import { fourNames } from "../../convex/lib/fourNames";
import { namesHim } from "../../convex/lib/careerName";
import { clubIsLoan, clubName } from "../../convex/lib/careerPathClubs";

const ENTRIES = careerPath.getCareerPathEntries().filter((e) => !e.sameAs);
const byName = new Map<string, typeof ENTRIES>();
for (const e of ENTRIES) byName.set(e.answerName, [...(byName.get(e.answerName) ?? []), e]);
const path = new Map(ENTRIES.map((e) => [e, lastingOf(e)]));
const ease = JSON.parse(readFileSync("convex/data/careerEase.json", "utf8")) as Record<string, number>;
const easeOf = (e: { id: string }) => ease[e.id] ?? 28;
function lastingOf(e: { clubs: (typeof ENTRIES)[number]["clubs"] }) {
  return e.clubs.filter((c) => !clubIsLoan(c)).map(clubName).join(">");
}

const handlerOf = (fn: unknown) => (fn as { _handler: (ctx: unknown, args: unknown) => Promise<Record<string, unknown>> })._handler;
const GUEST = "guest-token-for-the-tests";

function memoryDb() {
  const rows = new Map<string, Record<string, unknown>>();
  const table = { withSearchIndex: () => table, withIndex: () => table, order: () => table, take: async () => [] };
  return {
    rows,
    db: {
      query: () => table,
      insert: async (_: string, value: Record<string, unknown>) => {
        const id = `s${rows.size + 1}`;
        rows.set(id, { _id: id, ...value });
        return id;
      },
      get: async (id: string) => rows.get(id) ?? null,
      patch: async (id: string, value: Record<string, unknown>) => void rows.set(id, { ...rows.get(id), ...value }),
    },
  };
}

describe("four names for a career path", () => {
  it("is him and three others for every player, none of whom would pass for him", () => {
    let shared = 0;
    for (const entry of ENTRIES) {
      const names = fourNames(entry, ENTRIES, easeOf, []);
      expect(new Set(names).size, entry.id).toBe(4);
      expect(names).toContain(entry.answerName);
      for (const name of names.filter((n) => n !== entry.answerName)) {
        expect(namesHim(name, entry.answerName, [entry.answerName]).verdict, `${name} for ${entry.answerName}`).toBe("wrong");
        const other = byName.get(name)!;
        expect(other.some((e) => path.get(e) === path.get(entry)), `${name} has the path of ${entry.answerName}`).toBe(false);
        if (other.some((e) => e.clubs.some((c) => entry.clubs.map(clubName).includes(clubName(c))))) shared += 1;
      }
    }
    // Names picked at random would be told apart without knowing any of them.
    expect(shared / (ENTRIES.length * 3)).toBeGreaterThan(0.8);
  });

  it("puts him in any of the four places and leaves out who was tried", () => {
    const at = [0, 0, 0, 0];
    for (let i = 0; i < 800; i++) at[fourNames(ENTRIES[0], ENTRIES, easeOf, []).indexOf(ENTRIES[0].answerName)] += 1;
    expect(Math.min(...at)).toBeGreaterThan(130);
    const tried = fourNames(ENTRIES[0], ENTRIES, easeOf, []).filter((n) => n !== ENTRIES[0].answerName);
    for (let i = 0; i < 50; i++) expect(fourNames(ENTRIES[0], ENTRIES, easeOf, tried).some((n) => tried.includes(n))).toBe(false);
  });
});

describe("asking for them", () => {
  beforeEach(() => authMock.getAuthUserId.mockResolvedValue(null));
  const begin = async (mode: "classic" | "ladder") => {
    const store = memoryDb();
    const { sessionId } = await handlerOf(careerPath.startChallenge)(store, { sport: "football", mode, guestToken: GUEST });
    const row = () => store.rows.get(sessionId as string)!;
    const ask = (guestToken = GUEST) => handlerOf(careerPath.showNames)(store, { sessionId, guestToken });
    const guess = (name: string) => handlerOf(careerPath.submitGuess)(store, { sessionId, guess: name, guestToken: GUEST });
    return { store, row, ask, guess };
  };

  it("costs points once, and says nothing about which one it is", async () => {
    const { row, ask } = await begin("classic");
    const first = await ask();
    expect(Object.keys(first).sort()).toEqual(["names", "score"]);
    expect(first.score).toBe(300);
    expect(await ask()).toEqual(first);
    expect(row().score).toBe(300);
    await expect(ask("somebody-else-entirely")).rejects.toThrow(/authorized/i);
  });

  it("the right one wins what is left; a wrong one ends the path and names him", async () => {
    const right = await begin("classic");
    await right.ask();
    expect(await right.guess(right.row().answerName as string)).toMatchObject({ correct: true, gameOver: true, score: 300 });

    const wrong = await begin("classic");
    const { names } = await wrong.ask();
    const him = wrong.row().answerName as string;
    const other = (names as string[]).find((n) => n !== him)!;
    expect(await wrong.guess(other)).toMatchObject({ correct: false, gameOver: true, score: 0, answerName: him });
    expect(wrong.row().status).toBe("failed");
  });

  it("takes only one of the four", async () => {
    const { ask, guess, row } = await begin("classic");
    await ask();
    await expect(guess("Somebody Else")).rejects.toThrow(/four names/);
    expect(row().status).toBe("active");
  });

  it("in the challenge the next path follows, and not once the clock ran out", async () => {
    const run = await begin("ladder");
    await run.ask();
    expect(await run.guess(run.row().answerName as string)).toMatchObject({ correct: true, score: 300, nextRound: { ladderRound: 2, score: 1000 } });

    const late = await begin("ladder");
    late.row().deadlineAt = Date.now() - 1;
    await expect(late.ask()).rejects.toThrow(/over/);
  });
});
