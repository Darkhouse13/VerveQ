// MISSING CLUB — "name the club we hid". Seven careers, every senior spell on
// screen INCLUDING LOANS (a loan line is part of the puzzle, not noise), one
// club blanked out. Tiers ramp from a marquee permanent move to a loan nobody
// remembers. Pool, fact gate and edition builder in one.
//
//   node lab/missingclub-facts.mjs --warm                 # resolve every pool player (slow, cached)
//   node lab/missingclub-facts.mjs --report               # offline: how many careers pass, and why not
//   node lab/missingclub-facts.mjs --edition e1 [--seed N] # build + gate → src/lab/missingclub/facts.json
//   node lab/missingclub-facts.mjs [--check]              # offline re-assert facts.json
//
// The gate (lab/tests-wiki.mjs sources), per career — EVERY row must pass or
// the player is out of the pool:
//   clubs + loan flag — the English Wikipedia infobox (reached through the
//       Wikidata enwiki sitelink, never a name search) is what is SHOWN, minus
//       B/reserve sides; app/convex/data/football_career_paths.json must hold
//       the same clubs with the same loan status, nothing more, nothing less
//       (token match on the linked article title / shown text), and the
//       spells must run in start-year order;
//   club identity — each infobox link resolves to a QID that is a
//       non-deprecated Wikidata P54 (member of sports team) value;
//   years — the infobox start year is within one year of a P54 start date for
//       that QID (season vs calendar), and a closed infobox span ends within
//       one year of a P54 end date for it (open = current club).
// So the club, the loan tag and the years on screen are each double-sourced.
// The hidden club must appear exactly once in the career (a repeat spell
// would give it away) and must not be a B/reserve side.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CARDS, PATHS, resolveInfobox, resolvePlayer, span } from "./tests-wiki.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(dir, "..", "src", "lab", "missingclub", "facts.json");
const USED = path.join(dir, "editions", "missingclub-used.json");
const OLDER = JSON.parse(readFileSync(path.join(dir, "older-dob-cache.json"), "utf8"));
const arg = (k) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : null);
const MAX_ROWS = 9;
const MIN_ROWS = 4;

// ── pool ─────────────────────────────────────────────────────────────────
const byName = new Map();
for (const p of PATHS) byName.set(p.answerName, [...(byName.get(p.answerName) ?? []), p]);
const POOL = CARDS.filter((c) => c.fameRank <= 250 && byName.get(c.name)?.length === 1 && OLDER[c.name]?.qid).sort((a, b) => a.fameRank - b.fameRank);
const appClubs = (name) => byName.get(name)[0].clubs.map((c) => (typeof c === "string" ? { name: c, loan: false } : { name: c.name, loan: Boolean(c.loan) }));

// club fame = how many app careers contain it (the hard tiers hide rare ones)
const FREQ = new Map();
for (const p of PATHS) for (const n of new Set(p.clubs.map((c) => (typeof c === "string" ? c : c.name)))) FREQ.set(n, (FREQ.get(n) ?? 0) + 1);

// ── name match ───────────────────────────────────────────────────────────
const STOP = new Set(["fc", "f", "c", "cf", "afc", "sc", "ac", "as", "ssc", "club", "de", "futbol", "football", "calcio", "sv", "vfl", "vfb", "tsg", "bv", "rc", "cd", "ca", "sl", "sporting"]);
const toks = (s) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .split(/\s+/)
    .filter((t) => t && !STOP.has(t));
const shown = (raw) => raw.replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$1 $2").replace(/[[\]]/g, "");
const nameMatch = (app, row) => {
  const want = toks(app);
  const have = new Set(toks(`${row.target ?? ""} ${shown(row.raw)}`));
  return want.length > 0 && want.every((t) => have.has(t));
};
// reserve sides end in B/C/II ("Sporting CP B", "AS Monaco FC II") or carry a name
const isReserve = (s) => s.split("|").some((x) => /\s(B|C|II|III)$/.test(x.trim()) || /Castilla|Atl[eè]tic|Reserves?|\bU-?\d\d\b|Primavera|Youth|\bJong\b/i.test(x));

