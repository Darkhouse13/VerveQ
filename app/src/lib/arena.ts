import { useEffect, useState } from "react";
import type { TFunction } from "i18next";

export type ArenaMode = "1v1" | "2v2" | "ffa3" | "ffa4" | "ffa5";

export const ARENA_MODE_OPTIONS: Array<{
  key: ArenaMode;
  label: string;
  description: string;
  capacity: number;
}> = [
  { key: "1v1", label: "1v1", description: "Head to head — fastest wins", capacity: 2 },
  { key: "2v2", label: "2v2 Teams", description: "Pick a team, sum the score", capacity: 4 },
  { key: "ffa3", label: "FFA 3", description: "Free-for-all, three players", capacity: 3 },
  { key: "ffa4", label: "FFA 4", description: "Free-for-all, four players", capacity: 4 },
  { key: "ffa5", label: "FFA 5", description: "Free-for-all, five players", capacity: 5 },
];

// ---------------------------------------------------------------------------
// Customizable arena config (mirrors convex/challengeArenas.ts validateArenaConfig
// + bounds). Keep these in lockstep with the backend — arenaConfigContract.test
// asserts the option keys match the server's ARENA_SELECTABLE_CATEGORIES.
// ---------------------------------------------------------------------------

export const ARENA_MIN_ROUNDS = 1;
export const ARENA_MAX_ROUNDS = 8;
export const ARENA_MIN_PER_ROUND = 5;
export const ARENA_MAX_PER_ROUND = 15;
export const ARENA_MAX_TOTAL_QUESTIONS = 80;
export const ARENA_DEFAULT_ROUNDS = 3;
export const ARENA_DEFAULT_PER_ROUND = 10;

// Selectable subjects, in canonical (default rotation) order. The backend
// registry is the source of truth for which keys are valid; this list carries
// the presentation (label + emoji + one-line blurb) for the create UI.
export const ARENA_CATEGORY_OPTIONS: Array<{
  key: string;
  label: string;
  emoji: string;
  blurb: string;
}> = [
  { key: "football_quiz", label: "Football Quiz", emoji: "⚽", blurb: "Players, clubs, trophies" },
  { key: "career_path", label: "Career Path", emoji: "🧭", blurb: "Clubs in order, name the player" },
  { key: "general_knowledge", label: "General Knowledge", emoji: "🧠", blurb: "A bit of everything" },
  { key: "which_came_first", label: "Which Came First", emoji: "⏳", blurb: "Order two events in time" },
  { key: "enterprise_logos", label: "Enterprise Logos", emoji: "🏢", blurb: "Name the company" },
  { key: "capital_cities", label: "Capital Cities", emoji: "🏙️", blurb: "Capitals of the world" },
  { key: "tennis", label: "Tennis", emoji: "🎾", blurb: "ATP, slams, records" },
  { key: "basketball", label: "Basketball", emoji: "🏀", blurb: "NBA players, teams, history" },
  { key: "science", label: "Science & Nature", emoji: "🔬", blurb: "The natural world & beyond" },
  { key: "world_history", label: "World History", emoji: "🏛️", blurb: "Events, eras & empires" },
  { key: "movies_tv", label: "Movies & TV", emoji: "🎬", blurb: "Films, shows & stars" },
  { key: "music", label: "Music", emoji: "🎵", blurb: "Artists, albums & eras" },
  { key: "video_games", label: "Video Games", emoji: "🎮", blurb: "Franchises, studios & icons" },
];

// A room is about football unless its host says otherwise: with one football round
// in five, the hosts who changed anything mostly took the other subjects out.
export const ARENA_DEFAULT_CATEGORIES = ["football_quiz"];

export type ArenaConfig = {
  rounds: number;
  perRound: number;
  categories: string[];
};

