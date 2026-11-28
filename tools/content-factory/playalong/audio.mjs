import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Mixer, blip, buzz, crash, ding, encodeWav, impact, kick, pluck, riser, sub, tick, whoosh } from "../promo/audio-lib.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const T = JSON.parse(readFileSync(path.join(root, "src", "playalong", "timing.json"), "utf8"));
const F = JSON.parse(readFileSync(path.join(root, "src", "playalong", "facts.json"), "utf8"));
const out = path.join(root, "public", "promo");
const fps = T.fps;

const emit = (name, mix) => {
  mkdirSync(out, { recursive: true });
  const file = path.join(out, `${name}.wav`);
  writeFileSync(file, encodeWav(mix.finalize()));
  console.log(`  → ${file}`);
};
const fresh = (name) => !existsSync(path.join(out, `${name}.wav`));
const clock = (mix, from, to, gain = 0.34) => {
  for (let f = from; f < to; f += 15) mix.add(tick(), f, f >= to - 30 ? gain * 1.55 : gain);
};

export const ensurePlayalongAudio = () => {
  if (fresh("playalong-survival")) {
    const g = T.survival;
    const total = F.survival.rounds.length * g.round + g.closer;
    const mix = new Mixer("playalong-survival", total, fps);
    F.survival.rounds.forEach((_, i) => {
      const s = i * g.round;
      mix.add(whoosh(0.25), s, 0.5);
      mix.add(kick(), s + 2, 0.8);
      mix.add(sub(50 + i * 2, 0.35), s + 2, 0.4);
      clock(mix, s + 10, s + g.revealAt);
      mix.add(impact(), s + g.revealAt, 0.95);
      mix.add(ding(), s + g.revealAt + 3, 0.45);
      mix.add(blip(520 + i * 40, 0.08), s + g.revealAt + 16, 0.28);
    });
    const c = F.survival.rounds.length * g.round;
    mix.add(crash(), c, 0.35); mix.add(kick(), c, 1); mix.add(riser(1.2), c + 4, 0.45); mix.add(ding(), c + 25, 0.45);
    emit("playalong-survival", mix);
  }

  if (fresh("playalong-higher-lower")) {
    const g = T.higherLower;
    const calls = F.higherLower.players.length - 1;
    const total = calls * g.round + g.closer;
    const mix = new Mixer("playalong-higher-lower", total, fps);
    for (let i = 0; i < calls; i++) {
      const s = i * g.round;
      mix.add(kick(), s, 0.8); mix.add(whoosh(0.28), s, 0.46); mix.add(pluck(175 + i * 18, 0.2), s + 5, 0.25);
      clock(mix, s + 12, s + g.revealAt);
      mix.add(impact(), s + g.revealAt, 1); mix.add(sub(46, 0.55), s + g.revealAt, 0.48); mix.add(ding(), s + g.revealAt + 4, 0.46);
    }
    const c = calls * g.round;
    mix.add(crash(), c, 0.4); mix.add(kick(), c, 1); mix.add(riser(1.1), c + 3, 0.45); mix.add(ding(), c + 24, 0.48);
    emit("playalong-higher-lower", mix);
  }

  if (fresh("playalong-grid-cell")) {
    const g = T.grid;
    const total = g.challenge + g.hold;
    const mix = new Mixer("playalong-grid-cell", total, fps);
    mix.add(kick(), 0, 0.85); mix.add(whoosh(0.3), 0, 0.55); mix.add(sub(49, 0.55), 2, 0.45);
    clock(mix, 15, g.answerAt, 0.37);
    mix.add(riser(0.75), g.answerAt - 23, 0.42); mix.add(buzz(0.35), g.answerAt, 0.35); mix.add(impact(), g.answerAt, 1); mix.add(crash(), g.answerAt, 0.28);
    for (let f = g.answerAt + 18; f < total; f += 20) mix.add(blip(650, 0.06), f, 0.18);
    emit("playalong-grid-cell", mix);
  }
};

if (import.meta.url === pathToFileURL(process.argv[1]).href) ensurePlayalongAudio();
