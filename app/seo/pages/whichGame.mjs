/**
 * "Which game suits you?" on the four game hubs: the list above it says what
 * each game is, this says when to play which.
 *
 * The times are the median finished game, 28 November to 28 December 2026
 * (PostHog, game_completed.duration_seconds): Who's Older 49 s (519 games),
 * daily quiz 85 s (252), Forgotten Club 102 s (42), Missing Letters 121 s
 * (662), initials 127 s (185). Top 10 is left out: 14 games say nothing yet.
 */
import { esc } from "../lib.mjs";

const COPY = {
  en: {
    title: "Which game suits you?",
    rows: [
      ["You have one minute", "{older} Ten taps, about 50 seconds, nothing to type. The {blitz} stops at 60 seconds, or sooner: a wrong answer takes three off the clock."],
      ["You want one game a day", "The {daily} is ten questions, about a minute and a half. {letters} is ten names in about two minutes, {forgotten} five players in under two, and {top10} one list. All four are the same for everyone and change at midnight UTC, so you can compare scores."],
      ["You want to keep playing", "{career}, {grid} and {hol} have no daily limit. There are also more rounds of {letters}, {older} and {top10} once today's is done."],
      ["You know where everyone played", "{career}: you see a player's clubs and say who he is. {forgotten} does the opposite: you get the player and name his clubs. {grid} asks for someone who fits a club and a country."],
      ["You want it hard", "The {survival} gives you initials and three lives, and takes any professional who fits. A run is about two minutes. Everyone gets the same initials that day."],
      ["You are with friends", "Open a room in {duels} and send the code. Two to five people answer the same questions at the same time."],
    ],
    note: "The times are how long a finished game usually took between 28 November and 28 December 2026.",
  },
  fr: {
    title: "Quel jeu est fait pour toi ?",
    rows: [
      ["Tu as une minute", "{older} Dix duels en 50 secondes environ, sans rien écrire. Le {blitz} s'arrête à 60 secondes, ou avant : une erreur en retire trois."],
      ["Tu veux un jeu par jour", "Le {daily} : dix questions, une minute et demie environ. {letters} : dix noms en deux minutes environ. {forgotten} : cinq joueurs en moins de deux minutes. {top10} : une seule liste. Les quatre sont les mêmes pour tout le monde et changent à minuit UTC, donc les scores se comparent."],
      ["Tu veux enchaîner", "{career}, {grid} et {hol} : aucune limite par jour. Il y a aussi d'autres manches de {letters}, {older} et {top10} une fois celle du jour terminée."],
      ["Tu connais les carrières par cœur", "{career} : tu vois ses clubs, à toi de trouver qui c'est. {forgotten} fait l'inverse : tu as le joueur, tu cites ses clubs. {grid} demande un joueur qui colle à un club et à un pays."],
      ["Tu cherches la difficulté", "Le {survival} te donne des initiales et trois vies, et accepte n'importe quel pro qui correspond. Une partie dure environ deux minutes. Les initiales du jour sont les mêmes pour tous."],
      ["Tu joues avec des amis", "Ouvre un salon dans {duels} et envoie le code. De deux à cinq joueurs répondent aux mêmes questions en même temps."],
    ],
    note: "Les durées sont celles d'une partie terminée habituelle, entre le 28 novembre et le 28 décembre 2026.",
  },
  es: {
    title: "¿Qué juego va contigo?",
    rows: [
      ["Tienes un minuto", "{older} Diez toques, unos 50 segundos, sin escribir nada. El {blitz} termina a los 60 segundos, o antes: cada error quita tres."],
      ["Quieres un juego al día", "El {daily} son diez preguntas, más o menos un minuto y medio. {letters} son diez nombres en unos dos minutos, {forgotten} son cinco jugadores en menos de dos, y {top10} es una sola lista. Los cuatro son iguales para todo el mundo y cambian a medianoche UTC, así que los resultados se pueden comparar."],
      ["Quieres seguir jugando", "{career}, {grid} y {hol}: sin límite diario. También hay más rondas de {letters}, {older} y {top10} cuando acabas la de hoy."],
      ["Te sabes las carreras de memoria", "{career}: ves sus clubes y dices quién es. {forgotten} es al revés: te da el jugador y tú dices sus clubes. {grid} pide un jugador que encaje con un club y un país."],
      ["Buscas algo difícil", "El {survival} te da unas iniciales y tres vidas, y vale cualquier profesional que encaje. Una partida dura unos dos minutos. Las iniciales del día son las mismas para todos."],
      ["Estás con amigos", "Abre una sala en {duels} y envía el código. De dos a cinco personas responden las mismas preguntas a la vez."],
    ],
    note: "Los tiempos son lo que suele durar una partida terminada, entre el 28 de noviembre y el 28 de diciembre de 2026.",
  },
  pt: {
    title: "Qual jogo combina com você?",
    rows: [
      ["Você tem um minuto", "{older} Dez toques, uns 50 segundos, sem digitar nada. O {blitz} acaba em 60 segundos, ou antes: cada erro tira três."],
      ["Você quer um jogo por dia", "O {daily} são dez perguntas, mais ou menos um minuto e meio. {letters} são dez nomes em uns dois minutos, {forgotten} são cinco jogadores em menos de dois, e {top10} é uma lista só. Os quatro são iguais para todo mundo e mudam à meia-noite UTC, 21h em Brasília, então dá para comparar os resultados."],
      ["Você quer continuar jogando", "{career}, {grid} e {hol}: sem limite por dia. Também há mais rodadas de {letters}, {older} e {top10} quando você termina a de hoje."],
      ["Você sabe a carreira de todo mundo", "{career}: você vê os clubes e diz quem é. {forgotten} faz o contrário: dá o jogador e você diz os clubes. {grid} pede um jogador que combine com um clube e um país."],
      ["Você quer algo difícil", "O {survival} dá as iniciais e três vidas, e vale qualquer profissional que combine. Uma partida dura uns dois minutos. As iniciais do dia são as mesmas para todos."],
      ["Você está com amigos", "Abra uma sala em {duels} e mande o código. De duas a cinco pessoas respondem às mesmas perguntas ao mesmo tempo."],
    ],
    note: "Os tempos são o que costuma durar uma partida terminada, entre 28 de novembro e 28 de dezembro de 2026.",
  },
};

/** `games`: key -> { href, label } in this language, every game the text names. */
export function whichGame(lang, games) {
  const { title, rows, note } = COPY[lang];
  const linked = (text) =>
    text.split(/(\{\w+\})/).map((part) => {
      const key = /^\{(\w+)\}$/.exec(part)?.[1];
      if (!key) return esc(part);
      if (!games[key]) throw new Error(`whichGame ${lang}: no page for "${key}"`);
      return `<a href="${games[key].href}">${esc(games[key].label)}</a>`;
    }).join("");
  return `<h2>${esc(title)}</h2>
${rows.map(([when, text]) => `<h3>${esc(when)}</h3>\n<p>${linked(text)}</p>`).join("\n")}
<p class="seo-note">${esc(note)}</p>`;
}
