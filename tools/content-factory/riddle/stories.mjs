// WHO AM I? v3 — football STORIES (owner 2026-10-11: v2 rejected as childish/AI; "rebuild them in a more polished
// way… only voice over on fal.ai, no music"). One narrative thread per player, written the way Terralore's approved
// Chris reels are written: a hook that opens a question, "Okay. Rewind.", cause and effect, the low point, the
// payoff, and his name as the last words. Researched 2026-10-11 (deep dossiers, every claim on ≥2 hosts; where sources
// disagreed the number was dropped — see `notes`).
//
// A story is a list of segments. `say` is the script (phrases split by " | " become the captions; [tags] steer the
// voice and are never captioned). `scene` is what the picture does when the segment's first word is spoken:
//   at: { city, lat, lon, label?, alt? }     the camera flies there (great-circle arc drawn behind it)
//   card: { kind: "line"|"stat"|"score"|"date", … }   the type layer
//
//   node riddle/stories.mjs            # gate → src/riddle/stories/<slug>.json
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(dir, "..", "src", "riddle", "stories");
const W = "https://en.wikipedia.org/wiki/";

const C = {
  sheffield: { city: "SHEFFIELD", lat: 53.4115, lon: -1.5006 },
  stocksbridge: { city: "STOCKSBRIDGE", lat: 53.4785, lon: -1.5935 },
  halifax: { city: "HALIFAX", lat: 53.7135, lon: -1.8545 },
  fleetwood: { city: "FLEETWOOD", lat: 53.9167, lon: -3.0247 },
  leicester: { city: "LEICESTER", lat: 52.6204, lon: -1.1422 },
  melton: { city: "MELTON MOWBRAY", lat: 52.765, lon: -0.886 },
  rosario: { city: "ROSARIO", lat: -32.9468, lon: -60.6393 },
  barcelona: { city: "BARCELONA", lat: 41.3874, lon: 2.1686 },
  rio: { city: "RIO DE JANEIRO", lat: -22.9122, lon: -43.2302 },
  newjersey: { city: "NEW JERSEY", lat: 40.8135, lon: -74.0745 },
  lusail: { city: "LUSAIL", lat: 25.4207, lon: 51.4904 },
  obrovac: { city: "OBROVAC", lat: 44.2, lon: 15.68 },
  zadar: { city: "ZADAR", lat: 44.1194, lon: 15.2314 },
  split: { city: "SPLIT", lat: 43.5081, lon: 16.4402 },
  mostar: { city: "MOSTAR", lat: 43.3438, lon: 17.8078 },
  london: { city: "LONDON", lat: 51.6033, lon: -0.0657 },
  madrid: { city: "MADRID", lat: 40.4531, lon: -3.6883 },
  moscow: { city: "MOSCOW", lat: 55.7158, lon: 37.5537 },
  paris: { city: "PARIS", lat: 48.8661, lon: 2.3125 },
  abidjan: { city: "ABIDJAN", lat: 5.36, lon: -4.0083 },
  lemans: { city: "LE MANS", lat: 48.0061, lon: 0.1996 },
  stamford: { city: "LONDON", lat: 51.4816, lon: -0.191 },
  omdurman: { city: "OMDURMAN", lat: 15.6445, lon: 32.4777 },
  munich: { city: "MUNICH", lat: 48.2188, lon: 11.6247 },
};

