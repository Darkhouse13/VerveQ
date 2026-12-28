/**
 * convex/data/lettersDaily.json: the order in which Missing Letters' daily deals
 * its names from SINCE on. Until then it dealt 217 names, without Messi, Mbappé
 * or Ronaldinho, and one name in four came back within two weeks.
 *
 *   npx tsx scripts/buildLettersDaily.mts [--check]
 *
 * The file is frozen once SINCE has come: days already played are made of it.
 * For a new list later, add a second start day and leave this one alone.
 *
 * The daily's own 217 names keep their level, the one dealt longest ago first.
 * The new ones are placed by how many people name them from their clubs
 * (careerEase.json), or by hand for those who are not in that game. New and old
 * take turns, so that no week is made of untried names only. The one IMPOSSIBLE
 * board a day has a list to itself: of the KNOWN names, those people get most.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { bandOf, buildDailyBoards, easeOf, type MissingLettersPlayer } from "../convex/lib/missingLetters";
import { seededRandom } from "../convex/lib/whosOlder";

const SINCE = "2026-12-30";
const file = (name: string) => new URL(`../convex/data/${name}.json`, import.meta.url);
const read = (name: string) => JSON.parse(readFileSync(file(name), "utf8"));

const own: MissingLettersPlayer[] = read("missing_letters_players");
const more: MissingLettersPlayer[] = read("missing_letters_more");
const ease: Record<string, number> = read("careerEase");
const share = new Map<string, number>(read("playersSourced").map((p: { qid?: string; careerPathId: string }) => [p.qid, ease[p.careerPathId] ?? 0]));

type Band = "famous" | "known" | "deep";
/** People name them from their clubs, but they are not names everybody knows. */
const NOT_EASY = ["Lucas Vázquez", "Erik Lamela", "Danny Welbeck", "Nico Paz", "Manuel Akanji", "Kepa Arrizabalaga", "Adrien Rabiot", "Mykhailo Mudryk",
  "Benjamin Pavard", "Christopher Nkunku", "Moisés Caicedo", "Bradley Barcola", "Henrikh Mkhitaryan", "Anthony Gordon", "Oscar", "Hugo Ekitike"];
/** Known, but too hard to see with even their first letters hidden. */
const NOT_HARDEST = ["Toby Alderweireld", "Maya Yoshida", "Stephan El Shaarawy", "Renato Sanches", "Martín Zubimendi", "Jeremie Frimpong", "Bryan Mbeumo", "Marek Hamšík"];
/** Unlimited only. */
const NOT_DAILY = ["Mason Greenwood"];

function levelOf(p: MissingLettersPlayer): Band | null {
  if (NOT_DAILY.includes(p.name)) return null;
  const s = share.get(p.id);
  if (s === undefined) return bandOf(p.fame);
  if (s >= 45) return NOT_EASY.includes(p.name) ? "known" : "famous";
  return s >= 33 ? "known" : s >= 28 ? "deep" : null;
}

/** The day each of the old names was last dealt, up to the day before SINCE. */
const last = new Map<string, string>();
for (let t = Date.parse(SINCE) - 70 * 86_400_000; t < Date.parse(SINCE); t += 86_400_000) {
  const day = new Date(t).toISOString().slice(0, 10);
  for (const b of buildDailyBoards(own, day, [])) last.set(b.id, day);
}

const top = (list: MissingLettersPlayer[], n: number, by: (id: string) => number) =>
  [...list].sort((a, b) => by(b.id) - by(a.id) || a.id.localeCompare(b.id)).slice(0, n);
const names = (list: MissingLettersPlayer[], band: Band, of: (p: MissingLettersPlayer) => Band | null) => list.filter((p) => of(p) === band);
const ownKnown = names(own, "known", (p) => bandOf(p.fame));
const moreKnown = names(more, "known", levelOf);
const hardest = new Set([
  ...top(ownKnown, 26, (id) => easeOf(id)),
  ...top(moreKnown.filter((p) => ![...NOT_EASY, ...NOT_HARDEST].includes(p.name)), 16, (id) => share.get(id) ?? 0),
].map((p) => p.id));

const lists = {
  easy: [names(own, "famous", (p) => bandOf(p.fame)), names(more, "famous", levelOf)],
  medium: [ownKnown, moreKnown].map((l) => l.filter((p) => !hardest.has(p.id))),
  hard: [names(own, "deep", (p) => bandOf(p.fame)), names(more, "deep", levelOf)],
  impossible: [ownKnown, moreKnown].map((l) => l.filter((p) => hardest.has(p.id))),
};
const order = Object.fromEntries(
  Object.entries(lists).map(([tier, [before, added]]) => {
    const rand = seededRandom(`missing-letters:daily:${SINCE}:${tier}`);
    const fresh = added
      .map((p) => ({ id: p.id, at: rand() }))
      .sort((a, b) => a.at - b.at)
      .map((p) => p.id);
    const old = before
      .map((p) => p.id)
      .sort((a, b) => (last.get(a) ?? "").localeCompare(last.get(b) ?? "") || a.localeCompare(b));
    const dealt: string[] = [];
    let olds = 0;
    for (let i = 1; i <= fresh.length + old.length; i++) {
      const oldTurn = Math.floor((old.length * i) / (fresh.length + old.length)) > olds;
      dealt.push(oldTurn ? old[olds++] : fresh[i - 1 - olds]);
    }
    return [tier, dealt];
  }),
);

const text = `${JSON.stringify({ [SINCE]: order })}\n`;
if (process.argv.includes("--check")) {
  if (readFileSync(file("lettersDaily"), "utf8") !== text) throw new Error("lettersDaily.json is not what this script makes");
} else writeFileSync(file("lettersDaily"), text);
console.log(Object.entries(order).map(([tier, ids]) => `${tier} ${ids.length}`).join(", "));
