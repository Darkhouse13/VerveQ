import { mutation, query, type MutationCtx } from "./_generated/server";
import { closeOpenRankedSurvivalRuns } from "./lib/rankedOpenRuns";
import { alreadyAttemptedError } from "./lib/dailyAttemptErrors";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { findBestMatch, type MatchResult } from "./lib/fuzzy";
import {
  assertFullAccountUser,
  assertSessionUser,
} from "./lib/authz";
import { getTodayUTC } from "./lib/daily";
import { recordPlayForStreak } from "./lib/streaks";
import type { Doc, Id } from "./_generated/dataModel";

/// <reference path="./textAssets.d.ts" />
// Survival data loaded inline for Convex (no filesystem access in mutations)
// These are imported at bundle time.
import knownPlayers from "./data/known_players.json";
import alsoPlayers from "./data/survival_also.json";
import tennisData from "./data/survival_initials_map_tennis.json";
import nbaData from "./data/nba_survival_data.json";
import nbaMetadata from "./data/nba_player_metadata.json";
import tennisMetadata from "./data/tennis_player_metadata.json";
// The three big football files (~6.5 MB) are bundled as TEXT and parsed on
// first use. Convex evaluates this module on every call (and dailyChallenge
// imports it); as JSON imports they became a 6.5 MB object literal costing
// ~110 ms per call. A string literal loads in a few ms, and most calls
// never parse the parts they don't use.
import footballInitialsText from "./data/survival_initials_map.json.txt";
import footballSurvivalIndexText from "./data/football_survival_index.json.txt";
import footballMetadataText from "./data/football_player_metadata.json.txt";
import clueFactsText from "./data/clueFacts.json.txt";

let footballInitialsCache: InitialsMap | null = null;
function footballInitialsMap(): InitialsMap {
  footballInitialsCache ??= (
    JSON.parse(footballInitialsText) as { initials_map: InitialsMap }
  ).initials_map;
  return footballInitialsCache;
}
let footballSurvivalIndexCache: unknown = null;
function footballSurvivalIndexData(): unknown {
  footballSurvivalIndexCache ??= JSON.parse(footballSurvivalIndexText);
  return footballSurvivalIndexCache;
}
let footballMetadataCache: Record<string, PlayerMetadata> | null = null;
function footballMetadataMap(): Record<string, PlayerMetadata> {
  footballMetadataCache ??= JSON.parse(footballMetadataText) as Record<
    string,
    PlayerMetadata
  >;
  return footballMetadataCache;
}

/**
 * What the clues say of him: our checked facts first (scripts/build-clue-facts.mjs),
 * then the big file, which knows another Emiliano Martínez. No country, no clue.
 */
let clueFactsCache: Record<string, string[] | undefined> | null = null;
export function footballClue(name: string): PlayerMetadata | undefined {
  clueFactsCache ??= JSON.parse(clueFactsText) as Record<string, string[] | undefined>;
  const ours = clueFactsCache[name];
  if (ours) return { nationality: ours[0], position: ours[1], club: ours[2], era: ours[3] };
  const meta = footballMetadataMap()[name];
  return meta && meta.nationality !== "Unknown" ? meta : undefined;
}

/** A player our other games know (scripts/build-known-players.mjs), most famous first. */
type KnownPlayer = { name: string; fame?: number; nation?: string; club?: string };

/** "Kevin De Bruyne" → "KDB", as the big initials map writes them. */
export function initialsOf(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[Øø]/g, "O")
    .split(/\s+/)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

/**
 * Could someone with these initials be called this? "De Bruyne" and "Kevin" both
 * fit "KDB"; "Eden Hazard" does not fit "TH". Used to send a guess back for
 * free instead of taking a life for a slip.
 */
export function fitsInitials(guess: string, initials: string): boolean {
  const typed = initialsOf(guess.trim()).replace(/[^\p{L}]/gu, "");
  return typed.length > 0 && initials.toUpperCase().includes(typed);
}

let knownCache: { byName: Map<string, KnownPlayer>; byInitials: Map<string, KnownPlayer[]> } | null = null;
function known() {
  if (!knownCache) {
    knownCache = { byName: new Map(), byInitials: new Map() };
    for (const p of knownPlayers as KnownPlayer[]) {
      knownCache.byName.set(p.name, p);
      const key = initialsOf(p.name);
      const list = knownCache.byInitials.get(key);
      if (list) list.push(p);
      else knownCache.byInitials.set(key, [p]);
    }
  }
  return knownCache;
}

const SESSION_TTL_MS = 60 * 60 * 1000; // 1 hour
const FREE_CLOSE_CALLS_PER_ROUND = 1;
const PERFORMANCE_BONUS_CAP = 0.3;

// ── Reveal Ladder economy ──
// Each round is a shrinking pot: answering with no help banks the full pot,
// every help press (clue or letter reveal) cuts it, and it never drops below
// the floor — so a round is always finishable for at least a few points.
const POT_BY_DIFFICULTY: Record<string, number> = {
  Easy: 100,
  Medium: 150,
  Hard: 200,
  Expert: 300,
};
const POT_FLOOR = 10;
/** Each help press costs this fraction of the round's base pot. */
const HELP_STEP_FRACTION = 0.15;
/** Ladder stages 1..CLUE_STAGES are metadata clues; later stages reveal letters. */
const CLUE_STAGES = 2;
const SKIPS_PER_GAME = 3;

type InitialsMap = Record<string, string[]>;

type PlayerMetadata = {
  club: string;
  position: string;
  nationality: string;
  era: string;
};

type NbaMetadata = { team: string; position: string; nationality: string };
type TennisMetadata = { nationality: string; handedness: string; highestRank: string };

const nbaMetadataMap = nbaMetadata as Record<string, NbaMetadata>;
const tennisMetadataMap = tennisMetadata as Record<string, TennisMetadata>;

const VALID_INITIALS_REGEX = /^[a-zA-Z]+$/;
const MIN_MEDIUM_ROUND_FAMOUS_POOL = 5;

// ── Famous players sets per sport ──
const FAMOUS_PLAYERS: Record<string, Set<string>> = {
  football: new Set([
    "Lionel Messi", "Cristiano Ronaldo", "Kylian Mbappé", "David Beckham",
    "Karim Benzema", "Luka Modric", "Robert Lewandowski",
    "Mohamed Salah", "Erling Haaland", "Kevin De Bruyne", "Sergio Ramos",
    "Andrés Iniesta", "Gerard Piqué", "Gianluigi Buffon", "Andrea Pirlo",
    "Zlatan Ibrahimović", "Wayne Rooney", "Frank Lampard", "Steven Gerrard",
    "Didier Drogba", "Samuel Eto'o", "Virgil van Dijk", "Toni Kroos",
    "Gareth Bale", "Antoine Griezmann", "Sadio Mané", "Jude Bellingham",
    "Vinicius Junior", "Pelé", "Diego Maradona", "Johan Cruyff",
    "Ronaldo Nazário", "Ronaldinho", "Zinedine Zidane", "Thierry Henry",
    "Xavi", "Iker Casillas", "Paolo Maldini", "Franz Beckenbauer",
    "Michel Platini", "George Best", "Lev Yashin", "Alfredo Di Stéfano",
    "Ferenc Puskás", "Roberto Baggio", "Romário", "Rivaldo", "Kaká",
    "Luis Figo", "Carles Puyol", "Roberto Carlos", "Cafu", "Philipp Lahm",
    "Manuel Neuer", "Bastian Schweinsteiger", "Thomas Müller", "Neymar",
    "Luis Suárez", "Sergio Agüero", "Eden Hazard", "Harry Kane",
    "Son Heung-min", "N'Golo Kanté", "Paul Pogba", "Raheem Sterling",
    "Bernardo Silva", "Phil Foden", "Bukayo Saka", "Declan Rice",
    "Rodri", "Bruno Fernandes", "Marcus Rashford", "Trent Alexander-Arnold",
    "Alisson Becker", "Ederson", "Thibaut Courtois", "Marc-André ter Stegen",
    "Jan Oblak", "Ruben Dias", "Marquinhos", "Thiago Silva", "Casemiro",
    "Fede Valverde", "Pedri", "Gavi", "Lamine Yamal", "Jamal Musiala",
    "Florian Wirtz", "Victor Osimhen", "Rafael Leão", "Lautaro Martínez",
    "Julian Alvarez", "Enzo Fernández", "Emiliano Martínez", "Alessandro Del Piero",
    "Francesco Totti", "Ryan Giggs", "Paul Scholes", "Roy Keane", "Eric Cantona",
  ]),
  basketball: new Set([
    "Michael Jordan", "Kobe Bryant", "Stephen Curry", "Kevin Durant",
    "Shaquille O'Neal", "Kareem Abdul-Jabbar", "Tim Duncan",
    "Wilt Chamberlain", "Bill Russell", "Dwyane Wade", "Dirk Nowitzki",
    "Giannis Antetokounmpo", "Nikola Jokic", "Luka Doncic",
    "James Harden", "Russell Westbrook", "Chris Paul",
    "Anthony Davis", "Damian Lillard", "Kyrie Irving",
    "Paul George", "Jimmy Butler", "Jayson Tatum",
    "Scottie Pippen", "Charles Barkley", "Karl Malone", "Patrick Ewing",
    "Dennis Rodman", "Vince Carter", "Steve Nash", "LeBron James",
    "Magic Johnson", "Larry Bird", "Hakeem Olajuwon", "Oscar Robertson",
    "Jerry West", "Julius Erving", "Elgin Baylor", "David Robinson",
    "Moses Malone", "Kevin Garnett", "Allen Iverson", "Isiah Thomas",
    "John Stockton", "Kawhi Leonard", "Carmelo Anthony", "Dwight Howard",
    "Tracy McGrady", "Ray Allen", "Paul Pierce", "Jason Kidd",
    "Gary Payton", "Dominique Wilkins", "Clyde Drexler", "Reggie Miller",
    "Chris Bosh", "Pau Gasol", "Tony Parker", "Manu Ginobili", "Yao Ming",
    "Klay Thompson", "Draymond Green", "Devin Booker", "Donovan Mitchell",
    "Joel Embiid", "Ja Morant", "Zion Williamson", "Anthony Edwards",
    "Shai Gilgeous-Alexander", "Tyrese Haliburton", "De'Aaron Fox", "Jalen Brunson",
    "Bam Adebayo", "Jaylen Brown", "Victor Wembanyama", "Trae Young",
    "LaMelo Ball", "DeMar DeRozan", "Bradley Beal", "Karl-Anthony Towns",
    "Rudy Gobert", "Jamal Murray", "Derrick Rose", "Blake Griffin",
    "Kevin Love", "John Wall", "DeMarcus Cousins", "Marc Gasol",
    "Rajon Rondo", "Amar'e Stoudemire", "Shawn Kemp", "Alonzo Mourning",
    "Dikembe Mutombo", "Grant Hill", "Penny Hardaway", "James Worthy",
    "Kevin McHale", "Robert Parish", "Earl Monroe", "Walt Frazier",
  ]),
  tennis: new Set([
    "Roger Federer", "Rafael Nadal", "Novak Djokovic", "Pete Sampras",
    "Andre Agassi", "Boris Becker", "Bjorn Borg", "John McEnroe",
    "Andy Murray", "Stan Wawrinka", "Alexander Zverev", "Daniil Medvedev",
    "Stefanos Tsitsipas", "Carlos Alcaraz", "Jannik Sinner",
    "Juan Martin del Potro", "Serena Williams", "Venus Williams", "Steffi Graf",
    "Martina Navratilova", "Chris Evert", "Margaret Court", "Billie Jean King",
    "Monica Seles", "Maria Sharapova", "Justine Henin", "Kim Clijsters",
    "Martina Hingis", "Lindsay Davenport", "Arantxa Sánchez Vicario", "Evonne Goolagong Cawley",
    "Ivan Lendl", "Jimmy Connors", "Stefan Edberg", "Mats Wilander",
    "Rod Laver", "Roy Emerson", "Ken Rosewall", "Arthur Ashe",
    "Guillermo Vilas", "Ilie Năstase", "Jim Courier", "Lleyton Hewitt",
    "Marat Safin", "Andy Roddick", "Juan Carlos Ferrero", "Carlos Moyá",
    "Gustavo Kuerten", "Yevgeny Kafelnikov", "Patrick Rafter", "Goran Ivanišević",
    "Richard Krajicek", "Michael Chang", "Thomas Muster", "Marin Čilić",
    "Dominic Thiem", "Casper Ruud", "Holger Rune", "Andrey Rublev",
    "Grigor Dimitrov", "Felix Auger-Aliassime", "Taylor Fritz", "Frances Tiafoe",
    "Ben Shelton", "Hubert Hurkacz", "Denis Shapovalov", "Milos Raonic",
    "Kei Nishikori", "Jo-Wilfried Tsonga", "Gaël Monfils", "Richard Gasquet",
    "Gilles Simon", "David Ferrer", "Tomas Berdych", "Tommy Haas",
    "Marcos Baghdatis", "Fernando González", "Nicolás Massú", "David Nalbandian",
    "Iga Świątek", "Aryna Sabalenka", "Elena Rybakina", "Coco Gauff",
    "Jessica Pegula", "Ons Jabeur", "Caroline Wozniacki", "Simona Halep",
    "Angelique Kerber", "Petra Kvitová", "Victoria Azarenka", "Sloane Stephens",
    "Bianca Andreescu", "Emma Raducanu", "Naomi Osaka", "Ashleigh Barty",
    "Li Na", "Sania Mirza", "Gabriela Sabatini", "Mary Pierce", "Amélie Mauresmo",
  ]),
};

