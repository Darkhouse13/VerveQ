/**
 * "The first round is on the screen." The dailies are where reel traffic
 * lands, on phones that need every byte and every free moment for the game, so
 * statistics and error reporting (lib/afterFirstPaint) wait for this there.
 */

/** Routes behind SessionRoute (App.tsx): a guest is signed in on arrival. */
const DAILY =
  /^\/(older|whos-older|letters|missing-letters|forgotten|forgotten-club|daily|daily-quiz|daily-survival|blitz|higher-lower|higherlower|verve-grid|vervegrid)\/?$/;

export const isDailyPath = (pathname: string): boolean => DAILY.test(pathname);

let up = false;
const waiting: (() => void)[] = [];

/** StageFrame says so when a round shows; Forgotten Club at its title card. */
export function markGameUp(): void {
  if (up) return;
  up = true;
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
