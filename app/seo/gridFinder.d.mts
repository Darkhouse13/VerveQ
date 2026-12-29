/** Types for the parts of seo/gridFinder.mjs the tests import. */
export function finderFiles(players: ReturnType<typeof import("./data.mjs").loadPlayers>["players"], boxes: string[]): { files: Map<string, unknown>; players: number; clubs: number; countries: number };
export function finderForm(options?: { title?: string; club?: string }): string;