function getInitialsMap(sport: string): InitialsMap {
  if (sport === "tennis") {
    return (tennisData as { initials_map: InitialsMap }).initials_map;
  }
  if (sport === "basketball") {
    // NBA data is a flat initials map (no wrapper)
    return nbaData as unknown as InitialsMap;
  }
  return footballInitialsMap();
}

interface DifficultyLevel {
  initialsLen: number;
  label: string;
}

type SportMetadata = PlayerMetadata | NbaMetadata | TennisMetadata;

interface BucketStats {
  initials: string;
  players: string[];
  totalPlayers: number;
  famousPlayers: string[];
  famousCount: number;
  famousRatio: number;
  metadataCoverage: number;
  sizeScore: number;
  playabilityScore: number;
  primaryPlayer: string;
}

interface SurvivalChallenge {
  initials: string;
  round: number;
  difficulty: string;
  validPlayers: string[];
  primaryPlayer: string;
}

type FootballRoundTier = "easy" | "medium" | "hard" | "expert";

interface FootballSurvivalIndexBucket {
  id: string;
  sport: "football";
  initials: string;
  initialsLength: number;
  playerIds: string[];
  playerNames: string[];
  totalPlayers: number;
  playablePlayerIds: string[];
  headlinePlayerIds: string[];
  famousCount: number;
  playableCount: number;
  playableRatio: number;
  topPlayerId: string | null;
  topPlayerName: string | null;
  topPlayabilityScore: number;
  bucketScore: number;
  recommendedTier: FootballRoundTier;
  eligibleEarlyRounds: boolean;
  eligibleMidRounds: boolean;
  eligibleLateRounds: boolean;
}

interface FootballRoundPreferences {
  filters: Array<(bucket: FootballSurvivalIndexBucket) => boolean>;
}

function getMetadataMapForSport(sport: string): Record<string, SportMetadata> {
  if (sport === "football") {
    return footballMetadataMap();
  }
  if (sport === "basketball") {
    return nbaMetadataMap;
  }
  if (sport === "tennis") {
    return tennisMetadataMap;
  }
  return {};
}

function isAlphabeticInitials(initials: string): boolean {
  return VALID_INITIALS_REGEX.test(initials);
}

function pickWeighted<T>(
  items: T[],
  getWeight: (item: T) => number,
): T | null {
  if (!items.length) return null;

  const weightedItems = items.map((item) => ({
    item,
    weight: Math.max(
      1,
      Number.isFinite(getWeight(item)) ? getWeight(item) : 1,
    ),
  }));

  const totalWeight = weightedItems.reduce(
    (sum, entry) => sum + entry.weight,
    0,
  );

  let roll = Math.random() * totalWeight;
  for (const { item, weight } of weightedItems) {
    roll -= weight;
    if (roll <= 0) {
      return item;
    }
  }

  return weightedItems[weightedItems.length - 1]?.item ?? null;
}

/**
 * A displayable player name: every word carries at least two letters, so
 * abbreviated dataset forms like "C. Stuani" or "O. Dembélé" don't qualify.
 * The primary player feeds the mask, the letter reveals, and the clues — an
 * abbreviated form makes all three unreadable.
 */
function isUnabbreviatedName(name: string): boolean {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (
    parts.length > 0 &&
    parts.every((part) => (part.match(/\p{L}/gu) ?? []).length >= 2)
  );
}

/** Clubs the big file writes out in full, as people call them. */
const CLUB_SHORT: Record<string, string> = {
  "Prins Hendrik Ende Desespereert Nimmer Combinatie Zwolle": "PEC Zwolle",
  "Yellow-Red Koninklijke Voetbalclub Mechelen": "KV Mechelen",
  "Cercle Brugge Koninklijke Sportvereniging": "Cercle Brugge",
  "Koninklijke Sint-Truidense Voetbalvereniging": "Sint-Truiden",
  "Rooms Katholieke Combinatie Waalwijk": "RKC Waalwijk",
  "Panthessalonikios Athlitikos Omilos Konstantinoupoliton": "PAOK",
  "Koninklijke Atletiek Associatie Gent": "Gent",
  "Nooit Opgeven Altijd Doorzetten Aangenaam Door Vermaak En Nuttig Door Ontspanning Combinatie Breda": "NAC Breda",
  "Getafe Club de Fútbol S.A.D. Team Dubai": "Getafe",
  "Olympique Gymnaste Club Nice Côte d'Azur": "Nice",
  "Association sportive de Saint-Étienne Loire": "Saint-Étienne",
  "Football Club Internazionale Milano S.p.A.": "Inter Milan",
  "Verein für Bewegungsspiele Stuttgart 1893": "VfB Stuttgart",
  "Koninklijke Beerschot Voetbalclub Antwerpen": "Beerschot",
  "Turn- und Sportgemeinschaft 1899 Hoffenheim Fußball-Spielbetriebs": "Hoffenheim",
  "1. Fußball- und Sportverein Mainz 05": "Mainz 05",
  "Olympiakos Syndesmos Filathlon Peiraios": "Olympiacos",
  "Reial Club Deportiu Espanyol de Barcelona S.A.D.": "Espanyol",
  "Borussia Verein für Leibesübungen 1900 Mönchengladbach": "Borussia Mönchengladbach",
  "Association Football Club Bournemouth": "Bournemouth",
  "Association de la Jeunesse auxerroise": "Auxerre",
  "Association sportive de Monaco Football Club": "Monaco",
  "Verein für Leibesübungen Bochum 1848 Fußballgemeinschaft": "Bochum",
  "Club Brugge Koninklijke Voetbalvereniging": "Club Brugge",
  "Eindhovense Voetbalvereniging Philips Sport Vereniging": "PSV Eindhoven",
  "FC Verbroedering Denderhoutem Denderleeuw Eendracht Hekelgem": "Dender",
  "Kieler Sportvereinigung Holstein von 1900": "Holstein Kiel",
  "Bodrumspor Spor Faaliyetleri Anonim Şirketi": "Bodrumspor",
  "Футбольный клуб \"Локомотив\" Москва": "Lokomotiv Moscow",
  "Athlitiki Enosi Konstantinoupoleos": "AEK Athens",
  "Nijmegen Eendracht Combinatie": "NEC Nijmegen",
  "Omilos Filathlon Irakliou FC": "OFI Crete",
  "Verein für Leibesübungen Wolfsburg": "Wolfsburg",
  "Sportverein Werder Bremen von 1899": "Werder Bremen",
  "Panathinaikos Athlitikos Omilos": "Panathinaikos",
  "Aarhus Gymnastik Forening": "AGF Aarhus",
  "Koninklijke Racing Club Genk": "Genk",
  "Koninklijke Voetbalclub Kortrijk": "Kortrijk",
  "Koninklijke Voetbal Club Westerlo": "Westerlo",
  "Associazione Calcio Milan": "AC Milan",
  "Associazione Sportiva Roma": "Roma",
  "Società Sportiva Calcio Napoli": "Napoli",
  "Società Sportiva Lazio S.p.A.": "Lazio",
  "Associazione Calcio Fiorentina": "Fiorentina",
  "Atalanta Bergamasca Calcio S.p.a.": "Atalanta",
  "Sporting Clube de Portugal": "Sporting CP",
  "Sport Lisboa e Benfica": "Benfica",
  "Stade Rennais Football Club": "Rennes",
  "Lille Olympique Sporting Club": "Lille",
  "Volou Neos Podosferikos Syllogos": "Volos",
};