// ── gate one career ──────────────────────────────────────────────────────
const yr = (d) => (d ? Number(String(d).slice(0, 4)) : null);
// The DISPLAYED career is the infobox's senior spells minus B/reserve sides
// (the app never lists those). The app agrees at club level rather than row
// level, because the two sources cut spells differently (the infobox keeps
// "Man Utd 1992–2003" whole around a Preston loan, the app splits it): every
// displayed club must be in the app career with the same loan status, and
// every app club must be on screen — nothing added, nothing dropped.
export const gateCareer = (name, P, IB) => {
  const why = [];
  const app = appClubs(name);
  const wp = IB.clubs.filter((c) => !isReserve(`${c.target ?? ""}|${shown(c.raw).replace(/\(loan\)|→/g, "")}`));
  const p54 = P.p54.filter((t) => String(t.rank).toLowerCase() !== "deprecated");
  const matched = new Set();
  const rows = wp.map((w, i) => {
    const hits = app.map((a, j) => ({ a, j })).filter(({ a }) => nameMatch(a.name, w));
    if (!hits.length) why.push(`row ${i + 1}: infobox "${w.target ?? w.raw}" not in app career ${app.map((c) => c.name).join(" > ")}`);
    const same = hits.filter(({ a }) => a.loan === w.loan);
    if (hits.length && !same.length) why.push(`row ${i + 1} ${hits[0].a.name}: loan infobox=${w.loan} but app has it only as loan=${hits[0].a.loan}`);
    same.forEach(({ j }) => matched.add(j));
    const a = (same[0] ?? hits[0])?.a ?? { name: w.target ?? w.raw, loan: w.loan };
    if (!w.qid) why.push(`row ${i + 1} ${a.name}: infobox link has no QID`);
    const st = p54.filter((t) => t.qid === w.qid);
    if (w.qid && !st.length) why.push(`row ${i + 1} ${a.name}: ${w.qid} not in Wikidata P54`);
    const s = span(w.years);
    if (!s) why.push(`row ${i + 1} ${a.name}: infobox years "${w.years}" unreadable`);
    else if (st.length) {
      if (!st.some((t) => t.start && Math.abs(Number(t.start) - s.from) <= 1)) why.push(`row ${i + 1} ${a.name}: start ${s.from} vs P54 starts ${st.map((t) => t.start ?? "?").join(",")}`);
      if (s.to !== 9999 && !st.some((t) => t.end && Math.abs(Number(t.end) - s.to) <= 1)) why.push(`row ${i + 1} ${a.name}: end ${s.to} vs P54 ends ${st.map((t) => t.end ?? "?").join(",")}`);
      if (s.to === 9999 && st.every((t) => t.end)) why.push(`row ${i + 1} ${a.name}: infobox open-ended but every P54 statement has an end`);
    }
    return { club: a.name, loan: w.loan, qid: w.qid, from: s?.from ?? null, to: s?.to === 9999 ? null : s?.to ?? null, wikiYears: w.years };
  });
  app.forEach((a, j) => !matched.has(j) && !wp.some((w) => nameMatch(a.name, w) && w.loan === a.loan) && why.push(`app spell "${a.name}"${a.loan ? " (loan)" : ""} missing from the infobox`));
  rows.slice(1).forEach((x, i) => x.from != null && rows[i].from != null && x.from < rows[i].from && why.push(`row ${i + 2} ${x.club}: starts ${x.from}, before row ${i + 1} (${rows[i].from})`));
  if (rows.length > MAX_ROWS || rows.length < MIN_ROWS) why.push(`${rows.length} spells (want ${MIN_ROWS}–${MAX_ROWS})`);
  return { ok: why.length === 0, why, rows };
};

const resolveAll = async (names) => {
  const out = {};
  for (const n of names) {
    try {
      const P = await resolvePlayer(n, { qid: OLDER[n].qid });
      const IB = await resolveInfobox(P);
      out[n] = { P, IB };
    } catch (e) {
      out[n] = { err: e.message };
    }
  }
  return out;
};

// ── modes ────────────────────────────────────────────────────────────────
if (process.argv.includes("--warm")) {
  let i = 0;
  for (const c of POOL) {
    i++;
    try {
      const P = await resolvePlayer(c.name, { qid: OLDER[c.name].qid });
      await resolveInfobox(P);
      if (i % 10 === 0) console.log(`  warm ${i}/${POOL.length}`);
    } catch (e) {
      console.log(`  · ${c.name}: ${e.message}`);
    }
  }
  console.log(`warm: ${POOL.length} pool players resolved`);
  process.exit(0);
}

if (process.argv.includes("--report")) {
  const R = await resolveAll(POOL.map((c) => c.name));
  let pass = 0;
  const reasons = {};
  for (const c of POOL) {
    const r = R[c.name];
    if (r.err) {
      console.log(`✗ ${c.name}: ${r.err}`);
      continue;
    }
    const g = gateCareer(c.name, r.P, r.IB);
    if (g.ok) {
      pass++;
      console.log(`✓ #${c.fameRank} ${c.name}: ${g.rows.map((x) => `${x.club}${x.loan ? "*" : ""} ${x.from}`).join(" > ")}`);
    } else {
      console.log(`✗ #${c.fameRank} ${c.name}: ${g.why.join(" | ")}`);
      for (const w of g.why) {
        const k = w.replace(/^row \d+ /, "").replace(/^[^:]+: /, "").split(" ")[0];
        reasons[k] = (reasons[k] ?? 0) + 1;
      }
    }
  }
  console.log(`\nreport: ${pass}/${POOL.length} careers pass the gate`);
  process.exit(0);
}

