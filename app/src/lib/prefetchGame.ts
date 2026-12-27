// Imports nothing at the top, on purpose: both the start of the site and its
// screens use this file, and anything it brought along would tie the two together.

/** The code of each game's screen. Same specifiers as App.tsx's lazy() calls, so Vite serves one module either way. */
const SCREENS: [RegExp, () => Promise<unknown>][] = [
  [/^\/(older|whos-older)(\/|$)/, () => import("@/pages/shell/play/WhosOlderPlayScreen")],
  [/^\/(letters|missing-letters)(\/|$)/, () => import("@/pages/shell/play/MissingLettersPlayScreen")],
  [/^\/(forgotten|forgotten-club)(\/|$)/, () => import("@/pages/shell/play/ForgottenClubPlayScreen")],
  [/^\/(top10|top-10)(\/|$)/, () => import("@/pages/shell/play/Top10PlayScreen")],
  [/^\/draw(\/|$)/, () => import("@/pages/draw/DrawScreen")],
  [/^\/(daily|daily-quiz)\/?$/, () => import("@/pages/shell/play/DailyQuizPlayScreen")],
  [/^\/daily-survival\/?$/, () => import("@/pages/shell/play/SurvivalPlayScreen")],
  [/^\/blitz\/?$/, () => import("@/pages/shell/play/BlitzPlayScreen")],
  [/^\/(higher-lower|higherlower)\/?$/, () => import("@/pages/shell/play/HigherLowerPlayScreen")],
  [/^\/(verve-grid|vervegrid)\/?$/, () => import("@/pages/shell/play/VerveGridPlayScreen")],
  [/^\/career-path\/?$/, () => import("@/pages/shell/play/CareerPathPlayScreen")],
  [/^\/arena\/[^/]+\/?$/, () => import("@/pages/shell/play/ArenaPlayScreen")],
];

/**
 * Fetch a game's screen (not its 3D) ahead of the tap that opens it: some
 * twenty small files, asked for only after Play, behind whatever else the page
 * was still loading. False when the address is no game's. Failures are
 * harmless: the real navigation retries through lazyWithRetry.
 */
export function prefetchGame(to: string): boolean {
  const pathname = to.split(/[?#]/)[0];
  const load = SCREENS.find(([path]) => path.test(pathname))?.[1];
  if (!load) return false;
  void load().catch(() => {});
  // What stands in front of every game but Forgotten Club (App.tsx), or it would be asked for last.
  if (!/^\/forgotten/.test(pathname)) void import("@/components/shell/play/attic/AtticGate").catch(() => {});
  return true;
}
