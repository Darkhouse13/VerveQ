/**
 * Builds convex/lib/drawClubNames.ts: the short name fans use for every club
 * on The Draw's cards ("Chelsea", not "chelsea-f-c" or "CHE").
 *   node scripts/build-draw-club-names.mjs
 */
import fs from "node:fs";

const raw = JSON.parse(fs.readFileSync("convex/data/drawCardsReal.candidates.v5.json", "utf8"));
const cards = Array.isArray(raw) ? raw : (raw.cards ?? Object.values(raw)[0]);
const BY_HAND = {
  "1-fsv-mainz-05": "Mainz", "1-kaiserslautern": "Kaiserslautern", "1-koln": "Köln", "1-nurnberg": "Nürnberg",
  "a-s-nancy-lorraine": "Nancy", "aek-athens-f-c": "AEK Athens", "az-alkmaar": "AZ", qatar: "Qatar SC", america: "Club América", "al-ahli-2": "Al Ahli (Doha)", "al-sadd-sports": "Al Sadd",
  "athletico-paranaense": "Athletico Paranaense", athletic: "Athletic Bilbao", "atletico-independiente": "Independiente",
  "atletico-osasuna": "Osasuna", "atletico-penarol": "Peñarol", "atletico-river-plate": "River Plate", "atletico-river-plate-2": "River Plate (Uruguay)",
  "atletico-rosario-central": "Rosario Central", "atletico-sarmiento": "Sarmiento", "atletico-banfield": "Banfield",
  "atletico-talleres-remedios-escalada": "Talleres de Escalada", "atletico-velez-sarsfield": "Vélez Sarsfield",
  "audax-sao-paulo-esporte-clube": "Audax São Paulo", "bayer-04-leverkusen": "Bayer Leverkusen", "besiktas-j-k": "Beşiktaş",
  "borussia-monchengladbach": "Mönchengladbach", "botafogo-f-r": "Botafogo", "botafogo-futebol-clube": "Botafogo SP", "br-ndby-if": "Brøndby",
  "brighton-hove-albion-f-c": "Brighton", "brugge-k-v": "Club Brugge", "c-d-guadalajara": "Guadalajara", "clube-atletico-mineiro": "Atlético Mineiro",
  "clube-regatas-do-flamengo": "Flamengo", "cr-vasco-da-gama": "Vasco da Gama", "dalian-professional-f-c": "Dalian Pro", "delfino-pescara-1936": "Pescara",
  "deportivo-a-coruna": "Deportivo La Coruña", "emirates": "Emirates Club", "f-c-pacos-ferreira": "Paços de Ferreira", fcsb: "Steaua Bucharest",
  "fenerbahce-istanbul": "Fenerbahçe", "feyenoord-rotterdam": "Feyenoord", "figueirense-futebol-clube": "Figueirense", "fk-crvena-zvezda": "Red Star Belgrade",
  "fk-austria-wien": "Austria Wien", "fk-trencin": "Trenčín", "girondins-bordeaux": "Bordeaux", "gremio-fbpa": "Grêmio", "grasshopper-zurich": "Grasshoppers",
  "grenoble-foot-38": "Grenoble", "hamburger-sv": "Hamburg", "hertha-bsc": "Hertha Berlin", "hokkaido-consadole-sapporo": "Consadole Sapporo", "inter-milan": "Inter",
  "lille-osc": "Lille", "manchester-city-f-c": "Manchester City", "milton-keynes-dons-f-c": "MK Dons", "mogi-mirim-esporte-clube": "Mogi Mirim", "monaco": "Monaco",
  "montevideo-wanderers": "Montevideo Wanderers", "montpellier-herault-sport": "Montpellier", "montreal": "Montréal", mypa: "MyPa", "new-york-city": "New York City", "ogc-nice": "Nice",
  "olaria-atletico-clube": "Olaria", "olympique-lyonnais": "Lyon", "olympique-marseille": "Marseille", "paris-saint-germain": "Paris Saint-Germain",
  "pfc-cska-moscow": "CSKA Moscow", "pfc-cska-sofia": "CSKA Sofia", "r-s-c-anderlecht": "Anderlecht", racing: "Racing Club", "racing-santander": "Racing Santander",
  "rcd-espanyol-barcelona": "Espanyol", "real-betis-balompie": "Real Betis", "real-madrid": "Real Madrid", "red-bull-salzburg": "Red Bull Salzburg", "rts-widzew-odz": "Widzew Łódź",
  "s-c-corinthians-paulista": "Corinthians", "s-c-internacional": "Internacional", "sint-truidense-v-v": "Sint-Truiden", "sochaux-montbeliard": "Sochaux", "social-y-deportivo-colo-colo": "Colo-Colo",
  "sporting-toulon-var": "Toulon", "sportul-studentesc-bucuresti": "Sportul Studențesc", "stade-malherbe-caen": "Caen", "stade-reims": "Reims", "stade-rennais-f-c": "Rennes", "sv-werder-bremen": "Werder Bremen",
  "tottenham-hotspur-f-c": "Tottenham", "treviso-f-b-c-1993": "Treviso", "tsg-1899-hoffenheim": "Hoffenheim", "tsv-1861-nordlingen": "Nördlingen", "uniao-sao-joao-e-c": "União São João",
  "us-marocaine-casablanca": "US Marocaine", "vancouver-whitecaps": "Vancouver Whitecaps", "vfb-stuttgart": "Stuttgart", "vitoria-s-c": "Vitória Guimarães", "e-c-vitoria": "Vitória (Bahia)",
  "west-ham-united-f-c": "West Ham", "wolverhampton-wanderers-f-c": "Wolves", "yokohama-f-marinos": "Yokohama F. Marinos", yokohama: "Yokohama FC", "zenit-saint-petersburg": "Zenit",
  "sheffield-united-f-c": "Sheffield United", "newcastle-united-f-c": "Newcastle", "manchester-united-f-c": "Manchester United", "leicester-city-f-c": "Leicester", "norwich-city-f-c": "Norwich",
  "blackburn-rovers-f-c": "Blackburn", "bolton-wanderers-f-c": "Bolton", "preston-north-end-f-c": "Preston", "sporting-cp": "Sporting CP", "sporting-gijon": "Sporting Gijón", "standard-liege": "Standard Liège",
  tokyo: "FC Tokyo", "tokyo-verdy": "Tokyo Verdy", "ryukyu-okinawa": "FC Ryukyu", toronto: "Toronto FC", "de": "",
};
const AFFIX = /^(?:\d\. ?)?(?:FC|FK|AC|A\.C\.|AS|SC|S\.C\.|SS|SSC|ACF|AFC|AJ|AZ(?= Alkmaar$)|CD|C\.D\.|C\.A\.|CF|F\.C\.|GNK|K\.R\.C\.|K\.S\.K\.|NK|OFK(?!)|R\.C\.|RCD|RC|S\.L\.|SK|SKN|U\.C\.|U\.D\.|US|VfL|Club|Calcio)\s+/;
const TAIL = /\s+(?:F\.C\.|A\.F\.C\.|FC|SC|SCO|AC|CF|BC|CFC|SFC|BK|FK|IF|GF|J\.K\.|S\.K\.|E\.C\.|Calcio|Calcio 1913|F\.C\. 1909|1907|1911|1915|Boldklub)$/;
const names = {};
for (const c of cards)
  for (const { tag, fullName } of c.clubs) {
    let n = fullName.replace(/\s*\(.*\)$/, "");
    for (let i = 0; i < 2; i++) n = n.replace(TAIL, "").replace(AFFIX, "");
    names[tag] = BY_HAND[tag] || n;
  }
const seen = new Map();
for (const [tag, n] of Object.entries(names)) {
  if (seen.has(n)) throw new Error(`${tag} and ${seen.get(n)} are both called ${n}`);
  seen.set(n, tag);
}
const body = Object.entries(names).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`).join("\n");
fs.writeFileSync("convex/lib/drawClubNames.ts", `/** Made by scripts/build-draw-club-names.mjs. The short name of every club on The Draw's cards. */\nexport const DRAW_CLUB_NAMES: Readonly<Record<string, string>> = {\n${body}\n};\n`);
console.log(Object.entries(names).map(([, v]) => v).sort().join(" | "));
