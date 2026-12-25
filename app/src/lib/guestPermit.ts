/**
 * The network permit a guest sign-in needs (convex/anonymousOnboardingIp.ts).
 *
 * A first-time visitor to a daily game always needs one, but the app only
 * knows that after the server has said "no account here". Asking at boot runs
 * the two side by side, so the first question shows a round trip or two
 * earlier. Nobody with a stored session asks, so no permit is wasted on them.
 */
import { ANONYMOUS_FIRST_ENABLED } from "@/lib/flags";
import { convexSiteUrl } from "@/lib/bootTags";
import { isDailyPath } from "@/lib/dailyPaths";

/** Permits live five minutes on the server; an older one is not worth trying. */
const FRESH_MS = 4 * 60 * 1000;

type Early = { at: number; token: Promise<string | null> };
let early: Early | null = null;

declare global {
  interface Window {
    /** Asked for by the page itself, before this file has arrived (bootTags). */
    __vqPermit?: Early;
  }
}


async function requestPermit(): Promise<string> {
  // No content type on purpose: naming JSON makes the browser ask for leave
  // first, a whole extra round trip, and the server reads no body.
  const response = await fetch(`${convexSiteUrl(import.meta.env)}/anonymous-onboarding/ip-permit`, { method: "POST" });
  let body: { permitToken?: unknown; error?: unknown } | null = null;
  try {
    body = (await response.json()) as { permitToken?: unknown; error?: unknown };
  } catch {
    body = null;
  }
  if (!response.ok) {
    const message =
      typeof body?.error === "string"
        ? body.error
        : "Could not verify your network. Try again later.";
    throw new Error(message);
  }
  if (!body || typeof body.permitToken !== "string" || !body.permitToken.trim()) {
    throw new Error("Could not verify your network. Try again later.");
  }
  return body.permitToken;
}

/** Convex Auth keeps its token under `__convexAuthJWT_<deployment>`. */
export function mayHaveSession(): boolean {
  try {
    return Object.keys(window.localStorage).some((k) => k.startsWith("__convexAuthJWT"));
  } catch {
    return true;
  }
}

/** At boot, on a daily's own address, for a browser without a session. */
export function prefetchGuestPermit(pathname: string): void {
  if (!ANONYMOUS_FIRST_ENABLED || early || !isDailyPath(pathname) || mayHaveSession()) return;
  early = window.__vqPermit ?? null;
  delete window.__vqPermit;
  if (early) return;
  // A failure is not an answer: the sign-in then asks again itself.
  early = { at: Date.now(), token: requestPermit().catch(() => null) };
}

/** The one asked for at boot if it is there and fresh (once), else a new one. */
export async function guestPermit(): Promise<string> {
  const mine = early;
  early = null;
  if (mine && Date.now() - mine.at < FRESH_MS) {
    const token = await mine.token;
    if (token) return token;
  }
  return requestPermit();
}
