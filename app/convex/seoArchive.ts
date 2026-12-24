import { query } from "./_generated/server";
import { v } from "convex/values";
import { getTodayUTC } from "./lib/daily";
import { addDaysToDateKey } from "./lib/whosOlderRetention";
import { buildDailyPairs, editionNumberForDate, olderSide, type WhosOlderPlayer } from "./lib/whosOlder";
import { buildDailyBoards, lettersEditionForDate, publicTiles, type MissingLettersPlayer } from "./lib/missingLetters";
import { forgottenEditionForDate, type ForgottenData } from "./lib/forgottenClub";
import { resolveQuestionImageUrl } from "./lib/questionServe";
import whosOlderPlayers from "./data/whos_older_players.json";
import lettersPlayers from "./data/missing_letters_players.json";
import forgottenData from "./data/forgottenClub.json";

/**
 * Public archive of CLOSED daily quizzes, read at build time by the static SEO
 * layer (app/seo/build.mjs) to publish /football-quiz/<date>/ pages.
 *
 * Only days strictly before today (UTC) are returned: today's quiz is still
 * being played and its answers must never be public. The frozen
 * `questionSnapshots` are exactly what players were served that day, so the
 * archive can't drift from the game. No user data is read.
 */
const MAX_DAYS = 400;

export const dailyQuizArchive = query({
  args: { sport: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const sport = args.sport ?? "football";
    const today = getTodayUTC();
    const rows = await ctx.db
      .query("dailyChallenges")
      .withIndex("by_date_sport_mode", (q) => q.lt("date", today))
      .order("desc")
      .filter((q) => q.and(q.eq(q.field("sport"), sport), q.eq(q.field("mode"), "quiz")))
      .take(MAX_DAYS);

    const days = [];
    for (const row of rows) {
      const snapshots = row.questionSnapshots ?? [];
      if (snapshots.length === 0) continue;
      const questions = [];
      for (const s of snapshots) {
        // Difficulty lives on the bank row, not the frozen snapshot.
        const bank = await ctx.db
          .query("quizQuestions")
          .withIndex("by_checksum", (q) => q.eq("checksum", s.checksum))
          .first();
        questions.push({
          difficulty: bank?.difficulty ?? null,
          question: s.question,
          options: s.options,
          correctAnswer: s.correctAnswer,
          explanation: s.explanation ?? null,
          category: s.category,
          imageUrl: await resolveQuestionImageUrl(ctx, s),
        });
      }
      days.push({ date: row.date, questions });
    }
    return { today, days };
  },
});

/** Finished runs read per day to say how often each club was named. */
const MAX_FINISHERS = 1000;
/** Fewer runs than this say nothing about how people answer. */
const MIN_FINISHERS = 30;

/**
 * The last week's CLOSED editions of the three daily reel games, with their
 * answers, for the static search pages (seo/pages/dailies.mjs). Strictly before
 * today (UTC). Only counts of answers are read from players' runs.
 */
export const dailyEditions = query({
  args: {},
  handler: async (ctx) => {
    const today = getTodayUTC();
    const dates = Array.from({ length: 7 }, (_, i) => addDaysToDateKey(today, -(i + 1)));

    const older = dates
      .filter((date) => editionNumberForDate(date) >= 1)
      .map((date) => ({
        date,
        n: editionNumberForDate(date),
        pairs: buildDailyPairs(whosOlderPlayers as WhosOlderPlayer[], date).map((pair) => {
          const side = olderSide(pair);
          const [old, young] = side === "a" ? [pair.a, pair.b] : [pair.b, pair.a];
          return { older: { name: old.name, dob: old.dob }, younger: { name: young.name, dob: young.dob } };
        }),
      }));

    const letters = dates
      .filter((date) => lettersEditionForDate(date) >= 1)
      .map((date) => ({
        date,
        n: lettersEditionForDate(date),
        boards: buildDailyBoards(lettersPlayers as MissingLettersPlayer[], date).map((b) => ({
          tier: b.tier,
          tiles: publicTiles(b).map((c) => c ?? "_").join(""),
          name: b.name,
          nation: b.nation,
        })),
      }));

    const data = forgottenData as unknown as ForgottenData;
    const forgotten = [];
    for (const date of dates) {
      const n = forgottenEditionForDate(date);
      if (n < 1) continue;
      const dealt = await ctx.db
        .query("forgottenClubDays")
        .withIndex("by_date", (q) => q.eq("dateKey", date))
        .first();
      if (!dealt) continue;
      const runs = await ctx.db
        .query("forgottenClubSessions")
        .withIndex("by_kind_date_status", (q) => q.eq("kind", "daily").eq("dateKey", date).eq("status", "completed"))
        .take(MAX_FINISHERS);
      const players = [];
      for (const id of dealt.questionIds) {
        const question = data.questions.find((x) => x.id === id);
        if (!question) continue;
        const named = new Map<string, number>();
        for (const run of runs) {
          const club = run.rounds.find((r) => r.id === id)?.club;
          if (club) named.set(club, (named.get(club) ?? 0) + 1);
        }
        players.push({
          name: [question.first, question.last].filter(Boolean).join(" "),
          clubs: question.clubs.map((c) => ({
            name: data.clubs[c.c]?.name ?? c.c,
            pts: c.pts,
            pct: runs.length >= MIN_FINISHERS ? Math.round((100 * (named.get(c.c) ?? 0)) / runs.length) : null,
          })),
        });
      }
      forgotten.push({ date, n, players });
    }
    return { today, older, letters, forgotten };
  },
});
