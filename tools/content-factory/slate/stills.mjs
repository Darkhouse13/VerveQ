// SLATE dev helper — bundle once, render a handful of frames as PNGs for the
// eyeball pass before a full render:
//   node slate/stills.mjs <outDir> SlateDerby:0,280,470 SlateGridFull:0,100
import path from "node:path";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(dir, "..");
const [outDir, ...specs] = process.argv.slice(2);
if (!outDir || specs.length === 0) throw new Error("usage: node slate/stills.mjs <outDir> <CompId>:<f1,f2,…> …");
mkdirSync(outDir, { recursive: true });
const serveUrl = await bundle({ entryPoint: path.join(root, "src", "slate", "index.ts"), publicDir: path.join(root, "public") });
for (const spec of specs) {
  const [id, frames] = spec.split(":");
  const composition = await selectComposition({ serveUrl, id });
  for (const f of frames.split(",").map(Number)) {
    const output = path.join(outDir, `${id}-${String(f).padStart(4, "0")}.png`);
    await renderStill({ composition, serveUrl, frame: f, output, imageFormat: "png" });
    console.log(`  → ${output}`);
  }
}
