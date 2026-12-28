/** Types for the parts of seo/lib.mjs the tests import. */
export const BRAND_LOCKUP_SVG: string;
export const SEO_CSS: string;
export function renderBody(page: {
  path: string;
  body: string;
  lang?: string;
  hideHeader?: boolean;
  breadcrumbs?: Array<{ name: string; path: string }> | null;
}): string;

/** Adds the way to a friends' room to a game page that opens with its hero; throws when it does not. */
export function withFriends(body: string, lang: "en" | "fr" | "es" | "pt", subject?: "career_path"): string;
export const NOT_FOR_GOOGLE_SINCE: string;
export function notForGoogle(path: string): boolean;
