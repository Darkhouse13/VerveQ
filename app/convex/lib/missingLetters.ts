/**
 * MISSING LETTERS — pure round generation (no server import, no ambient clock).
 *
 * The app twin of the Missing Letters reels: a footballer's name on a board of
 * letter tiles with some tiles blank, a nation clue, fill the gaps. Ten rounds,
 * EASY → IMPOSSIBLE exactly as the reel ramps them: more letters go missing per
 * tier, the names get less famous, and the IMPOSSIBLE round hides the initials
 * too. Every name and clue comes from convex/data/missing_letters_players.json
 * (scripts/buildMissingLettersPool.mjs: spelling = Wikidata label = enwiki
 * title, nation = Wikidata P1532).
 *
 * Only plain A–Z letters are ever hidden. Accented letters (É, Ö, Ć …), spaces,
 * hyphens and apostrophes always stay on the board, so the answer is always
 * typeable on a 26-key keyboard and spelling variants never decide a round.
 *
 * The daily is deterministic per UTC date — everyone gets the same ten boards —
 * and is FROZEN into the session row when a player starts it. Names rotate
 * through each fame band without repeats until the band is used up; from
 * WIDER_DAILY_SINCE on they come from a longer list in a fixed order, and none
 * comes back within three weeks. Endless draws fresh boards with Math.random.
 */

import lettersDaily from "../data/lettersDaily.json";
import lettersEase from "../data/lettersEase.json";
import lookalikes from "../data/lettersLookalikes.json";
import { midnightUTCTimestamp } from "./daily";
import { seededRandom } from "./whosOlder";

export type MissingLettersPlayer = { id: string; name: string; nation: string; fame: number };
export type LettersTier = "easy" | "medium" | "hard" | "impossible";
export type LettersBoard = {
  id: string;
  name: string;
  nation: string;
  tier: LettersTier;
  /** Indices into the UPPER-CASED name of the tiles that start blank. */
  hidden: number[];
};

export const MISSING_LETTERS_DAILY_ROUNDS = 10;

/** The reel's ramp: three EASY, three MEDIUM, three HARD, one IMPOSSIBLE. */
export const DAILY_TIERS: ReadonlyArray<LettersTier> = [
  "easy", "easy", "easy",
  "medium", "medium", "medium",
  "hard", "hard", "hard",
  "impossible",
];

type Band = "famous" | "known" | "deep";

/**
 * Per tier: which fame band the name comes from, what share of its letters go
 * missing, and whether each word's first letter stays on the board. IMPOSSIBLE
 * takes a KNOWN name — an obscure name with no initials is unsolvable, not hard.
 */
export const TIER_RULES: Record<LettersTier, { band: Band; share: number; initials: boolean }> = {
  easy: { band: "famous", share: 0.34, initials: true },
  medium: { band: "known", share: 0.48, initials: true },
  hard: { band: "deep", share: 0.6, initials: true },
  impossible: { band: "known", share: 0.72, initials: false },
};

/** fameRank cut-offs (THE DRAW's ranking, 1 = most famous). */
export function bandOf(fame: number): Band {
  if (fame <= 90) return "famous";
  if (fame <= 180) return "known";
  return "deep";
}

/**
 * The UTC day edition #1 goes live on. The number is in every share
 * ("Missing Letters #12"), so moving this after launch renumbers every result
 * already posted.
 */
export const MISSING_LETTERS_EPOCH_DATE_KEY = "2026-10-12";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function lettersEditionForDate(dateKey: string): number {
  return (
    Math.round(
      (midnightUTCTimestamp(dateKey) - midnightUTCTimestamp(MISSING_LETTERS_EPOCH_DATE_KEY)) /
        MS_PER_DAY,
    ) + 1
  );
}

const HIDEABLE = /^[A-Z]$/;

/** The board's text: the name upper-cased, one tile per character. */
export function boardText(name: string): string[] {
  return [...name.toUpperCase()];
}

/** Tile indices that may go blank: plain A–Z letters only. */
export function hideableIndices(name: string): number[] {
  return boardText(name).flatMap((c, i) => (HIDEABLE.test(c) ? [i] : []));
}

/** First letter of each word (after a space or a hyphen). */
function wordStarts(chars: string[]): Set<number> {
  const starts = new Set<number>();
  chars.forEach((c, i) => {
    if (/\p{L}/u.test(c) && (i === 0 || /[\s-]/.test(chars[i - 1]))) starts.add(i);
  });
  return starts;
}

