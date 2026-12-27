import type { AtticScene } from "@/attic/world.js";
import { mayHaveSession } from "@/lib/guestPermit";

/**
 * Reel entry routes — where reel traffic lands. Every route runs on the ink
 * ground now (VerveQ ONE decision 1; index.html boots ink everywhere), so this
 * no longer picks the palette: it picks the card-shaped InkLoader over the
 * spinner, and the language prompt's reel behaviour.
 */
const INK_ENTRY = /^\/(older|whos-older|letters|missing-letters|forgotten|forgotten-club|top10|top-10|draw|weekend)(\/|$)/;

export function isInkEntryPath(pathname: string): boolean {
  return INK_ENTRY.test(pathname);
}

/** The scene behind each address a link can open (AtticGate in App.tsx has the same names). */
export const ROOMS: [RegExp, AtticScene][] = [
  [/^\/(letters|missing-letters)(\/|$)/, "letters"],
  [/^\/(older|whos-older)(\/|$)/, "older"],
  [/^\/(forgotten|forgotten-club)(\/|$)/, "forgotten"],
  [/^\/(top10|top-10)(\/|$)/, "ten"],
  [/^\/draw(\/|$)/, "draw"],
  [/^\/(daily|daily-quiz)\/?$/, "quiz"],
  [/^\/daily-survival\/?$/, "survival"],
  [/^\/blitz\/?$/, "blitz"],
  [/^\/(higher-lower|higherlower)\/?$/, "high"],
  [/^\/(verve-grid|vervegrid)\/?$/, "grid"],
  [/^\/career-path\/?$/, "path"],
  [/^\/arena\/[^/]+\/?$/, "arena"],
];

/**
 * Start downloading the landing screen's code at boot. The daily games sit
 * behind SessionRoute, which renders nothing until the guest sign-in lands
 * (two round trips), so their chunk used to start only after sign-in; the home
 * page used to start its own only once the texts were in. Same
 * specifiers as App.tsx's lazy() calls, so Vite serves one module either way.
 */
export function prefetchEntryRoute(pathname: string): void {
  const load =
    /^\/(older|whos-older)(\/|$)/.test(pathname)
      ? () => import("@/pages/shell/play/WhosOlderPlayScreen")
      : /^\/(letters|missing-letters)(\/|$)/.test(pathname)
        ? () => import("@/pages/shell/play/MissingLettersPlayScreen")
        : /^\/(forgotten|forgotten-club)(\/|$)/.test(pathname)
        ? () => import("@/pages/shell/play/ForgottenClubPlayScreen")
        : /^\/(top10|top-10)(\/|$)/.test(pathname)
        ? () => import("@/pages/shell/play/Top10PlayScreen")
        : /^\/draw(\/|$)/.test(pathname)
          ? () => import("@/pages/draw/DrawScreen")
          : pathname === "/home" || (pathname === "/" && mayHaveSession())
            ? () => import("@/pages/shell/ShellHomeScreen")
            : pathname === "/"
              ? () => import("@/pages/shell/ColdEntryScreen")
              : null;
  // Failures are harmless: the real navigation retries through lazyWithRetry.
  if (load) void load().catch(() => {});
  // What stands in front of every daily (App.tsx), or it would be asked for last.
  if (/^\/(older|whos-older|letters|missing-letters|top10|top-10)(\/|$)/.test(pathname)) void import("@/components/shell/play/attic/AtticGate").catch(() => {});
  // The room those games are played in is the longest wait of all: it is on its way while the guest signs in.
  const scene = ROOMS.find(([path]) => path.test(pathname))?.[1];
  if (scene && typeof WebGL2RenderingContext !== "undefined") {
    void import("@/lib/attic").then(({ attic, slowConnection }) => slowConnection() || attic.load(scene)).catch(() => {});
  }
}
