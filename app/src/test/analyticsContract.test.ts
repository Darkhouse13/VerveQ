import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";

const posthogMock = vi.hoisted(() => ({
  init: vi.fn(),
  capture: vi.fn(),
}));

vi.mock("posthog-js", () => ({ default: posthogMock }));

import {
  capturePageview,
  initAnalytics,
  scrubPath,
  scrubSearch,
  track,
} from "../lib/analytics";

const read = (path: string) => readFileSync(path, "utf8");

describe("analytics privacy scrubbing", () => {
  it("replaces share/join codes in code-bearing paths", () => {
    expect(scrubPath("/duel/DQTESTLINK01")).toBe("/duel/:code");
    expect(scrubPath("/duel/play/abc123")).toBe("/duel/play/:id");
    expect(scrubPath("/duel/result/abc123")).toBe("/duel/result/:id");
    expect(scrubPath("/arena/X7K2P9")).toBe("/arena/:code");
    expect(scrubPath("/arena/X7K2P9")).toBe("/arena/:code");
    expect(scrubPath("/s/d/DQTESTLINK01")).toBe("/s/d/:code");
    expect(scrubPath("/rivals/j5762abcdef")).toBe("/rivals/:id");
  });

  it("passes ordinary mode routes through untouched (the path IS the metric)", () => {
    for (const path of [
      "/",
      "/daily",
      "/survival",
      "/career-path",
      "/higher-lower",
      "/games/daily-football-quiz/",
    ]) {
      expect(scrubPath(path)).toBe(path);
    }
  });

  it("keeps only attribution query params", () => {
    expect(scrubSearch("?ref=daily_share")).toBe("?ref=daily_share");
    expect(scrubSearch("?utm_source=x&utm_campaign=wc")).toBe(
      "?utm_source=x&utm_campaign=wc",
    );
    expect(scrubSearch("?next=%2Fduel%2FDQTESTLINK01")).toBe("");
    expect(scrubSearch("?sport=football&ref=seo_daily")).toBe(
      "?ref=seo_daily",
    );
    expect(scrubSearch("")).toBe("");
  });

  it("keeps the entry landing tag (WKND-ENTRY funnel split)", () => {
    expect(scrubSearch("?entry=builder&ref=weekend")).toBe(
      "?entry=builder&ref=weekend",
    );
    expect(scrubSearch("?entry=builder&fbclid=abc")).toBe("?entry=builder");
  });
});

describe("analytics fail-closed init", () => {
  it("does not init outside production builds (vitest is non-PROD)", () => {
    initAnalytics();
    expect(posthogMock.init).not.toHaveBeenCalled();
  });

  it("capture and track are no-ops while uninitialized", () => {
    capturePageview("/daily", "");
    track("game_completed", { mode: "daily" });
    expect(posthogMock.capture).not.toHaveBeenCalled();
  });
});

describe("analytics wiring (source contract)", () => {
  it("main.tsx initializes analytics before first render", () => {
    const source = read("src/main.tsx");
    expect(source).toMatch(/import \{ initAnalytics\b[^}]*\} from "\.\/lib\/analytics"/);
    const starts = source.indexOf("\ninitAnalytics();");
    expect(starts).toBeGreaterThan(-1);
    expect(starts).toBeLessThan(source.indexOf("createRoot(document"));
  });

  it("App mounts AnalyticsPageviews inside the router", () => {
    const source = read("src/App.tsx");
    expect(source).toContain("<AnalyticsPageviews />");
    expect(source.indexOf("<AnalyticsPageviews />")).toBeGreaterThan(
      source.indexOf("<BrowserRouter"),
    );
  });

  it("init is gated on PROD + key, with recording/autocapture off", () => {
    const source = read("src/lib/analytics.ts");
    expect(source).toContain("if (!import.meta.env.PROD || !key) return");
    expect(source).toContain("autocapture: false");
    expect(source).toContain("disable_session_recording: true");
    expect(source).toContain("capture_pageview: false");
  });

  it("deploy forwards the optional PostHog env vars", () => {
    const source = read("../deploy/build-and-run.sh");
    expect(source).toContain("VITE_POSTHOG_KEY");
    expect(source).toContain("VITE_POSTHOG_HOST");
  });

  it("the privacy policy discloses PostHog usage analytics", () => {
    const source = read("src/pages/legal/PrivacyScreen.tsx");
    expect(source).toContain("PostHog");
    expect(source).toContain("Usage analytics");
  });
});

/**
 * Arriving on a play screen provisions exactly ONE server session.
 *
 * Every mode auto-starts from a mount effect, so what that effect is keyed on
 * IS product behaviour, not a detail: re-run it and the server mints another
 * game. The first-run language modal made that concrete — it overlays whatever
 * screen loads first (on `/play`, the marketed door, that is Career Path), and
 * picking a language makes i18n hand out a new `t`. While `t` sat in
 * startGame's dependencies behind an effect keyed on startGame's IDENTITY, the
 * pick re-ran the start: two real backend rows for one visitor, the first
 * orphaned and reporting an abandon it never earned.
 *
 * These three are the auto-start owners that held `t`. The guard is keyed on
 * the real inputs (sport, difficulty), so an explicit replay still mints a real
 * session — this is idempotency on arrival, not start suppression.
 */
describe("play screens provision one session per arrival", () => {
  const OWNERS = [
    {
      mode: "career-path",
      file: "src/pages/shell/play/CareerPathClassicGame.tsx",
      startDeps: /\}, \[startChallengeMut[^\]]*\]\);/,
    },
    {
      mode: "higher-lower",
      file: "src/pages/shell/play/HigherLowerPlayScreen.tsx",
      startDeps: /\}, \[isSupportedSport[^\]]*\]\);/,
    },
    {
      mode: "verve-grid",
      file: "src/hooks/useVerveGrid.ts",
      startDeps: /\}, \[isSupportedSport[^\]]*\]\);/,
    },
  ];

  for (const owner of OWNERS) {
    describe(owner.mode, () => {
      const source = read(owner.file);

      it("keeps i18n's t out of the start closure", () => {
        const deps = source.match(owner.startDeps)?.[0];
        expect(deps).toBeDefined();
        // A re-created translation function is not a reason to mint a session.
        expect(deps).not.toMatch(/\bt\b/);
      });

      it("auto-starts on the real inputs, not on startGame's identity", () => {
        expect(source).toContain("autoStartedForRef");
        expect(source).toMatch(/if \(autoStartedForRef\.current === \w+\) return;/);
        // The exact shape of the bug: an effect that re-fires whenever the
        // start closure is re-created.
        expect(source).not.toContain("}, [startGame]);");
      });

      it("holds only the startup KIND in state, never translated copy", () => {
        // Translated strings in state would drag `t` back into the closure.
        expect(source).not.toContain("setStartupState({");
      });
    });
  }
});
