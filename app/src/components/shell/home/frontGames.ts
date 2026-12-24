/**
 * What the home page offers, and where the 3D camera goes for it. The shelf is
 * today's games, always in view; everything else is one short scroll down.
 */
import { COMPETE_MODE_TILES, PLAY_MORE_KEYS, PLAY_TODAY_KEYS, tilesByKeys, type ModeTile } from "@/pages/shell/competeModeTiles";
import arena from "./img/arena.webp";
import blitz from "./img/blitz.webp";
import clubs from "./img/clubs.webp";
import grid from "./img/grid.webp";
import higher from "./img/higher.webp";
import letters from "./img/letters.webp";
import older from "./img/older.webp";
import path from "./img/path.webp";
import quiz from "./img/quiz.webp";
import survival from "./img/survival.webp";

/** The name on the banner in the stadium and at the top of the home page. */
export const CLUB_NAME = ["Forgotten", "Club"] as const;

/** Each game's corner of the attic, photographed. */
export const GAME_PICTURE: Record<string, string> = {
  forgottenClub: clubs,
  missingLetters: letters,
  whosOlder: older,
  daily: quiz,
  careerPath: path,
  verveGrid: grid,
  higherLower: higher,
  blitz,
  dailySurvival: survival,
  arena,
};

/** The shelf. Its order is the order of the camera's stops (world.visit 1 to 5; 0 is the cat). */
export const SHELF: ModeTile[] = tilesByKeys(PLAY_TODAY_KEYS);
export const MORE: ModeTile[] = tilesByKeys(PLAY_MORE_KEYS);
export const ARENA: ModeTile = COMPETE_MODE_TILES.find((t) => t.key === "arena")!;

/** Where the camera waits once the page is scrolled down: at the moon. */
export const MOON = 6;

/** Stable hooks for the contracts and the journey spec. */
export const GAME_TEST_ID: Record<string, string> = {
  whosOlder: "home-whos-older-card",
  missingLetters: "home-missing-letters-card",
  forgottenClub: "home-forgotten-club-card",
  daily: "home-daily-card",
  dailySurvival: "home-daily-survival-card",
  careerPath: "home-career-path-card",
};

/** What the server says about today's round of a game; absent until it says so. */
export interface GameToday {
  state: "active" | "done";
  /** Only for a finished round whose points are known. */
  score?: number;
  total?: number;
}

export type Winner = "you" | "cat" | "draw";

/** Every answer you miss, he keeps: more than half is a win. */
export function winner(g: GameToday | undefined): Winner | null {
  if (g?.state !== "done" || g.score === undefined || !g.total) return null;
  const twice = g.score * 2;
  return twice > g.total ? "you" : twice < g.total ? "cat" : "draw";
}
