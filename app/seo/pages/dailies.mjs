/**
 * Search pages for the four daily games: Forgotten Club, Who's Older, Missing
 * Letters and Top 10, in English, French, Spanish and Portuguese.
 *
 * One strong page per game and language: what it is in one sentence, a Play
 * button, a worked example, the rules, last week's answers and an FAQ. The
 * answers come from prod (seoArchive:dailyEditions) and change every night, so
 * these pages stay fresh without a new URL a day.
 */
import { olderScores } from "./ownFigures.mjs";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { breadcrumbLd, cta, esc, faqLd, faqSection, langTag, linkGrid, ORIGIN, withFriends } from "../lib.mjs";

export const DAILY_GROUPS = {
  forgotten: { en: "/games/forgotten-club/", fr: "/fr/jeux/club-oublie/", es: "/es/juegos/club-olvidado/", pt: "/pt/jogos/clube-esquecido/" },
  older: { en: "/games/whos-older/", fr: "/fr/jeux/qui-est-le-plus-age/", es: "/es/juegos/quien-es-mayor/", pt: "/pt/jogos/quem-e-mais-velho/" },
  letters: { en: "/games/missing-letters/", fr: "/fr/jeux/lettres-manquantes/", es: "/es/juegos/letras-perdidas/", pt: "/pt/jogos/letras-perdidas/" },
  top10: { en: "/games/football-top-10/", fr: "/fr/jeux/top-10-foot/", es: "/es/juegos/top-10-futbol/", pt: "/pt/jogos/top-10-futebol/" },
};

const ROUTE = { forgotten: "/forgotten-club", older: "/whos-older", letters: "/missing-letters", top10: "/top-10" };

/** Links to these pages, for the hubs and "more games" lists. */
export const DAILY_LINKS = {
  en: [
    { key: "forgotten", label: "Forgotten Club", note: "Name a club he played for, the rarest scores most" },
    { key: "older", label: "Who's Older?", note: "Two footballers, tap the older one" },
    { key: "letters", label: "Missing Letters", note: "Fill the gaps, name the footballer" },
    { key: "top10", label: "Football Top 10", note: "One list a day, name all ten" },
  ],
  fr: [
    { key: "forgotten", label: "Club oublié", note: "Cite un club, le plus rare rapporte le plus" },
    { key: "older", label: "Qui est le plus âgé ?", note: "Deux joueurs, touche le plus âgé" },
    { key: "letters", label: "Lettres manquantes", note: "Complète le nom du joueur" },
    { key: "top10", label: "Top 10 foot", note: "Une liste par jour, trouve les dix noms" },
  ],
  es: [
    { key: "forgotten", label: "Club olvidado", note: "Di un club, el más raro puntúa más" },
    { key: "older", label: "¿Quién es mayor?", note: "Dos futbolistas, toca al mayor" },
    { key: "letters", label: "Letras perdidas", note: "Completa el nombre del futbolista" },
    { key: "top10", label: "Top 10 de fútbol", note: "Una lista al día, di los diez nombres" },
  ],
  pt: [
    { key: "forgotten", label: "Clube esquecido", note: "Diga um clube, o mais raro vale mais" },
    { key: "older", label: "Quem é mais velho?", note: "Dois jogadores, toque no mais velho" },
    { key: "letters", label: "Letras perdidas", note: "Complete o nome do jogador" },
    { key: "top10", label: "Top 10 de futebol", note: "Uma lista por dia, diga os dez nomes" },
  ],
};

// The example is a player the game does not hold, so it gives no round away.
const SAMPLE = {
  en: { name: "Damien Duff", clubs: [["Chelsea", 1], ["Blackburn Rovers", 2], ["Newcastle United", 2], ["Fulham", 2], ["Shamrock Rovers", 4], ["Melbourne City", 5]] },
  fr: { name: "Djibril Cissé", clubs: [["Liverpool", 1], ["Marseille", 1], ["Auxerre", 2], ["Sunderland", 3], ["Panathinaïkos", 3], ["Lazio", 3], ["Bastia", 3], ["Kouban Krasnodar", 5], ["Yverdon-Sport", 5]] },
  es: { name: "Fernando Llorente", clubs: [["Athletic Club", 1], ["Juventus", 1], ["Tottenham", 2], ["Sevilla", 2], ["Nápoles", 2], ["Swansea City", 3], ["Udinese", 4], ["Eibar", 4], ["River Ebro", 5]] },
  pt: { name: "Júlio Baptista", clubs: [["Real Madrid", 1], ["São Paulo", 1], ["Arsenal", 2], ["Sevilla", 2], ["Roma", 2], ["Cruzeiro", 2], ["Málaga", 3], ["Orlando City", 4], ["CFR Cluj", 5]] },
};

/** A table the game does not hold either: the first Premier League season. */
const SAMPLE_TABLE = [["Manchester United", 84], ["Aston Villa", 74], ["Norwich City", 72], ["Blackburn Rovers", 71], ["Queens Park Rangers", 63], ["Liverpool", 59], ["Sheffield Wednesday", 59], ["Tottenham Hotspur", 59], ["Manchester City", 57], ["Arsenal", 56]];

/** The game's own words for its lists: one wording, in the game and here. */
const LOCALES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../src/i18n/locales");
const WORDS = Object.fromEntries(
  ["en", "fr", "es", "pt"].map((l) => [l, JSON.parse(readFileSync(path.join(LOCALES, l, "play.json"), "utf8")).top10]),
);
const listName = (d, lang) => {
  const w = WORDS[lang];
  const comp = w.comp[d.comp];
  const tag = d.season ? `${comp} ${d.season}` : d.until ? w.upTo.replace("{{comp}}", comp).replace("{{until}}", d.until) : comp;
  return w.about.replace("{{list}}", tag).replace("{{kind}}", w.kind[d.type]);
};
const UNIT = { scorers: "goals", assists: "assists", cleansheets: "cleansheets", table: "points", "alltime-goals": "goals", "alltime-assists": "assists", "alltime-apps": "games", "alltime-cleansheets": "cleansheets" };

