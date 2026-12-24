/**
 * What a 3D game's page layer talks to. The scene draws the objects; the page
 * owns the words, the taps, the focus and the screen reader. A view tells the
 * scene what happened, and pins its words to where the scene says things are.
 */
import { createContext, useContext, useLayoutEffect, useRef } from "react";
import type { AtticMark, AtticMarks, AtticWorld } from "@/attic/world.js";

export interface SceneSpec {
  /** Every picture: put the words on the things they belong to. */
  place?: (marks: AtticMarks) => void;
  /** Lowest point (px) of what must stay in sight above the answers. */
  low?: (marks: AtticMarks) => number | undefined;
  /** How far the scene sits up the screen; default: the middle of the room the answers leave. */
  lift?: () => number;
  /** With the phone's keyboard up: what the player is answering, so the camera moves in on it. */
  read?: (marks: AtticMarks) => AtticMark | undefined;
}

export interface AtticStage {
  readonly root: HTMLElement;
  world(): AtticWorld | null;
  tell(what: string, facts?: Record<string, unknown>): void;
  /** The page changed shape (new question): frame the scene again. */
  fit(): void;
  /** Runs `fn` later unless the game has been left. Returns the undo. */
  later(fn: () => void, ms: number): () => void;
  press(el: Element | null): void;
  touch(): void;
  wide(): boolean;
  calm(): boolean;
  use(spec: SceneSpec): () => void;
}

export const StageContext = createContext<{ current: AtticStage | null } | null>(null);

/** The stage, for something that only tells the scene what happens; `null` in the flat frame. */
export const useStageRef = () => useContext(StageContext);

/** The stage this view is played on. `spec` may be a new object every render. */
export function useStage(spec: SceneSpec): { current: AtticStage | null } {
  const ref = useContext(StageContext);
  if (!ref) throw new Error("useStage outside an attic frame");
  const latest = useRef(spec);
  latest.current = spec;
  useLayoutEffect(() => {
    // The frame around this view is laid out after it: hand the spec over once it exists.
    let undo: (() => void) | undefined;
    const id = requestAnimationFrame(() => {
      const has = (k: keyof SceneSpec) => latest.current[k] !== undefined;
      undo = ref.current?.use({
        place: has("place") ? (m) => latest.current.place?.(m) : undefined,
        low: has("low") ? (m) => latest.current.low?.(m) : undefined,
        lift: has("lift") ? () => latest.current.lift?.() ?? 0 : undefined,
        read: has("read") ? (m) => latest.current.read?.(m) : undefined,
      });
    });
    return () => {
      cancelAnimationFrame(id);
      undo?.();
    };
  }, [ref]);
  return ref;
}

/** Moves an element to page px without touching layout, and only when it moved. */
const placed = new WeakMap<HTMLElement, string>();
export function moveTo(el: HTMLElement, x: number, y: number) {
  const v = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
  if (placed.get(el) === v && el.style.transform === v) return;
  placed.set(el, v);
  el.style.transform = v;
}

/** A solid element that is carried by the scene: the 3D body follows in the same picture. */
export function carry(el: HTMLElement & { __x?: number; __y?: number }, x: number, y: number) {
  el.__x = x;
  el.__y = y;
  moveTo(el, x, y);
}

/** Words as large as their box allows. The box is measured, so it holds for any language. */
export function fitText(el: HTMLElement, max: number, min: number) {
  let s = max;
  el.style.fontSize = `${s}px`;
  while (s > min && (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1)) {
    s -= 1;
    el.style.fontSize = `${s}px`;
  }
}

const luma = (h: string) => {
  const n = parseInt(h.slice(1), 16);
  return (0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255)) / 255;
};
/** Readable words on a painted thing. */
export const inkOn = (hex: string): "dark" | "light" => (luma(hex) > 0.42 ? "dark" : "light");
export const isPale = (hex: string) => luma(hex) > 0.8;
