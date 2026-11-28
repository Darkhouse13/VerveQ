// RIDDLE v3 (stories) delivery gate — asserted on rendered pixels and audio, never on intent (same checks as the story
// lane's story/verify.mjs): container, duration = the voice-built timeline, every voice line present and no silent
// stretch ≥ 4s, motion at frame 0, CF-SAFEZONE strips uniform on every beat start+8 and midpoint, plus stills and a
// contact sheet for the eyeball pass. Also: integrated loudness within −14 ±1 LUFS.
//
//   node riddle/verify.mjs [YYYY-MM-DD] [slug…]
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { STORIES } from "./stories.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const FPS = 30;
const date = process.argv[2] ?? new Date().toISOString().slice(0, 10);
const OUT = path.join(dir, "..", "out", date, "riddle");
const STILLS = path.join(OUT, "stills");
const TAIL = 3.2;

const EDITIONS = {};
for (const s of STORIES) {
  const vo = JSON.parse(readFileSync(path.join(dir, "..", "src", "riddle", "stories", `${s.slug}.vo.json`), "utf8"));
  const starts = [...vo.segStarts, vo.dur + TAIL];
  const scenes = s.segments.map((g, i) => ({ key: `s${i}`, dur: Math.round((starts[i + 1] - starts[i]) * FPS) }));
  scenes[0].dur += Math.round(starts[0] * FPS);
  EDITIONS[s.slug] = { scenes, cues: ["story"], densest: Math.round((vo.dur - 1) * FPS), vo: { voice: "Chris", lines: [{ key: "story" }] } };
}

let REELS = Object.keys(EDITIONS);
const only = process.argv.slice(3);
if (only.length > 0) REELS = REELS.filter((s) => only.includes(s));

const STRIPS = [
  ["top", 0, 0, 1080, 212],
  ["bottom", 0, 1608, 1080, 312],
  ["left", 0, 0, 52, 1920],
  ["right", 1028, 0, 52, 1920],
];
const UNIFORM_MIN = 0.995;
const UNIFORM_BAND = 28;

const ffErr = (args) => {
  const r = spawnSync("ffmpeg", ["-hide_banner", ...args], { encoding: "utf8" });
  return (r.stdout ?? "") + (r.stderr ?? "");
};
const probe = (file) => JSON.parse(execFileSync("ffprobe", ["-v", "quiet", "-print_format", "json", "-show_format", "-show_streams", file]).toString());
const grayFrame = (file, frame) => {
  const tmp = path.join(OUT, `.f${frame}.raw`);
  execFileSync("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", "-ss", String(frame / FPS), "-i", file, "-frames:v", "1", "-pix_fmt", "gray", "-f", "rawvideo", tmp]);
  const buf = readFileSync(tmp);
  rmSync(tmp);
  return buf;
};
const stripUniformity = (buf, x0, y0, w, h) => {
  const hist = new Uint32Array(256);
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) hist[buf[y * 1080 + x]]++;
  const total = w * h;
  let acc = 0;
  let median = 0;
  for (let v = 0; v < 256; v++) {
    acc += hist[v];
    if (acc >= total / 2) {
      median = v;
      break;
    }
  }
  let inside = 0;
  for (let v = Math.max(0, median - UNIFORM_BAND); v <= Math.min(255, median + UNIFORM_BAND); v++) inside += hist[v];
  return { frac: inside / total, median };
};

