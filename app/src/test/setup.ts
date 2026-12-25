import "@testing-library/jest-dom";
import { vi } from "vitest";

// Asks the server directly (not through useQuery), so pages under test see it as "not known yet".
// drawTodayHook.test.tsx tests the real one.
vi.mock("@/hooks/useDrawToday", () => ({ useDrawToday: () => undefined }));

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {},
  }),
});

// jsdom has no layout, so nothing ever changes size: the 3D frame only needs the name to exist.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
