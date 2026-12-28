/**
 * What Survival's first two clues say of a footballer: convex/data/clueFacts.json.txt,
 * { name: [country, position, club, decade] }. Run after the careers change:
 *   node scripts/build-clue-facts.mjs
 *
 * The big player file files a name under whoever had it last: Emiliano Martínez
 * was "Uruguay, Midfield, played for Midtjylland", Thiago Silva a goalkeeper from
 * Arouca, and Kanté's country was "Unknown". Here the best known man of that name
 * counts, with the facts our who-played-for pages show. The club is the one he
 * played most league games for, the decade the middle of his longest stay there.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { loadPlayers } from "../seo/data.mjs";

const at = (f) => new URL(`../convex/data/${f}`, import.meta.url);
const plain = (s) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L} ]/gu, " ").replace(/ +/g, " ").trim();
/** In the words the big file uses, which the page translates. */
const POSITION = { Goalkeeper: "Goalkeeper", Defender: "Defender", Midfielder: "Midfield", Winger: "Attack", Forward: "Attack" };

export function buildClueFacts() {
  const year = new Date().getUTCFullYear();
  const best = new Map();
  for (const p of loadPlayers().players) {
    const k = plain(p.name);
    if (!best.has(k) || (p.fame ?? 0) > (best.get(k).fame ?? 0)) best.set(k, p);
  }
  const names = new Set([
    ...Object.keys(JSON.parse(readFileSync(at("football_player_metadata.json.txt"), "utf8"))),
    ...JSON.parse(readFileSync(at("known_players.json"), "utf8")).map((p) => p.name),
  ]);
  const out = {};
  for (const name of [...names].sort()) {
    const p = best.get(plain(name));
    if (!p?.nation || !p.roles) continue;
    const club = p.clubs.filter((c) => c.games > 0).sort((a, b) => b.games - a.games)[0];
    const stays = (club?.spells ?? []).filter((s) => s.start && (s.end || s.now)).map((s) => [s.start, s.end ?? year]);
    if (!stays.length) continue;
    const [from, to] = stays.reduce((a, b) => (b[1] - b[0] > a[1] - a[0] ? b : a));
    out[name] = [p.nation, POSITION[p.roles[0]], club.name, `${Math.floor((from + to) / 20) * 10}s`];
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const facts = buildClueFacts();
  const names = Object.keys(facts);
  writeFileSync(at("clueFacts.json.txt"), `{\n${names.map((n) => `${JSON.stringify(n)}:${JSON.stringify(facts[n])}`).join(",\n")}\n}\n`);
  console.log(`${names.length} players`);
}
