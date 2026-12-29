/**
 * French, Spanish and Portuguese game pages (/fr/jeux/…, /es/juegos/…,
 * /pt/jogos/…). The app itself is already translated
 * (src/i18n/locales/{fr,es,pt}); these pages give those
 * markets an indexable front door in their own words, tied to the English
 * pages with hreflang (see LANG_GROUPS, consumed by build.mjs).
 *
 * Copy is written for each language's search phrasing ("quiz foot", "grille
 * foot", "adivina el futbolista"), not translated word for word.
 */
import { cta, esc, faqLd, faqSection, breadcrumbLd, langTag, linkGrid, ORIGIN, withFriends } from "../lib.mjs";
import { DAILY_GROUPS, DAILY_LINKS } from "./dailies.mjs";
import { friendsBody, friendsFaqs } from "./friends.mjs";
import { blitzFigures, initialsTable, leagueNumbers } from "./ownFigures.mjs";
import { pickQuiz } from "./quizPick.mjs";
import { whichGame } from "./whichGame.mjs";

/** key -> path per language. x-default is the English page. */
export const LANG_GROUPS = {
  ...DAILY_GROUPS,
  hub: { en: "/games/", fr: "/fr/jeux/", es: "/es/juegos/" , pt: "/pt/jogos/" },
  daily: { en: "/games/daily-football-quiz/", fr: "/fr/jeux/quiz-foot-du-jour/", es: "/es/juegos/quiz-de-futbol-diario/" , pt: "/pt/jogos/quiz-de-futebol-diario/" },
  grid: { en: "/games/football-grid/", fr: "/fr/jeux/grille-foot/", es: "/es/juegos/grid-de-futbol/" , pt: "/pt/jogos/jogo-da-velha-de-futebol/" },
  career: { en: "/games/career-path/", fr: "/fr/jeux/deviner-joueur-foot-carriere/", es: "/es/juegos/adivina-el-futbolista-por-su-trayectoria/" , pt: "/pt/jogos/adivinhe-o-jogador-pela-trajetoria/" },
  hol: { en: "/games/higher-or-lower/", fr: "/fr/jeux/plus-ou-moins-foot/", es: "/es/juegos/mayor-o-menor-futbol/" , pt: "/pt/jogos/maior-ou-menor-futebol/" },
  survival: { en: "/games/football-survival/", fr: "/fr/jeux/quiz-initiales-joueurs-foot/", es: "/es/juegos/quiz-iniciales-futbolistas/" , pt: "/pt/jogos/quiz-iniciais-jogadores/" },
  blitz: { en: "/games/60-second-football-quiz/", fr: "/fr/jeux/quiz-foot-60-secondes/", es: "/es/juegos/quiz-de-futbol-60-segundos/" , pt: "/pt/jogos/quiz-de-futebol-60-segundos/" },
  duels: { en: "/games/football-duels/", fr: "/fr/jeux/quiz-foot-entre-amis/", es: "/es/juegos/quiz-de-futbol-con-amigos/" , pt: "/pt/jogos/quiz-de-futebol-com-amigos/" },
};

const UI = {
  fr: {
    home: "VerveQ",
    hub: "Jeux",
    faq: "Questions fréquentes",
    more: "Plus de jeux de foot gratuits",
    free: "Gratuit, sans inscription, directement dans le navigateur.",
    nav: [
      { href: "/fr/jeux/", label: "Jeux de foot" },
      { href: "/fr/quiz-foot/", label: "Quiz foot" },
      { href: "/games/", label: "English" },
      { href: "/es/juegos/", label: "Español" },
      { href: "/pt/jogos/", label: "Português" },
    ],
    footerIntro: "VerveQ : des jeux de quiz foot gratuits dans ton navigateur.",
  },
  es: {
    home: "VerveQ",
    hub: "Juegos",
    faq: "Preguntas frecuentes",
    more: "Más juegos de fútbol gratis",
    free: "Gratis, sin registro, directamente en el navegador.",
    nav: [
      { href: "/es/juegos/", label: "Juegos de fútbol" },
      { href: "/es/quiz-futbol/", label: "Preguntas" },
      { href: "/games/", label: "English" },
      { href: "/fr/jeux/", label: "Français" },
      { href: "/pt/jogos/", label: "Português" },
    ],
    footerIntro: "VerveQ: juegos de trivia de fútbol gratis en tu navegador.",
  },
  pt: {
    home: "VerveQ",
    hub: "Jogos",
    faq: "Perguntas frequentes",
    more: "Mais jogos de futebol grátis",
    free: "Grátis, sem cadastro, direto no navegador.",
    nav: [
      { href: "/pt/jogos/", label: "Jogos de futebol" },
      { href: "/pt/quiz-futebol/", label: "Perguntas" },
      { href: "/games/", label: "English" },
      { href: "/es/juegos/", label: "Español" },
      { href: "/fr/jeux/", label: "Français" },
    ],
    footerIntro: "VerveQ: jogos de quiz de futebol grátis no seu navegador.",
  },
};

export function uiFor(lang) {
  return UI[lang] ?? null;
}

const PAIR_HUBS = {
  fr: { path: "/fr/joueurs/", text: "Joueurs passés par deux clubs : PSG et Marseille, Lens et Auxerre, Lyon et Saint-Étienne" },
  es: { path: "/es/jugadores/", text: "Jugadores de dos clubes: Boca y River, Chivas y América, Real Madrid y Barcelona" },
};

const GAMES = {
  fr: [
    ...DAILY_LINKS.fr,
    { key: "daily", label: "Quiz foot du jour", note: "10 questions, les mêmes pour tout le monde" },
    { key: "career", label: "Devine le joueur", note: "Avec son parcours en clubs" },
    { key: "grid", label: "Morpion foot", note: "La grille 3×3 club × pays" },
    { key: "hol", label: "Plus ou moins", note: "Vraies stats de championnat" },
    { key: "survival", label: "Quiz des initiales", note: "Deux initiales, un joueur" },
    { key: "blitz", label: "Quiz foot 60 secondes", note: "Contre la montre" },
    { key: "duels", label: "Quiz foot entre amis", note: "Salles en direct, mêmes questions" },
  ],
  es: [
    ...DAILY_LINKS.es,
    { key: "daily", label: "Quiz de fútbol diario", note: "10 preguntas, las mismas para todos" },
    { key: "career", label: "Adivina el jugador", note: "Por su trayectoria de clubes" },
    { key: "grid", label: "Tic tac toe de fútbol", note: "El tres en raya club × país" },
    { key: "hol", label: "Mayor o menor", note: "Estadísticas reales de liga" },
    { key: "survival", label: "Quiz de iniciales", note: "Dos iniciales, un jugador" },
    { key: "blitz", label: "Quiz de 60 segundos", note: "Contra el reloj" },
    { key: "duels", label: "Quiz con amigos", note: "Salas en directo, mismas preguntas" },
  ],
  pt: [
    ...DAILY_LINKS.pt,
    { key: "daily", label: "Quiz de futebol diário", note: "10 perguntas, as mesmas para todo mundo" },
    { key: "career", label: "Adivinhe o jogador", note: "Pela trajetória de clubes" },
    { key: "grid", label: "Jogo da velha de futebol", note: "O 3×3 de clube × país" },
    { key: "hol", label: "Maior ou menor", note: "Estatísticas reais dos campeonatos" },
    { key: "survival", label: "Quiz das iniciais", note: "Duas iniciais, um jogador" },
    { key: "blitz", label: "Quiz de 60 segundos", note: "Contra o relógio" },
    { key: "duels", label: "Quiz com amigos", note: "Salas ao vivo, mesmas perguntas" },
  ],
};

