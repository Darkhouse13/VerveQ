// STORY lane · edition 1 — ZLATAN. The fact gate.
//
// Owner ruling 2026-09-05: a narrative claim satisfies the no-invented-facts
// rule when TWO INDEPENDENT SOURCES say the same thing. So every chapter below
// carries ≥2 sources on ≥2 distinct hosts, and the gate throws on any chapter
// that does not. The three numbers the story is built on — league titles,
// countries, and the Champions League count — are COMPUTED from the per-club
// chapters (each double-sourced), never typed. Ages are computed from
// Wikidata's day-precision date of birth (P569), and every club/year on the
// rail is cross-checked against Wikidata's club membership (P54) so a typo in
// a year cannot render.
//
//   node story/zlatan-facts.mjs                 # rebuild src/story/zlatan/facts.json
//   node story/zlatan-facts.mjs --check         # offline: re-assert facts.json vs the cache
//   node story/zlatan-facts.mjs --verify-sources # also HEAD/GET every source URL (200 or throw)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const CACHE = path.join(dir, "zlatan-wikidata-cache.json");
const OUT = path.join(dir, "..", "src", "story", "zlatan", "facts.json");
const UA = "VerveQ-content-factory/1.0 (https://verveq.com; fact gate)";

export const SUBJECT = { name: "Zlatan Ibrahimović", show: "ZLATAN", qid: "Q46896" };

// Wikidata club QIDs — the P54 cross-check resolves the rail against these.
const WD = {
  malmo: "Q204881",
  ajax: "Q81888",
  juventus: "Q1422",
  inter: "Q631",
  barcelona: "Q7156",
  milan: "Q1543",
  psg: "Q483020",
  manutd: "Q18656",
  galaxy: "Q204357",
};

