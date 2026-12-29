#!/usr/bin/env node
/**
 * Who is who in the grid's player table: convex/data/gridPeople.json.
 *
 *   python3 scripts/readPlayerTable.py <folder>            (reads the live table, changes nothing)
 *   node scripts/buildGridPeople.mjs <folder>/players.jsonl
 *
 * twins:  one man, two rows (one source writes 1976-1-7 for 1976-07-01). Each
 *         row was right in other boxes, so a right name could be marked wrong.
 *         [row to drop, row to show]
 * famous: [row, the name he is known by, fame]. Fame is the number of
 *         Wikimedia pages on him (seo/data.mjs); without it a search for
 *         "silva" listed Silvan Hefti first and Thiago Silva nowhere.
 * namesakes: rows of different men that look the same in the search, name and
 *         country: whoever names one of them has said the right name.
 * Whoever cannot be told apart is left out.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { loadPlayers } from "../seo/data.mjs";

const MIN_FAME = 25;
const fold = (s) =>
  (s ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/ø/g, "o").replace(/ł/g, "l").replace(/ı/g, "i").replace(/ß/g, "ss").replace(/æ/g, "ae").replace(/đ/g, "d")
    .replace(/&apos;|['’.\u00ad]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const SAME_NATION = { usa: "united states", "cote divoire": "ivory coast", turkiye: "turkey", "korea republic": "south korea", czechia: "czech republic", "congo dr": "dr congo", "democratic republic of the congo": "dr congo", "republic of ireland": "ireland" };
const nation = (s) => SAME_NATION[fold(s)] ?? fold(s);
const words = (s) => fold(s).split(" ").filter(Boolean);

const rows = readFileSync(process.argv[2], "utf8").trim().split("\n").map((l) => {
  const r = JSON.parse(l);
  const [y, a, b] = (r.birthDate || "0-0-0").split("-").map(Number);
  return { ...r, id: r.externalId, tokens: new Set(words([r.name, r.firstName, r.lastName].join(" "))), first: words(r.firstName), known: fold(r.name), nat: nation(r.nationality), year: y, day: [a, b].sort((x, z) => x - z).join() };
});

// ── one man, two rows ──
/** Known by a name the table does not have, or shared by two men of one year: looked up one by one. */
const BY_HAND = {
  Xavi: "fb_player_42041", "Raúl": "fb_player_115023", "Dirk Kuyt": "fb_player_93990", Fernandinho: "fb_player_640", Vitinha: "fb_player_128384",
  Gabi: "fb_player_42039", "Zé Roberto": "fb_player_80364", Michu: "fb_player_105060", "Jóhann Berg Guðmundsson": "fb_player_2790",
  "Hal Robson-Kanu": "fb_player_19168", "Valeri Bojinov": "fb_player_11033",
  "Daler Kuzyayev": "fb_player_1212", "Ahmed Elmohamady": "fb_player_19186", "Ahmed Hegazi": "fb_player_19149", Douglas: "fb_player_50085",
  "Viktor Tsyhankov": "fb_player_2182", "Giannis Fetfatzidis": "fb_player_68192", "Tom Carroll": "fb_player_19184", "Nacho González": "fb_player_51779",
  "McDonald Mariga": "fb_player_91421", "Cata Díaz": "fb_player_113952", "Carlos Gurpegui": "fb_player_116823", Xisco: "fb_player_46668",
  "Tino Costa": "fb_player_6682", Sisi: "fb_player_33701", "Taty Castellanos": "fb_player_50856", "Yegor Filipenko": "fb_player_2304",
  "Zé Castro": "fb_player_41642", "Chory Castro": "fb_player_51576", Cani: "fb_player_105045", "Junior Malanda": "fb_player_114160",
};
const long = (x) => words(x.name).filter((w) => w.length > 1);
const within = (a, b) => long(a).length > 1 && long(a).every((w) => b.tokens.has(w));
const twins = [];
for (const group of Map.groupBy(rows.filter((r) => r.year), (r) => `${r.year},${r.day}`).values()) {
  group.forEach((a, i) => group.slice(0, i).forEach((b) => {
    if (a.nat !== b.nat && !(within(a, b) && within(b, a))) return;
    if (!(a.known === b.known || within(a, b) || within(b, a))) return;
    // Real twins share a surname, a birthday and an initial, never a first name.
    if (a.first.length && b.first.length && !a.first.some((w) => b.first.includes(w))) return;
    const [show, drop] = [a, b].sort((x, z) => Number(z.id.startsWith("fb_wd_")) - Number(x.id.startsWith("fb_wd_")) || long(z).length - long(x).length);
    twins.push([drop.id, show.id]);
  }));
}
/** One man again, but the two sources give birthdays days or months apart: checked one by one. */
const TWINS_BY_HAND = {
  fb_player_105404: "fb_wd_Q531814", // Kaká
  fb_player_32906: "fb_wd_Q314099", // Jô
  fb_player_5983: "fb_wd_Q80132", // Mauro Zárate
  fb_player_1253: "fb_wd_Q818111", // Benoît Costil
  fb_player_114892: "fb_wd_Q310965", // Vince Grella
  fb_player_114818: "fb_wd_Q125538", // Titus Bramble
  fb_player_91249: "fb_wd_Q441437", // Giandomenico Mesto
  fb_player_56232: "fb_wd_Q533643", // Mario Santana
  fb_player_115214: "fb_wd_Q387003", // Sergio Almirón
  fb_player_115381: "fb_wd_Q532928", // Simone Del Nero
  fb_player_115274: "fb_wd_Q954346", // Luciano Siqueira de Oliveira
  fb_player_113797: "fb_wd_Q2383031", // Jérôme Leroy
  fb_player_113887: "fb_wd_Q560510", // Franck Queudrue
  fb_player_20592: "fb_wd_Q3572373", // Yoann Touzghar
  fb_player_286639: "fb_wd_Q109853508", // Bryan Zaragoza
  fb_player_286601: "fb_wd_Q106368588", // Omar El Hilali
  fb_player_296560: "fb_wd_Q107782171", // Jackson Tchatchoua
  // 29 December 2026: one birthday, two names nobody would match by spelling.
  fb_player_47413: "fb_wd_Q611850", // Recio
  fb_player_82437: "fb_player_19975", // Joe Ward
  fb_player_117067: "fb_wd_Q301390", // Xisco Muñoz
  fb_player_2673: "fb_wd_Q313955", // Beto, Portugal keeper
  fb_player_41506: "fb_wd_Q166974", // Edinho, Portugal
  fb_player_266657: "fb_wd_Q99485542", // Savinho
  fb_player_115076: "fb_wd_Q116067", // Philipp Degen
  fb_player_116858: "fb_wd_Q372386", // Riki
  fb_player_19026: "fb_wd_Q26251807", // Luca de la Torre
  fb_player_117011: "fb_wd_Q444408", // Javi Venta
  fb_player_113849: "fb_wd_Q47095", // Kanga Akalé
  fb_player_116940: "fb_wd_Q350232", // Rodolfo Bodipo
  fb_player_354861: "fb_player_327548", // Joseph N'Duquidi
  fb_player_451702: "fb_player_502513", // Amadou Cissé
};
for (const [drop, show] of Object.entries(TWINS_BY_HAND)) if (!twins.some((t) => t[0] === drop)) twins.push([drop, show]);
const main = new Map(twins);

