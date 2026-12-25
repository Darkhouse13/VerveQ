import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
// IDENTITY-tier, like the other dailies (FR-1B): no ELO, no username read, so
// a silently-minted anonymous session can play straight off a link.
import { assertSessionUser } from "./lib/authz";
import { incrementTotalGames } from "./lib/playCount";
import { getTodayUTC } from "./lib/daily";
import {
  FORGOTTEN_EPOCH_DATE_KEY,
  FORGOTTEN_MAX_SCORE,
  FORGOTTEN_ROUNDS,
  LATE_ALLOWANCE_MS,
  MAX_TRIES,
  answerInTime,
  clockLeftMs,
  forgottenEditionForDate,
  isExpired,
  livePoints,
  pickDay,
  sharePct,
  weekScore,
  weekStart,
  type ForgottenData,
  type ForgottenQuestion,
} from "./lib/forgottenClub";
import { createClubMatcher, type ForgottenKit } from "./lib/clubMatch";
import { addDaysToDateKey, challengeVerdict, isPastEdition } from "./lib/whosOlderRetention";
import { displayName, dailyRun, streakUserIds } from "./lib/dailyGames";
import { readDailyStanding, recordDailyFinish } from "./lib/dailyScoreHistogram";
import rawData from "./data/forgottenClub.json";
import type { Doc, Id } from "./_generated/dataModel";

/**
 * FORGOTTEN CLUB — five players a day, name a club each one played for, the
 * rarer the better. Rules live in lib/forgottenClub.ts; the retention loop
 * (streak, standing, challenge links) is the other dailies'.
 *
 * Server-authoritative, clock included:
 *  - the next player's NAME is not sent before their question is opened, and
 *    opening it starts the server's thirty seconds;
 *  - no reply sent while a question is open says anything about its clubs, not
 *    even how many there are: a miss names only the club the player typed;
 *  - the reveal says how rare the player's OWN club is and how many others
 *    there were, never which: those are published the day after (seo/).
 * What a club is worth starts at our estimate and follows what players answer.
 * Every mutation is safe to repeat: a retried guess on a question already over
 * returns that question's reveal and never touches the next one.
 */

const DATA = rawData as unknown as ForgottenData;
/**
 * The index of every club name costs about 150 ms, and the server loads this
 * file afresh for each call: only a typed answer pays for it.
 */
let matcher: ReturnType<typeof createClubMatcher> | undefined;
const clubNames = () => (matcher ??= createClubMatcher(DATA));

type SessionDoc = Doc<"forgottenClubSessions">;
type Round = SessionDoc["rounds"][number];
type End = NonNullable<Round["end"]>;

const PLAIN_KIT: ForgottenKit = { p: "plain", a: "#8d8a86", b: "#fff7f0", s: "#8d8a86", k: "#8d8a86" };

function clubInfo(id: string) {
  return DATA.clubs[id] ?? DATA.extraClubs?.[id];
}

function publicClub(id: string) {
  const c = clubInfo(id);
  return { id, name: c?.name ?? id, short: c?.short ?? null, kit: c?.kit ?? PLAIN_KIT };
}

function toRound(q: ForgottenQuestion): Round {
  return {
    id: q.id,
    first: q.first,
    last: q.last,
    no: q.no,
    level: q.level,
    look: { skin: q.look.skin, hair: q.look.hair, style: q.look.style },
    clubs: q.clubs.map(({ c, pts }) => ({ c, pts })),
  };
}

const playerOf = (r: Round) => ({ first: r.first, last: r.last, no: r.no, look: r.look });

/** A question that is over: the player, how it went, and only the club they named. */
function revealOf(round: Round) {
  const club = round.club ? publicClub(round.club) : null;
  const pts = round.pts ?? 0;
  return {
    ...playerOf(round),
    end: round.end ?? ("timeout" as const),
    pts,
    fixed: round.fixed ?? false,
    club,
    /** Percent of players who said the same, once enough have answered. */
    share: round.share ?? null,
    /** How many of his clubs were not named. */
    others: round.clubs.length - (club ? 1 : 0),
    // What the page loaded before this rule reads: the named club, nothing else.
    clubs: club ? [{ ...club, pts }] : [],
  };
}

