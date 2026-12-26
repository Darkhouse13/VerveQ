/** "New": another grid before the first guess, dealt over the one on screen. */
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

const start = vi.hoisted(() => vi.fn());
const track = vi.hoisted(() => vi.fn());
const error = vi.hoisted(() => vi.fn());
const query = vi.hoisted(() => vi.fn());
const convex = vi.hoisted(() => ({ query: (...args: unknown[]) => query(...args) }));
vi.mock("convex/react", () => ({ useMutation: () => start, useQuery: () => undefined, useConvex: () => convex }));
vi.mock("react-i18next", () => {
  const t = (k: string) => k;
  return { initReactI18next: { type: "3rdParty", init: () => undefined }, useTranslation: () => ({ t, i18n: { language: "fr" } }) };
});
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ accountState: "guest" }) }));
vi.mock("@/hooks/useAntiCheat", () => ({ useAntiCheat: () => undefined }));
vi.mock("@/lib/notify", () => ({ notify: { error, success: vi.fn() } }));
vi.mock("@/lib/analytics", () => ({ track, trackOnExit: vi.fn() }));

import { useVerveGrid } from "@/hooks/useVerveGrid";

let n = 0;
const deal = (label: string) => ({
  sessionId: `s${++n}`,
  rows: [{ type: "team", key: "m", label: "Monaco" }],
  cols: [{ type: "nationality", key: label, label }],
  cells: [{ rowIdx: 0, colIdx: 0 }],
  remainingGuesses: 9,
});

beforeEach(() => {
  [start, track, error, query].forEach((f) => f.mockReset());
  localStorage.clear();
});

it("keeps the grid up until the next one is dealt, and counts it", async () => {
  start.mockResolvedValueOnce(deal("Spain"));
  const { result } = renderHook(() => useVerveGrid("football", "easy"));
  await waitFor(() => expect(result.current.cols[0]?.label).toBe("Espagne"));
  expect(result.current.rows[0].label).toBe("Monaco");
  let land: (v: unknown) => void = () => undefined;
  start.mockReturnValueOnce(new Promise((r) => (land = r)));
  act(() => result.current.newGrid());
  // A second tap while it is on its way asks for nothing more.
  act(() => result.current.newGrid());
  expect(start).toHaveBeenCalledTimes(2);
  expect(result.current).toMatchObject({ loading: false, dealing: true });
  expect(result.current.cols[0].label).toBe("Espagne");
  await act(async () => land(deal("Germany")));
  expect(result.current.cols[0].label).toBe("Allemagne");
  expect(result.current.dealing).toBe(false);
  expect(track.mock.calls.filter((c) => c[0] === "grid_redealt")).toHaveLength(1);
});

it("keeps the grid when another can't be fetched, and says so", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  start.mockResolvedValueOnce(deal("Spain"));
  const { result } = renderHook(() => useVerveGrid("football", "easy"));
  await waitFor(() => expect(result.current.cols).toHaveLength(1));
  start.mockRejectedValueOnce(new Error("offline"));
  await act(async () => result.current.newGrid());
  expect(result.current).toMatchObject({ startupState: null, dealing: false });
  expect(result.current.cols[0].label).toBe("Espagne");
  expect(error).toHaveBeenCalledTimes(1);
});

it("a reload brings the grid back with its picks, and starts no new one", async () => {
  start.mockResolvedValueOnce(deal("Spain"));
  const first = renderHook(() => useVerveGrid("football", "easy"));
  await waitFor(() => expect(first.result.current.cols).toHaveLength(1));
  first.unmount();

  query.mockResolvedValueOnce({
    ...deal("Spain"),
    _id: "s-live",
    status: "active",
    cells: [{ rowIdx: 0, colIdx: 0, correct: true, guessedPlayerName: "Cesc Fàbregas" }, { rowIdx: 0, colIdx: 1 }],
    remainingGuesses: 8,
    correctCount: 1,
  });
  const second = renderHook(() => useVerveGrid("football", "easy"));
  await waitFor(() => expect(second.result.current.loading).toBe(false));
  expect(second.result.current).toMatchObject({ remainingGuesses: 8, correctCount: 1, guessResults: [true] });
  expect(second.result.current.cells[0].guessedPlayerName).toBe("Cesc Fàbregas");
  expect(start).toHaveBeenCalledTimes(1);
});

it("a grid that is over, or never touched, is not brought back", async () => {
  for (const live of [{ status: "completed", correct: true }, { status: "active", correct: undefined }]) {
    localStorage.setItem("gridLiveV1", JSON.stringify({ id: "old", key: "football|easy" }));
    query.mockResolvedValueOnce({ ...deal("Spain"), status: live.status, cells: [{ rowIdx: 0, colIdx: 0, correct: live.correct }], correctCount: 0 });
    start.mockResolvedValueOnce(deal("Germany"));
    const { result, unmount } = renderHook(() => useVerveGrid("football", "easy"));
    await waitFor(() => expect(result.current.cols[0]?.label).toBe("Allemagne"));
    unmount();
  }
});

it("a chosen club is in every grid from then on, after the ones a search page asked for", async () => {
  start.mockImplementation(async () => deal("Spain"));
  const asked = () => start.mock.calls.map((c) => c[0].wanted);
  const { result, rerender } = renderHook(({ club }) => useVerveGrid("football", "easy", "arsenal,lille", club), {
    initialProps: { club: null as string | null },
  });
  await waitFor(() => expect(result.current.cols).toHaveLength(1));
  // The tap that chooses deals at once, before the screen has drawn the choice.
  await act(async () => result.current.newGrid("real-madrid"));
  rerender({ club: "real-madrid" });
  await act(async () => result.current.newGrid());
  await act(async () => result.current.startGame());
  await act(async () => result.current.newGrid(null));
  expect(asked()).toEqual([["arsenal", "lille"], ["real-madrid"], ["real-madrid"], ["real-madrid"], undefined]);
  expect(track).toHaveBeenCalledWith("grid_redealt", { difficulty: "easy", club: "real-madrid", chosen: true });
});
