/** "Challenge a friend": one tap, the phone's share menu; our sheet only where there is none. */
import { createRef } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { configure, act, cleanup, render, screen, waitFor } from "@testing-library/react";

vi.mock("react-i18next", () => ({ initReactI18next: { type: "3rdParty", init: () => undefined }, useTranslation: () => ({ t: (k: string) => k, i18n: {} }) }));
vi.mock("convex/react", () => ({ useMutation: () => vi.fn() }));
const track = vi.hoisted(() => vi.fn());
vi.mock("@/lib/analytics", () => ({ track }));

import { ShareSheet, type ShareHandle } from "@/components/shell/play/whosOlder/DailyShare";

// The sheet is loaded when asked for: a busy machine may need more than the usual second.
configure({ asyncUtilTimeout: 5000 });

const LINK = "https://verveq.com/older?c=abc";
const result = { edition: 7, score: 8, total: 10, history: [{ correct: true }], standingPct: null, streak: null };
const events = () => track.mock.calls.map((c) => c[0]);
function mount(makeLink = vi.fn(async () => LINK)) {
  const ref = createRef<ShareHandle>();
  render(<ShareSheet ref={ref} game="older" result={result} makeLink={makeLink} />);
  return { ref, makeLink };
}
const menu = (share: unknown) => Object.defineProperty(navigator, "share", { configurable: true, value: share });

beforeEach(() => track.mockClear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  menu(undefined);
});

it("opens the phone's menu inside the tap, with the link already made", async () => {
  const share = vi.fn(async () => undefined);
  menu(share);
  const { ref, makeLink } = mount();
  await act(async () => undefined);
  expect(makeLink).toHaveBeenCalledTimes(1);
  // No await between the tap and the menu: iOS would drop it.
  ref.current!.share();
  expect(share).toHaveBeenCalledWith(expect.objectContaining({ url: LINK }));
  await waitFor(() => expect(events()).toEqual(["whos_older_challenge_shared", "whos_older_share_sent"]));
  expect(screen.queryByTestId("whos-older-share-sheet")).toBeNull();
  expect(makeLink).toHaveBeenCalledTimes(1);
});

it("says so when the menu is closed without sending", async () => {
  menu(vi.fn(async () => Promise.reject(new DOMException("", "AbortError"))));
  const { ref } = mount();
  await act(async () => ref.current!.share());
  expect(events()).toEqual(["whos_older_challenge_shared", "whos_older_share_cancelled"]);
  expect(screen.queryByTestId("whos-older-share-sheet")).toBeNull();
});

it("falls back to our sheet when the menu refuses to open", async () => {
  menu(vi.fn(async () => Promise.reject(new DOMException("", "NotAllowedError"))));
  const { ref } = mount();
  await act(async () => ref.current!.share());
  expect(await screen.findByTestId("whos-older-share-friend")).toBeEnabled();
});

it("without a share menu (Instagram on Android): our sheet, WhatsApp first, and no link made before the tap", async () => {
  vi.stubGlobal("navigator", Object.create(navigator, { userAgent: { value: "Mozilla/5.0 (Linux; Android 15) Instagram 350" }, share: { value: undefined } }));
  const { ref, makeLink } = mount();
  expect(makeLink).not.toHaveBeenCalled();
  await act(async () => ref.current!.share());
  await waitFor(() => expect(screen.getByTestId("whos-older-share-whatsapp")).toBeEnabled());
  expect(screen.getByTestId("whos-older-share-friend").textContent).toContain("dailyShare.copyMessage");
});
