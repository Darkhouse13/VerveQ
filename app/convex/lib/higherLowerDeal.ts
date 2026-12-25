import { known } from "./gridPeople";

/**
 * What a Higher or Lower run asks, and in what order.
 *
 * One wrong answer ends a run, and 37% of them ended on the first question with
 * nothing: any player of a league's season could come up, with any stat ("J.
 * Stanislas or Ignasi Miquel, minutes?"), which is a coin toss. So a run asks
 * about players people know, by their full names, and starts with the best known
 * and with wide gaps; both close in as it goes on.
 */
type Fact = { externalId: string; entityType: string; entityId: string; entityName: string; statKey: string; value: number };

/** Stats people follow. Minutes, cards, draws and the like are for Hard. */
const FOLLOWED = /^(player_(goals|assists)|team_(wins|points|goalsFor))_/;
export const isFollowed = (poolKey: string) => FOLLOWED.test(poolKey);

/** Famous enough to compare (gridPeople's figure: Ronaldo 215, an everyday international about 45). */
const FAME = 45;
/** A run needs at least this many of them, with something to compare. */
const ENOUGH = 12;

/**
 * The sets to look through, best first: half the runs try players before clubs.
 * Four sets of players, since the seasons we hold only part of have too few
 * people know; every set of clubs is complete.
 */
export function setsToTry<T extends { externalId: string }>(shuffled: readonly T[], random: () => number = Math.random): T[] {
  const players = shuffled.filter((pool) => pool.externalId.startsWith("player_")).slice(0, 4);
  const clubs = shuffled.filter((pool) => !pool.externalId.startsWith("player_")).slice(0, 2);
  return random() < 0.5 ? [...players, ...clubs] : [...clubs, ...players];
}

/** "E. Hazard" in the stats, Eden Hazard on the card. */
export const shownName = (fact: { entityId: string; entityName: string }) => known(fact.entityId)?.name ?? fact.entityName;

const gap = (a: number, b: number) => Math.abs(a - b) / Math.max(Math.abs(a), Math.abs(b), 1);

/** How far apart the next pair should be, at least: half, a third, a fifth, a tenth. */
export const gapAt = (step: number) => (step < 3 ? 0.5 : step < 6 ? 0.33 : step < 10 ? 0.2 : 0.1);

function chain<T extends Fact>(facts: T[], random: () => number, from: T | null, step: number): T[] {
  const left = [...facts].sort((a, b) => (known(b.entityId)?.fame ?? 0) - (known(a.entityId)?.fame ?? 0));
  const total = left.length;
  const run: T[] = [];
  let last = from;
  while (left.length > 0) {
    const others = last ? left.filter((f) => f.value !== last!.value) : left;
    // Only ties with the last card are left: the game's own search deals with those.
    if (others.length === 0) break;
    const share = step < 4 ? 0.3 : step < 10 ? 0.6 : 1;
    const best = others.slice(0, Math.max(ENOUGH, Math.ceil(total * share)));
    const wide = (list: T[]) => (last ? list.filter((f) => gap(f.value, last!.value) >= gapAt(step - 1)) : list);
    let pick = wide(best);
    if (pick.length === 0) pick = wide(others);
    if (pick.length === 0) pick = [others.reduce((a, b) => (gap(b.value, last!.value) > gap(a.value, last!.value) ? b : a))];
    const next = pick[Math.floor(random() * pick.length)];
    run.push(next);
    left.splice(left.indexOf(next), 1);
    last = next;
    step += 1;
  }
  return run;
}

/** The run in order, first two cards first; null when too few of these facts are about someone people know. */
export function dealRun<T extends Fact>(facts: T[], random: () => number = Math.random): T[] | null {
  const men = facts.filter((f) => f.entityType !== "player" || (known(f.entityId)?.fame ?? 0) >= FAME);
  // Players with none come last: "0 goals" for a goalkeeper is no question.
  const some = men.filter((f) => f.value > 0);
  if (some.length < ENOUGH) return null;
  const run = chain(some, random, null, 0);
  if (run.length < ENOUGH / 2) return null;
  return [...run, ...chain(men.filter((f) => f.value <= 0), random, run[run.length - 1], run.length)];
}
