// STOP ON HIM — one command: generate (structural gate) → bed → render from its
// own root → caption → delivery gate. Out: out/concepts/test-stophim-eN/.
//   node lab/stophim-render.mjs eN [--seed S]
import path from "node:path";
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(dir, "..");
const ed = process.argv[2];
if (!/^e\d+$/.test(ed || "")) throw new Error("usage: node lab/stophim-render.mjs eN [--seed S]");
const outDir = path.join(root, "out", "concepts", `test-stophim-${ed}`);
mkdirSync(outDir, { recursive: true });
const run = (label, args) => {
  console.log(`\n── ${label}`);
  const r = spawnSync("node", args, { cwd: root, stdio: "inherit" });
  if (r.status !== 0) process.exit(r.status ?? 1);
};
run("generate + gate", [path.join("lab", "stophim-generate.mjs"), ed, ...process.argv.slice(3)]);
run("sound bed", [path.join("lab", "stophim-audio.mjs")]);
const facts = JSON.parse(readFileSync(path.join(root, "src", "lab", "stophim", "facts.json"), "utf8"));
writeFileSync(path.join(outDir, "facts.json"), JSON.stringify(facts, null, 1) + "\n");

const serveUrl = await bundle({ entryPoint: path.join(root, "src", "lab", "stophim", "index.ts"), publicDir: path.join(root, "public") });
const composition = await selectComposition({ serveUrl, id: "LabStopHim" });
const out = path.join(outDir, "lab-stophim.mp4");
await renderMedia({ composition, serveUrl, codec: "h264", audioCodec: "aac", crf: 16, outputLocation: out });
rmSync(serveUrl, { recursive: true, force: true }); // /tmp is a small RAM disk

// loop remux: Remotion's AAC adds priming silence; re-encode the bed from sample 0, cut to 8.000s
{
  const tmp = out.replace(/\.mp4$/, ".remux.mp4");
  const wav = path.join(root, "public", "promo", "lab-stophim.wav");
  const r = spawnSync("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", "-i", out, "-i", wav, "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-t", "8.000", "-movflags", "+faststart", tmp], { stdio: "inherit" });
  if (r.status !== 0) process.exit(1);
  renameSync(tmp, out);
}
const t = facts.target;
const caption = [
  `Stop it on ${t} 🎯 Pause the second the box lands on him, then screenshot it.`,
  "",
  "Got him first try? Drop your screenshot result in the comments. Tag the mate who never will.",
  "",
  "Play the daily football quiz free → verveq.com",
  "",
  "#football #stopchallenge #screenshotchallenge #pausechallenge #soccer",
].join("\n");
writeFileSync(path.join(outDir, "lab-stophim.txt"), caption + "\n");
writeFileSync(path.join(outDir, "youtube-title.txt"), `Stop it on ${t} 🎯 Only 1% can`.slice(0, 90) + "\n");

const g = spawnSync("node", [path.join("lab", "short-verify.mjs"), out, "8"], { cwd: root, encoding: "utf8" });
process.stdout.write(g.stdout);
writeFileSync(path.join(outDir, "gate.log"), g.stdout);
if (g.status !== 0) process.exit(1);
console.log(`\nstophim-render: DONE — ${outDir}`);
