// SLATE · DERBY DAY fact gate — two LEGAL GW5 squads of THE WEEKEND that
// share the same nine players and differ only in the four-from-one-club block
// the favorite-club rule allows (FAVORITE_CLUB_CAP = PER_CLUB_CAP + 1 = 4,
// permanent, one club). Every on-screen fact is re-pulled from prod and
// re-asserted per render; any drift THROWS rather than shipping a wrong number.
//
// Rules asserted (app/convex/lib/fantasyConstants.ts + fantasySquadRules.ts):
//   SQUAD_SIZE 13 = XI 11 + FINISHER_COUNT 2 · SQUAD_BUDGET 91.0 · PRICE_MIN 4.0
//   FORMATION_BOUNDS GK 1 / DEF 3–5 / MID 2–5 / ATT 1–3 over the XI only
//   PER_CLUB_CAP 3 · FAVORITE_CLUB_CAP 4 (exactly one club, the favorite)
//   fixtureless pick rejected (fantasySquads.ts FIXTURE_MISSING_MESSAGE)
//   `availability.status === "out"` is a REPORT, never a gate (DECISION
//   2026-08-20) — but a reel must not cast a man the board reports OUT.
//
// Neutrality law (the-dilemma): both sides cost EXACTLY the same. Withhold
// law: nothing here decides which side is better.
//
// The board only exposes the OPEN gameweek. Until GW4 reaches finality (Tue
// 2026-09-08 21:59 UTC) GW5 fixtures come from slate/gw5-fixtures.json — the
// prod fantasyFixtures table pulled 2026-09-06 — and the gate says so loudly.
// Once GW5 is the open board the market's own kickoffs are the authority and
// the snapshot must agree with them.
//
//   node slate/derby-facts.mjs        # verify + write src/slate/derby/facts.json
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(dir, "..");
const PROD = "https://different-lynx-153.convex.cloud/api/query";
const OUT = path.join(ROOT, "src", "slate", "derby", "facts.json");
const SNAP = JSON.parse(readFileSync(path.join(dir, "gw5-fixtures.json"), "utf8"));

const GW = 5;
const BUDGET = 91.0;
const PER_CLUB_CAP = 3;
const FAVORITE_CLUB_CAP = 4;
const BOUNDS = { GK: [1, 1], DEF: [3, 5], MID: [2, 5], ATT: [1, 3] };
const DAY = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const utcDay = (ms) => DAY[new Date(ms).getUTCDay()];
const half = (x) => Math.round(x * 2) / 2;

// ── the cast. `chip` is the reel's own club short (the product's pitch chip
// carries surname + price only; club shorts are editorial, like five-facts).
const NINE = [
  { name: "Alisson Becker", club: "Liverpool", chip: "LIVERPOOL", pos: "GK", price: 5.0, show: "ALISSON", slot: "GK" },
  { name: "A. Hakimi", club: "Paris Saint Germain", chip: "PSG", pos: "DEF", price: 6.0, show: "HAKIMI", slot: "RB" },
  { name: "A. Rüdiger", club: "Real Madrid", chip: "REAL MADRID", pos: "DEF", price: 5.0, show: "RÜDIGER", slot: "CB" },
  { name: "Marquinhos", club: "Paris Saint Germain", chip: "PSG", pos: "DEF", price: 5.0, show: "MARQUINHOS", slot: "LB" },
  { name: "K. De Bruyne", club: "Napoli", chip: "NAPOLI", pos: "MID", price: 6.5, show: "DE BRUYNE", slot: "CM1" },
  { name: "C. Palmer", club: "Chelsea", chip: "CHELSEA", pos: "MID", price: 7.5, show: "PALMER", slot: "CM2" },
  { name: "M. Ødegaard", club: "Arsenal", chip: "ARSENAL", pos: "MID", price: 7.0, show: "ØDEGAARD", slot: "CM3" },
  { name: "P. Dybala", club: "AS Roma", chip: "ROMA", pos: "ATT", price: 6.5, show: "DYBALA", slot: "LW" },
  { name: "A. Isak", club: "Liverpool", chip: "LIVERPOOL", pos: "ATT", price: 7.0, show: "ISAK", slot: "RW" },
];
const SIDES = {
  A: {
    key: "A",
    label: "UNITED",
    favorite: "Manchester United",
    chip: "MAN UNITED",
    four: [
      { name: "Bruno Fernandes", pos: "MID", price: 12.5, show: "BRUNO", slot: "CM4" },
      { name: "B. Mbeumo", pos: "ATT", price: 8.0, show: "MBEUMO", slot: "ST" },
      { name: "K. Mainoo", pos: "MID", price: 7.0, show: "MAINOO", slot: "F1", finisher: true },
      { name: "Matheus Cunha", pos: "ATT", price: 8.0, show: "CUNHA", slot: "F2", finisher: true },
    ],
  },
  B: {
    key: "B",
    label: "CITY",
    favorite: "Manchester City",
    chip: "MAN CITY",
    four: [
      { name: "R. Cherki", pos: "MID", price: 10.0, show: "CHERKI", slot: "CM4" },
      { name: "E. Haaland", pos: "ATT", price: 10.5, show: "HAALAND", slot: "ST" },
      { name: "M. Kovačić", pos: "MID", price: 6.0, show: "KOVAČIĆ", slot: "F1", finisher: true },
      { name: "A. Semenyo", pos: "ATT", price: 9.0, show: "SEMENYO", slot: "F2", finisher: true },
    ],
  },
};
const FORMATION = "3-4-3";

