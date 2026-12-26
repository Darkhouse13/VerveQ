/**
 * Which of the day's five a Forgotten Club player can be: 1 (nearly all our
 * players know him) to 5, and 6 for the least known, who are never dealt.
 *
 *   node scripts/level-forgotten-club.mjs
 *
 * From careerEase.json, the % who name a player in Career Path (our own runs,
 * fame and era). The levels used to go by fame alone: Peter Crouch (22%) came
 * second and Marouane Fellaini (38%) fourth, and after the first question,
 * which everyone gets, six in ten were lost. Run it again after
 * careerEase.json changes. Days already dealt keep their five.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const DATA = join(process.cwd(), "convex/data");
const read = (f) => JSON.parse(readFileSync(join(DATA, f), "utf8"));

export const PER_LEVEL = 40;

/** Not in Career Path: placed by hand beside players of the same fame and era. */
const BY_HAND = {
  lineker: 30, cucurella: 45, gascoigne: 22, lingard: 45, arnautovic: 30, krkic: 25,
  wood: 20, begovic: 15, poyet: 12, jelavic: 12, belozoglu: 12, savage: 8,
};

const plain = (s) => s.replaceAll("ı", "i").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

/** Question id → ease, 0 to 100. */
export function eases(questions) {
  const ease = read("careerEase.json");
  const byName = new Map(read("football_career_paths.json").map((p) => [plain(p.answerName), ease[p.id]]));
  const byLast = new Map();
  for (const [name, e] of byName) {
    const last = name.split(" ").at(-1);
    byLast.set(last, byLast.has(last) ? undefined : e);
  }
  return new Map(
    questions.map((q) => {
      const e =
        BY_HAND[q.id] ??
        byName.get(plain(`${q.first} ${q.last}`)) ??
        byName.get(plain(`${q.last} ${q.first}`)) ??
        (q.last === "Nazário" ? byName.get("ronaldo") : undefined) ??
        byLast.get(plain(q.last).split(" ").at(-1));
      return [q.id, e];
    }),
  );
}

export function levels(questions) {
  const ease = eases(questions);
  const unknown = questions.filter((q) => ease.get(q.id) === undefined).map((q) => q.id);
  if (unknown.length) throw new Error(`No ease for ${unknown.join(", ")}: add them to BY_HAND`);
  const order = [...questions].sort((a, b) => ease.get(b.id) - ease.get(a.id) || (a.id < b.id ? -1 : 1));
  return new Map(order.map((q, i) => [q.id, Math.min(6, Math.floor(i / PER_LEVEL) + 1)]));
}

if (process.argv[1]?.endsWith("level-forgotten-club.mjs")) {
  const file = join(DATA, "forgottenClub.json");
  let text = readFileSync(file, "utf8");
  const { questions } = JSON.parse(text);
  const ease = eases(questions);
  const level = levels(questions);
  for (const q of questions) {
    const at = text.indexOf(`"level"`, text.indexOf(`"id":"${q.id}"`) >= 0 ? text.indexOf(`"id":"${q.id}"`) : text.indexOf(`"id": "${q.id}"`));
    text = text.slice(0, at) + text.slice(at).replace(/^"level":(\s*)\d+/, `"level":$1${level.get(q.id)}`);
  }
  writeFileSync(file, text);
  const back = JSON.parse(text).questions;
  if (back.some((q) => q.level !== level.get(q.id))) throw new Error("A level did not land");
  for (let l = 1; l <= 6; l++) {
    const at = back.filter((q) => q.level === l).sort((a, b) => ease.get(b.id) - ease.get(a.id));
    console.log(l, at.length, `${ease.get(at[0].id)}..${ease.get(at.at(-1).id)}`, at.map((q) => q.last).join(", "));
  }
}