/**
 * Strip legal boilerplate from dataset club names so clues read like a fan
 * would say them: "Manchester City Football Club" → "Manchester City",
 * "Club Atlético de Madrid S.A.D." → "Atlético de Madrid".
 */
export function cleanClubName(club: string): string {
  if (CLUB_SHORT[club]) return CLUB_SHORT[club];
  const cleaned = club
    .replace(/\s*\(\s*-\s*\d{4}\)$/, "")
    .replace(/\b(Football Club|Fútbol Club|Club de Fútbol)\b/gi, " ")
    .replace(/\bS\.A\.D\.?/gi, " ")
    .replace(/^\s*Club\s+/i, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  return cleaned.length >= 3 ? cleaned : club;
}

function pickDeterministicPrimaryPlayer(players: string[]): string | null {
  const normalizedPlayers = Array.from(
    new Set(
      players.filter(
        (player): player is string =>
          typeof player === "string" && player.trim().length > 0,
      ),
    ),
  ).sort((a, b) => a.localeCompare(b));

  return normalizedPlayers[0] ?? null;
}

function normalizeFootballSurvivalIndexBucket(
  rawBucket: unknown,
): FootballSurvivalIndexBucket | null {
  if (!rawBucket || typeof rawBucket !== "object") {
    return null;
  }

  const bucket = rawBucket as Partial<FootballSurvivalIndexBucket>;
  const initials = typeof bucket.initials === "string" ? bucket.initials.trim() : "";
  const playerNames = Array.from(
    new Set(
      Array.isArray(bucket.playerNames)
        ? bucket.playerNames.filter(
            (playerName): playerName is string =>
              typeof playerName === "string" && playerName.trim().length > 0,
          )
        : [],
    ),
  );

  if (
    bucket.sport !== "football" ||
    !isAlphabeticInitials(initials) ||
    playerNames.length === 0
  ) {
    return null;
  }

  const recommendedTier: FootballRoundTier = ["easy", "medium", "hard", "expert"].includes(
    bucket.recommendedTier ?? "",
  )
    ? (bucket.recommendedTier as FootballRoundTier)
    : "expert";

  const topPlayerName =
    typeof bucket.topPlayerName === "string" &&
    bucket.topPlayerName.trim().length > 0 &&
    playerNames.includes(bucket.topPlayerName)
      ? bucket.topPlayerName
      : null;

  return {
    id:
      typeof bucket.id === "string" && bucket.id.trim().length > 0
        ? bucket.id
        : `surv_bucket_${initials.toLowerCase()}`,
    sport: "football",
    initials,
    initialsLength:
      bucket.initialsLength === 2 || bucket.initialsLength === 3
        ? bucket.initialsLength
        : initials.length,
    playerIds: Array.isArray(bucket.playerIds)
      ? bucket.playerIds.filter(
          (playerId): playerId is string =>
            typeof playerId === "string" && playerId.trim().length > 0,
        )
      : [],
    playerNames,
    totalPlayers:
      typeof bucket.totalPlayers === "number" && bucket.totalPlayers > 0
        ? bucket.totalPlayers
        : playerNames.length,
    playablePlayerIds: Array.isArray(bucket.playablePlayerIds)
      ? bucket.playablePlayerIds.filter(
          (playerId): playerId is string =>
            typeof playerId === "string" && playerId.trim().length > 0,
        )
      : [],
    headlinePlayerIds: Array.isArray(bucket.headlinePlayerIds)
      ? bucket.headlinePlayerIds.filter(
          (playerId): playerId is string =>
            typeof playerId === "string" && playerId.trim().length > 0,
        )
      : [],
    famousCount:
      typeof bucket.famousCount === "number" ? bucket.famousCount : 0,
    playableCount:
      typeof bucket.playableCount === "number" ? bucket.playableCount : 0,
    playableRatio:
      typeof bucket.playableRatio === "number" ? bucket.playableRatio : 0,
    topPlayerId:
      typeof bucket.topPlayerId === "string" && bucket.topPlayerId.trim().length > 0
        ? bucket.topPlayerId
        : null,
    topPlayerName,
    topPlayabilityScore:
      typeof bucket.topPlayabilityScore === "number"
        ? bucket.topPlayabilityScore
        : 0,
    bucketScore:
      typeof bucket.bucketScore === "number" ? bucket.bucketScore : 0,
    recommendedTier,
    eligibleEarlyRounds: bucket.eligibleEarlyRounds === true,
    eligibleMidRounds: bucket.eligibleMidRounds === true,
    eligibleLateRounds: bucket.eligibleLateRounds === true,
  };
}

// Built on first use, not at module load: Convex evaluates this module on
// every call (guesses, help, daily status...), and only challenge generation
// needs the index.
let footballCuratedSurvivalIndex: FootballSurvivalIndexBucket[] | null = null;
function getFootballCuratedSurvivalIndex(): FootballSurvivalIndexBucket[] {
  const raw = footballSurvivalIndexData();
  footballCuratedSurvivalIndex ??= Array.isArray(raw)
    ? raw
        .map(normalizeFootballSurvivalIndexBucket)
        .filter(
          (bucket): bucket is FootballSurvivalIndexBucket => bucket !== null,
        )
    : [];
  return footballCuratedSurvivalIndex;
}

function getDifficulty(round: number): DifficultyLevel {
  if (round <= 3) return { initialsLen: 2, label: "Easy" };
  if (round <= 5) return { initialsLen: 2, label: "Medium" };
  if (round <= 7) return { initialsLen: 2, label: "Hard" };
  return { initialsLen: 3, label: "Expert" };
}

function getBasePot(difficulty: string): number {
  return POT_BY_DIFFICULTY[difficulty] ?? POT_BY_DIFFICULTY.Easy;
}

/**
 * Current value of the round's pot. `potFloored` is the anti-cheat first
 * offense: the pot collapses to the floor for the rest of the round, so a
 * quick lookup elsewhere can only ever earn the minimum.
 */
function getPotValue(
  difficulty: string,
  helpStage: number,
  potFloored: boolean,
): number {
  if (potFloored) return POT_FLOOR;
  const basePot = getBasePot(difficulty);
  const step = Math.round(basePot * HELP_STEP_FRACTION);
  return Math.max(POT_FLOOR, basePot - step * helpStage);
}

/**
 * How many ladder stages serve metadata clues for this round's hint target.
 * Without metadata there are NO clue stages — every help press reveals a
 * letter, because letters are always accurate; filler clues ("first name has
 * 6 letters") are exactly the noise the ladder must not sell.
 */
function getClueStageCount(sport: string, primaryPlayer: string): number {
  if (sport === "football" && !footballClue(primaryPlayer)) {
    const p = known().byName.get(primaryPlayer);
    return p?.nation ? (p.club ? 2 : 1) : 0;
  }
  return sport === "football" || getMetadataMapForSport(sport)[primaryPlayer] ? CLUE_STAGES : 0;
}

/** Letters revealed so far for a given ladder stage (clue stages reveal none). */
function getRevealedLetterCount(helpStage: number, clueStages: number): number {
  return Math.max(0, helpStage - clueStages);
}

const MASK_CHAR = "•";
const LETTER_REGEX = /\p{L}/u;

/**
 * Masked form of the primary player's name, e.g. "K•••• D• B••••••" for
 * "Kevin De Bruyne". Word-initial letters (already implied by the shown
 * initials) and non-letter characters (hyphens, apostrophes) are always
 * visible; `revealedLetters` hidden letters are filled in left to right.
 * Only this masked string ever leaves the server — never the raw name.
 */
function buildMaskedName(
  primaryPlayer: string,
  revealedLetters: number,
): string {
  let remaining = revealedLetters;
  return primaryPlayer
    .trim()
    .split(/\s+/)
    .map((word) =>
      Array.from(word)
        .map((char, index) => {
          if (!LETTER_REGEX.test(char)) return char;
          if (index === 0) return char;
          if (remaining > 0) {
            remaining -= 1;
            return char;
          }
          return MASK_CHAR;
        })
        .join(""),
    )
    .join(" ");
}

/** How many letters of the name start out hidden (mirror of buildMaskedName). */
function countHiddenLetters(primaryPlayer: string): number {
  return primaryPlayer
    .trim()
    .split(/\s+/)
    .reduce(
      (sum, word) =>
        sum +
        Array.from(word).filter(
          (char, index) => LETTER_REGEX.test(char) && index > 0,
        ).length,
      0,
    );
}

function getSizeScore(totalPlayers: number): number {
  if (totalPlayers === 1) return -15;
  if (totalPlayers >= 2 && totalPlayers <= 12) return 15;
  if (totalPlayers >= 13 && totalPlayers <= 25) return 10;
  if (totalPlayers >= 26 && totalPlayers <= 50) return 5;
  if (totalPlayers >= 51 && totalPlayers <= 75) return 0;
  return -10;
}

function getMetadataRichness(metadata: SportMetadata | undefined): number {
  if (!metadata) return 0;
  return Object.values(metadata).filter(
    (value) => typeof value === "string" && value.trim().length > 0,
  ).length;
}

function pickPrimaryPlayer(players: string[], sport: string): string {
  const famousSet = FAMOUS_PLAYERS[sport] ?? new Set<string>();
  const famousPlayer = players.find((player) => famousSet.has(player));
  if (famousPlayer) {
    return famousPlayer;
  }

  // No famous candidate: prefer real, unabbreviated names before ranking.
  const fullNamePool = players.filter(isUnabbreviatedName);
  const pool = fullNamePool.length > 0 ? fullNamePool : players;

  const metadataMap = getMetadataMapForSport(sport);
  const bestMetadataCandidate = pool
    .map((player, index) => ({
      player,
      index,
      richness: getMetadataRichness(metadataMap[player]),
    }))
    .filter((candidate) => candidate.richness > 0)
    .sort(
      (a, b) =>
        b.richness - a.richness ||
        a.player.localeCompare(b.player) ||
        a.index - b.index,
    )[0];

  if (bestMetadataCandidate) {
    return bestMetadataCandidate.player;
  }

  return [...pool].sort((a, b) => a.localeCompare(b))[0] ?? pool[0] ?? "";
}

function computeBucketStats(sport: string): BucketStats[] {
  const map = getInitialsMap(sport);
  const metadataMap = getMetadataMapForSport(sport);
  const famousSet = FAMOUS_PLAYERS[sport] ?? new Set<string>();

  return Object.entries(map)
    .filter(
      ([initials, players]) =>
        isAlphabeticInitials(initials) && players.length > 0,
    )
    .map(([initials, players]) => {
      const rawPlayers = [...players];
      const totalPlayers = rawPlayers.length;
      const famousPlayers = rawPlayers.filter((player) => famousSet.has(player));
      const famousCount = famousPlayers.length;
      const famousRatio = totalPlayers > 0 ? famousCount / totalPlayers : 0;
      const metadataCount = rawPlayers.filter((player) => metadataMap[player]).length;
      const metadataCoverage = totalPlayers > 0 ? metadataCount / totalPlayers : 0;
      const sizeScore = getSizeScore(totalPlayers);
      const playabilityScore =
        famousCount * 100 +
        famousRatio * 40 +
        metadataCoverage * 20 +
        sizeScore;

      return {
        initials,
        players: rawPlayers,
        totalPlayers,
        famousPlayers,
        famousCount,
        famousRatio,
        metadataCoverage,
        sizeScore,
        playabilityScore,
        primaryPlayer: pickPrimaryPlayer(rawPlayers, sport),
      };
    })
    .sort(
      (a, b) =>
        b.playabilityScore - a.playabilityScore ||
        a.initials.localeCompare(b.initials),
    );
}

// Filled per sport on first use (getBucketsForSport), not at module load.
const CURATED_BUCKETS_BY_SPORT: Record<string, BucketStats[]> = {};

function getBucketsForSport(sport: string): BucketStats[] {
  if (!CURATED_BUCKETS_BY_SPORT[sport]) {
    CURATED_BUCKETS_BY_SPORT[sport] = computeBucketStats(sport);
  }

  return CURATED_BUCKETS_BY_SPORT[sport];
}

function getBucketsByLength(
  sport: string,
  initialsLen: number,
  usedInitials: string[],
): BucketStats[] {
  const usedSet = new Set(usedInitials);
  return getBucketsForSport(sport).filter(
    (bucket) =>
      bucket.initials.length === initialsLen && !usedSet.has(bucket.initials),
  );
}

function getCuratedBucketsForRound(
  sport: string,
  round: number,
  usedInitials: string[],
): BucketStats[] {
  const twoLetterBuckets = getBucketsByLength(sport, 2, usedInitials);

  if (round <= 3) {
    return twoLetterBuckets.filter((bucket) => bucket.famousCount >= 1);
  }

  if (round <= 5) {
    const famousBuckets = twoLetterBuckets.filter(
      (bucket) => bucket.famousCount >= 1,
    );
    if (famousBuckets.length >= MIN_MEDIUM_ROUND_FAMOUS_POOL) {
      return famousBuckets;
    }

    const nonFamousBuckets = twoLetterBuckets.filter(
      (bucket) => bucket.famousCount === 0,
    );

    return [
      ...famousBuckets,
      ...nonFamousBuckets.slice(
        0,
        Math.max(0, MIN_MEDIUM_ROUND_FAMOUS_POOL - famousBuckets.length),
      ),
    ];
  }

  if (round <= 7) {
    return twoLetterBuckets;
  }

  const threeLetterBuckets = getBucketsByLength(sport, 3, usedInitials);
  return threeLetterBuckets.length > 0 ? threeLetterBuckets : twoLetterBuckets;
}

function getFallbackBucketsForRound(
  sport: string,
  round: number,
  usedInitials: string[],
): BucketStats[] {
  const usedSet = new Set(usedInitials);
  const allBuckets = getBucketsForSport(sport).filter(
    (bucket) => !usedSet.has(bucket.initials),
  );
  const targetLength = getDifficulty(round).initialsLen;
  const exactLengthBuckets = allBuckets.filter(
    (bucket) => bucket.initials.length === targetLength,
  );

  if (exactLengthBuckets.length > 0) {
    return exactLengthBuckets;
  }

  if (targetLength === 3) {
    const twoLetterBuckets = allBuckets.filter(
      (bucket) => bucket.initials.length === 2,
    );
    if (twoLetterBuckets.length > 0) {
      return twoLetterBuckets;
    }
  }

  return allBuckets;
}

function pickWeightedBucket(candidates: BucketStats[]): BucketStats | null {
  return pickWeighted(
    candidates,
    (candidate) => candidate.playabilityScore,
  );
}

function getFootballRoundPreferences(round: number): FootballRoundPreferences {
  if (round <= 3) {
    return {
      filters: [
        (bucket) => bucket.eligibleEarlyRounds && bucket.recommendedTier === "easy",
        (bucket) => bucket.eligibleEarlyRounds,
        (bucket) => bucket.eligibleMidRounds,
        (bucket) => bucket.eligibleLateRounds,
      ],
    };
  }

  if (round <= 5) {
    return {
      filters: [
        (bucket) =>
          bucket.eligibleMidRounds &&
          (bucket.recommendedTier === "easy" ||
            bucket.recommendedTier === "medium"),
        (bucket) => bucket.eligibleMidRounds,
        (bucket) => bucket.eligibleLateRounds,
      ],
    };
  }

  if (round <= 7) {
    return {
      filters: [
        (bucket) =>
          bucket.eligibleLateRounds &&
          (bucket.recommendedTier === "medium" ||
            bucket.recommendedTier === "hard"),
        (bucket) => bucket.eligibleLateRounds,
      ],
    };
  }

  return {
    filters: [
      (bucket) => bucket.initialsLength === 3 && bucket.eligibleLateRounds,
      (bucket) => bucket.initialsLength === 3,
      (bucket) => bucket.initialsLength === 2 && bucket.eligibleLateRounds,
      (bucket) => bucket.eligibleLateRounds,
    ],
  };
}

function getChallengePrimaryPlayer(
  sport: string,
  challenge: Pick<SurvivalChallenge, "validPlayers"> & {
    primaryPlayer?: string;
  },
): string {
  if (challenge.primaryPlayer) {
    return challenge.primaryPlayer;
  }

  if (sport === "football") {
    return pickDeterministicPrimaryPlayer(challenge.validPlayers) ?? "";
  }

  return pickPrimaryPlayer(challenge.validPlayers, sport);
}

function getFirstName(player: string): string {
  return player.trim().split(/\s+/)[0] || "Unknown";
}

function getLastNameInitial(player: string): string {
  const parts = player.trim().split(/\s+/).filter(Boolean);
  const lastName = parts[parts.length - 1] ?? "";
  return lastName.charAt(0).toUpperCase() || "?";
}

// Clue strings are bare facts — the screens carry a single "hints point to
// the best-known player with these initials" caption, so no per-clue prefix.
function getFamousPlayerFallbackHint(
  primaryPlayer: string,
  sport: string,
  stage: number,
): string {
  const sportLabel = sport === "basketball" ? "NBA" : sport;
  if (!primaryPlayer) {
    return `A well-known ${sportLabel} player fits these initials.`;
  }
  if (stage === 1) {
    return `First name has ${getFirstName(primaryPlayer).length} letters.`;
  }
  if (stage === 2) {
    return `Last name starts with ${getLastNameInitial(primaryPlayer)}.`;
  }
  return `First name: ${getFirstName(primaryPlayer)}`;
}

function buildFamousPlayerHint(
  sport: string,
  primaryPlayer: string,
  stage: number,
): string {
  // Clue facts must stay TRUE regardless of dataset age: nationality and
  // position are stable, and "Played for X" holds even after a transfer —
  // unlike "Club: X", which reads as current and goes stale (the metadata is
  // a snapshot; Messi's said PSG in 2026).
  if (sport === "football") {
    const meta = primaryPlayer ? footballClue(primaryPlayer) : undefined;
    if (stage === 1 && meta) {
      return `Nationality: ${meta.nationality}${meta.position === "Missing" ? "" : ` | Position: ${meta.position}`}`;
    }
    if (stage === 2 && meta) {
      return `Played for ${cleanClubName(meta.club)} (${meta.era})`;
    }
    const p = known().byName.get(primaryPlayer);
    if (stage === 1 && p?.nation) return `Nationality: ${p.nation}`;
    if (stage === 2 && p?.club) return `Played for ${p.club}`;
    if (stage === 3) {
      return `First name: ${getFirstName(primaryPlayer)}`;
    }
    return getFamousPlayerFallbackHint(primaryPlayer, sport, stage);
  }

  if (sport === "basketball") {
    const meta = primaryPlayer ? nbaMetadataMap[primaryPlayer] : undefined;
    if (stage === 1 && meta) {
      return `Nationality: ${meta.nationality} | Position: ${meta.position}`;
    }
    if (stage === 2 && meta) {
      return `Played for ${meta.team}`;
    }
    if (stage === 3) {
      return `First name: ${getFirstName(primaryPlayer)}`;
    }
    return getFamousPlayerFallbackHint(primaryPlayer, sport, stage);
  }

  if (sport === "tennis") {
    const meta = primaryPlayer ? tennisMetadataMap[primaryPlayer] : undefined;
    if (stage === 1 && meta) {
      return `Nationality: ${meta.nationality}`;
    }
    if (stage === 2 && meta) {
      return `Plays: ${meta.handedness} | Highest rank: #${meta.highestRank}`;
    }
    if (stage === 3) {
      return `First name: ${getFirstName(primaryPlayer)}`;
    }
    return getFamousPlayerFallbackHint(primaryPlayer, sport, stage);
  }

  return getFamousPlayerFallbackHint(primaryPlayer, sport, stage);
}

/**
 * i18n (docs/I18N_CONTENT_DESIGN.md, P4.3): the structured form of
 * buildFamousPlayerHint. The v2 Survival screen composes the localized hint from
 * `key` (→ a `survival.hintBody.*` template in the `play` namespace) + `vars`.
 * Values stay CANONICAL — player/club/team/nationality are proper nouns, and
 * position/era/handedness are left canonical for now (only the template scaffolding
 * + labels translate; see the P4.3 decision). The legacy English `hintText` is
 * unchanged for v1. `key`/`vars` mirror the English branches above 1:1.
 */
type HintI18n = { key: string; vars: Record<string, string | number> };

function fallbackHintI18n(
  primaryPlayer: string,
  sport: string,
  stage: number,
): HintI18n {
  if (!primaryPlayer) return { key: "fbNoPlayer", vars: { sport } };
  if (stage === 1) {
    return {
      key: "fbFirstNameLen",
      vars: { sport, length: getFirstName(primaryPlayer).length },
    };
  }
  if (stage === 2) {
    return { key: "fbLastNameInitial", vars: { initial: getLastNameInitial(primaryPlayer) } };
  }
  return { key: "fmFirstName", vars: { firstName: getFirstName(primaryPlayer) } };
}

function buildFamousPlayerHintI18n(
  sport: string,
  primaryPlayer: string,
  stage: number,
): HintI18n {
  if (sport === "football") {
    const meta = primaryPlayer ? footballClue(primaryPlayer) : undefined;
    if (stage === 1 && meta?.position === "Missing") return { key: "fmNationality", vars: { nationality: meta.nationality } };
    if (stage === 1 && meta) {
      return { key: "fmNationalityPosition", vars: { nationality: meta.nationality, position: meta.position } };
    }
    if (stage === 2 && meta) {
      return { key: "fmPlayedFor", vars: { club: cleanClubName(meta.club), era: meta.era } };
    }
    const p = known().byName.get(primaryPlayer);
    if (stage === 1 && p?.nation) return { key: "fmNationality", vars: { nationality: p.nation } };
    if (stage === 2 && p?.club) return { key: "fmPlayedForTeam", vars: { team: p.club } };
    if (stage === 3) return { key: "fmFirstName", vars: { firstName: getFirstName(primaryPlayer) } };
    return fallbackHintI18n(primaryPlayer, sport, stage);
  }

  if (sport === "basketball") {
    const meta = primaryPlayer ? nbaMetadataMap[primaryPlayer] : undefined;
    if (stage === 1 && meta) {
      return { key: "fmNationalityPosition", vars: { nationality: meta.nationality, position: meta.position } };
    }
    if (stage === 2 && meta) return { key: "fmPlayedForTeam", vars: { team: meta.team } };
    if (stage === 3) return { key: "fmFirstName", vars: { firstName: getFirstName(primaryPlayer) } };
    return fallbackHintI18n(primaryPlayer, sport, stage);
  }

  if (sport === "tennis") {
    const meta = primaryPlayer ? tennisMetadataMap[primaryPlayer] : undefined;
    if (stage === 1 && meta) return { key: "fmNationality", vars: { nationality: meta.nationality } };
    if (stage === 2 && meta) {
      return { key: "fmHandednessRank", vars: { handedness: meta.handedness, rank: meta.highestRank } };
    }
    if (stage === 3) return { key: "fmFirstName", vars: { firstName: getFirstName(primaryPlayer) } };
    return fallbackHintI18n(primaryPlayer, sport, stage);
  }

  return fallbackHintI18n(primaryPlayer, sport, stage);
}

function getChallengeValidGuessPlayers(
  sport: string,
  challenge: Pick<SurvivalChallenge, "initials" | "validPlayers">,
): string[] {
  const allPlayersForInitials = getInitialsMap(sport)[challenge.initials] ?? [];
  // The big map is a list of recent squads: Zidane, Henry and Maradona are not
  // on it. Every name another of our games knows counts here too.
  const knownHere =
    sport === "football" ? (known().byInitials.get(challenge.initials) ?? []).map((p) => p.name) : [];
  return Array.from(
    new Set(
      [...challenge.validPlayers, ...knownHere, ...allPlayersForInitials].filter(
        (player): player is string =>
          typeof player === "string" && player.trim().length > 0,
      ),
    ),
  );
}

/**
 * What a typed name comes to. The well-known players only VerveGrid knows
 * (George Best for "GB") come second: the lists above are the better known.
 */
function matchGuess(sport: string, challenge: Pick<SurvivalChallenge, "initials" | "validPlayers">, guess: string): MatchResult {
  const first = findBestMatch(guess, getChallengeValidGuessPlayers(sport, challenge), { acceptSurname: true });
  const more = sport === "football" ? (alsoPlayers as Record<string, string[]>)[challenge.initials] : undefined;
  if (first.matched || !more) return first;
  const second = findBestMatch(guess, more, { acceptSurname: true });
  if (second.matched) return second;
  return !first.closeCall && second.closeCall ? second : first;
}

/**
 * The hint target for a football bucket — the player who drives the clues,
 * the mask, and the letter reveals. Two dataset diseases force this shape
 * (audit 2026-07): the curated index's topPlayerName does NOT track fame
 * (bucket "JM" topped out at Jorge Molina over 23 famous players), and the
 * index's playerNames are often abbreviated forms ("J. Musiala"). The
 * initials MAP carries canonical full spellings whose names are always
 * accepted guesses and match the metadata keys — so hunt there first:
 * famous player, else index top pick when displayable, else the
 * metadata-richest full name. Exported for tests.
 */
export function pickFootballPrimaryPlayer(
  playerNames: string[],
  topPlayerName: string | null,
  initials: string,
): string | null {
  const mapNames = getInitialsMap("football")[initials] ?? [];
  const famousSet = FAMOUS_PLAYERS.football;
  const famousPlayer =
    mapNames.find((player) => famousSet.has(player)) ??
    playerNames.find((player) => famousSet.has(player));
  if (famousPlayer) {
    return famousPlayer;
  }

  if (topPlayerName && isUnabbreviatedName(topPlayerName)) {
    return topPlayerName;
  }

  const fullNames = Array.from(
    new Set([...mapNames, ...playerNames].filter(isUnabbreviatedName)),
  );
  if (fullNames.length > 0) {
    return pickPrimaryPlayer(fullNames, "football");
  }

  return topPlayerName ?? pickDeterministicPrimaryPlayer(playerNames);
}

function generateFootballChallengeFromCuratedIndex(
  round: number,
  usedInitials: string[],
): SurvivalChallenge | null {
  const diff = getDifficulty(round);
  const usedSet = new Set(usedInitials);
  const validBuckets = getFootballCuratedSurvivalIndex().filter(
    (bucket) =>
      !usedSet.has(bucket.initials) &&
      isAlphabeticInitials(bucket.initials) &&
      bucket.playerNames.length > 0 &&
      bucket.totalPlayers > 0,
  );

  if (!validBuckets.length) {
    return null;
  }

  const preferences = getFootballRoundPreferences(round);
  const candidatePool =
    preferences.filters
      .map((filter) => validBuckets.filter(filter))
      .find((candidates) => candidates.length > 0) ?? validBuckets;

  const pickedBucket = pickWeighted(
    candidatePool,
    (bucket) => bucket.bucketScore,
  );

  if (!pickedBucket) {
    return null;
  }

  const primaryPlayer = pickFootballPrimaryPlayer(
    pickedBucket.playerNames,
    pickedBucket.topPlayerName,
    pickedBucket.initials,
  );

  if (!primaryPlayer) {
    return null;
  }

  return {
    initials: pickedBucket.initials,
    round,
    difficulty: diff.label,
    validPlayers: [...pickedBucket.playerNames],
    primaryPlayer,
  };
}

function generateLegacyChallenge(
  sport: string,
  round: number,
  usedInitials: string[],
): SurvivalChallenge | null {
  const diff = getDifficulty(round);
  const candidates = getCuratedBucketsForRound(sport, round, usedInitials);
  const picked = pickWeightedBucket(
    candidates.length > 0
      ? candidates
      : getFallbackBucketsForRound(sport, round, usedInitials),
  );

  if (!picked) return null;

  const primaryPlayer =
    picked.primaryPlayer || pickPrimaryPlayer(picked.players, sport);

  return {
    initials: picked.initials,
    round,
    difficulty: diff.label,
    validPlayers: [...picked.players],
    primaryPlayer,
  };
}

function generateFootballChallengeFallback(
  round: number,
  usedInitials: string[],
): SurvivalChallenge | null {
  return generateLegacyChallenge("football", round, usedInitials);
}

/**
 * How well known the best-known player with these initials must be, by round
 * (fame rank, 1 = the most famous; the cut-offs are Missing Letters'). The
 * rounds used to come from squad lists: "GX", "SDJ", one unknown defender each.
 * 46% of daily runs ended without a single right answer (Nov–Dec 2026).
 */
function fameForRound(round: number): [number, number] {
  if (round <= 4) return [1, 90];
  if (round <= 8) return [91, 180];
  return [181, Infinity];
}

function generateKnownFootballChallenge(round: number, usedInitials: string[]): SurvivalChallenge | null {
  const used = new Set(usedInitials);
  const [from, to] = fameForRound(round);
  const all = [...known().byInitials].filter(([initials, players]) => players[0].fame && /^[A-Z]{2,3}$/.test(initials) && !used.has(initials));
  const fits = all.filter(([, players]) => players[0].fame! >= from && players[0].fame! <= to);
  const from2 = fits.length ? fits : all;
  if (!from2.length) return null;
  const [initials, players] = from2[Math.floor(Math.random() * from2.length)];
  return {
    initials,
    round,
    difficulty: getDifficulty(round).label,
    validPlayers: players.map((p) => p.name),
    primaryPlayer: players[0].name,
  };
}

function generateFootballChallenge(
  round: number,
  usedInitials: string[],
): SurvivalChallenge | null {
  return (
    generateKnownFootballChallenge(round, usedInitials) ??
    generateFootballChallengeFromCuratedIndex(round, usedInitials) ??
    generateFootballChallengeFallback(round, usedInitials)
  );
}

function generateChallenge(
  sport: string,
  round: number,
  usedInitials: string[],
): SurvivalChallenge | null {
  if (sport === "football") {
    return generateFootballChallenge(round, usedInitials);
  }

  return generateLegacyChallenge(sport, round, usedInitials);
}

interface ChallengeViewState {
  helpStage: number;
  potFloored: boolean;
}

const FRESH_CHALLENGE_VIEW: ChallengeViewState = {
  helpStage: 0,
  potFloored: false,
};

/**
 * Client-facing projection of a challenge. Deliberately omits `validPlayers`
 * and `primaryPlayer`; the name only appears as the buildMaskedName() mask,
 * with letters filled in strictly by the server-side help ladder.
 */
function buildChallengeResponse(
  challenge: Pick<
    SurvivalChallenge,
    "initials" | "difficulty" | "validPlayers"
  > & { primaryPlayer?: string },
  sport: string,
  view: ChallengeViewState = FRESH_CHALLENGE_VIEW,
) {
  const primaryPlayer = getChallengePrimaryPlayer(sport, challenge);
  const clueStages = getClueStageCount(sport, primaryPlayer);
  const revealedLetters = getRevealedLetterCount(view.helpStage, clueStages);
  return {
    initials: challenge.initials,
    difficulty: challenge.difficulty,
    hint: `Find a ${sport} player with initials ${challenge.initials}`,
    maskedName: buildMaskedName(primaryPlayer, revealedLetters),
    basePot: getBasePot(challenge.difficulty),
    potValue: getPotValue(challenge.difficulty, view.helpStage, view.potFloored),
    clueStages,
    lettersRemaining: Math.max(
      0,
      countHiddenLetters(primaryPlayer) - revealedLetters,
    ),
  };
}

// ── Daily Survival ────────────────────────────────────────────────────────
// One shared 10-round run per UTC day (football-only): the challenge queue is
// generated ONCE onto the dailyChallenges row — determinism comes from that
// frozen snapshot, not seeded RNG — and every player's session consumes it in
// order. Username tier, one attempt per day, never touches ELO; the result
// finalizes into the linked dailyAttempts row.

const DAY_MS = 24 * 60 * 60 * 1000;
const DAILY_SURVIVAL_ROUNDS = 10;
const DAILY_SURVIVAL_SPORT = "football";

type DailyChallengeRow = Doc<"dailyChallenges">;

function pickEarliestDailyRow(
  rows: DailyChallengeRow[],
): DailyChallengeRow | null {
  let earliest: DailyChallengeRow | null = null;
  for (const row of rows) {
    if (
      !earliest ||
      row.createdAt < earliest.createdAt ||
      (row.createdAt === earliest.createdAt && row._id < earliest._id)
    ) {
      earliest = row;
    }
  }
  return earliest;
}

async function getDailySurvivalRow(
  ctx: MutationCtx,
  date: string,
): Promise<DailyChallengeRow | null> {
  const rows = await ctx.db
    .query("dailyChallenges")
    .withIndex("by_date_sport_mode", (q) =>
      q.eq("date", date).eq("sport", DAILY_SURVIVAL_SPORT).eq("mode", "survival"),
    )
    .collect();
  return pickEarliestDailyRow(rows);
}

/** Get-or-create today's shared survival run. Exported for the daily cron.
 *  Races resolve like the quiz daily: earliest createdAt wins, dupes die. */
export async function ensureDailySurvivalChallenge(
  ctx: MutationCtx,
  date: string,
): Promise<DailyChallengeRow> {
  const existing = await getDailySurvivalRow(ctx, date);
  if (existing?.survivalChallenges?.length) return existing;

  // Nothing from the last ten days comes back.
  const used: string[] = [];
  for (let back = 1; back <= 10; back += 1) {
    const day = await getDailySurvivalRow(ctx, new Date(Date.parse(date) - back * DAY_MS).toISOString().slice(0, 10));
    for (const c of day?.survivalChallenges ?? []) used.push(c.initials);
  }
  const queue: NonNullable<DailyChallengeRow["survivalChallenges"]> = [];
  for (let round = 1; round <= DAILY_SURVIVAL_ROUNDS; round += 1) {
    const challenge = generateChallenge(DAILY_SURVIVAL_SPORT, round, used);
    if (!challenge) throw new Error("No survival data available");
    used.push(challenge.initials);
    queue.push({
      initials: challenge.initials,
      difficulty: challenge.difficulty,
      validPlayers: challenge.validPlayers,
      primaryPlayer: challenge.primaryPlayer,
    });
  }

  await ctx.db.insert("dailyChallenges", {
    date,
    sport: DAILY_SURVIVAL_SPORT,
    mode: "survival",
    questionChecksums: [],
    survivalChallenges: queue,
    createdAt: Date.now(),
  });

  const rows = await ctx.db
    .query("dailyChallenges")
    .withIndex("by_date_sport_mode", (q) =>
      q.eq("date", date).eq("sport", DAILY_SURVIVAL_SPORT).eq("mode", "survival"),
    )
    .collect();
  const canonical = pickEarliestDailyRow(rows)!;
  for (const duplicate of rows) {
    if (duplicate._id !== canonical._id) await ctx.db.delete(duplicate._id);
  }
  return canonical;
}

/** Round advance: daily sessions consume the frozen queue; ranked/casual
 *  sessions keep the live generator. null = run over (queue done / no data). */
async function nextChallengeForSession(
  ctx: MutationCtx,
  session: Doc<"survivalSessions">,
  newRound: number,
): Promise<SurvivalChallenge | null> {
  if (!session.dailyDate) {
    return generateChallenge(session.sport, newRound, session.usedInitials);
  }
  if (newRound > DAILY_SURVIVAL_ROUNDS) return null;
  const daily = await getDailySurvivalRow(ctx, session.dailyDate);
  const item = daily?.survivalChallenges?.[newRound - 1];
  return item ? { ...item, round: newRound } : null;
}

type DailyRound = NonNullable<Doc<"survivalSessions">["dailyLog"]>[number];

/** A daily run keeps what became of each round, for "See your answers". */
function logDailyRound(session: Doc<"survivalSessions">, round: DailyRound) {
  return session.dailyDate ? { dailyLog: [...(session.dailyLog ?? []), round] } : {};
}

/** Has anything been decided in this daily run? Opening it is not playing it. */
export function dailyRunHasProgress(session: Doc<"survivalSessions">): boolean {
  return session.round > 1 || (session.correctCount ?? 0) > 0 || session.lives < 3;
}

/** Write a daily run's outcome into its dailyAttempts row exactly once.
 *  Death and expiry BANK the score (completed); leaving the page never ends it. No-op for non-daily sessions and replays. */
export async function finalizeDailyRun(
  ctx: MutationCtx,
  session: Doc<"survivalSessions">,
  outcome: { forfeited: boolean; score: number },
): Promise<void> {
  if (!session.dailyDate || !session.dailyAttemptId) return;
  const attempt = await ctx.db.get(session.dailyAttemptId);
  if (!attempt || attempt.completed || attempt.forfeited) return;
  // The caller's copy predates this round's write.
  const ended = (await ctx.db.get(session._id)) ?? session;
  await ctx.db.patch(session.dailyAttemptId, {
    completed: !outcome.forfeited,
    forfeited: outcome.forfeited,
    score: outcome.forfeited ? 0 : outcome.score,
    completedAt: Date.now(),
    // What the result page shows when the player comes back; the session
    // itself is cleaned up.
    results: {
      sessionId: session._id,
      rounds: ended.round,
      correctCount: ended.correctCount ?? 0,
      log: ended.dailyLog ?? [],
    },
  });
  // The daily IS the streak hook — same rule as the daily quiz.
  if (!outcome.forfeited && session.userId && session.dailyDate === getTodayUTC()) {
    await recordPlayForStreak(ctx, session.userId);
  }
}

export const startDailyGame = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    // Identity tier: the daily is the habit loop and never writes ELO —
    // one-attempt-per-day only needs a server identity, anonymous included.
    await assertSessionUser(ctx, userId);

    const date = getTodayUTC();
    const existing = await ctx.db
      .query("dailyAttempts")
      .withIndex("by_user_date_sport_mode", (q) =>
        q
          .eq("userId", userId)
          .eq("date", date)
          .eq("sport", DAILY_SURVIVAL_SPORT)
          .eq("mode", "survival"),
      )
      .first();

    if (existing) {
      // Mid-run refresh must not burn the one daily attempt: the attempt row
      // stores its live sessionId (results field), so re-entry resumes the
      // run — mask, pot, and already-revealed clues replayed server-side.
      const liveSessionId = (
        existing.results as { sessionId?: Id<"survivalSessions"> } | null
      )?.sessionId;
      const live =
        !existing.completed && !existing.forfeited && liveSessionId
          ? await ctx.db.get(liveSessionId)
          : null;
      if (
        live &&
        !live.gameOver &&
        live.currentChallenge
      ) {
        // Left for more than an hour: today's run still waits, like the quiz.
        if (Date.now() > live.expiresAt) {
          await ctx.db.patch(live._id, { expiresAt: Date.now() + SESSION_TTL_MS });
        }
        const challenge = live.currentChallenge;
        const helpStage = live.helpStage ?? 0;
        const potFloored = live.potFloorRound === live.round;
        const primaryPlayer = getChallengePrimaryPlayer(live.sport, challenge);
        const clueStages = getClueStageCount(live.sport, primaryPlayer);
        const clues: HintI18n[] = [];
        for (let stage = 1; stage <= Math.min(helpStage, clueStages); stage += 1) {
          clues.push(buildFamousPlayerHintI18n(live.sport, primaryPlayer, stage));
        }
        return {
          sessionId: live._id,
          round: live.round,
          lives: live.lives,
          score: live.score,
          skipsLeft: live.skipsLeft ?? SKIPS_PER_GAME,
          challenge: buildChallengeResponse(challenge, live.sport, {
            helpStage,
            potFloored,
          }),
          resumed: true,
          correctCount: live.correctCount ?? 0,
          helpStage,
          clues,
        };
      }
      throw alreadyAttemptedError();
    }

    const daily = await ensureDailySurvivalChallenge(ctx, date);
    const first = daily.survivalChallenges?.[0];
    if (!first) throw new Error("No survival data available");
    const challenge: SurvivalChallenge = { ...first, round: 1 };

    const sessionId = await ctx.db.insert("survivalSessions", {
      userId,
      sport: DAILY_SURVIVAL_SPORT,
      round: 1,
      score: 0,
      correctCount: 0,
      lives: 3,
      hintUsed: false,
      usedInitials: [challenge.initials],
      gameOver: false,
      expiresAt: Date.now() + SESSION_TTL_MS,
      startedAt: Date.now(),
      currentChallenge: challenge,
      speedStreak: 0,
      lastAnswerAt: 0,
      performanceBonus: 0,
      closeCallRound: 1,
      closeCallCount: 0,
      helpStage: 0,
      skipsLeft: SKIPS_PER_GAME,
      dailyDate: date,
    });

    const attemptId = await ctx.db.insert("dailyAttempts", {
      userId,
      date,
      sport: DAILY_SURVIVAL_SPORT,
      mode: "survival",
      score: 0,
      completed: false,
      forfeited: false,
      results: { sessionId },
      startedAt: Date.now(),
      expiresAt: Date.now() + SESSION_TTL_MS,
    });
    await ctx.db.patch(sessionId, { dailyAttemptId: attemptId });

    return {
      sessionId,
      round: 1,
      lives: 3,
      score: 0,
      skipsLeft: SKIPS_PER_GAME,
      challenge: buildChallengeResponse(challenge, DAILY_SURVIVAL_SPORT),
      resumed: false,
      helpStage: 0,
      clues: [] as HintI18n[],
    };
  },
});

