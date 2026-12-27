/**
 * useDailyQuiz — the Daily Challenge (quiz) game loop, shaped to the shared
 * `SoloQuizState` so it can drive the exact same `QuizPlayView` as solo Quiz.
 *
 * This is a faithful port of the former v1 `DailyQuizScreen` loop: every decision
 * stays server-authoritative and the Daily GATING is preserved EXACTLY —
 * `dailyChallenge.getOrCreateChallenge / startAttempt / getQuestion (the daily
 * set, by attempt + index) / submitAnswer / completeAttempt`, the
 * one-attempt-per-day check (`getAttemptStatus`). Leaving never ends the day's
 * quiz: coming back after a while away costs the question that was open, and
 * the back button keeps the place (startAttempt resumes it). The flow
 * uses the DAILY session (`dailyAttempts`), never a regular quiz session, and
 * none of the daily backend is touched. On completion it hands the scored run
 * to `onFinish`, and the screen shows its result in place (VerveQ ONE P3.1 —
 * this used to route to the v1 `/daily-results` page).
 */
import { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery } from "convex/react";
import { usePreferredDailySport } from "@/hooks/usePreferredDailySport";
import { useTranslation } from "react-i18next";
import { notify } from "@/lib/notify";
import { friendlyError, isAlreadyAttemptedError } from "@/lib/errors";
import { api } from "../../convex/_generated/api";
import { useAntiCheat } from "@/hooks/useAntiCheat";
import { useAuth } from "@/contexts/AuthContext";
import {
  startRun,
  resumeRun,
  completeRun,
  abandonRun,
  noteQuestionAnswered,
} from "@/lib/gameAnalytics";
import { SHELL_ROUTES } from "@/lib/shellRoutes";
import type { Id } from "../../convex/_generated/dataModel";
import type { SoloQuizState } from "@/hooks/useSoloQuiz";
import type { DailyQuizResultData } from "@/components/shell/play/result/ModeResults";

const MAX_QUESTIONS = 10;
/** What is sent for a question the player walked away from; no option can match it. */
const LEFT_THE_PAGE = "__left_the_page__";
const AUTO_ADVANCE_DELAY_MS = 2000;

interface DailyQuestionData {
  question: string;
  options: string[];
  // Canonical English options (same order) — submitted so grading stays canonical.
  optionValues: string[];
  checksum: string;
  category: string;
  imageUrl?: string | null;
  questionStartedAt: number;
}

export interface DailyQuizState extends SoloQuizState {
  /** Back to home; the place is kept. */
  exit: () => void;
}

