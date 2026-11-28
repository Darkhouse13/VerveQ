// Keeps the VerveQ feed queue topped up without anyone running anything.
//
//   node tools/social/autofill.mjs [--dry] [--days 7]
//
// Run daily by the systemd user timer `verveq-social-autofill` (see
// tools/social/systemd/). Rendering needs Remotion, Chrome and the rendered
// ladder reels, all of which live on this machine — the server only
// publishes. So this job runs HERE and pushes to the box.
//
// The feed (owner, 2026-09-25): FOUR reels a day — reel1 08:30, reel2 12:30,
// reel3 17:30, reel4 20:30. Quiz cards and the daily carousel are retired;
// the weekly Sunday carousel was retired too (owner, 2026-09-28 — 23 and 45
// views against 2K+ for every reel). The ladder and SPOT THE IMPOSTER were
// retired 2026-09-30 (owner: both milked to the max; WHO'S OLDER drew 16K).
// 2026-10-10 (owner): MISSING LETTERS swaps places with WHO'S OLDER — it hit
// 10K views as a test while Who's Older settled at 2–5K ("losing grip").
// 2026-10-13 (owner): three a day was too much — MISSING LETTERS drops to two,
// WHO'S OLDER keeps one (it feeds the bio link), and the test slot runs daily
// so GUESS WHO (10.1K, one run) and MISSING CLUB (5.6K, one run) get reruns.
// WHICH CLUB IS OLDER is dropped (2.2K over two runs).
//   08:30 20:30  MISSING LETTERS, a fresh edition each time
//                (lab/letters-facts.mjs gate → lab/letters-render.mjs)
//   12:30        WHO'S OLDER (lab/older-generate.mjs → lab/concept-render.mjs)
//   17:30        a new-concept TEST, least-tested family first
//                (out/concepts/test-*/ not yet queued; Who's Older if none)
// 2026-10-31 (per-platform roster, owner gave a free hand): YouTube showed
// only ONE Short a day getting pushed (identical titles, 4 uploads/day on a
// 2-subscriber channel), so reel4 skips YouTube and every Short gets its own
// title (dress()). The test slot rotates new short formats built for
// Shorts/FB as well as IG: FIND HIM (15s), STOP ON HIM (8s loop), CAREER PATH.
// The FB-only daily card ends with its 2-week test (0–1 views per card).
// 2026-11-27 (owner, the "lighter" plan): THREE reels a day. The 20:30
// letters reel is dropped (08:30 letters beat it on 32 of 45 days); FIND HIM
// and STOP ON HIM are retired (5–8 s watch time); the 17:30 slot alternates
// GUESS WHO and CAREER PATH, both generated fresh like letters/older so the
// slot never runs dry; Who's Older skips YouTube (Shorts median ~9 views).
// The queue runs 28 days ahead so the desktop only needs to be on now and then.
//   08:30  MISSING LETTERS   12:30  WHO'S OLDER (IG + FB)
//   17:30  GUESS WHO / CAREER PATH, alternating by day
// 2026-11-28 (owner): the two new formats from the lighter-plan review go
// into the 17:30 rotation — MISSING LETTERS: ONE CLUB and DID HE PLAY THERE?
// A four-day cycle: ONE CLUB · GUESS WHO · DID HE PLAY THERE? · CAREER PATH.
// tests.json holds each test's status and promote/kill rule; a killed test's
// day falls back to Guess Who.
// Every step is idempotent: a filled slot is never refilled, so a missed day
// (machine off) is simply caught up on the next run.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "../..");
const FACTORY = join(REPO, "tools/content-factory");
const QUEUE = join(FACTORY, "out/social");
const CONCEPTS = join(FACTORY, "out/concepts");
const EDITIONS = join(FACTORY, "lab/editions");
const LEDGER = join(HERE, "reels-queued.json");
const dry = process.argv.includes("--dry");
const DAYS = process.argv.includes("--days") ? Number(process.argv[process.argv.indexOf("--days") + 1]) : 7;

const DAY = 86_400_000;
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const log = (m) => console.log(`${new Date().toISOString()} [autofill] ${m}`);
const run = (cmd, args, cwd) => {
  log(`$ ${cmd} ${args.join(" ")}`);
  if (dry) return true;
  const r = spawnSync(cmd, args, { cwd, stdio: "inherit" });
  return r.status === 0;
};
const must = (cmd, args, cwd) => {
  if (!run(cmd, args, cwd)) throw new Error(`${cmd} ${args.join(" ")} failed`);
};

