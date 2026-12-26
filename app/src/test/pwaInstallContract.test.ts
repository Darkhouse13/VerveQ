/**
 * PWA-1 contract tests.
 *
 * Two invariants worth pinning:
 *  - the install affordance never nags (dismissal is permanent, and storage
 *    failure fails closed rather than open);
 *  - the generated service worker never takes ownership of Convex, PostHog or
 *    the /s/d/ share route. That one is asserted against dist/sw.js itself
 *    rather than the vite config, because the config landing correctly is the
 *    thing that can silently regress.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { appPageMatcher, freshPage } from "@/lib/freshPage";
import { bringForward, forwardScript, type ForwardEvent, type ForwardWorker } from "@/lib/bringForward";
import {
  armInstallPromptCapture,
  getDeferredInstallPrompt,
  hasDismissedInstall,
  isInstallBarDue,
  isIosSafari,
  isStandalone,
  markGameFinished,
  markInstallDismissed,
  markInstallShown,
  recordFirstVisitDay,
  subscribeInstallPrompt,
  takeDeferredInstallPrompt,
} from "@/lib/installPrompt";

const IPHONE_SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const IPHONE_CHROME = `${IPHONE_SAFARI.replace("Safari/604.1", "CriOS/126.0 Mobile/15E148 Safari/604.1")}`;
const IPHONE_INSTAGRAM = `${IPHONE_SAFARI} Instagram 300.0.0.0.0`;
const ANDROID_CHROME =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36";

const nav = (userAgent: string, maxTouchPoints = 5) =>
  ({ userAgent, maxTouchPoints }) as Navigator;

describe("install affordance gating", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("offers the iOS hint only in real iOS Safari", () => {
    expect(isIosSafari(nav(IPHONE_SAFARI))).toBe(true);
    // Chrome on iOS has no Add to Home Screen entry in its share sheet.
    expect(isIosSafari(nav(IPHONE_CHROME))).toBe(false);
    // Neither do in-app webviews.
    expect(isIosSafari(nav(IPHONE_INSTAGRAM))).toBe(false);
    expect(isIosSafari(nav(ANDROID_CHROME))).toBe(false);
    // iPadOS 13+ claims to be a Mac; touch points are the only tell.
    expect(isIosSafari(nav("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 5))).toBe(true);
    expect(isIosSafari(nav("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 0))).toBe(false);
  });

  it("treats an installed app as standalone via either signal", () => {
    const matchMedia = (matches: boolean) =>
      ({ matchMedia: () => ({ matches }) }) as unknown as Window;
    expect(isStandalone({} as Navigator, matchMedia(true))).toBe(true);
    expect(isStandalone({ standalone: true } as unknown as Navigator, matchMedia(false))).toBe(true);
    expect(isStandalone({} as Navigator, matchMedia(false))).toBe(false);
  });

  it("never re-asks once dismissed", () => {
    expect(hasDismissedInstall()).toBe(false);
    markInstallDismissed();
    expect(hasDismissedInstall()).toBe(true);
  });

  it("fails closed when storage is unavailable", () => {
    const getItem = Storage.prototype.getItem;
    Storage.prototype.getItem = () => {
      throw new Error("private mode");
    };
    try {
      // Better to never show the prompt than to show it on every load.
      expect(hasDismissedInstall()).toBe(true);
    } finally {
      Storage.prototype.getItem = getItem;
    }
  });
});

// Onboarding walkthrough 2026-10-22: the bar met first-timers on their first
// Home visit and trailed them across every tab. It now waits for a return
// visit on a later day, after a finished game, and gets one session.
describe("install bar timing", () => {
  const day1 = new Date(2026, 9, 22, 10, 0);
  const day1Late = new Date(2026, 9, 22, 23, 30);
  const day2 = new Date(2026, 9, 23, 9, 0);
  const src = (rel: string) =>
    readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", rel), "utf8");

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it("never shows on the first day, even after a finished game", () => {
    recordFirstVisitDay(day1);
    markGameFinished();
    expect(isInstallBarDue(day1)).toBe(false);
    expect(isInstallBarDue(day1Late)).toBe(false);
  });

  it("needs a finished game before it shows on a later day", () => {
    recordFirstVisitDay(day1);
    expect(isInstallBarDue(day2)).toBe(false);
    markGameFinished();
    expect(isInstallBarDue(day2)).toBe(true);
  });

  it("keeps the first visit's day (a later boot does not reset it)", () => {
    recordFirstVisitDay(day1);
    recordFirstVisitDay(day2);
    markGameFinished();
    expect(isInstallBarDue(day2)).toBe(true);
  });

  it("gets one session: stays while it lasts, never comes back after", () => {
    recordFirstVisitDay(day1);
    markGameFinished();
    markInstallShown();
    expect(isInstallBarDue(day2)).toBe(true); // same session
    sessionStorage.clear(); // a new session
    expect(isInstallBarDue(day2)).toBe(false);
  });

  it("is off without a recorded first visit or without storage", () => {
    markGameFinished();
    expect(isInstallBarDue(day2)).toBe(false);
    const getItem = Storage.prototype.getItem;
    Storage.prototype.getItem = () => {
      throw new Error("private mode");
    };
    try {
      expect(isInstallBarDue(day2)).toBe(false);
    } finally {
      Storage.prototype.getItem = getItem;
    }
  });

  it("shows on Home only and records the finished game where every mode ends", () => {
    const bar = src("components/InstallPrompt.tsx");
    expect(bar).toContain("pathname === SHELL_ROUTES.home");
    expect(bar).toContain("isInstallBarDue()");
    expect(src("components/shell/play/result/ResultScreen.tsx")).toContain("markGameFinished()");
    expect(src("main.tsx")).toContain("recordFirstVisitDay()");
  });
});

describe("install bar placement", () => {
  const src = (rel: string) =>
    readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", rel), "utf8");

  it("is never a global overlay that can cover a game's bottom-docked buttons", () => {
    // Regression pin: it was a `fixed bottom-0 z-50` bar mounted in App, and on
    // iPhone Safari it sat on top of every play screen's answer buttons.
    expect(src("App.tsx")).not.toMatch(/<InstallPrompt\b/);
    const bar = src("components/InstallPrompt.tsx");
    expect(bar).not.toMatch(/className="[^"]*\bfixed\b/);
  });

  it("renders in flow in the shell column, only where the nav is shown", () => {
    const layout = src("components/shell/ShellLayout.tsx");
    expect(layout).toContain("{!hideNav && <InstallPrompt />}");
    // Play screens use PlayStage, which is not a ShellLayout.
    expect(src("components/shell/play/PlayStage.tsx")).not.toContain("InstallPrompt");
  });

  it("captures Chromium's one-shot event app-wide and hands it out once", () => {
    localStorage.clear();
    armInstallPromptCapture(window);
    let notified = 0;
    const unsubscribe = subscribeInstallPrompt(() => notified++);

    const event = new Event("beforeinstallprompt", { cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(getDeferredInstallPrompt()).toBe(event);
    expect(takeDeferredInstallPrompt()).toBe(event);
    expect(getDeferredInstallPrompt()).toBeNull();

    window.dispatchEvent(new Event("beforeinstallprompt", { cancelable: true }));
    window.dispatchEvent(new Event("appinstalled"));
    expect(getDeferredInstallPrompt()).toBeNull();
    expect(hasDismissedInstall()).toBe(true);
    expect(notified).toBeGreaterThanOrEqual(3);
    unsubscribe();
  });
});

describe("service worker exclusions", () => {
  const swPath = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "../../dist/sw.js",
  );

  // dist/ is a build artifact; a bare `vitest` run without a preceding build
  // shouldn't fail, but CI's `npm run check` builds before this matters.
  const maybe = existsSync(swPath) ? it : it.skip;

  maybe("routes Convex and PostHog to the network on both GET and POST", () => {
    const sw = readFileSync(swPath, "utf8");
    const routes = [...sw.matchAll(/registerRoute\((\/.+?\/),new \w+\.(\w+)[^"]*"(\w+)"\)/g)].map(
      ([, pattern, handler, method]) => ({ pattern, handler, method }),
    );

    for (const host of ["convex", "posthog"]) {
      for (const method of ["GET", "POST"]) {
        const match = routes.find((r) => r.pattern.includes(host) && r.method === method);
        expect(match, `${host} ${method} route missing from dist/sw.js`).toBeDefined();
        expect(match?.handler).toBe("NetworkOnly");
      }
    }
  });

  maybe("never serves the app shell in place of the /s/d/ share route", () => {
    const sw = readFileSync(swPath, "utf8");
    const pages = sw.match(/"navigate"===\w+\.request\.mode&&!\[(.+?)\]\.some/)?.[1] ?? "";
    expect(pages).toContain("\\/s\\/d\\/");
    // And it is a NetworkOnly route too, so subresource fetches pass through.
    expect(sw).toContain("registerRoute(/^\\/s\\/d\\//,new");
  });

  maybe("puts no saved page in front of the network", () => {
    const sw = readFileSync(swPath, "utf8");
    expect(sw).not.toContain("NavigationRoute");
    expect(sw).not.toContain('url:"index.html"');
    expect(sw).toContain('url:"app-shell.html"');
  });

  maybe("imports the file that brings people off an old saved version, before anything else", () => {
    const sw = readFileSync(swPath, "utf8");
    const file = sw.match(/importScripts\("(sw-forward-\w+\.js)"\)/)?.[1] ?? "";
    expect(existsSync(path.resolve(path.dirname(swPath), file)) && file).toBeTruthy();
    expect(sw.indexOf(file)).toBeLessThan(sw.indexOf("skipWaiting"));
  });
});

describe("a page of the app, answered by the service worker", () => {
  const request = new Request("https://verveq.com/career-path");
  const saved = new Response("saved");
  const answer = async (network: Promise<Response>, shell: Response | undefined = saved) => {
    vi.stubGlobal("fetch", () => network);
    vi.stubGlobal("caches", { match: async () => shell });
    return freshPage({ request });
  };
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("is the newest one, even with a saved one at hand", async () => {
    const newest = new Response("newest");
    expect(await answer(Promise.resolve(newest))).toBe(newest);
  });

  it("is the saved one offline", async () => {
    expect(await answer(Promise.reject(new TypeError("offline")))).toBe(saved);
  });

  it("is the saved one after three seconds, or the late one when nothing is saved", async () => {
    vi.useFakeTimers();
    const late = new Response("late");
    const slow = () => new Promise<Response>((r) => setTimeout(() => r(late), 9000));
    const first = answer(slow());
    await vi.advanceTimersByTimeAsync(3000);
    expect(await first).toBe(saved);
    vi.stubGlobal("caches", { match: async () => undefined });
    vi.stubGlobal("fetch", slow);
    const second = freshPage({ request });
    await vi.advanceTimersByTimeAsync(9000);
    expect(await second).toBe(late);
  });

  it("covers the app's pages and leaves nginx's own files alone", () => {
    const isAppPage = appPageMatcher([/^\/games(?:\/|$)/]);
    const to = (path: string, mode = "navigate", sameOrigin = true) =>
      isAppPage({ sameOrigin, request: { mode: mode as RequestMode }, url: new URL(path, "https://verveq.com") });
    expect(to("/")).toBe(true);
    expect(to("/career-path?ref=x")).toBe(true);
    expect(to("/games/career-path/")).toBe(false);
    expect(to("/career-path", "cors")).toBe(false);
    expect(to("/", "navigate", false)).toBe(false);
  });
});

describe("someone back with a version saved before 26 December", () => {
  const visit = async (o: { savedHome?: boolean; took?: number; url?: string; shown?: string } = {}) => {
    vi.useFakeTimers();
    const on: Record<string, (event: ForwardEvent) => void> = {};
    const opened: string[] = [];
    // Workbox asks both events to wait for work that takes 20 seconds here.
    const held: Promise<unknown>[] = [];
    const event = () => {
      const e: ForwardEvent = { waitUntil: (work) => void held.push(work) };
      return e;
    };
    const askToWait = (e: ForwardEvent) => e.waitUntil(new Promise((done) => setTimeout(done, 20_000)));
    const worker: ForwardWorker = {
      addEventListener: (type, then) => void (on[type] = then),
      caches: {
        keys: async () => ["verveq-fonts", "workbox-precache-v2-https://verveq.com/"],
        open: async (name) => ({
          match: async (url) => (o.savedHome !== false && name.includes("precache") && url === "/index.html" ? {} : undefined),
        }),
      },
      clients: {
        claim: async () => {},
        matchAll: async () => [
          {
            url: o.url ?? "https://verveq.com/missing-letters?ref=x",
            visibilityState: o.shown ?? "visible",
            navigate: async (url) => void opened.push(url),
          },
        ],
      },
    };
    // From its text, as sw.js runs it: a name from outside would fail here.
    new Function("self", forwardScript(/^\/(?:games|about)(?:\/|$)/))(worker);
    let free = 0;
    for (const type of ["install", "activate"]) {
      const e = event();
      on[type](e);
      askToWait(e);
      void held.at(-1)!.then(() => free++);
      await vi.advanceTimersByTimeAsync(type === "install" ? (o.took ?? 300) : 10);
    }
    return { opened, waited: free < 2 };
  };
  afterEach(() => vi.useRealTimers());

  it("gets the page again, new, when it is ready soon", async () => {
    expect(bringForward).toBeTypeOf("function");
    expect(await visit()).toEqual({ opened: ["https://verveq.com/missing-letters?ref=x"], waited: false });
  });

  it("is left alone once a game may be on, on a page of its own, or behind another tab", async () => {
    for (const o of [{ took: 3200 }, { url: "https://verveq.com/games/missing-letters/" }, { shown: "hidden" }]) {
      expect((await visit(o)).opened).toEqual([]);
    }
  });

  it("happens once: a version that saves no home page is never opened again", async () => {
    expect(await visit({ savedHome: false })).toEqual({ opened: [], waited: true });
  });
});
