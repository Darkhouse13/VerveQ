/**
 * Shared building blocks for the static SEO layer (see seo/build.mjs).
 *
 * Every page this layer emits is the BUILT app shell (dist/index.html, hashed
 * bundle and all) with a page-specific <head> block and a server-rendered
 * content block after #root. Crawlers read real HTML; humans get that same
 * HTML instantly, and the app bundle loads underneath so a "Play" tap opens the
 * game with no page load (src/components/seo/SeoPageHost.tsx).
 *
 * Plain .mjs on purpose: it runs as a post-build step on the deploy host,
 * which has node but no tsx.
 */

import { uiFor } from "./pages/gamesIntl.mjs";
import { HOME_CARD } from "./entries.mjs";
import { markSvg, wordmarkSvg } from "../scripts/lib/brand.mjs";

export const ORIGIN = "https://verveq.com";
export const SITE_NAME = "VerveQ";
export const DEFAULT_OG_IMAGE = `${ORIGIN}${HOME_CARD.image}`;

export function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * One stop on a career path. Entries are club-name strings, or
 * `{ name, loan: true }` for a loan spell (about half the paths carry one);
 * passing the object straight to `esc()` printed "[object Object]".
 * `loanLabel` is the visible word for a loan in the page's language.
 */
export function clubStop(entry, loanLabel = "loan") {
  if (entry && typeof entry === "object") {
    const name = esc(entry.name);
    return entry.loan
      ? `<span class="seo-club">${name} <span class="seo-loan">${esc(loanLabel)}</span></span>`
      : `<span class="seo-club">${name}</span>`;
  }
  return `<span class="seo-club">${esc(entry)}</span>`;
}

/** Lowercase ASCII slug: "Atlético Madrid" -> "atletico-madrid". */
export function slugify(value) {
  return String(value)
    .replace(/['’]/g, "")
    .replace(/[øØ]/g, "o")
    .replace(/[æÆ]/g, "ae")
    .replace(/[œŒ]/g, "oe")
    .replace(/ß/g, "ss")
    .replace(/[łŁ]/g, "l")
    .replace(/[đĐ]/g, "d")
    .replace(/ı/g, "i")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function abs(path) {
  return path.startsWith("http") ? path : `${ORIGIN}${path}`;
}

/** "a, b and c" */
export function listJoin(items) {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

export function jsonLd(data) {
  // `</` inside a string would close the script element early.
  return `<script type="application/ld+json">${JSON.stringify(data).replace(/<\//g, "<\\/")}</script>`;
}

export function breadcrumbLd(crumbs) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.name,
      item: abs(c.path),
    })),
  };
}

export function faqLd(faqs) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: stripTags(f.a).replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&") },
    })),
  };
}

export function stripTags(html) {
  return String(html).replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
}

/** What a page says it is written in: our Portuguese is Brazil's. (hreflang stays "pt", for every country that speaks it.) */
export const langTag = (lang) => (lang === "pt" ? "pt-BR" : lang);

/**
 * Club lists ("who played for A and B") and past days' quizzes, kept out of
 * Google alone since this day.
 *
 * On 26 November 2026, two days into a Google core update, every page of ours
 * but the front page went from some fifteen visits a day to none. Until then
 * the club lists had brought 186 people in seventeen days and 4 of them played;
 * the game pages 98, and 51. Lists made from data were 659 of the 1,075 pages
 * offered. Another 208 were one past day's quiz each: four fifths of their
 * words stand on other pages of ours, and in ten weeks two people came to them
 * from Google. Bing still sends readers to them, so for Bing nothing changes, and
 * they stay in the sitemap: Google has to read a page again to let go of it.
 */
export const NOT_FOR_GOOGLE_SINCE = "2026-12-28";
export const notForGoogle = (path) => /^\/(who-played-for|fr\/joueurs|es\/jugadores)\/|\/\d{4}-\d\d-\d\d\/$/.test(path);

