import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { alreadyAttemptedError } from "./lib/dailyAttemptErrors";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
// The daily is IDENTITY-tier (FR-1B): it is the habit loop, it never writes
// ELO, and every attempt/streak write keys off `userId` alone — no handler
// below reads `username`. So a silently-minted anonymous session may play,
// and the name claim happens after the run as a reward, not before it as a
// toll. Ranked modes keep their full-account gates; public boards keep their
// own rung-2 rule (lib/authz.isBoardEligibleUserDoc), so an anonymous run
// records a real score that simply is not listed until a name is claimed.
import {
  assertSessionUser,
  isSessionUserDoc,
} from "./lib/authz";
import { assertClientSport } from "./lib/sports";
import { ensureDailySurvivalChallenge } from "./survivalSessions";
import {
  getTodayUTC,
  isWorldCupEditionActive,
  isWorldCupThemedQuestion,
  seededShuffle,
} from "./lib/daily";
import { DAILY_SERVE_GRACE_SEC, normalizeAnswer } from "./lib/scoring";
import { resolveQuestionImageUrl } from "./lib/questionServe";
import { recordPlayForStreak } from "./lib/streaks";
import { orderAnswerOptions } from "./lib/answerOptions";
import { questionHasImage } from "./lib/imageQuestions";
import { climb, QUIZ_LOOK_BACK_DAYS } from "./lib/quizPick";
import quizEase from "./data/quizEase.json";
import {
  composeLocalizedQuestion,
  fetchQuestionTranslation,
} from "./lib/contentI18n";
import {
  assertStandardMcqQuestion,
  isStandardMcqQuestion,
} from "./lib/mcqEligibility";
import type { Doc, Id } from "./_generated/dataModel";
import { assertDailyQuestionReadable } from "./lib/dailyQuestionGate";

const DAILY_QUIZ_COUNT = 10;
const MAX_TIME_SEC = 10;
const DAILY_ATTEMPT_TTL_MS = 30 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
// Subjects the daily cron pre-generates a quiz for. "knowledge" was added so
// users who set preferredDailySport: "knowledge" get a ready challenge; the
// per-sport loop try/catches, so a subject short on questions logs "skipped"
// rather than failing the whole cron.
const DAILY_GENERATOR_SPORTS = [
  "football",
  "basketball",
  "tennis",
  "knowledge",
] as const;

type QuizQuestionSnapshot = {
  checksum: string;
  question: string;
  options: string[];
  correctAnswer: string;
  explanation?: string;
  category: string;
  imageId?: Id<"_storage">;
  imageUrl?: string;
};

function snapshotQuestion(question: {
  checksum: string;
  question: string;
  options: string[];
  correctAnswer: string;
  explanation?: string;
  category: string;
  imageId?: Id<"_storage">;
  imageUrl?: string;
}): QuizQuestionSnapshot {
  assertStandardMcqQuestion(question);

  return {
    checksum: question.checksum,
    question: question.question,
    options: orderAnswerOptions(question.options, question.correctAnswer, question.checksum),
    correctAnswer: question.correctAnswer,
    ...(question.explanation ? { explanation: question.explanation } : {}),
    category: question.category,
    ...(question.imageId ? { imageId: question.imageId } : {}),
    // Both image kinds survive the freeze — the serve path falls back
    // imageUrl → imageId, and the cap counted both at generation time.
    ...(question.imageUrl ? { imageUrl: question.imageUrl } : {}),
  };
}

function pickCanonicalChallenge<T extends { createdAt: number; _id: unknown }>(
  challenges: T[],
): T | null {
  if (challenges.length === 0) return null;
  return [...challenges].sort((a, b) => {
    const createdDiff = a.createdAt - b.createdAt;
    if (createdDiff !== 0) return createdDiff;
    return String(a._id).localeCompare(String(b._id));
  })[0];
}

function getChallengeQuestionSnapshot(
  challenge: {
    questionChecksums: string[];
    questionSnapshots?: QuizQuestionSnapshot[];
  },
  questionIndex: number,
): QuizQuestionSnapshot | null {
  const checksum = challenge.questionChecksums[questionIndex];
  if (!checksum) return null;

  const indexed = challenge.questionSnapshots?.[questionIndex];
  if (indexed?.checksum === checksum) return indexed;

  return (
    challenge.questionSnapshots?.find(
      (snapshot) => snapshot.checksum === checksum,
    ) ?? null
  );
}

function getPreviousUTCDate(date: string): string {
  const previous = new Date(date + "T00:00:00Z");
  previous.setUTCDate(previous.getUTCDate() - 1);
  return previous.toISOString().slice(0, 10);
}

