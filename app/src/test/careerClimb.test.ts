import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ getAuthUserId: vi.fn(async () => null as string | null) }));
vi.mock("@convex-dev/auth/server", () => auth);

import * as careerPath from "../../convex/careerPath";
import { CLIMB, pickAtStep, stepAfter, tierOf } from "../../convex/lib/careerClimb";

const ease = JSON.parse(readFileSync("convex/data/careerEase.json", "utf8")) as Record<string, number>;
const right = { right: true, helped: false };
const helped = { right: true, helped: true };
const miss = { right: false, helped: false };

describe("which player comes next", () => {
  it("starts at the easiest, goes up one after a right answer and down two after a miss", () => {
    expect(stepAfter([])).toBe(0);
    expect(stepAfter([right, right, right])).toBe(3);
    expect(stepAfter([right, right, right, miss])).toBe(1);
    expect(stepAfter([miss, miss, right])).toBe(1);
    expect(stepAfter([right, right, helped])).toBe(2);
    expect(stepAfter(Array(40).fill(right))).toBe(CLIMB.length - 1);
  });

  it("each step is harder than the one before, touches it, and has plenty of players", () => {
    const entries = careerPath.getCareerPathEntries().filter((e) => !e.sameAs);
    CLIMB.forEach(({ from, to }, i) => {
      expect(entries.filter((e) => ease[e.id] >= from && ease[e.id] <= to).length).toBeGreaterThan(50);
      if (i > 0) {
        expect(from).toBeLessThan(CLIMB[i - 1].from);
        expect(to).toBeGreaterThanOrEqual(CLIMB[i - 1].from);
      }
    });
    expect(CLIMB[CLIMB.length - 1].from).toBe(0);
  });

  it("asks nobody twice while the step has somebody else", () => {
    const people = [{ id: "a" }, { id: "b" }];
    for (const roll of [0, 0.5, 0.99]) {
      expect(pickAtStep(people, () => 80, 0, new Set(["a"]), () => roll).id).toBe("b");
    }
    expect(people).toContainEqual(pickAtStep(people, () => 80, 0, new Set(["a", "b"]), () => 0));
  });

  it("calls a player what he is", () => {
    expect([80, 30, 12, 3].map(tierOf)).toEqual(["easy", "medium", "hard", "impossible"]);
  });
});

type Row = Record<string, unknown>;
function db(rows: Row[]) {
  const asked: { index: string; value: unknown }[] = [];
  return {
    asked,
    query: () => ({
      withIndex: (index: string, by: (q: { eq: (field: string, value: unknown) => unknown }) => unknown) => {
        let field = "", value: unknown;
        by({ eq: (f, v) => ((field = f), (value = v)) });
        asked.push({ index, value });
        return { order: () => ({ take: async (n: number) => rows.filter((r) => r[field] === value).reverse().slice(0, n) }) };
      },
    }),
    insert: async (_table: string, row: Row) => (rows.push({ _id: `run${rows.length}`, ...row }), `run${rows.length - 1}`),
  };
}
const start = (careerPath.startChallenge as unknown as { _handler: (ctx: unknown, args: Row) => Promise<Row> })._handler;

describe("Career Path, one at a time, on the server", () => {
  beforeEach(() => auth.getAuthUserId.mockResolvedValue(null));

  it.each([
    ["an account", "user1", {}],
    ["a guest", null, { guestToken: "a-guest-token-long-enough" }],
  ])("follows %s", async (_who, userId, extra) => {
    auth.getAuthUserId.mockResolvedValue(userId);
    const rows: Row[] = [];
    const table = db(rows);
    const next = async (status: string) => {
      await start({ db: table }, { sport: "football", ...extra });
      const row = rows[rows.length - 1];
      row.status = status;
      return ease[row.entryId as string];
    };
    const got: number[] = [];
    for (let i = 0; i < 6; i++) got.push(await next("correct"));
    got.forEach((e, i) => {
      expect(e).toBeGreaterThanOrEqual(CLIMB[i].from);
      expect(e).toBeLessThanOrEqual(CLIMB[i].to);
    });
    await next("failed"); // step 6: two down
    const after = await next("active"); // left open: says nothing
    expect(after).toBeGreaterThanOrEqual(CLIMB[4].from);
    expect(await next("correct")).toBeGreaterThanOrEqual(CLIMB[4].from);
    expect(new Set(rows.map((r) => r.entryId)).size).toBe(rows.length);
    expect(rows.every((r) => r.difficulty === tierOf(ease[r.entryId as string]))).toBe(true);
  });

  it("an older page that still asks for an easy one gets the same", async () => {
    const rows: Row[] = [];
    await start({ db: db(rows) }, { sport: "football", difficulty: "easy", guestToken: "a-guest-token-long-enough" });
    expect(ease[rows[0].entryId as string]).toBeGreaterThanOrEqual(CLIMB[0].from);
    expect((rows[0].clubs as unknown[]).length).toBeLessThanOrEqual(7);
  });
});
