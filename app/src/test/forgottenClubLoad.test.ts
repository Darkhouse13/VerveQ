/** The server loads convex/forgottenClub.ts for every call, so loading it must not build the index of club names. */
import { expect, it, vi } from "vitest";

const build = vi.hoisted(() => vi.fn());
vi.mock("../../convex/lib/clubMatch", async (original) => ({
  ...(await original<typeof import("../../convex/lib/clubMatch")>()),
  createClubMatcher: build,
}));
vi.mock("@convex-dev/auth/server", () => ({ getAuthUserId: vi.fn(async () => null) }));

it("opening the game does not build the index of club names", async () => {
  await import("../../convex/forgottenClub");
  expect(build).not.toHaveBeenCalled();
});