function getUTCDateStartMs(date: string): number {
  return Date.parse(date + "T00:00:00Z");
}

function getNextUTCDateStartMs(date: string): number {
  return getUTCDateStartMs(date) + DAY_MS;
}

function getAttemptExpiresAt(attempt: { startedAt: number; expiresAt?: number }) {
  return attempt.expiresAt ?? attempt.startedAt + DAILY_ATTEMPT_TTL_MS;
}

function getAttemptResultCount(attempt: { results?: unknown }) {
  return Array.isArray(attempt.results) ? attempt.results.length : 0;
}

/**
 * An attempt that ran past its TTL after ≥1 answer, on today's daily, stays
 * resumable at the current question (app killed, phone died). Nothing is
 * re-served or reset: answered questions stay answered, and the current
 * question keeps its original start stamp (set when the previous answer
 * landed), so the time away earns no time points — no free thinking time.
 * Only a fresh, unanswered attempt is ever restarted (canRestartAttempt).
 */
export function isResumableExpiredAttempt(
  attempt: { date: string; completed?: boolean; forfeited?: boolean; results?: unknown },
  today: string,
) {
  return (
    !attempt.completed &&
    !attempt.forfeited &&
    getAttemptResultCount(attempt) > 0 &&
    attempt.date === today
  );
}

function getQuestionStartedAts(attempt: {
  questionStartedAts?: number[];
}): number[] {
  return Array.isArray(attempt.questionStartedAts)
    ? attempt.questionStartedAts
    : [];
}

function getDailyQuestionStartedAt(
  attempt: {
    startedAt: number;
    currentQuestionStartedAt?: number;
    questionStartedAts?: number[];
  },
  questionIndex: number,
): number {
  return (
    getQuestionStartedAts(attempt)[questionIndex] ??
    attempt.currentQuestionStartedAt ??
    attempt.startedAt
  );
}

function setDailyQuestionStartedAt(
  attempt: {
    startedAt: number;
    currentQuestionStartedAt?: number;
    questionStartedAts?: number[];
  },
  questionIndex: number,
  startedAt: number,
  nextStartedAt: number,
): number[] {
  const startedAts = [...getQuestionStartedAts(attempt)];
  while (startedAts.length <= questionIndex) {
    startedAts.push(startedAt);
  }
  startedAts[questionIndex] = startedAt;
  startedAts[questionIndex + 1] = nextStartedAt;
  return startedAts;
}

/** A started, unfinished attempt with ≥1 answer that may continue right now. */
function isResumableNow(
  attempt: {
    date: string;
    completed: boolean;
    forfeited: boolean;
    results?: unknown;
    startedAt: number;
    expiresAt?: number;
  },
  now: number,
  today: string,
) {
  if (attempt.completed || attempt.forfeited) return false;
  if (getAttemptResultCount(attempt) === 0) return false;
  return getAttemptExpiresAt(attempt) > now || isResumableExpiredAttempt(attempt, today);
}

function resumeView(attempt: { _id: Id<"dailyAttempts">; results?: unknown; score: number }) {
  const results = Array.isArray(attempt.results) ? attempt.results : [];
  return { attemptId: attempt._id, resumeAt: results.length, results, score: attempt.score };
}

/** The session behind an open Daily Survival attempt. */
async function openSurvivalRun(ctx: QueryCtx, attempt: Doc<"dailyAttempts">) {
  const id = (attempt.results as { sessionId?: Id<"survivalSessions"> } | null)?.sessionId;
  return id ? await ctx.db.get(id) : null;
}

function canRestartAttempt(
  attempt: {
    completed: boolean;
    forfeited: boolean;
    results?: unknown;
    startedAt: number;
    expiresAt?: number;
  },
) {
  if (attempt.completed || attempt.forfeited) return false;
  // Only an attempt with no answers can be restarted. An expired attempt that
  // has answers is spent: submitAnswer revealed those correctAnswers, so a
  // restart would replay today's quiz with the answer key in hand.
  return getAttemptResultCount(attempt) === 0;
}

// The daily quiz candidate pool + shuffle seed for a given date. Normally the
// FULL intermediate slice for the sport (an old `.take(200)` capped the
// candidate set to the first 200 rows by index order, so the seeded shuffle
// only ever reshuffled that window — and a subject whose standard MCQs sat
// past row 200 could fall short of DAILY_QUIZ_COUNT and get skipped).
//
// During the World Cup edition window (lib/daily.ts) the football daily
// instead draws WC-themed questions across ALL difficulty tiers — any single
// tier's themed slice is too thin — under a distinct seed. Falls back to the
// regular pool if the themed pool ever runs short of a full quiz.
const WORLD_CUP_EDITION_DIFFICULTIES = ["easy", "intermediate", "hard"] as const;

