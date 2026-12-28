/**
 * WHO'S OLDER? — the pairs of the day. Apart from lib/whosOlder.ts because pages
 * use that one, and must not download the calendar: every pair of the year.
 */

import olderDaily from "../data/olderDaily.json";
import {
  WHOS_OLDER_DAILY_ROUNDS,
  editionNumberForDate,
  pickPair,
  seededRandom,
  type WhosOlderPair,
  type WhosOlderPlayer,
} from "./whosOlder";

/**
 * From this day on the pairs come from a calendar made beforehand
 * (olderDaily.json, scripts/buildOlderDaily.mts): no name twice within two
 * weeks, no pair twice in its year. Before, each day was drawn without looking
 * at the others, and two of its twenty names had been there the day before.
 */
export const OLDER_CALENDAR_SINCE = olderDaily.since;

/** After its last day the calendar starts again. */
function calendarPairs(everyone: ReadonlyArray<WhosOlderPlayer>, dateKey: string): WhosOlderPair[] {
  const day = editionNumberForDate(dateKey) - editionNumberForDate(OLDER_CALENDAR_SINCE);
  const byId = new Map(everyone.map((p) => [p.id, p]));
  const cards = olderDaily.days[day % olderDaily.days.length].map((i) => byId.get(olderDaily.ids[i]));
  return Array.from({ length: cards.length / 2 }, (_, i) => ({ a: cards[2 * i], b: cards[2 * i + 1] }))
    .filter((pair): pair is WhosOlderPair => Boolean(pair.a && pair.b));
}

/**
 * Today's ten pairs — identical for every player on the same UTC date. `pool`
 * is the daily's first list, which every day before OLDER_CALENDAR_SINCE is
 * made of; `more` are the names that joined it then.
 */
export function buildDailyPairs(
  pool: ReadonlyArray<WhosOlderPlayer>,
  dateKey: string,
  more: ReadonlyArray<WhosOlderPlayer>,
): WhosOlderPair[] {
  if (dateKey >= OLDER_CALENDAR_SINCE) return calendarPairs([...pool, ...more], dateKey);
  const rand = seededRandom(`whos-older:${dateKey}`);
  const used = new Set<string>();
  const pairs: WhosOlderPair[] = [];
  for (let round = 0; round < WHOS_OLDER_DAILY_ROUNDS; round++) {
    const pair = pickPair(pool, round, used, rand);
    if (!pair) break;
    used.add(pair.a.id);
    used.add(pair.b.id);
    pairs.push(pair);
  }
  return pairs;
}
