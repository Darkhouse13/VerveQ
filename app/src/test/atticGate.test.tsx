/** Nobody waits long for the 3D: a slow line plays flat at once, a normal one waits for it. */
import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ eta: null as number | null, slow: false, page: false, giveUp: vi.fn(), playFlat: vi.fn(), goOn: vi.fn() }));
vi.mock("react-i18next", () => ({
  initReactI18next: { type: "3rdParty", init: () => undefined },
  useTranslation: () => ({ t: (k: string) => k }),
}));
vi.mock("@/lib/attic", async () => {
  const { createContext } = await import("react");
  return {
    AtticFlat: createContext(false),
    attic: { load: () => Promise.resolve(true), eta: () => state.eta, askedAt: () => null, giveUp: state.giveUp, playFlat: state.playFlat, goOn: state.goOn },
    slowConnection: () => state.slow,
    pageCameSlowly: () => state.page,
    useAtticHas: () => false,
    useAtticProgress: () => 0.2,
    useAtticStatus: () => "loading",
  };
});
import { AtticGate } from "@/components/shell/play/attic/AtticGate";

const game = () => screen.queryByText("the game");
const after = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

describe("the wait for the 3D", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Object.assign(state, { eta: null, slow: false, page: false });
    state.giveUp.mockReset();
    state.playFlat.mockReset();
    state.goOn.mockReset();
  });
  const open = () => render(<AtticGate game="letters">the game</AtticGate>);
  afterEach(() => vi.useRealTimers());

  it("goes on waiting while it is nearly there", () => {
    state.eta = 3000;
    open();
    after(4500);
    expect(game()).toBeNull();
    expect(screen.getByTestId("attic-flat")).toBeTruthy();
  });

  it("plays flat as soon as it would take too long", () => {
    state.eta = 20_000;
    const { unmount } = open();
    expect(state.playFlat).not.toHaveBeenCalled();
    after(300);
    expect(game()).toBeTruthy();
    // Nothing more is made of the 3D under their hands, until they are done.
    expect(state.playFlat).toHaveBeenCalledTimes(1);
    expect(state.goOn).not.toHaveBeenCalled();
    unmount();
    expect(state.goOn).toHaveBeenCalledTimes(1);
  });

  it("does not wait at all when the page itself came slowly", () => {
    state.page = true;
    open();
    expect(game()).toBeTruthy();
  });

  it("plays flat when nothing arrives at all", () => {
    open();
    after(3500);
    expect(game()).toBeNull();
    after(1000);
    expect(game()).toBeTruthy();
  });
});
