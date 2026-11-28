// DID HE PLAY THERE? — ten yes/no cards: "THIERRY HENRY · EVER PLAYED FOR
// JUVENTUS?" Easy → impossible; the last card is always a YES nobody
// remembers (a loan or a season or less at a giant). Fact gate per card:
//   YES ⇔ football_career_paths.json has the club AND Wikidata P54 has the
//         club's senior QID AND the Wikipedia infobox senior clubs resolve to
//         that QID (all three agree).
//   NO  ⇔ none of the three shows the club at ANY level (youth/B sides
//         included — a NO must be clean everywhere).
// Spelling: card name = Wikidata English label = enwiki title (older-dob-cache).
// The receipt on a YES is the infobox years (+ LOAN when the infobox or the
// career file says loan).
//
//   node lab/didhe-facts.mjs --edition eN [--seed N]  # build + gate → src/lab/didhe/facts.json
//   node lab/didhe-facts.mjs           # re-gate facts.json
//   node lab/didhe-facts.mjs --check   # offline re-gate from the caches
//
// Players rest for REST editions (lab/editions/didhe-used.json, run order).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CARDS, CHECK, CLUBS, CLUB_COUNTRY, assertClubs, dataClubs, isFootballer, resolveInfobox, resolvePlayer, span, wdAnyLevel, wdSenior, wpAnyLevel, wpSenior } from "./tests-wiki.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(dir, "..", "src", "lab", "didhe", "facts.json");
const USED = path.join(dir, "editions", "didhe-used.json");
const OLDER = JSON.parse(readFileSync(path.join(dir, "older-dob-cache.json"), "utf8"));
const arg = (k) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : null);
const REST = 4;

const spellingOk = (name) => {
  const c = OLDER[name];
  return Boolean(c?.qid && c.label === name && c.wikipedia?.title === name);
};
// the country of a career-file club, through the CLUBS table only
const countryOfData = (clubName) => {
  const k = Object.keys(CLUBS).find((key) => CLUBS[key].data === clubName);
  return k ? CLUB_COUNTRY[k] : null;
};
const seasons = (rows) => rows.reduce((a, c) => {
  const s = span(c.years);
  return a + (s ? Math.min(s.to === 9999 ? 2026 : s.to, 2026) - s.from + (s.to === s.from ? 1 : 0) : 0);
}, 0);

// the three-source verdict for one (player, club): {answer, receipt} or a string problem
const judge = async (name, key) => {
  const club = CLUBS[key];
  const P = await resolvePlayer(name, { qid: OLDER[name].qid });
  if (!isFootballer(P)) return `Wikidata ${P.qid} is "${P.description}"`;
  const IB = await resolveInfobox(P);
  const dc = dataClubs(name);
  if (!dc) return "not exactly one career-paths entry";
  const dY = dc.filter((c) => c.name === club.data);
  const wY = wdSenior(P, club);
  const pY = wpSenior(IB, club);
  const dAny = dc.some((c) => club.re.test(c.name));
  const wAny = wdAnyLevel(P, club);
  const pAny = wpAnyLevel(IB, club);
  const ref = { qid: P.qid, wikidata: P.ref, wikipedia: IB.ref };
  if (dY.length && wY.length && pY.length) {
    const loan = pY.some((c) => c.loan) || dY.some((c) => c.loan);
    const years = pY.map((c) => c.years).filter(Boolean).join(", ");
    return { answer: "YES", loan, years, seasons: seasons(pY), ...ref };
  }
  if (!dAny && !wAny.length && !pAny.length) return { answer: "NO", ...ref, played: IB.clubs.map((c) => c.target).filter(Boolean) };
  return `sources disagree on ${club.show} — data ${dY.length ? "YES" : dAny ? "any-level" : "NO"}, wikidata ${wY.length ? "YES" : wAny.length ? "any-level" : "NO"}, wikipedia ${pY.length ? "YES" : pAny.length ? "any-level" : "NO"}`;
};

const assertFacts = async (f) => {
  const probs = await assertClubs([...new Set(f.rounds.map((r) => r.club.key))]);
  if (probs.length) throw new Error(probs.join("; "));
  if (f.rounds.length !== 10 || new Set(f.rounds.map((r) => r.name)).size !== 10) throw new Error("need ten distinct players");
  if (f.rounds[9].answer !== "YES") throw new Error("the last card must be a YES");
  const yes = f.rounds.filter((r) => r.answer === "YES").length;
  if (yes < 4 || yes > 6) throw new Error(`${yes} YES of 10 — keep it 4–6`);
  for (const r of f.rounds) {
    if (!spellingOk(r.name)) throw new Error(`card ${r.n}: "${r.name}" spelling not double-sourced`);
    const v = await judge(r.name, r.club.key);
    if (typeof v === "string") throw new Error(`card ${r.n}: ${r.name} — ${v}`);
    if (v.answer !== r.answer) throw new Error(`card ${r.n}: ${r.name} × ${r.club.show} is ${v.answer}, facts say ${r.answer}`);
    if (r.answer === "YES" && r.receipt !== receiptOf(v)) throw new Error(`card ${r.n}: receipt "${r.receipt}" ≠ "${receiptOf(v)}"`);
  }
  return true;
};
const receiptOf = (v) => (v.answer === "NO" ? "NEVER" : `${v.years.replace(/-/g, "–")}${v.loan ? " · LOAN" : ""}`);

