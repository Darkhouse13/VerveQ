import type { AtticScene } from "@/attic/world.js";
import { mayHaveSession } from "@/lib/guestPermit";
import { prefetchGame } from "@/lib/prefetchGame";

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
 * Start downloading the landing screen's code at boot. The games sit
 * behind SessionRoute, which renders nothing until the guest sign-in lands
 * (two round trips), so their chunk used to start only after sign-in; the home
 * page used to start its own only once the texts were in.
 */
export function prefetchEntryRoute(pathname: string): void {
  if (!prefetchGame(pathname)) {
    if (pathname === "/home" || (pathname === "/" && mayHaveSession())) void import("@/pages/shell/ShellHomeScreen").catch(() => {});
    else if (pathname === "/") void import("@/pages/shell/ColdEntryScreen").catch(() => {});
  }
  // The room those games are played in is the longest wait of all: it is on its way while the guest signs in.
  const scene = ROOMS.find(([path]) => path.test(pathname))?.[1];
  if (scene && typeof WebGL2RenderingContext !== "undefined") {
    void import("@/lib/attic").then(({ attic, slowConnection }) => slowConnection() || attic.load(scene)).catch(() => {});
  }
}
