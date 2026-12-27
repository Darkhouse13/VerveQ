/**
 * The DAILY GAMES — Who's Older?, Missing Letters, Forgotten Club and Top 10 —
 * share one
 * retention loop: a daily streak, a double-opt-in email reminder and
 * challenge links. Each game keeps its own sessions/challenge tables; the
 * reminder tables are shared and tell the games apart by `game` (absent =
 * Who's Older, the only game when those rows were first written).
 *
 * Read helpers only (no functions are registered here): convex/whosOlder.ts,
 * convex/missingLetters.ts, convex/forgottenClub.ts, convex/top10.ts and
 * convex/whosOlderReminders.ts own the I/O.
 */
import type { QueryCtx } from "../_generated/server";
import type { Id } from "../_generated/dataModel";
import { addDaysToDateKey, computeDailyStreak, maskEmail, type DailyStreak } from "./whosOlderRetention";
import { editionNumberForDate } from "./whosOlder";
import { lettersEditionForDate } from "./missingLetters";
import { forgottenEditionForDate } from "./forgottenClub";
import { top10EditionForDate } from "./top10";

/** Every daily game on this loop. A new game is one entry here plus its tables below. */
export const DAILY_GAMES = ["older", "letters", "forgotten", "top10"] as const;
export type DailyGame = (typeof DAILY_GAMES)[number];
/** What reminder rows store: every game but Who's Older, whose rows predate the field. */
export type StoredGame = Exclude<DailyGame, "older">;

type Db = Pick<QueryCtx, "db">;

/** The `game` value stored on reminder rows: undefined for Who's Older. */
export function gameField(game: DailyGame): StoredGame | undefined {
  return game === "older" ? undefined : game;
}

export function gameOf(field: StoredGame | undefined): DailyGame {
  return field ?? "older";
}

const EDITION: Record<DailyGame, (dateKey: string) => number> = {
  older: editionNumberForDate,
  letters: lettersEditionForDate,
  forgotten: forgottenEditionForDate,
  top10: top10EditionForDate,
};

export function editionFor(game: DailyGame, dateKey: string): number {
  return EDITION[game](dateKey);
}

/** One account's daily rows, per game: each game keeps its own sessions table. */
const DAILY_ROWS: Record<
  DailyGame,
  (ctx: Db, uid: Id<"users">) => Promise<Array<{ status: string; dateKey: string }>>
> = {
  older: (ctx, uid) =>
    ctx.db
      .query("whosOlderSessions")
      .withIndex("by_user_kind_date", (q) => q.eq("userId", uid).eq("kind", "daily"))
      .collect(),
  letters: (ctx, uid) =>
    ctx.db
      .query("missingLettersSessions")
      .withIndex("by_user_kind_date", (q) => q.eq("userId", uid).eq("kind", "daily"))
      .collect(),
  forgotten: (ctx, uid) =>
    ctx.db
      .query("forgottenClubSessions")
      .withIndex("by_user_kind_date", (q) => q.eq("userId", uid).eq("kind", "daily"))
      .collect(),
  top10: (ctx, uid) =>
    ctx.db
      .query("top10Sessions")
      .withIndex("by_user_kind_date", (q) => q.eq("userId", uid).eq("kind", "daily"))
      .collect(),
};

/** When friends answered the challenges one account sent after `createdAfter`, per game. */
const CHALLENGE_ANSWERS: Record<
  DailyGame,
  (ctx: Db, uid: Id<"users">, createdAfter: number) => Promise<Array<{ createdAt: number }>>
