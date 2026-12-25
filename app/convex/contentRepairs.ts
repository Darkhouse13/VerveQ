import { v } from "convex/values";
import { internalMutation } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";

/**
 * Hand-run repairs of game content (npx convex run, never public). Each change
 * states what the live row must look like first: a row that has moved on is
 * skipped and reported, and nothing is written unless `apply` is true.
 * Only content tables are reachable; accounts, sessions and scores are not.
 */
const contentTable = v.union(
  v.literal("sportsPlayers"),
  v.literal("sportsTeams"),
  v.literal("verveGridBoards"),
  v.literal("drawCards"),
  v.literal("higherLowerFacts"),
  v.literal("higherLowerPools"),
  v.literal("quizQuestions"),
  v.literal("quizQuestionTranslations"),
);
type ContentId = Id<"sportsPlayers"> | Id<"verveGridBoards"> | Id<"drawCards">;

/** The same value whatever order its keys come back in. */
function same(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((x, i) => same(x, b[i]));
  }
  if (a && b && typeof a === "object" && typeof b === "object") {
    const keys = Object.keys(a);
    return (
      keys.length === Object.keys(b).length &&
      keys.every((k) => same((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
    );
  }
  return a === b;
}

export const patchRows = internalMutation({
  args: {
    table: contentTable,
    rows: v.array(v.object({ id: v.string(), expect: v.any(), set: v.any() })),
    apply: v.boolean(),
  },
  handler: async (ctx, { table, rows, apply }) => {
    const skipped: { id: string; reason: string }[] = [];
    let changed = 0;
    for (const { id, expect, set } of rows) {
      const rowId = ctx.db.normalizeId(table, id);
      const row = rowId && ((await ctx.db.get(rowId)) as Record<string, unknown> | null);
      if (!row) {
        skipped.push({ id, reason: "no such row" });
        continue;
      }
      const moved = Object.keys(expect).find((k) => !same(row[k], expect[k]));
      if (moved) {
        skipped.push({ id, reason: `${moved} is not what was checked` });
        continue;
      }
      if (apply) await ctx.db.patch(rowId as ContentId, set);
      changed += 1;
    }
    return { applied: apply, changed, skipped };
  },
});

export const insertRows = internalMutation({
  args: {
    table: v.union(v.literal("sportsPlayers"), v.literal("verveGridBoards")),
    rows: v.array(v.any()),
    apply: v.boolean(),
  },
  handler: async (ctx, { table, rows, apply }) => {
    let added = 0;
    let alreadyThere = 0;
    for (const row of rows) {
      const old = await ctx.db
        .query(table)
        .withIndex("by_external_id", (q) => q.eq("externalId", row.externalId))
        .first();
      if (old) {
        alreadyThere += 1;
        continue;
      }
      if (apply) await ctx.db.insert(table, row);
      added += 1;
    }
    return { applied: apply, added, alreadyThere };
  },
});

export const removeRows = internalMutation({
  args: { table: contentTable, ids: v.array(v.string()), apply: v.boolean() },
  handler: async (ctx, { table, ids, apply }) => {
    let removed = 0;
    for (const id of ids) {
      const rowId = ctx.db.normalizeId(table, id);
      if (!rowId || !(await ctx.db.get(rowId))) continue;
      if (apply) await ctx.db.delete(rowId);
      removed += 1;
    }
    return { applied: apply, removed, notFound: ids.length - removed };
  },
});

/** Where to send smaller copies of the question pictures (tools/shrink-pictures.py); `patchRows` then points to them. */
export const pictureUploadUrls = internalMutation({
  args: { count: v.number() },
  handler: async (ctx, { count }) =>
    await Promise.all(Array.from({ length: Math.min(count, 100) }, () => ctx.storage.generateUploadUrl())),
});

const wording = v.object({
  question: v.string(),
  options: v.array(v.string()),
  explanation: v.optional(v.string()),
});

/** A corrected question goes out in every language at once, or not at all. */
export const fixQuestions = internalMutation({
  args: {
    fixes: v.array(
      v.object({
        checksum: v.string(),
        before: v.object({
          question: v.string(),
          options: v.array(v.string()),
          correctAnswer: v.string(),
          explanation: v.optional(v.string()),
        }),
        after: v.object({
          question: v.string(),
          options: v.array(v.string()),
          correctAnswer: v.string(),
          explanation: v.optional(v.string()),
        }),
        translations: v.record(v.string(), wording),
      }),
    ),
    apply: v.boolean(),
  },
  handler: async (ctx, { fixes, apply }) => {
    const skipped: { checksum: string; reason: string }[] = [];
    let changed = 0;
    for (const fix of fixes) {
      const row: Doc<"quizQuestions"> | null = await ctx.db
        .query("quizQuestions")
        .withIndex("by_checksum", (q) => q.eq("checksum", fix.checksum))
        .unique();
      const texts = await ctx.db
        .query("quizQuestionTranslations")
        .withIndex("by_checksum_locale", (q) => q.eq("checksum", fix.checksum))
        .collect();
      const reason = !row
        ? "no such question"
        : row.question !== fix.before.question ||
            row.correctAnswer !== fix.before.correctAnswer ||
            !same(row.options, fix.before.options)
          ? "the live question is not what was checked"
          : !fix.after.options.includes(fix.after.correctAnswer)
            ? "the answer is not one of the options"
            : fix.after.options.length !== row.options.length
              ? "a different number of options"
              : texts.some((t) => fix.translations[t.locale]?.options.length !== row.options.length)
                ? "a language is missing or has other options"
                : null;
      if (reason || !row) {
        skipped.push({ checksum: fix.checksum, reason: reason ?? "no such question" });
        continue;
      }
      if (apply) {
        await ctx.db.patch(row._id, fix.after);
        for (const t of texts) {
          await ctx.db.patch(t._id, { ...fix.translations[t.locale], updatedAt: Date.now() });
        }
      }
      changed += 1;
    }
    return { applied: apply, changed, skipped };
  },
});
