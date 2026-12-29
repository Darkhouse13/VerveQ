/**
 * Static SEO layer generator.
 *
 * Runs at the end of `vite build` (vite.config.ts `seoStaticLayer` plugin, in
 * writeBundle, i.e. BEFORE vite-plugin-pwa builds the precache in closeBundle)
 * and standalone: `node seo/build.mjs [--dist dist] [--refresh-snapshot]`.
 *
 * Emits into dist/:
 *   index.html                 homepage: shell + home head + static block
 *   app-shell.html             SPA fallback for every other route (noindex)
 *   entry/<id>.html            the same shell with a mode's link-preview card,
 *                              served for that mode's entry paths (entries.mjs,
 *                              deploy/nginx.conf `$spa_shell`)
 *   games/**, football-quiz/**, who-played-for/**, career-path-quiz/**
 *   sitemap.xml                every generated page
 *   page-dates.json            when each page's words last changed (pageDates.mjs)
 *
 * The daily quiz archive comes from prod Convex (seoArchive:dailyQuizArchive)
 * when VITE_CONVEX_URL is set, falling back to the committed snapshot in
 * seo/snapshots/. The build never writes into the repo unless asked
 * (--refresh-snapshot): the deploy host refuses to build from a dirty tree.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { NOT_FOR_GOOGLE_SINCE, ORIGIN, esc, langTag, notForGoogle, renderBody, renderHead } from "./lib.mjs";
import { buildGamePages, otherGamesEn } from "./pages/games.mjs";
import { buildDailyPages, dailyCard } from "./pages/dailies.mjs";
import { careerQuestions } from "./pages/careerPick.mjs";
import { buildQuizArchive } from "./pages/quizArchive.mjs";
import { easeOf } from "./pages/quizFigures.mjs";
import { buildIntlQuizArchive, loadTranslations, questionKey } from "./pages/quizArchiveIntl.mjs";
import { buildPairPages } from "./pages/pairs.mjs";
import { FINDER_DIR } from "./gridFinder.mjs";
import { buildPlayerPages } from "./pages/players.mjs";
import { buildHome } from "./pages/home.mjs";
import { buildAbout } from "./pages/about.mjs";
import { buildIntlGamePages, otherGames, LANG_GROUPS } from "./pages/gamesIntl.mjs";
import { loadPlayers } from "./data.mjs";
import { NIGHTLY, datePages, wordsHash } from "./pageDates.mjs";
import { CARDS, cardFor, renderCards } from "./og.mjs";
import { ENTRY_CARDS, HOME_CARD } from "./entries.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SNAPSHOT = path.join(HERE, "snapshots", "daily-quiz-archive.json");

const EDITIONS_SNAPSHOT = path.join(HERE, "snapshots", "daily-editions.json");

/** Every page's words and since when, as the build before left them on the live site. */
const PAGE_DATES = "page-dates.json";
const PAGE_DATES_SNAPSHOT = path.join(HERE, "snapshots", PAGE_DATES);

const HEAD_RE = /<!--seo:head:start-->[\s\S]*?<!--seo:head:end-->\n?/;
const BODY_MARK = "<!--seo:body-->";

async function fetchQuery(convexUrl, name, ok, args = {}) {
  const url = `${convexUrl.replace(/\/$/, "")}/api/query`;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: `seoArchive:${name}`, args, format: "json" }),
        signal: AbortSignal.timeout(20000),
      });
      const json = await res.json();
      if (json.status === "success" && ok(json.value)) return json.value;
      throw new Error(`bad response: ${JSON.stringify(json).slice(0, 200)}`);
    } catch (err) {
      console.warn(`[seo] ${name} fetch attempt ${attempt} failed: ${err.message}`);
      await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
  }
  return null;
}

