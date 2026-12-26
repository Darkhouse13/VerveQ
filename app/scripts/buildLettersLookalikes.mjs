/**
 * convex/data/lettersLookalikes.json: for each Missing Letters name, the other
 * footballers' names (and other spellings of his own) of the same shape, which
 * a board could fit as well. "MAR__ GÓ___" was Mario Gómez; 31 of 53 people
 * typed Mario Götze and were told they were wrong. lib/missingLetters.ts keeps
 * a letter on the board that tells them apart.
 *
 * node scripts/buildLettersLookalikes.mjs   (after either name list changes)
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const data = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../convex/data");
const read = (f) => JSON.parse(readFileSync(path.join(data, f), "utf8"));
const fold = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").toUpperCase();
const shape = (s) => fold(s).replace(/[A-Z]/g, "x");

const pool = [...read("missing_letters_players.json"), ...read("missing_letters_more.json")];
const names = new Set([...pool.map((p) => p.name), ...read("football_career_paths.json").flatMap((c) => [c.answerName, ...(c.acceptedAnswers ?? [])])].map(fold));
const byShape = Map.groupBy(names, shape);
const out = {};
// A board always shows two letters or more, so a name must share two to fit it.
const shares = (a, b) => [...a].filter((c, i) => /[A-Z]/.test(c) && c === b[i]).length;
for (const p of pool) {
  const own = fold(p.name);
  const others = (byShape.get(shape(p.name)) ?? []).filter((n) => n !== own && shares(own, n) >= 2).sort();
  if (others.length) out[p.id] = others;
}
writeFileSync(path.join(data, "lettersLookalikes.json"), `${JSON.stringify(out)}\n`);
console.log(`${Object.keys(out).length} of ${pool.length} names have others of the same shape`);
