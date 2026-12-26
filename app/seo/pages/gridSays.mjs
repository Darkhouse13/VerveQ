/**
 * What people really answer in a box of our football grid, for the pages that
 * list that box's answers: the safe name, the rare one, and who nobody said.
 *
 * seo/gridAnswers.json holds totals only, from right answers in VerveGrid
 * (tools/grid-answers.py): a person counts once per name, and a box is left out
 * below ten people. It is refreshed by hand, so the text says which months.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { esc, slugify } from "../lib.mjs";

const DATA = JSON.parse(readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../gridAnswers.json"), "utf8"));
/** Fewer than this and "most people" would be a big word. */
export const MIN_PEOPLE = 10;

/** The grid's own spelling of a side, where it isn't the pages'. */
const SIDE = { "bayern-munchen": "bayern-munich", inter: "inter-milan", "as-roma": "roma", "sporting-cp-lisbon": "sporting-cp" };
const side = (label) => SIDE[slugify(label)] ?? slugify(label);
const byKey = new Map(Object.entries(DATA.boxes).map(([k, v]) => [k.split("|").map(side).sort().join("|"), v]));
/** The grid's row for a player, by the name and fame the pages use (scripts/buildGridPeople.mjs). */
const { famous } = JSON.parse(readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../convex/data/gridPeople.json"), "utf8"));
const rowOf = new Map();
for (const [id, name, fame] of famous) rowOf.set(`${name}|${fame}`, rowOf.has(`${name}|${fame}`) ? null : id);
const month = (day) => new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));

const words = (name) => slugify(name).split("-");
/** "R. Lukaku", "Axel Lambert Witsel": every word of the shorter name is in the longer one, an initial counting for a first name. */
function samePerson(a, b) {
  const [x, y] = [words(a), words(b)].sort((m, n) => m.length - n.length);
  if (x.join() === y.join()) return true;
  if (x.length < 2 && x[0].length < 4) return false;
  return x.every((w, i) => y.some((v, k) => v === w || (i === 0 && k === 0 && (w.length === 1 || v.length === 1) && v[0] === w[0])));
}

/** `list` = the players on the page. Null when too few people have filled the box. */
export function gridAnswersFor(slugA, slugB, list) {
  const box = byKey.get([slugA, slugB].sort().join("|"));
  if (!box || box.people < MIN_PEOPLE) return null;
  const found = box.picks.map(([name, id, n]) => {
    const exact = list.filter((p) => id === `fb_wd_${p.qid}` || id === rowOf.get(`${p.name}|${p.fame}`));
    const same = exact.length ? exact : list.filter((p) => samePerson(p.name, name));
    return { grid: name, name: same.length === 1 ? same[0].name : null, n };
  });
  const lost = found.filter((p) => !p.name);
  const picks = found.filter((p) => p.name);
  // The usual answer is the headline: without it there is nothing to say.
  if (picks.length < 2 || found[0].name === null || picks[0].n === picks[1].n || new Set(picks.map((p) => p.name)).size < picks.length) return null;
  const said = new Set(picks.map((p) => p.name));
  // "Nobody said him" only when every answer given is accounted for, and only of men the grid itself knows.
  const unsaid = lost.length ? [] : list.filter((p) => !said.has(p.name) && rowOf.get(`${p.name}|${p.fame}`)).sort((a, b) => (b.fame ?? 0) - (a.fame ?? 0)).map((p) => p.name);
  return { people: box.people, picks, unsaid, lost: lost.map((p) => p.grid) };
}

export const gridBoxKeys = () => [...byKey.keys()];

/** `box` = the two sides as people say them, e.g. "Portugal × Juventus". */
export function gridSays(says, box) {
  if (!says) return "";
  const [top, ...rest] = says.picks;
  const next = rest.filter((p) => p.n > 1).slice(0, 4);
  return `<h2>What people answer in our football grid</h2>
<p><strong>${says.people} people</strong> have filled the ${esc(box)} box in VerveQ's grid. The most common answer is <strong>${esc(top.name)}</strong>: ${top.n} of the ${says.people} gave it.</p>
${next.length ? `<ol><li><strong>${esc(top.name)}</strong>: ${top.n} people</li>${next.map((p) => `<li><strong>${esc(p.name)}</strong>: ${p.n} people</li>`).join("")}</ol>` : ""}
${says.unsaid.length ? `<p>Want a rare one? Nobody has said ${esc(says.unsaid.slice(0, 3).join(", ").replace(/, ([^,]*)$/, " or $1"))} yet.</p>` : ""}
<p class="seo-note">Right answers only, ${month(DATA.since)} to ${month(DATA.until)}. Each person counts once per name, and may have given more than one.</p>`;
}

/** The same in one sentence, for the question about this box. */
export function gridSaysLine(says) {
  if (!says) return "";
  const rare = says.unsaid[0];
  return ` In VerveQ's own grid the most common answer is ${says.picks[0].name}, given by ${says.picks[0].n} of ${says.people} people${rare ? `; nobody has said ${rare} yet` : ""}.`;
}
