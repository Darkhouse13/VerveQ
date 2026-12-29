/**
 * "Any two clubs": the finder on the grid answer pages. People come here with
 * one box of somebody's nine-box grid, and we have a page for some 650 boxes;
 * this answers every other one too, from the same careers.
 *
 * The build writes /grid-finder/index.json (clubs, countries, which boxes have
 * a page) and one small file per club; src/lib/boxFinder.ts reads two of them
 * per answer. One file with everybody would be 400 KB on a phone.
 */
import { esc, slugify } from "./lib.mjs";

export const FINDER_DIR = "grid-finder";
/** A club with fewer of our players would answer "nobody" where somebody did. */
export const FINDER_CLUB_MIN = 10;

/** What people type for a club, beside its name here. */
const CLUB_WORDS = {
  "manchester-united": ["Man Utd", "Man United", "MUFC"],
  "manchester-city": ["Man City", "MCFC"],
  "paris-saint-germain": ["PSG", "Paris SG"],
  tottenham: ["Spurs", "Tottenham Hotspur"],
  "bayern-munich": ["Bayern München", "FC Bayern"],
  barcelona: ["Barça", "FC Barcelona", "FCB"],
  "atletico-madrid": ["Atleti"],
  juventus: ["Juve"],
  "inter-milan": ["Internazionale"],
  "ac-milan": ["Milan"],
  "borussia-dortmund": ["BVB"],
  marseille: ["Olympique de Marseille", "OM"],
  lyon: ["Olympique Lyonnais", "OL"],
  "west-ham": ["West Ham United"],
  newcastle: ["Newcastle United", "NUFC"],
  "aston-villa": ["AVFC"],
  psv: ["PSV Eindhoven"],
};
const COUNTRY_WORDS = {
  "United States": ["USA", "US", "America"],
  Netherlands: ["Holland"],
  "Republic of Ireland": ["Ireland", "Eire"],
  Turkey: ["Türkiye"],
  "Ivory Coast": ["Côte d'Ivoire"],
  "Czech Republic": ["Czechia"],
  "South Korea": ["Korea"],
  "DR Congo": ["Congo DR", "Zaire"],
  "United Arab Emirates": ["UAE"],
  "Bosnia and Herzegovina": ["Bosnia"],
  "North Macedonia": ["Macedonia"],
};

/** `players` as loadPlayers() gives them, `boxes` the "a-and-b" of the pages that exist. */
export function finderFiles(players, boxes) {
  const clubs = new Map();
  for (const p of players) for (const c of p.clubs) {
    const club = clubs.get(c.slug) ?? { name: c.name, rows: [] };
    club.rows.push([Number(p.qid?.slice(1)) || p.id, p.name, p.nation ?? "", c.spellText || "", p.fame ?? 0]);
    clubs.set(c.slug, club);
  }
  const kept = [...clubs].filter(([, c]) => c.rows.length >= FINDER_CLUB_MIN).sort((a, b) => b[1].rows.length - a[1].rows.length || a[0].localeCompare(b[0]));
  const men = new Set(kept.flatMap(([, c]) => c.rows.map((r) => r[0])));
  const countries = new Map();
  for (const [, c] of kept) for (const r of c.rows) if (r[2]) countries.set(r[2], (countries.get(r[2]) ?? new Set()).add(r[0]));
  const files = new Map();
  files.set("index.json", {
    players: men.size,
    clubs: kept.map(([slug, c]) => [slug, c.name, c.rows.length, ...(CLUB_WORDS[slug] ?? [])]),
    countries: [...countries].sort((a, b) => b[1].size - a[1].size || a[0].localeCompare(b[0])).map(([name, set]) => [slugify(name), name, set.size, ...(COUNTRY_WORDS[name] ?? [])]),
    pages: boxes,
  });
  // Best known first: the order they are shown in.
  for (const [slug, c] of kept) files.set(`${slug}.json`, c.rows.sort((a, b) => b[4] - a[4] || a[1].localeCompare(b[1])));
  return { files, players: men.size, clubs: kept.length, countries: countries.size };
}

/** The form. Without the app it leads to the finder's own page, which reads `a` and `b`. */
export function finderForm({ title = "Another box to fill?", club = "" } = {}) {
  const field = (name, label, value, hint) =>
    `<label>${esc(label)}<input name="${name}" type="text" value="${esc(value)}" placeholder="${esc(hint)}" autocomplete="off" autocapitalize="words" autocorrect="off" spellcheck="false" enterkeyhint="go" /></label>`;
  return `<form class="seo-find" action="/who-played-for/" data-nosnippet aria-label="Find who fits a box">
<strong class="t">${esc(title)}</strong>
<div class="f">${field("a", "Club", club, "Chelsea")}${field("b", "Other club or country", "", "Roma or Italy")}</div>
<div class="out" aria-live="polite"></div></form>`;
}
