/**
 * convex/data/olderDaily.json: the pairs of Who's Older's daily from SINCE on,
 * a year of them. Until then each day was drawn without looking at the days
 * before: two of its twenty names had been there the day before, and the same
 * pair could come back the next day.
 *
 *   npx tsx scripts/buildOlderDaily.mts [--check]
 *
 * No name comes back within REST days and no pair within the year. The names
 * met longest ago go first, so all of them get their turn; a day's first pairs
 * lean on the names everybody knows. The file is frozen
 * once SINCE has come: days already played are made of it. For new names later,
 * add a second start day and leave this one alone.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { GAP_BANDS, seededRandom, type WhosOlderPlayer } from "../convex/lib/whosOlder";
import { buildDailyPairs } from "../convex/lib/whosOlderDaily";

const SINCE = "2026-12-30";
const DAYS = 365;
const REST = 14;
const file = (name: string) => new URL(`../convex/data/${name}.json`, import.meta.url);
const read = (name: string) => JSON.parse(readFileSync(file(name), "utf8"));

const own: WhosOlderPlayer[] = read("whos_older_players");
const all: WhosOlderPlayer[] = [...own, ...read("whos_older_more")];
const dayKey = (n: number) => new Date(Date.parse(SINCE) + n * 86_400_000).toISOString().slice(0, 10);
const pairKey = (a: string, b: string) => [a, b].sort().join("|");

const seen = new Map<string, number>();
const met = new Set<string>();
// What the last two months dealt counts too.
for (let n = -60; n < 0; n++) {
  for (const { a, b } of buildDailyPairs(own, dayKey(n), [])) {
    seen.set(a.id, n).set(b.id, n);
    met.add(pairKey(a.id, b.id));
  }
}

// The new names join as if they had been here two to six weeks ago, so that old and new mix from the first day.
const start = seededRandom(`whos-older:wider:${SINCE}`);
for (const p of all.slice(own.length)) if (!seen.has(p.id)) seen.set(p.id, -REST - Math.floor(start() * 28));
/** The names everybody knows: Missing Letters' easy ones. The first pairs of a day lean on them. */
const stars = new Set<string>(read("lettersDaily")["2026-12-30"].easy);
const OPENING_ROUNDS = 3;

const born = new Map(all.map((p) => [p.id, Date.parse(p.dob) / 86_400_000]));
const at = new Map(all.map((p, i) => [p.id, i]));
const days: number[][] = [];
for (let n = 0; n < DAYS; n++) {
  const rand = seededRandom(`whos-older:wider:${dayKey(n)}`);
  const today: number[] = [];
  // The closest pairs are the scarcest: they are chosen first, and played last.
  for (let round = GAP_BANDS.length - 1; round >= 0; round--) {
    const [min, max] = GAP_BANDS[round];
    const free = all.filter((p) => n - (seen.get(p.id) ?? -99) >= REST);
    const births = free.map((p) => born.get(p.id)!);
    let best: { a: WhosOlderPlayer; b: WhosOlderPlayer; rest: number } | null = null;
    for (let i = 0; i < free.length; i++) {
      for (let j = i + 1; j < free.length; j++) {
        const gap = Math.abs(births[i] - births[j]);
        if (gap < min || gap >= max || met.has(pairKey(free[i].id, free[j].id))) continue;
        // Days since each was last here, a month at most, and a throw of the dice.
        const waited = (p: WhosOlderPlayer) => Math.min(30, n - (seen.get(p.id) ?? -99));
        const known = round < OPENING_ROUNDS ? [free[i], free[j]].filter((p) => stars.has(p.id)).length * 8 : 0;
        const rest = waited(free[i]) + waited(free[j]) + known + rand() * 12;
        if (!best || rest > best.rest) best = { a: free[i], b: free[j], rest };
      }
    }
    if (!best) throw new Error(`${dayKey(n)}: no pair left for round ${round + 1}`);
    const pair = rand() < 0.5 ? [best.a, best.b] : [best.b, best.a];
    for (const p of pair) seen.set(p.id, n);
    met.add(pairKey(best.a.id, best.b.id));
    today.unshift(...pair.map((p) => at.get(p.id)!));
  }
  days.push(today);
}

const text = `{"since":"${SINCE}",\n"ids":${JSON.stringify(all.map((p) => p.id))},\n"days":[\n${days.map((d) => JSON.stringify(d)).join(",\n")}\n]}\n`;
if (process.argv.includes("--check")) {
  if (readFileSync(file("olderDaily"), "utf8") !== text) throw new Error("olderDaily.json is not what this script makes");
} else writeFileSync(file("olderDaily"), text);
console.log(`${days.length} days, ${new Set(days.flat()).size} of ${all.length} names`);
