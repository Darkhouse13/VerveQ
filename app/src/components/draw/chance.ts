/**
 * The chance that a five beats an opponent, from everything the player can
 * see: ratings, the opponent's rules, shared clubs and countries, and the hot
 * and cold signs. The old meter left the signs out and said "SAFE" to teams
 * that then lost.
 *
 * Checked against 15,000 played rounds: where it says 70 to 80%, 73% were
 * won; where it says 40 to 50%, 43% (drawChanceContract.test.ts).
 */
import { fixtureMultFor, squadSynergies } from "@/lib/drawEngine";
import type { Card, EngineConfig, Fixture, FormHint } from "@/lib/drawEngine";
import type { DrawRules } from "@/lib/drawApi/types";

export type Hints = Record<string, FormHint> | null;

/** Form is drawn from [0, 1); each sign names a third of it. */
const MIDDLE: Record<FormHint, number> = { COLD: 1 / 6, NEUTRAL: 1 / 2, HOT: 5 / 6 };
const THIRD_VARIANCE = 1 / 108;

export const bonusRules = (rules: DrawRules) =>
  ({ synergyTable: rules.synergyTable, maxSynergyFamilies: rules.maxSynergyFamilies }) as EngineConfig;

/** Mean and variance of a player's form, given his sign and how often signs are right. */
function formOf(hint: FormHint | undefined, reliability: number): [number, number] {
  if (!hint) return [1 / 2, 1 / 12];
  let mean = 0;
  let square = 0;
  for (const band of ["COLD", "NEUTRAL", "HOT"] as const) {
    const p = band === hint ? reliability : (1 - reliability) / 2;
    mean += p * MIDDLE[band];
    square += p * (MIDDLE[band] ** 2 + THIRD_VARIANCE);
  }
  return [mean, square - mean * mean];
}

/** Standard normal distribution function (Abramowitz and Stegun 26.2.17). */
function below(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const tail = 0.39894228 * Math.exp((-z * z) / 2) * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z > 0 ? 1 - tail : tail;
}

/** 0 to 1. */
export function winChance(five: ReadonlyArray<Card>, fixture: Fixture, rules: DrawRules, hints: Hints): number {
  let bonus = 1;
  for (const s of squadSynergies([...five], bonusRules(rules))) bonus *= s.mult;
  let mean = 0;
  let variance = 0;
  for (const card of five) {
    const [m, v] = formOf(hints?.[card.id], rules.hintReliability ?? 1 / 3);
    const points = card.rating * fixtureMultFor(card, fixture) * bonus;
    mean += points * (1 - rules.formSpread + 2 * rules.formSpread * m);
    variance += (points * 2 * rules.formSpread) ** 2 * v;
  }
  if (variance === 0) return mean >= fixture.threshold ? 1 : 0;
  return 1 - below((fixture.threshold - mean) / Math.sqrt(variance));
}

/** The best five of a squad against an opponent: who sits out, and the chance. */
export function bestBench(squad: ReadonlyArray<Card>, fixture: Fixture, rules: DrawRules, hints: Hints): { bench: number; chance: number } {
  let best = { bench: 0, chance: -1 };
  squad.forEach((_, i) => {
    const chance = winChance(squad.filter((_, j) => j !== i), fixture, rules, hints);
    if (chance > best.chance) best = { bench: i, chance };
  });
  return best;
}

/** As people say it: 0 = almost none, 10 = almost sure, otherwise "n in 10". */
export const inTen = (chance: number) => (chance >= 0.95 ? 10 : chance < 0.05 ? 0 : Math.min(9, Math.max(1, Math.round(chance * 10))));