async function collectDailyQuizCandidates(
  ctx: MutationCtx,
  sport: string,
  date: string,
): Promise<{ pool: Doc<"quizQuestions">[]; seed: string }> {
  if (isWorldCupEditionActive(sport, date)) {
    const tiers = await Promise.all(
      WORLD_CUP_EDITION_DIFFICULTIES.map((difficulty) =>
        ctx.db
          .query("quizQuestions")
          .withIndex("by_sport_difficulty", (q) =>
            q.eq("sport", sport).eq("difficulty", difficulty),
          )
          .collect(),
      ),
    );
    const themed = tiers
      .flat()
      .filter((q) => isStandardMcqQuestion(q) && isWorldCupThemedQuestion(q));
    if (themed.length >= DAILY_QUIZ_COUNT) {
      // The themed pool (~147) is small enough that independent daily shuffles
      // repeat questions on back-to-back days — drop yesterday's picks while
      // enough themed questions remain without them, so streak players don't
      // see the same fact two mornings running.
      const previousChallenges = await ctx.db
        .query("dailyChallenges")
        .withIndex("by_date_sport_mode", (q) =>
          q
            .eq("date", getPreviousUTCDate(date))
            .eq("sport", sport)
            .eq("mode", "quiz"),
        )
        .collect();
      const previous = pickCanonicalChallenge(previousChallenges);
      const yesterdays = new Set(previous?.questionChecksums ?? []);
      const fresh = themed.filter((q) => !yesterdays.has(q.checksum));
      return {
        pool: fresh.length >= DAILY_QUIZ_COUNT ? fresh : themed,
        seed: `${date}-${sport}-quiz-wc26`,
      };
    }
  }

  const questions = await ctx.db
    .query("quizQuestions")
    .withIndex("by_sport_difficulty", (q) =>
      q.eq("sport", sport).eq("difficulty", "intermediate"),
    )
    .collect();
  return {
    pool: questions.filter(isStandardMcqQuestion),
    seed: `${date}-${sport}-quiz`,
  };
}

/** The day's questions: football climbs from easy to hard (lib/quizPick.ts); the rest draw at random. */
async function pickDailyQuiz(ctx: MutationCtx, sport: string, date: string) {
  if (sport === "football" && !isWorldCupEditionActive(sport, date)) {
    const tiers = await Promise.all(
      (["easy", "intermediate", "hard"] as const).map((difficulty) =>
        ctx.db
          .query("quizQuestions")
          .withIndex("by_sport_difficulty", (q) => q.eq("sport", sport).eq("difficulty", difficulty))
          .collect(),
      ),
    );
    const since = new Date(getUTCDateStartMs(date) - QUIZ_LOOK_BACK_DAYS * DAY_MS).toISOString().slice(0, 10);
    const recent = await ctx.db
      .query("dailyChallenges")
      .withIndex("by_date_sport_mode", (q) => q.gte("date", since))
      .collect();
    const asked = new Map<string, string>();
    for (const c of recent) {
      if (c.sport !== sport || c.mode !== "quiz") continue;
      for (const checksum of c.questionChecksums) if (c.date > (asked.get(checksum) ?? "")) asked.set(checksum, c.date);
    }
    const ten = climb(
      seededShuffle(tiers.flat().filter(isStandardMcqQuestion), `${date}-${sport}-quiz-climb`),
      quizEase as Record<string, number>,
      (checksum) => asked.get(checksum) ?? "",
    );
    if (ten) return ten;
  }

  const MAX_IMAGE_QUESTIONS = 2;
  const { pool, seed } = await collectDailyQuizCandidates(ctx, sport, date);
  const shuffled = seededShuffle(pool, seed);
  const selected: typeof shuffled = [];
  let imageCount = 0;
  for (const question of shuffled) {
    if (selected.length >= DAILY_QUIZ_COUNT) break;
    const lastWasImage =
      selected.length > 0 && questionHasImage(selected[selected.length - 1]);
    if (questionHasImage(question)) {
      if (imageCount >= MAX_IMAGE_QUESTIONS || lastWasImage) continue;
      imageCount++;
    }
    selected.push(question);
  }
  return selected;
}

