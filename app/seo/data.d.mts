/** Types for the parts of seo/data.mjs the tests import. */
export function loadPlayers(): {
  players: Array<{ name: string; clubs: Array<{ name: string; spellText: string }> }>;
};
