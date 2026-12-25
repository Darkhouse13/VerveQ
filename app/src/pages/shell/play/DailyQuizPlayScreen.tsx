/**
 * Daily Challenge on the v2 shell — REUSES the migrated `QuizPlayView`
 * (centered-column "prototype layout") driven by `useDailyQuiz`, so the Daily
 * quiz looks and plays exactly like solo Quiz on the shell while running the
 * server-authoritative DAILY session (`dailyAttempts`): one attempt per day on
 * the shared daily set. Leaving keeps the place; home says "Finish your game".
 *
 * The result shows in place (VerveQ ONE P3.1), with every question, the
 * player's answer and the right one. Coming back to /daily after finishing
 * opens the same page: that is what "See your answers" on home promises.
 */
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "convex/react";
import { useTranslation } from "react-i18next";
import { QuizPlayView } from "@/components/shell/play/QuizPlayView";
import { PlayStage } from "@/components/shell/play/PlayStage";
import { DailyQuizResult, type DailyQuizResultData } from "@/components/shell/play/result/ModeResults";
import { useDailyQuiz } from "@/hooks/useDailyQuiz";
import { usePreferredDailySport } from "@/hooks/usePreferredDailySport";
import { useAuth } from "@/contexts/AuthContext";
import { SHELL_ROUTES } from "@/lib/shellRoutes";
import { api } from "../../../../convex/_generated/api";

function DailyRun({ onFinish, onSpent }: { onFinish: (result: DailyQuizResultData) => void; onSpent: () => void }) {
  const { t } = useTranslation("play");
  const q = useDailyQuiz(onFinish, onSpent);
  return (
    <QuizPlayView
      q={q}
      mode="daily-quiz"
      title={t("dailyQuiz.title")}
      onExit={q.exit}
      loadingLabel={t("dailyQuiz.loadingLabel")}
    />
  );
}

export default function DailyQuizPlayScreen() {
  const { t, i18n } = useTranslation("play");
  const navigate = useNavigate();
  const sport = usePreferredDailySport();
  const { accountState } = useAuth();
  const hasSession = accountState !== "loggedOut" && accountState !== "loading";
  const [result, setResult] = useState<DailyQuizResultData | null>(null);
  // Today's attempt, read once on arrival: a finished one shows its answers,
  // anything else starts (or resumes) the run. Latched, so the attempt this
  // visit starts never swaps the run out mid-game.
  const status = useQuery(api.dailyChallenge.getAttemptStatus, hasSession ? { sport, mode: "quiz" } : "skip");
  const [stage, setStage] = useState<"play" | "over" | null>(null);
  // No server identity (a tab-local guest) has no stored attempt to show.
  if (stage === null && (status !== undefined || accountState === "loggedOut")) {
    setStage(status?.completed || status?.forfeited ? "over" : "play");
  }
  const review = useQuery(
    api.dailyChallenge.getReview,
    hasSession && stage === "over" ? { sport, mode: "quiz", locale: i18n.resolvedLanguage ?? i18n.language } : "skip",
  );

  const exit = () => navigate(SHELL_ROUTES.home);
  if (stage === "play") {
    return (
      <DailyRun
        onFinish={(r) => {
          setResult(r);
          setStage("over");
        }}
        onSpent={() => setStage("over")}
      />
    );
  }
  const shown: DailyQuizResultData | null =
    result ??
    (review
      ? {
          score: review.score,
          total: review.items.length,
          correctCount: review.correctCount,
          sport,
          breakdown: review.items.map((r) => ({ correct: r.outcome === "right", timeTaken: r.timeTaken ?? 0, score: r.points })),
        }
      : null);
  if (shown) return <DailyQuizResult result={shown} review={review ?? null} onExit={exit} />;
  return (
    <PlayStage reserve mode="daily-quiz" title={t("dailyQuiz.title")} onExit={exit}>
      <p className="py-16 text-center font-heading text-title-sm font-bold">{t("dailyQuiz.loadingLabel")}</p>
    </PlayStage>
  );
}
