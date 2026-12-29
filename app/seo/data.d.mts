/** Types for the parts of seo/data.mjs the tests import. */
export function loadPlayers(): {
  players: Array<{ qid?: string; name: string; nation: string | null; position: string | null; roles?: string[]; everyClub?: Set<string>; clubs: Array<{ name: string; slug: string; spellText: string; games: number | null }> }>;
};
