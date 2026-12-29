/**
 * Programmatic pages built from the sourced player facts:
 *  - /who-played-for/<club>-and-<club>/      (football grid club × club answers)
 *  - /who-played-for/<club>-and-<country>/   (club × nationality answers)
 *  - /who-played-for/<club>/                 (club hub linking its pairs)
 *  - /career-path-quiz/<set>/                (10 career paths, answers hidden)
 *
 * Every list is framed as "in VerveQ's database": the pages are honest about
 * being a curated set, not an exhaustive register of every player ever.
 */
import { TOPICS } from "./quizArchive.mjs";
import { careerQuestions, clubRoutes, pickTen, questionsPerClub, routesSection } from "./careerPick.mjs";
import { pickQuiz } from "./quizPick.mjs";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gridAnswersFor, gridSays, gridSaysLine } from "./gridSays.mjs";
import { boxSource, pickBoxes, tryGrid } from "./tryGrid.mjs";
import { finderFiles, finderForm } from "../gridFinder.mjs";
import { breadcrumbLd, cta, esc, faqLd, faqSection, linkGrid, listJoin, slugify, ORIGIN } from "../lib.mjs";
import { loadPlayers, readGames, readMore } from "../data.mjs";

const HOME = { name: "VerveQ", path: "/" };
const WPF = { name: "Who played for", path: "/who-played-for/" };
const CPQ = { name: "Career path quiz", path: "/career-path-quiz/" };

export const PAIR_MIN = 6;
export const NATION_MIN = 5;
const CLUB_HUB_MIN = 23;
/**
 * Shorter lists stay on the site for grid players but out of search: a page
 * that names six of many adds little, and hundreds of them weigh on the rest.
 */
const INDEX_MIN = 8;
/**
 * Lists our quizzes hardly cover still earn a page when people would look for
 * them: big clubs, enough players, and enough of them well known. Derbies count
 * whoever crossed over.
 */
const BIG_MIN = 12;
const KNOWN_FAME = 45;
const KNOWN_MIN = 6;
/**
 * Pairs to show on other pages: the most players a fan can name in both, no club
 * more than twice. By sheer count it was Valencia and its own reserve side.
 */
export function bestKnownPairs(pairs, most = 2) {
  const shown = new Map();
  return [...pairs]
    .sort((a, b) => b.known - a.known || b.count - a.count)
    .filter(({ clubs }) => {
      if (clubs.some((c) => (shown.get(c) ?? 0) >= most)) return false;
      for (const c of clubs) shown.set(c, (shown.get(c) ?? 0) + 1);
      return true;
    });
}

