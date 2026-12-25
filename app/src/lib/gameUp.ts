/**
 * "The first round is on the screen." The dailies are where reel traffic
 * lands, on phones that need every byte and every free moment for the game, so
 * statistics and error reporting (lib/afterFirstPaint) wait for this there.
 */

import { isDailyPath } from "@/lib/dailyPaths";

/** Set while the page opens: which daily it opened on, if any. A tab opened in
 *  the background is left out, since nobody was waiting for it. */
const openedOn =
  typeof window !== "undefined" && isDailyPath(window.location.pathname) && document.visibilityState !== "hidden"
    ? window.location.pathname
    : null;
let upMs: number | null = null;

/** How long a visitor waited for the first round; `ms` is null if none showed. */
export function firstRoundWait(): { path: string; ms: number | null } | null {
  return openedOn ? { path: openedOn, ms: upMs } : null;
}

let up = false;
const waiting: (() => void)[] = [];

/** StageFrame says so when a round shows; Forgotten Club at its title card. */
export function markGameUp(): void {
  if (up) return;
  up = true;
  upMs = Math.round(performance.now());
  for (const fn of waiting.splice(0)) fn();
}

/** Now if it is up or this page has no game coming, else when it is up, or after `maxWaitMs`. */
export function whenGameUp(fn: () => void, maxWaitMs = 5000): void {
  if (up || !isDailyPath(window.location.pathname)) return fn();
  let done = false;
  const once = () => {
    if (done) return;
    done = true;
    window.clearTimeout(timer);
    fn();
  };
  const timer = window.setTimeout(once, maxWaitMs);
  waiting.push(once);
}
