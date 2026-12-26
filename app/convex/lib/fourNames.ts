import { clubIsLoan, clubName, type CareerPathClub } from "./careerPathClubs";
import { namesHim } from "./careerName";

/**
 * The four names of a career path, for a player who knows the face but not the
 * name. In the month to 26 December 2026, 60% of the challenge's rounds were
 * skipped and one path in five was left without a single guess.
 *
 * The three wrong ones shared clubs with him and are about as well known, so
 * the clubs decide and not the fame. None has the same clubs in the same order,
 * and none would pass for the answer if it were typed.
 */
type Entry = { id: string; answerName: string; clubs: CareerPathClub[]; sameAs?: string };

/** Closest first; three are drawn from this many, so the same player does not always bring the same three. */
const CLOSEST = 8;

const lasting = (e: Entry) =>
  e.clubs
    .filter((c) => !clubIsLoan(c))
    .map(clubName)
    .filter((c, i, all) => c !== all[i - 1])
    .join(">");

/** 1 for the same clubs, 0 for none in common: a man of eight other clubs is ruled out at a glance. */
const alike = (a: ReadonlySet<string>, b: ReadonlySet<string>) => {
  let both = 0;
  for (const c of a) if (b.has(c)) both += 1;
  return (2 * both) / (a.size + b.size);
};

/** Each man's clubs and path, worked out once per list. */
const prepared = new WeakMap<readonly Entry[], { e: Entry; clubs: ReadonlySet<string>; path: string }[]>();
function prepare(everyone: readonly Entry[]) {
  let list = prepared.get(everyone);
  if (!list) {
    list = everyone.filter((e) => !e.sameAs).map((e) => ({ e, clubs: new Set(e.clubs.map(clubName)), path: lasting(e) }));
    prepared.set(everyone, list);
  }
  return list;
}

export function fourNames(
  entry: Entry,
  everyone: readonly Entry[],
  easeOf: (e: Entry) => number,
  /** Tried already on this path, so not worth offering. */
  tried: readonly string[],
  random: () => number = Math.random,
): string[] {
  const clubs = new Set(entry.clubs.map(clubName));
  const own = lasting(entry);
  const ease = easeOf(entry);
  const isTried = (name: string) => tried.some((g) => namesHim(g, name, [name]).verdict === "right");
  const closest = prepare(everyone)
    .filter(({ e, path }) => e.id !== entry.id && e.answerName !== entry.answerName && path !== own)
    .map(({ e, clubs: his }) => ({
      name: e.answerName,
      near: alike(clubs, his) - Math.abs(easeOf(e) - ease) / 60,
      draw: random(),
    }))
    .sort((a, b) => b.near - a.near || a.draw - b.draw);
  const wrong: string[] = [];
  for (const { name } of closest) {
    if (wrong.length === CLOSEST) break;
    if (wrong.includes(name) || isTried(name) || namesHim(name, entry.answerName, [entry.answerName]).verdict !== "wrong") continue;
    wrong.push(name);
  }
  const names = [entry.answerName];
  while (names.length < 4 && wrong.length > 0) names.push(...wrong.splice(Math.floor(random() * wrong.length), 1));
  // Any order, all as likely.
  for (let i = names.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [names[i], names[j]] = [names[j], names[i]];
  }
  return names;
}
