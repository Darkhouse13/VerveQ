import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "convex/react";
import { HomeFront, type FrontAccount } from "@/components/shell/home/HomeFront";
import type { GameToday } from "@/components/shell/home/frontGames";
import { useDrawToday } from "@/hooks/useDrawToday";
import { useAuth } from "@/contexts/AuthContext";
import { usePreferredDailySport } from "@/hooks/usePreferredDailySport";
import { getTodayUTC, isWorldCupEditionActive } from "../../../convex/lib/daily";
import { api } from "../../../convex/_generated/api";

/**
 * PLAY, the first tab: the home page (components/shell/home) for anyone with a
 * session. This screen only asks the server who is playing and how today went;
 * a result the server hasn't confirmed is absent, never guessed.
 *
 * Which game sits where lives in competeModeTiles.ts. Old /compete links land
 * here on `#more`.
 */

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
  // Any server identity at all, a silently minted anonymous session included:
  // a reel visitor plays with no username, and their result must show here.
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
  // The Draw: opponents beaten out of five.
  const drawToday = useDrawToday(hasSession);

  const today = useMemo(() => {
    const games: Partial<Record<string, GameToday>> = {
      whosOlder: dailyGame(whosOlderToday),
      missingLetters: dailyGame(missingLettersToday),
      forgottenClub: dailyGame(forgottenClubToday),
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
  }, [dailyStatus, dailySurvivalStatus, whosOlderToday, missingLettersToday, forgottenClubToday, drawToday]);

  // The header tells the truth about who you are: no session signs in, a
  // session without a username is a guest, a username opens the profile.
  const account: FrontAccount = hasUsername
    ? {
        kind: "named",
        name: user?.username || "Player",
        streak: run?.current ?? 0,
        full: isFullAccount === true,
      }
    : { kind: accountState === "loggedOut" ? "out" : accountState === "needsUsername" ? "guest" : "loading" };

  // Window shared with the backend's themed question pool (lib/daily.ts).
  const names = isWorldCupEditionActive(dailySport, getTodayUTC()) ? { daily: t("modes.daily.worldCupName") } : undefined;

  return <HomeFront account={account} today={today} names={names} dailySport={dailySport} run={run ?? undefined} />;
}
