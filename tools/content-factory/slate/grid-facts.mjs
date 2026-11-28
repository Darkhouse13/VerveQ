// SLATE · FULL GRID fact gate — the board is a REAL prod VerveGrid board
// (verveGridBoards row, pulled 2026-09-06 via `npx convex data verveGridBoards
// --prod`, snapshotted in slate/grid-board.json), and every answer shown is
// verified two ways before a frame renders:
//
//   1. membership — the pick's externalId is in that cell's validPlayerIds,
//      exactly the test the product runs on lock-in (verveGrid.submitGuess:
//      `cell.validPlayerIds.includes(playerExternalId)`);
//   2. identity — prod's own PUBLIC search (verveGrid:searchPlayers, the
//      unauthenticated roster form) resolves the shown surname to that same
//      externalId, and hands back the display name the product would print.
//
// Rarity tiers + points are computed with the product's thresholds
// (verveGrid.getCellRarity: ≤3 rare 3p · ≤10 uncommon 2p · else common 1p).
// No repeats (the product refuses a reused player). The composition imports
// only the generated facts.json — nothing on screen is typed by hand.
//
//   node slate/grid-facts.mjs            # verify + write src/slate/grid/facts.json
//   node slate/grid-facts.mjs --board    # + re-pull the board row from prod and diff it
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(dir, "..");
const APP = path.join(ROOT, "..", "..", "app");
const PROD = "https://different-lynx-153.convex.cloud/api/query";
const BOARD = JSON.parse(readFileSync(path.join(dir, "grid-board.json"), "utf8"));
const OUT = path.join(ROOT, "src", "slate", "grid", "facts.json");

// the product's rarity law, verbatim thresholds (app/convex/verveGrid.ts getCellRarity)
const rarity = (n) => (n <= 3 ? { tier: "RARE", points: 3 } : n <= 10 ? { tier: "UNCOMMON", points: 2 } : { tier: "COMMON", points: 1 });

// play order is editorial: snake through the board and keep the one RARE
// cell (Chelsea × Bayern, 3 valid answers) for last. `q` is the search text
// the gate sends to prod — the surname a viewer would type.
const CAST = [
  { row: 0, col: 1, id: "fb_player_17", q: "Pulisic", show: "PULIŠIĆ", first: "CHRISTIAN" },
  { row: 0, col: 2, id: "fb_player_629", q: "De Bruyne", show: "DE BRUYNE", first: "KEVIN" },
  { row: 1, col: 2, id: "fb_player_274", q: "Cavani", show: "CAVANI", first: "EDINSON" },
  { row: 1, col: 1, id: "fb_player_18", q: "Sancho", show: "SANCHO", first: "JADON" },
  { row: 1, col: 0, id: "fb_player_50914", q: "Schweinsteiger", show: "SCHWEINSTEIGER", first: "BASTIAN" },
  { row: 2, col: 0, id: "fb_player_752", q: "Kroos", show: "KROOS", first: "TONI" },
  { row: 2, col: 1, id: "fb_player_129718", q: "Bellingham", show: "BELLINGHAM", first: "JUDE" },
  { row: 2, col: 2, id: "fb_player_2297", q: "Higuain", show: "HIGUAÍN", first: "GONZALO" },
  { row: 0, col: 0, id: "fb_player_516", q: "Robben", show: "ROBBEN", first: "ARJEN" },
];

const fail = (m) => {
  throw new Error(`grid-facts: ${m}`);
};

const search = async (q) => {
  const res = await fetch(PROD, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path: "verveGrid:searchPlayers", args: { queryText: q, sport: "football" }, format: "json" }) });
  if (!res.ok) fail(`prod searchPlayers ${res.status}`);
  const body = await res.json();
  if (body.status !== "success") fail(`prod searchPlayers: ${JSON.stringify(body).slice(0, 200)}`);
  return body.value;
};

