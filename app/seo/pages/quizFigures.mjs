/**
 * What our own players' answers say, on the quiz subject pages: how each
 * subject goes, and which questions are easy or hard. The figures are counted
 * by tools/quiz-ease.sh (research folder) into quizFigures.json; every number
 * shown is a count of real answers in the daily quiz, never an estimate. The
 * expected share per question is an estimate, so it only sorts and is not shown.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { esc } from "../lib.mjs";

const FIGURES = JSON.parse(readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../quizFigures.json"), "utf8"));
/** Fewer answers than this say nothing about a subject. */
const MIN_ANSWERS = 90;
/** From this share up a question is "easy"; from the second up "medium". */
const EASY = 60;
const MEDIUM = 45;
/** A page is only cut into easy, medium and hard when each part has this many. */
const MIN_PART = 3;

/** Only the best and worst known subjects are told their place: "10th of 22" says nothing. */
const NAMED_PLACES = 5;

const T = {
  en: {
    parts: ["Easy questions", "Medium questions", "Hard questions"],
    said: (name, pct, all, place, n) => `Players get ${pct}% of ${name} questions right in our daily quiz. The average over all subjects is ${all}%${place && `, which makes this ${place}`}. Counted from ${n} answers.`,
    place: (i, hard, of) => `${i === 1 ? "the" : `the ${ordinal(i)}`} ${i === 1 ? (hard ? "hardest" : "easiest") : hard ? "hardest" : "easiest"} of our ${of} subjects`,
    title: "Which football subjects do players know best?",
    lede: (n, from, to, all) => `Share of right answers in the VerveQ daily quiz, from ${n} answers given between ${from} and ${to}. The average is ${all}%. A question left to run out counts as wrong.`,
    head: ["Subject", "Right answers", "Answers counted"], pct: (n) => `${n}%`,
  },
  fr: {
    parts: ["Questions faciles", "Questions moyennes", "Questions difficiles"],
    said: (name, pct, all, place, n) => `Dans notre quiz du jour, les joueurs trouvent la bonne réponse à ${pct} % des questions sur ${name}. La moyenne, tous thèmes confondus, est de ${all} %${place && ` : c'est ${place}`}. Compté sur ${n} réponses.`,
    place: (i, hard, of) => `${i === 1 ? "le" : `le ${i}e`} thème le plus ${hard ? "difficile" : "facile"} sur ${of}`,
    title: "Quels thèmes de foot les joueurs connaissent-ils le mieux ?",
    lede: (n, from, to, all) => `Part de bonnes réponses dans le quiz du jour de VerveQ, sur ${n} réponses données entre le ${from} et le ${to}. La moyenne est de ${all} %. Une question laissée sans réponse compte comme une erreur.`,
    head: ["Thème", "Bonnes réponses", "Réponses comptées"], pct: (n) => `${n} %`,
  },
  es: {
    parts: ["Preguntas fáciles", "Preguntas de nivel medio", "Preguntas difíciles"],
    said: (name, pct, all, place, n) => `En nuestro quiz diario, los jugadores aciertan el ${pct} % de las preguntas sobre ${name}. La media de todos los temas es del ${all} %${place && `, así que es ${place}`}. Contado con ${n} respuestas.`,
    place: (i, hard, of) => `${i === 1 ? "el" : `el ${i}.º`} tema más ${hard ? "difícil" : "fácil"} de ${of}`,
    title: "¿Qué temas de fútbol conocen mejor los jugadores?",
    lede: (n, from, to, all) => `Porcentaje de aciertos en el quiz diario de VerveQ, con ${n} respuestas dadas entre el ${from} y el ${to}. La media es del ${all} %. Una pregunta sin responder cuenta como fallo.`,
    head: ["Tema", "Aciertos", "Respuestas contadas"], pct: (n) => `${n} %`,
  },
  pt: {
    parts: ["Perguntas fáceis", "Perguntas de nível médio", "Perguntas difíceis"],
    said: (name, pct, all, place, n) => `No nosso quiz do dia, os jogadores acertam ${pct}% das perguntas sobre ${name}. A média de todos os temas é de ${all}%${place && `, então este é ${place}`}. Contado com ${n} respostas.`,
    place: (i, hard, of) => `${i === 1 ? "o" : `o ${i}º`} tema mais ${hard ? "difícil" : "fácil"} de ${of}`,
    title: "Quais temas de futebol os jogadores conhecem melhor?",
    lede: (n, from, to, all) => `Porcentagem de acertos no quiz do dia do VerveQ, com ${n} respostas dadas entre ${from} e ${to}. A média é de ${all}%. Uma pergunta sem resposta conta como erro.`,
    head: ["Tema", "Acertos", "Respostas contadas"], pct: (n) => `${n}%`,
  },
};
const ordinal = (n) => `${n}${n % 100 > 10 && n % 100 < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;
const TAG = { en: "en", fr: "fr", es: "es", pt: "pt-BR" };
/** Grouped from 1,000 up in every language (Spanish leaves four digits bare by default). */
const count = (n, lang) => n.toLocaleString(TAG[lang], { useGrouping: "always" });

const total = Object.values(FIGURES.subjects).reduce((t, [n, r]) => [t[0] + n, t[1] + r], [0, 0]);
const ALL = Math.round((100 * total[1]) / total[0]);

/** The subjects that have a page and enough answers, best known first. */
export function subjectsByShare(topics) {
  return topics
    .map((topic) => {
      const [n, right] = topic.cats.reduce((t, c) => [t[0] + (FIGURES.subjects[c]?.[0] ?? 0), t[1] + (FIGURES.subjects[c]?.[1] ?? 0)], [0, 0]);
      return { slug: topic.slug, n, share: n ? right / n : 0 };
    })
    .filter((s) => s.n >= MIN_ANSWERS)
    .sort((a, b) => b.share - a.share);
}

/** One line about how players do on this subject, or nothing when too few have answered. */
export function subjectLine(ranked, slug, name, lang = "en") {
  const i = ranked.findIndex((s) => s.slug === slug);
  if (i < 0) return "";
  const hard = i >= ranked.length / 2;
  const { n, share } = ranked[i];
  const place = hard ? ranked.length - i : i + 1;
  const t = T[lang];
  return `<p>${esc(t.said(name, Math.round(100 * share), ALL, place <= NAMED_PLACES ? t.place(place, hard, ranked.length) : "", count(n, lang)))}</p>`;
}

/** The table on the quiz hub. `linkOf(slug)` gives { href, label }. */
export function subjectTable(ranked, linkOf, dateLabel, lang = "en") {
  if (ranked.length < 5) return "";
  const t = T[lang];
  const rows = ranked.map(({ slug, n, share }) => {
    const { href, label } = linkOf(slug);
    return `<tr><td><a href="${esc(href)}">${esc(label)}</a></td><td>${t.pct(Math.round(100 * share))}</td><td>${count(n, lang)}</td></tr>`;
  });
  return `<h2>${esc(t.title)}</h2>
