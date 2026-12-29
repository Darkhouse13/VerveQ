#!/usr/bin/env node
/**
 * Right answers the grids leave out: convex/data/gridAlso.json.
 *
 *   python3 scripts/readPlayerTable.py <folder>   (the live player table, grids and answer index; changes nothing)
 *   node scripts/buildGridAlso.mjs <folder>       (needs players.jsonl, boards.json and cells.json in it)
 *
 * Alan Shearer was wrong for Newcastle and England: the player table calls him
 * British. A man is added to a box only when both sides are proven: a club that is in our
 * careers AND in the career table of his Wikipedia page, matched by the club's
 * own entry, with at least one league game where a number is given; a country
 * from our careers; a position from the player table or his Wikipedia page (the
 * table has Neymar as a midfielder only, and Damien Duff in goal).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { loadPlayers, readGames } from "../seo/data.mjs";

const dir = process.argv[2];
const read = (f) => JSON.parse(readFileSync(`${dir}/${f}`, "utf8"));
const roster = new Map(readFileSync(`${dir}/players.jsonl`, "utf8").trim().split("\n").map((l) => JSON.parse(l)).map((r) => [r.externalId, r]));
const people = JSON.parse(readFileSync(new URL("../convex/data/gridPeople.json", import.meta.url), "utf8"));
const twin = new Map(people.twins);
const same = (id) => twin.get(id) ?? id;
const games = readGames();
const uncounted = new Set(games.uncounted);

// ── our players, by their row in the table ──
const famousRow = new Map();
for (const [id, name, fame] of people.famous) famousRow.set(`${name}|${fame}`, famousRow.has(`${name}|${fame}`) ? null : id);
const byRow = new Map();
for (const p of loadPlayers().players) {
  const id = roster.has(`fb_wd_${p.qid}`) ? same(`fb_wd_${p.qid}`) : famousRow.get(`${p.name}|${p.fame}`);
  if (!id || byRow.has(id)) continue;
  const clubs = new Set(p.clubs.filter((c) => c.games > 0 || (c.games == null && (games.doubtful[`${p.qid}|${c.qid}`] > 0 || uncounted.has(`${p.qid}|${c.qid}`)))).map((c) => c.qid));
  byRow.set(id, { p, clubs });
}

// Too little known for our careers, read by hand in the career table of their own Wikipedia page (26 December 2026): players named them and were refused.
const BY_HAND = [
  ["fb_player_386276", "Paris Brunner", "Germany", ["Q180305"]], // Monaco
  ["fb_player_162590", "Tyler Morton", "England", ["Q1130849", "Q704"]], // Liverpool, Lyon
  ["fb_player_422780", "Aarón Anselmino", "Argentina", ["Q41420", "Q126334"]], // Dortmund, Strasbourg; no league game for Chelsea
  ["fb_player_203762", "Emmanuel Emegha", "Netherlands", ["Q9616", "Q126334"]], // Chelsea, Strasbourg
];
for (const [id, name, nation, clubs] of BY_HAND) if (!byRow.has(id)) byRow.set(id, { p: { name, nation, fame: 0, clubs: [] }, clubs: new Set(clubs) });

// ── which club a grid's team is: the one its answers have in common ──
const cells = read("cells.json"); // [id, rowType, rowKey, colType, colKey, playerIds, rowLabel, colLabel]
const members = new Map();
for (const [, rt, rk, ct, ck, ids] of cells) {
  for (const [t, k] of [[rt, rk], [ct, ck]]) if (t === "team") {
    if (!members.has(k)) members.set(k, new Set());
    for (const id of ids) members.get(k).add(same(id));
  }
}
const clubOf = new Map();
const unsure = [];
for (const [key, ids] of members) {
  const wd = key.match(/^fb_wd_team_(Q\d+)$/)?.[1];
  const count = new Map();
  let ours = 0;
  for (const id of ids) {
    const x = byRow.get(id);
    if (!x) continue;
    ours++;
    for (const c of x.p.clubs) count.set(c.qid, (count.get(c.qid) ?? 0) + 1);
  }
  const [best, n] = [...count].sort((a, b) => b[1] - a[1])[0] ?? [];
  if (wd) clubOf.set(key, wd);
  else if (n >= 5 && n >= ours * 0.8) clubOf.set(key, best);
  else unsure.push(`${key} ${n ?? 0}/${ours}`);
}

const NATION = { USA: "United States", "Republic of Ireland": "Republic of Ireland", Ireland: "Republic of Ireland", "Côte d'Ivoire": "Ivory Coast", Türkiye: "Turkey", "Korea Republic": "South Korea", "Congo DR": "DR Congo", "China PR": "China", Czechia: "Czech Republic" };
const country = (s) => NATION[s] ?? s;
const ROLE_SIDE = { Winger: "Attacker", Forward: "Attacker" };
const fits = (id, x, side) =>
  side.type === "team" ? x.clubs.has(clubOf.get(side.key))
  : side.type === "nationality" ? [x.p.nation, x.p.nationWas].some((n) => !!n && country(n) === country(side.label))
  : side.label === (roster.get(id)?.position ?? "").replace("Forward", "Attacker") || (x.p.roles ?? []).some((r) => (ROLE_SIDE[r] ?? r) === side.label);

// ── what each box is missing ──
const also = {};
const log = [];
let boxes = 0;
for (const b of read("boards.json")) for (const cell of b.cells) {
  const row = b.rows[cell.rowIdx];
  const col = b.cols[cell.colIdx];
  const key = `${row.key}|${col.key}`;
  if (row.type !== "team" && col.type !== "team") continue; // a country and a position: nothing proven by a club
  if (row.key === col.key) continue;
  const has = new Set([...cell.validPlayerIds, ...(also[key] ?? [])].map(same));
  const add = [...byRow].filter(([id, x]) => !has.has(id) && fits(id, x, row) && fits(id, x, col));
  boxes++;
  if (!add.length) continue;
  also[key] = [...new Set([...(also[key] ?? []), ...add.map(([id]) => id)])].sort();
  for (const [, x] of add) log.push([x.p.fame, x.p.name, row.label, col.label, cell.validPlayerIds.length]);
}
const keys = Object.keys(also).sort();
writeFileSync(new URL("../convex/data/gridAlso.json", import.meta.url), `{\n${keys.map((k) => `${JSON.stringify(k)}:${JSON.stringify(also[k])}`).join(",\n")}\n}\n`);
console.log(`${boxes} boxes on the grids; ${keys.length} kinds of box get ${keys.reduce((n, k) => n + also[k].length, 0)} more answers, ${new Set(log.map((l) => l[1])).size} men`);
console.log(`teams not told apart (nothing added there): ${unsure.length} of ${members.size}`, unsure.slice(0, 12).join(", "));
const seen = new Set();
for (const l of log.sort((a, b) => b[0] - a[0])) if (!seen.has(l.slice(1, 4).join()) && seen.add(l.slice(1, 4).join()) && seen.size <= 45) console.log(l.join(" | "));
