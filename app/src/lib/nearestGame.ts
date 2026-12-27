/**
 * The game a mistyped address meant. A reel says "verveq.com/letters" and people
 * type it by hand: /letter, /lettre, /latters, /lettets and /careerpath were all
 * opened in December 2026, and got a 404 page.
 */
const GAMES: Record<string, readonly string[]> = {
  "/missing-letters": ["letters", "missingletters", "lettres", "letras", "names"],
  "/whos-older": ["older", "whosolder", "whoisolder"],
  "/forgotten-club": ["forgotten", "forgottenclub", "club", "clubs"],
  "/top-10": ["topten", "tenable", "tenball", "tenaball"],
  "/career-path": ["career", "careerpath", "carriere", "carrera", "trayectoria"],
  "/daily": ["dailyquiz", "quizzes"],
  "/daily-survival": ["dailysurvival", "survive"],
  "/verve-grid": ["grid", "vervegrid", "footballgrid"],
  "/higher-lower": ["higherlower", "higherorlower"],
  "/draw": ["thedraw"],
  "/blitz": ["blitzquiz"],
};

/** How many letters to change, add, drop or swap with the next one to get from `a` to `b`. */
function slips(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/** The path of the game, or null when it could be anything: one slip in a short word, two in a long one. */
export function nearestGame(pathname: string): string | null {
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length !== 1) return null;
  const typed = parts[0].normalize("NFD").toLowerCase().replace(/[^a-z]/g, "");
  if (typed.length < 4) return null;
  let best: { path: string; off: number } | null = null;
  for (const [path, words] of Object.entries(GAMES)) {
    for (const word of words) {
      const off = slips(typed, word);
      if (off <= (word.length >= 7 ? 2 : 1) && (!best || off < best.off)) best = { path, off };
    }
  }
  return best?.path ?? null;
}
