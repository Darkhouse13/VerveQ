/**
 * The one on-screen keyboard of every game: the same solid keys, in the same
 * place, whatever is being typed. In the attic the scene draws the keys
 * (data-pad); anywhere else keys.css paints them the same colours.
 *
 * A key acts the moment it is touched, not when the finger leaves it.
 */
import { useEffect, useRef, type SyntheticEvent } from "react";
import { Delete, Space } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { layoutFor } from "./layouts";
import "./keys.css";

const HOLD_MS = 420;
const REPEAT_MS = 70;

export interface KeysProps {
  onLetter: (letter: string) => void;
  onDelete: () => void;
  /** Names of more than one word. */
  onSpace?: () => void;
  disabled?: boolean;
  /** Prefix of the test ids: `<testId>-keyboard`, `<testId>-key-A`, `<testId>-backspace`. */
  testId: string;
  /** Shows a key going down when a real keyboard typed its letter. */
  onPress?: (key: Element | null) => void;
  className?: string;
}

export function Keys({ onLetter, onDelete, onSpace, disabled = false, testId, onPress, className }: KeysProps) {
  const { t, i18n } = useTranslation("play");
  const box = useRef<HTMLDivElement>(null);
  const hold = useRef(0);
  const act = (k: string) => {
    if (k === "<") onDelete();
    else if (k === " ") onSpace?.();
    else onLetter(k);
  };
  const latest = useRef(act);
  latest.current = act;
  const release = () => window.clearTimeout(hold.current);
  useEffect(() => release, []);
  useEffect(() => {
    if (disabled) release();
  }, [disabled]);
  // A tablet with a real keyboard: its letter goes to the line, which takes the focus just before.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key.length !== 1 || e.key === " " || e.metaKey || e.ctrlKey || e.altKey) return;
      const at = document.activeElement;
      if (at?.closest("input, textarea, select")) return;
      const over = at?.closest("[role=dialog], [role=alertdialog], dialog");
      if (over && !over.contains(box.current)) return;
      // Only a line that keeps the phone's own keyboard down.
      document.querySelector<HTMLInputElement>('input[inputmode="none"]:not(:disabled)')?.focus({ preventScroll: true });
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, []);
  // A real keyboard presses the same solid keys.
  useEffect(() => {
    if (!onPress) return;
    const down = (e: KeyboardEvent) => {
      if (/^[a-zñ]$/i.test(e.key) && !e.metaKey && !e.ctrlKey) onPress(box.current?.querySelector(`[data-k="${e.key.toUpperCase()}"]`) ?? null);
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [onPress]);
  const keyOf = (e: SyntheticEvent) => (e.target as Element).closest<HTMLButtonElement>("button[data-k]:not([disabled])")?.dataset.k;
  const rows = layoutFor(i18n.resolvedLanguage ?? i18n.language, onSpace !== undefined);
  return (
    <div
      ref={box}
      className={cn("at-keysbox kb", className)}
      data-testid={`${testId}-keyboard`}
      onPointerDown={(e) => {
        const k = keyOf(e);
        if (!k) return;
        // The line keeps the focus it has: no phone keyboard may come or go.
        e.preventDefault();
        act(k);
        release();
        if (k !== "<") return;
        const again = () => {
          latest.current("<");
          hold.current = window.setTimeout(again, REPEAT_MS);
        };
        hold.current = window.setTimeout(again, HOLD_MS);
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onPointerLeave={release}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => {
        // Pressed without a pointer: a screen reader, a switch, the Enter key.
        const k = keyOf(e);
        if (k && e.detail === 0) act(k);
      }}
    >
      {rows.map((row, i) => (
        <div key={row} className="at-kr">
          {i === 2 && onSpace && (
            <button type="button" className="at-key at-del" data-k=" " data-pad="key" data-c="tan" disabled={disabled} aria-label={t("keyboard.space")} data-testid={`${testId}-space`}>
              <Space aria-hidden="true" />
            </button>
          )}
          {[...row].map((k) => (
            <button key={k} type="button" className="at-key" data-k={k} data-pad="key" data-c="paper" disabled={disabled} data-testid={`${testId}-key-${k}`}>
              {k}
            </button>
          ))}
          {i === 2 && (
            <button type="button" className="at-key at-del" data-k="<" data-pad="key" data-c="tan" disabled={disabled} aria-label={t("missingLetters.backspace")} data-testid={`${testId}-backspace`}>
              <Delete aria-hidden="true" />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
