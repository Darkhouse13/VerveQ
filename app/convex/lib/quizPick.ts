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
type Candidate = { checksum: string; category: string; difficulty?: string; correctAnswer: string; imageId?: unknown; imageUrl?: unknown };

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
 * In the easy places no question marked "hard" is asked: with two or three
 * answers behind it its share is mostly a guess, and "In which year did players
 * first wear numbered shirts in an FA Cup final?" opened a day at "70%".
 */
const EASY_FROM = 60;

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
        !(step.from >= EASY_FROM && q.difficulty === "hard") &&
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

/**
 * A Blitz run, the same climb against the clock. All 60 used to be drawn at
 * random from one label: in a first run 42% of answers were right, and 104 of
 * 154 people ended with three or fewer. The last step repeats until the plan is
 * full; most people answer six, so the first eight are what they meet.
 */
export const BLITZ_STEPS: ReadonlyArray<{ image: boolean; from: number; to: number }> = [
  { image: false, from: 74, to: 100 },
  { image: false, from: 70, to: 100 },
  { image: false, from: 70, to: 100 },
  { image: true, from: 70, to: 100 },
  { image: false, from: 65, to: 80 },
  { image: false, from: 62, to: 75 },
  { image: false, from: 60, to: 70 },
  { image: false, from: 55, to: 68 },
  { image: true, from: 70, to: 100 },
  { image: false, from: 50, to: 62 },
  { image: false, from: 50, to: 62 },
  { image: false, from: 45, to: 58 },
  { image: false, from: 45, to: 58 },
  { image: false, from: 30, to: 55 },
];

/** What a player's last runs showed them is not asked again while there is anything else. */
export const BLITZ_LOOK_BACK_RUNS = 12;

/**
 * `seen` is what the player met in their last runs, newest first. Null when a
 * step has no question at all (another sport, a small bank): the caller then
 * draws the old way.
 */
export function planBlitz(
  pool: ReadonlyArray<{ checksum: string; image: boolean }>,
  ease: Readonly<Record<string, number>>,
  seen: readonly string[],
  count: number,
  random: () => number = Math.random,
): string[] | null {
  const metAt = new Map<string, number>();
  seen.forEach((c, i) => metAt.has(c) || metAt.set(c, i));
  const plan = new Set<string>();
  while (plan.size < count) {
    const step = BLITZ_STEPS[Math.min(plan.size, BLITZ_STEPS.length - 1)];
    const fits = pool.filter((q) => {
      const e = ease[q.checksum];
      return e !== undefined && e >= step.from && e <= step.to && q.image === step.image && !plan.has(q.checksum);
    });
    if (!fits.length) return plan.size < BLITZ_STEPS.length ? null : [...plan];
    const fresh = fits.filter((q) => !metAt.has(q.checksum));
    plan.add(
      fresh.length
        ? fresh[Math.floor(random() * fresh.length)].checksum
        : fits.reduce((a, b) => (metAt.get(b.checksum)! > metAt.get(a.checksum)! ? b : a)).checksum,
    );
  }
  return [...plan];
}