export const startGame = mutation({
  args: { sport: v.string() },
  handler: async (ctx, { sport }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    await assertFullAccountUser(ctx, userId);

    // One live ranked run per player: close the others first (settled on
    // their banked score when they had progress), so parallel runs can't be
    // used to keep only a good one.
    await closeOpenRankedSurvivalRuns(ctx, userId, Date.now());

    const challenge = generateChallenge(sport, 1, []);
    if (!challenge) throw new Error("No survival data available");

    const sessionId = await ctx.db.insert("survivalSessions", {
      userId,
      sport,
      round: 1,
      score: 0,
      correctCount: 0,
      lives: 3,
      hintUsed: false,
      usedInitials: [challenge.initials],
      gameOver: false,
      expiresAt: Date.now() + SESSION_TTL_MS,
      startedAt: Date.now(),
      currentChallenge: challenge,
      speedStreak: 0,
      lastAnswerAt: 0,
      performanceBonus: 0,
      closeCallRound: 1,
      closeCallCount: 0,
      helpStage: 0,
      skipsLeft: SKIPS_PER_GAME,
    });

    return {
      sessionId,
      round: 1,
      lives: 3,
      score: 0,
      skipsLeft: SKIPS_PER_GAME,
      challenge: buildChallengeResponse(challenge, sport),
    };
  },
});