async function getOrCreateDailyQuizChallenge(
  ctx: MutationCtx,
  sport: string,
) {
  const mode = "quiz" as const;
  const date = getTodayUTC();

  const existingChallenges = await ctx.db
    .query("dailyChallenges")
    .withIndex("by_date_sport_mode", (q) =>
      q.eq("date", date).eq("sport", sport).eq("mode", mode),
    )
    .collect();

  const existing = pickCanonicalChallenge(existingChallenges);
  if (existing) {
    for (const duplicate of existingChallenges) {
      if (duplicate._id !== existing._id) {
        await ctx.db.delete(duplicate._id);
      }
    }
    return existing;
  }

  const selected = await pickDailyQuiz(ctx, sport, date);

  if (selected.length < DAILY_QUIZ_COUNT) {
    throw new Error(
      `Not enough daily quiz questions available for ${sport}: ${selected.length}/${DAILY_QUIZ_COUNT}`,
    );
  }

  const id = await ctx.db.insert("dailyChallenges", {
    date,
    sport,
    mode,
    questionChecksums: selected.map((question) => question.checksum),
    questionSnapshots: selected.map(snapshotQuestion),
    createdAt: Date.now(),
  });

  const challenges = await ctx.db
    .query("dailyChallenges")
    .withIndex("by_date_sport_mode", (q) =>
      q.eq("date", date).eq("sport", sport).eq("mode", mode),
    )
    .collect();
  const canonical = pickCanonicalChallenge(challenges);
  for (const duplicate of challenges) {
    if (canonical && duplicate._id !== canonical._id) {
      await ctx.db.delete(duplicate._id);
    }
  }

  return canonical ?? (await ctx.db.get(id));
}

// ── Queries ──

export const getOrCreateChallenge = mutation({
  args: {
    sport: v.string(),
    mode: v.literal("quiz"),
  },
  handler: async (ctx, { sport }) => {
    assertClientSport(sport);
    return await getOrCreateDailyQuizChallenge(ctx, sport);
  },
});

export const generateTodaysChallenges = internalMutation({
  args: {},
  handler: async (ctx) => {
    const generated = [];
    for (const sport of DAILY_GENERATOR_SPORTS) {
      try {
        const challenge = await getOrCreateDailyQuizChallenge(ctx, sport);
        generated.push({
          sport,
          challengeId: challenge?._id ?? null,
          questionCount: challenge?.questionChecksums.length ?? 0,
          status: "generated",
        });
      } catch (error) {
        generated.push({
          sport,
          challengeId: null,
          questionCount: 0,
          status: "skipped",
          reason: error instanceof Error ? error.message : "Unknown error",
        });
      }
    }
    // Daily Survival (football-only): pre-generate the shared 10-round queue
    // so the first player of the day doesn't pay the generation write. Safe
    // to race with startDailyGame — both go through the same get-or-create.
    try {
      const survival = await ensureDailySurvivalChallenge(ctx, getTodayUTC());
      generated.push({
        sport: "football-survival",
        challengeId: survival._id,
        questionCount: survival.survivalChallenges?.length ?? 0,
        status: "generated",
      });
    } catch (error) {
      generated.push({
        sport: "football-survival",
        challengeId: null,
        questionCount: 0,
        status: "skipped",
        reason: error instanceof Error ? error.message : "Unknown error",
      });
    }
    return { generated };
  },
});

export const getAttemptStatus = query({
  args: {
    sport: v.string(),
    // quiz + survival share the same attempts table and one-per-day rule;
    // the handler is mode-generic (it only filters the index).
    mode: v.union(v.literal("quiz"), v.literal("survival")),
  },
  handler: async (ctx, { sport, mode }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    if (!isSessionUserDoc(await ctx.db.get(userId))) return null;

    const date = getTodayUTC();
    const attempt = await ctx.db
      .query("dailyAttempts")
      .withIndex("by_user_date_sport_mode", (q) =>
        q
          .eq("userId", userId)
          .eq("date", date)
          .eq("sport", sport)
          .eq("mode", mode),
      )
      .first();

    if (!attempt) return null;
    if (mode === "survival" && !attempt.completed && !attempt.forfeited) {
      // Left half way: it waits until the day is over.
      const session = await openSurvivalRun(ctx, attempt);
      if (!session) return null;
      return {
        attemptId: attempt._id,
        score: session.score,
        completed: session.gameOver,
        forfeited: false,
        resumable: !session.gameOver,
        answeredCount: session.dailyLog?.length ?? 0,
        results: attempt.results,
        startedAt: attempt.startedAt,
        expiresAt: session.expiresAt,
        resetAt: getNextUTCDateStartMs(date),
      };
    }
    if (canRestartAttempt(attempt)) return null;

    return {
      attemptId: attempt._id,
      score: attempt.score,
      completed: attempt.completed,
      forfeited: attempt.forfeited,
      // Mid-run and continuable: clients resume it (startAttempt returns the
      // position) instead of showing "already played".
      resumable: isResumableNow(attempt, Date.now(), date),
      answeredCount: getAttemptResultCount(attempt),
      results: attempt.results,
      startedAt: attempt.startedAt,
      expiresAt: getAttemptExpiresAt(attempt),
      resetAt: getNextUTCDateStartMs(date),
    };
  },
});

