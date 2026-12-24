import type { AtticCue } from "./world.js";
/** Turns sound on or off. The first `true` must come from a tap (it creates the AudioContext). */
export function sound(on: boolean): Promise<void>;
export function play(name: string, gain?: number, rate?: number): void;
export function cues(list: AtticCue[], from?: number): void;
export function bed(list: Record<string, number>): void;
export function hush(): void;