export const getSession = query({
  args: { sessionId: v.id("survivalSessions") },
  handler: async (ctx, { sessionId }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const session = await ctx.db.get(sessionId);
    if (!session) return null;
    if (session.userId && session.userId !== userId) return null;
    const expired = Date.now() > session.expiresAt;
    return {
      round: session.round,
      score: session.score,
      correctCount: session.correctCount ?? 0,
      lives: session.lives,
      hintUsed: session.hintUsed,
      gameOver: session.gameOver || expired,
      helpStage: session.helpStage ?? 0,
      speedStreak: session.speedStreak ?? 0,
      skipsLeft: session.skipsLeft ?? SKIPS_PER_GAME,
      challenge: session.currentChallenge
        ? buildChallengeResponse(session.currentChallenge, session.sport, {
            helpStage: session.helpStage ?? 0,
            potFloored: session.potFloorRound === session.round,
          })
        : null,
    };
  },
});

export const submitGuess = mutation({
  args: {
    sessionId: v.id("survivalSessions"),
    guess: v.string(),
  },
  handler: async (ctx, { sessionId, guess }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    const session = await ctx.db.get(sessionId);
    if (!session) throw new Error("Not found");
    if (session.userId && session.userId !== userId) {
      throw new Error("Not authorized");
    }
    if (session.gameOver) throw new Error("Invalid session");
    // Today's daily run waits as long as the day lasts.
    if (Date.now() > session.expiresAt && session.dailyDate !== getTodayUTC()) {
      await ctx.db.patch(sessionId, { gameOver: true });
      // Daily runs bank their score on expiry — never a silent zero.
      await finalizeDailyRun(ctx, session, {
        forfeited: false,
        score: session.score,
      });
      throw new Error("Session expired");
    }

    const challenge = session.currentChallenge;
    if (!challenge) throw new Error("No active challenge");

    const {
      matched: correct,
      distance,
      matchedPlayer,
      closeCall,
      typoAccepted,
      surnameMatch,
    } = matchGuess(session.sport, challenge, guess);

    const helpStage = session.helpStage ?? 0;
    const potFloored = session.potFloorRound === session.round;
    const potValue = getPotValue(challenge.difficulty, helpStage, potFloored);

    // The wrong initials altogether: say so, and let them try again.
    if (!correct && !closeCall && !fitsInitials(guess, challenge.initials)) {
      return {
        correct: false,
        closeCall: true,
        wrongInitials: true,
        typoAccepted: false,
        surnameMatch: false,
        matchDistance: distance,
        correctAnswer: null,
        pointsEarned: 0,
        potValue,
        lives: session.lives,
        score: session.score,
        round: session.round,
        gameOver: false,
        speedStreak: session.speedStreak ?? 0,
        isOnFire: false,
        earnedLife: false,
        isHiddenAnswer: false,
        nextChallenge: null,
      };
    }

    // Close call: one free retry per round, then it counts as a miss.
    if (!correct && closeCall) {
      const closeCallsThisRound =
        session.closeCallRound === session.round
          ? (session.closeCallCount ?? 0)
          : 0;

      if (closeCallsThisRound < FREE_CLOSE_CALLS_PER_ROUND) {
        await ctx.db.patch(sessionId, {
          closeCallRound: session.round,
          closeCallCount: closeCallsThisRound + 1,
          speedStreak: 0,
          lastAnswerAt: Date.now(),
        });

        return {
          correct: false,
          closeCall: true,
          typoAccepted: false,
          surnameMatch: false,
          matchDistance: distance,
          // Never reveal what the near-miss was close to — the round is
          // still live and the mask is the only sanctioned reveal channel.
          correctAnswer: null,
          pointsEarned: 0,
          potValue,
          lives: session.lives,
          score: session.score,
          round: session.round,
          gameOver: false,
          speedStreak: 0,
          isOnFire: false,
          earnedLife: false,
          isHiddenAnswer: false,
          nextChallenge: null,
        };
      }
    }

    if (correct) {
      const now = Date.now();
      const lastAnswerAt = session.lastAnswerAt ?? 0;
      const elapsed = lastAnswerAt > 0 ? (now - lastAnswerAt) / 1000 : Infinity;

      // The streak (and its earn-a-life / On Fire rewards) only feeds on
      // full-pot answers — using the help ladder banks points but resets it.
      const noHelpUsed = helpStage === 0 && !potFloored;
      const newStreak = noHelpUsed
        ? elapsed < 4.0
          ? (session.speedStreak ?? 0) + 1
          : 1
        : 0;
      const isOnFire = newStreak >= 5;
      const bonusIncrement = isOnFire ? 0.1 : 0;

      // Hidden answer detection
      const primaryPlayer = getChallengePrimaryPlayer(session.sport, challenge);
      const isHiddenAnswer = matchedPlayer !== primaryPlayer;
      const hiddenBonus = 0;

      // Earn-a-life: exactly hitting "On Fire" threshold with < 3 lives
      const earnedLife = newStreak === 5 && session.lives < 3;
      const newLives = earnedLife ? session.lives + 1 : session.lives;

      const newRound = session.round + 1;
      const newScore = session.score + potValue;
      const newCorrectCount = (session.correctCount ?? 0) + 1;
      const next = await nextChallengeForSession(ctx, session, newRound);

      await ctx.db.patch(sessionId, {
        ...logDailyRound(session, {
          outcome: "right",
          answer: matchedPlayer ?? undefined,
          points: potValue,
          helped: helpStage > 0,
        }),
        round: newRound,
        score: newScore,
        correctCount: newCorrectCount,
        lives: newLives,
        usedInitials: next
          ? [...session.usedInitials, next.initials]
          : session.usedInitials,
        currentChallenge: next ?? undefined,
        gameOver: !next,
        speedStreak: newStreak,
        lastAnswerAt: now,
        performanceBonus: Math.min(
          PERFORMANCE_BONUS_CAP,
          (session.performanceBonus ?? 0) + bonusIncrement + hiddenBonus,
        ),
        closeCallRound: newRound,
        closeCallCount: 0,
        helpStage: 0,
      });

      // Daily queue exhausted on a correct answer = the run is complete.
      if (!next) {
        await finalizeDailyRun(ctx, session, {
          forfeited: false,
          score: newScore,
        });
      }

      return {
        correct: true,
        closeCall: false,
        typoAccepted,
        surnameMatch,
        matchDistance: distance,
        correctAnswer: matchedPlayer,
        pointsEarned: potValue,
        potValue,
        lives: newLives,
        score: newScore,
        round: newRound,
        gameOver: !next,
        speedStreak: newStreak,
        isOnFire,
        earnedLife,
        isHiddenAnswer,
        nextChallenge: next
          ? buildChallengeResponse(next, session.sport)
          : null,
      };
    } else {
      const newLives = session.lives - 1;

      let next = null;
      if (newLives > 0) {
        next = await nextChallengeForSession(ctx, session, session.round + 1);
      }
      const isGameOver = newLives <= 0 || !next;

      await ctx.db.patch(sessionId, {
        ...logDailyRound(session, {
          outcome: "wrong",
          answer: guess.trim().slice(0, 60),
          points: 0,
          helped: helpStage > 0,
        }),
        lives: newLives,
        gameOver: isGameOver,
        speedStreak: 0,
        lastAnswerAt: 0,
        closeCallRound: next ? session.round + 1 : session.round,
        closeCallCount: 0,
        helpStage: 0,
        ...(next
          ? {
              round: session.round + 1,
              usedInitials: [...session.usedInitials, next.initials],
              currentChallenge: next,
            }
          : {}),
      });

      // A daily death BANKS the score — the run completed, it didn't forfeit.
      if (isGameOver) {
        await finalizeDailyRun(ctx, session, {
          forfeited: false,
          score: session.score,
        });
      }

      return {
        correct: false,
        closeCall: false,
        typoAccepted: false,
        surnameMatch: false,
        matchDistance: distance,
        // A committed miss ends the round, so revealing the answer here is
        // the learning moment, not a leak.
        correctAnswer: matchedPlayer,
        pointsEarned: 0,
        potValue,
        lives: newLives,
        score: session.score,
        round: next ? session.round + 1 : session.round,
        gameOver: isGameOver,
        speedStreak: 0,
        isOnFire: false,
        earnedLife: false,
        isHiddenAnswer: false,
        nextChallenge: next
          ? buildChallengeResponse(next, session.sport)
          : null,
      };
    }
  },
});