type ReviewItem = {
  /** The question, or the initials on the board. */
  prompt: string;
  /** The right answer, in the player's language. */
  answer: string;
  /** What the player said; null when they said nothing. */
  yours: string | null;
  outcome: "right" | "wrong" | "skip" | "none";
  points: number;
  helped: boolean;
  timeTaken: number | null;
  explanation: string | null;
};

/**
 * Today's finished daily with every answer, for "See your answers". Only the
 * player's own attempt, and only once it is over: before that this is the key.
 */
export const getReview = query({
  args: {
    sport: v.string(),
    mode: v.union(v.literal("quiz"), v.literal("survival")),
    locale: v.optional(v.string()),
  },
  handler: async (ctx, { sport, mode, locale }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const date = getTodayUTC();
    const attempt = await ctx.db
      .query("dailyAttempts")
      .withIndex("by_user_date_sport_mode", (q) =>
        q.eq("userId", userId).eq("date", date).eq("sport", sport).eq("mode", mode),
      )
      .first();
    if (!attempt) return null;
    if (!attempt.completed && !attempt.forfeited) return null;

    const challenge = pickCanonicalChallenge(
      await ctx.db
        .query("dailyChallenges")
        .withIndex("by_date_sport_mode", (q) => q.eq("date", date).eq("sport", sport).eq("mode", mode))
        .collect(),
    );
    if (!challenge) return null;

    const items: ReviewItem[] = [];
    let correctCount = 0;
    let rounds = 0;
    if (mode === "survival") {
      const kept = attempt.results as {
        rounds?: number;
        correctCount?: number;
        log?: Doc<"survivalSessions">["dailyLog"];
      } | null;
      const log = kept?.log ?? [];
      rounds = kept?.rounds ?? log.length;
      correctCount = kept?.correctCount ?? 0;
      (challenge.survivalChallenges ?? []).forEach((round, i) => {
        const mine = log[i];
        items.push({
          prompt: round.initials,
          answer: round.primaryPlayer ?? round.validPlayers[0] ?? "",
          yours: mine?.answer ?? null,
          outcome: mine?.outcome ?? "none",
          points: mine?.points ?? 0,
          helped: mine?.helped ?? false,
          timeTaken: null,
          explanation: null,
        });
      });
    } else {
      const rows = (Array.isArray(attempt.results) ? attempt.results : []) as Array<{
        correct: boolean;
        timeTaken: number;
        score: number;
        answer?: string;
      }>;
      correctCount = rows.filter((r) => r.correct).length;
      rounds = rows.length;
      for (const [i, checksum] of challenge.questionChecksums.entries()) {
        const live = await ctx.db
          .query("quizQuestions")
          .withIndex("by_checksum", (q) => q.eq("checksum", checksum))
          .first();
        const question = getChallengeQuestionSnapshot(challenge, i) ?? (live ? snapshotQuestion(live) : null);
        if (!question) continue;
        const translation = live ? await fetchQuestionTranslation(ctx, checksum, locale) : null;
        const local =
          translation && live
            ? composeLocalizedQuestion(
                { question: live.question, options: live.options, explanation: live.explanation },
                question.options,
                translation,
              )
            : null;
        const say = (option: string) => {
          const at = question.options.findIndex((o) => normalizeAnswer(o) === normalizeAnswer(option));
          return local?.options[at] ?? option;
        };
        const mine = rows[i];
        items.push({
          prompt: local?.question ?? question.question,
          answer: say(question.correctAnswer),
          yours: mine?.answer ? say(mine.answer) : mine?.correct ? say(question.correctAnswer) : null,
          outcome: mine ? (mine.correct ? "right" : "wrong") : "none",
          points: mine?.score ?? 0,
          helped: false,
          timeTaken: mine?.timeTaken ?? null,
          explanation: local?.explanation ?? question.explanation ?? null,
        });
      }
    }
    return { score: attempt.score, forfeited: attempt.forfeited, correctCount, rounds, items };
  },
});

