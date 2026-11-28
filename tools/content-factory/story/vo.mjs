// STORY lane voiceover — Charlie, stability 0.4, via fal.ai ElevenLabs v3
// (the account's one voice; same discipline as weekend/reels-vo.mjs).
// Generated ONCE, cached in story/vo-cache-zlatan/, mirrored into
// public/promo/vo-story/, and every measured take is checked against its slot
// budget from src/story/grid.json — an overrun THROWS. If a line doesn't fit,
// shorten the LINE, never stretch the grid.
//
// Copy law (cta3 → DILEMMA-B1): punctuation is the expensive part of a slot —
// ~0.93s per sentence boundary, ~0.9s per comma, ~0.16s per word for this
// voice. Lines below are written for the fewest boundaries that land the beat.
//
// The story lane's own law: THE VOICE READS ONLY WHAT THE FACT GATE PASSED.
// Every spoken sentence maps to a chapter in src/story/zlatan/facts.json, and
// the coverage check below throws if a chapter has no line or a line has no
// chapter. The argument at the end is a question, not a claim.
//
//   node story/vo.mjs --plan       # budgets vs estimates, spends nothing
//   FAL_KEY=… node story/vo.mjs    # generate what's missing + fit-check
//   FAL_KEY=… node story/vo.mjs --force
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const GRID = JSON.parse(readFileSync(path.join(dir, "..", "src", "story", "grid.json"), "utf8")).zlatan;
const FACTS = JSON.parse(readFileSync(path.join(dir, "..", "src", "story", "zlatan", "facts.json"), "utf8"));
const CACHE = path.join(dir, "vo-cache-zlatan");
const PUB = path.join(dir, "..", "public", "promo", "vo-story");
const MANIFEST = path.join(CACHE, "manifest.json");
const VO_JSON = path.join(dir, "..", "src", "story", "zlatan", "vo.json");
const MODEL = "https://fal.run/fal-ai/elevenlabs/tts/eleven-v3";
const FPS = 30;

export const VOICE = "Charlie";

const CHAPTER_BUDGET = (GRID.chapter - GRID.voPad) / FPS; // 5.40s

// One line per chapter, keyed `ch-<chapter.key>`; two for the payoff. The
// numbers spoken here are the gate's computed numbers, re-read from
// facts.json below so a recount can never leave a stale spoken number behind.
const A = FACTS.ages;
const T = FACTS.totals;
export const LINES = [
  { key: "ch-malmo", text: "Malmö. Nineteen ninety-nine. A teenager gets his first season in the top flight." },
  { key: "ch-ajax", text: "Ajax pay a club record for him. Two league titles follow." },
  { key: "ch-juventus", text: "Juventus. Two scudetti. Then Calciopoli wipes both off the record." },
  { key: "ch-inter", text: "Inter. Three titles in a row. Top scorer in the third." },
  { key: "ch-barcelona", text: "Barcelona pay forty-six million plus Eto'o. One title, then he's gone." },
  { key: "ch-milan1", text: "Milan. Scudetto in year one." },
  { key: "ch-psg", text: "Paris. Four seasons, four titles." },
  { key: "ch-manutd", text: "Manchester. United win the Europa League. He watches the final on a wrecked knee." },
  { key: "ch-galaxy", text: "Los Angeles. His debut: forty yards out, then the winner." },
  { key: "ch-milan2", text: `Back to Milan at ${words(A["milan2.join"])}. Champion again at ${words(A["milan2.title"])}.` },
  { key: "ch-retire", text: `Retires at ${words(A["retire.retire"])}.` },
  { key: "pay-a", text: `${cap(words(T.titles))} league titles in ${words(T.countries.length)} countries and ${words(T.championsLeague)} Champions Leagues.` },
  { key: "pay-b", text: "Best player never to win it? Or the reason he never did?" },
];

function words(n) {
  const W = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
  const TENS = ["", "", "twenty", "thirty", "forty", "fifty"];
  if (n < 20) return W[n];
  return TENS[Math.floor(n / 10)] + (n % 10 ? "-" + W[n % 10] : "");
}
function cap(s) {
  return s[0].toUpperCase() + s.slice(1);
}

// key → budget (seconds), straight from the grid
const BUDGETS = new Map();
for (const c of FACTS.chapters) BUDGETS.set(`ch-${c.key}`, CHAPTER_BUDGET);
for (const cue of GRID.payoffCues) BUDGETS.set(cue.key, cue.budget);

