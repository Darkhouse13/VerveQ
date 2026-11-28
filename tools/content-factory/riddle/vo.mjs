// RIDDLE lane voiceover — ONE take per reel (owner 2026-10-10: Chris, a better tone): the whole script is performed
// in a single ElevenLabs v3 call via fal so the delivery flows like one person talking, with v3 performance tags
// ([serious], [whispers]…) steering it. fal's character timestamps then cut the take into beats (hook, c1–c4, lock,
// reveal, closer) at the natural pauses; tag tokens are dropped from the captions. One take = the only accepted
// per-reel spend; the take is cached and only re-voiced when the script changes.
//
//   FAL_KEY=… node riddle/vo.mjs [slug…] [--force]
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { EDITIONS, SHARED } from "./editions.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const MODEL = "https://fal.run/fal-ai/elevenlabs/tts/eleven-v3";
export const VOICE = "Chris";
const key = () => process.env.FAL_KEY || process.env.FAL_API_KEY || "";
const TAG = /^\[[^\]]*\]$/;

export const segmentsFor = (e) => [
  { key: "hook", say: `${e.hook.say} [curious] Who am I?` },
  ...e.clues.map((c, i) => ({ key: `c${i + 1}`, say: c.say })),
  { key: "lock", say: SHARED.lock },
  { key: "reveal", say: e.reveal.say },
  { key: "closer", say: SHARED.closer },
];
const spoken = (say) => say.split(/\s+/).filter((w) => w && !TAG.test(w));

const wordsFrom = (timestamps) => {
  const chars = [];
  for (const seg of timestamps ?? []) {
    const c = seg.characters ?? [];
    for (let i = 0; i < c.length; i++) chars.push({ ch: c[i], t0: seg.character_start_times_seconds[i], t1: seg.character_end_times_seconds[i] });
  }
  const out = [];
  let cur = null;
  for (const c of chars) {
    if (/\s/.test(c.ch)) {
      if (cur) out.push(cur);
      cur = null;
      continue;
    }
    if (!cur) cur = { word: "", t0: c.t0, t1: c.t1 };
    cur.word += c.ch;
    cur.t1 = c.t1;
  }
  if (cur) out.push(cur);
  return out.filter((w) => !TAG.test(w.word));
};

