/**
 * A footballer's clubs in order and four names to tap (quizPick.mjs plays it).
 *
 * The three wrong names shared the most clubs with him and are about as well
 * known, so they are fair guesses; none of them has the same clubs in the same order (Oliver Kahn and
 * Mehmet Scholl both went from Karlsruhe to Bayern).
 */
import { clubStop, esc } from "../lib.mjs";

const T = {
  en: { player: "Player", loan: "loan" },
  fr: { player: "Joueur", loan: "prêt" },
  es: { player: "Jugador", loan: "cedido" },
  pt: { player: "Jogador", loan: "empréstimo" },
};

const nameOf = (c) => (typeof c === "string" ? c : c.name);
const lasting = (cp) => cp.clubs.filter((c) => !c.loan).map(nameOf).filter((c, i, all) => c !== all[i - 1]).join(">");
/** The same number for the same words, on every build. */
const hash = (s) => [...s].reduce((h, ch) => (Math.imul(h, 31) + ch.codePointAt(0)) >>> 0, 7);

/** What the wrong names are picked by, worked out once per pool. */
const prepared = new WeakMap();
function prepare(pool) {
  if (!prepared.has(pool)) prepared.set(pool, pool.map((cp) => ({ cp, clubs: [...new Set(cp.clubs.map(nameOf))], lasting: lasting(cp) })));
  return prepared.get(pool);
}

/** `list` is what is asked; `pool` is every career, for the wrong names; `noteOf` says something about him once he is named. */
export function careerQuestions(list, pool, { lang = "en", noteOf = () => "" } = {}) {
  const t = T[lang];
  const asked = new Set(list.map((cp) => cp.id));
  return list.map((cp, i) => {
    const clubs = new Set(cp.clubs.map(nameOf));
    const own = lasting(cp);
    const wrong = prepare(pool)
      .filter((o) => !asked.has(o.cp.id) && o.lasting !== own)
      .map(({ cp: o, clubs: his }) => ({
        name: o.answerName,
        shared: his.filter((c) => clubs.has(c)).length + (o.difficulty === cp.difficulty ? 1.5 : 0),
        order: hash(cp.id + o.id),
      }))
      .sort((a, b) => b.shared - a.shared || a.order - b.order)
      .slice(0, 3)
      .map((o) => o.name);
    const options = [...wrong];
    options.splice(hash(cp.id) % 4, 0, cp.answerName);
    return {
      title: `${t.player} ${i + 1}`,
      figure: `<div class="seo-path">${cp.clubs.map((c) => clubStop(c, t.loan)).join('<span class="seo-arrow">→</span>')}</div>`,
      options,
      correctAnswer: cp.answerName,
      explanation: noteOf(cp),
    };
  });
}

const DIFF_ORDER = { easy: 0, medium: 1, hard: 2 };

/**
 * Ten careers from easy to hard: the list is cut in ten equal parts and one is
 * taken from each, so the mix stays the same whoever is picked. In a part goes
 * first who has been asked on the fewest pages so far (`used`, which is kept up
 * to date), then who weighs most (`weight`, such as his games for the club).
 * Whoever is `always` welcome counts as not asked yet.
 */
export function pickTen(paths, { used = new Map(), weight = () => 0, always = () => false } = {}) {
  const sorted = [...paths].sort((a, b) => (DIFF_ORDER[a.difficulty] ?? 1) - (DIFF_ORDER[b.difficulty] ?? 1) || a.id.localeCompare(b.id));
  const parts = Math.min(10, sorted.length);
  const out = [];
  for (let i = 0; i < parts; i++) {
    const part = sorted.slice(Math.floor((i * sorted.length) / parts), Math.floor(((i + 1) * sorted.length) / parts));
    const times = (cp) => (always(cp) ? 0 : used.get(cp.id) ?? 0);
    out.push(part.reduce((best, cp) => (times(cp) - times(best) || weight(best) - weight(cp)) < 0 ? cp : best));
  }
  for (const cp of out) used.set(cp.id, (used.get(cp.id) ?? 0) + 1);
  return out;
}

/** Two questions with one answer, or one that says what the other asks: "Neymar" after "the transfers of Neymar and Mbappé". Years and numbers may come back. */
const tells = (a, b) => /\p{L}{3}/u.test(b.correctAnswer) && (a.correctAnswer === b.correctAnswer || a.question.includes(b.correctAnswer));

/**
 * Gives every question to one club at most, so two club quizzes never ask the
 * same thing. `about(club, question)` is 2 when the question names the
 * club, 1 when only the note does, 0 when it is not to be asked there. The clubs
 * with the fewest to choose from go first; a question whose note alone names
 * the club is used only while the club has fewer than `few`. No question on a
 * page gives away the answer of another.
 */
