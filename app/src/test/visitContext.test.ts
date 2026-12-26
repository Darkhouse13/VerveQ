import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { visitContext } from "@/lib/visitContext";
import { endAsk, noteHandoffTap } from "@/lib/endAsk";

const IG = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36 Instagram 361.0 Android";
const setUa = (ua: string) => Object.defineProperty(navigator, "userAgent", { configurable: true, value: ua });

describe("visitContext", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllEnvs());

  it("says which release is running, as git shortens it", () => {
    vi.stubEnv("VITE_RELEASE_SHA", "3235fc72f3e4ac817517c04ac38e043156873e0c");
    expect(visitContext(IG, "2026-12-24").release).toBe("3235fc7");
  });

  it("counts different days, not page loads", () => {
    expect(visitContext(IG, "2026-12-24")).toEqual({ platform: "android", in_app: true, visit_day_number: 1, release: null });
    expect(visitContext(IG, "2026-12-24").visit_day_number).toBe(1);
    expect(visitContext(IG, "2026-12-26").visit_day_number).toBe(2);
  });

  it("says unknown rather than one when what is stored cannot be read", () => {
    localStorage.setItem("vq.visitDays", "{broken");
    expect(visitContext("Mozilla/5.0 (X11; Linux x86_64)", "2026-12-24")).toEqual({ platform: "desktop", in_app: false, visit_day_number: null, release: null });
  });
});

describe("endAsk: one ask per finish", () => {
  const before = navigator.userAgent;
  beforeEach(() => {
    localStorage.clear();
    setUa(before);
  });

  it("asks to leave Instagram first, and steps back once that was tapped", () => {
    setUa(IG);
    expect(endAsk({ streak: true, past: false, more: false })).toBe("handoff");
    noteHandoffTap();
    expect(endAsk({ streak: true, past: false, more: false })).toBe("challenge");
  });

  it("lets them play on first: no asking to leave Instagram while another of today's games is left", () => {
    setUa(IG);
    expect(endAsk({ streak: true, past: false, more: true })).toBe("challenge");
    expect(endAsk({ streak: true, past: false, more: false })).toBe("handoff");
  });

  it("asks for a challenge in a normal browser, and for today's game after an old one", () => {
    expect(endAsk({ streak: true, past: false, more: false })).toBe("challenge");
    setUa(IG);
    expect(endAsk({ streak: false, past: false, more: false })).toBe("challenge");
    expect(endAsk({ streak: true, past: true, more: false })).toBe("today");
  });
});