/**
 * The only shape a client ever sees. The pending question says whether it is
 * open; WHO it is about goes out only with `now` (a mutation's clock) and only
 * once it is open. Never its clubs, its points or how many there are.
 */
function publicView(session: SessionDoc, now?: number) {
  const round = session.status === "active" ? session.rounds[session.current] : undefined;
  return {
    sessionId: session._id,
    kind: session.kind,
    dateKey: session.dateKey,
    edition: forgottenEditionForDate(session.dateKey),
    status: session.status,
    score: session.score,
    maxScore: FORGOTTEN_MAX_SCORE,
    roundIndex: session.current,
    totalRounds: session.rounds.length,
    pending: round ? { opened: round.openedAt !== undefined } : null,
    question:
      round?.openedAt !== undefined && now !== undefined
        ? { ...playerOf(round), leftMs: clockLeftMs(round.openedAt, now) }
        : null,
    history: session.rounds.slice(0, session.current).map(revealOf),
  };
}

async function requireUser(ctx: MutationCtx) {
  const userId = await getAuthUserId(ctx);
  if (!userId) throw new Error("Not authenticated");
  await assertSessionUser(ctx, userId);
  return userId;
}

async function loadOwned(
  ctx: Pick<QueryCtx, "db">,
  sessionId: Id<"forgottenClubSessions">,
  userId: Id<"users">,
): Promise<SessionDoc> {
  const session = await ctx.db.get(sessionId);
  if (!session || session.userId !== userId) throw new Error("Session not found");
  return session;
}

async function findRun(
  ctx: Pick<QueryCtx, "db">,
  userId: Id<"users">,
  kind: SessionDoc["kind"],
  dateKey: string,
) {
  return ctx.db
    .query("forgottenClubSessions")
    .withIndex("by_user_kind_date", (q) => q.eq("userId", userId).eq("kind", kind).eq("dateKey", dateKey))
    .first();
}

/** Today's daily: the player's own, else one a linked browser already finished. */
async function findPlayerDaily(ctx: Pick<QueryCtx, "db">, userId: Id<"users">, dateKey: string) {
  const own = await findRun(ctx, userId, "daily", dateKey);
  if (own) return own;
  for (const id of await streakUserIds(ctx, "forgotten", userId)) {
    if (id === userId) continue;
    const linked = await findRun(ctx, id, "daily", dateKey);
    if (linked?.status === "completed") return linked;
  }
  return null;
}

/** Long enough to cover the whole pool: a level is used up long before this. */
function dealtBefore(ctx: Pick<QueryCtx, "db">, dateKey: string) {
  return ctx.db
    .query("forgottenClubDays")
    .withIndex("by_date", (q) => q.lt("dateKey", dateKey))
    .order("desc")
    .take(1000);
}

/** This week's finished days, this browser's and linked ones', one per date. */
async function weekAgainstCat(ctx: Pick<QueryCtx, "db">, userId: Id<"users">, dateKey: string) {
  const days = new Map<string, { kept: number }>();
  for (const id of await streakUserIds(ctx, "forgotten", userId)) {
    const rows = await ctx.db
      .query("forgottenClubSessions")
      .withIndex("by_user_kind_date", (q) =>
        q.eq("userId", id).eq("kind", "daily").gte("dateKey", weekStart(dateKey)).lte("dateKey", dateKey),
      )
      .collect();
    for (const r of rows) {
      if (r.status !== "completed" || (days.has(r.dateKey) && id !== userId)) continue;
      days.set(r.dateKey, { kept: r.rounds.filter((x) => (x.pts ?? 0) > 0).length });
    }
  }
  return weekScore([...days.values()]);
}

