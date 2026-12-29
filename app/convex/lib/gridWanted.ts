/**
 * "A grid with Bayern Munich in it": the clubs a reader of a who-played-for page
 * just looked up, by the names in the page's address, matched to the names on
 * the grids. One that fits nothing is ignored: the visitor gets a grid anyway.
 */
import { plainWords } from "./gridPeople";

/** Clubs the search pages and the grids call by unrelated names. */
const ON_GRIDS: Record<string, string> = {
  "fc-koln": "cologne",
  "hamburger-sv": "hamburg",
  qpr: "queens-park-rangers",
  "west-brom": "west-bromwich-albion",
  "vfb-stuttgart": "stuttgart",
};

export type AxisNames = { r: string[]; c: string[] };
type Axis = { type: string; label: string };

/** The clubs and countries down the side and along the top. */
export function axisNames(board: { rows: Axis[]; cols: Axis[] }): AxisNames {
  const names = (axis: Axis[]) => axis.filter((a) => a.type !== "position").map((a) => plainWords(a.label).join("-"));
  return { r: names(board.rows), c: names(board.cols) };
}

const has = (names: string[], wanted: string) => {
  const name = ON_GRIDS[wanted] ?? wanted;
  // "west-ham" is West Ham United.
  return names.some((n) => n === name || n.startsWith(`${name}-`));
};

/** 3: the very box that was looked up. 2: both, not crossing. 1: one of them. 0: neither. */
export function wantedScore({ r, c }: AxisNames, wanted: readonly string[]): number {
  const [a, b] = wanted;
  if (!a) return 0;
  const inA = has(r, a) || has(c, a);
  if (!b) return inA ? 1 : 0;
  if ((has(r, a) && has(c, b)) || (has(r, b) && has(c, a))) return 3;
  return Number(inA) + Number(has(r, b) || has(c, b));
}

/** Names everyone knows, as the grids spell them. */
const EVERYONE_KNOWS = new Set([
  "real-madrid", "barcelona", "atletico-madrid", "manchester-united", "manchester-city", "liverpool", "chelsea",
  "arsenal", "tottenham-hotspur", "paris-saint-germain", "bayern-munich", "borussia-dortmund", "juventus",
  "ac-milan", "inter-milan", "brazil", "argentina", "france", "england", "spain", "germany", "italy", "portugal",
  "netherlands",
]);

/** Clubs whose fans know each other's players: to somebody who chose Corinthians, Santos is a known name. */
const NEIGHBOURS = [
  ["corinthians", "flamengo", "sao-paulo", "palmeiras", "santos", "gremio", "internacional", "fluminense", "cruzeiro", "atletico-mineiro", "botafogo"],
  ["river-plate", "boca-juniors"],
  ["galatasaray", "fenerbahce", "besiktas"],
  ["benfica", "porto", "sporting-cp"],
  ["ajax", "psv-eindhoven"],
];
export const neighbours = (club: string): readonly string[] => NEIGHBOURS.find((g) => g.includes(club)) ?? [club];

/** Grids made for a chosen club that few others know (scripts/buildClubGrids.mjs) are dealt to those who chose it only. */
export const FOR_ITS_OWN = "clubs-chosen-own";

/**
 * Grids where at least half the clubs and countries are such names (or in
 * `too`); all of them when none is. People swap a grid at a glance: with Real Madrid or Barcelona in
 * it a third were kept, with a small club almost none.
 */
export function familiar<T>(items: readonly T[], namesOf: (item: T) => Partial<AxisNames>, too: readonly string[] = []): T[] {
  const known = items.filter((item) => {
    const { r, c } = namesOf(item);
    const names = [...(r ?? []), ...(c ?? [])];
    return names.length > 0 && names.filter((n) => EVERYONE_KNOWS.has(n) || too.includes(n)).length * 2 >= names.length;
  });
  return known.length > 0 ? known : [...items];
}

/**
 * Without the grids somebody just had (`had`: the latest first), whatever way
 * round. With few to go round the older ones may come again, the latest last.
 */
