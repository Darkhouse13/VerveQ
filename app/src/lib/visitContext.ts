/**
 * What every analytics event says about the visit: which release of the site is
 * running (the start of its commit; a phone can hold on to an old one), which
 * phone, whether it is inside Instagram's own browser, and how many different days this browser has
 * been here (day 1 is the first). The return figures are read by these three
 * (research/search-2026-12/04-retention.md §10).
 */
const KEY = "vq.visitDays";

type Stored = { n: number; last: string };

export function visitContext(
  ua: string = navigator.userAgent,
  day: string = new Date().toISOString().slice(0, 10),
): { platform: "ios" | "android" | "desktop"; in_app: boolean; visit_day_number: number | null; release: string | null } {
  const platform = /iPhone|iPad|iPod/i.test(ua) ? "ios" : /Android/i.test(ua) ? "android" : "desktop";
  let n: number | null = null;
  try {
    const seen = JSON.parse(localStorage.getItem(KEY) ?? "null") as Stored | null;
    const next: Stored = seen && seen.last === day ? seen : { n: (seen?.n ?? 0) + 1, last: day };
    if (next !== seen) localStorage.setItem(KEY, JSON.stringify(next));
    n = next.n;
  } catch {
    // Storage blocked or unreadable: the count is unknown, not one.
  }
  return { platform, in_app: /Instagram/i.test(ua), visit_day_number: n, release: import.meta.env.VITE_RELEASE_SHA?.slice(0, 7) || null };
}