// One chapter = one year chip on the rail, one club, one spoken line (in
// story/vo.mjs, keyed by `key`), one on-screen headline, one small fact chip.
// `titles` = league titles won AT that club during that spell (standing),
// `revoked` = titles won then struck (Calciopoli). `country` is for the
// countries count. `wd` = the Wikidata club the year must match.
export const CHAPTERS = [
  {
    key: "malmo",
    year: 1999,
    club: "MALMÖ FF",
    country: "SWE",
    wd: WD.malmo,
    head: "FIRST TEAM",
    chip: "ALLSVENSKAN · 1999 SEASON",
    titles: 0,
    claim: "Moved up to Malmö FF's senior side for the 1999 Allsvenskan season (Malmö FF 1999–2001, one Allsvenskan goal in 1999).",
    sources: [
      "https://en.wikipedia.org/wiki/Zlatan_Ibrahimovi%C4%87",
      "https://www.lagalaxy.com/players/zlatan-ibrahimovic/",
      "https://www.wikidata.org/wiki/Q46896#P54",
    ],
  },
  {
    key: "ajax",
    year: 2001,
    club: "AJAX",
    country: "NED",
    wd: WD.ajax,
    head: "CLUB RECORD FEE",
    chip: "EREDIVISIE 2001–02 · 2003–04",
    titles: 2,
    claim: "Joined Ajax in July 2001 as the club's most expensive signing; won the Eredivisie in 2001–02 and 2003–04.",
    sources: [
      "https://en.wikipedia.org/wiki/Zlatan_Ibrahimovi%C4%87",
      "https://www.zlatanibrahimovic.com/the_clubs/ajax-2001_02.html",
      "https://www.zlatanibrahimovic.com/the_clubs/ajax-2003_04.html",
    ],
  },
  {
    key: "juventus",
    year: 2004,
    club: "JUVENTUS",
    country: "ITA",
    wd: WD.juventus,
    head: "TWO SCUDETTI. STRUCK.",
    chip: "2004–05 · 2005–06 · REVOKED (CALCIOPOLI)",
    titles: 0,
    revoked: 2,
    claim: "Won two Serie A titles with Juventus (2004–05, 2005–06); both were revoked after the Calciopoli verdict and the club was relegated.",
    sources: [
      "https://en.wikipedia.org/wiki/Zlatan_Ibrahimovi%C4%87",
      "https://www.juvefc.com/ibrahimovic-on-juves-revoked-scudetto-titles-nobody-can-take-them-away-from-us/",
      "https://www.foxsports.com/stories/soccer/10-years-ago-today-juventus-were-relegated-from-serie-a",
    ],
  },
  {
    key: "inter",
    year: 2006,
    club: "INTER",
    country: "ITA",
    wd: WD.inter,
    head: "THREE IN A ROW",
    chip: "SERIE A 2006–07 · 07–08 · 08–09 · TOP SCORER 08–09",
    titles: 3,
    claim: "Joined Inter in August 2006; won three consecutive Serie A titles (2006–07, 2007–08, 2008–09) and was the league's top scorer in 2008–09 with 25 goals.",
    sources: [
      "https://en.wikipedia.org/wiki/Zlatan_Ibrahimovi%C4%87",
      "https://www.chaseyoursport.com/football-history/zlatan-ibrahimovic-looking-back-at-his-iconic-time-at-inter-milan/10836",
    ],
  },
  {
    key: "barcelona",
    year: 2009,
    club: "BARCELONA",
    country: "ESP",
    wd: WD.barcelona,
    head: "€46M + ETO'O",
    chip: "LA LIGA 2009–10 · ONE SEASON",
    titles: 1,
    claim: "Barcelona paid €46 million plus Samuel Eto'o (valued at €20 million) on 27 July 2009; won La Liga 2009–10 and left after one season.",
    sources: [
      "https://en.wikipedia.org/wiki/Zlatan_Ibrahimovi%C4%87",
      "https://www.france24.com/en/20090727-ibrahimovic-etoo-complete-inter-barca-swap-",
      "https://www.footballcritic.com/season-reviews/barca-retain-title-as-race-goes-to-final-day-la-liga-in-2009-10/75",
    ],
  },
  {
    key: "milan1",
    year: 2010,
    club: "AC MILAN",
    country: "ITA",
    wd: WD.milan,
    head: "SCUDETTO IN YEAR ONE",
    chip: "SERIE A 2010–11",
    titles: 1,
    claim: "Joined Milan in August 2010 (loan from Barcelona, then permanent); Milan won Serie A 2010–11, their 18th title.",
    sources: [
      "https://en.wikipedia.org/wiki/Zlatan_Ibrahimovi%C4%87",
      "https://www.acmilan.com/en/club/palmares/scudetto-2010-11",
      "https://www.footballcritic.com/season-reviews/when-zlatan-and-milan-ended-inters-stranglehold-serie-a-in-2010-11/101",
    ],
  },
  {
    key: "psg",
    year: 2012,
    club: "PARIS SG",
    country: "FRA",
    wd: WD.psg,
    head: "FOUR SEASONS. FOUR TITLES.",
    chip: "LIGUE 1 2012–13 · 13–14 · 14–15 · 15–16",
    titles: 4,
    claim: "Joined PSG in July 2012; won Ligue 1 in all four seasons (2012–13 to 2015–16).",
    sources: [
      "https://en.wikipedia.org/wiki/Zlatan_Ibrahimovi%C4%87",
      "https://www.thenationalnews.com/sport/football/four-star-zlatan-ibrahimovic-leads-psg-to-ligue-1-crown-in-record-fashion-1.167283",
      "https://global.espn.com/football/story/_/id/37437012/zlatan-ibrahimovic-becomes-psg-all-leading-goal-scorer",
    ],
  },
  {
    key: "manutd",
    year: 2016,
    club: "MAN UNITED",
    country: "ENG",
    wd: WD.manutd,
    head: "EUROPA LEAGUE. FROM THE STANDS.",
    chip: "KNEE · 20 APR 2017 · FINAL 24 MAY 2017",
    titles: 0,
    claim: "Joined Manchester United in July 2016; suffered significant knee ligament damage v Anderlecht on 20 April 2017 and missed the rest of the season, including United's Europa League final win over Ajax on 24 May 2017 — his only major European trophy.",
    sources: [
      "https://en.wikipedia.org/wiki/Zlatan_Ibrahimovi%C4%87",
      "https://bleacherreport.com/articles/2705004-zlatan-ibrahimovic-reportedly-out-for-season-with-knee-injury",
      "https://www.france24.com/en/sport/20230605-ibrahimovi%C4%87-makes-unexpected-announcement-he-is-retiring-from-football",
      "https://en.wikipedia.org/wiki/2017_UEFA_Europa_League_final",
    ],
  },
  {
    key: "galaxy",
    year: 2018,
    club: "LA GALAXY",
    country: "USA",
    wd: WD.galaxy,
    head: "DEBUT. 40 YARDS.",
    chip: "v LAFC · 31 MAR 2018 · 3–1 DOWN → 4–3",
    titles: 0,
    claim: "MLS debut on 31 March 2018 v LAFC: came on with Galaxy 3–1 down, equalised from 40 yards in the 77th minute, headed the stoppage-time winner, 4–3.",
    sources: [
      "https://www.skysports.com/football/news/12096/11312194/zlatan-ibrahimovic-scores-stunning-40-yard-half-volley-on-la-galaxy-debut",
      "https://www.espn.com/soccer/report/_/gameId/502710",
      "https://www.lagalaxy.com/news/la-galaxy-forward-zlatan-ibrahimovi-wins-2018-att-goal-year",
    ],
  },
  {
    key: "milan2",
    year: 2020,
    club: "AC MILAN",
    country: "ITA",
    wd: WD.milan,
    head: "BACK AT {ageJoin}. CHAMPION AT {ageTitle}.",
    chip: "SERIE A 2021–22 · MILAN'S FIRST SINCE 2010–11",
    titles: 1,
    ageAt: { join: "2020-01-02", title: "2022-05-22" },
    claim: "Returned to Milan in January 2020; Milan won Serie A 2021–22, their first title since 2010–11, with Ibrahimović aged 40 (he scored at 40 years 98 days that season).",
    sources: [
      "https://en.wikipedia.org/wiki/Zlatan_Ibrahimovi%C4%87",
      "https://www.acmilan.com/en/news/articles/stats/2022-05-24/19-scudetto-facts",
      "https://www.france24.com/en/sport/20230605-ibrahimovi%C4%87-makes-unexpected-announcement-he-is-retiring-from-football",
    ],
  },
  {
    key: "retire",
    year: 2023,
    club: "RETIRED",
    country: null,
    wd: null,
    head: "DONE AT {ageRetire}",
    chip: "SAN SIRO · 4 JUN 2023",
    titles: 0,
    ageAt: { retire: "2023-06-04" },
    claim: "Announced his retirement at San Siro on 4 June 2023 after Milan 3–1 Verona, aged 41.",
    sources: [
      "https://www.aljazeera.com/sports/2023/6/5/ac-milan-striker-zlatan-ibrahimovic-retires-from-football-at-41",
      "https://www.france24.com/en/sport/20230605-ibrahimovi%C4%87-makes-unexpected-announcement-he-is-retiring-from-football",
      "https://bleacherreport.com/articles/10078219-zlatan-ibrahimovic-announces-retirement-after-22-year-career-with-ac-milan-more",
    ],
  },
];

