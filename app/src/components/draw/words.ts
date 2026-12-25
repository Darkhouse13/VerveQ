/**
 * Every word The Draw says about a player, an opponent or a bonus, made from
 * the board's own numbers. One place, so the rule on the screen is always the
 * rule that is scored.
 */
import type { Card, Fixture, FixtureModifier, SynergyBreakdown, SynergyFamily } from "@/lib/drawEngine";
import { DRAW_CLUB_NAMES } from "../../../convex/lib/drawClubNames";
import { formatMult, spacedTag } from "../../../convex/lib/drawShare";
import { countryName } from "@/lib/countryName";
import type { DrawT } from "./drawI18n";

export { formatMult };

export const clubName = (tag: string) => DRAW_CLUB_NAMES[tag] ?? spacedTag(tag);

/**
 * The cards come in four age groups (convex/data/drawCardsReal, `eraIndex`
 * 0 to 3), not in decades: group 3 is "2010s on". Counting decades from 1960
 * told people "90s and later" for a rule that starts in 2010.
 */
export const AGES = 4;
export const ageName = (index: number, t: DrawT) => t(`age.${Math.min(AGES - 1, Math.max(0, index))}`);

/** The name a crowd would shout. "van Dijk" and "De Bruyne" keep their first part. */
const JOINERS = new Set(["van", "de", "der", "den", "di", "da", "dos", "del", "la", "le", "el", "ter", "ten", "von", "al", "san"]);
export function shortName(name: string): string {
  const parts = name.trim().split(/\s+/);
  let from = parts.length - 1;
  while (from > 0 && JOINERS.has(parts[from - 1].toLowerCase())) from--;
  // "Vinícius Júnior", "Ronaldo Nazário": the last word alone would not be known.
  if (/^(j[uú]nior|jr\.?|naz[aá]rio)$/i.test(parts[from]) && from > 0) from--;
  return parts.slice(from).join(" ");
}

/** Who a rule is about: "Defenders", "Players from the 2010s on". */
export function ruleSubject(mod: FixtureModifier, t: DrawT, language?: string): string {
  switch (mod.kind) {
    case "position":
      return t(`positionPlural.${String(mod.value)}`);
    case "eraBefore":
      return t(`ageUntil.${Number(mod.value) - 1}`);
    case "eraAtLeast":
      return t(`ageFrom.${Number(mod.value)}`);
    case "era":
      return String(mod.value);
    case "nation":
      return countryName(String(mod.value), language) ?? String(mod.value);
    default:
      return clubName(String(mod.value));
  }
}

/** "Defenders ×2.7 · Attackers ×0.5" */
export const ruleLine = (fixture: Fixture, t: DrawT, language?: string) =>
  fixture.modifiers.map((m) => `${ruleSubject(m, t, language)} ${times(m.mult)}`).join(" · ");

/** One decimal is as much as anyone weighs up. */
export const times = (mult: number) => `×${(Math.round(mult * 10) / 10).toString()}`;

export const opponentName = (fixture: Fixture, t: DrawT) => t(`archetype.${fixture.archetypeId}`);

/** What a group of players shares: "Spain", "Barcelona", "2000s". */
export function sharedName(family: SynergyFamily, tag: string, cards: ReadonlyArray<Card>, t: DrawT, language?: string): string {
  if (family === "club") return clubName(tag);
  if (family === "nation") return countryName(tag, language) ?? tag;
  const one = cards.find((c) => c.era === tag);
  return one ? ageName(one.eraIndex, t) : tag;
}

/** "3 from Spain ×1.5" */
export const bonusShort = (s: SynergyBreakdown, cards: ReadonlyArray<Card>, t: DrawT, language?: string) =>
  t("bonus.short", { n: s.chain, what: sharedName(s.family, s.tag, cards, t, language), mult: formatMult(s.mult) });

/** "3 from Spain: all points ×1.5" */
export const bonusLine = (s: SynergyBreakdown, cards: ReadonlyArray<Card>, t: DrawT, language?: string) =>
  t("bonus.line", { n: s.chain, what: sharedName(s.family, s.tag, cards, t, language), mult: formatMult(s.mult) });
