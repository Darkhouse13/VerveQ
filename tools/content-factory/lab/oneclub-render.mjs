// MISSING LETTERS: ONE CLUB — render.
//
//   node lab/oneclub-facts.mjs --edition eN   # pick + gate the ten names first
//   node lab/oneclub-render.mjs eN            # → out/concepts/test-oneclub-eN/
import path from "node:path";
import { readFileSync } from "node:fs";
import { renderTest } from "./tests-render.mjs";
import { ensureLettersAudio } from "./letters-audio.mjs";

const ed = process.argv[2];
if (!ed) throw new Error("usage: node lab/oneclub-render.mjs eN");
const f = JSON.parse(readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), "..", "src", "lab", "oneclub", "facts.json"), "utf8"));
if (f.edition !== ed) throw new Error(`facts.json holds ${f.edition}, not ${ed} — run lab/oneclub-facts.mjs --edition ${ed} first`);
const TAG = { arsenal: "arsenal", manutd: "manutd", barcelona: "fcbarcelona", realmadrid: "realmadrid", chelsea: "chelsea", juventus: "juventus", liverpool: "liverpool", bayern: "fcbayern", milan: "acmilan", inter: "inter", mancity: "mancity" };
const NAME = { arsenal: "Arsenal", manutd: "Man United", barcelona: "Barcelona", realmadrid: "Real Madrid", chelsea: "Chelsea", juventus: "Juventus", liverpool: "Liverpool", bayern: "Bayern", milan: "AC Milan", inter: "Inter", mancity: "Man City" };
await renderTest({
  test: `oneclub-${ed}`,
  gate: "oneclub-facts.mjs",
  facts: path.join("src", "lab", "oneclub", "facts.json"),
  entry: path.join("src", "lab", "index.ts"),
  id: "LabOneClub",
  slug: "lab-oneclub",
  audio: async () => ensureLettersAudio(true, { facts: "oneclub", wav: "lab-oneclub" }),
  caption: (facts) =>
    [
      `Ten ${NAME[facts.club.key]} players, missing letters. Easy to impossible — the last one hides the initials too.`,
      "",
      "Your score, 0 to 10, in the comments. Which club should we do next?",
      "",
      "Play today's Missing Letters free → verveq.com/letters",
      "",
      `#football #footballquiz #${TAG[facts.club.key] ?? "football"} #guesstheplayer #footballtrivia`,
      "",
    ].join("\n"),
  verify: (out) => ["verify.mjs", ["", "lab-oneclub"], { LAB_VERIFY_OUT: out }],
});