/** How far back a missed day is offered; its link works for any past day. */
const MISSED_LOOKBACK_DAYS = 7;

/** Days of the last week this player, or a linked browser, has not finished. Newest first. */
async function missedDays(ctx: Pick<QueryCtx, "db">, userId: Id<"users">, today: string) {
  const ids = await streakUserIds(ctx, "forgotten", userId);
  const missed: Array<{ dateKey: string; edition: number }> = [];
  for (let back = 1; back <= MISSED_LOOKBACK_DAYS; back++) {
    const dateKey = addDaysToDateKey(today, -back);
    if (!isPastEdition(dateKey, FORGOTTEN_EPOCH_DATE_KEY, today)) break;
    const runs = await Promise.all(
      ids.flatMap((id) => [findRun(ctx, id, "daily", dateKey), findRun(ctx, id, "challenge", dateKey)]),
    );
    if (!runs.some((r) => r?.status === "completed")) missed.push({ dateKey, edition: forgottenEditionForDate(dateKey) });
  }
  return missed;
}

async function lastClubCount(ctx: Pick<QueryCtx, "db">, dateKey: string): Promise<number | null> {
  return pickDay(DATA.questions, await dealtBefore(ctx, dateKey)).at(-1)?.clubs.length ?? null;
}

/** The date's five, dealt and written down by its first player. */
async function questionsFor(ctx: MutationCtx, dateKey: string): Promise<ForgottenQuestion[]> {
  const dealt = await ctx.db
    .query("forgottenClubDays")
    .withIndex("by_date", (q) => q.eq("dateKey", dateKey))
    .first();
  if (dealt) {
    const byId = new Map(DATA.questions.map((q) => [q.id, q]));
    const five = dealt.questionIds.flatMap((id) => byId.get(id) ?? []);
    if (five.length === FORGOTTEN_ROUNDS) return five;
    // One of them was withdrawn from the data: deal the date again.
  }
  const five = pickDay(DATA.questions, await dealtBefore(ctx, dateKey));
  if (five.length < FORGOTTEN_ROUNDS) throw new Error("Forgotten Club pool too small for a daily");
  const questionIds = five.map((q) => q.id);
  if (dealt) await ctx.db.patch(dealt._id, { questionIds });
  else await ctx.db.insert("forgottenClubDays", { dateKey, questionIds });
  return five;
}

function scanDailyFinishers(ctx: Pick<QueryCtx, "db">, dateKey: string) {
  return ctx.db
    .query("forgottenClubSessions")
    .withIndex("by_kind_date_status", (q) =>
      q.eq("kind", "daily").eq("dateKey", dateKey).eq("status", "completed"),
    )
    .collect();
}

/**
 * Counts one more answer and says what it is worth, by the players before this
 * one. A missed day played late reads the count without moving it: that day's
 * clubs are public by then (seo/pages/dailies.mjs).
 */
async function countAnswer(ctx: MutationCtx, questionId: string, club: string, estimate: number, counts: boolean) {
  const rows = await ctx.db
    .query("forgottenClubAnswers")
    .withIndex("by_question", (q) => q.eq("questionId", questionId))
    .collect();
  const answers = rows.reduce((sum, r) => sum + r.count, 0);
  const mine = rows.find((r) => r.club === club);
  const said = mine?.count ?? 0;
  if (!counts) return { pts: livePoints(estimate, said, answers), share: sharePct(said, answers) };
  if (mine) await ctx.db.patch(mine._id, { count: said + 1 });
  else await ctx.db.insert("forgottenClubAnswers", { questionId, club, count: 1 });
  return { pts: livePoints(estimate, said, answers), share: sharePct(said + 1, answers + 1) };
}

