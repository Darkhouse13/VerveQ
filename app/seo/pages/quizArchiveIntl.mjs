/**
 * French, Spanish and Portuguese quiz archives (/fr/quiz-foot/…, /es/quiz-futbol/…, /pt/quiz-futebol/…): the
 * same closed daily quizzes as /football-quiz/, translated. Translations live
 * in the game itself (`tr` on the question, build.mjs); seo/translations/<lang>.json,
 * keyed by questionKey(), only helps when it cannot be read. A day is published in
 * a language only when EVERY one of its questions is translated, so nothing
 * half-translated ships. Same indexing rule as English: a day is indexable only
 * if most of its questions are appearing for the first time.
 *
 * Returns the pages plus hreflang groups (day/topic/hub → {en, fr, es, pt}).
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { breadcrumbLd, cta, esc, faqLd, faqSection, langTag, linkGrid, ORIGIN } from "../lib.mjs";
import { countDifferent, questionOfTheDay, TOPICS } from "./quizArchive.mjs";
import { byLevel, subjectLine, subjectsByShare, subjectTable, topicItems } from "./quizFigures.mjs";
import { pickQuestion, pickQuiz } from "./quizPick.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));

export function questionKey(q) {
  return createHash("sha1").update(`${q.question}\u0001${q.options.join("\u0001")}`).digest("hex").slice(0, 16);
}

export function loadTranslations(lang) {
  const file = path.resolve(HERE, `../translations/${lang}.json`);
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
}

const L = {
  fr: {
    base: "/fr/quiz-foot/",
    months: ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"],
    days: ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"],
    dateLabel: (d, m, y) => `${d === 1 ? "1er" : d} ${m} ${y}`,
    home: "VerveQ",
    hubName: "Quiz foot",
    faq: "Questions fréquentes",
    play: "Jouer au quiz du jour",
    from: (href, label) => `(tirée du <a href="${href}">quiz du ${esc(label)}</a>)`,
    topicTag: (n) => `${n} questions · réponses incluses`,
    topicLede: (n, name) => `${n} questions sur ${name}, toutes posées dans le quiz foot du jour de VerveQ. Touche ta réponse : tu vois tout de suite si c'est juste, et ton score avance.`,
    topicDesc: (n, name) => `${n} questions de quiz foot sur ${name} avec les réponses, tirées du quiz foot du jour de VerveQ. Teste-toi, puis joue au quiz d'aujourd'hui.`,
    topicLink: (name) => `Quiz ${name.replace(/^(la |le |l'|les )/i, "")}`,
    nq: (n) => `${n} questions`,
    moreTopics: "Autres thèmes",
    dayTitle: (label) => [`Quiz foot du ${label} — questions et réponses | VerveQ`, `Quiz foot du ${label} — questions et réponses`, `Quiz foot du ${label} | VerveQ`],
    dayH1: (label) => `Quiz foot du ${label}`,
    dayLede: (n, long) => `Voici les ${n} questions du quiz foot du jour de VerveQ du ${long}, les mêmes pour tous les joueurs. Touche ta réponse pour voir si c'est juste. Le quiz en direct ne dure qu'un jour : celui de demain est toujours nouveau.`,
    oneTitle: "La question foot du jour",
    oneLede: (d) => `Une question tirée du quiz du ${d}. Touche ta réponse.`,
    oneAll: "Toutes les questions de ce jour-là, avec les réponses",
    changed: "Depuis, une réponse au moins a changé : elle est corrigée ici, ou la question a été retirée.",
    dayDesc: (long, n, first) => `Le quiz foot VerveQ du ${long} : ${n} questions avec réponses et explications. ${first}`,
    similar: "D'autres questions du même genre",
    otherDays: "Autres jours",
    next: (l) => `Suivant : ${l}`,
    prev: (l) => `Précédent : ${l}`,
    all: "Tous les quiz foot",
    allNote: (n) => `${n} jours de questions`,
    hubTitle: "Quiz foot : questions et réponses — archives | VerveQ",
    hubH1: "Quiz foot : questions et réponses",
    hubTag: (n) => `${n} questions · mis à jour chaque jour`,
    hubLede: (first) => `Tous les quiz foot du jour de VerveQ, avec les réponses, depuis le ${first}. Ligue 1, Premier League, Coupe du monde, transferts, légendes… Parfait pour un quiz entre amis ou pour s'échauffer avant le quiz du jour.`,
    hubDesc: (n, first) => `${n} questions de quiz foot avec réponses : tous les quiz du jour de VerveQ depuis le ${first}, et des quiz par championnat et par thème.`,
    byTopic: "Quiz par thème",
    latest: (l) => `Dernier quiz : ${l}`,
    openDay: (l) => `Ouvrir le quiz du ${l} →`,
    everyDay: "Tous les quiz du jour",
    faqTopic: (n, name) => [
      { q: `Combien y a-t-il de questions sur ${name} ?`, a: `Cette page compte ${n} questions sur ${name}, toutes tirées du quiz foot du jour de VerveQ, avec la réponse à chacune.` },
      { q: "D'où viennent ces questions ?", a: 'Chaque question a été posée dans le <a href="/fr/jeux/quiz-foot-du-jour/">quiz foot du jour</a> de VerveQ. De nouvelles questions sont ajoutées chaque jour.' },
    ],
    faqHub: (total, days) => [
      { q: "D'où viennent ces questions de quiz foot ?", a: "Chaque question a été posée dans le quiz foot du jour de VerveQ. Le quiz de chaque jour est publié avec ses réponses après minuit UTC." },
      { q: "Combien y a-t-il de questions ?", a: `${total} questions différentes dans ${days} quiz du jour. Certaines reviennent après un moment, et de nouvelles arrivent régulièrement.` },
      { q: "Puis-je jouer au quiz d'aujourd'hui ?", a: 'Oui : le <a href="/fr/jeux/quiz-foot-du-jour/">quiz foot du jour</a> est gratuit, dure environ deux minutes et ne demande aucune inscription.' },
    ],
    topics: {
      "premier-league-quiz-questions": ["questions-premier-league", "Premier League", "Quiz Premier League : questions et réponses"],
      "world-cup-quiz-questions": ["questions-coupe-du-monde", "la Coupe du monde", "Quiz Coupe du monde : questions et réponses"],
      "champions-league-quiz-questions": ["questions-ligue-des-champions", "la Ligue des champions", "Quiz Ligue des champions : questions et réponses"],
      "la-liga-quiz-questions": ["questions-liga", "la Liga", "Quiz Liga : questions et réponses"],
      "serie-a-quiz-questions": ["questions-serie-a", "la Serie A", "Quiz Serie A : questions et réponses"],
      "bundesliga-quiz-questions": ["questions-bundesliga", "la Bundesliga", "Quiz Bundesliga : questions et réponses"],
      "ligue-1-quiz-questions": ["questions-ligue-1", "la Ligue 1", "Quiz Ligue 1 : questions et réponses"],
      "eredivisie-quiz-questions": ["questions-eredivisie", "l'Eredivisie", "Quiz Eredivisie : questions et réponses"],
      "transfer-quiz-questions": ["questions-transferts", "les transferts", "Quiz transferts foot : questions et réponses"],
      "international-football-quiz-questions": ["questions-equipes-nationales", "les équipes nationales", "Quiz équipes nationales : questions et réponses"],
      "euros-quiz-questions": ["questions-euro", "l'Euro", "Quiz Euro : questions et réponses"],
      "ballon-dor-quiz-questions": ["questions-ballon-d-or", "le Ballon d'Or", "Quiz Ballon d'Or : questions et réponses"],
      "football-legends-quiz-questions": ["questions-legendes-du-foot", "les légendes du foot", "Quiz légendes du foot : questions et réponses"],
      "womens-football-quiz-questions": ["questions-football-feminin", "le football féminin", "Quiz football féminin : questions et réponses"],
      "football-stadium-quiz": ["quiz-stades-de-foot", "les stades", "Quiz stades de foot : trouve le stade"],
      "guess-the-footballer-picture-quiz": ["quiz-devine-le-joueur-photo", "les joueurs en photo", "Quiz foot : devine le joueur sur la photo"],
      "football-badge-quiz": ["quiz-logos-clubs-de-foot", "les logos de clubs", "Quiz logos de clubs de foot"],
      "football-managers-quiz": ["quiz-entraineurs-de-foot", "les entraîneurs", "Quiz entraîneurs de foot : questions et réponses"],
      "copa-libertadores-quiz-questions": ["questions-copa-libertadores", "la Copa Libertadores et la Copa América", "Quiz Copa Libertadores et Copa América"],
      "famous-football-matches-quiz": ["quiz-matchs-de-legende", "les matchs de légende", "Quiz matchs de légende : questions et réponses"],
      "football-clubs-quiz": ["quiz-clubs-de-foot", "les clubs", "Quiz clubs de foot : surnoms, derbys, histoire"],
      "african-asian-football-quiz": ["quiz-foot-africain-asiatique", "le foot africain et asiatique", "Quiz foot africain et asiatique"],
      "football-rules-quiz": ["quiz-regles-du-foot", "les règles du foot", "Quiz règles du foot : questions et réponses"],
      "goalkeeper-quiz-questions": ["quiz-gardiens-de-but", "les gardiens de but", "Quiz gardiens de but : questions et réponses"],
    },
  },
  es: {
    base: "/es/quiz-futbol/",
    months: ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"],
    days: ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"],
    dateLabel: (d, m, y) => `${d} de ${m} de ${y}`,
    home: "VerveQ",
    hubName: "Quiz de fútbol",
    faq: "Preguntas frecuentes",
    play: "Jugar el quiz de hoy",
    from: (href, label) => `(del <a href="${href}">quiz del ${esc(label)}</a>)`,
    topicTag: (n) => `${n} preguntas · con respuestas`,
    topicLede: (n, name) => `${n} preguntas sobre ${name}, todas del quiz de fútbol diario de VerveQ. Toca tu respuesta: ves al momento si has acertado, y tu puntuación va subiendo.`,
    topicDesc: (n, name) => `${n} preguntas de fútbol sobre ${name} con respuestas, del quiz de fútbol diario de VerveQ. Ponte a prueba y juega el quiz de hoy.`,
    topicLink: (name) => `Quiz de ${name}`.replace(/ de el /, " del "),
    nq: (n) => `${n} preguntas`,
    moreTopics: "Más temas",
    dayTitle: (label) => [`Quiz de fútbol del ${label} — con respuestas | VerveQ`, `Quiz de fútbol del ${label} — con respuestas`, `Quiz de fútbol del ${label}`],
    dayH1: (label) => `Quiz de fútbol del ${label}`,
    dayLede: (n, long) => `Estas son las ${n} preguntas del quiz de fútbol diario de VerveQ del ${long}, las mismas para todos los jugadores. Toca tu respuesta para ver si has acertado. El quiz en directo solo dura un día: el de mañana siempre es nuevo.`,
    oneTitle: "La pregunta de fútbol del día",
    oneLede: (d) => `Una pregunta del quiz del ${d}. Toca tu respuesta.`,
    oneAll: "Todas las preguntas de ese día, con respuestas",
    changed: "Desde entonces ha cambiado al menos una respuesta: aquí está corregida, o la pregunta se ha retirado.",
    dayDesc: (long, n, first) => `El quiz de fútbol de VerveQ del ${long}: ${n} preguntas con respuestas y explicaciones. ${first}`,
    similar: "Más preguntas como estas",
    otherDays: "Otros días",
    next: (l) => `Siguiente: ${l}`,
    prev: (l) => `Anterior: ${l}`,
    all: "Todos los quiz de fútbol",
    allNote: (n) => `${n} días de preguntas`,
    hubTitle: "Preguntas de fútbol con respuestas — archivo | VerveQ",
    hubH1: "Preguntas de fútbol con respuestas",
    hubTag: (n) => `${n} preguntas · se actualiza cada día`,
    hubLede: (first) => `Todos los quiz de fútbol diarios de VerveQ, con las respuestas, desde el ${first}. LaLiga, Premier League, Mundial, fichajes, leyendas… Ideal para un quiz con amigos o para calentar antes del quiz de hoy.`,
    hubDesc: (n, first) => `${n} preguntas de fútbol con respuestas: todos los quiz diarios de VerveQ desde el ${first}, más quiz por liga y por tema.`,
    byTopic: "Quiz por tema",
    latest: (l) => `Último quiz: ${l}`,
    openDay: (l) => `Abrir el quiz del ${l} →`,
    everyDay: "Todos los quiz diarios",
    faqTopic: (n, name) => [
      { q: `¿Cuántas preguntas hay sobre ${name}?`, a: `Esta página tiene ${n} preguntas sobre ${name}, todas del quiz de fútbol diario de VerveQ, con la respuesta de cada una.` },
      { q: "¿De dónde salen las preguntas?", a: 'Cada pregunta apareció en el <a href="/es/juegos/quiz-de-futbol-diario/">quiz de fútbol diario</a> de VerveQ. Cada día se añaden preguntas nuevas.' },
    ],
    faqHub: (total, days) => [
      { q: "¿De dónde salen estas preguntas de fútbol?", a: "Cada pregunta apareció en el quiz de fútbol diario de VerveQ. El quiz de cada día se publica con sus respuestas después de medianoche UTC." },
      { q: "¿Cuántas preguntas hay?", a: `${total} preguntas distintas en ${days} quiz diarios. Algunas vuelven al cabo de un tiempo, y se añaden nuevas con regularidad.` },
      { q: "¿Puedo jugar el quiz de hoy?", a: 'Sí: el <a href="/es/juegos/quiz-de-futbol-diario/">quiz de fútbol diario</a> es gratis, dura unos dos minutos y no necesita registro.' },
    ],
    topics: {
      "premier-league-quiz-questions": ["preguntas-premier-league", "la Premier League", "Quiz de la Premier League: preguntas y respuestas"],
      "world-cup-quiz-questions": ["preguntas-mundial", "el Mundial", "Quiz del Mundial: preguntas y respuestas"],
      "champions-league-quiz-questions": ["preguntas-champions-league", "la Champions League", "Quiz de la Champions: preguntas y respuestas"],
      "la-liga-quiz-questions": ["preguntas-laliga", "LaLiga", "Quiz de LaLiga: preguntas y respuestas"],
      "serie-a-quiz-questions": ["preguntas-serie-a", "la Serie A", "Quiz de la Serie A: preguntas y respuestas"],
      "bundesliga-quiz-questions": ["preguntas-bundesliga", "la Bundesliga", "Quiz de la Bundesliga: preguntas y respuestas"],
      "ligue-1-quiz-questions": ["preguntas-ligue-1", "la Ligue 1", "Quiz de la Ligue 1: preguntas y respuestas"],
      "eredivisie-quiz-questions": ["preguntas-eredivisie", "la Eredivisie", "Quiz de la Eredivisie: preguntas y respuestas"],
      "transfer-quiz-questions": ["preguntas-fichajes", "los fichajes", "Quiz de fichajes: preguntas y respuestas"],
      "international-football-quiz-questions": ["preguntas-selecciones", "las selecciones", "Quiz de selecciones: preguntas y respuestas"],
      "euros-quiz-questions": ["preguntas-eurocopa", "la Eurocopa", "Quiz de la Eurocopa: preguntas y respuestas"],
      "ballon-dor-quiz-questions": ["preguntas-balon-de-oro", "el Balón de Oro", "Quiz del Balón de Oro: preguntas y respuestas"],
      "football-legends-quiz-questions": ["preguntas-leyendas-del-futbol", "las leyendas del fútbol", "Quiz de leyendas del fútbol"],
      "womens-football-quiz-questions": ["preguntas-futbol-femenino", "el fútbol femenino", "Quiz de fútbol femenino: preguntas y respuestas"],
      "football-stadium-quiz": ["quiz-estadios-de-futbol", "los estadios", "Quiz de estadios de fútbol: adivina el estadio"],
      "guess-the-footballer-picture-quiz": ["quiz-adivina-el-futbolista-foto", "los futbolistas en foto", "Quiz: adivina el futbolista por la foto"],
      "football-badge-quiz": ["quiz-escudos-de-futbol", "los escudos", "Quiz de escudos de fútbol"],
      "football-managers-quiz": ["quiz-entrenadores-de-futbol", "los entrenadores", "Quiz de entrenadores: preguntas y respuestas"],
      "copa-libertadores-quiz-questions": ["preguntas-copa-libertadores", "la Copa Libertadores y la Copa América", "Preguntas de la Copa Libertadores y la Copa América"],
      "famous-football-matches-quiz": ["quiz-partidos-historicos", "los partidos históricos", "Quiz de partidos históricos: preguntas y respuestas"],
      "football-clubs-quiz": ["quiz-clubes-de-futbol", "los clubes", "Quiz de clubes: apodos, clásicos e historia"],
      "african-asian-football-quiz": ["quiz-futbol-africano-asiatico", "el fútbol africano y asiático", "Quiz de fútbol africano y asiático"],
      "football-rules-quiz": ["quiz-reglas-del-futbol", "las reglas del fútbol", "Quiz de reglas del fútbol: preguntas y respuestas"],
      "goalkeeper-quiz-questions": ["quiz-porteros-de-futbol", "los porteros", "Quiz de porteros: preguntas y respuestas"],
    },
  },
  pt: {
    base: "/pt/quiz-futebol/",
    months: ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"],
    days: ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"],
    dateLabel: (d, m, y) => `${d} de ${m} de ${y}`,
    home: "VerveQ",
    hubName: "Quiz de futebol",
    faq: "Perguntas frequentes",
    play: "Jogar o quiz de hoje",
    from: (href, label) => `(do <a href="${href}">quiz de ${esc(label)}</a>)`,
    topicTag: (n) => `${n} perguntas · com respostas`,
    topicLede: (n, name) => `${n} perguntas sobre ${name}, todas do quiz de futebol diário do VerveQ. Toque na sua resposta: você vê na hora se acertou, e sua pontuação vai subindo.`,
    topicDesc: (n, name) => `${n} perguntas de futebol sobre ${name} com respostas, do quiz de futebol diário do VerveQ. Teste o que você sabe e jogue o quiz de hoje.`,
    topicLink: (name) => `Quiz: ${name.replace(/^(o|a|os|as) /, "")}`.replace(/: ./, (s) => s.toUpperCase()),
    nq: (n) => `${n} perguntas`,
    moreTopics: "Mais temas",
    dayTitle: (label) => [`Quiz de futebol de ${label} — com respostas | VerveQ`, `Quiz de futebol de ${label} — com respostas`, `Quiz de futebol de ${label}`],
    dayH1: (label) => `Quiz de futebol de ${label}`,
    dayLede: (n, long) => `Estas são as ${n} perguntas do quiz de futebol diário do VerveQ de ${long}, as mesmas para todos os jogadores. Toque na sua resposta para ver se acertou. O quiz ao vivo dura só um dia: o de amanhã é sempre novo.`,
    oneTitle: "A pergunta de futebol do dia",
    oneLede: (d) => `Uma pergunta do quiz de ${d}. Toque na sua resposta.`,
    oneAll: "Todas as perguntas desse dia, com respostas",
    changed: "Desde então, pelo menos uma resposta mudou: aqui ela está corrigida, ou a pergunta foi retirada.",
    dayDesc: (long, n, first) => `O quiz de futebol do VerveQ de ${long}: ${n} perguntas com respostas e explicações. ${first}`,
    similar: "Mais perguntas como estas",
    otherDays: "Outros dias",
    next: (l) => `Próximo: ${l}`,
    prev: (l) => `Anterior: ${l}`,
    all: "Todos os quizzes de futebol",
    allNote: (n) => `${n} dias de perguntas`,
    hubTitle: "Perguntas de futebol com respostas — arquivo | VerveQ",
    hubH1: "Perguntas de futebol com respostas",
    hubTag: (n) => `${n} perguntas · atualizado todo dia`,
    hubLede: (first) => `Todos os quizzes de futebol diários do VerveQ, com as respostas, desde ${first}. Copa do Mundo, Champions League, Premier League, transferências, lendas… Bom para um quiz com os amigos ou para aquecer antes do quiz de hoje.`,
    hubDesc: (n, first) => `${n} perguntas de futebol com respostas: todos os quizzes diários do VerveQ desde ${first}, mais quizzes por campeonato e por tema.`,
    byTopic: "Quiz por tema",
    latest: (l) => `Último quiz: ${l}`,
    openDay: (l) => `Abrir o quiz de ${l} →`,
    everyDay: "Todos os quizzes diários",
    faqTopic: (n, name) => [
      { q: `Quantas perguntas há sobre ${name}?`, a: `Esta página tem ${n} perguntas sobre ${name}, todas do quiz de futebol diário do VerveQ, cada uma com a resposta.` },
      { q: "De onde vêm as perguntas?", a: 'Cada pergunta apareceu no <a href="/pt/jogos/quiz-de-futebol-diario/">quiz de futebol diário</a> do VerveQ. O arquivo cresce todo dia.' },
    ],
    faqHub: (total, days) => [
      { q: "De onde vêm estas perguntas de futebol?", a: "Cada pergunta apareceu no quiz de futebol diário do VerveQ. O quiz de cada dia é publicado com as respostas depois da meia-noite UTC (21h em Brasília)." },
      { q: "Quantas perguntas há?", a: `${total} perguntas diferentes em ${days} quizzes diários. Algumas voltam depois de um tempo, e perguntas novas entram sempre.` },
      { q: "Posso jogar o quiz de hoje?", a: 'Sim: o <a href="/pt/jogos/quiz-de-futebol-diario/">quiz de futebol diário</a> é grátis, leva uns dois minutos e não pede cadastro.' },
    ],
    topics: {
      "premier-league-quiz-questions": ["perguntas-premier-league", "a Premier League", "Quiz da Premier League: perguntas e respostas"],
      "world-cup-quiz-questions": ["perguntas-copa-do-mundo", "a Copa do Mundo", "Quiz da Copa do Mundo: perguntas e respostas"],
      "champions-league-quiz-questions": ["perguntas-champions-league", "a Champions League", "Quiz da Champions: perguntas e respostas"],
      "la-liga-quiz-questions": ["perguntas-la-liga", "La Liga", "Quiz de La Liga: perguntas e respostas"],
      "serie-a-quiz-questions": ["perguntas-campeonato-italiano", "o Campeonato Italiano", "Quiz do Campeonato Italiano: perguntas e respostas"],
      "bundesliga-quiz-questions": ["perguntas-bundesliga", "a Bundesliga", "Quiz da Bundesliga: perguntas e respostas"],
      "ligue-1-quiz-questions": ["perguntas-ligue-1", "a Ligue 1", "Quiz da Ligue 1: perguntas e respostas"],
      "eredivisie-quiz-questions": ["perguntas-eredivisie", "a Eredivisie", "Quiz da Eredivisie: perguntas e respostas"],
      "transfer-quiz-questions": ["perguntas-transferencias", "as transferências", "Quiz de transferências: perguntas e respostas"],
      "international-football-quiz-questions": ["perguntas-selecoes", "as seleções", "Quiz de seleções: perguntas e respostas"],
      "euros-quiz-questions": ["perguntas-eurocopa", "a Eurocopa", "Quiz da Eurocopa: perguntas e respostas"],
      "ballon-dor-quiz-questions": ["perguntas-bola-de-ouro", "a Bola de Ouro", "Quiz da Bola de Ouro: perguntas e respostas"],
      "football-legends-quiz-questions": ["perguntas-lendas-do-futebol", "as lendas do futebol", "Quiz de lendas do futebol"],
      "womens-football-quiz-questions": ["perguntas-futebol-feminino", "o futebol feminino", "Quiz de futebol feminino: perguntas e respostas"],
      "football-stadium-quiz": ["quiz-estadios-de-futebol", "os estádios", "Quiz de estádios de futebol: adivinhe o estádio"],
      "guess-the-footballer-picture-quiz": ["quiz-adivinhe-o-jogador-foto", "os jogadores na foto", "Quiz: adivinhe o jogador pela foto"],
      "football-badge-quiz": ["quiz-escudos-de-futebol", "os escudos", "Quiz de escudos de futebol"],
      "football-managers-quiz": ["quiz-tecnicos-de-futebol", "os técnicos", "Quiz de técnicos: perguntas e respostas"],
      "copa-libertadores-quiz-questions": ["perguntas-libertadores", "a Libertadores e a Copa América", "Perguntas da Libertadores e da Copa América"],
      "famous-football-matches-quiz": ["quiz-jogos-historicos", "os jogos históricos", "Quiz de jogos históricos: perguntas e respostas"],
      "football-clubs-quiz": ["quiz-clubes-de-futebol", "os clubes", "Quiz de clubes: apelidos, clássicos e história"],
      "african-asian-football-quiz": ["quiz-futebol-africano-asiatico", "o futebol africano e asiático", "Quiz de futebol africano e asiático"],
      "football-rules-quiz": ["quiz-regras-do-futebol", "as regras do futebol", "Quiz de regras do futebol: perguntas e respostas"],
      "goalkeeper-quiz-questions": ["quiz-goleiros", "os goleiros", "Quiz de goleiros: perguntas e respostas"],
    },
  },
};

function fit(cands) {
  return cands.find((t) => t.length <= 60) ?? cands[cands.length - 1];
}

/** Cut to ≤152 chars on a word boundary, with an ellipsis when cut. */
function clip(text) {
  if (text.length <= 155) return text;
  return text.slice(0, 152).replace(/\s+\S*$/, "") + "…";
}

