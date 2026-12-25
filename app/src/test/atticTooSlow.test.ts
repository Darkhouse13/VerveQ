/** A machine that cannot keep up plays the flat screens instead of crawling through the 3D ones. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const world = vi.hoisted(() => ({ slow: false, dispose: vi.fn() }));
vi.mock("@/attic/world.js", () => ({
  createWorld: async () => ({
    calm: () => undefined,
    size: () => undefined,
    warm: async () => undefined,
    pause: () => undefined,
    tooSlow: () => world.slow,
    dispose: world.dispose,
    pads: { use: () => undefined },
  }),
}));

const fresh = async () => {
  vi.resetModules();
  return (await import("@/lib/attic")).attic;
};

describe("a machine too slow for the 3D", () => {
  beforeEach(() => {
    world.slow = false;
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
