#!/usr/bin/env node
/**
 * Grids for the clubs a player can choose (src/lib/gridClub.ts), so that each has
 * enough good ones: Corinthians had 15, two of them against countries, and a keen
 * player in Brazil went round them three times in five minutes.
 *
 *   python3 scripts/readPlayerTable.py <folder>
 *   node scripts/buildClubGrids.mjs <folder>        → <folder>/newBoards.json, and boardsAll.json for buildGridAlso.mjs
 *
 *   node scripts/buildClubGrids.mjs <folder> famous 120   → the same files: that many Easy grids, and half as many of the
 *                                                           next level, of six names everyone knows (the ones people play)
 *
 * <folder> also needs club-answers.json, the checked members of every club (build_grid.py of
 * the 24 December repair kit). A box counts for as much as its
 * third best known answer: many answers nobody can name do not make it easy.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { loadPlayers } from "../seo/data.mjs";

const dir = process.argv[2];
const FAMOUS = process.argv[3] === "famous" ? Number(process.argv[4]) : 0;
const WANTED = FAMOUS ? 0 : Number(process.argv[3] ?? 30);
const read = (f) => JSON.parse(readFileSync(`${dir}/${f}`, "utf8"));
const boards = read("boards.json");
const table = readFileSync(`${dir}/players.jsonl`, "utf8").trim().split("\n").map((l) => JSON.parse(l));
const roster = new Set(table.map((r) => r.externalId));
const people = JSON.parse(readFileSync(new URL("../convex/data/gridPeople.json", import.meta.url), "utf8"));
const twin = new Map(people.twins);
const same = (id) => twin.get(id) ?? id;

// ── how well known everybody is ──
const row = new Map();
for (const [id, name, fame] of people.famous) row.set(`${name}|${fame}`, row.has(`${name}|${fame}`) ? null : id);
const fame = new Map();
for (const p of loadPlayers().players) {
  const id = roster.has(`fb_wd_${p.qid}`) ? same(`fb_wd_${p.qid}`) : row.get(`${p.name}|${p.fame}`);
  if (id) fame.set(id, Math.max(fame.get(id) ?? 0, p.fame));
}

// ── names ──
const keyOf = new Map();
for (const b of boards) for (const a of [...b.rows, ...b.cols]) if (a.type !== "position") keyOf.set(a.label, a);
const add = (label, key) => keyOf.has(label) || keyOf.set(label, { key, label, type: "team" });
add("Santos", "fb_wd_team_Q80955");
add("Boca Juniors", "fb_wd_team_Q170703");
add("Cruzeiro", "fb_wd_team_Q188277");
add("Botafogo", "fb_wd_team_Q80958");

const COUNTRIES = ["Brazil", "Argentina", "France", "England", "Spain", "Germany", "Italy", "Portugal", "Netherlands", "Belgium", "Uruguay", "Colombia"];
const KNOWN = ["Real Madrid", "Barcelona", "Atlético Madrid", "Manchester United", "Manchester City", "Liverpool", "Chelsea", "Arsenal", "Tottenham Hotspur",
  "Paris Saint-Germain", "Bayern Munich", "Borussia Dortmund", "Juventus", "AC Milan", "Inter Milan"];
const NEAR = [
  ["Corinthians", "Flamengo", "São Paulo", "Palmeiras", "Santos", "Grêmio", "Internacional", "Fluminense", "Cruzeiro", "Atlético Mineiro", "Botafogo"],
  ["River Plate", "Boca Juniors"],
  ["Galatasaray", "Fenerbahçe", "Beşiktaş"],
  ["Benfica", "Porto", "Sporting CP"],
  ["Marseille", "Monaco", "Lyon", "Lille"],
  ["Roma", "Napoli", "Fiorentina", "Lazio"],
  ["Sevilla", "Valencia", "Villarreal"],
  ["Newcastle United", "Aston Villa", "West Ham United", "Everton", "Leicester City"],
  ["Ajax", "PSV Eindhoven"],
];
/** Those of them in `NEIGHBOURS` of convex/lib/gridWanted.ts: known names to somebody who chose one. */
const NEIGHBOURS = [NEAR[0], NEAR[1], NEAR[2], NEAR[3], NEAR[8]];
const ELSEWHERE = ["Roma", "Napoli", "Valencia", "Sevilla", "Monaco", "Marseille", "Benfica", "Porto", "Ajax", "Lyon"];
const CLUBS = [
  "Real Madrid", "Barcelona", "Manchester United", "Liverpool", "Arsenal", "Chelsea", "Manchester City", "Bayern Munich", "Paris Saint-Germain",
  "Juventus", "AC Milan", "Inter Milan", "Atlético Madrid", "Tottenham Hotspur", "Roma", "Napoli", "Marseille", "Benfica", "Monaco", "Sevilla",
  "Valencia", "Fiorentina", "Newcastle United", "Aston Villa", "West Ham United", "Borussia Dortmund", "Ajax", "Porto", "Sporting CP", "Lyon",
  "Flamengo", "Corinthians", "São Paulo", "Palmeiras", "Santos", "Grêmio", "Internacional", "Fluminense", "River Plate", "Boca Juniors",
  "Galatasaray", "Fenerbahçe", "Beşiktaş",
];

