// RIDDLE lane sound: the music bed is from the BANK (public/promo/riddle/bed.mp3, bought once 2026-10-10 — never generate music again, owner ruling), rule: reuse or synthesize
// ducked smoothly under the voice, plus synthesized hits placed on the same choreography times the picture uses
// (src/riddle/events.ts): the hook ball's bounces, each prop's fall and landing, the points ticking down, the three
// lock-in ticks, the reveal. Written as one stereo WAV per edition: public/promo/riddle/mix-<slug>.wav.
//
//   node riddle/audio.mjs [slug…]
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Mixer, SR, blip, crash, ding, impact, kick, pluck, riser, stinger, sub, tick, whoosh } from "../promo/audio-lib.mjs";
import { buildTimeline } from "../src/riddle/timeline.ts";
import { clueTimes, HOOK_PROP_BEAT, lockTicks, revealTimes } from "../src/riddle/events.ts";
import { EDITIONS } from "./editions.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const PUB = path.join(dir, "..", "public", "promo", "riddle");
const FPS = 30;

const decodeBed = () => {
  const raw = execFileSync("ffmpeg", ["-v", "error", "-i", path.join(PUB, "bed.mp3"), "-f", "f32le", "-ac", "2", "-ar", String(SR), "-"], { maxBuffer: 1 << 30 });
  return new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
};

const wavStereo = (L, R) => {
  const n = L.length;
  const b = Buffer.alloc(44 + n * 4);
  b.write("RIFF", 0);
  b.writeUInt32LE(36 + n * 4, 4);
  b.write("WAVE", 8);
  b.write("fmt ", 12);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(2, 22);
  b.writeUInt32LE(SR, 24);
  b.writeUInt32LE(SR * 4, 28);
  b.writeUInt16LE(4, 32);
  b.writeUInt16LE(16, 34);
  b.write("data", 36);
  b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    b.writeInt16LE((Math.max(-1, Math.min(1, L[i])) * 32767) | 0, 44 + i * 4);
    b.writeInt16LE((Math.max(-1, Math.min(1, R[i])) * 32767) | 0, 46 + i * 4);
  }
  return b;
};

const want = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const bed = decodeBed();
for (const e of EDITIONS.filter((x) => !want.length || want.includes(x.slug))) {
  const vo = JSON.parse(readFileSync(path.join(dir, "..", "src", "riddle", "editions", e.slug, "vo.json"), "utf8"));
  const { beats, total } = buildTimeline(vo.lines);
  const F = (s) => s * FPS;
  const mix = new Mixer(e.slug, F(total), FPS, 0.5);

  // hook: the object slams onto the pitch at 0.16s, a low swell under the line, the emphasis words tick, the title slams
  const hc = clueTimes(HOOK_PROP_BEAT);
  mix.add(impact(), F(Math.max(0, hc.land)), 0.85);
  mix.add(kick(), F(Math.max(0, hc.land)), 0.7);
  mix.add(sub(49, 1.8), F(0.05), 0.32);
  const hook = beats[0];
  const hw = hook.line.words;
  for (const w of hw) if (e.hook.em.includes(w.word.toUpperCase().replace(/[^A-Z0-9-]/g, ""))) mix.add(blip(990, 0.04), F(hook.voAt + w.t0), 0.12);
  const who = hw.find((w) => /^who$/i.test(w.word));
  if (who) {
    mix.add(kick(), F(hook.voAt + who.t0 - 0.05), 0.75);
    mix.add(crash(), F(hook.voAt + who.t0 - 0.05), 0.22);
  }

  const clues = beats.filter((b) => b.kind === "clue");
  clues.forEach((b, i) => {
    const c = clueTimes(b);
    mix.add(whoosh(0.34), F(c.drop - 0.12), 0.42);
    mix.add(impact(), F(c.land), 0.5);
    mix.add(kick(), F(c.land), 0.35);
    // the points: the sticker drops on clue 1, ticks down after
    mix.add(i === 0 ? ding() : tick(), F(c.points + 0.12), i === 0 ? 0.28 : 0.4);
    if (i > 0) mix.add(blip(520 - i * 60, 0.09), F(c.points + 0.14), 0.22);
    mix.add(pluck([262, 294, 330, 392][i], 0.2), F(b.start + 0.38), 0.16); // the card lands: a rising note per clue
    mix.add(blip(1200, 0.03), F(c.hopToward + 0.02), 0.08);
  });

  const lock = beats.find((b) => b.kind === "lock");
  lockTicks(lock).forEach((t, i) => {
    mix.add(tick(), F(t), 0.6);
    mix.add(sub(55 + i * 6, 0.35), F(t), 0.4);
  });
  mix.add(riser(1.6), F(lock.start + 0.6), 0.32);

  const rev = beats.find((b) => b.kind === "reveal");
  const rt = revealTimes(rev);
  mix.add(kick(), F(rt.launch), 0.8);
  mix.add(crash(), F(rt.apex - 0.05), 0.5);
  mix.add(stinger(196, 1.4), F(rt.apex - 0.05), 0.45);
  const nameLen = e.name.replace(/\s/g, "").length;
  for (let k = 0; k < nameLen; k++) mix.add(blip(700 + k * 35, 0.04), F(rt.tiles + k * 0.055 + (k % 3) * 0.018 + 0.12), 0.1);
  mix.add(kick(), F(rt.land), 0.4);
  const closer = beats.find((b) => b.kind === "closer");
  mix.add(pluck(523, 0.25), F(closer.start + 0.4 + 0.5), 0.14);
  mix.add(pluck(659, 0.25), F(closer.start + 1.05 + 0.35), 0.12);

  const sfx = mix.finalize(0.5, 1.0);

  // the bed: ducked under the voice with 0.25s ramps (never a click), faded in from the first bounce, out at the end
  const n = sfx.length;
  const L = new Float32Array(n),
    R = new Float32Array(n);
  const talk = beats.filter((b) => b.line).map((b) => [b.voAt - 0.12, b.voAt + b.line.dur + 0.08]);
  const ramp = 0.25;
  for (let i = 0; i < n; i++) {
    const s = i / SR;
    let duck = 0;
    for (const [a, z] of talk) duck = Math.max(duck, Math.min(1, Math.max(0, (s - (a - ramp)) / ramp), Math.max(0, (z + ramp - s) / ramp)));
    const g = (0.42 - 0.27 * duck) * Math.min(1, s / 0.6) * Math.min(1, Math.max(0, (total - s) / 1.4));
    const bi = i * 2;
    const bl = bi < bed.length ? bed[bi] : 0,
      br = bi + 1 < bed.length ? bed[bi + 1] : 0;
    L[i] = bl * g + sfx[i];
    R[i] = br * g + sfx[i];
  }
  writeFileSync(path.join(PUB, `mix-${e.slug}.wav`), wavStereo(L, R));
  console.log(`${e.slug}: mix ${total.toFixed(2)}s → public/promo/riddle/mix-${e.slug}.wav`);
}