> = {
  older: async (ctx, uid, createdAfter) => {
    const sent = await ctx.db
      .query("whosOlderChallenges")
      .withIndex("by_from_created", (q) => q.eq("fromUserId", uid).gt("createdAt", createdAfter))
      .take(10);
    const answers = await Promise.all(
      sent.map((c) =>
        ctx.db
          .query("whosOlderChallengeResults")
          .withIndex("by_challenge", (q) => q.eq("challengeId", c._id))
          .take(50),
      ),
    );
    return answers.flat();
  },
  letters: async (ctx, uid, createdAfter) => {
    const sent = await ctx.db
      .query("missingLettersChallenges")
      .withIndex("by_from_created", (q) => q.eq("fromUserId", uid).gt("createdAt", createdAfter))
      .take(10);
    const answers = await Promise.all(
      sent.map((c) =>
        ctx.db
          .query("missingLettersChallengeResults")
          .withIndex("by_challenge", (q) => q.eq("challengeId", c._id))
          .take(50),
      ),
    );
    return answers.flat();
  },
  forgotten: async (ctx, uid, createdAfter) => {
    const sent = await ctx.db
      .query("forgottenClubChallenges")
      .withIndex("by_from_created", (q) => q.eq("fromUserId", uid).gt("createdAt", createdAfter))
      .take(10);
    const answers = await Promise.all(
      sent.map((c) =>
        ctx.db
          .query("forgottenClubChallengeResults")
          .withIndex("by_challenge", (q) => q.eq("challengeId", c._id))
          .take(50),
      ),
    );
    return answers.flat();
  },
  top10: async (ctx, uid, createdAfter) => {
    const sent = await ctx.db
      .query("top10Challenges")
      .withIndex("by_from_created", (q) => q.eq("fromUserId", uid).gt("createdAt", createdAfter))
      .take(10);
    const answers = await Promise.all(
      sent.map((c) =>
        ctx.db
          .query("top10ChallengeResults")
          .withIndex("by_challenge", (q) => q.eq("challengeId", c._id))
          .take(50),
      ),
    );
    return answers.flat();
  },
};

/** Dates (UTC keys) on which any of these accounts finished the game's daily. */
export async function finishedDailyDates(ctx: Db, game: DailyGame, userIds: Id<"users">[]) {
  const dates: string[] = [];
  for (const uid of userIds) {
    for (const r of await DAILY_ROWS[game](ctx, uid)) if (r.status === "completed") dates.push(r.dateKey);
  }
  return dates;
}

/** Newest rows read per account and game: about half a year, longer than any run so far. */
const RUN_ROWS = 200;

/**
 * The one streak every daily game feeds: Who's Older, Missing Letters,
 * Forgotten Club, Top 10, the Daily Quiz and Daily Survival. Yesterday's game played
 * today (a "challenge" run of that date) can win a broken run back.
 */
export async function dailyRun(ctx: Db, userIds: Id<"users">[], todayKey: string): Promise<DailyStreak> {
  const { dates, late } = await finishedDates(ctx, userIds);
  return computeDailyStreak(dates, todayKey, late);
}

/** The run, and the days themselves: how many were played, and which of the last seven (today last). */
export async function dailyRunWithDays(ctx: Db, userIds: Id<"users">[], todayKey: string) {
  const { dates, late } = await finishedDates(ctx, userIds);
  const days = new Set(dates);
  return {
    ...computeDailyStreak(dates, todayKey, late),
    daysPlayed: days.size,
    week: Array.from({ length: 7 }, (_, i) => days.has(addDaysToDateKey(todayKey, i - 6))),
  };
}

/** Dates on which these accounts finished any daily game, and the dates played a day late. */
async function finishedDates(ctx: Db, userIds: Id<"users">[]): Promise<{ dates: string[]; late: string[] }> {
  const dates: string[] = [];
  const late: string[] = [];
  const read = (rows: Array<{ kind: string; status: string; dateKey: string; completedAt?: number }>) => {
    for (const r of rows) {
      if (r.status !== "completed") continue;
      if (r.kind === "daily") dates.push(r.dateKey);
      else if (r.completedAt && new Date(r.completedAt).toISOString().slice(0, 10) === addDaysToDateKey(r.dateKey, 1)) {
        late.push(r.dateKey);
      }
    }
  };
  for (const uid of userIds) {
    for (const kind of ["daily", "challenge"] as const) {
      read(await ctx.db.query("whosOlderSessions").withIndex("by_user_kind_date", (q) => q.eq("userId", uid).eq("kind", kind)).order("desc").take(RUN_ROWS));
      read(await ctx.db.query("missingLettersSessions").withIndex("by_user_kind_date", (q) => q.eq("userId", uid).eq("kind", kind)).order("desc").take(RUN_ROWS));
      read(await ctx.db.query("forgottenClubSessions").withIndex("by_user_kind_date", (q) => q.eq("userId", uid).eq("kind", kind)).order("desc").take(RUN_ROWS));
      read(await ctx.db.query("top10Sessions").withIndex("by_user_kind_date", (q) => q.eq("userId", uid).eq("kind", kind)).order("desc").take(RUN_ROWS));
    }
    const attempts = await ctx.db
      .query("dailyAttempts")
      .withIndex("by_user_date_sport_mode", (q) => q.eq("userId", uid))
      .order("desc")
      .take(RUN_ROWS);
    for (const a of attempts) if (a.completed) dates.push(a.date);
  }
  return { dates, late };
}

