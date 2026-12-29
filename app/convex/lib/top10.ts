/**
 * TOP 10 — pure rules (no server import, no ambient clock).
 *
 * One list a day, the same for everyone: the top scorers of a season, a league
 * table, the last ten winners of a cup. Name the ten in any order. A name that
 * is not on the list is a miss, and the third one ends it. The day is out of 10.
 *
 * Only a footballer or club we know, and who is not on the list, is a miss. A
 * misspelling, half a name, or a name we have never heard of costs nothing.
 *
 * Every list was checked against two sources (research/top10-2026-12) and is
 * closed: a finished season, or winners up to the last final played.
 */
import { midnightUTCTimestamp } from "./daily";
import { levenshteinDistance as slips } from "./fuzzy";
import { namesHim, others } from "./careerName";
import { plainWords } from "./gridPeople";
import type { ClubMatcher } from "./clubMatch";

export type Top10Type =
  | "scorers"
  | "assists"
  | "cleansheets"
  | "table"
  | "winners"
  | "award"
  | "alltime-goals"
  | "alltime-assists"
  | "alltime-apps"
  | "alltime-cleansheets";

export type Top10Row = {
  /** The answer when it is a club: its id in convex/data/forgottenClub.json. */
  c?: string;
  /** The answer when it is a player, and every name he may be given. */
  p?: string;
  a?: string[];
  /** The clubs he played for that season, as ids: his clue. */
  at?: string[];
  /** Goals, points, games. Absent on winners, whose clue is `y`. */
  n?: number;
  /** When they last won it: "2024" or "2023/24". */
  y?: string;
};

export type Top10List = { id: string; type: Top10Type; comp: string; season?: string; rows: Top10Row[] };

export type Top10Data = {
  lists: Top10List[];
  /** Ids in the order the days deal them. */
  daily: string[];
  /** Ids that are never a day's list, best known first: what there is to play after it. */
  extra: string[];
  /** Footballers the shared list of known names (data/gridPeople.json) lacks: naming one is a miss, not a misspelling. */
  names: string[];
};

export const TOP10_ROWS = 10;
export const TOP10_MISSES = 3;
/** The all-time lists count up to the end of this season; the league goes on. */
export const TOP10_ALLTIME_UNTIL = "2025/26";
/** Longer than any name; the rest is not read. */
export const TOP10_MAX_TEXT = 60;

/**
 * The UTC day list #1 goes live on. The number is in every share, so set it to
 * the launch date before launch and never move it after.
 */
export const TOP10_EPOCH_DATE_KEY = "2026-12-27";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function top10EditionForDate(dateKey: string): number {
  return Math.round((midnightUTCTimestamp(dateKey) - midnightUTCTimestamp(TOP10_EPOCH_DATE_KEY)) / MS_PER_DAY) + 1;
}

/** The day's list. Past the end of the calendar it starts again. */
export function listForDate(data: Top10Data, dateKey: string): Top10List {
  const i = top10EditionForDate(dateKey) - 1;
  const n = data.daily.length;
  return listById(data, data.daily[((i % n) + n) % n])!;
}

export function listById(data: Top10Data, id: string): Top10List | undefined {
  return data.lists.find((l) => l.id === id);
}

/** Among this many of the best known lists still unplayed, chance decides. */
const EXTRA_REACH = 8;
/** What a player tells apart before he plays: best of (goals, assists, games), who won it, where they finished. */
type Kind = "best" | "won" | "table";
const KINDS: readonly Kind[] = ["best", "won", "table"];
const kindOf = (type: Top10Type): Kind => (type === "table" ? "table" : type === "winners" || type === "award" ? "won" : "best");
/** How many lists there are to choose from after one is done. */
export const TOP10_CHOICE = 3;

/**
 * The days' lists that are over, newest first. Yesterday's is left out: played
 * as a missed day it still saves a streak (lib/dailyGames.ts).
 */
export function pastLists(data: Top10Data, todayKey: string): string[] {
  const n = Math.min(top10EditionForDate(todayKey) - 2, data.daily.length);
  return n > 0 ? data.daily.slice(0, n).reverse() : [];
}

/**
 * Lists to choose from after the day's: one of each kind, and none he has
 * played or just been shown while there is another. They used to be dealt
 * unseen, and most are tables: somebody gave up fifteen in a row unplayed.
 */
export function listsToChoose(
  data: Top10Data,
  { played, shown, todayKey }: { played: ReadonlySet<string>; shown: ReadonlySet<string>; todayKey: string },
  random: () => number,
): Top10List[] {
  const all = [...pastLists(data, todayKey), ...data.extra];
  const fresh = all.filter((id) => !played.has(id));
  const unseen = fresh.filter((id) => !shown.has(id));
  const pool = (unseen.length >= TOP10_CHOICE ? unseen : fresh.length >= TOP10_CHOICE ? fresh : all).map((id) => listById(data, id)!);
  const out: Top10List[] = [];
  const add = (from: Top10List[]) => {
    const near = from.slice(0, EXTRA_REACH);
    if (near.length) out.push(near[Math.floor(random() * near.length)]);
  };
  for (const kind of KINDS) add(pool.filter((l) => kindOf(l.type) === kind));
  // A kind that has run out leaves its place to the others, another competition first.
  while (out.length < TOP10_CHOICE) {
    const left = pool.filter((l) => !out.includes(l));
    if (!left.length) break;
    const other = left.filter((l) => out.every((o) => o.comp !== l.comp));
    add(other.length ? other : left);
  }
  return out;
}