/** The game's own translations of every question, on `q.tr`; the committed snapshot's if the game cannot be read. */
async function addTranslations(convexUrl, live) {
  const questions = live.days.flatMap((d) => d.questions);
  await Promise.all(["fr", "es", "pt"].map(async (lang) => {
    const ids = [...new Set(questions.map((q) => q.checksum).filter(Boolean))];
    const parts = [];
    for (let i = 0; i < ids.length; i += 400) parts.push(fetchQuery(convexUrl, "quizTranslations", Array.isArray, { locale: lang, checksums: ids.slice(i, i + 400) }));
    const read = await Promise.all(parts);
    const said = new Map(read.flatMap((r) => r ?? []).map((t) => [t.checksum, t]));
    const kept = new Map();
    if (read.includes(null) && existsSync(SNAPSHOT))
      for (const q of JSON.parse(readFileSync(SNAPSHOT, "utf8")).days.flatMap((d) => d.questions)) if (q.tr?.[lang]) kept.set(questionKey(q), q.tr[lang]);
    for (const q of questions) {
      const t = said.get(q.checksum);
      const options = t && q.options.map((o) => t.options[t.values.indexOf(o)]);
      const tr = options?.every(Boolean) ? { question: t.question, options, explanation: t.explanation } : kept.get(questionKey(q));
      if (tr) q.tr = { ...q.tr, [lang]: tr };
    }
  }));
  for (const q of questions) {
    q.ease = easeOf(q.checksum);
    delete q.checksum;
  }
}

async function loadArchive({ refreshSnapshot }) {
  const convexUrl = process.env.VITE_CONVEX_URL;
  // DEV deployments are a clone and can drift; only prod is the archive of record.
  const live = convexUrl && /different-lynx-153/.test(convexUrl) ? await fetchQuery(convexUrl, "dailyQuizArchive", (v) => Array.isArray(v?.days)) : null;
  if (live) {
    await addTranslations(convexUrl, live);
    if (refreshSnapshot) {
      mkdirSync(path.dirname(SNAPSHOT), { recursive: true });
      // What the hand-made files say already is not kept twice.
      const byHand = { fr: loadTranslations("fr"), es: loadTranslations("es") };
      const slim = (q) => {
        const tr = Object.fromEntries(Object.entries(q.tr ?? {}).filter(([lang]) => !byHand[lang]?.[questionKey(q)]));
        return { ...q, tr: Object.keys(tr).length ? tr : undefined };
      };
      writeFileSync(SNAPSHOT, JSON.stringify({ ...live, days: live.days.map((d) => ({ ...d, questions: d.questions.map(slim) })) }));
      console.log(`[seo] snapshot refreshed (${live.days.length} days)`);
    }
    return { archive: live, source: "live" };
  }
  if (existsSync(SNAPSHOT)) return { archive: JSON.parse(readFileSync(SNAPSHOT, "utf8")), source: "snapshot" };
  return { archive: { days: [] }, source: "none" };
}

/** Last week's closed editions of the daily reel games, same source and fallback as the archive. */
async function loadEditions({ refreshSnapshot }) {
  const convexUrl = process.env.VITE_CONVEX_URL;
  const live =
    convexUrl && /different-lynx-153/.test(convexUrl)
      ? await fetchQuery(convexUrl, "dailyEditions", (v) => Array.isArray(v?.older) && Array.isArray(v?.letters) && Array.isArray(v?.forgotten))
      : null;
  if (live && refreshSnapshot) writeFileSync(EDITIONS_SNAPSHOT, JSON.stringify(live));
  return live ?? JSON.parse(readFileSync(EDITIONS_SNAPSHOT, "utf8"));
}

/** Live when the build may use the network (as the archive), else the committed copy. */
async function loadPageDates({ refreshSnapshot }) {
  if (/different-lynx-153/.test(process.env.VITE_CONVEX_URL ?? "")) {
    try {
      const res = await fetch(`${ORIGIN}/${PAGE_DATES}`, { signal: AbortSignal.timeout(20000) });
      const live = await res.json();
      if (!Array.isArray(live["/games/"])) throw new Error("not the page dates");
      if (refreshSnapshot) writeFileSync(PAGE_DATES_SNAPSHOT, JSON.stringify(live));
      return { before: live, from: "live" };
    } catch (err) {
      console.warn(`[seo] page dates fetch failed: ${err.message}`);
    }
  }
  return { before: JSON.parse(readFileSync(PAGE_DATES_SNAPSHOT, "utf8")), from: "snapshot" };
}

// ── Samples for the game pages ───────────────────────────────────────────────

/** Ten careers most fans know something about, the plainest first. */
const CAREER_SAMPLES = ["cp-beckham", "cp-rooney", "cp-lewandowski", "cp-kante", "cp-torres", "cp-seedorf", "cp-yaya-toure", "cp-van-nistelrooy", "cp-cannavaro", "cp-anelka"];

