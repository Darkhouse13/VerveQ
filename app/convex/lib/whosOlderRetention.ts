/**
 * WHO'S OLDER? retention loop — pure rules (no server import, no ambient clock).
 *
 * Three pieces bring a player back the next day:
 *   1. the DAILY STREAK — UTC dates with a finished daily, any game's, with two
 *      rest days that cover a missed one;
 *   2. the EMAIL REMINDER — one email per edition, sent in the player's
 *      morning, only once they confirmed the address (double opt-in);
 *   3. the CHALLENGE — a finished daily becomes a "beat my 8/10" link to the
 *      same ten pairs, and the sender sees who took it.
 * convex/whosOlder.ts and convex/whosOlderReminders.ts own the I/O.
 */

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** "2026-10-09" + n days, in UTC. */
export function addDaysToDateKey(dateKey: string, days: number): string {
  const t = Date.parse(`${dateKey}T00:00:00Z`) + days * MS_PER_DAY;
  return new Date(t).toISOString().slice(0, 10);
}

/** Rest days a run starts with, and the most it can hold: a missed day spends one, by itself. */
export const REST_DAYS = 2;
/** Every this many days played, a spent rest day comes back. */
export const REST_EARNED_EVERY = 7;

/** A finished edition: a real UTC date from the game's first day to yesterday. */
export function isPastEdition(dateKey: string, epochKey: string, todayKey: string): boolean {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(dateKey) &&
    !Number.isNaN(Date.parse(`${dateKey}T00:00:00Z`)) &&
    addDaysToDateKey(dateKey, 0) === dateKey &&
    dateKey >= epochKey &&
    dateKey < todayKey
  );
}

export type DailyStreak = {
  /** Days PLAYED in the live run (a rest day keeps it alive but is never counted). 0 once it is broken. */
  current: number;
  best: number;
  playedToday: boolean;
  /** Rest days still in hand, after paying for the days missed up to yesterday. */
  rest: number;
  /** Rest days the live run spent between the last two days played, or since the last one. */
  rested: number;
  /** The latest of those missed days was paid for by playing its game the day after. */
  wonBack: boolean;
  /** A run one missed day beyond saving: playing `dateKey`'s game today brings it back. */
  winBack: { days: number; dateKey: string } | null;
};

/** Whole days strictly between two dates. */
function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / MS_PER_DAY) - 1;
}

/**
 * The run over the UTC dates on which any daily game was FINISHED. Today is
 * never a missed day while it is still open. Everything follows from the dates,
 * so there is nothing to store and nothing to drift.
 */
export function computeDailyStreak(
  finishedDateKeys: Iterable<string>,
  todayKey: string,
  /** Dates whose game was played the day after: each pays for one missed day, but is not a day played. */
  wonBack: Iterable<string> = [],
): DailyStreak {
  const late = [...wonBack];
  const days = [...new Set(finishedDateKeys)].filter((d) => d <= todayKey).sort();
  let best = 0;
  let run = 0;
  let rest = REST_DAYS;
  let rested = 0;
  let paid = false;
  let prev: string | null = null;
  // The run that ended when the current one began.
  let lost: { days: number; last: string; rest: number } | null = null;
  /** Days missed after `from` and before `to`, less the one a late game paid for when the rest days fell one short. */
  const missedDays = (from: string, to: string) => {
    const n = daysBetween(from, to);
    paid = n === rest + 1 && run >= 2 && late.some((d) => d > from && d < to);
    return paid ? rest : n;
  };
  for (const d of days) {
    const missed = prev === null ? 0 : missedDays(prev, d);
    if (prev !== null && missed > rest) {
      lost = { days: run, last: prev, rest };
      run = 0;
      rest = REST_DAYS;
      rested = 0;
    } else {
      rest -= missed;
      rested = missed;
    }
    run += 1;
    if (run % REST_EARNED_EVERY === 0) rest = Math.min(REST_DAYS, rest + 1);
    best = Math.max(best, run);
    prev = d;
  }
  if (prev === null) return { current: 0, best: 0, playedToday: false, rest: REST_DAYS, rested: 0, wonBack: false, winBack: null };

  const playedToday = prev === todayKey;
  const missedNow = playedToday ? 0 : missedDays(prev, todayKey);
  const alive = missedNow <= rest;
  // Broken by exactly one day: with yesterday filled in, the rest days cover it.
  // Still open to a player whose first game back today already began a new run.
  const broken = !alive ? { days: run, last: prev, rest } : playedToday && run === 1 ? lost : null;
  const winBack =
    broken && broken.days >= 2 && daysBetween(broken.last, todayKey) - broken.rest === 1
      ? { days: broken.days, dateKey: addDaysToDateKey(todayKey, -1) }
      : null;
  if (!alive) return { current: 0, best, playedToday, rest: REST_DAYS, rested: 0, wonBack: false, winBack };
  return { current: run, best, playedToday, rest: rest - missedNow, rested: playedToday ? rested : missedNow, wonBack: paid, winBack };
}

