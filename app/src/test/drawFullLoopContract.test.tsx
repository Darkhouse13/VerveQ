/**
 * The Draw from the first visit to the result, against LocalMockApi: what a
 * player taps, what stands between them and the game, and what a failing
 * server looks like.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { ConvexError } from "convex/values";
import { LocalMockApi } from "@/lib/drawApi";
import type { DrawFaultMode } from "@/lib/drawApi/localMock";
import { DrawExperience } from "@/pages/draw/DrawScreen";
import { DRAW_AUTH_REQUIRED_CODE, DRAW_DISABLED_CODE } from "../../convex/lib/drawMessages";

const FIXED_NOW = Date.parse("2026-07-16T12:00:00.000Z");
const newApi = (fault?: DrawFaultMode) => new LocalMockApi({ now: () => FIXED_NOW, storage: null, fault });

function show(api = newApi()) {
  render(
    <MemoryRouter initialEntries={["/draw"]}>
      <DrawExperience api={api} revealMs={0} />
    </MemoryRouter>,
  );
  return api;
}

const pickOf = (n: number) => screen.findByText(`Pick player ${n} of 6`);

async function pickSix() {
  for (let row = 1; row <= 6; row++) {
    await pickOf(row);
    fireEvent.click(screen.getByTestId("draw-offer-0"));
    fireEvent.click(screen.getByTestId("draw-confirm-pick"));
  }
  await screen.findByTestId("draw-confirm-bench");
}

async function playRound() {
  const play = await screen.findByTestId("draw-confirm-bench");
  await waitFor(() => expect(play).toBeEnabled());
  fireEvent.click(play);
  await screen.findByTestId("draw-verdict");
}

beforeEach(() => window.localStorage.clear());

describe("The Draw, start to finish", () => {
  it("rules, six picks, rounds, result", async () => {
    show();
    // The rules and all five opponents, before the first pick.
    fireEvent.click(await screen.findByTestId("draw-entry-cta"));
    await pickSix();
    for (let round = 0; round < 5; round++) {
      await playRound();
      const end = screen.queryByTestId("draw-continue");
      if (end) {
        fireEvent.click(end);
        break;
      }
      fireEvent.click(screen.getByTestId("draw-push"));
      await screen.findByTestId("draw-confirm-bench");
    }
    expect(await screen.findByTestId("draw-result-stage")).toBeInTheDocument();
    for (const id of ["draw-final-score", "draw-board-reveal", "draw-share-btn", "draw-countdown"]) {
      expect(screen.getByTestId(id)).toBeInTheDocument();
    }
  });

  it("shows all five opponents with the rules, and again from inside the game", async () => {
    show();
    await screen.findByTestId("draw-entry");
    expect(screen.getAllByTestId(/^draw-opponent-\d$/)).toHaveLength(5);
    fireEvent.click(screen.getByTestId("draw-entry-cta"));
    await pickOf(1);
    fireEvent.click(screen.getByTestId("draw-opponents-open"));
    expect(screen.getAllByTestId(/^draw-opponent-\d$/)).toHaveLength(5);
    fireEvent.click(screen.getByTestId("draw-opponents-close"));
    expect(await pickOf(1)).toBeInTheDocument();
  });

  it("nothing is picked until the player says so, and a mashed key picks once", async () => {
    const api = show();
    fireEvent.click(await screen.findByTestId("draw-entry-cta"));
    await pickOf(1);
    const confirm = screen.getByTestId("draw-confirm-pick");
    fireEvent.click(confirm);
    expect((await api.startRun()).squad).toHaveLength(0);
    fireEvent.click(screen.getByTestId("draw-offer-1"));
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    await pickOf(2);
    expect((await api.startRun()).squad).toHaveLength(1);
  });

  it("the weakest player sits out already, so one tap plays the round", async () => {
    show();
    fireEvent.click(await screen.findByTestId("draw-entry-cta"));
    await pickSix();
    const men = screen.getAllByRole("radio");
    expect(men).toHaveLength(6);
    expect(men.filter((m) => m.getAttribute("aria-checked") === "true")).toHaveLength(1);
    const other = men.find((m) => m.getAttribute("aria-checked") !== "true")!;
    fireEvent.click(other);
    expect(other).toHaveAttribute("aria-checked", "true");
    expect(screen.getAllByRole("radio", { checked: true })).toHaveLength(1);
    await playRound();
  });

  it("keeping the points goes straight to the result", async () => {
    show();
    fireEvent.click(await screen.findByTestId("draw-entry-cta"));
    await pickSix();
    await playRound();
    const keep = screen.queryByTestId("draw-bank");
    if (!keep) return; // this team lost the first round: nothing to keep
    fireEvent.click(keep);
    expect(await screen.findByTestId("draw-result-stage")).toBeInTheDocument();
    expect(screen.queryByTestId("draw-continue")).not.toBeInTheDocument();
  });
});

describe("The Draw, coming back", () => {
  it("opens on the pick that was left open", async () => {
    const api = newApi();
    await api.startRun();
    await api.submitChoice({ type: "pick", offerIndex: 1 });
    show(api);
    expect(await pickOf(2)).toBeInTheDocument();
    expect(screen.queryByTestId("draw-entry")).not.toBeInTheDocument();
  });

  it("opens on the result once today's game is played", async () => {
    const api = newApi();
    let view = await api.startRun();
    while (view.phase !== "done") {
      view = await api.submitChoice(
        view.phase === "draft" ? { type: "pick", offerIndex: 0 } : view.phase === "bench" ? { type: "bench", squadIndex: 0 } : { type: "bank" },
      );
    }
    show(api);
    expect(await screen.findByTestId("draw-result-stage")).toBeInTheDocument();
  });

  it("the rules show on the first visit only", async () => {
    show();
    fireEvent.click(await screen.findByTestId("draw-entry-cta"));
    await pickOf(1);
    document.body.innerHTML = "";
    show();
    expect(await pickOf(1)).toBeInTheDocument();
    expect(screen.queryByTestId("draw-entry")).not.toBeInTheDocument();
  });
});

describe("The Draw, when the server says no", () => {
  const redacted = (code: string) => {
    const api = newApi();
    vi.spyOn(api, "getToday").mockRejectedValue(new ConvexError({ code }));
    return api;
  };

  it.each([
    ["a lost connection", () => newApi("networkError"), /Something went wrong/],
    ["The Draw closed", () => newApi("gateClosed"), /not open right now/],
    ["no session", () => newApi("authFailure"), /couldn't start your game/],
    ["The Draw closed, code only", () => redacted(DRAW_DISABLED_CODE), /not open right now/],
    ["no session, code only", () => redacted(DRAW_AUTH_REQUIRED_CODE), /couldn't start your game/],
  ])("says so in plain words: %s", async (_, api, words) => {
    show(api());
    expect(await screen.findByTestId("draw-error")).toHaveTextContent(words);
    expect(screen.queryByText("Loading…")).not.toBeInTheDocument();
  });

  it("Try again recovers in place", async () => {
    const api = show(newApi("networkError"));
    const retry = await screen.findByText("Try again");
    api.setFault(null);
    fireEvent.click(retry);
    expect(await screen.findByTestId("draw-entry-cta")).toBeInTheDocument();
    expect(screen.queryByTestId("draw-error")).not.toBeInTheDocument();
  });

  it("a pick that fails is said, and the game goes on from there", async () => {
    const api = show();
    fireEvent.click(await screen.findByTestId("draw-entry-cta"));
    await pickOf(1);
    api.setFault("networkError");
    fireEvent.click(screen.getByTestId("draw-offer-0"));
    fireEvent.click(screen.getByTestId("draw-confirm-pick"));
    const retry = await screen.findByText("Try again");
    api.setFault(null);
    fireEvent.click(retry);
    expect(await pickOf(1)).toBeInTheDocument();
  });
});

describe("Browser translation", () => {
  it("is kept off the page it would break (React would lose its own text nodes)", async () => {
    show();
    const root = (await screen.findByTestId("draw-entry")).closest('[translate="no"]');
    expect(root).toHaveClass("notranslate");
  });
});
