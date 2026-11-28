// dev helper: render a few stills of a riddle composition.  node riddle/still.mjs <id> <outPrefix> <frame…>
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";
import path from "node:path";
import { rmSync } from "node:fs";
const [id, out, ...frames] = process.argv.slice(2);
const root = process.cwd();
const serveUrl = await bundle({ entryPoint: path.join(root, "src/riddle/index.ts"), publicDir: path.join(root, "public") });
const composition = await selectComposition({ serveUrl, id, chromiumOptions: { gl: process.env.GL || "angle" } });
for (const f of frames) {
  const t0 = Date.now();
  await renderStill({ composition, serveUrl, frame: Number(f), output: `${out}-${f}.png`, chromiumOptions: { gl: process.env.GL || "angle" }, onBrowserLog: (l) => process.env.LOGS && console.log("[browser]", l.type, l.text.slice(0, 400)) });
  console.log("frame", f, Date.now() - t0, "ms");
}
rmSync(serveUrl, { recursive: true, force: true });
