/**
 * "Who played for both clubs" in French and Spanish: a small set of full lists
 * for the club pairs people look up and nobody covers in their own language
 * (research/search-2026-12/02-languages.md).
 *
 *  - /fr/joueurs/<club>-<club>/     French clubs
 *  - /es/jugadores/<club>-y-<club>/ Argentine, Mexican and Spanish clubs
 *
 * seo/clubPairs.json holds only players two sources agree on: Wikidata, and the
 * career table of the player's own Wikipedia article (first teams only). The
 * pages say when it was checked and that a few names can still be missing.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { breadcrumbLd, cta, esc, faqLd, faqSection, linkGrid, listJoin, ORIGIN } from "../lib.mjs";
import { loadPlayers } from "../data.mjs";
import { DAILY_GROUPS } from "./dailies.mjs";
import { boxSource, pickBoxes, tryGrid } from "./tryGrid.mjs";

const DATA = JSON.parse(readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../clubPairs.json"), "utf8"));

/** A list shorter than this answers nothing a search result doesn't already show. */
const MIN = 8;

const CLUBS = {
  psg: { name: "PSG", at: "au PSG" }, marseille: { name: "Marseille", at: "à l'OM", slug: "marseille" }, lyon: { name: "Lyon" }, monaco: { name: "Monaco" },
  lille: { name: "Lille" }, lens: { name: "Lens" }, rennes: { name: "Rennes" }, nice: { name: "Nice" }, nantes: { name: "Nantes" }, "saint-etienne": { name: "Saint-Étienne" },
  bordeaux: { name: "Bordeaux" }, strasbourg: { name: "Strasbourg" }, auxerre: { name: "Auxerre" }, montpellier: { name: "Montpellier" }, toulouse: { name: "Toulouse" }, metz: { name: "Metz" },
  "boca-juniors": { name: "Boca", slug: "boca" }, "river-plate": { name: "River", slug: "river" }, "racing-club": { name: "Racing", slug: "racing" }, independiente: { name: "Independiente" },
  "san-lorenzo": { name: "San Lorenzo" }, estudiantes: { name: "Estudiantes" }, velez: { name: "Vélez" }, "rosario-central": { name: "Rosario Central" }, newells: { name: "Newell's" },
  chivas: { name: "Chivas" }, "club-america": { name: "América", slug: "america" }, "cruz-azul": { name: "Cruz Azul" }, pumas: { name: "Pumas" }, monterrey: { name: "Monterrey" }, tigres: { name: "Tigres" }, pachuca: { name: "Pachuca" },
  "real-madrid": { name: "Real Madrid", at: "en el Real Madrid" }, barcelona: { name: "Barcelona", at: "en el Barcelona" }, atletico: { name: "Atlético", at: "en el Atlético" }, sevilla: { name: "Sevilla", at: "en el Sevilla" }, valencia: { name: "Valencia", at: "en el Valencia" }, betis: { name: "Betis", at: "en el Betis" },
};

const GROUPS = [
  { lang: "fr", id: "fr", clubs: "psg marseille lyon monaco lille lens rennes nice nantes saint-etienne bordeaux strasbourg auxerre montpellier toulouse metz".split(" ") },
  { lang: "es", id: "ar", clubs: "boca-juniors river-plate racing-club independiente san-lorenzo estudiantes velez rosario-central newells".split(" ") },
  { lang: "es", id: "mx", clubs: "chivas club-america cruz-azul pumas monterrey tigres pachuca".split(" ") },
  { lang: "es", id: "es", clubs: "real-madrid barcelona atletico sevilla valencia betis".split(" ") },
];

/** "passés par le PSG", "River e Independiente". */
const by = (name) => (name === "PSG" ? "le PSG" : name);
const y = (next) => (/^h?i(?![ae])/i.test(next) ? "e" : "y");

