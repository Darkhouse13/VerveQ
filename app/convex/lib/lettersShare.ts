import shares from "../data/lettersShare.json";

/**
 * Of ten people asked for this name at this level, how many got it: told after
 * the answer, and only when it was few (four or fewer). People left five times
 * as often after a miss as after a right answer (first-timers, December 2026),
 * and "Wrong" said nothing of a name that most people miss. Null for the
 * others, and for a name with fewer than 20 answers (tools/letters-share.sh).
 */
export function fewGet(id: string, tier: string): number | null {
  const share = (shares as Record<string, Record<string, number>>)[tier]?.[id];
  return share !== undefined && share <= 4 ? share : null;
}