/** The site-wide <head> block for one page. */
export function renderHead(page) {
  const url = abs(page.path);
  const ogImage = page.ogImage ? abs(page.ogImage) : DEFAULT_OG_IMAGE;
  const ogTitle = page.ogTitle ?? page.title;
  const ogDescription = page.ogDescription ?? page.description;
  const lines = [
    `<title>${esc(page.title)}</title>`,
    `<meta name="description" content="${esc(page.description)}" />`,
    `<link rel="canonical" href="${esc(url)}" />`,
  ];
  // Indexable pages allow large image previews (search thumbnails, Discover).
  lines.push(`<meta name="robots" content="${esc(page.robots ?? "max-image-preview:large")}" />`);
  if (notForGoogle(page.path)) lines.push(`<meta name="googlebot" content="noindex, follow" />`);
  for (const alt of page.alternates ?? []) {
    lines.push(`<link rel="alternate" hreflang="${esc(alt.lang)}" href="${esc(abs(alt.path))}" />`);
  }
  lines.push(
    `<meta property="og:site_name" content="${SITE_NAME}" />`,
    `<meta property="og:type" content="${esc(page.ogType ?? "website")}" />`,
    `<meta property="og:url" content="${esc(url)}" />`,
    `<meta property="og:title" content="${esc(ogTitle)}" />`,
    `<meta property="og:description" content="${esc(ogDescription)}" />`,
    `<meta property="og:image" content="${esc(ogImage)}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${esc(ogTitle)}" />`,
    `<meta name="twitter:description" content="${esc(ogDescription)}" />`,
    `<meta name="twitter:image" content="${esc(ogImage)}" />`,
  );
  if (page.lang && page.lang !== "en") lines.push(`<meta http-equiv="content-language" content="${esc(langTag(page.lang))}" />`);
  for (const data of page.jsonLd ?? []) lines.push(jsonLd(data));
  lines.push(`<style>${SEO_CSS}</style>`);
  return lines.map((l) => `    ${l}`).join("\n") + "\n";
}

// ── Chrome ───────────────────────────────────────────────────────────────────

const NAV = {
  en: [
    { href: "/games/", label: "Games" },
    { href: "/football-quiz/", label: "Quizzes" },
    { href: "/who-played-for/", label: "Grid answers" },
    { href: "/fr/jeux/", label: "FR" },
    { href: "/es/juegos/", label: "ES" },
    { href: "/pt/jogos/", label: "PT" },
  ],
};

const FOOTER_LINKS = [
  { href: "/games/forgotten-club/", label: "Forgotten Club" },
  { href: "/games/whos-older/", label: "Who's Older?" },
  { href: "/games/missing-letters/", label: "Missing Letters" },
  { href: "/games/football-top-10/", label: "Football top 10 quiz" },
  { href: "/games/daily-football-quiz/", label: "Daily football quiz" },
  { href: "/games/football-grid/", label: "Football grid" },
  { href: "/games/career-path/", label: "Guess the footballer" },
  { href: "/games/higher-or-lower/", label: "Higher or lower football" },
  { href: "/games/football-survival/", label: "Footballer initials quiz" },
  { href: "/games/60-second-football-quiz/", label: "60-second football quiz" },
  { href: "/games/football-duels/", label: "Football quiz with friends" },
  { href: "/football-quiz/", label: "Football quiz questions" },
  { href: "/career-path-quiz/", label: "Career path quiz" },
  { href: "/who-played-for/", label: "Who played for both clubs" },
];

/**
 * The brand lockup for the header bar (VerveQ ONE P4.4): the mark + VERVEQ in
 * cream, as one inline SVG of glyph OUTLINES — no font dependency, so it
 * paints in its final shape on first paint (the pages' system-font rule is a
 * CLS fix). The mark keeps its faint cream rim so the ink square reads on the
 * ink bar. Decorative: the link around it carries the accessible name.
 */
