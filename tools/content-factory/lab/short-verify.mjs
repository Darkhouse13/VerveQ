// Delivery gate for the short formats (FIND HIM, STOP HIM). Same thresholds as
// lab/verify.mjs / lab/pause-verify.mjs:
//   1. 1080×1920, 30fps, h264 + aac
//   2. duration = expected ±0.2s
//   3. frame 0 not black/blown, and f0 vs f15 differ (motion at frame 0)
//   4. CF-SAFEZONE: top 212 / bottom 312 / sides 52 strips ≥99.5% within ±28
//      luma of their median, on every 10th frame
//   5. no silent stretch ≥ 6s (−45 dB)
//   6. a 4×4 contact sheet → <name>-sheet.png
//
//   node lab/short-verify.mjs <file.mp4> <expectedSeconds>
import { execFileSync, spawnSync } from "node:child_process";
import path from "node:path";

const [file, expArg] = process.argv.slice(2);
if (!file || !expArg) throw new Error("usage: node lab/short-verify.mjs <file.mp4> <expectedSeconds>");
const expected = Number(expArg);
const fails = [];
const ok = (cond, msg) => {
  console.log(`  ${cond ? "✓" : "✗"} ${msg}`);
  if (!cond) fails.push(msg);
};

const p = JSON.parse(execFileSync("ffprobe", ["-v", "quiet", "-print_format", "json", "-show_format", "-show_streams", file]).toString());
const v = p.streams.find((s) => s.codec_type === "video");
const a = p.streams.find((s) => s.codec_type === "audio");
ok(v && v.width === 1080 && v.height === 1920, `1080×1920 (${v?.width}×${v?.height})`);
ok(v && v.r_frame_rate === "30/1", `30fps (${v?.r_frame_rate})`);
ok(v?.codec_name === "h264" && a?.codec_name === "aac", `h264 + aac (${v?.codec_name} + ${a?.codec_name})`);
const dur = Number(p.format.duration);
ok(Math.abs(dur - expected) <= 0.2, `duration ${dur.toFixed(2)}s ≈ ${expected}s`);

const raw = execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-i", file, "-pix_fmt", "gray", "-f", "rawvideo", "-"], { maxBuffer: 1080 * 1920 * 700 });
const FR = 1080 * 1920;
const n = raw.length / FR;
const fr = (i) => raw.subarray(i * FR, (i + 1) * FR);
let sum = 0;
for (const b of fr(0)) sum += b;
const yavg = sum / FR;
ok(yavg > 8 && yavg < 245, `frame 0 not black/blown — YAVG ${yavg.toFixed(1)}`);
let changed = 0;
const f0 = fr(0), f15 = fr(Math.min(15, n - 1));
for (let i = 0; i < FR; i++) if (Math.abs(f0[i] - f15[i]) > 20) changed++;
ok(changed / FR >= 0.002, `motion at frame 0 (f0 vs f15) — ${((changed / FR) * 100).toFixed(2)}% px`);

const STRIPS = [["top", 0, 0, 1080, 212], ["bottom", 0, 1608, 1080, 312], ["left", 0, 0, 52, 1920], ["right", 1028, 0, 52, 1920]];
let weakest = { frac: 1 };
for (let i = 0; i < n; i += 10) {
  const b = fr(i);
  for (const [name, x0, y0, w, h] of STRIPS) {
    const hist = new Uint32Array(256);
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) hist[b[y * 1080 + x]]++;
    let acc = 0, med = 0;
    for (let q = 0; q < 256; q++) { acc += hist[q]; if (acc >= (w * h) / 2) { med = q; break; } }
    let inside = 0;
    for (let q = Math.max(0, med - 28); q <= Math.min(255, med + 28); q++) inside += hist[q];
    const frac = inside / (w * h);
    if (frac < weakest.frac) weakest = { frac, name, i };
  }
}
ok(weakest.frac >= 0.995, `safe zone clear on every 10th frame — weakest ${(weakest.frac * 100).toFixed(2)}%${weakest.name ? ` (${weakest.name} @f${weakest.i})` : ""}`);

const sil = spawnSync("ffmpeg", ["-hide_banner", "-i", file, "-af", "silencedetect=n=-45dB:d=6", "-f", "null", "-"], { encoding: "utf8" });
ok(!/silence_start/.test(sil.stderr), "no silent stretch ≥ 6s");

const sheet = file.replace(/\.mp4$/, "-sheet.png");
spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", file, "-vf", `select='not(mod(n\\,${Math.max(1, Math.floor(n / 16))}))',scale=270:480,tile=4x4`, "-frames:v", "1", sheet]);
console.log(`  sheet → ${path.basename(sheet)}`);
if (fails.length) {
  console.log(`\nFAILED: ${fails.length} check(s)`);
  process.exit(1);
}
console.log("\nALL CHECKS PASSED");
