// STORY lane renderer — one command, everything local:
//   node story/render.mjs                 # every story edition
//   node story/render.mjs story-zlatan    # one
//
// fact gate (--check, offline re-assert) → VO coverage (a keyless clone
// renders MUTE behind a warning — never post a mute proof) → sound bed →
// Remotion render (its own root, src/story/index.ts) → caption → delivery
// gate (story/verify.mjs). Out to out/<date>/story/.
import path from "node:path";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { ensureStoryZlatanAudio } from "./audio.mjs";
import { buildStoryCaption } from "./captions.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(dir, "..");
const today = new Date().toISOString().slice(0, 10);
const outDir = path.join(root, "out", today, "story");
mkdirSync(outDir, { recursive: true });

const ASSETS = [{ name: "story-zlatan", id: "StoryZlatan", facts: "zlatan-facts.mjs", factsArgs: ["--check"], vo: path.join("src", "story", "zlatan", "vo.json"), audio: ensureStoryZlatanAudio }];

const want = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const skipVerify = process.argv.includes("--no-verify");
const allowMute = process.argv.includes("--allow-mute");
const unknown = want.filter((w) => !ASSETS.some((p) => p.name === w));
if (unknown.length > 0) {
  console.error(`Unknown asset(s) ${unknown.join(", ")}. One of: ${ASSETS.map((p) => p.name).join(", ")}`);
  process.exit(1);
}
const list = want.length > 0 ? ASSETS.filter((p) => want.includes(p.name)) : ASSETS;

const run = (label, args) => {
  console.log(`\n── ${label}`);
  const r = spawnSync("node", args, { cwd: root, stdio: "inherit" });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

for (const p of list) run(`fact gate · ${p.name}`, [path.join("story", p.facts), ...(p.factsArgs ?? [])]);
for (const p of list) {
  const vo = JSON.parse(readFileSync(path.join(root, p.vo), "utf8"));
  if (!(vo.lines?.length > 0)) {
    if (!allowMute) {
      console.error(`\n${p.name}: NO VOICE in ${p.vo}. Run \`FAL_KEY=… node story/vo.mjs\` first, or pass --allow-mute for a silent PROOF (never post a proof).`);
      process.exit(1);
    }
    console.warn(`\n⚠ ${p.name}: rendering MUTE (proof only — the pacing is the voice).`);
  }
}
for (const p of list) p.audio();

console.log("\nBundling story root…");
const serveUrl = await bundle({ entryPoint: path.join(root, "src", "story", "index.ts"), publicDir: path.join(root, "public") });

for (const p of list) {
  const out = path.join(outDir, `${p.name}.mp4`);
  const composition = await selectComposition({ serveUrl, id: p.id });
  console.log(`\n[${p.name}] ${composition.durationInFrames}f (${(composition.durationInFrames / composition.fps).toFixed(1)}s)…`);
  let last = -1;
  await renderMedia({
    composition,
    serveUrl,
    codec: "h264",
    concurrency: process.env.STORY_CONCURRENCY ? Number(process.env.STORY_CONCURRENCY) : undefined,
    outputLocation: out,
    onProgress: ({ progress }) => {
      const pct = Math.floor(progress * 20) * 5;
      if (pct > last) {
        last = pct;
        process.stdout.write(pct + "% ");
      }
    },
  });
  writeFileSync(out.replace(/\.mp4$/, ".txt"), buildStoryCaption(p.name));
  console.log(`\n  → ${out} (+ caption .txt)`);
}

if (!skipVerify) run("delivery gate", [path.join("story", "verify.mjs"), today, ...list.map((p) => p.name)]);
console.log(`\nstory/render: DONE — ${outDir}`);