export const startAttempt = mutation({
  args: {
    sport: v.string(),
    mode: v.literal("quiz"),
  },
  handler: async (ctx, { sport, mode }) => {
    assertClientSport(sport);

    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    await assertSessionUser(ctx, userId);

    const date = getTodayUTC();
    const now = Date.now();

    const previousDate = getPreviousUTCDate(date);
    const previousAttempt = await ctx.db
      .query("dailyAttempts")
      .withIndex("by_user_date_sport_mode", (q) =>
        q
          .eq("userId", userId)
          .eq("date", previousDate)
          .eq("sport", sport)
          .eq("mode", mode),
      )
      .first();

    if (
      previousAttempt &&
      getAttemptExpiresAt(previousAttempt) > now &&
      !previousAttempt.forfeited &&
      getAttemptResultCount(previousAttempt) > 0
    ) {
      throw new Error("Previous daily attempt is still active");
    }
    if (
      previousAttempt?.completedAt &&
      previousAttempt.completedAt >= getUTCDateStartMs(date)
    ) {
      throw new Error("Previous daily attempt completed after today's reset");
    }

    // Check for existing attempt
    const existing = await ctx.db
      .query("dailyAttempts")
      .withIndex("by_user_date_sport_mode", (q) =>
        q
          .eq("userId", userId)
          .eq("date", date)
          .eq("sport", sport)
          .eq("mode", mode),
      )
      .first();

    if (existing) {
      // Mid-run with ≥1 answer (app killed, other device): continue where it
      // stands. Nothing is reset or re-revealed; the current question keeps
      // the clock submitAnswer stamped.
      if (isResumableNow(existing, now, date)) {
        return resumeView(existing);
      }
      if (!canRestartAttempt(existing)) {
        throw alreadyAttemptedError();
      }
      // Still live and unanswered (refresh / app restart on question 1):
      // resume it with its original clock. Resetting here would let a player
      // read question 1, restart, and answer it on a fresh timer.
      if (getAttemptExpiresAt(existing) > now) {
        return resumeView(existing);
      }

      // Expired with question 1 served but never answered. A fresh clock on
      // the same question would be free thinking time, so question 1 is
      // recorded as a timeout (0 points, wrong) and the run continues at
      // question 2 on a fresh clock. (Question 1 is served the moment the
      // attempt starts — clients read it straight after startAttempt — so an
      // expired attempt is treated as served.)
      const q1StartedAt = getDailyQuestionStartedAt(existing, 0);
      const timedOut = { correct: false, timeTaken: MAX_TIME_SEC, score: 0, timedOut: true };
      await ctx.db.patch(existing._id, {
        score: 0,
        results: [timedOut],
        completedAt: undefined,
        currentQuestionStartedAt: now,
        questionStartedAts: [q1StartedAt, now],
        expiresAt: now + DAILY_ATTEMPT_TTL_MS,
      });
      return { attemptId: existing._id, resumeAt: 1, results: [timedOut], score: 0 };
    }

    const attemptId = await ctx.db.insert("dailyAttempts", {
      userId,
      date,
      sport,
      mode,
      score: 0,
      completed: false,
      forfeited: false,
      results: [],
      startedAt: now,
      expiresAt: now + DAILY_ATTEMPT_TTL_MS,
      currentQuestionStartedAt: now,
      questionStartedAts: [now],
    });

    return { attemptId, resumeAt: 0, results: [], score: 0 };
  },
});