/** Ends the pending question, and the run with it when it was the last. */
async function endRound(
  ctx: MutationCtx,
  session: SessionDoc,
  end: End,
  answer: { club: string; pts: number; fixed: boolean } | null,
  lateMs = 0,
): Promise<SessionDoc> {
  const rounds = [...session.rounds];
  const worth = answer ? await countAnswer(ctx, rounds[session.current].id, answer.club, answer.pts, session.kind === "daily" || session.challengeId !== undefined) : null;
  const pts = worth?.pts ?? 0;
  rounds[session.current] = {
    ...rounds[session.current],
    end,
    pts,
    ...(answer ? { club: answer.club, fixed: answer.fixed } : {}),
    ...(worth?.share != null ? { share: worth.share } : {}),
  };
  const current = session.current + 1;
  const score = session.score + pts;
  const finished = current >= rounds.length;
  await ctx.db.patch(session._id, {
    rounds,
    current,
    score,
    ...(lateMs > 0 ? { lateLeftMs: session.lateLeftMs - lateMs } : {}),
    ...(finished ? { status: "completed" as const, completedAt: Date.now() } : {}),
  });
  if (finished) {
    await incrementTotalGames(ctx, session.userId);
    if (session.kind === "daily") {
      await recordDailyFinish(ctx, "forgotten", session.dateKey, score, () =>
        scanDailyFinishers(ctx, session.dateKey),
      );
    }
  }
  return (await ctx.db.get(session._id))!;
}

/** A question whose clock ran out while the player was away is over. */
async function settle(ctx: MutationCtx, session: SessionDoc): Promise<SessionDoc> {
  const round = session.status === "active" ? session.rounds[session.current] : undefined;
  if (round?.openedAt === undefined || !isExpired(round.openedAt, Date.now())) return session;
  return endRound(ctx, session, "timeout", null);
}

/** Starts the pending question's clock, once. */
async function openPending(ctx: MutationCtx, session: SessionDoc): Promise<SessionDoc> {
  const round = session.status === "active" ? session.rounds[session.current] : undefined;
  if (!round || round.openedAt !== undefined) return session;
  const rounds = [...session.rounds];
  rounds[session.current] = { ...round, openedAt: Date.now() };
  await ctx.db.patch(session._id, { rounds });
  return { ...session, rounds };
}

const CHALLENGE_LOOKBACK_MS = 7 * 24 * 60 * 60 * 1000;

/** The player's challenges from the last week and who took them. */
async function myChallenges(ctx: Pick<QueryCtx, "db">, userId: Id<"users">) {
  const since = Date.now() - CHALLENGE_LOOKBACK_MS;
  const challenges = await ctx.db
    .query("forgottenClubChallenges")
    .withIndex("by_from_created", (q) => q.eq("fromUserId", userId).gt("createdAt", since))
    .order("desc")
    .take(10);
  const out = [];
  for (const c of challenges) {
    const results = await ctx.db
      .query("forgottenClubChallengeResults")
      .withIndex("by_challenge", (q) => q.eq("challengeId", c._id))
      .take(50);
    if (results.length === 0) continue;
    out.push({
      challengeId: c._id,
      edition: forgottenEditionForDate(c.dateKey),
      score: c.score,
      total: c.total,
      results: await Promise.all(
        results
          .sort((a, b) => b.createdAt - a.createdAt)
          .map(async (r) => ({
            name: await displayName(ctx, r.userId),
            score: r.score,
            total: r.total,
            // From the SENDER's side: did this friend beat me?
            beatYou: challengeVerdict(r.score, c.score) === "won",
            tie: r.score === c.score,
          })),
      ),
    });
  }
  return out;
}

