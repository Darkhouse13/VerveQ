/**
 * The questions of a friends' room (2026-12-26): any question of the subject can
 * come up, easy ones first, and what the players saw lately waits its turn.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { poolOf } from "../../convex/arenaPools";
import { lockRoundQuestionSetsWith } from "../../convex/challengeArenas";
import type { Doc } from "../../convex/_generated/dataModel";
import type { MutationCtx } from "../../convex/_generated/server";

type Q = Doc<"quizQuestions">;
const EASE = JSON.parse(readFileSync("convex/data/quizEase.json", "utf8")) as Record<string, number>;
const isPicture = (id: string) => id.startsWith("img_");

const question = (over: Partial<Q>): Q =>
  ({ sport: "football", category: "clubs", options: ["A", over.correctAnswer ?? "B"], correctAnswer: "B", difficulty: "easy", ...over }) as Q;

/** The bank's real ids, whatever they look like: none begins with "football_". */
const FOOTBALL = Object.keys(EASE).map((checksum, i) =>
  question({ checksum, correctAnswer: `Answer ${i}`, ...(isPicture(checksum) ? { imageId: `file_${i}` as Q["imageId"] } : {}) }),
);

function memory(tables: Record<string, Record<string, unknown>[]>) {
  const query = (name: string) => {
    let rows = [...(tables[name] ?? [])];
    const q = {
      withIndex(_: string, pick: (b: unknown) => unknown) {
        const b = { eq: (k: string, val: unknown) => ((rows = rows.filter((r) => r[k] === val)), b) };
        pick(b);
        return q;
      },
      order: () => q,
      take: async (n: number) => rows.slice(0, n),
      first: async () => rows[0] ?? null,
    };
    return q;
  };
  return { db: { query } } as unknown as Pick<MutationCtx, "db">;
}

const room = (seed: string, seen: string[] = []) => {
  const now = Date.now();
  return lockRoundQuestionSetsWith(
    memory({
      quizQuestions: FOOTBALL as unknown as Record<string, unknown>[],
      arenaPools: [{ category: "football_quiz", ...poolOf("football_quiz", FOOTBALL) }],
      arenaRecentlySeenQuestions: seen.map((checksum, i) => ({ userId: "u", checksum, seenAt: now - 1000 - i })),
    }),
    seed,
    ["u" as never],
    now,
    { rounds: 3, perRound: 10, categories: ["football_quiz", "football_quiz", "football_quiz"] },
    () => undefined,
  );
};

describe("the questions of a room", () => {
  it("leaves out pictures few people know and questions without a figure", () => {
    const pool = poolOf("football_quiz", [...FOOTBALL, question({ checksum: "nobody-knows" })]);
    expect(pool.words).not.toContain("nobody-knows");
    expect(pool.words.length).toBeGreaterThan(800);
    expect(pool.pictures.length).toBeGreaterThan(100);
    expect(pool.pictures.every((id) => EASE[id] >= 70)).toBe(true);
    expect(pool.words.map((id) => EASE[id])).toEqual(pool.words.map((id) => EASE[id]).sort((a, b) => b - a));
  });

  it("climbs from easy to hard, with two pictures a round and nothing twice", async () => {
    const { rounds } = await room("one");
    expect(new Set(rounds.flat()).size).toBe(30);
    for (const round of rounds) {
      expect(round.map(isPicture)).toEqual([false, true, false, false, true, false, false, false, false, false]);
      const words = round.filter((id) => !isPicture(id)).map((id) => EASE[id]);
      expect(words).toEqual([...words].sort((a, b) => b - a));
      expect(words[0]).toBeGreaterThanOrEqual(65);
    }
  });

  it("reaches the whole bank: twenty rooms ask hundreds of questions", async () => {
    const asked = new Set<string>();
    for (let i = 0; i < 20; i++) for (const id of (await room(`room ${i}`)).rounds.flat()) asked.add(id);
    expect(asked.size).toBeGreaterThan(350);
  });

  it("friends who play nine rooms in a row are never asked the same thing twice", async () => {
    let seen: string[] = [];
    for (let i = 0; i < 9; i++) {
      const asked = (await room(`evening ${i}`, seen)).rounds.flat();
      expect(asked.filter((id) => seen.includes(id))).toEqual([]);
      seen = [...asked, ...seen];
    }
  });
});
