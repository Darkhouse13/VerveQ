/**
 * Tab bar + Play order contract.
 *
 * Was the WKND-FUNNEL contract; THE WEEKEND ended 2026-11-27 and its code was
 * deleted 2026-11-28, so the short-link and builder-entry halves went with it.
 * What this suite still locks:
 *
 *  1. The tab bar is Play · More games · Profile on the mobile bar and the desktop strip.
 *  2. TODAY leads Play, THE DRAW follows it, no Weekend card exists, and old
 *     `?w=1` links still cannot reorder anything.
 */
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, act } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { getFunctionName, type FunctionReference } from "convex/server";

const authMock = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));
const convexMock = vi.hoisted(() => ({
  client: {
    query: vi.fn<(ref: unknown, args: unknown) => Promise<unknown>>(),
    mutation: vi.fn<(ref: unknown, args: unknown) => Promise<unknown>>(),
  },
}));
const trackMock = vi.hoisted(() => ({
  calls: [] as Array<[string, Record<string, unknown> | undefined]>,
}));

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => authMock.value }));
vi.mock("convex/react", () => ({
  useConvex: () => convexMock.client,
  // Home's own numbers are honesty-gated on undefined; this contract cares
  // only about card ORDER, so serving nothing is the right fixture.
  useQuery: () => undefined,
}));
vi.mock("@/lib/flags", () => ({
  // The Draw card must be present for "which card comes first" to mean
  // anything — with it gated off there is nothing to reorder against.
  DRAW_ENABLED: true,
  ANONYMOUS_FIRST_ENABLED: true,
}));
vi.mock("react-i18next", () => ({
  initReactI18next: { type: "3rdParty", init: () => undefined },
  useTranslation: () => ({ t: (k: string) => k, i18n: {} }),
}));
vi.mock("@/lib/analytics", () => ({
  track: (event: string, properties?: Record<string, unknown>) => {
    trackMock.calls.push([event, properties]);
  },
}));
vi.mock("@/lib/coldSession", () => ({ readColdSource: () => undefined }));

import ShellHomeScreen from "@/pages/shell/ShellHomeScreen";
import { ShellNav, ShellTopNav } from "@/components/shell/ShellNav";

/** Minimal server-shaped Draw payload — just enough for the card to render,
 *  so there are two hero cards whose ORDER can be asserted. The Draw card's
 *  own states are locked by homeDrawCardContract. */
const DRAW_TODAY = {
  dateKey: "2026-07-18",
  boardNumber: 18,
  nextBoardAt: Date.UTC(2026, 6, 19, 6, 30, 0),
  streak: 0,
  boardReady: true as const,
  fixtures: [
    { index: 0, archetypeId: "ARCH_WALL", modifiers: [], threshold: 220, isBoss: false },
  ],
  rules: {
    rows: 6,
    offersPerRow: 3,
    fixtureCount: 5,
    synergyTable: [1, 1.25, 1.6, 2.1],
    bustKeep: 0.25,
    fullClearBonus: 1.5,
    formSpread: 0.2,
    maxSynergyFamilies: 2,
  },
  playState: "unplayed" as const,
  run: null,
};

beforeEach(() => {
  convexMock.client.query.mockReset();
  convexMock.client.mutation.mockReset();
  // Route by function NAME: the generated api is a proxy that mints a fresh
  // reference per access, so identity comparison never matches.
  convexMock.client.query.mockImplementation(async (ref: unknown) => {
    const name = getFunctionName(
      ref as FunctionReference<"query" | "mutation">,
    );
    if (name.startsWith("draw:getToday")) return DRAW_TODAY;
    if (name.startsWith("draw:getLeaderboard")) return { me: null };
    return null;
  });
  trackMock.calls.length = 0;
  authMock.value = { hasUsername: true, accountState: "usernameOnly" };
  window.history.replaceState({}, "", "/home");
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState({}, "", "/");
});

describe("The tab bar", () => {
  function renderNav(Nav: typeof ShellNav, at = "/home") {
    return render(
      <MemoryRouter initialEntries={[at]}>
        <Routes>
          <Route path="*" element={<Nav />} />
        </Routes>
      </MemoryRouter>,
    );
  }

  // The same three as on the home page's own bar, so moving between the two never shows.
  it.each([
    ["mobile bar", ShellNav],
    ["desktop strip", ShellTopNav],
  ] as const)("the %s offers exactly Play · More games · Profile", (_name, Nav) => {
    const { container } = renderNav(Nav);
    const labels = [...container.querySelectorAll("nav button")]
      .map((b) => b.textContent)
      .filter((label) => label !== "VerveQ");
    expect(labels).toEqual(["nav.play", "nav.games", "nav.profile"]);
  });
});

describe("Play order", () => {
  /** DOM position of the Today row and the Draw card, or -1 when absent. */
  async function renderPlayAt(path: string) {
    const { container } = render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/home" element={<ShellHomeScreen />} />
        </Routes>
      </MemoryRouter>,
    );
    await act(async () => {});
    const html = container.innerHTML;
    return {
      today: html.indexOf('data-testid="home-whos-older-card"'),
      weekend: html.indexOf('data-testid="home-weekend-card"'),
      draw: html.indexOf('data-testid="home-draw-card"'),
      more: html.indexOf('data-testid="home-more-games"'),
    };
  }

  // TODAY LEADS PLAY. This pair used to pin "THE WEEKEND leads Home
  // unconditionally" (2026-08: the most revisited surface, the destination of
  // every converting ad); owner decision 10 (VerveQ ONE, 2026-10) put the
  // dailies first, and then gave THE WEEKEND its own tab, so the Play card is
  // gone. THE DRAW opens what lies below the shelf, ahead of More games. The `?w=1`
  // case stays as a REGRESSION GUARD: old short links still carry the param,
  // and it must not be able to reorder anything.
  it("leads with TODAY, THE DRAW follows it, and no Weekend card remains", async () => {
    const { today, weekend, draw, more } = await renderPlayAt("/home");
    expect(today).toBeGreaterThanOrEqual(0);
    expect(draw).toBeGreaterThan(today);
    expect(more).toBeGreaterThan(draw);
    expect(weekend).toBe(-1);
  });

  it("keeps the same order on a ?w=1 visit (old links are a no-op for order)", async () => {
    const { today, weekend, draw, more } = await renderPlayAt("/home?w=1");
    expect(today).toBeGreaterThanOrEqual(0);
    expect(draw).toBeGreaterThan(today);
    expect(more).toBeGreaterThan(draw);
    expect(weekend).toBe(-1);
  });
});

