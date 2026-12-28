/**
 * Leaving Instagram without losing the game.
 *
 * One player in ten who starts inside Instagram's browser goes on in Safari or
 * Chrome, nearly all of them by Instagram's own menu, which opens the address
 * the page has at that moment (PostHog, December 2026). To us that was a
 * stranger: the daily began again and the streak was gone. So inside Instagram
 * a guest's address carries a key, `?go=`, and the browser it opens in hands it
 * in (convex/dailyStreakLinks.ts). It works once, for half an hour, on the
 * same network and phone; for anyone else the page is just the page.
 */
import { handoffPlatform } from "@/lib/openInBrowser";

const PARAM = "go";
const STASH = "verveq_carry_key";

/** The phone, as both browsers on it see it: no more than tells two phones on one network apart. */
export function deviceShape(): string {
  const os = /Android/i.test(navigator.userAgent) ? "android" : /iPhone|iPad|iPod/i.test(navigator.userAgent) ? "ios" : "other";
  const { width, height } = window.screen;
  return `${os} ${Math.round(Math.min(width, height))}x${Math.round(Math.max(width, height))}`;
}

/** Before anything reads the address: takes the key out of it, and keeps it for the first screen with an account. */
export function readCarryKey(): void {
  const url = new URL(window.location.href);
  const key = url.searchParams.get(PARAM);
  if (key === null) return;
  url.searchParams.delete(PARAM);
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  // Reopened inside Instagram: this is still the browser the key is for leaving.
  if (handoffPlatform()) return;
  try {
    sessionStorage.setItem(STASH, key);
  } catch {
    // Without storage there is no account to carry anything to either.
  }
}

export function hasCarryKey(): boolean {
  try {
    return sessionStorage.getItem(STASH) !== null;
  } catch {
    return false;
  }
}

/** The key this browser arrived with, once. */
export function takeCarryKey(): string | null {
  try {
    const key = sessionStorage.getItem(STASH);
    sessionStorage.removeItem(STASH);
    return key;
  } catch {
    return null;
  }
}

/** Puts the key in the address Instagram's menu would open; the router never sees it. */
export function showCarryKey(key: string | null): void {
  const url = new URL(window.location.href);
  if (url.searchParams.get(PARAM) === key) return;
  if (key) url.searchParams.set(PARAM, key);
  else url.searchParams.delete(PARAM);
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
}
