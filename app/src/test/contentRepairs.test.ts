import { describe, expect, it } from "vitest";
import * as repairs from "../../convex/contentRepairs";

/** Repairs of live content: they refuse a row that is not what was checked, and a dry run writes nothing. */
type Row = Record<string, unknown> & { _id: string };
const run = (fn: unknown, db: unknown, args: unknown) =>
  (fn as { _handler: (ctx: unknown, args: unknown) => Promise<never> })._handler({ db }, args);

function database(tables: Record<string, Row[]>) {
  const all = () => Object.values(tables).flat();
  return {
    normalizeId: (table: string, id: string) => (tables[table]?.some((r) => r._id === id) ? id : null),
    get: async (id: string) => all().find((r) => r._id === id) ?? null,
    patch: async (id: string, set: object) => void Object.assign(all().find((r) => r._id === id)!, set),
    insert: async (table: string, row: object) => void tables[table].push({ _id: `n${tables[table].length}`, ...row }),
    delete: async (id: string) => {
      for (const t of Object.keys(tables)) tables[t] = tables[t].filter((r) => r._id !== id);
    },
    query: (table: string) => ({
      withIndex: (_: string, where: (q: unknown) => unknown) => {
        let hits = tables[table];
        const q = { eq: (k: string, v: unknown) => ((hits = hits.filter((r) => r[k] === v)), q) };
        where(q);
        return { first: async () => hits[0] ?? null, unique: async () => hits[0] ?? null, collect: async () => hits };
      },
    }),
  };
}
const question = () => ({
  quizQuestions: [{ _id: "q", checksum: "c", question: "Old?", options: ["A", "B"], correctAnswer: "A", explanation: "Why" }],
  quizQuestionTranslations: [
    { _id: "f", checksum: "c", locale: "fr", question: "Vieux ?", options: ["A", "B"] },
    { _id: "s", checksum: "c", locale: "es", question: "¿Viejo?", options: ["A", "B"] },
  ],
});
const fix = {
  checksum: "c",
  before: { question: "Old?", options: ["A", "B"], correctAnswer: "A" },
  after: { question: "New?", options: ["A", "C"], correctAnswer: "C" },
  translations: { fr: { question: "Neuf ?", options: ["A", "C"] }, es: { question: "¿Nuevo?", options: ["A", "C"] } },
};

describe("content repairs", () => {
  it("corrects a question in every language at once", async () => {
    const t = question();
    expect(await run(repairs.fixQuestions, database(t), { fixes: [fix], apply: true })).toMatchObject({ changed: 1, skipped: [] });
    expect(t.quizQuestions[0]).toMatchObject({ question: "New?", correctAnswer: "C", explanation: "Why" });
    expect(t.quizQuestionTranslations.map((x) => x.question)).toEqual(["Neuf ?", "¿Nuevo?"]);
  });

  it("writes nothing on a dry run, a moved row, a missing language or an answer that is not an option", async () => {
    const cases = [
      [{ ...fix }, false],
      [{ ...fix, before: { ...fix.before, correctAnswer: "B" } }, true],
      [{ ...fix, translations: { fr: fix.translations.fr } }, true],
      [{ ...fix, after: { ...fix.after, correctAnswer: "Z" } }, true],
    ] as const;
    for (const [f, apply] of cases) {
      const t = question();
      const out = await run(repairs.fixQuestions, database(t), { fixes: [f], apply });
      expect(t).toEqual(question());
      expect(out).toMatchObject(apply ? { changed: 0, skipped: [{ checksum: "c" }] } : { applied: false, changed: 1 });
    }
  });

  it("patches only rows that still look as they were checked", async () => {
    const t = { drawCards: [{ _id: "a", clubs: ["x", "y"] }, { _id: "b", clubs: ["x"] }] };
    const rows = ["a", "b", "gone"].map((id) => ({ id, expect: { clubs: ["x", "y"] }, set: { clubs: ["x"] } }));
    expect(await run(repairs.patchRows, database(t), { table: "drawCards", rows, apply: true })).toMatchObject({
      changed: 1,
      skipped: [{ id: "b" }, { id: "gone" }],
    });
    expect(t.drawCards[0].clubs).toEqual(["x"]);
  });

  it("adds a row once and removes only rows of that table", async () => {
    const t: Record<string, Row[]> = { sportsPlayers: [], verveGridBoards: [{ _id: "old" }], drawCards: [{ _id: "card" }] };
    const db = database(t);
    const args = { table: "sportsPlayers", rows: [{ externalId: "p" }], apply: true };
    expect(await run(repairs.insertRows, db, args)).toMatchObject({ added: 1 });
    expect(await run(repairs.insertRows, db, args)).toMatchObject({ added: 0, alreadyThere: 1 });
    expect(await run(repairs.removeRows, db, { table: "verveGridBoards", ids: ["old", "card"], apply: true })).toMatchObject({ removed: 1, notFound: 1 });
    expect(t.drawCards).toHaveLength(1);
  });
});
