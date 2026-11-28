// DID HE PLAY THERE? — render.
//
//   node lab/didhe-facts.mjs --edition eN   # pick + gate the ten cards first
//   node lab/didhe-render.mjs eN            # → out/concepts/test-didhe-eN/
import path from "node:path";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { renderTest } from "./tests-render.mjs";
import { ensureDidHeAudio } from "./didhe-audio.mjs";

const ed = process.argv[2];
if (!ed) throw new Error("usage: node lab/didhe-render.mjs eN");
const f = JSON.parse(readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src", "lab", "didhe", "facts.json"), "utf8"));
if (f.edition !== ed) throw new Error(`facts.json holds ${f.edition}, not ${ed} — run lab/didhe-facts.mjs --edition ${ed} first`);
await renderTest({
  test: `didhe-${ed}`,
  gate: "didhe-facts.mjs",
  facts: path.join("src", "lab", "didhe", "facts.json"),
  entry: path.join("src", "lab", "index.ts"),
  id: "LabDidHe",
  slug: "lab-didhe",
  audio: async () => ensureDidHeAudio(),
  caption: () =>
    [
      "Did he play there? Ten players, ten clubs, yes or no. Easy to impossible — the last one is a spell everyone forgets.",
      "",
      "Your score, 0 to 10, in the comments. No Googling.",
      "",
      "Name the player from his career, free → verveq.com/career-path",
      "",
      "#football #footballquiz #footballtrivia #transfers #premierleague",
      "",
    ].join("\n"),
  verify: (out) => ["verify.mjs", ["", "lab-didhe"], { LAB_VERIFY_OUT: out }],
});
