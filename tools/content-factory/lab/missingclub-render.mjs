// MISSING CLUB — concept test render.
//
//   node lab/missingclub-facts.mjs --edition eN   # pick + gate the seven careers first
//   node lab/missingclub-render.mjs [eN]          # → out/concepts/test-missingclub[-eN]/
import path from "node:path";
import { renderTest } from "./tests-render.mjs";
import { ensureMissingClubAudio } from "./missingclub-audio.mjs";

const ed = process.argv[2];
await renderTest({
  test: ed && ed !== "e1" ? `missingclub-${ed}` : "missingclub",
  gate: "missingclub-facts.mjs",
  facts: path.join("src", "lab", "missingclub", "facts.json"),
  entry: path.join("src", "lab", "index.ts"),
  id: "LabMissingClub",
  slug: "lab-missingclub",
  audio: async () => ensureMissingClubAudio(true),
  caption: (f) =>
    [
      `Name the missing club. ${f.rounds.length} careers, every loan included — the last one hides a loan most fans forgot.`,
      "",
      `Your score, 0 to ${f.rounds.length}, in the comments. No Googling.`,
      "",
      "Play today's Who's Older free → verveq.com/older",
      "",
      "#football #footballquiz #footballtrivia #careerpath #premierleague",
      "",
    ].join("\n"),
  verify: (out) => ["verify.mjs", ["", "lab-missingclub"], { LAB_VERIFY_OUT: out }],
});
