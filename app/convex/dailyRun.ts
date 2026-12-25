/**
 * The player's one streak across every daily game (lib/dailyGames.ts dailyRun),
 * for the home page. The games' own getToday hands it to their result screens.
 */
import { getAuthUserId } from "@convex-dev/auth/server";
import { query } from "./_generated/server";
import { dailyRunWithDays, streakGroupOf } from "./lib/dailyGames";
import { getTodayUTC } from "./lib/daily";

export const get = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    return dailyRunWithDays(ctx, (await streakGroupOf(ctx, userId)).members, getTodayUTC());
  },
});
