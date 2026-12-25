/** "New": another grid before the first guess, dealt over the one on screen. */
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

const start = vi.hoisted(() => vi.fn());
const track = vi.hoisted(() => vi.fn());
const error = vi.hoisted(() => vi.fn());
vi.mock("convex/react", () => ({ useMutation: () => start, useQuery: () => undefined }));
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
  [start, track, error].forEach((f) => f.mockReset());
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