const T = {
  fr: {
    and: "et", hub: { name: "Joueurs passés par deux clubs", path: "/fr/joueurs/" }, path: (a, b) => `/fr/joueurs/${a}-${b}/`, at: (c) => `à ${c}`,
    title: (a, b, n) => `Joueurs passés par ${by(a)} et ${b} : ${n} noms | VerveQ`,
    short: (a, b, n) => `${by(a)} et ${b} : ${n} joueurs en commun`,
    h1: (a, b) => `Ils ont joué ${a === "PSG" ? "au" : "à"} ${a} et à ${b}`,
    desc: (a, b, n, top) => `${n} joueurs passés par ${by(a)} et ${b}, avec leurs années dans chaque club : ${top}.`,
    lede: (A, B, n, top) => `<strong>${n} joueurs au moins ont porté le maillot en équipe première ${A} et ${B}.</strong> Les plus connus : ${top}.`,
    listHead: (n) => `Les ${n} joueurs`, cols: ["Joueur"],
    direct: "Passés directement de l'un à l'autre", directText: (l) => `${l} ont quitté un club pour rejoindre l'autre dans la foulée.`, directOne: (l) => `${l} a quitté un club pour rejoindre l'autre dans la foulée.`,
    q: (A, B) => `Qui a joué ${A} et ${B} ?`, a: (top, n) => `Au moins ${n} joueurs, dont ${top}.`,
    qLast: (a, b) => `Quel est le dernier joueur passé par ${by(a)} et ${b} ?`, aLast: (r, a, b) => `${r.name} : ${a} ${r.a}, ${b} ${r.b}.`,
    qRare: (a, b) => `Quel joueur citer pour ${a} × ${b} dans une grille de foot ?`, aRare: (known, rare) => `${known} est la réponse la plus connue. Pour une réponse rare, essaie ${rare}.`,
    source: (d) => `Vérifié le ${d}. Chaque nom figure à la fois dans Wikidata et dans le tableau de carrière de sa page Wikipédia. Équipes premières uniquement, sans les équipes de jeunes ni les réserves. Un nom peut encore manquer.`,
    play: "Jouer à Club oublié", playText: "Tu en avais trouvé combien ? Dans Club oublié, tu cites un club par joueur, et le plus rare rapporte le plus.", faq: "Questions fréquentes", more: "D'autres paires de clubs", all: "Toutes les paires",
    count: (n) => `${n} joueurs`,
    hubTitle: "Joueurs passés par deux clubs : les listes | VerveQ", hubH1: "Ils ont joué dans les deux clubs", hubLede: (n) => `<strong>Qui a joué à la fois au PSG et à l'OM, à Lens et à Auxerre ?</strong> Voici ${n} paires de clubs français, avec tous les joueurs que nous avons pu vérifier et leurs années dans chaque club.`,
    hubDesc: "Les joueurs passés par deux clubs français, paire par paire : PSG et Marseille, Lens et Lille, Lyon et Saint-Étienne. Listes vérifiées, avec les années.",
    heads: { fr: "Clubs français" },
  },
  es: {
    and: "y", hub: { name: "Jugadores de dos clubes", path: "/es/jugadores/" }, path: (a, b) => `/es/jugadores/${a}-y-${b}/`, at: (c) => `en ${c}`,
    title: (a, b, n) => `Jugadores que jugaron en ${a} ${y(b)} ${b}: ${n} nombres | VerveQ`,
    short: (a, b, n) => `Jugaron en ${a} ${y(b)} ${b}: ${n} nombres`,
    h1: (a, b) => `Jugadores que jugaron en ${a} ${y(b)} ${b}`,
    desc: (a, b, n, top) => `${n} futbolistas que jugaron en ${a} ${y(b)} ${b}, con sus años en cada club: ${top}.`,
    lede: (A, B, n, top) => `<strong>Al menos ${n} futbolistas jugaron con el primer equipo ${A} y ${B}.</strong> Los más conocidos: ${top}.`,
    listHead: (n) => `Los ${n} jugadores`, cols: ["Jugador"],
    direct: "Pasaron directamente de uno a otro", directText: (l) => `${l} dejaron un club y ficharon por el otro acto seguido.`, directOne: (l) => `${l} dejó un club y fichó por el otro acto seguido.`,
    q: (A, B) => `¿Quién jugó ${A} y ${B}?`, a: (top, n) => `Al menos ${n} futbolistas, entre ellos ${top}.`,
    qLast: (a, b) => `¿Quién es el último que jugó en ${a} ${y(b)} ${b}?`, aLast: (r, a, b) => `${r.name}: ${a} ${r.a}, ${b} ${r.b}.`,
    qRare: (a, b) => `¿Qué jugador sirve para ${a} × ${b} en un tres en raya de fútbol?`, aRare: (known, rare) => `${known} es la respuesta más conocida. Para una rara, prueba con ${rare}.`,
    source: (d) => `Comprobado el ${d}. Cada nombre aparece a la vez en Wikidata y en la tabla de su carrera en Wikipedia. Solo primeros equipos, sin juveniles ni filiales. Todavía puede faltar algún nombre.`,
    play: "Jugar a Club olvidado", playText: "¿Cuántos habías acertado? En Club olvidado dices un club por jugador, y el más raro puntúa más.", faq: "Preguntas frecuentes", more: "Más parejas de clubes", all: "Todas las parejas",
    count: (n) => `${n} jugadores`,
    hubTitle: "Jugadores que jugaron en dos clubes rivales: listas | VerveQ", hubH1: "Jugaron en los dos clubes", hubLede: (n) => `<strong>¿Quién jugó en Boca y en River, en Chivas y en América?</strong> Aquí tienes ${n} parejas de clubes de Argentina, México y España, con todos los jugadores que hemos podido comprobar y sus años en cada club.`,
    hubDesc: "Futbolistas que jugaron en dos clubes, pareja por pareja: Boca y River, Chivas y América, Real Madrid y Barcelona. Listas comprobadas, con los años.",
    heads: { ar: "Argentina", mx: "México", es: "España" },
  },
};

