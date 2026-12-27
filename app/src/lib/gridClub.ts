/**
 * The club a player wants in their grids. Regulars dealt new grids by the dozen
 * (359 skipped out of 452 in a week for the keenest) until one had a club they
 * know: they may simply ask for it. Kept on the device.
 */
const KEY = "vq.grid.club";

/** As the grids spell them; best known first. Each has 30 grids or more at the two easier levels (scripts/buildClubGrids.mjs): run it again when adding one. */
export const GRID_CLUBS = [
  "Real Madrid", "Barcelona", "Manchester United", "Liverpool", "Arsenal", "Chelsea",
  "Manchester City", "Bayern Munich", "Paris Saint-Germain", "Juventus", "AC Milan", "Inter Milan",
  "Atletico Madrid", "Tottenham Hotspur", "Roma", "Napoli", "Marseille", "Benfica",
  "Monaco", "Sevilla", "Valencia", "Fiorentina", "Newcastle United", "Aston Villa",
  "West Ham United", "Borussia Dortmund", "Ajax", "Porto", "Sporting CP", "Lyon", "Flamengo", "Corinthians",
  "São Paulo", "Palmeiras", "Santos", "Grêmio", "Internacional", "Fluminense", "River Plate", "Boca Juniors",
  "Galatasaray", "Fenerbahçe", "Beşiktaş",
] as const;
export type GridClub = (typeof GRID_CLUBS)[number];

/** The name by which the server knows it ("real-madrid"). */
export const clubSlug = (club: GridClub): string =>
  club.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]+/g, "-");

/** Whose clubs come first, by the language the phone speaks: two keen players in Brazil and Argentina skipped 47 grids of European clubs. */
const AT_HOME: [RegExp, GridClub[]][] = [
  [/^pt-br/i, ["Flamengo", "Corinthians", "São Paulo", "Palmeiras", "Santos", "Grêmio", "Internacional", "Fluminense"]],
  [/^pt/i, ["Benfica", "Porto", "Sporting CP"]],
  [/^es-(?!es)/i, ["River Plate", "Boca Juniors", "Real Madrid", "Barcelona"]],
  [/^tr/i, ["Galatasaray", "Fenerbahçe", "Beşiktaş"]],
  [/^fr/i, ["Paris Saint-Germain", "Marseille", "Lyon", "Monaco"]],
  [/^de/i, ["Bayern Munich", "Borussia Dortmund"]],
  [/^it/i, ["Juventus", "Inter Milan", "AC Milan", "Napoli", "Roma"]],
  [/^nl/i, ["Ajax"]],
];
export function clubsFor(language: string): GridClub[] {
  const home = AT_HOME.find(([speaks]) => speaks.test(language))?.[1] ?? [];
  return [...home, ...GRID_CLUBS.filter((c) => !home.includes(c))];
}

/** This many skipped in a row, and the list of clubs opens by itself: once on a device, hardly anybody found the button. */
export const SKIPS_BEFORE_ASKING = 4;
const ASKED = "vq.grid.club.asked";
export function askForClub(): boolean {
  try {
    if (localStorage.getItem(ASKED)) return false;
    localStorage.setItem(ASKED, "1");
    return true;
  } catch {
    return false;
  }
}

export function keptClub(): GridClub | null {
  try {
    const kept = localStorage.getItem(KEY);
    return GRID_CLUBS.find((c) => c === kept) ?? null;
  } catch {
    return null;
  }
}
export function keepClub(club: GridClub | null): void {
  try {
    if (club) localStorage.setItem(KEY, club);
    else localStorage.removeItem(KEY);
  } catch {
    // Storage blocked: it holds for this visit.
  }
}