// ── edition ──────────────────────────────────────────────────────────────
// [tier, player fame ≤, hidden: "perm"|"loan", club freq range, min DRAW era]
// The two openers are the hook: a current-era star (era 3 = 2010s–20s),
// never a 1970s legend the feed's audience never watched.
const TIERS = [
  ["EASY", 60, "perm", [25, 9999], 3],
  ["EASY", 100, "perm", [12, 9999], 2],
  ["MEDIUM", 150, "perm", [5, 40], 0],
  ["MEDIUM", 200, "perm", [2, 15], 0],
  ["HARD", 150, "loan", [4, 9999], 0],
  ["HARD", 250, "loan", [2, 20], 0],
  ["IMPOSSIBLE", 120, "loan", [1, 6], 0],
];

const assertFacts = async (f) => {
  const R = await resolveAll(f.rounds.map((r) => r.name));
  for (const r of f.rounds) {
    const g = gateCareer(r.name, R[r.name].P, R[r.name].IB);
    if (!g.ok) throw new Error(`round ${r.n} ${r.name}: ${g.why.join(" | ")}`);
    if (JSON.stringify(g.rows.map((x) => [x.club, x.loan, x.from, x.to])) !== JSON.stringify(r.rows.map((x) => [x.club, x.loan, x.from, x.to]))) throw new Error(`round ${r.n} ${r.name}: rows drifted from the gate`);
    const h = r.rows[r.hide];
    if (r.rows.filter((x) => x.qid === h.qid).length !== 1) throw new Error(`round ${r.n}: hidden club ${h.club} appears more than once`);
    if (isReserve(h.club)) throw new Error(`round ${r.n}: hidden club ${h.club} is a reserve side`);
    if ((r.tier === "HARD" || r.tier === "IMPOSSIBLE") !== h.loan) throw new Error(`round ${r.n}: ${r.tier} must hide ${r.tier === "EASY" || r.tier === "MEDIUM" ? "a permanent spell" : "a loan"}`);
  }
  return true;
};

const edition = arg("--edition");
if (!edition) {
  const f = JSON.parse(readFileSync(OUT, "utf8"));
  await assertFacts(f);
  console.log(`missingclub --check: ${f.edition} OK — ${f.rounds.map((r) => `${r.name} [${r.rows[r.hide].club}]`).join(", ")}`);
  process.exit(0);
}

let seed = Number(arg("--seed") ?? Number(edition.slice(1)) * 7919);
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const used = new Set(existsSync(USED) ? JSON.parse(readFileSync(USED, "utf8")) : []);
const R = await resolveAll(POOL.filter((c) => !used.has(c.name)).map((c) => c.name));
const gated = POOL.filter((c) => R[c.name] && !R[c.name].err)
  .map((c) => ({ c, g: gateCareer(c.name, R[c.name].P, R[c.name].IB) }))
  .filter((x) => x.g.ok);
const taken = new Set();
const takenClubs = new Set();
const rounds = [];
for (const [i, [tier, fame, kind, [lo, hi], era]] of TIERS.entries()) {
  const options = [];
  for (const { c, g } of gated) {
    if (c.fameRank > fame || c.eraIndex < era || taken.has(c.name)) continue;
    g.rows.forEach((x, k) => {
      const f = FREQ.get(x.club) ?? 0;
      if (x.loan !== (kind === "loan") || f < lo || f > hi || isReserve(x.club) || takenClubs.has(x.club)) return;
      if (g.rows.filter((y) => y.qid === x.qid).length !== 1) return;
      options.push({ c, g, k });
    });
  }
  if (!options.length) throw new Error(`no gated career for round ${i + 1} (${tier} ${kind} freq ${lo}–${hi})`);
  const pick = options[Math.floor(rand() * options.length)];
  taken.add(pick.c.name);
  takenClubs.add(pick.g.rows[pick.k].club);
  rounds.push({
    n: i + 1,
    tier,
    name: pick.c.name,
    show: pick.c.name.toUpperCase(),
    nation: pick.c.nation,
    qid: R[pick.c.name].P.qid,
    wikidata: R[pick.c.name].P.ref,
    wikipedia: R[pick.c.name].IB.ref,
    hide: pick.k,
    rows: pick.g.rows,
  });
}
const facts = {
  _doc: "MISSING CLUB — every spell (club, loan tag, years) agreed by career_paths.json + Wikipedia infobox, club identity + years by Wikidata P54. Built by lab/missingclub-facts.mjs; do not edit.",
  edition,
  rounds,
};
await assertFacts(facts);
mkdirSync(path.dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(facts, null, 1));
writeFileSync(USED, JSON.stringify([...used, ...rounds.map((r) => r.name)], null, 1));
for (const r of rounds) console.log(`  R${r.n} ${r.tier.padEnd(10)} ${r.name.padEnd(22)} ${r.rows.map((x, k) => (k === r.hide ? "[???]" : x.club) + (x.loan ? "*" : "")).join(" > ")}   → ${r.rows[r.hide].club}`);
console.log(`missingclub ${edition}: ${rounds.length} rounds gated → ${OUT}`);
