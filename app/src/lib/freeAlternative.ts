import { SHELL_ROUTES } from "@/lib/shellRoutes";

/**
 * What a visitor without an account can play instead of the ranked mode they
 * asked for: that game's free daily. The server refuses ranked Quiz/Survival
 * runs to guests (quizSessions.createSession and survivalSessions.startGame
 * assert a full account), so the gate must never promise a casual run.
 */
export function freeAlternative(next: string): { to: string; key: "altDaily" | "altSurvival" } | null {
  const url = new URL(next, "https://verveq.invalid");
  if (url.pathname === SHELL_ROUTES.quizPlay) {
    const sport = url.searchParams.get("sport") ?? "football";
    return { to: `${SHELL_ROUTES.dailyPlay}?sport=${encodeURIComponent(sport)}`, key: "altDaily" };
  }
  if (url.pathname === SHELL_ROUTES.survivalPlay) {
    return { to: SHELL_ROUTES.dailySurvival, key: "altSurvival" };
  }
  return null;
}
