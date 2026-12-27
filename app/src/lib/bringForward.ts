/**
 * Someone back for the first time since 26 December opens the version of their
 * last visit: until then the service worker answered every page from its saved
 * copy (see freshPage.ts), and that old worker is the one that answers. The new
 * one starts a moment behind it, and opens the page again, new.
 *
 * It has to be quick, or it would cut into a game. Workbox saves its 160 files
 * one after another before a worker may start (some 20 seconds on a phone line)
 * and clears the old ones before it counts as started; for these people neither
 * is waited for. A file not saved yet comes from the network. If it still takes
 * over three seconds, the page stays and the next one is new.
 *
 * The page is opened again where the player is NOW. All a worker is told is the
 * address a page was opened on: someone who came in on the home page and tapped
 * a game was sent back to the home page out of it (27 December). The page
 * itself can tell where the tab was, so for one moment it opens a page that only
 * looks that up and goes there. And a page kept in memory by the browser came
 * back, old, with the Back button: a message to it makes the browser drop it.
 *
 * Old versions are known by the home page they saved, which none since has.
 *
 * Written into a file sw.js imports ahead of Workbox (vite.config.ts): it can
 * use nothing from outside itself.
 */
export function bringForward(worker: ForwardWorker, notTheApp: RegExp) {
  const SOON = 3000;
  let began = 0;
  let old: Promise<boolean> = Promise.resolve(false);
  /** Pages being opened again, until the browser asks for them. */
  const opening = new Set<string>();
  const bare = (url: string) => url.split("#")[0];

  /**
   * Goes where the tab was: Chrome says so itself, Safari as the page it came
   * from. With a ref of its own: /older or /missing-letters without one counts
   * as a visit from a reel.
   */
  const BACK_TO_IT = `<!doctype html><title>VerveQ</title><script>
const n = window.navigation;
const was = n?.activation?.from?.url ?? n?.entries?.()[n.currentEntry.index - 1]?.url ?? document.referrer;
const ours = was.startsWith(location.origin + "/") && !was.endsWith(".js");
const to = new URL(ours ? was : location.href);
to.hash = "";
if (!to.searchParams.get("ref") && !to.searchParams.get("utm_source")) to.searchParams.set("ref", "reopened");
location.replace(to.href);
</script>`;

  /** What Workbox asks this event to wait for counts only if the last version was not an old one. */
  const holdUnlessOld = (event: ForwardEvent) => {
    const hold = event.waitUntil.bind(event);
    event.waitUntil = (work) => {
      // Asked again after the event has ended: the work goes on, unwaited for.
      try {
        hold(old.then((wasOld) => (wasOld ? undefined : work)));
      } catch {
        /* over */
      }
    };
  };

  worker.addEventListener("fetch", (event) => {
    if (event.request.mode !== "navigate" || !opening.delete(bare(event.request.url))) return;
    // Workbox, next in line, would answer it too.
    event.stopImmediatePropagation();
    event.respondWith(
      new Response(BACK_TO_IT, {
        headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
      }),
    );
  });

  worker.addEventListener("install", (event) => {
    began = Date.now();
    old = worker.caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name.includes("precache"))
            .map((name) => worker.caches.open(name).then((c) => c.match("/index.html", { ignoreSearch: true }))),
        ),
      )
      .then((homes) => homes.some(Boolean))
      .catch(() => false);
    holdUnlessOld(event);
  });

  worker.addEventListener("activate", (event) => {
    holdUnlessOld(event);
    // Not waited for: a page opened again waits for this worker to be active.
    void old
      .then(async (wasOld) => {
        if (!wasOld || Date.now() - began > SOON) return;
        await worker.clients.claim();
        const pages = await worker.clients.matchAll({ type: "window" });
        for (const page of pages) {
          if (page.visibilityState !== "visible" || notTheApp.test(new URL(page.url).pathname)) continue;
          opening.add(bare(page.url));
          page
            .navigate(page.url)
            .catch(() => {})
            .then(() => {
              opening.delete(bare(page.url));
              page.postMessage({ type: "opened-again" });
            });
        }
      })
      .catch(() => {});
  });
}

export interface ForwardEvent {
  waitUntil(work: Promise<unknown>): void;
}
export interface ForwardFetch {
  request: { mode: string; url: string };
  respondWith(answer: Response): void;
  stopImmediatePropagation(): void;
}
/** The part of a service worker used above. */
export interface ForwardWorker {
  addEventListener(type: "install" | "activate", then: (event: ForwardEvent) => void): void;
  addEventListener(type: "fetch", then: (event: ForwardFetch) => void): void;
  caches: {
    keys(): Promise<string[]>;
    open(name: string): Promise<{ match(url: string, how: { ignoreSearch: boolean }): Promise<unknown> }>;
  };
  clients: {
    claim(): Promise<void>;
    matchAll(how: { type: "window" }): Promise<ForwardPage[]>;
  };
}
export interface ForwardPage {
  url: string;
  visibilityState: string;
  navigate(url: string): Promise<unknown>;
  postMessage(message: unknown): void;
}

/** The file's text. */
export const forwardScript = (notTheApp: RegExp) => `(${bringForward.toString()})(self, ${notTheApp});\n`;
