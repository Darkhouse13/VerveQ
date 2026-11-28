// Choreography times shared by the picture (Riddle.tsx) and the sound (riddle/audio.mjs), so every hit lands on
// its frame. Pure: no remotion import, so node can load it for the sound bed.
import type { Beat } from "./timeline";

export const G = 9.8 * 3; // the ball's gravity, world units/s² (a stylised, snappier fall)
export const HOOK_DROP = { at: -0.32, h: 2.9, e: 0.48 };
// the hook's object is already mid-fall on frame 0 and lands at 0.16s: the first thing anyone sees is it hitting the
// pitch, under the first spoken words (the hook law: motion and the story's strangest fact before a thumb can move)
export const HOOK_PROP_BEAT = { start: -0.5 } as Beat;

/** Contact times of a ball dropped from h at `at` with restitution e (until bounces are too small to hear). */
export const dropContacts = (at: number, h: number, e: number) => {
  const out: { t: number; v: number }[] = [];
  let v = Math.sqrt(2 * G * h);
  let t = at + v / G;
  out.push({ t, v: 1 });
  const v0 = v;
  for (let i = 0; i < 5; i++) {
    v *= e;
    if (v < 0.9) break;
    t += 0.05 + (2 * v) / G;
    out.push({ t, v: v / v0 });
  }
  return out;
};

export const clueTimes = (b: Beat) => ({
  look: b.start + 0.05, // the ball looks up: anticipation of what's coming
  drop: b.start + 0.32, // the prop falls
  land: b.start + 0.32 + 0.34,
  hopToward: b.voAt + 0.9, // curiosity: a small hop toward it
  points: b.start + 0.12,
});

export const lockTicks = (b: Beat) => [b.start + 0.35, b.start + 1.15, b.start + 1.95];
export const revealTimes = (b: Beat) => ({ launch: b.start + 0.12, apex: b.start + 0.62, land: b.start + 1.12, tiles: b.start + 0.5 });
