/**
 * The champions of the five big leagues since 2010/11, on their quiz pages.
 * champions.json: [first year, club, points, won, drawn, lost, scored, conceded],
 * from the Higher or Lower table and, for 2025/26, the final tables; all 80 were
 * checked against rsssf.org on 29 December 2026. Add a row each June.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { esc } from "../lib.mjs";

export const CHAMPIONS = JSON.parse(readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../champions.json"), "utf8"));

const T = {
  en: {
    names: ["the Premier League", "La Liga", "Serie A", "the Bundesliga", "Ligue 1"],
    head: (l) => `Who won ${l} each season since 2010/11`,
    cols: ["Season", "Champions", "Points", "Goals"],
    titles: (n) => `Titles in these ${n} seasons`, points: "Most points", fewest: "Fewest goals conceded", unbeaten: "Champions without losing a match",
    cut: "The 2019/20 season stopped in March 2020, after 27 matches for Paris Saint-Germain. Since 2023/24 there are 18 clubs and 34 matches, not 38.",
    goals: "Goals: scored–conceded, in the league only.",
  },
  fr: {
    names: ["de Premier League", "de Liga", "de Serie A", "de Bundesliga", "de Ligue 1"],
    head: (l) => `Les champions ${l} saison par saison depuis 2010/11`,
    cols: ["Saison", "Champion", "Points", "Buts"],
    titles: (n) => `Titres sur ces ${n} saisons`, points: "Le plus de points", fewest: "Le moins de buts encaissés", unbeaten: "Champion sans perdre un match",
    cut: "La saison 2019/20 s'est arrêtée en mars 2020, après 27 matchs pour le Paris Saint-Germain. Depuis 2023/24, il y a 18 clubs et 34 matchs, au lieu de 38.",
    goals: "Buts : marqués–encaissés, en championnat seulement.",
  },
  es: {
    names: ["la Premier League", "LaLiga", "la Serie A", "la Bundesliga", "la Ligue 1"],
    head: (l) => `Quién ganó ${l} cada temporada desde 2010/11`,
    cols: ["Temporada", "Campeón", "Puntos", "Goles"],
    titles: (n) => `Títulos en estas ${n} temporadas`, points: "Más puntos", fewest: "Menos goles encajados", unbeaten: "Campeón sin perder un partido",
    cut: "La temporada 2019/20 se detuvo en marzo de 2020, tras 27 partidos del Paris Saint-Germain. Desde 2023/24 hay 18 clubes y 34 partidos, en lugar de 38.",
    goals: "Goles: a favor–en contra, solo en liga.",
  },
  pt: {
    names: ["a Premier League", "La Liga", "o Campeonato Italiano", "a Bundesliga", "a Ligue 1"],
    head: (l) => `Quem ganhou ${l} em cada temporada desde 2010/11`,
    cols: ["Temporada", "Campeão", "Pontos", "Gols"],
    titles: (n) => `Títulos nestas ${n} temporadas`, points: "Mais pontos", fewest: "Menos gols sofridos", unbeaten: "Campeão sem perder um jogo",
    cut: "A temporada 2019/20 parou em março de 2020, depois de 27 jogos do Paris Saint-Germain. Desde 2023/24 são 18 clubes e 34 jogos, em vez de 38.",
    goals: "Gols: marcados–sofridos, só no campeonato.",
  },
};
const LEAGUES = Object.keys(CHAMPIONS);
const season = (y) => `${y}/${String((y + 1) % 100).padStart(2, "0")}`;

/** The section for a league's quiz page; empty for any other subject. */
export function championsSection(slug, lang = "en") {
  const rows = CHAMPIONS[slug];
  if (!rows) return "";
  const t = T[lang];
  const titles = new Map();
  for (const [, club] of rows) titles.set(club, (titles.get(club) ?? 0) + 1);
  const who = (list) => [...new Set(list.map((r) => r[1]))].map((club) => `${club} (${list.filter((r) => r[1] === club).map((r) => season(r[0])).join(", ")})`).join(", ");
  const top = Math.max(...rows.map((r) => r[2]));
  const least = Math.min(...rows.map((r) => r[7]));
  const unbeaten = rows.filter((r) => r[5] === 0);
  const facts = [
    [t.titles(rows.length), [...titles].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([club, n]) => `${club} ${n}`).join(", ")],
    [t.points, `${top}, ${who(rows.filter((r) => r[2] === top))}`],
    [t.fewest, `${least}, ${who(rows.filter((r) => r[7] === least))}`],
    ...(unbeaten.length ? [[t.unbeaten, who(unbeaten)]] : []),
  ];
  const colon = lang === "fr" ? "\u00a0:" : ":";
  return `<h2>${esc(t.head(t.names[LEAGUES.indexOf(slug)]))}</h2>
<ul>${facts.map(([k, v]) => `<li><strong>${esc(k)}${colon}</strong> ${esc(v)}.</li>`).join("")}</ul>
<table class="seo-fit"><thead><tr>${t.cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${[...rows]
    .reverse()
    .map(([y, club, points, , , , f, a]) => `<tr><td>${season(y)}</td><td>${esc(club)}</td><td>${points}</td><td><span class="seo-keep">${f}–${a}</span></td></tr>`)
    .join("")}</tbody></table>
<p class="seo-note">${esc(t.goals)}${slug === "ligue-1-quiz-questions" ? ` ${esc(t.cut)}` : ""}</p>`;
}
