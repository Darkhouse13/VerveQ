/**
 * FORGOTTEN CLUB — pure rules (no server import, no ambient clock).
 *
 * Five footballers a day, the easy star first, the hardest last. Name a club
 * each one played for: the club nobody remembers is worth 5, the one everybody
 * knows 1. Thirty seconds a player; a wrong or unknown club costs nothing but
 * time; "I don't know" and an empty clock score 0. The day is out of 25.
 *
 * Careers, points and kits come from convex/data/forgottenClub.json; typed text
 * is read by lib/clubMatch.ts. convex/forgottenClub.ts owns the I/O.
 */
import { midnightUTCTimestamp } from "./daily";
import { seededRandom } from "./whosOlder";
import type { ClubMatchData } from "./clubMatch";

export type Look = { skin: number; hair: number; style: string };
export type ForgottenQuestion = {
  id: string;
  first: string;
  last: string;
  no: number;
  level: number;
  look: Look;
  clubs: Array<{ c: string; pts: number }>;
};
export type ForgottenData = ClubMatchData & {
  version: number;
  questions: ForgottenQuestion[];
};

export const FORGOTTEN_ROUNDS = 5;
export const FORGOTTEN_MAX_SCORE = 25;
export const QUESTION_MS = 30_000;
/** The trip of the question to the phone and of the answer back. */
export const GRACE_MS = 4_000;
/**
 * An answer the player gave in time but the connection delivered late still
 * counts, up to this much lateness in total per game. The phone says when it
 * was given, so this is also the most a tampered client can gain in a day.
 */
export const LATE_ALLOWANCE_MS = 20_000;
/** Nobody types this many clubs in thirty seconds; a script does. */
export const MAX_TRIES = 60;

/**
 * The UTC day edition #1 goes live on. The number is in every share, so set it
 * to the launch date before launch and never move it after.
 */
export const FORGOTTEN_EPOCH_DATE_KEY = "2026-12-24";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function forgottenEditionForDate(dateKey: string): number {
  return (
    Math.round(
      (midnightUTCTimestamp(dateKey) - midnightUTCTimestamp(FORGOTTEN_EPOCH_DATE_KEY)) / MS_PER_DAY,
    ) + 1
  );
}

// ── The day's five ──────────────────────────────────────────────────────────

export type DealtDay = { dateKey: string; questionIds: string[] };

/**
 * The five questions for a date, one per level, easiest first. A question
 * never dealt before comes first, in an order fixed by its own id, so adding
 * questions never reshuffles the others; once a level is used up, the one
 * dealt longest ago returns. `history` is every earlier day dealt.
 */
export function pickDay(
  questions: ReadonlyArray<ForgottenQuestion>,
  history: ReadonlyArray<DealtDay>,
): ForgottenQuestion[] {
  const lastDealt = new Map<string, string>();
  for (const day of history) {
    for (const id of day.questionIds) {
      if ((lastDealt.get(id) ?? "") < day.dateKey) lastDealt.set(id, day.dateKey);
    }
  }
  const rank = (q: ForgottenQuestion) => seededRandom(`forgotten-club:${q.id}`)();
  const byTurn = (a: ForgottenQuestion, b: ForgottenQuestion) => {
    const la = lastDealt.get(a.id) ?? "";
    const lb = lastDealt.get(b.id) ?? "";
    if (la !== lb) return la < lb ? -1 : 1;
    return rank(a) - rank(b) || (a.id < b.id ? -1 : 1);
  };
  const picked: ForgottenQuestion[] = [];
  for (let level = 1; level <= FORGOTTEN_ROUNDS; level++) {
    const free = questions.filter((q) => !picked.includes(q));
    // An empty level borrows from the nearest one rather than dealing four.
    const gap = Math.min(...free.map((q) => Math.abs(q.level - level)));
    const next = free.filter((q) => Math.abs(q.level - level) === gap).sort(byTurn)[0];
    if (next) picked.push(next);
  }
  return picked;
}

// ── The clock ───────────────────────────────────────────────────────────────

/** What the player's clock should read. The grace is never shown. */
export function clockLeftMs(openedAt: number, now: number): number {
  return Math.max(0, Math.min(QUESTION_MS, openedAt + QUESTION_MS - now));
}

/** The question can no longer be answered by a client that just arrived. */
export function isExpired(openedAt: number, now: number): boolean {
  return now > openedAt + QUESTION_MS + GRACE_MS;
}

/**
 * Whether an answer arriving now still counts, and how much of the game's late
 * allowance it uses. `elapsedMs` is the player's own clock when they answered.
 */
export function answerInTime(args: {
  openedAt: number;
  now: number;
  elapsedMs?: number;
  lateLeftMs: number;
}): { ok: boolean; lateMs: number } {
  const lateMs = Math.max(0, args.now - (args.openedAt + QUESTION_MS + GRACE_MS));
  if (lateMs === 0) return { ok: true, lateMs: 0 };
  const givenInTime = args.elapsedMs !== undefined && args.elapsedMs >= 0 && args.elapsedMs <= QUESTION_MS + 500;
  return givenInTime && lateMs <= args.lateLeftMs ? { ok: true, lateMs } : { ok: false, lateMs: 0 };
}

// ── Titles ──────────────────────────────────────────────────────────────────

/** Day tripper, Season ticket, Away-day regular, Club historian, Keeper of the archive. */
export const TITLE_FLOORS = [0, 8, 13, 18, 22] as const;

/** Index into TITLE_FLOORS for a day's score. */
export function titleIndex(score: number): number {
  return TITLE_FLOORS.reduce((best, floor, i) => (score >= floor ? i : best), 0);
}

// ── The week against the cat ────────────────────────────────────────────────

/** Monday (UTC) of the date's week. */
export function weekStart(dateKey: string): string {
  const d = new Date(`${dateKey}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/** A day belongs to whoever ends it with more of the five shirts. Five is odd: no draws. */
export function weekScore(days: ReadonlyArray<{ kept: number }>): { you: number; cat: number } {
  const you = days.filter((d) => d.kept * 2 > FORGOTTEN_ROUNDS).length;
  return { you, cat: days.length - you };
}