const fail = (m) => {
  throw new Error(`derby-facts: ${m}`);
};

const fetchMarket = async () => {
  const res = await fetch(PROD, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path: "fantasyMarket:getMarket", args: {}, format: "json" }) });
  if (!res.ok) fail(`prod getMarket ${res.status}`);
  const body = await res.json();
  if (body.status !== "success") fail(`prod getMarket: ${JSON.stringify(body).slice(0, 200)}`);
  if (!body.value) fail("no open gameweek on prod");
  return body.value;
};

const m = await fetchMarket();
const now = Date.now();
if (m.gwNumber > GW) fail(`board is GW${m.gwNumber} — GW${GW} has been played, this reel is over`);
const preOpen = m.gwNumber < GW;
console.log(`  board: GW${m.gwNumber} open (${m.players.length} players)${preOpen ? ` — PRE-OPEN for GW${GW}: fixtures from the ${SNAP.pulledAt.slice(0, 10)} prod snapshot` : " — GW5 is the live board, fixtures from the market"}`);
if (SNAP.gwNumber !== GW) fail("fixture snapshot is not GW5");

// club label → clubId (the market's own labels), then each club's GW5 fixture
const clubId = new Map();
for (const p of m.players) if (p.clubName) clubId.set(p.clubName, p.clubId);
const fixtureOf = (club) => {
  const id = clubId.get(club) ?? fail(`club ${club} not on the board`);
  const f = SNAP.fixtures.find((x) => x.homeClubId === id || x.awayClubId === id) ?? fail(`${club} has NO GW${GW} fixture — unpickable`);
  const home = f.homeClubId === id;
  const snap = { kickoffAt: f.kickoffAt, isHome: home, opponent: home ? f.awayName : f.homeName, status: f.status };
  if (!preOpen) {
    // the live board is the authority once GW5 is open; the snapshot must agree
    const live = m.players.find((p) => p.clubId === id && p.kickoffAt);
    if (!live) fail(`${club}: live board shows no fixture in GW${GW}`);
    if (live.kickoffAt !== snap.kickoffAt || live.isHome !== snap.isHome || live.opponentName !== snap.opponent) fail(`${club}: live fixture (${live.isHome ? "v" : "at"} ${live.opponentName} @${new Date(live.kickoffAt).toISOString()}) ≠ snapshot`);
  }
  if (snap.status !== "scheduled") fail(`${club}: fixture status ${snap.status}`);
  return snap;
};

const resolve = (row, club) => {
  const hits = m.players.filter((p) => p.name === row.name && p.clubName === club);
  if (hits.length !== 1) fail(`${row.name} @ ${club}: ${hits.length} board rows`);
  const p = hits[0];
  if (p.price === null) fail(`${row.name} is unpriced — unpickable`);
  if (p.price !== row.price) fail(`${row.name}: board price ${p.price} ≠ reel ${row.price} — REPRICED, re-cast`);
  if (p.position !== row.pos) fail(`${row.name}: board position ${p.position} ≠ reel ${row.pos}`);
  if (p.availability?.status === "out") fail(`${row.name} is reported OUT (${p.availability.category}) — re-cast`);
  if (p.availability?.status) console.log(`  ! ${row.name} reported ${p.availability.status} (${p.availability.category}) — shown, flagged`);
  const fx = fixtureOf(club);
  return { ...row, club, clubId: p.clubId, playerId: p.playerId, ...fx, day: utcDay(fx.kickoffAt), availability: p.availability?.status ?? null };
};

const nine = NINE.map((r) => resolve(r, r.club));
const sides = {};
for (const s of Object.values(SIDES)) sides[s.key] = { ...s, four: s.four.map((r) => resolve({ ...r, club: s.favorite, chip: s.chip }, s.favorite)) };

