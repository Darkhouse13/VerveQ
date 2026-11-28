// STOP ON HIM — synthesized loop bed (never paid music): 120 BPM groove that is
// exactly 4 bars in 8.0s, a tick on every hop, a ding on each target hop.
// Tails fold back onto the head so the loop wraps clean.
//   node lab/stophim-audio.mjs → public/promo/lab-stophim.wav
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Mixer, SR, bass, clap, ding, encodeWav, hat, kick, tick } from "../promo/audio-lib.mjs";
const dir = path.dirname(fileURLToPath(import.meta.url));
const F = JSON.parse(readFileSync(path.join(dir, "..", "src", "lab", "stophim", "facts.json"), "utf8"));
const TOTAL = F.total, BEAT = 15;
const mix = new Mixer("lab-stophim", TOTAL, 30, 1.2);
for (let f = 0; f < TOTAL; f += BEAT) {
  const b = (f / BEAT) % 4;
  mix.add(kick(), f, b === 0 ? 0.8 : 0.65);
  if (b === 1 || b === 3) mix.add(clap(), f, 0.4);
  mix.add(hat(true), f + BEAT / 2, 0.15);
  mix.add(bass([55, 55, 43.65, 49][Math.floor(f / 60) % 4], 0.3), f, 0.45);
}
F.path.forEach((c, h) => mix.add(F.cells[c] === F.target ? ding() : tick(), h * F.hop, F.cells[c] === F.target ? 0.6 : 0.3));
const L = Math.round((TOTAL / 30) * SR);
for (let j = L; j < mix.buf.length; j++) mix.buf[j - L] += mix.buf[j];
mix.buf = mix.buf.slice(0, L);
mkdirSync(path.join(dir, "..", "public", "promo"), { recursive: true });
const out = path.join(dir, "..", "public", "promo", "lab-stophim.wav");
writeFileSync(out, encodeWav(mix.finalize(0.85, 1.15)));
console.log(`  → ${out}`);