// Build the per-round category list by cycling the chosen subjects across the
// requested number of rounds (e.g. 5 rounds over [football, capitals] →
// [football, capitals, football, capitals, football]). Order follows
// ARENA_CATEGORY_OPTIONS so an all-subjects default reproduces the server default.
export function buildArenaCategories(
  selectedSubjects: string[],
  rounds: number,
): string[] {
  const ordered = ARENA_CATEGORY_OPTIONS.map((o) => o.key).filter((key) =>
    selectedSubjects.includes(key),
  );
  if (ordered.length === 0) return [];
  return Array.from({ length: rounds }, (_, i) => ordered[i % ordered.length]);
}

// Structured config error so the UI can render a TRANSLATED message. Returns a
// stable `code` (+ any interpolation values) or null when the config is valid.
// The UI also constrains inputs so this should rarely fire — it's a guard + the
// source of the disable/hint state (callers use truthiness to disable submit).
export type ArenaConfigError =
  | { code: "rounds" }
  | { code: "perRound" }
  | { code: "total"; total: number }
  | { code: "noSubjects" }
  | { code: "unknownSubject" };

export function arenaConfigError(config: ArenaConfig): ArenaConfigError | null {
  const { rounds, perRound, categories } = config;
  if (
    !Number.isInteger(rounds) ||
    rounds < ARENA_MIN_ROUNDS ||
    rounds > ARENA_MAX_ROUNDS
  ) {
    return { code: "rounds" };
  }
  if (
    !Number.isInteger(perRound) ||
    perRound < ARENA_MIN_PER_ROUND ||
    perRound > ARENA_MAX_PER_ROUND
  ) {
    return { code: "perRound" };
  }
  if (rounds * perRound > ARENA_MAX_TOTAL_QUESTIONS) {
    return { code: "total", total: rounds * perRound };
  }
  if (categories.length !== rounds) {
    return { code: "noSubjects" };
  }
  const valid = new Set(ARENA_CATEGORY_OPTIONS.map((o) => o.key));
  if (categories.some((c) => !valid.has(c))) {
    return { code: "unknownSubject" };
  }
  return null;
}

// English fallback for an ArenaConfigError, used as the i18n `defaultValue` so a
// missing locale key still reads as a sentence (never a raw key).
export function arenaConfigErrorFallback(error: ArenaConfigError): string {
  switch (error.code) {
    case "rounds":
      return `Pick between ${ARENA_MIN_ROUNDS} and ${ARENA_MAX_ROUNDS} rounds.`;
    case "perRound":
      return `Pick between ${ARENA_MIN_PER_ROUND} and ${ARENA_MAX_PER_ROUND} questions per round.`;
    case "total":
      return `That's ${error.total} questions — the max is ${ARENA_MAX_TOTAL_QUESTIONS}.`;
    case "noSubjects":
      return "Pick at least one subject.";
    case "unknownSubject":
      return "Unknown subject selected.";
  }
}

export function arenaModeLabel(mode: string) {
  switch (mode) {
    case "1v1":
      return "1v1";
    case "2v2":
      return "2v2";
    case "ffa3":
      return "FFA 3";
    case "ffa4":
      return "FFA 4";
    case "ffa5":
      return "FFA 5";
    default:
      return mode.toUpperCase();
  }
}

/**
 * Long mode name for the final standings eyebrow (CSS uppercases it). Pass the
 * caller's `t` to localise; without it the English sentence-case name is used.
 */
export function arenaModeVerboseLabel(mode: string, t?: TFunction) {
  const tr = (key: string, fallback: string) =>
    t ? t(`createArena.verbose_${key}`, { ns: "screens", defaultValue: fallback }) : fallback;
  switch (mode) {
    case "1v1":
      return tr("1v1", "1v1 duel");
    case "2v2":
      return tr("2v2", "Team 2v2");
    case "ffa3":
    case "ffa4":
    case "ffa5":
      return tr("ffa", "Free-for-all");
    default:
      return mode.toUpperCase();
  }
}

export function arenaModeCapacity(mode: string) {
  switch (mode) {
    case "1v1":
      return 2;
    case "2v2":
      return 4;
    case "ffa3":
      return 3;
    case "ffa4":
      return 4;
    case "ffa5":
      return 5;
    default:
      return 2;
  }
}

