// Source gate for the play-along reel set. It proves that Survival examples are
// accepted by the live initials dataset, and that every VerveGrid cell shown is
// solvable from the same career-path source used by the product.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const repo = path.join(root, "..", "..");
const facts = JSON.parse(readFileSync(path.join(root, "src", "playalong", "facts.json"), "utf8"));
const survival = JSON.parse(readFileSync(path.join(repo, "app", "convex", "data", "survival_initials_map.json"), "utf8")).initials_map;
const paths = JSON.parse(readFileSync(path.join(repo, "app", "convex", "data", "football_career_paths.json"), "utf8"));

const fail = (message) => {
  console.error(`FACT GATE FAILED: ${message}`);
  process.exit(1);
};

for (const round of facts.survival.rounds) {
  const accepted = survival[round.initials];
  if (!Array.isArray(accepted) || accepted.length === 0) fail(`Survival key ${round.initials} is not servable`);
  if (!accepted.includes(round.example)) fail(`${round.example} is not accepted for ${round.initials}`);
}

const { rows, cols, target, acceptedExamples } = facts.grid;
const candidates = (row, col) => paths.filter((p) => {
  const clubs = p.clubs.map((club) => (typeof club === "string" ? club : club.name).toUpperCase());
  return clubs.includes(row.toUpperCase()) && clubs.includes(col.toUpperCase());
}).map((p) => p.answerName);
for (const row of rows) {
  for (const col of cols) {
    if (candidates(row, col).length === 0) fail(`VerveGrid cell ${row} × ${col} has no answer`);
  }
}
const targetAnswers = candidates(rows[target.row], cols[target.col]);
for (const example of acceptedExamples) {
  if (!targetAnswers.includes(example)) fail(`${example} does not solve the target VerveGrid cell`);
}

const players = facts.higherLower.players;
if (players.length < 6) fail("Higher/Lower needs at least five calls");
for (let i = 1; i < players.length; i++) {
  if (players[i].value === players[i - 1].value) fail(`Higher/Lower tie at ${players[i].name}`);
}

console.log(`✓ Survival: ${facts.survival.rounds.length} examples accepted by live initials data`);
console.log(`✓ VerveGrid: ${rows.length * cols.length}/9 cells solvable; target has ${targetAnswers.length} answers`);
console.log(`✓ Higher/Lower: ${players.length - 1} non-tie calls; source pinned in facts.json`);
