// One-command CF-FIVE delivery:
//   node weekend/render-five.mjs
//
// Prod fact gate → deterministic sound bed → Remotion render → delivery gate.
// No paid API key is required. Re-run before posting; the fact gate kills the
// asset as soon as its first named player locks.
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { refreshFiveLive } from "./five-live.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(dir, "..");
const today = new Date().toISOString().slice(0, 10);

const run = (label, args) => {
  console.log(`\n── ${label}`);
  const r = spawnSync("node", args, { cwd: root, stdio: "inherit" });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

await refreshFiveLive();
run("render wknd-five", ["weekend.mjs", "wknd-five"]);
run("delivery gate", [path.join("weekend", "verify-reels.mjs"), today, "wknd-five"]);
console.log(`\nrender-five: DONE — out/${today}/wknd-five.mp4 + caption + verified stills.`);
