/**
 * The Career Path questions of a friends' room: npx tsx scripts/career-rooms.mts
 * Run it after any change to football_career_paths.json or careerEase.json;
 * src/test/careerRooms.test.ts fails until it has been.
 *
 * A room gives ten seconds and four names, so: two to six clubs, a line that
 * fits a small phone, and only players enough people can name.
 */
import { writeFileSync } from "node:fs";
import paths from "../convex/data/football_career_paths.json";
import ease from "../convex/data/careerEase.json";
import { clubIsLoan, clubName, type CareerPathClub } from "../convex/lib/careerPathClubs";
import { fourNames } from "../convex/lib/fourNames";

type Entry = { id: string; answerName: string; clubs: CareerPathClub[]; difficulty: string; sameAs?: string };
const all = paths as Entry[];
const known = ease as Record<string, number>;
const easeOf = (e: Entry) => known[e.id] ?? { easy: 50, medium: 28, hard: 12 }[e.difficulty] ?? 28;

/** The same draw every time: a player keeps his three others until the data changes. */
function seeded(text: string) {
  let a = 2166136261;
  for (const ch of text) a = Math.imul(a ^ ch.codePointAt(0)!, 16777619);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const idOf = (id: string) => {
  const r = seeded(`room:${id}`);
  return `careerroom_${[0, 0, 0].map(() => Math.floor(r() * 2 ** 32).toString(16).padStart(8, "0")).join("")}`;
};
const line = (e: Entry) => e.clubs.map((c) => clubName(c) + (clubIsLoan(c) ? " (loan)" : "")).join(" → ");

const rows = all
  .filter((e) => !e.sameAs && e.clubs.length >= 2 && e.clubs.length <= 6 && line(e).length <= 110 && easeOf(e) >= 18)
  .sort((a, b) => easeOf(b) - easeOf(a) || a.id.localeCompare(b.id))
  .map((e) => ({ checksum: idOf(e.id), question: line(e), options: fourNames(e, all, easeOf, [], seeded(`names:${e.id}`)), correctAnswer: e.answerName, ease: easeOf(e) }));

if (new Set(rows.map((r) => r.checksum)).size !== rows.length) throw new Error("two players share an id");
if (rows.some((r) => new Set(r.options).size !== 4)) throw new Error("a question without four names");
const text = `[\n${rows.map((r) => JSON.stringify(r)).join(",\n")}\n]\n`;
writeFileSync(new URL("../convex/data/careerRooms.json", import.meta.url), text);
console.log(rows.length, "questions,", text.length, "bytes");
