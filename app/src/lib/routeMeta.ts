/**
 * Per-route document metadata for the SPA (SEO-1 Part 3).
 *
 * The app is client-rendered, so every SPA route ships the SAME `index.html` head:
 * without this table a crawler (and every shared link preview that reads the
 * live DOM) sees the homepage title on `/compete`, `/daily` and everything
 * else. This is the SECONDARY surface — the indexable one is the homepage, the
 * static legal pages, and the static `/games/` layer, all real HTML listed in
 * the sitemap. Other SPA routes are deliberately absent from the sitemap; the
 * metadata here exists so those routes are honestly labelled when reached or
 * shared, not to push them into the index.
 *
 * Kept as a plain lookup (no dependency — react-helmet-async would be a new
 * runtime dep for a job that is three DOM writes). Pure and exported so the
 * table can be asserted without rendering.
 */

export interface RouteMeta {
  title: string;
  description: string;
}

/**
 * Fallback for every unlisted route — mirrors `app/index.html` exactly, so a
 * route with no entry is indistinguishable from a cold load of the shell.
 * If index.html's title/description change, change these with them.
 */
export const DEFAULT_META: RouteMeta = {
  title: "Football Trivia & Quiz Games — Play Free | VerveQ",
  description:
    "Free daily football games: Forgotten Club, Who's Older, Missing Letters, guess the footballer and a daily quiz. Play in your browser, no sign-up.",
};

/** Origin for self-referencing canonicals. Non-www — nginx 301s the www host. */
export const CANONICAL_ORIGIN = "https://verveq.com";

/**
 * Exact pathname → metadata. Parameterised routes (`/arena/:code`,
 * `/duel/:linkCode`) are intentionally absent: their content is per-instance
 * and they fall back to DEFAULT_META rather than claiming a shared title.
 */
export const ROUTE_META: Record<string, RouteMeta> = {
  "/compete": {
    title: "Play Football Quiz Games — Ranked & Casual | VerveQ",
    description:
      "Every VerveQ football game in one place: ranked quiz and survival, daily games and live rooms with friends. Free, no download.",
  },
  "/daily": {
    title: "Daily Quiz — Today's 10 Football Questions | VerveQ",
    description:
      "Today's ten football questions, the same for every player worldwide. One attempt, speed scoring, and a streak to protect. Resets at midnight UTC.",
  },
  "/daily-survival": {
    title: "Daily Survival — One Shared Run | VerveQ",
    description:
      "One shared survival run per day: name players from their initials until you run out of lives. Same run for everyone, one attempt.",
  },
  "/whos-older": {
    title: "Who's Older? — Daily Football Age Game | VerveQ",
    description:
      "Two footballers, tap the older one. Ten rounds a day, and the gap shrinks from years to days. Same pairs for everyone, then play endless.",
  },
  "/missing-letters": {
    title: "Missing Letters — Daily Guess the Footballer Game | VerveQ",
    description:
      "Name the footballer from the missing letters. Ten names a day, easy to impossible, with a nation clue. Same names for everyone, then play endless.",
  },
  "/forgotten-club": {
    title: "Forgotten Club — Daily Name the Club Football Game | VerveQ",
    description:
      "Five footballers a day, thirty seconds each. Name a club each one played for: the one nobody remembers scores most. Same five for everyone, free.",
  },
  "/top-10": {
    title: "Top 10 — Daily Football List Game | VerveQ",
    description:
      "One football list a day: name all ten. Top scorers, final tables, cup and award winners. Three wrong names end it. Same list for everyone, free.",
  },
  "/blitz": {
    title: "Blitz — 60-Second Football Quiz | VerveQ",
    description:
      "Sixty seconds, as many football questions as you can answer. No lifelines, no second chances — just how fast you can think. Free to play.",
  },
  "/higher-lower": {
    title: "Higher or Lower — Football Stats Game | VerveQ",
    description:
      "Is the next player's stat higher or lower? Goals, appearances and trophies, one call at a time. One wrong answer ends the streak.",
  },
  "/career-path": {
    title: "Career Path — Name the Player From His Clubs | VerveQ",
    description:
      "Read a footballer's club history in order and name him before you run out of guesses. Typo-friendly, hundreds of careers, no sign-up.",
  },
  "/verve-grid": {
    title: "VerveGrid — Football Grid | VerveQ",
    description:
      "Nine cells, nine guesses. Name a player who fits both the row and the column — club, country or position. No player twice.",
  },
  "/arena": {
    title: "Live Football Quiz Rooms With Friends | VerveQ",
    description:
      "Create a room, share the code, and everyone answers the same football questions at the same time. Live scoring, up to a full group.",
  },
  "/duels": {
    title: "Duels — Head-to-Head Football Trivia | VerveQ",
    description:
      "Send a link, both of you answer the same football questions, and settle it. Your opponent doesn't need an account to play.",
  },
  "/leaderboard": {
    title: "Ranks — Ratings & Top Players | VerveQ",
    description:
      "Where you stand in VerveQ football trivia: global ratings, the top players in each ranked mode and who is just ahead of you.",
  },
};