/**
 * The one help button of the Reveal Ladder. Every press advances a single
 * per-round ladder and shrinks the pot: stages 1-2 are metadata clues
 * (nationality/club, position/era, …), every later stage fills in one letter
 * of the masked name. Unlimited presses — a round can always be revealed down
 * to the floor and finished, so nobody gets hard-stuck.
 */
export const requestHelp = mutation({
  args: { sessionId: v.id("survivalSessions") },
  handler: async (ctx, { sessionId }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    const session = await ctx.db.get(sessionId);
    if (!session) throw new Error("Not found");
    if (session.userId && session.userId !== userId) {
      throw new Error("Not authorized");
    }
    if (session.gameOver) throw new Error("Invalid session");
    // Today's daily run waits as long as the day lasts.
    if (Date.now() > session.expiresAt && session.dailyDate !== getTodayUTC()) {
      await ctx.db.patch(sessionId, { gameOver: true });
      // Daily runs bank their score on expiry — never a silent zero.
      await finalizeDailyRun(ctx, session, {
        forfeited: false,
        score: session.score,
      });
      throw new Error("Session expired");
    }

    const challenge = session.currentChallenge;
    if (!challenge) throw new Error("No active challenge");

    const sport = session.sport;
    const primaryPlayer = getChallengePrimaryPlayer(sport, challenge);
    const stage = (session.helpStage ?? 0) + 1;
    const clueStages = getClueStageCount(sport, primaryPlayer);
    const hiddenTotal = countHiddenLetters(primaryPlayer);

    let kind: "clue" | "letter";
    let hintText: string | null = null;
    let hintI18n: HintI18n | null = null;
    if (stage <= clueStages) {
      kind = "clue";
      // Legacy English string (v1 screens, untranslated) + structured form
      // localized in the v2 UI via `survival.hintBody.<key>`.
      hintText = buildFamousPlayerHint(sport, primaryPlayer, stage);
      hintI18n = buildFamousPlayerHintI18n(sport, primaryPlayer, stage);
    } else {
      kind = "letter";
      if (getRevealedLetterCount(session.helpStage ?? 0, clueStages) >= hiddenTotal) {
        throw new Error("Nothing left to reveal");
      }
    }

    await ctx.db.patch(sessionId, {
      helpStage: stage,
      hintUsed: true,
    });

    const revealedLetters = getRevealedLetterCount(stage, clueStages);
    const potFloored = session.potFloorRound === session.round;
    return {
      stage,
      kind,
      hintText,
      hintI18n,
      maskedName: buildMaskedName(primaryPlayer, revealedLetters),
      potValue: getPotValue(challenge.difficulty, stage, potFloored),
      lettersRemaining: Math.max(0, hiddenTotal - revealedLetters),
    };
  },
});