export function buildIntlQuizArchive(archive, lang, { minFresh = 5, minTopic = 10 } = {}) {
  const loc = L[lang];
  const tr = loadTranslations(lang);
  const label = (iso, weekday = false) => {
    const d = new Date(`${iso}T12:00:00Z`);
    const s = loc.dateLabel(d.getUTCDate(), loc.months[d.getUTCMonth()], d.getUTCFullYear());
    return weekday ? `${loc.days[d.getUTCDay()]}${lang === "pt" ? "," : ""} ${s}` : s;
  };
  const translate = (q) => {
    const t = q.tr?.[lang] ?? tr[questionKey(q)];
    if (!t || !Array.isArray(t.options) || t.options.length !== q.options.length) return null;
    const idx = q.options.indexOf(q.correctAnswer);
    if (idx < 0) return null;
    return { ...q, question: t.question, options: t.options, correctAnswer: t.options[idx], explanation: t.explanation ?? null };
  };

  const allDays = [...(archive?.days ?? [])].sort((a, b) => (a.date < b.date ? 1 : -1));
  // Freshness is judged on the full archive (a translated day can't be "new"
  // just because an earlier day is untranslated).
  const fresh = new Map();
  {
    const seen = new Set();
    for (const day of [...allDays].reverse()) {
      const keys = day.questions.map((q) => `${q.question}|${q.imageUrl ?? ""}`);
      fresh.set(day.date, keys.filter((k) => !seen.has(k)).length);
      keys.forEach((k) => seen.add(k));
    }
  }
  const days = allDays
    .map((d) => ({ ...d, tq: d.questions.map(translate) }))
    .filter((d) => d.tq.every(Boolean));
  const pages = [];
  const groups = [];
  if (days.length === 0) return { pages, groups, dayCount: 0, ofTheDay: null };

  const HOME = { name: loc.home, path: "/" };
  const HUB = { name: loc.hubName, path: loc.base };

  const quizOf = (questions, from) => pickQuiz(questions, { lang, href: `/daily?ref=seo_quiz_score_${lang}`, label: loc.play, ...(from ? { from } : {}) });

  // ── Topics ──
  const topicPages = [];
  const found = TOPICS.map((topic) => ({ topic, all: topicItems(topic, days, (day) => day.tq) })).filter(({ all }) => all.length >= minTopic);
  const ranked = subjectsByShare(found.map(({ topic }) => topic));
  for (const { topic, all } of found) {
    const [slug, name, h1] = loc.topics[topic.slug];
    const items = byLevel(all, lang);
    const p = `${loc.base}${slug}/`;
    const n = items.length;
    const crumbs = [HOME, HUB, { name: h1.split(":")[0].trim(), path: p }];
    const faqs = loc.faqTopic(n, name);
    topicPages.push({
      enSlug: topic.slug,
      name,
      count: n,
      page: {
        path: p,
        lastmod: all[0].date,
        lang,
        title: fit([`${h1} (${n}) | VerveQ`, `${h1} | VerveQ`, h1]),
        description: clip(loc.topicDesc(n, name)),
        breadcrumbs: crumbs,
        jsonLd: [breadcrumbLd(crumbs), faqLd(faqs)],
        body: `<div class="seo-hero"><span class="seo-tag">${esc(loc.topicTag(n))}</span>
<h1>${esc(h1)}</h1>
<p class="seo-lede">${esc(loc.topicLede(n, name))}</p>
${subjectLine(ranked, topic.slug, name, lang)}
${cta(`/daily?ref=seo_quiz_topic_${lang}`, loc.play)}</div>
${quizOf(items.map((it) => it.q), (i) => loc.from(`${loc.base}${items[i].date}/`, label(items[i].date)))}
${faqSection(faqs, loc.faq)}
<h2>${esc(loc.moreTopics)}</h2>
<div id="seo-topic-links"></div>`,
      },
    });
  }
  const topicLinks = topicPages.map((t) => ({ href: t.page.path, label: loc.topicLink(t.name), note: loc.nq(t.count) }));
  for (const t of topicPages) {
    t.page.body = t.page.body.replace('<div id="seo-topic-links"></div>', linkGrid(topicLinks.filter((l) => l.href !== t.page.path)));
    pages.push(t.page);
    groups.push({ key: `topic:${t.enSlug}`, lang, path: t.page.path, en: `/football-quiz/${t.enSlug}/` });
  }

  // ── Days ──
  days.forEach((day, i) => {
    const indexable = fresh.get(day.date) >= minFresh;
    const newer = days[i - 1];
    const older = days[i + 1];
    const p = `${loc.base}${day.date}/`;
    const long = label(day.date, true);
    const crumbs = [HOME, HUB, { name: label(day.date), path: p }];
    const topics = [...new Set(day.tq.map((q) => TOPICS.find((t) => t.cats.includes(q.category))?.slug).filter(Boolean))]
      .map((s) => topicPages.find((t) => t.enSlug === s))
      .filter(Boolean);
    pages.push({
      path: p,
      lastmod: day.date,
      lang,
      title: fit(loc.dayTitle(label(day.date))),
      description: clip(loc.dayDesc(long, day.tq.length, day.tq[0].question)),
      breadcrumbs: crumbs,
      ogType: "article",
      ...(indexable ? {} : { robots: "noindex, follow", noSitemap: true }),
      jsonLd: [
        breadcrumbLd(crumbs),
        { "@context": "https://schema.org", "@type": "Quiz", name: loc.dayH1(label(day.date)), url: `${ORIGIN}${p}`, inLanguage: langTag(lang), datePublished: day.date, numberOfQuestions: day.tq.length },
      ],
      body: `<div class="seo-hero"><span class="seo-tag">${esc(long)}</span>
<h1>${esc(loc.dayH1(label(day.date)))}</h1>
<p class="seo-lede">${esc(loc.dayLede(day.tq.length, long))}</p>${day.changed ? `
<p class="seo-note">${esc(loc.changed)}</p>` : ""}
${cta(`/daily?ref=seo_quiz_day_${lang}`, loc.play)}</div>
${quizOf(day.tq)}
${topics.length ? `<h2>${esc(loc.similar)}</h2>${linkGrid(topics.map((t) => ({ href: t.page.path, label: loc.topicLink(t.name), note: loc.nq(t.count) })))}` : ""}
<h2>${esc(loc.otherDays)}</h2>
${linkGrid([
  ...(newer ? [{ href: `${loc.base}${newer.date}/`, label: loc.next(label(newer.date)) }] : []),
  ...(older ? [{ href: `${loc.base}${older.date}/`, label: loc.prev(label(older.date)) }] : []),
  { href: loc.base, label: loc.all, note: loc.allNote(days.length) },
])}`,
    });
    groups.push({ key: `day:${day.date}`, lang, path: p, en: `/football-quiz/${day.date}/` });
  });

  // ── Hub ──
  const latest = days[0];
  const first = label(days[days.length - 1].date);
  const total = countDifferent(days).toLocaleString(lang);
  const byMonth = new Map();
  for (const d of days) {
    const k = d.date.slice(0, 7);
    if (!byMonth.has(k)) byMonth.set(k, []);
    byMonth.get(k).push(d);
  }
  const monthsHtml = [...byMonth.entries()]
    .map(([ym, list]) => {
      const [y, m] = ym.split("-");
      const mn = loc.months[Number(m) - 1];
      return `<h3>${mn[0].toUpperCase()}${mn.slice(1)} ${y}</h3><p>${list.map((d) => `<a href="${loc.base}${d.date}/">${Number(d.date.slice(8))} ${mn.slice(0, 4)}</a>`).join(" · ")}</p>`;
    })
    .join("\n");
  const hubCrumbs = [HOME, HUB];
  const faqs = loc.faqHub(total, days.length);
  pages.push({
    path: loc.base,
    lastmod: days[0].date,
    lang,
    title: loc.hubTitle,
    description: clip(loc.hubDesc(total, first)),
    breadcrumbs: hubCrumbs,
    jsonLd: [breadcrumbLd(hubCrumbs), faqLd(faqs)],
    body: `<div class="seo-hero"><span class="seo-tag">${esc(loc.hubTag(total))}</span>
<h1>${esc(loc.hubH1)}</h1>
<p class="seo-lede">${esc(loc.hubLede(first))}</p>
${cta(`/daily?ref=seo_quiz_hub_${lang}`, loc.play)}</div>
<h2>${esc(loc.byTopic)}</h2>
${linkGrid(topicLinks)}
${subjectTable(ranked, (slug) => { const t = topicPages.find((p) => p.enSlug === slug); return { href: t.page.path, label: t.name[0].toUpperCase() + t.name.slice(1) }; }, (iso) => label(iso), lang)}
<h2>${esc(loc.latest(label(latest.date, true)))}</h2>
${quizOf(latest.tq)}
<p><a href="${loc.base}${latest.date}/">${esc(loc.openDay(label(latest.date)))}</a></p>
<h2>${esc(loc.everyDay)}</h2>
${monthsHtml}
${faqSection(faqs, loc.faq)}`,
  });
  groups.push({ key: "hub", lang, path: loc.base, en: "/football-quiz/" });

  const one = questionOfTheDay(days[0].tq);
  const ofTheDay = one && {
    question: one.question,
    html: `<h2>${esc(loc.oneTitle)}</h2>
<p>${esc(loc.oneLede(label(days[0].date)))}</p>
${pickQuestion(one, null, { lang })}
<p><a href="${loc.base}${days[0].date}/">${esc(loc.oneAll)}</a></p>`,
  };
  return { pages, groups, dayCount: days.length, ofTheDay };
}