export const getQuestion = query({
  args: {
    attemptId: v.id("dailyAttempts"),
    questionIndex: v.number(),
    locale: v.optional(v.string()),
  },
  handler: async (ctx, { attemptId, questionIndex, locale }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    await assertSessionUser(ctx, userId);
    const attempt = await ctx.db.get(attemptId);
    if (!attempt) throw new Error("Attempt not found");
    if (attempt.userId !== userId) {
      throw new Error("Not authorized for this attempt");
    }
    if (attempt.forfeited) {
      throw new Error("Attempt already finished");
    }
    // The tenth answer closes the attempt while its question is still on the
    // screen: a finished quiz goes on serving the questions it was asked.
    if (
      !attempt.completed &&
      Date.now() > getAttemptExpiresAt(attempt) &&
      !isResumableExpiredAttempt(attempt, getTodayUTC())
    ) {
      throw new Error("Attempt expired");
    }

    const challenges = await ctx.db
      .query("dailyChallenges")
      .withIndex("by_date_sport_mode", (q) =>
        q
          .eq("date", attempt.date)
          .eq("sport", attempt.sport)
          .eq("mode", attempt.mode),
      )
      .collect();

    // Only an answered question or the current one may be read. Serving
    // ahead of progress would hand the whole daily to the client at the start
    // (every question readable before its clock runs). The current question's
    // clock starts when the previous answer lands (submitAnswer), so reading
    // it early — e.g. prefetching during the reveal — never buys free time.
    assertDailyQuestionReadable(attempt.results, questionIndex);

    const challenge = pickCanonicalChallenge(challenges);
    if (!challenge) throw new Error("Challenge not found");

    const checksum = challenge.questionChecksums[questionIndex];
    if (!checksum) throw new Error("Question index out of range");

    const snapshot = getChallengeQuestionSnapshot(challenge, questionIndex);
    const liveQuestion = snapshot
      ? null
      : await ctx.db
          .query("quizQuestions")
          .withIndex("by_checksum", (q) => q.eq("checksum", checksum))
          .first();
    if (!snapshot && !liveQuestion) throw new Error("Question not found");
    const question = snapshot ?? snapshotQuestion(liveQuestion);
    assertStandardMcqQuestion(question);

    const imageUrl = await resolveQuestionImageUrl(ctx, question);

    // Display-translate, grade-canonical (docs/I18N_CONTENT_DESIGN.md). The
    // snapshot's options are canonical English already in display order, so they
    // ARE the submitted optionValues; the canonical row gives the unordered
    // option list needed to map them to the aligned translation. For en /
    // untranslated, options === optionValues (no-op). correctAnswer +
    // explanation are revealed by submitAnswer after the server validates.
    let displayQuestion = question.question;
    let displayOptions = question.options;
    const translation = await fetchQuestionTranslation(
      ctx,
      question.checksum,
      locale,
    );
    if (translation) {
      const canonical = await ctx.db
        .query("quizQuestions")
        .withIndex("by_checksum", (q) => q.eq("checksum", question.checksum))
        .first();
      if (canonical) {
        const localized = composeLocalizedQuestion(
          {
            question: canonical.question,
            options: canonical.options,
            explanation: canonical.explanation,
          },
          question.options,
          translation,
        );
        displayQuestion = localized.question;
        displayOptions = localized.options;
      }
    }
    return {
      question: displayQuestion,
      options: displayOptions,
      optionValues: question.options,
      checksum: question.checksum,
      category: question.category,
      imageUrl,
      questionStartedAt: getDailyQuestionStartedAt(attempt, questionIndex),
    };
  },
});

export const submitAnswer = mutation({
  args: {
    attemptId: v.id("dailyAttempts"),
    answer: v.string(),
    questionIndex: v.number(),
    correctAnswer: v.optional(v.string()),
    timeTaken: v.optional(v.number()),
  },
  handler: async (ctx, { attemptId, answer, questionIndex }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    await assertSessionUser(ctx, userId);
    const attempt = await ctx.db.get(attemptId);
    if (!attempt) throw new Error("Attempt not found");
    if (attempt.userId !== userId) {
      throw new Error("Not authorized for this attempt");
    }
    // Sent twice (the first reply got lost), the last answer reads back like any other.
    if (attempt.forfeited || (attempt.completed && questionIndex >= getAttemptResultCount(attempt))) {
      throw new Error("Attempt already finished");
    }
    // Past the TTL: a resumable attempt (≥1 answer, today's daily) continues
    // with a fresh TTL; anything else is spent.
    const expired = !attempt.completed && Date.now() > getAttemptExpiresAt(attempt);
    const resumed = expired && isResumableExpiredAttempt(attempt, getTodayUTC());
    if (expired && !resumed) {
      await ctx.db.patch(attemptId, {
        forfeited: true,
        completedAt: Date.now(),
      });
      throw new Error("Attempt expired");
    }

    const results = attempt.results || [];
    if (questionIndex > results.length) {
      throw new Error("Out-of-order question submission");
    }

    const challenges = await ctx.db
      .query("dailyChallenges")
      .withIndex("by_date_sport_mode", (q) =>
        q
          .eq("date", attempt.date)
          .eq("sport", attempt.sport)
          .eq("mode", attempt.mode),
      )
      .collect();
    const challenge = pickCanonicalChallenge(challenges);
    if (!challenge) throw new Error("Challenge not found");

    const checksum = challenge.questionChecksums[questionIndex];
    if (!checksum) throw new Error("Question index out of range");

    const snapshot = getChallengeQuestionSnapshot(challenge, questionIndex);
    const liveQuestion = snapshot
      ? null
      : await ctx.db
          .query("quizQuestions")
          .withIndex("by_checksum", (q) => q.eq("checksum", checksum))
          .first();
    if (!snapshot && !liveQuestion) throw new Error("Question not found");
    const question = snapshot ?? snapshotQuestion(liveQuestion);
    assertStandardMcqQuestion(question);

    if (questionIndex < results.length) {
      const previous = results[questionIndex];
      if (!previous) throw new Error("Previous answer result not found");
      const totalScore = results.reduce(
        (sum: number, r: { score: number }) => sum + r.score,
        0,
      );
      return {
        correct: previous.correct,
        score: previous.score,
        totalScore,
        timeTaken: previous.timeTaken,
        correctAnswer: question.correctAnswer,
        explanation: question.explanation ?? null,
      };
    }

    const isCorrect =
      normalizeAnswer(answer) === normalizeAnswer(question.correctAnswer);
    const now = Date.now();
    const startedAt = getDailyQuestionStartedAt(attempt, questionIndex);
    // The serve grace writes off delivery dead time (the stamp is set when the
    // PREVIOUS answer lands, so the reveal pause and two network legs elapse
    // before the player can read a word) — same rationale as DUEL_GRACE_SEC.
    const timeTaken = Math.max(
      0,
      (now - startedAt) / 1000 - DAILY_SERVE_GRACE_SEC,
    );

    let score = 0;
    if (isCorrect) {
      if (timeTaken <= 1) score = 100;
      else if (timeTaken <= MAX_TIME_SEC)
        score = Math.round(100 * ((MAX_TIME_SEC - timeTaken) / (MAX_TIME_SEC - 1)));
    }

    const newResults = [
      ...results,
      // The pick itself, for "See your answers". Leaving the page submits
      // something that is no option: a miss with no pick.
      {
        correct: isCorrect,
        timeTaken,
        score,
        ...(question.options.includes(answer) ? { answer } : {}),
      },
    ];
    const totalScore = newResults.reduce(
      (sum: number, r: { score: number }) => sum + r.score,
      0,
    );

    // The last answer ends the quiz here, not when the page asks for its result:
    // a player who leaves during the last reveal has finished all the same.
    const last = newResults.length >= DAILY_QUIZ_COUNT;
    await ctx.db.patch(attemptId, {
      results: newResults,
      score: totalScore,
      ...(last ? { completed: true, completedAt: now } : {}),
      ...(resumed ? { expiresAt: now + DAILY_ATTEMPT_TTL_MS } : {}),
      currentQuestionStartedAt: now,
      questionStartedAts: setDailyQuestionStartedAt(
        attempt,
        questionIndex,
        startedAt,
        now,
      ),
    });
    // The daily IS the streak hook: a completed attempt keeps it alive.
    if (last) await recordPlayForStreak(ctx, userId);

    return {
      correct: isCorrect,
      score,
      totalScore,
      timeTaken,
      correctAnswer: question.correctAnswer,
      explanation: question.explanation ?? null,
    };
  },
});

