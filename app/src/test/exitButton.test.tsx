/** Leaving with something to lose asks first; the pop-up's code arrives on its own. */
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (_k: string, o?: { defaultValue?: string }) => o?.defaultValue ?? _k }) }));

import { ExitButton } from "@/components/ui/icon-button";

afterEach(cleanup);

it("asks, stays on cancel, leaves on confirm", async () => {
  const onExit = vi.fn();
  render(<ExitButton onExit={onExit} confirm={{ title: "Leave the run?", description: "You lose 4 points.", confirmLabel: "Leave" }} />);
  expect(screen.queryByRole("dialog")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Exit" }));
  expect((await screen.findByRole("dialog")).textContent).toContain("You lose 4 points.");
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(onExit).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Exit" }));
  fireEvent.click(await screen.findByRole("button", { name: "Leave" }));
  expect(onExit).toHaveBeenCalledTimes(1);
});

it("leaves at once when there is nothing to lose", () => {
  const onExit = vi.fn();
  render(<ExitButton onExit={onExit} />);
  fireEvent.click(screen.getByRole("button", { name: "Exit" }));
  expect(onExit).toHaveBeenCalledTimes(1);
});

it("starts over without leaving, where the game offers it", async () => {
  const onExit = vi.fn();
  const onAgain = vi.fn();
  render(<ExitButton onExit={onExit} confirm={{ title: "Quit this run?", again: { label: "Start over", onAgain } }} />);
  fireEvent.click(screen.getByRole("button", { name: "Exit" }));
  fireEvent.click(await screen.findByRole("button", { name: "Start over" }));
  expect(onAgain).toHaveBeenCalledTimes(1);
  expect(onExit).not.toHaveBeenCalled();
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});
