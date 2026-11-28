// RIDDLE v3 voice: one natural Chris take per story via fal ElevenLabs v3 (the only fal spend), done the Terralore
// way — the whole script in one performance, then a gentle ×TEMPO speed-up (pitch kept), and NO surgical pause cuts
// (v2's cut-up take sounded stitched). Word times come from fal's character timestamps, scaled by the tempo.
//   word{spoken}  → captions show `word`, the voice says `spoken` (pronunciation)
//   [tag]         → v3 performance tag, never captioned
//   " | "         → caption phrase break
//
//   FAL_KEY=… node riddle/story-vo.mjs [slug…] [--force]
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { STORIES } from "./stories.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const MODEL = "https://fal.run/fal-ai/elevenlabs/tts/eleven-v3";
const VOICE = "Chris";
const TARGET_WPM = 165; // Terralore's pace: tempo is chosen per take to land here, between ×1.0 and ×1.1
const TAG = /^\[[^\]]*\]$/;
const PRON = { Hajduk: "Hai-duk", "Modrić.": "Mod-ritch.", "Lusail,": "Loo-sail,", "Obrovac,": "Obro-vatz,", "Vidić": "Vee-ditch", "Čech": "Chekh", Neuer: "Noy-er", "Guingamp.": "Gan-gom.", "Maracanã.": "Mara-ca-NA.", "Maracanã": "Mara-ca-NA" }; // caption word → spoken

const tokens = (say) => say.replace(/\|/g, " ").split(/\s+/).filter((w) => w && !TAG.test(w));
const spokenText = (say) =>
  say
    .replace(/\|/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => (TAG.test(w) ? w : PRON[w] ?? w))
    .join(" ");

const wordsFrom = (timestamps) => {
  const out = [];
  let cur = null;
  for (const seg of timestamps ?? []) {
    const c = seg.characters ?? [];
    for (let i = 0; i < c.length; i++) {
      if (/\s/.test(c[i])) {
        if (cur) out.push(cur);
        cur = null;
        continue;
      }
      if (!cur) cur = { word: "", t0: seg.character_start_times_seconds[i], t1: seg.character_end_times_seconds[i] };
      cur.word += c[i];
      cur.t1 = seg.character_end_times_seconds[i];
    }
  }
  if (cur) out.push(cur);
  return out.filter((w) => !TAG.test(w.word));
};

const want = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const force = process.argv.includes("--force");
for (const s of STORIES.filter((x) => !want.length || want.includes(x.slug))) {
  const cache = path.join(dir, "vo-cache", s.slug);
  const pub = path.join(dir, "..", "public", "promo", "vo-riddle", s.slug);
  mkdirSync(cache, { recursive: true });
  mkdirSync(pub, { recursive: true });
  const script = s.segments.map((g) => spokenText(g.say)).join(" ");
  const takeJson = path.join(cache, "story-take.json");
  const takeMp3 = path.join(cache, "story-take.mp3");
  let take = existsSync(takeJson) ? JSON.parse(readFileSync(takeJson, "utf8")) : null;
  if (force || !take || take.script !== script) {
    const key = process.env.FAL_KEY || "";
    if (!key) throw new Error(`${s.slug}: script changed and no FAL_KEY`);
    console.log(`  voicing ${s.slug} (one take, ${tokens(script).length} words) …`);
    const res = await fetch(MODEL, { method: "POST", headers: { Authorization: `Key ${key}`, "Content-Type": "application/json" }, body: JSON.stringify({ text: script, voice: VOICE, stability: 0.5, timestamps: true }) });
    if (!res.ok) throw new Error(`fal ${res.status}: ${await res.text()}`);
    const json = await res.json();
    writeFileSync(takeMp3, Buffer.from(await (await fetch(json.audio.url)).arrayBuffer()));
    take = { script, words: wordsFrom(json.timestamps) };
    writeFileSync(takeJson, JSON.stringify(take, null, 1));
  }
  // gentle tempo, pitch kept; trim the lead-in so the first word lands on frame ~0
  const lead = Math.max(0, take.words[0].t0 - 0.03);
  const rawWpm = (take.words.length / (take.words[take.words.length - 1].t1 - lead)) * 60;
  const TEMPO = Math.min(1.1, Math.max(1.0, TARGET_WPM / rawWpm));
  execFileSync("ffmpeg", ["-y", "-v", "error", "-ss", lead.toFixed(3), "-i", takeMp3, "-af", `atempo=${TEMPO}`, "-ar", "48000", "-ac", "1", path.join(pub, "story.wav")]);
  const T = (t) => (t - lead) / TEMPO;
  const caption = s.segments.flatMap((g) => tokens(g.say));
  if (caption.length !== take.words.length) throw new Error(`${s.slug}: ${take.words.length} spoken words vs ${caption.length} script words — re-voice with --force`);
  const words = take.words.map((w, i) => ({ word: caption[i], t0: T(w.t0), t1: T(w.t1) }));
  // segment starts and caption phrases, by word index
  const segStarts = [];
  const phrases = [];
  let wi = 0;
  for (const g of s.segments) {
    segStarts.push(words[wi].t0);
    for (const ph of g.say.split("|")) {
      const n = tokens(ph).length;
      if (!n) continue;
      phrases.push({ text: words.slice(wi, wi + n).map((w) => w.word).join(" "), t0: words[wi].t0, t1: words[wi + n - 1].t1 });
      wi += n;
    }
  }
  const dur = words[words.length - 1].t1;
  writeFileSync(path.join(dir, "..", "src", "riddle", "stories", `${s.slug}.vo.json`), JSON.stringify({ voice: VOICE, tempo: +TEMPO.toFixed(3), dur, words, segStarts, phrases }) + "\n");
  console.log(`${s.slug}: ${dur.toFixed(1)}s, ${Math.round((words.length / dur) * 60)} wpm (×${TEMPO.toFixed(3)})`);
}
