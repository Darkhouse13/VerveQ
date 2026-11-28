// SLATE lane sound beds — synthesized, seeded per reel (Mixer name = seed),
// timed off src/slate/grid.json so a re-time in the grid re-times the sound.
// No VO in this lane (no FAL key on this machine; the clock and the stings
// pace the piece, the pitch.quiz precedent). Music is never baked — a trending
// sound can go on top in-app on the organic post.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Mixer, blip, buzz, crash, ding, encodeWav, hat, impact, kick, pluck, riser, stinger, sub, tick, whoosh } from "../promo/audio-lib.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(dir, "..");
const GRID = JSON.parse(readFileSync(path.join(ROOT, "src", "slate", "grid.json"), "utf8"));
const GF = JSON.parse(readFileSync(path.join(ROOT, "src", "slate", "grid", "facts.json"), "utf8"));
const DB = JSON.parse(readFileSync(path.join(ROOT, "src", "slate", "derby", "facts.json"), "utf8"));
const PR = JSON.parse(readFileSync(path.join(ROOT, "src", "slate", "price", "facts.json"), "utf8"));
const OUT = path.join(ROOT, "public", "promo");
const FPS = GRID.fps;

const write = (name, mix) => {
  mkdirSync(OUT, { recursive: true });
  const out = path.join(OUT, `${name}.wav`);
  writeFileSync(out, encodeWav(mix.finalize()));
  console.log(`  → ${out}`);
};
const fresh = (name) => !existsSync(path.join(OUT, `${name}.wav`));
const force = process.argv.includes("--force");

// a clock that ticks every half second and doubles up in the last second
const clock = (mix, from, to, gainLo = 0.32, gainHi = 0.55) => {
  for (let f = from; f < to; f += 15) mix.add(tick(), f, f >= to - 30 ? gainHi : gainLo);
  for (let f = to - 30 + 7; f < to; f += 15) mix.add(tick(), f, gainHi * 0.8);
};
const closerBed = (mix, C, TOTAL, root = 196) => {
  mix.add(crash(), C, 0.45);
  mix.add(kick(), C, 1);
  mix.add(stinger(root, 1.4), C + 4, 0.75);
  mix.add(sub(49, 1.1), C + 14, 0.6);
  mix.add(ding(), C + 30, 0.5);
  for (let f = C + 50; f < TOTAL; f += 15) mix.add(blip(740, 0.06), f, 0.15);
};

export const ensureSlateGridAudio = () => {
  const name = "slate-grid";
  if (!force && !fresh(name)) return;
  const G = GRID.grid;
  const N = GF.picks.length;
  const TOTAL = N * G.cell + G.closer;
  const mix = new Mixer(name, TOTAL, FPS);
  mix.add(sub(49, 0.6), 0, 0.5);
  GF.picks.forEach((p, i) => {
    const S = i * G.cell;
    if (i > 0) {
      mix.add(whoosh(0.3), S, 0.45);
      mix.add(kick(), S + 1, 0.7);
    }
    mix.add(pluck(196 + i * 12, 0.22), S + 3, 0.3);
    clock(mix, S + (i === 0 ? 0 : 6), S + G.think);
    mix.add(riser(0.6), S + G.revealAt - 18, 0.4);
    mix.add(impact(), S + G.revealAt, p.tier === "RARE" ? 1 : 0.9);
    mix.add(p.tier === "RARE" ? crash() : ding(), S + G.revealAt + 3, p.tier === "RARE" ? 0.4 : 0.5);
    mix.add(blip(660 + p.points * 60, 0.08), S + G.revealAt + 14, 0.28);
    if (p.tier === "RARE") mix.add(sub(41, 0.9), S + G.revealAt, 0.55);
  });
  closerBed(mix, N * G.cell, TOTAL, 220);
  write(name, mix);
};

export const ensureSlateDerbyAudio = () => {
  const name = "slate-derby";
  if (!force && !fresh(name)) return;
  const G = GRID.derby;
  const NINE_END = G.nine;
  const A = NINE_END;
  const B = A + G.side;
  const CMP = B + G.side;
  const CLOSER = CMP + G.compare;
  const TOTAL = CLOSER + G.closer;
  const mix = new Mixer(name, TOTAL, FPS);
  // the nine: a low pulse every beat, the holes blipping
  mix.add(sub(49, 0.8), 0, 0.55);
  for (let f = 0; f < NINE_END; f += 30) mix.add(hat(), f, 0.22);
  for (let f = 20; f < NINE_END; f += 45) mix.add(blip(520, 0.06), f, 0.18);
  for (const S of [A, B]) {
    mix.add(whoosh(0.35), S, 0.55);
    mix.add(kick(), S + 1, 0.9);
    mix.add(sub(46, 0.7), S + 2, 0.5);
    for (let i = 0; i < 4; i++) {
      const at = S + G.landAt + i * G.landStep;
      mix.add(impact(), at, 0.85);
      mix.add(pluck(164 + i * 24, 0.2), at + 2, 0.3);
      mix.add(blip(700 + i * 40, 0.07), at + 10, 0.22);
    }
    mix.add(riser(0.9), S + G.stampAt - 27, 0.45);
    mix.add(impact(), S + G.stampAt, 1);
    mix.add(ding(), S + G.stampAt + 3, 0.5);
    mix.add(crash(), S + G.stampAt, 0.25);
    for (let f = S + G.stampAt + 30; f < S + G.side; f += 30) mix.add(hat(), f, 0.2);
  }
  // compare: the clock
  mix.add(whoosh(0.35), CMP, 0.5);
  mix.add(kick(), CMP + 1, 0.9);
  mix.add(impact(), CMP + 24, 0.6);
  clock(mix, CMP + 10, CMP + G.compare, 0.3, 0.55);
  closerBed(mix, CLOSER, TOTAL, 196);
  write(name, mix);
};

export const ensureSlatePriceAudio = () => {
  const name = "slate-price";
  if (!force && !fresh(name)) return;
  const G = GRID.price;
  const N = PR.rounds.length;
  const TOTAL = N * G.round + G.closer;
  const mix = new Mixer(name, TOTAL, FPS);
  mix.add(sub(49, 0.6), 0, 0.5);
  PR.rounds.forEach((r, i) => {
    const S = i * G.round;
    if (i > 0) {
      mix.add(whoosh(0.3), S, 0.45);
      mix.add(kick(), S + 1, 0.8);
    }
    mix.add(pluck(175 + i * 18, 0.2), S + 4, 0.28);
    clock(mix, S + (i === 0 ? 0 : G.callFrom), S + G.callTo);
    mix.add(riser(0.7), S + G.revealAt - 20, 0.42);
    mix.add(impact(), S + G.revealAt, 1);
    mix.add(sub(r.tag ? 41 : 46, r.tag ? 0.9 : 0.5), S + G.revealAt, r.tag ? 0.6 : 0.42);
    mix.add(r.tag ? buzz(0.35) : ding(), S + G.revealAt + 3, r.tag ? 0.42 : 0.48);
    if (r.tag) mix.add(crash(), S + G.revealAt + 8, 0.3);
    mix.add(blip(640, 0.07), S + G.revealAt + 16, 0.22);
  });
  closerBed(mix, N * G.round, TOTAL, 196);
  write(name, mix);
};

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  ensureSlateGridAudio();
  ensureSlateDerbyAudio();
  ensureSlatePriceAudio();
}