function appLd(lang, name, path, description) {
  return {
    "@context": "https://schema.org",
    "@type": ["VideoGame", "WebApplication"],
    name,
    url: `${ORIGIN}${path}`,
    description,
    genre: ["Trivia", "Sports"],
    gamePlatform: ["Web browser", "Mobile web"],
    applicationCategory: "GameApplication",
    operatingSystem: "Any",
    inLanguage: langTag(lang),
    isAccessibleForFree: true,
    offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
    publisher: { "@type": "Organization", name: "VerveQ", url: ORIGIN },
  };
}

function page(lang, key, { name, title, description, body, faqs }) {
  const ui = UI[lang];
  const path = LANG_GROUPS[key][lang];
  const hubPath = LANG_GROUPS.hub[lang];
  const crumbs = key === "hub" ? [{ name: ui.home, path: "/" }, { name: ui.hub, path: hubPath }] : [{ name: ui.home, path: "/" }, { name: ui.hub, path: hubPath }, { name, path }];
  const others = otherGames(lang, key);
  return {
    path,
    lang,
    title,
    description,
    breadcrumbs: crumbs,
    jsonLd: [...(key === "hub" ? [] : [appLd(lang, name, path, description)]), breadcrumbLd(crumbs), faqLd(faqs)],
    body: `${key === "hub" || key === "duels" ? body : withFriends(body, lang, key === "career" ? "career_path" : undefined)}\n${key === "hub" ? (PAIR_HUBS[lang] ? `<p><a href="${PAIR_HUBS[lang].path}">${esc(PAIR_HUBS[lang].text)}</a></p>` : "") : `<section><h2>${esc(ui.more)}</h2>${linkGrid(others)}</section>`}\n${faqSection(faqs, ui.faq)}`,
  };
}

/** Every game page of a language by key, for the hub's "which game" part. */
const gamesByKey = (lang) => Object.fromEntries(GAMES[lang].map((g) => [g.key, { href: LANG_GROUPS[g.key][lang], label: g.label }]));

/** The other games' pages, for a game's "more games" list. */
export function otherGames(lang, key) {
  return GAMES[lang].filter((g) => g.key !== key).map((g) => ({ href: LANG_GROUPS[g.key][lang], label: g.label, note: g.note }));
}

