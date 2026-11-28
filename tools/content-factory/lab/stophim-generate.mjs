// STOP ON HIM — edition generator. 3×3 board of star names; a highlight jumps
// cell to cell every 4 frames along a seeded path (never the same cell twice
// in a row) for an 8.0s loop; it lands on the target exactly 3 times, each
// for ONE hop (4 frames). Structural gate only: the target sits on the board
// once, the hop count is exact, the path wraps cleanly (last hop ≠ first).
//   node lab/stophim-generate.mjs eN [--seed S] → src/lab/stophim/facts.json + lab/editions/stophim-eN.json
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const dir = path.dirname(fileURLToPath(import.meta.url));
const ed = process.argv[2];
if (!/^e\d+$/.test(ed || "")) throw new Error("usage: node lab/stophim-generate.mjs eN [--seed S]");
const n = Number(ed.slice(1));
const si = process.argv.indexOf("--seed");
let seed = si > 0 ? Number(process.argv[si + 1]) : 104729 * n + 7;
const rand = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const BOARDS = [
  { target: "MESSI", others: ["RONALDO", "NEYMAR", "MBAPPE", "HAALAND", "YAMAL", "KANE", "SALAH", "VINICIUS"] },
  { target: "RONALDO", others: ["MESSI", "BECKHAM", "ROONEY", "KAKA", "HENRY", "ZIDANE", "PIRLO", "BENZEMA"] },
  { target: "YAMAL", others: ["PEDRI", "GAVI", "RAPHINHA", "LEWANDOWSKI", "OLMO", "DE JONG", "ARAUJO", "BALDE"] },
  { target: "HAALAND", others: ["FODEN", "RODRI", "DOKU", "GVARDIOL", "BERNARDO", "DIAS", "EDERSON", "MARMOUSH"] },
  { target: "ZIDANE", others: ["RONALDINHO", "KAKA", "FIGO", "HENRY", "PIRLO", "MALDINI", "TOTTI", "BECKHAM"] },
  { target: "MBAPPE", others: ["VINICIUS", "BELLINGHAM", "VALVERDE", "MODRIC", "RODRYGO", "TCHOUAMENI", "COURTOIS", "GULER"] },
];
const b = BOARDS[(n - 1) % BOARDS.length];
const cells = [b.target, ...b.others].sort(() => rand() - 0.5);
const T = cells.indexOf(b.target);
const HOP = 4, TOTAL = 240, HOPS = TOTAL / HOP; // 60 hops
const HITS = [9, 31, 52]; // hop indices on the target, spread through the loop
for (let attempt = 0; attempt < 5000; attempt++) {
  const hops = [];
  let ok = true;
  for (let h = 0; h < HOPS; h++) {
    if (HITS.includes(h)) { if (hops[h - 1] === T) { ok = false; break; } hops.push(T); continue; }
    const opts = [...Array(9).keys()].filter((c) => c !== T && c !== hops[h - 1] && !(h === HOPS - 1 && c === hops[0]));
    hops.push(opts[Math.floor(rand() * opts.length)]);
  }
  if (!ok || hops[HOPS - 1] === hops[0] || hops[3] === hops[0]) continue;
  if (hops.filter((c) => c === T).length !== HITS.length) continue;
  const facts = { _doc: `STOP ON HIM ${ed} — lab/stophim-generate.mjs`, edition: ed, target: b.target, cells, path: hops, hop: HOP, total: TOTAL };
  mkdirSync(path_dir(), { recursive: true });
  writeFileSync(path.join(dir, "editions", `stophim-${ed}.json`), JSON.stringify(facts, null, 1) + "\n");
  writeFileSync(path.join(dir, "..", "src", "lab", "stophim", "facts.json"), JSON.stringify(facts, null, 1) + "\n");
  console.log(`stophim-generate: ${ed} target ${b.target} board ${cells.join(", ")} — ${HITS.length} hits of ${HOPS} hops`);
  process.exit(0);
}
function path_dir() { return path.join(dir, "..", "src", "lab", "stophim"); }
throw new Error("stophim-generate: no path");