// ── boxes ──
// Who played where: the checked lists the live grids of 24 December were made from (never the old answer
// index: it has men in it who did not), and the men gridAlso.json proves on top. Countries: the live table.
const members = read("club-answers.json");
const of = new Map(Object.entries(members).map(([label, ids]) => [label, new Set(ids)]));
for (const c of COUNTRIES) of.set(c, new Set(table.filter((r) => r.nationality === c).map((r) => r.externalId)));
const boxes = new Map();
const cell = (a, b) => {
  const [x, y] = [of.get(a), of.get(b)];
  if (a === b || !x || !y || (COUNTRIES.includes(a) && COUNTRIES.includes(b))) return undefined;
  const ids = [...x].filter((id) => y.has(id)).sort();
  const all = [...new Set(ids.map(same))];
  const best = all.map((id) => fame.get(id) ?? 0).sort((p, q) => q - p);
  return { ids, n: all.length, third: best[2] ?? 0 };
};
const at = (a, b) => {
  const k = a < b ? `${a}|${b}` : `${b}|${a}`;
  if (!boxes.has(k)) boxes.set(k, cell(a, b));
  return boxes.get(k);
};
const pairs = (list) => list.flatMap((a, i) => list.slice(i + 1).map((b) => [a, b]));
const mark = (r, c) => [[...r].sort().join(), [...c].sort().join()].sort().join("|");