/**
 * Every account this player's streak spans: their own, plus every browser
 * joined to it — by a copied streak link (dailyStreakLinks, any game) or by
 * opening a reminder email for this game (whosOlderReminderLinks). The jump
 * from Instagram's in-app browser to the phone's own one mints a new
 * anonymous account; these links stitch the two back together.
 */
export async function streakUserIds(ctx: Db, game: DailyGame, userId: Id<"users">) {
  const ids = new Set<Id<"users">>([userId]);
  for (const id of await streakGroupMembers(ctx, userId)) ids.add(id);
  const link = await ctx.db
    .query("whosOlderReminderLinks")
    .withIndex("by_user_game", (q) => q.eq("userId", userId).eq("game", gameField(game)))
    .first();
  if (link) {
    const links = await ctx.db
      .query("whosOlderReminderLinks")
      .withIndex("by_reminder", (q) => q.eq("reminderId", link.reminderId))
      .take(20);
    for (const l of links) ids.add(l.userId);
  }
  return [...ids];
}

/** This account's streak-link group: its id and every account in it (none → null, [itself]). */
export async function streakGroupOf(ctx: Db, userId: Id<"users">) {
  const link = await ctx.db
    .query("dailyStreakLinks")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .first();
  if (!link) return { groupId: null, members: [userId] };
  const rows = await ctx.db
    .query("dailyStreakLinks")
    .withIndex("by_group", (q) => q.eq("groupId", link.groupId))
    .take(20);
  return { groupId: link.groupId, members: rows.map((r) => r.userId) };
}

async function streakGroupMembers(ctx: Db, userId: Id<"users">) {
  return (await streakGroupOf(ctx, userId)).members;
}

/** The caller's reminder for this game: the one their browser claimed, else the latest they created. */
export async function currentReminder(ctx: Db, game: DailyGame, userId: Id<"users">) {
  const link = await ctx.db
    .query("whosOlderReminderLinks")
    .withIndex("by_user_game", (q) => q.eq("userId", userId).eq("game", gameField(game)))
    .first();
  if (link) return ctx.db.get(link.reminderId);
  return ctx.db
    .query("whosOlderReminders")
    .withIndex("by_creator_game_created", (q) =>
      q.eq("createdByUserId", userId).eq("game", gameField(game)),
    )
    .order("desc")
    .first();
}

/** The reminder this player sees on the result card: claimed, or created here and pending. */
export async function reminderStatus(ctx: Db, game: DailyGame, userId: Id<"users">) {
  const reminder = await currentReminder(ctx, game, userId);
  if (!reminder || reminder.unsubscribedAt) return { state: "none" as const, email: null };
  return {
    state: reminder.confirmedAt ? ("on" as const) : ("pending" as const),
    email: maskEmail(reminder.email),
  };
}

/** Friends' results on this sender's challenges filed after `since` (the reminder email's line). */
export async function challengeResultsSince(
  ctx: Db,
  game: DailyGame,
  fromUserIds: Id<"users">[],
  createdAfter: number,
  since: number,
) {
  let friends = 0;
  for (const uid of fromUserIds) {
    friends += (await CHALLENGE_ANSWERS[game](ctx, uid, createdAfter)).filter((x) => x.createdAt > since).length;
  }
  return friends;
}

export async function displayName(ctx: Db, userId: Id<"users">) {
  const user = await ctx.db.get(userId);
  return user?.username ?? null;
}
