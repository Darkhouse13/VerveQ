import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
// IDENTITY-tier, like the other daily games: no ELO, no username read, so a
// silently-minted anonymous session can play straight off a link.
import { assertSessionUser } from "./lib/authz";
import { incrementTotalGames } from "./lib/playCount";
import { getTodayUTC } from "./lib/daily";
import {
  TOP10_ALLTIME_UNTIL,
  TOP10_EPOCH_DATE_KEY,
  TOP10_MAX_TEXT,
  TOP10_MISSES,
  TOP10_ROWS,
  isExtra,
  judgeTop10,
  listById,
  listForDate,
  listsToChoose,
  namesOf,
  placeOf,
  top10EditionForDate,
  type Top10Data,
  type Top10List,
  type Top10Row,
  type Top10Verdict,
} from "./lib/top10";
import { plainWords } from "./lib/gridPeople";
import { createClubMatcher, type ClubMatchData, type ClubMatcher } from "./lib/clubMatch";
import { seededRandom } from "./lib/whosOlder";
import { addDaysToDateKey, challengeVerdict, isPastEdition } from "./lib/whosOlderRetention";
import { displayName, dailyRun, reminderStatus, streakUserIds } from "./lib/dailyGames";
import top10Data from "./data/top10.json";
import clubData from "./data/forgottenClub.json";
import type { Doc, Id } from "./_generated/dataModel";
import { readDailyStanding, recordDailyFinish } from "./lib/dailyScoreHistogram";

/**
 * TOP 10 — one list a day, the same for everyone. Name the ten; three misses
 * end it. Same shape as convex/missingLetters.ts: a shared daily (one attempt
 * per UTC date, /10), more lists after it, and the retention loop (streak,
 * reminder, challenge links). Rules live in lib/top10.ts.
 *
 * Server-authoritative: a row reaches the client without its name until it is
 * named or the run is over.
 */

const DATA = top10Data as unknown as Top10Data;
const CLUBS = clubData as unknown as ClubMatchData;

// Reading every name takes a moment: done on the first guess, kept for the next.
let matcher: ClubMatcher | null = null;
let names: Set<string> | null = null;
const KNOWN = {
  clubs: () => (matcher ??= createClubMatcher(CLUBS)),
  names: () => (names ??= namesOf(DATA)),
};

const clubOf = (id: string) => CLUBS.clubs[id] ?? CLUBS.extraClubs?.[id];
const clubName = (id: string): string => clubOf(id)?.name ?? id;
/** A clue is read at a glance: "Man Utd" where the club has a short name. */
const clubShort = (id: string): string => clubOf(id)?.short ?? clubName(id);
const answerOf = (row: Top10Row): string => (row.c !== undefined ? clubName(row.c) : row.p!);

type SessionDoc = Doc<"top10Sessions">;

/** What a list is about. No answer in it. */
function called(list: Top10List) {
  return {
    id: list.id,
    type: list.type,
    comp: list.comp,
    season: list.season ?? null,
    /** Where a list without a season stops: its last winner, or the last full season. */
    until: list.season ? null : (list.rows[0].y ?? TOP10_ALLTIME_UNTIL),
  };
}

/** The only shape a client ever sees. A row not named yet carries NO name. */
function publicView(session: SessionDoc) {
  const list = listById(DATA, session.listId)!;
  const over = session.status === "completed";
  return {
    sessionId: session._id,
    kind: session.kind,
    dateKey: session.dateKey,
    edition: top10EditionForDate(session.dateKey),
    status: session.status,
    score: session.score,
    totalRounds: list.rows.length,
    list: called(list),
    of: list.rows[0].c !== undefined ? ("clubs" as const) : ("players" as const),
    rows: list.rows.map((row, i) => {
      const found = session.found.includes(i);
      return {
        place: placeOf(list.rows, i),
        n: row.n ?? null,
        year: row.y ?? null,
        at: (row.at ?? []).map(clubShort),
        found,
        name: found || over ? answerOf(row) : null,
        /** What fits on the board: "West Brom". */
        short: (found || over) && row.c !== undefined ? clubShort(row.c) : null,
      };
    }),
    misses: session.misses,
    missesLeft: Math.max(0, TOP10_MISSES - session.misses.length),
    gaveUp: session.gaveUp ?? false,
    /** Which answer this is: a repeated request must not count twice. */
    step: session.found.length + session.misses.length,
  };
}

