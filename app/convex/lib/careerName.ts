import people from "../data/gridPeople.json";
import { findBestMatch, levenshteinDistance as slips } from "./fuzzy";
import { plainWords } from "./gridPeople";

/**
 * Has he named the player on the card? Players know him long before they can
 * spell him, and say him the way they do at home: "Heung min Son", "Trent",
 * "mbuemo". What must not pass is another man's name.
 *
 *   right  it is him
 *   first  only his first name, and other known players share it
 *   close  a slip or two too many
 *   wrong  anything else
 */
export type Named = { verdict: "right" | "first" | "close" | "wrong"; typo: boolean };

/** The words in every order; a long line is taken as it is. */
function orders(words: string[]): string[][] {
  if (words.length < 2 || words.length > 4) return [words];
  return words.flatMap((w, i) => orders([...words.slice(0, i), ...words.slice(i + 1)]).map((rest) => [w, ...rest]));
}

/** "Allison" and "Alisson" sound the same: a double letter is one letter. */
const single = (s: string): string => s.replace(/([a-z])\1/g, "$1");
/** Rodrigues and Rodriguez, Jimenez and Gimenez, Luiz and Luis: one name to whoever hears it. */
const sound = (s: string): string => single(s).replace(/z/g, "s").replace(/g(?=[ei])/g, "j");
/** How many slips are still him. */
const room = (name: string): number => (name.length < 4 ? 0 : name.length < 7 ? 1 : name.length < 13 ? 2 : 3);

type Known = {
  names: Set<string>;
  first: Map<string, { full: string; fame: number }[]>;
  /** How famous the best known man is who goes by this as his surname, or his only name. */
  surname: Map<string, number>;
  /** Everyone, best known first: his name as written and in plain letters. */
  full: { name: string; plain: string }[];
};
let known: Known | null = null;
/** What the known players are called, in full and by surname, and who goes by which first name. */
export function others(): Known {
  if (known) return known;
  known = { names: new Set(), first: new Map(), surname: new Map(), full: [] };
  for (const [, name, fame] of people.famous as [string, string, number][]) {
    const words = plainWords(name);
    if (!words.length) continue;
    const full = words.join(" ");
    known.full.push({ name, plain: full });
    const last = words[words.length - 1];
    known.surname.set(last, Math.max(known.surname.get(last) ?? 0, fame));
    for (let i = 0; i < words.length; i++) known.names.add(words.slice(i).join(" "));
    known.first.set(words[0], [...(known.first.get(words[0]) ?? []), { full, fame }]);
  }
  return known;
}

/** `more`: full names of other footballers the shared list lacks. "Oscar Bobb" is not Oscar. */
export function namesHim(guess: string, answerName: string, aliases: readonly string[], more?: ReadonlySet<string>): Named {
  const said = plainWords(guess);
  const line = said.join(" ");
  if (!line) return { verdict: "wrong", typo: false };
  const him = plainWords(answerName);
  const full = him.join(" ");
  const names = [...new Set(aliases.map((a) => plainWords(a).join(" ")).filter(Boolean))];
  if (names.includes(line)) return { verdict: "right", typo: false };

  if (names.some((n) => sound(n) === sound(line))) return { verdict: "right", typo: true };

  // "Kaka" is one letter from Saka, and still Kaká.
  const { names: called, first: byFirst } = others();
  const another = called.has(line) || (said.length > 1 && !!more?.has(line));
  let far = Infinity;
  if (!another) {
    const plain = findBestMatch(guess, [...aliases]);
    if (plain.matched) return { verdict: "right", typo: plain.typoAccepted };
    // All of his name is there, in any order, with something added: "Ivan Ramiro Cordoba", "Alisson Becker".
    if (him.every((w) => said.includes(w))) return { verdict: "right", typo: false };
    const ways = [...new Set(orders(said).flatMap((w) => [w.join(" "), w.join("")]))].map(single);
    for (const name of names.filter((n) => n.length > 3 && !/^[a-z] /.test(n)))
      for (const n of [single(name), single(name.replace(/ /g, ""))])
        for (const way of ways) {
          const over = slips(way, n) - room(name);
          if (over <= 0) return { verdict: "right", typo: true };
          // Further off, more than half of it must be there to call it close.
          if (way.length > 3 && over <= 2 && slips(way, n) <= n.length * 0.45) far = Math.min(far, over);
        }
  }

  if (him.length > 1 && said.length === 1) {
    const [first] = him;
    if (line === first || (!another && first.length > 5 && slips(line, first) === 1)) {
      const fame = byFirst.get(first)?.find((p) => p.full === full)?.fame ?? 0;
      // Zlatan is Zlatan, whoever else was christened that; Thiago may be three.
      const shared = (byFirst.get(first) ?? []).some((p) => p.full !== full && p.fame * 2 >= fame);
      return shared ? { verdict: "first", typo: false } : { verdict: "right", typo: line !== first };
    }
  }
  return { verdict: far < Infinity ? "close" : "wrong", typo: false };
}
