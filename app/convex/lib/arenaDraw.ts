/**
 * Which questions a round of a room asks, out of the subject's whole list.
 *
 * Until 2026-12-26 a round looked for its questions by a made-up start of their
 * ids ("football_…"), and no football id begins so: 60 days of rooms asked 78 of
 * 2,881 football questions, some 34 times. Now a subject's ids are written down
 * once a day, easiest first (arenaPools.ts), and a round takes one from each
 * stretch of the list: any question can come up, and a round climbs.
 */

/** The places of a round that show a picture, where the subject has pictures. */
export const PICTURE_PLACES: readonly number[] = [1, 4];

/**
 * For each place in the round, whom to ask for in turn: what nobody has seen
 * from this stretch of the list, then what was seen longest ago.
 */
export function drawRound(
  pool: { words: readonly string[]; pictures: readonly string[] },
  places: number,
  random: () => number,
  used: ReadonlySet<string>,
  seenAt: ReadonlyMap<string, number>,
): string[][] {
  const pictured = pool.pictures.length >= PICTURE_PLACES.length ? PICTURE_PLACES.filter((p) => p < places) : [];
  const worded = Array.from({ length: places }, (_, i) => i).filter((i) => !pictured.includes(i));

  const stretch = (list: readonly string[], i: number, of: number) => {
    const from = Math.floor((i * list.length) / of);
    const ids = list.slice(from, Math.max(from + 1, Math.floor(((i + 1) * list.length) / of))).filter((id) => !used.has(id));
    const order = new Map(ids.map((id) => [id, (seenAt.get(id) ?? 0) + random()]));
    return ids.sort((a, b) => order.get(a)! - order.get(b)!);
  };

  return Array.from({ length: places }, (_, place) => {
    const p = pictured.indexOf(place);
    return p >= 0 ? stretch(pool.pictures, p, pictured.length) : stretch(pool.words, worded.indexOf(place), worded.length);
  });
}
