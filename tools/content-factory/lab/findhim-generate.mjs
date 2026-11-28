// FIND HIM — edition generator. A 7×11 grid of near-miss spellings of three
// star names; each real spelling hides exactly once. No facts to gate beyond
// the spellings themselves (fixed below, ASCII, the way English-language
// football media prints them), so the gate is structural:
//   - each target appears exactly once, verbatim
//   - no decoy equals any target
//   - every decoy is a one-edit mutation of one target (so it LOOKS right)
//
//   node lab/findhim-generate.mjs eN [--seed S]
//     → lab/editions/findhim-eN.json + src/lab/findhim/facts.json
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const ED_DIR = path.join(dir, "editions");
const OUT = path.join(dir, "..", "src", "lab", "findhim", "facts.json");
const edition = process.argv[2];
if (!/^e\d+$/.test(edition || "")) throw new Error("usage: node lab/findhim-generate.mjs eN [--seed S]");
const si = process.argv.indexOf("--seed");
const n = Number(edition.slice(1));
let seed = si > 0 ? Number(process.argv[si + 1]) : 7919 * n + 13;

// one trio per edition, cycling; a theme line rides above the grid
const TRIOS = [
  { names: ["MESSI", "RONALDO", "YAMAL"], theme: "THE GOATS + THE HEIR" },
  { names: ["HAALAND", "MBAPPE", "NEYMAR"], theme: "THE STRIKERS" },
  { names: ["ZIDANE", "HENRY", "PIRLO"], theme: "THE LEGENDS" },
  { names: ["SALAH", "PALMER", "SAKA"], theme: "PREMIER LEAGUE" },
  { names: ["MODRIC", "KANTE", "PEDRI"], theme: "THE MIDFIELD" },
  { names: ["BECKHAM", "ROONEY", "GERRARD"], theme: "ENGLAND ICONS" },
  { names: ["BENZEMA", "SUAREZ", "RODRI"], theme: "BALLON D'OR CLUB" },
  { names: ["WIRTZ", "OLISE", "MUSIALA"], theme: "THE NEW GENERATION" },
  { names: ["INIESTA", "XAVI", "PUYOL"], theme: "THAT BARCA" },
  { names: ["KAKA", "ROMARIO", "RIVALDO"], theme: "BRAZIL MAGIC" },
];
const trio = TRIOS[(n - 1) % TRIOS.length];
const COLS = 7;
const ROWS = 11;

// mulberry32 (the float LCG in older generators loses precision)
const rand = () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = (a) => a[Math.floor(rand() * a.length)];

// letters a tired eye swaps for each other — letters only, no digits
const LOOK = { O: "QDC", Q: "O", I: "LJT", L: "I", E: "FB", F: "E", M: "NW", N: "MH", R: "PBK", P: "RB", B: "RP", C: "GO", G: "CO", U: "VO", V: "UY", D: "OB", H: "N", K: "XR", T: "IY", Y: "VT", W: "MV", A: "R", S: "Z", Z: "S", X: "K", J: "I" };
const mutate = (s) => {
  for (;;) {
    const op = rand();
    let out = s;
    if (op < 0.4) {
      // swap two neighbours, never the first letter (the eye anchors on it)
      const i = 1 + Math.floor(rand() * (s.length - 2));
      if (s[i] === s[i + 1]) continue;
      out = s.slice(0, i) + s[i + 1] + s[i] + s.slice(i + 2);
    } else if (op < 0.75) {
      const i = 1 + Math.floor(rand() * (s.length - 1));
      const alt = LOOK[s[i]];
      if (!alt) continue;
      out = s.slice(0, i) + pick([...alt]) + s.slice(i + 1);
    } else if (op < 0.88) {
      const i = 1 + Math.floor(rand() * (s.length - 1));
      out = s.slice(0, i) + s[i] + s.slice(i);
    } else {
      if (s.length < 5) continue;
      const i = 1 + Math.floor(rand() * (s.length - 1));
      out = s.slice(0, i) + s.slice(i + 1);
    }
    if (out !== s) return out;
  }
};

const targets = trio.names;
const cells = [];
const total = COLS * ROWS;
// targets: one per band of rows so they never cluster, never on the outer ring's corners
const bands = [[1, 3], [4, 6], [7, 9]].sort(() => rand() - 0.5);
const spots = new Map();
targets.forEach((t, k) => {
  const [r0, r1] = bands[k];
  const r = r0 + Math.floor(rand() * (r1 - r0 + 1));
  const c = Math.floor(rand() * COLS);
  spots.set(r * COLS + c, t);
});
for (let i = 0; i < total; i++) {
  if (spots.has(i)) {
    cells.push({ text: spots.get(i), target: true });
    continue;
  }
  // the decoy's base: weighted toward the row's neighbours so the grid reads mixed
  for (;;) {
    const base = targets[Math.floor(rand() * targets.length)];
    const d = mutate(base);
    if (targets.includes(d)) continue;
    if (d.length > 10) continue;
    cells.push({ text: d, target: false, base });
    break;
  }
}

// structural gate
for (const t of targets) {
  const hits = cells.filter((c) => c.text === t).length;
  if (hits !== 1) throw new Error(`findhim gate: ${t} appears ${hits}× (need exactly 1)`);
}
if (cells.length !== total) throw new Error("findhim gate: grid size");

const ed = { _doc: `FIND HIM edition ${edition} — lab/findhim-generate.mjs seed ${seed}`, edition, theme: trio.theme, targets, cols: COLS, rows: ROWS, cells: cells.map((c) => c.text) };
mkdirSync(ED_DIR, { recursive: true });
writeFileSync(path.join(ED_DIR, `findhim-${edition}.json`), JSON.stringify(ed, null, 1) + "\n");
mkdirSync(path.dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(ed, null, 1) + "\n");
for (let r = 0; r < ROWS; r++) console.log(cells.slice(r * COLS, r * COLS + COLS).map((c) => (c.target ? `[${c.text}]` : c.text).padEnd(12)).join(""));
console.log(`findhim-generate: ${edition} (${targets.join(", ")}) gated → ${OUT}`);
