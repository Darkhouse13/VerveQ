/**
 * Figures only VerveQ has: how people score in its games, and the numbers its
 * Higher or Lower deals. Counted by hand on 28 December 2026; the way each was
 * counted is told next to it. Do not round up, and count again before changing.
 */
import { esc } from "../lib.mjs";

const table = (head, rows) =>
  `<table class="seo-fit"><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows
    .map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`)
    .join("")}</tbody></table>`;

/** Every club of 2010/11 to 2024/25 in the game's own table: middle half, fewest, most. Ligue 1 without 2019/20. */
const LEAGUES = [
  { league: "Premier League", scored: [41, 64, [20, "Sheffield United", "2020/21"], [106, "Manchester City", "2017/18"]], conceded: [44, 62, [22, "Liverpool", "2018/19"], [104, "Sheffield United", "2023/24"]] },
  { league: "La Liga", scored: [39, 58, [22, "Córdoba", "2014/15"], [121, "Real Madrid", "2011/12"]], conceded: [43, 59, [18, "Atlético Madrid", "2015/16"], [94, "Osasuna", "2016/17"]] },
  { league: "Serie A", scored: [39, 61, [24, "Cesena, Sampdoria", "2011/12, 2022/23"], [98, "Atalanta", "2019/20"]], conceded: [43, 59, [20, "Juventus", "2011/12, 2015/16"], [92, "Crotone", "2020/21"]] },
  { league: "Bundesliga", scored: [39, 60, [24, "Kaiserslautern", "2011/12"], [100, "Bayern Munich", "2019/20"]], conceded: [44, 59, [17, "Bayern Munich", "2015/16"], [86, "Schalke, Darmstadt", "2020/21, 2023/24"]] },
  { league: "Ligue 1", scored: [39, 56, [21, "Arles-Avignon", "2010/11"], [108, "Paris Saint-Germain", "2017/18"]], conceded: [41, 57, [19, "Paris Saint-Germain", "2015/16"], [91, "Bordeaux", "2021/22"]] },
];

const T = {
  en: {
    initials: {
      head: "Initials with the most answers",
      p: (a, n) => `${a} has the most right answers: ${n} names in our database fit it. The famous ones come to mind first, but any of the others scores the same.`,
      cols: ["Initials", "Best known", "Names that count"],
    },
    to: "to",
    league: {
      head: "Numbers worth knowing",
      intro: "Every run compares one stat within one season. These are the figures of all clubs in five leagues, from 2010/11 to 2024/25. Half of the clubs finished between the two numbers under the league.",
      scored: "Goals scored in a season", conceded: "Goals conceded in a season",
      cols: ["League", "Fewest", "Most"],
      facts: ["Champions concede little: only 5 of 75 let in more than 40.", "Three in four clubs in the relegation places conceded 60 or more.", "Four in five promoted clubs finished in the lower half for goals scored."],
      note: "The 2019/20 Ligue 1 season, which was cut short, is not in the tables.",
    },
    blitz: {
      head: "What the best rounds have in common",
      p: ["Not speed. We compared the best round of 87 players, up to December 2026. The top quarter answered about eleven questions, the bottom quarter about nine. The difference is in the misses: three for the top quarter, seven for the bottom one.", "A miss costs three seconds, so seven of them burn a third of the minute. Read the question to the end, and guess only when you are down to two answers."],
    },
    older: {
      head: "What is a good score?",
      p: "Seven out of ten is typical. With eight you beat seven players in ten. All ten is rare: one player in 42.",
      cols: ["Score", "Players"], rows: ["10", "8 or 9", "6 or 7", "5 or fewer"], pct: (n) => `${n}%`,
      note: "Counted on the first daily game of 1,146 players, 28 September to 28 December 2026.",
    },
  },
  fr: {
    initials: {
      head: "Les initiales avec le plus de réponses",
      p: (a, n) => `${a} a le plus de bonnes réponses : ${n} noms de notre base conviennent. On pense d'abord aux plus connus, mais tous les autres rapportent autant.`,
      cols: ["Initiales", "Les plus connus", "Noms acceptés"],
    },
    to: "à",
    league: {
      head: "Les chiffres à connaître",
      intro: "Chaque partie compare une même stat sur une même saison. Voici les chiffres de tous les clubs de cinq championnats, de 2010/11 à 2024/25. La moitié des clubs se situe entre les deux nombres sous le championnat.",
      scored: "Buts marqués sur une saison", conceded: "Buts encaissés sur une saison",
      cols: ["Championnat", "Le moins", "Le plus"],
      facts: ["Les champions encaissent peu : 5 sur 75 seulement ont pris plus de 40 buts.", "Trois clubs relégables sur quatre ont encaissé 60 buts ou plus.", "Quatre promus sur cinq ont fini dans la moitié basse pour les buts marqués."],
      note: "La Ligue 1 2019/20, arrêtée avant la fin, n'est pas dans les tableaux.",
    },
    blitz: {
      head: "Ce que les meilleures parties ont en commun",
      p: ["Pas la vitesse. Nous avons comparé la meilleure partie de 87 joueurs, jusqu'en décembre 2026. Le meilleur quart a répondu à environ onze questions, le dernier quart à environ neuf. La différence, ce sont les erreurs : trois pour le meilleur quart, sept pour le dernier.", "Une erreur coûte trois secondes : avec sept, un tiers de la minute est parti. Lis la question jusqu'au bout et ne tente ta chance que s'il te reste deux réponses possibles."],
    },
    older: {
      head: "C'est quoi, un bon score ?",
      p: "Sept sur dix, c'est le score typique. Avec huit, tu fais mieux que sept joueurs sur dix. Le sans-faute est rare : un joueur sur 42.",
      cols: ["Score", "Joueurs"], rows: ["10", "8 ou 9", "6 ou 7", "5 ou moins"], pct: (n) => `${n} %`,
      note: "Compté sur la première partie du jour de 1 146 joueurs, du 28 septembre au 28 décembre 2026.",
    },
  },
  es: {
    initials: {
      head: "Las iniciales con más respuestas",
      p: (a, n) => `${a} tiene más respuestas correctas que ninguna: encajan ${n} nombres de nuestra base de datos. Primero vienen a la cabeza los famosos, pero cualquiera de los demás puntúa igual.`,
      cols: ["Iniciales", "Los más conocidos", "Nombres válidos"],
    },
    to: "a",
    league: {
      head: "Cifras que conviene saber",
      intro: "Cada partida compara una misma estadística de una misma temporada. Estas son las cifras de todos los clubes de cinco ligas, de 2010/11 a 2024/25. La mitad de los clubes queda entre los dos números que hay bajo la liga.",
      scored: "Goles a favor en una temporada", conceded: "Goles en contra en una temporada",
      cols: ["Liga", "Menos", "Más"],
      facts: ["Los campeones encajan poco: solo 5 de 75 recibieron más de 40 goles.", "Tres de cada cuatro equipos en puestos de descenso encajaron 60 goles o más.", "Cuatro de cada cinco recién ascendidos acabaron en la mitad baja en goles a favor."],
      note: "La Ligue 1 2019/20, que no se terminó, no entra en las tablas.",
    },
    blitz: {
      head: "Qué tienen en común las mejores partidas",
      p: ["No es la velocidad. Comparamos la mejor partida de 87 jugadores, hasta diciembre de 2026. El mejor cuarto respondió unas once preguntas; el último, unas nueve. La diferencia está en los fallos: tres en el mejor cuarto, siete en el último.", "Un fallo cuesta tres segundos: con siete se va un tercio del minuto. Lee la pregunta hasta el final y arriesga solo cuando te queden dos opciones."],
    },
    older: {
      head: "¿Qué es una buena puntuación?",
      p: "Siete de diez es lo normal. Con ocho superas a siete de cada diez jugadores. El pleno es raro: uno de cada 42.",
      cols: ["Puntuación", "Jugadores"], rows: ["10", "8 o 9", "6 o 7", "5 o menos"], pct: (n) => `${n} %`,
      note: "Contado en la primera partida diaria de 1.146 jugadores, del 28 de septiembre al 28 de diciembre de 2026.",
    },
  },
  pt: {
    initials: {
      head: "As iniciais com mais respostas",
      p: (a, n) => `${a} é a dupla com mais respostas certas: ${n} nomes do nosso banco de dados servem. Os famosos vêm à cabeça primeiro, mas qualquer um dos outros vale os mesmos pontos.`,
      cols: ["Iniciais", "Os mais conhecidos", "Nomes que valem"],
    },
    to: "a",
    league: {
      head: "Números que vale a pena saber",
      intro: "Cada partida compara a mesma estatística na mesma temporada. Estes são os números de todos os clubes de cinco ligas, de 2010/11 a 2024/25. Metade dos clubes fica entre os dois números abaixo da liga.",
      scored: "Gols marcados em uma temporada", conceded: "Gols sofridos em uma temporada",
      cols: ["Liga", "Menos", "Mais"],
      facts: ["Campeão sofre poucos gols: só 5 de 75 levaram mais de 40.", "Três em cada quatro times na zona de rebaixamento sofreram 60 gols ou mais.", "Quatro em cada cinco times recém-promovidos terminaram na metade de baixo em gols marcados."],
      note: "A Ligue 1 2019/20, encerrada antes do fim, ficou fora das tabelas.",
    },
    blitz: {
      head: "O que as melhores partidas têm em comum",
      p: ["Não é a velocidade. Comparamos a melhor partida de 87 jogadores, até dezembro de 2026. O melhor quarto respondeu a cerca de onze perguntas; o último, a cerca de nove. A diferença está nos erros: três no melhor quarto, sete no último.", "Cada erro custa três segundos: com sete, lá se vai um terço do minuto. Leia a pergunta até o fim e só chute quando restarem duas opções."],
    },
    older: {
      head: "Qual é uma boa pontuação?",
      p: "Sete de dez é o normal. Com oito, você supera sete em cada dez jogadores. Acertar as dez é raro: um em cada 42.",
      cols: ["Pontuação", "Jogadores"], rows: ["10", "8 ou 9", "6 ou 7", "5 ou menos"], pct: (n) => `${n}%`,
      note: "Contado na primeira partida diária de 1.146 jogadores, de 28 de setembro a 28 de dezembro de 2026.",
    },
  },
};

