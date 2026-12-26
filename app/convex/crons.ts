import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.daily("daily-challenge-generator", { hourUTC: 0, minuteUTC: 1 }, internal.dailyChallenge.generateTodaysChallenges);
// season-check and elo-decay-check ended 2026-11-27 with the ranked modes
// (lighter plan); ratings and seasons stay in the database, frozen.
// live-match-stale-check was removed 2026-07 with the liveMatches subsystem.
crons.interval("expired-session-cleanup", { hours: 1 }, internal.maintenance.cleanupExpiredSessions, {});
// Quiz slice catalogs (lib/questionCatalog) refresh on demand from
// createSession — no cron; questionCatalog.rebuildAll stays for manual runs.
crons.interval("async-duel-expiry", { hours: 1 }, internal.duels.expireStaleDuels, {});
// The question lists the rooms draw from.
crons.daily("arena-question-pools", { hourUTC: 0, minuteUTC: 10 }, internal.arenaPools.refreshAll, {});
crons.interval("challenge-arena-expiry", { hours: 1 }, internal.challengeArenas.expireStaleArenas);
// Founder ops: emails the prior UTC day's unique-player count (incl. guests).
crons.daily("daily-active-users-email", { hourUTC: 0, minuteUTC: 30 }, internal.opsActiveUsers.emailDailyReport, {});
// THE DRAW: pregenerate today's board (P0-runtime reroll chain, idempotent —
// draw.ts also generates lazily on the first request if this hasn't run).
crons.daily("draw-daily-board", { hourUTC: 0, minuteUTC: 2 }, internal.drawBoards.generateTodaysBoard, {});
// THE WEEKEND (fantasy) ended 2026-11-27: its 12 crons (fixture sync, locks,
// scoring, settlement, court, transfers, squad reconcile, season stats,
// availability, draft rooms, club catalog) and the API-Football plan behind
// them are gone; its code and tables were deleted 2026-11-28.
// Who's Older email reminders ended the same day (zero sign-ups ever).

export default crons;