const estimate = (text) => {
  const w = text.split(/\s+/).length;
  const boundaries = (text.match(/[.!?—:]+/g) ?? []).length;
  const commas = (text.match(/,/g) ?? []).length;
  const caps = (text.match(/\b[A-Z]{2,}\b/g) ?? []).length;
  return w * 0.16 + boundaries * 0.93 + commas * 0.9 + caps * 0.3;
};

const key = () => process.env.FAL_KEY || process.env.FAL_API_KEY || "";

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
  return out;
};

const generate = async (line) => {
  const k = key();
  if (!k) throw new Error(`VO cache miss for "${line.key}" and no FAL_KEY set — cannot generate.`);
  const res = await fetch(MODEL, {
    method: "POST",
    headers: { Authorization: `Key ${k}`, "Content-Type": "application/json" },
    body: JSON.stringify({ text: line.text, voice: VOICE, stability: 0.4, timestamps: true }),
  });
  if (!res.ok) throw new Error(`fal ${res.status} for "${line.key}": ${await res.text()}`);
  const json = await res.json();
  const audio = await fetch(json.audio.url);
  if (!audio.ok) throw new Error(`audio download ${audio.status} for "${line.key}"`);
  mkdirSync(CACHE, { recursive: true });
  writeFileSync(path.join(CACHE, `${line.key}.mp3`), Buffer.from(await audio.arrayBuffer()));
  const ws = wordsFrom(json.timestamps);
  return { key: line.key, text: line.text, dur: ws.length > 0 ? ws[ws.length - 1].t1 : 0, words: ws };
};

const loadManifest = () => (existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, "utf8")) : { voice: VOICE, lines: [] });

const mirror = (manifest) => {
  mkdirSync(PUB, { recursive: true });
  for (const l of manifest.lines) {
    const src = path.join(CACHE, `${l.key}.mp3`);
    if (existsSync(src)) copyFileSync(src, path.join(PUB, `${l.key}.mp3`));
  }
  writeFileSync(VO_JSON, JSON.stringify(manifest, null, 1));
};

const main = async () => {
  const plan = process.argv.includes("--plan");
  const force = process.argv.includes("--force");

  const scripted = new Set(LINES.map((l) => l.key));
  const scheduled = new Set(BUDGETS.keys());
  const unscheduled = [...scripted].filter((k) => !scheduled.has(k));
  const unscripted = [...scheduled].filter((k) => !scripted.has(k));
  if (unscheduled.length || unscripted.length) {
    throw new Error(`story/vo: script/facts mismatch.\n` + (unscheduled.length ? `  scripted but no chapter/cue: ${unscheduled.join(", ")}\n` : "") + (unscripted.length ? `  chapter/cue with no line: ${unscripted.join(", ")}` : ""));
  }

  if (plan) {
    console.log(`${"key".padEnd(14)} ${"budget".padStart(6)} ${"est".padStart(6)}  text`);
    for (const l of LINES) {
      const b = BUDGETS.get(l.key);
      const e = estimate(l.text);
      console.log(`${l.key.padEnd(14)} ${b.toFixed(2).padStart(6)} ${e.toFixed(2).padStart(6)}  ${l.text}${e > b ? "  ⚠ OVER-ESTIMATE" : ""}`);
    }
    return;
  }

  const manifest = loadManifest();
  const byKey = new Map(manifest.lines.map((l) => [l.key, l]));
  for (const line of LINES) {
    const cached = byKey.get(line.key);
    if (!force && cached && cached.text === line.text && existsSync(path.join(CACHE, `${line.key}.mp3`))) continue;
    console.log(`voicing ${line.key} …`);
    byKey.set(line.key, await generate(line));
  }
  const out = { voice: VOICE, lines: LINES.map((l) => byKey.get(l.key)).filter(Boolean) };
  mkdirSync(CACHE, { recursive: true });
  writeFileSync(MANIFEST, JSON.stringify(out, null, 1));

  const over = [];
  for (const l of out.lines) {
    const b = BUDGETS.get(l.key);
    console.log(`  ${l.key.padEnd(14)} ${l.dur.toFixed(2)}s / ${b.toFixed(2)}s  ${l.dur > b ? "OVER" : "ok"}`);
    if (l.dur > b) over.push({ ...l, budget: b });
  }
  if (over.length > 0) {
    throw new Error(`story/vo: ${over.length} line(s) overrun their slot — shorten the LINE:\n` + over.map((l) => `  ${l.key}: ${l.dur.toFixed(2)}s in ${l.budget.toFixed(2)}s "${l.text}"`).join("\n"));
  }
  mirror(out);
  console.log(`\n${out.lines.length} lines cached, mirrored to public/promo/vo-story/ + vo.json manifest.`);
};

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
