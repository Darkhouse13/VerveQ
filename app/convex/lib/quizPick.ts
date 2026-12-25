/**
 * Which ten questions make a football Daily Quiz, and in what order.
 *
 * The quiz used to be ten draws from one difficulty label, in random order. But
 * the label says little (a player's photo marked "intermediate" is recognised by
 * anything from 0% to 100% of people), the first question was missed by 44%, and
 * a miss is when people leave: 7-9% go after one, 1.6% after a right answer. So
 * each question carries the share of people expected to get it right
 * (data/quizEase.json, from our own answers), and a day climbs: most people get
 * the first ones, few get the last.
 */
type Candidate = { checksum: string; category: string; correctAnswer: string; imageId?: unknown; imageUrl?: unknown };

/** One place in the ten: a picture or words, and how many should get it right, in %. */
export const QUIZ_STEPS: ReadonlyArray<{ image: boolean; from: number; to: number }> = [
  { image: false, from: 70, to: 100 },
  { image: true, from: 78, to: 100 },
  { image: false, from: 65, to: 80 },
  { image: false, from: 60, to: 70 },
  { image: true, from: 70, to: 100 },
  { image: false, from: 55, to: 65 },
  { image: false, from: 50, to: 60 },
  { image: false, from: 45, to: 55 },
  { image: false, from: 40, to: 50 },
  { image: false, from: 30, to: 42 },
];

/** No question comes back within this many days. */
export const QUIZ_REST_DAYS = 60;

/**
 * `shuffled` is the day's own order of the pool, so everyone gets the same ten.
 * Null when a step cannot be filled: the caller then draws the old way.
 */
export function climb<T extends Candidate>(
  shuffled: readonly T[],
  ease: Readonly<Record<string, number>>,
  rested: (checksum: string) => boolean,
): T[] | null {
  const ten: T[] = [];
  for (const step of QUIZ_STEPS) {
    const fits = (q: T, fresh: boolean) => {
      const e = ease[q.checksum];
      return (
        e !== undefined &&
        e >= step.from &&
        e <= step.to &&
        Boolean(q.imageId || q.imageUrl) === step.image &&
        // One question per subject, and no answer twice: one would give the other away.
        !ten.some((t) => t.category === q.category || t.correctAnswer === q.correctAnswer) &&
        (!fresh || rested(q.checksum))
      );
    };
    const next = shuffled.find((q) => fits(q, true)) ?? shuffled.find((q) => fits(q, false));
    if (!next) return null;
    ten.push(next);
  }
  return ten;
}
