// MISSING LETTERS: ONE CLUB — the Letters reel, but all ten names played for
// one club ("TEN ARSENAL PLAYERS"). Same board, same ramp, same renderer
// (src/lab/letters/MissingLetters.tsx → LabOneClub). Fact gate, per player:
//   spelling — card name = Wikidata English label = enwiki title (older-dob-cache);
//   clue     — the nation shown is a live Wikidata P1532 value;
//   club     — football_career_paths.json has the club AND Wikidata P54 has the
//              club's senior QID AND the Wikipedia infobox senior clubs resolve
//              to that QID (the Guess Who "PLAYED FOR X? YES" rule, all three).
// The ramp is fame WITHIN the club's gated pool: the top third is EASY, the
// bottom third HARD, and the IMPOSSIBLE round hides the initials too.
//
//   node lab/oneclub-facts.mjs --edition eN [--club arsenal] [--seed N]  # build + gate → src/lab/oneclub/facts.json
//   node lab/oneclub-facts.mjs            # re-assert facts.json (online if a cache is cold)
//   node lab/oneclub-facts.mjs --check    # offline re-assert
//
// Clubs rotate in CLUB_ORDER (lab/editions/oneclub-used.json is the run log).
// Names picked here are appended to letters-used.json, so the daily Letters
// reel rests them too, and the last 30 daily Letters names are kept out.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CARDS, CHECK, CLUBS, assertClubs, dataClubs, isFootballer, resolveInfobox, resolvePlayer, wdSenior, wpSenior } from "./tests-wiki.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(dir, "..", "src", "lab", "oneclub", "facts.json");
const EDITIONS = path.join(dir, "editions");
const USED = path.join(EDITIONS, "oneclub-used.json");
const LETTERS_USED = path.join(EDITIONS, "letters-used.json");
const OLDER = JSON.parse(readFileSync(path.join(dir, "older-dob-cache.json"), "utf8"));
const arg = (k) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : null);

// big fan bases first; every club here has ≥ 22 offline candidates
export const CLUB_ORDER = ["arsenal", "manutd", "barcelona", "realmadrid", "chelsea", "juventus", "liverpool", "bayern", "milan", "inter", "mancity"];
const NATION_ALIAS = { "Ivory Coast": ["Ivory Coast", "Côte d'Ivoire"], "Czech Republic": ["Czech Republic", "Czechia"], Netherlands: ["Netherlands", "Kingdom of the Netherlands"] };
const nationOk = (nation, labels) => (NATION_ALIAS[nation] ?? [nation]).some((n) => labels.includes(n));
const spellingOk = (name) => {
  const c = OLDER[name];
  return Boolean(c?.qid && c.label === name && c.wikipedia?.title === name);
};

// online (or cached) three-source club check + nation clue for one name
const gatePlayer = async (name, club, nation) => {
  const P = await resolvePlayer(name, { qid: OLDER[name].qid });
  if (!isFootballer(P)) return `Wikidata ${P.qid} is "${P.description}"`;
  const IB = await resolveInfobox(P);
  const dc = dataClubs(name);
  if (!dc?.some((c) => c.name === club.data)) return "career paths: club missing";
  const wd = wdSenior(P, club);
  const wp = wpSenior(IB, club);
  if (!wd.length) return `Wikidata P54 has no ${club.qid}`;
  if (!wp.length) return `Wikipedia infobox has no ${club.qid}`;
  const sport = P.sportNation.length ? P.sportNation : P.citizenship;
  if (!nationOk(nation, sport)) return `nation ${nation} not in Wikidata ${JSON.stringify(sport)}`;
  return { qid: P.qid, wikidata: P.ref, wikipedia: IB.ref, years: wp.map((c) => c.years).join(", ") };
};

const assertFacts = async (f) => {
  const club = CLUBS[f.club.key];
  const probs = await assertClubs([f.club.key]);
  if (probs.length) throw new Error(probs.join("; "));
  if (f.rounds.length !== 10 || new Set(f.rounds.map((r) => r.name)).size !== 10) throw new Error("need ten distinct names");
  for (const r of f.rounds) {
    if (!spellingOk(r.name)) throw new Error(`round ${r.n}: "${r.name}" spelling not double-sourced`);
    const g = await gatePlayer(r.name, club, r.nation);
    if (typeof g === "string") throw new Error(`round ${r.n}: ${r.name} — ${g}`);
    const shown = r.words.map((w) => w.map((t) => t.c).join("")).join(" ");
    if (shown !== r.name.toUpperCase()) throw new Error(`round ${r.n}: tiles spell "${shown}", not "${r.name.toUpperCase()}"`);
    if (!r.words.flat().some((t) => t.hide)) throw new Error(`round ${r.n}: nothing hidden`);
  }
  return true;
};

const edition = arg("--edition");
if (!edition) {
  const f = JSON.parse(readFileSync(OUT, "utf8"));
  await assertFacts(f);
  console.log(`oneclub ${CHECK ? "--check" : "re-gate"}: ${f.edition} ${f.club.show} OK — ${f.rounds.map((r) => `${r.name} (${r.nation})`).join(", ")}`);
  process.exit(0);
}