const T = {
  en: {
    hub: { name: "Games", path: "/games/" },
    free: "Free, no sign-up, in your browser on phone or desktop.",
    more: "More free football games", faq: "FAQ", recent: "Recent answers", again: "Play this one",
    recentNote: "Every edition is closed at midnight UTC and its answers go up here the same night.",
    club: "Club", points: "Points", said: "Named by", player: "Player", tiles: "The puzzle", place: "Clue", answer: "Answer",
    olderHead: ["Older", "Younger"], isOlder: "Older by",
    pt: (n) => `${n} ${n === 1 ? "point" : "points"}`,
    gap: (d) => (d < 60 ? `${d} ${d === 1 ? "day" : "days"}` : d < 365 ? `${Math.floor(d / 30.44)} months` : `${Math.floor(d / 365.25)} ${Math.floor(d / 365.25) === 1 ? "year" : "years"}`),
  },
  fr: {
    hub: { name: "Jeux", path: "/fr/jeux/" },
    free: "Gratuit, sans inscription, directement dans le navigateur.",
    more: "Plus de jeux de foot gratuits", faq: "Questions fréquentes", recent: "Les dernières réponses", again: "Jouer celui-ci",
    recentNote: "Chaque édition ferme à minuit UTC. Ses réponses arrivent ici la même nuit.",
    club: "Club", points: "Points", said: "Cité par", player: "Joueur", tiles: "L'énigme", place: "Indice", answer: "Réponse",
    olderHead: ["Le plus âgé", "Le plus jeune"], isOlder: "Écart",
    pt: (n) => `${n} ${n === 1 ? "point" : "points"}`,
    gap: (d) => (d < 60 ? `${d} ${d === 1 ? "jour" : "jours"}` : d < 365 ? `${Math.floor(d / 30.44)} mois` : `${Math.floor(d / 365.25)} ${Math.floor(d / 365.25) === 1 ? "an" : "ans"}`),
  },
  es: {
    hub: { name: "Juegos", path: "/es/juegos/" },
    free: "Gratis, sin registro, directamente en el navegador.",
    more: "Más juegos de fútbol gratis", faq: "Preguntas frecuentes", recent: "Últimas respuestas", again: "Jugar esta",
    recentNote: "Cada edición cierra a medianoche UTC. Sus respuestas aparecen aquí esa misma noche.",
    club: "Club", points: "Puntos", said: "Lo dijo el", player: "Jugador", tiles: "El enigma", place: "Pista", answer: "Respuesta",
    olderHead: ["Mayor", "Menor"], isOlder: "Diferencia",
    pt: (n) => `${n} ${n === 1 ? "punto" : "puntos"}`,
    gap: (d) => (d < 60 ? `${d} ${d === 1 ? "día" : "días"}` : d < 365 ? `${Math.floor(d / 30.44)} meses` : `${Math.floor(d / 365.25)} ${Math.floor(d / 365.25) === 1 ? "año" : "años"}`),
  },
  pt: {
    hub: { name: "Jogos", path: "/pt/jogos/" },
    free: "Grátis, sem cadastro, direto no navegador.",
    more: "Mais jogos de futebol grátis", faq: "Perguntas frequentes", recent: "Últimas respostas", again: "Jogar esta",
    recentNote: "Cada edição fecha à meia-noite UTC, 21h em Brasília. As respostas aparecem aqui na mesma noite.",
    club: "Clube", points: "Pontos", said: "Lembrado por", player: "Jogador", tiles: "O enigma", place: "Dica", answer: "Resposta",
    olderHead: ["Mais velho", "Mais novo"], isOlder: "Diferença",
    pt: (n) => `${n} ${n === 1 ? "ponto" : "pontos"}`,
    gap: (d) => (d < 60 ? `${d} ${d === 1 ? "dia" : "dias"}` : d < 365 ? `${Math.floor(d / 30.44)} meses` : `${Math.floor(d / 365.25)} ${Math.floor(d / 365.25) === 1 ? "ano" : "anos"}`),
  },
};