// ── arithmetic + legality, per side
const sum = (rows) => half(rows.reduce((a, r) => a + r.price, 0));
const nineTotal = sum(nine);
const fourA = sum(sides.A.four);
const fourB = sum(sides.B.four);
if (fourA !== fourB) fail(`neutrality: side A four costs ${fourA}, side B ${fourB}`);
for (const s of Object.values(sides)) {
  const squad = [...nine, ...s.four];
  if (squad.length !== 13) fail(`${s.key}: ${squad.length} players`);
  if (new Set(squad.map((p) => p.playerId)).size !== 13) fail(`${s.key}: duplicate player`);
  const total = sum(squad);
  if (total !== BUDGET) fail(`${s.key}: squad costs ${total}, budget is ${BUDGET}`);
  const clubs = {};
  for (const p of squad) clubs[p.club] = (clubs[p.club] ?? 0) + 1;
  for (const [club, n] of Object.entries(clubs)) {
    const cap = club === s.favorite ? FAVORITE_CLUB_CAP : PER_CLUB_CAP;
    if (n > cap) fail(`${s.key}: ${n} from ${club} (cap ${cap})`);
  }
  if (clubs[s.favorite] !== FAVORITE_CLUB_CAP) fail(`${s.key}: favorite ${s.favorite} has ${clubs[s.favorite]}, the reel claims ${FAVORITE_CLUB_CAP}`);
  const finishers = squad.filter((p) => p.finisher);
  if (finishers.length !== 2) fail(`${s.key}: ${finishers.length} finishers`);
  const xi = squad.filter((p) => !p.finisher);
  if (xi.length !== 11) fail(`${s.key}: XI has ${xi.length}`);
  const counts = { GK: 0, DEF: 0, MID: 0, ATT: 0 };
  for (const p of xi) counts[p.pos]++;
  for (const [role, [lo, hi]] of Object.entries(BOUNDS)) if (counts[role] < lo || counts[role] > hi) fail(`${s.key}: ${role} ${counts[role]} outside ${lo}–${hi}`);
  if (`${counts.DEF}-${counts.MID}-${counts.ATT}` !== FORMATION) fail(`${s.key}: XI is ${counts.DEF}-${counts.MID}-${counts.ATT}, reel says ${FORMATION}`);
  for (const p of squad) if (p.price < 4.0) fail(`${p.name} under the 4.0 floor`);
  console.log(`  ✓ side ${s.key} (${s.label}): 13 players · ${total} / ${BUDGET} · ${FORMATION} + 2 finishers · ${clubs[s.favorite]} × ${s.favorite}`);
}

// ── the derby itself: both fours meet in ONE GW5 fixture
const derby = sides.A.four[0];
if (derby.opponent !== sides.B.favorite || sides.B.four[0].opponent !== sides.A.favorite) fail("the two favorites do not meet this gameweek");
if (!derby.isHome) fail("reel assumes United at home");
const derbyLine = { home: sides.A.chip, away: sides.B.chip, day: derby.day, kickoffAt: derby.kickoffAt };

// ── shelf life: the squads stop being buildable at the first kickoff among the 17
const all = [...nine, ...sides.A.four, ...sides.B.four];
const firstLock = all.reduce((a, r) => (r.kickoffAt < a.kickoffAt ? r : a));
if (firstLock.kickoffAt <= now) fail(`${firstLock.name} kicked off ${new Date(firstLock.kickoffAt).toISOString()} — the squads are no longer buildable, this reel is over`);
const boardMin = Math.min(...m.players.filter((p) => p.price !== null).map((p) => p.price));
if (boardMin !== 4.0) fail(`board floor is ${boardMin}, not 4.0`);

const strip = ({ finisher, ...r }) => ({ ...r, finisher: Boolean(finisher) });
const facts = {
  _source: `prod fantasyMarket:getMarket (GW${m.gwNumber} board) at ${new Date(now).toISOString()}${preOpen ? `; GW${GW} fixtures from slate/gw5-fixtures.json (prod fantasyFixtures, ${SNAP.pulledAt})` : ""}`,
  gw: GW,
  preOpen,
  budget: BUDGET,
  formation: FORMATION,
  perClubCap: PER_CLUB_CAP,
  favoriteClubCap: FAVORITE_CLUB_CAP,
  derby: derbyLine,
  nine: nine.map(strip),
  nineTotal,
  fourTotal: fourA,
  sides: { A: { key: "A", label: sides.A.label, chip: sides.A.chip, favorite: sides.A.favorite, four: sides.A.four.map(strip) }, B: { key: "B", label: sides.B.label, chip: sides.B.chip, favorite: sides.B.favorite, four: sides.B.four.map(strip) } },
  firstLock: { name: firstLock.name, kickoffAt: firstLock.kickoffAt, iso: new Date(firstLock.kickoffAt).toISOString() },
  finalityAt: SNAP.finalityAt,
};
writeFileSync(OUT, JSON.stringify(facts, null, 1) + "\n");
console.log(`  ✓ nine = ${nineTotal} · four = ${fourA} each · derby ${derbyLine.home} v ${derbyLine.away} ${derbyLine.day} · first lock ${firstLock.name} ${facts.firstLock.iso}`);
if (preOpen) console.log(`  ! PRE-OPEN RENDER: re-run after GW4 finality (${new Date(m.finalityAt).toISOString()}) so the live GW5 board re-verifies every fixture before posting`);
console.log(`  → ${path.relative(ROOT, OUT)}`);