export const forfeit = mutation({
  args: { attemptId: v.id("dailyAttempts") },
  handler: async (ctx, { attemptId }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    await assertSessionUser(ctx, userId);
    const attempt = await ctx.db.get(attemptId);
    if (!attempt) throw new Error("Attempt not found");
    if (attempt.userId !== userId) {
      throw new Error("Not authorized for this attempt");
    }
    if (attempt.completed) throw new Error("Already completed");

    await ctx.db.patch(attemptId, {
      forfeited: true,
      score: 0,
      completedAt: Date.now(),
    });
  },
});

export const completeAttempt = mutation({
  args: { attemptId: v.id("dailyAttempts") },
  handler: async (ctx, { attemptId }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    await assertSessionUser(ctx, userId);
    const attempt = await ctx.db.get(attemptId);
    if (!attempt) throw new Error("Attempt not found");
    if (attempt.userId !== userId) {
      throw new Error("Not authorized for this attempt");
    }
    // submitAnswer closes the quiz on its last answer; asking again changes nothing.
    if (attempt.completed) return { score: attempt.score, results: attempt.results ?? [] };
    if (attempt.forfeited) throw new Error("Attempt forfeited");
    if (
      Date.now() > getAttemptExpiresAt(attempt) &&
      !isResumableExpiredAttempt(attempt, getTodayUTC())
    ) {
      await ctx.db.patch(attemptId, {
        forfeited: true,
        completedAt: Date.now(),
      });
      throw new Error("Attempt expired");
    }
    const results = Array.isArray(attempt.results) ? attempt.results : [];
    if (results.length < DAILY_QUIZ_COUNT) {
      throw new Error("Attempt is not complete");
    }
    const totalScore = results.reduce(
      (sum: number, result: { score?: unknown }) =>
        sum + (typeof result.score === "number" ? result.score : 0),
      0,
    );

    await ctx.db.patch(attemptId, {
      completed: true,
      score: totalScore,
      completedAt: Date.now(),
    });

    // The daily IS the streak hook — a completed attempt keeps it alive.
    await recordPlayForStreak(ctx, userId);

    return { score: totalScore, results };
  },
});