const COPY = {
  en: {
    forgotten: {
      name: "Forgotten Club", tag: "New five every day",
      title: "Forgotten Club: Rarest-Answer Football Game | VerveQ",
      description: "Name a club each footballer played for. The one nobody remembers scores most. Five players a day, 30 seconds each. Free football (soccer) game.",
      h1: "Forgotten Club: the rarest answer wins",
      lede: "<strong>Forgotten Club is a free daily football game where the rarest right answer scores most.</strong> You get a footballer, 30 seconds and one question: name a club he played for. The obvious club is worth 1 point. The one nobody remembers is worth 5.",
      play: "Play today's five", example: "An example", exampleText: (n) => `Say the player is ${n}. Every club below is a right answer, but they are not worth the same:`,
      how: "How to play",
      rules: ["<strong>Five players a day,</strong> the same five for everyone, from a household name to a deep cut.", "<strong>30 seconds each.</strong> A wrong club costs nothing but time: try another.", "<strong>Youth clubs and loans count.</strong> That is where the 5-point answers hide.", "<strong>Spelling is forgiven.</strong> Close is close enough, and nicknames like Spurs or Barça work.", "<strong>25 points is a perfect day.</strong> Run out of time and the cat in goal saves your shot."],
      tipsHead: "How to score more", tips: "Go past the club you picture him in. Think of where he started, where he was sent on loan at nineteen and where he finished. Players who ended in the United States, the Gulf or back at a boyhood club are the best source of 5-point answers. If the clock drops under ten seconds, take the safe club: 1 point beats none.",
      faqs: [
        ["What is Forgotten Club?", "A free daily football game. You see five footballers and name one club each of them played for. The rarer the club, the more points, from 1 to 5."],
        ["Is it like Krillion, but for football?", "The idea is close: rare right answers beat obvious ones. Forgotten Club asks one thing only, the clubs in a footballer's career. VerveQ makes it and has no link to Krillion."],
        ["Do loans and youth clubs count?", "Yes. Any club he was registered with counts, including academies and loan spells. Clubs were checked against Wikipedia and Wikidata."],
        ["Is there a new game every day?", "Yes, at midnight UTC. Everyone gets the same five players, so scores can be compared."],
        ["Does it work for soccer fans in the US?", "Yes. Football here means soccer, and American clubs count like any other."],
      ],
    },
    top10: {
      name: "Top 10", tag: "One list a day",
      title: "Football Top 10 Quiz: Name the Ten, Daily | VerveQ",
      description: "One football top 10 list a day: top scorers, league tables, cup winners. Name all ten before three wrong names end it. Free, no sign-up.",
      h1: "Football Top 10 quiz: name all ten",
      lede: "<strong>Top 10 is a free daily football quiz where you name the ten answers on a hidden list.</strong> One day it is a season's top scorers, the next a final league table or the last ten different clubs to win a cup. Any order counts. Three wrong names end it.",
      play: "Play today's list", endless: "Play more lists", example: "An example", exampleText: "The list is the final table of the first Premier League season, 1992/93. You see the points and name the clubs:",
      how: "How to play",
      rules: ["<strong>One list a day,</strong> the same ten answers for everyone.", "<strong>Any order.</strong> Name number eight first if that is the one you know.", "<strong>Every row has a clue:</strong> the goals and the club, the points, or the year.", "<strong>Three wrong names end it.</strong> Only a real player or club that is not on the list counts as wrong.", "<strong>A misspelling costs nothing.</strong> Last names are enough, and club nicknames like Spurs or Barça work.", "<strong>No clock.</strong> Stuck? Show the answers and see what you missed."],
      tipsHead: "How to get all ten", tips: "Start with the names you are sure of and keep the guesses for last. On a scorers list, go through the clubs shown on the empty rows one by one and picture who played up front that year. On a table, the top four come easily: the hard rows are seventh to tenth, so think of who was newly promoted and who was in Europe the season before.",
      faqs: [
        ["What is the football Top 10 quiz?", "A free daily game with one hidden list of ten answers, such as the top scorers of a season, a final league table or the last ten different winners of a cup. You name as many as you can before three wrong names."],
        ["Is it like Tenable, but for football?", "The idea is close: ten answers on a list, and wrong ones end it. Top 10 is all football, there is a new list every day, and you play alone or against a friend's score. VerveQ makes it and has no link to the TV show."],
        ["Which lists are in it?", "Over 300. Top scorers, assists and clean sheets, final tables of nine leagues from the Premier League to the Süper Lig and the Brasileirão, winners of cups and awards, and the Premier League's all-time records."],
        ["Can I play more than one a day?", "Yes. After the day's list you can play as many others as you like."],
        ["Are the lists checked?", "Yes. Every list was checked against a second source, and only finished seasons and played finals are used."],
        ["Is it free?", "Yes, with no account needed."],
      ],
    },
    older: {
      name: "Who's Older?", tag: "Ten pairs a day",
      title: "Who's Older? Football Players Age Quiz, Daily | VerveQ",
      description: "Two footballers, tap the older one. Ten pairs a day, from years apart to days apart, then play unlimited. Free football age quiz, no sign-up.",
      h1: "Who's Older? The footballers age quiz",
      lede: "<strong>Who's Older? is a free daily quiz about footballers' ages.</strong> You see two players and tap the one born first. The first pair is more than ten years apart. By the tenth, it is a matter of days.",
      play: "Play today's ten", endless: "Play unlimited", how: "How to play",
      rules: ["<strong>Ten pairs a day,</strong> the same ten for everyone.", "<strong>It gets tighter.</strong> Ten years apart, then five, then one, then a few weeks.", "<strong>No clock.</strong> Take your time, but stay on the page: leaving gives up the round.", "<strong>Unlimited mode.</strong> New pairs until your first mistake."],
      tipsHead: "How to get the close ones", tips: "Forget how old they look and think of their first big season or youth tournament. Two players who came through the same under-21 side are rarely more than two years apart. Early starters fool everyone: a player who broke through at seventeen feels older than he is.",
      faqs: [
        ["How does Who's Older? work?", "You see two footballers and tap the one born first. There are ten pairs a day and the age gap shrinks each round."],
        ["Can I play more than once a day?", "Yes. The daily ten are played once, then unlimited mode keeps dealing new pairs until you miss. You can also play the past editions on this page."],
        ["Where do the birth dates come from?", "Wikidata, checked against Wikipedia to the day."],
        ["Is it free?", "Yes, with no account needed."],
      ],
    },
    letters: {
      name: "Missing Letters", tag: "Ten names a day",
      title: "Missing Letters: Guess the Footballer's Name | VerveQ",
      description: "Name the footballer from the letters left on the board. Ten names a day, easy to impossible, with his country as a clue, then play unlimited. Free.",
      h1: "Missing Letters: guess the footballer's name",
      lede: "<strong>Missing Letters is a free daily game where you name a footballer with half his letters gone.</strong> You get his country as a clue and fill in the gaps. Ten names a day, from easy to impossible.",
      play: "Play today's ten", endless: "Play unlimited", how: "How to play",
      rules: ["<strong>Ten names a day,</strong> the same ten for everyone.", "<strong>Three easy, three medium, three hard, one impossible.</strong> The last one hides even the initials.", "<strong>His country is always shown.</strong>", "<strong>A second try when you're close.</strong> With one or two letters wrong, the right ones stay and you go again.", "<strong>Accents don't matter.</strong> Type Ozil for Özil.", "<strong>Unlimited mode.</strong> New names until your first mistake."],
      tipsHead: "How to solve the hard ones", tips: "Start from the country and the length of the surname, then look at the endings. An -SKI, an -INHO or an -IĆ narrows it to a handful of names. On the impossible board, count the letters of the first name before anything else.",
      faqs: [
        ["How does Missing Letters work?", "You see a footballer's name with some letters blank and the country he played for. Fill the gaps to score. There are ten names a day."],
        ["Is there an unlimited version?", "Yes. After the daily ten, unlimited mode deals new names until you miss. It has over 900 footballers, and the ones you have seen wait until the others have had their turn. You can also play the past editions on this page."],
        ["Do I need the accents?", "No. Plain letters are accepted."],
        ["Is it free?", "Yes, with no account needed."],
      ],
    },
  },
  fr: {
    forgotten: {
      name: "Club oublié", tag: "Cinq joueurs par jour",
      title: "Club oublié : le jeu de foot de la réponse rare | VerveQ",
      description: "Cite un club où chaque joueur a joué. Celui dont personne ne se souvient rapporte le plus. Cinq joueurs par jour, 30 secondes chacun. Gratuit.",
      h1: "Club oublié : la réponse la plus rare gagne",
      lede: "<strong>Club oublié est un jeu de foot quotidien et gratuit où la bonne réponse la plus rare rapporte le plus.</strong> Un joueur, 30 secondes, une question : cite un club où il a joué. Le club évident vaut 1 point. Celui dont personne ne se souvient en vaut 5.",
      play: "Jouer les cinq du jour", example: "Un exemple", exampleText: (n) => `Le joueur est ${n}. Tous ces clubs sont de bonnes réponses, mais ils ne valent pas pareil :`,
      how: "Comment jouer",
      rules: ["<strong>Cinq joueurs par jour,</strong> les mêmes pour tout le monde, de la star au joueur de connaisseur.", "<strong>30 secondes chacun.</strong> Un mauvais club ne coûte que du temps : essaie un autre.", "<strong>Clubs de jeunes et prêts comptent.</strong> C'est là que se cachent les réponses à 5 points.", "<strong>L'orthographe est pardonnée.</strong> À peu près juste, c'est juste, et les surnoms comme l'OM ou le Barça passent.", "<strong>25 points, c'est la journée parfaite.</strong> Si le temps s'écoule, le chat dans les buts arrête ton tir."],
      tipsHead: "Comment marquer plus", tips: "Oublie le club où tu le vois en premier. Pense à celui où il a débuté, à son prêt à dix-neuf ans, à l'endroit où il a fini. Les fins de carrière aux États-Unis, dans le Golfe ou au club d'enfance donnent les meilleures réponses à 5 points. Sous les dix secondes, prends le club sûr : 1 point vaut mieux que rien.",
      faqs: [
        ["C'est quoi Club oublié ?", "Un jeu de foot quotidien et gratuit. Tu vois cinq joueurs et tu cites pour chacun un club où il a joué. Plus le club est rare, plus il rapporte, de 1 à 5 points."],
        ["Les prêts et les clubs de jeunes comptent-ils ?", "Oui. Tous les clubs où il a été licencié comptent, centres de formation et prêts compris. Les clubs ont été vérifiés sur Wikipédia et Wikidata."],
        ["Y a-t-il un nouveau jeu chaque jour ?", "Oui, à minuit UTC. Tout le monde a les mêmes cinq joueurs, donc les scores se comparent."],
        ["C'est gratuit ?", "Oui, et sans créer de compte."],
      ],
    },
    top10: {
      name: "Top 10", tag: "Une liste par jour",
      title: "Top 10 foot : le quiz des dix noms à trouver | VerveQ",
      description: "Une liste foot par jour : meilleurs buteurs, classements, vainqueurs de coupes. Trouve les dix noms avant la troisième erreur. Gratuit.",
      h1: "Top 10 foot : trouve les dix noms",
      lede: "<strong>Top 10 est un quiz foot quotidien et gratuit : trouve les dix réponses d'une liste cachée.</strong> Un jour les meilleurs buteurs d'une saison, le lendemain un classement final ou les dix derniers vainqueurs différents d'une coupe. L'ordre ne compte pas. Trois erreurs et c'est fini.",
      play: "Jouer la liste du jour", endless: "Jouer d'autres listes", example: "Un exemple", exampleText: "La liste est le classement final de la première saison de Premier League, 1992/93. Tu vois les points, à toi de nommer les clubs :",
      how: "Comment jouer",
      rules: ["<strong>Une liste par jour,</strong> les mêmes dix réponses pour tout le monde.", "<strong>Ordre libre.</strong> Commence par le huitième si c'est celui que tu connais.", "<strong>Chaque ligne a son indice :</strong> les buts et le club, les points ou l'année.", "<strong>Trois erreurs et c'est fini.</strong> Seul un vrai joueur ou un vrai club absent de la liste compte comme une erreur.", "<strong>Une faute de frappe ne coûte rien.</strong> Le nom de famille suffit, et les surnoms comme l'OM ou le Barça passent.", "<strong>Pas de chrono.</strong> Tu bloques ? Affiche les réponses."],
      tipsHead: "Comment trouver les dix", tips: "Commence par les noms dont tu es sûr et garde les paris pour la fin. Sur une liste de buteurs, prends un par un les clubs affichés sur les lignes vides et pense à qui jouait devant cette année-là. Sur un classement, les quatre premiers viennent vite : le plus dur va du septième au dixième. Pense aux promus et à ceux qui jouaient l'Europe la saison d'avant.",
      faqs: [
        ["C'est quoi le Top 10 foot ?", "Un jeu quotidien et gratuit avec une liste cachée de dix réponses : les meilleurs buteurs d'une saison, un classement final ou les dix derniers vainqueurs différents d'une coupe. Trouves-en le plus possible avant la troisième erreur."],
        ["Quelles listes y a-t-il ?", "Plus de 300. Des buteurs, des passeurs, des gardiens, les classements finaux de neuf championnats, dont la Ligue 1, les vainqueurs de coupes et de trophées, et les records de la Premier League."],
        ["Peut-on jouer plusieurs fois par jour ?", "Oui. Après la liste du jour, tu peux en jouer autant d'autres que tu veux."],
        ["Les listes sont-elles vérifiées ?", "Oui. Chaque liste a été vérifiée avec une deuxième source, et seules les saisons terminées et les finales jouées sont utilisées."],
        ["C'est gratuit ?", "Oui, et sans créer de compte."],
      ],
    },
    older: {
      name: "Qui est le plus âgé ?", tag: "Dix duels par jour",
      title: "Qui est le plus âgé ? Quiz âge des footballeurs | VerveQ",
      description: "Deux footballeurs, touche le plus âgé. Dix duels par jour, de dix ans d'écart à quelques jours, puis joue en illimité. Gratuit, sans inscription.",
      h1: "Qui est le plus âgé ? Le quiz sur l'âge des footballeurs",
      lede: "<strong>Qui est le plus âgé ? est un quiz quotidien et gratuit sur l'âge des footballeurs.</strong> Deux joueurs s'affichent, touche celui qui est né en premier. Le premier duel a plus de dix ans d'écart. Le dixième se joue à quelques jours.",
      play: "Jouer les dix du jour", endless: "Jouer en illimité", how: "Comment jouer",
      rules: ["<strong>Dix duels par jour,</strong> les mêmes pour tout le monde.", "<strong>L'écart se resserre.</strong> Dix ans, puis cinq, puis un, puis quelques semaines.", "<strong>Pas de chrono.</strong> Prends ton temps, mais reste sur la page : la quitter fait perdre la manche.", "<strong>Mode illimité.</strong> De nouveaux duels jusqu'à ta première erreur."],
      tipsHead: "Comment trouver les plus serrés", tips: "Oublie leur visage et pense à leur première grande saison ou à leur tournoi de jeunes. Deux joueurs passés par les mêmes Espoirs ont rarement plus de deux ans d'écart. Les précoces trompent tout le monde : un joueur révélé à dix-sept ans paraît plus vieux qu'il ne l'est.",
      faqs: [
        ["Comment marche Qui est le plus âgé ?", "Tu vois deux footballeurs et tu touches celui qui est né en premier. Il y a dix duels par jour et l'écart d'âge diminue à chaque manche."],
        ["Peut-on jouer plusieurs fois par jour ?", "Oui. Les dix du jour se jouent une fois, puis le mode illimité enchaîne les duels jusqu'à ta première erreur. Tu peux aussi jouer les éditions passées de cette page."],
        ["D'où viennent les dates de naissance ?", "De Wikidata, vérifiées au jour près avec Wikipédia."],
        ["C'est gratuit ?", "Oui, et sans créer de compte."],
      ],
    },
    letters: {
      name: "Lettres manquantes", tag: "Dix noms par jour",
      title: "Lettres manquantes : devine le footballeur | VerveQ",
      description: "Trouve le footballeur avec les lettres qui restent. Dix noms par jour, de facile à impossible, son pays en indice, puis joue en illimité. Gratuit.",
      h1: "Lettres manquantes : devine le nom du footballeur",
      lede: "<strong>Lettres manquantes est un jeu quotidien et gratuit : trouve un footballeur dont la moitié des lettres a disparu.</strong> Son pays te sert d'indice, à toi de remplir les trous. Dix noms par jour, de facile à impossible.",
      play: "Jouer les dix du jour", endless: "Jouer en illimité", how: "Comment jouer",
      rules: ["<strong>Dix noms par jour,</strong> les mêmes pour tout le monde.", "<strong>Trois faciles, trois moyens, trois difficiles, un impossible.</strong> Le dernier cache même les initiales.", "<strong>Son pays est toujours affiché.</strong>", "<strong>Un second essai si tu y es presque.</strong> Avec une ou deux lettres fausses, les bonnes restent et tu réessaies.", "<strong>Les accents ne comptent pas.</strong> Tape Ozil pour Özil.", "<strong>Mode illimité.</strong> De nouveaux noms jusqu'à ta première erreur."],
      tipsHead: "Comment trouver les plus durs", tips: "Pars du pays et de la longueur du nom, puis regarde les terminaisons. Un -SKI, un -INHO ou un -IĆ réduit la liste à quelques joueurs. Sur l'impossible, compte d'abord les lettres du prénom.",
      faqs: [
        ["Comment marche Lettres manquantes ?", "Tu vois le nom d'un footballeur avec des lettres en moins et le pays pour lequel il a joué. Remplis les trous pour marquer. Il y a dix noms par jour."],
        ["Y a-t-il une version illimitée ?", "Oui. Après les dix du jour, le mode illimité donne de nouveaux noms jusqu'à ta première erreur. Il compte plus de 900 joueurs, et ceux que tu as déjà vus attendent que les autres soient passés. Tu peux aussi jouer les éditions passées de cette page."],
        ["Faut-il mettre les accents ?", "Non, les lettres simples suffisent."],
        ["C'est gratuit ?", "Oui, et sans créer de compte."],
      ],
    },
  },
  es: {
    forgotten: {
      name: "Club olvidado", tag: "Cinco jugadores al día",
      title: "Club olvidado: gana la respuesta más rara | VerveQ",
      description: "Di un club en el que jugó cada futbolista. El que nadie recuerda es el que más puntúa. Cinco jugadores al día, 30 segundos cada uno. Gratis.",
      h1: "Club olvidado: gana la respuesta más rara",
      lede: "<strong>Club olvidado es un juego de fútbol diario y gratis en el que la respuesta correcta más rara es la que más puntúa.</strong> Un futbolista, 30 segundos y una pregunta: di un club en el que jugó. El club evidente vale 1 punto. El que nadie recuerda vale 5.",
      play: "Jugar los cinco de hoy", example: "Un ejemplo", exampleText: (n) => `El futbolista es ${n}. Todos estos clubes son respuestas correctas, pero no valen lo mismo:`,
      how: "Cómo se juega",
      rules: ["<strong>Cinco jugadores al día,</strong> los mismos para todos, de la estrella al jugador para expertos.", "<strong>30 segundos cada uno.</strong> Un club equivocado solo cuesta tiempo: prueba otro.", "<strong>Cuentan los clubes juveniles y las cesiones.</strong> Ahí se esconden las respuestas de 5 puntos.", "<strong>La ortografía se perdona.</strong> Casi bien está bien, y valen apodos como el Barça o el Atleti.", "<strong>25 puntos es un día perfecto.</strong> Si se acaba el tiempo, el gato de la portería para tu tiro."],
      tipsHead: "Cómo puntuar más", tips: "Olvida el club en el que te lo imaginas. Piensa en dónde empezó, dónde estuvo cedido con diecinueve años y dónde se retiró. Los finales de carrera en Estados Unidos, el Golfo o el club de su infancia dan las mejores respuestas de 5 puntos. Por debajo de diez segundos, elige el club seguro: 1 punto es mejor que ninguno.",
      faqs: [
        ["¿Qué es Club olvidado?", "Un juego de fútbol diario y gratis. Ves cinco futbolistas y dices un club en el que jugó cada uno. Cuanto más raro es el club, más puntos da, de 1 a 5."],
        ["¿Cuentan las cesiones y los clubes juveniles?", "Sí. Cuenta cualquier club en el que estuvo, canteras y cesiones incluidas. Los clubes se comprobaron con Wikipedia y Wikidata."],
        ["¿Hay un juego nuevo cada día?", "Sí, a medianoche UTC. Todos reciben los mismos cinco jugadores, así que las puntuaciones se pueden comparar."],
        ["¿Es gratis?", "Sí, y sin crear una cuenta."],
      ],
    },
    top10: {
      name: "Top 10", tag: "Una lista al día",
      title: "Top 10 de fútbol: el quiz de los diez nombres | VerveQ",
      description: "Una lista de fútbol al día: máximos goleadores, tablas finales, campeones de copa. Di los diez antes del tercer fallo. Gratis y sin registro.",
      h1: "Top 10 de fútbol: di los diez nombres",
      lede: "<strong>Top 10 es un quiz de fútbol diario y gratis: di las diez respuestas de una lista escondida.</strong> Un día son los máximos goleadores de una temporada, al siguiente una tabla final o los diez últimos campeones distintos de una copa. El orden no importa. Con tres fallos se acaba.",
      play: "Jugar la lista de hoy", endless: "Jugar más listas", example: "Un ejemplo", exampleText: "La lista es la tabla final de la primera temporada de la Premier League, 1992/93. Ves los puntos y dices los clubes:",
      how: "Cómo se juega",
      rules: ["<strong>Una lista al día,</strong> las mismas diez respuestas para todos.", "<strong>En cualquier orden.</strong> Empieza por el octavo si es el que sabes.", "<strong>Cada fila tiene su pista:</strong> los goles y el club, los puntos o el año.", "<strong>Con tres fallos se acaba.</strong> Solo cuenta como fallo un jugador o club real que no está en la lista.", "<strong>Una errata no cuesta nada.</strong> Basta el apellido, y valen apodos como el Barça o el Atleti.", "<strong>Sin reloj.</strong> ¿No te sale ninguno más? Mira las respuestas."],
      tipsHead: "Cómo sacar los diez", tips: "Empieza por los nombres seguros y deja las apuestas para el final. En una lista de goleadores, repasa uno a uno los clubes de las filas vacías y piensa en quién jugaba arriba ese año. En una tabla, los cuatro primeros salen rápido: lo difícil va del séptimo al décimo. Piensa en los recién ascendidos y en los que jugaron en Europa la temporada anterior.",
      faqs: [
        ["¿Qué es el Top 10 de fútbol?", "Un juego diario y gratis con una lista escondida de diez respuestas: los máximos goleadores de una temporada, una tabla final o los diez últimos campeones distintos de una copa. Di todos los que puedas antes del tercer fallo."],
        ["¿Qué listas hay?", "Más de 300. Goleadores, asistentes y porteros, tablas finales de nueve ligas, entre ellas LaLiga, campeones de copas y ganadores de premios, y los récords de la Premier League."],
        ["¿Se puede jugar más de una vez al día?", "Sí. Después de la lista del día puedes jugar todas las que quieras."],
        ["¿Están comprobadas las listas?", "Sí. Cada lista se comprobó con una segunda fuente, y solo se usan temporadas terminadas y finales jugadas."],
        ["¿Es gratis?", "Sí, y sin crear una cuenta."],
      ],
    },
    older: {
      name: "¿Quién es mayor?", tag: "Diez parejas al día",
      title: "¿Quién es mayor? Quiz de edad de futbolistas | VerveQ",
      description: "Dos futbolistas, toca al mayor. Diez parejas al día, de diez años de diferencia a unos días, y luego juega sin límite. Gratis y sin registro.",
      h1: "¿Quién es mayor? El quiz de la edad de los futbolistas",
      lede: "<strong>¿Quién es mayor? es un quiz diario y gratis sobre la edad de los futbolistas.</strong> Ves a dos jugadores y tocas al que nació antes. La primera pareja se lleva más de diez años. La décima, unos pocos días.",
      play: "Jugar las diez de hoy", endless: "Jugar sin límite", how: "Cómo se juega",
      rules: ["<strong>Diez parejas al día,</strong> las mismas para todos.", "<strong>La diferencia se reduce.</strong> Diez años, luego cinco, luego uno, luego unas semanas.", "<strong>Sin reloj.</strong> Tómate tu tiempo, pero no salgas de la página: si sales, pierdes la ronda.", "<strong>Modo sin límite.</strong> Parejas nuevas hasta tu primer fallo."],
      tipsHead: "Cómo acertar las más igualadas", tips: "Olvida su aspecto y piensa en su primera gran temporada o en su torneo juvenil. Dos jugadores de la misma sub-21 rara vez se llevan más de dos años. Los precoces engañan a todos: quien debutó con diecisiete años parece mayor de lo que es.",
      faqs: [
        ["¿Cómo se juega a «¿Quién es mayor?»?", "Ves a dos futbolistas y tocas al que nació antes. Hay diez parejas al día y la diferencia de edad baja en cada ronda."],
        ["¿Se puede jugar más de una vez al día?", "Sí. Las diez del día se juegan una vez y después el modo sin límite da parejas nuevas hasta tu primer fallo. También puedes jugar las ediciones pasadas de esta página."],
        ["¿De dónde salen las fechas de nacimiento?", "De Wikidata, comprobadas con Wikipedia al día exacto."],
        ["¿Es gratis?", "Sí, y sin crear una cuenta."],
      ],
    },
    letters: {
      name: "Letras perdidas", tag: "Diez nombres al día",
      title: "Letras perdidas: adivina el jugador, tipo ahorcado | VerveQ",
      description: "Adivina el futbolista con las letras que quedan. Diez nombres al día, de fácil a imposible, con su país como pista, y luego juega sin límite. Gratis.",
      h1: "Letras perdidas: adivina el jugador por sus letras",
      lede: "<strong>Letras perdidas es un juego diario y gratis: adivina un futbolista al que le falta la mitad de las letras.</strong> Su país te sirve de pista y tú rellenas los huecos, como en un ahorcado de fútbol. Diez nombres al día, de fácil a imposible.",
      play: "Jugar los diez de hoy", endless: "Jugar sin límite", how: "Cómo se juega",
      rules: ["<strong>Diez nombres al día,</strong> los mismos para todos.", "<strong>Tres fáciles, tres medios, tres difíciles y uno imposible.</strong> El último esconde hasta las iniciales.", "<strong>Su país siempre se ve.</strong>", "<strong>Otro intento si casi aciertas.</strong> Con una o dos letras mal, las buenas se quedan y pruebas otra vez.", "<strong>Las tildes no importan.</strong> Escribe Ozil por Özil.", "<strong>Modo sin límite.</strong> Nombres nuevos hasta tu primer fallo."],
      tipsHead: "Cómo resolver los difíciles", tips: "Empieza por el país y la longitud del apellido, y mira las terminaciones. Un -SKI, un -INHO o un -IĆ lo reduce a unos pocos nombres. En el imposible, cuenta primero las letras del nombre de pila.",
      faqs: [
        ["¿Cómo funciona Letras perdidas?", "Ves el nombre de un futbolista con letras en blanco y el país con el que jugó. Rellena los huecos para puntuar. Hay diez nombres al día."],
        ["¿Hay una versión sin límite?", "Sí. Después de los diez del día, el modo sin límite da nombres nuevos hasta tu primer fallo. Tiene más de 900 futbolistas, y los que ya has visto esperan a que salgan los demás. También puedes jugar las ediciones pasadas de esta página."],
        ["¿Hay que poner las tildes?", "No, bastan las letras sin tilde."],
        ["¿Es gratis?", "Sí, y sin crear una cuenta."],
      ],
    },
  },
  pt: {
    forgotten: {
      name: "Clube esquecido", tag: "Cinco jogadores por dia",
      title: "Clube esquecido: vale mais a resposta mais rara | VerveQ",
      description: "Diga um clube em que cada jogador atuou. O que ninguém lembra vale mais pontos. Cinco jogadores por dia, 30 segundos cada. Grátis, sem cadastro.",
      h1: "Clube esquecido: a resposta mais rara vale mais",
      lede: "<strong>Clube esquecido é um jogo de futebol diário e grátis em que a resposta certa mais rara vale mais pontos.</strong> Um jogador, 30 segundos e uma pergunta: diga um clube em que ele atuou. O clube óbvio vale 1 ponto. O que ninguém lembra vale 5.",
      play: "Jogar os cinco de hoje", example: "Um exemplo", exampleText: (n) => `O jogador é ${n}. Todos estes clubes são respostas certas, mas não valem o mesmo:`,
      how: "Como jogar",
      rules: ["<strong>Cinco jogadores por dia,</strong> os mesmos para todo mundo, do craque ao nome para especialistas.", "<strong>30 segundos cada um.</strong> Um clube errado só custa tempo: tente outro.", "<strong>Base e empréstimos valem.</strong> É aí que se escondem as respostas de 5 pontos.", "<strong>Erro de digitação não conta.</strong> Quase certo está certo, e apelidos como Barça ou Spurs valem.", "<strong>25 pontos é um dia perfeito.</strong> Se o tempo acabar, o gato no gol defende seu chute."],
      tipsHead: "Como fazer mais pontos", tips: "Esqueça o clube em que você imagina o jogador. Pense em onde ele começou, para onde foi emprestado aos dezenove anos e onde encerrou a carreira. Quem terminou nos Estados Unidos, no Golfo ou no clube da infância rende as melhores respostas de 5 pontos. Com menos de dez segundos, vá no clube seguro: 1 ponto é melhor que nenhum.",
      faqs: [
        ["O que é o Clube esquecido?", "Um jogo de futebol diário e grátis. Você vê cinco jogadores e diz um clube em que cada um atuou. Quanto mais raro o clube, mais pontos, de 1 a 5."],
        ["Empréstimos e times de base valem?", "Sim. Vale qualquer clube em que ele esteve, incluindo base e empréstimos. Os clubes foram conferidos na Wikipédia e na Wikidata."],
        ["Tem jogo novo todo dia?", "Sim, à meia-noite UTC, 21h no horário de Brasília. Todos recebem os mesmos cinco jogadores, então dá para comparar a pontuação."],
        ["É grátis?", "Sim, e sem criar conta."],
      ],
    },
    top10: {
      name: "Top 10", tag: "Uma lista por dia",
      title: "Top 10 de futebol: o quiz dos dez nomes | VerveQ",
      description: "Uma lista de futebol por dia: artilheiros, classificações finais, campeões. Diga os dez antes do terceiro erro. Grátis e sem cadastro.",
      h1: "Top 10 de futebol: diga os dez nomes",
      lede: "<strong>Top 10 é um quiz de futebol diário e grátis: diga as dez respostas de uma lista escondida.</strong> Um dia são os artilheiros de uma temporada, no outro uma classificação final ou os dez últimos campeões diferentes de uma copa. A ordem não importa. Com três erros, acabou.",
      play: "Jogar a lista de hoje", endless: "Jogar mais listas", example: "Um exemplo", exampleText: "A lista é a classificação final da primeira temporada da Premier League, 1992/93. Você vê os pontos e diz os clubes:",
      how: "Como jogar",
      rules: ["<strong>Uma lista por dia,</strong> as mesmas dez respostas para todo mundo.", "<strong>Em qualquer ordem.</strong> Comece pelo oitavo se é ele que você sabe.", "<strong>Cada linha tem uma dica:</strong> os gols e o clube, os pontos ou o ano.", "<strong>Com três erros, acabou.</strong> Só conta como erro um jogador ou clube real que não está na lista.", "<strong>Erro de digitação não custa nada.</strong> Basta o sobrenome, e apelidos como Barça ou Spurs valem.", "<strong>Sem relógio.</strong> Travou? Veja as respostas e o que faltou."],
      tipsHead: "Como acertar os dez", tips: "Comece pelos nomes certos e deixe os palpites para o fim. Em uma lista de artilheiros, passe um a um pelos clubes das linhas vazias e pense em quem jogava na frente naquele ano. Em uma classificação, os quatro primeiros saem rápido: o difícil vai do sétimo ao décimo. Pense em quem tinha acabado de subir e em quem jogou as copas europeias na temporada anterior.",
      faqs: [
        ["O que é o Top 10 de futebol?", "Um jogo diário e grátis com uma lista escondida de dez respostas: os artilheiros de uma temporada, uma classificação final ou os dez últimos campeões diferentes de uma copa. Diga todos os que puder antes do terceiro erro."],
        ["Que listas tem?", "Mais de 300. Artilheiros, assistências e jogos sem sofrer gol, classificações finais de nove ligas, entre elas o Brasileirão, campeões de copas, ganhadores de prêmios e os recordes da Premier League."],
        ["Dá para jogar mais de uma vez por dia?", "Sim. Depois da lista do dia, você joga quantas quiser."],
        ["As listas foram conferidas?", "Sim. Cada lista foi conferida em uma segunda fonte, e só entram temporadas encerradas e finais já disputadas."],
        ["É grátis?", "Sim, e sem criar conta."],
      ],
    },
    older: {
      name: "Quem é mais velho?", tag: "Dez duplas por dia",
      title: "Quem é mais velho? Quiz de idade de jogadores | VerveQ",
      description: "Dois jogadores, toque no mais velho. Dez duplas por dia, de dez anos de diferença a poucos dias, e depois jogue sem limite. Grátis, sem cadastro.",
      h1: "Quem é mais velho? O quiz da idade dos jogadores",
      lede: "<strong>Quem é mais velho? é um quiz diário e grátis sobre a idade dos jogadores de futebol.</strong> Você vê dois jogadores e toca no que nasceu primeiro. A primeira dupla tem mais de dez anos de diferença. A décima, poucos dias.",
      play: "Jogar as dez de hoje", endless: "Jogar sem limite", how: "Como jogar",
      rules: ["<strong>Dez duplas por dia,</strong> as mesmas para todo mundo.", "<strong>A diferença vai diminuindo.</strong> Dez anos, depois cinco, depois um, depois algumas semanas.", "<strong>Sem relógio.</strong> Pense com calma, mas fique na página: quem sai perde a rodada.", "<strong>Modo sem limite.</strong> Duplas novas até o seu primeiro erro."],
      tipsHead: "Como acertar as mais difíceis", tips: "Esqueça a aparência e pense na primeira grande temporada ou no torneio de base de cada um. Dois jogadores da mesma seleção sub-21 raramente têm mais de dois anos de diferença. Quem começou cedo engana todo mundo: um jogador que surgiu aos dezessete parece mais velho do que é.",
      faqs: [
        ["Como se joga “Quem é mais velho?”?", "Você vê dois jogadores e toca no que nasceu primeiro. São dez duplas por dia, e a diferença de idade diminui a cada rodada."],
        ["Dá para jogar mais de uma vez por dia?", "Sim. As dez do dia são jogadas uma vez, e depois o modo sem limite traz duplas novas até o seu primeiro erro. Você também pode jogar as edições passadas desta página."],
        ["De onde vêm as datas de nascimento?", "Da Wikidata, conferidas na Wikipédia até o dia exato."],
        ["É grátis?", "Sim, e sem criar conta."],
      ],
    },
    letters: {
      name: "Letras perdidas", tag: "Dez nomes por dia",
      title: "Letras perdidas: adivinhe o jogador, tipo forca | VerveQ",
      description: "Adivinhe o jogador pelas letras que sobraram. Dez nomes por dia, do fácil ao impossível, com o país como dica, e depois jogue sem limite. Grátis.",
      h1: "Letras perdidas: adivinhe o jogador pelas letras",
      lede: "<strong>Letras perdidas é um jogo diário e grátis: adivinhe um jogador de futebol com metade das letras faltando.</strong> O país dele é a dica, e você completa o nome, como em um jogo da forca de futebol. Dez nomes por dia, do fácil ao impossível.",
      play: "Jogar os dez de hoje", endless: "Jogar sem limite", how: "Como jogar",
      rules: ["<strong>Dez nomes por dia,</strong> os mesmos para todo mundo.", "<strong>Três fáceis, três médios, três difíceis e um impossível.</strong> O último esconde até as iniciais.", "<strong>O país sempre aparece.</strong>", "<strong>Outra tentativa se você errar por pouco.</strong> Com uma ou duas letras erradas, as certas ficam e você tenta de novo.", "<strong>Acento não importa.</strong> Escreva Ozil para Özil.", "<strong>Modo sem limite.</strong> Nomes novos até o seu primeiro erro."],
      tipsHead: "Como resolver os difíceis", tips: "Comece pelo país e pelo tamanho do sobrenome e depois olhe o final. Um -SKI, um -INHO ou um -IĆ reduz a poucos nomes. No impossível, conte primeiro as letras do primeiro nome.",
      faqs: [
        ["Como funciona o Letras perdidas?", "Você vê o nome de um jogador com letras faltando e o país que ele defendeu. Complete o nome para pontuar. São dez nomes por dia."],
        ["Tem uma versão sem limite?", "Sim. Depois dos dez do dia, o modo sem limite traz nomes novos até o seu primeiro erro. São mais de 900 jogadores, e os que você já viu esperam até os outros aparecerem. Você também pode jogar as edições passadas desta página."],
        ["Preciso colocar os acentos?", "Não, bastam as letras sem acento."],
        ["É grátis?", "Sim, e sem criar conta."],
      ],
    },
  },
};

