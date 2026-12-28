/**
 * What a 3D game's page layer talks to. The scene draws the objects; the page
 * owns the words, the taps, the focus and the screen reader. A view tells the
 * scene what happened, and pins its words to where the scene says things are.
 */
import { createContext, useContext, useLayoutEffect, useRef } from "react";
import type { AtticMarks, AtticWorld } from "@/attic/world.js";
import type { Shown } from "./framing";

export { around } from "./framing";

export interface SceneSpec {
  /** Every picture: put the words on the things they belong to. */
  place?: (marks: AtticMarks) => void;
  /** What must be in sight. The camera fits it to the room the page leaves, on any screen. */
  show?: (marks: AtticMarks) => Shown | undefined;
  /** For a scene behind a sheet: how far it sits up the screen. */
  lift?: () => number;
}

export interface AtticStage {
  readonly root: HTMLElement;
  world(): AtticWorld | null;
  tell(what: string, facts?: Record<string, unknown>): void;
  /** The room the page leaves for the scene, in px. */
  room(): { w: number; h: number };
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
        show: has("show") ? (m) => latest.current.show?.(m) : undefined,
        lift: has("lift") ? () => latest.current.lift?.() ?? 0 : undefined,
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
  while (s > min && (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1 || crowds(el))) {
    s -= 1;
    el.style.fontSize = `${s}px`;
  }
}

/** Where a long name may break, when it cannot be written small enough to stay whole. */
const BREAKS = ["Mönchen|gladbach", "Middles|brough", "Bourne|mouth", "Interna|cional", "Galata|saray", "Corin|thians", "Nether|lands", "South|ampton"];
export const breakable = (text: string) => BREAKS.reduce((all, w) => all.replace(w.replace("|", ""), w.replace("|", "\u00ad")), text);

/** fitText for a narrow plate: whole words down to a size that reads well, then broken ones, larger. */
export function fitPlate(el: HTMLElement, max: number, good: number, min: number) {
  el.style.hyphens = "none";
  fitText(el, max, good);
  if (el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1) return;
  el.style.hyphens = "manual";
  fitText(el, max, min);
}

/** Centred words run into a card's own margin before they count as too much. */
function crowds(el: HTMLElement) {
  const words = el.classList.contains("at-card") ? el.firstElementChild : null;
  if (!(words instanceof HTMLElement)) return false;
  const { paddingTop, paddingBottom, paddingLeft, paddingRight } = getComputedStyle(el);
  return (
    words.offsetHeight > el.clientHeight - parseFloat(paddingTop) - parseFloat(paddingBottom) + 1 ||
    words.offsetWidth > el.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight) + 1
  );
}

const luma = (h: string) => {
  const n = parseInt(h.slice(1), 16);
  return (0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255)) / 255;
};
/** Readable words on a painted thing. */
export const inkOn = (hex: string): "dark" | "light" => (luma(hex) > 0.42 ? "dark" : "light");
export const isPale = (hex: string) => luma(hex) > 0.8;

/** Keeps a score or a season ("2-1", "2023/24") on one line. */
export const whole = (text: string) => text.replace(/(\d)([-–/])(?=\d)/g, "$1\u2060$2\u2060");
