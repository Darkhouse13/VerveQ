/**
 * Quiz questions to tap, on every page that lists them, with the score so far (of the ones answered; "Show answer" does not count).
 *
 * People search for "football badge quiz" and used to land on a list with a
 * "Show answer" link under each question. Radio buttons, :has() and CSS
 * counters only, like the grid boxes (tryGrid.mjs): it plays with the first
 * paint, before the app has loaded and without it. The answer stays in the
 * page as text for search engines; a browser without :has() simply shows it.
 */
import { cta, esc } from "../lib.mjs";

/** The note after the answer, without the answer said again: "Ben White: right-back" after "Ben White.", "This badge belongs to Arsenal." after "Arsenal." */
export function noteFor(q) {
  const note = q.explanation ?? "";
  if (q.category === "badge_identification") return "";
  const rest = note.startsWith(q.correctAnswer) && note.slice(q.correctAnswer.length).match(/^ ?: (.+)$/s);
  return rest ? rest[1][0].toUpperCase() + rest[1].slice(1) : note;
}

const T = {
  en: { show: "Show answer", score: "Your score", of: "out of", alt: (n) => `Question ${n} image` },
  fr: { show: "Voir la réponse", score: "Ton score", of: "sur", alt: (n) => `Image de la question ${n}` },
  es: { show: "Ver la respuesta", score: "Aciertos", of: "de", alt: (n) => `Imagen de la pregunta ${n}` },
  pt: { show: "Ver a resposta", score: "Acertos", of: "de", alt: (n) => `Imagem da pergunta ${n}` },
};

/**
 * One question. `n` is its number, or null for one that stands alone; `from` is
 * trusted HTML, and so are `q.figure` (shown above the options) and `q.above`
 * (put before the question, such as a heading). `q.title` replaces its words.
 */
export function pickQuestion(q, n, { lang = "en", from = "" } = {}) {
  const t = T[lang];
  const id = `q${n ?? 0}`;
  const right = q.options.indexOf(q.correctAnswer);
  const img = q.imageUrl
    ? `<p><img src="${esc(q.imageUrl)}" alt="${esc(t.alt(n ?? 1))}" loading="lazy" decoding="async" width="400" height="240" style="width:100%;max-width:400px;height:240px;object-fit:contain;border-radius:8px;background:#fff"></p>`
    : "";
  const options = q.options.map((o, i) => `<li${i === right ? ' class="r"' : ""}><label><input type="radio" name="${id}" />${esc(o)}</label></li>`).join("");
  return `${q.above ?? ""}<div class="seo-q seo-pick" role="group" aria-labelledby="${id}"><h3 id="${id}">${q.title ? esc(q.title) : `${n ? `${n}. ` : ""}${esc(q.question)}`}</h3>${q.figure ?? img}<ol>${options}</ol>
<label class="s"><input type="radio" name="${id}" />${esc(t.show)}</label>
<p class="a" aria-live="polite"><strong>${esc(q.correctAnswer)}</strong>.${noteFor(q) ? ` ${esc(noteFor(q))}` : ""}${from ? ` <span class="seo-note">${from}</span>` : ""}</p></div>`;
}

/** A list of questions with the score that follows the reader down the page, and the way on to the game. */
export function pickQuiz(questions, { lang = "en", href, label, from = () => "" }) {
  const t = T[lang];
  return `<div class="seo-quiz">
${questions.map((q, i) => pickQuestion(q, i + 1, { lang, from: from(i) })).join("\n")}
<div class="seo-score"><p>${esc(t.score)} <b><span class="y"></span> ${esc(t.of)} <span class="x"></span></b></p>${cta(href, label)}</div></div>`;
}
