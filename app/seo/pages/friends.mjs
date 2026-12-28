/**
 * What the four "quiz with friends" pages share: what a room can ask, how long
 * it takes, five questions out of one, and the answers to what people type
 * ("1v1", "no sign up", "with friends online"). In December 2026 these pages
 * were clicked 15 of the 41 times Bing showed them, the club pages 1 in 100.
 */
import { esc } from "../lib.mjs";
import { pickQuiz } from "./quizPick.mjs";

const table = (head, rows) =>
  `<table class="seo-fit"><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows
    .map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`)
    .join("")}</tbody></table>`;

const suffix = (lang) => (lang === "en" ? "" : `_${lang}`);
const careerRoom = (lang) => `/arena?ref=seo_duels${suffix(lang)}&amp;subject=career_path`;

/** At the longest: ten seconds and two for the answer, eight between rounds, three to begin (convex/challengeArenas.ts). */
export const roomMinutes = (rounds, perRound) => Math.round((rounds * perRound * 12 + (rounds - 1) * 8 + 3) / 60);

const T = {
  en: {
    what: "What you can play",
    whatHead: ["Subject", "What everyone sees"],
    subjects: [
      ["Football quiz", "Questions on players, clubs and trophies, some with a picture"],
      [`<a data-spa href="${careerRoom("en")}">Career path</a>`, "A footballer's clubs in order, and four names to choose from"],
      ["Other subjects", "General knowledge, capitals, company logos, tennis, basketball, films, music and more"],
    ],
    whatNote: "Take one subject or several: the rounds go through the ones you pick.",
    long: "How long does a room take?",
    longHead: ["Questions", "At the longest"],
    minutes: (n) => (n === 1 ? "1 minute" : `${n} minutes`),
    rows: [[1, 5, "5, the shortest room"], [1, 15, "15 in one round"], [3, 10, "30, the way a room opens"], [8, 10, "80, the most"]],
    longNote: "You get ten seconds for each. A question closes as soon as everyone has answered, so most rooms are quicker.",
    try: "Five questions from a career path room",
    ask: "Whose clubs are these?",
    loan: "loan",
    label: "Open a career path room",
    faqs: [
      { q: "Is there a 1v1 football quiz online?", a: "Yes. A VerveQ room opens as 1v1: you and one friend, the same question, the same ten seconds. A right answer scores more the faster it comes." },
      { q: "Can we play guess the footballer by career path together?", a: `Yes. <a href="${careerRoom("en")}">Open a room with Career Path</a>. Everyone sees the same clubs in order and the same four names.` },
      { q: "Do we have to be in the same place?", a: "No. Everyone plays on their own phone or computer. Send the room link in any chat. In the same room, a friend can scan the square code on your screen." },
      { q: "What if someone's phone drops out?", a: "The room goes on without waiting for them. If they open it again on the same phone, they are back in with their points." },
    ],
  },
  fr: {
    what: "À quoi jouer",
    whatHead: ["Sujet", "Ce que tout le monde voit"],
    subjects: [
      ["Quiz football", "Des questions sur les joueurs, les clubs et les trophées, certaines avec une image"],
      [`<a data-spa href="${careerRoom("fr")}">Parcours de carrière</a>`, "Les clubs d'un joueur dans l'ordre, et quatre noms au choix"],
      ["Autres sujets", "Culture générale, capitales, logos, tennis, basket, cinéma, musique et d'autres"],
    ],
    whatNote: "Un seul sujet ou plusieurs : les manches passent par ceux que tu choisis.",
    long: "Combien de temps dure une partie ?",
    longHead: ["Questions", "Au plus long"],
    minutes: (n) => (n === 1 ? "1 minute" : `${n} minutes`),
    rows: [[1, 5, "5, la plus courte"], [1, 15, "15 en une manche"], [3, 10, "30, le réglage de départ"], [8, 10, "80, le maximum"]],
    longNote: "Dix secondes par question. Elle se ferme dès que tout le monde a répondu, donc c'est souvent plus court.",
    try: "Cinq questions d'un salon parcours de carrière",
    ask: "À qui sont ces clubs ?",
    loan: "prêt",
    label: "Ouvrir un salon parcours",
    faqs: [
      { q: "Existe-t-il un quiz foot en 1 contre 1 en ligne ?", a: "Oui. Un salon VerveQ s'ouvre en 1 contre 1 : toi et un ami, la même question, les mêmes dix secondes. Plus la bonne réponse est rapide, plus elle rapporte." },
      { q: "Peut-on deviner le joueur à son parcours à plusieurs ?", a: `Oui. <a href="${careerRoom("fr")}">Ouvre un salon parcours de carrière</a>. Tout le monde voit les mêmes clubs dans l'ordre et les mêmes quatre noms.` },
      { q: "Faut-il être au même endroit ?", a: "Non. Chacun joue sur son téléphone ou son ordinateur. Envoie le lien du salon dans n'importe quelle conversation. Si vous êtes côte à côte, ton ami scanne le code carré sur ton écran." },
      { q: "Et si le téléphone de quelqu'un décroche ?", a: "La partie continue sans l'attendre. S'il rouvre le salon sur le même téléphone, il revient avec ses points." },
    ],
  },
  es: {
    what: "A qué se juega",
    whatHead: ["Tema", "Lo que ven todos"],
    subjects: [
      ["Quiz de fútbol", "Preguntas sobre jugadores, clubes y trofeos, algunas con imagen"],
      [`<a data-spa href="${careerRoom("es")}">Trayectoria</a>`, "Los clubes de un futbolista en orden y cuatro nombres para elegir"],
      ["Otros temas", "Cultura general, capitales, logos, tenis, baloncesto, cine, música y más"],
    ],
    whatNote: "Un solo tema o varios: las rondas pasan por los que elijas.",
    long: "¿Cuánto dura una sala?",
    longHead: ["Preguntas", "Como máximo"],
    minutes: (n) => (n === 1 ? "1 minuto" : `${n} minutos`),
    rows: [[1, 5, "5, la más corta"], [1, 15, "15 en una ronda"], [3, 10, "30, tal como se abre"], [8, 10, "80, el máximo"]],
    longNote: "Hay diez segundos para cada una. La pregunta se cierra en cuanto todos responden, así que suele durar menos.",
    try: "Cinco preguntas de una sala de trayectorias",
    ask: "¿De quién son estos clubes?",
    loan: "cedido",
    label: "Abrir una sala de trayectorias",
    faqs: [
      { q: "¿Hay un quiz de fútbol 1 contra 1 online?", a: "Sí. Una sala de VerveQ se abre en 1 contra 1: tú y un amigo, la misma pregunta y los mismos diez segundos. Cuanto antes aciertas, más puntos." },
      { q: "¿Se puede adivinar al futbolista por su trayectoria con amigos?", a: `Sí. <a href="${careerRoom("es")}">Abre una sala de trayectorias</a>. Todos ven los mismos clubes en orden y los mismos cuatro nombres.` },
      { q: "¿Tenemos que estar en el mismo sitio?", a: "No. Cada uno juega en su móvil u ordenador. Envía el enlace de la sala por cualquier chat. Si estáis juntos, tu amigo puede escanear el código cuadrado de tu pantalla." },
      { q: "¿Y si a alguien se le va el móvil?", a: "La partida sigue sin esperarle. Si vuelve a abrir la sala en el mismo móvil, entra con sus puntos." },
    ],
  },
  pt: {
    what: "O que dá para jogar",
    whatHead: ["Tema", "O que todos veem"],
    subjects: [
      ["Quiz de futebol", "Perguntas sobre jogadores, clubes e títulos, algumas com imagem"],
      [`<a data-spa href="${careerRoom("pt")}">Trajetória</a>`, "Os clubes de um jogador em ordem e quatro nomes para escolher"],
      ["Outros temas", "Conhecimentos gerais, capitais, logos, tênis, basquete, filmes, música e mais"],
    ],
    whatNote: "Um tema só ou vários: as rodadas passam pelos que você escolher.",
    long: "Quanto tempo dura uma sala?",
    longHead: ["Perguntas", "No máximo"],
    minutes: (n) => (n === 1 ? "1 minuto" : `${n} minutos`),
    rows: [[1, 5, "5, a mais curta"], [1, 15, "15 em uma rodada"], [3, 10, "30, como a sala abre"], [8, 10, "80, o máximo"]],
    longNote: "São dez segundos para cada uma. A pergunta fecha assim que todos respondem, então costuma ser mais rápido.",
    try: "Cinco perguntas de uma sala de trajetórias",
    ask: "De quem são estes clubes?",
    loan: "empr.",
    label: "Abrir uma sala de trajetórias",
    faqs: [
      { q: "Tem quiz de futebol 1 contra 1 online?", a: "Tem. Uma sala do VerveQ abre em 1 contra 1: você e um amigo, a mesma pergunta e os mesmos dez segundos. Quanto mais rápido o acerto, mais pontos." },
      { q: "Dá para adivinhar o jogador pela trajetória com amigos?", a: `Dá. <a href="${careerRoom("pt")}">Abra uma sala de trajetórias</a>. Todos veem os mesmos clubes em ordem e os mesmos quatro nomes.` },
      { q: "Precisamos estar no mesmo lugar?", a: "Não. Cada um joga no próprio celular ou computador. Mande o link da sala em qualquer conversa. Se estiverem juntos, seu amigo pode escanear o código quadrado na sua tela." },
      { q: "E se o celular de alguém cair?", a: "A partida continua sem esperar. Se a pessoa abrir a sala de novo no mesmo celular, volta com os pontos que tinha." },
    ],
  },
};

/** The part under "How it works". `rooms`: five questions out of convex/data/careerRooms.json, best known first. */
export function friendsBody(lang, rooms) {
  const t = T[lang];
  // Each club in one piece, and no line that begins with an arrow.
  const path = (text) => text.replace(/\(loan\)/g, `(${t.loan})`).replace(/ /g, "\u00a0").replace(/→\u00a0/g, "→ ");
  const questions = rooms.map((q) => ({ ...q, question: path(q.question) }));
  return `<h2>${esc(t.what)}</h2>
${table(t.whatHead, t.subjects)}
<p>${esc(t.whatNote)}</p>
<h2>${esc(t.long)}</h2>
${table(t.longHead, t.rows.map(([rounds, per, label]) => [esc(label), esc(t.minutes(roomMinutes(rounds, per)))]))}
<p>${esc(t.longNote)}</p>
<h2>${esc(t.try)}</h2>
<p>${esc(t.ask)}</p>
${pickQuiz(questions, { lang, href: `/arena?ref=seo_duels_score${suffix(lang)}&subject=career_path`, label: t.label })}`;
}

export const friendsFaqs = (lang) => T[lang].faqs;