/** Today's edition + this player's state in it. Signed-out callers get the edition only. */
export const getToday = query({
  args: {},
  handler: async (ctx) => {
    const dateKey = getTodayUTC();
    const base = { dateKey, edition: forgottenEditionForDate(dateKey) };
    const userId = await getAuthUserId(ctx);
    if (!userId) return { ...base, daily: null, standing: null, tomorrow: null, week: null, streak: null, missed: [], challenges: [] };

    const daily = await findPlayerDaily(ctx, userId, dateKey);
    return {
      ...base,
      daily: daily ? publicView(daily) : null,
      standing:
        daily?.status === "completed"
          ? await readDailyStanding(ctx, "forgotten", dateKey, daily.score, () => scanDailyFinishers(ctx, dateKey))
          : null,
      week: daily?.status === "completed" ? await weekAgainstCat(ctx, userId, dateKey) : null,
      // The fifth player is the deep cut: how many clubs he had, never who.
      tomorrow: daily?.status === "completed" ? await lastClubCount(ctx, addDaysToDateKey(dateKey, 1)) : null,
      streak: await dailyRun(ctx, await streakUserIds(ctx, "forgotten", userId), dateKey),
      // Offered once today is done, never in front of it.
      missed: daily?.status === "completed" ? await missedDays(ctx, userId, dateKey) : [],
      challenges: await myChallenges(ctx, userId),
    };
  },
});

/** How many players say what this run's answers were, as it stands now. Asked once, not watched. */
export const answerShares = query({
  args: { sessionId: v.id("forgottenClubSessions") },
  handler: async (ctx, { sessionId }) => {
    const session = await ctx.db.get(sessionId);
    if (!session || session.status !== "completed") return [];
    return Promise.all(
      session.rounds.map(async (round) => {
        if (!round.club) return null;
        const rows = await ctx.db
          .query("forgottenClubAnswers")
          .withIndex("by_question", (q) => q.eq("questionId", round.id))
          .collect();
        return sharePct(rows.find((r) => r.club === round.club)?.count ?? 0, rows.reduce((sum, r) => sum + r.count, 0));
      }),
    );
  },
});

/**
 * Start — or come back to — today's daily. One attempt per player per UTC date.
 * `open` starts the pending question's clock; without it a returning player
 * learns where they stand (and a question left to run out is settled) without
 * a new clock starting behind a loading screen.
 */
export const startDaily = mutation({
  args: { open: v.boolean() },
  handler: async (ctx, { open }) => {
    const userId = await requireUser(ctx);
    const dateKey = getTodayUTC();
    let session = await findPlayerDaily(ctx, userId, dateKey);
    const created = !session;
    if (!session) {
      const five = await questionsFor(ctx, dateKey);
      const sessionId = await ctx.db.insert("forgottenClubSessions", {
        userId,
        kind: "daily",
        dateKey,
        rounds: five.map(toRound),
        current: 0,
        score: 0,
        status: "active",
        lateLeftMs: LATE_ALLOWANCE_MS,
        startedAt: Date.now(),
      });
      session = (await ctx.db.get(sessionId))!;
    }
    session = await settle(ctx, session);
    if (open) session = await openPending(ctx, session);
    return { created, session: publicView(session, Date.now()) };
  },
});

/** A past day by its date, and this player's run of it. Null for a date that has no edition behind it. */
export const pastDay = query({
  args: { dateKey: v.string() },
  handler: async (ctx, { dateKey }) => {
    if (!isPastEdition(dateKey, FORGOTTEN_EPOCH_DATE_KEY, getTodayUTC())) return null;
    const userId = await getAuthUserId(ctx);
    const run = userId
      ? ((await findRun(ctx, userId, "daily", dateKey)) ?? (await findRun(ctx, userId, "challenge", dateKey)))
      : null;
    return { dateKey, edition: forgottenEditionForDate(dateKey), started: run !== null };
  },
});

/**
 * Play a day that was missed: its own five, once. It is filed as a challenge
 * run without a challenge: no board or rarity count moves and the streak gains
 * no day (played the day after, it can save one, like the other dailies).
 */
