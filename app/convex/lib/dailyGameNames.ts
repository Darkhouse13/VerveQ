/**
 * The daily games' names, alone: the pages read them, and whatever this file
 * imported would be downloaded with every game. (`dailyGames.ts` carries the
 * whole Missing Letters list: from 26 to 27 December 2026 every game waited
 * for those 75 KB.) Held by src/test/clientDataContract.test.ts.
 */

/** Every daily game on the retention loop. A new game is one entry here plus its tables in dailyGames.ts. */
export const DAILY_GAMES = ["older", "letters", "forgotten", "top10"] as const;
export type DailyGame = (typeof DAILY_GAMES)[number];
