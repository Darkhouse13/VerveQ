/**
 * A footballer's clubs in order and four names to tap (quizPick.mjs plays it).
 *
 * The three wrong names shared the most clubs with him and are about as well
 * known, so they are fair guesses; none of them has the same clubs in the same order (Oliver Kahn and
 * Mehmet Scholl both went from Karlsruhe to Bayern).
 */
import { clubStop } from "../lib.mjs";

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
