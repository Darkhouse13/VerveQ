import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { claimFirstTabRule, setTabRule } from "@/lib/tabRule";

interface UseAntiCheatOptions {
  /**
   * The rule, stated as one quiet line under the game header (never a pop-up
   * over the question). Shown on the browser session's first live game, for
   * that whole game. Pass null to state nothing.
   */
  warningMessage?: string | null;
  /**
   * Whether a round is live. A screen that can open on a finished game (a
   * daily already played) passes false until play starts, so reopening a
   * result never uses up the session's one statement of the rule.
   */
  active?: boolean;
  /** A look at a message does not count: only being away for longer than this does. */
  awayMs?: number;
}

/**
 * Calls `onTabAway` when the player comes back after leaving the page for more
 * than a moment. Judged on the way back, not while the page is hidden: a phone
 * freezes hidden pages, and the player should see what it cost. Somebody who
 * never returns loses nothing.
 *
 * Leaving costs at most the question that was open, never the game. The rule is
 * stated in the game frame (lib/tabRule) so it isn't a hidden gotcha. Games
 * with no board and no daily set (VerveGrid, Higher or Lower, Career Path) have
 * nothing to protect and don't use this.
 */
export function useAntiCheat(
  onTabAway: () => void,
  { warningMessage = null, active = true, awayMs = 4000 }: UseAntiCheatOptions = {},
) {
  // Decided once per mount: this game states the rule, or it doesn't. Keeping
  // it for the whole game means the stage never jumps mid-round, and before
  // the paint means it does not jump as it opens either.
  const [states, setStates] = useState(false);
  useLayoutEffect(() => {
    if (!warningMessage || !active || states) return;
    if (claimFirstTabRule()) setStates(true);
  }, [warningMessage, active, states]);

  useLayoutEffect(() => {
    if (!states || !warningMessage) return;
    setTabRule(warningMessage);
    return () => setTabRule(null);
  }, [states, warningMessage]);

  const away = useRef(onTabAway);
  away.current = onTabAway;
  useEffect(() => {
    let left = 0;
    const handler = () => {
      if (document.visibilityState === "hidden") {
        left = Date.now();
      } else if (left) {
        const gone = Date.now() - left;
        left = 0;
        if (gone >= awayMs) away.current();
      }
    };
    document.addEventListener("visibilitychange", handler);
    return () => document.removeEventListener("visibilitychange", handler);
  }, [awayMs]);
}
