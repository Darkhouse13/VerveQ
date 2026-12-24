/**
 * The end of a daily asks for ONE thing (research/search-2026-12/04-retention.md
 * §9): a player inside Instagram is first asked to keep the streak in their
 * phone's own browser, everyone else to challenge a friend. Once that hand-off
 * has been tapped and they are still inside Instagram, it steps back into the
 * details and the challenge leads there too.
 */
import { useEffect, useRef } from "react";
import { track } from "@/lib/analytics";
import { handoffPlatform } from "@/lib/openInBrowser";

const TAPPED_KEY = "verveq_handoff_tapped";

export type EndAsk = "handoff" | "challenge" | "today";

export function noteHandoffTap(): void {
  try {
    localStorage.setItem(TAPPED_KEY, "1");
  } catch {
    // Storage blocked: it is simply offered first again.
  }
}

export function endAsk({ streak, past }: { streak: boolean; past: boolean }): EndAsk {
  if (past) return "today";
  if (!streak || !handoffPlatform()) return "challenge";
  try {
    return localStorage.getItem(TAPPED_KEY) ? "challenge" : "handoff";
  } catch {
    return "handoff";
  }
}

/** Decided when the result appears, so a tap never reshuffles the screen under the finger. */
export function useEndAsk(args: { ready: boolean; streak: boolean; past: boolean; game: string; day: number | null }): EndAsk {
  const decided = useRef<EndAsk | null>(null);
  if (args.ready && !decided.current) decided.current = endAsk(args);
  const kind = decided.current;
  const { game, day } = args;
  useEffect(() => {
    if (kind) track("end_primary_shown", { game, kind, day });
    // Once per result: the day is known by the time the ask is.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, game]);
  return kind ?? "challenge";
}