if (process.argv.includes("--board")) {
  console.log("  re-pulling verveGridBoards from prod…");
  const r = spawnSync("npx", ["convex", "data", "verveGridBoards", "--prod", "--limit", "1000", "--format", "jsonl"], { cwd: APP, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) fail(`convex data failed: ${(r.stderr ?? "").slice(0, 300)}`);
  const live = r.stdout.trim().split("\n").map((l) => JSON.parse(l)).find((b) => b.externalId === BOARD.externalId);
  if (!live) fail(`board ${BOARD.externalId} no longer on prod`);
  const norm = (b) => JSON.stringify({ rows: b.rows, cols: b.cols, difficulty: b.difficulty, cells: b.cells.map((c) => ({ r: c.rowIdx, c: c.colIdx, ids: [...c.validPlayerIds].sort() })) });
  if (norm(live) !== norm(BOARD)) fail("board row drifted on prod — re-snapshot slate/grid-board.json and re-cast");
  console.log("  ✓ board row byte-identical to the snapshot");
}

if (BOARD.cells.length !== 9) fail("board is not 3×3");
if (BOARD.sport !== "football") fail("not a football board");
const cellAt = (r, c) => BOARD.cells.find((x) => x.rowIdx === r && x.colIdx === c) ?? fail(`no cell ${r},${c}`);
const seenCells = new Set();
const seenIds = new Set();
const picks = [];
for (const [i, p] of CAST.entries()) {
  const key = `${p.row},${p.col}`;
  if (seenCells.has(key)) fail(`cell ${key} played twice`);
  seenCells.add(key);
  if (seenIds.has(p.id)) fail(`${p.id} reused — the product refuses a repeat`);
  seenIds.add(p.id);
  const cell = cellAt(p.row, p.col);
  if (!cell.validPlayerIds.includes(p.id)) fail(`${p.show} (${p.id}) is NOT a valid answer for ${BOARD.rows[p.row].label} × ${BOARD.cols[p.col].label}`);
  const hits = await search(p.q);
  const hit = hits.find((h) => h.externalId === p.id);
  if (!hit) fail(`prod search "${p.q}" does not return ${p.id} (got ${hits.map((h) => `${h.name}=${h.externalId}`).join(", ")})`);
  const { tier, points } = rarity(cell.validPlayerIds.length);
  picks.push({ order: i + 1, row: p.row, col: p.col, id: p.id, productName: hit.name, show: p.show, first: p.first, valid: cell.validPlayerIds.length, tier, points });
  console.log(`  ✓ ${String(i + 1).padStart(2)} ${BOARD.rows[p.row].label} × ${BOARD.cols[p.col].label} → ${hit.name} (${p.id}) · ${tier} ${points}p · ${cell.validPlayerIds.length} valid`);
}
if (seenCells.size !== 9) fail(`${seenCells.size}/9 cells played`);
const totalPoints = picks.reduce((a, p) => a + p.points, 0);
const maxPoints = BOARD.cells.reduce((a, c) => a + rarity(c.validPlayerIds.length).points, 0);
if (totalPoints !== maxPoints) fail(`points ${totalPoints} ≠ board max ${maxPoints}`);

const SHORT = { "Manchester United": "MAN UNITED", "Bayern München": "BAYERN", "Borussia Dortmund": "DORTMUND", "Real Madrid": "REAL MADRID", Chelsea: "CHELSEA", Napoli: "NAPOLI" };
const label = (a) => SHORT[a.label] ?? fail(`no short label for ${a.label}`);
const facts = {
  _source: `prod verveGridBoards row ${BOARD.externalId} (${BOARD.difficulty}, ${BOARD.templateId}); answers verified by prod verveGrid:searchPlayers at ${new Date().toISOString()}`,
  boardId: BOARD.externalId,
  difficulty: BOARD.difficulty.toUpperCase(),
  rows: BOARD.rows.map(label),
  cols: BOARD.cols.map(label),
  cells: BOARD.cells.map((c) => ({ row: c.rowIdx, col: c.colIdx, valid: c.validPlayerIds.length, ...rarity(c.validPlayerIds.length) })),
  picks,
  totalPoints,
  guesses: 9,
};
writeFileSync(OUT, JSON.stringify(facts, null, 1) + "\n");
console.log(`  ✓ 9/9 cells, ${totalPoints} pts (board max ${maxPoints}) → ${path.relative(ROOT, OUT)}`);
