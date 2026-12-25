/**
 * For a player on a keyboard: an answer pressed goes dead for a moment and the
 * page forgets where they were. When the keys are live again, the first one
 * has the focus. A tap or a click leaves everything alone.
 */
import { useCallback, useEffect, useRef, type MouseEvent, type RefObject } from "react";

export function useKeepPlace(box: RefObject<HTMLElement>, disabled: boolean) {
  const byKey = useRef(false);
  useEffect(() => {
    if (disabled || !byKey.current || document.activeElement !== document.body) return;
    box.current?.querySelector<HTMLButtonElement>("button:not([disabled])")?.focus();
  });
  // A click made by Enter or Space counts no presses of a button.
  return useCallback((e: MouseEvent) => {
    byKey.current = e.detail === 0;
  }, []);
}
