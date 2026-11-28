// DID HE PLAY THERE? sound bed — synthesized and timed off src/lab/grid.json
// (didhe). The Letters/Who's Older palette: a half-second clock, a riser into
// the late cards, a ding on a YES and a buzz on a NO, a pluck on the receipt.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Mixer, blip, buzz, crash, ding, encodeWav, impact, kick, pluck, riser, stinger, sub, tick, whoosh } from "../promo/audio-lib.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));

export const ensureDidHeAudio = () => {
  const GRID = JSON.parse(readFileSync(path.join(dir, "..", "src", "lab", "grid.json"), "utf8"));
  const F = JSON.parse(readFileSync(path.join(dir, "..", "src", "lab", "didhe", "facts.json"), "utf8"));
  const out = path.join(dir, "..", "public", "promo", "lab-didhe.wav");
  const G = GRID.didhe;
  const N = F.rounds.length;
  const TOTAL = N * G.round + G.closer;
  const mix = new Mixer(`lab-didhe-${F.edition}`, TOTAL, GRID.fps);
  F.rounds.forEach((r, i) => {
    const S = i * G.round;
    mix.add(kick(), S, 0.9);
    mix.add(whoosh(0.32), S, 0.5);
    mix.add(impact(), S + 5, 0.45);
    for (let f = S + 6; f < S + G.timerTo; f += 15) mix.add(tick(), f, f >= S + G.timerTo - 30 ? 0.55 : 0.32);
    if (r.n >= 7) mix.add(riser(0.8), S + G.timerTo - 24, 0.35 + 0.05 * (r.n - 7));
    mix.add(impact(), S + G.revealAt, 0.9);
    mix.add(sub(55, 0.6), S + G.revealAt, 0.45);
    if (r.answer === "YES") mix.add(ding(), S + G.revealAt + 2, 0.6);
    else mix.add(buzz(0.3), S + G.revealAt + 2, 0.32);
    mix.add(pluck(r.answer === "YES" ? 659.25 : 392, 0.16), S + G.receiptAt, 0.3);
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
