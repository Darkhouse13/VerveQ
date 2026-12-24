/**
 * The home page for a visitor who is not signed in (a bare verveq.com).
 *
 *  - every game is on it and one tap away, with no signup wall;
 *  - picking a game changes the card, its Play button leaves for the game;
 *  - signing in, making an account and the coffee are always in reach;
 *  - the first Play is counted once, with where the visitor came from.
 *
 * i18n is passthrough-mocked (labels are raw keys) and navigation is spied.
 */
import { describe, it, expect, afterEach, vi } from "vitest";
import { cleanup, render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const navigateSpy = vi.fn();

vi.mock("react-router-dom", async () => {
  const actual =
    await vi.importActual<typeof import("react-router-dom")>(
      "react-router-dom",
    );
  return {
    ...actual,
    useNavigate: () => navigateSpy,
  };
});

vi.mock("react-i18next", () => ({
  initReactI18next: { type: "3rdParty", init: () => undefined },
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: {},
  }),
}));

// Cold-path funnel instrumentation calls a Convex mutation; this test renders
// ColdEntryScreen with no ConvexProvider, so stub useMutation with a spy we can
// assert on (proves the started/completed events fire at the right transitions).
const recordTasteRoundSpy = vi.hoisted(() =>
  vi.fn((_args: { sessionToken: string; stage: string; source?: string }) =>
    Promise.resolve({ ok: true, recorded: true }),
  ),
);
// The card asks who is playing.
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: null, hasUsername: false, accountState: "loggedOut" }) }));
vi.mock("convex/react", () => ({
  useMutation: () => recordTasteRoundSpy,
  // THE DRAW's card asks for its board; there is none here.
  useConvex: () => ({ query: () => Promise.reject(new Error("no backend in this contract")) }),
}));

import ColdEntryScreen from "@/pages/shell/ColdEntryScreen";

afterEach(() => {
  cleanup();
  navigateSpy.mockReset();
  recordTasteRoundSpy.mockClear();
  window.localStorage.clear();
});

function renderColdEntry() {
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <ColdEntryScreen />
    </MemoryRouter>,
  );
}

describe("home page, signed out", () => {
  const play = () => screen.getByTestId("home-play");

  it("says what it is and plays Forgotten Club at one tap", () => {
    renderColdEntry();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("front.title");
    fireEvent.click(play());
    expect(navigateSpy).toHaveBeenLastCalledWith("/forgotten-club");
  });

  it.each([
    ["home-forgotten-club-card", "forgottenClub", "/forgotten-club"],
    ["home-missing-letters-card", "missingLetters", "/missing-letters"],
    ["home-whos-older-card", "whosOlder", "/whos-older"],
    ["home-daily-card", "daily", "/daily?sport=football"],
    ["home-career-path-card", "careerPath", "/career-path?sport=football"],
  ])("%s puts its own Play button on the card", (tile, key, to) => {
    renderColdEntry();
    fireEvent.click(screen.getByTestId(tile));
    expect(navigateSpy).not.toHaveBeenCalled();
    expect(screen.getByTestId(tile).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(`modes.${key}.name`);
    expect(play().textContent).toBe(`front.games.${key}.go`);
    fireEvent.click(play());
    expect(navigateSpy).toHaveBeenLastCalledWith(to);
  });

  it("a second tap on the picked game goes back to the cat", () => {
    renderColdEntry();
    fireEvent.click(screen.getByTestId("home-daily-card"));
    fireEvent.click(screen.getByTestId("home-daily-card"));
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("front.title");
  });

  it("offers sign in, an account and the coffee, and shows no result nobody played", () => {
    const { container } = renderColdEntry();
    fireEvent.click(screen.getByText("auth.signIn"));
    expect(navigateSpy).toHaveBeenLastCalledWith("/?mode=signin");
    fireEvent.click(screen.getByTestId("home-save"));
    expect(navigateSpy).toHaveBeenLastCalledWith("/account?next=%2Fhome");
    expect(screen.getByTestId("home-coffee").getAttribute("href")).toBe("https://buymeacoffee.com/verveq");
    expect(container.querySelector(".hf-tiles em")).toBeNull();
  });

  it("joins a friend's room by its code", () => {
    renderColdEntry();
    const input = screen.getByLabelText("front.code");
    fireEvent.change(input, { target: { value: " ab3x " } });
    fireEvent.submit(input.closest("form")!);
    expect(navigateSpy).toHaveBeenLastCalledWith("/arena/AB3X");
  });

  it("counts the first Play once, never a look around", () => {
    renderColdEntry();
    fireEvent.click(screen.getByTestId("home-daily-card"));
    expect(recordTasteRoundSpy).not.toHaveBeenCalled();
    fireEvent.click(play());
    fireEvent.click(play());
    expect(recordTasteRoundSpy).toHaveBeenCalledTimes(1);
    expect(recordTasteRoundSpy.mock.calls[0][0]).toMatchObject({ stage: "started" });
  });
});