const CATEGORY_LABELS: Record<string, string> = {
  football_quiz: "Football Quiz",
  career_path: "Career Path",
  general_knowledge: "General Knowledge",
  which_came_first: "Which Came First",
  enterprise_logos: "Enterprise Logos",
  name_the_logo: "Name the Logo",
  capital_cities: "Capital Cities",
  geography_fallback_for_logo: "Geography",
  science: "Science & Nature",
  world_history: "World History",
  movies_tv: "Movies & TV",
  music: "Music",
  video_games: "Video Games",
};

/**
 * A subject's display name. Pass the caller's `t` to localise it through the
 * same `screens:createArena.subject_<slug>` keys the create sheet uses; the
 * English table stays the fallback.
 */
export function arenaCategoryLabel(slug: string, t?: TFunction) {
  if (CATEGORY_LABELS[slug]) {
    return t
      ? t(`createArena.subject_${slug}`, { ns: "screens", defaultValue: CATEGORY_LABELS[slug] })
      : CATEGORY_LABELS[slug];
  }
  return slug
    .split("_")
    .filter(Boolean)
    .map((s) => s[0].toUpperCase() + s.slice(1))
    .join(" ");
}

export function arenaCategoryEmoji(slug: string) {
  switch (slug) {
    case "football_quiz":
      return "⚽";
    case "career_path":
      return "🧭";
    case "general_knowledge":
      return "🧠";
    case "which_came_first":
      return "⏳";
    case "enterprise_logos":
      return "🏢";
    case "name_the_logo":
      return "🛡️";
    case "capital_cities":
      return "🏙️";
    case "geography_fallback_for_logo":
      return "🗺️";
    case "science":
      return "🔬";
    case "world_history":
      return "🏛️";
    case "movies_tv":
      return "🎬";
    case "music":
      return "🎵";
    case "video_games":
      return "🎮";
    default:
      return "❓";
  }
}

/**
 * A room's question as it is read. A career is kept as "Lille → AC Milan (loan)":
 * the loans in the player's language, each club in one piece, and no line that
 * begins with an arrow. Only a very long club leaves its loan to the next line.
 */
export function arenaQuestionText(category: string, question: string, loan: string) {
  if (category !== "career_path") return question;
  return question
    .split(" → ")
    .map((spell) => {
      const club = spell.replace(/ \(loan\)$/, "");
      const lent = club === spell ? "" : `${spell.length > 24 ? " " : "\u00a0"}(${loan})`;
      return club.replace(/ /g, "\u00a0").replace(/-/g, "-\u2060") + lent;
    })
    .join("\u00a0→ ");
}

export function buildArenaUrl(code: string) {
  // Shared invite links route to the shell Arena (/arena/:code), whose gate
  // onboards code-preserving username-only users.
  const path = `/arena/${code}`;
  if (typeof window === "undefined") return path;
  return `${window.location.origin}${path}`;
}

export async function shareArenaLink(
  code: string,
  customText?: string,
  t?: TFunction,
): Promise<"shared" | "copied" | "failed"> {
  const url = buildArenaUrl(code);
  const text =
    customText ??
    (t
      ? t("arenaRoom.inviteText", { ns: "screens", code, defaultValue: `Join my VerveQ arena — code ${code}` })
      : `Join my VerveQ arena — code ${code}`);
  if (typeof navigator !== "undefined" && navigator.share) {
    try {
      await navigator.share({
        title: t ? t("arenaRoom.inviteTitle", { ns: "screens", defaultValue: "VerveQ arena" }) : "VerveQ arena",
        text,
        url,
      });
      return "shared";
    } catch {
      /* user cancelled — fall through to copy */
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return "copied";
  } catch {
    return "failed";
  }
}

// Track the difference between local clock and the server's clock so that
// timers driven by server timestamps render accurately. Pass the latest
// `serverNow` you have from a reactive query; the offset only updates when
// drift exceeds 250 ms to avoid jitter.
export function useClockOffset(serverNow: number | null | undefined) {
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    if (typeof serverNow !== "number") return;
    const next = Date.now() - serverNow;
    setOffset((prev) => (Math.abs(prev - next) > 250 ? next : prev));
  }, [serverNow]);
  return offset;
}