function careerSamples(careerPaths) {
  const list = CAREER_SAMPLES.map((id) => careerPaths.find((c) => c.id === id)).filter(Boolean);
  return Object.fromEntries(["en", "fr", "es", "pt"].map((lang) => [lang, careerQuestions(list, careerPaths, { lang })]));
}

/** Five of the questions friends get in a career path room, best known first. */
function roomSamples() {
  const rooms = JSON.parse(readFileSync(path.resolve(HERE, "../convex/data/careerRooms.json"), "utf8"));
  return ["Antoine Griezmann", "Sadio Mané", "Jamie Vardy", "Rúben Dias", "Édouard Mendy"]
    .map((name) => rooms.find((q) => q.correctAnswer === name))
    .filter(Boolean);
}

function sampleGrid(players) {
  const rows = ["Arsenal", "Chelsea", "Barcelona"];
  const cols = ["France", "Brazil", "Spain"];
  const cells = [];
  let n = 1;
  for (const r of rows) for (const c of cols) {
    const fits = players.filter((p) => p.nation === c && p.clubs.some((cl) => cl.name === r)).map((p) => p.name);
    if (fits.length === 0) return null;
    cells.push({ n: n++, row: r, col: c, players: fits.slice(0, 6) });
  }
  return { rows, cols, cells };
}

/**
 * The two initials with the most right answers in Survival, counted over every
 * list the game accepts names from (convex/survivalSessions.ts), and the best
 * known footballers who have them.
 */
export function initialsExamples(many = 8) {
  const data = (file) => JSON.parse(readFileSync(path.resolve(HERE, "../convex/data", file), "utf8"));
  const plain = (name) => name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const initialsOf = (name) => name.normalize("NFD").replace(/\p{M}/gu, "").replace(/[Øø]/g, "O").split(/\s+/).map((w) => w[0]?.toUpperCase() ?? "").join("");
  const names = new Map();
  const add = (key, name) => names.set(key, (names.get(key) ?? new Set()).add(plain(name)));
  for (const [key, list] of Object.entries(data("survival_initials_map.json.txt").initials_map)) list.forEach((n) => add(key, n));
  for (const [key, list] of Object.entries(data("survival_also.json"))) list.forEach((n) => add(key, n));
  for (const p of data("known_players.json")) add(initialsOf(p.name), p.name);
  const famous = [...data("gridPeople.json").famous].sort((a, b) => b[2] - a[2]).map(([, name]) => name);
  return [...names]
    .filter(([key]) => /^[A-Z]{2}$/.test(key))
    .sort((a, b) => b[1].size - a[1].size)
    .slice(0, many)
    .map(([initials, all]) => ({
      initials,
      count: all.size,
      players: famous.filter((name) => initialsOf(name) === initials && all.has(plain(name))).slice(0, 3),
    }));
}

// ── Assembly ────────────────────────────────────────────────────────────────

/** hreflang: every member of a language group lists all members + x-default. */
function attachAlternates(pages, archiveGroups = []) {
  const byPath = new Map(pages.map((p) => [p.path, p]));
  // Quiz archive: English day/topic/hub pages + whichever translations exist.
  const archive = new Map();
  for (const g of archiveGroups) {
    if (!byPath.has(g.en)) continue;
    const entry = archive.get(g.key) ?? { en: g.en };
    entry[g.lang] = g.path;
    archive.set(g.key, entry);
  }
  for (const group of [...Object.values(LANG_GROUPS), ...archive.values()]) {
    const alts = Object.entries(group).map(([lang, path]) => ({ lang, path }));
    alts.push({ lang: "x-default", path: group.en });
    for (const { path } of Object.entries(group).map(([, path]) => ({ path }))) {
      const page = byPath.get(path);
      if (!page) throw new Error(`[seo] hreflang group references missing page ${path}`);
      page.alternates = alts;
    }
  }
}

/**
 * Static pages paint from their own HTML + inline CSS alone. Everything the
 * app needs (its stylesheet, web fonts, the module bundle and its preloads) is
 * only needed once Play is tapped, so none of it may compete with first paint
 * on a slow phone:
 *   - stylesheets (app CSS, Google Fonts) load non-blocking;
 *   - modulepreloads are dropped;
 *   - the bundle is injected after `load` when the browser is idle, or at the
 *     first interaction, whichever comes first. A Play tap before it arrives is
 *     just a normal link into the game.
 */