/** What the player is told about a guess, in names instead of ids. */
function publicVerdict(verdict: Top10Verdict, said: string) {
  switch (verdict.kind) {
    case "right":
    case "again":
      return { kind: verdict.kind, row: verdict.row, said };
    case "miss":
      return { kind: verdict.kind, said: verdict.club ? clubName(verdict.club) : said };
    case "which":
      return { kind: verdict.kind, said, options: verdict.clubs.map(clubName) };
    case "unknown": {
      const like = verdict.likeClub ? clubName(verdict.likeClub) : verdict.like;
      return { kind: verdict.kind, said, options: like ? [like] : [] };
    }
    default:
      return { kind: verdict.kind, said };
  }
}

/** "Kane" after "Harry Kane" is the same man again. */
function sameName(a: string, b: string): boolean {
  const [x, y] = [plainWords(a), plainWords(b)];
  return x.every((w) => y.includes(w)) || y.every((w) => x.includes(w));
}

async function loadOwned(
  ctx: Pick<QueryCtx, "db">,
  sessionId: Id<"top10Sessions">,
  userId: Id<"users">,
): Promise<SessionDoc> {
  const session = await ctx.db.get(sessionId);
  if (!session || session.userId !== userId) throw new Error("Session not found");
  return session;
}

async function findDaily(ctx: Pick<QueryCtx, "db">, userId: Id<"users">, dateKey: string) {
  return ctx.db
    .query("top10Sessions")
    .withIndex("by_user_kind_date", (q) => q.eq("userId", userId).eq("kind", "daily").eq("dateKey", dateKey))
    .first();
}

/** Today's daily for this player: their own, else one a linked browser already finished (convex/missingLetters.ts). */
async function findPlayerDaily(ctx: Pick<QueryCtx, "db">, userId: Id<"users">, dateKey: string) {
  const own = await findDaily(ctx, userId, dateKey);
  if (own) return own;
  for (const id of await streakUserIds(ctx, "top10", userId)) {
    if (id === userId) continue;
    const linked = await findDaily(ctx, id, dateKey);
    if (linked?.status === "completed") return linked;
  }
  return null;
}

const CHALLENGE_LOOKBACK_MS = 7 * 24 * 60 * 60 * 1000;

/** The player's challenges from the last week and who took them. */
async function myChallenges(ctx: Pick<QueryCtx, "db">, userId: Id<"users">) {
  const since = Date.now() - CHALLENGE_LOOKBACK_MS;
  const challenges = await ctx.db
    .query("top10Challenges")
    .withIndex("by_from_created", (q) => q.eq("fromUserId", userId).gt("createdAt", since))
    .order("desc")
    .take(10);
  const out = [];
  for (const c of challenges) {
    const results = await ctx.db
      .query("top10ChallengeResults")
      .withIndex("by_challenge", (q) => q.eq("challengeId", c._id))
      .take(50);
    if (results.length === 0) continue;
    out.push({
      challengeId: c._id,
      edition: top10EditionForDate(c.dateKey),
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

function scanDailyFinishers(ctx: Pick<QueryCtx, "db">, dateKey: string) {
  return ctx.db
    .query("top10Sessions")
    .withIndex("by_kind_date_status", (q) =>
      q.eq("kind", "daily").eq("dateKey", dateKey).eq("status", "completed"),
    )
    .collect();
}

/** Where a finished daily score sits among everyone who finished that date. */
async function dailyStanding(ctx: Pick<QueryCtx, "db">, dateKey: string, score: number) {
  return readDailyStanding(ctx, "top10", dateKey, score, () => scanDailyFinishers(ctx, dateKey));
}

/** What tomorrow's list is about, never which season: that would be time to look it up. */
function about(dateKey: string) {
  const { type, comp } = listForDate(DATA, dateKey);
  return { type, comp };
}

/** Today's edition + this player's state in it. Signed-out callers get the edition only. */
export const getToday = query({
  args: {},
  handler: async (ctx) => {
    const dateKey = getTodayUTC();
    const base = { dateKey, edition: top10EditionForDate(dateKey) };
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      return { ...base, daily: null, standing: null, tomorrow: null, streak: null, reminder: null, challenges: [] };
    }

    const daily = await findPlayerDaily(ctx, userId, dateKey);
    const done = daily?.status === "completed";
    return {
      ...base,
      daily: daily ? publicView(daily) : null,
      standing: done ? await dailyStanding(ctx, dateKey, daily.score) : null,
      tomorrow: done ? about(addDaysToDateKey(dateKey, 1)) : null,
      streak: await dailyRun(ctx, await streakUserIds(ctx, "top10", userId), dateKey),
      reminder: await reminderStatus(ctx, "top10", userId),
      challenges: await myChallenges(ctx, userId),
    };
  },
});

/** Start — or resume — today's daily. One attempt per player per UTC date. */
export const startDaily = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    await assertSessionUser(ctx, userId);

    const dateKey = getTodayUTC();
    const existing = await findPlayerDaily(ctx, userId, dateKey);
    if (existing) return { created: false, session: publicView(existing) };

    const sessionId = await ctx.db.insert("top10Sessions", {
      userId,
      kind: "daily",
      dateKey,
      listId: listForDate(DATA, dateKey).id,
      found: [],
      misses: [],
      score: 0,
      status: "active",
      startedAt: Date.now(),
    });
    return { created: true, session: publicView((await ctx.db.get(sessionId))!) };
  },
});

