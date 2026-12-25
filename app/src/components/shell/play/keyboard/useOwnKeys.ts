/**
 * Do we show our own keys? On a phone or tablet, always: the phone's keyboard
 * covers half the screen, looks different on every phone and hides the scene.
 * A computer has a real keyboard, so there the line alone is enough.
 */
import { useSyncExternalStore } from "react";

const FINGERS = "(pointer: coarse) and (hover: none)";
const query = () => (typeof window.matchMedia === "function" ? window.matchMedia(FINGERS) : null);
const watch = (changed: () => void) => {
  const q = query();
  q?.addEventListener?.("change", changed);
  return () => q?.removeEventListener?.("change", changed);
};

export const ownKeys = () => query()?.matches ?? false;
export const useOwnKeys = () => useSyncExternalStore(watch, ownKeys, () => false);

/** For an ordinary text line: with our own keys the phone's must stay down. */
export const keysMode = () => (ownKeys() ? ("none" as const) : undefined);

/** What a tap on a key does to the text so far. */
export const addKey = (text: string, key: string) => {
  if (key === " ") return text === "" || text.endsWith(" ") ? text : `${text} `;
  // Names read as names: a capital to start each word.
  return text + (text === "" || /[\s'-]$/.test(text) ? key.toUpperCase() : key.toLowerCase());
};
export const dropKey = (text: string) => [...text].slice(0, -1).join("");
