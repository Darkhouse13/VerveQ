#!/usr/bin/env node
/**
 * Checks convex/data/forgottenClub.json before anyone plays it.
 * Run from app/: node scripts/validateForgottenClub.mjs [file]
 * Exits 1 on the first run that finds a problem, after listing them all.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const file = process.argv[2] ?? fileURLToPath(new URL("../convex/data/forgottenClub.json", import.meta.url));
const data = JSON.parse(readFileSync(file, "utf8"));
const bad = [];
const check = (ok, message) => ok || bad.push(message);

const PATTERNS = new Set(["plain", "stripes", "hoops", "halves", "sleeves"]);
const STYLES = new Set(["crop", "sweep", "curls", "fade", "long", "bald", "beard", "crop+beard", "long+beard", "curls+beard", "bald+beard"]);
const HEX = /^#[0-9a-f]{6}$/;
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const MIN_PER_LEVEL = 40;
/** Lower-case letters and digits only, the way the reader compares names. */
const key = (s) =>
  s.toLowerCase().replace(/ß/g, "ss").replace(/ø/g, "o").replace(/æ/g, "ae").replace(/ı/g, "i").replace(/ł/g, "l").replace(/đ/g, "d")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/&/g, "and").replace(/[^a-z0-9]/g, "");

check(data.version === 1, "version is not 1");
const all = { ...data.extraClubs, ...data.clubs };
for (const id of Object.keys(data.extraClubs)) check(!data.clubs[id], `${id} is both an answer club and an extra club`);

const owner = new Map();
const shared = new Set([...Object.keys(data.ambiguous ?? {}), ...Object.keys(data.sameName ?? {})].map(key));
for (const [id, c] of Object.entries(all)) {
  check(ID.test(id), `${id}: not a clean id`);
  check(typeof c.name === "string" && c.name.trim() === c.name && c.name.length > 1, `${id}: no name`);
  check(!/[[\]{}|]|\bF\.C\.|\bill\b/.test(c.name), `${id}: name looks like raw source text: ${c.name}`);
  check(c.name.length <= 34, `${id}: name too long for the page: ${c.name}`);
  check(!c.short || c.short.length <= 16, `${id}: short name is not short: ${c.short}`);
  check(typeof c.country === "string" && c.country.length > 1, `${id}: no country`);
  check(Array.isArray(c.aliases), `${id}: no alias list`);
  for (const name of new Set([c.name, c.short, ...(c.aliases ?? [])].filter(Boolean).map(key))) {
    if (shared.has(name)) continue;
    check(!owner.has(name) || owner.get(name) === id, `"${name}" belongs to both ${owner.get(name)} and ${id}`);
    owner.set(name, id);
  }
}
for (const [id, c] of Object.entries(data.clubs)) {
  const k = c.kit;
  check(k && PATTERNS.has(k.p), `${id}: no kit or unknown pattern`);
  if (k) for (const part of ["a", "b", "s", "k"]) check(HEX.test(k[part] ?? ""), `${id}: kit colour ${part} is ${k[part]}`);
  if (k && k.p !== "plain") check(k.a !== k.b, `${id}: a ${k.p} kit in one colour`);
}
for (const table of ["ambiguous", "sameName"])
  for (const [name, ids] of Object.entries(data[table] ?? {})) {
    check(ids.length > 1, `${table} "${name}" has fewer than two clubs`);
    for (const id of ids) check(all[id], `${table} "${name}" points at unknown club ${id}`);
  }

const ids = new Set(), names = new Set(), used = new Set(), levels = [0, 0, 0, 0, 0, 0, 0];
for (const q of data.questions) {
  const name = key(`${q.first}${q.last}`);
  check(ID.test(q.id) && !ids.has(q.id), `question ${q.id}: bad or repeated id`);
  check(!names.has(name), `${q.first} ${q.last} appears twice`);
  ids.add(q.id);
  names.add(name);
  check(q.last?.length > 0 && typeof q.first === "string", `${q.id}: no name`);
  check(Number.isInteger(q.no) && q.no > 0 && q.no < 100, `${q.id}: number ${q.no}`);
  check(Number.isInteger(q.level) && q.level >= 1 && q.level <= 6, `${q.id}: level ${q.level}`);
  levels[q.level]++;
  const { skin, hair, style } = q.look ?? {};
  check(skin >= 0 && skin <= 5 && hair >= 0 && hair <= 5 && STYLES.has(style), `${q.id}: look ${JSON.stringify(q.look)}`);
  check(q.clubs.length >= 3, `${q.id}: only ${q.clubs.length} clubs`);
  check(new Set(q.clubs.map((c) => c.c)).size === q.clubs.length, `${q.id}: the same club twice`);
  for (const { c, pts } of q.clubs) {
    check(data.clubs[c], `${q.id}: unknown club ${c}`);
    check(Number.isInteger(pts) && pts >= 1 && pts <= 5, `${q.id}: ${c} is worth ${pts}`);
    used.add(c);
  }
  check(q.clubs.some((c) => c.pts === 1), `${q.id}: no 1-point club`);
  check(q.clubs.some((c) => c.pts === 5), `${q.id}: no 5-point club`);
}
for (const id of Object.keys(data.clubs)) check(used.has(id), `${id} is an answer club that no question uses`);
for (let l = 1; l <= 5; l++) check(levels[l] >= MIN_PER_LEVEL, `level ${l} has ${levels[l]} questions, needs ${MIN_PER_LEVEL}`);

console.log(`${data.questions.length} questions (levels ${levels.slice(1).join(" / ")}), ${Object.keys(data.clubs).length} answer clubs, ${Object.keys(data.extraClubs).length} other clubs, ${owner.size} names`);
if (bad.length) {
  console.error(bad.map((b) => `  ✗ ${b}`).join("\n"));
  console.error(`${bad.length} problems`);
  process.exit(1);
}
console.log("ok");