export function buildIntlGamePages(ctx) {
  const out = [];
  // ── Français ──────────────────────────────────────────────────────────────
  const fr = (key, def) => out.push(page("fr", key, def));
  fr("daily", {
    name: "Quiz foot du jour",
    title: "Quiz foot du jour : 10 questions et réponses | VerveQ",
    description: "Un quiz foot gratuit chaque jour : 10 questions, les mêmes pour tous les joueurs du monde, une seule tentative. Nouveau quiz à minuit UTC.",
    body: `<div class="seo-hero"><span class="seo-tag">Nouveau quiz à minuit UTC</span>
<h1>Quiz foot du jour</h1>
<p class="seo-lede">Chaque jour, VerveQ propose <strong>dix questions de foot, les mêmes pour tous les joueurs du monde</strong>. Une seule tentative. Réponds vite pour gagner plus de points, puis partage ton score avec tes potes.</p>
${cta("/daily?ref=seo_daily_fr", "Jouer au quiz du jour")}
<p class="seo-note">${UI.fr.free}</p></div>
${ctx.ofTheDay.fr?.html ?? ""}
<h2>Comment ça marche</h2>
<ul>
<li><strong>Ça commence facile, puis ça se corse.</strong> La plupart des joueurs trouvent la première, environ un sur trois la dernière.</li>
<li><strong>10 questions, une tentative par jour.</strong> Pas de deuxième essai : ton score est ton score.</li>
<li><strong>Les mêmes questions pour tout le monde.</strong> Ton 8/10 et le 6/10 de ton pote sont directement comparables.</li>
<li><strong>La vitesse compte.</strong> Jusqu'à 100 points par question, qui baissent si tu réfléchis trop longtemps.</li>
<li><strong>Séries.</strong> Joue chaque jour pour garder ta série en vie.</li>
</ul>
<h2>Les thèmes</h2>
<p>Ligue 1, Premier League, Liga, Serie A, Bundesliga, Ligue des champions, Coupe du monde et Euro, records, transferts, entraîneurs : le quiz pioche dans une banque de questions vérifiées. Chaque jour mélange des questions faciles et une ou deux colles pour les vrais passionnés. Un 10/10 est rare.</p>
<p>Tu as raté un jour ? Tous les quiz passés sont publiés avec leurs réponses dans les <a href="/fr/quiz-foot/">archives du quiz foot</a>.</p>`,
    faqs: [
      { q: "À quelle heure change le quiz foot du jour ?", a: "Un nouveau quiz est publié chaque jour à minuit UTC, soit 2 h du matin en France l'été et 1 h l'hiver." },
      ...(ctx.ofTheDay.fr ? [{ q: "Quelle est la question foot du jour ?", a: `Une question du dernier quiz terminé, et une nouvelle chaque jour. La dernière : « ${esc(ctx.ofTheDay.fr.question)} » La réponse est sur cette page. Pour dix nouvelles questions, joue au quiz du jour.` }] : []),
      { q: "Le quiz est-il gratuit ?", a: "Oui, entièrement gratuit, et tu peux jouer sans créer de compte." },
      { q: "Le jeu est-il en français ?", a: "Oui, VerveQ est disponible en français, en anglais, en espagnol et en portugais." },
    ],
  });
  fr("career", {
    name: "Deviner le joueur de foot par sa carrière",
    title: "Devine le joueur de foot avec son parcours | VerveQ",
    description: "Jeu foot gratuit : on te montre le parcours d'un joueur club par club, tu dois deviner qui c'est. 3 essais, plus de 1 300 carrières.",
    body: `<div class="seo-hero"><span class="seo-tag">Gratuit · illimité</span>
<h1>Devine le joueur de foot avec son parcours en clubs</h1>
<p class="seo-lede">Tu vois les clubs d'un joueur, dans l'ordre. Qui est-ce ? Essaie avec dix joueurs ici, ou lance le jeu complet : plus de 1 300 carrières.</p>
${cta("/career-path?ref=seo_career_fr", "Jouer au parcours carrière")}
<p class="seo-note">${UI.fr.free}</p></div>
<h2>Essaie maintenant</h2>
<p>Touche le bon nom. Dans le jeu, pas de choix : tu tapes le nom toi-même.</p>
${pickQuiz(ctx.careerSamples.fr, { lang: "fr", href: "/career-path?ref=seo_career_score_fr", label: "Jouer" })}
<h2>Les règles</h2>
<ul>
<li><strong>Tout le parcours est affiché d'emblée.</strong> Lis, réfléchis, tape le nom.</li>
<li><strong>Trois essais par joueur.</strong> Chaque erreur réduit les points restants.</li>
<li><strong>Les fautes de frappe sont pardonnées.</strong> Pas d'autocomplétion, mais l'orthographe approximative passe.</li>
<li><strong>Bloqué ? Voir 4 noms.</strong> Il est l'un des quatre. Un seul essai, pour 30 % des points restants.</li>
<li><strong>Le jeu s'adapte à toi.</strong> Un joueur à la fois, le premier est connu de presque tous. Tu le trouves, le suivant est un peu plus dur ; tu le rates, c'est plus facile.</li>
<li><strong>Deux modes.</strong> Un joueur à la fois sans chrono, ou le défi 10 parcours : 30 secondes par joueur, de plus en plus dur.</li>
</ul>`,
    faqs: [
      { q: "Comment jouer au quiz parcours carrière ?", a: "Tu vois les clubs d'un footballeur dans l'ordre chronologique et tu dois trouver son nom. Tu as trois essais par joueur." },
      { q: "Combien de joueurs y a-t-il ?", a: "Plus de 1 300 carrières, des Ballons d'or aux joueurs cultes, transferts récents compris." },
      { q: "Faut-il écrire le nom parfaitement ?", a: "Non, les petites fautes sont acceptées. Il n'y a pas d'autocomplétion. Si le nom ne vient pas, Voir 4 noms t'en propose quatre, pour moins de points." },
      { q: "Peut-on jouer au parcours carrière entre amis ?", a: 'Oui. <a href="/arena?ref=seo_friends_fr&amp;subject=career_path">Ouvre un salon</a> et envoie le code. Tout le monde voit les mêmes clubs et les mêmes quatre noms, avec dix secondes pour choisir. Un salon accueille jusqu\'à cinq joueurs, sans compte.' },
    ],
  });
  fr("grid", {
    name: "Grille foot",
    title: "Morpion foot en ligne : la grille 3×3, illimité | VerveQ",
    description: "Morpion foot gratuit : trouve un joueur qui correspond à la ligne et à la colonne (club, pays, poste). 9 cases, 9 essais, grilles illimitées.",
    body: `<div class="seo-hero"><span class="seo-tag">Défi 3×3</span>
<h1>Morpion foot : la grille 3×3</h1>
<p class="seo-lede">Trois lignes, trois colonnes, neuf intersections. <strong>Chaque case attend un joueur qui colle aux deux en-têtes</strong> : il a joué dans ce club ET il a cette nationalité, ou il occupe ce poste. Neuf essais pour neuf cases, et chaque joueur ne sert qu'une fois.</p>
${cta("/verve-grid?ref=seo_grid_fr", "Jouer à la grille")}
<p class="seo-note">Grilles faciles, moyennes et difficiles. Une nouvelle grille à chaque partie.</p></div>
<h2>Comment jouer</h2>
<ol>
<li><strong>Lis les en-têtes</strong> : clubs, pays ou postes.</li>
<li><strong>Choisis une case et tape un joueur</strong> qui correspond aux deux, par exemple un Brésilien passé par le Barça.</li>
<li><strong>Neuf essais au total.</strong> Une erreur brûle un essai sans remplir la case.</li>
<li><strong>Pas de doublon.</strong> Garde les grands voyageurs pour les cases difficiles.</li>
</ol>
<h2>Astuce</h2>
<p>Commence par la case la plus dure (petit club × petite nation) tant que tu as tous tes essais. Les cases faciles le resteront. Besoin d'aide ? Nos pages <a href="/fr/joueurs/">joueurs passés par deux clubs</a> listent les joueurs des intersections les plus courantes.</p>`,
    faqs: [
      { q: "C'est quoi un morpion foot ?", a: "Une grille de 3×3, aussi appelée tic tac toe football : chaque ligne et chaque colonne est un club, un pays ou un poste, et tu remplis chaque case avec un joueur qui correspond aux deux." },
      { q: "Peut-on jouer plusieurs grilles par jour ?", a: "Oui, une nouvelle grille est générée à chaque partie. C'est illimité." },
      { q: "C'est gratuit ?", a: "Oui, totalement gratuit et sans inscription." },
    ],
  });
  fr("hol", {
    name: "Plus ou moins foot",
    title: "Higher or Lower football : le jeu en français | VerveQ",
    description: "Jeu plus ou moins foot gratuit : la stat suivante est-elle plus haute ou plus basse ? Vraies stats de championnat par saison. Une erreur et c'est fini.",
    body: `<div class="seo-hero"><span class="seo-tag">Jeu de série</span>
<h1>Higher or Lower football : plus ou moins ?</h1>
<p class="seo-lede">Une stat est révélée, la suivante est cachée. Plus ou moins ? Bonne réponse, ta série grimpe. Mauvaise réponse, c'est terminé : pas de vies, pas de seconde chance.</p>
${cta("/higher-lower?ref=seo_hol_fr", "Jouer à plus ou moins")}
<p class="seo-note">${UI.fr.free}</p></div>
<h2>Comment ça marche</h2>
<ul>
<li><strong>De vraies stats, de vraies saisons.</strong> Buts marqués, buts encaissés, points… championnat par championnat, saison par saison.</li>
<li><strong>Enchaîne.</strong> Chaque bonne réponse devient ta nouvelle référence.</li>
<li><strong>Une erreur et c'est fini.</strong> Ta série finale est ton score.</li>
<li><strong>Trois niveaux.</strong> Facile, moyen, difficile.</li>
</ul>
${leagueNumbers("fr")}`,
    faqs: [
      { q: "Comment jouer à plus ou moins foot ?", a: "Tu vois une statistique et tu devines si la suivante est plus haute ou plus basse. Une seule erreur termine la partie." },
      { q: "Quelles stats sont utilisées ?", a: "De vraies statistiques de championnat par saison : buts marqués, buts encaissés, points, dans les grands championnats européens." },
    ],
  });
  fr("survival", {
    name: "Quiz des initiales de joueurs de foot",
    title: "Quiz Initiales Joueurs de Foot — Mode Survie | VerveQ",
    description: "Quiz foot gratuit : on te donne deux initiales, tu cites n'importe quel joueur qui correspond. Plus de 30 000 joueurs acceptés, trois vies.",
    body: `<div class="seo-hero"><span class="seo-tag">Mode survie</span>
<h1>Quiz des initiales</h1>
<p class="seo-lede">La règle tient en une phrase : <strong>deux initiales, tu cites un footballeur qui les porte</strong>. « KM » ? Kylian Mbappé marche. N'importe quel autre joueur pro aux mêmes initiales aussi. Tiens le plus longtemps possible.</p>
${cta("/daily-survival?ref=seo_survival_fr", "Jouer au défi du jour")}
<p class="seo-note">Le défi du jour est le même pour tout le monde. Une tentative.</p></div>
<h2>Les règles</h2>
<ul>
<li><strong>Deux initiales par manche, parfois trois</strong> pour un nom en trois parties. Plus de 30 000 joueurs sont acceptés.</li>
<li><strong>Trois vies.</strong> Une erreur en coûte une ; une faute de frappe, non.</li>
<li><strong>Ça se corse.</strong> Les premières manches veulent des stars, les suivantes récompensent ceux qui connaissent les défenses de Ligue 2.</li>
</ul>
${initialsTable(ctx.initialsExamples, "fr")}`,
    faqs: [
      { q: "Comment marche le quiz des initiales ?", a: "Chaque manche affiche deux initiales et tu cites un footballeur professionnel dont le prénom et le nom commencent par ces lettres." },
      { q: "N'importe quel joueur compte ?", a: "Oui, il n'y a pas une seule bonne réponse : plus de 30 000 joueurs sont acceptés." },
    ],
  });
  fr("blitz", {
    name: "Quiz foot 60 secondes",
    title: "Quiz Foot 60 Secondes — Contre la Montre | VerveQ",
    description: "Quiz foot chronométré gratuit : réponds à un maximum de questions en 60 secondes. Chaque mauvaise réponse coûte 3 secondes.",
    body: `<div class="seo-hero"><span class="seo-tag">Chrono</span>
<h1>Quiz foot en 60 secondes</h1>
<p class="seo-lede">Une minute au chrono. <strong>Réponds à un maximum de questions avant zéro.</strong> Chaque bonne réponse fait monter ton score ; chaque erreur te retire trois secondes.</p>
${cta("/blitz?ref=seo_blitz_fr", "Lancer le chrono")}
<p class="seo-note">${UI.fr.free}</p></div>
<h2>Les règles</h2>
<ul>
<li><strong>60 secondes</strong>, le chrono démarre à la première question.</li>
<li><strong>QCM</strong> : quatre réponses possibles.</li>
<li><strong>−3 secondes</strong> par mauvaise réponse : répondre au hasard ne paie pas.</li>
</ul>
${blitzFigures("fr")}`,
    faqs: [
      { q: "Combien de temps dure le quiz ?", a: "Exactement 60 secondes." },
      { q: "Que se passe-t-il si je me trompe ?", a: "Tu perds 3 secondes sur le chrono." },
    ],
  });
  fr("duels", {
    name: "Quiz foot entre amis",
    title: "Quiz foot entre amis en ligne : 1 contre 1 ou en groupe",
    description: "Quiz foot multijoueur gratuit : ouvre un salon, envoie le code, tout le monde a les mêmes questions en direct. De 2 à 5 joueurs, sans inscription.",
    body: `<div class="seo-hero"><span class="seo-tag">Multijoueur</span>
<h1>Quiz foot entre amis, en ligne</h1>
<p class="seo-lede">Dans chaque groupe il y a celui qui est sûr d'en savoir plus que toi. Ouvre un salon, envoie le code, et vous affrontez <strong>exactement les mêmes questions en même temps</strong>, en 1 contre 1 ou jusqu'à cinq.</p>
${cta("/arena?ref=seo_duels_fr", "Ouvrir un salon")}</div>
<h2>Comment ça marche</h2>
<ul>
<li><strong>Un code, jusqu'à cinq joueurs.</strong> En 1 contre 1, en 2 contre 2 ou chacun pour soi.</li>
<li><strong>Trois manches de dix questions.</strong> Que du foot, les plus faciles d'abord. Tu peux changer les manches et les sujets.</li>
<li><strong>Mêmes questions.</strong> Personne n'a la série facile.</li>
<li><strong>Tableau des scores en direct.</strong></li>
<li><strong>Un pseudo suffit.</strong> Pas d'e-mail ni de mot de passe.</li>
</ul>
${friendsBody("fr", ctx.roomSamples)}`,
    faqs: [
      { q: "Comment jouer à un quiz foot avec des amis en ligne ?", a: "Ouvre un salon sur VerveQ et partage le code. Vous répondez aux mêmes questions en direct et le tableau des scores désigne le vainqueur." },
      { q: "Mon ami doit-il créer un compte ?", a: "Non, il choisit un pseudo et rejoint avec le code." },
      ...friendsFaqs("fr"),
      { q: "Combien de temps dure une partie ?", a: "Trois manches de dix questions, avec 10 secondes pour chacune. En ouvrant le salon, tu peux choisir de une à huit manches et de 5 à 15 questions par manche." },
    ],
  });
  out.push(
    page("fr", "hub", {
      name: "Jeux",
      title: "Jeux de Foot Gratuits en Ligne — Quiz Foot | VerveQ",
      description: "Onze jeux de foot gratuits dans le navigateur : Club oublié, Qui est le plus âgé ?, Lettres manquantes, parcours, morpion foot, quiz du jour.",
      body: `<div class="seo-hero"><span class="seo-tag">Gratuit · sans téléchargement</span>
<h1>Jeux de foot gratuits</h1>
<p class="seo-lede">Onze jeux de foot à lancer tout de suite dans ton navigateur, pensés pour ceux qui regardent vraiment les matchs. Choisis-en un et joue : sans téléchargement et sans compte.</p>
${cta("/missing-letters?ref=seo_games_fr", "Jouer au jeu le plus populaire")}</div>
<h2>Tous les jeux</h2>
${linkGrid(GAMES.fr.map((g) => ({ href: LANG_GROUPS[g.key].fr, label: g.label, note: g.note })))}
${whichGame("fr", gamesByKey("fr"))}`,
      faqs: [
        { q: "Les jeux VerveQ sont-ils gratuits ?", a: "Oui, tous les jeux sont gratuits et se jouent dans le navigateur." },
        { q: "Les jeux sont-ils en français ?", a: "Oui, l'application est entièrement disponible en français." },
      ],
    }),
  );

  // ── Español ───────────────────────────────────────────────────────────────
  const es = (key, def) => out.push(page("es", key, def));
  es("daily", {
    name: "Quiz de fútbol diario",
    title: "Quiz de fútbol diario: 10 preguntas y respuestas | VerveQ",
    description: "Un quiz de fútbol gratis cada día: 10 preguntas, las mismas para todos los jugadores del mundo, un solo intento. Nuevo quiz a medianoche UTC.",
    body: `<div class="seo-hero"><span class="seo-tag">Nuevo quiz a medianoche UTC</span>
<h1>Quiz de fútbol diario</h1>
<p class="seo-lede">Cada día VerveQ publica <strong>diez preguntas de fútbol, las mismas para todo el mundo</strong>. Un solo intento. Responde rápido para sumar más puntos y comparte tu resultado con tus amigos.</p>
${cta("/daily?ref=seo_daily_es", "Jugar el quiz de hoy")}
<p class="seo-note">${UI.es.free}</p></div>
${ctx.ofTheDay.es?.html ?? ""}
<h2>Cómo funciona</h2>
<ul>
<li><strong>Empieza fácil y se complica.</strong> Casi todos aciertan la primera; la última, más o menos uno de cada tres.</li>
<li><strong>10 preguntas, un intento al día.</strong> Sin repeticiones.</li>
<li><strong>Las mismas preguntas para todos.</strong> Tu 8/10 y el 6/10 de tu amigo se pueden comparar.</li>
<li><strong>La velocidad cuenta.</strong> Hasta 100 puntos por pregunta, que bajan cuanto más tardas.</li>
<li><strong>Rachas.</strong> Juega cada día para mantener tu racha.</li>
</ul>
<h2>Temas</h2>
<p>LaLiga, Premier League, Serie A, Bundesliga, Ligue 1, Champions League, Mundial, Eurocopa, Copa Libertadores, fichajes y récords: el quiz sale de un banco de preguntas verificadas, con preguntas fáciles y alguna reservada a los más futboleros.</p>
<p>¿Te perdiste un día? Todos los quiz anteriores están publicados con sus respuestas en el <a href="/es/quiz-futbol/">archivo de preguntas de fútbol</a>.</p>`,
    faqs: [
      { q: "¿A qué hora cambia el quiz de fútbol diario?", a: "Cada día a medianoche UTC se publica un quiz nuevo." },
      ...(ctx.ofTheDay.es ? [{ q: "¿Cuál es la pregunta de fútbol del día?", a: `Una pregunta del último quiz terminado, y una nueva cada día. La última: «${esc(ctx.ofTheDay.es.question)}» La respuesta está en esta página. Para diez preguntas nuevas, juega el quiz de hoy.` }] : []),
      { q: "¿Es gratis?", a: "Sí, totalmente gratis y puedes jugar sin crear una cuenta." },
      { q: "¿Está en español?", a: "Sí, VerveQ está disponible en español, inglés, francés y portugués." },
    ],
  });
  es("career", {
    name: "Adivina el futbolista por su trayectoria",
    title: "Adivina el jugador por su trayectoria de clubes | VerveQ",
    description: "Juego de fútbol gratis: ves los clubes de un jugador en orden y tienes que adivinar quién es. Tres intentos y más de 1.300 trayectorias.",
    body: `<div class="seo-hero"><span class="seo-tag">Gratis · ilimitado</span>
<h1>Adivina el jugador por su trayectoria</h1>
<p class="seo-lede">Ves los clubes de un futbolista, en orden. ¿Quién es? Prueba con diez aquí o juega al juego completo, con más de 1.300 trayectorias.</p>
${cta("/career-path?ref=seo_career_es", "Jugar a adivinar el jugador")}
<p class="seo-note">${UI.es.free}</p></div>
<h2>Pruébalo ahora</h2>
<p>Toca el nombre correcto. En el juego no hay opciones: escribes tú el nombre.</p>
${pickQuiz(ctx.careerSamples.es, { lang: "es", href: "/career-path?ref=seo_career_score_es", label: "Jugar" })}
<h2>Reglas</h2>
<ul>
<li><strong>Toda la trayectoria desde el principio.</strong> Lee, piensa y escribe.</li>
<li><strong>Tres intentos por jugador.</strong> Cada fallo reduce los puntos.</li>
<li><strong>Se perdonan las erratas.</strong> Sin autocompletar.</li>
<li><strong>¿Atascado? Ver 4 nombres.</strong> Él es uno de los cuatro. Un solo intento, por el 30 % de los puntos que quedan.</li>
<li><strong>El juego se adapta a ti.</strong> En el modo uno a uno, el primero lo conoce casi todo el mundo. Si aciertas, el siguiente es algo más difícil; si fallas, más fácil.</li>
<li><strong>Dos modos.</strong> Uno a uno sin reloj, o el reto de 10 trayectorias con 30 segundos cada una.</li>
</ul>`,
    faqs: [
      { q: "¿Cómo se juega a adivinar el futbolista por su trayectoria?", a: "Ves los clubes de un futbolista en orden y tienes tres intentos para decir su nombre." },
      { q: "¿Cuántos jugadores hay?", a: "Más de 1.300 trayectorias, con los fichajes recientes incluidos." },
      { q: "¿Se puede jugar con amigos?", a: 'Sí. <a href="/arena?ref=seo_friends_es&amp;subject=career_path">Abre una sala</a> y envía el código. Todos ven los mismos clubes y los mismos cuatro nombres, con diez segundos para elegir. En una sala caben hasta cinco jugadores y nadie necesita cuenta.' },
    ],
  });
  es("grid", {
    name: "Grid de fútbol",
    title: "Tic tac toe de fútbol: tres en raya 3×3 gratis | VerveQ",
    description: "Tic tac toe de fútbol gratis: nombra un jugador que encaje en la fila y la columna (club, país o posición). 9 casillas, 9 intentos, ilimitado.",
    body: `<div class="seo-hero"><span class="seo-tag">Reto 3×3</span>
<h1>Tic tac toe de fútbol: el tres en raya 3×3</h1>
<p class="seo-lede">Tres filas, tres columnas, nueve cruces. <strong>Cada casilla necesita un jugador que cumpla los dos encabezados</strong>: jugó en ese club Y tiene esa nacionalidad, o juega en esa posición. Nueve intentos para nueve casillas, sin repetir jugadores.</p>
${cta("/verve-grid?ref=seo_grid_es", "Jugar al grid")}
<p class="seo-note">Grids fáciles, medios y difíciles. Uno nuevo en cada partida.</p></div>
<h2>Cómo se juega</h2>
<ol>
<li><strong>Lee los encabezados:</strong> clubes, países o posiciones.</li>
<li><strong>Elige una casilla y escribe un jugador</strong> que encaje en ambos, por ejemplo un argentino que jugó en el Real Madrid.</li>
<li><strong>Nueve intentos en total.</strong> Un fallo gasta un intento.</li>
<li><strong>Sin repetir.</strong> Guarda a los trotamundos para las casillas difíciles.</li>
</ol>
<p>Cada país lo llama a su manera: tres en raya en España, tateti en Argentina y Uruguay, gato en México, triqui en Colombia, michi en Perú. El juego es el mismo.</p>
<p>¿Atascado? Nuestras páginas <a href="/es/jugadores/">jugadores de dos clubes</a> listan jugadores para los cruces más habituales.</p>`,
    faqs: [
      { q: "¿Qué es un grid de fútbol?", a: "Un tres en raya futbolero: cada fila y columna es un club, país o posición, y rellenas cada casilla con un jugador que cumpla ambos." },
      { q: "¿Puedo jugar más de un grid al día?", a: "Sí, se genera un grid nuevo en cada partida." },
    ],
  });
  es("hol", {
    name: "Mayor o menor fútbol",
    title: "Mayor o Menor Fútbol — Juego de Estadísticas | VerveQ",
    description: "Juego de mayor o menor de fútbol gratis: ¿la siguiente estadística es mayor o menor? Datos reales de liga por temporada. Un fallo y se acabó.",
    body: `<div class="seo-hero"><span class="seo-tag">Juego de rachas</span>
<h1>Mayor o menor: fútbol</h1>
<p class="seo-lede">Se muestra una estadística y la siguiente está oculta. ¿Mayor o menor? Si aciertas, tu racha sigue; si fallas, se acabó.</p>
${cta("/higher-lower?ref=seo_hol_es", "Jugar a mayor o menor")}
<p class="seo-note">${UI.es.free}</p></div>
<h2>Cómo funciona</h2>
<ul>
<li><strong>Estadísticas reales por temporada:</strong> goles a favor, goles en contra, puntos.</li>
<li><strong>Encadena aciertos.</strong> Cada acierto es tu nueva referencia.</li>
<li><strong>Un fallo termina la partida.</strong> Tu racha es tu puntuación.</li>
</ul>
${leagueNumbers("es")}`,
    faqs: [
      { q: "¿Cómo se juega a mayor o menor de fútbol?", a: "Ves una estadística y adivinas si la siguiente es mayor o menor. Un solo fallo termina la partida." },
    ],
  });
  es("survival", {
    name: "Quiz de iniciales de futbolistas",
    title: "Quiz de Iniciales de Futbolistas — Supervivencia | VerveQ",
    description: "Quiz de fútbol gratis: te damos dos iniciales y nombras cualquier jugador que encaje. Más de 30.000 jugadores válidos y tres vidas.",
    body: `<div class="seo-hero"><span class="seo-tag">Supervivencia</span>
<h1>Quiz de iniciales de futbolistas</h1>
<p class="seo-lede">La regla cabe en una frase: <strong>dos iniciales y nombras un futbolista que las tenga</strong>. ¿«LM»? Lionel Messi vale, y cualquier otro profesional con esas iniciales también.</p>
${cta("/daily-survival?ref=seo_survival_es", "Jugar el reto de hoy")}
<p class="seo-note">El reto diario es el mismo para todos. Un intento.</p></div>
<h2>Reglas</h2>
<ul>
<li><strong>Dos iniciales por ronda, a veces tres</strong> si el nombre tiene tres partes. Más de 30.000 jugadores son válidos.</li>
<li><strong>Tres vidas.</strong> Un fallo cuesta una; una errata, no.</li>
<li><strong>Cada vez más difícil.</strong> Primero estrellas, después los que solo conocen los muy futboleros.</li>
</ul>
${initialsTable(ctx.initialsExamples, "es")}`,
    faqs: [
      { q: "¿Cómo funciona el quiz de iniciales?", a: "Cada ronda muestra dos iniciales y nombras un futbolista profesional cuyo nombre y apellido empiecen por ellas." },
    ],
  });
  es("blitz", {
    name: "Quiz de fútbol de 60 segundos",
    title: "Quiz de Fútbol de 60 Segundos — Contra el Reloj | VerveQ",
    description: "Quiz de fútbol cronometrado gratis: responde tantas preguntas como puedas en 60 segundos. Cada respuesta incorrecta resta 3 segundos.",
    body: `<div class="seo-hero"><span class="seo-tag">Contrarreloj</span>
<h1>Quiz de fútbol en 60 segundos</h1>
<p class="seo-lede">Un minuto en el reloj. <strong>Responde tantas preguntas como puedas antes de llegar a cero.</strong> Cada fallo resta tres segundos.</p>
${cta("/blitz?ref=seo_blitz_es", "Empezar el reto")}
<p class="seo-note">${UI.es.free}</p></div>
<h2>Reglas</h2>
<ul>
<li><strong>60 segundos</strong> desde la primera pregunta.</li>
<li><strong>Opción múltiple</strong> con cuatro respuestas.</li>
<li><strong>−3 segundos</strong> por respuesta incorrecta.</li>
</ul>
${blitzFigures("es")}`,
    faqs: [{ q: "¿Cuánto dura el quiz?", a: "Exactamente 60 segundos." }],
  });
  es("duels", {
    name: "Quiz de fútbol con amigos",
    title: "Quiz de fútbol 1v1 online: juega con amigos | VerveQ",
    description: "Quiz de fútbol online gratis con amigos: abre una sala, envía el código y todos tienen las mismas preguntas en directo. De 2 a 5, sin registro.",
    body: `<div class="seo-hero"><span class="seo-tag">Multijugador</span>
<h1>Quiz de fútbol 1v1 o en grupo, con amigos</h1>
<p class="seo-lede">En cada grupo hay uno que está seguro de saber más de fútbol que tú. Abre una sala, comparte el código y os enfrentáis a <strong>las mismas preguntas a la vez</strong>.</p>
${cta("/arena?ref=seo_duels_es", "Abrir una sala")}</div>
<h2>Cómo funciona</h2>
<ul>
<li><strong>Un código, hasta cinco jugadores.</strong> 1 contra 1, 2 contra 2 o todos contra todos.</li>
<li><strong>Tres rondas de diez preguntas.</strong> Todo fútbol, las más fáciles primero. Puedes cambiar las rondas y los temas.</li>
<li><strong>Las mismas preguntas.</strong> Nadie tiene la tanda fácil.</li>
<li><strong>Marcador en directo.</strong></li>
<li><strong>Solo un nombre.</strong> Sin correo ni contraseña.</li>
</ul>
${friendsBody("es", ctx.roomSamples)}`,
    faqs: [
      { q: "¿Cómo jugar un quiz de fútbol con amigos online?", a: "Abre una sala en VerveQ y comparte el código. Respondéis las mismas preguntas en directo y el marcador muestra quién ganó." },
      { q: "¿Mi amigo necesita una cuenta?", a: "No, elige un nombre y se une con el código." },
      ...friendsFaqs("es"),
      { q: "¿Cuánto dura una partida?", a: "Tres rondas de diez preguntas, con 10 segundos para cada una. Al abrir la sala puedes elegir de una a ocho rondas y de 5 a 15 preguntas por ronda." },
    ],
  });
  out.push(
    page("es", "hub", {
      name: "Juegos",
      title: "Juegos de Fútbol Gratis Online — Quiz de Fútbol | VerveQ",
      description: "Once juegos de fútbol gratis en el navegador: Club olvidado, ¿Quién es mayor?, Letras perdidas, trayectorias, grid, quiz diario y salas con amigos.",
      body: `<div class="seo-hero"><span class="seo-tag">Gratis · sin descargas</span>
<h1>Juegos de fútbol gratis</h1>
<p class="seo-lede">Once juegos de fútbol para jugar ya en tu navegador, pensados para quien ve los partidos de verdad. Sin descargas y sin cuenta.</p>
${cta("/missing-letters?ref=seo_games_es", "Jugar al más popular")}</div>
<h2>Todos los juegos</h2>
${linkGrid(GAMES.es.map((g) => ({ href: LANG_GROUPS[g.key].es, label: g.label, note: g.note })))}
${whichGame("es", gamesByKey("es"))}`,
      faqs: [
        { q: "¿Los juegos de VerveQ son gratis?", a: "Sí, todos los juegos son gratis y se juegan en el navegador." },
        { q: "¿Están en español?", a: "Sí, la aplicación está disponible en español." },
      ],
    }),
  );

  // ── Português do Brasil ───────────────────────────────────────────────────
  const pt = (key, def) => out.push(page("pt", key, def));
  pt("daily", {
    name: "Quiz de futebol diário",
    title: "Quiz de futebol diário: 10 perguntas e respostas | VerveQ",
    description: "Um quiz de futebol grátis por dia: 10 perguntas, as mesmas para todos os jogadores do mundo, uma única tentativa. Novo quiz às 21h de Brasília.",
    body: `<div class="seo-hero"><span class="seo-tag">Novo quiz às 21h (Brasília)</span>
<h1>Quiz de futebol diário</h1>
<p class="seo-lede">Todo dia o VerveQ publica <strong>dez perguntas de futebol, as mesmas para todo mundo</strong>. Uma única tentativa. Responda rápido para somar mais pontos e compartilhe o resultado com os amigos.</p>
${cta("/daily?ref=seo_daily_pt", "Jogar o quiz de hoje")}
<p class="seo-note">${UI.pt.free}</p></div>
${ctx.ofTheDay.pt?.html ?? ""}
<h2>Como funciona</h2>
<ul>
<li><strong>Começa fácil e vai apertando.</strong> Quase todo mundo acerta a primeira. A última, mais ou menos uma pessoa em cada três.</li>
<li><strong>10 perguntas, uma tentativa por dia.</strong> Sem repetição.</li>
<li><strong>As mesmas perguntas para todos.</strong> Dá para comparar seu 8/10 com o 6/10 do seu amigo.</li>
<li><strong>A velocidade conta.</strong> Até 100 pontos por pergunta, que diminuem com o tempo.</li>
<li><strong>Sequência.</strong> Jogue todos os dias para manter a sua.</li>
</ul>
<h2>Temas</h2>
<p>Copa do Mundo, Champions League, Libertadores, Copa América, Premier League, La Liga, Campeonato Italiano, transferências e recordes: o quiz sai de um banco de perguntas conferidas, das fáceis às que só quem vive futebol acerta.</p>
<p>Perdeu um dia? Todos os quizzes anteriores estão publicados com as respostas no <a href="/pt/quiz-futebol/">arquivo de perguntas de futebol</a>.</p>`,
    faqs: [
      { q: "A que horas muda o quiz de futebol diário?", a: "Todo dia à meia-noite UTC, 21h no horário de Brasília, sai um quiz novo." },
      ...(ctx.ofTheDay.pt ? [{ q: "Qual é a pergunta de futebol do dia?", a: `Uma pergunta do último quiz encerrado, e uma nova a cada dia. A última: “${esc(ctx.ofTheDay.pt.question)}” A resposta está nesta página. Para dez perguntas novas, jogue o quiz de hoje.` }] : []),
      { q: "É grátis?", a: "Sim, totalmente grátis, e dá para jogar sem criar conta." },
      { q: "Está em português?", a: "Sim, o VerveQ está disponível em português do Brasil, inglês, francês e espanhol." },
    ],
  });
  pt("career", {
    name: "Adivinhe o jogador pela trajetória",
    title: "Adivinhe o jogador pela trajetória de clubes | VerveQ",
    description: "Jogo de futebol grátis: você vê os clubes de um jogador na ordem e precisa adivinhar quem é. Três tentativas e mais de 1.300 trajetórias.",
    body: `<div class="seo-hero"><span class="seo-tag">Grátis · sem limite</span>
<h1>Adivinhe o jogador pela trajetória</h1>
<p class="seo-lede">Você vê os clubes de um jogador, na ordem. Quem é ele? Tente dez aqui ou jogue o jogo completo, com mais de 1.300 trajetórias.</p>
${cta("/career-path?ref=seo_career_pt", "Jogar adivinhe o jogador")}
<p class="seo-note">${UI.pt.free}</p></div>
<h2>Teste agora</h2>
<p>Toque no nome certo. No jogo não há opções: é você quem escreve o nome.</p>
${pickQuiz(ctx.careerSamples.pt, { lang: "pt", href: "/career-path?ref=seo_career_score_pt", label: "Jogar" })}
<h2>Regras</h2>
<ul>
<li><strong>Toda a trajetória desde o começo.</strong> Leia, pense e escreva.</li>
<li><strong>Três tentativas por jogador.</strong> Cada erro diminui os pontos.</li>
<li><strong>Erro de digitação é perdoado.</strong> Sem preenchimento automático.</li>
<li><strong>Travou? Veja 4 nomes.</strong> Ele é um dos quatro. Uma única tentativa, por 30% dos pontos que restam.</li>
<li><strong>O jogo se adapta a você.</strong> No modo um por um, o primeiro quase todo mundo conhece. Se você acerta, o próximo é um pouco mais difícil; se erra, mais fácil.</li>
<li><strong>Dois modos.</strong> Um por um, sem relógio, ou o desafio de 10 trajetórias com 30 segundos cada.</li>
</ul>`,
    faqs: [
      { q: "Como se joga adivinhe o jogador pela trajetória?", a: "Você vê os clubes de um jogador de futebol na ordem e tem três tentativas para dizer o nome dele." },
      { q: "Quantos jogadores tem?", a: "Mais de 1.300 trajetórias, com as transferências recentes incluídas." },
      { q: "Dá para jogar com amigos?", a: 'Sim. <a href="/arena?ref=seo_friends_pt&amp;subject=career_path">Abra uma sala</a> e mande o código. Todos veem os mesmos clubes e os mesmos quatro nomes, com dez segundos para escolher. Cabem até cinco jogadores e ninguém precisa de conta.' },
    ],
  });
  pt("grid", {
    name: "Jogo da velha de futebol",
    title: "Jogo da velha de futebol: grid 3×3 grátis | VerveQ",
    description: "Jogo da velha de futebol grátis: diga um jogador que combine com a linha e a coluna (clube, país ou posição). 9 casas, 9 tentativas, sem limite.",
    body: `<div class="seo-hero"><span class="seo-tag">Desafio 3×3</span>
<h1>Jogo da velha de futebol: o grid 3×3</h1>
<p class="seo-lede">Três linhas, três colunas, nove cruzamentos. <strong>Cada casa pede um jogador que cumpra os dois títulos</strong>: jogou naquele clube E tem aquela nacionalidade, ou joga naquela posição. Nove tentativas para nove casas, sem repetir jogador.</p>
${cta("/verve-grid?ref=seo_grid_pt", "Jogar o grid")}
<p class="seo-note">Grids fáceis, médios e difíceis. Um novo a cada partida.</p></div>
<h2>Como jogar</h2>
<ol>
<li><strong>Leia os títulos:</strong> clubes, países ou posições.</li>
<li><strong>Escolha uma casa e escreva um jogador</strong> que combine com os dois, por exemplo um brasileiro que jogou no Barcelona.</li>
<li><strong>Nove tentativas no total.</strong> Um erro gasta uma tentativa.</li>
<li><strong>Sem repetir.</strong> Guarde quem rodou muitos clubes para as casas difíceis.</li>
</ol>`,
    faqs: [
      { q: "O que é o jogo da velha de futebol?", a: "Um grid 3×3 em que cada linha e cada coluna é um clube, um país ou uma posição, e você preenche cada casa com um jogador que combine com os dois. Também é chamado de grid de futebol." },
      { q: "Posso jogar mais de um grid por dia?", a: "Sim, cada partida traz um grid novo." },
    ],
  });
  pt("hol", {
    name: "Maior ou menor futebol",
    title: "Maior ou menor: jogo de estatísticas de futebol | VerveQ",
    description: "Jogo de maior ou menor de futebol grátis: a próxima estatística é maior ou menor? Dados reais dos campeonatos por temporada. Um erro e acabou.",
    body: `<div class="seo-hero"><span class="seo-tag">Jogo de sequência</span>
<h1>Maior ou menor: futebol</h1>
<p class="seo-lede">Uma estatística aparece e a próxima fica escondida. Maior ou menor? Se acertar, sua sequência continua. Se errar, acabou.</p>
${cta("/higher-lower?ref=seo_hol_pt", "Jogar maior ou menor")}
<p class="seo-note">${UI.pt.free}</p></div>
<h2>Como funciona</h2>
<ul>
<li><strong>Estatísticas reais por temporada:</strong> gols marcados, gols sofridos, pontos.</li>
<li><strong>Emende acertos.</strong> Cada acerto vira sua nova referência.</li>
<li><strong>Um erro encerra a partida.</strong> Sua sequência é sua pontuação.</li>
</ul>
${leagueNumbers("pt")}`,
    faqs: [
      { q: "Como se joga maior ou menor de futebol?", a: "Você vê uma estatística e adivinha se a próxima é maior ou menor. Um único erro encerra a partida." },
    ],
  });
  pt("survival", {
    name: "Quiz das iniciais de jogadores",
    title: "Quiz das iniciais de jogadores: sobrevivência | VerveQ",
    description: "Quiz de futebol grátis: você recebe duas iniciais e diz qualquer jogador que combine. Mais de 30.000 jogadores válidos e três vidas.",
    body: `<div class="seo-hero"><span class="seo-tag">Sobrevivência</span>
<h1>Quiz das iniciais de jogadores</h1>
<p class="seo-lede">A regra cabe em uma frase: <strong>duas iniciais, e você diz um jogador que tenha essas letras</strong>. “LM”? Lionel Messi vale, e qualquer outro profissional com essas iniciais também.</p>
${cta("/daily-survival?ref=seo_survival_pt", "Jogar o desafio de hoje")}
<p class="seo-note">O desafio diário é o mesmo para todo mundo. Uma tentativa.</p></div>
<h2>Regras</h2>
<ul>
<li><strong>Duas iniciais por rodada, às vezes três</strong> quando o nome tem três partes. Mais de 30.000 jogadores valem.</li>
<li><strong>Três vidas.</strong> Um erro custa uma. Erro de digitação não custa nada.</li>
<li><strong>Cada vez mais difícil.</strong> Primeiro os craques, depois os que só os fanáticos conhecem.</li>
</ul>
${initialsTable(ctx.initialsExamples, "pt")}`,
    faqs: [
      { q: "Como funciona o quiz das iniciais?", a: "Cada rodada mostra duas iniciais, e você diz um jogador profissional cujo nome e sobrenome comecem com elas." },
    ],
  });
  pt("blitz", {
    name: "Quiz de futebol de 60 segundos",
    title: "Quiz de futebol de 60 segundos, contra o relógio | VerveQ",
    description: "Quiz de futebol cronometrado e grátis: responda o máximo de perguntas que puder em 60 segundos. Cada resposta errada tira 3 segundos.",
    body: `<div class="seo-hero"><span class="seo-tag">Contra o relógio</span>
<h1>Quiz de futebol em 60 segundos</h1>
<p class="seo-lede">Um minuto no relógio. <strong>Responda o máximo de perguntas que puder antes de chegar a zero.</strong> Cada erro tira três segundos.</p>
${cta("/blitz?ref=seo_blitz_pt", "Começar o desafio")}
<p class="seo-note">${UI.pt.free}</p></div>
<h2>Regras</h2>
<ul>
<li><strong>60 segundos</strong> desde a primeira pergunta.</li>
<li><strong>Múltipla escolha</strong> com quatro respostas.</li>
<li><strong>−3 segundos</strong> por resposta errada.</li>
</ul>
${blitzFigures("pt")}`,
    faqs: [{ q: "Quanto tempo dura o quiz?", a: "Exatamente 60 segundos." }],
  });
  pt("duels", {
    name: "Quiz de futebol com amigos",
    title: "Quiz de futebol 1x1 online: jogue com amigos | VerveQ",
    description: "Quiz de futebol online grátis com amigos: abra uma sala, mande o código e todos recebem as mesmas perguntas ao vivo. De 2 a 5, sem cadastro.",
    body: `<div class="seo-hero"><span class="seo-tag">Multijogador</span>
<h1>Quiz de futebol 1x1 ou em grupo, com amigos</h1>
<p class="seo-lede">Em todo grupo tem alguém que jura saber mais de futebol que você. Abra uma sala, compartilhe o código e respondam <strong>as mesmas perguntas ao mesmo tempo</strong>.</p>
${cta("/arena?ref=seo_duels_pt", "Abrir uma sala")}</div>
<h2>Como funciona</h2>
<ul>
<li><strong>Um código, até cinco jogadores.</strong> 1 contra 1, 2 contra 2 ou todos contra todos.</li>
<li><strong>Três rodadas de dez perguntas.</strong> Tudo futebol, as mais fáceis primeiro. Dá para mudar as rodadas e os temas.</li>
<li><strong>As mesmas perguntas.</strong> Ninguém fica com a parte fácil.</li>
<li><strong>Placar ao vivo.</strong></li>
<li><strong>Só um nome.</strong> Sem e-mail nem senha.</li>
</ul>
${friendsBody("pt", ctx.roomSamples)}`,
    faqs: [
      { q: "Como jogar um quiz de futebol com amigos online?", a: "Abra uma sala no VerveQ e compartilhe o código. Vocês respondem as mesmas perguntas ao vivo, e o placar mostra quem ganhou." },
      { q: "Meu amigo precisa de uma conta?", a: "Não, ele escolhe um nome e entra com o código." },
      ...friendsFaqs("pt"),
      { q: "Quanto dura uma partida?", a: "Três rodadas de dez perguntas, com 10 segundos para cada uma. Ao abrir a sala, você pode escolher de uma a oito rodadas e de 5 a 15 perguntas por rodada." },
    ],
  });
  out.push(
    page("pt", "hub", {
      name: "Jogos",
      title: "Jogos de futebol grátis online: quiz e desafios | VerveQ",
      description: "Onze jogos de futebol grátis no navegador: Clube esquecido, Quem é mais velho?, Letras perdidas, trajetórias, grid, quiz diário e salas com amigos.",
      body: `<div class="seo-hero"><span class="seo-tag">Grátis · sem download</span>
<h1>Jogos de futebol grátis</h1>
<p class="seo-lede">Onze jogos de futebol para jogar agora no navegador, feitos para quem assiste aos jogos de verdade. Sem download e sem conta.</p>
${cta("/missing-letters?ref=seo_games_pt", "Jogar o mais popular")}</div>
<h2>Todos os jogos</h2>
${linkGrid(GAMES.pt.map((g) => ({ href: LANG_GROUPS[g.key].pt, label: g.label, note: g.note })))}
${whichGame("pt", gamesByKey("pt"))}`,
      faqs: [
        { q: "Os jogos do VerveQ são grátis?", a: "Sim, todos os jogos são grátis e rodam no navegador." },
        { q: "Estão em português?", a: "Sim, os jogos e as perguntas de futebol estão em português do Brasil." },
      ],
    }),
  );
  return out;
}