const want = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const force = process.argv.includes("--force");
for (const e of EDITIONS.filter((x) => !want.length || want.includes(x.slug))) {
  const cache = path.join(dir, "vo-cache", e.slug);
  const pub = path.join(dir, "..", "public", "promo", "vo-riddle", e.slug);
  mkdirSync(cache, { recursive: true });
  mkdirSync(pub, { recursive: true });
  const segs = segmentsFor(e);
  const script = segs.map((s) => s.say).join(" ");
  const takeJson = path.join(cache, "take.json");
  const takeMp3 = path.join(cache, "take.mp3");
  let take = existsSync(takeJson) ? JSON.parse(readFileSync(takeJson, "utf8")) : null;
  if (force || !take || take.script !== script || take.voice !== VOICE || !existsSync(takeMp3)) {
    if (!key()) throw new Error(`${e.slug}: script changed and no FAL_KEY set`);
    console.log(`  voicing ${e.slug} (one take, ${spoken(script).length} words) …`);
    const res = await fetch(MODEL, {
      method: "POST",
      headers: { Authorization: `Key ${key()}`, "Content-Type": "application/json" },
      body: JSON.stringify({ text: script, voice: VOICE, stability: 0.5, timestamps: true }),
    });
    if (!res.ok) throw new Error(`fal ${res.status}: ${await res.text()}`);
    const json = await res.json();
    writeFileSync(takeMp3, Buffer.from(await (await fetch(json.audio.url)).arrayBuffer()));
    take = { voice: VOICE, script, words: wordsFrom(json.timestamps) };
    writeFileSync(takeJson, JSON.stringify(take, null, 1));
  }
  // cut the take into beats: each beat is its own run of words; the cut sits in the pause between beats. Inside a
  // beat, any pause longer than MAX_GAP is tightened to KEEP_GAP (a dead second before "Who am I?" kills a hook).
  const MAX_GAP = 0.45,
    KEEP_GAP = 0.35,
    SR = 44100;
  const raw = execFileSync("ffmpeg", ["-v", "error", "-i", takeMp3, "-f", "f32le", "-ac", "1", "-ar", String(SR), "-"], { maxBuffer: 1 << 30 });
  const pcm = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
  const counts = segs.map((s) => spoken(s.say).length);
  if (take.words.length !== counts.reduce((a, b) => a + b, 0)) throw new Error(`${e.slug}: take has ${take.words.length} words, script ${counts.reduce((a, b) => a + b, 0)} — re-voice with --force`);
  const lines = [];
  let w = 0;
  segs.forEach((s, k) => {
    const words = take.words.slice(w, w + counts[k]);
    const prevEnd = k > 0 ? take.words[w - 1].t1 : 0;
    const nextStart = take.words[w + counts[k]]?.t0 ?? words[words.length - 1].t1 + 1;
    w += counts[k];
    const a = Math.max(prevEnd + 0.02, words[0].t0 - 0.06);
    const b = Math.min(nextStart - 0.02, words[words.length - 1].t1 + 0.3);
    // find the real silences from the audio's energy (word timestamps run into the pause after them), and cut
    // each one longer than MAX_GAP down to KEEP_GAP; word times are remapped through the cuts
    const WIN = Math.round(0.02 * SR);
    const silent = [];
    for (let p = Math.round(a * SR); p + WIN <= Math.round(b * SR); p += WIN) {
      let e = 0;
      for (let i = p; i < p + WIN; i++) e += pcm[i] * pcm[i];
      silent.push({ t: p / SR, quiet: Math.sqrt(e / WIN) < 0.01 }); // ≈ −40 dBFS
    }
    const runs = [];
    let run = null;
    for (const x of silent) {
      if (x.quiet) run = run ? { ...run, end: x.t + WIN / SR } : { start: x.t, end: x.t + WIN / SR };
      else if (run) {
        runs.push(run);
        run = null;
      }
    }
    const cuts = runs.filter((r) => r.end - r.start > MAX_GAP && r.start > a + 0.05 && r.end < b - 0.05).map((r) => [r.start + KEEP_GAP / 2, r.end - KEEP_GAP / 2]);
    const spans = [];
    let from = a;
    for (const [c0, c1] of cuts) {
      spans.push([from, c0]);
      from = c1;
    }
    spans.push([from, b]);
    const remap = (t) => {
      let shift = 0;
      for (const [c0, c1] of cuts) if (t >= c1) shift += c1 - c0;
        else if (t > c0) return c0 - a - shift;
      return t - a - shift;
    };
    const out = words.map((x) => ({ word: x.word, t0: remap(x.t0), t1: Math.min(remap(x.t1), remap(x.t0) + 1.2) }));
    const parts = spans.map(([p, q]) => pcm.subarray(Math.round(p * SR), Math.round(q * SR)));
    const fade = Math.round(0.012 * SR);
    const buf = new Float32Array(parts.reduce((n, x) => n + x.length, 0));
    let o = 0;
    for (const part of parts) {
      for (let i = 0; i < part.length; i++) {
        const g = Math.min(1, i / fade, (part.length - 1 - i) / fade); // tiny fades at every splice: no clicks
        buf[o + i] = part[i] * g;
      }
      o += part.length;
    }
    const wav = Buffer.alloc(44 + buf.length * 2);
    wav.write("RIFF", 0);
    wav.writeUInt32LE(36 + buf.length * 2, 4);
    wav.write("WAVEfmt ", 8);
    wav.writeUInt32LE(16, 16);
    wav.writeUInt16LE(1, 20);
    wav.writeUInt16LE(1, 22);
    wav.writeUInt32LE(SR, 24);
    wav.writeUInt32LE(SR * 2, 28);
    wav.writeUInt16LE(2, 32);
    wav.writeUInt16LE(16, 34);
    wav.write("data", 36);
    wav.writeUInt32LE(buf.length * 2, 40);
    for (let i = 0; i < buf.length; i++) wav.writeInt16LE((Math.max(-1, Math.min(1, buf[i])) * 32767) | 0, 44 + i * 2);
    writeFileSync(path.join(pub, `${s.key}.wav`), wav);
    lines.push({ key: s.key, text: s.say, dur: out[out.length - 1].t1, words: out });
  });
  const total = lines.reduce((n, l) => n + l.dur, 0);
  const manifest = { voice: VOICE, lines };
  writeFileSync(path.join(dir, "..", "src", "riddle", "editions", e.slug, "vo.json"), JSON.stringify(manifest) + "\n");
  console.log(`${e.slug}: take ${total.toFixed(1)}s, ${Math.round((take.words.length / total) * 60)} wpm (pauses tightened) · ${lines.map((l) => `${l.key} ${l.dur.toFixed(2)}`).join(" · ")}`);
}