/** Runs read to know which lists he has played: more than anyone will have. */
const PLAYED_ROWS = 300;

/** The extra lists he has opened, newest first, and every list he knows the answers to. */
async function opened(ctx: Pick<QueryCtx, "db">, userId: Id<"users">) {
  const rows = await ctx.db
    .query("top10Sessions")
    .withIndex("by_user_kind_date", (q) => q.eq("userId", userId))
    .order("desc")
    .take(PLAYED_ROWS);
  const extra = rows.filter((r) => r.kind === "endless").sort((a, b) => b._creationTime - a._creationTime);
  return { extra, played: new Set(rows.map((r) => r.listId)) };
}

/** What there is to play next: the list he left half-way, and three to choose from. `shown` = seen and passed over. */
export const getChoice = query({
  args: { shown: v.array(v.string()) },
  handler: async (ctx, { shown }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const { extra, played } = await opened(ctx, userId);
    const open = extra.find((r) => r.status === "active");
    const lists = listsToChoose(
      DATA,
      { played, shown: new Set(shown), todayKey: getTodayUTC() },
      // The same three until he plays one or asks for others: they must not change under his finger.
      seededRandom(`top-10:${userId}:${extra.length}:${shown.length}`),
    );
    return { open: open ? { ...called(listById(DATA, open.listId)!), score: open.score } : null, lists: lists.map(called) };
  },
});

/**
 * Another list, after the day's: the one he chose, or (straight from a search
 * page) one of the three. Never one whose day is still to come.
 */
export const startEndless = mutation({
  args: { listId: v.optional(v.string()) },
  handler: async (ctx, { listId }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    await assertSessionUser(ctx, userId);
    const todayKey = getTodayUTC();
    if (listId !== undefined && !isExtra(DATA, listId, todayKey)) throw new Error("No such list");

    const { extra, played } = await opened(ctx, userId);
    // One he left half-way is still his: it opens again, where he was, unless he chose another.
    const open = extra.find((r) => r.status === "active");
    if (open && (listId === undefined || open.listId === listId)) return { created: false, session: publicView(open) };
    if (open) await ctx.db.patch(open._id, { status: "completed", gaveUp: true, completedAt: Date.now() });
    const sessionId = await ctx.db.insert("top10Sessions", {
      userId,
      kind: "endless",
      dateKey: todayKey,
      listId: listId ?? listsToChoose(DATA, { played, shown: new Set(), todayKey }, Math.random)[0].id,
      found: [],
      misses: [],
      score: 0,
      status: "active",
      startedAt: Date.now(),
    });
    return { created: true, session: publicView((await ctx.db.get(sessionId))!) };
  },
});

/**
 * One name. `step` is the answer the client is on: a double tap or a retried
 * request is a no-op that returns the current state, never a second miss.
 * Only "right" and "miss" change anything; the rest costs nothing.
 */
