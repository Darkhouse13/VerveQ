/**
 * The questions a room can ask, per subject: ids only, easiest first. Written
 * from quizQuestions once a day, so that opening a room reads one list and its
 * ten questions instead of the bank. A subject without a list yet is drawn the
 * old way (challengeArenas.ts).
 */
import { internalMutation, type MutationCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import quizEase from "./data/quizEase.json";
import careerRooms from "./data/careerRooms.json";
import { ARENA_SELECTABLE_CATEGORIES, hasQuestionImage, poolSourceOf } from "./challengeArenas";

const EASE = quizEase as Record<string, number>;
const CAREER_EASE = new Map(careerRooms.map((q) => [q.checksum, q.ease]));
/** A photo fewer people know is a blind guess, and it takes a place meant to be easy. */
const PICTURE_FROM = 70;
const BY_LABEL: Record<string, number> = { easy: 75, intermediate: 55, hard: 35 };

export function poolOf(category: string, questions: readonly Doc<"quizQuestions">[]) {
  const { keep, mixesPictures } = poolSourceOf(category);
  const football = category === "football_quiz";
  const ease = (q: Doc<"quizQuestions">) =>
    football ? EASE[q.checksum] : category === "career_path" ? CAREER_EASE.get(q.checksum) : (BY_LABEL[q.difficulty] ?? 55);
  const ids = (list: Doc<"quizQuestions">[]) =>
    list.sort((a, b) => ease(b)! - ease(a)! || a.checksum.localeCompare(b.checksum)).map((q) => q.checksum);
  const fit = questions.filter((q) => keep(q) && ease(q) !== undefined);
  const pictured = (q: Doc<"quizQuestions">) => mixesPictures && hasQuestionImage(q);
  return {
    words: ids(fit.filter((q) => !pictured(q))),
    pictures: ids(fit.filter((q) => pictured(q) && (!football || ease(q)! >= PICTURE_FROM))),
  };
}

async function questionsFor(ctx: Pick<MutationCtx, "db">, category: string) {
  const found: Doc<"quizQuestions">[] = [];
  for (const scope of poolSourceOf(category).scopes) {
    found.push(
      ...(scope.category
        ? await ctx.db
            .query("quizQuestions")
            .withIndex("by_sport_category_checksum", (q) => q.eq("sport", scope.sport).eq("category", scope.category!))
            .collect()
        : await ctx.db
            .query("quizQuestions")
            .withIndex("by_sport_checksum", (q) => q.eq("sport", scope.sport))
            .collect()),
    );
  }
  return found;
}

/**
 * Career Path's room questions come from the file that ships with the code. A
 * player who has left it keeps his row, for a room being played, but is no
 * longer in the pool.
 */
export async function bringCareerRooms(ctx: Pick<MutationCtx, "db">) {
  const kept = new Map((await questionsFor(ctx, "career_path")).map((q) => [q.checksum, q]));
  for (const { checksum, question, options, correctAnswer, ease } of careerRooms) {
    const doc = {
      question,
      options,
      correctAnswer,
      difficulty: ease >= 45 ? ("easy" as const) : ease >= 28 ? ("intermediate" as const) : ("hard" as const),
    };
    const old = kept.get(checksum);
    if (!old) {
      await ctx.db.insert("quizQuestions", {
        ...doc,
        sport: "career_path",
        category: "career_path",
        checksum,
        bucket: "career_path",
        difficultyVotes: 0,
        difficultyScore: 0,
        timesAnswered: 0,
        timesCorrect: 0,
        usageCount: 0,
      });
    } else if (
      old.question !== question ||
      old.correctAnswer !== correctAnswer ||
      old.difficulty !== doc.difficulty ||
      old.options.join("|") !== options.join("|")
    ) {
      await ctx.db.patch(old._id, doc);
    }
  }
}

export const refresh = internalMutation({
  args: { category: v.string() },
  handler: async (ctx, { category }) => {
    if (category === "career_path") await bringCareerRooms(ctx);
    const pool = poolOf(category, await questionsFor(ctx, category));
    const old = await ctx.db
      .query("arenaPools")
      .withIndex("by_category", (q) => q.eq("category", category))
      .first();
    const doc = { category, ...pool, builtAt: Date.now() };
    if (old) await ctx.db.replace(old._id, doc);
    else await ctx.db.insert("arenaPools", doc);
    return { category, words: pool.words.length, pictures: pool.pictures.length };
  },
});

/** One subject per transaction: the general knowledge bank alone is over 3,000 rows. */
export const refreshAll = internalMutation({
  args: {},
  handler: async (ctx) => {
    for (const category of ARENA_SELECTABLE_CATEGORIES) {
      await ctx.scheduler.runAfter(0, internal.arenaPools.refresh, { category });
    }
  },
});
