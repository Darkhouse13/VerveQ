// CF-FIVE sound design — fast, percussive, and deliberately music-light so a
// native trending track can sit above it in Instagram/TikTok. Every visual
// landing has a tactile hit; a quiet 120 BPM pulse prevents dead air.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  Mixer,
  blip,
  crash,
  ding,
  encodeWav,
  hat,
  impact,
  kick,
  pluck,
  riser,
  stinger,
  sub,
  whoosh,
} from "../promo/audio-lib.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const GRID = JSON.parse(readFileSync(path.join(dir, "..", "src", "weekend", "reels", "grid.json"), "utf8"));
const OUT = path.join(dir, "..", "public", "promo");
const FPS = GRID.fps;
const G = GRID.five;
const START = {};
let acc = 0;
for (const s of G.scenes) {
  START[s.key] = acc;
  acc += s.dur;
}
const TOTAL = acc;

export const ensureWkndFiveAudio = () => {
  const out = path.join(OUT, "wknd-five.wav");
  if (existsSync(out)) return;
  mkdirSync(OUT, { recursive: true });
  const mix = new Mixer("wknd-five", TOTAL, FPS);

  // Quiet half-second clock. This is sound design, not the distribution song.
  for (let f = 0; f < TOTAL; f += 15) {
    mix.add(hat(f % 30 === 15), f, f % 30 === 0 ? 0.25 : 0.14);
    if (f % 60 === 0) mix.add(pluck(f % 120 === 0 ? 196 : 246.94, 0.16), f, 0.19);
  }

  // Five names, then five player cards.
  mix.add(sub(49, 0.7), 0, 0.6);
  for (let i = 0; i < 5; i++) {
    const at = START.names + i * G.nameStep;
    mix.add(impact(), at, 0.8);
    mix.add(blip(520 + i * 90), at + 5, 0.35);
  }
  mix.add(whoosh(0.35), START.board, 0.55);
  for (let i = 0; i < 5; i++) {
    const at = START.board + 4 + i * G.starStep;
    mix.add(kick(), at, 0.85);
    mix.add(ding(), at + 2, 0.34);
  }
  mix.add(sub(55, 0.8), START.board + 58, 0.5);

  // Arithmetic escalates in three unmistakable beats.
  mix.add(crash(), START.squeeze, 0.34);
  for (const at of [3, 23, 43]) {
    mix.add(impact(), START.squeeze + at, 0.9);
    mix.add(sub(at === 43 ? 43.65 : 55, 0.55), START.squeeze + at, 0.45);
  }
  mix.add(riser(0.7), START.squeeze + 38, 0.45);

  // Eight cheap slots sprint in; exact-budget stamp lands after them.
  mix.add(whoosh(0.28), START.zero, 0.5);
  for (let i = 0; i < 8; i++) {
    const at = START.zero + 2 + i * G.fillStep;
    mix.add(kick(), at, 0.62);
    mix.add(blip(360 + i * 55), at + 2, 0.3);
  }
  mix.add(impact(), START.zero + 44, 1);
  mix.add(crash(), START.zero + 44, 0.38);
  mix.add(ding(), START.zero + 47, 0.58);

  // Three rules, then the conversion card.
  for (let i = 0; i < 3; i++) mix.add(impact(), START.rules + 5 + i * 11, 0.78);
  mix.add(riser(0.9), START.rules + 38, 0.5);
  mix.add(crash(), START.cta, 0.45);
  mix.add(kick(), START.cta, 1);
  mix.add(stinger(196, 1.35), START.cta + 5, 0.75);
  mix.add(sub(49, 1.1), START.cta + 15, 0.62);
  mix.add(ding(), START.cta + 28, 0.55);
  for (let f = START.cta + 45; f < TOTAL; f += 15) mix.add(blip(740, 0.06), f, 0.16);

  writeFileSync(out, encodeWav(mix.finalize()));
  console.log(`  → ${out}`);
};

if (import.meta.url === pathToFileURL(process.argv[1]).href) ensureWkndFiveAudio();