const wellKnown = (list) => list.length >= BIG_MIN && list.filter((p) => (p.fame ?? 0) >= KNOWN_FAME).length >= KNOWN_MIN;
export const DERBIES = new Set([
  "atletico-madrid|real-madrid", "manchester-city|manchester-united", "newcastle|sunderland", "everton|liverpool", "arsenal|tottenham", "arsenal|chelsea", "chelsea|tottenham",
  "leeds-united|manchester-united", "liverpool|manchester-united", "aston-villa|birmingham-city", "portsmouth|southampton", "celtic|rangers", "ac-milan|inter-milan", "lazio|roma",
  "juventus|torino", "genoa|sampdoria", "juventus|napoli", "napoli|roma", "bayern-munich|borussia-dortmund", "borussia-dortmund|schalke-04", "lyon|paris-saint-germain", "marseille|paris-saint-germain",
  "lyon|marseille", "lyon|saint-etienne", "lille|paris-saint-germain", "benfica|porto", "benfica|sporting-cp", "porto|sporting-cp", "fenerbahce|galatasaray", "besiktas|galatasaray", "besiktas|fenerbahce",
  "real-betis|sevilla", "valencia|villarreal", "barcelona|real-madrid", "barcelona|espanyol", "ajax|feyenoord", "ajax|psv", "feyenoord|psv", "boca-juniors|river-plate", "corinthians|palmeiras",
  "flamengo|fluminense", "flamengo|vasco-da-gama", "olympiacos|panathinaikos",
]);
/** Short lists people do look for (seo/searched.json, from Bing's own numbers) stay in search. */
const { searched } = JSON.parse(readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../searched.json"), "utf8"));
/** Above this share of a club's players, a country is the home one: hundreds more than we hold. */
const HOME_SHARE = 0.35;
const LOOKED_FOR = new Set(searched);
/** A box ten people or more have filled in our own grid: a full list and what they answered earn a page. */
const played = (a, b, list) => list.length >= INDEX_MIN && gridAnswersFor(a, b, list) !== null;
const thin = { robots: "noindex, follow", noSitemap: true };

/**
 * Moves straight from one club to the other: a spell at the second club starts
 * within a year of a spell at the first ending, with no OTHER club's spell
 * starting in between (a loan inside the first spell doesn't break it).
 */
function directMove(p, a, b) {
  const spellsOf = (slug) => (p.clubs.find((c) => c.slug === slug)?.spells ?? []).filter((s) => s.start);
  const others = p.clubs.filter((c) => c.slug !== a && c.slug !== b).flatMap((c) => c.spells.filter((s) => s.start));
  const moves = [];
  for (const [from, to] of [[a, b], [b, a]]) {
    for (const sf of spellsOf(from)) {
      if (!sf.end) continue;
      for (const st of spellsOf(to)) {
        const gap = st.start - sf.end;
        if (gap < 0 || gap > 1) continue;
        const interrupted = others.some((o) => o.start > sf.end && o.start < st.start);
        if (!interrupted) moves.push({ from, year: st.start });
      }
    }
  }
  const unique = new Map(moves.map((m) => [`${m.from}|${m.year}`, m]));
  return [...unique.values()].sort((x, y) => x.year - y.year);
}

/** "a" / "an" before a club or nation name. */
function article(word) {
  return /^[AEIOUaeiou]/.test(word) ? "an" : "a";
}

/** Latest spell start at the given clubs — breaks "present" ties by who arrived last. */
function latestStart(p, slugs) {
  return Math.max(0, ...p.clubs.filter((c) => slugs.includes(c.slug)).flatMap((c) => c.spells.map((s) => s.start ?? 0)));
}

function byRecency(a, b) {
  return b.sortYear - a.sortYear || b.tie - a.tie || a.name.localeCompare(b.name);
}

/** The names people know first, for the sentences that quote only a few. */
function famous(rows) {
  return [...rows].sort((a, b) => (b.p.fame ?? 0) - (a.p.fame ?? 0)).map((r) => r.p.name);
}

/** Players our games have a career for: they decide which lists deserve a page. */
const ownCount = (list) => list.filter((p) => p.id).length;

const gamesText = (n) => `${n} ${n === 1 ? "game" : "games"}`;
/** A second, quieter line in a table cell. */
const under = (text) => (text ? `<br><span class="seo-under">${esc(text)}</span>` : "");
/** A spell cell: the years (a line may break between spells, never inside one), then the league games. */
const spellCell = (c) => `${(c.spellText || "—").split(", ").map((x) => `<span class="seo-keep">${esc(x)}</span>`).join(", ")}${c.games == null ? "" : under(gamesText(c.games))}`;

/**
 * Who played most, best first: at least three clear places, five at most. A
 * player without a number stops the list at the first place he could hold, so
 * a gap in the numbers never names the wrong man.
 */
export function mostGames(rows, clubsOf) {
  const sum = (r, key) => clubsOf(r).reduce((n, c) => n + (c[key] ?? NaN), 0);
  const counted = rows.map((r) => ({ r, n: sum(r, "games") })).filter((x) => !Number.isNaN(x.n)).sort((x, y) => y.n - x.n || x.r.p.name.localeCompare(y.r.p.name));
  const reach = Math.max(0, ...rows.filter((r) => Number.isNaN(sum(r, "games"))).map((r) => sum(r, "gamesAtMost")));
  const top = counted.filter((x) => x.n > reach && x.n > 0).slice(0, 5);
  if (top.length < 3 || top[0].n === top[1].n) return null;
  return { counted: counted.length, top };
}

function titleFit(...candidates) {
  return candidates.find((t) => t.length <= 60) ?? candidates[candidates.length - 1];
}

/** The first that fits, whole: a description cut mid-word reads as broken. */
const descFit = (...candidates) => candidates.find((d) => d.length <= 155) ?? candidates[candidates.length - 1].slice(0, 155);

const THERE = JSON.parse(readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../whoIsThere.json"), "utf8"));
const THERE_MONTH = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${THERE.checked}T00:00:00Z`));

/**
 * Who of a page's players is at the club now and who is out on loan, by
 * whoIsThere.json (scripts/whoIsThere.py). Dated, as it stops being true at the
 * next transfer window. `sure`: everybody is placed, so "none" may be said.
 */
export function whoIsThere(rows) {
  const of = (r) => THERE.at[`${r.p.qid}|${r.c.qid}`];
  return {
    month: THERE_MONTH,
    here: rows.filter((r) => of(r) === 1).map((r) => r.p.name),
    lent: rows.filter((r) => typeof of(r) === "string").map((r) => ({ row: r, name: r.p.name, to: of(r) })),
    sure: rows.every((r) => of(r) || r.c.spells.every((s) => s.end)),
  };
}

export function buildPlayerPages({ quizQuestions = [] } = {}) {
  const checked = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${readGames().checked}T00:00:00Z`));
  const gamesNote = (most, n) => `League games only, from the career table on each player's Wikipedia page, checked on ${checked}. ${most.counted === n ? `Counted for all ${n} players` : `Counted for ${most.counted} of the ${n} players`} on this page.`;
  const { players, careerPaths } = loadPlayers();
  const pagesBefore = new Set(readMore().pages);
  const clubMeta = new Map(); // slug -> {name, count}
  for (const p of players) for (const c of p.clubs) {
    const m = clubMeta.get(c.slug) ?? { name: c.name, slug: c.slug, players: [] };
    m.players.push(p);
    clubMeta.set(c.slug, m);
  }

  const big = new Set([...clubMeta.values()].filter((c) => ownCount(c.players) >= CLUB_HUB_MIN).map((c) => c.slug));

  // ── Club × club ─────────────────────────────────────────────────────────
  const pairs = new Map();
  for (const p of players) {
    const slugs = p.clubs.map((c) => c.slug).sort();
    for (let i = 0; i < slugs.length; i++) for (let j = i + 1; j < slugs.length; j++) {
      const key = `${slugs[i]}|${slugs[j]}`;
      if (!pairs.has(key)) pairs.set(key, []);
      pairs.get(key).push(p);
    }
  }
  const pairPages = [];
  for (const [key, list] of pairs) {
    const [sa, sb] = key.split("|");
    const rivals = DERBIES.has(key) || (big.has(sa) && big.has(sb) && wellKnown(list));
    if (list.length < PAIR_MIN || (!rivals && ownCount(list) < PAIR_MIN && !pagesBefore.has(`${sa}-and-${sb}`) && !played(sa, sb, list))) continue;
    const A = clubMeta.get(sa);
    const B = clubMeta.get(sb);
    const path = `/who-played-for/${sa}-and-${sb}/`;
    const rows = list
      .map((p) => {
        const ca = p.clubs.find((c) => c.slug === sa);
        const cb = p.clubs.find((c) => c.slug === sb);
        return { p, ca, cb, sortYear: Math.max(ca.lastYear, cb.lastYear), tie: latestStart(p, [sa, sb]), name: p.name, moves: directMove(p, sa, sb) };
      })
      .sort(byRecency);
    const direct = rows.filter((r) => r.moves.length);
    const nations = new Map();
    for (const r of rows) if (r.p.nation) nations.set(r.p.nation, (nations.get(r.p.nation) ?? 0) + 1);
    const topNation = [...nations.entries()].sort((x, y) => y[1] - x[1])[0];
    const mostRecent = rows[0];
    const earliest = [...rows].sort((x, y) => Math.min(x.ca.firstYear, x.cb.firstYear) - Math.min(y.ca.firstYear, y.cb.firstYear))[0];
    const n = rows.length;
    const most = mostGames(rows, (r) => [r.ca, r.cb]);
    const says = gridAnswersFor(sa, sb, list);
    const faqs = [
      { q: `Who played for both ${A.name} and ${B.name}?`, a: `${listJoin(famous(rows).slice(0, 6))} all played for both clubs. This is not a complete list: it covers the players in VerveQ's games.` },
      { q: `Who is the most recent player to play for ${A.name} and ${B.name}?`, a: `${mostRecent.p.name}: ${A.name} ${mostRecent.ca.spellText || "(years unknown)"}, ${B.name} ${mostRecent.cb.spellText || "(years unknown)"}.` },
      ...(most
        ? [{ q: `Which player has the most combined appearances for ${A.name} and ${B.name}?`, a: `${most.top[0].r.p.name}, with ${most.top[0].n} league games: ${most.top[0].r.ca.games} for ${A.name} and ${most.top[0].r.cb.games} for ${B.name}. Next are ${listJoin(most.top.slice(1, 3).map((x) => `${x.r.p.name} (${x.n})`))}. This covers the players on this page, league games only.` }]
        : []),
      ...(direct.length
        ? [{ q: `Which players moved directly between ${A.name} and ${B.name}?`, a: `${listJoin(direct.slice(0, 6).map((r) => r.p.name))}${direct.length > 6 ? ` and ${direct.length - 6} more` : ""} moved straight from one club to the other.` }]
        : []),
      { q: `Who can I use for ${A.name} × ${B.name} in a football grid?`, a: `Any player on this list fits ${article(A.name)} ${A.name} × ${B.name} cell. Well-known answers are ${listJoin(famous(rows).slice(0, 2))}; for a rarer pick try ${rows[rows.length - 1].p.name}.${gridSaysLine(says)}` },
    ];
    const crumbs = [HOME, WPF, { name: `${A.name} and ${B.name}`, path }];
    const table = `<table class="seo-fit"><thead><tr><th>Player</th><th>${esc(A.name)}</th><th>${esc(B.name)}</th></tr></thead><tbody>${rows
      .map((r) => `<tr><td><strong>${esc(r.p.name)}</strong>${under([r.p.nation, r.p.nation ? r.p.position?.toLowerCase() : r.p.position].filter(Boolean).join(", "))}</td><td>${spellCell(r.ca)}</td><td>${spellCell(r.cb)}</td></tr>`)
      .join("")}</tbody></table>`;
    pairPages.push({
      key,
      clubs: [sa, sb],
      count: n,
      known: rows.filter((r) => (r.p.fame ?? 0) >= KNOWN_FAME).length,
      linkLabel: `${A.name} and ${B.name}`,
      note: `${n} players`,
      path,
      page: {
        path,
        title: titleFit(
          // The size of the list is the reason to open it (the French and Spanish titles say it too).
          ...(n > 2 ? [`Who Played for ${A.name} and ${B.name}? ${n} Players | VerveQ`, `Who Played for ${A.name} and ${B.name}? ${n} Players`] : []),
          `Who Played for ${A.name} and ${B.name}? | VerveQ`,
          `Who Played for ${A.name} and ${B.name}?`,
          `${A.name} & ${B.name}: Players Who Played for Both`,
          `${A.name} & ${B.name} Players`,
        ),
        description: descFit(
          ...(most ? [`${n} players who played for both ${A.name} and ${B.name}, with their years and games at each club. Most games: ${most.top[0].r.p.name}, ${most.top[0].n}.`] : []),
          `${n > 2 ? `${n} players` : "Players"} who played for both ${A.name} and ${B.name}, with their years at each club: ${listJoin(famous(rows).slice(0, 3))}.`,
          `${n > 2 ? `${n} players` : "Players"} who played for both ${A.name} and ${B.name}, with their years at each club.`,
        ),
        breadcrumbs: crumbs,
        ogType: "article",
        ...(n < INDEX_MIN && !LOOKED_FOR.has(path) && !DERBIES.has(key) ? thin : {}),
        jsonLd: [
          breadcrumbLd(crumbs),
          {
            "@context": "https://schema.org",
            "@type": "ItemList",
            name: `Players who played for ${A.name} and ${B.name}`,
            numberOfItems: n,
            itemListElement: rows.map((r, i) => ({ "@type": "ListItem", position: i + 1, item: { "@type": "Person", name: r.p.name, ...(r.p.qid ? { sameAs: `https://www.wikidata.org/wiki/${r.p.qid}` } : {}) } })),
          },
          faqLd(faqs),
        ],
        body: `<div class="seo-hero"><span class="seo-tag">Football grid answers</span>
<h1>Who played for ${esc(A.name)} and ${esc(B.name)}?</h1>
<p class="seo-lede"><strong>${n} players</strong> from VerveQ's games played for both ${esc(A.name)} and ${esc(B.name)}. The most recent of them is <strong>${esc(mostRecent.p.name)}</strong>; the earliest is ${esc(earliest.p.name)}.${topNation && topNation[1] > 1 ? ` The most common nationality among them is ${esc(topNation[0])} (${topNation[1]}).` : ""}${most ? ` <strong>${esc(most.top[0].r.p.name)}</strong> played the most league games for the two clubs combined: ${most.top[0].n}.` : ""}</p>
<div id="seo-try"></div></div>
${gridSays(says, `${A.name} × ${B.name}`)}
<h2>Players who played for both clubs</h2>
<p>Years are each player's spells at the club (loans included), from Wikidata and the players' Wikipedia pages. Most recent first. Others may have played for both: this covers the players in VerveQ's games, not every squad ever.</p>
${table}
${most ? `<h2>Most games for ${esc(A.name)} and ${esc(B.name)} combined</h2><ol>${most.top
          .map((x) => `<li><strong>${esc(x.r.p.name)}</strong>: ${gamesText(x.n)} (${esc(A.name)} ${x.r.ca.games}, ${esc(B.name)} ${x.r.cb.games})</li>`)
          .join("")}</ol><p class="seo-note">${esc(gamesNote(most, n))}</p>` : ""}
${direct.length ? `<h2>Players who moved directly between ${esc(A.name)} and ${esc(B.name)}</h2><ul>${direct
          .map((r) => `<li><strong>${esc(r.p.name)}</strong>: ${r.moves.map((m) => `${m.from === sa ? `${esc(A.name)} → ${esc(B.name)}` : `${esc(B.name)} → ${esc(A.name)}`} (${m.year})`).join(", ")}</li>`)
          .join("")}</ul>` : ""}
<h2>Using this in a football grid</h2>
<p>In a football grid or tic-tac-toe puzzle, any player above fills ${article(A.name)} ${esc(A.name)} × ${esc(B.name)} cell. Famous names are the safe choice; rarer names like ${esc(rows[rows.length - 1].p.name)} are what separate a good grid from a great one.</p>
${faqSection(faqs)}
<div id="seo-related"></div>`,
      },
    });
  }

  // ── Club × nation ───────────────────────────────────────────────────────
  const nationPages = [];
  for (const [slug, club] of clubMeta) {
    const byNation = new Map();
    for (const p of club.players) {
      if (!p.nation || !p.nationAdj) continue;
      if (!byNation.has(p.nation)) byNation.set(p.nation, []);
      byNation.get(p.nation).push(p);
    }
    for (const [nation, list] of byNation) {
      const adj = list[0].nationAdj;
      const nslug = slugify(nation);
      if (list.length < NATION_MIN || (!(big.has(slug) && wellKnown(list) && list.length <= club.players.length * HOME_SHARE) && ownCount(list) < NATION_MIN && !pagesBefore.has(`${slug}-and-${nslug}`) && !played(slug, nslug, list))) continue;
      const path = `/who-played-for/${slug}-and-${nslug}/`;
      const rows = list
        .map((p) => {
          const c = p.clubs.find((x) => x.slug === slug);
          return { p, c, sortYear: c.lastYear, tie: latestStart(p, [slug]), name: p.name };
        })
        .sort(byRecency);
      const n = rows.length;
      const crumbs = [HOME, WPF, { name: `${adj} players at ${club.name}`, path }];
      const most = mostGames(rows, (r) => [r.c]);
      const says = gridAnswersFor(slug, nslug, list);
      const now = whoIsThere(rows);
      const lentTo = new Map(now.lent.map((l) => [l.row, l.to]));
      const best = famous(rows.filter((r) => now.here.includes(r.p.name)));
      const there = (most) => `${now.here.length > most ? "Among those" : "Of these,"} there in ${now.month}: ${listJoin(best.slice(0, most))}.`;
      const nowLine = [
        now.here.length ? `<strong>Of these ${n}, at ${esc(club.name)} in ${now.month}:</strong> ${esc(listJoin(now.here))}.` : now.sure ? `None of these ${n} was playing for ${esc(club.name)} in ${now.month}.` : "",
        now.lent.length ? `<strong>Out on loan:</strong> ${esc(listJoin(now.lent.map((l) => `${l.name} (${l.to})`)))}.` : "",
      ].filter(Boolean).join(" ");
      const faqs = [
        { q: `Which ${adj} players have played for ${club.name}?`, a: `${listJoin(famous(rows).slice(0, 6))} among others. This is not a complete list: it covers the players in VerveQ's games.` },
        { q: `Who is the most recent ${adj} player at ${club.name}?`, a: `${rows[0].p.name} (${club.name} ${rows[0].c.spellText || "years unknown"}).` },
        ...(most
          ? [{ q: `Which ${adj} player has the most appearances for ${club.name}?`, a: `${most.top[0].r.p.name}, with ${most.top[0].n} league games, ahead of ${listJoin(most.top.slice(1, 3).map((x) => `${x.r.p.name} (${x.n})`))}. This covers the players on this page, league games only.` }]
          : []),
        { q: `Who can I use for ${club.name} × ${nation} in a football grid?`, a: `Any player on this list fits ${article(club.name)} ${club.name} × ${nation} cell, for example ${listJoin(famous(rows).slice(0, 2))}.${gridSaysLine(says)}` },
      ];
      nationPages.push({
        key: `${slug}|${nslug}`,
        club: slug,
        nation,
        count: n,
        linkLabel: `${adj} players at ${club.name}`,
        note: `${n} players`,
        path,
        page: {
          path,
          title: titleFit(
            ...(n > 2 ? [`${n} ${adj} Players Who Played for ${club.name} | VerveQ`, `${n} ${adj} Players Who Played for ${club.name}`] : []),
            `${adj} Players Who Played for ${club.name} | VerveQ`,
            `${adj} Players Who Played for ${club.name}`,
            `${adj} Players at ${club.name}`,
          ),
          description: descFit(
            ...(best.length ? [3, 2, 1].map((k) => `${n} ${adj} footballers who played for ${club.name}, with years and games. ${there(k)}`) : []),
            ...(most ? [`${n} ${adj} footballers who played for ${club.name}, with their years and games. Most games: ${most.top[0].r.p.name}, ${most.top[0].n}.`] : []),
            `${n > 2 ? `${n} ` : ""}${adj} footballers who played for ${club.name}, with their years at the club: ${listJoin(famous(rows).slice(0, 3))}.`,
            `${n > 2 ? `${n} ` : ""}${adj} footballers who played for ${club.name}, with their years at the club.`,
          ),
          breadcrumbs: crumbs,
          ogType: "article",
          ...((n < INDEX_MIN || n > club.players.length * HOME_SHARE) && !LOOKED_FOR.has(path) ? thin : {}),
          jsonLd: [
            breadcrumbLd(crumbs),
            {
              "@context": "https://schema.org",
              "@type": "ItemList",
              name: `${adj} players who played for ${club.name}`,
              numberOfItems: n,
              itemListElement: rows.map((r, i) => ({ "@type": "ListItem", position: i + 1, item: { "@type": "Person", name: r.p.name, nationality: nation, ...(r.p.qid ? { sameAs: `https://www.wikidata.org/wiki/${r.p.qid}` } : {}) } })),
            },
            faqLd(faqs),
          ],
          body: `<div class="seo-hero"><span class="seo-tag">Football grid answers</span>
<h1>${esc(adj)} players who played for ${esc(club.name)}</h1>
<p class="seo-lede"><strong>${n} ${esc(adj)} players</strong> from VerveQ's games have played for ${esc(club.name)}. The most recent of them is <strong>${esc(rows[0].p.name)}</strong>.${most ? ` <strong>${esc(most.top[0].r.p.name)}</strong> played the most league games: ${most.top[0].n}.` : ""}</p>${nowLine ? `
<p>${nowLine}</p>` : ""}
<div id="seo-try"></div></div>
${gridSays(says, `${club.name} × ${nation}`)}
<h2>${esc(adj)} ${esc(club.name)} players and their years</h2>
<p>Others may have played there: this covers the players in VerveQ's games, not every squad ever.</p>
<table class="seo-fit"><thead><tr><th>Player</th><th>Years at ${esc(club.name)}</th><th>Other clubs</th></tr></thead><tbody>${rows
            .map((r) => `<tr><td><strong>${esc(r.p.name)}</strong>${under(r.p.position)}</td><td>${spellCell(r.c)}${under(lentTo.has(r) ? `on loan at ${lentTo.get(r)}` : "")}</td><td>${esc(r.p.clubs.filter((c) => c.slug !== slug).slice(0, 4).map((c) => c.name).join(", ") || "—")}</td></tr>`)
            .join("")}</tbody></table>
${most ? `<h2>${esc(adj)} players with the most games for ${esc(club.name)}</h2><ol>${most.top.map((x) => `<li><strong>${esc(x.r.p.name)}</strong>: ${gamesText(x.n)}</li>`).join("")}</ol><p class="seo-note">${esc(gamesNote(most, n))}</p>` : ""}
${faqSection(faqs)}
<div id="seo-related"></div>`,
        },
      });
    }
  }

  // ── Related links + club hubs ───────────────────────────────────────────
  const pagesByClub = new Map();
  for (const pp of pairPages) for (const c of pp.clubs) {
    if (!pagesByClub.has(c)) pagesByClub.set(c, []);
    pagesByClub.get(c).push(pp);
  }
  for (const np of nationPages) {
    if (!pagesByClub.has(np.club)) pagesByClub.set(np.club, []);
    pagesByClub.get(np.club).push(np);
  }
  const clubHubs = [];
  for (const [slug, club] of clubMeta) {
    const list = pagesByClub.get(slug) ?? [];
    if (ownCount(club.players) < CLUB_HUB_MIN || list.length < 3) continue;
    clubHubs.push({ slug, club, list });
  }
  const hubSlugs = new Set(clubHubs.map((h) => h.slug));
  const careerSets = buildCareerSets(clubMeta, careerPaths, quizQuestions, hubSlugs);
  const careerSetPaths = new Set(careerSets.sets.map((s) => s.path));

  const related = (pp) => {
    const clubs = pp.clubs ?? [pp.club];
    const out = [];
    for (const c of clubs) {
      for (const other of (pagesByClub.get(c) ?? []).sort((x, y) => y.count - x.count)) {
        if (other.path !== pp.path && !out.some((o) => o.href === other.path)) out.push({ href: other.path, label: other.linkLabel, note: other.note });
        if (out.length >= 12) break;
      }
    }
    const hubs = clubs.filter((c) => hubSlugs.has(c)).map((c) => ({ href: `/who-played-for/${c}/`, label: `All ${clubMeta.get(c).name} grid answers` }));
    return `<h2>Related grid answers</h2>${linkGrid([...hubs, ...out])}`;
  };
  // Boxes to tap (tryGrid.mjs), between the clubs people know best.
  const source = boxSource(players, hubSlugs);
  const tryFor = (path, clubs, country) => tryGrid({ path, clubs: [...clubs, ...(country ? [slugify(country)] : [])], boxes: pickBoxes({ path, clubs, source }) });
  for (const pp of [...pairPages, ...nationPages]) {
    pp.page.body = pp.page.body
      .replace('<div id="seo-related"></div>', () => related(pp))
      .replace('<div id="seo-try"></div>', () => `${finderForm({ club: clubMeta.get(pp.clubs?.[0] ?? pp.club).name })}\n` + tryFor(pp.path, pp.clubs ?? [pp.club], pp.nation));
  }

  const hubPages = clubHubs.map(({ slug, club, list }) => {
    const path = `/who-played-for/${slug}/`;
    const crumbs = [HOME, WPF, { name: club.name, path }];
    const pairsL = list.filter((x) => x.clubs).sort((a, b) => b.count - a.count);
    const natL = list.filter((x) => x.nation).sort((a, b) => b.count - a.count);
    const n = club.players.length;
    return {
      path,
      title: titleFit(`${club.name} Football Grid Answers — Who Played for ${club.name}? | VerveQ`, `${club.name} Grid Answers: Who Played for ${club.name}?`, `${club.name} Football Grid Answers`),
      description: `Football grid answers for ${club.name}: players who also played for ${listJoin(pairsL.slice(0, 3).map((p) => p.linkLabel.replace(`${club.name} and `, "").replace(` and ${club.name}`, "")))} and more, plus ${club.name} players by nationality.`.slice(0, 155),
      breadcrumbs: crumbs,
      jsonLd: [breadcrumbLd(crumbs)],
      body: `<div class="seo-hero"><span class="seo-tag">Club grid answers</span>
<h1>Who played for ${esc(club.name)}?</h1>
<p class="seo-lede">${n} players from VerveQ's games played for ${esc(club.name)}. Use the pages below to find who fits ${article(club.name)} ${esc(club.name)} cell in a football grid, by the other club or by nationality.</p>
${finderForm({ title: "Which box is it?", club: club.name })}
${tryFor(path, [slug])}</div>
${pairsL.length ? `<h2>${esc(club.name)} and another club</h2>${linkGrid(pairsL.map((p) => ({ href: p.path, label: p.linkLabel, note: p.note })))}` : ""}
${natL.length ? `<h2>${esc(club.name)} players by nationality</h2>${linkGrid(natL.map((p) => ({ href: p.path, label: p.linkLabel, note: p.note })))}` : ""}
${careerSetPaths.has(`/career-path-quiz/${slug}/`) ? `<h2>Guess ${esc(club.name)} players from their careers</h2>
<p>Think you know your ${esc(club.name)} history? Try the <a href="/career-path-quiz/${slug}/">${esc(club.name)} career path quiz</a>: ten players, their clubs in order, answers hidden.</p>` : ""}`,
    };
  });

  const finder = finderFiles(players, [...pairPages, ...nationPages].map((p) => p.path.split("/")[2]));
  const wpfCrumbs = [HOME, WPF];
  const wpfFaqs = [
    { q: "How do I find a footballer who played for two clubs?", a: `Type both clubs in the finder at the top of this page. It lists everybody we know of who played for both, with the years at each club, the best known first. It works for ${finder.clubs} clubs.` },
    { q: "Can I search by club and country?", a: `Yes. Put a club in one field and a country in the other, for example Chelsea and Italy. ${finder.countries} countries are in it.` },
    { q: "Where do the answers come from?", a: `From the careers of ${finder.players.toLocaleString("en-GB")} players in VerveQ's games, taken from Wikidata and the players' Wikipedia pages. Loans count. It is not every squad ever, so somebody who is missing here may still be right.` },
  ];
  const hubsSorted = [...clubHubs].sort((a, b) => b.club.players.length - a.club.players.length);
  const topPairs = [...pairPages].sort((a, b) => b.count - a.count);
  const wpfIndex = {
    path: "/who-played-for/",
    title: "Who Played for Both Clubs? Football Grid Answer Finder",
    description: `Pick any two of ${finder.clubs} clubs, or a club and a country, and see which footballers fit, with their years at each club. For any football grid.`,
    breadcrumbs: wpfCrumbs,
    jsonLd: [breadcrumbLd(wpfCrumbs), faqLd(wpfFaqs)],
    body: `<div class="seo-hero"><span class="seo-tag">Football grid answers</span>
<h1>Who played for both clubs?</h1>
<p class="seo-lede">Stuck on a box of a football grid? Pick any two of ${finder.clubs} clubs, or a club and a country, and see who fits, with the years at each club.</p>
${finderForm({ title: "Find any box" })}
${tryFor("/who-played-for/", [])}</div>
<h2>Browse by club</h2>
${linkGrid(hubsSorted.map((h) => ({ href: `/who-played-for/${h.slug}/`, label: h.club.name, note: `${h.club.players.length} players` })))}
<h2>Most common club pairs</h2>
${linkGrid(topPairs.slice(0, 30).map((p) => ({ href: p.path, label: p.linkLabel, note: p.note })))}
${faqSection(wpfFaqs)}`,
  };

  return {
    pages: [wpfIndex, ...hubPages, ...pairPages.map((p) => p.page), ...nationPages.map((p) => p.page), ...careerSets.pages],
    finder: finder.files,
    topPairPages: bestKnownPairs(pairPages),
    careerSets: careerSets.sets,
    counts: { pairs: pairPages.length, nations: nationPages.length, hubs: hubPages.length, careerSets: careerSets.sets.length },
  };
}

