/**
 * The club a player wants in their grids. Regulars dealt new grids by the dozen
 * (359 skipped out of 452 in a week for the keenest) until one had a club they
 * know: they may simply ask for it. Kept on the device.
 */
const KEY = "vq.grid.club";

/** Clubs with at least a dozen Easy grids each, as the grids spell them; best known first. */
export const GRID_CLUBS = [
  "Real Madrid", "Barcelona", "Manchester United", "Liverpool", "Arsenal", "Chelsea",
  "Manchester City", "Bayern Munich", "Paris Saint-Germain", "Juventus", "AC Milan", "Inter Milan",
  "Atletico Madrid", "Tottenham Hotspur", "Roma", "Napoli", "Marseille", "Benfica",
  "Monaco", "Sevilla", "Valencia", "Fiorentina", "Newcastle United", "Aston Villa",
  "West Ham United",
] as const;
export type GridClub = (typeof GRID_CLUBS)[number];

/** The name by which the server knows it ("real-madrid"). */
export const clubSlug = (club: GridClub): string => club.toLowerCase().replace(/[^a-z]+/g, "-");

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
