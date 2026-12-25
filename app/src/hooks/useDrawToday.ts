/**
 * How today's game of The Draw went, for the pages that list the day's games.
 * Asked once with a plain query rather than `useQuery`: The Draw can be closed
 * on the server, which answers with an error, and an error in `useQuery` would
 * take the whole page down with it. `undefined` means not known.
 */
import { useEffect, useState } from "react";
import { useConvex } from "convex/react";
import { api } from "../../convex/_generated/api";

export interface DrawTodayState {
  state: "open" | "active" | "done";
  /** Opponents beaten, once done. */
  beaten: number;
  of: number;
}

export function useDrawToday(ask: boolean): DrawTodayState | undefined {
  const convex = useConvex();
  const [today, setToday] = useState<DrawTodayState>();
  useEffect(() => {
    if (!ask) return;
    let gone = false;
    convex
      .query(api.draw.getToday, {})
      .then((t) => {
        if (gone) return;
        const rounds = t.run?.rounds ?? [];
        setToday({
          state: t.playState === "done" ? "done" : t.playState === "in_progress" ? "active" : "open",
          beaten: rounds.filter((r) => r.cleared).length,
          of: t.fixtures?.length ?? 0,
        });
      })
      .catch(() => {});
    return () => {
      gone = true;
    };
  }, [convex, ask]);
  return today;
}
