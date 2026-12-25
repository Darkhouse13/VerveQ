/**
 * The network permit a guest sign-in needs (convex/anonymousOnboardingIp.ts).
 *
 * A first-time visitor to a daily game always needs one, but the app only
 * knows that after the server has said "no account here". Asking at boot runs
 * the two side by side, so the first question shows a round trip or two
 * earlier. Nobody with a stored session asks, so no permit is wasted on them.
 */
import { ANONYMOUS_FIRST_ENABLED } from "@/lib/flags";

/** Routes behind SessionRoute (App.tsx): these sign a guest in by themselves. */
const SIGNS_IN =
  /^\/(older|whos-older|letters|missing-letters|forgotten|forgotten-club|daily|daily-quiz|daily-survival|blitz|higher-lower|higherlower|verve-grid|vervegrid)\/?$/;
/** Permits live five minutes on the server; an older one is not worth trying. */
const FRESH_MS = 4 * 60 * 1000;

let early: { at: number; token: Promise<string | null> } | null = null;

function getConvexSiteUrl(): string {
  const configured = import.meta.env.VITE_CONVEX_SITE_URL?.trim();
  if (configured) return configured.replace(/\/$/, "");
  const convexUrl = import.meta.env.VITE_CONVEX_URL?.trim();
  if (!convexUrl) {
    throw new Error("VITE_CONVEX_URL is not configured.");
  }
  if (convexUrl.includes(".convex.cloud")) {
    return convexUrl.replace(".convex.cloud", ".convex.site").replace(/\/$/, "");
  }
  return convexUrl.replace(/\/$/, "");
}

async function requestPermit(): Promise<string> {
  const response = await fetch(
    `${getConvexSiteUrl()}/anonymous-onboarding/ip-permit`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    },
  );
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
function mayHaveSession(): boolean {
  try {
    return Object.keys(window.localStorage).some((k) => k.startsWith("__convexAuthJWT"));
  } catch {
    return true;
  }
}

/** At boot, on a daily's own address, for a browser without a session. */
export function prefetchGuestPermit(pathname: string): void {
  if (!ANONYMOUS_FIRST_ENABLED || early || !SIGNS_IN.test(pathname) || mayHaveSession()) return;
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