export function unseen<T>(items: readonly T[], namesOf: (item: T) => Partial<AxisNames>, had: readonly AxisNames[]): T[] {
  const mark = ({ r, c }: Partial<AxisNames>) => [[...(r ?? [])].sort().join(), [...(c ?? [])].sort().join()].sort().join("|");
  const marked = items.map((item) => ({ item, mark: mark(namesOf(item)) }));
  for (let n = had.length; n > 0; n--) {
    const seen = new Set(had.slice(0, n).map(mark));
    const left = marked.filter((m) => !seen.has(m.mark)).map((m) => m.item);
    if (left.length > 0) return left;
  }
  return [...items];
}

/** What a grid sets its clubs against: "nationality" (one country is enough), "team" or "position". */
export const against = (board: { cols: Axis[] }): string | undefined =>
  board.cols.some((a) => a.type === "nationality") ? "nationality" : board.cols[0]?.type;

/**
 * Clubs against countries, most of the time. In December 2026 those were played
 * to the end two to four times as often as clubs against clubs, at every level and
 * by regulars and newcomers alike, while a third of the grids dealt were the
 * others. One in eight still is, and more for somebody who plays them out
 * (`played`: what their latest finished grids were against). All of `items` when
 * there is only one sort left, or a catalog from before the sort was kept.
 */
export function mostlyCountries<T>(items: readonly T[], sortOf: (item: T) => string | undefined, played: readonly (string | undefined)[], rand: () => number): T[] {
  const others = played.filter((s) => s !== "nationality").length;
  const country = rand() >= (others + 1) / (played.length + 8);
  const some = items.filter((item) => (sortOf(item) === "nationality") === country);
  return some.length > 0 ? some : [...items];
}

/** A grid somebody was dealt, and whether they put a name in it or swapped it for another. */
export type Dealt = AxisNames & { played: boolean };

/**
 * The fifth of `items` somebody is likeliest to play: with the names everyone
 * knows (or in `too`), and the ones in the grids they lately played rather than
 * swapped. People decide in two seconds, on the names: in December 2026 grids of
 * six famous names were played three to ten times as often as those with three.
 * Boxes they had filled before put nobody off: regulars played 60% of the grids
 * full of them, and 10% of those with none.
 */
export function likeliest<T>(items: readonly T[], namesOf: (item: T) => Partial<AxisNames>, had: readonly Dealt[], too: readonly string[] = []): T[] {
  const of = ({ r, c }: Partial<AxisNames>) => [...new Set([...(r ?? []), ...(c ?? [])])];
  const usual = (had.filter((g) => g.played).length + 1) / (had.length + 5);
  const seen = new Map<string, { dealt: number; played: number }>();
  for (const g of had) {
    for (const name of of(g)) {
      const n = seen.get(name) ?? { dealt: 0, played: 0 };
      seen.set(name, { dealt: n.dealt + 1, played: n.played + Number(g.played) });
    }
  }
  const worth = (name: string) => {
    const n = seen.get(name) ?? { dealt: 0, played: 0 };
    // One more of each: a name met often and swapped with all the rest says little.
    const taste = Math.log((n.played + 1) / (n.dealt * usual + 1));
    return taste + Number(EVERYONE_KNOWS.has(name) || too.includes(name));
  };
  const scores = items.map((item) => of(namesOf(item)).reduce((sum, name) => sum + worth(name), 0));
  const least = [...scores].sort((a, b) => b - a)[Math.ceil(items.length / 5) - 1];
  return items.filter((_, i) => scores[i] >= least - 1e-9);
}

/** The items closest to what was asked for; empty when none has any of it. */
export function closest<T>(items: readonly T[], namesOf: (item: T) => Partial<AxisNames>, wanted: readonly string[]): T[] {
  let best = 1;
  let out: T[] = [];
  for (const item of items) {
    const { r, c } = namesOf(item);
    if (!r || !c) continue;
    const score = wantedScore({ r, c }, wanted);
    if (score > best) [best, out] = [score, []];
    if (score === best) out.push(item);
  }
  return out;
}

/** What the first of `steps` with enough to go round finds; else the most any found. */
export function enough<S, T>(steps: readonly S[], many: number, find: (step: S) => T[]): T[] {
  let out: T[] = [];
  for (const step of steps) {
    const found = find(step);
    if (found.length > out.length) out = found;
    if (out.length >= many) break;
  }
  return out;
}
