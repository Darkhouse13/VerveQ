/**
 * An answer has been on its way for a while: say so, or the game looks frozen.
 * The database client knows how long its oldest request has waited, so one watch
 * here serves every game.
 */
import { useSyncExternalStore } from "react";
import type { ConvexReactClient } from "convex/react";

/** A reply slower than this gets a line. */
export const SLOW_MS = 2500;

type Client = Pick<ConvexReactClient, "connectionState" | "subscribeToConnectionState">;
export type LinkState = ReturnType<Client["connectionState"]>;
let client: Client | null = null;

/** Called once, by the app, with its own client. */
export function setLink(c: Client | null) {
  client = c;
}

let slow = false;
let timer = 0;

function watch(changed: () => void): () => void {
  if (!client) return () => {};
  const say = (now: boolean) => {
    if (now === slow) return;
    slow = now;
    changed();
  };
  const look = (state: LinkState) => {
    window.clearTimeout(timer);
    const since = state.timeOfOldestInflightRequest;
    if (!since) return say(false);
    const left = SLOW_MS - (Date.now() - since.getTime());
    say(left <= 0);
    if (left > 0) timer = window.setTimeout(() => say(true), left);
  };
  look(client.connectionState());
  const stop = client.subscribeToConnectionState(look);
  return () => {
    stop();
    window.clearTimeout(timer);
    slow = false;
  };
}

/** True while an answer has been waiting for the server longer than SLOW_MS. */
export function useSlowLink(): boolean {
  return useSyncExternalStore(watch, () => slow, () => false);
}
