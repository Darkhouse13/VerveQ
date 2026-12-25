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

/**
 * How far back the day looks for what was asked. A regular in autumn 2026 got
 * two new questions in ten, some again within two weeks, while half the bank
 * had never been asked: now a new question goes first, then the one asked
 * longest ago. The bank lasts over 120 days, so nothing comes back sooner.
 */
export const QUIZ_LOOK_BACK_DAYS = 150;

/**
 * `shuffled` is the day's own order of the pool, so everyone gets the same ten.
 * `lastAsked` is the date a question was last in the quiz, "" for never.
 * Null when a step cannot be filled: the caller then draws the old way.
 */
export function climb<T extends Candidate>(
  shuffled: readonly T[],
  ease: Readonly<Record<string, number>>,
  lastAsked: (checksum: string) => string,
): T[] | null {
  const ten: T[] = [];
  for (const step of QUIZ_STEPS) {
    const fits = (q: T) => {
      const e = ease[q.checksum];
      return (
        e !== undefined &&
        e >= step.from &&
        e <= step.to &&
        Boolean(q.imageId || q.imageUrl) === step.image &&
        // One question per subject, and no answer twice: one would give the other away.
        !ten.some((t) => t.category === q.category || t.correctAnswer === q.correctAnswer)
      );
    };
    let next: T | null = null;
    for (const q of shuffled) if (fits(q) && (!next || lastAsked(q.checksum) < lastAsked(next.checksum))) next = q;
    if (!next) return null;
    ten.push(next);
  }
  return ten;
}
