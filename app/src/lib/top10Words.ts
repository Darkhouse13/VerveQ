/** How a Top 10 list is called: what it is of, up to when, and what to name. Shared by the game and its results. */
import type { TFunction } from "i18next";

export interface Top10ListName {
  type: string;
  comp: string;
  season?: string | null;
  until?: string | null;
}

type T = TFunction<"play">;

const competition = (t: T, list: Top10ListName) => t(`top10.comp.${list.comp}` as "top10.title");

/** "Premier League 2015/16", "Premier League, up to 2025/26". Winners stand beside their years: nothing to add. */
export function top10Tag(t: T, list: Top10ListName): string {
  const comp = competition(t, list);
  if (list.season) return `${comp} ${list.season}`;
  return list.until && list.type !== "winners" && list.type !== "award" ? t("top10.upTo", { comp, until: list.until }) : comp;
}

/** "Name the ten top scorers" */
export const top10Ask = (t: T, list: Top10ListName): string => t(`top10.ask.${list.type}` as "top10.title");

/** "Premier League 2015/16: final table". For a line that is about the list, not in it. */
export const top10About = (t: T, list: Top10ListName): string =>
  t("top10.about", { list: top10Tag(t, list), kind: t(`top10.kind.${list.type}` as "top10.title") });

/** "Final table": what kind of list it is, on a line of its own. */
export function top10Kind(t: T, list: Top10ListName): string {
  const kind = t(`top10.kind.${list.type}` as "top10.title");
  return kind[0].toUpperCase() + kind.slice(1);
}

/** The name as the board writes it: "P. Aubameyang" where the whole of it would be cut. */
export function top10BoardName(row: { name: string | null; short: string | null }): string | null {
  if (row.name === null || row.name.length <= 12) return row.name;
  if (row.short) return row.short;
  if (row.name.length <= 16) return row.name;
  const words = row.name.split(" ");
  const last = words.length - 1;
  for (let i = 0; i < last && words.join(" ").length > 16; i++) if (/^\p{Lu}/u.test(words[i])) words[i] = `${words[i][0]}.`;
  return words.join(" ");
}

const UNIT: Record<string, "goals" | "assists" | "cleansheets" | "points" | "games"> = {
  scorers: "goals",
  assists: "assists",
  cleansheets: "cleansheets",
  table: "points",
  "alltime-goals": "goals",
  "alltime-assists": "assists",
  "alltime-apps": "games",
  "alltime-cleansheets": "cleansheets",
};

type Clue = { n: number | null; year: string | null; at: readonly string[] };
const line = (lead: string | null, at: readonly string[]) => [lead, at.join(" / ")].filter(Boolean).join(" · ");

/** What is written on a row before it is named: "23 goals · Arsenal", "2024/25 · Liverpool", "81 points". */
export function top10Clue(t: T, list: Top10ListName, row: Clue): string {
  const unit = UNIT[list.type];
  return line(row.year ?? (row.n !== null && unit ? t(`top10.unit.${unit}`, { count: row.n }) : null), row.at);
}

/** The same where there is little room: "23 · Arsenal". The question above says of what. */
export function top10ShortClue(t: T, list: Top10ListName, row: Clue): string {
  return row.at.length && row.n !== null ? line(String(row.n), row.at) : top10Clue(t, list, row);
}