function deferApp(html) {
  html = html.replace(
    /<link rel="stylesheet" (crossorigin )?href="([^"]+)" ?\/?>/g,
    (_m, co, href) =>
      `<link rel="preload" as="style" ${co ?? ""}href="${href}" onload="this.onload=null;this.rel='stylesheet'"><noscript><link rel="stylesheet" ${co ?? ""}href="${href}"></noscript>`,
  );
  html = html.replace(/\s*<link rel="(?:modulepreload|preconnect)"[^>]*>/g, "");
  const entry = html.match(/<script type="module" crossorigin src="([^"]+)"><\/script>/);
  if (!entry) throw new Error("[seo] app entry script not found in the built shell");
  const loader = `<script>(function(){var d=0;function go(){if(d)return;d=1;var e=document.createElement("script");e.type="module";e.crossOrigin="";e.src=${JSON.stringify(entry[1])};document.head.appendChild(e);}addEventListener("load",function(){"requestIdleCallback"in window?requestIdleCallback(go,{timeout:2500}):setTimeout(go,1200)});["pointerdown","keydown","touchstart","scroll"].forEach(function(t){addEventListener(t,go,{once:true,passive:true})})})();</script>`;
  return html.replace(entry[0], loader);
}

function toHtml(template, page, { deferAppCss }) {
  let html = template.replace(HEAD_RE, `<!--seo:head:start-->\n${renderHead(page)}${page.extraHead ? `    ${page.extraHead}\n` : ""}    <!--seo:head:end-->\n`);
  if (!html.includes(BODY_MARK)) throw new Error("app shell is missing the <!--seo:body--> marker");
  html = html.replace(BODY_MARK, `${BODY_MARK}\n${renderBody(page)}`);
  if (page.lang && page.lang !== "en") html = html.replace(/<html lang="en">/, `<html lang="${langTag(page.lang)}">`);
  // A reading page keeps its own title face from the first paint on: the app's
  // stylesheet comes before the app itself, and for a moment the title stood in
  // capitals (index.css; SeoPageHost.tsx takes the class off inside a game).
  if (page.path !== "/") html = html.replace(/<html lang="([^"]+)">/, '<html lang="$1" class="seo-static-page">');
  if (deferAppCss) html = deferApp(html);
  return html;
}

/**
 * No two files of the build may need each other to start: the one that runs
 * first finds the other empty, and the whole site stays blank ("o is not a
 * function", 27 December 2026, caught before release). Unit tests and the dev
 * server cannot see it; it only exists once the code is cut into files.
 */
export function checkNoCircles(manifest) {
  if (!manifest) return;
  const state = new Map();
  const visit = (key, way) => {
    if (state.get(key) === "done") return;
    if (state.get(key) === "open") {
      const circle = [...way.slice(way.indexOf(key)), key].map((k) => manifest[k].file);
      throw new Error(`[seo] these files need each other to start: ${circle.join(" -> ")}`);
    }
    state.set(key, "open");
    for (const k of manifest[key]?.imports ?? []) visit(k, [...way, key]);
    state.set(key, "done");
  };
  for (const key of Object.keys(manifest)) visit(key, []);
}

/**
 * Stops the build when a daily's first load would fetch the 3D engine: the
 * screens ask for it themselves, once something is on the page. One stray
 * import cost Career Path 257 KB and two seconds on a slow phone. No manifest,
 * no check (tests build from the bare source page).
 */
export function checkFirstLoad(manifest, screens) {
  if (!manifest) return;
  const seen = new Set();
  const visit = (key, from) => {
    if (seen.has(key)) return;
    seen.add(key);
    const chunk = manifest[key];
    if (!chunk) throw new Error(`[seo] ${key} is not in the build manifest`);
    if (/attic-engine/.test(chunk.file)) throw new Error(`[seo] ${from} pulls the 3D engine into the first load`);
    for (const k of chunk.imports ?? []) visit(k, key);
  };
  for (const s of screens) visit(s, s);
}

/**
 * The SPA shell (noindex) with one preview card's og:/twitter: tags. The
 * default card goes into app-shell.html; each entry card into entry/<id>.html.
 */
