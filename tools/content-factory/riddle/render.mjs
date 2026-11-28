// RIDDLE lane renderer — one command, everything local:
//   node riddle/render.mjs [slug…]
// fact gate → voice present (FAL_KEY only needed for new lines: riddle/vo.mjs) → sound mix → Remotion render (own
// root src/riddle/index.ts, three.js on the GPU via ANGLE) → loudness to −14 LUFS → caption → delivery gate.
// Out to out/<date>/riddle/.
import path from "node:path";
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { STORIES as EDITIONS } from "./stories.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(dir, "..");
const today = new Date().toISOString().slice(0, 10);
const outDir = path.join(root, "out", today, "riddle");
mkdirSync(outDir, { recursive: true });

const want = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const list = EDITIONS.filter((e) => !want.length || want.includes(e.slug));
const compId = (slug) => "Story" + slug.replace("riddle-", "").replace(/^./, (c) => c.toUpperCase());

const run = (label, args) => {
  console.log(`\n── ${label}`);
  const r = spawnSync("node", args, { cwd: root, stdio: "inherit" });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

run("fact gate", [path.join("riddle", "stories.mjs")]);
run("voice (cached take unless the script changed)", [path.join("riddle", "story-vo.mjs"), ...list.map((e) => e.slug)]);
run("patches + sound bed", [path.join("riddle", "story-assets.mjs"), ...list.map((e) => e.slug)]);

export const caption = (e) =>
  [
    e.hookText,
    "",
    "When did you know who it was? Tell us in the comments — no spoilers for the late ones.",
    "",
    "Play today's Who's Older free → verveq.com/older",
    "",
    "#football #footballstory #whoami #footballhistory #guesstheplayer", // never the player's name: it would spoil the story
    "",
  ].join("\n");

console.log("\nBundling riddle root…");
const serveUrl = await bundle({ entryPoint: path.join(root, "src", "riddle", "index.ts"), publicDir: path.join(root, "public") });
const chromiumOptions = { gl: "angle" };
for (const e of list) {
  const out = path.join(outDir, `${e.slug}.mp4`);
  const raw = out.replace(/\.mp4$/, ".raw.mp4");
  const composition = await selectComposition({ serveUrl, id: compId(e.slug), chromiumOptions });
  console.log(`\n[${e.slug}] ${composition.durationInFrames}f (${(composition.durationInFrames / composition.fps).toFixed(1)}s)…`);
  let last = -1;
  const t0 = Date.now();
  await renderMedia({
    composition,
    serveUrl,
    codec: "h264",
    audioCodec: "aac",
    crf: 17,
    chromiumOptions,
    concurrency: process.env.RIDDLE_CONCURRENCY ? Number(process.env.RIDDLE_CONCURRENCY) : 3,
    timeoutInMilliseconds: 120000,
    outputLocation: raw,
    onProgress: ({ progress }) => {
      const pct = Math.floor(progress * 20) * 5;
      if (pct > last) {
        last = pct;
        process.stdout.write(pct + "% ");
      }
    },
  });
  console.log(`\n  rendered in ${((Date.now() - t0) / 60000).toFixed(1)} min`);
  // loudness: −14 LUFS integrated, −1.5 dBTP, video stream copied untouched
  // two-pass loudnorm: measure, then normalise with the measured values (single-pass drifts ±1 LU)
  const meas = spawnSync("ffmpeg", ["-hide_banner", "-i", raw, "-af", "loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json", "-f", "null", "-"], { encoding: "utf8" }).stderr;
  const m = JSON.parse(meas.slice(meas.lastIndexOf("{"), meas.lastIndexOf("}") + 1));
  const ln = `loudnorm=I=-14:TP=-1.5:LRA=11:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`;
  execFileSync("ffmpeg", ["-y", "-v", "error", "-i", raw, "-c:v", "copy", "-af", ln, "-c:a", "aac", "-b:a", "192k", "-ar", "48000", out]);
  rmSync(raw);
  writeFileSync(out.replace(/\.mp4$/, ".txt"), caption(e));
  console.log(`  → ${out} (+ caption .txt)`);
}
rmSync(serveUrl, { recursive: true, force: true }); // the bundle copies public/ into the /tmp RAM disk
if (!process.argv.includes("--no-verify")) run("delivery gate", [path.join("riddle", "story-verify.mjs"), today, ...list.map((e) => e.slug)]);
console.log(`\nriddle/render: DONE — ${outDir}`);