export const STORIES = [
  {
    slug: "riddle-vardy",
    name: "JAMIE VARDY",
    hookText: "A 5,000-to-1 team won the Premier League. They found out in one man's kitchen.",
    segments: [
      { say: "[curious] In twenty sixteen, | a team priced at five thousand to one | won the Premier League. | And they found out | in one man's kitchen.", scene: { at: { ...C.leicester, label: "ENGLAND", alt: 0.9 } }, sources: ["https://www.espn.com/soccer/story/_/id/46148229/leicester-city-premier-league-triumph-10-years-later", "https://www.skysports.com/football/news/11661/10267226/chelsea-x-x-tottenham", "https://s.thepeninsula.qa/article/03/05/2016/Leicester-celebrate-title-with-Vardy-party"] },
      { say: "Okay. | Rewind.", scene: { rewind: true } },
      { say: "He's a teenager in Sheffield | when his boyhood club | lets him go. | Too small.", scene: { at: { ...C.sheffield, label: "THE RELEASE", alt: 0.05 }, card: { kind: "line", text: "Too small." } }, sources: ["https://www.dawn.com/news/1222687/jamie-vardy-from-factory-worker-to-premier-leagues-top-goal-scorer", "https://www.premierleague.com/en/news/1373828", "https://www.espn.com/soccer/story/_/id/37432686/jamie-vardy-effort-leads-english-football-glory"] },
      { say: "So he takes a job in a factory, | making medical splints, | and plays non-league at the weekend.", scene: { at: { ...C.stocksbridge, label: "STOCKSBRIDGE PARK STEELS", alt: 0.04 }, card: { kind: "line", text: "Factory weekdays. Non-league weekends." } }, sources: ["https://www.dawn.com/news/1222687/jamie-vardy-from-factory-worker-to-premier-leagues-top-goal-scorer", `${W}Jamie_Vardy`, "https://www.espn.com/soccer/story/_/id/37432686/jamie-vardy-effort-leads-english-football-glory"] },
      { say: "Then a conviction | puts an electronic tag on his ankle. | For six months | he has an evening curfew, | so he's subbed off mid-match | and rushed home.", scene: { card: { kind: "stat", value: "6", unit: "MONTHS", text: "WITH A TAG ON HIS ANKLE" } }, sources: ["https://www.espn.com/soccer/story/_/id/37432686/jamie-vardy-effort-leads-english-football-glory", `${W}Jamie_Vardy`, "https://thepeninsulaqatar.com/article/03/05/2016/Rough-cut-Vardy-embodies-Leicester-s-rise"] },
      { say: "Halifax. | Then Fleetwood: | thirty-one goals | in one season.", scene: { at: { ...C.fleetwood, label: "FLEETWOOD TOWN", alt: 0.05 }, card: { kind: "stat", value: "31", unit: "GOALS", text: "ONE SEASON" } }, sources: ["https://www.espn.com/soccer/story/_/id/37432686/jamie-vardy-effort-leads-english-football-glory", `${W}Jamie_Vardy`, "https://uefa.com/uefachampionsleague/news/0253-0d816f9afcee-549adcca5392-1000--the-rise-of-leicester-and-england-s-jamie-vardy"] },
      { say: "Twenty twelve. | Leicester pay a million pounds for him. | A non-league record.", scene: { at: { ...C.leicester, label: "LEICESTER CITY", alt: 0.05 }, card: { kind: "stat", value: "£1M", unit: "", text: "A NON-LEAGUE RECORD" } }, sources: ["https://www.espn.com/soccer/story/_/id/37432686/jamie-vardy-effort-leads-english-football-glory", "https://www.lcfc.com/media-article/Leicester-City-In-100-Players:-Jamie-Vardy", "https://www.dawn.com/news/1222687/jamie-vardy-from-factory-worker-to-premier-leagues-top-goal-scorer"] },
      { say: "[serious] And it goes wrong. | Four league goals | all season. | He thinks about quitting.", scene: { card: { kind: "stat", value: "4", unit: "GOALS", text: "HIS FIRST SEASON" } }, sources: ["https://www.lcfc.com/media-article/'It's-Eleven-It's-Heaven!'-Vardy's-Leicester-City-Story", "https://uefa.com/uefachampionsleague/news/0253-0d816f9afcee-549adcca5392-1000--the-rise-of-leicester-and-england-s-jamie-vardy", "https://nbcsports.com/soccer/news/vardy-almost-quit-leicester-to-become-ibiza-club-rep"] },
      { say: "His coaches sit him down. | He stays. | Next season, | Leicester go up.", scene: { card: { kind: "line", text: "He stays." } }, sources: ["https://nbcsports.com/soccer/news/vardy-almost-quit-leicester-to-become-ibiza-club-rep", "https://www.offtheball.com/soccer/craig-shakespeare-on-persuading-vardy-not-to-take-ibiza-party-rep-job-250130", `${W}Jamie_Vardy`] },
      { say: "November twenty fifteen: | he scores in eleven Premier League games in a row. | A record.", scene: { card: { kind: "score", home: "LEICESTER", away: "MAN UTD", hs: "1", as: "1", minute: "24'", note: "11 GAMES IN A ROW" } }, sources: ["https://www.skysports.com/football/news/11661/10083260/leicester-city-1-1-manchester-united-jamie-vardy-scores-in-record-11th-consecutive-premier-league-game", "https://uefa.com/uefachampionsleague/news/0253-0d816f9afcee-549adcca5392-1000--the-rise-of-leicester-and-england-s-jamie-vardy"] },
      { say: "[warmly] And on the second of May, twenty sixteen, | the squad crams into his kitchen | to watch Chelsea draw with Spurs. | Leicester | are champions.", scene: { at: { ...C.melton, label: "2 MAY 2016", alt: 0.035 }, card: { kind: "score", home: "CHELSEA", away: "SPURS", hs: "2", as: "2", minute: "FT", note: "LEICESTER ARE CHAMPIONS" } }, sources: ["https://www.skysports.com/football/news/11661/10267226/chelsea-x-x-tottenham", "https://s.thepeninsula.qa/article/03/05/2016/Leicester-celebrate-title-with-Vardy-party", "https://www.espn.com/soccer/story/_/id/46148229/leicester-city-premier-league-triumph-10-years-later"] },
      { say: "The kitchen? | [softly] Jamie Vardy's.", scene: { reveal: true, at: { ...C.leicester, alt: 0.6 } } },
    ],
    notes: "Release age 15/16 → 'a teenager'. Wage, curfew time, Halifax fee/goals all disagree → unused. 'Too small' = AFP + Vardy on premierleague.com ('I wasn't the biggest lad'). 16 goals in 2013-14 only on lcfc.com → 'Leicester go up'. Quitting destination (Ibiza vs Fleetwood) → 'thinks about quitting'.",
  },
  {
    slug: "riddle-messi",
    name: "LIONEL MESSI",
    hookText: "He told his country: “For me, the national team is over.” Six years later, he lifted the World Cup.",
    segments: [
      { say: "[curious] He told his country: | “For me, | the national team is over.” | Six years later, | he lifted the World Cup.", scene: { at: { ...C.newjersey, label: "26 JUNE 2016", alt: 1.1 } }, sources: ["https://www.wgbh.org/news/2016-06-27/soccer-shocker-lionel-messi-says-hes-retiring-from-argentinas-national-team", "https://thisdaylive.com/index.php/2016/06/28/messi-retires-from-argentina-after-another-cup-miss", "https://www.espn.com/soccer/report/_/gameId/633850"] },
      { say: "Okay. | Rewind.", scene: { rewind: true } },
      { say: "Rosario, Argentina. | At ten, | he's diagnosed | with a growth hormone deficiency. | Neither Newell's | nor River Plate | will pay for the treatment.", scene: { at: { ...C.rosario, label: "ARGENTINA", alt: 0.12 }, card: { kind: "line", text: "Too small to grow." } }, sources: ["https://www.beinsports.com/en-mena/football/la-liga/articles/lionel-messi-barcelona-beginnings", "https://www.si.com/soccer/2012/02/06/barca-extract", "https://cphpost.dk/?p=7597"] },
      { say: "December two thousand. | Barcelona. | Over lunch at a tennis club, | a director writes a promise to sign him | on a paper napkin. | He's thirteen.", scene: { at: { ...C.barcelona, label: "14 DECEMBER 2000", alt: 0.08 }, card: { kind: "line", text: "Signed on a napkin. Aged 13." } }, sources: ["https://krdo.com/news/2024/05/18/paper-napkin-contract-to-seal-lionel-messi-move-to-fc-barcelona-heads-to-auction-with-a-380000-starting-bid/", "https://www.si.com/soccer/2012/02/06/barca-extract"] },
      { say: "In Barcelona, | he becomes a superstar. | But with Argentina, | he keeps losing.", scene: { card: { kind: "line", text: "But with Argentina…" } }, sources: ["https://www.boston.com/sports/soccer/2016/06/27/messi-retiring-argentina-copa-miss", "https://www.wgbh.org/news/2016-06-27/soccer-shocker-lionel-messi-says-hes-retiring-from-argentinas-national-team"] },
      { say: "Twenty fourteen. | The World Cup final, | at the Maracanã. | Germany score | in the hundred and thirteenth minute.", scene: { at: { ...C.rio, label: "THE MARACANÃ", alt: 0.1 }, card: { kind: "score", home: "GERMANY", away: "ARGENTINA", hs: "1", as: "0", minute: "113'", note: "WORLD CUP FINAL 2014" } }, sources: ["https://voanews.com/a/germany-beats-argentina-to-win-world-cup/1958282.html", "https://www.philstar.com/sports/2014/07/14/1346108/germany-wins-terrifically-entertaining-world-cup/amp/"] },
      { say: "[serious] Twenty sixteen. | Another final. | A shootout. | His penalty | goes over the bar. | That night, | he quits.", scene: { at: { ...C.newjersey, label: "COPA AMÉRICA FINAL", alt: 0.1 }, card: { kind: "line", text: "“For me, the national team is over.”" } }, sources: ["https://www.boston.com/sports/soccer/2016/06/27/messi-retiring-argentina-copa-miss", "https://www.wgbh.org/news/2016-06-27/soccer-shocker-lionel-messi-says-hes-retiring-from-argentinas-national-team", "https://thisdaylive.com/index.php/2016/06/28/messi-retires-from-argentina-after-another-cup-miss"] },
      { say: "[softly] Seven weeks later, | he comes back.", scene: { card: { kind: "stat", value: "7", unit: "WEEKS", text: "AND HE COMES BACK" } }, sources: ["https://www.aljazeera.com/sports/2016/8/12/lionel-messi-reverses-decision-to-quit-argentina-team", "https://www.si.com/soccer/2016/08/12/argentina-soccer-lionel-messi-joins-national-team"] },
      { say: "Twenty twenty-one. | The Maracanã again. | Argentina beat Brazil, | and he's on his knees. | His first trophy | with the senior team.", scene: { at: { ...C.rio, label: "THE MARACANÃ, AGAIN", alt: 0.1 }, card: { kind: "score", home: "BRAZIL", away: "ARGENTINA", hs: "0", as: "1", minute: "FT", note: "COPA AMÉRICA FINAL 2021" } }, sources: ["https://www.cbssports.com/soccer/news/argentina-vs-brazil-copa-america-final-2021-score-messi-wins-first-title-di-maria-nets-winner/live", "https://gulfnews.com/sport/football/lionel-messis-argentina-beat-brazil-to-win-copa-america-1.1625971252596"] },
      { say: "[warmly] And in Lusail, | in the World Cup final, | he scores twice, | takes Argentina's first penalty in the shootout, | and scores that too.", scene: { at: { ...C.lusail, label: "18 DECEMBER 2022", alt: 0.1 }, card: { kind: "score", home: "ARGENTINA", away: "FRANCE", hs: "3", as: "3", minute: "4–2 PENS", note: "WORLD CUP FINAL 2022" } }, sources: ["https://www.espn.com/soccer/report/_/gameId/633850", "https://www.si.com/soccer/2022/12/18/france-argentina-world-cup-final-video-highlights-recap-messi-mbappe", "https://www.cbssports.com/soccer/news/argentina-win-2022-world-cup-and-lionel-messi-gets-the-legacy-defining-dream-ending-he-deserves/"] },
      { say: "The boy who couldn't grow. | Lionel Messi.", scene: { reveal: true, at: { ...C.lusail, alt: 1.4 } } },
    ],
    notes: "Treatment cost ($900/$1,000/pesos) → unused. Newell's pledged then pulled out; River couldn't pay → 'neither… will pay'. Napkin = a promise, not a contract. 2016 quote wording per GBH/ThisDay. 'First trophy with the senior team' (he won 2008 Olympic gold).",
  },
  {
    slug: "riddle-modric",
    name: "LUKA MODRIĆ",
    hookText: "Spanish readers voted him the worst signing of the season. Six years later, he won the Ballon d'Or.",
    segments: [
      { say: "[curious] Readers of a Spanish sports paper | voted him the worst signing of the season. | Six years later, | he won the Ballon d'Or.", scene: { at: { ...C.madrid, label: "MADRID, 2012", alt: 0.9 } }, sources: ["https://www.planetfootball.com/nostalgia/luka-modric-real-madrid-la-liga-worst-signing-2012-marca-alex-song-mourinho", "https://www.goal.com/de/meldungen/real-madrid-luka-modric-ftr-schlechtester-neuzugang-primera/bltba344e42bb4c2b84", "https://www.onmanorama.com/sports/football/2018/12/04/modric-wins-2018-ballon-dor-breaks-messi-ronaldo.html"] },
      { say: "Okay. | Rewind.", scene: { rewind: true } },
      { say: "December nineteen ninety-one. | The hills near Obrovac, Croatia. | The war reaches his family. | His grandfather, | the man he was named after, | is killed. | He's six.", scene: { at: { ...C.obrovac, label: "CROATIA, 1991", alt: 0.05 }, card: { kind: "line", text: "He's six." } }, sources: ["https://www.goal.com/story/goal502018modricen/index.html", "https://thesefootballtimes.co/2017/10/09/the-making-of-luka-modric-from-war-torn-croatia-to-the-worlds-best-midfielder/", "https://www.espn.com/soccer/story/_/id/37339454/modric-basic-beginning"] },
      { say: "The family become refugees. | For seven years | they live in a hotel in Zadar, | and its car park | becomes his pitch.", scene: { at: { ...C.zadar, label: "HOTEL KOLOVARE", alt: 0.035 }, card: { kind: "stat", value: "7", unit: "YEARS", text: "IN A REFUGEE HOTEL" } }, sources: ["https://www.goal.com/story/goal502018modricen/index.html", "https://thesefootballtimes.co/2017/10/09/the-making-of-luka-modric-from-war-torn-croatia-to-the-worlds-best-midfielder/", "https://www.espn.com/soccer/story/_/id/37339454/modric-basic-beginning"] },
      { say: "The club he supports, | Hajduk Split, | says he's too small.", scene: { at: { ...C.split, label: "HAJDUK SPLIT", alt: 0.04 }, card: { kind: "line", text: "Too small." } }, sources: ["https://www.goal.com/story/goal502018modricen/index.html", "https://www.espn.com/soccer/story/_/id/37339454/modric-basic-beginning", "https://thesefootballtimes.co/2017/10/09/the-making-of-luka-modric-from-war-torn-croatia-to-the-worlds-best-midfielder/"] },
      { say: "So at eighteen, | he's loaned to a brutal league in Bosnia, | where an opponent's studs | go straight through his shin guard. | He's voted the league's player of the year.", scene: { at: { ...C.mostar, label: "ZRINJSKI MOSTAR", alt: 0.04 }, card: { kind: "line", text: "Player of the year. At 18." } }, sources: ["https://thesefootballtimes.co/2017/10/09/the-making-of-luka-modric-from-war-torn-croatia-to-the-worlds-best-midfielder/", "https://www.goal.com/story/goal502018modricen/index.html", "https://www.index.hr/sport/clanak/modric-u-trebinju-su-stradali-moji-najdrazi-stitnici-s-likom-ronalda/2130874.aspx", "https://www.kurir.rs/sport/fudbal/3357097/luku-modrica-smo-tukli-cime-smo-stigli-hrvatski-fudbaler-zauvek-ce-pamtiti-kosmar-u-republici-srpskoj-umalo-je-ostao-bez-noge-u-trebinju"] },
      { say: "Tottenham. | Then, in twenty twelve, | Real Madrid. | And by Christmas, | Marca's readers | vote him the worst signing of the season.", scene: { at: { ...C.madrid, label: "REAL MADRID", alt: 0.08 }, card: { kind: "stat", value: "32.2%", unit: "", text: "VOTED HIM THE WORST SIGNING" } }, sources: ["https://www.planetfootball.com/nostalgia/luka-modric-real-madrid-la-liga-worst-signing-2012-marca-alex-song-mourinho", "https://thesefootballtimes.co/2017/10/09/the-making-of-luka-modric-from-war-torn-croatia-to-the-worlds-best-midfielder/", "https://www.goal.com/de/meldungen/real-madrid-luka-modric-ftr-schlechtester-neuzugang-primera/bltba344e42bb4c2b84"] },
      { say: "[serious] Twenty eighteen. | He takes Croatia to a World Cup final. | They lose to France, | but he's named the best player of the tournament.", scene: { at: { ...C.moscow, label: "WORLD CUP FINAL", alt: 0.12 }, card: { kind: "score", home: "FRANCE", away: "CROATIA", hs: "4", as: "2", minute: "FT", note: "GOLDEN BALL: HIM" } }, sources: ["https://www.cbssports.com/soccer/world-cup/news/2018-world-cup-awards-modric-wins-golden-ball-mbappe-named-best-young-player-golden-glove-to-courtois", "https://www.thedailystar.net/fifa-world-cup-2018/modric-wins-golden-ball-best-player-the-2018-world-cup-1606165"] },
      { say: "[warmly] And that December, in Paris, | he wins the Ballon d'Or. | The first player | other than Messi or Ronaldo | in ten years.", scene: { at: { ...C.paris, label: "BALLON D'OR 2018", alt: 0.06 }, card: { kind: "line", text: "Not Messi. Not Ronaldo." } }, sources: ["https://www.onmanorama.com/sports/football/2018/12/04/modric-wins-2018-ballon-dor-breaks-messi-ronaldo.html", "https://www.freemalaysiatoday.com/category/sports/2018/12/04/modric-wins-2018-ballon-dor-breaks-messi-ronaldo-dominance", "https://www.tntsports.co.uk/football-news-luka-modric-wins-ballon-dor-to-end-lionel-messi-and-cristiano-ronaldo-dominance_sto7037792/story.shtml"] },
      { say: "The worst signing of the season. | Luka Modrić.", scene: { reveal: true, at: { ...C.zadar, alt: 0.7 } } },
    ],
    notes: "Grandfather: 18 vs 8 December → 'December 1991'; never 'witnessed'. Hajduk age (12 vs early teens) → no age. Zrinjski stats disagree → unused. Fee undisclosed → unused. Poll = 32.2% (TFT, Goal.de). 'Takes Croatia to a final' (captaincy not double-sourced).",
  },
  {
    slug: "riddle-drogba",
    name: "DIDIER DROGBA",
    hookText: "Sent off in one Champions League final. Four years later, he took the last kick of the next one.",
    segments: [
      { say: "[curious] He was sent off | in one Champions League final. | Four years later, | he took the last kick | of the next one.", scene: { at: { ...C.moscow, label: "MOSCOW, 2008", alt: 1.0 } }, sources: ["https://www.espn.com/soccer/story/_/id/45054216/ranking-every-champions-league-europa-league-country-derby-final", "https://www.skysports.com/football/news/3604798/vidic-i-was-protecting-tevez", "https://www.bostonglobe.com/sports/2012/05/19/chelsea-wins-champions-league-penalties/kFvsQiz0Xs9zeJkY5BlWTP/story.html", "https://www.uefa.com/uefachampionsleague/news/0250-0c50fb78a384-1434bbcadbcb-1000--shoot-out-win-ends-chelsea-s-long-wait-for-glory/"] },
      { say: "Okay. | Rewind.", scene: { rewind: true } },
      { say: "Abidjan. | At five, | his parents send him to France, | to live with his uncle, | a professional footballer.", scene: { at: { ...C.abidjan, label: "IVORY COAST", alt: 0.08 }, card: { kind: "line", text: "Five years old. Sent to France." } }, sources: [`${W}Didier_Drogba`, "https://www.socceramerica.com/drogbas-dad-it-wasnt-easy-for-didier/", "https://www.uefa.com/uefachampionsleague/news/0261-107d82d75d76-8f0e9280f586-1000--how-brilliant-was-chelsea-s-final-master-didier-drogba/"] },
      { say: "At twenty, | he moves to Le Mans | to study accountancy. | He's twenty-one | before he turns pro.", scene: { at: { ...C.lemans, label: "LE MANS", alt: 0.05 }, card: { kind: "stat", value: "21", unit: "", text: "HIS FIRST PRO CONTRACT" } }, sources: ["https://www.uefa.com/uefachampionsleague/news/0261-107d82d75d76-8f0e9280f586-1000--how-brilliant-was-chelsea-s-final-master-didier-drogba/", "https://ligue1.com/en/articles/l1_article_2118-happy-birthday-didier-drogba"] },
      { say: "Guingamp. | Marseille. | Then Chelsea | pay twenty-four million pounds for him.", scene: { at: { ...C.stamford, label: "CHELSEA, 2004", alt: 0.05 }, card: { kind: "stat", value: "£24M", unit: "", text: "A CLUB RECORD" } }, sources: ["https://uk.sports.yahoo.com/news/day-2004-chelsea-agree-24m-050000153.html", "https://www.skysports.com/football/news/2305670/drogba-fee-agreed"] },
      { say: "October twenty oh five. | His country, | split by civil war, | reaches its first World Cup. | In the dressing room, | in front of a TV camera, | he begs: | “Please | lay down your weapons.”", scene: { at: { ...C.omdurman, label: "8 OCTOBER 2005", alt: 0.12 }, card: { kind: "line", text: "“Please lay down your weapons.”" } }, sources: ["https://www.myjoyonline.com/how-didier-drogba-helped-halt-a-civil-war/", "https://www.sportanddev.org/latest/news/football4good-history-didier-drogba-and-ivorian-civil-war", "https://africasacountry.com/2024/02/back-in-bouake"] },
      { say: "[serious] Moscow, twenty oh eight. | The Champions League final. | Late in extra time, | he slaps Vidić | and he's sent off. | Without him, | Chelsea lose on penalties.", scene: { at: { ...C.moscow, label: "LUZHNIKI STADIUM", alt: 0.08 }, card: { kind: "score", home: "MAN UTD", away: "CHELSEA", hs: "1", as: "1", minute: "6–5 PENS", note: "CHAMPIONS LEAGUE FINAL 2008" } }, sources: ["https://www.espn.com/soccer/story/_/id/45054216/ranking-every-champions-league-europa-league-country-derby-final", "https://www.uefa.com/news/0254-0d7bddc3be94-9ad8fc4544d2-1000--epic-brings-out-best-in-english-rivals/", "https://www.skysports.com/football/man-utd-vs-chelsea/103061"] },
      { say: "Munich, twenty twelve. | Bayern, | in their own stadium, | lead with five minutes left. | Then Chelsea win their first corner of the night, | and he heads it in.", scene: { at: { ...C.munich, label: "ALLIANZ ARENA", alt: 0.06 }, card: { kind: "score", home: "BAYERN", away: "CHELSEA", hs: "1", as: "1", minute: "88'", note: "THEIR FIRST CORNER" } }, sources: ["https://www.skysports.com/football/bay-munich-vs-chelsea/259018", "https://www.uefa.com/uefachampionsleague/news/0250-0c50fb78a384-1434bbcadbcb-1000--shoot-out-win-ends-chelsea-s-long-wait-for-glory/", "https://www.bostonglobe.com/sports/2012/05/19/chelsea-wins-champions-league-penalties/kFvsQiz0Xs9zeJkY5BlWTP/story.html"] },
      { say: "In extra time, | he gives away a penalty. | Čech saves it.", scene: { card: { kind: "line", text: "It nearly happens again." } }, sources: ["https://www.uefa.com/uefachampionsleague/news/0250-0c50fb78a384-1434bbcadbcb-1000--shoot-out-win-ends-chelsea-s-long-wait-for-glory/", "https://www.skysports.com/football/bay-munich-vs-chelsea/259018"] },
      { say: "Then the shootout. | Chelsea's fifth kick, | the one they missed in Moscow, | is his. | [softly] He sends Neuer the wrong way.", scene: { card: { kind: "score", home: "BAYERN", away: "CHELSEA", hs: "3", as: "4", minute: "PENS", note: "THE FIFTH KICK" } }, sources: ["https://www.bostonglobe.com/sports/2012/05/19/chelsea-wins-champions-league-penalties/kFvsQiz0Xs9zeJkY5BlWTP/story.html", "https://www.uefa.com/uefachampionsleague/news/0250-0c50fb78a384-1434bbcadbcb-1000--shoot-out-win-ends-chelsea-s-long-wait-for-glory/", "https://en.wikipedia.org/wiki/2012_UEFA_Champions_League_final"] },
      { say: "[warmly] Chelsea are champions of Europe | for the first time. | Didier Drogba.", scene: { reveal: true, at: { ...C.munich, alt: 0.8 } }, sources: ["https://www.uefa.com/uefachampionsleague/news/0250-0c50fb78a384-1434bbcadbcb-1000--shoot-out-win-ends-chelsea-s-long-wait-for-glory/", "https://www.bostonglobe.com/sports/2012/05/19/chelsea-wins-champions-league-penalties/kFvsQiz0Xs9zeJkY5BlWTP/story.html"] },
    ],
    notes: "Never 'stopped the war' (BBC itself says he didn't single-handedly). Red-card minute 116/117 → 'late in extra time'. Marseille fee and goals disagree → unused. Chelsea fee: £24m (Sky, PA). 'Last kick in his last game' AP-only → unused. Terry not named as the 2008 taker of 'his' kick.",
  },
];

