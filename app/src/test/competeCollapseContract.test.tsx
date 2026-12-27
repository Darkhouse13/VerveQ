/**
 * Compete → Play contract (VerveQ ONE decision 10).
 *
 * History: Compete used to be a drill (category → sport → mode grid), then a
 * one-step mode grid behind its own tab. Decision 10 merged it into PLAY: 12 of
 * its 15 entries already sat on Home, so the two catalogues became one tab.
 * The Compete screen is gone; its URLs are not — SEO pages and old links point
 * at them.
 *
 * Locked here:
 *  1. Routing — every Compete URL (`/compete`, `/compete/sport`,
 *     `/compete/sport/:sport`, `/sport-select`) lands on Play with the More
 *     games catalogue open (`#more`), keeping incoming params, and an incoming
 *     `#anchor` wins over the default. Mirrors the App.tsx route table.
 *  2. Catalogue — every live mode sits in exactly ONE of Play's sections
 *     (Today · Featured · With friends · More games), so nothing the grid
 *     offered was dropped and nothing is offered twice.
 *  3. Tile targets — Arena and Duels stay reachable and DISTINCT (the "send a
 *     link" and "live room" halves of Challenge a friend), and every tile
 *     routes to a concrete deep link.
 */
import { stopFor } from "@/components/shell/home/frontGames";
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Routes, Route, useLocation } from "react-router-dom";

import { LegacyRedirect } from "@/components/LegacyRedirect";
import {
  COMPETE_MODE_TILES,
  PLAY_FRIEND_KEYS,
  PLAY_MORE_KEYS,
  PLAY_TODAY_KEYS,
} from "@/pages/shell/competeModeTiles";
import { SHELL_ROUTES } from "@/lib/shellRoutes";

function LocationProbe() {
  const loc = useLocation();
  return <div data-testid="location">{`${loc.pathname}${loc.search}${loc.hash}`}</div>;
}

/** Mirror the App.tsx route table for the legacy Compete URLs. */
function renderAt(entry: string) {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/compete" element={<LegacyRedirect to="/home#more" />} />
        <Route path="/compete/sport" element={<LegacyRedirect to="/home#more" />} />
        <Route path="/compete/sport/:sport" element={<LegacyRedirect to="/home#more" />} />
        <Route path="/sport-select" element={<LegacyRedirect to="/home#more" />} />
        <Route path="/home" element={<div data-testid="play">PLAY</div>} />
      </Routes>
      <LocationProbe />
    </MemoryRouter>,
  );
}

const location = () => screen.getByTestId("location").textContent;

describe("Compete URLs land on Play (decision 10)", () => {
  it.each(["/compete", "/compete/sport", "/compete/sport/football", "/compete/sport/basketball", "/sport-select"])(
    "%s → Play with More games open",
    (entry) => {
      renderAt(entry);
      expect(screen.getByTestId("play")).toBeTruthy();
      expect(location()).toBe("/home#more");
    },
  );

  it("keeps incoming params", () => {
    renderAt("/compete?utm_source=seo");
    expect(location()).toBe("/home?utm_source=seo#more");
  });

  it("an incoming #anchor wins over the default", () => {
    renderAt("/compete#today");
    expect(location()).toBe("/home#today");
  });

  it("is wired that way in App.tsx (source contract)", () => {
    const app = readFileSync("src/App.tsx", "utf8");
    for (const path of ["/compete", "/compete/sport", "/compete/sport/:sport", "/sport-select"]) {
      expect(app).toContain(`path="${path}" element={<LegacyRedirect to="/home#more" />}`);
    }
    // The Compete screen itself is gone — no route may mount it again.
    expect(app).not.toContain("CompeteModeGridScreen");
  });

  it("the deprecated route names point at Play, not a dead screen", () => {
    expect(SHELL_ROUTES.compete).toBe(SHELL_ROUTES.play);
    expect(SHELL_ROUTES.competeSportGrid("football")).toBe("/home#more");
  });
});

describe("Play's sections hold every live mode exactly once", () => {
  const sections: Record<string, string[]> = {
    today: [...PLAY_TODAY_KEYS],
    friends: [...PLAY_FRIEND_KEYS],
    more: [...PLAY_MORE_KEYS],
  };
  const placed = Object.values(sections).flat();

  it("no mode is offered twice", () => {
    expect(new Set(placed).size).toBe(placed.length);
  });

  it("every football mode has a section", () => {
    expect([...placed].sort()).toEqual(COMPETE_MODE_TILES.map((t) => t.key).sort());
  });

  it("keeps the shelf in the order of the 3D camera's stops", () => {
    // Every game under "Today's games" has a new round each day.
    expect(sections.today).toEqual(["forgottenClub", "missingLetters", "whosOlder", "top10", "daily", "draw"]);
    // world.visit(n) flies to these places (attic/world.js SPOTS): the wrong number shows one game and plays another.
    expect([0, 1, 2, 3, 4, 5, 6].map(stopFor)).toEqual([0, 1, 2, 3, 8, 4, 7]);
    // Arena is the one friends entry.
    expect(sections.friends).toEqual(["arena"]);
    expect(sections.more).toEqual(["dailySurvival", "careerPath", "verveGrid", "higherLower", "blitz"]);
  });

  it("no tile is ranked any more (ranked modes retired 2026-11-27)", () => {
    expect(COMPETE_MODE_TILES.filter((t) => t.ranked)).toEqual([]);
  });
});

describe("Play tile targets (real config)", () => {
  const tileTarget = (key: string) => {
    const tile = COMPETE_MODE_TILES.find((t) => t.key === key);
    expect(tile, `tile "${key}" must stay in the catalogue`).toBeTruthy();
    return tile!.to("football");
  };

  it("the friends card opens an Arena room", () => {
    expect(tileTarget("arena")).toBe(SHELL_ROUTES.arena);
    const play = readFileSync("src/components/shell/home/HomeFront.tsx", "utf8");
    expect(play).toContain("navigate(SHELL_ROUTES.arena)");
    expect(play).not.toContain("navigate(SHELL_ROUTES.duels)");
  });

  it("routes every tile to a concrete path (no dead tiles)", () => {
    for (const tile of COMPETE_MODE_TILES) {
      expect(tile.to("football")).toMatch(/^\//);
    }
  });

});
