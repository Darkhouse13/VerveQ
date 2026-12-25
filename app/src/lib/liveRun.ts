/**
 * The run being played in a game without an end of day, so a reload finds it
 * again: one per game, by the server's own id. The server keeps the run itself
 * and says whether it is still open; this only remembers which one it was.
 */
export type RunSlot = "gridLiveV1" | "higherLowerLiveV1" | "careerPathLiveV1";

/** The run last played in this game under the same settings (`key`), if any. */
export function liveRun(slot: RunSlot, key: string): string | null {
  try {
    const live = JSON.parse(localStorage.getItem(slot) ?? "null") as { id?: unknown; key?: unknown } | null;
    return live?.key === key && typeof live.id === "string" ? live.id : null;
  } catch {
    return null;
  }
}

export function keepRun(slot: RunSlot, live: { id: string; key: string } | null) {
  try {
    if (live) localStorage.setItem(slot, JSON.stringify(live));
    else localStorage.removeItem(slot);
  } catch {
    /* private mode: a reload starts a new run */
  }
}