const edition = arg("--edition");
if (!edition) {
  const f = JSON.parse(readFileSync(OUT, "utf8"));
  await assertFacts(f);
  console.log(`didhe ${CHECK ? "--check" : "re-gate"}: ${f.edition} OK — ${f.rounds.map((r) => `${r.name}/${r.club.show}=${r.answer}`).join(", ")}`);
  process.exit(0);
}

let seed = Number(arg("--seed") ?? Number(edition.slice(1)) * 4241);
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const shuffle = (xs) => xs.map((x) => [rand(), x]).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
const usedLog = existsSync(USED) ? JSON.parse(readFileSync(USED, "utf8")) : [];
const resting = new Set(usedLog.slice(-REST).flatMap((e) => e.names));

// offline candidates per player: clubs the career file says YES (exact) or
// cleanly NO (no any-level spelling), from the CLUBS table
const POOL = CARDS.filter((c) => c.fameRank <= 300 && spellingOk(c.name) && dataClubs(c.name) && !resting.has(c.name)).map((c) => {
  const dc = dataClubs(c.name);
  const yes = Object.keys(CLUBS).filter((k) => dc.some((d) => d.name === CLUBS[k].data));
  const countries = new Set(dc.map((d) => countryOfData(d.name)).filter(Boolean));
  // a tempting NO: a giant in a league he played in
  const no = Object.keys(CLUBS).filter((k) => !dc.some((d) => CLUBS[k].re.test(d.name)) && countries.has(CLUB_COUNTRY[k]));
  return { ...c, yes, no, dc };
});

// card plan: [tier, answer, fame cap, YES stint rule]
// EASY YES = a long spell (≥3 seasons); MEDIUM YES = ≤2 seasons;
// HARD / IMPOSSIBLE YES = a loan or a single season.
const PATTERNS = [
  ["YES", "NO", "NO", "YES", "NO", "YES", "NO", "YES", "NO"],
  ["NO", "YES", "NO", "NO", "YES", "YES", "NO", "NO", "YES"],
  ["YES", "NO", "YES", "NO", "NO", "YES", "YES", "NO", "NO"],
  ["NO", "YES", "YES", "NO", "YES", "NO", "NO", "YES", "NO"],
];
const answers = [...PATTERNS[Math.floor(rand() * PATTERNS.length)], "YES"];
const tierOf = (n) => (n <= 3 ? "EASY" : n <= 6 ? "MEDIUM" : n <= 9 ? "HARD" : "IMPOSSIBLE");
const FAME = { EASY: 70, MEDIUM: 160, HARD: 300, IMPOSSIBLE: 140 };
const stintOk = (tier, v) => (tier === "EASY" ? v.seasons >= 3 && !v.loan : tier === "MEDIUM" ? v.seasons <= 2 : tier === "HARD" ? v.loan || v.seasons <= 1 : v.seasons <= 1);

const taken = new Set();
const clubUse = {};
const rounds = [];
for (let i = 0; i < 10; i++) {
  const n = i + 1;
  const tier = tierOf(n);
  const want = answers[i];
  const lo = tier === "HARD" ? 100 : tier === "MEDIUM" ? 40 : 1;
  const cands = shuffle(POOL.filter((c) => c.fameRank >= lo && c.fameRank <= FAME[tier] && !taken.has(c.name)));
  let card = null;
  for (const c of cands) {
    const clubs = shuffle(want === "YES" ? c.yes : c.no).filter((k) => (clubUse[k] ?? 0) < 2);
    for (const key of clubs) {
      const v = await judge(c.name, key);
      if (typeof v === "string") {
        console.log(`  · skip ${c.name} × ${CLUBS[key].show}: ${v}`);
        continue;
      }
      if (v.answer !== want) continue;
      if (want === "YES" && !stintOk(tier, v)) continue;
      card = { c, key, v };
      break;
    }
    if (card) break;
  }
  if (!card) throw new Error(`no gated ${want} card for ${tier} (card ${n})`);
  const { c, key, v } = card;
  taken.add(c.name);
  clubUse[key] = (clubUse[key] ?? 0) + 1;
  const club = CLUBS[key];
  rounds.push({ n, tier, name: c.name, show: c.name.toUpperCase(), nation: c.nation, fameRank: c.fameRank, club: { key, show: club.show, bg: club.bg, fg: club.fg }, answer: v.answer, receipt: receiptOf(v), qid: v.qid, wikidata: v.wikidata, wikipedia: v.wikipedia });
  console.log(`  C${n} ${tier.padEnd(10)} ${c.name.padEnd(24)} × ${club.show.padEnd(12)} ${v.answer} ${receiptOf(v)}`);
}
const facts = {
  _doc: "DID HE PLAY THERE? — YES = career paths + Wikidata P54 + Wikipedia infobox all show the senior club; NO = none of the three shows it at any level. Built by lab/didhe-facts.mjs.",
  edition,
  rounds,
};
await assertFacts(facts);
writeFileSync(OUT, JSON.stringify(facts, null, 1));
writeFileSync(USED, JSON.stringify([...usedLog.filter((e) => e.edition !== edition), { edition, names: rounds.map((r) => r.name) }], null, 1));
console.log(`didhe ${edition}: 10 cards gated → ${OUT}`);
