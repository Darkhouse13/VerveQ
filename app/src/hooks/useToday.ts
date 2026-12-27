/**
 * How today went for this player: each daily game's round and the streak they
 * share. Asked by Home and Profile. A result the server hasn't confirmed is
 * absent, never guessed.
 */
import { useMemo } from "react";
import { useQuery } from "convex/react";
import type { GameToday } from "@/components/shell/home/frontGames";
import { useAuth } from "@/contexts/AuthContext";
import { useDrawToday } from "@/hooks/useDrawToday";
import { usePreferredDailySport } from "@/hooks/usePreferredDailySport";
import { api } from "../../convex/_generated/api";

/** The Daily Quiz and Daily Survival both have ten questions. */
const ATTEMPT_QUESTIONS = 10;

/** Right answers in a daily attempt: a row per quiz question, a tally for a Survival run. */
function rightAnswers(results: unknown): number | null {
  if (Array.isArray(results)) return results.filter((r) => (r as { correct?: unknown } | null)?.correct === true).length;
  const n = (results as { correctCount?: unknown } | null | undefined)?.correctCount;
  return typeof n === "number" ? n : null;
}

function attemptGame(
  status: { completed: boolean; forfeited: boolean; resumable: boolean; results?: unknown } | null | undefined,
): GameToday | undefined {
  if (status?.resumable) return { state: "active" };
  if (!status?.completed && !status?.forfeited) return undefined;
  const right = rightAnswers(status.results);
  return right === null ? { state: "done" } : { state: "done", score: right, total: ATTEMPT_QUESTIONS };
}

/** Who's Older, Missing Letters, Forgotten Club and Top 10 share one getToday shape. */
function dailyGame(
  today:
    | { daily: { status: string; score: number; totalRounds: number | null; maxScore?: number } | null }
    | undefined,
): GameToday | undefined {
  const daily = today?.daily;
  if (daily?.status === "active") return { state: "active" };
  if (daily?.status !== "completed") return undefined;
  const total = daily.maxScore ?? daily.totalRounds;
  return total ? { state: "done", score: daily.score, total } : { state: "done" };
}

export function useToday() {
  const { accountState } = useAuth();
  const hasSession = accountState !== "loggedOut" && accountState !== "loading";
  // The daily quiz reflects (and launches) the user's preferred subject; the
  // status query and the launch nav below must use this same value.
  const dailySport = usePreferredDailySport();
  const dailyStatus = useQuery(
    api.dailyChallenge.getAttemptStatus,
    hasSession ? { sport: dailySport, mode: "quiz" } : "skip",
  );
  // Daily Survival is football-only by design (the shared run).
  const dailySurvivalStatus = useQuery(
    api.dailyChallenge.getAttemptStatus,
    hasSession ? { sport: "football", mode: "survival" } : "skip",
  );
  const run = useQuery(api.dailyRun.get, hasSession ? {} : "skip");
  // Who's Older? — the reel format's daily twin.
  const whosOlderToday = useQuery(api.whosOlder.getToday, hasSession ? {} : "skip");
  // Missing Letters — the twin of the reel the feed runs twice a day.
  const missingLettersToday = useQuery(api.missingLetters.getToday, hasSession ? {} : "skip");
  // Forgotten Club — scored out of its points, not its rounds.
  const forgottenClubToday = useQuery(api.forgottenClub.getToday, hasSession ? {} : "skip");
  // Top 10 — names found out of ten.
  const top10Today = useQuery(api.top10.getToday, hasSession ? {} : "skip");
  // The Draw: opponents beaten out of five.
  const drawToday = useDrawToday(hasSession);

  const today = useMemo(() => {
    const games: Partial<Record<string, GameToday>> = {
      whosOlder: dailyGame(whosOlderToday),
      missingLetters: dailyGame(missingLettersToday),
      forgottenClub: dailyGame(forgottenClubToday),
      top10: dailyGame(top10Today),
      daily: attemptGame(dailyStatus),
      dailySurvival: attemptGame(dailySurvivalStatus),
      draw:
        !drawToday || drawToday.state === "open"
          ? undefined
          : drawToday.state === "active"
            ? { state: "active" }
            : { state: "done", score: drawToday.beaten, total: drawToday.of },
    };
    return games;
  }, [dailyStatus, dailySurvivalStatus, whosOlderToday, missingLettersToday, forgottenClubToday, top10Today, drawToday]);

  return { today, run, dailySport };
}
