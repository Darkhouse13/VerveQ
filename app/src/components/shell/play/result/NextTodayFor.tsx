/**
 * The way from any finished game to today's: the next daily not yet played.
 * Every mode's end has it. Career Path, Higher or Lower and VerveGrid did not
 * until 2026-12-26: of 249 people who began with Career Path, 13 of the 114 who
 * also met a daily came back another day, and 3 of the 135 who did not.
 * Rooms had none until 2026-12-29: of 38 people who first came by a friend's room
 * link, one went on to finish another game.
 */
import { track } from "@/lib/analytics";
import type { TodayGame } from "./nextToday";
import { NextTodayCard } from "./ResultActions";
import type { ShareMode } from "./shareResult";
import { useNextToday } from "./useNextToday";

type EndlessMode = "career-path" | "career-path-ladder" | "higher-lower" | "verve-grid" | "arena";

export function NextTodayFor({
  from,
  mode,
  gamesOnly = false,
}: {
  from: TodayGame | null;
  mode: ShareMode | EndlessMode;
  /** With today's games all played: nothing, instead of the way Home. */
  gamesOnly?: boolean;
}) {
  const target = useNextToday(from);
  if (gamesOnly && target.kind !== "game") return null;
  return (
    <NextTodayCard
      target={target}
      testId="result-next-today"
      onFollow={() =>
        track("daily_next_today_clicked", { from: mode, to: target.kind === "game" ? target.game : "home" })
      }
    />
  );
}