export const guess = mutation({
  args: { sessionId: v.id("top10Sessions"), step: v.number(), text: v.string() },
  handler: async (ctx, { sessionId, step, text }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    const session = await loadOwned(ctx, sessionId, userId);
    if (session.status !== "active" || step !== session.found.length + session.misses.length) {
      return { applied: false, verdict: null, session: publicView(session) };
    }
    const list = listById(DATA, session.listId)!;
    const said = text.replace(/\s+/g, " ").trim().slice(0, TOP10_MAX_TEXT);
    let verdict = judgeTop10(list, session.found, said, KNOWN);
    const told = publicVerdict(verdict, said);
    // The same wrong name twice is one miss.
    if (verdict.kind === "miss" && session.misses.some((m) => sameName(m, told.said))) verdict = { kind: "unknown" };
    if (verdict.kind !== "right" && verdict.kind !== "miss") {
      const repeat = told.kind === "miss";
      return { applied: true, verdict: repeat ? { kind: "repeat" as const, said: told.said } : told, session: publicView(session) };
    }

    const found = verdict.kind === "right" ? [...session.found, verdict.row] : session.found;
    const misses = verdict.kind === "miss" ? [...session.misses, told.said] : session.misses;
    const finished = found.length >= list.rows.length || misses.length >= TOP10_MISSES;
    const updated = await write(ctx, session, { found, misses, score: found.length }, finished, userId);
    return { applied: true, verdict: told, session: publicView(updated) };
  },
});

/** "Show me the answers": the run ends on what is up. */
export const giveUp = mutation({
  args: { sessionId: v.id("top10Sessions") },
  handler: async (ctx, { sessionId }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    const session = await loadOwned(ctx, sessionId, userId);
    if (session.status !== "active") return { session: publicView(session) };
    return { session: publicView(await write(ctx, session, { gaveUp: true }, true, userId)) };
  },
});

async function write(
  ctx: MutationCtx,
  session: SessionDoc,
  change: Partial<Pick<SessionDoc, "found" | "misses" | "score" | "gaveUp">>,
  finished: boolean,
  userId: Id<"users">,
): Promise<SessionDoc> {
  await ctx.db.patch(session._id, {
    ...change,
    ...(finished ? { status: "completed" as const, completedAt: Date.now() } : {}),
  });
  const updated = (await ctx.db.get(session._id))!;
  if (finished) await incrementTotalGames(ctx, userId);
  if (finished && session.kind === "daily") {
    await recordDailyFinish(ctx, "top10", session.dateKey, updated.score, () => scanDailyFinishers(ctx, session.dateKey));
  }
  return updated;
}

// ── Challenge a friend ──────────────────────────────────────────────────────

/**
 * Turn the caller's finished daily into a challenge link. Idempotent per
 * session: sharing twice hands out the same link, so every friend's result
 * lands on one row.
 */
export const createChallenge = mutation({
  args: { sessionId: v.id("top10Sessions") },
  handler: async (ctx, { sessionId }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    // A daily a linked browser finished is this player's too (findPlayerDaily).
    const session = await ctx.db.get(sessionId);
    if (
      !session ||
      (session.userId !== userId && !(await streakUserIds(ctx, "top10", userId)).includes(session.userId))
    ) {
      throw new Error("Session not found");
    }
    if (session.kind !== "daily" || session.status !== "completed") {
      throw new Error("Only a finished daily can be a challenge");
    }
    const existing = await ctx.db
      .query("top10Challenges")
      .withIndex("by_session", (q) => q.eq("sessionId", sessionId))
      .first();
    if (existing) return { challengeId: existing._id };
    const challengeId = await ctx.db.insert("top10Challenges", {
      fromUserId: userId,
      sessionId,
      dateKey: session.dateKey,
      score: session.score,
      total: TOP10_ROWS,
      createdAt: Date.now(),
    });
    return { challengeId };
  },
});

/**
 * What a challenge link shows before play: who set it, the score to beat, and
 * — once this player has an answer for that date — the head-to-head. Unknown
 * or malformed ids read as null (the link simply opens today's daily).
 */
