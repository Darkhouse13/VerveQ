// Acting: Lasseter, "Principles of Traditional Animation Applied to 3D Computer Animation" (SIGGRAPH '87), as
// functions of time. Ported from Terralore's cut-out theatre kit (reel-lab src/map/acting.tsx, 2026-10-10) for the
// RIDDLE lane, where props and the ball are the actors. No faces: like Luxo Jr., personality from movement alone.
//
// Principle → tool
//   squash & stretch      stretchAlong(), hop().sy: volume-preserving (sx·sy = 1) along the path of action
//   timing                MASS presets: the same action reads light or heavy by spacing alone
//   anticipation          act(): a pull-back before every move, longer for heavy actors
//   staging               one idea at a time: the camera and the dim() of everything not acting
//   follow-through/overlap act() overshoot + settle; lag(): loose parts run the same motion late
//   slow in & out         every phase eased; nothing moves linearly
//   arcs                  arcPt(): paths of action are curves, never straight lines
//   exaggeration          hit(): the essence pushed (a reveal is a slam, not a fade)
//   secondary action      lag() on chips/shadows, kept subordinate (smaller amplitude, later)
//   appeal                MASS variety + no twins (paired parts get different delays)
import { Easing, interpolate } from "remotion";

export const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const EIO = Easing.bezier(0.45, 0, 0.55, 1); // slow out of one pose, slow into the next
export const SNAP = Easing.bezier(0.2, 0, 0, 1); // the action proper: leaves fast, slows into the pose

export type Mass = { antic: number; a: number; dur: number; over: number; freq: number; decay: number };
export const MASS = {
  light: { antic: 0.16, a: 0.14, dur: 0.32, over: 0.16, freq: 3.2, decay: 6 },
  medium: { antic: 0.26, a: 0.1, dur: 0.5, over: 0.08, freq: 2.2, decay: 5 },
  heavy: { antic: 0.5, a: 0.07, dur: 0.85, over: 0.04, freq: 1.2, decay: 2.6 },
} satisfies Record<string, Mass>;

/** Damped oscillation after `at`: the follow-through wobble. */
export const settle = (t: number, at: number, amp: number, freq = 3, decay = 5) =>
  t < at ? 0 : amp * Math.exp(-decay * (t - at)) * Math.sin(2 * Math.PI * freq * (t - at));

/** One action: anticipation (before `at`) → action → overshoot → settle on 1. Put `at` on the spoken word. */
export function act(t: number, at: number, m: Mass = MASS.medium): number {
  if (t < at - m.antic) return 0;
  if (t < at) return -m.a * EIO((t - (at - m.antic)) / m.antic);
  if (t < at + m.dur) return lerp(-m.a, 1 + m.over, SNAP((t - at) / m.dur));
  const u = t - (at + m.dur);
  return 1 + m.over * Math.exp(-m.decay * u) * Math.cos(2 * Math.PI * m.freq * u * 0.5);
}

/** Into a pose at `a`, back out at `b` (pose-to-pose). */
export const hold = (t: number, a: number, b: number, mIn: Mass = MASS.light, mOut: Mass = MASS.medium) => act(t, a, mIn) - act(t, b, mOut);

/** Speed of act() per second, for stretch. */
export const actV = (t: number, at: number, m: Mass = MASS.medium) => (act(t + 1 / 60, at, m) - act(t - 1 / 60, at, m)) * 30;

/** Volume-preserving squash/stretch from a speed: along ×(1+s), across ×1/(1+s). */
export function stretchAlong(speed: number, k = 0.06, max = 0.3) {
  const s = Math.min(max, Math.abs(speed) * k);
  return { along: 1 + s, across: 1 / (1 + s) };
}

/** The bouncing-ball test: crouch (squash) → launch (stretch) → parabola → land (squash) → settle. */
export function hop(t: number, at: number, h: number, m: Mass = MASS.light, airMul = 1.6): { lift: number; sy: number } {
  const crouch = m.antic,
    air = m.dur * airMul;
  if (t < at - crouch) return { lift: 0, sy: 1 };
  if (t < at) return { lift: 0, sy: 1 - 0.18 * EIO((t - (at - crouch)) / crouch) };
  if (t < at + air) {
    const u = (t - at) / air;
    const vy = 4 * h * (1 - 2 * u);
    return { lift: 4 * h * u * (1 - u), sy: 1 + Math.min(0.28, (Math.abs(vy) / (h * 4)) * 0.28) };
  }
  const u = t - (at + air);
  return { lift: 0, sy: 1 - 0.22 * Math.exp(-m.decay * u) * Math.cos(2 * Math.PI * m.freq * u * 0.5) };
}

/** A drop from height that bounces to rest: each bounce loses energy (restitution e), squash on every contact. */
export function drop(t: number, at: number, h: number, e = 0.45, g = 9.8 * 3): { lift: number; sy: number } {
  if (t < at) return { lift: h, sy: 1 };
  let u = t - at;
  let v = Math.sqrt(2 * g * h);
  let fall = v / g; // first fall time
  if (u < fall) {
    const lift = h - 0.5 * g * u * u;
    const vy = g * u;
    return { lift, sy: 1 + Math.min(0.22, vy / (v * 4)) };
  }
  u -= fall;
  v *= e;
  let impact = v; // squash at each contact
  for (let i = 0; i < 6; i++) {
    const air = (2 * v) / g;
    const squashT = 0.05;
    if (u < squashT) return { lift: 0, sy: 1 - Math.min(0.32, 0.32 * (impact / Math.sqrt(2 * g * h)) * 1.6) * Math.sin((Math.PI * u) / squashT) };
    u -= squashT;
    if (u < air) {
      const vy = v - g * u;
      return { lift: v * u - 0.5 * g * u * u, sy: 1 + Math.min(0.18, Math.abs(vy) / (Math.sqrt(2 * g * h) * 4)) };
    }
    u -= air;
    v *= e;
    impact = v;
    if (v < 0.4) break;
  }
  return { lift: 0, sy: 1 - settle(u + 0.2, 0.2, 0.03, 3, 6) };
}

/** A recoil from a blow: snaps away in ONE inbetween, then drifts back with a wobble. */
export function hit(t: number, at: number, amp: number, m: Mass = MASS.light): number {
  if (t < at) return 0;
  const u = t - at;
  if (u < 0.07) return amp * (u / 0.07);
  return amp * Math.exp(-m.decay * 0.6 * (u - 0.07)) * Math.cos(2 * Math.PI * m.freq * 0.4 * (u - 0.07));
}

export const lag = <T>(f: (t: number) => T, t: number, delay: number) => f(t - delay);

export type P3 = [number, number, number];
/** A point on an arc from a to b, bulging `bend`×distance upward (+y) — paths of action are curves. */
export function arc3(a: P3, b: P3, k: number, bend = 0.3): P3 {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const c: P3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + d * bend, (a[2] + b[2]) / 2];
  const u = k;
  return [0, 1, 2].map((i) => (1 - u) ** 2 * a[i] + 2 * (1 - u) * u * c[i] + u * u * b[i]) as P3;
}

/** Breathing idle: a living actor never freezes (tiny, slow, phase-shifted per actor). */
export const breathe = (t: number, phase = 0, amp = 0.012, period = 3.2) => 1 + amp * Math.sin((2 * Math.PI * t) / period + phase);

/** 0→1 over [a, a+d] with slow in and out. */
export const ease = (t: number, a: number, d = 0.4) => interpolate(t, [a, a + d], [0, 1], { ...clamp, easing: EIO });