export const startPast = mutation({
  args: { dateKey: v.string(), open: v.boolean() },
  handler: async (ctx, { dateKey, open }) => {
    const userId = await requireUser(ctx);
    if (!isPastEdition(dateKey, FORGOTTEN_EPOCH_DATE_KEY, getTodayUTC())) throw new Error("No such edition");
    let session =
      (await findRun(ctx, userId, "daily", dateKey)) ?? (await findRun(ctx, userId, "challenge", dateKey));
    const created = !session;
    if (!session) {
      const five = await questionsFor(ctx, dateKey);
      const sessionId = await ctx.db.insert("forgottenClubSessions", {
        userId,
        kind: "challenge",
        dateKey,
        rounds: five.map(toRound),
        current: 0,
        score: 0,
        status: "active",
        lateLeftMs: LATE_ALLOWANCE_MS,
        startedAt: Date.now(),
      });
      session = (await ctx.db.get(sessionId))!;
    }
    session = await settle(ctx, session);
    if (open) session = await openPending(ctx, session);
    return { created, session: publicView(session, Date.now()) };
  },
});

/** "Next player": starts question `roundIndex`'s clock. Repeating it never restarts one. */
export const openQuestion = mutation({
  args: { sessionId: v.id("forgottenClubSessions"), roundIndex: v.number() },
  handler: async (ctx, { sessionId, roundIndex }) => {
    const userId = await requireUser(ctx);
    let session = await settle(ctx, await loadOwned(ctx, sessionId, userId));
    if (session.current === roundIndex) session = await openPending(ctx, session);
    return { session: publicView(session, Date.now()) };
  },
});

/**
 * One try at the open question: `text` as typed, or `clubId` picked from the
 * clubs a vague answer offered. `final` is what was in the box when the clock
 * ran out: it counts if it names one of his clubs, and ends the question either
 * way. `elapsedMs` is the player's own clock (see answerInTime).
 */
export const guess = mutation({
  args: {
    sessionId: v.id("forgottenClubSessions"),
    roundIndex: v.number(),
    text: v.optional(v.string()),
    clubId: v.optional(v.string()),
    final: v.optional(v.boolean()),
    elapsedMs: v.optional(v.number()),
  },
  handler: async (ctx, { sessionId, roundIndex, text, clubId, final, elapsedMs }) => {
    const userId = await requireUser(ctx);
    const session = await loadOwned(ctx, sessionId, userId);
    if (roundIndex < session.current) {
      return {
        status: "over" as const,
        applied: false,
        late: false,
        reveal: revealOf(session.rounds[roundIndex]),
        session: publicView(session),
      };
    }
    const round = session.rounds[session.current];
    if (session.status !== "active" || roundIndex !== session.current || round.openedAt === undefined) {
      throw new Error("That question is not open");
    }

    const over = async (end: End, answer: { club: string; pts: number; fixed: boolean } | null, lateMs = 0, late = false) => {
      const updated = await endRound(ctx, session, end, answer, lateMs);
      return {
        status: "over" as const,
        applied: true,
        late,
        reveal: revealOf(updated.rounds[roundIndex]),
        session: publicView(updated),
      };
    };

    const inTime = answerInTime({ openedAt: round.openedAt, now: Date.now(), elapsedMs, lateLeftMs: session.lateLeftMs });
    if (!inTime.ok) return over("timeout", null, 0, true);

    const typed = (text ?? "").slice(0, 80);
    const answerIds = round.clubs.map((c) => c.c);
    const pts = (id: string) => round.clubs.find((c) => c.c === id)?.pts;
    const read = clubId
      ? clubInfo(clubId)
        ? { kind: "club" as const, id: clubId, fixed: false }
        : { kind: "unknown" as const }
      : typed.trim()
        ? clubNames().match(typed, { answerIds, final })
        : { kind: "unknown" as const };

    if (read.kind === "club") {
      const won = pts(read.id);
      if (won !== undefined) return over("right", { club: read.id, pts: won, fixed: read.fixed }, inTime.lateMs);
    }
    if (final) {
      // No time left to ask which one: a vague name that covers one of his
      // clubs counts, as the least of them.
      if (read.kind === "pick") {
        const his = read.ids.filter((id) => pts(id) !== undefined).sort((a, b) => pts(a)! - pts(b)!);
        if (his.length > 0) return over("right", { club: his[0], pts: pts(his[0])!, fixed: false }, inTime.lateMs);
      }
      return over("timeout", null, inTime.lateMs);
    }

    if (read.kind === "pick") {
      return { status: "pick" as const, options: read.ids.map((id) => ({ id, name: publicClub(id).name })) };
    }
    const tries = (round.tries ?? 0) + 1;
    if (tries > MAX_TRIES) return { status: "limit" as const };
    const rounds = [...session.rounds];
    rounds[session.current] = { ...round, tries };
    await ctx.db.patch(sessionId, {
      rounds,
      ...(inTime.lateMs > 0 ? { lateLeftMs: session.lateLeftMs - inTime.lateMs } : {}),
    });
    if (read.kind === "club") return { status: "wrong" as const, name: publicClub(read.id).name };
    const suggest = "suggest" in read && read.suggest ? read.suggest : null;
    return {
      status: "unknown" as const,
      suggest: suggest ? { id: suggest, name: publicClub(suggest).name } : null,
    };
  },
});

