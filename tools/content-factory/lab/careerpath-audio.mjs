// CAREER PATH sound bed — synthesized (promo/audio-lib.mjs), timed off the
// grid stored in src/lab/careerpath/facts.json. A pluck per career row
// climbing the scale, a half-second clock, riser into the hard rounds, one
// impact + sub as the name lands. No generated/paid music, no external audio.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Mixer, blip, crash, ding, encodeWav, impact, kick, pluck, riser, stinger, sub, tick, whoosh } from "../promo/audio-lib.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const FPS = JSON.parse(readFileSync(path.join(dir, "..", "src", "lab", "grid.json"), "utf8")).fps;

export const ensureCareerPathAudio = (force = false) => {
  const F = JSON.parse(readFileSync(path.join(dir, "..", "src", "lab", "careerpath", "facts.json"), "utf8"));
  const out = path.join(dir, "..", "public", "promo", "lab-careerpath.wav");
  if (existsSync(out) && !force) return;
  const G = F.grid;
  const N = F.rounds.length;
  const TOTAL = N * G.round + G.closer;
  const mix = new Mixer(`lab-careerpath-${F.edition}`, TOTAL, FPS);
  const NOTES = [392, 440, 493.88, 523.25, 587.33, 659.25, 698.46, 783.99, 880];
  F.rounds.forEach((r, i) => {
    const S = i * G.round;
    mix.add(kick(), S, 0.9);
    mix.add(whoosh(0.32), S, 0.5);
    r.rows.forEach((_, k) => mix.add(pluck(NOTES[k % NOTES.length], 0.08), S + G.rowStart + k * G.rowStep, 0.16));
    for (let f = S + G.rowStart + r.rows.length * G.rowStep; f < S + G.timerTo; f += 15) mix.add(tick(), f, f >= S + G.timerTo - 30 ? 0.55 : 0.32);
    if (r.tier === "HARD" || r.tier === "IMPOSSIBLE") mix.add(riser(0.8), S + G.timerTo - 24, 0.4);
    mix.add(impact(), S + G.revealAt, 0.9);
    mix.add(sub(55, 0.6), S + G.revealAt, 0.45);
    mix.add(ding(), S + G.revealAt + 14, 0.5);
    if (r.n === N) mix.add(crash(), S + G.revealAt, 0.4);
  });
  const C = N * G.round;
  mix.add(crash(), C, 0.45);
  mix.add(kick(), C, 1);
  mix.add(stinger(220, 1.4), C + 4, 0.75);
  mix.add(sub(55, 1.1), C + 14, 0.6);
  mix.add(ding(), C + 30, 0.5);
  for (let f = C + 50; f < TOTAL; f += 15) mix.add(blip(740, 0.06), f, 0.15);
  mkdirSync(path.dirname(out), { recursive: true });
  writeFileSync(out, encodeWav(mix.finalize()));
  console.log(`  → ${out}`);
};