function appShell(template, card = HOME_CARD) {
  const image = `${ORIGIN}${card.image}`;
  const url = card.paths ? `${ORIGIN}${card.paths[0]}` : null;
  const head = [
    `<title>VerveQ — Football Trivia Games</title>`,
    `<meta name="description" content="Free football trivia games: Forgotten Club, Who's Older, Missing Letters, career path, a daily quiz and more." />`,
    // The SPA's routes are not the indexable surface — the static pages are.
    `<meta name="robots" content="noindex, follow" />`,
    `<meta property="og:site_name" content="VerveQ" />`,
    `<meta property="og:type" content="website" />`,
    ...(url ? [`<meta property="og:url" content="${esc(url)}" />`] : []),
    `<meta property="og:title" content="${esc(card.ogTitle)}" />`,
    `<meta property="og:description" content="${esc(card.ogDescription)}" />`,
    `<meta property="og:image" content="${esc(image)}" />`,
    `<meta property="og:image:type" content="image/jpeg" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="${esc(card.imageAlt)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${esc(card.ogTitle)}" />`,
    `<meta name="twitter:description" content="${esc(card.ogDescription)}" />`,
    `<meta name="twitter:image" content="${esc(image)}" />`,
  ]
    .map((l) => `    ${l}`)
    .join("\n");
  return template.replace(HEAD_RE, `<!--seo:head:start-->\n${head}\n    <!--seo:head:end-->\n`);
}

