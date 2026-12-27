import { useEffect } from "react";
import { prefetchGame } from "@/lib/prefetchGame";

/**
 * The game this screen offers next is on its way before the tap. After a
 * moment, so an offer that changes while today's games load, or a swipe past
 * three of them, fetches one and not all.
 */
export function usePrefetchGame(to: string | null): void {
  useEffect(() => {
    if (!to) return;
    const id = window.setTimeout(() => prefetchGame(to), 400);
    return () => window.clearTimeout(id);
  }, [to]);
}
