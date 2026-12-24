import { describe, expect, it } from "vitest";
import { winner } from "@/components/shell/home/frontGames";

/** Every answer you miss, the cat keeps: whoever has more than half has won. */
describe("you against the cat", () => {
  it.each([
    [6, 10, "you"],
    [5, 10, "draw"],
    [4, 10, "cat"],
    [13, 25, "you"],
    [12, 25, "cat"],
    [0, 10, "cat"],
  ] as const)("%i of %i: %s", (score, total, who) => {
    expect(winner({ state: "done", score, total })).toBe(who);
  });

  it("names nobody while a round is open, unknown or without points", () => {
    expect(winner(undefined)).toBeNull();
    expect(winner({ state: "active" })).toBeNull();
    expect(winner({ state: "done" })).toBeNull();
  });
});
