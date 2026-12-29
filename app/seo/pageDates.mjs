/**
 * When each page last changed, for the sitemap's <lastmod>.
 *
 * A search engine only comes back early for a date it can trust, so a date
 * moves only when a page's own words do: the build compares them with what the
 * live site says it had (/page-dates.json, written by the build before), and
 * keeps the date when they are the same. A new design changes nothing here.
 */
import { createHash } from "node:crypto";

/**
 * Pages that say something of the day every day (a question, the newest quiz):
 * a date would say "changed" every night, so they carry none.
 */
export const NIGHTLY = new Set(["/", "/games/daily-football-quiz/", "/fr/jeux/quiz-foot-du-jour/", "/es/juegos/quiz-de-futbol-diario/", "/pt/jogos/quiz-de-futebol-diario/"]);

/** What a reader reads: title, description and the text of <main>. */
export function pageWords(html) {
  const title = html.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? "";
  const description = html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
  const main = html.match(/<main[\s\S]*<\/main>/)?.[0] ?? "";
  const text = main
    // The finder is a tool, the same on every page: adding it changes no page's words.
    .replace(/<form class="seo-find"[\s\S]*?<\/form>/g, " ")
    .replace(/<(script|style|svg)[\s\S]*?<\/\1>/g, " ")
    .replace(/<[^>]+>/g, " ");
  return `${title}\n${description}\n${text}`.replace(/\s+/g, " ").trim();
}

export const wordsHash = (html) => createHash("sha256").update(pageWords(html)).digest("base64url").slice(0, 10);

/**
 * `before` and the result: { "/path/": ["hash", "2026-12-26" | null] }. A page
 * not seen before is dated today; one without a known change has no date.
 */
export function datePages(hashes, before, today) {
  return Object.fromEntries(
    Object.entries(hashes).map(([path, hash]) => {
      const was = before[path];
      return [path, was && was[0] === hash ? was : [hash, today]];
    }),
  );
}
