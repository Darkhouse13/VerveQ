import { clampBoardLimit } from "./lib/boardLimit";
import { mutation, query, type MutationCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import {
  assertSessionUser,
  isBoardEligibleUserDoc,
} from "./lib/authz";
import { assertClientSport } from "./lib/sports";
import quizEase from "./data/quizEase.json";
import { BLITZ_LOOK_BACK_RUNS, planBlitz } from "./lib/quizPick";
import { pickQuestionPool, planQuestionSequence } from "./lib/imageQuestions";
import { internal } from "./_generated/api";
import {
  CATALOG_MAX_AGE_MS,
  catalogAsCandidates,
  claimCatalogRefresh,
  readCatalog,
  toCatalogEntries,
  writeCatalog,
} from "./lib/questionCatalog";
import {
  peekNextPlannedImageUrl,
  resolveQuestionImageUrl,
} from "./lib/questionServe";
import { normalizeAnswer } from "./lib/scoring";
import { advanceStreak, utcDayNumber } from "./lib/streaks";
import { orderAnswerOptions } from "./lib/answerOptions";
import {
  composeLocalizedQuestion,
  fetchQuestionTranslation,
} from "./lib/contentI18n";
import {
  assertStandardMcqQuestion,
  isStandardMcqQuestion,
} from "./lib/mcqEligibility";

type BlitzDifficulty = "easy" | "intermediate";

const BLITZ_DURATION_MS = 60_000; // 60 seconds
const WRONG_PENALTY_MS = 3_000;   // -3s on wrong
const CORRECT_POINTS = 100;
// Clock-skew tolerance for finalizing a run. The client's countdown fires
// `endGame` the instant ITS clock passes `endTimeMs`; if the device clock runs
// ahead of the server's, the server can still read `now < endTimeMs` and would
// otherwise reject the finalize, bouncing the player to the home page instead
// of the results screen. Finalizing a few seconds early is harmless — the score
// is only the sum of answers already locked in, and no points can be earned
// after time is up — so we accept a small grace window.
const FINALIZE_GRACE_MS = 3_000;
// Enough planned questions for any humanly-possible 60s run (a question every
// ~1.5s would be 40). Planning once at start replaces a full-pool collect per
// question — each of those was eating ~0.3s of the run's fixed wall clock.
// getQuestion falls back to the collect path if a run somehow outlives its plan.
const BLITZ_PLANNED_QUESTIONS = 60;

/** One label's playable questions (MCQs only), read in full. */
async function collectBlitzCandidates(ctx: MutationCtx, sport: string, difficulty: BlitzDifficulty = "intermediate") {
  const allQuestions = await ctx.db
    .query("quizQuestions")
    .withIndex("by_sport_difficulty", (q) =>
      q.eq("sport", sport).eq("difficulty", difficulty),
    )
    .collect();
  return allQuestions.filter(isStandardMcqQuestion);
}

/**
 * The same questions from the label's catalog: one small doc instead of every
 * question. No catalog yet → full collect, which also writes it; a stale one is
 * refreshed in the background. Serving re-checks every question, so one removed
 * since the catalog was built is skipped, never served.
 */
async function blitzSlice(ctx: MutationCtx, sport: string, difficulty: BlitzDifficulty) {
  const catalog = await readCatalog(ctx, sport, "quiz", difficulty);
  if (catalog && catalog.entries.length > 0) {
    if (Date.now() - catalog.builtAt > CATALOG_MAX_AGE_MS) {
      await claimCatalogRefresh(ctx, catalog._id);
      await ctx.scheduler.runAfter(0, internal.questionCatalog.rebuildSlice, { sport, mode: "quiz", difficulty });
    }
    return catalogAsCandidates(catalog.entries);
  }
  const entries = toCatalogEntries(await collectBlitzCandidates(ctx, sport, difficulty));
  if (!catalog) await writeCatalog(ctx, sport, "quiz", difficulty, entries);
  return catalogAsCandidates(entries);
}

/** Football climbs from easy to hard (lib/quizPick.ts); the rest is a plain draw. */
async function planBlitzRun(ctx: MutationCtx, sport: string, userId: Id<"users">): Promise<string[]> {
  const middle = await blitzSlice(ctx, sport, "intermediate");
  if (sport === "football") {
    const easy = await blitzSlice(ctx, sport, "easy");
    const lastRuns = await ctx.db
      .query("blitzSessions")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .order("desc")
      .take(BLITZ_LOOK_BACK_RUNS);
    const plan = planBlitz(
      [...easy, ...middle].map((q) => ({ checksum: q.checksum, image: Boolean(q.imageUrl) })),
      quizEase as Record<string, number>,
      lastRuns.flatMap((run) => run.usedChecksums),
      BLITZ_PLANNED_QUESTIONS,
    );
    if (plan) return plan;
  }
  return planQuestionSequence(middle, BLITZ_PLANNED_QUESTIONS);
}

/** The client-facing question payload (correctAnswer/explanation withheld). */
async function buildQuestionPayload(
  ctx: MutationCtx,
  pick: Doc<"quizQuestions">,
  locale: string | undefined,
  nextImageUrl: string | null,
) {
  const imageUrl = await resolveQuestionImageUrl(ctx, pick);

  // Display-translate, grade-canonical (docs/I18N_CONTENT_DESIGN.md): canonical
  // optionValues are submitted; options may be localized labels. For en /
  // untranslated, optionValues === options (no-op). correctAnswer + explanation
  // are withheld until submitAnswer.
  const orderedValues = orderAnswerOptions(pick.options, pick.correctAnswer, pick.checksum);
  const translation = await fetchQuestionTranslation(ctx, pick.checksum, locale);
  const localized = composeLocalizedQuestion(pick, orderedValues, translation);
  return {
    question: localized.question,
    options: localized.options,
    optionValues: localized.optionValues,
    checksum: pick.checksum,
    imageUrl,
    // Warm-the-cache hint for the NEXT planned question's image (null when the
    // next question is text-only). Purely advisory — never displayed directly.
    nextImageUrl,
  };
}

export const start = mutation({
  args: {
    sport: v.string(),
    // When true, the first question ships in this same response (one round
    // trip instead of two before the player sees anything, and the 60s clock
    // anchors right where play actually becomes possible). Optional so the
    // previous bundle's start→getQuestion sequence keeps working during the
    // backend-first deploy window (getQuestion would otherwise reject on the
    // already-set currentChecksum).
    withFirstQuestion: v.optional(v.boolean()),
    locale: v.optional(v.string()),
  },
  handler: async (ctx, { sport, withFirstQuestion, locale }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    // Identity tier: Blitz is casual, keys every write on userId, and never
    // reads username. A silent anonymous session is enough to play.
    await assertSessionUser(ctx, userId);
    assertClientSport(sport);

    const plannedChecksums = await planBlitzRun(ctx, sport, userId);

    let firstQuestion = null;
    let usedChecksums: string[] = [];
    let currentChecksum: string | undefined;
    if (withFirstQuestion && plannedChecksums.length > 0) {
      let firstPick: Doc<"quizQuestions"> | null = null;
      for (const checksum of plannedChecksums.slice(0, 5)) {
        const doc = await ctx.db
          .query("quizQuestions")
          .withIndex("by_checksum", (q) => q.eq("checksum", checksum))
          .first();
        if (doc && doc.sport === sport && isStandardMcqQuestion(doc)) {
          firstPick = doc;
          break;
        }
      }
      if (firstPick) {
        assertStandardMcqQuestion(firstPick);
        usedChecksums = [firstPick.checksum];
        currentChecksum = firstPick.checksum;
        firstQuestion = await buildQuestionPayload(
          ctx,
          firstPick,
          locale,
          await peekNextPlannedImageUrl(ctx, plannedChecksums, usedChecksums),
        );
      }
    }

    // Anchor the clock AFTER planning (and after building the first-question
    // payload) so none of that server work eats play time.
    const now = Date.now();
    const sessionId = await ctx.db.insert("blitzSessions", {
      userId,
      sport,
      score: 0,
      correctCount: 0,
      wrongCount: 0,
      plannedChecksums,
      usedChecksums,
      ...(currentChecksum ? { currentChecksum } : {}),
      gameOver: false,
      startedAt: now,
      endTimeMs: now + BLITZ_DURATION_MS,
    });

    return { sessionId, endTimeMs: now + BLITZ_DURATION_MS, firstQuestion };
  },
});

export const getQuestion = mutation({
  args: { sessionId: v.id("blitzSessions"), locale: v.optional(v.string()) },
  handler: async (ctx, { sessionId, locale }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    const session = await ctx.db.get(sessionId);
    if (!session) throw new Error("Session not found");
    if (session.userId !== userId) {
      throw new Error("Not authorized for this session");
    }
    // Check if time expired
    if (Date.now() >= session.endTimeMs) {
      await ctx.db.patch(sessionId, {
        gameOver: true,
        endedAt: Date.now(),
        currentChecksum: undefined,
      });
      throw new Error("Time expired");
    }
    if (session.gameOver) throw new Error("Game is over");
    if (session.currentChecksum) {
      throw new Error("Answer the current question before requesting another");
    }

    // Serve from the sequence planned at start: one indexed read per question.
    let pick: Doc<"quizQuestions"> | null = null;
    if (session.plannedChecksums) {
      const used = new Set(session.usedChecksums);
      for (const checksum of session.plannedChecksums) {
        if (used.has(checksum)) continue;
        const doc = await ctx.db
          .query("quizQuestions")
          .withIndex("by_checksum", (q) => q.eq("checksum", checksum))
          .first();
        // Skip rows deleted or edited out of eligibility since planning.
        if (!doc || !isStandardMcqQuestion(doc)) continue;
        pick = doc;
        break;
      }
    }

    // Fallback — pre-plan sessions, or a run that outlived its plan: the
    // full-pool draw. (The whole intermediate slice, deliberately NOT a
    // `.take(n)` window — see the git history on the old 200-row cap.)
    if (!pick) {
      const candidates = await collectBlitzCandidates(ctx, session.sport);
      const pool = pickQuestionPool(candidates, session.usedChecksums);

      if (pool.length === 0) {
        await ctx.db.patch(sessionId, {
          gameOver: true,
          endedAt: Date.now(),
          currentChecksum: undefined,
        });
        throw new Error("No more questions");
      }

      pick = pool[Math.floor(Math.random() * pool.length)];
    }
    assertStandardMcqQuestion(pick);

    // Track used checksum
    const usedChecksums = [...session.usedChecksums, pick.checksum];
    await ctx.db.patch(sessionId, {
      usedChecksums,
      currentChecksum: pick.checksum,
    });

    return await buildQuestionPayload(
      ctx,
      pick,
      locale,
      await peekNextPlannedImageUrl(
        ctx,
        session.plannedChecksums,
        usedChecksums,
      ),
    );
  },
});

export const submitAnswer = mutation({
  args: {
    sessionId: v.id("blitzSessions"),
    answer: v.string(),
    checksum: v.optional(v.string()),
    correctAnswer: v.optional(v.string()),
  },
  handler: async (ctx, { sessionId, answer, checksum }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");

    const session = await ctx.db.get(sessionId);
    if (!session) throw new Error("Session not found");
    if (session.userId !== userId) {
      throw new Error("Not authorized for this session");
    }
    if (session.gameOver) {
      return {
        correct: false,
        gameOver: true,
        score: session.score,
        endTimeMs: session.endTimeMs,
        correctAnswer: null as string | null,
        explanation: null as string | null,
      };
    }

    // Only the current server-delivered question is valid.
    if (!session.currentChecksum) {
      throw new Error("No active question for this session");
    }
    if (checksum !== undefined && checksum !== session.currentChecksum) {
      throw new Error("Question not active for this session");
    }
    const activeChecksum = session.currentChecksum;

    const question = await ctx.db
      .query("quizQuestions")
      .withIndex("by_checksum", (q) => q.eq("checksum", activeChecksum))
      .first();
    if (!question) throw new Error("Question not found");

    const isCorrect =
      normalizeAnswer(answer) === normalizeAnswer(question.correctAnswer);
    let { score, correctCount, wrongCount, endTimeMs } = session;

    if (isCorrect) {
      score += CORRECT_POINTS;
      correctCount += 1;
    } else {
      wrongCount += 1;
      endTimeMs -= WRONG_PENALTY_MS;
    }

    const gameOver = Date.now() >= endTimeMs;

    await ctx.db.patch(sessionId, {
      score,
      correctCount,
      wrongCount,
      endTimeMs,
      gameOver,
      currentChecksum: undefined,
      ...(gameOver ? { endedAt: Date.now() } : {}),
    });

    return {
      correct: isCorrect,
      gameOver,
      score,
      endTimeMs,
      correctAnswer: question.correctAnswer,
      explanation: question.explanation ?? null,
    };
  },
});

/** The player's best score in the runs saved before `before`; null when there is none. */
async function bestBefore(ctx: MutationCtx, userId: Id<"users">, sport: string, before: number) {
  // The keenest player has some 370 runs, a few numbers each.
  const runs = await ctx.db.query("blitzScores").withIndex("by_user", (q) => q.eq("userId", userId)).order("desc").take(1000);
  const scores = runs.filter((r) => r.sport === sport && r.playedAt < before).map((r) => r.score);
  return scores.length ? Math.max(...scores) : null;
}

export const endGame = mutation({
  args: { sessionId: v.id("blitzSessions") },
  handler: async (ctx, { sessionId }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    const session = await ctx.db.get(sessionId);
    if (!session) throw new Error("Session not found");
    if (session.userId !== userId) {
      throw new Error("Not authorized for this session");
    }

    if (session.scoreSavedAt) {
      return {
        score: session.score,
        correctCount: session.correctCount,
        wrongCount: session.wrongCount,
        best: await bestBefore(ctx, session.userId, session.sport, session.scoreSavedAt),
      };
    }

    const now = Date.now();

    const timeExpired = now >= session.endTimeMs - FINALIZE_GRACE_MS;
    if (!session.gameOver && !timeExpired) {
      throw new Error("Cannot save an unfinished Blitz session");
    }

    const best = await bestBefore(ctx, session.userId, session.sport, now);

    // Record the run unconditionally. Persistence and PUBLICATION are separate
    // questions (FR-1B Part 4): the row is keyed on userId and belongs to the
    // player the moment they set it, while `getHighScores` decides who is
    // listed. Gating the INSERT on eligibility — as this did — meant an
    // anonymous player's score was thrown away, so claiming a name later had
    // nothing to reveal and the claim prompt would have been a lie.
    await ctx.db.insert("blitzScores", {
      userId: session.userId,
      sport: session.sport,
      score: session.score,
      correctCount: session.correctCount,
      wrongCount: session.wrongCount,
      playedAt: now,
    });

    await ctx.db.patch(sessionId, {
      gameOver: true,
      endedAt: session.endedAt ?? now,
      currentChecksum: undefined,
      scoreSavedAt: now,
    });

    // Count the play: lifetime total (legacy docs without the counter are
    // left alone) and the daily streak (always).
    const user = await ctx.db.get(session.userId);
    if (user) {
      const playPatch = {
        ...(user.totalGames !== undefined
          ? { totalGames: user.totalGames + 1 }
          : {}),
        ...(advanceStreak(user, utcDayNumber(now)) ?? {}),
      };
      if (Object.keys(playPatch).length > 0) {
        await ctx.db.patch(session.userId, playPatch);
      }
    }

    return {
      score: session.score,
      correctCount: session.correctCount,
      wrongCount: session.wrongCount,
      best,
    };
  },
});

export const getHighScores = query({
  args: {
    sport: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, { sport, limit: rawLimit = 20 }) => {
    const limit = clampBoardLimit(rawLimit);
    if (!sport) {
      throw new Error("Sport is required for Blitz leaderboards");
    }

    // `blitzScores` has one row per RUN, so a hot streak by one player would
    // otherwise fill several board slots. Walk the index in score order and
    // keep each user's best run — the board lists users, not runs. Like the
    // ELO board, ordering and ranks are decided here; clients never re-sort.
    // Stream the index and stop at `limit` board rows: a .collect() here read
    // every run ever recorded for the sport on each (reactive) re-run.
    const scores = ctx.db
      .query("blitzScores")
      .withIndex("by_sport_score", (q) => q.eq("sport", sport))
      .order("desc");

    const entries = [];
    const seen = new Set<string>();
    for await (const s of scores) {
      if (entries.length >= limit) break;
      if (seen.has(s.userId)) continue;
      seen.add(s.userId);
      const user = await ctx.db.get(s.userId);
      // Rung 2, not rung 3: Blitz is a casual mode with no ELO, so the board
      // lists everyone who has CLAIMED a name — full accounts and
      // username-only alike. Anonymous users are filtered out here and only
      // here: their runs are written to `blitzScores` normally and start
      // appearing, at the score they already set, the moment they claim.
      if (!isBoardEligibleUserDoc(user)) continue;
      entries.push({
        rank: entries.length + 1,
        userId: s.userId,
        username: user?.username ?? "Unknown",
        score: s.score,
        correctCount: s.correctCount,
        wrongCount: s.wrongCount,
        playedAt: s.playedAt,
      });
    }

    return { entries, totalEntries: entries.length };
  },
});