/** Clients heartbeat every 15 s; two missed beats = away. The server stops waiting then (challengeArenas.ts). */
export const ARENA_HEARTBEAT_MS = 15_000;
export const ARENA_AWAY_AFTER_MS = 35_000;
export const ARENA_AWAY_GRACE_MS = 5_000;

/**
 * A player is away when they put the room off their screen, or when their last
 * heartbeat is older than ARENA_AWAY_AFTER_MS on the server's clock. `serverNowEstimate` is the
 * client's tick corrected by useClockOffset. Players with no beat yet
 * (lastSeenAt null) are never shown as away.
 */
export function isArenaPlayerAway(
  player: { left: boolean; lastSeenAt: number | null; awaySince?: number | null },
  serverNowEstimate: number,
) {
  if (player.left || player.lastSeenAt == null) return false;
  if (player.awaySince != null && serverNowEstimate - player.awaySince > ARENA_AWAY_GRACE_MS) return true;
  return serverNowEstimate - player.lastSeenAt > ARENA_AWAY_AFTER_MS;
}

// Ticking clock that updates every `intervalMs` for smooth countdowns.
export function useTick(intervalMs = 200) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

// Capture a wall-clock timestamp the first time `key` is observed, so that
// client-only countdowns (no authoritative server start time) can anchor to
// the moment this client first saw the phase change.
export function usePhaseAnchor(key: string | null | undefined) {
  const [anchors, setAnchors] = useState<Record<string, number>>({});
  useEffect(() => {
    if (!key) return;
    setAnchors((prev) => (prev[key] ? prev : { ...prev, [key]: Date.now() }));
  }, [key]);
  return key ? anchors[key] ?? null : null;
}

export function normalizeArenaCode(input: string) {
  const raw = input.trim();
  const arenaPathMatch = raw.match(/(?:^|\s|["'(<])(?:https?:\/\/\S+)?\/arena\/([A-Z0-9]+)/i);
  if (arenaPathMatch?.[1]) {
    return arenaPathMatch[1].replace(/[^A-Z0-9]/gi, "").toUpperCase().slice(0, 12);
  }

  try {
    const parsed = new URL(raw);
    const queryCode = parsed.searchParams.get("code");
    if (queryCode) {
      return queryCode.replace(/[^A-Z0-9]/gi, "").toUpperCase().slice(0, 12);
    }
  } catch {
    // Not a standalone URL; fall back to plain code normalization below.
  }

  return raw.replace(/[^A-Z0-9]/gi, "").toUpperCase().slice(0, 12);
}

// Kick off background image fetches so they're in the browser cache by the time
// the QuestionImage <img> mounts. Each URL is fetched once per session — repeat
// calls with the same URL are no-ops. We also retry transient errors twice
// (300 ms then 600 ms) before giving up silently.
const preloadCache = new Map<string, "loading" | "ok" | "failed">();

export function useImagePreload(urls: readonly string[] | undefined) {
  const key = urls?.join("") ?? "";
  useEffect(() => {
    if (!urls?.length) return;
    const handles: HTMLImageElement[] = [];
    urls.forEach((url) => {
      if (!url) return;
      const cached = preloadCache.get(url);
      if (cached === "loading" || cached === "ok") return;
      preloadCache.set(url, "loading");
      const tryLoad = (attempt: number) => {
        const img = new Image();
        img.decoding = "async";
        img.onload = () => {
          preloadCache.set(url, "ok");
        };
        img.onerror = () => {
          if (attempt < 2) {
            window.setTimeout(() => tryLoad(attempt + 1), 300 * (attempt + 1));
          } else {
            preloadCache.set(url, "failed");
          }
        };
        img.src = url;
        handles.push(img);
      };
      tryLoad(0);
    });
    return () => {
      handles.forEach((img) => {
        img.onload = null;
        img.onerror = null;
      });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}
