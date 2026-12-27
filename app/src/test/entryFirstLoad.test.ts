/**
 * The first load of a daily from a reel: the 3D engine is never part of it
 * (seo/build.mjs), and the guest permit is asked for once, at boot, and only
 * by a browser that has no session.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { existsSync } from "node:fs";
import { checkFirstLoad, checkNoCircles } from "../../seo/build.mjs";
import { ENTRY_CARDS } from "../../seo/entries.mjs";

vi.mock("@/lib/flags", () => ({ ANONYMOUS_FIRST_ENABLED: true }));

describe("checkFirstLoad", () => {
  const manifest = {
    "index.html": { file: "assets/index.js", isEntry: true, dynamicImports: ["src/A.tsx", "src/B.tsx"] },
    "_shared.js": { file: "assets/shared.js", imports: ["index.html"] },
    "_kit.js": { file: "assets/kit.js", imports: ["_attic-engine.js"] },
    "src/A.tsx": { file: "assets/A.js", imports: ["_shared.js"], dynamicImports: ["_attic-engine.js"] },
    "src/B.tsx": { file: "assets/B.js", imports: ["_shared.js", "_kit.js"] },
    "_attic-engine.js": { file: "assets/attic-engine.js" },
  };
  it("lets a screen ask for the 3D engine later", () => {
    expect(() => checkFirstLoad(manifest, ["src/A.tsx"])).not.toThrow();
  });
  it("fails the build when a screen drags the 3D engine in, or has moved", () => {
    expect(() => checkFirstLoad(manifest, ["src/B.tsx"])).toThrow(/_kit\.js pulls the 3D engine/);
    expect(() => checkFirstLoad(manifest, ["src/Gone.tsx"])).toThrow(/not in the build manifest/);
  });
  it("points at screens that exist", () => {
    for (const card of ENTRY_CARDS as { screens?: string[] }[]) for (const file of card.screens ?? []) expect(existsSync(file), file).toBe(true);
  });
});

describe("the guest permit", () => {
  const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
  let n = 0;
  beforeEach(() => {
    vi.resetModules();
    localStorage.clear();
    n = 0;
    vi.stubEnv("VITE_CONVEX_SITE_URL", "https://unit-test.convex.site");
    fetchMock.mockReset().mockImplementation(async () => new Response(JSON.stringify({ permitToken: `p${++n}` }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
  const load = () => import("@/lib/guestPermit");

  it("uses the one from boot once, then asks again", async () => {
    const { prefetchGuestPermit, guestPermit } = await load();
    prefetchGuestPermit("/older");
    prefetchGuestPermit("/older");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(await guestPermit()).toBe("p1");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(await guestPermit()).toBe("p2");
  });
  it("takes the one the page itself asked for, on the same addresses and terms", async () => {
    const { bootTags } = await import("@/lib/bootTags");
    const env = { VITE_CONVEX_URL: "https://unit-test.convex.cloud", VITE_ANONYMOUS_FIRST_ENABLED: "true" };
    const script = bootTags(env).find((t) => t.tag === "script")!.children!;
    const at = (path: string) => {
      window.history.replaceState(null, "", path);
      delete window.__vqPermit;
      new Function(script)();
      return window.__vqPermit;
    };
    const { isDailyPath } = await import("@/lib/dailyPaths");
    for (const path of ["/", "/older", "/missing-letters/", "/career-path", "/games/older/"]) expect(!!at(path), path).toBe(isDailyPath(path));
    localStorage.setItem("__convexAuthJWT_httpsx", "t");
    expect(at("/older")).toBeUndefined();
    localStorage.clear();

    fetchMock.mockClear();
    n = 0;
    at("/older?ref=reel");
    const { prefetchGuestPermit, guestPermit } = await load();
    prefetchGuestPermit("/older");
    expect(await guestPermit()).toBe("p1");
    expect(fetchMock.mock.calls).toEqual([["https://unit-test.convex.site/anonymous-onboarding/ip-permit", { method: "POST" }]]);
    window.history.replaceState(null, "", "/");
    expect(bootTags({ ...env, VITE_ANONYMOUS_FIRST_ENABLED: undefined }).map((t) => t.tag)).toEqual(["link"]);
    expect(bootTags({})).toEqual([]);
  });
  it("asks for nothing on other pages, or with a session", async () => {
    const { prefetchGuestPermit } = await load();
    for (const p of ["/", "/home", "/career-path", "/arena/ABCD", "/games/older/"]) prefetchGuestPermit(p);
    localStorage.setItem("__convexAuthJWT_httpsx", "t");
    prefetchGuestPermit("/older");
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("asks again when the boot one failed or is too old", async () => {
    const { prefetchGuestPermit, guestPermit } = await load();
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    prefetchGuestPermit("/daily");
    expect(await guestPermit()).toBe("p1");
    vi.useFakeTimers({ toFake: ["Date"] });
    prefetchGuestPermit("/daily");
    vi.setSystemTime(Date.now() + 5 * 60 * 1000);
    expect(await guestPermit()).toBe("p3");
  });
});

describe("checkNoCircles", () => {
  it("lets two files share a third, and stops two that need each other to start", () => {
    const fine = { a: { file: "a.js", imports: ["c"] }, b: { file: "b.js", imports: ["a", "c"] }, c: { file: "c.js" } };
    expect(() => checkNoCircles(fine)).not.toThrow();
    expect(() => checkNoCircles({ ...fine, c: { file: "c.js", imports: ["b"] } })).toThrow(/a\.js -> c\.js -> b\.js -> a\.js/);
  });
});