/**
 * i18n key per route: the tab title and description live at
 * `shell:meta.<key>.title|description`. The English above is the en locale's
 * source of truth (a contract test keeps the two equal) and the fallback when
 * the shell namespace has not loaded. Unlisted routes use `meta.default`.
 */
export const ROUTE_META_KEYS: Record<string, string> = {
  "/compete": "compete",
  "/daily": "daily",
  "/daily-survival": "dailySurvival",
  "/whos-older": "whosOlder",
  "/missing-letters": "missingLetters",
  "/forgotten-club": "forgottenClub",
  "/top-10": "top10",
  "/blitz": "blitz",
  "/higher-lower": "higherLower",
  "/career-path": "careerPath",
  "/verve-grid": "verveGrid",
  "/arena": "arena",
  "/duels": "duels",
  "/leaderboard": "ranks",
};

type MetaT = (key: string, options: { defaultValue: string }) => string;

/**
 * `resolveRouteMeta` in the active UI language: the browser tab title and the
 * description meta follow the player's language, falling back to English.
 */
export function localizeRouteMeta(pathname: string, t: MetaT): RouteMeta {
  const meta = resolveRouteMeta(pathname);
  const key = ROUTE_META_KEYS[normalizePath(pathname)] ?? "default";
  return {
    title: t(`meta.${key}.title`, { defaultValue: meta.title }),
    description: t(`meta.${key}.description`, { defaultValue: meta.description }),
  };
}

function normalizePath(pathname: string): string {
  return pathname.length > 1 && pathname.endsWith("/")
    ? pathname.replace(/\/+$/, "")
    : pathname;
}

/** Search-result truncation budgets — asserted in the contract test. */
export const TITLE_MAX = 60;
export const DESCRIPTION_MAX = 155;

/**
 * Resolve a pathname to its metadata. A trailing slash is normalised away so
 * `/compete/` and `/compete` agree; unknown paths get the homepage fallback.
 */
export function resolveRouteMeta(pathname: string): RouteMeta {
  const normalized =
    pathname.length > 1 && pathname.endsWith("/")
      ? pathname.replace(/\/+$/, "")
      : pathname;
  return ROUTE_META[normalized] ?? DEFAULT_META;
}

/**
 * SPA game routes whose indexable home is a static /games/ page (app/seo). The
 * page is what ranks; the route is where the game runs once Play is tapped, so
 * the route defers to it rather than competing with it.
 */
export const CANONICAL_OVERRIDES: Record<string, string> = {
  "/daily": "/games/daily-football-quiz/",
  "/daily-survival": "/games/football-survival/",
  "/career-path": "/games/career-path/",
  "/higher-lower": "/games/higher-or-lower/",
  "/verve-grid": "/games/football-grid/",
  "/duels": "/games/football-duels/",
  "/arena": "/games/football-duels/",
  "/forgotten-club": "/games/forgotten-club/",
  "/whos-older": "/games/whos-older/",
  "/missing-letters": "/games/missing-letters/",
  "/top-10": "/games/football-top-10/",
  "/blitz": "/games/60-second-football-quiz/",
};

/** Canonical: origin + path (query and hash discarded), or the route's static page. */
export function canonicalFor(pathname: string): string {
  const normalized =
    pathname.length > 1 && pathname.endsWith("/")
      ? pathname.replace(/\/+$/, "")
      : pathname;
  const override = CANONICAL_OVERRIDES[normalized];
  if (override) return `${CANONICAL_ORIGIN}${override}`;
  return `${CANONICAL_ORIGIN}${normalized === "/" ? "/" : normalized}`;
}
