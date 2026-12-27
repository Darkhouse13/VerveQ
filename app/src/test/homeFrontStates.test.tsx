/**
 * Home, for each player who can open it: one next thing, and the right one.
 */
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import "@/i18n";
import { HomeFront, type HomeFrontProps } from "@/components/shell/home/HomeFront";

vi.mock("@/components/shell/home/useFrontRoom", () => ({ useFrontRoom: () => false }));

function Where() {
  const at = useLocation();
  return <p data-testid="where">{at.pathname + at.search}</p>;
}

function home(props: Partial<HomeFrontProps> = {}) {
  render(
    <MemoryRouter initialEntries={["/home"]}>
      <Routes>
        <Route path="/home" element={<HomeFront account={{ kind: "guest" }} {...props} />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
}

const done = (score: number, total = 10) => ({ state: "done" as const, score, total });
/** The big button, by its words: where it leads. */
const press = async (words: string) => {
  const big = screen.getByTestId("home-play");
  expect(big).toHaveTextContent(words);
  fireEvent.click(big);
  return (await screen.findByTestId("where")).textContent;
};

describe("Home has the right next thing", () => {
  it("someone new: what it is, and Play", async () => {
    home();
    expect(screen.getByText("Can you beat the cat?")).toBeInTheDocument();
    expect(await press("Play")).toMatch(/^\/forgotten/);
  });

  it("one game played: the score against the cat, what is left, the next game by name", async () => {
    home({ today: { forgottenClub: done(300, 500) } });
    expect(screen.getByText("You 1, cat 0")).toBeInTheDocument();
    expect(screen.getByText(/^6 games left today/)).toBeInTheDocument();
    expect(await press("Play Missing Letters")).toMatch(/^\/missing-letters/);
  });

  it("everything played: said so, then the game that never runs out", async () => {
    home({ today: { forgottenClub: done(100, 500), missingLetters: done(9), whosOlder: done(8), top10: done(6), daily: done(2), draw: done(3, 5), dailySurvival: done(4) } });
    expect(screen.getByText(/all of today's games/)).toBeInTheDocument();
    expect(await press("Play Career Path")).toMatch(/^\/career-path/);
  });

  it("a day late: the run is one game away, and the button is yesterday's game", async () => {
    home({ run: { current: 0, playedToday: false, winBack: { days: 6, dateKey: "2026-12-24" } } });
    expect(screen.getByText("Your 6-day run is one game away.")).toBeInTheDocument();
    expect(await press("Play yesterday's game")).toContain("day=2026-12-24");
  });
});