/** May this list be played after the day's? Never one whose day is still to come. */
export const isExtra = (data: Top10Data, id: string, todayKey: string): boolean => data.extra.includes(id) || pastLists(data, todayKey).includes(id);

/** Two on the same figure share a place. Winners have none: they are in order of when they won. */
export function placeOf(rows: ReadonlyArray<Pick<Top10Row, "n">>, i: number): number | null {
  const n = rows[i].n;
  return n === undefined ? null : 1 + rows.filter((r) => (r.n ?? 0) > n).length;
}

// ── Reading what was typed ──────────────────────────────────────────────────

export type Top10Verdict =
  /** On the list, and it was not up yet. */
  | { kind: "right"; row: number }
  /** On the list, and already up. */
  | { kind: "again"; row: number }
  /** Known, and not on the list. The only one that costs a life. */
  | { kind: "miss"; club?: string }
  /** A name several clubs go by: which one? */
  | { kind: "which"; clubs: string[] }
  /** Two on the list share this name. */
  | { kind: "both" }
  /** Only a first name. */
  | { kind: "first" }
  /** A slip or two too many from a name on the list. */
  | { kind: "close" }
  /** Nobody we know. `like` is the nearest name we do. */
  | { kind: "unknown"; like?: string; likeClub?: string };

export function judgeTop10(
  list: Top10List,
  found: readonly number[],
  text: string,
  known: { clubs: () => ClubMatcher; names: () => ReadonlySet<string> },
): Top10Verdict {
  const said = text.slice(0, TOP10_MAX_TEXT);
  return list.rows[0].c !== undefined
    ? judgeClub(list, found, said, known.clubs())
    : judgePlayer(list, found, said, known.names());
}

/** What a player may be called, in plain letters: his whole name, and it without its first words. */
function* endings(name: string): Generator<string> {
  const words = plainWords(name);
  for (let i = 0; i < words.length; i++) yield words.slice(i).join(" ");
}

/** Every name in the lists and in `names`, as people type them. */
export function namesOf(data: Top10Data): Set<string> {
  const out = new Set<string>();
  for (const n of data.names) for (const e of endings(n)) out.add(e);
  for (const l of data.lists) for (const r of l.rows) for (const a of r.a ?? []) out.add(a);
  return out;
}

function judgeClub(list: Top10List, found: readonly number[], text: string, clubs: ClubMatcher): Top10Verdict {
  const ids = list.rows.map((r) => r.c!);
  const m = clubs.match(text, { answerIds: ids });
  if (m.kind === "pick") return { kind: "which", clubs: m.ids };
  if (m.kind === "unknown") return { kind: "unknown", likeClub: m.suggest };
  const row = ids.indexOf(m.id);
  if (row < 0) return { kind: "miss", club: m.id };
  return { kind: found.includes(row) ? "again" : "right", row };
}

function judgePlayer(list: Top10List, found: readonly number[], text: string, more: ReadonlySet<string>): Top10Verdict {
  const words = plainWords(text);
  const line = words.join(" ");
  if (line.replace(/ /g, "").length < 2) return { kind: "unknown" };
  const read = list.rows.map((r, row) => ({ row, ...namesHim(text, r.p!, r.a!, more) }));
  const right = read.filter((r) => r.verdict === "right");
  // His exact name beats a spelling that would also do for someone else.
  const exact = right.filter((r) => !r.typo);
  // "Hazzard" would do for Haaland too: the nearest spelling is meant.
  const off = right.map((r) => Math.min(...list.rows[r.row].a!.map((a) => slips(line, a))));
  const his = exact.length ? exact : right.filter((_, i) => off[i] === Math.min(...off));
  const left = his.filter((r) => !found.includes(r.row));
  if (left.length > 1) return { kind: "both" };
  if (left.length === 1) return { kind: "right", row: left[0].row };
  if (his.length) return { kind: "again", row: his[0].row };

  const { names, first, surname } = others();
  // "Bruno" and "David" are first names before anything else; "Ronaldo" is not.
  const byFirst = Math.max(-1, ...(first.get(line) ?? []).filter((p) => p.full !== line).map((p) => p.fame));
  if (read.some((r) => r.verdict === "first") || byFirst > (surname.get(line) ?? -1)) return { kind: "first" };
  // "Heung-min Son" is Son Heung-min.
  const turned = [...words.slice(-1), ...words.slice(0, -1)].join(" ");
  const about = [...words.slice(1), ...words.slice(0, 1)].join(" ");
  if ([line, turned, about].some((n) => names.has(n) || more.has(n))) return { kind: "miss" };
  if (read.some((r) => r.verdict === "close" && !found.includes(r.row))) return { kind: "close" };
  return { kind: "unknown", like: nearest(line) };
}

/** The best known footballer whose name is a slip or two from this. */
function nearest(line: string): string | undefined {
  if (line.length < 5) return undefined;
  const room = line.length < 9 ? 1 : 2;
  let best: string | undefined;
  let far = room + 1;
  for (const name of others().full) {
    const words = name.plain.split(" ");
    for (let i = 0; i < words.length; i++) {
      const n = words.slice(i).join(" ");
      if (n.length < 5 || Math.abs(n.length - line.length) > room) continue;
      const d = slips(line, n);
      if (d < far) [far, best] = [d, name.name];
    }
  }
  return best;
}
