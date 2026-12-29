/** Types for the parts of seo/pages/players.mjs the tests import. */
type Club = { games: number | null; gamesAtMost: number };
export function mostGames<R extends { p: { name: string } }>(rows: R[], clubsOf: (row: R) => Club[]): { counted: number; top: Array<{ r: R; n: number }> } | null;
export function buildPlayerPages(options?: { quizQuestions?: unknown[] }): { pages: Array<{ path: string; body: string; jsonLd: unknown[] }>; finder: Map<string, unknown> };
export function careerNote(player: ReturnType<typeof import("../data.mjs").loadPlayers>["players"][number] | undefined, slug: string | null): string;
/** Club pairs, in alphabetical order, joined by a bar. */
export const DERBIES: Set<string>;
export function bestKnownPairs<T extends { clubs: string[]; known: number; count: number }>(pairs: T[], most?: number): T[];
export function whoIsThere(rows: Array<{ p: { qid?: string; name: string }; c: { qid?: string; spells: Array<{ start?: number; end?: number }> } }>): { month: string; here: string[]; lent: Array<{ name: string; to: string }>; sure: boolean };
