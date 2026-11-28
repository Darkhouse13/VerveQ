// WHO AM I? — the story riddles. One player's story as four clues, hardest first: guess at clue 1 for 4 points,
// clue 4 for 1. Every claim on screen or in the voice carries two sources on two distinct hosts (owner ruling
// 2026-09-05; Wikipedia counts once at most). Researched 2026-10-10; where sources disagreed the number was dropped
// (see `notes`). This file is the only place a claim is written.
//
//   node riddle/editions.mjs            # gate every edition → src/riddle/editions/<slug>/facts.json
//   node riddle/editions.mjs --check    # gate only, write nothing
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(dir, "..", "src", "riddle", "editions");

const W = "https://en.wikipedia.org/wiki/";
// Script law (owner 2026-10-10: "a better script, a better tone… all the reach plays out on the first few seconds"):
//   · the HOOK is the most arresting true fact, spoken from frame 0, with its object already falling into the light;
//   · the voice is a host talking to the viewer — "Four points…", "Last chance…", "Be honest" — not a narrator;
//   · each `say` may carry ElevenLabs v3 performance tags ([curious], [serious]…); they are never captioned;
//   · the reveal pays the hook off.
// `text` is the on-screen card; `say` is the one-take script (Chris). Both are covered by the clue's sources.
export const EDITIONS = [
  {
    slug: "riddle-vardy",
    name: "JAMIE VARDY",
    hook: { text: "HE PLAYED WITH AN ELECTRONIC TAG ON HIS ANKLE", say: "[intrigued] He played matches with an electronic tag on his ankle, [whispers] and got subbed off to make his curfew.", em: ["ELECTRONIC", "TAG", "CURFEW"], prop: "tag", sources: ["https://inside.fifa.com/news/aspin-remembers-his-16-000-vardy-gamble-2855748", "https://www.dawn.com/news/1222687/jamie-vardy-from-factory-worker-to-premier-leagues-top-goal-scorer", "https://fanbanter.co.uk/upset-non-league-club-to-remove-jamie-vardys-name-from-stand/"] },
    clues: [
      { text: "RELEASED AS A TEEN. THEN, A FACTORY.", say: "Four points. His boyhood club let him go as a teenager. He ended up in a factory, making medical splints.", chip: "MEDICAL SPLINTS", prop: "timecard", sources: ["https://www.dawn.com/news/1222687/jamie-vardy-from-factory-worker-to-premier-leagues-top-goal-scorer", `${W}Jamie_Vardy`] },
      { text: "NON-LEAGUE'S FIRST £1 MILLION MAN", say: "Three points. Twenty twelve. A non-league club sells him for a million pounds. A record.", chip: "2012", prop: "cheque", sources: ["https://www.dawn.com/news/1222687/jamie-vardy-from-factory-worker-to-premier-leagues-top-goal-scorer", "https://www.tntsports.co.uk/football/premier-league/2015-2016/jamie-vardy-breaks-premier-league-record-by-scoring-in-11th-game-in-a-row_sto5007433/story.shtml"] },
      { text: "11 PREMIER LEAGUE GAMES IN A ROW", say: "Two points. November twenty fifteen. He scores in eleven straight Premier League games. [excited] Nobody had ever done that.", chip: "NOV 2015", prop: "boot", sources: ["https://www.skysports.com/football/news/30385/10083015/jamie-vardy-scores-for-an-11th-consecutive-premier-league-game", "https://www.tntsports.co.uk/football/premier-league/2015-2016/jamie-vardy-breaks-premier-league-record-by-scoring-in-11th-game-in-a-row_sto5007433/story.shtml"] },
      { text: "LEICESTER. 5,000 TO 1. CHAMPIONS.", say: "[serious] Last chance. One point. Leicester. Five thousand to one. Premier League champions.", chip: "2016", prop: "trophy", sources: ["https://www.aljazeera.com/sports/2016/5/3/leicester-city-crowned-english-premier-league-champions", "https://www.arabnews.com/node/2598315/amp"] },
    ],
    reveal: { nation: "ENGLAND", oneLine: "FROM THE FACTORY TO THE TITLE", say: "It's Jamie Vardy. [warmly] From the factory floor to the title.", sources: ["https://www.dawn.com/news/1222687/jamie-vardy-from-factory-worker-to-premier-leagues-top-goal-scorer", "https://www.aljazeera.com/sports/2016/5/3/leicester-city-crowned-english-premier-league-champions"] },
    notes: "Release age 15 vs 16 → 'as a teenager'. Curfew 18:30 vs 18:00 → no time. 11 straight = a Premier League record (Sky: broke Van Nistelrooy's 10), so 'nobody had ever done that' is said of the Premier League.",
  },
  {
    slug: "riddle-messi",
    name: "LIONEL MESSI",
    hook: { text: "HE HAD TO INJECT HIMSELF EVERY DAY, JUST TO GROW", say: "[serious] This kid had to inject himself every single day. [whispers] Just to grow.", em: ["INJECT", "EVERY", "GROW"], prop: "syringe", sources: ["http://www.espn.com/espn/eticket/story?page=Lionel-Messi", "https://www.goal.com/en-us/news/messis-childhood-struggle-much-more-than-a-few-injections/108wrau4q90lt1u85e441gaef8"] },
    clues: [
      { text: "AT NINE, HE STOPPED GROWING", say: "Four points. At nine, he stopped growing. Two clubs in his country didn't pay for his treatment.", chip: "AGE 9", prop: "letter", sources: ["http://www.espn.com/espn/eticket/story?page=Lionel-Messi", "https://www.espn.com/espn/print?id=37609629", "https://www.si.com/soccer/2018/03/01/9-players-who-overcame-huge-challenges-reach-top"] },
      { text: "HIS FIRST CONTRACT? A PAPER NAPKIN.", say: "Three points. December two thousand. He's thirteen. A club director signs him... [amused] on a paper napkin.", chip: "14 DEC 2000", prop: "napkin", sources: ["https://www.vpm.org/npr-news/2024-05-18/napkin-securing-lionel-messis-first-contract-fetches-nearly-1-million-at-auction", "https://www.espn.com/espn/print?id=37609629"] },
      { text: "RONALDINHO'S PASS. HISTORY AT 17.", say: "Two points. May twenty oh five. Ronaldinho lofts the pass, and at seventeen, he becomes La Liga's youngest scorer.", chip: "1 MAY 2005", prop: "shirt", sources: ["https://www.fcbarcelona.com/en/football/first-team/news/4256638/20-years-since-leo-messis-first-official-goal", "https://www.beinsports.com/en-us/soccer/la-liga/articles/21-years-since-lionel-messi-s-first-professional-goal-2026-05-01"] },
      { text: "PENALTIES. FRANCE. FINALLY.", say: "[serious] Last chance. One point. December twenty twenty-two. Penalties against France. He finally lifts the World Cup.", chip: "QATAR 2022", prop: "trophy", sources: ["https://www.espn.com/soccer/report/_/gameId/633850", "https://cbsnews.com/amp/newyork/news/argentina-france-2022-world-cup-final"] },
    ],
    reveal: { nation: "ARGENTINA", oneLine: "WORLD CUP WINNER, 2022", say: "It's Lionel Messi. [warmly] The kid who couldn't grow.", sources: ["https://www.espn.com/soccer/report/_/gameId/633850", "https://cbsnews.com/amp/newyork/news/argentina-france-2022-world-cup-final"] },
    notes: "Diagnosis age 9/10/11 disputed → 'stopped growing at nine' only. Newell's refused / River couldn't afford → 'didn't pay'. Treatment cost dropped. 'Youngest scorer' = at the time (said in the present tense of 2005).",
  },
  {
    slug: "riddle-modric",
    name: "LUKA MODRIĆ",
    hook: { text: "FLED A WAR AT 6. THE WORLD'S BEST AT 33.", say: "[serious] At six, he fled a war. [pause] At thirty-three, he was the best player in the world.", em: ["WAR", "BEST", "WORLD"], prop: "suitcase", sources: ["https://www.goal.com/story/goal502018modricen/index.html", "https://thesefootballtimes.co/2017/10/09/the-making-of-luka-modric-from-war-torn-croatia-to-the-worlds-best-midfielder/", "https://www.theweek.in/news/sports/2018/12/04/luka-modric-wins-2018-ballon-d-or-ends-messi-ronaldo-reign.amp.html", `${W}Luka_Modri%C4%87`] },
    clues: [
      { text: "A GOAT HERDER. THEN WAR TOOK HIS GRANDFATHER.", say: "Four points. As a little boy, he herded goats on a mountainside. [softly] Then the war took his grandfather, the man he was named after.", chip: "DECEMBER 1991", prop: "goat", sources: ["https://www.croatiaweek.com/?p=64720", "https://thesefootballtimes.co/2017/10/09/the-making-of-luka-modric-from-war-torn-croatia-to-the-worlds-best-midfielder/", `${W}Luka_Modri%C4%87`] },
      { text: "7 YEARS IN A HOTEL FULL OF REFUGEES", say: "Three points. His family spent seven years in a hotel full of refugees. He learned the game in its car park.", chip: "THE CAR PARK", prop: "key", sources: ["https://www.goal.com/story/goal502018modricen/index.html", "https://thesefootballtimes.co/2017/10/09/the-making-of-luka-modric-from-war-torn-croatia-to-the-worlds-best-midfielder/"] },
      { text: "TOO SMALL, SAID HAJDUK SPLIT", say: "Two points. His boyhood club, Hajduk Split, said he was too small. On loan in Bosnia, he was voted the league's best player.", chip: "LOAN TO BOSNIA", prop: "boot", sources: ["https://www.goal.com/story/goal502018modricen/index.html", "https://www.croatiaweek.com/?p=26738", "https://thesefootballtimes.co/2017/10/09/the-making-of-luka-modric-from-war-torn-croatia-to-the-worlds-best-midfielder/"] },
      { text: "SPURS. REAL MADRID. BALLON D'OR.", say: "[serious] Last chance. One point. Tottenham. Real Madrid. And in twenty eighteen, he ended ten years of Messi and Ronaldo winning the Ballon d'Or.", chip: "2018", prop: "goldenball", sources: ["https://gulfnews.com/amp/sport/football/modric-croatian-war-child-to-worlds-best-footballer-1.1543881600349", "https://scroll.in/field/880801/scroll_in", "https://www.theweek.in/news/sports/2018/12/04/luka-modric-wins-2018-ballon-d-or-ends-messi-ronaldo-reign.amp.html"] },
    ],
    reveal: { nation: "CROATIA", oneLine: "BALLON D'OR 2018", say: "It's Luka Modrić. [warmly] From a refugee hotel to the Ballon d'Or.", sources: ["https://www.theweek.in/news/sports/2018/12/04/luka-modric-wins-2018-ballon-d-or-ends-messi-ronaldo-reign.amp.html", "https://www.goal.com/story/goal502018modricen/index.html"] },
    notes: "Ages computed from DOB 9 Sep 1985: 6 in Dec 1991 (grandfather killed, family fled), 33 at the Ballon d'Or (3 Dec 2018). Grandfather: 18 vs 8 December → 'December 1991'. 'Player of the year' (TFT + Wikipedia) said as 'the league's best player'.",
  },
  {
    slug: "riddle-drogba",
    name: "DIDIER DROGBA",
    hook: { text: "HE NEARLY BECAME AN ACCOUNTANT", say: "[intrigued] He nearly became an accountant. [serious] Instead, he begged a country at war to put down its weapons.", em: ["ACCOUNTANT", "WAR", "WEAPONS"], prop: "calculator", sources: ["https://ligue1.com/en/articles/l1_article_2118-happy-birthday-didier-drogba", "https://www.goal.com/en/news/didier-drogba-farewell-to-chelseas-legendary-late-bloomer/1tcay8e1ksdy318peb58ejcc65", "https://www.goal.com/en/lists/we-beg-you-on-our-knees-how-chelsea-legend-didier-drogba-helped-halt-a-civil-war/blt8aba42456980b635", "https://www.sportanddev.org/latest/news/football4good-history-didier-drogba-and-ivorian-civil-war"] },
    clues: [
      { text: "SENT TO FRANCE AT FIVE", say: "Four points. At five, his parents sent him to France, to live with his uncle, a professional footballer.", chip: "AGE 5", prop: "ticket", sources: ["https://www.uefa.com/uefachampionsleague/news/0261-107d82d75d76-8f0e9280f586-1000--how-brilliant-was-chelsea-s-final-master-didier-drogba/", "https://www.sowetan.co.za/sport/2014-05-09-10-things-you-may-not-know-about-didier-drogba/"] },
      { text: "21 BEFORE HE TURNED PRO", say: "Three points. Injuries held him back. He was twenty-one before his professional career even started.", chip: "1999", prop: "contract", sources: ["https://www.uefa.com/uefachampionsleague/news/0261-107d82d75d76-8f0e9280f586-1000--how-brilliant-was-chelsea-s-final-master-didier-drogba/", "https://www.goal.com/en/news/didier-drogba-farewell-to-chelseas-legendary-late-bloomer/1tcay8e1ksdy318peb58ejcc65"] },
      { text: "HE TOOK THE MIC AND BEGGED FOR PEACE", say: "Two points. October twenty oh five. His country has just reached its first World Cup. In the dressing room, he takes the microphone, and begs for peace.", chip: "8 OCT 2005", prop: "mic", sources: ["https://www.goal.com/en/lists/we-beg-you-on-our-knees-how-chelsea-legend-didier-drogba-helped-halt-a-civil-war/blt8aba42456980b635", "https://dandc.eu/en/article/didier-drogba-cote-d%E2%80%99ivoire-civil-war-football", "https://www.sportanddev.org/latest/news/football4good-history-didier-drogba-and-ivorian-civil-war"] },
      { text: "88TH-MINUTE EQUALISER. WINNING PENALTY.", say: "[serious] Last chance. One point. The twenty twelve Champions League final. Bayern. He equalises in the eighty-eighth minute, then scores the winning penalty.", chip: "2012 FINAL", prop: "medal", sources: ["https://www.uefa.com/uefachampionsleague/news/0261-107d82d75d76-8f0e9280f586-1000--how-brilliant-was-chelsea-s-final-master-didier-drogba/", "https://www.goal.com/en/news/didier-drogba-farewell-to-chelseas-legendary-late-bloomer/1tcay8e1ksdy318peb58ejcc65"] },
    ],
    reveal: { nation: "IVORY COAST", oneLine: "CHAMPIONS LEAGUE WINNER, 2012", say: "It's Didier Drogba. [warmly] The accountant who never was.", sources: ["https://ligue1.com/en/articles/l1_article_2118-happy-birthday-didier-drogba", "https://www.uefa.com/uefachampionsleague/news/0261-107d82d75d76-8f0e9280f586-1000--how-brilliant-was-chelsea-s-final-master-didier-drogba/"] },
    notes: "No source says 'alone' → not said. 'Live' TV single-sourced → not said. Ceasefire timing and causation contested → not claimed (the hook says he begged, not that it worked). Venue not sourced → 'Bayern', not 'in Munich'. 'First World Cup': Goal ('for the first time').",
  },
];

