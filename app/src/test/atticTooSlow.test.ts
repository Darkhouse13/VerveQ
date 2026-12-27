/** A machine that cannot keep up plays the flat screens instead of crawling through the 3D ones. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const world = vi.hoisted(() => ({ hold: vi.fn(), files: null as Promise<void> | null, slow: false, broken: false, dispose: vi.fn(), done: new Set<string>(), left: null as number | null, making: null as Promise<void> | null }));
vi.mock("@/attic/world.js", () => ({
  hold: world.hold,
  createWorld: async (_c: unknown, progress: (k: number) => void) => {
    if (world.files) {
      progress(0.5);
      await world.files;
      progress(0.9 - 1e-9);
      await new Promise(() => undefined);
    }
    return {
      calm: () => {
        if (world.broken) throw new Error("no picture");
      },
      size: () => undefined,
      warm: async (_l: string[], first = "") => {
        progress(0.95);
        await world.making;
        world.done.add(first);
      },
      left: () => world.left,
      has: (n: string) => world.done.has(n),
      ready: async (n: string) => void world.done.add(n),
      pause: () => undefined,
      tooSlow: () => world.slow,
      info: () => ({ tier: 2 }),
      dispose: world.dispose,
      pads: { use: () => undefined },
    };
  },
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
    world.hold.mockReset();
    world.files = world.making = world.left = null;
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

  it("a long flat game while the 3D stands still does not make the next one flat too", async () => {
    let come = () => undefined as void;
    world.files = new Promise<void>((r) => (come = r));
    const attic = await fresh();
    void attic.load("letters");
    await vi.waitFor(() => expect(attic.progress()).toBe(0.5));
    attic.playFlat();
    const now = performance.now();
    const clock = vi.spyOn(performance, "now").mockReturnValue(now + 130_000);
    expect(attic.eta()).toBeGreaterThan(60_000); // half the files after two minutes: a line too slow to wait for
    come();
    await vi.waitFor(() => expect(attic.progress()).toBeGreaterThan(0.89));
    expect(attic.eta()).toBe(0);
    attic.goOn();
    // The same game again: they wait from now, not from two minutes ago.
    void attic.load("letters");
    expect(attic.askedAt()).toBe(now + 130_000);
    clock.mockRestore();
  });

  it("says why there is no 3D: data saver, a very slow line, or the player's own tap", async () => {
    for (const [connection, why] of [
      [{ saveData: true, effectiveType: "4g" }, "saver"],
      [{ saveData: false, effectiveType: "slow-2g" }, "2g"],
      [{ saveData: false, effectiveType: "3g" }, "asked"],
      [undefined, "asked"],
    ] as const) {
      Object.defineProperty(navigator, "connection", { value: connection, configurable: true });
      const attic = await fresh();
      const { whyFlat } = await import("@/lib/perfVitals");
      attic.giveUp();
      expect([attic.status(), whyFlat()]).toEqual(["off", why]);
    }
    Reflect.deleteProperty(navigator, "connection");
  });

  it("does not call a phone slow for the time it lay locked", async () => {
    let come = () => undefined as void;
    world.files = new Promise<void>((r) => (come = r));
    const attic = await fresh();
    void attic.load("letters");
    await vi.waitFor(() => expect(attic.progress()).toBe(0.5));
    vi.useFakeTimers();
    come();
    await vi.advanceTimersByTimeAsync(600);
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    const clock = vi.spyOn(performance, "now").mockReturnValue(performance.now() + 60_000);
    hidden.mockRestore();
    document.dispatchEvent(new Event("visibilitychange"));
    vi.advanceTimersByTime(600);
    expect(attic.status()).toBe("loading");
    clock.mockRestore();
    vi.useRealTimers();
  });

  it("makes the 3D between two flat games, never during one", async () => {
    world.files = new Promise<void>(() => undefined);
    const attic = await fresh();
    void attic.load("letters");
    await vi.waitFor(() => expect(attic.progress()).toBe(0.5));
    vi.useFakeTimers();
    const held = () => world.hold.mock.lastCall?.[0];
    attic.between(true); // a game in 3D holds nothing
    vi.advanceTimersByTime(5000);
    expect(held()).toBe(false);
    attic.playFlat();
    expect([held(), attic.in3d()]).toEqual([true, false]);
    attic.between(true);
    vi.advanceTimersByTime(1000);
    expect(held()).toBe(true); // the result comes up first
    vi.advanceTimersByTime(1000);
    expect(held()).toBe(false);
    attic.between(false);
    expect(held()).toBe(true);
    attic.between(true);
    attic.between(false); // the next player, at once
    vi.advanceTimersByTime(5000);
    expect(held()).toBe(true);
    attic.goOn();
    expect(held()).toBe(false);
    vi.useRealTimers();
  });

  it("gets a game ready when someone goes there from the home page, and keeps both", async () => {
    const attic = await fresh();
    await attic.load();
    expect([attic.has(""), attic.has("grid")]).toEqual([true, false]);
    expect(await attic.load("grid")).toBe(true);
    expect([attic.has(""), attic.has("grid")]).toEqual([true, true]);
  });

  it("starts the game at once when the first effects show that the rest will take too long", async () => {
    let made = () => {};
    world.making = new Promise<void>((r) => (made = r));
    const attic = await fresh();
    const { whenTooLong } = await import("@/lib/atticWait");
    void attic.load("letters");
    await vi.waitFor(() => expect(attic.progress()).toBe(0.95));
    vi.useFakeTimers();
    // The clock starts again here: they came for the game now.
    vi.spyOn(attic, "askedAt").mockReturnValue(performance.now());
    const go = vi.fn();
    whenTooLong(go);
    // Too early to tell, then well on time: they wait.
    await vi.advanceTimersByTimeAsync(1000);
    world.left = 3000;
    await vi.advanceTimersByTimeAsync(1000);
    expect(go).not.toHaveBeenCalled();
    world.left = 7000;
    await vi.advanceTimersByTimeAsync(300);
    expect(go).toHaveBeenCalledExactlyOnceWith("line");
    vi.useRealTimers();
    // It is still made, for a later game.
    attic.playFlat("line");
    expect(attic.status()).toBe("loading");
    made();
    await vi.waitFor(() => expect(attic.status()).toBe("on"));
  });

  it("does not charge a game for the time the phone was at work on the home page", async () => {
    let come = () => {};
    world.files = new Promise<void>((r) => (come = r));
    const attic = await fresh();
    void attic.load();
    await vi.waitFor(() => expect(attic.progress()).toBe(0.5));
    vi.useFakeTimers();
    come();
    await vi.advanceTimersByTimeAsync(9000);
    void attic.load("forgotten");
    await vi.advanceTimersByTimeAsync(9000);
    expect(attic.status()).toBe("loading");
    await vi.advanceTimersByTimeAsync(3000);
    expect(attic.status()).toBe("off");
    vi.useRealTimers();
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