export function useDailyQuiz(
  onFinish: (result: DailyQuizResultData) => void,
  /** Today's quiz turned out to be finished already (another tab, another phone). */
  onSpent: () => void,
): DailyQuizState {
  const { t, i18n } = useTranslation("play");
  const navigate = useNavigate();
  // Resolved via the shared helper (URL ?sport= → saved preference → football)
  // so this play loop, its getAttemptStatus query, and the launch point that
  // navigated here all agree on the same subject.
  const sport = usePreferredDailySport();
  const { accountState } = useAuth();

  const [attemptId, setAttemptId] = useState<Id<"dailyAttempts"> | null>(null);
  const [question, setQuestion] = useState<DailyQuestionData | null>(null);
  const [questionNum, setQuestionNum] = useState(0);
  const [totalScore, setTotalScore] = useState(0);
  const [results, setResults] = useState<Array<{ correct: boolean; timeTaken: number; score: number }>>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [checkResult, setCheckResult] = useState<{
    correct: boolean;
    explanation?: string | null;
    score: number;
    timeTaken: number;
  } | null>(null);
  const [timer, setTimer] = useState(0);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [attemptFinished, setAttemptFinished] = useState(false);
  const [zoomImage, setZoomImage] = useState<string | null>(null);
  const [revealedAnswer, setRevealedAnswer] = useState<string | null>(null);

  const startTime = useRef(Date.now());
  const lastDailyQuestionKey = useRef<string | null>(null);
  const answerSubmitInFlight = useRef(false);
  const startAttemptInFlight = useRef(false);
  const localAttemptSport = useRef<string | null>(null);
  const autoAdvanceInFlight = useRef(false);
  const autoAdvanceTimeoutRef = useRef<number | null>(null);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;
  const onSpentRef = useRef(onSpent);
  onSpentRef.current = onSpent;

  const getOrCreateChallengeMut = useMutation(api.dailyChallenge.getOrCreateChallenge);
  const startAttemptMut = useMutation(api.dailyChallenge.startAttempt);
  const attemptStatus = useQuery(api.dailyChallenge.getAttemptStatus, { sport, mode: "quiz" });
  const dailyQuestion = useQuery(
    api.dailyChallenge.getQuestion,
    // Unsubscribe the moment the attempt ends, BEFORE
    // the server marks it: the live query re-runs on that write and throws
    // "Attempt already finished", which crashes the render.
    attemptId && !attemptFinished && questionNum < MAX_QUESTIONS
      ? {
          attemptId,
          questionIndex: questionNum,
          locale: i18n.resolvedLanguage ?? i18n.language,
        }
      : "skip",
  );
  const submitAnswerMut = useMutation(api.dailyChallenge.submitAnswer);
  const completeAttemptMut = useMutation(api.dailyChallenge.completeAttempt);

  // Read through a ref, NOT as a dependency of the start effect below: that
  // effect's deps drive the one-attempt-per-day gate, so adding accountState
  // would re-run the gate and mint a second server attempt every time auth
  // settled — inventing games nobody started.
  const accountStateRef = useRef(accountState);
  accountStateRef.current = accountState;

  // Start (or block) the daily attempt — one attempt per day, server-enforced.
  useEffect(() => {
    if (attemptStatus === undefined) return;
    // A mid-run attempt (≥1 answer, still continuable) is resumed, not refused.
    if (attemptStatus && !attemptStatus.resumable) {
      const hasLocalAttempt = localAttemptSport.current === sport || attemptId !== null;
      if (startAttemptInFlight.current || hasLocalAttempt) return;
      onSpentRef.current();
      return;
    }
    if (startAttemptInFlight.current || localAttemptSport.current === sport || attemptId !== null) {
      return;
    }

    startAttemptInFlight.current = true;
    localAttemptSport.current = sport;
    (async () => {
      try {
        await getOrCreateChallengeMut({ sport, mode: "quiz" });
        const started = await startAttemptMut({ sport, mode: "quiz" });
        const aid = started.attemptId;
        // Resume where the server says the run stands (a mid-run attempt, or
        // an expired one whose question 1 was recorded as a timeout).
        const resumeAt = started.resumeAt ?? 0;
        // All ten answered but never closed (left during the last reveal): there
        // is no question left to show, so close it and show its result.
        if (resumeAt >= MAX_QUESTIONS) {
          await completeAttemptMut({ attemptId: aid });
          onSpentRef.current();
          return;
        }
        if (resumeAt > 0) {
          const prior = Array.isArray(started.results)
            ? (started.results as Array<{ correct: boolean; timeTaken: number; score: number }>)
            : [];
          setResults(prior.map(({ correct, timeTaken, score }) => ({ correct, timeTaken, score })));
          setTotalScore(started.score ?? 0);
          setQuestionNum(resumeAt);
        }
        // A game genuinely began — the server minted the attempt, and the
        // attempt IS this mode's session (there is no quizSession here).
        if (resumeAt > 0) resumeRun(aid, "daily", resumeAt);
        else startRun(aid, "daily", { accountState: accountStateRef.current });
        setAttemptId(aid);
        setLoading(false);
        startTime.current = Date.now();
      } catch (e) {
        if (isAlreadyAttemptedError(e)) {
          onSpentRef.current();
        } else {
          notify.error(friendlyError(e, t("dailyQuiz.startFailedToast")));
          navigate(-1);
        }
        localAttemptSport.current = null;
      } finally {
        startAttemptInFlight.current = false;
      }
    })();
  }, [attemptId, attemptStatus, completeAttemptMut, getOrCreateChallengeMut, navigate, sport, startAttemptMut, t]);

  // Every way out of a live attempt (the back button, browser back, a shell route
  // change). Reads the attempt through a ref so the cleanup sees the one live
  // at unmount rather than the null captured on mount. abandonRun ignores runs
  // that already ended, so neither a finished attempt nor an explicit forfeit
  // below can be reported twice.
  const liveAttemptRef = useRef<Id<"dailyAttempts"> | null>(null);
  liveAttemptRef.current = attemptId;
  // The last answer ends the quiz on the server: leaving during its reveal is a finish.
  const finalScoreRef = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (finalScoreRef.current !== null) completeRun(liveAttemptRef.current, { score: finalScoreRef.current });
      else abandonRun(liveAttemptRef.current);
    },
    [],
  );

  useEffect(() => {
    if (dailyQuestion) {
      const questionKey = `${questionNum}:${dailyQuestion.checksum}`;
      if (lastDailyQuestionKey.current === questionKey) return;
      lastDailyQuestionKey.current = questionKey;
      setQuestion(dailyQuestion);
      setRevealedAnswer(null);
      setSelected(null);
      setRevealed(false);
      setCheckResult(null);
      startTime.current = dailyQuestion.questionStartedAt ?? Date.now();
      setTimer(Math.max(0, Math.floor((Date.now() - startTime.current) / 1000)));
    }
  }, [dailyQuestion, questionNum]);

  useEffect(() => {
    if (revealed || loading || !question) return;
    const updateTimer = () => {
      setTimer(Math.max(0, Math.floor((Date.now() - startTime.current) / 1000)));
    };
    updateTimer();
    const id = setInterval(updateTimer, 250);
    return () => clearInterval(id);
  }, [revealed, loading, question]);

  const handleCheck = useCallback(
    async (optionIndex: number | null) => {
      if (
        !question ||
        !attemptId ||
        checking ||
        answerSubmitInFlight.current ||
        revealed
      )
        return;
      answerSubmitInFlight.current = true;
      setSelected(optionIndex);
      setChecking(true);
      try {
        const res = await submitAnswerMut({
          attemptId,
          // Canonical English value — grading compares against correctAnswer.
          answer: optionIndex === null ? LEFT_THE_PAGE : question.optionValues[optionIndex],
          questionIndex: questionNum,
        });
        noteQuestionAnswered(attemptId);
        if (questionNum + 1 >= MAX_QUESTIONS) finalScoreRef.current = res.totalScore;
        setRevealedAnswer(res.correctAnswer);
        setRevealed(true);
        setCheckResult({
          correct: res.correct,
          explanation: res.explanation,
          score: res.score,
          timeTaken: res.timeTaken,
        });
        setTotalScore(res.totalScore);
        setResults((r) => [
          ...r,
          { correct: res.correct, timeTaken: res.timeTaken, score: res.score },
        ]);
      } catch (error) {
        notify.error(friendlyError(error, t("dailyQuiz.checkFailedToast")));
      } finally {
        answerSubmitInFlight.current = false;
        setChecking(false);
      }
    },
    [attemptId, checking, question, questionNum, revealed, submitAnswerMut, t],
  );

  // Back after a while away: the question that was open is missed, the quiz goes on.
  useAntiCheat(
    useCallback(() => {
      if (!question || !attemptId || revealed || checking) return;
      notify.info(t("leftPage"));
      void handleCheck(null);
    }, [question, attemptId, revealed, checking, handleCheck, t]),
    { warningMessage: t("leaveRule") },
  );

  const onOption = useCallback(
    (idx: number) => {
      if (revealed || checking || answerSubmitInFlight.current) return;
      void handleCheck(idx);
    },
    [revealed, checking, handleCheck],
  );

  const advanceAfterReveal = useCallback(async () => {
    if (autoAdvanceInFlight.current || !revealed) return;
    autoAdvanceInFlight.current = true;
    try {
      if (questionNum + 1 >= MAX_QUESTIONS) {
        // Stop the getQuestion subscription before completeAttempt lands.
        setAttemptFinished(true);
        if (attemptId) {
          try {
            await completeAttemptMut({ attemptId });
          } catch {
            /* continue to results */
          }
        }
        // Reported before setAttemptId(null) clears the key. No `result`: the
        // daily is scored, it has no win/loss.
        completeRun(attemptId, { score: totalScore });
        setAttemptId(null);
        const finalResults =
          results.length > questionNum || !checkResult
            ? results
            : [
                ...results,
                {
                  correct: checkResult.correct,
                  timeTaken: checkResult.timeTaken,
                  score: checkResult.score,
                },
              ];
        // The share grid (🟩 fast / 🟨 right / 🟥 wrong) is built from these
        // rows on the result screen (answerGrid).
        onFinishRef.current({
          score: totalScore,
          total: MAX_QUESTIONS,
          correctCount: finalResults.filter((r) => r.correct).length,
          sport,
          breakdown: finalResults,
        });
      } else {
        setQuestionNum((n) => n + 1);
      }
    } finally {
      autoAdvanceInFlight.current = false;
    }
  }, [attemptId, checkResult, completeAttemptMut, questionNum, results, revealed, sport, totalScore]);

  useEffect(() => {
    if (!revealed) return;
    if (autoAdvanceTimeoutRef.current !== null) {
      window.clearTimeout(autoAdvanceTimeoutRef.current);
    }
    autoAdvanceTimeoutRef.current = window.setTimeout(() => {
      autoAdvanceTimeoutRef.current = null;
      void advanceAfterReveal();
    }, AUTO_ADVANCE_DELAY_MS);
    return () => {
      if (autoAdvanceTimeoutRef.current !== null) {
        window.clearTimeout(autoAdvanceTimeoutRef.current);
        autoAdvanceTimeoutRef.current = null;
      }
    };
  }, [advanceAfterReveal, revealed]);

  // The place is kept: home says "Finish your game". The unmount above reports the exit.
  const exit = useCallback(() => navigate(SHELL_ROUTES.home, { replace: true }), [navigate]);

  const correctIdx =
    question && revealedAnswer
      ? question.optionValues.indexOf(revealedAnswer)
      : -1;

  return {
    loading: loading || !question,
    question: question
      ? {
          question: question.question,
          options: question.options,
          optionValues: question.optionValues,
          difficulty: "",
          checksum: question.checksum,
          category: question.category,
          imageUrl: question.imageUrl,
        }
      : null,
    questionNum: questionNum + 1,
    maxQuestions: MAX_QUESTIONS,
    totalScore,
    timer,
    selected,
    revealed,
    checking,
    correctIdx,
    checkResult: checkResult
      ? { correct: checkResult.correct, explanation: checkResult.explanation }
      : null,
    verdicts: results.map((r) => r.correct),
    isCameFirst: false,
    badgeLabel: t("dailyQuiz.title"),
    zoomImage,
    setZoomImage,
    onOption,
    exit,
  };
}
