import { query } from "./_generated/server";
import { v } from "convex/values";
import { getTodayUTC } from "./lib/daily";
import { addDaysToDateKey } from "./lib/whosOlderRetention";
import { editionNumberForDate, olderSide, type WhosOlderPlayer } from "./lib/whosOlder";
import { buildDailyPairs } from "./lib/whosOlderDaily";
import { buildDailyBoards, lettersEditionForDate, publicTiles, type MissingLettersPlayer } from "./lib/missingLetters";
import { forgottenEditionForDate, type ForgottenData } from "./lib/forgottenClub";
import { TOP10_ALLTIME_UNTIL, listForDate, placeOf, top10EditionForDate, type Top10Data } from "./lib/top10";
import { fetchQuestionTranslation } from "./lib/contentI18n";
import { publishable } from "./lib/quizArchive";
import { resolveQuestionImageUrl } from "./lib/questionServe";
import whosOlderPlayers from "./data/whos_older_players.json";
import whosOlderMore from "./data/whos_older_more.json";
import lettersPlayers from "./data/missing_letters_players.json";
import lettersMore from "./data/missing_letters_more.json";
import forgottenData from "./data/forgottenClub.json";
import top10Data from "./data/top10.json";

/**
 * Public archive of CLOSED daily quizzes, read at build time by the static SEO
 * layer (app/seo/build.mjs) to publish /football-quiz/<date>/ pages.
 *
 * Only days strictly before today (UTC) are returned: today's quiz is still
 * being played and its answers must never be public. The days and their
 * questions come from the frozen `questionSnapshots`; the wording and the
 * answer are the bank's of today, so a question corrected or taken out of the
 * game is corrected or taken out here too. No user data is read.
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
      let changed = 0;
      for (const s of snapshots) {
        const bank = await ctx.db
          .query("quizQuestions")
          .withIndex("by_checksum", (q) => q.eq("checksum", s.checksum))
          .first();
        const now = publishable(s, bank, s.checksum);
        if (!now || now.changed) changed += 1;
        if (!now) continue;
        questions.push({
          checksum: s.checksum,
          difficulty: bank?.difficulty ?? null,
          question: now.question,
          options: now.options,
          correctAnswer: now.correctAnswer,
          explanation: now.explanation,
          category: s.category,
          // The bank's picture: the same one, in a smaller file since 25 December.
          imageUrl: await resolveQuestionImageUrl(ctx, bank?.imageId ? bank : s),
        });
      }
      if (questions.length > 0) days.push({ date: row.date, questions, changed });
    }
    return { today, days };
  },
});

/** Two reads a question, and a query may do 4,096. */
const MAX_TRANSLATIONS = 400;

/**
 * The game's own French, Spanish or Portuguese of archived questions, for the pages in
 * those languages. `values` are the bank's options, in the same order as the
 * translated `options`: pair by value, a day shows them in another order.
 */
export const quizTranslations = query({
  args: { locale: v.union(v.literal("fr"), v.literal("es"), v.literal("pt")), checksums: v.array(v.string()) },
  handler: async (ctx, { locale, checksums }) => {
    const out = [];
    for (const checksum of checksums.slice(0, MAX_TRANSLATIONS)) {
      const translation = await fetchQuestionTranslation(ctx, checksum, locale);
      const bank = translation && (await ctx.db.query("quizQuestions").withIndex("by_checksum", (q) => q.eq("checksum", checksum)).first());
      if (!bank || bank.options.length !== translation.options.length) continue;
      out.push({ checksum, question: translation.question, values: bank.options, options: translation.options, explanation: translation.explanation ?? null });
    }
    return out;
  },
});

/** Finished runs read per day to say how often each club was named. */
const MAX_FINISHERS = 1000;
/** Fewer runs than this say nothing about how people answer. */
const MIN_FINISHERS = 30;

/**
 * The last week's CLOSED editions of the four daily reel games, with their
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
        pairs: buildDailyPairs(whosOlderPlayers as WhosOlderPlayer[], date, whosOlderMore as WhosOlderPlayer[]).map((pair) => {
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
        boards: buildDailyBoards(lettersPlayers as MissingLettersPlayer[], date, lettersMore as MissingLettersPlayer[]).map((b) => ({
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
    const clubName = (id: string) => data.clubs[id]?.name ?? (data as { extraClubs?: Record<string, { name: string }> }).extraClubs?.[id]?.name ?? id;
    const top10 = dates
      .filter((date) => top10EditionForDate(date) >= 1)
      .map((date) => {
        const list = listForDate(top10Data as unknown as Top10Data, date);
        return {
          date,
          n: top10EditionForDate(date),
          type: list.type,
          comp: list.comp,
          season: list.season ?? null,
          until: list.season ? null : (list.rows[0].y ?? TOP10_ALLTIME_UNTIL),
          rows: list.rows.map((r, i) => ({
            place: placeOf(list.rows, i),
            name: r.c !== undefined ? clubName(r.c) : r.p!,
            clubs: (r.at ?? []).map(clubName),
            n: r.n ?? null,
            year: r.y ?? null,
          })),
        };
      });
    return { today, older, letters, forgotten, top10 };
  },
});
