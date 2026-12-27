/**
 * "Next today" on a result screen: the next of today's dailies the player has
 * not finished, in Home's Today-row order — then Home, whose Today row holds
 * the rest of the day's games.
 *
 * Two entry points:
 *  - `nextTodayTarget` — the reel games (Who's Older, Missing Letters,
 *    Forgotten Club, Top 10), which point at each other in turn and then Home;
 *  - `nextTodayFrom` — all the dailies (with the Daily Quiz, The Draw and Daily
 *    Survival), walking the Today row from the one just played. The solo
 *    modes pass `null` and get the first unfinished daily.
 */
import { SHELL_ROUTES } from "@/lib/shellRoutes";
import { DAILY_GAMES, type DailyGame } from "../../../../../convex/lib/dailyGameNames";

/** Every daily on Home's Today row: the reel games plus the Daily Quiz, The Draw and Daily Survival. */
export type TodayGame = DailyGame | "quiz" | "survival" | "draw";

export type NextToday =
  | { kind: "game"; game: TodayGame; route: string }
  | { kind: "home"; route: string };

/** Home's Today row, left to right. */
export const TODAY_ORDER: ReadonlyArray<TodayGame> = ["older", "letters", "forgotten", "top10", "quiz", "draw", "survival"];

const TODAY_ROUTE: Record<TodayGame, string> = {
  older: SHELL_ROUTES.whosOlderPlay,
  letters: SHELL_ROUTES.missingLettersPlay,
  forgotten: SHELL_ROUTES.forgottenClubPlay,
  top10: SHELL_ROUTES.top10Play,
  quiz: SHELL_ROUTES.dailyPlay,
  survival: "/daily-survival",
  draw: "/draw",
};

const HOME: NextToday = { kind: "home", route: SHELL_ROUTES.home };

/** The first game after `current` in `order` (wrapping) that is not known to be done. */
function nextIn<G extends TodayGame>(
  order: ReadonlyArray<G>,
  current: G | null,
  done: Partial<Record<G, boolean | undefined>>,
): NextToday {
  const start = current ? order.indexOf(current) + 1 : 0;
  for (let i = 0; i < order.length; i++) {
    const game = order[(start + i) % order.length];
    if (game === current) continue;
    if (done[game] !== true) return { kind: "game", game, route: TODAY_ROUTE[game] };
  }
  return HOME;
}

/**
 * @param current the reel game whose result is on screen
 * @param done    per other reel game, whether today's edition is finished;
 *                `undefined` (still loading, or no account yet) points at it.
 */
export function nextTodayTarget(
  current: DailyGame,
  done: Partial<Record<DailyGame, boolean | undefined>>,
): NextToday {
  return nextIn(DAILY_GAMES, current, done);
}

/**
 * @param current the daily whose result is on screen, or `null` for a non-daily
 * @param done    per daily, whether today's edition is finished; a missing or
 *                `undefined` entry (still loading, no account yet) counts as
 *                not finished, so the card points at it rather than skipping it.
 */
export function nextTodayFrom(
  current: TodayGame | null,
  done: Partial<Record<TodayGame, boolean | undefined>>,
): NextToday {
  return nextIn(TODAY_ORDER, current, done);
}