/** Upper case without accents: how a name in lettersLookalikes.json is written. */
const plain = (name: string) => [...name.normalize("NFD").replace(/\p{M}/gu, "").toUpperCase()];

/** Which of `others` the board fits as well, so that a fair answer would be marked wrong. */
export function alsoFits(name: string, hidden: ReadonlyArray<number>, others: ReadonlyArray<string>): string[] {
  const own = plain(name);
  const blank = new Set(hidden);
  return others.filter((o) => own.every((c, i) => blank.has(i) || c === o[i]));
}

/**
 * The blanks for `name` at `tier`, such that only `name` fits the board: drawn
 * again while one of `others` fits too, and in the end a letter that tells them
 * apart goes back on the board. "MAR__ GÓ___" was Mario Gómez, and most people
 * typed Mario Götze (scripts/buildLettersLookalikes.mjs).
 */
export function pickHidden(name: string, tier: LettersTier, rand: () => number, others: ReadonlyArray<string> = [], less = 0): number[] {
  let hidden = drawHidden(name, tier, rand, less);
  for (let i = 0; i < 40 && alsoFits(name, hidden, others).length > 0; i++) hidden = drawHidden(name, tier, rand, less);
  const own = plain(name);
  for (let fits = alsoFits(name, hidden, others); fits.length > 0; fits = alsoFits(name, hidden, others)) {
    const tells = hidden.find((i) => own[i] !== fits[0][i]);
    if (tells === undefined) break;
    hidden = hidden.filter((i) => i !== tells);
  }
  return hidden;
}

/**
 * How many tiles start blank for `name` at `tier`: share × the name's letters,
 * at least two and leaving two; `less` of that share for a name few people get.
 */
export function blanksFor(name: string, tier: LettersTier, less = 0): number {
  const letterCount = boardText(name).filter((c) => /\p{L}/u.test(c)).length;
  return Math.min(Math.max(2, Math.round(letterCount * (TIER_RULES[tier].share - less))), letterCount - 2);
}

/**
 * Which tiles start blank for `name` at `tier`: as many as `blanksFor` says,
 * never a kept initial and never a non-A–Z letter.
 */
function drawHidden(name: string, tier: LettersTier, rand: () => number, less: number): number[] {
  const chars = boardText(name);
  const keep = TIER_RULES[tier].initials ? wordStarts(chars) : new Set<number>();
  const pool = hideableIndices(name).filter((i) => !keep.has(i));
  const n = Math.max(1, Math.min(blanksFor(name, tier, less), pool.length));
  return shuffle(pool, rand).slice(0, n).sort((a, b) => a - b);
}

