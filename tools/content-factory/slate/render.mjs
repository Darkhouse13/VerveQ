// SLATE lane renderer — one command, everything local:
//   node slate/render.mjs                        # all three reels
//   node slate/render.mjs slate-derby            # a subset
//   node slate/render.mjs --no-verify            # skip the delivery gate
//
// fact gates (each re-pulls prod and THROWS on drift) → sound beds → Remotion
// render (its own root, src/slate/index.ts) → caption → delivery gate
// (slate/verify.mjs). Out to out/<date>/slate/.
import path from "node:path";
import { mkdirSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(dir, "..");
const today = new Date().toISOString().slice(0, 10);
const outDir = path.join(root, "out", today, "slate");
mkdirSync(outDir, { recursive: true });

const ASSETS = [
  { name: "slate-grid", id: "SlateGridFull", facts: "grid-facts.mjs", audio: "ensureSlateGridAudio" },
  { name: "slate-derby", id: "SlateDerby", facts: "derby-facts.mjs", audio: "ensureSlateDerbyAudio" },
  { name: "slate-price", id: "SlatePriceCheck", facts: "price-facts.mjs", audio: "ensureSlatePriceAudio" },
];

const want = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const skipVerify = process.argv.includes("--no-verify");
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

for (const p of list) run(`fact gate · ${p.name}`, [path.join("slate", p.facts)]);
// beds are timed off facts.json + grid.json — import after the gates wrote them
const audio = await import("./audio.mjs");
for (const p of list) audio[p.audio]();
const { buildSlateCaption } = await import("./captions.mjs");

console.log("\nBundling slate root…");
const serveUrl = await bundle({ entryPoint: path.join(root, "src", "slate", "index.ts"), publicDir: path.join(root, "public") });

for (const p of list) {
  const out = path.join(outDir, `${p.name}.mp4`);
  const composition = await selectComposition({ serveUrl, id: p.id });
  console.log(`\n[${p.name}] ${composition.durationInFrames}f (${(composition.durationInFrames / composition.fps).toFixed(1)}s)…`);
  let last = -1;
  await renderMedia({
    composition,
    serveUrl,
    codec: "h264",
    concurrency: process.env.SLATE_CONCURRENCY ? Number(process.env.SLATE_CONCURRENCY) : undefined,
    outputLocation: out,
    onProgress: ({ progress }) => {
      const pct = Math.floor(progress * 20) * 5;
      if (pct > last) {
        last = pct;
        process.stdout.write(pct + "% ");
      }
    },
  });
  writeFileSync(out.replace(/\.mp4$/, ".txt"), buildSlateCaption(p.name));
  console.log(`\n  → ${out} (+ caption .txt)`);
}

if (!skipVerify) run("delivery gate", [path.join("slate", "verify.mjs"), today, ...list.map((p) => p.name)]);
console.log(`\nslate/render: DONE — ${outDir}`);
