// Per-story assets for WHO AM I? v3 (no spend: imagery is the NASA tiles on disk, the music is the bank bed):
//   · sharp imagery patches around the close-up cities (clustered; ≤ 4096 px a side) → public/promo/riddle/globe/
//   · the sound bed: the bank bed (public/promo/riddle/bed.mp3, bought once — never generate music) kept low under the
//     voice, with soft synthesized whooshes on each flight and a low swell under the name → story-bed-<slug>.wav
//
//   node riddle/story-assets.mjs [slug…]
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Mixer, SR, sub, whoosh } from "../promo/audio-lib.mjs";
import { STORIES } from "./stories.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(dir, "..");
const want = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const bedRaw = execFileSync("ffmpeg", ["-v", "error", "-i", path.join(root, "public/promo/riddle/bed.mp3"), "-f", "f32le", "-ac", "2", "-ar", String(SR), "-"], { maxBuffer: 1 << 30 });
const bed = new Float32Array(bedRaw.buffer, bedRaw.byteOffset, bedRaw.byteLength / 4);

for (const s of STORIES.filter((x) => !want.length || want.includes(x.slug))) {
  // ── patches ──
  const close = s.segments.map((g) => g.scene.at).filter((a) => a && (a.alt ?? 0.1) <= 0.15);
  const clusters = [];
  for (const a of close) {
    const c = clusters.find((k) => Math.abs(k.lat - a.lat) < 6 && Math.abs(k.lon - a.lon) < 8);
    if (c) c.pts.push(a);
    else clusters.push({ lat: a.lat, lon: a.lon, pts: [a] });
  }
  const patches = clusters.map((c, i) => {
    const lats = c.pts.map((p) => p.lat),
      lons = c.pts.map((p) => p.lon);
    const w = Math.floor(Math.min(...lons) - 4),
      e = Math.ceil(Math.max(...lons) + 4),
      so = Math.floor(Math.min(...lats) - 3),
      n = Math.ceil(Math.max(...lats) + 3);
    const ppd = Math.min(240, Math.floor(4096 / Math.max(e - w, n - so)));
    const name = `${s.slug.replace("riddle-", "")}-${i}`;
    execFileSync("uv", ["run", "-q", "--with", "pillow", "python3", path.join(dir, "globe-textures.py"), "patch", name, String(w), String(so), String(e), String(n), String(ppd)], { stdio: "inherit" });
    return { name, w, s: so, e, n };
  });
  writeFileSync(path.join(root, "src/riddle/stories", `${s.slug}.patches.json`), JSON.stringify(patches) + "\n");

  // ── sound bed ──
  const vo = JSON.parse(readFileSync(path.join(root, "src/riddle/stories", `${s.slug}.vo.json`), "utf8"));
  const total = vo.dur + 3.2;
  const mix = new Mixer(s.slug + "-story", Math.ceil(total * 30), 30, 0.2);
  s.segments.forEach((g, i) => {
    if (i > 0 && g.scene.at) mix.add(whoosh(0.6), Math.round((vo.segStarts[i] - 0.55) * 30), 0.22);
  });
  const nameAt = vo.words[vo.words.length - s.name.split(" ").length].t0;
  mix.add(sub(44, 2.6), Math.round((nameAt - 0.1) * 30), 0.35);
  const fx = mix.finalize(0.35, 1.0);
  const n = fx.length;
  const out = Buffer.alloc(44 + n * 4);
  out.write("RIFF", 0);
  out.writeUInt32LE(36 + n * 4, 4);
  out.write("WAVEfmt ", 8);
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(2, 22);
  out.writeUInt32LE(SR, 24);
  out.writeUInt32LE(SR * 4, 28);
  out.writeUInt16LE(4, 32);
  out.writeUInt16LE(16, 34);
  out.write("data", 36);
  out.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const g = 0.16 * Math.min(1, t / 0.8) * Math.min(1, Math.max(0, (total - t) / 1.6)) * (t > nameAt - 0.3 ? 1.4 : 1); // under the voice; up a touch for the name
    const L = (bed[i * 2] ?? 0) * g + fx[i],
      R = (bed[i * 2 + 1] ?? 0) * g + fx[i];
    out.writeInt16LE((Math.max(-1, Math.min(1, L)) * 32767) | 0, 44 + i * 4);
    out.writeInt16LE((Math.max(-1, Math.min(1, R)) * 32767) | 0, 46 + i * 4);
  }
  writeFileSync(path.join(root, "public/promo/riddle", `story-bed-${s.slug}.wav`), out);
  console.log(`${s.slug}: ${patches.length} patch(es), bed ${total.toFixed(1)}s`);
}