export const skipChallenge = mutation({
  // `round` is the round the player was looking at when they tapped.
  args: { sessionId: v.id("survivalSessions"), round: v.optional(v.number()) },
  handler: async (ctx, { sessionId, round }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    const session = await ctx.db.get(sessionId);
    if (!session) throw new Error("Not found");
    if (session.userId && session.userId !== userId) {
      throw new Error("Not authorized");
    }
    // A second tap on the same skip: that round is gone already.
    if (round !== undefined && round !== session.round) return null;
    if (session.gameOver) throw new Error("Invalid session");
    // Today's daily run waits as long as the day lasts.
    if (Date.now() > session.expiresAt && session.dailyDate !== getTodayUTC()) {
      await ctx.db.patch(sessionId, { gameOver: true });
      // Daily runs bank their score on expiry — never a silent zero.
      await finalizeDailyRun(ctx, session, {
        forfeited: false,
        score: session.score,
      });
      throw new Error("Session expired");
    }

    // The first skips are free. In the daily run (the same ten names for
    // everybody, nothing to fish for) each one after that costs a life, so
    // there is always a way on: 68 of the 144 runs given up in a month had no
    // skip left.
    const skipsLeft = session.skipsLeft ?? SKIPS_PER_GAME;
    const paid = skipsLeft <= 0;
    if (paid && !session.dailyDate) throw new Error("No skips remaining");
    const newSkips = Math.max(0, skipsLeft - 1);
    const newLives = paid ? session.lives - 1 : session.lives;
    const passed = session.currentChallenge ? getChallengePrimaryPlayer(session.sport, session.currentChallenge) : null;

    const next = await nextChallengeForSession(ctx, session, session.round + 1);
    const isGameOver = newLives <= 0 || !next;

    await ctx.db.patch(sessionId, {
      ...logDailyRound(session, { outcome: "skip", points: 0, helped: (session.helpStage ?? 0) > 0 }),
      skipsLeft: newSkips,
      lives: newLives,
      gameOver: isGameOver,
      speedStreak: 0,
      lastAnswerAt: 0,
      helpStage: 0,
      closeCallCount: 0,
      ...(next
        ? {
            round: session.round + 1,
            usedInitials: [...session.usedInitials, next.initials],
            currentChallenge: next,
            closeCallRound: session.round + 1,
          }
        : {}),
    });

    // Skipping into the end of the daily queue completes the run.
    if (isGameOver) {
      await finalizeDailyRun(ctx, session, {
        forfeited: false,
        score: session.score,
      });
    }

    return {
      lives: newLives,
      skipsLeft: newSkips,
      /** Who it was: that round is over. */
      passed,
      score: session.score,
      round: next ? session.round + 1 : session.round,
      gameOver: isGameOver,
      speedStreak: 0,
      isOnFire: false,
      challenge: next
        ? buildChallengeResponse(next, session.sport)
        : null,
    };
  },
});

