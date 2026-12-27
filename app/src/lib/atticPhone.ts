/**
 * What this phone showed about the 3D, kept on the phone itself: a player who
 * comes back must not sit through the same failed attempt again.
 *
 *   level  the picture quality it settled on: the next visit starts there
 *   late   visits in a row in which it took too long to get ready
 *   slow   times it crawled, or was late twice in a row
 *   until  flat screens until then; after that the 3D gets another chance
 */
const KEY = "vq.attic.phone";
/**
 * Counts up when what was kept no longer holds: the 3D became much lighter, or the verdicts were wrong (1: a phone at play was
 * called late; 2: five pictures timed while loading were enough to call one slow).
 */
const ENGINE = 3;
const DAY = 86_400_000;
/** A level is measured afresh after this: a phone that was hot or busy once must not look plain for ever. */
const LEVEL_DAYS = 7;

type Phone = { engine: number; level?: number; at?: number; late?: number; slow?: number; until?: number };

function read(): Phone {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? "null") as Phone | null;
    if (kept?.engine === ENGINE) return kept;
    // Its verdicts are forgiven; the quality it settled on still holds.
    if (kept?.engine === 2 && kept.level !== undefined) return { engine: ENGINE, level: kept.level, at: kept.at };
  } catch {
    // Storage blocked, or not ours.
  }
  return { engine: ENGINE };
}
function keep(next: Partial<Phone>) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...read(), ...next }));
  } catch {
    // Storage blocked: every visit is the first one.
  }
}

/** It was too slow for the 3D lately: the flat screens, at once. */
export const phoneIsFlat = (): boolean => (read().until ?? 0) > Date.now();

/** The quality to start with, 0 (best) to 4. */
export function phoneLevel(): number {
  const { level, at } = read();
  if (level !== undefined && Date.now() - (at ?? 0) < LEVEL_DAYS * DAY) return level;
  const memory = (navigator as { deviceMemory?: number }).deviceMemory;
  return memory !== undefined && memory <= 2 ? 3 : 0;
}

/** One visit is one verdict, however often it is asked for. */
let told = false;
/** It crawled. Three days of flat screens the first time, a month after that. */
export function phoneCrawled(): void {
  if (told) return;
  told = true;
  const slow = (read().slow ?? 0) + 1;
  keep({ slow, late: 0, level: 4, at: Date.now(), until: Date.now() + (slow > 1 ? 30 : 3) * DAY });
}

/** The files were there and it still took too long. The next time is quicker (the phone keeps what it has compiled), so one more try, at the plainest. */
export function phoneWasLate(): void {
  const late = (read().late ?? 0) + 1;
  if (late > 1) phoneCrawled();
  else keep({ late, level: 4, at: Date.now() });
}

/** Someone played in it and it kept up. */
export function phoneKeptUp(level: number): void {
  const was = read();
  // The date stays that of the first measurement, or a daily player's level would never be measured again.
  const fresh = was.level !== undefined && Date.now() - (was.at ?? 0) < LEVEL_DAYS * DAY;
  keep({ level, late: 0, slow: 0, at: fresh ? was.at : Date.now() });
}