const slugOf = (c) => CLUBS[c].slug ?? c;
const atOf = (c, lang) => CLUBS[c].at ?? T[lang].at(CLUBS[c].name);
/** French and Spanish join the last item with their own word ("y" becomes "e" before an i sound). */
const join = (items, lang) => {
  if (lang === "en" || items.length < 2) return listJoin(items);
  const last = items[items.length - 1];
  const word = lang === "es" ? y(last) : T[lang].and;
  return `${items.slice(0, -1).join(", ")} ${word} ${last}`;
};
const firstYear = (s) => Number(s.match(/\d{4}/)?.[0] ?? 0);
/** "2025–" reads as "depuis 2025". */
const span = (s, lang) => s.replace(/(\d{4})–$/, lang === "fr" ? "depuis $1" : "desde $1");
/** A line may break between spells, never inside one. */
const years = (s, lang) => span(s, lang).split(", ").map((x) => `<span class="seo-keep">${esc(x)}</span>`).join(", ");
const lastYear = (s) => (/[–-]\s*$/.test(s) ? 9999 : Number(s.match(/\d{4}/g)?.at(-1) ?? 0));

/** One club's last year is the other's first: he went straight across. */
function direct(r) {
  const spells = (s) => s.split(", ").map((x) => [firstYear(x), lastYear(x)]).filter(([s0]) => s0);
  return spells(r.a).some(([s, e]) => spells(r.b).some(([s2, e2]) => (e === s2 && s < s2) || (e2 === s && s2 < s)));
}

/** The same clubs under the names the games' careers use, where they differ. */
const IN_GAMES = {
  psg: "paris-saint-germain", velez: "velez-sarsfield", newells: "newells-old-boys", estudiantes: "estudiantes-de-la-plata", "san-lorenzo": "san-lorenzo-de-almagro",
  chivas: "guadalajara", pumas: "pumas-unam", tigres: "tigres-uanl", atletico: "atletico-madrid", betis: "real-betis",
};
const inGames = (c) => IN_GAMES[c] ?? c;

/** Three boxes to tap (tryGrid.mjs), between clubs of the page's own language. */
function boxesFor(lang) {
  const ids = GROUPS.filter((g) => g.lang === lang).flatMap((g) => g.clubs);
  const idOf = new Map(ids.map((c) => [inGames(c), c]));
  const source = { ...boxSource(loadPlayers().players, new Set(idOf.keys()), 30), nameOf: (slug) => CLUBS[idOf.get(slug)].name };
  const at = new Map(ids.map((c) => [CLUBS[c].name, atOf(c, lang)]));
  return (path, clubs) => tryGrid({ path, lang, ref: `seo_pair_${lang}`, clubs: clubs.map(inGames), boxes: pickBoxes({ path, clubs: clubs.map(inGames), source }), at: (name) => at.get(name), years: (text) => text.replace(/(\d{4})–present/g, lang === "fr" ? "depuis $1" : "desde $1").replace(/from (\d{4})/g, lang === "fr" ? "dès $1" : "desde $1") });
}