// ── Email reminder ──────────────────────────────────────────────────────────

/** The reminder lands in the player's morning: from 09:00 local … */
export const REMINDER_LOCAL_HOUR_FROM = 9;
/** … and never after 21:59 local. A day whose window was missed is skipped. */
export const REMINDER_LOCAL_HOUR_TO = 21;
/** A subscriber who has not finished a daily for this long stops getting mail. */
export const REMINDER_DORMANT_DAYS = 14;
/** At most this many new reminder sign-ups per player per day (abuse cap). */
export const REMINDER_SIGNUPS_PER_DAY = 3;
/** A pending address gets at most one confirmation email per this window. */
export const REMINDER_CONFIRM_RESEND_MS = 60 * 60 * 1000;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Lower-cased, trimmed address, or null when it is not a plausible email. */
export function normalizeEmail(raw: string): string | null {
  const email = raw.trim().toLowerCase();
  if (email.length > 254 || !EMAIL_RE.test(email)) return null;
  return email;
}

/** "jo***@gmail.com" — what the app shows back; the full address never leaves the server. */
export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  return `${local.slice(0, 2)}${"*".repeat(Math.max(1, Math.min(3, local.length - 2)))}@${domain}`;
}

/** A valid IANA zone, or "UTC". The browser reports it; never trust it blindly. */
export function safeTimeZone(tz: string | undefined | null): string {
  if (!tz || tz.length > 64) return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return tz;
  } catch {
    return "UTC";
  }
}

export function localHour(nowMs: number, timeZone: string): number {
  const h = new Intl.DateTimeFormat("en-US", {
    timeZone: safeTimeZone(timeZone),
    hour: "numeric",
    hourCycle: "h23",
  }).format(new Date(nowMs));
  return Number(h) % 24;
}

/**
 * Whether this subscriber gets today's reminder on this run. The edition is
 * the UTC date, so a player east of UTC can be mailed as soon as the edition
 * flips; one west of UTC waits for their own morning.
 */
export function reminderDue(args: {
  nowMs: number;
  todayKey: string;
  timeZone: string;
  lastSentDateKey?: string | null;
  playedToday: boolean;
  lastFinishedDateKey?: string | null;
  confirmedAt: number;
}): boolean {
  if (args.lastSentDateKey === args.todayKey || args.playedToday) return false;
  const h = localHour(args.nowMs, args.timeZone);
  if (h < REMINDER_LOCAL_HOUR_FROM || h > REMINDER_LOCAL_HOUR_TO) return false;
  const dormantCutoff = addDaysToDateKey(args.todayKey, -REMINDER_DORMANT_DAYS);
  const lastActive = args.lastFinishedDateKey ?? new Date(args.confirmedAt).toISOString().slice(0, 10);
  return lastActive >= dormantCutoff;
}

/** "14h 22m" until the next UTC midnight — when the streak breaks. */
export function hoursMinutesUntilMidnightUTC(nowMs: number): string {
  const next = Math.floor(nowMs / MS_PER_DAY + 1) * MS_PER_DAY;
  const mins = Math.max(0, Math.floor((next - nowMs) / 60_000));
  return `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, "0")}m`;
}

