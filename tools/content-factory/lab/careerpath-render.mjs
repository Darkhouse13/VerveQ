// CAREER PATH — concept test render.
//
//   node lab/careerpath-facts.mjs --edition eN   # pick + gate the six careers first
//   node lab/careerpath-render.mjs eN            # → out/concepts/test-careerpath-eN/
import path from "node:path";
import { appendFileSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { renderTest } from "./tests-render.mjs";
import { ensureCareerPathAudio } from "./careerpath-audio.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const ed = process.argv[2];
if (!ed) throw new Error("usage: node lab/careerpath-render.mjs eN");
const factsPath = path.join("src", "lab", "careerpath", "facts.json");
const F = JSON.parse(readFileSync(path.join(root, factsPath), "utf8"));
if (F.edition !== ed) throw new Error(`facts.json holds ${F.edition}, not ${ed} — run lab/careerpath-facts.mjs --edition ${ed}`);
const test = `careerpath-${ed}`;
await renderTest({
  test,
  gate: "careerpath-facts.mjs",
  facts: factsPath,
  entry: path.join("src", "lab", "index.ts"),
  id: "LabCareerPath",
  slug: "lab-careerpath",
  audio: async () => ensureCareerPathAudio(true),
  caption: () =>
    [
      "Name the player from his career. Six rounds, easy to impossible — loans included.",
      "",
      "Your score, 0 to 6, in the comments. No Googling.",
      "",
      "Play Career Path free → verveq.com/career-path",
      "",
      "#football #footballquiz #careerpath #guesstheplayer #premierleague",
      "",
    ].join("\n"),
  verify: (out) => ["careerpath-verify.mjs", [], { LAB_VERIFY_OUT: out }],
});
// keep the build-time gate evidence (per-spell sources) next to the re-assert
appendFileSync(path.join(root, "out", "concepts", `test-${test}`, "gate.log"), `\n# edition build evidence (facts.json gateLog)\n${F.gateLog.join("\n")}\n`);
