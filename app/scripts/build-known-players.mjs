/**
 * The footballers people know, gathered from the lists our other games already
 * use, for Survival: whose initials are worth asking, and whose name must be
 * accepted. Run after changing any of the sources:
 *   node scripts/build-known-players.mjs
 *
 * And survival_also.json: well-known players on neither that list nor the big
 * initials map (George Best, Paolo Rossi, Sepp Maier), by initials. Survival
 * takes their names and never asks for them.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const DATA = join(process.cwd(), "convex/data");

const read = (f) => JSON.parse(readFileSync(join(DATA, f), "utf8"));

/** "Kevin De Bruyne" → "KDB", as the big initials map writes them. */
export const initialsOf = (name) =>
  name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[Øø]/g, "O")
    .split(/\s+/)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

export function build() {
  const known = new Map();
  const add = (name, more) => {
    if (!/^[A-Z]{2,4}$/.test(initialsOf(name))) return;
    known.set(name, { ...known.get(name), ...more });
  };
  for (const p of read("missing_letters_players.json")) add(p.name, { fame: p.fame, nation: p.nation });
  for (const p of read("whos_older_players.json")) add(p.name, {});
  // His club for the "Played for" clue: of all he played for, the one most
  // careers pass through, which is the one a player of the game will know.
  const paths = read("football_career_paths.json").map((p) => ({
    name: p.answerName,
    clubs: [...new Set(p.clubs.map((c) => (typeof c === "string" ? c : c.name)))],
  }));
  const seen = new Map();
  for (const p of paths) for (const c of p.clubs) seen.set(c, (seen.get(c) ?? 0) + 1);
  for (const p of paths) add(p.name, p.clubs.length ? { club: p.clubs.reduce((a, b) => (seen.get(b) > seen.get(a) ? b : a)) } : {});
  // Names collide only on spelling ("Luka Modric"): the best known one leads.
  return [...known.entries()]
    .sort(([a, x], [b, y]) => (x.fame ?? 1e9) - (y.fame ?? 1e9) || a.localeCompare(b, "en"))
    .map(([name, p]) => ({ name, ...p }));
}

const plain = (name) => name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function buildAlso(known) {
  const map = JSON.parse(readFileSync(join(DATA, "survival_initials_map.json.txt"), "utf8")).initials_map;
  // By the map's own keys: it files Álvaro Arbeloa under "ÁA", where "AA" never finds him.
  const taken = new Set([
    ...Object.entries(map).flatMap(([key, names]) => names.map((n) => `${key} ${plain(n)}`)),
    ...known.map((p) => `${initialsOf(p.name)} ${plain(p.name)}`),
  ]);
  const also = {};
  for (const [, name] of read("gridPeople.json").famous) {
    const key = initialsOf(name);
    const id = `${key} ${plain(name)}`;
    if (!/^[A-Z]{2,4}$/.test(key) || taken.has(id)) continue;
    taken.add(id);
    (also[key] ??= []).push(name);
  }
  return Object.fromEntries(Object.entries(also).sort(([a], [b]) => a.localeCompare(b, "en")));
}

if (process.argv[1]?.endsWith("build-known-players.mjs")) {
  const list = build();
  writeFileSync(join(DATA, "known_players.json"), `[\n${list.map((p) => JSON.stringify(p)).join(",\n")}\n]\n`);
  console.log(list.length, "players,", list.filter((p) => p.fame).length, "with a fame rank");
  const also = buildAlso(list);
  writeFileSync(join(DATA, "survival_also.json"), `{\n${Object.entries(also).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(",\n")}\n}\n`);
  console.log(Object.values(also).flat().length, "more names Survival takes");
}