const ledger = existsSync(LEDGER) ? JSON.parse(readFileSync(LEDGER, "utf8")) : {};
// per-platform dressing of a queued post: a unique YouTube title, and which
// platforms carry the slot
const TITLES = {
  letters: [
    (n) => `Name these 10 footballers from missing letters 🔤 #${n}`,
    (n) => `Missing letters: can you get 10/10 footballers? #${n}`,
    (n) => `Guess the footballer from the missing letters ⚽ (No. ${n})`,
  ],
  older: [
    (n) => `Who's older? 10 footballer duels, the gap shrinks every round #${n}`,
    (n) => `Who's older? Can you get a 10/10 streak? ⚽ #${n}`,
    (n) => `Footballer age quiz: pick the older one (No. ${n})`,
  ],
  guesswho: [
    (n) => `Guess Who? Football edition — 9 players, 6 questions (No. ${n})`,
    (n) => `Guess the footballer in 6 yes/no questions ⚽ (No. ${n})`,
  ],
  oneclub: [
    (n) => `Missing letters: 10 players from ONE club ⚽ (No. ${n})`,
    (n) => `Name 10 players from the same club, missing letters 🔤 #${n}`,
  ],
  didhe: [
    (n) => `Did he play there? 10 footballers, yes or no ⚽ (No. ${n})`,
    (n) => `Did he ever play for them? Football yes/no quiz #${n}`,
  ],
  careerpath: [
    (n) => `Name the footballer from his career path ⚽ 6 rounds, loans included (No. ${n})`,
    (n) => `Career path quiz: name all 6 footballers 🧭 (No. ${n})`,
  ],
};
const PLATFORMS = { reel2: ["instagram", "facebook"], reel4: ["instagram", "facebook"] };
const dress = (date, slot, concept, ed, dir) => {
  if (dry) return;
  const f = join(QUEUE, date, slot, "post.json");
  if (!existsSync(f)) return;
  const meta = JSON.parse(readFileSync(f, "utf8"));
  const n = Number(String(ed || "").replace(/^e/, "")) || 0;
  const tt = dir && join(CONCEPTS, dir, "youtube-title.txt");
  if (tt && existsSync(tt)) meta.youtubeTitle = `${readFileSync(tt, "utf8").trim()} #shorts`.slice(0, 100);
  else if (TITLES[concept]) meta.youtubeTitle = `${TITLES[concept][n % TITLES[concept].length](n)} #shorts`.slice(0, 100);
  if (PLATFORMS[slot]) meta.platforms = PLATFORMS[slot];
  writeFileSync(f, JSON.stringify(meta, null, 2) + "\n");
};
const saveLedger = () => !dry && writeFileSync(LEDGER, JSON.stringify(ledger, null, 2) + "\n");

// which folders fill each reel time (legacy names still count)
const SLOT_ALIASES = { reel1: ["reel1"], reel2: ["reel2", "ladder"], reel3: ["reel3"], reel4: ["reel4", "concept"] };
const filled = (date, slot) => SLOT_ALIASES[slot].some((s) => existsSync(join(QUEUE, date, s, "post.json")));

// how each main format is generated, rendered and found on disk
const FORMATS = {
  older: {
    gen: (ed, seed) => ["lab/older-generate.mjs", ed, "--seed", seed],
    render: (ed) => ["lab/concept-render.mjs", "older", ed],
    dir: (ed) => `older-${ed}`,
    slug: "lab-older",
    editions: () => readdirSync(EDITIONS).map((f) => f.match(/^older-e(\d+)\.json$/)?.[1]),
  },
  letters: {
    gen: (ed, seed) => ["lab/letters-facts.mjs", "--edition", ed, "--seed", seed],
    render: (ed) => ["lab/letters-render.mjs", ed],
    dir: (ed) => `test-letters-${ed}`,
    slug: "lab-letters",
    editions: () => readdirSync(CONCEPTS).map((d) => d.match(/^test-letters-e(\d+)$/)?.[1]),
  },
  guesswho: {
    gen: (ed, seed) => ["lab/guesswho-facts.mjs", "--edition", ed, "--seed", seed],
    render: (ed) => ["lab/guesswho-render.mjs", ed],
    dir: (ed) => `test-guesswho-${ed}`,
    slug: "lab-guesswho",
    editions: () => readdirSync(CONCEPTS).map((d) => d.match(/^test-guesswho-e(\d+)$/)?.[1]),
  },
  oneclub: {
    gen: (ed, seed) => ["lab/oneclub-facts.mjs", "--edition", ed, "--seed", seed],
    render: (ed) => ["lab/oneclub-render.mjs", ed],
    dir: (ed) => `test-oneclub-${ed}`,
    slug: "lab-oneclub",
    editions: () => readdirSync(CONCEPTS).map((d) => d.match(/^test-oneclub-e(\d+)$/)?.[1]),
    first: 1,
  },
  didhe: {
    gen: (ed, seed) => ["lab/didhe-facts.mjs", "--edition", ed, "--seed", seed],
    render: (ed) => ["lab/didhe-render.mjs", ed],
    dir: (ed) => `test-didhe-${ed}`,
    slug: "lab-didhe",
    editions: () => readdirSync(CONCEPTS).map((d) => d.match(/^test-didhe-e(\d+)$/)?.[1]),
    first: 1,
  },
  careerpath: {
    gen: (ed, seed) => ["lab/careerpath-facts.mjs", "--edition", ed, "--seed", seed],
    render: (ed) => ["lab/careerpath-render.mjs", ed],
    dir: (ed) => `test-careerpath-${ed}`,
    slug: "lab-careerpath",
    editions: () => readdirSync(CONCEPTS).map((d) => d.match(/^test-careerpath-e(\d+)$/)?.[1]),
  },
};
const nextEdition = (concept) => `e${Math.max(FORMATS[concept].first ? 0 : 3, ...FORMATS[concept].editions().filter(Boolean).map(Number)) + 1}`;
const TESTS = existsSync(join(HERE, "tests.json")) ? JSON.parse(readFileSync(join(HERE, "tests.json"), "utf8")) : {};
const live = (t) => ["testing", "promoted"].includes(TESTS[t]?.status);
// the 17:30 format for a date: ONE CLUB · GUESS WHO · DID HE · CAREER PATH
const thirdFor = (date) => {
  const k = Math.floor(Date.parse(date) / DAY) % 4;
  if (k === 0) return live("oneclub") ? "oneclub" : "guesswho";
  if (k === 2) return live("didhe") ? "didhe" : "guesswho";
  return k === 1 ? "guesswho" : "careerpath";
};
const queuedDirs = () => new Set(Object.values(ledger).map((v) => v.dir ?? (v.edition && FORMATS[v.concept]?.dir(v.edition))).filter(Boolean));
const rendered = (dir, slug) => {
  const mp4 = join(CONCEPTS, dir, `${slug}.mp4`);
  return existsSync(mp4) && existsSync(mp4.replace(/\.mp4$/, ".txt")) ? { mp4, txt: mp4.replace(/\.mp4$/, ".txt") } : null;
};
// Find Him / Stop On Him self-refill and the least-tested-family test picker
// were removed 2026-11-27: the test slot is now GUESS WHO / CAREER PATH.