const LOCKUP_H = 64;
const LOCKUP_GAP = 16;
const LOCKUP_CAP = 26; // wordmark cap height ≈ 40% of the mark, centered on it
const LOCKUP_WORD = wordmarkSvg(LOCKUP_H + LOCKUP_GAP, (LOCKUP_H + LOCKUP_CAP) / 2, LOCKUP_CAP);
const LOCKUP_W = Math.ceil(LOCKUP_H + LOCKUP_GAP + LOCKUP_WORD.width);
export const BRAND_LOCKUP_SVG =
  `<svg class="seo-lockup" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${LOCKUP_W} ${LOCKUP_H}" width="${Math.round((LOCKUP_W * 36) / LOCKUP_H)}" height="36" aria-hidden="true" focusable="false">` +
  markSvg(0, 0, LOCKUP_H, { rim: 0.22 }) +
  LOCKUP_WORD.svg +
  `</svg>`;

export function renderBreadcrumbs(crumbs) {
  if (!crumbs || crumbs.length < 2) return "";
  const parts = crumbs.map((c, i) =>
    i === crumbs.length - 1
      ? `<span aria-current="page">${esc(c.name)}</span>`
      : `<a href="${esc(c.path)}">${esc(c.name)}</a>`,
  );
  return `<nav class="crumbs" aria-label="Breadcrumb">${parts.join(" <span aria-hidden=\"true\">/</span> ")}</nav>`;
}

/**
 * The server-rendered content block. `data-seo-path` lets the SPA hide it the
 * moment the visitor navigates into the app (a Play tap), and show it again on
 * Back — the block lives outside #root, so React never owns it.
 */
export function renderBody(page) {
  const ui = page.lang && page.lang !== "en" ? uiFor(page.lang) : null;
  const nav = (ui ? ui.nav : NAV.en)
    .map((n) => `<a href="${n.href}">${esc(n.label)}</a>`)
    .join("");
  const footer = (ui ? ui.nav : FOOTER_LINKS).map((l) => `<a href="${l.href}">${esc(l.label)}</a>`).join("");
  const footerIntro = ui ? esc(ui.footerIntro) : "VerveQ: free football trivia games in your browser.";
  return `    <!--seo:block-->
    <div id="seo" data-seo-path="${esc(page.path)}">
      ${page.hideHeader ? "" : `<header class="seo-top"><div class="seo-top-in">
        <a class="seo-brand" href="/" aria-label="VerveQ home">${BRAND_LOCKUP_SVG}</a>
        <nav class="seo-nav" aria-label="Main">${nav}</nav>
      </div></header>`}
      <main class="seo-main">
        ${renderBreadcrumbs(page.breadcrumbs)}
${page.body}
      </main>
      <footer class="seo-foot">
        <nav class="seo-foot-links" aria-label="Football games">${footer}</nav>
        <p>${footerIntro} <a href="/">Play</a> · <a href="/about/">About</a> · <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a></p>
      </footer>
    </div>
    <!--/seo:block-->
`;
}

/**
 * A launch button. `data-spa` lets the app route it client-side (no reload).
 * `clubs` go along as `with` once it is pressed (SeoPageHost.tsx): in the
 * address they made some 700 of them for crawlers to follow to one game.
 */
export function cta(href, label, { secondary = false, clubs = [] } = {}) {
  return `<a class="seo-cta${secondary ? " seo-cta-2" : ""}" data-spa${clubs.length ? ` data-with="${esc(clubs.join(","))}"` : ""} href="${esc(href)}">${esc(label)}</a>`;
}

const WITH_FRIENDS = {
  en: "Playing with friends? Open a live quiz room",
  fr: "Vous êtes plusieurs ? Ouvrez un salon de quiz en direct",
  es: "¿Juegas con amigos? Abre una sala de quiz en directo",
  pt: "Vai jogar com amigos? Abra uma sala de quiz ao vivo",
};
const CAREERS_WITH_FRIENDS = {
  en: "Playing with friends? Race them on career paths",
  fr: "Vous êtes plusieurs ? Défiez-vous sur les parcours",
  es: "¿Juegas con amigos? Rétalos con trayectorias",
  pt: "Vai jogar com amigos? Dispute as trajetórias com eles",
};

/**
 * The way to a room under a game page's own button. In December 2026 one of a
 * group of friends went round these pages for an hour before finding it.
 * `subject`: the room opens with that game's questions chosen.
 */