// ── Challenge ───────────────────────────────────────────────────────────────

export type ChallengeVerdict = "won" | "lost" | "tie";

/** From the challenged player's side. */
export function challengeVerdict(mine: number, theirs: number): ChallengeVerdict {
  if (mine > theirs) return "won";
  if (mine < theirs) return "lost";
  return "tie";
}

// ── Streak links (docs/RETURN_LOOP.md part C) ───────────────────────────────

/** A copied streak link works for a week … */
export const STREAK_TRANSFER_TTL_MS = 7 * 24 * 60 * 60 * 1000;
/** … for at most this many browsers … */
export const STREAK_TRANSFER_MAX_CLAIMS = 3;
/** … and an account mints at most this many a day. */
export const STREAK_TRANSFERS_PER_DAY = 5;
/** One player's browsers: a phone's in-app and own browser, a laptop, a spare. */
export const STREAK_GROUP_MAX = 5;

export type StreakTransferState = "ok" | "expired" | "used_up" | "own";

export function streakTransferState(
  transfer: { fromUserId: string; expiresAt: number; claimCount: number },
  claimerId: string,
  now: number,
): StreakTransferState {
  if (transfer.fromUserId === claimerId) return "own";
  if (now > transfer.expiresAt) return "expired";
  if (transfer.claimCount >= STREAK_TRANSFER_MAX_CLAIMS) return "used_up";
  return "ok";
}

/** The key in Instagram's address bar works for half an hour after the page last asked for it … */
export const CARRY_KEY_TTL_MS = 30 * 60 * 1000;

/**
 * … and only where it was made: same network, same phone screen. A person who
 * opens the page from Instagram's own menu is there; a friend who is sent the
 * copied address is not, and must get a game of their own. `ipKey` as
 * anonymousOnboardingIp derives it. One line hands a phone 2^64 IPv6 addresses,
 * so those count by their first half. Null when either is not known.
 */
export function placeOf(ipKey: string | null, device: string): string | null {
  if (!ipKey || !/^(ios|android) \d{2,5}x\d{2,5}$/.test(device)) return null;
  const ip = ipKey.replace(/^ip:/, "");
  if (!ip.includes(":")) return `${ip} ${device}`;
  const [head, tail = ""] = ip.split("::");
  const before = head ? head.split(":") : [];
  const after = tail ? tail.split(":") : [];
  const all = ip.includes("::") ? [...before, ...Array<string>(Math.max(0, 8 - before.length - after.length)).fill("0"), ...after] : before;
  return `${all.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":")} ${device}`;
}

export function carryKeyState(
  key: { fromUserId: string; expiresAt: number; claimCount: number; here: string },
  claimerId: string,
  here: string | null,
  now: number,
): StreakTransferState | "elsewhere" {
  if (key.fromUserId === claimerId) return "own";
  if (now > key.expiresAt) return "expired";
  if (key.claimCount > 0) return "used_up";
  return here !== null && here === key.here ? "ok" : "elsewhere";
}

/**
 * Joining two accounts' streak groups. Each side is its group (id + members),
 * or a lone account with no group yet (`groupId: null`, members = [itself]).
 * The merged group keeps the sender's group id when it has one, else the
 * claimer's, else starts one named after the sender. Refused past the cap, so
 * a shared link can't pool a crowd into one streak.
 */
export function planStreakMerge(
  from: { userId: string; groupId: string | null; members: string[] },
  to: { userId: string; groupId: string | null; members: string[] },
): { ok: true; groupId: string; members: string[]; alreadyLinked: boolean } | { ok: false; reason: "group_full" } {
  if (from.groupId && from.groupId === to.groupId) {
    return { ok: true, groupId: from.groupId, members: [...new Set(from.members)], alreadyLinked: true };
  }
  const members = [...new Set([...from.members, ...to.members])];
  if (members.length > STREAK_GROUP_MAX) return { ok: false, reason: "group_full" };
  return { ok: true, groupId: from.groupId ?? to.groupId ?? from.userId, members, alreadyLinked: false };
}