function sitemapXml(entries) {
  const urls = entries
    .map((e) => `  <url>\n    <loc>${ORIGIN}${e.path}</loc>${e.lastmod ? `\n    <lastmod>${e.lastmod}</lastmod>` : ""}\n  </url>`)
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

/** Every internal link on every page must resolve — no generated 404s. */
function checkLinks(pages, extraPaths) {
  const known = new Set([...pages.map((p) => p.path), ...extraPaths]);
  const broken = [];
  for (const p of pages) {
    const body = p.body ?? "";
    for (const m of body.matchAll(/href="(\/[^"#?]*)/g)) {
      const href = m[1];
      if (known.has(href)) continue;
      // App routes (App.tsx), not static pages: the Play buttons and the footer.
      if (/^\/(home|daily|daily-survival|career-path|verve-grid|higher-lower|blitz|duels|arena|ranks|leaderboard|compete|privacy|terms|play|weekend|older|whos-older|letters|missing-letters|forgotten|forgotten-club|top10|top-10)(\/|$)/.test(href)) continue;
      if (href === "/sitemap.xml") continue;
      broken.push(`${p.path} -> ${href}`);
    }
  }
  return broken;
}

export async function generate({ distDir, refreshSnapshot = false, log = console.log } = {}) {
  const templatePath = path.join(distDir, "index.html");
  // Re-runnable: a dist/ that was already processed gets its block stripped.
  const template = readFileSync(templatePath, "utf8").replace(/\n?    <!--seo:block-->[\s\S]*?<!--\/seo:block-->\n?/, "\n");
  if (!HEAD_RE.test(template)) throw new Error("app shell is missing the <!--seo:head:start/end--> markers");

  const [{ archive, source }, editions, { before, from }] = await Promise.all([
    loadArchive({ refreshSnapshot }),
    loadEditions({ refreshSnapshot }),
    loadPageDates({ refreshSnapshot }),
  ]);
  const { players, careerPaths } = loadPlayers();
  const quiz = buildQuizArchive(archive);
  const frQuiz = buildIntlQuizArchive(archive, "fr");
  const esQuiz = buildIntlQuizArchive(archive, "es");
  const ptQuiz = buildIntlQuizArchive(archive, "pt");
  const uniqueQuestions = [...new Map(archive.days.flatMap((d) => d.questions).filter((q) => !q.imageUrl).map((q) => [q.question, q])).values()];
  const playerPages = buildPlayerPages({ quizQuestions: uniqueQuestions });
  const ctx = {
    recentQuizDays: quiz.recentDays,
    ofTheDay: { en: quiz.ofTheDay, fr: frQuiz.ofTheDay, es: esQuiz.ofTheDay, pt: ptQuiz.ofTheDay },
    topicPages: quiz.topicPages,
    topPairPages: playerPages.topPairPages,
    careerSets: playerPages.careerSets,
    careerSamples: careerSamples(careerPaths),
    roomSamples: roomSamples(),
    sampleGrid: sampleGrid(players),
    initialsExamples: initialsExamples(),
  };
  const home = buildHome(ctx);
  const gamePages = buildGamePages(ctx);
  const intlPages = buildIntlGamePages(ctx);
  const dailyPages = buildDailyPages(editions, { en: otherGamesEn, fr: (key) => otherGames("fr", key), es: (key) => otherGames("es", key), pt: (key) => otherGames("pt", key) });
  const pages = [...gamePages, ...dailyPages, ...buildPairPages(), ...intlPages, ...quiz.pages, ...frQuiz.pages, ...esQuiz.pages, ...ptQuiz.pages, ...playerPages.pages, buildAbout(ctx)];
  attachAlternates([home, ...pages], [...frQuiz.groups, ...esQuiz.groups, ...ptQuiz.groups]);

  // Preview cards: one per game and language and one per content section.
  const cardUrls = await renderCards(distDir, CARDS);
  const intlCard = new Map();
  for (const [key, group] of Object.entries(LANG_GROUPS)) {
    for (const lang of ["fr", "es", "pt"]) intlCard.set(group[lang], `${lang}-${key}`);
  }
  for (const p of pages) {
    const id = dailyCard(p.path) ?? intlCard.get(p.path) ?? cardFor(p.path);
    if (id && cardUrls[id]) p.ogImage = cardUrls[id];
  }

  const paths = new Set();
  for (const p of [home, ...pages]) {
    if (paths.has(p.path)) throw new Error(`[seo] duplicate page path ${p.path}`);
    paths.add(p.path);
  }
  const broken = checkLinks([home, ...pages], ["/"]);
  if (broken.length) throw new Error(`[seo] ${broken.length} broken internal links, e.g.\n${broken.slice(0, 20).join("\n")}`);

  const hashes = {};
  for (const page of pages) {
    const out = path.join(distDir, page.path, "index.html");
    mkdirSync(path.dirname(out), { recursive: true });
    const html = toHtml(template, page, { deferAppCss: true });
    writeFileSync(out, html);
    hashes[page.path] = wordsHash(html);
  }
  mkdirSync(path.join(distDir, FINDER_DIR), { recursive: true });
  for (const [name, data] of playerPages.finder) writeFileSync(path.join(distDir, FINDER_DIR, name), JSON.stringify(data));
  const manifestPath = path.join(distDir, ".vite", "manifest.json");
  const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) : null;
  checkNoCircles(manifest);
  writeFileSync(path.join(distDir, "app-shell.html"), appShell(template));
  mkdirSync(path.join(distDir, "entry"), { recursive: true });
  for (const card of ENTRY_CARDS) {
    checkFirstLoad(manifest, card.screens ?? []);
    writeFileSync(path.join(distDir, "entry", `${card.id}.html`), appShell(template, card));
  }
  const homeHtml = toHtml(template, home, { deferAppCss: false });
  writeFileSync(templatePath, homeHtml);
  hashes[home.path] = wordsHash(homeHtml);
  const dates = datePages(hashes, before, new Date().toISOString().slice(0, 10));
  writeFileSync(path.join(distDir, PAGE_DATES), JSON.stringify(dates));

  const entries = [home, ...pages].filter((p) => !p.noSitemap).map((p) => {
    const day = p.path.match(/^\/football-quiz\/(\d{4}-\d{2}-\d{2})\/$/);
    // Only a date we can stand behind: search engines stop trusting a sitemap
    // that says everything changed today.
    const lastmod = day ? day[1] : (p.lastmod ?? (NIGHTLY.has(p.path) ? null : dates[p.path][1]));
    // What a page tells Google changed too, and Google should come and read it.
    return { path: p.path, lastmod: notForGoogle(p.path) && !(lastmod > NOT_FOR_GOOGLE_SINCE) ? NOT_FOR_GOOGLE_SINCE : lastmod };
  });
  entries.push({ path: "/privacy", lastmod: null }, { path: "/terms", lastmod: null });
  writeFileSync(path.join(distDir, "sitemap.xml"), sitemapXml(entries));

  log(
    `[seo] ${pages.length + 1} pages (archive: ${source}, ${quiz.recentDays.length} days, fr ${frQuiz.dayCount}, es ${esQuiz.dayCount}, pt ${ptQuiz.dayCount}; pairs ${playerPages.counts.pairs}, club×nation ${playerPages.counts.nations}, club hubs ${playerPages.counts.hubs}, career sets ${playerPages.counts.careerSets}; page dates: ${from})`,
  );
  return { pages: [home, ...pages], source };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const distIdx = args.indexOf("--dist");
  const distDir = path.resolve(HERE, "..", distIdx >= 0 ? args[distIdx + 1] : "dist");
  generate({ distDir, refreshSnapshot: args.includes("--refresh-snapshot") }).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
