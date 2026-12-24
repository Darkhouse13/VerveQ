import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "convex/react";
import { HomeFront, type FrontAccount } from "@/components/shell/home/HomeFront";
import type { GameToday } from "@/components/shell/home/frontGames";
import { useAuth } from "@/contexts/AuthContext";
import { usePreferredDailySport } from "@/hooks/usePreferredDailySport";
import { getTodayUTC, isWorldCupEditionActive } from "../../../convex/lib/daily";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";

/**
 * PLAY, the first tab: the home page (components/shell/home) for anyone with a
 * session. This screen only asks the server who is playing and how today went;
 * a result the server hasn't confirmed is absent, never guessed.
 *
 * Which game sits where lives in competeModeTiles.ts. Old /compete links land
 * here on `#more`.
 */

/** Correct answers in a daily attempt's results (server `v.any()` rows). */
function correctCount(results: unknown): { correct: number; total: number } | null {
  if (!Array.isArray(results) || results.length === 0) return null;
  const correct = results.filter(
    (r) => typeof r === "object" && r !== null && (r as { correct?: unknown }).correct === true,
  ).length;
  return { correct, total: results.length };
}

/** Who's Older, Missing Letters and Forgotten Club share one getToday shape. */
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

export default function ShellHomeScreen() {
  const { t } = useTranslation();
  const { user, hasUsername, accountState, isFullAccount } = useAuth();
  // Any server identity with a username, anonymous or full, is an onboarded
  // user. Tab-local guests have no server identity and never pass it.
  const userId = hasUsername && user?._id ? (user._id as Id<"users">) : undefined;
  // Any server identity at all, a silently minted anonymous session included:
  // a reel visitor plays with no username, and their result must show here.
  const hasSession = accountState !== "loggedOut" && accountState !== "loading";
  const profile = useQuery(api.profile.get, userId ? { userId } : "skip");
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
  // Who's Older? — the reel format's daily twin.
  const whosOlderToday = useQuery(api.whosOlder.getToday, hasSession ? {} : "skip");
  // Missing Letters — the twin of the reel the feed runs twice a day.
  const missingLettersToday = useQuery(api.missingLetters.getToday, hasSession ? {} : "skip");
  // Forgotten Club — scored out of its points, not its rounds.
  const forgottenClubToday = useQuery(api.forgottenClub.getToday, hasSession ? {} : "skip");


  const today = useMemo(() => {
    const quiz = correctCount(dailyStatus?.results);
    const games: Partial<Record<string, GameToday>> = {
      whosOlder: dailyGame(whosOlderToday),
      missingLetters: dailyGame(missingLettersToday),
      forgottenClub: dailyGame(forgottenClubToday),
      // A forfeited daily is still spent for the day.
      daily:
        dailyStatus?.completed === true && quiz
          ? { state: "done", score: quiz.correct, total: quiz.total }
          : dailyStatus?.completed === true || dailyStatus?.forfeited === true
            ? { state: "done" }
            : undefined,
      dailySurvival:
        dailySurvivalStatus?.completed === true || dailySurvivalStatus?.forfeited === true ? { state: "done" } : undefined,
    };
    return games;
  }, [dailyStatus, dailySurvivalStatus, whosOlderToday, missingLettersToday, forgottenClubToday]);

  // The header tells the truth about who you are: no session signs in, a
  // session without a username is a guest, a username opens the profile.
  const account: FrontAccount = hasUsername
    ? {
        kind: "named",
        name: user?.username || "Player",
        streak: profile?.stats.currentStreak ?? 0,
        full: isFullAccount === true,
      }
    : { kind: accountState === "loggedOut" ? "out" : accountState === "needsUsername" ? "guest" : "loading" };

  // Window shared with the backend's themed question pool (lib/daily.ts).
  const names = isWorldCupEditionActive(dailySport, getTodayUTC()) ? { daily: t("modes.daily.worldCupName") } : undefined;

  return <HomeFront account={account} today={today} names={names} dailySport={dailySport} />;
}