/** "I don't know": 0 points, and the reveal. */
export const giveUp = mutation({
  args: { sessionId: v.id("forgottenClubSessions"), roundIndex: v.number() },
  handler: async (ctx, { sessionId, roundIndex }) => {
    const userId = await requireUser(ctx);
    const session = await loadOwned(ctx, sessionId, userId);
    if (roundIndex > session.current || (roundIndex === session.current && session.rounds[roundIndex]?.openedAt === undefined)) {
      throw new Error("That question is not open");
    }
    const applied = roundIndex === session.current;
    const updated = applied ? await endRound(ctx, session, "skip", null) : session;
    return {
      status: "over" as const,
      applied,
      late: false,
      reveal: revealOf(updated.rounds[roundIndex]),
      session: publicView(updated),
    };
  },
});

// ── Challenge a friend ──────────────────────────────────────────────────────

/** Turn the caller's finished daily into a link. Sharing twice hands out the same one. */
export const createChallenge = mutation({
  args: { sessionId: v.id("forgottenClubSessions") },
  handler: async (ctx, { sessionId }) => {
    const userId = await requireUser(ctx);
    // A daily a linked browser finished is this player's too (findPlayerDaily).
    const session = await ctx.db.get(sessionId);
    if (
      !session ||
      (session.userId !== userId && !(await streakUserIds(ctx, "forgotten", userId)).includes(session.userId))
    ) {
      throw new Error("Session not found");
    }
    if (session.kind !== "daily" || session.status !== "completed") {
      throw new Error("Only a finished daily can be a challenge");
    }
    const existing = await ctx.db
      .query("forgottenClubChallenges")
      .withIndex("by_session", (q) => q.eq("sessionId", sessionId))
      .first();
    if (existing) return { challengeId: existing._id };
    const challengeId = await ctx.db.insert("forgottenClubChallenges", {
      fromUserId: userId,
      sessionId,
      dateKey: session.dateKey,
      score: session.score,
      total: FORGOTTEN_MAX_SCORE,
      createdAt: Date.now(),
    });
    return { challengeId };
  },
});

/**
 * What a challenge link shows before play: who set it, the score to beat, and
 * the head-to-head once this player has an answer for that date. Unknown or
 * malformed ids read as null (the link simply opens today's daily).
 */
