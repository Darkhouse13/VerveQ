/**
 * Three boxes of a football grid to tap, on the pages that list grid answers.
 *
 * People arrive here from a search for one box of somebody's grid; in the 60
 * days before 2026-12-25 about one in fifty went on to a game past a plain
 * "Play the football grid" button. This lets them play before they decide.
 *
 * Radio buttons and CSS only: it answers with the first paint, before the app
 * has loaded and without it. `data-nosnippet` keeps the wrong names out of
 * search results and answer engines.
 */
import { cta, esc, slugify } from "../lib.mjs";

const T = {
  en: { tag: "Your turn", q: (a, b) => `Who played for ${a} and ${b}?`, yes: "Yes.", no: "No, it's him.", play: "Play a whole grid", more: "A grid is nine boxes like these." },
  fr: { tag: "À toi", q: (a, b) => `Qui a joué ${a} et ${b} ?`, yes: "Oui.", no: "Non, c'est lui.", play: "Jouer une grille entière", more: "Une grille, c'est neuf cases comme celles-ci." },
  es: { tag: "Te toca", q: (a, b) => `¿Quién jugó ${a} y ${b}?`, yes: "Sí.", no: "No, es él.", play: "Jugar una cuadrícula entera", more: "Una cuadrícula son nueve casillas como estas." },
};

/** A number that depends only on the text: the same page keeps the same boxes. */
export function seedOf(text) {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.codePointAt(0), 16777619) >>> 0;
  return h;
}

/** `at` words a club for the question ("au PSG"), `years` the spells for the proof. */
export function tryGrid({ path, lang = "en", ref = "seo_wpf", clubs = [], boxes, at = (club) => club, years = (text) => text }) {
  const t = T[lang];
  // The first grid has the clubs of the page on it (convex/lib/gridWanted.ts).
  const play = cta(`/verve-grid?ref=${ref}${clubs.length ? `&with=${clubs.join(",")}` : ""}`, t.play);
  if (boxes.length < 3) return play;
  const questions = boxes.slice(0, 3).map((x, i) => {
    const names = [{ name: x.right.name, right: true }, ...x.wrong.map((name) => ({ name, right: false }))]
      .sort((m, n) => seedOf(`${path}${i}${m.name}`) - seedOf(`${path}${i}${n.name}`));
    const proof = `${x.right.name}${lang === "fr" ? " " : ""}: ${x.a} ${years(x.right.a)}, ${x.b} ${years(x.right.b)}.`;
    return `<fieldset><legend>${esc(t.q(at(x.a), at(x.b)))}</legend>
<div class="o">${names.map((n) => `<label${n.right ? ' class="r"' : ""}><input type="radio" name="try${i}" />${esc(n.name)}</label>`).join("")}</div>
<p aria-live="polite"><span><b class="y">${esc(t.yes)}</b><b class="n">${esc(t.no)}</b> ${esc(proof)}</span></p></fieldset>`;
  });
  return `<section class="seo-try" data-nosnippet aria-label="${esc(t.tag)}"><strong class="t">${esc(t.tag)}</strong>
${questions.join("\n")}
<p class="m">${esc(t.more)}</p></section>
${play}`;
}

/**
 * What the boxes are made from: per pair of clubs the known men who played for
 * both, and per club the known men who never played for another one. Only men
 * from the games' own careers, where every club any source names is on file.
 */
export function boxSource(players, slugs, minFame = 40) {
  // Two men called Rafinha: a name that means both is no fair question.
  const named = new Map();
  for (const p of players) named.set(slugify(p.name), (named.get(slugify(p.name)) ?? 0) + 1);
  const men = players.filter((p) => p.everyClub && (p.fame ?? 0) >= minFame && named.get(slugify(p.name)) === 1).sort((a, b) => b.fame - a.fame || a.name.localeCompare(b.name));
  const pairs = new Map();
  const names = new Map();
  for (const p of men) {
    const clubs = p.clubs.filter((c) => slugs.has(c.slug) && c.spellText && !c.spellText.includes("?"));
    for (const c of clubs) names.set(c.slug, c.name);
    for (const a of clubs) for (const b of clubs) {
      if (a.slug >= b.slug) continue;
      const key = `${a.slug}|${b.slug}`;
      if (!pairs.has(key)) pairs.set(key, []);
      pairs.get(key).push({ name: p.name, fame: p.fame, years: { [a.slug]: a.spellText, [b.slug]: b.spellText } });
    }
  }
  return {
    pairs,
    nameOf: (slug) => names.get(slug),
    only: (slug, other) => men.filter((p) => p.clubs.some((c) => c.slug === slug) && !p.everyClub.has(other) && !p.clubs.some((c) => c.slug === other)),
  };
}

/** Three boxes for a page about these clubs (well-known ones where a club has too few), easiest first, no man twice. */
export function pickBoxes({ path, clubs = [], source }) {
  const all = [...source.pairs]
    .map(([key, rows]) => ({ clubs: key.split("|"), rows, fame: rows[0].fame }))
    // Not the pair the page itself answers.
    .filter((f) => !f.clubs.every((c) => clubs.includes(c)))
    .sort((x, y) => y.fame - x.fame || x.clubs.join().localeCompare(y.clubs.join()));
  const mix = (list) => list.sort((x, y) => seedOf(path + x.clubs) - seedOf(path + y.clubs));
  const about = (f) => f.clubs.some((c) => clubs.includes(c));
  const found = [...mix(all.filter(about).slice(0, 14)), ...mix(all.filter((f) => !about(f)).slice(0, 40))];
  const used = new Set();
  const out = [];
  for (const f of found) {
    const [a, b] = f.clubs.includes(clubs[0]) && f.clubs[0] !== clubs[0] ? [f.clubs[1], f.clubs[0]] : f.clubs;
    const right = f.rows.find((r) => !used.has(r.name));
    if (!right) continue;
    const wrong = [];
    for (const [slug, other] of [[a, b], [b, a]]) {
      const list = source.only(slug, other).filter((p) => !used.has(p.name) && !wrong.includes(p.name)).slice(0, 10);
      if (list.length) wrong.push(list[seedOf(path + slug + other) % list.length].name);
    }
    if (wrong.length < 2) continue;
    for (const name of [right.name, ...wrong]) used.add(name);
    out.push({ a, b, fame: right.fame, right: { name: right.name, a: right.years[a], b: right.years[b] }, wrong });
    if (out.length === 3) break;
  }
  return out.sort((x, y) => y.fame - x.fame).map((x) => ({ ...x, a: source.nameOf(x.a), b: source.nameOf(x.b) }));
}