// Extra spellings a question may use for a club (display name always counts).
const CLUB_ALIASES = {
  "manchester-united": ["Man Utd", "Man United"],
  "manchester-city": ["Man City"],
  "paris-saint-germain": ["PSG"],
  tottenham: ["Spurs", "Tottenham Hotspur"],
  "bayern-munich": ["Bayern"],
  barcelona: ["Barça", "FC Barcelona"],
  "atletico-madrid": ["Atletico Madrid"],
};

const plain = (name) => name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/**
 * How much a question is about a club: 2 when it names it, 1 when only the
 * note does and the answer is one of its players, else 0. Also 0 when the club
 * itself is the answer: on a page about Chelsea that gives itself away.
 */
function namesClub(club, q) {
  const names = [club.name, ...(CLUB_ALIASES[club.slug] ?? [])].map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const re = new RegExp(`(^|[^\\p{L}])(${names.join("|")})(?![\\p{L}])`, "u");
  if (re.test(q.correctAnswer)) return 0;
  if (re.test(q.question)) return 2;
  return re.test(q.explanation ?? "") && club.players.some((p) => plain(p.name) === plain(q.correctAnswer)) ? 1 : 0;
}

/**
 * What the answer of a career quiz says about him: who he was, then his time at
 * the club the page is about, or at the one he played most for. Only what the
 * club lists show too; what is not known is left out.
 */