/**
 * Voluntary cash-out: ends the run so the banked score can be finalized via
 * games.completeSurvival. Distinct from abandoning the tab — this is the
 * graceful "I'm done, record my points" exit.
 */
export const endRun = mutation({
  args: { sessionId: v.id("survivalSessions") },
  handler: async (ctx, { sessionId }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    const session = await ctx.db.get(sessionId);
    if (!session) throw new Error("Not found");
    if (session.userId && session.userId !== userId) {
      throw new Error("Not authorized");
    }

    if (!session.gameOver) {
      await ctx.db.patch(sessionId, { gameOver: true });
    }
    // Cash-out completes a daily run with the banked score.
    await finalizeDailyRun(ctx, session, {
      forfeited: false,
      score: session.score,
    });

    return {
      gameOver: true,
      score: session.score,
      round: session.round,
    };
  },
});

export const penalizeTabSwitch = mutation({
  args: {
    sessionId: v.id("survivalSessions"),
    currentRound: v.number(),
  },
  handler: async (ctx, { sessionId, currentRound }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    const session = await ctx.db.get(sessionId);
    if (!session) throw new Error("Not found");
    if (session.userId && session.userId !== userId) {
      throw new Error("Not authorized");
    }
    if (session.gameOver) {
      return { penalized: false, warning: false, lives: 0, gameOver: true };
    }
    if (Date.now() > session.expiresAt) {
      await ctx.db.patch(sessionId, { gameOver: true });
      return {
        penalized: false,
        warning: false,
        lives: session.lives,
        gameOver: true,
      };
    }

    // Daily Survival: leaving the page costs this round's points, never the
    // run. Half of all daily runs used to end here at zero, most of them on a
    // phone that had only shown a message.
    if (session.dailyDate) {
      if (session.potFloorRound === session.round) {
        return { penalized: false, warning: false, lives: session.lives, gameOver: false };
      }
      await ctx.db.patch(sessionId, { potFloorRound: session.round, lastPenalizedRound: currentRound });
      return {
        penalized: true,
        warning: true,
        lives: session.lives,
        potValue: POT_FLOOR,
        gameOver: false,
      };
    }

    if (session.lastPenalizedRound === currentRound) {
      return {
        penalized: false,
        warning: false,
        lives: session.lives,
        gameOver: session.gameOver,
      };
    }

    // First offense of the game: no life lost, but the current round's pot
    // collapses to the floor — a quick lookup can only ever earn the minimum.
    // Repeat offenses cost a life as before.
    if (!session.antiCheatWarned) {
      await ctx.db.patch(sessionId, {
        antiCheatWarned: true,
        potFloorRound: session.round,
        lastPenalizedRound: currentRound,
      });
      return {
        penalized: true,
        warning: true,
        lives: session.lives,
        potValue: POT_FLOOR,
        gameOver: false,
      };
    }

    const newLives = session.lives - 1;
    const isGameOver = newLives <= 0;

    await ctx.db.patch(sessionId, {
      lives: newLives,
      gameOver: isGameOver,
      lastPenalizedRound: currentRound,
    });

    return { penalized: true, warning: false, lives: newLives, gameOver: isGameOver };
  },
});