/** Higher or Lower: what is usual, lowest and highest in five leagues. */
export function leagueNumbers(lang) {
  const { to, league: t } = T[lang];
  const end = ([n, club, season]) => `<strong>${n}</strong><br><span class="seo-under">${esc(club)}, ${esc(season)}</span>`;
  const part = (title, key) =>
    `<h3>${esc(title)}</h3>\n${table(t.cols, LEAGUES.map((l) => { const [a, b, low, high] = l[key]; return [`<strong>${esc(l.league)}</strong><br><span class="seo-keep">${a} ${to} ${b}</span>`, end(low), end(high)]; }))}`;
  return `<h2>${esc(t.head)}</h2>
<p>${esc(t.intro)}</p>
${part(t.scored, "scored")}
${part(t.conceded, "conceded")}
<ul>${t.facts.map((f) => `<li>${esc(f)}</li>`).join("")}</ul>
<p class="seo-note">${esc(t.note)}</p>`;
}

/** 60-second quiz: the best round of each of 87 players, in four quarters. */
export function blitzFigures(lang) {
  const t = T[lang].blitz;
  return `<h2>${esc(t.head)}</h2>\n${t.p.map((p) => `<p>${esc(p)}</p>`).join("\n")}`;
}

/** Who's Older: 27, 313, 577 and 229 of 1,146 first daily games. */
export function olderScores(lang) {
  const t = T[lang].older;
  const counts = [27, 313, 577, 229];
  const all = counts.reduce((a, b) => a + b, 0);
  return `<h2>${esc(t.head)}</h2>
<p>${esc(t.p)}</p>
${table(t.cols, t.rows.map((r, i) => [`<strong>${esc(r)}</strong>`, esc(t.pct(Math.round((100 * counts[i]) / all)))]))}
<p class="seo-note">${esc(t.note)}</p>`;
}

/** Survival: the initials most names fit. `rows` = initialsExamples() in build.mjs, counted at every build. */
export function initialsTable(rows, lang) {
  const t = T[lang].initials;
  return `<h2>${esc(t.head)}</h2>
<p>${esc(t.p(rows[0].initials, rows[0].count))}</p>
${table(t.cols, rows.map((r) => [`<strong>${esc(r.initials)}</strong>`, `<span style="hyphens:manual">${esc(r.players.join(", "))}</span>`, String(r.count)]))}`;
}
