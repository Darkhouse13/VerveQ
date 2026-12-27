/**
 * "Would you use an app?" (owner 2026-12-25): is a store version worth making.
 * One tap, no form, from the second finished game on. Seen at most three
 * times, once a day (one player met it twice in 75 seconds, 2026-12-27), and
 * never again once answered. The answers are PostHog events:
 * `app_question_shown` and `app_question_answered` { answer }.
 */
import { track } from "@/lib/analytics";
import { hasFinishedGame, isStandalone } from "@/lib/installPrompt";

const KEY = "verveq_app_question";
const DAY_KEY = "verveq_app_question_day";
const MOST = 3;

const today = () => new Date().toDateString();

const seen = (): number => {
  try {
    const kept = localStorage.getItem(KEY);
    return kept === "answered" ? MOST : Number(kept) || 0;
  } catch {
    return MOST;
  }
};

const seenToday = (): boolean => {
  try {
    return localStorage.getItem(DAY_KEY) === today();
  } catch {
    return true;
  }
};

/** Read before this game counts as finished: the first result is never the moment to ask. */
export const appQuestionDue = (): boolean => hasFinishedGame() && !isStandalone() && seen() < MOST && !seenToday();

export function appQuestionShown(): void {
  const n = seen() + 1;
  localStorage.setItem(KEY, String(n));
  localStorage.setItem(DAY_KEY, today());
  track("app_question_shown", { time: n });
}

export function answerAppQuestion(answer: "yes" | "no"): void {
  localStorage.setItem(KEY, "answered");
  track("app_question_answered", { answer });
}
