// FIND HIM — one command: generate (structural gate) → bed → render from its
// own root → caption → delivery gate. Out: out/concepts/test-findhim-eN/.
//   node lab/findhim-render.mjs eN [--seed S]
import path from "node:path";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(dir, "..");
const ed = process.argv[2];
if (!/^e\d+$/.test(ed || "")) throw new Error("usage: node lab/findhim-render.mjs eN [--seed S]");
const outDir = path.join(root, "out", "concepts", `test-findhim-${ed}`);
mkdirSync(outDir, { recursive: true });
const run = (label, args) => {
  console.log(`\n── ${label}`);
  const r = spawnSync("node", args, { cwd: root, stdio: "inherit" });
  if (r.status !== 0) process.exit(r.status ?? 1);
};
run("generate + gate", [path.join("lab", "findhim-generate.mjs"), ed, ...process.argv.slice(3)]);
run("sound bed", [path.join("lab", "findhim-audio.mjs")]);
const facts = JSON.parse(readFileSync(path.join(root, "src", "lab", "findhim", "facts.json"), "utf8"));
writeFileSync(path.join(outDir, "facts.json"), JSON.stringify(facts, null, 1) + "\n");

const serveUrl = await bundle({ entryPoint: path.join(root, "src", "lab", "findhim", "index.ts"), publicDir: path.join(root, "public") });
const composition = await selectComposition({ serveUrl, id: "LabFindHim" });
const out = path.join(outDir, "lab-findhim.mp4");
await renderMedia({ composition, serveUrl, codec: "h264", audioCodec: "aac", crf: 16, outputLocation: out });
rmSync(serveUrl, { recursive: true, force: true }); // /tmp is a small RAM disk

const [a, b, c] = facts.targets;
const caption = [
  `Find ${a}, ${b} and ${c} before the clock runs out. 🔍 Every other name is spelled wrong.`,
  "",
  "How many did you find before the reveal? 0 to 3 in the comments.",
  "",
  "Play the daily football quiz free → verveq.com",
  "",
  "#football #footballquiz #findhim #challenge #soccer",
].join("\n");
writeFileSync(path.join(outDir, "lab-findhim.txt"), caption + "\n");
writeFileSync(path.join(outDir, "youtube-title.txt"), `Find ${a}, ${b} & ${c} in 10 seconds 🔍`.slice(0, 90) + "\n");

const g = spawnSync("node", [path.join("lab", "short-verify.mjs"), out, "15"], { cwd: root, encoding: "utf8" });
process.stdout.write(g.stdout);
writeFileSync(path.join(outDir, "gate.log"), g.stdout);
if (g.status !== 0) process.exit(1);
console.log(`\nfindhim-render: DONE — ${outDir}`);
