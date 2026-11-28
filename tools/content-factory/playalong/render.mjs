import path from "node:path";
import { mkdirSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { ensurePlayalongAudio } from "./audio.mjs";
import { captionFor } from "./captions.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const today = new Date().toISOString().slice(0, 10);
const outDir = path.join(root, "out", today, "playalong");
mkdirSync(outDir, { recursive: true });

const assets = [
  { name: "playalong-survival", id: "PlayalongSurvival" },
  { name: "playalong-higher-lower", id: "PlayalongHigherLower" },
  { name: "playalong-grid-cell", id: "PlayalongGridCell" },
];
const requested = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const unknown = requested.filter((name) => !assets.some((a) => a.name === name));
if (unknown.length) throw new Error(`Unknown reel(s): ${unknown.join(", ")}`);
const selected = requested.length ? assets.filter((a) => requested.includes(a.name)) : assets;

const gate = spawnSync("node", [path.join(here, "facts.mjs")], { cwd: root, stdio: "inherit" });
if (gate.status !== 0) process.exit(gate.status ?? 1);
ensurePlayalongAudio();

console.log("Bundling play-along root…");
const serveUrl = await bundle({ entryPoint: path.join(root, "src", "playalong", "index.ts"), publicDir: path.join(root, "public") });

for (const asset of selected) {
  const composition = await selectComposition({ serveUrl, id: asset.id });
  const outputLocation = path.join(outDir, `${asset.name}.mp4`);
  console.log(`\n[${asset.name}] ${(composition.durationInFrames / composition.fps).toFixed(1)}s`);
  let last = -1;
  await renderMedia({
    composition,
    serveUrl,
    codec: "h264",
    concurrency: process.env.PLAYALONG_CONCURRENCY ? Number(process.env.PLAYALONG_CONCURRENCY) : undefined,
    outputLocation,
    onProgress: ({ progress }) => {
      const pct = Math.floor(progress * 10) * 10;
      if (pct > last) { last = pct; process.stdout.write(`${pct}% `); }
    },
  });
  writeFileSync(outputLocation.replace(/\.mp4$/, ".txt"), captionFor(asset.name));
  console.log(`\n  → ${outputLocation}`);
}

if (!process.argv.includes("--no-verify")) {
  const verify = spawnSync("node", [path.join(here, "verify.mjs"), today, ...selected.map((a) => a.name)], { cwd: root, stdio: "inherit" });
  if (verify.status !== 0) process.exit(verify.status ?? 1);
}
