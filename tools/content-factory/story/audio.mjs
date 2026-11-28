// STORY lane sound bed — synthesized, seeded (Mixer name = seed), timed off
// src/story/grid.json. The bed sits UNDER a voice, so it is sparse: a low
// pulse, a cut on every chapter, a counter blip when the scoreboard moves,
// a buzz for the Juventus strike, a riser into the payoff and the lane's
// stinger on the closer. Music is never baked — a trending sound can go on
// top in-app.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Mixer, blip, buzz, crash, ding, encodeWav, impact, kick, pluck, riser, stinger, sub, whoosh } from "../promo/audio-lib.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const GRID = JSON.parse(readFileSync(path.join(dir, "..", "src", "story", "grid.json"), "utf8"));
const FACTS = JSON.parse(readFileSync(path.join(dir, "..", "src", "story", "zlatan", "facts.json"), "utf8"));
const OUT = path.join(dir, "..", "public", "promo");
const FPS = GRID.fps;

const write = (name, mix) => {
  mkdirSync(OUT, { recursive: true });
  const out = path.join(OUT, `${name}.wav`);
  writeFileSync(out, encodeWav(mix.finalize()));
  console.log(`  → ${out}`);
};

export const ensureStoryZlatanAudio = (force = false) => {
  const name = "story-zlatan";
  if (!force && existsSync(path.join(OUT, `${name}.wav`))) return;
  const G = GRID.zlatan;
  const N = FACTS.chapters.length;
  const PAY = N * G.chapter;
  const CLOSER = PAY + G.payoff;
  const TOTAL = CLOSER + G.closer;
  const mix = new Mixer(name, TOTAL, FPS);

  // the low pulse — one soft sub every two seconds under the whole story,
  // rising a semitone per act so the piece leans forward
  for (let f = 0; f < PAY; f += 60) {
    const act = Math.floor(f / (G.chapter * 4));
    mix.add(sub(41 * Math.pow(2, act / 12), 0.7), f, 0.34);
  }

  FACTS.chapters.forEach((c, i) => {
    const S = i * G.chapter;
    if (i > 0) {
      mix.add(whoosh(0.3), S, 0.4);
      mix.add(kick(), S + G.cardAt, 0.7);
    }
    mix.add(impact(), S + G.headAt, 0.55);
    mix.add(pluck(196, 0.18), S + G.chipAt, 0.22);
    // the scoreboard: one blip per title added, a buzz when titles are struck
    for (let t = 0; t < c.titles; t++) mix.add(blip(660 + t * 60, 0.07), S + G.counterAt + t * 6, 0.3);
    if (c.revoked > 0) {
      for (let t = 0; t < c.revoked; t++) mix.add(blip(660 + t * 60, 0.07), S + G.counterAt + t * 6, 0.3);
      mix.add(buzz(0.45), S + G.strikeAt, 0.5);
      mix.add(kick(), S + G.strikeAt, 0.5);
    }
    if (c.key === "galaxy") mix.add(ding(), S + G.headAt + 4, 0.35);
  });

  // into the payoff
  mix.add(riser(1.6), PAY - 48, 0.5);
  mix.add(impact(), PAY, 1);
  mix.add(sub(41, 1.2), PAY, 0.6);
  mix.add(crash(), PAY, 0.28);
  const q = G.payoffCues[1]?.at ?? 105;
  mix.add(kick(), PAY + q, 0.8);
  mix.add(buzz(0.3), PAY + q + 2, 0.3);

  // closer — the lane stinger
  mix.add(crash(), CLOSER, 0.45);
  mix.add(kick(), CLOSER, 1);
  mix.add(stinger(196, 1.4), CLOSER + 4, 0.75);
  mix.add(sub(49, 1.1), CLOSER + 14, 0.6);
  mix.add(ding(), CLOSER + 30, 0.5);
  for (let f = CLOSER + 50; f < TOTAL; f += 15) mix.add(blip(740, 0.06), f, 0.15);
  write(name, mix);
};

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  ensureStoryZlatanAudio(process.argv.includes("--force"));
}
