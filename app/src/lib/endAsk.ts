/**
 * The end of a daily asks for ONE thing (research/search-2026-12/04-retention.md
 * §9). While another of today's games is left, that is to play on: the
 * challenge leads and the next game stands right under it. Up to 2026-12-26 a
 * player inside Instagram was asked to open Safari there first: 4 of 203 did,
 * and the next game lay below the edge of the screen. With today's games done
 * that ask leads, until it has been tapped; before, it is in the details.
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

export function endAsk({ streak, past, more }: { streak: boolean; past: boolean; more: boolean }): EndAsk {
  if (past) return "today";
  if (more || !streak || !handoffPlatform()) return "challenge";
  try {
    return localStorage.getItem(TAPPED_KEY) ? "challenge" : "handoff";
  } catch {
    return "handoff";
  }
}

/** Decided when the result appears, so a tap never reshuffles the screen under the finger. */
export function useEndAsk(args: { ready: boolean; streak: boolean; past: boolean; /** Another of today's games is still to play. */ more: boolean; game: string; day: number | null }): EndAsk {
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