<p>${esc(t.lede(count(total[0], lang), dateLabel(FIGURES.from), dateLabel(FIGURES.to), ALL))}</p>
<table class="seo-fit"><thead><tr>${t.head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table>`;
}

const SMALL = new Set(["which", "what", "who", "the", "for", "and", "was", "were", "did", "has", "have", "with", "this", "that", "from",
  "all", "time", "ever", "history", "most", "record", "records", "holds", "held", "remains", "club", "player", "football", "football's"]);
const wordsOf = (text) => new Set(text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2 && !SMALL.has(w)));
const within = (a, b) => [...a].every((w) => b.has(w));

/** The same thing asked twice in other words: same answer, and every word of one is in the other. */
export function sameQuestion(a, b) {
  if (a.imageUrl || b.imageUrl || a.correctAnswer !== b.correctAnswer) return false;
  const [x, y] = [wordsOf(a.question), wordsOf(b.question)];
  // Most in a single season and most of all time are two records, even when one man holds both.
  if (x.has("single") !== y.has("single")) return false;
  return within(x, y) || within(y, x);
}

/** "As of 2024, who is …" two years on: true or not, it reads as a page nobody looks after. */
export function outOfDate(question, year = new Date().getUTCFullYear()) {
  const asked = question.match(/\bas of (?:[a-z0-9 -]{0,20} )?(20\d\d)\b/i);
  return asked !== null && Number(asked[1]) < year - 1;
}

/**
 * A subject's questions, each once, the newest wording first. `days` are newest
 * first; `said(day)` gives the day's questions in the page's language, in the same order.
 */
export function topicItems(topic, days, said = (day) => day.questions) {
  const items = [];
  for (const day of days) {
    day.questions.forEach((en, i) => {
      if (!topic.cats.includes(en.category) || outOfDate(en.question)) return;
      const same = (it) => (it.en.question === en.question && (it.en.imageUrl ?? "") === (en.imageUrl ?? "")) || sameQuestion(it.en, en);
      if (!items.some(same)) items.push({ q: said(day)[i], en, date: day.date });
    });
  }
  return items;
}

/** Easy first, hard last, with a heading above the first of each part unless a part is too short for one. */
export function byLevel(items, lang = "en") {
  if (items.some((it) => typeof it.en.ease !== "number")) return items;
  const sorted = [...items].sort((a, b) => b.en.ease - a.en.ease);
  const parts = [0, 1, 2].map((p) => sorted.filter(({ en }) => (en.ease >= EASY ? 0 : en.ease >= MEDIUM ? 1 : 2) === p));
  if (parts.some((part) => part.length < MIN_PART)) return sorted;
  return parts.flatMap((part, p) => part.map((it, i) => (i ? it : { ...it, q: { ...it.q, above: `<h2>${esc(T[lang].parts[p])}</h2>` } })));
}

export const easeOf = (checksum) => FIGURES.ease[checksum];
