/** What a phone showed about the 3D is remembered, so a slow one never waits for it twice. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const DAY = 86_400_000;
const w = vi.hoisted(() => ({ slow: false, tier: 2, level: undefined as number | undefined, warm: null as Promise<void> | null, hold: vi.fn(), dispose: vi.fn(), made: 0, at: 0.9, later: () => undefined as void }));
vi.mock("@/attic/world.js", () => ({
  hold: w.hold,
  createWorld: async (_c: unknown, progress: (k: number) => void, opts: { level?: number }) => {
    w.made++;
    w.level = opts.level;
    progress(w.at);
    w.later = () => progress(0.9);
    return {
      calm: () => undefined,
      size: () => undefined,
      warm: () => w.warm ?? Promise.resolve(),
      has: () => true,
      pause: () => undefined,
      tooSlow: () => w.slow,
      info: () => ({ tier: w.tier }),
      dispose: w.dispose,
      pads: { use: () => undefined },
    };
  },
}));

/** The page opened again. */
const visit = async () => {
  vi.resetModules();
  return (await import("@/lib/attic")).attic;
};
type Room = { hang(host: HTMLElement, className: string): () => void };
const play = (attic: Room, ms: number) => {
  const leave = attic.hang(document.body.appendChild(document.createElement("div")), "x");
  vi.advanceTimersByTime(ms);
  leave();
};

describe("what a phone showed about the 3D", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("matchMedia", undefined);
    localStorage.clear();
    Object.assign(w, { slow: false, tier: 2, level: undefined, warm: null, made: 0, at: 0.9 });
    w.dispose.mockReset();
    w.hold.mockReset();
  });
  afterEach(() => vi.useRealTimers());

  it("starts the next visit at the quality it settled on, and measures afresh after a week", async () => {
    const attic = await visit();
    await attic.load("letters");
    expect(w.level).toBe(0);
    play(attic, 30_000);
    await (await visit()).load("letters");
    expect(w.level).toBe(2);
    vi.setSystemTime(Date.now() + 8 * DAY);
    await (await visit()).load("letters");
    expect(w.level).toBe(0);
  });

  it("forgives what the old test said, and keeps the quality", async () => {
    localStorage.setItem("vq.attic.phone", JSON.stringify({ engine: 2, level: 4, at: Date.now(), slow: 1, until: Date.now() + 3 * DAY }));
    const attic = await visit();
    expect(attic.status()).toBe("idle");
    await attic.load("grid");
    expect(w.level).toBe(4);
    w.slow = true;
    play(attic, 9000);
    expect(JSON.parse(localStorage.getItem("vq.attic.phone")!)).toMatchObject({ engine: 3, slow: 1 });
    expect((await visit()).status()).toBe("off");
  });

  it("learns nothing from a glance", async () => {
    const attic = await visit();
    await attic.load("letters");
    play(attic, 3000);
    await (await visit()).load("letters");
    expect(w.level).toBe(0);
  });

  it("does not try again for three days after it crawled, then for a month", async () => {
    for (const days of [3, 30]) {
      w.slow = false;
      const attic = await visit();
      expect(attic.status()).toBe("idle");
      await attic.load("grid");
      w.slow = true;
      play(attic, 9000);
      expect(attic.status()).toBe("off");
      const made = w.made;
      const next = await visit();
      expect(next.status()).toBe("off");
      expect(await next.load("grid")).toBe(false);
      expect(w.made).toBe(made);
      vi.setSystemTime(Date.now() + (days - 0.1) * DAY);
      expect((await visit()).status()).toBe("off");
      vi.setSystemTime(Date.now() + 0.2 * DAY);
    }
    expect((await visit()).status()).toBe("idle");
  });

  it("counts a visit once, though it was put away and taken up again", async () => {
    const attic = await visit();
    await attic.load("grid");
    w.slow = true;
    const leave = attic.hang(document.body.appendChild(document.createElement("div")), "x");
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    document.dispatchEvent(new Event("visibilitychange"));
    hidden.mockRestore();
    leave();
    expect(JSON.parse(localStorage.getItem("vq.attic.phone")!).slow).toBe(1);
  });

  it("gives a phone that is too long at work one more try, at the plainest", async () => {
    w.warm = new Promise(() => undefined);
    let attic = await visit();
    void attic.load("grid");
    await vi.advanceTimersByTimeAsync(8000);
    expect(attic.status()).toBe("loading");
    await vi.advanceTimersByTimeAsync(3000);
    expect(attic.status()).toBe("off");
    // Not only given up on: stopped.
    expect(w.dispose).toHaveBeenCalled();

    attic = await visit();
    expect(attic.status()).toBe("idle");
    void attic.load("grid");
    await vi.advanceTimersByTimeAsync(5000);
    expect(w.level).toBe(4);
    attic.playFlat();
    expect(attic.status()).toBe("off");
    expect((await visit()).status()).toBe("off");
  });

  it("never judges a phone by what is fetched for later, while someone plays", async () => {
    const attic = await visit();
    await attic.load("letters");
    attic.hang(document.body.appendChild(document.createElement("div")), "x");
    w.later();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(attic.status()).toBe("on");
    expect(w.dispose).not.toHaveBeenCalled();
    expect(localStorage.getItem("vq.attic.phone")).toBeNull();
  });

  it("lets a phone that was nearly done finish after the flat game", async () => {
    w.warm = new Promise(() => undefined);
    w.at = 0.95;
    const attic = await visit();
    void attic.load("grid");
    await vi.advanceTimersByTimeAsync(6000);
    attic.playFlat();
    expect(attic.status()).toBe("loading");
    expect(localStorage.getItem("vq.attic.phone")).toBeNull();
  });

  it("makes nothing while a flat game is played, and that time does not count against the phone", async () => {
    w.warm = new Promise(() => undefined);
    const attic = await visit();
    void attic.load("grid");
    await vi.advanceTimersByTimeAsync(1000);
    attic.playFlat();
    expect(w.hold).toHaveBeenLastCalledWith(true);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(attic.status()).toBe("loading");
    attic.goOn();
    expect(w.hold).toHaveBeenLastCalledWith(false);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(attic.status()).toBe("off");
  });

  it("starts a phone with little memory low", async () => {
    vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { deviceMemory: 2 }));
    await (await visit()).load("letters");
    vi.unstubAllGlobals();
    expect(w.level).toBe(3);
  });
});