export function questionsPerClub(clubs, questions, about, { most = 4, few = 4 } = {}) {
  const rated = clubs.map((club) => {
    const all = questions.map((q) => ({ q, by: about(club, q) })).filter((x) => x.by > 0);
    return { club, named: all.filter((x) => x.by === 2).map((x) => x.q), noted: all.filter((x) => x.by === 1).map((x) => x.q) };
  });
  const taken = new Set();
  const out = new Map(rated.map(({ club }) => [club.slug, []]));
  const byChoice = (key) => [...rated].sort((a, b) => a[key].length - b[key].length || a.club.slug.localeCompare(b.club.slug));
  // One each in turn, so a club with little to choose from is not left without.
  const deal = (key, limit) => {
    for (let more = true; more; ) {
      more = false;
      for (const r of byChoice(key)) {
        const mine = out.get(r.club.slug);
        const q = mine.length < limit ? r[key].find((x) => !taken.has(x) && !mine.some((m) => tells(m, x) || tells(x, m))) : null;
        if (!q) continue;
        taken.add(q);
        mine.push(q);
        more = true;
      }
    }
  };
  deal("named", most);
  deal("noted", few);
  return out;
}

const ROWS = 4;
const NAMES = 5;
const NUMBERS = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const inWords = (list) => (list.length < 2 ? list.join("") : `${list.slice(0, -1).join(", ")} and ${list.at(-1)}`);

/**
 * Moves that were not from one club straight to the other, though the list of
 * clubs reads that way: a loan bought half-way (Torres, Milan), a loan from
 * outside the club (Tevez), a player owned elsewhere all along.
 */
const NOT_STRAIGHT = new Set([
  "Fernando Torres: Chelsea > Atlético Madrid",
  "Carlos Tevez: West Ham United > Manchester City",
  "Giorgio Chiellini: Roma > Juventus",
  "Esteban Cambiasso: River Plate > Real Madrid",
  "Paolo Di Canio: Napoli > AC Milan",
]);

/**
 * Where a club's players came from and went next, counted over the careers in
 * the game. Loans are left out: he did not leave. `paths` are the careers of its
 * players, best known first.
 */
export function clubRoutes(club, paths) {
  // "Newcastle" on the page is "Newcastle United" in the careers.
  const spelled = new Map();
  for (const c of paths.flatMap((cp) => [...new Set(cp.clubs.map(nameOf))])) if (c.startsWith(club)) spelled.set(c, (spelled.get(c) ?? 0) + 1);
  const clubName = [...spelled].sort((a, b) => b[1] - a[1])[0]?.[0] ?? club;
  const from = new Map();
  const to = new Map();
  const add = (map, club, cp) => map.set(club, [...new Set([...(map.get(club) ?? []), cp])]);
  const players = [];
  let first = 0;
  for (const cp of paths) {
    const stops = cp.clubs.filter((c) => !c.loan).map(nameOf).filter((c, i, all) => c !== all[i - 1]);
    if (!stops.includes(clubName)) continue;
    players.push(cp);
    if (stops[0] === clubName) first++;
    stops.forEach((c, i) => {
      const next = stops[i + 1];
      if (!next || NOT_STRAIGHT.has(`${cp.answerName}: ${c} > ${next}`)) return;
      if (next === clubName) add(from, c, cp);
      if (c === clubName) add(to, next, cp);
    });
  }
  // Equal numbers keep the order the best known players put them in.
  const often = (map) => [...map].map(([club, list]) => ({ club, players: list })).filter((r) => r.players.length > 1).sort((a, b) => b.players.length - a.players.length).slice(0, ROWS);
  return { count: players.length, first, from: often(from), to: often(to) };
}

/** The section on a club's quiz page. Whoever is asked for in the quiz (`asked`, ids) is counted and not named. */
export function routesSection(club, routes, asked) {
  const { count, first, from, to } = routes;
  const named = ({ players }) => {
    const open = players.filter((cp) => !asked.has(cp.id));
    const shown = open.slice(0, NAMES).map((cp) => esc(cp.answerName));
    const hidden = players.length - open.length;
    if (open.length > NAMES) shown.push(`${NUMBERS[open.length - NAMES] ?? open.length - NAMES} more`);
    if (hidden) shown.push(`${NUMBERS[hidden]} of the ten players in the quiz above`);
    return inWords(shown);
  };
  const name = esc(club);
  const half = (rows, title, answer) => {
    if (!rows.length || rows[0].players.length < 3) return "";
    const n = rows[0].players.length;
    const top = rows.filter((r) => r.players.length === n).map((r) => esc(r.club));
    return `<h2>${title}</h2>
<p>${answer(inWords(top), `${n}${top.length > 1 ? " each," : ""} of the ${count} ${name} players in our Career Path game`)}. Loans are left out.</p>
<ul>${rows.map((r) => `<li><strong>${esc(r.club)} (${r.players.length})</strong>: ${named(r)}.</li>`).join("")}</ul>`;
  };
  const parts = [
    half(from, `Where did ${name} players come from?`, (top, n) => `Most often straight from ${top}: ${n}`),
    half(to, `Where did ${name} players go next?`, (top, n) => `Most often to ${top}: ${n}`),
  ];
  const began = first / count >= 0.2 ? `<p>${first} of the ${count} had ${name} as their first club.</p>` : "";
  return parts.some(Boolean) ? [...parts, began].filter(Boolean).join("\n") : "";
}