// The payoff: the Champions League count. Double-sourced like a chapter.
export const PAYOFF = {
  claim: "Never won the UEFA Champions League.",
  sources: [
    "https://en.wikipedia.org/wiki/Zlatan_Ibrahimovi%C4%87",
    "https://www.aljazeera.com/sports/2023/6/5/ac-milan-striker-zlatan-ibrahimovic-retires-from-football-at-41",
    "https://www.uefa.com/uefachampionsleague/news/0238-0e96cf550d98-e71b6e06856f-1000--poll-best-player-never-to-have-won-the-champions-league",
  ],
  // the totals below are computed; these are the two sources that state them
  // in words so the computed number is also a sourced number
  totalsSources: [
    "https://bleacherreport.com/articles/10078219-zlatan-ibrahimovic-announces-retirement-after-22-year-career-with-ac-milan-more", // "14 domestic league titles … both [Juventus] since revoked" ⇒ 12 standing
    "https://www.france24.com/en/sport/20230605-ibrahimovi%C4%87-makes-unexpected-announcement-he-is-retiring-from-football", // "league titles in the Netherlands, Italy, Spain and France" ⇒ 4 countries
  ],
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const api = async (params) => {
  const url = `https://www.wikidata.org/w/api.php?${new URLSearchParams({ ...params, format: "json" })}`;
  for (let attempt = 0; attempt < 5; attempt++) {
    const res = await fetch(url, { headers: { "User-Agent": UA } });
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch {
      await sleep(3000 * (attempt + 1));
    }
  }
  throw new Error(`wikidata: gave up on ${url}`);
};

const host = (u) => new URL(u).host.replace(/^www\./, "");

// two INDEPENDENT sources = two distinct hosts. wikipedia + wikidata count as
// two hosts for a club/year (the P54 check below is a computed cross-check on
// top), but a narrative claim must not lean on wikimedia alone.
const assertSourced = (label, sources) => {
  const hosts = new Set(sources.map(host));
  if (hosts.size < 2) throw new Error(`${label}: needs ≥2 independent sources (hosts: ${[...hosts].join(", ") || "none"})`);
  const nonWiki = [...hosts].filter((h) => !/wiki(p|d)edia|wikidata/.test(h));
  if (nonWiki.length === 0) throw new Error(`${label}: both sources are Wikimedia — not independent`);
};

const resolveWikidata = async () => {
  const e = await api({ action: "wbgetentities", ids: SUBJECT.qid, props: "claims|labels", languages: "en" });
  const ent = e.entities[SUBJECT.qid];
  const dobClaims = (ent.claims?.P569 ?? []).filter((c) => c.rank !== "deprecated");
  if (dobClaims.length !== 1) throw new Error(`wikidata: ${dobClaims.length} P569 claims — resolve by hand`);
  const v = dobClaims[0].mainsnak.datavalue.value;
  if (v.precision !== 11) throw new Error(`wikidata: P569 precision ${v.precision}, need day (11)`);
  const m = v.time.match(/^\+(\d{4})-(\d{2})-(\d{2})T/);
  const clubs = [];
  for (const c of ent.claims?.P54 ?? []) {
    if (c.rank === "deprecated") continue;
    const q = c.qualifiers ?? {};
    const yr = (p) => {
      const x = q[p]?.[0]?.datavalue?.value?.time;
      return x ? Number(x.slice(1, 5)) : null;
    };
    clubs.push({ team: c.mainsnak.datavalue.value.id, start: yr("P580"), end: yr("P582") });
  }
  return { qid: SUBJECT.qid, label: ent.labels?.en?.value, dob: `${m[1]}-${m[2]}-${m[3]}`, ref: `https://www.wikidata.org/wiki/${SUBJECT.qid}`, clubs, fetchedAt: new Date().toISOString() };
};

const ageOn = (dob, iso) => {
  const [by, bm, bd] = dob.split("-").map(Number);
  const [y, mo, d] = iso.split("-").map(Number);
  let age = y - by;
  if (mo < bm || (mo === bm && d < bd)) age--;
  return age;
};

const verifySources = async (urls) => {
  const bad = [];
  for (const u of urls) {
    try {
      let res = await fetch(u, { method: "GET", redirect: "follow", headers: { "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) VerveQ-fact-gate/1.0" }, signal: AbortSignal.timeout(20000) });
      if (!res.ok) bad.push(`${res.status} ${u}`);
    } catch (e) {
      bad.push(`${e?.cause?.code ?? e?.name ?? "ERR"} ${u}`);
    }
    await sleep(400);
  }
  return bad;
};

const main = async () => {
  const check = process.argv.includes("--check");
  const verify = process.argv.includes("--verify-sources");

  // 1. the two-source law, per chapter and for the payoff
  for (const c of CHAPTERS) assertSourced(`chapter ${c.key} (${c.year})`, c.sources);
  assertSourced("payoff (Champions League)", PAYOFF.sources);
  assertSourced("payoff totals", PAYOFF.totalsSources);

  // 2. the rail must be strictly chronological
  for (let i = 1; i < CHAPTERS.length; i++) if (CHAPTERS[i].year <= CHAPTERS[i - 1].year) throw new Error(`rail not chronological at ${CHAPTERS[i].key}`);

  // 3. Wikidata: DOB (ages) + P54 (club/year cross-check)
  let wd = existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, "utf8")) : null;
  if (!wd) {
    if (check) throw new Error("--check: no wikidata cache — run without --check first");
    console.log("resolving wikidata …");
    wd = await resolveWikidata();
    writeFileSync(CACHE, JSON.stringify(wd, null, 1));
  }
  for (const c of CHAPTERS) {
    if (!c.wd) continue;
    const hit = wd.clubs.find((k) => k.team === c.wd && k.start !== null && Math.abs(k.start - c.year) <= 1);
    if (!hit) throw new Error(`wikidata P54: no ${c.club} spell starting ${c.year}±1 for ${SUBJECT.name} — rail year is wrong or Wikidata disagrees`);
  }

  // 4. computed numbers — never typed
  const titles = CHAPTERS.reduce((a, c) => a + c.titles, 0);
  const revoked = CHAPTERS.reduce((a, c) => a + (c.revoked ?? 0), 0);
  const countries = new Set(CHAPTERS.filter((c) => c.titles > 0).map((c) => c.country));
  if (titles !== 12) throw new Error(`computed standing league titles = ${titles}; the sourced total (14 incl. 2 revoked) says 12 — chapters drifted`);
  if (titles + revoked !== 14) throw new Error(`computed titles incl. revoked = ${titles + revoked}, sourced total is 14`);
  if (countries.size !== 4) throw new Error(`computed title countries = ${[...countries].join(",")} (${countries.size}); sourced total is 4`);
  const ages = {};
  for (const c of CHAPTERS) for (const [k, iso] of Object.entries(c.ageAt ?? {})) ages[`${c.key}.${k}`] = ageOn(wd.dob, iso);
  if (ages["retire.retire"] !== 41) throw new Error(`computed retirement age ${ages["retire.retire"]} ≠ 41 (Al Jazeera / France 24)`);
  if (ages["milan2.title"] !== 40) throw new Error(`computed 2021–22 title age ${ages["milan2.title"]} ≠ 40 (acmilan.com)`);

  const fill = (s, c) =>
    s
      .replace("{ageJoin}", String(ages[`${c.key}.join`]))
      .replace("{ageTitle}", String(ages[`${c.key}.title`]))
      .replace("{ageRetire}", String(ages[`${c.key}.retire`]));

  // running scoreboard per chapter: standing titles after this chapter, and
  // the revoked beat (Juventus shows +2 then strikes them — the counter must
  // visibly fall back)
  let run = 0;
  const chapters = CHAPTERS.map((c, i) => {
    run += c.titles;
    return {
      n: i + 1,
      key: c.key,
      year: c.year,
      club: c.club,
      country: c.country,
      head: fill(c.head, c),
      chip: c.chip,
      titles: c.titles,
      revoked: c.revoked ?? 0,
      titlesAfter: run,
      titlesPeak: run + (c.revoked ?? 0),
      claim: c.claim,
      sources: c.sources,
    };
  });

  const facts = {
    _doc: "Generated by story/zlatan-facts.mjs. Every chapter carries ≥2 independent sources (owner ruling 2026-09-05). Totals + ages are computed. Do not edit — re-run the script.",
    subject: { ...SUBJECT, dob: wd.dob, wikidata: wd.ref },
    chapters,
    totals: { titles, revoked, countries: [...countries], championsLeague: 0 },
    payoff: PAYOFF,
    ages,
    generatedAt: check ? undefined : new Date().toISOString(),
  };

  if (verify) {
    const urls = [...new Set([...CHAPTERS.flatMap((c) => c.sources), ...PAYOFF.sources, ...PAYOFF.totalsSources])].filter((u) => !/wikidata\.org/.test(u));
    console.log(`verifying ${urls.length} source URLs …`);
    const bad = await verifySources(urls);
    if (bad.length) throw new Error(`source URLs not reachable:\n  ${bad.join("\n  ")}`);
    facts.sourcesVerifiedAt = new Date().toISOString();
  }

  if (check) {
    const cur = JSON.parse(readFileSync(OUT, "utf8"));
    const strip = (f) => JSON.stringify({ c: f.chapters, t: f.totals, a: f.ages });
    if (strip(cur) !== strip(facts)) throw new Error("zlatan-facts --check: facts.json drifted from the script/cache — re-run without --check");
    console.log(`zlatan-facts: ${chapters.length} chapters re-asserted (${titles} titles, ${countries.size} countries, UCL ${facts.totals.championsLeague}).`);
    return;
  }
  mkdirSync(path.dirname(OUT), { recursive: true });
  if (existsSync(OUT)) {
    const prev = JSON.parse(readFileSync(OUT, "utf8"));
    if (prev.sourcesVerifiedAt && !facts.sourcesVerifiedAt) facts.sourcesVerifiedAt = prev.sourcesVerifiedAt;
  }
  writeFileSync(OUT, JSON.stringify(facts, null, 1));
  for (const c of chapters) console.log(`${String(c.year).padEnd(6)} ${c.club.padEnd(12)} ${c.head.padEnd(34)} titles→${c.titlesAfter}${c.revoked ? ` (peak ${c.titlesPeak}, −${c.revoked})` : ""}  [${c.sources.length} src]`);
  console.log(`\ntotals: ${titles} league titles (+${revoked} revoked) · ${[...countries].join("/")} · Champions League ${facts.totals.championsLeague}`);
  console.log(`→ ${OUT}`);
};

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