function shuffle<T>(items: ReadonlyArray<T>, rand: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function bandPlayers(pool: ReadonlyArray<MissingLettersPlayer>, band: Band) {
  return pool.filter((p) => bandOf(p.fame) === band).sort((a, b) => a.id.localeCompare(b.id));
}

/**
 * `perDay` names from `players` for day `dayIndex`, walking a seeded
 * permutation of the band so no name repeats until the whole band has been
 * dealt; then the band reshuffles. The cycle length is a multiple of
 * `perDay`, so one day's names always come from one permutation — never a
 * duplicate within a day.
 */
function rotation(
  players: ReadonlyArray<MissingLettersPlayer>,
  perDay: number,
  dayIndex: number,
  salt: string,
): MissingLettersPlayer[] {
  const cycleLen = Math.floor(players.length / perDay) * perDay;
  if (cycleLen === 0) return [];
  const picks: MissingLettersPlayer[] = [];
  for (let j = 0; j < perDay; j++) {
    const i = dayIndex * perDay + j;
    const cycle = Math.floor(i / cycleLen);
    const pos = ((i % cycleLen) + cycleLen) % cycleLen;
    picks.push(shuffle(players, seededRandom(`missing-letters:${salt}:${cycle}`))[pos]);
  }
  return picks;
}

/**
 * Boards from this day on fit one name only, and climb within each tier: of the
 * day's three EASY names the one people get right most often comes first (the
 * first board used to be missed more than the next two, and it is where most
 * people leave). Earlier days stay as they were played.
 */
export const FAIR_BOARDS_SINCE = "2026-12-26";

/**
 * From this day on a name that few people get shows more of its letters. Within
 * one tier the names went from 2% right (Shinji Okazaki) to 81% (Leroy Sané),
 * and people leave after a miss, not after a right answer. No name is made
 * harder.
 */
export const EASED_BOARDS_SINCE = "2026-12-29";

/** By the day each measurement counts from, so that a new one leaves the days already played alone. */
const MEASURED = Object.entries(lettersEase as Record<string, Record<string, number>>).sort(([a], [b]) => b.localeCompare(a));
/** How much more often than its tier a name is got right, in points (our own answers; 0 = not known), as measured before `dateKey`. */
export const easeOf = (id: string, dateKey?: string): number =>
  (dateKey ? MEASURED.find(([since]) => since <= dateKey) : MEASURED[0])?.[1][id] ?? 0;

/** Points lost per letter hidden: a tenth of the name more costs about twelve (the same names at two tiers, October to December 2026). */
const POINTS_PER_SHARE = 120;
/** At most this share of the letters is given back: it stays a puzzle. */
const MOST_LESS = 0.25;
export const lessHidden = (ease: number): number => Math.min(MOST_LESS, Math.max(0, -ease) / POINTS_PER_SHARE);

const othersLike = (p: MissingLettersPlayer) => (lookalikes as Record<string, string[]>)[p.id] ?? [];

/**
 * From this day on the daily deals from a list twice as long, in the order of
 * lettersDaily.json (scripts/buildLettersDaily.mts). Before, Messi and Mbappé
 * were never in it, and a reshuffle could bring a name back the next day.
 * Each tier has its own list; a name stays in its tier.
 */
export const WIDER_DAILY_SINCE = "2026-12-30";
const DEALT: Record<LettersTier, string[]> = lettersDaily[WIDER_DAILY_SINCE];

/**
 * The ids at `dayIndex` (0 = WIDER_DAILY_SINCE) of an endless walk over `ids`:
 * first as they stand, then again and again with each half shuffled within
 * itself, so that at least half the list lies between a name and its return.
 */
export function dealtOn(ids: ReadonlyArray<string>, perDay: number, dayIndex: number, salt: string): string[] {
  const half = Math.ceil(ids.length / 2);
  const round = (n: number) => {
    if (n === 0) return ids;
    const rand = seededRandom(`missing-letters:${salt}:wider:${n}`);
    return [...shuffle(ids.slice(0, half), rand), ...shuffle(ids.slice(half), rand)];
  };
  return Array.from({ length: perDay }, (_, j) => {
    const i = dayIndex * perDay + j;
    return round(Math.floor(i / ids.length))[i % ids.length];
  });
}

/**
 * Today's ten boards — identical for every player on the same UTC date. `pool`
 * is the daily's first list, which every day before WIDER_DAILY_SINCE is made
 * of; `more` are the names that joined it then.
 */
export function buildDailyBoards(
  pool: ReadonlyArray<MissingLettersPlayer>,
  dateKey: string,
  more: ReadonlyArray<MissingLettersPlayer>,
): LettersBoard[] {
  const wider = dateKey >= WIDER_DAILY_SINCE;
  const day = lettersEditionForDate(dateKey) - (wider ? lettersEditionForDate(WIDER_DAILY_SINCE) : 1);
  const dealt: { player: MissingLettersPlayer; tier: LettersTier }[] = [];
  if (wider) {
    const byId = new Map([...pool, ...more].map((p) => [p.id, p]));
    for (const tier of new Set(DAILY_TIERS)) {
      for (const id of dealtOn(DEALT[tier], DAILY_TIERS.filter((t) => t === tier).length, day, tier)) {
        const player = byId.get(id);
        if (player) dealt.push({ player, tier });
      }
    }
  } else {
    const queues: Record<Band, MissingLettersPlayer[]> = { famous: [], known: [], deep: [] };
    for (const band of Object.keys(queues) as Band[]) {
      const perDay = DAILY_TIERS.filter((t) => TIER_RULES[t].band === band).length;
      queues[band] = rotation(bandPlayers(pool, band), perDay, day, band);
    }
    for (const tier of DAILY_TIERS) {
      const player = queues[TIER_RULES[tier].band].shift();
      if (!player) break;
      dealt.push({ player, tier });
    }
  }
  const rand = seededRandom(`missing-letters:${dateKey}`);
  const fair = dateKey >= FAIR_BOARDS_SINCE;
  if (fair) dealt.sort((a, b) => DAILY_TIERS.indexOf(a.tier) - DAILY_TIERS.indexOf(b.tier) || easeOf(b.player.id, dateKey) - easeOf(a.player.id, dateKey));
  const less = (p: MissingLettersPlayer) => (dateKey >= EASED_BOARDS_SINCE ? lessHidden(easeOf(p.id, dateKey)) : 0);
  return dealt.map(({ player, tier }) => boardFor(player, tier, rand, less(player), fair));
}

export function boardFor(player: MissingLettersPlayer, tier: LettersTier, rand: () => number, less = 0, fair = true): LettersBoard {
  return {
    id: player.id,
    name: player.name,
    nation: player.nation,
    tier,
    hidden: pickHidden(player.name, tier, rand, fair ? othersLike(player) : [], less),
  };
}

/**
 * Tier for endless round `streak` (0-based): the daily's ramp for the first
 * ten, then a hard mix — mostly HARD, with MEDIUM breathers and IMPOSSIBLE
 * spikes — so a long run is not a string of the same board.
 */
export function endlessTierFor(streak: number, rand: () => number): LettersTier {
  if (streak < DAILY_TIERS.length) return DAILY_TIERS[streak];
  const mix: LettersTier[] = ["medium", "hard", "hard", "impossible"];
  return mix[Math.floor(rand() * mix.length)];
}

/** How many of a player's last runs, and dailies, an endless run looks back on. */
export const ENDLESS_LOOK_BACK = { runs: 150, dailies: 30 };

/**
 * One endless board at `tier`, from a player not yet `used` in this run. Names
 * the person `met` lately (most recent first) wait until the rest of the band has
 * had its turn, then the one met longest ago comes: in December 2026 regulars got
 * the same names again in 69% of their boards. An exhausted band falls back to any
 * unused player; null when none are left.
 */
export function pickEndlessBoard(
  pool: ReadonlyArray<MissingLettersPlayer>,
  tier: LettersTier,
  used: ReadonlySet<string>,
  rand: () => number,
  met: ReadonlyArray<string> = [],
): LettersBoard | null {
  const free = pool.filter((p) => !used.has(p.id));
  if (free.length === 0) return null;
  const inBand = free.filter((p) => bandOf(p.fame) === TIER_RULES[tier].band);
  const band = inBand.length > 0 ? inBand : free;
  const since = new Map(met.map((id, i) => [id, i]));
  const unmet = band.filter((p) => !since.has(p.id));
  // All met: any of the tenth of the band that was met longest ago.
  const from =
    unmet.length > 0
      ? unmet
      : [...band].sort((a, b) => since.get(b.id)! - since.get(a.id)!).slice(0, Math.ceil(band.length / 10));
  const player = from[Math.floor(rand() * from.length)];
  return boardFor(player, tier, rand, lessHidden(easeOf(player.id)));
}

/** Upper-cased A–Z only: what a guess is compared as. */
export function normalizeGuess(letters: string): string {
  return letters.toUpperCase().replace(/[^A-Z]/g, "");
}

/** A guess is right only when every blank tile holds its letter. */
export function isCorrectGuess(board: Pick<LettersBoard, "name" | "hidden">, letters: string): boolean {
  const chars = boardText(board.name);
  const guess = normalizeGuess(letters);
  return guess.length === board.hidden.length && board.hidden.every((idx, i) => chars[idx] === guess[i]);
}

/** The blanks a first try got wrong: the ones the second try is about. */
export function stillBlank(board: Pick<LettersBoard, "name" | "hidden">, first: string | undefined): number[] {
  if (first === undefined) return board.hidden;
  const chars = boardText(board.name);
  return board.hidden.filter((idx, i) => chars[idx] !== first[i]);
}

/**
 * This many letters wrong still earns a second try. Measured 25-29 December 2026, when every miss did: with one wrong
 * 36 of 53 second tries were right, with two 15 of 37, with three or more 5 of 78, and those runs took a minute longer.
 */
const CLOSE = 2;

/** Whether a wrong first try was close enough for a second. */
export function isClose(board: Pick<LettersBoard, "name" | "hidden">, first: string): boolean {
  return stillBlank(board, first).length <= CLOSE;
}

/** The wrong letters of a first try, one per blank that is left. */
export function triedLetters(board: Pick<LettersBoard, "name" | "hidden">, first: string | undefined): string {
  if (first === undefined) return "";
  return stillBlank(board, first).map((idx) => first[board.hidden.indexOf(idx)]).join("");
}

/** A second try fills those blanks only; the letters the first got right stand. */
export function secondGuess(board: Pick<LettersBoard, "name" | "hidden">, first: string, letters: string): string {
  const left = stillBlank(board, first);
  return board.hidden.map((idx, i) => (left.includes(idx) ? letters[left.indexOf(idx)] : first[i])).join("");
}

/** What the client sees before it answers: every tile, blanks as null. */
export function publicTiles(board: Pick<LettersBoard, "name" | "hidden">): Array<string | null> {
  const blank = new Set(board.hidden);
  return boardText(board.name).map((c, i) => (blank.has(i) ? null : c));
}
