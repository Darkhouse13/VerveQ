/**
 * Which player comes next in Career Path, one at a time.
 *
 * The first one was easy, then seven in ten came from "medium" or "hard"
 * whatever the player could do: 54% got the first, 31% the second. After a
 * right answer 83% went on, after a miss 59% (279 newcomers, to 28 Dec 2026).
 * So the next one follows the last ones: a step up after a right answer, two
 * down after a miss, which settles at about two right in three. What is easy is
 * counted, not labelled (data/careerEase.json): over 1,630 finished games it
 * went from 12% right at the bottom to 86% at the top.
 */

/** From easiest to hardest: how many in a hundred name the player. */
export const CLIMB: ReadonlyArray<{ from: number; to: number }> = [
  { from: 60, to: 100 },
  { from: 50, to: 70 },
  { from: 42, to: 58 },
  { from: 34, to: 48 },
  { from: 26, to: 38 },
  { from: 18, to: 29 },
  { from: 10, to: 21 },
  { from: 0, to: 13 },
];

export type Finished = { right: boolean; helped: boolean };

/** The step after these games, oldest first. Being shown four names keeps it where it is. */
export function stepAfter(games: readonly Finished[]): number {
  let step = 0;
  for (const { right, helped } of games) {
    if (!right) step -= 2;
    else if (!helped) step += 1;
    step = Math.max(0, Math.min(CLIMB.length - 1, step));
  }
  return step;
}

/** The word on the card, true to the count. */
export const tierOf = (ease: number) => (ease >= 45 ? "easy" : ease >= 25 ? "medium" : ease >= 10 ? "hard" : "impossible");

/** Somebody of this step not asked lately; anyone of the step when all were. */
export function pickAtStep<T extends { id: string }>(
  entries: readonly T[],
  easeOf: (entry: T) => number,
  step: number,
  seen: ReadonlySet<string>,
  random: () => number = Math.random,
): T {
  const { from, to } = CLIMB[step];
  const band = entries.filter((entry) => easeOf(entry) >= from && easeOf(entry) <= to);
  const fresh = band.filter((entry) => !seen.has(entry.id));
  const list = fresh.length > 0 ? fresh : band.length > 0 ? band : entries;
  return list[Math.floor(random() * list.length)];
}