// ── who is known, and by what name ──
const byId = new Map(rows.map((r) => [r.id, r]));
const byYear = Map.groupBy(rows.filter((r) => !main.has(r.id)), (r) => r.year);
const famous = [];
const missed = [];
const taken = new Set();
for (const p of loadPlayers().players.filter((p) => p.fame >= MIN_FAME).sort((a, b) => b.fame - a.fame)) {
  const w = words(p.name);
  const year = byYear.get(p.birthYear) ?? [];
  const same = (x) => x.nat === nation(p.nation);
  let hits = byId.has(`fb_wd_${p.qid}`) ? [byId.get(`fb_wd_${p.qid}`)] : year.filter((x) => w.every((t) => x.tokens.has(t)));
  if (w.length === 1) hits = hits.filter((x) => x.known === w[0] || same(x));
  if (hits.length > 1 && hits.some(same)) hits = hits.filter(same);
  if (hits.length > 1 && hits.some((x) => x.known === w.join(" "))) hits = hits.filter((x) => x.known === w.join(" "));
  // "Dani Alves" stands in the table as "Daniel Alves da Silva", "Joe Hart" as "J. Hart".
  if (!hits.length && w.length > 1) hits = year.filter((x) => same(x) && x.tokens.has(w.at(-1)) && [...x.tokens].some((t) => t !== w.at(-1) && (t.slice(0, 2) === w[0].slice(0, 2) || t === w[0][0])));
  if (hits.length !== 1 && BY_HAND[p.name]) hits = [byId.get(BY_HAND[p.name])];
  const id = hits.length === 1 ? (main.get(hits[0].id) ?? hits[0].id) : null;
  if (!id || taken.has(id)) missed.push(`${p.name} ${p.birthYear} ${p.fame} (${hits.map((h) => h.id).join("+") || 0})`);
  else {
    taken.add(id);
    famous.push([id, p.name, p.fame]);
  }
}

// ── two men, one line in the search ──
/** As convex/lib/playerSearch.ts shows him: "J. Hart" is Joe Hart. */
const shown = (r) => (/^\p{Lu}\.?\s+\S/u.test(r.name) && r.firstName.trim() && r.lastName.trim() ? `${r.firstName.trim().split(/\s+/)[0]} ${r.lastName.trim()}` : r.name);
const knownAs = new Map(famous.map(([id, name]) => [id, name]));
const namesakes = [...Map.groupBy(rows.filter((r) => !main.has(r.id) && r.nat), (r) => `${fold(knownAs.get(r.id) ?? shown(r))}|${r.nat}`).values()]
  .filter((g) => g.length > 1)
  .map((g) => g.map((r) => r.id));

const list = (l) => l.map((x) => JSON.stringify(x)).join(",\n");
writeFileSync(new URL("../convex/data/gridPeople.json", import.meta.url), `{"twins":[\n${list(twins)}\n],"famous":[\n${list(famous)}\n],"namesakes":[\n${list(namesakes)}\n]}\n`);
console.log(`${twins.length} men with two rows; ${famous.length} famous rows; ${missed.length} not found or not told apart:`);
console.log(`${namesakes.length} names with several men of one country, ${Math.max(...namesakes.map((g) => g.length))} at most`);
console.log(missed.slice(0, 60).join(", "));
console.log("player to player:", twins.filter((t) => t.every((x) => x.startsWith("fb_player"))).map((t) => t.map((x) => `${byId.get(x).name}/${byId.get(x).firstName}`).join(" = ")).join("; "));
