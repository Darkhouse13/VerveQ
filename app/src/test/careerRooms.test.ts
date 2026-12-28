/** Career Path in a friends' room (2026-12-28): the clubs in order, ten seconds, four names. */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import rooms from "../../convex/data/careerRooms.json";
import { bringCareerRooms, poolOf } from "../../convex/arenaPools";
import { categoryRoundCapacityFloor } from "../../convex/challengeArenas";
import { clubIsLoan, clubName, type CareerPathClub } from "../../convex/lib/careerPathClubs";
import type { Doc } from "../../convex/_generated/dataModel";
import type { MutationCtx } from "../../convex/_generated/server";
import { arenaQuestionText } from "../lib/arena";
import { friendsBody, friendsFaqs, roomMinutes } from "../../seo/pages/friends.mjs";

type Entry = { id: string; answerName: string; clubs: CareerPathClub[]; sameAs?: string };
const paths = JSON.parse(readFileSync("convex/data/football_career_paths.json", "utf8")) as Entry[];
const line = (e: Entry) => e.clubs.map((c) => clubName(c) + (clubIsLoan(c) ? " (loan)" : "")).join(" → ");

/** The questions table as it stands after a first and a later run. */
function table(rows: Record<string, unknown>[]) {
  const writes = { added: 0, changed: 0 };
  const db = {
    query: () => ({ withIndex: () => ({ collect: async () => rows }) }),
    insert: async (_: string, doc: Record<string, unknown>) => void (writes.added++, rows.push({ ...doc, _id: `id${rows.length}` })),
    patch: async (id: string, doc: Record<string, unknown>) => void (writes.changed++, Object.assign(rows.find((r) => r._id === id)!, doc)),
  };
  return { ctx: { db } as unknown as Pick<MutationCtx, "db">, writes, rows };
}

describe("career paths in a room", () => {
  it("say what the game itself says: run scripts/career-rooms.mts after changing a path", () => {
    const now = new Map<string, Set<string>>();
    for (const e of paths) if (!e.sameAs) now.set(e.answerName, (now.get(e.answerName) ?? new Set()).add(line(e)));
    expect(rooms.filter((q) => !now.get(q.correctAnswer)?.has(q.question)).map((q) => q.correctAnswer)).toEqual([]);
  });

  it("have one right name of four", () => {
    const plain = (e: Entry) => e.clubs.filter((c) => !clubIsLoan(c)).map(clubName).join(">");
    const of = new Map(paths.map((e) => [e.answerName, plain(e)]));
    for (const q of rooms) {
      expect(new Set(q.options).size, q.correctAnswer).toBe(4);
      expect(q.options).toContain(q.correctAnswer);
      expect(q.options.filter((o) => of.get(o) === of.get(q.correctAnswer)), q.question).toEqual([q.correctAnswer]);
    }
  });

  it("do not give the name away in the id a phone could see", () => {
    expect(new Set(rooms.map((q) => q.checksum)).size).toBe(rooms.length);
    expect(rooms.every((q) => /^careerroom_[0-9a-f]{24}$/.test(q.checksum))).toBe(true);
  });

  it("are as many as a room is promised", () => {
    expect(categoryRoundCapacityFloor("career_path")).toBe(rooms.length);
  });

  it("are written once, put right when a path changes, and dealt best known first", async () => {
    const t = table([]);
    await bringCareerRooms(t.ctx);
    expect(t.writes).toEqual({ added: rooms.length, changed: 0 });
    await bringCareerRooms(t.ctx);
    expect(t.writes).toEqual({ added: rooms.length, changed: 0 });
    t.rows[3].question = "An old club";
    await bringCareerRooms(t.ctx);
    expect(t.writes).toEqual({ added: rooms.length, changed: 1 });
    expect(t.rows[3].question).toBe(rooms[3].question);

    const gone = { ...t.rows[0], checksum: "careerroom_gone" };
    const pool = poolOf("career_path", [gone, ...t.rows] as unknown as Doc<"quizQuestions">[]);
    expect(pool.pictures).toEqual([]);
    expect(pool.words).toHaveLength(rooms.length);
    const ease = new Map(rooms.map((q) => [q.checksum, q.ease]));
    expect(pool.words.map((id) => ease.get(id)!)).toEqual(rooms.map((q) => q.ease).sort((a, b) => b - a));
  });

  it("are read in the player's language, with no line that begins with an arrow", () => {
    expect(arenaQuestionText("career_path", "Lille → AC Milan (loan)", "prêt")).toBe("Lille\u00a0→ AC\u00a0Milan\u00a0(prêt)");
    expect(arenaQuestionText("career_path", "Paris Saint-Germain → West Bromwich Albion (loan)", "loan")).toBe(
      "Paris\u00a0Saint-\u2060Germain\u00a0→ West\u00a0Bromwich\u00a0Albion (loan)",
    );
    expect(arenaQuestionText("clubs", "Who won (loan) → ?", "prêt")).toBe("Who won (loan) → ?");
  });

  it("are shown on the friends' pages, with times the room keeps to", () => {
    const server = readFileSync("convex/challengeArenas.ts", "utf8");
    const ms = (name: string) => Number(server.match(new RegExp(`const ${name} = ([\\d_]+)`))![1].replace(/_/g, ""));
    const longest = (rounds: number, per: number) =>
      (ms("COUNTDOWN_MS") + rounds * per * (ms("QUESTION_WINDOW_MS") + ms("REVEAL_WINDOW_MS")) + (rounds - 1) * ms("ROUND_BREAK_MS")) / 60_000;
    for (const [rounds, per] of [[1, 5], [1, 15], [3, 10], [8, 10]]) expect(roomMinutes(rounds, per)).toBe(Math.round(longest(rounds, per)));

    const build = readFileSync("seo/build.mjs", "utf8");
    const names = JSON.parse(build.match(/function roomSamples[\s\S]*?return (\[[^\]]+\])/)![1]) as string[];
    const samples = names.map((name) => rooms.find((q) => q.correctAnswer === name)!);
    expect(samples.every(Boolean)).toBe(true);
    for (const lang of ["en", "fr", "es", "pt"] as const) {
      const html = friendsBody(lang, samples);
      expect(html.match(/seo-pick/g)).toHaveLength(5);
      expect(html).toContain("subject=career_path");
      expect(friendsFaqs(lang)).toHaveLength(4);
    }
  });
});