const there = new Set(boards.map((b) => mark(b.rows.map((a) => a.label), b.cols.map((a) => a.label))));
const EASY = 8, OK = 5;
const made = [];
const report = [];
for (const club of FAMOUS ? [] : CLUBS) {
  const near = (NEAR.find((g) => g.includes(club)) ?? []).filter((c) => c !== club);
  const mates = [...new Set([...near, ...KNOWN, ...ELSEWHERE])].filter((c) => c !== club && keyOf.has(c));
  const known = new Set([club, ...near, ...KNOWN, ...COUNTRIES]);
  // As `familiar` in convex/lib/gridWanted.ts counts it.
  const home = new Set([...KNOWN, ...COUNTRIES.filter((c) => !["Belgium", "Uruguay", "Colombia"].includes(c)), ...(NEIGHBOURS.find((g) => g.includes(club)) ?? [])]);
  const across = [...COUNTRIES, ...mates].filter((x) => (at(club, x)?.n ?? 0) >= OK);
  const isCountry = (x) => COUNTRIES.includes(x);
  const good = (b) => [...b.rows, ...b.cols].filter((a) => a.label === club || home.has(a.label)).length >= 3;
  // What somebody who chooses it on Easy is dealt already.
  const has = [...boards, ...made].filter((b) => b.difficulty === "easy" && b.cols[0].type !== "position" && good(b) && [...b.rows, ...b.cols].some((a) => a.label === club));
  const need = WANTED - has.length;
  const all = [];
  for (const two of need > 0 ? pairs(mates) : []) {
    const cols = across.filter((x) => !two.includes(x) && two.every((m) => (at(m, x)?.n ?? 0) >= OK));
    for (const [a, b] of pairs(cols)) for (const c of cols.slice(cols.indexOf(b) + 1)) {
      const rows = [club, ...two];
      const top = [a, b, c];
      const nine = rows.flatMap((r) => top.map((x) => at(r, x)));
      const least = Math.min(...nine.map((x) => x.n));
      const third = Math.min(...nine.map((x) => x.third));
      const names = [...rows, ...top].filter((x) => known.has(x)).length;
      if (names < 4 || [...rows, ...top].filter((x) => x === club || home.has(x)).length < 3) continue;
      const countries = top.filter(isCountry).length;
      const ease = nine.reduce((s, x) => s + Math.log(1 + x.third), 0) / 9 + Math.log(1 + third) + Math.log(least) / 2 + names / 6 + (countries ? 0.4 : 0);
      all.push({ rows, top, least, third, ease, countries });
    }
  }
  all.sort((x, y) => y.ease - x.ease);
  // The best ones, but not the same names again and again.
  const used = new Map();
  const use = (k) => used.get(k) ?? 0;
  const mine = [];
  // Easy ones while there are any, then those of the next level.
  for (const [least, rounds] of [[EASY, 8], [OK, 6]]) for (let round = 1; mine.length < need && round <= rounds; round++) {
    for (const g of all) {
      if (g.least < least) continue;
      if (mine.length >= need) break;
      const m = mark(g.rows, g.top);
      if (there.has(m)) continue;
      const others = [...g.rows.slice(1), ...g.top];
      const mates2 = `m:${g.rows.slice(1).sort().join()}`;
      const tops = `t:${[...g.top].sort().join()}`;
      if (use(mates2) >= Math.ceil(round / 2) || use(tops) >= round || others.some((o) => use(o) >= round * 3 + (isCountry(o) ? 3 : 0))) continue;
      for (const k of [mates2, tops, ...others]) used.set(k, use(k) + 1);
      there.add(m);
      mine.push(g);
    }
  }
  const slug = club.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]+/g, "-");
  const famous = KNOWN.includes(club);
  mine.forEach((g, i) => {
    // Which way round: as dealt, or on its side, so that a chosen club is not always top left.
    const order = [g.rows.slice(1, 1 + (i % 3)).concat(club, g.rows.slice(1 + (i % 3))), [...g.top.slice(i % 3), ...g.top.slice(0, i % 3)]];
    const [r, c] = i % 4 === 3 && g.countries === 0 ? [order[1], order[0]] : order;
    made.push({
      externalId: `club_${slug}_${i + 1}`, seedVersion: "clubs-2026-12-27", sport: "football",
      templateId: famous ? "clubs-chosen" : "clubs-chosen-own",
      axisFamily: g.countries === 3 ? "teamxnationality" : g.countries === 0 ? "teamxteam" : "teamxmixed",
      difficulty: g.least >= EASY ? "easy" : "intermediate", score: Math.max(1, Math.min(9, Math.round(g.ease))),
      rows: r.map((l) => ({ ...keyOf.get(l) })), cols: c.map((l) => ({ ...keyOf.get(l) })),
      cells: r.flatMap((a, ri) => c.map((b, ci) => ({ rowIdx: ri, colIdx: ci, validPlayerIds: at(a, b).ids }))),
    });
  });
  report.push(`${club.padEnd(20)} had ${String(has.length).padStart(3)}, possible ${String(all.length).padStart(6)}, new ${String(mine.length).padStart(3)} (easy ${mine.filter((g) => g.least >= EASY).length}, with countries ${mine.filter((g) => g.countries).length}, only countries ${mine.filter((g) => g.countries === 3).length}) ease ${mine.length ? mine.at(-1).ease.toFixed(1) : ""}`);
}
const threes = (list) => list.flatMap((a, i) => pairs(list.slice(i + 1)).map((two) => [a, ...two]));
if (FAMOUS) {
  const lands = threes(COUNTRIES.filter((c) => !["Belgium", "Uruguay", "Colombia"].includes(c)));
  const all = [];
  for (const rows of threes(KNOWN)) for (const top of lands) {
    const nine = rows.flatMap((r) => top.map((x) => at(r, x)));
    const least = Math.min(...nine.map((x) => x.n));
    if (least < OK) continue;
    all.push({ rows, top, least, ease: nine.reduce((s, x) => s + Math.log(1 + x.third), 0) / 9 + Math.log(1 + Math.min(...nine.map((x) => x.third))) });
  }
  all.sort((x, y) => y.ease - x.ease);
  for (const [level, number, fits] of [["easy", FAMOUS, (g) => g.least >= EASY], ["intermediate", Math.round(FAMOUS / 2), (g) => g.least < EASY]]) {
    const own = all.filter(fits);
    // Every name about as often: what is on the live grids of this level already counts.
    const used = new Map();
    const use = (k) => used.get(k) ?? 0;
    const count = (rows, top) => {
      for (const k of [...rows, ...top, [...rows].sort().join(), [...top].sort().join(), ...rows.flatMap((r) => top.map((x) => `${r}|${x}`))]) used.set(k, use(k) + 1);
    };
    for (const b of boards.filter((x) => x.difficulty === level && x.cols[0].type === "nationality")) count(b.rows.map((a) => a.label), b.cols.map((a) => a.label));
    let i = 0;
    for (; i < number; i++) {
      // The least worn of the easier half of what is left.
      let best = null;
      const half = own.filter((g) => !there.has(mark(g.rows, g.top)));
      for (const g of half.slice(0, Math.ceil(half.length / 2))) {
        const worn = g.rows.reduce((s, r) => s + use(r) / 5, 0) + g.top.reduce((s, x) => s + use(x) / 9, 0)
          + 4 * use([...g.rows].sort().join()) + 2 * use([...g.top].sort().join()) + g.rows.flatMap((r) => g.top.map((x) => use(`${r}|${x}`))).reduce((s, n) => s + n, 0) / 9;
        if (!best || worn < best.worn) best = { g, worn };
      }
      if (!best) break;
      const { g } = best;
      count(g.rows, g.top);
      there.add(mark(g.rows, g.top));
      const turn = (list, n) => [...list.slice(n), ...list.slice(0, n)];
      const [r, c] = [turn(g.rows, i % 3), turn(g.top, (i >> 1) % 3)];
      made.push({
        externalId: `famous_${level}_${i + 1}`, seedVersion: "famous-2026-12-29", sport: "football", templateId: "all-famous", axisFamily: "teamxnationality",
        difficulty: level, score: Math.max(1, Math.min(9, Math.round(g.ease))),
        rows: r.map((l) => ({ ...keyOf.get(l) })), cols: c.map((l) => ({ ...keyOf.get(l) })),
        cells: r.flatMap((a, ri) => c.map((b, ci) => ({ rowIdx: ri, colIdx: ci, validPlayerIds: at(a, b).ids }))),
      });
    }
    report.push(`${level}: possible ${own.length}, new ${i}; ${[...KNOWN, ...COUNTRIES].map((n) => `${n} ${use(n)}`).join(", ")}`);
  }
}
writeFileSync(`${dir}/newBoards.json`, JSON.stringify(made));
writeFileSync(`${dir}/boardsAll.json`, JSON.stringify([...boards, ...made]));
console.log(report.join("\n"));
console.log(`${made.length} new grids`);