export const getChallenge = query({
  args: { challengeId: v.string() },
  handler: async (ctx, { challengeId }) => {
    const id = ctx.db.normalizeId("forgottenClubChallenges", challengeId);
    const challenge = id ? await ctx.db.get(id) : null;
    if (!id || !challenge) return null;
    const userId = await getAuthUserId(ctx);
    const own = userId === challenge.fromUserId;
    const result =
      userId && !own
        ? await ctx.db
            .query("forgottenClubChallengeResults")
            .withIndex("by_challenge_user", (q) => q.eq("challengeId", id).eq("userId", userId))
            .first()
        : null;
    return {
      challengeId: id,
      fromName: await displayName(ctx, challenge.fromUserId),
      edition: forgottenEditionForDate(challenge.dateKey),
      dateKey: challenge.dateKey,
      isToday: challenge.dateKey === getTodayUTC(),
      score: challenge.score,
      total: challenge.total,
      own,
      myResult: result
        ? { score: result.score, total: result.total, verdict: challengeVerdict(result.score, challenge.score) }
        : null,
    };
  },
});

/**
 * Play a challenge from a PAST date: the sender's five, answers wiped. One run
 * per player per date. Today's challenge is not started here: the client plays
 * the ordinary daily, which is the same five.
 */
export const startChallenge = mutation({
  args: { challengeId: v.id("forgottenClubChallenges"), open: v.boolean() },
  handler: async (ctx, { challengeId, open }) => {
    const userId = await requireUser(ctx);
    const challenge = await ctx.db.get(challengeId);
    if (!challenge) throw new Error("Challenge not found");
    if (challenge.dateKey === getTodayUTC()) throw new Error("Today's challenge is today's daily");

    let session =
      (await findRun(ctx, userId, "daily", challenge.dateKey)) ??
      (await findRun(ctx, userId, "challenge", challenge.dateKey));
    const created = !session;
    if (!session) {
      const source = await ctx.db.get(challenge.sessionId);
      if (!source) throw new Error("Challenge not found");
      const sessionId = await ctx.db.insert("forgottenClubSessions", {
        userId,
        kind: "challenge",
        dateKey: challenge.dateKey,
        challengeId,
        rounds: source.rounds.map(({ id, first, last, no, level, look, clubs }) => ({
          id, first, last, no, level, look, clubs,
        })),
        current: 0,
        score: 0,
        status: "active",
        lateLeftMs: LATE_ALLOWANCE_MS,
        startedAt: Date.now(),
      });
      session = (await ctx.db.get(sessionId))!;
    }
    session = await settle(ctx, session);
    if (open) session = await openPending(ctx, session);
    return { created, session: publicView(session, Date.now()) };
  },
});

/**
 * File the caller's finished run of the challenge's date against it. The score
 * is read from the session, never taken from the client; the sender cannot
 * answer their own challenge. Re-filing is a no-op.
 */
export const recordChallengeResult = mutation({
  args: { challengeId: v.id("forgottenClubChallenges"), sessionId: v.id("forgottenClubSessions") },
  handler: async (ctx, { challengeId, sessionId }) => {
    const userId = await requireUser(ctx);
    const challenge = await ctx.db.get(challengeId);
    if (!challenge) throw new Error("Challenge not found");
    if (challenge.fromUserId === userId) return { recorded: false, verdict: null };
    const session = await loadOwned(ctx, sessionId, userId);
    if (session.status !== "completed" || session.dateKey !== challenge.dateKey) {
      throw new Error("That run does not answer this challenge");
    }
    const verdict = challengeVerdict(session.score, challenge.score);
    const existing = await ctx.db
      .query("forgottenClubChallengeResults")
      .withIndex("by_challenge_user", (q) => q.eq("challengeId", challengeId).eq("userId", userId))
      .first();
    if (existing) return { recorded: false, verdict };
    await ctx.db.insert("forgottenClubChallengeResults", {
      challengeId,
      userId,
      sessionId,
      score: session.score,
      total: FORGOTTEN_MAX_SCORE,
      createdAt: Date.now(),
    });
    return { recorded: true, verdict };
  },
});