// the shared lines, said in every take
export const SHARED = { lock: "[whispers] Lock it in.", closer: "How many points did you get? [playfully] Be honest. Comments." };

const host = (u) => new URL(u).hostname.replace(/^(www|en|inside|amp)\./, "");
const gate = (where, sources) => {
  const hosts = new Set(sources.map(host));
  const nonWiki = [...hosts].filter((h) => !h.endsWith("wikipedia.org"));
  if (hosts.size < 2 || nonWiki.length < 1) throw new Error(`${where}: needs two sources on two distinct hosts (Wikipedia counts once) — got ${[...hosts].join(", ")}`);
};
const scrub = (s) => s.replace(/[^\p{L}\p{N}]/gu, "").toUpperCase();

for (const e of EDITIONS) {
  gate(`${e.slug} hook`, e.hook.sources);
  if (e.hook.text.split(/\s+/).length > 12) throw new Error(`${e.slug}: hook text over 12 words`);
  if (e.clues.length !== 4) throw new Error(`${e.slug}: needs exactly 4 clues`);
  e.clues.forEach((c, i) => {
    gate(`${e.slug} clue ${i + 1}`, c.sources);
    // the name must not leak before the reveal
    const surname = scrub(e.name.split(" ").pop());
    for (const s of [c.text, c.say, c.chip, e.hook.text, e.hook.say]) if (scrub(s).includes(surname)) throw new Error(`${e.slug}: the name leaks before the reveal: "${s}"`);
    if (c.text.split(/\s+/).length > 9) throw new Error(`${e.slug} clue ${i + 1}: headline over 9 words`);
  });
  gate(`${e.slug} reveal`, e.reveal.sources);
}

if (!process.argv.includes("--check")) {
  for (const e of EDITIONS) {
    mkdirSync(path.join(OUT, e.slug), { recursive: true });
    writeFileSync(path.join(OUT, e.slug, "facts.json"), JSON.stringify({ ...e, shared: SHARED }, null, 1) + "\n");
  }
}
console.log(`riddle: ${EDITIONS.length} editions gated (${EDITIONS.map((e) => e.slug).join(", ")})`);
