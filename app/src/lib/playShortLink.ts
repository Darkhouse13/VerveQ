/**
 * `/play` — the short link for off-platform CTAs (promo video endcards, the
 * TikTok/Instagram bio link). One typed-friendly URL that lands directly in
 * Career Path — the guest-playable mode the videos advertise — instead of the
 * generic landing, so the game a visitor was promised is the game they get.
 *
 * Attribution rides along: incoming query params are preserved (a bio link
 * can append ?ref=tiktok), and a bare /play gets ref=play so short-link
 * traffic is never bucketed as "direct" — funnel.careerPathMetrics groups
 * starters by this value, and PostHog pageviews keep ref/utm_* too
 * (lib/analytics.ts scrubSearch).
 */
import { SHELL_ROUTES } from "@/lib/shellRoutes";

export const PLAY_SHORT_LINK_DEFAULT_REF = "play";

export function playShortLinkTarget(search: string): string {
  const params = new URLSearchParams(search);
  if (!params.get("ref") && !params.get("utm_source")) {
    params.set("ref", PLAY_SHORT_LINK_DEFAULT_REF);
  }
  return `${SHELL_ROUTES.careerPathPlay}?${params.toString()}`;
}

/** `/older` → Who's Older, same attribution rule (a bare hit gets ref=older). */
export const WHOS_OLDER_SHORT_LINK_DEFAULT_REF = "older";

export function whosOlderShortLinkTarget(search: string): string {
  const params = new URLSearchParams(search);
  if (!params.get("ref") && !params.get("utm_source")) {
    params.set("ref", WHOS_OLDER_SHORT_LINK_DEFAULT_REF);
  }
  return `${SHELL_ROUTES.whosOlderPlay}?${params.toString()}`;
}

/** `/letters` → Missing Letters, same attribution rule (a bare hit gets ref=letters). */
export const MISSING_LETTERS_SHORT_LINK_DEFAULT_REF = "letters";

export function missingLettersShortLinkTarget(search: string): string {
  const params = new URLSearchParams(search);
  if (!params.get("ref") && !params.get("utm_source")) {
    params.set("ref", MISSING_LETTERS_SHORT_LINK_DEFAULT_REF);
  }
  return `${SHELL_ROUTES.missingLettersPlay}?${params.toString()}`;
}

/** `/forgotten` → Forgotten Club, same attribution rule (a bare hit gets ref=forgotten). */
export const FORGOTTEN_CLUB_SHORT_LINK_DEFAULT_REF = "forgotten";

export function forgottenClubShortLinkTarget(search: string): string {
  const params = new URLSearchParams(search);
  if (!params.get("ref") && !params.get("utm_source")) {
    params.set("ref", FORGOTTEN_CLUB_SHORT_LINK_DEFAULT_REF);
  }
  return `${SHELL_ROUTES.forgottenClubPlay}?${params.toString()}`;
}

/** `/top10` → Top 10, same attribution rule (a bare hit gets ref=top10). */
export const TOP10_SHORT_LINK_DEFAULT_REF = "top10";

export function top10ShortLinkTarget(search: string): string {
  const params = new URLSearchParams(search);
  if (!params.get("ref") && !params.get("utm_source")) {
    params.set("ref", TOP10_SHORT_LINK_DEFAULT_REF);
  }
  return `${SHELL_ROUTES.top10Play}?${params.toString()}`;
}