export function careerNote(p, slug) {
  if (!p) return "";
  const kind = p.nationAdj && `${p.nationAdj}${p.roles ? ` ${p.position.toLowerCase()}` : ""}`;
  const who = kind ? `${kind}${p.birthYear && !p.bornUnsure ? `, born in ${p.birthYear}` : ""}. ` : "";
  const known = (c) => c && c.spellText && !c.spellText.includes("?");
  if (slug) {
    const c = p.clubs.find((x) => x.slug === slug);
    if (!known(c)) return who.trim();
    return `${who}At ${c.name}: ${c.spellText}${c.games ? `, ${c.games} league ${c.games === 1 ? "game" : "games"}${c.spells.some((s) => s.now) ? " so far" : ""}` : ""}.`;
  }
  const [top, next] = [...p.clubs].sort((a, b) => (b.games ?? b.gamesAtMost ?? Infinity) - (a.games ?? a.gamesAtMost ?? Infinity));
  if (!known(top) || !top.games || (next && (next.games ?? next.gamesAtMost ?? Infinity) >= top.games)) return who.trim();
  return `${who}Most league games: ${top.games}${top.spells.some((s) => s.now) ? " so far" : ""} for ${top.name} (${top.spellText}).`;
}

/** Which questions a club page takes first: those no subject page asks, and last those of the two that share most with it. */
const topicOf = new Map(TOPICS.flatMap((t) => t.cats.map((c) => [c, t.slug])));
const LAST = new Set(["transfer-quiz-questions", "football-clubs-quiz"]);
const turn = (q) => (!topicOf.has(q.category) ? 0 : LAST.has(topicOf.get(q.category)) ? 2 : 1);