const dayLabel = (date, lang) =>
  new Intl.DateTimeFormat(lang, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
const shortDob = (dob, lang) =>
  new Intl.DateTimeFormat(lang, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${dob}T00:00:00Z`));

const table = (head, rows) =>
  `<table class="seo-fit"><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows
    .map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`)
    .join("")}</tbody></table>`;

function dayTable(key, day, lang) {
  const t = T[lang];
  if (key === "older") {
    return table([...t.olderHead, t.isOlder], day.pairs.map(({ older, younger }) => [
      `<strong>${esc(older.name)}</strong><br>${esc(shortDob(older.dob, lang))}`,
      `${esc(younger.name)}<br>${esc(shortDob(younger.dob, lang))}`,
      esc(t.gap(Math.round((Date.parse(younger.dob) - Date.parse(older.dob)) / 864e5))),
    ]));
  }
  if (key === "top10") {
    const w = WORDS[lang];
    const count = (n) => {
      const one = new Intl.PluralRules(lang).select(n) === "one";
      return w.unit[`${UNIT[day.type]}_${one ? "one" : "other"}`].replace("{{count}}", n);
    };
    // Winners have no place: the year is theirs.
    return `<p>${esc(listName(day, lang))}</p>${table([t.place, t.answer], day.rows.map((r) => [
      esc(r.place === null ? r.year : `${r.place}. ${count(r.n)}`),
      `<strong>${esc(r.name)}</strong>${r.clubs.length ? `<br>${esc(r.clubs.join(" / "))}` : ""}`,
    ]))}`;
  }
  if (key === "letters") {
    const country = (nation) => {
      if (UK[lang]?.[nation]) return UK[lang][nation];
      const code = lang === "en" ? null : ISO[nation];
      return code ? new Intl.DisplayNames([lang], { type: "region" }).of(code) : nation;
    };
    return table([t.tiles, t.player], day.boards.map((b) => [
      `<code>${esc(b.tiles)}</code>`,
      `<strong>${esc(b.name)}</strong><br>${esc(country(b.nation))}`,
    ]));
  }
  return day.players
    .map((p) => {
      const counted = p.clubs.some((c) => c.pct !== null);
      return `<h3>${esc(p.name)}</h3>${table(
        counted ? [t.club, t.points, t.said] : [t.club, t.points],
        p.clubs.map((c) => [esc(c.name), String(c.pts), ...(counted ? [`${c.pct}%`] : [])]),
      )}`;
    })
    .join("");
}

/** What football says, where the region list has no name or another one. */
const UK = {
  fr: { England: "Angleterre", Scotland: "Écosse", Wales: "Pays de Galles", "Northern Ireland": "Irlande du Nord" },
  es: { England: "Inglaterra", Scotland: "Escocia", Wales: "Gales", "Northern Ireland": "Irlanda del Norte" },
  pt: { England: "Inglaterra", Scotland: "Escócia", Wales: "País de Gales", "Northern Ireland": "Irlanda do Norte", Netherlands: "Holanda" },
};

/** English country name -> region code, from the runtime's own list. */
const ISO = (() => {
  const en = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" });
  const out = {};
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  for (const a of A) for (const b of A) {
    // Codes that share a name with the real one (old or private-use) come second.
    const name = en.of(a + b);
    if (name && !out[name]) out[name] = a + b;
  }
  return { ...out, "Ivory Coast": "CI", "Czech Republic": "CZ", Turkey: "TR", "Bosnia and Herzegovina": "BA", "DR Congo": "CD", "Republic of Ireland": "IE", Bosnia: "BA", USA: "US" };
})();

function recent(key, days, lang) {
  if (!days?.length) return "";
  const t = T[lang];
  return `<section id="answers"><h2>${esc(t.recent)}</h2>
<p>${esc(t.recentNote)}</p>
${days
  .map(
    (d) => `<details class="seo-faq"><summary>#${d.n} · ${esc(dayLabel(d.date, lang))}</summary><div><p><a data-spa href="${ROUTE[key]}?day=${d.date}&amp;ref=seo_past_${key}"><strong>${esc(t.again)}</strong></a></p>${dayTable(key, d, lang)}</div></details>`,
  )
  .join("\n")}</section>`;
}

function buildPage(key, lang, editions, others) {
  const c = COPY[lang][key];
  const t = T[lang];
  const path = DAILY_GROUPS[key][lang];
  const crumbs = [{ name: "VerveQ", path: "/" }, t.hub, { name: c.name, path }];
  const ref = `ref=seo_${key}${lang === "en" ? "" : `_${lang}`}`;
  const faqs = c.faqs.map(([q, a]) => ({ q, a }));
  const s = SAMPLE[lang];
  const example =
    key === "forgotten"
      ? `<h2>${esc(c.example)}</h2>\n<p>${esc(c.exampleText(s.name))}</p>\n${table([t.club, t.points], s.clubs.map(([club, pts]) => [esc(club), String(pts)]))}`
      : key === "top10"
        ? `<h2>${esc(c.example)}</h2>\n<p>${esc(c.exampleText)}</p>\n${table([t.points, t.club], SAMPLE_TABLE.map(([club, pts]) => [String(pts), `<strong>${esc(club)}</strong>`]))}`
        : "";
  return {
    path,
    ...(lang === "en" ? {} : { lang }),
    title: c.title,
    description: c.description,
    ogTitle: c.h1,
    ogDescription: c.description,
    // The answers change every night; nothing else here moves the date.
    lastmod: editions[key]?.length ? editions.today : null,
    breadcrumbs: crumbs,
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": ["VideoGame", "WebApplication"],
        name: c.name,
        url: `${ORIGIN}${path}`,
        description: c.description,
        genre: ["Trivia", "Sports"],
        gamePlatform: ["Web browser", "Mobile web"],
        applicationCategory: "GameApplication",
        operatingSystem: "Any",
        inLanguage: langTag(lang),
        isAccessibleForFree: true,
        offers: { "@type": "Offer", price: "0", priceCurrency: { en: "USD", pt: "BRL" }[lang] ?? "EUR" },
        publisher: { "@type": "Organization", name: "VerveQ", url: ORIGIN },
      },
      breadcrumbLd(crumbs),
      faqLd(faqs),
    ],
    body: withFriends(`<div class="seo-hero"><span class="seo-tag">${esc(c.tag)}</span>
<h1>${esc(c.h1)}</h1>
<p class="seo-lede">${c.lede}</p>
${cta(`${ROUTE[key]}?${ref}`, c.play)}${c.endless ? ` ${cta(`${ROUTE[key]}?mode=endless&${ref}_unlimited`, c.endless, { secondary: true })}` : ""}
<p class="seo-note">${esc(t.free)}</p></div>
${example}
<h2>${esc(c.how)}</h2>
<ul>
${c.rules.map((r) => `<li>${r}</li>`).join("\n")}
</ul>
<h2>${esc(c.tipsHead)}</h2>
<p>${esc(c.tips)}</p>
${key === "older" ? olderScores(lang) : ""}
${recent(key, editions[key], lang)}
<section><h2>${esc(t.more)}</h2>${linkGrid(others(key))}</section>
${faqSection(faqs, t.faq)}`, lang),
  };
}

/**
 * `others[lang](key)` gives the "more games" links for a page, without itself.
 */
export function buildDailyPages(editions, others) {
  const pages = [];
  for (const lang of ["en", "fr", "es", "pt"]) for (const key of Object.keys(DAILY_GROUPS)) pages.push(buildPage(key, lang, editions, others[lang]));
  return pages;
}

/** Id of a page's link-preview card. */
export function dailyCard(pagePath) {
  for (const [key, group] of Object.entries(DAILY_GROUPS))
    for (const [lang, p] of Object.entries(group)) if (p === pagePath) return `${lang}-${key}`;
  return null;
}
