/** How long anyone looks at a loading bar before the game starts without the 3D. */
import { attic, pageCameSlowly } from "@/lib/attic";

/** The player may always go on without it. */
export const OFFER_FLAT_MS = 1500;
/** No picture has even started to arrive by now: a slow connection. */
const SILENCE_MS = 4000;
/** The longest anyone waits for the 3D, from the moment they came for it. */
const PATIENCE_MS = 8000;

/** Calls `go` once it is clear that waiting for the 3D would take too long, at once if that is known already. The returned function stops watching. */
export function whenTooLong(go: (why: "page" | "line") => void): () => void {
  // Already on its way since the home page, it is judged by its own speed.
  if (attic.eta() === null && pageCameSlowly()) {
    go("page");
    return () => undefined;
  }
  const since = attic.askedAt() ?? performance.now();
  const judge = window.setInterval(() => {
    const waited = performance.now() - since;
    const eta = attic.eta();
    if (eta === null ? waited <= SILENCE_MS : waited + eta <= PATIENCE_MS) return;
    window.clearInterval(judge);
    go("line");
  }, 250);
  return () => window.clearInterval(judge);
}