export function withFriends(body, lang, subject) {
  const to = `/arena?ref=seo_friends${lang === "en" ? "" : `_${lang}`}${subject ? `&subject=${subject}` : ""}`;
  const link = `<p class="seo-note"><a data-spa href="${esc(to)}">${esc((subject === "career_path" ? CAREERS_WITH_FRIENDS : WITH_FRIENDS)[lang])}</a></p>`;
  const out = body.replace(/^<div class="seo-hero">(?:(?!<div)[\s\S])*?(?=<\/div>)/, (hero) => `${hero}\n${link}`);
  if (out === body) throw new Error("withFriends: the page does not open with its hero");
  return out;
}

export function faqSection(faqs, heading = "FAQ") {
  const items = faqs
    .map((f) => `<details class="seo-faq"><summary>${esc(f.q)}</summary><div>${f.a}</div></details>`)
    .join("\n");
  return `<section><h2>${esc(heading)}</h2>\n${items}\n</section>`;
}

/** `spa: true` marks the links as app launches (SeoPageHost routes them with no page load). */
export function linkGrid(links, { spa = false } = {}) {
  return `<ul class="seo-links">${links
    .map((l) => `<li><a${spa ? " data-spa" : ""} href="${esc(l.href)}"><strong>${esc(l.label)}</strong>${l.note ? `<span>${esc(l.note)}</span>` : ""}</a></li>`)
    .join("")}</ul>`;
}