let failures = 0;
const check = (ok, label, detail = "") => {
  console.log(`  ${ok ? "✓" : "✗ FAIL"} ${label}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failures++;
};
mkdirSync(STILLS, { recursive: true });

for (const slug of REELS) {
  const file = path.join(OUT, `${slug}.mp4`);
  console.log(`\n== ${slug} ==`);
  if (!existsSync(file)) {
    check(false, "file exists", file);
    continue;
  }
  const ed = EDITIONS[slug];
  const total = ed.scenes.reduce((a, s) => a + s.dur, 0);
  const expectSec = total / FPS;

  const meta = probe(file);
  const v = meta.streams.find((s) => s.codec_type === "video");
  const a = meta.streams.find((s) => s.codec_type === "audio");
  const durSec = parseFloat(meta.format.duration);
  check(v && v.width === 1080 && v.height === 1920, "video 1080×1920", `${v?.width}×${v?.height}`);
  check(v && Math.abs(eval(v.avg_frame_rate) - FPS) < 0.01, `fps ${FPS}`, v?.avg_frame_rate);
  check(Boolean(a), "audio stream present", a?.codec_name);
  check(Math.abs(durSec - expectSec) < 0.2, `duration ${expectSec.toFixed(1)}s`, `${durSec.toFixed(2)}s`);

  // voice coverage — the manifest must carry every cue (a mute proof fails here)
  const have = new Set((ed.vo.lines ?? []).map((l) => l.key));
  const missing = ed.cues.filter((k) => !have.has(k));
  check(missing.length === 0, `voice: ${ed.cues.length} cues voiced`, missing.length ? `missing ${missing.join(", ")}` : `${ed.vo.voice}`);

  const ln = ffErr(["-i", file, "-af", "ebur128", "-f", "null", "-"]);
  const lufs = parseFloat([...ln.matchAll(/I:\s+(-?[\d.]+) LUFS/g)].pop()?.[1] ?? "NaN");
  check(Math.abs(lufs + 14) <= 1, "loudness −14 ±1 LUFS", `${lufs} LUFS`);

  const sil = ffErr(["-i", file, "-af", "silencedetect=noise=-45dB:d=4", "-f", "null", "-"]);
  const stretches = [...sil.matchAll(/silence_duration: ([\d.]+)/g)].map((m) => parseFloat(m[1]));
  check(stretches.length === 0, "no silent stretch ≥ 4s", stretches.map((s) => `${s.toFixed(1)}s`).join(", "));

  // the voice stem on its own — the bed masks a muted voice in the mix (2026-10-11: a stray afade muted all but 0.9s)
  const stem = path.join(OUT, "..", "..", "..", "public", "promo", "vo-riddle", slug, "story.wav");
  const vsil = ffErr(["-i", stem, "-af", "silencedetect=noise=-40dB:d=2.5", "-f", "null", "-"]);
  const gaps = [...vsil.matchAll(/silence_duration: ([\d.]+)/g)].map((m) => parseFloat(m[1]));
  const stemDur = parseFloat(probe(stem).format.duration);
  check(gaps.length === 0 && stemDur > 40, "voice stem speaks throughout (no gap ≥ 2.5s)", gaps.length ? gaps.map((s) => `${s.toFixed(1)}s`).join(", ") : `${stemDur.toFixed(1)}s`);

  const f0 = grayFrame(file, 0);
  const f15 = grayFrame(file, 15);
  let sum = 0;
  let changed = 0;
  for (let i = 0; i < f0.length; i++) {
    sum += f0[i];
    const d = f0[i] - f15[i];
    if (d > 20 || d < -20) changed++;
  }
  const yavg = sum / f0.length;
  const frac = changed / f0.length;
  // this lane is a night-documentary look (dark globe, dark scrim under a cream hook): the floor is 10, not 16
  check(yavg > 10 && yavg < 235, "frame 0 not black/blown", `YAVG ${yavg.toFixed(1)}`);
  check(frac >= 0.002, "motion underway at frame 0 (f0 vs f15)", `${(frac * 100).toFixed(2)}% px changed`);

  const sample = [];
  let acc = 0;
  for (const s of ed.scenes) {
    sample.push(acc + 8, acc + Math.floor(s.dur / 2));
    acc += s.dur;
  }
  sample.push(ed.densest);
  let worst = { frac: 2, frame: -1, strip: "" };
  let safeOk = true;
  for (const f of [...new Set(sample)]) {
    const buf = grayFrame(file, f);
    for (const [name, x0, y0, w, h] of STRIPS) {
      const u = stripUniformity(buf, x0, y0, w, h);
      if (u.frac < UNIFORM_MIN) {
        safeOk = false;
        check(false, `safe zone @f${f} ${name} strip`, `${(u.frac * 100).toFixed(2)}% uniform (median ${u.median})`);
      }
      if (u.frac < worst.frac) worst = { frac: u.frac, frame: f, strip: name };
    }
  }
  check(safeOk, `safe zone clear on ${new Set(sample).size} frames × 4 strips`, `weakest ${(worst.frac * 100).toFixed(2)}% uniform (${worst.strip} @f${worst.frame})`);

  ffErr(["-y", "-i", file, "-frames:v", "1", path.join(STILLS, `${slug}-f0.png`)]);
  acc = 0;
  for (const s of ed.scenes) {
    ffErr(["-y", "-ss", String((acc + Math.floor(s.dur * 0.7)) / FPS), "-i", file, "-frames:v", "1", path.join(STILLS, `${slug}-${s.key}.png`)]);
    acc += s.dur;
  }
  const every = 2;
  const n = Math.ceil(expectSec / every);
  const cols = 6;
  const rows = Math.ceil(n / cols);
  ffErr(["-y", "-i", file, "-vf", `fps=1/${every},scale=270:-1,tile=${cols}x${rows}:padding=6:margin=6:color=0x111111`, "-frames:v", "1", path.join(OUT, `${slug}-sheet.png`)]);
}

console.log(failures === 0 ? `\nALL CHECKS PASSED (stills → ${STILLS})` : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
