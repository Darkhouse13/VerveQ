import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const date = process.argv[2] ?? new Date().toISOString().slice(0, 10);
const out = path.join(root, "out", date, "playalong");
const stills = path.join(out, "stills");
mkdirSync(stills, { recursive: true });

const expected = {
  "playalong-survival": 28,
  "playalong-higher-lower": 31.2,
  "playalong-grid-cell": 12,
};
const requested = process.argv.slice(3);
const reels = requested.length ? requested : Object.keys(expected);
let failures = 0;
const check = (ok, label, detail = "") => {
  console.log(`  ${ok ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failures++;
};

for (const slug of reels) {
  const file = path.join(out, `${slug}.mp4`);
  console.log(`\n== ${slug} ==`);
  if (!existsSync(file)) { check(false, "file exists", file); continue; }
  const meta = JSON.parse(execFileSync("ffprobe", ["-v", "quiet", "-print_format", "json", "-show_format", "-show_streams", file]).toString());
  const video = meta.streams.find((s) => s.codec_type === "video");
  const audio = meta.streams.find((s) => s.codec_type === "audio");
  const duration = Number(meta.format.duration);
  check(video?.width === 1080 && video?.height === 1920, "1080×1920", `${video?.width}×${video?.height}`);
  check(video && Math.abs(eval(video.avg_frame_rate) - 30) < 0.01, "30 fps", video?.avg_frame_rate);
  check(Boolean(audio), "audio present", audio?.codec_name);
  check(Math.abs(duration - expected[slug]) < 0.2, "duration", `${duration.toFixed(2)}s / ${expected[slug]}s`);
  const silence = spawnSync("ffmpeg", ["-hide_banner", "-i", file, "-af", "silencedetect=noise=-45dB:d=4", "-f", "null", "-"], { encoding: "utf8" });
  const log = `${silence.stdout ?? ""}${silence.stderr ?? ""}`;
  check(!/silence_duration: ([4-9]|\d{2,})/.test(log), "no silent stretch ≥4s");

  execFileSync("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", "-i", file, "-frames:v", "1", path.join(stills, `${slug}-f0.png`)]);
  const interval = slug === "playalong-grid-cell" ? 1 : 2;
  const frames = Math.ceil(expected[slug] / interval);
  const cols = 6;
  const rows = Math.ceil(frames / cols);
  execFileSync("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", "-i", file, "-vf", `fps=1/${interval},scale=270:-1,tile=${cols}x${rows}:padding=6:margin=6:color=0x111111`, "-frames:v", "1", path.join(out, `${slug}-sheet.png`)]);
  check(true, "contact sheet written");
}

console.log(failures ? `\n${failures} CHECK(S) FAILED` : "\nALL CHECKS PASSED");
process.exit(failures ? 1 : 0);