// Scoped to #seo so the app's Tailwind preflight (same document) can't leak in
// or out. Brand tokens mirror src/index.css. System fonts only: the app's web
// fonts load late (after first paint) and swapping them in reflowed every
// heading — measured CLS 0.13 on the live pages.
export const SEO_CSS = `
html,body{margin:0;background:#0B0D14}
#seo{--ink:#121212;--night:#0B0D14;--panel:#181B25;--line:#333849;--cream:#FFF7F0;--lime:#C6FF1A;--muted:#B5B3B8;color:var(--cream);background:var(--night);color-scheme:dark;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;line-height:1.6;font-size:16px}
#seo *{box-sizing:border-box}
#seo a{color:var(--cream);text-underline-offset:3px}
#seo .seo-top{background:var(--ink);color:var(--cream);margin-bottom:14px;border-bottom:1px solid var(--line)}
#seo .seo-top-in{max-width:880px;margin:0 auto;padding:12px 20px;display:flex;align-items:center;gap:10px 20px;flex-wrap:wrap}
#seo .seo-brand{display:flex;align-items:center;min-height:44px;text-decoration:none;flex:none}
#seo .seo-lockup{display:block;width:auto;height:36px}
#seo .seo-nav{display:flex;gap:14px;flex-wrap:wrap;font:600 14px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
#seo .seo-nav a{display:inline-flex;align-items:center;min-height:44px;color:var(--cream);text-decoration:none;border-bottom:2px solid transparent}
#seo .seo-nav a:hover{border-color:var(--cream)}
#seo .seo-main{max-width:880px;margin:0 auto;padding:8px 20px 48px}
#seo .crumbs{font-size:13px;color:var(--muted);margin:4px 0 14px}
#seo .crumbs a{color:var(--muted)}
#seo h1,#seo h2,#seo h3{font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;line-height:1.15;margin:0;text-wrap:balance}
#seo h1{font-size:clamp(28px,6vw,40px);font-weight:800;margin:6px 0 12px}
#seo h2{font-size:22px;font-weight:700;margin:34px 0 10px}
#seo h3{font-size:18px;font-weight:700;margin:20px 0 6px}
#seo p{margin:0 0 12px}
#seo ul,#seo ol{margin:0 0 14px 22px;padding:0}#seo ul{list-style:disc}#seo ol{list-style:decimal}#seo .seo-scroll{overflow-x:auto;margin:8px 0 18px}#seo .seo-scroll table{margin:0;min-width:520px}
#seo li{margin-bottom:6px}
#seo .seo-tag{display:inline-block;border:1px solid var(--line);border-radius:999px;background:var(--panel);color:var(--cream);font:600 13px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;padding:3px 12px}
#seo .seo-lede{font-size:18px;max-width:680px}
#seo .seo-cta{display:inline-block;border-radius:10px;background:var(--lime);color:var(--ink);font:700 17px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;padding:15px 26px;text-decoration:none;box-shadow:0 5px 0 #7FA80A;margin:6px 10px 11px 0}
#seo .seo-cta-2{background:var(--panel);color:var(--cream);box-shadow:0 5px 0 var(--ink),inset 0 0 0 1px var(--line)}
#seo .seo-cta:active{transform:translateY(3px);box-shadow:0 2px 0 #7FA80A}
#seo .seo-cta-2:active{box-shadow:0 2px 0 var(--ink),inset 0 0 0 1px var(--line)}
#seo a:focus-visible,#seo summary:focus-visible{outline:3px solid var(--cream);outline-offset:2px}
#seo .seo-box{border:1px solid var(--line);border-radius:10px;background:var(--panel);padding:16px 18px;margin:18px 0}
#seo .seo-hero{margin:4px 0 8px}
#seo .seo-note{font-size:14px;color:var(--muted)}
#seo .seo-links{list-style:none;margin:10px 0 18px;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px}
#seo .seo-links li{margin:0}
#seo .seo-links a{display:block;height:100%;border:1px solid var(--line);border-radius:10px;background:var(--panel);padding:12px 14px;text-decoration:none}
#seo .seo-links a:hover{border-color:var(--cream)}
#seo .seo-links span{display:block;font-size:13px;color:var(--muted)}
#seo .seo-faq{border:1px solid var(--line);border-radius:10px;background:var(--panel);margin:0 0 10px;padding:0}
#seo .seo-faq summary{cursor:pointer;font-weight:700;padding:12px 14px}
#seo .seo-faq>div{padding:0 14px 12px}
#seo table{width:100%;border-collapse:collapse;margin:8px 0 18px;background:var(--panel);border:1px solid var(--line);font-size:15px}
#seo th,#seo td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--line);vertical-align:top}
#seo th{background:#232735;color:var(--cream);font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;font-weight:600}
#seo .seo-keep{white-space:nowrap}#seo .seo-under{font-size:13px;color:var(--muted)}
#seo .seo-fit{table-layout:auto;overflow-wrap:break-word}#seo .seo-fit code{font-size:14px;letter-spacing:.06em}@media (max-width:420px){#seo .seo-fit{font-size:14px}#seo .seo-fit th,#seo .seo-fit td{padding:8px}}@media (max-width:374px){#seo .seo-fit{width:calc(100% + 24px);max-width:none;margin-left:-12px;margin-right:-12px;font-size:13px}#seo .seo-fit th,#seo .seo-fit td{padding:8px 5px}#seo .seo-fit .seo-under{font-size:12px}#seo .seo-fit th,#seo .seo-fit td{overflow-wrap:anywhere;hyphens:auto}#seo .seo-fit th:first-child{width:30%}}
#seo .seo-path{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:8px 0}
#seo .seo-loan{font-size:12px;font-weight:600;color:var(--muted)}
#seo .seo-club{border-radius:8px;background:#2A2F40;padding:4px 10px;font-weight:600;font-size:14px}
#seo .seo-arrow{color:var(--muted)}
#seo .seo-q{border:1px solid var(--line);border-radius:10px;background:var(--panel);padding:14px 16px;margin:0 0 14px}
#seo .seo-q h3{margin:0 0 8px}
#seo .seo-q ol{list-style:upper-alpha}
#seo .seo-reveal summary{cursor:pointer;font-weight:700;min-height:44px;display:flex;align-items:center;text-decoration:underline;text-underline-offset:3px}
#seo .seo-grid3{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;max-width:440px;margin:10px 0 16px}
#seo .seo-grid3 div{border-radius:8px;background:var(--panel);min-height:58px;display:grid;place-items:center;text-align:center;font-size:13px;font-weight:700;padding:4px}
#seo .seo-grid3 .h{background:#2A2F40}
#seo .seo-grid3 .x{background:transparent}
#seo .seo-foot{max-width:880px;margin:0 auto;padding:20px;font-size:13px;color:var(--muted);border-top:1px solid var(--line)}
#seo .seo-foot-links{display:flex;flex-wrap:wrap;gap:0 14px;margin-bottom:10px}
#seo .seo-foot-links a,#seo .seo-foot p a{display:inline-flex;align-items:center;min-height:44px}
#seo .seo-foot a{color:var(--muted)}
#seo .seo-pick ol{margin-left:0;list-style:none;display:grid;gap:8px}
#seo .seo-pick li{margin:0}
#seo .seo-pick label{position:relative;display:flex;align-items:center;min-height:44px;padding:8px 14px;border-radius:10px;background:#2A2F40;font-weight:600;cursor:pointer}
#seo .seo-pick label.s{display:inline-flex;padding:0;background:none;font-weight:700;text-decoration:underline;text-underline-offset:3px}
#seo .seo-pick input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer}
#seo .seo-pick label:has(:focus-visible){outline:3px solid var(--cream);outline-offset:2px}
#seo .seo-pick .a{margin:4px 0 0}
#seo .seo-pick .seo-club{background:none;box-shadow:inset 0 0 0 1px #3A4055}
#seo .seo-pick .seo-path{margin-bottom:14px}
@supports selector(:has(a)){#seo .seo-pick:not(:has(:checked)) .a,#seo .seo-pick:has(:checked) .s{display:none}}
#seo .seo-pick:has(:checked) label{pointer-events:none}
#seo .seo-pick li label:has(:checked){background:#FF3633;color:var(--ink)}
#seo .seo-pick:has(:checked) li.r label{background:#00D170;color:var(--ink)}
#seo .seo-quiz{counter-reset:right seen}
#seo .seo-pick li :checked{counter-increment:seen}
#seo .seo-pick li.r :checked{counter-increment:seen right}
#seo .seo-score{display:none}
#seo .seo-quiz:has(li :checked) .seo-score{display:flex;align-items:center;justify-content:space-between;gap:12px;position:sticky;bottom:0;z-index:1;margin:0 -20px;padding:8px 20px calc(8px + env(safe-area-inset-bottom));background:var(--ink);border-top:1px solid var(--line)}
html:has(#seo .seo-score){scroll-padding-bottom:96px}
@keyframes seo-score{0%,99%{pointer-events:none}}#seo .seo-score .seo-cta{animation:seo-score .7s}
#seo .seo-score p{margin:0;font-size:15px;line-height:1.3;color:var(--muted)}
#seo .seo-score b{display:block;font-size:18px;color:var(--cream);white-space:nowrap}
#seo .seo-score .y::before{content:counter(right)}
#seo .seo-score .x::before{content:counter(seen)}
#seo .seo-score .seo-cta{margin:0 0 5px;padding-left:16px;padding-right:16px}
#seo .seo-find{max-width:680px;border:1px solid var(--line);border-radius:10px;background:var(--panel);padding:12px 14px 14px;margin:4px 0 14px;scroll-margin-top:8px}
#seo .seo-find .t{display:block;font-size:17px;margin-bottom:8px}
#seo .seo-find .f{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:10px}
#seo .seo-find label{scroll-margin-top:12px;position:relative;display:block;font-size:13px;font-weight:600;color:var(--muted)}
#seo .seo-find input{display:block;box-sizing:border-box;width:100%;min-height:46px;margin-top:4px;padding:8px 12px;border:1px solid #4A5168;border-radius:10px;background:var(--ink);color:var(--cream);font:inherit;font-size:16px;font-weight:600}
#seo .seo-find input::placeholder{color:#8B91A5;opacity:1;font-weight:400}
#seo .seo-find input:focus{outline:3px solid var(--cream);outline-offset:1px}
#seo .seo-find ul{list-style:none;margin:0;padding:0}
#seo .seo-find .pick{position:absolute;z-index:3;left:0;right:0;top:100%;margin-top:6px;border:1px solid #4A5168;border-radius:10px;background:#2A2F40;overflow:hidden;box-shadow:0 10px 24px rgb(0 0 0/.5)}
#seo .seo-find .pick li{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:44px;margin:0;padding:4px 12px;font-size:16px;color:var(--cream);cursor:pointer}
#seo .seo-find .pick li:hover,#seo .seo-find .pick [aria-selected=true]{background:#3A4055}
#seo .seo-find .pick .no{color:var(--muted);cursor:default;background:none}
#seo .seo-find .pick span{font-size:13px;color:var(--muted)}
#seo .seo-find .out p{margin:12px 0 6px}
#seo .seo-find .out li{margin:0;padding:8px 0;border-top:1px solid var(--line);font-size:16px}
#seo .seo-find .out span{display:block;font-size:14px;color:var(--muted)}
#seo .seo-find .out .s{margin-bottom:0;font-size:13px;color:var(--muted)}
#seo .seo-find button{min-height:44px;margin-top:4px;padding:8px 16px;border:0;border-radius:10px;background:#2A2F40;color:var(--cream);font:inherit;font-size:16px;font-weight:600;cursor:pointer}
#seo .seo-try{display:none;max-width:680px;border:1px solid var(--line);border-radius:10px;background:var(--panel);padding:12px 14px 14px;margin:4px 0 14px}
@supports selector(:has(a)){#seo .seo-try{display:block}}
#seo .seo-try .t{display:block;font-size:13px;font-weight:600;color:var(--muted);margin-bottom:4px}
#seo .seo-try fieldset{border:0;margin:0;padding:0;min-width:0}
#seo .seo-try fieldset+fieldset,#seo .seo-try .m{display:none}
#seo .seo-try fieldset:has(:checked)+fieldset{display:block;margin-top:14px;padding-top:12px;border-top:1px solid var(--line)}
#seo .seo-try legend{padding:0;font-size:17px;font-weight:700;line-height:1.3;float:left;width:100%;margin-bottom:10px}
#seo .seo-try .o{clear:both;display:flex;flex-wrap:wrap;gap:8px}
#seo .seo-try label{position:relative;display:inline-flex;align-items:center;min-height:44px;padding:6px 14px;border-radius:10px;background:#2A2F40;font-size:16px;font-weight:600;cursor:pointer}
#seo .seo-try input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer}
#seo .seo-try label:has(:focus-visible){outline:3px solid var(--cream);outline-offset:2px}
#seo .seo-try fieldset:has(:checked) label{pointer-events:none}
#seo .seo-try fieldset:has(:checked) label:not(.r):not(:has(:checked)){display:none}
#seo .seo-try label:has(:checked){background:#FF3633;color:var(--ink)}
#seo .seo-try fieldset:has(:checked) label.r{background:#00D170;color:var(--ink)}
#seo .seo-try fieldset p{margin:8px 0 0;font-size:15px}
#seo .seo-try p span{display:none}
#seo .seo-try fieldset:has(:checked) p span{display:inline}
#seo .seo-try fieldset:has(.r :checked) .n,#seo .seo-try fieldset:not(:has(.r :checked)) .y{display:none}
#seo .seo-try fieldset:last-of-type:has(:checked)~.m{display:block;margin:12px 0 0;color:var(--muted);font-size:15px}
@media (max-width:520px){#seo .seo-nav{gap:0 14px;flex-wrap:nowrap;max-width:100%;overflow-x:auto;white-space:nowrap;scrollbar-width:none}#seo .seo-top-in{padding:8px 20px 4px;row-gap:0}#seo .crumbs{margin:0 0 8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#seo .seo-hero:has(.seo-try) .seo-tag{display:none}#seo .seo-try{padding:10px 12px 12px}#seo .seo-cta{display:block;text-align:center;margin:8px 0 13px}}
#seo[data-seo-path="/"]{background:transparent;font-family:"Space Grotesk",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
#seo[data-seo-path="/"] .seo-main,#seo[data-seo-path="/"] .seo-foot{max-width:1064px}
#seo[data-seo-path="/"] h1,#seo[data-seo-path="/"] h2,#seo[data-seo-path="/"] h3,#seo[data-seo-path="/"] strong,#seo[data-seo-path="/"] summary{font-family:"Space Grotesk",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
#seo[data-seo-path="/"] .seo-main>h2:first-child,#seo[data-seo-path="/"] .seo-main>section:first-child>h2:first-child{margin-top:8px}
`
  .replace(/\n/g, "")
  .trim();
