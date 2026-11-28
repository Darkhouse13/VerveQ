// FIND HIM — sound bed, synthesized (never a paid music API): a light
// 120 BPM groove, a clock tick every second of the 10s search (double-time in
// the last 3s), a ding on each reveal. Frames match src/lab/findhim/FindHim.tsx.
//   node lab/findhim-audio.mjs → public/promo/lab-findhim.wav
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Mixer, bass, ding, encodeWav, hat, kick, tick, crash } from "../promo/audio-lib.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(dir, "..", "public", "promo");
const TOTAL = 450, SEARCH = 12, CLOCK = 300, REVEAL0 = 318, GAP = 26, BEAT = 15;

export const ensureFindHimAudio = () => {
  const mix = new Mixer("lab-findhim", TOTAL, 30, 1.0);
  for (let f = 0; f < TOTAL; f += BEAT) {
    const b = (f / BEAT) % 4;
    if (f < SEARCH + CLOCK) {
      mix.add(kick(), f, b === 0 ? 0.6 : 0.42);
      mix.add(hat(false), f + BEAT / 2, 0.14);
      if (b === 0) mix.add(bass([55, 49, 43.65, 49][Math.floor(f / 60) % 4], 0.3), f, 0.4);
    }
  }
  for (let f = SEARCH; f < SEARCH + CLOCK; f += 30) mix.add(tick(), f, 0.5);
  for (let f = SEARCH + CLOCK - 90; f < SEARCH + CLOCK; f += 15) mix.add(tick(), f + 15 / 2, 0.38);
  mix.add(crash(), SEARCH + CLOCK, 0.4);
  for (let k = 0; k < 3; k++) mix.add(ding(), REVEAL0 + k * GAP, 0.7);
  mkdirSync(OUT, { recursive: true });
  const out = path.join(OUT, "lab-findhim.wav");
  writeFileSync(out, encodeWav(mix.finalize(0.82, 1.1)));
  console.log(`  → ${out}`);
  return out;
};
if (import.meta.url === pathToFileURL(process.argv[1]).href) ensureFindHimAudio();
