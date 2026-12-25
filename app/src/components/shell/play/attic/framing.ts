/**
 * Fits what must be seen to the room a page leaves for it, on any screen.
 * The camera never moves for this: the picture is only made larger or smaller
 * around its middle, and shifted up or down.
 */
import type { AtticMark } from "@/attic/world.js";

export interface Shown {
  box: AtticMark;
  /** Also nice to see, if there is room above it (the cat). */
  above?: AtticMark;
  /** Page px kept free under it, for the words that hang there. */
  under?: number;
}

export interface Room {
  top: number;
  bottom: number;
  width: number;
}

/** How far the camera may go in or back to fit what is shown. */
const MIN_SIZE = 0.45;
const MAX_SIZE = 1.7;
/** What is shown may shrink this much to bring the rest in sight too. */
const GIVE = 0.84;

/** One box around several. */
export function around(...marks: Array<AtticMark | undefined>): AtticMark | undefined {
  const m = marks.filter((x): x is AtticMark => x !== undefined);
  if (!m.length) return undefined;
  const l = Math.min(...m.map((x) => x.x - x.w / 2));
  const r = Math.max(...m.map((x) => x.x + x.w / 2));
  const t = Math.min(...m.map((x) => x.y - x.h / 2));
  const b = Math.max(...m.map((x) => x.y + x.h / 2));
  return { x: (l + r) / 2, y: (t + b) / 2, w: r - l, h: b - t };
}

/**
 * `shown`: where things are with the picture at its plain size and place.
 * `height`: the whole picture's. Returns what the engine's lift() and close() take.
 */
export function frameTo(shown: Shown, room: Room, height: number, limits: { min?: number; max?: number } = {}) {
  const { box, above } = shown;
  const min = limits.min ?? MIN_SIZE;
  const bottom = room.bottom - (shown.under ?? 0);
  const space = Math.max(1, bottom - room.top);
  const full = Math.min(limits.max ?? MAX_SIZE, room.width / box.w, space / box.h);
  const tall = above ? box.y + box.h / 2 - (above.y - above.h / 2) : 0;
  const size = Math.max(min, tall ? Math.min(full, Math.max(full * GIVE, space / tall)) : full);
  const at = (y: number) => height / 2 + (y - height / 2) * size;
  const foot = at(box.y + box.h / 2);
  const head = at(above ? above.y - above.h / 2 : box.y - box.h / 2);
  // Everything fits: in the middle. If not, what matters stands at the bottom and the rest is cut at the top.
  const free = Math.max(0, space - (foot - head));
  const lift = (foot - bottom + free / 2) / height;
  // The engine steps back as it lifts; `near` undoes that and sets the size.
  return { size, lift, near: (1 - 1.35 * Math.max(0, lift)) / size };
}
