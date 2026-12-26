import people from "../data/gridPeople.json";

/**
 * Who is who in the grid's player table (scripts/buildGridPeople.mjs): which
 * rows are one and the same man, who is famous, and by what name.
 */

const SHOWN_ROW = new Map(people.twins as [string, string][]);

/** One man, one row: his second row stands for the first. */
export const sameMan = (externalId: string): string => SHOWN_ROW.get(externalId) ?? externalId;

/** Is this man among them, whichever of his rows was picked? */
export const isAmong = (externalIds: readonly string[], externalId: string): boolean => externalIds.some((id) => sameMan(id) === sameMan(externalId));

const NAMESAKES = new Map((people.namesakes as string[][]).flatMap((ids) => ids.map((id) => [id, ids] as const)));

/**
 * The right man a pick stands for, or null. Two men can look the same in the
 * search, name and country (there is a Robert Lewandowski born in 1974): who
 * picked either has said the right name.
 */
export function rightMan(externalIds: readonly string[], externalId: string): string | null {
  if (isAmong(externalIds, externalId)) return externalId;
  return NAMESAKES.get(sameMan(externalId))?.find((id) => isAmong(externalIds, id)) ?? null;
}

/** The men in a list of rows, each counted once. */
export const countMen = (externalIds: readonly string[]): number => new Set(externalIds.map(sameMan)).size;

const LETTERS: Record<string, string> = { ø: "o", ł: "l", ı: "i", ß: "ss", æ: "ae", œ: "oe", đ: "d", ð: "d", þ: "th" };

/** The words of a name as a plain keyboard types them: "Ødegaard" is "odegaard". */
export function plainWords(name: string): string[] {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f\u00ad'’.]/g, "")
    .toLowerCase()
    .replace(/[øłıßæœđðþ]/g, (c) => LETTERS[c])
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

type Famous = { externalId: string; name: string; fame: number; words: string[] };
let byFame: Famous[] | null = null;
let byRow: Map<string, Famous> | null = null;

function famous(): Famous[] {
  byFame ??= (people.famous as [string, string, number][]).map(([externalId, name, fame]) => ({
    externalId,
    name,
    fame,
    words: plainWords(name),
  }));
  return byFame;
}

/** The name he is known by and how famous he is, if he is. */
export function known(externalId: string): Famous | undefined {
  byRow ??= new Map(famous().map((p) => [p.externalId, p]));
  return byRow.get(sameMan(externalId));
}

/** Every typed word begins a word of the name. */
export const fits = (typed: readonly string[], name: readonly string[]): boolean =>
  typed.length > 0 && typed.every((t) => name.some((w) => w.startsWith(t)));

/** Typed words, without the "jr" people add to Neymar. */
export function typedWords(queryText: string): string[] {
  const words = plainWords(queryText);
  return words.length > 1 && /^(jr|junior)$/.test(words[words.length - 1]) ? words.slice(0, -1) : words;
}

/** Fame, half as much again when a typed word is a whole word of his name: "son" is Son before Song. */
export function weight(typed: readonly string[], p: { fame: number; words: string[] } | undefined): number {
  return p ? p.fame * (typed.some((t) => p.words.includes(t)) ? 1.5 : 1) : 0;
}

/** The best known men the typed letters fit, most famous first. */
export function famousNamed(queryText: string, limit: number): Famous[] {
  const typed = typedWords(queryText);
  return famous()
    .filter((p) => fits(typed, p.words))
    .sort((a, b) => weight(typed, b) - weight(typed, a))
    .slice(0, limit);
}
