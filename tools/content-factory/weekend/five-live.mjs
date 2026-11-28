// CF-FIVE live gate. Pulls the prod market (the price/fixture authority —
// never memory), re-verifies EVERY fact the reel shows (the gameweek number,
// all 13 name/club/price/position rows, the 59.0 / 32.0 / 91.0 arithmetic,
// the 4.0 board floor, every marquee pairing + its UTC day tag, every named
// player's fixture) and writes the volatile first-lock words to
// src/weekend/reels/five-live.json. Any drift THROWS — a stale render cannot
// happen silently. Unlike CF-42H there is no countdown: the reel is not
// render-time-stamped, but it DIES at the first kickoff among the 13 (the
// squad stops being buildable as shown), and this gate throws from then on.
//
//   node weekend/five-live.mjs        # verify + restamp first-lock words
import { writeFileSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const FACTS = JSON.parse(readFileSync(path.join(dir, "..", "src", "weekend", "reels", "five-facts.json"), "utf8"));
const LIVE = path.join(dir, "..", "src", "weekend", "reels", "five-live.json");
const PROD = "https://different-lynx-153.convex.cloud/api/query";

const DAY_TAGS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const DAY_WORDS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const utcDay = (ms) => new Date(ms).getUTCDay();

export const refreshFiveLive = async () => {
  const res = await fetch(PROD, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ path: "fantasyMarket:getMarket", args: {}, format: "json" }),
  });
  if (!res.ok) throw new Error(`prod getMarket ${res.status}`);
  const body = await res.json();
  if (body.status !== "success") throw new Error(`prod getMarket: ${JSON.stringify(body).slice(0, 200)}`);
  const m = body.value;

  const fail = [];
  if (m.gwNumber !== FACTS.gw) fail.push(`gameweek moved: board GW${m.gwNumber}, reel says GW${FACTS.gw}`);

  // squad: every name/club/price/position must match, uniquely, WITH a fixture
  const rows = [];
  for (const s of FACTS.squad) {
    const hits = m.players.filter((p) => p.name === s.name && p.clubName.includes(s.club));
    if (hits.length !== 1) {
      fail.push(`squad ${s.name} (${s.club}): ${hits.length} matches`);
      continue;
    }
    const p = hits[0];
    if (p.price !== s.price) fail.push(`squad ${s.name}: board ${p.price}, reel ${s.price}`);
    if (p.position !== s.pos) fail.push(`squad ${s.name}: board pos ${p.position}, reel ${s.pos}`);
    if (!p.kickoffAt) fail.push(`squad ${s.name}: NO FIXTURE this GW — unpickable, the squad is not buildable`);
    rows.push({ ...s, kickoffAt: p.kickoffAt });
  }

  // the arithmetic IS the reel — recompute all three sums from the facts
  const starSum = FACTS.squad.filter((s) => s.star).reduce((a, s) => a + s.price, 0);
  const fillSum = FACTS.squad.filter((s) => !s.star).reduce((a, s) => a + s.price, 0);
  if (Math.abs(starSum - FACTS.starSum) > 1e-9) fail.push(`stars sum to ${starSum}, reel says ${FACTS.starSum}`);
  if (Math.abs(fillSum - FACTS.fillSum) > 1e-9) fail.push(`fillers sum to ${fillSum}, reel says ${FACTS.fillSum}`);
  if (Math.abs(starSum + fillSum - FACTS.budget) > 1e-9) fail.push(`squad sums to ${starSum + fillSum}, not ${FACTS.budget}`);

  // "the cheapest price on the board is 4.0" — asserted against the WHOLE
  // board and against the fixture-having pool (both must floor at 4.0), and
  // every filler must sit exactly on that floor
  const minAll = Math.min(...m.players.map((p) => p.price));
  const minFix = Math.min(...m.players.filter((p) => p.kickoffAt).map((p) => p.price));
  if (minAll !== FACTS.floorPrice) fail.push(`board floor is ${minAll}, reel says ${FACTS.floorPrice}`);
  if (minFix !== FACTS.floorPrice) fail.push(`floor among fixture-having players is ${minFix}, reel says ${FACTS.floorPrice}`);
  for (const s of FACTS.squad) if (!s.star && s.price !== FACTS.floorPrice) fail.push(`filler ${s.name} is ${s.price}, not the ${FACTS.floorPrice} floor`);

  // formation legality (LOCKED product rule: XI = 1 GK, DEF 3–5, MID 2–5,
  // ATT 1–3; exactly 2 finishers; club cap 3) — the reel claims this squad is
  // buildable, so the gate proves it
  const xi = FACTS.squad.filter((s) => !s.finisher);
  const fin = FACTS.squad.filter((s) => s.finisher);
  const count = (pos) => xi.filter((s) => s.pos === pos).length;
  if (fin.length !== 2) fail.push(`finishers: ${fin.length}, product wants 2`);
  if (xi.length !== 11) fail.push(`XI: ${xi.length}, product wants 11`);
  if (count("GK") !== 1) fail.push(`XI GK: ${count("GK")}, product wants exactly 1`);
  if (count("DEF") < 3 || count("DEF") > 5) fail.push(`XI DEF: ${count("DEF")}, product wants 3–5`);
  if (count("MID") < 2 || count("MID") > 5) fail.push(`XI MID: ${count("MID")}, product wants 2–5`);
  if (count("ATT") < 1 || count("ATT") > 3) fail.push(`XI ATT: ${count("ATT")}, product wants 1–3`);
  const byClub = new Map();
  for (const s of FACTS.squad) byClub.set(s.club, (byClub.get(s.club) ?? 0) + 1);
  for (const [club, n] of byClub) if (n > 3) fail.push(`club cap: ${n} from ${club} (max 3)`);

  // marquee: each pairing must be on the board with the shown UTC day tag
  const fixtures = new Map();
  for (const p of m.players) {
    if (!p.kickoffAt || !p.isHome) continue;
    fixtures.set(`${p.clubName}|${p.opponentName}`, p.kickoffAt);
  }
  for (const c of FACTS.marquee) {
    const at = fixtures.get(`${c.home}|${c.away}`);
    if (!at) fail.push(`marquee ${c.show}: pairing not on the board`);
    else if (DAY_TAGS[utcDay(at)] !== c.day) fail.push(`marquee ${c.show}: kicks off ${DAY_TAGS[utcDay(at)]}, reel says ${c.day}`);
  }

  if (fail.length > 0) throw new Error(`five-live: FACT DRIFT — fix five-facts.json + composition before rendering:\n  ` + fail.join("\n  "));

  // first lock among the 13 — the reel's shelf life and its spoken/written day
  const firstLock = rows.reduce((a, r) => (r.kickoffAt < a.kickoffAt ? r : a));
  const now = Date.now();
  if (firstLock.kickoffAt <= now)
    throw new Error(`five-live: ${firstLock.name} kicked off ${new Date(firstLock.kickoffAt).toISOString()} — the squad is no longer buildable, this reel is over`);
  const live = {
    _comment: "GENERATED by weekend/five-live.mjs — do not hand-edit. The reel dies at firstLockAtIso (the squad stops being buildable as shown); the gate throws from then on. Day words are UTC.",
    generatedAtIso: new Date(now).toISOString(),
    firstLockName: firstLock.surname,
    firstLockAtIso: new Date(firstLock.kickoffAt).toISOString(),
    firstLockDayTag: DAY_TAGS[utcDay(firstLock.kickoffAt)],
    firstLockDayWord: DAY_WORDS[utcDay(firstLock.kickoffAt)],
  };
  writeFileSync(LIVE, JSON.stringify(live, null, 1) + "\n");
  console.log(
    `five-live: ALL FACTS VERIFIED on prod · GW${FACTS.gw} · 59.0 + 8×4.0 = 91.0 exact · first lock ${firstLock.surname} ${live.firstLockDayTag} ${live.firstLockAtIso}`,
  );
  return live;
};

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  refreshFiveLive().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