export const getChallenge = query({
  args: { challengeId: v.string() },
  handler: async (ctx, { challengeId }) => {
    const id = ctx.db.normalizeId("top10Challenges", challengeId);
    if (!id) return null;
    const challenge = await ctx.db.get(id);
    if (!challenge) return null;
    const userId = await getAuthUserId(ctx);
    const own = userId === challenge.fromUserId;
    const result =
      userId && !own
        ? await ctx.db
            .query("top10ChallengeResults")
            .withIndex("by_challenge_user", (q) => q.eq("challengeId", id).eq("userId", userId))
            .first()
        : null;
    return {
      challengeId: id,
      fromName: await displayName(ctx, challenge.fromUserId),
      edition: top10EditionForDate(challenge.dateKey),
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
 * Play a challenge from a PAST date: the sender's list, nothing
 * up yet. One run per player per date — a second challenge for a date they
 * already played resumes (or re-shows) that run. A challenge for today is not
 * started here: the client plays the ordinary daily, which is the same list.
 */
export const startChallenge = mutation({
  args: { challengeId: v.id("top10Challenges") },
  handler: async (ctx, { challengeId }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    await assertSessionUser(ctx, userId);
    const challenge = await ctx.db.get(challengeId);
    if (!challenge) throw new Error("Challenge not found");
    if (challenge.dateKey === getTodayUTC()) throw new Error("Today's challenge is today's daily");

    for (const kind of ["daily", "challenge"] as const) {
      const prior = await ctx.db
        .query("top10Sessions")
        .withIndex("by_user_kind_date", (q) =>
          q.eq("userId", userId).eq("kind", kind).eq("dateKey", challenge.dateKey),
        )
        .first();
      if (prior) return { created: false, session: publicView(prior) };
    }

    const source = await ctx.db.get(challenge.sessionId);
    if (!source) throw new Error("Challenge not found");
    const sessionId = await ctx.db.insert("top10Sessions", {
      userId,
      kind: "challenge",
      dateKey: challenge.dateKey,
      challengeId,
      listId: source.listId,
      found: [],
      misses: [],
      score: 0,
      status: "active",
      startedAt: Date.now(),
    });
    return { created: true, session: publicView((await ctx.db.get(sessionId))!) };
  },
});

/**
 * Play a PAST date's daily: the same list everyone had that day. One run per
 * player per date, stored like a challenge run, so it never touches that
 * date's standing. Yesterday's can win a broken streak back (lib/dailyGames.ts).
 */
export const startPast = mutation({
  args: { dateKey: v.string() },
  handler: async (ctx, { dateKey }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    await assertSessionUser(ctx, userId);
    if (!isPastEdition(dateKey, TOP10_EPOCH_DATE_KEY, getTodayUTC())) throw new Error("No such edition");

    for (const kind of ["daily", "challenge"] as const) {
      const prior = await ctx.db
        .query("top10Sessions")
        .withIndex("by_user_kind_date", (q) => q.eq("userId", userId).eq("kind", kind).eq("dateKey", dateKey))
        .first();
      if (prior) return { created: false, session: publicView(prior) };
    }
    const sessionId = await ctx.db.insert("top10Sessions", {
      userId,
      kind: "challenge",
      dateKey,
      listId: listForDate(DATA, dateKey).id,
      found: [],
      misses: [],
      score: 0,
      status: "active",
      startedAt: Date.now(),
    });
    return { created: true, session: publicView((await ctx.db.get(sessionId))!) };
  },
});

/**
 * File the caller's finished run of the challenge's date against it. The
 * score is read from the session, never taken from the client; the sender
 * cannot answer their own challenge. Re-filing is a no-op.
 */
export const recordChallengeResult = mutation({
  args: { challengeId: v.id("top10Challenges"), sessionId: v.id("top10Sessions") },
  handler: async (ctx, { challengeId, sessionId }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    const challenge = await ctx.db.get(challengeId);
    if (!challenge) throw new Error("Challenge not found");
    if (challenge.fromUserId === userId) return { recorded: false, verdict: null };
    const session = await loadOwned(ctx, sessionId, userId);
    if (session.kind === "endless" || session.status !== "completed" || session.dateKey !== challenge.dateKey) {
      throw new Error("That run does not answer this challenge");
    }
    const verdict = challengeVerdict(session.score, challenge.score);
    const existing = await ctx.db
      .query("top10ChallengeResults")
      .withIndex("by_challenge_user", (q) => q.eq("challengeId", challengeId).eq("userId", userId))
      .first();
    if (existing) return { recorded: false, verdict };
    await ctx.db.insert("top10ChallengeResults", {
      challengeId,
      userId,
      sessionId,
      score: session.score,
      total: TOP10_ROWS,
      createdAt: Date.now(),
    });
    return { recorded: true, verdict };
  },
});
