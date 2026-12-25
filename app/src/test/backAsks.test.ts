/** The phone's Back button asks what the arrow asks, and only while there is something to lose. */
import { afterEach, expect, it, vi } from "vitest";
import { askOnBack } from "@/lib/backAsks";

const popped = () => new Promise<void>((done) => window.addEventListener("popstate", () => setTimeout(done, 20), { once: true }));
const back = async () => {
  const done = popped();
  window.history.back();
  await done;
};
let stop = () => {};
afterEach(() => stop());

it("asks on every Back while the run is live, then lets one Back through", async () => {
  window.history.pushState({ idx: 1 }, "", "/home");
  window.history.pushState({ idx: 2 }, "", "/higher-lower");
  const question = vi.fn();
  stop = askOnBack(question);
  await back();
  expect(question).toHaveBeenCalledTimes(1);
  expect(window.location.pathname).toBe("/higher-lower");
  await back();
  expect(question).toHaveBeenCalledTimes(2);

  stop();
  window.history.back();
  await vi.waitFor(() => expect(window.location.pathname).toBe("/home"));
  expect(question).toHaveBeenCalledTimes(2);
  expect(window.location.pathname).toBe("/home");
});

it("does not lay a second entry on the one that is there", () => {
  window.history.pushState({ idx: 3 }, "", "/verve-grid");
  stop = askOnBack(() => {});
  const length = window.history.length;
  stop();
  stop = askOnBack(() => {});
  expect(window.history.length).toBe(length);
});