export function buildPairPages() {
  const tryFor = { fr: boxesFor("fr"), es: boxesFor("es") };
  const day = (lang) => new Intl.DateTimeFormat(lang, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${DATA.checked}T00:00:00Z`));
  const made = [];
  for (const g of GROUPS) {
    const t = T[g.lang];
    for (const [key, list] of Object.entries(DATA.pairs)) {
      const [ca, cb] = key.split("/");
      if (!g.clubs.includes(ca) || !g.clubs.includes(cb) || list.length < MIN) continue;
      const rows = list
        .map(([names, links, a, b]) => ({ name: names[g.lang] ?? names.en, links, a, b }))
        .sort((x, y) => Math.min(lastYear(y.a), lastYear(y.b)) - Math.min(lastYear(x.a), lastYear(x.b)) || y.links - x.links);
      made.push({ g, t, ca, cb, rows, path: t.path(slugOf(ca), slugOf(cb)), label: join([CLUBS[ca].name, CLUBS[cb].name], g.lang) });
    }
  }
  const pages = made.map(({ g, t, ca, cb, rows, path, label }) => {
    const { lang } = g;
    const [a, b, A, B] = [CLUBS[ca].name, CLUBS[cb].name, atOf(ca, lang), atOf(cb, lang)];
    const known = [...rows].sort((x, y) => y.links - x.links);
    const names = (k) => join(known.slice(0, k).map((r) => r.name), lang);
    const latest = [...rows].sort((x, y) => Math.max(firstYear(y.a.split(", ").at(-1)), firstYear(y.b.split(", ").at(-1))) - Math.max(firstYear(x.a.split(", ").at(-1)), firstYear(x.b.split(", ").at(-1))))[0];
    const moved = known.filter(direct).slice(0, 8);
    const faqs = [
      { q: t.q(A, B), a: t.a(names(5), rows.length) },
      { q: t.qLast(a, b), a: t.aLast({ ...latest, a: span(latest.a, lang), b: span(latest.b, lang) }, a, b) },
      { q: t.qRare(a, b), a: t.aRare(known[0].name, known[Math.floor(known.length * 0.7)].name) },
    ];
    const near = made
      .filter((m) => m.g.lang === lang && m.path !== path && m.g.id === g.id)
      .sort((x, y) => shared(y) - shared(x) || y.rows.length - x.rows.length)
      .slice(0, 8);
    function shared(m) {
      return Number([ca, cb].includes(m.ca) || [ca, cb].includes(m.cb));
    }
    const crumbs = [{ name: "VerveQ", path: "/" }, t.hub, { name: label, path }];
    const title = t.title(a, b, rows.length);
    return {
      path,
      lang,
      title: [title, title.replace(" | VerveQ", ""), t.short(a, b, rows.length)].find((x) => x.length <= 60),
      // As many names as fit, never one cut short.
      description: [3, 2, 1].map((k) => t.desc(a, b, rows.length, names(k))).find((d) => d.length <= 158) ?? t.lede(A, B, rows.length, names(1)),
      ogType: "article",
      lastmod: DATA.checked,
      breadcrumbs: crumbs,
      jsonLd: [
        breadcrumbLd(crumbs),
        faqLd(faqs),
        {
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: t.h1(a, b),
          url: `${ORIGIN}${path}`,
          numberOfItems: rows.length,
          itemListElement: rows.map((r, i) => ({ "@type": "ListItem", position: i + 1, name: r.name })),
        },
      ],
      body: `<h1>${esc(t.h1(a, b))}</h1>
<p class="seo-lede">${t.lede(esc(A), esc(B), rows.length, esc(names(5)))}</p>
${tryFor[lang](path, [ca, cb])}
<h2>${esc(t.listHead(rows.length))}</h2>
<table class="seo-fit"><thead><tr><th>${esc(t.cols[0])}</th><th>${esc(a)}</th><th>${esc(b)}</th></tr></thead><tbody>${rows
        .map((r) => `<tr><td><strong>${esc(r.name)}</strong></td><td>${years(r.a, lang)}</td><td>${years(r.b, lang)}</td></tr>`)
        .join("")}</tbody></table>
<p>${esc(t.source(day(lang)))}</p>
${moved.length ? `<h2>${esc(t.direct)}</h2>\n<p>${esc((moved.length === 1 ? t.directOne : t.directText)(join(moved.map((r) => r.name), lang)))}</p>` : ""}
<p>${esc(t.playText)}</p>
${cta(`/forgotten-club?ref=seo_pair_${lang}`, t.play, { secondary: true })}
${faqSection(faqs, t.faq)}
<h2>${esc(t.more)}</h2>
${linkGrid([...near.map((m) => ({ href: m.path, label: m.label, note: t.count(m.rows.length) })), { href: t.hub.path, label: t.all }])}`,
    };
  });
  for (const lang of ["fr", "es"]) {
    const t = T[lang];
    const own = made.filter((m) => m.g.lang === lang);
    const crumbs = [{ name: "VerveQ", path: "/" }, t.hub];
    pages.push({
      path: t.hub.path,
      lang,
      title: t.hubTitle,
      description: t.hubDesc,
      lastmod: DATA.checked,
      breadcrumbs: crumbs,
      jsonLd: [breadcrumbLd(crumbs)],
      body: `<h1>${esc(t.hubH1)}</h1>
<p class="seo-lede">${t.hubLede(own.length)}</p>
${tryFor[lang](t.hub.path, [])}
${GROUPS.filter((g) => g.lang === lang)
  .map((g) => `<h2>${esc(t.heads[g.id])}</h2>\n${linkGrid(own.filter((m) => m.g === g).sort((x, y) => y.rows.length - x.rows.length).map((m) => ({ href: m.path, label: m.label, note: t.count(m.rows.length) })))}`)
  .join("\n")}
<p>${esc(t.source(day(lang)))}</p>
${cta(`/forgotten-club?ref=seo_pairs_${lang}`, t.play, { secondary: true })}
${linkGrid([{ href: DAILY_GROUPS.forgotten[lang], label: lang === "fr" ? "Club oublié : les règles" : "Club olvidado: las reglas" }])}`,
    });
  }
  return pages;
}
