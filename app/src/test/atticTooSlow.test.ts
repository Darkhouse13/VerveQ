/** A machine that cannot keep up plays the flat screens instead of crawling through the 3D ones. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const world = vi.hoisted(() => ({ slow: false, broken: false, dispose: vi.fn(), done: new Set<string>() }));
vi.mock("@/attic/world.js", () => ({
  hold: () => undefined,
  createWorld: async (_c: unknown, progress: (k: number) => void) => ({
    calm: () => {
      if (world.broken) throw new Error("no picture");
    },
    size: () => undefined,
    warm: async (_l: string[], first = "") => {
      progress(0.95);
      world.done.add(first);
    },
    has: (n: string) => world.done.has("") || world.done.has(n),
    ready: async (n: string) => void world.done.add(n),
    pause: () => undefined,
    tooSlow: () => world.slow,
    info: () => ({ tier: 2 }),
    dispose: world.dispose,
    pads: { use: () => undefined },
  }),
}));

const report = vi.hoisted(() => vi.fn());
vi.mock("@/lib/sentry", () => ({ captureError: report }));

const fresh = async () => {
  vi.resetModules();
  return (await import("@/lib/attic")).attic;
};

describe("a machine too slow for the 3D", () => {
  beforeEach(() => {
    world.slow = world.broken = false;
    report.mockReset();
    world.done.clear();
    localStorage.clear();
    world.dispose.mockReset();
    vi.stubGlobal("matchMedia", undefined);
  });

  it("plays in 3D when it keeps up", async () => {
    const attic = await fresh();
    expect(await attic.load()).toBe(true);
    attic.hang(document.createElement("div"), "x")();
    expect(attic.status()).toBe("on");
  });

  it("is flat from the start when even the plainest picture is late", async () => {
    world.slow = true;
    const attic = await fresh();
    expect(await attic.load()).toBe(false);
    expect(attic.status()).toBe("off");
    expect(world.dispose).toHaveBeenCalledTimes(1);
  });

  it("gets one game ready at a time, and never judges the next by the first download's clock", async () => {
    const attic = await fresh();
    await attic.load("letters");
    expect([attic.has("letters"), attic.has("older")]).toEqual([true, false]);
    const later = vi.spyOn(performance, "now").mockReturnValue(performance.now() + 600_000);
    expect(attic.eta()).toBe(0);
    later.mockRestore();
    expect(await attic.load("older")).toBe(true);
    expect(attic.has("older")).toBe(true);
  });

  it("is ready for every game once the home page has shown it", async () => {
    const attic = await fresh();
    await attic.load();
    expect(attic.has("grid")).toBe(true);
  });

  it("goes flat and tells us when the room breaks", async () => {
    world.broken = true;
    const quiet = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const attic = await fresh();
    expect(await attic.load("letters")).toBe(false);
    expect(attic.status()).toBe("off");
    expect(report).toHaveBeenCalledWith(expect.any(Error), { tags: { part: "attic", scene: "letters" } });
    quiet.mockRestore();
  });

  it("goes flat between two screens, never during one", async () => {
    const attic = await fresh();
    await attic.load();
    const leave = attic.hang(document.createElement("div"), "x");
    world.slow = true;
    expect(attic.status()).toBe("on");
    leave();
    expect(attic.status()).toBe("off");
    expect(world.dispose).toHaveBeenCalledTimes(1);
  });
});
