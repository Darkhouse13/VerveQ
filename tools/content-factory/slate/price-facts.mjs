// SLATE · THE BOARD SAYS fact gate — eight famous names, eight live prices
// off THE WEEKEND's board, re-pulled from prod per render. The reel's claims
// beyond the eight prices are all asserted here:
//   · the board runs 4.0 → 13.0 (PRICE_MIN / PRICE_MAX are the real floor and
//     ceiling ON THIS BOARD, not just constants);
//   · exactly two men share the 13.0 ceiling and they are the two shown;
//   · the floor name really sits at the floor;
//   · every man shown has a fixture (open board, or the GW5 snapshot while GW4
//     is still open) — a price on an unpickable man is a trap, not a receipt;
//   · nobody shown is reported OUT.
// Any drift throws. The composition imports only the generated facts.json.
//
//   node slate/price-facts.mjs        # verify + write src/slate/price/facts.json
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(dir, "..");
const PROD = "https://different-lynx-153.convex.cloud/api/query";
const OUT = path.join(ROOT, "src", "slate", "price", "facts.json");
const SNAP = JSON.parse(readFileSync(path.join(dir, "gw5-fixtures.json"), "utf8"));
const FLOOR = 4.0;
const CEILING = 13.0;

// order is editorial: two anchors, the club-captain-above-Mbappé beat, two
// mid-board arguments, the floor shock, then the shared ceiling as the payoff
const CAST = [
  { name: "E. Haaland", club: "Manchester City", chip: "MAN CITY", show: "HAALAND", price: 10.5 },
  { name: "Kylian Mbappé", club: "Real Madrid", chip: "REAL MADRID", show: "MBAPPÉ", price: 12.0 },
  { name: "Bruno Fernandes", club: "Manchester United", chip: "MAN UNITED", show: "BRUNO", price: 12.5 },
  { name: "C. Palmer", club: "Chelsea", chip: "CHELSEA", show: "PALMER", price: 7.5 },
  { name: "K. De Bruyne", club: "Napoli", chip: "NAPOLI", show: "DE BRUYNE", price: 6.5 },
  { name: "Marcus Rashford", club: "Manchester United", chip: "MAN UNITED", show: "RASHFORD", price: 4.0, tag: "THE FLOOR" },
  { name: "Lamine Yamal", club: "Barcelona", chip: "BARCELONA", show: "YAMAL", price: 13.0, tag: "THE CEILING" },
  { name: "M. Olise", club: "Bayern München", chip: "BAYERN", show: "OLISE", price: 13.0, tag: "THE CEILING" },
];

const fail = (m) => {
  throw new Error(`price-facts: ${m}`);
};
const res = await fetch(PROD, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path: "fantasyMarket:getMarket", args: {}, format: "json" }) });
if (!res.ok) fail(`prod getMarket ${res.status}`);
const body = await res.json();
if (body.status !== "success" || !body.value) fail(`prod getMarket: ${JSON.stringify(body).slice(0, 200)}`);
const m = body.value;
const priced = m.players.filter((p) => p.price !== null);
const boardMin = Math.min(...priced.map((p) => p.price));
const boardMax = Math.max(...priced.map((p) => p.price));
if (boardMin !== FLOOR) fail(`board floor is ${boardMin}, reel says ${FLOOR}`);
if (boardMax !== CEILING) fail(`board ceiling is ${boardMax}, reel says ${CEILING}`);
const atCeiling = priced.filter((p) => p.price === CEILING).map((p) => p.name).sort();
const shownCeiling = CAST.filter((c) => c.price === CEILING).map((c) => c.name).sort();
if (JSON.stringify(atCeiling) !== JSON.stringify(shownCeiling)) fail(`ceiling holders on the board: ${atCeiling.join(", ")} — reel shows ${shownCeiling.join(", ")}`);

const snapFixture = (clubId) => SNAP.fixtures.find((f) => f.homeClubId === clubId || f.awayClubId === clubId) ?? null;
const rounds = CAST.map((c, i) => {
  const hits = m.players.filter((p) => p.name === c.name && p.clubName === c.club);
  if (hits.length !== 1) fail(`${c.name} @ ${c.club}: ${hits.length} board rows`);
  const p = hits[0];
  if (p.price !== c.price) fail(`${c.name}: board says ${p.price}, reel says ${c.price} — REPRICED, re-cast`);
  if (p.availability?.status === "out") fail(`${c.name} is reported OUT — a price on an unpickable man is a trap`);
  const fixtureNow = p.kickoffAt !== null;
  const fixtureGw5 = snapFixture(p.clubId) !== null;
  if (!fixtureNow && !fixtureGw5) fail(`${c.name} has no fixture on the open board nor in GW5 — unpickable`);
  if (c.tag === "THE FLOOR" && p.price !== boardMin) fail(`${c.name} is not at the floor`);
  console.log(`  ✓ ${i + 1} ${c.show} · ${c.chip} · ${p.position} · ${p.price}${c.tag ? ` · ${c.tag}` : ""}`);
  return { n: i + 1, ...c, position: p.position, playerId: p.playerId, fixtureNow, fixtureGw5 };
});
const facts = {
  _source: `prod fantasyMarket:getMarket (GW${m.gwNumber} board, ${priced.length} priced) at ${new Date().toISOString()}; GW5 fixtures from slate/gw5-fixtures.json (${SNAP.pulledAt})`,
  gwOpen: m.gwNumber,
  floor: FLOOR,
  ceiling: CEILING,
  ceilingHolders: atCeiling.length,
  rounds,
};
writeFileSync(OUT, JSON.stringify(facts, null, 1) + "\n");
console.log(`  ✓ board ${boardMin} → ${boardMax}, ${atCeiling.length} at the ceiling (${atCeiling.join(" + ")}) → ${path.relative(ROOT, OUT)}`);