const usedLog = existsSync(USED) ? JSON.parse(readFileSync(USED, "utf8")) : [];
const key = arg("--club") ?? CLUB_ORDER[(Number(edition.slice(1)) - 1) % CLUB_ORDER.length];
const club = CLUBS[key];
if (!club) throw new Error(`unknown club ${key} (${Object.keys(CLUBS).join(", ")})`);
const probs = await assertClubs([key]);
if (probs.length) throw new Error(probs.join("; "));

let seed = Number(arg("--seed") ?? Number(edition.slice(1)) * 6007);
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const lettersLog = existsSync(LETTERS_USED) ? JSON.parse(readFileSync(LETTERS_USED, "utf8")) : [];
const resting = new Set(lettersLog.slice(-30));
// the same club's previous edition rests too
const lastSameClub = [...usedLog].reverse().find((e) => e.club === key);
for (const n of lastSameClub?.names ?? []) resting.add(n);

const pool = CARDS.filter((c) => spellingOk(c.name) && c.name.replace(/[^\p{L}]/gu, "").length >= 5 && dataClubs(c.name)?.some((k) => k.name === club.data)).sort((a, b) => a.fameRank - b.fameRank);
const fresh = pool.filter((c) => !resting.has(c.name));
if (fresh.length < 14) throw new Error(`${club.show}: only ${fresh.length} rested candidates`);
const third = Math.ceil(fresh.length / 3);
const BANDS = { EASY: fresh.slice(0, third), MEDIUM: fresh.slice(third, 2 * third), HARD: fresh.slice(2 * third) };
// [band, share hidden, initials shown, label]
const TIERS = [
  ...Array(3).fill(["EASY", 0.34, true, "EASY"]),
  ...Array(3).fill(["MEDIUM", 0.48, true, "MEDIUM"]),
  ...Array(3).fill(["HARD", 0.6, true, "HARD"]),
  ["MEDIUM", 0.72, false, "IMPOSSIBLE"],
];
const taken = new Set();
const rounds = [];
for (const [i, [band, share, first, label]] of TIERS.entries()) {
  // a band that runs dry borrows from the next one down, never upward
  const order = band === "EASY" ? ["EASY", "MEDIUM"] : band === "MEDIUM" ? ["MEDIUM", "HARD"] : ["HARD", "MEDIUM"];
  let pick = null;
  let gate = null;
  for (const b of order) {
    const cands = BANDS[b].filter((c) => !taken.has(c.name)).sort(() => rand() - 0.5);
    for (const c of cands) {
      const g = await gatePlayer(c.name, club, c.nation);
      if (typeof g !== "string") {
        pick = c;
        gate = g;
        break;
      }
      console.log(`  · skip ${c.name}: ${g}`);
      taken.add(c.name); // never retried this edition
    }
    if (pick) break;
  }
  if (!pick) throw new Error(`${club.show}: no gated player for round ${i + 1} (${label})`);
  taken.add(pick.name);
  const up = pick.name.toUpperCase();
  const letters = [...up].map((c, k) => ({ c, k })).filter((t) => /\p{L}/u.test(t.c));
  const wordStart = new Set([0, ...[...up].flatMap((c, k) => (/[\s-]/.test(c) ? [k + 1] : []))]);
  const keep = new Set(first ? [...wordStart] : []);
  const n = Math.max(2, Math.round(letters.length * share));
  const hideable = letters.filter((t) => !keep.has(t.k)).sort(() => rand() - 0.5);
  const hidden = new Set(hideable.slice(0, n).map((t) => t.k));
  const words = up.split(" ").map((w, wi, arr) => {
    const off = arr.slice(0, wi).reduce((a, x) => a + x.length + 1, 0);
    return [...w].map((c, k) => ({ c, hide: hidden.has(off + k) }));
  });
  rounds.push({ n: i + 1, tier: label, name: pick.name, nation: pick.nation, fameRank: pick.fameRank, ...gate, words });
}
const facts = {
  _doc: "MISSING LETTERS: ONE CLUB — spelling = Wikidata label = enwiki title; nation = Wikidata P1532; club = career paths + Wikidata P54 + Wikipedia infobox (all three). Built by lab/oneclub-facts.mjs.",
  edition,
  club: { key, show: club.show, bg: club.bg, fg: club.fg },
  rounds,
};
await assertFacts(facts);
writeFileSync(OUT, JSON.stringify(facts, null, 1));
writeFileSync(USED, JSON.stringify([...usedLog.filter((e) => e.edition !== edition), { edition, club: key, names: rounds.map((r) => r.name) }], null, 1));
const picked = new Set(rounds.map((r) => r.name));
writeFileSync(LETTERS_USED, JSON.stringify([...lettersLog.filter((n) => !picked.has(n)), ...picked], null, 1));
for (const r of rounds) console.log(`  R${r.n} ${r.tier.padEnd(10)} ${r.words.map((w) => w.map((t) => (t.hide ? "_" : t.c)).join("")).join(" ").padEnd(28)} ${r.name} · ${r.nation} · ${r.years}`);
console.log(`oneclub ${edition}: ${club.show}, 10 rounds gated → ${OUT}`);
