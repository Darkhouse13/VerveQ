/**
 * How the service worker answers a page of the app: the newest one, from the
 * network. The saved shell stands in only when the phone is offline or the
 * network takes more than three seconds.
 *
 * It used to be the saved shell every time (Workbox's navigateFallback), so
 * whoever came back after a release opened the previous one, and got the new
 * one only on the visit after that.
 *
 * A tab the browser put to sleep and opens again asks for whatever copy the
 * browser still has, however old ("force-cache"): a player on Android came
 * back three times to the version of hours before (27 December). That one is
 * asked for anew as well, by its address: Chrome has already fetched that old
 * copy itself, and gives it back to whoever passes its own request on.
 *
 * Both functions are written into sw.js as text (vite.config.ts): they can
 * use nothing from outside themselves.
 */
export async function freshPage({ request }: { request: Request }): Promise<Response> {
  const { caches } = globalThis as unknown as { caches: { match(url: string, how: { ignoreSearch: boolean }): Promise<Response | undefined> } };
  const anew = { cache: "no-cache", mode: "same-origin", credentials: "include", redirect: "manual" } as RequestInit;
  const network = request.cache === "force-cache" ? fetch(request.url, { ...anew, headers: request.headers }) : fetch(request);
  try {
    return await Promise.race([
      network,
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error("slow")), 3000)),
    ]);
  } catch {
    return (await caches.match("/app-shell.html", { ignoreSearch: true })) ?? network;
  }
}

/** Matches a navigation to a page of the app, and nothing nginx answers with a file of its own. */
export function appPageMatcher(notTheApp: RegExp[]) {
  return new Function(
    "to",
    `return to.sameOrigin && to.request.mode === "navigate" && ![${notTheApp.join(", ")}].some((p) => p.test(to.url.pathname));`,
  ) as (to: { sameOrigin: boolean; request: Pick<Request, "mode">; url: URL }) => boolean;
}