function buildCareerSets(clubMeta, careerPaths, quizQuestions = [], hubSlugs = new Set()) {
  const sets = [];
  const pages = [];
  const cpById = new Map(careerPaths.map((c) => [c.id, c]));
  const clubs = [...clubMeta.values()]
    .map((c) => ({ ...c, paths: c.players.map((p) => cpById.get(p.id)).filter((cp) => cp && cp.clubs?.length >= 2) }))
    .filter((c) => c.paths.length >= 15)
    .sort((a, b) => b.paths.length - a.paths.length);

  const byId = new Map([...clubMeta.values()].flatMap((c) => c.players).map((p) => [p.id, p]));

  const mk = ({ slug, name, h1, lede, list, tag, questions = [], about = lede, extra = "", titleOverride = null, club = null }) => {
    const path = `/career-path-quiz/${slug}/`;
    const crumbs = [HOME, CPQ, { name, path }];
    // The same two answers on 66 club pages told nobody anything: those say where the club's players came from.
    const faqs = club ? [] : [
      { q: "How does a career path quiz work?", a: "Each player is shown as the list of clubs he played for, in order. Pick the player from four names: you see at once if you are right." },
      { q: "Can I play more career paths?", a: 'Yes. The <a href="/games/career-path/">Career Path game</a> has more than 1,300 careers, with scoring, three guesses per player and a 10 Path Challenge.' },
    ];
    pages.push({
      path,
      title: titleOverride ?? titleFit(`${h1} | VerveQ`, h1),
      description: `${about} Tap a name to check and keep your score.`.slice(0, 155),
      breadcrumbs: crumbs,
      jsonLd: [breadcrumbLd(crumbs), ...(faqs.length ? [faqLd(faqs)] : [])],
      body: `<div class="seo-hero"><span class="seo-tag">${esc(tag)}</span>
<h1>${esc(h1)}</h1>
<p class="seo-lede">${esc(lede)} For each player you see his clubs in order: tap the right name.</p>
${cta("/career-path?ref=seo_cpq", "Play the full Career Path game")}</div>
${pickQuiz([...careerQuestions(list, careerPaths, { noteOf: (cp) => careerNote(byId.get(cp.id), club) }), ...questions], { href: "/career-path?ref=seo_cpq_score", label: "Play Career Path" })}
${extra}
${faqs.length ? faqSection(faqs) : ""}
<div id="seo-cpq-links"></div>`,
    });
    sets.push({ path, linkLabel: name, note: tag });
  };

  const shown = clubs.slice(0, 65);
  // The transfer quiz and the clubs quiz ask these too: a club page takes them last, so each page keeps something of its own.
  const questionsOf = questionsPerClub(shown, [...quizQuestions].sort((a, b) => turn(a) - turn(b)), namesClub);
  // The clubs with the fewest players choose first; the big ones have plenty left.
  const used = new Map();
  // First whoever played most for this club, then by games there. Shearer may be
  // on Newcastle's page and on Blackburn's: a club keeps its own great names.
  const OWN = 10_000;
  const gamesAt = (slug) => (cp) => {
    const his = byId.get(cp.id)?.clubs ?? [];
    const here = his.find((x) => x.slug === slug)?.games ?? 0;
    return here && his.every((x) => (x.games ?? 0) <= here) ? OWN + here : here;
  };
  const tenOf = new Map([...shown].reverse().map((c) => {
    const weight = gamesAt(c.slug);
    return [c.slug, pickTen(c.paths, { used, weight, always: (cp) => weight(cp) >= OWN + 250 })];
  }));
  for (const c of shown) {
    const qs = questionsOf.get(c.slug);
    const ten = tenOf.get(c.slug);
    const byFame = [...c.paths].sort((a, b) => (byId.get(b.id)?.fame ?? 0) - (byId.get(a.id)?.fame ?? 0) || a.id.localeCompare(b.id));
    const extra = [
      routesSection(c.name, clubRoutes(c.name, byFame), new Set(ten.map((cp) => cp.id))),
      hubSlugs.has(c.slug)
        ? `<h2>Who played for ${esc(c.name)}?</h2><p>Grid answers for every club and nationality pairing: <a href="/who-played-for/${c.slug}/">${esc(c.name)} football grid answers</a>.</p>`
        : "",
    ].join("\n");
    mk({
      slug: c.slug,
      club: c.slug,
      name: `${c.name} quiz`,
      h1: `${c.name} Quiz: Guess the Player From His Career`,
      titleOverride: titleFit(`${c.name} Quiz: Guess the Player From His Career | VerveQ`, `${c.name} Quiz: Career Paths${qs.length ? " and Questions" : ""} | VerveQ`, `${c.name} Quiz: Guess the Player | VerveQ`, `${c.name} Quiz | VerveQ`),
      lede: `Ten footballers who all played for ${c.name}${qs.length ? `, plus ${qs.length} ${c.name} quiz question${qs.length === 1 ? "" : "s"}` : ""}.`,
      list: ten,
      tag: qs.length ? `10 players · ${qs.length} question${qs.length === 1 ? "" : "s"}` : "10 players",
      extra,
      questions: qs.map((q, i) =>
        // Numbered on their own: they follow the ten players.
        i ? { ...q, title: `${i + 1}. ${q.question}` } : { ...q, title: `1. ${q.question}`, above: `<h2>${esc(c.name)} quiz questions</h2><p>${qs.length} question${qs.length === 1 ? "" : "s"} about ${esc(c.name)} from VerveQ's <a href="/football-quiz/">daily football quiz archive</a>.</p>\n` },
      ),
    });
  }
  for (const diff of ["easy", "medium", "hard"]) {
    const list = careerPaths.filter((cp) => cp.difficulty === diff && cp.clubs?.length >= 3);
    for (let part = 0; part < 3; part++) {
      const slice = pickTen(list.filter((_, i) => i % 3 === part), { used });
      if (slice.length < 10) continue;
      const label = diff[0].toUpperCase() + diff.slice(1);
      mk({
        slug: `${diff}-${part + 1}`,
        name: `${label} career path quiz #${part + 1}`,
        h1: `${label} Football Career Path Quiz #${part + 1}`,
        lede: `Ten ${diff} career paths${diff === "hard" ? " for people who watch the lower leagues" : diff === "easy" ? " to warm up with" : ""}.`,
        about: `${label} career path quiz #${part + 1}: ten footballers, their clubs in order.`,
        list: slice,
        tag: `${label} · 10 players`,
      });
    }
  }

  // Index + cross-links.
  const crumbs = [HOME, CPQ];
  pages.push({
    path: "/career-path-quiz/",
    title: "Football Career Path Quiz — Guess the Player | VerveQ",
    description: `${sets.length} football career path quizzes by club and difficulty: see a player's clubs in order and guess who he is. Answers included.`,
    breadcrumbs: crumbs,
    jsonLd: [breadcrumbLd(crumbs)],
    body: `<div class="seo-hero"><span class="seo-tag">${sets.length} quizzes · answers included</span>
<h1>Football Career Path Quiz</h1>
<p class="seo-lede">Guess the footballer from his career path: the clubs he played for, in order. Every quiz has ten players with the answers hidden until you reveal them. Want a score and a new player every time? Play the full <a href="/games/career-path/">Career Path game</a>.</p>
${cta("/career-path?ref=seo_cpq", "Play Career Path")}</div>
<h2>By difficulty</h2>
${linkGrid(sets.filter((s) => /Easy|Medium|Hard/.test(s.linkLabel)).map((s) => ({ href: s.path, label: s.linkLabel })))}
<h2>By club</h2>
${linkGrid(sets.filter((s) => !/Easy|Medium|Hard/.test(s.linkLabel)).map((s) => ({ href: s.path, label: s.linkLabel })))}`,
  });
  for (const p of pages) {
    p.body = p.body.replace(
      '<div id="seo-cpq-links"></div>',
      `<h2>More career path quizzes</h2>${linkGrid(sets.filter((s) => s.path !== p.path).slice(0, 12).map((s) => ({ href: s.path, label: s.linkLabel })))}<p><a href="/career-path-quiz/">All career path quizzes →</a></p>`,
    );
  }
  return { sets, pages };
}