const host = (u) => new URL(u).hostname.replace(/^(www|en|inside|amp|s)\./, "");
for (const s of STORIES) {
  s.segments.forEach((seg, i) => {
    if (!seg.sources) return; // connective tissue (Okay. Rewind. / a pure transition) claims nothing
    const hosts = new Set(seg.sources.map(host));
    const nonWiki = [...hosts].filter((h) => !h.endsWith("wikipedia.org"));
    if (hosts.size < 2 || nonWiki.length < 1) throw new Error(`${s.slug} segment ${i}: needs 2 hosts (Wikipedia counts once): ${[...hosts]}`);
  });
  // the name is the last line: it must not be said before it
  const surname = s.name.split(" ").pop().normalize("NFD").replace(/[^A-Z]/gi, "").toUpperCase();
  s.segments.slice(0, -1).forEach((seg, i) => {
    const plain = seg.say.normalize("NFD").replace(/[^A-Za-z ]/g, "").toUpperCase();
    if (plain.split(/\s+/).includes(surname)) throw new Error(`${s.slug} segment ${i}: the name leaks before the end`);
  });
}

if (!process.argv.includes("--check")) {
  mkdirSync(OUT, { recursive: true });
  for (const s of STORIES) writeFileSync(path.join(OUT, `${s.slug}.json`), JSON.stringify(s, null, 1) + "\n");
}
console.log(`stories: ${STORIES.length} gated (${STORIES.map((s) => s.slug).join(", ")})`);