// one fresh edition: generate (gate runs inside), render (gate + verify again).
// A rendered edition nobody has queued yet goes first.
const freshReel = (concept) => {
  const F = FORMATS[concept];
  const used = queuedDirs();
  const spare = F.editions().filter(Boolean).map(Number).sort((a, b) => a - b).map((n) => `e${n}`).find((ed) => !used.has(F.dir(ed)) && rendered(F.dir(ed), F.slug));
  if (spare) return { ed: spare, dir: F.dir(spare), ...rendered(F.dir(spare), F.slug) };
  for (let attempt = 0; attempt < 3; attempt++) {
    const ed = nextEdition(concept);
    if (!run("node", F.gen(ed, String(Date.now() % 100000 + attempt)), FACTORY)) continue;
    if (!run("node", F.render(ed), FACTORY)) continue;
    const r = rendered(F.dir(ed), F.slug);
    if (r) return { ed, dir: F.dir(ed), ...r };
  }
  return null;
};

const today = iso(Date.now());
const days = Array.from({ length: DAYS }, (_, i) => iso(Date.parse(today) + (i + 1) * DAY));
log(`filling ${days[0]} … ${days[days.length - 1]}`);

for (const date of days) {
  for (const slot of ["reel1", "reel2", "reel3"]) {
    if (filled(date, slot)) continue;
    const key = `${date}:${slot}`;
    const third = thirdFor(date);
    // a format that fails to build falls back to Guess Who / Career Path, then Who's Older
    const order = slot === "reel1" ? ["letters"] : slot === "reel2" ? ["older"] : [...new Set([third, "guesswho", "careerpath", "older"])];
    let reel = null;
    let concept = order[0];
    for (const c of order) {
      concept = c;
      reel = dry ? { ed: "(dry)", mp4: "", txt: "" } : freshReel(c);
      if (reel) break;
      log(`${key}: WARNING could not build a ${c} edition`);
    }
    if (!reel) {
      log(`${key}: WARNING slot left empty`);
      continue;
    }
    if (!dry) must("node", ["tools/social/queue.mjs", "add-reel", date, slot, reel.mp4, reel.txt], REPO);
    dress(date, slot, concept, reel.ed, null);
    ledger[key] = { concept, edition: reel.ed, dir: reel.dir };
    saveLedger();
  }
}

// FACEBOOK-ONLY daily card (owner, 2026-10-22): the day's first Who's Older
// pair as an image whose caption links to that day's game — a format Facebook
// can carry and Instagram can't. The reels keep going to both platforms.
for (const date of days) {
  if (date > "2026-11-05") continue; // test over: 0–1 views per card vs ~250 per FB reel
  if (existsSync(join(QUEUE, date, "fbdaily", "post.json"))) continue;
  must("node", ["app/scripts/fbDailyCard.mjs", "--date", date, "--out", join(QUEUE, date, "fbdaily")], REPO);
}

must("node", ["tools/social/queue.mjs", "push", today, days[days.length - 1]], REPO);
log("done");
