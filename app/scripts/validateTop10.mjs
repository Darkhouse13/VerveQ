#!/usr/bin/env node
/**
 * Checks convex/data/top10.json before anyone plays it.
 * Run from app/: node scripts/validateTop10.mjs [file]
 * Exits 1 when it finds a problem, after listing them all.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const at = (rel) => fileURLToPath(new URL(rel, import.meta.url));
const read = (file) => JSON.parse(readFileSync(file, "utf8"));
const data = read(process.argv[2] ?? at("../convex/data/top10.json"));
const clubs = read(at("../convex/data/forgottenClub.json"));
const words = Object.fromEntries(["en", "fr", "es", "pt"].map((l) => [l, read(at(`../src/i18n/locales/${l}/play.json`)).top10]));

const bad = [];
const check = (ok, message) => ok || bad.push(message);
const known = (id) => clubs.clubs[id] ?? clubs.extraClubs?.[id];
const SEASON = /^(19|20)\d\d(\/\d\d)?$/;
const WINNERS = new Set(["winners", "award"]);
const CLUBS = new Set(["table", "winners"]);

const ids = new Set();
for (const l of data.lists) {
  const say = (m) => `${l.id}: ${m}`;
  check(!ids.has(l.id), say("listed twice"));
  ids.add(l.id);
  check(l.rows.length === 10, say(`${l.rows.length} rows`));
  for (const [lang, w] of Object.entries(words)) {
    check(w.comp[l.comp] && w.ask[l.type] && w.kind[l.type], say(`no ${lang} words for ${l.type} ${l.comp}`));
  }
  if (l.season) check(SEASON.test(l.season), say(`season ${l.season}`));
  const answers = l.rows.map((r) => r.c ?? r.p);
  check(new Set(answers).size === answers.length, say("an answer twice"));
  l.rows.forEach((r, i) => {
    check(CLUBS.has(l.type) ? Boolean(r.c && !r.p) : Boolean(r.p && !r.c), say(`row ${i + 1} is the wrong kind of answer`));
    if (r.c) check(known(r.c), say(`unknown club ${r.c}`));
    if (r.p) check(r.a?.length > 0 && r.a.every((a) => /^[a-z0-9 ]+$/.test(a)), say(`${r.p} has no plain name to type`));
    for (const c of r.at ?? []) check(known(c), say(`${r.p}: unknown club ${c}`));
    if (WINNERS.has(l.type)) {
      check(SEASON.test(r.y ?? ""), say(`row ${i + 1} has no year`));
      if (i) check(l.rows[i - 1].y >= r.y, say(`${r.y} is not in order`));
    } else {
      check(Number.isInteger(r.n) && r.n > 0, say(`row ${i + 1} has no number`));
      if (i) check(l.rows[i - 1].n >= r.n, say(`${r.n} is not in order`));
    }
  });
}
const placed = [...data.daily, ...data.extra];
check(new Set(placed).size === placed.length, "a list is in the days and the extras, or twice in one");
for (const id of placed) check(ids.has(id), `${id} is dealt and does not exist`);
check(placed.length === data.lists.length, `${data.lists.length - placed.length} lists are never dealt`);

if (bad.length) {
  console.error(bad.join("\n"));
  process.exit(1);
}
console.log(`top10.json is fine: ${data.lists.length} lists, ${data.daily.length} days, ${data.extra.length} extra, ${data.names.length} more names`);
